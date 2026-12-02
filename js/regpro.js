/* 등록 상품 관리 + 엑셀 등록. 자료: 회원 객체 regPros[{id, code, shop, name, nameEn, category, hs, customsId, price, color, size, url, img, barcode, created}] */
(function () {
  'use strict';
  var me0 = PW.me(); if (!me0) return;
  var esc = UI.esc, $ = UI.$, PER = 10, page = 1, q = { code: '', name: '' }, checked = {};
  var HANGUL = /[가-힣ㄱ-ㅎㅏ-ㅣ]/;

  function mine() { var m = PW.me(); return m.regPros || []; }
  function save(arr) { return PW.updateMember(me0.id, { regPros: arr }); }
  function items() { return (PW.db.settings.customsItems || []).filter(function (c) { return c.use !== false; }); }
  function uid() { return 'rp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function split(s) { return window.PWRegPro.split(s); }

  /* ---------- 탭 ---------- */
  function tab(name) {
    $('#ptitle').textContent = name === 'excel' ? '등록 상품 엑셀 등록' : '등록 상품 관리';
    ['list', 'excel'].forEach(function (k) { $('#pane_' + k).hidden = k !== name; $('#tab_' + k).setAttribute('aria-selected', String(k === name)); });
  }
  UI.$$('[data-tab]').forEach(function (b) { b.addEventListener('click', function () { tab(b.dataset.tab); history.replaceState(null, '', '#' + b.dataset.tab); }); });
  window.addEventListener('hashchange', function () { tab(location.hash === '#excel' ? 'excel' : 'list'); });
  tab(location.hash === '#excel' ? 'excel' : 'list');

  /* ---------- 목록 ---------- */
  function filtered() {
    return mine().filter(function (r) {
      return (!q.code || String(r.code || '').toLowerCase().indexOf(q.code.toLowerCase()) >= 0) &&
        (!q.name || (String(r.name || '') + ' ' + String(r.nameEn || '')).toLowerCase().indexOf(q.name.toLowerCase()) >= 0);
    }).sort(function (a, b) { return String(b.created || '').localeCompare(String(a.created || '')); });
  }
  function render() {
    var all = mine(), f = filtered(), pages = Math.max(1, Math.ceil(f.length / PER)); if (page > pages) page = pages;
    $('#total').textContent = 'Total : ' + f.length;
    var cur = f.slice((page - 1) * PER, page * PER);
    if (!all.length) $('#list').innerHTML = '<div class="empty"><b>등록한 상품이 없습니다</b>자주 쓰는 상품을 미리 등록하면 신청서에서 불러와 바로 쓸 수 있습니다.<br><button type="button" class="btn btn--sm" data-act="add">상품등록</button></div>';
    else if (!f.length) $('#list').innerHTML = '<div class="empty"><b>검색 결과가 없습니다</b>상품코드나 상품명을 바꿔 다시 검색해 주십시오.</div>';
    else $('#list').innerHTML = '<div class="table-wrap"><table class="table table--cards"><thead><tr><th style="width:36px"><input type="checkbox" id="chkAll" aria-label="이 쪽 전체 선택"></th><th style="width:50px">No</th><th style="width:80px">이미지</th><th style="text-align:left">상품정보</th><th style="width:150px">등록일</th><th style="width:110px"></th></tr></thead><tbody>' +
      cur.map(function (r, i) {
        var no = f.length - ((page - 1) * PER + i);
        return '<tr data-id="' + esc(r.id) + '"><td data-th=""><input type="checkbox" data-chk' + (checked[r.id] ? ' checked' : '') + ' aria-label="선택"></td><td data-th="No" style="text-align:center">' + no + '</td>' +
          '<td data-th="" style="text-align:center"><span class="rp-img">' + (r.img ? '<img src="' + esc(r.img) + '" alt="">' : '<i class="ph ph-image" aria-hidden="true"></i>') + '</span></td>' +
          '<td data-th="" class="rp-info" style="text-align:left"><b>상품코드 : ' + esc(r.code || '') + '</b><div class="rp-meta">' + esc(r.shop || '') + ' / ' + esc(r.nameEn || r.name || '') + (r.name && r.nameEn ? ' (' + esc(r.name) + ')' : '') + ' / <b>' + UI.yuan(r.price) + '</b></div>' +
          '<div><span class="rp-chip">색상 : ' + esc(r.color || '') + '</span><span class="rp-chip">사이즈 : ' + esc(r.size || '') + '</span>' + (r.category ? '<span class="rp-chip">' + esc(r.category) + '</span>' : '') + (r.barcode ? '<span class="rp-chip">바코드 : ' + esc(r.barcode) + '</span>' : '') + '</div></td>' +
          '<td data-th="등록일" style="text-align:center">' + esc(String(r.created || '').slice(0, 16)) + '</td><td data-th="" style="text-align:center"><button type="button" class="btn btn--line btn--xs" data-act="edit" aria-label="수정"><i class="ph ph-pencil-simple" aria-hidden="true"></i> 수정</button> <button type="button" class="btn btn--danger btn--xs" data-act="del" aria-label="삭제"><i class="ph ph-trash" aria-hidden="true"></i></button></td></tr>';
      }).join('') + '</tbody></table></div>';
    var pg = '';
    if (pages > 1) { for (var p = 1; p <= pages; p++) pg += '<button type="button" data-p="' + p + '"' + (p === page ? ' aria-current="true"' : '') + '>' + p + '</button>'; }
    $('#pager').innerHTML = pg;
    var n = Object.keys(checked).filter(function (k) { return checked[k]; }).length;
    $('#delSel').textContent = n ? '선택 삭제 (' + n + ')' : '선택 삭제';
  }

  $('#sf').addEventListener('submit', function (e) { e.preventDefault(); q.code = $('#s_code').value.trim(); q.name = $('#s_name').value.trim(); page = 1; render(); });
  $('#pager').addEventListener('click', function (e) { var b = e.target.closest('[data-p]'); if (b) { page = +b.dataset.p; render(); } });
  $('#add').addEventListener('click', function () { form(null); });
  $('#delSel').addEventListener('click', function () {
    var ids = Object.keys(checked).filter(function (k) { return checked[k]; });
    if (!ids.length) { UI.toast('삭제할 상품을 먼저 체크해 주십시오.'); return; }
    if (!confirm('선택한 등록 상품 ' + ids.length + '개를 삭제하시겠습니까?')) return;
    save(mine().filter(function (r) { return ids.indexOf(r.id) < 0; })); checked = {}; UI.toast(ids.length + '개를 삭제했습니다.'); render();
  });
  $('#list').addEventListener('click', function (e) {
    var a = e.target.closest('[data-act]'); if (!a) return;
    if (a.dataset.act === 'add') return form(null);
    var tr = a.closest('tr'), id = tr.dataset.id;
    if (a.dataset.act === 'edit') form(id);
    if (a.dataset.act === 'del') { if (!confirm('선택한 등록 상품을 삭제하시겠습니까?')) return; save(mine().filter(function (r) { return r.id !== id; })); delete checked[id]; UI.toast('삭제했습니다.'); render(); }
  });
  $('#list').addEventListener('change', function (e) {
    if (e.target.id === 'chkAll') { UI.$$('[data-chk]', $('#list')).forEach(function (c) { c.checked = e.target.checked; checked[c.closest('tr').dataset.id] = e.target.checked; }); render(); return; }
    if (e.target.matches('[data-chk]')) { checked[e.target.closest('tr').dataset.id] = e.target.checked; var n = Object.keys(checked).filter(function (k) { return checked[k]; }).length; $('#delSel').textContent = n ? '선택 삭제 (' + n + ')' : '선택 삭제'; }
  });

  /* ---------- 등록·수정 팝업 ---------- */
  function form(id) {
    var r = id ? mine().filter(function (x) { return x.id === id; })[0] : {}; if (!r) return;
    var ci = items(), cats = {};
    ci.forEach(function (c) { (cats[c.cat] = cats[c.cat] || []).push(c); });
    var sel = '<option value="">통관품목 선택</option>' + Object.keys(cats).map(function (k) { return '<optgroup label="' + esc(k) + '">' + cats[k].map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === r.customsId ? ' selected' : '') + '>' + esc(k) + '> ' + esc(c.name) + '</option>'; }).join('') + '</optgroup>'; }).join('');
    var imgv = r.img || '';
    var el = UI.modal(id ? '등록상품 수정' : '상품등록',
      '<form id="rf" novalidate><div class="form-grid">' +
      '<div class="f"><label for="f_code">상품코드</label><input type="text" id="f_code" maxlength="30" value="' + esc(r.code || '') + '"></div>' +
      '<div class="f"><label for="f_shop">쇼핑몰</label><input type="text" id="f_shop" maxlength="100" placeholder="예: taobao.com" value="' + esc(r.shop || '') + '"></div>' +
      '<div class="f"><label for="f_name">상품명</label><input type="text" id="f_name" maxlength="100" value="' + esc(r.name || '') + '"></div>' +
      '<div class="f"><label for="f_nameEn">상품명 영문<span class="req">*</span></label><input type="text" id="f_nameEn" maxlength="100" value="' + esc(r.nameEn || '') + '"><small>특수문자, 한글 입력 금지</small></div>' +
      '<div class="f f--12"><label for="f_cat">통관품목</label><select id="f_cat">' + sel + '</select></div>' +
      '<div class="f"><label for="f_price">단가(¥)<span class="req">*</span></label><input type="number" id="f_price" min="0" step="0.01" inputmode="decimal" value="' + esc(r.price == null ? '' : r.price) + '"></div>' +
      '<div class="f"><label for="f_barcode">쿠팡 상품 바코드</label><input type="text" id="f_barcode" maxlength="30" value="' + esc(r.barcode || '') + '"></div>' +
      '<div class="f"><label for="f_color">색상<span class="req">*</span></label><input type="text" id="f_color" maxlength="100" placeholder="예: black, white, red" value="' + esc(r.color || '') + '"><small>여러 개는 쉼표로 이어 적습니다.</small></div>' +
      '<div class="f"><label for="f_size">사이즈<span class="req">*</span></label><input type="text" id="f_size" maxlength="100" placeholder="예: S, M, L" value="' + esc(r.size || '') + '"></div>' +
      '<div class="f f--12"><label for="f_url">상품URL</label><input type="text" id="f_url" maxlength="500" value="' + esc(r.url || '') + '"></div>' +
      '<div class="f f--12"><label for="f_img">이미지URL</label><div class="with-btn"><input type="text" id="f_img" maxlength="500" value="' + esc(/^data:/.test(imgv) ? '' : imgv) + '"><label class="btn btn--line btn--sm" for="f_file" style="cursor:pointer">이미지 업로드</label><input type="file" id="f_file" accept="image/*" hidden></div><small id="f_imgnote">' + (/^data:/.test(imgv) ? '올린 이미지를 쓰고 있습니다.' : '주소를 적거나 이미지를 올려 주십시오.') + '</small></div>' +
      '</div><div class="actions"><button type="submit" class="btn">' + (id ? '수정' : '등록') + '</button><button type="button" class="btn btn--ink" data-close>닫기</button></div></form>');
    var up = /^data:/.test(imgv) ? imgv : '';
    var f = function (k) { return el.querySelector('#f_' + k); };
    f('cat').addEventListener('change', function () {
      var c = ci.filter(function (x) { return x.id === f('cat').value; })[0];
      if (c && !f('nameEn').value.trim()) f('nameEn').value = c.nameEn || '';
    });
    f('file').addEventListener('change', function () {
      var file = f('file').files[0]; if (!file) return;
      var rd = new FileReader();
      rd.onload = function () {
        var im = new Image();
        im.onload = function () { var s = Math.min(1, 200 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); up = c.toDataURL('image/jpeg', .8); f('img').value = ''; f('imgnote').textContent = '이미지를 올렸습니다: ' + file.name; };
        im.src = rd.result;
      }; rd.readAsDataURL(file);
    });
    el.querySelector('#rf').addEventListener('submit', function (e) {
      e.preventDefault();
      var bad = null, err = function (k, t) { UI.fieldError(f(k), t); if (t && !bad) bad = f(k); };
      var en = f('nameEn').value.trim(), price = parseFloat(f('price').value);
      err('cat', !f('cat').value ? '통관품목을 선택하십시오.' : '');
      err('nameEn', !en ? '상품명을 영문으로 적어 주십시오.' : HANGUL.test(en) ? '영문 칸에 한글이 들어 있습니다. 영문으로 고쳐 주십시오.' : '');
      err('price', !(price >= 1) ? '단가를 입력하십시오(단가는 최소 1입니다)' : '');
      err('color', !f('color').value.trim() ? '색상을 적어 주십시오. 없으면 One Color 로 적습니다.' : '');
      err('size', !f('size').value.trim() ? '사이즈를 적어 주십시오. 없으면 One Size 로 적습니다.' : '');
      err('img', !f('img').value.trim() && !up ? '이미지URL을 입력하십시오.' : '');
      if (bad) { bad.focus(); UI.toast((bad.closest('.f') || bad.parentNode).querySelector('.err').textContent); return; }
      if (!window.confirm('등록상품을 저장하시겠습니까?')) return;
      var c = ci.filter(function (x) { return x.id === f('cat').value; })[0];
      var row = { id: r.id || uid(), code: f('code').value.trim(), shop: f('shop').value.trim(), name: f('name').value.trim(), nameEn: en, category: c ? c.cat : '', customsId: c ? c.id : '', hs: c ? c.hs : '',
        price: Math.round(price * 100) / 100, color: f('color').value.trim(), size: f('size').value.trim(), url: f('url').value.trim(), img: f('img').value.trim() || up, barcode: f('barcode').value.trim(), created: r.created || PW.now() };
      var arr = mine().slice();
      if (id) arr = arr.map(function (x) { return x.id === id ? row : x; }); else arr.unshift(row);
      var res = save(arr); if (!res.ok) { UI.toast(res.why || '저장하지 못했습니다.'); return; }
      el.close(); UI.toast(id ? '수정했습니다.' : '등록했습니다.'); render();
    });
  }

  /* ---------- 엑셀(CSV) 등록 ---------- */
  var COLS = ['상품코드', '쇼핑몰', '상품명', '상품명 영문', '통관품목', '단가(¥)', '색상', '사이즈', '상품URL', '이미지URL', '쿠팡 상품 바코드'];
  var parsed = [];
  $('#sample').addEventListener('click', function () {
    var ex = items()[0] || {};
    XL.download('등록상품_엑셀_샘플.xlsx', [COLS, ['A100', 'taobao.com', '원피스', 'Dress', ex.name || '', 25.5, 'black, white', 'S, M, L', 'https://item.taobao.com/item.htm?id=1', 'https://img.example.com/1.jpg', '8809000000011']], '등록상품');
    UI.toast('샘플 파일을 내려받았습니다.');
  });
  function csvRows(text) {
    text = String(text || '').replace(/^﻿/, '');
    var first = text.split(/\r?\n/)[0] || '', d = first.indexOf('\t') >= 0 ? '\t' : ',', rows = [], row = [], cur = '', inq = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (inq) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else inq = false; } else cur += ch; }
      else if (ch === '"') inq = true;
      else if (ch === d) { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; rows.push(row); row = []; }
      else cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return String(c).trim(); }); });
  }
  function preview() {
    var text = $('#xtext').value, rows = csvRows(text);
    parsed = []; $('#xgo').disabled = true;
    if (rows.length < 2) { $('#xprevbox').innerHTML = '<div class="note note--warn" style="margin-top:12px">제목 줄 아래에 상품이 한 줄 이상 있어야 합니다. 샘플을 내려받아 같은 순서로 적어 주십시오.</div>'; return; }
    var ci = items(), errs = 0;
    var body = rows.slice(1).map(function (c, i) {
      var g = function (k) { return String(c[k] == null ? '' : c[k]).trim(); }, e = [];
      var price = parseFloat(g(5)), cat = g(4) ? ci.filter(function (x) { return x.name === g(4); })[0] : null;
      if (!g(3)) e.push('영문 상품명이 없습니다'); else if (HANGUL.test(g(3))) e.push('영문 상품명에 한글이 있습니다');
      if (g(4) && !cat) e.push('통관품목 이름이 목록에 없습니다');
      if (!(price >= 0.1)) e.push('단가는 0.1 이상이어야 합니다');
      if (!g(6)) e.push('색상이 없습니다'); if (!g(7)) e.push('사이즈가 없습니다');
      if (e.length) errs++;
      else parsed.push({ id: uid(), code: g(0), shop: g(1), name: g(2), nameEn: g(3), category: cat ? cat.cat : '', customsId: cat ? cat.id : '', hs: cat ? cat.hs : '', price: Math.round(price * 100) / 100, color: g(6), size: g(7), url: g(8), img: g(9), barcode: g(10), created: PW.now() });
      return '<tr><td data-th="줄">' + (i + 2) + '</td><td data-th="상품코드">' + esc(g(0)) + '</td><td data-th="상품명">' + esc(g(3) || g(2)) + '</td><td class="num" data-th="단가">' + esc(g(5)) + '</td><td data-th="색상 / 사이즈">' + esc(g(6)) + ' / ' + esc(g(7)) + '</td><td data-th="확인" class="' + (e.length ? 'bad' : '') + '">' + (e.length ? esc(e.join(', ')) : '등록 가능') + '</td></tr>';
    }).join('');
    $('#xprevbox').innerHTML = '<div class="panel" style="margin-top:16px;padding-top:0"><h2 class="panel__title">미리보기 <small>' + (rows.length - 1) + '줄 중 ' + parsed.length + '줄 등록 가능' + (errs ? ', ' + errs + '줄 고쳐야 함' : '') + '</small></h2><div class="table-wrap xl-prev"><table class="table table--cards"><thead><tr><th>줄</th><th>상품코드</th><th>상품명</th><th>단가</th><th>색상 / 사이즈</th><th>확인</th></tr></thead><tbody>' + body + '</tbody></table></div></div>';
    $('#xgo').disabled = !(parsed.length && !errs);
    if (errs) UI.toast('오류가 있는 줄을 고친 뒤 다시 미리보기를 눌러 주십시오.');
  }
  $('#xprev').addEventListener('click', preview);
  $('#xfile').addEventListener('change', function () {
    var f = $('#xfile').files[0]; if (!f) return;
    if (f.size > 10 * 1024 * 1024) { UI.toast('파일은 10MB 까지 올릴 수 있습니다.'); return; }
    if (/\.xls$/i.test(f.name)) { UI.toast('예전 엑셀(.xls) 파일은 .xlsx 로 다시 저장해 올려 주십시오.'); return; }
    if (/\.xlsx$/i.test(f.name)) {
      var rx = new FileReader();
      rx.onload = function () { XL.read(rx.result).then(function (rows) { $('#xtext').value = rows.map(function (r) { return r.map(function (c) { c = String(c == null ? '' : c); return /[",\t\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join('\t'); }).join('\n'); $('#fname').textContent = f.name; preview(); }, function (e) { UI.toast('엑셀 파일을 읽지 못했습니다. ' + (e && e.message || '')); }); };
      rx.readAsArrayBuffer(f); return;
    }
    var rd = new FileReader(); rd.onload = function () { $('#xtext').value = rd.result; $('#fname').textContent = f.name; preview(); }; rd.readAsText(f, 'utf-8');
  });
  $('#xgo').addEventListener('click', function () {
    if (!parsed.length) { UI.toast('엑셀 파일을 먼저 선택해 주십시오.'); return; }
    if (!confirm(parsed.length + '개 상품을 등록하시겠습니까?')) return;
    var n = parsed.length; save(parsed.concat(mine()));
    parsed = []; $('#xtext').value = ''; $('#xprevbox').innerHTML = ''; $('#xgo').disabled = true; $('#fname').textContent = '파일 최대 크기 : 10 MB';
    UI.toast(n + '개 상품을 등록했습니다.'); render(); tab('list'); history.replaceState(null, '', '#list');
  });

  PW.on(render); render();
})();
