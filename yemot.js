// ============================================================
//  yemot.js — צינתוק ממספר רנדומלי דרך ה-API של ימות המשיח
//  RunTzintuk עם callerId=RAND מחזיר verifyCode = 4 הספרות האחרונות של המספר שהתקשר
// ============================================================
const API = 'https://www.call2all.co.il/ym/api/';

export async function runTzintuk(token, phone, timeout = 9) {
    const body = new URLSearchParams({ token, phones: phone, callerId: 'RAND', TzintukTimeOut: String(timeout || 9) });
    let data;
    try {
        const res = await fetch(API + 'RunTzintuk', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
        data = await res.json();
    } catch (e) {
        return { ok: false, error: 'אין חיבור לימות המשיח' };
    }
    if (data.responseStatus !== 'OK') return { ok: false, error: data.message || data.responseStatus || 'שגיאה מימות המשיח' };
    const code = String(data.verifyCode || '');
    if (!/^\d{4}$/.test(code)) return { ok: false, error: 'ימות המשיח לא החזירו קוד אימות' };
    return { ok: true, code };
}
