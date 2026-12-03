// ============================================================
//  client-customers.js — ניהול לקוחות (מנהל)
//  לכל לקוח: שם, מייל, סיסמה, טוקן ימות המשיח, מפתח API
// ============================================================
import { get, post, put, del, esc, $, $$, modal, confirmDialog, ok, fail, emptyState, formData, dt, copy, enterAsCustomer, unitsFmt } from './client-app.js';

// שדות ההגבלות (משותף למנהל וללקוח). 0 = ללא הגבלה
export function limitsFields(c = {}) {
    const f = (name, label, def, hint, min, max) => `<label class="field"><span>${label}</span>
        <input class="input" type="number" name="${name}" min="${min}" max="${max}" value="${c[name] ?? def}"><small>${hint}</small></label>`;
    return f('code_ttl', 'תוקף הקוד (שניות)', 300, 'כמה זמן אפשר להקיש את הקוד אחרי השיחה', 30, 3600)
        + f('max_attempts', 'ניסיונות שגויים', 5, 'אחרי זה צריך שיחה חדשה', 1, 50)
        + f('cooldown', 'המתנה בין שיחות לאותו מספר (שניות)', 60, '0 = בלי המתנה', 0, 3600)
        + f('phone_daily', 'מקסימום שיחות לאותו מספר ב-24 שעות', 10, '0 = ללא הגבלה', 0, 1000)
        + f('daily_limit', 'מקסימום שיחות בסה"כ ב-24 שעות', 0, '0 = ללא הגבלה', 0, 1000000)
        + f('tzintuk_timeout', 'משך הצינתוק (שניות)', 9, 'עד 16 שניות', 1, 16);
}

function customerForm(c = {}) {
    return `<form class="form-grid">
        <label class="field"><span>שם</span><input class="input" name="name" required value="${esc(c.name || '')}"></label>
        <label class="field"><span>מייל</span><input class="input ltr-input" name="email" type="email" required value="${esc(c.email || '')}"><small>לכניסה (גם עם Google) ולשליחת פרטי הכניסה</small></label>
        <label class="field"><span>סיסמה</span><input class="input ltr-input" name="password" value="${esc(c.password || '')}"></label>
        <label class="field"><span>טוקן ימות המשיח</span><input class="input ltr-input" name="yemot_token" value="${esc(c.yemot_token || '')}" placeholder="מספר_מערכת:סיסמה"></label>
        <label class="check full"><input type="checkbox" name="token_by_admin" ${c.token_by_admin ? 'checked' : ''}> הטוקן מנוהל על ידי (הלקוח לא רואה ולא משנה אותו)</label>
        <div class="full" style="font-weight:700;color:var(--text-strong);margin-top:4px"><i class="fas fa-sliders-h" style="color:var(--primary-color)"></i> הגבלות</div>
        ${limitsFields(c)}
        <label class="field full"><span>הערות</span><textarea class="input" name="notes">${esc(c.notes || '')}</textarea></label>
        <label class="check full"><input type="checkbox" name="active" ${c.active === 0 ? '' : 'checked'}> פעיל</label>
        ${c.id ? '' : '<label class="check full"><input type="checkbox" name="send_welcome" checked> שליחת מייל עם פרטי הכניסה</label>'}
    </form>`;
}

