// Server-rendered HTML shells. Client scripts avoid backticks / ${} on purpose.
const CSS = `
:root{--bg:#f5f6f8;--card:#fff;--text:#1d2330;--muted:#6b7280;--line:#e5e7eb;--brand:#2457d6;--brand2:#1b44a8;
--ok:#15803d;--okbg:#dcfce7;--bad:#b91c1c;--badbg:#fee2e2;--warn:#a16207;--warnbg:#fef9c3;--chip:#eef2ff}
@media (prefers-color-scheme:dark){:root{--bg:#0f1218;--card:#171b23;--text:#e6e8ec;--muted:#9aa3b2;--line:#2a303b;
--brand:#5b8cff;--brand2:#7aa2ff;--ok:#4ade80;--okbg:#12301d;--bad:#f87171;--badbg:#3a1616;--warn:#facc15;--warnbg:#332b0b;--chip:#1e2640}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 system-ui,-apple-system,"Segoe UI",Arial,sans-serif}
a{color:var(--brand)}header{background:var(--card);border-bottom:1px solid var(--line);padding:12px 20px;display:flex;align-items:center;gap:16px;flex-wrap:wrap}
header h1{font-size:18px;margin:0}header .sp{flex:1}nav{display:flex;gap:4px;flex-wrap:wrap}
nav button{background:none;border:0;padding:8px 12px;border-radius:8px;color:var(--muted);cursor:pointer;font:inherit}
nav button.on{background:var(--chip);color:var(--brand);font-weight:600}
main{max-width:1150px;margin:0 auto;padding:20px 16px}.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:18px;margin-bottom:16px}
.card h2{margin:0 0 12px;font-size:16px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}
.stat{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px}.stat b{display:block;font-size:26px}.stat span{color:var(--muted);font-size:13px}
label{display:block;font-size:13px;color:var(--muted);margin:10px 0 4px}
input,select,textarea{width:100%;padding:9px 11px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--text);font:inherit}
textarea{min-height:70px}.row{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:0 14px}
.btn{display:inline-flex;align-items:center;gap:6px;background:var(--brand);color:#fff;border:0;border-radius:8px;padding:9px 16px;cursor:pointer;font:inherit;font-weight:600}
.btn:hover{background:var(--brand2)}.btn.sec{background:var(--chip);color:var(--brand)}.btn.danger{background:var(--bad)}.btn.sm{padding:5px 10px;font-size:13px}
.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
.tbl{width:100%;overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:14px}th,td{text-align:right;padding:9px 8px;border-bottom:1px solid var(--line);white-space:nowrap}
th{color:var(--muted);font-weight:600;font-size:13px}
.pill{display:inline-block;padding:2px 9px;border-radius:99px;font-size:12px;font-weight:600}
.p-verified,.p-on{background:var(--okbg);color:var(--ok)}.p-failed,.p-error,.p-off,.p-blocked{background:var(--badbg);color:var(--bad)}
.p-pending{background:var(--warnbg);color:var(--warn)}.p-expired{background:var(--chip);color:var(--muted)}
.muted{color:var(--muted)}code,.mono{font-family:ui-monospace,Consolas,monospace;direction:ltr;unicode-bidi:embed}
pre{background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:12px;overflow-x:auto;direction:ltr;text-align:left;font-size:13px}
.keybox{background:var(--okbg);color:var(--ok);padding:12px;border-radius:8px;word-break:break-all;margin-top:10px}
.toast{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#111827;color:#fff;padding:10px 18px;border-radius:8px;opacity:0;transition:.2s;pointer-events:none;z-index:99}
.toast.show{opacity:1}.modal{position:fixed;inset:0;background:rgba(0,0,0,.45);display:none;align-items:flex-start;justify-content:center;padding:30px 12px;overflow:auto;z-index:50}
.modal.show{display:flex}.modal .card{width:100%;max-width:720px}.hide{display:none!important}
.chart{display:flex;align-items:flex-end;gap:6px;height:140px;padding-top:10px}.chart div{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px;font-size:11px;color:var(--muted)}
.bar{width:100%;background:var(--chip);border-radius:4px 4px 0 0;position:relative;min-height:2px}.bar i{position:absolute;bottom:0;left:0;right:0;background:var(--brand);border-radius:4px 4px 0 0}
.login{max-width:400px;margin:8vh auto}.tabs{display:flex;gap:6px;margin-bottom:10px}.tabs button{flex:1}
@media (max-width:600px){header{padding:10px 16px}main{padding:16px}}
`;

