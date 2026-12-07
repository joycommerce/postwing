/* 자동구매 일꾼 길 — 대표님 PC 에서 도는 일꾼(tools/buyer)이 구매 작업을 가져가고 결과를 보고함 (12/8)
   인증(둘 중 하나)
     · 일꾼 토큰: 머리 Authorization: Bearer <토큰> (또는 X-Buyer-Token). 서버 환경변수 BUYER_TOKEN 과 같아야 함(시간 차 없는 비교).
       BUYER_TOKEN 이 비어 있으면 토큰 길은 닫힘. 토큰 값은 코드·문서·로그에 적지 않음
     · 관리자 로그인(쿠키): 대행종합관리 권한 — 화면의 단추와 같은 일을 같은 함수로
   주소
     GET  /api/buyer/ping                      → {ok, who}
     POST /api/buyer/take   {limit, platform, states:['WAIT'|'CART']} → {ok, jobs:[…]}   담을 작업(WAIT) · 주문서로 넘길 작업(CART). 가져간 작업은 20분 동안 다른 일꾼이 못 가져감
     GET  /api/buyer/watch?platform=           → {ok, jobs:[…]}   결제·중국 운송장을 거둘 작업(플랫폼 주문 있음)
     POST /api/buyer/report {jobId, state, unitCny, amountCny, platformOrderNo, seller, reason, cnTracking, cnCarrier} → PW.buyReport 결과
   업무 규칙은 shared/store.buyauto.js(PW.buyTake · buyWatchList · buyReport) — 엔진(pwengine)이 한 줄로 세워 실행하고 바뀐 건만 MySQL 에 씀 */
'use strict';
const crypto = require('crypto');
const V = require('./validate');
const P = require('./pwperms');

const sha = v => crypto.createHash('sha256').update(String(v)).digest();
function tokenOk(given, want) {
  if (!want || !given) return false;
  return crypto.timingSafeEqual(sha(given), sha(want));   // 길이가 달라도 같은 시간(해시로 맞춤)
}
const PLATFORMS = ['', '1688', 'taobao', 'tmall'];
const STATES = ['CART', 'ORDERED', 'PAID', 'SHIPPED', 'FAIL'];

