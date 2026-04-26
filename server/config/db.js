const sql = require('mssql');

const config = {
  server:   process.env.DB_SERVER   || 'localhost',
  port:     parseInt(process.env.DB_PORT) || 1433,
  database: process.env.DB_NAME     || 'swifthaul',
  user:     process.env.DB_USER     || 'sa',
  password: process.env.DB_PASSWORD,
  options: {
    encrypt:              process.env.DB_ENCRYPT === 'true',
    trustServerCertificate: process.env.DB_TRUST_CERT !== 'false',
    enableArithAbort:     true,
  },
  pool: {
    max: 20,
    min: 0,
    idleTimeoutMillis: 30000,
  },
  connectionTimeout: 15000,
  requestTimeout:    15000,
};

let pool;

const connectDB = async () => {
  try {
    pool = await sql.connect(config);
    console.log('SQL Server connected to ' + process.env.DB_SERVER + ':' + process.env.DB_PORT + '/' + process.env.DB_NAME);
    return pool;
  } catch (err) {
    console.error('SQL Server connection failed:', err.message);
    process.exit(1);
  }
};

// ── type inference helper ─────────────────────────────────────
// Detects UUIDs, numeric strings, booleans and numbers so SQL
// Server gets the correct parameter type every time.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ISO date-only string: "2026-04-24"
const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

const bindParam = (request, idx, val) => {
  if (val === null || val === undefined) {
    request.input('p' + idx, sql.NVarChar, null);
  } else if (typeof val === 'boolean') {
    request.input('p' + idx, sql.Bit, val ? 1 : 0);
  } else if (typeof val === 'number') {
    Number.isInteger(val)
      ? request.input('p' + idx, sql.Int, val)
      : request.input('p' + idx, sql.Decimal(18, 4), val);
  } else if (val instanceof Date) {
    // JS Date objects from DB (DATE columns) must go back as sql.DateTime
    // Sending as NVarChar produces "conversion failed" errors
    request.input('p' + idx, sql.DateTime, val);
  } else if (typeof val === 'string' && UUID_RE.test(val)) {
    // UUID strings must be UniqueIdentifier not NVarChar
    request.input('p' + idx, sql.UniqueIdentifier, val);
  } else if (typeof val === 'string' && DATE_ONLY_RE.test(val)) {
    // ISO date strings like "2026-04-24" -> sql.Date
    request.input('p' + idx, sql.Date, new Date(val + 'T00:00:00'));
  } else if (typeof val === 'string' && val !== '' && !isNaN(Number(val))) {
    // Numeric strings (e.g. weight "0.1", revenue "2520") -> Decimal
    request.input('p' + idx, sql.Decimal(18, 4), Number(val));
  } else {
    request.input('p' + idx, sql.NVarChar, String(val));
  }
};

// ── query helper ─────────────────────────────────────────────
// Converts PostgreSQL $1,$2 placeholders -> @p1,@p2 for mssql
// and executes the query returning { rows: [...] }
const query = async (text, params = []) => {
  try {
    const request = pool.request();
    let sqlText = text;
    params.forEach((val, i) => {
      const idx = i + 1;
      sqlText = sqlText.replace(new RegExp('\\$' + idx + '(?!\\d)', 'g'), '@p' + idx);
      bindParam(request, idx, val);
    });

    const result = await request.query(sqlText);
    return { rows: result.recordset || [] };
  } catch (err) {
    console.error('Query error:', err.message);
    console.error('Query text:', text);
    throw err;
  }
};

// ── transaction helper ────────────────────────────────────────
const getClient = async () => {
  const transaction = new sql.Transaction(pool);
  await transaction.begin();

  let committed = false;
  let rolledBack = false;

  return {
    query: async (text, params = []) => {
      const request = new sql.Request(transaction);
      let sqlText = text;

      // Handle BEGIN/COMMIT/ROLLBACK as no-ops (we control these ourselves)
      const trimmed = text.trim().toUpperCase();
      if (trimmed === 'BEGIN' || trimmed === 'BEGIN TRANSACTION') return { rows: [] };
      if (trimmed === 'COMMIT') {
        if (!committed && !rolledBack) { await transaction.commit(); committed = true; }
        return { rows: [] };
      }
      if (trimmed === 'ROLLBACK') {
        if (!committed && !rolledBack) {
          try { await transaction.rollback(); } catch (_) {}
          rolledBack = true;
        }
        return { rows: [] };
      }

      params.forEach((val, i) => {
        const idx = i + 1;
        sqlText = sqlText.replace(new RegExp('\\$' + idx + '(?!\\d)', 'g'), '@p' + idx);
        bindParam(request, idx, val);
      });

      const result = await request.query(sqlText);
      return { rows: result.recordset || [] };
    },
    commit: async () => {
      if (!committed && !rolledBack) { await transaction.commit(); committed = true; }
    },
    rollback: async () => {
      // Wrap in try/catch: if the transaction was already aborted by SQL Server
      // (EABORT), calling rollback() throws -- we swallow it to prevent Node crash.
      if (!committed && !rolledBack) {
        try { await transaction.rollback(); } catch (_) {}
        rolledBack = true;
      }
    },
    release: () => {}, // no-op, connection pooled
  };
};

const getPool = () => pool;
const getSql  = () => sql;

module.exports = { connectDB, query, getClient, getPool, getSql };
