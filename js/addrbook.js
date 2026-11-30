/* 받는 곳 주소록 (me.addrBook: {id,label,type,name,phone,zip,addr,memo}) */
(function () {
  'use strict';
  var $ = UI.$, esc = UI.esc;
  var me = PW.me(); if (!me) return;
  $('#side').innerHTML = UI.side();
  var TYPES = { ROCKET: '쿠팡 로켓그로스', NAVER: '네이버 N배송(3PL)', '3PL': '3PL·자사 창고', HOME: '직접 입력 (B2C)' };
  function book() { me.addrBook = me.addrBook || []; return me.addrBook; }

  function render() {
    var b = book();
    if (!b.length) {
      $('#list').innerHTML = '<div class="panel"><div class="empty"><b>저장한 주소가 없습니다</b>자주 보내는 물류센터나 창고를 추가하면 신청서에서 한 번에 불러올 수 있습니다.<br><button class="btn" type="button" id="add2">주소 추가</button></div></div>';
      $('#add2').addEventListener('click', function () { edit(); }); return;
    }
    $('#list').innerHTML = '<div class="table-wrap"><table class="table table--cards"><thead><tr><th>이름</th><th>받는 곳</th><th>받는 사람</th><th>주소</th><th></th></tr></thead><tbody>' +
      b.map(function (a) {
        return '<tr><td data-th="이름"><b>' + esc(a.label) + '</b></td><td data-th="받는 곳"><span class="chip chip--go">' + esc(TYPES[a.type] || a.type) + '</span></td>' +
          '<td data-th="받는 사람">' + esc(a.name) + '<br><span style="color:var(--mute)">' + esc(a.phone) + '</span></td>' +
          '<td data-th="주소" class="wrapc">(' + esc(a.zip) + ') ' + esc(a.addr) + (a.memo ? '<br><span style="color:var(--mute)">' + esc(a.memo) + '</span>' : '') + '</td>' +
          '<td data-th=""><div class="acts"><button class="btn btn--line btn--xs" type="button" data-edit="' + esc(a.id) + '">고치기</button><button class="btn btn--danger btn--xs" type="button" data-del="' + esc(a.id) + '">삭제</button></div></td></tr>';
      }).join('') + '</tbody></table></div>';
    UI.$$('[data-edit]').forEach(function (x) { x.addEventListener('click', function () { edit(x.dataset.edit); }); });
    UI.$$('[data-del]').forEach(function (x) { x.addEventListener('click', function () { del(x.dataset.del); }); });
  }

  function edit(id) {
    var a = id ? book().filter(function (x) { return x.id === id; })[0] : null;
    a = a || { type: 'ROCKET', label: '', name: '', phone: '', zip: '', addr: '', memo: '' };
    var html = '<form id="af" novalidate><div class="form-grid">' +
      '<div class="f f--12"><span class="label">받는 곳 종류</span><div class="seg">' + ['HOME', 'ROCKET', 'NAVER'].map(function (k) {
        return '<label><input type="radio" name="type" value="' + k + '"' + (a.type === k ? ' checked' : '') + '><span>' + esc(TYPES[k]) + '</span></label>';
      }).join('') + '</div></div>' +
      '<div class="f f--12"><label for="x_label">주소 이름 <span class="req">*</span></label><input type="text" id="x_label" value="' + esc(a.label) + '" placeholder="예: 쿠팡 안성1센터"></div>' +
      '<div class="f"><label for="x_name">받는 사람 <span class="req">*</span></label><input type="text" id="x_name" value="' + esc(a.name) + '"></div>' +
      '<div class="f"><label for="x_phone">연락처 <span class="req">*</span></label><input type="tel" id="x_phone" value="' + esc(a.phone) + '" placeholder="010-0000-0000"></div>' +
      '<div class="f f--4"><label for="x_zip">우편번호 <span class="req">*</span></label><input type="text" id="x_zip" value="' + esc(a.zip) + '" maxlength="5" inputmode="numeric"></div>' +
      '<div class="f f--8"><label for="x_addr">주소 <span class="req">*</span></label><input type="text" id="x_addr" value="' + esc(a.addr) + '"></div>' +
      '<div class="f f--12"><label for="x_memo">메모</label><input type="text" id="x_memo" value="' + esc(a.memo || '') + '" placeholder="입고 시간, 하차 위치 등"></div>' +
      '</div><div class="actions"><button type="button" class="btn btn--line" data-close>취소</button><button type="submit" class="btn">저장</button></div></form>';
    var m = UI.modal(id ? '주소 고치기' : '주소 추가', html), f = $('#af', m);
    function req(fid, test, msg) { var inp = $('#' + fid, m), v = inp.value.trim(), bad = !v ? '필수 항목입니다.' : (test && !test(v) ? msg : ''); UI.fieldError(inp, bad); return !bad; }
    f.addEventListener('submit', function (e) {
      e.preventDefault(); var ok = true; function chk(r) { if (!r) ok = false; }
      chk(req('x_label')); chk(req('x_name'));
      chk(req('x_phone', function (v) { var d = v.replace(/\D/g, ''); return d.length >= 8 && d.length <= 11; }, '연락처를 숫자 8자리에서 11자리로 적어 주십시오.'));
      chk(req('x_zip', function (v) { return /^\d{5}$/.test(v); }, '우편번호는 숫자 5자리입니다.'));
      chk(req('x_addr'));
      if (!ok) { var first = $('[aria-invalid="true"]', m); if (first) first.focus(); return; }
      var rec = a.id ? a : { id: 'ab' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5) };
      rec.type = $('input[name=type]:checked', m).value; rec.label = $('#x_label', m).value.trim(); rec.name = $('#x_name', m).value.trim();
      rec.phone = $('#x_phone', m).value.trim(); rec.zip = $('#x_zip', m).value.trim(); rec.addr = $('#x_addr', m).value.trim(); rec.memo = $('#x_memo', m).value.trim();
      if (!a.id) book().push(rec);
      PW.save(); m.close(); render(); UI.toast(id ? '주소를 고쳤습니다.' : '주소를 추가했습니다.');
    });
  }

  function del(id) {
    var a = book().filter(function (x) { return x.id === id; })[0]; if (!a) return;
    var m = UI.modal('주소 삭제', '<p style="font-size:16px;line-height:1.6"><b>' + esc(a.label) + '</b> 주소를 삭제할까요? 삭제하면 되돌릴 수 없습니다.</p><div class="actions"><button class="btn btn--line" type="button" data-close>취소</button><button class="btn btn--danger" type="button" id="yes">삭제</button></div>');
    $('#yes', m).addEventListener('click', function () {
      me.addrBook = book().filter(function (x) { return x.id !== id; }); PW.save(); m.close(); render(); UI.toast('주소를 삭제했습니다.');
    });
  }

  $('#add').addEventListener('click', function () { edit(); });
  render();
})();
