/* 국내 운송장 대역(환경설정 > 운송장대역폭관리) 시험 — 12/7
   [A] 업무 함수(shared/store*.js 를 vm 에 올려 바로): 끝자리 검사 숫자 · 대역 등록 꼴 · 배정 순서 · 대역 부족 · 사용안함 · 삭제 · 택배사 고르기 · 엑셀 붙여넣기 · 예전 대역 옮기기 · 손으로 넣은 번호 건너뛰기
   [B] 서버(MySQL 임시 서버 + API): 여러 사람이 한꺼번에 접수신청·번호 받기 → 같은 번호 없음, 모두 끝자리가 맞음
   실행: node test/flow_ivc.js */
'use strict';
const vm = require('vm');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const results = [];
function check(name, cond, info) {
  results.push({ name, ok: !!cond });
  console.log((cond ? '  통과 ' : '  실패 ') + name + (info !== undefined ? '  → ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 220) : ''));
}
const SHARED = path.join(__dirname, '..', '..', '..', 'shared');
function makePW(raw) {
  const mem = {}, sess = {};
  const ls = s => ({ getItem: k => (k in s ? s[k] : null), setItem: (k, v) => { s[k] = String(v); }, removeItem: k => { delete s[k]; } });
  const ctx = { console: { log() {}, info() {}, warn() {}, error: console.error }, localStorage: ls(mem), sessionStorage: ls(sess), Date, Math, JSON };
  ctx.window = ctx; vm.createContext(ctx);
  const run = f => vm.runInContext(fs.readFileSync(path.join(SHARED, f), 'utf8'), ctx, { filename: 'shared/' + f });
  run('store.js'); ctx.PW.EXT.forEach(n => run('store.' + n + '.js'));
  if (raw) { mem.pw_v2 = raw; ctx.PW.load(); }
  return { PW: ctx.PW, mem };
}
const mk = s => String(s) + (+String(s).slice(2) % 7);   // 일련번호 11자리 → CJ 12자리
const cj = n => /^\d{12}$/.test(n) && (+n.slice(2, 11)) % 7 === +n[11];   // CJ대한통운 규칙(3~11번째 자리 ÷ 7 의 나머지 = 끝자리, 실제 번호로 확인)

function partA() {
  console.log('\n[A] 업무 함수');
  const { PW, mem } = makePW();
  const d = PW.db, m = d.members[0];
  // 1) 검사 숫자 함수
  check('CJ 끝자리 계산: 50000010000 → 500000100004 (3~11번째 자리 000010000 ÷ 7 나머지 4)', PW.krNoMake('CJ대한통운', '50000010000') === '500000100004' && 10000 % 7 === 4 && PW.krNoMake('CJ대한통운', '30983127601') === '309831276011' && PW.krNoMake('CJ대한통운', '30983177600') === '309831776006', PW.krNoMake('CJ대한통운', '50000010000'));
  check('CJ 맞는 번호 통과 · 틀린 번호 거부(까닭에 맞는 끝자리)', PW.krNoCheck('CJ대한통운', '500000100004').ok && !PW.krNoCheck('CJ대한통운', '500000100001').ok && /끝자리 4/.test(PW.krNoCheck('CJ대한통운', '500000100001').why), PW.krNoCheck('CJ대한통운', '500000100001').why);
  check('CJ 12자리가 아닌 번호는 판단하지 않음(통과) · 하이픈 섞인 맞는 번호 통과', PW.krNoCheck('CJ대한통운', '50000010000').ok && PW.krNoCheck('CJ대한통운', '50000010000').rule === false && PW.krNoCheck('CJ대한통운', '5000-0010-0004').ok);
  check('규칙 없는 택배사(경동)는 아무 번호나 통과', PW.krNoCheck('경동화물', '123').ok && PW.krNoCheck('경동화물', '123').rule === false);

  // 2) 예전 기본 대역(500000100001~500000100500)은 이제 끝자리가 맞는 번호만 냄
  const b1 = d.ivcBands.find(b => b.id === 'iv1'), i1 = PW.bandInfo(b1);
  check('처음·끝이 규칙과 안 맞는 대역(기본 예시 500000100001~500)은 예전처럼 1씩 500장', i1.mode === 'raw' && i1.total === 500 && i1.next === '500000100001', i1);

  // 3) 접수신청 → 자동 배정: 순서대로·모두 맞는 번호·같은 번호 없음
  d.ivcBands.forEach(b => { b.use = false; });
  let r = PW.addBand({ title: 'PW TEST CJ 대역', centerId: 'WH', methodId: 'SEA', carrier: 'CJ대한통운', begin: mk(69000000000), end: mk(69000000030) });
  check('CJ 대역 등록(처음·끝 모두 맞는 12자리 ' + mk(69000000000) + ' ~ ' + mk(69000000030) + ')', r.ok && r.info.total === 31 && r.info.first === mk(69000000000) && r.info.last === mk(69000000030), r.ok ? r.info : r.why);
  const ids = [];
  for (let i = 0; i < 31; i++) ids.push(PW.createOrder({ memberId: m.id, centerId: 'WH', methodId: 'SEA', receiver: { nameKo: 'PW TEST' }, items: [{ name: 'PW TEST', qty: 1, price: 1, tracking: 'PWTESTIVC' + i }] }, true));
  const nos = ids.map(id => PW.order(id).krTracking);
  check('31건 모두 배정 · 모두 CJ 끝자리 맞음', nos.every(cj), nos.filter(n => !cj(n)));
  check('같은 번호 없음', new Set(nos).size === nos.length);
  check('배정 순서 = 일련번호 순서(' + mk(69000000000) + ', ' + mk(69000000001) + ', …)', nos[0] === mk(69000000000) && nos[1] === mk(69000000001) && nos.every((n, i) => i === 0 || +n.slice(0, 11) === +nos[i - 1].slice(0, 11) + 1), nos.slice(0, 3));
  // 4) 대역이 비면: 배정 안 함 + 「대역 부족」 경고 + 못 한 주문 수
  const ox = PW.createOrder({ memberId: m.id, centerId: 'WH', methodId: 'SEA', items: [{ name: 'PW TEST', qty: 1, price: 1, tracking: 'PWTESTIVCX' }] }, true);
  const al = PW.bandAlerts().find(a => a.centerId === 'WH' && a.methodId === 'SEA');
  check('대역을 다 쓰면 배정 안 함 · 대역 부족 경고(남은 0·못 한 주문 1)', !PW.order(ox).krTracking && al && al.level === 'zero' && al.miss === 1, al);
  // 5) 새 대역(끝자리 뺀 11자리 일련번호로 적음) → 경고 풀림, 다시 배정
  r = PW.addBand({ title: 'PW TEST CJ 일련번호', centerId: 'WH', methodId: 'SEA', carrier: 'CJ대한통운', begin: '69000000100', end: '69000000199' });
  check('11자리 일련번호로 적은 대역도 등록(100장)', r.ok && r.info.mode === 'serial' && r.info.total === 100 && cj(r.info.first), r.ok ? r.info : r.why);
  check('새 대역을 넣으면 그 센터·방식의 못 한 주문 기록 지움', !PW.bandAlerts().some(a => a.centerId === 'WH' && a.methodId === 'SEA' && a.miss));
  const s1 = PW.nextKrTracking('WH', 'SEA', '', ox);
  check('다음 번호 받기(팝업 단추) → 새 대역의 맞는 번호', s1.ok && s1.no === mk(69000000100) && cj(s1.no), s1);
  // 6) 겹침·꼴 검사
  r = PW.addBand({ centerId: 'WH', methodId: 'AIR', carrier: 'CJ대한통운', begin: '690000001500', end: '690000001700' });
  check('겹치는 대역 거부', !r.ok && /겹치는/.test(r.why), r.why);
  r = PW.addBand({ centerId: 'WH', methodId: 'AIR', carrier: 'CJ대한통운', begin: '690000009001', end: '690000009010' });
  check('처음·끝이 규칙에 안 맞는 12자리 대역 → 받은 번호 1씩 그대로(10장)', r.ok && r.info.mode === 'raw' && r.info.total === 10 && r.info.first === '690000009001', r.ok ? r.info : r.why);
  r = PW.addBand({ centerId: 'WH', methodId: 'AIR', carrier: 'CJ대한통운', begin: '69000002000', end: '690000020999' });
  check('시작·끝 자릿수 다름 거부', !r.ok && /자릿수가 다릅니다/.test(r.why), r.why);
  // 7) 사용안함 대역은 건너뜀 · 택배사 고르기
  const bA = PW.addBand({ title: 'PW TEST 한진', centerId: 'GZ', methodId: 'AIR', carrier: '한진택배', begin: '41000000000', end: '41000000009' }).band;
  const bB = PW.addBand({ title: 'PW TEST CJ', centerId: 'GZ', methodId: 'AIR', carrier: 'CJ대한통운', begin: '69100000000', end: '69100000009' }).band;
  d.ivcBands.filter(b => b.centerId === 'GZ' && b.methodId === 'AIR' && b !== bA && b !== bB).forEach(b => { b.use = false; });
  let t = PW.nextKrTracking('GZ', 'AIR', '', 'X1');
  check('택배사 「아무거나」 → 먼저 등록한(순번 작은) 한진 대역', t.ok && t.carrier === '한진택배' && PW.krNoCheck('한진택배', t.no).ok, t);
  t = PW.nextKrTracking('GZ', 'AIR', 'CJ대한통운', 'X2');
  check('택배사 CJ 로 고르면 CJ 대역', t.ok && t.carrier === 'CJ대한통운' && cj(t.no), t);
  PW.toggleBand(bA.id); t = PW.nextKrTracking('GZ', 'AIR', '', 'X3');
  check('한진 대역 사용안함 → 아무거나 고르면 CJ', t.ok && t.carrier === 'CJ대한통운', t);
  t = PW.nextKrTracking('GZ', 'AIR', '한진택배', 'X4');
  check('한진만 고르고 한진 대역이 사용안함 → 못 받음', !t.ok, t);
  t = PW.nextKrTracking('YW', 'AIR', '', 'X5');
  check('대역이 없는 센터·방식 → 못 받음', !t.ok);
  // 8) 삭제: 쓴 번호가 있으면 거부, 안 쓴 대역은 지움
  r = PW.deleteBand(bB.id); check('번호를 쓴 대역 삭제 거부', !r.ok && /지울 수 없습니다/.test(r.why), r.why);
  const bC = PW.addBand({ centerId: 'GZ', methodId: 'SEA', carrier: '경동화물', begin: '9000', end: '9009' }).band;
  r = PW.deleteBand(bC.id); check('안 쓴 대역 삭제', r.ok && !d.ivcBands.includes(bC));
  // 9) 규칙 없는 택배사(경동)는 예전처럼 1씩
  const bD = PW.addBand({ centerId: 'GZ', methodId: 'SEA', carrier: '경동화물', begin: '3000100', end: '3000102' }).band;
  d.ivcBands.filter(b => b.centerId === 'GZ' && b.methodId === 'SEA' && b !== bD).forEach(b => { b.use = false; });
  const k = [1, 2, 3].map(i => PW.nextKrTracking('GZ', 'SEA', '경동화물', 'K' + i).no);
  check('경동: 3000100, 3000101, 3000102', k.join() === '3000100,3000101,3000102', k);
  // 10) 엑셀 붙여넣기(한 줄에 시작·끝)
  r = PW.addBandsPaste({ title: 'PW TEST 엑셀', centerId: 'YW', methodId: 'SEA', carrier: 'CJ대한통운' }, '시작번호\t끝번호\n' + mk(69200000000) + '\t' + mk(69200000009) + '\n69300000000,69300000049\n123\t4567');
  check('엑셀 붙여넣기: 맞는 2줄 등록 · 자릿수 틀린 줄은 까닭과 함께 못 함', r.ok && r.count === 2 && r.errs.length === 1 && /자릿수가 다릅니다/.test(r.errs[0]), r);
  // 11) 손으로 넣은 번호와 같은 다음 번호는 건너뜀
  const bE = d.ivcBands.filter(b => b.centerId === 'YW' && b.methodId === 'SEA' && b.use).sort((a, b) => a.no - b.no)[0];
  const nextE = PW.bandInfo(bE).next, o1 = PW.createOrder({ memberId: m.id, centerId: 'GZ', methodId: 'SEA', items: [{ name: 'PW TEST', qty: 1, price: 1, tracking: 'PWTESTIVCM' }] }, false);
  PW.setKrTracking(o1, 'CJ대한통운', nextE, 'PW TEST');
  t = PW.nextKrTracking('YW', 'SEA', '', 'X6');
  check('이미 다른 주문에 손으로 넣은 번호(' + nextE + ')는 건너뛰고 다음 번호', t.ok && t.no !== nextE && cj(t.no), t);
  // 12) 예전 대역 옮기기: fmt 없는 대역의 「시작 + 쓴 수」로 이미 내준 번호 뒤부터 이어짐
  const raw = JSON.parse(mem.pw_v2 || JSON.stringify(PW.db));
  raw.ivcBands = [{ id: 'iv90', no: 90, title: 'PW TEST 예전', centerId: 'WH', methodId: 'LCL', carrier: 'CJ대한통운', begin: mk(50000030000), end: mk(50000030099), used: 37, use: true, created: '2026-12-01' }];
  const old = makePW(JSON.stringify(raw)).PW, ob = old.db.ivcBands[0], oi = old.bandInfo(ob);
  const lastOld = +mk(50000030000) + 36;
  check('예전 대역(처음·끝 규칙 맞음, 1씩 37장 씀) → 다음은 이미 내준 마지막 번호 ' + lastOld + ' 뒤의 맞는 번호', ob.fmt === 2 && +oi.next > lastOld && cj(oi.next) && ob.usedOld === 37, { used: ob.used, next: oi.next });
}

async function partB() {
  console.log('\n[B] 서버: 한꺼번에 여러 건');
  const { createDB } = require('mysql-memory-server');
  const { migrate } = require('../scripts/migrate');
  const { createApp } = require('../src/app');
  const { makePool } = require('../src/db');
  const { hashPassword } = require('../src/secure');
  const mdb = await createDB({ logLevel: 'ERROR' });
  const filesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pwfiles-'));
  let pool, server, port = 0;
  const dbc = { host: '127.0.0.1', port: mdb.port, user: mdb.username, password: '', database: mdb.dbName, connectionLimit: 5 };
  const rnd = () => crypto.randomBytes(32);
  const cfg = { db: dbc, encKey: rnd(), hmacKey: rnd(), sessionKey: rnd(), cookieSecure: true, cookieDomain: '', trustProxy: false, origins: ['https://postwing.co.kr'], allowLocalhost: true,
    memberHours: 12, adminHours: 8, loginMaxFail: 5, loginIpMaxFail: 30, loginWindowMin: 15, checkPerMin: 100, registerPerMin: 100, findPerMin: 40, pwPerMin: 2000, filesDir, siteUrl: 'https://postwing.co.kr', notifyUrl: '', notifyToken: '' };
  const base = () => 'http://127.0.0.1:' + port;
  function client() {
    const jar = {};
    async function call(method, p, body) {
      const h = { Origin: 'https://postwing.co.kr' }; const ck = Object.keys(jar).map(k => k + '=' + jar[k]).join('; '); if (ck) h.Cookie = ck;
      if (body !== undefined) h['Content-Type'] = 'application/json';
      const r = await fetch(base() + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
      for (const c of r.headers.getSetCookie()) { const [kv, ...attrs] = c.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i).trim(), v = kv.slice(i + 1).trim(); if (/max-age=0/i.test(attrs.join(';')) || !v) delete jar[k]; else jar[k] = v; }
      let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j };
    }
    return { post: (p, b) => call('POST', p, b === undefined ? {} : b), get: p => call('GET', p), fn: (scope, fn, ...args) => call('POST', '/api/pw/call', { scope, fn, args }) };
  }
  try {
    await migrate(dbc, () => {});
    pool = makePool(dbc);
    server = await new Promise(ok => { const s = createApp(cfg, pool).listen(0, '127.0.0.1', () => ok(s)); }); port = server.address().port;
    const apw = 'Adm!n-' + crypto.randomBytes(6).toString('hex');
    await pool.execute('INSERT INTO admins (id, login_id, pw_hash, name, role, center_ids, use_yn, created_at) VALUES (?,?,?,?,?,JSON_ARRAY(),1,NOW())', ['ad1', 'admin', await hashPassword(apw), '대표님', '대표']);
    const AD = client(); await AD.post('/api/admin/login', { loginId: 'admin', pw: apw });
    const A = client();
    let r = await A.post('/api/members/register', { loginId: 'ivctest01', pw: 'Flow#2026', name: 'PW TEST', nameEn: 'PW TEST', phone: '010-5151-6262', email: 'ivc@example.com', kind: 'person', pccc: 'P555566667777', zip: '04001', addr: '서울 마포구 PW TEST', smsOk: true, agreeTerms: true, agreePrivacy: true });
    check('준비: 회원 가입', r.status === 201 || (r.body && r.body.ok), r.body && r.body.why);
    const S = (await AD.get('/api/pw/state?scope=admin')).body;
    const wh = (S.db.ivcBands || []).filter(b => b.centerId === 'WH' && b.methodId === 'SEA' && b.use);
    check('서버: 기본 대역도 끝자리 맞는 번호만(다음 번호 CJ 규칙 맞음)', wh.length && wh.every(b => b.fmt === 2), wh.map(b => b.begin));
    for (const b of wh) await AD.fn('admin', 'toggleBand', b.id);
    r = await AD.fn('admin', 'addBand', { title: 'PW TEST 서버', centerId: 'WH', methodId: 'SEA', carrier: 'CJ대한통운', begin: '69500000000', end: '69500000024' });
    check('서버: 관리자 대역 등록(25장)', r.body.ok && r.body.result.ok && r.body.result.info.total === 25, r.body);
    const draft = i => ({ type: 'delivery', centerId: 'WH', methodId: 'SEA', autoPay: false, centerMemo: '', receiver: { kind: 'person', nameKo: 'PW TEST', nameEn: 'PW TEST', phone: '010-5151-6262', pccc: 'P555566667777', zip: '04001', addr: '서울 마포구 PW TEST', memo: '' },
      items: [{ shop: 'Taobao', tracking: 'PWTESTSV' + i, carrier: '中通(ZTO)', name: 'PW TEST', nameEn: 'PW TEST', category: '생활용품', qty: 1, price: 10 }], addons: [] });
    // 고객 접수신청 15건 + 관리자 「다음 번호 받기」 15번을 한꺼번에(25장 대역 → 25장만 나가고 5번은 못 받아야 함)
    const jobs = [];
    for (let i = 0; i < 15; i++) jobs.push(A.fn('member', 'createOrder', draft(i), true).then(x => ({ kind: 'order', x })));
    for (let i = 0; i < 15; i++) jobs.push(AD.fn('admin', 'nextKrTracking', 'WH', 'SEA', '', '').then(x => ({ kind: 'next', x })));
    const out = await Promise.all(jobs);
    const S2 = (await AD.get('/api/pw/state?scope=admin')).body;
    const orderIds = out.filter(o => o.kind === 'order').map(o => o.x.body.result);
    const fromOrders = S2.db.orders.filter(o => orderIds.includes(o.id)).map(o => o.krTracking).filter(Boolean);
    const fromNext = out.filter(o => o.kind === 'next' && o.x.body.result && o.x.body.result.ok).map(o => o.x.body.result.no);
    const all = fromOrders.concat(fromNext);
    check('동시 30건: 접수 15건 모두 생성', orderIds.filter(Boolean).length === 15, orderIds.length);
    check('동시 30건: 나간 번호 = 대역 25장 전부', all.length === 25, { orders: fromOrders.length, next: fromNext.length });
    check('동시 30건: 같은 번호 없음', new Set(all).size === all.length);
    check('동시 30건: 모두 CJ 끝자리 맞음', all.every(cj), all.filter(n => !cj(n)));
    const band = S2.db.ivcBands.find(b => b.title === 'PW TEST 서버');
    check('동시 30건: 대역 쓴 수 25 · 남은 0', band && band.used === 25, band && band.used);
  } finally {
    if (server) await new Promise(ok => server.close(ok));
    if (pool) await pool.end().catch(() => {});
    await mdb.stop().catch(() => {});
    fs.rmSync(filesDir, { recursive: true, force: true });
  }
}

(async () => {
  try { partA(); await partB(); } catch (e) { console.error(e); results.push({ name: '예외', ok: false }); }
  const bad = results.filter(r => !r.ok);
  console.log('\n운송장 대역 시험 ' + (results.length - bad.length) + '/' + results.length + ' 통과');
  process.exit(bad.length ? 1 : 0);
})();
