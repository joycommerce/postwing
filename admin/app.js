/* 포스트윙 관리자 (PC) — 목업 2판. 자료·규칙은 ../shared/store.js (PW) 가 가진다. */
'use strict';

/* ---------- 도구 ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = PW.won, norm = PW.norm, st = PW.STATUS;
const ME = '관리자';
function toast(msg, bad) {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), 2600);
}
const say = r => { if (r && r.ok === false) toast(r.why, true); return r && r.ok !== false; };
const db = () => PW.db;
const by = s => PW.activeOrders().filter(o => o.status === s);
const mname = o => { const m = PW.member(o.memberId) || {}; return `${esc(m.name)} <span class="muted mono">${esc(m.box)}</span>`; };
const method = o => PW.METHODS[o.methodId]?.name || '';
const tagCls = { TEMP: 'gray', REQ: '', IN_PROG: '', IN_DONE: '', PACK: '', PAY_WAIT: 'warn', PAID: 'ok', OUT_READY: 'ok', OUT_DONE: 'gray', EXTRA_WAIT: 'warn', EXTRA_PAID: 'gray',
  ERR_IN: 'bad', ERR_IGN: 'gray', NOT_ARRIVED: 'bad', HOLD: 'bad', CANCEL: 'gray', BUY_QUOTE: 'warn', BUY_PAY_WAIT: 'warn', BUY_PAID: 'ok', BUY_DONE: '', RET_REQ: 'warn', RET_PAY_WAIT: 'warn', RET_PAID: 'ok', RET_DONE: 'gray', REFUND_DONE: 'gray' };
const stTag = s => `<span class="tag ${tagCls[s] ?? ''}">${esc(st(s))}</span>`;
const addonText = o => (o.addons || []).map(a => { const m = PW.addon(a.code); return m ? m.name + (m.perQty && a.qty > 1 ? '×' + a.qty : '') : ''; }).filter(Boolean);

/* 주문 상세의 덧붙는 줄: 직출고 서류·보류/취소 까닭 */
function extraRows(o) {
  const d = o.dest || {}, out = [];
  const docs = [d.bookingNo && '입고예약번호 ' + d.bookingNo, d.pallet && '파렛트 ' + (d.pallet === true ? '작업' : d.pallet), d.labelReq && '라벨 ' + (d.labelReq === true ? '부착' : d.labelReq), d.docsInside && '동봉 서류 ' + d.docsInside, d.docsAttach && '부착 서류 ' + d.docsAttach, d.barcodeFile && '바코드 파일 ' + d.barcodeFile].filter(Boolean);
  if (docs.length) out.push(`<dt>직출고 작업</dt><dd>${esc(docs.join(' · '))}</dd>`);
  if (o.status === 'HOLD' && o.holdReason) out.push(`<dt>보류 까닭</dt><dd>${esc(o.holdReason)}</dd>`);
  if (o.status === 'CANCEL' && o.cancelReason) out.push(`<dt>취소 까닭</dt><dd>${esc(o.cancelReason)}</dd>`);
  return out.join('');
}

/* 주문 한 건에서 지금 할 다음 동작 (줄 단추 하나) */
function nextAct(o) {
  switch (o.status) {
    case 'REQ': case 'IN_PROG': case 'NOT_ARRIVED': return { label: '입고 스캔', href: '#/inbound' };
    case 'IN_DONE': return { label: '포장 시작', act: 'pack' };
    case 'PACK': return { label: '무게·운임', href: '#/pack' };
    case 'PAY_WAIT': case 'EXTRA_WAIT': case 'BUY_PAY_WAIT': case 'RET_PAY_WAIT': return { label: '입금 확인', act: 'bank' };
    case 'PAID': return { label: '출고', href: '#/ship' };
    case 'OUT_READY': return { label: '출고', href: '#/ship' };
    case 'BUY_QUOTE': return { label: '견적 입력', act: 'open' };
    case 'BUY_PAID': return { label: '구매완료', act: 'to:BUY_DONE' };
    case 'BUY_DONE': return { label: '배송전환', act: 'to:IN_PROG' };
    case 'ERR_IN': return { label: '오류 확인', act: 'open' };
    default: return null;
  }
}
function doAct(o, act) {
  if (act === 'open') return openOrder(o.id);
  if (act === 'pack') { if (say(PW.startPack(o.id, ME))) { toast(`${o.id} 포장준비중`); location.hash = '#/pack'; } return; }
  if (act === 'bank') { const r = PW.pay(o.id, { method: 'bank', actor: ME }); if (say(r)) toast(`${o.id} 입금 ${won(r.amount)} 확인`); return; }
  if (act.startsWith('to:')) { if (say(PW.setStatus(o.id, act.slice(3), ME))) toast(`${o.id} ${st(o.status)}`); }
}

