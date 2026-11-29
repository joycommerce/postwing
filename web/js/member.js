/* 회원정보 보기·고치기 */
(function () {
  'use strict';
  var $ = UI.$, $$ = UI.$$, esc = UI.esc;
  var me = PW.me(); if (!me) return;
  UI.$('#side').innerHTML = UI.side();
  var SHOPS = ['쿠팡 로켓그로스', '네이버 N배송', '기타'];

  function summary() {
    var g = PW.db.settings.grades.filter(function (x) { return x.no === me.grade; })[0];
    $('#summary').innerHTML = '<dl class="dl">' +
      '<dt>아이디</dt><dd>' + esc(me.loginId) + '</dd>' +
      '<dt>사서함 번호</dt><dd><b>' + esc(me.box) + '</b></dd>' +
      '<dt>회원 구분</dt><dd>' + (me.kind === 'biz' ? '사업자' : '개인') + '</dd>' +
      '<dt>등급</dt><dd>' + esc(g ? g.name : '일반') + (g ? ' <span style="color:var(--mute)">구매대행 수수료 ' + g.buyFee + '%</span>' : '') + '</dd>' +
      '<dt>가입일</dt><dd>' + esc(String(me.joined || '').slice(0, 10)) + '</dd></dl>';
  }

  function render() {
    var biz = me.kind === 'biz', h = '';
    h += '<div class="f"><label for="name">' + (biz ? '상호' : '이름') + ' <span class="req">*</span></label><input type="text" id="name" value="' + esc(me.name) + '"></div>';
    h += '<div class="f"><label for="nameEn">영문 이름 <span class="req">*</span></label><input type="text" id="nameEn" value="' + esc(me.nameEn) + '"></div>';
    if (biz) {
      h += '<div class="f"><label for="bizNo">사업자등록번호 <span class="req">*</span></label><input type="text" id="bizNo" value="' + esc(me.bizNo) + '" placeholder="000-00-00000"></div>';
      h += '<div class="f"><label for="manager">담당자</label><input type="text" id="manager" value="' + esc(me.manager || '') + '"></div>';
    } else {
      h += '<div class="f"><label for="pccc">개인통관고유부호 <span class="req">*</span></label><input type="text" id="pccc" value="' + esc(me.pccc) + '" placeholder="P123456789012"></div>';
    }
    h += '<div class="f"><label for="phone">휴대폰 <span class="req">*</span></label><input type="tel" id="phone" value="' + esc(me.phone) + '"></div>';
    h += '<div class="f"><label for="email">이메일</label><input type="email" id="email" value="' + esc(me.email) + '" placeholder="name@example.com"></div>';
    h += '<div class="f f--4"><label for="zip">우편번호 <span class="req">*</span></label><input type="text" id="zip" value="' + esc(me.zip) + '" maxlength="5"></div>';
    h += '<div class="f f--8"><label for="addr">주소 <span class="req">*</span></label><input type="text" id="addr" value="' + esc(me.addr) + '"></div>';
    h += '<div class="f f--12"><span class="label">주로 쓰는 판매처</span><div class="seg">' + SHOPS.map(function (s) {
      return '<label><input type="checkbox" name="shop" value="' + esc(s) + '"' + ((me.shops || []).indexOf(s) >= 0 ? ' checked' : '') + '><span>' + esc(s) + '</span></label>';
    }).join('') + '</div></div>';
    h += '<div class="f f--12"><label class="check"><input type="checkbox" id="smsOk"' + (me.smsOk === false ? '' : ' checked') + '><span>입고·출고·결제 알림을 문자로 받습니다</span></label></div>';
    $('#fields').innerHTML = h;
  }

  function req(id, test, msg) {
    var inp = $('#' + id), v = inp.value.trim(), bad = !v ? '필수 항목입니다.' : (test && !test(v) ? msg : '');
    UI.fieldError(inp, bad); return !bad;
  }
  $('#f').addEventListener('submit', function (e) {
    e.preventDefault();
    var ok = true; function chk(r) { if (!r) ok = false; }
    chk(req('name'));
    chk(req('nameEn', function (v) { return /^[A-Za-z][A-Za-z .'-]*$/.test(v); }, '영문 이름은 영문자로 적어 주십시오.'));
    if (me.kind === 'biz') chk(req('bizNo', function (v) { return /^\d{3}-\d{2}-\d{5}$/.test(v); }, '사업자등록번호는 000-00-00000 모양으로 적어 주십시오.'));
    else chk(req('pccc', function (v) { return /^P\d{12}$/i.test(v); }, '개인통관고유부호는 P와 숫자 12자리입니다.'));
    chk(req('phone', function (v) { var d = v.replace(/\D/g, ''); return d.length >= 9 && d.length <= 11; }, '휴대폰 번호를 숫자 9자리에서 11자리로 적어 주십시오.'));
    var em = $('#email'), ev = em.value.trim(), eb = ev && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ev) ? '이메일 주소 모양이 맞지 않습니다.' : '';
    UI.fieldError(em, eb); if (eb) ok = false;
    chk(req('zip', function (v) { return /^\d{5}$/.test(v); }, '우편번호는 숫자 5자리입니다.'));
    chk(req('addr'));
    if (!ok) { var first = $('[aria-invalid="true"]', $('#f')); if (first) first.focus(); return; }
    me.name = $('#name').value.trim(); me.nameEn = $('#nameEn').value.trim().toUpperCase();
    if (me.kind === 'biz') { me.bizNo = $('#bizNo').value.trim(); me.manager = $('#manager').value.trim(); }
    else me.pccc = $('#pccc').value.trim().toUpperCase();
    me.phone = $('#phone').value.trim(); me.email = ev; me.zip = $('#zip').value.trim(); me.addr = $('#addr').value.trim();
    me.shops = $$('input[name=shop]:checked').map(function (c) { return c.value; });
    me.smsOk = $('#smsOk').checked;
    PW.save(); UI.toast('회원정보를 저장했습니다.');
  });

  summary(); render();
})();
