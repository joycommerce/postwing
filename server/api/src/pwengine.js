/* 업무 엔진: 검증된 shared/store*.js(PW.* 업무 함수)를 서버 안(vm)에서 그대로 돌린다
   흐름(바꾸는 요청 하나)
     ① 한 줄로 세움(이 프로세스 안 차례 + MySQL pw_rev 줄 잠금 → 여러 프로세스여도 한 번에 하나)
     ② 다른 프로세스·1단계 길(가입·승인)이 자료를 바꿨으면(pw_rev 가 다름) MySQL 에서 다시 읽어 PW.db 를 만듦
     ③ 화면이 부른 PW.함수(…) 를 서버의 PW.db 위에서 실행
     ④ 실행 전·후 자료를 건(주문 1건·결제 1건 …)마다 견줘 바뀐 건만 MySQL 에 씀(한 트랜잭션) → pw_rev + 1
     ⑤ 바뀐 건 목록을 돌려줌(화면은 그 건만 제자리에서 고침)
   저장 꼴: 배열 자료 한 건 = pw_rows 한 줄(암호화 JSON), 나머지 = pw_kv, 회원 = members 표(1단계 칸 + pw_body) */
'use strict';
process.env.TZ = process.env.TZ || 'Asia/Seoul';   // PW.now() 가 한국 시각이 되게(서버가 UTC 여도)
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const { tx } = require('./db');
const P = require('./pwperms');

const SHARED = path.join(__dirname, '..', '..', '..', 'shared');
const SESSION_KEY = 'pw_v2_me';
// 처음 켤 때 store.js 의 가짜 시험 자료(seed)에서 지울 것: 사람·주문·돈·기록. 설정·요율·게시판 틀·페이지·배너·랙 틀은 남김
const DEMO_EMPTY = ['members', 'orders', 'packages', 'nodata', 'payments', 'ledger', 'depositReqs', 'chats', 'notices', 'merged', 'stockUses', 'deleted', 'points', 'bankIn',
  'refundReqs', 'taxDocs', 'smsPoints', 'ivcLog', 'rackLog', 'ivcMiss', 'reviews'];
const PRIVATE_KEYS = ['pw', 'pwh', 'masked'];   // 서버에 두지도, 화면에 주지도 않는 칸(평문 비밀번호·목업 해시)
// 고객(손님)에게도 주는 배열(공개 자료)
const PUBLIC_ROWS = ['banners', 'recoms', 'shopCats', 'shopSites', 'events', 'popups', 'pages', 'mallCats', 'mall', 'coupons', 'reviews'];
const PUBLIC_KV = ['boards', 'v', 'rev', 'seq'];
const SETTINGS_HIDE = ['notifyApi', 'rolePerms', 'workerIds', 'workers', 'smsPoint', 'lmsFrom', 'notifyCost', 'menuOff'];

/* 화면과 서버가 같은 값을 내는 짧은 지문(FNV-1a 32bit) — 화면이 들고 있던 자료가 서버와 같은지(다른 화면이 먼저 바꾸지 않았는지) 견줄 때 */
function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }
function strip(o) { if (o && typeof o === 'object' && !Array.isArray(o)) PRIVATE_KEYS.forEach(k => { delete o[k]; }); return o; }
const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

/* store*.js 를 브라우저 비슷한 칸(vm)에 올림. 저장소는 메모리, document 없음(→ 확장 파일 자동 불러오기·DOMContentLoaded 없음), fetch·setTimeout 없음(→ 바깥 발송 불가) */
function makeVM() {
  const mem = {}, sess = {};
  const ls = s => ({ getItem: k => (k in s ? s[k] : null), setItem: (k, v) => { s[k] = String(v); }, removeItem: k => { delete s[k]; } });
  const ctx = { console: { log() {}, info() {}, warn: console.warn, error: console.error }, localStorage: ls(mem), sessionStorage: ls(sess), Date, Math, JSON };
  ctx.window = ctx; vm.createContext(ctx);
  const run = f => vm.runInContext(fs.readFileSync(path.join(SHARED, f), 'utf8'), ctx, { filename: 'shared/' + f });
  run('store.js');
  ctx.PW.EXT.forEach(n => run('store.' + n + '.js'));
  return { ctx, PW: ctx.PW, mem, sess };
}

