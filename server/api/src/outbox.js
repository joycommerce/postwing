/* 바깥 발송(문자·알림톡) 연결 자리
   · 운영 연결 필요: NOTIFY_URL(server/notify 주소) + NOTIFY_TOKEN 이 있으면 그 서버의 POST /send 로 보냄(대행사 키는 notify 서버에만)
   · 없으면 보내지 않고 outbox 표에 state='MOCK' 으로만 남김(받는 번호는 HMAC·끝 4자리, 글은 암호화) — 실제 발송 없음
   업무 엔진의 알림(주문 단계 알림 등)도 send() 하나로 나감(pwengine 이 PW.notifyTransport 를 이것으로 바꿈) */
'use strict';
const digits = v => String(v || '').replace(/\D/g, '');

function makeOutbox(cfg, pool, sec, log) {
  log = log || (() => {});
  const url = cfg.notifyUrl || '', token = cfg.notifyToken || '';
  const ready = () => !!(url && token);
  let fetcher = (u, o) => fetch(u, o);   // 시험에서 바꿔 끼울 수 있게

  async function record(kind, to, body, state, result) {
    try {
      await pool.execute('INSERT INTO outbox (at, kind, to_hmac, to_tail, body_enc, state, result) VALUES (NOW(),?,?,?,?,?,?)',
        [String(kind).slice(0, 20), sec.hmac(digits(to)), digits(to).slice(-4), sec.enc(body || '', 'outbox.body'), state, String(result || '').slice(0, 255)]);
    } catch (e) { log('outbox 기록 실패: ' + e.message); }
  }
  /* p: server/notify 의 /send 꼴 {to, code, channel, kakaoCode, text, sms, buttons, fallbackSms, ref} → {ok, channel, kind, msgId} | {ok:false, why} */
  async function send(p) {
    if (!ready()) return { ok: false, why: '발송 서버가 연결되지 않았습니다(운영 연결 필요)' };
    const body = Object.assign({}, p); delete body.from; delete body.provider;   // 발신번호·대행사는 notify 서버 환경변수가 정함
    let r;
    try {
      const res = await fetcher(url + '/send', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Notify-Token': token }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
      r = await res.json().catch(() => ({ ok: false, why: '발송 서버 답을 읽지 못했습니다 (' + res.status + ')' }));
    } catch (e) { r = { ok: false, why: '발송 서버에 닿지 못했습니다' }; }
    await record(p.code || 'NOTICE', p.to, p.sms || p.text, r.ok ? 'SENT' : 'FAIL', r.ok ? (r.channel || '') : r.why);
    return r;
  }
  /* 서버가 직접 보내는 짧은 글(아이디 찾기·비밀번호 다시 설정 주소·본인 확인 번호). → {ok, sent, mock} */
  async function text(kind, to, msg) {
    if (!ready()) { await record(kind, to, msg, 'MOCK', '운영 연결 전 — 보내지 않음'); return { ok: true, sent: false, mock: true }; }
    const r = await send({ to: digits(to), code: kind, channel: '문자', text: msg, sms: msg, fallbackSms: true, ref: kind });
    return { ok: true, sent: !!r.ok, mock: false, why: r.ok ? '' : r.why };
  }
  /* 시험·관리용: 가장 최근 기록 글(복호화) */
  async function last(kind, to) {
    const [rows] = await pool.execute('SELECT id, kind, to_tail, body_enc, state, result FROM outbox WHERE kind = ? AND to_hmac = ? ORDER BY id DESC LIMIT 1', [kind, sec.hmac(digits(to))]);
    const r = rows[0]; if (!r) return null;
    return { id: r.id, kind: r.kind, tail: r.to_tail, body: sec.dec(r.body_enc, 'outbox.body'), state: r.state, result: r.result };
  }
  return { ready, send, text, last, _setFetch: f => { fetcher = f; } };
}

module.exports = { makeOutbox };
