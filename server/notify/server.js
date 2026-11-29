/* 포스트윙 알림 발송 서버 (초안) — 카카오 알림톡·문자를 대행사 API 로 넘긴다.
   추가 패키지 없음(Node 18 이상의 http · crypto · fetch 만 씀).  띄우는 법과 준비물은 README.md

   길
     GET  /health            서버·키 설정 여부(키 값은 돌려주지 않음)
     POST /send              {to, code, text, sms, buttons[{name,url}], kakaoCode, channel('알림톡'|'문자'), fallbackSms, provider, ref}
                             → {ok, channel, kind('알림톡'|'SMS'|'LMS'), msgId, fallback, why}
   환경변수 (키·비밀번호는 파일에 적지 않는다 — 실행할 때 환경변수로만)
     PORT(기본 8790) · NOTIFY_TOKEN(관리자 화면의 '접속 토큰'과 같은 값, 필수) · NOTIFY_PROVIDER(알리고|솔라피) · NOTIFY_SENDER(발신번호)
     ALLOW_ORIGIN(쉼표로 여러 개. 기본 https://postwing.co.kr,https://www.postwing.co.kr) · NOTIFY_DRY=1(대행사를 부르지 않는 연습 모드)
     알리고: ALIGO_API_KEY · ALIGO_USER_ID · ALIGO_SENDER_KEY
     솔라피: SOLAPI_API_KEY · SOLAPI_API_SECRET · SOLAPI_PF_ID */
'use strict';
const http = require('http');
const crypto = require('crypto');

const E = process.env;
const PORT = +E.PORT || 8790;
const DRY = E.NOTIFY_DRY === '1';
const ORIGINS = (E.ALLOW_ORIGIN || 'https://postwing.co.kr,https://www.postwing.co.kr').split(',').map(s => s.trim()).filter(Boolean);
const LMS_FROM = +E.LMS_FROM || 80;
const digits = s => String(s || '').replace(/\D/g, '');
const bytes = s => { let b = 0; for (const ch of String(s || '')) b += ch.codePointAt(0) > 127 ? 2 : 1; return b; };
const smsKind = text => (bytes(text) > LMS_FROM ? 'LMS' : 'SMS');
const form = o => new URLSearchParams(Object.entries(o).filter(([, v]) => v != null && v !== '')).toString();
async function post(url, headers, body) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 10000);
  try {
    const res = await fetch(url, { method: 'POST', headers, body, signal: ctl.signal }), text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch (e) { /* 글로 온 답 */ }
    return { status: res.status, json, text };
  } finally { clearTimeout(timer); }
}

/* ================= 대행사 어댑터 =================
   어댑터마다: need(필요한 환경변수) · talk(m) 알림톡 · sms(m) 문자 → {ok, msgId, why} */
