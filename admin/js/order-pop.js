/* 포스트윙 관리자 3판 — 주문전체 화면에서 열리는 팝업 전부 (아름의 새 창 팝업 자리 = ADM.modal)
   제목·구역 순서·칸 이름·선택지·단추 글자는 아름 팝업 그대로. 아름에 없는 것은 각 팝업 맨 끝에만 덧붙인다.
   부르는 법: ADM.pop.shipCharge('PW2600004') 처럼 다른 파일에서 부른다. 꾸밈: admin/css/order-pop.css */
(function () {
  'use strict';
  const { $, $$, esc, won, num } = ADM;
  const P = ADM.pop;
  ADM.css('order-pop');

  /* ================= 자료 보탬 (다른 일꾼 파일에 같은 일을 하는 함수가 있으면 그쪽을 씀) ================= */
  const DONE = ['OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID', 'CANCEL', 'RET_DONE', 'REFUND_DONE'];
  const rackKind = r => String(r.kind || '일반').replace('노데이' + '타', '노데이터');   // 자료에 옛 글자가 남아 있어도 같은 쓰임으로 봄
  /* 빈 랙 찾기: 크기(소/중/대)와 쓰임(일반/노데이터)만 주면 비어 있는 첫 랙 */
  PW.freeRack = PW.freeRack || function (centerId, size, kind) {
    if (PW.emptyRacks) { const l = PW.emptyRacks(centerId, kind || '일반', size); if (l.length || kind !== '노데이터') return l[0] || null; }
    const db = PW.db, used = {};
    db.orders.forEach(o => { if (DONE.indexOf(o.status) < 0) { if (o.rack) used[o.rack] = 1; o.items.forEach(i => { if (i.rack) used[i.rack] = 1; }); } });
    db.nodata.forEach(n => { if (n.state === 'OPEN' && n.rack) used[n.rack] = 1; });
    db.packages.forEach(p => { if (!p.orderId && p.rack) used[p.rack] = 1; });
    return (db.racks || []).filter(r => (!centerId || !r.centerId || r.centerId === centerId) && r.use !== false && r.size === size && rackKind(r) === (kind || '일반') && !used[r.code])[0] || null;
  };
  /* 랙지정: 크기만 고르면 그 쓰임의 빈 랙을 자동 배정. key = 주문번호 또는 트래킹번호 */
  PW.rackBySize = PW.rackBySize || function (key, size, actor) {
    const db = PW.db, o = PW.order(key), n = PW.norm(key), p = !o && db.packages.filter(x => PW.norm(x.tracking) === n)[0];
    if (!o && !p) return { ok: false, why: '주문 또는 화물을 찾지 못했습니다' };
    const ord = o || (p.orderId && PW.order(p.orderId)) || null, kind = ord ? '일반' : '노데이터', cid = ord ? ord.centerId : p.centerId;
    const r = PW.freeRack(cid, size, kind); if (!r) return { ok: false, why: kind + '용 빈 랙이 없습니다 (크기 ' + size + ')' };
    const before = ord ? ord.rack : p.rack;
    if (PW.setRack) {   // 랙관리(설정)의 랙 기록에 남게 그쪽 함수로 넣음
      const x = PW.setRack(ord ? { orderId: ord.id } : { tracking: p.tracking }, r.code, actor); if (x && x.ok === false) return x;
      db.packages.forEach(k => { if (k === p || (ord && k.orderId === ord.id && (!k.rack || k.rack === before))) k.rack = r.code; });
      PW.save(); return { ok: true, rack: r.code };
    }
    if (ord) { ord.items.forEach(i => { if (i.state === 'ARRIVED' && (!i.rack || i.rack === before)) i.rack = r.code; }); ord.rack = r.code; PW._.log(ord, actor || '관리자', '랙지정 / 랙번호 : ' + (before || '') + ' → ' + r.code + ' (' + size + ')'); db.packages.forEach(x => { if (x.orderId === ord.id && (!x.rack || x.rack === before)) x.rack = r.code; }); }
    if (p) p.rack = r.code;
    if (!ord) db.nodata.forEach(x => { if (PW.norm(x.tracking) === n) x.rack = r.code; });
    PW.save(); return { ok: true, rack: r.code };
  };
  /* 입고스캔 기록 지우기(잘못 찍은 것): 화물 기록을 지우고 상품을 입고예정으로 돌림. 비용을 책정한 주문은 안 됨 */
  PW.deleteScan = PW.deleteScan || function (tracking, actor) {
    const db = PW.db, n = PW.norm(tracking), p = db.packages.filter(x => PW.norm(x.tracking) === n)[0];
    if (!p) return { ok: false, why: '입고 기록이 없는 트래킹번호입니다' };
    const o = p.orderId && PW.order(p.orderId);
    if (o && (o.charges.length || ['REQ', 'IN_PROG', 'IN_DONE', 'ERR_IN'].indexOf(o.status) < 0)) return { ok: false, why: PW.STATUS(o.status) + ' 주문의 입고 기록은 지울 수 없습니다' };
    db.packages = db.packages.filter(x => x !== p); db.nodata = db.nodata.filter(x => !(PW.norm(x.tracking) === n && x.state !== 'MATCHED'));
    if (o) {
      o.items.forEach(i => { if (PW.norm(i.tracking) === n || (i.subTrackings || []).some(s => PW.norm(s) === n)) { i.state = 'WAIT'; i.arrivedAt = ''; i.inWeight = 0; i.cod = 0; i.rack = ''; i.arrivedSubs = []; } });
      PW._.log(o, actor || '관리자', '입고스캔 삭제 / 트래킹번호 : ' + p.tracking);
      const some = o.items.some(i => i.state !== 'WAIT');
      PW.setStatus(o.id, some ? 'IN_PROG' : 'REQ', actor || '관리자', { system: true, noSave: true, notify: false });
    }
    PW.save(); return { ok: true };
  };

  /* ================= 공통 도구 ================= */
  const FX = () => PW.db.settings.fx || {};
  const fx = () => +FX().CNY || 195;
  const mem = o => PW.member(o.memberId) || {};
  const r2 = n => Math.round((+n || 0) * 100) / 100;
  const f2 = n => r2(n).toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const yuan = n => '¥' + f2(n);
  /* 위안 옆 괄호: 달러 환율이 있으면 아름처럼 달러, 없으면 원 */
  const sub$ = cny => (+FX().USD > 0 ? '( $ ' + f2(cny * fx() / FX().USD) + ' )' : '( ' + won(cny * fx()) + ' )');
  const qtySum = o => o.items.reduce((s, i) => s + (+i.qty || 0), 0);
  const amtSum = o => o.items.reduce((s, i) => s + (+i.qty || 0) * (+i.price || 0), 0);
  const mname = k => String((PW.METHODS[k] || {}).name || '').replace(/\s/g, '');
  const method = o => mname(o.methodId);
  const short = s => String(s || '').replace(/\s*센터$/, '');
  const cname = id => short((PW.center(id) || {}).name);
  const country = c => (PW.COUNTRY && PW.COUNTRY[(c || {}).country]) || ((c || {}).country === 'KR' ? '대한민국' : '중국');
  const arrive = () => PW.db.settings.arrive || { name: '인천 센터' };
  const centerLine = o => `<b>${esc(country(PW.center(o.centerId)))} - ${esc(cname(o.centerId))}</b> &nbsp;→&nbsp; <b>대한민국 - ${esc(short(arrive().name))}</b>`;
  const TYPE = o => (PW.orderKind ? PW.orderKind(o) : { delivery: '배송대행', buy: '구매대행' }[o.type] || '배송대행');
  const itemState = it => PW.ITEM_STATE[it.state] || it.state || '';
  const wareState = o => { if (PW.wareState) return PW.wareState(o); const a = PW.arrived(o); return a === 0 ? '입고예정' : a < o.items.length ? '부분입고' : '입고완료'; };
  const arr = v => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]);
  const sms = def => `<select data-sms><option value="Y" ${def === 'N' ? '' : 'selected'}>SMS 발송</option><option value="N" ${def === 'N' ? 'selected' : ''}>SMS 발송안함</option></select>`;
  const smsOn = body => { const s = $('[data-sms]', body); return !!s && s.value === 'Y'; };
  const FOOT = (save, pre) => `<div class="modal__foot op-noprint">${pre || ''}${save ? `<button class="btn fill" data-save>${save}</button>` : ''}<button class="btn" data-close>닫 기</button></div>`;
  const sec = t => `<div class="op-sec">${t}</div>`;
  const NOIMG = '<span class="op-thumb op-thumb--no">NO IMAGE</span>';
  const thumb = it => (it && it.img ? `<img class="op-thumb" src="${esc(it.img)}" alt="">` : NOIMG);
  const cats = () => (PW.db.settings.categories || []).map(c => (c && typeof c === 'object' ? c.name || c.title || '' : c)).filter(Boolean);

  function need(id) { const o = PW.order(id); if (!o) ADM.toast('주문을 찾을 수 없습니다: ' + (id || ''), true); return o; }
  /* 팝업 열기. 안쪽을 다시 그려도 [data-close] 가 먹게 묶어 둠 */
  function pop(title, width) {
    const body = ADM.modal(title, '', { width: width || 1000 }); body.classList.add('op');
    body.addEventListener('click', e => { if (e.target.closest('[data-close]')) ADM.closeModal(body); });
    return body;
  }
  /* 발송안함이면 그 처리 동안 알림을 막음(상태가 바뀔 때 저절로 나가는 알림) */
  function withSms(send, fn) {
    if (send) return fn();
    const mute = () => true; PW.hooks.notify.unshift(mute);
    try { return PW.noNotify ? PW.noNotify(fn) : fn(); } finally { const i = PW.hooks.notify.indexOf(mute); if (i >= 0) PW.hooks.notify.splice(i, 1); }
  }
  /* 상태 변화 없이 보내는 알림(문의 답변·화물 운송장 등) */
  function sendSms(o, code, text) {
    const n0 = PW.db.notices.length;
    try {
      if (PW.sendNotice && PW.notifyTpl && PW.notifyTpl(code)) PW.sendNotice(o.memberId, code, {}, { orderId: o.id, by: ADM.ME, force: true });
      if (PW.db.notices.length === n0 && PW.sendSms) PW.sendSms([o.memberId], text, { by: ADM.ME, orderId: o.id });
    } catch (e) { console.error(e); }
    if (PW.db.notices.length === n0) PW.db.notices.push({ id: PW._.uid('n'), at: PW.now(), memberId: o.memberId, orderId: o.id, tpl: code, text: text, read: false });
    PW.save();
  }
  /* 아름 「주문번호 : X」 머리 표 (묶음·나눔·주문문의 공통) */
  const BH = '<td>신청구분<br>출고여부</td><td>배송센터<br>운송방식</td><td>수취인</td><td>트래킹수<br>입고수</td><td>수량<br>총액</td><td>랙번호</td><td>입고상태<br>진행상태</td><td>일자</td>';
  const bundleCells = (o, kind) => `<td><span class="muted bold">${esc(TYPE(o))}</span><br><b class="red">${o.autoPay ? '자동결제' : '수동결제'}</b></td>
    <td><b>${esc(cname(o.centerId))}</b><br><b>${esc(method(o))}</b></td><td>${esc((o.receiver || {}).nameKo || '')}${kind ? `<br>(${(o.receiver || {}).kind === 'biz' ? '사업자' : '개인'})` : ''}</td>
    <td><b>${o.items.filter(i => i.tracking).length}</b><br><b>${PW.arrived(o)}</b></td><td><b class="red">${num(qtySum(o))} / ${yuan(amtSum(o))}</b><br>${sub$(amtSum(o))}</td><td>${esc(o.rack || '')}</td>
    <td>${esc(wareState(o))}<br><b>${esc(PW.STATUS(o.status))}</b></td><td>${esc(o.created)}<br>${esc(o.updated)}</td>`;
  const baseHead = o => `<table class="list op-base"><tr><td colspan="8" class="op-big">주문번호 : ${esc(o.id)}</td></tr><tr class="op-sub">${BH}</tr><tr>${bundleCells(o)}</tr></table>`;
  function bindCommon(body, o) {
    $$('[data-photo]', body).forEach(b => (b.onclick = () => P.photo(b.dataset.photo)));
    const ms = $('[data-memo-save]', body);
    if (ms) ms.onclick = () => { const v = $('[data-memo]', body).value.trim(); if (PW.setAdminMemo) PW.setAdminMemo(o.id, v, ADM.ME); else { o.adminMemo = v; PW._.log(o, ADM.ME, '관리자메모 : ' + (v || '(지움)')); PW.save(); } ADM.toast('관리자 메모를 저장했습니다'); };
  }
  const memoRow = (o, span) => `<tr><th>관리자 메모</th><td colspan="${span}" class="l"><div class="op-row"><input type="text" data-memo value="${esc(o.adminMemo || '')}" style="flex:1"><button class="btn fill" data-memo-save>저장</button></div></td></tr>`;
  const photoBtn = it => { if (!it.tracking) return ''; const n = PW.db.packages.filter(p => PW.norm(p.tracking) === PW.norm(it.tracking)).reduce((s, p) => s + (p.photos || []).length, 0) + (it.photos || []).length; return `<button class="btn" data-photo="${esc(it.tracking)}">실사보기${n ? ' ' + n : ''}</button>`; };

  /* 바코드(Code 39) 그림 */
  const C39 = { 0: 'nnnwwnwnn', 1: 'wnnwnnnnw', 2: 'nnwwnnnnw', 3: 'wnwwnnnnn', 4: 'nnnwwnnnw', 5: 'wnnwwnnnn', 6: 'nnwwwnnnn', 7: 'nnnwnnwnw', 8: 'wnnwnnwnn', 9: 'nnwwnnwnn',
    A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn', F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn', K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn',
    N: 'nnnnwnnww', O: 'wnnnwnnwn', P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn', U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn', Z: 'nwwnwnnnn',
    '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '*': 'nwnnwnwnn' };
  function barcode(text, h) {
    const s = '*' + String(text || '').toUpperCase().replace(/[^0-9A-Z\-. ]/g, '') + '*'; let x = 0, bars = '';
    s.split('').forEach(ch => { (C39[ch] || C39['-']).split('').forEach((e, i) => { const w = e === 'w' ? 3 : 1; if (i % 2 === 0) bars += `<rect x="${x}" y="0" width="${w}" height="${h || 44}"/>`; x += w; }); x += 1; });
    return `<svg class="op-bar" viewBox="0 0 ${x} ${h || 44}" width="${Math.min(x * 1.1, 300)}" height="${h || 44}" preserveAspectRatio="none" aria-label="바코드 ${esc(text)}">${bars}</svg>`;
  }
  function addDays(str, d, hh) { const t = new Date(String(str).replace(' ', 'T')); t.setDate(t.getDate() + d); if (hh != null) t.setHours(hh, 10, 0, 0); const p = n => (n < 10 ? '0' + n : n); return t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate()) + ' ' + p(t.getHours()) + ':' + p(t.getMinutes()); }
  /* 체크 + 금액 칸 한 쌍(아름 부가서비스 줄). cur: 'W' 원 / 'Y' 위안 */
  const feeCell = (code, name, cur, val, def, on, lock) => `<th><label class="op-chk"><input type="checkbox" data-f="${esc(code)}" ${on ? 'checked' : ''} ${lock ? 'disabled' : ''}> ${esc(name)}</label></th>
    <td class="l">${cur === 'Y' ? '¥' : '₩'} <input type="number" min="0" step="${cur === 'Y' ? '0.01' : '1'}" class="op-m" data-fa="${esc(code)}" value="${esc(val)}" ${on && !lock ? '' : 'disabled'}> <span class="op-def">(기본금액 : ${cur === 'Y' ? '¥' : '₩'}${esc(def)})</span></td>`;
  const pairRows = cells => { let h = ''; for (let i = 0; i < cells.length; i += 2) h += `<tr>${cells[i]}${cells[i + 1] || '<td colspan="2"></td>'}</tr>`; return h; };

  /* ================= 4-1. 배송비용 (다중 배송비 무게측정) ================= */
  P.shipCharge = function (id) {
    const o = need(id); if (!o) return;
    const body = pop('다중 배송비 무게측정', 1100), m = mem(o);
    const old = o.charges.filter(c => c.type === 'SHIP' && c.state === 'WAIT')[0], paid = o.charges.some(c => c.type === 'SHIP' && c.state === 'PAID');
    const okState = ['IN_PROG', 'IN_DONE', 'PACK', 'PAY_WAIT', 'ERR_IGN'].indexOf(o.status) >= 0;
    const addons = PW.db.settings.addons, mbPrice = (PW.addon('MULTIBOX') || {}).price || 0;
    const cod = o.items.reduce((s, i) => s + (+i.cod || 0), 0);
    // 처음 값: 이미 책정한 비용이 있으면 그 값, 없으면 회원이 신청서에서 고른 부가서비스(아름: 사전 체크)
    const pick = {}; let boxes = [{ w: '', l: '', wd: '', h: '', add: '', auto: true }];
    if (old) {
      (old.lines || []).forEach(l => { if (l.code && l.code !== 'ETC' && l.code !== 'MULTIBOX') pick[l.code] = { qty: l.qty, amount: l.amount }; else if (l.code === 'ETC') { const a = addons.filter(x => x.name === l.name)[0]; if (a) pick[a.code] = { qty: 1, amount: l.amount }; } });
      if (o.boxes && o.boxes.length) boxes = o.boxes.map(b => ({ w: b.w || '', l: b.l || '', wd: b.wd || '', h: b.h || '', add: b.add || '', auto: false }));
    } else (o.addons || []).forEach(a => { const d = PW.addon(a.code); if (d) { const q = d.perQty ? Math.max(1, +a.qty || 1) : 1; pick[a.code] = { qty: q, amount: d.price * q }; } });
    const cells = addons.map(a => { const p = pick[a.code], mb = a.code === 'MULTIBOX'; return feeCell(a.code, a.name + (a.perQty && !mb && p && p.qty > 1 ? ' × ' + p.qty : ''), 'W', p ? p.amount : a.price, a.price, !!p, mb); });
    cells.push(feeCell('_COD', '착불비', 'Y', cod, 0, cod > 0, true));
    const rt = PW.rateTable ? PW.rateTable(o.centerId, o.methodId, m.grade) : null, unit = (PW.METHODS[o.methodId] || {}).unit || 'kg';
    const tiers = rt && rt.rows && rt.rows.length ? rt.rows.map(r => [r.w, r.amount]) : (() => { const r = PW.rate(o.centerId, o.methodId) || { base: 0, per: 0, min: 0.5, step: 0.5 }, out = []; for (let x = r.min, n = 0; n < 600 && x <= (r.max || (o.methodId === 'LCL' ? 3 : 300)) + 1e-9; x += r.step, n++) { const w = r2(x); out.push([w, Math.round(r.base + r.per * w)]); } return out; })();
    body.innerHTML = `
      ${okState ? '' : `<p class="op-warn">${esc(PW.STATUS(o.status))} 주문입니다. 배송비용은 입고처리중·입고완료 주문에만 넣을 수 있습니다.</p>`}
      ${paid ? '<p class="op-warn">결제건이 있어 비용을 저장할 수 없습니다. 결제취소 후 다시 측정해 주십시오.</p>' : old ? `<p class="note">이미 책정한 배송비용 ${won(old.amount)}(미입금)을 불러왔습니다. 저장하면 이 비용을 바꿉니다.</p>` : ''}
      ${sec('주문정보')}
      <table class="form op-info">
        <tr><th>전체 주문번호</th><td colspan="3">${esc([o.id].concat(o.prevOrderIds || []).join(', '))}</td></tr>
        <tr><th>대표 주문번호 / 회원명</th><td class="op-big">${esc(o.id)} / ${esc(m.name)}( ${esc(m.box)} )</td><th>센터</th><td>${centerLine(o)}</td></tr>
        <tr><th>트래킹 수</th><td class="op-big">${o.items.filter(i => i.tracking).length} 개</td><th>수취인</th><td class="op-big">${esc((o.receiver || {}).nameKo || '')}</td></tr>
        <tr><th>총 수량 / 총금액</th><td colspan="3" class="op-big">${num(qtySum(o))} 개 / ${yuan(amtSum(o))} <small>${sub$(amtSum(o))}</small></td></tr>
      </table>
      ${sec('부가서비스')}
      <table class="form op-addon">${pairRows(cells)}
        <tr><th>부가서비스 총액</th><td colspan="3" class="l">₩ <b data-o="addon">0</b></td></tr>
        <tr><th>박스 수</th><td colspan="3" class="l"><select data-boxn>${ADM.opts(Array.from({ length: 50 }, (_, i) => i + 1), boxes.length)}</select> Box</td></tr>
      </table>
      <div data-boxes></div>
      ${sec('배송비용')}
      <table class="form"><tr><th>적용무게 (배송비)</th><td class="l"><select data-apply><option value="">= 선택</option>${tiers.map(t => `<option value="${t[0]}">${t[0]} ${unit} ( ${won(t[1])} )</option>`).join('')}</select></td><th>총금액</th><td class="l">₩ <input type="text" class="op-m op-must" data-o="total" readonly value="0"></td></tr></table>
      ${FOOT('저 장', sms())}`;

    const boxHtml = (b, i) => `<div class="op-sec">박스 무게정보 - #${i + 1} <button class="btn fill" data-copy="${i}">복사</button></div>
      <table class="form op-box" data-box="${i}">
        <tr><th>중량</th><td class="l"><input type="number" step="0.1" min="0" data-b="w" value="${esc(b.w)}"> kg</td><th>CBM</th><td class="l"><input data-ob="cbm" readonly tabindex="-1"></td><th>CJ할증료</th><td class="l">₩ <input type="number" min="0" data-b="add" value="${esc(b.add)}"></td></tr>
        <tr><th>부피무게</th><td colspan="5" class="l"><div class="op-row">가로(cm) <input type="number" step="0.1" min="0" data-b="l" value="${esc(b.l)}"> x 길이 <input type="number" step="0.1" min="0" data-b="wd" value="${esc(b.wd)}"> x 높이 <input type="number" step="0.1" min="0" data-b="h" value="${esc(b.h)}"> = 부피무게(kg) <input data-ob="vol" readonly tabindex="-1"> 부피합(cm) <input data-ob="vsum" readonly tabindex="-1"> cm</div></td></tr>
      </table>`;
    function drawBoxes() {
      $('[data-boxes]', body).innerHTML = boxes.map(boxHtml).join('');
      $$('[data-b]', body).forEach(inp => (inp.oninput = () => { const b = boxes[+inp.closest('[data-box]').dataset.box]; b[inp.dataset.b] = inp.value; if (inp.dataset.b === 'add') b.auto = false; calc(); }));
      $$('[data-copy]', body).forEach(btn => (btn.onclick = () => { const i = +btn.dataset.copy; if (i) boxes[i] = Object.assign({}, boxes[i - 1]); else boxes = boxes.map(() => Object.assign({}, boxes[0])); drawBoxes(); }));
      calc();
    }
    function collect() {
      const ad = [], ex = [];
      addons.forEach(a => {
        if (a.code === 'MULTIBOX') return; const c = $(`[data-f="${a.code}"]`, body); if (!c.checked) return;
        const q = pick[a.code] && a.perQty ? Math.max(1, +pick[a.code].qty || 1) : 1, amt = Math.round(+$(`[data-fa="${a.code}"]`, body).value || 0);
        if (amt === a.price * q) ad.push({ code: a.code, qty: q }); else ex.push({ name: a.name, amount: amt });   // 금액을 고쳐 넣으면 그 금액 그대로 한 줄
      });
      // CJ할증료: 택배 추가비용 표(설정)가 있으면 박스 크기로 미리 채우고, 손으로 고치면 그 값
      boxes.forEach(b => { if (b.auto && PW.parcelExtra) { const f = PW.parcelExtra({ w: +b.w || 0, l: +b.l || 0, wd: +b.wd || 0, h: +b.h || 0 }).fee || 0; b.add = f || ''; } });
      const bx = boxes.map(b => ({ w: +b.w || 0, l: +b.l || 0, wd: +b.wd || 0, h: +b.h || 0, add: Math.round(+b.add || 0) }));
      let addSum = 0; bx.forEach((b, i) => { if (b.add > 0) { addSum += b.add; ex.push({ name: '택배 추가비용(CJ할증료) #' + (i + 1), amount: b.add }); } });
      if (!addSum && PW.parcelExtra && bx.some(b => PW.parcelExtra(b).fee > 0)) ex.push({ name: '택배 추가비용 면제', amount: 0 });
      // 도서산간(설정의 우편번호 표): 저장 때 자동으로 붙는 줄을 화면 합계에도 같이 셈
      const view = ex.slice();
      if (PW.islandFee) { const isl = PW.islandFee((o.receiver || {}).zip); if (isl && !ad.some(a => a.code === 'ISLAND') && !ex.some(e => String(e.name).indexOf('도서산간') === 0)) view.push({ name: '도서산간 배송비 (' + isl.region + ')', amount: isl.fee }); }
      return { boxes: bx, addons: ad, extras: ex, view: view };
    }
    function calc() {
      const q = collect(), c = PW.calcFee({ centerId: o.centerId, methodId: o.methodId, memberId: o.memberId, boxes: q.boxes, addons: q.addons, extras: q.view.concat(PW.codExtras(o)) });
      $$('[data-box]', body).forEach((t, i) => { const b = q.boxes[i]; $('[data-ob="cbm"]', t).value = PW.cbm(b).toFixed(3); $('[data-ob="vol"]', t).value = (Math.round(PW.volWeight(b) * 100) / 100).toFixed(2); $('[data-ob="vsum"]', t).value = r2(b.l + b.wd + b.h); const ad = $('[data-b="add"]', t); if (boxes[i].auto && document.activeElement !== ad) ad.value = boxes[i].add; });
      const mb = $('[data-f="MULTIBOX"]', body); if (mb) { mb.checked = boxes.length > 1; $('[data-fa="MULTIBOX"]', body).value = boxes.length > 1 ? mbPrice * (boxes.length - 1) : mbPrice; }
      $('[data-o="addon"]', body).textContent = num(c.addonSum + c.extraSum);
      const sel = $('[data-apply]', body);
      if (c.applyW > 0 && !$$('option', sel).some(x => x.value !== '' && +x.value === c.applyW)) sel.insertAdjacentHTML('beforeend', `<option value="${c.applyW}">${c.applyW} ${c.unit} ( ${won(c.ship)} )</option>`);
      sel.value = c.applyW > 0 ? String(($$('option', sel).filter(x => x.value !== '' && +x.value === c.applyW)[0] || {}).value || '') : ''; sel.dataset.auto = sel.value;
      $('[data-o="total"]', body).value = c.total;
      return { q: q, c: c };
    }
    $$('[data-f]', body).forEach(c => (c.onchange = () => { const a = PW.addon(c.dataset.f); if (!a) return; const amt = $(`[data-fa="${a.code}"]`, body); amt.disabled = !c.checked; if (c.checked) amt.value = a.price * (pick[a.code] && a.perQty ? pick[a.code].qty : 1); calc(); }));
    $$('[data-fa]', body).forEach(x => (x.oninput = calc));
    $('[data-boxn]', body).onchange = e => { const n = +e.target.value; while (boxes.length < n) boxes.push({ w: '', l: '', wd: '', h: '', add: '', auto: true }); boxes.length = n; drawBoxes(); };
    $('[data-apply]', body).onchange = e => { if (e.target.value !== e.target.dataset.auto) { e.target.value = e.target.dataset.auto; ADM.toast('적용무게는 입력한 무게·부피로 자동 선택됩니다'); } };
    $('[data-save]', body).onclick = () => {
      const r = calc();
      if (!okState) return ADM.toast('입고처리중·입고완료 주문에만 배송비용을 넣을 수 있습니다', true);
      if (paid) return ADM.toast('결제건이 있어 비용을 저장할 수 없습니다. 결제취소 후 다시 해 주십시오', true);
      if (!(r.c.realW > 0)) return ADM.toast('실제 무게를 입력해 주십시오', true);
      if (!(r.c.applyW > 0)) return ADM.toast(o.methodId === 'LCL' ? '가로·길이·높이를 입력해 주십시오(CBM 기준)' : '적용무게를 선택해 주십시오', true);
      if (!confirm('배송비용을 저장하시겠습니까?')) return;
      const ch = withSms(smsOn(body), () => PW.addCharge(o.id, { type: 'SHIP', boxes: r.q.boxes, addons: r.q.addons, extras: r.q.extras, actor: ADM.ME }));
      if (!ch) return ADM.toast('저장하지 못했습니다', true);
      ADM.closeModal(body); ADM.toast('배송비용 ' + won(ch.amount) + ' 저장 · ' + PW.STATUS(PW.order(o.id).status));
    };
    drawBoxes();
    return body;
  };

  /* ================= 비용 리셋 (국제 배송비용 리셋 · 구매비용 리셋 · 추가비용 리셋 · 반품비용 리셋) ================= */
  function resetCharges(o, list) {
    let n = 0;
    for (const ch of list) {
      if (ch.state === 'PAID') { if (!ADM.say(PW.cancelPay(o.id, ch.id, ADM.ME, '비용 리셋'))) return n; }
      if (!ADM.say(PW.cancelCharge(o.id, ch.id, ADM.ME, '비용 리셋'))) return n; n++;
    }
    const x = PW.order(o.id);   // 아름: 배송비용을 리셋하면 입고완료로 돌아감
    if (x.status === 'PACK' && !x.charges.some(c => c.type === 'SHIP')) PW.setStatus(x.id, 'IN_DONE', ADM.ME, { system: true, notify: false });
    return n;
  }
  const chargeLabel = c => PW.CHARGE_TYPE[c.type] + '(' + (c.state === 'PAID' ? '결제완료' : '미입금') + ') ' + won(c.amount);
  P.chargeReset = function (id) {
    const o = need(id); if (!o) return;
    const waits = PW.openCharges(o), paids = o.charges.filter(c => c.state === 'PAID');
    if (!waits.length && !paids.length) return ADM.toast('리셋할 비용이 없습니다');
    if (waits.length === 1 && !paids.length) {
      if (!confirm('선택 비용을 리셋하시겠습니까?\n' + chargeLabel(waits[0]))) return;
      if (resetCharges(o, waits)) ADM.toast('비용을 리셋했습니다 · ' + PW.STATUS(PW.order(id).status));
      return;
    }
    const body = pop('비용 리셋 - ' + o.id, 620);
    body.innerHTML = `<table class="list"><tr><th></th><th>비용</th><th>금액</th><th>결제여부</th><th>등록일</th></tr>
      ${o.charges.map(c => `<tr><td><input type="checkbox" data-c="${esc(c.id)}" ${c.state === 'WAIT' ? 'checked' : ''}></td><td class="l">${esc(PW.CHARGE_TYPE[c.type])}</td><td class="r">${won(c.amount)}</td><td>${c.state === 'PAID' ? '<b class="blue">결제완료</b>' : '<b class="red">미입금</b>'}</td><td>${esc(c.created)}</td></tr>`).join('')}</table>
      <p class="note">결제완료 비용을 고르면 결제를 먼저 취소(받은 돈은 예치금으로 돌려줌)한 뒤 비용을 지웁니다.</p>
      ${FOOT('리 셋')}`;
    $('[data-save]', body).onclick = () => {
      const ids = $$('[data-c]:checked', body).map(c => c.dataset.c), list = PW.order(id).charges.filter(c => ids.indexOf(c.id) >= 0);
      if (!list.length) return ADM.toast('리셋할 비용을 선택해 주십시오', true);
      const paid = list.filter(c => c.state === 'PAID');
      if (paid.length && !confirm('결제된 비용 ' + paid.length + '건(' + won(paid.reduce((s, c) => s + c.amount, 0)) + ')이 있습니다.\n결제를 취소하고 비용을 리셋하시겠습니까?')) return;
      if (!paid.length && !confirm('선택 비용을 리셋하시겠습니까?')) return;
      const n = resetCharges(o, list); ADM.closeModal(body); if (n) ADM.toast('비용 ' + n + '건을 리셋했습니다 · ' + PW.STATUS(PW.order(id).status));
    };
    return body;
  };

  /* ================= 4-2·4-3. 구매비용 · 추가비용 · 통관비용 · 반품비용 (아름 OrderCharge_W) ================= */
  const FEES = {
    BUY: { title: '구매비용 견적', ok: o => ['BUY_QUOTE', 'BUY_PAY_WAIT'].indexOf(o.status) >= 0, why: '구매견적 주문에만 구매비용을 넣을 수 있습니다',
      rows: [{ code: 'BUY_LOCAL', name: '현지배송비', cur: 'Y', def: '0.00' }, { code: 'BUY_ETC', name: '추가비용', cur: 'Y', def: '0.00' }] },
    EXTRA: { title: '추가비용', ok: o => ['TEMP', 'CANCEL'].indexOf(o.status) < 0,
      rows: [{ code: 'OVERSIZE', name: '규격외 화물비용', cur: 'W', def: 0 }, { code: 'ETC_FEE', name: '기타 수수료', cur: 'W', def: 0 }] },
    CUSTOMS: { title: '통관비용', ok: o => ['TEMP', 'CANCEL'].indexOf(o.status) < 0,
      rows: [{ code: 'DUTY', name: '관/부가세', cur: 'W', def: 0 }, { code: 'DISPOSE', name: '폐기수수료', cur: 'W', def: 0 }, { code: 'QUARANTINE', name: '검역수수료', cur: 'W', def: 0 }, { code: 'BL_SPLIT', name: '카툰분할 수 신고/BL 분할', cur: 'W', def: 0 }, { code: 'FINE', name: '과태료', cur: 'W', def: 0 }, { code: 'STORAGE', name: '보관료', cur: 'W', def: 0 }, { code: 'BONDED', name: '세관 창고비', cur: 'W', def: 0 }] },
    RETURN: { title: '반품비용', ok: o => ['RET_REQ', 'RET_PAY_WAIT'].indexOf(o.status) >= 0, why: '반품신청 주문에만 반품비용을 넣을 수 있습니다',
      rows: [{ code: 'RET_FEE', name: '반품비용', cur: 'W', def: 3000 }, { code: 'RET_LOCAL', name: '현지배송비용', cur: 'W', def: 0 }] }
  };
  function feePop(id, type) {
    const o = need(id); if (!o) return;
    const F = FEES[type], body = pop(F.title, 1100), m = mem(o), r = o.receiver || {}, old = o.charges.filter(c => c.type === type && c.state === 'WAIT')[0], ok = F.ok(o);
    const oldLine = code => (old && (old.lines || []).filter(l => l.code === code)[0]) || null;
    const grade = (PW.db.settings.grades || []).filter(g => g.no === m.grade)[0] || { buyFee: 8 };
    const cells = F.rows.map(x => { const l = oldLine(x.code); return feeCell(x.code, x.name, x.cur, l ? (x.cur === 'Y' ? l.cny : l.amount) : x.def, x.def, !!l); });
    const lp = oldLine('BUY_PRO'), lf = oldLine('BUY_FEE'), rate0 = old && old.fx ? old.fx : fx();
    const rateIn = `¥1.00 &nbsp;=&nbsp; ₩ <input type="number" min="1" step="0.01" class="op-n2 op-must" data-rate value="${rate0}">`;
    const totalCell = '<th>총금액</th><td class="l">₩ <input type="number" min="0" class="op-m op-must" data-total value="0"></td>';
    const info = type === 'RETURN'
      ? `<tr><th>주문번호</th><td class="bold">${esc(o.id)}</td><th>배송 센터</th><td class="bold">${esc(country(PW.center(o.centerId)))} - ${esc(cname(o.centerId))}</td></tr><tr><th>총 수량/총액</th><td colspan="3" class="bold">${num(qtySum(o))}개 / ${yuan(amtSum(o))}</td></tr>`
      : type === 'BUY'
        ? `<tr><th>주문번호 / 회원명</th><td class="op-big">${esc(o.id)} / ${esc(m.name)}( ${esc(m.box)} )</td><th>센터</th><td>${centerLine(o)}</td></tr><tr><th>트래킹 수</th><td class="op-big">${o.items.filter(i => i.tracking).length} 개</td><th>수취인</th><td class="op-big">${esc(r.nameKo || '')}</td></tr><tr><th>총 수량</th><td class="op-big">${num(qtySum(o))} 개</td><th>총금액</th><td class="op-big">${yuan(amtSum(o))} <small>${sub$(amtSum(o))}</small></td></tr>`
        : `<tr><th>주문번호 / 회원명</th><td class="op-big">${esc(o.id)} / ${esc(m.name)}( ${esc(m.box)} )</td><th>센터</th><td>${centerLine(o)}</td></tr><tr><th>총 수량 / 총금액</th><td class="op-big">${num(qtySum(o))} 개 / ${yuan(amtSum(o))} <small>${sub$(amtSum(o))}</small></td><th>운송장번호</th><td class="op-big">${esc(o.krTracking || '')}</td></tr><tr><th>수취인 주소</th><td colspan="3" class="bold">${esc(r.zip || '')} ${esc(r.addr || '')} - ${esc(r.nameKo || '')} ${esc(String(r.phone || '').replace(/\D/g, ''))}</td></tr>`;
    const items = type === 'BUY'
      ? `<table class="list op-plain"><tr><th>상품번호</th><th>이미지</th><th>수량</th><th>단가</th><th>합계</th><th>색상</th><th>사이즈</th></tr>${o.items.map((it, i) => `<tr><td class="bold">${i + 1}</td><td>${thumb(it)}</td><td class="bold">${num(it.qty)} 개</td><td class="bold">${yuan(it.price)}</td><td class="bold">${yuan((+it.qty || 0) * (+it.price || 0))}</td><td class="bold">${esc(it.color || '')}</td><td class="bold">${esc(it.size || '')}</td></tr>`).join('')}${memoRow(o, 6)}</table>`
      : `<table class="list op-plain"><tr><th>상품번호</th><th>상품명</th><th>이미지</th><th>수량</th><th>트래킹번호</th><th>상태</th><th>목록통관</th><th>실사</th></tr>${o.items.map((it, i) => `<tr><td class="bold">${i + 1}</td><td>${esc(it.nameEn || it.name || '')}<br>[${esc(it.category || '')}]</td><td>${thumb(it)}</td><td class="bold">${num(it.qty)} 개</td><td class="bold">${esc(it.tracking || '')}</td><td class="bold">${esc(itemState(it))}</td><td class="bold">${it.customs === '일반' ? '일반' : '목록'}</td><td>${photoBtn(it)}</td></tr>`).join('')}${memoRow(o, 7)}</table>`;
    const form = type === 'BUY' ? sec('구매비용 견적') + `<table class="form op-addon">
          <tr><th>적용환율</th><td colspan="3" class="l">${rateIn}</td></tr>
          <tr><th>상품 구매비용</th><td class="l">¥ <input type="number" min="0" step="0.01" class="op-m op-must" data-pro value="${lp ? lp.cny : r2(amtSum(o))}"></td>
            <th>구매 수수료</th><td class="l">¥ <input type="number" min="0" step="0.01" class="op-n2 op-must" data-fee value="${lf ? lf.cny : 0}"> &nbsp; 구매수수료(%) : <input type="number" min="0" step="0.1" class="op-n2 op-must" data-pct value="${lf && lf.pct != null ? lf.pct : grade.buyFee}"> %</td></tr>
          ${pairRows(cells)}
          <tr>${totalCell}<th>현재 예치금</th><td class="l op-big">${won(m.balance)}</td></tr></table>`
      : type === 'RETURN' ? sec('부가서비스') + `<table class="form op-addon">${pairRows(cells)}</table>` + sec('비용정보') + `<table class="form op-addon">
          <tr><th>무게</th><td class="l"><input type="number" min="0" step="0.1" class="op-n2 op-must" data-rw value="${esc(o.retWeight || 0)}"> kg</td><th>반품 운송장번호</th><td class="l"><input type="text" data-rt style="width:300px" value="${esc((o.returnInfo || {}).tracking || o.retTracking || '')}"></td></tr>
          <tr><th>적용환율</th><td class="l">${rateIn}</td>${totalCell}</tr></table>`
        : sec('부가서비스') + `<table class="form op-addon"><tr><th>박스 수</th><td colspan="3" class="l"><b>${PW.boxCount ? PW.boxCount(o) : Math.max(1, (o.boxes || []).length)}</b> Box</td></tr>${pairRows(cells)}<tr><th>적용환율</th><td class="l">${rateIn}</td>${totalCell}</tr></table>`;
    body.innerHTML = `
      ${ok ? '' : `<p class="op-warn">${esc(PW.STATUS(o.status))} 주문입니다. ${esc(F.why || '이 주문에는 비용을 넣을 수 없습니다')}.</p>`}
      ${old ? `<p class="note">이미 등록한 ${esc(PW.CHARGE_TYPE[type])} ${won(old.amount)}(미입금)을 불러왔습니다. 저장하면 이 비용을 바꿉니다.</p>` : ''}
      ${sec('주문정보')}<table class="form op-info">${info}</table>
      ${type === 'RETURN' ? '' : sec('상품정보') + items}
      ${form}
      ${FOOT('저 장', sms())}`;
    let manual = false;
    function calc(fromFee) {
      const rate = +$('[data-rate]', body).value || 0, lines = []; let total = 0;
      const add = (code, name, cny, more) => { const amt = cny * rate; total += amt; lines.push(Object.assign({ code: code, name: name + ' ¥' + r2(cny), qty: 1, amount: Math.round(amt), cny: r2(cny) }, more || {})); };
      if (type === 'BUY') {
        const pro = +$('[data-pro]', body).value || 0, pct = +$('[data-pct]', body).value || 0, feeEl = $('[data-fee]', body);
        if (!fromFee) feeEl.value = r2(pro * pct / 100);
        add('BUY_PRO', '상품 구매비용', pro); add('BUY_FEE', '구매 수수료', +feeEl.value || 0, { pct: pct });
      }
      F.rows.forEach(x => { if (!$(`[data-f="${x.code}"]`, body).checked) return; const v = +$(`[data-fa="${x.code}"]`, body).value || 0;
        if (x.cur === 'Y') add(x.code, x.name, v); else { total += v; lines.push({ code: x.code, name: x.name, qty: 1, amount: Math.round(v) }); } });
      total = Math.ceil(total - 1e-9);
      const tEl = $('[data-total]', body); if (!manual) tEl.value = total;
      const fin = manual ? Math.round(+tEl.value || 0) : total, out = lines.filter(l => l.amount > 0 || l.code === 'BUY_PRO');
      if (fin !== total) out.push({ code: 'ADJ', name: '금액 조정', qty: 1, amount: fin - total });
      return { total: fin, lines: out, rate: rate };
    }
    $$('[data-f]', body).forEach(c => (c.onchange = () => { $(`[data-fa="${c.dataset.f}"]`, body).disabled = !c.checked; manual = false; calc(); }));
    $$('[data-fa],[data-rate],[data-pro],[data-pct]', body).forEach(x => (x.oninput = () => { manual = false; calc(); }));
    const fe = $('[data-fee]', body); if (fe) fe.oninput = () => { manual = false; calc(true); };
    $('[data-total]', body).oninput = () => { manual = true; };
    calc(!!lf);
    $('[data-save]', body).onclick = () => {
      const q = calc(true);
      if (!ok) return ADM.toast(F.why || '이 주문에는 비용을 넣을 수 없습니다', true);
      if (!(q.rate > 0)) return ADM.toast('적용환율을 입력해 주십시오', true);
      if (!(q.total > 0)) return ADM.toast('총금액을 입력해 주십시오', true);
      if (!confirm(F.title.replace(' 견적', '') + '을 저장하시겠습니까?')) return;
      const ch = withSms(smsOn(body), () => {
        const cur = PW.order(id).charges.filter(c => c.type === type && c.state === 'WAIT')[0];
        if (cur) PW.cancelCharge(id, cur.id, ADM.ME, '다시 계산');
        if (type === 'RETURN') { o.retWeight = +$('[data-rw]', body).value || 0; const t = $('[data-rt]', body).value.trim(); o.retTracking = t; if (t && PW.setReturnTracking && o.type === 'return' && t !== (o.returnInfo || {}).tracking) PW.setReturnTracking(o.id, '', t, ADM.ME); }
        return PW.addCharge(id, { type: type, amount: q.total, lines: q.lines, actor: ADM.ME });
      });
      if (!ch) return ADM.toast('저장하지 못했습니다', true);
      if (ch.fx !== q.rate) { ch.fx = q.rate; PW.save(); }
      ADM.closeModal(body); ADM.toast(PW.CHARGE_TYPE[type] + ' ' + won(ch.amount) + ' 저장 · ' + PW.STATUS(PW.order(id).status));
    };
    bindCommon(body, o);
    return body;
  }
  P.buyCharge = id => feePop(id, 'BUY');
  P.extraCharge = id => feePop(id, 'EXTRA');
  P.customsCharge = id => feePop(id, 'CUSTOMS');
  P.returnCharge = id => feePop(id, 'RETURN');

  /* ================= 결제 상세 (주문번호 X - 비용정보) ================= */
  P.payDetail = function (id) {
    if (!need(id)) return;
    const body = pop('주문번호 ' + id + ' - 비용정보', 1000);
    const LK = { CHARGE: '충전', USE: '사용', REFUND: '환불', ADJ: '조정' }, MT = { deposit: '예치금 결제', bank: '무통장', card: '카드' };
    function draw(keep) {
      const o = PW.order(id), m = mem(o), db = PW.db;
      const pays = db.payments.filter(p => p.orderId === id), led = db.ledger.filter(l => l.orderId === id);
      const block = c => `<tr class="op-chead"><td>${esc(PW.CHARGE_TYPE[c.type]).replace('국제 배송비', '국제 배송비용').replace('비용용', '비용')}<br>( 환율: ¥${esc(c.fx || fx())} )</td><td>총 결제 금액 : ${won(c.amount)} (${c.state === 'PAID' ? '결제완료' : '미입금'})</td><td>할인 금액</td></tr>
        ${c.calc ? `<tr><td class="l bold">공급무게</td><td class="l"><b>적용무게</b> : ${c.calc.applyW} ${esc(c.calc.unit)}, <b>중량</b> : ${c.calc.realW} kg${(o.boxes || []).map((b, i) => `<br><b>#${i + 1} Box</b><br>&nbsp;&nbsp;<b>부피</b> : ${f2(b.l)} + ${f2(b.wd)} + ${f2(b.h)} = ${f2((+b.l || 0) + (+b.wd || 0) + (+b.h || 0))} cm`).join('')}</td><td></td></tr>
          <tr><td class="l">배송비용</td><td class="l">${won(c.calc.ship)}</td><td></td></tr>` : ''}
        ${(c.lines || []).map((l, i) => `<tr><td class="l">${esc(l.name)}${l.qty > 1 ? ' × ' + esc(l.qty) : ''}</td><td class="l">${won(l.amount)}</td><td>${c.discount && !i ? won(c.discount) : ''}</td></tr>`).join('')}`;
      body.innerHTML = `
        ${o.charges.length ? `<table class="list op-charge">${o.charges.map(block).join('')}</table>` : '<p class="empty">등록된 비용이 없습니다</p>'}
        ${FOOT()}
        ${sec('결제 처리')}
        <table class="list"><tr><th>비용</th><th>금액</th><th>결제여부</th><th>결제수단 · 결제일자</th><th>처리</th></tr>
          ${o.charges.map(c => `<tr><td class="l">${esc(PW.CHARGE_TYPE[c.type])}</td><td class="r">${won(c.amount)}</td><td>${c.state === 'PAID' ? '<b class="blue">결제완료</b>' : '<b class="red">미입금</b>'}</td><td>${c.state === 'PAID' ? esc(MT[c.method] || '') + ' · ' + esc(c.paidAt) : ''}</td>
            <td>${c.state === 'WAIT' ? `<button class="btn green" data-bank="${esc(c.id)}">무통장 처리</button> <button class="btn" data-dep="${esc(c.id)}">예치금 결제</button>` : `<button class="btn red" data-cancel="${esc(c.id)}">결제취소</button>`}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">등록된 비용이 없습니다</td></tr>'}</table>
        <div class="op-row op-payopt">입금자명 <input type="text" data-depositor value="${esc(m.name || '')}"> ${sms('N')} <span class="muted">현재 예치금 ${won(m.balance)} · 미입금 ${won(PW.due(o))}</span></div>
        ${sec('결제 내역')}
        ${pays.length ? `<table class="list"><tr><th>No</th><th>결제일자</th><th>내역</th><th>결제수단</th><th>결제비용</th></tr>${pays.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.at)}</td><td class="l">주문번호: ${esc(id)}(${esc(m.name)}) - ${esc(PW.CHARGE_TYPE[p.type])} : ${won(p.amount)}</td><td>${esc(MT[p.method] || p.method)}</td><td class="r">${won(p.amount)}</td></tr>`).join('')}</table>` : '<p class="empty">결제 내역이 없습니다</p>'}
        ${sec('예치금 장부')}
        ${led.length ? `<table class="list"><tr><th>No</th><th>일자</th><th>구분</th><th>내용</th><th>금액</th><th>잔액</th></tr>${led.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.at)}</td><td>${esc(LK[l.kind] || l.kind)}</td><td class="l">${esc(l.memo)}</td><td class="r ${l.amount < 0 ? 'red' : 'blue'}">${l.amount < 0 ? '-' : '+'}${won(Math.abs(l.amount))}</td><td class="r">${won(l.balance)}</td></tr>`).join('')}</table>` : '<p class="empty">이 주문의 예치금 장부 줄이 없습니다</p>'}`;
      if (keep) { $('[data-sms]', body).value = keep[0]; $('[data-depositor]', body).value = keep[1]; }
      const run = (msg, fn, done) => { if (!confirm(msg)) return; const k = [$('[data-sms]', body).value, $('[data-depositor]', body).value]; const r = withSms(smsOn(body), fn); if (ADM.say(r)) ADM.toast(done(r)); draw(k); };
      $$('[data-bank]', body).forEach(b => (b.onclick = () => { const dep = $('[data-depositor]', body).value.trim(); run('무통장 처리 하시겠습니까?', () => PW.pay(id, { method: 'bank', actor: ADM.ME, chargeId: b.dataset.bank, depositor: dep }), r => '무통장 ' + won(r.amount) + ' 결제 처리 · ' + PW.STATUS(PW.order(id).status)); }));
      $$('[data-dep]', body).forEach(b => (b.onclick = () => run('회원 예치금으로 결제하시겠습니까?', () => PW.pay(id, { method: 'deposit', actor: ADM.ME, chargeId: b.dataset.dep }), r => '예치금 ' + won(r.amount) + ' 결제 · ' + PW.STATUS(PW.order(id).status))));
      $$('[data-cancel]', body).forEach(b => (b.onclick = () => run('결제를 취소하시겠습니까?\n받은 돈은 회원 예치금으로 돌려줍니다.', () => PW.cancelPay(id, b.dataset.cancel, ADM.ME), () => '결제를 취소했습니다 · ' + PW.STATUS(PW.order(id).status))));
    }
    draw();
    return body;
  };

  /* ================= 4-4. 운송장등록 (운송장번호 등록 - 상태번호) ================= */
  const PARCEL = ['CJ대한통운', '한진택배'], CARGO = [['경동화물', '경동택배'], ['대신화물', '대신택배']];
  const cargoLab = v => (CARGO.filter(c => c[0] === v)[0] || [v, v || ''])[1];
  const SEQ = { TEMP: 1, REQ: 2, IN_PROG: 3, IN_DONE: 4, PACK: 4, PAY_WAIT: 5, PAID: 6, OUT_READY: 7, OUT_DONE: 8, ERR_IN: 9, ERR_IGN: 10, HOLD: 11, CANCEL: 13, BUY_QUOTE: 14, BUY_PAY_WAIT: 15, BUY_PAID: 16, BUY_DONE: 17, RET_REQ: 18, RET_PAY_WAIT: 19, RET_PAID: 20, RET_DONE: 21, EXTRA_WAIT: 28, EXTRA_PAID: 29, BUY_FINAL: 34 };
  function setRelease(o, date) { o.releaseDate = date || ''; if (date && o.shippedAt) o.shippedAt = date + o.shippedAt.slice(10); }
  P.ivcNo = function (id) {
    const o = need(id); if (!o) return;
    const body = pop('운송장번호 등록 - ' + (SEQ[o.status] || ''), 760);
    body.innerHTML = `<table class="form op-c">
        <tr><th>운송장번호</th><td class="l"><input type="text" data-no class="op-must" value="${esc(o.krTracking || '')}" style="width:160px"></td></tr>
        <tr><th>국내택배사</th><td class="l"><select data-car>${ADM.opts(PARCEL.indexOf(o.krCarrier) < 0 && o.krCarrier ? PARCEL.concat([o.krCarrier]) : PARCEL, o.krCarrier || PARCEL[0])}</select></td></tr>
        <tr><th>출고일자</th><td class="l"><input type="date" data-date class="op-must" value="${esc(o.releaseDate || (o.shippedAt || '').slice(0, 10))}"> <button class="op-x" data-clear title="출고일자 지우기" aria-label="출고일자 지우기">×</button></td></tr>
      </table>${FOOT('저 장')}
      ${PW.nextKrTracking ? '<p class="note"><button class="btn" data-next>운송장 대역에서 다음 번호 받기</button></p>' : ''}`;
    $('[data-clear]', body).onclick = () => ($('[data-date]', body).value = '');
    const nx = $('[data-next]', body);
    if (nx) nx.onclick = () => { try { const car = $('[data-car]', body).value, r = PW.nextKrTracking(o.centerId, o.methodId, car, o.id); if (r && r.ok) { $('[data-no]', body).value = r.no; if (r.carrier && PARCEL.indexOf(r.carrier) >= 0) $('[data-car]', body).value = r.carrier; } else ADM.toast((r && r.why) || '사용할 수 있는 운송장 대역이 없습니다', true); } catch (e) { console.error(e); ADM.toast('번호를 받지 못했습니다', true); } };
    $('[data-save]', body).onclick = () => {
      const no = $('[data-no]', body).value.trim(), car = $('[data-car]', body).value, date = $('[data-date]', body).value;
      if (!no) return ADM.toast('운송장번호를 입력해 주십시오', true);
      const dup = PW.db.orders.filter(x => x.id !== o.id && x.krTracking && PW.norm(x.krTracking) === PW.norm(no))[0];
      if (dup) return ADM.toast('다른 주문(' + dup.id + ')에 이미 있는 운송장번호입니다', true);
      if (!confirm('운송장번호를 등록 하시겠습니까?')) return;
      const b = [o.krTracking || '', o.releaseDate || ''];
      setRelease(o, date); PW._.log(o, ADM.ME, '운송장번호 등록 / 운송장번호 : ' + b[0] + ' → ' + no + ' / 출고일자 : ' + b[1] + ' → ' + date);
      PW.setKrTracking(o.id, car, no, ADM.ME);
      ADM.closeModal(body); ADM.toast('운송장번호를 등록했습니다');
    };
    return body;
  };

  /* ================= 4-5. 화물운송장등록 (추가 운송장번호 등록) ================= */
  P.cargoIvc = function (id) {
    const o = need(id); if (!o) return;
    const body = pop('운송장번호 등록', 760); let nos = (o.cargoTrackings || []).slice(), car = o.cargoCarrier || CARGO[0][0]; if (!nos.length) nos = [''];
    function draw() {
      body.innerHTML = `<table class="form op-c">
          <tr><th>주문번호</th><td class="l bold">${esc(o.id)}</td></tr>
          <tr><th>운송장번호</th><td class="l bold">${esc(o.krTracking || '')}</td></tr>
          <tr><th>국내택배사</th><td class="l"><select data-car>${ADM.opts(CARGO, car)}</select></td></tr>
        </table>
        <p class="op-star">* 추가 운송장번호 등록</p>
        <table class="form op-c">${nos.map((n, i) => `<tr><th>추가 운송장번호</th><td class="l"><input type="text" class="op-must" data-n="${i}" value="${esc(n)}" style="width:160px"></td><td class="l" style="width:200px"><button class="btn" data-add="${i}">추가</button> <button class="btn red" data-del="${i}">삭제</button></td></tr>`).join('')}</table>
        ${FOOT('저 장')}`;
      const read = () => { nos = $$('[data-n]', body).map(x => x.value.trim()); car = $('[data-car]', body).value; };
      $$('[data-add]', body).forEach(b => (b.onclick = () => { read(); nos.splice(+b.dataset.add + 1, 0, ''); draw(); }));
      $$('[data-del]', body).forEach(b => (b.onclick = () => { read(); nos.splice(+b.dataset.del, 1); if (!nos.length) nos = ['']; draw(); }));
      $('[data-save]', body).onclick = () => {
        read(); const list = nos.filter(Boolean);
        if (!confirm('운송장번호를 등록 하시겠습니까?')) return;
        o.cargoCarrier = list.length ? car : ''; o.cargoTrackings = list;
        PW._.log(o, ADM.ME, '화물운송장번호 등록 / ' + cargoLab(car) + ' : ' + (list.join(', ') || '(삭제)')); PW.save();
        ADM.closeModal(body); ADM.toast('화물운송장번호를 등록했습니다');
      };
    }
    draw();
    return body;
  };

  /* ================= 4-5-2. 서브운송장 수정 · 운송장 박스수 변경 ================= */
  const boxN = o => Math.max(1, +o.boxCount || 0, (o.boxes || []).length, (o.subTrackings || []).length + 1);
  P.subIvc = function (id) {
    const o = need(id); if (!o) return;
    const body = pop('서브운송장번호 등록', 760), n = boxN(o), subs = (o.subTrackings || []).slice(); while (subs.length < n - 1) subs.push('');
    body.innerHTML = `<table class="form op-c">
        <tr><th>주문번호</th><td class="l bold">${esc(o.id)}</td></tr>
        <tr><th>대표 운송장번호</th><td class="l bold">${esc(o.krTracking || '')}</td></tr>
        <tr><th>서브 운송장번호</th><td class="l">${subs.map((s, i) => `<div class="op-gap"><input type="text" class="op-must" data-s="${i}" value="${esc(s)}" style="width:200px"></div>`).join('')}</td></tr>
        <tr><th>국내택배사</th><td class="l bold">${esc(o.krCarrier || '')}</td></tr>
        <tr><td colspan="2" class="l">* 빈값의 운송장번호를 입력하면 해당 서브 운송장번호는 삭제됩니다.</td></tr>
      </table>${FOOT('저 장')}`;
    $('[data-save]', body).onclick = () => {
      const list = $$('[data-s]', body).map(x => x.value.trim()).filter(Boolean), before = (o.subTrackings || []).join(', ');
      if (!confirm('서브 운송장번호를 저장하시겠습니까?')) return;
      o.subTrackings = list; if (!o.boxCount) o.boxCount = n;
      PW._.log(o, ADM.ME, '서브운송장 수정 / ' + (before || '없음') + ' → ' + (list.join(', ') || '없음')); PW.save();
      ADM.closeModal(body); ADM.toast('서브 운송장번호 ' + list.length + '건을 저장했습니다');
    };
    return body;
  };
  P.boxCount = function (id) {
    const o = need(id); if (!o) return;
    const body = pop('서브운송장번호 등록', 760), n = boxN(o);
    body.innerHTML = `<table class="form op-c">
        <tr><th>주문번호</th><td class="l bold">${esc(o.id)}</td></tr>
        <tr><th>대표 운송장번호</th><td class="l bold">${esc(o.krTracking || '')}</td></tr>
        <tr><th>서브 운송장번호</th><td class="l bold">${esc((o.subTrackings || []).join(', '))}</td></tr>
        <tr><th>박스 수</th><td class="l"><select data-n>${ADM.opts(Array.from({ length: 50 }, (_, i) => i + 1), n)}</select> Box</td></tr>
        <tr><td colspan="2" class="l">* 기존 박스보다 적게 선택 시 박스 수 차이만큼 서브운송장번호는 삭제됩니다.</td></tr>
      </table>${FOOT('저 장')}`;
    $('[data-save]', body).onclick = () => {
      const v = +$('[data-n]', body).value;
      if (!confirm('박스 수를 변경하시겠습니까?')) return;
      if (PW.setBoxCount) { if (!ADM.say(PW.setBoxCount(id, v, ADM.ME))) return; }
      else { o.boxCount = v; if ((o.subTrackings || []).length > v - 1) o.subTrackings = o.subTrackings.slice(0, v - 1); PW._.log(o, ADM.ME, '박스 수 ' + n + ' → ' + v); PW.save(); }
      ADM.closeModal(body); ADM.toast('박스 수를 ' + v + ' Box 로 바꿨습니다');
    };
    return body;
  };

  /* ================= 운송장업로드 · 화물운송장 업로드 ================= */
  function uploadPop(cfg) {
    const body = pop(cfg.title, 900);
    body.innerHTML = `<table class="form op-c">
        <tr><th>운송장업로드샘플</th><td class="l"><button class="btn" data-sample>${esc(cfg.sampleBtn)}</button></td></tr>
        <tr><th>파일 등록</th><td class="l">${cfg.sms ? sms('N') + ` <select data-car>${ADM.opts(CARGO)}</select> ` : ''}<input type="file" accept=".csv,.txt" data-file></td></tr>
      </table>
      <div class="modal__foot op-left"><button class="btn fill" data-save>등 록</button><button class="btn" data-close>닫 기</button></div>
      <div data-result></div>
      <p class="note">엑셀에서 복사해 아래에 붙여 넣어도 됩니다 (${esc(cfg.head.join(' / '))}). 파일은 CSV 로 저장한 것을 올립니다.</p>
      <textarea data-text rows="7" class="op-paste mono" placeholder="${esc(cfg.head.join('\t') + '\n' + cfg.sample.join('\t'))}"></textarea>`;
    $('[data-sample]', body).onclick = () => ADM.download(cfg.file, [cfg.head, cfg.sample]);
    $('[data-file]', body).onchange = e => { const f = e.target.files[0]; if (!f) return; if (/\.xlsx?$/i.test(f.name)) { e.target.value = ''; return ADM.toast('엑셀 파일은 CSV 로 저장해 올리거나 아래 칸에 붙여 넣어 주십시오', true); } const rd = new FileReader(); rd.onload = () => ($('[data-text]', body).value = String(rd.result).replace(/^﻿/, '')); rd.readAsText(f); };
    $('[data-save]', body).onclick = () => {
      let rows = ADM.parsePaste($('[data-text]', body).value); if (rows.length && rows[0][0] === cfg.head[0]) rows = rows.slice(1);
      if (!rows.length) return ADM.toast('파일을 등록해 주십시오', true);
      const car = ($('[data-car]', body) || {}).value || PARCEL[0], send = smsOn(body), bad = []; let ok = 0;
      ADM._quiet = true;
      try { rows.forEach((r, i) => { const why = cfg.apply(r, car, cfg.sms && send); if (why) bad.push([i + 1, r[0] || '', why]); else ok++; }); } finally { ADM._quiet = false; }
      PW.save();
      $('[data-result]', body).innerHTML = `<p class="op-result"><b>${ok}건 넣음</b>${bad.length ? ` · <b class="red">${bad.length}건 못 넣음</b>` : ''}</p>` +
        (bad.length ? `<table class="list"><tr><th>줄</th><th>${esc(cfg.head[0])}</th><th>까닭</th></tr>${bad.map(b => `<tr><td>${b[0]}</td><td>${esc(b[1])}</td><td class="l red">${esc(b[2])}</td></tr>`).join('')}</table>` : '');
      ADM.toast(ok + '건 넣음' + (bad.length ? ' · ' + bad.length + '건 못 넣음' : ''), !ok);
    };
    return body;
  }
  const isDate = s => !s || /^\d{4}-\d{2}-\d{2}$/.test(s);
  P.ivcUpload = () => uploadPop({ title: '운송장 업로드', sampleBtn: '운송장 업로드 샘플 다운로드', head: ['주문번호', '운송장번호', '출고일자'], sample: ['PW2600002', '684021937722', PW.today()], file: '운송장_업로드_샘플.csv',
    apply(r) {
      const o = PW.order((r[0] || '').toUpperCase()), no = r[1] || '', date = (r[2] || '').replace(/[./]/g, '-');
      if (!o) return '없는 주문번호'; if (!no) return '운송장번호 없음'; if (!isDate(date)) return '출고일자 꼴이 다름(2026-01-31)';
      const dup = PW.db.orders.filter(x => x.id !== o.id && x.krTracking && PW.norm(x.krTracking) === PW.norm(no))[0]; if (dup) return '다른 주문(' + dup.id + ')에 이미 있는 운송장번호';
      const b = o.krTracking || ''; setRelease(o, date); PW._.log(o, ADM.ME, '운송장번호 등록(업로드) / 운송장번호 : ' + b + ' → ' + no + ' / 출고일자 : ' + date);
      PW.setKrTracking(o.id, PARCEL.indexOf(o.krCarrier) >= 0 ? o.krCarrier : PARCEL[0], no, ADM.ME); return '';
    } });
  P.cargoUpload = () => uploadPop({ title: '화물운송장 업로드', sampleBtn: '화물 운송장 업로드 샘플', head: ['접수일', '원송장번호', '화물운송장번호', '운임(부가세포함)'], sample: [PW.today(), '684021937710', '3209111430158', '24200'], file: '화물_운송장_업로드_샘플.csv', sms: true,
    apply(r, car, send) {
      const date = (r[0] || '').replace(/[./]/g, '-'), src = r[1] || '', no = r[2] || '', fare = Math.round(+String(r[3] || '').replace(/[^\d.]/g, '') || 0);
      if (!src) return '원송장번호 없음'; if (!no) return '화물운송장번호 없음'; if (!isDate(date)) return '접수일 꼴이 다름(2026-01-31)';
      const o = PW.db.orders.filter(x => x.krTracking && PW.norm(x.krTracking) === PW.norm(src))[0]; if (!o) return '원송장번호와 같은 주문이 없음';
      o.cargoTrackings = o.cargoTrackings || []; if (o.cargoTrackings.indexOf(no) >= 0) return '이미 등록된 화물운송장번호';
      o.cargoTrackings.push(no); o.cargoCarrier = car; o.cargoFare = (o.cargoFare || 0) + fare; o.cargoDate = date;
      PW._.log(o, ADM.ME, '화물운송장번호 등록(업로드) / ' + cargoLab(car) + ' : ' + no + (fare ? ' / 운임 ' + won(fare) : ''));
      if (send) sendSms(o, 'CARGO_IVC', '[포스트윙] 주문 ' + o.id + ' 화물 운송장 ' + cargoLab(car) + ' ' + no); return '';
    } });

  /* ================= 운송장출력 · 접수라벨출력 (인쇄) ================= */
  function printPop(title, html, n, width) {
    const body = pop(title, width || 560); body.classList.add('op-print');
    body.innerHTML = `<div class="btnrow between op-noprint"><span class="muted">${n}장</span><span><button class="btn fill" data-print>인 쇄</button> <button class="btn" data-close>닫 기</button></span></div><div class="op-labels">${html}</div>`;
    $('[data-print]', body).onclick = () => window.print();
    return body;
  }
  P.ivcPrint = function (ids) {
    const list = arr(ids).map(PW.order).filter(Boolean); if (!list.length) return ADM.toast('주문을 선택해 주십시오', true);
    const none = list.filter(o => !o.krTracking), co = PW.db.settings.company || {}; let html = '', n = 0;
    list.filter(o => o.krTracking).forEach(o => {
      const r = o.receiver || {}, nos = [o.krTracking].concat(o.subTrackings || []), total = Math.max(nos.length, boxN(o));
      for (let i = 0; i < total; i++) {
        const no = nos[i] || o.krTracking; n++;
        html += `<div class="op-label op-way"><div class="op-way__top"><b>${esc(o.krCarrier || '')}</b><span>${i + 1} / ${total}</span><span class="mono op-way__no">${esc(no)}</span></div>
          <div class="op-way__bar">${barcode(no, 54)}</div>
          <dl><dt>받는 분</dt><dd><b class="op-way__name">${esc(r.nameKo || '')}</b> ${esc(r.phone || '')}<br>(${esc(r.zip || '')}) ${esc(r.addr || '')}</dd>
            <dt>보내는 분</dt><dd>${esc(co.name || '포스트윙')} · ${esc(arrive().name || '')}</dd>
            <dt>품명</dt><dd>${esc(o.items.map(x => x.name || x.nameEn).slice(0, 3).join(', '))}${o.items.length > 3 ? ' 외 ' + (o.items.length - 3) + '건' : ''} · 수량 ${num(qtySum(o))}</dd>
            <dt>배송 요청</dt><dd>${esc(r.memo || '')}</dd><dt>주문번호</dt><dd class="mono">${esc(o.id)} · ${esc(mem(o).box || '')}</dd></dl></div>`;
      }
    });
    if (!n) return ADM.toast('운송장번호가 없습니다 (' + none.map(o => o.id).join(', ') + ')', true);
    const body = printPop('운송장출력', html, n, 620);
    if (none.length) $('.btnrow .muted', body).innerHTML = `${n}장 · <span class="red">운송장번호 없음 ${none.length}건: ${esc(none.map(o => o.id).join(', '))}</span>`;
    return body;
  };
  /* 아름 접수라벨: "1/1 홍길동(SP28)" · 주문번호 바코드 · 부가서비스 · 트래킹번호 · 물류센터 · 운송장번호 바코드(큰 글자) */
  function inLabel(o, it, i, total) {
    const m = mem(o), svc = (o.addons || []).map(a => (PW.addon(a.code) || {}).name).filter(Boolean).join(', '), no = o.krTracking || '';
    return `<div class="op-label op-in"><div class="op-in__top"><b>${i}/${total}</b> &nbsp; <b class="op-in__name">${esc(m.name || '')}</b><small>(${esc(m.box || '')})</small></div>
      <div class="op-in__bar">${barcode(o.id, 44)}<b>${esc(o.id)}</b></div>
      <p>부가서비스 : ${esc(svc)}</p><p>트래킹번호 : ${esc(it ? it.tracking || '' : '')}</p><p class="op-in__ctr">물류센터 : ${esc(o.centerMemo || '')}</p>
      <div class="op-in__rack">${no ? barcode(no, 40) : ''}<b>${esc(no)}</b></div></div>`;
  }
  P.labelPrint = function (ids) {
    const list = arr(ids).map(PW.order).filter(Boolean); if (!list.length) return ADM.toast('주문을 선택해 주십시오', true);
    let html = '', n = 0;
    list.forEach(o => { const its = o.items.filter(i => i.tracking); if (!its.length) { html += inLabel(o, null, 1, 1); n++; } else its.forEach((it, i) => { html += inLabel(o, it, i + 1, its.length); n++; }); });
    return printPop('접수라벨출력', html, n, 520);
  };

  /* ================= 매니패스트 (통관 목록 엑셀 — 아름 실측 30열) ================= */
  P.manifest = function (kind, ids) {
    const k = /AIR|항공/i.test(kind || '') ? 'AIR' : 'SEA', nm = k === 'AIR' ? '항공' : '해운';
    const list = arr(ids).length ? arr(ids).map(PW.order).filter(Boolean) : PW.db.orders.filter(o => ['PAID', 'OUT_READY'].indexOf(o.status) >= 0 && (k === 'AIR' ? o.methodId === 'AIR' : o.methodId !== 'AIR'));
    if (!list.length) return ADM.toast('매니패스트(' + nm + ') 대상 주문이 없습니다 · 결제완료·출고대기 0건');
    const maxItems = Math.max.apply(null, list.map(o => o.items.length));
    const head = ['신청번호', '송장번호(HBL)', 'Shipper 이름', '화주명', '화주 주소', '전화번호', '화물명', '화물명(중문)', '용도(중문)', '재질/모델명(중문)', '브랜드명(중문)', '포장개수', '무게', '체적', '총금액', '실제 수량', 'HS', '개인:1 회사:2', '통관종류', '거래구분', 'SITE 명', '우편번호', '화주주소', '통관고유부호', '판매자 선택', '판매자 선택2', '판매자 선택3'];
    for (let i = 1; i <= maxItems; i++) head.push('아이템 ' + i, '품목수량 ' + i, '품목단가 ' + i);
    const rows = [head];
    list.forEach(o => {
      const r = o.receiver || {}, it0 = o.items[0] || {}, biz = r.kind === 'biz', bx = o.boxes || [];
      const realW = bx.reduce((s, b) => s + (+b.w || 0), 0), volW = bx.reduce((s, b) => s + PW.volWeight(b), 0);
      const row = [o.id, o.krTracking || '', '', r.nameKo || '', r.addr || '', String(r.phone || '').replace(/\D/g, ''), (it0.nameEn || it0.name || '') + ' ' + qtySum(o), it0.nameCn || '', it0.useCn || '家用', it0.modelCn || '', it0.brandCn || it0.brand || '无品牌',
        boxN(o), realW.toFixed(2), volW.toFixed(2), r2(amtSum(o)), qtySum(o), it0.hs || '', biz ? 2 : 1, it0.customs === '일반' ? '일반' : '목', 'E', it0.shop || '', r.zip || '', r.addr || '', biz ? r.bizNo || '' : r.pccc || '', '', '', ''];
      o.items.forEach(it => row.push(it.nameEn || it.name || '', it.qty, it.price));
      rows.push(row);
    });
    ADM.download('매니패스트_' + PW.today() + '.csv', rows);
    ADM.toast('매니패스트(' + nm + ') ' + list.length + '건을 내려받았습니다');
    return rows;
  };

  /* ================= 4-6. 묶음 · 나눔 · 주문복사 ================= */
  const MERGEABLE = ['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'NOT_ARRIVED', 'ERR_IN'];
  P.merge = function (ids) {
    ids = arr(ids); const base = need(ids[0]); if (!base) return;
    const body = pop('묶음 배송', 1100);
    const cand = PW.db.orders.filter(o => o.id !== base.id && o.memberId === base.memberId && o.centerId === base.centerId && o.methodId === base.methodId && MERGEABLE.indexOf(o.status) >= 0 && !o.charges.length);
    body.innerHTML = `${baseHead(base)}
      <table class="list"><tr><th><label><input type="checkbox" data-all> 주문번호</label></th><th>신청구분<br>출고여부</th><th>배송센터<br>운송방식</th><th>수취인</th><th>트래킹수<br>입고수</th><th>수량<br>총액</th><th>랙번호</th><th>입고상태<br>진행상태</th><th>일자</th></tr>
        ${cand.map(o => `<tr><td><label><input type="checkbox" data-m="${esc(o.id)}" ${ids.indexOf(o.id) >= 0 ? 'checked' : ''}> <b>${esc(o.id)}</b></label></td>${bundleCells(o, true)}</tr>`).join('') || '<tr><td colspan="9" class="empty">묶을 수 있는 주문 건이 없습니다</td></tr>'}</table>
      ${FOOT('묶음 저장')}
      <table class="form op-c" style="margin-top:12px"><tr><th>수취인</th><td class="l"><select data-rcv>${ADM.opts([base].concat(cand).map(o => [o.id, o.id + ' · ' + ((o.receiver || {}).nameKo || '') + ' · ' + ((o.receiver || {}).addr || '')]), base.id)}</select> <span class="muted">묶은 주문이 쓸 수취인</span></td></tr></table>`;
    $('[data-all]', body).onchange = e => $$('[data-m]', body).forEach(c => (c.checked = e.target.checked));
    $('[data-save]', body).onclick = () => {
      const pick = [base.id].concat($$('[data-m]:checked', body).map(c => c.dataset.m)), rcv = $('[data-rcv]', body).value;
      if (pick.length < 2) return ADM.toast('묶음 처리할 주문을 선택해 주십시오', true);
      if (pick.indexOf(rcv) < 0) return ADM.toast('수취인은 묶는 주문 가운데에서 선택해 주십시오', true);
      if (!confirm('선택 주문 건을 묶음 처리하시겠습니까?')) return;
      const keep = PW._.clone(PW.order(rcv).receiver || {}), r = PW.mergeOrders(pick, ADM.ME);
      if (r && r.ok === false) return ADM.toast('묶음 처리할 수 없는 주문 건입니다. ' + r.why, true);
      const n = PW.order(r.id); if (rcv !== base.id) { n.receiver = keep; PW._.log(n, ADM.ME, '묶음 수취인 : ' + (keep.nameKo || '') + ' (' + rcv + ')'); PW.save(); }
      ADM.closeModal(body); ADM.toast('묶음 저장 · 새 주문 ' + r.id);
    };
    return body;
  };
  P.split = function (id) {
    const o = need(id); if (!o) return;
    const body = pop('나눔 배송', 1100), ok = MERGEABLE.indexOf(o.status) >= 0 && !o.charges.length;
    body.innerHTML = `${baseHead(o)}
      <table class="list"><tr><th>상품번호</th><th><label><input type="checkbox" data-all> 상품번호</label></th><th>상품 이미지</th><th>SHOP MALL<br>(품목명.) 상품명</th><th>색상<br>사이즈</th><th>수량/단가<br>총액</th><th>트래킹번호<br>랙번호</th><th>입고상태</th><th>등록일<br>수정일</th></tr>
        ${o.items.map((it, i) => `<tr><td class="bold">${i + 1}</td><td><input type="checkbox" data-i="${i}"><br><input type="number" class="op-n" min="1" max="${esc(it.qty)}" value="${esc(it.qty)}" data-q="${i}"></td><td>${thumb(it)}</td>
          <td class="l">SITE : ${esc(it.shop || '')}<br>품목 : ${esc(it.category || '')}<br>상품명 : ${esc(it.name || '')}${it.nameEn ? ' (' + esc(it.nameEn) + ')' : ''}</td><td>${esc(it.color || '')}<br>${esc(it.size || '')}</td>
          <td><b class="red">${num(it.qty)} / ${yuan(it.price)}</b><br><b>${yuan((+it.qty || 0) * (+it.price || 0))}</b> ${sub$((+it.qty || 0) * (+it.price || 0))}</td><td><b>${esc(it.tracking || '')}</b><br>${esc(it.rack || '')}</td><td>${esc(itemState(it))}</td><td>${esc(o.created)}<br>${esc(it.arrivedAt || o.updated)}</td></tr>`).join('')}</table>
      ${FOOT('나눔 저장')}`;
    $('[data-all]', body).onchange = e => $$('[data-i]', body).forEach(c => (c.checked = e.target.checked));
    $('[data-save]', body).onclick = () => {
      const picks = $$('[data-i]:checked', body).map(c => ({ i: +c.dataset.i, q: Math.floor(+$(`[data-q="${c.dataset.i}"]`, body).value || 0) }));
      if (!ok) return ADM.toast('나눔 처리할 수 없는 주문 건입니다. 입고완료까지의 주문(비용 책정 전)만 나눌 수 있습니다', true);
      if (!picks.length) return ADM.toast('나눔 처리할 상품을 선택해 주십시오', true);
      for (const p of picks) { const it = o.items[p.i]; if (p.q < 1) return ADM.toast('수량은 0 이 될 수 없습니다', true); if (p.q > +it.qty) return ADM.toast('최대수량(' + it.qty + ')을 초과할 수 없습니다', true); }
      if (picks.length === o.items.length && picks.every(p => p.q >= +o.items[p.i].qty)) return ADM.toast('전체 상품을 나눔 처리할 수 없습니다', true);
      if (!confirm('선택 상품을 나눔 처리하시겠습니까?')) return;
      // 수량 일부만 나누는 줄은 먼저 줄을 둘로 쪼갠 뒤 새 줄을 넘김
      const idxs = [];
      picks.forEach(p => { const it = o.items[p.i]; if (p.q >= +it.qty) idxs.push(p.i); else { const c = PW._.clone(it); c.qty = p.q; c.log = []; it.qty = +it.qty - p.q; o.items.push(c); idxs.push(o.items.length - 1); } });
      const r = PW.splitOrder(o.id, idxs, ADM.ME);
      if (!ADM.say(r)) return;
      ADM.closeModal(body); ADM.toast('나눔 저장 · 새 주문 ' + r.id);
    };
    return body;
  };
  P.orderCopy = function (id) {
    const o = need(id); if (!o) return;
    if (!confirm('선택 주문 건을 복사하시겠습니까?')) return;
    let nid;
    if (PW.copyOrder) { const r = PW.copyOrder(id, ADM.ME); if (r && r.ok === false) { ADM.say(r); return; } nid = r && typeof r === 'object' ? r.id : r; }
    else {
      const c = PW._.clone;
      nid = PW.createOrder({ type: o.type, memberId: o.memberId, centerId: o.centerId, methodId: o.methodId, receiver: c(o.receiver || {}), addons: c(o.addons || []), centerMemo: o.centerMemo, autoPay: o.autoPay, coupon: '', dest: o.dest ? c(o.dest) : null, actor: ADM.ME,
        items: o.items.map(i => { const x = c(i); ['state', 'arrivedAt', 'inWeight', 'cod', 'rack', 'errReason', 'errMemo', 'errPhotos', 'errResolved', 'photos', 'subTrackings', 'log'].forEach(k => delete x[k]); x.tracking = ''; return x; }) }, true);   // 트래킹번호는 한 주문에만 있어야 해서 비움
      PW.log(nid, ADM.ME, '주문복사 / 원본 주문번호 : ' + o.id);
    }
    ADM.toast('주문을 복사했습니다 · 새 주문 ' + nid); return nid;
  };

  /* ================= 4-8. 수취인수정 (수취인주소 변경) · 반품정보 변경 ================= */
  const REQS = ['배송 전 연락 바랍니다', '부재시 휴대폰으로 연락주세요', '부재시 경비실에 맡겨주세요', '부재시 집앞에 놔주세요', '택배함에 맡겨주세요'];
  P.consignee = function (id) {
    const o = need(id); if (!o) return;
    const r = o.receiver || {}, body = pop('수취인주소 변경', 1000), biz = r.kind === 'biz', m = mem(o);
    body.innerHTML = `<table class="form op-c op-adrs">
        <tr><th>이름(상호)</th><td class="l"><div class="op-line"><span>한글</span><input type="text" data-k="nameKo" value="${esc(r.nameKo || '')}" class="op-must" style="width:160px"></div>
          <div class="op-line"><span>영문</span><input type="text" data-k="nameEn" value="${esc(r.nameEn || '')}" class="op-must" style="width:160px"> &nbsp; *사업자 영문명은 반드시 고쳐주세요 (한글발음나는대로 입력시 통관지연)</div></td></tr>
        <tr><th>통관구분</th><td class="l"><label class="op-chk op-plainlab"><input type="radio" name="opKind" value="person" ${biz ? '' : 'checked'}> 개인</label> &nbsp;&nbsp; <label class="op-chk op-plainlab"><input type="radio" name="opKind" value="biz" ${biz ? 'checked' : ''}> 사업자</label> &nbsp;&nbsp;
          <input type="text" data-ctms class="op-must mono" style="width:160px" value="${esc(biz ? r.bizNo || '' : r.pccc || '')}"></td></tr>
        <tr><th>주소 및 연락처</th><td class="l">
          <div class="op-line"><span class="w">연락처</span><input type="text" data-k="phone" value="${esc(r.phone || '')}" class="op-must" style="width:160px"></div>
          <div class="op-line"><span class="w">주소 검색</span><input type="text" data-q style="width:140px"> <button class="btn op-green" data-find>우편번호 검색</button></div>
          <div data-found></div>
          <div class="op-line"><span class="w">우편번호</span><input type="text" data-k="zip" value="${esc(r.zip || '')}" maxlength="5" class="op-must" style="width:60px"></div>
          <div class="op-line"><span class="w">주소</span><input type="text" data-k="addr" value="${esc(r.addr || '')}" class="op-must" style="width:660px"></div>
          <div class="op-line"><span class="w">상세주소</span><input type="text" data-k="addr2" value="${esc(r.addr2 || '')}" class="op-must" style="width:660px"></div>
          <div class="op-line"><span class="w"></span>* 도로명 주소를 써주세요. 지번 주소 기재 시 통관/세관에서 오류로 분류시켜 통관지연이 될 수 있습니다.</div></td></tr>
        <tr><th>배송 요청사항</th><td class="l"><select data-req>${ADM.opts(REQS, REQS.indexOf(r.memo) >= 0 ? r.memo : '', '= 직접기재')}</select>
          <input type="text" data-k="memo" value="${esc(r.memo || '')}" class="op-wide" style="margin:5px 0">
          <div>* 국내 배송기사 분께 전달하고자 하는 요청사항을 남겨주세요(예: 부재 시 휴대폰으로 연락주세요.)</div></td></tr>
      </table>${FOOT('저 장')}`;
    const kind = () => $('[name=opKind]:checked', body).value;
    $$('[name=opKind]', body).forEach(x => (x.onchange = () => { $('[data-ctms]', body).value = kind() === 'biz' ? r.bizNo || '' : r.pccc || ''; }));
    $('[data-req]', body).onchange = e => { if (e.target.value) $('[data-k=memo]', body).value = e.target.value; };
    // 주소 검색: 회원 주소·주소록·이 회원의 다른 주문 수취인에서 찾음
    $('[data-find]', body).onclick = () => {
      const q = $('[data-q]', body).value.trim(), pool = [{ zip: m.zip, addr: m.addr }].concat((m.addrBook || []).map(a => ({ zip: a.zip, addr: a.addr }))).concat(PW.db.orders.filter(x => x.memberId === o.memberId).map(x => ({ zip: (x.receiver || {}).zip, addr: (x.receiver || {}).addr })));
      const seen = {}, hit = pool.filter(a => a.addr && !seen[a.addr] && (seen[a.addr] = 1) && (!q || (a.addr + ' ' + a.zip).indexOf(q) >= 0));
      $('[data-found]', body).innerHTML = hit.length ? `<ul class="op-found">${hit.slice(0, 8).map((a, i) => `<li><button class="btn" data-pick="${i}">선택</button> (${esc(a.zip || '')}) ${esc(a.addr)}</li>`).join('')}</ul>` : '<p class="op-line muted">검색된 주소가 없습니다. 우편번호와 주소를 직접 입력해 주십시오.</p>';
      $$('[data-pick]', body).forEach(b => (b.onclick = () => { const a = hit[+b.dataset.pick]; $('[data-k=zip]', body).value = a.zip || ''; $('[data-k=addr]', body).value = a.addr; $('[data-k=addr2]', body).value = ''; $('[data-found]', body).innerHTML = ''; }));
    };
    $('[data-save]', body).onclick = () => {
      const n = Object.assign({}, r, { kind: kind() }); $$('[data-k]', body).forEach(x => (n[x.dataset.k] = x.value.trim()));
      const c = $('[data-ctms]', body).value.trim(); if (n.kind === 'biz') n.bizNo = c; else n.pccc = c.toUpperCase();
      if (!n.nameKo) return ADM.toast('이름(상호)을 입력해 주십시오', true);
      if (!n.phone) return ADM.toast('연락처를 입력해 주십시오', true);
      if (!n.zip || !n.addr) return ADM.toast('우편번호와 주소를 입력해 주십시오', true);
      if (n.kind === 'person' && n.pccc && !/^P\d{12}$/.test(n.pccc)) return ADM.toast('개인통관고유부호는 P 와 숫자 12자리입니다', true);
      if (n.kind === 'biz' && !n.bizNo) return ADM.toast('사업자번호를 입력해 주십시오', true);
      if (n.addr2) n.addr = n.addr + ' ' + n.addr2;   // 고객 화면은 주소 한 칸을 보므로 합쳐 둠
      delete n.addr2;
      const NM = { nameKo: '이름', nameEn: '영문 이름', kind: '통관구분', pccc: '개인통관고유부호', bizNo: '사업자번호', phone: '연락처', zip: '우편번호', addr: '주소', memo: '배송 요청사항' };
      const diff = Object.keys(NM).filter(k => String(r[k] || '') !== String(n[k] || '')).map(k => NM[k] + ' : ' + (r[k] || '') + ' → ' + (n[k] || ''));
      if (!diff.length) { ADM.closeModal(body); return ADM.toast('바뀐 내용이 없습니다'); }
      o.receiver = n; PW._.log(o, ADM.ME, '수취인주소 변경 / ' + diff.join(' / ')); PW.save();
      ADM.closeModal(body); ADM.toast('수취인 정보를 저장했습니다');
    };
    return body;
  };
  P.returnInfo = function (id) {
    const o = need(id); if (!o) return;
    const ri = o.returnInfo || {}, rc = ri.receiver || {}, ways = PW.RETURN_WAYS || ['리턴레이블(첨부파일)', '리턴레이블(박스동봉)', '반품접수번호', '센터택배이용'], body = pop('반품정보 수정', 1000);
    body.innerHTML = `<table class="form op-c op-adrs">
        <tr><th>반품방법</th><td class="l">${ways.map(w => `<label class="op-chk op-plainlab"><input type="radio" name="opWay" value="${esc(w)}" ${(ri.way || ways[0]) === w ? 'checked' : ''}> ${esc(w)}</label>`).join(' &nbsp;&nbsp; ')}</td></tr>
        <tr><th>반품처 주소</th><td class="l">
          <div class="op-line"><span class="w">반품처 이름</span><input type="text" data-k="name" value="${esc(rc.name || '')}" style="width:140px"></div>
          <div class="op-line"><span class="w">연락처</span><input type="text" data-k="phone" value="${esc(rc.phone || '')}" style="width:140px"></div>
          <div class="op-line"><span class="w">우편번호</span><input type="text" data-k="zip" value="${esc(rc.zip || '')}" class="op-must" style="width:120px"></div>
          <div class="op-line"><span class="w">주소</span><input type="text" data-k="addr" value="${esc(rc.addr || '')}" class="op-must" style="width:700px"></div></td></tr>
        <tr><th>센터 요청사항</th><td class="l"><input type="text" data-memo class="op-wide" value="${esc(ri.memo || '')}"></td></tr>
        <tr><th>리턴레이블</th><td class="l"><input type="file" data-file> ${ri.labelFile ? `<span class="muted">등록됨: ${esc(ri.labelName || '파일')}</span>` : ''}</td></tr>
      </table>${FOOT('저 장')}`;
    let label = null; $('[data-file]', body).onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => (label = { data: rd.result, name: f.name }); rd.readAsDataURL(f); };
    $('[data-save]', body).onclick = () => {
      const rcv = {}; $$('[data-k]', body).forEach(x => (rcv[x.dataset.k] = x.value.trim()));
      if (!rcv.zip || !rcv.addr) return ADM.toast('반품처 우편번호와 주소를 입력해 주십시오', true);
      const patch = { way: $('[name=opWay]:checked', body).value, receiver: rcv, memo: $('[data-memo]', body).value.trim() }; if (label) { patch.labelFile = label.data; patch.labelName = label.name; }
      if (PW.setReturnInfo && o.type === 'return') { if (!ADM.say(PW.setReturnInfo(id, patch, ADM.ME))) return; }
      else { o.returnInfo = Object.assign({}, ri, patch); PW._.log(o, ADM.ME, '반품정보 변경 / 반품방법 : ' + patch.way); PW.save(); }
      ADM.closeModal(body); ADM.toast('반품정보를 저장했습니다');
    };
    return body;
  };

  /* ================= 4-7. 상품 팝업: 수정 · 추가 · Sub Tracking · 부가서비스 변경 · 센터 변경 ================= */
  const catOpts = sel => { const c = cats(); return ADM.opts((c.indexOf(sel) < 0 && sel ? c.concat([sel]) : c).map(x => [x, '[목록통관] ' + x]), sel || '', '= 통관품목 선택'); };
  function bindCatSearch(root) { $$('[data-catq]', root).forEach(q => (q.oninput = () => { const s = q.closest('td').querySelector('[data-k="category"]'), v = q.value.trim(); if (!v) return; const hit = $$('option', s).filter(x => x.value && x.textContent.indexOf(v) >= 0)[0]; if (hit) s.value = hit.value; })); }
  P.proEdit = function (id, idx) {
    const o = need(id); if (!o) return;
    if (idx == null || idx < 0 || !o.items[idx]) return P.proAdd(id);
    const it = o.items[idx], lock = it.state === 'ARRIVED', body = pop('상품정보 수정', 1100);
    const f = (k, cls, ph, w, extra) => `<input type="text" data-k="${k}" value="${esc(it[k] == null ? '' : it[k])}" class="${cls || ''}" placeholder="${esc(ph || '')}" style="width:${w || 200}px" ${extra || ''}>`;
    body.innerHTML = `<table class="form op-c op-pro">
        <tr><td colspan="7" class="op-noti"><b class="red">적색 입력 항목</b>은 꼭 입력해주십시오. <b class="red">회색 입력 항목</b>은 수정을 할 수 없습니다.</td></tr>
        <tr><td rowspan="5" class="op-imgcell"><div data-img>${thumb(it)}</div><label class="btn op-green">이미지등록<input type="file" accept="image/*" data-file hidden></label></td>
          <th>트래킹번호</th><td class="l">${f('tracking', lock ? 'op-lock' : 'op-must', '트래킹번호', 250, lock ? 'disabled' : '')}</td><th>주문사이트</th><td class="l">${f('shop', 'op-must', '주문사이트', 170)}</td><th>오더번호</th><td class="l">${f('shopOrderNo', '', '쇼핑몰 오더번호', 220)}</td></tr>
        <tr><th>상품명</th><td colspan="5" class="l">${f('nameEn', 'op-must', '영문 상품명', 820)}</td></tr>
        <tr><th>통관품목</th><td colspan="5" class="l"><input type="text" data-catq placeholder="통관품목 검색" style="width:230px"> <select data-k="category" style="width:580px">${catOpts(it.category)}</select></td></tr>
        <tr><th>색상</th><td class="l">${f('color', 'op-must', '색상', 250)}</td><th>사이즈</th><td class="l">${f('size', '', '사이즈', 170)}</td><th>입고상태</th><td class="l bold">${esc(itemState(it))}</td></tr>
        <tr><th>수량 / 단가</th><td class="l"><input type="number" min="1" data-k="qty" value="${esc(it.qty)}" class="op-must" style="width:64px"> 개 / ¥ <input type="number" min="0" step="0.01" data-k="price" value="${esc(it.price)}" class="op-must" style="width:96px"></td><th>상품URL</th><td colspan="3" class="l">${f('url', '', '상품 URL', 500)}</td></tr>
      </table>${FOOT('저 장')}
      <table class="form op-c" style="margin-top:12px">
        <tr><th>상품명(한글)</th><td class="l">${f('name', '', '', 280)}</td><th>브랜드/셀러</th><td class="l">${f('brand', '', '', 170)}</td><th>바코드번호</th><td class="l">${f('barcode', 'mono', '', 170)}</td></tr>
        <tr><th>중국 택배사</th><td class="l"><select data-k="carrier">${ADM.opts(PW.CN_CARRIERS, it.carrier || '', '= 선택')}</select></td><th>HS</th><td class="l">${f('hs', 'mono', '', 170)}</td><th>이미지 URL</th><td class="l">${f('img', '', '', 170)}</td></tr>
      </table>`;
    bindCatSearch(body);
    $('[data-file]', body).onchange = e => { const fl = e.target.files[0]; if (!fl) return; const rd = new FileReader(); rd.onload = () => { $('[data-k=img]', body).value = rd.result; $('[data-img]', body).innerHTML = `<img class="op-thumb" src="${esc(rd.result)}" alt="">`; }; rd.readAsDataURL(fl); };
    $('[data-save]', body).onclick = () => {
      const v = {}; $$('[data-k]', body).forEach(x => (v[x.dataset.k] = x.value.trim())); v.qty = Math.floor(+v.qty || 0); v.price = r2(v.price);
      if (!v.name && !v.nameEn) return ADM.toast('상품명을 입력해 주십시오', true);
      if (v.qty < 1) return ADM.toast('수량을 입력해 주십시오', true);
      const trk = v.tracking, bt = String(it.tracking || ''); delete v.tracking;
      if (!lock && trk !== bt) { if (!ADM.say(PW.setItemTracking(o.id, idx, trk, ADM.ME))) return; it.log = it.log || []; it.log.push({ at: PW.now(), actor: ADM.ME, text: '트래킹번호 등록 - ' + o.id + ' / 트래킹번호 : ' + bt + ' → ' + trk }); }
      const NM = { shop: '주문사이트', shopOrderNo: '오더번호', nameEn: '상품명', category: '통관품목', color: '색상', size: '사이즈', qty: '수량', price: '단가', url: '상품URL', name: '상품명(한글)', brand: '브랜드/셀러', barcode: '바코드번호', carrier: '중국 택배사', hs: 'HS', img: '이미지' };
      const diff = Object.keys(NM).filter(k => String(it[k] == null ? '' : it[k]) !== String(v[k])).map(k => NM[k] + ' : ' + (k === 'img' ? '(변경)' : (it[k] == null ? '' : it[k]) + ' → ' + v[k]));
      Object.keys(NM).forEach(k => (it[k] = v[k]));
      if (diff.length) { const t = '상품수정 - ' + o.id + ' (' + (it.name || it.nameEn) + ') / ' + diff.join(' / '); PW._.log(o, ADM.ME, t); it.log = it.log || []; it.log.push({ at: PW.now(), actor: ADM.ME, text: t }); }
      PW.save(); ADM.closeModal(body); ADM.toast('상품 정보를 저장했습니다');
    };
    return body;
  };
  P.proAdd = function (id) {
    const o = need(id); if (!o) return;
    const body = pop('상품정보 추가', 1100), blank = () => ({ tracking: '', shop: '', shopOrderNo: '', nameEn: '', category: '', qty: '', price: '', url: '', color: '', size: '', img: '' }); let rows = [blank()];
    const read = () => { $$('[data-row]', body).forEach((t, i) => $$('[data-k]', t).forEach(x => (rows[i][x.dataset.k] = x.value.trim()))); };
    function sum() { read(); $('[data-o=q]', body).textContent = num(rows.reduce((s, r) => s + (+r.qty || 0), 0)); $('[data-o=a]', body).textContent = f2(rows.reduce((s, r) => s + (+r.qty || 0) * (+r.price || 0), 0)); }
    function draw() {
      const f = (r, k, cls, ph, w, type) => `<input type="${type || 'text'}" ${type === 'number' ? 'min="0" step="0.01"' : ''} data-k="${k}" value="${esc(r[k])}" class="${cls || ''}" placeholder="${esc(ph)}" style="width:${w}px">`;
      body.innerHTML = rows.map((r, i) => `<table class="form op-c op-pro" data-row="${i}">
          <tr><td rowspan="5" class="op-imgcell"><div data-img>${thumb(r)}</div><label class="btn op-green">이미지등록<input type="file" accept="image/*" data-file="${i}" hidden></label><input type="hidden" data-k="img" value="${esc(r.img)}"></td>
            <th>트래킹번호</th><td class="l">${f(r, 'tracking', 'op-must', '트래킹번호', 250)}</td><th>주문사이트</th><td class="l">${f(r, 'shop', '', '주문사이트', 170)}</td><th>오더번호</th><td class="l">${f(r, 'shopOrderNo', '', '쇼핑몰 오더번호', 220)}</td></tr>
          <tr><th>상품명</th><td colspan="5" class="l">${f(r, 'nameEn', 'op-must', '영문 상품명', 820)}</td></tr>
          <tr><th>통관품목</th><td colspan="5" class="l"><input type="text" data-catq placeholder="통관품목 검색" style="width:230px"> <select data-k="category" style="width:580px">${catOpts(r.category)}</select></td></tr>
          <tr><th>수량 / 단가</th><td class="l">${f(r, 'qty', 'op-must', '수량', 80, 'number')} 개 / ¥ ${f(r, 'price', 'op-must', '단가', 100, 'number')}</td><th>상품URL</th><td colspan="3" class="l">${f(r, 'url', '', '상품 URL', 500)}</td></tr>
          <tr><th>색상</th><td class="l">${f(r, 'color', '', '색상', 250)}</td><th>사이즈</th><td class="l">${f(r, 'size', '', '사이즈', 170)}</td><th>입고상태</th><td><button class="btn" data-copy="${i}">복사</button> <button class="btn" data-add="${i}">추가</button> <button class="btn red" data-del="${i}">삭제</button></td></tr>
        </table>`).join('') + `<div class="op-sumbar">총수량 &nbsp; <b class="red" data-o="q">0</b> 개 &nbsp;&nbsp; / &nbsp;&nbsp; 총금액 &nbsp; ¥ <b class="red" data-o="a">0</b></div>${FOOT('저 장')}`;
      bindCatSearch(body);
      $$('[data-k="qty"],[data-k="price"]', body).forEach(x => (x.oninput = sum));
      $$('[data-file]', body).forEach(x => (x.onchange = e => { const fl = e.target.files[0]; if (!fl) return; const rd = new FileReader(); rd.onload = () => { read(); rows[+x.dataset.file].img = rd.result; draw(); }; rd.readAsDataURL(fl); }));
      $$('[data-copy]', body).forEach(b => (b.onclick = () => { read(); const c = Object.assign({}, rows[+b.dataset.copy]); c.tracking = ''; rows.splice(+b.dataset.copy + 1, 0, c); draw(); }));
      $$('[data-add]', body).forEach(b => (b.onclick = () => { read(); rows.splice(+b.dataset.add + 1, 0, blank()); draw(); }));
      $$('[data-del]', body).forEach(b => (b.onclick = () => { read(); if (rows.length < 2) return ADM.toast('상품은 1개 이상이어야 합니다', true); rows.splice(+b.dataset.del, 1); draw(); }));
      $('[data-save]', body).onclick = () => {
        read(); const seen = {};
        for (let i = 0; i < rows.length; i++) { const r = rows[i], n = '#' + (i + 1) + ' ';
          if (!r.nameEn) return ADM.toast(n + '상품명을 입력해 주십시오', true);
          if (!(+r.qty >= 1)) return ADM.toast(n + '수량을 입력해 주십시오', true);
          if (r.tracking) { const k = PW.norm(r.tracking), hit = PW.findByTracking(r.tracking); if (hit) return ADM.toast(n + '주문 ' + hit.order.id + ' 에 이미 있는 트래킹번호입니다', true); if (seen[k]) return ADM.toast(n + '같은 트래킹번호를 두 번 넣었습니다', true); seen[k] = 1; } }
        if (!confirm('상품을 추가하시겠습니까?')) return;
        let n = 0;
        for (const r of rows) {
          const item = { shop: r.shop, shopOrderNo: r.shopOrderNo, tracking: r.tracking, carrier: '', name: r.nameEn, nameEn: r.nameEn, category: r.category || '기타', hs: '', qty: Math.floor(+r.qty), price: r2(r.price), color: r.color, size: r.size, url: r.url, img: r.img };
          if (PW.addItem) { if (!ADM.say(PW.addItem(id, item, ADM.ME))) break; }
          else { item.state = 'WAIT'; o.items.push(item); PW._.log(o, ADM.ME, '상품등록 - ' + o.id + ' (' + item.name + ') / 트래킹번호 : ' + item.tracking + ' / 수량 : ' + item.qty + ' / 합계 : ' + f2(item.qty * item.price)); PW._.linkNodata(o, item); PW.save(); }
          n++;
        }
        if (n) { ADM.closeModal(body); ADM.toast('상품 ' + n + '건을 추가했습니다'); }
      };
      sum();
    }
    draw();
    return body;
  };
  P.subTrk = function (id, idx) {
    const o = need(id); if (!o) return; const it = o.items[idx]; if (!it) return ADM.toast('상품을 찾을 수 없습니다', true);
    const body = pop('Sub Tracking 등록', 900);
    const save = (list, msg) => {
      if (PW.setSubTrackings) { if (!ADM.say(PW.setSubTrackings(id, idx, list, ADM.ME))) return false; }
      else { for (const s of list) { const hit = PW.findByTracking(s); if (hit && hit.item !== it) { ADM.toast('주문 ' + hit.order.id + ' 에 이미 있는 트래킹번호입니다: ' + s, true); return false; } }
        const before = (it.subTrackings || []).join(', '); it.subTrackings = list; PW._.log(o, ADM.ME, 'Sub Tracking 등록 (' + (it.name || it.nameEn) + ') / ' + (before || '없음') + ' → ' + (list.join(', ') || '없음')); PW.save(); }
      ADM.toast(msg); return true;
    };
    function draw() {
      const cur = it.subTrackings || [];
      body.innerHTML = `<table class="form op-c"><tr><th>Sub Tracking</th><td class="l"><input type="text" data-s placeholder="Sub Tracking Number" class="op-wide"></td></tr></table>${FOOT('저 장')}
        ${cur.length ? `<table class="list" style="margin-top:12px"><tr><th>No</th><th>등록된 Sub Tracking</th><th></th></tr>${cur.map((s, i) => `<tr><td>${i + 1}</td><td class="mono">${esc(s)}</td><td><button class="btn red" data-del="${i}">삭제</button></td></tr>`).join('')}</table>` : ''}`;
      $('[data-save]', body).onclick = () => { const v = $('[data-s]', body).value.trim(); if (!v) return ADM.toast('Sub Tracking Number 를 입력해 주십시오', true); if (save(cur.concat([v]), 'Sub Tracking 을 등록했습니다')) draw(); };
      $('[data-s]', body).onkeydown = e => { if (e.key === 'Enter') $('[data-save]', body).click(); };
      $$('[data-del]', body).forEach(b => (b.onclick = () => { if (!confirm('삭제하시겠습니까?')) return; if (save(cur.filter((_, i) => i !== +b.dataset.del), 'Sub Tracking 을 삭제했습니다')) draw(); }));
    }
    draw();
    return body;
  };
  P.svcEdit = function (id) {
    const o = need(id); if (!o) return;
    const body = pop('부가서비스 수정', 1000), has = c => (o.addons || []).filter(a => a.code === c)[0];
    const G = [['검수옵션', /검수|촬영|실사/], ['포장옵션', /포장|성형|에어캡/], ['제거옵션', /제거/], ['통관옵션', /통관/]], used = {};
    const list = PW.db.settings.addons.filter(a => a.code !== 'MULTIBOX' && a.code !== 'ISLAND');
    const groups = G.map(g => [g[0], list.filter(a => !used[a.code] && g[1].test(a.name) && (used[a.code] = 1))]); const etc = list.filter(a => !used[a.code]); if (etc.length) groups.push(['기타옵션', etc]);
    const coupons = PW.myCoupons ? PW.myCoupons(o.memberId, true) : [];
    body.innerHTML = `${sec('부가서비스')}<table class="form op-c">
        <tr><th>출고요청 방식</th><td class="l"><label class="op-chk"><input type="radio" name="opAuto" value="1" ${o.autoPay ? 'checked' : ''}> 자동결제</label> &nbsp;&nbsp; <label class="op-chk"><input type="radio" name="opAuto" value="0" ${o.autoPay ? '' : 'checked'}> 수동결제</label></td></tr>
        ${groups.map(g => `<tr><th>${g[0]}</th><td class="l"><div class="op-opts">${g[1].map(a => { const h = has(a.code); return `<label class="op-chk"><input type="checkbox" data-a="${esc(a.code)}" ${h ? 'checked' : ''}> ${esc(a.name)} <b class="op-price">(${won(a.price)})</b>${a.perQty ? ` <input type="number" min="1" class="op-n" data-aq="${esc(a.code)}" value="${h ? Math.max(1, +h.qty || 1) : 1}" title="수량">` : ''}</label>`; }).join('')}</div></td></tr>`).join('')}
        <tr><th>쿠폰사용</th><td class="l"><select data-coupon><option value="">= 선택</option>${coupons.map(c => `<option value="${esc(c.id)}" ${o.coupon === c.id ? 'selected' : ''}>${esc(c.name || c.title || c.id)}${PW.couponText ? ' (' + esc(PW.couponText(c)) + ')' : ''}</option>`).join('')}</select></td></tr>
        <tr><th>물류센터 요청사항</th><td class="l"><input type="text" data-memo class="op-wide" value="${esc(o.centerMemo || '')}"></td></tr>
      </table>${FOOT('저 장')}`;
    $('[data-save]', body).onclick = () => {
      const ad = $$('[data-a]:checked', body).map(c => { const q = $(`[data-aq="${c.dataset.a}"]`, body); return q ? { code: c.dataset.a, qty: Math.max(1, +q.value || 1) } : { code: c.dataset.a }; });
      const auto = $('[name=opAuto]:checked', body).value === '1', memo = $('[data-memo]', body).value.trim(), cp = $('[data-coupon]', body).value;
      const nm = l => l.map(a => ((PW.addon(a.code) || {}).name || a.code) + (a.qty > 1 ? '×' + a.qty : '')).join(', ') || '없음', diff = [];
      if (nm(o.addons || []) !== nm(ad)) diff.push('부가서비스 : ' + nm(o.addons || []) + ' → ' + nm(ad));
      if (!!o.autoPay !== auto) diff.push('출고요청 방식 : ' + (o.autoPay ? '자동결제' : '수동결제') + ' → ' + (auto ? '자동결제' : '수동결제'));
      if ((o.centerMemo || '') !== memo) diff.push('물류센터 요청사항 : ' + (o.centerMemo || '') + ' → ' + memo);
      if ((o.coupon || '') !== cp) diff.push('쿠폰사용 : ' + (o.coupon || '없음') + ' → ' + (cp || '없음'));
      if (diff.length) { o.addons = ad; o.autoPay = auto; o.centerMemo = memo; o.coupon = cp; PW._.log(o, ADM.ME, '부가서비스 수정 / ' + diff.join(' / ')); PW.save(); }
      ADM.closeModal(body); ADM.toast(diff.length ? '부가서비스를 저장했습니다' : '바뀐 내용이 없습니다');
    };
    return body;
  };
  P.centerEdit = function (id) {
    const o = need(id); if (!o) return;
    const body = pop('배송센터 수정', 1000), cs = PW.db.settings.centers, ms = Object.keys(PW.METHODS);
    body.innerHTML = `<table class="form op-c">
        <tr><th>배송센터</th><td class="l">${cs.map(c => `<label class="op-chk"><input type="radio" name="opCenter" value="${esc(c.id)}" ${c.id === o.centerId ? 'checked' : ''}> ${esc(cname(c.id))}</label>`).join(' &nbsp;&nbsp; ')}</td><th>도착센터</th><td class="l bold">대한민국 - ${esc(short(arrive().name))}</td></tr>
        <tr><th>운송방식</th><td colspan="3" class="l">${ms.map(k => `<label class="op-chk op-plainlab"><input type="radio" name="opMethod" value="${k}" ${k === o.methodId ? 'checked' : ''}> ${esc(mname(k))}</label>`).join(' &nbsp;&nbsp; ')}</td></tr>
      </table>${FOOT('저 장')}`;
    $('[data-save]', body).onclick = () => {
      const c = $('[name=opCenter]:checked', body).value, mth = $('[name=opMethod]:checked', body).value;
      if (c === o.centerId && mth === o.methodId) { ADM.closeModal(body); return ADM.toast('바뀐 내용이 없습니다'); }
      if (o.charges.length) return ADM.toast('비용이 책정된 주문은 센터·운송방식을 바꿀 수 없습니다. 비용 리셋 후 다시 해 주십시오', true);
      const cen = PW.center(c); if (cen && cen.methods && cen.methods.indexOf(mth) < 0) return ADM.toast(cname(c) + ' 센터는 ' + mname(mth) + ' 운송을 하지 않습니다', true);
      const t = '배송센터 수정 / 배송센터 : ' + cname(o.centerId) + ' → ' + cname(c) + ' / 운송방식 : ' + method(o) + ' → ' + mname(mth);
      o.centerId = c; o.methodId = mth; PW._.log(o, ADM.ME, t); PW.save();
      ADM.closeModal(body); ADM.toast('배송센터를 저장했습니다');
    };
    return body;
  };

  /* ================= 고객메모 (목록 줄의 [고객메모]: 배송 요청·물류센터 요청사항 보기·수정) ================= */
  P.custMemo = function (id) {
    const o = need(id); if (!o) return;
    const body = pop('고객메모 - ' + o.id, 760), svc = (o.addons || []).map(a => { const d = PW.addon(a.code); return d ? d.name + (a.qty > 1 ? ' × ' + a.qty : '') : ''; }).filter(Boolean).join(', ');
    body.innerHTML = `<table class="form op-c">
        <tr><th>부가서비스</th><td class="l">${esc(svc)}</td></tr>
        ${PW.destText(o) ? `<tr><th>받을 곳</th><td class="l">${esc(PW.destText(o))}${o.dest && o.dest.memo ? ' · ' + esc(o.dest.memo) : ''}</td></tr>` : ''}
        <tr><th>물류센터 요청사항</th><td class="l"><textarea data-k="centerMemo" rows="4">${esc(o.centerMemo || '')}</textarea></td></tr>
        <tr><th>배송 요청사항</th><td class="l"><input type="text" data-k="rmemo" class="op-wide" value="${esc((o.receiver || {}).memo || '')}"></td></tr>
        <tr><th>관리자메모</th><td class="l"><textarea data-k="adminMemo" rows="3">${esc(o.adminMemo || '')}</textarea></td></tr>
      </table>${FOOT('저 장')}`;
    $('[data-save]', body).onclick = () => {
      const v = {}; $$('[data-k]', body).forEach(x => (v[x.dataset.k] = x.value.trim())); const diff = [];
      if (v.centerMemo !== (o.centerMemo || '')) { diff.push('물류센터 요청사항 : ' + (o.centerMemo || '') + ' → ' + v.centerMemo); o.centerMemo = v.centerMemo; }
      if (v.rmemo !== ((o.receiver || {}).memo || '')) { diff.push('배송 요청사항 : ' + ((o.receiver || {}).memo || '') + ' → ' + v.rmemo); o.receiver = Object.assign({}, o.receiver, { memo: v.rmemo }); }
      if (v.adminMemo !== (o.adminMemo || '')) { diff.push('관리자메모 : ' + (o.adminMemo || '') + ' → ' + v.adminMemo); o.adminMemo = v.adminMemo; }
      if (diff.length) { PW._.log(o, ADM.ME, '메모 수정 / ' + diff.join(' / ')); PW.save(); }
      ADM.closeModal(body); ADM.toast(diff.length ? '메모를 저장했습니다' : '바뀐 내용이 없습니다');
    };
    return body;
  };

  /* ================= 4-9. 주문로그 · 상품로그 · 주문 문의 · 사전 주문 · 통관조회 · 실사 ================= */
  function logPop(title, rows) {
    const body = pop(title, 1000);
    const cont = t => { const p = String(t).split(/ \/ | · /); return `<div class="op-log__h">${esc(p[0])}</div>${p.length > 1 ? `<div class="op-log__b">${p.slice(1).map(esc).join('<br>')}</div>` : ''}`; };
    body.innerHTML = `<table class="list op-log"><tr><th style="width:8%">No</th><th style="width:15%">작업자</th><th>내용</th><th style="width:12%">등록일</th></tr>${rows.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.actor)}</td><td class="l op-log__c">${cont(l.text)}</td><td>${esc(l.at)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">로그가 없습니다</td></tr>'}</table>${FOOT()}`;
    return body;
  }
  P.orderLog = function (id) { const o = need(id); if (!o) return; return logPop('주문 로그 - ' + o.id, (o.log || []).slice().reverse()); };
  P.proLog = function (id, idx) {
    const o = need(id); if (!o) return; const it = o.items[idx]; if (!it) return ADM.toast('상품을 찾을 수 없습니다', true);
    const keys = [it.name, it.nameEn, it.tracking].concat(it.subTrackings || []).filter(Boolean), seen = {};
    const rows = (it.log || []).concat((o.log || []).filter(l => keys.some(k => l.text.indexOf(k) >= 0))).filter(l => { const k = l.at + '|' + l.text; if (seen[k]) return false; seen[k] = 1; return true; });
    rows.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
    return logPop('상품 로그 - 상품번호 : ' + (idx + 1), rows);
  };
  P.chat = function (id) {
    if (!need(id)) return;
    const body = pop('주문문의', 1100); let draft = '';
    function draw(keepSms) {
      const o = PW.order(id), m = mem(o), chats = PW.chats(id);
      if (chats.some(c => c.from === 'member' && !c.read)) { chats.forEach(c => { if (c.from === 'member') c.read = true; }); setTimeout(() => PW.save(), 0); }
      body.innerHTML = `${baseHead(o)}
        <table class="list" style="margin-top:14px"><tr><th>번호</th><th>이미지</th><th>[통관품목]<br>상품명</th><th>[브랜드/셀러]<br>상품코드</th><th>[Tracking No]<br>Order No</th><th>[색상]<br>사이즈</th><th>단가 * 수량<br>합계</th><th>[랙번호]<br>이전 랙번호</th><th>입고상태</th></tr>
          ${o.items.map((it, i) => `<tr><td>${i + 1}</td><td>${thumb(it)}</td><td class="l">[${esc(it.category || '')}]<br><span class="blue">${esc(it.nameEn || it.name || '')}</span></td><td>[${esc(it.brand || '')}]<br>${esc(it.code || '')}</td><td><b>[${esc(it.tracking || '')}]</b><br>${esc(it.shopOrderNo || '')}</td><td><b>[${esc(it.color || '')}]</b><br><b>${esc(it.size || '')}</b></td>
            <td class="r">${yuan(it.price)} * ${num(it.qty)}<br><b>${yuan((+it.qty || 0) * (+it.price || 0))}</b> ${sub$((+it.qty || 0) * (+it.price || 0))}</td><td>[${esc(it.rack || '')}]<br>${esc(it.prevRack || '')}</td><td class="bold">${esc(itemState(it))}</td></tr>`).join('')}</table>
        <div class="op-chat">${chats.map(c => `<div class="op-msg"><div class="op-msg__d">${esc(c.at)}</div><div class="op-msg__n">${c.from === 'member' ? esc(m.name) : '<span class="blue">' + esc(c.by || '관리자') + '</span>'}</div><p>${esc(c.text).replace(/\n/g, '<br>')}</p><button class="btn red" data-del="${esc(c.id)}">삭제</button></div>`).join('')}</div>
        <textarea data-text rows="9" class="op-editor" placeholder="문의 답변을 입력해 주십시오">${esc(draft)}</textarea>
        ${FOOT('전송', sms('N'))}`;
      if (keepSms) $('[data-sms]', body).value = keepSms;
      $('[data-text]', body).oninput = e => (draft = e.target.value);
      $$('[data-del]', body).forEach(b => (b.onclick = () => { if (!confirm('삭제하시겠습니까?')) return; PW.db.chats = PW.db.chats.filter(c => c.id !== b.dataset.del); PW.save(); draw($('[data-sms]', body).value); }));
      $('[data-save]', body).onclick = () => {
        const t = $('[data-text]', body).value.trim(), sv = $('[data-sms]', body).value; if (!t) return ADM.toast('내용을 입력해 주십시오', true);
        draft = ''; const n0 = PW.db.notices.length;
        withSms(sv === 'Y', () => PW.addChat(id, 'admin', t)); const last = PW.chats(id).slice(-1)[0]; if (last) last.by = ADM.ME;   // 알림 확장이 답변 알림을 맡고 있으면 그쪽에서 나감
        if (sv === 'Y' && PW.db.notices.length === n0) sendSms(PW.order(id), 'CHAT', '[포스트윙] 주문 ' + id + ' 문의에 답변이 등록되었습니다.'); else PW.save();
        ADM.toast('전송했습니다'); draw(sv);
      };
    }
    draw();
    PW.on(() => { if (body.isConnected && PW.chats(id).length !== $$('.op-msg', body).length) draw($('[data-sms]', body).value); });   // 고객이 새 글을 남기면 대화를 다시 그림
    return body;
  };
  /* 사전 주문(「이전 주문번호」): 묶음·나눔 전 원래 주문의 상품정보(읽기) */
  P.preOrder = function (pid) {
    const o = (PW.db.merged || []).filter(x => x.id === pid)[0] || PW.order(pid) || (PW.db.deleted || []).filter(x => x.id === pid)[0];
    if (!o) return ADM.toast('이전 주문을 찾을 수 없습니다: ' + (pid || ''), true);
    const body = pop('이전 주문번호 : ' + o.id, 1100);
    body.innerHTML = sec('상품정보') + o.items.map((it, i) => `<table class="form op-c op-pro op-pre">
        <tr><td rowspan="4" class="op-imgcell">상품번호 : <b>${i + 1}</b><br>${thumb(it)}</td><th>트래킹번호</th><td class="l op-big">${esc(it.tracking || '')}</td><th>주문사이트</th><td class="l bold">${esc(it.shop || '')}</td><th>오더번호</th><td class="l bold">${esc(it.shopOrderNo || '')}</td></tr>
        <tr><th>상품명</th><td class="l bold blue">${esc(it.nameEn || it.name || '')}</td><th>통관품목</th><td class="l bold">${esc(it.category || '')}</td><th>브랜드/셀러</th><td class="l bold">${esc(it.brand || '')}</td></tr>
        <tr><th>색상</th><td class="l bold">${esc(it.color || '')}</td><th>사이즈</th><td class="l bold">${esc(it.size || '')}</td><th>입고상태</th><td class="l"><b class="blue">${esc(itemState(it))}</b>${it.arrivedAt ? ' &nbsp; ( 입고일 : ' + esc(String(it.arrivedAt).slice(0, 10)) + ' )' : ''}</td></tr>
        <tr><th>수량 * 단가 = 합계</th><td class="l op-big">${num(it.qty)} 개 &nbsp; x &nbsp; ${f2(it.price)} &nbsp; = &nbsp; <span class="red">${yuan((+it.qty || 0) * (+it.price || 0))}</span></td><td colspan="2"></td><th>랙번호</th><td class="l bold">${esc(it.rack || '')}</td></tr>
      </table>`).join('') + '<div class="modal__foot"><button class="btn fill" data-close>닫기</button></div>';
    return body;
  };
  P.customs = function (id) {
    const o = need(id); if (!o) return;
    const body = pop('통관조회', 1200), r = o.receiver || {}, now = PW.now();
    const steps = o.shippedAt ? [['출고(' + cname(o.centerId) + ')', o.shippedAt, '센터 출고'], ['선적', addDays(o.shippedAt, 1, 9), method(o) + ' 선적'], ['입항', addDays(o.shippedAt, 2, 7), short(arrive().name)], ['반입신고', addDays(o.shippedAt, 2, 11), '보세구역 반입'],
      ['수입신고', addDays(o.shippedAt, 2, 15), r.kind === 'biz' ? '사업자통관' : '목록통관'], ['수입신고 수리', addDays(o.shippedAt, 3, 10), '통관 완료'], ['반출', addDays(o.shippedAt, 3, 14), '국내 택배사 인계 ' + (o.krCarrier || '')]] : [];
    body.innerHTML = `<div class="op-ctms">
        <div class="op-ctms__h">» 주문정보</div>
        <div class="op-ctms__b op-ctms__order">${thumb(o.items[0])}<span class="op-ctms__no"><span class="muted">${esc(TYPE(o))}</span> ${esc(o.id)}</span><span class="op-ctms__chip">${esc(method(o))} / ${o.autoPay ? '자동결제' : '수동결제'} / ${esc(r.nameKo || '')}</span><span class="op-ctms__sum">${num(qtySum(o))} 개 / ${yuan(amtSum(o))}${+FX().USD > 0 ? ' / $' + f2(amtSum(o) * fx() / FX().USD) : ''}</span></div>
        <div class="op-ctms__h">» 통관정보</div>
        <div class="op-ctms__b">${steps.length ? `<table class="list"><tr><th>No</th><th>처리단계</th><th>처리일시</th><th>내용</th><th>상태</th></tr>${steps.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s[0])}</td><td>${s[1] <= now ? esc(s[1]) : ''}</td><td class="l">${esc(s[2])}</td><td>${s[1] <= now ? '<b class="blue">완료</b>' : '<span class="muted">예정</span>'}</td></tr>`).join('')}</table><p class="note">시험용 가짜 진행 자료입니다.</p>` : ''}</div>
        <div class="op-ctms__h">» 국내택배 정보</div>
        <div class="op-ctms__b">${o.krTracking ? `<table class="form op-c"><tr><th>택배사</th><td class="l">${esc(o.krCarrier || '')}</td><th>운송장번호</th><td class="l mono">${esc([o.krTracking].concat(o.subTrackings || []).join(', '))}</td><th>출고일자</th><td class="l">${esc(o.releaseDate || (o.shippedAt || '').slice(0, 10))}</td></tr>
          ${(o.cargoTrackings || []).length ? `<tr><th>화물 운송장</th><td colspan="5" class="l">${esc(cargoLab(o.cargoCarrier))} <span class="mono">${esc(o.cargoTrackings.join(', '))}</span></td></tr>` : ''}</table>` : ''}</div>
      </div>${FOOT()}`;
    return body;
  };
  /* 실사보기. key = 트래킹번호 또는 주문번호. (다른 화면이 쓰는 꼴: photo(주문번호, 상품 순번) · photo('', -1, 노데이터 id) 도 받음) */
  P.photo = function (key, idx, ndId) {
    const db = PW.db, groups = [], raw = l => (l || []).map(s => ({ src: s, worker: '', at: '', fix: '' }));
    const pkg = t => { const k = PW.norm(t), rows = []; const add = (list, worker, at, kind, fix) => (list || []).forEach(src => rows.push({ src: src, worker: worker || '', at: at || '', kind: kind, fix: fix || '' }));
      let seen = false; db.packages.forEach(p => { if (PW.norm(p.tracking) === k) { seen = true; add(p.photos, p.worker, p.at, '', p.photoFixedAt || p.at); } });
      if (!seen) db.nodata.forEach(n => { if (PW.norm(n.tracking) === k) add(n.photos, n.worker, n.at, '', n.at); });
      const hit = PW.findByTracking(t); if (hit) { add(hit.item.photos, '', hit.item.arrivedAt, '', hit.item.arrivedAt); add(hit.item.errPhotos, '', hit.item.arrivedAt, '오류', ''); }
      return rows; };
    const nd = ndId && db.nodata.filter(n => n.id === ndId)[0], o = PW.order(key);
    if (nd) groups.push([nd.tracking, pkg(nd.tracking)]);
    else if (o && idx != null && idx >= 0 && o.items[idx]) groups.push([o.items[idx].tracking || o.id, o.items[idx].tracking ? pkg(o.items[idx].tracking) : raw(o.items[idx].photos)]);
    else if (o) { o.items.forEach(it => { if (it.tracking) groups.push([it.tracking, pkg(it.tracking)]); else if ((it.photos || []).length) groups.push([it.name || it.nameEn || o.id, raw(it.photos)]); }); if ((o.photos || []).length) groups.push([o.id, raw(o.photos)]); }
    else groups.push([key, pkg(key)]);
    const show = groups.filter(g => g[1].length), all = []; show.forEach(g => g[1].forEach(r => all.push(r)));
    const body = pop('실사 이미지', 1100); let no = 0;
    body.innerHTML = (show.length ? show : groups.slice(0, 1).concat(groups.length ? [] : [[key, []]])).map(g => `<table class="list op-plain op-photos"><tr><td colspan="4" class="op-big red">${esc(show.length || groups.length < 2 ? g[0] : key)}</td></tr><tr><th style="width:10%">번호</th><th>이미지</th><th style="width:12%">작업자</th><th style="width:12%">실사일자<br>확정일자</th></tr>
        ${g[1].map(r => { const i = no++; return `<tr><td>${i + 1}</td><td><img class="op-photo" src="${esc(r.src)}" alt="실사 이미지 ${i + 1}" data-big="${i}">${r.kind ? `<div class="red bold">${esc(r.kind)}</div>` : ''}</td><td>${esc(r.worker)}</td><td>${esc(r.at)}<br><b>${esc(r.fix)}</b></td></tr>`; }).join('') || '<tr><td colspan="4" class="empty">등록된 실사 사진이 없습니다</td></tr>'}</table>`).join('') + FOOT();
    $$('[data-big]', body).forEach(im => (im.onclick = () => { const b = pop('실사 이미지 ' + (+im.dataset.big + 1) + ' / ' + all.length, 1200); b.innerHTML = `<img class="op-photo-big" src="${esc(im.src)}" alt="">` + FOOT(); }));
    return body;
  };

  /* ================= 랙지정 (아름 RackReg_W) — 랙발행(주문) · 입고스캔의 랙지정(트래킹) ================= */
  function rackPop(key, isOrder) {
    const body = pop('랙지정', 520); body.classList.add('op-print');
    function draw(found) {
      const db = PW.db, n = PW.norm(key), o = isOrder ? PW.order(key) : null, p = isOrder ? null : db.packages.filter(x => PW.norm(x.tracking) === n)[0];
      const ord = o || (p && p.orderId && PW.order(p.orderId)) || null, cur = (p && p.rack) || (ord || {}).rack || '', kind = ord ? '일반' : '노데이터', cid = ord ? ord.centerId : (p || {}).centerId;
      const size = ($('[data-size]', body) || {}).value || '소';
      body.innerHTML = `<p class="op-rackh op-noprint">${isOrder ? '주문번호' : '트래킹번호'} : <b class="red">${esc(key)}</b></p>
        <table class="form op-c op-noprint">
          <tr><th>주문번호</th><td class="l">${ord ? esc(ord.id) : '<span class="muted">노데이터</span>'}</td></tr>
          <tr><th>랙번호</th><td class="l bold" data-cur>${esc(cur)}</td></tr>
          <tr><th>변경랙</th><td class="l"><select data-size>${['소', '중', '대'].map(s => `<option ${s === size ? 'selected' : ''}>${s}</option>`).join('')}</select> <span data-found class="bold blue">${esc(found || '')}</span></td></tr>
        </table>
        ${cur ? `<div class="op-labels"><div class="op-label op-rack"><b class="op-rack__code">${esc(cur)}</b>${barcode(cur, 50)}<p>${ord ? esc(ord.id) + ' · ' + esc(mem(ord).name || '') + '(' + esc(mem(ord).box || '') + ')' : esc(key)}</p></div></div>` : ''}
        <div class="modal__foot op-noprint"><button class="btn gray" data-re>재검색</button><button class="btn fill" data-save>저장</button><button class="btn" data-init>초기화</button>${cur ? '<button class="btn" data-print>라벨 인쇄</button>' : ''}</div>
        <div class="modal__foot op-noprint"><button class="btn gray op-widebtn" data-close>취소</button></div>`;
      $('[data-re]', body).onclick = () => { const s = $('[data-size]', body).value, r = PW.freeRack(cid, s, kind); draw(r ? '빈 랙 : ' + r.code : kind + '용 빈 랙이 없습니다'); };
      $('[data-save]', body).onclick = () => { const r = PW.rackBySize(key, $('[data-size]', body).value, ADM.ME); if (!ADM.say(r)) return; ADM.toast('랙 ' + (r.rack || '') + ' 지정'); draw(); };
      $('[data-init]', body).onclick = () => {
        if (!cur) return ADM.toast('지정된 랙이 없습니다');
        if (!confirm('랙번호를 초기화하시겠습니까?')) return;
        if (PW.clearRack) PW.clearRack(ord ? { orderId: ord.id } : { tracking: key }, ADM.ME);
        if (ord && (isOrder || ord.rack === cur || !ord.rack)) { ord.items.forEach(i => { if (i.rack === cur) i.rack = ''; }); if (ord.rack === cur) ord.rack = ''; if (!PW.clearRack) PW._.log(ord, ADM.ME, '랙 초기화 / 랙번호 : ' + cur + ' → '); db.packages.forEach(x => { if (x.orderId === ord.id && x.rack === cur) x.rack = ''; }); }
        if (p) p.rack = '';
        if (!ord) db.nodata.forEach(x => { if (PW.norm(x.tracking) === n) x.rack = ''; });
        PW.save(); draw();
      };
      const pr = $('[data-print]', body); if (pr) pr.onclick = () => window.print();
    }
    draw();
    return body;
  }
  P.rackIssue = function (id) { if (!need(id)) return; return rackPop(id, true); };
  P.rackReg = function (tracking) { return rackPop(tracking, false); };

  /* ================= 5. 입고스캔 (주문전체의 [입고스캔] — 아름 WareScan_L) ================= */
  P.scanIn = function () {
    const body = pop('입고스캔', 760), S = { tab: 'scan', center: localStorage.getItem('pw_scan_center') || PW.db.settings.centers[0].id, last: null, from: PW.today(), to: PW.today(), key: '' };
    if (!PW.center(S.center)) S.center = PW.db.settings.centers[0].id;
    const lastHtml = () => { const r = S.last; if (!r) return '';
      if (r.bad) return `<p class="op-scan bad">${esc(r.bad)}</p>`;
      if (r.kind === 'order') return `<p class="op-scan ok"><b>${esc(r.tracking)}</b> → 주문번호 ${esc(r.order.id)}(${esc(method(r.order))}) · 입고 ${r.arrived}/${r.total}${r.done ? ' · 입고완료' : ''}</p>`;
      if (r.kind === 'dup') return `<p class="op-scan bad"><b>${esc(r.tracking)}</b> 이미 입고스캔된 트래킹번호입니다${r.order ? ' (주문번호 ' + esc(r.order.id) + ')' : ''}</p>`;
      return `<p class="op-scan warn"><b>${esc(r.tracking)}</b> → 노데이터${r.member ? ' · 사서함 ' + esc(r.member.box) + ' ' + esc(r.member.name) : ''}</p>`; };
    function draw(focus) {
      const db = PW.db, key = PW.norm(S.key);
      const list = db.packages.filter(p => p.centerId === S.center && (key ? PW.norm(p.tracking).indexOf(key) >= 0 : p.at.slice(0, 10) >= S.from && p.at.slice(0, 10) <= S.to)).slice().reverse();
      body.innerHTML = `<div class="op-scantop"><div class="tabs"><button data-tab="scan" class="${S.tab === 'scan' ? 'on' : ''}">입고스캔</button><button data-tab="nodata" class="${S.tab === 'nodata' ? 'on' : ''}">노데이터</button></div>
          <select data-center aria-label="센터">${ADM.opts(db.settings.centers.map(c => [c.id, cname(c.id)]), S.center)}</select></div>
        ${S.tab === 'scan' ? '<table class="list op-scanform"><tr><th style="width:40%">착불금 (元)</th><th>트래킹번호</th></tr><tr><td><input type="number" min="0" step="0.01" data-cod></td><td><input type="text" data-trk class="mono" autocomplete="off"></td></tr></table>'
          : '<table class="list op-scanform"><tr><th>트래킹번호</th><th style="width:25%">사서함</th><th style="width:20%">수량</th></tr><tr><td><input type="text" data-trk class="mono" autocomplete="off"></td><td><input type="text" data-box class="mono"></td><td><input type="number" min="1" data-qty value="1"></td></tr></table>'}
        <button class="btn fill op-reg" data-reg>${S.tab === 'scan' ? '등록' : '저장'}</button>
        ${lastHtml()}
        <div class="op-scanfind"><input type="date" data-from value="${esc(S.from)}" aria-label="시작일" title="시작일"><input type="date" data-to value="${esc(S.to)}" aria-label="종료일" title="종료일"><button class="btn gray" data-find>검색</button><input type="text" data-key class="mono" placeholder="트래킹번호" value="${esc(S.key)}"></div>
        <div class="op-cards">${list.slice(0, 100).map(p => { const o = p.orderId && PW.order(p.orderId), m = !o && p.memberId && PW.member(p.memberId);
          return `<div class="op-card"><div class="op-card__h"><span>주문번호 : <b class="red">${o ? esc(o.id) + '(' + esc(method(o)) + '-' + ((o.prevOrderIds || []).length > 1 ? '묶음' : '단독') + ')' : '노데이터' + (m ? ' (' + esc(m.box) + ')' : p.box ? ' (' + esc(p.box) + ')' : '')}</b></span><button class="btn fill red" data-delscan="${esc(p.tracking)}" title="입고스캔 삭제" aria-label="입고스캔 삭제">🗑</button></div>
            <table class="form op-c"><tr><th>트래킹번호</th><td class="l"><a href="#" class="mono" data-photo="${esc(p.tracking)}">${esc(p.tracking)}</a>${(p.photos || []).length ? ' <span class="muted">실사 ' + p.photos.length + '</span>' : ''}</td></tr><tr><th>수취시간</th><td class="l">${esc(p.at)}</td></tr><tr><th>착불금</th><td class="l red bold">¥${r2(p.cod).toFixed(2)}</td></tr><tr><th>랙번호</th><td class="l bold">${esc(p.rack || (o ? o.rack : '') || '')}</td></tr><tr><th>작업자</th><td class="l">${esc(p.worker || '')}</td></tr></table>
            <div class="modal__foot"><button class="btn fill" data-rack="${esc(p.tracking)}">랙지정</button>${o ? `<button class="btn gray" data-label="${esc(o.id)}">접수라벨</button>` : ''}</div></div>`; }).join('')}</div>`;
      $$('[data-tab]', body).forEach(b => (b.onclick = () => { S.tab = b.dataset.tab; S.last = null; draw(true); }));
      $('[data-center]', body).onchange = e => { S.center = e.target.value; localStorage.setItem('pw_scan_center', S.center); draw(true); };
      const trk = $('[data-trk]', body);
      const reg = () => {
        const t = trk.value.trim();
        if (t.length < 8) { S.last = { bad: '트래킹번호를 8자 이상 입력해 주십시오' }; return draw(true); }
        const q = { tracking: t, centerId: S.center, worker: ADM.ME };
        if (S.tab === 'scan') q.cod = +$('[data-cod]', body).value || 0;
        else { q.box = $('[data-box]', body).value.trim(); q.memo = '수량 ' + Math.max(1, +$('[data-qty]', body).value || 1); }
        const r = PW.scanInbound(q); r.tracking = t; S.last = r; S.from = S.to = PW.today(); S.key = ''; draw(true);
      };
      $('[data-reg]', body).onclick = reg;
      trk.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); reg(); } };
      $('[data-find]', body).onclick = () => { S.from = $('[data-from]', body).value || PW.today(); S.to = $('[data-to]', body).value || S.from; S.key = $('[data-key]', body).value.trim(); draw(); };
      $('[data-key]', body).onkeydown = e => { if (e.key === 'Enter') $('[data-find]', body).click(); };
      $$('[data-rack]', body).forEach(b => (b.onclick = () => P.rackReg(b.dataset.rack)));
      $$('[data-label]', body).forEach(b => (b.onclick = () => P.labelPrint([b.dataset.label])));
      $$('[data-photo]', body).forEach(b => (b.onclick = e => { e.preventDefault(); P.photo(b.dataset.photo); }));
      $$('[data-delscan]', body).forEach(b => (b.onclick = () => { if (!confirm('삭제하시겠습니까?')) return; if (ADM.say(PW.deleteScan(b.dataset.delscan, ADM.ME))) { S.last = null; draw(); } }));
      if (focus) trk.focus();
    }
    draw(true);
    PW.on(() => { if (body.isConnected && document.activeElement && !body.contains(document.activeElement)) draw(); });   // 랙지정 팝업에서 저장하면 목록의 랙번호를 다시 그림
    return body;
  };
})();
