/* 요금 화면: 배송비 계산기 + 요율표 + 부가서비스 + 수수료. 숫자는 전부 PW.db.settings 와 PW.calcFee 에서 읽음 */
(function () {
  'use strict';
  var $ = UI.$, esc = UI.esc;
  var S = function () { return PW.db.settings; };
  var state = { centerId: null, methodId: null, boxes: [{ w: '', l: '', wd: '', h: '' }], addons: {}, tab: null, grade: null, item: '', cny: '', fx: '', more: false };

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
    if (!cs.length) { $('#calc').innerHTML = '<div class="empty"><b>지금 이용할 수 있는 센터가 없습니다</b></div>'; if ($('#table')) $('#table').hidden = true; state.none = true; return; }
    state.centerId = cs[0].id;
    $('#calc-center').innerHTML = cs.map(function (c) { return '<label><input type="radio" name="center" value="' + esc(c.id) + '"' + (c.id === state.centerId ? ' checked' : '') + '><span>' + esc(c.name) + '</span></label>'; }).join('');
    UI.$$('input[name=center]').forEach(function (r) { r.addEventListener('change', function () { state.centerId = r.value; renderMethods(); state.rt = state.centerId + '|' + state.methodId; renderTabs(); renderRateTable(); recalc(); }); });
    if (cs.length < 2) $('#center-wrap').hidden = true;
    renderMethods();
  }
  function renderMethods() {
    var ms = center().methods;
    if (ms.indexOf(state.methodId) < 0) state.methodId = ms[0];
    $('#calc-method').innerHTML = ms.map(function (m) {
      return '<label><input type="radio" name="method" value="' + m + '"' + (m === state.methodId ? ' checked' : '') + '><span>' + esc(methodName(m)) + '</span></label>';
    }).join('');
    $$m().forEach(function (r) { r.addEventListener('change', function () { state.methodId = r.value; state.tab = r.value; state.rt = state.centerId + '|' + r.value; renderTabs(); renderRateTable(); recalc(); }); });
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

  /* 아름 계산기 칸: 회원등급 · 품목 · 상품구입 및 총금액(¥) · 적용환율 → 구매비용(= ¥ × 환율) */
  function renderBuyFields() {
    if (!$('#calc-grade')) return;
    var gs = gradesOn(), me = PW.me(); if (state.grade == null) state.grade = me ? me.grade : (gs[0] || {}).no;
    $('#calc-grade').innerHTML = gs.map(function (g) { return '<option value="' + esc(g.no) + '"' + (String(g.no) === String(state.grade) ? ' selected' : '') + '>' + esc(g.name) + '</option>'; }).join('');
    $('#calc-item').innerHTML = '<option value="">= 품목 선택</option>' + (S().categories || []).map(function (c) { return '<option' + (c === state.item ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('');
    if (state.fx === '') state.fx = String((S().fx || {}).CNY || 200);
    $('#calc-fx').value = state.fx; $('#calc-cny').value = state.cny;
    $('#calc-grade').addEventListener('change', function (e) { state.grade = +e.target.value; recalc(); });
    $('#calc-item').addEventListener('change', function (e) { state.item = e.target.value; });
    $('#calc-cny').addEventListener('input', function (e) { state.cny = e.target.value; recalc(); });
    $('#calc-fx').addEventListener('input', function (e) { state.fx = e.target.value; recalc(); });
    $('#calc-go').addEventListener('click', function () {
      var w = state.boxes.some(function (b) { return num(b.w) > 0 || (num(b.l) > 0 && num(b.wd) > 0 && num(b.h) > 0); });
      var bad = !state.item ? ['#calc-item', '품목을 선택해 주세요.'] : !(num(state.cny) > 0) ? ['#calc-cny', '상품 총금액을 입력해 주세요.'] : !state.centerId ? ['#calc-center input', '센터를 선택해 주세요.'] : !w ? ['#boxes input', '무게를 선택해 주세요.'] : null;
      if (bad) { UI.toast(bad[1]); var el = $(bad[0]); if (el) el.focus(); return; }
      recalc(); $('#result').scrollIntoView({ behavior: 'smooth', block: 'center' }); UI.toast('예상비용 합계 ' + $('#r-total').textContent);
    });
  }
  function query() {
    return {
      grade: state.grade == null ? undefined : state.grade,
      centerId: state.centerId, methodId: state.methodId,
      boxes: state.boxes.map(function (b) { return { w: num(b.w), l: num(b.l), wd: num(b.wd), h: num(b.h) }; }),
      addons: Object.keys(state.addons).map(function (c) { return { code: c, qty: state.addons[c] }; })
    };
  }

  function recalc() {
    renderMethodHelp();
    var q = query(), r = PW.calcFee(q), rate = PW.rate(q.centerId, q.methodId, q.grade) || {}, lcl = q.methodId === 'LCL', unit = unitName(q.methodId);
    var rows = [];
    rows.push(['실제 무게', fmt(r.realW) + 'kg', 'r-real']);
    rows.push(['부피무게', fmt(r.volW) + 'kg', 'r-vol']);
    if (lcl) rows.push(['부피(CBM)', fmt(r.cbm) + ' CBM', 'r-cbm']);
    rows.push([lcl ? '적용 부피' : '적용 무게', r.applyW ? fmt(r.applyW) + unit : '-', 'r-apply']);
    var buyOn = !!$('#calc-grade'), buyKrw = buyOn ? Math.round(num(state.cny) * num(state.fx)) : 0;
    rows.push([buyOn ? '배송비용' : '배송비', UI.won(r.ship), 'r-ship']);
    rows.push([buyOn ? '기타수수료(부가서비스)' : '부가서비스', UI.won(r.addonSum), 'r-addon']);
    if (buyOn) rows.push(['구매비용 (¥' + fmt(num(state.cny)) + ' × ' + fmt(num(state.fx)) + ')', UI.won(buyKrw), 'r-buy']);
    $('#result').innerHTML = rows.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd id="' + x[2] + '">' + esc(x[1]) + '</dd></div>'; }).join('') +
      '<div class="sum__total"><dt>' + (buyOn ? '예상비용 합계' : '합계') + '</dt><dd id="r-total">' + esc(UI.won(r.total + buyKrw)) + '</dd></div>';

    var ls = [];
    /* 구간 요율(rate.tiers)이면 그 무게가 속한 구간의 식을 보인다(공용 PW.rateAmount 와 같은 규칙) */
    var tr = rate, tl = (rate.tiers || []).filter(function (t) { return r.applyW <= t.upto + 1e-9; })[0]; if (tl) tr = tl;
    if (r.applyW) ls.push('<tr><td>' + esc(methodName(q.methodId)) + ' 배송비<small>' + (tl ? fmt(tl.upto) + unit + ' 이하 구간 · ' : '') + UI.won(+tr.base || 0) + ' + ' + UI.won(+tr.per || 0) + ' × ' + fmt(r.applyW) + unit + '</small></td><td>' + UI.won(r.ship) + '</td></tr>');
    r.lines.forEach(function (l) { ls.push('<tr><td>' + esc(l.name) + (l.qty > 1 ? '<small>' + UI.won(l.amount / l.qty) + ' × ' + l.qty + '</small>' : '') + '</td><td>' + UI.won(l.amount) + '</td></tr>'); });
    $('#lines').innerHTML = ls.length ? ls.join('') : '<tr><td>무게를 넣으면 내역이 나옵니다.</td><td></td></tr>';

    var note = '';
    if (!r.applyW) note = '박스의 무게와 크기를 넣으면 계산됩니다.';
    else if (rate.step) note = '최소 ' + fmt(rate.min) + unit + ', ' + fmt(rate.step) + unit + ' 단위로 올려 계산합니다.' + (r.applyW === rate.min && (lcl ? r.cbm : Math.max(r.realW, q.methodId === 'AIR' ? r.volW : 0)) < rate.min ? ' 최소 청구 무게가 적용됐습니다.' : '');
    if (r.overMax) note = '요율표는 ' + fmt(r.overMax.max) + unit + '까지입니다. 이보다 무거운 박스는 요율이 없어 담당자 견적이 필요합니다.';
    $('#calc-note').textContent = note;
  }

  /* ---------- 요율표: 센터·운송방식 탭 + 무게 줄 × 회원 등급 칸 ---------- */
  function combos() { var l = []; activeCenters().forEach(function (c) { (c.methods || []).forEach(function (m) { l.push({ c: c, m: m, key: c.id + '|' + m }); }); }); return l; }
  function curCombo() { var l = combos(), k = state.rt || (state.centerId + '|' + state.tab); return l.filter(function (x) { return x.key === k; })[0] || l[0]; }
  function gradesOn() { return S().grades.filter(function (g) { return g.use !== false && g.use !== 'N'; }); }
  /* 탭 두 줄: 윗줄 센터, 아랫줄 그 센터의 운송방식(LCL 은 「사업자 LCL」) */
  function mLabel(m) { return m === 'LCL' ? '사업자 LCL' : methodName(m); }
  function renderTabs() {
    if (!$('#rt-tabs')) return;
    var cur = curCombo(); if (!cur) { $('#rt-tabs').innerHTML = ''; return; }
    var cs = activeCenters().filter(function (c) { return (c.methods || []).length; });
    var row1 = cs.length > 1 ? '<div class="rt-row" role="tablist" aria-label="센터">' + cs.map(function (c) {
      return '<button type="button" role="tab" data-c="' + esc(c.id) + '" aria-selected="' + (c.id === cur.c.id) + '">' + esc(c.name.replace(/\s*센터$/, '')) + '</button>';
    }).join('') + '</div>' : '';
    var row2 = '<div class="rt-row rt-row--m" role="tablist" aria-label="운송방식">' + (cur.c.methods || []).map(function (m) {
      return '<button type="button" role="tab" data-k="' + esc(cur.c.id + '|' + m) + '" aria-selected="' + (m === cur.m) + '">' + esc(mLabel(m)) + '</button>';
    }).join('') + '</div>';
    $('#rt-tabs').innerHTML = row1 + row2;
    UI.$$('#rt-tabs [data-c]').forEach(function (b) { b.addEventListener('click', function () {
      var c = cs.filter(function (x) { return x.id === b.dataset.c; })[0], keep = (c.methods || []).indexOf(cur.m) >= 0 ? cur.m : c.methods[0];
      state.rt = c.id + '|' + keep; renderTabs(); renderRateTable();
    }); });
    UI.$$('#rt-tabs [data-k]').forEach(function (b) { b.addEventListener('click', function () { state.rt = b.dataset.k; renderTabs(); renderRateTable(); }); });
  }
  function points(m, rate) {
    var p = [], x;
    var max = +rate.max || (m === 'LCL' ? 3 : 30);          // 관리자가 정한 요율표 끝(종료 무게)
    if (m === 'LCL') { [0.1, 0.2, 0.3, 0.5, 0.8, 1, 1.5, 2, 3, 5, 10].forEach(function (v) { p.push(v); }); }
    else {
      for (x = rate.min; x <= 10 + 1e-9; x += rate.step) p.push(Math.round(x * 100) / 100);
      for (x = 11; x <= 30; x += 1) p.push(x);
    }
    return p.filter(function (v) { return v <= max + 1e-9; });
  }
  /* 「요율표 더보기」: 뽑은 구간 대신 요율표 끝(rate.max)까지 단위(step)마다 전부 */
  function allPoints(cid, m, rate) {
    var t = PW.rateTable ? PW.rateTable(cid, m, rate.grade == null ? undefined : rate.grade) : null;
    return t && t.rows.length ? t.rows.map(function (x) { return x.w; }) : points(m, rate);
  }
  function renderRateTable() {
    if (!$('#rt-grid')) return;
    var cb = curCombo(); if (!cb) return;
    var m = cb.m, cid = cb.c.id, unit = unitName(m), gs = gradesOn(), me = PW.me();
    var rate = PW.rate(cid, m, me ? me.grade : (gs[0] || {}).no) || PW.rate(cid, m);
    $('#rt-center').textContent = cb.c.name + ' 출발 · ' + mLabel(m);
    if (!rate) { $('#rt-grid').innerHTML = '<div class="empty"><b>이 운송방식의 요율이 아직 없습니다</b>다른 운송방식을 골라 주십시오.</div>'; $('#rt-rule').innerHTML = ''; return; }
    var rules = ['최소 ' + fmt(rate.min) + unit + ', ' + fmt(rate.step) + unit + ' 단위로 올려 계산합니다.'];
    if ((rate.tiers || []).length) rules.push('무게 구간마다 요율이 다릅니다 (' + rate.tiers.map(function (t) { return fmt(t.upto) + unit + ' 이하'; }).join(' · ') + ' · 그 위). 아래 표의 금액이 그대로 청구됩니다.');
    if (m === 'AIR') rules.push('실제 무게와 부피무게(가로 × 세로 × 높이 cm ÷ ' + PW.VOL_DIVISOR.toLocaleString('ko-KR') + ') 중 큰 쪽을 적용합니다.');
    if (m === 'SEA') rules.push('해운은 실제 무게를 기준으로 합니다.');
    if (m === 'LCL') rules.push('박스의 가로 × 세로 × 높이(cm) ÷ 1,000,000 으로 구한 CBM 을 기준으로 합니다.');
    rules.push('배송요금에는 국제 배송료와 국내 택배 배송료가 함께 들어 있습니다.');
    rules.push('국내 택배사 기준(무게·크기)을 넘는 박스는 추가 운임이 붙습니다.');
    rules.push('20kg 이상이거나 세 변의 합이 160cm 를 넘거나 한 변이 100cm 이상이거나 모양이 고르지 않은 화물은 화물택배(착불)로 보냅니다.');
    $('#rt-rule').innerHTML = rules.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
    var fee = function (v, g) {
      var box = m === 'LCL' ? { w: 0, l: v * 1000000, wd: 1, h: 1 } : { w: v, l: 0, wd: 0, h: 0 };
      if (!PW.rate(cid, m, g)) return '-';
      return UI.won(PW.calcFee({ centerId: cid, methodId: m, boxes: [box], addons: [], grade: g }).ship);
    };
    var mine = function (g) { return me && String(me.grade) === String(g.no); };
    $('#rt-grid').innerHTML = '<div class="rt-scroll"><table class="rt-tbl"><thead><tr><th>' + (m === 'LCL' ? '부피' : '무게') + '</th>' +
      gs.map(function (g) { return '<th' + (mine(g) ? ' class="is-me"' : '') + '>' + esc(g.name) + (mine(g) ? '<small>내 등급</small>' : '') + '</th>'; }).join('') + '</tr></thead><tbody>' +
      (state.more ? allPoints(cid, m, rate) : points(m, rate)).map(function (v) {
        return '<tr><th>' + fmt(v) + unit + '</th>' + gs.map(function (g) { return '<td' + (mine(g) ? ' class="is-me"' : '') + '>' + fee(v, g.no) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="actions" style="justify-content:center;margin-top:12px"><button type="button" class="btn btn--line btn--sm" id="rt-more" aria-expanded="' + state.more + '">' + (state.more ? '요율표 접기' : '요율표 더보기 (' + fmt(+rate.max || (m === 'LCL' ? 3 : 30)) + unit + '까지 전 구간)') + '</button></div>';
    $('#rt-more').addEventListener('click', function () { state.more = !state.more; renderRateTable(); });
  }

  /* ---------- 부가서비스: 묶음 탭 + 서비스명 · 내용 · 요금 ---------- */
  function renderAddonTable() {
    var list = shownAddons(false), order = PW.ADDON_GROUPS || [], gs = [];
    list.forEach(function (a) { var g = a.group || '기타옵션'; if (gs.indexOf(g) < 0) gs.push(g); });
    gs.sort(function (a, b) { var x = order.indexOf(a), y = order.indexOf(b); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y); });
    if (gs.indexOf(state.adG) < 0) state.adG = gs[0];
    $('#ad-tabs').innerHTML = gs.map(function (g) { return '<button type="button" role="tab" data-g="' + esc(g) + '" aria-selected="' + (g === state.adG) + '">' + esc(g) + '</button>'; }).join('');
    UI.$$('#ad-tabs button').forEach(function (b) { b.addEventListener('click', function () { state.adG = b.dataset.g; renderAddonTable(); }); });
    $('#ad-body').innerHTML = list.filter(function (a) { return (a.group || '기타옵션') === state.adG; }).map(function (a) {
      return '<tr><th>' + esc(a.name) + '</th><td class="ad-desc">' + esc(a.desc || '') + '</td><td class="ad-fee">' + (+a.price ? UI.won(a.price) + (a.perQty ? '<small>개당</small>' : '') : '무료') + '</td></tr>';
    }).join('');
  }
  function renderGrades() {
    $('#grade-body').innerHTML = S().grades.filter(function (g) { return g.use !== false && g.use !== 'N'; }).map(function (g) {
      return '<tr><td data-th="회원 등급"><b>' + esc(g.name) + '</b></td><td class="num" data-th="오픈 특가 수수료"><b>' + (S().buyFeePromo === false ? esc(g.buyFee) : 0) + '%</b></td><td class="num" data-th="특가 종료 후 기준"><span class="old">' + esc(g.buyFee) + '%</span></td></tr>';
    }).join('');
  }

  if ($('#add-box')) $('#add-box').addEventListener('click', function () {
    state.boxes.push({ w: '', l: '', wd: '', h: '' }); renderBoxes(); recalc();
    var last = UI.$$('.calc-box input'); if (last.length) last[last.length - 4].focus();
  });
  /* 한 파일을 세 쪽이 같이 씀: 국제운임(rates.html 요율표) · 부가서비스(addons.html) · 배송비 계산기(calc.html 계산기+수수료) */
  var has = { calc: !!$('#calc'), table: !!$('#table'), addons: !!$('#ad-body'), fee: !!$('#grade-body') };
  function drawAll() {
    if (has.table) renderRateTable();
    if (has.calc && !state.none) recalc();
    if (has.addons) renderAddonTable();
    if (has.fee) renderGrades();
  }
  var cs0 = activeCenters();
  if (has.calc) initCenter();
  else if (cs0.length) state.centerId = cs0[0].id;
  else { state.none = true; if (has.table) { $('#rt-grid').innerHTML = '<div class="empty"><b>지금 이용할 수 있는 센터가 없습니다</b></div>'; } }
  if (has.calc && !state.none) { renderBoxes(); renderAddons(); renderBuyFields(); }
  if (has.table && !state.none) { state.tab = state.tab || (PW.center(state.centerId).methods || [])[0]; renderTabs(); }
  drawAll();
  PW.on(drawAll);
})();