const ADAPTERS = {
  /* 알리고 — 문자 https://apis.aligo.in/send/ · 알림톡 https://kakaoapi.aligo.in/akv10/alimtalk/send/ (알림톡은 토큰을 먼저 받아야 함)
     알리고는 미리 등록한 서버 IP 에서만 받는다. */
  '알리고': {
    need: ['ALIGO_API_KEY', 'ALIGO_USER_ID'], needTalk: ['ALIGO_SENDER_KEY'],
    _token: null, _tokenAt: 0,
    async token() {
      if (this._token && Date.now() - this._tokenAt < 50 * 60000) return this._token;
      const r = await post('https://kakaoapi.aligo.in/akv10/token/create/1/h/', { 'Content-Type': 'application/x-www-form-urlencoded' }, form({ apikey: E.ALIGO_API_KEY, userid: E.ALIGO_USER_ID }));
      if (!r.json || +r.json.code !== 0) throw new Error('알리고 토큰: ' + ((r.json && r.json.message) || r.status));
      this._token = r.json.token; this._tokenAt = Date.now(); return this._token;
    },
    async talk(m) {
      const p = { apikey: E.ALIGO_API_KEY, userid: E.ALIGO_USER_ID, token: await this.token(), senderkey: E.ALIGO_SENDER_KEY, tpl_code: m.kakaoCode,
        sender: m.from, receiver_1: m.to, subject_1: m.code || '포스트윙 알림', message_1: m.text };
      if (m.buttons.length) p.button_1 = JSON.stringify({ button: m.buttons.map(b => ({ name: b.name, linkType: 'WL', linkTypeName: '웹링크', linkMo: b.url, linkPc: b.url })) });
      if (m.fallbackSms) { p.failover = 'Y'; p.fsubject_1 = '포스트윙'; p.fmessage_1 = m.sms || m.text; } // 카카오가 못 보내면 알리고가 문자로 대신 보냄
      const r = await post('https://kakaoapi.aligo.in/akv10/alimtalk/send/', { 'Content-Type': 'application/x-www-form-urlencoded' }, form(p));
      const j = r.json || {};
      return +j.code === 0 ? { ok: true, msgId: String((j.info || {}).mid || '') } : { ok: false, why: '알리고 알림톡: ' + (j.message || r.status) };
    },
    async sms(m) {
      const kind = smsKind(m.text);
      const r = await post('https://apis.aligo.in/send/', { 'Content-Type': 'application/x-www-form-urlencoded' },
        form({ key: E.ALIGO_API_KEY, user_id: E.ALIGO_USER_ID, sender: m.from, receiver: m.to, msg: m.text, msg_type: kind, title: kind === 'LMS' ? '포스트윙' : '' }));
      const j = r.json || {};
      return +j.result_code === 1 ? { ok: true, kind, msgId: String(j.msg_id || '') } : { ok: false, why: '알리고 문자: ' + (j.message || r.status) };
    }
  },
  /* 솔라피 — https://api.solapi.com/messages/v4/send (HMAC-SHA256 서명). 알림톡이 안 가면 솔라피가 문자로 대신 보냄(disableSms:false) */
  '솔라피': {
    need: ['SOLAPI_API_KEY', 'SOLAPI_API_SECRET'], needTalk: ['SOLAPI_PF_ID'],
    auth() {
      const date = new Date().toISOString(), salt = crypto.randomBytes(16).toString('hex');
      const signature = crypto.createHmac('sha256', E.SOLAPI_API_SECRET).update(date + salt).digest('hex');
      return `HMAC-SHA256 apiKey=${E.SOLAPI_API_KEY}, date=${date}, salt=${salt}, signature=${signature}`;
    },
    async send(message) {
      const r = await post('https://api.solapi.com/messages/v4/send', { 'Content-Type': 'application/json', Authorization: this.auth() }, JSON.stringify({ message }));
      const j = r.json || {};
      return r.status === 200 && !j.errorCode ? { ok: true, msgId: String(j.messageId || '') } : { ok: false, why: '솔라피: ' + (j.errorMessage || j.errorCode || r.status) };
    },
    talk(m) {
      const k = { pfId: E.SOLAPI_PF_ID, templateId: m.kakaoCode, disableSms: !m.fallbackSms };
      if (m.buttons.length) k.buttons = m.buttons.map(b => ({ buttonType: 'WL', buttonName: b.name, linkMo: b.url, linkPc: b.url }));
      return this.send({ to: m.to, from: m.from, text: m.text, kakaoOptions: k });
    },
    async sms(m) { const kind = smsKind(m.text), r = await this.send({ to: m.to, from: m.from, text: m.text, type: kind, subject: kind === 'LMS' ? '포스트윙' : undefined }); if (r.ok) r.kind = kind; return r; }
  }
};
const missing = (name, talk) => { const a = ADAPTERS[name]; return a ? a.need.concat(talk ? a.needTalk : []).filter(k => !E[k]) : ['(지원하지 않는 대행사)']; };

