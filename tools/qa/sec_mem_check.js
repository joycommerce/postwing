/* 12/16 보안 점검에서 나온 길을 다시 눌러 보는 시험 — 실행: node tools/qa/sec_mem_check.js
   원래 머리말: 읽기 전용 점검용: 가짜 pool(메모리 객체)로 업무 엔진만 돌려 봄 — 실제 DB·서버·포트·파일 쓰기 없음 */
'use strict';
const path = require('path');
const API = path.join(__dirname, '..', '..', 'server', 'api', 'src') + path.sep;
const crypto = require('crypto');
const sec0 = require(API + 'secure');
const { makeMembers } = require(API + 'members');
const { makeEngine } = require(API + 'pwengine');

let rev = 1, reads = 0;
const memberRow = (id, login, name) => ({ id, login_id: login, box: 'PW' + id.slice(1), kind: 'person', name, name_en: '', phone_enc: null, email: login + '@x.test', pccc_enc: null, biz_no: '', ceo: '', biz_name: '', biz_type: '', biz_item: '',
  manager: '', manager_phone_enc: null, zip: '', addr_enc: null, shops: [], grade: 1, balance: 0, point: 0, approved: 1, approved_at: null, approved_by: '', sms_ok: 1, kakao_ok: 1, email_ok: 1, memo: null, left_yn: 0, left_at: null,
  left_reason: null, final_left: 0, joined_at: '2026-12-01 10:00:00', last_login: null, pw_at: null, pw_body: null });
const members = [memberRow('m900001', 'attacker', '공격자'), memberRow('m900002', 'victim', '피해자')];
async function q(sql) {
  if (/FROM pw_rev/.test(sql)) return [[{ rev }]];
  if (/UPDATE pw_rev/.test(sql)) { rev++; return [{ affectedRows: 1 }]; }
  if (/FROM pw_kv/.test(sql)) { reads++; return [[]]; }
  if (/FROM pw_rows/.test(sql)) return [[]];
  if (/FROM members/.test(sql)) return [members];
  if (/^\s*SELECT/i.test(sql)) return [[]];
  return [{ affectedRows: 1 }];
}
const conn = { query: q, execute: q, beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release() {} };
const pool = { query: q, execute: q, getConnection: async () => conn };
const cfg = { encKey: crypto.randomBytes(32), hmacKey: crypto.randomBytes(32), sessionKey: crypto.randomBytes(32) };
const sec = sec0.makeCipher(cfg), M = makeMembers(pool, sec);
const engine = makeEngine(pool, sec, M, () => {}, {});
const guest = { kind: 'guest' }, cust = { kind: 'member', id: 'm900001', name: '공격자' };


