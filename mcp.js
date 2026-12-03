// ============================================================
//  mcp.js — שרת MCP לחיבור Claude (Streamable HTTP, JSON-RPC)
//  כתובת לכל לקוח:  https://smti.uk/otp/mcp/<API_KEY>
//  (או /otp/mcp עם Authorization: Bearer <API_KEY>)
//  Claude רואה את תיעוד ה-API ויכול לבצע פעולות בחשבון של הלקוח.
// ============================================================
import { ApiError } from './http.js';
import { sendCode, verifyCode, requestLog, stats } from './otp.js';
import { me, updateMe, newApiKey } from './customers.js';

const SERVER = { name: 'smti-otp', title: 'אימות טלפוני (ימות המשיח)', version: '1.0.0' };
const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const MCP_HEADERS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS, DELETE', 'Access-Control-Allow-Headers': '*', 'Access-Control-Expose-Headers': 'Mcp-Session-Id' };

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
    { name: 'set_yemot_token', title: 'עדכון טוקן ימות המשיח', description: 'שמירת הטוקן של מערכת ימות המשיח שממנה יוצאות השיחות (בפורמט מספר_מערכת:סיסמה או טוקן).', inputSchema: { type: 'object', properties: { token: { type: 'string' } }, required: ['token'] } },
    { name: 'regenerate_api_key', title: 'מפתח API חדש', description: 'יוצר מפתח API חדש. המפתח הקודם — וגם כתובת החיבור הזו ל-Claude — יפסיקו לעבוד מיד.', inputSchema: { type: 'object', properties: { confirm: { type: 'boolean', description: 'חובה true' } }, required: ['confirm'] }, annotations: { destructiveHint: true } }
];

export function apiDocs(base, c) {
    return `# API — אימות טלפוני בשיחה ממספר רנדומלי (ימות המשיח)

איך זה עובד:
1. השרת שולח POST ${base}/send עם מספר הטלפון.
2. המשתמש מקבל צינתוק ממספר רנדומלי (לא צריך לענות). כל שיחה עולה 0.1 יחידה מהמערכת בימות המשיח.
3. המשתמש מקליד באתר את 4 הספרות האחרונות של המספר שהתקשר.
4. השרת שולח POST ${base}/verify עם הקוד ומקבל verified: true / שגיאה.

אימות: כותרת Authorization: Bearer ${c.api_key}   (או פרמטר ?api_key=)
גוף: JSON, טופס או פרמטרים בכתובת. מומלץ לקרוא רק מצד השרת כדי לא לחשוף את המפתח.

## POST ${base}/send
{"phone": "0501234567"}
→ 200 {"ok": true, "data": {"request_id": "uuid", "phone": "0501234567", "expires_in": ${c.code_ttl}}}

## POST ${base}/verify
{"request_id": "uuid", "code": "1234"}      (או "phone" במקום request_id — הבקשה הפתוחה האחרונה למספר)
→ 200 {"ok": true, "data": {"verified": true, "request_id": "uuid", "phone": "0501234567"}}
→ 400 {"ok": false, "error": {"code": "wrong_code", "message": "קוד שגוי (נותרו 4 ניסיונות)"}}

## שגיאות — {"ok": false, "error": {"code", "message", "details"?}}
- 401 unauthorized — מפתח חסר/שגוי · 403 forbidden — החשבון מושבת
- 400 invalid_phone — מספר לא תקין · 400 no_token — לא הוגדר טוקן ימות המשיח
- 429 cooldown — המתנה בין שיחות לאותו מספר · 429 phone_limit · 429 daily_limit
- 502 yemot_error — שגיאה מימות המשיח; message מכיל את ההודעה המלאה, details.yemot_response את התשובה המלאה
- 400 wrong_code · too_many_attempts · expired · 404 not_found

## ההגבלות הנוכחיות של החשבון
תוקף קוד ${c.code_ttl} שניות · ${c.max_attempts} ניסיונות · המתנה ${c.cooldown} שניות בין שיחות לאותו מספר · ${c.phone_daily || 'ללא הגבלה'} שיחות למספר ב-24 שעות · ${c.daily_limit || 'ללא הגבלה'} שיחות ב-24 שעות · צינתוק ${c.tzintuk_timeout} שניות

## דוגמה — Node.js
const API = '${base}';
const headers = { Authorization: 'Bearer ' + process.env.OTP_API_KEY, 'Content-Type': 'application/json' };
const s = await (await fetch(API + '/send', { method: 'POST', headers, body: JSON.stringify({ phone }) })).json();
if (!s.ok) throw new Error(s.error.message);
// אחרי שהמשתמש הקליד את הקוד:
const v = await (await fetch(API + '/verify', { method: 'POST', headers, body: JSON.stringify({ request_id: s.data.request_id, code }) })).json();
if (v.ok && v.data.verified) { /* הטלפון אומת */ }

## דוגמה — PHP
$ch = curl_init('${base}/send');
curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true,
  CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $apiKey, 'Content-Type: application/json'],
  CURLOPT_POSTFIELDS => json_encode(['phone' => $phone])]);
$res = json_decode(curl_exec($ch), true);

## דוגמה — curl
curl -X POST ${base}/send -H "Authorization: Bearer ${c.api_key}" -H "Content-Type: application/json" -d '{"phone":"0501234567"}'
`;
}

const INSTRUCTIONS = 'שרת לאימות מספרי טלפון בצינתוק ממספר רנדומלי דרך ימות המשיח. כדי לשלב באתר או במערכת — קרא קודם get_api_docs. שליחת שיחה עולה יחידות מהמערכת של המשתמש בימות המשיח, לכן שלח שיחות רק כשהמשתמש ביקש. כשיש שגיאה מימות המשיח הצג למשתמש את ההודעה המלאה.';

async function callTool(env, c, base, name, a = {}) {
    const ctx = { customer: c };
    switch (name) {
        case 'get_api_docs': return apiDocs(base, c);
        case 'get_account': {
            const m = await me(env, ctx);
            return { name: m.name, email: m.email, yemot_token_set: !!m.yemot_token, api_key: m.api_key, active: !!m.active,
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
        case 'set_yemot_token': {
            await updateMe(new Request('http://x/', { method: 'PUT', body: JSON.stringify({ yemot_token: a.token }) }), env, ctx);
            return { saved: true };
        }
        case 'regenerate_api_key': {
            if (a.confirm !== true) throw new ApiError(400, 'confirm_required', 'יש לשלוח confirm: true');
            const m = await newApiKey(env, ctx);
            return { api_key: m.api_key, new_mcp_url: `${base.replace(/\/api$/, '')}/mcp/${m.api_key}`, note: 'החיבור הנוכחי ל-Claude הפסיק לעבוד — יש לעדכן את כתובת המחבר' };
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
    if (!c || !c.active) return out(rpcErr(null, -32001, c ? 'החשבון מושבת' : 'מפתח API חסר או שגוי — העתיקו את כתובת המחבר מהאזור האישי'), 401);
    const base = `${new URL(request.url).origin}/otp/api`;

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
                try {
                    const r = await callTool(env, c, base, name, args || {});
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
