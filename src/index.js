import {
  json, err, html, readJson, getCookie, cookie, randomToken, sha256, safeEqual,
  hashPassword, verifyPassword, encrypt, decrypt, normalizePhone, clientIp,
  validEmail, nowIso, isoIn,
} from './lib.js';
import { runTzintukRand, checkToken } from './yemot.js';
import { loginPage, adminPage, portalPage, docsPage } from './ui.js';

const BASE = '/otp';
const SESSION_SEC = 60 * 60 * 12;
const PUBLIC_FIELDS = `id, name, email, is_active, daily_limit, monthly_limit, code_ttl_sec, max_attempts,
  tzintuk_timeout, phone_cooldown_sec, allowed_origins, webhook_url, notes, api_key_prefix,
  (yemot_token_enc IS NOT NULL) AS has_token, last_login_at, created_at, updated_at`;

export default {
  async fetch(req, env, ctx) {
    // Free plan has no spare cron slots: run housekeeping on ~1% of requests
    if (Math.random() < 0.01) ctx.waitUntil(cleanup(env).catch((e) => console.error('cleanup', e)));
    try {
      return await route(req, env, ctx);
    } catch (e) {
      console.error(e);
      return err('Internal error', 500);
    }
  },
  async scheduled(_ev, env) {
    await cleanup(env);
  },
};

async function cleanup(env) {
    await env.DB.batch([
      env.DB.prepare(`UPDATE otp_requests SET status='expired' WHERE status='pending' AND expires_at < ?`).bind(nowIso()),
      env.DB.prepare(`DELETE FROM otp_requests WHERE created_at < datetime('now','-90 days')`),
      env.DB.prepare(`DELETE FROM otp_sessions WHERE expires_at < ?`).bind(nowIso()),
      env.DB.prepare(`DELETE FROM otp_login_attempts WHERE created_at < datetime('now','-7 days')`),
    ]);
}

async function route(req, env, ctx) {
  const url = new URL(req.url);
  let path = url.pathname;
  if (!path.startsWith(BASE)) return err('Not found', 404);
  path = path.slice(BASE.length) || '/';
  if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);
  const m = req.method;

  // ---------- Pages ----------
  if (m === 'GET') {
    if (path === '/') return html(loginPage());
    if (path === '/admin') return html(adminPage());
    if (path === '/portal') return html(portalPage());
    if (path === '/docs') return html(docsPage(url.origin + BASE));
  }

  // ---------- Public API ----------
  if (path.startsWith('/api/v1/')) return publicApi(req, env, ctx, path.slice(7));

  // ---------- Auth ----------
  if (path === '/auth/admin/login' && m === 'POST') return adminLogin(req, env);
  if (path === '/auth/login' && m === 'POST') return customerLogin(req, env);
  if (path === '/auth/logout' && m === 'POST') return logout(req, env);

  // ---------- Admin API ----------
  if (path.startsWith('/admin/api/')) {
    if (!sameOrigin(req, url)) return err('Bad origin', 403);
    const s = await session(req, env, 'admin');
    if (!s) return err('Unauthorized', 401);
    return adminApi(req, env, ctx, path.slice(10), url);
  }

  // ---------- Customer portal API ----------
  if (path.startsWith('/portal/api/')) {
    if (!sameOrigin(req, url)) return err('Bad origin', 403);
    const s = await session(req, env, 'customer');
    if (!s) return err('Unauthorized', 401);
    const c = await env.DB.prepare(`SELECT * FROM otp_customers WHERE id=?`).bind(s.customer_id).first();
    if (!c || !c.is_active) return err('Account disabled', 403);
    return portalApi(req, env, ctx, path.slice(11), url, c);
  }

  return err('Not found', 404);
}

function sameOrigin(req, url) {
  if (req.method === 'GET') return true;
  const o = req.headers.get('origin');
  return !o || o === url.origin;
}

