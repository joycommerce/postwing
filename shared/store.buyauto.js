/* 포스트윙 공용 확장 — 자동구매(구매대행 → 1688·타오바오 결제대기까지 자동 담기) (12/8 대표 지시)
   "구매대행을 신청하면 자동으로 그 구매 내역을 수집해서, 내가 카드 긁기 전까지 1688이든 타오바오든 장바구니에 담아 결제대기로 해놓는 시스템"
   store.js 가 PW.EXT 로 불러온다. 서버(server/api/src/pwengine.js)·관리자·손님 화면이 같은 규칙을 쓴다.

   흐름
     고객이 구매비용을 결제(주문 BUY_PAID) → 살아 있는 상품 줄마다 「구매 작업」(db.buyJobs) 하나를 자동으로 만든다(주문 출처 — 고객 직접·마켓 자동 — 와 상관없이)
     대표님 PC 의 일꾼(tools/buyer)이 작업을 가져가(PW.buyTake) 상품 페이지에서 옵션·수량을 골라 장바구니에 담고 → 주문서(받는 곳 = 포스트윙 중국 창고, 받는 사람 = 사서함번호)를 만들어
     결제 직전(待付款)까지만 → 결과를 보고(PW.buyReport). 결제는 대표님이 플랫폼에서 직접(카드). 일꾼은 결제 단추를 누르지 않는다.
     일꾼이 구매 목록(已买到的宝贝·采购订单)을 읽어 결제완료·중국 운송장을 보고하면 → 상품 줄에 오더번호·트래킹번호가 들어가고, 주문의 모든 작업이 결제완료 이상이면 주문은 구매완료(BUY_DONE)

   작업 상태(job.state)
     WAIT 담기대기 → CART 장바구니담음 → ORDERED 결제대기(플랫폼 주문 생성, 미결제) → PAID 결제완료(대표님 카드) → SHIPPED 중국발송(중국 운송장)
     PRICE 가격변동 확인(견적 단가보다 settings.buyAuto.priceTol % 넘게 오름 — 멈춤, 관리자가 「다시 담기」를 누르면 그 값까지 허락) · FAIL 실패(품절·옵션없음·화면 구조 다름 등 사유)
     MANUAL 수동구매(자동으로 못 사는 쇼핑몰·URL 없음) · CANCEL 취소(상품취소·주문 취소 — 이미 플랫폼 주문이 있으면 job.warn 에 「플랫폼 주문 취소 필요」)

   자료
     db.buyJobs = [{ id, no, orderId, proNo, idx, memberId, box, platform, url, name, option, qty, quoteCny, img, state, reason, warn,
                     unitCny(플랫폼 단가), amountCny(플랫폼 주문 합계), platformOrderNo, seller, priceOk(허락한 단가), cnTracking, cnCarrier,
                     tries, lockAt, lockBy, at:{CART, ORDERED, PAID, SHIPPED}, created, updated, log:[{at, by, text}] }]
     db.settings.buyAuto = { on: true(결제완료 때 자동 생성), priceTol: 5(%) }
     상품 줄: it.buyStep = 작업 상태(손님 화면의 「구매진행」 글), 플랫폼 주문이 생기면 it.shopOrderNo = 플랫폼 주문번호
   손님에게는 작업(db.buyJobs)을 주지 않는다(플랫폼 금액·주문번호는 관리자만) — 서버 pwengine.viewRow 가 막고, 손님 화면은 it.buyStep 만 읽는다 */
