/* 통장 거래내역 — 은행 조회 API 로 입·출금을 가져와 업무 엔진(PW.importBankTx)에 넣음 (12/6 대표 지시)
   흐름: 서버가 BANK_EVERY_MIN 분마다 오늘·어제 거래를 은행 조회 업체에서 받아 → 같은 거래는 한 번만 → 자동확인이 켜져 있으면 무통장 신청과 맞춤
   업체: 팝빌 계좌조회(EasyFinBank). 계약·키가 없으면 「미연결」로만 보이고 아무것도 하지 않음(관리자는 엑셀 붙여넣기로 같은 일).
   설정(.env 또는 서버 환경변수 — 값은 코드·문서·로그에 적지 않음):
     BANK_PROVIDER=popbill · POPBILL_LINK_ID · POPBILL_SECRET · POPBILL_TEST(1=시험 서버)
     BANK_CORP_NUM(사업자번호 숫자) · BANK_CODE(국민 0004·신한 0088·우리 0020·하나 0081·농협 0011·기업 0003) · BANK_ACCOUNT(계좌번호 숫자) · BANK_EVERY_MIN(기본 5)
   주소: GET /api/admin/bank/status · POST /api/admin/bank/sync (회원관리 권한) */
'use strict';

const BANKS = { '0004': '국민은행', '0088': '신한은행', '0020': '우리은행', '0081': '하나은행', '0011': '농협', '0003': '기업은행', '0023': 'SC제일은행', '0090': '카카오뱅크', '0089': '케이뱅크', '0092': '토스뱅크' };
const ymd = d => d.toISOString().slice(0, 10).replace(/-/g, '');
const kst = () => new Date(Date.now() + 9 * 3600 * 1000);
/* 팝빌 거래 한 줄 → PW.importBankTx 한 줄 */
function fromPopbill(x, acct) {
  const t = String(x.trdt || x.trdate || ''), at = t.length >= 12 ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)} ${t.slice(8, 10)}:${t.slice(10, 12)}` : t.length >= 8 ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)} 00:00` : '';
  const vin = Math.round(+String(x.accIn || 0).replace(/,/g, '')), vout = Math.round(+String(x.accOut || 0).replace(/,/g, ''));
  return { tid: String(x.tid || ''), at, kind: vin > 0 ? 'IN' : 'OUT', amount: vin > 0 ? vin : vout, balance: x.balance == null ? null : Math.round(+String(x.balance).replace(/,/g, '')),
    name: String(x.remark1 || x.remark2 || '').trim(), memo: [x.remark2, x.remark3, x.remark4, x.memo].filter(v => v && v !== x.remark1).join(' ').trim(), account: acct };
}

