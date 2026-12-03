// ============================================================
//  docs.js — תיעוד ה-API (מקור אחד)
//    /otp/docs        דף תיעוד למתכנתים
//    /otp/llms.txt    אותו תיעוד כטקסט (Markdown) ל-AI
//    /otp/openapi.json
// ============================================================

// קישור רשמי של Claude שפותח את חלון "הוספת מחבר מותאם אישית" עם השם והכתובת ממולאים
export const claudeAddLink = origin => `https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=${encodeURIComponent('אימות טלפוני')}&connectorUrl=${encodeURIComponent(origin + '/otp/mcp')}`;

export const claudeCodePrompt = origin => `תחבר אותי לשירות האימות הטלפוני: הרץ את הפקודה claude mcp add --transport http otp ${origin}/otp/mcp ואחרי זה תגיד לי לכתוב /mcp, לבחור otp ולאשר בדפדפן.`;

export function docsMarkdown(origin, key = 'YOUR_API_KEY', limits = null) {
    const base = `${origin}/otp/api`;
    const L = limits || { code_ttl: 300, max_attempts: 5, cooldown: 60, phone_daily: 10, daily_limit: 0, tzintuk_timeout: 9 };
    return `# אימות טלפוני — תיעוד API

אימות מספר טלפון בשיחה ממספר רנדומלי (ימות המשיח). אין SMS ואין קוד שנשלח — המשתמש מקבל צינתוק, ומקליד את **4 הספרות האחרונות של המספר שהתקשר אליו**.

## איך זה עובד

1. השרת שלכם שולח \`POST /send\` עם מספר הטלפון של המשתמש.
2. המשתמש מקבל צינתוק ממספר רנדומלי (לא צריך לענות).
3. המשתמש מקליד באתר שלכם את 4 הספרות האחרונות של המספר שהתקשר.
4. השרת שלכם שולח \`POST /verify\` עם הקוד, ומקבל אם האימות הצליח.

## פרטי חיבור

| | |
|---|---|
| כתובת בסיס | \`${base}\` |
| אימות | כותרת \`Authorization: Bearer ${key}\` (או פרמטר \`api_key\`) |
| פורמט | JSON (מתקבל גם טופס או פרמטרים בכתובת) |
| תשובה | \`{"ok": true, "data": {...}}\` או \`{"ok": false, "error": {"code", "message"}}\` |

מפתח ה-API נמצא באזור האישי. יש לקרוא ל-API **מצד השרת בלבד**, כדי לא לחשוף את המפתח בדפדפן.

## POST /send — שליחת שיחת אימות

| פרמטר | חובה | תיאור |
|---|---|---|
| \`phone\` | כן | מספר טלפון ישראלי, למשל \`0501234567\` (מתקבל גם \`+972...\` ומקפים) |

\`\`\`http
POST ${base}/send
Authorization: Bearer ${key}
Content-Type: application/json

{"phone": "0501234567"}
\`\`\`

תשובה:

\`\`\`json
{"ok": true, "data": {"request_id": "6f1c2b9e-...", "phone": "0501234567", "expires_in": ${L.code_ttl}}}
\`\`\`

שומרים את \`request_id\` לשלב הבדיקה.

## POST /verify — בדיקת הקוד

| פרמטר | חובה | תיאור |
|---|---|---|
| \`request_id\` | כן* | המזהה שהתקבל מ-\`/send\` |
| \`phone\` | כן* | במקום \`request_id\` — נבדקת הבקשה הפתוחה האחרונה למספר |
| \`code\` | כן | 4 הספרות שהמשתמש הקליד |

\`\`\`http
POST ${base}/verify
Authorization: Bearer ${key}
Content-Type: application/json

{"request_id": "6f1c2b9e-...", "code": "1234"}
\`\`\`

הצלחה:

\`\`\`json
{"ok": true, "data": {"verified": true, "request_id": "6f1c2b9e-...", "phone": "0501234567"}}
\`\`\`

קוד שגוי (HTTP 400):

\`\`\`json
{"ok": false, "error": {"code": "wrong_code", "message": "קוד שגוי (נותרו 4 ניסיונות)"}}
\`\`\`

## קודי שגיאה

| HTTP | code | משמעות | מה עושים |
|---|---|---|---|
| 401 | \`unauthorized\` | מפתח API חסר או שגוי | בודקים את המפתח |
| 403 | \`forbidden\` | החשבון מושבת | פונים למנהל השירות |
| 400 | \`invalid_phone\` | מספר טלפון לא תקין | מבקשים מהמשתמש לתקן |
| 400 | \`no_token\` | המערכת עוד לא חוברה לימות המשיח | פונים למנהל השירות |
| 429 | \`cooldown\` | צריך להמתין לפני שיחה נוספת לאותו מספר | מציגים למשתמש את ההודעה |
| 429 | \`phone_limit\` | הגיע למקסימום שיחות למספר ב-24 שעות | |
| 429 | \`daily_limit\` | הגיע למקסימום שיחות ב-24 שעות | |
| 502 | \`yemot_error\` | ימות המשיח לא הוציאו את השיחה (למשל אין יחידות, או טוקן מוגבל — API_KEY_ACL_REJECT) | ההודעה המלאה ב-\`message\`, התשובה המקורית ב-\`details.yemot_response\` |
| 400 | \`wrong_code\` | קוד שגוי | המשתמש מנסה שוב |
| 400 | \`too_many_attempts\` | יותר מדי ניסיונות שגויים | שולחים שיחה חדשה |
| 400 | \`expired\` | פג תוקף הקוד | שולחים שיחה חדשה |
| 404 | \`not_found\` | הבקשה לא נמצאה | |

\`message\` תמיד בעברית וניתן להציג אותו למשתמש כמו שהוא.

## הגבלות

נקבעות באזור האישי (0 = ללא הגבלה).

| הגבלה | ערך נוכחי |
|---|---|
| תוקף הקוד | ${L.code_ttl} שניות |
| ניסיונות שגויים לכל קוד | ${L.max_attempts} |
| המתנה בין שיחות לאותו מספר | ${L.cooldown} שניות |
| שיחות לאותו מספר ב-24 שעות | ${L.phone_daily || 'ללא הגבלה'} |
| שיחות בסך הכל ב-24 שעות | ${L.daily_limit || 'ללא הגבלה'} |
| משך הצינתוק | ${L.tzintuk_timeout} שניות |

## דוגמאות קוד

### curl

\`\`\`bash
curl -X POST ${base}/send -H "Authorization: Bearer ${key}" -H "Content-Type: application/json" -d '{"phone":"0501234567"}'
curl -X POST ${base}/verify -H "Authorization: Bearer ${key}" -H "Content-Type: application/json" -d '{"request_id":"...","code":"1234"}'
\`\`\`

### JavaScript (Node.js)

\`\`\`javascript
const API = '${base}';
const headers = { Authorization: 'Bearer ' + process.env.OTP_API_KEY, 'Content-Type': 'application/json' };

async function call(path, body) {
  const r = await (await fetch(API + path, { method: 'POST', headers, body: JSON.stringify(body) })).json();
  if (!r.ok) throw new Error(r.error.message);
  return r.data;
}

const { request_id } = await call('/send', { phone: '0501234567' });
// אחרי שהמשתמש הקליד את 4 הספרות:
const { verified } = await call('/verify', { request_id, code: '1234' });
\`\`\`

### PHP

\`\`\`php
function otp($path, $body) {
    $ch = curl_init('${base}' . $path);
    curl_setopt_array($ch, [
        CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . getenv('OTP_API_KEY'), 'Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode($body),
    ]);
    return json_decode(curl_exec($ch), true);
}
$r = otp('/send', ['phone' => '0501234567']);
$requestId = $r['data']['request_id'];
$v = otp('/verify', ['request_id' => $requestId, 'code' => $_POST['code']]);
if ($v['ok'] && $v['data']['verified']) { /* אומת */ }
\`\`\`

### Python

\`\`\`python
import os, requests
API = '${base}'
H = {'Authorization': 'Bearer ' + os.environ['OTP_API_KEY']}

r = requests.post(API + '/send', json={'phone': '0501234567'}, headers=H).json()
request_id = r['data']['request_id']
v = requests.post(API + '/verify', json={'request_id': request_id, 'code': '1234'}, headers=H).json()
print(v['ok'] and v['data']['verified'])
\`\`\`

## חיבור ל-Claude

- **Claude (אתר / אפליקציה):** פותחים את הקישור ${origin}/otp/claude ← לוחצים "הוספה" ← נכנסים עם החשבון ומאשרים.
- **Claude Code:** מדביקים בשיחה: "${claudeCodePrompt(origin)}"
- ידנית: כתובת המחבר היא \`${origin}/otp/mcp\`

אחרי החיבור Claude רואה את התיעוד הזה ויכול לשלוח שיחות, לבדוק קודים, לראות את היומן ולשנות הגבלות.

ניתוק: באזור האישי באתר ← "ניתוק". הסרת המחבר ב-Claude לבד לא מודיעה לאתר, ולכן כדאי לנתק גם באתר. מפתח API חדש לא מנתק את Claude.

ביומן השיחות רואים לכל שיחה דרך מה היא נשלחה: API (עם כתובת IP), Claude, האתר או מנהל.

## הנחיות ל-AI ולמתכנתים

- תמיד מצד השרת. לא לשים את המפתח בקוד שרץ בדפדפן.
- זרימה: טופס טלפון ← \`/send\` ← טופס 4 ספרות ← \`/verify\` ← אם \`verified: true\` המספר אומת.
- בטופס הקוד כדאי לכתוב למשתמש: "קיבלת שיחה — הקלד את 4 הספרות האחרונות של המספר שהתקשר אליך".
- בשגיאה מציגים את \`error.message\` (בעברית). ב-\`wrong_code\` מאפשרים לנסות שוב; ב-\`expired\` / \`too_many_attempts\` מציעים "שלח שיחה חדשה".
- כל שיחה עולה יחידות במערכת ימות המשיח — לא לשלוח שיחות בלולאה או בבדיקות אוטומטיות.
- מפרט OpenAPI: \`${origin}/otp/openapi.json\` · תיעוד כטקסט: \`${origin}/otp/llms.txt\`
`;
}

