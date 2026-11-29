/* 포스트윙 배대지 관리자 — 동작 시안
   자료는 브라우저 localStorage('pw_admin_v1')에만 저장. 서버 붙일 때 load()/save() 자리만 바꾸면 됨. */
'use strict';

const KEY = 'pw_admin_v1';
const STEPS = ['신청', '입고완료', '포장완료', '결제대기', '결제완료', '출고완료'];
const CARRIERS = ['顺丰(SF)', '中通(ZTO)', '圆通(YTO)', '韵达(Yunda)', '申通(STO)', '京东(JD)', '极兔(J&T)', 'EMS'];

/* ---------- 도구 ---------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = n => (Math.round(n || 0)).toLocaleString('ko-KR') + '원';
const pad = n => String(n).padStart(2, '0');
const dstr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const tstr = d => `${dstr(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
const nowStr = () => tstr(new Date());
const today = () => dstr(new Date());
const ago = (days, h = 10, m = 0) => { const d = new Date(); if (days) { d.setDate(d.getDate() - days); d.setHours(h, m, 0, 0); } else d.setMinutes(d.getMinutes() - 5); return tstr(d); };
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const norm = s => String(s || '').replace(/\s|-/g, '').toUpperCase();

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), 2200);
}

/* ---------- 자료 ---------- */
let db;
function load() {
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch { db = null; }
  if (!db || !db.members) { db = seed(); save(); }
}
function save() { localStorage.setItem(KEY, JSON.stringify(db)); }

function seed() {
  const members = [
    { id: 'm1', box: 'PW1001', name: '김민지', phone: '010-2381-4402', pccc: 'P230011223344', addr: '서울 마포구 월드컵북로 12, 302호', balance: 50000, joined: ago(40) },
    { id: 'm2', box: 'PW1002', name: '이준호', phone: '010-7720-1935', pccc: 'P190055667788', addr: '경기 성남시 분당구 정자일로 95, 1104동 801호', balance: 0, joined: ago(31) },
    { id: 'm3', box: 'PW1003', name: '(주)모노리빙', phone: '02-6203-1188', pccc: 'P210099887766', addr: '인천 서구 가좌로 84, 3층', balance: 320000, joined: ago(25) },
    { id: 'm4', box: 'PW1004', name: '박서연', phone: '010-5512-0873', pccc: 'P220033445566', addr: '부산 해운대구 센텀중앙로 55, 1702호', balance: 12000, joined: ago(12) },
    { id: 'm5', box: 'PW1005', name: '최도윤', phone: '010-4410-6627', pccc: 'P240077889900', addr: '대전 유성구 대학로 99, 204호', balance: 0, joined: ago(3) },
  ];
  const orders = [
    o('PW-1001', 'm1', 6, '출고완료', [['니트 가디건', 2, 89], ['머리띠 세트', 1, 25]], ['SF1402938471'], { inspect: true }, { w: 1.3, l: 35, wd: 25, h: 12, fee: 9500, krTracking: '684021937710', paid: ago(4, 15), shipped: ago(3, 11) }),
    o('PW-1002', 'm3', 5, '결제완료', [['수납 바구니 (대)', 12, 32], ['원목 트레이', 6, 45]], ['ZT7738291044', 'ZT7738291052'], { merge: true }, { w: 8.4, l: 60, wd: 45, h: 40, fee: 0, paid: ago(1, 16) }),
    o('PW-1003', 'm2', 4, '결제대기', [['블루투스 키보드', 1, 159]], ['YT5520391877'], {}, { w: 0.9, l: 40, wd: 18, h: 6, fee: 0 }),
    o('PW-1004', 'm4', 3, '입고완료', [['여름 원피스', 3, 79], ['샌들', 1, 99]], ['JT0081127734', 'JT0081127759'], { inspect: true, merge: true }),
    o('PW-1005', 'm1', 2, '신청', [['캠핑 의자', 2, 128]], ['SF1402955190'], {}),
    o('PW-1006', 'm3', 1, '신청', [['도자기 머그', 24, 18], ['포장 완충재', 1, 0]], ['YD4310992281', 'YD4310992299', 'YD4310992307'], { inspect: true }),
    o('PW-1007', 'm5', 0, '신청', [['휴대폰 케이스', 5, 15]], ['ST7790034412'], {}),
  ];
  // 무게로 운임 채우기
  const rate = defaultRate();
  orders.forEach(x => { if (x.pack) x.fee = calcFee(x.pack, x.requests, rate).total; });

  const inbound = [
    ib('SF(1)', 'SF1402938471', '顺丰(SF)', 'PW1001', 'm1', 1.2, 6, 'PW-1001'),
    ib('', 'ZT7738291044', '中通(ZTO)', 'PW1003', 'm3', 4.1, 4, 'PW-1002'),
    ib('', 'ZT7738291052', '中通(ZTO)', 'PW1003', 'm3', 4.0, 4, 'PW-1002'),
    ib('', 'YT5520391877', '圆通(YTO)', 'PW1002', 'm2', 0.8, 3, 'PW-1003'),
    ib('', 'JT0081127734', '极兔(J&T)', 'PW1004', 'm4', 0.9, 1, 'PW-1004'),
    ib('', 'JT0081127759', '极兔(J&T)', 'PW1004', 'm4', 0.6, 1, 'PW-1004'),
    ib('', 'YD4310992281', '韵达(Yunda)', 'PW1003', 'm3', 3.2, 0, 'PW-1006'),
    ib('', 'ZT9011847720', '中通(ZTO)', '', null, 2.3, 1, null, '운송장에 사서함 번호 없음, 수취인 "金"'),
    ib('', 'YT8802201193', '圆通(YTO)', 'PW1O08', null, 0.5, 0, null, '사서함 번호 오기 추정'),
  ];
  const payments = [
    { id: 'p1', at: ago(20, 11), memberId: 'm1', orderId: null, type: '충전', method: '계좌이체', amount: 100000 },
    { id: 'p2', at: ago(4, 15), memberId: 'm1', orderId: 'PW-1001', type: '운임', method: '예치금', amount: orders[0].fee },
    { id: 'p3', at: ago(10, 9), memberId: 'm3', orderId: null, type: '충전', method: '계좌이체', amount: 500000 },
    { id: 'p4', at: ago(1, 16), memberId: 'm3', orderId: 'PW-1002', type: '운임', method: '예치금', amount: orders[1].fee },
    { id: 'p5', at: ago(8, 14), memberId: 'm4', orderId: null, type: '충전', method: '계좌이체', amount: 12000 },
  ];
  return { members, orders, inbound, payments, rate, seq: { order: 1007, box: 1005 } };

  function o(id, memberId, days, status, items, cnTrackings, requests, extra = {}) {
    const m = members.find(x => x.id === memberId);
    const r = { id, memberId, created: ago(days, 9, 30), status, items: items.map(([name, qty, price]) => ({ name, qty, price })),
      cnTrackings, requests: { inspect: !!requests.inspect, merge: !!requests.merge },
      receiver: { name: m.name, phone: m.phone, addr: m.addr, pccc: m.pccc }, memo: '', fee: 0, krTracking: '', paidAt: '', shippedAt: '', pack: null };
    if (extra.w) r.pack = { w: extra.w, l: extra.l, wd: extra.wd, h: extra.h };
    if (extra.krTracking) r.krTracking = extra.krTracking;
    if (extra.paid) r.paidAt = extra.paid;
    if (extra.shipped) r.shippedAt = extra.shipped;
    return r;
  }
  function ib(_, tracking, carrier, box, memberId, weight, days, orderId, memo = '') {
    return { id: uid('i'), at: ago(days, 14, 20), tracking, carrier, box, memberId, weight, orderId, memo };
  }
}
function defaultRate() { return { base: 6500, add: 1000, divisor: 6000, inspect: 2000, merge: 3000 }; }

