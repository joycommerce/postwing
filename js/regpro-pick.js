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
})();
