# אימות טלפוני (OTP)

שירות אימות מספרי טלפון בצינתוק ממספר רנדומלי דרך ימות המשיח (`RunTzintuk` עם `callerId=RAND`).
המשתמש מקיש את 4 הספרות האחרונות של המספר שהתקשר, והשרת משווה ל-`verifyCode` שימות המשיח מחזירים.

- אתר: `https://smti.uk/otp/` — מנהל (כל הלקוחות) ואזור לקוח, באותו אתר לפי ההרשאה
- Cloudflare Worker `otp` + D1 `yemot-pay` (טבלאות `otp_*`)
- כניסה: מייל + סיסמה, או Google · מיילים: Resend מ-`otp@smti.uk`

## API ללקוחות

```
POST /otp/api/send     {"phone":"0501234567"}               → {request_id}
POST /otp/api/verify   {"request_id":"...","code":"1234"}   → {verified: true}
Authorization: Bearer <API_KEY>   (או ?api_key=)
```

## מבנה

```
worker.js      נקודת כניסה: אתר + API
http.js        תגובות JSON ושגיאות
auth.js        כניסה (מייל + סיסמה / Google), טוקנים
otp.js         שליחת שיחה ובדיקת קוד, יומן, סטטיסטיקה
yemot.js       RunTzintuk מול ימות המשיח
customers.js   ניהול לקוחות (מנהל) ואזור הלקוח
settings.js    הגדרות (Resend, Google, נוסח מייל)
mail.js        מיילים דרך Resend
client/        האתר
migrations/    טבלאות otp_*
```

## טבלאות

```
otp_customers   שם, מייל, סיסמה, טוקן ימות המשיח, מפתח API, is_admin, פעיל, הגבלות (code_ttl, max_attempts, cooldown, phone_daily, daily_limit, tzintuk_timeout)
otp_requests    שיחות אימות: טלפון, קוד, מצב, ניסיונות
otp_sessions    כניסות לאתר
otp_login_log   ניסיונות כניסה
otp_settings    הגדרות
```

## פריסה

```bash
npm install
npx wrangler deploy
```