/* ---------- 계산 ---------- */
function calcFee(pack, req, rate = db.rate) {
  const actual = +pack.w || 0;
  const vol = ((+pack.l || 0) * (+pack.wd || 0) * (+pack.h || 0)) / (rate.divisor || 6000);
  const charge = Math.max(0.5, Math.ceil(Math.max(actual, vol) * 2) / 2); // 0.5kg 단위 올림
  const ship = rate.base + Math.max(0, Math.ceil((charge - 1) / 0.5)) * rate.add;
  const opt = (req?.inspect ? rate.inspect : 0) + (req?.merge ? rate.merge : 0);
  return { actual, vol: Math.round(vol * 100) / 100, charge, ship, opt, total: ship + opt };
}
const member = id => db.members.find(m => m.id === id);
const memberByBox = box => db.members.find(m => norm(m.box) === norm(box));
const order = id => db.orders.find(o => o.id === id);
const inboundOf = o => db.inbound.filter(i => i.orderId === o.id);
const arrivedCount = o => o.cnTrackings.filter(t => db.inbound.some(i => norm(i.tracking) === norm(t))).length;

/* 송장 번호로 신청서 찾기 */
function orderByTracking(trk) {
  const n = norm(trk);
  return db.orders.find(o => o.status === '신청' && o.cnTrackings.some(t => norm(t) === n));
}
/* 신청서의 중국 송장이 모두 들어왔으면 입고완료로 */
function checkArrival(o) {
  if (o && o.status === '신청' && arrivedCount(o) >= o.cnTrackings.length) { o.status = '입고완료'; return true; }
  return false;
}

function stepTag(s) {
  const cls = { '신청': 'gray', '입고완료': '', '포장완료': '', '결제대기': 'warn', '결제완료': 'ok', '출고완료': 'ok' }[s] ?? '';
  return `<span class="tag ${cls}">${esc(s)}</span>`;
}
function issueCounts() {
  const by = s => db.orders.filter(o => o.status === s);
  return {
    unknown: db.inbound.filter(i => !i.memberId).length,
    toPack: by('입고완료').length,
    unpaid: by('결제대기'),
    toShip: by('결제완료').length,
  };
}

/* ---------- 화면 ---------- */
const routes = { '': viewHome, inbound: viewInbound, orders: viewOrders, ship: viewShip, members: viewMembers, settle: viewSettle, settings: viewSettings };
const titles = { '': '현황', inbound: '입고 관리', orders: '배송대행 신청서', ship: '출고·운임', members: '회원', settle: '정산', settings: '요금·설정' };
const ui = { inboundTab: '전체', orderTab: '전체', orderQ: '', memberQ: '', settlePeriod: 'month' };

