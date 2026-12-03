// ============================================================
//  yemot.js — צינתוק ממספר רנדומלי דרך ה-API של ימות המשיח
//  RunTzintuk עם callerId=RAND מחזיר verifyCode = 4 הספרות האחרונות של המספר שהתקשר
// ============================================================
const API = 'https://www.call2all.co.il/ym/api/';

export async function runTzintuk(token, phone, timeout = 9) {
    const body = new URLSearchParams({ token, phones: phone, callerId: 'RAND', TzintukTimeOut: String(timeout || 9) });
    let res, text = '', data = null;
    try {
        res = await fetch(API + 'RunTzintuk', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
        text = await res.text();
        data = JSON.parse(text);
    } catch (e) {
        // השגיאה המלאה מוחזרת ללקוח כמו שהיא
        return { ok: false, error: res ? `ימות המשיח החזירו תשובה לא תקינה (HTTP ${res.status}): ${text.slice(0, 1000)}` : `אין חיבור לימות המשיח: ${e.message || e}`, raw: text || null };
    }
    if (data.responseStatus !== 'OK') {
        const parts = [data.responseStatus, data.message, data.messageCode && `קוד ${data.messageCode}`].filter(Boolean);
        return { ok: false, error: `ימות המשיח: ${parts.join(' · ') || 'שגיאה'}`, raw: data };
    }
    const code = String(data.verifyCode || '');
    if (!/^\d{4}$/.test(code)) return { ok: false, error: `ימות המשיח לא החזירו קוד אימות. התשובה המלאה: ${JSON.stringify(data)}`, raw: data };
    return { ok: true, code };
}
