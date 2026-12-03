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
    welcome_button: 'כניסה לאזור האישי',
    welcome_parts: 'login,password,claude,docs,google',
    welcome_claude_text: 'בלחיצה אחת Claude מקבל את התיעוד ויכול לשלב את האימות באתר שלכם, לשלוח שיחות ולראות את היומן. לוחצים "הוספה", נכנסים עם החשבון ומאשרים.',
    welcome_docs_text: 'למתכנת שמחבר את האתר — כתובות, דוגמאות קוד וקודי שגיאה.'
};
// חלקי המייל שאפשר לבחור: פרטי כניסה, סיסמה, חיבור ל-Claude, תיעוד API, הערת Google
export const WELCOME_PARTS = ['login', 'password', 'claude', 'docs', 'google'];

const FIELDS = {
    resend_api_key: 200, mail_from: 200, site_url: 300, support_email: 200, units_url: 300, google_enabled: 1, google_client_id: 200,
    welcome_subject: 200, welcome_title: 200, welcome_body: 4000, welcome_button: 60,
    welcome_parts: 100, welcome_claude_text: 1000, welcome_docs_text: 1000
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
        // קישור לקניית יחידות — מוצג ללקוחות ליד יתרת היחידות
        units_url: pick('units_url', 'https://pitronot-lemosdot.com/yechidot/buy'),
        google_enabled: pick('google_enabled', '1') === '1',
        google_client_id: pick('google_client_id', env.GOOGLE_CLIENT_ID || ''),
        welcome_subject: pick('welcome_subject', DEFAULT_WELCOME.welcome_subject),
        welcome_title: pick('welcome_title', DEFAULT_WELCOME.welcome_title),
        welcome_body: pick('welcome_body', DEFAULT_WELCOME.welcome_body),
        welcome_button: pick('welcome_button', DEFAULT_WELCOME.welcome_button),
        // רשימה ריקה נשמרת כ-'none' (אחרת היה חוזר לברירת המחדל)
        welcome_parts: pick('welcome_parts', DEFAULT_WELCOME.welcome_parts),
        welcome_claude_text: pick('welcome_claude_text', DEFAULT_WELCOME.welcome_claude_text),
        welcome_docs_text: pick('welcome_docs_text', DEFAULT_WELCOME.welcome_docs_text)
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
        let v = k === 'google_enabled' ? (body[k] ? '1' : '0')
            : k === 'welcome_parts' ? (partsList(body[k]).join(',') || 'none')
            : String(body[k] ?? '').slice(0, max);
        if (k !== 'welcome_body') v = v.trim();
        if (k === 'resend_api_key' && v && !/^re_[\w-]{10,}$/.test(v)) throw badRequest('מפתח Resend אמור להתחיל ב-re_');
        if (k === 'site_url' && v && !/^https:\/\//.test(v)) throw badRequest('כתובת האתר חייבת להתחיל ב-https://');
        if (k === 'units_url' && v && !/^https?:\/\//.test(v)) throw badRequest('הקישור לקניית יחידות חייב להתחיל ב-https://');
        stmts.push(env.DB.prepare('INSERT INTO otp_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at').bind(k, v, now));
    }
    if (stmts.length) await env.DB.batch(stmts);
    return getConfig(env);
}

export function partsList(v) {
    const arr = Array.isArray(v) ? v : String(v || '').split(',');
    return arr.map(x => String(x).trim()).filter(x => WELCOME_PARTS.includes(x));
}

// החלפת {שם} {מייל} בטקסט
export function fillTemplate(text, vars) {
    return String(text || '').replace(/\{([^{}]+)\}/g, (m, k) => (vars[k.trim()] !== undefined ? vars[k.trim()] : m));
}
