// ============================================================
//  oauth.js — חיבור Claude בכתובת אחת קבועה (https://smti.uk/otp/mcp)
//  Claude נרשם לבד (register), פותח מסך כניסה רגיל (authorize), ומקבל אסימון גישה משלו (token).
//  האסימון נשמר ב-otp_oauth_tokens — ניתוק מהאתר מוחק אותו, ומפתח ה-API לא משתנה.
// ============================================================
import { ApiError, badRequest, readJson, str } from './http.js';
import { utcNow, utcIn } from './time.js';

const CORS_ALL = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': '*' };
const jsonOut = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS_ALL, ...extra } });
const oauthErr = (error, desc, status = 400) => jsonOut({ error, error_description: desc }, status);
const rand = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('');

export const issuer = origin => `${origin}/otp`;
export const resourceMetaUrl = origin => `${origin}/.well-known/oauth-protected-resource/otp/mcp`;

export function protectedResource(origin) {
    return jsonOut({ resource: `${origin}/otp/mcp`, authorization_servers: [issuer(origin)], bearer_methods_supported: ['header'], resource_name: 'אימות טלפוני' });
}

export function authServer(origin) {
    const i = issuer(origin);
    return jsonOut({
        issuer: i,
        authorization_endpoint: `${i}/oauth/authorize`,
        token_endpoint: `${i}/oauth/token`,
        registration_endpoint: `${i}/oauth/register`,
        revocation_endpoint: `${i}/oauth/revoke`,
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code'],
        code_challenge_methods_supported: ['S256'],
        token_endpoint_auth_methods_supported: ['none'],
        scopes_supported: ['otp']
    });
}