// ================= Sessions & login =================
async function tooManyFailures(env, ip) {
  const r = await env.DB.prepare(
    `SELECT COUNT(*) n FROM otp_login_attempts WHERE ip=? AND ok=0 AND created_at > datetime('now','-15 minutes')`
  ).bind(ip).first();
  return r.n >= 10;
}
async function logAttempt(env, ip, ok, who) {
  await env.DB.prepare(`INSERT INTO otp_login_attempts (ip, ok, who) VALUES (?,?,?)`).bind(ip, ok ? 1 : 0, who || null).run();
}
async function createSession(env, req, role, customerId) {
  const token = randomToken(32);
  await env.DB.prepare(
    `INSERT INTO otp_sessions (token_hash, role, customer_id, ip, expires_at) VALUES (?,?,?,?,?)`
  ).bind(await sha256(token), role, customerId ?? null, clientIp(req), isoIn(SESSION_SEC)).run();
  return cookie(role === 'admin' ? 'otp_admin' : 'otp_sess', token, SESSION_SEC);
}
async function session(req, env, role) {
  const token = getCookie(req, role === 'admin' ? 'otp_admin' : 'otp_sess');
  if (!token) return null;
  return env.DB.prepare(
    `SELECT * FROM otp_sessions WHERE token_hash=? AND role=? AND expires_at > ?`
  ).bind(await sha256(token), role, nowIso()).first();
}

async function adminLogin(req, env) {
  const ip = clientIp(req);
  if (await tooManyFailures(env, ip)) return err('Too many attempts, try later', 429);
  const { password } = await readJson(req);
  if (!env.ADMIN_PASSWORD || !safeEqual(password, env.ADMIN_PASSWORD)) {
    await logAttempt(env, ip, false, 'admin');
    return err('סיסמה שגויה', 401);
  }
  await logAttempt(env, ip, true, 'admin');
  return json({ ok: true }, 200, { 'set-cookie': await createSession(env, req, 'admin') });
}

async function customerLogin(req, env) {
  const ip = clientIp(req);
  if (await tooManyFailures(env, ip)) return err('Too many attempts, try later', 429);
  const { email, password } = await readJson(req);
  const c = await env.DB.prepare(`SELECT * FROM otp_customers WHERE email=?`).bind(String(email || '').trim()).first();
  if (!c || !(await verifyPassword(String(password || ''), c.password_hash, c.password_salt))) {
    await logAttempt(env, ip, false, email);
    return err('מייל או סיסמה שגויים', 401);
  }
  if (!c.is_active) return err('החשבון מושבת. פנה למנהל השירות', 403);
  await logAttempt(env, ip, true, email);
  await env.DB.prepare(`UPDATE otp_customers SET last_login_at=? WHERE id=?`).bind(nowIso(), c.id).run();
  return json({ ok: true }, 200, { 'set-cookie': await createSession(env, req, 'customer', c.id) });
}

async function logout(req, env) {
  for (const name of ['otp_admin', 'otp_sess']) {
    const t = getCookie(req, name);
    if (t) await env.DB.prepare(`DELETE FROM otp_sessions WHERE token_hash=?`).bind(await sha256(t)).run();
  }
  const h = new Headers({ 'content-type': 'application/json' });
  h.append('set-cookie', cookie('otp_admin', '', 0));
  h.append('set-cookie', cookie('otp_sess', '', 0));
  return new Response('{"ok":true}', { headers: h });
}

// ================= Core OTP logic =================
async function newApiKey(env, customerId) {
  const key = 'otp_' + randomToken(24);
  await env.DB.prepare(`UPDATE otp_customers SET api_key_hash=?, api_key_prefix=?, updated_at=? WHERE id=?`)
    .bind(await sha256(key), key.slice(0, 10), nowIso(), customerId).run();
  return key;
}

async function usage(env, customerId) {
  const r = await env.DB.prepare(`SELECT
      SUM(CASE WHEN created_at >= date('now') THEN 1 ELSE 0 END) today,
      SUM(CASE WHEN created_at >= date('now','start of month') THEN 1 ELSE 0 END) month
    FROM otp_requests WHERE customer_id=? AND status NOT IN ('blocked','error')
      AND created_at >= date('now','start of month','-1 day')`).bind(customerId).first();
  return { today: r.today || 0, month: r.month || 0 };
}