function render() {
  const r = location.hash.replace(/^#\/?/, '').split('?')[0];
  const key = routes[r] ? r : '';
  document.querySelectorAll('#menu a').forEach(a => a.classList.toggle('on', a.dataset.r === key));
  $('#title').textContent = titles[key];
  $('#now').textContent = nowStr() + ' 기준';
  $('#view').innerHTML = routes[key]();
  const c = issueCounts();
  $('#c-inbound').textContent = c.unknown || '';
  $('#c-orders').textContent = db.orders.filter(o => o.status === '신청').length || '';
  $('#c-ship').textContent = (c.toPack + c.unpaid.length + c.toShip) || '';
  after[key]?.();
}
const after = {};

/* 현황 */
function viewHome() {
  const c = issueCounts();
  const unpaidSum = c.unpaid.reduce((s, o) => s + o.fee, 0);
  const list = [
    c.unknown && { n: c.unknown + '건', t: '주인 모르는 화물 — 회원 지정 필요', href: '#/inbound', tab: '미확인' },
    c.toPack && { n: c.toPack + '건', t: '입고 끝남 — 포장하고 무게 잰 뒤 운임 청구', href: '#/ship' },
    c.unpaid.length && { n: c.unpaid.length + '건', t: `결제 대기 ${won(unpaidSum)} — 입금 확인`, href: '#/ship' },
    c.toShip && { n: c.toShip + '건', t: '결제 끝남 — 국내 송장 넣고 출고', href: '#/ship' },
  ].filter(Boolean);
  const t = today();
  const inToday = db.inbound.filter(i => i.at.startsWith(t)).length;
  const outToday = db.orders.filter(o => o.shippedAt.startsWith(t)).length;
  const salesMonth = db.payments.filter(p => p.type === '운임' && p.at.slice(0, 7) === t.slice(0, 7)).reduce((s, p) => s + p.amount, 0);
  const waiting = db.orders.filter(o => o.status !== '출고완료').length;
  return `
  <div class="card">
    <p class="lead ${list.length ? '' : 'ok'}">${list.length ? `처리할 일 ${list.length}건` : '처리할 일 없음'}</p>
    ${list.length ? `<ol class="issues">${list.map(x => `<li><a href="${x.href}" ${x.tab ? `data-tab="${x.tab}"` : ''}><span class="n">${x.n}</span>${esc(x.t)}<span class="go">열기 →</span></a></li>`).join('')}</ol>` : ''}
    <p class="okline">[정상] 나머지 신청서 ${waiting - c.toPack - c.unpaid.length - c.toShip}건은 중국 입고 기다리는 중</p>
  </div>
  <div class="card">
    <h2>숫자</h2>
    <div class="kpi">
      <div><b>${inToday}</b><span>오늘 입고</span></div>
      <div><b>${outToday}</b><span>오늘 출고</span></div>
      <div><b>${waiting}</b><span>진행 중 신청서</span></div>
      <div><b>${won(salesMonth)}</b><span>이번 달 운임 매출</span></div>
    </div>
  </div>`;
}
after[''] = () => {
  document.querySelectorAll('.issues a[data-tab]').forEach(a => a.addEventListener('click', () => (ui.inboundTab = a.dataset.tab)));
};

/* 입고 관리 */
function viewInbound() {
  const tabs = ['전체', '미확인', '신청서 연결', '오늘'];
  const t = today();
  const f = {
    '전체': () => true, '미확인': i => !i.memberId, '신청서 연결': i => !!i.orderId, '오늘': i => i.at.startsWith(t),
  };
  const rows = db.inbound.filter(f[ui.inboundTab]).sort((a, b) => b.at.localeCompare(a.at));
  const opts = db.members.map(m => `<option value="${m.id}">${esc(m.box)} ${esc(m.name)}</option>`).join('');
  return `
  <div class="card">
    <h2>입고 등록 <span class="sub">송장을 찍으면 신청서·회원을 자동으로 찾습니다</span></h2>
    <form class="form" id="inForm" autocomplete="off">
      <label class="wide">중국 송장번호<input name="tracking" required placeholder="바코드 찍거나 입력"></label>
      <label>택배사<select name="carrier">${CARRIERS.map(c => `<option>${c}</option>`).join('')}</select></label>
      <label>사서함 번호<input name="box" placeholder="PW1001"></label>
      <label>무게(kg)<input name="weight" type="number" step="0.01" min="0" required></label>
      <label class="wide">메모<input name="memo" placeholder="파손·수량 차이 등"></label>
      <button class="btn">입고 등록</button>
    </form>
    <p class="match" id="inMatch"></p>
  </div>
  <div class="card">
    <div class="toolbar">
      <div class="tabs">${tabs.map(x => `<button data-t="${x}" class="${ui.inboundTab === x ? 'on' : ''}">${x}<em>${db.inbound.filter(f[x]).length}</em></button>`).join('')}</div>
    </div>
    <div class="tablewrap"><table>
      <thead><tr><th>입고 시각</th><th>송장번호</th><th>택배사</th><th>사서함</th><th>회원</th><th class="num">무게</th><th>신청서</th><th>메모</th></tr></thead>
      <tbody>${rows.map(i => {
        const m = member(i.memberId);
        return `<tr>
          <td class="muted">${esc(i.at.slice(5))}</td>
          <td class="mono">${esc(i.tracking)}</td>
          <td>${esc(i.carrier)}</td>
          <td class="mono">${esc(i.box) || '<span class="muted">없음</span>'}</td>
          <td>${m ? esc(m.name) : `<span class="inline"><span class="tag bad">미확인</span><select data-assign="${i.id}"><option value="">회원 지정…</option>${opts}</select></span>`}</td>
          <td class="num">${i.weight}kg</td>
          <td>${i.orderId ? `<a href="#/orders" data-open="${i.orderId}" class="mono">${esc(i.orderId)}</a>` : '<span class="muted">—</span>'}</td>
          <td class="muted">${esc(i.memo)}</td></tr>`;
      }).join('') || `<tr><td colspan="8" class="empty">해당 화물이 없습니다</td></tr>`}</tbody>
    </table></div>
  </div>`;
}
after.inbound = () => {
  const form = $('#inForm'), match = $('#inMatch');
  const show = () => {
    const trk = form.tracking.value.trim();
    const o = trk && orderByTracking(trk);
    if (o) {
      const m = member(o.memberId);
      form.box.value = m.box;
      match.className = 'match ok';
      match.textContent = `신청서 ${o.id} · ${m.box} ${m.name} (송장 ${arrivedCount(o) + 1}/${o.cnTrackings.length}번째)`;
    } else if (trk && db.inbound.some(i => norm(i.tracking) === norm(trk))) {
      match.className = 'match warn'; match.textContent = '이미 입고된 송장입니다';
    } else if (trk) {
      const m = memberByBox(form.box.value);
      match.className = 'match ' + (m ? 'ok' : 'warn');
      match.textContent = m ? `신청서 없음 · ${m.box} ${m.name} 사서함으로 입고` : '신청서·회원을 못 찾음 → 미확인 화물로 입고';
    } else match.textContent = '';
  };
  form.tracking.addEventListener('input', show);
  form.box.addEventListener('input', show);
  form.tracking.focus();
  form.addEventListener('submit', e => {
    e.preventDefault();
    const trk = form.tracking.value.trim();
    if (db.inbound.some(i => norm(i.tracking) === norm(trk))) return toast('이미 입고된 송장입니다');
    const o = orderByTracking(trk);
    const m = o ? member(o.memberId) : memberByBox(form.box.value);
    db.inbound.push({ id: uid('i'), at: nowStr(), tracking: trk, carrier: form.carrier.value, box: form.box.value.trim().toUpperCase(),
      memberId: m?.id || null, weight: +form.weight.value, orderId: o?.id || null, memo: form.memo.value.trim() });
    const done = checkArrival(o);
    save();
    toast(done ? `${o.id} 송장 모두 도착 → 입고완료` : m ? `${m.name} 화물 입고` : '미확인 화물로 입고');
    render();
  });
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => { ui.inboundTab = b.dataset.t; render(); }));
  document.querySelectorAll('[data-assign]').forEach(s => s.addEventListener('change', () => {
    const i = db.inbound.find(x => x.id === s.dataset.assign), m = member(s.value);
    if (!m) return;
    i.memberId = m.id; i.box = m.box;
    save(); toast(`${m.name} 회원으로 지정`);
    render();
  }));
  bindOpen();
};

