// ============================================================
//  client-login.js — מסך הכניסה
//  כניסה שמורה -> האתר נפתח מיד (נבדק ברקע). אחרת: מייל + סיסמה, או Google.
// ============================================================

const API = '/otp/api';
const TOKEN_KEY = 'otp_token';
const USER_KEY = 'otp_user';

export function clearSession() {
    try { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); } catch (e) { /* ignore */ }
}

function saveSession(token, user) {
    try { localStorage.setItem(TOKEN_KEY, token); localStorage.setItem(USER_KEY, JSON.stringify(user)); } catch (e) { /* ignore */ }
}

async function call(method, path, body, token, timeoutMs = 15000) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let res;
    try {
        res = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: ctrl.signal });
    } catch (e) {
        throw new Error(e.name === 'AbortError' ? 'השרת לא ענה בזמן, נסו שוב' : 'אין חיבור לשרת');
    } finally {
        clearTimeout(timer);
    }
    const data = await res.json().catch(() => null);
    if (!data || !data.ok) {
        const e = new Error(data && data.error ? data.error.message : 'אין חיבור לשרת');
        e.status = res.status;
        throw e;
    }
    return data.data;
}

export async function setupLogin(onSuccess) {
    const $ = id => document.getElementById(id);
    const user = $('usernameInput'), pass = $('passwordInput'), btn = $('loginBtn');
    const showError = text => { $('loginErrorText').textContent = text; $('loginError').classList.remove('hidden'); };

    $('lgEye').onclick = () => {
        const show = pass.type === 'password';
        pass.type = show ? 'text' : 'password';
        $('lgEye').innerHTML = `<i class="fas ${show ? 'fa-eye-slash' : 'fa-eye'}"></i>`;
        pass.focus();
    };
    const caps = e => { if (e.getModifierState) $('lgCaps').classList.toggle('hidden', !e.getModifierState('CapsLock')); };
    pass.addEventListener('keydown', caps);
    pass.addEventListener('keyup', caps);

    let done = false;
    const finish = u => { if (done) return; done = true; onSuccess(u); };

    // כניסה שמורה — האתר נפתח מיד, והכניסה נבדקת ברקע (401 בקריאה הראשונה מחזיר למסך הכניסה)
    let token = null, saved = null;
    try { token = localStorage.getItem(TOKEN_KEY); saved = JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch (e) { /* ignore */ }
    if (token && saved) {
        finish(saved);
        call('GET', '/auth/me', null, token, 8000).then(u => { try { localStorage.setItem(USER_KEY, JSON.stringify(u)); } catch (e) { /* ignore */ } }).catch(() => {});
        return;
    }
    user.focus();

    setupGoogle(r => { saveSession(r.token, r.user); finish(r.user); }, showError);

    $('loginForm').onsubmit = async e => {
        e.preventDefault();
        $('loginError').classList.add('hidden');
        if (!user.value.trim() || !pass.value) return showError('יש להזין מייל וסיסמה');
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i><span>מאמת...</span>';
        try {
            const r = await call('POST', '/auth/login', { email: user.value.trim(), password: pass.value });
            saveSession(r.token, r.user);
            finish(r.user);
        } catch (er) {
            showError(er.message);
            btn.disabled = false;
            btn.innerHTML = '<span>כניסה</span><i class="fas fa-arrow-left"></i>';
            pass.select();
        }
    };
}

// ---------- כניסה עם Google ----------
async function setupGoogle(onLogin, showError) {
    let clientId;
    try { clientId = (await call('GET', '/auth/options', null, null, 8000)).google_client_id; } catch (e) { return; }
    if (!clientId) return;
    await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://accounts.google.com/gsi/client?hl=he';
        s.async = true;
        s.onload = resolve;
        s.onerror = reject;
        document.head.appendChild(s);
    }).catch(() => null);
    if (!window.google || !google.accounts || !google.accounts.id) return;
    google.accounts.id.initialize({
        client_id: clientId,
        ux_mode: 'popup',
        callback: async resp => {
            document.getElementById('loginError').classList.add('hidden');
            try { onLogin(await call('POST', '/auth/google', { credential: resp.credential })); }
            catch (e) { showError(e.message); }
        }
    });
    const slot = document.getElementById('googleSlot');
    google.accounts.id.renderButton(slot, { theme: 'outline', size: 'large', text: 'continue_with', shape: 'pill', locale: 'he', width: Math.min(360, slot.clientWidth || 320) });
    slot.classList.remove('hidden');
    document.getElementById('googleOr').classList.remove('hidden');
}
