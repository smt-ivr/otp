// ============================================================
//  client-app.js — שלד האתר: קריאות לשרת, תפריט, ניווט, הודעות וחלונות
//  כל מסך הוא מודול עם render(el, params). הניווט לפי # בכתובת.
// ============================================================
import { setupLogin, clearSession } from './client-login.js';
import { DashboardView } from './client-dashboard.js';
import { CustomersView } from './client-customers.js';
import { LogView } from './client-log.js';
import { SettingsView } from './client-settings.js';
import { AccountView } from './client-account.js';
import { LimitsView } from './client-limits.js';
import { DocsView } from './client-docs.js';

const API_BASE = '/otp/api';
const TOKEN_KEY = 'otp_token';

const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
};

export const state = { user: null };

// ---------- עזרים ----------
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function phoneFmt(p) {
    const d = String(p || '');
    if (/^0[5-9]\d{8}$/.test(d)) return `${d.slice(0, 3)}-${d.slice(3)}`;
    if (/^0\d{8}$/.test(d)) return `${d.slice(0, 2)}-${d.slice(2)}`;
    return d;
}
export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
export const emptyState = (icon, title, text = '', actions = '') =>
    `<div class="empty-state"><i class="fas ${icon}"></i><h4>${esc(title)}</h4>${text ? `<p>${text}</p>` : ''}${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;
export const loading = () => '<div class="loading"><i class="fas fa-spinner fa-spin"></i> טוען...</div>';

// ---------- שרת ----------
export async function api(method, path, body) {
    const headers = { 'Content-Type': 'application/json' };
    const token = store.get(TOKEN_KEY);
    if (token) headers.Authorization = `Bearer ${token}`;
    let res;
    try {
        res = await fetch(API_BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch (e) {
        throw new Error('אין חיבור לשרת. בדקו את החיבור לאינטרנט');
    }
    let data = null;
    try { data = await res.json(); } catch (e) { /* ignore */ }
    if (res.status === 401 && path !== '/auth/login') {
        clearSession();
        location.reload();
        throw new Error('נדרשת כניסה מחדש');
    }
    if (!data || !data.ok) {
        const err = new Error(data && data.error ? data.error.message : `שגיאה (${res.status})`);
        err.code = data && data.error ? data.error.code : null;
        throw err;
    }
    return data.data;
}
export const get = p => api('GET', p);
export const post = (p, b) => api('POST', p, b || {});
export const put = (p, b) => api('PUT', p, b || {});
export const del = (p, b) => api('DELETE', p, b);
export const setToken = t => store.set(TOKEN_KEY, t);
export const getToken = () => store.get(TOKEN_KEY);

// ---------- הודעות ----------
const NTF_ICONS = { success: 'fa-check-circle', error: 'fa-exclamation-circle', warning: 'fa-exclamation-triangle', info: 'fa-info-circle' };
export function notify(message, type = 'info') {
    let stack = document.getElementById('ntfStack');
    if (!stack) { stack = document.createElement('div'); stack.id = 'ntfStack'; document.body.appendChild(stack); }
    const el = document.createElement('div');
    el.className = `ntf ${type}`;
    el.innerHTML = `<i class="fas ${NTF_ICONS[type] || NTF_ICONS.info}"></i><span></span>`;
    el.querySelector('span').textContent = message;
    stack.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 250); }, type === 'error' ? 6000 : 3500);
}
export const ok = m => notify(m, 'success');
export const fail = e => notify(e && e.message ? e.message : String(e), 'error');

// ---------- חלון ----------
// buttons: [{ label, cls, icon, action: async (modalEl) => false כדי להשאיר פתוח }]
export function modal({ title, icon = '', body, buttons = [], wide = false, onOpen }) {
    const back = document.createElement('div');
    back.className = 'modal';
    back.innerHTML = `<div class="modal-content ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
        <div class="modal-header"><h3>${icon ? `<i class="fas ${icon}"></i>` : ''}${esc(title)}</h3><button class="close-modal-btn" aria-label="סגירה">&times;</button></div>
        <div class="modal-body">${body}</div>
        ${buttons.length ? `<div class="modal-footer">${buttons.map((b, i) => `<button class="btn ${b.cls || 'btn-outline'}" data-i="${i}">${b.icon ? `<i class="fas ${b.icon}"></i>` : ''}${esc(b.label)}</button>`).join('')}</div>` : ''}
    </div>`;
    // נסגר רק בכפתור X (או בכפתורי החלון) — לא בלחיצה על הרקע ולא ב-Esc
    const close = () => back.remove();
    back.querySelector('.close-modal-btn').onclick = close;
    back.querySelectorAll('.modal-footer .btn').forEach(btn => {
        btn.onclick = async () => {
            const b = buttons[+btn.dataset.i];
            if (!b.action) return close();
            btn.disabled = true;
            try {
                if (await b.action(back) !== false) close();
            } catch (e) {
                fail(e);
            } finally {
                btn.disabled = false;
            }
        };
    });
    const form = back.querySelector('form');
    if (form) form.addEventListener('submit', e => { e.preventDefault(); const p = back.querySelector('.modal-footer .btn-primary'); if (p) p.click(); });
    document.body.appendChild(back);
    const first = back.querySelector('input:not([type=hidden]):not([type=checkbox]):not([type=file]), select, textarea');
    if (first) first.focus();
    if (onOpen) onOpen(back);
    return { el: back, close };
}

export function confirmDialog(title, text, { okLabel = 'אישור', danger = false } = {}) {
    return new Promise(resolve => {
        let answered = false;
        const done = v => { if (!answered) { answered = true; resolve(v); } };
        const m = modal({
            title, icon: danger ? 'fa-exclamation-triangle' : 'fa-question-circle', body: `<p>${text}</p>`,
            buttons: [{ label: okLabel, cls: danger ? 'btn-danger-solid' : 'btn-primary', action: () => done(true) }, { label: 'ביטול', action: () => done(false) }]
        });
        new MutationObserver((_, obs) => { if (!document.body.contains(m.el)) { obs.disconnect(); done(false); } }).observe(document.body, { childList: true });
    });
}

export function formData(form) {
    const out = {};
    for (const el of form.elements) {
        if (!el.name) continue;
        out[el.name] = el.type === 'checkbox' ? el.checked : el.value;
    }
    return out;
}

// ---------- עזרים נוספים ----------
const ST = { pending: ['ממתין', 'badge-warning'], verified: ['אומת', 'badge-success'], expired: ['פג תוקף', ''], failed: ['נכשל', 'badge-danger'], error: ['שגיאה', 'badge-danger'] };
export const statusBadge = s => `<span class="badge ${(ST[s] || ['', ''])[1]}">${(ST[s] || [s])[0]}</span>`;
export function dt(s) {
    if (!s) return '—';
    return new Date(s.replace(' ', 'T') + 'Z').toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', dateStyle: 'short', timeStyle: 'short' });
}
// מקור השליחה ביומן: מי בדיוק שלח
const SRC = { api: ['API', 'fa-code'], claude: ['Claude', 'fa-robot'], site: ['האתר', 'fa-globe'], test: ['האתר', 'fa-globe'], admin: ['מנהל', 'fa-shield-alt'] };
export const sourceCell = r => {
    const [label, icon] = SRC[r.source] || [r.source || '—', 'fa-question'];
    return `<div style="white-space:nowrap"><i class="fas ${icon}" style="color:var(--primary-color)"></i> ${esc(label)}</div>${r.source_detail ? `<div class="text-muted" style="font-size:.75rem;max-width:220px;word-break:break-word">${esc(r.source_detail)}</div>` : ''}`;
};
export const unitsFmt = u => u == null ? '—' : Number(u).toLocaleString('he-IL', { maximumFractionDigits: 2 });

// ---------- ימות המשיח בסרגל העליון (לקוח): מספר מערכת ויחידות ----------
export async function refreshYemot(fresh = false) {
    const box = document.getElementById('yemotBadge');
    if (!box || !state.user || state.user.role !== 'customer') return null;
    try {
        const y = await get('/me/yemot' + (fresh ? '?fresh=1' : ''));
        if (!y.connected) { box.innerHTML = '<i class="fas fa-plug"></i> ימות המשיח: לא מחובר'; return y; }
        box.innerHTML = `<i class="fas fa-server"></i> מערכת <b class="ltr num">${esc(y.system || '—')}</b>`
            + (y.error ? ` · <span style="color:#b91c1c" title="${esc(y.error)}">שגיאה</span>` : ` · <b class="num">${unitsFmt(y.units)}</b> יחידות`)
            + (y.units_url ? ` <a href="${esc(y.units_url)}" target="_blank" rel="noopener" style="margin-inline-start:6px">קניית יחידות</a>` : '')
            + ` <button id="yemotRefresh" title="רענון" style="background:none;border:0;cursor:pointer;color:inherit"><i class="fas fa-sync-alt"></i></button>`;
        document.getElementById('yemotRefresh').onclick = () => refreshYemot(true);
        return y;
    } catch (e) { return null; }
}

export async function copy(text) {
    try { await navigator.clipboard.writeText(text); ok('הועתק'); } catch (e) { fail(new Error('ההעתקה נכשלה')); }
}

// ---------- כניסה כלקוח (מנהל) ----------
const ADMIN_BACKUP = 'otp_admin_backup';
export function enterAsCustomer(r) {
    store.set(ADMIN_BACKUP, JSON.stringify({ token: store.get(TOKEN_KEY), user: store.get('otp_user') }));
    store.set(TOKEN_KEY, r.token); store.set('otp_user', JSON.stringify(r.user));
    location.hash = '#account'; location.reload();
}
function backToAdmin() {
    const b = JSON.parse(store.get(ADMIN_BACKUP) || 'null');
    post('/auth/logout').catch(() => {}).finally(() => {
        if (b) { store.set(TOKEN_KEY, b.token); store.set('otp_user', b.user); }
        store.set(ADMIN_BACKUP, null);
        location.hash = '#customers'; location.reload();
    });
}

// ---------- ניווט ----------
const VIEWS = {
    account: { title: 'החשבון שלי', icon: 'fa-home', view: AccountView, scope: 'customer' },
    dashboard: { title: 'לוח בקרה', icon: 'fa-chart-pie', view: DashboardView, scope: 'all' },
    customers: { title: 'לקוחות', icon: 'fa-users', view: CustomersView, scope: 'admin' },
    log: { title: 'יומן שיחות', icon: 'fa-history', view: LogView, scope: 'all' },
    limits: { title: 'הגבלות', icon: 'fa-sliders-h', view: LimitsView, scope: 'customer' },
    docs: { title: 'תיעוד API', icon: 'fa-book', view: DocsView, scope: 'all' },
    settings: { title: 'הגדרות ומיילים', icon: 'fa-cog', view: SettingsView, scope: 'admin' }
};

const allowed = k => !!VIEWS[k] && (VIEWS[k].scope === 'all' || VIEWS[k].scope === state.user.role);

function route() {
    const [page, query] = location.hash.replace(/^#\/?/, '').split('?');
    return { page, params: Object.fromEntries(new URLSearchParams(query || '')) };
}

export function go(page, params) {
    const target = `#${page}${params ? '?' + new URLSearchParams(params) : ''}`;
    if (location.hash === target) render(); else location.hash = target;
}

