// ============================================================
//  client-account.js — החשבון שלי (לקוח): מצב, חיבור ל-Claude, מפתח API, שיחת בדיקה
// ============================================================
import { get, put, post, del, esc, $, ok, fail, confirmDialog, copy, dt, unitsFmt, refreshYemot } from './client-app.js';
import { testDialog } from './client-customers.js';

export const AccountView = {
    async render(el) {
        const c = await get('/me');
        const mcpUrl = `${location.origin}/otp/mcp`;
        const addLink = `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=${encodeURIComponent('אימות טלפוני')}&connectorUrl=${encodeURIComponent(mcpUrl)}`;
        const s = c.stats, y = c.yemot || {};
        el.innerHTML = `
            <div class="stats-row" style="grid-template-columns:repeat(5,minmax(0,1fr))">
                <div class="stat-card"><div class="stat-ico ${c.token_set ? 'green' : 'amber'}"><i class="fas fa-${c.token_set ? 'server' : 'hourglass-half'}"></i></div><div><div class="stat-label">מערכת בימות המשיח</div><div class="stat-value ltr num" style="font-size:1.05rem">${c.token_set ? esc(y.system || '—') : 'ממתין לחיבור'}</div></div></div>
                <div class="stat-card"><div class="stat-ico ${y.error ? 'amber' : 'violet'}"><i class="fas fa-coins"></i></div><div><div class="stat-label">יחידות במערכת</div><div class="stat-value num">${y.connected ? (y.error ? '—' : unitsFmt(y.units)) : '—'}</div>${c.units_url ? `<a href="${esc(c.units_url)}" target="_blank" rel="noopener" style="font-size:.8rem">קניית יחידות <i class="fas fa-external-link-alt"></i></a>` : ''}</div></div>
                <div class="stat-card"><div class="stat-ico"><i class="fas fa-phone-volume"></i></div><div><div class="stat-label">שיחות היום</div><div class="stat-value num">${s.today}</div></div></div>
                <div class="stat-card"><div class="stat-ico violet"><i class="fas fa-calendar-alt"></i></div><div><div class="stat-label">שיחות החודש</div><div class="stat-value num">${s.month}</div></div></div>
                <div class="stat-card"><div class="stat-ico green"><i class="fas fa-user-check"></i></div><div><div class="stat-label">אומתו החודש</div><div class="stat-value num">${s.month_verified}</div></div></div>
            </div>
            ${y.error ? `<div class="notice warning"><i class="fas fa-exclamation-triangle"></i><span>לא הצלחנו לבדוק את המערכת בימות המשיח: ${esc(y.error)}</span></div>` : ''}
            ${!c.token_set && c.token_by_admin ? '<div class="notice warning"><i class="fas fa-hourglass-half"></i><span>מנהל השירות עוד לא חיבר את המערכת שלך לימות המשיח. ברגע שיחבר — אפשר להתחיל.</span></div>' : ''}

            <div class="card"><div class="card-head" style="margin-bottom:4px"><h3><i class="fas fa-robot"></i> חיבור ל-Claude</h3>
                    ${c.claude_connected_at ? '<span class="badge badge-success"><i class="fas fa-check-circle"></i> מחובר</span>' : '<span class="badge">לא מחובר</span>'}</div>
                ${c.claude_connected_at
                    ? `<p style="margin:4px 0 12px">Claude מחובר לחשבון שלך מאז ${dt(c.claude_connected_at)}${c.claude_last_used_at ? ` · שימוש אחרון ${dt(c.claude_last_used_at)}` : ''}.</p>
                       <div class="actions"><button class="btn btn-danger" id="claudeOff"><i class="fas fa-unlink"></i> ניתוק</button>
                       <a class="btn btn-outline" href="${addLink}" target="_blank" rel="noopener"><i class="fas fa-redo"></i> חיבור מחדש</a></div>
                       <p class="text-muted" style="margin:10px 0 0;font-size:.85rem">הסרתם את המחבר ב-Claude? Claude לא מודיע על כך לאתר, ולכן כדאי ללחוץ גם כאן על "ניתוק". בלי ניתוק, הגישה נשארת פתוחה.</p>`
                    : `<p class="text-muted" style="margin:4px 0 12px">Claude יקבל את התיעוד ויוכל לשלב את האימות באתר שלך, לשלוח שיחות ולראות את היומן.</p>
                       <a class="btn btn-primary" href="${addLink}" target="_blank" rel="noopener" style="height:44px;padding:0 22px;font-size:1rem"><i class="fas fa-plus-circle"></i> הוספה ל-Claude</a>
                       <p style="margin:12px 0 0;line-height:1.9">נפתח Claude עם המחבר מוכן ← לוחצים <b>הוספה</b> ← נכנסים עם החשבון הזה ומאשרים. זהו.</p>`}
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

        $('#cpKey', el).onclick = () => copy(c.api_key);
        $('#test', el).onclick = () => testDialog('/me/test', () => { refreshYemot(true); });
        const off = $('#claudeOff', el);
        if (off) off.onclick = async () => {
            if (!await confirmDialog('ניתוק Claude', 'Claude יפסיק לגשת לחשבון מיד. אפשר להתחבר שוב בכל רגע. לנתק?', { okLabel: 'ניתוק', danger: true })) return;
            try { await del('/me/claude'); ok('Claude נותק'); AccountView.render(el); } catch (e) { fail(e); }
        };
        $('#savePw', el).onclick = async () => { try { await put('/me', { password: $('#pw', el).value }); ok('הסיסמה עודכנה'); } catch (e) { fail(e); } };
        const st = $('#saveTok', el);
        if (st) st.onclick = async () => { try { await put('/me', { yemot_token: $('#tok', el).value }); ok('נשמר'); refreshYemot(true); AccountView.render(el); } catch (e) { fail(e); } };
        $('#newKey', el).onclick = async () => {
            if (!await confirmDialog('מפתח API חדש', 'המפתח הקיים יפסיק לעבוד מיד, ותצטרכו לעדכן את המפתח החדש באתר שלכם. החיבור ל-Claude לא ייפגע. להמשיך?')) return;
            try { await post('/me/apikey'); ok('נוצר מפתח חדש'); AccountView.render(el); } catch (e) { fail(e); }
        };
    }
};