function makeBank(env, log) {
  env = env || process.env; log = log || (() => {});
  const cfg = { provider: String(env.BANK_PROVIDER || '').toLowerCase(), linkId: env.POPBILL_LINK_ID || '', secret: env.POPBILL_SECRET || '', test: /^(1|true|yes)$/i.test(env.POPBILL_TEST || ''),
    corp: String(env.BANK_CORP_NUM || '').replace(/\D/g, ''), code: String(env.BANK_CODE || ''), acct: String(env.BANK_ACCOUNT || '').replace(/\D/g, ''), every: Math.max(1, +(env.BANK_EVERY_MIN || 5)) };
  const masked = cfg.acct ? '****' + cfg.acct.slice(-4) : '';
  let svc = null, why = '';
  if (!cfg.provider) why = '은행 조회 업체 계약·키가 아직 없습니다 (BANK_PROVIDER)';
  else if (cfg.provider !== 'popbill') why = '지원하지 않는 업체입니다 (' + cfg.provider + ')';
  else if (!cfg.linkId || !cfg.secret || !cfg.corp || !cfg.code || !cfg.acct) why = '팝빌 연동 키·사업자번호·은행·계좌 중 빈 값이 있습니다';
  else {
    try {
      const popbill = require('popbill');   // 운영 서버에서: npm install popbill
      popbill.config({ LinkID: cfg.linkId, SecretKey: cfg.secret, IsTest: cfg.test, IPRestrictOnOff: true, UseStaticIP: false, UseLocalTimeYN: true, defaultErrorHandler: () => {} });
      svc = popbill.EasyFinBankService();
    } catch (e) { why = '팝빌 꾸러미가 설치되지 않았습니다 (npm install popbill)'; }
  }
  const P = (fn, ...a) => new Promise((ok, no) => svc[fn](...a, ok, e => no(new Error((e && (e.message || e.code)) || '팝빌 오류'))));
  const state = { lastAt: '', lastAdded: 0, lastErr: '', running: false };

  /* 받아 오기: 수집 요청 → 끝날 때까지(최대 60초) → 쪽마다 읽기 */
  async function fetchRows(days) {
    const end = kst(), start = new Date(end.getTime() - (days || 1) * 86400000);
    const jobId = await P('requestJob', cfg.corp, cfg.code, cfg.acct, ymd(start), ymd(end), '');
    for (let i = 0; i < 30; i++) {
      const st = await P('getJobState', cfg.corp, jobId, '');
      if (+st.jobState === 3) { if (st.errorCode && +st.errorCode !== 1) throw new Error('은행 수집 실패 (' + (st.errorReason || st.errorCode) + ')'); break; }
      if (i === 29) throw new Error('은행 수집이 60초 안에 끝나지 않았습니다');
      await new Promise(r => setTimeout(r, 2000));
    }
    const out = [];
    for (let page = 1; page <= 20; page++) {
      const r = await P('search', cfg.corp, jobId, ['I', 'O'], '', page, 500, 'A', '');
      (r.list || []).forEach(x => out.push(fromPopbill(x, (BANKS[cfg.code] || cfg.code) + ' ' + masked)));
      if (!r.list || r.list.length < 500 || page >= (+r.pageCount || 1)) break;
    }
    return out;
  }
  async function sync(engine, days) {
    if (!svc) return { ok: false, why };
    if (state.running) return { ok: false, why: '이미 가져오는 중입니다' };
    state.running = true;
    try {
      const rows = await fetchRows(days);
      const r = await engine.system(PW => PW.importBankTx(rows, { src: 'api', actor: '자동확인' }));
      const v = (r && r.result && r.result.value) || {};
      state.lastAt = new Date().toISOString(); state.lastAdded = v.added || 0; state.lastErr = '';
      if (v.added) log('bank.sync', { added: v.added, linked: v.linked || 0 });
      return Object.assign({ ok: true }, v);
    } catch (e) { state.lastErr = String(e.message || e).slice(0, 200); log('bank.sync.fail', { why: state.lastErr }); return { ok: false, why: state.lastErr }; }
    finally { state.running = false; }
  }
  let timer = null;
  function start(engine) { if (!svc || timer) return false; timer = setInterval(() => { sync(engine, 1).catch(() => {}); }, cfg.every * 60000); if (timer.unref) timer.unref(); sync(engine, 2).catch(() => {}); return true; }
  function stop() { if (timer) clearInterval(timer); timer = null; }
  function status() { return { ok: true, ready: !!svc, why, provider: cfg.provider || '', bank: BANKS[cfg.code] || cfg.code || '', account: masked, every: cfg.every + '분', test: cfg.test, lastAt: state.lastAt, lastAdded: state.lastAdded, lastErr: state.lastErr }; }
  /* 시험용: 가짜 은행(requestJob·getJobState·search 를 가진 객체)으로 바꿔 끼움 */
  function _useFake(f) { svc = f; why = ''; cfg.code = cfg.code || '0004'; }
  return { sync, start, stop, status, _useFake, _fromPopbill: fromPopbill };
}

function mountBank(app, { engine, wrap, fail, needAdmin, auth, env }) {
  const bank = makeBank(env, () => {});
  let lastManual = 0;
  app.get('/api/admin/bank/status', needAdmin({ menu: '회원관리' }), wrap(async (req, res) => res.json(bank.status())));
  app.post('/api/admin/bank/sync', needAdmin({ menu: '회원관리' }), wrap(async (req, res) => {
    const st = bank.status(); if (!st.ready) return fail(res, 400, st.why);
    if (Date.now() - lastManual < 30000) return fail(res, 429, '30초 뒤에 다시 눌러 주십시오');
    lastManual = Date.now();
    const r = await bank.sync(engine, 2);
    await auth.audit('admin', req.admin.id, 'admin.bank.sync', '', req, { added: r.added || 0, ok: !!r.ok });
    if (!r.ok) return fail(res, 400, r.why);
    res.json(r);
  }));
  if (!/^(0|false)$/i.test(String((env || process.env).BANK_AUTO_START || ''))) bank.start(engine);
  return bank;
}

module.exports = { makeBank, mountBank, fromPopbill };
