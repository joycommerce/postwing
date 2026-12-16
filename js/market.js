/* 마이페이지 > 주문 자동처리 (수강생·허용 회원 전용, 12/8)
   현황(두괄식: 할 일만, 0 건 칸은 숨김) · 수집 주문 · 매칭표 · 마진 · 마켓 연동
   자료·규칙: shared/store.market.js (PW.mkRows · PW.mkCounts · PW.mkSaveMap · PW.mkSetPccc · PW.mkRetry · PW.mkSkip · PW.mkMargin · PW.mkSetConf)
   마켓 키: 서버 모드에서만 서버(/api/market/accounts)에 보냄 — 이 브라우저(localStorage)에는 저장하지 않음. 화면에는 끝 4자리만 */
(function () {
  'use strict';
  if (window.MY && MY.head && PW.me()) MY.head('#myHead', '주문 자동처리');
  var me = PW.me(); if (!me) return;
  var $ = UI.$, $$ = UI.$$, esc = UI.esc, won = function (n) { return n == null ? '미정' : PW.won(n); };
  var server = !!(PW.api && PW.api.enabled && PW.api.enabled());
  $('#side').innerHTML = UI.side();
  var tab = (location.hash || '').replace('#', '') || 'home', filt = { state: '', market: '', q: '' }, acc = null, accWhy = '';

  function allowed() { return PW.mkAllowed && PW.mkAllowed(me.id); }
  function say(r, ok) { if (r && r.ok === false) { UI.toast(r.why || '하지 못했습니다'); return false; } if (ok) UI.toast(ok); return true; }
  var ST_CHIP = { NEW: 'go', NEED_MATCH: 'wait', PCCC_CHECK: 'wait', ORDERED: 'go', SHIP_WAIT: 'go', SENT: 'done', FAIL: 'err', SKIP: 'mute', CANCEL: 'mute' };
  function chip(r) { return '<span class="chip chip--' + (ST_CHIP[r.state] || 'go') + '"' + (r.why ? ' title="' + esc(r.why) + '"' : '') + '>' + esc(PW.MK_STATE[r.state] || r.state) + '</span>'; }
  function rowsOf() { return PW.mkRows(me.id); }

  /* ---------- 현황 ---------- */
  /* 할 일(매칭 필요·통관부호 확인·발송 실패)은 아래 목록에 한 번만 — 칸에는 진행 상황만(같은 숫자를 두 번 싣지 않음) */
  var TILES = [['NEW', '신규', ''], ['ORDERED', '구매 진행', ''], ['SHIP_WAIT', '발송 대기', ''], ['SENT', '발송 완료', '']];
  function home() {
    var c = PW.mkCounts(me.id), todo = c.NEED_MATCH + c.PCCC_CHECK + c.FAIL, rows = rowsOf();
    var head = todo ? '<p class="mk-head">처리할 주문 ' + todo + '건</p>' : '<p class="mk-head is-ok">처리할 주문 없음' + (rows.length ? '' : ' · 아직 수집한 주문이 없습니다') + '</p>';
    var tiles = TILES.filter(function (t) { return c[t[0]] > 0; }).map(function (t) { return '<button type="button" class="mk-tile' + (t[2] ? ' is-' + t[2] : '') + '" data-go="' + t[0] + '"><b>' + c[t[0]] + '</b><span>' + t[1] + '</span></button>'; }).join('');
    var list = rows.filter(function (r) { return ['NEED_MATCH', 'PCCC_CHECK', 'FAIL'].indexOf(r.state) >= 0; }).slice(0, 20).map(function (r) {
      return '<div class="' + (r.state === 'FAIL' ? 'is-bad' : '') + '"><span><b>' + esc(PW.MK_STATE[r.state]) + '</b> · ' + esc(PW.MK[r.market]) + ' ' + esc(r.orderNo) + ' · ' + esc(r.productName) + (r.optionText ? ' / ' + esc(r.optionText) : '') + (r.why ? ' — ' + esc(r.why) : '') + '</span>' + actBtn(r) + '</div>';
    }).join('');
    var noLink = server && acc && !acc.length ? '<div class="note note--warn"><span>연동한 마켓이 없습니다. 「마켓 연동」에서 키를 넣으면 주문을 자동으로 가져옵니다.</span></div>' : '';
    var demo = !server ? '<div class="note"><span>예시 자료입니다(이 브라우저에만). 실제 수집·발송처리는 서버에서 합니다.</span></div>' : '';
    return head + (tiles ? '<div class="mk-tiles">' + tiles + '</div>' : '') + (list ? '<div class="mk-todo">' + list + '</div>' : '') + noLink + demo;
  }
  function actBtn(r) {
    if (r.state === 'NEED_MATCH') return '<button class="btn btn--sm" data-a="map" data-id="' + esc(r.id) + '">매칭</button>';
    if (r.state === 'PCCC_CHECK') return '<button class="btn btn--sm" data-a="pccc" data-id="' + esc(r.id) + '">통관부호 확인</button>';
    if (r.state === 'FAIL') return '<button class="btn btn--sm" data-a="retry" data-id="' + esc(r.id) + '">다시 보내기</button>';
    return '';
  }

  /* ---------- 수집 주문 ---------- */
  function orders() {
    var rows = PW.mkRows(me.id, filt);
    var opts = function (o, v) { return o.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === v ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join(''); };
    var bar = '<div class="mk-bar"><select id="fSt" aria-label="상태">' + opts([['', '= 상태 전체']].concat(Object.keys(PW.MK_STATE).map(function (k) { return [k, PW.MK_STATE[k]]; })), filt.state) + '</select>' +
      '<select id="fMk" aria-label="마켓">' + opts([['', '= 마켓 전체'], ['naver', '스마트스토어'], ['coupang', '쿠팡']], filt.market) + '</select>' +
      '<input id="fQ" type="search" placeholder="주문번호·상품·수취인" value="' + esc(filt.q) + '" aria-label="찾기"><button class="btn btn--sm" id="fGo" type="button">찾기</button>' +
      (server ? '<span class="sp"><button class="btn btn--sm btn--line" id="syncNow" type="button">지금 가져오기</button></span>' : '') + '</div>';
    var head = '<tr><th>수집</th><th>마켓 · 주문번호</th><th>상품 · 옵션</th><th>수량</th><th>수취인</th><th>상태</th><th>포스트윙 주문 · 발송</th><th></th></tr>';
    var body = rows.map(function (r) {
      var o = r.orderId ? '<a href="order.html?id=' + encodeURIComponent(r.orderId) + '">' + esc(r.orderId) + '</a>' : '';
      var sh = r.ship && r.ship.tracking ? '<small>' + esc(PW.krCarrierName(r.ship.carrier)) + ' ' + esc(r.ship.tracking) + (r.ship.tries ? ' · 실패 ' + r.ship.tries + '번' : '') + '</small>' : '';
      var acts = actBtn(r) + (['NEW', 'NEED_MATCH', 'PCCC_CHECK', 'FAIL', 'SHIP_WAIT'].indexOf(r.state) >= 0 ? '<button class="btn btn--sm btn--line" data-a="skip" data-id="' + esc(r.id) + '" title="자동처리에서 빼고 직접 처리합니다">직접 처리</button>' : '') +
        (r.state === 'SKIP' ? '<button class="btn btn--sm btn--line" data-a="unskip" data-id="' + esc(r.id) + '">다시 넣기</button>' : '') +
        (['ORDERED', 'SHIP_WAIT', 'SENT'].indexOf(r.state) >= 0 && r.mapId ? '' : '');
      return '<tr><td data-th="수집">' + esc(String(r.at || '').slice(5, 16)) + '</td><td data-th="마켓 · 주문번호">' + esc(PW.MK[r.market]) + '<small>' + esc(r.orderNo) + '</small></td>' +
        '<td class="tl" data-th="상품 · 옵션">' + esc(r.productName) + (r.optionText ? '<small>' + esc(r.optionText) + '</small>' : '') + '</td><td data-th="수량">' + (+r.qty || 0) + '</td>' +
        '<td data-th="수취인">' + esc((r.receiver || {}).nameKo || '') + '</td><td data-th="상태">' + chip(r) + (r.why && r.state !== 'SENT' ? '<small class="why">' + esc(r.why) + '</small>' : '') + '</td>' +
        '<td data-th="포스트윙 주문 · 발송">' + o + sh + '</td><td><div class="mk-btns">' + acts + '</div></td></tr>';
    }).join('');
    return bar + '<div class="table-wrap"><table class="table table--cards mk-tbl"><thead>' + head + '</thead><tbody>' + (body || '<tr><td colspan="8" class="empty">수집한 주문이 없습니다.</td></tr>') + '</tbody></table></div>';
  }

  /* ---------- 매칭표 ---------- */
  function maps() {
    var list = (PW.db.mkMaps || []).filter(function (m) { return m.memberId === me.id; });
    var body = list.map(function (m) {
      return '<tr><td data-th="마켓">' + esc(PW.MK[m.market]) + '</td><td class="tl" data-th="마켓 상품">' + esc(m.label || '') + '<small>상품번호 ' + esc(m.productId) + ' · ' + (m.optionKey === '*' ? '모든 옵션' : '옵션 ' + esc(m.optionKey.replace(/^(id|txt):/, ''))) + '</small></td>' +
        '<td class="tl" data-th="소싱 상품"><a href="' + esc(m.url) + '" target="_blank" rel="noopener noreferrer">' + esc(m.shop || '열기') + '</a>' + (m.optText ? '<small>' + esc(m.optText) + '</small>' : '') + '</td>' +
        '<td data-th="개수 배수">× ' + (+m.mult || 1) + '</td><td class="num" data-th="단가(위안)">' + (m.priceCny ? UI.yuan(m.priceCny) : '') + '</td>' +
        '<td><div class="mk-btns"><button class="btn btn--sm" data-a="editmap" data-id="' + esc(m.id) + '">고치기</button><button class="btn btn--sm btn--line" data-a="delmap" data-id="' + esc(m.id) + '">지우기</button></div></td></tr>';
    }).join('');
    return '<div class="mk-bar"><span>한 번 매칭하면 같은 상품·옵션의 다음 주문부터 구매대행 신청서를 자동으로 만듭니다.</span><span class="sp"><button class="btn btn--sm" data-a="newmap" type="button">매칭 추가</button></span></div>' +
      '<div class="table-wrap"><table class="table table--cards mk-tbl"><thead><tr><th>마켓</th><th>마켓 상품</th><th>소싱 상품</th><th>개수 배수</th><th>단가</th><th></th></tr></thead><tbody>' + (body || '<tr><td colspan="6" class="empty">매칭이 없습니다. 「수집 주문」의 [매칭] 단추로 만들면 상품번호·옵션이 채워집니다.</td></tr>') + '</tbody></table></div>';
  }
  function mapPop(m, fromOrder) {
    var src = fromOrder ? PW.mkOrder(fromOrder) : null; m = m || {};
    var market = src ? src.market : m.market || 'naver', pid = src ? src.productId : m.productId || '', optK = src ? PW.mkOptKey(src) : m.optionKey || '*';
    var optName = src ? (src.optionText || '') : (m.optionKey && m.optionKey !== '*' ? m.optionKey.replace(/^(id|txt):/, '') : '');
    var el = UI.modal(src ? '매칭: ' + src.productName : m.id ? '매칭 고치기' : '매칭 추가',
      '<form id="mapF" class="form-grid">' +
      (src ? '<p class="f"><b>' + esc(PW.MK[market]) + ' 상품번호 ' + esc(pid) + '</b>' + (optName ? ' · 옵션 「' + esc(optName) + '」' : '') + '</p>'
        : '<div class="f"><label for="mMk">마켓</label><select id="mMk"><option value="naver"' + (market === 'naver' ? ' selected' : '') + '>스마트스토어</option><option value="coupang"' + (market === 'coupang' ? ' selected' : '') + '>쿠팡</option></select></div>' +
          '<div class="f"><label for="mPid">마켓 상품번호</label><input id="mPid" value="' + esc(pid) + '" required></div>') +
      '<div class="f"><label for="mOpt">어느 옵션에</label><select id="mOpt"><option value="*"' + (optK === '*' ? ' selected' : '') + '>이 상품의 모든 옵션</option>' + (optK !== '*' ? '<option value="' + esc(optK) + '" selected>이 옵션만 (' + esc(optName) + ')</option>' : '') + '</select></div>' +
      '<div class="f"><label for="mUrl">소싱 상품 주소 (1688·타오바오)</label><input id="mUrl" type="url" value="' + esc(m.url || '') + '" placeholder="https://detail.1688.com/offer/…" required></div>' +
      '<div class="f"><label for="mOt">소싱 옵션(색상·사이즈 글자 그대로)</label><input id="mOt" value="' + esc(m.optText || '') + '"></div>' +
      '<div class="f"><label for="mMul">개수 배수 (마켓 1개 = 소싱 몇 개)</label><input id="mMul" type="number" min="1" max="1000" value="' + (+m.mult || 1) + '"></div>' +
      '<div class="f"><label for="mCny">소싱 단가(위안, 모르면 비움)</label><input id="mCny" type="number" min="0" step="0.01" value="' + (m.priceCny || '') + '"></div>' +
      '<div class="f"><label for="mEn">영문 상품명(통관용, 선택)</label><input id="mEn" value="' + esc(m.nameEn || '') + '"></div>' +
      '<p class="f"><button class="btn" type="submit">저장</button> <button class="btn btn--line" type="button" data-close>닫기</button></p></form>');
    $('#mapF', el).addEventListener('submit', function (e) {
      e.preventDefault();
      var f = { id: m.id || undefined, fromOrder: src ? src.id : undefined, optionKey: $('#mOpt', el).value, url: $('#mUrl', el).value.trim(), optText: $('#mOt', el).value.trim(), mult: +$('#mMul', el).value || 1, priceCny: +$('#mCny', el).value || 0, nameEn: $('#mEn', el).value.trim() };
      if (!src) { f.market = $('#mMk', el).value; f.productId = $('#mPid', el).value.trim(); }
      var r = PW.mkSaveMap(me.id, f);
      if (!say(r, '매칭을 저장했습니다' + (r && r.created ? ' · 구매대행 신청서 ' + r.created + '장 자동 작성' : ''))) return;
      el.close(); render();
    });
  }
  function pcccPop(r) {
    var rc = r.receiver || {}, hist = /다른 이름/.test(r.why || '');
    var el = UI.modal('통관부호 확인: ' + (rc.nameKo || ''),
      '<form id="pcF" class="form-grid"><p class="f note note--warn"><span>' + esc(r.why || '') + '</span></p>' +
      '<div class="f"><label for="pNm">수취인 이름</label><input id="pNm" value="' + esc(rc.nameKo || '') + '"></div>' +
      '<div class="f"><label for="pNo">개인통관고유부호</label><input id="pNo" value="' + esc(rc.pccc || '') + '" placeholder="P000000000000"></div>' +
      '<p class="f"><small>구매자에게 확인한 이름·부호로 고치면 다시 확인해 신청서를 만듭니다.</small></p>' +
      '<p class="f"><button class="btn" type="submit">고쳐서 다시 확인</button>' + (hist ? ' <button class="btn btn--line" type="button" id="pcOk">구매자에게 확인함 · 그대로 진행</button>' : '') + ' <button class="btn btn--line" type="button" data-close>닫기</button></p></form>');
    function done(x) { if (!say(x)) return; UI.toast(x.state === 'ORDERED' ? '구매대행 신청서를 만들었습니다' : PW.MK_STATE[x.state] + (x.why ? ' — ' + x.why : '')); el.close(); render(); }
    $('#pcF', el).addEventListener('submit', function (e) { e.preventDefault(); done(PW.mkSetPccc(me.id, r.id, { nameKo: $('#pNm', el).value.trim(), pccc: $('#pNo', el).value.trim().toUpperCase() })); });
    var ok = $('#pcOk', el); if (ok) ok.addEventListener('click', function () { done(PW.mkSetPccc(me.id, r.id, { confirm: true })); });
  }

  /* ---------- 마진 ---------- */
  function margin() {
    var rows = rowsOf().filter(function (r) { return ['ORDERED', 'SHIP_WAIT', 'SENT', 'FAIL'].indexOf(r.state) >= 0; });
    var sum = { settle: 0, buy: 0, ship: 0, profit: 0, n: 0 }, pend = 0;
    var body = rows.map(function (r) {
      var g = PW.mkMargin(r);
      if (g.done) { sum.settle += g.settle; sum.buy += g.buy; sum.ship += g.ship; sum.profit += g.profit; sum.n++; } else pend++;
      return '<tr><td data-th="주문">' + esc(PW.MK[r.market]) + '<small>' + esc(r.orderNo) + '</small></td><td class="tl" data-th="상품">' + esc(r.productName) + '</td>' +
        '<td class="num" data-th="정산예정">' + won(g.settle) + (g.est ? '<small>수수료율로 추정</small>' : '') + '</td><td class="num" data-th="구매비용">' + won(g.buy) + '</td><td class="num" data-th="배송비">' + won(g.ship) + '</td>' +
        '<td class="num' + (g.profit < 0 ? ' minus' : '') + '" data-th="순이익"><b>' + won(g.profit) + '</b></td><td class="num" data-th="마진율">' + (g.rate == null ? '미정' : g.rate + '%') + '</td></tr>';
    }).join('');
    var top = sum.n ? '<div class="mk-sum"><span>계산된 ' + sum.n + '건 순이익 <b class="' + (sum.profit < 0 ? 'minus' : '') + '">' + PW.won(sum.profit) + '</b></span><span>마진율 <b>' + (sum.settle ? Math.round(sum.profit / sum.settle * 1000) / 10 + '%' : '-') + '</b></span>' + (pend ? '<span title="정산예정액·구매비용·배송비 가운데 아직 없는 값이 있는 주문">미정 ' + pend + '건</span>' : '') + '</div>' : '';
    return top + '<p class="mk-bar"><small>순이익 = 정산예정액 − 구매비용 − 포스트윙 배송비(국제 배송·추가·통관). 값이 아직 없으면 미정. 쿠팡은 「마켓 연동」의 판매수수료율로 정산예정액을 추정합니다.</small></p>' +
      '<div class="table-wrap"><table class="table table--cards mk-tbl"><thead><tr><th>주문</th><th>상품</th><th>정산예정</th><th>구매비용</th><th>배송비</th><th>순이익</th><th>마진율</th></tr></thead><tbody>' + (body || '<tr><td colspan="7" class="empty">신청서를 만든 주문이 없습니다.</td></tr>') + '</tbody></table></div>';
  }

  /* ---------- 마켓 연동 ---------- */
  var KEYS = { naver: [['clientId', '애플리케이션 ID'], ['clientSecret', '애플리케이션 시크릿']], coupang: [['vendorId', '업체코드'], ['accessKey', 'Access Key'], ['secretKey', 'Secret Key']] };
  var HELP = { naver: '커머스API센터(apicenter.commerce.naver.com)에서 만든 애플리케이션의 ID·시크릿', coupang: '쿠팡 Wing > 판매자 정보 > 추가판매정보 > OPEN API 키 발급의 업체코드·Access Key·Secret Key' };
  function link() {
    var conf = PW.mkConf(me.id), ms = PW.METHODS || {}, cs = (PW.db.settings.centers || []);
    var cards = ['naver', 'coupang'].map(function (k) {
      var a = (acc || []).filter(function (x) { return x.market === k; })[0];
      var st = !server ? '<span class="chip chip--mute">예시 모드</span>' : a ? (a.lastErr ? '<span class="chip chip--err" title="' + esc(a.lastErr) + '">수집 실패</span>' : '<span class="chip chip--done">연동됨</span>') : '<span class="chip chip--mute">연동 안 함</span>';
      var info = a ? '<p class="f"><small>' + Object.keys(a.tail || {}).map(function (t) { return esc((KEYS[k].filter(function (x) { return x[0] === t; })[0] || [t, t])[1]) + ' ' + esc(a.tail[t]); }).join(' · ') + (a.lastOkAt ? ' · 마지막 수집 ' + esc(a.lastOkAt) : '') + '</small>' + (a.lastErr ? '<br><small class="why">' + esc(a.lastErr) + '</small>' : '') + '</p>' : '';
      return '<form class="mk-card" data-mk="' + k + '"><h3>' + esc(PW.MK[k]) + ' ' + st + '</h3>' + info +
        '<p class="f"><small>' + esc(HELP[k]) + '</small></p><div class="mk-grid">' + KEYS[k].map(function (f) { return '<div class="f"><label>' + esc(f[1]) + '<input name="' + f[0] + '" autocomplete="off" spellcheck="false"' + (/secret|Secret/.test(f[0]) ? ' type="password"' : '') + (server ? '' : ' disabled') + ' placeholder="' + (a ? '바꿀 때만 다시 넣으십시오' : '') + '"></label></div>'; }).join('') + '</div>' +
        '<p class="mk-btns"><button class="btn btn--sm" type="submit"' + (server ? '' : ' disabled') + '>' + (a ? '키 바꾸기' : '연동하기') + '</button>' + (a ? '<button class="btn btn--sm btn--line" type="button" data-a="unlink" data-id="' + k + '">연동 끊기</button>' : '') + '</p></form>';
    }).join('');
    var note = !server ? '<div class="note"><span>예시 자료 모드에서는 키를 저장하지 않습니다. 키는 서버에만 암호화해 두고, 화면에는 끝 4자리만 보입니다.</span></div>' : accWhy ? '<div class="note note--warn"><span>' + esc(accWhy) + '</span></div>' : '';
    var cfg = '<form class="mk-card" id="confF"><h3>자동처리 설정</h3><div class="mk-grid">' +
      '<div class="f"><label><input type="checkbox" id="cAuto"' + (conf.auto ? ' checked' : '') + '> 매칭·통관부호가 맞으면 구매대행 신청서를 자동으로 만듦</label></div>' +
      '<div class="f"><label><input type="checkbox" id="cPay"' + (conf.autoPay ? ' checked' : '') + '> 배송비 자동결제(예치금)</label></div>' +
      '<div class="f"><label>배송센터<select id="cCen">' + cs.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === conf.centerId ? ' selected' : '') + '>' + esc(c.name || c.id) + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="f"><label>운송방식<select id="cMet">' + Object.keys(ms).map(function (k) { return '<option value="' + k + '"' + (k === conf.methodId ? ' selected' : '') + '>' + esc(ms[k].name) + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="f"><label>쿠팡 판매수수료율(%) — 정산예정액 추정<input id="cFee" type="number" min="0" max="49" step="0.1" value="' + (conf.feeRate.coupang == null ? '' : conf.feeRate.coupang) + '" placeholder="비우면 미정"></label></div>' +
      '</div><p class="mk-btns"><button class="btn btn--sm" type="submit">설정 저장</button></p></form>';
    return note + cards + cfg;
  }
  function loadAcc() {
    if (!server || !allowed()) return;   // 수강생·허용 회원이 아니면 서버에 묻지 않음(403 오류가 콘솔에 남던 것)
    PW.api._call('GET', '/api/market/accounts').then(function (j) { acc = j.ok ? j.accounts : []; accWhy = j.ok ? j.why || '' : j.why || ''; render(); });
  }
  function saveKey(form) {
    var k = form.dataset.mk, body = {};
    KEYS[k].forEach(function (f) { body[f[0]] = form.elements[f[0]].value.trim(); });
    PW.api._call('PUT', '/api/market/accounts/' + k, body).then(function (j) {
      KEYS[k].forEach(function (f) { form.elements[f[0]].value = ''; });   // 넣은 키는 화면에도 남기지 않음
      if (!j.ok) return UI.toast(j.why || '저장하지 못했습니다');
      UI.toast(PW.MK[k] + ' 연동 키를 저장했습니다'); loadAcc();
    });
  }

  /* ---------- 그리기 ---------- */
  function render() {
    if (!allowed()) {
      $('#app').hidden = true; $('#deny').hidden = false;
      $('#deny').innerHTML = '<div class="note"><span>주문 자동처리는 수강생 전용 기능입니다. 수강 중이시면 1:1 문의에 아이디를 적어 주시면 열어 드립니다.</span></div>';
      return;
    }
    $('#deny').hidden = true; $('#app').hidden = false;
    $$('#tabs button').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.t === tab)); });
    $('#view').innerHTML = tab === 'orders' ? orders() : tab === 'maps' ? maps() : tab === 'margin' ? margin() : tab === 'link' ? link() : home();
  }
  $$('#tabs button').forEach(function (b) { b.addEventListener('click', function () { tab = b.dataset.t; history.replaceState(null, '', '#' + tab); render(); }); });
  $('#view').addEventListener('click', function (e) {
    var t = e.target.closest('[data-go],[data-a],#fGo,#syncNow'); if (!t) return;
    if (t.dataset.go) { filt.state = t.dataset.go; tab = 'orders'; history.replaceState(null, '', '#orders'); return render(); }
    if (t.id === 'fGo') { filt.state = $('#fSt').value; filt.market = $('#fMk').value; filt.q = $('#fQ').value.trim(); return render(); }
    if (t.id === 'syncNow') { t.disabled = true; PW.api._call('POST', '/api/market/sync', {}).then(function (j) { t.disabled = false; if (!j.ok) return UI.toast(j.why || '가져오지 못했습니다'); var n = (j.list || []).reduce(function (a, x) { return a + (x.added || 0); }, 0); UI.toast(n ? '새 주문 ' + n + '건을 가져왔습니다' : '새 주문이 없습니다'); loadAcc(); }); return; }
    var id = t.dataset.id, a = t.dataset.a, r = id && PW.mkOrder(id);
    if (a === 'map' && r) return mapPop(null, id);
    if (a === 'pccc' && r) return pcccPop(r);
    if (a === 'retry' && r) { if (say(PW.mkRetry(me.id, id), '다시 보냅니다')) render(); return; }
    if (a === 'skip' && r) { if (confirm('이 주문을 자동처리에서 빼고 직접 처리할까요?') && say(PW.mkSkip(me.id, id, true), '직접 처리로 뺐습니다')) render(); return; }
    if (a === 'unskip' && r) { if (say(PW.mkSkip(me.id, id, false), '자동처리로 다시 넣었습니다')) render(); return; }
    if (a === 'newmap') return mapPop(null, null);
    if (a === 'editmap') return mapPop(PW.mkMap(id), null);
    if (a === 'delmap') { if (confirm('이 매칭을 지울까요? 다음 주문부터는 다시 매칭이 필요합니다.') && say(PW.mkDelMap(me.id, id), '지웠습니다')) render(); return; }
    if (a === 'unlink') { if (!confirm(PW.MK[id] + ' 연동을 끊을까요? 저장한 키를 지웁니다.')) return; PW.api._call('DELETE', '/api/market/accounts/' + id, {}).then(function (j) { if (!j.ok) return UI.toast(j.why || '끊지 못했습니다'); UI.toast('연동을 끊었습니다'); loadAcc(); }); }
  });
  $('#view').addEventListener('submit', function (e) {
    var f = e.target;
    if (f.dataset && f.dataset.mk) { e.preventDefault(); return saveKey(f); }
    if (f.id === 'confF') {
      e.preventDefault();
      var fee = $('#cFee').value.trim();
      var r = PW.mkSetConf(me.id, { auto: $('#cAuto').checked, autoPay: $('#cPay').checked, centerId: $('#cCen').value, methodId: $('#cMet').value, feeRate: { coupang: fee === '' ? '' : +fee } });
      if (say(r, '설정을 저장했습니다' + (r && r.created ? ' · 신청서 ' + r.created + '장 자동 작성' : ''))) render();
    }
  });
  /* 서버가 거부하면(수강생 아님·남의 자료 등) 까닭을 띄우고 다시 그림 */
  window.addEventListener('pw:denied', function (e) { var d = e.detail || {}; if (/^mk/.test(d.fn || '')) { UI.toast(d.why || '하지 못했습니다'); render(); } });
  PW.on(function () { if (!document.querySelector('.modal')) render(); });
  window.addEventListener('hashchange', function () { var t = (location.hash || '').replace('#', ''); if (t && t !== tab) { tab = t; render(); } });
  render(); loadAcc();
})();
