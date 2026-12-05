/* 성능 재기(2단계 보고서 2·3번): 주문 N건일 때 관리자 자료 받기(크기·gzip·시간)와 업무 함수 한 번(변경분만 저장) 시간
   실행: node test/perf.js [주문수=3000]   — 임시 MySQL, 끝나면 닫음 */
'use strict';
const crypto = require('crypto');
const { createDB } = require('mysql-memory-server');
const { migrate } = require('../scripts/migrate');
const { createApp } = require('../src/app');
const { makePool } = require('../src/db');
const { hashPassword } = require('../src/secure');
const N = +process.argv[2] || 3000;
(async () => {
  const mdb = await createDB({ logLevel: 'ERROR' });
  const dbc = { host: '127.0.0.1', port: mdb.port, user: mdb.username, password: '', database: mdb.dbName, connectionLimit: 5 };
  let pool, server;
  try {
    await migrate(dbc, () => {});
    pool = makePool(dbc);
    const rnd = () => crypto.randomBytes(32);
    const app = createApp({ db: dbc, encKey: rnd(), hmacKey: rnd(), sessionKey: rnd(), cookieSecure: true, origins: ['https://postwing.co.kr'], allowLocalhost: true, memberHours: 12, adminHours: 8,
      loginMaxFail: 5, loginIpMaxFail: 30, loginWindowMin: 15, checkPerMin: 100, registerPerMin: 100, findPerMin: 100, pwPerMin: 100000 }, pool);
    server = await new Promise(ok => { const s = app.listen(0, '127.0.0.1', () => ok(s)); });
    const base = 'http://127.0.0.1:' + server.address().port;
    const pw = 'Perf!' + crypto.randomBytes(6).toString('hex');
    await pool.execute("INSERT INTO admins (id, login_id, pw_hash, name, role, center_ids, use_yn, created_at) VALUES ('ad1','admin',?,'대표님','대표',JSON_ARRAY(),1,NOW())", [await hashPassword(pw)]);
    let ck = '';
    const req = async (m, p, b, h) => { const r = await fetch(base + p, { method: m, headers: Object.assign({ Origin: 'https://postwing.co.kr', 'Content-Type': 'application/json', Cookie: ck }, h || {}), body: b ? JSON.stringify(b) : undefined });
      const sc = r.headers.getSetCookie(); if (sc.length) ck = sc.map(c => c.split(';')[0]).join('; '); return r; };
    await req('POST', '/api/admin/login', { loginId: 'admin', pw });
    const eng = app.locals.engine;
    let t = Date.now();
    await eng.system(PW => {
      const tpl = PW.db.orders[0] || { id: '', type: 'delivery', memberId: 'm0', centerId: 'WH', methodId: 'SEA', status: 'IN_DONE', created: PW.now(), updated: PW.now(), receiver: { kind: 'person', nameKo: '김성능', nameEn: 'KIM PERF', phone: '010-1234-5678', pccc: 'P123456789012', zip: '04001', addr: '서울 마포구 월드컵북로 1, 101호', memo: '' }, items: [1, 2].map(k => ({ shop: 'Taobao', tracking: '', carrier: '中通(ZTO)', name: '생활용품 ' + k, nameEn: 'Item ' + k, category: '생활용품', qty: 2, price: 30, state: 'ARRIVED' })), addons: [], charges: [{ id: 'c1', type: 'SHIP', amount: 6830, state: 'WAIT' }], boxes: [{ w: 1.2, l: 30, wd: 20, h: 10 }], log: [1, 2, 3, 4].map(k => ({ at: PW.now(), by: '관리자', text: '상태 변경 ' + k })), adminMemo: '' };
      for (let i = 0; i < N; i++) { const o = JSON.parse(JSON.stringify(tpl)); o.id = 'PF' + String(i).padStart(7, '0'); o.items.forEach((it, k) => { it.tracking = 'PF' + i + 'T' + k; }); PW.db.orders.push(o); }
    });
    console.log('주문', N, '건 넣기(한 번에 저장):', Date.now() - t, 'ms');
    const http = require('http');
    for (const gz of [false, true]) {
      t = Date.now();
      const buf = await new Promise((ok, no) => http.get(base + '/api/pw/state?scope=admin', { headers: { Origin: 'https://postwing.co.kr', Cookie: ck, 'Accept-Encoding': gz ? 'gzip' : 'identity' } }, r => { const a = []; r.on('data', d => a.push(d)); r.on('end', () => ok(Object.assign(Buffer.concat(a), { enc: r.headers['content-encoding'] }))); }).on('error', no));
      const raw = buf.enc === 'gzip' ? require('zlib').gunzipSync(buf).length : buf.length;
      console.log('관리자 자료 받기', gz ? '(gzip)' : '(압축 없음)', ':', Date.now() - t, 'ms · 전송', (buf.length / 1048576).toFixed(2), 'MB · 원본', (raw / 1048576).toFixed(2), 'MB');
    }
    const one = async () => { t = Date.now(); const r = await req('POST', '/api/pw/call', { scope: 'admin', fn: 'setAdminMemo', args: ['PF0000001', '메모 ' + Date.now(), '대표님'] }); const j = await r.json(); return [Date.now() - t, j.ok]; };
    const ts = []; for (let i = 0; i < 5; i++) ts.push((await one())[0]);
    console.log('업무 함수 한 번(주문 메모, 변경분 1줄 저장 + 화면 변경분 답):', ts.join('/'), 'ms');
    const [[c]] = await pool.query("SELECT COUNT(*) n FROM pw_rows WHERE coll = 'orders'"); console.log('pw_rows 주문 줄:', c.n);
  } finally {
    if (server) await new Promise(ok => server.close(ok)); if (pool) await pool.end(); await mdb.stop();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