async function sendOtp(env, c, rawPhone, source, ip) {
  const phone = normalizePhone(rawPhone);
  if (!phone) return err('Invalid phone number', 400, { code: 'invalid_phone' });
  if (!c.yemot_token_enc) return err('Yemot token not configured', 400, { code: 'no_token' });

  const u = await usage(env, c.id);
  if (u.today >= c.daily_limit) return err('Daily limit reached', 429, { code: 'daily_limit' });
  if (u.month >= c.monthly_limit) return err('Monthly limit reached', 429, { code: 'monthly_limit' });

  const last = await env.DB.prepare(`SELECT created_at FROM otp_requests
      WHERE customer_id=? AND phone=? AND status NOT IN ('error') ORDER BY created_at DESC LIMIT 1`).bind(c.id, phone).first();
  if (last) {
    const age = (Date.now() - Date.parse(last.created_at.replace(' ', 'T') + 'Z')) / 1000;
    if (age < c.phone_cooldown_sec) {
      return err('Please wait before requesting another call', 429, { code: 'cooldown', retry_after: Math.ceil(c.phone_cooldown_sec - age) });
    }
  }
  const hourly = await env.DB.prepare(`SELECT COUNT(*) n FROM otp_requests WHERE customer_id=? AND phone=?
      AND created_at > datetime('now','-1 hour') AND status NOT IN ('error')`).bind(c.id, phone).first();
  if (hourly.n >= 5) return err('Too many requests for this phone', 429, { code: 'phone_limit' });

  const id = crypto.randomUUID();
  const token = await decrypt(env, c.yemot_token_enc);
  const y = await runTzintukRand(token, phone, c.tzintuk_timeout);
  if (!y.ok) {
    await env.DB.prepare(`INSERT INTO otp_requests (id, customer_id, phone, status, source, ip, error, expires_at)
      VALUES (?,?,?,?,?,?,?,?)`).bind(id, c.id, phone, 'error', source, ip, String(y.error).slice(0, 300), nowIso()).run();
    return err('Failed to place verification call: ' + y.error, 502, { code: 'yemot_error', request_id: id });
  }
  await env.DB.prepare(`INSERT INTO otp_requests (id, customer_id, phone, code_hash, status, source, ip, expires_at)
    VALUES (?,?,?,?,?,?,?,?)`).bind(id, c.id, phone, await sha256(id + ':' + y.verifyCode), 'pending', source, ip, isoIn(c.code_ttl_sec)).run();
  return json({ ok: true, request_id: id, phone, expires_in: c.code_ttl_sec, code_length: 4 });
}

async function verifyOtp(env, ctx, c, body) {
  const code = String(body.code ?? '').replace(/\D/g, '');
  let r;
  if (body.request_id) {
    r = await env.DB.prepare(`SELECT * FROM otp_requests WHERE id=? AND customer_id=?`).bind(String(body.request_id), c.id).first();
  } else if (body.phone) {
    const phone = normalizePhone(body.phone);
    r = phone && await env.DB.prepare(`SELECT * FROM otp_requests WHERE customer_id=? AND phone=? AND status='pending'
      ORDER BY created_at DESC LIMIT 1`).bind(c.id, phone).first();
  }
  if (!r) return err('Request not found', 404, { code: 'not_found' });
  if (r.status === 'verified') return json({ ok: true, verified: true, request_id: r.id, phone: r.phone, already: true });
  if (r.status !== 'pending') return json({ ok: false, verified: false, code: r.status, error: 'Request is ' + r.status }, 400);
  if (r.expires_at < nowIso()) {
    await env.DB.prepare(`UPDATE otp_requests SET status='expired' WHERE id=?`).bind(r.id).run();
    return json({ ok: false, verified: false, code: 'expired', error: 'Code expired' }, 400);
  }
  if (!/^\d{4}$/.test(code)) return err('Code must be 4 digits', 400, { code: 'invalid_code' });

  const match = safeEqual(await sha256(r.id + ':' + code), r.code_hash);
  if (match) {
    await env.DB.prepare(`UPDATE otp_requests SET status='verified', verified_at=?, attempts=attempts+1 WHERE id=?`).bind(nowIso(), r.id).run();
    if (c.webhook_url) {
      ctx.waitUntil(fetch(c.webhook_url, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ event: 'verified', request_id: r.id, phone: r.phone, verified_at: nowIso() }),
      }).catch(() => {}));
    }
    return json({ ok: true, verified: true, request_id: r.id, phone: r.phone });
  }
  const attempts = r.attempts + 1;
  const blocked = attempts >= c.max_attempts;
  await env.DB.prepare(`UPDATE otp_requests SET attempts=?, status=? WHERE id=?`).bind(attempts, blocked ? 'failed' : 'pending', r.id).run();
  return json({ ok: false, verified: false, code: blocked ? 'too_many_attempts' : 'wrong_code',
    error: blocked ? 'Too many wrong attempts' : 'Wrong code', attempts_left: Math.max(0, c.max_attempts - attempts) }, 400);
}