const COMMON_JS = `
var BASE='/otp';
function $(s,r){return (r||document).querySelector(s)}
function $$(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function toast(m){var t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(t._h);t._h=setTimeout(function(){t.classList.remove('show')},2600)}
function api(path,method,body){return fetch(BASE+path,{method:method||'GET',headers:body?{'content-type':'application/json'}:{},body:body?JSON.stringify(body):undefined,credentials:'same-origin'})
 .then(function(r){return r.json().catch(function(){return {ok:false,error:'HTTP '+r.status}}).then(function(j){if(r.status===401){location.href=BASE+'/';throw new Error('unauth')}return j})})}
function form(el){var o={};$$('[name]',el).forEach(function(i){if(i.type==='checkbox')o[i.name]=i.checked;else o[i.name]=i.value});return o}
function fill(el,o){$$('[name]',el).forEach(function(i){if(!(i.name in o))return;if(i.type==='checkbox')i.checked=!!o[i.name];else i.value=o[i.name]==null?'':o[i.name]})}
var ST={pending:'ממתין',verified:'אומת',expired:'פג תוקף',failed:'נכשל',blocked:'נחסם',error:'שגיאה'};
function pill(s){return '<span class="pill p-'+s+'">'+(ST[s]||s)+'</span>'}
function dt(s){if(!s)return '';var d=new Date(s.replace(' ','T')+'Z');return d.toLocaleString('he-IL',{dateStyle:'short',timeStyle:'short'})}
function chart(el,daily){var max=1;daily.forEach(function(d){if(d.total>max)max=d.total});
 el.innerHTML=daily.length?daily.map(function(d){return '<div title="'+d.total+' / '+d.verified+'"><span>'+d.total+'</span><div class="bar" style="height:'+(d.total/max*100)+'%"><i style="height:'+(d.total?d.verified/d.total*100:0)+'%"></i></div><span>'+d.day.slice(5)+'</span></div>'}).join(''):'<p class="muted">אין נתונים עדיין</p>'}
function showTab(name){$$('nav button').forEach(function(b){b.classList.toggle('on',b.dataset.tab===name)});$$('section[data-tab]').forEach(function(s){s.classList.toggle('hide',s.dataset.tab!==name)});if(window.onTab)onTab(name)}
function logout(){api('/auth/logout','POST',{}).then(function(){location.href=BASE+'/'})}
function reqRows(list,showCustomer){return list.length?list.map(function(r){return '<tr><td>'+dt(r.created_at)+'</td>'+(showCustomer?'<td>'+esc(r.customer_name)+'</td>':'')+'<td class="mono">'+esc(r.phone)+'</td><td>'+pill(r.status)+'</td><td>'+r.attempts+'</td><td>'+esc(r.source)+'</td><td class="muted">'+esc(r.error||'')+'</td></tr>'}).join(''):'<tr><td colspan="7" class="muted">אין רשומות</td></tr>'}
`;

function shell(title, body, script) {
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<meta name="robots" content="noindex"><style>${CSS}</style></head><body>${body}
<div id="toast" class="toast"></div><script>${COMMON_JS}${script}</script></body></html>`;
}

const SETTINGS_FIELDS = `
<div class="row">
 <div><label>תוקף קוד (שניות)</label><input name="code_ttl_sec" type="number" min="30" max="3600"></div>
 <div><label>מקסימום ניסיונות שגויים</label><input name="max_attempts" type="number" min="1" max="20"></div>
 <div><label>משך צינתוק (שניות, עד 16)</label><input name="tzintuk_timeout" type="number" min="1" max="16"></div>
 <div><label>המתנה בין שיחות לאותו מספר (שניות)</label><input name="phone_cooldown_sec" type="number" min="0" max="3600"></div>
</div>
<label>דומיינים מורשים לקריאה מדפדפן (CORS) – מופרדים בפסיק, ריק = רק מצד שרת</label>
<input name="allowed_origins" class="mono" placeholder="https://example.com">
<label>Webhook לאחר אימות מוצלח (אופציונלי)</label>
<input name="webhook_url" class="mono" placeholder="https://example.com/otp-verified">`;

export function loginPage() {
  return shell('כניסה – שירות אימות טלפוני', `
<div class="login"><div class="card">
 <h2 style="font-size:20px">שירות אימות טלפוני</h2>
 <p class="muted" style="margin-top:0">אימות מספר טלפון באמצעות שיחה ממספר רנדומלי</p>
 <div class="tabs"><button class="btn" id="tC">כניסת לקוח</button><button class="btn sec" id="tA">כניסת מנהל</button></div>
 <form id="fC"><label>מייל</label><input name="email" type="email" required autocomplete="username">
  <label>סיסמה</label><input name="password" type="password" required autocomplete="current-password">
  <div class="actions"><button class="btn">כניסה</button></div></form>
 <form id="fA" class="hide"><label>סיסמת מנהל</label><input name="password" type="password" required autocomplete="current-password">
  <div class="actions"><button class="btn">כניסה</button></div></form>
 <p id="msg" style="color:var(--bad)"></p>
</div><p class="muted" style="text-align:center"><a href="/otp/docs">תיעוד API</a></p></div>`, `
function sw(a){$('#fA').classList.toggle('hide',!a);$('#fC').classList.toggle('hide',a);$('#tA').classList.toggle('sec',!a);$('#tC').classList.toggle('sec',a);$('#msg').textContent=''}
$('#tA').onclick=function(){sw(true)};$('#tC').onclick=function(){sw(false)};
function go(f,path,dest){f.onsubmit=function(e){e.preventDefault();fetch(BASE+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(form(f))})
 .then(function(r){return r.json()}).then(function(j){if(j.ok)location.href=BASE+dest;else $('#msg').textContent=j.error})}}
