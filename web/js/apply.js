/* 포스트윙 — 배송대행 신청서 (apply.html). 화면 틀과 동작은 js/orderform.js (구매대행과 함께 씀) */
(function () {
  'use strict';
  if (window.PWOrderForm && PW.me()) PWOrderForm.init({ mode: 'delivery', root: '#formRoot' });
})();
