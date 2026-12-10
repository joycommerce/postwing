/* reset-launch.js 시험: 임시 MySQL → 관리자·회원 넣기 → 초기화 → 0명 · 첫 가입 사서함 PW1 (실행: node test/reset_launch_t.js) */
'use strict';
const { createDB } = require('mysql-memory-server');
const { execFileSync, spawn } = require('child_process');
const crypto = require('crypto');
const path = require('path');
const { migrate } = require('../scripts/migrate');
const { makePool } = require('../src/db');
const key = () => crypto.randomBytes(32).toString('base64');
let pass = 0, fail = 0;
const ok = (n, c, x) => { (c ? pass++ : fail++); console.log((c ? '통과' : '실패') + ' | ' + n + (x !== undefined ? ' | ' + JSON.stringify(x) : '')); };
(async () => {
  const mdb = await createDB({ logLevel: 'ERROR' });
  const dbc = { host: '127.0.0.1', port: mdb.port, user: mdb.username, password: '', database: mdb.dbName, connectionLimit: 2 };
  const env = Object.assign({}, process.env, { DB_HOST: '127.0.0.1', DB_PORT: String(mdb.port), DB_USER: mdb.username, DB_PASSWORD: '', DB_NAME: mdb.dbName,
    PW_ENC_KEY: key(), PW_HMAC_KEY: key(), PW_SESSION_KEY: key(), COOKIE_SECURE: '0', CORS_LOCALHOST: '1', PORT: '8799', BOX_RESERVE: 'admin:0,postwing:1,joycommerce:888,joycorp:777' });
  try {
    await migrate(dbc, () => {});
    let pool = makePool(dbc);
    await pool.execute("INSERT INTO admins (id, login_id, pw_hash, name, role, center_ids, use_yn, created_at) VALUES ('ad1','pwtest_admin','x','PW TEST','대표',JSON_ARRAY(),1,NOW())");
    await pool.execute("INSERT INTO members (id, login_id, pw_hash, pw_at, box, kind, name, email, joined_at, terms_at, privacy_at) VALUES ('m1','pwt01','x',NOW(),'PW1001','person','PW TEST','a@b.c',NOW(),NOW(),NOW())");
    await pool.end();
    let threw = false; try { execFileSync('node', ['scripts/reset-launch.js'], { cwd: path.join(__dirname, '..'), env, stdio: 'pipe' }); } catch (e) { threw = true; }
    ok('--yes 없으면 멈춤', threw);
    const out = execFileSync('node', ['scripts/reset-launch.js', '--yes', '--box-start', '0'], { cwd: path.join(__dirname, '..'), env, encoding: 'utf8' });
    ok('초기화 실행', /끝: 회원 0 · 관리자 0 · 운송장 대역 0 · 다음 사서함 PW1/.test(out), out.trim().split('\n').pop());
    pool = makePool(dbc);
    const [[s]] = await pool.query("SELECT val FROM seq WHERE name='box'");
    ok('seq.box = 0', Number(s.val) === 0, s.val);
    await pool.end();
    const srv = spawn('node', ['src/server.js'], { cwd: path.join(__dirname, '..'), env, stdio: 'ignore' });
    try {
      for (let i = 0; i < 50; i++) { try { const r = await fetch('http://localhost:8799/api/health'); if (r.ok) break; } catch (e) { /* 아직 */ } await new Promise(r => setTimeout(r, 200)); }
      const join = (id) => fetch('http://localhost:8799/api/members/register', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:8790' },
        body: JSON.stringify({ loginId: id, pw: 'Abcd1234!x', pw2: 'Abcd1234!x', name: 'PW TEST ' + id, email: id + '@example.com', kind: 'person', agreeTerms: true, agreePrivacy: true }) }).then(r => r.json()).then(r => (r.member && r.member.box) || r);
      const want = [['pwtfirst', 'PW2'], ['admin', 'PW0'], ['postwing', 'PW1'], ['joycommerce', 'PW888'], ['pwtsecond', 'PW3'], ['joycorp', 'PW777'], ['pwtthird', 'PW4']];
      for (const [id, box] of want) { const got = await join(id); ok('가입 ' + id + ' → ' + box, got === box, got); }
      const st = await fetch('http://localhost:8799/api/pw/rev').then(r => r.json());
      ok('엔진 자료 살아 있음', st.ok === true, st);
    } finally { srv.kill(); }
  } finally { await mdb.stop(); }
  console.log(`초기화 시험: ${pass}/${pass + fail} 통과`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