go($('#fC'),'/auth/login','/portal');go($('#fA'),'/auth/admin/login','/admin');`);
}

export function adminPage() {
  return shell('ניהול – שירות אימות טלפוני', `
<header><h1>ניהול שירות אימות</h1><nav>
 <button data-tab="dash" class="on">לוח בקרה</button><button data-tab="customers">לקוחות</button><button data-tab="log">יומן שיחות</button>
</nav><span class="sp"></span><a href="/otp/docs" target="_blank">תיעוד API</a><button class="btn sec sm" onclick="logout()">יציאה</button></header>
<main>
<section data-tab="dash">
 <div class="grid" id="stats"></div>
 <div class="card" style="margin-top:16px"><h2>14 ימים אחרונים <span class="muted" style="font-weight:400;font-size:13px">(כחול = אומתו)</span></h2><div class="chart" id="chart"></div></div>
</section>
<section data-tab="customers" class="hide">
 <div class="card"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><h2 style="margin:0;flex:1">לקוחות</h2>
  <input id="cq" placeholder="חיפוש..." style="max-width:220px"><button class="btn" onclick="openNew()">+ לקוח חדש</button></div>
  <div class="tbl" style="margin-top:12px"><table><thead><tr><th>#</th><th>שם</th><th>מייל</th><th>סטטוס</th><th>טוקן ימות</th><th>שימוש החודש</th><th>מכסה חודשית</th><th>כניסה אחרונה</th><th></th></tr></thead><tbody id="ctb"></tbody></table></div></div>
</section>
<section data-tab="log" class="hide">
 <div class="card"><div class="row"><div><label>לקוח</label><select id="lc"><option value="">כולם</option></select></div>
  <div><label>סטטוס</label><select id="ls"><option value="">הכל</option><option value="verified">אומת</option><option value="pending">ממתין</option><option value="failed">נכשל</option><option value="expired">פג תוקף</option><option value="error">שגיאה</option></select></div>
  <div><label>טלפון</label><input id="lp"></div></div>
  <div class="tbl" style="margin-top:12px"><table><thead><tr><th>זמן</th><th>לקוח</th><th>טלפון</th><th>סטטוס</th><th>ניסיונות</th><th>מקור</th><th>שגיאה</th></tr></thead><tbody id="ltb"></tbody></table></div></div>
</section>
</main>

<div class="modal" id="mNew"><div class="card"><h2>לקוח חדש</h2><form id="fNew">
 <div class="row"><div><label>שם</label><input name="name" required></div><div><label>מייל</label><input name="email" type="email" required></div></div>
 <div class="row"><div><label>סיסמה ראשונית (8+ תווים)</label><input name="password" required minlength="8"></div>
  <div><label>טוקן ימות המשיח</label><input name="yemot_token" class="mono" placeholder="מספר_מערכת:סיסמה או טוקן"></div></div>
 <div class="row"><div><label>מכסה יומית</label><input name="daily_limit" type="number" value="500"></div><div><label>מכסה חודשית</label><input name="monthly_limit" type="number" value="10000"></div></div>
 <label>הערות</label><textarea name="notes"></textarea>
 <div class="actions"><button class="btn">יצירה</button><button type="button" class="btn sec" onclick="closeM()">ביטול</button></div></form>
 <div id="newKey"></div></div></div>

