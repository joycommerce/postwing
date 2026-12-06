/* 영업 시작 초기화 (운영 서버에서 한 번만 · 되돌릴 수 없음 — 먼저 백업)
   하는 일: 모든 표를 지우고 다시 만듦(시험 회원·주문·돈 기록·시험 관리자 전부 사라짐) → 설정·요율·게시판 틀은 처음 값으로
           → 회원 사서함 번호를 --box-start 다음 번호부터(기본 0 → 첫 회원 PW1)
   실행(서버): sudo bash -c 'set -a; . /etc/postwing/api.env; cd /srv/postwing/server/api && node scripts/reset-launch.js --yes --box-start 0'
   그다음 대표 관리자 계정: node scripts/create-admin.js --login <아이디> --role 대표 */
'use strict';
const mysql = require('mysql2/promise');
const { load } = require('../src/config');

const arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : ''; };
(async () => {
  if (!process.argv.includes('--yes')) throw new Error('지우는 작업입니다. 백업 뒤 --yes 를 붙여 실행하십시오');
  const start = Number(arg('box-start') || 0);
  if (!(start >= 0) || !Number.isInteger(start)) throw new Error('--box-start 는 0 이상의 정수');
  const cfg = load();
  const c = await mysql.createConnection({ host: cfg.db.host, port: cfg.db.port, user: cfg.db.user, password: cfg.db.password, database: cfg.db.database, ssl: cfg.db.ssl, serverPublicKey: cfg.db.serverPublicKey });
  try {
    const [ts] = await c.query('SELECT table_name t FROM information_schema.tables WHERE table_schema = DATABASE()');
    await c.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const r of ts) await c.query('DROP TABLE `' + String(r.t || r.TABLE_NAME).replace(/`/g, '') + '`');
    await c.query('SET FOREIGN_KEY_CHECKS = 1');
    console.log('표 지움: ' + ts.length);
  } finally { await c.end(); }
  const { migrate } = require('./migrate');
  await migrate(cfg.db, () => {});
  const { makePool } = require('../src/db');
  const sec = require('../src/secure').makeCipher(cfg);
  const pool = makePool(cfg.db);
  try {
    await pool.execute("UPDATE seq SET val = ? WHERE name = 'box'", [start]);
    const M = require('../src/members').makeMembers(pool, sec);
    const engine = require('../src/pwengine').makeEngine(pool, sec, M, m => console.warn('[engine] ' + m), {});
    // 엔진 첫 실행 = store.js 처음 자료에서 가짜 회원·주문·돈 기록을 비우고 설정만 저장. 사서함 번호도 같은 값으로
    // 12/7 검증: 예시 국내 운송장 대역(500000100001… 진짜 CJ 번호 아님)도 비움 — 실제 대역은 택배사 계약 뒤 화면에서 등록
    const ivc = await engine.system(PW => { PW.db.seq.box = start; PW.db.ivcBands = []; PW.db.ivcLog = []; PW.db.ivcMiss = []; PW.save(); return PW.db.ivcBands.length; });
    const [[m]] = await pool.query('SELECT COUNT(*) n FROM members');
    const [[a]] = await pool.query('SELECT COUNT(*) n FROM admins');
    console.log(`끝: 회원 ${m.n} · 관리자 ${a.n} · 운송장 대역 ${ivc && typeof ivc === "object" ? ivc.value : ivc} · 다음 사서함 PW${start + 1}`);
  } finally { await pool.end(); }
})().catch(e => { console.error('실패:', e.message); process.exit(1); });