/* 신청서 */
function viewOrders() {
  const tabs = ['전체', ...STEPS];
  const q = ui.orderQ.trim();
  const hit = o => {
    if (!q) return true;
    const m = member(o.memberId);
    return [o.id, m.name, m.box, o.receiver.name, ...o.cnTrackings, o.krTracking, ...o.items.map(i => i.name)].some(v => norm(v).includes(norm(q)));
  };
  const inTab = o => ui.orderTab === '전체' || o.status === ui.orderTab;
  const rows = db.orders.filter(o => inTab(o) && hit(o)).sort((a, b) => b.created.localeCompare(a.created));
  return `
  <div class="card">
    <div class="toolbar">
      <div class="tabs">${tabs.map(x => `<button data-t="${x}" class="${ui.orderTab === x ? 'on' : ''}">${x}<em>${x === '전체' ? db.orders.length : db.orders.filter(o => o.status === x).length}</em></button>`).join('')}</div>
      <input type="search" id="oq" placeholder="신청번호·이름·송장·품목" value="${esc(ui.orderQ)}">
      <button class="btn sub" id="newOrder">+ 신청서 대리 작성</button>
    </div>
    <div class="tablewrap"><table>
      <thead><tr><th>신청번호</th><th>신청일</th><th>회원</th><th>품목</th><th>입고</th><th>요청</th><th class="num">운임</th><th>상태</th></tr></thead>
      <tbody>${rows.map(o => {
        const m = member(o.memberId);
        const first = o.items[0];
        return `<tr class="click" data-open="${o.id}">
          <td class="mono">${esc(o.id)}</td>
          <td class="muted">${esc(o.created.slice(5, 10))}</td>
          <td>${esc(m.name)} <span class="muted mono">${esc(m.box)}</span></td>
          <td>${esc(first.name)}${o.items.length > 1 ? ` <span class="muted">외 ${o.items.length - 1}</span>` : ''}</td>
          <td>${arrivedCount(o)}/${o.cnTrackings.length}</td>
          <td>${o.requests.inspect ? '<span class="tag gray">검수</span> ' : ''}${o.requests.merge ? '<span class="tag gray">합포장</span>' : ''}</td>
          <td class="num">${o.fee ? won(o.fee) : '<span class="muted">—</span>'}</td>
          <td>${stepTag(o.status)}</td></tr>`;
      }).join('') || `<tr><td colspan="8" class="empty">해당 신청서가 없습니다</td></tr>`}</tbody>
    </table></div>
  </div>`;
}
after.orders = () => {
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => { ui.orderTab = b.dataset.t; render(); }));
  const q = $('#oq');
  q.addEventListener('input', () => { ui.orderQ = q.value; const p = q.selectionStart; render(); const n = $('#oq'); n.focus(); n.setSelectionRange(p, p); });
  $('#newOrder').addEventListener('click', openNewOrder);
  bindOpen();
};

function bindOpen() {
  document.querySelectorAll('[data-open]').forEach(el => el.addEventListener('click', e => { e.preventDefault(); openOrder(el.dataset.open); }));
}

function openDrawer(html) { $('#drawerBody').innerHTML = html; $('#drawer').hidden = false; }
function closeDrawer() { $('#drawer').hidden = true; }

