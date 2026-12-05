/* 1단계 API 실제 시험: 진짜 MySQL(mysql-memory-server 가 내려받아 임시로 띄움) + API 서버를 띄워 HTTP 로 부름
   실행: npm test   (비밀 키는 이 실행 동안만 메모리에서 무작위로 만듦 — 파일에 남지 않음. 끝나면 DB 를 지움) */
'use strict';
const crypto = require('crypto');
const { createDB } = require('mysql-memory-server');
const { migrate } = require('../scripts/migrate');
const { createApp } = require('../src/app');
const { makePool } = require('../src/db');
const { hashPassword, makeCipher } = require('../src/secure');

const results = [];
function check(name, cond, info) {
  results.push({ name, ok: !!cond });
  console.log((cond ? '  통과 ' : '  실패 ') + name + (info !== undefined ? '  → ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''));
}

/* 브라우저처럼 쿠키를 들고 다니는 손님 */
function client(base, origin) {
  const jar = {};
  let lastSetCookie = [];
  async function call(method, path, body, headers) {
    const h = Object.assign({}, headers || {});
    if (origin) h.Origin = origin;
    const ck = Object.keys(jar).map(k => k + '=' + jar[k]).join('; ');
    if (ck) h.Cookie = ck;
    if (body !== undefined && !h['Content-Type']) h['Content-Type'] = 'application/json';
    const r = await fetch(base + path, { method, headers: h, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
    lastSetCookie = r.headers.getSetCookie();
    for (const c of lastSetCookie) { const [kv, ...attrs] = c.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i).trim(), v = kv.slice(i + 1).trim(); if (/max-age=0/i.test(attrs.join(';')) || !v) delete jar[k]; else jar[k] = v; }
    let j = null; try { j = await r.json(); } catch (e) { j = null; }
    return { status: r.status, body: j, headers: r.headers };
  }
  return { get: p => call('GET', p), post: (p, b, h) => call('POST', p, b === undefined ? {} : b, h), put: (p, b) => call('PUT', p, b), raw: call, jar, setCookies: () => lastSetCookie };
}

/* shared/api.js 를 브라우저 비슷한 칸(vm)에서 불러옴. 서버 모드는 쿠키 통을 가진 fetch 를 넣어 줌. local=true 면 공용 store 까지 불러 지금처럼 */
function adapterCtx(apiBase, local) {
  const vm = require('vm'), fs = require('fs'), path = require('path');
  const mem = {}, sess = {}, jar = {};
  const ls = s => ({ getItem: k => (k in s ? s[k] : null), setItem: (k, v) => { s[k] = String(v); }, removeItem: k => { delete s[k]; } });
  async function jarFetch(url, opt) {
    opt = Object.assign({}, opt); opt.headers = Object.assign({ Origin: 'https://postwing.co.kr' }, opt.headers || {});
    const ck = Object.keys(jar).filter(k => jar[k]).map(k => k + '=' + jar[k]).join('; '); if (ck) opt.headers.Cookie = ck;
    delete opt.credentials;
    const r = await fetch(url, opt);
    for (const c of r.headers.getSetCookie()) { const kv = c.split(';')[0], i = kv.indexOf('='); jar[kv.slice(0, i)] = /max-age=0/i.test(c) ? undefined : kv.slice(i + 1); }
    return r;
  }
  const ctx = { console, localStorage: ls(mem), sessionStorage: ls(sess), fetch: jarFetch, AbortController, setTimeout, clearTimeout, Promise, JSON, Date, Math };
  ctx.window = ctx; vm.createContext(ctx);
  const sh = path.join(__dirname, '..', '..', '..', 'shared');
  if (local) for (const f of ['store.js', 'store.order.js', 'store.member.js', 'store.notify.js', 'store.setup.js', 'store.site.js']) vm.runInContext(fs.readFileSync(path.join(sh, f), 'utf8'), ctx, { filename: f });
  else vm.runInContext('var PW = window.PW = {};', ctx);
  if (apiBase) ctx.PW.API_BASE = apiBase;
  vm.runInContext(fs.readFileSync(path.join(sh, 'api.js'), 'utf8'), ctx, { filename: 'api.js' });
  ctx.jar = jar;
  return ctx;
}

const person = (o) => Object.assign({
  kind: 'person', loginId: 'kimminji01', pw: 'Secret#123', pw2: 'Secret#123', name: '김민지', nameEn: 'kim minji', phone: '010-2381-4402', email: 'Minji@Example.com',
  pccc: 'p230011223344', zip: '04001', addr: '서울 마포구 월드컵북로 12, 302호', smsOk: true, kakaoOk: true, shops: ['taobao', '1688'], agreeTerms: true, agreePrivacy: true
}, o || {});
const biz = (o) => Object.assign({
  kind: 'biz', loginId: 'monotrade', pw: 'BizPass!77', name: '모노트레이드', nameEn: 'MONO TRADE', phone: '010-5555-1212', email: 'biz@mono.example',
  bizNo: '123-45-67890', manager: '박담당', managerPhone: '010-7777-8888', ceo: '이대표', bizName: '(주)모노트레이드', bizType: '도소매', bizItem: '생활용품',
  zip: '06236', addr: '서울 강남구 테헤란로 1, 10층', smsOk: false, shops: ['1688'], agreeTerms: 'Y', agreePrivacy: 'Y'
}, o || {});

(async () => {
  const t0 = Date.now();
  console.log('MySQL 임시 서버를 띄웁니다…');
  const mdb = await createDB({ logLevel: 'ERROR' });
  let server, pool;
  try {
    const dbc = { host: '127.0.0.1', port: mdb.port, user: mdb.username, password: '', database: mdb.dbName, connectionLimit: 5 };
    pool = makePool(dbc);
    const [[ver]] = await pool.query('SELECT VERSION() v');
    console.log('MySQL ' + ver.v + ' (포트 ' + mdb.port + ')');
    await migrate(dbc, m => console.log('  ' + m));

    const rnd = () => crypto.randomBytes(32);
    const cfg = { db: dbc, encKey: rnd(), hmacKey: rnd(), sessionKey: rnd(), cookieSecure: true, cookieDomain: '', trustProxy: false,
      origins: ['https://postwing.co.kr', 'https://www.postwing.co.kr'], allowLocalhost: true, memberHours: 12, adminHours: 8,
      loginMaxFail: 5, loginIpMaxFail: 30, loginWindowMin: 15, checkPerMin: 100, registerPerMin: 100 };
    const app = createApp(cfg, pool);
    server = await new Promise(ok => { const s = app.listen(0, '127.0.0.1', () => ok(s)); });
    const base = 'http://127.0.0.1:' + server.address().port;
    const sec = makeCipher(cfg);

    // 시험용 관리자 3명(대표·CS·작업자) — 비밀번호는 이 실행 동안만
    const apw = 'Adm!n-' + crypto.randomBytes(6).toString('hex');
    for (const [id, login, name, role] of [['ad1', 'admin', '관리자', '대표'], ['ad4', 'cs1', 'CS담당', 'CS'], ['ad2', 'wangfang', '王芳', '작업자']])
      await pool.execute('INSERT INTO admins (id, login_id, pw_hash, name, role, center_ids, use_yn, created_at) VALUES (?,?,?,?,?,JSON_ARRAY(),1,NOW())', [id, login, await hashPassword(apw), name, role]);
    // 회원가입 쿠폰 1종(사용 중)
    await pool.execute("INSERT INTO coupon_defs (id, name, src, kind, value, qty, days, use_yn, target, created_at) VALUES ('ev_signup','신규 가입 쿠폰','SIGNUP','FIXED',3000,2,60,'Y',JSON_OBJECT('type','new'),NOW())");

    console.log('\n[1] 상태·아이디 중복 확인');
    const A = client(base);
    let r = await A.get('/api/health'); check('서버·DB 살아 있음', r.status === 200 && r.body.ok, r.body);
    r = await A.get('/api/members/check-id?loginId=kimminji01'); check('새 아이디는 사용 가능', r.body.ok && r.body.available, r.body);
    r = await A.get('/api/members/check-id?loginId=Ab!'); check('아이디 모양 틀리면 거절', !r.body.ok && /영문 소문자/.test(r.body.why), r.body.why);

    console.log('\n[2] 개인 회원가입 → 사서함 발급 · 자동 로그인 · 쿠키');
    r = await A.post('/api/members/register', person());
    const m1 = r.body && r.body.member;
    check('가입 201 · 사서함 PW1001', r.status === 201 && m1 && m1.box === 'PW1001', m1 && { box: m1.box, id: m1.id });
    check('칸 정리: 아이디·영문이름 대문자·이메일 소문자·통관부호 대문자', m1 && m1.loginId === 'kimminji01' && m1.nameEn === 'KIM MINJI' && m1.email === 'minji@example.com', m1 && { nameEn: m1.nameEn, email: m1.email });
    check('화면에는 가린 값', m1 && m1.phone === '010-****-4402' && m1.pccc === 'P********3344' && /\*\*\*$/.test(m1.addr), m1 && { phone: m1.phone, pccc: m1.pccc, addr: m1.addr });
    check('PW.register 와 같은 칸(grade·balance·point·joined·approved·addrBook·inquiries·smsOk)', m1 && m1.grade === 1 && m1.balance === 0 && m1.point === 0 && /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(m1.joined) && m1.approved === true && Array.isArray(m1.addrBook) && m1.smsOk === true);
    check('가입 쿠폰 2장 자동 발급(SIGNUP)', m1 && m1.coupons.length === 2 && m1.coupons[0].value === 3000, m1 && m1.coupons.map(c => c.name + ' ' + c.expires));
    const sc = A.setCookies().join(' | ');
    check('세션 쿠키 HttpOnly · Secure · SameSite=Lax', /pw_sid=/.test(sc) && /HttpOnly/.test(sc) && /Secure/.test(sc) && /SameSite=Lax/.test(sc), sc.replace(/pw_sid=[^;]+/, 'pw_sid=…'));
    r = await A.get('/api/me'); check('내 정보(/api/me) — 로그인된 상태', r.status === 200 && r.body.member.id === m1.id, r.body.member && r.body.member.loginId);
    r = await A.get('/api/me/private'); check('본인 양식용 원래 값(/api/me/private)', r.body.member.phone === '010-2381-4402' && r.body.member.pccc === 'P230011223344', { phone: r.body.member.phone, pccc: r.body.member.pccc });

    console.log('\n[3] 중복 · 입력 검사 (registerWhy 와 같은 문구)');
    const B = client(base);
    r = await B.post('/api/members/register', person({ phone: '010-9999-0000', email: 'other@x.com' })); check('같은 아이디 → 409', r.status === 409 && r.body.why === '이미 사용 중인 아이디입니다' && r.body.field === 'loginId', r.body.why);
    r = await B.post('/api/members/register', person({ loginId: 'another1', phone: '01023814402', email: 'other@x.com' })); check('같은 휴대폰(모양 달라도) → 409', r.status === 409 && r.body.why === '이미 가입된 휴대폰 번호입니다', r.body.why);
    r = await B.post('/api/members/register', person({ loginId: 'another1', phone: '010-9999-0000', email: 'MINJI@example.com' })); check('같은 이메일(대소문자 달라도) → 409', r.status === 409 && r.body.why === '이미 가입된 이메일입니다', r.body.why);
    r = await B.post('/api/members/check', { loginId: 'another1', phone: '010 2381 4402' }); check('가입 전 확인(/api/members/check)', !r.body.ok && r.body.field === 'phone', r.body);
    r = await B.post('/api/members/register', person({ loginId: 'another1', pccc: 'P12345' })); check('통관부호 모양 틀림 → 400', r.status === 400 && r.body.field === 'pccc', r.body.why);
    r = await B.post('/api/members/register', person({ loginId: 'another1', pw: '12 345', pw2: '12 345' })); check('비밀번호 규칙(PW.pwWhy) → 400', r.status === 400 && r.body.why === '비밀번호에 빈칸을 넣을 수 없습니다', r.body.why);
    r = await B.post('/api/members/register', person({ loginId: 'another1', agreeTerms: false })); check('필수 약관 동의 없으면 → 400', r.status === 400 && r.body.field === 'agree', r.body.why);
    r = await B.post('/api/members/register', biz({ bizNo: '1234567890' })); check('사업자번호 모양 틀림 → 400', r.status === 400 && r.body.field === 'bizNo', r.body.why);

    console.log('\n[4] 사업자 회원가입 (대표자명·상호·업태·종목·담당자)');
    r = await B.post('/api/members/register', biz());
    const m2 = r.body && r.body.member;
    check('사업자 가입 201 · 사서함 PW1002', r.status === 201 && m2.box === 'PW1002' && m2.kind === 'biz', m2 && m2.box);
    check('대표자명·상호·업태·종목·담당자 저장', m2 && m2.ceo === '이대표' && m2.bizName === '(주)모노트레이드' && m2.bizType === '도소매' && m2.bizItem === '생활용품' && m2.manager === '박담당' && m2.bizNo === '123-45-67890' && m2.managerPhone === '010-****-8888', m2 && { ceo: m2.ceo, bizName: m2.bizName, bizType: m2.bizType, bizItem: m2.bizItem });
    check('문자 수신 거부 → 카카오·이메일도 따라감(PW.register 와 같음)', m2 && m2.smsOk === false && m2.kakaoOk === false && m2.emailOk === false);

    console.log('\n[5] 로그아웃 · 로그인 · 틀린 비밀번호 제한');
    r = await A.post('/api/auth/logout'); check('로그아웃', r.body.ok);
    r = await A.get('/api/me'); check('로그아웃 뒤 내 정보 → 401', r.status === 401, r.body.why);
    r = await A.post('/api/auth/login', { loginId: 'KimMinji01', pw: 'Secret#123' }); check('로그인(아이디 대소문자 무관) 성공', r.status === 200 && r.body.member.id === m1.id && /^\d{4}-/.test(r.body.member.lastLogin), r.body.member && r.body.member.lastLogin);
    r = await A.get('/api/me'); check('로그인 뒤 내 정보', r.status === 200);
    r = await A.post('/api/auth/login', { loginId: 'nobody99', pw: 'whatever1' }); check('없는 아이디 → 같은 문구 401', r.status === 401 && r.body.why === '아이디 또는 비번이 틀립니다', r.body.why);
    const C = client(base);
    const fails = [];
    for (let i = 0; i < 5; i++) { r = await C.post('/api/auth/login', { loginId: 'monotrade', pw: 'wrong-' + i }); fails.push(r.status); }
    check('틀린 비밀번호 5번 → 모두 401', fails.every(s => s === 401), fails);
    r = await C.post('/api/auth/login', { loginId: 'monotrade', pw: 'BizPass!77' }); check('6번째는 맞는 비밀번호도 429 로 막음', r.status === 429 && /15분/.test(r.body.why), r.body.why);
    const [[la]] = await pool.query("SELECT COUNT(*) n FROM login_attempts WHERE login_id='monotrade' AND ok=0"); check('실패 기록 DB 에 5줄', la.n === 5, la.n);

    console.log('\n[6] 비밀번호 변경');
    r = await A.post('/api/me/password', { oldPw: 'nope-nope', newPw: 'NewSecret#9' }); check('현재 비밀번호 틀림 → 400', r.status === 400 && r.body.why === '현재 비밀번호가 맞지 않습니다', r.body.why);
    r = await A.post('/api/me/password', { oldPw: 'Secret#123', newPw: 'abc' }); check('새 비밀번호 규칙 → 400', r.status === 400 && /^새 비밀번호는 6~20자/.test(r.body.why), r.body.why);
    r = await A.post('/api/me/password', { oldPw: 'Secret#123', newPw: 'NewSecret#9' }); check('비밀번호 변경 성공', r.body.ok);
    const D = client(base);
    r = await D.post('/api/auth/login', { loginId: 'kimminji01', pw: 'Secret#123' }); check('옛 비밀번호로는 로그인 안 됨', r.status === 401);
    r = await D.post('/api/auth/login', { loginId: 'kimminji01', pw: 'NewSecret#9' }); check('새 비밀번호로 로그인', r.status === 200);

    console.log('\n[7] 관리자 로그인 · 권한');
    const AD = client(base), CS = client(base), WK = client(base);
    r = await AD.post('/api/admin/login', { loginId: 'admin', pw: 'wrong-password' }); check('관리자 틀린 비밀번호 → 401', r.status === 401, r.body.why);
    r = await AD.post('/api/admin/login', { loginId: 'admin', pw: apw }); check('대표 로그인 · 권한 전부(*)', r.status === 200 && r.body.admin.role === '대표' && r.body.perms[0] === '*', r.body.perms);
    r = await CS.post('/api/admin/login', { loginId: 'cs1', pw: apw }); check('CS 로그인 · 권한 6메뉴', r.status === 200 && r.body.perms.includes('회원관리') && !r.body.perms.includes('환경설정'), r.body.perms);
    r = await WK.post('/api/admin/login', { loginId: 'wangfang', pw: apw });
    r = await WK.get('/api/admin/members'); check('작업자는 회원 목록 403', r.status === 403, r.body.why);
    r = await A.get('/api/admin/members'); check('고객 쿠키로 관리자 길 → 401', r.status === 401, r.body.why);
    r = await AD.get('/api/admin/me'); check('관리자 내 정보', r.body.ok && r.body.admin.loginId === 'admin');

    console.log('\n[8] 가입 승인제 (setJoinApprove)');
    r = await CS.raw('PUT', '/api/admin/settings/join-approve', { on: true }); check('CS 는 승인제 켜기 403(환경설정 권한 없음)', r.status === 403, r.body.why);
    r = await AD.put('/api/admin/settings/join-approve', { on: true }); check('대표가 승인제 켬', r.body.ok && r.body.on === true);
    const E = client(base);
    r = await E.post('/api/members/register', person({ loginId: 'waituser1', phone: '010-3333-4444', email: 'wait@x.com' }));
    const m3 = r.body.member;
    check('승인제: 미승인으로 가입 · 자동 로그인 없음 · 쿠키 없음', r.status === 201 && m3.approved === false && r.body.loggedIn === false && !E.jar.pw_sid, { approved: m3.approved, loggedIn: r.body.loggedIn });
    r = await E.post('/api/auth/login', { loginId: 'waituser1', pw: 'Secret#123' }); check('미승인 로그인 → 「승인되지 않은 계정입니다」', r.status === 403 && r.body.why === '승인되지 않은 계정입니다', r.body.why);
    r = await CS.get('/api/admin/members?approved=N'); check('관리자 목록(미승인만)에 보임', r.body.ok && r.body.members.some(x => x.id === m3.id) && r.body.members.every(x => x.approved === false), { total: r.body.total });
    r = await CS.get('/api/admin/members?q=' + encodeURIComponent('010-3333-4444')); check('휴대폰으로 회원 찾기(암호화돼도 HMAC 으로)', r.body.total === 1 && r.body.members[0].id === m3.id, r.body.total);
    r = await CS.post('/api/admin/members/' + m3.id + '/approve', { approved: true }); check('CS 가 승인', r.body.ok && r.body.approved === true);
    r = await E.post('/api/auth/login', { loginId: 'waituser1', pw: 'Secret#123' }); check('승인 뒤 로그인 성공', r.status === 200);
    r = await CS.post('/api/admin/members/' + m3.id + '/approve', { approved: false }); r = await E.get('/api/me'); check('미승인으로 되돌리면 로그인도 끊김', r.status === 401);
    await AD.put('/api/admin/settings/join-approve', { on: false });
    r = await AD.get('/api/admin/settings/join-approve'); check('승인제 끔', r.body.on === false);

    console.log('\n[9] 관리자 회원 상세 · 개인정보 열람');
    r = await CS.get('/api/admin/members/' + m1.id); check('상세는 가린 값 + 관리자 칸', r.body.member.phone === '010-****-4402' && r.body.member.memo === '' && r.body.member.coupons.length === 2, r.body.member.phone);
    r = await CS.get('/api/admin/members/' + m1.id + '?reveal=1'); check('CS 의 전체 보기 → 403', r.status === 403, r.body.why);
    r = await AD.get('/api/admin/members/' + m1.id + '?reveal=1'); check('대표 전체 보기 → 원래 값', r.body.member.pccc === 'P230011223344', r.body.member.pccc);
    const [[au]] = await pool.query("SELECT COUNT(*) n FROM audit_log WHERE action='admin.member.reveal' AND target=?", [m1.id]); check('전체 보기는 감사 기록에 남음', au.n === 1, au.n);
    r = await AD.get('/api/admin/members/nope'); check('없는 회원 → 404', r.status === 404);

    console.log('\n[10] 저장 상태 — DB 를 직접 읽어 평문이 없는지');
    const [[row]] = await pool.query('SELECT * FROM members WHERE id = ?', [m1.id]);
    const dump = Object.values(row).map(v => Buffer.isBuffer(v) ? v.toString('latin1') + v.toString('utf8') : String(v)).join('|');
    const plains = ['010-2381-4402', '01023814402', 'P230011223344', '월드컵북로', 'NewSecret#9', 'Secret#123'];
    check('회원 줄 어디에도 휴대폰·통관부호·주소·비밀번호 평문 없음', plains.every(p => !dump.includes(p)), plains.filter(p => dump.includes(p)));
    check('비밀번호는 argon2id 해시', /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/.test(row.pw_hash), row.pw_hash.slice(0, 32) + '…');
    check('암호문 모양: 판1 + IV12 + 태그16 + 본문', row.phone_enc[0] === 1 && row.phone_enc.length === 29 + Buffer.byteLength('010-2381-4402'), 'phone_enc ' + row.phone_enc.length + '바이트, 앞 ' + row.phone_enc.subarray(0, 8).toString('hex'));
    check('같은 키로 풀면 원래 값(AES-256-GCM)', sec.dec(row.pccc_enc, 'members.pccc') === 'P230011223344');
    let swapped = false; try { sec.dec(row.phone_enc, 'members.pccc'); } catch (e) { swapped = true; }
    check('다른 칸 이름(AAD)으로는 안 풀림', swapped);
    const wrong = makeCipher({ encKey: crypto.randomBytes(32), hmacKey: cfg.hmacKey, sessionKey: cfg.sessionKey }); let wk = false; try { wrong.dec(row.pccc_enc, 'members.pccc'); } catch (e) { wk = true; }
    check('다른 키로는 안 풀림', wk);
    const [[ss]] = await pool.query("SELECT COUNT(*) n, MAX(LENGTH(token_hash)) len FROM sessions WHERE actor_type='member' AND actor_id=?", [m1.id]);
    const [[sraw]] = await pool.query('SELECT COUNT(*) n FROM sessions WHERE token_hash = ?', [Buffer.from(A.jar.pw_sid || 'x')]);
    check('세션 표에는 토큰의 HMAC(32바이트)만 · 쿠키 값 그대로는 없음', ss.len === 32 && sraw.n === 0, ss);
    const [[bx]] = await pool.query("SELECT val FROM seq WHERE name='box'"); check('사서함 번호 이어 매김(seq.box)', Number(bx.val) === 1003, bx.val);

    console.log('\n[11] 바깥 요청 막기 (CORS · CSRF · 주입)');
    r = await fetch(base + '/api/auth/login', { method: 'OPTIONS', headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' } }); check('모르는 곳의 사전 요청(OPTIONS) → 403', r.status === 403);
    r = await fetch(base + '/api/auth/login', { method: 'OPTIONS', headers: { Origin: 'https://postwing.co.kr', 'Access-Control-Request-Method': 'POST' } }); check('postwing.co.kr 사전 요청 → 204 + 허용 머리글', r.status === 204 && r.headers.get('access-control-allow-origin') === 'https://postwing.co.kr' && r.headers.get('access-control-allow-credentials') === 'true');
    const EV = client(base, 'https://evil.example'); r = await EV.post('/api/auth/login', { loginId: 'kimminji01', pw: 'NewSecret#9' }); check('모르는 곳에서 온 로그인 → 403', r.status === 403, r.body.why);
    r = await A.raw('POST', '/api/auth/logout', 'a=1', { 'Content-Type': 'application/x-www-form-urlencoded' }); check('JSON 이 아닌 폼 전송(CSRF 꼴) → 415', r.status === 415, r.body.why);
    r = await A.raw('POST', '/api/auth/login', '{bad json', {}); check('깨진 JSON → 400', r.status === 400, r.body.why);
    r = await B.post('/api/auth/login', { loginId: "' OR 1=1 -- ", pw: "' OR '1'='1" }); check('SQL 주입 꼴 아이디 → 그냥 401', r.status === 401);
    r = await CS.get('/api/admin/members?q=' + encodeURIComponent("%' OR 1=1 -- ")); check('SQL 주입 꼴 검색어 → 0건(오류 없음)', r.status === 200 && r.body.total === 0, r.body.total);
    const [[cnt]] = await pool.query('SELECT COUNT(*) n FROM members'); check('회원 수 그대로 3명', cnt.n === 3, cnt.n);
    r = await A.get('/api/me'); check('보안 머리글(nosniff · no-store · HSTS)', r.headers.get('x-content-type-options') === 'nosniff' && r.headers.get('cache-control') === 'no-store' && /max-age/.test(r.headers.get('strict-transport-security') || ''));

    console.log('\n[12] 화면 어댑터 shared/api.js — 서버 모드(PW.API_BASE)');
    const srvCtx = adapterCtx(base);
    const PWs = srvCtx.PW;
    check('API_BASE 있으면 서버 모드', PWs.api.mode() === 'server');
    let ar = await PWs.api.checkId('adapter01'); check('PW.api.checkId', ar.ok && ar.available, ar);
    let aw = await PWs.api.registerWhy({ loginId: 'adapter01', phone: '010-2381-4402' }); check('PW.api.registerWhy → 까닭 글', aw === '이미 가입된 휴대폰 번호입니다', aw);
    let am = await PWs.api.register(person({ loginId: 'adapter01', phone: '010-1212-3434', email: 'ad@x.com', agreeTerms: undefined, agreePrivacy: undefined }));
    check('PW.api.register → 회원 객체(PW.register 꼴)', am && am.box === 'PW1004' && am.loginId === 'adapter01' && am.approved === true && 'addrBook' in am, am && am.box);
    let am2 = await PWs.api.register(person({ loginId: 'adapter01', phone: '010-1212-9999', email: 'ad2@x.com' })); check('PW.api.register 실패 → null + why', am2 === null && PWs.api.register.why === '이미 사용 중인 아이디입니다', PWs.api.register.why);
    let me = await PWs.api.me(); check('가입 직후 PW.api.me (쿠키 세션)', me && me.loginId === 'adapter01' && PWs.api.meCached().loginId === 'adapter01');
    await PWs.api.logout(); me = await PWs.api.me(); check('PW.api.logout 뒤 me → null', me === null && PWs.api.meCached() === null);
    let lg = await PWs.api.login('adapter01', 'wrong-pw'); check('PW.api.login 틀림 → null + why', lg === null && PWs.api.login.why === '아이디 또는 비번이 틀립니다', PWs.api.login.why);
    lg = await PWs.api.login('adapter01', 'Secret#123'); check('PW.api.login 성공 → 회원', lg && lg.id === am.id);
    let cp = await PWs.api.changePassword('Secret#123', 'Change#456'); check('PW.api.changePassword', cp.ok, cp);
    let pv = await PWs.api.mePrivate(); check('PW.api.mePrivate → 원래 값', pv && pv.phone === '010-1212-3434');
    let al = await PWs.api.admin.login('admin', apw); check('PW.api.admin.login', al.ok && al.perms[0] === '*');
    let ja = await PWs.api.admin.setJoinApprove(true); check('PW.api.admin.setJoinApprove(true)', ja.ok && ja.on);
    srvCtx.jar.pw_sid = undefined;
    let wm = await PWs.api.register(person({ loginId: 'adapter02', phone: '010-5656-7878', email: 'ad3@x.com' }));
    let wl = await PWs.api.login('adapter02', 'Secret#123'); check('승인제: PW.api.login → null, code NOT_APPROVED', wm && wm.approved === false && wl === null && PWs.api.login.code === 'NOT_APPROVED', PWs.api.login.why);
    let ap = await PWs.api.admin.approve(wm.id, true); wl = await PWs.api.login('adapter02', 'Secret#123'); check('PW.api.admin.approve → 로그인 됨', ap.ok && wl && wl.id === wm.id);
    let ml = await PWs.api.admin.members({ q: 'adapter' }); check('PW.api.admin.members', ml.ok && ml.total === 2, ml.total);
    await PWs.api.admin.setJoinApprove(false);
    const off = adapterCtx('http://127.0.0.1:1'); off.PW.API_BASE = 'http://127.0.0.1:1';
    let ol = await off.PW.api.login('x', 'y'); check('서버가 꺼져 있으면 null + 연결 안내', ol === null && /연결하지 못했습니다/.test(off.PW.api.login.why), off.PW.api.login.why);

    console.log('\n[13] 화면 어댑터 shared/api.js — 로컬 모드(지금처럼 localStorage)');
    const loc = adapterCtx('', true), PL = loc.PW;
    check('API_BASE 없으면 로컬 모드', PL.api.mode() === 'local');
    let lm = await PL.api.register({ loginId: 'localuser1', pw: 'Local#123', name: '로컬', nameEn: 'LOCAL', phone: '010-4545-6767', email: 'l@x.com', kind: 'person', pccc: 'P111122223333', zip: '04001', addr: '서울' });
    check('로컬 PW.api.register = PW.register 결과(같은 객체)', lm && PL.member(lm.id) === lm && /^PW\d+$/.test(lm.box), lm && lm.box);
    let ld = await PL.api.register({ loginId: 'localuser1', phone: '010-0000-0001', email: 'z@x.com' }); check('로컬 중복 → null + why', ld === null && PL.api.register.why === '이미 사용 중인 아이디입니다', PL.api.register.why);
    let ll = await PL.api.login('localuser1', 'bad'); check('로컬 PW.api.login 틀림 → null + PW.login.why', ll === null && PL.api.login.why === '아이디 또는 비번이 틀립니다');
    ll = await PL.api.login('localuser1', 'Local#123'); check('로컬 PW.api.login 성공 → PW.me 와 같은 회원', ll && (await PL.api.me()).id === lm.id);

    const pass = results.filter(x => x.ok).length;
    console.log(`\n결과: 통과 ${pass}/${results.length}  (${((Date.now() - t0) / 1000).toFixed(1)}초)`);
    process.exitCode = pass === results.length ? 0 : 1;
  } catch (e) {
    console.error('시험 중단:', e);
    process.exitCode = 1;
  } finally {
    if (server) await new Promise(ok => server.close(ok));
    if (pool) await pool.end();
    await mdb.stop();
    console.log('MySQL 임시 서버를 닫고 지웠습니다');
  }
})();
