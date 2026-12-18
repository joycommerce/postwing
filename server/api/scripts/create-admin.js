/* 관리자 계정 만들기·비밀번호 다시 정하기 (서버 PC 에서만)
   npm run create-admin -- --login admin --name 관리자 --role 대표
   비밀번호는 명령줄에 적지 않음: 실행하면 물어봄(화면에 보이지 않음). 자동화에서는 ADMIN_PW 환경변수로
   --initial : 초기 비밀번호(짧아도 됨)로 만들고, 첫 로그인 때 새 비밀번호를 정하게 함 */
'use strict';
const readline = require('readline');
const { load } = require('../src/config');
const { makePool } = require('../src/db');
const { hashPassword, uid } = require('../src/secure');

const arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : ''; };
const ROLES = ['대표', 'CS', '센터장', '작업자'];

function askHidden(q) {
  return new Promise(ok => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = s => { if (s.includes(q)) process.stdout.write(s); };
    rl.question(q, a => { rl.close(); process.stdout.write('\n'); ok(a); });
  });
}

(async () => {
  const login = (arg('login') || '').normalize('NFC'), name = arg('name') || login, role = arg('role') || '작업자';
  const initial = process.argv.includes('--initial');
  if (!/^[A-Za-z0-9_.\-가-힣]{2,40}$/.test(login)) throw new Error('--login 은 한글·영문·숫자 2~40자');
  if (!ROLES.includes(role)) throw new Error('--role 은 ' + ROLES.join('·') + ' 가운데 하나');
  const pw = process.env.ADMIN_PW || await askHidden('비밀번호(10자 이상): ');
  if (!initial && (pw.length < 10 || /\s/.test(pw))) throw new Error('비밀번호는 빈칸 없이 10자 이상');
  if (initial && !pw) throw new Error('초기 비밀번호가 비었습니다');
  const pool = makePool(load().db);
  try {
    const h = await hashPassword(pw);
    const [r] = await pool.execute('UPDATE admins SET pw_hash = ?, name = ?, role = ?, must_pw = ?, use_yn = 1 WHERE login_id = ?', [h, name, role, initial ? 1 : 0, login]);
    if (!r.affectedRows) await pool.execute("INSERT INTO admins (id, login_id, pw_hash, name, role, center_ids, use_yn, must_pw, created_at) VALUES (?,?,?,?,?,JSON_ARRAY(),1,?,NOW())", [uid('ad'), login, h, name, role, initial ? 1 : 0]);
    await pool.execute("DELETE s FROM sessions s JOIN admins a ON a.id = s.actor_id WHERE a.login_id = ?", [login]).catch(() => {});
    // 돌고 있는 API 서버(업무 엔진)가 새 계정을 읽게 자료 번호를 올림(관리자권한관리 목록·화면 등급 표시) — 표가 아직 없으면 넘어감
    try { await pool.execute('UPDATE pw_rev SET rev = rev + 1 WHERE id = 1'); } catch (e) { /* 2단계 표 없음 */ }
    console.log((r.affectedRows ? '바꿈: ' : '만듦: ') + login + ' (' + role + ')');
  } finally { await pool.end(); }
})().catch(e => { console.error('실패:', e.message); process.exit(1); });