// מייל פרטי כניסה: עורכים מה כתוב ומה נשלח, רואים תצוגה מקדימה ושולחים
const PARTS = [['login', 'פרטי כניסה (מייל וכתובת האתר)'], ['password', 'סיסמה'], ['claude', 'חיבור ל-Claude'], ['docs', 'תיעוד API'], ['google', 'הערה על כניסה עם Google']];
export const partsChecks = (sel, prefix = 'p_') => PARTS.map(([k, l]) => `<label class="check"><input type="checkbox" name="${prefix}${k}" ${sel.includes(k) ? 'checked' : ''}> ${l}</label>`).join('');
export async function welcomeDialog(c) {
    const url = `/admin/customers/${c.id}/welcome`;
    const p = await post(url, {});
    const d = p.defaults;
    const fields = m => {
        const f = formData($('form', m));
        return { subject: f.subject, title: f.title, body: f.body, button: f.button, claude_text: f.claude_text, docs_text: f.docs_text,
            parts: PARTS.map(([k]) => k).filter(k => f['p_' + k]) };
    };
    modal({
        title: `מייל פרטי כניסה — ${c.name}`, icon: 'fa-envelope', wide: true,
        body: `<div class="mail-meta"><span>אל:</span> <b class="ltr">${esc(p.to)}</b> <span>מאת:</span> <b dir="auto">${esc(p.from || '—')}</b></div>
            <div class="grid-2" style="align-items:start">
              <form class="form-grid">
                <label class="field full"><span>נושא</span><input class="input" name="subject" value="${esc(d.subject)}"></label>
                <label class="field full"><span>כותרת</span><input class="input" name="title" value="${esc(d.title)}"></label>
                <label class="field full"><span>תוכן</span><textarea class="input" name="body" rows="6">${esc(d.body)}</textarea><small>אפשר {שם} ו-{מייל}. שורה ריקה = פסקה חדשה</small></label>
                <label class="field full"><span>טקסט הכפתור</span><input class="input" name="button" value="${esc(d.button)}"><small>ריק = בלי כפתור</small></label>
                <div class="full" style="font-weight:700;color:var(--text-strong)">מה לכלול במייל</div>
                <div class="full" style="display:flex;flex-wrap:wrap;gap:6px 16px">${partsChecks(d.parts)}</div>
                <label class="field full"><span>טקסט "חיבור ל-Claude"</span><textarea class="input" name="claude_text" rows="2">${esc(d.claude_text)}</textarea></label>
                <label class="field full"><span>טקסט "תיעוד API"</span><textarea class="input" name="docs_text" rows="2">${esc(d.docs_text)}</textarea></label>
                <small class="full text-muted">השינויים כאן חלים על המייל הזה בלבד. הנוסח הקבוע נמצא בהגדרות.</small>
              </form>
              <iframe class="mail-frame" title="תצוגה מקדימה" style="min-height:560px"></iframe>
            </div>
            ${p.mail_ready ? '' : '<div class="notice warning" style="margin:10px 0 0"><i class="fas fa-exclamation-triangle"></i><span>שליחת מיילים עדיין לא הוגדרה — הזינו מפתח Resend בהגדרות.</span></div>'}`,
        onOpen: m => {
            $('iframe', m).srcdoc = p.html;
            let t;
            const upd = () => { clearTimeout(t); t = setTimeout(async () => { try { $('iframe', m).srcdoc = (await post(url, fields(m))).html; } catch (e) { fail(e); } }, 400); };
            $('form', m).addEventListener('input', upd);
            $('form', m).addEventListener('change', upd);
        },
        buttons: [{ label: 'שליחה', cls: 'btn-primary', icon: 'fa-paper-plane', action: async m => { const r = await post(url, { ...fields(m), send: true }); ok(`המייל נשלח ל-${r.to}`); } }, { label: 'סגירה' }]
    });
}

// שיחת בדיקה (משותף למנהל וללקוח)
export function testDialog(path, onDone) {
    let reqId = null;
    modal({
        title: 'שיחת בדיקה', icon: 'fa-phone-volume',
        body: `<form class="form-grid">
            <label class="field full"><span>טלפון</span><input class="input ltr-input" id="tPhone" placeholder="0501234567"></label>
            <label class="field full"><span>4 הספרות האחרונות של המספר שהתקשר</span><input class="input ltr-input" id="tCode" maxlength="4" inputmode="numeric" disabled></label>
        </form><div id="tOut" style="margin-top:10px"></div>`,
        buttons: [{ label: 'שליחת שיחה', cls: 'btn-primary', icon: 'fa-phone', action: async m => {
            if (!reqId) {
                const r = await post(path, { phone: $('#tPhone', m).value });
                reqId = r.request_id;
                $('#tCode', m).disabled = false; $('#tCode', m).focus();
                $('.modal-footer .btn-primary', m).innerHTML = '<i class="fas fa-check"></i>אימות';
                $('#tOut', m).innerHTML = '<div class="notice"><i class="fas fa-info-circle"></i><span>השיחה יצאה. הקישו את 4 הספרות האחרונות של המספר שהתקשר.</span></div>';
            } else {
                await post(path, { request_id: reqId, code: $('#tCode', m).value });
                $('#tOut', m).innerHTML = '<div class="notice" style="background:#ecfdf5;border-color:#a7f3d0;color:#065f46"><i class="fas fa-check-circle"></i><span>אומת בהצלחה!</span></div>';
                ok('אומת בהצלחה');
            }
            if (onDone) onDone();
            return false;
        } }, { label: 'סגירה' }]
    });
}

