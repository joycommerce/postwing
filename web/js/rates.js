/* 요금 화면: 배송비 계산기 + 요율표 + 부가서비스 + 수수료. 숫자는 전부 PW.db.settings 와 PW.calcFee 에서 읽음 */
(function () {
  'use strict';
  var $ = UI.$, esc = UI.esc;
  var S = function () { return PW.db.settings; };
  var state = { centerId: null, methodId: null, boxes: [{ w: '', l: '', wd: '', h: '' }], addons: {}, tab: null };

  function num(v) { var n = parseFloat(v); return isFinite(n) && n > 0 ? n : 0; }
  function fmt(n) { return (Math.round(n * 1000) / 1000).toLocaleString('ko-KR'); }
  function unitName(m) { return m === 'LCL' ? 'CBM' : 'kg'; }
  function methodName(id) { return (PW.METHODS[id] || {}).name || id; }
  function center() { return PW.center(state.centerId); }
  function activeCenters() { return S().centers.filter(function (c) { return c.use !== false; }); }
  var AUTO = { MULTIBOX: 1, ISLAND: 1, BIZ_CUSTOMS: 1 };       // 신청서에서 고르지 않고 조건에 따라 붙는 요금
  function shownAddons(forCalc) { return S().addons.filter(function (a) { return a.pick !== false || (AUTO[a.code] && !(forCalc && a.code === 'MULTIBOX')); }); }

  /* ---------- 계산기 ---------- */
  function initCenter() {
    var cs = activeCenters();
    if (!cs.length) { $('#calc').innerHTML = '<div class="empty"><b>지금 이용할 수 있는 센터가 없습니다</b></div>'; $('#table').hidden = true; state.none = true; return; }
    state.centerId = cs[0].id;
    $('#calc-center').innerHTML = cs.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>'; }).join('');
    $('#calc-center').addEventListener('change', function () { state.centerId = this.value; renderMethods(); renderRateTable(); recalc(); });
    if (cs.length < 2) $('#center-wrap').hidden = true;
    renderMethods();
  }
  function renderMethods() {
    var ms = center().methods;
    if (ms.indexOf(state.methodId) < 0) state.methodId = ms[0];
    $('#calc-method').innerHTML = ms.map(function (m) {
      return '<label><input type="radio" name="method" value="' + m + '"' + (m === state.methodId ? ' checked' : '') + '><span>' + esc(methodName(m)) + '</span></label>';
    }).join('');
    $$m().forEach(function (r) { r.addEventListener('change', function () { state.methodId = r.value; state.tab = r.value; renderTabs(); renderRateTable(); recalc(); }); });
    state.tab = state.methodId;
    renderMethodHelp();
  }
  function $$m() { return UI.$$('input[name=method]'); }
  function renderMethodHelp() {
    var h = { SEA: '실제 무게로 계산합니다.', AIR: '실제 무게와 부피무게 중 큰 쪽으로 계산합니다.', LCL: '박스 부피(CBM)로 계산합니다.' }[state.methodId] || '';
    $('#method-help').textContent = h;
    $('#vol-help').textContent = '부피무게 = 가로 × 세로 × 높이(cm) ÷ ' + PW.VOL_DIVISOR.toLocaleString('ko-KR');
  }

  function renderBoxes() {
    var wrap = $('#boxes');
    wrap.innerHTML = state.boxes.map(function (b, i) {
      return '<div class="calc-box" data-i="' + i + '"><div class="calc-box__head"><span>박스 ' + (i + 1) + '</span>' +
        '<button type="button" class="btn btn--danger btn--xs box-del"' + (state.boxes.length < 2 ? ' disabled' : '') + ' aria-label="박스 ' + (i + 1) + ' 삭제"><i class="ph ph-trash" aria-hidden="true"></i> 삭제</button></div>' +
        '<div class="dims">' +
        fld('w', '실제 무게(kg)', b.w, '0.1') + fld('l', '가로(cm)', b.l, '1') + fld('wd', '세로(cm)', b.wd, '1') + fld('h', '높이(cm)', b.h, '1') +
        '</div></div>';
    }).join('');
    UI.$$('.calc-box', wrap).forEach(function (el) {
      var i = +el.dataset.i;
      UI.$$('input', el).forEach(function (inp) { inp.addEventListener('input', function () { state.boxes[i][inp.dataset.f] = inp.value; recalc(); }); });
      $('.box-del', el).addEventListener('click', function () { if (state.boxes.length > 1) { state.boxes.splice(i, 1); renderBoxes(); recalc(); } });
    });
  }
  function fld(f, label, v, step) {
    return '<div class="f"><label>' + label + '</label><input type="number" inputmode="decimal" min="0" step="' + step + '" data-f="' + f + '" value="' + esc(v) + '" aria-label="' + label + '"></div>';
  }

  function renderAddons() {
    var list = shownAddons(true);
    $('#calc-addons').innerHTML = list.map(function (a) {
      return '<div class="calc-addon"><label class="check"><input type="checkbox" data-code="' + esc(a.code) + '"><span>' + esc(a.name) + ' <small>' + UI.won(a.price) + (a.perQty ? ' / 개당' : ' / 건당') + '</small></span></label>' +
        (a.perQty ? '<input class="input qty" type="number" min="1" value="1" data-qty="' + esc(a.code) + '" hidden aria-label="' + esc(a.name) + ' 수량">' : '') + '</div>';
    }).join('');
    UI.$$('#calc-addons input[type=checkbox]').forEach(function (c) {
      c.addEventListener('change', function () {
        var q = $('[data-qty="' + c.dataset.code + '"]'); if (q) q.hidden = !c.checked;
        if (c.checked) state.addons[c.dataset.code] = q ? Math.max(1, parseInt(q.value, 10) || 1) : 1; else delete state.addons[c.dataset.code];
        recalc();
      });
    });
    UI.$$('#calc-addons .qty').forEach(function (q) {
      q.addEventListener('input', function () { if (state.addons[q.dataset.qty] != null) { state.addons[q.dataset.qty] = Math.max(1, parseInt(q.value, 10) || 1); recalc(); } });
    });
  }

  function query() {
    return {
      centerId: state.centerId, methodId: state.methodId,
      boxes: state.boxes.map(function (b) { return { w: num(b.w), l: num(b.l), wd: num(b.wd), h: num(b.h) }; }),
      addons: Object.keys(state.addons).map(function (c) { return { code: c, qty: state.addons[c] }; })
    };
  }

  function recalc() {
    renderMethodHelp();
    var q = query(), r = PW.calcFee(q), rate = PW.rate(q.centerId, q.methodId) || {}, lcl = q.methodId === 'LCL', unit = unitName(q.methodId);
    var rows = [];
    rows.push(['실제 무게', fmt(r.realW) + 'kg', 'r-real']);
    rows.push(['부피무게', fmt(r.volW) + 'kg', 'r-vol']);
    if (lcl) rows.push(['부피(CBM)', fmt(r.cbm) + ' CBM', 'r-cbm']);
    rows.push([lcl ? '적용 부피' : '적용 무게', r.applyW ? fmt(r.applyW) + unit : '-', 'r-apply']);
    rows.push(['배송비', UI.won(r.ship), 'r-ship']);
    rows.push(['부가서비스', UI.won(r.addonSum), 'r-addon']);
    $('#result').innerHTML = rows.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd id="' + x[2] + '">' + esc(x[1]) + '</dd></div>'; }).join('') +
      '<div class="sum__total"><dt>합계</dt><dd id="r-total">' + esc(UI.won(r.total)) + '</dd></div>';

    var ls = [];
    if (r.applyW) ls.push('<tr><td>' + esc(methodName(q.methodId)) + ' 배송비<small>' + UI.won(rate.base) + ' + ' + UI.won(rate.per) + ' × ' + fmt(r.applyW) + unit + '</small></td><td>' + UI.won(r.ship) + '</td></tr>');
    r.lines.forEach(function (l) { ls.push('<tr><td>' + esc(l.name) + (l.qty > 1 ? '<small>' + UI.won(l.amount / l.qty) + ' × ' + l.qty + '</small>' : '') + '</td><td>' + UI.won(l.amount) + '</td></tr>'); });
    $('#lines').innerHTML = ls.length ? ls.join('') : '<tr><td>무게를 넣으면 내역이 나옵니다.</td><td></td></tr>';

    var note = '';
    if (!r.applyW) note = '박스의 무게와 크기를 넣으면 계산됩니다.';
    else if (rate.step) note = '최소 ' + fmt(rate.min) + unit + ', ' + fmt(rate.step) + unit + ' 단위로 올려 계산합니다.' + (r.applyW === rate.min && (lcl ? r.cbm : Math.max(r.realW, q.methodId === 'AIR' ? r.volW : 0)) < rate.min ? ' 최소 청구 무게가 적용됐습니다.' : '');
    if (r.overMax) note = '요율표는 ' + fmt(r.overMax.max) + unit + '까지입니다. 이보다 무거운 박스는 요율이 없어 담당자 견적이 필요합니다.';
    $('#calc-note').textContent = note;
  }

  /* ---------- 요율표 ---------- */
  function renderTabs() {
    var ms = center().methods;
    $('#rt-tabs').innerHTML = ms.map(function (m) {
      return '<button type="button" role="tab" data-m="' + m + '" aria-selected="' + (m === state.tab) + '">' + esc(methodName(m)) + '</button>';
    }).join('');
    UI.$$('#rt-tabs button').forEach(function (b) { b.addEventListener('click', function () { state.tab = b.dataset.m; renderTabs(); renderRateTable(); }); });
  }
  function points(m, rate) {
    var p = [], x;
    var max = +rate.max || (m === 'LCL' ? 3 : 30);          // 관리자가 정한 요율표 끝(종료 무게)
    if (m === 'LCL') { [0.1, 0.2, 0.3, 0.5, 0.8, 1, 1.5, 2, 3, 5, 10].forEach(function (v) { p.push(v); }); }
    else {
      for (x = rate.min; x <= 5 + 1e-9; x += rate.step) p.push(Math.round(x * 100) / 100);
      for (x = 6; x <= 10; x += 1) p.push(x);
      [15, 20, 25, 30].forEach(function (v) { p.push(v); });
    }
    return p.filter(function (v) { return v <= max + 1e-9; });
  }
  function renderRateTable() {
    var m = state.tab, rate = PW.rate(state.centerId, m), unit = unitName(m);
    $('#rt-center').textContent = center().name + ' 출발';
    if (!rate) { $('#rt-grid').innerHTML = '<div class="empty"><b>이 운송방식의 요율이 아직 없습니다</b>다른 운송방식을 골라 주십시오.</div>'; $('#rt-rule').innerHTML = ''; return; }
    var rules = [
      '배송비 = 기본요금 ' + UI.won(rate.base) + ' + ' + UI.won(rate.per) + ' × 적용 ' + (m === 'LCL' ? '부피' : '무게') + '(' + unit + ')',
      '최소 ' + fmt(rate.min) + unit + ', ' + fmt(rate.step) + unit + ' 단위로 올려 계산합니다.'
    ];
    if (m === 'AIR') rules.push('실제 무게와 부피무게(가로 × 세로 × 높이 cm ÷ ' + PW.VOL_DIVISOR.toLocaleString('ko-KR') + ') 중 큰 쪽을 적용합니다.');
    if (m === 'SEA') rules.push('해운은 실제 무게를 기준으로 합니다.');
    if (m === 'LCL') rules.push('박스의 가로 × 세로 × 높이(cm) ÷ 1,000,000 으로 구한 CBM 을 기준으로 합니다.');
    $('#rt-rule').innerHTML = rules.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
    $('#rt-grid').innerHTML = points(m, rate).map(function (v) {
      var box = m === 'LCL' ? { w: 0, l: v * 1000000, wd: 1, h: 1 } : { w: v, l: 0, wd: 0, h: 0 };
      var r = PW.calcFee({ centerId: state.centerId, methodId: m, boxes: [box], addons: [] });
      return '<div class="rate-cell"><span>' + fmt(v) + unit + '</span><b>' + UI.won(r.ship) + '</b></div>';
    }).join('');
  }

  /* ---------- 부가서비스·수수료 ---------- */
  function renderAddonTable() {
    $('#ad-body').innerHTML = shownAddons(false).map(function (a) {
      return '<tr><td data-th="서비스"><b>' + esc(a.name) + '</b></td><td data-th="기준">' + (a.perQty ? '개당' : '건당') + '</td><td class="num" data-th="요금">' + UI.won(a.price) + '</td></tr>';
    }).join('');
  }
  function renderGrades() {
    $('#grade-body').innerHTML = S().grades.filter(function (g) { return g.use !== false && g.use !== 'N'; }).map(function (g) {
      return '<tr><td data-th="회원 등급"><b>' + esc(g.name) + '</b></td><td class="num" data-th="오픈 특가 수수료"><b>0%</b></td><td class="num" data-th="특가 종료 후 기준"><span class="old">' + esc(g.buyFee) + '%</span></td></tr>';
    }).join('');
  }

  if ($('#add-box')) $('#add-box').addEventListener('click', function () {
    state.boxes.push({ w: '', l: '', wd: '', h: '' }); renderBoxes(); recalc();
    var last = UI.$$('.calc-box input'); if (last.length) last[last.length - 4].focus();
  });
  /* 관리자 페이지관리의 「배송비용안내」 글이 있으면 계산기 위에 보임 */
  function renderPageNote() {
    var h = String(PW.pageHtml('rates') || '').trim(), old = $('#rates-page'), host = $('#calc');
    if (old) old.remove();
    if (!h || !host) return;
    host.insertAdjacentHTML('beforebegin', '<section class="panel" id="rates-page" style="margin-top:20px"><h2 class="panel__title">' + esc((PW.pageBySlug('rates') || {}).name || '배송비용 안내') + '</h2><div>' + h + '</div></section>');
  }
  renderPageNote();
  initCenter();
  if (state.none) { renderAddonTable(); renderGrades(); }
  else { renderBoxes(); renderAddons(); renderTabs(); renderRateTable(); renderAddonTable(); renderGrades(); recalc(); }
  PW.on(function () { renderPageNote(); if (!state.none) { renderRateTable(); recalc(); } renderAddonTable(); renderGrades(); });
})();
