// ============================================================
//  customers.js — ניהול לקוחות (מנהל) ואזור הלקוח
//  GET    /admin/customers               POST /admin/customers
//  PUT    /admin/customers/:id           DELETE /admin/customers/:id
//  POST   /admin/customers/:id/welcome   { send }  — מייל פרטי כניסה (בלי send = תצוגה מקדימה)
//  POST   /admin/customers/:id/test      { phone } / { request_id, code }
//  GET    /me     PUT /me     POST /me/apikey     POST /me/test
// ============================================================
import { readJson, str, badRequest, notFound, conflict, forbidden } from './http.js';
import { requireAdmin } from './auth.js';
import { utcNow } from './time.js';
import { getConfig, fillTemplate, partsList } from './settings.js';
import { validEmail, normalizeEmail, welcomeMail, sendMail, preview, mailReady } from './mail.js';
import { sendCode, verifyCode, stats, LIMITS } from './otp.js';
import { getSession } from './yemot.js';

const newKey = () => 'otp_' + [...crypto.getRandomValues(new Uint8Array(20))].map(b => b.toString(16).padStart(2, '0')).join('');
const FIELDS = `id, name, email, password, yemot_token, api_key, active, notes, token_by_admin, code_ttl, max_attempts, cooldown, phone_daily, daily_limit, tzintuk_timeout,
    yemot_system, yemot_units, yemot_error, yemot_checked_at, last_login_at, created_at,
    (SELECT MAX(created_at) FROM otp_oauth_tokens t WHERE t.customer_id = c.id) claude_connected_at,
    (SELECT MAX(last_used_at) FROM otp_oauth_tokens t WHERE t.customer_id = c.id) claude_last_used_at`;
const one = (env, id) => env.DB.prepare(`SELECT ${FIELDS} FROM otp_customers c WHERE id = ?`).bind(id).first();

// ---------- המערכת בימות המשיח: מספר מערכת ויחידות ----------
const YEMOT_TTL = 60000; // בדיקה מחדש לכל היותר פעם בדקה (אלא אם ביקשו רענון)
const guessSystem = t => (/^(\d{6,12}):/.exec(t || '') || [])[1] || null;
export async function yemotInfo(env, c, fresh = false) {
    if (!c.yemot_token) return { connected: false };
    const age = c.yemot_checked_at ? Date.now() - Date.parse(c.yemot_checked_at.replace(' ', 'T') + 'Z') : Infinity;
    if (fresh || age > YEMOT_TTL) {
        const s = await getSession(c.yemot_token);
        c.yemot_system = (s.ok && s.system) || guessSystem(c.yemot_token) || c.yemot_system || null;
        c.yemot_units = s.ok ? s.units : null;
        c.yemot_error = s.ok ? null : s.error;
        c.yemot_checked_at = utcNow();
        await env.DB.prepare('UPDATE otp_customers SET yemot_system = ?, yemot_units = ?, yemot_error = ?, yemot_checked_at = ? WHERE id = ?')
            .bind(c.yemot_system, c.yemot_units, c.yemot_error, c.yemot_checked_at, c.id).run();
    }
    return { connected: true, system: c.yemot_system, units: c.yemot_units, error: c.yemot_error, checked_at: c.yemot_checked_at };
}
export async function meYemot(env, ctx, url) {
    const c = await env.DB.prepare('SELECT * FROM otp_customers WHERE id = ?').bind(ctx.customer.id).first();
    return { ...(await yemotInfo(env, c, url.searchParams.get('fresh') === '1')), units_url: (await getConfig(env)).units_url || null };
}
export async function adminYemot(env, ctx, id, url) {
    requireAdmin(ctx);
    return yemotInfo(env, await load(env, id), url.searchParams.get('fresh') === '1');
}

// ---------- ניתוק Claude ----------
async function dropClaude(env, id) {
    const r = await env.DB.prepare('DELETE FROM otp_oauth_tokens WHERE customer_id = ?').bind(id).run();
    return { disconnected: r.meta.changes };
}
export const meClaudeOff = (env, ctx) => dropClaude(env, ctx.customer.id);
export const adminClaudeOff = async (env, ctx, id) => { requireAdmin(ctx); await load(env, id); return dropClaude(env, id); };

async function load(env, id) {
    const c = await env.DB.prepare('SELECT * FROM otp_customers WHERE id = ? AND is_admin = 0').bind(id).first();
    if (!c) throw notFound('הלקוח לא נמצא');
    return c;
}

