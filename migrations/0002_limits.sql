-- ============================================================
--  0002_limits.sql — הגבלות שכל לקוח קובע לעצמו (0 = ללא הגבלה)
-- ============================================================
ALTER TABLE otp_customers ADD COLUMN code_ttl INTEGER NOT NULL DEFAULT 300;        -- תוקף קוד (שניות)
ALTER TABLE otp_customers ADD COLUMN max_attempts INTEGER NOT NULL DEFAULT 5;      -- ניסיונות שגויים לקוד
ALTER TABLE otp_customers ADD COLUMN cooldown INTEGER NOT NULL DEFAULT 60;         -- המתנה בין שיחות לאותו מספר (שניות)
ALTER TABLE otp_customers ADD COLUMN phone_daily INTEGER NOT NULL DEFAULT 10;      -- שיחות לאותו מספר ביום
ALTER TABLE otp_customers ADD COLUMN daily_limit INTEGER NOT NULL DEFAULT 0;       -- סה"כ שיחות ביום
ALTER TABLE otp_customers ADD COLUMN tzintuk_timeout INTEGER NOT NULL DEFAULT 9;   -- משך הצינתוק (שניות, עד 16)
