/* 2단계 길: 화면의 PW.* 업무 함수를 서버에서 실행 · 자료 받기
   GET  /api/pw/rev                      자료 번호(바뀌었는지 보기 — 화면이 몇 초마다 부름)
   GET  /api/pw/state?scope=member|admin 보일 자료 전체(고객: 자기 것 + 공개 자료 / 관리자: 전부) + 누구인지 + 부를 수 있는 함수 이름
   POST /api/pw/call {scope, fn, args}   업무 함수 실행(권한 표 검사) → {ok, result, props, changes, rev}
   POST /api/pw/save {scope, items, kv}  화면이 직접 고친 건 저장(PW.save) → 같은 꼴
   GET  /api/pw/lookup?q=                공개 배송 조회(로그인 없이도) — 중국 송장·국내 운송장으로 단계만(이름·상품·금액·주소 없음)
   GET  /api/pw/nodata-find?trk=         고객: 노데이터 화물을 송장 전체 번호로 찾기(목록에는 끝 4자리만 줌)
   다른 화면이 먼저 바꾼 건을 고치려 하면 409 {conflict:true} — 덮어쓰지 않음 */
'use strict';
const zlib = require('zlib');
const P = require('./pwperms');
const V = require('./validate');
const sec0 = require('./secure');

function mountPw(app, ctx) {
  const { pool, auth, engine, wrap, fail, slow, cfg } = ctx;
  const pwSlow = slow((cfg && cfg.pwPerMin) || 300), findSlow = slow((cfg && cfg.findPerMin) || 10);
  app.use('/api/pw/', (req, res, next) => (req.path === '/rev' ? next() : pwSlow(req, res, next)));   // 요청 횟수 제한(자료 번호 확인은 따로 가볍게)

  async function permsOf(a) {
    if (a.role === '대표') return ['*'];
    const [rows] = await pool.execute('SELECT menu FROM admin_role_perms WHERE role = ?', [a.role]);
    return rows.map(x => x.menu);
  }
  /* 누구인지: scope 가 admin 이면 관리자 쿠키만, 아니면 고객 쿠키만 본다(한 브라우저에 둘 다 있어도 섞지 않음) */
  async function whoOf(req, scope) {
    if (scope === 'admin') {
      const s = await auth.readSession(req, 'admin');
      const [rows] = s ? await pool.execute('SELECT id, login_id, name, role, center_ids, use_yn FROM admins WHERE id = ?', [s.actorId]) : [[]];
      const a = rows[0];
      if (!a || !a.use_yn) return { kind: 'guest' };
      return { kind: 'admin', id: a.id, loginId: a.login_id, name: a.name, role: a.role, centerIds: Array.isArray(a.center_ids) ? a.center_ids : [], perms: await permsOf(a) };
    }
    const s = await auth.readSession(req, 'member');
    if (!s) return { kind: 'guest' };
    const [rows] = await pool.execute('SELECT id, name, approved, left_yn FROM members WHERE id = ?', [s.actorId]);
    const m = rows[0];
    if (!m || !m.approved || m.left_yn) return { kind: 'guest' };
    return { kind: 'member', id: m.id, name: m.name };
  }
  function callable(who) {
    if (who.kind === 'admin') return Object.keys(P.ADMIN_FN).filter(fn => P.adminCan(who.perms, fn, who.role).ok);
    if (who.kind === 'member') return Object.keys(P.CUSTOMER);
    return Object.keys(P.GUEST);
  }
  const scopeOf = v => (v === 'admin' ? 'admin' : 'member');
  const pub = who => ({ kind: who.kind, id: who.id || null, loginId: who.kind === 'admin' ? who.loginId || '' : undefined, name: who.name || '', role: who.role || '', perms: who.perms || [], centerIds: who.centerIds || [], calls: callable(who),
    deny: who.kind === 'admin' ? Object.keys(P.ADMIN_FN).filter(fn => !P.adminCan(who.perms, fn, who.role).ok) : [],   // 등급상 못 하는 업무: 화면이 제 브라우저에서 돌리지 않고 서버로 보내 까닭을 받게
    denyWhy: who.kind === 'admin' ? Object.fromEntries(Object.keys(P.ADMIN_FN).map(fn => [fn, P.adminCan(who.perms, fn, who.role)]).filter(x => !x[1].ok).map(x => [x[0], x[1].why])) : {},   // b4: 화면이 서버에 묻지 않고 바로 같은 까닭으로 거절
    pii: who.kind === 'admin' ? require('./pii').policyOf(who) : null });
  /* 큰 자료(관리자 state)는 gzip 으로(브라우저가 받으면) */
  function sendJson(req, res, obj) {
    const body = JSON.stringify(obj);
    if (body.length > 20000 && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      res.set({ 'Content-Type': 'application/json; charset=utf-8', 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding, Origin' });
      return res.end(zlib.gzipSync(body, { level: 6 }));
    }
    res.set('Content-Type', 'application/json; charset=utf-8'); return res.end(body);
  }

  app.get('/api/pw/rev', wrap(async (req, res) => res.json({ ok: true, rev: await engine.currentRev() })));
  /* b4: since 이후 바뀐 건만(3초마다 부름). 모자라면 full:true */
  app.get('/api/pw/changes', wrap(async (req, res) => {
    const who = await whoOf(req, scopeOf(req.query.scope));
    const r = await engine.changesSince(who, req.query.since);
    sendJson(req, res, Object.assign({ ok: true, kind: who.kind, id: who.id || null }, r));
  }));
  /* b4: 관리자 검색·쪽 나눔(첫 화면에 안 받은 옛 주문·기록) */
  app.get('/api/pw/rows', wrap(async (req, res) => {
    const who = await whoOf(req, 'admin');
    if (who.kind !== 'admin') return fail(res, 401, '관리자 로그인이 필요합니다', { denied: true });
    const qv = req.query, list = v => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]).map(x => V.str(x, 80)).filter(Boolean).slice(0, 20);
    const day = v => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');
    const coll = /^[A-Za-z]{1,30}$|^\*$/.test(String(qv.coll || '')) ? String(qv.coll) : 'orders';
    const r = await engine.rowsQuery(who, { coll, from: day(qv.from), to: day(qv.to), ids: list(qv.ids).concat(list(qv.id)), memberId: V.str(qv.memberId || '', 40), q: list(qv.q), archived: qv.archived === '1', status: list(qv.status), stock: qv.stock === '1', page: qv.page, size: qv.size });
    sendJson(req, res, Object.assign({ ok: true }, r));
  }));

  app.get('/api/pw/state', wrap(async (req, res) => {
    const who = await whoOf(req, scopeOf(req.query.scope));
    // b4: 관리자는 "일하는 몫"만(끝나지 않은 주문 + 최근 기록). full=1 이면 전부(시험·내보내기용)
    const out = await engine.read((PW, rev) => ({ rev, db: engine.viewDb(who, { window: req.query.full !== '1' }) }));
    if (who.kind === 'admin' && req.query.boot === '1') await auth.audit('admin', who.id, 'admin.state.read', 'pw_state', req);
    sendJson(req, res, { ok: true, rev: out.rev, who: pub(who), db: out.db });
  }));

  function done(res, who, r) {
    const v = r.result || {};
    res.json({ ok: true, result: v.value === undefined ? null : v.value, props: v.props || {}, changes: r.changes, rev: r.rev });
  }
  function denied(res, e) {
    if (e && e.deny && e.code === 'CONFLICT') return fail(res, 409, e.why, { denied: true, conflict: true });
    if (e && e.deny) return fail(res, 403, e.why, { denied: true });
    throw e;
  }

  app.post('/api/pw/call', wrap(async (req, res) => {
    const b = req.body || {}, fn = String(b.fn || ''), who = await whoOf(req, scopeOf(b.scope));
    if (!/^[A-Za-z][A-Za-z0-9_]{0,60}$/.test(fn)) return fail(res, 400, '기능 이름이 맞지 않습니다');
    if (who.kind === 'admin') { const c = P.adminCan(who.perms, fn, who.role); if (!c.ok) { await auth.audit('admin', who.id, 'pw.call.denied', fn, req); return fail(res, 403, c.why, { denied: true }); } }
    else if (who.kind === 'member') { if (!own(P.CUSTOMER, fn)) { await auth.audit('member', who.id, 'pw.call.denied', fn, req); return fail(res, 403, '고객 화면에서 부를 수 없는 기능입니다 (' + fn + ')', { denied: true }); } }
    else if (!own(P.GUEST, fn)) return fail(res, 401, '로그인이 필요합니다', { denied: true });
    const args = Array.isArray(b.args) ? b.args : [];
    if (tooDeep(args) || tooDeep(b.seen)) return fail(res, 400, '자료 꼴이 너무 깊습니다');   // 12/7 보안: 깊은 인자(수천 겹 배열)로 엔진이 스택 넘침(500) 나지 않게
    if (who.kind === 'admin') { const c2 = P.adminArgsCan(who.perms, fn, args); if (!c2.ok) { await auth.audit('admin', who.id, 'pw.call.denied', fn, req, { why: c2.why }); return fail(res, 403, c2.why, { denied: true }); } }
    // 관리자 계정은 admins 표(로그인·권한) 길로만 — 화면 「관리자권한관리」는 /api/admin/admins 를 부름(shared/api.js)
    if ((fn === 'rowSave' || fn === 'rowDelete') && args[0] === 'admins') return fail(res, 403, '관리자 계정은 관리자권한관리(서버 계정)로만 바꿉니다', { denied: true });
    // 관리자 화면 「회원정보 수정」의 비밀번호변경: 평문 칸을 엔진에 두지 않고 서버가 해시로 바꿔 members.pw_hash 에(회원관리 권한)
    let newPw = null;
    if (who.kind === 'admin' && fn === 'updateMember' && args[1] && typeof args[1] === 'object' && args[1].pw != null && args[1].pw !== '') {
      newPw = String(args[1].pw); const w = V.pwWhy(newPw); if (w) return fail(res, 400, w);
      args[1] = Object.assign({}, args[1]); delete args[1].pw;
    }
    const opt = { seen: b.seen && typeof b.seen === 'object' ? b.seen : null, mode: b.mode === 'noSms' || b.mode === 'noNotify' ? b.mode : '' };
    let r;
    try { r = await engine.call(who, fn, args, opt); }
    catch (e) { if (e && e.deny && who.kind !== 'guest') await auth.audit(who.kind, who.id, e.code === 'CONFLICT' ? 'pw.call.conflict' : 'pw.call.denied', fn, req, { why: e.why }); return denied(res, e); }
    if (newPw && r.result && r.result.value && r.result.value.ok !== false) {
      const id = String(args[0] || '');
      const [u] = await pool.execute('UPDATE members SET pw_hash = ?, pw_at = NOW() WHERE id = ?', [await sec0.hashPassword(newPw), id]);
      if (u.affectedRows) { await auth.endAllSessions('member', id); await auth.audit('admin', who.id, 'admin.member.password', id, req); }
    }
    // 9차(GPT): 돈·쿠폰·포인트를 바꾸는 호출은 성공도 감사 기록에(누가·무슨 기능·대상 번호·금액만, 개인정보 없이)
    if (MONEY_FNS.includes(fn) && !(r.result && r.result.value && r.result.value.ok === false) && !(r.result && r.result.value === null)) {
      const nums = args.filter(x => typeof x === 'number'), target = typeof args[0] === 'string' ? args[0].slice(0, 40) : '';
      await auth.audit(who.kind, who.id, 'pw.money.' + fn, target, req, { amounts: nums.slice(0, 3) });
    }
    done(res, who, r);
  }));

  /* 공개 배송 조회 */
  app.get('/api/pw/lookup', findSlow, wrap(async (req, res) => {
    const q = V.str(req.query.q, 60), who = await whoOf(req, 'member');
    res.json({ ok: true, hit: await engine.lookup(who, q) });
  }));
  /* 고객 노데이터 찾기: 송장 전체 번호가 맞는 미매칭 화물(고객 화면에 이미 있는 줄 id) */
  app.get('/api/pw/nodata-find', findSlow, wrap(async (req, res) => {
    const who = await whoOf(req, 'member');
    if (who.kind !== 'member') return fail(res, 401, '로그인이 필요합니다');
    const h = await engine.lookup(who, V.str(req.query.trk, 60));
    res.json({ ok: true, id: h && h.kind === 'nodata' && !h.nodata.assigned ? h.nodata.id : null });
  }));

  app.post('/api/pw/save', wrap(async (req, res) => {
    const b = req.body || {}, who = await whoOf(req, scopeOf(b.scope));
    if (who.kind === 'guest') return fail(res, 401, '로그인이 필요합니다', { denied: true });
    const items = Array.isArray(b.items) ? b.items : [], kvs = Array.isArray(b.kv) ? b.kv : [];
    if (tooDeep(items) || tooDeep(kvs)) return fail(res, 400, '자료 꼴이 너무 깊습니다');
    try {
      const r = await engine.save(who, items, kvs);
      if (who.kind === 'admin') await auth.audit('admin', who.id, 'pw.save', '', req, { rows: items.slice(0, 20).map(x => String((x && x.coll) || '') + ':' + String((x && x.id) || '').slice(0, 40)), kv: kvs.slice(0, 10).map(x => String((x && x.k) || (x && x.key) || '')) });   // 9차(GPT): 관리자 직접 저장도 기록(무엇을 고쳤는지 번호만)
      done(res, who, r);
    }
    catch (e) { if (e && e.deny) await auth.audit(who.kind, who.id, 'pw.save.denied', '', req, { why: e.why }); denied(res, e); }
  }));
}

const MONEY_FNS = ['adjustDeposit', 'deleteDepositReq', 'adjustPoint', 'pay', 'payMixed', 'cancelPay', 'addCharge', 'cancelCharge', 'confirmDeposit', 'requestDeposit', 'requestRefund', 'completeRefund', 'rejectRefund',
  'issueCoupon', 'cancelCoupon', 'applyCoupon', 'unapplyCoupon', 'usePoint', 'unusePoint', 'addBankIn', 'linkBankIn', 'setBankState', 'chargeReset', 'refundBuyItem', 'cancelBuyItem'];
/* 12/7 보안: 인자 깊이(겹) 검사 — 되부름 없이 셈(깊은 자료 자체로 스택이 넘치지 않게). 화면 자료는 10겹 안팎 */
function tooDeep(v, max) {
  max = max || 40; const st = [[v, 0]];
  while (st.length) { const [x, d] = st.pop(); if (x == null || typeof x !== 'object') continue; if (d >= max) return true; for (const k in x) if (Object.prototype.hasOwnProperty.call(x, k)) st.push([x[k], d + 1]); }
  return false;
}
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);   // 9차(s2): valueOf·constructor 같은 물려받은 이름은 권한표에 없는 것
module.exports = { mountPw, tooDeep };