/* 자료(PW.db) → 저장 단위로 쪼갬. 배열이고 모든 건에 겹치지 않는 id 가 있으면 "건 자료", 아니면 통째로 kv */
function isRows(k, v) {
  if (k === 'members') return true;
  if (!Array.isArray(v)) return false;
  const seen = new Set();
  for (const x of v) { if (!x || typeof x !== 'object' || x.id == null || x.id === '' || seen.has(String(x.id))) return false; seen.add(String(x.id)); }
  return true;
}
function serialize(db) {
  const s = { rows: {}, kv: {}, order: {} };
  for (const k of Object.keys(db)) {
    const v = db[k];
    if (isRows(k, v)) {
      const m = s.rows[k] = new Map(), ids = [];
      for (const x of v) { const id = String(x.id); ids.push(id); const c = Object.assign({}, x); strip(c); m.set(id, JSON.stringify(c)); }
      s.order[k] = JSON.stringify(ids);
    } else if (v !== undefined) s.kv[k] = JSON.stringify(v);
  }
  return s;
}
/* 두 묶음의 차이: [{t:'row',coll,id,json|null}, {t:'kv',k,json|null}, {t:'order',coll,json}] */
function diff(a, b) {
  const out = [];
  const colls = new Set(Object.keys(a.rows).concat(Object.keys(b.rows)));
  for (const c of colls) {
    const x = a.rows[c] || new Map(), y = b.rows[c] || new Map();
    for (const [id, j] of y) if (x.get(id) !== j) out.push({ t: 'row', coll: c, id, json: j });
    for (const id of x.keys()) if (!y.has(id)) out.push({ t: 'row', coll: c, id, json: null });
    if (a.order[c] !== b.order[c]) out.push({ t: 'order', coll: c, json: b.order[c] || null });   // 빈 배열도 순서 줄('[]')로 남겨 다시 읽을 때 칸이 살아 있게
  }
  const ks = new Set(Object.keys(a.kv).concat(Object.keys(b.kv)));
  for (const k of ks) if (a.kv[k] !== b.kv[k]) out.push({ t: 'kv', k, json: b.kv[k] === undefined ? null : b.kv[k] });
  return out;
}

