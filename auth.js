// ============================================================
//  auth.js — כניסה למערכת
//  POST /auth/login  { email, password }   — מייל + סיסמה
//  POST /auth/google { credential }        — כניסה עם Google לפי המייל
//  הכניסה מחזירה טוקן (Authorization: Bearer) בתוקף 30 יום.
//  is_admin = 1 → מנהל (רואה את כל הלקוחות). אחרת — לקוח.
// ============================================================
import { ApiError, unauthorized, forbidden, badRequest, readJson, str } from './http.js';
import { utcNow } from './time.js';
import { normalizeEmail } from './mail.js';
import { getConfig } from './settings.js';

const SESSION_DAYS = 30;
const MAX_FAILS = 8;   // ניסיונות כושלים מאותה כתובת ברבע שעה

const randomToken = () => [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join('');
const clientIp = request => request.headers.get('cf-connecting-ip') || '';

export function who(c) {
    return { id: c.id, role: c.is_admin ? 'admin' : 'customer', name: c.name, email: c.email };
}

async function log(env, request, success, method, email) {
    try {
        await env.DB.prepare('INSERT INTO otp_login_log (created_at, success, method, email, ip) VALUES (?, ?, ?, ?, ?)')
            .bind(utcNow(), success ? 1 : 0, method, email || null, clientIp(request)).run();
    } catch (e) { /* רישום לא חוסם כניסה */ }
}

async function checkFails(env, request) {
    const since = new Date(Date.now() - 15 * 60000).toISOString().replace('T', ' ').slice(0, 19);
    const r = await env.DB.prepare('SELECT COUNT(*) n FROM otp_login_log WHERE ip = ? AND success = 0 AND created_at > ?').bind(clientIp(request), since).first();
    if (r.n >= MAX_FAILS) throw new ApiError(429, 'too_many_attempts', 'יותר מדי ניסיונות כניסה שגויים. נסו שוב בעוד רבע שעה');
}

async function openSession(env, c) {
    const token = randomToken();
    const now = utcNow();
    await env.DB.batch([
        env.DB.prepare('INSERT INTO otp_sessions (token, customer_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
            .bind(token, c.id, new Date(Date.now() + SESSION_DAYS * 86400000).toISOString(), now),
        env.DB.prepare('UPDATE otp_customers SET last_login_at = ? WHERE id = ?').bind(now, c.id),
        env.DB.prepare('DELETE FROM otp_sessions WHERE expires_at < ?').bind(new Date().toISOString())
    ]);
    return { token, user: who(c) };
}

export async function login(request, env) {
    await checkFails(env, request);
    const body = await readJson(request);
    const email = normalizeEmail(body.email);
    const password = String(body.password || '');
    if (!email || !password) throw badRequest('יש להזין מייל וסיסמה');
    const c = await env.DB.prepare('SELECT * FROM otp_customers WHERE email = ? AND active = 1').bind(email).first();
    const okLogin = !!(c && c.password && c.password === password);
    await log(env, request, okLogin, 'password', email);
    if (!okLogin) throw new ApiError(401, 'bad_credentials', 'מייל או סיסמה שגויים');
    return openSession(env, c);
}

export async function loginOptions(env) {
    const c = await getConfig(env);
    return { google_client_id: c.google_enabled && c.google_client_id ? c.google_client_id : null };
}

// אסימון מכפתור Google — Google מאמת את החתימה (tokeninfo); בודקים שהונפק לאתר שלנו ושיש לקוח פעיל עם המייל
export async function loginGoogle(request, env) {
    const cfg = await getConfig(env);
    if (!cfg.google_enabled || !cfg.google_client_id) throw new ApiError(403, 'google_off', 'הכניסה עם Google אינה זמינה');
    await checkFails(env, request);
    const credential = str((await readJson(request)).credential, 4096);
    if (!credential) throw badRequest('חסר אסימון Google');
    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
    const g = res.ok ? await res.json() : null;
    if (!g || !g.email || g.aud !== cfg.google_client_id || String(g.email_verified) !== 'true' || Number(g.exp) * 1000 < Date.now()) {
        throw new ApiError(401, 'google_failed', 'האימות מול Google נכשל. נסו שוב');
    }
    const email = normalizeEmail(g.email);
    const c = await env.DB.prepare('SELECT * FROM otp_customers WHERE email = ? AND active = 1').bind(email).first();
    await log(env, request, !!c, 'google', email);
    if (!c) throw new ApiError(401, 'no_user', `אין במערכת חשבון פעיל עם המייל ${g.email}. פנו למנהל השירות`);
    return openSession(env, c);
}

function bearer(request) {
    const h = request.headers.get('Authorization') || '';
    return h.startsWith('Bearer ') ? h.slice(7).trim() : '';
}

export async function logout(request, env) {
    const token = bearer(request);
    if (token) await env.DB.prepare('DELETE FROM otp_sessions WHERE token = ?').bind(token).run();
    return { logged_out: true };
}

// הקשר הבקשה: { customer, admin }
export async function authenticate(request, env) {
    const token = bearer(request);
    if (!token) throw unauthorized();
    const c = await env.DB.prepare(`SELECT c.*, s.expires_at, a.name impersonator FROM otp_sessions s JOIN otp_customers c ON c.id = s.customer_id
        LEFT JOIN otp_customers a ON a.id = s.admin_id WHERE s.token = ? AND c.active = 1`).bind(token).first();
    if (!c || c.expires_at < new Date().toISOString()) throw unauthorized('פג תוקף הכניסה, יש להיכנס מחדש');
    const impersonator = c.impersonator; delete c.impersonator;
    return { customer: c, admin: !!c.is_admin, user: who(c), impersonator };
}

export function requireAdmin(ctx) {
    if (!ctx.admin) throw forbidden('אזור זה זמין למנהל בלבד');
}