// ================= Public API (API key) =================
function corsHeaders(origin, allowed) {
  if (!origin) return {};
  const list = String(allowed || '').split(/[\s,]+/).filter(Boolean);
  if (!list.includes('*') && !list.includes(origin)) return {};
  return { 'access-control-allow-origin': origin, vary: 'Origin' };
}

async function publicApi(req, env, ctx, sub) {
  const origin = req.headers.get('origin');
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: {
      'access-control-allow-origin': origin || '*',
      'access-control-allow-methods': 'POST, GET, OPTIONS',
      'access-control-allow-headers': 'authorization, content-type, x-api-key',
      'access-control-max-age': '86400', vary: 'Origin',
    } });
  }
  const auth = req.headers.get('authorization') || '';
  const key = auth.startsWith('Bearer ') ? auth.slice(7).trim() : (req.headers.get('x-api-key') || new URL(req.url).searchParams.get('api_key') || '');
  if (!key) return err('Missing API key', 401, { code: 'no_api_key' });
  const c = await env.DB.prepare(`SELECT * FROM otp_customers WHERE api_key_hash=?`).bind(await sha256(key)).first();
  if (!c) return err('Invalid API key', 401, { code: 'bad_api_key' });
  if (!c.is_active) return err('Account disabled', 403, { code: 'disabled' });
  if (origin && !Object.keys(corsHeaders(origin, c.allowed_origins)).length) {
    return err('Origin not allowed', 403, { code: 'origin' });
  }

  let res;
  if (sub === '/send' && req.method === 'POST') {
    const b = await readJson(req);
    res = await sendOtp(env, c, b.phone, 'api', clientIp(req));
  } else if (sub === '/verify' && req.method === 'POST') {
    res = await verifyOtp(env, ctx, c, await readJson(req));
  } else if (sub.startsWith('/status/') && req.method === 'GET') {
    const r = await env.DB.prepare(`SELECT id, phone, status, attempts, created_at, expires_at, verified_at
      FROM otp_requests WHERE id=? AND customer_id=?`).bind(sub.slice(8), c.id).first();
    res = r ? json({ ok: true, ...r }) : err('Request not found', 404);
  } else if (sub === '/usage' && req.method === 'GET') {
    res = json({ ok: true, ...(await usage(env, c.id)), daily_limit: c.daily_limit, monthly_limit: c.monthly_limit });
  } else {
    res = err('Not found', 404);
  }
  for (const [k, v] of Object.entries(corsHeaders(origin, c.allowed_origins))) res.headers.set(k, v);
  return res;
}

