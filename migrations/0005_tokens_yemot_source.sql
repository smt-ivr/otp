-- חיבורי Claude: לכל חיבור אסימון משלו (ניתוק מהאתר בלי להחליף את מפתח ה-API)
CREATE TABLE IF NOT EXISTS otp_oauth_tokens (
    token        TEXT PRIMARY KEY,
    customer_id  INTEGER NOT NULL,
    client_name  TEXT,
    created_at   TEXT NOT NULL,
    last_used_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_otp_oauth_tokens_customer ON otp_oauth_tokens(customer_id);
-- חיבורים קיימים (שקיבלו את מפתח ה-API כאסימון) ממשיכים לעבוד וניתנים לניתוק
INSERT OR IGNORE INTO otp_oauth_tokens (token, customer_id, client_name, created_at, last_used_at)
    SELECT api_key, id, 'Claude', claude_connected_at, claude_last_used_at FROM otp_customers WHERE claude_connected_at IS NOT NULL;

-- מי שלח: פירוט המקור (כתובת IP, שם המנהל, שם החיבור)
ALTER TABLE otp_requests ADD COLUMN source_detail TEXT;
-- כניסה כלקוח: איזה מנהל נכנס
ALTER TABLE otp_sessions ADD COLUMN admin_id INTEGER;

-- המערכת בימות המשיח: מספר מערכת ויחידות (נבדק ב-GetSession)
ALTER TABLE otp_customers ADD COLUMN yemot_system TEXT;
ALTER TABLE otp_customers ADD COLUMN yemot_units REAL;
ALTER TABLE otp_customers ADD COLUMN yemot_error TEXT;
ALTER TABLE otp_customers ADD COLUMN yemot_checked_at TEXT;
