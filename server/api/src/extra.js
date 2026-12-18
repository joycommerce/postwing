/* 3단계(b3) 길 — 2단계에서 "서버로 안 옮긴 것"을 채움
   고객(로그인 전)
     POST /api/auth/find-id            {name, phone}        → {ok, masked, sent, mock}   아이디 찾기(전체 아이디는 문자로 — 운영 연결 전엔 서버 기록만)
     POST /api/auth/pw-reset           {loginId, phone}     → {ok, sent, mock}            비밀번호 다시 설정 주소(10분) 보내기 — 토큰은 화면에 주지 않음
     POST /api/auth/pw-reset/apply     {token, newPw}       → {ok, loginId}
     POST /api/auth/code               {phone}              → {ok, sent, mock}            본인 확인 번호(6자리·3분)
     POST /api/auth/code/check         {phone, code}        → {ok}
   관리자
     GET/POST /api/admin/admins · PUT/DELETE /api/admin/admins/:id   관리자 계정(대표만) — 화면 「관리자권한관리」
     PUT  /api/admin/me                {name}               내 이름(정보수정)
     GET  /api/admin/reports/money?from=&to=                 매출·정산(보고서 표 SQL) — 대표·회원관리
     GET  /api/admin/engine                                  엔진 상태(대표)
   공통
     POST /api/files                   {data:'data:image/jpeg;base64,…', name}  → {ok, id, url}   사진·파일 올리기(로그인한 회원·관리자)
     GET  /api/files/:id                                     내려받기(로그인 필요, 추측할 수 없는 번호)
     POST /api/pay/card/ready                                카드 결제 — 운영 연결 필요(PG 계약 뒤). 지금은 501 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const V = require('./validate');
const sec0 = require('./secure');

const MIME_OK = { 'image/jpeg': [0xff, 0xd8, 0xff], 'image/png': [0x89, 0x50, 0x4e, 0x47], 'image/gif': [0x47, 0x49, 0x46], 'image/webp': [0x52, 0x49, 0x46, 0x46], 'application/pdf': [0x25, 0x50, 0x44, 0x46] };

function mountExtra(app, ctx) {
  const { cfg, pool, sec, auth, engine, outbox, wrap, fail, slow, needAdmin, M } = ctx;
  const findSlow = slow(cfg.findPerMin || 10);
  const digits = V.digits, maskId = id => (id.length <= 2 ? id.charAt(0) + '*' : id.slice(0, 2) + '*'.repeat(id.length - 2));
  const site = () => (cfg.siteUrl || 'https://postwing.co.kr');

  /* ---------- 아이디 찾기 ---------- */
  app.post('/api/auth/find-id', findSlow, wrap(async (req, res) => {
    const b = req.body || {}, name = V.str(b.name, 100), ph = digits(b.phone);
    if (!name || ph.length < 9) return fail(res, 400, '이름과 휴대폰 번호를 적어 주십시오');
    const [rows] = await pool.execute('SELECT id, login_id FROM members WHERE phone_hmac = ? AND name = ? AND left_yn = 0 AND final_left = 0 LIMIT 1', [sec.hmac(ph), name]);
    const m = rows[0];
    if (!m) { await auth.audit('member', null, 'member.findId.miss', '', req); return fail(res, 404, '일치하는 회원이 없습니다'); }
    const s = await outbox.text('FIND_ID', ph, '[포스트윙] 가입하신 아이디는 ' + m.login_id + ' 입니다.');
    await auth.audit('member', m.id, 'member.findId', m.id, req, { mock: s.mock });
    res.json({ ok: true, masked: maskId(String(m.login_id)), sent: s.sent, mock: s.mock });
  }));

  /* ---------- 비밀번호 다시 설정 ---------- */
  app.post('/api/auth/pw-reset', findSlow, wrap(async (req, res) => {
    const b = req.body || {}, loginId = V.str(b.loginId, 40).toLowerCase(), ph = digits(b.phone);
    if (!loginId || ph.length < 9) return fail(res, 400, '아이디와 휴대폰 번호를 적어 주십시오');
    const [rows] = await pool.execute('SELECT id FROM members WHERE login_id = ? AND phone_hmac = ? AND left_yn = 0 AND final_left = 0', [loginId, sec.hmac(ph)]);
    const m = rows[0];
    /* 12/16 보안: 맞든 틀리든 같은 답(가입 여부가 드러나지 않게). 문자는 맞을 때만 나감 */
    const same = { ok: true, sent: outbox.ready(), mock: !outbox.ready() };
    if (!m) { await auth.audit('member', null, 'member.pwReset.miss', loginId, req); return res.json(same); }
    const [recent] = await pool.execute('SELECT 1 FROM pw_resets WHERE member_id = ? AND at > DATE_SUB(NOW(), INTERVAL 1 MINUTE) LIMIT 1', [m.id]);   // 12/16 보안: 회원당 1분에 한 번만 문자
    if (recent[0]) return res.json(same);   // 1분 안의 되풀이 요청은 보내지 않고 같은 답
    const token = sec0.newToken();
    await pool.execute('DELETE FROM pw_resets WHERE member_id = ? AND used_at IS NULL', [m.id]);
    await pool.execute('INSERT INTO pw_resets (token_hash, member_id, at, until_at) VALUES (?,?,NOW(),DATE_ADD(NOW(), INTERVAL 10 MINUTE))', [sec.hmac('reset:' + token), m.id]);
    const s = await outbox.text('RESET_PW', ph, '[포스트윙] 비밀번호 다시 설정(10분 안): ' + site() + '/find.html?reset=' + token + '#pw');
    await auth.audit('member', m.id, 'member.pwReset.request', m.id, req, { mock: s.mock });
    res.json({ ok: true, sent: s.sent, mock: s.mock });   // 토큰은 돌려주지 않음(문자로만)
  }));
  app.post('/api/auth/pw-reset/apply', findSlow, wrap(async (req, res) => {
    const b = req.body || {}, token = V.str(b.token, 100), newPw = String(b.newPw == null ? '' : b.newPw);
    const bad = '쓸 수 없는 주소입니다. 비밀번호 찾기를 다시 해 주십시오';
    if (!token) return fail(res, 400, bad);
    const [rows] = await pool.execute('SELECT member_id, until_at < NOW() AS expired, used_at FROM pw_resets WHERE token_hash = ?', [sec.hmac('reset:' + token)]);
    const r = rows[0];
    if (!r || r.used_at) return fail(res, 400, bad);
    if (r.expired) return fail(res, 400, '10분이 지나 쓸 수 없는 주소입니다. 비밀번호 찾기를 다시 해 주십시오');
    const w = V.pwWhy(newPw); if (w) return fail(res, 400, '새 ' + w);
    const row = await M.byId(r.member_id);
    if (!row || row.left_yn) return fail(res, 400, bad);
    await pool.execute('UPDATE members SET pw_hash = ?, pw_at = NOW() WHERE id = ?', [await sec0.hashPassword(newPw), r.member_id]);
    await pool.execute('UPDATE pw_resets SET used_at = NOW() WHERE token_hash = ?', [sec.hmac('reset:' + token)]);
    await auth.endAllSessions('member', r.member_id);
    await auth.audit('member', r.member_id, 'member.pwReset.apply', r.member_id, req);
    await engine.touch();
    res.json({ ok: true, loginId: row.login_id });
  }));

  /* ---------- 본인 확인 번호 ---------- */
  app.post('/api/auth/code', findSlow, wrap(async (req, res) => {
    const ph = digits((req.body || {}).phone);
    if (!/^01\d{8,9}$/.test(ph)) return fail(res, 400, '휴대폰 번호를 바르게 적어 주십시오');
    /* 12/16 보안: 같은 번호로는 1분에 한 번만(남의 번호로 문자를 되풀이해 보내지 못하게) */
    const [recent] = await pool.execute('SELECT 1 FROM auth_codes WHERE phone_hmac = ? AND at > DATE_SUB(NOW(), INTERVAL 1 MINUTE) LIMIT 1', [sec.hmac(ph)]);
    if (recent[0]) return fail(res, 429, '확인 번호를 방금 보냈습니다. 1분 뒤에 다시 받아 주십시오');
    const code = String(crypto.randomInt(100000, 1000000));
    await pool.execute('DELETE FROM auth_codes WHERE phone_hmac = ?', [sec.hmac(ph)]);
    await pool.execute('INSERT INTO auth_codes (phone_hmac, code_hash, at, until_at, tries) VALUES (?,?,NOW(),DATE_ADD(NOW(), INTERVAL 3 MINUTE),0)', [sec.hmac(ph), sec.hmac('code:' + ph + ':' + code)]);
    const s = await outbox.text('AUTH', ph, '[포스트윙] 본인 확인 번호 ' + code + ' (3분 안에 입력)');
    res.json({ ok: true, sent: s.sent, mock: s.mock });
  }));
  app.post('/api/auth/code/check', findSlow, wrap(async (req, res) => {
    const b = req.body || {}, ph = digits(b.phone), code = V.str(b.code, 10);
    const [rows] = await pool.execute('SELECT code_hash, until_at < NOW() AS expired, tries FROM auth_codes WHERE phone_hmac = ? ORDER BY id DESC LIMIT 1', [sec.hmac(ph)]);
    const a = rows[0];
    if (!a) return fail(res, 400, '확인 번호를 먼저 받아 주십시오');
    if (a.expired) return fail(res, 400, '3분이 지났습니다. 확인 번호를 다시 받아 주십시오');
    if (a.tries >= 5) return fail(res, 429, '여러 번 틀렸습니다. 확인 번호를 다시 받아 주십시오');
    const want = sec.hmac('code:' + ph + ':' + code);
    if (!crypto.timingSafeEqual(Buffer.from(a.code_hash), want)) { await pool.execute('UPDATE auth_codes SET tries = tries + 1 WHERE phone_hmac = ?', [sec.hmac(ph)]); return fail(res, 400, '확인 번호가 맞지 않습니다'); }
    await pool.execute('DELETE FROM auth_codes WHERE phone_hmac = ?', [sec.hmac(ph)]);
    res.json({ ok: true });
  }));

  /* ---------- 관리자 계정(화면 「관리자권한관리」) — 대표만 ---------- */
  const ROLES = ['대표', 'CS', '센터장', '작업자'];
  const adminOut = a => ({ id: a.id, loginId: a.login_id, name: a.name, role: a.role, centerIds: Array.isArray(a.center_ids) ? a.center_ids : [], use: !!a.use_yn });
  const adminPwWhy = n => (n.length < 10 || n.length > 64 || /\s/.test(n) ? '관리자 비밀번호는 빈칸 없이 10~64자로 적어 주십시오' : '');
  app.get('/api/admin/admins', needAdmin({ role: '대표' }), wrap(async (req, res) => {
    const [rows] = await pool.execute('SELECT id, login_id, name, role, center_ids, use_yn FROM admins ORDER BY created_at, id');
    res.json({ ok: true, admins: rows.map(adminOut) });
  }));
  function adminInput(b, isNew) {
    const o = { loginId: V.str(b.loginId, 40).normalize('NFC'), name: V.str(b.name, 40), role: V.str(b.role, 20), centerIds: Array.isArray(b.centerIds) ? b.centerIds.map(x => V.str(x, 20)).filter(Boolean).slice(0, 20) : [], use: b.use !== false };
    if (isNew && !/^[A-Za-z0-9_.\-가-힣]{2,40}$/.test(o.loginId)) return { why: '아이디는 한글·영문·숫자 2~40자로 적어 주십시오(빈칸 없이)' };
    if (!o.name) return { why: '이름을 적어 주십시오' };
    if (!ROLES.includes(o.role)) return { why: '관리자 등급이 맞지 않습니다' };
    return { v: o };
  }
  app.post('/api/admin/admins', needAdmin({ role: '대표' }), wrap(async (req, res) => {
    const b = req.body || {}, c = adminInput(b, true); if (c.why) return fail(res, 400, c.why);
    const pw = String(b.pw || ''), w = adminPwWhy(pw); if (w) return fail(res, 400, w);
    const id = sec0.uid('ad');
    try {
      await pool.execute('INSERT INTO admins (id, login_id, pw_hash, name, role, center_ids, use_yn, created_at) VALUES (?,?,?,?,?,CAST(? AS JSON),?,NOW())', [id, c.v.loginId, await sec0.hashPassword(pw), c.v.name, c.v.role, JSON.stringify(c.v.centerIds), c.v.use ? 1 : 0]);
    } catch (e) { if (e && e.code === 'ER_DUP_ENTRY') return fail(res, 409, '이미 있는 관리자 아이디입니다'); throw e; }
    await auth.audit('admin', req.admin.id, 'admin.account.create', id, req, { role: c.v.role });
    await engine.touch();
    res.status(201).json({ ok: true, admin: Object.assign({ id }, c.v) });
  }));
  app.put('/api/admin/admins/:id', needAdmin({ role: '대표' }), wrap(async (req, res) => {
    const id = V.str(req.params.id, 40), b = req.body || {}, c = adminInput(b, false); if (c.why) return fail(res, 400, c.why);
    if (id === req.admin.id && (c.v.role !== '대표' || !c.v.use)) return fail(res, 400, '내 계정의 대표 등급·사용을 스스로 끌 수 없습니다');
    const [r] = await pool.execute('UPDATE admins SET name = ?, role = ?, center_ids = CAST(? AS JSON), use_yn = ? WHERE id = ?', [c.v.name, c.v.role, JSON.stringify(c.v.centerIds), c.v.use ? 1 : 0, id]);
    if (!r.affectedRows) return fail(res, 404, '관리자 없음');
    if (b.pw) { const w = adminPwWhy(String(b.pw)); if (w) return fail(res, 400, w); await pool.execute('UPDATE admins SET pw_hash = ? WHERE id = ?', [await sec0.hashPassword(String(b.pw)), id]); await auth.endAllSessions('admin', id); }
    if (!c.v.use) await auth.endAllSessions('admin', id);
    await auth.audit('admin', req.admin.id, 'admin.account.update', id, req, { role: c.v.role, use: c.v.use, pw: !!b.pw });
    await engine.touch();
    res.json({ ok: true });
  }));
  app.delete('/api/admin/admins/:id', needAdmin({ role: '대표' }), wrap(async (req, res) => {
    const id = V.str(req.params.id, 40);
    if (id === req.admin.id) return fail(res, 400, '내 계정은 지울 수 없습니다');
    const [r] = await pool.execute('UPDATE admins SET use_yn = 0 WHERE id = ?', [id]);   // 기록(감사·세션)이 이어지게 지우지 않고 사용 중지
    if (!r.affectedRows) return fail(res, 404, '관리자 없음');
    await auth.endAllSessions('admin', id);
    await auth.audit('admin', req.admin.id, 'admin.account.disable', id, req);
    await engine.touch();
    res.json({ ok: true });
  }));
  app.put('/api/admin/me', needAdmin(), wrap(async (req, res) => {
    const name = V.str((req.body || {}).name, 40); if (!name) return fail(res, 400, '이름을 입력하십시오');
    await pool.execute('UPDATE admins SET name = ? WHERE id = ?', [name, req.admin.id]);
    await auth.audit('admin', req.admin.id, 'admin.me.name', req.admin.id, req);
    await engine.touch();
    res.json({ ok: true, name });
  }));

  /* ---------- 보고서(001 표 SQL) ---------- */
  app.get('/api/admin/reports/money', needAdmin({ menu: '회원관리' }), wrap(async (req, res) => {
    const d = v => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null);
    const from = d(req.query.from) || '2000-01-01', to = d(req.query.to) || '2999-12-31';
    const [pay] = await pool.execute("SELECT method, COUNT(*) n, COALESCE(SUM(amount),0) amount FROM payments WHERE at >= ? AND at < DATE_ADD(?, INTERVAL 1 DAY) AND cancel_at IS NULL GROUP BY method ORDER BY method", [from, to]);
    const [led] = await pool.execute('SELECT kind, COUNT(*) n, COALESCE(SUM(amount),0) amount FROM ledger WHERE at >= ? AND at < DATE_ADD(?, INTERVAL 1 DAY) GROUP BY kind ORDER BY kind', [from, to]);
    const [chg] = await pool.execute("SELECT state, COUNT(*) n, COALESCE(SUM(amount),0) amount FROM charges WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY) GROUP BY state ORDER BY state", [from, to]);
    const [ord] = await pool.execute('SELECT status, COUNT(*) n FROM orders WHERE deleted_at IS NULL GROUP BY status ORDER BY status');
    const num = rows => rows.map(r => Object.assign({}, r, { n: Number(r.n), amount: r.amount === undefined ? undefined : Number(r.amount) }));
    res.json({ ok: true, from, to, payments: num(pay), ledger: num(led), charges: num(chg), orders: num(ord), projErr: engine.stats.projErr });
  }));
  app.get('/api/admin/engine', needAdmin({ role: '대표' }), wrap(async (req, res) => res.json({ ok: true, stats: engine.stats, notify: outbox.ready() ? '연결됨' : '운영 연결 필요(NOTIFY_URL·NOTIFY_TOKEN)' })));

  /* ---------- 사진·파일 ---------- */
  const store = makeFileStore(cfg, sec);
  async function whoAny(req) {
    /* 12/16 보안: 세션만 보지 않고 계정이 살아 있는지도(탈퇴·미승인 회원, 사용 안 함 관리자의 남은 쿠키로 파일 길을 쓰지 못하게) */
    const a = await auth.readSession(req, 'admin');
    if (a) { const [r] = await pool.execute('SELECT use_yn FROM admins WHERE id = ?', [a.actorId]); if (r[0] && r[0].use_yn) return { type: 'admin', id: a.actorId }; }
    const m = await auth.readSession(req, 'member');
    if (m) { const [r] = await pool.execute('SELECT left_yn, final_left, approved FROM members WHERE id = ?', [m.actorId]); if (r[0] && !r[0].left_yn && !r[0].final_left && r[0].approved) return { type: 'member', id: m.actorId }; }
    return null;
  }
  const fileSlow = slow(60);
  app.post('/api/files', fileSlow, wrap(async (req, res) => {
    const who = await whoAny(req); if (!who) return fail(res, 401, '로그인이 필요합니다');
    const m = /^data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(String((req.body || {}).data || ''));
    if (!m) return fail(res, 400, '파일 꼴이 맞지 않습니다');
    const mime = m[1].toLowerCase(), buf = Buffer.from(m[2], 'base64'), sig = MIME_OK[mime];
    if (!sig) return fail(res, 415, '사진(jpg·png·gif·webp)·PDF 만 올릴 수 있습니다');
    if (!buf.length || buf.length > 6 * 1024 * 1024) return fail(res, 413, '파일은 6MB 까지 올릴 수 있습니다');
    if (!sig.every((x, i) => buf[i] === x)) return fail(res, 415, '파일 내용이 형식과 맞지 않습니다');
    const id = 'f' + crypto.randomBytes(16).toString('hex');
    await store.put(id, buf);
    await pool.execute('INSERT INTO files (id, owner_type, owner_id, mime, size, created_at) VALUES (?,?,?,?,?,NOW())', [id, who.type, String(who.id).slice(0, 40), mime, buf.length]);
    res.status(201).json({ ok: true, id, url: '/api/files/' + id });
  }));
  app.get('/api/files/:id', wrap(async (req, res) => {
    const id = V.str(req.params.id, 40);
    const who = await whoAny(req); if (!who) return fail(res, 401, '로그인이 필요합니다');
    if (!/^f[0-9a-f]{32}$/.test(id)) return fail(res, 404, '없는 파일입니다');
    const [rows] = await pool.execute('SELECT mime, owner_type, owner_id FROM files WHERE id = ?', [id]);
    if (!rows[0]) return fail(res, 404, '없는 파일입니다');
    // 9차(GPT): 고객은 자기가 올린 파일이나 자기에게 보이는 자료(내 주문 사진·내 글·공개 글)에 걸린 파일만
    if (who.type === 'member' && !(rows[0].owner_type === 'member' && String(rows[0].owner_id) === String(who.id)) && !(engine.fileVisible && engine.fileVisible(who.id, id, rows[0]))) return fail(res, 404, '없는 파일입니다');
    const buf = await store.get(id);
    if (!buf) return fail(res, 404, '없는 파일입니다');
    res.set({ 'Content-Type': rows[0].mime, 'Cache-Control': 'private, max-age=86400', 'Cross-Origin-Resource-Policy': 'same-site', 'Content-Disposition': 'inline' });
    res.end(buf);
  }));

  /* ---------- 카드 결제(운영 연결 필요) ---------- */
  app.post('/api/pay/card/ready', wrap(async (req, res) => {
    const have = ['pgProvider', 'pgMid', 'pgApiKey'].filter(k => cfg[k]).length;
    fail(res, 501, have === 3 ? '카드 결제 어댑터(src/pg.js)를 PG 사 문서대로 채워야 합니다' : '카드 결제는 PG 계약 뒤 연결합니다(PG_PROVIDER·PG_MID·PG_API_KEY)', { need: 'PG' });
  }));
}

/* 파일 저장소: 기본 = 이 서버 디스크(FILES_DIR, 암호화). FILES_S3_BUCKET 이 있으면 객체 저장소(운영 연결 필요 — 어댑터 자리) */
function makeFileStore(cfg, sec) {
  if (cfg.filesS3Bucket) {
    return {
      async put() { throw new Error('객체 저장소 어댑터가 없습니다(FILES_S3_BUCKET) — 운영 연결 필요'); },
      async get() { return null; }
    };
  }
  const dir = cfg.filesDir || path.join(__dirname, '..', 'data', 'files');
  return {
    async put(id, buf) { await fs.promises.mkdir(dir, { recursive: true }); await fs.promises.writeFile(path.join(dir, id + '.bin'), sec.enc(buf.toString('base64'), 'files:' + id)); },
    async get(id) { try { const b = await fs.promises.readFile(path.join(dir, id + '.bin')); return Buffer.from(sec.dec(b, 'files:' + id), 'base64'); } catch (e) { return null; } }
  };
}

module.exports = { mountExtra };