let pass = 0, fail = 0;
const ok = (n, c, x) => { (c ? pass++ : fail++); console.log((c ? '통과' : '실패') + ' | ' + n + (x !== undefined ? ' | ' + String(typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 260) : '')); };
const adm = { kind: 'admin', id: 'ad0', name: '대표', role: '대표', perms: ['*'] };
const ME = 'm900001', OTHER = 'm900002';
const call = async (who, fn, args) => { try { const r = await engine.call(who, fn, args, {}); return { ok: true, v: r.result && r.result.value }; } catch (e) { if (!e.deny) throw e; return { ok: false, why: e.why }; } };
const denied = r => r.ok === false;
const item = o => Object.assign({ name: 'PW TEST 상품', nameEn: 'PW TEST', qty: 1, price: 10, tracking: 'PWT' + Math.random().toString().slice(2, 12) }, o || {});
const X = '<img src=x onerror=alert(1)>', HTML = 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==', PNG = 'data:image/png;base64,iVBORw0KGgo=';
(async () => {
  const order = id => engine.PW().db.orders.filter(o => o.id === id)[0];
  let r = await call(cust, 'createOrder', [{ type: 'delivery', items: [item()] }, false]);
  const OID = r.v && r.v.id ? r.v.id : r.v;
  ok('준비: 내 주문 만들기', !!order(OID), OID);
  r = await call({ kind: 'member', id: OTHER, name: '피해자' }, 'createOrder', [{ type: 'delivery', items: [item()] }, false]);
  const VID = r.v && r.v.id ? r.v.id : r.v;

  // 1 신청 값
  const bads = { 음수: item({ qty: -1 }), 소수: item({ qty: 1.5 }), 글자단가: item({ price: 'abc' }), 배열수량: item({ qty: [1] }), 참값: item({ qty: true }) };
  for (const k of Object.keys(bads)) ok('신청 값 거절: ' + k, denied(await call(cust, 'createOrder', [{ type: 'delivery', items: [bads[k]] }, false])));
  ok('__proto__ 키 거절', denied(await call(cust, 'createOrder', [JSON.parse('{"type":"delivery","items":[{"name":"a","qty":1,"price":1,"__proto__":{"qty":-5}}]}'), false])));
  r = await call(cust, 'createOrder', [{ type: 'delivery', items: [item({ cod: -1000, proNo: X, adminMemo: '위조', inWeight: 9, rack: 'A1', state: 'ARRIVED' })] }, false]);
  const o2 = order(r.v && r.v.id ? r.v.id : r.v), i2 = o2 && o2.items[0];
  ok('새 신청의 서버 전용 칸은 버려짐(착불비·상품번호·입고 무게·랙·상태)', !!i2 && !i2.cod && /^\d+$/.test(String(i2.proNo)) && !i2.inWeight && !i2.rack && i2.state === 'WAIT' && i2.adminMemo !== '위조', i2 && { cod: i2.cod, proNo: i2.proNo, inWeight: i2.inWeight, rack: i2.rack, state: i2.state, adminMemo: i2.adminMemo });

  // 2 주문 고치기
  ok('주문 고치기: 상품번호에 글자 → 거절', denied(await call(cust, 'updateOrder', [OID, { items: [item({ proNo: X })] }])));
  ok('주문 고치기: 수량 글자 → 거절', denied(await call(cust, 'updateOrder', [OID, { items: [item({ qty: X })] }])));
  const cur = JSON.parse(JSON.stringify(order(OID).items[0]));
  r = await call(cust, 'updateOrder', [OID, { items: [Object.assign({}, cur, { cod: -1000, inWeight: 55, adminMemo: '위조', memo: '고객 메모' }), item({ cod: 30, subCod: 5, errReason: 'x' })] }]);
  const its = order(OID).items;
  ok('주문 고치기: 있는 줄·새 줄의 서버 전용 칸은 고객 값이 안 들어감', its.length === 2 && its.every(i => !i.cod && !i.inWeight && !i.subCod && !i.errReason && i.adminMemo !== '위조') && its.every(i => /^\d+$/.test(String(i.proNo))) && String(its[0].proNo) === String(cur.proNo),
    its.map(i => ({ proNo: i.proNo, cod: i.cod, inWeight: i.inWeight, adminMemo: i.adminMemo, memo: i.memo })));
  ok('주문 고치기: 고객이 적는 칸(메모)은 그대로 반영', its[0].memo === '고객 메모');
  ok('상품 칸 고치기: 상품번호 → 거절', denied(await call(cust, 'setItemField', [OID, 0, 'proNo', X])));
  r = await call(cust, 'addItem', [OID, item({ cod: -5, proNo: X })]);
  ok('상품 추가: 착불비·상품번호 위조 버려짐', order(OID).items.every(i => !i.cod && /^\d+$/.test(String(i.proNo))), r);
  r = await call(cust, 'updateItem', [OID, 0, { cod: -9, memo: 'm2' }]);
  ok('상품 고치기: 착불비 위조 버려짐', !order(OID).items[0].cod, r);
  // 착불비 합계: 음수 줄
  await engine.system(PW => { const o = PW.order(OID); o.items[0].cod = 30; o.items[1].cod = -1000; return true; });
  ok('착불비 합계는 음수 줄을 0 으로 봄', (engine.PW().codExtras(order(OID))[0] || {}).name === '현지 착불비 ¥30', engine.PW().codExtras(order(OID)));

  // 3 파일
  ok('문서 자리에 javascript: → 거절', denied(await call(cust, 'setDestDoc', [OID, 'docsInside', { name: 'a.pdf', data: 'javascript:alert(1)' }])));
  ok('바코드 파일에 HTML → 거절', denied(await call(cust, 'setItemBarcode', [OID, 0, { file: { name: 'a.png', data: HTML } }])));
  ok('등록증에 HTML(형식은 png 라고 속임) → 거절', denied(await call(cust, 'setBizDoc', [ME, { name: 'a.png', type: 'image/png', data: HTML }])));
  r = await call(cust, 'setBizDoc', [ME, { name: 'a.png', type: 'application/pdf', data: PNG }]);
  const me = () => engine.PW().db.members.filter(m => m.id === ME)[0];
  ok('등록증 정상 사진은 받음 · 형식은 파일 머리에서', r.ok && r.v && r.v.ok && me().bizDoc.type === 'image/png', r.v);
  r = await engine.system(PW => PW.setBizDoc(ME, { name: 'a.png', type: 'image/png', data: HTML }, '회원'));
  ok('등록증: 가입 길(서버 안쪽 호출)로도 HTML 거절', ((r.result || {}).value || r).ok === false);

  // 4 입금
  ok('입금 신청: 이름 여럿 이어 붙인 입금자명 → 거절', denied(await call(cust, 'requestDeposit', [ME, 77000, '김민수이준호이서연박지훈최유진정하늘강바다', []])));
  ok('입금 신청: 남의 회원 → 거절', denied(await call(cust, 'requestDeposit', [OTHER, 1000, 'x', []])));
  r = await call(cust, 'requestDeposit', [ME, 77000, '김민수이준호', []]);
  const bal0 = me().balance || 0;
  await engine.system(PW => { PW.db.settings.bankAuto = true; PW.db.bankIn.push({ id: 'bkT1', at: PW.now(), amount: 77000, depositor: '이준호', kind: 'IN', state: '1' }); return PW.autoMatchBank('자동확인'); });
  ok('자동확인: 입금자명이 일부만 겹치면 연결하지 않음(남의 입금 가로채기)', (me().balance || 0) === bal0, { before: bal0, after: me().balance });
  await engine.system(PW => { PW.db.bankIn.push({ id: 'bkT2', at: PW.now(), amount: 77000, depositor: '김민수이준호', kind: 'IN', state: '1' }); return PW.autoMatchBank('자동확인'); });
  ok('자동확인: 입금자명이 완전히 같으면 연결(정상 길은 그대로)', (me().balance || 0) === bal0 + 77000, { before: bal0, after: me().balance });

  // 5 회원정보
  ok('회원정보: 배열 칸에 객체 → 거절', denied(await call(cust, 'updateMember', [ME, { favHs: { length: X } }])));
  ok('회원정보: 예치금 → 거절', denied(await call(cust, 'updateMember', [ME, { deposit: 9999999 }])));
  ok('회원정보: 등급·승인 → 거절', denied(await call(cust, 'updateMember', [ME, { grade: 9, approved: true }])));
  ok('회원정보: 남의 회원 → 거절', denied(await call(cust, 'updateMember', [OTHER, { name: 'x' }])));
  r = await call(cust, 'updateMember', [ME, { name: 'PW TEST 공격자', favHs: [] }]);
  ok('회원정보: 정상 고치기는 됨', r.ok, r.v || r.why);

  // 6 돈·남의 자료
  for (const [fn, args] of [['adjustDeposit', [ME, 100000, 'x', 'IN']], ['confirmDeposit', ['d1']], ['linkBankIn', ['bkT1', 'd1']], ['addCharge', [OID, { type: 'ETC', amount: -1 }]], ['issueCoupon', [ME, 'c1']], ['setBizState', [ME, 'OK']]])
    ok('고객이 관리자 기능 부르기 거절: ' + fn, denied(await call(cust, fn, args)));
  ok('고객 상태 바꾸기: 결제완료로 → 거절', denied(await call(cust, 'setStatus', [OID, 'PAID'])));
  ok('무통장 결제라고 속이기 → 거절', denied(await call(cust, 'pay', [OID, { method: 'bank', actor: '관리자' }])));
  ok('남의 주문 고치기 → 거절', denied(await call(cust, 'updateOrder', [VID, { memo: 'x' }])));
  ok('남의 주문 취소 → 거절', denied(await call(cust, 'setStatus', [VID, 'CANCEL'])));
  const mine = await engine.read(() => engine.viewDb(cust, {}));
  ok('내 자료에 남의 주문·남의 회원 없음', !(mine.orders || []).some(o => o.memberId !== ME) && (mine.members || []).every(m => m.id === ME), { orders: (mine.orders || []).length, members: (mine.members || []).length });
  let sv = ''; try { await engine.save(cust, [{ coll: 'orders', id: VID, row: { id: VID, memberId: ME } }], []); sv = '받음'; } catch (e) { sv = e.why || e.message; }
  ok('저장 길로 남의 주문 가로채기 → 거절', sv !== '받음' && order(VID).memberId === OTHER, sv);

  // 7 결제 금액·중복
  await call(adm, 'adjustDeposit', [ME, 50000, 'PW TEST 충전', 'IN']);
  r = await call(adm, 'addCharge', [OID, { type: 'ETC', name: 'PW TEST 청구', amount: 30000 }]);
  const cid = order(OID).charges.filter(c => c.state === 'WAIT').map(c => c.id), d0 = me().balance;
  const three = await Promise.all([0, 1, 2].map(() => call(cust, 'pay', [OID, { chargeIds: cid, method: 'deposit', amount: 1, total: 1 }])));
  const d1 = me().balance;
  ok('같은 결제 동시 3번 → 예치금은 청구액만큼 한 번만 빠짐(고객이 보낸 금액 1원은 무시)', cid.length === 1 && d0 - d1 === 30000, { 청구: cid.length, before: d0, after: d1, 응답: three.map(x => (x.ok ? (x.v && x.v.ok === false ? x.v.why : '됨') : x.why)) });
  await call(cust, 'pay', [OID, { chargeIds: cid, method: 'deposit' }]);
  ok('끝난 결제를 다시 요청해도 더 빠지지 않음', me().balance === d1, me().balance);
  const rf = await Promise.all([0, 1, 2].map(() => call(cust, 'requestRefund', [ME, d1, { bank: 'PW TEST', account: '0', holder: 'PW TEST' }])));
  const reqs = (engine.PW().db.refundReqs || []).filter(x => x.memberId === ME && !/DONE|REJECT|CANCEL/.test(String(x.state)));
  ok('환불 신청 동시 3번 → 잔액을 넘겨 걸리지 않음', reqs.reduce((s, x) => s + (+x.amount || 0), 0) <= d1, { 잔액: d1, 신청: reqs.map(x => [x.amount, x.state]), 응답: rf.map(x => (x.ok ? (x.v && x.v.ok === false ? x.v.why : '됨') : x.why)) });
  ok('잔액보다 큰 환불 신청 → 안 됨', (x => !x.ok || (x.v && x.v.ok === false))(await call(cust, 'requestRefund', [ME, 99999999, { bank: 'x', account: '0', holder: 'x' }])));

  // 8 손님 자료·변경 내역·저장 길
  await engine.system(PW => { PW.db.coupons.push({ id: 'cpT', name: 'PW TEST 쿠폰', code: 'SECRET-CODE', value: 3000, use: true }); return true; });
  const g = await engine.read(() => engine.viewDb(guest, {}));
  ok('손님 자료: 쿠폰 등록 번호 없음 · 주문·회원 0건', (g.coupons || []).length > 0 && !(g.coupons || []).some(c => 'code' in c) && !(g.orders || []).length && !(g.members || []).length, { coupons: (g.coupons || []).length });
  const a = await engine.read(() => engine.viewDb(adm, {}));
  ok('관리자 자료: 쿠폰 등록 번호는 그대로 보임', (a.coupons || []).some(c => c.code === 'SECRET-CODE'));
  const before = await engine.currentRev();
  await call({ kind: 'member', id: OTHER, name: '피해자' }, 'createOrder', [{ type: 'delivery', items: [item()] }, true]);
  const chG = await engine.changesSince(guest, before), chC = await engine.changesSince(cust, before), chA = await engine.changesSince(adm, before);
  ok('(견줌) 관리자 변경 내역에는 그 주문이 실림', (chA.changes || []).some(x => x.coll === 'orders' && x.row), { full: chA.full, n: (chA.changes || []).length });
  const leak = c => (c.changes || []).filter(x => x.coll && !['banners', 'recoms', 'shopCats', 'shopSites', 'events', 'popups', 'pages', 'mallCats', 'mall', 'coupons', 'reviews', 'posts', 'nodata'].includes(x.coll));
  ok('손님 변경 내역에 남의 주문 번호 없음', !leak(chG).length, leak(chG).slice(0, 3));
  ok('다른 고객 변경 내역에 남의 주문 내용 없음(번호만)', !leak(chC).some(x => x.row || x.v), leak(chC).slice(0, 3));
  r = await call(cust, 'updateOrder', [OID, { items: [Object.assign({}, JSON.parse(JSON.stringify(order(OID).items[0])), { _kept: true, cod: 777, state: 'ARRIVED' })].concat(order(OID).items.slice(1)) }]);
  ok('안쪽 표식(_kept)으로 잠긴 칸 검사 건너뛰기 → 안 통함', order(OID).items[0].cod !== 777 && order(OID).items[0].state !== 'ARRIVED', { r: r.ok ? r.v && r.v.ok : r.why, cod: order(OID).items[0].cod, state: order(OID).items[0].state });
  ok('파일 주소: 바깥 도메인 거절', denied(await call(cust, 'setDestDoc', [OID, 'docsInside', { name: 'a.pdf', data: 'https://evil.example/api/files/f' + '0'.repeat(32) }])));
  const b2 = await engine.currentRev();
  const mineNew = await call(cust, 'createOrder', [{ type: 'delivery', items: [item()] }, false]);
  const chM = await engine.changesSince(cust, b2);
  ok('내 주문이 바뀌면 내 변경 내역에는 실림', (chM.changes || []).some(x => x.coll === 'orders' && x.row && x.row.memberId === ME), (chM.changes || []).length);
  const r0 = reads; let why = ''; try { await engine.save(cust, [{ coll: 'zz', id: '1', row: { id: '1' } }], []); } catch (e) { why = e.why; } await engine.read(() => 1);
  ok('저장 길: 없는 자료 이름 거절 · 엔진을 다시 읽게 만들지 않음', !!why && reads === r0 && !('zz' in engine.PW().db), { why, reload: reads - r0 });
  const cadm = { kind: 'admin', id: 'ad1', name: '센터장', role: '센터장', perms: ['환경설정'] };
  why = ''; try { await engine.save(cadm, [{ coll: 'settings', id: 'x', row: { id: 'x' } }], []); } catch (e) { why = e.why; }
  ok('저장 길: 설정 묶음을 배열로 덮어쓰기 거절', !!why && !Array.isArray(engine.PW().db.settings), why);

  // 9 관리자 메모
  await engine.system(PW => { PW.order(OID).adminMemo = 'PW TEST 관리자만'; return true; });
  const m2 = await engine.read(() => engine.viewDb(cust, {}));
  ok('고객 자료에 관리자 메모 없음', !JSON.stringify(m2.orders).includes('관리자만'));

  // 10 화면 쪽(정적 확인)
  const fs = require('fs'), rd = f => fs.readFileSync(path.join(__dirname, '..', '..', f), 'utf8');
  ok('관리자 팝업: 상품번호를 esc 로 감쌈', /const pno = \(it, i\) => esc\(/.test(rd('admin/js/order-pop.js')));
  ok('관리자 문서 보기: 형식 검사 뒤에만 iframe', /화면에서 열 수 없는 형식의 파일입니다/.test(rd('admin/js/order-pop.js')));
  ok('관리자 등록증 보기: 사진·PDF 만 blob 으로', /b\.type\) \? URL\.createObjectURL\(b\) : ''/.test(rd('admin/js/member.js')));
  ok('작업자 모바일: 수량을 esc 로', !/× \$\{hit\.item\.qty\}|× \$\{i\.qty\}/.test(rd('admin/m/m.js')));
  console.log('보안 재점검: ' + pass + '/' + (pass + fail) + ' 통과');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('ERR', e && e.stack); process.exit(1); });
