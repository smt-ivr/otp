// ============================================================
//  client-account.js — החשבון שלי (לקוח): מצב, חיבור ל-Claude, מפתח API, שיחת בדיקה
// ============================================================
import { get, put, post, esc, $, ok, fail, confirmDialog, copy } from './client-app.js';
import { testDialog } from './client-customers.js';

export const AccountView = {
    async render(el) {
        const c = await get('/me');
        const mcpUrl = `${location.origin}/otp/mcp`;
        const addLink = `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=${encodeURIComponent('אימות טלפוני')}&connectorUrl=${encodeURIComponent(mcpUrl)}`;
        const ccPrompt = `תחבר אותי לשירות האימות הטלפוני: הרץ את הפקודה claude mcp add --transport http otp ${mcpUrl} ואחרי זה תגיד לי לכתוב /mcp, לבחור otp ולאשר בדפדפן.`;
        const s = c.stats;
        el.innerHTML = `
            <div class="stats-row">
                <div class="stat-card"><div class="stat-ico ${c.token_set ? 'green' : 'amber'}"><i class="fas fa-${c.token_set ? 'check-circle' : 'hourglass-half'}"></i></div><div><div class="stat-label">ימות המשיח</div><div class="stat-value" style="font-size:1.05rem">${c.token_set ? 'מחובר' : 'ממתין לחיבור'}</div></div></div>
                <div class="stat-card"><div class="stat-ico"><i class="fas fa-phone-volume"></i></div><div><div class="stat-label">שיחות היום</div><div class="stat-value num">${s.today}</div></div></div>
                <div class="stat-card"><div class="stat-ico violet"><i class="fas fa-calendar-alt"></i></div><div><div class="stat-label">שיחות החודש</div><div class="stat-value num">${s.month}</div></div></div>
                <div class="stat-card"><div class="stat-ico green"><i class="fas fa-user-check"></i></div><div><div class="stat-label">אומתו החודש</div><div class="stat-value num">${s.month_verified}</div></div></div>
            </div>
            ${!c.token_set && c.token_by_admin ? '<div class="notice warning"><i class="fas fa-hourglass-half"></i><span>מנהל השירות עוד לא חיבר את המערכת שלך לימות המשיח. ברגע שיחבר — אפשר להתחיל.</span></div>' : ''}

            <div class="card"><h3><i class="fas fa-robot"></i> חיבור ל-Claude</h3>
                <p class="text-muted" style="margin:4px 0 12px">Claude יקבל את התיעוד ויוכל לשלב את האימות באתר שלך, לשלוח שיחות ולראות את היומן.</p>
                <a class="btn btn-primary" href="${addLink}" target="_blank" rel="noopener" style="height:44px;padding:0 22px;font-size:1rem"><i class="fas fa-plus-circle"></i> הוספה ל-Claude</a>
                <p style="margin:12px 0 0;line-height:1.9">נפתח Claude עם המחבר מוכן ← לוחצים <b>הוספה</b> ← נכנסים עם החשבון הזה ומאשרים. זהו.</p>
                <div class="toolbar" style="margin-top:10px"><span class="text-muted">לשליחה למישהו אחר:</span><code class="ltr">${esc(location.origin)}/otp/claude</code><button class="btn btn-sm btn-outline" id="cpShort"><i class="fas fa-copy"></i></button></div>
                <details style="margin-top:10px"><summary class="text-muted" style="cursor:pointer">משתמשים ב-Claude Code?</summary>
                    <p style="margin:8px 0 6px">מעתיקים ומדביקים בשיחה — Claude יעשה את השאר:</p>
                    <div style="background:#f8fafc;border:1px solid var(--border-color);border-radius:6px;padding:10px">${esc(ccPrompt)}</div>
                    <button class="btn btn-sm btn-secondary" id="cpPrompt" style="margin-top:8px"><i class="fas fa-copy"></i> העתקה</button></details>
            </div>

            <div class="grid-2">
                <div class="card"><h3><i class="fas fa-key"></i> מפתח API</h3>
                    <p class="text-muted" style="margin:4px 0 10px">למתכנת שמחבר את האתר. <a href="#docs">תיעוד API</a></p>
                    <code class="ltr" style="word-break:break-all;font-size:.85rem">${esc(c.api_key)}</code>
                    <div class="actions" style="margin-top:12px"><button class="btn btn-secondary" id="cpKey"><i class="fas fa-copy"></i> העתקה</button>
                        <button class="btn btn-outline" id="newKey"><i class="fas fa-sync"></i> מפתח חדש</button></div>
                </div>
                <div class="card"><h3><i class="fas fa-phone-volume"></i> בדיקה</h3>
                    <p class="text-muted" style="margin:4px 0 10px">שולחים שיחה לטלפון שלך ומוודאים שהכל עובד.</p>
                    <button class="btn btn-primary" id="test" ${c.token_set ? '' : 'disabled'}><i class="fas fa-phone"></i> שיחת בדיקה</button>
                </div>
            </div>

            ${c.token_by_admin ? '' : `<div class="card"><h3><i class="fas fa-plug"></i> טוקן ימות המשיח</h3>
                <div class="toolbar" style="margin-top:10px"><input class="input ltr-input" id="tok" value="${esc(c.yemot_token || '')}" placeholder="מספר_מערכת:סיסמה" style="max-width:320px">
                    <button class="btn btn-outline" id="saveTok"><i class="fas fa-save"></i> שמירה</button></div></div>`}

            <div class="card"><h3><i class="fas fa-lock"></i> סיסמה</h3>
                <div class="toolbar" style="margin-top:10px"><input class="input ltr-input" id="pw" value="${esc(c.password)}" style="max-width:260px">
                    <button class="btn btn-outline" id="savePw"><i class="fas fa-save"></i> עדכון</button></div></div>
            ${c.support_email ? `<div class="notice"><i class="fas fa-life-ring"></i><span>לתמיכה: <a class="ltr" href="mailto:${esc(c.support_email)}">${esc(c.support_email)}</a></span></div>` : ''}`;

        $('#cpShort', el).onclick = () => copy(`${location.origin}/otp/claude`);
        $('#cpPrompt', el).onclick = () => copy(ccPrompt);
        $('#cpKey', el).onclick = () => copy(c.api_key);
        $('#test', el).onclick = () => testDialog('/me/test');
        $('#savePw', el).onclick = async () => { try { await put('/me', { password: $('#pw', el).value }); ok('הסיסמה עודכנה'); } catch (e) { fail(e); } };
        const st = $('#saveTok', el);
        if (st) st.onclick = async () => { try { await put('/me', { yemot_token: $('#tok', el).value }); ok('נשמר'); AccountView.render(el); } catch (e) { fail(e); } };
        $('#newKey', el).onclick = async () => {
            if (!await confirmDialog('מפתח API חדש', 'המפתח הקיים יפסיק לעבוד מיד, וגם Claude יתנתק (צריך להתחבר שוב). להמשיך?')) return;
            try { await post('/me/apikey'); ok('נוצר מפתח חדש'); AccountView.render(el); } catch (e) { fail(e); }
        };
    }
};
