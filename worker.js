// ============================================================
//  worker.js — נקודת הכניסה
//    /otp/                 האתר (קבצי client/)
//    /otp/api/send|verify  API ללקוחות (מפתח API)
//    /otp/api/...          API של האתר (Authorization: Bearer <token>)
//    /otp/mcp/<API_KEY>    שרת MCP לחיבור Claude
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

import { CORS, json, errorResponse, notFound } from './http.js';
import { login, loginGoogle, loginOptions, logout, authenticate } from './auth.js';
import { getSettings, updateSettings } from './settings.js';
import { handlePublic, requestLog, stats } from './otp.js';
import { handleMcp } from './mcp.js';
import { listCustomers, createCustomer, updateCustomer, deleteCustomer, welcomeEmail, testMail, adminTest, me, updateMe, newApiKey, meTest } from './customers.js';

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
    '/client-account.js': [clientAccountJs, JS]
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

    ['GET', /^\/admin\/customers$/, (r, e, c) => listCustomers(e, c)],
    ['POST', /^\/admin\/customers$/, (r, e, c) => createCustomer(r, e, c)],
    ['PUT', /^\/admin\/customers\/(\d+)$/, (r, e, c, p) => updateCustomer(r, e, c, +p[1])],
    ['DELETE', /^\/admin\/customers\/(\d+)$/, (r, e, c, p) => deleteCustomer(e, c, +p[1])],
    ['POST', /^\/admin\/customers\/(\d+)\/welcome$/, (r, e, c, p) => welcomeEmail(r, e, c, +p[1])],
    ['POST', /^\/admin\/customers\/(\d+)\/test$/, (r, e, c, p) => adminTest(r, e, c, +p[1])],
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
        if (path === BASE) return Response.redirect(`${url.origin}${BASE}/`, 301);
        if (!path.startsWith(`${BASE}/`)) return new Response('Not found', { status: 404 });
        path = path.slice(BASE.length);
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
