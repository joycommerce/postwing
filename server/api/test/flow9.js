/* 9차 서버 보안 시험(GPT 검수 8건 중 고친 것): 비밀글 함수 결과 · 파일 접근 · 환불 직접 저장 · 관리자 직접 저장 메뉴 권한·주문 상태 · 감사 기록
   실행: node test/flow9.js   (npm test 에 포함) */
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
  let pool, server;
  const dbc = { host: '127.0.0.1', port: mdb.port, user: mdb.username, password: '', database: mdb.dbName, connectionLimit: 5 };
  const rnd = () => crypto.randomBytes(32);
  const cfg = { db: dbc, encKey: rnd(), hmacKey: rnd(), sessionKey: rnd(), cookieSecure: true, cookieDomain: '', trustProxy: false, origins: ['https://postwing.co.kr'], allowLocalhost: true,
    memberHours: 12, adminHours: 8, loginMaxFail: 5, loginIpMaxFail: 30, loginWindowMin: 15, checkPerMin: 100, registerPerMin: 100, findPerMin: 40, pwPerMin: 2000, filesDir, siteUrl: 'https://postwing.co.kr',
    notifyUrl: '', notifyToken: '' };
  let port = 0;
  const base = () => 'http://127.0.0.1:' + port;
  try {
    await migrate(dbc, () => {});
    pool = makePool(dbc);
    const app = createApp(cfg, pool);
    server = await new Promise(ok => { const s = app.listen(0, '127.0.0.1', () => ok(s)); }); port = server.address().port;
    const apw = 'Adm!n-' + crypto.randomBytes(6).toString('hex');
    for (const [id, login, name, role] of [['ad1', 'admin', '대표님', '대표'], ['ad4', 'cs1', 'CS담당', 'CS'], ['ad5', 'wk1', '작업자', '작업자']])
      await pool.execute('INSERT INTO admins (id, login_id, pw_hash, name, role, center_ids, use_yn, created_at) VALUES (?,?,?,?,?,JSON_ARRAY(),1,NOW())', [id, login, await hashPassword(apw), name, role]);
    const A = client(base), B = client(base), G = client(base), AD = client(base), CS = client(base), WK = client(base);
    await AD.post('/api/admin/login', { loginId: 'admin', pw: apw }); await CS.post('/api/admin/login', { loginId: 'cs1', pw: apw }); await WK.post('/api/admin/login', { loginId: 'wk1', pw: apw });
    let r = await A.post('/api/members/register', person({ loginId: 'r9aaa01' })); const ma = r.body.member.id;
    r = await B.post('/api/members/register', person({ loginId: 'r9bbb02', phone: '010-6262-7373', email: 'r9b@example.com', name: '이비공', pccc: 'P111122223333' })); const mb = r.body.member.id;

    console.log('\n[1] 비밀글은 함수 결과로도 남에게 안 보임(viewPost)');
    const pid = 'p9secret1';
    let S = await AD.state('admin');
    r = await AD.save('admin', [{ coll: 'posts', id: pid, row: { id: pid, board: 'suggest', no: 1, title: 'B 의 비밀 제안', body: 'B 만 볼 내용', authorId: mb, memberId: mb, author: '이비공', views: 0, use: true, comments: [], created: '2026-12-05 10:00' } }]);
    check('준비: 관리자가 비밀 게시판 글(작성자 B) 저장', r.body.ok, r.body.why);
    r = await G.fn('member', 'viewPost', pid);
    check('손님 viewPost → 내용 없음', r.body.ok && !(r.body.result && JSON.stringify(r.body.result).includes('B 만 볼 내용')), r.body.result);
    r = await A.fn('member', 'viewPost', pid);
    check('다른 회원 A viewPost → 내용 없음', !JSON.stringify(r.body).includes('B 만 볼 내용'), r.body);
    r = await B.fn('member', 'viewPost', pid);
    check('작성자 B viewPost → 내용 보임', r.body.ok && JSON.stringify(r.body.result || '').includes('B 만 볼 내용'), r.body.why);

    console.log('\n[2] 파일: 남의 파일은 못 받음 · 내 주문에 걸린 관리자 사진은 받음');
    const png = 'data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]).toString('base64');
    r = await B.post('/api/files', { data: png }); const fb = r.body.id;
    check('준비: B 가 파일 올림', r.status === 201 && fb, r.body.why);
    r = await A.get('/api/files/' + fb); check('A 가 B 의 파일 → 404', r.status === 404, r.status);
    r = await B.get('/api/files/' + fb); check('B 는 자기 파일 받음', r.status === 200, r.status);
    r = await AD.get('/api/files/' + fb); check('관리자는 받음', r.status === 200, r.status);
    r = await AD.post('/api/files', { data: png }); const fa = r.body.id;
    const draft = { type: 'delivery', centerId: 'WH', methodId: 'SEA', autoPay: false, centerMemo: '',
      receiver: { kind: 'person', nameKo: '김셋째', nameEn: 'KIM THIRD', phone: '010-7171-8282', pccc: 'P987654321098', zip: '04001', addr: '서울 마포구 월드컵북로 77, 1203호', memo: '' },
      items: [{ shop: 'Taobao', tracking: 'R9TRK0001', carrier: '中通(ZTO)', name: '수납 바구니', nameEn: 'Storage basket', category: '생활용품', qty: 2, price: 30 }], addons: [] };
    r = await A.fn('member', 'createOrder', draft, true); const oid = r.body.result;
    // 12/7: 같은 트래킹번호로 두 번째 신청서 → 서버가 거부(내 주문은 번호 안내, 남의 주문은 번호 숨김)
    r = await A.fn('member', 'createOrder', draft, true);
    check('같은 트래킹번호 두 번째 신청 → 거부(내 주문 번호 안내)', !r.body.ok && /이미 등록된 트래킹번호/.test(r.body.why || '') && (r.body.why || '').includes(oid), r.body.why);
    r = await B.fn('member', 'createOrder', Object.assign({}, draft, { items: [Object.assign({}, draft.items[0], { tracking: 'r9trk-0001' })] }), true);
    check('남이 같은 트래킹번호(대소문자·하이픈 달라도) → 거부, 남의 주문번호 숨김', !r.body.ok && /다른 주문 건/.test(r.body.why || '') && !(r.body.why || '').includes(oid), r.body.why);
    r = await AD.fn('admin', 'scanInbound', { tracking: 'R9TRK0001', weight: 1.1, worker: '관리자', photos: ['/api/files/' + fa] });
    S = await AD.state('admin'); let ao = S.db.orders.find(o => o.id === oid);
    if (!JSON.stringify(ao).includes(fa)) { ao.items[0].photos = ['/api/files/' + fa]; r = await AD.save('admin', [{ coll: 'orders', id: oid, row: ao, prev: fnv(JSON.stringify(S.db.orders.find(o => o.id === oid))) }]); }
    r = await A.get('/api/files/' + fa); check('A 는 자기 주문에 걸린 관리자 사진 받음', r.status === 200, r.status);
    r = await B.get('/api/files/' + fa); check('B 는 남의 주문 사진 → 404', r.status === 404, r.status);

    console.log('\n[3] 환불 신청 직접 만들기 거부 · 기능으로는 잔액 차감');
    await AD.fn('admin', 'adjustDeposit', ma, 50000, '시험 충전', 'CHARGE');
    r = await A.save('member', [{ coll: 'refundReqs', id: 'rf_fake', row: { id: 'rf_fake', memberId: ma, amount: 10000, bank: '은행', account: '1', holder: 'A', state: 'WAIT' } }]);
    check('고객 직접 저장으로 환불 신청 → 거부', !r.body.ok && /환불 신청 기능/.test(r.body.why || ''), r.body.why);
    r = await A.fn('member', 'requestRefund', ma, 10000, { bank: '국민', account: '123', holder: '김' });
    let Sa = await A.state('member');
    check('환불 신청 기능 → 잔액 40,000 · 신청 1건', r.body.ok && Sa.db.members[0].balance === 40000 && (Sa.db.refundReqs || []).length === 1, [Sa.db.members[0].balance, (Sa.db.refundReqs || []).length]);

    console.log('\n[4] 관리자 직접 저장: 메뉴 권한 · 주문 상태');
    S = await WK.state('admin');
    const wm = (S.db.members || []).find(m => m.id === ma);
    r = await WK.save('admin', [{ coll: 'members', id: ma, row: Object.assign({}, wm, { memo: '작업자가 고침' }), prev: fnv(JSON.stringify(wm)) }]);
    check('작업자(대행종합관리·랙관리)가 회원 줄 직접 저장 → 허용(members 는 대행종합관리 포함)', r.body.ok, r.body.why);
    const cp = (S.db.coupons || [])[0];
    if (cp) { r = await WK.save('admin', [{ coll: 'coupons', id: cp.id, row: Object.assign({}, cp, { name: '작업자 쿠폰' }), prev: fnv(JSON.stringify(cp)) }]);
      check('작업자가 쿠폰 정의 직접 저장 → 거부(쿠폰관리 권한 없음)', !r.body.ok && /메뉴 권한/.test(r.body.why || ''), r.body.why); }
    const bn = (S.db.banners || [])[0];
    if (bn) { r = await CS.save('admin', [{ coll: 'banners', id: bn.id, row: Object.assign({}, bn, { title: 'x' }), prev: fnv(JSON.stringify(bn)) }]);
      const cps = (await CS.get('/api/admin/me')).body.perms || [];
      check('홈페이지관리 권한 없는 CS 가 배너 직접 저장 → 거부', cps.includes('홈페이지관리') ? true : (!r.body.ok && /메뉴 권한/.test(r.body.why || '')), [cps, r.body.why]); }
    // 12/7 운영 QA: 함수(siteSave)로도 메뉴 밖 묶음(배너·페이지)은 못 고침 · 게시판 글은 됨 · 발송 연동은 환경설정만
    { const cps = (await CS.get('/api/admin/me')).body.perms || [];
      r = await CS.fn('admin', 'siteSave', 'banners', { title: 'CS 배너', use: false });
      const r2 = await CS.fn('admin', 'siteSave', 'posts', { board: 'notice', title: 'CS 공지', content: 'x' });
      check('게시판관리 CS 가 siteSave 로 배너 만들기 → 거부 · 공지 글은 허용', cps.includes('홈페이지관리') || (r.status === 403 && /메뉴 권한/.test(r.body.why || '') && r2.status === 200), [cps, r.status, r.body.why, r2.status]);
      r = await CS.fn('admin', 'saveNotifyApi', { provider: '없음', endpoint: 'https://evil.example' });
      check('SMS관리 CS 가 발송 연동 주소 바꾸기 → 거부(환경설정만)', cps.includes('환경설정') || (r.status === 403 && /환경설정/.test(r.body.why || '')), [r.status, r.body.why]); }
    // 12/7 운영 QA: 관리자 1:1문의 글쓰기는 서버 함수로(회원 줄 직접 저장 충돌 없이)
    r = await CS.fn('admin', 'addInquiry', ma, { title: 'PW 관리자 문의', text: '관리자가 대신 쓴 문의' });
    { const q = ((((await A.state('member')).db.members || []).find(m => m.id === ma) || {}).inquiries || []).find(x => x.title === 'PW 관리자 문의');
      check('게시판관리 CS 가 회원 1:1문의 글쓰기(addInquiry) → 서버 저장 · 회원에게 보임', r.status === 200 && (r.body.result || {}).ok && !!q, [r.status, r.body.why]); }
    S = await AD.state('admin'); ao = S.db.orders.find(o => o.id === oid);
    r = await AD.save('admin', [{ coll: 'orders', id: oid, row: Object.assign({}, ao, { status: 'OUT_DONE' }), prev: fnv(JSON.stringify(ao)) }]);
    check('대표도 주문 상태를 직접 저장으로 못 바꿈', !r.body.ok && /상태/.test(r.body.why || ''), r.body.why);

    console.log('\n[6] s2 검수: 물려받은 함수 이름 · 설정 권한 · 회원 잔액 · 작업자 결제 · 번호표 · 입력 검사');
    for (const f of ['valueOf', 'constructor', 'toString', 'hasOwnProperty']) {
      r = await G.fn('member', f); const r2 = await A.fn('member', f); const r3 = await CS.fn('admin', f);
      check('함수 이름 ' + f + ' → 손님·고객·CS 모두 거부(자료 없음)', r.status >= 400 && r2.status >= 400 && r3.status >= 400 && r3.status < 500 && !JSON.stringify([r.body, r2.body, r3.body]).includes('7171-8282'), [r.status, r2.status, r3.status]);
    }
    S = await CS.state('admin'); const st = S.db.settings;
    r = await CS.save('admin', [], [{ k: 'settings', v: Object.assign({}, st, { banks: [], rates: [] }), prev: fnv(JSON.stringify(st)) }]);
    check('환경설정 권한 없는 CS 가 입금 계좌·요율 바꾸기 → 거부', !r.body.ok && /메뉴 권한/.test(r.body.why || ''), r.body.why);
    r = await CS.fn('admin', 'updateMember', mb, { balance: 8888888, point: 77777, loginId: 'csrenamed', memo: 'cs 메모' }, 'CS');
    let Sb = await B.state('member');
    check('updateMember 로 잔액·포인트·아이디는 안 바뀜', Sb.db.members[0].balance === 0 && !(Sb.db.members[0].point > 0) && Sb.db.members[0].loginId === 'r9bbb02', [Sb.db.members[0].balance, Sb.db.members[0].point, Sb.db.members[0].loginId]);
    r = await B.fn('member', 'createOrder', Object.assign({}, draft, { actor: '관리자', items: [Object.assign({}, draft.items[0], { tracking: 'R9TRK0002', state: 'ARRIVED', arrived: true, weight: 0.01, rack: 'A-1', inQty: 1 })] }), true);
    const ob = r.body.result; Sb = await B.state('member'); const obo = Sb.db.orders.find(o => o.id === ob);
    check('고객 신청서의 입고 칸(state·weight·rack)은 버림', obo && obo.items[0].state !== 'ARRIVED' && !obo.items[0].rack && !(obo.items[0].weight > 0), obo && [obo.items[0].state, obo.items[0].rack, obo.items[0].weight]);
    check('고객 신청서 기록의 담당자는 관리자가 아님', obo && !JSON.stringify(obo.log || []).includes('"관리자"'), obo && JSON.stringify(obo.log || []).slice(0, 200));
    await AD.fn('admin', 'scanInbound', { tracking: 'R9TRK0002', weight: 1.0, worker: '관리자' });
    await AD.fn('admin', 'addCharge', ob, { type: 'SHIP', boxes: [{ w: 1.0, l: 30, wd: 20, h: 10 }], actor: '관리자' });
    r = await WK.fn('admin', 'pay', ob, { method: 'bank', actor: '작업자' });
    check('작업자 결제 처리(pay) → 거부', r.status === 403, [r.status, r.body.why]);
    S = await WK.state('admin'); const sq = S.db.seq;
    r = await WK.save('admin', [], [{ k: 'seq', v: Object.assign({}, sq, { order: 0, box: 0 }), prev: fnv(JSON.stringify(sq)) }]);
    check('번호표 되돌리기 → 거부', !r.body.ok, r.body.why);
    r = await AD.fn('admin', 'adjustDeposit', mb, 'abc', '시험', 'ADJ'); const r4 = await AD.fn('admin', 'adjustDeposit', mb, 0.5, '시험', 'ADJ');
    Sb = await B.state('member');
    check('예치금 금액 문자·소수 → 거부(잔액 0 그대로 숫자)', Sb.db.members[0].balance === 0, [Sb.db.members[0].balance, r.body.result, r4.body.result]);
    r = await A.fn('member', 'requestDeposit', ma, 0.4, 'A', [], {}); const r5 = await A.fn('member', 'requestDeposit', ma, 1e15, 'A', [], {});
    check('입금 신청 0.4원·1000조 원 → 거부', !r.body.ok && !r5.body.ok, [r.body.why, r5.body.why]);
    r = await A.fn('member', 'requestRefund', ma, 0.5, { bank: '국민', account: '1', holder: 'A' });
    check('환불 신청 0.5원 → 거부', !r.body.ok, r.body.why);
    r = await A.fn('member', 'addInquiry', ma, { title: '문의', text: '내용' });
    Sa = await A.state('member'); const me = Sa.db.members[0];
    if ((me.inquiries || []).length) {
      const forged = Object.assign({}, me, { inquiries: me.inquiries.map(q => Object.assign({}, q, { answer: '관리자 답변(위조)', answeredAt: '2026-12-05 10:00' })) });
      r = await A.save('member', [{ coll: 'members', id: ma, row: forged, prev: fnv(JSON.stringify(me)) }]);
      check('고객이 자기 문의에 관리자 답변 위조 저장 → 거부', !r.body.ok && /답변/.test(r.body.why || ''), r.body.why);
    } else check('준비: 문의 1건(addInquiry)', false, r.body);
    r = await AD.fn('admin', 'siteSave', 'members', { id: 'zz', name: 'x' }); const r6 = await AD.fn('admin', 'siteSave', '__proto__', { id: 'zz' }); const r7 = await AD.fn('admin', 'rowSave', 'ledger', { id: 'zz', amount: 1 });
    check('siteSave(members·__proto__)·rowSave(ledger) → 거부(500 아님)', r.status < 500 && r6.status < 500 && r7.status < 500 && (r.body.result || {}).ok === false && (r7.body.result || {}).ok === false, [r.status, r.body.result, r6.status, r7.status, r7.body.result]);

    console.log('\n[7] 통장 거래내역: 은행 미연결 상태 · 가짜 은행으로 가져오기 · 같은 거래 한 번만 · 자동확인 · 권한');
    r = await AD.get('/api/admin/bank/status');
    check('은행 키 없음 → 미연결(ready=false)', r.status === 200 && r.body.ready === false && !!r.body.why, r.body);
    r = await A.get('/api/admin/bank/status');
    check('고객은 통장 상태를 못 봄', r.status === 401 || r.status === 403, r.status);
    r = await AD.post('/api/admin/bank/sync');
    check('미연결이면 가져오기 거부(400)', r.status === 400, [r.status, r.body && r.body.why]);
    await A.fn('member', 'requestDeposit', ma, 43210, '김통장', [], {});
    const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10).replace(/-/g, '');
    const fake = { requestJob: (c, b, a, s, e, u, ok) => ok('job1'), getJobState: (c, j, u, ok) => ok({ jobState: 3, errorCode: 1 }),
      search: (c, j, t, q, pg, pp, o, u, ok) => ok({ list: [{ tid: 'T1', trdt: today + '101500', accIn: '43210', accOut: '0', balance: '1043210', remark1: '김통장' }, { tid: 'T2', trdt: today + '111000', accIn: '0', accOut: '5000', balance: '1038210', remark1: '수수료' }], pageCount: 1 }) };
    app.locals.bank._useFake(fake);
    await AD.fn('admin', 'setBankAuto', true);
    const bal0 = ((await A.state('member')).db.members[0] || {}).balance || 0;
    r = await AD.post('/api/admin/bank/sync');
    check('가짜 은행 → 새 거래 2건 · 자동확인 1건', r.status === 200 && r.body.added === 2 && r.body.linked === 1, r.body);
    const bal1 = ((await A.state('member')).db.members[0] || {}).balance || 0;
    check('자동확인으로 예치금 43,210원 충전', bal1 - bal0 === 43210, [bal0, bal1]);
    r = await AD.post('/api/admin/bank/sync');
    check('30초 안 다시 누르면 429', r.status === 429, r.status);
    const again = await app.locals.bank.sync(app.locals.engine, 2);
    check('같은 거래 다시 받아도 새 거래 0건', again.ok && again.added === 0 && again.dup === 2, again);
    S = await AD.state('admin');
    check('통장 줄: 입금 1(확인)·출금 1', S.db.bankIn.filter(b => b.tid === 'T1' && b.state === '2').length === 1 && S.db.bankIn.filter(b => b.tid === 'T2' && b.kind === 'OUT').length === 1, S.db.bankIn.map(b => [b.tid, b.kind, b.state]));
    Sa = await A.state('member');
    check('고객에게는 자기 입금 줄만(출금·남의 줄 없음)', (Sa.db.bankIn || []).every(b => b.memberId === ma) && !(Sa.db.bankIn || []).some(b => b.kind === 'OUT'), (Sa.db.bankIn || []).length);
    r = await WK.fn('admin', 'importBankTx', [{ at: '2026-12-06 10:00', kind: 'IN', amount: 999, name: 'x' }], {});
    check('작업자는 거래 넣기 거부', r.status === 403, r.status);
    r = await A.fn('member', 'importBankTx', [{ at: '2026-12-06 10:00', kind: 'IN', amount: 999, name: 'x' }], {});
    check('고객은 거래 넣기 거부', r.status === 403, r.status);

    console.log('\n[8] 사업자등록증 확인: 간편 가입(번호 없이) · 등록증 올리기 · 관리자 등록/반려 · 권한');
    const BZ = client(base);
    r = await BZ.post('/api/members/register', person({ loginId: 'r9biz01', kind: 'biz', name: '(주)간편상사', phone: '010-5151-6161', email: 'biz9@example.com', pccc: '', zip: '', addr: '', bizNo: '', manager: '', shops: [], recommender: '추천이' }));
    check('사업자 간편 가입(사업자번호·담당자 없이) → 201', r.status === 201 && !!(r.body.member || {}).id, [r.status, r.body && r.body.why]);
    const mz = (r.body.member || {}).id;
    r = await BZ.post('/api/members/register', person({ loginId: 'r9biz02', kind: 'biz', name: '(주)틀린번호', phone: '010-5151-6162', email: 'biz10@example.com', bizNo: '12345' }));
    check('사업자번호를 적었는데 모양 틀림 → 400', r.status === 400 && r.body.field === 'bizNo', r.body);
    r = await G.post('/api/members/register', person({ loginId: 'r9per03', phone: '010-5151-6163', email: 'p9@example.com', pccc: '' }));
    check('개인 간편 가입(통관부호 없이) → 201', r.status === 201, [r.status, r.body && r.body.why]);
    const up = await BZ.post('/api/files', { data: png });
    r = await BZ.fn('member', 'setBizDoc', mz, { name: '등록증.png', type: 'image/png', data: up.body.url, bizState: 'OK' });
    check('고객 등록증 올림 → 확인 대기(상태 칸은 못 넣음)', r.body.ok && (r.body.result || {}).state === 'WAIT', r.body);
    r = await BZ.fn('member', 'setBizState', mz, 'OK', { bizNo: '1234567890', bizName: '(주)간편상사' });
    check('고객이 스스로 등록 처리 → 거부', r.status === 403, r.status);
    r = await BZ.fn('member', 'updateMember', mz, { bizState: 'OK' });
    check('고객이 회원정보 수정으로 등록 상태 바꾸기 → 거부', r.status === 403, r.status);
    r = await A.fn('member', 'setBizDoc', mz, { name: 'x.png', type: 'image/png', data: up.body.url });
    check('남의 회원에 등록증 올리기 → 거부', r.status === 403, r.status);
    r = await WK.fn('admin', 'setBizState', mz, 'OK', { bizNo: '1234567890', bizName: '(주)간편상사' });
    check('작업자 등록 처리 → 거부', r.status === 403, r.status);
    S = await AD.state('admin');
    const zm = S.db.members.find(m => m.id === mz) || {};
    check('추천인 저장(주소·우편번호 빈 값 가입)', zm.recommender === '추천이' && !zm.zip, [zm.recommender, zm.zip]);
    check('관리자에게 등록증 파일 주소·확인 대기 보임', zm.bizState === 'WAIT' && /\/api\/files\/f[0-9a-f]{32}$/.test((zm.bizDoc || {}).data || ''), zm.bizDoc);
    r = await AD.get(up.body.url);
    check('관리자가 등록증 파일 내려받기', r.status === 200 && r.raw.length > 0 && /image\/png/.test(r.headers.get('content-type')), [r.status, r.raw.length, r.headers.get('content-type')]);
    r = await AD.fn('admin', 'setBizState', mz, 'NO', { memo: '흐림' });
    check('관리자 미등록(반려)', r.body.ok && (r.body.result || {}).state === 'NO', r.body);
    r = await AD.fn('admin', 'setBizState', mz, 'OK', { bizNo: '1234567890', bizName: '(주)간편상사', ceo: '김대표', addr: '서울 마포구 1' });
    check('관리자 등록 → 번호 저장', r.body.ok && (r.body.result || {}).state === 'OK', r.body);
    const zs = (await BZ.state('member')).db.members[0] || {};
    check('고객 화면에 등록·번호 보임', zs.bizState === 'OK' && zs.bizNo === '123-45-67890', [zs.bizState, zs.bizNo]);

    console.log('\n[9] 간편 가입(직꾸 방식): 영문 이름·휴대폰 없이 가입 · 회원정보 수정 필수는 영문 이름·휴대폰');
    const E1 = client(base), E2 = client(base);
    r = await E1.post('/api/members/register', person({ loginId: 'r9easy01', nameEn: '', phone: '', email: 'easy1@example.com', pccc: '', zip: '', addr: '' }));
    check('영문 이름·휴대폰 없이 가입 → 201', r.status === 201, [r.status, r.body && r.body.why]);
    const me1 = (r.body.member || {}).id;
    r = await E2.post('/api/members/register', person({ loginId: 'r9easy02', nameEn: '', phone: '', email: 'easy2@example.com', pccc: '', zip: '', addr: '' }));
    check('빈 휴대폰 두 번째 가입도 중복으로 막히지 않음 → 201', r.status === 201, [r.status, r.body && r.body.why]);
    const [[ph0]] = await pool.query('SELECT COUNT(*) n FROM members WHERE login_id IN (?, ?) AND phone_hmac IS NULL', ['r9easy01', 'r9easy02']);
    check('빈 휴대폰은 phone_hmac NULL', Number(ph0.n) === 2, ph0.n);
    r = await G.post('/api/members/register', person({ loginId: 'r9easy03', nameEn: '홍길동', phone: '', email: 'easy3@example.com', pccc: '' }));
    check('영문 이름을 적었는데 한글이면 400', r.status === 400 && (r.body || {}).field === 'nameEn', [r.status, r.body]);
    r = await G.post('/api/members/register', person({ loginId: 'r9easy04', nameEn: '', phone: '12-3', email: 'easy4@example.com', pccc: '' }));
    check('휴대폰을 적었는데 모양 틀리면 400', r.status === 400 && (r.body || {}).field === 'phone', [r.status, r.body]);
    r = await E1.fn('member', 'updateMember', me1, { nameEn: '', phone: '010-3434-5656' });
    check('고객 수정: 영문 이름 비우면 거부', ((r.body || {}).result || {}).ok === false, r.body);
    r = await E1.fn('member', 'updateMember', me1, { nameEn: 'EASY ONE', phone: '' });
    check('고객 수정: 휴대폰 비우면 거부', ((r.body || {}).result || {}).ok === false, r.body);
    r = await E1.fn('member', 'updateMember', me1, { nameEn: 'EASY ONE', phone: '010-3434-5656', pccc: 'P12' });
    check('고객 수정: 통관부호 모양 틀리면 거부', ((r.body || {}).result || {}).ok === false, r.body);
    r = await E1.fn('member', 'updateMember', me1, { nameEn: 'EASY ONE', phone: '010-3434-5656', pccc: '', bizNo: '', zip: '', addr: '' });
    check('고객 수정: 영문 이름·휴대폰만 적고 나머지 빈 칸 → 됨', ((r.body || {}).result || {}).ok === true, r.body);
    const [[ph1]] = await pool.query('SELECT COUNT(*) n FROM members WHERE login_id = ? AND phone_hmac IS NOT NULL', ['r9easy01']);
    check('휴대폰을 넣으면 phone_hmac 채워짐', Number(ph1.n) === 1, ph1.n);
    r = await AD.fn('admin', 'updateMember', (await AD.state('admin')).db.members.find(m => m.loginId === 'r9easy02').id, { memo: '관리자 메모', nameEn: '', phone: '' });
    check('관리자 수정: 간편 가입 회원(영문 이름·휴대폰 빈 칸)도 저장됨', ((r.body || {}).result || {}).ok === true, r.body);

    const upE = await E1.post('/api/files', { data: png });
    r = await E1.fn('member', 'setBizDoc', me1, { name: '등록증.png', type: 'image/png', data: upE.body.url });
    check('개인 회원도 회원정보 수정에서 등록증 올림 → 확인 대기', ((r.body || {}).result || {}).state === 'WAIT', r.body);
    const em = (await AD.state('admin')).db.members.find(m => m.id === me1) || {};
    check('관리자에게 개인 회원 등록증 보임(구분은 개인 그대로)', em.kind !== 'biz' && em.bizState === 'WAIT' && !!(em.bizDoc || {}).data, [em.kind, em.bizState]);
    r = await AD.fn('admin', 'setBizState', me1, 'OK', { bizNo: '2234567890', bizName: '개인상점' });
    check('관리자가 개인 회원 등록증 등록 처리', ((r.body || {}).result || {}).state === 'OK', r.body);

    console.log('\n[5] 감사 기록: 돈 기능 성공 · 관리자 직접 저장');
    const [[a1]] = await pool.query("SELECT COUNT(*) n FROM audit_log WHERE action = 'pw.money.adjustDeposit' AND target = ?", [ma]);
    const [[a2]] = await pool.query("SELECT COUNT(*) n FROM audit_log WHERE action = 'pw.money.requestRefund'");
    const [[a3]] = await pool.query("SELECT COUNT(*) n FROM audit_log WHERE action = 'pw.save' AND actor_id = 'ad1'");
    check('예치금 지급·환불 신청 성공이 감사 기록에', Number(a1.n) === 1 && Number(a2.n) === 1, [a1.n, a2.n]);
    check('관리자 직접 저장이 감사 기록에', Number(a3.n) >= 1, a3.n);
    const [al] = await pool.query("SELECT detail FROM audit_log WHERE action LIKE 'pw.%'");
    check('감사 기록에 휴대폰·통관부호 평문 없음', !JSON.stringify(al).includes('7171-8282') && !JSON.stringify(al).includes('P987654321098'));

    console.log('\n[6] 12/7 운영 서버 보안 점검: 깨진 쿠키 · 깊은 인자 · 물려받은 자료 이름 · 남의 파일 번호 적어 넣기');
    r = await client(base).get('/api/admin/me', { Cookie: 'pw_asid=%E0%A4%A' }); check('깨진 % 쿠키 → 500 아니고 401', r.status === 401, r.status);
    r = await client(base).get('/api/me', { Cookie: 'pw_sid=%' }); check('깨진 % 고객 쿠키 → 401', r.status === 401, r.status);
    let deep = 'x'; for (let i = 0; i < 3000; i++) deep = [deep];
    r = await A.fn('member', 'viewPost', deep); check('3000겹 인자 → 400(500 아님)', r.status === 400, r.status);
    r = await A.save('member', [{ coll: 'x', id: 'y', row: { id: 'y', v: deep } }]); check('3000겹 직접 저장 → 400', r.status === 400, r.status);
    r = await G.get('/api/health'); check('깊은 인자 뒤 서버 살아 있음', r.status === 200, r.status);
    for (const c of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) { r = await A.save('member', [{ coll: c, id: 'x', row: { id: 'x' } }]); check('직접 저장 자료 이름 ' + c + ' → 403(500 아님)', r.status === 403, r.status); }
    r = await AD.save('admin', [], [{ k: 'constructor', v: {} }]); check('관리자 설정 이름 constructor → 403', r.status === 403, r.status);
    r = await B.post('/api/files', { data: png }); const fb2 = r.body.id;
    r = await A.fn('member', 'updateMember', ma, { cart: [{ img: '/api/files/' + fb2 }] });
    check('준비: A 가 자기 장바구니에 B 파일 번호를 적음', r.status === 200, r.body && r.body.why);
    r = await A.get('/api/files/' + fb2); check('A 가 자기 자료에 적은 B 의 파일 → 404', r.status === 404, r.status);
    r = await B.get('/api/files/' + fb2); check('B 는 자기 파일 그대로 받음', r.status === 200, r.status);
    r = await A.get('/api/files/' + fa); check('A 는 자기 주문에 걸린 관리자 사진 여전히 받음', r.status === 200, r.status);
  } catch (e) { check('시험 중 예외 없음', false, String(e && e.stack || e)); }
  finally { try { if (server) await new Promise(ok => server.close(ok)); if (pool) await pool.end(); } catch (e) { /* 없음 */ } await mdb.stop(); }
  const n = results.filter(x => x.ok).length;
  console.log('9차 서버 보안 시험: 통과 ' + n + '/' + results.length + '  (' + ((Date.now() - t0) / 1000).toFixed(1) + '초)');
  process.exit(n === results.length ? 0 : 1);
})();
