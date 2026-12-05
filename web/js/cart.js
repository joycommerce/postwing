/* 장바구니 (아름 Basket_L / 1688 cart_L 와 같은 구성): 미니몰(#mall) / 1688(#1688)
   회원 객체 cart[{src,id,name,option,qty,price(위안),img,url,color,size,shop,tiers?,min?}]
   [주문하기] → sessionStorage 'pw_buy_prefill' = [{url,shop,name,color,size,qty,price,img}] 뒤 buy.html */
(function () {
  'use strict';
  var me = PW.me(); if (!me) return;
  var $ = UI.$, $$ = UI.$$, esc = UI.esc, FX = PW.db.settings.fx.CNY;
  var tab = location.hash === '#1688' ? '1688' : 'mall';
  var on = {};   // 선택한 줄 (아름처럼 처음엔 선택 안 됨)

  function cart() { me = PW.me() || me; return me.cart || []; }   // 8차: 읽기만(빈 장바구니를 화면에서 만들어 두면 서버 자료와 달라짐)
  function key(c) { return c.src + '|' + c.id + '|' + c.option; }
  function rows() { return cart().filter(function (c) { return c.src === tab; }); }
  function unit(c) { if (!c.tiers) return c.price; var p = c.tiers[0][1]; c.tiers.forEach(function (t) { if (c.qty >= t[0]) p = t[1]; }); return p; }
  function find(k) { return cart().filter(function (c) { return key(c) === k; })[0]; }
  function optChips(c) {
    return String(c.option || '').split(' / ').filter(Boolean).map(function (p) { return '<span class="opt">' + esc(p) + '</span>'; }).join('');
  }

  function render() {
    $$('#tabs button').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === tab)); });
    ['mall', '1688'].forEach(function (t) { var n = cart().filter(function (c) { return c.src === t; }).length; $('#n-' + t).textContent = n ? '(' + n + ')' : ''; });
    var rs = rows();
    var body = rs.map(function (c) {
      var k = key(c), u = unit(c), min = c.min || 1;
      var label = tab === 'mall' ? esc(c.name) + ' / ' + PW.won(u * FX) : esc(c.name) + ' / ' + UI.yuan(u) + ' / ' + PW.won(u * FX);
      return '<div class="crow" data-k="' + esc(k) + '"><input type="checkbox" data-sel aria-label="선택"' + (on[k] ? ' checked' : '') + '>' +
        '<div class="cinfo"><img class="cart-img" src="' + esc(c.img || '') + '" alt="" onerror="this.style.visibility=\'hidden\'"><span><b>' + label + '</b><br>' + optChips(c) + '</span></div>' +
        '<div class="cright"><span class="qtybox"><button type="button" data-q="-1" aria-label="수량 빼기">-</button><input type="number" min="' + min + '" value="' + c.qty + '" data-qty aria-label="수량"><button type="button" data-q="1" aria-label="수량 더하기">+</button></span>' +
        '<button type="button" class="btn btn--red btn--xs" data-del aria-label="삭제"><i class="ph ph-trash" aria-hidden="true"></i></button></div></div>';
    }).join('');
    $('#view').innerHTML = '<p class="ctop">Total : ' + rs.length + '</p>' +
      '<div class="crow chead"><input type="checkbox" id="all" aria-label="전체 선택"><span>상품정보</span><span>수량/삭제</span></div>' + body +
      '<div class="ctotal"><span>총 결제 금액</span><b id="total"></b></div>' +
      '<div style="margin-top:14px"><button type="button" class="btn btn--red btn--xs" id="delSel" aria-label="선택 삭제"><i class="ph ph-trash" aria-hidden="true"></i></button></div>' +
      '<p id="err" class="note note--err" hidden style="margin-top:10px"></p>' +
      '<div class="cbtns"><button type="button" class="btn" id="toBuy">주문하기</button><a class="btn btn--dk" href="' + (tab === 'mall' ? 'mall.html' : 's1688.html') + '">' + (tab === 'mall' ? '상품 목록' : '상품 검색') + '</a></div>';
    totals();
  }
  function selected() { return rows().filter(function (c) { return on[key(c)]; }); }
  function totals() {
    var s = selected(), y = s.reduce(function (a, c) { return a + unit(c) * c.qty; }, 0);
    $('#total').textContent = PW.won(y * FX);
    var all = $('#all'); if (all) all.checked = rows().length > 0 && s.length === rows().length;
  }
  function setQty(k, n) {
    var c = find(k); if (!c) return; c.qty = Math.max(c.min || 1, n || 1); c.price = unit(c); PW.save();
    render();
  }

  $('#tabs').addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; history.replaceState(null, '', '#' + tab); render(); } });
  window.addEventListener('hashchange', function () { tab = location.hash === '#1688' ? '1688' : 'mall'; render(); });
  $('#view').addEventListener('click', function (e) {
    var tr = e.target.closest('[data-k]'), k = tr && tr.dataset.k, er = $('#err');
    if (e.target.closest('[data-q]')) { var c = find(k); setQty(k, c.qty + (+e.target.closest('[data-q]').dataset.q)); }
    else if (e.target.closest('[data-del]')) { me.cart = cart().filter(function (c) { return key(c) !== k; }); delete on[k]; PW.save(); render(); }
    else if (e.target.closest('#delSel')) {
      var s = selected(); if (!s.length) { er.textContent = '삭제할 상품을 선택하십시오.'; er.hidden = false; return; }
      var ks = s.map(key); me.cart = cart().filter(function (c) { return ks.indexOf(key(c)) < 0; }); PW.save(); render();
    } else if (e.target.closest('#toBuy')) {
      var sel = selected();
      if (!sel.length) { er.textContent = '주문할 상품을 선택하십시오.'; er.hidden = false; return; }
      if (sel.length > 30) { er.textContent = '한 번에 30개까지 신청할 수 있습니다. 지금 ' + sel.length + '개를 골랐습니다.'; er.hidden = false; return; }
      sessionStorage.setItem('pw_buy_prefill', JSON.stringify(sel.map(function (c) { return { url: c.url || '', shop: c.shop || (c.src === '1688' ? '1688' : ''), name: c.name, nameEn: c.nameEn || '', customsId: c.customsId || '', color: c.color || '', size: c.size || '', qty: c.qty, price: unit(c), img: c.img || '' }; })));
      location.href = 'buy.html';
    }
  });
  $('#view').addEventListener('change', function (e) {
    var tr = e.target.closest('[data-k]'), k = tr && tr.dataset.k;
    if (e.target.id === 'all') { rows().forEach(function (c) { on[key(c)] = e.target.checked; }); $$('[data-sel]').forEach(function (i) { i.checked = e.target.checked; }); totals(); }
    else if (e.target.matches('[data-sel]')) { on[k] = e.target.checked; totals(); }
    else if (e.target.matches('[data-qty]')) setQty(k, parseInt(e.target.value, 10));
  });
  render();
})();
