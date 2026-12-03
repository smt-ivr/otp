// ============================================================
//  mcp.js — שרת MCP לחיבור Claude (Streamable HTTP, JSON-RPC)
//  כתובת אחת לכולם: https://smti.uk/otp/mcp  — Claude פותח מסך כניסה (oauth.js)
//  אפשר גם: /otp/mcp/<API_KEY>  או  Authorization: Bearer <API_KEY>
//  Claude רואה את תיעוד ה-API ויכול לבצע פעולות בחשבון של הלקוח.
// ============================================================
import { ApiError } from './http.js';
import { sendCode, verifyCode, requestLog, stats } from './otp.js';
import { me, updateMe, newApiKey } from './customers.js';
import { docsMarkdown } from './docs.js';
import { utcNow } from './time.js';
import { resourceMetaUrl } from './oauth.js';

const SERVER = { name: 'smti-otp', title: 'אימות טלפוני (ימות המשיח)', version: '1.0.0' };
const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const MCP_HEADERS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS, DELETE', 'Access-Control-Allow-Headers': '*', 'Access-Control-Expose-Headers': 'Mcp-Session-Id, WWW-Authenticate' };

const LIMIT_PROPS = {
    code_ttl: { type: 'integer', minimum: 30, maximum: 3600, description: 'תוקף הקוד בשניות' },
    max_attempts: { type: 'integer', minimum: 1, maximum: 50, description: 'מספר ניסיונות שגויים מותר לכל קוד' },
    cooldown: { type: 'integer', minimum: 0, maximum: 3600, description: 'המתנה בשניות בין שיחות לאותו מספר (0 = בלי)' },
    phone_daily: { type: 'integer', minimum: 0, maximum: 1000, description: 'מקסימום שיחות לאותו מספר ב-24 שעות (0 = ללא הגבלה)' },
    daily_limit: { type: 'integer', minimum: 0, maximum: 1000000, description: 'מקסימום שיחות בסך הכל ב-24 שעות (0 = ללא הגבלה)' },
    tzintuk_timeout: { type: 'integer', minimum: 1, maximum: 16, description: 'משך הצינתוק בשניות' }
};

const TOOLS = [
    { name: 'get_api_docs', title: 'תיעוד ה-API', description: 'מחזיר את התיעוד המלא של ה-API (כתובות, פרמטרים, תשובות, קודי שגיאה ודוגמאות קוד) עם מפתח ה-API של החשבון. השתמש בזה כדי לשלב את האימות באתר או במערכת של המשתמש.', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
    { name: 'get_account', title: 'פרטי החשבון', description: 'פרטי החשבון: שם, מייל, האם מוגדר טוקן ימות המשיח, מפתח API, ההגבלות הנוכחיות וסטטיסטיקה (היום והחודש).', inputSchema: { type: 'object', properties: {} }, annotations: { readOnlyHint: true } },
    { name: 'send_verification_call', title: 'שליחת שיחת אימות', description: 'שולח צינתוק ממספר רנדומלי למספר הטלפון (עולה 0.1 יחידה מהמערכת בימות המשיח). מחזיר request_id. מקבל השיחה צריך להקיש את 4 הספרות האחרונות של המספר שהתקשר אליו, ואז בודקים עם verify_code.', inputSchema: { type: 'object', properties: { phone: { type: 'string', description: 'מספר טלפון ישראלי, למשל 0501234567' } }, required: ['phone'] } },
    { name: 'verify_code', title: 'בדיקת קוד', description: 'בודק את 4 הספרות שהמשתמש הקיש מול השיחה. אפשר לשלוח request_id (מומלץ) או phone (תיבדק הבקשה הפתוחה האחרונה למספר).', inputSchema: { type: 'object', properties: { request_id: { type: 'string' }, phone: { type: 'string' }, code: { type: 'string', description: '4 ספרות' } }, required: ['code'] } },
    { name: 'get_call_log', title: 'יומן שיחות', description: 'יומן שיחות האימות האחרונות (עד 300), כולל שגיאות מלאות מימות המשיח.', inputSchema: { type: 'object', properties: { status: { type: 'string', enum: ['pending', 'verified', 'failed', 'expired', 'error'] }, phone: { type: 'string', description: 'סינון לפי חלק ממספר הטלפון' }, limit: { type: 'integer', minimum: 1, maximum: 300, default: 50 } } }, annotations: { readOnlyHint: true } },
    { name: 'update_limits', title: 'עדכון הגבלות', description: 'עדכון ההגבלות של החשבון. שולחים רק את השדות שרוצים לשנות.', inputSchema: { type: 'object', properties: LIMIT_PROPS } },
    { name: 'regenerate_api_key', title: 'מפתח API חדש', description: 'יוצר מפתח API חדש. המפתח הקודם — וגם כתובת החיבור הזו ל-Claude — יפסיקו לעבוד מיד.', inputSchema: { type: 'object', properties: { confirm: { type: 'boolean', description: 'חובה true' } }, required: ['confirm'] }, annotations: { destructiveHint: true } }
];


const INSTRUCTIONS = 'שרת לאימות מספרי טלפון בצינתוק ממספר רנדומלי דרך ימות המשיח. כדי לשלב באתר או במערכת — קרא קודם get_api_docs. שליחת שיחה עולה יחידות מהמערכת של המשתמש בימות המשיח, לכן שלח שיחות רק כשהמשתמש ביקש. כשיש שגיאה מימות המשיח הצג למשתמש את ההודעה המלאה.';

async function callTool(env, c, origin, name, a = {}) {
    const ctx = { customer: c };
    switch (name) {
        case 'get_api_docs': return docsMarkdown(origin, c.api_key, c);
        case 'get_account': {
            const m = await me(env, ctx);
            return { name: m.name, email: m.email, yemot_connected: m.token_set, api_key: m.api_key, active: !!m.active,
                limits: { code_ttl: m.code_ttl, max_attempts: m.max_attempts, cooldown: m.cooldown, phone_daily: m.phone_daily, daily_limit: m.daily_limit, tzintuk_timeout: m.tzintuk_timeout },
                stats: m.stats };
        }
        case 'send_verification_call': return sendCode(env, c, a.phone, 'claude');
        case 'verify_code': return verifyCode(env, c, a);
        case 'get_call_log': {
            const u = new URL('http://x/');
            if (a.status) u.searchParams.set('status', a.status);
            if (a.phone) u.searchParams.set('phone', String(a.phone));
            const rows = await requestLog(env, u, c.id);
            return rows.slice(0, Math.min(300, a.limit || 50)).map(({ customer_id, customer_name, ...r }) => r);
        }
        case 'update_limits': {
            const m = await updateMe(new Request('http://x/', { method: 'PUT', body: JSON.stringify(a) }), env, ctx);
            return { saved: true, limits: { code_ttl: m.code_ttl, max_attempts: m.max_attempts, cooldown: m.cooldown, phone_daily: m.phone_daily, daily_limit: m.daily_limit, tzintuk_timeout: m.tzintuk_timeout } };
        }
        case 'regenerate_api_key': {
            if (a.confirm !== true) throw new ApiError(400, 'confirm_required', 'יש לשלוח confirm: true');
            const m = await newApiKey(env, ctx);
            return { api_key: m.api_key, note: 'החיבור הנוכחי ל-Claude הפסיק לעבוד — יש להתחבר מחדש למחבר' };
        }
        default: throw new ApiError(404, 'unknown_tool', `כלי לא מוכר: ${name}`);
    }
}

const rpc = (id, result) => ({ jsonrpc: '2.0', id, result });
const rpcErr = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
const out = (body, status = 200) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { ...MCP_HEADERS, ...(body === null ? {} : { 'Content-Type': 'application/json' }) } });

