// ============================================================
//  worker.js — נקודת הכניסה
//    /otp/                 האתר (קבצי client/)
//    /otp/api/send|verify  API ללקוחות (מפתח API)
//    /otp/api/...          API של האתר (Authorization: Bearer <token>)
//    /otp/mcp              שרת MCP לחיבור Claude (כניסה רגילה דרך /otp/oauth/*)
//    /otp/docs · /otp/llms.txt · /otp/openapi.json   תיעוד
// ============================================================
import indexHtml from './client/index.html';
import stylesCss from './client/styles.css';
import loginCss from './client/login.css';
import mobileCss from './client/mobile.css';
import clientAppJs from './client/client-app.js';
import clientLoginJs from './client/client-login.js';
import clientDashboardJs from './client/client-dashboard.js';
import clientCustomersJs from './client/client-customers.js';
import clientLogJs from './client/client-log.js';
import clientSettingsJs from './client/client-settings.js';
import clientAccountJs from './client/client-account.js';
import clientLimitsJs from './client/client-limits.js';
import clientDocsJs from './client/client-docs.js';

import { CORS, json, errorResponse, notFound } from './http.js';
import { login, loginGoogle, loginOptions, logout, authenticate } from './auth.js';
import { getSettings, updateSettings } from './settings.js';
import { handlePublic, requestLog, stats } from './otp.js';
import { handleMcp } from './mcp.js';
import { docsPage, docsMarkdown, openApi, claudeAddLink } from './docs.js';
import { protectedResource, authServer, register, token, revoke, clientInfo, approve, authorizePage, preflight } from './oauth.js';
import { listCustomers, createCustomer, updateCustomer, deleteCustomer, welcomeEmail, testMail, adminTest, me, updateMe, newApiKey, meTest, impersonate, deleteLog, meYemot, adminYemot, meClaudeOff, adminClaudeOff } from './customers.js';

const BASE = '/otp';
const JS = 'application/javascript', CSS = 'text/css';
const FILES = {
    '/styles.css': [stylesCss, CSS],
    '/login.css': [loginCss, CSS],
    '/mobile.css': [mobileCss, CSS],
    '/client-app.js': [clientAppJs, JS],
    '/client-login.js': [clientLoginJs, JS],
    '/client-dashboard.js': [clientDashboardJs, JS],
    '/client-customers.js': [clientCustomersJs, JS],
    '/client-log.js': [clientLogJs, JS],
    '/client-settings.js': [clientSettingsJs, JS],
    '/client-account.js': [clientAccountJs, JS],
    '/client-limits.js': [clientLimitsJs, JS],
    '/client-docs.js': [clientDocsJs, JS]
};

// [שיטה, נתיב, פעולה(request, env, ctx, params, url)] — כולם דורשים כניסה
const ROUTES = [
    ['GET', /^\/auth\/me$/, (r, e, c) => c.user],
    ['POST', /^\/auth\/logout$/, (r, e) => logout(r, e)],

    ['GET', /^\/dashboard$/, async (r, e, c) => ({ ...(await stats(e, c.admin ? null : c.customer.id)), recent: (await requestLog(e, new URL('http://x/'), c.admin ? null : c.customer.id)).slice(0, 10) })],
    ['GET', /^\/log$/, (r, e, c, p, u) => requestLog(e, u, c.admin ? (u.searchParams.get('customer_id') || null) : c.customer.id)],

    ['GET', /^\/me$/, (r, e, c) => me(e, c)],
    ['PUT', /^\/me$/, (r, e, c) => updateMe(r, e, c)],
    ['POST', /^\/me\/apikey$/, (r, e, c) => newApiKey(e, c)],
    ['POST', /^\/me\/test$/, (r, e, c) => meTest(r, e, c)],
    ['GET', /^\/me\/yemot$/, (r, e, c, p, u) => meYemot(e, c, u)],
    ['DELETE', /^\/me\/claude$/, (r, e, c) => meClaudeOff(e, c)],

    ['GET', /^\/admin\/customers$/, (r, e, c) => listCustomers(e, c)],
    ['POST', /^\/admin\/customers$/, (r, e, c) => createCustomer(r, e, c)],
    ['PUT', /^\/admin\/customers\/(\d+)$/, (r, e, c, p) => updateCustomer(r, e, c, +p[1])],
    ['DELETE', /^\/admin\/customers\/(\d+)$/, (r, e, c, p) => deleteCustomer(e, c, +p[1])],
    ['POST', /^\/admin\/customers\/(\d+)\/welcome$/, (r, e, c, p) => welcomeEmail(r, e, c, +p[1])],
    ['POST', /^\/admin\/customers\/(\d+)\/test$/, (r, e, c, p) => adminTest(r, e, c, +p[1])],
    ['GET', /^\/admin\/customers\/(\d+)\/yemot$/, (r, e, c, p, u) => adminYemot(e, c, +p[1], u)],
    ['DELETE', /^\/admin\/customers\/(\d+)\/claude$/, (r, e, c, p) => adminClaudeOff(e, c, +p[1])],
    ['POST', /^\/admin\/customers\/(\d+)\/impersonate$/, (r, e, c, p) => impersonate(e, c, +p[1])],
    ['DELETE', /^\/admin\/log$/, (r, e, c) => deleteLog(r, e, c)],
    ['POST', /^\/oauth\/approve$/, (r, e, c) => approve(r, e, c)],
    ['GET', /^\/admin\/settings$/, (r, e, c) => getSettings(e, c)],
    ['PUT', /^\/admin\/settings$/, (r, e, c) => updateSettings(r, e, c)],
    ['POST', /^\/admin\/settings\/test-mail$/, (r, e, c) => testMail(r, e, c)]
];

