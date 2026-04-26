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

// ── query helper ─────────────────────────────────────────────
// Converts PostgreSQL $1,$2 placeholders → @p1,@p2 for mssql
// and executes the query returning { rows: [...] }
const query = async (text, params = []) => {
  try {
    const request = pool.request();
    // Replace $1,$2... with @p1,@p2... and bind params
    let sqlText = text;
    params.forEach((val, i) => {
      const idx = i + 1;
      // Replace all occurrences of $idx (not followed by another digit)
      sqlText = sqlText.replace(new RegExp('\\$' + idx + '(?!\\d)', 'g'), '@p' + idx);
      // Infer type
      if (val === null || val === undefined) {
        request.input('p' + idx, sql.NVarChar, null);
      } else if (typeof val === 'boolean') {
        request.input('p' + idx, sql.Bit, val ? 1 : 0);
      } else if (typeof val === 'number') {
        Number.isInteger(val)
          ? request.input('p' + idx, sql.Int, val)
          : request.input('p' + idx, sql.Decimal(18, 4), val);
      } else {
        request.input('p' + idx, sql.NVarChar, String(val));
      }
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
        if (!committed && !rolledBack) { await transaction.rollback(); rolledBack = true; }
        return { rows: [] };
      }

      params.forEach((val, i) => {
        const idx = i + 1;
        sqlText = sqlText.replace(new RegExp('\\$' + idx + '(?!\\d)', 'g'), '@p' + idx);
        if (val === null || val === undefined) {
          request.input('p' + idx, sql.NVarChar, null);
        } else if (typeof val === 'boolean') {
          request.input('p' + idx, sql.Bit, val ? 1 : 0);
        } else if (typeof val === 'number') {
          Number.isInteger(val)
            ? request.input('p' + idx, sql.Int, val)
            : request.input('p' + idx, sql.Decimal(18, 4), val);
        } else {
          request.input('p' + idx, sql.NVarChar, String(val));
        }
      });

      const result = await request.query(sqlText);
      return { rows: result.recordset || [] };
    },
    commit: async () => {
      if (!committed && !rolledBack) { await transaction.commit(); committed = true; }
    },
    rollback: async () => {
      if (!committed && !rolledBack) { await transaction.rollback(); rolledBack = true; }
    },
    release: () => {}, // no-op, connection pooled
  };
};

const getPool = () => pool;
const getSql  = () => sql;

module.exports = { connectDB, query, getClient, getPool, getSql };