export async function listCustomers(env, ctx) {
    requireAdmin(ctx);
    const stale = await env.DB.prepare(`SELECT * FROM otp_customers WHERE is_admin = 0 AND yemot_token != ''
        AND (yemot_checked_at IS NULL OR yemot_checked_at < datetime('now', '-1 minute'))`).all();
    await Promise.all(stale.results.map(c => yemotInfo(env, c).catch(() => null)));
    const { results } = await env.DB.prepare(`SELECT ${FIELDS},
        (SELECT COUNT(*) FROM otp_requests r WHERE r.customer_id = c.id AND r.created_at >= date('now','start of month')) month_calls,
        (SELECT COUNT(*) FROM otp_requests r WHERE r.customer_id = c.id AND r.created_at >= date('now','start of month') AND r.status = 'verified') month_verified
        FROM otp_customers c WHERE is_admin = 0 ORDER BY id DESC`).all();
    return results;
}

const LIMIT_NAMES = { code_ttl: 'תוקף קוד', max_attempts: 'ניסיונות שגויים', cooldown: 'המתנה בין שיחות', phone_daily: 'שיחות למספר ביום', daily_limit: 'שיחות ביום', tzintuk_timeout: 'משך צינתוק' };
function limits(body, out) {
    for (const [k, [min, max]] of Object.entries(LIMITS)) {
        if (body[k] === undefined || body[k] === '') continue;
        const n = Number(body[k]);
        if (!Number.isInteger(n) || n < min || n > max) throw badRequest(`${LIMIT_NAMES[k]}: ערך בין ${min} ל-${max}`);
        out[k] = n;
    }
    return out;
}

function clean(body, partial) {
    const out = limits(body, {});
    if (!partial || body.name !== undefined) {
        out.name = str(body.name, 100);
        if (!out.name) throw badRequest('חסר שם');
    }
    if (!partial || body.email !== undefined) {
        out.email = normalizeEmail(body.email);
        if (!validEmail(out.email)) throw badRequest('כתובת מייל לא תקינה');
    }
    if (body.password !== undefined) out.password = str(body.password, 100);
    if (body.yemot_token !== undefined) out.yemot_token = str(body.yemot_token, 200);
    if (body.notes !== undefined) out.notes = str(body.notes, 2000);
    if (body.active !== undefined) out.active = body.active ? 1 : 0;
    if (body.token_by_admin !== undefined) out.token_by_admin = body.token_by_admin ? 1 : 0;
    return out;
}

export async function createCustomer(request, env, ctx) {
    requireAdmin(ctx);
    const f = clean(await readJson(request), false);
    if (await env.DB.prepare('SELECT 1 FROM otp_customers WHERE email = ?').bind(f.email).first()) throw conflict('כבר יש חשבון עם המייל הזה');
    const row = { password: '', yemot_token: '', notes: '', active: 1, ...f, api_key: newKey(), created_at: utcNow() };
    const keys = Object.keys(row);
    const r = await env.DB.prepare(`INSERT INTO otp_customers (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`).bind(...keys.map(k => row[k])).run();
    return one(env, r.meta.last_row_id);
}

