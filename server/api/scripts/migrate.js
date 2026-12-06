/* sql/*.sql 을 번호 순서대로 한 번씩 적용 (적용한 파일은 schema_migrations 에 남김)
   실행: npm run migrate   (설정은 환경변수 또는 .env) */
'use strict';
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

async function migrate(db, log) {
  log = log || console.log;
  const c = await mysql.createConnection({ host: db.host, port: db.port, user: db.user, password: db.password, database: db.database, ssl: db.ssl, serverPublicKey: db.serverPublicKey, multipleStatements: true, charset: 'utf8mb4_0900_ai_ci' });
  try {
    await c.query("SET time_zone = '+09:00'");
    await c.query('CREATE TABLE IF NOT EXISTS schema_migrations (file VARCHAR(100) NOT NULL PRIMARY KEY, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
    const dir = path.join(__dirname, '..', 'sql');
    const files = fs.readdirSync(dir).filter(f => /^\d{3}_.*\.sql$/.test(f)).sort();
    const [done] = await c.query('SELECT file FROM schema_migrations');
    const have = new Set(done.map(r => r.file));
    for (const f of files) {
      if (have.has(f)) continue;
      await c.query(fs.readFileSync(path.join(dir, f), 'utf8'));
      await c.query('INSERT INTO schema_migrations (file) VALUES (?)', [f]);
      log('적용: ' + f);
    }
  } finally { await c.end(); }
}

if (require.main === module) {
  const { load } = require('../src/config');
  migrate(load().db).then(() => console.log('끝'), e => { console.error('실패:', e.message); process.exit(1); });
}
module.exports = { migrate };
