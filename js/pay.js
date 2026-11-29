/* 마이페이지 > 결제하기: pay.html?id=주문번호 (있으면 그 건만 미리 고름) */
(function () {
  'use strict';
  if (!PW.me()) return;
  var E = UI.esc, $ = UI.$, $$ = UI.$$;
  $('#side').innerHTML = UI.side();

  var PAY_NAME = { deposit: '예치금', bank: '무통장 입금', card: '카드' };
  var only = UI.qs('id') || '';
  var picked = null;            // 고른 주문번호 {id:true}. 처음 그릴 때 정함
  var method = 'deposit', depositor = PW.me().name, busy = false, result = null, onlyNote = false;

  /* 무통장 입금 확인을 기다리는 신청(주문이 걸린 것만) */
  function waitReqs(me) { return PW.db.depositReqs.filter(function (r) { return r.memberId === me.id && r.state === 'WAIT' && (r.orderIds || []).length; }).sort(function (a, b) { return b.at.localeCompare(a.at); }); }
  function waitMap(me) { var m = {}; waitReqs(me).forEach(function (r) { r.orderIds.forEach(function (id) { m[id] = r; }); }); return m; }
  function renderWait(me) {
    var reqs = waitReqs(me); if (!reqs.length) return '';
    return '<section class="panel" id="waitBox"><h2 class="panel__title"><span>입금 확인 대기</span><small>입금을 확인하면 결제가 끝납니다</small></h2><dl class="sum">' + reqs.map(function (r) {
      return '<div><dt><b>' + UI.won(r.amount) + '</b> · 입금자 ' + E(r.depositor) + '<span class="cell-sub" style="display:block">' + r.orderIds.map(function (id) { return '<a href="order.html?id=' + encodeURIComponent(id) + '">' + E(id) + '</a>'; }).join(', ') + '</span></dt>' +
        '<dd><button type="button" class="btn btn--danger btn--xs" data-dcancel="' + E(r.id) + '">신청 취소</button></dd></div>';
    }).join('') + '</dl></section>';
  }

  function dueOrders(me) { return PW.myOrders(me.id).filter(function (o) { return PW.due(o) > 0; }).reverse(); }   // 오래된 것부터
  function total(list) { return list.reduce(function (s, o) { return s + (picked[o.id] ? PW.due(o) : 0); }, 0); }
  function pickedList(me) { var w = waitMap(me); return dueOrders(me).filter(function (o) { return picked[o.id] && !w[o.id]; }); }

  function chargeRow(c) {
    var sub = c.calc ? ' <span class="cell-sub">적용 ' + c.calc.applyW + ' ' + E(c.calc.unit) + '</span>' : c.type === 'BUY' ? ' <span class="cell-sub">결제대행 수수료 0% (오픈 특가)</span>' : '';
    return '<div><dt>' + E(PW.CHARGE_TYPE[c.type] || c.type) + sub + '</dt><dd>' + UI.won(c.amount) + '</dd></div>';
  }

  function renderResult() {
    var box = $('#result');
    box.hidden = !result; if (!result) return;
    var r = result, html;
    if (r.ok && r.wait) {
      html = '<div class="note result"><i class="ph ph-hourglass" aria-hidden="true"></i><div><b>입금 확인을 기다리는 중입니다 (' + UI.won(r.amount) + ')</b>' +
        E(PW.db.settings.company.bank) + ' 계좌로 입금자명 ' + E(r.depositor) + ' 으로 보내 주십시오. 입금을 확인하면 결제가 끝납니다.<br>' +
        r.ids.map(function (id) { return '<a href="order.html?id=' + encodeURIComponent(id) + '">' + E(id) + '</a>'; }).join(' · ') + '</div></div>';
    } else if (r.ok) {
      html = '<div class="note result" style="background:#E6F5EC;color:#1B6B3A"><i class="ph ph-check-circle" aria-hidden="true"></i><div><b>' + r.done.length + '건 ' + UI.won(r.amount) + ' 결제를 마쳤습니다 (' + PAY_NAME[r.method] + ')</b>' +
        r.done.map(function (d) { return '<a href="order.html?id=' + encodeURIComponent(d.id) + '">' + E(d.id) + '</a> ' + E(PW.STATUS(d.status)); }).join(' · ') +
        (r.method === 'card' ? '<br>시안에서는 카드 결제창 없이 바로 완료 처리했습니다.' : '') + '</div></div>';
    } else {
      html = '<div class="note note--err result"><i class="ph ph-warning-circle" aria-hidden="true"></i><div><b>결제하지 못했습니다' + (r.done.length ? ' (' + (r.done.length + r.fail.length) + '건 가운데 ' + r.fail.length + '건)' : '') + '</b>' +
        r.fail.map(function (f) { return E(f.id) + ' ' + E(f.why); }).join('<br>') + '</div></div>';
    }
    box.innerHTML = html;
  }

  function renderPay(me, list) {
    var box = $('#pay'), wm = waitMap(me);
    var head = renderWait(me) + (onlyNote ? '<div class="note note--warn" id="onlyNote"><i class="ph ph-info" aria-hidden="true"></i><span>이 주문은 결제할 금액이 없습니다.</span></div>' : '');
    if (!list.length) {
      box.innerHTML = head + '<div class="panel empty"><b>결제할 비용이 없습니다</b>센터에서 무게를 재거나 구매 견적이 나오면 여기에 표시됩니다.<br><a class="btn btn--sm btn--line" href="mypage.html">신청 현황 보기</a></div>';
      return;
    }
    var sum = total(list), n = list.filter(function (o) { return picked[o.id]; }).length, lack = sum - me.balance;
    var byType = {};
    list.forEach(function (o) { if (picked[o.id]) PW.openCharges(o).forEach(function (c) { byType[c.type] = (byType[c.type] || 0) + c.amount; }); });

    var rows = list.map(function (o) {
      var waiting = !!wm[o.id];
      var first = o.items[0], goods = first ? (first.name || first.nameEn || '상품') + (o.items.length > 1 ? ' 외 ' + (o.items.length - 1) + '건' : '') : '';
      return '<label class="due-row"><input type="checkbox" data-pick="' + E(o.id) + '"' + (picked[o.id] && !waiting ? ' checked' : '') + (waiting ? ' disabled' : '') + ' aria-label="' + E(o.id) + ' 고르기">' +
        '<div class="due-row__body"><div class="due-row__head"><span><a href="order.html?id=' + encodeURIComponent(o.id) + '">' + E(o.id) + '</a> <span class="cell-sub" style="font-weight:500">' + E(goods) + '</span></span><span>' + (waiting ? '<span class="chip chip--wait">입금 확인 대기</span> ' : '') + UI.won(PW.due(o)) + '</span></div>' +
        '<dl class="sum">' + PW.openCharges(o).map(chargeRow).join('') + '</dl></div></label>';
    }).join('');

    var methods = [
      ['deposit', '예치금', '잔액 ' + UI.won(me.balance)],
      ['bank', '무통장 입금', '계좌로 보낸 뒤 확인'],
      ['card', '카드', '바로 결제']
    ].map(function (m) {
      return '<label><input type="radio" name="method" value="' + m[0] + '"' + (method === m[0] ? ' checked' : '') + '><span class="pick__box"><b>' + m[1] + '</b><span>' + m[2] + '</span></span></label>';
    }).join('');

    var extra = '';
    if (method === 'deposit' && n && lack > 0) {
      extra = '<div class="note note--warn" id="lack" style="margin-top:16px"><i class="ph ph-warning" aria-hidden="true"></i><span>예치금이 <b>' + UI.won(lack) + '</b> 모자랍니다. <a href="deposit.html"><b>예치금 충전하기</b></a> 또는 다른 결제 수단을 골라 주십시오.</span></div>';
    } else if (method === 'bank') {
      extra = '<div class="bank-box"><dl class="dl"><dt>입금 계좌</dt><dd><b>' + E(PW.db.settings.company.bank) + '</b></dd></dl>' +
        '<div class="form-grid"><div class="f f--8"><label for="depositor">입금자명 <span class="req">*</span></label><div class="with-btn"><input type="text" id="depositor" value="' + E(depositor) + '" autocomplete="off">' +
        '<button type="button" class="btn btn--sm btn--line" id="useName">회원 이름 쓰기</button></div></div></div>' +
        '<div class="note"><i class="ph ph-info" aria-hidden="true"></i><span>입금을 확인하면 결제가 끝납니다. 확인 전까지는 입금 확인 대기로 표시됩니다.</span></div></div>';
    } else if (method === 'card') {
      extra = '<div class="note" style="margin-top:16px"><i class="ph ph-info" aria-hidden="true"></i><span>시안에서는 카드 결제창 없이 바로 완료 처리됩니다.</span></div>';
    }

    var blocked = !n || (method === 'deposit' && lack > 0);
    box.innerHTML = head + '<div class="two-col"><div class="pay-gap">' +
      '<section class="panel"><h2 class="panel__title"><span>결제할 주문</span><small>여러 건을 골라 한 번에 결제할 수 있습니다</small></h2>' + rows + '</section>' +
      '<section class="panel"><h2 class="panel__title"><span>결제 수단</span></h2><div class="pick">' + methods + '</div>' + extra + '</section></div>' +
      '<aside class="panel"><h2 class="panel__title"><span>결제 금액</span><small>' + n + '건</small></h2><dl class="sum">' +
      Object.keys(byType).map(function (t) { return '<div><dt>' + E(PW.CHARGE_TYPE[t] || t) + '</dt><dd>' + UI.won(byType[t]) + '</dd></div>'; }).join('') +
      '<div class="sum__total"><dt>합계</dt><dd id="total">' + UI.won(sum) + '</dd></div></dl>' +
      '<button type="button" class="btn btn--block" id="payBtn" style="margin-top:18px"' + (blocked ? ' disabled' : '') + '>' + (n ? UI.won(sum) + (method === 'bank' ? ' 입금 신청하기' : ' 결제하기') : '결제할 주문을 골라 주십시오') + '</button></aside></div>';
  }

  function renderHistory(me) {
    var list = PW.db.payments.filter(function (p) { return p.memberId === me.id; }).sort(function (a, b) { return b.at.localeCompare(a.at); });
    if (!list.length) { $('#history').innerHTML = ''; return; }
    $('#history').innerHTML = '<section class="panel"><h2 class="panel__title"><span>결제 내역</span></h2><div class="table-wrap"><table class="table table--cards"><thead><tr><th>결제한 때</th><th>주문번호</th><th>비용</th><th>결제 수단</th><th class="num">금액</th></tr></thead><tbody>' +
      list.map(function (p) {
        return '<tr><td data-th="결제한 때">' + E(p.at) + '</td><td data-th="주문번호"><a href="order.html?id=' + encodeURIComponent(p.orderId) + '">' + E(p.orderId) + '</a></td>' +
          '<td data-th="비용">' + E(PW.CHARGE_TYPE[p.type] || p.type) + '</td><td data-th="결제 수단">' + E(PAY_NAME[p.method] || p.method) + (p.depositor ? ' <span class="cell-sub">입금자 ' + E(p.depositor) + '</span>' : '') + '</td>' +
          '<td data-th="금액" class="num">' + UI.won(p.amount) + '</td></tr>';
      }).join('') + '</tbody></table></div></section>';
  }

  function render() {
    var me = PW.me(); if (!me) return;
    var list = dueOrders(me);
    if (!picked) {
      picked = {};
      var wm0 = waitMap(me);
      if (only) {
        var hit = list.some(function (o) { return o.id === only; });
        onlyNote = !hit;                                  // 낼 돈이 없거나 내 주문이 아님: 아무것도 고르지 않음
        list.forEach(function (o) { picked[o.id] = hit && o.id === only && !wm0[o.id]; });
      } else list.forEach(function (o) { picked[o.id] = !wm0[o.id]; });
    }
    var focusDep = document.activeElement && document.activeElement.id === 'depositor';
    renderResult(); renderPay(me, list); renderHistory(me);
    if (focusDep && $('#depositor')) { var d = $('#depositor'); d.focus(); d.setSelectionRange(d.value.length, d.value.length); }
  }

  function doPay() {
    if (busy) return;
    var me = PW.me(), list = pickedList(me), sum = total(list);
    if (!list.length) return;
    if (method === 'bank') {
      busy = true;
      var req = PW.requestDeposit(me.id, sum, depositor.trim(), list.map(function (o) { return o.id; }));
      list.forEach(function (o) { delete picked[o.id]; });
      result = { ok: true, wait: true, method: 'bank', amount: req.amount, depositor: req.depositor, ids: req.orderIds };
      busy = false; onlyNote = false; render(); UI.refreshHeader();
      $('#result').scrollIntoView({ block: 'center' });
      return;
    }
    if (method === 'deposit' && me.balance < sum) { UI.toast('예치금이 ' + UI.won(sum - me.balance) + ' 모자랍니다'); return; }
    busy = true;
    var done = [], fail = [], paid = 0;
    list.forEach(function (o) {
      var r = PW.pay(o.id, { method: method, actor: '회원' });
      if (r.ok) { paid += r.amount; done.push({ id: o.id }); delete picked[o.id]; }
      else fail.push({ id: o.id, why: r.why || '' });
    });
    done.forEach(function (d) { d.status = PW.order(d.id).status; });
    result = { ok: !fail.length, method: method, amount: paid, done: done, fail: fail };
    if (done.length) onlyNote = false;
    busy = false;
    render();
    UI.refreshHeader();
    $('#result').scrollIntoView({ block: 'center' });
  }

  function confirmPay() {
    var me = PW.me(), list = pickedList(me), sum = total(list);
    if (!list.length) return;
    if (method === 'bank') {
      var dep = $('#depositor');
      if (!depositor.trim()) { UI.fieldError(dep, '입금자명을 적어 주십시오. 통장에 찍히는 이름과 같아야 확인됩니다.'); dep.focus(); return; }
    }
    var m = UI.modal(method === 'bank' ? '입금을 신청할까요?' : '결제할까요?', '<dl class="sum"><div><dt>결제할 주문</dt><dd>' + list.length + '건</dd></div><div><dt>결제 수단</dt><dd>' + PAY_NAME[method] + (method === 'bank' ? ' · 입금자 ' + E(depositor.trim()) : '') + '</dd></div>' +
      (method === 'deposit' ? '<div><dt>결제 뒤 예치금</dt><dd>' + UI.won(me.balance - sum) + '</dd></div>' : '') +
      '<div class="sum__total"><dt>합계</dt><dd>' + UI.won(sum) + '</dd></div></dl>' +
      '<div class="actions"><button type="button" class="btn btn--sm btn--line" data-close>돌아가기</button><button type="button" class="btn btn--sm" id="payGo">' + (method === 'bank' ? '입금 신청하기' : '결제하기') + '</button></div>');
    $('#payGo', m).addEventListener('click', function () { m.close(); doPay(); });
  }

  var box = $('#pay');
  box.addEventListener('change', function (e) {
    var t = e.target;
    if (t.dataset.pick) { picked[t.dataset.pick] = t.checked; render(); }
    else if (t.name === 'method') { method = t.value; render(); var c = $('input[name=method]:checked'); if (c) c.focus(); }
  });
  box.addEventListener('input', function (e) { if (e.target.id === 'depositor') { depositor = e.target.value; UI.fieldError(e.target, ''); } });
  box.addEventListener('click', function (e) {
    if (e.target.closest('#useName')) { depositor = PW.me().name; $('#depositor').value = depositor; UI.fieldError($('#depositor'), ''); }
    else if (e.target.closest('#payBtn')) confirmPay();
    else if (e.target.closest('[data-dcancel]')) {
      var rid = e.target.closest('[data-dcancel]').dataset.dcancel, rq = PW.db.depositReqs.filter(function (x) { return x.id === rid; })[0];
      if (rq) rq.orderIds.forEach(function (id) { picked[id] = true; });      // 취소하면 바로 다시 결제할 수 있게 골라 둠
      if (PW.cancelDeposit(rid)) UI.toast('입금 신청을 취소했습니다');
    }
  });
  PW.on(function () { if (!busy) render(); });
  render();
})();
