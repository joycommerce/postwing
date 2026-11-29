/* 포스트윙 — 구매대행 신청서 (buy.html). 화면 틀과 동작은 js/orderform.js (배송대행과 함께 씀)
   sessionStorage 'pw_buy_prefill'(배열: {url, shop, name, color, size, qty, price, img})가 있으면 상품 줄을 그것으로 채움 */
(function () {
  'use strict';
  if (window.PWOrderForm && PW.me()) PWOrderForm.init({ mode: 'buy', root: '#formRoot' });
})();
