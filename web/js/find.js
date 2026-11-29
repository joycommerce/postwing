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
    var m = PW.db.members.filter(function (x) { return !x.left && PW.norm(x.phone) === PW.norm(p.value) && (tab === 'id' ? x.name === a.value.trim() : x.loginId === a.value.trim()); })[0];
    if (!m) { $('#res').innerHTML = '<div class="note note--err"><span>일치하는 회원이 없습니다. ' + (tab === 'id' ? '성명과 전화번호' : '아이디와 전화번호') + '를 다시 확인해 주십시오.</span></div>'; return; }
    $('#res').innerHTML = tab === 'id'
      ? '<div class="note"><span>가입하신 아이디는 <b>' + esc(mask(m.loginId)) + '</b> 입니다.</span></div><p style="margin-top:12px"><a class="btn btn--line" href="login.html">로그인</a></p>'
      : '<div class="note"><span>임시 비밀번호를 문자로 보냈습니다. 로그인한 뒤 회원정보 수정에서 바꿔 주십시오.</span></div><p style="margin-top:8px;font-size:13px;color:var(--mute)">시안: 실제 문자는 발송되지 않습니다.</p>';
  });
  drawForm();
})();