function openOrder(id) {
  const o = order(id); if (!o) return;
  const m = member(o.memberId);
  const cur = STEPS.indexOf(o.status);
  const ibs = inboundOf(o);
  const fee = o.pack ? calcFee(o.pack, o.requests) : null;
  const goods = o.items.reduce((s, i) => s + i.qty * i.price, 0);
  openDrawer(`
    <h2 class="mono">${esc(o.id)}</h2>
    <div class="steps">${STEPS.map((s, i) => `<span class="${i < cur ? 'done' : i === cur ? 'cur' : ''}">${s}</span>`).join('')}</div>
    <dl class="dl">
      <dt>회원</dt><dd>${esc(m.name)} · <span class="mono">${esc(m.box)}</span> · 예치금 ${won(m.balance)}</dd>
      <dt>수취인</dt><dd>${esc(o.receiver.name)} · ${esc(o.receiver.phone)}</dd>
      <dt>주소</dt><dd>${esc(o.receiver.addr)}</dd>
      <dt>통관부호</dt><dd class="mono">${esc(o.receiver.pccc)}</dd>
      <dt>요청</dt><dd>${[o.requests.inspect && '검수', o.requests.merge && '합포장'].filter(Boolean).join(' · ') || '없음'}</dd>
      <dt>신청일</dt><dd>${esc(o.created)}</dd>
      ${o.krTracking ? `<dt>국내 송장</dt><dd class="mono">${esc(o.krTracking)}</dd>` : ''}
    </dl>
    <h3>품목 <span class="muted">물품가 ¥${goods.toLocaleString()}</span></h3>
    <table><thead><tr><th>품목</th><th class="num">수량</th><th class="num">단가(¥)</th></tr></thead>
    <tbody>${o.items.map(i => `<tr><td>${esc(i.name)}</td><td class="num">${i.qty}</td><td class="num">${i.price}</td></tr>`).join('')}</tbody></table>
    <h3>중국 송장 ${arrivedCount(o)}/${o.cnTrackings.length} 도착</h3>
    <table><tbody>${o.cnTrackings.map(t => {
      const i = db.inbound.find(x => norm(x.tracking) === norm(t));
      return `<tr><td class="mono">${esc(t)}</td><td>${i ? `<span class="tag ok">입고</span> ${esc(i.at.slice(5))} · ${i.weight}kg` : '<span class="tag gray">대기</span>'}</td></tr>`;
    }).join('')}</tbody></table>
    ${fee ? `<h3>운임</h3>
    <dl class="dl">
      <dt>실무게</dt><dd>${fee.actual}kg</dd>
      <dt>부피무게</dt><dd>${fee.vol}kg (${o.pack.l}×${o.pack.wd}×${o.pack.h}cm)</dd>
      <dt>적용무게</dt><dd>${fee.charge}kg</dd>
      <dt>배송비</dt><dd>${won(fee.ship)}${fee.opt ? ` + 부가 ${won(fee.opt)}` : ''} = <b>${won(o.fee || fee.total)}</b></dd>
      ${o.paidAt ? `<dt>결제</dt><dd>${esc(o.paidAt)}</dd>` : ''}
    </dl>` : ''}
    <label class="form" style="grid-template-columns:1fr"><span class="muted">관리 메모</span><textarea id="omemo" rows="2">${esc(o.memo)}</textarea></label>
    <div class="actions">
      ${o.status === '신청' ? `<button class="btn sub" data-act="forceArrive">입고완료로 넘기기</button>` : ''}
      ${['입고완료', '포장완료', '결제대기', '결제완료'].includes(o.status) ? `<a class="btn" href="#/ship" data-close>출고·운임에서 처리</a>` : ''}
      ${cur > 0 && o.status !== '출고완료' ? `<button class="btn sub" data-act="back">한 단계 되돌리기</button>` : ''}
      <button class="btn sub" data-act="memo">메모 저장</button>
    </div>`);
  $('#drawerBody').querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => {
    const a = b.dataset.act;
    if (a === 'memo') { o.memo = $('#omemo').value; toast('메모 저장'); }
    if (a === 'forceArrive') { o.status = '입고완료'; toast('입고완료로 넘김'); }
    if (a === 'back') {
      if (o.status === '결제완료') { const p = db.payments.find(p => p.orderId === o.id && p.type === '운임'); if (p) { refund(p); } o.paidAt = ''; }
      o.status = STEPS[cur - 1]; toast(`${o.status}(으)로 되돌림`);
    }
    save(); render(); openOrder(o.id);
  }));
}
function refund(p) {
  if (p.method === '예치금') member(p.memberId).balance += p.amount;
  db.payments = db.payments.filter(x => x !== p);
}

function openNewOrder() {
  const opts = db.members.map(m => `<option value="${m.id}">${esc(m.box)} ${esc(m.name)}</option>`).join('');
  openDrawer(`
    <h2>신청서 대리 작성</h2>
    <p class="hint">회원이 전화·메신저로 알려 준 내용을 대신 넣습니다.</p>
    <form class="form" id="noForm" style="grid-template-columns:1fr 1fr;margin-top:14px">
      <label class="wide">회원<select name="member" required>${opts}</select></label>
      <label class="wide">중국 송장번호 (여러 개면 줄바꿈)<textarea name="trk" rows="3" required></textarea></label>
      <label class="wide">품목 (한 줄에 "이름, 수량, 단가¥")<textarea name="items" rows="3" required placeholder="니트 가디건, 2, 89"></textarea></label>
      <label><span><input type="checkbox" name="inspect"> 검수</span></label>
      <label><span><input type="checkbox" name="merge"> 합포장</span></label>
      <button class="btn wide">신청서 만들기</button>
    </form>`);
  $('#noForm').addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target, m = member(f.member.value);
    const items = f.items.value.split('\n').map(l => l.split(',').map(s => s.trim())).filter(a => a[0]).map(([name, qty, price]) => ({ name, qty: +qty || 1, price: +price || 0 }));
    const trks = f.trk.value.split(/\s*\n\s*/).map(s => s.trim()).filter(Boolean);
    if (!items.length || !trks.length) return toast('송장과 품목을 넣어 주십시오');
    db.seq.order += 1;
    const o = { id: 'PW-' + db.seq.order, memberId: m.id, created: nowStr(), status: '신청', items, cnTrackings: trks,
      requests: { inspect: f.inspect.checked, merge: f.merge.checked }, receiver: { name: m.name, phone: m.phone, addr: m.addr, pccc: m.pccc },
      memo: '', fee: 0, krTracking: '', paidAt: '', shippedAt: '', pack: null };
    db.orders.push(o);
    // 이미 미확인·사서함으로 들어온 화물이 있으면 연결
    db.inbound.forEach(i => { if (!i.orderId && trks.some(t => norm(t) === norm(i.tracking))) { i.orderId = o.id; i.memberId = m.id; i.box = m.box; } });
    checkArrival(o);
    save(); closeDrawer(); toast(`${o.id} 만듦`); render();
  });
}

