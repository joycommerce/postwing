/* 아이디/비밀번호 찾기 (시안: 실제 문자 발송 없음) */
(function () {
  'use strict';
  var $ = UI.$, esc = UI.esc, tab = location.hash === '#pw' ? 'pw' : 'id';
  function mask(s) { s = String(s); return s.length <= 2 ? s.charAt(0) + '*' : s.slice(0, 2) + new Array(s.length - 1).join('*'); }
  function drawForm() {
    $('#res').innerHTML = '';
    $('#f').innerHTML = (tab === 'id'
      ? '<div class="f"><label for="a">성명</label><input id="a" type="text" placeholder="성명"></div>'
      : '<div class="f"><label for="a">아이디</label><input id="a" type="text" placeholder="아이디"></div>') +
      '<div class="f"><label for="p">전화번호</label><input id="p" type="tel" placeholder="전화번호"></div><button class="btn" type="submit" style="width:100%">' + (tab === 'id' ? '아이디 찾기' : '비밀번호 재발급') + '</button>';
    UI.$$('#tabs button').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.t === tab)); });
  }
  UI.$$('#tabs button').forEach(function (b) { b.addEventListener('click', function () { tab = b.dataset.t; drawForm(); }); });
  $('#f').addEventListener('submit', function (e) {
    e.preventDefault();
    var a = $('#a'), p = $('#p'), bad = false;
    UI.fieldError(a, ''); UI.fieldError(p, '');
    if (!a.value.trim()) { UI.fieldError(a, tab === 'id' ? '성명을 적어 주십시오.' : '아이디를 적어 주십시오.'); bad = true; }
    if (!PW.norm(p.value)) { UI.fieldError(p, '전화번호를 적어 주십시오.'); bad = true; }
    if (bad) return;
    var r = tab === 'id' ? PW.findId(a.value.trim(), p.value) : PW.requestPwReset(a.value.trim(), p.value);
    if (!r || !r.ok) { $('#res').innerHTML = '<div class="note note--err"><span>일치하는 회원이 없습니다. ' + (tab === 'id' ? '성명과 전화번호' : '아이디와 전화번호') + '를 다시 확인해 주십시오.</span></div>'; return; }
    $('#res').innerHTML = tab === 'id'
      ? '<div class="note"><span>가입하신 아이디는 <b>' + esc(r.masked) + '</b> 입니다.' + (r.sent ? ' 전체 아이디는 문자로 보냈습니다.' : '') + '</span></div><p style="margin-top:12px"><a class="btn btn--line" href="login.html">로그인</a></p>'
      : '<div class="note"><span>' + (r.sent ? '아이디와 휴대폰 번호가 가입 정보와 같으면, 비밀번호를 다시 설정하는 주소를 문자로 보냈습니다. 10분 안에 열어 주십시오.' : r.mock ? '문자 발송을 준비하고 있습니다. 고객센터로 연락 주시면 비밀번호 다시 설정을 도와 드립니다.' : '문자를 보내지 못했습니다. 수신 설정이나 휴대폰 번호를 확인해 주십시오.') + '</span></div>' + (r.token ? '<p style="margin-top:8px;font-size:13px;color:var(--mute)">시안: 실제 문자는 나가지 않아 아래 단추로 대신 엽니다.</p><p style="margin-top:8px"><a class="btn btn--line" href="find.html?reset=' + encodeURIComponent(r.token) + '#pw">비밀번호 다시 설정</a></p>' : '');
  });
  /* 문자로 받은 주소(find.html?reset=...)로 열면 새 비밀번호 칸 */
  var token = UI.qs('reset');
  if (token) {
    $('#tabs').hidden = true;
    $('#f').innerHTML = '<div class="f"><label for="n1">새 비밀번호</label><input id="n1" type="password" autocomplete="new-password" placeholder="6~20자"></div><div class="f"><label for="n2">새 비밀번호 확인</label><input id="n2" type="password" autocomplete="new-password"></div><button class="btn" type="submit" style="width:100%">비밀번호 바꾸기</button>';
    $('#f').addEventListener('submit', function (e) {
      e.preventDefault(); e.stopImmediatePropagation();
      var n1 = $('#n1'), n2 = $('#n2'); UI.fieldError(n1, ''); UI.fieldError(n2, '');
      if (n1.value !== n2.value) { UI.fieldError(n2, '새 비밀번호와 확인이 다릅니다.'); return; }
      var r = PW.applyPwReset(token, n1.value);
      if (!r.ok) { UI.fieldError(n1, r.why || '바꾸지 못했습니다.'); return; }
      $('#f').innerHTML = ''; $('#res').innerHTML = '<div class="note"><span>비밀번호를 바꿨습니다. 새 비밀번호로 로그인해 주십시오.</span></div><p style="margin-top:12px"><a class="btn btn--line" href="login.html">로그인</a></p>';
    }, true);
  } else drawForm();
})();
