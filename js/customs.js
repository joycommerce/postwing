/* 통관 조회 (시안): 내 출고 주문의 국내 운송장번호로 찾고, 주문 상태에서 단계를 만들어 보여 줌 */
(function () {
  'use strict';
  var me = PW.me(); if (!me) { UI.requireLogin(); return; }
  var $ = UI.$, esc = UI.esc, DONE = ['OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID'];
  var STEPS = ['입항', '통관 접수', '통관 완료', '국내 배송'];
  function mine() { return PW.myOrders(me.id).filter(function (o) { return DONE.indexOf(o.status) >= 0 && o.krTracking; }); }
  /* 추가 통관비용 결제를 기다리면 통관 접수 단계, 아니면 출고된 것이므로 국내 배송 단계 */
  function stage(o) { return o.status === 'EXTRA_WAIT' && (o.charges || []).some(function (c) { return c.type === 'CUSTOMS' && c.state === 'WAIT'; }) ? 1 : 3; }
  function show(o) {
    var s = stage(o);
    var tu = window.PWTrack && PWTrack.url(o.krCarrier, o.krTracking);
    $('#res').innerHTML = '<section class="panel"><h2 class="panel__title">운송장번호 ' + esc(o.krTracking) + (tu ? ' <a class="btn btn--xs btn--red" style="margin-left:10px" href="' + esc(tu) + '" data-pop="pwtrk">국내 운송장 조회</a>' : '') + '</h2>' +
      '<dl class="dl"><dt>신청구분</dt><dd>' + esc(PW.orderKind ? PW.orderKind(o) : '배송대행') + '</dd><dt>주문번호</dt><dd><a href="order.html?id=' + encodeURIComponent(o.id) + '">' + esc(o.id) + '</a></dd>' +
      '<dt>운송방식</dt><dd>' + esc((PW.METHODS[o.methodId] || {}).name || '') + '</dd><dt>수량</dt><dd>' + o.items.reduce(function (s, i) { return s + (+i.qty || 0); }, 0) + '개</dd>' +
      '<dt>금액</dt><dd>¥' + (Math.round(o.items.reduce(function (s, i) { return s + (+i.qty || 0) * (+i.price || 0); }, 0) * 100) / 100).toFixed(2) + '</dd>' +
      '<dt>택배사</dt><dd>' + esc(PW.krCarrierName ? PW.krCarrierName(o.krCarrier) : o.krCarrier || '') + '</dd><dt>출고일</dt><dd>' + esc(o.shippedAt || '') + '</dd></dl>' +
      '<div class="st">' + STEPS.map(function (t, i) { return '<div class="' + (i <= s ? 'on' : '') + '">' + t + '</div>'; }).join('') + '</div>' +
      '<p style="margin:0;font-size:13.5px">' + (s === 3 ? '통관이 끝나 국내 택배로 배송 중입니다.' : '통관 접수 중입니다. 추가 비용이 있으면 결제 관리에서 결제해 주십시오.') + '</p></section>';
  }
  $('#f').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = $('#no').value.replace(/[\s-]/g, '');
    if (!v) { $('#res').innerHTML = '<p class="empty">운송장번호를 입력하십시오.</p>'; $('#no').focus(); return; }
    var o = mine().filter(function (x) { return String(x.krTracking).replace(/[\s-]/g, '') === v; })[0];
    if (!o) { $('#res').innerHTML = '<p class="empty">검색된 운송장번호가 없습니다.</p>'; return; }
    show(o);
  });
  function render() {
    var l = mine();
    $('#list').innerHTML = !l.length ? '<div class="empty"><b>출고완료 주문이 없습니다</b>출고가 끝나면 운송장번호와 함께 이곳에 나타납니다.</div>'
      : '<div class="table-wrap"><table class="table table--cards"><thead><tr><th>주문번호</th><th>택배사</th><th>운송장번호</th><th>출고일</th><th>통관조회</th></tr></thead><tbody>' + l.map(function (o) {
        return '<tr><td data-th="주문번호">' + esc(o.id) + '</td><td data-th="택배사">' + esc(o.krCarrier || '') + '</td><td data-th="운송장번호">' + esc(o.krTracking) + '</td><td data-th="출고일">' + esc((o.shippedAt || '').slice(0, 10)) + '</td><td data-th=""><a href="#" data-o="' + esc(o.id) + '">통관조회</a></td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  $('#list').addEventListener('click', function (e) {
    var a = e.target.closest('[data-o]'); if (!a) return; e.preventDefault();
    var o = PW.order(a.dataset.o); $('#no').value = o.krTracking; show(o); window.scrollTo(0, 0);
  });
  PW.on(render); render();
  /* 주문 목록의 [통관조회] 는 customs.html?q=운송장번호 로 온다: 칸을 채우고 바로 조회 */
  var q0 = (UI.qs('q') || '').trim();
  if (q0) { $('#no').value = q0; var o0 = mine().filter(function (x) { return String(x.krTracking).replace(/[\s-]/g, '') === q0.replace(/[\s-]/g, ''); })[0]; if (o0) show(o0); else $('#res').innerHTML = '<p class="empty">검색된 운송장번호가 없습니다.</p>'; }
})();