function buildShell() {
    const u = state.user;
    const isAdmin = u.role === 'admin';
    $('#menu').innerHTML = Object.entries(VIEWS).filter(([k]) => allowed(k)).map(([k, v]) => `<a href="#${k}" class="menu-item" data-page="${k}"><i class="fas ${v.icon}"></i> ${v.title}</a>`).join('')
        + `<div style="flex:1"></div>
        <div class="sidebar-footer"><div class="logo-wrapper"><img src="https://smt-tel-manager.netlify.app/smt.png" alt="SMT" class="smt-logo" draggable="false"></div>
            <div class="developer-credit">פותח ע"י שימי טרייטל</div></div>
        <a href="#" class="menu-item logout-btn" id="logoutBtn"><i class="fas fa-sign-out-alt"></i> התנתק</a>`;
    $('#tenantName').textContent = isAdmin ? 'ניהול' : u.name;
    const asCustomer = !isAdmin && !!store.get(ADMIN_BACKUP);
    $('#topbar-info').innerHTML = (isAdmin ? `<span class="topbar-badge admin-badge"><i class="fas fa-shield-alt"></i> מנהל</span>` : '')
        + (asCustomer ? `<span class="topbar-badge tenant-badge"><i class="fas fa-user-secret"></i> צפייה כלקוח <button id="backAdmin">חזרה לניהול</button></span>` : '')
        + (isAdmin ? '' : '<span class="topbar-badge" id="yemotBadge"><i class="fas fa-spinner fa-spin"></i></span>')
        + `<span class="topbar-badge"><i class="fas fa-user"></i> ${esc(u.name)}</span>`;
    refreshYemot();
    if (!isAdmin) setInterval(() => refreshYemot(), 120000);
    if (asCustomer) $('#backAdmin').onclick = backToAdmin;
    $('#logoutBtn').onclick = async e => {
        if (asCustomer) { e.preventDefault(); return backToAdmin(); }
        e.preventDefault();
        try { await post('/auth/logout'); } catch (er) { /* ignore */ }
        clearSession();
        location.hash = '';
        location.reload();
    };
}

export async function render() {
    if (!state.user) return;
    let { page, params } = route();
    if (!allowed(page)) page = state.user.role === 'customer' ? 'account' : 'dashboard';
    const def = VIEWS[page];
    $$('.menu-item[data-page]').forEach(a => a.classList.toggle('active', a.dataset.page === page));
    $('#pageTitle').textContent = def.title;
    document.title = `${def.title} · אימות טלפוני`;
    const el = $('#view');
    el.innerHTML = loading();
    try {
        await def.view.render(el, params);
    } catch (e) {
        el.innerHTML = `<div class="notice warning"><i class="fas fa-exclamation-triangle"></i><span>${esc(e.message)}</span></div>`;
    }
}

// ---------- הפעלה ----------
function start(user) {
    state.user = user;
    $('#auth-overlay').style.display = 'none';
    $('#mainContainer').classList.remove('hidden');
    buildShell();
    window.addEventListener('hashchange', render);
    render();
}

setupLogin(start);
