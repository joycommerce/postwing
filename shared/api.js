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
