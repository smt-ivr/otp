// Helpers: crypto, responses, cookies
const enc = new TextEncoder();
const dec = new TextDecoder();

export const nowIso = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
export const isoIn = (sec) => new Date(Date.now() + sec * 1000).toISOString().replace('T', ' ').slice(0, 19);

export function b64(buf) {
  let s = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}
export function unb64(str) {
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export function randomToken(bytes = 32) {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export async function sha256(str) {
  const h = await crypto.subtle.digest('SHA-256', enc.encode(str));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export function safeEqual(a, b) {
  a = String(a ?? ''); b = String(b ?? '');
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// PBKDF2 password hashing
export async function hashPassword(password, saltB64) {
  const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256);
  return { hash: b64(bits), salt: b64(salt) };
}
export async function verifyPassword(password, hash, salt) {
  const r = await hashPassword(password, salt);
  return safeEqual(r.hash, hash);
}

// AES-GCM encryption for Yemot tokens
async function aesKey(env) {
  if (!env.ENC_KEY) throw new Error('ENC_KEY secret is missing');
  return crypto.subtle.importKey('raw', unb64(env.ENC_KEY), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function encrypt(env, text) {
  if (!text) return null;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(env), enc.encode(text));
  return b64(iv) + '.' + b64(ct);
}
export async function decrypt(env, payload) {
  if (!payload) return null;
  const [iv, ct] = payload.split('.');
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await aesKey(env), unb64(ct));
  return dec.decode(pt);
}

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}
export const err = (message, status = 400, extra = {}) => json({ ok: false, error: message, ...extra }, status);

export function html(body) {
  return new Response(body, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-frame-options': 'DENY',
      'referrer-policy': 'same-origin',
    },
  });
}

export function getCookie(req, name) {
  const c = req.headers.get('cookie') || '';
  for (const part of c.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}
export function cookie(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/otp; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

export async function readJson(req) {
  const ct = req.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    try { return await req.json(); } catch { return {}; }
  }
  if (ct.includes('form')) {
    const f = await req.formData();
    return Object.fromEntries(f.entries());
  }
  return {};
}

// Israeli phone normalization: digits only, 972 -> 0
export function normalizePhone(p) {
  let d = String(p ?? '').replace(/[^\d]/g, '');
  if (d.startsWith('972')) d = '0' + d.slice(3);
  if (!/^0\d{8,9}$/.test(d)) return null;
  return d;
}

export const clientIp = (req) => req.headers.get('cf-connecting-ip') || '';
export const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || ''));