/* 출고·운임 */
function viewShip() {
  const by = s => db.orders.filter(o => o.status === s);
  const pack = [...by('입고완료'), ...by('포장완료')], unpaid = by('결제대기'), paid = by('결제완료');
  const nm = o => { const m = member(o.memberId); return `${esc(m.name)} <span class="muted mono">${esc(m.box)}</span>`; };
  const sec = (title, sub, list, head, row) => `
    <div class="card"><h2>${title} <span class="sub">${sub}</span></h2>
    ${list.length ? `<div class="tablewrap"><table><thead><tr>${head}</tr></thead><tbody>${list.map(row).join('')}</tbody></table></div>` : `<p class="empty">없음</p>`}</div>`;
  return `
  <p class="hint" style="margin:-8px 0 14px">운임 = 기본 ${won(db.rate.base)}(1kg) + 0.5kg마다 ${won(db.rate.add)} · 실무게와 부피무게(가로×세로×높이÷${db.rate.divisor}) 중 큰 쪽 · 검수 ${won(db.rate.inspect)} · 합포장 ${won(db.rate.merge)}</p>
  ${sec('① 포장·운임 청구', `${pack.length}건`, pack,
    '<th>신청번호</th><th>회원</th><th>요청</th><th>포장 무게(kg) · 가로·세로·높이(cm)</th><th class="num">운임</th><th></th>',
    o => {
      const p = o.pack || { w: inboundOf(o).reduce((s, i) => s + i.weight, 0) || '', l: '', wd: '', h: '' };
      return `<tr data-row="${o.id}">
        <td><a href="#" data-open="${o.id}" class="mono">${esc(o.id)}</a></td><td>${nm(o)}</td>
        <td>${o.requests.inspect ? '<span class="tag gray">검수</span> ' : ''}${o.requests.merge ? '<span class="tag gray">합포장</span>' : ''}</td>
        <td><span class="inline"><input data-k="w" type="number" step="0.01" value="${p.w}" placeholder="무게"> <input data-k="l" type="number" value="${p.l}" placeholder="가로"><input data-k="wd" type="number" value="${p.wd}" placeholder="세로"><input data-k="h" type="number" value="${p.h}" placeholder="높이"></span></td>
        <td class="num" data-fee>—</td>
        <td><button class="btn sm" data-bill="${o.id}">운임 청구</button></td></tr>`;
    })}
  ${sec('② 결제 확인', `${unpaid.length}건 · ${won(unpaid.reduce((s, o) => s + o.fee, 0))}`, unpaid,
    '<th>신청번호</th><th>회원</th><th class="num">운임</th><th class="num">예치금</th><th></th>',
    o => {
      const m = member(o.memberId), enough = m.balance >= o.fee;
      return `<tr><td><a href="#" data-open="${o.id}" class="mono">${esc(o.id)}</a></td><td>${nm(o)}</td>
        <td class="num"><b>${won(o.fee)}</b></td><td class="num ${enough ? '' : 'muted'}">${won(m.balance)}</td>
        <td><span class="inline">${enough ? `<button class="btn sm" data-pay="${o.id}" data-m="예치금">예치금 차감</button>` : ''}<button class="btn sm sub" data-pay="${o.id}" data-m="계좌이체">입금 확인</button></span></td></tr>`;
    })}
  ${sec('③ 출고', `${paid.length}건`, paid,
    '<th>신청번호</th><th>회원</th><th>받는 곳</th><th>국내 송장번호</th><th></th>',
    o => `<tr><td><a href="#" data-open="${o.id}" class="mono">${esc(o.id)}</a></td><td>${nm(o)}</td>
        <td class="muted">${esc(o.receiver.addr)}</td>
        <td><input class="mono" data-kr="${o.id}" placeholder="CJ대한통운 송장" style="width:170px"></td>
        <td><button class="btn sm" data-out="${o.id}">출고 완료</button></td></tr>`)}`;
}
after.ship = () => {
  document.querySelectorAll('tr[data-row]').forEach(tr => {
    const o = order(tr.dataset.row);
    const read = () => Object.fromEntries([...tr.querySelectorAll('[data-k]')].map(i => [i.dataset.k, +i.value || 0]));
    const upd = () => { const p = read(); const f = calcFee(p, o.requests); tr.querySelector('[data-fee]').innerHTML = p.w ? `<b>${won(f.total)}</b><br><span class="muted">${f.charge}kg 적용</span>` : '—'; };
    tr.querySelectorAll('[data-k]').forEach(i => i.addEventListener('input', upd)); upd();
    tr.querySelector('[data-bill]').addEventListener('click', () => {
      const p = read();
      if (!p.w) return toast('포장 무게를 넣어 주십시오');
      o.pack = p; o.fee = calcFee(p, o.requests).total; o.status = '결제대기';
      save(); toast(`${o.id} 운임 ${won(o.fee)} 청구`); render();
    });
  });
  document.querySelectorAll('[data-pay]').forEach(b => b.addEventListener('click', () => {
    const o = order(b.dataset.pay), m = member(o.memberId), method = b.dataset.m;
    if (method === '예치금') { if (m.balance < o.fee) return toast('예치금 부족'); m.balance -= o.fee; }
    db.payments.push({ id: uid('p'), at: nowStr(), memberId: m.id, orderId: o.id, type: '운임', method, amount: o.fee });
    o.status = '결제완료'; o.paidAt = nowStr();
    save(); toast(`${o.id} 결제 ${won(o.fee)} 확인`); render();
  }));
  document.querySelectorAll('[data-out]').forEach(b => b.addEventListener('click', () => {
    const o = order(b.dataset.out), v = $(`[data-kr="${o.id}"]`).value.trim();
    if (!v) return toast('국내 송장번호를 넣어 주십시오');
    o.krTracking = v; o.status = '출고완료'; o.shippedAt = nowStr();
    save(); toast(`${o.id} 출고 완료`); render();
  }));
  bindOpen();
};