<div class="modal" id="mEdit"><div class="card"><h2 id="eTitle">עריכת לקוח</h2>
 <div class="grid" id="eStats" style="margin-bottom:12px"></div>
 <form id="fEdit">
 <div class="row"><div><label>שם</label><input name="name"></div><div><label>מייל</label><input name="email" type="email"></div></div>
 <label><input type="checkbox" name="is_active" style="width:auto"> חשבון פעיל</label>
 <label>טוקן ימות המשיח (השאר ריק כדי לא לשנות)</label><input name="yemot_token" class="mono" autocomplete="off">
 <div class="row"><div><label>מכסה יומית</label><input name="daily_limit" type="number"></div><div><label>מכסה חודשית</label><input name="monthly_limit" type="number"></div></div>
 ${SETTINGS_FIELDS}
 <label>הערות</label><textarea name="notes"></textarea>
 <div class="actions"><button class="btn">שמירה</button><button type="button" class="btn sec" onclick="closeM()">סגירה</button></div></form>
 <hr style="border:0;border-top:1px solid var(--line);margin:18px 0">
 <h2>פעולות</h2>
 <div class="actions"><button class="btn sec" onclick="checkTok()">בדיקת טוקן</button><button class="btn sec" onclick="regenKey()">מפתח API חדש</button>
  <button class="btn sec" onclick="resetPw()">איפוס סיסמה</button><button class="btn danger" onclick="delCust()">מחיקת לקוח</button></div>
 <div id="eKey"></div>
 <h2 style="margin-top:18px">שיחת בדיקה</h2>
 <div class="row"><div><label>טלפון</label><input id="tPhone" class="mono"></div><div><label>4 ספרות אחרונות של המספר המתקשר</label><input id="tCode" class="mono" maxlength="4"></div></div>
 <div class="actions"><button class="btn sec" onclick="tSend()">שליחת שיחה</button><button class="btn sec" onclick="tVerify()">אימות</button></div>
 <p id="tOut" class="muted"></p>
</div></div>`, `
var CUST=[],CUR=null,TREQ=null;
function closeM(){$$('.modal').forEach(function(m){m.classList.remove('show')})}
$$('nav button').forEach(function(b){b.onclick=function(){showTab(b.dataset.tab)}});
$$('.modal').forEach(function(m){m.onclick=function(e){if(e.target===m)closeM()}});
window.onTab=function(t){if(t==='dash')loadDash();if(t==='customers')loadCust();if(t==='log')loadLog()};
function loadDash(){api('/admin/api/stats').then(function(s){
 $('#stats').innerHTML=[['היום',s.today],['אומתו היום',s.today_verified],['החודש',s.month],['אומתו החודש',s.month_verified],['שגיאות החודש',s.month_errors],['לקוחות פעילים',s.active_customers+' / '+s.customers]]
 .map(function(x){return '<div class="stat"><b>'+x[1]+'</b><span>'+x[0]+'</span></div>'}).join('');chart($('#chart'),s.daily)})}
function loadCust(){api('/admin/api/customers').then(function(j){CUST=j.customers||[];renderCust();
 $('#lc').innerHTML='<option value="">כולם</option>'+CUST.map(function(c){return '<option value="'+c.id+'">'+esc(c.name)+'</option>'}).join('')})}
function renderCust(){var q=$('#cq').value.trim().toLowerCase();
 $('#ctb').innerHTML=CUST.filter(function(c){return !q||(c.name+' '+c.email).toLowerCase().indexOf(q)>=0}).map(function(c){
 return '<tr><td>'+c.id+'</td><td>'+esc(c.name)+'</td><td>'+esc(c.email)+'</td><td>'+(c.is_active?'<span class="pill p-on">פעיל</span>':'<span class="pill p-off">מושבת</span>')+'</td><td>'+(c.has_token?'✓':'<span style="color:var(--bad)">חסר</span>')+'</td><td>'+c.month_usage+'</td><td>'+c.monthly_limit+'</td><td>'+dt(c.last_login_at)+'</td><td><button class="btn sec sm" onclick="openEdit('+c.id+')">ניהול</button></td></tr>'}).join('')||'<tr><td colspan="9" class="muted">אין לקוחות עדיין</td></tr>'}
$('#cq').oninput=renderCust;
function openNew(){$('#fNew').reset();$('#newKey').innerHTML='';$('#fNew').classList.remove('hide');$('#mNew').classList.add('show')}
$('#fNew').onsubmit=function(e){e.preventDefault();api('/admin/api/customers','POST',form($('#fNew'))).then(function(j){if(!j.ok)return toast(j.error);
 $('#fNew').classList.add('hide');$('#newKey').innerHTML='<p>הלקוח נוצר. מפתח ה-API (יוצג פעם אחת בלבד):</p><div class="keybox mono">'+esc(j.api_key)+'</div><div class="actions"><button class="btn" onclick="closeM()">סגירה</button></div>';loadCust()})};