async function handleApi(request, env, path, url) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (path === '/send' || path === '/verify') return handlePublic(request, env, path.slice(1));
    if (path === '/auth/login' && request.method === 'POST') return json(await login(request, env));
    if (path === '/auth/google' && request.method === 'POST') return json(await loginGoogle(request, env));
    if (path === '/auth/options' && request.method === 'GET') return json(await loginOptions(env));
    if (path === '/oauth/client' && request.method === 'GET') return json(await clientInfo(env, url));
    for (const [method, re, handler] of ROUTES) {
        if (method !== request.method) continue;
        const p = re.exec(path);
        if (!p) continue;
        const ctx = await authenticate(request, env);
        return json(await handler(request, env, ctx, p, url));
    }
    throw notFound('הנתיב לא נמצא');
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        let path = url.pathname;
        // מטא-דאטה של OAuth בשורש הדומיין (לפי התקן) — רק עבור /otp
        if (path.startsWith('/.well-known/oauth-protected-resource/otp')) return protectedResource(url.origin);
        if (path === '/.well-known/oauth-authorization-server/otp' || path === '/.well-known/openid-configuration/otp') return authServer(url.origin);
        if (path === BASE) return Response.redirect(`${url.origin}${BASE}/`, 301);
        if (!path.startsWith(`${BASE}/`)) return new Response('Not found', { status: 404 });
        path = path.slice(BASE.length);
        // תיעוד
        if (path === '/docs' || path === '/docs/') return new Response(docsPage(url.origin, url.searchParams.has('embed')), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' } });
        if (path === '/llms.txt' || path === '/docs.md') return new Response(docsMarkdown(url.origin), { headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Access-Control-Allow-Origin': '*' } });
        if (path === '/openapi.json') return new Response(JSON.stringify(openApi(url.origin), null, 2), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' } });
        // קישור קצר: פותח את Claude עם חלון "הוספת מחבר" ממולא
        if (path === '/claude' || path === '/claude/') return Response.redirect(claudeAddLink(url.origin), 302);
        // OAuth לחיבור Claude
        if (path.startsWith('/.well-known/oauth-protected-resource')) return protectedResource(url.origin);
        if (path === '/.well-known/oauth-authorization-server' || path === '/.well-known/openid-configuration') return authServer(url.origin);
        if (path.startsWith('/oauth/') && request.method === 'OPTIONS') return preflight();
        if (path === '/oauth/register' && request.method === 'POST') return register(request, env);
        if (path === '/oauth/token' && request.method === 'POST') return token(request, env);
        if (path === '/oauth/revoke' && request.method === 'POST') return revoke(request, env);
        if (path === '/oauth/authorize') return new Response(authorizePage(), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
        const mcp = /^\/mcp(?:\/([\w-]+))?\/?$/.exec(path);
        if (mcp) {
            try { return await handleMcp(request, env, mcp[1]); } catch (e) { console.error(e); return new Response(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32603, message: 'Internal error' } }), { status: 500, headers: { 'Content-Type': 'application/json' } }); }
        }
        if (path === '/api' || path.startsWith('/api/')) {
            try {
                return await handleApi(request, env, path.slice(4), url);
            } catch (e) {
                return errorResponse(e);
            }
        }
        const file = FILES[path];
        if (file) return new Response(file[0], { headers: { 'Content-Type': `${file[1]}; charset=utf-8`, 'Cache-Control': 'no-cache' } });
        return new Response(indexHtml, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' } });
    }
};