// ================= Shared queries =================
async function listRequests(env, url, customerId) {
  const q = url.searchParams;
  const where = [], args = [];
  if (customerId) { where.push('r.customer_id=?'); args.push(customerId); }
  if (q.get('status')) { where.push('r.status=?'); args.push(q.get('status')); }
  if (q.get('phone')) { where.push('r.phone LIKE ?'); args.push('%' + q.get('phone').replace(/\D/g, '') + '%'); }
  const limit = Math.min(500, Number(q.get('limit')) || 100);
  const offset = Math.max(0, Number(q.get('offset')) || 0);
  const sql = `SELECT r.id, r.customer_id, c.name customer_name, r.phone, r.status, r.attempts, r.source, r.ip, r.error,
      r.created_at, r.expires_at, r.verified_at
    FROM otp_requests r JOIN otp_customers c ON c.id=r.customer_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY r.created_at DESC LIMIT ${limit} OFFSET ${offset}`;
  const { results } = await env.DB.prepare(sql).bind(...args).all();
  return results;
}

async function stats(env, customerId) {
  const w = customerId ? 'AND customer_id=?' : '';
  const args = customerId ? [customerId] : [];
  const totals = await env.DB.prepare(`SELECT
      SUM(CASE WHEN created_at >= date('now') THEN 1 ELSE 0 END) today,
      SUM(CASE WHEN created_at >= date('now') AND status='verified' THEN 1 ELSE 0 END) today_verified,
      SUM(CASE WHEN created_at >= date('now','start of month') THEN 1 ELSE 0 END) month,
      SUM(CASE WHEN created_at >= date('now','start of month') AND status='verified' THEN 1 ELSE 0 END) month_verified,
      SUM(CASE WHEN created_at >= date('now','start of month') AND status='error' THEN 1 ELSE 0 END) month_errors
    FROM otp_requests WHERE created_at >= date('now','start of month','-1 day') ${w}`).bind(...args).first();
  const { results: daily } = await env.DB.prepare(`SELECT date(created_at) day, COUNT(*) total,
      SUM(CASE WHEN status='verified' THEN 1 ELSE 0 END) verified
    FROM otp_requests WHERE created_at >= date('now','-13 days') ${w} GROUP BY day ORDER BY day`).bind(...args).all();
  const out = { ...totals, daily };
  for (const k of Object.keys(totals)) out[k] = totals[k] || 0;
  return out;
}

const INT_FIELDS = { daily_limit: [0, 1e7], monthly_limit: [0, 1e8], code_ttl_sec: [30, 3600], max_attempts: [1, 20],
  tzintuk_timeout: [1, 16], phone_cooldown_sec: [0, 3600] };

