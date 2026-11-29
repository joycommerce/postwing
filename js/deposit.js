/* 예치금: 충전 신청 · 신청 목록 · 사용 내역 */
(function () {
  'use strict';
  var me0 = PW.me(); if (!me0) return;
  UI.$('#side').innerHTML = UI.side();
  var KIND = { CHARGE: '충전', USE: '사용', REFUND: '환불', ADJ: '관리자 조정' };
  var REQ = { WAIT: ['wait', '입금 확인 중'], DONE: ['done', '충전 완료'], CANCEL: ['mute', '신청 취소'] };
  var QUICK = [50000, 100000, 300000, 1000000];

  UI.$('#bank').textContent = PW.db.settings.company.bank;
  UI.$('#who').value = me0.name;
  UI.$('#quick').innerHTML = QUICK.map(function (a) { return '<button type="button" class="btn btn--line btn--sm" data-amt="' + a + '">' + (a / 10000) + '만원</button>'; }).join('');

  function render() {
    var me = PW.me();
    UI.$('#bal').textContent = UI.won(me.balance);

    var reqs = PW.db.depositReqs.filter(function (r) { return r.memberId === me.id && r.state === 'WAIT'; }).sort(function (a, b) { return b.at.localeCompare(a.at); });
    UI.$('#reqs').innerHTML = !reqs.length
      ? '<div class="empty"><b>기다리는 신청이 없습니다</b>위에서 충전 금액과 입금자명을 적어 신청하면 이곳에 나타납니다.</div>'
      : '<div class="table-wrap"><table class="table table--cards"><thead><tr><th>신청일</th><th>입금자명</th><th class="num">금액</th><th>상태</th><th></th></tr></thead><tbody>' +
        reqs.map(function (r) {
          var s = REQ[r.state] || ['mute', r.state];
          return '<tr><td data-th="신청일">' + UI.esc(r.at) + '</td><td data-th="입금자명">' + UI.esc(r.depositor) + ((r.orderIds || []).length ? ' <span class="cell-sub">주문 ' + r.orderIds.map(UI.esc).join(', ') + ' 결제용</span>' : '') + '</td><td class="num" data-th="금액">' + UI.won(r.amount) + '</td>' +
            '<td data-th="상태"><span class="chip chip--' + s[0] + '">' + s[1] + '</span></td>' +
            '<td data-th=""><button type="button" class="btn btn--danger btn--xs" data-cancel="' + UI.esc(r.id) + '">신청 취소</button></td></tr>';
        }).join('') + '</tbody></table></div>';

    var rows = PW.db.ledger.filter(function (l) { return l.memberId === me.id; }).sort(function (a, b) { return b.at.localeCompare(a.at); });
    UI.$('#ledger').innerHTML = !rows.length
      ? '<div class="empty"><b>사용 내역이 없습니다</b>충전하거나 예치금으로 결제하면 이곳에 쌓입니다.</div>'
      : '<div class="table-wrap"><table class="table table--cards"><thead><tr><th>날짜</th><th>내용</th><th class="num">금액</th><th class="num">잔액</th><th>관련 주문</th></tr></thead><tbody>' +
        rows.map(function (l) {
          var k = KIND[l.kind] || l.kind, plus = l.amount >= 0;
          return '<tr><td data-th="날짜">' + UI.esc(l.at) + '</td><td data-th="내용">' + UI.esc(k) + (l.memo ? ' · ' + UI.esc(l.memo) : '') + '</td>' +
            '<td class="num ' + (plus ? 'amt-plus' : 'amt-minus') + '" data-th="금액">' + (plus ? '+' : '') + Math.round(l.amount).toLocaleString('ko-KR') + '원</td>' +
            '<td class="num" data-th="잔액">' + UI.won(l.balance) + '</td>' +
            '<td data-th="관련 주문">' + (l.orderId ? '<a href="order.html?id=' + encodeURIComponent(l.orderId) + '">' + UI.esc(l.orderId) + '</a>' : '-') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
  }

  UI.$('#quick').addEventListener('click', function (e) {
    var b = e.target.closest('[data-amt]'); if (!b) return;
    var a = UI.$('#amt'); a.value = b.dataset.amt; UI.fieldError(a, '');
  });
  UI.$('#go').addEventListener('click', function () {
    var a = UI.$('#amt'), w = UI.$('#who'), ok = true;
    var v = Math.round(+a.value || 0);
    if (v < 1000) { UI.fieldError(a, '1,000원 이상의 금액을 적어 주십시오'); ok = false; } else UI.fieldError(a, '');
    if (!w.value.trim()) { UI.fieldError(w, '입금하실 분의 이름을 적어 주십시오'); ok = false; } else UI.fieldError(w, '');
    if (!ok) return;
    PW.requestDeposit(me0.id, v, w.value.trim());
    a.value = '';
    UI.toast(UI.won(v) + ' 충전을 신청했습니다. 입금이 확인되면 반영됩니다.');
  });
  UI.$('#reqs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-cancel]'); if (!b) return;
    if (PW.cancelDeposit(b.dataset.cancel)) UI.toast('충전 신청을 취소했습니다.');
  });
  PW.on(render); render();
})();
