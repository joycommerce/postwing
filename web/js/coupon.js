/* 쿠폰 내역: 보유 쿠폰은 PW.myCoupons, 번호 등록은 PW.registerCoupon (없으면 번호 형식 검사와 안내까지만) */
(function () {
  'use strict';
  if (window.MY && MY.head && PW.me()) MY.head('#myHead', '쿠폰 내역');
  var me = PW.me(); if (!me) return;
  var $ = UI.$, esc = UI.esc, tab = 'ok';
  $('#side').innerHTML = UI.side();
  function left(c) { if (!c.expires) return '기한 없음'; var d = Math.ceil((new Date(c.expires + 'T23:59:59') - new Date()) / 864e5); return d >= 0 ? d + '일' : '-'; }
  function label(c) { var s = PW.couponState(c); return s === 'OK' ? '사용 가능' : s === 'USED' ? '사용함' : s === 'EXPIRED' ? '기한 지남' : '발급 취소'; }
  function render() {
    var s1 = $('#s1').value;
    var list = PW.myCoupons(me.id).filter(function (c) { return (PW.couponState(c) === 'OK') === (tab === 'ok') && (!s1 || c.src === s1); })
      .sort(function (a, b) { return (b.issuedAt || '').localeCompare(a.issuedAt || ''); });
    $('#total').textContent = 'Total : ' + list.length;
    $('#list').innerHTML = !list.length
      ? '<div class="table-wrap"><table class="table"><thead><tr><th>No</th><th>쿠폰정보</th><th>발급일</th><th>남은기간</th><th>상태</th></tr></thead><tbody><tr><td colspan="5" class="empty">' + (tab === 'ok' ? '사용가능한 쿠폰이 없습니다.' : '사용한 쿠폰이 없습니다.') + '</td></tr></tbody></table></div>'
      : '<div class="table-wrap"><table class="table table--cards"><thead><tr><th>No</th><th>쿠폰정보</th><th>발급일</th><th>남은기간</th><th>상태</th></tr></thead><tbody>' + list.map(function (c, i) {
        var ok = PW.couponState(c) === 'OK';
        return '<tr><td data-th="No">' + (list.length - i) + '</td><td class="tl" data-th="쿠폰정보"><b>' + esc(c.name) + '</b><br><small>배송비용 ' + esc(PW.couponText(c)) + ' 할인 · 사용 기한 ' + esc(c.expires || '없음') + '</small></td><td data-th="발급일">' + esc((c.issuedAt || '').slice(0, 10)) + '</td><td data-th="남은기간">' + esc(ok ? left(c) : '-') + '</td><td data-th="상태"><span class="chip chip--' + (ok ? 'go' : 'mute') + '">' + label(c) + '</span>' + (c.orderId ? '<br><small>주문 ' + esc(c.orderId) + '</small>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    UI.$$('#tabs button').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.t === tab)); });
  }
  UI.$$('#tabs button').forEach(function (b) { b.addEventListener('click', function () { tab = b.dataset.t; render(); }); });
  $('#go').addEventListener('click', render);
  $('#regF').addEventListener('submit', function (e) {
    e.preventDefault();
    var inp = $('#code'), box = $('#regMsg'), v = inp.value.trim();
    box.innerHTML = '';
    if (!/^[A-Za-z0-9-]{4,30}$/.test(v)) { box.innerHTML = '<div class="note note--err"><span>쿠폰 번호는 영문, 숫자, 하이픈 4자 이상으로 적어 주십시오.</span></div>'; return; }
    if (!PW.registerCoupon) { box.innerHTML = '<div class="note"><span>번호 형식은 맞습니다. 시안에서는 번호 등록이 반영되지 않습니다.</span></div>'; return; }
    var r = PW.registerCoupon(me.id, v);
    if (!r.ok) { var t0 = $('#toast'); if (t0) t0.hidden = true; box.innerHTML = '<div class="note note--err"><span>' + esc(r.why) + '</span></div>'; return; }
    inp.value = ''; tab = 'ok'; UI.toast(String(r.name || '').replace(/\s*쿠폰\s*$/, '') + ' 쿠폰 ' + r.count + '장을 등록했습니다.'); render();
  });
  /* 서버 모드: 화면에서는 됐는데 서버가 거부(이미 등록한 번호 등)하면 그 까닭을 등록 칸 아래에 */
  window.addEventListener('pw:denied', function (e) { var d = e.detail || {}; if (d.fn !== 'registerCoupon') return; $('#regMsg').innerHTML = '<div class="note note--err"><span>' + esc(d.why || '쿠폰을 등록하지 못했습니다') + '</span></div>'; render(); });
  PW.on(render); render();
})();
