/* 미니몰 (아름 Mall_L / Mall_V 와 같은 구성): 목록(카테고리·검색·상태·페이지) / 상세(?id=) → 장바구니담기
   자료: store 의 PW.db.mall(관리자가 올린 상품)을 그대로 읽음. cat=mallCats 번호, cny=위안, price=원화 판매가, img, options{color[],size[]}, shop, url, stock, use, always/from/to. 예시 상품은 만들지 않음. */
(function () {
  'use strict';
  var $ = UI.$, esc = UI.esc, FX = PW.db.settings.fx.CNY, PER = 12;
  var st = { cat: '', q: '', state: 'run', page: 1 };

  function items() { return (PW.db.mall || []).filter(catOk); }
  function catName(id) { var c = (PW.db.mallCats || []).filter(function (x) { return x.id === id; })[0]; return c ? c.name : '기타'; }
  function img(it) { return it.img || 'https://picsum.photos/seed/pw-' + encodeURIComponent(it.name) + '/400/400'; }
  function imgTag(it) { return '<img src="' + esc(img(it)) + '" alt="" loading="lazy" onerror="this.parentNode.textContent=\'NO IMAGE\'">'; }
  /* 가격 기준: 관리자가 넣은 판매가격(원)이 있으면 그것, 없으면 위안 × 적용환율. 장바구니에는 원화가 같도록 위안 단가(원 ÷ 환율)를 담음 */
  function fxNow() { return +(PW.db.settings.fx || {}).CNY || FX || 1; }
  function krw(it) { return +it.price > 0 ? +it.price : Math.round((+it.cny || 0) * fxNow()); }
  function cnyOf(it) { return +it.cny > 0 ? +it.cny : Math.round(krw(it) / fxNow() * 100) / 100; }
  function won(it) { return PW.won(krw(it)); }
  function catOk(it) { return PW.mallCatVisible ? PW.mallCatVisible(it.cat) : true; }
  function opt(it, k) { var l = ((it.options || {})[k] || []); return l.length ? l : ['free']; }
  function stateKey(it) { var m = PW.mallState(it); return m === '미오픈' ? 'soon' : m === '종료' ? 'end' : m === '중지' ? 'off' : 'run'; }
  function saleText(it) { return it.always === false ? (it.from || '') + ' ~ ' + (it.to || '') : '상시판매'; }

  function addCart(row) {
    var me = PW.me();
    if (!me) { UI.toast('로그인 뒤에 담을 수 있습니다'); setTimeout(function () { location.href = 'login.html?next=' + encodeURIComponent('mall.html' + location.search); }, 700); return false; }
    me.cart = me.cart || [];
    var same = me.cart.filter(function (c) { return c.src === row.src && c.id === row.id && c.option === row.option; })[0];
    if (same) same.qty += row.qty; else me.cart.push(row);
    PW.save(); return true;
  }

  /* ---------- 목록 ---------- */
  function catList() { return (PW.db.mallCats || []).filter(function (c) { return PW.mallCatVisible(c.id); }).sort(function (a, b) { return a.order - b.order; }); }
  function visible() {
    var q = st.q.trim().toLowerCase();
    return items().filter(function (it) {
      if (stateKey(it) === 'off') return false;
      if (st.cat && PW.mallCatIds(st.cat).indexOf(it.cat) < 0) return false;
      if (q && (it.name + ' ' + (it.nameEn || '') + ' ' + (it.brand || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }
  function renderList() {
    var cats = '<h2>PRODUCT CATEGORIES</h2><button type="button" data-cat="" aria-current="' + (st.cat === '') + '">전체</button>' +
      catList().map(function (c) {
        var ids = PW.mallCatIds(c.id), n = items().filter(function (it) { return ids.indexOf(it.cat) >= 0 && stateKey(it) === 'run'; }).length;
        return '<button type="button" data-cat="' + esc(c.id) + '" aria-current="' + (st.cat === c.id) + '">' + esc(c.name) + ' <small>(' + n + ')</small></button>';
      }).join('');
    var all = visible().filter(function (it) { return stateKey(it) === st.state; });
    var pages = Math.max(1, Math.ceil(all.length / PER)); if (st.page > pages) st.page = pages;
    var rows = all.slice((st.page - 1) * PER, st.page * PER);
    var grid = rows.length ? '<div class="pgrid">' + rows.map(function (it) {
      return '<div class="pcard"><a class="pcard__img" href="mall.html?id=' + esc(it.id) + '" aria-label="' + esc(it.name) + '">' + imgTag(it) + '</a>' +
        '<span class="pcard__cat">[' + esc(catName(it.cat)) + ']</span><span class="pcard__name">' + esc(it.name) + '</span>' +
        '<span class="pcard__price mprice"><s>' + UI.yuan(cnyOf(it)) + '</s><b>' + won(it) + '</b></span>' +
        '<span class="pcard__state"><i class="ph ph-calendar-blank" aria-hidden="true"></i> ' + esc(saleText(it)) + '</span>' +
        '<a class="btn btn--sm" href="mall.html?id=' + esc(it.id) + '">상품보기</a></div>';
    }).join('') + '</div>' : '<div class="empty"><b>상품이 없습니다</b></div>';
    var pg = '<div class="pager"><button type="button" data-p="' + (st.page - 1) + '"' + (st.page <= 1 ? ' disabled' : '') + ' aria-label="이전"><i class="ph ph-caret-left"></i></button>';
    for (var i = 1; i <= pages; i++) pg += '<button type="button" data-p="' + i + '"' + (i === st.page ? ' aria-current="page"' : '') + '>' + i + '</button>';
    pg += '<button type="button" data-p="' + (st.page + 1) + '"' + (st.page >= pages ? ' disabled' : '') + ' aria-label="다음"><i class="ph ph-caret-right"></i></button></div>';
    $('#view').innerHTML = '<div class="mlayout"><nav class="mcats" aria-label="상품 카테고리">' + cats + '</nav><div>' +
      '<form class="msearch" id="sf"><input type="text" id="q" placeholder="상품명" value="' + esc(st.q) + '" aria-label="상품명"><button class="btn btn--sm" type="submit">검색 <i class="ph ph-magnifying-glass" aria-hidden="true"></i></button></form>' +
      '<div class="listbar"><span>Total : ' + all.length + '</span><select id="stt" aria-label="상품 상태"><option value="run">진행중인 상품</option><option value="soon">오픈예정 상품</option><option value="end">종료된 상품</option></select></div>' +
      grid + pg + '</div></div>';
    $('#stt').value = st.state;
  }
  function bindList() {
    var v = $('#view');
    v.addEventListener('click', function (e) {
      var c = e.target.closest('[data-cat]'), p = e.target.closest('[data-p]');
      if (c) { st.cat = c.dataset.cat; st.page = 1; renderList(); }
      else if (p && !p.disabled) { st.page = +p.dataset.p; renderList(); }
    });
    v.addEventListener('submit', function (e) { if (e.target.id === 'sf') { e.preventDefault(); st.q = $('#q').value; st.page = 1; renderList(); } });
    v.addEventListener('change', function (e) { if (e.target.id === 'stt') { st.state = e.target.value; st.page = 1; renderList(); } });
  }

  /* ---------- 상세 ---------- */
  function descHtml(it) {
    var det = String(PW.safeHtml(it.detail || '')).trim(), h = '';
    if (it.simple) h += '<p class="vsimple">' + esc(it.simple) + '</p>';
    h += '<p class="vdesc">*상세설명</p>' + (det ? '<div class="vdetail">' + det + '</div>' : '<p class="vdetail" style="color:var(--mute)">등록된 상세설명이 없습니다.</p>');
    return h;
  }
  function renderDetail(it) {
    var run = stateKey(it) === 'run' && (+it.stock || 0) > 0;
    function sel(id, label, list) {
      return '<tr><th>' + label + '</th><td><select id="' + id + '" aria-label="' + label + '"><option value="">= 선택</option>' + list.map(function (o) { return '<option>' + esc(o) + '</option>'; }).join('') + '</select><p class="err" id="' + id + 'E" hidden>' + label + '을 선택하십시오.</p></td></tr>';
    }
    $('#view').innerHTML = '<div class="mview"><div class="pdetail"><div class="pcard__img" style="border-radius:20px">' + imgTag(it) + '</div><div>' +
      '<h2>[' + esc(it.shop || 'taobao') + '] ' + esc(it.name) + '</h2>' +
      '<table class="vtab"><tr><th>상품 가격</th><td class="mprice"><s>' + UI.yuan(cnyOf(it)) + '</s> <b>' + won(it) + '</b></td></tr>' +
      (it.brand ? '<tr><th>브랜드</th><td>' + esc(it.brand) + '</td></tr>' : '') + (it.origin ? '<tr><th>원산지</th><td>' + esc(it.origin) + '</td></tr>' : '') + '<tr><th>재고</th><td>' + (+it.stock || 0) + '개</td></tr>' +
      '<tr><th>판매기간</th><td>' + esc(saleText(it)) + '</td></tr><tr><th>상태</th><td>' + (run ? '판매중' : stateKey(it) === 'soon' ? '오픈예정' : '종료') + '</td></tr><tr><th>카테고리</th><td>' + esc(PW.mallCatPath(it.cat) || '기타') + '</td></tr>' +
      sel('oc', '색상', opt(it, 'color')) + sel('os', '사이즈', opt(it, 'size')) +
      '<tr><th>수량</th><td><span class="qtybox"><button type="button" data-q="-1" aria-label="수량 빼기">-</button><input type="number" id="qty" min="1" value="1" inputmode="numeric" aria-label="수량"><button type="button" data-q="1" aria-label="수량 더하기">+</button></span></td></tr></table>' +
      '<div class="vbtn"><button type="button" class="btn" id="toCart"' + (run ? '' : ' disabled') + '>장바구니담기</button><a class="btn btn--line" href="cart.html#mall">장바구니 이동</a><a class="btn btn--line" href="mall.html">목록</a></div>' +
      '</div></div>' + descHtml(it) + '</div><div class="vbtn" style="margin-top:22px"><a class="btn btn--line" href="mall.html">목록</a></div>';
    function qty() { var n = parseInt($('#qty').value, 10); return n >= 1 ? n : 1; }
    $('#view').addEventListener('click', function (e) { var b = e.target.closest('[data-q]'); if (b) $('#qty').value = Math.max(1, qty() + (+b.dataset.q)); });
    $('#toCart').addEventListener('click', function () {
      var bad = false;
      ['oc', 'os'].forEach(function (id) { $('#' + id + 'E').hidden = !!$('#' + id).value; if (!$('#' + id).value) bad = true; });
      if (bad) return;
      var color = $('#oc').value, size = $('#os').value, option = '색상 : ' + color + ' / 사이즈 : ' + size;
      var me0 = PW.me(), inCart = me0 ? ((me0.cart || []).filter(function (c) { return c.src === 'mall' && c.id === it.id; }).reduce(function (n, c) { return n + (+c.qty || 0); }, 0)) : 0;
      if (qty() + inCart > (+it.stock || 0)) { UI.toast('재고 ' + (+it.stock || 0) + '개를 넘게 담을 수 없습니다' + (inCart ? ' (장바구니에 ' + inCart + '개 담김)' : '') + '.'); return; }
      if (addCart({ src: 'mall', id: it.id, name: it.name, option: '색상 : ' + color + ' / 사이즈 : ' + size, color: color, size: size, qty: qty(), price: Math.round(krw(it) / fxNow() * 10000) / 10000, krw: krw(it), img: img(it), url: it.url || (location.origin + location.pathname + '?id=' + it.id), shop: it.shop === '1688' ? '1688' : it.shop === 'tmall' ? '티몰' : '타오바오' }))
        UI.modal('장바구니', '<p>장바구니에 담았습니다.</p><div class="actions"><a class="btn" href="cart.html#mall">장바구니 이동</a><button type="button" class="btn btn--line" data-close>닫기</button></div>');
    });
  }

  /* 관리자가 미니몰 메뉴를 꺼 두었으면(settings.menuOff) 주소로 직접 열어도 상품을 보이지 않고 닫힘 안내만 */
  if (((PW.db.settings || {}).menuOff || []).indexOf('mall') >= 0) {
    $('#view').innerHTML = '<div class="panel"><div class="empty" id="mallOff"><b>미니몰은 지금 운영하지 않습니다</b>상품 구매는 구매대행 신청을 이용해 주십시오.<br><a class="btn btn--sm" href="buy.html">구매대행 신청</a></div></div>';
    return;
  }
  var id = UI.qs('id'), it = id && items().filter(function (x) { return x.id === id; })[0];
  if (it && stateKey(it) !== 'off') { document.title = it.name + ' | 포스트윙'; renderDetail(it); } else { renderList(); bindList(); }
})();
