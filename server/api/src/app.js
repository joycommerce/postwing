/* 포스트윙 API (1단계: 회원·인증·관리자 회원 승인)
   응답 모양은 지금 화면 함수와 같게: 성공 {ok:true, …} / 실패 {ok:false, why:'사람이 읽는 까닭', field?} */
'use strict';
const express = require('express');
const crypto = require('crypto');
const { makePool, tx, t16 } = require('./db');
const sec0 = require('./secure');
const { makeAuth } = require('./auth');
const { makeMembers } = require('./members');
const V = require('./validate');
const { makeEngine } = require('./pwengine');
const { mountPw } = require('./pwroutes');
const { makeOutbox } = require('./outbox');
const { mountExtra } = require('./extra');
const { mountBank } = require('./bank');
const { mountVisits } = require('./visits');
const { mountMarket } = require('./market');
const { mountBuyer } = require('./buyer');

function createApp(cfg, poolArg) {
  const pool = poolArg || makePool(cfg.db);
  const sec = sec0.makeCipher(cfg);
  const auth = makeAuth(cfg, pool, sec);
  const M = makeMembers(pool, sec);
  const outbox = makeOutbox(cfg, pool, sec, m => console.warn('[outbox] ' + m));   // 바깥 발송 연결 자리(운영 연결 필요 — 없으면 모의 기록)
  const engine = makeEngine(pool, sec, M, m => console.warn('[engine] ' + m), { outbox });   // 2단계: shared/store*.js 업무 함수를 서버에서 실행
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', cfg.trustProxy ? 1 : false);

  /* 접속 통계 기록(POST /api/visit): 고객 화면 sendBeacon(text/plain) — 공통 문지기(JSON 만)보다 앞. Origin 검사·크기·IP 횟수 제한은 visits.js 안에서 */
  const visits = mountVisits(app, { cfg, pool, auth });

  /* ---------- 공통 문지기 ---------- */
  function originOk(o) {
    if (!o) return true;
    if (cfg.origins.includes(o)) return true;
    return cfg.allowLocalhost && /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(o);
  }
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'" });
    if (cfg.cookieSecure) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    const o = req.headers.origin;
    if (o && originOk(o)) res.set({ 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Credentials': 'true', Vary: 'Origin' });
    if (req.method === 'OPTIONS') {
      if (!o || !originOk(o)) return res.status(403).end();
      res.set({ 'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600' });
      return res.status(204).end();
    }
    // 바꾸는 요청: 허용한 곳(Origin)에서 온 JSON 만 — 다른 사이트가 쿠키를 싣고 보내는 위조 요청(CSRF)을 막음
    if (!['GET', 'HEAD'].includes(req.method)) {
      if (o && !originOk(o)) return res.status(403).json({ ok: false, why: '허용되지 않은 곳에서 온 요청입니다' });
      if (!req.is('application/json')) return res.status(415).json({ ok: false, why: 'JSON 으로 보내 주십시오' });
    }
    next();
  });
  // 업무 함수 길(/api/pw/)은 주문 상품 줄·사진 이름 등이 실려 4MB 까지, 나머지는 32KB
  const jsonSmall = express.json({ limit: '32kb', strict: true }), jsonPw = express.json({ limit: '4mb', strict: true }), jsonFile = express.json({ limit: '9mb', strict: true });
  app.use((req, res, next) => (req.path.startsWith('/api/pw/') ? jsonPw : req.path === '/api/files' ? jsonFile : jsonSmall)(req, res, next));

  const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
  const fail = (res, code, why, extra) => res.status(code).json(Object.assign({ ok: false, why }, extra || {}));

  /* 조회용 길(아이디·휴대폰 중복 확인)은 IP 당 1분 cfg.checkPerMin 번(기본 30), 가입은 cfg.registerPerMin 번(기본 10) — 회원 명단을 긁어 가지 못하게 */
  const hits = new Map();
  function slow(limit) {
    return (req, res, next) => {
      const k = req.path + '|' + auth.ip(req), now = Date.now(), h = hits.get(k) || { n: 0, at: now };
      if (now - h.at > 60000) { h.n = 0; h.at = now; }
      h.n += 1; hits.set(k, h);
      if (hits.size > 50000) hits.clear();
      if (h.n > limit) return fail(res, 429, '요청이 너무 잦습니다. 잠시 뒤 다시 해 주십시오');
      next();
    };
  }

  async function getSetting(k, d) { const [r] = await pool.execute('SELECT v FROM settings WHERE k = ?', [k]); return r[0] ? r[0].v : d; }
  async function setSetting(k, v, by) { await pool.execute('INSERT INTO settings (k, v, updated_by) VALUES (?, CAST(? AS JSON), ?) ON DUPLICATE KEY UPDATE v = VALUES(v), updated_by = VALUES(updated_by)', [k, JSON.stringify(v), by || null]); }

  /* 추천인 코드: 회사가 정한 코드(JOY)는 대소문자 구별 없이 같은 코드로 저장(12/18 대표 지시 — 우대 비용 적용 대상 표시) */
  const REC_CODES = ['JOY'];
  const recCode = s => { const t = String(s || '').trim(), u = t.toUpperCase(); return REC_CODES.indexOf(u) >= 0 ? u : t; };
  const RESERVED_IDS = ['admin', 'administrator', 'postwing', 'master', 'manager', 'root', 'system', 'superuser', 'webmaster', 'operator'];
  /* registerWhy 와 같은 순서·문구: 아이디 → 휴대폰 → 이메일 (최종 탈퇴 회원의 휴대폰·이메일은 다시 쓸 수 있음) */
  async function dupWhy(conn, q) {
    if (q.loginId) {
      // 관리자 아이디·운영자처럼 보이는 아이디는 고객이 가입할 수 없음(12/18 대표 지시) — 문구는 중복과 같게(관리자 아이디가 드러나지 않게)
      if (RESERVED_IDS.indexOf(String(q.loginId).toLowerCase()) >= 0) return { field: 'loginId', why: '이미 사용 중인 아이디입니다' };
      const [ad] = await conn.execute('SELECT 1 FROM admins WHERE login_id = ? LIMIT 1', [q.loginId]); if (ad.length) return { field: 'loginId', why: '이미 사용 중인 아이디입니다' };
      const [r] = await conn.execute('SELECT 1 FROM members WHERE login_id = ? LIMIT 1', [q.loginId]); if (r.length) return { field: 'loginId', why: '이미 사용 중인 아이디입니다' };
    }
    if (q.phoneDigits) { const [r] = await conn.execute('SELECT 1 FROM members WHERE phone_hmac = ? AND final_left = 0 LIMIT 1', [sec.hmac(q.phoneDigits)]); if (r.length) return { field: 'phone', why: '이미 가입된 휴대폰 번호입니다' }; }
    if (q.email) { const [r] = await conn.execute('SELECT 1 FROM members WHERE email = ? AND final_left = 0 LIMIT 1', [q.email]); if (r.length) return { field: 'email', why: '이미 가입된 이메일입니다' }; }
    return null;
  }

  /* ---------- 상태 ---------- */
  app.get('/api/health', wrap(async (req, res) => { await pool.query('SELECT 1'); res.json({ ok: true, stage: 1 }); }));

  /* ---------- 고객: 아이디 중복 확인 · 가입 전 확인 ---------- */
  app.get('/api/members/check-id', slow(cfg.checkPerMin), wrap(async (req, res) => {
    const id = V.str(req.query.loginId, 40).toLowerCase(), w = V.loginIdWhy(id);
    if (w) return res.json({ ok: false, available: false, why: w });
    const d = await dupWhy(pool, { loginId: id });
    res.json(d ? { ok: false, available: false, why: d.why } : { ok: true, available: true });
  }));
  app.post('/api/members/check', slow(cfg.checkPerMin), wrap(async (req, res) => {
    const b = req.body || {}, d = await dupWhy(pool, { loginId: V.str(b.loginId, 40).toLowerCase(), phoneDigits: V.digits(b.phone), email: V.str(b.email, 190).toLowerCase() });
    res.json(d ? { ok: false, why: d.why, field: d.field } : { ok: true });
  }));

  /* ---------- 고객: 회원가입 (PW.register 와 같은 일: 사서함 번호 발급 · 승인제 · 가입 쿠폰) ---------- */
  app.post('/api/members/register', slow(cfg.registerPerMin), wrap(async (req, res) => {
    const c = V.registerInput(req.body);
    if (!c.ok) return fail(res, 400, c.why, { field: c.field });
    const v = c.value, pwHash = await sec0.hashPassword(v.pw);
    const joinApprove = (await getSetting('joinApprove', false)) === true;
    let out;
    try {
      out = await tx(pool, async conn => {
        // 사서함 번호 줄을 잠가 가입을 한 줄로 세움(같은 번호·같은 휴대폰이 동시에 들어오지 않게)
        const [[s]] = await conn.execute("SELECT val FROM seq WHERE name = 'box' FOR UPDATE");
        const d = await dupWhy(conn, v);
        if (d) return { dup: d };
        const [[mx]] = await conn.execute("SELECT COALESCE(MAX(CAST(SUBSTRING(box, 3) AS UNSIGNED)), 0) n FROM members WHERE box REGEXP '^PW[0-9]+$'");
        // 예약 사서함(대표 지시 12/7, BOX_RESERVE): 예약한 아이디면 그 번호, 아니면 다음 번호에서 예약 번호·이미 쓰는 번호를 건너뜀
        // 예약이 있으면 seq 만 기준(예약 번호 888 등이 MAX 로 번호를 끌어올리지 않게)
        const R = cfg.boxReserve || {}, resv = new Set(Object.values(R)), mine = R[String(v.loginId).toLowerCase()];
        const used = async n => { const [[u]] = await conn.execute('SELECT COUNT(*) c FROM members WHERE box = ?', ['PW' + n]); return Number(u.c) > 0; };
        let no;
        if (mine !== undefined && !(await used(mine))) no = mine;
        else {
          no = (Object.keys(R).length ? Number(s.val) : Math.max(Number(s.val), Number(mx.n))) + 1;
          while (resv.has(no) || await used(no)) no++;
          await conn.execute("UPDATE seq SET val = ? WHERE name = 'box'", [no]);
        }
        const box = 'PW' + no, id = sec0.uid('m');
        await conn.execute(`INSERT INTO members (id, login_id, pw_hash, pw_at, box, kind, name, name_en, phone_enc, phone_hmac, email, pccc_enc, biz_no, ceo, biz_name, biz_type, biz_item,
            manager, manager_phone_enc, zip, addr_enc, shops, grade, balance, point, approved, sms_ok, kakao_ok, email_ok, terms_at, privacy_at, joined_at)
          VALUES (?,?,?,NOW(),?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,CAST(? AS JSON),1,0,0,?,?,?,?,NOW(),NOW(),NOW())`,
          [id, v.loginId, pwHash, box, v.kind, v.name, v.nameEn, sec.enc(v.phone, 'members.phone'), v.phoneDigits ? sec.hmac(v.phoneDigits) : null, v.email, sec.enc(v.pccc, 'members.pccc'), v.bizNo,
            v.ceo, v.bizName, v.bizType, v.bizItem, v.manager, sec.enc(v.managerPhone, 'members.manager_phone'), v.zip, sec.enc(v.addr, 'members.addr'), JSON.stringify(v.shops),
            joinApprove ? 0 : 1, v.smsOk ? 1 : 0, v.kakaoOk ? 1 : 0, v.emailOk ? 1 : 0]);
        // 사용 중인 회원가입 쿠폰 자동 발급 (PW.register 와 같음)
        const [defs] = await conn.execute("SELECT id, name, kind, value, qty, days FROM coupon_defs WHERE src = 'SIGNUP' AND use_yn = 'Y' AND (from_date IS NULL OR from_date <= CURDATE()) AND (to_date IS NULL OR to_date >= CURDATE()) FOR UPDATE");
        for (const d of defs) {
          for (let i = 0; i < d.qty; i++) await conn.execute("INSERT INTO member_coupons (id, member_id, def_id, name, kind, value, src, issued_at, expires, issued_by) VALUES (?,?,?,?,?,?,'SIGNUP',NOW(),DATE_ADD(CURDATE(), INTERVAL ? DAY),'시스템')", [sec0.uid('cp'), id, d.id, d.name, d.kind, d.value, d.days]);
          await conn.execute('UPDATE coupon_defs SET issued_count = issued_count + ? WHERE id = ?', [d.qty, d.id]);
        }
        return { id };
      });
    } catch (e) {
      if (e && e.code === 'ER_DUP_ENTRY') return fail(res, 409, '이미 사용 중인 아이디입니다', { field: 'loginId' });
      throw e;
    }
    if (out.dup) return fail(res, 409, out.dup.why, { field: out.dup.field });
    await auth.audit('member', out.id, 'member.register', out.id, req, { approved: !joinApprove });
    const row = await M.byId(out.id), m = M.toPW(row);
    m.coupons = await M.coupons(out.id);
    // 승인제가 아니면 가입 직후 자동 로그인(지금 화면: PW.register 뒤 PW.login(id))
    if (!joinApprove) { await auth.startSession(res, req, 'member', out.id); await pool.execute('UPDATE members SET last_login = NOW() WHERE id = ?', [out.id]); }
    await engine.touch();   // 업무 엔진·열려 있는 관리자 화면이 새 회원을 읽게
    // 가입 뒤 엔진 쪽 일: 쿠폰 정의의 발급 수·명단(관리자 쿠폰관리와 같은 자료) + 가입 알림(JOIN — 발송 연결이 있으면 나가고, 없으면 '모의'로 남음)
    try {
      const [iss] = await pool.execute("SELECT def_id, COUNT(*) n FROM member_coupons WHERE member_id = ? AND src = 'SIGNUP' GROUP BY def_id", [out.id]);
      await engine.system(PW => {
        iss.forEach(x => { const d = (PW.db.coupons || []).filter(c => c.id === x.def_id)[0]; if (d) { d.issuedCount = (+d.issuedCount || 0) + Number(x.n); d.issuedTo = d.issuedTo || {}; d.issuedTo[out.id] = PW.now(); } });
        if (v.recommender && PW.member(out.id)) { PW.member(out.id).recommender = recCode(v.recommender); PW.save(); }   // 추천인(선택 칸) — 1단계 표에 칸이 없어 회원 본문(pw_body)에 둠
        if (PW.sendNotice && PW.member(out.id)) PW.sendNotice(out.id, 'JOIN', {}, { key: 'join:' + out.id });
        return true;
      });
    } catch (e) { console.warn('[register] 가입 뒤 엔진 처리 실패:', e && e.message); }
    res.status(201).json({ ok: true, member: m, loggedIn: !joinApprove });
  }));

  /* 12/16 보안(GPT 교차검증): 같은 아이디의 로그인 시도는 한 번에 하나씩 — 한꺼번에 보낸 요청이 잠금 확인을 모두 지나가지 못하게 */
  const loginChain = new Map();
  function oneAtATime(key, fn) {
    const run = (loginChain.get(key) || Promise.resolve()).then(fn), tail = run.catch(() => {});
    loginChain.set(key, tail); tail.then(() => { if (loginChain.get(key) === tail) loginChain.delete(key); });
    return run;
  }
  /* ---------- 고객: 로그인 · 로그아웃 · 내 정보 · 비밀번호 ---------- */
  app.post('/api/auth/login', wrap(async (req, res) => {
    const b = req.body || {}, loginId = V.str(b.loginId, 64).toLowerCase(), pw = b.pw == null ? '' : String(b.pw).slice(0, 200);
    if (!loginId) return fail(res, 400, '아이디를 입력해 주십시오');
    if (!pw) return fail(res, 400, '비밀번호를 입력해 주십시오');
    await oneAtATime('m:' + loginId, async () => {
    const lock = await auth.lockWhy('member', loginId, req);
    if (lock) { await auth.audit('member', null, 'member.login.locked', loginId, req); return fail(res, 429, lock); }
    const [rows] = await pool.execute('SELECT id, pw_hash, approved, left_yn FROM members WHERE login_id = ?', [loginId]);
    const r = rows[0];
    const good = r && r.pw_hash ? await sec0.verifyPassword(pw, r.pw_hash) : await sec0.dummyVerify(pw);
    await auth.recordAttempt('member', loginId, req, !!good);
    if (!good) { await auth.audit('member', r ? r.id : null, 'member.login.fail', loginId, req); return fail(res, 401, '아이디 또는 비번이 틀립니다'); }
    if (r.left_yn) return fail(res, 403, '탈퇴한 계정입니다', { code: 'LEFT' });
    if (!r.approved) return fail(res, 403, '승인되지 않은 계정입니다', { code: 'NOT_APPROVED' });
    await auth.startSession(res, req, 'member', r.id);
    await pool.execute('UPDATE members SET last_login = NOW() WHERE id = ?', [r.id]);
    const m = M.toPW(await M.byId(r.id)); m.coupons = await M.coupons(r.id);
    res.json({ ok: true, member: m });
    });
  }));
  app.post('/api/auth/logout', wrap(async (req, res) => { await auth.endSession(res, req, 'member'); res.json({ ok: true }); }));

  async function needMember(req, res) {
    const s = await auth.readSession(req, 'member');
    const r = s && await M.byId(s.actorId);
    if (!r || r.left_yn || !r.approved) { fail(res, 401, '로그인이 필요합니다'); return null; }
    return r;
  }
  app.get('/api/me', wrap(async (req, res) => {
    const r = await needMember(req, res); if (!r) return;
    const m = M.toPW(r); m.coupons = await M.coupons(r.id);
    res.json({ ok: true, member: m });
  }));
  /* 본인 양식 채우기용(가리지 않은 값). 화면에 그대로 늘어놓지 말고 입력 칸 값으로만 쓸 것 */
  app.get('/api/me/private', slow(20), wrap(async (req, res) => {
    const r = await needMember(req, res); if (!r) return;
    await auth.audit('member', r.id, 'member.private.read', r.id, req);
    res.json({ ok: true, member: M.toPW(r, { reveal: true }) });
  }));
  /* PW.changePassword 와 같은 문구 */
  app.post('/api/me/password', wrap(async (req, res) => {
    const r = await needMember(req, res); if (!r) return;
    const b = req.body || {}, oldPw = String(b.oldPw == null ? '' : b.oldPw), newPw = String(b.newPw == null ? '' : b.newPw);
    if (!oldPw) return fail(res, 400, '현재 비밀번호를 적어 주십시오');
    const lock = await auth.lockWhy('member', r.login_id, req); if (lock) return fail(res, 429, lock);
    const [[p]] = await pool.execute('SELECT pw_hash FROM members WHERE id = ?', [r.id]);
    const good = await sec0.verifyPassword(oldPw, p.pw_hash);
    await auth.recordAttempt('member', r.login_id, req, good);
    if (!good) return fail(res, 400, '현재 비밀번호가 맞지 않습니다');
    const w = V.pwWhy(newPw); if (w) return fail(res, 400, '새 ' + w);
    if (newPw === oldPw) return fail(res, 400, '새 비밀번호가 현재 비밀번호와 같습니다');
    await pool.execute('UPDATE members SET pw_hash = ?, pw_at = NOW() WHERE id = ?', [await sec0.hashPassword(newPw), r.id]);
    await auth.endAllSessions('member', r.id, req);   // 다른 기기의 로그인은 끊음
    await auth.audit('member', r.id, 'member.password.change', r.id, req);
    res.json({ ok: true });
  }));

  /* ---------- 관리자: 로그인 · 권한 ---------- */
  async function permsOf(a) {
    if (a.role === '대표') return ['*'];
    const [rows] = await pool.execute('SELECT menu FROM admin_role_perms WHERE role = ?', [a.role]);
    return rows.map(x => x.menu);
  }
  const adminOut = a => ({ id: a.id, loginId: a.login_id, name: a.name, role: a.role, centerIds: a.center_ids || [] });
  app.post('/api/admin/login', wrap(async (req, res) => {
    const b = req.body || {}, loginId = V.str(b.loginId, 40).normalize('NFC'), pw = String(b.pw == null ? '' : b.pw).slice(0, 200);
    if (!loginId) return fail(res, 400, '아이디를 입력하십시오');
    await oneAtATime('a:' + loginId, async () => {
    const lock = await auth.lockWhy('admin', loginId, req);
    if (lock) { await auth.audit('admin', null, 'admin.login.locked', loginId, req); return fail(res, 429, lock); }
    const [rows] = await pool.execute('SELECT id, login_id, pw_hash, name, role, center_ids, use_yn, must_pw FROM admins WHERE login_id = ?', [loginId]);
    const a = rows[0];
    const good = a && a.pw_hash ? await sec0.verifyPassword(pw, a.pw_hash) : await sec0.dummyVerify(pw);
    await auth.recordAttempt('admin', loginId, req, !!good);
    if (!good) { await auth.audit('admin', a ? a.id : null, 'admin.login.fail', loginId, req); return fail(res, 401, '아이디 또는 비밀번호가 맞지 않습니다'); }
    if (!a.use_yn) return fail(res, 403, '사용이 중지된 관리자 계정입니다');
    // 초기 비밀번호 계정: 로그인시키지 않고 새 비밀번호부터 정하게 함(/api/admin/first-password)
    if (a.must_pw) { await auth.audit('admin', a.id, 'admin.login.mustpw', a.id, req); return fail(res, 403, '초기 비밀번호입니다. 새 비밀번호를 정해 주십시오', { mustChange: true }); }
    await auth.startSession(res, req, 'admin', a.id);
    await pool.execute('UPDATE admins SET last_login = NOW() WHERE id = ?', [a.id]);
    await auth.audit('admin', a.id, 'admin.login', a.id, req);
    res.json({ ok: true, admin: adminOut(a), perms: await permsOf(a) });
    });
  }));
  /* 초기 비밀번호 계정의 첫 비밀번호 정하기 — 초기 비밀번호가 맞아야 하고, 정하면 바로 로그인됨 */
  app.post('/api/admin/first-password', wrap(async (req, res) => {
    const b = req.body || {}, loginId = V.str(b.loginId, 40).normalize('NFC'), pw = String(b.pw == null ? '' : b.pw).slice(0, 200), n = String(b.newPw == null ? '' : b.newPw);
    if (!loginId) return fail(res, 400, '아이디를 입력하십시오');
    await oneAtATime('a:' + loginId, async () => {
      const lock = await auth.lockWhy('admin', loginId, req);
      if (lock) return fail(res, 429, lock);
      const [rows] = await pool.execute('SELECT id, login_id, pw_hash, name, role, center_ids, use_yn, must_pw FROM admins WHERE login_id = ?', [loginId]);
      const a = rows[0];
      const good = a && a.pw_hash ? await sec0.verifyPassword(pw, a.pw_hash) : await sec0.dummyVerify(pw);
      await auth.recordAttempt('admin', loginId, req, !!good);
      if (!good || !a.use_yn || !a.must_pw) { await auth.audit('admin', a ? a.id : null, 'admin.firstpw.fail', loginId, req); return fail(res, 401, '아이디 또는 비밀번호가 맞지 않습니다'); }
      if (n.length < 10 || n.length > 64 || /\s/.test(n)) return fail(res, 400, '관리자 비밀번호는 빈칸 없이 10~64자로 적어 주십시오');
      if (n === pw) return fail(res, 400, '초기 비밀번호와 다른 비밀번호로 정해 주십시오');
      await pool.execute('UPDATE admins SET pw_hash = ?, must_pw = 0, last_login = NOW() WHERE id = ?', [await sec0.hashPassword(n), a.id]);
      await auth.endAllSessions('admin', a.id, req);
      await auth.startSession(res, req, 'admin', a.id);
      await auth.audit('admin', a.id, 'admin.firstpw', a.id, req);
      res.json({ ok: true, admin: adminOut(a), perms: await permsOf(a) });
    });
  }));
  app.post('/api/admin/logout', wrap(async (req, res) => { await auth.endSession(res, req, 'admin'); res.json({ ok: true }); }));

  /* menu: 그 메뉴 권한이 있어야 함(ADM.canMenu 와 같은 규칙: 대표는 전부) · role: 그 등급만 */
  function needAdmin(opt) {
    opt = opt || {};
    return wrap(async (req, res, next) => {
      const s = await auth.readSession(req, 'admin');
      const [rows] = s ? await pool.execute('SELECT id, login_id, name, role, center_ids, use_yn FROM admins WHERE id = ?', [s.actorId]) : [[]];
      const a = rows[0];
      if (!a || !a.use_yn) return fail(res, 401, '관리자 로그인이 필요합니다');
      const perms = await permsOf(a);
      if (opt.role && a.role !== opt.role) return fail(res, 403, '이 일은 ' + opt.role + ' 계정만 할 수 있습니다');
      if (opt.menu && perms[0] !== '*' && !perms.includes(opt.menu)) return fail(res, 403, `이 메뉴를 볼 권한이 없습니다. (${opt.menu} · 관리자 등급 ${a.role})`);
      req.admin = a; req.perms = perms; next();
    });
  }
  app.get('/api/admin/me', needAdmin(), (req, res) => res.json({ ok: true, admin: adminOut(req.admin), perms: req.perms }));
  app.post('/api/admin/password', needAdmin(), wrap(async (req, res) => {
    const b = req.body || {}, a = req.admin;
    const [[p]] = await pool.execute('SELECT pw_hash FROM admins WHERE id = ?', [a.id]);
    if (!(await sec0.verifyPassword(String(b.oldPw || ''), p.pw_hash))) return fail(res, 400, '현재 비밀번호가 맞지 않습니다');
    const n = String(b.newPw || ''); if (n.length < 10 || n.length > 64 || /\s/.test(n)) return fail(res, 400, '관리자 비밀번호는 빈칸 없이 10~64자로 적어 주십시오');
    await pool.execute('UPDATE admins SET pw_hash = ? WHERE id = ?', [await sec0.hashPassword(n), a.id]);
    await auth.endAllSessions('admin', a.id, req);
    await auth.audit('admin', a.id, 'admin.password.change', a.id, req);
    res.json({ ok: true });
  }));

  /* ---------- 관리자: 회원 목록 · 상세 · 승인 ---------- */
  app.get('/api/admin/members', needAdmin({ menu: '회원관리' }), wrap(async (req, res) => {
    const q = V.str(req.query.q, 60), size = Math.min(100, Math.max(1, +req.query.size || 20)), page = Math.max(1, +req.query.page || 1);
    const where = [], args = [];
    if (req.query.approved === 'N') where.push('approved = 0'); else if (req.query.approved === 'Y') where.push('approved = 1');
    if (req.query.left === 'Y') where.push('left_yn = 1'); else if (req.query.left !== 'ALL') where.push('left_yn = 0');
    if (q) {
      const ph = V.digits(q);
      where.push('(login_id LIKE ? OR name LIKE ? OR box = ? OR email LIKE ?' + (ph.length >= 9 ? ' OR phone_hmac = ?' : '') + ')');
      const like = '%' + q.replace(/[\\%_]/g, c => '\\' + c) + '%';
      args.push(like, like, q.toUpperCase(), like); if (ph.length >= 9) args.push(sec.hmac(ph));
    }
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const [[cnt]] = await pool.execute(`SELECT COUNT(*) n FROM members ${w}`, args);
    // LIMIT 은 정수로 검사한 값만 넣음(mysql2 execute 의 LIMIT 자리표시자 문제를 피함)
    const [rows] = await pool.execute(`SELECT ${M.COLS} FROM members ${w} ORDER BY joined_at DESC, id DESC LIMIT ${size | 0} OFFSET ${((page - 1) * size) | 0}`, args);
    res.json({ ok: true, total: cnt.n, page, size, members: rows.map(r => M.toPW(r, { admin: true })) });
  }));
  app.get('/api/admin/members/:id', needAdmin({ menu: '회원관리' }), wrap(async (req, res) => {
    const r = await M.byId(V.str(req.params.id, 40));
    if (!r) return fail(res, 404, '회원 없음');
    const reveal = req.query.reveal === '1';
    if (reveal && req.admin.role !== '대표') return fail(res, 403, '개인정보 전체 보기는 대표 계정만 할 수 있습니다');
    if (reveal) await auth.audit('admin', req.admin.id, 'admin.member.reveal', r.id, req);
    const m = M.toPW(r, { admin: true, reveal }); m.coupons = await M.coupons(r.id);
    res.json({ ok: true, member: m });
  }));
  /* 승인·미승인 (관리자 회원 수정 팝업의 「승인여부」 = PW.updateMember(id, {approved}) 와 같음) */
  app.post('/api/admin/members/:id/approve', needAdmin({ menu: '회원관리' }), wrap(async (req, res) => {
    const id = V.str(req.params.id, 40), on = (req.body || {}).approved !== false;
    const [r] = await pool.execute('UPDATE members SET approved = ?, approved_at = IF(? = 1, NOW(), approved_at), approved_by = ? WHERE id = ?', [on ? 1 : 0, on ? 1 : 0, req.admin.name, id]);
    if (!r.affectedRows) return fail(res, 404, '회원 없음');
    if (!on) await auth.endAllSessions('member', id);   // 미승인으로 돌리면 들어와 있던 로그인도 끊음
    await auth.audit('admin', req.admin.id, on ? 'admin.member.approve' : 'admin.member.unapprove', id, req);
    // 승인 알림(문자)은 2단계에서 notify 서버로 — 지금은 보내지 않음
    await engine.touch();
    res.json({ ok: true, approved: on });
  }));
  /* 가입 승인제 켜기·끄기 (PW.setJoinApprove) */
  app.get('/api/admin/settings/join-approve', needAdmin({ menu: '회원관리' }), wrap(async (req, res) => res.json({ ok: true, on: (await getSetting('joinApprove', false)) === true })));
  app.put('/api/admin/settings/join-approve', needAdmin({ menu: '환경설정' }), wrap(async (req, res) => {
    const on = (req.body || {}).on === true;
    await setSetting('joinApprove', on, req.admin.name);
    await auth.audit('admin', req.admin.id, 'admin.setting.joinApprove', 'joinApprove', req, { on });
    await engine.touch();
    res.json({ ok: true, on });
  }));

  /* ---------- 2단계: 업무 함수(주문·돈·상태) ---------- */
  mountPw(app, { pool, auth, engine, wrap, fail, slow, cfg });
  /* ---------- 3단계(b3): 찾기·본인 확인·관리자 계정·사진 파일·카드 결제 자리·보고서 ---------- */
  mountExtra(app, { cfg, pool, sec, auth, engine, outbox, wrap, fail, slow, needAdmin, M });
  /* ---------- 통장 거래내역: 은행 조회 API(키가 없으면 미연결로만) ---------- */
  app.locals.engine = engine;
  app.locals.bank = mountBank(app, { engine, wrap, fail, needAdmin, auth, env: cfg.env || process.env });
  /* ---------- 자동구매 일꾼(대표님 PC 의 tools/buyer — 구매 작업 가져가기·결과 보고). 토큰은 환경변수 BUYER_TOKEN ---------- */
  mountBuyer(app, { engine, wrap, fail, auth, slow, pool, env: cfg.env || process.env });
  /* ---------- 접속 통계(관리자 > 통계관리 > 접속 통계) ---------- */
  visits.mountAdmin({ needAdmin, wrap, fail });
  app.locals.visits = visits;
  /* ---------- 주문 자동처리: 오픈마켓 연동 키·주문 수집·발송처리(MARKET_LIVE=1 일 때만 마켓과 통신) ---------- */
  app.locals.market = mountMarket(app, { cfg, pool, sec, auth, engine, wrap, fail, slow, needAdmin, M, env: cfg.marketEnv || process.env, pcccCheck: cfg.pcccCheck });

  /* ---------- 끝 ---------- */
  app.use((req, res) => fail(res, 404, '없는 주소입니다'));
  app.use((err, req, res, next) => {   // eslint-disable-line no-unused-vars
    if (err && err.type === 'entity.parse.failed') return fail(res, 400, '요청 형식이 맞지 않습니다');
    if (err && err.type === 'entity.too.large') return fail(res, 413, '보낸 자료가 너무 큽니다');
    const ref = crypto.randomBytes(4).toString('hex');
    console.error('[api error]', ref, err && err.code, err && err.message);   // 요청 본문(비밀번호·개인정보)은 남기지 않음
    fail(res, 500, '서버에서 처리하지 못했습니다. 잠시 뒤 다시 해 주십시오 (오류 ' + ref + ')');
  });

  app.locals.pool = pool;
  app.locals.engine = engine;
  app.locals.outbox = outbox;
  return app;
}

module.exports = { createApp, t16 };