function openEdit(id){CUR=id;TREQ=null;$('#eKey').innerHTML='';$('#tOut').textContent='';api('/admin/api/customers/'+id).then(function(j){if(!j.ok)return toast(j.error);
 var c=j.customer;$('#eTitle').textContent=c.name+' ('+c.email+')';$('#fEdit').reset();fill($('#fEdit'),c);$('[name=yemot_token]',$('#fEdit')).value='';
 $('[name=yemot_token]',$('#fEdit')).placeholder=c.has_token?'מוגדר טוקן – הזן חדש להחלפה':'לא הוגדר טוקן';
 $('#eStats').innerHTML=[['היום',j.usage.today+' / '+c.daily_limit],['החודש',j.usage.month+' / '+c.monthly_limit],['אומתו החודש',j.stats.month_verified],['מפתח API',esc(c.api_key_prefix||'-')+'…']]
 .map(function(x){return '<div class="stat"><b style="font-size:18px">'+x[1]+'</b><span>'+x[0]+'</span></div>'}).join('');$('#mEdit').classList.add('show')})}
$('#fEdit').onsubmit=function(e){e.preventDefault();var d=form($('#fEdit'));if(!d.yemot_token)delete d.yemot_token;
 api('/admin/api/customers/'+CUR,'PUT',d).then(function(j){toast(j.ok?'נשמר':j.error);if(j.ok)loadCust()})};
function checkTok(){api('/admin/api/customers/'+CUR+'/check-token','POST',{}).then(function(j){toast(j.ok?'הטוקן תקין'+(j.units!=null?' – יחידות: '+j.units:''):'טוקן לא תקין: '+j.error)})}
function regenKey(){if(!confirm('ליצור מפתח חדש? המפתח הקודם יפסיק לעבוד מיד.'))return;api('/admin/api/customers/'+CUR+'/apikey','POST',{}).then(function(j){
 $('#eKey').innerHTML='<div class="keybox mono">'+esc(j.api_key)+'</div>'})}
function resetPw(){var p=prompt('סיסמה חדשה (8 תווים לפחות):');if(!p)return;api('/admin/api/customers/'+CUR+'/password','POST',{password:p}).then(function(j){toast(j.ok?'הסיסמה עודכנה':j.error)})}
function delCust(){if(!confirm('למחוק את הלקוח וכל היסטוריית השיחות שלו? פעולה זו אינה הפיכה.'))return;api('/admin/api/customers/'+CUR,'DELETE').then(function(j){if(j.ok){closeM();loadCust();toast('נמחק')}})}
function tSend(){$('#tOut').textContent='שולח...';api('/admin/api/customers/'+CUR+'/test-send','POST',{phone:$('#tPhone').value}).then(function(j){
 if(j.ok){TREQ=j.request_id;$('#tOut').textContent='השיחה נשלחה. הזן את 4 הספרות האחרונות של המספר שהתקשר.'}else $('#tOut').textContent=j.error})}
function tVerify(){if(!TREQ)return toast('שלח קודם שיחה');api('/admin/api/customers/'+CUR+'/test-verify','POST',{request_id:TREQ,code:$('#tCode').value}).then(function(j){
 $('#tOut').textContent=j.verified?'✓ אומת בהצלחה':(j.error+(j.attempts_left!=null?' (נותרו '+j.attempts_left+')':''))})}
function loadLog(){var q='?limit=200';if($('#lc').value)q+='&customer_id='+$('#lc').value;if($('#ls').value)q+='&status='+$('#ls').value;if($('#lp').value)q+='&phone='+encodeURIComponent($('#lp').value);
 api('/admin/api/requests'+q).then(function(j){$('#ltb').innerHTML=reqRows(j.requests||[],true)})}
$('#lc').onchange=loadLog;$('#ls').onchange=loadLog;$('#lp').oninput=function(){clearTimeout(this._t);this._t=setTimeout(loadLog,350)};
loadDash();loadCust();`);
}

export function portalPage() {
  return shell('אזור לקוח – שירות אימות טלפוני', `
<header><h1 id="hName">אזור לקוח</h1><nav>
 <button data-tab="dash" class="on">לוח בקרה</button><button data-tab="settings">הגדרות</button><button data-tab="api">API</button><button data-tab="test">בדיקה</button><button data-tab="log">יומן</button><button data-tab="account">חשבון</button>
