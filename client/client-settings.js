// ============================================================
//  client-settings.js — הגדרות (מנהל): שליחת מיילים, כניסה עם Google, נוסח מייל פרטי הכניסה
// ============================================================
import { partsChecks } from './client-customers.js';
import { get, put, post, esc, $, ok, fail } from './client-app.js';

export const SettingsView = {
    async render(el) {
        const s = await get('/admin/settings');
        el.innerHTML = `
            <div class="grid-2">
                <div class="card"><h3><i class="fas fa-envelope"></i> שליחת מיילים (Resend)</h3>
                    <div class="form-grid" style="margin-top:12px">
                        <label class="field full"><span>מפתח Resend</span><input class="input ltr-input" id="sKey" value="${esc(s.resend_api_key)}" placeholder="re_..."></label>
                        <label class="field full"><span>שולח (מאת)</span><input class="input" id="sFrom" dir="auto" value="${esc(s.mail_from)}"><small>בפורמט: שם &lt;כתובת@smti.uk&gt;</small></label>
                        <label class="field full"><span>כתובת האתר (לכפתור במייל)</span><input class="input ltr-input" id="sSite" value="${esc(s.site_url)}"></label>
                        <label class="field full"><span>מייל לתמיכה</span><input class="input ltr-input" id="sSupport" type="email" value="${esc(s.support_email)}"><small>מוצג ללקוחות באזור האישי ובשגיאות</small></label>
                        <label class="field full"><span>קישור לקניית יחידות</span><input class="input ltr-input" id="sUnits" value="${esc(s.units_url || '')}"><small>מוצג ללקוחות ליד יתרת היחידות</small></label>
                    </div>
                    <div class="toolbar" style="margin-top:12px"><input class="input ltr-input" id="sTestTo" type="email" placeholder="כתובת לבדיקה" style="max-width:240px">
                        <button class="btn btn-outline" id="sTest"><i class="fas fa-paper-plane"></i> מייל בדיקה</button></div>
                </div>
                <div class="card"><h3><i class="fab fa-google"></i> כניסה עם Google</h3>
                    <div class="form-grid" style="margin-top:12px">
                        <label class="check full"><input type="checkbox" id="sGoogle" ${s.google_enabled ? 'checked' : ''}> להציג "המשך עם Google" במסך הכניסה</label>
                        <label class="field full"><span>Google Client ID</span><input class="input ltr-input" id="sGid" value="${esc(s.google_client_id)}"></label>
                    </div>
                </div>
            </div>
            <div class="card"><h3><i class="fas fa-file-alt"></i> נוסח מייל פרטי הכניסה ללקוח</h3>
                <p class="text-muted" style="margin-bottom:10px">אפשר להשתמש ב-{שם} וב-{מייל}. לפני כל שליחה אפשר עוד לשנות את הנוסח ולבחור מה לכלול.</p>
                <div class="form-grid">
                    <label class="field full"><span>נושא</span><input class="input" id="tSubject" value="${esc(s.welcome_subject)}"></label>
                    <label class="field full"><span>כותרת</span><input class="input" id="tTitle" value="${esc(s.welcome_title)}"></label>
                    <label class="field full"><span>תוכן</span><textarea class="input" id="tBody" rows="6">${esc(s.welcome_body)}</textarea></label>
                    <label class="field"><span>טקסט הכפתור</span><input class="input" id="tButton" value="${esc(s.welcome_button)}"><small>ריק = בלי כפתור</small></label>
                    <div class="full" style="font-weight:700;color:var(--text-strong)">מה לכלול במייל (ברירת מחדל)</div>
                    <div class="full" id="tParts" style="display:flex;flex-wrap:wrap;gap:6px 16px">${partsChecks(String(s.welcome_parts || '').split(','))}</div>
                    <label class="field full"><span>טקסט "חיבור ל-Claude"</span><textarea class="input" id="tClaude" rows="2">${esc(s.welcome_claude_text)}</textarea></label>
                    <label class="field full"><span>טקסט "תיעוד API"</span><textarea class="input" id="tDocs" rows="2">${esc(s.welcome_docs_text)}</textarea></label>
                </div>
            </div>
            <div class="actions"><button class="btn btn-primary" id="sSave"><i class="fas fa-save"></i> שמירה</button></div>`;
        $('#sSave', el).onclick = async () => {
            try {
                await put('/admin/settings', {
                    resend_api_key: $('#sKey', el).value, mail_from: $('#sFrom', el).value, site_url: $('#sSite', el).value, support_email: $('#sSupport', el).value,
                    google_enabled: $('#sGoogle', el).checked, google_client_id: $('#sGid', el).value,
                    welcome_subject: $('#tSubject', el).value, welcome_title: $('#tTitle', el).value, welcome_body: $('#tBody', el).value, welcome_button: $('#tButton', el).value,
                    welcome_parts: [...el.querySelectorAll('#tParts input:checked')].map(i => i.name.replace(/^p_/, '')),
                    welcome_claude_text: $('#tClaude', el).value, welcome_docs_text: $('#tDocs', el).value, units_url: $('#sUnits', el).value
                });
                ok('ההגדרות נשמרו');
            } catch (e) { fail(e); }
        };
        $('#sTest', el).onclick = async () => {
            try { const r = await post('/admin/settings/test-mail', { to: $('#sTestTo', el).value.trim() }); ok(`מייל בדיקה נשלח ל-${r.to}`); } catch (e) { fail(e); }
        };
    }
};
