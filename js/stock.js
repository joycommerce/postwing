/* 재고 신청 + 재고 관리. 자료: 주문 type 'stock' (PW.requestStock / PW.shipFromStock / PW.stockUses).
   재고번호: 신청서 번호, 한 신청서에 상품이 여러 줄이면 -1, -2 가 붙음 */
(function () {
  'use strict';
  var me0 = PW.me(); if (!me0) return;
  UI.$('#side').innerHTML = UI.side();
  var esc = UI.esc, $ = UI.$, S = PW.db.settings, HANGUL = /[가-힣ㄱ-ㅎㅏ-ㅣ]/;
  var ST = { STOCK_REQ: ['REQ', '재고신청', 'wait'], STOCK_ERR: ['ERR', '오류입고', 'err'], STOCK_IN: ['IN', '입고완료', 'go'], STOCK_READY: ['READY', '사용가능', 'done'], STOCK_OUT: ['OUT', '재고소진', 'mute'] };
  var GOODS = { REQ: 'before', ERR: 'before', IN: 'before', READY: 'done', OUT: 'out' }, GOODS_NAME = { before: '검수전', done: '검수완료', out: '재고소진' };
  var DEST = { ROCKET: '쿠팡 로켓그로스', NAVER: '네이버 N배송(3PL)', '3PL': '3PL·자사 창고', HOME: '직접 입력' };
  var PER = 10, page = 1, flowSel = 'all', filt = {}, sel = {};
  (function () { var f0 = UI.qs('flow'); if (['all', 'REQ', 'ERR', 'IN', 'READY', 'OUT', 'USE'].indexOf(f0) >= 0) flowSel = f0; })();   // 마이페이지 건수판 재고관리 칸에서 넘어옴 (stock.html?flow=READY#list)      // sel['주문번호:줄'] = 보낼 수량
  var editId = '', centerId = (S.centers.filter(function (c) { return c.use !== false; })[0] || S.centers[0]).id, rows = [];

  /* ================= 탭 ================= */
  function tab(name) {
    if (name === 'bulk' && !$('#pane_bulk')) name = 'apply';
    ['apply', 'list', 'bulk'].forEach(function (k) { if (!$('#pane_' + k)) return; $('#pane_' + k).hidden = k !== name; $('#tab_' + k).setAttribute('aria-selected', String(k === name)); });
    $('#ptitle').textContent = name === 'list' ? '재고 관리' : name === 'bulk' ? '재고 엑셀 대량등록' : '재고 신청';
    if (name === 'list') renderList();
  }
  UI.$$('[data-tab]').forEach(function (b) { b.addEventListener('click', function () { tab(b.dataset.tab); history.replaceState(null, '', '#' + b.dataset.tab); }); });
  function hashTab() { return location.hash === '#list' ? 'list' : location.hash === '#bulk' ? 'bulk' : 'apply'; }   // 7차: #bulk = 엑셀 대량등록(stockxls.js)
  window.addEventListener('hashchange', function () { tab(hashTab()); });

  /* ================= 재고 신청 ================= */
  function blank() { return { shop: '', brand: '', shopOrderNo: '', tracking: '', category: '', customsId: '', hs: '', nameEn: '', qty: 1, price: '', color: '', size: '', url: '', img: '', barcode: '', q: '' }; }
  function customs() { return (S.customsItems || []).filter(function (c) { return c.use !== false; }); }
  function customsOpts(r) {
    var key = (r.q || '').trim().toLowerCase(), cur = r.customsId, out = '<option value="">= 통관품목 선택</option>';
    customs().forEach(function (c) {
      if (c.id !== cur && key && (c.name + ' ' + c.cat + ' ' + (c.nameEn || '')).toLowerCase().indexOf(key) < 0) return;
      out += '<option value="' + esc(c.id) + '"' + (c.id === cur ? ' selected' : '') + '>' + esc(c.cat) + '> ' + esc(c.name) + '</option>';
    });
    return out;
  }
  function drawCenters() {
    $('#centers').innerHTML = S.centers.filter(function (c) { return c.use !== false; }).map(function (c) {
      return '<label><input type="radio" name="center" value="' + esc(c.id) + '"' + (c.id === centerId ? ' checked' : '') + '><span>' + esc(c.name) + '</span></label>';
    }).join('');
  }
  $('#centers').addEventListener('change', function (e) { if (e.target.name === 'center') centerId = e.target.value; });

  function rowHtml(r, i) {
    var f = function (k, label, cls, input, small) { return '<div class="f ' + cls + '">' + '<label for="r' + i + k + '" class="sr">' + label + '</label>' + input + (small || '') + '</div>'; };
    var t = function (k, ph, extra, type) { return '<input type="' + (type || 'text') + '" id="r' + i + k + '" data-k="' + k + '" placeholder="' + ph + '" value="' + esc(/^data:/.test(r[k] || '') ? '' : r[k]) + '" ' + (extra || '') + '>'; };
    return '<div class="srow" data-i="' + i + '"><div class="srow__bar"><b>상품정보 ' + (rows.length > 1 ? (i + 1) + ' ' : '') + '<small>* 적색 테두리 필수항목</small></b><span class="srow__tools">' +
      '<button type="button" class="btn btn--ink btn--xs" data-act="reg"><i class="ph ph-bookmarks-simple" aria-hidden="true"></i> 등록상품 불러오기</button>' +
      '<button type="button" class="btn btn--ink btn--xs" data-act="basket"><i class="ph ph-clipboard-text" aria-hidden="true"></i> 오더내역복사</button>' +
      '<button type="button" class="btn btn--line btn--xs" data-act="copy" aria-label="복사" title="복사"><i class="ph ph-copy" aria-hidden="true"></i></button>' +
      '<button type="button" class="btn btn--line btn--xs" data-act="add" aria-label="추가" title="추가"><i class="ph ph-plus-square" aria-hidden="true"></i></button>' +
      '<button type="button" class="btn btn--line btn--xs" data-act="del" aria-label="삭제" title="삭제"><i class="ph ph-trash" aria-hidden="true"></i></button></span></div>' +
      '<div class="srow__body"><div class="srow__img"><span class="srow__pic">' + (r.img ? '<img src="' + esc(r.img) + '" alt="">' : '<i class="ph ph-image" aria-hidden="true"></i>') + '</span>' +
      '<label class="btn btn--sm" for="r' + i + 'file" style="cursor:pointer">이미지 업로드</label><input type="file" id="r' + i + 'file" data-file accept="image/*" hidden></div>' +
      '<div class="form-grid">' +
      f('shop', '쇼핑몰 URL', '', t('shop', '쇼핑몰 URL', 'maxlength="100"')) +
      f('brand', '브랜드', '', t('brand', '브랜드', 'maxlength="100"')) +
      f('q', '통관품목 검색', '', '<input type="text" id="r' + i + 'q" data-k="q" placeholder="통관품목 검색" value="' + esc(r.q) + '">') +
      f('customsId', '통관품목 선택', 'rq', '<select id="r' + i + 'customsId" data-k="customsId">' + customsOpts(r) + '</select>') +
      f('tracking', '트래킹번호', 'rq', t('tracking', '트래킹번호(Tracking No)', 'maxlength="40"')) +
      f('shopOrderNo', '주문번호', '', t('shopOrderNo', '주문번호 Order No.', 'maxlength="40"')) +
      f('nameEn', '상품명 영문', 'f--12 rq', t('nameEn', '상품명 영문', 'maxlength="100"'), '<small style="color:#C62828">* 정확한 작성을 해주셔야 통관지연을 막을 수 있습니다.(특수문자, 한글 입력 금지)</small>') +
      f('qty', '수량', 'f--3 rq', t('qty', '수량', 'min="1" step="1" inputmode="numeric"', 'number')) +
      f('price', '단가(¥)', 'f--3 rq', t('price', '단가(¥)', 'min="0" step="0.01" inputmode="decimal"', 'number')) +
      f('color', '색상', 'f--3 rq', t('color', '색상', 'maxlength="40"')) +
      f('size', '사이즈', 'f--3 rq', t('size', '사이즈', 'maxlength="40"')) +
      f('url', '상품URL', 'f--12', t('url', '상품URL', 'maxlength="500"')) +
      f('img', '이미지URL', 'f--12 rq', t('img', '이미지URL', 'maxlength="500"')) +
      f('barcode', '쿠팡 상품 바코드', 'f--12', t('barcode', '쿠팡 상품 바코드', 'maxlength="30"'), '<small>쿠팡 로켓그로스로 보낼 상품이면 바코드를 적어 두십시오. 입고 때 상품과 맞춰 봅니다.</small>') +
      '</div></div></div>';
  }
  function locked(r) { return r._i != null && r._lock; }
  function drawRows() {
    $('#rows').innerHTML = rows.map(rowHtml).join('');
    UI.$$('.srow', $('#rows')).forEach(function (el) {
      var r = rows[+el.dataset.i]; if (!locked(r)) return;
      UI.$$('input,select', el).forEach(function (x) { x.disabled = true; });
      UI.$$('[data-act=reg],[data-act=basket],[data-act=del]', el).forEach(function (x) { x.hidden = true; });
      var lb = el.querySelector('label[for$=file]'); if (lb) lb.style.display = 'none';
      var bar = el.querySelector('.srow__bar b'); if (bar) bar.insertAdjacentHTML('beforeend', ' <span class="chip chip--done">입고됨 · 수정할 수 없습니다</span>');
    });
  }

  $('#rows').addEventListener('input', function (e) {
    var k = e.target.dataset.k; if (!k) return; var i = +e.target.closest('.srow').dataset.i, r = rows[i];
    r[k] = e.target.value; UI.fieldError(e.target, '');
    if (k === 'q') { var s = e.target.closest('.srow').querySelector('[data-k=customsId]'); s.innerHTML = customsOpts(r); }
    if (k === 'img') { var p = e.target.closest('.srow').querySelector('.srow__pic'); p.innerHTML = r.img ? '<img src="' + esc(r.img) + '" alt="">' : '<i class="ph ph-image" aria-hidden="true"></i>'; }
  });
  $('#rows').addEventListener('change', function (e) {
    var row = e.target.closest('.srow'); if (!row) return; var i = +row.dataset.i, r = rows[i];
    if (e.target.dataset.k === 'customsId') {
      var c = customs().filter(function (x) { return x.id === e.target.value; })[0];
      r.customsId = e.target.value; r.category = c ? c.cat : ''; r.hs = c ? c.hs : '';
      if (c) { r.nameEn = c.nameEn || r.nameEn; var n = row.querySelector('[data-k=nameEn]'); n.value = r.nameEn; UI.fieldError(n, ''); }
      UI.fieldError(e.target, '');
    }
    if (e.target.matches('[data-file]')) {
      var file = e.target.files[0]; if (!file) return;
      var rd = new FileReader();
      rd.onload = function () {
        var im = new Image();
        im.onload = function () {
          var s = Math.min(1, 240 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); r.img = c.toDataURL('image/jpeg', .8); sync(); drawRows(); UI.toast('이미지를 올렸습니다.');
        }; im.src = rd.result;
      }; rd.readAsDataURL(file);
    }
  });
  /* 화면에 적힌 값이 rows 와 같게(다시 그리기 전에 부름) — input 이벤트가 이미 맞춰 두므로 안전장치 */
  function sync() { UI.$$('.srow', $('#rows')).forEach(function (el) { var r = rows[+el.dataset.i]; UI.$$('[data-k]', el).forEach(function (x) { if (x.dataset.k === 'img' && /^data:/.test(r.img || '')) return; r[x.dataset.k] = x.value; }); }); }

  $('#rows').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return; var i = +b.closest('.srow').dataset.i; sync();
    if (b.dataset.act === 'add') { rows.splice(i + 1, 0, blank()); drawRows(); }
    if (b.dataset.act === 'copy') { var c = JSON.parse(JSON.stringify(rows[i])); delete c._i; delete c._lock; c.tracking = ''; rows.splice(i + 1, 0, c); drawRows(); UI.toast('상품 줄을 복사했습니다. 트래킹번호를 새로 적어 주십시오.'); }
    if (b.dataset.act === 'del') { if (locked(rows[i])) { UI.toast('입고된 상품은 지울 수 없습니다.'); return; } if (rows.length <= 1) { UI.toast('더 이상 삭제할 수 없습니다. 상품은 최소 1개는 있어야 합니다.'); return; } rows.splice(i, 1); drawRows(); }
    if (b.dataset.act === 'basket') {      // 타오바오/1688 오더내역 붙여넣기(통관품목은 비워 둠 — 아름 재고 신청서)
      PWBasket.open(function (list) {
        sync();
        list.forEach(function (p) {
          var r = blank(); r.shop = p.shop || ''; r.brand = p.brand || ''; r.shopOrderNo = p.shopOrderNo || ''; r.nameEn = p.nameEn || ''; r.qty = p.qty || 1; r.price = p.price || ''; r.color = p.color || ''; r.size = p.size || ''; r.url = p.url || ''; r.img = p.img || '';
          if (!rows.some(function (x) { return x.nameEn || x.tracking || x.img || x.url; })) rows[0] = r; else rows.push(r);
        });
        drawRows(); UI.toast('상품 ' + list.length + '줄을 넣었습니다. 통관품목과 트래킹번호를 적어 주십시오.');
      });
    }
    if (b.dataset.act === 'reg') {
      PWRegPro.pick(function (list) {
        sync();
        list.forEach(function (p) {
          var r = { shop: p.shop || '', brand: '', shopOrderNo: '', tracking: '', category: p.category || '', customsId: p.customsId || '', hs: p.hs || '', nameEn: p.nameEn || p.name || '', qty: p.qty || 1, price: p.price, color: p.color || '', size: p.size || '', url: p.url || '', img: p.img || '', barcode: p.barcode || '', q: '' };
          var last = rows[rows.length - 1];
          if (!rows.some(function (x) { return x.nameEn || x.tracking || x.img; }) ) rows[0] = r;   // 비어 있는 첫 줄이면 그 줄을 씀
          else rows.push(r);
        });
        drawRows(); UI.toast('등록 상품 ' + list.length + '개를 넣었습니다. 트래킹번호를 적어 주십시오.');
      });
    }
  });

  function validate() {
    sync(); var first = null, count = 0;
    var bad = function (el, t) { UI.fieldError(el, t); if (t) { count++; if (!first) first = el; } };
    var els = UI.$$('.srow', $('#rows')), seen = {};
    rows.forEach(function (r, i) {
      var el = els[i], q = function (k) { return el.querySelector('[data-k=' + k + ']'); };
      if (locked(r)) { var lt = PW.norm(r.tracking); if (lt) seen[lt] = 1; return; }
      var trk = PW.norm(r.tracking), hit = trk ? PW.findByTracking(r.tracking) : null;
      if (hit && hit.order.id === editId) hit = null;
      bad(q('tracking'), !trk ? '트래킹번호를 입력하십시오.' : seen[trk] ? '이번 신청서 안에 같은 트래킹번호가 있습니다. 같은 트래킹번호에 여러 상품이면 [트래킹번호-1] 식으로 바꿔 신청해 주십시오.' : hit ? '이미 등록된 트래킹번호입니다. (' + hit.order.id + ')' : '');
      if (trk) seen[trk] = 1;
      bad(q('customsId'), !r.customsId ? '통관품목을 선택하십시오.' : '');
      bad(q('nameEn'), !r.nameEn.trim() ? '상품명을 입력하십시오. 영문으로 적어 주십시오.' : HANGUL.test(r.nameEn) ? '영문 칸에 한글이 들어 있습니다. 영문으로 고쳐 주십시오.' : '');
      bad(q('qty'), !(Math.floor(+r.qty) >= 1) ? '수량을 입력하십시오. 최소 수량은 1입니다.' : '');
      bad(q('price'), !(+r.price >= 1) ? '단가를 입력하십시오. 재고 신청은 단가가 최소 1입니다.' : '');
      bad(q('color'), !String(r.color).trim() ? '색상을 입력하십시오. 없으면 One Color 로 적습니다.' : '');
      bad(q('size'), !String(r.size).trim() ? '사이즈를 입력하십시오. 없으면 One Size 로 적습니다.' : '');
      bad(q('img'), !String(r.img).trim() ? '이미지URL을 입력하시거나 이미지 업로드를 이용하십시오.' : '');
    });
    if (first) { first.scrollIntoView({ block: 'center' }); first.focus(); UI.toast('빨간 글씨의 칸 ' + count + '곳을 고쳐 주십시오.'); }
    return !first;
  }
  function itemsOut() {
    return rows.map(function (r) {
      return { shop: r.shop.trim(), brand: r.brand.trim(), shopOrderNo: r.shopOrderNo.trim(), tracking: r.tracking.trim(), category: r.category, hs: r.hs, name: r.nameEn.trim(), nameEn: r.nameEn.trim(),
        qty: Math.floor(+r.qty), price: Math.round(+r.price * 100) / 100, color: r.color.trim(), size: r.size.trim(), url: r.url.trim(), img: r.img.trim(), barcode: r.barcode.trim() };
    });
  }
  var busy = false;
  $('#submit').addEventListener('click', function () {
    if (busy) { UI.toast('재고 신청서를 등록하는 중입니다. 잠시만 기다려 주십시오.'); return; }
    if (!validate()) return;
    if (!confirm(editId ? '재고 신청서를 수정하시겠습니까?' : '재고 신청을 하시겠습니까?')) return;
    busy = true;
    try {
      if (editId) {
        var o = PW.order(editId);
        if (!o || o.status !== 'STOCK_REQ') { UI.toast('재고신청 상태에서만 수정할 수 있습니다.'); return; }
        var outs = itemsOut(), its = rows.map(function (r, k) {
          var old = r._i != null ? o.items[r._i] : null;
          if (old && (locked(r) || old.state !== 'WAIT')) return old;                 // 입고된 줄은 그대로(상태·남은 수량·입고 정보 보존)
          var n = outs[k]; n.state = 'WAIT'; n.remain = n.qty; n.rack = ''; n.inAt = '';
          return old ? Object.assign({}, old, n) : n;
        });
        var anyIn = its.some(function (i) { return i.state !== 'WAIT'; });
        if (!PW.updateOrder(editId, { items: its, centerId: anyIn ? o.centerId : centerId, centerMemo: $('#memo').value.trim() }, '회원')) { UI.toast('수정하지 못했습니다. ' + (PW.updateOrder.why || '')); return; }
        UI.toast('재고 신청을 수정했습니다.');
      } else {
        var r = PW.requestStock({ memberId: me0.id, centerId: centerId, items: itemsOut(), memo: $('#memo').value.trim(), actor: '회원' });
        if (!r.ok) { UI.toast(r.why || '재고 신청을 하지 못했습니다.'); return; }
        (PW.afterSync || function (f) { f(function (x) { return x; }); })(function (rid) { var sid = rid(r.id); UI.toast('재고 신청을 했습니다. 재고번호 ' + ((PW.stockNo && PW.order(sid) && PW.stockNo(sid)) || sid)); });   // 서버 모드: 서버 번호로
      }
      resetForm(); flowSel = 'all'; page = 1; tab('list'); history.replaceState(null, '', '#list');
    } finally { busy = false; }
  });
  $('#cancelEdit').addEventListener('click', function () { resetForm(); tab('list'); history.replaceState(null, '', '#list'); });
  function resetForm() {
    editId = ''; rows = [blank()]; $('#memo').value = ''; centerId = (S.centers.filter(function (c) { return c.use !== false; })[0] || S.centers[0]).id;
    $('#editnote').innerHTML = ''; $('#submit').textContent = '재고신청'; $('#cancelEdit').hidden = true; drawCenters(); drawRows();
  }
  function startEdit(id) {
    var o = PW.order(id); if (!o || o.status !== 'STOCK_REQ') { UI.toast('재고신청 상태에서만 수정할 수 있습니다.'); return; }
    editId = id; centerId = o.centerId; $('#memo').value = o.centerMemo || '';
    rows = o.items.map(function (i, idx) { var r = blank(); ['shop', 'brand', 'shopOrderNo', 'tracking', 'category', 'hs', 'nameEn', 'qty', 'price', 'color', 'size', 'url', 'img', 'barcode'].forEach(function (k) { if (i[k] != null) r[k] = i[k]; }); if (!r.nameEn) r.nameEn = i.name || '';
      var c = customs().filter(function (x) { return x.cat === i.category && (x.hs === i.hs || !i.hs); })[0]; r.customsId = c ? c.id : ''; r._i = idx; r._lock = i.state !== 'WAIT'; return r; });
    $('#editnote').innerHTML = '<div class="note" style="margin-bottom:12px"><i class="ph ph-pencil-simple" aria-hidden="true"></i><span>재고번호 ' + esc((PW.stockNo && PW.stockNo(o)) || id) + ' 를 수정하고 있습니다. 이미 입고된 상품 줄은 고칠 수 없고 입고 전 줄만 고칠 수 있습니다.</span></div>';
    $('#submit').textContent = '수정 저장'; $('#cancelEdit').hidden = false; drawCenters(); drawRows();
    var anyLock = rows.some(locked); UI.$$('input[name=center]', $('#centers')).forEach(function (x) { x.disabled = anyLock; }); tab('apply'); history.replaceState(null, '', '#apply');
  }

  /* ================= 재고 관리 ================= */
  function stockRows() {
    var out = [];
    PW.stockOrders(me0.id).forEach(function (o) {
      if (!ST[o.status]) return;
      o.items.forEach(function (it, idx) { out.push({ o: o, it: it, idx: idx, no: (PW.stockNo ? PW.stockNo(o) || o.id : o.id) + (o.items.length > 1 ? '-' + (idx + 1) : ''), st: ST[o.status][0], goods: PW.stockProState ? ({ WAIT: 'before', DONE: 'done', OUT: 'out' })[PW.stockProState(o, it)] || GOODS[ST[o.status][0]] : GOODS[ST[o.status][0]] }); });
    });
    return out.sort(function (a, b) { return String(b.o.created).localeCompare(String(a.o.created)) || a.idx - b.idx; });
  }
  function matches(r) {
    var f = filt, o = r.o, it = r.it;
    if (flowSel !== 'all' && flowSel !== 'USE' && r.st !== flowSel) return false;
    if (f.center && o.centerId !== f.center) return false;
    if (f.state && r.st !== f.state) return false;
    if (f.goods && (r.goods || GOODS[r.st]) !== f.goods) return false;
    if (f.from && String(o.created).slice(0, 10) < f.from) return false;
    if (f.to && String(o.created).slice(0, 10) > f.to) return false;
    if (f.no && r.no.toLowerCase().indexOf(f.no.toLowerCase()) < 0) return false;
    if (f.trk && PW.norm(it.tracking).indexOf(PW.norm(f.trk)) < 0) return false;
    if (f.name && (String(it.name || '') + ' ' + String(it.nameEn || '')).toLowerCase().indexOf(f.name.toLowerCase()) < 0) return false;
    return true;
  }
  function won(n) { return Math.round((n || 0) * 100) / 100; }
  function yuan(n) { return '￥' + won(n).toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

  function drawFlow(all) {
    var cnt = { all: all.length, REQ: 0, ERR: 0, IN: 0, READY: 0, OUT: 0 };
    all.forEach(function (r) { cnt[r.st]++; });
    var uses = PW.stockUses().filter(function (u) { return u.memberId === me0.id; });
    var defs = [['all', '재고전체내역'], ['REQ', '재고신청'], ['ERR', '오류입고'], ['IN', '입고완료'], ['READY', '사용가능'], ['OUT', '재고소진'], ['USE', '재고배송내역']];
    $('#flow').innerHTML = defs.map(function (d) {
      return '<button type="button" data-flow="' + d[0] + '" aria-pressed="' + (flowSel === d[0]) + '"' + (d[0] === 'ERR' && cnt.ERR ? ' class="is-wait"' : '') + '><span>' + d[1] + '</span><b>' + (d[0] === 'USE' ? uses.length : cnt[d[0]]) + '</b></button>';
    }).join('');
    return uses;
  }
  $('#flow').addEventListener('click', function (e) { var b = e.target.closest('[data-flow]'); if (!b) return; flowSel = b.dataset.flow; page = 1; renderList(); });
  $('#s_center').innerHTML += S.centers.filter(function (c) { return c.use !== false; }).map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join('');
  $('#sf').addEventListener('submit', function (e) {
    e.preventDefault(); filt = { center: $('#s_center').value, state: $('#s_state').value, goods: $('#s_goods').value, from: $('#s_from').value, to: $('#s_to').value, no: $('#s_no').value.trim(), trk: $('#s_trk').value.trim(), name: $('#s_name').value.trim() };
    if (filt.state) flowSel = 'all'; page = 1; renderList();
  });
  $('#pager').addEventListener('click', function (e) { var b = e.target.closest('[data-p]'); if (b) { page = +b.dataset.p; renderList(); } });

  function selCount() { return Object.keys(sel).filter(function (k) { return +sel[k] > 0; }).length; }
  function renderList() {
    if ($('#pane_list').hidden) return;
    var all = stockRows(), uses = drawFlow(all), pg = '';
    $('#shipBtn').hidden = flowSel === 'USE';
    if (flowSel === 'USE') {
      var u = uses.slice().sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); }), flat = [];
      u.forEach(function (x) { x.lines.forEach(function (l) { flat.push({ u: x, l: l }); }); });
      $('#total').textContent = 'Total : ' + flat.length; $('#pager').innerHTML = '';
      $('#list').innerHTML = !flat.length ? '<div class="empty"><b>재고배송내역이 없습니다</b>사용가능 재고에서 수량을 골라 배송 신청하면 이곳에 쌓입니다.</div>' :
        '<div class="table-wrap"><table class="table table--cards"><thead><tr><th>등록일</th><th style="text-align:left">재고정보</th><th class="num">수량</th><th class="num">남은 수량</th><th>배송 주문</th></tr></thead><tbody>' + flat.map(function (x) {
          var so = x.u.stockOrderId, n = (PW.order(so) || { items: [] }).items.length;
          return '<tr><td data-th="배송 신청일">' + esc(x.u.at) + '</td><td data-th="상품" style="text-align:left"><b>' + esc(((PW.stockNo && PW.stockNo(so)) || so) + (n > 1 ? '-' + (x.l.idx + 1) : '')) + '</b> ' + esc(x.l.name) + (x.u.kind === '반품' ? ' <span class="chip chip--err">반품</span>' : '') + '</td><td class="num" data-th="수량">' + x.l.qty + '개</td><td class="num" data-th="남은 수량">' + x.l.remain + '개</td><td data-th="배송 주문"><a href="order.html?id=' + encodeURIComponent(x.u.orderId) + '">' + esc(x.u.orderId) + '</a></td></tr>';
        }).join('') + '</tbody></table></div>';
      return;
    }
    var f = all.filter(matches), pages = Math.max(1, Math.ceil(f.length / PER)); if (page > pages) page = pages;
    var cur = f.slice((page - 1) * PER, page * PER);
    $('#total').textContent = 'Total : ' + f.length;
    if (!all.length) $('#list').innerHTML = '<div class="empty"><b>신청한 재고가 없습니다</b>중국에서 보낼 물건을 먼저 센터에 입고시켜 두면 이곳에서 관리합니다.<br><button type="button" class="btn btn--sm" id="goApply">재고 신청하기</button></div>';
    else if (!f.length) $('#list').innerHTML = '<div class="empty"><b>조건에 맞는 재고가 없습니다</b>검색 조건을 바꿔 다시 검색해 주십시오.</div>';
    else $('#list').innerHTML = '<div class="table-wrap"><table class="table table--cards"><thead><tr><th style="width:50px">No</th><th style="width:80px">이미지</th><th style="text-align:left">재고정보</th><th style="width:230px">상태</th><th style="width:120px"></th></tr></thead><tbody>' + cur.map(function (r, i) {
      var it = r.it, o = r.o, key = o.id + ':' + r.idx, ready = r.st === 'READY' && (+it.remain || 0) > 0, s = ST[o.status], qtyTxt;
      qtyTxt = ((r.st === 'READY' || r.st === 'OUT') ? (+it.remain || 0) : it.qty) + ' 개';
      var ship = ready ? '<div class="st-ship"><label class="check"><input type="checkbox" data-ship="' + esc(key) + '"' + (sel[key] > 0 ? ' checked' : '') + '><span>배송</span></label><input type="number" min="1" max="' + it.remain + '" data-shipqty="' + esc(key) + '" value="' + (sel[key] > 0 ? sel[key] : it.remain) + '" aria-label="배송 수량"' + (sel[key] > 0 ? '' : ' disabled') + '><small>개</small></div>' : '';
      var btns = r.st === 'REQ' ? '<button type="button" class="btn btn--line btn--xs" data-edit="' + esc(o.id) + '" aria-label="수정"><i class="ph ph-pencil-simple" aria-hidden="true"></i> 수정</button> <button type="button" class="btn btn--danger btn--xs" data-del="' + esc(o.id) + '" aria-label="삭제"><i class="ph ph-trash" aria-hidden="true"></i></button>' : '';
      return '<tr><td data-th="" style="text-align:center">' + (f.length - ((page - 1) * PER + i)) + '</td><td data-th="" style="text-align:center"><span class="st-img">' + (it.img ? '<img src="' + esc(it.img) + '" alt="">' : '<i class="ph ph-image" aria-hidden="true"></i>') + '</span></td>' +
        '<td data-th="" class="st-info" style="text-align:left"><b class="no">재고번호 ' + esc(r.no) + '</b>' + (it.tracking ? '<span class="st-tag">' + esc(it.tracking) + '</span>' : '') + '<div>' + esc(it.nameEn || it.name || '') + '</div>' +
        '<div>' + qtyTxt + ' / ' + yuan(it.price) + ' = ' + yuan(Math.round(it.price * ((r.st === 'READY' || r.st === 'OUT') ? (+it.remain || 0) : it.qty) * 100) / 100) +   // 9차(s6): 아름 「단가 × 남은수량」
         '</div><div>' + (it.color ? '<span class="st-chip">' + esc(it.color) + '</span>' : '') + (it.size ? '<span class="st-chip">' + esc(it.size) + '</span>' : '') + (it.barcode ? '<span class="st-chip">바코드 ' + esc(it.barcode) + '</span>' : '') + '</div>' + ship + '</td>' +
        '<td data-th="상태" style="text-align:center"><div style="display:grid;grid-template-columns:auto auto auto;gap:2px 12px;justify-content:end;font-size:12.5px;text-align:right"><span style="color:#777">등록일</span><span style="color:#777">재고상태</span><span style="color:#777">상품상태</span><span>' + esc(String(o.created).slice(0, 16)) + '</span><span>' + s[1] + '</span><span>' + GOODS_NAME[r.goods || GOODS[r.st]] + '</span></div>' + (r.st === 'ERR' && (it.errReason || o.errReason) ? '<div style="font-size:12.5px;color:#B3261E">' + esc(it.errReason || o.errReason) + '</div>' : '') + '</td>' +
        '<td data-th="" style="text-align:center">' + btns + '</td></tr>';
    }).join('') + '</tbody></table></div>';
    for (var p = 1; p <= pages && pages > 1; p++) pg += '<button type="button" data-p="' + p + '"' + (p === page ? ' aria-current="true"' : '') + '>' + p + '</button>';
    $('#pager').innerHTML = pg; updShip();
  }
  function updShip() { var n = selCount(); $('#shipBtn').disabled = !n; $('#shipBtn').textContent = n ? '선택 재고 배송 신청 (' + n + ')' : '선택 재고 배송 신청'; }

  $('#list').addEventListener('click', function (e) {
    if (e.target.closest('#goApply')) { tab('apply'); history.replaceState(null, '', '#apply'); return; }
    var ed = e.target.closest('[data-edit]'); if (ed) return startEdit(ed.dataset.edit);
    var dl = e.target.closest('[data-del]');
    if (dl) {
      var o = PW.order(dl.dataset.del), n = o ? o.items.length : 0;
      if (!confirm(n > 1 ? '이 재고 신청서에 묶인 상품 ' + n + '줄이 모두 삭제됩니다. 삭제하시겠습니까?' : '선택한 재고를 삭제하시겠습니까?')) return;
      var r = PW.setStatus(dl.dataset.del, 'CANCEL', '회원'); UI.toast(r && r.ok === false ? (r.why || '삭제할 수 없는 재고입니다.') : '삭제했습니다.'); renderList();
    }
  });
  $('#list').addEventListener('change', function (e) {
    var c = e.target.closest('[data-ship]');
    if (c) { var k = c.dataset.ship, q = c.closest('.st-ship').querySelector('[data-shipqty]'); q.disabled = !c.checked; if (c.checked) sel[k] = Math.max(1, Math.min(+q.max, Math.floor(+q.value) || 1)); else delete sel[k]; updShip(); return; }
    var q2 = e.target.closest('[data-shipqty]');
    if (q2) { var v = Math.max(1, Math.min(+q2.max, Math.floor(+q2.value) || 1)); q2.value = v; sel[q2.dataset.shipqty] = v; }
  });

  /* ----- 배송 신청 팝업 ----- */
  $('#shipBtn').addEventListener('click', function () {
    var groups = {}, lines = [];
    Object.keys(sel).forEach(function (k) {
      var p = k.split(':'), o = PW.order(p[0]), it = o && o.items[+p[1]]; if (!o || !it || !(+sel[k] > 0)) return;
      (groups[o.id] = groups[o.id] || []).push({ idx: +p[1], qty: +sel[k] }); lines.push({ o: o, it: it, qty: +sel[k] });
    });
    if (!lines.length) { UI.toast('배송할 재고를 먼저 체크해 주십시오.'); return; }
    var total = lines.reduce(function (s, l) { return s + l.qty; }, 0);
    var el = UI.modal('재고에서 배송 신청',
      '<div class="table-wrap" style="margin-bottom:12px"><table class="table"><thead><tr><th style="text-align:left">상품</th><th class="num">보낼 수량</th></tr></thead><tbody>' +
      lines.map(function (l) { return '<tr><td style="text-align:left">' + esc(l.it.nameEn || l.it.name) + ' <small>(' + esc(l.o.id) + ')</small></td><td class="num">' + l.qty + '개</td></tr>'; }).join('') + '<tr><td style="text-align:left"><b>합계</b></td><td class="num"><b>' + total + '개</b></td></tr></tbody></table></div>' +
      '<div class="form-grid"><div class="f f--12"><span class="label">받을 곳</span><div class="seg" id="sd_dest">' + ['HOME', 'ROCKET', 'NAVER'].map(function (k, i) { return '<label><input type="radio" name="sd" value="' + k + '"' + (i === (me0.kind === 'biz' ? 1 : 0) ? ' checked' : '') + '><span>' + DEST[k] + '</span></label>'; }).join('') + '</div></div>' +
      '<div class="f" id="sd_cn"><label for="sd_center">물류센터 이름</label><input type="text" id="sd_center" maxlength="40" placeholder="예: 동탄1센터"></div>' +
      '<div class="f" id="sd_bk"><label for="sd_book">입고 예약일</label><input type="date" id="sd_book"></div>' +
      '<div class="f f--12" id="sd_dm"><label for="sd_dom">국내 배송 방식</label><select id="sd_dom"><option value="">= 국내 배송 방식 선택</option>' + Object.keys(PW.DOMESTIC || {}).map(function (k) { return '<option value="' + k + '">' + esc(PW.DOMESTIC[k]) + '</option>'; }).join('') + '</select><small>밀크런은 박스 세 변 합 1,600mm · 20kg 미만, 직접 보내기(택배)는 2,500mm · 30kg 미만입니다.</small></div>' +
      '<div class="f f--12"><label for="sd_memo">요청사항</label><input type="text" id="sd_memo" maxlength="100"></div></div>' +
      '<p class="note" style="margin-top:12px"><i class="ph ph-info" aria-hidden="true"></i><span>배송 신청서가 새로 만들어지며 운송방식과 받는 사람은 신청서에서 확인하고 고칠 수 있습니다. 재고 ' + Object.keys(groups).length + '건이 각각 한 건의 배송 신청서가 됩니다.</span></p>' +
      '<div class="actions"><button type="button" class="btn" id="sd_go">배송 신청</button><button type="button" class="btn btn--ink" data-close>닫기</button></div>');
    function picked() { var c = el.querySelector('[name=sd]:checked'); return c ? c.value : 'HOME'; }
    function dt() { var t = picked(); el.querySelector('#sd_cn').hidden = t === 'HOME'; el.querySelector('#sd_bk').hidden = t !== 'ROCKET' && t !== 'NAVER'; el.querySelector('#sd_dm').hidden = t === 'HOME'; }
    el.querySelector('#sd_dest').addEventListener('change', dt); dt();
    el.querySelector('#sd_go').addEventListener('click', function () {
      var t = picked(), ids = [], err = '', dom = t === 'HOME' ? '' : el.querySelector('#sd_dom').value;
      if (t !== 'HOME' && !el.querySelector('#sd_center').value.trim()) { UI.fieldError(el.querySelector('#sd_center'), '물류센터 이름을 적어 주십시오'); return; }
      Object.keys(groups).forEach(function (oid) {
        if (err) return;
        var r = PW.shipFromStock(oid, groups[oid], { memberId: me0.id, dest: { type: t, centerName: t === 'HOME' ? '' : el.querySelector('#sd_center').value.trim(), bookingDate: t === 'HOME' ? '' : el.querySelector('#sd_book').value, domestic: dom, memo: '재고에서 출고' }, centerMemo: el.querySelector('#sd_memo').value.trim() }, '회원');
        if (r.ok) ids.push(r.id); else err = r.why || '배송 신청을 하지 못했습니다.';
      });
      sel = {}; el.close(); renderList();
      if (err) UI.toast((ids.length ? ids.length + '건은 신청됐고, ' : '') + err); else (PW.afterSync || function (f) { f(function (x) { return x; }); })(function (rid) { UI.toast('배송 신청서 ' + ids.map(rid).join(', ') + ' 를 만들었습니다.'); });
    });
  });

  /* ================= 시작 ================= */
  resetForm(); PW.on(renderList);
  tab(hashTab());
})();
