/* 받는 곳 주소록 (me.addrBook: {id,label,type,name,phone,zip,addr,memo}) */
(function () {
  'use strict';
  var $ = UI.$, esc = UI.esc;
  var me = PW.me(); if (!me) return;
  $('#side').innerHTML = UI.side();
  var TYPES = { ROCKET: '쿠팡 로켓그로스', NAVER: '네이버 N배송(3PL)', '3PL': '3PL·자사 창고', HOME: '직접 입력 (B2C)' };
  /* 다른 탭이 저장하면 공용 저장소가 다시 읽혀 회원 객체가 새로 만들어진다 — 매번 PW.me() 를 다시 읽는다 */
  function book() { me = PW.me() || me; me.addrBook = me.addrBook || []; return me.addrBook; }

  function render() {
    var b = book();
    if (!b.length) {
      $('#list').innerHTML = '<div class="panel"><div class="empty"><b>저장한 주소가 없습니다</b>자주 보내는 물류센터나 창고를 추가하면 신청서에서 한 번에 불러올 수 있습니다.<br><button class="btn" type="button" id="add2">주소 추가</button></div></div>';
      $('#add2').addEventListener('click', function () { edit(); }); return;
    }
    $('#list').innerHTML = '<div class="table-wrap"><table class="table table--cards"><thead><tr><th>이름</th><th>받는 곳</th><th>받는 사람</th><th>주소</th><th></th></tr></thead><tbody>' +
      b.map(function (a) {
        return '<tr><td data-th="이름"><b>' + esc(a.label || a.name) + '</b></td><td data-th="받는 곳"><span class="chip chip--go">' + esc(TYPES[a.type] || a.type) + '</span></td>' +
          '<td data-th="받는 사람">' + esc(a.name) + (a.nameEn ? ' <span style="color:var(--mute)">' + esc(a.nameEn) + '</span>' : '') + (a.base ? ' <span class="chip chip--done">기본배송지</span>' : '') + '<br><span style="color:var(--mute)">' + esc(a.phone) + (a.ctmsNo ? ' · ' + (a.ctmsKind === 'biz' ? '사업자 ' : '개인 ') + esc(a.ctmsNo) : '') + '</span></td>' +
          '<td data-th="주소" class="wrapc">(' + esc(a.zip) + ') ' + esc(AddrKit.full(a)) + (a.addrEn ? '<br><span style="color:var(--mute)">' + esc([a.detEn, a.addrEn].filter(Boolean).join(', ')) + '</span>' : '') + (a.memo ? '<br><span style="color:var(--mute)">' + esc(a.memo) + '</span>' : '') + '</td>' +
          '<td data-th=""><div class="acts"><button class="btn btn--line btn--xs" type="button" data-edit="' + esc(a.id) + '">고치기</button><button class="btn btn--danger btn--xs" type="button" data-del="' + esc(a.id) + '">삭제</button></div></td></tr>';
      }).join('') + '</tbody></table></div>';
    UI.$$('[data-edit]').forEach(function (x) { x.addEventListener('click', function () { edit(x.dataset.edit); }); });
    UI.$$('[data-del]').forEach(function (x) { x.addEventListener('click', function () { del(x.dataset.del); }); });
  }

  /* 등록·수정·삭제 팝업은 신청서 주소록 팝업과 같은 것(js/addrkit.js)을 씀 */
  function edit(id) {
    var a = id ? book().filter(function (x) { return x.id === id; })[0] : null;
    AddrKit.edit(a || null, render);
  }
  function del(id) { AddrKit.remove(id, function () { me = PW.me(); render(); }); }

  $('#add').addEventListener('click', function () { edit(); });
  render();
  /* 다른 탭에서 바뀐 주소록을 바로 다시 그림(팝업이 열려 있으면 그대로 둠) */
  window.addEventListener('storage', function () { setTimeout(function () { if (!document.querySelector('dialog[open]')) render(); }, 0); });
})();
