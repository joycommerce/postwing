/* 쿠팡로켓/N배송: 로켓그로스 직출고 · N배송 직출고 이용 방법. 탭 2개, 주소의 #rocket / #nbae 로 바로 열림. 요금·한도 숫자는 쓰지 않음 */
(function () {
  'use strict';
  var $ = UI.$, esc = UI.esc;

  function steps(list) { return '<ol class="g-steps">' + list.map(function (s) { return '<li><h3>' + s[0] + '</h3><p>' + s[1] + '</p></li>'; }).join('') + '</ol>'; }
  function cards(list) { return '<div class="g-cards">' + list.map(function (c) { return '<div class="g-card"><i class="ph ph-' + c[0] + '" aria-hidden="true"></i><h3>' + c[1] + '</h3><p>' + c[2] + '</p></div>'; }).join('') + '</div>'; }
  function flow(tag, nodes, us) { return '<div class="g-cmp__row' + (us ? ' g-cmp__row--us' : '') + '"><span class="g-cmp__tag">' + tag + '</span>' + nodes.map(function (n) { return '<span class="n">' + n + '</span>'; }).join('<i class="ph ph-caret-right" aria-hidden="true"></i>') + '</div>'; }
  /* 국내 배송 방식별 박스 기준(공용 PW.BOX_LIMIT 에서 읽음) */
  function boxTable(rows) {
    return '<h2 class="g-h">국내 배송 방식과 박스 기준</h2>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th style="text-align:left">국내 배송 방식</th><th style="text-align:left">박스 기준 (한 박스)</th><th style="text-align:left">쓰는 때</th></tr></thead><tbody>' +
      rows.map(function (r) {
        var l = (PW.BOX_LIMIT || {})[r[0]];
        return '<tr><td style="text-align:left"><b>' + esc(PW.domesticLabel ? PW.domesticLabel(r[0]) : r[0]) + '</b></td><td style="text-align:left">' + (l ? '세 변 합 ' + l.sum.toLocaleString('ko-KR') + 'mm 미만 · ' + l.weight + 'kg 미만' : '기준 없음') + '</td><td style="text-align:left">' + r[1] + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p style="font-size:13.5px;color:var(--mute);margin-top:8px">포장한 박스가 기준을 넘으면 주문 상세에 알려 드리며, 방식을 바꾸거나 박스를 나눠 포장합니다.</p>';
  }
  var NOTE = '<div class="note" style="margin-top:20px"><i class="ph ph-info" aria-hidden="true"></i><span>직출고는 사업자 통관이 필요합니다. 입고 기준은 채널에서 바뀔 수 있어, 신청 전에 담당자가 최신 기준을 확인해 안내합니다.</span></div>';

  var TABS = [
    { id: 'rocket', name: '로켓그로스 직출고 이용 방법', intro: '통관을 마친 상품에 쿠팡 바코드를 붙여, 국내 창고를 거치지 않고 쿠팡 로켓그로스 물류센터로 바로 넣습니다.',
      html: function () {
        return '<div class="g-cmp">' +
          flow('일반 배대지', ['중국 창고', '보세창고', '국내 창고', '재포장', '쿠팡 물류센터']) +
          flow('포스트윙', ['중국 창고', '보세창고에서 바코드 작업', '쿠팡 물류센터'], true) + '</div>' +
          '<h2 class="g-h">진행 순서</h2>' +
          steps([
            ['쿠팡 윙에서 입고 준비', '로켓그로스에 넣을 상품을 등록하고 상품 바코드 파일을 받습니다. 입고 예약이 필요하면 예약일과 물류센터를 정합니다.'],
            ['배송대행 신청', '신청서의 받을 곳에서 <b>쿠팡 로켓그로스</b>를 고르고 바코드 파일, 입고 예약일, 물류센터 이름을 넣습니다.'],
            ['중국 창고 입고·검수', '상품이 중국 창고에 도착하면 수량과 상태를 확인합니다.'],
            ['보세창고에서 바코드 작업', '통관이 끝난 상품에 쿠팡 바코드를 붙이고, 쿠팡 입고 기준에 맞춰 박스를 포장합니다.'],
            ['쿠팡 물류센터 입고', '고른 국내 배송 방식으로 예약한 물류센터에 넣습니다. 진행은 <a href="mypage.html">주문 신청 현황</a>에서 확인합니다.']
          ]) +
          '<h2 class="g-h">준비물</h2>' +
          cards([
            ['barcode', '쿠팡 바코드 파일', '쿠팡 윙에서 받은 상품 바코드 파일을 신청서에 올립니다.'],
            ['calendar-check', '입고 예약일', '입고 예약이 필요한 상품은 예약일을 적습니다.'],
            ['map-pin', '물류센터 이름', '입고할 쿠팡 물류센터 이름을 적습니다.']
          ]) +
          boxTable([['MILKRUN', '쿠팡 밀크런으로 물류센터에 넣을 때'], ['PARCEL', '택배로 물류센터에 직접 보낼 때'], ['TRUCK', '수량이 많아 트럭·용달로 한 번에 넣을 때']]) + NOTE;
      }, next: ['로켓그로스 직출고 신청', 'apply.html', '신청서에서 받을 곳을 쿠팡 로켓그로스로 고르세요.'] },

    { id: 'nbae', name: 'N배송 직출고 이용 방법', intro: '통관을 마친 상품을 네이버 N배송 물류센터 입고 기준에 맞춰 포장해, 국내 창고를 거치지 않고 바로 넣습니다.',
      html: function () {
        return '<div class="g-cmp">' +
          flow('일반 배대지', ['중국 창고', '보세창고', '국내 창고', '재포장', 'N배송 물류센터']) +
          flow('포스트윙', ['중국 창고', '보세창고에서 라벨·포장', 'N배송 물류센터'], true) + '</div>' +
          '<h2 class="g-h">진행 순서</h2>' +
          steps([
            ['스마트스토어에서 입고 준비', 'N배송으로 팔 상품을 정하고, 입고할 물류센터와 입고 일정을 확인합니다.'],
            ['배송대행 신청', '신청서의 받을 곳에서 <b>네이버 N배송</b>을 고릅니다. 필요한 서류는 신청 때 안내해 드립니다.'],
            ['중국 창고 입고·검수', '상품이 중국 창고에 도착하면 수량과 상태를 확인합니다.'],
            ['보세창고에서 라벨·포장', '통관이 끝난 상품에 필요한 라벨을 붙이고, N배송 물류센터 입고 기준에 맞춰 포장합니다.'],
            ['N배송 물류센터 입고', '고른 국내 배송 방식으로 물류센터에 넣습니다. 진행은 <a href="mypage.html">주문 신청 현황</a>에서 확인합니다.']
          ]) +
          '<h2 class="g-h">준비물</h2>' +
          cards([
            ['storefront', '입고할 상품 정보', 'N배송으로 넣을 상품과 수량을 신청서에 적습니다.'],
            ['map-pin', '물류센터·입고 일정', '입고할 N배송 물류센터와 일정을 적습니다.'],
            ['file-text', '입고 서류', '필요한 서류는 신청 때 담당자가 안내해 드립니다.']
          ]) +
          boxTable([['MILKRUN', '네이버 N배송 수거로 물류센터에 넣을 때'], ['PARCEL', '택배로 물류센터에 직접 보낼 때'], ['TRUCK', '수량이 많아 트럭·용달로 한 번에 넣을 때']]) + NOTE;
      }, next: ['N배송 직출고 신청', 'apply.html', '신청서에서 받을 곳을 네이버 N배송으로 고르세요.'] }
  ];

  var tabsEl = $('#g-tabs'), bodyEl = $('#g-body');
  tabsEl.innerHTML = TABS.map(function (t) { return '<a href="#' + t.id + '" role="tab" id="tab-' + t.id + '" aria-controls="panel-' + t.id + '">' + esc(t.name) + '</a>'; }).join('');
  function renderBody() {
    bodyEl.innerHTML = TABS.map(function (t) {
      return '<section class="panel" role="tabpanel" id="panel-' + t.id + '" aria-labelledby="tab-' + t.id + '" hidden>' +
        '<h2 class="panel__title">' + esc(t.name) + '</h2><p class="g-intro">' + esc(t.intro) + '</p>' + t.html() +
        '<div class="g-next"><p>' + esc(t.next[2]) + '</p><a class="btn" href="' + t.next[1] + '">' + esc(t.next[0]) + '</a></div></section>';
    }).join('');
  }
  function show() {
    var id = location.hash.replace('#', '');
    if (!TABS.some(function (t) { return t.id === id; })) id = TABS[0].id;
    TABS.forEach(function (t) {
      var sel = t.id === id, a = $('#tab-' + t.id);
      a.setAttribute('aria-selected', String(sel)); if (sel) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      $('#panel-' + t.id).hidden = !sel;
    });
  }
  renderBody(); show();
  window.addEventListener('hashchange', function () { show(); window.scrollTo(0, 0); });
  PW.on(function () { renderBody(); show(); });
})();
