/* 임시 화면 — 주문전체(아름 구성). 정식 화면(order-all.js)이 같은 id 로 등록되면 그것이 덮어쓴다. */
(function () {
  'use strict';
  const { $, $$, esc, won, num, toast, say, opts } = ADM, st = PW.STATUS;
  const BOARD = [
    ['구매대행', ['BUY_QUOTE', 'BUY_PAY_WAIT', 'BUY_PAID', 'BUY_DONE']],
    ['배송대행', ['TEMP', 'REQ']],
    ['입/출고', ['IN_PROG', 'IN_DONE', 'PACK', 'PAY_WAIT', 'PAID', 'OUT_READY', 'OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID']],
    ['오류', ['ERR_IN', 'ERR_IGN', 'NOT_ARRIVED', 'HOLD', 'CANCEL']],
    ['반품관리', ['RET_REQ', 'RET_PAY_WAIT', 'RET_PAID', 'RET_DONE', 'REFUND_DONE']],
    ['재고관리', ['STOCK_REQ', 'STOCK_IN', 'STOCK_READY', 'STOCK_OUT']]
  ];
  const short = c => st(c).replace(/^구매 |^반품 /, '');
  const mem = o => PW.member(o.memberId) || {};
  const addons = o => (o.addons || []).map(a => { const m = PW.addon(a.code); return m ? m.name : ''; }).filter(Boolean).join(', ');
  const pop = (name, ...a) => (ADM.pop[name] ? ADM.pop[name](...a) : toast('이 팝업은 만드는 중입니다'));
  const TYPE = { delivery: '배송대행', buy: '구매대행', return: '반품대행', stock: '재고관리' };

  function rowBtns(o) {
    const b = (n, f, cls) => `<button class="btn ${cls || ''}" data-pop="${f}" data-id="${o.id}">${n}</button>`, s = o.status, out = [];
    if (['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'NOT_ARRIVED'].includes(s)) out.push(b('나눔배송', 'split'), b('배송묶음', 'merge'));
    if (['IN_DONE', 'PACK'].includes(s)) out.push(b('배송비용', 'shipCharge', 'fill'));
    if (['PAY_WAIT', 'EXTRA_WAIT', 'BUY_PAY_WAIT', 'RET_PAY_WAIT'].includes(s)) out.push(b('배송비용', 'shipCharge'), b('비용리셋', 'chargeReset', 'red'));
    if (s === 'BUY_QUOTE') out.push(b('구매비용', 'buyCharge', 'fill'));
    if (s === 'RET_REQ') out.push(b('반품비용', 'returnCharge', 'fill'));
    if (['PAID', 'OUT_READY', 'OUT_DONE', 'REQ', 'IN_PROG', 'IN_DONE', 'PAY_WAIT'].includes(s)) out.push(b('운송장번호등록', 'ivcNo'), b('경동송장번호등록', 'cargoIvc'));
    if (['PAID', 'OUT_READY', 'OUT_DONE'].includes(s)) out.push(b('운송장출력', 'ivcPrint'));
    if (['OUT_DONE', 'EXTRA_PAID'].includes(s)) out.push(b('추가결제비용', 'extraCharge', 'pink'));
    return out.join('');
  }

  ADM.screen({
    id: 'order/all', menu: '대행종합관리', sub: '주문전체', order: 1,
    render(p) {
      const all = PW.activeOrders(), cnt = c => all.filter(o => o.status === c).length;
      const q = k => ADM.norm(p[k] || '');
      let rows = (p.old ? PW.db.orders : all).filter(o => {
        const m = mem(o);
        if (p.state && o.status !== p.state) return false;
        if (p.type && o.type !== p.type) return false;
        if (p.center && o.centerId !== p.center) return false;
        if (p.from && o.created.slice(0, 10) < p.from) return false;
        if (p.to && o.created.slice(0, 10) > p.to) return false;
        if (q('trk') && !o.items.some(i => ADM.norm(i.tracking).includes(q('trk')))) return false;
        if (q('ivc') && !ADM.norm(o.krTracking).includes(q('ivc'))) return false;
        if (q('no') && !ADM.norm(o.id).includes(q('no'))) return false;
        if (q('pro') && !o.items.some(i => ADM.norm(i.nameEn + i.name).includes(q('pro')))) return false;
        if (q('name') && !ADM.norm(m.name + m.loginId).includes(q('name'))) return false;
        if (q('cons') && !ADM.norm(o.receiver.nameKo).includes(q('cons'))) return false;
        if (q('box') && !ADM.norm(m.box).includes(q('box'))) return false;
        return true;
      }).sort((a, b) => b.created.localeCompare(a.created));
      const pg = ADM.paginate(rows, p.page, +p.size || 50);
      const next = p.state ? (PW.STATUS_TABLE[p.state].next || []) : [];
      const bulk = `<div class="btnrow" style="margin:8px 0">
        ${p.state ? `<select data-to>${opts(next.map(k => [k, st(k)]), '', '= 상태변경')}</select><select data-sms><option value="1">SMS 회원발송</option><option value="0" selected>SMS 발송안함</option></select><button class="btn" data-do="status">주문상태변경</button>` : ''}
        ${['PAY_WAIT', 'EXTRA_WAIT', 'BUY_PAY_WAIT', 'RET_PAY_WAIT'].includes(p.state) ? `<button class="btn" data-do="deposit">예치금결제</button><button class="btn" data-do="ask">입금요청</button>` : ''}
        ${p.state === 'OUT_DONE' ? `<button class="btn" data-do="unship">출고취소</button>` : ''}
        <button class="btn" data-do="open">상품전체보기</button>
        ${['TEMP', 'CANCEL'].includes(p.state) ? `<button class="btn red" data-do="del">삭제</button>` : ''}</div>`;
      return `
      <div class="board" ${p.fold ? 'hidden' : ''}>${BOARD.map(([g, codes]) => `<div class="board__col"><h3>${g}</h3>${codes.filter(c => PW.STATUS_TABLE[c]).map(c => `<a href="#" data-state="${c}" class="${p.state === c ? 'on' : ''}">${esc(short(c))}<b>${cnt(c)}</b></a>`).join('')}</div>`).join('')}</div>
      <div class="btnrow between"><span class="btnrow"><button class="btn" data-pop="scanIn">입고스캔</button><button class="btn gray" data-do="fold">${p.fold ? '상태판 펼치기' : '× close'}</button></span>
        <span class="btnrow"><button class="btn" data-pop="labelPrint">접수라벨출력</button><button class="btn" data-do="xls">엑셀다운로드</button><button class="btn" data-pop="manifest" data-id="SEA">매니(해운)</button><button class="btn" data-pop="manifest" data-id="AIR">매니(항공)</button><button class="btn" data-pop="ivcUpload">운송장대량등록</button><button class="btn" data-pop="cargoUpload">화물운송장 업로드</button><button class="btn pink" data-do="old">${p.old ? '끝난 주문 숨기기' : '출고완료 5일 지난 주문 보기'}</button></span></div>
      <form class="search" id="sf">
        <label>PAGE<select name="size" class="w-s">${opts([20, 50, 100], p.size || 50)}</select></label>
        <label>주문구분<select name="type">${opts(Object.entries(TYPE), p.type, '== 구분')}</select></label>
        <label>주문상태<select name="state">${opts(Object.keys(PW.STATUS_TABLE).map(k => [k, st(k) + ' [' + PW.STATUS_TABLE[k].group + ']']), p.state, '== 상태')}</select></label>
        <label>센터<select name="center">${opts(PW.db.settings.centers.map(c => [c.id, c.name]), p.center, '== 전체')}</select></label>
        <label>시작일<input type="date" name="from" value="${esc(p.from || '')}"></label><label>종료일<input type="date" name="to" value="${esc(p.to || '')}"></label>
        <label>트래킹번호<input name="trk" value="${esc(p.trk || '')}"></label><label>운송장번호<input name="ivc" value="${esc(p.ivc || '')}"></label><label>주문번호<input name="no" value="${esc(p.no || '')}"></label>
        <label>영문상품<input name="pro" value="${esc(p.pro || '')}"></label><label>아이디·이름<input name="name" value="${esc(p.name || '')}"></label><label>수취인명<input name="cons" value="${esc(p.cons || '')}"></label><label>사서함번호<input name="box" value="${esc(p.box || '')}"></label>
        <button class="btn fill">검색</button></form>
      ${bulk}
      <div class="tablewrap"><table class="list">
        <thead><tr><th><input type="checkbox" id="ckAll"><br>No</th><th>주문번호<br>센터</th><th>주문구분<br>배송방식</th><th>사서함 | 랙<br>회원명 | 수취인</th><th>묶음/나눔</th><th>오더넘버<br>트래킹번호</th><th>수량 | 총액</th><th>결제구분<br>결제금액</th><th>운송장번호<br>경동송장번호</th><th>상품입고<br>주문상태</th><th>무게정보</th><th>등록일<br>수정일</th><th>-</th></tr></thead>
        <tbody>${pg.rows.map((o, n) => {
          const m = mem(o), qty = o.items.reduce((s, i) => s + (+i.qty || 0), 0), amt = o.items.reduce((s, i) => s + i.qty * i.price, 0), ch = o.charges[o.charges.length - 1], calc = (o.charges.find(c => c.calc) || {}).calc;
          const arrived = PW.arrived(o), photos = PW.db.packages.filter(k => k.orderId === o.id).reduce((s, k) => s + ((k.photos || []).length), 0);
          return `<tr style="${o.status === 'IN_DONE' ? 'background:#EEF5FD' : ''}">
            <td><input type="checkbox" data-ck="${o.id}"><br><span class="muted">${pg.total - ((pg.page - 1) * (+p.size || 50)) - n}</span><br><button class="btn gray" data-plus="${o.id}">＋</button></td>
            <td class="l"><b>${esc(o.id)}</b>${o.type === 'stock' ? '<span class="red bold">재고</span>' : ''}<br><span class="muted">${esc((PW.center(o.centerId) || {}).name || '')}(${esc((PW.METHODS[o.methodId] || {}).name || '')})</span> <button class="btn" data-view="${o.id}">보기</button> <button class="btn" data-pop="orderCopy" data-id="${o.id}">복사</button></td>
            <td class="l">${TYPE[o.type] || '배송대행'} | ${o.prevOrderIds.length ? '<span class="red">합배송</span>' : '단독배송'} | ${o.autoPay ? '<span class="red">자동결제</span>' : '수동결제'}<br><span class="red bold">${o.receiver.kind === 'biz' ? '사업자통관' : '개인통관'}</span>${PW.destText(o) ? ` <span class="tag">${esc(PW.DEST[o.dest.type])}</span>` : ''} <button class="btn" data-pop="custMemo" data-id="${o.id}">고객메모</button></td>
            <td class="l"><span class="muted mono">#${esc(m.box)}</span> ${o.rack ? `<span class="mono blue">${esc(o.rack)}</span>` : ''} <button class="btn" data-pop="rackIssue" data-id="${o.id}">랙발행</button><br><b>${esc(m.name)}</b> | ${esc(o.receiver.nameKo || '')}</td>
            <td>${o.prevOrderIds.map(esc).join('<br>')}${o.mergeReq ? '<span class="tag warn">합배송 신청</span>' : ''}</td>
            <td class="l mono">${o.items.slice(0, 2).map(i => 'T:' + esc(i.carrier || '') + ' | ' + (esc(i.tracking) || '<span class="muted">없음</span>')).join('<br>')}${o.items.length > 2 ? `<br><span class="muted">외 ${o.items.length - 2}</span>` : ''}${photos ? ` <a href="#" data-pop="photo" data-id="${o.id}">📷${photos}</a>` : ''}</td>
            <td><span class="red">${qty}</span> | ¥${amt.toLocaleString()}</td>
            <td>${ch ? `<b>${PW.CHARGE_TYPE[ch.type]}(${ch.state === 'PAID' ? '결제완료' : '미입금'})</b><br>${num(ch.amount)}원` : ''}</td>
            <td class="mono">${esc(o.krTracking)}${o.krCarrier ? `<br><span class="muted">${esc(o.krCarrier)}</span>` : ''}</td>
            <td><span class="${arrived === o.items.length ? 'red' : 'muted'}">${arrived === o.items.length ? '입고완료' : arrived ? '부분입고' : '입고대기'}</span><br><b>${esc(st(o.status))}</b></td>
            <td class="l">${calc ? `실제무게: ${calc.realW} kg<br>부피무게: ${calc.volW} kg<br>적용무게: <span class="red">${calc.applyW}</span> ${calc.unit}` : ''}</td>
            <td class="muted">${esc(o.created)}<br>${esc(o.updated)}</td>
            <td><div class="btnrow">${rowBtns(o)}</div></td></tr>
          <tr class="sub"><td></td><td colspan="11"><table style="width:100%"><tr><td style="width:120px;border:0;text-align:left">부가서비스 :</td><td style="border:0;text-align:left">${esc(addons(o))}</td></tr>
            <tr><td style="border:0;text-align:left">물류센터요청사항 :</td><td style="border:0;text-align:left">${esc(o.centerMemo)}</td></tr>
            <tr><td style="border:0;text-align:left">관리자메모 :</td><td style="border:0;text-align:left"><input data-memo="${o.id}" value="${esc(o.adminMemo)}" class="red" style="width:calc(100% - 60px)"> <button class="btn" data-memosave="${o.id}">등록</button></td></tr></table>
            <div data-pros="${o.id}" hidden></div></td>
            <td>박스 <b>${o.boxes.length || 1}</b> 개</td></tr>`;
        }).join('') || `<tr><td colspan="13" class="empty">해당 주문이 없습니다</td></tr>`}</tbody></table></div>
      <div class="btnrow" style="margin-top:8px"><label><input type="checkbox" id="ckAll2"> 전체</label></div>${bulk}${pg.html}`;
    },
    after(p, root) {
      const picked = () => $$('[data-ck]:checked', root).map(c => c.dataset.ck);
      $$('[data-state]', root).forEach(a => a.onclick = e => { e.preventDefault(); ADM.setParams({ state: p.state === a.dataset.state ? '' : a.dataset.state, page: '' }); });
      $('#sf', root).onsubmit = e => { e.preventDefault(); const o = { page: '' }; new FormData(e.target).forEach((v, k) => (o[k] = v)); ADM.setParams(o); };
      ['#ckAll', '#ckAll2'].forEach(s => $(s, root).onchange = e => $$('[data-ck]', root).forEach(c => (c.checked = e.target.checked)));
      $$('[data-pop]', root).forEach(b => b.onclick = e => { e.preventDefault(); const f = b.dataset.pop; f === 'merge' ? pop(f, picked().length ? picked() : [b.dataset.id]) : ['labelPrint', 'ivcPrint'].includes(f) ? pop(f, b.dataset.id ? [b.dataset.id] : picked()) : pop(f, b.dataset.id); });
      $$('[data-view]', root).forEach(b => b.onclick = () => ADM.go('order/view', { id: b.dataset.view }));
      $$('[data-memosave]', root).forEach(b => b.onclick = () => { const o = PW.order(b.dataset.memosave); o.adminMemo = $(`[data-memo="${o.id}"]`, root).value; PW.save(); toast('관리자메모 등록'); });
      const showPros = id => { const box = $(`[data-pros="${id}"]`, root), o = PW.order(id); box.hidden = !box.hidden; if (box.hidden) return;
        box.innerHTML = `<table class="list" style="margin-top:6px"><thead><tr><th>번호</th><th>상품명 / 품목</th><th>Tracking No</th><th>색상 / 사이즈</th><th>단가 × 수량</th><th>랙</th><th>입고상태</th><th>-</th></tr></thead><tbody>${o.items.map((i, x) => `<tr><td>${x + 1}</td><td class="l">${esc(i.nameEn || '')} / ${esc(i.name)}<br><span class="muted">${esc(i.category || '')}</span></td><td class="mono">${esc(i.tracking)}</td><td>${esc(i.color || '')} / ${esc(i.size || '')}</td><td>¥${i.price} × ${i.qty}</td><td class="mono">${esc(i.rack || o.rack || '')}</td><td><span class="${i.state === 'ARRIVED' ? 'red' : 'muted'}">${PW.ITEM_STATE[i.state]}</span>${i.errReason ? '<br>' + esc(i.errReason) : ''}</td><td><div class="btnrow"><button class="btn" data-p2="photo" data-k="${esc(i.tracking)}">실사보기</button><button class="btn" data-p2="proEdit" data-x="${x}">수정</button><button class="btn" data-p2="subTrk" data-x="${x}">Sub Tracking 등록</button><button class="btn" data-p2="proLog" data-x="${x}">상품로그</button></div></td></tr>`).join('')}</tbody></table>`;
        $$('[data-p2]', box).forEach(b => b.onclick = () => (b.dataset.p2 === 'photo' ? pop('photo', b.dataset.k || id) : pop(b.dataset.p2, id, +b.dataset.x))); };
      $$('[data-plus]', root).forEach(b => b.onclick = () => showPros(b.dataset.plus));
      $$('[data-do]', root).forEach(b => b.onclick = () => {
        const act = b.dataset.do, ids = picked(), row = b.closest('.btnrow');
        if (act === 'fold') return ADM.setParams({ fold: p.fold ? '' : 1 });
        if (act === 'old') return ADM.setParams({ old: p.old ? '' : 1 });
        if (act === 'open') return $$('[data-plus]', root).forEach(x => showPros(x.dataset.plus));
        if (act === 'xls') return ADM.download('주문목록.csv', [['주문번호', '상태', '회원', '사서함', '수취인', '운송방식', '수량', '운송장', '청구', '등록일']].concat(PW.activeOrders().filter(o => !p.state || o.status === p.state).map(o => [o.id, st(o.status), mem(o).name, mem(o).box, o.receiver.nameKo, (PW.METHODS[o.methodId] || {}).name, o.items.reduce((s, i) => s + i.qty, 0), o.krTracking, o.fees.total, o.created])));
        if (!ids.length) return toast('주문을 체크해 주십시오', true);
        ADM._quiet = true; let ok = 0; const bad = [];
        ids.forEach(id => { let r;
          if (act === 'status') { const to = $('[data-to]', row).value; if (!to) { r = { ok: false, why: '바꿀 상태를 골라 주십시오' }; } else r = PW.setStatus(id, to, ADM.ME, { notify: $('[data-sms]', row).value === '1' }); }
          if (act === 'deposit') r = PW.pay(id, { method: 'deposit', actor: ADM.ME });
          if (act === 'ask') { r = { ok: true }; if (PW.sendNotice) PW.sendNotice(PW.order(id).memberId, 'PAY_ASK', { orderId: id }, { orderId: id }); PW.log(id, ADM.ME, '입금요청 알림'); }
          if (act === 'unship') r = PW.setStatus(id, 'OUT_READY', ADM.ME, { memo: '출고취소', notify: false });
          if (act === 'del') { r = PW.deleteOrder ? PW.deleteOrder(id, ADM.ME) : (PW.db.orders = PW.db.orders.filter(o => o.id !== id), PW.save(), { ok: true }); }
          (r && r.ok === false) ? bad.push(id + ' ' + r.why) : ok++; });
        ADM._quiet = false; ADM.refresh();
        toast(bad.length ? `${ok}건 처리 · ${bad.length}건 안 됨 (${bad[0]})` : `${ok}건 처리`, !!bad.length);
      });
    }
  });
  ADM.screen({ id: 'orders', menu: '대행종합관리', sub: '주문전체', hidden: true, render: p => ADM.screens['order/all'].render(p), after: (p, r) => ADM.screens['order/all'].after(p, r) });

  /* 주문 상세(보기) */
  ADM.screen({
    id: 'order/view', menu: '대행종합관리', sub: '주문전체', title: '주문 상세', hidden: true,
    render(p) {
      const o = PW.order(p.id); if (!o) return '<p class="empty">주문을 찾을 수 없습니다</p>';
      const m = mem(o), r = o.receiver, sec = t => `<h2 class="sec" style="background:#7FA9CE;color:#fff;padding:5px 10px;margin:14px 0 0">${t}</h2>`;
      const qty = o.items.reduce((s, i) => s + (+i.qty || 0), 0), amt = o.items.reduce((s, i) => s + i.qty * i.price, 0);
      const ph = t => PW.db.packages.filter(k => ADM.norm(k.tracking) === ADM.norm(t)).flatMap(k => k.photos || []);
      return `<div class="btnrow between"><b style="font-size:16px">${esc(o.id)} <span class="tag">${esc(st(o.status))}</span></b><span class="btnrow"><button class="btn" data-pop="consignee">수취인수정</button><button class="btn" data-pop="orderLog">주문로그</button><button class="btn" data-pop="chat">주문 문의</button><button class="btn" data-pop="payDetail">결제 상세</button></span></div>
      ${sec('센터 정보')}<table class="form"><tr><th>센터</th><td>${esc((PW.center(o.centerId) || {}).name || '')}(${esc((PW.METHODS[o.methodId] || {}).name || '')})</td><th>수입방식</th><td>${r.kind === 'biz' ? '사업자통관' : '개인통관'} (${o.prevOrderIds.length ? '합배송' : '단독배송'})${PW.destText(o) ? ' · ' + esc(PW.destText(o)) : ''}</td></tr><tr><th>회원</th><td>${esc(m.name)} <span class="mono muted">#${esc(m.box)}</span> · 예치금 ${won(m.balance)}</td><th>랙</th><td class="mono">${esc(o.rack)}</td></tr></table>
      ${sec('수취인 정보')}<table class="form"><tr><th>수취인 주소</th><td colspan="3">${esc(r.zip || '')} ${esc(r.addr || '')}</td></tr><tr><th>수취인 이름(한글)</th><td>${esc(r.nameKo || '')}</td><th>수취인 이름(영문)</th><td>${esc(r.nameEn || '')}</td></tr><tr><th>연락처</th><td>${esc(r.phone || '')}</td><th>받는 사람 정보</th><td>${r.kind === 'biz' ? '사업자번호 ' + esc(r.bizNo || '') : '개인통관고유부호 ' + esc(r.pccc || '')}</td></tr><tr><th>배송 요청 사항</th><td colspan="3">${esc(r.memo || '')}</td></tr></table>
      ${sec('상품 정보')}<table class="list"><thead><tr><th style="width:60px">No</th><th style="width:140px">사진</th><th>상품 목록</th></tr></thead><tbody>${o.items.map((i, x) => { const pics = ph(i.tracking); return `<tr><td>${x + 1}<br><button class="btn" data-pop="proEdit" data-x="${x}">상품수정</button></td><td>${i.img ? `<img src="${esc(i.img)}" style="max-width:110px;max-height:110px">` : ''}${pics.map(s => `<img src="${s}" style="width:54px;height:54px;object-fit:cover;margin:2px;cursor:pointer" data-big>`).join('')}${pics.length ? `<br><a href="#" data-pop="photo" data-k="${esc(i.tracking)}">실사 ${pics.length}장</a>` : ''}</td>
        <td class="l"><table style="border:0"><tr><td style="border:0;text-align:left;width:150px" class="muted">TRACKING NO</td><td style="border:0;text-align:left" class="mono blue">${esc(i.tracking)}</td></tr><tr><td style="border:0;text-align:left" class="muted">입고상태</td><td style="border:0;text-align:left" class="red">(${PW.ITEM_STATE[i.state]})${i.errReason ? ' ' + esc(i.errReason) : ''}</td></tr><tr><td style="border:0;text-align:left" class="muted">상품명 영문/중문 (품목)</td><td style="border:0;text-align:left">${esc(i.nameEn || '')} / ${esc(i.name)}<br>${esc(i.category || '')}</td></tr><tr><td style="border:0;text-align:left" class="muted">색상/사이즈</td><td style="border:0;text-align:left">${esc(i.color || '')} / ${esc(i.size || '')}</td></tr><tr><td style="border:0;text-align:left" class="muted">단가 × 수량</td><td style="border:0;text-align:left">¥${i.price} × ${i.qty} = <span class="red">¥${(i.price * i.qty).toLocaleString()}</span></td></tr><tr><td style="border:0;text-align:left" class="muted">바코드번호</td><td style="border:0;text-align:left">${esc(i.barcode || '')}</td></tr></table></td></tr>`; }).join('')}</tbody></table>
      ${sec('금액 정보')}<table class="form"><tr><th>부가서비스</th><td>${esc(addons(o))}</td><th>총 수량 / 상품 총액</th><td><span class="blue">${qty}</span> / <span class="red">¥${amt.toLocaleString()}</span></td></tr><tr><th>물류센터 요청사항</th><td colspan="3">${esc(o.centerMemo)}</td></tr></table>
      ${sec('결제 정보')}<table class="form"><tr><th>무게정보</th><td>${o.boxes.map((b, n) => `박스${n + 1}: 실무게 ${b.w} kg · 부피무게 ${PW.volWeight(b).toFixed(2)} kg (${b.l || 0} × ${b.wd || 0} × ${b.h || 0} cm)`).join('<br>') || '<span class="muted">아직 재지 않았습니다</span>'}</td></tr>
        ${o.charges.map(c => `<tr><th>${PW.CHARGE_TYPE[c.type]}</th><td><b>- ${PW.CHARGE_TYPE[c.type]} 금액 : ${num(c.amount)} 원 (${c.state === 'PAID' ? '결제완료' : '미입금'})</b>${c.calc ? `<br>- 배송비 : ${num(c.calc.ship)} 원 (적용무게 ${c.calc.applyW}${c.calc.unit})` : ''}${(c.lines || []).map(l => `<br>- ${esc(l.name)} : ${num(l.amount)} 원`).join('')}</td></tr>`).join('')}
        <tr><th>국내 운송장</th><td>${o.krTracking ? esc(o.krCarrier) + ' <span class="mono">' + esc(o.krTracking) + '</span>' + (o.shippedAt ? ' · 출고 ' + esc(o.shippedAt) : '') : '<span class="muted">없음</span>'}</td></tr></table>
      ${sec('주문 기록')}<table class="list"><tbody>${[...o.log].reverse().map(l => `<tr><td style="width:130px" class="muted">${esc(l.at)}</td><td style="width:90px">${esc(l.actor)}</td><td class="l">${esc(l.text)}</td></tr>`).join('')}</tbody></table>
      <div class="modal__foot"><button class="btn lg" id="toList">목록</button></div>`;
    },
    after(p, root) {
      $('#toList', root) && ($('#toList', root).onclick = () => history.back());
      $$('[data-pop]', root).forEach(b => b.onclick = e => { e.preventDefault(); const f = b.dataset.pop; f === 'photo' ? pop(f, b.dataset.k || p.id) : b.dataset.x != null ? pop(f, p.id, +b.dataset.x) : pop(f, p.id); });
      $$('[data-big]', root).forEach(i => i.onclick = () => ADM.modal('실사 사진', `<img src="${i.src}" style="max-width:100%">`, { width: 700 }));
    }
  });
})();
