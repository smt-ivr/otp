-- OTP service tables (shared yemot-pay DB, all prefixed otp_)
CREATE TABLE IF NOT EXISTS otp_customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  yemot_token_enc TEXT,
  api_key_hash TEXT UNIQUE,
  api_key_prefix TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  daily_limit INTEGER NOT NULL DEFAULT 500,
  monthly_limit INTEGER NOT NULL DEFAULT 10000,
  code_ttl_sec INTEGER NOT NULL DEFAULT 300,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  tzintuk_timeout INTEGER NOT NULL DEFAULT 9,
  phone_cooldown_sec INTEGER NOT NULL DEFAULT 60,
  allowed_origins TEXT NOT NULL DEFAULT '',
  webhook_url TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS otp_requests (
  id TEXT PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES otp_customers(id) ON DELETE CASCADE,
  phone TEXT NOT NULL,
  code_hash TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','expired','failed','blocked','error')),
  attempts INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'api',
  ip TEXT,
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  verified_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_otp_requests_customer ON otp_requests(customer_id, created_at);
CREATE INDEX IF NOT EXISTS idx_otp_requests_phone ON otp_requests(customer_id, phone, created_at);

CREATE TABLE IF NOT EXISTS otp_sessions (
  token_hash TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('admin','customer')),
  customer_id INTEGER,
  ip TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS otp_login_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT NOT NULL,
  ok INTEGER NOT NULL,
  who TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_otp_login_attempts_ip ON otp_login_attempts(ip, created_at);

CREATE TABLE IF NOT EXISTS otp_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
