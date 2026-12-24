/* 2단계 흐름 시험(서버만, 화면 없이): 진짜 MySQL + API 서버 + 쿠키를 든 손님 여럿
   고객 가입 → 관리자 회원 목록 → 예치금 지급 → 고객 신청서 → 관리자 입고 → 배송비 청구 → 고객 예치금 결제 → 관리자 출고 → 고객 출고완료
   + 서버를 새로 띄워도 자료 그대로 · 남의 주문·관리자 함수·돈 칸 고치기 거부 · 동시 요청 · 저장된 본문 암호화
   실행: node test/flow.js   (npm test 가 1단계 run.js 다음에 이것도 돌림) */
'use strict';
const crypto = require('crypto');
const { createDB } = require('mysql-memory-server');
const { migrate } = require('../scripts/migrate');
const { createApp } = require('../src/app');
const { makePool } = require('../src/db');
const { hashPassword } = require('../src/secure');

const results = [];
function check(name, cond, info) {
  results.push({ name, ok: !!cond });
  console.log((cond ? '  통과 ' : '  실패 ') + name + (info !== undefined ? '  → ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''));
}
function client(base, origin) {
  const jar = {};
  async function call(method, path, body) {
    const h = { Origin: origin || 'https://postwing.co.kr' };
    const ck = Object.keys(jar).map(k => k + '=' + jar[k]).join('; '); if (ck) h.Cookie = ck;
    if (body !== undefined) h['Content-Type'] = 'application/json';
    const r = await fetch(base() + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of r.headers.getSetCookie()) { const [kv, ...attrs] = c.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i).trim(), v = kv.slice(i + 1).trim(); if (/max-age=0/i.test(attrs.join(';')) || !v) delete jar[k]; else jar[k] = v; }
    let j = null; try { j = await r.json(); } catch (e) { j = null; }
    return { status: r.status, body: j };
  }
  const o = {
    get: p => call('GET', p), post: (p, b) => call('POST', p, b === undefined ? {} : b),
    state: scope => call('GET', '/api/pw/state?scope=' + (scope || 'member')).then(r => r.body),
    fn: (scope, fn, ...args) => call('POST', '/api/pw/call', { scope, fn, args }),
    save: (scope, items, kv) => call('POST', '/api/pw/save', { scope, items, kv })
  };
  return o;
}
const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
const person = (o) => Object.assign({ pw: 'Flow#2026', name: '김흐름', nameEn: 'KIM FLOW', phone: '010-3030-4040', email: 'flow1@example.com', kind: 'person', pccc: 'P123456789012', zip: '04001',
  addr: '서울 마포구 월드컵북로 12, 302호', smsOk: true, agreeTerms: true, agreePrivacy: true }, o);
const due = o => (o.charges || []).filter(c => c.state === 'WAIT').reduce((s, c) => s + c.amount - (c.paidPart || 0), 0);

(async () => {
  const t0 = Date.now();
  console.log('MySQL 임시 서버를 띄웁니다…');
  const mdb = await createDB({ logLevel: 'ERROR' });
  let pool, server;
  const dbc = { host: '127.0.0.1', port: mdb.port, user: mdb.username, password: '', database: mdb.dbName, connectionLimit: 5 };
  const rnd = () => crypto.randomBytes(32);
  const cfg = { db: dbc, encKey: rnd(), hmacKey: rnd(), sessionKey: rnd(), cookieSecure: true, cookieDomain: '', trustProxy: false,
    origins: ['https://postwing.co.kr'], allowLocalhost: true, memberHours: 12, adminHours: 8, loginMaxFail: 5, loginIpMaxFail: 30, loginWindowMin: 15, checkPerMin: 100, registerPerMin: 100 };
  let port = 0;
  const base = () => 'http://127.0.0.1:' + port;
  async function start() {
    pool = makePool(dbc);
    const app = createApp(cfg, pool);
    server = await new Promise(ok => { const s = app.listen(port, '127.0.0.1', () => ok(s)); });
    port = server.address().port;
  }
  async function stop() { await new Promise(ok => server.close(ok)); await pool.end(); server = null; pool = null; }
  try {
    await migrate(dbc, () => {});
    await start();
    const apw = 'Adm!n-' + crypto.randomBytes(6).toString('hex');
    for (const [id, login, name, role] of [['ad1', 'admin', '관리자', '대표'], ['ad4', 'cs1', 'CS담당', 'CS']])
      await pool.execute('INSERT INTO admins (id, login_id, pw_hash, name, role, center_ids, use_yn, created_at) VALUES (?,?,?,?,?,JSON_ARRAY(),1,NOW())', [id, login, await hashPassword(apw), name, role]);

    const C = client(base), C2 = client(base), AD = client(base), CS = client(base), G = client(base);

    console.log('\n[1] 고객 가입 → 관리자 회원 목록');
    let r = await C.post('/api/members/register', person({ loginId: 'flowkim01' }));
    const mid = r.body && r.body.member && r.body.member.id;
    check('고객 가입 201 · 사서함 발급', r.status === 201 && /^PW\d+$/.test(r.body.member.box), r.body.member && r.body.member.box);
    r = await AD.post('/api/admin/login', { loginId: 'admin', pw: apw }); check('관리자 로그인', r.body.ok);
    let A = await AD.state('admin');
    check('관리자 자료(state)에 새 회원이 보임', A.ok && A.who.kind === 'admin' && A.db.members.some(m => m.id === mid && m.loginId === 'flowkim01'), A.db.members.map(m => m.loginId));
    check('처음 켤 때 가짜 시험 회원·주문은 없음', !A.db.members.some(m => m.loginId === 'test1') && A.db.orders.length === 0, { members: A.db.members.length, orders: A.db.orders.length });

    console.log('\n[2] 관리자 예치금 지급 → 고객 화면 예치금');
    r = await AD.fn('admin', 'adjustDeposit', mid, 100000, '예치금 지급(시험)', 'CHARGE');
    check('관리자 adjustDeposit 실행', r.body.ok, r.body.changes && r.body.changes.length + '건 바뀜');
    let Cs = await C.state('member');
    let me = Cs.db.members[0];
    check('고객 자료: 자기 회원 1명만 · 잔액 100,000', Cs.db.members.length === 1 && me.id === mid && me.balance === 100000, me.balance);
    check('고객 자료: 장부 1줄(CHARGE 100,000)', Cs.db.ledger.length === 1 && Cs.db.ledger[0].amount === 100000, Cs.db.ledger.map(l => l.kind + l.amount));
    check('고객 자료: 설정에서 알림 키·권한표 빠짐', Cs.db.settings && !('notifyApi' in Cs.db.settings) && !('rolePerms' in Cs.db.settings) && !!Cs.db.settings.rates);

    console.log('\n[3] 고객 배송대행 신청서 접수 → 관리자 주문');
    const draft = { type: 'delivery', memberId: 'm1', centerId: 'WH', methodId: 'SEA', autoPay: false, centerMemo: '',
      receiver: { kind: 'person', nameKo: '김흐름', nameEn: 'KIM FLOW', phone: '010-3030-4040', pccc: 'P123456789012', zip: '04001', addr: '서울 마포구 월드컵북로 12, 302호', memo: '' },
      items: [{ shop: 'Taobao', shopOrderNo: '', tracking: 'FLOW7788990011', carrier: '中通(ZTO)', name: '수납 바구니', nameEn: 'Storage basket', category: '생활용품', hs: '', qty: 2, price: 30, color: '', size: '', url: '', img: '' }], addons: [] };
    r = await C.fn('member', 'createOrder', draft, true);
    const oid = r.body.result;
    check('고객 createOrder → 주문번호 · 회원은 서버가 나로 바꿔 넣음(m1 무시)', r.body.ok && /^PW\d/.test(oid), oid);
    A = await AD.state('admin');
    let ao = A.db.orders.find(o => o.id === oid);
    check('관리자 자료에 그 신청서 · 상태 접수신청 · 회원 = 가입한 고객', ao && ao.status === 'REQ' && ao.memberId === mid, ao && ao.status);

    console.log('\n[4] 관리자 입고 → 배송비용(견적) 청구');
    r = await AD.fn('admin', 'scanInbound', { tracking: 'FLOW7788990011', weight: 1.2, rack: 'A-001', worker: '王芳' });
    check('입고 스캔', r.body.ok && r.body.result && r.body.result.kind, r.body.result && r.body.result.kind);
    A = await AD.state('admin'); ao = A.db.orders.find(o => o.id === oid);
    check('주문 입고완료', ao.status === 'IN_DONE', ao.status);
    r = await AD.fn('admin', 'startPack', oid, '王芳'); check('포장 시작', r.body.ok);
    r = await AD.fn('admin', 'addCharge', oid, { type: 'SHIP', boxes: [{ w: 1.3, l: 35, wd: 25, h: 12 }], actor: '관리자' });
    check('배송비용 청구(addCharge)', r.body.ok, r.body.result);

    console.log('\n[5] 고객 결제대기 → 예치금 결제');
    Cs = await C.state('member'); let co = Cs.db.orders.find(o => o.id === oid); const amt = due(co);
    check('고객 자료: 결제대기 · 청구 금액', co.status === 'PAY_WAIT' && amt > 0, co.status + ' ' + amt);
    r = await C.fn('member', 'pay', oid, { method: 'bank', actor: '입금 확인' });
    check('고객이 무통장 받음(돈 만들기)으로 결제 → 거부', r.status === 403 && r.body.denied, r.body.why);
    r = await C.fn('member', 'pay', oid, { method: 'deposit' });
    check('고객 예치금 결제', r.body.ok && r.body.result && r.body.result.ok, r.body.result);
    Cs = await C.state('member'); co = Cs.db.orders.find(o => o.id === oid); me = Cs.db.members[0];
    check('결제완료 · 잔액 = 100,000 - 청구액', co.status === 'PAID' && me.balance === 100000 - amt, co.status + ' ' + me.balance);
    check('잔액 == 장부 합', me.balance === Cs.db.ledger.reduce((s, l) => s + l.amount, 0));

    console.log('\n[6] 관리자 결제완료 확인 → 출고');
    A = await AD.state('admin'); ao = A.db.orders.find(o => o.id === oid);
    check('관리자 자료: 결제완료', ao.status === 'PAID', ao.status);
    r = await AD.fn('admin', 'scanOut', oid, { krTracking: '684000111222', krCarrier: 'CJ대한통운', worker: '李强' }); check('출고 스캔', r.body.ok, r.body.result);
    r = await AD.fn('admin', 'shipOut', oid, '관리자'); check('출고 처리', r.body.ok, r.body.result);
    Cs = await C.state('member'); co = Cs.db.orders.find(o => o.id === oid);
    check('고객 자료: 출고완료 · 국내 운송장', co.status === 'OUT_DONE' && co.krTracking === '684000111222', co.status + ' ' + co.krTracking);
    check('고객 알림함에 이 주문 알림이 쌓임(발송은 안 함)', Cs.db.notices.some(n => n.orderId === oid), Cs.db.notices.map(n => n.tpl || n.code).join(','));

    console.log('\n[7] 거부: 남의 주문 · 관리자 함수 · 돈 칸');
    r = await C2.post('/api/members/register', person({ loginId: 'flowlee02', phone: '010-5050-6060', email: 'flow2@example.com', name: '이흐름' }));
    const mid2 = r.body.member.id;
    let C2s = await C2.state('member');
    check('다른 고객 자료에 첫 고객의 회원·주문·장부 없음', C2s.db.members.length === 1 && C2s.db.members[0].id === mid2 && !C2s.db.orders.length && !C2s.db.ledger.length);
    r = await C2.fn('member', 'updateOrder', oid, { centerMemo: '남의 주문' }); check('남의 주문 고치기 → 403', r.status === 403, r.body.why);
    r = await C2.fn('member', 'setStatus', oid, 'CANCEL', '회원'); check('남의 주문 취소 → 403', r.status === 403, r.body.why);
    r = await C2.fn('member', 'requestDeposit', mid, 5000, '이흐름', []); check('남의 회원으로 예치금 신청 → 403', r.status === 403, r.body.why);
    r = await C.fn('member', 'adjustDeposit', mid, 999999, '셀프 충전'); check('고객이 예치금 지급 함수 → 403', r.status === 403, r.body.why);
    r = await C.fn('member', 'addCharge', oid, { type: 'SHIP', boxes: [{ w: 1 }] }); check('고객이 청구 함수 → 403', r.status === 403, r.body.why);
    r = await C.fn('member', 'setStatus', oid, 'OUT_DONE', '관리자', { system: true }); check('고객이 상태를 출고완료로 → 403', r.status === 403, r.body.why);
    Cs = await C.state('member'); me = Cs.db.members[0];
    r = await C.save('member', [{ coll: 'members', id: mid, row: Object.assign({}, me, { balance: me.balance + 500000 }), prev: fnv(JSON.stringify(me)) }]);
    check('고객이 자기 잔액 칸을 직접 고쳐 저장 → 403', r.status === 403, r.body.why);
    r = await C.save('member', [{ coll: 'ledger', id: 'lx1', row: { id: 'lx1', memberId: mid, kind: 'CHARGE', amount: 500000 } }]);
    check('고객이 장부 줄을 직접 넣기 → 403', r.status === 403, r.body.why);
    r = await G.fn('member', 'createOrder', draft, true); check('로그인 없이 신청서 → 401', r.status === 401, r.body.why);
    r = await CS.post('/api/admin/login', { loginId: 'cs1', pw: apw });
    r = await CS.fn('admin', 'saveCenter', { id: 'X', name: 'x' }); check('CS 관리자가 환경설정 함수 → 403(메뉴 권한)', r.status === 403, r.body.why);
    r = await AD.fn('admin', 'evalAnything'); check('목록에 없는 함수 → 403', r.status === 403, r.body.why);
    r = await AD.save('admin', [{ coll: 'payments', id: 'px', row: { id: 'px', memberId: mid, amount: 1 } }]); check('관리자도 결제 기록 직접 고치기 → 403', r.status === 403, r.body.why);
    Cs = await C.state('member'); me = Cs.db.members[0];
    check('거부 뒤 잔액 그대로', me.balance === 100000 - amt, me.balance);

    console.log('\n[8] 고객 화면이 직접 고친 것(주소록) 저장');
    const book = (me.addrBook || []).concat([{ id: 'ab1', label: '회사', nameKo: '김흐름', phone: '010-3030-4040', zip: '06236', addr: '서울 강남구 테헤란로 1' }]);
    r = await C.save('member', [{ coll: 'members', id: mid, row: Object.assign({}, me, { addrBook: book }), prev: fnv(JSON.stringify(me)) }]);
    check('주소록 저장 200', r.body.ok, r.body.why);
    r = await C.save('member', [{ coll: 'members', id: mid, row: Object.assign({}, me, { addrBook: [] }), prev: fnv(JSON.stringify(me)) }]);
    check('옛 자료를 들고 다시 저장 → 거부 409(먼저 바뀐 자료 · 덮어쓰지 않음)', r.status === 409 && r.body.conflict && /먼저 바뀐/.test(r.body.why), r.body.why);

    console.log('\n[9] 동시 요청 10건(예치금 +1,000 씩) → 차례대로 모두 반영');
    const rev0 = (await AD.get('/api/pw/rev')).body.rev;
    await Promise.all(Array.from({ length: 10 }, (_, i) => AD.fn('admin', 'adjustDeposit', mid2, 1000, '동시 ' + i, 'CHARGE')));
    C2s = await C2.state('member');
    const rev1 = (await AD.get('/api/pw/rev')).body.rev;
    check('잔액 10,000 · 장부 10줄 · rev +10', C2s.db.members[0].balance === 10000 && C2s.db.ledger.length === 10 && rev1 - rev0 === 10, { bal: C2s.db.members[0].balance, rev: rev1 - rev0 });

    console.log('\n[10] 저장 모양: 본문 암호화 · 회원 표 칸 맞춤');
    const [raw] = await pool.query("SELECT body FROM pw_rows WHERE coll = 'orders'");
    check('주문 본문에 송장·주소가 평문으로 없음', raw.length === 1 && !raw[0].body.toString('latin1').includes('FLOW7788990011') && !Buffer.from(raw[0].body).includes(Buffer.from('월드컵북로')));
    const [[mrow]] = await pool.query('SELECT balance, pw_body IS NOT NULL b FROM members WHERE id = ?', [mid]);
    check('members.balance 칸 = 엔진 잔액(1단계 길과 같은 값)', Number(mrow.balance) === 100000 - amt && mrow.b === 1, mrow);

    console.log('\n[11] 서버를 끄고 새로 띄움 → 자료 그대로');
    await stop(); port = 0; await start();   // 새 프로세스처럼: 엔진 메모리 없이 MySQL 에서 다시 읽음
    Cs = await C.state('member'); co = Cs.db.orders.find(o => o.id === oid); me = Cs.db.members[0];
    check('다시 띄운 뒤 고객: 출고완료 주문 · 잔액 · 주소록', co && co.status === 'OUT_DONE' && me.balance === 100000 - amt && me.addrBook.some(a => a.id === 'ab1'), co && co.status);
    A = await AD.state('admin');
    check('다시 띄운 뒤 관리자: 회원 2명 · 주문 1건', A.db.members.length === 2 && A.db.orders.length === 1, { m: A.db.members.length, o: A.db.orders.length });
    r = await AD.fn('admin', 'adjustDeposit', mid, 1, '다시 띄운 뒤 쓰기', 'CHARGE');
    Cs = await C.state('member'); check('다시 띄운 뒤 쓰기도 됨', Cs.db.members[0].balance === 100000 - amt + 1);

    console.log('\n[12] 고객 함수의 결과 {ok, id} 가 그대로 돌아옴(12/7 실서버: 결과의 id 가 주문번호라 주문 건으로 보고 null 로 바뀌던 것)');
    r = await C.fn('member', 'requestReturn', oid, [0], { reason: '시험 반품', receiver: { name: '판매자', phone: '13800000000', zip: '310000', addr: '浙江省杭州市' } }, '회원');
    check('고객 반품 신청 → 결과에 새 반품 주문번호', r.body.ok && r.body.result && r.body.result.ok === true && /^PW\d/.test(r.body.result.id || ''), r.body.result);

    console.log('\n[초기 비밀번호] 한글 아이디 · 첫 로그인 때 새 비밀번호 정하기');
    {
      const init = '0000', np = 'New-' + crypto.randomBytes(6).toString('hex');
      await pool.execute('INSERT INTO admins (id, login_id, pw_hash, name, role, center_ids, use_yn, must_pw, created_at) VALUES (?,?,?,?,?,JSON_ARRAY(),1,1,NOW())', ['ad9', '시험대표', await hashPassword(init), '시험대표', '대표']);
      const K = client(base);
      let q = await K.post('/api/admin/login', { loginId: '시험대표', pw: init });
      check('초기 비밀번호 로그인은 403 + mustChange', q.status === 403 && q.body.mustChange === true, q.status);
      q = await K.get('/api/admin/me'); check('그 상태로는 관리자 화면이 안 열림(401)', q.status === 401, q.status);
      q = await K.post('/api/admin/first-password', { loginId: '시험대표', pw: init, newPw: 'short' }); check('짧은 새 비밀번호 거부', q.status === 400, q.status);
      q = await K.post('/api/admin/first-password', { loginId: '시험대표', pw: init, newPw: init }); check('초기와 같은 값 거부', q.status === 400, q.status);
      q = await K.post('/api/admin/first-password', { loginId: '시험대표', pw: 'wrong', newPw: np }); check('초기 비밀번호가 틀리면 거부', q.status === 401, q.status);
      q = await K.post('/api/admin/first-password', { loginId: 'admin', pw: apw, newPw: np }); check('초기 계정이 아니면 거부', q.status === 401, q.status);
      q = await K.post('/api/admin/first-password', { loginId: '시험대표', pw: init, newPw: np }); check('새 비밀번호를 정하면 로그인됨', q.status === 200 && q.body.ok && q.body.admin.loginId === '시험대표', q.status);
      q = await K.get('/api/admin/me'); check('관리자 화면 열림', q.status === 200 && q.body.admin.name === '시험대표', q.status);
      const K2 = client(base);
      q = await K2.post('/api/admin/login', { loginId: '시험대표', pw: init }); check('초기 비밀번호는 더 안 됨(401)', q.status === 401, q.status);
      q = await K2.post('/api/admin/login', { loginId: '시험대표', pw: np }); check('새 비밀번호로 로그인', q.status === 200 && q.body.ok, q.status);
      q = await K2.post('/api/admin/admins', { loginId: '정용화', name: '정용화', role: '센터장', pw: np }); check('화면에서 한글 아이디 관리자 만들기', q.status === 201, q.status + ' ' + (q.body && q.body.why));
      const G2 = client(base);
      for (const rid of ['admin', 'postwing', 'cs1', 'ADMIN']) { q = await G2.get('/api/members/check-id?loginId=' + rid); check('관리자·예약 아이디 중복확인 → 못 씀: ' + rid, q.body.available === false, q.body); }
      q = await G2.post('/api/members/register', person({ loginId: 'recjoy01', recommender: 'Joy', phone: '010-7070-8080', email: 'flow7@example.com' })); check('추천인 Joy 로 가입 201', q.status === 201, q.status + ' ' + (q.body && q.body.why));
      { const st = await K2.state('admin'); const rm = st.db.members.filter(m => m.loginId === 'recjoy01')[0]; check('추천인 코드는 대소문자 없이 JOY 로 저장', rm && rm.recommender === 'JOY', rm && rm.recommender); }
      q = await G2.post('/api/members/register', person({ loginId: 'postwing' })); check('관리자 아이디로 고객 가입 → 409', q.status === 409 && q.body.field === 'loginId', q.status);
      q = await G2.post('/api/members/register', person({ loginId: 'cs1' })); check('짧은 관리자 아이디로 고객 가입 → 거부', q.status === 400 || q.status === 409, q.status);
    }

    const pass = results.filter(x => x.ok).length;
    console.log(`\n2단계 흐름 시험: 통과 ${pass}/${results.length}  (${((Date.now() - t0) / 1000).toFixed(1)}초)`);
    process.exitCode = pass === results.length ? 0 : 1;
  } catch (e) {
    console.error('시험 중단:', e);
    process.exitCode = 1;
  } finally {
    if (server) await stop().catch(() => {});
    await mdb.stop();
    console.log('MySQL 임시 서버를 닫고 지웠습니다');
  }
})();
