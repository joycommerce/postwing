/* 포스트윙 공용 자료 저장소 (목업 단계)
   고객 사이트(web/)와 관리자·작업자 모바일(admin/)이 같은 자료를 본다.
   지금은 브라우저 localStorage('pw_v2'). 서버를 붙일 때는 이 파일의 함수 이름을 그대로 두고 속만 API 호출로 바꾼다.
   고치는 곳은 관리자 세션 한 곳뿐 — 필요한 칸·함수는 관리자 세션에 요청. */
(function (root) {
  'use strict';
  var KEY = 'pw_v2', SESSION = 'pw_v2_me';
  var PW = root.PW = root.PW || {};

  /* ================= 코드표 ================= */
  /* 상태: name 한글, group 묶음, 그리고 넘어갈 수 있는 상태(전이표) 세 칸
     next      : 상태변경 select 에 나오는 선택지 = 아름 2-6 전이표 그대로(기획/참고분석/아름_1_주문입출고.md)
     nextExtra : 아름에 없고 우리에게만 있는 길(포장준비중·미도착·환불완료·중국창고 임시보류·오류무시·구매최종완료로 가는 길) — 화면이 select 맨 끝에 덧붙임
     nextSys   : select 에는 안 나오지만 단추·고객 화면·안쪽 함수가 쓰는 길(출고취소, 고객 신청취소·다시 신청, 청구 취소 뒤 되돌림 등)
     PW.canMove 는 셋을 모두 본다. 결제대기 3종은 select 로 못 옮긴다(결제 또는 청구 취소만) */
  var S = PW.STATUS_TABLE = {
    TEMP:        { name: '임시저장',     group: '배송대행', next: ['REQ', 'IN_PROG', 'CANCEL'] },
    REQ:         { name: '접수신청',     group: '배송대행', next: ['IN_PROG', 'TEMP'], nextSys: ['IN_DONE', 'CANCEL'] },
    IN_PROG:     { name: '입고처리중',   group: '입출고',   next: ['REQ', 'TEMP', 'ERR_IN', 'IN_DONE'], nextExtra: ['NOT_ARRIVED'], nextSys: ['CANCEL'] },
    IN_DONE:     { name: '입고완료',     group: '입출고',   next: ['IN_PROG', 'ERR_IN'], nextExtra: ['PACK'] },
    PACK:        { name: '포장준비중',   group: '입출고',   next: ['IN_DONE'] },            // 우리에게만 있는 상태. → PAY_WAIT 는 운임 저장이 넘김
    PAY_WAIT:    { name: '결제대기',     group: '입출고',   next: [] },                     // → PAID 는 결제가, 뒤로는 청구 취소(비용 리셋)가 입고완료로 넘김
    PAID:        { name: '결제완료',     group: '입출고',   next: ['OUT_READY', 'OUT_DONE', 'HOLD'] },
    OUT_READY:   { name: '출고대기',     group: '입출고',   next: ['OUT_DONE', 'PAID', 'HOLD'] },
    OUT_DONE:    { name: '출고완료',     group: '입출고',   next: [], nextSys: ['OUT_READY'] },   // 출고취소 단추. 추가비용은 비용 저장이 넘김
    EXTRA_WAIT:  { name: '추가비용 결제대기', group: '입출고', next: [], nextSys: ['OUT_DONE'] },
    EXTRA_PAID:  { name: '추가비용 결제완료', group: '입출고', next: [] },
    ERR_IN:      { name: '오류입고',     group: '오류',     next: ['IN_PROG'], nextExtra: ['ERR_IGN'], nextSys: ['CANCEL'] },
    ERR_IGN:     { name: '오류무시',     group: '오류',     next: ['IN_PROG', 'ERR_IN'], nextSys: ['IN_DONE'] },
    NOT_ARRIVED: { name: '미도착',       group: '오류',     next: ['IN_PROG'], nextSys: ['CANCEL'] },
    HOLD:        { name: '출고보류',     group: '오류',     next: ['PAID', 'OUT_READY'] },
    CANCEL:      { name: '신청취소',     group: '오류',     next: [], nextSys: ['REQ'] },    // 고객 '다시 신청'
    BUY_QUOTE:   { name: '구매 견적요청', group: '구매대행', next: ['CANCEL'] },             // → BUY_PAY_WAIT 는 구매비용 저장이 넘김
    BUY_PAY_WAIT:{ name: '구매 결제대기', group: '구매대행', next: ['CANCEL'], nextSys: ['BUY_QUOTE'] },   // 신청취소로 옮기면 미결제 청구를 함께 취소
    BUY_PAID:    { name: '구매 결제완료', group: '구매대행', next: ['BUY_DONE'] },
    BUY_DONE:    { name: '구매완료',     group: '구매대행', next: ['BUY_PAID', 'IN_PROG'] }, // IN_PROG = 배송전환
    RET_REQ:     { name: '반품신청',     group: '반품',     next: [], nextSys: ['CANCEL'] },
    RET_PAY_WAIT:{ name: '반품 결제대기', group: '반품',     next: [], nextSys: ['RET_REQ'] },
    RET_PAID:    { name: '반품 결제완료', group: '반품',     next: ['RET_DONE'] },
    RET_DONE:    { name: '반품완료',     group: '반품',     next: ['RET_PAID'], nextExtra: ['REFUND_DONE'] },
    REFUND_DONE: { name: '환불완료',     group: '반품',     next: [] }
  };
  /* 그 상태에서 갈 수 있는 곳. kind: 'select'(기본: next + nextExtra, 화면 select 순서) | 'all'(nextSys 까지) */
  PW.nextOf = function (code, kind) { var t = S[code] || {}; return (t.next || []).concat(t.nextExtra || [], kind === 'all' ? (t.nextSys || []) : []); };
  PW.GROUPS = ['구매대행', '배송대행', '입출고', '오류', '반품'];
  PW.FLOW = ['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'PACK', 'PAY_WAIT', 'PAID', 'OUT_READY', 'OUT_DONE'];
  PW.STATUS = function (code) { return (S[code] || {}).name || code; };
  PW.ITEM_STATE = { WAIT: '입고예정', ARRIVED: '입고완료', ERR: '오류입고', DISCARD: '폐기' };
  PW.CHARGE_TYPE = { SHIP: '국제 배송비용', BUY: '구매비용', EXTRA: '추가비용', CUSTOMS: '통관비용', RETURN: '반품비용' };
  PW.METHODS = { SEA: { name: '해운', unit: 'kg' }, AIR: { name: '항공', unit: 'kg' }, LCL: { name: 'LCL해운', unit: 'cbm' } };
  PW.CN_CARRIERS = ['顺丰(SF)', '中通(ZTO)', '圆通(YTO)', '韵达(Yunda)', '申通(STO)', '京东(JD)', '极兔(J&T)', '德邦(Deppon)', 'EMS'];
  PW.KR_CARRIERS = ['CJ대한통운', '한진택배', '경동화물', '대신화물'];   // 저장되는 코드값(바꾸지 않음)
  /* 화면에 보이는 이름은 아름처럼 경동택배·대신택배 */
  PW.KR_CARRIER_NAME = { '경동화물': '경동택배', '대신화물': '대신택배' };
  PW.krCarrierName = function (c) { return PW.KR_CARRIER_NAME[c] || c || ''; };
  /* 국내 택배 운송장번호의 끝자리 검사 숫자(체크숫자) 규칙 — 12/7 조사.
     택배사 공식 문서에는 규칙이 공개돼 있지 않음. 롯데 12자리「앞 11자리 ÷ 7 의 나머지 = 끝자리」는 공개 조회 프로그램(delivery-tracker)이 실제로 검사하고,
     CJ·한진도 같은 꼴로 널리 알려져 있으나 공식 확인 전(sure:false). 그래서 강제하지 않고:
       · 대역: 택배사가 준 처음·끝 번호가 둘 다 이 규칙에 맞을 때만(우연히 맞을 확률 1/49) 「끝자리 맞는 번호만」 배정, 아니면 받은 번호를 1씩 그대로(예전과 같음)
       · 손으로 넣는 번호: 운송장등록 팝업에서 규칙과 다르면 한 번 더 묻기만 함 */
  PW.KR_NO_RULES = {
    'CJ대한통운': { full: [12], mod: 7, skip: 2, sure: true, text: '12자리 · 끝자리 = 3~11번째 자리(9자리)를 7로 나눈 나머지(12/31 특송사에서 받은 실제 번호 5만 개로 확인)' },
    '한진택배': { full: [12], mod: 7, sure: false, text: '12자리 · 끝자리 = 앞 11자리를 7로 나눈 나머지(추정, 한진 공식 확인 전)' }
  };
  PW.krNoRule = function (carrier) { return PW.KR_NO_RULES[carrier] || null; };
  /* 일련번호(끝자리 뺀 앞자리, 글자) → 검사 숫자를 붙인 운송장번호 */
  PW.krNoMake = function (carrier, serial) { var r = PW.krNoRule(carrier); serial = String(serial); return r ? serial + String(+serial.slice(r.skip || 0) % r.mod) : serial; };
  /* 운송장번호 검사 → {ok, why, rule}. 규칙이 없는 택배사·규칙과 자릿수가 다른 번호는 통과(판단하지 않음) */
  PW.krNoCheck = function (carrier, no) {
    var r = PW.krNoRule(carrier), n = String(no == null ? '' : no).replace(/[\s-]/g, '');
    if (!r || !n || !/^\d+$/.test(n) || r.full.indexOf(n.length) < 0) return { ok: true, rule: false };
    var c = String(+n.slice(r.skip || 0, -1) % r.mod);
    if (n.slice(-1) !== c) return { ok: false, rule: true, why: PW.krCarrierName(carrier) + ' 운송장번호의 끝자리(검사 숫자)가 흔히 쓰는 규칙과 다릅니다 (' + no + ' → 끝자리 ' + c + ' 예상). 잘못 친 번호인지 확인해 주십시오' };
    return { ok: true, rule: true };
  };
  /* 대역 읽기 → {mode, from, to, total, width}
     · 'full'  : 처음·끝 번호가 둘 다 끝자리 규칙에 맞는 대역 → 그 사이의 끝자리 맞는 번호만(일련번호 = 앞 11자리 하나에 한 장)
     · 'serial': 끝자리를 뺀 일련번호(11자리)로 적은 대역 → 일련번호마다 끝자리를 붙여 씀
     · 'raw'   : 그 밖(규칙 없는 택배사, 규칙과 맞지 않는 대역) → 받은 번호를 1씩 늘려 그대로(예전과 같음)
     used = 이 대역에서 쓴(건너뛴 것 포함) 번호 수 */
  PW.bandSpec = function (b) {
    var r = PW.krNoRule(b.carrier), bg = String(b.begin), en = String(b.end), L = bg.length, raw = { mode: 'raw', from: +bg, to: +en, total: Math.max(0, +en - +bg + 1), width: L };
    if (!r || L !== en.length) return raw;
    if (r.full.indexOf(L) >= 0) {
      if (!PW.krNoCheck(b.carrier, bg).rule || !PW.krNoCheck(b.carrier, bg).ok || !PW.krNoCheck(b.carrier, en).ok) return raw;
      var f = Math.floor(+bg / 10), t = Math.floor(+en / 10);
      return { mode: 'full', from: f, to: t, total: Math.max(0, t - f + 1), width: L - 1 };
    }
    if (r.full.indexOf(L + 1) >= 0) return { mode: 'serial', from: +bg, to: +en, total: Math.max(0, +en - +bg + 1), width: L };
    return raw;
  };
  PW.VOL_DIVISOR = 5000;

  /* ================= 도구 ================= */
  function pad(n) { return String(n).length < 2 ? '0' + n : String(n); }
  function tstr(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  PW.now = function () { return tstr(new Date()); };
  PW.today = function () { return PW.now().slice(0, 10); };
  PW.norm = function (s) { return String(s == null ? '' : s).replace(/[\s-]/g, '').toUpperCase(); };
  /* 송장번호를 저장할 때의 모양: 빈칸을 빼고 대문자로(고객이 소문자·띄어쓰기로 넣어도 같은 번호로 보이게) */
  PW.cleanTracking = function (s) { return String(s == null ? '' : s).replace(/\s+/g, '').toUpperCase(); };
  PW.won = function (n) { return Math.round(n || 0).toLocaleString('ko-KR') + '원'; };
  function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function ago(days, h, m) { var d = new Date(); if (days) { d.setDate(d.getDate() - days); d.setHours(h || 10, m || 0, 0, 0); } else d.setMinutes(d.getMinutes() - (m || 5)); return tstr(d); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* ================= 저장 ================= */
  /* 확장 파일(shared/store.*.js)을 위한 자리
     PW.ensure(fn)  : fn(db) — 자료에 새 칸을 채움. 등록할 때 한 번, 그 뒤 자료를 다시 읽을 때마다 불림. 이미 있으면 건드리지 않게 쓸 것
     PW.hooks.status: [fn(order, from, to, opt, actor)] 상태가 바뀔 때마다
     PW.hooks.notify: [fn(order, tpl, extra) → true 면 기본 알림 대신 처리함]
     PW.hooks.guard : [fn(order, to, opt, actor) → 까닭 글이면 그 상태 변경을 거부] (4차) */
  PW.hooks = PW.hooks || { status: [], notify: [] };
  PW.hooks.guard = PW.hooks.guard || [];   // [fn(order, to, opt, actor) → 막을 까닭(글) | ''] 사람이 옮기는 상태 변경(opt.system 이 아닌 것)을 확장 파일이 거부할 수 있는 자리
  var ensures = [];
  PW.ensure = function (fn) { ensures.push(fn); if (PW.db) fn(PW.db); };
  var listeners = [];
  PW.on = function (fn) { listeners.push(fn); };
  PW._emit = function () { emit(); };   // 서버 모드(shared/api.js): 서버에서 받은 자료를 넣은 뒤 화면을 다시 그리게
  function emit() { listeners.forEach(function (f) { try { f(); } catch (e) { console.error(e); } }); }
  /* PW.changeSource : 방금 자료가 바뀐 까닭 — 'local'(이 화면이 저장·되돌림) | 'remote'(다른 탭이 저장해서 다시 읽음). PW.on 으로 등록한 함수가 불릴 때 읽는다
     PW.gen          : 자료를 다시 읽을 때마다 +1. 다시 읽으면 PW.db 가 통째로 새 객체가 되므로, 열어 둔 팝업이 쥐고 있던 옛 주문 객체는 버려진 것이다
     PW.fresh(obj)   : 그 객체가 지금 PW.db 안의 것인지(주문·회원·상품 줄·비용 건·노데이터 등). false 면 화면은 저장을 막고 다시 열어야 한다 */
  PW.gen = 0; PW.changeSource = '';
  PW.load = function () {
    var d = null, fresh = false;
    try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { d = null; }
    if (!d || d.v !== 2) { d = seed(); fresh = true; }
    // 예전에 저장된 자료에 나중에 생긴 칸 채우기
    if (!d.settings.schedule) d.settings.schedule = defaultSchedule();
    d.members.forEach(function (m) { m.addrBook = m.addrBook || []; m.inquiries = m.inquiries || []; });
    d.orders.forEach(function (o) { if (o.dest === undefined) o.dest = null; });
    // 노데이터·주문 문의의 바뀌지 않는 번호(no): 지워도 뒤 번호가 당겨지지 않게 한 번 매기고 seq 로 이어 감
    [['nodata', 'nodata'], ['chats', 'chat']].forEach(function (k) {
      var max = d.seq[k[1]] || 0; (d[k[0]] || []).forEach(function (x) { if (x.no > max) max = x.no; });
      (d[k[0]] || []).forEach(function (x) { if (!x.no) x.no = ++max; }); d.seq[k[1]] = max;
    });
    PW.db = d; PW.gen += 1; ensures.forEach(function (f) { try { f(d); } catch (e) { console.error(e); } });
    if (fresh) firstWrite();
    return d;
  };
  /* 처음 만든 자료는 확장 파일(store.*.js)이 칸을 다 채운 뒤에 한 번만 저장한다 — 반쯤 채워진 자료가 열려 있던 다른 탭으로 넘어가 두 탭의 시험 자료가 달라지던 것을 막음 */
  function firstWrite() {
    if (typeof document !== 'undefined' && document.readyState === 'loading' && document.addEventListener) {
      if (PW._fresh) return; PW._fresh = true;
      document.addEventListener('DOMContentLoaded', function () { if (!PW._fresh) return; PW._fresh = false; try { localStorage.setItem(KEY, JSON.stringify(PW.db)); } catch (e) { console.error(e); } });
    } else localStorage.setItem(KEY, JSON.stringify(PW.db));
  }
  PW.save = function () { PW.db.rev = (PW.db.rev || 0) + 1; PW._fresh = false; localStorage.setItem(KEY, JSON.stringify(PW.db)); PW.changeSource = 'local'; emit(); };
  PW.reset = function () { localStorage.removeItem(KEY); PW.load(); PW.changeSource = 'local'; emit(); };
  // 다른 탭(고객 ↔ 관리자)이 저장하면 다시 읽음
  if (root.addEventListener) root.addEventListener('storage', function (e) { if (e.key === KEY) { PW.load(); PW.changeSource = 'remote'; emit(); } });
  PW.fresh = function (x) {
    if (!x || typeof x !== 'object') return false;
    var d = PW.db; if (x === d || x === d.settings) return true;
    if (x.id && d.orders.indexOf(x) < 0 && PW.order(x.id) && PW.order(x.id) !== x && /^PW\d/.test(String(x.id)) && x.items) return false;   // 옛 주문 객체
    function inArr(obj) { return Object.keys(obj).some(function (k) { return Array.isArray(obj[k]) && obj[k].indexOf(x) >= 0; }); }
    if (inArr(d) || inArr(d.settings)) return true;
    if (d.orders.some(function (o) { return o.receiver === x || o.dest === x || o.returnInfo === x || o.fees === x || inArr(o); })) return true;
    return d.members.some(function (m) { return inArr(m); });
  };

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
    while (db.members.some(function (x) { return x.box === 'PW' + db.seq.box; })) db.seq.box += 1;   // 이미 쓰는 사서함 번호는 건너뜀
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
  /* 요율 한 줄로 적용무게 w 의 운임을 냄. 기본 식은 base + per × w.
     구간 요율(r.tiers = [{upto, base, per}] — upto 가 작은 것부터)이 있으면 w 가 처음으로 upto 이하인 구간의 식을 쓰고, 모든 구간을 넘으면 기본 식 */
  PW.rateAmount = function (r, w) {
    var t = r.tiers || [], i;
    for (i = 0; i < t.length; i++) if (w <= t[i].upto + 1e-9) return Math.round((+t[i].base || 0) + (+t[i].per || 0) * w);
    return Math.round((+r.base || 0) + (+r.per || 0) * w);
  };
  /* 입력 {centerId, methodId, boxes:[{w,l,wd,h}], addons:[{code,qty}], extras:[{name,amount}]}
     규칙: 해운 = 실무게 / 항공 = 실무게·부피무게 중 큰 쪽 / LCL = CBM. 단위(step)로 올림, 최소 무게(min) 적용. */
  PW.calcFee = function (q) {
    var r = PW.rate(q.centerId, q.methodId) || { base: 0, per: 0, min: 0.5, step: 0.5 };
    var boxes = q.boxes || [], realW = 0, volW = 0, cbm = 0;
    boxes.forEach(function (b) { realW += +b.w || 0; volW += PW.volWeight(b); cbm += PW.cbm(b); });
    var basis = q.methodId === 'LCL' ? cbm : q.methodId === 'AIR' ? Math.max(realW, volW) : realW;
    // 적용무게 직접 고르기(아름 배송비용 팝업·모바일 포장): applyBy 'real' 실무게 / 'vol' 부피무게 / 'auto'(없음) 운송방식 규칙, applyW 는 숫자를 직접
    if (q.methodId !== 'LCL') { if (q.applyBy === 'real') basis = realW; else if (q.applyBy === 'vol') basis = volW; }
    if (+q.applyW > 0) basis = +q.applyW;
    var applyW = basis > 0 ? Math.max(r.min, Math.ceil(basis / r.step - 1e-9) * r.step) : 0;
    var over = !!(r.max && basis > r.max + 1e-9);   // 요율표 끝(max)을 넘는 무게 — 금액은 같은 식으로 내되 화면이 알릴 수 있게 표시
    applyW = Math.round(applyW * 100) / 100;
    var ship = applyW > 0 ? PW.rateAmount(r, applyW) : 0;
    var lines = [], addonSum = 0;
    (q.addons || []).forEach(function (a) {
      var m = PW.addon(a.code); if (!m || a.code === 'MULTIBOX') return; // 멀티박스는 박스 수로 자동
      var qty = m.perQty ? Math.max(1, +a.qty || 1) : 1, amt = m.price * qty;
      addonSum += amt; lines.push({ code: m.code, name: m.name, qty: qty, amount: amt });
    });
    if (boxes.length > 1) { var mb = PW.addon('MULTIBOX'), mbSet = q.multibox != null && q.multibox !== ''; if (mb) { var x = mbSet ? Math.max(0, +q.multibox || 0) : mb.price * (boxes.length - 1); addonSum += x; if (x || !mbSet) lines.push({ code: 'MULTIBOX', name: mb.name, qty: boxes.length - 1, amount: x }); } }
    var extraSum = 0; (q.extras || []).forEach(function (e) { extraSum += +e.amount || 0; lines.push({ code: 'ETC', name: e.name, qty: 1, amount: +e.amount || 0 }); });
    return { realW: Math.round(realW * 100) / 100, volW: Math.round(volW * 100) / 100, cbm: Math.round(cbm * 1000) / 1000, applyW: applyW, unit: PW.METHODS[q.methodId] ? PW.METHODS[q.methodId].unit : 'kg',
      ship: ship, addonSum: addonSum, extraSum: extraSum, total: ship + addonSum + extraSum, lines: lines, over: over, max: r.max || 0, applyBy: +q.applyW > 0 ? 'manual' : (q.applyBy === 'real' || q.applyBy === 'vol') && q.methodId !== 'LCL' ? q.applyBy : 'auto' };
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
      receiver: draft.receiver || {}, items: (draft.items || []).map(function (i) { var c = clone(i); c.state = c.state || 'WAIT'; if (c.tracking) c.tracking = PW.cleanTracking(c.tracking); return c; }),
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
      n.state = 'MATCHED'; n.orderId = o.id; n.memberId = o.memberId; it.nodataId = n.id;
      PW.db.packages.forEach(function (p) { if (PW.norm(p.tracking) === PW.norm(n.tracking)) { p.orderId = o.id; p.memberId = o.memberId; } });
      receive(o, it, n, '시스템', !!n.rack); linked = true;
    });
    return linked;
  }
  /* 송장번호를 나중에 넣기(고객·관리자 공용). 다른 주문이 이미 쓰는 송장이면 거부, 먼저 와 있던 화물이 있으면 바로 입고 처리 */
  PW.setItemTracking = function (orderId, itemIndex, tracking, actor) {
    var o = PW.order(orderId), it = o && o.items[itemIndex], trk = PW.cleanTracking(tracking);
    if (!it) return { ok: false, why: '상품 없음' };
    if (it.state === 'ARRIVED' || it.state === 'CENTER') return { ok: false, why: it.state === 'CENTER' ? '이미 센터에 도착한 상품은 송장번호를 바꿀 수 없습니다' : '이미 입고된 상품은 송장번호를 바꿀 수 없습니다' };
    if (trk) { var hit = PW.findByTracking(trk); if (hit && hit.item !== it) return { ok: false, why: PW.dupTrackingWhy(o, hit) }; }
    var before = it.tracking; if (PW.norm(before) === PW.norm(trk) && before === trk) return { ok: true, linked: false };
    it.tracking = trk;
    log(o, actor || '회원', '송장번호 ' + (before || '없음') + ' → ' + (trk || '없음') + ' (' + it.name + ')');
    (it.log = it.log || []).push({ at: PW.now(), actor: actor || '회원', text: '트래킹번호 등록 / 트래킹번호 : ' + (before || '없음') + ' → ' + (trk || '없음') });   // 상품 로그(아름 「트래킹번호 등록」 줄)
    var linked = linkNodata(o, it); PW.save();
    return { ok: true, linked: linked };
  };
  /* 같은 송장번호가 이미 있을 때의 안내 글(같은 주문의 다른 상품인지, 다른 주문인지) */
  PW.dupTrackingWhy = function (o, hit) {
    if (hit.order !== o && hit.order.type === 'stock') return '[' + (hit.item.tracking || '') + '] 트래킹번호는 재고의 트래킹번호와 같습니다. 재고신청한 상품을 배송대행 하시려면 [재고 불러오기]를 통하여 신청해 주십시오';
    return hit.order === o ? '같은 주문의 다른 상품(' + (hit.index + 1) + '번)에 이미 있는 송장번호입니다' : '다른 주문(' + hit.order.id + ')에 이미 있는 송장번호입니다';
  };
  PW.updateOrder = function (id, patch, actor) {
    var o = PW.order(id); if (!o) return null;
    Object.keys(patch).forEach(function (k) { o[k] = patch[k]; });
    log(o, actor || '회원', '신청서 수정'); PW.save(); return o;
  };
  PW.canMove = function (o, to) { return PW.nextOf(o.status, 'all').indexOf(to) >= 0; };
  /* 상태 바꾸기. force=true 는 관리자가 전이표 밖으로 옮길 때(기록에 남음) */
  PW.setStatus = function (id, to, actor, opt) {
    var o = PW.order(id); opt = opt || {};
    if (!o || !S[to]) return { ok: false, why: '주문 또는 상태 없음' };
    if (o.status === to) return { ok: true };
    if (!opt.force && !opt.system && !PW.canMove(o, to)) return { ok: false, why: PW.STATUS(o.status) + '에서 ' + PW.STATUS(to) + '(으)로 바로 넘길 수 없습니다' };
    if (!opt.system) { // 돈·송장 조건은 강제 이동이어도 막는다. 안쪽 함수(결제·청구·입고)가 넘길 때(system)만 그대로
      if (opt.force && !PW.canMove(o, to) && !String(opt.memo || '').trim()) return { ok: false, why: '강제로 옮길 때는 까닭을 적어 주십시오' }; // 전이표 밖으로 옮길 때만
      var due = PW.due(o);
      if (['PAID', 'EXTRA_PAID', 'BUY_PAID', 'RET_PAID'].indexOf(to) >= 0 && due > 0) return { ok: false, why: '결제 안 된 비용 ' + PW.won(due) + ' 이 있어 ' + PW.STATUS(to) + '(으)로 넘길 수 없습니다' };
      if (to === 'OUT_READY' || to === 'OUT_DONE') {   // 운송장 번호는 결제 전에도 넣을 수 있지만(접수 때 미리 배정) 출고대기·출고완료는 운송장이 있고 결제가 끝난 주문만
        if (!o.krTracking) return { ok: false, why: '국내 운송장 번호가 없습니다. 운송장번호를 먼저 등록해 주십시오' };
        if (due > 0) return { ok: false, why: '결제 안 된 비용 ' + PW.won(due) + ' 이 있습니다' };
        if (['PAID', 'OUT_READY', 'OUT_DONE', 'HOLD', 'EXTRA_WAIT', 'EXTRA_PAID'].indexOf(o.status) < 0) return { ok: false, why: '결제완료 뒤에만 ' + PW.STATUS(to) + '(으)로 넘길 수 있습니다 (' + PW.STATUS(o.status) + ')' };
      }
      if (to === 'CANCEL' && PW.openCharges(o).length) {   // 신청취소로 옮기면 결제 안 된 청구를 함께 취소(미결제 청구가 남은 채 끝나지 않게)
        PW.openCharges(o).slice().forEach(function (c) { PW.cancelCharge(o.id, c.id, actor || '관리자', '신청취소'); });
        if (PW.openCharges(o).length) return { ok: false, why: '결제 안 된 비용을 취소하지 못해 신청취소로 넘길 수 없습니다' };
        if (o.status === to) return { ok: true };
      }
      if (to === 'RET_DONE' && !(o.status === 'RET_PAID' || (due === 0 && (o.charges || []).some(function (c) { return c.type === 'RETURN' && c.state === 'PAID'; })))) return { ok: false, why: '반품 비용 결제 뒤에만 반품완료로 넘길 수 있습니다' };
      for (var gi = 0; gi < PW.hooks.guard.length; gi++) { var gw = ''; try { gw = PW.hooks.guard[gi](o, to, opt, actor); } catch (e) { console.error(e); } if (gw) return { ok: false, why: String(gw) }; }   // 확장 파일의 전이 검사(재고 상태 등)
    }
    var from = o.status, back = !opt.system && PW.isBackward(o, to), hopt = {};   // back: 되돌리는 변경. 알림 쪽은 opt.back 을 보고 「주문서 상태 변경」 글로 바꿔 보내고, opt.quietBack:true 면 되돌림에는 알림을 만들지 않음
    Object.keys(opt).forEach(function (k) { hopt[k] = opt[k]; }); hopt.back = back; opt = hopt;
    var rk = rankOf(from, o); if (rk && rk.rank > ((o.reached || {})[rk.track] == null ? -1 : o.reached[rk.track])) { o.reached = o.reached || {}; o.reached[rk.track] = rk.rank; }
    if (from === 'CANCEL') o.reached = {};   // 다시 신청하면 처음부터
    o.status = to;
    if (to === 'OUT_DONE') { o.shippedAt = PW.now(); o.rackBefore = o.rack || ''; }
    if (from === 'OUT_DONE' && to === 'OUT_READY') { o.shippedAt = ''; delete o.archived; delete o.archivedAt; }
    if (to === 'HOLD' || to === 'CN_HOLD') o.holdReason = opt.memo || '';   // 5차: 중국창고 임시보류 사유도 자료 칸에(목록이 기록 줄 대신 이 칸을 읽음)
    if (to === 'CANCEL') o.cancelReason = opt.memo || '';
    log(o, actor, PW.STATUS(from) + ' → ' + PW.STATUS(to) + (opt.force ? ' (강제)' : '') + (opt.memo ? ' · ' + opt.memo : ''));
    PW.hooks.status.forEach(function (f) { try { f(o, from, to, opt, actor); } catch (e) { console.error(e); } });
    if (from === 'OUT_DONE' && to === 'OUT_READY' && o.rackBefore && !o.rack && PW.setRack) {   // 출고취소: 출고 때 비운 랙을 되돌림(그 사이 다른 화물이 들어갔으면 기록만)
      var rk = PW.setRack({ orderId: o.id }, o.rackBefore, actor || '관리자');
      if (!rk || rk.ok === false) log(o, actor, '출고취소: 전에 쓰던 랙 ' + o.rackBefore + ' 을(를) 되돌리지 못했습니다' + (rk && rk.why ? ' (' + rk.why + ')' : '') + ' — 랙을 다시 지정해 주십시오');
    }
    var told = opt.notify !== false && !(back && opt.quietBack);
    if (told) notify(o, to, opt);
    if (!opt.noSave) PW.save();
    return back ? { ok: true, back: true, notified: told } : { ok: true };
  };
  /* 되돌리는 상태 변경인지(4차 q1 표1-2 · q6 표1-1): 같은 흐름 안에서 이미 지나온 단계(또는 그 앞)로 돌아가는 것.
     PW.isBackward(주문, to) → true/false. 흐름: 배송(임시저장→…→추가비용 결제완료) · 구매 · 반품 · 재고. 곁가지 상태(오류입고·오류무시·미도착·출고보류·중국창고 임시보류·재고 오류입고)로
     가는 것은 되돌림이 아니고, 곁가지에서 본 흐름으로 돌아올 때는 전에 지나온 단계까지면 되돌림(출고보류 → 결제완료). 신청취소 → 접수신청(다시 신청)·흐름을 건너가는 것(구매완료 → 입고처리중)은 앞으로 가는 것.
     PW.setStatus 는 사람이 옮긴 되돌림(opt.system 아님)이면 {ok:true, back:true, notified} 를 돌려주고, 상태 훅·알림 훅이 받는 opt 에 back:true/false 를 넣어 준다
     (알림 쪽은 되돌림이면 "결제 완료" 같은 앞으로 갈 때의 글 대신 「주문서 상태 변경」 글을 보낸다). 되돌림에는 고객 알림을 아예 만들지 않으려면 opt.quietBack:true — 앞으로 가는 변경에는 영향 없음 */
  var TRACKS = { ship: ['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'PACK', 'PAY_WAIT', 'PAID', 'OUT_READY', 'OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID'], buy: ['BUY_QUOTE', 'BUY_PAY_WAIT', 'BUY_PAID', 'BUY_DONE', 'BUY_FINAL'],
    ret: ['RET_REQ', 'RET_PAY_WAIT', 'RET_PAID', 'RET_DONE', 'REFUND_DONE'], stock: ['STOCK_REQ', 'STOCK_IN', 'STOCK_READY', 'STOCK_OUT'] };
  var SIDE_FLOOR = { HOLD: ['ship', 6], ERR_IN: ['ship', 2], ERR_IGN: ['ship', 2], NOT_ARRIVED: ['ship', 2], CN_HOLD: ['ship', 1], STOCK_ERR: ['stock', 0] };   // 곁가지 상태에 오기 전 적어도 지나온 단계
  function rankOf(code, o) {
    for (var t in TRACKS) { var i = TRACKS[t].indexOf(code); if (i >= 0) return { track: t, rank: i }; }
    var f = SIDE_FLOOR[code]; if (!f) return null;
    return { track: f[0], rank: Math.max(f[1], o && o.reached && o.reached[f[0]] != null ? o.reached[f[0]] : -1), side: true };
  }
  PW.isBackward = function (o, to) {
    if (typeof o === 'string') o = PW.order(o);
    if (!o || o.status === to || o.status === 'CANCEL') return false;
    var a = rankOf(o.status, o), b = rankOf(to, o);
    if (!a || !b || b.side || a.track !== b.track) return false;
    return a.side ? b.rank <= a.rank : b.rank < a.rank;
  };

  /* ================= 입고 ================= */
  /* 아름 실측(아름_5): 입고스캔은 상품을 '센터도착'까지만 만들고 주문 상태는 그대로 둔다. 랙이 정해지는 순간(랙 지정 저장)에 상품이 입고완료가 되고,
     주문의 모든 상품이 입고완료면 주문이 입고완료가 된다. done: 이번에 입고완료까지 갈지(안 주면 src.rack 이 있을 때만) — 확정은 확장의 PW.confirmInbound */
  function receive(o, it, src, actor, done) {
    if (done === undefined) done = !!src.rack;
    it.inWeight = +src.weight || 0; it.cod = +src.cod || 0;
    if (!done) {
      it.state = 'CENTER'; it.centerAt = src.at || PW.now();
      log(o, actor, '입고스캔 ' + it.tracking + (src.weight ? ' · ' + src.weight + 'kg' : '') + (src.cod ? ' · 착불 ¥' + src.cod : '') + ' · 센터도착 (랙 지정 전)');
      return;
    }
    it.state = 'ARRIVED'; it.arrivedAt = src.at || PW.now(); it.centerAt = it.centerAt || it.arrivedAt; it.rack = src.rack || it.rack || '';
    if (src.rack && !o.rack) o.rack = src.rack;
    log(o, actor, '입고스캔 ' + it.tracking + (src.weight ? ' · ' + src.weight + 'kg' : '') + (src.cod ? ' · 착불 ¥' + src.cod : '') + (src.rack ? ' · 랙 ' + src.rack + ' · 입고완료' : ' · 입고완료'));
    if (['REQ', 'TEMP', 'IN_PROG', 'NOT_ARRIVED', 'BUY_DONE'].indexOf(o.status) >= 0) {
      var all = o.items.every(function (x) { return x.state === 'ARRIVED' || x.state === 'DISCARD'; });
      PW.setStatus(o.id, all ? 'IN_DONE' : 'IN_PROG', actor, { system: true, noSave: true, notify: all });
    }
  }
  /* 작업자 입고스캔. q: {tracking, centerId, carrier, weight, cod(착불 위안), rack, box(운송장에 적힌 사서함), memo, photos[], worker, confirm}
     결과 kind: 'order'(주문 연결) | 'dup'(이미 입고) | 'nodata'(주문에 없는 송장 → 노데이터)
     스캔만 하면 상품은 센터도착(결과 center:true), 주문 상태는 그대로. rack(또는 확장의 size)을 함께 주거나 confirm:true 면 한 번에 입고완료까지 */
  PW.scanInbound = function (q) {
    var db = PW.db, hit = PW.findByTracking(q.tracking), actor = q.worker || '작업자';
    var rec = { id: uid('k'), at: PW.now(), tracking: PW.cleanTracking(q.tracking), centerId: q.centerId || db.settings.centers[0].id, carrier: q.carrier || '',
      weight: +q.weight || 0, cod: +q.cod || 0, rack: q.rack || '', box: (q.box || '').toUpperCase(), memo: q.memo || '', photos: q.photos || [], worker: actor, orderId: null, memberId: null };
    var dupe = db.packages.filter(function (p) { return PW.norm(p.tracking) === PW.norm(q.tracking); })[0];
    if (dupe) return { kind: 'dup', package: dupe, order: dupe.orderId ? PW.order(dupe.orderId) : null };
    if (hit && hit.order.status !== 'CANCEL' && hit.item && (hit.item.state === 'ARRIVED' || hit.item.state === 'DISCARD')) return { kind: 'dup', package: null, order: hit.order, item: hit.item };   // 9차(s5): 이미 입고완료(입고상태 변경·노데이터 매칭)된 상품을 다시 스캔해도 센터도착으로 되돌리지 않음
    if (hit && hit.order.status !== 'CANCEL') {
      rec.orderId = hit.order.id; rec.memberId = hit.order.memberId; db.packages.push(rec);
      receive(hit.order, hit.item, rec, actor, !!(rec.rack || q.confirm)); PW.save();
      return { kind: 'order', order: hit.order, item: hit.item, done: hit.order.status === 'IN_DONE', center: hit.item.state === 'CENTER', arrived: PW.arrived(hit.order), total: hit.order.items.length };
    }
    var m = PW.memberByBox(q.box);
    rec.memberId = m ? m.id : null; db.packages.push(rec);
    db.seq.nodata = (db.seq.nodata || 0) + 1;
    var n = { id: uid('nd'), no: db.seq.nodata, at: rec.at, tracking: rec.tracking, centerId: rec.centerId, carrier: rec.carrier, weight: rec.weight, cod: rec.cod, rack: rec.rack, box: rec.box,
      memberId: rec.memberId, memo: rec.memo, photos: rec.photos, worker: actor, state: 'OPEN', orderId: null };
    db.nodata.push(n); PW.save();
    return { kind: 'nodata', nodata: n, member: m || null };
  };
  /* 노데이터 처리: state OPEN 미매칭 → MATCHED 매칭완료 / DISCARD 폐기 */
  /* 붙여도 되는지: 화물에 지정된 회원(사서함 주인)과 주문 회원이 다르면 otherMember — 관리자가 소유 회원 변경을 확인(opt.force)해야 붙는다 */
  PW.canMatchNodata = function (nodataId, orderId) {
    var n = PW.db.nodata.filter(function (x) { return x.id === nodataId; })[0], o = PW.order(orderId);
    if (!n || !o) return { ok: false, why: '노데이터 또는 주문이 없습니다' };
    if (n.memberId && n.memberId !== o.memberId) return { ok: false, otherMember: true, why: '이 화물은 ' + ((PW.member(n.memberId) || {}).name || n.memberId) + ' 님 사서함으로 들어왔습니다. ' + ((PW.member(o.memberId) || {}).name || '') + ' 님 주문에 붙이려면 소유 회원 변경을 확인해야 합니다' };
    return { ok: true };
  };
  /* opt.force: 관리자가 "소유 회원을 바꿔 연결"을 확인한 경우(기록에 남음). 거부되면 false, 까닭은 PW.matchNodata.why
     itemIndex: 상품 줄 번호 하나 또는 여러 개([0, 2] — 한 화물에 상품 여러 줄이 든 경우). 없는 번호(-1 등)면 "(노데이터 연결 화물)" 줄을 새로 만든다.
     붙인 상품에는 nodataId 를 남겨 매칭 해제(PW.unmatchNodata) 때 그 상품을 되돌린다. 무게·착불비는 첫 상품에만 적는다 */
  PW.matchNodata = function (nodataId, orderId, itemIndex, actor, opt) {
    var n = PW.db.nodata.filter(function (x) { return x.id === nodataId; })[0], o = PW.order(orderId);
    if (!n || !o) return false;
    var chk = PW.canMatchNodata(nodataId, orderId); opt = opt || {}; PW.matchNodata.why = '';
    if (!chk.ok && !(chk.otherMember && opt.force)) { PW.matchNodata.why = chk.why; return false; }
    var idxs = (Array.isArray(itemIndex) ? itemIndex : [itemIndex]).map(function (x) { return x == null || x === '' ? -1 : +x; }).filter(function (x, k, a) { return a.indexOf(x) === k; });
    var list = idxs.map(function (x) { return o.items[x]; }).filter(Boolean);
    if (list.some(function (it) { return it.state === 'ARRIVED' || it.state === 'CENTER'; })) { PW.matchNodata.why = '이미 입고완료(또는 센터도착)된 상품에는 매칭할 수 없습니다'; return false; }
    if (chk.otherMember) { n.ownerChangedFrom = n.memberId; log(o, actor || '관리자', '노데이터 ' + n.tracking + ' 소유 회원을 바꿔 연결 (' + ((PW.member(n.memberId) || {}).name || n.memberId) + ' → ' + ((PW.member(o.memberId) || {}).name || o.memberId) + ')'); }
    if (!list.length) { var nw = { name: '(노데이터 연결 화물)', nameEn: '', qty: 1, price: 0, tracking: n.tracking, state: 'WAIT', ndNew: true }; o.items.push(nw); list = [nw]; }
    n.state = 'MATCHED'; n.orderId = o.id; n.memberId = o.memberId;
    PW.db.packages.forEach(function (p) { if (PW.norm(p.tracking) === PW.norm(n.tracking)) { p.orderId = o.id; p.memberId = o.memberId; } });
    list.forEach(function (it, k) {
      if (!it.tracking && k === 0) { it.tracking = n.tracking; it.ndTrk = true; }   // 매칭이 넣은 송장(해제 때 다시 비움)
      it.nodataId = n.id;                                                          // 어느 상품에 붙였는지(송장이 달라도 해제 때 이 상품을 되돌림)
      if (PW.norm(it.tracking) !== PW.norm(n.tracking)) { it.ndTracking = n.tracking; log(o, actor || '관리자', '노데이터 ' + n.tracking + ' 매칭 → ' + (it.name || it.nameEn || '상품') + ' (신청서 송장 ' + (it.tracking || '없음') + ', 실제 도착 송장 ' + n.tracking + ')'); }
      receive(o, it, k === 0 ? n : { at: n.at, rack: n.rack, weight: 0, cod: 0 }, actor || '관리자', !!(n.rack || opt.confirm));   // 랙이 정해진 화물만 바로 입고완료(아니면 센터도착 → 랙 지정에서 입고완료)
    });
    PW.save(); return true;
  };
  /* 회원지정. 신청(claim)한 회원이 아닌 다른 회원으로 지정하면 그 신청은 정리한다(n.claimDenied 에 남김) → {ok, claimCleared, claimMemberId} */
  PW.assignNodata = function (nodataId, memberId) {
    var n = PW.db.nodata.filter(function (x) { return x.id === nodataId; })[0]; if (!n) return { ok: false, why: '노데이터 없음' };
    n.memberId = memberId; n.box = (PW.member(memberId) || {}).box || n.box;
    var out = { ok: true, claimCleared: false };
    if (n.claim && memberId && n.claim.memberId !== memberId) { n.claimDenied = { memberId: n.claim.memberId, orderId: n.claim.orderId || '', at: PW.now(), why: '다른 회원으로 지정' }; out.claimCleared = true; out.claimMemberId = n.claim.memberId; n.claim = null; }
    PW.save(); return out;
  };
  PW.discardNodata = function (nodataId) { var n = PW.db.nodata.filter(function (x) { return x.id === nodataId; })[0]; if (n) { n.state = 'DISCARD'; PW.save(); } };

  /* ================= 비용·결제 ================= */
  /* 비용 건 만들기. c: {type, boxes, addons, extras, amount(직접 금액), memo, actor}
     SHIP 은 무게로 계산해 결제대기로, EXTRA·CUSTOMS 는 추가비용 결제대기로, BUY·RETURN 은 각 결제대기로 넘김.
     회원이 자동결제이고 예치금이 넉넉하면 바로 차감한다. */
  PW.addCharge = function (orderId, c) {
    var o = PW.order(orderId); if (!o) return null;
    var actor = c.actor || '관리자', calc = null, amount = +c.amount || 0;
    if (c.type !== 'SHIP' && !(amount > 0)) return { ok: false, why: PW.CHARGE_TYPE[c.type] ? PW.CHARGE_TYPE[c.type] + ' 금액을 입력해 주십시오' : '없는 비용 종류입니다' };   // 0원·금액 없는 청구는 만들지 않음(4차 q8 참고)
    if (c.strict) { var cl = PW.checkChargeLines(c.type, c.lines); if (!cl.ok) return cl; }   // 화면의 비용 팝업: 항목 없이 금액만 넣은 추가·통관·반품비용은 거부(아름)
    if (c.type === 'SHIP') {
      var blocked = PW.shipChargeBlock(o); if (blocked) return { ok: false, why: blocked };
      var anyIn = (o.items || []).some(function (it) { return it.state === 'ARRIVED' || it.state === 'CENTER'; });
      if (!c.force && (['TEMP', 'REQ', 'CANCEL'].indexOf(o.status) >= 0 || (!anyIn && ['IN_PROG', 'NOT_ARRIVED', 'ERR_IN', 'ERR_IGN'].indexOf(o.status) >= 0))) return { ok: false, why: '입고된 상품이 없어 배송비를 청구할 수 없습니다 (' + PW.STATUS(o.status) + ')' };   // 9차(s5·s9): 아름처럼 입고처리중(일부 입고)은 측정 가능 // 결제된 배송비가 있으면 재청구하지 않음(실패 때만 {ok:false, why})
      calc = PW.calcFee({ centerId: o.centerId, methodId: o.methodId, boxes: c.boxes, addons: c.addons || o.addons, extras: (c.extras || []).concat(PW.codExtras(o)), applyBy: c.applyBy, applyW: c.applyW, multibox: c.multibox });
      amount = calc.total; o.boxes = clone(c.boxes);
      markBoxOver(o, actor);
      var gone = o.charges.filter(function (x) { return x.type === 'SHIP' && x.state === 'WAIT'; });
      o.charges = o.charges.filter(function (x) { return !(x.type === 'SHIP' && x.state === 'WAIT'); }); // 다시 재면 앞 청구를 바꿈
      gone.forEach(function (x) { x.state = 'VOID'; x.voidAt = PW.now(); (o.voidCharges = o.voidCharges || []).push(x); voidPayments(x.id, actor, '운임 재청구'); unlinkDeposit(o, x, true); });
    }
    var ch = { id: uid('c'), type: c.type, amount: Math.round(amount), state: 'WAIT', method: '', paidAt: '', created: PW.now(), memo: c.memo || '', calc: calc, lines: calc ? calc.lines : (c.lines || []) };
    o.charges.push(ch); if (PW.chargeNo) PW.chargeNo(ch); refreshFees(o);   // 8차: 번호는 만들 때(서버 모드에서는 서버가) 매김 — 화면이 그리다가 매기면 서버가 「청구 건 직접 수정」으로 거부
    log(o, actor, PW.CHARGE_TYPE[c.type] + ' ' + PW.won(ch.amount) + ' 청구' + (calc ? ' (적용 ' + calc.applyW + calc.unit + ({ real: ' · 실무게 선택', vol: ' · 부피무게 선택', manual: ' · 직접 입력' }[calc.applyBy] || '') + ')' : ''));
    var m = PW.member(o.memberId), auto = !!(o.autoPay && m && m.balance >= ch.amount);
    ch.fx = PW.db.settings.fx.CNY;
    var to = { SHIP: 'PAY_WAIT', BUY: 'BUY_PAY_WAIT', RETURN: 'RET_PAY_WAIT' }[c.type];
    // 추가·통관 비용: 출고 뒤면 추가비용 결제대기, 결제완료·출고대기면 결제대기로 되돌림(미결제가 남으면 출고를 막음), 그 전이면 상태 그대로
    if (c.type === 'EXTRA' || c.type === 'CUSTOMS') to = ['OUT_DONE', 'EXTRA_PAID', 'EXTRA_WAIT'].indexOf(o.status) >= 0 ? 'EXTRA_WAIT' : ['PAID', 'OUT_READY'].indexOf(o.status) >= 0 ? 'PAY_WAIT' : null;
    var same = to && o.status === to;   // 이미 그 결제대기 상태면 상태가 안 바뀌어 알림이 안 나가므로 아래에서 따로 알림
    if (to) PW.setStatus(o.id, to, actor, { system: true, noSave: true, amount: ch.amount, notify: !auto, memo: c.memo || '', sms: c.sms });   // c.sms === false: 화면의 「SMS 발송안함」(알림함에만)
    if (same && !auto) notify(o, to, { amount: PW.due(o), memo: c.memo || '', added: ch.amount, sms: c.sms });
    if (auto) { PW.save(); PW.pay(o.id, { method: 'deposit', actor: '자동결제', chargeId: ch.id }); return ch; }
    PW.save(); return ch;
  };
  /* 추가·통관·반품비용은 항목을 한 개 이상 골라야 한다(아름 js_OrderCharge_W: 「부가서비스를 한개 이상 선택하십시오.」). 금액 조정 줄(code 'ADJ')만 있는 것은 항목이 없는 것.
     PW.checkChargeLines(type, lines) → {ok, why}. PW.addCharge(id, {…, strict:true}) 가 이 검사를 한다(strict 가 없으면 예전처럼 금액만으로도 저장) */
  PW.checkChargeLines = function (type, lines) {
    if (['EXTRA', 'CUSTOMS', 'RETURN'].indexOf(type) < 0) return { ok: true };
    return (lines || []).some(function (l) { return l && l.code !== 'ADJ' && (+l.amount || 0) > 0; }) ? { ok: true } : { ok: false, why: '부가서비스를 한개 이상 선택하십시오.' };
  };
  /* 박스 기준(국내 배송 방식별 세 변 합·무게)을 넘긴 채 배송비용을 저장하면 주문에 남긴다: o.boxOver = {at, by, name, undecided, over:[{no, sum, weight, why}]} (기준 안이면 지움).
     화면은 PW.boxOverText(o) 로 한 줄 글을 받는다(없으면 ''). 저장을 막지는 않는다 */
  function markBoxOver(o, actor) {
    if (!PW.checkBoxLimit) return;
    var r = PW.checkBoxLimit(o, o.boxes), had = !!o.boxOver;
    if (r.ok) { if (had) { delete o.boxOver; log(o, actor, '박스 기준 초과 풀림 (다시 잰 박스가 기준 안)'); } return; }
    o.boxOver = { at: PW.now(), by: actor || '', name: r.name, undecided: !!r.undecided, over: r.over };
    log(o, actor, '박스 기준 초과 (' + r.name + ') / ' + r.over.map(function (x) { return x.no + '번 박스 ' + x.why; }).join(' / '));
  }
  PW.boxOverText = function (o) { var b = o && o.boxOver; return b && (b.over || []).length ? '박스 기준 초과 (' + b.name + '): ' + b.over.map(function (x) { return x.no + '번 ' + x.why; }).join(', ') : ''; };
  /* 결제된 배송비가 있으면 그 까닭(없으면 빈 글) */
  PW.shipChargeBlock = function (o) { return o && (o.charges || []).some(function (x) { return x.type === 'SHIP' && x.state === 'PAID'; }) ? '이미 결제된 배송비가 있습니다. 결제 취소 뒤 다시 청구하십시오' : ''; };
  /* 결제 기록은 지우지 않고 취소로 남긴다(state 'CANCEL', cancelAt, cancelBy). 정산·통계는 PW.livePayments() 로 센다 */
  function voidPayments(chargeId, by, why) {
    PW.db.payments.forEach(function (p) { if (p.chargeId === chargeId && p.state !== 'CANCEL') { p.state = 'CANCEL'; p.cancelAt = PW.now(); p.cancelBy = by || '관리자'; p.cancelWhy = why || ''; } });
  }
  PW.livePayments = function () { return PW.db.payments.filter(function (p) { return p.state !== 'CANCEL'; }); };
  /* 비용 건이 취소·교체될 때 그 비용에 걸려 있던 대기 입금 신청을 정리: 주문을 신청에서 풀고,
     남은 주문이 없고 금액이 그 비용 몫뿐이면 신청을 닫음(CANCEL). 금액이 더 크면 신청은 두되 예치금 충전으로만 처리된다 */
  function unlinkDeposit(o, ch, replace) {
    var rest = Math.max(0, ch.amount - (ch.paidPart || 0));
    PW.db.depositReqs.forEach(function (r) {
      if (r.state !== 'WAIT' || (r.orderIds || []).indexOf(o.id) < 0) return;
      if (r.chargeIds && r.chargeIds.length) {
        if (r.chargeIds.indexOf(ch.id) < 0) return;                       // 다른 비용에 건 신청
        r.chargeIds = r.chargeIds.filter(function (x) { return x !== ch.id; });
        if (r.chargeIds.some(function (cid) { return o.charges.some(function (c) { return c.id === cid && c.state === 'WAIT'; }); })) { r.memo = PW.CHARGE_TYPE[ch.type] + ' 청구 취소 — 남은 비용만 결제'; return; }
      } else if (!replace && PW.due(o) > 0) return;                       // 주문 전체에 건 신청이고 낼 비용이 아직 남음
      r.orderIds = r.orderIds.filter(function (x) { return x !== o.id; });
      if (!r.orderIds.length && r.amount <= rest) { r.state = 'CANCEL'; r.doneAt = PW.now(); r.memo = '걸린 비용(' + o.id + ' ' + PW.CHARGE_TYPE[ch.type] + ') 청구가 취소되어 닫음'; }
      else r.memo = '걸린 주문 ' + o.id + ' 청구 취소 — 예치금 충전으로만 처리';
    });
  }
  /* 무통장을 직접 받음 처리했을 때 같은 비용에 걸려 있던 대기 입금 신청을 닫음(이중 충전 막기) */
  function closeDeposit(o) {
    PW.db.depositReqs.forEach(function (r) {
      if (r.state !== 'WAIT' || (r.orderIds || []).indexOf(o.id) < 0) return;
      var done = r.chargeIds && r.chargeIds.length ? r.chargeIds.every(function (cid) { return !o.charges.some(function (c) { return c.id === cid && c.state === 'WAIT'; }); }) : PW.due(o) === 0;
      if (!done) return;
      if (r.orderIds.length === 1) { r.state = 'DONE'; r.doneAt = PW.now(); r.direct = true; r.memo = '직접 입금 확인으로 처리'; }
      else { r.orderIds = r.orderIds.filter(function (x) { return x !== o.id; }); r.memo = '주문 ' + o.id + ' 은 직접 입금 확인으로 처리'; }
    });
  }
  /* 예치금·카드로 다 낸 뒤에도 그 비용에 걸려 있던 대기 입금 신청: 주문을 신청에서 풀어 "충전만" 으로 둔다(입금이 실제로 들어오면 예치금 충전) */
  function looseDeposit(o) {
    PW.db.depositReqs.forEach(function (r) {
      if (r.state !== 'WAIT' || (r.orderIds || []).indexOf(o.id) < 0) return;
      var done = r.chargeIds && r.chargeIds.length ? r.chargeIds.every(function (cid) { return !o.charges.some(function (c) { return c.id === cid && c.state === 'WAIT'; }); }) : PW.due(o) === 0;
      if (!done) return;
      r.orderIds = r.orderIds.filter(function (x) { return x !== o.id; }); if (r.chargeIds) r.chargeIds = r.chargeIds.filter(function (cid) { return !o.charges.some(function (c) { return c.id === cid; }); });
      r.memo = '주문 ' + o.id + ' 은 다른 방법으로 결제됨 — 예치금 충전으로만 처리';
    });
  }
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
    var cod = o.items.reduce(function (s, i) { return s + Math.max(0, +i.cod || 0); }, 0);   // 음수 줄로 착불비를 지우지 못하게(12/16 보안)
    return cod > 0 ? [{ name: '현지 착불비 ¥' + cod, amount: Math.round(cod * PW.db.settings.fx.CNY) }] : [];
  };
  /* 청구 취소: 아직 결제 안 된 비용 건을 지우고 상태를 앞으로 */
  PW.cancelCharge = function (orderId, chargeId, actor, memo) {
    var o = PW.order(orderId), ch = o && o.charges.filter(function (c) { return c.id === chargeId; })[0];
    if (!ch || ch.state !== 'WAIT') return { ok: false, why: '결제 전인 비용만 취소할 수 있습니다' };
    o.charges = o.charges.filter(function (c) { return c !== ch; }); ch.state = 'VOID'; ch.voidAt = PW.now(); (o.voidCharges = o.voidCharges || []).push(ch); refreshFees(o);   // 9차(s4): 지운 청구도 남겨 결제번호(No)가 바뀌지 않게
    voidPayments(ch.id, actor, '청구 취소'); unlinkDeposit(o, ch, false);
    log(o, actor || '관리자', PW.CHARGE_TYPE[ch.type] + ' ' + PW.won(ch.amount) + ' 청구 취소' + (memo ? ' · ' + memo : ''));
    if (!PW.openCharges(o).length) {
      var paidShip = o.charges.some(function (c) { return c.type === 'SHIP' && c.state === 'PAID'; });
      var back = { PAY_WAIT: paidShip ? 'PAID' : 'IN_DONE', EXTRA_WAIT: o.charges.some(function (c) { return (c.type === 'EXTRA' || c.type === 'CUSTOMS') && c.state === 'PAID'; }) ? 'EXTRA_PAID' : 'OUT_DONE', BUY_PAY_WAIT: 'BUY_QUOTE', RET_PAY_WAIT: 'RET_REQ' }[o.status];
      if (back) PW.setStatus(o.id, back, actor || '관리자', { system: true, noSave: true, notify: false });
    }
    PW.save(); return { ok: true };
  };
  /* 결제 취소: 받은 돈을 예치금으로 돌려주고 비용 건을 다시 결제 전으로 */
  /* 9차(s3): 결제취소를 할 수 있는 비용인지(화면이 [결제취소]를 보일지) — cancelPay 의 거부 조건과 같음 */
  PW.canCancelPay = function (o, ch) { if (typeof o === 'string') o = PW.order(o); if (!o || !ch || ch.state !== 'PAID') return false; return !PW.payCancelBlock(o, ch); };
  /* 9차(s9): 일이 이미 진행된 결제는 취소하지 않음 — 출고대기 뒤 배송비, 상품을 산 뒤 구매비, 반품을 보낸 뒤 반품비 */
  PW.payCancelBlock = function (o, ch) {
    if (ch.type === 'SHIP' && ['OUT_READY', 'OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID'].indexOf(o.status) >= 0) return '출고대기 뒤에는 배송비 결제를 취소할 수 없습니다';
    if (ch.type === 'BUY' && ['BUY_DONE', 'BUY_FINAL'].indexOf(o.status) >= 0) return '구매완료 뒤에는 구매비 결제를 취소할 수 없습니다 (상품취소 환불을 쓰십시오)';
    if (ch.type === 'RETURN' && o.status === 'RET_DONE') return '반품완료 뒤에는 반품비 결제를 취소할 수 없습니다';
    return '';
  };
  PW.cancelPay = function (orderId, chargeId, actor, memo) {
    var o = PW.order(orderId), ch = o && o.charges.filter(function (c) { return c.id === chargeId; })[0], m = o && PW.member(o.memberId);
    if (!ch || ch.state !== 'PAID') return { ok: false, why: '결제된 비용만 취소할 수 있습니다' };
    var blk = PW.payCancelBlock(o, ch); if (blk) return { ok: false, why: blk };
    var back0 = Math.max(0, ch.amount - (ch.refunded || 0));   // 구매대행 상품취소로 이미 돌려준 몫(refunded)은 빼고 돌려줌
    if (back0 > 0) ledger(m, 'REFUND', back0, o.id, '결제 취소 · ' + PW.CHARGE_TYPE[ch.type]);
    voidPayments(ch.id, actor, memo || '결제 취소');
    if (ch.refunded) { ch.amount = back0; delete ch.refunded; refreshFees(o); }
    ch.state = 'WAIT'; ch.method = ''; ch.paidAt = ''; delete ch.depositor; delete ch.via;
    if (o.status === 'CANCEL') {   // 4차 q3 표1-2: 신청취소 주문은 낼 돈이 되살아나지 않게 청구까지 함께 취소(기록은 o.voidCharges 에 남김)
      o.charges = o.charges.filter(function (c) { return c !== ch; }); ch.state = 'VOID'; ch.voidAt = PW.now(); (o.voidCharges = o.voidCharges || []).push(ch); refreshFees(o);
      log(o, actor || '관리자', PW.CHARGE_TYPE[ch.type] + ' ' + PW.won(back0) + ' 결제 취소 → 예치금으로 돌려줌 · 신청취소 주문이라 청구도 함께 취소' + (memo ? ' · ' + memo : ''));
      PW.save(); return { ok: true, amount: back0, removed: true };
    }
    log(o, actor || '관리자', PW.CHARGE_TYPE[ch.type] + ' ' + PW.won(back0) + ' 결제 취소 → 예치금으로 돌려줌' + (memo ? ' · ' + memo : ''));
    var back = { PAID: 'PAY_WAIT', HOLD: ch.type === 'SHIP' ? 'PAY_WAIT' : '', EXTRA_PAID: 'EXTRA_WAIT', BUY_PAID: 'BUY_PAY_WAIT', RET_PAID: 'RET_PAY_WAIT' }[o.status];
    if (back) PW.setStatus(o.id, back, actor || '관리자', { system: true, noSave: true, notify: false });
    PW.save(); return { ok: true };
  };
  /* 오류 입고: 상품 줄을 오류로 표시하고 주문을 오류입고로. q: {reason, memo, photos, worker} */
  PW.markError = function (orderId, itemIdx, q) {
    var o = PW.order(orderId), it = o && o.items[itemIdx]; q = q || {};
    if (!it) return { ok: false, why: '상품 없음' };
    it.state = 'ERR'; it.errReason = q.reason || ''; it.errMemo = q.memo || ''; if (q.photos && q.photos.length) it.errPhotos = q.photos;
    log(o, q.worker || '관리자', '오류 표시: ' + it.name + ' — ' + (q.reason || '') + (q.memo ? ' · ' + q.memo : ''));
    // 아름: 관리자 화면의 오류 표시는 상품 단위. 작업자 모바일(q.moveOrder)은 아름 12/6 실측대로 주문도 오류입고로 옮김(입고 단계에서만)
    if (q.moveOrder && ['REQ', 'TEMP', 'NOT_ARRIVED', 'BUY_DONE', 'IN_PROG', 'IN_DONE', 'ERR_IGN'].indexOf(o.status) >= 0) PW.setStatus(o.id, 'ERR_IN', q.worker || '관리자', { system: true, noSave: true, memo: q.reason });
    else {
      if (['REQ', 'TEMP', 'NOT_ARRIVED', 'BUY_DONE'].indexOf(o.status) >= 0) PW.setStatus(o.id, 'IN_PROG', q.worker || '관리자', { system: true, noSave: true, notify: false });
      if (o.status === 'IN_DONE') PW.setStatus(o.id, 'IN_PROG', q.worker || '관리자', { system: true, noSave: true, notify: false });   // 오류 상품이 있으면 입고완료가 아님
      if (o.status !== 'ERR_IN' && q.notify !== false) notify(o, 'ERR_IN', { memo: q.reason || '', item: it.name || it.nameEn || '' });
    }
    PW.save(); return { ok: true };
  };
  /* 오류 풀기: ignore=true 면 회원 뜻대로 그대로 진행(오류무시), 아니면 해결됨 */
  PW.resolveError = function (orderId, actor, memo, ignore) {
    var o = PW.order(orderId); if (!o) return { ok: false, why: '주문 없음' };
    o.items.forEach(function (i) { if (i.state === 'ERR') { i.state = 'ARRIVED'; i.arrivedAt = i.arrivedAt || PW.now(); i.errResolved = ignore ? '그대로 진행' : '해결'; } });
    var all = o.items.every(function (x) { return x.state === 'ARRIVED' || x.state === 'DISCARD'; });
    return PW.setStatus(o.id, all ? 'IN_DONE' : 'IN_PROG', actor || '관리자', { system: true, notify: false, memo: (ignore ? '오류 무시하고 진행' : '오류 해결') + (memo ? ' · ' + memo : '') });
  };
  /* 출고완료 30일후 묶음(아름 35번 상태). 주문 상태값은 그대로 출고완료이고 archived:true 만 붙는다.
     PW.archiveShipped(days, actor) : [출고완료1개월이동] 단추 — 출고완료 뒤 days(기본 30)일 지난 주문을 옮김 → {ok, count, ids}
     PW.isArchived(o)               : 그 묶음에 들어간 주문인지
     PW.isOld(o)                    : 기본 목록에서 빼는 주문 = 옮긴 주문 + 출고(추가비용 결제완료 포함) 뒤 HIDE_DAYS(30)일 지난 주문.
                                      신청취소·반품완료는 숨기지 않는다(아름과 같게). 검색어가 있을 때는 화면이 숨김을 풀어 찾는다 */
  PW.HIDE_DAYS = 30;
  function daysSince(at) { return at ? (Date.now() - new Date(String(at).replace(' ', 'T')).getTime()) / 864e5 : 0; }
  PW.isArchived = function (o) { return !!(o && o.archived); };
  PW.isOld = function (o) {
    if (!o) return false;
    if (o.archived) return true;
    if (['OUT_DONE', 'EXTRA_PAID'].indexOf(o.status) < 0) return false;
    return daysSince(o.shippedAt || o.updated || o.created) > PW.HIDE_DAYS;
  };
  PW.archiveShipped = function (days, actor) {
    days = days == null || days === '' ? 30 : +days; var ids = [];
    PW.db.orders.forEach(function (o) {
      if (o.status !== 'OUT_DONE' || o.archived || !(daysSince(o.shippedAt || o.updated) > days)) return;
      o.archived = true; o.archivedAt = PW.now(); ids.push(o.id);
      o.log = o.log || []; o.log.push({ at: PW.now(), actor: actor || '관리자', text: '출고완료 → 출고완료 30일후 이동' });   // updated 는 건드리지 않음(목록 순서 유지)
    });
    if (ids.length) PW.save();
    return { ok: true, count: ids.length, ids: ids };
  };
  PW.activeOrders = function () { return PW.db.orders.filter(function (o) { return !PW.isOld(o); }); };

  /* 결제. p: {method:'deposit'|'bank'|'card', actor, chargeId 또는 chargeIds[](없으면 미결제 전부), depositor} */
  PW.payIds = function (p) { p = p || {}; return p.chargeIds && p.chargeIds.length ? p.chargeIds : p.chargeId ? [p.chargeId] : null; };
  PW.pay = function (orderId, p) {
    var o = PW.order(orderId), m = o && PW.member(o.memberId); p = p || {};
    if (!o) return { ok: false, why: '주문 없음' };
    var ids = PW.payIds(p), list = PW.openCharges(o).filter(function (c) { return !ids || ids.indexOf(c.id) >= 0; });
    var sum = list.reduce(function (s, c) { return s + c.amount; }, 0);
    if (!list.length) return { ok: false, why: '결제할 비용이 없습니다' };
    var method = p.method || 'deposit';
    var what = list.map(function (c) { return PW.CHARGE_TYPE[c.type]; }).join('·');
    if (method === 'deposit') { if (m.balance < sum) return { ok: false, why: '예치금이 ' + PW.won(sum - m.balance) + ' 모자랍니다' }; ledger(m, 'USE', -sum, o.id, what); }
    else if (method === 'bank') { ledger(m, 'CHARGE', sum, o.id, '무통장 받음 처리' + (p.depositor ? ' (' + p.depositor + ')' : '')); ledger(m, 'USE', -sum, o.id, what); }
    list.forEach(function (c) { c.state = 'PAID'; c.method = method; c.paidAt = PW.now(); PW.db.payments.push({ id: uid('p'), at: PW.now(), memberId: m.id, orderId: o.id, chargeId: c.id, type: c.type, method: method, amount: c.amount }); });
    log(o, p.actor || '회원', '결제 ' + PW.won(sum) + ' (' + (p.actor === '입금 확인' ? '무통장입금' : ({ deposit: '예치금', bank: '무통장', card: '카드' })[method]) + ')');   // 입금 신청 확인으로 낸 결제는 고객 진행 기록에 무통장입금으로(4차 q8 표1-8)
    var to = { PAY_WAIT: 'PAID', EXTRA_WAIT: 'EXTRA_PAID', BUY_PAY_WAIT: 'BUY_PAID', RET_PAY_WAIT: 'RET_PAID' }[o.status];
    if (to && !PW.openCharges(o).length) PW.setStatus(o.id, to, p.actor || '회원', { system: true, noSave: true, amount: sum });
    if (method === 'bank') closeDeposit(o); else looseDeposit(o);
    PW.save(); return { ok: true, amount: sum };
  };
  /* 예치금 장부: kind CHARGE 충전 / USE 사용 / REFUND 환불 / ADJ 관리자 조정 */
  function ledger(m, kind, amount, orderId, memo) {
    m.balance += amount;
    PW.db.ledger.push({ id: uid('l'), at: PW.now(), memberId: m.id, kind: kind, amount: amount, balance: m.balance, orderId: orderId || null, memo: memo || '' });
  }
  PW.adjustDeposit = function (memberId, amount, memo, kind) { var m = PW.member(memberId); if (!m) return; amount = +amount; if (!Number.isInteger(amount) || !amount) return { ok: false, why: '금액은 0 이 아닌 정수로 적어 주십시오' };   /* 9차(s2): 문자·소수 거부 */ if (amount < 0 && (+m.balance || 0) + amount < 0) return { ok: false, why: '예치금이 ' + PW.won(-((+m.balance || 0) + amount)) + ' 모자랍니다' };   /* 9차(s8): 동시에 빼도 0 아래로 내려가지 않게 */ ledger(m, kind || 'ADJ', amount, null, memo); PW.save(); };
  /* 무통장 충전 신청 → 관리자가 입금 확인 */
  /* opt: {chargeIds[] 이 입금으로 낼 비용 건(없으면 걸린 주문의 미결제 전부), payDate 입금(예정)일, bankId 입금 계좌(settings.banks 의 id)} */
  /* 4차(GPT 치명): 걸 주문·비용 건이 신청 회원의 것이 아니면 만들지 않고 {ok:false, why} 를 돌려준다(신청 객체가 아님 — id 가 없음) */
  PW.requestDeposit = function (memberId, amount, depositor, orderIds, opt) {
    opt = opt || {};
    if (!PW.member(memberId)) return { ok: false, why: '회원이 없습니다' };
    var own = PW.depositOwnerCheck(memberId, orderIds, opt.chargeIds); if (!own.ok) return own;
    var r = { id: uid('d'), at: PW.now(), memberId: memberId, amount: Math.round(+amount || 0), depositor: depositor || (PW.member(memberId) || {}).name, state: 'WAIT', doneAt: '', orderIds: (orderIds || []).slice(),
      chargeIds: (opt.chargeIds || []).slice(), payDate: opt.payDate || '', bankId: opt.bankId || '' };
    PW.db.depositReqs.push(r); PW.save(); return r;
  };
  /* 입금 신청 취소. 혼합 결제(예치금 일부 + 무통장)의 무통장 신청을 취소하면 그 비용에 먼저 쓴 예치금을 바로 돌려준다(아름: 결제 건이 사라지고 예치금 즉시 환급 — 4차 q8 표1-9).
     돌려준 금액은 신청의 refundedPart, 장부는 REFUND 「서비스 무통장 결제취소」, 일부 결제 기록은 취소 줄로 남는다. 돌려줌 true/false(예전 그대로) */
  PW.cancelDeposit = function (reqId, actor) {
    var r = PW.db.depositReqs.filter(function (x) { return x.id === reqId; })[0]; if (!r || r.state !== 'WAIT') return false;
    r.state = 'CANCEL'; r.doneAt = PW.now(); var back = 0;
    (r.chargeIds || []).forEach(function (cid) {
      if (PW.db.depositReqs.some(function (x) { return x !== r && x.state === 'WAIT' && (x.chargeIds || []).indexOf(cid) >= 0; })) return;   // 같은 비용에 다른 대기 신청이 남아 있으면 그대로
      (r.orderIds || []).forEach(function (oid) {
        var o = PW.order(oid), ch = o && o.charges.filter(function (c) { return c.id === cid && c.state === 'WAIT' && c.paidPart > 0; })[0], m = o && PW.member(o.memberId);
        if (!ch || !m) return;
        var part = ch.paidPart; ledger(m, 'REFUND', part, o.id, '서비스 무통장 결제취소 · 먼저 낸 예치금 환급'); voidPayments(ch.id, actor || '회원', '무통장입금 취소'); ch.paidPart = 0; delete ch.mixed; back += part;
        log(o, actor || '회원', '무통장입금 신청 취소 · 먼저 낸 예치금 ' + PW.won(part) + ' 환급');
      });
    });
    if (back) r.refundedPart = back;
    PW.save(); return true;
  };
  /* 9차(s1): 관리자 예치금신청내역 [삭제] — 대기 신청이면 취소(먼저 낸 예치금 환급) 뒤 목록에서 지우고 고객에게 쪽지. 입금 확인이 끝난 신청은 지우지 않음(장부와 맞춤) */
  PW.deleteDepositReq = function (reqId, actor) {
    var r = PW.db.depositReqs.filter(function (x) { return x.id === reqId; })[0]; if (!r) return { ok: false, why: '이미 지워진 신청입니다' };
    if (r.state === 'DONE') return { ok: false, why: '입금 확인이 끝난 신청은 지울 수 없습니다' };
    if (r.state === 'WAIT') PW.cancelDeposit(r.id, actor || '관리자');
    PW.db.depositReqs = PW.db.depositReqs.filter(function (x) { return x.id !== reqId; });
    var ods = r.orderIds || [];
    if (PW.sendNote) PW.sendNote(r.memberId, '예치금 입금 신청이 삭제되었습니다', PW.won(r.amount) + ' 입금 신청을 삭제했습니다.' + (ods.length ? ' 걸린 주문 ' + ods.join(', ') + ' 은(는) 결제대기로 남아 있습니다. 다시 결제해 주십시오.' : ''), actor || '관리자');
    PW.save(); return { ok: true, orders: ods.length };
  };
  /* 1:1 문의 답변 (회원 inquiries[{id,at,cat,title,text,answer,answeredAt}]) */
  PW.answerInquiry = function (memberId, inqId, text) { var m = PW.member(memberId), q = m && (m.inquiries || []).filter(function (x) { return x.id === inqId; })[0]; if (!q) return false; q.answer = text; q.answeredAt = PW.now(); q.cmSeen = (q.comments || []).filter(function (c) { return c && c.from !== 'admin'; }).length; PW.save(); return true; };
  PW.openInquiries = function () { var out = []; PW.db.members.forEach(function (m) { (m.inquiries || []).forEach(function (q) { if (!q.answer || (PW.inquiryNewComments && PW.inquiryNewComments(q) > 0)) out.push({ member: m, q: q }); }); }); return out; };   // 6차: 답변 뒤 고객 댓글이 달린 문의도 열린 문의
  /* 입금 신청에 건 주문·비용 건이 모두 그 회원 것인지 → {ok, why, orderId}. 없는(지워진) 주문은 통과시키고 확인 때 충전으로만 처리된다 */
  PW.depositOwnerCheck = function (memberId, orderIds, chargeIds) {
    var list = (orderIds || []).map(PW.order).filter(Boolean), bad = list.filter(function (o) { return o.memberId !== memberId; })[0];
    if (bad) return { ok: false, orderId: bad.id, why: '다른 회원의 주문(' + bad.id + ')은 이 입금 신청에 걸 수 없습니다' };
    var stray = (chargeIds || []).filter(function (cid) { return !list.some(function (o) { return (o.charges || []).some(function (c) { return c.id === cid; }); }) && PW.db.orders.some(function (o) { return (o.charges || []).some(function (c) { return c.id === cid; }); }); })[0];
    if (stray) return { ok: false, why: '입금 신청에 건 주문의 비용이 아닌 건이 섞여 있습니다' };
    return { ok: true };
  };
  /* 입금 확인. 거부되면 false, 까닭은 PW.confirmDeposit.why (4차: 신청 회원과 걸린 주문의 회원이 다르면 돈을 움직이기 전에 거부) */
  PW.confirmDeposit = function (reqId, actor) {
    PW.confirmDeposit.why = '';
    var r = PW.db.depositReqs.filter(function (x) { return x.id === reqId; })[0]; if (!r || r.state !== 'WAIT') { PW.confirmDeposit.why = '입금 확인을 기다리는 신청이 아닙니다'; return false; }
    if (!PW.member(r.memberId)) { PW.confirmDeposit.why = '신청 회원을 찾지 못했습니다'; return false; }
    var own = PW.depositOwnerCheck(r.memberId, r.orderIds, r.chargeIds); if (!own.ok) { PW.confirmDeposit.why = own.why + ' — 입금 확인을 하지 않았습니다. 신청을 취소하고 다시 받아 주십시오'; return false; }
    // 걸린 주문에 아직 낼 비용이 있는지 다시 확인: 없으면 그 주문은 풀고 충전으로만 처리
    var ids = r.chargeIds && r.chargeIds.length ? r.chargeIds : null, keep = [], drop = [];
    (r.orderIds || []).forEach(function (id) {
      var o = PW.order(id), open = o ? PW.openCharges(o).filter(function (c) { return !ids || ids.indexOf(c.id) >= 0; }) : [];
      (open.length ? keep : drop).push(id);
    });
    if (drop.length) { r.orderIds = keep; r.droppedOrderIds = drop; }
    r.state = 'DONE'; r.doneAt = PW.now(); ledger(PW.member(r.memberId), 'CHARGE', r.amount, null, '무통장 입금 확인 (' + (actor || '관리자') + ')' + (drop.length ? ' · ' + drop.join(', ') + ' 은 낼 비용이 없어 충전으로만 처리' : ''));
    // 예치금이 들어오면 자동결제 주문을 오래된 것부터 결제
    PW.save();
    keep.forEach(function (id) { // 이 입금으로 결제하겠다고 건 주문부터. 비용 건을 골라 건 신청(chargeIds)은 그 비용만
      var o = PW.order(id), p = { method: 'deposit', actor: '입금 확인' };
      if (ids) p.chargeIds = ids.filter(function (cid) { return o.charges.some(function (c) { return c.id === cid && c.state === 'WAIT'; }); });
      PW.pay(id, p);
    });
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
    var no = String(q.krTracking || '').trim();
    if (no) { var used = PW.krTrackingUsed(no, o.id); if (used) return { ok: false, why: '다른 주문(' + used + ')에 이미 있는 운송장번호입니다' }; }
    if (!no && !o.krTracking) return { ok: false, why: '국내 운송장 번호가 없습니다. 운송장번호를 넣어야 출고대기로 넘어갑니다' };
    if (no && no !== o.krTracking) { o.krTracking = no; o.krCarrier = q.krCarrier || o.krCarrier || PW.KR_CARRIERS[0]; log(o, q.worker || '작업자', '국내 운송장 ' + o.krCarrier + ' ' + o.krTracking); }
    else if (no && q.krCarrier) o.krCarrier = q.krCarrier;
    var r = o.status === 'PAID' ? PW.setStatus(o.id, 'OUT_READY', q.worker || '작업자', { noSave: true, notify: false }) : { ok: true };
    PW.save(); return r;
  };
  /* 국내 운송장 번호(대표·서브·화물)가 다른 주문에 이미 있으면 그 주문번호, 없으면 '' */
  function krNos(o) { return [o.krTracking].concat((o.subTrackings || []).map(function (x) { return x && x.no ? x.no : x; }), (o.cargoTrackings || []).map(function (x) { return x && x.no ? x.no : x; })).filter(Boolean).map(PW.norm); }
  PW.krTrackingUsed = function (no, exceptOrderId) {
    var n = PW.norm(no), hit = ''; if (!n) return '';
    PW.db.orders.some(function (o) { if (o.id !== exceptOrderId && krNos(o).indexOf(n) >= 0) { hit = o.id; return true; } return false; });
    return hit;
  };
  /* 국내 운송장번호·출고일자를 넣을 수 있는 주문인지(운송장등록 팝업·운송장 업로드·모바일이 같은 기준을 쓰게 한 곳에 둠). PW.canKr(주문, 'no'|'date') → {ok, why}
     · 'no'  운송장번호: 결제 전 주문에도 넣을 수 있다(접수 때 미리 배정하므로). 신청취소·재고 주문·반품 주문에는 못 넣는다
     · 'date' 출고일자: 결제완료 뒤(결제완료·출고대기·출고보류·출고완료·추가비용 결제대기/완료) 주문에만 */
  PW.canKr = function (o, what) {
    if (!o) return { ok: false, why: '주문 없음' };
    if (o.status === 'CANCEL') return { ok: false, why: '신청취소 주문에는 운송장번호·출고일자를 넣을 수 없습니다' };
    if (o.type === 'stock' || o.type === 'return') return { ok: false, why: (o.type === 'stock' ? '재고' : '반품') + ' 주문에는 국내 운송장번호·출고일자를 넣지 않습니다' };
    if (what === 'date' && ['PAID', 'OUT_READY', 'HOLD', 'OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID'].indexOf(o.status) < 0) return { ok: false, why: '출고일자는 결제완료 뒤 주문에만 넣을 수 있습니다 (' + PW.STATUS(o.status) + ')' };
    return { ok: true };
  };
  /* 출고일자 넣기·지우기(운송장등록 팝업·운송장 업로드 공용). date 'YYYY-MM-DD' 또는 ''(지움) → {ok, why, same}. 출고완료 주문이면 출고 시각(shippedAt)의 날짜도 맞춘다 */
  PW.setReleaseDate = function (orderId, date, actor) {
    var o = PW.order(orderId); if (!o) return { ok: false, why: '주문 없음' };
    date = String(date || '').trim(); var before = o.releaseDate || '';
    if (date === before) return { ok: true, same: true };
    if (date) { if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, why: '출고일자를 날짜(YYYY-MM-DD)로 적어 주십시오' }; var ck = PW.canKr(o, 'date'); if (!ck.ok) return ck; }
    o.releaseDate = date; if (date && o.shippedAt) o.shippedAt = date + o.shippedAt.slice(10);
    log(o, actor || '관리자', '출고일자 ' + (before || '없음') + ' → ' + (date || '없음')); PW.save(); return { ok: true };
  };
  /* 국내 운송장 넣기. 결제 전 주문에도 넣을 수 있다(접수 때 미리 배정). 다른 주문에 있는 번호·같은 주문의 서브/화물 번호는 거부(false, 까닭 PW.setKrTracking.why). 값이 같으면 기록을 남기지 않는다 */
  PW.setKrTracking = function (orderId, carrier, no, actor) {
    var o = PW.order(orderId); PW.setKrTracking.why = ''; if (!o) { PW.setKrTracking.why = '주문 없음'; return false; }
    no = String(no == null ? '' : no).trim();
    if (no && no !== o.krTracking) { var ck = PW.canKr(o, 'no'); if (!ck.ok) { PW.setKrTracking.why = ck.why; return false; } }
    if (no) {
      var used = PW.krTrackingUsed(no, o.id); if (used) { PW.setKrTracking.why = '다른 주문(' + used + ')에 이미 있는 운송장번호입니다'; return false; }
      var own = (o.subTrackings || []).concat(o.cargoTrackings || []).map(function (x) { return PW.norm(x && x.no ? x.no : x); });
      if (own.indexOf(PW.norm(no)) >= 0) { PW.setKrTracking.why = '이 주문의 서브·화물 운송장번호와 같은 번호입니다'; return false; }
    }
    if (o.krCarrier === carrier && o.krTracking === no) return true;
    var before = (o.krCarrier ? o.krCarrier + ' ' : '') + (o.krTracking || '없음');
    o.krCarrier = carrier; o.krTracking = no; log(o, actor || '관리자', '운송장번호 등록 / 운송장번호 : ' + before + ' → ' + (carrier ? carrier + ' ' : '') + (no || '없음')); PW.save(); return true;   // 아름 주문로그 꼴(요청 u2)
  };
  /* 서브 운송장(박스가 여럿일 때 2번째 박스부터의 국내 운송장) 넣기 → {ok, why}. 같은 번호 두 번·대표 번호와 같은 번호·다른 주문에 있는 번호는 거부 */
  PW.setKrSubTrackings = function (orderId, list, actor) {
    var o = PW.order(orderId); if (!o) return { ok: false, why: '주문 없음' };
    var seen = {}, out = [], bad = '';
    (list || []).forEach(function (t) {
      t = String(t == null ? '' : t).trim(); var n = PW.norm(t); if (!n) return;
      if (seen[n]) { bad = bad || '같은 서브 운송장번호를 두 번 넣었습니다: ' + t; return; } seen[n] = 1;
      if (n === PW.norm(o.krTracking)) { bad = bad || '대표 운송장번호와 같은 번호는 넣을 수 없습니다: ' + t; return; }
      if ((o.cargoTrackings || []).some(function (x) { return PW.norm(x && x.no ? x.no : x) === n; })) { bad = bad || '이 주문의 화물 운송장번호와 같은 번호입니다: ' + t; return; }
      var used = PW.krTrackingUsed(t, o.id); if (used) { bad = bad || '다른 주문(' + used + ')에 이미 있는 운송장번호입니다: ' + t; return; }
      out.push(t);
    });
    if (bad) return { ok: false, why: bad };
    var before = (o.subTrackings || []).join(', '); if (before === out.join(', ')) return { ok: true, same: true };
    o.subTrackings = out; log(o, actor || '관리자', '서브 운송장번호 ' + (before || '없음') + ' → ' + (out.join(', ') || '없음')); PW.save(); return { ok: true };
  };
  /* 국내 운송장번호를 이 주문에 써도 되는지. kind: 'main' 대표 | 'sub' 서브 | 'cargo' 화물 → {ok, why}
     다른 주문의 대표·서브·화물 번호, 이 주문의 다른 칸에 이미 있는 번호는 거부 */
  PW.checkKrNo = function (orderId, no, kind) {
    var o = PW.order(orderId), n = PW.norm(no); kind = kind || 'main';
    if (!o) return { ok: false, why: '주문 없음' }; if (!n) return { ok: true };
    var used = PW.krTrackingUsed(no, o.id); if (used) return { ok: false, why: '다른 주문(' + used + ')에 이미 있는 운송장번호입니다 (' + no + ')', orderId: used };
    function has(list) { return (list || []).some(function (x) { return PW.norm(x && x.no ? x.no : x) === n; }); }
    if (kind !== 'main' && PW.norm(o.krTracking) === n) return { ok: false, why: '이 주문의 대표 운송장번호와 같은 번호입니다 (' + no + ')' };
    if (kind !== 'sub' && has(o.subTrackings)) return { ok: false, why: '이 주문의 서브 운송장번호와 같은 번호입니다 (' + no + ')' };
    if (kind !== 'cargo' && has(o.cargoTrackings)) return { ok: false, why: '이 주문의 화물 운송장번호와 같은 번호입니다 (' + no + ')' };
    return { ok: true };
  };
  PW.setKrSubs = function (orderId, list, actor) { return PW.setKrSubTrackings(orderId, list, actor); };
  /* 화물 운송장(택배사 하나 + 번호 여러 개) 저장 → {ok, why}. opt: {fare 운임, date 출고일} */
  PW.setCargoTrackings = function (orderId, carrier, list, actor, opt) {
    var o = PW.order(orderId); opt = opt || {}; if (!o) return { ok: false, why: '주문 없음' };
    var seen = {}, out = [], bad = '';
    (list || []).forEach(function (t) {
      t = String(t == null ? '' : t).trim(); var n = PW.norm(t); if (!n) return;
      if (seen[n]) { bad = bad || '같은 화물 운송장번호를 두 번 넣었습니다: ' + t; return; } seen[n] = 1;
      var c = PW.checkKrNo(o.id, t, 'cargo'); if (!c.ok) { bad = bad || c.why; return; }
      out.push(t);
    });
    if (bad) return { ok: false, why: bad };
    var before = (o.cargoTrackings || []).join(', '), bc = o.cargoCarrier || '';
    o.cargoTrackings = out; o.cargoCarrier = out.length ? (carrier || bc || '') : '';
    if (opt.fare != null) o.cargoFare = +opt.fare || 0; if (opt.date != null) o.cargoDate = opt.date;
    if (before !== out.join(', ') || bc !== o.cargoCarrier) log(o, actor || '관리자', '화물 운송장번호 ' + (before ? (bc ? bc + ' ' : '') + before : '없음') + ' → ' + (out.length ? (o.cargoCarrier ? o.cargoCarrier + ' ' : '') + out.join(', ') : '없음'));
    PW.save(); return { ok: true, count: out.length };
  };
  /* 실사 사진 붙이기. target: {tracking} 입고 기록(없으면 노데이터, 그것도 없으면 그 송장의 상품) | {orderId, idx} 상품 | {nodataId} → {ok, where, count} */
  PW.addPhotos = function (target, photos, worker) {
    target = target || {}; photos = (photos || []).filter(Boolean); if (!photos.length) return { ok: false, why: '붙일 사진이 없습니다' };
    var db = PW.db, n = PW.norm(target.tracking || ''), where = '', o = null, trk = target.tracking || '';
    var p = n ? db.packages.filter(function (x) { return PW.norm(x.tracking) === n; })[0] : null;
    var nd = target.nodataId ? db.nodata.filter(function (x) { return x.id === target.nodataId; })[0] : (!p && n ? db.nodata.filter(function (x) { return PW.norm(x.tracking) === n; })[0] : null);
    var hit = target.orderId ? (function () { var x = PW.order(target.orderId); return x && x.items[+target.idx || 0] ? { order: x, item: x.items[+target.idx || 0] } : null; })() : (n ? PW.findByTracking(trk) : null);
    if (p) { p.photos = (p.photos || []).concat(photos); p.photoFixedAt = PW.now(); if (!p.worker) p.worker = worker || ''; where = 'package'; o = p.orderId ? PW.order(p.orderId) : null; }
    else if (nd) { nd.photos = (nd.photos || []).concat(photos); where = 'nodata'; }
    else if (hit) { hit.item.photos = (hit.item.photos || []).concat(photos); where = 'item'; o = hit.order; trk = trk || hit.item.tracking || ''; }
    else return { ok: false, why: '사진을 붙일 입고 기록이나 상품을 찾지 못했습니다' + (trk ? ' (' + trk + ')' : '') };
    if (o) log(o, worker || '작업자', '실사 이미지 등록 / 트래킹번호 : ' + (trk || '') + ' / ' + photos.length + '장');
    PW.save(); return { ok: true, where: where, count: photos.length, orderId: o ? o.id : '' };
  };
  /* 착불비(위안) 고치기: 주문 전체 착불비를 첫 상품 줄에 둔다(운임 청구에 자동으로 붙음). 배송비가 결제된 뒤에는 거부 */
  PW.setCod = function (orderId, cny, actor) {
    var o = PW.order(orderId); if (!o) return { ok: false, why: '주문 없음' };
    cny = Math.max(0, Math.round((+cny || 0) * 100) / 100);
    var before = o.items.reduce(function (s, i) { return s + (+i.cod || 0); }, 0); if (before === cny) return { ok: true, same: true };
    if (PW.shipChargeBlock(o)) return { ok: false, why: '배송비가 결제된 주문은 착불비를 고칠 수 없습니다' };
    o.items.forEach(function (it, i) { it.cod = i ? 0 : cny; });
    log(o, actor || '관리자', '착불비 수정 / ¥' + before + ' → ¥' + cny); PW.save(); return { ok: true, before: before, cod: cny };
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
  var MERGEABLE = ['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'NOT_ARRIVED', 'ERR_IN'];   // 나눔, 그리고 관리자가 강제(opt.force)로 묶을 때의 범위
  PW.MERGE_STATES = ['REQ', 'IN_PROG'];   // 묶음(합배송)은 접수신청·입고처리중 주문끼리만(아름 실측: 입고완료 뒤에는 묶음 불가)
  /* 묶음: 같은 회원·같은 센터·같은 운송방식 주문 여러 개 → 새 주문 1개 */
  /* 받는 사람(이름·전화·주소·통관부호)과 받을 곳(dest 종류·센터·입고예약)이 모두 같은지 */
  function rcvKey(o) { var r = o.receiver || {}; return [r.nameKo, PW.norm(r.phone), r.zip, r.addr, r.pccc, r.bizNo].map(function (x) { return String(x == null ? '' : x).trim(); }).join('|'); }
  function destKey(o) { var d = o.dest; if (!d || !d.type || d.type === 'HOME') return 'HOME'; return [d.type, d.centerName, d.bookingDate, d.bookingNo].map(function (x) { return String(x == null ? '' : x).trim(); }).join('|'); }
  PW.sameDelivery = function (list) { return list.every(function (o) { return rcvKey(o) === rcvKey(list[0]) && destKey(o) === destKey(list[0]); }); };
  /* opt.receiverFrom: 받는 사람·받을 곳이 서로 다를 때 어느 주문 것을 쓸지(관리자가 고름). 없으면 다른 주문끼리는 묶지 않는다 */
  PW.mergeOrders = function (ids, actor, opt) {
    var list = ids.map(PW.order).filter(Boolean); opt = opt || {};
    if (list.length < 2) return { ok: false, why: '두 건 이상 골라 주십시오' };
    var a = list[0];
    if (list.some(function (o) { return o.memberId !== a.memberId || o.centerId !== a.centerId || o.methodId !== a.methodId; })) return { ok: false, why: '같은 회원·센터·운송방식만 묶을 수 있습니다' };
    if (list.some(function (o) { return o.charges.length; }) || list.some(function (o) { return MERGEABLE.indexOf(o.status) < 0; })) return { ok: false, why: '원본 주문정보가 묶음 가능한 상태가 아닙니다 (비용 청구 전, 입고완료까지의 주문만)' };
    if (!opt.force && list.some(function (o) { return PW.MERGE_STATES.indexOf(o.status) < 0; })) return { ok: false, why: '원본 주문정보가 묶음 가능한 상태가 아닙니다. 접수신청·입고처리중 주문끼리만 묶을 수 있습니다' };
    var from = opt.receiverFrom ? list.filter(function (o) { return o.id === opt.receiverFrom; })[0] : null;
    if (!PW.sameDelivery(list) && !from) return { ok: false, why: '받는 사람 또는 받을 곳이 다른 주문은 묶을 수 없습니다' };
    from = from || a;
    var items = []; list.forEach(function (o) { items = items.concat(clone(o.items)); });
    var id = PW.createOrder({ type: a.type, memberId: a.memberId, centerId: a.centerId, methodId: a.methodId, receiver: clone(from.receiver), items: items, dest: from.dest ? clone(from.dest) : null, noStockSync: true,
      addons: unionAddons(list), centerMemo: list.map(function (o) { return o.centerMemo; }).filter(Boolean).join(' / '), autoPay: a.autoPay, actor: actor || '관리자' }, true);
    var n = PW.order(id); n.prevOrderIds = ids.slice();
    n.rack = from.rack || a.rack || (list.filter(function (o) { return o.rack; })[0] || {}).rack || (n.items.filter(function (i) { return i.rack && i.state === 'ARRIVED'; })[0] || {}).rack || '';   // 묶인 주문 가운데 이미 랙에 든 것이 있으면 그 랙을 이어 씀(4차 q4 표1-4)
    var tax = (from.taxInvoice && from.taxInvoice.req ? from : list.filter(function (o) { return o.taxInvoice && o.taxInvoice.req; })[0] || from).taxInvoice;
    if (tax) n.taxInvoice = clone(tax);
    var cus = from.customs || (list.filter(function (o) { return o.customs; })[0] || {}).customs; if (cus) n.customs = clone(cus);
    if (from.customsType) n.customsType = from.customsType;
    carryOver(list, n, from);
    var all = n.items.every(function (x) { return x.state === 'ARRIVED'; }), some = n.items.some(function (x) { return x.state === 'ARRIVED'; });
    n.status = all ? 'IN_DONE' : some ? 'IN_PROG' : 'REQ';
    log(n, actor || '관리자', '주문신청(묶음신청) / 원본 주문번호 : ' + ids.join(', ') + ' / 묶음 주문번호 : ' + id + ' / 운송장번호 : ' + (n.krTracking || '없음'));
    PW.db.packages.forEach(function (p) { if (ids.indexOf(p.orderId) >= 0) p.orderId = id; });
    PW.db.orders = PW.db.orders.filter(function (o) { return ids.indexOf(o.id) < 0; });
    PW.db.merged = (PW.db.merged || []).concat(list.map(function (o) { o.mergedInto = id; return o; }));
    PW.save(); return { ok: true, id: id };
  };
  /* 묶은 주문의 부가서비스는 합집합(아름). 수량이 있는 항목은 더한다 */
  function unionAddons(list) {
    var out = [];
    list.forEach(function (o) { (o.addons || []).forEach(function (x) {
      var code = x.code || x, hit = out.filter(function (y) { return y.code === code; })[0];
      if (!hit) out.push(typeof x === 'object' ? clone(x) : { code: code }); else if (x.qty) hit.qty = (+hit.qty || 0) + (+x.qty || 0);
    }); });
    return out;
  }
  /* 묶을 때 옛 주문에 달려 있던 것을 새 주문으로: 주문 문의·알림·노데이터 연결·화물 운송장·서브 운송장·사진·관리자 메모·박스 수.
     대표 운송장은 새 주문에 새로 배정된 번호를 쓰고(아름: 묶으면 새 운송장), 배정이 없을 때만 받는 사람을 따온 주문(from)의 번호를 이어 쓴다 */
  function carryOver(list, n, from) {
    var ids = list.map(function (o) { return o.id; }), db = PW.db;
    function uniq(arr) { var seen = {}; return arr.filter(function (x) { var k = PW.norm(x && x.no ? x.no : x); if (!k || seen[k]) return false; seen[k] = 1; return true; }); }
    db.chats.forEach(function (c) { if (ids.indexOf(c.orderId) >= 0) { c.prevOrderId = c.prevOrderId || c.orderId; c.orderId = n.id; } });
    (db.notices || []).forEach(function (x) { if (ids.indexOf(x.orderId) >= 0) { x.prevOrderId = x.prevOrderId || x.orderId; x.orderId = n.id; } });
    db.nodata.forEach(function (x) { if (ids.indexOf(x.orderId) >= 0) x.orderId = n.id; if (x.claim && ids.indexOf(x.claim.orderId) >= 0) x.claim.orderId = n.id; });
    var keepKr = from.krTracking ? from : list.filter(function (o) { return o.krTracking; })[0];
    if (keepKr && !n.krTracking) { n.krTracking = keepKr.krTracking; n.krCarrier = keepKr.krCarrier || n.krCarrier || ''; if (keepKr.ivcBandNo != null) n.ivcBandNo = keepKr.ivcBandNo; }
    var subs = [], cargo = [], photos = [], memos = [], fare = 0, date = '', car = '', boxes = 0;
    list.forEach(function (o) {
      subs = subs.concat(o.subTrackings || []); cargo = cargo.concat(o.cargoTrackings || []); photos = photos.concat(o.photos || []);
      if (o.adminMemo) memos.push(o.adminMemo); fare += +o.cargoFare || 0; if (o.cargoDate && o.cargoDate > date) date = o.cargoDate; car = car || o.cargoCarrier || ''; boxes += +o.boxCount || 0;
    });
    n.subTrackings = uniq(subs).filter(function (x) { return PW.norm(x && x.no ? x.no : x) !== PW.norm(n.krTracking); });
    if (cargo.length) { n.cargoTrackings = uniq(cargo); n.cargoCarrier = car; n.cargoFare = fare; n.cargoDate = date; }
    if (photos.length) n.photos = photos;
    if (memos.length) n.adminMemo = memos.filter(function (x, i) { return memos.indexOf(x) === i; }).join(' / ');
    if (list.some(function (o) { return +o.boxCount > 0; })) n.boxCount = Math.max(boxes, n.subTrackings.length + 1);
    if (list.some(function (o) { return o.customerMemo; })) n.customerMemo = list.map(function (o) { return o.customerMemo; }).filter(Boolean).join(' / ');
  }
  /* 나눔: 한 주문의 일부 상품을 새 주문으로.
     itemIdxs: 줄 번호 배열 [0, 2] 또는 수량 일부 나눔 [{idx: 0, qty: 3}] (섞어 써도 됨. qty 가 그 줄 수량보다 작으면 그 줄을 둘로 쪼갬).
     쪼갠 줄은 송장번호·입고 상태(입고일·무게·랙)를 함께 복사하고, 아직 안 온 송장이면 입고스캔 한 번에 두 주문의 줄이 같이 입고 처리된다 */
  PW.splitOrder = function (orderId, itemIdxs, actor) {
    var o = PW.order(orderId);
    if (!o || MERGEABLE.indexOf(o.status) < 0 || o.charges.length) return { ok: false, why: '입고완료까지의 주문(비용 청구 전)만 나눌 수 있습니다' };
    var want = {}, order = [], bad = '';
    (itemIdxs || []).forEach(function (x) {
      var idx = x && typeof x === 'object' ? +x.idx : +x, it = o.items[idx]; if (!it) { bad = bad || '상품 없음'; return; }
      var full = Math.max(1, Math.floor(+it.qty || 1)), q = x && typeof x === 'object' && x.qty != null && x.qty !== '' ? Math.floor(+x.qty) : full;
      if (!(q > 0)) { bad = bad || '나눌 수량을 적어 주십시오'; return; }
      if (want[idx] == null) { want[idx] = 0; order.push(idx); } want[idx] += q;
      if (want[idx] > full) bad = bad || (it.name || it.nameEn || '상품') + ' 수량은 ' + full + '개입니다 (나눌 수량 ' + want[idx] + '개)';
    });
    if (bad) return { ok: false, why: bad };
    var wholeN = order.filter(function (i) { return want[i] >= Math.max(1, Math.floor(+o.items[i].qty || 1)); }).length;
    if (!order.length || wholeN >= o.items.length) return { ok: false, why: '일부 상품만 골라 주십시오' };
    var moved = [], movedWhole = [];
    order.forEach(function (i) {
      var it = o.items[i], full = Math.max(1, Math.floor(+it.qty || 1));
      if (want[i] >= full) { moved.push(it); movedWhole.push(it); return; }
      var c = clone(it); c.qty = want[i]; c.log = []; c.splitFrom = o.id; delete c.nodataId; it.qty = full - want[i]; moved.push(c);   // 송장·입고 상태는 그대로 복사
      (it.log = it.log || []).push({ at: PW.now(), actor: actor || '관리자', text: '나눔: 수량 ' + full + ' → ' + it.qty + ' (' + want[i] + '개 분리)' });
    });
    o.items = o.items.filter(function (it) { return movedWhole.indexOf(it) < 0; });
    var id = PW.createOrder({ type: o.type, memberId: o.memberId, centerId: o.centerId, methodId: o.methodId, receiver: clone(o.receiver), items: moved, addons: clone(o.addons), autoPay: o.autoPay, dest: o.dest ? clone(o.dest) : null, noStockSync: true, actor: actor || '관리자' }, true);
    var n = PW.order(id); n.prevOrderIds = [o.id];
    if (o.customs) n.customs = clone(o.customs); if (o.customsType) n.customsType = o.customsType;
    if (o.taxInvoice) n.taxInvoice = clone(o.taxInvoice);
    if (o.status === 'TEMP') n.status = 'TEMP';
    else [o, n].forEach(function (x) {
      if (x.items.some(function (i) { return i.state === 'ERR'; })) { x.status = 'ERR_IN'; return; }
      var all = x.items.every(function (i) { return i.state === 'ARRIVED'; }), some = x.items.some(function (i) { return i.state === 'ARRIVED'; });
      x.status = all ? 'IN_DONE' : some ? 'IN_PROG' : 'REQ';
    });
    movedWhole.forEach(function (it) { // 통째로 옮긴 줄: 대표 송장 + 서브 송장 화물, 노데이터 연결
      var trks = [it.tracking].concat(it.subTrackings || []).filter(Boolean).map(PW.norm);
      PW.db.packages.forEach(function (p) { if (p.orderId === o.id && trks.indexOf(PW.norm(p.tracking)) >= 0) p.orderId = id; });
      PW.db.nodata.forEach(function (x) { if (x.orderId === o.id && (x.id === it.nodataId || trks.indexOf(PW.norm(x.tracking)) >= 0)) x.orderId = id; });
    });
    // 랙: 새 주문은 옮겨 간(입고완료) 상품의 랙을, 원 주문은 남은 상품의 랙을 주문 랙번호로(4차 q2 표1-9 · q4 표1-4)
    var rackOfItems = function (x) { return (x.items.filter(function (i) { return i.rack && i.state === 'ARRIVED'; })[0] || {}).rack || ''; }, oldRack = o.rack || '';
    n.rack = rackOfItems(n) || (n.items.some(function (i) { return i.state === 'ARRIVED'; }) ? oldRack : '');
    if (oldRack && !o.items.some(function (i) { return i.state === 'ARRIVED' && (!i.rack || i.rack === oldRack); })) o.rack = rackOfItems(o);
    log(o, actor || '관리자', '나눔: 상품 ' + moved.length + '줄 → ' + id); log(n, actor || '관리자', '나눔: ' + o.id + ' 에서 분리');
    PW.save(); return { ok: true, id: id };
  };

  /* ================= 주문 문의 ================= */
  PW.addChat = function (orderId, from, text) {
    var o = PW.order(orderId); if (!o || !text) return;
    PW.db.seq.chat = (PW.db.seq.chat || 0) + 1;
    PW.db.chats.push({ id: uid('q'), no: PW.db.seq.chat, at: PW.now(), orderId: orderId, memberId: o.memberId, from: from, text: text, read: false }); PW.save();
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
        // 이름·요금·수량마다는 store.setup.js PW.ADDON_SET 과 같게(12/6 — 처음 자료가 브라우저마다 옛 값으로 남던 오류)
        { code: 'INSPECT', name: '기본검수', price: 0, perQty: false, pick: true },
        { code: 'INSPECT_PRO', name: '정밀검수', price: 1000, perQty: true, pick: true },
        { code: 'PHOTO', name: '해주세요', price: 1000, perQty: false, pick: true },
        { code: 'REPACK', name: '포장보완 요청', price: 0, perQty: false, pick: true },
        { code: 'UNBOX', name: '택배박스 제거', price: 0, perQty: false, pick: true },
        { code: 'LABEL_OFF', name: '영수증 및 라벨 제거', price: 0, perQty: false, pick: true },
        { code: 'MULTIBOX', name: '멀티박스', price: 2000, perQty: true, pick: false },
        { code: 'ISLAND', name: '도서산간[지역별상이]', price: 3000, perQty: false, pick: false },
        { code: 'BIZ_CUSTOMS', name: '사업자통관', price: 0, perQty: false, pick: false }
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
  PW._ = { uid: uid, log: log, ledger: ledger, receive: receive, refreshFees: refreshFees, notify: notify, ago: ago, clone: clone, linkNodata: linkNodata,
    voidPayments: voidPayments, unlinkDeposit: unlinkDeposit, closeDeposit: closeDeposit };
  /* 확장 파일: 브라우저에서는 store.js 한 줄만 넣으면 아래 파일들이 차례로 따라 불린다(같은 폴더). node 에서는 따로 require */
  PW.EXT = ['order', 'member', 'notify', 'setup', 'site', 'work', 'market', 'buyauto'];   // work: 7차 포장·오류 8종·발송자·자주 쓰는 HS·재고 대량등록·포인트 결제(store.work.js) · market: 주문 자동처리(오픈마켓 주문 → 구매대행 신청서 → 마켓 발송처리, store.market.js) · buyauto: 자동구매(구매대행 → 1688·타오바오 결제대기, store.buyauto.js)
  if (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) {
    var src0 = document.currentScript.src.split('#')[0], qv = src0.indexOf('?') >= 0 ? src0.slice(src0.indexOf('?')) : '', base = src0.split('?')[0].replace(/[^\/]*$/, '');   // store.js?v=… 의 버전을 확장 파일에도 붙여 옛 파일을 캐시에서 쓰지 않게
    PW.EXT.forEach(function (n) { document.write('<script src="' + base + 'store.' + n + '.js?v=01020748' + qv + '"><\/script>'); });
    document.write('<script src="' + base + 'customs.js' + qv + '"><\/script>'); // 통관부호 검증(window.PWCustoms) — 고객 신청서·관리자 수취인 수정이 함께 씀
  }
})(typeof window !== 'undefined' ? window : globalThis);
