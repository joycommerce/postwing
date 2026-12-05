/* 배송 조회 + 이번 주 출항 일정 */
(function () {
  'use strict';
  var esc = UI.esc, $ = UI.$;
  var DAYS = ['일', '월', '화', '수', '목', '금', '토'];
  var CARRIER_URL = {
    'CJ대한통운': 'https://www.cjlogistics.com/ko/tool/parcel/tracking',
    '한진택배': 'https://www.hanjin.com/kor/CMS/DeliveryMgr/WaybillResult.do?mCode=MN038',
    '경동화물': 'https://kdexp.com/',
    '대신화물': 'https://www.ds3211.co.kr/'
  };
  /* 운송장번호를 넘겨 바로 조회 결과가 열리는 주소({no} 자리에 번호). 없는 택배사는 CARRIER_URL 첫 화면 */
  var CARRIER_Q = {
    'CJ대한통운': 'https://trace.cjlogistics.com/next/tracking.html?wblNo={no}',
    '한진택배': 'https://www.hanjin.com/kor/CMS/DeliveryMgr/WaybillResult.do?mCode=MN038&schLang=KR&wblnumText2={no}',
    '경동화물': 'https://kdexp.com/service/delivery/etc/delivery.do?barcode={no}',
    '대신화물': 'https://www.ds3211.co.kr/freight/internalFreightSearch.ht?billno={no}'
  };
  function carrierLink(carrier, no) {
    var n = String(no || '').replace(/[^0-9A-Za-z]/g, ''), q = CARRIER_Q[carrier];
    return q && n ? q.replace('{no}', encodeURIComponent(n)) : CARRIER_URL[carrier] || '';
  }
  /* 흐름 밖 상태가 진행 막대 어디에 서는지: 숫자 = FLOW 칸, null = 막대 없음 */
  var OFFFLOW = { ERR_IN: 'IN_PROG', NOT_ARRIVED: 'IN_PROG', ERR_IGN: 'IN_PROG', HOLD: 'PAID', EXTRA_WAIT: 'OUT_DONE', EXTRA_PAID: 'OUT_DONE', CANCEL: null };

  function mask(t) { t = String(t || ''); return t.length > 4 ? '****' + t.slice(-4) : t; }

  function find(q) {
    var hit = PW.findByTracking(q);
    if (hit) return { order: hit.order, item: hit.item };
    var o = PW.order(PW.norm(q));
    if (o) return { order: o, item: null };
    /* 국내 택배 운송장번호(대표·서브·화물)로도 찾는다. 남의 주문이면 단계·날짜·국내 운송장만 보인다 */
    var n = PW.norm(q), kr = PW.db.orders.filter(function (x) {
      var l = [x.krTracking].concat(x.subTrackings || [], x.cargoTrackings || []).map(function (t) { return PW.norm(t && t.no ? t.no : t || ''); });
      return n && l.indexOf(n) >= 0;
    })[0];
    if (kr) return { order: kr, item: null, byKr: true };
    return PW.api && PW.api.lookup ? PW.api.lookup(q) : null;   // 서버 모드: 내 자료에 없으면 공개 조회(단계만)
  }

  function stepIndex(o) {
    var code = o.status;
    if (PW.FLOW.indexOf(code) >= 0) return PW.FLOW.indexOf(code);
    if (OFFFLOW.hasOwnProperty(code)) return OFFFLOW[code] ? PW.FLOW.indexOf(OFFFLOW[code]) : -1;
    return -1;
  }

  function render(q) {
    var box = $('#result');
    if (!q) { box.innerHTML = ''; return; }
    var r = find(q), me = PW.me();
    if (!r) {
      var nd = PW.db.nodata.filter(function (n) { return n.state === 'OPEN' && PW.norm(n.tracking) === PW.norm(q); })[0] || (PW.api && PW.api.lookupNodata ? PW.api.lookupNodata(q) : null);
      box.innerHTML = nd
        ? '<div class="panel panel--tint"><h2 class="panel__title">창고에 도착한 노데이터 화물입니다</h2><p>이 송장번호는 신청서에 연결되지 않은 채 창고에 도착해 있습니다. 내 화물이라면 신청서의 중국 송장번호를 이 번호로 맞춰 주십시오.</p><div class="actions" style="justify-content:flex-start"><a class="btn" href="nodata.html">노데이터 화면으로</a></div></div>'
        : '<div class="panel"><div class="empty" style="padding:28px 8px"><b>신청서에 없는 송장번호입니다</b>번호를 다시 확인하시거나, 배송대행 신청서에 이 송장번호를 적어 주십시오.<br><a class="btn btn--line" href="apply.html">배송대행 신청</a></div></div>';
      return;
    }
    var o = r.order, mine = !!(me && o.memberId === me.id), idx = stepIndex(o);
    if (!mine && !r.item && !r.byKr) {   // 주문번호로 찾은 남의 주문은 보여 주지 않음
      box.innerHTML = '<div class="panel"><div class="empty" style="padding:28px 8px"><b>로그인한 본인 주문만 주문번호로 조회할 수 있습니다</b>' +
        (me ? '내 주문이 아닙니다. 중국 송장번호로는 단계와 날짜를 조회할 수 있습니다.' : '<a href="login.html?next=' + encodeURIComponent('track.html?q=' + q) + '"><b>로그인</b></a>하거나 중국 송장번호로 조회해 주십시오.') + '</div></div>';
      return;
    }
    var arrived = PW.arrived(o), total = o.items.length;
    var h = '<div class="panel"><div class="tk-top"><h2>' + (mine ? esc(o.id) : '조회 결과') + '</h2>' + UI.chip(o.status, o) +
      '<span style="color:var(--mute)">상품 ' + total + '개 중 ' + arrived + '개 입고' + (o.updated ? ' · ' + esc(o.updated.slice(0, 10)) + ' 갱신' : '') + '</span></div>';
    if (idx >= 0) {
      h += '<ol class="tk-bar" aria-label="진행 단계">' + PW.FLOW.map(function (c, i) {
        return '<li class="' + (i < idx || (i === idx && o.status === 'OUT_DONE') ? 'is-done' : i === idx ? 'is-now' : '') + '"' + (i === idx ? ' aria-current="step"' : '') + '>' + esc(UI.stName(c)) + '</li>';
      }).join('') + '</ol>';
    }
    if (OFFFLOW.hasOwnProperty(o.status) || idx < 0) {
      var why = { ERR_IN: '입고한 상품에 확인할 점이 있습니다.', NOT_ARRIVED: '아직 창고에 도착하지 않았습니다.', HOLD: '출고가 잠시 보류되었습니다.', EXTRA_WAIT: '출고 뒤 추가 비용 결제를 기다립니다.', CANCEL: '취소된 신청입니다.' }[o.status];
      h += '<div class="note ' + (o.status === 'CANCEL' ? '' : 'note--warn') + '" style="margin-top:14px"><i class="ph ph-info" aria-hidden="true"></i><span>' + esc(why || '지금 단계는 ' + UI.stName(o.status, o) + '입니다.') + (mine && why && o.status !== 'CANCEL' ? ' 주문 문의에서 안내를 확인해 주십시오.' : '') + '</span></div>';
    }
    if (mine) h += '<div class="actions" style="justify-content:flex-start;margin-top:16px"><a class="btn btn--sm" href="order.html?id=' + encodeURIComponent(o.id) + '">주문 상세</a><a class="btn btn--sm btn--line" href="help.html?order=' + encodeURIComponent(o.id) + '#inquiry">이 주문 문의하기</a></div>';
    h += '</div>';

    if (mine) {
    h += '<div class="panel"><h2 class="panel__title">상품별 입고</h2><div class="tk-items">' + o.items.map(function (it, i) {
      var hit = r.item === it;
      var st = PW.ITEM_STATE[it.state] || it.state;
      var title = mine ? (it.name || '상품 ' + (i + 1)) : '상품 ' + (i + 1);
      var trk = it.tracking ? (mine || hit ? it.tracking : mask(it.tracking)) : '송장번호 미입력';
      return '<div class="tk-item' + (hit ? ' is-hit' : '') + '"><div><b>' + esc(title) + '</b><small>' + esc(trk) + (it.arrivedAt ? ' · 입고 ' + esc(it.arrivedAt) : '') + '</small></div>' +
        '<span class="chip ' + (it.state === 'ARRIVED' ? 'chip--done' : it.state === 'ERR' ? 'chip--err' : 'chip--mute') + '">' + esc(st) + '</span></div>';
    }).join('') + '</div></div>';

    } else if (r.item) {
      var hi = r.item;
      h += '<div class="panel"><h2 class="panel__title">이 송장 입고</h2><div class="tk-items"><div class="tk-item is-hit"><div><b>입고 상태</b><small>' + (hi.arrivedAt ? '입고 ' + esc(hi.arrivedAt) : '아직 입고 전') + '</small></div><span class="chip ' + (hi.state === 'ARRIVED' ? 'chip--done' : hi.state === 'ERR' ? 'chip--err' : 'chip--mute') + '">' + esc(PW.ITEM_STATE[hi.state] || hi.state) + '</span></div></div></div>';
    }

    if (o.krTracking) {
      var url = carrierLink(o.krCarrier, o.krTracking), subs = mine ? (o.subTrackings || []).filter(Boolean) : [];
      h += '<div class="panel"><h2 class="panel__title">국내 택배</h2><div class="tk-carrier"><span><b>' + esc(PW.krCarrierName ? PW.krCarrierName(o.krCarrier) : o.krCarrier) + '</b> ' + esc(o.krTracking) + '</span>' +
        (url ? '<a class="btn btn--sm btn--line" id="krGo" href="' + esc(url) + '" target="_blank" rel="noopener">택배사 사이트에서 조회</a>' : '') + '</div>' +
        subs.map(function (t) { var u = carrierLink(o.krCarrier, t); return '<div class="tk-carrier" style="margin-top:8px"><span><b>서브운송장</b> ' + esc(t) + '</span>' + (u ? '<a class="btn btn--sm btn--line" data-subgo href="' + esc(u) + '" target="_blank" rel="noopener">택배사 사이트에서 조회</a>' : '') + '</div>'; }).join('') +
        '<p style="margin-top:10px;font-size:14px;color:var(--mute)">단추를 누르면 이 운송장번호로 택배사 조회 화면이 새 창으로 열립니다.</p></div>';
    } else if (['OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID'].indexOf(o.status) >= 0) {
      h += '<div class="panel"><h2 class="panel__title">국내 택배</h2><p>출고했습니다. 국내 운송장번호는 등록되는 대로 여기에 나옵니다.</p></div>';
    }

    if (mine) {
    var logs = (PW.publicLog ? PW.publicLog(o) : (o.log || []).filter(function (l) { return !l.internal; })).slice();
    logs.reverse();
    h += '<div class="panel"><h2 class="panel__title">진행 기록</h2>' + (logs.length ? '<ul class="tk-log">' + logs.map(function (l) {
      return '<li><time>' + esc(l.at) + '</time><span>' + esc(l.text) + '</span></li>';
    }).join('') + '</ul>' : '<p style="color:var(--mute)">아직 기록이 없습니다.</p>') + '</div>';

    }
    if (!mine) h += '<div class="note"><i class="ph ph-lock-simple" aria-hidden="true"></i><span>' + (me ? '내 주문이 아니어서' : '로그인하지 않아') + ' 상품명, 받는 사람, 금액, 기록은 보이지 않고 단계와 날짜, 국내 운송장만 보여 드립니다.' + (me ? '' : ' <a href="login.html?next=' + encodeURIComponent('track.html?q=' + q) + '"><b>로그인</b></a>하면 내 주문은 전체를 볼 수 있습니다.') + '</span></div>';
    box.innerHTML = h;
  }

  /* ---------- 이번 주 출항 일정 ---------- */
  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function md(s) { var p = String(s).split('-'); return +p[1] + '/' + +p[2]; }
  function schedule() {
    var set = PW.db.settings, real = set.schedule, rows;
    var temp = !(real && real.length);
    if (temp) rows = [{ methodId: 'SEA', days: [1, 4] }, { methodId: 'AIR', days: [1, 2, 3, 4, 5] }, { methodId: 'LCL', days: [2, 5] }];
    else rows = real.filter(function (r) { var c = PW.center && PW.center(r.centerId); return !c || c.use !== false; });
    var many = {}; rows.forEach(function (r) { if (r.centerId) many[r.centerId] = 1; });
    var multi = Object.keys(many).length > 1;
    var now = new Date(), sun = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
    var cells = '<div></div>', week = [];
    for (var i = 0; i < 7; i++) {
      var d = new Date(sun.getFullYear(), sun.getMonth(), sun.getDate() + i); week.push(ymd(d));
      cells += '<div class="h' + (i === now.getDay() ? ' is-today' : '') + '">' + DAYS[i] + '<small>' + (d.getMonth() + 1) + '/' + d.getDate() + '</small></div>';
    }
    var info = '';
    rows.forEach(function (r) {
      var name = r.name || (PW.METHODS[r.methodId] || {}).name || r.methodId, cn = multi && r.centerId && PW.center(r.centerId) ? PW.center(r.centerId).name : '';
      cells += '<div class="m">' + esc(name) + (cn ? '<small style="display:block;color:var(--mute)">' + esc(cn) + '</small>' : '') + '</div>';
      for (var i = 0; i < 7; i++) {
        var onDay = (r.days || []).indexOf(i) >= 0, closed = onDay && (r.closed || []).indexOf(week[i]) >= 0, on = onDay && !closed;
        cells += '<div class="d' + (on ? ' on' : '') + (i === now.getDay() ? ' today' : '') + '" aria-label="' + DAYS[i] + '요일 ' + (on ? '출항' : closed ? '마감' : '출항 없음') + '">' + (on ? '출항' : closed ? '마감' : '·') + '</div>';
      }
      if (!temp) {
        var ns = PW.nextSail ? PW.nextSail(r.centerId, r.methodId, ymd(now)) : null, bits = [];
        if (ns) bits.push('다음 출항 ' + md(ns.date) + ' · 도착 예정 ' + md(ns.arrive));
        var cl = (r.closed || []).filter(function (x) { return x >= ymd(now); }).sort();
        if (cl.length) bits.push('마감 ' + cl.map(md).join(', '));
        if (r.memo) bits.push(r.memo);
        if (bits.length) info += '<li><b>' + esc(name + (cn ? ' (' + cn + ')' : '')) + '</b> ' + esc(bits.join(' / ')) + '</li>';
      }
    });
    $('#schedule').innerHTML = '<h2 class="panel__title">이번 주 출항 일정</h2><div class="tk-sch">' + cells + '</div>' +
      (info ? '<ul style="margin:12px 0 0;padding-left:18px;font-size:13.5px;line-height:1.7">' + info + '</ul>' : '') +
      (temp ? '<p class="note note--warn" style="margin-top:16px"><i class="ph ph-warning" aria-hidden="true"></i><span>일정은 확정 전 임시입니다. 실제 출항 요일은 오픈 때 공지합니다.</span></p>' : '');
  }

  $('#tkForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var q = $('#tkQ').value.trim();
    if (!q) { $('#result').innerHTML = '<div class="panel"><div class="empty" style="padding:22px 8px"><b>조회할 번호를 입력하십시오.</b>주문번호, 중국 송장번호(트래킹번호), 국내 택배 운송장번호 가운데 하나를 적어 주십시오.</div></div>'; $('#tkQ').focus(); return; }
    history.replaceState(null, '', q ? '?q=' + encodeURIComponent(q) : location.pathname);
    render(q);
  });
  var q0 = UI.qs('q') || '';
  $('#tkQ').value = q0;
  render(q0);
  schedule();
  PW.on(function () { render($('#tkQ').value.trim()); schedule(); });
})();
