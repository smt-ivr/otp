// ============================================================
//  settings.js — הגדרות המערכת (מנהל, נערכות באתר)
//  GET  /admin/settings     PUT /admin/settings
//  ערך שלא נקבע באתר נלקח מ-wrangler.toml / משתני הוורקר.
// ============================================================
import { readJson, badRequest } from './http.js';
import { requireAdmin } from './auth.js';
import { utcNow } from './time.js';

export const DEFAULT_WELCOME = {
    welcome_subject: 'נפתח לכם חשבון בשירות האימות הטלפוני',
    welcome_title: 'ברוכים הבאים לשירות האימות הטלפוני',
    welcome_body: 'שלום {שם},\n\nנפתח עבורכם חשבון בשירות אימות מספרי טלפון בשיחה ממספר רנדומלי. באזור האישי תמצאו את מפתח ה-API, הגדרת הטוקן של ימות המשיח ושיחת בדיקה.\n\nאלה פרטי הכניסה שלכם:',
    welcome_button: 'כניסה לאזור האישי'
};

const FIELDS = {
    resend_api_key: 200, mail_from: 200, site_url: 300, support_email: 200, google_enabled: 1, google_client_id: 200,
    welcome_subject: 200, welcome_title: 200, welcome_body: 4000, welcome_button: 60
};

export async function getConfig(env) {
    const { results } = await env.DB.prepare('SELECT key, value FROM otp_settings').all();
    const s = Object.fromEntries(results.map(r => [r.key, r.value]));
    const pick = (k, fallback) => (s[k] !== undefined && s[k] !== null && s[k] !== '' ? s[k] : fallback);
    return {
        resend_api_key: pick('resend_api_key', env.RESEND_API_KEY || ''),
        mail_from: pick('mail_from', env.MAIL_FROM || ''),
        site_url: pick('site_url', env.SITE_URL || 'https://smti.uk/otp/'),
        support_email: pick('support_email', ''),
        google_enabled: pick('google_enabled', '1') === '1',
        google_client_id: pick('google_client_id', env.GOOGLE_CLIENT_ID || ''),
        welcome_subject: pick('welcome_subject', DEFAULT_WELCOME.welcome_subject),
        welcome_title: pick('welcome_title', DEFAULT_WELCOME.welcome_title),
        welcome_body: pick('welcome_body', DEFAULT_WELCOME.welcome_body),
        welcome_button: pick('welcome_button', DEFAULT_WELCOME.welcome_button)
    };
}

export async function getSettings(env, ctx) {
    requireAdmin(ctx);
    return getConfig(env);
}

export async function updateSettings(request, env, ctx) {
    requireAdmin(ctx);
    const body = await readJson(request);
    const now = utcNow();
    const stmts = [];
    for (const [k, max] of Object.entries(FIELDS)) {
        if (body[k] === undefined) continue;
        let v = k === 'google_enabled' ? (body[k] ? '1' : '0') : String(body[k] ?? '').slice(0, max);
        if (k !== 'welcome_body') v = v.trim();
        if (k === 'resend_api_key' && v && !/^re_[\w-]{10,}$/.test(v)) throw badRequest('מפתח Resend אמור להתחיל ב-re_');
        if (k === 'site_url' && v && !/^https:\/\//.test(v)) throw badRequest('כתובת האתר חייבת להתחיל ב-https://');
        stmts.push(env.DB.prepare('INSERT INTO otp_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at').bind(k, v, now));
    }
    if (stmts.length) await env.DB.batch(stmts);
    return getConfig(env);
}

// החלפת {שם} {מייל} בטקסט
export function fillTemplate(text, vars) {
    return String(text || '').replace(/\{([^{}]+)\}/g, (m, k) => (vars[k.trim()] !== undefined ? vars[k.trim()] : m));
}