export async function handleMcp(request, env, keyFromPath) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: MCP_HEADERS });
    if (request.method === 'DELETE') return out(null, 204);
    if (request.method !== 'POST') return new Response('MCP endpoint — POST JSON-RPC', { status: 405, headers: { ...MCP_HEADERS, Allow: 'POST' } });

    const h = request.headers.get('Authorization') || '';
    const key = keyFromPath || (h.startsWith('Bearer ') ? h.slice(7).trim() : new URL(request.url).searchParams.get('api_key') || '');
    const c = key ? await env.DB.prepare('SELECT * FROM otp_customers WHERE api_key = ?').bind(key).first() : null;
    const origin = new URL(request.url).origin;
    if (!c || !c.active) {
        // בלי מפתח: Claude מתחיל כניסה רגילה (OAuth) לפי הכותרת הזו
        return new Response(JSON.stringify(rpcErr(null, -32001, c ? 'החשבון מושבת' : 'נדרשת כניסה לחשבון')), { status: 401, headers: { ...MCP_HEADERS, 'Content-Type': 'application/json',
            'WWW-Authenticate': `Bearer realm="otp", resource_metadata="${resourceMetaUrl(origin)}"` } });
    }

    let msg;
    try { msg = await request.json(); } catch (e) { return out(rpcErr(null, -32700, 'Parse error'), 400); }

    const handle = async m => {
        if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') return rpcErr(m && m.id, -32600, 'Invalid Request');
        const isNote = m.id === undefined || m.id === null;
        switch (m.method) {
            case 'initialize': {
                const v = m.params && m.params.protocolVersion;
                return rpc(m.id, { protocolVersion: PROTOCOLS.includes(v) ? v : PROTOCOLS[0], capabilities: { tools: { listChanged: false } }, serverInfo: SERVER, instructions: INSTRUCTIONS });
            }
            case 'ping': return rpc(m.id, {});
            case 'tools/list': return rpc(m.id, { tools: TOOLS });
            case 'tools/call': {
                const { name, arguments: args } = m.params || {};
                await env.DB.prepare(`UPDATE otp_customers SET claude_last_used_at = ?1, claude_connected_at = COALESCE(claude_connected_at, ?1) WHERE id = ?2`).bind(utcNow(), c.id).run();
                try {
                    const r = await callTool(env, c, origin, name, args || {});
                    return rpc(m.id, { content: [{ type: 'text', text: typeof r === 'string' ? r : JSON.stringify(r, null, 2) }] });
                } catch (e) {
                    const text = e instanceof ApiError ? `${e.code}: ${e.message}${e.details ? '\n' + JSON.stringify(e.details, null, 2) : ''}` : 'אירעה תקלה בשרת, נסו שוב';
                    if (!(e instanceof ApiError)) console.error(e && e.stack || e);
                    return rpc(m.id, { content: [{ type: 'text', text }], isError: true });
                }
            }
            case 'resources/list': return rpc(m.id, { resources: [] });
            case 'prompts/list': return rpc(m.id, { prompts: [] });
            default: return isNote ? null : rpcErr(m.id, -32601, `Method not found: ${m.method}`);
        }
    };

    if (Array.isArray(msg)) {
        const res = (await Promise.all(msg.map(handle))).filter(Boolean);
        return res.length ? out(res) : out(null, 202);
    }
    const res = await handle(msg);
    return res ? out(res) : out(null, 202);
}