function mountBuyer(app, ctx) {
  const { engine, wrap, fail, auth, slow, pool, env } = ctx;
  const E = env || process.env;
  const want = () => String(E.BUYER_TOKEN || '');
  const lim = slow(120);

  async function permsOf(a) {
    if (a.role === '대표') return ['*'];
    const [rows] = await pool.execute('SELECT menu FROM admin_role_perms WHERE role = ?', [a.role]);
    return rows.map(x => x.menu);
  }
  /* 누구인지: 토큰이면 {kind:'buyer'}, 관리자 쿠키면 관리자(대행종합관리 권한), 둘 다 아니면 null */
  async function whoOf(req) {
    const h = String(req.headers.authorization || ''), m = /^Bearer\s+(.+)$/i.exec(h), tok = m ? m[1].trim() : String(req.headers['x-buyer-token'] || '').trim();
    if (tok) return tokenOk(tok, want()) ? { kind: 'buyer', id: 'buyer', name: '구매일꾼' } : { kind: 'bad' };
    const s = await auth.readSession(req, 'admin');
    if (!s) return null;
    const [rows] = await pool.execute('SELECT id, login_id, name, role, center_ids, use_yn FROM admins WHERE id = ?', [s.actorId]);
    const a = rows[0]; if (!a || !a.use_yn) return null;
    const perms = await permsOf(a);
    if (perms[0] !== '*' && !perms.includes('대행종합관리')) return { kind: 'noperm', role: a.role };
    return { kind: 'admin', id: a.id, loginId: a.login_id, name: a.name, role: a.role, centerIds: [], perms };
  }
  const gate = fn => wrap(async (req, res) => {
    const who = await whoOf(req);
    if (!who) return fail(res, 401, '일꾼 토큰 또는 관리자 로그인이 필요합니다');
    if (who.kind === 'bad') { await auth.audit('buyer', 'buyer', 'buyer.denied', req.path.slice(0, 60), req).catch(() => {}); return fail(res, 401, '일꾼 토큰이 맞지 않습니다'); }
    if (who.kind === 'noperm') return fail(res, 403, '이 일을 할 메뉴 권한이 없습니다 (대행종합관리)');
    try { return await fn(req, res, who); }
    catch (e) { if (e && e.deny) return fail(res, 403, e.why); throw e; }
  });
  /* 업무 함수 실행: 일꾼은 시스템 몫으로(담당자 이름 '구매일꾼'), 관리자는 권한 표를 거쳐 */
  async function run(who, fn, args) {
    if (who.kind === 'admin') { const c = P.adminCan(who.perms, fn, who.role); if (!c.ok) { const e = new P.Deny(c.why); throw e; } }
    const r = who.kind === 'admin' ? await engine.call(who, fn, args) : await engine.system(PW => PW[fn].apply(PW, args.concat(['구매일꾼'])));
    const v = r && r.result ? r.result.value : null;
    return v;
  }

  app.use('/api/buyer/', lim);
  app.get('/api/buyer/ping', gate(async (req, res, who) => res.json({ ok: true, who: who.kind === 'admin' ? { kind: 'admin', name: who.name } : { kind: 'buyer' } })));
  app.post('/api/buyer/take', gate(async (req, res, who) => {
    const b = req.body || {}, platform = String(b.platform || '');
    if (!PLATFORMS.includes(platform)) return fail(res, 400, '쇼핑몰 이름이 맞지 않습니다');
    const states = (Array.isArray(b.states) ? b.states : ['WAIT']).map(String).filter(x => x === 'WAIT' || x === 'CART');
    const opt = { limit: Math.max(1, Math.min(30, Math.floor(+b.limit || 5))), platform, states: states.length ? states : ['WAIT'] };
    const v = await run(who, 'buyTake', who.kind === 'admin' ? [opt, who.name] : [opt]);
    res.json(Object.assign({ ok: true }, v || { jobs: [] }));
  }));
  app.get('/api/buyer/watch', gate(async (req, res, who) => {
    const platform = String(req.query.platform || '');
    if (!PLATFORMS.includes(platform)) return fail(res, 400, '쇼핑몰 이름이 맞지 않습니다');
    const v = await engine.read(PW => PW.buyWatchList({ platform }));
    res.json(Object.assign({ ok: true }, v || { jobs: [] }));
  }));
  app.post('/api/buyer/report', gate(async (req, res, who) => {
    const b = req.body || {}, state = String(b.state || '');
    if (!STATES.includes(state)) return fail(res, 400, '보고할 수 없는 상태입니다');
    const jobId = V.str(b.jobId, 40); if (!jobId) return fail(res, 400, '작업 번호가 없습니다');
    const num = x => { const n = +x; return isFinite(n) && n >= 0 && n < 10000000 ? Math.round(n * 100) / 100 : 0; };
    const rep = { state, unitCny: num(b.unitCny), amountCny: num(b.amountCny), platformOrderNo: V.str(b.platformOrderNo || '', 40).replace(/[^\w-]/g, ''),
      seller: V.str(b.seller || '', 80), reason: V.str(b.reason || '', 200), cnTracking: V.str(b.cnTracking || '', 40).replace(/[^\w-]/g, ''), cnCarrier: V.str(b.cnCarrier || '', 40) };
    const v = await run(who, 'buyReport', who.kind === 'admin' ? [jobId, rep, who.name] : [jobId, rep]);
    if (v && v.ok === false) return fail(res, 409, v.why || '처리하지 못했습니다');
    if (who.kind === 'buyer') await auth.audit('buyer', 'buyer', 'buyer.report.' + state, jobId, req, { no: rep.platformOrderNo, cny: rep.amountCny || rep.unitCny }).catch(() => {});
    res.json(Object.assign({ ok: true }, v || {}));
  }));
}

module.exports = { mountBuyer, tokenOk };
