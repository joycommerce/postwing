/* 알림함: PW.db.notices 중 내 것, 최신순 */
(function () {
  'use strict';
  if (window.MY && MY.head && PW.me()) MY.head('#myHead', '알림함');
  var me0 = PW.me(); if (!me0) return;
  UI.$('#side').innerHTML = UI.side();
  var OLD_DAYS = 5;

  function mine() { return PW.db.notices.filter(function (n) { return n.memberId === me0.id && !(PW.isNote ? PW.isNote(n) : n.kind === 'note') && !n.hidden; }).sort(function (a, b) { return b.at.localeCompare(a.at); }); }
  function isOld(n) { return (Date.now() - new Date(n.at.replace(' ', 'T')).getTime()) > OLD_DAYS * 864e5; }

  /* store.js 가 알림 글의 #{주문번호} 같은 자리를 못 채우고 저장하므로(정규식이 한글을 못 잡음) 화면에서 채운다 */
  var CT = { PAY_WAIT: ['SHIP'], PAID: ['SHIP'], EXTRA_WAIT: ['EXTRA', 'CUSTOMS'], BUY_PAY_WAIT: ['BUY'] };
  function fill(n) {
    var o = n.orderId ? PW.order(n.orderId) : null;
    return String(n.text || '').replace(/#\{([^}]+)\}/g, function (_, k) {
      if (k === '이름') return me0.name;
      if (k === '사서함') return me0.box;
      if (k === '주문번호') return n.orderId || '';
      if (!o) return '';
      if (k === '택배사') return o.krCarrier || '';
      if (k === '운송장') return o.krTracking || '';
      if (k === '금액') {
        var cs = (o.charges || []).filter(function (c) { return (CT[n.tpl] || []).indexOf(c.type) >= 0; });
        return cs.length ? UI.won(cs[cs.length - 1].amount) : '';
      }
      return '';
    });
  }
  function render() {
    var list = mine(), unread = list.filter(function (n) { return !n.read; }).length;
    UI.$('#readAll').hidden = !unread;
    UI.$('#list').innerHTML = !list.length
      ? '<div class="empty"><b>받은 알림이 없습니다</b>배송대행이나 구매대행을 신청하면 주문이 진행될 때마다 이곳에 알려 드립니다.<br><a class="btn btn--sm" href="apply.html">배송대행 신청</a></div>'
      : list.map(function (n) {
          return '<div class="nt' + (n.read ? '' : ' nt--new') + (isOld(n) ? ' nt--old' : '') + '"><span class="nt__dot" aria-hidden="true"></span>' +
            '<div><div class="nt__text">' + UI.esc(fill(n)) + '</div><div class="nt__meta"><span>' + UI.esc(n.at) + '</span>' +
            (n.tpl ? '<span class="chip">' + UI.esc(UI.stName(n.tpl)) + '</span>' : '') + '</div></div>' +
            '<div class="nt__go">' + (n.orderId ? '<a class="btn btn--line btn--xs" href="order.html?id=' + encodeURIComponent(n.orderId) + '" data-read="' + UI.esc(n.id) + '">주문 ' + UI.esc(n.orderId) + '</a>' : '') + '</div></div>';
        }).join('');
  }
  UI.$('#readAll').addEventListener('click', function () { mine().forEach(function (n) { n.read = true; }); PW.save(); });
  UI.$('#list').addEventListener('click', function (e) {
    var a = e.target.closest('[data-read]'); if (!a) return;
    PW.db.notices.forEach(function (n) { if (n.id === a.dataset.read) n.read = true; }); PW.save();
  });
  PW.on(render); render();
})();
