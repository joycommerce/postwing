/* 예치금 내역: 탭 [적립 신청][환불 신청][사용 내역] */
(function () {
  'use strict';
  var me0 = PW.me(); if (!me0) return;
  var E = UI.esc, $ = UI.$, $$ = UI.$$;
  MY.head('#top', '예치금 내역');
  var KIND = { CHARGE: '예치금 충전', USE: '결제비용 사용', REFUND: '결제비용 취소', ADJ: '관리자 예치금 적립/차감', HOLD: '예치금 환불', WITHDRAW: '예치금 환불' };
  var REQ = { WAIT: '입금대기중', DONE: '적립완료', CANCEL: '신청취소' };
  var RET = { WAIT: '환불 대기', DONE: '환불 완료', REJECT: '거절' };
  var tab = ({ ret: 'ret', use: 'use', pt: 'pt' })[UI.qs('tab')] || 'req';
  var uCrit = { kind: '', from: '', to: '' };

  /* 입금 계좌: settings.banks 중 사용하는 것. 목록이 있는데 전부 사용안함이면 신청할 수 없음 */
  var allBanks = PW.db.settings.banks || [];
  var fakeB = function (t) { return PW.bankFake ? PW.bankFake(t) : false; };
  var banks = allBanks.filter(function (b) { return b.use !== false && b.use !== 'N' && !fakeB(b.no); }).map(function (b) { return { id: b.id || '', text: b.bank + ' ' + b.no + ' ' + b.holder }; });
  var coBank = (PW.db.settings.company || {}).bank || '', noBank = !banks.length && (allBanks.length > 0 || !coBank || fakeB(coBank));
  if (!banks.length && !noBank) banks = [{ id: '', text: PW.db.settings.company.bank }];
  $('#bankSel').innerHTML = noBank ? '<option value="">입금 계좌가 없습니다</option>' : banks.map(function (b, i) { return '<option value="' + i + '">' + E(b.text) + '</option>'; }).join('');
  if (noBank) { $('#bankSel').disabled = true; $('#go').disabled = true; $('#bankSel').parentNode.insertAdjacentHTML('beforeend', '<p class="err" style="color:#C62828;font-size:13px;margin-top:6px">입금 계좌가 없습니다. 고객센터에 문의해 주십시오.</p>'); }
  function bankPick() { return banks[+$('#bankSel').value] || { id: '', text: '' }; }
  $('#who').value = me0.name; $('#payDate').value = PW.today(); $('#rHolder').value = me0.name;
  /* 사용구분 선택지(아름 7종): 글자가 같은 것은 한 번만. 값은 화면에 보이는 사용구분 글자 */
  var KIND7 = ['예치금 충전', '예치금 환불', '결제비용 사용', '결제비용 취소', '관리자 예치금 결제', '관리자 예치금 적립/차감', '구매상품 환불'];
  $('#uKind').insertAdjacentHTML('beforeend', KIND7.map(function (k) { return '<option value="' + E(k) + '">' + E(k) + '</option>'; }).join(''));

  function day(s) { return E(String(s || '').slice(0, 10)); }
  function recent(r) { return r.state === 'WAIT' || !r.doneAt || (Date.now() - new Date(r.doneAt.replace(' ', 'T')).getTime()) / 864e5 <= (PW.HIDE_DAYS || 5); }
  function err(input, text) {
    var box = input.parentNode, old = $('.err', box); if (old) old.remove();
    input.setAttribute('aria-invalid', text ? 'true' : 'false');
    if (text) { var p = document.createElement('p'); p.className = 'err'; p.textContent = text; box.appendChild(p); }
    return !text;
  }

  function render() {
    var me = PW.me(); if (!me) return;
    $$('#tabs [data-tab]').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === tab)); });
    ['req', 'ret', 'use', 'pt'].forEach(function (t) { $('#tab-' + t).hidden = t !== tab; });

    var reqs = PW.db.depositReqs.filter(function (r) { return r.memberId === me.id && recent(r); }).sort(function (a, b) { return (a.state === 'WAIT' ? 0 : 1) - (b.state === 'WAIT' ? 0 : 1) || b.at.localeCompare(a.at); });
    $('#reqTotal').textContent = 'Total : ' + reqs.length;
    $('#reqs').innerHTML = '<div class="dlist"><div class="dlist__h"><span>No</span><span>신청내역</span><span>신청일</span><span>입금일</span><span>상태</span></div>' + (reqs.length ? reqs.map(function (r, i) {
      return '<div class="drow"><div>' + (reqs.length - i) + '</div><div><b class="t">' + E((PW.depositReqView ? PW.depositReqView(r).bankText : r.bank) || (banks[0] || {}).text || '') + '</b><div class="s">입금자명 : ' + E(r.depositor) + ' / 예치금 : <span class="red">' + UI.won(r.amount) + '</span>' +
        ((r.orderIds || []).length ? ' <small style="font-weight:500;color:var(--mute)">주문 ' + r.orderIds.map(E).join(', ') + ' 결제용</small>' : '') + '</div></div>' +
        '<div data-th="신청일">' + day(r.at) + '</div><div data-th="입금일">' + day(r.payDate || (r.state === 'DONE' ? r.doneAt : '')) + '</div>' +
        '<div>' + E(REQ[r.state] || r.state) + (r.state === 'WAIT' ? ' <button type="button" class="xbtn" data-cancel="' + E(r.id) + '" aria-label="예치금 신청 취소">X</button>' : '') + '</div></div>';
    }).join('') : '<div class="empty"><b>신청 내역이 없습니다</b>위에서 예치금액과 입금자명을 적어 신청하면 여기에 나타납니다.</div>') + '</div>';

    var rets = (PW.db.refundReqs || []).filter(function (r) { return r.memberId === me.id && recent(r); }).sort(function (a, b) { return b.at.localeCompare(a.at); });
    $('#retTotal').textContent = 'Total : ' + rets.length;
    $('#rets').innerHTML = '<div class="dlist is-ret"><div class="dlist__h"><span>No</span><span>환불내역</span><span>신청일</span><span>상태</span></div>' + (rets.length ? rets.map(function (r, i) {
      return '<div class="drow"><div>' + (rets.length - i) + '</div><div><b class="t">' + E(r.bank) + ' ' + E(r.account) + '</b><div class="s">예금주 : ' + E(r.holder) + ' / 환불금액 : <span class="red">' + UI.won(r.amount) + '</span>' + (r.memo ? ' <small style="font-weight:500;color:var(--mute)">' + E(r.memo) + '</small>' : '') + '</div></div>' +
        '<div data-th="신청일">' + day(r.at) + '</div><div>' + E(RET[r.state] || r.state) + '</div></div>';
    }).join('') : '<div class="empty"><b>환불 신청 내역이 없습니다</b>보유 예치금 ' + UI.won(me.balance) + ' 안에서 신청할 수 있습니다.</div>') + '</div>';

    var rows = PW.db.ledger.filter(function (l) { var d = l.at.slice(0, 10); return l.memberId === me.id && (!uCrit.kind || (PW.ledgerKindName ? PW.ledgerKindName(l) : KIND[l.kind]) === uCrit.kind || KIND[l.kind] === uCrit.kind) && (!uCrit.from || d >= uCrit.from) && (!uCrit.to || d <= uCrit.to); });
    rows = rows.map(function (l, i) { return { l: l, i: i }; }).sort(function (a, b) { return b.l.at.localeCompare(a.l.at) || b.i - a.i; });
    $('#useTotal').textContent = 'Total : ' + rows.length;
    $('#ledger').innerHTML = '<div class="dlist is-use"><div class="dlist__h"><span>No</span><span>사용내역</span><span>사용구분</span><span>사용일</span><span>사용금액</span><span>잔액</span></div>' + (rows.length ? rows.map(function (x, i) {
      var l = x.l, plus = l.amount >= 0;
      return '<div class="drow"><div>' + (rows.length - i) + '</div><div>' + E(PW.ledgerMemo ? PW.ledgerMemo(l) || l.memo || KIND[l.kind] || l.kind : l.memo || KIND[l.kind] || l.kind) + (l.orderId ? ' - 주문번호 : <a href="order.html?id=' + encodeURIComponent(l.orderId) + '">' + E(l.orderId) + '</a>' : '') + '</div>' +
        '<div>' + E(PW.ledgerKindName ? PW.ledgerKindName(l) : KIND[l.kind] || l.kind) + '</div><div>' + day(l.at) + '</div><div class="' + (plus ? 'amt-plus' : 'amt-minus') + '">' + (plus ? '' : '-') + UI.won(Math.abs(l.amount)) + '</div><div data-th="잔액">' + UI.won(l.balance) + '</div></div>';
    }).join('') : '<div class="empty"><b>사용 내역이 없습니다</b>예치금을 적립하거나 결제에 쓰면 여기에 쌓입니다.</div>') + '</div>';

    /* 포인트 내역(q3 표1-7): 결제 적립·관리자 적립/차감 장부(PW.db.points). 포인트를 결제에 쓰는 길은 공용 결제 함수가 생기면 붙임 */
    var pts = (PW.db.points || []).filter(function (x) { return x.memberId === me.id; }).map(function (x, i) { return { x: x, i: i }; }).sort(function (a, b) { return String(b.x.at).localeCompare(String(a.x.at)) || b.i - a.i; });
    $('#ptTotal').innerHTML = 'Total : ' + pts.length + ' · 보유 포인트 <b id="ptNow">' + Math.round(+me.point || 0).toLocaleString('ko-KR') + 'P</b>';
    $('#points').innerHTML = '<div class="dlist is-use"><div class="dlist__h"><span>No</span><span>내용</span><span>구분</span><span>일자</span><span>포인트</span><span>잔액</span></div>' + (pts.length ? pts.map(function (r, i) {
      var x = r.x, plus = x.amount >= 0;
      return '<div class="drow"><div>' + (pts.length - i) + '</div><div>' + E(x.memo || (plus ? '포인트 적립' : '포인트 차감')) + '</div><div>' + (plus ? '적립' : '차감') + '</div><div>' + day(x.at) + '</div>' +
        '<div class="' + (plus ? 'amt-plus' : 'amt-minus') + '">' + (plus ? '+' : '-') + Math.abs(Math.round(x.amount)).toLocaleString('ko-KR') + 'P</div><div data-th="잔액">' + Math.round(+x.balance || 0).toLocaleString('ko-KR') + 'P</div></div>';
    }).join('') : '<div class="empty"><b>포인트 내역이 없습니다</b>결제하면 회원 등급의 적립률만큼 포인트가 쌓입니다.</div>') + '</div>';
  }

  $('#tabs').addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; render(); } });
  $('#go').addEventListener('click', function () {
    var a = $('#amt'), w = $('#who'), v = Math.round(+a.value || 0);
    var ok = err(a, v > 0 ? '' : '예치금액을 적어 주십시오') & err(w, w.value.trim() ? '' : '입금자명을 적어 주십시오');
    if (!ok) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test($('#payDate').value)) { UI.toast('입금일을 확인해주십시오.'); $('#payDate').focus(); return; }
    var m = UI.modal('예치금 신청', '<p>' + UI.won(v) + ' 예치금을 신청하시겠습니까?<br>입금계좌 : ' + E(bankPick().text) + '</p><div class="actions"><button type="button" class="btn btn--sm btn--line" data-close>닫기</button><button type="button" class="btn btn--sm" id="goOk">예치금 신청</button></div>');
    $('#goOk', m).addEventListener('click', function () {
      var bk = bankPick(), r = PW.requestDeposit(me0.id, v, w.value.trim(), [], { payDate: $('#payDate').value, bankId: bk.id });
      if (r && !bk.id) { r.bank = bk.text; PW.save(); }   // 계좌 번호표가 없는 옛 설정은 글자로 얹어 둠
      m.close(); a.value = ''; UI.toast(UI.won(v) + ' 예치금을 신청했습니다. 입금이 확인되면 반영됩니다.');
    });
  });
  $('#reqs').addEventListener('click', function (e) {
    var b = e.target.closest('[data-cancel]'); if (!b) return;
    if (!window.confirm('선택 예치금 신청을 취소하시겠습니까?')) return;
    if (PW.cancelDeposit(b.dataset.cancel, '회원')) UI.toast('예치금 신청을 취소했습니다.'); else UI.toast('취소할 수 없는 신청입니다.');
  });
  $('#rGo').addEventListener('click', function () {
    var a = $('#rAmt'), h = $('#rHolder'), b = $('#rBank'), c = $('#rAcct'), v = Math.round(+a.value || 0), me = PW.me();
    var ok = err(a, !(v > 0) ? '환불금액을 적어 주십시오' : v > me.balance ? '환불금액은 보유하신 예치금액(' + UI.won(me.balance) + ') 내로만 가능합니다' : '') & err(h, h.value.trim() ? '' : '예금주를 적어 주십시오') & err(b, b.value.trim() ? '' : '은행명을 적어 주십시오') & err(c, c.value.trim() ? '' : '계좌번호를 적어 주십시오');
    if (!ok) return;
    var m = UI.modal('환불 신청', '<p>' + UI.won(v) + ' 환불을 신청하시겠습니까?<br>' + E(b.value.trim()) + ' ' + E(c.value.trim()) + ' (예금주 ' + E(h.value.trim()) + ')</p><div class="actions"><button type="button" class="btn btn--sm btn--line" data-close>닫기</button><button type="button" class="btn btn--sm" id="rOk">환불 신청</button></div>');
    $('#rOk', m).addEventListener('click', function () {
      var acct = { bank: b.value.trim(), account: c.value.trim(), holder: h.value.trim() }, r;
      if (PW.requestRefund) r = PW.requestRefund(me.id, v, acct);
      else { PW.db.refundReqs = PW.db.refundReqs || []; PW.db.refundReqs.push({ id: 'rf' + Date.now().toString(36), at: PW.now(), memberId: me.id, amount: v, bank: acct.bank, account: acct.account, holder: acct.holder, state: 'WAIT', doneAt: '', memo: '' }); PW.save(); r = { ok: true }; }
      m.close();
      if (!r.ok) { UI.toast('환불을 신청하지 못했습니다. ' + (r.why || '')); return; }
      a.value = ''; b.value = ''; c.value = ''; UI.refreshHeader(); UI.toast(UI.won(v) + ' 환불을 신청했습니다.');
    });
  });
  $('#uSearch').addEventListener('submit', function () { uCrit = { kind: $('#uKind').value, from: $('#uFrom').value, to: $('#uTo').value }; render(); });
  PW.on(render); render();
})();
