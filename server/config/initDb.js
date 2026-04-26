require('dotenv').config({ path: '../.env' });
const sql = require('mssql');
const bcrypt = require('bcryptjs');

const config = {
  server:   process.env.DB_SERVER || 'localhost',
  port:     parseInt(process.env.DB_PORT) || 1433,
  database: process.env.DB_NAME   || 'swifthaul',
  user:     process.env.DB_USER   || 'sa',
  password: process.env.DB_PASSWORD,
  options: {
    encrypt: process.env.DB_ENCRYPT === 'true',
    trustServerCertificate: true,
    enableArithAbort: true,
  },
};

const initDb = async () => {
  let pool;
  try {
    pool = await sql.connect(config);
    console.log('Connected to SQL Server...');

    // ── Users ─────────────────────────────────────────────────
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='users' AND xtype='U')
      CREATE TABLE users (
        id            UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
        email         NVARCHAR(255) NOT NULL UNIQUE,
        password_hash NVARCHAR(MAX) NOT NULL,
        role          NVARCHAR(10)  NOT NULL DEFAULT 'driver'
                        CHECK (role IN ('admin','driver')),
        full_name     NVARCHAR(255) NOT NULL,
        phone         NVARCHAR(30),
        is_active     BIT DEFAULT 1,
        last_login    DATETIMEOFFSET,
        refresh_token NVARCHAR(MAX),
        created_at    DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET(),
        updated_at    DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET()
      )
    `);
    console.log('users table ready');

    // ── Drivers ───────────────────────────────────────────────
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='drivers' AND xtype='U')
      CREATE TABLE drivers (
        id              UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
        user_id         UNIQUEIDENTIFIER NOT NULL UNIQUE
                          REFERENCES users(id) ON DELETE CASCADE,
        truck_type      NVARCHAR(100),
        license_number  NVARCHAR(100) UNIQUE,
        license_expiry  DATE,
        truck_plate     NVARCHAR(50),
        status          NVARCHAR(20) DEFAULT 'active'
                          CHECK (status IN ('active','on-route','inactive','suspended')),
        rating          DECIMAL(3,2) DEFAULT 5.00,
        total_loads     INT DEFAULT 0,
        availability    BIT DEFAULT 1,
        city            NVARCHAR(100),
        document_url    NVARCHAR(MAX),
        license_url     NVARCHAR(MAX),
        created_at      DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET(),
        updated_at      DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET()
      )
    `);
    console.log('drivers table ready');
    // ── Vehicles ──────────────────────────────────────────────────
