/* 마이페이지 > 신청 현황 */
(function () {
  'use strict';
  if (!PW.me()) return;
  var E = UI.esc, $ = UI.$;
  $('#side').innerHTML = UI.side();

  var DEST = { ROCKET: '쿠팡 로켓그로스', NAVER: '네이버 N배송', '3PL': '3PL·자사 창고', HOME: '직접 수령(택배)' };
  var STAGES = [
    { key: 'ALL', name: '전체', test: function () { return true; } },
    { key: 'TEMP', name: '임시저장', codes: ['TEMP'] },
    { key: 'REQ', name: '접수신청', codes: ['REQ'] },
    { key: 'IN', name: '입고 중', codes: ['IN_PROG', 'IN_DONE', 'PACK'] },
    { key: 'PAY', name: '결제대기', codes: ['PAY_WAIT', 'EXTRA_WAIT', 'BUY_PAY_WAIT'], wait: true },
    { key: 'OUT', name: '출고 준비', codes: ['PAID', 'OUT_READY'] },
    { key: 'DONE', name: '출고완료', codes: ['OUT_DONE', 'EXTRA_PAID'] },
    { key: 'BUY', name: '구매대행', test: function (o) { return o.type === 'buy' || (PW.STATUS_TABLE[o.status] || {}).group === '구매대행'; } },
    { key: 'ERR', name: '오류·취소', test: function (o) { return (PW.STATUS_TABLE[o.status] || {}).group === '오류'; } }
  ];
  var CLOSED = ['TEMP', 'CANCEL', 'OUT_DONE', 'EXTRA_PAID', 'RET_DONE', 'REFUND_DONE'];
  var TRK_OPEN = ['REQ', 'IN_PROG', 'NOT_ARRIVED'];
  var stage = UI.qs('s') || 'ALL';
  if (!STAGES.some(function (s) { return s.key === stage; })) stage = 'ALL';
  var showOld = false;

  $('#dest').insertAdjacentHTML('beforeend', Object.keys(DEST).map(function (k) { return '<option value="' + k + '">' + E(DEST[k]) + '</option>'; }).join(''));

  function inStage(s, o) { return s.codes ? s.codes.indexOf(o.status) >= 0 : s.test(o); }
  function destType(o) { return (o.dest && o.dest.type) || 'HOME'; }
  function itemName(it) { return it.name || it.nameEn || '상품'; }
  function noTracking(o) { return o.type !== 'buy' && TRK_OPEN.indexOf(o.status) >= 0 && o.items.some(function (i) { return !i.tracking && i.state === 'WAIT'; }); }
  function editUrl(o) { return (o.type === 'buy' ? 'buy.html' : 'apply.html') + '?id=' + encodeURIComponent(o.id); }
  function orderUrl(o) { return 'order.html?id=' + encodeURIComponent(o.id); }

  function searched(list) {
    var from = $('#from').value, to = $('#to').value, q = $('#q').value.trim(), d = $('#dest').value;
    var qn = PW.norm(q), ql = q.toLowerCase();
    return list.filter(function (o) {
      var day = o.created.slice(0, 10);
      if (from && day < from) return false;
      if (to && day > to) return false;
      if (d && destType(o) !== d) return false;
      if (!q) return true;
      if (qn && PW.norm(o.id).indexOf(qn) >= 0) return true;
      if (qn && PW.norm(o.krTracking).indexOf(qn) >= 0) return true;
      return o.items.some(function (i) {
        return (qn && PW.norm(i.tracking).indexOf(qn) >= 0) || (itemName(i) + ' ' + (i.nameEn || '')).toLowerCase().indexOf(ql) >= 0;
      });
    });
  }

  function renderStats(me, all) {
    var due = all.reduce(function (s, o) { return s + PW.due(o); }, 0);
    var open = all.filter(function (o) { return CLOSED.indexOf(o.status) < 0; }).length;
    $('#stats').innerHTML = '<div class="stats">' +
      '<div class="stat"><span>사서함 번호</span><b>' + E(me.box) + '</b></div>' +
      '<div class="stat"><a href="deposit.html"><span>예치금</span><b>' + UI.won(me.balance) + '</b></a></div>' +
      '<div class="stat"><a href="pay.html"><span>결제할 금액</span><b>' + UI.won(due) + '</b></a></div>' +
      '<div class="stat"><span>진행 중</span><b>' + open + '건</b></div></div>';
  }

  function isOld(o) { return PW.isOld ? PW.isOld(o) : false; }
  function reasonOf(o) {
    var r = '';
    if (o.status === 'ERR_IN') r = o.items.filter(function (it) { return it.state === 'ERR' && it.errReason; }).map(function (it) { return itemName(it) + ': ' + it.errReason; }).join(' / ');
    else if (o.status === 'HOLD') r = o.holdReason || '';
    else if (o.status === 'CANCEL') r = o.cancelReason || '';
    return r ? ' · 사유: ' + E(r) : '';
  }
  function renderTodo(all) {
    var rows = [];
    all.forEach(function (o) {
      var due = PW.due(o), id = E(o.id);
      if (due > 0) rows.push(['ph-credit-card', '<b>' + UI.won(due) + '</b> 결제를 기다립니다 · ' + id, '<a class="btn btn--xs" href="pay.html?id=' + encodeURIComponent(o.id) + '">결제</a>']);
      else if (o.status === 'TEMP') rows.push(['ph-pencil-simple', '임시 저장한 신청서가 있습니다 · ' + id, '<a class="btn btn--xs btn--line" href="' + editUrl(o) + '">이어 쓰기</a>']);
      else if (['ERR_IN', 'NOT_ARRIVED', 'HOLD'].indexOf(o.status) >= 0) rows.push(['ph-warning', '<b>' + E(PW.STATUS(o.status)) + '</b> 확인이 필요합니다 · ' + id + reasonOf(o), '<a class="btn btn--xs btn--line" href="' + orderUrl(o) + '">내용 보기</a>']);
      else if (o.status === 'CANCEL' && o.cancelReason && !isOld(o)) rows.push(['ph-info', '<b>신청이 취소되었습니다</b> · ' + id + reasonOf(o), '<a class="btn btn--xs btn--line" href="' + orderUrl(o) + '">내용 보기</a>']);
      else if (noTracking(o)) rows.push(['ph-barcode', '송장번호를 아직 넣지 않았습니다 · ' + id, '<a class="btn btn--xs btn--line" href="' + orderUrl(o) + '">송장번호 넣기</a>']);
    });
    var box = $('#todo');
    box.hidden = !rows.length;
    box.innerHTML = rows.map(function (r) {
      return '<div class="note note--warn"><span><i class="ph ' + r[0] + '" aria-hidden="true"></i><span>' + r[1] + '</span></span>' + r[2] + '</div>';
    }).join('');
  }

  function renderFlow(list) {
    $('#flow').innerHTML = STAGES.map(function (s) {
      var n = list.filter(function (o) { return inStage(s, o); }).length;
      return '<button type="button" data-stage="' + s.key + '" aria-pressed="' + (s.key === stage) + '" class="' + (n ? (s.wait ? 'is-wait' : '') : 'is-zero') + '"><span>' + s.name + '</span><b>' + n + '</b></button>';
    }).join('');
  }

  function rowButtons(o) {
    var b = [], due = PW.due(o);
    if (o.status === 'TEMP') b.push('<a class="btn btn--xs btn--line" href="' + editUrl(o) + '">이어 쓰기</a>');
    if (due > 0) b.push('<a class="btn btn--xs" href="pay.html?id=' + encodeURIComponent(o.id) + '">결제</a>');
    if ((o.status === 'TEMP' || o.status === 'REQ') && PW.canMove(o, 'CANCEL')) b.push('<button type="button" class="btn btn--xs btn--danger" data-cancel="' + E(o.id) + '">취소</button>');
    if ((o.status === 'OUT_DONE' || o.status === 'EXTRA_WAIT' || o.status === 'EXTRA_PAID') && o.krTracking) b.push('<a class="btn btn--xs btn--line" href="track.html?q=' + encodeURIComponent(o.id) + '">배송 조회</a>');
    return b.join('');
  }

  function oldTail(nOld) {
    return nOld ? '<div style="text-align:center;margin-top:14px"><button type="button" class="btn btn--sm btn--line" data-old>' + (showOld ? '지난 주문 접기' : '지난 주문 ' + nOld + '건 보기') + '</button></div>' : '';
  }
  function renderList(all, list, nOld) {
    var s = STAGES.filter(function (x) { return x.key === stage; })[0];
    var rows = list.filter(function (o) { return inStage(s, o); });
    if (!all.length) {
      $('#list').innerHTML = '<div class="panel empty"><b>아직 신청한 건이 없습니다</b>배송대행을 신청하면 입고부터 출고까지 여기에 표시됩니다.<br><a class="btn btn--sm" href="apply.html">배송대행 신청</a></div>';
      return;
    }
    if (!rows.length) {
      $('#list').innerHTML = '<div class="panel empty"><b>조건에 맞는 신청이 없습니다</b>단계나 검색 조건을 바꿔 보십시오.<br><button type="button" class="btn btn--sm btn--line" data-reset>조건 지우기</button></div>' + oldTail(nOld);
      return;
    }
    $('#list').innerHTML = '<div class="table-wrap"><table class="table table--cards"><thead><tr><th>주문번호</th><th>받을 곳</th><th>상품</th><th class="num">금액</th><th>상태</th><th></th></tr></thead><tbody>' +
      rows.map(function (o) {
        var due = PW.due(o), first = o.items[0], more = o.items.length - 1;
        var goods = first ? E(itemName(first)) + (more > 0 ? ' 외 ' + more + '건' : '') : '상품 없음';
        var showIn = o.items.length && ['TEMP', 'CANCEL', 'BUY_QUOTE', 'BUY_PAY_WAIT', 'BUY_PAID'].indexOf(o.status) < 0;
        var money = due > 0 ? '<span class="due">' + UI.won(due) + '</span><span class="cell-sub">결제할 금액</span>'
          : o.fees && o.fees.total > 0 ? UI.won(o.fees.total) + '<span class="cell-sub">결제 끝</span>' : '<span class="cell-sub">산정 전</span>';
        var btns = rowButtons(o);
        return '<tr>' +
          '<td data-th="주문번호"><div><a href="' + orderUrl(o) + '">' + E(o.id) + '</a><span class="cell-sub">' + E(o.created.slice(0, 10)) + (o.type === 'buy' ? ' · 구매대행' : '') + '</span></div></td>' +
          '<td data-th="받을 곳"><div>' + E(DEST[destType(o)]) + '<span class="cell-sub">' + E((PW.METHODS[o.methodId] || {}).name || '') + '</span></div></td>' +
          '<td data-th="상품"><div>' + goods + (showIn ? '<span class="cell-sub">입고 ' + PW.arrived(o) + '/' + o.items.length + '</span>' : '') + '</div></td>' +
          '<td data-th="금액" class="num"><div>' + money + '</div></td>' +
          '<td data-th="상태">' + UI.chip(o.status) + '</td>' +
          (btns ? '<td data-th=""><div class="row-btns">' + btns + '</div></td>' : '<td data-th=""></td>') + '</tr>';
      }).join('') + '</tbody></table></div>' + oldTail(nOld);
  }

  function render() {
    var me = PW.me(); if (!me) return;
    var all = PW.myOrders(me.id), act = all.filter(function (o) { return !isOld(o); }), base = showOld ? all : act;
    var nOld = searched(all).length - searched(act).length;
    var list = searched(base);
    renderStats(me, all); renderTodo(all); renderFlow(list); renderList(all, list, nOld);
  }

  function askCancel(id) {
    var o = PW.order(id); if (!o) return;
    var temp = o.status === 'TEMP';
    var m = UI.modal(temp ? '임시 저장한 신청서를 취소할까요?' : '신청을 취소할까요?',
      '<p>' + E(o.id) + ' 건이 신청취소로 바뀝니다.' + (temp ? '' : ' 이미 센터로 보낸 상품이 있으면 주문 문의로 먼저 알려 주십시오.') + '</p>' +
      '<div class="actions"><button type="button" class="btn btn--sm btn--line" data-close>그대로 두기</button><button type="button" class="btn btn--sm btn--danger" id="doCancel">신청 취소</button></div>');
    $('#doCancel', m).addEventListener('click', function () {
      var r = PW.setStatus(id, 'CANCEL', '회원');
      m.close();
      UI.toast(r.ok ? '신청을 취소했습니다' : '취소하지 못했습니다. ' + (r.why || ''));
    });
  }
  $('#flow').addEventListener('click', function (e) {
    var b = e.target.closest('[data-stage]'); if (!b) return;
    stage = b.dataset.stage; render();
  });
  $('#search').addEventListener('input', render);
  $('#list').addEventListener('click', function (e) {
    var c = e.target.closest('[data-cancel]');
    if (e.target.closest('[data-old]')) { showOld = !showOld; render(); }
    else if (c) askCancel(c.dataset.cancel);
    else if (e.target.closest('[data-reset]')) { $('#search').reset(); stage = 'ALL'; render(); }
  });
  PW.on(render);
  render();
})();