/* 회원 */
function viewMembers() {
  const q = norm(ui.memberQ);
  const rows = db.members.filter(m => !q || [m.box, m.name, m.phone, m.pccc].some(v => norm(v).includes(q)));
  return `
  <div class="card">
    <div class="toolbar">
      <h2 style="margin:0">회원 ${db.members.length}명</h2>
      <input type="search" id="mq" placeholder="사서함·이름·전화" value="${esc(ui.memberQ)}">
      <button class="btn sub" id="newMember">+ 회원 등록</button>
    </div>
    <div class="tablewrap"><table>
      <thead><tr><th>사서함</th><th>이름</th><th>전화</th><th>통관부호</th><th class="num">진행 중</th><th class="num">예치금</th><th>가입일</th><th></th></tr></thead>
      <tbody>${rows.map(m => {
        const live = db.orders.filter(o => o.memberId === m.id && o.status !== '출고완료').length;
        return `<tr>
          <td class="mono"><b>${esc(m.box)}</b></td><td>${esc(m.name)}</td><td>${esc(m.phone)}</td><td class="mono">${esc(m.pccc)}</td>
          <td class="num">${live || ''}</td><td class="num">${won(m.balance)}</td><td class="muted">${esc(m.joined.slice(0, 10))}</td>
          <td><button class="btn sm sub" data-charge="${m.id}">예치금 충전</button></td></tr>`;
      }).join('') || `<tr><td colspan="8" class="empty">해당 회원이 없습니다</td></tr>`}</tbody>
    </table></div>
  </div>
  <div class="card">
    <h2>창고 주소 안내 <span class="sub">회원이 중국 쇼핑몰에 적는 주소</span></h2>
    <p class="mono" style="line-height:1.8">收件人: 姓名 + <b>사서함 번호</b> (예: 金敏智 PW1001)<br>电话: 000-0000-0000<br>地址: 山东省威海市 ○○区 ○○路 00号 POSTWING仓库</p>
    <p class="hint">실제 창고 주소·전화는 정해지면 요금·설정에서 바꿀 자리로 옮기겠습니다.</p>
  </div>`;
}
after.members = () => {
  const q = $('#mq');
  q.addEventListener('input', () => { ui.memberQ = q.value; const p = q.selectionStart; render(); const n = $('#mq'); n.focus(); n.setSelectionRange(p, p); });
  $('#newMember').addEventListener('click', () => {
    db.seq.box += 1;
    const box = 'PW' + db.seq.box;
    openDrawer(`
      <h2>회원 등록</h2>
      <p class="hint">사서함 번호 <b class="mono">${box}</b> 가 자동으로 붙습니다.</p>
      <form class="form" id="nmForm" style="grid-template-columns:1fr 1fr;margin-top:14px">
        <label>이름<input name="name" required></label>
        <label>전화<input name="phone" required></label>
        <label class="wide">개인통관고유부호<input name="pccc" required pattern="[Pp][0-9]{12}" placeholder="P로 시작 13자리"></label>
        <label class="wide">주소<input name="addr" required></label>
        <button class="btn wide">등록</button>
      </form>`);
    $('#nmForm').addEventListener('submit', e => {
      e.preventDefault(); const f = e.target;
      db.members.push({ id: uid('m'), box, name: f.name.value.trim(), phone: f.phone.value.trim(), pccc: f.pccc.value.trim().toUpperCase(), addr: f.addr.value.trim(), balance: 0, joined: nowStr() });
      save(); closeDrawer(); toast(`${box} 등록`); render();
    });
    // 닫기만 하고 등록 안 하면 번호를 되돌림
    $('#drawer').addEventListener('click', function undo(ev) {
      if (ev.target.hasAttribute('data-close') && !db.members.some(m => m.box === box)) db.seq.box -= 1;
      $('#drawer').removeEventListener('click', undo);
    });
  });
  document.querySelectorAll('[data-charge]').forEach(b => b.addEventListener('click', () => {
    const m = member(b.dataset.charge);
    const v = prompt(`${m.name}(${m.box}) 예치금 충전액(원)`, '50000');
    const n = Math.round(+String(v || '').replace(/,/g, ''));
    if (!n || n <= 0) return;
    m.balance += n;
    db.payments.push({ id: uid('p'), at: nowStr(), memberId: m.id, orderId: null, type: '충전', method: '계좌이체', amount: n });
    save(); toast(`${m.name} ${won(n)} 충전`); render();
  }));
};