function makeEngine(pool, sec, M, log) {
  log = log || (() => {});
  const V = makeVM(), PW = V.PW;
  let rev = -1, snap = null, dirty = true, queue = Promise.resolve();
  const encB = (j, aad) => sec.enc(j, aad), decB = (b, aad) => sec.dec(b, aad);
  function lock(fn) { const p = queue.then(fn, fn); queue = p.catch(() => {}); return p; }

  /* ---------- MySQL → PW.db ---------- */
  async function readAll(conn) {
    const [kvRows] = await conn.query('SELECT k, body FROM pw_kv');
    const [rows] = await conn.query('SELECT coll, id, body FROM pw_rows');
    const [mrows] = await conn.query(`SELECT ${M.COLS}, pw_body FROM members`);
    const [cps] = await conn.query('SELECT member_id, id, def_id, name, kind, value, src, issued_at, expires, used_at, order_id, cancelled FROM member_coupons ORDER BY issued_at');
    const [st] = await conn.query("SELECT k, v FROM settings WHERE k = 'joinApprove'");
    const [rp] = await conn.query('SELECT role, menu FROM admin_role_perms');
    const kv = {}, order = {};
    for (const r of kvRows) { const j = JSON.parse(decB(r.body, 'pw:kv:' + r.k)); if (r.k.startsWith('@order:')) order[r.k.slice(7)] = j; else kv[r.k] = j; }
    const colls = {};
    Object.keys(order).forEach(c => { colls[c] = new Map(); });   // 건이 0개인 배열 자료도 칸은 살림
    for (const r of rows) (colls[r.coll] = colls[r.coll] || new Map()).set(r.id, JSON.parse(decB(r.body, 'pw:' + r.coll + ':' + r.id)));
    // 회원: pw_body 가 있으면 그것, 없으면(1단계 가입 직후) 1단계 칸으로 만듦. 승인·마지막 로그인·비밀번호 바꾼 때는 1단계 칸이 기준
    const cpBy = {};
    for (const c of cps) (cpBy[c.member_id] = cpBy[c.member_id] || []).push({ id: c.id, defId: c.def_id, name: c.name, kind: c.kind, value: Number(c.value), src: c.src, issuedAt: String(c.issued_at || '').slice(0, 16), expires: c.expires || '', usedAt: String(c.used_at || '').slice(0, 16), orderId: c.order_id, cancelled: !!c.cancelled });
    const mm = new Map();
    for (const r of mrows) {
      let m;
      if (r.pw_body) m = JSON.parse(decB(r.pw_body, 'members.pw_body'));
      else { m = M.toPW(r, { reveal: true, admin: true }); m.coupons = cpBy[r.id] || []; }
      const base = M.toPW(r, { admin: true });
      m.approved = base.approved; m.lastLogin = base.lastLogin; m.pwAt = base.pwAt;
      strip(m); mm.set(r.id, m);
    }
    colls.members = mm;
    const db = {};
    Object.keys(kv).forEach(k => { db[k] = kv[k]; });
    Object.keys(colls).forEach(c => {
      const m = colls[c], ids = (order[c] || []).filter(id => m.has(id)), seen = new Set(ids);
      for (const id of m.keys()) if (!seen.has(id)) ids.push(id);
      db[c] = ids.map(id => m.get(id));
    });
    if (db.settings) {
      if (st[0]) db.settings.joinApprove = st[0].v === true;
      if (rp.length) { const by = {}; rp.forEach(x => (by[x.role] = by[x.role] || []).push(x.menu)); db.settings.rolePerms = Object.assign({}, db.settings.rolePerms || {}, by); }
    }
    return { db, empty: !kvRows.length };
  }

  /* MySQL 에 쓰기: 바뀐 건만 */
  async function write(conn, changes, now) {
    for (const ch of changes) {
      if (ch.t === 'row' && ch.coll === 'members') { if (ch.json) await writeMember(conn, JSON.parse(ch.json)); continue; }   // 회원 삭제는 하지 않음(탈퇴는 칸으로)
      if (ch.t === 'row') {
        if (ch.json === null) { await conn.execute('DELETE FROM pw_rows WHERE coll = ? AND id = ?', [ch.coll, ch.id]); continue; }
        const o = JSON.parse(ch.json), mid = o.memberId || o.authorId || null;
        await conn.execute('INSERT INTO pw_rows (coll, id, member_id, body) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE member_id = VALUES(member_id), body = VALUES(body)',
          [ch.coll, ch.id, mid ? String(mid).slice(0, 40) : null, encB(ch.json, 'pw:' + ch.coll + ':' + ch.id)]);
        continue;
      }
      const k = ch.t === 'order' ? '@order:' + ch.coll : ch.k;
      if (ch.json === null) { await conn.execute('DELETE FROM pw_kv WHERE k = ?', [k]); continue; }
      await conn.execute('INSERT INTO pw_kv (k, body) VALUES (?,?) ON DUPLICATE KEY UPDATE body = VALUES(body)', [k, encB(ch.json, 'pw:kv:' + k)]);
      if (ch.t === 'kv' && ch.k === 'settings') await syncSettings(conn, JSON.parse(ch.json));
    }
    void now;
  }
  async function syncSettings(conn, s) {
    await conn.execute("INSERT INTO settings (k, v, updated_by) VALUES ('joinApprove', CAST(? AS JSON), '업무 엔진') ON DUPLICATE KEY UPDATE v = VALUES(v)", [JSON.stringify(!!s.joinApprove)]);
    if (s.rolePerms) {
      await conn.execute("DELETE FROM admin_role_perms WHERE role <> '대표'");
      for (const role of Object.keys(s.rolePerms)) { if (role === '대표') continue; for (const menu of s.rolePerms[role] || []) await conn.execute('INSERT IGNORE INTO admin_role_perms (role, menu) VALUES (?, ?)', [String(role).slice(0, 20), String(menu).slice(0, 40)]); }
    }
  }
  const s = (v, n) => String(v == null ? '' : v).slice(0, n);
  const digits = v => String(v || '').replace(/\D/g, '');
  async function writeMember(conn, m) {
    const body = Object.assign({}, m); strip(body);
    const vals = [s(m.name, 100), s(m.nameEn, 100), s(m.email, 190).toLowerCase(), m.kind === 'biz' ? 'biz' : 'person', s(m.bizNo, 12), s(m.ceo, 100), s(m.bizName, 100), s(m.bizType, 100), s(m.bizItem, 100),
      s(m.manager, 100), sec.enc(m.managerPhone || '', 'members.manager_phone'), sec.enc(m.phone || '', 'members.phone'), sec.hmac(digits(m.phone)), sec.enc(m.pccc || '', 'members.pccc'), s(m.zip, 10),
      sec.enc(m.addr || '', 'members.addr'), Math.max(0, Math.min(127, +m.grade || 1)), Math.round(+m.balance || 0), Math.round(+m.point || 0), m.approved === false ? 0 : 1,
      m.smsOk === false ? 0 : 1, m.kakaoOk === false ? 0 : 1, m.emailOk === false ? 0 : 1, m.memo == null ? null : String(m.memo), m.left ? 1 : 0, m.finalLeft ? 1 : 0,
      encB(JSON.stringify(body), 'members.pw_body')];
    const [r] = await conn.execute(`UPDATE members SET name=?, name_en=?, email=?, kind=?, biz_no=?, ceo=?, biz_name=?, biz_type=?, biz_item=?, manager=?, manager_phone_enc=?, phone_enc=?, phone_hmac=?,
      pccc_enc=?, zip=?, addr_enc=?, grade=?, balance=?, point=?, approved=?, sms_ok=?, kakao_ok=?, email_ok=?, memo=?, left_yn=?, final_left=?, pw_body=? WHERE id = ?`, vals.concat([m.id]));
    if (!r.affectedRows) {   // 엔진이 만든 회원(관리자 화면 등) — 비밀번호 없이 들어감(비밀번호 찾기로 정함)
      await conn.execute(`INSERT INTO members (id, login_id, box, name, joined_at) VALUES (?,?,?,?,NOW())`, [s(m.id, 40), s(m.loginId || m.id, 20).toLowerCase(), s(m.box || ('X' + m.id), 20), s(m.name || '-', 100)]);
      await conn.execute(`UPDATE members SET name=?, name_en=?, email=?, kind=?, biz_no=?, ceo=?, biz_name=?, biz_type=?, biz_item=?, manager=?, manager_phone_enc=?, phone_enc=?, phone_hmac=?,
        pccc_enc=?, zip=?, addr_enc=?, grade=?, balance=?, point=?, approved=?, sms_ok=?, kakao_ok=?, email_ok=?, memo=?, left_yn=?, final_left=?, pw_body=? WHERE id = ?`, vals.concat([m.id]));
    }
  }

  /* MySQL 에서 다시 읽어 PW.db 를 만들고, 확장 파일의 칸 채우기(ensure)가 바꾼 것은 곧바로 저장 */
  async function reload(conn) {
    const { db, empty } = await readAll(conn);
    let fromDb;
    if (empty) {
      // 처음: store.js 의 처음 자료에서 사람·주문·돈을 비우고 설정만 남김 + 1단계 표의 회원
      delete V.mem.pw_v2; PW.load();
      const d = PW.db;
      DEMO_EMPTY.forEach(k => { if (Array.isArray(d[k])) d[k] = []; });
      d.posts = (d.posts || []).filter(p => !p.memberId && !p.authorId);
      (d.coupons || []).forEach(c => { c.issuedCount = 0; c.issuedTo = {}; c.regCount = 0; });
      (d.racks || []).forEach(r => { Object.keys(r).forEach(k => { if (!['code', 'centerId', 'kind', 'size', 'use', 'created', 'group', 'label', 'memo'].includes(k)) delete r[k]; }); });
      (d.admins || []).forEach(strip);
      d.members = db.members || [];
      if (db.settings && d.settings) { d.settings.joinApprove = db.settings.joinApprove; }
      fromDb = { rows: {}, kv: {}, order: {} };   // DB 는 비어 있음 → 전부 씀
      V.mem.pw_v2 = JSON.stringify(d);
    } else {
      if (!db.members) db.members = [];
      fromDb = serialize(db);
      V.mem.pw_v2 = JSON.stringify(db);
    }
    PW.load();                       // store.js 의 load: 옛 자료 칸 채우기 + 확장 파일 ensure
    delete V.mem.pw_v2;
    const now = serialize(PW.db), ch = diff(fromDb, now);
    if (ch.length) await write(conn, ch, now);
    snap = now; dirty = false;
    return ch.length;
  }

  /* 누가 부르는지 vm 에 알림: 고객이면 PW.me(), 관리자면 ADM.ME(담당자 이름) */
  function setWho(who) {
    if (who.kind === 'member') V.sess[SESSION_KEY] = who.id; else delete V.sess[SESSION_KEY];
    V.ctx.ADM = who.kind === 'admin' ? { ME: who.name } : undefined;
  }

  /* 바꾸는 일 하나: work() 는 PW.db 를 바꾸고 결과를 돌려줌(동기). 거부(Deny)면 아무것도 쓰지 않음 */
  function mutate(who, work) {
    return lock(() => tx(pool, async conn => {
      const [[r]] = await conn.query('SELECT rev FROM pw_rev WHERE id = 1 FOR UPDATE');
      const dbRev = Number(r.rev);
      if (dirty || dbRev !== rev || !snap) { await reload(conn); }
      setWho(who);
      let result, err = null;
      try { result = work(PW); } catch (e) { err = e; }
      const now = serialize(PW.db), ch = diff(snap, now);
      if (err) { if (ch.length) dirty = true; throw err; }   // 반쯤 바뀐 자료는 버리고 다음 요청에서 MySQL 로 다시 읽음
      let newRev = dbRev;
      if (ch.length) { await write(conn, ch, now); newRev = dbRev + 1; await conn.execute('UPDATE pw_rev SET rev = ? WHERE id = 1', [newRev]); }
      snap = now; rev = newRev;
      return { result: sanitize(result), changes: viewChanges(who, ch), raw: ch.length, rev: newRev };
    }).catch(e => { if (!(e && e.deny)) dirty = true; throw e; }));
  }
  /* 읽기: 최신이면 그대로, 아니면 다시 읽음 */
  function read(fn) {
    return lock(async () => {
      const [[r]] = await pool.query('SELECT rev FROM pw_rev WHERE id = 1');
      if (dirty || Number(r.rev) !== rev || !snap) {
        await tx(pool, async conn => { const [[x]] = await conn.query('SELECT rev FROM pw_rev WHERE id = 1 FOR UPDATE'); const n = await reload(conn); let v = Number(x.rev); if (n) { v += 1; await conn.execute('UPDATE pw_rev SET rev = ? WHERE id = 1', [v]); } rev = v; });
      }
      return fn(PW, rev);
    });
  }
  async function currentRev() { const [[r]] = await pool.query('SELECT rev FROM pw_rev WHERE id = 1'); return Number(r.rev); }
  /* 1단계 길(가입·승인·비밀번호)이 members 표를 바꾼 뒤: 화면들이 알 수 있게 rev + 1, 엔진은 다음에 다시 읽음 */
  async function touch() { dirty = true; await pool.execute('UPDATE pw_rev SET rev = rev + 1 WHERE id = 1'); }

  function sanitize(v) {
    if (v === undefined) return null;
    try { return JSON.parse(JSON.stringify(v, (k, x) => (PRIVATE_KEYS.includes(k) ? undefined : x))); } catch (e) { return null; }
  }

  /* ---------- 보이는 범위 ---------- */
  /* who: {kind:'admin'|'member'|'guest', id} → 한 건을 그 사람에게 보일 꼴로(안 보이면 null) */
  function viewRow(who, coll, row) {
    if (!row) return null;
    if (who.kind === 'admin') { const c = clone(row); strip(c); return c; }
    const me = who.kind === 'member' ? who.id : null;
    if (coll === 'members') return me && row.id === me ? strip(clone(row)) : null;
    if (coll === 'admins') return null;
    if (coll === 'posts') {
      const b = ((snapBoards()) || []).filter(x => x.code === row.board)[0];
      const own = me && (row.authorId === me || row.memberId === me);
      return own || (b ? b.type !== 'ONE' && !b.secret && b.viewAuth !== 'ADMIN' : !row.memberId && !row.authorId) ? clone(row) : null;
    }
    if (coll === 'nodata') {
      if (row.orderId || row.state === 'DONE' || row.state === 'DISCARD') return row.memberId === me && me ? clone(row) : null;
      const c = clone(row); delete c.memo; delete c.box; delete c.photos; if (c.claim && c.claim.memberId !== me) c.claim = { other: true }; return c;
    }
    if (coll === 'coupons') { const c = clone(row); delete c.issuedTo; return c; }
    if (PUBLIC_ROWS.includes(coll)) return clone(row);
    return me && row.memberId === me ? clone(row) : null;
  }
  function snapBoards() { return PW.db && PW.db.boards; }
  function viewKv(who, k, v) {
    if (who.kind === 'admin') return k === 'admins' ? (v || []).map(a => strip(Object.assign({}, a))) : clone(v);
    if (k === 'settings') { const c = clone(v); SETTINGS_HIDE.forEach(x => delete c[x]); return c; }
    if (Array.isArray(v)) {
      if (PUBLIC_KV.includes(k)) return clone(v);
      if (v.some(x => x && typeof x === 'object' && 'memberId' in x)) return who.kind === 'member' ? clone(v.filter(x => x && x.memberId === who.id)) : [];
      return undefined;
    }
    if (v && typeof v === 'object') return PUBLIC_KV.includes(k) ? clone(v) : undefined;
    return v;   // 고침 표시(true/false)·숫자
  }
  function viewDb(who) {
    const out = {}, d = PW.db;
    for (const k of Object.keys(d)) {
      if (isRows(k, d[k])) out[k] = d[k].map(r => viewRow(who, k, r)).filter(Boolean);
      else { const v = viewKv(who, k, d[k]); if (v !== undefined) out[k] = v; }
    }
    if (!out.members) out.members = [];
    return out;
  }
  /* 엔진이 돌려준 차이를 그 사람에게 보일 것만 */
  function viewChanges(who, changes) {
    const out = [];
    for (const ch of changes) {
      if (ch.t === 'row') {
        const row = ch.json ? JSON.parse(ch.json) : null;
        if (!row) { out.push({ coll: ch.coll, id: ch.id, row: null }); continue; }   // 지워진 건: 안 보이던 건이면 화면에 없으니 지워도 그만
        const v = viewRow(who, ch.coll, row);
        out.push({ coll: ch.coll, id: ch.id, row: v });   // v 가 null 이면 이제 안 보이는 건 → 화면에서 뺌
      } else if (ch.t === 'kv') {
        const v = ch.json === null ? undefined : viewKv(who, ch.k, JSON.parse(ch.json));
        if (v !== undefined || ch.json === null) out.push({ k: ch.k, v: v === undefined ? null : v, del: ch.json === null });
      } else if (ch.t === 'order') {
        const arr = (PW.db[ch.coll] || []);
        out.push({ order: ch.coll, ids: arr.filter(r => viewRow(who, ch.coll, r)).map(r => String(r.id)) });
      }
    }
    return out;
  }

  /* 고객 인자 검사에 쓰는 도구: 지금 PW.db 기준 */
  function custCtx(who) {
    const d = PW.db, own = new Map();
    for (const k of Object.keys(d)) {
      if (!Array.isArray(d[k])) continue;
      if (k === 'members') { d[k].forEach(m => own.set(String(m.id), m.id)); continue; }
      d[k].forEach(r => { if (r && r.id != null && (r.memberId || r.authorId)) own.set(String(r.id), r.memberId || r.authorId); });
    }
    const member = PW.member(who.id);
    if (!member) throw new P.Deny('로그인이 필요합니다');
    return {
      me: who.id, member, db: d, now: () => PW.now(),
      owner: v => own.get(v),
      ownOrder(id) { const o = id && PW.order(id); if (!o) throw new P.Deny('주문 없음: ' + (id || '')); if (o.memberId !== who.id) throw new P.Deny('다른 회원의 주문은 다룰 수 없습니다'); return o; },
      ownRow(coll, id) { const r = (d[coll] || []).filter(x => x.id === id)[0]; if (!r) throw new P.Deny('자료 없음'); if (r.memberId !== who.id) throw new P.Deny('다른 회원의 자료는 다룰 수 없습니다'); return r; }
    };
  }

  /* 함수 실행(권한 검사 포함). 함수 객체에 남은 까닭 글(PW.updateOrder.why 같은 것)도 함께 돌려줌 */
  function call(who, fn, args) {
    return mutate(who, PW => {
      if (typeof PW[fn] !== 'function') throw new P.Deny('없는 기능입니다 (' + fn + ')');
      args = Array.isArray(args) ? clone(args) : [];
      if (who.kind === 'member') P.checkCustomer(fn, args, custCtx(who));
      else if (who.kind === 'guest') { if (!P.GUEST[fn]) throw new P.Deny('로그인이 필요합니다'); }
      else if (who.kind !== 'admin') throw new P.Deny('로그인이 필요합니다');
      const before = whyProps();
      const res = PW[fn].apply(PW, args);
      const after = whyProps(), props = {};
      Object.keys(after).forEach(k => { if (JSON.stringify(after[k]) !== JSON.stringify(before[k]) || k === fn) props[k] = after[k]; });
      return { value: res, props };
    });
  }
  function whyProps() {
    const o = {};
    Object.keys(PW).forEach(k => { const f = PW[k]; if (typeof f !== 'function') return; const p = {}; let any = false; ['why', 'field', 'code'].forEach(x => { if (f[x] !== undefined && typeof f[x] !== 'function') { p[x] = f[x]; any = true; } }); if (any) o[k] = p; });
    return o;
  }

  /* 화면이 직접 고친 건 받기(PW.save). items: [{coll,id,row|null,prev}] · kv: [{k,v,prev}] — prev 는 화면이 받았던 자료의 지문(fnv) */
  function save(who, items, kvs) {
    return mutate(who, PW => {
      const d = PW.db, c = who.kind === 'member' ? custCtx(who) : null;
      for (const it of items || []) {
        const coll = String(it.coll || ''), id = String(it.id || '');
        if (!coll || !id || /^(__|@)/.test(coll)) throw new P.Deny('자료 이름이 맞지 않습니다');
        const arr = d[coll] = Array.isArray(d[coll]) ? d[coll] : [];
        const idx = arr.findIndex(x => x && String(x.id) === id), cur = idx >= 0 ? arr[idx] : null;
        const seen = cur ? JSON.stringify(viewRow(who, coll, cur)) : 'null';
        if (it.prev !== undefined && fnv(seen) !== it.prev) throw new P.Deny('다른 화면에서 먼저 바뀐 자료입니다. 새로 고친 뒤 다시 해 주십시오');
        const next = it.row ? Object.assign({}, it.row) : null;
        if (next) { strip(next); next.id = cur ? cur.id : next.id; }
        if (who.kind === 'member' && coll === 'members' && cur) {   // 고객 화면은 자기 줄만 받았으니 서버만 아는 칸은 서버 값 유지
          Object.keys(cur).forEach(k => { if (!(k in next)) next[k] = cur[k]; });
        }
        if (cur && next && !P.changedKeys(viewRow(who, coll, cur), next).length) continue;   // 칸 순서만 다른 것은 건너뜀
        P.checkSaveRow(who, coll, cur, next, c);
        if (!next) { if (idx >= 0) arr.splice(idx, 1); }
        else if (idx >= 0) arr[idx] = Object.assign(cur, next);
        else arr.unshift(next);
      }
      for (const x of kvs || []) {
        const k = String(x.k || ''); P.checkSaveKv(who, k);
        if (x.prev !== undefined && fnv(JSON.stringify(viewKv(who, k, d[k]) === undefined ? null : viewKv(who, k, d[k]))) !== x.prev) throw new P.Deny('다른 화면에서 먼저 바뀐 설정입니다. 새로 고친 뒤 다시 해 주십시오');
        if (Array.isArray(d[k]) && isRows(k, d[k])) throw new P.Deny('자료 이름이 맞지 않습니다');
        if (x.del) delete d[k]; else d[k] = x.v;
      }
      PW.db.rev = (PW.db.rev || 0) + 1;
      return { value: { ok: true }, props: {} };
    });
  }

  return { call, save, read, touch, currentRev, viewDb, viewChanges, viewRow, PW: () => PW, fnv, _internal: { serialize, diff, isRows } };
}

module.exports = { makeEngine, fnv, makeVM };