/* ---------- 틀 ---------- */
const routes = { '': viewHome, orders: viewOrders, inbound: viewInbound, pack: viewPack, pay: viewPay, ship: viewShip, members: viewMembers, settle: viewSettle, settings: viewSettings };
const titles = { '': '현황', orders: '주문', inbound: '입고·주인 모르는 화물', pack: '포장·운임', pay: '결제·입금 확인', ship: '출고', members: '회원', settle: '정산', settings: '설정' };
const ui = { group: '전체', status: '', q: '', sel: new Set(), mq: '', period: 'month', setTab: '요금' };
const after = {};
function counts() {
  const d = db();
  return {
    nodata: d.nodata.filter(n => n.state === 'OPEN').length,
    inbound: by('REQ').length + by('IN_PROG').length,
    pack: by('IN_DONE').length + by('PACK').length,
    unpaid: d.orders.filter(o => PW.due(o) > 0),
    deposit: d.depositReqs.filter(r => r.state === 'WAIT'),
    ship: by('PAID').length + by('OUT_READY').length,
    quote: by('BUY_QUOTE').length, err: by('ERR_IN').length + by('HOLD').length,
    chat: d.chats.filter(c => c.from === 'member' && !c.read).length,
    inq: PW.openInquiries().length,
  };
}
function render() {
  const r = location.hash.replace(/^#\/?/, '').split('?')[0], key = routes[r] ? r : '';
  $$('#menu a').forEach(a => a.classList.toggle('on', a.dataset.r === key));
  $('#title').textContent = titles[key];
  $('#now').textContent = PW.now() + ' 기준';
  $('#view').innerHTML = routes[key]();
  const c = counts(), set = (id, n) => ($('#c-' + id).textContent = n || '');
  set('inbound', c.nodata); set('pack', c.pack); set('pay', c.unpaid.length + c.deposit.length); set('ship', c.ship);
  set('orders', c.quote + c.err + c.chat);
  after[key]?.(); bindCommon();
}
function bindCommon() {
  $$('[data-open]').forEach(el => el.onclick = e => { if (e.target.closest('input,button,select,a:not([data-open])')) return; e.preventDefault(); openOrder(el.dataset.open); });
  $$('[data-act]').forEach(b => b.onclick = e => { e.stopPropagation(); doAct(PW.order(b.dataset.id), b.dataset.act); });
}
PW.on(() => { render(); if (!$('#drawer').hidden && drawerOrder) openOrder(drawerOrder, true); });

/* ---------- 현황 ---------- */
function viewHome() {
  const c = counts(), d = db(), t = PW.today();
  const due = c.unpaid.reduce((s, o) => s + PW.due(o), 0), dep = c.deposit.reduce((s, r) => s + r.amount, 0);
  const list = [
    c.nodata && [c.nodata + '건', '주인 모르는 화물 — 회원·주문 연결', '#/inbound'],
    c.err && [c.err + '건', '오류입고·출고보류 — 확인', '#/orders', '오류'],
    c.quote && [c.quote + '건', '구매대행 견적 요청 — 견적 입력', '#/orders', '구매대행'],
    c.pack && [c.pack + '건', '입고 끝남 — 포장하고 무게 잰 뒤 운임 청구', '#/pack'],
    c.deposit.length && [c.deposit.length + '건', `무통장 충전 신청 ${won(dep)} — 입금 확인`, '#/pay'],
    c.unpaid.length && [c.unpaid.length + '건', `결제 대기 ${won(due)} — 입금 확인`, '#/pay'],
    c.ship && [c.ship + '건', '결제 끝남 — 국내 운송장 넣고 출고', '#/ship'],
    c.chat && [c.chat + '건', '주문 문의 — 답변', '#/orders'],
    c.inq && [c.inq + '건', '1:1 문의 — 답변', '#/members'],
  ].filter(Boolean);
  const inToday = d.packages.filter(p => p.at.startsWith(t)).length, outToday = d.orders.filter(o => o.shippedAt.startsWith(t)).length;
  const sales = d.payments.filter(p => p.at.slice(0, 7) === t.slice(0, 7)).reduce((s, p) => s + p.amount, 0);
  return `
  <div class="card">
    <p class="lead ${list.length ? '' : 'ok'}">${list.length ? `처리할 일 ${list.length}가지` : '처리할 일 없음'}</p>
    ${list.length ? `<ol class="issues">${list.map(x => `<li><a href="${x[2]}" ${x[3] ? `data-group="${x[3]}"` : ''}><span class="n">${x[0]}</span>${esc(x[1])}<span class="go">열기 →</span></a></li>`).join('')}</ol>` : ''}
    ${c.inbound ? `<p class="okline">[정상] 중국 입고를 기다리는 주문 ${c.inbound}건</p>` : ''}
  </div>
  <div class="card"><h2>숫자</h2><div class="kpi">
    <div><b>${inToday}</b><span>오늘 입고 화물</span></div><div><b>${outToday}</b><span>오늘 출고</span></div>
    <div><b>${d.orders.filter(o => !['OUT_DONE', 'CANCEL', 'EXTRA_PAID', 'REFUND_DONE', 'TEMP'].includes(o.status)).length}</b><span>진행 중 주문</span></div>
    <div><b>${won(sales)}</b><span>이번 달 결제</span></div></div>
  </div>`;
}
after[''] = () => $$('.issues a[data-group]').forEach(a => a.addEventListener('click', () => { ui.group = a.dataset.group; ui.status = ''; }));

/* ---------- 주문 ---------- */
function viewOrders() {
  const d = db(), groups = ['전체', ...PW.GROUPS];
  const inGroup = o => ui.group === '전체' || PW.STATUS_TABLE[o.status].group === ui.group;
  const codes = Object.keys(PW.STATUS_TABLE).filter(k => ui.group !== '전체' && PW.STATUS_TABLE[k].group === ui.group);
  const q = norm(ui.q);
  const hit = o => {
    if (!q) return true;
    const m = PW.member(o.memberId) || {};
    return [o.id, m.name, m.box, o.receiver.nameKo, o.krTracking, ...o.items.flatMap(i => [i.tracking, i.name, i.nameEn])].some(v => norm(v).includes(q));
  };
  const old = d.orders.filter(PW.isOld).length;
  const rows = d.orders.filter(o => inGroup(o) && (!ui.status || o.status === ui.status) && hit(o) && (ui.old || q || !PW.isOld(o))).sort((a, b) => b.created.localeCompare(a.created));
  [...ui.sel].forEach(id => { if (!rows.some(o => o.id === id)) ui.sel.delete(id); });
  const unread = id => d.chats.filter(c => c.orderId === id && c.from === 'member' && !c.read).length;
  return `
  <div class="card">
    <div class="tabs big">${groups.map(g => `<button data-g="${g}" class="${ui.group === g ? 'on' : ''}">${g}<em>${PW.activeOrders().filter(o => g === '전체' || PW.STATUS_TABLE[o.status].group === g).length}</em></button>`).join('')}</div>
    ${codes.length ? `<div class="tabs">${codes.map(k => `<button data-s="${k}" class="${ui.status === k ? 'on' : ''}">${st(k)}<em>${PW.activeOrders().filter(o => o.status === k).length}</em></button>`).join('')}</div>` : ''}
    <div class="toolbar">
      <input type="search" id="oq" placeholder="주문번호·회원·사서함·송장·품목" value="${esc(ui.q)}">
      ${old ? `<button class="btn sm sub" id="oldBtn">${ui.old ? '끝난 주문 숨기기' : `끝난 지 ${PW.HIDE_DAYS}일 넘은 주문 ${old}건 보기`}</button>` : ''}
      <button class="btn sub" id="newOrder">+ 신청서 대리 작성</button>
    </div>
    <div class="tablewrap"><table>
      <thead><tr><th><input type="checkbox" id="all"></th><th>주문번호</th><th>신청일</th><th>회원</th><th>운송</th><th>품목</th><th>입고</th><th>부가</th><th class="num">청구</th><th>상태</th><th></th></tr></thead>
      <tbody>${rows.map(o => {
        const a = nextAct(o), n = unread(o.id), ad = addonText(o);
        return `<tr class="click" data-open="${o.id}">
          <td><input type="checkbox" data-sel="${o.id}" ${ui.sel.has(o.id) ? 'checked' : ''}></td>
          <td class="mono">${esc(o.id)}${n ? ` <span class="tag bad" title="안 읽은 주문 문의">문의 ${n}</span>` : ''}</td>
          <td class="muted">${esc(o.created.slice(5, 10))}</td><td>${mname(o)}</td>
          <td>${o.type === 'buy' ? '<span class="tag gray">구매</span> ' : ''}${esc(method(o))}${PW.destText(o) ? ` <span class="tag" title="${esc(PW.destText(o))}">${esc(PW.DEST[o.dest.type])}</span>` : ''}</td>
          <td>${esc(o.items[0]?.name)}${o.items.length > 1 ? ` <span class="muted">외 ${o.items.length - 1}</span>` : ''}</td>
          <td>${PW.arrived(o)}/${o.items.length}${o.rack ? ` <span class="muted mono">${esc(o.rack)}</span>` : ''}</td>
          <td class="muted" title="${esc(ad.join(', '))}">${ad.length ? esc(ad[0]) + (ad.length > 1 ? ' 외 ' + (ad.length - 1) : '') : ''}</td>
          <td class="num">${o.fees.total ? won(o.fees.total) : ''}</td>
          <td>${stTag(o.status)}</td>
          <td>${a ? (a.href ? `<a class="btn sm" href="${a.href}">${a.label}</a>` : `<button class="btn sm" data-act="${a.act}" data-id="${o.id}">${a.label}</button>`) : ''}</td></tr>`;
      }).join('') || `<tr><td colspan="11" class="empty">해당 주문이 없습니다</td></tr>`}</tbody>
    </table></div>
    <div class="bulk" id="bulk" ${ui.sel.size ? '' : 'hidden'}>
      <b><span id="selN">${ui.sel.size}</span>건 선택</b>
      <select id="bulkTo"><option value="">상태 바꾸기…</option>${Object.keys(PW.STATUS_TABLE).map(k => `<option value="${k}">${PW.STATUS_TABLE[k].group} · ${st(k)}</option>`).join('')}</select>
      <label class="chk"><input type="checkbox" id="bulkNotify" checked> 회원에게 알림</label>
      <button class="btn sm" id="bulkGo">적용</button>
      <button class="btn sm sub" id="bulkMerge">묶음(합배송)</button>
    </div>
  </div>`;
}
after.orders = () => {
  $$('[data-g]').forEach(b => b.onclick = () => { ui.group = b.dataset.g; ui.status = ''; render(); });
  $$('[data-s]').forEach(b => b.onclick = () => { ui.status = ui.status === b.dataset.s ? '' : b.dataset.s; render(); });
  const q = $('#oq'); q.oninput = () => { ui.q = q.value; const p = q.selectionStart; render(); const n = $('#oq'); n.focus(); n.setSelectionRange(p, p); };
  const sync = () => { $('#bulk').hidden = !ui.sel.size; $('#selN').textContent = ui.sel.size; };
  $$('[data-sel]').forEach(c => c.onchange = () => { c.checked ? ui.sel.add(c.dataset.sel) : ui.sel.delete(c.dataset.sel); sync(); });
  $('#all').onchange = e => { $$('[data-sel]').forEach(c => { c.checked = e.target.checked; c.checked ? ui.sel.add(c.dataset.sel) : ui.sel.delete(c.dataset.sel); }); sync(); };
  $('#bulkGo').onclick = () => {
    const to = $('#bulkTo').value; if (!to) return toast('바꿀 상태를 골라 주십시오', true);
    let ok = 0; const fail = [];
    [...ui.sel].forEach(id => { const r = PW.setStatus(id, to, ME, { notify: $('#bulkNotify').checked, noSave: true }); r.ok ? ok++ : fail.push(id); });
    ui.sel.clear(); PW.save();
    toast(fail.length ? `${ok}건 바꿈 · ${fail.length}건은 그 상태로 넘길 수 없음 (${fail.join(', ')})` : `${ok}건 ${st(to)}(으)로 바꿈`, !!fail.length);
  };
  $('#bulkMerge').onclick = () => { const r = PW.mergeOrders([...ui.sel], ME); if (say(r)) { ui.sel.clear(); toast(`묶음 → ${r.id}`); render(); openOrder(r.id); } };
  $('#newOrder').onclick = openNewOrder;
  const ob = $('#oldBtn'); if (ob) ob.onclick = () => { ui.old = !ui.old; render(); };
};

/* ---------- 주문 상세 서랍 ---------- */
let drawerOrder = null;
function openDrawer(html) { $('#drawerBody').innerHTML = html; $('#drawer').hidden = false; }
function closeDrawer() { $('#drawer').hidden = true; drawerOrder = null; }
function openOrder(id, keep) {
  const o = PW.order(id); if (!o) return closeDrawer();
  const d = db(), m = PW.member(o.memberId) || {}, T = PW.STATUS_TABLE[o.status];
  const flow = o.type === 'buy' && o.status.startsWith('BUY') ? ['BUY_QUOTE', 'BUY_PAY_WAIT', 'BUY_PAID', 'BUY_DONE'] : PW.FLOW.slice(1);
  const cur = flow.indexOf(o.status), goods = o.items.reduce((s, i) => s + i.qty * i.price, 0);
  const chats = PW.chats(o.id); let dirty = false;
  chats.forEach(c => { if (c.from === 'member' && !c.read) { c.read = true; dirty = true; } });
  const scroll = keep ? $('.drawer__panel').scrollTop : 0;
  drawerOrder = id;
  const a = nextAct(o), r = o.receiver;
  openDrawer(`
    <h2><span class="mono">${esc(o.id)}</span> ${stTag(o.status)}</h2>
    ${cur >= 0 ? `<div class="steps">${flow.map((s, i) => `<span class="${i < cur ? 'done' : i === cur ? 'cur' : ''}">${st(s).replace('구매 ', '')}</span>`).join('')}</div>` : ''}
    <div class="actions top">
      ${a ? (a.href ? `<a class="btn" href="${a.href}" data-close>${a.label}</a>` : a.act === 'open' ? '' : `<button class="btn" data-dact="${a.act}">${a.label}</button>`) : ''}
      <select id="dTo"><option value="">상태 바꾸기…</option>${T.next.map(k => `<option value="${k}">${st(k)}</option>`).join('')}<option value="!">그 밖의 상태로(강제)…</option></select>
      ${o.status === 'ERR_IN' ? `<button class="btn" data-dact="errOk">오류 해결</button><button class="btn sub" data-dact="errIgn">그대로 진행</button>` : ''}
    </div>
    <dl class="dl">
      <dt>회원</dt><dd>${esc(m.name)} · <span class="mono">${esc(m.box)}</span> · 예치금 ${won(m.balance)} · ${o.autoPay ? '자동결제' : '수동결제'}</dd>
      <dt>운송</dt><dd>${esc(PW.center(o.centerId)?.name)} → ${esc(method(o))}${o.prevOrderIds.length ? ` · 이전 주문 ${o.prevOrderIds.join(', ')}` : ''}</dd>
      ${PW.destText(o) ? `<dt>받을 곳</dt><dd><b>${esc(PW.destText(o))}</b>${o.dest.memo ? ` <span class="muted">· ${esc(o.dest.memo)}</span>` : ''}</dd>` : ''}
      ${extraRows(o)}
      <dt>수취인</dt><dd>${esc(r.nameKo)} ${r.nameEn ? `(${esc(r.nameEn)})` : ''} · ${esc(r.phone)}</dd>
      <dt>주소</dt><dd>${esc(r.zip)} ${esc(r.addr)}${r.memo ? ` <span class="muted">· ${esc(r.memo)}</span>` : ''}</dd>
      <dt>통관</dt><dd class="mono">${r.kind === 'biz' ? '사업자 ' + esc(r.bizNo) : esc(r.pccc) || '<span class="tag bad">통관부호 없음</span>'}</dd>
      ${addonText(o).length ? `<dt>부가서비스</dt><dd>${esc(addonText(o).join(' · '))}</dd>` : ''}
      ${o.centerMemo ? `<dt>센터 요청</dt><dd>${esc(o.centerMemo)}</dd>` : ''}
      ${o.rack ? `<dt>랙</dt><dd class="mono">${esc(o.rack)}</dd>` : ''}
    </dl>

    <h3>상품 ${PW.arrived(o)}/${o.items.length} 입고 <span class="muted">물품가 ¥${goods.toLocaleString()}</span></h3>
    <table><thead><tr><th></th><th>품목</th><th class="num">수량</th><th class="num">¥</th><th>중국 송장</th><th>입고</th></tr></thead>
    <tbody>${o.items.map((i, x) => `<tr><td><input type="checkbox" data-item="${x}"></td><td>${esc(i.name)}<br><span class="muted">${esc(i.nameEn)} · ${esc(i.category)}${i.barcode ? ' · 바코드 ' + esc(i.barcode) : ''}${i.sellerMsg ? ' · ' + esc(i.sellerMsg) : ''}</span></td><td class="num">${i.qty}</td><td class="num">${i.price}</td>
      <td class="mono">${esc(i.tracking) || '<span class="muted">없음</span>'}</td>
      <td>${i.state === 'ARRIVED' ? `<span class="tag ok">입고</span> <span class="muted">${esc((i.arrivedAt || '').slice(5))}${i.inWeight ? ' · ' + i.inWeight + 'kg' : ''}</span>` : `<span class="tag ${i.state === 'ERR' ? 'bad' : 'gray'}">${PW.ITEM_STATE[i.state]}</span>${i.errReason ? ` <span class="muted">${esc(i.errReason)}</span>` : ''}`}</td></tr>`).join('')}</tbody></table>
    <div class="actions"><button class="btn sm sub" data-dact="split">고른 상품 나눔(분할)</button><button class="btn sm sub" data-dact="itemErr">고른 상품 오류입고</button></div>

    ${o.status === 'BUY_QUOTE' ? `<h3>구매 견적</h3>
    <form class="form" id="buyForm"><label>상품금액(¥)<input name="goods" type="number" value="${goods}"></label><label>환율<input name="fx" type="number" value="${d.settings.fx.CNY}"></label>
      <label>수수료(%)<input name="fee" type="number" value="${(d.settings.grades.find(g => g.no === m.grade) || {}).buyFee || 8}"></label><label>현지 배송비(¥)<input name="local" type="number" value="0"></label>
      <button class="btn">견적 보내기</button></form><p class="match" id="buyCalc"></p>` : ''}

    <h3>비용</h3>
    ${o.charges.length ? `<table><tbody>${o.charges.map(c => `<tr><td>${PW.CHARGE_TYPE[c.type]}${c.calc ? `<br><span class="muted">실 ${c.calc.realW}kg · 부피 ${c.calc.volW}kg · 적용 ${c.calc.applyW}${c.calc.unit} · 박스 ${o.boxes.length}</span>` : ''}${c.lines.length ? `<br><span class="muted">${c.lines.map(l => esc(l.name) + ' ' + won(l.amount)).join(' · ')}</span>` : ''}${c.memo ? `<br><span class="muted">${esc(c.memo)}</span>` : ''}</td>
      <td class="num"><b>${won(c.amount)}</b></td>
      <td>${c.state === 'PAID' ? `<span class="tag ok">결제</span> <span class="muted">${({ deposit: '예치금', bank: '무통장', card: '카드' })[c.method]} ${esc(c.paidAt.slice(5))}</span> <button class="btn sm sub" data-cpay="${c.id}">결제 취소</button>` : `<span class="inline"><button class="btn sm" data-pay="bank" data-c="${c.id}">입금 확인</button>${m.balance >= c.amount ? `<button class="btn sm sub" data-pay="deposit" data-c="${c.id}">예치금 차감</button>` : ''}<button class="btn sm sub" data-ccharge="${c.id}">청구 취소</button></span>`}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">청구한 비용 없음</p>'}
    ${['IN_DONE', 'PACK', 'PAY_WAIT', 'OUT_DONE', 'OUT_READY', 'PAID', 'EXTRA_PAID', 'EXTRA_WAIT'].includes(o.status) ? `<form class="form" id="extraForm"><label class="wide">추가비용 내용<input name="name" required placeholder="규격 외 화물, 관부가세 등"></label><label>금액(원)<input name="amount" type="number" required min="1"></label><button class="btn sub">추가비용 청구</button></form>` : ''}

    ${o.krTracking || ['PAID', 'OUT_READY', 'OUT_DONE'].includes(o.status) ? `<h3>국내 운송장</h3><p>${o.krTracking ? `${esc(o.krCarrier)} <span class="mono">${esc(o.krTracking)}</span>${o.shippedAt ? ` <span class="muted">· 출고 ${esc(o.shippedAt)}</span>` : ''}` : '<span class="muted">아직 없음 — 출고 화면에서 넣습니다</span>'}</p>` : ''}

    <h3>주문 문의</h3>
    <div class="chat">${chats.map(c => `<p class="${c.from}"><span>${esc(c.text)}</span><small>${c.from === 'member' ? esc(m.name) : '포스트윙'} · ${esc(c.at.slice(5))}</small></p>`).join('') || '<p class="muted">문의 없음</p>'}</div>
    <form class="inline" id="chatForm"><input name="text" placeholder="회원에게 답변" style="flex:1;width:auto" required><button class="btn sm">보내기</button></form>

    <h3>관리 메모</h3>
    <form class="inline" id="memoForm"><input name="memo" value="${esc(o.adminMemo)}" style="flex:1;width:auto"><button class="btn sm sub">저장</button></form>

    <h3>기록</h3>
    <ul class="log">${[...o.log].reverse().map(l => `<li><span class="muted">${esc(l.at.slice(5))} · ${esc(l.actor)}</span> ${esc(l.text)}</li>`).join('')}</ul>`);
  if (dirty) { localStorage.setItem('pw_v2', JSON.stringify(PW.db)); }
  $('.drawer__panel').scrollTop = scroll;
  const B = $('#drawerBody'), picked = () => $$('[data-item]:checked', B).map(c => +c.dataset.item);
  $$('[data-dact]', B).forEach(b => b.onclick = () => {
    const act = b.dataset.dact;
    if (act === 'split') { const r = PW.splitOrder(o.id, picked(), ME); if (say(r)) toast(`나눔 → ${r.id}`); return; }
    if (act === 'itemErr') { const p = picked(); if (!p.length) return toast('상품을 골라 주십시오', true); const why = prompt('오류 내용 (파손 · 수량 부족 · 다른 상품 등)'); if (!why) return; p.forEach(i => PW.markError(o.id, i, { reason: why, worker: ME })); return toast('오류입고로 옮김'); }
    if (act === 'errOk' || act === 'errIgn') { if (say(PW.resolveError(o.id, ME, '', act === 'errIgn'))) toast(act === 'errIgn' ? '오류를 두고 그대로 진행' : '오류 해결'); return; }
    doAct(o, act);
  });
  $('#dTo').onchange = e => {
    let to = e.target.value, force = false;
    if (to === '!') { to = prompt('옮길 상태 이름을 적어 주십시오\n' + Object.keys(PW.STATUS_TABLE).map(st).join(' / ')); to = Object.keys(PW.STATUS_TABLE).find(k => st(k) === (to || '').trim()); force = true; if (!to) return render(); }
    if (to && say(PW.setStatus(o.id, to, ME, { force }))) toast(`${st(to)}(으)로 바꿈`);
  };
  $$('[data-pay]', B).forEach(b => b.onclick = () => { const r = PW.pay(o.id, { method: b.dataset.pay, chargeId: b.dataset.c, actor: ME }); if (say(r)) toast(`결제 ${won(r.amount)} 확인`); });
  $$('[data-cpay]', B).forEach(b => b.onclick = () => { if (confirm('이 결제를 취소하고 금액을 회원 예치금으로 돌려줍니다.') && say(PW.cancelPay(o.id, b.dataset.cpay, ME))) toast('결제 취소 · 예치금으로 돌려줌'); });
  $$('[data-ccharge]', B).forEach(b => b.onclick = () => { if (confirm('이 청구를 취소합니다.') && say(PW.cancelCharge(o.id, b.dataset.ccharge, ME))) toast('청구 취소'); });
  const ef = $('#extraForm'); if (ef) ef.onsubmit = e => { e.preventDefault(); PW.addCharge(o.id, { type: 'EXTRA', amount: +ef.amount.value, memo: ef.name.value, actor: ME }); toast('추가비용 청구'); };
  const bf = $('#buyForm'); if (bf) {
    const calc = () => { const g = +bf.goods.value * +bf.fx.value, fee = g * +bf.fee.value / 100, loc = +bf.local.value * +bf.fx.value; return { g, fee, loc, total: Math.round(g + fee + loc) }; };
    const show = () => { const c = calc(); $('#buyCalc').textContent = `상품 ${won(c.g)} + 수수료 ${won(c.fee)} + 현지 배송 ${won(c.loc)} = ${won(c.total)}`; };
    bf.oninput = show; show();
    bf.onsubmit = e => { e.preventDefault(); const c = calc(); PW.addCharge(o.id, { type: 'BUY', amount: c.total, actor: ME, lines: [{ name: '상품', amount: Math.round(c.g) }, { name: '구매 수수료', amount: Math.round(c.fee) }, { name: '현지 배송비', amount: Math.round(c.loc) }] }); toast(`견적 ${won(c.total)} 보냄`); };
  }
  $('#chatForm').onsubmit = e => { e.preventDefault(); PW.addChat(o.id, 'admin', e.target.text.value.trim()); toast('답변 보냄'); };
  $('#memoForm').onsubmit = e => { e.preventDefault(); o.adminMemo = e.target.memo.value; PW.save(); toast('메모 저장'); };
}

function openNewOrder() {
  const d = db();
  drawerOrder = null;
  openDrawer(`
    <h2>신청서 대리 작성</h2><p class="hint">회원이 전화·메신저로 알려 준 내용을 대신 넣습니다.</p>
    <form class="form" id="noForm" style="grid-template-columns:1fr 1fr;margin-top:14px">
      <label>회원<select name="member" required>${d.members.map(m => `<option value="${m.id}">${esc(m.box)} ${esc(m.name)}</option>`).join('')}</select></label>
      <label>운송방식<select name="method">${Object.entries(PW.METHODS).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('')}</select></label>
      <label class="wide">상품 (한 줄에 "중국 송장번호, 품목, 수량, 단가¥")<textarea name="items" rows="4" required placeholder="SF1234567890, 니트 가디건, 2, 89"></textarea></label>
      <div class="wide checks">${d.settings.addons.filter(a => a.pick).map(a => `<label class="chk"><input type="checkbox" name="ad" value="${a.code}"> ${esc(a.name)} <span class="muted">${won(a.price)}</span></label>`).join('')}</div>
      <label class="wide">센터 요청사항<input name="memo"></label>
      <label class="chk wide"><input type="checkbox" name="auto"> 예치금 자동결제</label>
      <button class="btn wide">접수신청으로 만들기</button>
    </form>`);
  $('#noForm').onsubmit = e => {
    e.preventDefault(); const f = e.target, m = PW.member(f.member.value);
    const items = f.items.value.split('\n').map(l => l.split(',').map(s => s.trim())).filter(a => a.length >= 2 && a[1]).map(([tracking, name, qty, price]) => ({ tracking, name, nameEn: '', category: '기타', qty: +qty || 1, price: +price || 0, shop: '', carrier: '' }));
    if (!items.length) return toast('상품을 "송장, 품목, 수량, 단가" 꼴로 넣어 주십시오', true);
    const id = PW.createOrder({ memberId: m.id, methodId: f.method.value, items, autoPay: f.auto.checked, centerMemo: f.memo.value, actor: ME,
      addons: $$('[name=ad]:checked', f).map(c => ({ code: c.value, qty: 1 })),
      receiver: { kind: m.kind, nameKo: m.name, nameEn: m.nameEn, phone: m.phone, pccc: m.pccc, bizNo: m.bizNo, zip: m.zip, addr: m.addr, memo: '' } }, true);
    toast(`${id} 만듦`); openOrder(id);
  };
}

/* ---------- 입고·노데이타 ---------- */
function rackOpts(sel) { return `<option value="">랙 없음</option>` + db().racks.map(r => `<option ${r.code === sel ? 'selected' : ''}>${esc(r.code)}</option>`).join(''); }
function viewInbound() {
  const d = db(), open = d.nodata.filter(n => n.state === 'OPEN'), t = PW.today();
  const recent = [...d.packages].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30);
  const mopts = d.members.map(m => `<option value="${m.id}">${esc(m.box)} ${esc(m.name)}</option>`).join('');
  return `
  <div class="card">
    <h2>입고 스캔 <span class="sub">송장을 찍으면 주문을 찾아 입고 처리합니다 · 현장에서는 <a href="m/">작업자 모바일</a></span></h2>
    <form class="form" id="inForm" autocomplete="off">
      <label class="wide">중국 송장번호<input name="tracking" required placeholder="바코드 찍거나 입력 후 Enter"></label>
      <label>택배사<select name="carrier">${PW.CN_CARRIERS.map(c => `<option>${c}</option>`).join('')}</select></label>
      <label>무게(kg)<input name="weight" type="number" step="0.01" min="0"></label>
      <label>착불비(¥)<input name="cod" type="number" step="0.1" min="0"></label>
      <label>랙<select name="rack">${rackOpts(ui.lastRack)}</select></label>
      <label>운송장의 사서함<input name="box" placeholder="주문을 못 찾을 때"></label>
      <label class="wide">메모<input name="memo" placeholder="파손·수량 차이 등"></label>
      <button class="btn">입고 등록</button>
    </form>
    <p class="match" id="inMatch"></p>
  </div>
  ${open.length ? `<div class="card">
    <h2>주인 모르는 화물 ${open.length}건 <span class="sub">회원을 지정하고 그 회원의 주문에 붙입니다</span></h2>
    <div class="tablewrap"><table><thead><tr><th>입고</th><th>송장번호</th><th>사서함 표기</th><th class="num">무게</th><th>랙</th><th>메모</th><th>회원</th><th>붙일 주문</th><th></th></tr></thead>
    <tbody>${open.map(n => {
      const m = PW.member(n.memberId), os = m ? PW.myOrders(m.id).filter(o => ['REQ', 'IN_PROG', 'IN_DONE', 'NOT_ARRIVED', 'TEMP'].includes(o.status)) : [];
      return `<tr><td class="muted">${esc(n.at.slice(5))}</td><td class="mono">${esc(n.tracking)}</td><td class="mono">${esc(n.box) || '<span class="muted">없음</span>'}</td><td class="num">${n.weight}kg</td><td class="mono">${esc(n.rack)}</td><td class="muted">${esc(n.memo)}${n.claim ? ` <span class="tag warn">${esc(PW.member(n.claim.memberId)?.name)} 회원이 자기 것이라고 신청</span>` : ''}</td>
        <td><select data-nd-m="${n.id}"><option value="">회원 지정…</option>${mopts.replace(`value="${n.memberId}"`, `value="${n.memberId}" selected`)}</select></td>
        <td>${m ? `<select data-nd-o="${n.id}"><option value="">주문 고르기…</option>${os.map(o => `<option value="${o.id}">${o.id} ${esc(o.items[0]?.name)} (${st(o.status)})</option>`).join('')}</select>` : ''}</td>
        <td><button class="btn sm sub" data-nd-x="${n.id}">폐기</button></td></tr>`;
    }).join('')}</tbody></table></div></div>` : ''}
  <div class="card">
    <h2>최근 입고 <span class="sub">오늘 ${d.packages.filter(p => p.at.startsWith(t)).length}건</span></h2>
    <div class="tablewrap"><table><thead><tr><th>입고</th><th>송장번호</th><th>택배사</th><th>회원</th><th class="num">무게</th><th>랙</th><th>주문</th><th>작업자</th></tr></thead>
    <tbody>${recent.map(p => { const m = PW.member(p.memberId); return `<tr><td class="muted">${esc(p.at.slice(5))}</td><td class="mono">${esc(p.tracking)}</td><td>${esc(p.carrier)}</td><td>${m ? esc(m.name) : '<span class="tag bad">미확인</span>'}</td><td class="num">${p.weight || ''}${p.weight ? 'kg' : ''}</td><td class="mono">${esc(p.rack)}</td>
      <td>${p.orderId ? `<a href="#" data-open="${p.orderId}" class="mono">${esc(p.orderId)}</a>` : ''}</td><td class="muted">${esc(p.worker)}</td></tr>`; }).join('')}</tbody></table></div>
  </div>`;
}
after.inbound = () => {
  const f = $('#inForm'), match = $('#inMatch');
  const show = () => {
    const trk = f.tracking.value.trim(), hit = trk && PW.findByTracking(trk);
    if (!trk) return (match.textContent = '');
    if (db().packages.some(p => norm(p.tracking) === norm(trk))) { match.className = 'match warn'; match.textContent = '이미 입고된 송장입니다'; }
    else if (hit) { const m = PW.member(hit.order.memberId); match.className = 'match ok'; match.textContent = `${hit.order.id} · ${m.box} ${m.name} · ${hit.item.name} (${PW.arrived(hit.order) + 1}/${hit.order.items.length}번째)${addonText(hit.order).length ? ' · ' + addonText(hit.order).join(', ') : ''}`; }
    else { const m = PW.memberByBox(f.box.value); match.className = 'match warn'; match.textContent = m ? `주문 없음 · ${m.box} ${m.name} 회원의 주인 모르는 화물로 입고` : '주문·회원을 못 찾음 → 주인 모르는 화물로 입고'; }
  };
  f.tracking.oninput = show; f.box.oninput = show; f.tracking.focus();
  f.onsubmit = e => {
    e.preventDefault(); ui.lastRack = f.rack.value;
    const r = PW.scanInbound({ tracking: f.tracking.value.trim(), carrier: f.carrier.value, weight: f.weight.value, cod: f.cod.value, rack: f.rack.value, box: f.box.value.trim(), memo: f.memo.value.trim(), worker: ME });
    if (r.kind === 'dup') return toast('이미 입고된 송장입니다', true);
    toast(r.kind === 'order' ? (r.done ? `${r.order.id} 상품 모두 도착 → 입고완료` : `${r.order.id} 입고 ${r.arrived}/${r.total}`) : '주인 모르는 화물로 입고', r.kind === 'nodata');
  };
  $$('[data-nd-m]').forEach(s => s.onchange = () => { if (s.value) { PW.assignNodata(s.dataset.ndM, s.value); toast('회원 지정'); } });
  $$('[data-nd-o]').forEach(s => s.onchange = () => { if (s.value && PW.matchNodata(s.dataset.ndO, s.value, 999, ME)) toast(`${s.value} 에 붙임`); });
  $$('[data-nd-x]').forEach(b => b.onclick = () => { if (confirm('이 화물을 폐기 처리합니다.')) { PW.discardNodata(b.dataset.ndX); toast('폐기 처리'); } });
};

/* ---------- 포장·운임 ---------- */
const packDraft = {}; // 주문별 입력 중인 박스
function viewPack() {
  const ready = by('IN_DONE'), packing = by('PACK'), d = db();
  const rateLine = d.settings.rates.map(r => `${PW.METHODS[r.methodId].name} ${won(r.base)} + ${PW.METHODS[r.methodId].unit}당 ${won(r.per)}`).join(' · ');
  return `
  <p class="hint topnote">${esc(rateLine)} · 해운은 실무게, 항공은 실무게와 부피무게(가로×세로×높이÷${PW.VOL_DIVISOR}) 중 큰 쪽</p>
  ${ready.length ? `<div class="card"><h2>포장 기다림 ${ready.length}건</h2><div class="tablewrap"><table><thead><tr><th>주문번호</th><th>회원</th><th>운송</th><th>상품</th><th>랙</th><th>부가서비스</th><th>센터 요청</th><th></th></tr></thead>
    <tbody>${ready.map(o => `<tr class="click" data-open="${o.id}"><td class="mono">${o.id}</td><td>${mname(o)}</td><td>${esc(method(o))}</td><td>${o.items.length}줄 · ${o.items.reduce((s, i) => s + i.qty, 0)}개</td><td class="mono">${esc(o.rack)}</td><td>${esc(addonText(o).join(', '))}</td><td class="muted">${esc(o.centerMemo)}</td>
      <td><button class="btn sm" data-act="pack" data-id="${o.id}">포장 시작</button></td></tr>`).join('')}</tbody></table></div></div>` : ''}
  ${packing.map(o => {
    const boxes = packDraft[o.id] || (packDraft[o.id] = [{ w: o.items.reduce((s, i) => s + (i.inWeight || 0), 0) || '', l: '', wd: '', h: '' }]);
    return `<div class="card pack" data-pack="${o.id}">
      <h2><a href="#" data-open="${o.id}" class="mono">${o.id}</a> ${mname(o)} <span class="sub">${esc(method(o))} · 상품 ${o.items.reduce((s, i) => s + i.qty, 0)}개 · 랙 ${esc(o.rack) || '없음'}${o.centerMemo ? ' · 요청: ' + esc(o.centerMemo) : ''}</span></h2>
      <div class="packgrid">
        <div>
          <table class="boxes"><thead><tr><th>박스</th><th>실무게(kg)</th><th>가로(cm)</th><th>세로</th><th>높이</th><th class="num">부피무게</th><th></th></tr></thead>
          <tbody>${boxes.map((b, i) => `<tr><td>${i + 1}</td>${['w', 'l', 'wd', 'h'].map(k => `<td><input type="number" step="0.01" min="0" data-b="${i}" data-k="${k}" value="${b[k]}"></td>`).join('')}<td class="num" data-vol="${i}"></td><td>${boxes.length > 1 ? `<button class="btn sm sub" data-del="${i}">빼기</button>` : ''}</td></tr>`).join('')}</tbody></table>
          <button class="btn sm sub" data-add>+ 박스 추가</button>
          <div class="checks">${d.settings.addons.filter(a => a.code !== 'MULTIBOX').map(a => { const has = (o.addons || []).find(x => x.code === a.code); return `<label class="chk"><input type="checkbox" data-ad="${a.code}" ${has ? 'checked' : ''}> ${esc(a.name)}${a.perQty ? ` <input type="number" min="1" class="qty" data-adq="${a.code}" value="${has?.qty || 1}">` : ''}</label>`; }).join('')}</div>
        </div>
        <div class="sum" data-sum></div>
      </div>
    </div>`;
  }).join('')}
  ${!ready.length && !packing.length ? '<div class="card"><p class="lead ok">포장할 주문 없음</p></div>' : ''}`;
}
after.pack = () => {
  $$('[data-pack]').forEach(card => {
    const o = PW.order(card.dataset.pack), boxes = packDraft[o.id];
    const addons = () => $$('[data-ad]:checked', card).map(c => ({ code: c.dataset.ad, qty: +($(`[data-adq="${c.dataset.ad}"]`, card)?.value || 1) }));
    const upd = () => {
      const f = PW.calcFee({ centerId: o.centerId, methodId: o.methodId, boxes, addons: addons(), extras: PW.codExtras(o) });
      boxes.forEach((b, i) => ($(`[data-vol="${i}"]`, card).textContent = PW.volWeight(b) ? PW.volWeight(b).toFixed(2) + 'kg' : ''));
      $('[data-sum]', card).innerHTML = `<dl class="dl tight"><dt>실무게</dt><dd>${f.realW}kg</dd><dt>부피무게</dt><dd>${f.volW}kg</dd><dt>적용</dt><dd><b>${f.applyW}${f.unit}</b></dd><dt>배송비</dt><dd>${won(f.ship)}</dd>
        ${f.lines.map(l => `<dt>${esc(l.name)}${l.qty > 1 ? ' ×' + l.qty : ''}</dt><dd>${won(l.amount)}</dd>`).join('')}</dl>
        <p class="total">${won(f.total)}</p><button class="btn" data-bill ${f.applyW ? '' : 'disabled'}>운임 청구</button>
        <p class="hint">${o.autoPay ? '자동결제 회원 — 예치금이 넉넉하면 바로 결제됩니다' : '수동결제 회원 — 결제대기로 넘어갑니다'}</p>`;
      $('[data-bill]', card).onclick = () => {
        if (boxes.some(b => !(+b.w > 0))) return toast('박스마다 실무게를 넣어 주십시오', true);
        if (o.methodId !== 'SEA' && boxes.some(b => !(+b.l > 0 && +b.wd > 0 && +b.h > 0))) return toast('가로·세로·높이를 넣어 주십시오', true);
        o.addons = addons(); const ch = PW.addCharge(o.id, { type: 'SHIP', boxes: boxes.map(b => ({ w: +b.w, l: +b.l || 0, wd: +b.wd || 0, h: +b.h || 0 })), addons: o.addons, actor: ME });
        delete packDraft[o.id]; toast(`${o.id} 운임 ${won(ch.amount)} 청구 → ${st(PW.order(o.id).status)}`);
      };
    };
    $$('[data-b]', card).forEach(i => i.oninput = () => { boxes[+i.dataset.b][i.dataset.k] = i.value; upd(); });
    $$('[data-ad],[data-adq]', card).forEach(i => i.oninput = upd);
    $('[data-add]', card).onclick = () => { boxes.push({ w: '', l: '', wd: '', h: '' }); render(); };
    $$('[data-del]', card).forEach(b => b.onclick = () => { boxes.splice(+b.dataset.del, 1); render(); });
    upd();
  });
};

/* ---------- 결제·입금 ---------- */
function viewPay() {
  const c = counts(), d = db();
  const recent = [...d.payments].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 15);
  const ML = { deposit: '예치금', bank: '무통장', card: '카드' };
  return `
  ${c.deposit.length ? `<div class="card"><h2>무통장 충전 신청 ${c.deposit.length}건 <span class="sub">통장에 들어온 것을 확인하고 누릅니다 · 확인하면 자동결제 주문이 바로 결제됩니다</span></h2>
    <table><thead><tr><th>신청</th><th>회원</th><th>입금자명</th><th class="num">금액</th><th></th></tr></thead><tbody>${c.deposit.map(r => { const m = PW.member(r.memberId); return `<tr><td class="muted">${esc(r.at.slice(5))}</td><td>${esc(m.name)} <span class="muted mono">${esc(m.box)}</span></td><td>${esc(r.depositor)}${(r.orderIds || []).length ? ` <span class="muted">→ ${r.orderIds.join(', ')} 결제</span>` : ''}</td><td class="num"><b>${won(r.amount)}</b></td><td><button class="btn sm" data-dep="${r.id}">입금 확인</button></td></tr>`; }).join('')}</tbody></table></div>` : ''}
  <div class="card"><h2>결제 대기 ${c.unpaid.length}건 ${c.unpaid.length ? `<span class="sub">${won(c.unpaid.reduce((s, o) => s + PW.due(o), 0))}</span>` : ''}</h2>
    ${c.unpaid.length ? `<div class="tablewrap"><table><thead><tr><th>주문번호</th><th>회원</th><th>비용</th><th class="num">금액</th><th class="num">예치금</th><th>기다린 날</th><th></th></tr></thead><tbody>${c.unpaid.map(o => {
      const m = PW.member(o.memberId), due = PW.due(o), ch = PW.openCharges(o), days = Math.floor((Date.now() - new Date(ch[0].created.replace(' ', 'T'))) / 864e5);
      return `<tr class="click" data-open="${o.id}"><td class="mono">${o.id}</td><td>${mname(o)}</td><td>${ch.map(x => PW.CHARGE_TYPE[x.type]).join(', ')}</td><td class="num"><b>${won(due)}</b></td><td class="num ${m.balance >= due ? '' : 'muted'}">${won(m.balance)}</td><td>${days ? days + '일' : '오늘'}</td>
        <td><span class="inline"><button class="btn sm" data-pay="bank" data-id="${o.id}">입금 확인</button>${m.balance >= due ? `<button class="btn sm sub" data-pay="deposit" data-id="${o.id}">예치금 차감</button>` : ''}</span></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="empty">없음</p>'}</div>
  <div class="card"><h2>최근 결제</h2>${recent.length ? `<table><thead><tr><th>시각</th><th>주문</th><th>회원</th><th>구분</th><th>방법</th><th class="num">금액</th></tr></thead><tbody>${recent.map(p => `<tr><td class="muted">${esc(p.at.slice(5))}</td><td><a href="#" data-open="${p.orderId}" class="mono">${p.orderId}</a></td><td>${esc(PW.member(p.memberId)?.name)}</td><td>${PW.CHARGE_TYPE[p.type]}</td><td>${ML[p.method]}</td><td class="num">${won(p.amount)}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">없음</p>'}</div>`;
}
after.pay = () => {
  $$('[data-dep]').forEach(b => b.onclick = () => { if (PW.confirmDeposit(b.dataset.dep, ME)) toast('입금 확인 · 예치금 충전'); });
  $$('[data-pay]').forEach(b => b.onclick = e => { e.stopPropagation(); const r = PW.pay(b.dataset.id, { method: b.dataset.pay, actor: ME }); if (say(r)) toast(`${b.dataset.id} 결제 ${won(r.amount)} 확인`); });
};

/* ---------- 출고 ---------- */
function viewShip() {
  const list = [...by('OUT_READY'), ...by('PAID')], hold = by('HOLD');
  return `
  <div class="card"><h2>출고할 주문 ${list.length}건 <span class="sub">국내 운송장 번호를 넣고 출고 완료</span></h2>
    ${list.length ? `<div class="tablewrap"><table><thead><tr><th>주문번호</th><th>회원</th><th>받는 곳</th><th class="num">박스·무게</th><th>상태</th><th>택배사</th><th>운송장번호</th><th></th></tr></thead><tbody>${list.map(o => `<tr>
      <td><a href="#" data-open="${o.id}" class="mono">${o.id}</a></td><td>${mname(o)}</td><td class="muted">${PW.destText(o) ? `<span class="tag">${esc(PW.destText(o))}</span> ` : ''}${esc(o.receiver.addr)}</td>
      <td class="num">${o.boxes.length}박스 · ${o.boxes.reduce((s, b) => s + (+b.w || 0), 0).toFixed(1)}kg</td><td>${stTag(o.status)}</td>
      <td><select data-kc="${o.id}">${PW.KR_CARRIERS.map(c => `<option ${c === o.krCarrier ? 'selected' : ''}>${c}</option>`).join('')}</select></td>
      <td><input class="mono w" data-kt="${o.id}" value="${esc(o.krTracking)}" placeholder="운송장번호"></td>
      <td><span class="inline"><button class="btn sm" data-out="${o.id}">출고 완료</button><button class="btn sm sub" data-hold="${o.id}">보류</button></span></td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">없음</p>'}</div>
  ${hold.length ? `<div class="card"><h2>출고 보류 ${hold.length}건</h2><table><tbody>${hold.map(o => `<tr class="click" data-open="${o.id}"><td class="mono">${o.id}</td><td>${mname(o)}</td><td class="muted">${esc(o.log[o.log.length - 1]?.text)}</td><td><button class="btn sm sub" data-act="to:PAID" data-id="${o.id}">보류 풀기</button></td></tr>`).join('')}</tbody></table></div>` : ''}
  <div class="card"><h2>운송장 한꺼번에 넣기 <span class="sub">엑셀에서 "주문번호 · 운송장번호" 두 열을 복사해 붙여넣기</span></h2>
    <form id="bulkTrk"><textarea name="t" rows="4" style="width:100%" placeholder="PW2600002	684000000001&#10;PW2600003	684000000002"></textarea>
    <div class="inline" style="margin-top:8px"><select name="c">${PW.KR_CARRIERS.map(c => `<option>${c}</option>`).join('')}</select><label class="chk"><input type="checkbox" name="done" checked> 넣으면서 출고 완료</label><button class="btn">넣기</button></div></form></div>`;
}
after.ship = () => {
  $$('[data-out]').forEach(b => b.onclick = () => {
    const id = b.dataset.out, no = $(`[data-kt="${id}"]`).value.trim();
    if (!no) return toast('운송장번호를 넣어 주십시오', true);
    PW.setKrTracking(id, $(`[data-kc="${id}"]`).value, no, ME);
    if (say(PW.shipOut(id, ME))) toast(`${id} 출고 완료`);
  });
  $$('[data-hold]').forEach(b => b.onclick = () => { const why = prompt('보류 까닭'); if (why !== null && say(PW.setStatus(b.dataset.hold, 'HOLD', ME, { memo: why }))) toast('출고 보류'); });
  $('#bulkTrk').onsubmit = e => {
    e.preventDefault(); const f = e.target; let ok = 0; const bad = [];
    f.t.value.split('\n').map(l => l.trim().split(/[\t,\s]+/)).filter(a => a[0]).forEach(([id, no]) => {
      const o = PW.order(id);
      if (!o || !no || !['PAID', 'OUT_READY'].includes(o.status)) return bad.push(id);
      PW.setKrTracking(id, f.c.value, no, ME); if (f.done.checked) PW.shipOut(id, ME); ok++;
    });
    toast(bad.length ? `${ok}건 넣음 · ${bad.length}건 못 넣음 (${bad.join(', ')} — 주문 없음 또는 결제 전)` : `${ok}건 넣음`, !!bad.length);
  };
};

/* ---------- 회원 ---------- */
function viewMembers() {
  const d = db(), q = norm(ui.mq), rows = d.members.filter(m => !q || [m.box, m.name, m.phone, m.pccc, m.loginId].some(v => norm(v).includes(q)));
  const inq = PW.openInquiries();
  return `${inq.length ? `<div class="card"><h2>답변 기다리는 1:1 문의 ${inq.length}건</h2>${inq.map(x => `<form class="inq" data-inq="${x.member.id}|${x.q.id}"><p><b>${esc(x.q.title || x.q.cat)}</b> <span class="muted">${esc(x.member.name)} · ${esc((x.q.at || '').slice(5))}${x.q.cat ? ' · ' + esc(x.q.cat) : ''}</span></p><p>${esc(x.q.text)}</p><div class="inline"><input name="a" placeholder="답변" required style="flex:1;width:auto"><button class="btn sm">답변 보내기</button></div></form>`).join('')}</div>` : ''}
  <div class="card">
    <div class="toolbar"><h2 style="margin:0">회원 ${d.members.length}명</h2><input type="search" id="mq" placeholder="사서함·이름·전화" value="${esc(ui.mq)}"></div>
    <div class="tablewrap"><table><thead><tr><th>사서함</th><th>이름</th><th>등급</th><th>전화</th><th>통관부호</th><th class="num">진행 중</th><th class="num">출고 누계</th><th class="num">예치금</th><th>가입일</th></tr></thead>
    <tbody>${rows.map(m => { const os = PW.myOrders(m.id), g = d.settings.grades.find(x => x.no === m.grade);
      return `<tr class="click" data-member="${m.id}"><td class="mono"><b>${esc(m.box)}</b></td><td>${esc(m.name)}${m.kind === 'biz' ? ' <span class="tag gray">사업자</span>' : ''}</td><td>${esc(g?.name)}</td><td>${esc(m.phone)}</td><td class="mono">${esc(m.pccc || m.bizNo)}</td>
        <td class="num">${os.filter(o => !['OUT_DONE', 'CANCEL', 'TEMP', 'EXTRA_PAID'].includes(o.status)).length || ''}</td><td class="num">${os.filter(o => o.shippedAt).length || ''}</td><td class="num">${won(m.balance)}</td><td class="muted">${esc(m.joined.slice(0, 10))}</td></tr>`; }).join('')}</tbody></table></div></div>`;
}
after.members = () => {
  const q = $('#mq'); q.oninput = () => { ui.mq = q.value; const p = q.selectionStart; render(); const n = $('#mq'); n.focus(); n.setSelectionRange(p, p); };
  $$('[data-member]').forEach(tr => tr.onclick = () => openMember(tr.dataset.member));
  $$('[data-inq]').forEach(f => f.onsubmit = e => { e.preventDefault(); const [m, q] = f.dataset.inq.split('|'); if (PW.answerInquiry(m, q, f.a.value.trim())) toast('답변 보냄'); });
};
function openMember(id) {
  const m = PW.member(id), d = db(), led = d.ledger.filter(l => l.memberId === id).reverse(), os = PW.myOrders(id);
  const KIND = { CHARGE: '충전', USE: '사용', REFUND: '환불', ADJ: '조정' };
  drawerOrder = null;
  openDrawer(`<h2>${esc(m.name)} <span class="mono muted">${esc(m.box)}</span></h2>
    <dl class="dl"><dt>아이디</dt><dd>${esc(m.loginId)}</dd><dt>전화</dt><dd>${esc(m.phone)}</dd><dt>주소</dt><dd>${esc(m.zip)} ${esc(m.addr)}</dd><dt>통관</dt><dd class="mono">${m.kind === 'biz' ? '사업자 ' + esc(m.bizNo) : esc(m.pccc)}</dd><dt>예치금</dt><dd><b>${won(m.balance)}</b></dd></dl>
    <h3>예치금 넣기·빼기</h3>
    <form class="form" id="adjForm"><label>금액(원, 빼려면 -)<input name="amount" type="number" required></label><label class="wide">까닭<input name="memo" required placeholder="무통장 입금 확인, 환불 등"></label><button class="btn sub">반영</button></form>
    <h3>예치금 장부</h3>
    ${led.length ? `<table><thead><tr><th>시각</th><th>구분</th><th>내용</th><th class="num">금액</th><th class="num">잔액</th></tr></thead><tbody>${led.map(l => `<tr><td class="muted">${esc(l.at.slice(5))}</td><td>${KIND[l.kind]}</td><td class="muted">${l.orderId ? l.orderId + ' ' : ''}${esc(l.memo)}</td><td class="num">${l.amount > 0 ? '+' : ''}${won(l.amount)}</td><td class="num">${won(l.balance)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">내역 없음</p>'}
    <h3>주문 ${os.length}건</h3>
    <table><tbody>${os.map(o => `<tr class="click" data-open="${o.id}"><td class="mono">${o.id}</td><td class="muted">${o.created.slice(5, 10)}</td><td>${esc(o.items[0]?.name)}</td><td>${stTag(o.status)}</td></tr>`).join('')}</tbody></table>`);
  $('#adjForm').onsubmit = e => { e.preventDefault(); const n = Math.round(+e.target.amount.value); if (!n) return; if (m.balance + n < 0) return toast('잔액보다 많이 뺄 수 없습니다', true); PW.adjustDeposit(id, n, e.target.memo.value, n > 0 ? 'CHARGE' : 'ADJ'); toast(`${won(n)} 반영`); openMember(id); };
  bindCommon();
}

/* ---------- 정산 ---------- */
function viewSettle() {
  const d = db(), t = PW.today();
  const P = { today: ['오늘', p => p.at.startsWith(t)], month: ['이번 달', p => p.at.slice(0, 7) === t.slice(0, 7)], all: ['전체', () => true] };
  const pays = d.payments.filter(P[ui.period][1]), sum = a => a.reduce((s, p) => s + p.amount, 0);
  const byType = {}, byDay = {};
  pays.forEach(p => { byType[p.type] = (byType[p.type] || 0) + p.amount; const k = p.at.slice(0, 10); byDay[k] = byDay[k] || { n: 0, a: 0 }; byDay[k].n++; byDay[k].a += p.amount; });
  const charge = d.ledger.filter(l => l.kind === 'CHARGE' && P[ui.period][1](l));
  const out = d.orders.filter(o => o.shippedAt && P[ui.period][1]({ at: o.shippedAt }));
  return `<div class="toolbar"><div class="tabs">${Object.entries(P).map(([k, [n]]) => `<button data-p="${k}" class="${ui.period === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
  <div class="card"><div class="kpi">
    <div><b>${won(sum(pays))}</b><span>결제 ${pays.length}건</span></div>
    <div><b>${won(sum(pays.filter(p => p.method === 'deposit')))}</b><span>그중 예치금 차감</span></div>
    <div><b>${won(charge.reduce((s, l) => s + l.amount, 0))}</b><span>예치금 충전 ${charge.length}건</span></div>
    <div><b>${out.length}건 · ${out.reduce((s, o) => s + o.boxes.reduce((x, b) => x + (+b.w || 0), 0), 0).toFixed(1)}kg</b><span>출고</span></div></div></div>
  <div class="grid2">
    <div class="card"><h2>날짜별</h2>${Object.keys(byDay).length ? `<table><thead><tr><th>날짜</th><th class="num">건</th><th class="num">금액</th></tr></thead><tbody>${Object.entries(byDay).sort((a, b) => b[0].localeCompare(a[0])).map(([k, v]) => `<tr><td>${k}</td><td class="num">${v.n}</td><td class="num">${won(v.a)}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">없음</p>'}</div>
    <div class="card"><h2>비용 종류별</h2>${Object.keys(byType).length ? `<table><tbody>${Object.entries(byType).map(([k, v]) => `<tr><td>${PW.CHARGE_TYPE[k]}</td><td class="num">${won(v)}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">없음</p>'}
      <h2 style="margin-top:18px">회원 예치금 잔액</h2><p class="total">${won(d.members.reduce((s, m) => s + m.balance, 0))}</p></div>
  </div>`;
}
after.settle = () => $$('[data-p]').forEach(b => b.onclick = () => { ui.period = b.dataset.p; render(); });

/* ---------- 설정 ---------- */
function viewSettings() {
  const d = db(), s = d.settings, tabs = ['요금', '부가서비스', '알림 문구', '랙·센터', '시험 자료'];
  const body = {
    '요금': () => `<h2>운임 요율 <span class="sub">운임 = 기본 + 단가 × 적용무게 · 숫자는 임시값</span></h2>
      <form id="rateForm"><table><thead><tr><th>센터</th><th>운송방식</th><th>기본(원)</th><th>단가(원)</th><th>최소 청구</th><th>올림 단위</th><th>예시</th></tr></thead><tbody>${s.rates.map((r, i) => {
        const ex = r.methodId === 'LCL' ? [{ w: 30, l: 100, wd: 100, h: 50 }] : [{ w: 2.4, l: 40, wd: 30, h: 20 }];
        return `<tr><td>${esc(PW.center(r.centerId).name)}</td><td>${PW.METHODS[r.methodId].name}</td>${['base', 'per', 'min', 'step'].map(k => `<td><input type="number" step="any" name="${k}${i}" value="${r[k]}" style="width:100px"></td>`).join('')}
          <td class="muted">${r.methodId === 'LCL' ? '0.5cbm' : '2.4kg·40×30×20'} → ${won(PW.calcFee({ centerId: r.centerId, methodId: r.methodId, boxes: ex }).ship)}</td></tr>`; }).join('')}</tbody></table>
      <div class="form" style="margin-top:14px"><label>위안 환율(원)<input type="number" name="fx" value="${s.fx.CNY}"></label><button class="btn">저장</button></div></form>
      <p class="hint">요금을 바꿔도 이미 청구한 주문은 그대로이고, 앞으로 청구하는 건부터 새 요금을 씁니다.</p>
      <h2 style="margin-top:22px">출항 일정 <span class="sub">고객 사이트 배송 안내에 그대로 보입니다</span></h2>
      <form id="schForm"><table><tbody>${s.schedule.map((x, i) => `<tr><td>${PW.METHODS[x.methodId].name}</td><td>${['일', '월', '화', '수', '목', '금', '토'].map((w, n) => `<label class="chk"><input type="checkbox" name="s${i}_${n}" ${x.days.includes(n) ? 'checked' : ''}> ${w}</label>`).join(' ')}</td></tr>`).join('')}</tbody></table><button class="btn" style="margin-top:10px">저장</button></form>
      <h2 style="margin-top:22px">회원 등급</h2><table><thead><tr><th>등급</th><th>출고 건수</th><th>구매대행 수수료</th></tr></thead><tbody>${s.grades.map(g => `<tr><td>${esc(g.name)}</td><td>${g.from}~${g.to > 9999 ? '' : g.to}건</td><td>${g.buyFee}%</td></tr>`).join('')}</tbody></table>`,
    '부가서비스': () => `<h2>부가서비스</h2><form id="addonForm"><table><thead><tr><th>이름</th><th>요금(원)</th><th>수량마다</th><th>신청서에 보임</th></tr></thead><tbody>${s.addons.map((a, i) => `<tr><td>${esc(a.name)}</td><td><input type="number" name="p${i}" value="${a.price}" style="width:110px"></td><td>${a.perQty ? '예' : ''}</td><td><input type="checkbox" name="k${i}" ${a.pick ? 'checked' : ''}></td></tr>`).join('')}</tbody></table><button class="btn" style="margin-top:12px">저장</button></form>`,
    '알림 문구': () => `<h2>알림 문구 <span class="sub">상태가 바뀔 때 회원에게 나가는 글 · 쓸 수 있는 칸: #{이름} #{주문번호} #{사서함} #{금액} #{택배사} #{운송장}</span></h2>
      <form id="noticeForm"><table><thead><tr><th>나가는 때</th><th>문구</th><th>보냄</th></tr></thead><tbody>${Object.entries(s.notices).map(([k, n]) => `<tr><td>${st(k)}</td><td><input name="t_${k}" value="${esc(n.text)}" style="width:100%"></td><td><input type="checkbox" name="o_${k}" ${n.on ? 'checked' : ''}></td></tr>`).join('')}</tbody></table><button class="btn" style="margin-top:12px">저장</button></form>
      <h2 style="margin-top:22px">최근 나간 알림</h2>${d.notices.length ? `<ul class="log">${[...d.notices].reverse().slice(0, 12).map(n => `<li><span class="muted">${esc(n.at.slice(5))} · ${esc(PW.member(n.memberId)?.name)}</span> ${esc(n.text)}</li>`).join('')}</ul>` : '<p class="empty">없음</p>'}`,
    '랙·센터': () => `<h2>센터</h2><dl class="dl">${s.centers.map(c => `<dt>${esc(c.name)}</dt><dd>${esc(c.addr)} · ${esc(c.tel)} <span class="muted">(회원에게 안내하는 창고 주소 — 사서함 번호를 뒤에 붙여 안내)</span></dd>`).join('')}</dl>
      <h2 style="margin-top:22px">랙 ${d.racks.length}칸</h2><div class="racks">${d.racks.map(r => { const os = d.orders.filter(o => o.rack === r.code && !['OUT_DONE', 'CANCEL', 'EXTRA_PAID'].includes(o.status)), nd = d.nodata.filter(n => n.rack === r.code && n.state === 'OPEN');
        return `<div class="rack ${os.length || nd.length ? 'used' : ''}" title="${esc([...os.map(o => o.id), ...nd.map(n => '주인 모름 ' + n.tracking)].join(', '))}"><b>${r.code}</b><span>${r.kind} · ${r.size}</span>${os.length + nd.length ? `<em>${os.length + nd.length}</em>` : ''}</div>`; }).join('')}</div>`,
    '시험 자료': () => `<h2>시험 자료</h2><p class="hint" style="margin:0 0 10px">지금 보이는 회원·주문은 가짜 자료입니다. 고객 사이트와 같은 자료를 씁니다.</p><button class="btn bad" id="reset">처음 상태로 되돌리기</button>`,
  };
  return `<div class="tabs big">${tabs.map(x => `<button data-st="${x}" class="${ui.setTab === x ? 'on' : ''}">${x}</button>`).join('')}</div><div class="card">${body[ui.setTab]()}</div>`;
}
after.settings = () => {
  const s = db().settings;
  $$('[data-st]').forEach(b => b.onclick = () => { ui.setTab = b.dataset.st; render(); });
  const on = (id, fn) => { const f = $(id); if (f) f.onsubmit = e => { e.preventDefault(); fn(e.target); PW.save(); toast('저장'); }; };
  on('#rateForm', f => { s.rates.forEach((r, i) => ['base', 'per', 'min', 'step'].forEach(k => { const v = +f[k + i].value; if (v > 0 || (k === 'base' && v >= 0)) r[k] = v; })); if (+f.fx.value > 0) s.fx.CNY = +f.fx.value; });
  on('#schForm', f => s.schedule.forEach((x, i) => (x.days = [0, 1, 2, 3, 4, 5, 6].filter(n => f[`s${i}_${n}`].checked))));
  on('#addonForm', f => s.addons.forEach((a, i) => { a.price = Math.max(0, +f['p' + i].value || 0); a.pick = f['k' + i].checked; }));
  on('#noticeForm', f => Object.keys(s.notices).forEach(k => { s.notices[k].text = f['t_' + k].value; s.notices[k].on = f['o_' + k].checked; }));
  const r = $('#reset'); if (r) r.onclick = () => { if (confirm('지금까지 넣은 자료를 지우고 처음 가짜 자료로 되돌립니다. 고객 사이트 쪽 자료도 함께 돌아갑니다.')) { PW.reset(); toast('처음 상태로 되돌림'); } };
};

/* ---------- 시작 ---------- */
document.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeDrawer(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });
window.addEventListener('hashchange', render);
render();