/* ================= 보내기 ================= */
async function send(b) {
  const name = E.NOTIFY_PROVIDER || b.provider, a = ADAPTERS[name];
  if (!a) return { ok: false, why: '지원하지 않는 대행사입니다: ' + (name || '없음') + ' (알리고·솔라피만 됩니다)' };
  const m = { to: digits(b.to), from: digits(E.NOTIFY_SENDER || b.from), code: String(b.code || ''), kakaoCode: String(b.kakaoCode || ''), text: String(b.text || ''), sms: String(b.sms || b.text || ''),
    buttons: (Array.isArray(b.buttons) ? b.buttons : []).filter(x => x && x.name && /^https?:\/\//.test(x.url || '')).slice(0, 5).map(x => ({ name: String(x.name).slice(0, 14), url: String(x.url) })),
    fallbackSms: b.fallbackSms !== false };
  if (!/^01\d{8,9}$/.test(m.to)) return { ok: false, why: '받는 번호가 휴대폰 번호가 아닙니다' };
  if (!m.text.trim()) return { ok: false, why: '보낼 글이 없습니다' };
  if (bytes(m.text) > 2000) return { ok: false, why: '글이 너무 깁니다(2,000바이트까지)' };
  if (m.from.length < 8) return { ok: false, why: '발신번호가 없습니다' };
  const talk = b.channel === '알림톡' && !!m.kakaoCode;
  if (DRY) return { ok: true, dry: true, channel: talk ? '알림톡' : '문자', kind: talk ? '알림톡' : smsKind(m.text), msgId: 'dry-' + Date.now() };
  const miss = missing(name, talk); if (miss.length) return { ok: false, why: '서버에 키가 없습니다: ' + miss.join(', ') };
  if (talk) {
    let r; try { r = await a.talk(m); } catch (e) { r = { ok: false, why: String(e.message || e) }; }
    if (r.ok) return { ok: true, channel: '알림톡', kind: '알림톡', msgId: r.msgId };
    if (!m.fallbackSms) return { ok: false, why: r.why };
    // 알림톡 요청 자체가 거절되면 같은 글을 문자로
    let s; try { s = await a.sms(Object.assign({}, m, { text: m.sms })); } catch (e) { s = { ok: false, why: String(e.message || e) }; }
    return s.ok ? { ok: true, channel: '문자', kind: s.kind, msgId: s.msgId, fallback: true, talkWhy: r.why } : { ok: false, why: r.why + ' / 대체 문자도 실패: ' + s.why };
  }
  let s; try { s = await a.sms(Object.assign({}, m, { text: b.channel === '알림톡' ? m.sms : m.text })); } catch (e) { s = { ok: false, why: String(e.message || e) }; }
  return s.ok ? { ok: true, channel: '문자', kind: s.kind, msgId: s.msgId } : { ok: false, why: s.why };
}

/* ================= http ================= */
const hits = new Map(); // 주소별 1분 호출 수(폭주 막기)
function limited(ip) {
  const now = Date.now(), h = hits.get(ip) || { t: now, n: 0 };
  if (now - h.t > 60000) { h.t = now; h.n = 0; }
  h.n++; hits.set(ip, h); if (hits.size > 5000) hits.clear();
  return h.n > (+E.RATE_PER_MIN || 120);
}
function tokenOk(req) {
  const a = Buffer.from(String(req.headers['x-notify-token'] || '')), b = Buffer.from(String(E.NOTIFY_TOKEN || ''));
  return b.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}
const server = http.createServer((req, res) => {
  const origin = req.headers.origin, head = { 'Content-Type': 'application/json; charset=utf-8', Vary: 'Origin' };
  if (origin && ORIGINS.includes(origin)) { head['Access-Control-Allow-Origin'] = origin; head['Access-Control-Allow-Headers'] = 'Content-Type, X-Notify-Token'; head['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'; head['Access-Control-Max-Age'] = '600'; }
  const out = (code, obj) => { res.writeHead(code, head); res.end(JSON.stringify(obj)); };
  const path = (req.url || '').split('?')[0].replace(/\/+$/, '') || '/';
  if (req.method === 'OPTIONS') { res.writeHead(origin && ORIGINS.includes(origin) ? 204 : 403, head); return res.end(); }
  if (origin && !ORIGINS.includes(origin)) return out(403, { ok: false, why: '허용하지 않은 곳에서 온 요청입니다' });
  if (limited(req.socket.remoteAddress || '')) return out(429, { ok: false, why: '요청이 너무 많습니다. 잠시 뒤 다시 해 주십시오' });
  if (!E.NOTIFY_TOKEN) return out(500, { ok: false, why: '서버에 NOTIFY_TOKEN 이 없습니다' });
  if (!tokenOk(req)) return out(401, { ok: false, why: '접속 토큰이 맞지 않습니다' });
  if (req.method === 'GET' && path === '/health') {
    const providers = {}; Object.keys(ADAPTERS).forEach(k => { const miss = missing(k, true); providers[k] = { ready: !miss.length, missing: miss }; });
    return out(200, { ok: true, dry: DRY, provider: E.NOTIFY_PROVIDER || '', sender: !!E.NOTIFY_SENDER, providers });
  }
  if (req.method === 'POST' && path === '/send') {
    let raw = '', over = false;
    req.on('data', c => { raw += c; if (raw.length > 65536) { over = true; req.destroy(); } });
    req.on('end', async () => {
      if (over) return;
      let b; try { b = JSON.parse(raw || '{}'); } catch (e) { return out(400, { ok: false, why: '요청 글을 읽지 못했습니다' }); }
      let r; try { r = await send(b); } catch (e) { r = { ok: false, why: String(e.message || e) }; }
      console.log(new Date().toISOString(), r.ok ? '보냄' : '실패', r.channel || '', b.code || '', digits(b.to).replace(/\d{4}$/, '****'), r.ok ? '' : r.why); // 전화번호 끝자리·본문은 기록하지 않음
      out(200, r);
    });
    return;
  }
  out(404, { ok: false, why: '없는 길입니다' });
});
if (require.main === module) server.listen(PORT, () => console.log(`포스트윙 알림 발송 서버 :${PORT}${DRY ? ' (연습 모드 — 대행사를 부르지 않음)' : ''} · 허용 ${ORIGINS.join(', ')}`));
module.exports = { server, send, bytes, smsKind };
