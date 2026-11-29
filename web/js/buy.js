/* 구매대행 신청: 견적 요청 → PW.createOrder({type:'buy'}) */
(function () {
  'use strict';
  var me = PW.me(); if (!me) return;
  var S = PW.db.settings, MAX = 30;
  var DESTS = [
    { type: 'ROCKET', name: '쿠팡 로켓그로스', desc: '쿠팡 물류센터로 바로 보냅니다', icon: 'ph-rocket-launch' },
    { type: 'NAVER', name: '네이버 N배송', desc: '네이버 풀필먼트로 보냅니다', icon: 'ph-storefront' },
    { type: '3PL', name: '3PL·자사 창고', desc: '물류대행사나 내 창고로 보냅니다', icon: 'ph-warehouse' },
    { type: 'HOME', name: '직접 수령', desc: '택배로 내가 받는 곳에서 받습니다', icon: 'ph-house-line' }
  ];
  function blank() { return { url: '', shop: '', name: '', color: '', size: '', qty: 1, price: '', cn: '', msg: '' }; }
  var st = { centerId: S.centers[0].id, methodId: '', dest: 'HOME', items: [blank()] };
  function num(v) { v = parseFloat(v); return isFinite(v) ? v : 0; }

  function renderCenters() {
    UI.$('#centers').innerHTML = S.centers.map(function (c) {
      return '<label><input type="radio" name="center" value="' + UI.esc(c.id) + '"' + (c.id === st.centerId ? ' checked' : '') + '><span>' + UI.esc(c.name) + '</span></label>';
    }).join('');
    var ms = PW.center(st.centerId).methods;
    if (ms.indexOf(st.methodId) < 0) st.methodId = ms[0];
    UI.$('#methods').innerHTML = ms.map(function (m) {
      return '<label><input type="radio" name="method" value="' + m + '"' + (m === st.methodId ? ' checked' : '') + '><span>' + UI.esc(PW.METHODS[m].name) + '</span></label>';
    }).join('');
  }
  function renderDests() {
    UI.$('#dests').innerHTML = DESTS.map(function (d) {
      return '<label><input type="radio" name="dest" value="' + d.type + '"' + (d.type === st.dest ? ' checked' : '') + '><span class="pick__box"><b><i class="ph ' + d.icon + '" aria-hidden="true"></i> ' + d.name + '</b><span>' + d.desc + '</span></span></label>';
    }).join('');
  }
  function itemHtml(it, i) {
    var n = st.items.length, p = 'i' + i;
    function f(cls, key, label, attrs, req) {
      return '<div class="f ' + cls + '"><label for="' + p + key + '">' + label + (req ? '<span class="req">*</span>' : '') + '</label>' +
        '<input id="' + p + key + '" data-k="' + key + '" ' + attrs + ' value="' + UI.esc(it[key]) + '"></div>';
    }
    return '<div class="buy-item" data-i="' + i + '">' +
      '<div class="buy-item__head"><b>상품 ' + (i + 1) + '</b><div class="buy-item__tools">' +
      '<button type="button" class="btn btn--line btn--xs" data-act="copy"' + (n >= MAX ? ' disabled' : '') + '><i class="ph ph-copy" aria-hidden="true"></i> 복사</button>' +
      '<button type="button" class="btn btn--danger btn--xs" data-act="del"' + (n <= 1 ? ' disabled' : '') + '><i class="ph ph-trash" aria-hidden="true"></i> 삭제</button></div></div>' +
      '<div class="form-grid">' +
      f('f--8', 'url', '상품 주소', 'type="url" inputmode="url" placeholder="https://item.taobao.com/…"', true) +
      f('f--4', 'shop', '쇼핑몰', 'type="text" placeholder="타오바오, 1688 등"') +
      f('f--12', 'name', '상품명', 'type="text" maxlength="100" placeholder="상품 페이지에 나온 이름 그대로"', true) +
      f('f--4', 'color', '옵션 색상', 'type="text" maxlength="40"') +
      f('f--4', 'size', '옵션 사이즈', 'type="text" maxlength="40"') +
      f('f--4', 'qty', '수량', 'type="number" min="1" step="1" inputmode="numeric"', true) +
      f('f--4', 'price', '단가(위안)', 'type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00"', true) +
      f('f--4', 'cn', '중국 내 배송비(위안)', 'type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00"') +
      '<div class="f f--4"><label>줄 금액</label><input type="text" readonly tabindex="-1" data-line value=""></div>' +
      '<div class="f f--12"><label for="' + p + 'msg">판매자에게 남길 말</label><textarea id="' + p + 'msg" data-k="msg" maxlength="200" placeholder="예: 색상은 검정으로 보내 주세요">' + UI.esc(it.msg) + '</textarea></div>' +
      '</div></div>';
  }
  function renderItems() {
    UI.$('#items').innerHTML = st.items.map(itemHtml).join('');
    UI.$('#itemCount').textContent = st.items.length + '줄';
    UI.$('#addItem').disabled = st.items.length >= MAX;
    summary();
  }
  function totals() {
    var goods = 0, cn = 0, qty = 0;
    st.items.forEach(function (it) { goods += Math.max(0, num(it.qty)) * Math.max(0, num(it.price)); cn += Math.max(0, num(it.cn)); qty += Math.max(0, num(it.qty)); });
    var y = goods + cn, fx = S.fx.CNY;
    return { goods: goods, cn: cn, qty: qty, yuan: y, krw: Math.round(y * fx), fx: fx };
  }
  function summary() {
    var t = totals();
    UI.$$('.buy-item').forEach(function (el, i) {
      var it = st.items[i];
      UI.$('[data-line]', el).value = UI.yuan(Math.max(0, num(it.qty)) * Math.max(0, num(it.price)));
    });
    UI.$('#sum').innerHTML =
      '<div><dt>상품 금액 (' + t.qty + '개)</dt><dd>' + UI.yuan(t.goods) + '</dd></div>' +
      '<div><dt>중국 내 배송비</dt><dd>' + UI.yuan(t.cn) + '</dd></div>' +
      '<div><dt>적용 환율</dt><dd>1위안 = ' + UI.won(t.fx) + '</dd></div>' +
      '<div><dt>위안 합계 원화</dt><dd>' + UI.won(t.krw) + '</dd></div>' +
      '<div><dt>결제대행 수수료<span class="fee-badge">오픈 특가</span></dt><dd class="fee-free">0%</dd></div>' +
      '<div class="sum__total"><dt>예상 결제 금액</dt><dd>' + UI.won(t.krw) + '</dd></div>';
  }
  function readDom() {
    UI.$$('.buy-item').forEach(function (el, i) { UI.$$('[data-k]', el).forEach(function (inp) { st.items[i][inp.dataset.k] = inp.value; }); });
  }

  document.addEventListener('change', function (e) {
    var n = e.target.name;
    if (n === 'center') { st.centerId = e.target.value; renderCenters(); }
    else if (n === 'method') st.methodId = e.target.value;
    else if (n === 'dest') st.dest = e.target.value;
  });
  UI.$('#items').addEventListener('input', function (e) {
    var el = e.target.closest('.buy-item'); if (!el || !e.target.dataset.k) return;
    st.items[+el.dataset.i][e.target.dataset.k] = e.target.value;
    if (e.target.getAttribute('aria-invalid') === 'true' && e.target.value) UI.fieldError(e.target, '');
    summary();
  });
  UI.$('#items').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var i = +b.closest('.buy-item').dataset.i; readDom();
    if (b.dataset.act === 'copy' && st.items.length < MAX) st.items.splice(i + 1, 0, JSON.parse(JSON.stringify(st.items[i])));
    if (b.dataset.act === 'del' && st.items.length > 1) st.items.splice(i, 1);
    renderItems();
  });
  UI.$('#addItem').addEventListener('click', function () {
    readDom(); if (st.items.length >= MAX) return;
    st.items.push(blank()); renderItems();
    var l = UI.$$('.buy-item').pop(); UI.$('input', l).focus();
  });

  function validate() {
    readDom(); var first = null, msg = '';
    UI.$$('.buy-item').forEach(function (el, i) {
      var it = st.items[i];
      function bad(key, text) { var inp = UI.$('[data-k="' + key + '"]', el); UI.fieldError(inp, text); if (!first) { first = inp; msg = '상품 ' + (i + 1) + ': ' + text; } }
      ['url', 'name', 'qty', 'price', 'cn'].forEach(function (k) { UI.fieldError(UI.$('[data-k="' + k + '"]', el), ''); });
      if (!it.url.trim()) bad('url', '상품 주소를 적어 주십시오');
      else if (!/^https?:\/\/.+\..+/i.test(it.url.trim())) bad('url', 'https:// 로 시작하는 상품 주소를 적어 주십시오');
      if (!it.name.trim()) bad('name', '상품명을 적어 주십시오');
      if (!(num(it.qty) >= 1) || Math.floor(num(it.qty)) !== num(it.qty)) bad('qty', '수량은 1 이상의 정수로 적어 주십시오');
      if (!(num(it.price) > 0)) bad('price', '단가를 위안으로 적어 주십시오');
      if (String(it.cn).trim() !== '' && !(num(it.cn) >= 0)) bad('cn', '중국 내 배송비는 0 이상의 숫자로 적어 주십시오');
    });
    var e = UI.$('#formErr');
    if (first) { e.textContent = msg; e.hidden = false; first.focus(); return false; }
    e.hidden = true; return true;
  }
  UI.$('#submit').addEventListener('click', function () {
    if (!validate()) return;
    var t = totals();
    var id = PW.createOrder({
      type: 'buy', memberId: me.id, centerId: st.centerId, methodId: st.methodId,
      receiver: { kind: me.kind, nameKo: me.name, nameEn: me.nameEn, phone: me.phone, pccc: me.pccc, bizNo: me.bizNo, zip: me.zip, addr: me.addr, memo: '' },
      centerMemo: UI.$('#memo').value.trim(),
      items: st.items.map(function (it) {
        return { shop: it.shop.trim(), shopOrderNo: '', tracking: '', name: it.name.trim(), nameEn: '', category: '기타', hs: '', qty: Math.round(num(it.qty)), price: num(it.price),
          color: it.color.trim(), size: it.size.trim(), url: it.url.trim(), img: '', cnShip: num(it.cn), sellerMsg: it.msg.trim() };
      })
    }, true);
    PW.updateOrder(id, { dest: { type: st.dest, centerName: '', bookingDate: '', barcodeFile: '', memo: '' }, buyQuote: { goodsYuan: t.goods, cnShipYuan: t.cn, fx: t.fx, estimateKrw: t.krw, feeRate: 0 } });
    UI.toast('견적을 요청했습니다. 주문번호 ' + id);
    setTimeout(function () { location.href = 'order.html?id=' + encodeURIComponent(id); }, 500);
  });

  renderCenters(); renderDests(); renderItems();
})();