export const CustomersView = {
    async render(el) {
        const list = await get('/admin/customers');
        const reload = () => CustomersView.render(el);
        el.innerHTML = `
            <div class="page-head">
                <div><h2><i class="fas fa-users"></i> לקוחות</h2><p>כל לקוח מתחבר עם הטוקן שלו בימות המשיח ומקבל מפתח API משלו</p></div>
                <div class="actions"><div class="search-box"><i class="fas fa-search"></i><input class="input" id="q" placeholder="חיפוש"></div>
                    <button class="btn btn-primary" id="btnNew"><i class="fas fa-plus"></i> לקוח חדש</button></div>
            </div>
            <div class="card flush">${list.length ? `<div class="table-container"><table class="modern-table">
                <thead><tr><th>לקוח</th><th>מייל</th><th>מצב</th><th>ימות המשיח</th><th>מפתח API</th><th>Claude</th><th>החודש</th><th>כניסה אחרונה</th><th></th></tr></thead>
                <tbody>${list.map(c => `<tr data-id="${c.id}" data-q="${esc((c.name + ' ' + c.email).toLowerCase())}">
                    <td><b style="color:var(--text-strong)">${esc(c.name)}</b>${c.notes ? `<div class="text-muted">${esc(c.notes)}</div>` : ''}</td>
                    <td><span class="ltr">${esc(c.email)}</span></td>
                    <td>${c.active ? '<span class="badge badge-success">פעיל</span>' : '<span class="badge badge-danger">מושבת</span>'}</td>
                    <td>${c.yemot_token
                        ? `<div class="ltr num" style="font-weight:700">${esc(c.yemot_system || '—')}</div>${c.yemot_error ? `<div style="color:#b91c1c;font-size:.75rem;max-width:200px" title="${esc(c.yemot_error)}">${esc(c.yemot_error.slice(0, 60))}</div>` : `<div class="text-muted" style="font-size:.8rem"><span class="num">${unitsFmt(c.yemot_units)}</span> יחידות</div>`}`
                        : '<span class="badge badge-warning">אין טוקן</span>'}${c.token_by_admin ? ' <span class="badge badge-primary" title="הטוקן מנוהל על ידי">מנהל</span>' : ''}</td>
                    <td><code class="ltr" style="font-size:.78rem">${esc(c.api_key.slice(0, 12))}…</code> <button class="icon-btn" data-copy title="העתקה"><i class="fas fa-copy"></i></button></td>
                    <td>${c.claude_connected_at ? `<span class="badge badge-success" title="מחובר מאז ${esc(dt(c.claude_connected_at))} · שימוש אחרון: ${esc(dt(c.claude_last_used_at))}">מחובר</span> <button class="icon-btn danger" data-claude-off title="ניתוק Claude"><i class="fas fa-unlink"></i></button>` : '<span class="text-muted">—</span>'}</td>
                    <td class="num">${c.month_verified} / ${c.month_calls}</td>
                    <td class="num text-muted">${dt(c.last_login_at)}</td>
                    <td class="td-actions">
                        <button class="btn btn-sm btn-outline" data-enter title="כניסה כלקוח"><i class="fas fa-sign-in-alt"></i> כניסה</button>
                        <button class="icon-btn" data-test title="שיחת בדיקה"><i class="fas fa-phone-volume"></i></button>
                        <button class="icon-btn" data-mail title="מייל פרטי כניסה"><i class="fas fa-envelope"></i></button>
                        <button class="icon-btn" data-edit title="עריכה"><i class="fas fa-pen"></i></button>
                        <button class="icon-btn danger" data-del title="מחיקה"><i class="fas fa-trash"></i></button></td></tr>`).join('')}</tbody></table></div>`
                : emptyState('fa-users', 'אין עדיין לקוחות', 'מוסיפים לקוח עם שם, מייל, סיסמה וטוקן של ימות המשיח.', '<button class="btn btn-primary" data-new><i class="fas fa-plus"></i> לקוח חדש</button>')}</div>`;

        const openNew = () => modal({
            title: 'לקוח חדש', icon: 'fa-user-plus', body: customerForm(),
            buttons: [{ label: 'יצירה', cls: 'btn-primary', icon: 'fa-check', action: async m => {
                const f = formData($('form', m));
                const c = await post('/admin/customers', f);
                ok('הלקוח נוצר');
                await reload();
                if (f.send_welcome) welcomeDialog(c).catch(fail);
            } }, { label: 'ביטול' }]
        });
        $('#btnNew', el).onclick = openNew;
        const n = $('[data-new]', el);
        if (n) n.onclick = openNew;
        $('#q', el).oninput = e => { const v = e.target.value.trim().toLowerCase(); $$('tbody tr', el).forEach(tr => { tr.style.display = tr.dataset.q.includes(v) ? '' : 'none'; }); };

        const row = b => list.find(c => c.id === +b.closest('tr').dataset.id);
        $$('[data-copy]', el).forEach(b => b.onclick = () => copy(row(b).api_key));
        $$('[data-enter]', el).forEach(b => b.onclick = async () => { try { enterAsCustomer(await post(`/admin/customers/${row(b).id}/impersonate`)); } catch (e) { fail(e); } });
        $$('[data-test]', el).forEach(b => b.onclick = () => testDialog(`/admin/customers/${row(b).id}/test`));
        $$('[data-mail]', el).forEach(b => b.onclick = () => welcomeDialog(row(b)).catch(fail));
        $$('[data-claude-off]', el).forEach(b => b.onclick = async () => {
            const c = row(b);
            if (!await confirmDialog('ניתוק Claude', `לנתק את Claude מהחשבון של ${esc(c.name)}?`, { okLabel: 'ניתוק', danger: true })) return;
            try { await del(`/admin/customers/${c.id}/claude`); ok('Claude נותק'); reload(); } catch (e) { fail(e); }
        });
        $$('[data-edit]', el).forEach(b => b.onclick = () => {
            const c = row(b);
            modal({ title: c.name, icon: 'fa-user', body: customerForm(c) + `<div class="field" style="margin-top:12px"><span>מפתח API</span>
                    <div class="toolbar"><code class="ltr" style="word-break:break-all">${esc(c.api_key)}</code></div></div>`,
                buttons: [
                    { label: 'שמירה', cls: 'btn-primary', icon: 'fa-save', action: async m => { await put(`/admin/customers/${c.id}`, formData($('form', m))); ok('נשמר'); reload(); } },
                    { label: 'מחיקת היומן', icon: 'fa-eraser', cls: 'btn-danger', action: async () => {
                        if (!await confirmDialog('מחיקת היומן', `כל היסטוריית השיחות של ${esc(c.name)} תימחק. להמשיך?`, { okLabel: 'מחיקה', danger: true })) return false;
                        const r = await del('/admin/log', { customer_id: c.id }); ok(`נמחקו ${r.deleted} רשומות`); reload();
                    } },
                    { label: 'מפתח API חדש', icon: 'fa-sync', action: async () => {
                        if (!await confirmDialog('מפתח API חדש', 'המפתח הקיים יפסיק לעבוד מיד. להמשיך?')) return false;
                        await put(`/admin/customers/${c.id}`, { new_api_key: true }); ok('נוצר מפתח חדש'); reload();
                    } },
                    { label: 'ביטול' }] });
        });
        $$('[data-del]', el).forEach(b => b.onclick = async () => {
            const c = row(b);
            if (!await confirmDialog(`מחיקת ${c.name}`, 'הלקוח וכל היסטוריית השיחות שלו יימחקו. לא ניתן לשחזר.', { okLabel: 'מחיקה', danger: true })) return;
            try { await del(`/admin/customers/${c.id}`); ok('נמחק'); reload(); } catch (e) { fail(e); }
        });
    }
};
