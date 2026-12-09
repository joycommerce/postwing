/* 1688 상품검색 (시안): 예시 상품 20개로 검색·정렬·거르기 → 상세(?id=) 옵션·수량별 단가 → 장바구니
   실제 1688 연동은 없음. 장바구니 형식은 mall.js·cart.js 와 같음(src:'1688', tiers 는 수량별 단가표) */
(function () {
  'use strict';
  var $ = UI.$, esc = UI.esc, S = PW.db.settings;
  /* 준비 중(12/9 운영 점검): 아래 상품은 예시 20개뿐이라 손님에게 보이지 않게 함. 1688 파트너 연결 뒤 이 줄을 지움 */
  if (!/[?&]preview=1/.test(location.search)) {
    $('#view').innerHTML = '<div class="panel"><div class="empty" style="padding:40px 12px"><b>1688 상품검색은 준비 중입니다</b>1688·타오바오에서 고른 상품은 <a href="buy.html">구매대행 신청서</a>에 상품 주소를 붙여 넣어 신청해 주십시오.<div class="actions" style="justify-content:center;margin-top:16px"><a class="btn" href="buy.html">구매대행 신청하기</a><a class="btn btn--line" href="index.html">홈으로</a></div></div></div>';
    return;
  }
  /* [분류, 한글 이름, 중국어 이름, 기본 단가(위안), 최소 주문, 월 판매량, 재구매율(%), 배송(0 없음·1 당일·24·48), HIT, 색상, 사이즈, 판매자] */
  var RAW = [
    ['의류', '여성 가을 니트 가디건 루즈핏', '女秋季针织开衫宽松外套', 38.5, 2, 9120, 31.4, 24, 1, ['베이지', '블랙', '그레이'], ['M', 'L', 'XL'], '광저우 의류 공장'],
    ['의류', '남성 오버핏 후드 집업', '男士宽松连帽拉链卫衣', 46, 2, 6840, 27.8, 48, 0, ['블랙', '네이비'], ['L', 'XL', '2XL'], '이우 의류 직판'],
    ['의류', '여성 와이드 데님 팬츠', '女士高腰阔腿牛仔裤', 52.8, 2, 5310, 22.6, 24, 1, ['라이트블루', '다크블루'], ['S', 'M', 'L'], '광저우 데님 센터'],
    ['의류', '아동 면 잠옷 세트', '儿童纯棉睡衣套装', 21.9, 5, 12800, 40.2, 0, 1, ['핑크', '블루'], ['100', '110', '120', '130'], '저장 아동복 공장'],
    ['가방', '미니 크로스 체인 가방', '小众链条斜挎包女', 29.5, 2, 7420, 19.5, 48, 0, ['블랙', '화이트'], [], '광저우 가방 도매'],
    ['가방', '대용량 방수 백팩', '大容量防水双肩包', 41, 1, 3980, 24.3, 24, 0, ['블랙', '그레이', '네이비'], [], '푸젠 가방 공장'],
    ['가방', '캔버스 에코백 토트', '帆布托特包购物袋', 9.8, 10, 25400, 35.1, 1, 1, ['아이보리', '블랙'], [], '이우 캔버스 직판'],
    ['신발', '여성 두꺼운 밑창 운동화', '女士厚底休闲运动鞋', 58, 1, 4210, 18.9, 48, 0, ['화이트', '핑크'], ['36', '37', '38', '39', '40'], '푸젠 신발 공장'],
    ['신발', '실내 겨울 솜 슬리퍼', '冬季室内保暖棉拖鞋', 12.6, 5, 31900, 44.7, 24, 1, ['그레이', '핑크', '브라운'], ['36-37', '38-39', '40-41'], '저장 슬리퍼 공장'],
    ['잡화', '스테인리스 보온 텀블러 500ml', '不锈钢保温杯500ml', 17.8, 3, 14600, 38.9, 24, 1, ['실버', '블랙', '화이트'], [], '영강 텀블러 공장'],
    ['잡화', '실리콘 핸드폰 케이스', '硅胶手机壳防摔', 3.2, 20, 88200, 52.3, 1, 1, ['블랙', '투명', '핑크'], ['아이폰 14', '아이폰 15'], '선전 케이스 공장'],
    ['잡화', '탁상용 LED 무드등', '桌面氛围小夜灯LED', 15.4, 3, 9650, 26.0, 48, 0, ['화이트', '웜'], [], '중산 조명 공장'],
    ['생활용품', '접이식 수납 박스 3종', '折叠收纳箱三件套', 24.5, 2, 11300, 29.4, 24, 0, ['그레이', '베이지'], ['소', '중', '대'], '타이저우 수납 직판'],
    ['생활용품', '주방 실리콘 조리 도구 세트', '硅胶厨具套装', 19.9, 3, 8870, 33.6, 24, 1, ['블랙', '레드'], [], '양강 주방용품'],
    ['생활용품', '욕실 흡착 선반', '浴室免打孔置物架', 11.3, 5, 17200, 41.8, 1, 0, ['화이트', '블랙'], [], '이우 욕실용품'],
    ['뷰티', '실리콘 미니 메이크업 브러시 세트', '化妆刷套装10支', 14.2, 5, 6930, 21.3, 48, 0, ['핑크', '블랙'], [], '광저우 화장용품'],
    ['뷰티', '메이크업 파우치 방수', '防水化妆包大容量', 8.9, 10, 20700, 30.5, 24, 0, ['블랙', '베이지', '핑크'], [], '광저우 파우치 공장'],
    ['전자', '무선 블루투스 이어폰', '无线蓝牙耳机降噪', 33, 2, 15800, 16.7, 24, 1, ['화이트', '블랙'], [], '선전 전자 공장'],
    ['전자', '고속 충전 케이블 1m 3개입', '快充数据线1米三条装', 7.5, 10, 43100, 47.2, 1, 1, ['블랙', '화이트'], ['Type-C', '라이트닝'], '선전 케이블 공장'],
    ['문구', '미끄럼 방지 필통 대용량', '大容量笔袋文具盒', 6.8, 10, 12900, 28.1, 48, 0, ['블루', '핑크', '그린'], [], '닝보 문구 도매']
  ];
  var ITEMS = RAW.map(function (r, i) {
    var p = r[3];
    return { id: String(612340000000 + i * 7919), cat: r[0], name: r[1], cn: r[2], price: p, min: r[4], sales: r[5], rep: r[6], ship: r[7], hit: !!r[8], colors: r[9], sizes: r[10], shop: r[11],
      tiers: [[r[4], p], [r[4] * 10, Math.round(p * 0.94 * 100) / 100], [r[4] * 50, Math.round(p * 0.88 * 100) / 100]] };
  });
  var CATS = ['전체'].concat(RAW.map(function (r) { return r[0]; }).filter(function (c, i, a) { return a.indexOf(c) === i; }));
  var HOT = ['접이식매트리스'];
  var st = { q: '', cat: '전체', sort: '', dir: 'desc', ship: { today: false, h24: false, h48: false }, hit: false, min: '', max: '', n: 20 };

  function img(it) { return 'https://picsum.photos/seed/pw-1688-' + it.id + '/400/400'; }
  function imgTag(it) { return '<img src="' + esc(img(it)) + '" alt="" loading="lazy" onerror="this.parentNode.textContent=\'NO IMAGE\'">'; }
  function unit(it, qty) { var p = it.tiers[0][1]; it.tiers.forEach(function (t) { if (qty >= t[0]) p = t[1]; }); return p; }
  function shipText(it) { return it.ship === 1 ? '당일배송' : it.ship ? it.ship + '시간 내 배송' : ''; }
  function addCart(row) {
    var me = PW.me();
    if (!me) { UI.toast('로그인 뒤에 담을 수 있습니다'); setTimeout(function () { location.href = 'login.html?next=' + encodeURIComponent('s1688.html' + location.search); }, 700); return false; }
    me.cart = me.cart || [];
    var same = me.cart.filter(function (c) { return c.src === row.src && c.id === row.id && c.option === row.option; })[0];
    if (same) { same.qty += row.qty; same.price = unit(row, same.qty); } else me.cart.push(row);
    PW.save(); return true;
  }

  /* ---------- 목록 ---------- */
  function result() {
    var q = st.q.trim().toLowerCase(), digits = (st.q.match(/\d{9,}/) || [''])[0];
    var rows = ITEMS.filter(function (it) {
      if (digits && it.id !== digits) return false;
      if (!digits && q && (it.name + ' ' + it.cn + ' ' + it.cat).toLowerCase().indexOf(q) < 0) return false;
      if (st.cat !== '전체' && it.cat !== st.cat) return false;
      if (st.ship.today && it.ship !== 1) return false;
      if (st.ship.h24 && !(it.ship === 1 || it.ship === 24)) return false;
      if (st.ship.h48 && !it.ship) return false;
      if (st.hit && !it.hit) return false;
      if (st.min !== '' && it.price < +st.min) return false;
      if (st.max !== '' && it.price > +st.max) return false;
      return true;
    });
    if (st.sort) { var k = { sales: 'sales', rep: 'rep', price: 'price' }[st.sort], d = st.dir === 'asc' ? 1 : -1; rows.sort(function (a, b) { return (a[k] - b[k]) * d; }); }
    return rows;
  }
  function sortBox(key, label) {
    return '<span class="sort">' + label + ' <button type="button" data-sort="' + key + '" data-dir="asc" aria-pressed="' + (st.sort === key && st.dir === 'asc') + '" aria-label="' + label + ' 낮은 순"><i class="ph ph-arrow-up"></i></button><button type="button" data-sort="' + key + '" data-dir="desc" aria-pressed="' + (st.sort === key && st.dir === 'desc') + '" aria-label="' + label + ' 높은 순"><i class="ph ph-arrow-down"></i></button></span>';
  }
  function renderList(focusQ) {
    var rows = result(), shown = rows.slice(0, st.n);
    var grid = shown.length ? '<div class="pgrid">' + shown.map(function (it) {
      return '<a class="pcard" href="s1688.html?id=' + it.id + '"><span class="pcard__img">' + imgTag(it) + '</span>' +
        '<span class="pcard__name">' + esc(it.name) + '</span><span class="pcard__price">¥<b>' + it.price.toFixed(2) + '</b></span>' +
        '<span class="pcard__imp">수입 시 예상 가격 : <em>' + Math.round(it.price * S.fx.CNY).toLocaleString('ko-KR') + ' 원화</em></span>' +
        '<span class="pcard__foot"><span>월 판매량:' + it.sales + '</span><span>재구매율:' + it.rep + '%</span></span></a>';
    }).join('') + '</div>' : '<div class="empty"><b>검색 결과가 없습니다</b></div>';
    $('#view').innerHTML =
      '<p class="note" style="margin-bottom:16px"><i class="ph ph-info" aria-hidden="true"></i><span>시안: 예시 상품입니다. 실제 서비스에서는 1688 검색 결과가 나옵니다</span></p>' +
      '<form id="sf" class="shead"><div class="sbox"><input type="text" id="q" placeholder="1688상품 URL 또는 상품명(한/중/영)을 입력해 주세요." value="' + esc(st.q) + '" aria-label="검색어">' +
      '<label title="이미지로 검색"><i class="ph ph-camera" aria-hidden="true"></i><input type="file" id="imgq" accept="image/*" hidden></label><button type="submit" aria-label="검색"><i class="ph ph-magnifying-glass"></i></button></div>' +
      '<span class="hotkw"><b>HOT</b>' + HOT.slice(0, 1).map(function (h) { return '<a data-hot="' + esc(h) + '">' + esc(h) + '</a>'; }).join('') + '</span></form>' +
      '<div class="sfilter"><div class="row">' + sortBox('sales', '월 판매량') + sortBox('rep', '재 구매율') +
      '<label class="check"><input type="checkbox" data-ship="today"' + (st.ship.today ? ' checked' : '') + '>당일배송</label><label class="check"><input type="checkbox" data-ship="h24"' + (st.ship.h24 ? ' checked' : '') + '>24시간 내 배송</label>' +
      '<label class="check"><input type="checkbox" data-ship="h48"' + (st.ship.h48 ? ' checked' : '') + '>48시간 내 배송</label><label class="check"><input type="checkbox" id="hit"' + (st.hit ? ' checked' : '') + '>HIT 상품</label></div>' +
      '<div class="row">' + sortBox('price', '상품금액') + '<span>단가</span><input type="number" id="pmin" min="0" placeholder="MIN" value="' + esc(st.min) + '" aria-label="최저 단가">위안 ~ <input type="number" id="pmax" min="0" placeholder="MAX" value="' + esc(st.max) + '" aria-label="최고 단가">위안' +
      '<button type="button" class="btn btn--line btn--xs" id="go"><i class="ph ph-magnifying-glass"></i> 검색</button><button type="button" class="btn btn--ghost btn--xs" data-reset><i class="ph ph-arrow-counter-clockwise"></i> 리셋</button>' +
      '<span class="cnt">상품진열 ' + [20, 30, 50].map(function (n) { return '<button type="button" data-n="' + n + '" aria-pressed="' + (st.n === n) + '">' + n + '개</button>'; }).join('') + '</span></div></div>' +
      '<p style="margin:12px 0 0;font-size:13px">검색 결과 ' + rows.length + '개</p>' + grid;
    if (focusQ) { var q = $('#q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  }
  function readFilters() { st.min = $('#pmin').value; st.max = $('#pmax').value; st.q = $('#q').value; }
  function bindList() {
    var v = $('#view');
    v.addEventListener('submit', function (e) { e.preventDefault(); readFilters(); renderList(); });
    v.addEventListener('click', function (e) {
      var t = e.target;
      var s = t.closest('[data-sort]'), c = t.closest('[data-cat]'), n = t.closest('[data-n]'), h = t.closest('[data-hot]');
      if (s) { readFilters(); if (st.sort === s.dataset.sort && st.dir === s.dataset.dir) st.sort = ''; else { st.sort = s.dataset.sort; st.dir = s.dataset.dir; } renderList(); }
      else if (c) { readFilters(); st.cat = c.dataset.cat; renderList(); }
      else if (n) { readFilters(); st.n = +n.dataset.n; renderList(); }
      else if (h) { st.q = h.dataset.hot; renderList(); }
      else if (t.closest('#go')) { readFilters(); renderList(); }
      else if (t.closest('[data-reset]')) { st = { q: '', cat: '전체', sort: '', dir: 'desc', ship: { today: false, h24: false, h48: false }, hit: false, min: '', max: '', n: 20 }; renderList(); }
    });
    v.addEventListener('change', function (e) {
      var t = e.target;
      if (t.dataset.ship) { readFilters(); st.ship[t.dataset.ship] = t.checked; renderList(); }
      else if (t.id === 'hit') { readFilters(); st.hit = t.checked; renderList(); }
      else if (t.id === 'imgq' && t.files[0]) { UI.toast('시안: 이미지 검색은 실제 서비스에서 동작합니다'); t.value = ''; }
    });
  }

  /* ---------- 상세 ---------- */
  function renderDetail(it) {
    function sel(id, label, list) {
      return '<dt>' + label + '<span style="color:#C62828"> *</span></dt><dd><select id="' + id + '" aria-label="' + label + '"><option value="">' + label + ' 선택</option>' +
        list.map(function (o) { return '<option>' + esc(o) + '</option>'; }).join('') + '</select><p class="err" id="' + id + 'E" hidden>' + label + '을 골라 주십시오</p></dd>';
    }
    $('#view').innerHTML = '<p class="note" style="margin-bottom:16px"><i class="ph ph-info" aria-hidden="true"></i><span>시안: 예시 상품입니다. 실제 서비스에서는 1688 상품 정보가 나옵니다</span></p>' +
      '<div class="pdetail"><div class="pcard__img">' + imgTag(it) + '</div><div><section class="panel" style="padding-top:0"><h2 class="panel__title">' + esc(it.name) + '</h2>' +
      '<dl class="dl"><dt>원문 상품명</dt><dd>' + esc(it.cn) + '</dd><dt>판매자</dt><dd>' + esc(it.shop) + '</dd><dt>최소 주문 수량</dt><dd>' + it.min + '개</dd>' +
      '<dt>월 판매량</dt><dd>' + it.sales.toLocaleString('ko-KR') + '개 · 재구매율 ' + it.rep + '%' + (it.hit ? ' <span class="chip chip--go">HIT</span>' : '') + '</dd>' +
      '<dt>중국 내 배송</dt><dd>' + esc(shipText(it) || '일반 배송') + '</dd>' +
      '<dt>수량별 단가</dt><dd><table class="tier" id="tier"><thead><tr><th>수량</th>' + it.tiers.map(function (t, i) { return '<th>' + t[0] + '개' + (i < it.tiers.length - 1 ? ' ~' : ' 이상') + '</th>'; }).join('') + '</tr></thead><tbody><tr><td>단가</td>' +
      it.tiers.map(function (t, i) { return '<td data-t="' + i + '">¥' + t[1].toFixed(2) + '</td>'; }).join('') + '</tr></tbody></table></dd>' +
      (it.colors.length ? sel('oc', '색상', it.colors) : '') + (it.sizes.length ? sel('os', '사이즈', it.sizes) : '') +
      '<dt>수량</dt><dd><span class="qtybox"><button type="button" data-q="-1" aria-label="수량 빼기">-</button><input type="number" id="qty" min="' + it.min + '" value="' + it.min + '" inputmode="numeric" aria-label="수량"><button type="button" data-q="1" aria-label="수량 더하기">+</button></span> <small style="color:var(--mute)">최소 ' + it.min + '개부터</small></dd>' +
      '<dt>단가·합계</dt><dd id="tot"></dd></dl>' +
      '<div class="actions" style="margin-top:16px"><button type="button" class="btn" id="toCart">장바구니담기</button><a class="btn btn--line" href="cart.html#1688">장바구니 이동</a><a class="btn btn--line" href="s1688.html">목록</a></div></section></div></div>';
    function qty() { var n = parseInt($('#qty').value, 10); return n >= it.min ? n : it.min; }
    function total() {
      var q = qty(), u = unit(it, q); $('#tot').innerHTML = '¥' + u.toFixed(2) + ' x ' + q + '개 = <b style="font-size:18px">¥' + (u * q).toFixed(2) + '</b> <span style="color:var(--mute)">(' + PW.won(u * q * S.fx.CNY) + ')</span>';
      var on = 0; it.tiers.forEach(function (t, i) { if (q >= t[0]) on = i; });
      UI.$$('#tier td[data-t]').forEach(function (td) { td.parentNode.className = ''; }); var cur = $('#tier td[data-t="' + on + '"]'); UI.$$('#tier td[data-t]').forEach(function (td) { td.style.background = ''; td.style.fontWeight = ''; });
      cur.style.background = 'color-mix(in srgb,var(--accent) 12%,#fff)'; cur.style.fontWeight = '800';
    }
    total();
    $('#view').addEventListener('click', function (e) { var b = e.target.closest('[data-q]'); if (b) { $('#qty').value = Math.max(it.min, qty() + (+b.dataset.q)); total(); } });
    $('#qty').addEventListener('input', total); $('#qty').addEventListener('change', function () { $('#qty').value = qty(); total(); });
    function pick() {
      var bad = false;
      ['oc', 'os'].forEach(function (id) { var s = $('#' + id); if (!s) return; $('#' + id + 'E').hidden = !!s.value; if (!s.value) bad = true; });
      if (bad) return null;
      var color = $('#oc') ? $('#oc').value : '', size = $('#os') ? $('#os').value : '', q = qty();
      return { src: '1688', id: it.id, name: it.name, option: [color && '색상 : ' + color, size && '사이즈 : ' + size].filter(Boolean).join(' / '), color: color, size: size, qty: q, price: unit(it, q),
        tiers: it.tiers, min: it.min, img: img(it), url: 'https://detail.1688.com/offer/' + it.id + '.html', shop: '1688' };
    }
    $('#toCart').addEventListener('click', function () { var r = pick(); if (r && addCart(r)) UI.modal('장바구니', '<p>1688 장바구니에 담았습니다.</p><div class="actions"><a class="btn" href="cart.html#1688">장바구니 이동</a><button type="button" class="btn btn--line" data-close>닫기</button></div>'); });
  }

  var id = UI.qs('id'), it = id && ITEMS.filter(function (x) { return x.id === id; })[0];
  if (it) { document.title = it.name + ' | 포스트윙'; renderDetail(it); } else { renderList(); bindList(); }
})();
