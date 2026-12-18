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
    /* 운영 서버 시험 스위치(12/7): 주소 끝에 ?server=1 → 이 브라우저만 운영 서버(api.postwing.co.kr)로, ?server=0 → 다시 예시 자료.
       모든 손님을 서버로 옮기는 것은 <meta name="pw-api"> 를 화면에 넣을 때(대표 확인 뒤) */
    if (!b && root.localStorage && root.location) {
      try {
        var q = String(root.location.search || '');
        if (/[?&]server=1\b/.test(q)) root.localStorage.setItem('pw_server', '1');
        else if (/[?&]server=0\b/.test(q)) root.localStorage.removeItem('pw_server');
        if (root.localStorage.getItem('pw_server') === '1') b = 'https://api.postwing.co.kr';
      } catch (e) { /* 저장소 없음 */ }
    }
    return b ?String(b).replace(/\/+$/, '') : '';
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
  /* 저장이 서버에 닿은 뒤 다음 일(다른 화면으로 옮기기·로그아웃). 서버 모드는 업무 함수가 뒤에서 차례로 가므로
     바로 화면을 옮기면 보내던 요청이 끊기고(신청서 통관 합계·받을 곳이 빠짐), 화면에서 만든 임시 주문번호가 서버 번호와 달라
     「주문을 찾을 수 없습니다」가 됨(12/7 실서버). fn(rid): rid(임시 번호) → 서버 번호. 로컬 모드는 바로 부름 */
  PW.afterSync = function (fn) {
    var s = api.srv, fired = false;
    function go() { if (fired) return; fired = true; fn(s && s.realId ? s.realId : function (x) { return x; }); }
    if (!s || !s.idle) return go();
    s.idle().then(go, go); setTimeout(go, 20000);   // 서버가 늦어도 20초 뒤에는 옮김(그때 남은 요청은 아래 떠나기 확인이 지킴)
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* ================= 2단계: 서버 모드에서 화면의 PW.* 업무 함수를 서버가 실행 =================
   켜지는 때: 서버 주소(PW.API_BASE 또는 <meta name="pw-api">)가 있는 브라우저 화면. 없으면 이 부분은 아무것도 하지 않는다(지금 사이트·시험 그대로)
   하는 일
   (가) 화면을 열 때 서버에서 보일 자료(고객: 자기 회원·주문·돈 기록 + 공개 자료 / 관리자: 일하는 몫 — 끝나지 않은 주문 + 최근 기록)를 받아 PW.db 를 채움
   (나) 화면이 부른 업무 함수(서버 권한 표에 있는 것)는 — b4: 기다리지 않는다
        ① 이 브라우저의 자료로 먼저 돌려 화면에 바로 보이고 그 결과를 화면에 돌려줌(지금 화면 코드는 값을 바로 받는 꼴)
        ② 같은 부르기를 서버로 보냄(비동기, 차례대로 한 줄). 서버 답이 오면 서버 결과로 확정(바뀐 건 제자리 갱신) —
           서버가 거부하면 먼저 바꾼 건을 서버가 준 값으로 되돌리고 까닭을 띄움(ADM.toast·UI.toast)
        ③ 이 브라우저에서 새로 만든 건의 번호가 서버 번호와 다르면 같은 객체에 서버 번호를 넣고, 뒤에 줄 선 부르기의 인자도 서버 번호로 바꿔 보냄
        등급상 못 하는 업무(작업자의 돈 함수 등)는 서버에 묻지 않고 서버가 준 까닭으로 바로 거절
   (다) 화면이 PW.db 를 직접 고치고 PW.save() 한 것은 고친 건만(건 단위 추적 — 전체를 직렬화해 견주지 않음) 서버로 보냄(비동기, 같은 줄)
   (라) 3초마다 "그 뒤 바뀐 건"만 받아(GET /api/pw/changes) 제자리에서 고침. 서버가 기록을 못 주면 전체를 다시 받음
   (마) 관리자: 첫 화면에 안 받은 옛 주문·기록은 검색 조건(주소의 일자·번호·이름 …)을 보고 서버에서 그 몫만 받아 더함(GET /api/pw/rows)
   시험·화면이 서버 답을 기다려야 하면: PW.api.srv.idle() (Promise) · 마지막 서버 답: PW.api.srv.last · 새 건의 서버 번호: PW.api.srv.realId(id)
   아직 동기 요청이 남은 곳: 처음 자료 받기, 고객 로그인·가입·비밀번호, 찾기·본인 확인, 배송 조회, 관리자 로그인·계정 관리(업무 함수가 아니고 화면이 결과를 바로 받는 1회성 길) */
(function (root) {
  'use strict';
  var PW = root.PW, api = PW && PW.api;
  if (!api || !api.enabled() || !root.XMLHttpRequest || !root.document || !PW.db || api.srv) return;
  var SESSION = 'pw_v2_me', loc = root.location || {}, SCOPE = /\/admin\//.test(loc.pathname || '') ? 'admin' : 'member';
  var S = api.srv = { rev: -1, who: { kind: 'guest', calls: [] }, calls: {}, base: {}, kvBase: {}, order: {}, depth: 0, dirty: false, mode: '', q: [], busy: false, last: null,
    idMap: {}, ownGen: 0, baseGen: {}, win: null, extra: {}, sent: 0, answered: 0, localThrow: [] };
  var OFF = '서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주십시오';

  /* 동기 요청(남은 1회성 길만) */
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
  /* 비동기 요청 — 업무 함수·저장·자료 받기 */
  function ax(method, path, body, keep) {
    var opt = { method: method, credentials: 'include', headers: { Accept: 'application/json' } };
    if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    if (keep) opt.keepalive = true;
    return root.fetch(api._base() + path, opt).then(function (r) {
      return r.json().catch(function () { return { ok: false, why: '서버 답을 읽지 못했습니다 (' + r.status + ')' }; }).then(function (j) { j = j || {}; j.status = r.status; return j; });
    }, function () { return { ok: false, offline: true, why: OFF, status: 0 }; });
  }
  api.srv.ax = ax;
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
  function idxOf(arr, id) { for (var i = 0; i < arr.length; i++) if (arr[i] && String(arr[i].id) === String(id)) return i; return -1; }

  /* ---------- 건 단위 변경 추적(server/api/src/track.js 와 같은 규칙 — 두 곳을 함께 고칠 것) ----------
     화면·업무 함수가 PW.db 로 꺼낸 건을 고치면 그 건이 "바뀜"으로, 배열에 넣고 빼면 그 배열이 "들고 남"으로 적힘. 적는 곳(sink)은
     평소엔 S.direct(화면 직접 저장용), 업무 함수를 먼저 돌리는 동안엔 그 부르기 몫. 감싼 객체는 원래 객체당 하나(=== 비교 유지) */
  var RAW = null, P2R = new WeakMap(), CACHE = new WeakMap(), freshRun = null, kindMemo = {};
  function blank() { return { rows: {}, colls: {}, kv: {}, repl: {} }; }
  S.direct = blank(); S.sink = S.direct;
  function isObj(v) { return v !== null && typeof v === 'object'; }
  function unwrap(v) { return isObj(v) && P2R.has(v) ? P2R.get(v) : v; }
  function adopt(v) { var r = unwrap(v); if (freshRun && isObj(r) && r === v && !CACHE.has(r)) freshRun.add(r); return r; }
  function markRow(coll, row) { if (!isObj(row)) return; var m = S.sink.rows[coll] || (S.sink.rows[coll] = []); if (m.indexOf(row) < 0) m.push(row); }
  function mark(tag) { if (tag.coll) markRow(tag.coll, tag.row); else if (tag.kv) S.sink.kv[tag.kv] = 1; }
  var SEARCH = { indexOf: 1, includes: 1, lastIndexOf: 1 };
  function searchFn(t, k) { return function (x, i) { return Array.prototype[k].apply(t, [unwrap(x)].concat(arguments.length > 1 ? [i] : [])); }; }
  function wrapObj(raw, tag) {
    if (!isObj(raw) || (freshRun && freshRun.has(raw)) || (root.Node && raw instanceof root.Node)) return raw;
    var c = CACHE.get(raw); if (c) return c;
    var p = new Proxy(raw, {
      get: function (t, k) { if (Array.isArray(t) && typeof k === 'string' && SEARCH[k]) return searchFn(t, k); var v = Reflect.get(t, k); return isObj(v) ? wrapObj(v, tag) : v; },
      set: function (t, k, v) { mark(tag); t[k] = adopt(v); return true; },
      deleteProperty: function (t, k) { mark(tag); return delete t[k]; },
      defineProperty: function (t, k, d) { mark(tag); if ('value' in d) d = Object.assign({}, d, { value: adopt(d.value) }); return Reflect.defineProperty(t, k, d); }
    });
    CACHE.set(raw, p); P2R.set(p, raw); return p;
  }
  /* 배열을 바꾸는 함수는 원래 배열에 바로(하나씩 감싸 옮기면 느림). 옮기기만 한 건은 "바뀜"이 아니고 새 객체만 */
  var MUT = { push: 1, unshift: 1, splice: 1, pop: 1, shift: 1, reverse: 1, sort: 1 };
  function mutFn(t, k, coll, p) {
    var addR = function (xs) { return xs.map(function (v) { var u = unwrap(v), known = isObj(u) && CACHE.has(u), r = adopt(v); if (isObj(r) && !known) markRow(coll, r); return r; }); };
    var rowOf = function (x) { return isObj(x) ? wrapObj(x, { coll: coll, row: x }) : x; };
    if (k === 'push' || k === 'unshift') return function () { S.sink.colls[coll] = 1; return Array.prototype[k].apply(t, addR([].slice.call(arguments))); };
    if (k === 'splice') return function (i, n) { S.sink.colls[coll] = 1; var xs = addR([].slice.call(arguments, 2)), args = arguments.length < 2 ? [i] : [i, n].concat(xs); return Array.prototype.splice.apply(t, args).map(rowOf); };
    if (k === 'pop' || k === 'shift') return function () { S.sink.colls[coll] = 1; return rowOf(Array.prototype[k].call(t)); };
    if (k === 'reverse') return function () { S.sink.colls[coll] = 1; Array.prototype.reverse.call(t); return p; };
    return function (cmp) { S.sink.colls[coll] = 1; Array.prototype.sort.call(t, typeof cmp === 'function' ? function (a, b) { return cmp(rowOf(a), rowOf(b)); } : undefined); return p; };
  }
  function wrapColl(arr, coll) {
    var c = CACHE.get(arr); if (c) return c;
    var p = null;
    p = new Proxy(arr, {
      get: function (t, k) { if (typeof k === 'string' && SEARCH[k]) return searchFn(t, k); if (typeof k === 'string' && MUT[k]) return mutFn(t, k, coll, p); var v = Reflect.get(t, k); return isObj(v) && typeof k === 'string' && /^\d+$/.test(k) ? wrapObj(v, { coll: coll, row: v }) : v; },
      set: function (t, k, v) { S.sink.colls[coll] = 1; var u = unwrap(v), known = isObj(u) && CACHE.has(u), r = adopt(v); if (isObj(r) && !known && /^\d+$/.test(String(k))) markRow(coll, r); t[k] = r; return true; },
      deleteProperty: function (t, k) { S.sink.colls[coll] = 1; return delete t[k]; },
      defineProperty: function (t, k, d) { S.sink.colls[coll] = 1; return Reflect.defineProperty(t, k, d); }
    });
    CACHE.set(arr, p); P2R.set(p, arr); return p;
  }
  function kindOf(k, v) {
    if (S.base[k]) return 'rows';
    if (Object.prototype.hasOwnProperty.call(S.kvBase, k)) return 'kv';
    if (kindMemo[k]) return kindMemo[k];
    return (kindMemo[k] = isRows(k, v) ? 'rows' : 'kv');
  }
  function wrapRoot(db) {
    var c = CACHE.get(db); if (c) return c;
    var p = new Proxy(db, {
      get: function (t, k) { var v = Reflect.get(t, k); if (!isObj(v) || typeof k !== 'string') return v; return Array.isArray(v) && kindOf(k, v) === 'rows' ? wrapColl(v, k) : wrapObj(v, { kv: k }); },
      set: function (t, k, v) { S.sink.repl[String(k)] = 1; delete kindMemo[k]; t[k] = adopt(v); return true; },
      deleteProperty: function (t, k) { S.sink.repl[String(k)] = 1; return delete t[k]; },
      defineProperty: function (t, k, d) { S.sink.repl[String(k)] = 1; return Reflect.defineProperty(t, k, d); }
    });
    CACHE.set(db, p); P2R.set(p, db); return p;
  }
  function install(raw) { RAW = raw; kindMemo = {}; PW.db = wrapRoot(raw); }
  function anyMarks(m) { return Object.keys(m.rows).length || Object.keys(m.colls).length || Object.keys(m.kv).length || Object.keys(m.repl).length; }
  api.srv.raw = function () { return RAW; };

  /* ---------- 서버 기준 자료(base): 건마다 서버에서 받은 꼴의 JSON + 배열 순서 ---------- */
  function snapBase() {
    S.base = {}; S.kvBase = {}; S.order = {}; kindMemo = {};
    Object.keys(RAW).forEach(function (k) {
      var v = RAW[k];
      if (k === '__win') return;
      if (isRows(k, v)) { var b = S.base[k] = {}, o = S.order[k] = []; v.forEach(function (r) { b[String(r.id)] = JSON.stringify(r); o.push(String(r.id)); }); }
      else S.kvBase[k] = JSON.stringify(v);
    });
  }
  function setMe() { try { if (S.who.kind === 'member') sessionStorage.setItem(SESSION, S.who.id); else sessionStorage.removeItem(SESSION); } catch (e) { /* 저장소 없음 */ } }
  function takeWho(w) { S.who = w || { kind: 'guest', calls: [] }; S.calls = {}; (S.who.calls || []).forEach(function (n) { S.calls[n] = 1; }); (S.who.deny || []).forEach(function (n) { S.calls[n] = 1; }); setMe(); }
  function takeWin(db) { S.win = db.__win || null; delete db.__win; }
  /* 서버 자료 전체를 넣음: 처음이면 통째로, 아니면 건마다 제자리에서(관리자가 검색으로 더 받은 옛 건은 남김) */
  function applyState(j, first) {
    takeWho(j.who); S.rev = j.rev;
    var db = j.db || {}; takeWin(db);
    if (first) install(db);
    else {
      Object.keys(RAW).forEach(function (k) { if (!(k in db)) delete RAW[k]; });
      Object.keys(db).forEach(function (k) {
        var v = db[k], cur = RAW[k];
        if (isRows(k, v) && Array.isArray(cur)) {
          var by = {}; cur.forEach(function (r) { if (r && r.id != null) by['_' + r.id] = r; });
          var next = v.map(function (r) { var o = by['_' + r.id]; if (o) delete by['_' + r.id]; return o ? refill(o, r) : r; });
          var ex = S.extra[k] || {}; cur.forEach(function (r) { if (r && by['_' + r.id] && ex[r.id]) next.push(r); });   // 검색으로 더 받은 옛 건
          cur.length = 0; next.forEach(function (r) { cur.push(r); });
        } else if (plain(RAW[k]) && plain(v)) refill(RAW[k], v); else RAW[k] = v;
      });
    }
    PW.gen += 1; snapBase();
  }
  function pullSync(boot) {
    var url = '/api/pw/state?scope=' + SCOPE + (boot ? '&boot=1' : '') + (PW.API_FULL ? '&full=1' : ''), j = sx('GET', url);   // API_FULL: 전체 받기(견줘 재기·내보내기용)
    /* 12/7 실서버: 서버를 다시 켜는 1~2초(nginx 502·연결 끊김)에 화면을 열면 손님 화면으로 떨어지고 화면 스크립트가 멈추던 것 → 잠깐 쉬고 두 번 더 */
    for (var tries = 0; boot && !j.ok && (j.offline || j.status >= 502) && tries < 2; tries++) { var t0 = Date.now(); while (Date.now() - t0 < 800) { /* 잠깐 기다림(처음 자료 받기는 원래 동기) */ } j = sx('GET', url); }
    if (!j.ok) {
      if (boot) {   // 빈 자료로라도 화면이 뜨게: 처음 자료의 모든 칸 자리는 두고(배열은 비움) 설정만 유지
        var empty = { v: 2, rev: 0 }; Object.keys(PW.db || {}).forEach(function (k) { var v = PW.db[k]; empty[k] = Array.isArray(v) ? [] : v; });
        install(empty); takeWho(null); snapBase(); S.bootFail = true;
      }
      say(j.why || OFF); return false;
    }
    applyState(j, !!boot); return true;
  }
  /* 전체 다시 받기(비동기) — 줄이 비었을 때만 넣음(먼저 보인 결과가 서버 답보다 앞서 덮이지 않게) */
  var pulling = null;
  function pull(source, again) {
    if (pulling) return pulling;
    var sent0 = S.sent;   // 12/7: 받는 동안 이 화면이 보낸 부르기가 있으면 받은 자료는 그보다 옛것일 수 있음(오류입고 표시가 잠깐 센터도착으로 돌아감) → 한 번 더 받음
    pulling = ax('GET', '/api/pw/state?scope=' + SCOPE + (PW.API_FULL ? '&full=1' : '')).then(function (j) {
      return whenIdle().then(function () {
        pulling = null;
        if (j.ok && S.sent !== sent0 && (again || 0) < 3) return pull(source, (again || 0) + 1);
        if (!j.ok) { say(j.why || OFF); return false; }
        applyState(j, false); PW.changeSource = source || 'remote'; PW.remoteTouched = null; PW._emit(); return true;
      });
    });
    return pulling;
  }
  api.srv.pull = function () { return pull('remote'); };

  /* 서버가 돌려준 바뀐 건 넣기: [{coll,id,row|null}] · [{k,v,del}] · [{order:coll, ids}|{order:coll, tail}] — 서버 기준(base)도 함께 */
  function applyChanges(list, own, hold) {
    var ords = []; hold = hold || {};
    (list || []).forEach(function (c) {
      if (c.order) { ords.push(c); return; }
      if (c.coll) {
        var arr = Array.isArray(RAW[c.coll]) ? RAW[c.coll] : (RAW[c.coll] = []), i = idxOf(arr, c.id), b = S.base[c.coll] = S.base[c.coll] || {}, o = S.order[c.coll] = S.order[c.coll] || [];
        if (own) S.baseGen[c.coll + ':' + c.id] = S.ownGen;
        var held = hold[c.coll + ':' + c.id];   // 뒤에 줄 선 부르기가 이미 먼저 바꿔 둔 건: 화면 객체는 그대로(그 부르기의 답이 확정), 서버 기준만 갱신
        if (!c.row) { if (i >= 0 && !held) arr.splice(i, 1); delete b[c.id]; var oi = o.indexOf(String(c.id)); if (oi >= 0) o.splice(oi, 1); return; }
        if (held && i >= 0) { /* 그대로 */ } else if (i >= 0) refill(arr[i], c.row); else arr.unshift(c.row);
        if (b[c.id] === undefined && o.indexOf(String(c.id)) < 0) o.unshift(String(c.id));
        b[c.id] = JSON.stringify(c.row); return;
      }
      if (c.k) { if (c.del) { delete RAW[c.k]; delete S.kvBase[c.k]; } else { if (plain(RAW[c.k]) && plain(c.v)) refill(RAW[c.k], c.v); else RAW[c.k] = c.v; S.kvBase[c.k] = JSON.stringify(c.v); } delete kindMemo[c.k]; }
    });
    ords.forEach(function (o) {
      var arr = RAW[o.order]; if (!Array.isArray(arr)) return;
      if (o.tail) {   // 뒤에 붙은 새 건: 앞에 넣었던 것을 뒤로
        o.tail.forEach(function (id) { var i = idxOf(arr, id); if (i >= 0) arr.push(arr.splice(i, 1)[0]); var so = S.order[o.order] || [], k = so.indexOf(String(id)); if (k >= 0) so.push(so.splice(k, 1)[0]); });
        return;
      }
      var by = {}; arr.forEach(function (r) { by['_' + r.id] = r; });
      var next = []; o.ids.forEach(function (id) { if (by['_' + id]) { next.push(by['_' + id]); delete by['_' + id]; } });
      arr.forEach(function (r) { if (by['_' + r.id]) next.push(r); });
      arr.length = 0; next.forEach(function (r) { arr.push(r); });
      S.order[o.order] = o.ids.map(String);
    });
  }
  function say(why) {
    if (!why) return;
    try { if (root.ADM && root.ADM.toast) return root.ADM.toast(why, true); if (root.UI && root.UI.toast) return root.UI.toast(why); } catch (e) { /* 화면 도구 없음 */ }
    if (root.console) console.warn('[서버] ' + why);
  }
  /* 함수 결과 중 자료 건(주문·회원 …)은 이 화면의 PW.db 안 객체(감싼 것)로 바꿔 돌려줌(화면이 그 객체를 고치고 저장하는 길 유지) */
  function findById(id) {
    var ks = ['orders', 'members'].concat(Object.keys(RAW)), hit = null;
    ks.some(function (k) { var a = RAW[k]; if (!Array.isArray(a) || !S.base[k] && kindOf(k, a) !== 'rows') return false; var i = idxOf(a, id); if (i >= 0 && a[i] && typeof a[i] === 'object') { hit = PW.db[k][i]; return true; } return false; });
    return hit;
  }
  function resolve(v) {
    if (!plain(v)) return v;
    if (v.id != null) { var h = findById(v.id); if (h && unwrap(h) === unwrap(v)) return h; }
    Object.keys(v).forEach(function (k) { var x = v[k]; if (plain(x) && x.id != null) { var y = findById(x.id); if (y && unwrap(y) === unwrap(x)) v[k] = y; } });
    return v;
  }
  /* 서버가 거부했을 때 돌려줄 값: {ok,…} 를 돌려주는 함수면 {ok:false, why}(화면의 ADM.say·r.ok 검사가 실패로 알게), 아니면 false */
  function okShape(name) {
    var f = PW[name] && (PW[name]._local || PW[name]), src = '';
    try { src = String(f); } catch (e) { /* 없음 */ }
    return /ok\s*:\s*false|\bfail\(/.test(src);
  }
  /* 화면이 그 건을 마지막으로 받았을 때의 지문(서버가 그 사이 다른 화면이 바꿨는지 봄 — 바뀌었으면 409, 덮어쓰지 않음) */
  var SEEN_COLLS = ['orders', 'members', 'nodata', 'depositReqs', 'refundReqs', 'posts'];
  function seenOf(args) {
    var out = {}, n = 0;
    SEEN_COLLS.forEach(function (c) {
      var b = S.base[c]; if (!b) return;
      args.forEach(function (v) { if (typeof v === 'string' && n < 10 && b[v] !== undefined) { out[c + ':' + v] = fnv(b[v]); n++; } });
    });
    return out;
  }
  /* 이 브라우저에서 새로 만든 건의 번호 → 서버 번호 */
  function realId(id) { var seen = 0; while (S.idMap[id] !== undefined && seen++ < 20) id = S.idMap[id]; return id; }
  api.srv.realId = realId;
  function remap(v, d) {
    d = d || 0; if (d > 8 || v == null) return v;
    if (typeof v === 'string') return S.idMap[v] !== undefined ? realId(v) : v;
    if (Array.isArray(v)) { for (var i = 0; i < v.length; i++) v[i] = remap(v[i], d + 1); return v; }
    if (typeof v === 'object') Object.keys(v).forEach(function (k) { v[k] = remap(v[k], d + 1); });
    return v;
  }
  /* 사진·파일(data: 주소)은 자료 본문에 싣지 않고 파일 길(/api/files)로 올린 뒤 주소로 바꿈 — 비동기. 바꾼 자리를 돌려줌 */
  var DATA_RE = /^data:(image\/(png|jpe?g|gif|webp)|application\/pdf);base64,/i;
  function liftAsync(v) {
    var jobs = [];
    (function walk(x, d) {
      if (d > 8 || !isObj(x) || (root.Node && x instanceof root.Node)) return;
      Object.keys(x).forEach(function (k) {
        var y = x[k];
        if (typeof y === 'string' && y.length > 1500 && DATA_RE.test(y)) jobs.push(ax('POST', '/api/files', { data: y }).then(function (u) { if (u.ok && u.url) { var url = api._base() + u.url; x[k] = url; liftSeen[y.slice(0, 200) + y.length] = url; } }));
        else if (isObj(y)) walk(y, d + 1);
      });
    })(v, 0);
    return Promise.all(jobs).then(function () { return v; });
  }
  var liftSeen = {};
  /* 올린 사진 주소를 화면 자료(먼저 보인 건)에도 넣음 */
  function liftLocal(x, d) {
    d = d || 0; if (d > 8 || !isObj(x)) return;
    Object.keys(x).forEach(function (k) { var y = x[k]; if (typeof y === 'string' && y.length > 1500 && DATA_RE.test(y)) { var u = liftSeen[y.slice(0, 200) + y.length]; if (u) x[k] = u; } else if (isObj(y)) liftLocal(y, d + 1); });
  }
  api.srv.lift = liftAsync;

  /* ---------- 서버로 보내는 줄(차례대로 하나씩) ---------- */
  var idleWait = [];
  function whenIdle() { return !S.busy && !S.q.length ? Promise.resolve() : new Promise(function (ok) { idleWait.push(ok); }); }
  api.srv.idle = function () {   // 줄이 비고 마지막 답까지 넣은 뒤(시험·저장 단추가 기다릴 때)
    return whenIdle().then(function () { return pulling || null; }).then(function () { return S.last; });
  };
  function pendingKeys() {   // 아직 서버 답을 못 받은 부르기가 건드린 건(화면 직접 저장에서 빼 둠)
    var keys = {};
    S.q.concat(S.cur ? [S.cur] : []).forEach(function (it) { if (it.kind === 'call') Object.keys(it.keys || {}).forEach(function (k) { keys[k] = 1; }); });
    return keys;
  }
  function laterKeys() {   // 지금 답을 넣는 부르기 뒤에 줄 선 것들이 건드린 건
    var keys = {}; S.q.forEach(function (it) { if (it.kind === 'call') Object.keys(it.keys || {}).forEach(function (k) { keys[k] = 1; }); else (it.items || []).forEach(function (x) { keys[x.coll + ':' + x.id] = 1; }); }); return keys;
  }
  function enqueue(it) { S.q.push(it); pump(); }
  function pump() {
    if (S.busy) return;
    var it = S.q.shift();
    if (!it) {
      /* 줄이 비었을 때 남은 직접 저장(부르기 답을 기다리느라 미뤄 둔 것)을 먼저 보내고, 그것까지 끝난 뒤에 "다 됐다"를 알림.
         (12/9 운영 점검: 신청서 접수 뒤 화면을 옮기는 순간 미뤄 둔 저장이 줄에 들어가 「사이트에서 나가시겠습니까」가 뜨고 저장이 끊길 수 있었음) */
      if (anyMarks(S.direct) && S.depth === 0) { flush(); if (S.busy || S.q.length) return; }
      var w = idleWait; idleWait = []; w.forEach(function (f) { f(); }); return;
    }
    S.busy = true; S.cur = it;
    var p = it.kind === 'call' ? sendCall(it) : sendSave(it);
    p.catch(function (e) { if (root.console) console.error('[서버 줄] ', e); }).then(function () { S.busy = false; S.cur = null; S.answered++; pump(); });
  }
  /* 화면이 "부르기" 한 결과에 기댄 다음 동작(새로 그리기)은 store.js 의 PW.on 으로 */
  function emitLocal() { PW.changeSource = 'local'; PW._emit(); }

  /* 부른 결과로 바뀐 건 목록(rows: 건드린 건, created: 새로 생긴 id, removed: 빠진 id) */
  function runFacts(m) {
    var f = { rows: {}, created: {}, removed: {}, colls: {} }, keys = {}, pk = pendingKeys();   // 앞서 줄 선 부르기가 만든·뺀 건은 이 부르기 몫이 아님
    Object.keys(m.rows).forEach(function (c) { f.rows[c] = m.rows[c].slice(); m.rows[c].forEach(function (r) { keys[c + ':' + r.id] = 1; }); });
    Object.keys(m.colls).concat(Object.keys(m.repl)).forEach(function (c) {
      var arr = RAW[c]; if (!Array.isArray(arr) || !S.base[c] && kindOf(c, arr) !== 'rows') return;
      f.colls[c] = 1;
      var b = S.base[c] || {}, have = {};
      f.created[c] = []; arr.forEach(function (r) { if (!r) return; have[r.id] = 1; if (b[r.id] === undefined && !pk[c + ':' + r.id]) { f.created[c].push(String(r.id)); keys[c + ':' + r.id] = 1; } });
      f.removed[c] = (S.order[c] || []).filter(function (id) { return !have[id] && !pk[c + ':' + id]; }); f.removed[c].forEach(function (id) { keys[c + ':' + id] = 1; });
    });
    f.keys = keys; return f;
  }
  /* 화면이 먼저 바꾼 건을 서버 기준으로 되돌림(서버 답에 없는 건). keepDirect: 그 뒤 화면이 직접 고친 칸(patch)은 다시 얹음 */
  function restore(f, skip) {
    var hold = laterKeys(); Object.keys(hold).forEach(function (k) { skip[k] = 1; });   // 뒤에 줄 선 부르기가 건드린 건은 그 답을 기다림
    Object.keys(f.rows).forEach(function (c) {
      var arr = RAW[c]; if (!Array.isArray(arr)) return;
      f.rows[c].forEach(function (r) {
        var id = String(r.id); if (skip[c + ':' + id]) return;
        var b = (S.base[c] || {})[id];
        if (b !== undefined) refill(r, JSON.parse(b));
      });
    });
    Object.keys(f.colls).forEach(function (c) {
      var arr = RAW[c]; if (!Array.isArray(arr)) return;
      var b = S.base[c] || {}, by = {}, next = [], o = S.order[c] || [];
      arr.forEach(function (r) { if (r) by['_' + r.id] = r; });
      // 서버 기준에 없는 건: 서버 답에 든 것(skip)·다른 줄 선 부르기가 만든 것은 앞에 그대로, 이 부르기가 만들었는데 서버 답에 없는 것은 뺌
      arr.forEach(function (r) { if (r && b[r.id] === undefined && (skip[c + ':' + r.id] || (f.created[c] || []).indexOf(String(r.id)) < 0)) next.push(r); });
      o.forEach(function (id) { var r = by['_' + id]; if (r) next.push(r); else if (b[id] !== undefined) next.push(JSON.parse(b[id])); });
      arr.length = 0; next.forEach(function (r) { arr.push(r); });
    });
  }
  /* 화면이 이 부르기 뒤에 직접 고친 칸: 서버 답으로 갈아 끼운 뒤 다시 얹고 직접 저장할 것으로 적음 */
  function patchesOf(it) {
    var out = [];
    Object.keys(S.direct.rows).forEach(function (c) {
      S.direct.rows[c].forEach(function (r) {
        var key = c + ':' + r.id, opt = it.opt[key]; if (opt === undefined) return;
        var was = JSON.parse(opt), now = JSON.parse(JSON.stringify(r)), p = {}, any = false;
        Object.keys(now).forEach(function (k) { if (JSON.stringify(now[k]) !== JSON.stringify(was[k])) { p[k] = now[k]; any = true; } });
        if (any) out.push({ coll: c, raw: r, patch: p });
      });
    });
    return out;
  }
  function reapply(ps) { ps.forEach(function (x) { Object.keys(x.patch).forEach(function (k) { if (k !== 'id') x.raw[k] = x.patch[k]; }); markDirect(x.coll, x.raw); }); }
  function markDirect(coll, raw) { var m = S.direct.rows[coll] || (S.direct.rows[coll] = []); if (m.indexOf(raw) < 0) m.push(raw); }

  function sendCall(it) {
    var body = remap(JSON.parse(JSON.stringify(it.args)));
    var seen = {}; Object.keys(it.seen).forEach(function (k) { var c = k.slice(0, k.indexOf(':')), id = realId(k.slice(k.indexOf(':') + 1)), b = (S.base[c] || {})[id]; seen[c + ':' + id] = (S.baseGen[c + ':' + id] || 0) > it.gen && b !== undefined ? fnv(b) : it.seen[k]; });
    return liftAsync(body).then(function () {
      var req = { scope: SCOPE, fn: it.name, args: body, seen: seen }; if (it.mode) req.mode = it.mode;
      S.sent++;
      return ax('POST', '/api/pw/call', req);
    }).then(function (j) { answer(it, j); });
  }
  function answer(it, j) {
    var f = PW[it.name], ps = patchesOf(it);
    S.ownGen++;
    if (!j.ok) {
      try { f.why = j.why; } catch (e) { /* 없음 */ }
      S.last = { fn: it.name, ok: false, why: j.why, status: j.status, conflict: !!j.conflict, denied: !!j.denied, offline: !!j.offline };
      restore(it.facts, {}); reapply(ps);
      say(j.why);
      emitLocal();
      try { if (root.dispatchEvent && root.CustomEvent) root.dispatchEvent(new root.CustomEvent('pw:denied', { detail: { fn: it.name, why: j.why || '' } })); } catch (e) { /* 없음 */ }   // 9차(s8): 화면이 먼저 띄운 성공 표시를 거둘 수 있게
      if (j.status === 401 || j.conflict) pull('remote');
      return;
    }
    Object.keys(j.props || {}).forEach(function (k) { var g = PW[k]; if (typeof g === 'function') Object.keys(j.props[k]).forEach(function (x) { g[x] = j.props[k][x]; }); });
    // 이 브라우저에서 새로 만든 건 ↔ 서버가 새로 만든 건(같은 배열, 같은 차례)을 짝지어 같은 객체에 서버 번호
    var newOf = {}, got = {};
    (j.changes || []).forEach(function (c) { if (c.coll && c.row) { got[c.coll + ':' + c.id] = 1; if ((S.base[c.coll] || {})[c.id] === undefined) (newOf[c.coll] = newOf[c.coll] || []).push(String(c.id)); } });
    Object.keys(it.facts.created).forEach(function (c) {
      var mine = it.facts.created[c].filter(function (id) { return idxOf(RAW[c] || [], id) >= 0; }), srv = (newOf[c] || []).slice();
      mine.filter(function (id) { return srv.indexOf(id) >= 0; }).forEach(function (id) { srv.splice(srv.indexOf(id), 1); got[c + ':' + id] = 1; });
      mine.filter(function (id) { return !got[c + ':' + id]; }).forEach(function (id) {
        var sid = srv.shift(); if (sid === undefined) return;
        S.idMap[id] = sid; var r = RAW[c][idxOf(RAW[c], id)]; r.id = sid; got[c + ':' + sid] = 1;
      });
    });
    var skip = {}; Object.keys(got).forEach(function (k) { skip[k] = 1; });
    restore(it.facts, skip);   // 서버 답에 없는 건(서버에서는 안 바뀐 것)은 서버 기준으로
    applyChanges(j.changes, true, laterKeys());
    reapply(ps);
    var n = (j.changes || []).length;
    if (n && j.rev !== S.rev + 1) pull('local'); else if (n) S.rev = j.rev;
    var v = j.result;
    S.last = { fn: it.name, ok: true, result: v, local: it.localOk };
    emitLocal();
    if (v && typeof v === 'object' && v.ok === false) {   // 9차(s8): 이 화면에서는 됐는데 서버에서는 업무상 거부(그 사이 잔액이 줄어든 등) → 알리고 화면이 성공 표시를 거두게
      say(v.why || '서버에서 처리하지 못했습니다');
      try { if (root.dispatchEvent && root.CustomEvent) root.dispatchEvent(new root.CustomEvent('pw:denied', { detail: { fn: it.name, why: v.why || '' } })); } catch (e) { /* 없음 */ }
    }
  }

  /* 화면이 업무 함수를 부름(서버 권한 표에 있는 것): 먼저 이 화면에서 돌려 결과를 돌려주고, 서버로는 줄에 넣음 */
  function rpc(name, args, orig, self) {
    var f = PW[name];
    var deny = S.who.denyWhy && S.who.denyWhy[name];
    if (deny) { try { f.why = deny; } catch (e) { /* 없음 */ } S.last = { fn: name, ok: false, why: deny, denied: true }; say(deny); return okShape(name) ? { ok: false, why: deny, denied: true } : false; }
    var a = Array.prototype.slice.call(args), copy;
    try { copy = JSON.parse(JSON.stringify(a, function (k, v) { return typeof v === 'function' || (root.Node && v instanceof root.Node) ? undefined : v; })); } catch (e) { copy = []; }
    if (anyMarks(S.direct)) flush();   // 그 전에 화면이 직접 고친 것을 먼저
    var it = { kind: 'call', name: name, args: copy, seen: seenOf(copy), gen: S.ownGen, mode: S.mode || '' };
    ['why', 'field', 'code'].forEach(function (k) { try { delete f[k]; } catch (e) { /* 지울 수 없음 */ } });
    var m = blank(), prevSink = S.sink, prevDirty = S.dirty, res, threw = null;
    S.sink = m; freshRun = new WeakSet(); S.depth++;
    try { res = orig.apply(self, args); } catch (e) { threw = e; }
    finally { S.depth--; S.sink = prevSink; freshRun = null; S.dirty = prevDirty; }
    it.facts = runFacts(m); it.keys = it.facts.keys;
    it.opt = {}; Object.keys(it.facts.rows).forEach(function (c) { it.facts.rows[c].forEach(function (r) { it.opt[c + ':' + r.id] = JSON.stringify(r); }); });
    Object.keys(it.facts.created).forEach(function (c) { it.facts.created[c].forEach(function (id) { var r = RAW[c][idxOf(RAW[c], id)]; if (r) it.opt[c + ':' + id] = JSON.stringify(r); }); });
    if (threw) {   // 이 화면 자료로는 못 돌림(받지 않은 자료 등) — 되돌리고 서버 답을 기다림
      restore(it.facts, {}); S.localThrow.push(name + ': ' + (threw && threw.message));
      if (root.console) console.warn('[서버 모드] ' + name + ' 을(를) 화면에서 먼저 돌리지 못해 서버 답을 기다립니다: ' + (threw && threw.message));
      it.localOk = false; enqueue(it); emitLocal();
      return okShape(name) ? { ok: false, pending: true, why: '서버에서 처리 중입니다' } : null;
    }
    it.localOk = !(res === false || res == null || (plain(res) && res.ok === false));
    enqueue(it);
    emitLocal();
    return resolve(res);
  }

  /* ---------- 화면이 직접 고친 건 보내기(고친 건만) ---------- */
  function flush() {
    var m = S.direct, pk = pendingKeys(), keepBack = blank(), items = [], kv = [], restoreF = { rows: {}, created: {}, removed: {}, colls: {} };
    S.direct = blank(); if (S.sink === m) S.sink = S.direct;
    var colls = {}; Object.keys(m.rows).forEach(function (c) { colls[c] = 1; }); Object.keys(m.colls).forEach(function (c) { colls[c] = 1; });
    Object.keys(m.repl).forEach(function (k) { if (S.base[k] || (Array.isArray(RAW[k]) && kindOf(k, RAW[k]) === 'rows')) colls[k] = 1; else m.kv[k] = 1; });
    Object.keys(colls).forEach(function (c) {
      var arr = RAW[c], b = S.base[c] || {}, done = {};
      if (!Array.isArray(arr)) { Object.keys(b).forEach(function (id) { items.push({ coll: c, id: id, row: null, prev: fnv(b[id]) }); }); return; }
      if (m.colls[c] || m.repl[c] || !S.base[c]) {
        var have = {};
        arr.forEach(function (r) { if (!r || r.id == null) return; var id = String(r.id); have[id] = 1; if (b[id] === undefined) { if (pk[c + ':' + id]) { (keepBack.colls[c] = 1); return; } done[id] = 1; items.push({ coll: c, id: id, row: r, prev: undefined }); } });
        Object.keys(b).forEach(function (id) { if (!have[id]) { if (pk[c + ':' + id]) { keepBack.colls[c] = 1; return; } items.push({ coll: c, id: id, row: null, prev: fnv(b[id]) }); } });
        restoreF.colls[c] = 1;
      }
      (m.rows[c] || []).forEach(function (r) {
        var id = String(r.id); if (done[id] || idxOf(arr, id) < 0) return;
        if (pk[c + ':' + id]) { (keepBack.rows[c] = keepBack.rows[c] || []).push(r); return; }
        var s = JSON.stringify(r); if (b[id] !== s) { done[id] = 1; items.push({ coll: c, id: id, row: r, prev: b[id] === undefined ? undefined : fnv(b[id]) }); (restoreF.rows[c] = restoreF.rows[c] || []).push(r); }
      });
    });
    Object.keys(m.kv).forEach(function (k) { if (k === 'rev' || k === '__win') return; var s = JSON.stringify(RAW[k]); if (s !== S.kvBase[k]) kv.push({ k: k, v: RAW[k] === undefined ? null : JSON.parse(s), del: RAW[k] === undefined, prev: S.kvBase[k] === undefined ? undefined : fnv(S.kvBase[k]) }); });
    Object.keys(keepBack.rows).forEach(function (c) { keepBack.rows[c].forEach(function (r) { markDirect(c, r); }); }); Object.keys(keepBack.colls).forEach(function (c) { S.direct.colls[c] = 1; });
    if (!items.length && !kv.length) { emitLocal(); return; }
    // 보낼 꼴은 지금 값으로 굳혀 둠(줄에서 기다리는 동안 화면이 또 고쳐도 이 저장은 이 값)
    items.forEach(function (x) { if (x.row) x.row = JSON.parse(JSON.stringify(x.row)); });
    enqueue({ kind: 'save', items: items, kv: kv, facts: restoreF });
    emitLocal();
  }
  api.srv.flush = flush;
  function sendSave(it) {
    return liftAsync(it.items).then(function () {
      it.items.forEach(function (x) { x.id = realId(x.id); if (x.row) { x.row.id = realId(x.row.id); remap(x.row); } });
      if (Object.keys(liftSeen).length) it.items.forEach(function (x) { var a = RAW[x.coll], i = Array.isArray(a) ? idxOf(a, x.id) : -1; if (i >= 0) liftLocal(a[i]); });
      S.sent++;
      return ax('POST', '/api/pw/save', { scope: SCOPE, items: it.items, kv: it.kv });
    }).then(function (j) {
      S.ownGen++;
      if (!j.ok) {
        S.last = { fn: 'save', ok: false, why: j.why || '저장하지 못했습니다', status: j.status, conflict: !!j.conflict };
        say(j.why || '저장하지 못했습니다');
        restore(it.facts, {});
        it.kv.forEach(function (x) { var b = S.kvBase[x.k]; if (b === undefined) delete RAW[x.k]; else { var v = JSON.parse(b); if (plain(RAW[x.k]) && plain(v)) refill(RAW[x.k], v); else RAW[x.k] = v; } });
        emitLocal(); if (j.conflict || j.status === 401) pull('remote'); return;
      }
      S.last = { fn: 'save', ok: true };
      applyChanges(j.changes, true, laterKeys());
      var n = (j.changes || []).length;
      if (n && j.rev !== S.rev + 1) pull('local'); else if (n) S.rev = j.rev;
      emitLocal();
    });
  }

  /* ---------- 켜기 ---------- */
  PW._fresh = false;   // store.js 가 만든 가짜 처음 자료를 이 브라우저 저장소에 쓰지 않게
  /* 서버 모드에서는 자료를 이 브라우저 저장소('pw_v2')에 두지 않는다 — 확장 파일 몇 곳(번호 매기기 등)이 조용히 쓰는 것까지 막음.
     남아 있던 옛 목업 자료도 지움(다음 화면이 그것을 읽어 칸이 모자란 자료로 시작하지 않게) */
  try {
    var SP = root.Storage && root.Storage.prototype, set0 = SP && SP.setItem;
    if (set0 && !SP.setItem._pw) { SP.setItem = function (k, v) { if (this === root.localStorage && k === 'pw_v2') return; return set0.call(this, k, v); }; SP.setItem._pw = 1; }
    root.localStorage.removeItem('pw_v2');
  } catch (e) { /* 저장소 없음 */ }
  pullSync(true);
  var SKIP = { save: 1, load: 1, reset: 1, on: 1, ensure: 1, fresh: 1, _emit: 1, me: 1, login: 1, logout: 1, register: 1, registerWhy: 1, changePassword: 1, checkPassword: 1 };
  function wrap(name, orig) {
    var w = function () {
      if (S.depth === 0 && S.calls[name]) return rpc(name, arguments, orig, this);
      S.depth++;
      try { return orig.apply(this, arguments); } finally { S.depth--; if (S.depth === 0 && S.dirty) { S.dirty = false; flush(); } }
    };
    Object.keys(orig).forEach(function (k) { w[k] = orig[k]; });
    w._local = orig; return w;
  }
  Object.keys(PW).forEach(function (k) { if (typeof PW[k] === 'function' && !SKIP[k] && k.charAt(0) !== '_') PW[k] = wrap(k, PW[k]); });
  PW.save = function () { if (S.depth > 0) { S.dirty = true; return; } flush(); };
  function onReady(fn) { if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', fn); else fn(); }
  /* 「SMS 발송안함」(PW.noSms(() => PW.addCharge(…))): 안쪽 업무 함수가 서버로 가면서 같은 틀(mode)을 싣게 */
  ['noSms', 'noNotify'].forEach(function (k) {
    var orig = PW[k] && (PW[k]._local || PW[k]); if (!orig) return;
    PW[k] = function (fn) { if (S.depth > 0) return orig(fn); var m = S.mode; S.mode = k; try { return orig(fn); } finally { S.mode = m; } };
  });
  PW.load = function () { pull('remote'); return PW.db; };
  PW.reset = function () { pull('local'); };

  /* 고객 가입·로그인: 1단계 길(비밀번호는 서버만 앎). 함수 꼴은 지금과 같음(동기 — 화면이 결과를 바로 받음) */
  PW.login = function (loginId, pw) {
    PW.login.why = ''; PW.login.code = '';
    var me = PW.me && PW.me();
    if (pw === undefined) { if (me && (me.loginId === loginId || me.id === loginId)) return me; PW.login.why = '비밀번호를 입력해 주십시오'; return null; }
    var j = sx('POST', '/api/auth/login', { loginId: loginId, pw: pw });
    if (!j.ok) { PW.login.why = j.why; PW.login.code = j.code || (j.status === 429 ? 'LOCKED' : j.offline ? 'OFFLINE' : ''); return null; }
    pullSync(false); return PW.me();
  };
  PW.logout = function () { sx('POST', '/api/auth/logout', {}); try { sessionStorage.removeItem(SESSION); sessionStorage.removeItem('pw_api_me'); } catch (e) { /* 없음 */ } pullSync(false); };   // 다음 화면이 끊긴 로그인으로 열리게(동기)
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
    pullSync(false); emitLocal();
    return PW.member(j.member.id) || j.member;
  };
  PW.checkPassword = function () { return true; };   // 비밀번호는 로그인할 때 서버가 검사
  PW.changePassword = function (memberId, oldPw, newPw) { var j = sx('POST', '/api/me/password', { oldPw: oldPw, newPw: newPw }); return j.ok ? { ok: true } : { ok: false, why: j.why }; };
  /* 아이디·비밀번호 찾기 · 본인 확인 번호: 서버 길. 문자는 운영 연결 전엔 보내지 않고 서버 기록(모의)에만 — 다시 설정 주소(토큰)는 화면에 주지 않음 */
  var plainRes = function (j) { return j.ok ? j : { ok: false, why: j.why || '일치하는 회원이 없습니다' }; };
  PW.findId = function (name, phone) { return plainRes(sx('POST', '/api/auth/find-id', { name: name, phone: phone })); };
  PW.requestPwReset = function (loginId, phone) { return plainRes(sx('POST', '/api/auth/pw-reset', { loginId: loginId, phone: phone })); };
  PW.applyPwReset = function (token, newPw) { return plainRes(sx('POST', '/api/auth/pw-reset/apply', { token: token, newPw: newPw })); };
  PW.sendAuthCode = function (phone) { return plainRes(sx('POST', '/api/auth/code', { phone: phone })); };
  PW.checkAuthCode = function (phone, code) { return plainRes(sx('POST', '/api/auth/code/check', { phone: phone, code: code })); };

  /* 공개 배송 조회(로그아웃 상태·남의 송장): 서버가 단계만 돌려줌. web/js/track.js 가 자기 자료에서 못 찾았을 때 부름 */
  var lk = {};
  function lookupRaw(q) {
    var k = String(q || '').trim(); if (!k) return null;
    var c = lk[k]; if (c && Date.now() - c.at < 3000) return c.v;
    var j = sx('GET', '/api/pw/lookup?q=' + encodeURIComponent(k)), v = j.ok ? j.hit : null;
    lk[k] = { at: Date.now(), v: v }; return v;
  }
  api.lookup = function (q) {
    var h = lookupRaw(q); if (!h || h.kind !== 'order' || !h.order) return null;
    return { order: h.order, item: h.itemIndex >= 0 ? h.order.items[h.itemIndex] : null, byKr: !!h.byKr };
  };
  api.lookupNodata = function (q) { var h = lookupRaw(q); return h && h.kind === 'nodata' ? h.nodata : null; };
  /* 고객 노데이터 찾기: 목록의 송장은 끝 4자리만 오므로 전체 번호 비교는 서버가 — 맞는 줄(이 화면 자료 안의 같은 줄)을 돌려줌 */
  api.nodataFind = function (trk) {
    var j = sx('GET', '/api/pw/nodata-find?trk=' + encodeURIComponent(String(trk || '')));
    if (!j.ok || !j.id) return null;
    return (PW.db.nodata || []).filter(function (n) { return n.id === j.id; })[0] || null;
  };

  /* ---------- 관리자: 첫 화면에 안 받은 옛 주문·기록(창 밖)을 서버에서 그 몫만 ----------
     PW.api.srv.more({coll:'orders'|'*', from, to, q:[…], ids:[…], memberId, archived}) → Promise(받은 건 수). 받은 건은 PW.db 에 더하고 다시 그림 */
  var moreDone = {};
  function more(q) {
    if (S.who.kind !== 'admin' || !S.win) return Promise.resolve(0);
    var qs = [], key;
    Object.keys(q).forEach(function (k) { var v = q[k]; (Array.isArray(v) ? v : [v]).forEach(function (x) { if (x !== undefined && x !== null && x !== '' && x !== false) qs.push(encodeURIComponent(k) + '=' + encodeURIComponent(x === true ? '1' : x)); }); });
    key = qs.sort().join('&');
    if (moreDone[key]) return moreDone[key];
    return (moreDone[key] = ax('GET', '/api/pw/rows?' + key).then(function (j) {
      if (!j.ok) { delete moreDone[key]; say(j.why); return 0; }
      return whenIdle().then(function () {
        var n = 0;
        Object.keys(j.rows || {}).forEach(function (c) {
          var arr = Array.isArray(RAW[c]) ? RAW[c] : (RAW[c] = []), b = S.base[c] = S.base[c] || {}, o = S.order[c] = S.order[c] || [], ex = S.extra[c] = S.extra[c] || {};
          j.rows[c].forEach(function (r) { var id = String(r.id); if (b[id] !== undefined || idxOf(arr, id) >= 0) return; arr.push(r); b[id] = JSON.stringify(r); o.push(id); ex[id] = 1; n++; });
        });
        S.moreTotal = j.total;
        if (n) emitLocal();
        return n;
      });
    }));
  }
  api.srv.more = more;
  /* 상태판 건수: 첫 화면에 안 받은 주문(보관·오래된 끝난 주문)의 상태별 수 — pred(가짜 주문 꼴) 가 참인 것의 합 */
  api.hiddenCount = function (pred) {
    var w = S.win; if (!w || !w.buckets) return 0;
    var ex = S.extra.orders || {}, n = 0;
    w.buckets.forEach(function (b) { var o = { status: b.status, archived: b.archived, type: b.type, stockOrderId: b.stockOrderId ? 'x' : '', items: b.itemStock ? [{ stockOrderId: 'x' }] : [] }; try { if (pred(o)) n += b.n; } catch (e) { /* 꼴이 모자람 */ } });
    // 검색으로 받아 이미 화면 자료에 든 옛 주문은 두 번 세지 않음
    (RAW.orders || []).forEach(function (o) { if (ex[o.id]) { try { if (pred(o)) n--; } catch (e) { /* 없음 */ } } });
    return Math.max(0, n);
  };
  /* 서버 모드에 맞지 않는 화면 글(목업·가짜 자료 안내)을 바꿈 */
  var MOCK_TEXT = [['목업(가짜 자료, 이 브라우저에만 저장)', '서버 저장(시험 운영)'], ['시안: 가짜 자료로 움직입니다', '서버 연결 시험 운영 중입니다']];
  function fixText(rootEl) {
    if (!rootEl || !root.document.createTreeWalker) return;
    var w = root.document.createTreeWalker(rootEl, 4), n;
    while ((n = w.nextNode())) { var t = n.nodeValue; if (!t || t.length < 6) continue; MOCK_TEXT.forEach(function (p) { if (t.indexOf(p[0]) >= 0) { t = t.split(p[0]).join(p[1]); n.nodeValue = t; } }); }
  }
  onReady(function () {
    fixText(root.document.body);
    if (root.MutationObserver) new root.MutationObserver(function (ms) { ms.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes || [], function (x) { var t = x.textContent || ''; if ((x.nodeType === 1 || x.nodeType === 3) && (t.indexOf('가짜') >= 0 || t.indexOf('목업') >= 0)) fixText(x.nodeType === 3 ? x.parentNode : x); }); }); }).observe(root.document.body, { childList: true, subtree: true });
  });

  /* 관리자 화면: ADM.login·logout·canMenu·start 를 서버 계정·권한으로 (admin/core.js 는 그대로 두고 여기서 덧씌움) */
  if (SCOPE === 'admin') {
    var adm;
    var hook = function (A, k, make) { var cur; Object.defineProperty(A, k, { configurable: true, enumerable: true, get: function () { return cur; }, set: function (f) { cur = make(f); } }); };
    var lsSet = function (k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* 없음 */ } };
    Object.defineProperty(root, 'ADM', { configurable: true, get: function () { return adm; }, set: function (A) {
      adm = A;
      hook(A, 'login', function () { return function (loginId, pw) {
        var j = sx('POST', '/api/admin/login', { loginId: String(loginId || '').trim(), pw: pw || '' });
        if (!j.ok) return { ok: false, why: j.why, mustChange: !!j.mustChange };
        A.ME = j.admin.name; lsSet('pw_admin_name', j.admin.name); lsSet('pw_admin_out', null);
        pullSync(false); return { ok: true, admin: j.admin };
      }; });
      /* 초기 비밀번호 계정: 새 비밀번호를 정하면서 로그인 */
      A.firstPw = function (loginId, pw, newPw) {
        var j = sx('POST', '/api/admin/first-password', { loginId: String(loginId || '').trim(), pw: pw || '', newPw: newPw || '' });
        if (!j.ok) return { ok: false, why: j.why };
        A.ME = j.admin.name; lsSet('pw_admin_name', j.admin.name); lsSet('pw_admin_out', null);
        pullSync(false); return { ok: true, admin: j.admin };
      };
      hook(A, 'logout', function (orig) { return function () { sx('POST', '/api/admin/logout', {}); pullSync(false); return orig.apply(this, arguments); }; });
      /* b4: 화면을 그리기 전에 주소의 검색 조건을 보고, 첫 화면에 안 받은 옛 주문·기록이 필요하면 서버에서 그 몫만 받음(받으면 다시 그림) */
      hook(A, 'render', function (orig) { return function () { try { autoMore(A); } catch (e) { /* 검색 조건 없음 */ } return orig.apply(this, arguments); }; });
      /* 12/7 운영 QA: 지금 관리자 = 서버 로그인 계정(엔진의 관리자 사본에 아직 없거나 이름이 겹쳐도 등급·아이디가 맞게) */
      hook(A, 'admin', function (orig) { return function () {
        var w = S.who; if (w.kind !== 'admin') return orig.apply(this, arguments);
        var row = ((PW.db && PW.db.admins) || []).filter(function (a) { return a.id === w.id; })[0];
        return row || { id: w.id, loginId: w.loginId || '', name: w.name, role: w.role, centerIds: w.centerIds || [], use: true };
      }; });
      hook(A, 'canMenu', function () { return function (menu) { if (menu === '오늘 할 일') return true; var p = S.who.perms || []; return S.who.kind === 'admin' && (p[0] === '*' || p.indexOf(menu) >= 0); }; });
      hook(A, 'start', function (orig) { return function () {
        // 작업자 모바일에서 [로그아웃] 하고 넘어온 것(로그아웃 표시가 있는데 서버 로그인은 살아 있음) → 서버 로그인도 끊음
        if (S.who.kind === 'admin' && lsGet('pw_admin_out') === '1') { sx('POST', '/api/admin/logout', {}); pullSync(false); }
        if (S.who.kind === 'admin') { A.ME = S.who.name; lsSet('pw_admin_name', S.who.name); lsSet('pw_admin_out', null); } else lsSet('pw_admin_out', '1');   // 서버 모드는 로그인 없이 들어가는 길이 없음
        if (A.pop && A.pop.member && !A.pop.member._pw) A.pop.member = revealWrap(A, A.pop.member);
        if (A.pop) Object.keys(A.pop).forEach(function (k) { if (typeof A.pop[k] === 'function' && !A.pop[k]._more) A.pop[k] = popMore(A, A.pop[k]); });
        return orig.apply(this, arguments);
      }; });
      /* 정보수정(내 이름·비밀번호): 서버 계정으로 */
      hook(A, 'myInfo', function () { return function () {
        var me = S.who, esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
        var body = A.modal('회원정보 수정', '<table class="form myadm"><tr><th>아이디</th><td data-noi18n>' + esc(me.loginId || '') + '</td><th>등급</th><td>' + esc(me.role === '대표' ? '마스터관리자' : me.role) + '</td></tr>' +
          '<tr><th><label for="myNm">이름</label></th><td><input id="myNm" type="text" value="' + esc(me.name) + '"></td><th><label for="myOld">현재 비밀번호</label></th><td><input id="myOld" type="password" autocomplete="current-password"></td></tr>' +
          '<tr><th></th><td></td><th><label for="myPw">새 비밀번호</label></th><td><input id="myPw" type="password" autocomplete="new-password" placeholder="바꿀 때만(10자 이상)"></td></tr></table>' +
          '<div class="modal__foot"><button class="btn fill lg" data-save>저 장</button><button class="btn gray lg" data-close>닫 기</button></div>', { width: 700 });
        body.querySelector('[data-save]').onclick = function () {
          var nm = body.querySelector('#myNm').value.trim(), oldPw = body.querySelector('#myOld').value, pw = body.querySelector('#myPw').value;
          if (!nm) { A.toast('이름을 입력하십시오.', true); return; }
          var btn = this; btn.disabled = true;   // b4: 기다리는 동안 화면이 멈추지 않게(비동기)
          (pw ? ax('POST', '/api/admin/password', { oldPw: oldPw, newPw: pw }) : Promise.resolve({ ok: true })).then(function (j1) {
            if (!j1.ok) throw j1;
            return nm !== me.name ? ax('PUT', '/api/admin/me', { name: nm }) : { ok: true };
          }).then(function (j2) {
            if (!j2.ok) throw j2;
            if (pw) { A.closeModal(body); A.toast('비밀번호를 바꿨습니다. 다시 로그인해 주십시오'); lsSet('pw_admin_out', '1'); pullSync(false); if (A.loginScreen) A.loginScreen(); return; }
            pullSync(false); A.ME = S.who.name; lsSet('pw_admin_name', S.who.name); A.closeModal(body); if (A.topbar) A.topbar(); A.toast('저장했습니다');
          }).catch(function (j) { btn.disabled = false; A.toast((j && j.why) || OFF, true); });
        };
      }; });
    } });
    var lsGet = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
    /* 회원정보 수정 팝업에 [개인정보 보기](대표만, 서버 감사 기록) — 누르면 가린 칸(휴대폰·통관부호·주소·담당자 휴대폰)에 원래 값을 채움 */
    var revealWrap = function (A, orig) {
      var w = function (id) {
        var r = orig.apply(this, arguments), m = PW.member(id);
        if (!m || !m.piiMasked || S.who.role !== '대표') return r;
        var bodies = root.document.querySelectorAll('.modal__body'), body = bodies[bodies.length - 1]; if (!body || body.querySelector('[data-pii-reveal]')) return r;
        var bar = root.document.createElement('div'); bar.className = 'btnrow'; bar.style.margin = '0 0 8px';
        bar.innerHTML = '<button type="button" class="btn" data-pii-reveal>개인정보 보기</button> <span class="muted" data-pii-note>휴대폰·통관부호·주소는 가린 값입니다. 누르면 원래 값을 띄우고 열람 기록을 남깁니다.</span>';
        body.insertBefore(bar, body.firstChild);
        bar.querySelector('[data-pii-reveal]').onclick = function () {
          var btn = this; btn.disabled = true;
          ax('GET', '/api/admin/members/' + encodeURIComponent(id) + '?reveal=1').then(function (j) {
          if (!j.ok) { btn.disabled = false; A.toast(j.why, true); return; }
          var x = j.member, num = function (v) { return String(v || '').replace(/\D/g, ''); }, set = function (n, v) { body.querySelectorAll('[name=' + n + ']').forEach(function (el) { el.value = v; }); };
          set('phone', num(x.phone)); set('pccc', x.pccc || ''); set('addr', x.addr || ''); set('zip', x.zip || ''); set('managerPhone', num(x.managerPhone));
          bar.querySelector('[data-pii-note]').textContent = '원래 값을 띄웠습니다(열람 기록 남김). 창을 닫으면 다시 가린 값으로 보입니다.';
          });
        };
        return r;
      };
      w._pw = 1; return w;
    };
    /* b4: 주소 검색 조건 → 서버에서 그 몫(창 밖 옛 주문·기록)만. 일자 기본값은 주문전체와 같게 6개월 전부터 */
    var FINAL_ST = { OUT_DONE: 1, CANCEL: 1, RET_DONE: 1, REFUND_DONE: 1, EXTRA_PAID: 1, BUY_FINAL: 1, OUT_OLD: 1 };
    var TEXT_KEYS = ['no', 'ivc', 'trk', 'name', 'login', 'box', 'cons', 'prono', 'shop', 'en', 'pname', 'code', 'barcode', 'boxno', 'q', 'kw', 'keyword', 'word'];
    var sixAgo = function () { var f = new Date(); f.setMonth(f.getMonth() - 6); return f.getFullYear() + '-' + ('0' + (f.getMonth() + 1)).slice(-2) + '-' + ('0' + f.getDate()).slice(-2); };
    var autoMore = function (A) {
      if (!S.win || S.who.kind !== 'admin' || !A.params) return;
      var p = A.params() || {}, from = p.from === '-' ? '' : (p.from || ''), to = p.to === '-' ? '' : (p.to || ''), texts = TEXT_KEYS.map(function (k) { return p[k]; }).filter(Boolean);
      if (texts.length) more({ coll: 'orders', q: texts });
      if (p.state && (FINAL_ST[p.state] || /^STOCK_/.test(p.state))) more({ coll: 'orders', from: p.from === undefined ? sixAgo() : from, to: to, status: p.state === 'RET_DONE' ? ['RET_DONE', 'REFUND_DONE'] : /^STOCK_/.test(p.state) || p.state === 'OUT_OLD' ? '' : p.state, archived: p.state === 'OUT_OLD', stock: /^STOCK_/.test(p.state) });
      else if (from && from < S.win.from) more({ coll: '*', from: from, to: to });
    };
    /* b4: 팝업 — 주문번호인데 첫 화면에 없는 주문이면 먼저 받고 엶. 회원이면 연 뒤 그 회원의 옛 기록을 받아, 새로 온 것이 있으면 다시 엶 */
    var memberDone = {};
    var popMore = function (A, orig) {
      var w = function (id) {
        var self = this, args = arguments;
        if (typeof id === 'string' && S.win && S.who.kind === 'admin') {
          if (/^PW\d/.test(id) && idxOf(RAW.orders || [], id) < 0) { more({ coll: 'orders', ids: [id] }).then(function () { orig.apply(self, args); }); return; }
          if ((S.base.members || {})[id] !== undefined && !memberDone[id]) {
            memberDone[id] = 1;
            var r = orig.apply(self, args), bodies = root.document.querySelectorAll('.modal__body'), body = bodies[bodies.length - 1];
            more({ coll: '*', memberId: id }).then(function (n) { if (n && body && body.isConnected && A.closeModal) { A.closeModal(body); orig.apply(self, args); } });
            return r;
          }
        }
        return orig.apply(self, args);
      };
      Object.keys(orig).forEach(function (k) { w[k] = orig[k]; }); w._more = 1; return w;
    };
    /* 관리자권한관리(관리자 계정): 서버 admins 표로(로그인·권한과 같은 자료) — 대표만 */
    var rs = PW.rowSave, rd = PW.rowDelete;
    if (rs) PW.rowSave = function (coll, row) {
      if (coll !== 'admins') return rs.apply(this, arguments);
      row = row || {};
      var j, body = { loginId: row.loginId, name: row.name, role: row.role, centerIds: row.centerIds || [], use: row.use !== false };
      if (!row.id) {
        var pw = root.prompt ? root.prompt('새 관리자 「' + (row.loginId || '') + '」의 첫 비밀번호를 적어 주십시오(빈칸 없이 10자 이상)') : '';
        if (!pw) return { ok: false, why: '첫 비밀번호를 적어야 관리자를 만들 수 있습니다' };
        body.pw = pw; j = sx('POST', '/api/admin/admins', body);
      } else {
        if (row.pwh !== undefined) return { ok: false, why: '비밀번호는 정보수정에서 현재 비밀번호와 함께 바꿉니다' };
        j = sx('PUT', '/api/admin/admins/' + encodeURIComponent(row.id), body);
      }
      if (!j.ok) return { ok: false, why: j.why };
      pullSync(false); emitLocal(); return { ok: true };
    };
    if (rd) PW.rowDelete = function (coll, id) {
      if (coll !== 'admins') return rd.apply(this, arguments);
      var j = sx('DELETE', '/api/admin/admins/' + encodeURIComponent(id), {});
      if (!j.ok) return { ok: false, why: j.why };
      pullSync(false); emitLocal(); return { ok: true };
    };
    /* 작업자 모바일: 서버 로그인 화면을 그 자리에서(관리자 화면으로 보내지 않음). 로그인하면 작업자 이름·담당 센터를 그 계정으로 */
    if (/\/admin\/m\//.test(loc.pathname || '')) {
      if (S.who.kind === 'admin') {
        try { localStorage.setItem('pw_m_worker', S.who.name); if (!localStorage.getItem('pw_m_center') && (S.who.centerIds || []).length) localStorage.setItem('pw_m_center', S.who.centerIds[0]); } catch (e) { /* 없음 */ }
        // 모바일 [로그아웃]: 서버 로그인도 끊음
        root.document.addEventListener('click', function (e) {
          var b = e.target && e.target.closest && e.target.closest('[data-nav="_logout"]'); if (!b) return;
          var c = root.confirm; root.confirm = function (q) { var ok = c.call(root, q); if (ok) ax('POST', '/api/admin/logout', {}, true); root.confirm = c; return ok; };
        }, true);
      } else {
        var d0 = RAW; d0.settings = d0.settings || {}; d0.settings.workers = d0.settings.workers || []; d0.settings.centers = d0.settings.centers || [];
        ['packages', 'orders', 'nodata', 'racks', 'admins', 'members'].forEach(function (k) { if (!Array.isArray(d0[k])) d0[k] = []; });
        snapBase();
        onReady(function () {
          var ov = root.document.createElement('div'); ov.id = 'pwLogin';
          ov.setAttribute('style', 'position:fixed;inset:0;z-index:9999;background:#f4f5f7;display:flex;align-items:center;justify-content:center;padding:16px');
          ov.innerHTML = '<form style="background:#fff;border-radius:12px;padding:24px;width:100%;max-width:360px;box-shadow:0 4px 18px rgba(0,0,0,.08)"><h1 style="font-size:20px;margin:0 0 16px">포스트윙 작업자 로그인 · 仓库登录</h1>' +
            '<label style="display:block;margin:0 0 6px">아이디 · 账号</label><input id="mLoginId" autocomplete="username" style="width:100%;font-size:18px;padding:10px;margin:0 0 12px;box-sizing:border-box">' +
            '<label style="display:block;margin:0 0 6px">비밀번호 · 密码</label><input id="mLoginPw" type="password" autocomplete="current-password" style="width:100%;font-size:18px;padding:10px;margin:0 0 12px;box-sizing:border-box">' +
            '<p id="mLoginErr" style="color:#c62828;min-height:20px;margin:0 0 8px"></p><button type="submit" id="mLoginGo" style="width:100%;font-size:18px;padding:12px;background:#1a56db;color:#fff;border:0;border-radius:8px">로그인 · 登录</button></form>';
          root.document.body.appendChild(ov);
          ov.querySelector('form').onsubmit = function (e) {
            e.preventDefault();
            ax('POST', '/api/admin/login', { loginId: ov.querySelector('#mLoginId').value.trim(), pw: ov.querySelector('#mLoginPw').value }).then(function (j) {
              if (!j.ok) { ov.querySelector('#mLoginErr').textContent = j.mustChange ? '초기 비밀번호입니다. PC 관리자 화면(postwing.co.kr/admin)에서 새 비밀번호를 먼저 정해 주십시오' : (j.why || '로그인하지 못했습니다'); return; }
              try { localStorage.removeItem('pw_admin_out'); localStorage.removeItem('pw_m_center'); } catch (x) { /* 없음 */ }
              loc.reload();
            });
          };
        });
      }
    }
  }

  /* 서버로 아직 못 보낸 저장이 있는데 화면을 떠나려 하면 브라우저가 한 번 묻게(보내던 요청이 끊겨 저장이 사라지는 것 막음) */
  if (root.addEventListener) root.addEventListener('beforeunload', function (e) {
    if (!(S.busy || S.q.length)) return;
    e.preventDefault(); e.returnValue = ''; return '';
  });

  /* 다른 사람이 바꾼 것 받기(b4: 3초마다 "그 뒤 바뀐 건"만. 서버가 기록을 못 주면 전체) — 이 화면이 서버 답을 기다리는 동안은 쉼 */
  var polling = false;
  if (root.setInterval && root.fetch) root.setInterval(function () {
    if (polling || S.depth > 0 || S.busy || S.q.length || pulling || (root.document && root.document.hidden)) return;
    polling = true;
    ax('GET', '/api/pw/changes?scope=' + SCOPE + '&since=' + S.rev).then(function (j) {
      if (!j.ok || S.busy || S.q.length || S.depth > 0 || pulling) return null;
      if (j.full || j.kind !== S.who.kind || (j.id || null) !== (S.who.id || null)) return pull('remote');
      if (j.rev === S.rev) return null;
      /* 12/16 밤샘 시험(모둠 D): 남이 바꾼 것이 '무엇'인지 관리자 화면에 알려 줌 — 새 회원 가입·새 주문만으로 열려 있는 팝업이 전부 잠기던 것을 그 팝업과 관계있는 변경일 때만 잠그게.
         PW.remoteTouched = [{coll, id, isNew, keys:[그 건을 가리키는 글자들]}] | [{k}] */
      PW.remoteTouched = (j.changes || []).map(function (c) {
        if (c.coll) { var r = c.row || {}; return { coll: c.coll, id: String(c.id), isNew: !!c.row && !(S.base[c.coll] && S.base[c.coll][c.id] !== undefined), keys: [c.id, r.loginId, r.box, r.no].filter(Boolean).map(String) }; }
        return { k: c.k || c.order || '' };
      });
      applyChanges(j.changes, false); S.rev = j.rev;
      if ((j.changes || []).length) { PW.changeSource = 'remote'; PW._emit(); }
      return null;
    }).catch(function () { /* 잠깐 끊김: 다음 차례에 다시 */ }).then(function () { polling = false; });
  }, 3000);
})(typeof window !== 'undefined' ? window : globalThis);