export async function updateCustomer(request, env, ctx, id) {
    requireAdmin(ctx);
    await load(env, id);
    const body = await readJson(request);
    const f = clean(body, true);
    if (f.email && await env.DB.prepare('SELECT 1 FROM otp_customers WHERE email = ? AND id != ?').bind(f.email, id).first()) throw conflict('כבר יש חשבון עם המייל הזה');
    if (body.new_api_key) f.api_key = newKey();
    if (f.yemot_token !== undefined) Object.assign(f, { yemot_system: null, yemot_units: null, yemot_error: null, yemot_checked_at: null });
    const keys = Object.keys(f);
    if (keys.length) await env.DB.prepare(`UPDATE otp_customers SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...keys.map(k => f[k]), id).run();
    if (f.active === 0) await env.DB.prepare('DELETE FROM otp_sessions WHERE customer_id = ?').bind(id).run();
    return one(env, id);
}

export async function deleteCustomer(env, ctx, id) {
    requireAdmin(ctx);
    await load(env, id);
    await env.DB.batch([
        env.DB.prepare('DELETE FROM otp_requests WHERE customer_id = ?').bind(id),
        env.DB.prepare('DELETE FROM otp_sessions WHERE customer_id = ?').bind(id),
        env.DB.prepare('DELETE FROM otp_oauth_tokens WHERE customer_id = ?').bind(id),
        env.DB.prepare('DELETE FROM otp_customers WHERE id = ?').bind(id)
    ]);
    return { deleted: true };
}

// body: { send, subject, title, body, button, parts, claude_text, docs_text } — כל שדה שנשלח גובר על הנוסח שבהגדרות
const mailOverrides = b => {
    const o = {};
    for (const k of ['subject', 'title', 'body', 'button', 'claude_text', 'docs_text']) if (b[k] !== undefined) o[k] = str(b[k], k === 'body' ? 4000 : 1000);
    if (b.parts !== undefined) o.parts = partsList(b.parts);
    return o;
};
export async function welcomeEmail(request, env, ctx, id) {
    requireAdmin(ctx);
    const c = await load(env, id);
    const body = await readJson(request);
    const cfg = await getConfig(env);
    const m = welcomeMail(cfg, { name: c.name, email: c.email, password: c.password }, fillTemplate, mailOverrides(body));
    if (!body.send) return {
        ...preview(m), from: cfg.mail_from || null, mail_ready: mailReady(cfg),
        defaults: { subject: cfg.welcome_subject, title: cfg.welcome_title, body: cfg.welcome_body, button: cfg.welcome_button,
            claude_text: cfg.welcome_claude_text, docs_text: cfg.welcome_docs_text, parts: partsList(cfg.welcome_parts) }
    };
    return sendMail(cfg, m);
}

export async function testMail(request, env, ctx) {
    requireAdmin(ctx);
    const to = normalizeEmail((await readJson(request)).to);
    if (!validEmail(to)) throw badRequest('יש להזין כתובת מייל לבדיקה');
    const cfg = await getConfig(env);
    const m = welcomeMail(cfg, { name: 'לקוח לדוגמה', email: to, password: 'sod1234' }, fillTemplate);
    m.subject = `[בדיקה] ${m.subject}`;
    return sendMail(cfg, m);
}

// שיחת בדיקה — לקוח לעצמו מהאתר, או מנהל עבור לקוח
async function test(request, env, c, source, detail) {
    const body = await readJson(request);
    if (body.request_id) return verifyCode(env, c, body);
    return sendCode(env, c, body.phone, source, detail);
}
export const adminTest = async (request, env, ctx, id) => { requireAdmin(ctx); return test(request, env, await load(env, id), 'admin', `${ctx.customer.name} · מסך הלקוחות`); };

// ---------- אזור הלקוח ----------
export async function me(env, ctx) {
    const c = await one(env, ctx.customer.id);
    const yemot = await yemotInfo(env, c);
    c.token_set = !!c.yemot_token;
    if (c.token_by_admin) delete c.yemot_token;
    const cfg = await getConfig(env);
    return { ...c, yemot, stats: await stats(env, c.id), support_email: cfg.support_email, units_url: cfg.units_url || null };
}
export async function updateMe(request, env, ctx) {
    const body = await readJson(request);
    const f = limits(body, {});
    if (body.yemot_token !== undefined) {
        if (ctx.customer.token_by_admin) throw forbidden('את הטוקן של ימות המשיח מגדיר מנהל השירות');
        f.yemot_token = str(body.yemot_token, 200);
        Object.assign(f, { yemot_system: null, yemot_units: null, yemot_error: null, yemot_checked_at: null });
    }
    if (body.password !== undefined) {
        f.password = str(body.password, 100);
        if (f.password.length < 4) throw badRequest('סיסמה קצרה מדי');
    }
    const keys = Object.keys(f);
    if (keys.length) await env.DB.prepare(`UPDATE otp_customers SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...keys.map(k => f[k]), ctx.customer.id).run();
    return me(env, ctx);
}
export async function newApiKey(env, ctx) {
    await env.DB.prepare('UPDATE otp_customers SET api_key = ? WHERE id = ?').bind(newKey(), ctx.customer.id).run();
    return me(env, ctx);
}
export const meTest = (request, env, ctx) => ctx.impersonator
    ? test(request, env, ctx.customer, 'admin', `${ctx.impersonator} · כניסה כלקוח`)
    : test(request, env, ctx.customer, 'site', 'אזור הלקוח באתר');

// ---------- כלי מנהל: כניסה כלקוח, מחיקת יומן ----------
export async function impersonate(env, ctx, id) {
    requireAdmin(ctx);
    const c = await load(env, id);
    const token = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join('');
    await env.DB.prepare('INSERT INTO otp_sessions (token, customer_id, admin_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?)')
        .bind(token, c.id, ctx.customer.id, new Date(Date.now() + 12 * 3600000).toISOString(), utcNow()).run();
    return { token, user: { id: c.id, role: 'customer', name: c.name, email: c.email } };
}

// DELETE /admin/log  { id } — רשומה אחת · { customer_id } — כל היומן של לקוח · { all: true } — הכל
export async function deleteLog(request, env, ctx) {
    requireAdmin(ctx);
    const b = await readJson(request);
    let r;
    if (b.id) r = await env.DB.prepare('DELETE FROM otp_requests WHERE id = ?').bind(String(b.id)).run();
    else if (b.customer_id) r = await env.DB.prepare('DELETE FROM otp_requests WHERE customer_id = ?').bind(+b.customer_id).run();
    else if (b.all === true) r = await env.DB.prepare('DELETE FROM otp_requests').run();
    else throw badRequest('לא נבחר מה למחוק');
    return { deleted: r.meta.changes };
}