function pickSettings(b, allowed) {
  const sets = [], args = [];
  for (const f of allowed) {
    if (b[f] === undefined) continue;
    if (INT_FIELDS[f]) {
      const n = Math.round(Number(b[f]));
      if (!Number.isFinite(n) || n < INT_FIELDS[f][0] || n > INT_FIELDS[f][1]) throw new Error(`ערך לא תקין בשדה ${f}`);
      sets.push(`${f}=?`); args.push(n);
    } else if (f === 'is_active') {
      sets.push('is_active=?'); args.push(b[f] ? 1 : 0);
    } else if (f === 'webhook_url') {
      const v = String(b[f]).trim();
      if (v && !/^https:\/\//.test(v)) throw new Error('כתובת Webhook חייבת להתחיל ב-https://');
      sets.push('webhook_url=?'); args.push(v);
    } else {
      sets.push(`${f}=?`); args.push(String(b[f]).trim());
    }
  }
  return { sets, args };
}

// ================= Admin API =================
async function adminApi(req, env, ctx, p, url) {
  const m = req.method;
  if (p === '/stats' && m === 'GET') {
    const s = await stats(env);
    const cc = await env.DB.prepare(`SELECT COUNT(*) total, SUM(is_active) active FROM otp_customers`).first();
    return json({ ok: true, ...s, customers: cc.total || 0, active_customers: cc.active || 0 });
  }
  if (p === '/requests' && m === 'GET') {
    return json({ ok: true, requests: await listRequests(env, url, url.searchParams.get('customer_id')) });
  }
  if (p === '/customers' && m === 'GET') {
    const { results } = await env.DB.prepare(`SELECT ${PUBLIC_FIELDS},
        (SELECT COUNT(*) FROM otp_requests r WHERE r.customer_id=otp_customers.id AND r.created_at >= date('now','start of month') AND r.status NOT IN ('blocked','error')) month_usage
      FROM otp_customers ORDER BY id DESC`).all();
    return json({ ok: true, customers: results });
  }
  if (p === '/customers' && m === 'POST') {
    const b = await readJson(req);
    const name = String(b.name || '').trim(), email = String(b.email || '').trim();
    if (!name) return err('חסר שם');
    if (!validEmail(email)) return err('מייל לא תקין');
    if (String(b.password || '').length < 8) return err('סיסמה חייבת להכיל לפחות 8 תווים');
    if (await env.DB.prepare(`SELECT 1 FROM otp_customers WHERE email=?`).bind(email).first()) return err('מייל כבר קיים');
    const pw = await hashPassword(String(b.password));
    const tokenEnc = b.yemot_token ? await encrypt(env, String(b.yemot_token).trim()) : null;
    const r = await env.DB.prepare(`INSERT INTO otp_customers (name, email, password_hash, password_salt, yemot_token_enc, notes)
      VALUES (?,?,?,?,?,?)`).bind(name, email, pw.hash, pw.salt, tokenEnc, String(b.notes || '')).run();
    const id = r.meta.last_row_id;
    try {
      const { sets, args } = pickSettings(b, Object.keys(INT_FIELDS));
      if (sets.length) await env.DB.prepare(`UPDATE otp_customers SET ${sets.join(',')} WHERE id=?`).bind(...args, id).run();
    } catch (e) { /* keep defaults */ }
    const apiKey = await newApiKey(env, id);
    return json({ ok: true, id, api_key: apiKey });
  }
  const cm = p.match(/^\/customers\/(\d+)(\/[a-z-]+)?$/);
  if (cm) {
    const id = Number(cm[1]), action = cm[2] || '';
    const c = await env.DB.prepare(`SELECT * FROM otp_customers WHERE id=?`).bind(id).first();
    if (!c) return err('לקוח לא נמצא', 404);
    if (!action && m === 'GET') {
      const pub = await env.DB.prepare(`SELECT ${PUBLIC_FIELDS} FROM otp_customers WHERE id=?`).bind(id).first();
      return json({ ok: true, customer: pub, usage: await usage(env, id), stats: await stats(env, id) });
    }
    if (!action && m === 'PUT') {
      const b = await readJson(req);
      let built;
      try {
        built = pickSettings(b, ['name', 'is_active', 'notes', 'allowed_origins', 'webhook_url', ...Object.keys(INT_FIELDS)]);
      } catch (e) { return err(e.message); }
      if (b.email !== undefined) {
        const email = String(b.email).trim();
        if (!validEmail(email)) return err('מייל לא תקין');
        const dup = await env.DB.prepare(`SELECT 1 FROM otp_customers WHERE email=? AND id<>?`).bind(email, id).first();
        if (dup) return err('מייל כבר קיים');
        built.sets.push('email=?'); built.args.push(email);
      }
      if (b.yemot_token !== undefined && String(b.yemot_token).trim()) {
        built.sets.push('yemot_token_enc=?'); built.args.push(await encrypt(env, String(b.yemot_token).trim()));
      }
      if (!built.sets.length) return json({ ok: true });
      built.sets.push('updated_at=?'); built.args.push(nowIso());
      await env.DB.prepare(`UPDATE otp_customers SET ${built.sets.join(',')} WHERE id=?`).bind(...built.args, id).run();
      if (b.is_active === false || b.is_active === 0) {
        await env.DB.prepare(`DELETE FROM otp_sessions WHERE customer_id=?`).bind(id).run();
      }
      return json({ ok: true });
    }
    if (!action && m === 'DELETE') {
      await env.DB.batch([
        env.DB.prepare(`DELETE FROM otp_requests WHERE customer_id=?`).bind(id),
        env.DB.prepare(`DELETE FROM otp_sessions WHERE customer_id=?`).bind(id),
        env.DB.prepare(`DELETE FROM otp_customers WHERE id=?`).bind(id),
      ]);
      return json({ ok: true });
    }
    if (action === '/apikey' && m === 'POST') return json({ ok: true, api_key: await newApiKey(env, id) });
    if (action === '/password' && m === 'POST') {
      const b = await readJson(req);
      if (String(b.password || '').length < 8) return err('סיסמה חייבת להכיל לפחות 8 תווים');
      const pw = await hashPassword(String(b.password));
      await env.DB.batch([
        env.DB.prepare(`UPDATE otp_customers SET password_hash=?, password_salt=?, updated_at=? WHERE id=?`).bind(pw.hash, pw.salt, nowIso(), id),
        env.DB.prepare(`DELETE FROM otp_sessions WHERE customer_id=?`).bind(id),
      ]);
      return json({ ok: true });
    }
    if (action === '/check-token' && m === 'POST') {
      if (!c.yemot_token_enc) return err('לא הוגדר טוקן');
      return json(await checkToken(await decrypt(env, c.yemot_token_enc)));
    }
    if (action === '/test-send' && m === 'POST') {
      const b = await readJson(req);
      return sendOtp(env, c, b.phone, 'admin-test', clientIp(req));
    }
    if (action === '/test-verify' && m === 'POST') return verifyOtp(env, ctx, c, await readJson(req));
  }
  return err('Not found', 404);
}

// ================= Customer portal API =================
async function portalApi(req, env, ctx, p, url, c) {
  const m = req.method;
  if (p === '/me' && m === 'GET') {
    const pub = await env.DB.prepare(`SELECT ${PUBLIC_FIELDS} FROM otp_customers WHERE id=?`).bind(c.id).first();
    return json({ ok: true, customer: pub, usage: await usage(env, c.id) });
  }
  if (p === '/settings' && m === 'PUT') {
    const b = await readJson(req);
    let built;
    try {
      built = pickSettings(b, ['code_ttl_sec', 'max_attempts', 'tzintuk_timeout', 'phone_cooldown_sec', 'allowed_origins', 'webhook_url']);
    } catch (e) { return err(e.message); }
    if (b.yemot_token !== undefined && String(b.yemot_token).trim()) {
      built.sets.push('yemot_token_enc=?'); built.args.push(await encrypt(env, String(b.yemot_token).trim()));
    }
    if (!built.sets.length) return json({ ok: true });
    built.sets.push('updated_at=?'); built.args.push(nowIso());
    await env.DB.prepare(`UPDATE otp_customers SET ${built.sets.join(',')} WHERE id=?`).bind(...built.args, c.id).run();
    return json({ ok: true });
  }
  if (p === '/check-token' && m === 'POST') {
    if (!c.yemot_token_enc) return err('לא הוגדר טוקן');
    return json(await checkToken(await decrypt(env, c.yemot_token_enc)));
  }
  if (p === '/apikey' && m === 'POST') return json({ ok: true, api_key: await newApiKey(env, c.id) });
  if (p === '/password' && m === 'POST') {
    const b = await readJson(req);
    if (!(await verifyPassword(String(b.current || ''), c.password_hash, c.password_salt))) return err('הסיסמה הנוכחית שגויה');
    if (String(b.password || '').length < 8) return err('סיסמה חייבת להכיל לפחות 8 תווים');
    const pw = await hashPassword(String(b.password));
    await env.DB.prepare(`UPDATE otp_customers SET password_hash=?, password_salt=?, updated_at=? WHERE id=?`).bind(pw.hash, pw.salt, nowIso(), c.id).run();
    return json({ ok: true });
  }
  if (p === '/requests' && m === 'GET') return json({ ok: true, requests: await listRequests(env, url, c.id) });
  if (p === '/stats' && m === 'GET') return json({ ok: true, ...(await stats(env, c.id)) });
  if (p === '/test-send' && m === 'POST') {
    const b = await readJson(req);
    return sendOtp(env, c, b.phone, 'portal-test', clientIp(req));
  }
  if (p === '/test-verify' && m === 'POST') return verifyOtp(env, ctx, c, await readJson(req));
  return err('Not found', 404);
}
