/**
 * SwiftHaul DB Migration
 * Run once: node server/config/migrate.js
 * Adds:
 *   - loads.truck_owner_id   (driver who owns the truck)
 *   - loads.distance_km      (route distance from Google Maps)
 *   - quotes.distance_km     (route distance stored at quote time)
 *   - payments table         (per-load salary records for drivers)
 */
require('dotenv').config({ path: '../.env' });
const sql = require('mssql');

const config = {
  server:   process.env.DB_SERVER   || 'localhost',
  port:     parseInt(process.env.DB_PORT) || 1433,
  database: process.env.DB_NAME     || 'swifthaul',
  user:     process.env.DB_USER     || 'sa',
  password: process.env.DB_PASSWORD,
  options: { encrypt: false, trustServerCertificate: true, enableArithAbort: true },
};

const migrate = async () => {
  let pool;
  try {
    pool = await sql.connect(config);
    console.log('Connected to SQL Server...\n');

    // ── 1. Add truck_owner_id to loads ───────────────────────
    await pool.request().query(`
      IF NOT EXISTS (
        SELECT 1 FROM sys.columns
        WHERE object_id = OBJECT_ID('loads') AND name = 'truck_owner_id'
      )
      ALTER TABLE loads ADD truck_owner_id UNIQUEIDENTIFIER
        REFERENCES drivers(id) ON DELETE NO ACTION
    `);
    console.log('✅  loads.truck_owner_id added');

    // ── 2. Add distance_km to loads ───────────────────────────
    await pool.request().query(`
      IF NOT EXISTS (
        SELECT 1 FROM sys.columns
        WHERE object_id = OBJECT_ID('loads') AND name = 'distance_km'
      )
      ALTER TABLE loads ADD distance_km DECIMAL(10,2)
    `);
    console.log('✅  loads.distance_km added');

    // ── 3. Add distance_km to quotes ──────────────────────────
    await pool.request().query(`
      IF NOT EXISTS (
        SELECT 1 FROM sys.columns
        WHERE object_id = OBJECT_ID('quotes') AND name = 'distance_km'
      )
      ALTER TABLE quotes ADD distance_km DECIMAL(10,2)
    `);
    console.log('✅  quotes.distance_km added');

    // ── 4. Create payments table ──────────────────────────────
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='payments' AND xtype='U')
      CREATE TABLE payments (
        id            UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
        load_id       UNIQUEIDENTIFIER NOT NULL REFERENCES loads(id) ON DELETE CASCADE,
        driver_id     UNIQUEIDENTIFIER NOT NULL REFERENCES drivers(id) ON DELETE NO ACTION,
        type          NVARCHAR(20) NOT NULL
                        CHECK (type IN ('truck_owner','rider','single')),
        amount        DECIMAL(12,2) NOT NULL DEFAULT 0,
        percentage    DECIMAL(5,2),         -- e.g. 60.00 or 40.00
        status        NVARCHAR(20) NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending','paid')),
        paid_at       DATETIMEOFFSET,
        note          NVARCHAR(MAX),
        created_at    DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET(),
        updated_at    DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET()
      )
    `);
    console.log('✅  payments table created');

    // ── 5. Indexes ────────────────────────────────────────────
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name='idx_payments_load')
      CREATE INDEX idx_payments_load ON payments(load_id)
    `);
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name='idx_payments_driver')
      CREATE INDEX idx_payments_driver ON payments(driver_id)
    `);
    console.log('✅  Payment indexes created');

    console.log('\n✅  Migration complete!');
  } catch (err) {
    console.error('Migration failed:', err.message);
    process.exit(1);
  } finally {
    if (pool) await pool.close();
  }
};

migrate();