</nav><span class="sp"></span><button class="btn sec sm" onclick="logout()">יציאה</button></header>
<main>
<div class="card hide" id="noTok" style="border-color:var(--bad)"><b>לא הוגדר טוקן ימות המשיח.</b> הגדר אותו בלשונית "הגדרות" כדי שהשירות יפעל.</div>
<section data-tab="dash"><div class="grid" id="stats"></div>
 <div class="card" style="margin-top:16px"><h2>14 ימים אחרונים <span class="muted" style="font-weight:400;font-size:13px">(כחול = אומתו)</span></h2><div class="chart" id="chart"></div></div></section>
<section data-tab="settings" class="hide"><div class="card"><h2>הגדרות</h2><form id="fSet">
 <label>טוקן ימות המשיח (השאר ריק כדי לא לשנות)</label><input name="yemot_token" class="mono" autocomplete="off">
 <p class="muted" style="font-size:13px;margin:4px 0">כל שיחת אימות עולה 0.1 יחידה ממערכת ימות המשיח שלך.</p>
 ${SETTINGS_FIELDS}
 <div class="actions"><button class="btn">שמירה</button><button type="button" class="btn sec" onclick="checkTok()">בדיקת טוקן</button></div></form></div></section>
<section data-tab="api" class="hide"><div class="card"><h2>מפתח API</h2>
 <p>מפתח נוכחי: <code id="kp"></code>…</p><p class="muted">המפתח המלא מוצג פעם אחת בלבד בעת יצירה. אם איבדת אותו – צור מפתח חדש.</p>
 <div class="actions"><button class="btn" onclick="regenKey()">יצירת מפתח חדש</button><a class="btn sec" href="/otp/docs" target="_blank">תיעוד API</a></div><div id="kbox"></div></div>
 <div class="card"><h2>שימוש מהיר</h2><pre id="quick"></pre></div></section>
<section data-tab="test" class="hide"><div class="card"><h2>שיחת בדיקה</h2>
 <div class="row"><div><label>טלפון</label><input id="tPhone" class="mono"></div><div><label>4 ספרות אחרונות של המספר המתקשר</label><input id="tCode" class="mono" maxlength="4"></div></div>
 <div class="actions"><button class="btn" onclick="tSend()">שליחת שיחה</button><button class="btn sec" onclick="tVerify()">אימות</button></div><p id="tOut" class="muted"></p></div></section>
<section data-tab="log" class="hide"><div class="card"><div class="row"><div><label>סטטוס</label><select id="ls"><option value="">הכל</option><option value="verified">אומת</option><option value="pending">ממתין</option><option value="failed">נכשל</option><option value="expired">פג תוקף</option><option value="error">שגיאה</option></select></div><div><label>טלפון</label><input id="lp"></div></div>
 <div class="tbl" style="margin-top:12px"><table><thead><tr><th>זמן</th><th>טלפון</th><th>סטטוס</th><th>ניסיונות</th><th>מקור</th><th>שגיאה</th></tr></thead><tbody id="ltb"></tbody></table></div></div></section>
<section data-tab="account" class="hide"><div class="card"><h2>פרטי חשבון</h2><div id="acc"></div></div>
 <div class="card"><h2>שינוי סיסמה</h2><form id="fPw"><div class="row"><div><label>סיסמה נוכחית</label><input name="current" type="password" required></div><div><label>סיסמה חדשה</label><input name="password" type="password" minlength="8" required></div></div>
 <div class="actions"><button class="btn">עדכון</button></div></form></div></section>
</main>`, `
var ME=null,TREQ=null;
$$('nav button').forEach(function(b){b.onclick=function(){showTab(b.dataset.tab)}});
window.onTab=function(t){if(t==='dash')loadDash();if(t==='log')loadLog();if(t==='settings'||t==='api'||t==='account')loadMe()};
function loadMe(){return api('/portal/api/me').then(function(j){ME=j.customer;$('#hName').textContent=ME.name;$('#noTok').classList.toggle('hide',!!ME.has_token);
 $('#fSet').reset();fill($('#fSet'),ME);var t=$('[name=yemot_token]',$('#fSet'));t.value='';t.placeholder=ME.has_token?'מוגדר טוקן – הזן חדש להחלפה':'לא הוגדר טוקן';
 $('#kp').textContent=ME.api_key_prefix||'-';
 $('#acc').innerHTML='<p>שם: <b>'+esc(ME.name)+'</b><br>מייל: '+esc(ME.email)+'<br>מכסה יומית: '+j.usage.today+' / '+ME.daily_limit+'<br>מכסה חודשית: '+j.usage.month+' / '+ME.monthly_limit+'</p>';
 $('#quick').textContent='curl -X POST '+location.origin+'/otp/api/v1/send \\\\\\n  -H "Authorization: Bearer YOUR_API_KEY" \\\\\\n  -H "Content-Type: application/json" \\\\\\n  -d \\'{"phone":"0501234567"}\\'\\n\\ncurl -X POST '+location.origin+'/otp/api/v1/verify \\\\\\n  -H "Authorization: Bearer YOUR_API_KEY" \\\\\\n  -H "Content-Type: application/json" \\\\\\n  -d \\'{"request_id":"...","code":"1234"}\\''})}