/* 정산 */
function viewSettle() {
  const t = today();
  const periods = { today: ['오늘', p => p.at.startsWith(t)], month: ['이번 달', p => p.at.slice(0, 7) === t.slice(0, 7)], all: ['전체', () => true] };
  const [, inP] = periods[ui.settlePeriod];
  const pays = db.payments.filter(inP).sort((a, b) => b.at.localeCompare(a.at));
  const fee = pays.filter(p => p.type === '운임'), charge = pays.filter(p => p.type === '충전');
  const sum = a => a.reduce((s, p) => s + p.amount, 0);
  const byDay = {};
  fee.forEach(p => { const d = p.at.slice(0, 10); byDay[d] = (byDay[d] || 0) + p.amount; });
  const deposits = db.members.reduce((s, m) => s + m.balance, 0);
  return `
  <div class="toolbar"><div class="tabs">${Object.entries(periods).map(([k, [n]]) => `<button data-p="${k}" class="${ui.settlePeriod === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
  <div class="card">
    <div class="kpi">
      <div><b>${won(sum(fee))}</b><span>운임 매출 ${fee.length}건</span></div>
      <div><b>${won(sum(fee.filter(p => p.method === '예치금')))}</b><span>그중 예치금 차감</span></div>
      <div><b>${won(sum(charge))}</b><span>예치금 충전 ${charge.length}건</span></div>
      <div><b>${won(deposits)}</b><span>회원 예치금 잔액(지금)</span></div>
    </div>
  </div>
  <div class="grid2">
    <div class="card"><h2>날짜별 운임 매출</h2>
      ${Object.keys(byDay).length ? `<table><tbody>${Object.entries(byDay).sort((a, b) => b[0].localeCompare(a[0])).map(([d, v]) => `<tr><td>${d}</td><td class="num">${won(v)}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">없음</p>'}
    </div>
    <div class="card"><h2>결제 내역</h2>
      ${pays.length ? `<div class="tablewrap"><table><thead><tr><th>시각</th><th>회원</th><th>구분</th><th>방법</th><th class="num">금액</th></tr></thead><tbody>${pays.map(p => `<tr>
        <td class="muted">${esc(p.at.slice(5))}</td><td>${esc(member(p.memberId)?.name)}</td>
        <td>${p.type === '운임' ? `<a href="#" data-open="${p.orderId}" class="mono">${esc(p.orderId)}</a>` : '<span class="tag ok">충전</span>'}</td>
        <td>${esc(p.method)}</td><td class="num">${won(p.amount)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">없음</p>'}
    </div>
  </div>`;
}
after.settle = () => {
  document.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', () => { ui.settlePeriod = b.dataset.p; render(); }));
  bindOpen();
};

/* 설정 */
function viewSettings() {
  const r = db.rate;
  const ex = [[0.8, 30, 20, 10], [2.4, 40, 30, 20], [3, 60, 40, 40]];
  return `
  <div class="card">
    <h2>운임 요금표</h2>
    <form class="form" id="rateForm">
      <label>기본(1kg까지)<input name="base" type="number" value="${r.base}"></label>
      <label>0.5kg 추가마다<input name="add" type="number" value="${r.add}"></label>
      <label>부피무게 나눗수<input name="divisor" type="number" value="${r.divisor}"></label>
      <label>검수 요금<input name="inspect" type="number" value="${r.inspect}"></label>
      <label>합포장 요금<input name="merge" type="number" value="${r.merge}"></label>
      <button class="btn">저장</button>
    </form>
    <h3 style="margin:18px 0 8px;font-size:14px">계산 예시 (부가 요금 빼고)</h3>
    <table><thead><tr><th>실무게</th><th>상자(cm)</th><th class="num">부피무게</th><th class="num">적용</th><th class="num">운임</th></tr></thead>
    <tbody>${ex.map(([w, l, wd, h]) => { const f = calcFee({ w, l, wd, h }, {}); return `<tr><td>${w}kg</td><td>${l}×${wd}×${h}</td><td class="num">${f.vol}kg</td><td class="num">${f.charge}kg</td><td class="num">${won(f.ship)}</td></tr>`; }).join('')}</tbody></table>
    <p class="hint">요금을 바꾸면 이미 청구한 신청서 운임은 그대로 두고, 앞으로 청구하는 건부터 새 요금을 씁니다.</p>
  </div>
  <div class="card">
    <h2>시험 자료</h2>
    <p class="hint" style="margin:0 0 10px">이 화면의 회원·신청서는 시험용 가짜 자료입니다. 처음 상태로 되돌릴 수 있습니다.</p>
    <button class="btn bad" id="reset">시험 자료 처음으로</button>
  </div>`;
}
after.settings = () => {
  $('#rateForm').addEventListener('submit', e => {
    e.preventDefault(); const f = e.target;
    ['base', 'add', 'divisor', 'inspect', 'merge'].forEach(k => (db.rate[k] = Math.max(0, +f[k].value || 0)));
    if (!db.rate.divisor) db.rate.divisor = 6000;
    save(); toast('요금표 저장'); render();
  });
  $('#reset').addEventListener('click', () => {
    if (!confirm('지금까지 넣은 자료를 지우고 시험 자료로 되돌립니다.')) return;
    localStorage.removeItem(KEY); load(); toast('처음 상태로 되돌림'); render();
  });
};

/* ---------- 시작 ---------- */
document.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeDrawer(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });
window.addEventListener('hashchange', render);
load();
render();
