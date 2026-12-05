/* 포스트윙 서버 연결 어댑터 (PW.api) — 1단계: 가입·로그인·내 정보·비밀번호, 관리자 로그인·회원 승인
   켜는 법: 이 파일보다 먼저 PW.API_BASE = 'https://api.postwing.co.kr' 을 두거나 <meta name="pw-api" content="https://api.postwing.co.kr">
            둘 다 없으면 지금처럼 브라우저 저장소(localStorage, shared/store*.js)로 동작 — 화면은 어느 쪽이든 같은 함수를 부른다
   반환 꼴: 지금 함수와 같게 맞춤. 다만 서버는 기다려야 하므로 모두 Promise 로 돌려준다(화면은 await 또는 .then)
     PW.api.register(f)        → 회원 객체(PW.register 와 같은 칸) | null  (null 이면 PW.api.register.why · .field)
     PW.api.login(id, pw)      → 회원 객체 | null  (null 이면 PW.api.login.why — PW.login.why 와 같은 문구, .code 'NOT_APPROVED'|'LEFT'|'LOCKED')
     PW.api.registerWhy(f)     → '' | 까닭 글  (PW.registerWhy 와 같음)
     PW.api.checkId(loginId)   → {ok, available, why}
     PW.api.me()               → 회원 객체 | null   · PW.api.meCached() 는 마지막으로 받은 값(동기, 머리 줄용)
     PW.api.mePrivate()        → 가리지 않은 본인 값(양식 채우기용) | null
     PW.api.logout()           → {ok}
     PW.api.changePassword(oldPw, newPw) → {ok, why}  (PW.changePassword 와 같은 문구)
     PW.api.admin.login(id, pw) → {ok, why, admin, perms}  (ADM.login 과 같은 꼴 + perms)
     PW.api.admin.logout() · .me() · .members(q) · .member(id, reveal) · .approve(id, on) · .setJoinApprove(on) · .joinApprove()
   서버 모드의 회원 객체는 휴대폰·통관부호·주소가 가린 값(masked:true)이다 — 그 값을 그대로 다시 저장하지 말 것 */
