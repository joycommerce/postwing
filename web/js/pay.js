/* 마이페이지 > 결제 관리: 탭 [비용 결제][결제 내역]. pay.html?id=주문번호 면 그 주문의 비용만 미리 고름 */
(function () {
  'use strict';
  if (!PW.me()) return;
  var E = UI.esc, $ = UI.$, $$ = UI.$$;
  MY.head('#top', '결제 관리');

  var METHOD = { deposit: '예치금 결제', bank: '무통장입금', card: '카드결제' };
  /* 9차(GPT): 서버 모드(실제 운영)는 PG 계약 전이라 카드 결제를 막음 — 화면만 결제완료로 보였다가 서버가 거부하는 일을 없앰 */
  function noCard() { return !!(PW.api && PW.api.enabled && PW.api.enabled()); }
  var only = UI.qs('id') || '';
  var tab = UI.qs('tab') === 'list' ? 'list' : 'pay';
  var picked = null, method = 'bank', dep = 0, depositor = '', busy = false, result = null, onlyNote = false;
  var hCrit = { method: '', from: '', to: '' };
  /* 쿠폰은 결제해야 사용 처리(아름): 이 화면에서 [적용]만 한 쿠폰을 적어 두었다가 줄 체크를 풀거나 결제하지 않고 화면을 떠나면 되돌린다 */
  var pendingCp = {};   // {비용 id: 주문번호}
  function dropCoupon(cid) {
    var oid = pendingCp[cid]; if (!oid) return false; delete pendingCp[cid];
    var o = PW.order(oid), c = o && (o.charges || []).filter(function (x) { return x.id === cid; })[0];
    if (!c || !c.couponId || c.state !== 'WAIT' || c.paidPart || MY.waitMap(PW.me())[oid]) return false;
    return !!(PW.unuseCoupon && PW.unuseCoupon(oid, cid).ok);
  }
  /* 7차: 포인트도 쿠폰처럼 — 이 화면에서 [사용]만 하고 결제하지 않은 채 체크를 풀거나 떠나면 돌려줌(PW.unusePoint) */
  var pendingPt = {};   // {비용 id: 주문번호}
  function dropPoint(cid) {
    var oid = pendingPt[cid]; if (!oid) return false; delete pendingPt[cid];
    var o = PW.order(oid), c = o && (o.charges || []).filter(function (x) { return x.id === cid; })[0];
    if (!c || !(c.pointUsed > 0) || c.state !== 'WAIT' || c.paidPart || MY.waitMap(PW.me())[oid]) return false;
    return !!(PW.unusePoint && PW.unusePoint(oid, cid, '회원').ok);
  }
  window.addEventListener('pagehide', function () { if (!PW.me()) return; Object.keys(pendingPt).forEach(dropPoint); Object.keys(pendingCp).forEach(dropCoupon); });
  /* 할인(쿠폰·포인트) 전 금액 */
  function grossOf(c) { return PW.grossOf(c); }
  function myPoint() { var m = PW.me(); return Math.max(0, Math.floor(+(m && m.point) || 0)); }

  function rest(c) { return c.amount - (c.paidPart || 0); }
  /* 미결제 비용 건 전부: [{o, c, wait}] 오래된 주문부터 */
  function dues(me) {
    var wm = MY.waitMap(me), out = [];
    PW.myOrders(me.id).slice().reverse().forEach(function (o) { PW.openCharges(o).forEach(function (c) { out.push({ o: o, c: c, wait: wm[o.id] || null }); }); });
    return out;
  }
  function sel(list) { return list.filter(function (x) { return picked[x.c.id] && !x.wait; }); }
  function sums(list) {
    var s = sel(list), gross = 0, disc = 0, pt = 0;
    s.forEach(function (x) { gross += rest(x.c) + (x.c.discount || 0) + (+x.c.pointUsed || 0); disc += x.c.discount || 0; pt += +x.c.pointUsed || 0; });
    var sum = gross - disc - pt, me = PW.me(), max = Math.min(sum, Math.max(0, me.balance));
    if (dep > max) dep = max; if (dep < 0 || !dep) dep = 0;
    return { n: s.length, gross: gross, disc: disc, pt: pt, sum: sum, dep: dep, total: sum - dep, max: max };
  }
  function bankObjs() {
    var fk = function (t) { return PW.bankFake ? PW.bankFake(t) : false; }, cb = (PW.db.settings.company || {}).bank || '';
    var b = (PW.db.settings.banks || []).filter(function (x) { return x.use !== false && x.use !== 'N' && !fk(x.no); });
    if (!b.length && (!cb || fk(cb))) return [];   // 실제 계좌가 아직 없음
    return b.length ? b.map(function (x) { return { id: x.id || '', text: x.bank + ' ' + x.no + ' ' + x.holder, no: String(x.no || '') }; }) : [{ id: '', text: PW.db.settings.company.bank, no: (String(PW.db.settings.company.bank || '').match(/\d[\d\- ]{5,}\d/) || [''])[0] }];
  }
  function banks() { return bankObjs().map(function (b) { return b.text; }); }

  /* ---------- 결과 알림 ---------- */
  /* 9차(s8): 화면이 먼저 결제완료로 보였는데 서버가 거부했으면(잔액이 그 사이 줄어든 등) 실패로 바꿔 보임 */
  if (typeof window !== 'undefined') window.addEventListener('pw:denied', function (e) {
    var fn = e.detail && e.detail.fn; if (!result || ['pay', 'payMixed', 'payMany', 'usePoint', 'useCoupon'].indexOf(fn) < 0) return;
    result = { ok: false, done: 0, fail: ['서버에서 결제를 받지 않았습니다: ' + (e.detail.why || '다시 시도해 주십시오')], ids: [], paid: 0, wait: 0 };
    try { render(); UI.refreshHeader(); } catch (x) { renderResult(); }
  });
  function renderResult() {
    var box = $('#result'); box.hidden = !result; if (!result) return;
    var r = result, h;
    if (!r.ok) h = '<div class="note note--err result"><i class="ph ph-warning-circle" aria-hidden="true"></i><div><b>결제하지 못했습니다' + (r.done ? ' (' + (r.done + r.fail.length) + '건 가운데 ' + r.fail.length + '건)' : '') + '</b>' + r.fail.map(E).join('<br>') + '</div></div>';
    else if (r.wait > 0) h = '<div class="note result"><i class="ph ph-hourglass" aria-hidden="true"></i><div><b>입금대기중입니다 (' + UI.won(r.wait) + ')</b>' +
      (r.paid ? '예치금 ' + UI.won(r.paid) + ' 은 바로 사용했습니다. ' : '') + E(banks()[0]) + ' 계좌로 입금자명 ' + E(r.depositor) + ' 으로 보내 주십시오. 입금을 확인하면 결제가 끝납니다. 취소는 결제 내역에서 할 수 있습니다.</div></div>';
    else h = '<div class="note result" style="background:#E6F5EC;color:#1B6B3A"><i class="ph ph-check-circle" aria-hidden="true"></i><div><b>' + r.done + '건 ' + UI.won(r.paid) + ' 결제완료 (' + (r.mix && r.method === 'card' ? '예치금 + 카드결제' : E(METHOD[r.method])) + ')</b>' +
      r.ids.map(function (id) { return '<a href="order.html?id=' + encodeURIComponent(id) + '">' + E(id) + '</a> ' + E(UI.stName(PW.order(id).status, PW.order(id))); }).join(' · ') + (r.method === 'card' ? '<br>시안에서는 카드 결제창 없이 바로 완료 처리했습니다.' : '') + '</div></div>';
    box.innerHTML = h;
  }

  /* ---------- 비용 결제 ---------- */
  /* 적용 상세: 부피(가로×세로×높이)·중량·적용 무게 — 상세보기 단추 아래 */
  function weight(x) {
    var c = x.c.calc; if (!c) return '';
    var f = function (n) { return Math.round((+n || 0) * 100) / 100; };
    var dims = (x.o.boxes || []).filter(function (b) { return b.l || b.wd || b.h; }).map(function (b) { return f(b.l) + ' x ' + f(b.wd) + ' x ' + f(b.h); });
    return '<div class="crow__w"><i class="ph ph-cube" aria-hidden="true"></i><div>' + (dims.length ? '<span>부피 : ' + E(dims.join(', ')) + '</span>' : '') +
      '<span>중량 : ' + f(c.realW) + 'kg</span><span>적용 : ' + f(c.applyW) + E(c.unit || 'kg') + '</span></div></div>';
  }
  function couponLine(x) {
    var c = x.c;
    var cpn = c.couponId && PW.myCoupons ? PW.myCoupons(PW.me().id).filter(function (k) { return k.id === c.couponId; })[0] : null;
    if (c.couponId) return '<div class="crow__cp"><span class="cp-chip">' + E(cpn ? String(cpn.name || '').replace(/\s*쿠폰\s*$/, '') + ' 쿠폰 : ' : '') + '할인 ' + UI.won(c.discount) + ' / 할인후 결제금액 : ' + UI.won(c.amount) + (x.wait || c.paidPart ? '' : ' <button type="button" data-uncoupon="' + E(x.o.id) + '|' + E(c.id) + '" aria-label="쿠폰 적용 취소">×</button>') + '</span></div>';
    if (['SHIP', 'EXTRA', 'CUSTOMS'].indexOf(c.type) < 0 || x.wait || c.paidPart) return '';   // 9차(s7): 공용 useCoupon 과 같은 범위(배송 관련 비용)
    return '<div class="crow__cp"><button type="button" class="btn btn--xs btn--red" data-coupon="' + E(x.o.id) + '|' + E(c.id) + '"><i class="ph ph-tag" aria-hidden="true"></i> 배송비용 쿠폰</button></div>';
  }
  /* 7차: 줄마다 포인트 사용 — 쓸 수 있는 포인트가 0 이면 칸을 숨김(PW.pointUsable) */
  function pointLine(x) {
    var c = x.c, o = x.o;
    if (c.pointUsed > 0) return '<div class="crow__cp"><span class="cp-chip pt-chip">포인트 사용 : ' + Math.round(c.pointUsed).toLocaleString('ko-KR') + 'P / 사용후 결제금액 : ' + UI.won(c.amount) + (x.wait || c.paidPart ? '' : ' <button type="button" data-unpoint="' + E(o.id) + '|' + E(c.id) + '" aria-label="포인트 사용 취소">×</button>') + '</span></div>';
    if (x.wait || c.paidPart || !PW.pointUsable) return '';
    var can = Math.floor(PW.pointUsable(PW.me().id, o.id, c.id));
    if (!(can >= (PW.POINT_MIN || 1))) return '';
    return '<div class="crow__cp pt-use"><label>포인트 <input type="number" min="' + (PW.POINT_MIN || 1) + '" max="' + can + '" step="1" inputmode="numeric" data-ptin="' + E(c.id) + '" placeholder="최대 ' + can.toLocaleString('ko-KR') + '" aria-label="' + E(o.id) + ' 사용할 포인트"></label>' +
      '<button type="button" class="btn btn--xs btn--ink" data-ptgo="' + E(o.id) + '|' + E(c.id) + '">사용</button><button type="button" class="btn btn--xs btn--gray" data-ptall="' + E(o.id) + '|' + E(c.id) + '|' + can + '">전액 사용</button><small style="color:var(--mute)">보유 ' + myPoint().toLocaleString('ko-KR') + 'P</small></div>';
  }
  function applyPoint(oid, cid, v) {
    var r = PW.usePoint(PW.me().id, oid, cid, v, '회원');
    if (!r.ok) { UI.toast(r.why); return; }
    pendingPt[cid] = oid; picked[cid] = true;
    UI.toast('포인트 ' + r.used.toLocaleString('ko-KR') + 'P 를 썼습니다. 결제할 금액 ' + UI.won(r.amount) + (r.free ? ' — 결제하기를 누르면 바로 결제완료됩니다' : ''));
    UI.refreshHeader();
  }
  function summaryHtml(s) {
    return '<div><span>결제금액</span><b>' + UI.won(s.gross) + '</b></div><div><span>쿠폰할인</span><b>' + UI.won(s.disc) + '</b></div>' + (s.pt || myPoint() ? '<div><span>포인트 사용</span><b>' + Math.round(s.pt).toLocaleString('ko-KR') + 'P</b></div>' : '') + '<div><span>예치금 사용</span><b>' + UI.won(s.dep) + '</b></div><div class="is-total"><span>Total</span><b id="total">' + UI.won(s.total) + '</b></div>';
  }
  function renderPay(me, list) {
    var box = $('#pay'), s = sums(list);
    var head = onlyNote ? '<div class="note note--warn" id="onlyNote" style="margin-bottom:12px"><i class="ph ph-info" aria-hidden="true"></i><span>이 주문은 결제할 금액이 없습니다.</span></div>' : '';
    if (!list.length) {
      box.innerHTML = head + '<div class="clist"><div class="empty"><b>결제할 비용이 없습니다</b>센터에서 무게를 재거나 구매 견적이 나오면 여기에 표시됩니다.<br><a class="btn btn--sm btn--line" href="mypage.html">주문 신청 현황</a></div></div>';
      return;
    }
    /* 수취인 | 구매가 | 상품 칸 (주문번호 오른쪽) */
    function brief(o) {
      var r = o.receiver || {}, its = o.items || [], yuan = its.reduce(function (t, i) { return t + (+i.qty || 0) * (+i.price || 0); }, 0);
      var who = (r.nameKo || '') + (r.nameEn ? ' (' + r.nameEn + ')' : ''), nm = its.length ? (its[0].name || its[0].nameEn || '상품') + (its.length > 1 ? ' 외 ' + (its.length - 1) + '건' : '') : '';
      return '<div class="cb" data-l="수취인">' + E(who || '-') + '</div><div class="cb" data-l="구매가">' + (its.length ? '¥' + yuan.toFixed(2) : '-') + '</div><div class="cb" data-l="상품">' + E(nm || '-') + '</div>';
    }
    var free = list.filter(function (x) { return !x.wait; });
    var rows = list.map(function (x, i) {
      var c = x.c, o = x.o;
      return '<div class="crow"><label class="crow__ck"><input type="checkbox" data-pick="' + E(c.id) + '"' + (picked[c.id] && !x.wait ? ' checked' : '') + (x.wait ? ' disabled' : '') + ' aria-label="' + E(o.id) + ' ' + E(MY.chargeName(c)) + ' 고르기">' + (i + 1) + '</label>' +
        '<div class="crow__m"><div><div class="crow__t"><span>' + E(MY.chargeName(c)) + '</span><a href="order.html?id=' + encodeURIComponent(o.id) + '">' + E(o.id) + '</a>' + (x.wait ? ' <span class="chip chip--wait" style="margin:0 0 0 6px">입금대기중</span>' : '') + '</div>' + couponLine(x) + pointLine(x) +
        (c.paidPart ? '<div class="crow__cp">예치금으로 먼저 낸 금액 ' + UI.won(c.paidPart) + '</div>' : '') + '</div>' + brief(o) + '</div>' +
        '<div class="crow__date">' + E(String(c.created || o.updated || '').slice(0, 10).replace(/-/g, '.')) + '</div>' +
        '<div class="crow__amt">' + (c.discount || c.pointUsed > 0 ? '<small>' + UI.won(grossOf(c)) + '</small>' : '') + UI.won(rest(c)) + '</div>' +
        '<div><button type="button" class="btn btn--xs btn--gray" data-detail="' + E(o.id) + '|' + E(c.id) + '"><i class="ph ph-eye" aria-hidden="true"></i> 상세보기</button>' + weight(x) + '</div></div>';
    }).join('');
    var allOn = free.length && free.every(function (x) { return picked[x.c.id]; });
    box.innerHTML = head +
      '<div class="bar"><button type="button" class="btn btn--xs btn--ink" data-n="10"><i class="ph ph-eye" aria-hidden="true"></i> 10건 선택</button><button type="button" class="btn btn--xs btn--ink" data-n="50"><i class="ph ph-eye" aria-hidden="true"></i> 50건 선택</button></div>' +
      '<p class="total">Total : ' + list.length + '</p>' +
      '<div class="clist"><div class="clist__h"><label class="crow__ck"><input type="checkbox" id="pickAll"' + (allOn ? ' checked' : '') + '> 전체</label><span class="ch2"><span>구분/주문번호</span><span>수취인</span><span>구매가</span><span>상품</span></span><span>등록일</span><span>결제금액</span><span>적용 상세</span></div>' + rows + '</div>' +
      '<div class="notes"><span>여러 건을 한꺼번에 결제하실 경우에는 해당 건을 모두 클릭해 주시면 됩니다.</span><span>결제대기 건은 모든 포장, 배송비 계측이 마무리된 것이므로 재포장이나 합배송/묶음배송이 불가능합니다.</span></div>' +
      '<div class="paybox"><div class="paybox__l">' +
      '<div class="seg" role="radiogroup" aria-label="결제 수단"><label><input type="radio" name="method" value="bank"' + (method === 'bank' ? ' checked' : '') + '><span>무통장입금</span></label><label' + (noCard() ? ' title="카드 결제는 PG 계약 뒤 열립니다"' : '') + '><input type="radio" name="method" value="card"' + (noCard() ? ' disabled' : method === 'card' ? ' checked' : '') + '><span>카드결제' + (noCard() ? '(준비 중)' : '') + '</span></label></div>' +
      '<div class="bank">입금계좌 : ' + (bankObjs().length ? '' : '준비 중입니다. 고객센터로 문의해 주십시오.') + bankObjs().map(function (b) { var n = b.no.replace(/\D/g, ''); return '<span>' + E(b.text) + '</span>' + (n ? '<button type="button" class="btn btn--xs btn--line" data-copyno="' + E(n) + '"><i class="ph ph-copy" aria-hidden="true"></i> 계좌 복사</button>' : ''); }).join('') + '</div>' +
      '<div class="pay2"><div class="with-btn"><input type="number" id="depUse" min="0" step="100" inputmode="numeric" value="' + s.dep + '" aria-label="예치금 사용액"><button type="button" class="btn btn--sm btn--ink" id="useAll">예치금 전액 사용</button></div>' +
      '<div class="with-btn"><input type="text" id="depositor" value="' + E(depositor) + '" placeholder="입금자명(홍길동 or (주)포스트윙)" aria-label="입금자명" autocomplete="off"><button type="button" class="btn btn--sm btn--ink" id="useName">회원명으로 사용</button></div></div>' +
      '<small style="color:var(--mute)">보유 예치금 ' + UI.won(me.balance) + ' · 예치금 사용액이 결제금액과 같으면 바로 결제완료, 모자라면 나머지는 무통장 입금 확인 뒤 결제가 끝납니다.' + (method === 'card' ? ' 카드결제는 시안에서 결제창 없이 바로 완료 처리됩니다.' : '') + '</small>' +
      '</div><div class="paybox__r" id="sumBox">' + summaryHtml(s) + '</div></div>' +
      '<div class="go"><button type="button" class="btn" id="payBtn">결제하기</button></div>';
  }
  function refreshSum() { var me = PW.me(), s = sums(dues(me)); var b = $('#sumBox'); if (b) b.innerHTML = summaryHtml(s); return s; }

  /* ---------- 결제 내역 ---------- */
  function renderHistory(me) {
    /* 비용 건 하나(+취소 여부)가 한 줄: 결제비용 = 예치금+무통장+카드, 결제금액 = 실제 무통장·카드로 낸 돈 */
    var groups = {}, order = [];
    PW.db.payments.filter(function (p) { return p.memberId === me.id; }).forEach(function (p) {
      var cancel = p.state === 'CANCEL', key = (p.chargeId || p.id) + (cancel ? '|x|' + (p.cancelAt || p.id) : '');   // 9차(s4): 결제취소는 취소한 때마다 한 줄(여러 번 취소한 결제를 한 줄로 합치지 않음)
      var g = groups[key]; if (!g) { g = groups[key] = { chargeId: p.chargeId, orderId: p.orderId, type: p.type, at: p.at, deposit: 0, bank: 0, card: 0, cancel: cancel, depositor: '' }; order.push(key); }
      g[p.method] = (g[p.method] || 0) + (PW.payNet && !cancel ? PW.payNet(p) : p.amount); if (p.at > g.at) g.at = p.at; if (p.method === 'bank' && p.depositor) g.depositor = p.depositor;
    });
    var pays = order.map(function (k) {
      var g = groups[k], o = PW.order(g.orderId), c = o && (o.charges || []).concat(o.voidCharges || []).filter(function (x) { return x.id === g.chargeId; })[0] || {};
      var v = !g.cancel && o && c.id && PW.chargeView ? PW.chargeView(o, c) : null, dep = g.deposit, total = dep + g.bank + g.card, real = g.bank + g.card;
      var mt = v && v.methodText ? v.methodText : [dep > 0 ? '예치금' : '', g.bank > 0 ? '무통장입금' + (g.depositor ? ' [' + g.depositor + ']' : '') : '', g.card > 0 ? '카드' : ''].filter(Boolean).join(' + ');
      var part = !g.cancel && c.state && c.state !== 'PAID';
      return { chargeId: g.chargeId, no: PW.chargeNo && g.chargeId ? PW.chargeNo(g.chargeId) || '' : '', at: g.at, method: dep > 0 && !real ? 'deposit' : g.bank > 0 ? 'bank' : g.card > 0 ? 'card' : 'deposit', has: { deposit: dep > 0, bank: g.bank > 0, card: g.card > 0 }, orderId: g.orderId,
        text: '주문번호: ' + g.orderId + ' (' + MY.chargeName({ type: g.type }) + ' : ' + UI.won(c.id ? grossOf(c) : total) + ')',
        sub: (mt || '결제') + '  /  결제비용 : ' + UI.won(total) + '  /  사용예치금 : ' + UI.won(dep) + '  /  사용쿠폰금액 : ' + UI.won(c.discount || 0) + (c.pointUsed > 0 ? '  /  사용포인트 : ' + Math.round(c.pointUsed).toLocaleString('ko-KR') + 'P' : ''),
        amount: real, state: g.cancel ? '결제취소' : part ? '일부 결제' : '결제완료' };
    });
    /* 입금대기중 무통장 건: 한 번의 결제가 한 줄(아름) — 비용 종류·결제비용·먼저 쓴 예치금·쿠폰을 같이 적고, 예치금분 「일부 결제」 줄은 따로 내지 않는다 */
    var waitCh = {};
    var waits = PW.db.depositReqs.filter(function (r) { return r.memberId === me.id && r.state === 'WAIT' && (r.orderIds || []).length; }).map(function (r) {
      var cs = [], dp = 0, cost = 0, cpn = 0;
      r.orderIds.forEach(function (oid) { var o = PW.order(oid); if (!o) return; (o.charges || []).forEach(function (c) { if (c.state !== 'WAIT' || (r.chargeIds && r.chargeIds.length && r.chargeIds.indexOf(c.id) < 0)) return; cs.push({ o: o, c: c }); waitCh[c.id] = 1; dp += +c.paidPart || 0; cost += +c.amount || 0; cpn += +c.discount || 0; }); });
      var names = cs.map(function (x) { return MY.chargeName(x.c) + ' : ' + UI.won(grossOf(x.c)); }).join(', ');
      return { no: PW.chargeNo ? cs.map(function (x) { return PW.chargeNo(x.c); }).filter(Boolean).join(', ') : '', at: r.at, method: 'bank', has: { bank: true, deposit: dp > 0 }, text: '주문번호: ' + r.orderIds.join(', ') + (names ? ' (' + names + ')' : ''), orderId: r.orderIds[0],
        sub: (dp > 0 ? '예치금 + ' : '') + '무통장입금 [' + r.depositor + ']  /  결제비용 : ' + UI.won(cost || r.amount) + '  /  사용예치금 : ' + UI.won(dp) + '  /  사용쿠폰금액 : ' + UI.won(cpn), amount: r.amount, state: '입금대기중', reqId: r.id, dep: dp };
    });
    pays = pays.filter(function (p) { return !(p.state === '일부 결제' && waitCh[p.chargeId]); });
    /* 7차: 쿠폰·포인트로 0원이 되어 돈 없이 닫힌 비용(c.free)도 한 줄 — 결제 기록(payments)이 없어 위에서 빠짐 */
    PW.myOrders(me.id).forEach(function (o) { (o.charges || []).forEach(function (c) {
      if (!c.free || c.state !== 'PAID') return;
      pays.push({ chargeId: c.id, no: PW.chargeNo ? PW.chargeNo(c.id) || '' : '', at: c.paidAt || o.updated || '', method: 'deposit', has: { deposit: false, bank: false, card: false }, orderId: o.id,
        text: '주문번호: ' + o.id + ' (' + MY.chargeName(c) + ' : ' + UI.won(grossOf(c)) + ')',
        sub: (c.pointUsed > 0 ? (c.discount ? '쿠폰 + 포인트' : '포인트') : '쿠폰') + ' 전액 할인  /  결제비용 : ' + UI.won(0) + '  /  사용쿠폰금액 : ' + UI.won(c.discount || 0) + (c.pointUsed > 0 ? '  /  사용포인트 : ' + Math.round(c.pointUsed).toLocaleString('ko-KR') + 'P' : ''), amount: 0, state: '결제완료' });
    }); });
    var all = waits.concat(pays).sort(function (a, b) { return (b.reqId ? 1 : 0) - (a.reqId ? 1 : 0) || b.at.localeCompare(a.at); });
    var list = all.filter(function (x) { var d = x.at.slice(0, 10); return (!hCrit.method || (x.has ? x.has[hCrit.method] : x.method === hCrit.method)) && (!hCrit.from || d >= hCrit.from) && (!hCrit.to || d <= hCrit.to); });
    $('#history').innerHTML = '<form class="srch" id="hSearch" onsubmit="return false"><select id="hMethod" aria-label="결제수단"><option value="">= 결제수단</option><option value="bank">무통장입금</option><option value="card">신용카드</option><option value="deposit">예치금 결제</option></select>' +
      '<input type="date" id="hFrom" aria-label="시작일" title="시작일" value="' + E(hCrit.from) + '"><input type="date" id="hTo" aria-label="종료일" title="종료일" value="' + E(hCrit.to) + '"><button type="submit" class="btn btn--sm" style="flex:0 0 auto">검색 <i class="ph ph-magnifying-glass" aria-hidden="true"></i></button></form>' +
      '<p class="total">Total : ' + list.length + '</p><div class="clist hlist"><div class="clist__h"><span title="결제번호 — 예치금 내역의 「결제비용 사용 - 번호」와 같은 번호">No</span><span>결제내역</span><span>처리일자</span><span>결제금액</span><span>상태</span></div>' +
      (list.length ? list.map(function (x, i) {
        return '<div class="crow"><div class="crow__ck" data-payno title="결제번호">' + E(x.no || (list.length - i)) + '</div><div><div class="crow__t"><a href="order.html?id=' + encodeURIComponent(x.orderId) + '">' + E(x.text) + '</a></div><div class="hrow__sub">' + E(x.sub) + '</div></div>' +
          '<div class="crow__date">' + E(x.at.slice(0, 10).replace(/-/g, '.')) + '</div><div class="crow__amt">' + UI.won(x.amount) + '</div>' +
          '<div>' + (x.reqId ? '<span class="chip chip--wait">입금대기중</span> <button type="button" class="btn btn--xs btn--danger" data-dcancel="' + E(x.reqId) + '">취소</button>' : E(x.state)) + '</div></div>';
      }).join('') : '<div class="empty"><b>결제 내역이 없습니다</b>비용을 결제하면 여기에 쌓입니다.</div>') + '</div>';
    $('#hMethod').value = hCrit.method;
  }

  function render() {
    var me = PW.me(); if (!me) return;
    var list = dues(me);
    if (!picked) {
      picked = {}; depositor = '';
      var hit = only && list.some(function (x) { return x.o.id === only; });
      onlyNote = !!only && !hit;
      list.forEach(function (x) { picked[x.c.id] = !x.wait && (only ? hit && x.o.id === only : false); });
    }
    var act = document.activeElement && document.activeElement.id;
    $$('#tabs [data-tab]').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === tab)); });
    $('#pay').hidden = tab !== 'pay'; $('#history').hidden = tab !== 'list';
    renderResult(); renderPay(me, list); renderHistory(me);
    if (act === 'depositor' || act === 'depUse') { var d = $('#' + act); if (d) d.focus(); }
  }

  /* ---------- 결제 ---------- */
  function doPay() {
    if (busy) return;
    var me = PW.me(), list = sel(dues(me)), s = sums(dues(me));
    if (!list.length) return;
    busy = true;
    var done = 0, fail = [], paid = 0, wait = 0, ids = [], m = s.dep >= s.sum ? 'deposit' : method, bk = bankObjs()[0] || { id: '' };
    if (m === 'bank' && !bankObjs().length) { UI.toast('무통장 입금 계좌가 아직 준비되지 않았습니다. 고객센터로 문의해 주십시오.'); return; }   // 12/16: 자리표시 계좌로 입금 안내가 나가지 않게
    if (m === 'bank' || (m === 'card' && s.dep > 0)) {
      var by = {}, order = []; list.forEach(function (x) { if (!by[x.o.id]) { by[x.o.id] = []; order.push(x.o.id); } by[x.o.id].push(x.c); });
      var left = s.dep;
      order.forEach(function (oid) {
        var need = by[oid].reduce(function (a, c) { return a + rest(c); }, 0), use = Math.min(left, need), r;
        if (PW.payMixed) r = PW.payMixed(oid, by[oid].map(function (c) { return c.id; }), { deposit: use, depositor: depositor.trim(), payDate: PW.today(), bankId: bk.id, rest: m === 'card' ? 'card' : 'bank', actor: '회원' });
        else { PW.requestDeposit(me.id, need, depositor.trim(), [oid], { chargeIds: by[oid].map(function (c) { return c.id; }), payDate: PW.today(), bankId: bk.id }); r = { ok: true, paid: 0, wait: need }; }
        if (r.ok) { left -= Math.min(use, r.paid || 0); paid += r.paid || 0; wait += r.wait || 0; done += by[oid].length; ids.push(oid); by[oid].forEach(function (c) { delete picked[c.id]; }); }
        else fail.push(oid + ' ' + (r.why || ''));
      });
    } else {
      list.forEach(function (x) {
        var r = PW.pay(x.o.id, { method: m, chargeId: x.c.id, actor: '회원' });
        if (r.ok) { paid += r.amount; done++; if (ids.indexOf(x.o.id) < 0) ids.push(x.o.id); delete picked[x.c.id]; }
        else fail.push(x.o.id + ' ' + (r.why || ''));
      });
    }
    Object.keys(pendingPt).forEach(function (cid) { var po = PW.order(pendingPt[cid]), pc = po && (po.charges || []).filter(function (y) { return y.id === cid; })[0]; if (!pc || pc.state === 'PAID' || pc.paidPart || MY.waitMap(me)[pendingPt[cid]]) delete pendingPt[cid]; });
    Object.keys(pendingCp).forEach(function (cid) { if (!picked.hasOwnProperty(cid) || !picked[cid]) { var oo = PW.order(pendingCp[cid]), cc = oo && (oo.charges || []).filter(function (y) { return y.id === cid; })[0]; if (!cc || cc.state === 'PAID' || cc.paidPart || MY.waitMap(me)[pendingCp[cid]]) delete pendingCp[cid]; } });
    if (!fail.length && done) tab = 'list';   // 아름: 결제 뒤 결제내역으로
    result = { ok: !fail.length, mix: s.dep > 0 && s.dep < s.sum, method: m, paid: paid, wait: wait, done: done, fail: fail, ids: ids, depositor: depositor.trim() || me.name };
    dep = 0; onlyNote = false; busy = false;
    render(); UI.refreshHeader();
    $('#result').scrollIntoView({ block: 'center' });
  }
  function confirmPay() {
    var me = PW.me(), all = dues(me), list = sel(all), s = sums(all);
    if (!list.length) { UI.toast('결제할 비용을 선택해 주십시오'); return; }
    var full = s.dep >= s.sum;
    if (!full && method === 'card' && s.dep > 0 && !PW.payMixed) { UI.toast('카드결제는 예치금과 함께 쓸 수 없습니다. 예치금 사용액을 0원 또는 전액으로 해 주십시오'); return; }
    if (!full && method === 'bank' && s.dep > 0 && !PW.payMixed) { UI.toast('예치금은 전액 또는 0원만 쓸 수 있습니다'); return; }
    if (!full && method === 'bank' && !depositor.trim()) { var d = $('#depositor'); UI.toast('입금자명을 적어 주십시오. 통장에 찍히는 이름과 같아야 확인됩니다'); d.focus(); return; }
    var name = s.sum === 0 ? '쿠폰·포인트 할인 (0원)' : full ? '예치금 결제' : METHOD[method] + (s.dep > 0 ? ' + 예치금' : '');
    var m = UI.modal('결제하기', '<dl class="sum"><div><dt>결제할 비용</dt><dd>' + list.length + '건</dd></div><div><dt>결제 수단</dt><dd>' + E(name) + (!full && method === 'bank' ? ' · 입금자 ' + E(depositor.trim()) : '') + '</dd></div>' +
      '<div><dt>결제금액</dt><dd>' + UI.won(s.sum) + '</dd></div>' + (s.pt > 0 ? '<div><dt>포인트 사용</dt><dd>' + Math.round(s.pt).toLocaleString('ko-KR') + 'P</dd></div>' : '') + (s.dep > 0 ? '<div><dt>예치금 사용</dt><dd>' + UI.won(s.dep) + ' (결제 뒤 ' + UI.won(me.balance - s.dep) + ')</dd></div>' : '') +
      '<div class="sum__total"><dt>' + (full ? '결제할 금액' : method === 'bank' ? '입금할 금액' : '카드 결제 금액') + '</dt><dd>' + UI.won(full ? s.sum : s.total) + '</dd></div></dl>' +
      '<p style="margin-top:12px">결제하시겠습니까?</p>' +
      '<div class="actions"><button type="button" class="btn btn--sm btn--line" data-close>닫기</button><button type="button" class="btn btn--sm" id="payGo">결제하기</button></div>');
    $('#payGo', m).addEventListener('click', function () { m.close(); doPay(); });
  }
  function couponModal(oid, cid) {
    var me = PW.me(), o = PW.order(oid), c = o && o.charges.filter(function (x) { return x.id === cid; })[0]; if (!c) return;
    var list = PW.myCoupons ? PW.myCoupons(me.id, true) : [];
    var m = UI.modal('배송비용 쿠폰', !list.length ? '<div class="empty"><b>사용가능한 쿠폰이 없습니다</b>쿠폰 내역에서 쿠폰 번호를 등록할 수 있습니다.<br><a class="btn btn--sm btn--line" href="coupon.html">쿠폰 내역</a></div>'
      : '<p class="pop-h">' + E(MY.chargeName(c)) + ' · 주문번호 : ' + E(oid) + ' · ' + UI.won(c.amount) + '</p><p style="font-size:13px;color:var(--mute);margin-bottom:8px">쿠폰을 누르면 바로 적용됩니다.</p><div class="cp-cards">' + list.map(function (cp) {
        var SRC = { ADMIN: '관리자 발급', SIGNUP: '회원가입 쿠폰', EVENT: '이벤트 쿠폰', GRADEUP: '등업 쿠폰', CODE: '쿠폰번호 등록' };
        return '<button type="button" class="cp-card" data-use="' + E(cp.id) + '"><span><b>' + E(String(cp.name || '').replace(/\s*쿠폰\s*$/, '')) + ' 쿠폰</b><small>' + E(SRC[cp.src] || '발급 쿠폰') + (cp.expires ? ' · 유효기간 ' + E(cp.expires) + ' 까지' : '') + ' · ' + E(PW.couponText(cp)) + '</small></span><strong>' + UI.won(PW.couponValue(cp, c.amount)) + '</strong></button>';
      }).join('') + '</div>');
    if (!document.getElementById('cpCardCss')) document.head.insertAdjacentHTML('beforeend', '<style id="cpCardCss">.cp-cards{display:grid;gap:8px}.cp-card{display:flex;justify-content:space-between;align-items:center;gap:12px;width:100%;padding:12px 14px;border:1px solid color-mix(in srgb,var(--ink) 20%,#fff);border-left:4px solid #D32020;background:#fff;font:inherit;text-align:left;cursor:pointer}.cp-card:hover,.cp-card:focus-visible{background:color-mix(in srgb,var(--ink) 5%,#fff)}.cp-card span{min-width:0;display:grid;gap:2px}.cp-card small{color:var(--mute);font-size:12.5px;overflow-wrap:anywhere}.cp-card strong{color:#D32020;font-size:16px;white-space:nowrap}</style>');
    m.addEventListener('click', function (e) {
      var b = e.target.closest('[data-use]'); if (!b) return;
      if (!PW.unuseCoupon) { m.close(); UI.toast('쿠폰 적용은 준비 중입니다'); return; }
      var r = PW.useCoupon(me.id, b.dataset.use, oid, cid); m.close();
      if (r.ok) { pendingCp[cid] = oid; picked[cid] = true; }
      UI.toast(r.ok ? '쿠폰을 적용했습니다 (할인 ' + UI.won(r.discount != null ? r.discount : (PW.order(oid).charges.filter(function (x) { return x.id === cid; })[0] || {}).discount) + ')' : '쿠폰을 적용하지 못했습니다. ' + (r.why || ''));
    });
  }

  /* ---------- 움직임 ---------- */
  $('#tabs').addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (!b) return; tab = b.dataset.tab; render(); });
  var box = $('#pay');
  box.addEventListener('change', function (e) {
    var t = e.target;
    if (t.dataset.pick) { picked[t.dataset.pick] = t.checked; if (!t.checked) { var bp = dropPoint(t.dataset.pick), bc = dropCoupon(t.dataset.pick); if (bp || bc) UI.toast('체크를 풀어 ' + [bc ? '쿠폰 적용' : '', bp ? '포인트 사용' : ''].filter(Boolean).join('·') + '을 되돌렸습니다'); } render(); }
    else if (t.id === 'pickAll') { dues(PW.me()).forEach(function (x) { picked[x.c.id] = t.checked && !x.wait; if (!t.checked) { dropPoint(x.c.id); dropCoupon(x.c.id); } }); render(); }
    else if (t.name === 'method') { method = t.value; render(); }
    else if (t.id === 'depUse') {
      dep = Math.round(+t.value || 0);
      if (dep > Math.max(0, PW.me().balance)) { dep = 0; UI.toast('입력한 예치금이 보유 예치금보다 큽니다.'); }
      var s = refreshSum(); t.value = s.dep;
    }
  });
  box.addEventListener('input', function (e) {
    if (e.target.id === 'depositor') depositor = e.target.value;
    else if (e.target.id === 'depUse') { dep = Math.round(+e.target.value || 0); refreshSum(); }
  });
  box.addEventListener('click', function (e) {
    var cpb = e.target.closest('[data-copyno]');
    if (cpb) { var t = cpb.dataset.copyno, ok = function () { UI.toast && UI.toast('계좌번호를 복사했습니다. (' + t + ')'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, function () { var i = document.createElement('textarea'); i.value = t; document.body.appendChild(i); i.select(); try { document.execCommand('copy'); } catch (x) {} i.remove(); ok(); });
      else { var i2 = document.createElement('textarea'); i2.value = t; document.body.appendChild(i2); i2.select(); try { document.execCommand('copy'); } catch (x) {} i2.remove(); ok(); }
      return; }
    var t = e.target, x;
    if ((x = t.closest('[data-n]'))) { var n = +x.dataset.n, k = 0; dues(PW.me()).forEach(function (y) { picked[y.c.id] = !y.wait && k < n; if (!y.wait) k++; }); render(); }
    else if (t.closest('#useAll')) { var s0 = sums(dues(PW.me())); if (!s0.n) { UI.toast('결제할 비용을 먼저 선택해 주십시오'); return; } dep = s0.max; var s1 = refreshSum(); $('#depUse').value = s1.dep; if (s1.dep < s1.sum) UI.toast('예치금이 ' + UI.won(s1.sum - s1.dep) + ' 모자랍니다. 나머지는 무통장입금으로 결제됩니다'); }
    else if (t.closest('#useName')) { depositor = PW.me().name; $('#depositor').value = depositor; }
    else if (t.closest('#payBtn')) confirmPay();
    else if ((x = t.closest('[data-detail]'))) { var p = x.dataset.detail.split('|'), o = PW.order(p[0]), c = o && o.charges.filter(function (y) { return y.id === p[1]; })[0]; if (c) MY.chargeDetail(o, c); }
    else if ((x = t.closest('[data-coupon]'))) { var q = x.dataset.coupon.split('|'); couponModal(q[0], q[1]); }
    else if ((x = t.closest('[data-ptgo]'))) { var pg = x.dataset.ptgo.split('|'), pin = box.querySelector('[data-ptin="' + pg[1] + '"]'); var pv = Math.floor(+(pin && pin.value) || 0); if (!pv) { UI.toast('사용할 포인트를 적어 주십시오'); if (pin) pin.focus(); return; } applyPoint(pg[0], pg[1], pv); }
    else if ((x = t.closest('[data-ptall]'))) { var pa = x.dataset.ptall.split('|'); applyPoint(pa[0], pa[1], +pa[2]); }
    else if ((x = t.closest('[data-unpoint]'))) { var up = x.dataset.unpoint.split('|'), ur = PW.unusePoint(up[0], up[1], '회원'); delete pendingPt[up[1]]; UI.toast(ur.ok ? '포인트 사용을 취소했습니다 (' + Math.round(ur.back).toLocaleString('ko-KR') + 'P 돌려받음)' : '취소하지 못했습니다. ' + (ur.why || '')); UI.refreshHeader(); }
    else if ((x = t.closest('[data-uncoupon]'))) { var u = x.dataset.uncoupon.split('|'), r = PW.unuseCoupon(u[0], u[1]); delete pendingCp[u[1]]; UI.toast(r.ok ? '쿠폰 적용을 취소했습니다' : '취소하지 못했습니다. ' + (r.why || '')); }
  });
  $('#history').addEventListener('click', function (e) {
    var x = e.target.closest('[data-dcancel]'); if (!x) return;
    var m = UI.modal('무통장입금 취소', '<p>해당 결제를 취소하시겠습니까? 취소하면 다시 미입금으로 돌아갑니다.</p><div class="actions"><button type="button" class="btn btn--sm btn--line" data-close>닫기</button><button type="button" class="btn btn--sm btn--danger" id="dcGo">취소</button></div>');
    $('#dcGo', m).addEventListener('click', function () {
      var rq = PW.db.depositReqs.filter(function (q) { return q.id === x.dataset.dcancel; })[0], bal0 = PW.me().balance, left = 0;
      var ok = PW.cancelDeposit(x.dataset.dcancel, '회원'); m.close(); result = null;
      if (!ok) { UI.toast('무통장입금 취소를 할 수 없습니다'); return; }
      var back = Math.round((PW.me().balance || 0) - bal0);
      ((rq && rq.orderIds) || []).forEach(function (oid) { var o = PW.order(oid); if (o) (o.charges || []).forEach(function (c) { if (c.state === 'WAIT') left += +c.paidPart || 0; }); });
      UI.toast('무통장입금 건을 취소했습니다' + (back > 0 ? '. 먼저 쓴 예치금 ' + UI.won(back) + ' 을 돌려 드렸습니다' : left > 0 ? '. 예치금으로 먼저 낸 ' + UI.won(left) + ' 은 이 비용에 남아 있어 남은 금액만 다시 결제하면 됩니다' : ''));
      UI.refreshHeader();
    });
  });
  $('#history').addEventListener('submit', function () { hCrit = { method: $('#hMethod').value, from: $('#hFrom').value, to: $('#hTo').value }; render(); });
  PW.on(function () { if (!busy) render(); });
  render();
})();
