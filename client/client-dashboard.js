// ============================================================
//  client-dashboard.js — לוח בקרה (מנהל: כל הלקוחות · לקוח: החשבון שלו)
// ============================================================
import { get, esc, emptyState, state, statusBadge, sourceCell, dt } from './client-app.js';

export const DashboardView = {
    async render(el) {
        const d = await get('/dashboard');
        const isAdmin = state.user.role === 'admin';
        el.innerHTML = `
            <div class="stats-row">
                <div class="stat-card"><div class="stat-ico"><i class="fas fa-phone-volume"></i></div><div><div class="stat-label">שיחות היום</div><div class="stat-value num">${d.today}</div></div></div>
                <div class="stat-card"><div class="stat-ico green"><i class="fas fa-check-circle"></i></div><div><div class="stat-label">אומתו היום</div><div class="stat-value num">${d.today_verified}</div></div></div>
                <div class="stat-card"><div class="stat-ico violet"><i class="fas fa-calendar-alt"></i></div><div><div class="stat-label">שיחות החודש</div><div class="stat-value num">${d.month}</div></div></div>
                <div class="stat-card"><div class="stat-ico amber"><i class="fas fa-user-check"></i></div><div><div class="stat-label">אומתו החודש</div><div class="stat-value num">${d.month_verified}</div></div></div>
            </div>
            <div class="card flush">
                <div class="card-head"><h3><i class="fas fa-history"></i> שיחות אחרונות</h3><a class="btn btn-sm btn-outline" href="#log">כל היומן</a></div>
                ${d.recent.length ? `<div class="table-container"><table class="modern-table">
                    <thead><tr><th>זמן</th>${isAdmin ? '<th>לקוח</th>' : ''}<th>טלפון</th><th>מצב</th><th>נשלח דרך</th></tr></thead>
                    <tbody>${d.recent.map(r => `<tr><td class="num">${dt(r.created_at)}</td>${isAdmin ? `<td>${esc(r.customer_name)}</td>` : ''}<td><span class="ltr num">${esc(r.phone)}</span></td><td>${statusBadge(r.status)}</td><td>${sourceCell(r)}</td></tr>`).join('')}</tbody>
                </table></div>` : emptyState('fa-phone-slash', 'עדיין אין שיחות', isAdmin ? '' : 'אפשר לשלוח שיחת בדיקה במסך "החשבון שלי"')}
            </div>`;
    }
};
