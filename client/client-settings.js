// ============================================================
//  client-settings.js — הגדרות (מנהל): שליחת מיילים, כניסה עם Google, נוסח מייל פרטי הכניסה
// ============================================================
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
                <p class="text-muted" style="margin-bottom:10px">אפשר להשתמש ב-{שם} וב-{מייל}. פרטי הכניסה (מייל, סיסמה, כתובת האתר) מתווספים אוטומטית.</p>
                <div class="form-grid">
                    <label class="field full"><span>נושא</span><input class="input" id="tSubject" value="${esc(s.welcome_subject)}"></label>
                    <label class="field full"><span>כותרת</span><input class="input" id="tTitle" value="${esc(s.welcome_title)}"></label>
                    <label class="field full"><span>תוכן</span><textarea class="input" id="tBody" rows="6">${esc(s.welcome_body)}</textarea></label>
                    <label class="field"><span>טקסט הכפתור</span><input class="input" id="tButton" value="${esc(s.welcome_button)}"></label>
                </div>
            </div>
            <div class="actions"><button class="btn btn-primary" id="sSave"><i class="fas fa-save"></i> שמירה</button></div>`;
        $('#sSave', el).onclick = async () => {
            try {
                await put('/admin/settings', {
                    resend_api_key: $('#sKey', el).value, mail_from: $('#sFrom', el).value, site_url: $('#sSite', el).value, support_email: $('#sSupport', el).value,
                    google_enabled: $('#sGoogle', el).checked, google_client_id: $('#sGid', el).value,
                    welcome_subject: $('#tSubject', el).value, welcome_title: $('#tTitle', el).value, welcome_body: $('#tBody', el).value, welcome_button: $('#tButton', el).value
                });
                ok('ההגדרות נשמרו');
            } catch (e) { fail(e); }
        };
        $('#sTest', el).onclick = async () => {
            try { const r = await post('/admin/settings/test-mail', { to: $('#sTestTo', el).value.trim() }); ok(`מייל בדיקה נשלח ל-${r.to}`); } catch (e) { fail(e); }
        };
    }
};
