/* 3단계(b3) 서버 시험: 2단계 보고서 "아직 서버로 안 옮긴 것" 을 채운 길들 — 진짜 MySQL + API + 쿠키를 든 손님 여럿
   [1] 관리자 자료 개인정보 가리기·[보기](대표·감사)·등급별 수취인 값·가린 값으로 저장해도 원래 값 유지
   [2] 두 관리자가 같은 주문을 고칠 때 덮어쓰지 않고 409
   [3] 로그아웃 상태 공개 배송 조회 · 노데이터 송장 찾기(목록은 끝 4자리)
   [4] 아이디 찾기 · 비밀번호 다시 설정(모의 문자 → 서버 기록) · 본인 확인 번호
   [5] 관리자 계정(대표만) · 작업자 등급 · 관리자 화면에서 회원 비밀번호 바꾸기 · 권한표를 스스로 넓히기 거부
   [6] 가입 쿠폰(관리자 쿠폰관리 정의 → 가입 → /api/me 쿠폰) · 가입 알림
   [7] 알림 바깥 발송 연결 자리(가짜 notify 서버) · 연결 없으면 모의
   [8] 보고서 표(payments·ledger·charges·orders) = 엔진 자료 · 보고서 길
   [9] 사진 파일 올리기·내려받기 · 형식 거부 · [10] 요청 횟수 제한 · 카드 결제 자리(501) · 세금계산서 자료 고객 몫 · gzip
   실행: node test/flow3.js   (npm test 에 포함) */
'use strict';
const crypto = require('crypto');
const http = require('http');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { createDB } = require('mysql-memory-server');
const { migrate } = require('../scripts/migrate');
const { createApp } = require('../src/app');
const { makePool } = require('../src/db');
const { hashPassword } = require('../src/secure');

