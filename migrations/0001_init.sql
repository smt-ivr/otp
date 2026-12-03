-- ============================================================
--  0001_init.sql — טבלאות שירות האימות (במסד yemot-pay, כולן מתחילות ב-otp_)
-- ============================================================
DROP TABLE IF EXISTS otp_requests;
DROP TABLE IF EXISTS otp_sessions;
DROP TABLE IF EXISTS otp_login_attempts;
DROP TABLE IF EXISTS otp_customers;

CREATE TABLE otp_customers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL COLLATE NOCASE UNIQUE,
    password TEXT NOT NULL DEFAULT '',
    yemot_token TEXT NOT NULL DEFAULT '',
    api_key TEXT UNIQUE,
    is_admin INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    notes TEXT NOT NULL DEFAULT '',
    last_login_at TEXT,
    created_at TEXT NOT NULL
);

CREATE TABLE otp_requests (
    id TEXT PRIMARY KEY,
    customer_id INTEGER NOT NULL,
    phone TEXT NOT NULL,
    code TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 0,
    source TEXT NOT NULL DEFAULT 'api',
    error TEXT,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    verified_at TEXT
);
CREATE INDEX idx_otp_requests_customer ON otp_requests(customer_id, created_at);
CREATE INDEX idx_otp_requests_phone ON otp_requests(customer_id, phone, created_at);

CREATE TABLE otp_sessions (
    token TEXT PRIMARY KEY,
    customer_id INTEGER NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS otp_login_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    success INTEGER NOT NULL,
    method TEXT,
    email TEXT,
    ip TEXT
);
CREATE INDEX IF NOT EXISTS idx_otp_login_log_ip ON otp_login_log(ip, created_at);

CREATE TABLE IF NOT EXISTS otp_settings (
    key TEXT PRIMARY KEY,
    value TEXT,
    updated_at TEXT NOT NULL
);
