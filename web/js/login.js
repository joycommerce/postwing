/* 로그인: 아이디로 회원을 찾고 비밀번호를 공용 PW.checkPassword 로 검사한다(비밀번호가 없는 시험 계정은 아무 글이나 통과). 성공하면 ?next 또는 주문 신청 현황으로 */
(function () {
  'use strict';
  var $ = UI.$, f = $('#f'), msg = $('#msg'), SAVE = 'pw_saved_id';

  /* 같은 사이트 안의 상대 주소만 허용 */
  function safeNext(v) {
    if (!v || /^[a-z]+:/i.test(v) || v.indexOf('//') >= 0 || v.indexOf('\\') >= 0 || v.indexOf('..') >= 0 || v.charAt(0) === '/') return '';
    return /^[\w\-]+\.html([?#][^\s]*)?$/i.test(v) ? v : '';
  }
  function go() { location.href = safeNext(UI.qs('next')) || 'mypage.html'; }
  function fail(text) { msg.textContent = text; msg.hidden = false; $('#id').setAttribute('aria-invalid', 'true'); $('#id').focus(); }
  function enter(id, typed, pw) {
    var found = PW.db.members.filter(function (x) { return x.loginId === id || x.id === id; })[0];
    if (found && found.approved === false) { fail('승인되지 않은 계정입니다. 승인 뒤 다시 로그인해 주십시오.'); return; }
    if (found && found.left) { fail('탈퇴를 신청한 계정입니다. 탈퇴를 취소하려면 고객센터로 문의해 주십시오.'); return; }
    var BAD = '아이디 또는 비번이 틀립니다. 다시 확인하거나 회원가입을 해 주십시오.';
    if (found && PW.checkPassword && !PW.checkPassword(found.id, pw)) {
      if (!typed) { $('#id').value = id; msg.textContent = '비밀번호를 바꾼 계정입니다. 비밀번호를 입력해 주십시오.'; msg.hidden = false; $('#pw').focus(); return; }
      fail(BAD); $('#pw').value = ''; return;
    }
    var m = PW.login(id, pw);
    if (!m) {
      /* 서버가 알려 준 까닭(잠김·승인 전·탈퇴)은 그대로 보여 준다 — 잠긴 손님이 맞는 비밀번호를 넣고도 까닭을 모르던 것(12/16 T009) */
      var code = PW.login.code || '';
      fail((code === 'LOCKED' || code === 'NOT_APPROVED' || code === 'LEFT' || code === 'OFFLINE') && PW.login.why ? PW.login.why : BAD); return;
    }
    if (typed) { try { if ($('#saveId').checked) localStorage.setItem(SAVE, id); else localStorage.removeItem(SAVE); } catch (e) { /* 저장소를 못 쓰면 저장 없이 로그인 */ } }
    go();
  }

  f.addEventListener('submit', function (e) {
    e.preventDefault(); msg.hidden = true; $('#id').setAttribute('aria-invalid', 'false');
    var id = $('#id').value.trim();
    if (!id) { fail('아이디를 입력해 주십시오.'); return; }
    if (!$('#pw').value) { msg.textContent = '비밀번호를 입력해 주십시오.'; msg.hidden = false; $('#pw').focus(); return; }
    enter(id, true, $('#pw').value);
  });
  UI.$$('[data-soon]').forEach(function (b) { b.addEventListener('click', function () { UI.toast(b.dataset.soon + '은 시안에서 연결하지 않았습니다. 아이디로 로그인해 주십시오.'); }); });

  var saved = ''; try { saved = localStorage.getItem(SAVE) || ''; } catch (e) { saved = ''; }
  if (saved) { $('#id').value = saved; $('#saveId').checked = true; }

  var TRIAL = [['test1', '개인 회원'], ['test2', '결제대기 있는 회원'], ['mono', '사업자 회원']];
  $('#trial').innerHTML = TRIAL.map(function (t) {
    var m = PW.db.members.filter(function (x) { return x.loginId === t[0]; })[0];
    return '<button type="button" class="btn btn--line btn--sm" data-id="' + UI.esc(t[0]) + '"><span>' + t[1] + (m ? ' · ' + UI.esc(m.name) : '') + '</span><i class="ph ph-arrow-right" aria-hidden="true"></i></button>';
  }).join('');
  UI.$$('#trial button').forEach(function (b) { b.addEventListener('click', function () { enter(b.dataset.id, false); }); });

  if (PW.me()) $('#already').innerHTML = '<div class="note" style="margin-bottom:14px"><span>이미 ' + UI.esc(PW.me().name) + '님으로 로그인되어 있습니다. <a href="mypage.html" style="font-weight:700">주문 신청 현황으로 가기</a></span></div>';
})();