// רישום דינמי של לקוח (Claude עושה את זה לבד)
export async function register(request, env) {
    let b;
    try { b = await request.json(); } catch (e) { return oauthErr('invalid_client_metadata', 'JSON לא תקין'); }
    const uris = Array.isArray(b.redirect_uris) ? b.redirect_uris.map(String).filter(u => /^https:\/\//.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(u)) : [];
    if (!uris.length) return oauthErr('invalid_redirect_uri', 'חסרה כתובת חזרה תקינה');
    const client_id = 'c_' + rand(16);
    await env.DB.prepare('INSERT INTO otp_oauth_clients (client_id, client_name, redirect_uris, created_at) VALUES (?, ?, ?, ?)')
        .bind(client_id, str(b.client_name, 100) || null, JSON.stringify(uris), utcNow()).run();
    return jsonOut({ client_id, client_name: b.client_name || null, redirect_uris: uris, grant_types: ['authorization_code'], response_types: ['code'], token_endpoint_auth_method: 'none' }, 201);
}

async function checkClient(env, clientId, redirectUri) {
    const c = clientId ? await env.DB.prepare('SELECT * FROM otp_oauth_clients WHERE client_id = ?').bind(clientId).first() : null;
    if (!c) throw badRequest('החיבור לא מוכר. נסו להוסיף את המחבר מחדש', 'invalid_client');
    if (!JSON.parse(c.redirect_uris).includes(redirectUri)) throw badRequest('כתובת החזרה אינה תואמת', 'invalid_redirect_uri');
    return c;
}

// מסך האישור קורא לזה אחרי כניסה: GET /api/oauth/client?client_id&redirect_uri
export async function clientInfo(env, url) {
    const c = await checkClient(env, url.searchParams.get('client_id'), url.searchParams.get('redirect_uri'));
    return { client_name: c.client_name || 'Claude' };
}

// POST /api/oauth/approve (מחובר) → כתובת חזרה עם קוד
export async function approve(request, env, ctx) {
    const b = await readJson(request);
    const redirectUri = String(b.redirect_uri || '');
    await checkClient(env, b.client_id, redirectUri);
    if (ctx.admin) throw badRequest('חשבון מנהל לא מתחבר ל-Claude. היכנסו עם חשבון לקוח');
    if (b.code_challenge_method && b.code_challenge_method !== 'S256') throw badRequest('נדרש PKCE מסוג S256');
    if (!b.code_challenge) throw badRequest('חסר code_challenge');
    const code = rand(24);
    await env.DB.batch([
        env.DB.prepare('INSERT INTO otp_oauth_codes (code, client_id, customer_id, redirect_uri, code_challenge, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
            .bind(code, b.client_id, ctx.customer.id, redirectUri, String(b.code_challenge), utcIn(300)),
        env.DB.prepare('DELETE FROM otp_oauth_codes WHERE expires_at < ?').bind(utcNow())
    ]);
    const u = new URL(redirectUri);
    u.searchParams.set('code', code);
    if (b.state) u.searchParams.set('state', String(b.state));
    return { redirect: u.toString() };
}

async function s256(v) {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
    return btoa(String.fromCharCode(...h)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// POST /oauth/token
export async function token(request, env) {
    let p;
    const ct = request.headers.get('Content-Type') || '';
    try { p = ct.includes('json') ? await request.json() : Object.fromEntries(await request.formData()); } catch (e) { p = {}; }
    if (p.grant_type !== 'authorization_code') return oauthErr('unsupported_grant_type', 'נתמך רק authorization_code');
    const row = p.code ? await env.DB.prepare('SELECT * FROM otp_oauth_codes WHERE code = ?').bind(String(p.code)).first() : null;
    if (!row || row.expires_at < utcNow()) return oauthErr('invalid_grant', 'הקוד לא תקף');
    await env.DB.prepare('DELETE FROM otp_oauth_codes WHERE code = ?').bind(row.code).run();
    if ((p.client_id && p.client_id !== row.client_id) || (p.redirect_uri && p.redirect_uri !== row.redirect_uri)) return oauthErr('invalid_grant', 'הפרטים אינם תואמים');
    if (!p.code_verifier || await s256(String(p.code_verifier)) !== row.code_challenge) return oauthErr('invalid_grant', 'PKCE נכשל');
    const c = await env.DB.prepare('SELECT active FROM otp_customers WHERE id = ?').bind(row.customer_id).first();
    if (!c || !c.active) return oauthErr('invalid_grant', 'החשבון מושבת');
    const client = await env.DB.prepare('SELECT client_name FROM otp_oauth_clients WHERE client_id = ?').bind(row.client_id).first();
    const access = 'otpc_' + rand(24);
    // חיבור חדש מחליף את הקודם של אותו לקוח
    await env.DB.batch([
        env.DB.prepare('DELETE FROM otp_oauth_tokens WHERE customer_id = ?').bind(row.customer_id),
        env.DB.prepare('INSERT INTO otp_oauth_tokens (token, customer_id, client_name, created_at) VALUES (?, ?, ?, ?)')
            .bind(access, row.customer_id, (client && client.client_name) || 'Claude', utcNow())
    ]);
    return jsonOut({ access_token: access, token_type: 'Bearer', scope: 'otp' });
}

// POST /oauth/revoke (RFC 7009) — אם הצד השני מודיע על ניתוק, החיבור נמחק
export async function revoke(request, env) {
    let p;
    const ct = request.headers.get('Content-Type') || '';
    try { p = ct.includes('json') ? await request.json() : Object.fromEntries(await request.formData()); } catch (e) { p = {}; }
    if (p.token) await env.DB.prepare('DELETE FROM otp_oauth_tokens WHERE token = ?').bind(String(p.token)).run();
    return new Response(null, { status: 200, headers: CORS_ALL });
}

export const preflight = () => new Response(null, { status: 204, headers: CORS_ALL });

// מסך האישור — באותו עיצוב של מסך הכניסה
export function authorizePage() {
    return `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>חיבור ל-Claude · אימות טלפוני</title><link rel="icon" type="image/png" href="https://smt-tel-manager.netlify.app/smt.png">
<link rel="stylesheet" href="/otp/styles.css"><link rel="stylesheet" href="/otp/login.css">
<link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css" rel="stylesheet"></head><body>
<div class="lg-overlay"><div class="lg-card">
  <aside class="lg-brand"><div class="lg-brand-top"><div class="lg-logo"><img src="https://smt-tel-manager.netlify.app/smt.png" alt=""></div>
    <div><div class="lg-brand-name">אימות טלפוני</div><div class="lg-brand-sub">חיבור ל-Claude</div></div></div>
    <ul class="lg-features"><li><i class="fas fa-book"></i><span>Claude יקבל את תיעוד ה-API</span></li><li><i class="fas fa-phone-volume"></i><span>שליחת שיחות ובדיקת קודים</span></li><li><i class="fas fa-history"></i><span>יומן שיחות והגבלות</span></li></ul>
    <div class="lg-brand-foot">פותח ע"י שימי טרייטל</div></aside>
  <section class="lg-form">
    <div class="lg-mobile-logo"><img src="https://smt-tel-manager.netlify.app/smt.png" alt=""></div>
    <h1>חיבור ל-<span id="cName">Claude</span></h1>
    <p class="lg-status" id="msg"><i class="fas fa-lock"></i>היכנסו לחשבון כדי לאשר את החיבור</p>
    <div id="approveBox" class="hidden">
      <div class="notice"><i class="fas fa-user"></i><span>מחובר בתור <b id="who"></b></span></div>
      <button class="lg-btn" id="approveBtn"><span>אישור החיבור</span><i class="fas fa-check"></i></button>
      <button class="btn btn-outline" id="other" style="margin-top:10px;width:100%">חשבון אחר</button>
    </div>
    <div id="loginBox">
      <form id="loginForm"><label class="lg-label">מייל</label><div class="lg-field"><i class="fas fa-envelope lg-field-ico"></i><input type="email" id="email" class="lg-input" dir="ltr" autocomplete="username"></div>
        <label class="lg-label">סיסמה</label><div class="lg-field"><i class="fas fa-lock lg-field-ico"></i><input type="password" id="pass" class="lg-input" dir="ltr" autocomplete="current-password"></div>
        <button class="lg-btn" type="submit"><span>כניסה</span><i class="fas fa-arrow-left"></i></button></form>
      <div class="lg-or hidden" id="googleOr"><span>או</span></div><div id="googleSlot" class="google-slot hidden"></div>
    </div>
    <div id="err" class="lg-error hidden"><i class="fas fa-exclamation-circle"></i> <span id="errText"></span></div>
    <div class="lg-secure"><i class="fas fa-shield-alt"></i> החיבור מאובטח · אפשר לנתק בכל רגע מהחשבון באתר</div>
  </section></div></div>
<script>
const Q = Object.fromEntries(new URLSearchParams(location.search));
const $ = id => document.getElementById(id);
const showErr = m => { $('errText').textContent = m; $('err').classList.remove('hidden'); };
async function call(method, path, body, token) {
  const h = { 'Content-Type': 'application/json' }; if (token) h.Authorization = 'Bearer ' + token;
  const r = await fetch('/otp/api' + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => null);
  if (!d || !d.ok) { const e = new Error(d && d.error ? d.error.message : 'אין חיבור לשרת'); e.status = r.status; throw e; }
  return d.data;
}
let token = null;
try { token = localStorage.getItem('otp_token'); } catch (e) {}
async function ready(t, user) {
  token = t; try { localStorage.setItem('otp_token', t); localStorage.setItem('otp_user', JSON.stringify(user)); } catch (e) {}
  $('who').textContent = user.name + ' (' + user.email + ')';
  $('loginBox').classList.add('hidden'); $('approveBox').classList.remove('hidden');
  $('msg').innerHTML = '<i class="fas fa-plug"></i>' + $('cName').textContent + ' יוכל לפעול בחשבון שלך בשירות האימות';
}
$('approveBtn').onclick = async () => {
  $('err').classList.add('hidden');
  try { const r = await call('POST', '/oauth/approve', Q, token); location.href = r.redirect; } catch (e) { showErr(e.message); }
};
$('other').onclick = () => { try { localStorage.removeItem('otp_token'); localStorage.removeItem('otp_user'); } catch (e) {} location.reload(); };
$('loginForm').onsubmit = async e => {
  e.preventDefault(); $('err').classList.add('hidden');
  try { const r = await call('POST', '/auth/login', { email: $('email').value.trim(), password: $('pass').value }); ready(r.token, r.user); } catch (er) { showErr(er.message); }
};
(async () => {
  try { const c = await call('GET', '/oauth/client?client_id=' + encodeURIComponent(Q.client_id || '') + '&redirect_uri=' + encodeURIComponent(Q.redirect_uri || '')); $('cName').textContent = c.client_name; }
  catch (e) { showErr(e.message); $('loginBox').classList.add('hidden'); return; }
  if (token) { try { ready(token, await call('GET', '/auth/me', null, token)); } catch (e) {} }
  try {
    const id = (await call('GET', '/auth/options')).google_client_id; if (!id) return;
    await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client?hl=he'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    google.accounts.id.initialize({ client_id: id, ux_mode: 'popup', callback: async resp => { try { const r = await call('POST', '/auth/google', { credential: resp.credential }); ready(r.token, r.user); } catch (e) { showErr(e.message); } } });
    google.accounts.id.renderButton($('googleSlot'), { theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', locale: 'he', width: 320 });
    $('googleSlot').classList.remove('hidden'); $('googleOr').classList.remove('hidden');
  } catch (e) {}
})();
</script></body></html>`;
}
