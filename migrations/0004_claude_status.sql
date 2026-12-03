-- ============================================================
--  0004_claude_status.sql — מצב החיבור ל-Claude
-- ============================================================
ALTER TABLE otp_customers ADD COLUMN claude_connected_at TEXT;
ALTER TABLE otp_customers ADD COLUMN claude_last_used_at TEXT;
