/* DB 매일 백업 (운영 서버 cron 이 새벽 4시에 부름) — 모든 표를 JSON 하나로 /root/pw_backup/daily/ 에 저장, 14개만 남김.
   회원 개인정보·주문 본문은 DB 안에서 이미 암호화(AES-GCM)된 값 그대로 담긴다. 파일 권한 600, 폴더 700.
   실행: sudo bash -c 'set -a; . /etc/postwing/api.env; cd /srv/postwing/server/api && node scripts/backup-db.js'
   PC 쪽은 tools/watch/pw_backup_pull.py 가 하루 한 번 가장 새 파일을 내려받아 서버 밖에도 한 벌 둔다(해킹·서버 고장 대비) */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { load } = require('../src/config');
const { makePool } = require('../src/db');

const DIR = process.env.PW_BACKUP_DIR || '/root/pw_backup/daily';
const KEEP = Number(process.env.PW_BACKUP_KEEP || 14);

(async () => {
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  const pool = makePool(load().db);
  const out = {};
  try {
    const [ts] = await pool.query('SELECT table_name t FROM information_schema.tables WHERE table_schema = DATABASE()');
    for (const r of ts) {
      const t = String(r.t || r.TABLE_NAME);
      const [rows] = await pool.query('SELECT * FROM `' + t.replace(/`/g, '') + '`');
      out[t] = rows;
    }
  } finally { await pool.end(); }
  const d = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const f = path.join(DIR, 'pw_' + d + '.json.gz');
  fs.writeFileSync(f, zlib.gzipSync(JSON.stringify(out)), { mode: 0o600 });
  const all = fs.readdirSync(DIR).filter(n => /^pw_\d+\.json\.gz$/.test(n)).sort();
  all.slice(0, Math.max(0, all.length - KEEP)).forEach(n => fs.unlinkSync(path.join(DIR, n)));
  console.log('백업: ' + f + ' · 표 ' + Object.keys(out).length + ' · ' + fs.statSync(f).size + ' bytes · 남은 파일 ' + Math.min(all.length, KEEP));
})().catch(e => { console.error('백업 실패: ' + e.message); process.exit(1); });