function loadDash(){api('/portal/api/stats').then(function(s){
 $('#stats').innerHTML=[['שיחות היום',s.today],['אומתו היום',s.today_verified],['שיחות החודש',s.month],['אומתו החודש',s.month_verified],['שגיאות החודש',s.month_errors]]
 .map(function(x){return '<div class="stat"><b>'+x[1]+'</b><span>'+x[0]+'</span></div>'}).join('');chart($('#chart'),s.daily)})}
$('#fSet').onsubmit=function(e){e.preventDefault();var d=form($('#fSet'));if(!d.yemot_token)delete d.yemot_token;api('/portal/api/settings','PUT',d).then(function(j){toast(j.ok?'נשמר':j.error);if(j.ok)loadMe()})};
function checkTok(){api('/portal/api/check-token','POST',{}).then(function(j){toast(j.ok?'הטוקן תקין'+(j.units!=null?' – יחידות: '+j.units:''):'טוקן לא תקין: '+j.error)})}
function regenKey(){if(!confirm('ליצור מפתח חדש? המפתח הקודם יפסיק לעבוד מיד.'))return;api('/portal/api/apikey','POST',{}).then(function(j){
 $('#kbox').innerHTML='<p>המפתח החדש (שמור אותו עכשיו, לא יוצג שוב):</p><div class="keybox mono">'+esc(j.api_key)+'</div>';loadMe()})}
function tSend(){$('#tOut').textContent='שולח...';api('/portal/api/test-send','POST',{phone:$('#tPhone').value}).then(function(j){
 if(j.ok){TREQ=j.request_id;$('#tOut').textContent='השיחה נשלחה. הזן את 4 הספרות האחרונות של המספר שהתקשר.'}else $('#tOut').textContent=j.error})}
function tVerify(){if(!TREQ)return toast('שלח קודם שיחה');api('/portal/api/test-verify','POST',{request_id:TREQ,code:$('#tCode').value}).then(function(j){
 $('#tOut').textContent=j.verified?'✓ אומת בהצלחה':(j.error+(j.attempts_left!=null?' (נותרו '+j.attempts_left+')':''))})}
function loadLog(){var q='?limit=200';if($('#ls').value)q+='&status='+$('#ls').value;if($('#lp').value)q+='&phone='+encodeURIComponent($('#lp').value);
 api('/portal/api/requests'+q).then(function(j){$('#ltb').innerHTML=reqRows(j.requests||[],false)})}
$('#ls').onchange=loadLog;$('#lp').oninput=function(){clearTimeout(this._t);this._t=setTimeout(loadLog,350)};
$('#fPw').onsubmit=function(e){e.preventDefault();api('/portal/api/password','POST',form($('#fPw'))).then(function(j){toast(j.ok?'הסיסמה עודכנה':j.error);if(j.ok)$('#fPw').reset()})};
loadMe();loadDash();`);
}

export function docsPage(base) {
  const ex = (s) => s.replace(/</g, '&lt;');
  return shell('תיעוד API – שירות אימות טלפוני', `
<header><h1>תיעוד API</h1><span class="sp"></span><a href="/otp/">כניסה</a></header>
<main>
<div class="card"><h2>איך זה עובד</h2>
<ol><li>השרת שלך שולח בקשת <code>send</code> עם מספר הטלפון של המשתמש.</li>
<li>המשתמש מקבל צינתוק ממספר רנדומלי (אין צורך לענות).</li>
<li>המשתמש מקליד באתר שלך את <b>4 הספרות האחרונות</b> של המספר שהתקשר אליו.</li>
<li>השרת שלך שולח בקשת <code>verify</code> עם הקוד – ומקבל אם האימות הצליח.</li></ol>
<p>כתובת בסיס: <code>${base}/api/v1</code><br>אימות: כותרת <code>Authorization: Bearer YOUR_API_KEY</code> (או <code>X-API-Key</code>).</p>
<p class="muted">מומלץ לקרוא ל-API רק מצד השרת, כדי לא לחשוף את המפתח. קריאה מהדפדפן אפשרית רק מדומיינים שהוגדרו באזור הלקוח.</p></div>

