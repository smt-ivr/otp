// ============================================================
//  yemot.js — צינתוק ממספר רנדומלי דרך ה-API של ימות המשיח
//  RunTzintuk עם callerId=RAND מחזיר verifyCode = 4 הספרות האחרונות של המספר שהתקשר
// ============================================================
const API = 'https://www.call2all.co.il/ym/api/';

// תרגום שגיאות נפוצות של ימות המשיח (ההודעה המקורית נשמרת בסוגריים, והתשובה המלאה ב-details)
const KNOWN = [
    [/API_KEY_ACL_REJECT/i, 'הטוקן של ימות המשיח מוגבל וחסום לפעולה הזו — יש לאשר לו הרשאה בהגדרות הטוקן במערכת'],
    [/low unit balance/i, 'אין מספיק יחידות במערכת שלך בימות המשיח — יש לטעון יחידות ולנסות שוב'],
    [/account locked/i, 'החשבון בימות המשיח ננעל זמנית בגלל ניסיונות כניסה שגויים — יש לבדוק את הטוקן ולנסות שוב מאוחר יותר'],
    [/user name or password do not match|login token error/i, 'הטוקן של ימות המשיח שגוי (מספר מערכת או סיסמה לא נכונים) — יש לעדכן אותו'],
    [/token.*(expired|invalid|not valid)|invalid token|Unverified session/i, 'הטוקן של ימות המשיח לא בתוקף — יש לעדכן אותו'],
    [/blocked|block/i, 'הגישה ל-API חסומה במערכת בימות המשיח'],
    [/phone.*(invalid|not valid)|no valid phones/i, 'ימות המשיח לא קיבלו את מספר הטלפון']
];
const explain = msg => (KNOWN.find(([re]) => re.test(msg || '')) || [])[1];
function errorText(data) {
    const parts = [data.responseStatus, data.message, data.messageCode && `קוד ${data.messageCode}`].filter(Boolean).join(' · ') || 'שגיאה';
    const he = explain(`${data.message || ''} ${data.messageCode || ''} ${data.responseStatus || ''}`);
    return he ? `${he} (ימות המשיח: ${parts})` : `ימות המשיח: ${parts}`;
}

// מספר המערכת ויתרת היחידות (GetSession). לא מחזיר סיסמאות או פרטים רגישים.
export async function getSession(token) {
    let res, text = '', data = null;
    try {
        res = await fetch(API + 'GetSession', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token }) });
        text = await res.text();
        data = JSON.parse(text);
    } catch (e) {
        return { ok: false, error: res ? `ימות המשיח החזירו תשובה לא תקינה (HTTP ${res.status})` : `אין חיבור לימות המשיח: ${e.message || e}` };
    }
    if (data.responseStatus !== 'OK') return { ok: false, error: errorText(data) };
    const units = data.units === undefined || data.units === null || data.units === '' ? null : Number(data.units);
    return { ok: true, system: String(data.username || data.mainDid || ''), units: Number.isFinite(units) ? units : null };
}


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
        return { ok: false, error: errorText(data), raw: data };
    }
    const code = String(data.verifyCode || '');
    if (!/^\d{4}$/.test(code)) return { ok: false, error: `ימות המשיח לא החזירו קוד אימות. התשובה המלאה: ${JSON.stringify(data)}`, raw: data };
    return { ok: true, code };
}
