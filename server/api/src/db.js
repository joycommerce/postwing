/* MySQL 연결(mysql2). SQL 은 언제나 자리표시자(?)로만 — 글을 이어 붙여 만들지 않는다 */
'use strict';
const mysql = require('mysql2/promise');

function makePool(c) {
  const pool = mysql.createPool({
    host: c.host, port: c.port, user: c.user, password: c.password, database: c.database,
    connectionLimit: c.connectionLimit, ssl: c.ssl, serverPublicKey: c.serverPublicKey, charset: 'utf8mb4_0900_ai_ci',
    dateStrings: true,               // DATETIME 을 'YYYY-MM-DD HH:MM:SS' 글로 받음(화면 PW.now() 모양으로 자름)
    namedPlaceholders: false, multipleStatements: false, supportBigNumbers: true, bigNumberStrings: false
  });
  pool.pool.on('connection', conn => { conn.query("SET time_zone = '+09:00'"); });
  return pool;
}

/* 묶음 처리: fn(conn) 안에서 오류가 나면 되돌림 */
async function tx(pool, fn) {
  const conn = await pool.getConnection();
  try {
    await conn.query("SET time_zone = '+09:00'");
    await conn.beginTransaction();
    const r = await fn(conn);
    await conn.commit();
    return r;
  } catch (e) {
    try { await conn.rollback(); } catch (_) { /* 이미 끊김 */ }
    throw e;
  } finally { conn.release(); }
}

const t16 = s => (s ? String(s).slice(0, 16) : '');   // 'YYYY-MM-DD HH:MM'
module.exports = { makePool, tx, t16 };
