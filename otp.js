// ============================================================
//  otp.js — שליחת שיחת אימות ובדיקת הקוד
//  API ללקוחות (מפתח API בכותרת Authorization: Bearer או בפרמטר api_key):
//    POST /otp/api/send    { phone }               → { request_id }
//    POST /otp/api/verify  { request_id, code }    → { verified }   (או phone במקום request_id)
// ============================================================
import { json, ApiError, badRequest, notFound, unauthorized, forbidden } from './http.js';
import { runTzintuk } from './yemot.js';
import { utcNow, utcIn } from './time.js';

// ההגבלות נקבעות לכל לקוח בנפרד (otp_customers): code_ttl, max_attempts, cooldown, phone_daily, daily_limit, tzintuk_timeout
// ערך 0 בהגבלות כמות = ללא הגבלה
export const LIMITS = {
    code_ttl: [30, 3600], max_attempts: [1, 50], cooldown: [0, 3600], phone_daily: [0, 1000], daily_limit: [0, 1000000], tzintuk_timeout: [1, 16]
};

export function normalizePhone(p) {
    let d = String(p ?? '').replace(/\D/g, '');
    if (d.startsWith('972')) d = '0' + d.slice(3);
    return /^0\d{8,9}$/.test(d) ? d : null;
}

// source: api | claude | site | admin  ·  detail: מי בדיוק (IP, שם החיבור, שם המנהל)
export async function sendCode(env, c, rawPhone, source, detail = null) {
    const phone = normalizePhone(rawPhone);
    if (!phone) throw badRequest('מספר טלפון לא תקין', 'invalid_phone');
    if (!c.yemot_token) throw badRequest('לא הוגדר טוקן של ימות המשיח', 'no_token');
    const last = await env.DB.prepare(`SELECT created_at FROM otp_requests WHERE customer_id = ? AND phone = ? AND status != 'error'
        ORDER BY created_at DESC LIMIT 1`).bind(c.id, phone).first();
    if (last && c.cooldown) {
        const wait = c.cooldown - Math.floor((Date.now() - Date.parse(last.created_at.replace(' ', 'T') + 'Z')) / 1000);
        if (wait > 0) throw new ApiError(429, 'cooldown', `יש להמתין ${wait} שניות לפני שיחה נוספת למספר הזה`);
    }
    if (c.phone_daily || c.daily_limit) {
        const n = await env.DB.prepare(`SELECT COUNT(*) total, SUM(CASE WHEN phone = ? THEN 1 ELSE 0 END) phone
            FROM otp_requests WHERE customer_id = ? AND status != 'error' AND created_at >= datetime('now', '-1 day')`).bind(phone, c.id).first();
        if (c.phone_daily && (n.phone || 0) >= c.phone_daily) throw new ApiError(429, 'phone_limit', 'הגעת למספר השיחות המרבי למספר הזה ב-24 שעות');
        if (c.daily_limit && (n.total || 0) >= c.daily_limit) throw new ApiError(429, 'daily_limit', 'הגעת למספר השיחות המרבי ב-24 שעות');
    }
    const id = crypto.randomUUID();
    const y = await runTzintuk(c.yemot_token, phone, c.tzintuk_timeout);
    await env.DB.prepare(`INSERT INTO otp_requests (id, customer_id, phone, code, status, source, source_detail, error, created_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, c.id, phone, y.ok ? y.code : null, y.ok ? 'pending' : 'error', source, detail ? String(detail).slice(0, 300) : null,
        y.ok ? null : (y.raw && typeof y.raw === 'object' ? `${y.error}\n${JSON.stringify(y.raw)}` : y.error), utcNow(), utcIn(c.code_ttl)).run();
    if (!y.ok) throw new ApiError(502, 'yemot_error', `השיחה לא יצאה — ${y.error}`, { request_id: id, yemot_response: y.raw ?? null });
    return { request_id: id, phone, expires_in: c.code_ttl };
}

export async function verifyCode(env, c, body) {
    const code = String(body.code ?? '').replace(/\D/g, '');
    let r = null;
    if (body.request_id) {
        r = await env.DB.prepare('SELECT * FROM otp_requests WHERE id = ? AND customer_id = ?').bind(String(body.request_id), c.id).first();
    } else if (body.phone) {
        const phone = normalizePhone(body.phone);
        if (phone) r = await env.DB.prepare(`SELECT * FROM otp_requests WHERE customer_id = ? AND phone = ? AND status = 'pending'
            ORDER BY created_at DESC LIMIT 1`).bind(c.id, phone).first();
    }
    if (!r) throw notFound('הבקשה לא נמצאה');
    if (r.status === 'verified') return { verified: true, request_id: r.id, phone: r.phone };
    if (r.status !== 'pending') throw badRequest('הבקשה כבר לא פעילה — יש לשלוח שיחה חדשה', r.status);
    if (r.expires_at < utcNow()) {
        await env.DB.prepare("UPDATE otp_requests SET status = 'expired' WHERE id = ?").bind(r.id).run();
        throw badRequest('פג תוקף הקוד — יש לשלוח שיחה חדשה', 'expired');
    }
    if (code === r.code) {
        await env.DB.prepare("UPDATE otp_requests SET status = 'verified', verified_at = ?, attempts = attempts + 1 WHERE id = ?").bind(utcNow(), r.id).run();
        return { verified: true, request_id: r.id, phone: r.phone };
    }
    const attempts = r.attempts + 1;
    const failed = attempts >= c.max_attempts;
    await env.DB.prepare('UPDATE otp_requests SET attempts = ?, status = ? WHERE id = ?').bind(attempts, failed ? 'failed' : 'pending', r.id).run();
    throw badRequest(failed ? 'יותר מדי ניסיונות שגויים — יש לשלוח שיחה חדשה' : `קוד שגוי (נותרו ${c.max_attempts - attempts} ניסיונות)`, failed ? 'too_many_attempts' : 'wrong_code');
}

// ---------- API ציבורי (מפתח API) ----------
export async function handlePublic(request, env, action) {
    const url = new URL(request.url);
    const h = request.headers.get('Authorization') || '';
    const key = h.startsWith('Bearer ') ? h.slice(7).trim() : (url.searchParams.get('api_key') || '');
    if (!key) throw unauthorized('חסר מפתח API');
    const c = await env.DB.prepare('SELECT * FROM otp_customers WHERE api_key = ?').bind(key).first();
    if (!c) throw unauthorized('מפתח API שגוי');
    if (!c.active) throw forbidden('החשבון מושבת');
    let body = Object.fromEntries(url.searchParams);
    if (request.method === 'POST') {
        const ct = request.headers.get('Content-Type') || '';
        try {
            if (ct.includes('json')) body = { ...body, ...(await request.json()) };
            else body = { ...body, ...Object.fromEntries(await request.formData()) };
        } catch (e) { /* גוף ריק */ }
    }
    const ip = request.headers.get('CF-Connecting-IP') || '';
    const ua = (request.headers.get('User-Agent') || '').slice(0, 120);
    if (action === 'send') return json(await sendCode(env, c, body.phone, 'api', [ip && `IP ${ip}`, ua].filter(Boolean).join(' · ')));
    return json(await verifyCode(env, c, body));
}

// ---------- יומן וסטטיסטיקה ----------
export async function requestLog(env, url, customerId) {
    const q = url.searchParams;
    const where = [], args = [];
    if (customerId) { where.push('r.customer_id = ?'); args.push(customerId); }
    if (q.get('status')) { where.push('r.status = ?'); args.push(q.get('status')); }
    if (q.get('phone')) { where.push('r.phone LIKE ?'); args.push(`%${q.get('phone').replace(/\D/g, '')}%`); }
    const { results } = await env.DB.prepare(`SELECT r.id, r.customer_id, c.name customer_name, r.phone, r.status, r.attempts, r.source, r.source_detail, r.error, r.created_at, r.verified_at
        FROM otp_requests r JOIN otp_customers c ON c.id = r.customer_id ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
        ORDER BY r.created_at DESC LIMIT 300`).bind(...args).all();
    return results;
}

export async function stats(env, customerId) {
    const w = customerId ? 'AND customer_id = ?' : '';
    const args = customerId ? [customerId] : [];
    const t = await env.DB.prepare(`SELECT
        SUM(CASE WHEN created_at >= date('now') THEN 1 ELSE 0 END) today,
        SUM(CASE WHEN created_at >= date('now') AND status = 'verified' THEN 1 ELSE 0 END) today_verified,
        SUM(CASE WHEN created_at >= date('now','start of month') THEN 1 ELSE 0 END) month,
        SUM(CASE WHEN created_at >= date('now','start of month') AND status = 'verified' THEN 1 ELSE 0 END) month_verified
        FROM otp_requests WHERE created_at >= date('now','start of month','-1 day') ${w}`).bind(...args).first();
    return { today: t.today || 0, today_verified: t.today_verified || 0, month: t.month || 0, month_verified: t.month_verified || 0 };
}