/* 접속 통계(관리자 > 통계관리 > 접속 통계): 고객 화면 한 쪽을 열 때 한 번 api.postwing.co.kr/api/visit 로 알림(sendBeacon, 쿠키·로그인 필요 없음).
   예시 자료(localStorage) 모드든 서버 모드든 같게. 관리자·작업자 화면은 보내지 않음. 보내는 것: 쪽 주소(? # 뺌), 들어온 주소(document.referrer), 이 브라우저 방문자 번호(무작위), 화면 폭, 터치 여부.
   postwing.co.kr 밖(개발 PC·시험)에서는 PW.VISIT_URL 을 정했을 때만 보냄 */
(function (root) {
  'use strict';
  try {
    var loc = root.location, doc = root.document, nav = root.navigator;
    if (!loc || !doc || !nav || /^\/admin(\/|$)/.test(loc.pathname || '')) return;
    var url = (root.PW && root.PW.VISIT_URL) || (/^(www\.)?postwing\.co\.kr$/.test(loc.hostname) ? 'https://api.postwing.co.kr/api/visit' : '');
    if (!url || root.__pwVisitSent) return;
    root.__pwVisitSent = 1;
    var vid = '';
    try { vid = root.localStorage.getItem('pw_vid') || ''; if (!/^[A-Za-z0-9_-]{8,40}$/.test(vid)) { vid = (Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).slice(0, 22); root.localStorage.setItem('pw_vid', vid); } } catch (e) { vid = ''; }
    var body = JSON.stringify({ p: loc.pathname || '/', r: String(doc.referrer || '').slice(0, 500), v: vid, sw: (root.screen && root.screen.width) || 0, t: (nav.maxTouchPoints || 0) > 1 ? 1 : 0 });
    var sent = false;
    try { if (nav.sendBeacon) sent = nav.sendBeacon(url, body); } catch (e) { sent = false; }
    if (!sent && root.fetch) root.fetch(url, { method: 'POST', mode: 'no-cors', credentials: 'include', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body: body }).catch(function () { /* 통계는 못 보내도 화면은 그대로 */ });
  } catch (e) { /* 통계는 못 보내도 화면은 그대로 */ }
})(typeof window !== 'undefined' ? window : globalThis);