<div class="card"><h2>POST /send – שליחת שיחת אימות</h2>
<pre>${ex(`curl -X POST ${base}/api/v1/send \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"phone":"0501234567"}'`)}</pre>
<p>תגובה:</p><pre>{"ok":true,"request_id":"2f1c…","phone":"0501234567","expires_in":300,"code_length":4}</pre></div>

<div class="card"><h2>POST /verify – בדיקת הקוד</h2>
<pre>${ex(`curl -X POST ${base}/api/v1/verify \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"request_id":"2f1c…","code":"1234"}'`)}</pre>
<p>אפשר גם לשלוח <code>phone</code> במקום <code>request_id</code> – ייבדק הבקשה הפתוחה האחרונה לאותו מספר.</p>
<p>הצלחה:</p><pre>{"ok":true,"verified":true,"request_id":"2f1c…","phone":"0501234567"}</pre>
<p>כישלון (HTTP 400):</p><pre>{"ok":false,"verified":false,"code":"wrong_code","error":"Wrong code","attempts_left":4}</pre></div>

<div class="card"><h2>GET /status/{request_id} · GET /usage</h2>
<pre>${ex(`curl ${base}/api/v1/status/2f1c… -H "Authorization: Bearer YOUR_API_KEY"
curl ${base}/api/v1/usage -H "Authorization: Bearer YOUR_API_KEY"`)}</pre></div>

<div class="card"><h2>דוגמה ב-Node.js</h2>
<pre>${ex(`const API = '${base}/api/v1';
const headers = { 'Authorization': 'Bearer ' + process.env.OTP_KEY, 'Content-Type': 'application/json' };

const { request_id } = await (await fetch(API + '/send', {
  method: 'POST', headers, body: JSON.stringify({ phone: '0501234567' })
})).json();

// later, after the user types the last 4 digits:
const r = await (await fetch(API + '/verify', {
  method: 'POST', headers, body: JSON.stringify({ request_id, code: '1234' })
})).json();
if (r.verified) { /* phone confirmed */ }`)}</pre></div>

<div class="card"><h2>דוגמה ב-PHP</h2>
<pre>${ex(`$ch = curl_init('${base}/api/v1/send');
curl_setopt_array($ch, [
  CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true,
  CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $apiKey, 'Content-Type: application/json'],
  CURLOPT_POSTFIELDS => json_encode(['phone' => '0501234567']),
]);
$res = json_decode(curl_exec($ch), true);
$requestId = $res['request_id'];`)}</pre></div>

<div class="card"><h2>קודי שגיאה</h2><div class="tbl"><table><thead><tr><th>code</th><th>HTTP</th><th>משמעות</th></tr></thead><tbody>
<tr><td><code>no_api_key</code> / <code>bad_api_key</code></td><td>401</td><td>מפתח חסר או שגוי</td></tr>
<tr><td><code>disabled</code></td><td>403</td><td>החשבון מושבת</td></tr>
<tr><td><code>invalid_phone</code></td><td>400</td><td>מספר טלפון לא תקין</td></tr>
<tr><td><code>no_token</code></td><td>400</td><td>לא הוגדר טוקן ימות המשיח</td></tr>
<tr><td><code>cooldown</code></td><td>429</td><td>יש להמתין לפני שיחה נוספת לאותו מספר (<code>retry_after</code>)</td></tr>
<tr><td><code>phone_limit</code></td><td>429</td><td>יותר מ-5 שיחות לאותו מספר בשעה</td></tr>
<tr><td><code>daily_limit</code> / <code>monthly_limit</code></td><td>429</td><td>הגעת למכסה</td></tr>
<tr><td><code>yemot_error</code></td><td>502</td><td>שגיאה מימות המשיח (טוקן, יחידות וכו')</td></tr>
<tr><td><code>wrong_code</code></td><td>400</td><td>קוד שגוי</td></tr>
<tr><td><code>too_many_attempts</code></td><td>400</td><td>יותר מדי ניסיונות שגויים – יש לשלוח שיחה חדשה</td></tr>
<tr><td><code>expired</code></td><td>400</td><td>פג תוקף הקוד</td></tr>
</tbody></table></div></div>

<div class="card"><h2>Webhook</h2><p>אם הוגדרה כתובת Webhook, לאחר אימות מוצלח תישלח בקשת POST:</p>
<pre>{"event":"verified","request_id":"2f1c…","phone":"0501234567","verified_at":"2026-12-03 10:00:00"}</pre></div>
</main>`, '');
}