// ---------- Markdown → HTML (מספיק לתיעוד הזה) ----------
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const inline = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');

export function mdToHtml(md) {
    const lines = md.split('\n');
    let html = '', i = 0;
    const toc = [];
    while (i < lines.length) {
        const l = lines[i];
        if (l.startsWith('```')) {
            const lang = l.slice(3).trim();
            const buf = [];
            i++;
            while (i < lines.length && !lines[i].startsWith('```')) buf.push(lines[i++]);
            i++;
            html += `<div class="code"><div class="code-head"><span>${esc(lang)}</span><button class="copy" type="button">העתקה</button></div><pre dir="ltr"><code>${esc(buf.join('\n'))}</code></pre></div>`;
            continue;
        }
        if (l.startsWith('|')) {
            const rows = [];
            while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++]);
            const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
            const head = cells(rows[0]);
            const body = rows.slice(2).map(cells);
            const hasHead = head.some(Boolean);
            html += `<div class="tbl"><table>${hasHead ? `<thead><tr>${head.map(c => `<th>${inline(c)}</th>`).join('')}</tr></thead>` : ''}<tbody>${body.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
            continue;
        }
        let m;
        if ((m = /^(#{1,3}) (.+)/.exec(l))) {
            const n = m[1].length, id = `s${toc.length}`;
            if (n === 2) toc.push({ id, title: m[2] });
            html += `<h${n} id="${id}">${inline(m[2])}</h${n}>`;
            i++; continue;
        }
        if (/^(\d+\.|-) /.test(l)) {
            const ordered = /^\d+\./.test(l);
            const items = [];
            while (i < lines.length && /^(\d+\.|-) /.test(lines[i])) items.push(lines[i++].replace(/^(\d+\.|-) /, ''));
            html += `<${ordered ? 'ol' : 'ul'}>${items.map(x => `<li>${inline(x)}</li>`).join('')}</${ordered ? 'ol' : 'ul'}>`;
            continue;
        }
        if (l.trim()) html += `<p>${inline(l)}</p>`;
        i++;
    }
    return { html, toc };
}

export function docsPage(origin, embed) {
    const { html, toc } = mdToHtml(docsMarkdown(origin));
    return `<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>תיעוד API · אימות טלפוני</title><link rel="icon" type="image/png" href="https://smt-tel-manager.netlify.app/smt.png">
<link rel="stylesheet" href="/otp/styles.css"><link rel="alternate" type="text/markdown" href="/otp/llms.txt">
<style>
body{overflow:auto} .docs{display:flex;max-width:1150px;margin:0 auto;gap:24px;padding:${embed ? '0' : '24px 20px 60px'}}
.toc{width:210px;flex:none;position:sticky;top:20px;align-self:flex-start;${embed ? 'display:none' : ''}}
.toc a{display:block;padding:7px 12px;color:var(--text-main);text-decoration:none;border-right:3px solid transparent;font-size:.9rem}
.toc a:hover{color:var(--primary-color);border-right-color:var(--primary-color);background:#f1f5f9}
.toc .links{margin-top:14px;padding-top:12px;border-top:1px solid var(--border-color)}
.doc{flex:1;min-width:0;background:#fff;border:1px solid var(--border-color);border-radius:10px;padding:28px 32px;line-height:1.75;font-size:.95rem}
.doc h1{font-size:1.6rem;color:var(--text-strong);margin-bottom:8px}.doc h2{font-size:1.2rem;color:var(--text-strong);margin:30px 0 10px;padding-top:18px;border-top:1px solid var(--border-color)}
.doc h3{font-size:1rem;color:var(--text-strong);margin:18px 0 8px}.doc p{margin:8px 0}.doc ol,.doc ul{margin:8px 22px 8px 0}.doc li{margin:4px 0}
.doc code{background:#f1f5f9;border:1px solid var(--border-color);border-radius:4px;padding:1px 6px;font-family:ui-monospace,Consolas,monospace;font-size:.85em;direction:ltr;unicode-bidi:embed}
.code{margin:10px 0;border:1px solid #1e293b;border-radius:8px;overflow:hidden;background:#0f172a}
.code-head{display:flex;justify-content:space-between;align-items:center;padding:6px 12px;background:#1e293b;color:#94a3b8;font-size:.78rem;direction:ltr}
.code-head .copy{background:none;border:1px solid #334155;color:#cbd5e1;border-radius:4px;padding:2px 10px;cursor:pointer;font-size:.75rem}
.code pre{margin:0;padding:14px;overflow-x:auto;text-align:left}.code pre code{background:none;border:0;padding:0;color:#e2e8f0;font-size:.85rem;line-height:1.6}
.tbl{overflow-x:auto;margin:10px 0}.doc table{width:100%;border-collapse:collapse;font-size:.88rem}.doc th,.doc td{border:1px solid var(--border-color);padding:8px 10px;text-align:right;vertical-align:top}.doc th{background:#f1f5f9;color:var(--text-muted)}
.top{display:flex;align-items:center;gap:12px;padding:14px 20px;background:#fff;border-bottom:1px solid var(--border-color)}.top img{width:34px}.top b{font-size:1.05rem;color:var(--primary-color)}.top .sp{flex:1}
@media(max-width:800px){.toc{display:none}.doc{padding:18px 16px}.docs{padding:${embed ? '0' : '12px'}}}
</style></head><body>
${embed ? '' : `<div class="top"><img src="https://smt-tel-manager.netlify.app/smt.png" alt=""><b>אימות טלפוני</b><span class="text-muted">תיעוד API</span><span class="sp"></span><a class="btn btn-outline" href="/otp/llms.txt">גרסה ל-AI</a><a class="btn btn-primary" href="/otp/">כניסה</a></div>`}
<div class="docs"><nav class="toc">${toc.map(t => `<a href="#${t.id}">${esc(t.title)}</a>`).join('')}
<div class="links"><a href="/otp/llms.txt">llms.txt (ל-AI)</a><a href="/otp/openapi.json">OpenAPI</a></div></nav>
<article class="doc">${html}</article></div>
<script>document.querySelectorAll('.copy').forEach(b=>b.onclick=()=>{navigator.clipboard.writeText(b.closest('.code').querySelector('code').textContent).then(()=>{b.textContent='הועתק';setTimeout(()=>b.textContent='העתקה',1500)})})</script>
</body></html>`;
}

export function openApi(origin) {
    const err = { description: 'שגיאה', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } };
    return {
        openapi: '3.1.0',
        info: { title: 'אימות טלפוני — OTP בשיחה ממספר רנדומלי', version: '1.0.0', description: 'המשתמש מקבל צינתוק ממספר רנדומלי ומקליד את 4 הספרות האחרונות של המספר. תיעוד מלא: ' + origin + '/otp/docs' },
        servers: [{ url: `${origin}/otp/api` }],
        security: [{ bearer: [] }],
        components: {
            securitySchemes: { bearer: { type: 'http', scheme: 'bearer', description: 'מפתח API מהאזור האישי' } },
            schemas: {
                Error: { type: 'object', properties: { ok: { const: false }, error: { type: 'object', properties: { code: { type: 'string' }, message: { type: 'string' }, details: { type: 'object' } }, required: ['code', 'message'] } } }
            }
        },
        paths: {
            '/send': { post: { operationId: 'sendVerificationCall', summary: 'שליחת שיחת אימות',
                requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['phone'], properties: { phone: { type: 'string', example: '0501234567' } } } } } },
                responses: { 200: { description: 'השיחה יצאה', content: { 'application/json': { schema: { type: 'object', properties: { ok: { const: true }, data: { type: 'object', properties: { request_id: { type: 'string' }, phone: { type: 'string' }, expires_in: { type: 'integer' } } } } } } } }, 400: err, 401: err, 429: err, 502: err } } },
            '/verify': { post: { operationId: 'verifyCode', summary: 'בדיקת 4 הספרות',
                requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['code'], properties: { request_id: { type: 'string' }, phone: { type: 'string' }, code: { type: 'string', example: '1234' } } } } } },
                responses: { 200: { description: 'אומת', content: { 'application/json': { schema: { type: 'object', properties: { ok: { const: true }, data: { type: 'object', properties: { verified: { const: true }, request_id: { type: 'string' }, phone: { type: 'string' } } } } } } } }, 400: err, 401: err, 404: err } } }
        }
    };
}
