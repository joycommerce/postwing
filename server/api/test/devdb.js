/* 화면 시험용 임시 MySQL: 띄우고 → 표 만들고 → 시험 관리자(비밀번호는 환경변수 TEST_ADMIN_PW, 이 실행 동안만) → 접속 정보 한 줄(JSON) 출력
   표준입력이 닫히면(시험 끝) MySQL 을 닫고 지움. 실행: node test/devdb.js  (tools 의 화면 시험이 부름) */
'use strict';
const { createDB } = require('mysql-memory-server');
const { migrate } = require('../scripts/migrate');
const { makePool } = require('../src/db');
const { hashPassword } = require('../src/secure');
(async () => {
  const mdb = await createDB({ logLevel: 'ERROR' });
  const dbc = { host: '127.0.0.1', port: mdb.port, user: mdb.username, password: '', database: mdb.dbName, connectionLimit: 2 };
  await migrate(dbc, () => {});
  const pool = makePool(dbc);
  const pw = process.env.TEST_ADMIN_PW;
  if (pw) await pool.execute("INSERT INTO admins (id, login_id, pw_hash, name, role, center_ids, use_yn, created_at) VALUES ('ad1','admin',?,'관리자','대표',JSON_ARRAY(),1,NOW())", [await hashPassword(pw)]);
  await pool.end();
  console.log(JSON.stringify({ port: mdb.port, user: mdb.username, db: mdb.dbName }));
  let closing = false;
  const close = async () => { if (closing) return; closing = true; await mdb.stop(); process.exit(0); };
  process.stdin.on('end', close); process.stdin.on('close', close); process.stdin.resume();
  process.on('SIGTERM', close); process.on('SIGINT', close);
})().catch(e => { console.error(e); process.exit(1); });
