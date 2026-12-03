# OTP – שירות אימות טלפוני (ימות המשיח)

אימות מספר טלפון בצינתוק ממספר רנדומלי (`RunTzintuk` עם `callerId=RAND`).
המשתמש מקליד את 4 הספרות האחרונות של המספר שהתקשר אליו, והשרת משווה אותן ל-`verifyCode` שימות המשיח מחזירים.

- כתובת: https://smti.uk/otp
- ממשק מנהל: https://smti.uk/otp/admin
- אזור לקוח: https://smti.uk/otp/portal
- תיעוד API: https://smti.uk/otp/docs

## מבנה
- `src/index.js` – ניתוב, התחברות, לוגיקת OTP, ממשקי API למנהל וללקוח
- `src/yemot.js` – קריאות ל-API של ימות המשיח
- `src/lib.js` – הצפנה (PBKDF2 לסיסמאות, AES-GCM לטוקני ימות), עזרים
- `src/ui.js` – דפי HTML (מנהל, לקוח, כניסה, תיעוד)
- `migrations/0001_init.sql` – טבלאות `otp_*` במסד `yemot-pay` (D1)

## API ללקוחות
```
POST /otp/api/v1/send     {"phone":"0501234567"}          -> {request_id}
POST /otp/api/v1/verify   {"request_id":"...","code":"1234"} -> {verified}
GET  /otp/api/v1/status/{request_id}
GET  /otp/api/v1/usage
```
כותרת: `Authorization: Bearer <API_KEY>`

## Secrets
- `ADMIN_PASSWORD` – סיסמת ממשק המנהל
- `ENC_KEY` – מפתח base64 של 32 בתים להצפנת טוקני ימות המשיח (אין להחליף – טוקנים קיימים לא ייפתחו)

## פריסה
```bash
npm install
npx wrangler d1 execute yemot-pay --remote --file migrations/0001_init.sql
npx wrangler deploy
```
