-- ============================================================
--  0003_oauth.sql — חיבור Claude בכניסה רגילה (OAuth)
-- ============================================================
CREATE TABLE IF NOT EXISTS otp_oauth_clients (
    client_id TEXT PRIMARY KEY,
    client_name TEXT,
    redirect_uris TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS otp_oauth_codes (
    code TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    customer_id INTEGER NOT NULL,
    redirect_uri TEXT NOT NULL,
    code_challenge TEXT NOT NULL,
    expires_at TEXT NOT NULL
);

-- הטוקן של ימות המשיח מנוהל רק ע"י המנהל (ללקוחות שהמנהל בוחר)
ALTER TABLE otp_customers ADD COLUMN token_by_admin INTEGER NOT NULL DEFAULT 0;
