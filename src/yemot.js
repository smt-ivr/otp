// Yemot HaMashiach API - RunTzintuk with random caller ID
const API = 'https://www.call2all.co.il/ym/api/';

export async function runTzintukRand(token, phone, timeout = 9) {
  const params = new URLSearchParams({
    token,
    phones: phone,
    callerId: 'RAND',
    TzintukTimeOut: String(Math.min(16, Math.max(1, Number(timeout) || 9))),
  });
  let res, data;
  try {
    res = await fetch(API + 'RunTzintuk', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });
    data = await res.json();
  } catch (e) {
    return { ok: false, error: 'Yemot API unreachable: ' + (e.message || e) };
  }
  if (data.responseStatus !== 'OK') {
    return { ok: false, error: data.message || data.responseStatus || 'Yemot error', raw: data };
  }
  const code = String(data.verifyCode || '');
  if (!/^\d{4}$/.test(code)) {
    return { ok: false, error: 'No verifyCode returned from Yemot', raw: data };
  }
  return { ok: true, verifyCode: code, raw: data };
}

// Validate a token cheaply (GetSession returns system info)
export async function checkToken(token) {
  try {
    const res = await fetch(API + 'GetSession?token=' + encodeURIComponent(token));
    const data = await res.json();
    if (data.responseStatus === 'OK') return { ok: true, units: data.units, name: data.name || data.username };
    return { ok: false, error: data.message || data.responseStatus };
  } catch (e) {
    return { ok: false, error: String(e.message || e) };
  }
}