await pool.request().query(`
  IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='vehicles' AND xtype='U')
  CREATE TABLE vehicles (
    id              UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
    driver_id       UNIQUEIDENTIFIER NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
    truck_type      NVARCHAR(100) NOT NULL,
    truck_plate     NVARCHAR(50)  NOT NULL UNIQUE,
    capacity_tonnes DECIMAL(8,2)  DEFAULT 5.0,
    is_primary      BIT           DEFAULT 0,
    status          NVARCHAR(20)  DEFAULT 'active'
                      CHECK (status IN ('active','inactive')),
    created_at      DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET()
  )
`);
console.log('vehicles table ready');

    // ── Loads ─────────────────────────────────────────────────
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='loads' AND xtype='U')
      CREATE TABLE loads (
        id              UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
        load_number     NVARCHAR(30) NOT NULL UNIQUE,
        driver_id       UNIQUEIDENTIFIER REFERENCES drivers(id) ON DELETE SET NULL,
        from_location   NVARCHAR(255) NOT NULL,
        to_location     NVARCHAR(255) NOT NULL,
        cargo_type      NVARCHAR(100) NOT NULL,
        weight_tonnes   DECIMAL(10,2) NOT NULL,
        revenue         DECIMAL(12,2) DEFAULT 0,
        status          NVARCHAR(20) DEFAULT 'pending'
                          CHECK (status IN ('pending','assigned','transit','delivered','failed')),
        progress        INT DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
        pickup_date     DATE,
        notes           NVARCHAR(MAX),
        customer_name   NVARCHAR(255),
        customer_phone  NVARCHAR(30),
        customer_email  NVARCHAR(255),
        assigned_at     DATETIMEOFFSET,
        delivered_at    DATETIMEOFFSET,
        created_at      DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET(),
        updated_at      DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET()
      )
    `);
    console.log('loads table ready');

    // ── Load status history ───────────────────────────────────
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='load_status_history' AND xtype='U')
      CREATE TABLE load_status_history (
        id          UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
        load_id     UNIQUEIDENTIFIER NOT NULL REFERENCES loads(id) ON DELETE CASCADE,
        old_status  NVARCHAR(20),
        new_status  NVARCHAR(20) NOT NULL,
        changed_by  UNIQUEIDENTIFIER REFERENCES users(id) ON DELETE NO ACTION,
        note        NVARCHAR(MAX),
        created_at  DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET()
      )
    `);
    console.log('load_status_history table ready');

    // ── Quotes ────────────────────────────────────────────────
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='quotes' AND xtype='U')
      CREATE TABLE quotes (
        id              UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
        quote_number    NVARCHAR(30) NOT NULL UNIQUE,
        from_location   NVARCHAR(255) NOT NULL,
        to_location     NVARCHAR(255) NOT NULL,
        cargo_type      NVARCHAR(100) NOT NULL,
        weight_tonnes   DECIMAL(10,2) NOT NULL,
        preferred_date  DATE,
        notes           NVARCHAR(MAX),
        customer_name   NVARCHAR(255) NOT NULL,
        customer_email  NVARCHAR(255) NOT NULL,
        customer_phone  NVARCHAR(30),
        estimated_low   DECIMAL(12,2),
        estimated_high  DECIMAL(12,2),
        status          NVARCHAR(20) DEFAULT 'pending'
                          CHECK (status IN ('pending','approved','rejected')),
        rejected_reason NVARCHAR(MAX),
        load_id         UNIQUEIDENTIFIER REFERENCES loads(id) ON DELETE SET NULL,
        created_at      DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET(),
        updated_at      DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET()
      )
    `);
    console.log('quotes table ready');

    // ── Contact messages ──────────────────────────────────────
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='contact_messages' AND xtype='U')
      CREATE TABLE contact_messages (
        id          UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
        name        NVARCHAR(255) NOT NULL,
        email       NVARCHAR(255) NOT NULL,
        message     NVARCHAR(MAX) NOT NULL,
        is_read     BIT DEFAULT 0,
        created_at  DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET()
      )
    `);
    console.log('contact_messages table ready');

    // ── Token blacklist ───────────────────────────────────────
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sysobjects WHERE name='token_blacklist' AND xtype='U')
      CREATE TABLE token_blacklist (
        id          UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
        token       NVARCHAR(MAX) NOT NULL,
        expires_at  DATETIMEOFFSET NOT NULL,
        created_at  DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET()
      )
    `);
    console.log('token_blacklist table ready');

    // ── Indexes ───────────────────────────────────────────────
    const indexes = [
      { name:'idx_loads_driver',  sql:`IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name='idx_loads_driver')  CREATE INDEX idx_loads_driver  ON loads(driver_id)` },
      { name:'idx_loads_status',  sql:`IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name='idx_loads_status')  CREATE INDEX idx_loads_status  ON loads(status)` },
      { name:'idx_loads_created', sql:`IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name='idx_loads_created') CREATE INDEX idx_loads_created ON loads(created_at DESC)` },
      { name:'idx_quotes_status', sql:`IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name='idx_quotes_status') CREATE INDEX idx_quotes_status ON quotes(status)` },
      { name:'idx_drivers_user',  sql:`IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name='idx_drivers_user')  CREATE INDEX idx_drivers_user  ON drivers(user_id)` },
      { name:'idx_history_load',  sql:`IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name='idx_history_load')  CREATE INDEX idx_history_load  ON load_status_history(load_id)` },
    ];
    for (const idx of indexes) {
      await pool.request().query(idx.sql);
    }
    console.log('Indexes ready');

    // ── Seed admin user ───────────────────────────────────────
    const existing = await pool.request()
      .input('email', sql.NVarChar, 'admin@swifthaul.pk')
      .query('SELECT id FROM users WHERE email = @email');

    if (!existing.recordset.length) {
      const hash = await bcrypt.hash('Admin@123', 12);
      await pool.request()
        .input('email', sql.NVarChar, 'admin@swifthaul.pk')
        .input('hash',  sql.NVarChar, hash)
        .input('name',  sql.NVarChar, 'Super Admin')
        .input('phone', sql.NVarChar, '+92 42 3570 4821')
        .query(`
          INSERT INTO users (email, password_hash, role, full_name, phone)
          VALUES (@email, @hash, 'admin', @name, @phone)
        `);
      console.log('Admin user seeded');
    } else {
      console.log('Admin user already exists');
    }

    console.log('\n✅ Database initialised successfully!');
    console.log('   Admin login → admin@swifthaul.pk / Admin@123');
  } catch (err) {
    console.error('DB init failed:', err.message);
    process.exit(1);
  } finally {
    if (pool) await pool.close();
  }
};

initDb();
