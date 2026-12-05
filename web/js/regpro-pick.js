/* 등록 상품 고르기 도우미: 신청서(apply·buy·stock)가 불러 씀
   PWRegPro.list()            → 내 등록 상품 배열
   PWRegPro.pick(cb)          → 팝업을 띄움. [선택 상품 넣기] 를 누르면 cb([{...등록상품, color, size, qty}]) 로 돌려줌
   PWRegPro.split('a, b')     → ['a','b'] (색상·사이즈는 쉼표 목록으로 저장됨) */
(function () {
  'use strict';
  var UI = window.UI;
  function list() { var m = PW.me(); return m && m.regPros ? m.regPros : []; }
  function split(s) { return String(s || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean); }
  var PER = 6;

  function pick(cb) {
    var rows = list(), q = { code: '', name: '' }, page = 1, sel = {};   // sel[id] = {on, color, size, qty}
    var el = UI.modal('등록상품 목록', '<div id="rpk"></div>');
    el.querySelector('.modal__box').style.width = 'min(960px,100%)';
    var box = el.querySelector('#rpk');

    function filtered() {
      return rows.filter(function (r) {
        return (!q.code || String(r.code || '').toLowerCase().indexOf(q.code.toLowerCase()) >= 0) &&
          (!q.name || (String(r.name || '') + ' ' + String(r.nameEn || '')).toLowerCase().indexOf(q.name.toLowerCase()) >= 0);
      });
    }
    function st(id, r) { return sel[id] || (sel[id] = { on: false, color: split(r.color)[0] || '', size: split(r.size)[0] || '', qty: 0 }); }
    function opt(list, cur) { return list.map(function (v) { return '<option' + (v === cur ? ' selected' : '') + '>' + UI.esc(v) + '</option>'; }).join(''); }

    function draw() {
      var f = filtered(), pages = Math.max(1, Math.ceil(f.length / PER)); if (page > pages) page = pages;
      var cur = f.slice((page - 1) * PER, page * PER);
      var h = '<div class="form-grid" style="margin-bottom:12px"><div class="f f--4"><input type="text" id="rpk_code" placeholder="상품코드" value="' + UI.esc(q.code) + '"></div>' +
        '<div class="f f--4"><input type="text" id="rpk_name" placeholder="상품명" value="' + UI.esc(q.name) + '"></div>' +
        '<div class="f f--4"><button type="button" class="btn btn--sm" id="rpk_go">검색 <i class="ph ph-magnifying-glass" aria-hidden="true"></i></button></div></div>';
      if (!rows.length) h += '<div class="empty"><b>등록된 상품이 없습니다</b>자주 쓰는 상품을 미리 등록하면 신청서에서 바로 불러올 수 있습니다.<br><a class="btn btn--sm" href="regpro.html">등록 상품 관리로 가기</a></div>';
      else if (!f.length) h += '<div class="empty"><b>검색 결과가 없습니다</b>상품코드나 상품명을 바꿔 다시 검색해 주십시오.</div>';
      else {
        h += '<div class="rpk-grid">' + cur.map(function (r) {
          var s = st(r.id, r), cs = split(r.color), zs = split(r.size);
          return '<div class="rpk-card' + (s.qty > 0 ? ' is-on' : '') + '" data-id="' + UI.esc(r.id) + '">' +
            
            '<div class="rpk-top"><span class="rpk-img">' + (r.img ? '<img src="' + UI.esc(r.img) + '" alt="">' : '<i class="ph ph-image" aria-hidden="true"></i>') + '</span>' +
            '<div><p class="rpk-code">code : ' + UI.esc(r.code || '') + '</p><p class="rpk-price">단가 : ' + UI.yuan(r.price) + '</p><p class="rpk-name">' + UI.esc(r.shop || '') + '<br>' + UI.esc(r.nameEn || r.name || '') + '</p></div></div>' +
            '<div class="rpk-ctl"><select data-k="color" aria-label="색상">' + opt(cs, s.color) + '</select><select data-k="size" aria-label="사이즈">' + opt(zs, s.size) + '</select>' +
            '<span class="rpk-qty"><button type="button" class="btn btn--line btn--xs" data-q="-1" aria-label="수량 줄이기"><i class="ph ph-minus" aria-hidden="true"></i></button><input type="number" min="1" data-k="qty" min="0" value="' + s.qty + '" aria-label="수량"><button type="button" class="btn btn--line btn--xs" data-q="1" aria-label="수량 늘리기"><i class="ph ph-plus" aria-hidden="true"></i></button></span></div></div>';
        }).join('') + '</div>';
        h += '<div class="actions actions--between" style="align-items:center"><span>전체 ' + f.length + '개 · ' + page + ' / ' + pages + '쪽</span><span style="display:flex;gap:6px">' +
          '<button type="button" class="btn btn--line btn--xs" data-pg="-1"' + (page <= 1 ? ' disabled' : '') + '>이전</button><button type="button" class="btn btn--line btn--xs" data-pg="1"' + (page >= pages ? ' disabled' : '') + '>다음</button></span></div>';
      }
      h += '<div class="actions" style="justify-content:center"><button type="button" class="btn" id="rpk_ok">선택</button><button type="button" class="btn btn--ink" data-close>닫기</button></div>';
      box.innerHTML = h;
    }
    var st0 = document.createElement('style');
    st0.textContent = '.rpk-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.rpk-card{border:1px solid var(--line);padding:10px;display:grid;gap:8px;background:#fafafa;position:relative}.rpk-card.is-on{border-color:var(--accent);background:#fff}.rpk-chk{font-size:12.5px}.rpk-top{display:flex;gap:10px}.rpk-img{width:72px;height:72px;flex:none;background:#eee;display:grid;place-items:center;color:#aaa;font-size:28px;overflow:hidden}.rpk-img img{width:100%;height:100%;object-fit:cover}.rpk-code{background:#FDE8E8;color:#C62828;padding:1px 6px;font-size:12.5px}.rpk-price{background:#E4F4DA;color:#2E7D32;padding:1px 6px;font-size:12.5px;margin-top:3px}.rpk-name{font-size:12.5px;margin-top:3px;overflow-wrap:anywhere}.rpk-ctl{display:flex;gap:6px;flex-wrap:wrap}.rpk-ctl select{flex:1;min-width:70px;font:inherit;font-size:13px;padding:4px;border:1px solid var(--line)}.rpk-qty{display:flex;gap:3px;width:100%}.rpk-qty input{flex:1;min-width:0;text-align:center;border:1px solid var(--line);font:inherit;font-size:13px}@media(max-width:720px){.rpk-grid{grid-template-columns:minmax(0,1fr)}}';
    el.appendChild(st0);

    box.addEventListener('click', function (e) {
      if (e.target.closest('#rpk_go')) { q.code = box.querySelector('#rpk_code').value.trim(); q.name = box.querySelector('#rpk_name').value.trim(); page = 1; draw(); return; }
      var pg = e.target.closest('[data-pg]'); if (pg) { page += +pg.dataset.pg; draw(); return; }
      var qb = e.target.closest('[data-q]');
      if (qb) { var c = qb.closest('.rpk-card'), id = c.dataset.id, s = sel[id]; s.qty = Math.max(0, (+s.qty || 0) + (+qb.dataset.q)); c.querySelector('[data-k=qty]').value = s.qty; c.classList.toggle('is-on', s.qty > 0); return; }
      if (e.target.closest('#rpk_ok')) {
        var out = [];
        rows.forEach(function (r) { var s = sel[r.id]; if (s && Math.floor(+s.qty) > 0) { var c = JSON.parse(JSON.stringify(r)); c.color = s.color; c.size = s.size; c.qty = Math.floor(+s.qty); out.push(c); } });
        if (!out.length) { UI.toast('상품의 수량을 입력하십시오.'); return; }
        if (!confirm('입력한 등록상품 수량만큼 추가하시겠습니까?')) return;
        el.close(); cb(out);
      }
    });
    box.addEventListener('input', function (e) {
      var c = e.target.closest('.rpk-card'); if (!c) return; var s = sel[c.dataset.id], k = e.target.dataset.k;
      if (k === 'qty') { s.qty = e.target.value; c.classList.toggle('is-on', +s.qty > 0); } else if (k === 'color' || k === 'size') s[k] = e.target.value;
    });
    box.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.closest('#rpk_code,#rpk_name')) box.querySelector('#rpk_go').click(); });
    rows.forEach(function (r) { st(r.id, r); });
    draw();
  }
  window.PWRegPro = { list: list, pick: pick, split: split };

  /* ---------- 오더내역복사(장바구니/오더내역 붙여넣기 풀기) : 배송대행·구매대행 신청서, 재고 신청서, 주문 상세 상품 추가 팝업이 함께 씀 ----------
     PWBasket.parse(글, 쇼핑몰) → [{shop, shopOrderNo, name, nameEn, brand, color, size, qty, price, url, img}]  (통관품목은 비워 둠)
     PWBasket.open(cb)          → 팝업. [등록] 을 누르면 cb(목록)
     ① 한 줄에 상품 하나(이름 ¥단가 x수량 주소) 꼴과 ② 타오바오·1688 화면을 그대로 긁은 여러 줄 꼴(주문번호 줄 → 제목 → 颜色分类/尺码 → ￥단가 → 수량)을 둘 다 읽는다. */
  function bNum(v) { v = parseFloat(String(v).replace(/,/g, '')); return isFinite(v) ? v : 0; }
  function bClean(u) { return String(u || '').replace(/[<>"'`]/g, ''); }
  var B_URL = /https?:\/\/[^\s<>"']+/i, B_IMG = /\.(?:jpe?g|png|webp|gif|avif)(?:[?_!.]|$)|alicdn\.com\/(?:imgextra|bao|img)|\/img\/ibank\//i;
  var B_SKIP = /^(?:交易成功|交易关闭|卖家已发货|买家已付款|等待买家付款|等待卖家发货|查看物流|订单详情|申请售后|申请开票|退款|退货|退换|投诉卖家|投诉|确认收货|再次购买|再来一单|追加评论|追评|评价|和我联系|联系卖家|含运费.*|实付款.*|运费.*|合计.*|小计.*|总价.*|优惠.*|宝贝|商品|商品信息|货品|单价|单价\s*[(（].*|数量|金额|金额\s*[(（].*|操作|交易状态|交易操作|全选|删除|移入收藏夹|收藏|找相似|店铺[:：]?.*|卖家[:：].*|七天无理由.*|极速退款|运费险|公益宝贝|天猫|淘宝|\d{4}[-.\/]\d{1,2}[-.\/]\d{1,2}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?)$/;
  function bOne(line, shop) {      // 한 줄 꼴
    var url = (line.match(B_URL) || [''])[0], rest = line.replace(url, ' '), price = 0, qty = 0;
    var pm = rest.match(/[¥￥]\s*([\d,]+(?:\.\d+)?)/) || rest.match(/([\d,]+\.\d{1,2})/); if (pm) { price = bNum(pm[1]); rest = rest.replace(pm[0], ' '); }
    var qm = rest.match(/(?:[x×*]\s*|수량\s*:?\s*|数量\s*[:：]?\s*)(\d+)/i) || rest.match(/(?:^|\s)(\d{1,5})\s*(?:개|件|pcs?)?(?=\s|$)/i); if (qm) { qty = parseInt(qm[1], 10); rest = rest.replace(qm[0], ' '); }
    var name = rest.replace(/[\t|,]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!name || !(price > 0 || url)) return null;
    return { shop: shop, shopOrderNo: '', url: B_IMG.test(url) ? '' : bClean(url), img: B_IMG.test(url) ? bClean(url) : '', nameEn: /[^\x00-\x7F]/.test(name) ? '' : name, name: name, brand: '', color: '', size: '', qty: qty || 1, price: price || 0 };
  }
  function parseBasket(text, shop) {
    var lines = String(text || '').split(/\r?\n/).map(function (l) { return l.replace(/00A0/g, ' ').trim(); }).filter(Boolean);
    if (!lines.length) return [];
    var ones = lines.map(function (l) { return bOne(l, shop); });
    if (ones.every(Boolean)) return ones;
    var out = [], cur = null, orderNo = '';
    function done() { if (cur && cur.name && (cur.price > 0 || cur.url)) { delete cur._q; out.push(cur); } cur = null; }
    function fresh(name) { return { shop: shop, shopOrderNo: orderNo, url: '', img: '', nameEn: /[^\x00-\x7F]/.test(name) ? '' : name, name: name, brand: '', color: '', size: '', qty: 1, price: 0, _q: false }; }
    lines.forEach(function (l) {
      var m, hit = false;
      if ((m = l.match(/(?:订单号|订单编号|주문번호|order\s*(?:no\.?|id|number))\s*[:：]?\s*([0-9A-Za-z-]{6,40})/i))) { done(); orderNo = m[1]; return; }
      if ((m = l.match(B_URL))) {
        var u = bClean(m[0]);
        if (B_IMG.test(u)) { if (cur && cur.price > 0 && cur.img) { done(); } if (!cur) cur = fresh(''); if (!cur.img) cur.img = u; }
        else { if (cur && cur.url) done(); if (!cur) cur = fresh(''); cur.url = u; }
        l = l.replace(m[0], ' ').trim(); if (!l) return;
      }
      l.split(/[;；]/).forEach(function (a) {
        var k = a.match(/^\s*(颜色分类|颜色|색상|colou?r|尺码|尺寸|规格|型号|사이즈|size|品牌|브랜드|brand)\s*[:：]\s*(.+?)\s*$/i); if (!k || !cur) return;
        var key = k[1].toLowerCase(), f = /颜色|색상|colou?r/.test(key) ? 'color' : /品牌|브랜드|brand/.test(key) ? 'brand' : 'size';
        if (!cur[f]) cur[f] = k[2].slice(0, 100); hit = true;
      });
      if (hit) return;
      if ((m = l.match(/^[¥￥]\s*([\d,]+(?:\.\d+)?)$/) || l.match(/^([\d,]+\.\d{2})$/))) { if (cur && !cur.price) cur.price = bNum(m[1]); return; }   // 첫 금액 = 단가, 뒤의 금액(합계·실결제)은 버림
      if ((m = l.match(/^(?:[x×*]\s*)?(\d{1,5})\s*(?:件|개|pcs?)?$/i) || l.match(/^(?:数量|수량)\s*[:：]?\s*(\d{1,5})/))) { if (cur && !cur._q) { cur.qty = Math.max(1, parseInt(m[1], 10)); cur._q = true; } return; }
      if (B_SKIP.test(l)) return;
      if (l.length < 2) return;
      if (!cur) { cur = fresh(l); return; }
      if (!cur.name) { cur.name = l; cur.nameEn = /[^\x00-\x7F]/.test(l) ? '' : l; return; }
      if (cur.price > 0) { done(); cur = fresh(l); return; }                 // 앞 상품이 끝났고 새 제목
      if (l.length > cur.name.length) { cur.name = l; cur.nameEn = /[^\x00-\x7F]/.test(l) ? '' : l; }   // 제목 앞의 가게 이름 줄보다 긴 줄을 제목으로
    });
    done();
    return out;
  }
  function openBasket(cb) {
    var UI = window.UI, $ = UI.$;
    var m = UI.modal('오더내역복사', '<div class="pwbk"><div class="f" style="margin-bottom:8px"><select id="bkSite" aria-label="사이트"><option value="">= 사이트 선택</option><option value="taobao" data-n="1" selected>타오바오(오더내역)</option><option value="taobao">타오바오(장바구니)</option><option value="1688">1688(오더내역)</option><option value="1688">1688(장바구니)</option></select></div>' +
      '<p class="pwbk__n">타오바오/1688 사이트의 오더내역을 복사하여 붙여넣기 하십시오.</p><p class="pwbk__n"><b>오더내역에서 한국어 번역해서 복사하지 마십시오. 번역하지 않은 상태에서 하셔야 합니다.</b></p>' +
      '<p class="pwbk__n">상품마다 상품명·브랜드·색상·사이즈·단가·수량·상품 주소·이미지·쇼핑몰 주문번호를 채웁니다. 통관품목은 직접 골라 주십시오.</p>' +
      '<textarea id="bkText" aria-label="주문 내역" placeholder="타오바오·1688 화면에서 긁은 글을 그대로 붙여넣으십시오.&#10;한 줄 꼴도 됩니다: Storage basket ¥12.50 x 24 https://item.taobao.com/item.htm?id=000" style="width:100%;min-height:220px;margin-top:8px;font:inherit;font-size:13.5px;padding:8px 10px;border:1px solid color-mix(in srgb,var(--ink) 24%,#fff)"></textarea>' +
      '<div style="display:flex;justify-content:center;gap:4px;margin-top:16px"><button type="button" class="btn btn--sm" id="bkGo">등록</button><button type="button" class="btn btn--ink btn--sm" data-close>닫기</button></div></div>');
    if (!document.getElementById('pwbkCss')) document.head.insertAdjacentHTML('beforeend', '<style id="pwbkCss">.pwbk__n{font-size:12.5px;color:var(--mute);line-height:1.55;padding-left:10px;text-indent:-10px}.pwbk__n::before{content:"* ";color:#D32F2F;font-weight:700}</style>');
    $('#bkGo', m).addEventListener('click', function () {
      var site = $('#bkSite', m).value, t = $('#bkText', m).value;
      if (!site) { UI.toast('사이트를 선택하십시오.'); $('#bkSite', m).focus(); return; }
      if (!t.trim()) { UI.toast('주문 내역을 복사하여 붙여넣기 해주십시오.'); $('#bkText', m).focus(); return; }
      var list = parseBasket(t, site);
      if (!list.length) return UI.toast('장바구니 내역을 가져올 수 없습니다. 관리자에게 문의하십시오.');
      m.close(); cb(list);
    });
    return m;
  }
  window.PWBasket = { parse: parseBasket, open: openBasket };

})();
