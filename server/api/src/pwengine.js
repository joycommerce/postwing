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
const { tx, t16 } = require('./db');
const { makeTracker } = require('./track');
const P = require('./pwperms');
const Pii = require('./pii');

const SHARED = path.join(__dirname, '..', '..', '..', 'shared');
const SESSION_KEY = 'pw_v2_me';
// 처음 켤 때 store.js 의 가짜 시험 자료(seed)에서 지울 것: 사람·주문·돈·기록. 설정·요율·게시판 틀·페이지·배너·랙 틀은 남김
const DEMO_EMPTY = ['members', 'orders', 'packages', 'nodata', 'payments', 'ledger', 'depositReqs', 'chats', 'notices', 'merged', 'stockUses', 'deleted', 'points', 'bankIn',
  'refundReqs', 'taxDocs', 'smsPoints', 'ivcLog', 'rackLog', 'ivcMiss', 'reviews', 'mkOrders', 'mkMaps'];
const PRIVATE_KEYS = ['pw', 'pwh', 'masked', 'pwReset'];   // 서버에 두지도, 화면에 주지도 않는 칸(평문 비밀번호·목업 해시)
// 고객(손님)에게도 주는 배열(공개 자료)
const PUBLIC_ROWS = ['banners', 'recoms', 'shopCats', 'shopSites', 'events', 'popups', 'pages', 'mallCats', 'mall', 'coupons', 'reviews'];
const PUBLIC_KV = ['boards', 'v', 'rev', 'seq'];
const SETTINGS_HIDE = ['notifyApi', 'rolePerms', 'workerIds', 'workers', 'smsPoint', 'lmsFrom', 'notifyCost', 'menuOff'];
const KV_HIDE = ['authCodes'];   // 본인 확인 번호(혹시 엔진에 생겨도) — 누구에게도 주지 않음
const SYSTEM = { kind: 'admin', id: 'system', name: '시스템', role: '대표', perms: ['*'] };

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
  /* b4: 서버에서는 업무 함수 끝의 PW.save() 가 자료 전체를 JSON 으로 만들어 메모리 저장소에 쓰지 않게(저장은 엔진이 바뀐 건만 MySQL 에).
     번호(rev)·다시 그리기 알림은 store.js 의 save 와 같게 — 업무 함수 내용은 그대로 */
  ctx.PW.save = function () { const P = ctx.PW; P.db.rev = (P.db.rev || 0) + 1; P._fresh = false; P.changeSource = 'local'; if (P._emit) P._emit(); };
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
  const s = { rows: {}, kv: {}, order: {}, ids: {} };
  for (const k of Object.keys(db)) {
    const v = db[k];
    if (isRows(k, v)) {
      const m = s.rows[k] = new Map(), ids = [];
      for (const x of v) { const id = String(x.id); ids.push(id); const c = Object.assign({}, x); strip(c); m.set(id, JSON.stringify(c)); }
      s.order[k] = JSON.stringify(ids); s.ids[k] = ids;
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

/* b4: 건 단위 차이 — 업무 함수가 건드린 건·칸(track.js 가 적은 것)만 직렬화해 견줌. snap 을 그 자리에서 고침.
   꼴이 바뀌어 건 단위로 못 견주면 null(→ 전체 견줌) */
function rowJson(x) { const c = Object.assign({}, x); strip(c); return JSON.stringify(c); }
function diffTracked(snap, db, m) {
  const out = [], touched = new Set([...m.rows.keys(), ...m.colls]), kvs = new Set(m.kv);
  for (const k of m.repl) { if (snap.rows[k] || (Array.isArray(db[k]) && isRows(k, db[k]))) touched.add(k); else kvs.add(k); }
  // 먼저 건 단위로 견줄 수 있는지만 봄(snap 을 고치기 전에) — 안 되면 null
  for (const c of touched) {
    const arr = db[c], old = snap.rows[c], member = m.colls.has(c) || m.repl.has(c) || !old;
    if (kvs.has(c) || (arr !== undefined && member && !isRows(c, arr))) { diffTracked.why = c + ': 건 자료 꼴이 아님'; return null; }
    if (!member && arr !== undefined) for (const row of (m.rows.get(c) || [])) if (!old.has(String(row.id))) { diffTracked.why = c + ': 모르는 id ' + row.id; return null; }
  }
  for (const k of kvs) if (snap.rows[k]) { diffTracked.why = k + ': 건 자료가 칸으로 바뀜'; return null; }
  for (const c of touched) {
    const arr = db[c], old = snap.rows[c], member = m.colls.has(c) || m.repl.has(c) || !old;
    if (arr === undefined) {   // 칸째 지움
      if (!old) continue;
      for (const id of old.keys()) out.push({ t: 'row', coll: c, id, json: null });
      out.push({ t: 'order', coll: c, json: null }); delete snap.rows[c]; delete snap.order[c]; delete snap.ids[c]; continue;
    }
    const map = old || (snap.rows[c] = new Map());
    let idSet = null;
    if (member) {
      const ids = arr.map(x => String(x.id)), oldIds = snap.ids[c] || [];
      idSet = new Set(ids);
      const added = [], addedSet = new Set();
      arr.forEach((x, i) => { const id = ids[i]; if (!map.has(id)) { const j = rowJson(x); out.push({ t: 'row', coll: c, id, json: j }); map.set(id, j); added.push(id); addedSet.add(id); } });
      const removed = new Set();
      for (const id of map.keys()) if (!idSet.has(id)) { out.push({ t: 'row', coll: c, id, json: null }); removed.add(id); }
      removed.forEach(id => map.delete(id));
      const oj = JSON.stringify(ids);
      if (snap.order[c] !== oj) {
        // 앞·뒤에 붙이거나 뺀 것뿐이면(simple) 순서 목록 전체를 다시 쓰지 않음 — 새 건에 자리 번호(head/tail)만
        const keptOld = oldIds.filter(id => !removed.has(id)), keptNew = ids.filter(id => !addedSet.has(id));
        let simple = keptOld.length === keptNew.length && keptOld.every((id, i) => id === keptNew[i]), head = [], tail = [];
        if (simple && added.length) {
          let h = 0; while (h < ids.length && addedSet.has(ids[h])) h++;
          let t = ids.length; while (t > h && addedSet.has(ids[t - 1])) t--;
          if (h + (ids.length - t) !== added.length) simple = false; else { head = ids.slice(0, h); tail = ids.slice(t); }
        }
        out.push({ t: 'order', coll: c, json: oj, simple, head, tail });
        snap.order[c] = oj;
      }
      snap.ids[c] = ids;
    }
    for (const row of (m.rows.get(c) || [])) {
      const id = String(row.id);
      if (idSet && !idSet.has(id)) continue;   // 배열에서 빠진 건
      const j = rowJson(row);
      if (map.get(id) !== j) { if (!out.some(o => o.t === 'row' && o.coll === c && o.id === id)) out.push({ t: 'row', coll: c, id, json: j }); map.set(id, j); }
    }
  }
  for (const k of kvs) {
    const v = db[k], j = v === undefined ? undefined : JSON.stringify(v);
    if (snap.kv[k] !== j) { out.push({ t: 'kv', k, json: j === undefined ? null : j }); if (j === undefined) delete snap.kv[k]; else snap.kv[k] = j; }
  }
  return out;
}

function makeEngine(pool, sec, M, log, opts) {
  log = log || (() => {}); opts = opts || {};
  const V = makeVM(), PW = V.PW;
  let rev = -1, snap = null, dirty = true, queue = Promise.resolve();
  const T = makeTracker((k, v) => (snap.rows[k] ? 'rows' : snap.kv[k] !== undefined ? 'kv' : isRows(k, v) ? 'rows' : 'kv'));   // b4: 건 단위 추적(엔진 하나에 하나)
  let curRaw = null; const rawDb = () => curRaw || PW.db;   // 업무 함수가 도는 동안 감싸지 않은 자료(읽기 전용 검사용)
  let pos = {};   // b4: 배열 자료별 자리 번호 범위 {lo, hi}(MySQL 에서 다시 읽을 때 정함)
  const stats = { projErr: 0, notifySent: 0, notifyFail: 0, fullDiff: 0 };
  /* b4: rev 별 변경 기록(메모리, 최근 LOG_MAX 개) — 화면이 3초마다 "since 이후 바뀐 건"만 받게(GET /api/pw/changes). 모자라면 화면은 전체를 받음 */
  const LOG_MAX = (opts && opts.logMax) || 500, changeLog = [];
  function keepLog(r, ch, prev) { if (changeLog.length && changeLog[changeLog.length - 1].rev !== prev) changeLog.length = 0; changeLog.push({ rev: r, ch }); if (changeLog.length > LOG_MAX) changeLog.shift(); }

  /* 바깥 발송 연결 자리: 업무 함수가 만든 알림('대기')을 server/notify 로(outbox.send). 연결이 없으면 지금처럼 '모의'로만 남음 */
  const ob = opts.outbox || null, sendResults = new Map();
  let inflight = [], flushTimer = null;
  if (ob) {
    PW.notifyReady = () => ob.ready();
    PW.notifyTransport = p => { const pr = ob.send(p).then(r => { sendResults.set(p.ref, r || { ok: false }); return r; }, () => { const r = { ok: false, why: '발송 서버에 닿지 못했습니다' }; sendResults.set(p.ref, r); return r; }); inflight.push(pr); return pr; };
  }
  function scheduleNotify() {
    if (!ob || !ob.ready() || flushTimer) return;
    flushTimer = setImmediate(async () => {
      flushTimer = null;
      try {
        await lock(() => { PW.flushNotices(); });
        const wait = inflight; inflight = [];
        await Promise.allSettled(wait);
        if (sendResults.size) await mutate(SYSTEM, PW => { applySent(PW); return { value: null, props: {} }; }, { quiet: true });
      } catch (e) { log('알림 발송 처리 실패: ' + (e && e.message)); }
    });
  }
  /* store.notify.js 의 done() 과 같은 반영(엔진이 다시 읽혀 done 이 사라졌어도 결과가 남게 — 이미 반영된 건은 건너뜀) */
  function applySent(PW) {
    for (const [id, r] of sendResults) {
      const n = (PW.db.notices || []).filter(x => x.id === id)[0];
      if (n && n.state === '대기') {
        if (r.ok) {
          n.state = '발송'; n.msgId = r.msgId || '';
          if (r.channel === '문자' && n.channel === '알림톡') { n.result = r.fallback ? '알림톡 실패 → 문자로 대신 보냄' : '승인 코드 없음 → 문자로 보냄'; n.kind = r.kind || PW.smsKind(n.sms || n.text); }
          else { n.result = '보냄'; if (r.kind) n.kind = r.kind; }
          n.cost = PW.noticeCost(n.kind); PW.db.settings.smsPoint = (PW.db.settings.smsPoint || 0) - n.cost;
        } else { n.state = '실패'; n.result = r.why || '보내지 못했습니다'; n.cost = 0; }
        n.sentAt = PW.now();
      }
      if (r.ok) stats.notifySent++; else stats.notifyFail++;
    }
    sendResults.clear();
  }
  const encB = (j, aad) => sec.enc(j, aad), decB = (b, aad) => sec.dec(b, aad);
  function lock(fn) { const p = queue.then(fn, fn); queue = p.catch(() => {}); return p; }

  /* ---------- MySQL → PW.db ---------- */
  async function readAll(conn) {
    pos = {};
    const [kvRows] = await conn.query('SELECT k, body FROM pw_kv');
    const [rows] = await conn.query('SELECT coll, id, body, pos FROM pw_rows');
    const [mrows] = await conn.query(`SELECT ${M.COLS}, pw_body FROM members`);
    const [cps] = await conn.query('SELECT member_id, id, def_id, name, kind, value, src, issued_at, expires, used_at, order_id, cancelled FROM member_coupons ORDER BY issued_at');
    const [st] = await conn.query("SELECT k, v FROM settings WHERE k = 'joinApprove'");
    const [rp] = await conn.query('SELECT role, menu FROM admin_role_perms');
    const [ads] = await conn.query('SELECT id, login_id, name, role, center_ids, use_yn, created_at FROM admins ORDER BY created_at, id');
    const kv = {}, order = {};
    for (const r of kvRows) { const j = JSON.parse(decB(r.body, 'pw:kv:' + r.k)); if (r.k.startsWith('@order:')) order[r.k.slice(7)] = j; else kv[r.k] = j; }
    const colls = {};
    Object.keys(order).forEach(c => { colls[c] = new Map(); });   // 건이 0개인 배열 자료도 칸은 살림
    const posOf = {};   // b4: 순서 목록에 없는 건의 자리 번호(음수 = 목록 앞, 0 이상 = 목록 뒤)
    for (const r of rows) { (colls[r.coll] = colls[r.coll] || new Map()).set(r.id, JSON.parse(decB(r.body, 'pw:' + r.coll + ':' + r.id))); (posOf[r.coll] = posOf[r.coll] || new Map()).set(r.id, Number(r.pos) || 0); }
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
      const m = colls[c], listed = (order[c] || []).filter(id => m.has(id)), seen = new Set(listed), pm = posOf[c] || new Map();
      const rest = [...m.keys()].filter(id => !seen.has(id)).map((id, i) => [id, pm.get(id) || 0, i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]);
      const ids = rest.filter(x => x[1] < 0).map(x => x[0]).concat(listed, rest.filter(x => x[1] >= 0).map(x => x[0]));
      let lo = 0, hi = 0; pm.forEach(v => { if (v < lo) lo = v; if (v > hi) hi = v; }); pos[c] = { lo, hi };
      db[c] = ids.map(id => m.get(id));
    });
    // 관리자 계정은 서버 admins 표가 기준(로그인·권한과 같은 자료). 엔진 쪽 사본은 화면 표시용
    db.admins = ads.map(a => ({ id: a.id, loginId: a.login_id, name: a.name, role: a.role, centerIds: Array.isArray(a.center_ids) ? a.center_ids : [], use: !!a.use_yn, created: t16(a.created_at).slice(0, 10) }));
    if (db.settings) {
      if (st[0]) db.settings.joinApprove = st[0].v === true;
      if (rp.length) { const by = {}; rp.forEach(x => (by[x.role] = by[x.role] || []).push(x.menu)); db.settings.rolePerms = Object.assign({}, db.settings.rolePerms || {}, by); }
    }
    return { db, empty: !kvRows.length };
  }

  /* MySQL 에 쓰기: 바뀐 건만 */
  async function write(conn, changes) {
    // b4: 건 본문 쓰기는 200 건씩 한 문장으로(주문 수천 건을 한 번에 넣을 때 왕복을 줄임) — 순서 번호·삭제보다 먼저 비움
    let buf = [];
    const flushBuf = async () => {
      if (!buf.length) return;
      const rows = buf; buf = [];
      await conn.query('INSERT INTO pw_rows (coll, id, member_id, body) VALUES ' + rows.map(() => '(?,?,?,?)').join(',') + ' ON DUPLICATE KEY UPDATE member_id = VALUES(member_id), body = VALUES(body)', rows.flat());
    };
    for (const ch of changes) {
      if (!(ch.t === 'row' && ch.json !== null && ch.coll !== 'members' && ch.coll !== 'admins')) await flushBuf();
      if (ch.coll === 'admins' || (ch.t === 'kv' && ch.k === 'admins')) continue;   // 관리자 계정은 admins 표(서버 계정 관리 길)로만
      if (ch.t === 'row' && ch.coll === 'members') { if (ch.json) await writeMember(conn, JSON.parse(ch.json)); continue; }   // 회원 삭제는 하지 않음(탈퇴는 칸으로)
      if (ch.t === 'row') {
        await project(conn, ch);
        if (ch.json === null) { await conn.execute('DELETE FROM pw_rows WHERE coll = ? AND id = ?', [ch.coll, ch.id]); continue; }
        const o = JSON.parse(ch.json), mid = o.memberId || o.authorId || null;
        buf.push([ch.coll, ch.id, mid ? String(mid).slice(0, 40) : null, encB(ch.json, 'pw:' + ch.coll + ':' + ch.id)]);
        if (buf.length >= 200) await flushBuf();
        continue;
      }
      if (ch.t === 'order' && ch.simple && ch.json !== null && ch.coll !== 'members') {   // b4: 앞·뒤에 붙인 것뿐 — 새 건에 자리 번호만(순서 목록 전체를 다시 쓰지 않음)
        const p = pos[ch.coll] = pos[ch.coll] || { lo: 0, hi: 0 }, h = ch.head || [], tl = ch.tail || [];
        for (let i = 0; i < h.length; i++) await conn.execute('UPDATE pw_rows SET pos = ? WHERE coll = ? AND id = ?', [p.lo - h.length + i, ch.coll, h[i]]);
        if (h.length) p.lo -= h.length;
        for (let i = 0; i < tl.length; i++) await conn.execute('UPDATE pw_rows SET pos = ? WHERE coll = ? AND id = ?', [p.hi + 1 + i, ch.coll, tl[i]]);
        if (tl.length) p.hi += tl.length;
        continue;
      }
      const k = ch.t === 'order' ? '@order:' + ch.coll : ch.k;
      if (ch.json === null) { await conn.execute('DELETE FROM pw_kv WHERE k = ?', [k]); continue; }
      await conn.execute('INSERT INTO pw_kv (k, body) VALUES (?,?) ON DUPLICATE KEY UPDATE body = VALUES(body)', [k, encB(ch.json, 'pw:kv:' + k)]);
      if (ch.t === 'kv' && ch.k === 'settings') await syncSettings(conn, JSON.parse(ch.json));
    }
    await flushBuf();
  }
  async function syncSettings(conn, s) {
    await conn.execute("INSERT INTO settings (k, v, updated_by) VALUES ('joinApprove', CAST(? AS JSON), '업무 엔진') ON DUPLICATE KEY UPDATE v = VALUES(v)", [JSON.stringify(!!s.joinApprove)]);
    if (s.rolePerms) {
      await conn.execute("DELETE FROM admin_role_perms WHERE role <> '대표'");
      for (const role of Object.keys(s.rolePerms)) { if (role === '대표') continue; for (const menu of s.rolePerms[role] || []) await conn.execute('INSERT IGNORE INTO admin_role_perms (role, menu) VALUES (?, ?)', [String(role).slice(0, 20), String(menu).slice(0, 40)]); }
    }
  }
  /* 001 의 보고서용 표 채우기(매출·정산 SQL): 주문·청구·결제·장부·쿠폰 정의. 본문(pw_rows)이 기준이고 이 표는 사본.
     한 줄이 실패해도 업무 저장은 막지 않음(MySQL 은 실패한 문장만 되돌림) — 실패 수는 stats.projErr, 다시 채우기: npm run project */
  const dt = v => { const m = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}(?::\d{2})?))?/.exec(String(v || '')); return m ? m[1] + ' ' + (m[2] || '00:00') : null; };
  const dd = v => { const m = /^\d{4}-\d{2}-\d{2}/.exec(String(v || '')); return m ? m[0] : null; };
  const n0 = v => Math.round(+v || 0);
  async function project(conn, ch) {
    const run = async (sql, args) => { try { await conn.execute(sql, args); } catch (e) { stats.projErr++; log('보고서 표 채우기 실패(' + ch.coll + ' ' + ch.id + '): ' + e.code); } };
    const o = ch.json ? JSON.parse(ch.json) : null;
    if (ch.coll === 'ledger') {
      if (!o) return run('DELETE FROM ledger WHERE id = ?', [ch.id]);
      return run(`INSERT INTO ledger (id, at, member_id, kind, amount, balance, order_id, memo) VALUES (?,?,?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE at=VALUES(at), member_id=VALUES(member_id), kind=VALUES(kind), amount=VALUES(amount), balance=VALUES(balance), order_id=VALUES(order_id), memo=VALUES(memo)`,
        [s(o.id, 40), dt(o.at) || dt(new Date().toISOString()), s(o.memberId, 40), s(o.kind, 10), n0(o.amount), n0(o.balance), o.orderId ? s(o.orderId, 20) : null, s(o.memo, 500)]);
    }
    if (ch.coll === 'payments') {
      if (!o) return run('DELETE FROM payments WHERE id = ?', [ch.id]);
      return run(`INSERT INTO payments (id, at, member_id, order_id, charge_id, type, method, amount, cancel_at) VALUES (?,?,?,?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE at=VALUES(at), member_id=VALUES(member_id), order_id=VALUES(order_id), charge_id=VALUES(charge_id), type=VALUES(type), method=VALUES(method), amount=VALUES(amount), cancel_at=VALUES(cancel_at)`,
        [s(o.id, 40), dt(o.at) || dt(new Date().toISOString()), s(o.memberId, 40), o.orderId ? s(o.orderId, 20) : null, o.chargeId ? s(o.chargeId, 40) : (Array.isArray(o.chargeIds) && o.chargeIds[0] ? s(o.chargeIds[0], 40) : null),
          s(o.type || '', 10), s(o.method || '', 20), n0(o.amount), o.state === 'CANCEL' ? dt(o.cancelAt || o.canceledAt || o.at) : null]);
    }
    if (ch.coll === 'orders') {
      if (!o) { await run('DELETE FROM charges WHERE order_id = ?', [ch.id]); return run('UPDATE orders SET deleted_at = NOW() WHERE id = ?', [ch.id]); }
      await run(`INSERT INTO orders (id, type, member_id, center_id, method_id, status, kr_tracking, created_at, updated_at, shipped_at) VALUES (?,?,?,?,?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE type=VALUES(type), member_id=VALUES(member_id), center_id=VALUES(center_id), method_id=VALUES(method_id), status=VALUES(status), kr_tracking=VALUES(kr_tracking), updated_at=VALUES(updated_at), shipped_at=VALUES(shipped_at), deleted_at=NULL`,
        [s(o.id, 20), s(o.type || 'delivery', 10), s(o.memberId, 40), s(o.centerId, 20), s(o.methodId, 10), s(o.status, 20), s(o.krTracking, 60), dt(o.created) || dt(new Date().toISOString()), dt(o.updated || o.created) || dt(new Date().toISOString()), dt(o.shippedAt || o.outAt)]);
      await run('DELETE FROM charges WHERE order_id = ?', [ch.id]);
      for (const c of (o.charges || []).concat(o.voidCharges || [])) {   // 9차(GPT2): 취소한 청구도 VOID 로 보고 표에 남김
        if (!c || !c.id) continue;
        await run('INSERT INTO charges (id, order_id, type, amount, state, method, memo, created_at, paid_at) VALUES (?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE order_id=VALUES(order_id), type=VALUES(type), amount=VALUES(amount), state=VALUES(state), method=VALUES(method), memo=VALUES(memo), paid_at=VALUES(paid_at)',
          [s(c.id, 40), s(o.id, 20), s(c.type, 10), n0(c.amount), s(c.state || 'WAIT', 10), s(c.method, 20), s(c.memo, 500), dt(c.created) || dt(o.created) || dt(new Date().toISOString()), dt(c.paidAt)]);
      }
      return;
    }
    if (ch.coll === 'coupons') {   // 쿠폰 정의 → coupon_defs (1단계 가입 길이 이 표로 가입 쿠폰을 줌 — 관리자 쿠폰관리와 같은 자료가 되게)
      if (!o) return run("UPDATE coupon_defs SET use_yn = 'N' WHERE id = ?", [ch.id]);
      return run(`INSERT INTO coupon_defs (id, code, name, src, kind, value, qty, limit_cnt, reg_count, issued_count, from_date, to_date, days, use_yn, target, created_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,CAST(? AS JSON),?) ON DUPLICATE KEY UPDATE code=VALUES(code), name=VALUES(name), src=VALUES(src), kind=VALUES(kind), value=VALUES(value), qty=VALUES(qty),
        limit_cnt=VALUES(limit_cnt), reg_count=VALUES(reg_count), issued_count=VALUES(issued_count), from_date=VALUES(from_date), to_date=VALUES(to_date), days=VALUES(days), use_yn=VALUES(use_yn), target=VALUES(target)`,
        [s(o.id, 40), o.code ? s(o.code, 40) : null, s(o.name || '-', 200), s(o.src || 'EVENT', 10), o.kind === 'RATE' ? 'RATE' : 'FIXED', n0(o.value), Math.max(1, n0(o.qty) || 1), n0(o.limit), n0(o.regCount), n0(o.issuedCount),
          dd(o.from), dd(o.to), o.days == null ? 30 : n0(o.days), o.use === 'N' ? 'N' : 'Y', JSON.stringify(o.target || null), dt(o.created) || dt(new Date().toISOString())]);
    }
  }
  /* 회원의 쿠폰(엔진 member.coupons) → member_coupons 표(1단계 /api/me 가 읽는 곳) */
  async function syncMemberCoupons(conn, m) {
    for (const c of m.coupons || []) {
      if (!c || !c.id) continue;
      try {
        await conn.execute(`INSERT INTO member_coupons (id, member_id, def_id, name, kind, value, src, issued_at, expires, used_at, order_id, cancelled, issued_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
          ON DUPLICATE KEY UPDATE name=VALUES(name), kind=VALUES(kind), value=VALUES(value), expires=VALUES(expires), used_at=VALUES(used_at), order_id=VALUES(order_id), cancelled=VALUES(cancelled)`,
          [s(c.id, 40), m.id, s(c.defId, 40), s(c.name || '쿠폰', 200), c.kind === 'RATE' ? 'RATE' : 'FIXED', n0(c.value), s(c.src || 'ADMIN', 10), dt(c.issuedAt) || dt(new Date().toISOString()), dd(c.expires), dt(c.usedAt), s(c.orderId, 20), c.cancelled ? 1 : 0, s(c.by, 64)]);
      } catch (e) { stats.projErr++; log('회원 쿠폰 표 채우기 실패: ' + e.code); }
    }
  }
  const s = (v, n) => String(v == null ? '' : v).slice(0, n);
  const digits = v => String(v || '').replace(/\D/g, '');
  async function writeMember(conn, m) {
    const body = Object.assign({}, m); strip(body);
    const vals = [s(m.name, 100), s(m.nameEn, 100), s(m.email, 190).toLowerCase(), m.kind === 'biz' ? 'biz' : 'person', s(m.bizNo, 12), s(m.ceo, 100), s(m.bizName, 100), s(m.bizType, 100), s(m.bizItem, 100),
      s(m.manager, 100), sec.enc(m.managerPhone || '', 'members.manager_phone'), sec.enc(m.phone || '', 'members.phone'), digits(m.phone) ? sec.hmac(digits(m.phone)) : null, sec.enc(m.pccc || '', 'members.pccc'), s(m.zip, 10),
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
    if (m.box) await conn.execute('UPDATE members SET box = ? WHERE id = ? AND box <> ?', [s(m.box, 20), m.id, s(m.box, 20)]);   // 9차(s2): 관리자가 고친 사서함도 표에(로그인·검색 기준과 같게)
    await syncMemberCoupons(conn, m);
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
      d.admins = db.admins || [];   // 관리자 계정은 admins 표 그대로(store.js 의 가짜 관리자는 쓰지 않음)
      d.members = db.members || [];
      if (db.settings && d.settings) { d.settings.joinApprove = db.settings.joinApprove; }
      fromDb = { rows: {}, kv: {}, order: {}, ids: {} };   // DB 는 비어 있음 → 전부 씀
      V.mem.pw_v2 = JSON.stringify(d);
    } else {
      if (!db.members) db.members = [];
      fromDb = serialize(db);
      V.mem.pw_v2 = JSON.stringify(db);
    }
    PW.load();                       // store.js 의 load: 옛 자료 칸 채우기 + 확장 파일 ensure
    delete V.mem.pw_v2;
    const now = serialize(PW.db), ch = diff(fromDb, now);
    if (ch.length) await write(conn, ch);
    snap = now; dirty = false; changeLog.length = 0;   // 다시 읽었으면 그 전 변경 기록으로는 화면을 맞출 수 없음 → 화면은 전체를 다시 받음
    return ch.length;
  }

  /* 누가 부르는지 vm 에 알림: 고객이면 PW.me(), 관리자면 ADM.ME(담당자 이름) */
  function setWho(who) {
    if (who.kind === 'member') V.sess[SESSION_KEY] = who.id; else delete V.sess[SESSION_KEY];
    V.ctx.ADM = who.kind === 'admin' ? { ME: who.name } : undefined;
  }

  /* 바꾸는 일 하나: work() 는 PW.db 를 바꾸고 결과를 돌려줌(동기). 거부(Deny)면 아무것도 쓰지 않음 */
  function mutate(who, work, opt) {   // eslint-disable-line no-unused-vars
    return lock(() => tx(pool, async conn => {
      const [[r]] = await conn.query('SELECT rev FROM pw_rev WHERE id = 1 FOR UPDATE');
      const dbRev = Number(r.rev);
      if (dirty || dbRev !== rev || !snap) { await reload(conn); }
      setWho(who);
      let result, err = null;
      // b4: 업무 함수가 건드린 건만 적어 두고(track.js) 그 건만 견줌 — 전체 직렬화는 꼴이 바뀐 드문 때만
      const raw = PW.db; curRaw = raw; T.begin(); const px = T.wrap(raw);
      PW.db = px;
      try { result = work(PW); } catch (e) { err = e; }
      const after = PW.db; curRaw = null;
      PW.db = after === px ? raw : T.unwrap(after);
      let ch = after === px ? diffTracked(snap, raw, T.marks()) : null;
      if (ch === null) { stats.fullDiff++; stats.fullWhy = after === px ? diffTracked.why : 'PW.db 를 통째로 바꿈'; const now = serialize(PW.db); ch = diff(snap, now); snap = now; }
      if (err) { if (ch.length) dirty = true; throw err; }   // 반쯤 바뀐 자료는 버리고 다음 요청에서 MySQL 로 다시 읽음
      let newRev = dbRev;
      if (ch.length) { await write(conn, ch); newRev = dbRev + 1; await conn.execute('UPDATE pw_rev SET rev = ? WHERE id = 1', [newRev]); }
      rev = newRev;
      if (ch.length) keepLog(newRev, ch, dbRev);
      if (ch.some(c => c.t === 'row' && c.coll === 'notices' && c.json && JSON.parse(c.json).state === '대기')) scheduleNotify();
      return { result: maskResult(who, sanitize(result)), changes: viewChanges(who, ch), raw: ch.length, rev: newRev };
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
    if (who.kind === 'admin') { const c = clone(row); strip(c); return Pii.maskRow(coll, c, polOf(who)); }
    const me = who.kind === 'member' ? who.id : null;
    if (coll === 'members') return me && row.id === me ? strip(clone(row)) : null;
    if (coll === 'admins') return null;
    if (coll === 'posts') {
      const b = ((snapBoards()) || []).filter(x => x.code === row.board)[0];
      const own = me && (row.authorId === me || row.memberId === me);
      return own || (b ? b.type !== 'ONE' && !b.secret && b.viewAuth !== 'ADMIN' && (b.viewAuth !== 'MEMBER' || !!me) : !row.memberId && !row.authorId) ? clone(row) : null;
    }
    if (coll === 'nodata') {
      if (row.orderId || row.state === 'DONE' || row.state === 'DISCARD') return row.memberId === me && me ? clone(row) : null;
      const c = clone(row); delete c.memo; delete c.box; delete c.photos; if (c.claim && c.claim.memberId !== me) c.claim = { other: true };
      if (!(c.claim && c.claim.memberId === me)) c.tracking = trkMask(c.tracking);   // 남의 화물일 수 있는 송장은 끝 4자리만 — 전체 번호로 찾기는 /api/pw/nodata-find
      return c;
    }
    if (coll === 'coupons') { const c = clone(row); delete c.issuedTo; delete c.code; delete c.regCount; return c; }   // 12/16 보안: 쿠폰 등록 번호는 관리자만(로그인 없이 내려가던 것)
    if (coll === 'buyJobs') return null;   // 자동구매 작업(플랫폼 금액·주문번호)은 관리자만 — 손님 화면은 상품 줄의 buyStep 만 읽음
    if (PUBLIC_ROWS.includes(coll)) return clone(row);
    if (!(me && row.memberId === me)) return null;
    const c = clone(row);
    /* 12/16 밤샘 시험 T054: 관리자 메모와 관리자용 기록이 고객 브라우저 자료(PW.db)로 내려가던 것 — 화면에서만 가리지 않고 서버에서 뺌 */
    if (coll === 'orders') { delete c.adminMemo; c.log = []; if (PW.publicLog) { try { c.log = PW.publicLog(row) || []; } catch (e) { c.log = []; } } }   // 먼저 비우고, 고객용으로 걸러진 기록만 넣음
    return c;
  }
  function snapBoards() { return PW.db && PW.db.boards; }
  const trkMask = t => { const v = String(t || ''); return v.length > 4 ? '****' + v.slice(-4) : v; };
  function polOf(who) { if (who.kind !== 'admin') return null; if (!who.pii) who.pii = Pii.policyOf(who); return who.pii; }
  /* 함수가 돌려준 값 안의 자료 건(회원·주문 …)도 그 사람이 볼 꼴로 */
  const MASK_COLLS = ['members', 'orders', 'refundReqs', 'notices'];
  const VIEW_COLLS = ['posts', 'orders', 'members', 'refundReqs', 'notices', 'nodata', 'depositReqs', 'payments', 'ledger', 'points'];
  function maskResult(who, v, d) {
    d = d || 0;
    if (who.kind !== 'admin' && v != null && typeof v === 'object' && !Array.isArray(v) && v.id != null && v.ok === undefined && d <= 3) {   // 12/7: {ok, id} 같은 함수 결과는 자료 건이 아님(주문번호 id 때문에 null 로 바뀌던 것) — 안쪽 칸만 아래에서   // 9차(GPT): 고객·손님에게 돌려주는 자료 건도 state 와 같은 보이기 규칙(비밀글·남의 주문 등)
      for (const coll of VIEW_COLLS) { const row = (PW.db[coll] || []).find(x => x && String(x.id) === String(v.id)); if (row) return viewRow(who, coll, v); }
    }
    if (who.kind !== 'admin' && v != null && typeof v === 'object' && !Array.isArray(v) && d <= 3) { Object.keys(v).forEach(k => { v[k] = maskResult(who, v[k], d + 1); }); return v; }   // 감싼 결과({value, props}) 안까지
    if (who.kind !== 'admin' && Array.isArray(v) && d <= 3) return v.map(x => maskResult(who, x, d + 1));
    if (who.kind !== 'admin' || v == null || typeof v !== 'object' || d > 3) return v;
    if (Array.isArray(v)) return v.map(x => maskResult(who, x, d + 1));
    if (v.id != null) {
      for (const coll of MASK_COLLS) if ((PW.db[coll] || []).some(x => x && String(x.id) === String(v.id))) return Pii.maskRow(coll, v, polOf(who));
    }
    Object.keys(v).forEach(k => { v[k] = maskResult(who, v[k], d + 1); });
    return v;
  }
  function viewKv(who, k, v) {
    if (KV_HIDE.includes(k)) return undefined;
    if (k === 'taxDocs' && who.kind !== 'admin') {   // 세금계산서 발행 기록: 고객은 자기 결제 건만
      const mine = new Set((PW.db.payments || []).filter(p => who.kind === 'member' && p.memberId === who.id).map(p => String(p.id)));
      return (v || []).filter(x => x && mine.has(String(x.payId))).map(clone);
    }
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
  /* b4: 관리자 첫 화면 자료는 "일하는 몫"만 — 끝나지 않은 주문 전부 + 최근 WIN_DAYS 일 안에 바뀐 주문, 기록류는 최근 것과 그 주문에 딸린 것.
     나머지(보관·오래된 끝난 주문, 옛 기록)는 GET /api/pw/rows 로 검색·쪽 나눔. 상태판 건수는 hidden(빠진 주문의 상태별 수)로 맞춤 */
  const WIN_COLLS = ['orders', 'packages', 'payments', 'ledger', 'chats', 'notices', 'stockUses', 'points', 'ivcLog', 'rackLog', 'smsPoints', 'merged', 'deleted', 'ivcMiss'];
  const FINAL = new Set(['OUT_DONE', 'CANCEL', 'RET_DONE', 'REFUND_DONE', 'EXTRA_PAID', 'BUY_FINAL']);
  const winDays = () => Math.max(1, +(opts.windowDays || process.env.PW_WINDOW_DAYS || 45));
  const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const winFrom = () => { const d = new Date(); d.setDate(d.getDate() - winDays()); return ymd(d); };
  const dateOf = (coll, r) => String((coll === 'orders' ? r.updated || r.created : r.at || r.created || r.updated || r.date) || '').slice(0, 10);
  const orderOpen = o => !o.archived && !FINAL.has(o.status);
  function winKeep(d, from) {
    const keep = {}, ords = new Set();
    for (const o of d.orders || []) if (orderOpen(o) || (!o.archived && dateOf('orders', o) >= from)) ords.add(String(o.id));
    keep.orders = ords;
    for (const c of WIN_COLLS) {
      if (c === 'orders' || !Array.isArray(d[c]) || !isRows(c, d[c])) continue;
      const set = keep[c] = new Set();
      for (const r of d[c]) if (dateOf(c, r) >= from || (r.orderId && ords.has(String(r.orderId)))) set.add(String(r.id));
    }
    return keep;
  }
  const stubOf = o => ({ status: o.status, archived: !!o.archived, type: o.type || 'delivery', stockOrderId: o.stockOrderId ? 1 : 0, itemStock: (o.items || []).some(i => i && i.stockOrderId) ? 1 : 0 });
  function viewDb(who, opt) {
    const out = {}, d = PW.db, win = who.kind === 'admin' && opt && opt.window;
    const from = win ? winFrom() : '', keep = win ? winKeep(d, from) : null, hidden = {}, buckets = new Map();
    for (const k of Object.keys(d)) {
      if (isRows(k, d[k])) {
        let rows = d[k];
        if (keep && keep[k]) {
          const ks = keep[k]; rows = rows.filter(r => ks.has(String(r.id))); hidden[k] = d[k].length - rows.length;
          if (k === 'orders') for (const o of d[k]) if (!ks.has(String(o.id))) { const st = stubOf(o), bk = JSON.stringify(st), b = buckets.get(bk); if (b) b.n++; else buckets.set(bk, Object.assign(st, { n: 1 })); }
        }
        out[k] = rows.map(r => viewRow(who, k, r)).filter(Boolean);
      } else { const v = viewKv(who, k, d[k]); if (v !== undefined) out[k] = v; }
    }
    if (!out.members) out.members = [];
    if (win) out.__win = { from, days: winDays(), hidden, buckets: [...buckets.values()] };
    return out;
  }
  /* b4: 관리자 검색·쪽 나눔(창 밖 자료). q: {coll:'orders'|'*', from, to, ids[], memberId, q[](글 조각 — 주문·회원 글에 모두 들어 있어야), archived, page, size}
     → {rows:{coll:[…]}, total, page, size}. 주문을 주면 그 주문에 딸린 기록(포장·문의·결제·장부·알림 …)도 함께. 화면은 받은 것을 제 자료에 더하고 늘 하던 대로 거름 */
  function rowsQuery(who, q) {
    return read(PW => {
      const d = PW.db, out = {}, norm = v => String(v == null ? '' : v).replace(/[\s-]/g, '').toUpperCase();
      const terms = (q.q || []).map(norm).filter(Boolean), ids = new Set((q.ids || []).map(String));
      const mem = new Map((d.members || []).map(m => [String(m.id), m]));
      const inDate = (c, r) => { const t = c === 'orders' ? String(r.created || '').slice(0, 10) : dateOf(c, r); return (!q.from || t >= q.from) && (!q.to || t <= q.to); };
      const size = Math.max(1, Math.min(5000, +q.size || 2000)), page = Math.max(1, +q.page || 1);
      let ords = (d.orders || []).filter(o => {
        if (ids.size) return ids.has(String(o.id));
        if (q.memberId && o.memberId !== q.memberId) return false;
        if (q.archived && !o.archived) return false;
        if (q.status && q.status.length && q.status.indexOf(o.status) < 0) return false;
        if (q.stock && !(o.type === 'stock' || o.stockOrderId || (o.items || []).some(i => i && i.stockOrderId))) return false;
        if (!terms.length && !inDate('orders', o)) return false;
        if (terms.length) { const m = mem.get(String(o.memberId)) || {}, txt = norm(JSON.stringify(o)) + '|' + norm([m.name, m.loginId, m.box, m.nameEn].join('|')); if (!terms.every(t => txt.indexOf(t) >= 0)) return false; }
        return true;
      });
      const total = ords.length; ords = ords.slice((page - 1) * size, page * size);
      const oset = new Set(ords.map(o => String(o.id)));
      if (q.coll === 'orders' || q.coll === '*') out.orders = ords.map(o => viewRow(who, 'orders', o)).filter(Boolean);
      for (const c of WIN_COLLS) {
        if (c === 'orders' || !Array.isArray(d[c]) || !isRows(c, d[c])) continue;
        const all = q.coll === '*' || q.coll === c;
        const list = d[c].filter(r => (r.orderId && oset.has(String(r.orderId))) || (all && !ids.size && (!q.memberId || r.memberId === q.memberId) && (q.memberId && !q.from && !q.to ? true : inDate(c, r))));
        if (list.length) out[c] = list.slice(0, 20000).map(r => viewRow(who, c, r)).filter(Boolean);
      }
      return { rows: out, total, page, size };
    });
  }
  /* b4: since 다음부터 지금까지 바뀐 건(그 사람에게 보일 꼴). 기록이 모자라면(서버 재시작·다른 프로세스) full:true → 화면은 전체를 다시 받음 */
  function changesSince(who, since) {
    return read((PW, cur) => {
      since = Number(since);
      if (!(since >= 0) || since > cur) return { full: true, rev: cur };
      if (since === cur) return { rev: cur, changes: [] };
      const list = changeLog.filter(x => x.rev > since);
      if (!list.length || list[0].rev !== since + 1 || list[list.length - 1].rev !== cur) return { full: true, rev: cur };
      const last = new Map();   // 같은 건이 여러 번 바뀌었으면 마지막 것만
      for (const x of list) for (const c of x.ch) last.set(c.t === 'row' ? 'r:' + c.coll + ':' + c.id : c.t === 'kv' ? 'k:' + c.k : 'o:' + c.coll + ':' + x.rev, c);
      return { rev: cur, changes: viewChanges(who, [...last.values()]) };
    });
  }
  /* 엔진이 돌려준 차이를 그 사람에게 보일 것만 */
  function viewChanges(who, changes) {
    const out = [];
    for (const ch of changes) {
      if (ch.t === 'row') {
        const row = ch.json ? JSON.parse(ch.json) : null;
        const open = who.kind === 'admin' || PUBLIC_ROWS.includes(ch.coll) || ch.coll === 'posts' || ch.coll === 'nodata';   // 12/16 보안: 손님·고객에게 남의 건 번호(새 주문번호 등)를 흘리지 않음
        if (!row) { if (open || who.kind === 'member') out.push({ coll: ch.coll, id: ch.id, row: null }); continue; }   // 고객에게는 번호만(내용 없음) — 내 건이 지워졌을 때 화면에서 빼야 해서   // 지워진 건: 안 보이던 건이면 화면에 없으니 지워도 그만
        const v = viewRow(who, ch.coll, row);
        if (v || open || who.kind === 'member') out.push({ coll: ch.coll, id: ch.id, row: v });   // v 가 null 이면 이제 안 보이는 건 → 화면에서 뺌
      } else if (ch.t === 'kv') {
        const v = ch.json === null ? undefined : viewKv(who, ch.k, JSON.parse(ch.json));
        if (v !== undefined || ch.json === null) out.push({ k: ch.k, v: v === undefined ? null : v, del: ch.json === null });
      } else if (ch.t === 'order') {
        // b4: 앞·뒤에 붙인 것뿐이면 순서 목록 전체를 보내지 않음(화면은 새 건을 앞에 넣고, tail 은 뒤로)
        if (ch.simple) { const tl = (ch.tail || []).filter(id => { const r = (PW.db[ch.coll] || []).find(x => String(x.id) === id); return r && (who.kind === 'admin' || viewRow(who, ch.coll, r)); }); if (tl.length) out.push({ order: ch.coll, tail: tl }); continue; }
        const arr = (PW.db[ch.coll] || []);
        out.push({ order: ch.coll, ids: who.kind === 'admin' ? arr.map(r => String(r.id)) : arr.filter(r => viewRow(who, ch.coll, r)).map(r => String(r.id)) });
      }
    }
    return out;
  }

  /* 고객 인자 검사에 쓰는 도구: 지금 PW.db 기준 */
  function custCtx(who) {
    const d = rawDb(), own = new Map();   // 읽기만 — 감싸지 않은 자료로(건 추적 비용 없이)
    for (const k of Object.keys(d)) {
      if (!Array.isArray(d[k])) continue;
      if (k === 'members') { d[k].forEach(m => own.set(String(m.id), m.id)); continue; }
      d[k].forEach(r => { if (r && r.id != null && (r.memberId || r.authorId)) own.set(String(r.id), r.memberId || r.authorId); });
    }
    const member = PW.member(who.id);
    if (!member) throw new P.Deny('로그인이 필요합니다');
    return {
      me: who.id, member, db: d, now: () => PW.now(), findTrk: v => PW.findByTracking(v),
      owner: v => own.get(v),
      ownOrder(id) { const o = id && PW.order(id); if (!o) throw new P.Deny('주문 없음: ' + (id || '')); if (o.memberId !== who.id) throw new P.Deny('다른 회원의 주문은 다룰 수 없습니다'); return o; },
      ownRow(coll, id) { const r = (d[coll] || []).filter(x => x.id === id)[0]; if (!r) throw new P.Deny('자료 없음'); if (r.memberId !== who.id) throw new P.Deny('다른 회원의 자료는 다룰 수 없습니다'); return r; }
    };
  }

  /* 함수 실행(권한 검사 포함). 함수 객체에 남은 까닭 글(PW.updateOrder.why 같은 것)도 함께 돌려줌
     opt.seen: {'orders:PW260001': 지문} — 화면이 그 건을 마지막으로 받았을 때의 지문. 고치는 함수(P.CONFLICT_FNS)인데 그 사이 다른 화면이 먼저 바꿨으면
               덮어쓰지 않고 거부(code CONFLICT → 409). 두 관리자가 같은 주문을 동시에 고칠 때
     opt.mode: 'noSms' | 'noNotify' — 화면의 「SMS 발송안함」(PW.noSms(() => PW.addCharge(…)))을 서버에서도 같은 틀로 */
  function call(who, fn, args, opt) {
    opt = opt || {};
    return mutate(who, PW => {
      if (!Object.prototype.hasOwnProperty.call(PW, fn) || typeof PW[fn] !== 'function') throw new P.Deny('없는 기능입니다 (' + fn + ')');   // 9차(s2): valueOf·constructor 막음
      args = Array.isArray(args) ? clone(args) : [];
      if (who.kind === 'member') P.checkCustomer(fn, args, custCtx(who));
      else if (who.kind === 'guest') { if (!Object.prototype.hasOwnProperty.call(P.GUEST, fn)) throw new P.Deny('로그인이 필요합니다'); }
      else if (who.kind !== 'admin') throw new P.Deny('로그인이 필요합니다');
      if (P.CONFLICT_FNS[fn] && opt.seen && typeof opt.seen === 'object') checkSeen(who, opt.seen);
      if (who.kind === 'admin' && polOf(who)) args = Pii.unmaskDeep(args, maskPairs(who, args));   // 화면이 가린 값을 그대로 돌려보낸 칸 → 원래 값
      const before = whyProps();
      const run = () => PW[fn].apply(PW, args);
      const res = opt.mode === 'noSms' && PW.noSms ? PW.noSms(run) : opt.mode === 'noNotify' && PW.noNotify ? PW.noNotify(run) : run();
      const after = whyProps(), props = {};
      Object.keys(after).forEach(k => { if (JSON.stringify(after[k]) !== JSON.stringify(before[k]) || k === fn) props[k] = after[k]; });
      return { value: res, props };
    });
  }
  function checkSeen(who, seen) {
    Object.keys(seen).slice(0, 20).forEach(key => {
      const i = key.indexOf(':'), coll = key.slice(0, i), id = key.slice(i + 1);
      if (!['orders', 'members', 'nodata', 'depositReqs', 'refundReqs', 'posts'].includes(coll)) return;
      const row = (PW.db[coll] || []).filter(x => x && String(x.id) === id)[0];
      if (!row) return;
      if (fnv(JSON.stringify(viewRow(who, coll, row))) !== String(seen[key])) {
        const e = new P.Deny('다른 화면에서 이 ' + (coll === 'orders' ? '주문(' + id + ')' : coll === 'members' ? '회원' : '자료') + '이 먼저 바뀌었습니다. 덮어쓰지 않았습니다 — 바뀐 내용을 확인한 뒤 다시 해 주십시오');
        e.code = 'CONFLICT'; throw e;
      }
    });
  }
  /* 인자에 나오는 회원·주문(과 그 주문의 회원)·환불 신청의 "가린 값 → 원래 값" 짝 */
  function maskPairs(who, args) {
    const map = new Map(), seen = new Set(), pol = polOf(who);
    const add = (coll, id) => {
      const key = coll + ':' + id; if (seen.has(key)) return; seen.add(key);
      const row = (PW.db[coll] || []).filter(x => x && String(x.id) === String(id))[0]; if (!row) return;
      Pii.pairs(row, Pii.maskRow(coll, clone(row), pol), map);
      if (coll === 'orders' && row.memberId) add('members', row.memberId);
      if (coll === 'refundReqs' && row.memberId) add('members', row.memberId);
    };
    const R = rawDb(), ids = { members: new Set((R.members || []).map(m => String(m.id))), orders: new Set((R.orders || []).map(o => String(o.id))), refundReqs: new Set((R.refundReqs || []).map(o => String(o.id))) };
    (function scan(v, d) {
      if (v == null || d > 5) return;
      if (typeof v === 'string') { Object.keys(ids).forEach(c => { if (ids[c].has(v)) add(c, v); }); return; }
      if (typeof v === 'object') (Array.isArray(v) ? v : Object.values(v)).forEach(x => scan(x, d + 1));
    })(args, 0);
    return map;
  }
  function whyProps() {
    const o = {};
    Object.keys(PW).forEach(k => { const f = PW[k]; if (typeof f !== 'function') return; const p = {}; let any = false; ['why', 'field', 'code'].forEach(x => { if (f[x] !== undefined && typeof f[x] !== 'function') { p[x] = f[x]; any = true; } }); if (any) o[k] = p; });
    return o;
  }

  /* 화면이 직접 고친 건 받기(PW.save). items: [{coll,id,row|null,prev}] · kv: [{k,v,prev}] — prev 는 화면이 받았던 자료의 지문(fnv)
     화면이 받은 꼴(가린 값·뺀 칸 포함)과 견줘 "화면이 바꾼 칸만" 서버 자료에 얹음(Pii.threeWay) — 가린 값·화면에 안 준 칸이 덮어쓰이지 않음 */
  function save(who, items, kvs) {
    return mutate(who, PW => {
      const d = PW.db, c = who.kind === 'member' ? custCtx(who) : null;
      for (const it of items || []) {
        const coll = String(it.coll || ''), id = String(it.id || '');
        if (!coll || !id || !/^[A-Za-z_][A-Za-z0-9_]{0,60}$/.test(coll) || /^__/.test(coll) || coll in Object.prototype) throw new P.Deny('자료 이름이 맞지 않습니다');   // 12/7 보안: constructor·toString 같은 물려받은 이름은 자료가 아님(500 막음)
        /* 12/16 보안: 검사 전에 자료 이름을 만들지 않음(없는 이름으로 엔진을 다시 읽게 하거나, settings 같은 묶음을 배열로 덮어쓰던 것) */
        const has = Object.prototype.hasOwnProperty.call(d, coll);
        if ((has && !Array.isArray(d[coll])) || (!has && who.kind !== 'admin')) throw new P.Deny('자료 이름이 맞지 않습니다');
        const arr = has ? d[coll] : [];
        const idx = arr.findIndex(x => x && String(x.id) === id), cur = idx >= 0 ? arr[idx] : null;
        const view = cur ? viewRow(who, coll, cur) : null, seen = cur ? JSON.stringify(view) : 'null';
        if (cur && it.prev === undefined) { const e = new P.Deny('받았던 자료 확인값이 없습니다. 새로 고친 뒤 다시 해 주십시오'); e.code = 'CONFLICT'; throw e; }   // 9차(s8): prev 없이 있는 자료를 덮어쓰지 않음
        if (it.prev !== undefined && fnv(seen) !== it.prev) { const e = new P.Deny('다른 화면에서 먼저 바뀐 자료입니다. 새로 고친 뒤 다시 해 주십시오'); e.code = 'CONFLICT'; throw e; }
        let next = it.row ? Object.assign({}, it.row) : null;
        if (next) { strip(next); delete next.piiMasked; next.id = cur ? cur.id : next.id; }
        if (cur && next && !P.changedKeys(view, next).length) continue;   // 칸 순서만 다른 것은 건너뜀
        if (cur && next) { if (!view) throw new P.Deny('볼 수 없는 자료입니다'); next = Pii.threeWay(clone(cur), view, next); next.id = cur.id; strip(next); }
        else if (next && who.kind === 'admin' && polOf(who)) next = Pii.unmaskDeep(next, maskPairs(who, [next.memberId, next.orderId]));
        if (cur && next && !P.changedKeys(cur, next).length) continue;
        P.checkSaveRow(who, coll, cur, next, c);
        if (!has && next) d[coll] = arr;
        if (!next) { if (idx >= 0) arr.splice(idx, 1); }
        else if (idx >= 0) { Object.keys(cur).forEach(k => { delete cur[k]; }); Object.assign(cur, next); }
        else arr.unshift(next);
      }
      for (const x of kvs || []) {
        const k = String(x.k || '');
        if (!/^[A-Za-z_][A-Za-z0-9_]{0,60}$/.test(k) || /^__/.test(k) || k in Object.prototype) throw new P.Deny('설정 이름이 맞지 않습니다');   // 12/7 보안
        if (x.prev !== undefined && fnv(JSON.stringify(viewKv(who, k, d[k]) === undefined ? null : viewKv(who, k, d[k]))) !== x.prev) { const e = new P.Deny('다른 화면에서 먼저 바뀐 설정입니다. 새로 고친 뒤 다시 해 주십시오'); e.code = 'CONFLICT'; throw e; }
        P.checkSaveKv(who, k, d[k], x.del ? undefined : x.v);
        if (Array.isArray(d[k]) && isRows(k, d[k])) throw new P.Deny('자료 이름이 맞지 않습니다');
        if (x.del) delete d[k]; else d[k] = x.v;
      }
      PW.db.rev = (PW.db.rev || 0) + 1;
      return { value: { ok: true }, props: {} };
    });
  }

  /* 서버가 스스로 하는 일(가입 뒤 쿠폰 정의 셈·가입 알림 등) */
  function system(work) { return mutate(SYSTEM, PW => ({ value: work(PW), props: {} })); }

  /* 공개 배송 조회(로그인 없이도): 중국 송장·국내 운송장으로 단계만. 이름·상품·금액·주소·기록은 주지 않음.
     주문번호로는 본인(로그인한 회원) 주문만. → {kind:'order', order, item, byKr} | {kind:'nodata', nodata} | null */
  function lookup(who, q) {
    return read(PW => {
      const norm = v => String(v || '').replace(/[\s-]/g, '').toUpperCase(), n = norm(q);
      if (n.length < 5) return null;
      const stub = (o, hitItem) => ({
        id: who.kind === 'member' && o.memberId === who.id ? o.id : '', memberId: who.kind === 'member' && o.memberId === who.id ? o.memberId : '',
        type: o.type, status: o.status, updated: String(o.updated || '').slice(0, 10), krTracking: o.krTracking || '', krCarrier: o.krCarrier || '',
        items: (o.items || []).map(it => ({ state: it.state, arrivedAt: String(it.arrivedAt || '').slice(0, 16), tracking: it === hitItem ? it.tracking : trkMask(it.tracking) })), log: [], charges: [], receiver: {}
      });
      for (const o of PW.db.orders || []) {
        if (o.status === 'TEMP') continue;
        const it = (o.items || []).filter(x => norm(x.tracking) === n)[0];
        if (it) { const s1 = stub(o, it); return { kind: 'order', order: s1, itemIndex: o.items.indexOf(it) }; }
      }
      for (const o of PW.db.orders || []) {
        const l = [o.krTracking].concat(o.subTrackings || [], o.cargoTrackings || []).map(t => norm(t && t.no ? t.no : t || ''));
        if (l.indexOf(n) >= 0) return { kind: 'order', order: stub(o, null), itemIndex: -1, byKr: true };
      }
      const byId = (PW.db.orders || []).filter(o => norm(o.id) === n)[0];
      if (byId) return { kind: 'order', order: who.kind === 'member' && byId.memberId === who.id ? null : { id: '', memberId: '', status: '', items: [] }, itemIndex: -1, own: who.kind === 'member' && byId.memberId === who.id };
      const nd = (PW.db.nodata || []).filter(x => x.state === 'OPEN' && norm(x.tracking) === n)[0];
      if (nd) return { kind: 'nodata', nodata: { id: who.kind === 'member' ? nd.id : '', state: nd.state, tracking: nd.tracking, carrier: nd.carrier || '', centerId: nd.centerId || '', at: nd.at || '', assigned: !!nd.memberId } };
      return null;
    });
  }

  /* 9차(GPT): 고객이 받을 수 있는 파일 — 그 고객에게 보이는 자료(내 회원·내 주문·내 글·공개 글·공개 자료)에 파일 번호가 들어 있을 때만 */
  /* 12/7 보안: 다른 회원이 올린 파일은 그 회원의 자료(그 회원이 쓴 공개 글 등)나 관리자가 만든 공개 자료에 걸려 있을 때만 —
     내 장바구니·내 글에 남의 파일 번호를 적어 넣어 받아 가지 못하게(owner: files 표의 올린 사람) */
  function fileVisible(memberId, fid, owner) {
    const d = rawDb(), who = { kind: 'member', id: memberId };
    const otherMember = owner && owner.owner_type === 'member' && String(owner.owner_id) !== String(memberId) ? String(owner.owner_id) : '';
    for (const k of Object.keys(d)) {
      if (!Array.isArray(d[k])) continue;
      for (const r of d[k]) {
        if (!r || typeof r !== 'object') continue;
        if (otherMember && !PUBLIC_ROWS.includes(k) && !(r.memberId === otherMember || r.authorId === otherMember || (k === 'members' && r.id === otherMember))) continue;
        const mine = r.memberId === memberId || r.authorId === memberId || (k === 'members' && r.id === memberId);
        if (!mine && k !== 'posts' && !PUBLIC_ROWS.includes(k)) continue;
        const t = JSON.stringify(r); if (t.indexOf(fid) < 0) continue;
        if (mine || viewRow(who, k, r)) return true;
      }
    }
    return false;
  }
  return { call, save, read, touch, fileVisible, currentRev, viewDb, viewChanges, viewRow, system, lookup, rowsQuery, changesSince, winFrom, stats, PW: () => PW, fnv, _internal: { serialize, diff, isRows, snap: () => snap, reloadNow: () => { dirty = true; }, readDb: () => lock(() => tx(pool, conn => readAll(conn))).then(r => r.db) } };
}

module.exports = { makeEngine, fnv, makeVM };
