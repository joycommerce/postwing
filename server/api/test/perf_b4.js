/* b4 성능·정합 재기: 주문 N건(기본 30000)과 딸린 기록(결제·장부·알림·포장)을 넣고
   ① 관리자 첫 자료(일하는 몫 window) vs 전체(full=1): 크기·시간  ② 업무 함수 한 번(건 단위 저장) 시간 · 전체 직렬화로 떨어진 횟수
   ③ 검색(/api/pw/rows: 옛 주문 번호·보관 주문·회원별) 시간  ④ 바뀐 건만 받기(/api/pw/changes)  ⑤ MySQL 에서 다시 읽은 자료 = 메모리 자료(건 단위 저장이 빠뜨린 것 없음)
   실행: node test/perf_b4.js [N=30000] [--serve]
     --serve: 다 넣은 뒤 API 를 8788 에 띄워 두고 접속 정보 한 줄(JSON)을 찍음 — 화면 시험(browser_b4.py)이 첫 화면 시간을 잼. 표준입력이 닫히면 닫음 */
'use strict';
const crypto = require('crypto');
const http = require('http');
const zlib = require('zlib');
const { createDB } = require('mysql-memory-server');
const { migrate } = require('../scripts/migrate');
const { createApp } = require('../src/app');
const { makePool } = require('../src/db');
const { hashPassword } = require('../src/secure');
const N = +process.argv[2] || 30000, SERVE = process.argv.includes('--serve');
const out = SERVE ? (...a) => console.error(...a) : console.log;
(async () => {
  const mdb = await createDB({ logLevel: 'ERROR' });
  const dbc = { host: '127.0.0.1', port: mdb.port, user: mdb.username, password: '', database: mdb.dbName, connectionLimit: 5 };
  let pool, server;
  const res = {};
  try {
    await migrate(dbc, () => {});
    pool = makePool(dbc);
    const rnd = () => crypto.randomBytes(32);
    const app = createApp({ db: dbc, encKey: rnd(), hmacKey: rnd(), sessionKey: rnd(), cookieSecure: false, origins: ['https://postwing.co.kr'], allowLocalhost: true, memberHours: 12, adminHours: 8,
      loginMaxFail: 5, loginIpMaxFail: 30, loginWindowMin: 15, checkPerMin: 100, registerPerMin: 100, findPerMin: 100, pwPerMin: 100000 }, pool);
    server = await new Promise(ok => { const s = app.listen(SERVE ? +(process.env.PERF_PORT || 8788) : 0, SERVE ? 'localhost' : '127.0.0.1', () => ok(s)); });
    const base = 'http://' + (SERVE ? 'localhost' : '127.0.0.1') + ':' + server.address().port;
    const pw = 'Perf!' + crypto.randomBytes(6).toString('hex');
    await pool.execute("INSERT INTO admins (id, login_id, pw_hash, name, role, center_ids, use_yn, created_at) VALUES ('ad1','admin',?,'대표님','대표',JSON_ARRAY(),1,NOW())", [await hashPassword(pw)]);
    let ck = '';
    const req = async (m, p, b, h) => { const r = await fetch(base + p, { method: m, headers: Object.assign({ Origin: 'https://postwing.co.kr', 'Content-Type': 'application/json', Cookie: ck }, h || {}), body: b ? JSON.stringify(b) : undefined });
      const sc = r.headers.getSetCookie(); if (sc.length) ck = sc.map(c => c.split(';')[0]).join('; '); return r; };
    await req('POST', '/api/admin/login', { loginId: 'admin', pw });
    const eng = app.locals.engine;

    /* 자료 넣기: 회원 N/20 명, 주문 N 건(1년에 고르게 — 45일 넘은 것은 대부분 출고완료·30일 넘으면 보관), 주문마다 결제·장부·알림 2·포장 1 */
    let t = Date.now();
    const pad = n => String(n).padStart(2, '0');
    const at = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    const M = Math.max(10, Math.round(N / 20));
    await eng.system(PW => {
      for (let i = 0; i < M; i++) PW.db.members.push({ id: 'PM' + i, loginId: 'perf' + i, box: 'PX' + (10000 + i), name: '성능' + i, nameEn: 'PERF ' + i, phone: '010-0000-' + String(i).padStart(4, '0'), email: 'perf' + i + '@example.com', kind: 'person', grade: 1, balance: 0, point: 0, approved: true, addrBook: [], inquiries: [], coupons: [], joined: '2025-12-01' });
    });
    res.members = M;
    const now = Date.now(), ST_NEW = ['REQ', 'IN_PROG', 'IN_DONE', 'PACK', 'PAY_WAIT', 'PAID', 'OUT_READY', 'OUT_DONE'];
    const CH = 3000;
    for (let s = 0; s < N; s += CH) {
      await eng.system(PW => {
        const d = PW.db;
        for (let i = s; i < Math.min(N, s + CH); i++) {
          const ageDays = Math.floor((N - 1 - i) / N * 365), cd = new Date(now - ageDays * 86400000 - (i % 600) * 60000), c = at(cd), mid = 'PM' + (i % M);
          let st = ageDays > 45 ? (i % 40 === 0 ? 'CANCEL' : 'OUT_DONE') : ST_NEW[i % ST_NEW.length];
          const id = 'PF' + String(i).padStart(7, '0');
          const o = { id, type: i % 50 === 0 ? 'stock' : 'delivery', memberId: mid, centerId: 'WH', methodId: 'SEA', status: st, created: c, updated: c, autoPay: false, centerMemo: '', dest: null,
            receiver: { kind: 'person', nameKo: '받는이' + i, nameEn: 'RCV ' + i, phone: '010-1111-' + String(i % 10000).padStart(4, '0'), pccc: 'P' + String(100000000000 + i), zip: '04001', addr: '서울 마포구 월드컵북로 ' + (i % 300) + ', 101호', memo: '' },
            items: [1, 2].map(k => ({ shop: 'Taobao', tracking: 'PT' + i + 'K' + k, carrier: '中通(ZTO)', name: '생활용품 ' + k, nameEn: 'Item ' + k, category: '생활용품', qty: 2, price: 30, state: st === 'REQ' ? 'WAIT' : 'ARRIVED' })),
            addons: [], charges: st === 'REQ' || st === 'IN_PROG' || st === 'IN_DONE' || st === 'PACK' ? [] : [{ id: 'PC' + i, type: 'SHIP', amount: 6830, state: st === 'PAY_WAIT' ? 'WAIT' : 'PAID', method: 'deposit', created: c, paidAt: st === 'PAY_WAIT' ? '' : c, memo: '' }],
            boxes: [{ w: 1.2, l: 30, wd: 20, h: 10 }], log: [1, 2, 3].map(k => ({ at: c, by: '관리자', text: '상태 변경 ' + k })), adminMemo: '' };
          if (st === 'OUT_DONE') { o.krTracking = '68' + String(4000000000 + i); o.krCarrier = 'CJ대한통운'; o.shippedAt = c; if (ageDays > 30) { o.archived = true; o.archivedAt = c; } }
          d.orders.unshift(o);
          if (o.charges.length && o.charges[0].state === 'PAID') {
            d.payments.unshift({ id: 'PY' + i, at: c, memberId: mid, orderId: id, chargeIds: ['PC' + i], type: 'SHIP', method: 'deposit', amount: 6830, state: 'DONE' });
            d.ledger.unshift({ id: 'LG' + i, at: c, memberId: mid, kind: 'PAY', amount: -6830, balance: 0, orderId: id, memo: '배송비 결제' });
          }
          for (let k = 0; k < 2; k++) d.notices.unshift({ id: 'NT' + i + 'x' + k, at: c, memberId: mid, orderId: id, channel: '알림톡', tpl: k ? 'PAID' : 'IN_DONE', text: '알림 ' + id, state: '모의', cost: 0 });
          d.packages.unshift({ id: 'PK' + i, at: c, orderId: id, memberId: mid, tracking: 'PT' + i + 'K1', weight: 1.2, photos: [] });
        }
      });
    }
    eng._internal.reloadNow(); await eng.read(() => null);   // 넣은 자료를 한 번 다시 읽어 확장 파일의 칸 채우기(ensure)까지 저장 — 뒤의 정합 견줌이 업무 함수 몫만 보게
    const [[cnt]] = await pool.query("SELECT COUNT(*) n FROM pw_rows");
    res.seed = { orders: N, rows: cnt.n, ms: Date.now() - t };
    out('자료 넣기: 주문', N, '건 · pw_rows', cnt.n, '줄 ·', Date.now() - t, 'ms');

    /* ① 관리자 첫 자료: window vs full */
    const get = (p, gz) => new Promise((ok, no) => { const t0 = Date.now(); http.get(base + p, { headers: { Origin: 'https://postwing.co.kr', Cookie: ck, 'Accept-Encoding': gz ? 'gzip' : 'identity' } }, r => { const a = []; r.on('data', d => a.push(d)); r.on('end', () => { const buf = Buffer.concat(a), raw = r.headers['content-encoding'] === 'gzip' ? zlib.gunzipSync(buf) : buf; ok({ ms: Date.now() - t0, sent: buf.length, raw: raw.length, json: JSON.parse(raw.toString('utf8')) }); }); }).on('error', no); });
    const mb = n => (n / 1048576).toFixed(2) + 'MB';
    await get('/api/pw/state?scope=admin', true);   // 엔진 데우기(처음 읽기)
    for (const [name, p] of [['전체(full=1, b3 까지의 방식)', '/api/pw/state?scope=admin&full=1'], ['일하는 몫(window, b4)', '/api/pw/state?scope=admin']]) {
      const r = await get(p, true), o = r.json.db.orders.length, w = r.json.db.__win;
      res[p.includes('full') ? 'full' : 'window'] = { ms: r.ms, gzip: r.sent, raw: r.raw, orders: o };
      out('관리자 첫 자료', name, ':', r.ms, 'ms · 전송(gzip)', mb(r.sent), '· 원본', mb(r.raw), '· 주문', o, '건', w ? '· 창 ' + w.from + ' 부터 · 빠진 주문 ' + w.hidden.orders + '건(상태 묶음 ' + w.buckets.length + ')' : '');
    }

    /* ② 업무 함수 한 번(주문 메모) — 건 단위 저장 */
    const one = async fn => { const t0 = Date.now(); const r = await req('POST', '/api/pw/call', { scope: 'admin', fn: fn[0], args: fn[1] }); const j = await r.json(); return [Date.now() - t0, j.ok, (j.changes || []).length]; };
    const ts = [];
    for (let i = 0; i < 5; i++) ts.push((await one(['setAdminMemo', ['PF0000001', '메모 ' + i, '대표님']]))[0]);
    const ts2 = [];
    for (let i = 0; i < 3; i++) ts2.push((await one(['adjustDeposit', ['PM' + i, 1000, 'b4 성능', 'CHARGE']]))[0]);
    // 여러 꼴의 변경(새 주문 앞에 붙임·입고·청구·결제·노데이터·직접 저장) — 뒤의 정합 견줌이 이것들까지 봄
    const flowT = Date.now(), flow = [];
    const cj = async (fn, args) => { const r = await req('POST', '/api/pw/call', { scope: 'admin', fn, args }); const j = await r.json(); flow.push(fn + ':' + (j.ok ? 'ok' : j.why)); return j.result; };
    const no = await cj('createOrder', [{ type: 'delivery', memberId: 'PM1', centerId: 'WH', methodId: 'SEA', autoPay: false, centerMemo: '', receiver: { kind: 'person', nameKo: '성능', nameEn: 'PERF', phone: '010-2222-3333', pccc: 'P123412341234', zip: '04001', addr: '서울', memo: '' },
      items: [{ shop: 'Taobao', tracking: 'B4FLOW001', carrier: '中通(ZTO)', name: '컵', nameEn: 'Cup', category: '생활용품', qty: 1, price: 10 }], addons: [], actor: '대표님' }, true]);
    const oid = no && (no.id || no);
    await cj('scanInbound', [{ tracking: 'B4FLOW001', weight: 1.1, rack: 'A-001', worker: '대표님' }]);
    await cj('startPack', [oid, '대표님']);
    await cj('addCharge', [oid, { type: 'SHIP', boxes: [{ w: 1.1, l: 30, wd: 20, h: 10 }], actor: '대표님' }]);
    await cj('adjustDeposit', ['PM1', 50000, 'b4 결제용', 'CHARGE']);
    await cj('pay', [oid, { method: 'deposit', actor: '대표님' }]);
    await cj('scanInbound', [{ tracking: 'B4NODATA' + Date.now(), weight: 0.3, worker: '대표님' }]);
    const st = (await get('/api/pw/state?scope=admin&full=1')).json, cur = st.db.orders.find(o => o.id === 'PF0000003');
    const row = Object.assign({}, cur, { adminMemo: '직접 저장 b4' });
    let rs = await req('POST', '/api/pw/save', { scope: 'admin', items: [{ coll: 'orders', id: cur.id, row, prev: eng.fnv(JSON.stringify(cur)) }], kv: [] }); flow.push('save:' + rs.status);
    res.flow = { calls: flow, ms: Date.now() - flowT };
    out('여러 꼴의 변경:', flow.join(' · '));
    res.call = { memo: ts, deposit: ts2, fullDiff: eng.stats.fullDiff };
    out('업무 함수 한 번(주문 메모):', ts.join('/'), 'ms · 예치금 지급(장부 새 줄):', ts2.join('/'), 'ms · 전체 직렬화로 떨어진 횟수', eng.stats.fullDiff);

    /* ③ 검색 */
    const old = 'PF' + String(5).padStart(7, '0');
    let r = await get('/api/pw/rows?coll=orders&ids=' + old, true);
    res.search = { byId: r.ms }; out('옛 주문 번호로 찾기(' + old + '):', r.ms, 'ms ·', (r.json.rows.orders || []).length, '건 · 딸린 기록', Object.keys(r.json.rows).filter(k => k !== 'orders').map(k => k + ' ' + r.json.rows[k].length).join(', '));
    r = await get('/api/pw/rows?coll=orders&q=' + encodeURIComponent('PT5K1'), true);
    res.search.byTrk = r.ms; out('트래킹 번호 글 검색(PT5K1):', r.ms, 'ms ·', r.json.total, '건(포함 검색이라 PT5K1x 도)');
    r = await get('/api/pw/rows?coll=orders&archived=1&size=2000', true);
    res.search.archived = { ms: r.ms, total: r.json.total, page: (r.json.rows.orders || []).length }; out('보관(출고완료 30일후) 첫 쪽:', r.ms, 'ms · 모두', r.json.total, '건 중', (r.json.rows.orders || []).length, '건 · 전송', mb(r.sent));
    r = await get('/api/pw/rows?coll=*&memberId=PM3', true);
    res.search.member = r.ms; out('회원 한 명의 옛 기록 전부(PM3):', r.ms, 'ms ·', Object.keys(r.json.rows).map(k => k + ' ' + r.json.rows[k].length).join(', '));

    /* ④ 바뀐 건만 받기 */
    const s0 = (await get('/api/pw/rev')).json.rev;
    await one(['setAdminMemo', ['PF0000002', '바뀐 건만', '대표님']]);
    r = await get('/api/pw/changes?scope=admin&since=' + s0, true);
    res.changes = { ms: r.ms, bytes: r.raw, n: (r.json.changes || []).length }; out('3초 받기(since 뒤 바뀐 건):', r.ms, 'ms ·', r.raw, 'B ·', (r.json.changes || []).length, '건 (전체 받기였다면', mb(res.window.raw), ')');

    /* ⑤ 정합: 엔진 메모리 자료 = MySQL 에 쓴 자료(확장 파일 칸 채우기 없이 그대로 읽어 견줌) — 건 단위 저장이 빠뜨린 건·칸·순서가 없는지 */
    const snapMem = eng._internal.serialize(eng.PW().db), dbNow = await eng._internal.readDb();
    delete dbNow.admins; const memDb = Object.assign({}, eng.PW().db); delete memDb.admins;
    const snapDb = eng._internal.serialize(dbNow);
    const d = eng._internal.diff(snapDb, snapMem).filter(c => !(c.t === 'kv' && (c.k === 'rev')) && c.coll !== 'admins' && !(c.t === 'order' && c.coll === 'admins'));
    const orderSame = Object.keys(snapMem.order).filter(c => c !== 'admins').every(c => snapMem.order[c] === snapDb.order[c]);
    res.consistent = { diff: d.length }; res.orderSame = orderSame;
    if (d.length && process.env.PERF_DEBUG) console.error('차이 예:', JSON.stringify(d.slice(0, 3)).slice(0, 1500));
    out('MySQL 에 쓴 자료 = 메모리 자료:', d.length === 0 ? '같음(차이 0건)' : '다름 ' + d.length + '건', '· 배열 순서', orderSame ? '같음' : '다름', '· 전체 직렬화로 떨어진 횟수', eng.stats.fullDiff, eng.stats.fullWhy || '');
    if (SERVE) {
      console.log(JSON.stringify({ ready: true, base, pw, res }));
      await new Promise(ok => { process.stdin.on('end', ok); process.stdin.on('close', ok); process.stdin.resume(); });
    } else {
      const okAll = res.consistent.diff === 0 && res.orderSame && res.window.raw < res.full.raw;
      console.log('b4 성능 시험:', okAll ? '통과' : '실패', JSON.stringify({ window: res.window, full: res.full, fullDiff: res.call.fullDiff }));
      if (!okAll) process.exitCode = 1;
    }
  } finally {
    if (server) await new Promise(ok => server.close(ok)); if (pool) await pool.end(); await mdb.stop();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