(function (root) {
  'use strict';
  var PW = root.PW; if (!PW) return;
  var U = function () { return PW._; };
  var fail = function (why) { return { ok: false, why: why }; };
  var r2 = function (x) { return Math.round((+x || 0) * 100) / 100; };

  PW.BUY_JOB_STATE = { WAIT: '담기대기', CART: '장바구니담음', ORDERED: '결제대기', PAID: '결제완료', SHIPPED: '중국발송', PRICE: '가격변동 확인', FAIL: '실패', MANUAL: '수동구매', CANCEL: '취소' };
  PW.BUY_JOB_ORDER = ['PRICE', 'FAIL', 'MANUAL', 'WAIT', 'CART', 'ORDERED', 'PAID', 'SHIPPED', 'CANCEL'];   // 화면 순서: 사람이 봐야 할 것부터
  PW.BUY_PLATFORM = { '1688': '1688', taobao: '타오바오', tmall: '티몰', etc: '기타' };
  var AUTO = ['1688', 'taobao', 'tmall'];   // 일꾼이 다루는 쇼핑몰
  var PRE = ['WAIT', 'CART', 'PRICE', 'FAIL', 'MANUAL'];   // 플랫폼 주문 전
  var POST = ['ORDERED', 'PAID', 'SHIPPED'];               // 플랫폼 주문 뒤
  var LOCK_MIN = 20;   // 일꾼이 가져간 작업을 다른 일꾼이 다시 가져가지 않는 시간(분)

  /* 상품 URL → 쇼핑몰 */
  PW.buyPlatform = function (url) {
    var u = String(url || '').trim().toLowerCase();
    if (!u) return 'etc';
    if (/(^|[\/.])1688\.com(\/|$|\?|:)/.test(u)) return '1688';
    if (/(^|[\/.])tmall\.(com|hk)(\/|$|\?|:)/.test(u)) return 'tmall';
    if (/(^|[\/.])taobao\.com(\/|$|\?|:)/.test(u) || /(^|\/\/)(m\.)?tb\.cn\//.test(u)) return 'taobao';
    return 'etc';
  };
  /* 대표님이 한 번에 결제할 곳: 쇼핑몰의 「결제 기다리는 주문(待付款)」 목록 */
  PW.BUY_PAY_URL = {
    '1688': 'https://trade.1688.com/order/buyer_order_list.htm?tradeStatus=waitbuyerpay',
    taobao: 'https://buyertrade.taobao.com/trade/itemlist/list_bought_items.htm?tabCode=waitPay',
    tmall: 'https://buyertrade.taobao.com/trade/itemlist/list_bought_items.htm?tabCode=waitPay'
  };
  /* 플랫폼 주문 한 건 보기 */
  PW.buyOrderUrl = function (job) {
    var n = encodeURIComponent(String((job && job.platformOrderNo) || '').trim()); if (!n) return '';
    if (job.platform === '1688') return 'https://trade.1688.com/order/new_step_order_detail.htm?orderId=' + n;
    if (job.platform === 'taobao' || job.platform === 'tmall') return 'https://trade.taobao.com/trade/detail/trade_order_detail.htm?biz_order_id=' + n;
    return '';
  };
  /* 손님 화면 「구매진행」 글(가격변동·실패 같은 안쪽 사정은 보이지 않고 준비중으로) */
  PW.buyStepLabel = function (code) {
    return ({ WAIT: '구매 준비중', CART: '구매 준비중', PRICE: '구매 준비중', FAIL: '구매 준비중', MANUAL: '구매 준비중', ORDERED: '구매 진행중', PAID: '구매완료', SHIPPED: '구매완료 · 중국 내 배송중' })[code] || '';
  };

  PW.ensure(function (db) {
    if (!Array.isArray(db.buyJobs)) db.buyJobs = [];
    if (db.settings && !db.settings.buyAuto) db.settings.buyAuto = { on: true, priceTol: 5 };
  });
  var cfg = function () { var c = (PW.db.settings && PW.db.settings.buyAuto) || {}; return { on: c.on !== false, priceTol: c.priceTol == null || c.priceTol === '' ? 5 : Math.max(0, +c.priceTol || 0) }; };
  var jobs = function () { if (!Array.isArray(PW.db.buyJobs)) PW.db.buyJobs = []; return PW.db.buyJobs; };
  PW.buyJob = function (id) { return jobs().filter(function (j) { return j.id === id; })[0] || null; };
  PW.buyJobsOf = function (orderId) { return jobs().filter(function (j) { return j.orderId === orderId; }); };
  function jlog(j, by, text) { j.log = j.log || []; j.log.push({ at: PW.now(), by: by || '시스템', text: text }); if (j.log.length > 60) j.log.splice(0, j.log.length - 60); j.updated = PW.now(); }
  function itemOf(j) {
    var o = PW.order(j.orderId); if (!o) return { o: null, it: null, idx: -1 };
    var idx = -1;
    if (j.proNo) o.items.some(function (x, k) { if (String(x.proNo) === String(j.proNo)) { idx = k; return true; } return false; });
    if (idx < 0 && o.items[j.idx] && !j.proNo) idx = j.idx;
    return { o: o, it: idx >= 0 ? o.items[idx] : null, idx: idx };
  }
  var dead = function (it) { return !it || it.state === 'SOLDOUT' || it.state === 'DISCARD'; };
  function setState(j, to, by, text) {
    var from = j.state; j.state = to; j.at = j.at || {}; if (POST.indexOf(to) >= 0 || to === 'CART') j.at[to] = PW.now();
    jlog(j, by, (PW.BUY_JOB_STATE[from] || from || '') + ' → ' + PW.BUY_JOB_STATE[to] + (text ? ' · ' + text : ''));
    var x = itemOf(j); if (x.it) { if (to === 'CANCEL') delete x.it.buyStep; else x.it.buyStep = to; }
  }
  function optionText(it) { return String(it.option || [it.color, it.size].filter(Boolean).join(' / ') || '').trim(); }

  /* 주문 하나의 작업 만들기(없는 줄만). 돌려줌: 새로 만든 작업 수 */
  function makeJobs(o, by) {
    if (!o || o.type !== 'buy') return 0;
    var m = PW.member(o.memberId) || {}, n = 0, db = PW.db;
    o.items.forEach(function (it, k) {
      if (dead(it)) return;
      if (String(it.shopOrderNo || '').trim()) return;   // 이미 손으로 산 줄(오더번호 있음)은 건너뜀 — 두 번 사지 않게
      var has = jobs().some(function (j) { return j.orderId === o.id && (it.proNo ? String(j.proNo) === String(it.proNo) : j.idx === k); });   // 취소한 작업도 다시 만들지 않음(관리자가 「작업만 취소」 한 줄 — 손으로 삼)
      if (has) return;
      var pf = PW.buyPlatform(it.url);
      db.seq.buyJob = (db.seq.buyJob || 0) + 1;
      var j = { id: U().uid('bj'), no: db.seq.buyJob, orderId: o.id, proNo: it.proNo || '', idx: k, memberId: o.memberId, box: m.box || '', platform: pf, url: String(it.url || '').trim(),
        name: it.name || it.nameEn || '', option: optionText(it), qty: Math.max(1, Math.floor(+it.qty || 1)), quoteCny: r2(it.price), img: it.img || '',
        state: 'WAIT', reason: '', warn: '', unitCny: 0, amountCny: 0, platformOrderNo: '', seller: '', priceOk: 0, cnTracking: '', cnCarrier: '', tries: 0, lockAt: '', lockBy: '',
        at: {}, created: PW.now(), updated: PW.now(), log: [] };
      jlog(j, by, '구매 작업 생성 (' + PW.BUY_PLATFORM[pf] + ')');
      if (AUTO.indexOf(pf) < 0) { j.state = 'MANUAL'; j.reason = j.url ? '자동구매를 지원하지 않는 쇼핑몰입니다' : '상품 URL 이 없습니다'; jlog(j, by, '수동구매 · ' + j.reason); }
      jobs().push(j); it.buyStep = j.state; n++;
    });
    if (n) U().log(o, by || '시스템', '자동구매 작업 ' + n + '건 생성');
    return n;
  }
  /* 주문·상품이 바뀐 뒤 작업 맞추기: 취소된 상품·주문 → 작업 취소, 수량이 줄면 작업 수량도(플랫폼 주문 전), 플랫폼 주문 뒤면 확인 필요 표시 */
  function reconcile(o, by) {
    if (!o) return;
    PW.buyJobsOf(o.id).forEach(function (j) {
      if (j.state === 'CANCEL') return;
      var x = itemOf(j), gone = o.status === 'CANCEL' || dead(x.it);
      if (gone) {
        var after = POST.indexOf(j.state) >= 0;
        setState(j, 'CANCEL', by, o.status === 'CANCEL' ? '주문 취소' : '상품취소');
        if (after) j.warn = '플랫폼 주문 취소 필요' + (j.platformOrderNo ? ' (' + j.platformOrderNo + ')' : '');
        return;
      }
      var q = Math.max(1, Math.floor(+x.it.qty || 1));
      if (q !== j.qty) {
        if (POST.indexOf(j.state) >= 0) { j.warn = '수량이 ' + j.qty + ' → ' + q + ' 로 바뀜 — 플랫폼 주문 확인 필요'; jlog(j, by, j.warn); }
        else { jlog(j, by, '수량 ' + j.qty + ' → ' + q); j.qty = q; if (j.state === 'CART') setState(j, 'WAIT', by, '수량이 바뀌어 다시 담기'); }
      }
    });
  }
  PW.hooks.status.push(function (o, from, to, opt, actor) {
    if (!o || o.type !== 'buy') return;
    if (to === 'BUY_PAID' && cfg().on) makeJobs(o, actor || '시스템');
    if (to === 'CANCEL') reconcile(o, actor || '시스템');
  });
  /* 상품취소(아름 fnProSoldOut)·상품 삭제 뒤에도 작업을 맞춤 */
  var ACTOR_AT = { cancelBuyItem: 2, removeItem: 2, refundBuy: 1, deleteOrder: 1 };
  Object.keys(ACTOR_AT).forEach(function (fn) {
    var base = PW[fn]; if (typeof base !== 'function' || base._buyWrap) return;
    var w = function (orderId) {
      var r = base.apply(this, arguments), a = arguments[ACTOR_AT[fn]], by = typeof a === 'string' && a ? a : '관리자';
      try {
        if (r && r.ok !== false && PW.buyJobsOf(orderId).some(function (j) { return j.state !== 'CANCEL'; })) {
          var o = PW.order(orderId);
          if (o) reconcile(o, by);
          else PW.buyJobsOf(orderId).forEach(function (j) { if (j.state === 'CANCEL') return; var after = POST.indexOf(j.state) >= 0; setState(j, 'CANCEL', by, '주문 삭제'); if (after) j.warn = '플랫폼 주문 취소 필요' + (j.platformOrderNo ? ' (' + j.platformOrderNo + ')' : ''); });
          PW.save();
        }
      } catch (e) { console.error(e); }
      return r;
    };
    w._buyWrap = true; Object.keys(base).forEach(function (k) { w[k] = base[k]; }); PW[fn] = w;
  });

  /* 결제완료(BUY_PAID) 구매대행 주문 가운데 작업이 없는 줄을 찾아 작업 만들기(이 기능을 켜기 전에 결제된 주문 · 자동 생성이 꺼져 있던 동안의 주문).
     오더번호가 이미 있는 줄(손으로 산 것)은 건너뜀. → {ok, made, orders} */
  PW.buyAutoScan = function (actor) {
    var made = 0, ords = 0;
    PW.db.orders.forEach(function (o) { if (o.type === 'buy' && o.status === 'BUY_PAID') { var n = makeJobs(o, actor || '관리자'); if (n) { made += n; ords++; } } });
    if (made) PW.save();
    return { ok: true, made: made, orders: ords };
  };
  /* 설정: {on, priceTol} */
  PW.buyAutoSet = function (patch, actor) {
    patch = patch || {}; var s = PW.db.settings.buyAuto = PW.db.settings.buyAuto || { on: true, priceTol: 5 };
    if (patch.on !== undefined) s.on = !!patch.on;
    if (patch.priceTol !== undefined) { var t = +patch.priceTol; if (!(t >= 0 && t <= 100)) return fail('가격변동 허용 비율은 0 ~ 100 % 로 적어 주십시오'); s.priceTol = r2(t); }
    PW.save(); return { ok: true, on: s.on, priceTol: s.priceTol };
  };

  /* ===== 일꾼 ===== */
  /* 일꾼에게 줄 작업 한 건(개인정보는 사서함번호만. 받는 곳은 센터 주소) */
  function forWorker(j) {
    var x = itemOf(j), o = x.o || {}, c = (PW.center && PW.center(o.centerId)) || (PW.db.settings.centers || [])[0] || {};
    var shipTo = { name: j.box || 'POSTWING', tel: c.tel || '', zip: c.zip || '', addr: String(c.addr || '') + (j.box ? ' ' + j.box : ''), center: c.name || '' };
    return { id: j.id, no: j.no, orderId: j.orderId, proNo: j.proNo, platform: j.platform, url: j.url, name: j.name, option: j.option, qty: j.qty, quoteCny: j.quoteCny, seller: j.seller || '', unitCny: j.unitCny || 0,
      priceOk: j.priceOk || 0, maxUnitCny: r2(Math.max(j.priceOk || 0, j.quoteCny * (1 + cfg().priceTol / 100))), state: j.state, platformOrderNo: j.platformOrderNo, box: j.box, shipTo: shipTo, tries: j.tries };
  }
  /* 담을 작업 가져가기. opt: {limit(기본 5, 최대 30), platform('1688'|'taobao'|'tmall'|'' 전부), states(기본 ['WAIT'])} → {ok, jobs:[…]}
     가져간 작업은 LOCK_MIN 분 동안 다른 일꾼이 다시 가져가지 않는다(결과 보고가 오면 풀림) */
  PW.buyTake = function (opt, actor) {
    opt = opt || {}; actor = actor || '구매일꾼';
    var lim = Math.max(1, Math.min(30, Math.floor(+opt.limit || 5))), pf = String(opt.platform || ''), now = new Date(), out = [];
    var sts = (Array.isArray(opt.states) ? opt.states : ['WAIT']).filter(function (s) { return s === 'WAIT' || s === 'CART'; }); if (!sts.length) sts = ['WAIT'];   // CART: 장바구니에 담긴 것을 주문서로(일꾼 --order)
    var stale = function (j) { if (!j.lockAt) return true; var t = new Date(String(j.lockAt).replace(' ', 'T') + ':00'); return isNaN(t) || (now - t) / 60000 >= LOCK_MIN; };
    jobs().forEach(function (j) {
      if (out.length >= lim || sts.indexOf(j.state) < 0 || AUTO.indexOf(j.platform) < 0 || (pf && j.platform !== pf) || !stale(j)) return;
      var x = itemOf(j); if (!x.o || x.o.status !== 'BUY_PAID' || dead(x.it)) return;
      j.lockAt = PW.now(); j.lockBy = actor; j.tries = (j.tries || 0) + 1; out.push(forWorker(j));
    });
    if (out.length) PW.save();
    return { ok: true, jobs: out };
  };
  /* 결제·운송장을 거둘 작업(플랫폼 주문이 있고 아직 중국발송 전) → {ok, jobs:[…]} */
  PW.buyWatchList = function (opt) {
    opt = opt || {}; var pf = String(opt.platform || '');
    return { ok: true, jobs: jobs().filter(function (j) { return (j.state === 'ORDERED' || j.state === 'PAID') && j.platformOrderNo && (!pf || j.platform === pf); }).map(forWorker) };
  };
  /* 주문의 모든 작업이 결제완료 이상이면 구매완료로 */
  function maybeDone(o, by) {
    if (!o || o.status !== 'BUY_PAID') return false;
    var live = PW.buyJobsOf(o.id).filter(function (j) { return j.state !== 'CANCEL'; });
    if (!live.length || !live.every(function (j) { return j.state === 'PAID' || j.state === 'SHIPPED'; })) return false;
    var left = o.items.some(function (it, k) { return !dead(it) && !String(it.shopOrderNo || '').trim() && !live.some(function (j) { return itemOf(j).idx === k; }); });
    if (left) return false;
    var r = PW.setStatus(o.id, 'BUY_DONE', by || '구매일꾼', { system: true, noSave: true, memo: '자동구매: 모든 상품 플랫폼 결제완료' });
    return !!(r && r.ok);
  }
  /* 중국 운송장을 상품 줄에 넣음. 같은 주문의 다른 줄이 같은 운송장(한 판매자 묶음 배송)이면 그 줄에도 그대로(입고스캔이 함께 처리 — store.order.js syncTwins) */
  function putTracking(j, by) {
    var x = itemOf(j); if (!x.it) return '상품 줄을 찾지 못했습니다';
    var trk = PW.cleanTracking(j.cnTracking); if (!trk) return '';
    if (PW.norm(x.it.tracking) === PW.norm(trk)) return '';
    if (x.it.state && x.it.state !== 'WAIT') return '이미 입고된 상품이라 트래킹번호를 넣지 않았습니다';
    var hit = PW.findByTracking(trk);
    if (hit && hit.order === x.o) {   // 같은 주문의 다른 줄(묶음 배송)
      x.it.tracking = trk; U().log(x.o, by, '송장번호 ' + trk + ' (' + (x.it.name || '') + ' · 같은 판매자 묶음 배송)');
      (x.it.log = x.it.log || []).push({ at: PW.now(), actor: by, text: '트래킹번호 등록 / 트래킹번호 : 없음 → ' + trk + ' (자동구매)' });
    } else {
      var r = PW.setItemTracking(x.o.id, x.idx, trk, by);
      if (!r || r.ok === false) return (r && r.why) || '트래킹번호를 넣지 못했습니다';
    }
    if (j.cnCarrier && !x.it.carrier) x.it.carrier = j.cnCarrier;
    return '';
  }
  /* 일꾼 결과 보고. rep: {state:'CART'|'ORDERED'|'PAID'|'SHIPPED'|'FAIL', unitCny, amountCny, platformOrderNo, seller, reason, cnTracking, cnCarrier}
     → {ok, state, why} · 가격이 견적 단가 × (1 + priceTol%) 를 넘으면 state 'PRICE' 로 멈춤(ok:true, stopped:true) */
  PW.buyReport = function (jobId, rep, actor) {
    rep = rep || {}; actor = actor || '구매일꾼';
    var j = PW.buyJob(jobId); if (!j) return fail('구매 작업이 없습니다');
    var to = String(rep.state || ''), x = itemOf(j);
    if (['CART', 'ORDERED', 'PAID', 'SHIPPED', 'FAIL'].indexOf(to) < 0) return fail('보고할 수 없는 상태입니다 (' + to + ')');
    if (j.state === 'CANCEL') { j.lockAt = ''; if (to === 'ORDERED' && rep.platformOrderNo) { j.platformOrderNo = String(rep.platformOrderNo).trim(); j.warn = '플랫폼 주문 취소 필요 (' + j.platformOrderNo + ')'; jlog(j, actor, '취소된 작업에 플랫폼 주문이 생김 — ' + j.warn); PW.save(); } return fail('취소된 작업입니다' + (j.warn ? ' · ' + j.warn : '')); }
    if (!x.o) return fail('주문이 없습니다');
    var unit = r2(rep.unitCny), amt = r2(rep.amountCny);
    var tooHigh = function () { var cap = Math.max(j.priceOk || 0, j.quoteCny * (1 + cfg().priceTol / 100)); return unit > 0 && j.quoteCny > 0 && unit > cap + 1e-9; };
    var pctUp = function () { return j.quoteCny > 0 ? Math.round((unit / j.quoteCny - 1) * 1000) / 10 : 0; };
    if (unit > 0) j.unitCny = unit;
    if (rep.seller) j.seller = String(rep.seller).slice(0, 80);
    j.lockAt = '';
    if (to === 'FAIL') {
      if (POST.indexOf(j.state) >= 0) return fail('이미 플랫폼 주문이 있는 작업입니다 (' + PW.BUY_JOB_STATE[j.state] + ')');
      j.reason = String(rep.reason || '사유 없음').slice(0, 200); setState(j, 'FAIL', actor, j.reason); PW.save(); return { ok: true, state: 'FAIL' };
    }
    if (to === 'CART' || to === 'ORDERED') {
      if (POST.indexOf(j.state) >= 0 && !(to === 'ORDERED' && j.state === 'ORDERED')) return fail('이미 ' + PW.BUY_JOB_STATE[j.state] + ' 인 작업입니다');
      if (j.state === 'MANUAL') return fail('수동구매 작업입니다');
      if (x.o.status !== 'BUY_PAID') return fail('결제완료(구매대행) 주문이 아닙니다 (' + PW.STATUS(x.o.status) + ')');
      if (j.state === 'PRICE' && !(unit > 0 && !tooHigh() && j.priceOk > 0)) {   // 가격변동으로 멈춘 작업은 관리자 「다시 담기」 전까지 그대로(그사이 생긴 플랫폼 주문번호는 남기고 확인 필요 표시)
        if (to === 'ORDERED' && rep.platformOrderNo) { j.platformOrderNo = String(rep.platformOrderNo).trim(); j.warn = '가격변동 확인 중에 플랫폼 주문이 생김 — 결제 전에 확인'; jlog(j, actor, j.warn + ' (' + j.platformOrderNo + ')'); PW.save(); }
        return { ok: true, state: 'PRICE', stopped: true, why: j.reason || '가격변동 확인 대기' };
      }
      if (tooHigh()) {
        j.reason = '가격변동 확인: 견적 ¥' + j.quoteCny + ' → 지금 ¥' + unit + ' (+' + pctUp() + '%)';
        if (to === 'ORDERED' && rep.platformOrderNo) { j.platformOrderNo = String(rep.platformOrderNo).trim(); j.warn = '가격이 오른 채 플랫폼 주문이 생김 — 결제 전에 확인'; }
        setState(j, 'PRICE', actor, j.reason); PW.save(); return { ok: true, state: 'PRICE', stopped: true, why: j.reason };
      }
      j.reason = '';
      if (to === 'CART') { setState(j, 'CART', actor, unit ? '단가 ¥' + unit : ''); PW.save(); return { ok: true, state: 'CART' }; }
      var no = String(rep.platformOrderNo || '').trim(); if (!no) return fail('플랫폼 주문번호가 없습니다');
      j.platformOrderNo = no; if (amt > 0) j.amountCny = amt;
      if (x.it && !String(x.it.shopOrderNo || '').trim()) x.it.shopOrderNo = no;
      setState(j, 'ORDERED', actor, '주문번호 ' + no + (amt ? ' · ¥' + amt : '')); PW.save(); return { ok: true, state: 'ORDERED' };
    }
    // PAID · SHIPPED: 플랫폼 주문이 있어야(수동 완료는 PW.buyManualDone)
    if (['ORDERED', 'PAID', 'SHIPPED'].indexOf(j.state) < 0) return fail('플랫폼 주문이 없는 작업입니다 (' + PW.BUY_JOB_STATE[j.state] + ')');
    if (rep.platformOrderNo && String(rep.platformOrderNo).trim() !== j.platformOrderNo) return fail('플랫폼 주문번호가 다릅니다');
    if (amt > 0) j.amountCny = amt;
    if (to === 'PAID') { if (j.state === 'ORDERED') setState(j, 'PAID', actor, amt ? '¥' + amt : ''); }
    else {
      var trk = PW.cleanTracking(rep.cnTracking); if (!trk) return fail('중국 운송장 번호가 없습니다');
      j.cnTracking = trk; if (rep.cnCarrier) j.cnCarrier = String(rep.cnCarrier).slice(0, 40);
      var why = putTracking(j, actor); if (why) { j.warn = why; jlog(j, actor, '운송장 ' + trk + ' — ' + why); } else if (/트래킹/.test(j.warn || '')) j.warn = '';
      if (j.state !== 'SHIPPED') setState(j, 'SHIPPED', actor, '운송장 ' + (j.cnCarrier ? j.cnCarrier + ' ' : '') + trk);
    }
    maybeDone(x.o, actor);
    PW.save(); return { ok: true, state: j.state, warn: j.warn || '' };
  };

  /* ===== 관리자 단추 ===== */
  /* 다시 담기: 실패·가격변동·수동구매 → 담기대기. 가격변동이면 지금 단가까지 허락(priceOk) */
  PW.buyRetry = function (jobId, actor) {
    var j = PW.buyJob(jobId); if (!j) return fail('구매 작업이 없습니다');
    if (['FAIL', 'PRICE', 'MANUAL', 'CART', 'WAIT'].indexOf(j.state) < 0) return fail(PW.BUY_JOB_STATE[j.state] + ' 작업은 다시 담을 수 없습니다');
    var x = itemOf(j); if (!x.o || x.o.status !== 'BUY_PAID' || dead(x.it)) return fail('결제완료 상태의 살아 있는 상품만 다시 담을 수 있습니다');
    if (j.state === 'PRICE' && j.unitCny > 0) j.priceOk = Math.max(j.priceOk || 0, j.unitCny);
    if (j.state === 'MANUAL' && AUTO.indexOf(PW.buyPlatform(x.it.url)) < 0) return fail('자동구매를 지원하지 않는 쇼핑몰입니다. 수동 완료로 처리해 주십시오');
    if (x.it) { j.url = String(x.it.url || j.url); j.platform = PW.buyPlatform(j.url); j.option = optionText(x.it) || j.option; }
    var was = j.state; j.reason = ''; j.lockAt = ''; if (j.state !== 'WAIT') setState(j, 'WAIT', actor || '관리자', was === 'PRICE' ? '단가 ¥' + j.priceOk + ' 까지 허락' : '다시 담기');
    PW.save(); return { ok: true };
  };
  /* 수동 완료: 대표님이 손으로 산 것. info: {platformOrderNo, amountCny, cnTracking, cnCarrier} — 운송장이 있으면 중국발송, 없으면 결제완료 */
  PW.buyManualDone = function (jobId, info, actor) {
    info = info || {}; actor = actor || '관리자';
    var j = PW.buyJob(jobId); if (!j) return fail('구매 작업이 없습니다');
    if (j.state === 'CANCEL' || j.state === 'SHIPPED') return fail(PW.BUY_JOB_STATE[j.state] + ' 작업입니다');
    var x = itemOf(j); if (!x.o || dead(x.it)) return fail('상품이 없거나 취소된 상품입니다');
    var no = String(info.platformOrderNo || '').trim();
    if (no) { j.platformOrderNo = no; if (x.it && !String(x.it.shopOrderNo || '').trim()) x.it.shopOrderNo = no; }
    if (+info.amountCny > 0) j.amountCny = r2(info.amountCny);
    j.reason = ''; j.lockAt = '';
    if (j.state !== 'PAID') setState(j, 'PAID', actor, '수동 완료' + (no ? ' · 주문번호 ' + no : ''));
    var trk = PW.cleanTracking(info.cnTracking);
    if (trk) { j.cnTracking = trk; if (info.cnCarrier) j.cnCarrier = String(info.cnCarrier).slice(0, 40); var why = putTracking(j, actor); if (why) j.warn = why; setState(j, 'SHIPPED', actor, '운송장 ' + trk); }
    maybeDone(x.o, actor);
    PW.save(); return { ok: true, state: j.state, warn: j.warn || '' };
  };
  /* 작업만 취소(상품·주문은 그대로 — 자동구매하지 않고 손으로 살 때). 플랫폼 주문이 이미 있으면 취소 필요 표시 */
  PW.buyCancelJob = function (jobId, actor, memo) {
    var j = PW.buyJob(jobId); if (!j) return fail('구매 작업이 없습니다');
    if (j.state === 'CANCEL') return { ok: true };
    if (j.state === 'PAID' || j.state === 'SHIPPED') return fail('결제가 끝난 작업은 취소할 수 없습니다');
    var after = j.state === 'ORDERED'; setState(j, 'CANCEL', actor || '관리자', memo || '관리자 취소');
    if (after) j.warn = '플랫폼 주문 취소 필요' + (j.platformOrderNo ? ' (' + j.platformOrderNo + ')' : '');
    j.lockAt = ''; PW.save(); return { ok: true, warn: j.warn || '' };
  };
  /* 확인했음: 경고 글(플랫폼 주문 취소 필요 등)을 지움 */
  PW.buyClearWarn = function (jobId, actor) {
    var j = PW.buyJob(jobId); if (!j) return fail('구매 작업이 없습니다');
    if (!j.warn) return { ok: true }; jlog(j, actor || '관리자', '확인 · ' + j.warn); j.warn = ''; PW.save(); return { ok: true };
  };
  /* 화면 머리: 상태별 수 · 결제대기 합계(쇼핑몰별) · 확인 필요 수 */
  PW.buySummary = function () {
    var cnt = {}, pay = {}, warn = 0;
    jobs().forEach(function (j) {
      cnt[j.state] = (cnt[j.state] || 0) + 1; if (j.warn) warn++;
      if (j.state === 'ORDERED') {   // 한 플랫폼 주문(같은 판매자 묶음)에 작업이 여럿이면 금액은 주문 하나로(합계 금액을 작업마다 보고해도 두 번 세지 않게)
        var p = pay[j.platform] = pay[j.platform] || { n: 0, cny: 0, orders: {} }, own = r2(j.unitCny * j.qty) || r2(j.quoteCny * j.qty), key = j.platformOrderNo || j.id;
        var cur = p.orders[key] || { amt: 0, sum: 0 }; cur.sum = r2(cur.sum + own); if (j.amountCny) cur.amt = Math.max(cur.amt, j.amountCny); p.orders[key] = cur; p.n++;
      }
    });
    Object.keys(pay).forEach(function (k) { var p = pay[k]; p.orderCount = Object.keys(p.orders).length; p.cny = r2(Object.keys(p.orders).reduce(function (s, x) { var c = p.orders[x]; return s + (c.amt || c.sum); }, 0)); delete p.orders; });
    var payN = 0, payCny = 0; Object.keys(pay).forEach(function (k) { payN += pay[k].n; payCny = r2(payCny + pay[k].cny); });
    return { count: cnt, pay: pay, payN: payN, payCny: payCny, warn: warn, on: cfg().on, priceTol: cfg().priceTol };
  };

  /* ===== 예시 자료(브라우저 localStorage 모드에서만 — 서버·시험에는 만들지 않음) ===== */
  PW.ensure(function (db) {
    if (typeof document === 'undefined' || db.buyDemo || PW.api && PW.api.enabled && PW.api.enabled()) return;
    if (!PW.member('m1') || !PW.member('m3') || !(db.orders || []).length) return;
    db.buyDemo = true;
    var sv = PW.save; PW.save = function () {};
    try {
      var mk = function (memberId, items) {
        var m = PW.member(memberId);
        var id = PW.createOrder({ type: 'buy', memberId: memberId, centerId: 'WH', methodId: 'SEA', actor: '회원', receiver: { kind: m.kind, nameKo: m.name, nameEn: m.nameEn, phone: m.phone, pccc: m.pccc, zip: m.zip, addr: m.addr },
          items: items.map(function (a) { return { shop: a[4], name: a[0], nameEn: a[0], category: '생활용품', qty: a[1], price: a[2], color: a[5] || '', size: a[6] || '', url: a[3], img: '' }; }) });
        var cny = items.reduce(function (s, a) { return s + a[1] * a[2]; }, 0), fx = (db.settings.fx || {}).CNY || 195, p = Math.round(cny * fx);
        PW.addCharge(id, { type: 'BUY', amount: p, lines: [{ code: 'BUY_PRO', name: '상품 구매비용 ¥' + cny, qty: 1, amount: p, cny: cny }], actor: '관리자', notify: false });
        PW.noNotify ? PW.noNotify(function () { PW.pay(id, { method: 'bank', actor: '관리자', depositor: m.name }); }) : PW.pay(id, { method: 'bank', actor: '관리자', depositor: m.name });
        if (PW.order(id).status !== 'BUY_PAID') PW.setStatus(id, 'BUY_PAID', '관리자', { system: true, noSave: true, notify: false });
        makeJobs(PW.order(id), '시스템');
        return PW.order(id);
      };
      var o1 = mk('m3', [['실리콘 냄비받침', 20, 4.5, 'https://detail.1688.com/offer/600000000001.html', '1688', '그레이'], ['스텐 계량스푼 5종', 20, 6.8, 'https://detail.1688.com/offer/600000000002.html', '1688']]);
      var o2 = mk('m1', [['니트 담요', 1, 89, 'https://item.taobao.com/item.htm?id=700000000001', 'Taobao', '베이지', '130x160']]);
      var o3 = mk('m3', [['PP 수납함 3단', 10, 32, 'https://detail.tmall.com/item.htm?id=700000000002', 'Tmall', '화이트']]);
      var o4 = mk('m1', [['데스크 매트', 2, 25, 'https://detail.1688.com/offer/600000000003.html', '1688', '블랙', '80x40'], ['케이블 정리함', 2, 18, 'https://www.example-shop.cn/goods/123', '기타']]);
      var J = function (o, k) { return PW.buyJobsOf(o.id).filter(function (j) { return itemOf(j).idx === k; })[0]; };
      PW.buyReport(J(o1, 0).id, { state: 'CART', unitCny: 4.5 }, '구매일꾼');
      PW.buyReport(J(o1, 0).id, { state: 'ORDERED', unitCny: 4.5, amountCny: 96, platformOrderNo: '3100000000000001', seller: '义乌 ○○日用' }, '구매일꾼');
      PW.buyReport(J(o1, 1).id, { state: 'ORDERED', unitCny: 6.8, amountCny: 136, platformOrderNo: '3100000000000001', seller: '义乌 ○○日用' }, '구매일꾼');
      PW.buyReport(J(o2, 0).id, { state: 'CART', unitCny: 99 }, '구매일꾼');   // 89 → 99 (+11%) 가격변동
      PW.buyReport(J(o3, 0).id, { state: 'FAIL', reason: '옵션(화이트)이 품절입니다' }, '구매일꾼');
      PW.buyReport(J(o4, 0).id, { state: 'ORDERED', unitCny: 25, amountCny: 58, platformOrderNo: '3100000000000002', seller: '杭州 ○○文具' }, '구매일꾼');
      PW.buyReport(J(o4, 0).id, { state: 'PAID', amountCny: 58 }, '구매일꾼');
      PW.buyReport(J(o4, 0).id, { state: 'SHIPPED', cnTracking: 'YT7700000000001', cnCarrier: '圆通(YTO)' }, '구매일꾼');
    } catch (e) { console.error(e); }
    finally { PW.save = sv; }
    try { sv(); } catch (e) { console.error(e); }   // 다 만든 뒤 한 번 저장(중간에 다른 함수가 제 저장으로 반쯤 만든 자료를 써 두므로, 끝 상태를 남겨야 고객 화면·다시 읽기에서도 같음)
  });
})(typeof window !== 'undefined' ? window : globalThis);
