// ============================================================
//  client-account.js — החשבון שלי (לקוח): טוקן ימות המשיח, מפתח API, שיחת בדיקה, סיסמה
// ============================================================
import { get, put, post, esc, $, ok, fail, confirmDialog, copy, formData } from './client-app.js';
import { testDialog, limitsFields } from './client-customers.js';

export const AccountView = {
    async render(el) {
        const c = await get('/me');
        const base = `${location.origin}/otp/api`;
        const mcpUrl = `${location.origin}/otp/mcp/${c.api_key}`;
        const pre = 'direction:ltr;text-align:left;background:#f8fafc;border:1px solid var(--border-color);border-radius:6px;padding:10px;overflow-x:auto;white-space:pre-wrap;word-break:break-all';
        el.innerHTML = `
            ${c.yemot_token ? '' : '<div class="notice warning"><i class="fas fa-exclamation-triangle"></i><span>עדיין לא הוגדר טוקן של ימות המשיח — בלעדיו השיחות לא יוצאות.</span></div>'}
            <div class="grid-2">
                <div class="card"><h3><i class="fas fa-phone-alt"></i> ימות המשיח</h3>
                    <p class="text-muted" style="margin-bottom:10px">השיחות יוצאות מהמערכת שלך בימות המשיח. כל שיחה עולה 0.1 יחידה.</p>
                    <label class="field"><span>טוקן</span><input class="input ltr-input" id="aToken" value="${esc(c.yemot_token)}" placeholder="מספר_מערכת:סיסמה"></label>
                    <div class="actions" style="margin-top:12px"><button class="btn btn-primary" id="aSaveToken"><i class="fas fa-save"></i> שמירה</button>
                        <button class="btn btn-outline" id="aTest"><i class="fas fa-phone-volume"></i> שיחת בדיקה</button></div>
                </div>
                <div class="card"><h3><i class="fas fa-key"></i> מפתח API</h3>
                    <p class="text-muted" style="margin-bottom:10px">שולחים אותו בכותרת <code class="ltr">Authorization: Bearer</code></p>
                    <div class="toolbar"><code class="ltr" style="word-break:break-all;font-size:.85rem">${esc(c.api_key)}</code></div>
                    <div class="actions" style="margin-top:12px"><button class="btn btn-secondary" id="aCopy"><i class="fas fa-copy"></i> העתקה</button>
                        <button class="btn btn-outline" id="aNewKey"><i class="fas fa-sync"></i> מפתח חדש</button></div>
                </div>
            </div>
            <div class="card"><h3><i class="fas fa-robot"></i> חיבור ל-Claude</h3>
                <p class="text-muted" style="margin-bottom:10px">אחרי החיבור Claude רואה את כל תיעוד ה-API ויכול לשלוח שיחות, לבדוק קודים, לראות את היומן, לשנות הגבלות ולעזור לשלב את האימות באתר שלך.</p>
                <label class="field"><span>כתובת המחבר (אישית — לא לשתף)</span></label>
                <div class="toolbar"><code class="ltr" style="word-break:break-all;font-size:.85rem">${esc(mcpUrl)}</code><button class="btn btn-sm btn-secondary" id="aCopyMcp"><i class="fas fa-copy"></i> העתקה</button></div>
                <div class="grid-2" style="margin-top:12px">
                    <div><b>Claude באתר / באפליקציה</b>
                        <ol style="margin:6px 18px 0;line-height:1.9"><li>הגדרות ← מחברים (Connectors)</li><li>הוספת מחבר מותאם אישית (Add custom connector)</li><li>שם: אימות טלפוני · כתובת: מדביקים את הכתובת למעלה</li><li>שמירה — וזהו</li></ol></div>
                    <div><b>Claude Code</b> — מריצים פקודה אחת:
                        <pre dir="ltr" style="${pre};margin-top:6px">claude mcp add --transport http otp ${esc(mcpUrl)}</pre>
                        <button class="btn btn-sm btn-outline" id="aCopyCmd"><i class="fas fa-copy"></i> העתקת הפקודה</button></div>
                </div>
            </div>
            <div class="card"><h3><i class="fas fa-sliders-h"></i> הגבלות</h3>
                <p class="text-muted" style="margin-bottom:10px">השיחות יוצאות מהמערכת שלך — כאן קובעים כמה ומתי.</p>
                <form class="form-grid" id="aLimits" style="grid-template-columns:repeat(3,minmax(0,1fr))">${limitsFields(c)}</form>
                <div class="actions" style="margin-top:12px"><button class="btn btn-primary" id="aSaveLimits"><i class="fas fa-save"></i> שמירת הגבלות</button></div>
            </div>
            <div class="card"><h3><i class="fas fa-code"></i> איך מתחברים</h3>
                <p style="margin:8px 0">1. שליחת שיחה — המשתמש מקבל צינתוק ממספר רנדומלי:</p>
                <pre dir="ltr" style="direction:ltr;background:#f8fafc;border:1px solid var(--border-color);border-radius:6px;padding:10px;overflow-x:auto;text-align:left">POST ${base}/send
Authorization: Bearer ${esc(c.api_key)}
{"phone": "0501234567"}

→ {"ok": true, "data": {"request_id": "...", "phone": "0501234567", "expires_in": ${c.code_ttl}}}</pre>
                <p style="margin:8px 0">2. המשתמש מקיש את 4 הספרות האחרונות של המספר שהתקשר, ובודקים:</p>
                <pre dir="ltr" style="direction:ltr;background:#f8fafc;border:1px solid var(--border-color);border-radius:6px;padding:10px;overflow-x:auto;text-align:left">POST ${base}/verify
Authorization: Bearer ${esc(c.api_key)}
{"request_id": "...", "code": "1234"}

→ {"ok": true, "data": {"verified": true, ...}}
→ {"ok": false, "error": {"code": "wrong_code", "message": "קוד שגוי (נותרו 4 ניסיונות)"}}</pre>
                <p class="text-muted">שגיאות אפשריות: invalid_phone, no_token, cooldown, phone_limit, daily_limit, yemot_error (ההודעה המלאה מימות המשיח ב-message, והתשובה המלאה ב-details.yemot_response), wrong_code, too_many_attempts, expired</p>
            </div>
            ${c.support_email ? `<div class="notice"><i class="fas fa-life-ring"></i><span>לתמיכה ובירורים: <a class="ltr" href="mailto:${esc(c.support_email)}">${esc(c.support_email)}</a></span></div>` : ''}
            <div class="card"><h3><i class="fas fa-lock"></i> סיסמה</h3>
                <div class="toolbar" style="margin-top:10px"><input class="input ltr-input" id="aPass" value="${esc(c.password)}" style="max-width:260px">
                    <button class="btn btn-outline" id="aSavePass"><i class="fas fa-save"></i> עדכון סיסמה</button></div>
            </div>`;
        $('#aSaveToken', el).onclick = async () => { try { await put('/me', { yemot_token: $('#aToken', el).value }); ok('נשמר'); AccountView.render(el); } catch (e) { fail(e); } };
        $('#aSaveLimits', el).onclick = async () => { try { await put('/me', formData($('#aLimits', el))); ok('ההגבלות נשמרו'); AccountView.render(el); } catch (e) { fail(e); } };
        $('#aSavePass', el).onclick = async () => { try { await put('/me', { password: $('#aPass', el).value }); ok('הסיסמה עודכנה'); } catch (e) { fail(e); } };
        $('#aTest', el).onclick = () => testDialog('/me/test');
        $('#aCopy', el).onclick = () => copy(c.api_key);
        $('#aCopyMcp', el).onclick = () => copy(mcpUrl);
        $('#aCopyCmd', el).onclick = () => copy(`claude mcp add --transport http otp ${mcpUrl}`);
        $('#aNewKey', el).onclick = async () => {
            if (!await confirmDialog('מפתח API חדש', 'המפתח הקיים יפסיק לעבוד מיד. להמשיך?')) return;
            try { await post('/me/apikey'); ok('נוצר מפתח חדש'); AccountView.render(el); } catch (e) { fail(e); }
        };
    }
};