(function (root) {
  'use strict';
  var PW = root.PW = root.PW || {};
  var api = PW.api = PW.api || {};
  var ME_KEY = 'pw_api_me';   // 서버 모드: 마지막으로 받은 내 정보(가린 값만) — 머리 줄을 빨리 그리기 위한 것. 로그인 판단은 언제나 서버

  function base() {
    var b = PW.API_BASE;
    if (!b && root.document && document.querySelector) { var m = document.querySelector('meta[name="pw-api"]'); b = m && m.getAttribute('content'); }
    return b ? String(b).replace(/\/+$/, '') : '';
  }
  api.enabled = function () { return !!base(); };
  api.mode = function () { return base() ? 'server' : 'local'; };
  api._base = base;

  /* 서버 부르기: 쿠키(httpOnly)를 함께 보냄. 네트워크가 끊기면 {ok:false, why, offline:true} */
  function call(method, path, body) {
    var opt = { method: method, credentials: 'include', headers: { Accept: 'application/json' } };
    if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null, timer = null;
    if (ctl) { opt.signal = ctl.signal; timer = setTimeout(function () { ctl.abort(); }, 15000); }
    return root.fetch(base() + path, opt).then(function (r) {
      return r.json().catch(function () { return { ok: false, why: '서버 답을 읽지 못했습니다 (' + r.status + ')' }; }).then(function (j) { j = j || {}; j.status = r.status; return j; });
    }, function () {
      return { ok: false, offline: true, why: '서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주십시오' };
    }).then(function (j) { if (timer) clearTimeout(timer); return j; });
  }
  api._call = call;

  function keep(m) { try { if (m) sessionStorage.setItem(ME_KEY, JSON.stringify(m)); else sessionStorage.removeItem(ME_KEY); } catch (e) { /* 저장 못 해도 동작 */ } return m || null; }
  api.meCached = function () {
    if (!api.enabled()) return PW.me ? PW.me() : null;
    try { return JSON.parse(sessionStorage.getItem(ME_KEY) || 'null'); } catch (e) { return null; }
  };
  var done = function (v) { return Promise.resolve(v); };

  /* ---------------- 고객 ---------------- */
  api.checkId = function (loginId) {
    var id = String(loginId || '').trim().toLowerCase();
    if (!api.enabled()) {
      if (!/^[a-z0-9]{4,20}$/.test(id)) return done({ ok: false, available: false, why: '아이디는 영문 소문자와 숫자만, 4자 이상 20자 이하로 적어 주십시오' });
      var taken = (PW.db.members || []).some(function (m) { return String(m.loginId).toLowerCase() === id; });
      return done(taken ? { ok: false, available: false, why: '이미 사용 중인 아이디입니다' } : { ok: true, available: true });
    }
    return call('GET', '/api/members/check-id?loginId=' + encodeURIComponent(id));
  };
  api.registerWhy = function (f) {
    if (!api.enabled()) return done(PW.registerWhy ? PW.registerWhy(f) : '');
    f = f || {};
    return call('POST', '/api/members/check', { loginId: f.loginId, phone: f.phone, email: f.email }).then(function (j) { return j.ok ? '' : j.why || '확인하지 못했습니다'; });
  };
  /* f: 가입 화면이 PW.register 에 넘기는 칸 그대로 (+ 서버 모드는 agreeTerms·agreePrivacy 가 true 여야 함 — 화면이 이미 검사했으면 true 로) */
  api.register = function (f) {
    api.register.why = ''; api.register.field = '';
    if (!api.enabled()) {
      var w = PW.registerWhy ? PW.registerWhy(f) : '';
      if (w) { api.register.why = w; return done(null); }
      return done(PW.register(f));
    }
    var b = {}; Object.keys(f || {}).forEach(function (k) { b[k] = f[k]; });
    if (b.agreeTerms === undefined) b.agreeTerms = true;      // 지금 가입 화면은 #t1·#t2 를 검사한 뒤에만 부름
    if (b.agreePrivacy === undefined) b.agreePrivacy = true;
    return call('POST', '/api/members/register', b).then(function (j) {
      if (!j.ok) { api.register.why = j.why; api.register.field = j.field || ''; return null; }
      if (j.loggedIn) keep(j.member);
      return j.member;
    });
  };
  /* PW.login(아이디, 비밀번호) 과 같은 꼴: 회원 | null + why */
  api.login = function (loginId, pw) {
    api.login.why = ''; api.login.code = '';
    if (!api.enabled()) {
      var found = (PW.db.members || []).filter(function (x) { return x.loginId === loginId || x.id === loginId; })[0];
      if (found && found.approved === false) { api.login.why = '승인되지 않은 계정입니다'; api.login.code = 'NOT_APPROVED'; return done(null); }
      var m = PW.login(loginId, pw); api.login.why = PW.login.why || (m ? '' : '아이디 또는 비번이 틀립니다');
      if (!m && /탈퇴/.test(api.login.why)) api.login.code = 'LEFT';
      return done(m);
    }
    return call('POST', '/api/auth/login', { loginId: loginId, pw: pw }).then(function (j) {
      if (!j.ok) { api.login.why = j.why; api.login.code = j.code || (j.status === 429 ? 'LOCKED' : ''); keep(null); return null; }
      return keep(j.member);
    });
  };
  api.logout = function () {
    if (!api.enabled()) { if (PW.logout) PW.logout(); return done({ ok: true }); }
    keep(null); return call('POST', '/api/auth/logout', {});
  };
  api.me = function () {
    if (!api.enabled()) return done(PW.me ? PW.me() : null);
    return call('GET', '/api/me').then(function (j) { return keep(j.ok ? j.member : null); });
  };
  api.mePrivate = function () {
    if (!api.enabled()) return done(PW.me ? PW.me() : null);
    return call('GET', '/api/me/private').then(function (j) { return j.ok ? j.member : null; });   // 가리지 않은 값은 저장해 두지 않음
  };
  api.changePassword = function (oldPw, newPw) {
    if (!api.enabled()) { var me = PW.me && PW.me(); return done(me ? PW.changePassword(me.id, oldPw, newPw) : { ok: false, why: '로그인이 필요합니다' }); }
    return call('POST', '/api/me/password', { oldPw: oldPw, newPw: newPw });
  };

  /* ---------------- 관리자 ---------------- */
  var adm = api.admin = api.admin || {};
  function admLocal() { return root.ADM || null; }
  adm.login = function (loginId, pw) {
    if (!api.enabled()) { var A = admLocal(); return done(A && A.login ? A.login(loginId, pw) : { ok: false, why: '관리자 화면에서만 쓸 수 있습니다' }); }
    return call('POST', '/api/admin/login', { loginId: loginId, pw: pw });
  };
  adm.logout = function () {
    if (!api.enabled()) { var A = admLocal(); if (A && A.logout) A.logout(); return done({ ok: true }); }
    return call('POST', '/api/admin/logout', {});
  };
  adm.me = function () {
    if (!api.enabled()) { var A = admLocal(), a = A && A.admin ? A.admin() : null; return done(a ? { ok: true, admin: a, perms: a.role === '대표' ? ['*'] : (((PW.db.settings || {}).rolePerms || {})[a.role] || []) } : { ok: false, why: '관리자 로그인이 필요합니다' }); }
    return call('GET', '/api/admin/me');
  };
  /* q: {q 검색어, approved 'Y'|'N', left 'Y'|'ALL', page, size} → {ok, total, members} */
  adm.members = function (q) {
    q = q || {};
    if (!api.enabled()) {
      var s = String(q.q || '').trim().toLowerCase(), list = (PW.db.members || []).filter(function (m) {
        if (q.approved === 'N' && m.approved !== false) return false;
        if (q.approved === 'Y' && m.approved === false) return false;
        if (q.left === 'Y' ? !m.left : q.left !== 'ALL' && m.left) return false;
        return !s || [m.loginId, m.name, m.box, m.email, m.phone].some(function (v) { return String(v || '').toLowerCase().indexOf(s) >= 0; });
      });
      return done({ ok: true, total: list.length, members: list });
    }
    var qs = Object.keys(q).filter(function (k) { return q[k] !== undefined && q[k] !== ''; }).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(q[k]); }).join('&');
    return call('GET', '/api/admin/members' + (qs ? '?' + qs : ''));
  };
  adm.member = function (id, reveal) {
    if (!api.enabled()) { var m = PW.member(id); return done(m ? { ok: true, member: m } : { ok: false, why: '회원 없음' }); }
    return call('GET', '/api/admin/members/' + encodeURIComponent(id) + (reveal ? '?reveal=1' : ''));
  };
  /* 승인·미승인 — 지금 화면: PW.updateMember(id, {approved}) */
  adm.approve = function (id, on) {
    if (!api.enabled()) { var r = PW.updateMember(id, { approved: on !== false }); return done(r.ok ? { ok: true, approved: on !== false } : r); }
    return call('POST', '/api/admin/members/' + encodeURIComponent(id) + '/approve', { approved: on !== false });
  };
  adm.setJoinApprove = function (on) {
    if (!api.enabled()) return done(PW.setJoinApprove(!!on));
    return call('PUT', '/api/admin/settings/join-approve', { on: !!on });
  };
  adm.joinApprove = function () {
    if (!api.enabled()) return done({ ok: true, on: !!((PW.db.settings || {}).joinApprove) });
    return call('GET', '/api/admin/settings/join-approve');
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* ================= 2단계: 서버 모드에서 화면의 PW.* 업무 함수를 서버가 실행 =================
   켜지는 때: 서버 주소(PW.API_BASE 또는 <meta name="pw-api">)가 있는 브라우저 화면. 없으면 이 부분은 아무것도 하지 않는다(지금 사이트·시험 그대로)
   하는 일
   (가) 화면을 열 때 서버에서 보일 자료(고객: 자기 회원·주문·돈 기록 + 공개 자료 / 관리자: 전부)를 받아 PW.db 를 채움
   (나) 화면이 부른 업무 함수(서버 권한 표에 있는 것: createOrder·pay·addCharge·adjustDeposit·scanInbound·shipOut …)는 이 브라우저에서 돌리지 않고 서버로 보내 실행 →
        서버가 돌려준 결과·바뀐 건을 PW.db 에 제자리로 넣고 다시 그림(PW.on). 함수가 돌려주는 값·PW.함수.why 는 지금과 같음
   (다) 그 밖의 화면이 PW.db 를 직접 고치고 PW.save() 한 것은 바뀐 건만 서버로 보냄(서버가 허용한 칸만 받음 — 돈 칸은 거부)
   (라) 3초마다 자료 번호(rev)를 보고 다른 사람(고객 ↔ 관리자)이 바꿨으면 새로 받아 다시 그림
   화면 코드가 동기(값을 바로 돌려받는) 꼴이라 서버 부르기는 동기 XHR 로 한다 — 화면을 비동기로 바꾸는 것은 다음 단계(README) */
(function (root) {
  'use strict';
  var PW = root.PW, api = PW && PW.api;
  if (!api || !api.enabled() || !root.XMLHttpRequest || !root.document || !PW.db || api.srv) return;
  var SESSION = 'pw_v2_me', loc = root.location || {}, SCOPE = /\/admin\//.test(loc.pathname || '') ? 'admin' : 'member';
  var S = api.srv = { rev: -1, who: { kind: 'guest', calls: [] }, calls: {}, base: {}, kvBase: {}, depth: 0, dirty: false };
  var OFF = '서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주십시오';

  function sx(method, path, body) {
    var x = new XMLHttpRequest();
    try {
      x.open(method, api._base() + path, false); x.withCredentials = true;
      if (body !== undefined) x.setRequestHeader('Content-Type', 'application/json');
      x.send(body === undefined ? null : JSON.stringify(body));
    } catch (e) { return { ok: false, offline: true, why: OFF }; }
    var j; try { j = JSON.parse(x.responseText || 'null') || {}; } catch (e) { j = { ok: false, why: '서버 답을 읽지 못했습니다 (' + x.status + ')' }; }
    if (!x.status) j = { ok: false, offline: true, why: OFF };
    j.status = x.status; return j;
  }
  api.srv.sx = sx;
  function fnv(s) { var h = 0x811c9dc5; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }
  function isRows(k, v) {
    if (k === 'members') return true;
    if (!Array.isArray(v)) return false;
    var seen = {};
    for (var i = 0; i < v.length; i++) { var x = v[i]; if (!x || typeof x !== 'object' || x.id == null || x.id === '' || seen['_' + x.id]) return false; seen['_' + x.id] = 1; }
    return true;
  }
  function plain(v) { return v && typeof v === 'object' && !Array.isArray(v); }
  /* 같은 객체를 그대로 두고 속만 바꿈(열려 있는 팝업이 쥔 주문 객체가 낡지 않게). 칸 순서도 서버와 같게 */
  function refill(obj, row) { Object.keys(obj).forEach(function (k) { delete obj[k]; }); Object.keys(row).forEach(function (k) { obj[k] = row[k]; }); return obj; }
  function setKv(k, v) { if (plain(PW.db[k]) && plain(v)) refill(PW.db[k], v); else PW.db[k] = v; }
  function idxOf(arr, id) { for (var i = 0; i < arr.length; i++) if (arr[i] && String(arr[i].id) === String(id)) return i; return -1; }
  function snapBase() {
    S.base = {}; S.kvBase = {};
    Object.keys(PW.db).forEach(function (k) {
      var v = PW.db[k];
      if (isRows(k, v)) { var b = S.base[k] = {}; v.forEach(function (r) { b[String(r.id)] = JSON.stringify(r); }); }
      else S.kvBase[k] = JSON.stringify(v);
    });
  }
  function setMe() { try { if (S.who.kind === 'member') sessionStorage.setItem(SESSION, S.who.id); else sessionStorage.removeItem(SESSION); } catch (e) { /* 저장소 없음 */ } }
  function takeWho(w) { S.who = w || { kind: 'guest', calls: [] }; S.calls = {}; (S.who.calls || []).forEach(function (n) { S.calls[n] = 1; }); setMe(); }
  /* 서버 자료 전체를 넣음: 처음이면 통째로, 아니면 건마다 제자리에서 */
  function applyState(j, first) {
    takeWho(j.who); S.rev = j.rev;
    var db = j.db || {};
    if (first) PW.db = db;
    else {
      Object.keys(PW.db).forEach(function (k) { if (!(k in db)) delete PW.db[k]; });
      Object.keys(db).forEach(function (k) {
        var v = db[k], cur = PW.db[k];
        if (isRows(k, v) && Array.isArray(cur)) {
          var by = {}; cur.forEach(function (r) { if (r && r.id != null) by['_' + r.id] = r; });
          var next = v.map(function (r) { var o = by['_' + r.id]; return o ? refill(o, r) : r; });
          cur.length = 0; next.forEach(function (r) { cur.push(r); });
        } else setKv(k, v);
      });
    }
    PW.gen += 1; snapBase();
  }
  function pull(boot) {
    var j = sx('GET', '/api/pw/state?scope=' + SCOPE + (boot ? '&boot=1' : ''));
    if (!j.ok) { if (boot) { PW.db = { v: 2, rev: 0, settings: PW.db.settings, members: [], orders: [] }; takeWho(null); } say(j.why || OFF); return false; }
    applyState(j, !!boot); return true;
  }
  api.srv.pull = function () { var r = pull(false); PW.changeSource = 'remote'; PW._emit(); return r; };
  /* 서버가 돌려준 바뀐 건 넣기: [{coll,id,row|null}] · [{k,v,del}] · [{order:coll, ids}] */
  function applyChanges(list) {
    var ords = [];
    (list || []).forEach(function (c) {
      if (c.order) { ords.push(c); return; }
      if (c.coll) {
        var arr = Array.isArray(PW.db[c.coll]) ? PW.db[c.coll] : (PW.db[c.coll] = []), i = idxOf(arr, c.id), b = S.base[c.coll] = S.base[c.coll] || {};
        if (!c.row) { if (i >= 0) arr.splice(i, 1); delete b[c.id]; return; }
        if (i >= 0) refill(arr[i], c.row); else arr.unshift(c.row);
        b[c.id] = JSON.stringify(c.row); return;
      }
      if (c.k) { if (c.del) { delete PW.db[c.k]; delete S.kvBase[c.k]; } else { setKv(c.k, c.v); S.kvBase[c.k] = JSON.stringify(c.v); } }
    });
    ords.forEach(function (o) {
      var arr = PW.db[o.order]; if (!Array.isArray(arr)) return;
      var by = {}; arr.forEach(function (r) { by['_' + r.id] = r; });
      var next = []; o.ids.forEach(function (id) { if (by['_' + id]) { next.push(by['_' + id]); delete by['_' + id]; } });
      arr.forEach(function (r) { if (by['_' + r.id]) next.push(r); });
      arr.length = 0; next.forEach(function (r) { arr.push(r); });
    });
  }
  function after(j) {
    var n = (j.changes || []).length, behind = n && j.rev !== S.rev + 1;
    applyChanges(j.changes);
    if (behind) pull(false); else if (n) S.rev = j.rev;
    PW.changeSource = 'local'; PW._emit();
  }
  function say(why) {
    if (!why) return;
    try { if (root.ADM && root.ADM.toast) return root.ADM.toast(why, true); if (root.UI && root.UI.toast) return root.UI.toast(why); } catch (e) { /* 화면 도구 없음 */ }
    if (root.console) console.warn('[서버] ' + why);
  }
  /* 함수 결과 중 자료 건(주문·회원 …)은 이 화면의 PW.db 안 객체로 바꿔 돌려줌(화면이 그 객체를 고치고 저장하는 길 유지) */
  function findById(id) {
    var ks = ['orders', 'members'].concat(Object.keys(PW.db)), hit = null;
    ks.some(function (k) { var a = PW.db[k]; if (!Array.isArray(a)) return false; var i = idxOf(a, id); if (i >= 0 && a[i] && typeof a[i] === 'object') { hit = a[i]; return true; } return false; });
    return hit;
  }
  function resolve(v) {
    if (!plain(v)) return v;
    if (v.id != null) { var h = findById(v.id); if (h) return h; }
    Object.keys(v).forEach(function (k) { var x = v[k]; if (plain(x) && x.id != null) { var y = findById(x.id); if (y) v[k] = y; } });
    return v;
  }
  function rpc(name, args) {
    var a = Array.prototype.slice.call(args), f = PW[name], body;
    try { body = JSON.parse(JSON.stringify(a, function (k, v) { return typeof v === 'function' || (root.Node && v instanceof root.Node) ? undefined : v; })); } catch (e) { body = []; }
    if (S.dirty) flush();
    ['why', 'field', 'code'].forEach(function (k) { try { delete f[k]; } catch (e) { /* 지울 수 없음 */ } });
    var j = sx('POST', '/api/pw/call', { scope: SCOPE, fn: name, args: body });
    if (!j.ok) { f.why = j.why; say(j.why); if (j.status === 401) pull(false); return false; }
    Object.keys(j.props || {}).forEach(function (k) { var g = PW[k]; if (typeof g === 'function') Object.keys(j.props[k]).forEach(function (x) { g[x] = j.props[k][x]; }); });
    after(j);
    return resolve(j.result);
  }
  /* 화면이 직접 고친 건 보내기 */
  function flush() {
    S.dirty = false;
    var items = [], kv = [];
    Object.keys(PW.db).forEach(function (k) {
      var v = PW.db[k];
      if (isRows(k, v)) {
        var b = S.base[k] || {}, seen = {};
        v.forEach(function (r) { var id = String(r.id), s = JSON.stringify(r); seen[id] = 1; if (b[id] !== s) items.push({ coll: k, id: id, row: r, prev: b[id] === undefined ? undefined : fnv(b[id]) }); });
        Object.keys(b).forEach(function (id) { if (!seen[id]) items.push({ coll: k, id: id, row: null, prev: fnv(b[id]) }); });
      } else if (k !== 'rev') { var s = JSON.stringify(v); if (s !== S.kvBase[k]) kv.push({ k: k, v: v, prev: S.kvBase[k] === undefined ? undefined : fnv(S.kvBase[k]) }); }
    });
    if (!items.length && !kv.length) { PW.changeSource = 'local'; PW._emit(); return; }
    var j = sx('POST', '/api/pw/save', { scope: SCOPE, items: items, kv: kv });
    if (!j.ok) { say(j.why || '저장하지 못했습니다'); pull(false); PW.changeSource = 'local'; PW._emit(); return; }
    after(j);
  }
  api.srv.flush = flush;

  /* ---------- 켜기 ---------- */
  PW._fresh = false;   // store.js 가 만든 가짜 처음 자료를 이 브라우저 저장소에 쓰지 않게
  /* 서버 모드에서는 자료를 이 브라우저 저장소('pw_v2')에 두지 않는다 — 확장 파일 몇 곳(번호 매기기 등)이 조용히 쓰는 것까지 막음.
     남아 있던 옛 목업 자료도 지움(다음 화면이 그것을 읽어 칸이 모자란 자료로 시작하지 않게) */
  try {
    var SP = root.Storage && root.Storage.prototype, set0 = SP && SP.setItem;
    if (set0 && !SP.setItem._pw) { SP.setItem = function (k, v) { if (this === root.localStorage && k === 'pw_v2') return; return set0.call(this, k, v); }; SP.setItem._pw = 1; }
    root.localStorage.removeItem('pw_v2');
  } catch (e) { /* 저장소 없음 */ }
  pull(true);
  var SKIP = { save: 1, load: 1, reset: 1, on: 1, ensure: 1, fresh: 1, _emit: 1, me: 1, login: 1, logout: 1, register: 1, registerWhy: 1, changePassword: 1, checkPassword: 1 };
  function wrap(name, orig) {
    var w = function () {
      if (S.depth === 0 && S.calls[name]) return rpc(name, arguments);
      S.depth++;
      try { return orig.apply(this, arguments); } finally { S.depth--; if (S.depth === 0 && S.dirty) flush(); }
    };
    Object.keys(orig).forEach(function (k) { w[k] = orig[k]; });
    w._local = orig; return w;
  }
  Object.keys(PW).forEach(function (k) { if (typeof PW[k] === 'function' && !SKIP[k] && k.charAt(0) !== '_') PW[k] = wrap(k, PW[k]); });
  PW.save = function () { if (S.depth > 0) { S.dirty = true; return; } flush(); };
  PW.load = function () { pull(false); return PW.db; };
  PW.reset = function () { pull(false); PW.changeSource = 'local'; PW._emit(); };

  /* 고객 가입·로그인: 1단계 길(비밀번호는 서버만 앎). 함수 꼴은 지금과 같음(동기) */
  PW.login = function (loginId, pw) {
    PW.login.why = ''; PW.login.code = '';
    var me = PW.me && PW.me();
    if (pw === undefined) { if (me && (me.loginId === loginId || me.id === loginId)) return me; PW.login.why = '비밀번호를 입력해 주십시오'; return null; }
    var j = sx('POST', '/api/auth/login', { loginId: loginId, pw: pw });
    if (!j.ok) { PW.login.why = j.why; PW.login.code = j.code || (j.status === 429 ? 'LOCKED' : ''); return null; }
    pull(false); return PW.me();
  };
  PW.logout = function () { sx('POST', '/api/auth/logout', {}); try { sessionStorage.removeItem(SESSION); sessionStorage.removeItem('pw_api_me'); } catch (e) { /* 없음 */ } pull(false); };
  PW.registerWhy = function (f) {
    f = f || {}; var j = sx('POST', '/api/members/check', { loginId: f.loginId, phone: f.phone, email: f.email });
    return j.ok ? '' : (j.why || '확인하지 못했습니다');
  };
  PW.register = function (f) {
    PW.register.why = ''; PW.register.field = '';
    var b = {}; Object.keys(f || {}).forEach(function (k) { b[k] = f[k]; });
    if (b.agreeTerms === undefined) b.agreeTerms = true; if (b.agreePrivacy === undefined) b.agreePrivacy = true;   // 가입 화면은 약관 두 칸을 검사한 뒤에만 부름
    var j = sx('POST', '/api/members/register', b);
    if (!j.ok) { PW.register.why = j.why; PW.register.field = j.field || ''; say(j.why); return null; }
    pull(false); PW.changeSource = 'local'; PW._emit();
    return PW.member(j.member.id) || j.member;
  };
  PW.checkPassword = function () { return true; };   // 비밀번호는 로그인할 때 서버가 검사
  PW.changePassword = function (memberId, oldPw, newPw) { var j = sx('POST', '/api/me/password', { oldPw: oldPw, newPw: newPw }); return j.ok ? { ok: true } : { ok: false, why: j.why }; };
  ['findId', 'requestPwReset', 'applyPwReset', 'sendAuthCode'].forEach(function (k) { if (PW[k]) PW[k] = function () { return { ok: false, why: '서버 연결 준비 중인 기능입니다. 고객센터로 문의해 주십시오' }; }; });

  /* 관리자 화면: ADM.login·logout·canMenu·start 를 서버 계정·권한으로 (admin/core.js 는 그대로 두고 여기서 덧씌움) */
  if (SCOPE === 'admin') {
    var adm;
    var hook = function (A, k, make) { var cur; Object.defineProperty(A, k, { configurable: true, enumerable: true, get: function () { return cur; }, set: function (f) { cur = make(f); } }); };
    var lsSet = function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* 없음 */ } };
    Object.defineProperty(root, 'ADM', { configurable: true, get: function () { return adm; }, set: function (A) {
      adm = A;
      hook(A, 'login', function () { return function (loginId, pw) {
        var j = sx('POST', '/api/admin/login', { loginId: String(loginId || '').trim(), pw: pw || '' });
        if (!j.ok) return { ok: false, why: j.why };
        A.ME = j.admin.name; lsSet('pw_admin_name', j.admin.name); lsSet('pw_admin_out', null);
        pull(false); return { ok: true, admin: j.admin };
      }; });
      hook(A, 'logout', function (orig) { return function () { sx('POST', '/api/admin/logout', {}); pull(false); return orig.apply(this, arguments); }; });
      hook(A, 'canMenu', function () { return function (menu) { if (menu === '오늘 할 일') return true; var p = S.who.perms || []; return S.who.kind === 'admin' && (p[0] === '*' || p.indexOf(menu) >= 0); }; });
      hook(A, 'start', function (orig) { return function () {
        if (S.who.kind === 'admin') { A.ME = S.who.name; lsSet('pw_admin_name', S.who.name); lsSet('pw_admin_out', null); } else lsSet('pw_admin_out', '1');   // 서버 모드는 로그인 없이 들어가는 길이 없음
        return orig.apply(this, arguments);
      }; });
    } });
    if (/\/admin\/m\//.test(loc.pathname || '') && S.who.kind !== 'admin') { lsSet('pw_admin_out', '1'); loc.replace('../'); }
  }

  /* 다른 사람이 바꾼 것 받기(3초마다 번호만 보고, 바뀌었으면 자료를 받음) */
  if (root.setInterval && root.fetch) root.setInterval(function () {
    if (S.depth > 0 || (root.document && root.document.hidden)) return;
    root.fetch(api._base() + '/api/pw/rev', { credentials: 'include' }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.ok || j.rev === S.rev) return null;
      return root.fetch(api._base() + '/api/pw/state?scope=' + SCOPE, { credentials: 'include' }).then(function (r) { return r.json(); }).then(function (s) {
        if (!s || !s.ok || S.depth > 0 || s.rev === S.rev) return;
        applyState(s, false); PW.changeSource = 'remote'; PW._emit();
      });
    }).catch(function () { /* 잠깐 끊김: 다음 차례에 다시 */ });
  }, 3000);
})(typeof window !== 'undefined' ? window : globalThis);
