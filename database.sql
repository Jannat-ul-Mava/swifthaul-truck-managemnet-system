CREATE DATABASE swifthaul;
USE swifthaul;

CREATE TABLE users (
  id            UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
  email         VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role          VARCHAR(10) NOT NULL DEFAULT 'driver',
  full_name     VARCHAR(255) NOT NULL,
  phone         VARCHAR(30),
  is_active     BIT DEFAULT 1,
  last_login    DATETIMEOFFSET,
  refresh_token TEXT,
  created_at    DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET(),
  updated_at    DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET()
);

CREATE TABLE drivers (
  id              UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
  user_id         UNIQUEIDENTIFIER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  truck_type      VARCHAR(100),
  license_number  VARCHAR(100) UNIQUE,
  license_expiry  DATE,
  truck_plate     VARCHAR(50),
  status          VARCHAR(20) DEFAULT 'active',
  rating          NUMERIC(3,2) DEFAULT 5.00,
  total_loads     INT DEFAULT 0,
  availability    BIT DEFAULT 1,
  city            VARCHAR(100),
  document_url    TEXT,
  license_url     TEXT,
  created_at      DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET(),
  updated_at      DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET()
);

CREATE TABLE loads (
  id              UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
  load_number     VARCHAR(20) UNIQUE NOT NULL,
  driver_id       UNIQUEIDENTIFIER REFERENCES drivers(id) ON DELETE SET NULL,
  from_location   VARCHAR(255) NOT NULL,
  to_location     VARCHAR(255) NOT NULL,
  cargo_type      VARCHAR(100) NOT NULL,
  weight_tonnes   NUMERIC(10,2) NOT NULL,
  revenue         NUMERIC(12,2) DEFAULT 0,
  status          VARCHAR(20) DEFAULT 'pending',
  progress        INT DEFAULT 0,
  pickup_date     DATE,
  notes           TEXT,
  customer_name   VARCHAR(255),
  customer_phone  VARCHAR(30),
  customer_email  VARCHAR(255),
  assigned_at     DATETIMEOFFSET,
  delivered_at    DATETIMEOFFSET,
  created_at      DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET(),
  updated_at      DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET()
);

CREATE TABLE quotes (
  id              UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
  quote_number    VARCHAR(20) UNIQUE NOT NULL,
  from_location   VARCHAR(255) NOT NULL,
  to_location     VARCHAR(255) NOT NULL,
  cargo_type      VARCHAR(100) NOT NULL,
  weight_tonnes   NUMERIC(10,2) NOT NULL,
  preferred_date  DATE,
  notes           TEXT,
  customer_name   VARCHAR(255) NOT NULL,
  customer_email  VARCHAR(255) NOT NULL,
  customer_phone  VARCHAR(30),
  estimated_low   NUMERIC(12,2),
  estimated_high  NUMERIC(12,2),
  status          VARCHAR(20) DEFAULT 'pending',
  rejected_reason TEXT,
  load_id         UNIQUEIDENTIFIER REFERENCES loads(id) ON DELETE SET NULL,
  created_at      DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET(),
  updated_at      DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET()
);

CREATE TABLE contact_messages (
  id          UNIQUEIDENTIFIER PRIMARY KEY DEFAULT NEWID(),
  name        VARCHAR(255) NOT NULL,
  email       VARCHAR(255) NOT NULL,
  message     TEXT NOT NULL,
  is_read     BIT DEFAULT 0,
  created_at  DATETIMEOFFSET DEFAULT SYSDATETIMEOFFSET()
);
INSERT INTO users (id, email, password_hash, role, full_name, phone, is_active)
VALUES (
  NEWID(),
  'admin@swifthaul.pk',
  '$2a$12$9ZZ7U/eWqizK3aCikEmt2OgJST0DOnLQz7EVGeXl/EC5HSREa84fC',
  'admin',
  'Super Admin',
  '+92 42 3570 4821',
  1
);
SELECT id, email, role, full_name FROM users;

EXEC sys.sp_configure 'show advanced options', 1;
RECONFIGURE;

-- Enable remote connections
EXEC sys.sp_configure 'remote access', 1;
RECONFIGURE;

ALTER LOGIN sa ENABLE;
ALTER LOGIN sa WITH PASSWORD = 'Admin@123';
GO