const results = [];
function check(name, cond, info) {
  results.push({ name, ok: !!cond });
  console.log((cond ? '  통과 ' : '  실패 ') + name + (info !== undefined ? '  → ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 220) : ''));
}
function client(base) {
  const jar = {};
  async function call(method, p, body, extra) {
    const h = Object.assign({ Origin: 'https://postwing.co.kr' }, extra || {});
    const ck = Object.keys(jar).map(k => k + '=' + jar[k]).join('; '); if (ck) h.Cookie = ck;
    if (body !== undefined) h['Content-Type'] = 'application/json';
    const r = await fetch(base() + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of r.headers.getSetCookie()) { const [kv, ...attrs] = c.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i).trim(), v = kv.slice(i + 1).trim(); if (/max-age=0/i.test(attrs.join(';')) || !v) delete jar[k]; else jar[k] = v; }
    const buf = Buffer.from(await r.arrayBuffer());
    let j = null; try { j = JSON.parse(buf.toString('utf8')); } catch (e) { j = null; }
    return { status: r.status, body: j, raw: buf, headers: r.headers };
  }
  return {
    get: (p, h) => call('GET', p, undefined, h), post: (p, b) => call('POST', p, b === undefined ? {} : b), put: (p, b) => call('PUT', p, b), del: p => call('DELETE', p, {}),
    state: scope => call('GET', '/api/pw/state?scope=' + (scope || 'member')).then(r => r.body),
    fn: (scope, fn, ...args) => call('POST', '/api/pw/call', { scope, fn, args }),
    fnx: (scope, fn, args, extra) => call('POST', '/api/pw/call', Object.assign({ scope, fn, args }, extra)),
    save: (scope, items, kv) => call('POST', '/api/pw/save', { scope, items, kv })
  };
}
const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
const person = o => Object.assign({ pw: 'Flow#2026', name: '김셋째', nameEn: 'KIM THIRD', phone: '010-7171-8282', email: 'b3a@example.com', kind: 'person', pccc: 'P987654321098', zip: '04001',
  addr: '서울 마포구 월드컵북로 77, 1203호', smsOk: true, agreeTerms: true, agreePrivacy: true }, o);

(async () => {
  const t0 = Date.now();
  console.log('MySQL 임시 서버를 띄웁니다…');
  const mdb = await createDB({ logLevel: 'ERROR' });
  const filesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pwfiles-'));
  // 가짜 발송 서버(server/notify 의 /send 꼴) — 실제 문자·알림톡은 나가지 않음
  const sent = [];
  const fake = http.createServer((req, res) => { let b = ''; req.on('data', d => { b += d; }); req.on('end', () => { sent.push({ token: req.headers['x-notify-token'], body: JSON.parse(b || '{}') }); res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ ok: true, channel: '문자', kind: 'SMS', msgId: 'FAKE' + sent.length })); }); });
  await new Promise(ok => fake.listen(0, '127.0.0.1', ok));
  let pool, server;
  const dbc = { host: '127.0.0.1', port: mdb.port, user: mdb.username, password: '', database: mdb.dbName, connectionLimit: 5 };
  const rnd = () => crypto.randomBytes(32);
  const cfg = { db: dbc, encKey: rnd(), hmacKey: rnd(), sessionKey: rnd(), cookieSecure: true, cookieDomain: '', trustProxy: false, origins: ['https://postwing.co.kr'], allowLocalhost: true,
    memberHours: 12, adminHours: 8, loginMaxFail: 5, loginIpMaxFail: 30, loginWindowMin: 15, checkPerMin: 100, registerPerMin: 100, findPerMin: 40, pwPerMin: 2000, filesDir, siteUrl: 'https://postwing.co.kr',
    notifyUrl: '', notifyToken: '' };
  let port = 0;
  const base = () => 'http://127.0.0.1:' + port;
  async function start(extra) {
    pool = makePool(dbc);
    const app = createApp(Object.assign({}, cfg, extra || {}), pool);
    server = await new Promise(ok => { const s = app.listen(port, '127.0.0.1', () => ok(s)); });
    port = server.address().port;
    return app;
  }
  async function stop() { await new Promise(ok => server.close(ok)); await pool.end(); server = null; pool = null; }
  const wait = ms => new Promise(ok => setTimeout(ok, ms));
  try {
    await migrate(dbc, () => {});
    let app = await start();
    const apw = 'Adm!n-' + crypto.randomBytes(6).toString('hex');
    for (const [id, login, name, role] of [['ad1', 'admin', '대표님', '대표'], ['ad2', 'admin2', '김관리', '대표'], ['ad4', 'cs1', 'CS담당', 'CS']])
      await pool.execute('INSERT INTO admins (id, login_id, pw_hash, name, role, center_ids, use_yn, created_at) VALUES (?,?,?,?,?,JSON_ARRAY(),1,NOW())', [id, login, await hashPassword(apw), name, role]);
    const C = client(base), C2 = client(base), AD = client(base), AD2 = client(base), CS = client(base), G = client(base), WK = client(base);
    await AD.post('/api/admin/login', { loginId: 'admin', pw: apw }); await AD2.post('/api/admin/login', { loginId: 'admin2', pw: apw }); await CS.post('/api/admin/login', { loginId: 'cs1', pw: apw });

    console.log('\n[6] 가입 쿠폰: 관리자 쿠폰관리 정의 → 가입 → 고객 쿠폰');
    let r = await AD.fn('admin', 'addCouponDef', { name: '가입 3천원', src: 'SIGNUP', kind: 'FIXED', value: 3000, qty: 2, days: 30, use: 'Y' });
    const defId = r.body.result && r.body.result.def && r.body.result.def.id;
    check('관리자 쿠폰관리에서 가입 쿠폰 정의(엔진)', r.body.ok && defId, defId);
    r = await C.post('/api/members/register', person({ loginId: 'b3kim01' }));
    const mid = r.body.member.id;
    check('가입 → 그 정의로 쿠폰 2장(1단계 /api/me 쿠폰)', r.status === 201 && r.body.member.coupons.length === 2 && r.body.member.coupons[0].defId === defId, r.body.member.coupons.map(c => c.name));
    let Cs = await C.state('member');
    check('엔진 자료(고객 화면)에도 쿠폰 2장', Cs.db.members[0].coupons.length === 2, Cs.db.members[0].coupons.length);
    let A = await AD.state('admin');
    const def = A.db.coupons.find(c => c.id === defId);
    check('관리자 쿠폰 정의의 발급 수·명단이 늘어남', def && def.issuedCount === 2 && def.issuedTo[mid], def && def.issuedCount);
    check('가입 알림(JOIN)이 알림 기록에 남음(연결 없음 → 모의)', A.db.notices.some(n => n.memberId === mid && n.code === 'JOIN' && n.state === '모의'), A.db.notices.filter(n => n.memberId === mid).map(n => n.code + ':' + n.state));
    r = await C.fn('member', 'useCoupon', mid, Cs.db.members[0].coupons[0].id, 'X');   // 주문 없는 사용(거부돼도 됨) — 아래에서 실제 사용
    r = await C2.post('/api/members/register', person({ loginId: 'b3lee02', phone: '010-6262-7373', email: 'b3b@example.com', name: '이넷째', pccc: 'P111122223333' }));
    const mid2 = r.body.member.id;

    console.log('\n[1] 관리자 자료 개인정보 가리기');
    const draft = { type: 'delivery', centerId: 'WH', methodId: 'SEA', autoPay: false, centerMemo: '',
      receiver: { kind: 'person', nameKo: '김셋째', nameEn: 'KIM THIRD', phone: '010-7171-8282', pccc: 'P987654321098', zip: '04001', addr: '서울 마포구 월드컵북로 77, 1203호', memo: '' },
      items: [{ shop: 'Taobao', tracking: 'B3TRK7700112233', carrier: '中通(ZTO)', name: '수납 바구니', nameEn: 'Storage basket', category: '생활용품', qty: 2, price: 30 }], addons: [] };
    r = await C.fn('member', 'createOrder', draft, true); const oid = r.body.result;
    check('고객 신청서 접수', r.body.ok && /^PW/.test(oid), oid);
    A = await AD.state('admin');
    let am = A.db.members.find(m => m.id === mid), ao = A.db.orders.find(o => o.id === oid);
    check('관리자(대표) 자료: 회원 휴대폰·통관부호·주소 가림', am.phone === '010-****-8282' && am.pccc === 'P********1098' && /\*\*\*$/.test(am.addr) && am.piiMasked, [am.phone, am.pccc, am.addr]);
    const rawJson = JSON.stringify(A.db.members);
    check('관리자 회원 자료 어디에도 원래 휴대폰·통관부호 없음', !rawJson.includes('7171-8282') && !rawJson.includes('P987654321098') && !rawJson.includes('1203호'));
    check('대표: 주문 수취인 연락처·주소·통관부호는 원래 값(운송장·통관 서류용)', ao.receiver.phone === '010-7171-8282' && ao.receiver.pccc === 'P987654321098' && ao.receiver.addr.includes('1203호'), A.who.pii);
    r = await CS.get('/api/admin/members/' + mid + '?reveal=1');
    check('CS 가 [개인정보 보기] → 403', r.status === 403, r.body.why);
    r = await AD.get('/api/admin/members/' + mid + '?reveal=1');
    const [[au]] = await pool.query("SELECT COUNT(*) n FROM audit_log WHERE action = 'admin.member.reveal' AND target = ?", [mid]);
    check('대표 [보기] → 원래 값 + 감사 기록', r.body.member.phone === '010-7171-8282' && r.body.member.pccc === 'P987654321098' && Number(au.n) === 1, au.n);
    // 회원정보 수정 팝업처럼: 가린 통관부호·주소를 그대로 두고 이름만 바꿔 저장 → 원래 값 유지
    r = await AD.fn('admin', 'updateMember', mid, { name: '김셋째수정', pccc: am.pccc, addr: am.addr, zip: am.zip }, '대표님');
    r = await AD.get('/api/admin/members/' + mid + '?reveal=1');
    check('가린 값을 그대로 돌려보낸 수정 → 원래 통관부호·주소 유지, 이름만 바뀜', r.body.member.name === '김셋째수정' && r.body.member.pccc === 'P987654321098' && r.body.member.addr.includes('1203호'), [r.body.member.name, r.body.member.pccc]);
    // 화면이 직접 고친 회원 줄(PW.save) — 메모만 바꿈. 가린 휴대폰이 실려 와도 원래 값 유지
    A = await AD.state('admin'); am = A.db.members.find(m => m.id === mid);
    r = await AD.save('admin', [{ coll: 'members', id: mid, row: Object.assign({}, am, { memo: 'VIP' }), prev: fnv(JSON.stringify(am)) }]);
    const rv = (await AD.get('/api/admin/members/' + mid + '?reveal=1')).body.member;
    check('직접 저장(메모)도 원래 휴대폰 유지', r.body.ok && rv.memo === 'VIP' && rv.phone === '010-7171-8282', [r.body.why, rv.phone]);
    Cs = await C.state('member');
    check('고객 본인 자료는 원래 값(본인 양식 채우기)', Cs.db.members[0].phone === '010-7171-8282' && !Cs.db.members[0].piiMasked);

    console.log('\n[5] 관리자 계정 · 작업자 등급');
    r = await CS.post('/api/admin/admins', { loginId: 'wk1', name: '王芳', role: '작업자', pw: 'Worker#2026x' });
    check('CS 는 관리자 계정을 못 만듦 → 403', r.status === 403, r.body.why);
    r = await AD.post('/api/admin/admins', { loginId: 'wk1', name: '王芳', role: '작업자', centerIds: ['WH'], pw: 'Worker#2026x' });
    const wkId = r.body.admin && r.body.admin.id;
    check('대표가 작업자 계정 만듦(서버 admins 표)', r.status === 201 && wkId, r.body.why);
    A = await AD.state('admin');
    check('관리자 자료의 관리자 목록 = 서버 계정(가짜 관리자 없음)', A.db.admins.some(a => a.loginId === 'wk1' && a.role === '작업자') && !A.db.admins.some(a => a.pwh), A.db.admins.map(a => a.loginId));
    r = await AD.fn('admin', 'rowSave', 'admins', { loginId: 'hack', name: 'x', role: '대표' });
    check('화면 함수로 관리자 계정 만들기 → 403(서버 계정 길로만)', r.status === 403, r.body.why);
    r = await WK.post('/api/admin/login', { loginId: 'wk1', pw: 'Worker#2026x' });
    let W = await WK.state('admin');
    check('작업자 로그인 · 담당 센터', r.body.ok && W.who.role === '작업자' && W.who.centerIds[0] === 'WH', W.who.centerIds);
    const wo = W.db.orders.find(o => o.id === oid);
    check('작업자: 수취인 연락처는 원래 값, 통관부호는 가림', wo.receiver.phone === '010-7171-8282' && wo.receiver.pccc === 'P********1098', [wo.receiver.phone, wo.receiver.pccc]);
    r = await WK.fn('admin', 'scanInbound', { tracking: 'B3TRK7700112233', weight: 1.1, worker: '王芳' });
    check('작업자 입고 스캔', r.body.ok && r.body.result && r.body.result.kind === 'order', r.body.result && r.body.result.kind);
    r = await WK.fn('admin', 'adjustDeposit', mid, 1000000, '작업자 충전', 'CHARGE');
    check('작업자가 예치금 지급 → 403', r.status === 403, r.body.why);
    // 권한표를 스스로 넓히기
    A = await CS.state('admin');
    r = await CS.save('admin', [], [{ k: 'settings', v: Object.assign({}, A.db.settings, { rolePerms: Object.assign({}, A.db.settings.rolePerms, { CS: ['대행종합관리', '환경설정', '회원관리'] }) }), prev: fnv(JSON.stringify(A.db.settings)) }]);
    check('CS 가 설정 저장으로 자기 등급 메뉴 권한 넓히기 → 403', r.status === 403, r.body.why);
    // 관리자 화면에서 회원 비밀번호 바꾸기
    r = await AD.fn('admin', 'updateMember', mid2, { pw: 'NewPw#77' }, '대표님');
    const L2 = client(base); r = await L2.post('/api/auth/login', { loginId: 'b3lee02', pw: 'NewPw#77' });
    check('관리자 「비밀번호변경」→ 회원이 새 비밀번호로 로그인', r.body.ok, r.body.why);
    r = await C2.get('/api/me'); check('바꾼 뒤 그 회원의 옛 로그인은 끊김', r.status === 401);
    r = await AD.put('/api/admin/admins/' + wkId, { name: '王芳', role: '작업자', use: false });
    r = await WK.state('admin'); check('사용 중지한 작업자 → 관리자 자료 못 받음', r.who.kind === 'guest');

    console.log('\n[2] 두 관리자가 같은 주문을 동시에 고침');
    A = await AD.state('admin'); const A2 = await AD2.state('admin');
    const fp1 = fnv(JSON.stringify(A.db.orders.find(o => o.id === oid)));
    r = await AD2.fnx('admin', 'setAdminMemo', [oid, '2번 관리자 메모', '김관리'], { seen: { ['orders:' + oid]: fnv(JSON.stringify(A2.db.orders.find(o => o.id === oid))) } });
    check('2번 관리자 먼저 저장', r.body.ok, r.body.why);
    r = await AD.fnx('admin', 'setAdminMemo', [oid, '1번 관리자 메모(옛 화면)', '대표님'], { seen: { ['orders:' + oid]: fp1 } });
    check('1번 관리자(옛 자료) 저장 → 409 · 덮어쓰지 않음', r.status === 409 && r.body.conflict, r.body.why);
    A = await AD.state('admin');
    check('주문 메모는 2번 관리자 것 그대로', A.db.orders.find(o => o.id === oid).adminMemo === '2번 관리자 메모', A.db.orders.find(o => o.id === oid).adminMemo);
    r = await AD.fnx('admin', 'setAdminMemo', [oid, '1번 관리자 메모(새로 받은 뒤)', '대표님'], { seen: { ['orders:' + oid]: fnv(JSON.stringify(A.db.orders.find(o => o.id === oid))) } });
    check('새로 받은 뒤 다시 저장 → 됨', r.body.ok, r.body.why);
    const [[cf]] = await pool.query("SELECT COUNT(*) n FROM audit_log WHERE action = 'pw.call.conflict'"); check('충돌은 감사 기록에 남음', Number(cf.n) >= 1);

    console.log('\n[3] 공개 배송 조회 · 노데이터');
    r = await G.get('/api/pw/lookup?q=B3TRK7700112233');
    const hit = r.body.hit;
    check('로그아웃 상태: 중국 송장으로 단계만(센터 도착)', hit && hit.kind === 'order' && !!hit.order.status && hit.order.id === '' && ['CENTER', 'ARRIVED'].includes(hit.order.items[0].state) && hit.order.items[0].tracking === 'B3TRK7700112233', hit && [hit.order.status, hit.order.items[0].state]);
    const hj = JSON.stringify(hit);
    check('공개 조회 답에 이름·연락처·주소·통관부호·상품명 없음', !/김셋째|7171|월드컵|P98765|수납/.test(hj), hj.slice(0, 160));
    r = await G.get('/api/pw/lookup?q=' + oid); check('주문번호로는 남의 주문 내용 없음', r.body.hit && r.body.hit.order && r.body.hit.order.status === '' && !r.body.hit.order.items.length);
    r = await G.get('/api/pw/lookup?q=NOPE123456789'); check('없는 번호 → hit 없음', r.body.ok && r.body.hit === null);
    r = await AD.fn('admin', 'scanInbound', { tracking: 'ND3B0000555777', weight: 0.5, worker: '王芳' });
    check('노데이터 입고(주인 없는 송장)', r.body.ok && r.body.result && r.body.result.kind === 'nodata', r.body.result && r.body.result.kind);
    Cs = await C.state('member'); const ndv = Cs.db.nodata.find(n => /5777$/.test(n.tracking));
    check('고객 노데이터 목록: 송장은 끝 4자리만', ndv && ndv.tracking === '****5777', ndv && ndv.tracking);
    r = await C.get('/api/pw/nodata-find?trk=ND3B0000555777'); check('송장 전체 번호로 찾기 → 그 줄 id', r.body.id === ndv.id, r.body.id);
    r = await G.get('/api/pw/lookup?q=ND3B0000555777'); check('공개 조회: 노데이터 화물 표시(id 없음)', r.body.hit && r.body.hit.kind === 'nodata' && !r.body.hit.nodata.id);
    r = await C.save('member', [{ coll: 'nodata', id: ndv.id, row: Object.assign({}, ndv, { claim: { memberId: mid, orderId: '', at: '' } }), prev: fnv(JSON.stringify(ndv)) }]);
    A = await AD.state('admin'); const nda = A.db.nodata.find(n => n.id === ndv.id);
    check('"내 화물입니다" 신청 → 서버 송장 전체 번호 그대로(가린 값으로 안 바뀜)', r.body.ok && nda.claim && nda.claim.memberId === mid && nda.tracking === 'ND3B0000555777', [r.body.why, nda.tracking]);

    console.log('\n[4] 아이디·비밀번호 찾기 · 본인 확인 번호(모의 — 실제 문자 없음)');
    const ob = app.locals.outbox;
    r = await G.post('/api/auth/find-id', { name: '김셋째수정', phone: '01071718282' });
    check('아이디 찾기 → 가린 아이디 · 모의(보내지 않음)', r.body.ok && r.body.masked === 'b3*****' && r.body.mock === true && r.body.sent === false, r.body);
    let rec = await ob.last('FIND_ID', '01071718282');
    check('서버 기록(outbox MOCK)에 전체 아이디 글', rec && rec.state === 'MOCK' && rec.body.includes('b3kim01'), rec && rec.state);
    r = await G.post('/api/auth/find-id', { name: '없는사람', phone: '01000000000' }); check('틀린 이름·번호 → 404', r.status === 404, r.body.why);
    r = await G.post('/api/auth/pw-reset', { loginId: 'b3kim01', phone: '010-0000-0000' });
    check('비밀번호 다시 설정: 틀린 번호도 맞을 때와 같은 답(가입 여부 안 드러남) · 문자 기록 없음', r.status === 200 && r.body.ok && r.body.mock === true && !('token' in r.body) && !(await ob.last('RESET_PW', '01000000000')), r.body);
    r = await G.post('/api/auth/pw-reset', { loginId: 'b3kim01', phone: '010-7171-8282' });
    check('비밀번호 다시 설정 요청 → 토큰은 화면에 안 줌', r.body.ok && !('token' in r.body) && r.body.mock, r.body);
    rec = await ob.last('RESET_PW', '01071718282'); const token = (/reset=([A-Za-z0-9_-]+)/.exec(rec.body) || [])[1];
    check('모의 문자(서버 기록)에 10분 주소', !!token && rec.body.startsWith('[포스트윙]'));
    r = await G.post('/api/auth/pw-reset/apply', { token, newPw: 'Reset#2026' }); check('그 주소로 새 비밀번호', r.body.ok && r.body.loginId === 'b3kim01', r.body.why);
    r = await G.post('/api/auth/pw-reset/apply', { token, newPw: 'Reset#2027' }); check('같은 주소 두 번 → 거부', r.status === 400, r.body.why);
    r = await client(base).post('/api/auth/login', { loginId: 'b3kim01', pw: 'Flow#2026' }); check('옛 비밀번호 로그인 거부', r.status === 401);
    r = await C.post('/api/auth/login', { loginId: 'b3kim01', pw: 'Reset#2026' }); check('새 비밀번호 로그인', r.body.ok);
    r = await G.post('/api/auth/code', { phone: '010-9999-0001' }); rec = await ob.last('AUTH', '01099990001'); const code = (/(\d{6})/.exec(rec.body) || [])[1];
    check('본인 확인 번호 → 모의 기록', r.body.ok && r.body.mock && !!code);
    r = await G.post('/api/auth/code/check', { phone: '01099990001', code: code === '000000' ? '111111' : '000000' }); check('틀린 번호 → 거부', r.status === 400);
    r = await G.post('/api/auth/code/check', { phone: '01099990001', code }); check('맞는 번호 → 됨', r.body.ok);

    console.log('\n[8] 보고서 표 · 돈 흐름');
    await AD.fn('admin', 'adjustDeposit', mid, 50000, '시험 충전', 'CHARGE');
    await AD.fn('admin', 'startPack', oid, '王芳');
    await AD.fn('admin', 'confirmInbound', oid, { rack: 'A-001' }, '대표님');   // 9차: 입고완료 전에는 배송비를 청구할 수 없음(앞에서 센터도착까지 스캔한 상품을 입고완료로)
    r = await AD.fn('admin', 'addCharge', oid, { type: 'SHIP', boxes: [{ w: 1.2, l: 30, wd: 20, h: 10 }], actor: '대표님' });
    Cs = await C.state('member'); const co = Cs.db.orders.find(o => o.id === oid);
    r = await C.fn('member', 'pay', oid, { method: 'deposit' }); check('고객 예치금 결제', r.body.ok && r.body.result && r.body.result.ok, r.body.result);
    A = await AD.state('admin');
    const [[sp]] = await pool.query('SELECT COALESCE(SUM(amount),0) s, COUNT(*) n FROM payments');
    const [[sl]] = await pool.query('SELECT COALESCE(SUM(amount),0) s, COUNT(*) n FROM ledger');
    const engPay = A.db.payments.reduce((s, p) => s + p.amount, 0), engLed = A.db.ledger.reduce((s, l) => s + l.amount, 0);
    check('payments 표 합계 = 엔진 결제 합계', Number(sp.s) === engPay && Number(sp.n) === A.db.payments.length, { sql: Number(sp.s), eng: engPay });
    check('ledger 표 합계 = 엔진 장부 합계', Number(sl.s) === engLed && Number(sl.n) === A.db.ledger.length, { sql: Number(sl.s), eng: engLed });
    const [[so]] = await pool.query('SELECT status FROM orders WHERE id = ?', [oid]); const [[sc]] = await pool.query("SELECT COUNT(*) n, SUM(amount) s FROM charges WHERE order_id = ? AND state = 'PAID'", [oid]);
    check('orders·charges 표 = 엔진(결제완료·청구액)', so.status === 'PAID' && Number(sc.s) === co.charges.reduce((s, c) => s + c.amount, 0), { st: so.status, s: Number(sc.s) });
    r = await AD.get('/api/admin/reports/money'); check('보고서 길(/api/admin/reports/money)', r.body.ok && r.body.payments.some(p => p.method === 'deposit' && p.amount === engPay) && r.body.projErr === 0, r.body.payments);
    r = await (client(base)).get('/api/admin/reports/money'); check('보고서 길: 로그인 없으면 401', r.status === 401);

    console.log('\n[9] 세금계산서 자료 · 사진 파일 · gzip · 카드 결제 자리');
    await C.fn('member', 'updateOrder', oid, { taxInvoice: { req: true, email: 'b3a@example.com', done: false, doneAt: '' } }, '회원');
    A = await AD.state('admin'); const payId = A.db.payments.find(p => p.orderId === oid || (p.orderIds || []).includes(oid)).id;
    r = await AD.fn('admin', 'setTaxDoc', [payId], 'DONE', '대표님', 'CASH');
    Cs = await C.state('member'); const C2s = await C2.state('member');
    check('세금계산서 발행 기록: 고객은 자기 결제 건만', Array.isArray(Cs.db.taxDocs) && Cs.db.taxDocs.some(d => d.payId === payId && d.state === 'DONE') && !(C2s.db.taxDocs || []).length, Cs.db.taxDocs);
    const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(2000)]);
    r = await C.post('/api/files', { data: 'data:image/jpeg;base64,' + jpg.toString('base64') });
    const furl = r.body.url;
    check('사진 올리기 → 주소', r.status === 201 && /^\/api\/files\/f[0-9a-f]{32}$/.test(furl), furl);
    r = await AD.get(furl); check('관리자가 그 사진 받기(같은 바이트)', r.status === 200 && Buffer.compare(r.raw, jpg) === 0 && r.headers.get('content-type') === 'image/jpeg');
    r = await G.get(furl); check('로그인 없이 → 401', r.status === 401);
    const onDisk = fs.readdirSync(filesDir).map(f => fs.readFileSync(path.join(filesDir, f)));
    check('디스크의 파일은 암호화(원본 바이트 없음)', onDisk.length === 1 && !onDisk[0].includes(jpg.subarray(4, 40)));
    r = await C.post('/api/files', { data: 'data:image/png;base64,' + jpg.toString('base64') }); check('형식과 내용이 다름 → 415', r.status === 415, r.body.why);
    r = await AD.get('/api/pw/state?scope=admin', { 'Accept-Encoding': 'gzip' }); check('관리자 자료 gzip 전송', r.status === 200 && r.headers.get('content-encoding') === 'gzip');
    r = await C.post('/api/pay/card/ready', {}); check('카드 결제 → 501 운영 연결 필요', r.status === 501 && /PG/.test(r.body.why), r.body.why);

    console.log('\n[7] 알림 바깥 발송 연결 자리');
    A = await AD.state('admin');
    check('연결 없음: 주문 알림은 모의(보내지 않음)', A.db.notices.filter(n => n.orderId === oid).every(n => n.state === '모의' || n.state === '보내지 않음'), A.db.notices.filter(n => n.orderId === oid).map(n => n.state).join(','));
    await stop(); port = 0;
    app = await start({ notifyUrl: 'http://127.0.0.1:' + fake.address().port, notifyToken: 'tok-' + crypto.randomBytes(4).toString('hex') });
    await AD.fn('admin', 'addSmsPoint', 10000, '시험 충전', '대표님', '');
    r = await AD.fn('admin', 'scanOut', oid, { krTracking: '684000333444', krCarrier: 'CJ대한통운', worker: '王芳' });
    r = await AD.fn('admin', 'shipOut', oid, '대표님'); check('출고 처리', r.body.ok);
    for (let i = 0; i < 30 && !sent.length; i++) await wait(100);
    await wait(300);
    A = await AD.state('admin'); const outN = A.db.notices.filter(n => n.orderId === oid && n.state === '발송');
    check('연결 있음: 출고 알림이 발송 서버로(가짜) · 상태 발송', sent.length >= 1 && sent[0].body.to === '01071718282' && outN.length >= 1, { sent: sent.length, st: A.db.notices.filter(n => n.orderId === oid).map(n => n.code + ':' + n.state).slice(-3) });
    check('발송 서버에 토큰·글자(대행사 키·발신번호 없음)', sent[0].token && sent[0].body.text && !('from' in sent[0].body) && !('provider' in sent[0].body));
    check('관리자 알림 기록의 받는 번호는 가림', outN[0] && outN[0].to === '010-****-8282', outN[0] && outN[0].to);

    console.log('\n[10] 요청 횟수 제한');
    let got429 = false; for (let i = 0; i < 45; i++) { const x = await G.get('/api/pw/lookup?q=ZZ' + i + 'ABCDE'); if (x.status === 429) { got429 = true; break; } }
    check('공개 조회를 1분에 너무 많이 → 429', got429);

    const pass = results.filter(x => x.ok).length;
    console.log(`\n3단계(b3) 서버 시험: 통과 ${pass}/${results.length}  (${((Date.now() - t0) / 1000).toFixed(1)}초)`);
    process.exitCode = pass === results.length ? 0 : 1;
  } catch (e) {
    console.error('시험 중단:', e);
    process.exitCode = 1;
  } finally {
    if (server) await stop().catch(() => {});
    fake.close();
    await mdb.stop();
    fs.rmSync(filesDir, { recursive: true, force: true });
    console.log('MySQL 임시 서버를 닫고 지웠습니다');
  }
})();
