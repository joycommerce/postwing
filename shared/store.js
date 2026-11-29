/* 포스트윙 공용 자료 저장소 (목업 단계)
   고객 사이트(web/)와 관리자·작업자 모바일(admin/)이 같은 자료를 본다.
   지금은 브라우저 localStorage('pw_v2'). 서버를 붙일 때는 이 파일의 함수 이름을 그대로 두고 속만 API 호출로 바꾼다.
   고치는 곳은 관리자 세션 한 곳뿐 — 필요한 칸·함수는 관리자 세션에 요청. */
(function (root) {
  'use strict';
  var KEY = 'pw_v2', SESSION = 'pw_v2_me';
  var PW = root.PW = root.PW || {};

  /* ================= 코드표 ================= */
  // 상태: name 한글, group 묶음, next 넘어갈 수 있는 상태(전이표), who 넘기는 사람
  var S = PW.STATUS_TABLE = {
    TEMP:        { name: '임시저장',     group: '배송대행', next: ['REQ', 'CANCEL'] },
    REQ:         { name: '접수신청',     group: '배송대행', next: ['IN_PROG', 'IN_DONE', 'TEMP', 'CANCEL'] },
    IN_PROG:     { name: '입고처리중',   group: '입출고',   next: ['IN_DONE', 'ERR_IN', 'NOT_ARRIVED', 'CANCEL'] },
    IN_DONE:     { name: '입고완료',     group: '입출고',   next: ['PACK', 'ERR_IN'] },
    PACK:        { name: '포장준비중',   group: '입출고',   next: ['IN_DONE'] },            // → PAY_WAIT 는 운임 저장이 넘김
    PAY_WAIT:    { name: '결제대기',     group: '입출고',   next: ['PACK'] },               // → PAID 는 결제가 넘김
    PAID:        { name: '결제완료',     group: '입출고',   next: ['OUT_READY', 'HOLD'] },
    OUT_READY:   { name: '출고대기',     group: '입출고',   next: ['OUT_DONE', 'PAID', 'HOLD'] },
    OUT_DONE:    { name: '출고완료',     group: '입출고',   next: ['OUT_READY'] },          // 출고취소. 추가비용은 비용 저장이 넘김
    EXTRA_WAIT:  { name: '추가비용 결제대기', group: '입출고', next: ['OUT_DONE'] },
    EXTRA_PAID:  { name: '추가비용 결제완료', group: '입출고', next: [] },
    ERR_IN:      { name: '오류입고',     group: '오류',     next: ['IN_PROG', 'ERR_IGN', 'CANCEL'] },
    ERR_IGN:     { name: '오류무시',     group: '오류',     next: ['IN_PROG', 'IN_DONE'] },
    NOT_ARRIVED: { name: '미도착',       group: '오류',     next: ['IN_PROG', 'CANCEL'] },
    HOLD:        { name: '출고보류',     group: '오류',     next: ['PAID', 'OUT_READY'] },
    CANCEL:      { name: '신청취소',     group: '오류',     next: ['REQ'] },
    BUY_QUOTE:   { name: '구매 견적요청', group: '구매대행', next: ['CANCEL'] },             // → BUY_PAY_WAIT 는 구매비용 저장이 넘김
    BUY_PAY_WAIT:{ name: '구매 결제대기', group: '구매대행', next: ['BUY_QUOTE'] },
    BUY_PAID:    { name: '구매 결제완료', group: '구매대행', next: ['BUY_DONE'] },
    BUY_DONE:    { name: '구매완료',     group: '구매대행', next: ['IN_PROG'] },            // 배송전환
    RET_REQ:     { name: '반품신청',     group: '반품',     next: ['CANCEL'] },
    RET_PAY_WAIT:{ name: '반품 결제대기', group: '반품',     next: ['RET_REQ'] },
    RET_PAID:    { name: '반품 결제완료', group: '반품',     next: ['RET_DONE'] },
    RET_DONE:    { name: '반품완료',     group: '반품',     next: ['REFUND_DONE'] },
    REFUND_DONE: { name: '환불완료',     group: '반품',     next: [] }
  };
  PW.GROUPS = ['구매대행', '배송대행', '입출고', '오류', '반품'];
  PW.FLOW = ['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'PACK', 'PAY_WAIT', 'PAID', 'OUT_READY', 'OUT_DONE'];
  PW.STATUS = function (code) { return (S[code] || {}).name || code; };
  PW.ITEM_STATE = { WAIT: '입고예정', ARRIVED: '입고완료', ERR: '오류입고', DISCARD: '폐기' };
  PW.CHARGE_TYPE = { SHIP: '국제 배송비', BUY: '구매비용', EXTRA: '추가비용', CUSTOMS: '통관비용', RETURN: '반품비용' };
  PW.METHODS = { SEA: { name: '해운', unit: 'kg' }, AIR: { name: '항공', unit: 'kg' }, LCL: { name: 'LCL 해운', unit: 'cbm' } };
  PW.CN_CARRIERS = ['顺丰(SF)', '中通(ZTO)', '圆通(YTO)', '韵达(Yunda)', '申通(STO)', '京东(JD)', '极兔(J&T)', '德邦(Deppon)', 'EMS'];
  PW.KR_CARRIERS = ['CJ대한통운', '한진택배', '경동화물', '대신화물'];
  PW.VOL_DIVISOR = 5000;

  /* ================= 도구 ================= */
  function pad(n) { return String(n).length < 2 ? '0' + n : String(n); }
  function tstr(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  PW.now = function () { return tstr(new Date()); };
  PW.today = function () { return PW.now().slice(0, 10); };
  PW.norm = function (s) { return String(s == null ? '' : s).replace(/[\s-]/g, '').toUpperCase(); };
  PW.won = function (n) { return Math.round(n || 0).toLocaleString('ko-KR') + '원'; };
  function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function ago(days, h, m) { var d = new Date(); if (days) { d.setDate(d.getDate() - days); d.setHours(h || 10, m || 0, 0, 0); } else d.setMinutes(d.getMinutes() - (m || 5)); return tstr(d); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ================= 저장 ================= */
  /* 확장 파일(shared/store.*.js)을 위한 자리
     PW.ensure(fn)  : fn(db) — 자료에 새 칸을 채움. 등록할 때 한 번, 그 뒤 자료를 다시 읽을 때마다 불림. 이미 있으면 건드리지 않게 쓸 것
     PW.hooks.status: [fn(order, from, to, opt, actor)] 상태가 바뀔 때마다
     PW.hooks.notify: [fn(order, tpl, extra) → true 면 기본 알림 대신 처리함] */
  PW.hooks = PW.hooks || { status: [], notify: [] };
  var ensures = [];
  PW.ensure = function (fn) { ensures.push(fn); if (PW.db) fn(PW.db); };
  var listeners = [];
  PW.on = function (fn) { listeners.push(fn); };
  function emit() { listeners.forEach(function (f) { try { f(); } catch (e) { console.error(e); } }); }
  PW.load = function () {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { d = null; }
    if (!d || d.v !== 2) { d = seed(); localStorage.setItem(KEY, JSON.stringify(d)); }
    // 예전에 저장된 자료에 나중에 생긴 칸 채우기
    if (!d.settings.schedule) d.settings.schedule = defaultSchedule();
    d.members.forEach(function (m) { m.addrBook = m.addrBook || []; m.inquiries = m.inquiries || []; });
    d.orders.forEach(function (o) { if (o.dest === undefined) o.dest = null; });
    PW.db = d; ensures.forEach(function (f) { try { f(d); } catch (e) { console.error(e); } }); return d;
  };
  PW.save = function () { PW.db.rev = (PW.db.rev || 0) + 1; localStorage.setItem(KEY, JSON.stringify(PW.db)); emit(); };
  PW.reset = function () { localStorage.removeItem(KEY); PW.load(); emit(); };
  // 다른 탭(고객 ↔ 관리자)이 저장하면 다시 읽음
  if (root.addEventListener) root.addEventListener('storage', function (e) { if (e.key === KEY) { PW.load(); emit(); } });

  function defaultSchedule() { return [{ methodId: 'SEA', days: [2, 4, 6] }, { methodId: 'AIR', days: [1, 2, 3, 4, 5] }, { methodId: 'LCL', days: [5] }]; }
  /* 받을 곳 종류: 로켓그로스·네이버 N배송 창고로 바로 보내는 직출고가 포스트윙의 차별점 */
  PW.DEST = { HOME: '일반 배송지', ROCKET: '쿠팡 로켓그로스', NAVER: '네이버 N배송', '3PL': '3PL 창고' };
  PW.destText = function (o) { var d = o.dest; if (!d || !d.type || d.type === 'HOME') return ''; return PW.DEST[d.type] + (d.centerName ? ' ' + d.centerName : '') + (d.bookingDate ? ' · 입고예약 ' + d.bookingDate : ''); };

  /* ================= 찾기 ================= */
  PW.member = function (id) { return PW.db.members.filter(function (m) { return m.id === id; })[0]; };
  PW.memberByBox = function (box) { var n = PW.norm(box); return n ? PW.db.members.filter(function (m) { return PW.norm(m.box) === n; })[0] : undefined; };
  PW.order = function (id) { return PW.db.orders.filter(function (o) { return o.id === id; })[0]; };
  PW.myOrders = function (memberId) { return PW.db.orders.filter(function (o) { return o.memberId === memberId; }).sort(function (a, b) { return b.created.localeCompare(a.created); }); };
  PW.center = function (id) { return PW.db.settings.centers.filter(function (c) { return c.id === id; })[0]; };
  PW.addon = function (code) { return PW.db.settings.addons.filter(function (a) { return a.code === code; })[0]; };
  PW.arrived = function (o) { return o.items.filter(function (i) { return i.state === 'ARRIVED'; }).length; };
  PW.openCharges = function (o) { return (o.charges || []).filter(function (c) { return c.state === 'WAIT'; }); };
  PW.due = function (o) { return PW.openCharges(o).reduce(function (s, c) { return s + c.amount; }, 0); };
  PW.findByTracking = function (trk) {
    var n = PW.norm(trk), hit = null;
    if (!n) return null;
    PW.db.orders.some(function (o) {
      return o.items.some(function (it, idx) { if (PW.norm(it.tracking) === n) { hit = { order: o, item: it, index: idx }; return true; } return false; });
    });
    return hit;
  };

  /* ================= 로그인(목업) ================= */
  PW.login = function (loginId) {
    var m = PW.db.members.filter(function (x) { return x.loginId === loginId || x.id === loginId; })[0];
    if (m) sessionStorage.setItem(SESSION, m.id);
    return m || null;
  };
  PW.logout = function () { sessionStorage.removeItem(SESSION); };
  PW.me = function () { var id = sessionStorage.getItem(SESSION); return id ? PW.member(id) || null : null; };
  PW.register = function (f) {
    var db = PW.db; db.seq.box += 1;
    var m = { id: uid('m'), loginId: f.loginId, box: 'PW' + db.seq.box, name: f.name, nameEn: f.nameEn || '', phone: f.phone || '', email: f.email || '',
      kind: f.kind || 'person', bizNo: f.bizNo || '', pccc: (f.pccc || '').toUpperCase(), zip: f.zip || '', addr: f.addr || '', grade: 1, balance: 0, point: 0, joined: PW.now(), addrBook: [], inquiries: [],
      manager: f.manager || '', shops: f.shops || [], smsOk: f.smsOk !== false };
    db.members.push(m); PW.save(); return m;
  };

  /* ================= 운임 ================= */
  PW.volWeight = function (b) { return ((+b.l || 0) * (+b.wd || 0) * (+b.h || 0)) / PW.VOL_DIVISOR; };
  PW.cbm = function (b) { return ((+b.l || 0) * (+b.wd || 0) * (+b.h || 0)) / 1000000; };
  PW.rate = function (centerId, methodId) {
    return PW.db.settings.rates.filter(function (r) { return r.centerId === centerId && r.methodId === methodId; })[0];
  };
  /* 입력 {centerId, methodId, boxes:[{w,l,wd,h}], addons:[{code,qty}], extras:[{name,amount}]}
     규칙: 해운 = 실무게 / 항공 = 실무게·부피무게 중 큰 쪽 / LCL = CBM. 단위(step)로 올림, 최소 무게(min) 적용. */
  PW.calcFee = function (q) {
    var r = PW.rate(q.centerId, q.methodId) || { base: 0, per: 0, min: 0.5, step: 0.5 };
    var boxes = q.boxes || [], realW = 0, volW = 0, cbm = 0;
    boxes.forEach(function (b) { realW += +b.w || 0; volW += PW.volWeight(b); cbm += PW.cbm(b); });
    var basis = q.methodId === 'LCL' ? cbm : q.methodId === 'AIR' ? Math.max(realW, volW) : realW;
    var applyW = basis > 0 ? Math.max(r.min, Math.ceil(basis / r.step - 1e-9) * r.step) : 0;
    applyW = Math.round(applyW * 100) / 100;
    var ship = applyW > 0 ? Math.round(r.base + r.per * applyW) : 0;
    var lines = [], addonSum = 0;
    (q.addons || []).forEach(function (a) {
      var m = PW.addon(a.code); if (!m || a.code === 'MULTIBOX') return; // 멀티박스는 박스 수로 자동
      var qty = m.perQty ? Math.max(1, +a.qty || 1) : 1, amt = m.price * qty;
      addonSum += amt; lines.push({ code: m.code, name: m.name, qty: qty, amount: amt });
    });
    if (boxes.length > 1) { var mb = PW.addon('MULTIBOX'); if (mb) { var x = mb.price * (boxes.length - 1); addonSum += x; lines.push({ code: 'MULTIBOX', name: mb.name, qty: boxes.length - 1, amount: x }); } }
    var extraSum = 0; (q.extras || []).forEach(function (e) { extraSum += +e.amount || 0; lines.push({ code: 'ETC', name: e.name, qty: 1, amount: +e.amount || 0 }); });
    return { realW: Math.round(realW * 100) / 100, volW: Math.round(volW * 100) / 100, cbm: Math.round(cbm * 1000) / 1000, applyW: applyW, unit: PW.METHODS[q.methodId] ? PW.METHODS[q.methodId].unit : 'kg',
      ship: ship, addonSum: addonSum, extraSum: extraSum, total: ship + addonSum + extraSum, lines: lines };
  };

  /* ================= 기록·알림 ================= */
  function log(o, actor, text) { o.log = o.log || []; o.log.push({ at: PW.now(), actor: actor || '시스템', text: text }); o.updated = PW.now(); }
  PW.log = function (orderId, actor, text) { var o = PW.order(orderId); if (o) { log(o, actor, text); PW.save(); } };
  // 알림톡 대신 장부에만 남김(목업). tpl 은 settings.notices 의 열쇠
  function notify(o, tpl, extra) {
    // 확장 파일(store.notify.js)이 알림을 맡으면 그쪽으로 넘김(true 를 돌려주면 여기서 끝)
    for (var i = 0; i < PW.hooks.notify.length; i++) { try { if (PW.hooks.notify[i](o, tpl, extra || {}) === true) return; } catch (e) { console.error(e); } }
    var t = PW.db.settings.notices[tpl]; if (!t || !t.on) return;
    var m = PW.member(o.memberId) || {};
    var text = t.text.replace(/#\{([^}]+)\}/g, function (_, k) {
      return ({ 이름: m.name, 주문번호: o.id, 사서함: m.box, 금액: PW.won(extra && extra.amount), 운송장: o.krTracking, 택배사: o.krCarrier })[k] || '';
    });
    PW.db.notices.push({ id: uid('n'), at: PW.now(), memberId: o.memberId, orderId: o.id, tpl: tpl, text: text, read: false });
  }

  /* ================= 주문 ================= */
  /* draft: {type, memberId, centerId, methodId, receiver, items[], addons[], centerMemo, autoPay, coupon} · submit=true 면 접수신청 */
  PW.createOrder = function (draft, submit) {
    var db = PW.db; db.seq.order += 1;
    var type = draft.type || 'delivery';
    var o = {
      id: 'PW' + String(new Date().getFullYear()).slice(2) + String(db.seq.order).padStart(5, '0'),
      type: type, memberId: draft.memberId, centerId: draft.centerId || db.settings.centers[0].id, methodId: draft.methodId || 'SEA',
      status: type === 'buy' ? 'BUY_QUOTE' : submit ? 'REQ' : 'TEMP',
      receiver: draft.receiver || {}, items: (draft.items || []).map(function (i) { var c = clone(i); c.state = c.state || 'WAIT'; return c; }),
      addons: draft.addons || [], centerMemo: draft.centerMemo || '', adminMemo: '', autoPay: !!draft.autoPay, coupon: draft.coupon || '', dest: draft.dest || null,
      boxes: [], charges: [], fees: { ship: 0, addon: 0, extra: 0, total: 0 }, rack: '', photos: [],
      krCarrier: '', krTracking: '', subTrackings: [], prevOrderIds: [], created: PW.now(), updated: PW.now(), shippedAt: '', log: []
    };
    log(o, draft.actor || '회원', '신청서 작성 (' + PW.STATUS(o.status) + ')');
    db.orders.push(o);
    // 이미 도착해 있던 노데이터과 송장이 같으면 연결
    o.items.forEach(function (it) {
      linkNodata(o, it);
    });
    PW.save(); return o.id;
  };
  /* 먼저 도착해 있던 노데이터과 송장이 같으면 연결. 다른 회원 사서함으로 들어온 화물이면 연결하지 않고 관리자 확인 대기(claim) */
  function linkNodata(o, it) {
    var linked = false; if (!it.tracking) return false;
    PW.db.nodata.forEach(function (n) {
      if (n.state !== 'OPEN' || PW.norm(n.tracking) !== PW.norm(it.tracking)) return;
      if (n.memberId && n.memberId !== o.memberId) { n.claim = { memberId: o.memberId, orderId: o.id, at: PW.now() }; return; }
      n.state = 'MATCHED'; n.orderId = o.id; n.memberId = o.memberId;
      PW.db.packages.forEach(function (p) { if (PW.norm(p.tracking) === PW.norm(n.tracking)) { p.orderId = o.id; p.memberId = o.memberId; } });
      receive(o, it, n, '시스템'); linked = true;
    });
    return linked;
  }
  /* 송장번호를 나중에 넣기(고객·관리자 공용). 다른 주문이 이미 쓰는 송장이면 거부, 먼저 와 있던 화물이 있으면 바로 입고 처리 */
  PW.setItemTracking = function (orderId, itemIndex, tracking, actor) {
    var o = PW.order(orderId), it = o && o.items[itemIndex], trk = String(tracking || '').trim();
    if (!it) return { ok: false, why: '상품 없음' };
    if (it.state === 'ARRIVED') return { ok: false, why: '이미 입고된 상품은 송장번호를 바꿀 수 없습니다' };
    if (trk) { var hit = PW.findByTracking(trk); if (hit && hit.item !== it) return { ok: false, why: '다른 주문(' + hit.order.id + ')에 이미 있는 송장번호입니다' }; }
    var before = it.tracking; it.tracking = trk;
    log(o, actor || '회원', '송장번호 ' + (before || '없음') + ' → ' + (trk || '없음') + ' (' + it.name + ')');
    var linked = linkNodata(o, it); PW.save();
    return { ok: true, linked: linked };
  };
  PW.updateOrder = function (id, patch, actor) {
    var o = PW.order(id); if (!o) return null;
    Object.keys(patch).forEach(function (k) { o[k] = patch[k]; });
    log(o, actor || '회원', '신청서 수정'); PW.save(); return o;
  };
  PW.canMove = function (o, to) { return (S[o.status].next || []).indexOf(to) >= 0; };
  /* 상태 바꾸기. force=true 는 관리자가 전이표 밖으로 옮길 때(기록에 남음) */
  PW.setStatus = function (id, to, actor, opt) {
    var o = PW.order(id); opt = opt || {};
    if (!o || !S[to]) return { ok: false, why: '주문 또는 상태 없음' };
    if (o.status === to) return { ok: true };
    if (!opt.force && !opt.system && !PW.canMove(o, to)) return { ok: false, why: PW.STATUS(o.status) + '에서 ' + PW.STATUS(to) + '(으)로 바로 넘길 수 없습니다' };
    var from = o.status; o.status = to;
    if (to === 'OUT_DONE') o.shippedAt = PW.now();
    if (from === 'OUT_DONE' && to === 'OUT_READY') o.shippedAt = '';
    if (to === 'HOLD') o.holdReason = opt.memo || '';
    if (to === 'CANCEL') o.cancelReason = opt.memo || '';
    log(o, actor, PW.STATUS(from) + ' → ' + PW.STATUS(to) + (opt.force ? ' (강제)' : '') + (opt.memo ? ' · ' + opt.memo : ''));
    PW.hooks.status.forEach(function (f) { try { f(o, from, to, opt, actor); } catch (e) { console.error(e); } });
    if (opt.notify !== false) notify(o, to, opt);
    if (!opt.noSave) PW.save();
    return { ok: true };
  };

  /* ================= 입고 ================= */
  function receive(o, it, src, actor) {
    it.state = 'ARRIVED'; it.arrivedAt = src.at || PW.now(); it.inWeight = +src.weight || 0; it.cod = +src.cod || 0; it.rack = src.rack || it.rack || '';
    if (src.rack && !o.rack) o.rack = src.rack;
    log(o, actor, '입고스캔 ' + it.tracking + (src.weight ? ' · ' + src.weight + 'kg' : '') + (src.cod ? ' · 착불 ¥' + src.cod : ''));
    if (['REQ', 'TEMP', 'IN_PROG', 'NOT_ARRIVED', 'BUY_DONE'].indexOf(o.status) >= 0) {
      var all = o.items.every(function (x) { return x.state === 'ARRIVED' || x.state === 'DISCARD'; });
      PW.setStatus(o.id, all ? 'IN_DONE' : 'IN_PROG', actor, { system: true, noSave: true, notify: all });
    }
  }
  /* 작업자 입고스캔. q: {tracking, centerId, carrier, weight, cod(착불 위안), rack, box(운송장에 적힌 사서함), memo, photos[], worker}
     결과 kind: 'order'(주문 연결) | 'dup'(이미 입고) | 'nodata'(주인 모름) */
  PW.scanInbound = function (q) {
    var db = PW.db, hit = PW.findByTracking(q.tracking), actor = q.worker || '작업자';
    var rec = { id: uid('k'), at: PW.now(), tracking: String(q.tracking).trim(), centerId: q.centerId || db.settings.centers[0].id, carrier: q.carrier || '',
      weight: +q.weight || 0, cod: +q.cod || 0, rack: q.rack || '', box: (q.box || '').toUpperCase(), memo: q.memo || '', photos: q.photos || [], worker: actor, orderId: null, memberId: null };
    var dupe = db.packages.filter(function (p) { return PW.norm(p.tracking) === PW.norm(q.tracking); })[0];
    if (dupe) return { kind: 'dup', package: dupe, order: dupe.orderId ? PW.order(dupe.orderId) : null };
    if (hit && hit.order.status !== 'CANCEL') {
      rec.orderId = hit.order.id; rec.memberId = hit.order.memberId; db.packages.push(rec);
      receive(hit.order, hit.item, rec, actor); PW.save();
      return { kind: 'order', order: hit.order, item: hit.item, done: hit.order.status === 'IN_DONE', arrived: PW.arrived(hit.order), total: hit.order.items.length };
    }
    var m = PW.memberByBox(q.box);
    rec.memberId = m ? m.id : null; db.packages.push(rec);
    var n = { id: uid('nd'), at: rec.at, tracking: rec.tracking, centerId: rec.centerId, carrier: rec.carrier, weight: rec.weight, cod: rec.cod, rack: rec.rack, box: rec.box,
      memberId: rec.memberId, memo: rec.memo, photos: rec.photos, worker: actor, state: 'OPEN', orderId: null };
    db.nodata.push(n); PW.save();
    return { kind: 'nodata', nodata: n, member: m || null };
  };
  /* 노데이터 처리: state OPEN 미매칭 → MATCHED 매칭완료 / DISCARD 폐기 */
  PW.matchNodata = function (nodataId, orderId, itemIndex, actor) {
    var n = PW.db.nodata.filter(function (x) { return x.id === nodataId; })[0], o = PW.order(orderId);
    if (!n || !o) return false;
    var it = o.items[itemIndex];
    if (!it) { it = { name: '(노데이터 연결 화물)', nameEn: '', qty: 1, price: 0, tracking: n.tracking, state: 'WAIT' }; o.items.push(it); }
    else if (!it.tracking) it.tracking = n.tracking;
    n.state = 'MATCHED'; n.orderId = o.id; n.memberId = o.memberId;
    PW.db.packages.forEach(function (p) { if (PW.norm(p.tracking) === PW.norm(n.tracking)) { p.orderId = o.id; p.memberId = o.memberId; } });
    receive(o, it, n, actor || '관리자'); PW.save(); return true;
  };
  PW.assignNodata = function (nodataId, memberId) { var n = PW.db.nodata.filter(function (x) { return x.id === nodataId; })[0]; if (n) { n.memberId = memberId; n.box = (PW.member(memberId) || {}).box || n.box; PW.save(); } };
  PW.discardNodata = function (nodataId) { var n = PW.db.nodata.filter(function (x) { return x.id === nodataId; })[0]; if (n) { n.state = 'DISCARD'; PW.save(); } };

  /* ================= 비용·결제 ================= */
  /* 비용 건 만들기. c: {type, boxes, addons, extras, amount(직접 금액), memo, actor}
     SHIP 은 무게로 계산해 결제대기로, EXTRA·CUSTOMS 는 추가비용 결제대기로, BUY·RETURN 은 각 결제대기로 넘김.
     회원이 자동결제이고 예치금이 넉넉하면 바로 차감한다. */
  PW.addCharge = function (orderId, c) {
    var o = PW.order(orderId); if (!o) return null;
    var actor = c.actor || '관리자', calc = null, amount = +c.amount || 0;
    if (c.type === 'SHIP') {
      calc = PW.calcFee({ centerId: o.centerId, methodId: o.methodId, boxes: c.boxes, addons: c.addons || o.addons, extras: (c.extras || []).concat(PW.codExtras(o)) });
      amount = calc.total; o.boxes = clone(c.boxes);
      o.charges = o.charges.filter(function (x) { return !(x.type === 'SHIP' && x.state === 'WAIT'); }); // 다시 재면 앞 청구를 바꿈
    }
    var ch = { id: uid('c'), type: c.type, amount: Math.round(amount), state: 'WAIT', method: '', paidAt: '', created: PW.now(), memo: c.memo || '', calc: calc, lines: calc ? calc.lines : (c.lines || []) };
    o.charges.push(ch); refreshFees(o);
    log(o, actor, PW.CHARGE_TYPE[c.type] + ' ' + PW.won(ch.amount) + ' 청구' + (calc ? ' (적용 ' + calc.applyW + calc.unit + ')' : ''));
    var m = PW.member(o.memberId), auto = !!(o.autoPay && m && m.balance >= ch.amount);
    ch.fx = PW.db.settings.fx.CNY;
    var to = { SHIP: 'PAY_WAIT', BUY: 'BUY_PAY_WAIT', RETURN: 'RET_PAY_WAIT' }[c.type];
    // 추가·통관 비용: 출고 뒤면 추가비용 결제대기, 결제완료·출고대기면 결제대기로 되돌림(미결제가 남으면 출고를 막음), 그 전이면 상태 그대로
    if (c.type === 'EXTRA' || c.type === 'CUSTOMS') to = ['OUT_DONE', 'EXTRA_PAID', 'EXTRA_WAIT'].indexOf(o.status) >= 0 ? 'EXTRA_WAIT' : ['PAID', 'OUT_READY'].indexOf(o.status) >= 0 ? 'PAY_WAIT' : null;
    if (to) PW.setStatus(o.id, to, actor, { system: true, noSave: true, amount: ch.amount, notify: !auto });
    if (auto) { PW.save(); PW.pay(o.id, { method: 'deposit', actor: '자동결제', chargeId: ch.id }); return ch; }
    PW.save(); return ch;
  };
  function refreshFees(o) {
    var f = { ship: 0, addon: 0, extra: 0, total: 0 };
    o.charges.forEach(function (c) {
      if (c.type === 'SHIP' && c.calc) { f.ship += c.calc.ship; f.addon += c.calc.addonSum + c.calc.extraSum; } else f.extra += c.amount;
      f.total += c.amount;
    });
    o.fees = f;
  }
  /* 입고 때 받은 착불비(위안)를 원으로 바꾼 줄 — 운임 청구에 자동으로 붙음 */
  PW.codExtras = function (o) {
    var cod = o.items.reduce(function (s, i) { return s + (+i.cod || 0); }, 0);
    return cod > 0 ? [{ name: '현지 착불비 ¥' + cod, amount: Math.round(cod * PW.db.settings.fx.CNY) }] : [];
  };
  /* 청구 취소: 아직 결제 안 된 비용 건을 지우고 상태를 앞으로 */
  PW.cancelCharge = function (orderId, chargeId, actor, memo) {
    var o = PW.order(orderId), ch = o && o.charges.filter(function (c) { return c.id === chargeId; })[0];
    if (!ch || ch.state !== 'WAIT') return { ok: false, why: '결제 전인 비용만 취소할 수 있습니다' };
    o.charges = o.charges.filter(function (c) { return c !== ch; }); refreshFees(o);
    log(o, actor || '관리자', PW.CHARGE_TYPE[ch.type] + ' ' + PW.won(ch.amount) + ' 청구 취소' + (memo ? ' · ' + memo : ''));
    if (!PW.openCharges(o).length) {
      var paidShip = o.charges.some(function (c) { return c.type === 'SHIP' && c.state === 'PAID'; });
      var back = { PAY_WAIT: paidShip ? 'PAID' : 'PACK', EXTRA_WAIT: 'OUT_DONE', BUY_PAY_WAIT: 'BUY_QUOTE', RET_PAY_WAIT: 'RET_REQ' }[o.status];
      if (back) PW.setStatus(o.id, back, actor || '관리자', { system: true, noSave: true, notify: false });
    }
    PW.save(); return { ok: true };
  };
  /* 결제 취소: 받은 돈을 예치금으로 돌려주고 비용 건을 다시 결제 전으로 */
  PW.cancelPay = function (orderId, chargeId, actor, memo) {
    var o = PW.order(orderId), ch = o && o.charges.filter(function (c) { return c.id === chargeId; })[0], m = o && PW.member(o.memberId);
    if (!ch || ch.state !== 'PAID') return { ok: false, why: '결제된 비용만 취소할 수 있습니다' };
    if (ch.type === 'SHIP' && ['OUT_READY', 'OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID'].indexOf(o.status) >= 0) return { ok: false, why: '출고대기 뒤에는 배송비 결제를 취소할 수 없습니다' };
    ledger(m, 'REFUND', ch.amount, o.id, '결제 취소 · ' + PW.CHARGE_TYPE[ch.type]);
    PW.db.payments = PW.db.payments.filter(function (p) { return p.chargeId !== ch.id; });
    ch.state = 'WAIT'; ch.method = ''; ch.paidAt = '';
    log(o, actor || '관리자', PW.CHARGE_TYPE[ch.type] + ' ' + PW.won(ch.amount) + ' 결제 취소 → 예치금으로 돌려줌' + (memo ? ' · ' + memo : ''));
    var back = { PAID: 'PAY_WAIT', EXTRA_PAID: 'EXTRA_WAIT', BUY_PAID: 'BUY_PAY_WAIT', RET_PAID: 'RET_PAY_WAIT' }[o.status];
    if (back) PW.setStatus(o.id, back, actor || '관리자', { system: true, noSave: true, notify: false });
    PW.save(); return { ok: true };
  };
  /* 오류 입고: 상품 줄을 오류로 표시하고 주문을 오류입고로. q: {reason, memo, photos, worker} */
  PW.markError = function (orderId, itemIdx, q) {
    var o = PW.order(orderId), it = o && o.items[itemIdx]; q = q || {};
    if (!it) return { ok: false, why: '상품 없음' };
    it.state = 'ERR'; it.errReason = q.reason || ''; it.errMemo = q.memo || ''; if (q.photos && q.photos.length) it.errPhotos = q.photos;
    log(o, q.worker || '관리자', '오류 표시: ' + it.name + ' — ' + (q.reason || '') + (q.memo ? ' · ' + q.memo : ''));
    if (o.status !== 'ERR_IN') PW.setStatus(o.id, 'ERR_IN', q.worker || '관리자', { system: true, noSave: true, memo: q.reason });
    PW.save(); return { ok: true };
  };
  /* 오류 풀기: ignore=true 면 회원 뜻대로 그대로 진행(오류무시), 아니면 해결됨 */
  PW.resolveError = function (orderId, actor, memo, ignore) {
    var o = PW.order(orderId); if (!o) return { ok: false, why: '주문 없음' };
    o.items.forEach(function (i) { if (i.state === 'ERR') { i.state = 'ARRIVED'; i.arrivedAt = i.arrivedAt || PW.now(); i.errResolved = ignore ? '그대로 진행' : '해결'; } });
    var all = o.items.every(function (x) { return x.state === 'ARRIVED' || x.state === 'DISCARD'; });
    return PW.setStatus(o.id, all ? 'IN_DONE' : 'IN_PROG', actor || '관리자', { system: true, notify: false, memo: (ignore ? '오류 무시하고 진행' : '오류 해결') + (memo ? ' · ' + memo : '') });
  };
  /* 끝난 지 HIDE_DAYS 일 넘은 주문은 기본 목록에서 뺌(자료는 그대로) */
  PW.HIDE_DAYS = 5;
  PW.isOld = function (o) {
    if (['OUT_DONE', 'EXTRA_PAID', 'CANCEL', 'RET_DONE', 'REFUND_DONE'].indexOf(o.status) < 0) return false;
    var at = o.shippedAt || o.updated || o.created;
    return (Date.now() - new Date(at.replace(' ', 'T')).getTime()) / 864e5 > PW.HIDE_DAYS;
  };
  PW.activeOrders = function () { return PW.db.orders.filter(function (o) { return !PW.isOld(o); }); };

  /* 결제. p: {method:'deposit'|'bank'|'card', actor, chargeId(없으면 미결제 전부), depositor} */
  PW.pay = function (orderId, p) {
    var o = PW.order(orderId), m = o && PW.member(o.memberId); p = p || {};
    if (!o) return { ok: false, why: '주문 없음' };
    var list = PW.openCharges(o).filter(function (c) { return !p.chargeId || c.id === p.chargeId; });
    var sum = list.reduce(function (s, c) { return s + c.amount; }, 0);
    if (!list.length) return { ok: false, why: '결제할 비용이 없습니다' };
    var method = p.method || 'deposit';
    var what = list.map(function (c) { return PW.CHARGE_TYPE[c.type]; }).join('·');
    if (method === 'deposit') { if (m.balance < sum) return { ok: false, why: '예치금이 ' + PW.won(sum - m.balance) + ' 모자랍니다' }; ledger(m, 'USE', -sum, o.id, what); }
    else if (method === 'bank') { ledger(m, 'CHARGE', sum, o.id, '무통장 받음 처리' + (p.depositor ? ' (' + p.depositor + ')' : '')); ledger(m, 'USE', -sum, o.id, what); }
    list.forEach(function (c) { c.state = 'PAID'; c.method = method; c.paidAt = PW.now(); PW.db.payments.push({ id: uid('p'), at: PW.now(), memberId: m.id, orderId: o.id, chargeId: c.id, type: c.type, method: method, amount: c.amount }); });
    log(o, p.actor || '회원', '결제 ' + PW.won(sum) + ' (' + ({ deposit: '예치금', bank: '무통장', card: '카드' })[method] + ')');
    var to = { PAY_WAIT: 'PAID', EXTRA_WAIT: 'EXTRA_PAID', BUY_PAY_WAIT: 'BUY_PAID', RET_PAY_WAIT: 'RET_PAID' }[o.status];
    if (to && !PW.openCharges(o).length) PW.setStatus(o.id, to, p.actor || '회원', { system: true, noSave: true, amount: sum });
    PW.save(); return { ok: true, amount: sum };
  };
  /* 예치금 장부: kind CHARGE 충전 / USE 사용 / REFUND 환불 / ADJ 관리자 조정 */
  function ledger(m, kind, amount, orderId, memo) {
    m.balance += amount;
    PW.db.ledger.push({ id: uid('l'), at: PW.now(), memberId: m.id, kind: kind, amount: amount, balance: m.balance, orderId: orderId || null, memo: memo || '' });
  }
  PW.adjustDeposit = function (memberId, amount, memo, kind) { var m = PW.member(memberId); if (!m) return; ledger(m, kind || 'ADJ', amount, null, memo); PW.save(); };
  /* 무통장 충전 신청 → 관리자가 입금 확인 */
  PW.requestDeposit = function (memberId, amount, depositor, orderIds) {
    var r = { id: uid('d'), at: PW.now(), memberId: memberId, amount: Math.round(+amount || 0), depositor: depositor || (PW.member(memberId) || {}).name, state: 'WAIT', doneAt: '', orderIds: orderIds || [] };
    PW.db.depositReqs.push(r); PW.save(); return r;
  };
  PW.cancelDeposit = function (reqId) { var r = PW.db.depositReqs.filter(function (x) { return x.id === reqId; })[0]; if (!r || r.state !== 'WAIT') return false; r.state = 'CANCEL'; r.doneAt = PW.now(); PW.save(); return true; };
  /* 1:1 문의 답변 (회원 inquiries[{id,at,cat,title,text,answer,answeredAt}]) */
  PW.answerInquiry = function (memberId, inqId, text) { var m = PW.member(memberId), q = m && (m.inquiries || []).filter(function (x) { return x.id === inqId; })[0]; if (!q) return false; q.answer = text; q.answeredAt = PW.now(); PW.save(); return true; };
  PW.openInquiries = function () { var out = []; PW.db.members.forEach(function (m) { (m.inquiries || []).forEach(function (q) { if (!q.answer) out.push({ member: m, q: q }); }); }); return out; };
  PW.confirmDeposit = function (reqId, actor) {
    var r = PW.db.depositReqs.filter(function (x) { return x.id === reqId; })[0]; if (!r || r.state !== 'WAIT') return false;
    r.state = 'DONE'; r.doneAt = PW.now(); ledger(PW.member(r.memberId), 'CHARGE', r.amount, null, '무통장 입금 확인 (' + (actor || '관리자') + ')');
    // 예치금이 들어오면 자동결제 주문을 오래된 것부터 결제
    PW.save();
    (r.orderIds || []).forEach(function (id) { var o = PW.order(id); if (o && PW.due(o) > 0) PW.pay(id, { method: 'deposit', actor: '입금 확인' }); }); // 이 입금으로 결제하겠다고 건 주문부터
    PW.myOrders(r.memberId).reverse().forEach(function (o) { if (o.autoPay && PW.due(o) > 0) PW.pay(o.id, { method: 'deposit', actor: '자동결제' }); });
    return true;
  };

  /* ================= 포장·출고 ================= */
  PW.startPack = function (orderId, actor) { return PW.setStatus(orderId, 'PACK', actor || '작업자'); };
  /* 출고스캔: 결제완료 주문을 출고대기로. krTracking 을 함께 주면 운송장도 붙임 */
  PW.scanOut = function (orderId, q) {
    var o = PW.order(orderId); q = q || {};
    if (!o) return { ok: false, why: '주문 없음' };
    if (o.status !== 'PAID' && o.status !== 'OUT_READY') return { ok: false, why: PW.STATUS(o.status) + ' 주문은 출고할 수 없습니다' };
    if (PW.due(o) > 0) return { ok: false, why: '결제 안 된 비용 ' + PW.won(PW.due(o)) + ' 이 있습니다' };
    if (q.krTracking) { o.krTracking = String(q.krTracking).trim(); o.krCarrier = q.krCarrier || o.krCarrier || PW.KR_CARRIERS[0]; }
    var r = o.status === 'PAID' ? PW.setStatus(o.id, 'OUT_READY', q.worker || '작업자', { noSave: true, notify: false }) : { ok: true };
    PW.save(); return r;
  };
  PW.setKrTracking = function (orderId, carrier, no, actor) {
    var o = PW.order(orderId); if (!o) return false;
    o.krCarrier = carrier; o.krTracking = String(no).trim(); log(o, actor || '관리자', '국내 운송장 ' + carrier + ' ' + o.krTracking); PW.save(); return true;
  };
  PW.shipOut = function (orderId, actor) {
    var o = PW.order(orderId);
    if (!o) return { ok: false, why: '주문 없음' };
    if (!o.krTracking) return { ok: false, why: '국내 운송장 번호가 없습니다' };
    if (PW.due(o) > 0) return { ok: false, why: '결제 안 된 비용 ' + PW.won(PW.due(o)) + ' 이 있습니다' };
    if (o.status === 'PAID') PW.setStatus(o.id, 'OUT_READY', actor, { noSave: true, notify: false });
    return PW.setStatus(o.id, 'OUT_DONE', actor || '관리자');
  };

  /* ================= 합배송·분할 ================= */
  var MERGEABLE = ['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'NOT_ARRIVED', 'ERR_IN'];
  /* 묶음: 같은 회원·같은 센터·같은 운송방식 주문 여러 개 → 새 주문 1개 */
  PW.mergeOrders = function (ids, actor) {
    var list = ids.map(PW.order).filter(Boolean);
    if (list.length < 2) return { ok: false, why: '두 건 이상 골라 주십시오' };
    var a = list[0];
    if (list.some(function (o) { return o.memberId !== a.memberId || o.centerId !== a.centerId || o.methodId !== a.methodId; })) return { ok: false, why: '같은 회원·센터·운송방식만 묶을 수 있습니다' };
    if (list.some(function (o) { return MERGEABLE.indexOf(o.status) < 0 || o.charges.length; })) return { ok: false, why: '입고완료까지의 주문(비용 청구 전)만 묶을 수 있습니다' };
    var items = []; list.forEach(function (o) { items = items.concat(clone(o.items)); });
    var id = PW.createOrder({ type: a.type, memberId: a.memberId, centerId: a.centerId, methodId: a.methodId, receiver: clone(a.receiver), items: items,
      addons: clone(a.addons), centerMemo: list.map(function (o) { return o.centerMemo; }).filter(Boolean).join(' / '), autoPay: a.autoPay, actor: actor || '관리자' }, true);
    var n = PW.order(id); n.prevOrderIds = ids.slice(); n.rack = a.rack;
    var all = n.items.every(function (x) { return x.state === 'ARRIVED'; }), some = n.items.some(function (x) { return x.state === 'ARRIVED'; });
    n.status = all ? 'IN_DONE' : some ? 'IN_PROG' : 'REQ';
    log(n, actor || '관리자', '묶음: ' + ids.join(', ') + ' → ' + id);
    PW.db.packages.forEach(function (p) { if (ids.indexOf(p.orderId) >= 0) p.orderId = id; });
    PW.db.orders = PW.db.orders.filter(function (o) { return ids.indexOf(o.id) < 0; });
    PW.db.merged = (PW.db.merged || []).concat(list.map(function (o) { o.mergedInto = id; return o; }));
    PW.save(); return { ok: true, id: id };
  };
  /* 나눔: 한 주문의 일부 상품을 새 주문으로 */
  PW.splitOrder = function (orderId, itemIdxs, actor) {
    var o = PW.order(orderId);
    if (!o || MERGEABLE.indexOf(o.status) < 0 || o.charges.length) return { ok: false, why: '입고완료까지의 주문(비용 청구 전)만 나눌 수 있습니다' };
    if (!itemIdxs.length || itemIdxs.length >= o.items.length) return { ok: false, why: '일부 상품만 골라 주십시오' };
    var moved = o.items.filter(function (_, i) { return itemIdxs.indexOf(i) >= 0; });
    o.items = o.items.filter(function (_, i) { return itemIdxs.indexOf(i) < 0; });
    var id = PW.createOrder({ type: o.type, memberId: o.memberId, centerId: o.centerId, methodId: o.methodId, receiver: clone(o.receiver), items: moved, addons: clone(o.addons), autoPay: o.autoPay, actor: actor || '관리자' }, true);
    var n = PW.order(id); n.prevOrderIds = [o.id];
    [o, n].forEach(function (x) {
      var all = x.items.every(function (i) { return i.state === 'ARRIVED'; }), some = x.items.some(function (i) { return i.state === 'ARRIVED'; });
      x.status = all ? 'IN_DONE' : some ? 'IN_PROG' : 'REQ';
    });
    moved.forEach(function (it) { PW.db.packages.forEach(function (p) { if (PW.norm(p.tracking) === PW.norm(it.tracking)) p.orderId = id; }); });
    log(o, actor || '관리자', '나눔: 상품 ' + moved.length + '줄 → ' + id); log(n, actor || '관리자', '나눔: ' + o.id + ' 에서 분리');
    PW.save(); return { ok: true, id: id };
  };

  /* ================= 주문 문의 ================= */
  PW.addChat = function (orderId, from, text) {
    var o = PW.order(orderId); if (!o || !text) return;
    PW.db.chats.push({ id: uid('q'), at: PW.now(), orderId: orderId, memberId: o.memberId, from: from, text: text, read: false }); PW.save();
  };
  PW.chats = function (orderId) { return PW.db.chats.filter(function (c) { return c.orderId === orderId; }); };

  /* ================= 처음 자료(가짜) ================= */
  function seed() {
    var settings = {
      company: { name: '주식회사 포스트윙', bank: '기업은행 000-000000-00-000 (주)포스트윙' },
      centers: [
        { id: 'WH', name: '위해 센터', country: 'CN', addr: '山东省威海市 ○○区 ○○路 00号 POSTWING仓库', tel: '000-0000-0000', zip: '264200', methods: ['SEA', 'AIR', 'LCL'] }
      ],
      arrive: { id: 'ICN', name: '인천 센터' },
      // 운임 = base + per × 적용무게. min 최소 청구, step 올림 단위. (숫자는 임시 — 요금 확정 뒤 설정 화면에서 바꿈)
      rates: [
        { centerId: 'WH', methodId: 'SEA', base: 5000, per: 1500, min: 1, step: 0.5 },
        { centerId: 'WH', methodId: 'AIR', base: 5500, per: 2000, min: 0.5, step: 0.5 },
        { centerId: 'WH', methodId: 'LCL', base: 22000, per: 33000, min: 0.1, step: 0.1 }
      ],
      addons: [
        { code: 'INSPECT', name: '일반검수', price: 1000, perQty: true, pick: true },
        { code: 'INSPECT_PRO', name: '정밀검수', price: 3000, perQty: true, pick: true },
        { code: 'PHOTO', name: '실사 촬영', price: 1000, perQty: true, pick: true },
        { code: 'REPACK', name: '포장 보완(에어캡)', price: 2000, perQty: false, pick: true },
        { code: 'UNBOX', name: '신발·의류 박스 제거', price: 1000, perQty: true, pick: true },
        { code: 'LABEL_OFF', name: '영수증·라벨 제거', price: 500, perQty: true, pick: true },
        { code: 'MULTIBOX', name: '멀티박스(박스 추가)', price: 3000, perQty: true, pick: false },
        { code: 'ISLAND', name: '도서산간', price: 3000, perQty: false, pick: false },
        { code: 'BIZ_CUSTOMS', name: '사업자 통관', price: 5000, perQty: false, pick: false }
      ],
      grades: [{ no: 1, name: '일반', from: 0, to: 9, buyFee: 8 }, { no: 2, name: '우수', from: 10, to: 49, buyFee: 6 }, { no: 3, name: 'VIP', from: 50, to: 999999, buyFee: 5 }],
      fx: { CNY: 195 },
      categories: ['의류', '신발', '가방·잡화', '생활용품', '주방용품', '가구·인테리어', '전자기기', '완구·취미', '문구', '기타'],
      notices: {
        IN_DONE:   { on: true, text: '[포스트윙] #{이름}님, 주문 #{주문번호} 상품이 모두 센터에 도착했습니다.' },
        PAY_WAIT:  { on: true, text: '[포스트윙] 주문 #{주문번호} 배송비 #{금액} 결제를 기다립니다.' },
        PAID:      { on: true, text: '[포스트윙] 주문 #{주문번호} 결제 #{금액} 확인했습니다.' },
        OUT_DONE:  { on: true, text: '[포스트윙] 주문 #{주문번호} 출고했습니다. #{택배사} #{운송장}' },
        EXTRA_WAIT:{ on: true, text: '[포스트윙] 주문 #{주문번호} 추가비용 #{금액} 결제를 기다립니다.' },
        ERR_IN:    { on: true, text: '[포스트윙] 주문 #{주문번호} 입고 상품에 확인할 점이 있습니다. 주문 문의를 봐 주십시오.' },
        BUY_PAY_WAIT: { on: true, text: '[포스트윙] 구매대행 #{주문번호} 견적 #{금액} 결제를 기다립니다.' }
      },
      workers: ['관리자', '王芳', '李强'],
      schedule: defaultSchedule()
    };
    var members = [
      mem('m1', 'test1', 1001, '김민지', 'KIM MINJI', '010-2381-4402', 'P230011223344', '04001', '서울 마포구 월드컵북로 12, 302호', 1, 50000),
      mem('m2', 'test2', 1002, '이준호', 'LEE JUNHO', '010-7720-1935', 'P190055667788', '13561', '경기 성남시 분당구 정자일로 95, 1104동 801호', 1, 0),
      mem('m3', 'mono', 1003, '(주)모노리빙', 'MONO LIVING', '02-6203-1188', '', '22800', '인천 서구 가좌로 84, 3층', 3, 320000, 'biz', '123-45-67890'),
      mem('m4', 'test4', 1004, '박서연', 'PARK SEOYEON', '010-5512-0873', 'P220033445566', '48058', '부산 해운대구 센텀중앙로 55, 1702호', 2, 12000),
      mem('m5', 'test5', 1005, '최도윤', 'CHOI DOYUN', '010-4410-6627', 'P240077889900', '34134', '대전 유성구 대학로 99, 204호', 1, 0)
    ];
    function mem(id, loginId, box, name, nameEn, phone, pccc, zip, addr, grade, balance, kind, bizNo) {
      return { id: id, loginId: loginId, box: 'PW' + box, name: name, nameEn: nameEn, phone: phone, email: '', kind: kind || 'person', bizNo: bizNo || '', pccc: pccc, zip: zip, addr: addr,
        grade: grade, balance: balance, point: 0, joined: ago(20 + box % 30), addrBook: [], inquiries: [] };
    }
    var db = { v: 2, rev: 0, settings: settings, members: members, orders: [], packages: [], nodata: [], payments: [], ledger: [], depositReqs: [], chats: [], notices: [], racks: [], merged: [], seq: { order: 0, box: 1005 } };
    ['A', 'B', 'C'].forEach(function (z) { for (var i = 1; i <= 8; i++) db.racks.push({ code: z + '-' + String(i).padStart(3, '0'), centerId: 'WH', kind: z === 'C' ? '노데이터' : '일반', size: i <= 4 ? '소' : i <= 6 ? '중' : '대' }); });
    members.forEach(function (m) { if (m.balance) db.ledger.push({ id: uid('l'), at: m.joined, memberId: m.id, kind: 'CHARGE', amount: m.balance, balance: m.balance, orderId: null, memo: '무통장 입금 확인' }); });

    PW.db = db; // 아래부터는 실제 함수로 흐름을 밟아 자료를 만든다(저장은 마지막에 한 번)
    var realSave = PW.save, realNow = PW.now, clock = null; PW.save = function () {}; PW.now = function () { return clock || realNow(); };
    // 확장 파일이 쓰는 칸(알림 문구·요율·랙 등)을 먼저 채워야 아래 흐름에서 확장 함수가 멈추지 않는다(되돌리기 때)
    db.seedOrder2 = true; // 주문 확장의 시험 주문은 기본 주문을 다 만든 뒤(load 의 ensure 차례)에 넣게 잠깐 막아 둠
    ensures.forEach(function (f) { try { f(db); } catch (e) { console.error(e); } });
    delete db.seedOrder2;
    function mk(memberId, days, method, items, addons, opt) {
      opt = opt || {}; clock = ago(days, 9, 30);
      var m = PW.member(memberId);
      return PW.createOrder({ type: opt.type || 'delivery', memberId: memberId, centerId: 'WH', methodId: method, autoPay: !!opt.autoPay, centerMemo: opt.memo || '',
        receiver: { kind: m.kind, nameKo: m.name, nameEn: m.nameEn, phone: m.phone, pccc: m.pccc, bizNo: m.bizNo, zip: m.zip, addr: m.addr, memo: '부재 시 문 앞' },
        items: items.map(function (a) { return { shop: a[5] || 'Taobao', shopOrderNo: '', tracking: a[0], carrier: a[6] || '中通(ZTO)', name: a[1], nameEn: a[2], category: a[7] || '기타', hs: '', qty: a[3], price: a[4], color: '', size: '', url: '', img: '' }; }),
        addons: addons || [] }, !opt.temp);
    }
    function scan(days, trk, w, rack, extra) { clock = ago(days, 14, 20); var q = { tracking: trk, weight: w, rack: rack, worker: '王芳', carrier: '中通(ZTO)' }; if (extra) Object.keys(extra).forEach(function (k) { q[k] = extra[k]; }); return PW.scanInbound(q); }

    // 1) 출고완료
    var a = mk('m1', 14, 'SEA', [['SF1402938471', '니트 가디건', 'Knit cardigan', 2, 89, 'Taobao', '顺丰(SF)', '의류'], ['SF1402938472', '머리띠 세트', 'Hair band set', 1, 25, 'Taobao', '顺丰(SF)', '가방·잡화']], [{ code: 'INSPECT', qty: 2 }], { autoPay: true });
    scan(12, 'SF1402938471', 0.9, 'A-001'); scan(12, 'SF1402938472', 0.2, 'A-001');
    clock = ago(11, 11); PW.startPack(a, '王芳'); PW.addCharge(a, { type: 'SHIP', boxes: [{ w: 1.3, l: 35, wd: 25, h: 12 }], actor: '王芳' });
    clock = ago(9, 16); PW.scanOut(a, { krTracking: '684021937710', krCarrier: 'CJ대한통운', worker: '李强' }); PW.shipOut(a, '관리자');
    // 2) 결제완료 → 출고 기다림 (사업자, 박스 2개)
    var b = mk('m3', 6, 'SEA', [['ZT7738291044', '수납 바구니 (대)', 'Storage basket L', 12, 32, '1688', '中通(ZTO)', '생활용품'], ['ZT7738291052', '원목 트레이', 'Wood tray', 6, 45, '1688', '中通(ZTO)', '주방용품']], [{ code: 'REPACK' }], { autoPay: true });
    scan(4, 'ZT7738291044', 4.1, 'B-005'); scan(4, 'ZT7738291052', 4.0, 'B-005');
    PW.order(b).dest = { type: 'ROCKET', centerName: '인천26센터', bookingDate: realNow().slice(0, 10), barcodeFile: '', memo: '쿠팡 바코드 부착' };
    clock = ago(2, 10); PW.startPack(b, '王芳'); PW.addCharge(b, { type: 'SHIP', boxes: [{ w: 4.4, l: 60, wd: 45, h: 40 }, { w: 4.0, l: 50, wd: 40, h: 30 }], actor: '王芳' });
    // 3) 결제대기 (수동결제, 예치금 없음)
    var c = mk('m2', 5, 'AIR', [['YT5520391877', '블루투스 키보드', 'Bluetooth keyboard', 1, 159, 'JD', '圆通(YTO)', '전자기기']], []);
    scan(3, 'YT5520391877', 0.8, 'A-003'); clock = ago(1, 15); PW.startPack(c, '李强'); PW.addCharge(c, { type: 'SHIP', boxes: [{ w: 0.9, l: 40, wd: 18, h: 6 }], actor: '李强' });
    // 4) 입고완료 → 포장·무게 기다림
    mk('m4', 4, 'SEA', [['JT0081127734', '여름 원피스', 'Summer dress', 3, 79, 'Taobao', '极兔(J&T)', '의류'], ['JT0081127759', '샌들', 'Sandals', 1, 99, 'Taobao', '极兔(J&T)', '신발']], [{ code: 'INSPECT', qty: 4 }, { code: 'UNBOX', qty: 1 }]);
    scan(1, 'JT0081127734', 0.9, 'A-004', { cod: 12 }); scan(1, 'JT0081127759', 0.6, 'A-004');
    // 5) 입고처리중 (3개 중 1개 도착)
    mk('m3', 2, 'SEA', [['YD4310992281', '도자기 머그', 'Ceramic mug', 24, 18, '1688', '韵达(Yunda)', '주방용품'], ['YD4310992299', '도자기 접시', 'Ceramic plate', 24, 22, '1688', '韵达(Yunda)', '주방용품'], ['YD4310992307', '포장 완충재', 'Packing foam', 1, 0, '1688', '韵达(Yunda)', '기타']], [{ code: 'INSPECT_PRO', qty: 2 }], { autoPay: true, memo: '도자기라 완충 꼼꼼히' });
    scan(0, 'YD4310992281', 3.2, 'B-006');
    // 6) 접수신청 2건, 임시저장 1건
    mk('m1', 1, 'SEA', [['SF1402955190', '캠핑 의자', 'Camping chair', 2, 128, 'Taobao', '顺丰(SF)', '완구·취미']], []);
    mk('m5', 0, 'AIR', [['ST7790034412', '휴대폰 케이스', 'Phone case', 5, 15, 'Pinduoduo', '申通(STO)', '전자기기']], [{ code: 'PHOTO', qty: 1 }]);
    mk('m4', 0, 'SEA', [['', '러그 (트래킹 아직 없음)', 'Rug', 1, 210, 'Taobao', '', '가구·인테리어']], [], { temp: true });
    // 7) 구매대행 견적요청
    mk('m2', 0, 'SEA', [['', '스탠드 조명', 'Floor lamp', 1, 268, 'Taobao', '', '가구·인테리어']], [], { type: 'buy' });
    // 8) 노데이터 2건, 무통장 충전 신청 1건, 주문 문의 1건
    scan(1, 'ZT9011847720', 2.3, 'C-001', { memo: '운송장에 사서함 번호 없음, 수취인 "金"' });
    scan(0, 'YT8802201193', 0.5, 'C-002', { box: 'PW1O08', memo: '사서함 번호 오기 추정' });
    clock = ago(0, 0, 40); PW.requestDeposit('m2', PW.due(PW.order(c)), '이준호', [c]);
    PW.addChat(c, 'member', '무통장으로 입금하려고 합니다. 오늘 출고 가능한가요?');
    clock = null; PW.save = realSave; PW.now = realNow;
    return db;
  }

  PW.load();
  /* 확장 파일이 쓰는 안쪽 함수 */
  PW._ = { uid: uid, log: log, ledger: ledger, receive: receive, refreshFees: refreshFees, notify: notify, ago: ago, clone: clone, linkNodata: linkNodata };
  /* 확장 파일: 브라우저에서는 store.js 한 줄만 넣으면 아래 파일들이 차례로 따라 불린다(같은 폴더). node 에서는 따로 require */
  PW.EXT = ['order', 'member', 'notify', 'setup', 'site'];
  if (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) {
    var base = document.currentScript.src.replace(/[^\/]*$/, '');
    PW.EXT.forEach(function (n) { document.write('<script src="' + base + 'store.' + n + '.js?v=11300848"><\/script>'); });
  }
})(typeof window !== 'undefined' ? window : globalThis);
