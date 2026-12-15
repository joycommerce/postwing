/* 매니·인패킹(위해 매니페스트 · 인보이스/패킹) 공용 함수 시험 — 12/16
   shared/store*.js 를 vm 에 올려 PW.shipManifestRows · PW.inPackBooks 를 바로 부름(서버·DB 없음)
   시험 자료: PW TEST 회원 2명 · 주문 2건 · 박스 3개(회원 A 2박스, 회원 B 1박스) · 파렛트 1개
   실행: node test/flow_inpack.js */
'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');

const results = [];
function check(name, cond, info) {
  results.push({ name, ok: !!cond });
  console.log((cond ? '  통과 ' : '  실패 ') + name + (info !== undefined ? '  → ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 240) : ''));
}
const SHARED = path.join(__dirname, '..', '..', '..', 'shared');
function makePW() {
  const mem = {}, sess = {};
  const ls = s => ({ getItem: k => (k in s ? s[k] : null), setItem: (k, v) => { s[k] = String(v); }, removeItem: k => { delete s[k]; } });
  const ctx = { console: { log() {}, info() {}, warn() {}, error: console.error }, localStorage: ls(mem), sessionStorage: ls(sess), Date, Math, JSON };
  ctx.window = ctx; vm.createContext(ctx);
  const run = f => vm.runInContext(fs.readFileSync(path.join(SHARED, f), 'utf8'), ctx, { filename: 'shared/' + f });
  run('store.js'); ctx.PW.EXT.forEach(n => run('store.' + n + '.js'));
  return ctx.PW;
}

const PW = makePW();
PW.db.settings.company.shipperEn = 'PW TEST SHIPPER';
PW.db.members.push(
  { id: 'mPT1', loginId: 'pwtest1', box: 'PWT001', name: 'PW TEST 가', nameEn: 'PW TEST A', bizNameEn: 'PW TEST CO A', bizNo: '000-00-00001', bizAddrEn: 'PW TEST ADDR A', phone: '010-0000-0001', email: 'pwtest1@example.com', zip: '00001', addr: 'PW TEST 주소 가', kind: 'biz', addrBook: [], inquiries: [], senders: [], favHs: [] },
  { id: 'mPT2', loginId: 'pwtest2', box: 'PWT002', mark: 'PWTMARK', name: 'PW TEST 나', nameEn: 'PW TEST B', addrEn: 'PW TEST ADDR B', phone: '010-0000-0002', managerPhone: '010-0000-0099', zip: '00002', addr: 'PW TEST 주소 나', kind: 'person', addrBook: [], inquiries: [], senders: [], favHs: [] });
const mk = (memberId, items) => PW.createOrder({ type: 'delivery', memberId, centerId: 'WH', methodId: 'SEA', receiver: { nameKo: 'PW TEST' }, items: items.map(a => ({ name: 'PW TEST ' + a[0], nameEn: 'PW TEST ' + a[0], nameCn: 'PW测试' + a[0], hs: a[3] || '6110200000', qty: a[1], price: a[2], url: 'https://example.com/pwtest/' + a[0], img: 'https://example.com/pwtest/' + a[0] + '.jpg' })) }, true);
const A = mk('mPT1', [['양말', 30, 3.7], ['쿠션', 10, 30, '9404900000']]);
const B = mk('mPT2', [['스티커', 100, 0.1, '4811490000']]);
[A, B].forEach(id => { PW.order(id).status = 'PAID'; });
check('PW TEST 주문 2건 만들기', !!PW.order(A) && !!PW.order(B), [A, B]);
let r = PW.savePacking(A, { boxes: [{ no: 1, items: [{ idx: 0, qty: 30 }, { idx: 1, qty: 4 }], w: 12.5, l: 50, wd: 40, h: 30 }, { no: 2, items: [{ idx: 1, qty: 6 }], w: 8, l: 60, wd: 40, h: 50 }], pallets: [{ no: 1, boxes: [1, 2], l: 110, wd: 110, h: 100, w: 25 }] }, '관리자');
check('회원 가: 박스 2개 · 파렛트 1개 저장', r.ok, r);
r = PW.savePacking(B, { boxes: [{ no: 1, items: [{ idx: 0, qty: 100 }], w: 3.2, l: 30, wd: 20, h: 20 }] }, '관리자');
check('회원 나: 박스 1개 저장', r.ok, r);
const stBefore = [A, B].map(id => PW.order(id).status).join(',');

/* 위해 매니페스트 */
const man = PW.shipManifestRows([A, B], { shipDate: '2026-12-09', departDate: '2026-12-07' });
const R = man.rows;
check('매니페스트 시트 이름', man.name === '위해 매니페스트 양식', man.name);
check('1줄 제목 · 2줄 선적예정일·요일(12월09일 수요일)', R[0][0] === 'M  A  N  I  F  E  S  T' && R[1][0] === '선적예정일:' && R[1][1] === '12월09일' && R[1][2] === '수요일', R[1].slice(0, 3));
check('3줄 머리글 25칸(정답지 글자 그대로)', R[2].length === 25 && R[2][0] === '광주출발날짜' && R[2][3] === '표시' && R[2][10] === '내용물 (연락처)' && R[2][24] === '收货方地址', R[2]);
check('줄 수 = 제목 3 + 마크 2 + TOTAL 1', R.length === 6, R.length);
check('마크: 회원 가 = 사서함번호 PWT001 · 회원 나 = 회원 마크 PWTMARK', R[3][3] === 'PWT001' && R[4][3] === 'PWTMARK', [R[3][3], R[4][3]]);
check('첫 줄에만 광주출발날짜·SHIPPER(설정값)·出货星期', R[3][0] === '12월07일' && R[3][1] === 'PW TEST SHIPPER' && R[3][22] === '星期三' && R[4][0] === '' && R[4][1] === '', [R[3][0], R[3][1], R[3][22]]);
check('CONSIGNEE: 영문 상호 → 영문 이름', R[3][2] === 'PW TEST CO A' && R[4][2] === 'PW TEST B', [R[3][2], R[4][2]]);
check('C/T·KG·CBM(회원 가 2박스 20.5kg 0.18CBM · 회원 나 1박스 3.2kg 0.01CBM)', R[3][7] === 2 && R[3][8] === 20.5 && R[3][9] === 0.18 && R[4][7] === 1 && R[4][8] === 3.2 && R[4][9] === 0.01, [R[3].slice(7, 10), R[4].slice(7, 10)]);
check('빠레트: 회원 가 1 · 회원 나 빈칸', R[3][4] === 1 && R[4][4] === '', [R[3][4], R[4][4]]);
check('담당자 연락처: 담당자 휴대폰 → 회원 전화', R[3][13] === '010-0000-0001' && R[4][13] === '010-0000-0099');
check('빈칸: 颜色·배송 업체·결재방식·청구금액 3칸·추가금액·BAF·运单号件数·发货地·发货方抬头', [5, 6, 12, 14, 15, 16, 17, 18, 20, 21, 23].every(i => R[3][i] === '' && R[4][i] === ''));
const T = R[5];
check('TOTAL: 빠레트 1 · C/T 3 · KG 23.7 · CBM 0.19', T[0] === 'TOTAL' && T[4] === 1 && T[7] === 3 && T[8] === 23.7 && T[9] === 0.19, T.slice(0, 10));
check('병합: A1:Y1 · M2:Y2 · A4:A5 · B4:B5 · U·V·W 4~5', ['A1:Y1', 'M2:Y2', 'A4:A5', 'B4:B5', 'U4:U5', 'V4:V5', 'W4:W5'].every(x => man.merges.includes(x)), man.merges);
check('Shipper 를 창에서 바꾸면 그 값', PW.shipManifestRows([A], { shipper: 'PW TEST OTHER' }).rows[3][1] === 'PW TEST OTHER');

/* 인보이스·패킹 */
const books = PW.inPackBooks([A, B], { shipDate: '2026-12-09' });
check('마크마다 1개(2개)', books.length === 2 && books[0].mark === 'PWT001' && books[1].mark === 'PWTMARK', books.map(b => b.mark));
const iv = books[0].invoice.rows, pk = books[0].packing.rows, pro = books[0].pro.rows;
check('시트 이름 INVOICE · PACKING · PACKING PRO', books[0].invoice.name === 'INVOICE' && books[0].packing.name === 'PACKING' && books[0].pro.name === 'PACKING PRO');
check('INVOICE 위쪽 서식 자리(A1·A2·G2·A6·A11·A12·A13·D13·D14·A15·D15·A17·D17·G17·H17·I17·J17·K17·A18)',
  iv[0][0] === 'COMMERCIAL INVOICE' && iv[1][0] === '① Shipper / Exporter' && iv[1][6] === '⑧ No. & date of invoice' && iv[3][6] === '⑨ No. & date of L/C' && iv[5][0] === '② For account & risk of Messers' && iv[5][6] === '⑩ L/C issuing bank' && iv[8][6] === '⑪ Remarks'
  && iv[10][0] === '③ Notify party' && iv[11][0] === 'SAME AS ABOVE' && iv[12][0] === '④ Port of loading' && iv[12][3] === '⑤ Final destination' && iv[13][3] === 'INCHON,KOREA' && iv[14][0] === '⑥ Carrier' && iv[14][3] === '⑦ Sailing on or about'
  && iv[16][0] === '⑫ Mark and numbers' && iv[16][3] === '⑬ Description of Goods' && iv[16][6] === 'HS CODE' && iv[16][7] === '인증보유' && iv[16][8] === '⑭ Quantity' && iv[16][9] === '⑮ unit-prics' && iv[16][10] === '⑯ Amount' && iv[17][0] === 'of PKGS');
check('INVOICE A3 Shipper · A7 영문 상호+사업자번호 · A8 영문 주소 · G16 선적예정일', iv[2][0] === 'PW TEST SHIPPER' && iv[6][0] === 'PW TEST CO A 000-00-00001' && iv[7][0] === 'PW TEST ADDR A' && iv[15][6] === '2026-12-09', [iv[2][0], iv[6][0], iv[7][0], iv[15][6]]);
check('INVOICE 18줄: D 수량 40 · I 박스 2 · K 금액 411.00', iv[17][3] === '40' && iv[17][8] === '2' && iv[17][10] === '411.00', iv[17]);
check('INVOICE 품목 줄 20줄부터 2줄(Mark·품번·영문명·HS·N PCS·x(￥)·y(￥))', iv[19][1] === 'PWT001' && iv[19][2] === String(PW.order(A).items[0].proNo || A + '-1') && iv[19][3] === 'PW TEST 양말' && iv[19][6] === '6110200000' && iv[19][8] === '30 PCS' && iv[19][9] === '3.7(￥)' && iv[19][10] === '111(￥)'
  && iv[20][8] === '10 PCS' && iv[20][10] === '300(￥)', [iv[19], iv[20]]);
check('INVOICE TOTAL 줄(21줄): 2 CTNS · 40 PCS · 411.00(￥)', iv[21][1] === 'TOTAL' && iv[21][2] === '2 CTNS' && iv[21][8] === '40 PCS' && iv[21][10] === '411.00(￥)', iv[21]);
check('PACKING 머리글 H17 Quantity · I17 Gross-Weight · K17 Measurement · 18줄 박스·무게·CBM', pk[0][0] === 'PACKING LIST' && pk[16][7] === '⑭ Quantity' && pk[16][8] === '⑮ Gross-Weight' && pk[16][10] === '⑯ Measurement' && pk[17][7] === '2' && pk[17][8] === 20.5 && pk[17][10] === 0.18, pk[17]);
check('PACKING TOTAL: 40 PCS · 20.5 kg · 0.18 CBM', pk[21][7] === '40 PCS' && pk[21][8] === '20.5 kg' && pk[21][10] === '0.18 CBM', pk[21]);
check('PACKING PRO 머리글 11칸', pro[0].length === 11 && pro[0][0] === '箱号(화물)' && pro[0][6] === '体积(부피 cm)' && pro[0][9] === '链接(URL)' && pro[0][10] === '链接(URL)', pro[0]);
check('PACKING PRO 박스 1(2줄) · 박스 2(1줄): 둘째 줄 박스 칸 비움', pro.length === 5 && pro[1][0] === A + '-1' && pro[1][6] === '50 * 40 * 30' && pro[1][7] === 0.06 && pro[1][8] === 12.5 && pro[2][0] === '' && pro[2][6] === '' && pro[2][5] === 4 && pro[3][0] === A + '-2' && pro[3][7] === 0.12, pro.slice(1, 4));
check('PACKING PRO 병합 A2:A3 · G2:G3 · H2:H3 · I2:I3', ['A2:A3', 'G2:G3', 'H2:H3', 'I2:I3'].every(x => books[0].pro.merges.includes(x)), books[0].pro.merges);
check('PACKING PRO 합계: 수량 40 · CBM 0.18 · 무게 20.5', pro[4][5] === 40 && pro[4][7] === 0.18 && pro[4][8] === 20.5, pro[4]);
const b2 = books[1];
check('회원 나: CONSIGNEE 영문 이름 · 영문 주소 · 1 CTNS · 100 PCS · 10.00(￥)', b2.invoice.rows[6][0] === 'PW TEST B' && b2.invoice.rows[7][0] === 'PW TEST ADDR B' && b2.invoice.rows[20][2] === '1 CTNS' && b2.invoice.rows[20][8] === '100 PCS' && b2.invoice.rows[20][10] === '10.00(￥)', b2.invoice.rows[20]);
check('합계가 매니페스트와 같음(C/T·KG·CBM)', books.reduce((s, b) => s + b.total.ct, 0) === man.total.ct && Math.abs(books.reduce((s, b) => s + b.total.kg, 0) - man.total.kg) < 1e-9 && Math.abs(books.reduce((s, b) => s + b.total.cbm, 0) - man.total.cbm) < 1e-9);
check('상태는 바꾸지 않음(결제완료 그대로)', [A, B].map(id => PW.order(id).status).join(',') === stBefore && stBefore === 'PAID,PAID', stBefore);
check('빈 목록 → TOTAL 0 · 책 0개', PW.shipManifestRows([], {}).rows.length === 4 && PW.inPackBooks([], {}).length === 0);

const bad = results.filter(x => !x.ok);
console.log('\n매니·인패킹 시험: 통과 ' + (results.length - bad.length) + ' / ' + results.length);
if (bad.length) { console.log('실패: ' + bad.map(x => x.name).join(' | ')); process.exit(1); }
