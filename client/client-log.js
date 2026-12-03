// ============================================================
//  client-log.js — יומן שיחות אימות
// ============================================================
import { get, del, esc, $, $$, state, statusBadge, dt, emptyState, confirmDialog, ok, fail } from './client-app.js';

export const LogView = {
    async render(el) {
        const isAdmin = state.user.role === 'admin';
        const customers = isAdmin ? await get('/admin/customers') : [];
        el.innerHTML = `
            <div class="toolbar" style="margin-bottom:12px">
                ${isAdmin ? `<select class="input" id="fCust" style="max-width:220px"><option value="">כל הלקוחות</option>${customers.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select>` : ''}
                <select class="input" id="fStatus" style="max-width:160px"><option value="">כל המצבים</option><option value="verified">אומת</option><option value="pending">ממתין</option><option value="failed">נכשל</option><option value="expired">פג תוקף</option><option value="error">שגיאה</option></select>
                <div class="search-box"><i class="fas fa-search"></i><input class="input" id="fPhone" placeholder="חיפוש טלפון"></div>
                ${isAdmin ? '<button class="btn btn-danger" id="delAll" style="margin-right:auto"><i class="fas fa-eraser"></i> מחיקת יומן</button>' : ''}
            </div>
            <div class="card flush" id="logBox"></div>`;
        const load = async () => {
            const q = new URLSearchParams();
            if (isAdmin && $('#fCust', el).value) q.set('customer_id', $('#fCust', el).value);
            if ($('#fStatus', el).value) q.set('status', $('#fStatus', el).value);
            if ($('#fPhone', el).value.trim()) q.set('phone', $('#fPhone', el).value.trim());
            const list = await get('/log?' + q);
            $('#logBox', el).innerHTML = list.length ? `<div class="table-container"><table class="modern-table">
                <thead><tr><th>זמן</th>${isAdmin ? '<th>לקוח</th>' : ''}<th>טלפון</th><th>מצב</th><th>ניסיונות</th><th>מקור</th><th>שגיאה</th>${isAdmin ? '<th></th>' : ''}</tr></thead>
                <tbody>${list.map(r => `<tr><td class="num">${dt(r.created_at)}</td>${isAdmin ? `<td>${esc(r.customer_name)}</td>` : ''}
                    <td><span class="ltr num">${esc(r.phone)}</span></td><td>${statusBadge(r.status)}</td><td class="num">${r.attempts}</td>
                    <td>${{ test: 'בדיקה', claude: 'Claude' }[r.source] || 'API'}</td><td style="white-space:pre-wrap;word-break:break-word;min-width:260px;color:#b91c1c;font-size:.8rem">${esc(r.error || '')}</td>${isAdmin ? `<td class="td-actions"><button class="icon-btn danger" data-del="${esc(r.id)}" title="מחיקה"><i class="fas fa-trash"></i></button></td>` : ''}</tr>`).join('')}</tbody></table></div>`
                : emptyState('fa-history', 'אין שיחות');
            $$('[data-del]', el).forEach(b => b.onclick = async () => { try { await del('/admin/log', { id: b.dataset.del }); b.closest('tr').remove(); } catch (e) { fail(e); } });
        };
        const da = $('#delAll', el);
        if (da) da.onclick = async () => {
            const cid = $('#fCust', el).value;
            const name = cid ? $('#fCust', el).selectedOptions[0].textContent : 'כל הלקוחות';
            if (!await confirmDialog('מחיקת יומן', `למחוק את כל היומן של ${esc(name)}? לא ניתן לשחזר.`, { okLabel: 'מחיקה', danger: true })) return;
            try { const r = await del('/admin/log', cid ? { customer_id: +cid } : { all: true }); ok(`נמחקו ${r.deleted} רשומות`); load(); } catch (e) { fail(e); }
        };
        ['#fStatus', '#fCust'].forEach(s => { const x = $(s, el); if (x) x.onchange = load; });
        let t; $('#fPhone', el).oninput = () => { clearTimeout(t); t = setTimeout(load, 350); };
        await load();
    }
};
