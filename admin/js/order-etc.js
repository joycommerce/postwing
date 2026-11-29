/* 포스트윙 관리자 화면 — 대행종합관리 작은 메뉴 4개: 상품전체(order/pro) · 입금(결제)확인(order/pay) · 노데이터(order/nodata) · 주문문의(order/chat)
   아름솔루션 OrderPro_L · Payment_L · NoData_L(+NoData_S·TrkPhoto_S) · OrderChat_L(+OrderChatPop_S) 구성. 자료는 PW(shared/store.js) 한 곳. */
(function () {
  'use strict';
  ADM.css('order-etc');
  const E = ADM.esc, $ = ADM.$, $$ = ADM.$$, MENU = '대행종합관리';

  /* ================= 모자란 자료·함수 (없을 때만 보탬) ================= */
  /* 아름 상품 입고상태 7종(입고예정·센터도착·입고완료·부분입고·오류입고·품절·폐기). 자료에 없던 3종을 보탬 */
  PW.ITEM_STATE.CENTER = PW.ITEM_STATE.CENTER || '센터도착';
  PW.ITEM_STATE.PART = PW.ITEM_STATE.PART || '부분입고';
  PW.ITEM_STATE.SOLDOUT = PW.ITEM_STATE.SOLDOUT || '품절';
  const ITEM_ORDER = ['WAIT', 'CENTER', 'ARRIVED', 'PART', 'ERR', 'SOLDOUT', 'DISCARD'];
  const ITEM_LABEL = { PART: '부분입고(수량)', SOLDOUT: '품절(배송)' };           // 아름 선택지 글자
  const itemLabel = c => ITEM_LABEL[c] || PW.ITEM_STATE[c] || c;
  const REOPEN = ['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'NOT_ARRIVED', 'ERR_IN'];   // 입고 단계 주문(포장·결제 전)
  /* 입고 단계 주문의 상태를 상품 입고상태에 맞게 다시 맞춤 */
  function recalcOrder(o, actor) {
    if (REOPEN.indexOf(o.status) < 0) return;
    const it = o.items; let to;
    if (it.some(x => x.state === 'ERR')) to = 'ERR_IN';
    else if (it.length && it.every(x => x.state === 'ARRIVED' || x.state === 'DISCARD' || x.state === 'SOLDOUT') && it.some(x => x.state === 'ARRIVED')) to = 'IN_DONE';
    else if (it.some(x => x.state === 'ARRIVED' || x.state === 'PART' || x.state === 'CENTER')) to = 'IN_PROG';
    else to = o.status === 'TEMP' ? 'TEMP' : 'REQ';
    if (to !== o.status) PW.setStatus(o.id, to, actor, { force: true, system: true, noSave: true, notify: to === 'IN_DONE' });
  }
  /* 상품 한 줄의 입고상태 바꾸기 (상품전체 화면) */
  PW.setItemState = PW.setItemState || function (orderId, idx, state, actor) {
    const o = PW.order(orderId), it = o && o.items[idx];
    if (!it) return { ok: false, why: '상품 없음' };
    if (!PW.ITEM_STATE[state]) return { ok: false, why: '알 수 없는 입고상태' };
    if (it.state === state) return { ok: true };
    if (REOPEN.indexOf(o.status) < 0 || (o.charges || []).length) return { ok: false, why: '포장·결제가 진행된 주문의 상품은 입고상태를 바꿀 수 없습니다' };
    const before = it.state; it.state = state;
    if (state === 'ARRIVED' || state === 'PART') { it.arrivedAt = it.arrivedAt || PW.now(); delete it.errResolved; }
    if (state === 'WAIT' || state === 'CENTER') it.arrivedAt = '';
    if (state === 'ERR') it.errReason = it.errReason || '관리자 지정';
    PW._.log(o, actor || ADM.ME, '상품 상태변경 - ' + o.id + '\n트래킹번호 : ' + (it.tracking || '') + '\n상품번호 : ' + (it.proNo || '') + ' (' + it.name + ')\n상품상태 : ' + PW.ITEM_STATE[before] + ' → ' + PW.ITEM_STATE[state]);
    recalcOrder(o, actor || ADM.ME); PW.save(); return { ok: true };
  };
  /* 노데이터: 최종완료 · 매칭해제 · 삭제 · 자동매칭 · 오래된 것 정리 */
  const ndGet = id => PW.db.nodata.filter(x => x.id === id)[0];
  PW.finishNodata = PW.finishNodata || function (id, actor) {
    const n = ndGet(id); if (!n || n.state !== 'MATCHED') return { ok: false, why: '매칭완료인 노데이터만 최종완료로 넘길 수 있습니다' };
    n.finalAt = PW.now(); if (n.orderId) { const o = PW.order(n.orderId); if (o) PW._.log(o, actor || ADM.ME, '노데이터 ' + n.tracking + ' 최종완료'); } PW.save(); return { ok: true };
  };
  PW.unmatchNodata = PW.unmatchNodata || function (id, actor) {
    const n = ndGet(id); if (!n || n.state !== 'MATCHED' || n.finalAt) return { ok: false, why: '매칭완료 상태만 해제할 수 있습니다' };
    const o = PW.order(n.orderId);
    if (o) {
      if (REOPEN.indexOf(o.status) < 0 || (o.charges || []).length) return { ok: false, why: '포장·결제가 진행된 주문은 매칭을 풀 수 없습니다' };
      const i = o.items.findIndex(x => PW.norm(x.tracking) === PW.norm(n.tracking));
      if (i >= 0) { if (o.items[i].name === '(노데이터 연결 화물)') o.items.splice(i, 1); else { o.items[i].state = 'WAIT'; o.items[i].arrivedAt = ''; } }
      PW._.log(o, actor || ADM.ME, '노데이터 ' + n.tracking + ' 매칭 해제 (상품은 입고예정으로)'); recalcOrder(o, actor || ADM.ME);
    }
    PW.db.packages.forEach(p => { if (PW.norm(p.tracking) === PW.norm(n.tracking)) p.orderId = null; });
    n.state = 'OPEN'; n.orderId = null; PW.save(); return { ok: true };
  };
  PW.deleteNodata = PW.deleteNodata || function (id) {
    const n = ndGet(id); if (!n) return { ok: false, why: '노데이터 없음' };
    if (n.state === 'MATCHED') return { ok: false, why: '매칭완료 건은 지울 수 없습니다. 매칭해제 뒤에 처리해 주십시오' };
    PW.db.nodata = PW.db.nodata.filter(x => x !== n);
    PW.db.packages = PW.db.packages.filter(p => !(PW.norm(p.tracking) === PW.norm(n.tracking) && !p.orderId));
    PW.save(); return { ok: true };
  };
  /* 미매칭 노데이터 전체를 훑어 같은 송장이 들어 있는 주문 상품에 붙임. 다른 회원 사서함으로 온 화물은 붙이지 않고 신청(claim)으로만 남김. 돌려줌: 붙인 건수 */
  PW.autoMatchNodata = PW.autoMatchNodata || function (actor) {
    let cnt = 0;
    PW.db.nodata.slice().forEach(n => {
      if (n.state !== 'OPEN') return;
      const hit = PW.findByTracking(n.tracking);
      if (!hit || hit.order.status === 'CANCEL' || hit.item.state === 'ARRIVED') return;
      if (n.memberId && n.memberId !== hit.order.memberId) { n.claim = n.claim || { memberId: hit.order.memberId, orderId: hit.order.id, at: PW.now() }; return; }
      if (PW.matchNodata(n.id, hit.order.id, hit.index, actor || '자동 매칭')) cnt++;
    });
    PW.save(); return cnt;
  };
  /* days 일 넘은 노데이터 지움. onlyDone 이면 끝난 것(매칭완료·폐기·최종완료)만. 돌려줌: 지운 건수 */
  PW.purgeNodata = PW.purgeNodata || function (days, onlyDone) {
    const limit = Date.now() - days * 864e5; let cnt = 0;
    PW.db.nodata = PW.db.nodata.filter(n => {
      const old = new Date(n.at.replace(' ', 'T')).getTime() < limit, done = n.state === 'MATCHED' || n.state === 'DISCARD';
      if (old && (!onlyDone || done)) { cnt++; return false; } return true;
    });
    PW.save(); return cnt;
  };
  PW.deleteChat = PW.deleteChat || function (chatId) { PW.db.chats = PW.db.chats.filter(c => c.id !== chatId); PW.save(); };
  PW.markChatsRead = PW.markChatsRead || function (orderId) { let n = 0; PW.db.chats.forEach(c => { if (c.orderId === orderId && c.from === 'member' && !c.read) { c.read = true; n++; } }); if (n) PW.save(); return n; };
  /* 회원에게 알림함 글 남기기(알림톡 대신) */
  function notice(o, tpl, text) { PW.db.notices.push({ id: PW._.uid('n'), at: PW.now(), memberId: o.memberId, orderId: o.id, tpl, text, read: false }); }

  /* ================= 공통 ================= */
  const mem = id => PW.member(id) || {};
  const mname = id => mem(id).name || '-';
  const cname = id => ((PW.center(id) || {}).name || id || '').replace(/ ?센터$/, '');
  const ccity = c => '[' + (c.country === 'CN' ? '중국' : c.country || '') + '] ' + c.name.replace(/ ?센터$/, '');
  const d10 = s => String(s || '').slice(0, 10);
  const yuan = n => '￥' + (Math.round((+n || 0) * 100) / 100).toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const usd = n => '( $ ' + ((+n || 0) / 6.85).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ')';
  const has = (hay, q) => !q || String(hay || '').toLowerCase().indexOf(String(q).trim().toLowerCase()) >= 0;
  const hasN = (hay, q) => !q || PW.norm(hay).indexOf(PW.norm(q)) >= 0;
  const inRange = (at, p) => (!p.from || p.from === '-' || d10(at) >= p.from) && (!p.to || p.to === '-' || d10(at) <= p.to);
  const memHit = (m, q) => !q || has(m.name, q) || has(m.loginId, q) || has(m.box, q);
  const link = oid => `<a href="#/order/view?id=${encodeURIComponent(oid)}" data-ordlink="${E(oid)}"><b>${E(oid)}</b></a>`;
  const memberOpts = (sel, first) => ADM.opts(PW.db.members.map(m => [m.id, m.name + ' (' + m.box + ' · ' + m.loginId + ')']), sel, first);
  const CT = { SHIP: '국제 배송비용', BUY: '구매비용', EXTRA: '추가비용', CUSTOMS: '통관비용', RETURN: '반품비용' };
  const SIZES = n => { const a = []; for (let i = 10; i <= (n || 100); i += (n === 50 ? 5 : 10)) a.push([i, String(i)]); return a; };
  /* 상품번호: 아름은 숫자. 없는 상품에 차례로 붙임 */
  function proNos() {
    let max = 1000; const miss = [];
    PW.db.orders.forEach(o => o.items.forEach(i => { if (i.proNo > max) max = i.proNo; if (!i.proNo) miss.push([o, i]); }));
    miss.sort((a, b) => a[0].created.localeCompare(b[0].created)); miss.forEach(m => (m[1].proNo = ++max));
  }
  PW.ensure(() => proNos());
  /* 주문 링크는 주문 상세 화면으로 (팝업 안에서는 팝업을 닫고 이동) */
  document.addEventListener('click', e => { const a = e.target.closest('a[data-ordlink]'); if (!a) return; e.preventDefault(); if (ADM.modalOpen()) ADM.closeModal(a); ADM.go('order/view', { id: a.dataset.ordlink }); });

  /* 검색 줄(아름 구성): fields 를 차례로 → [검색] → tail(아름에 있는 뒷 단추) → 줄바꿈 → extras(우리가 보탠 칸) + [초기화]
     field: {k,label,type:'text'|'select'|'range',opts,cls,def} · range 는 k(시작)·k2(끝) 날짜 두 칸 */
  function fieldHtml(f, p) {
    if (f.type === 'range') {
      const val = k => { const v = p[k]; return v === undefined ? (f.def ? f.def[k] || '' : '') : v === '-' ? '' : v; };
      const one = k => `<input type="date" data-q="${k}" ${f.def ? 'data-def="1"' : ''} value="${E(val(k))}"><button type="button" class="oe-x" data-clr title="지움">×</button>`;
      return `<label>${E(f.label)}<span class="oe-rng">${one(f.k)}<i>~</i>${one(f.k2)}</span></label>`;
    }
    const v = p[f.k] || f.dv || '';
    const inp = f.type === 'select' ? `<select data-q="${f.k}" class="${f.cls || ''}">${ADM.opts(f.opts, v)}</select>` : `<input data-q="${f.k}" type="text" value="${E(v)}" class="${f.cls || ''}">`;
    return `<label>${E(f.label)}${inp}</label>`;
  }
  function searchBar(fields, p, tail, extras) {
    return `<div class="search" data-search>${fields.map(f => fieldHtml(f, p)).join('')}<button class="btn fill" data-act="search">검색</button>${tail || ''}
      <span class="oe-br"></span>${(extras || []).map(f => fieldHtml(f, p)).join('')}<button class="btn gray" data-act="reset">초기화</button></div>`;
  }
  function bindSearch(root, id) {
    const bar = $('[data-search]', root); if (!bar) return;
    const go = () => { const v = {}; $$('[data-q]', bar).forEach(x => { if (x.value !== '') v[x.dataset.q] = x.value; else if (x.dataset.def) v[x.dataset.q] = '-'; }); ADM.go(id, v); };
    bar.addEventListener('click', e => {
      const c = e.target.closest('[data-clr]'); if (c) { const i = c.previousElementSibling; if (i) i.value = ''; return; }
      const b = e.target.closest('[data-act]'); if (!b) return; if (b.dataset.act === 'search') go(); if (b.dataset.act === 'reset') ADM.go(id, {});
    });
    bar.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) go(); });
  }

  /* 실사 이미지 (아름 TrkPhoto_S). ADM.pop.photo 가 따로 만들어져 있으면 그것을 먼저 씀 */
  const photoSrc = p => typeof p === 'string' ? p : (p && (p.url || p.src || p.data)) || '';
  function photoPop(trk, recs) {
    const list = (recs || []).filter(r => r.src);
    const body = ADM.modal('실사 이미지', `<table class="list"><thead><tr><th colspan="4" class="oe-trk">${E(trk)}</th></tr><tr><th>번호</th><th>이미지</th><th>작업자</th><th>실사일자<br>확정일자</th></tr></thead><tbody>
      ${list.length ? list.map((r, i) => `<tr><td>${i + 1}</td><td><img src="${E(r.src)}" alt="실사 ${i + 1}" style="max-width:100%;max-height:520px"></td><td>${E(r.worker)}</td><td>${E(r.at)}<br><b>${E(r.at)}</b></td></tr>`).join('') : '<tr><td colspan="4" class="empty">자료가 없습니다.</td></tr>'}</tbody></table>
      <div class="modal__foot"><button class="btn" data-close>닫 기</button></div>`, { width: 900 });
    return body;
  }
  function photoRecs(o, it) {
    const out = (it.photos || []).map(s => ({ src: photoSrc(s), worker: '', at: '' }));
    PW.db.packages.forEach(p => { if (p.orderId === o.id && it.tracking && PW.norm(p.tracking) === PW.norm(it.tracking)) (p.photos || []).forEach(s => out.push({ src: photoSrc(s), worker: p.worker || '', at: p.at || '' })); });
    return out;
  }
  function ndRecs(n) {
    const out = (n.photos || []).map(s => ({ src: photoSrc(s), worker: n.worker || '', at: n.at || '' }));
    PW.db.packages.forEach(p => { if (PW.norm(p.tracking) === PW.norm(n.tracking)) (p.photos || []).forEach(s => { if (!out.some(x => x.src === photoSrc(s))) out.push({ src: photoSrc(s), worker: p.worker || '', at: p.at || '' }); }); });
    return out;
  }
  const thumb = src => `<span class="oe-img">${src ? `<img src="${E(photoSrc(src))}" alt="">` : '<small>NO IMAGE</small>'}</span>`;

  /* ================= 1. 상품전체 (order/pro) ================= */
  function sixMonthsAgo() { const d = new Date(); d.setMonth(d.getMonth() - 6); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function proRows(p) {
    proNos(); p = Object.assign({}, p);
    if (p.from === undefined) p.from = sixMonthsAgo(); if (p.to === undefined) p.to = PW.today();
    const out = [];
    PW.db.orders.forEach(o => o.items.forEach((it, i) => out.push({ o, it, i })));
    return out.filter(r => {
      const { o, it } = r, m = mem(o.memberId);
      return (!p.center || o.centerId === p.center) && (!p.st || it.state === p.st) && inRange(o.created, p) && hasN(it.tracking, p.trk) && has(o.id, p.ono) && has(it.proNo, p.pno)
        && hasN(it.shopOrderNo, p.shop) && (!p.mem || memHit(m, p.mem)) && hasN(m.box, p.box) && (!p.name || has(it.name, p.name) || has(it.nameEn, p.name)) && has(it.rack || o.rack, p.rack);
    }).sort((a, b) => (b.it.proNo || 0) - (a.it.proNo || 0));
  }
  function proRow(r) {
    const { o, it, i } = r, tot = (+it.price || 0) * (+it.qty || 0), da = `data-o="${E(o.id)}" data-i="${i}"`, arrived = it.state === 'ARRIVED', ph = photoRecs(o, it).length;
    const q = it.tracking ? ` <a href="https://www.kuaidi100.com/chaxun?nu=${encodeURIComponent(it.tracking)}" target="_blank" rel="noopener"><b>[조회]</b></a>` : '';
    const trk = arrived ? `<span class="mono">${E(it.tracking)}</span>${q}` : `<span class="oe-line"><input class="oe-in" data-f="trk" ${da} value="${E(it.tracking)}"><button class="btn" data-act="trk" ${da}>저장</button></span>${q ? '<br>' + q : ''}`;
    return `<tr>
      <td><label><input type="checkbox" data-chk> ${E(it.proNo)}</label><div class="oe-stack" style="margin-top:6px"><button class="btn green" data-act="log" ${da}>상품로그</button></div></td>
      <td>${thumb(it.img)}</td>
      <td>${link(o.id)}<br>${E(PW.STATUS(o.status))}</td>
      <td class="l">[${E(it.category || '')}]<br><span class="blue">${E(it.name)}</span></td>
      <td><span class="oe-line"><input class="oe-in" data-f="shop" ${da} value="${E(it.shopOrderNo)}" placeholder="오더번호 입력"><button class="btn" data-act="shop" ${da}>저장</button></span></td>
      <td class="l">${trk}</td>
      <td class="r"><small>${yuan(it.price)} * ${ADM.num(it.qty)}</small><br><b>${yuan(tot)}</b> <small>${usd(tot)}</small></td>
      <td>[${E(it.rack || o.rack || '')}]<br>${it.prevRack ? '[' + E(it.prevRack) + ']' : ''}</td>
      <td><b>${E(d10(it.arrivedAt))}</b></td>
      <td><b class="${it.state === 'ARRIVED' ? 'blue' : it.state === 'ERR' ? 'red' : ''}">${E(PW.ITEM_STATE[it.state])}</b><br>
        <select data-f="st" ${da}>${ADM.opts(ITEM_ORDER.map(c => [c, itemLabel(c)]), it.state)}</select></td>
    </tr><tr class="sub"><td colspan="2" style="text-align:right">상품 메모</td><td colspan="8" class="oe-memo"><span class="oe-memorow">: <input data-f="memo" ${da} value="${E(it.adminMemo)}"><button class="btn" data-act="memo" ${da}>등록</button>
      <button class="btn" data-act="photo" ${da}>실사보기${ph ? ' 📷' + ph : ''}</button><button class="btn gray" data-act="edit" ${da}>수정</button></span></td></tr>`;
  }
  ADM.screen({
    id: 'order/pro', menu: MENU, sub: '상품전체', order: 2, title: '상품전체',
    render(p) {
      const rows = proRows(p), pg = ADM.paginate(rows, p.page, +p.size || 20);
      const bar = searchBar([
        { k: 'size', label: 'page', type: 'select', opts: SIZES(100), cls: 'w-s', dv: '20' },
        { k: 'from', k2: 'to', label: '일자', type: 'range', def: { from: sixMonthsAgo(), to: PW.today() } },
        { k: 'ono', label: '주문번호' }, { k: 'pno', label: '상품번호' }, { k: 'trk', label: '트래킹번호' }, { k: 'shop', label: '쇼핑몰오더번호' }, { k: 'name', label: '상품명' }, { k: 'rack', label: '랙번호' }
      ], p, '<span class="oe-note">※ 임시저장 ~ 입고완료까지의 상품</span>', [
        { k: 'center', label: '센터', type: 'select', opts: [['', '전체'], ...PW.db.settings.centers.map(c => [c.id, ccity(c)])] },
        { k: 'st', label: '입고상태', type: 'select', opts: [['', '전체'], ...ITEM_ORDER.map(c => [c, itemLabel(c)])] },
        { k: 'mem', label: '회원명·아이디' }, { k: 'box', label: '사서함번호' }]);
      return bar + `<div class="tablewrap"><table class="list"><thead><tr><th><label><input type="checkbox" data-all> 상품번호</label></th><th>이미지</th><th>주문번호</th><th>통관품목<br>상품명</th><th>쇼핑몰 오더번호</th><th>트래킹번호</th><th>단가 * 수량<br>총액</th><th>랙번호<br>이전 랙번호</th><th>입고스캔일</th><th>입고상태</th></tr></thead>
        <tbody>${pg.rows.length ? pg.rows.map(proRow).join('') : '<tr><td colspan="10" class="empty">자료가 없습니다.</td></tr>'}</tbody></table></div>${pg.html}
        <div class="btnrow right"><span class="note">상품 ${ADM.num(rows.length)}줄</span><button class="btn green" data-act="xls">엑셀다운로드</button></div>`;
    },
    after(p, root) {
      bindSearch(root, 'order/pro');
      const find = el => { const o = PW.order(el.dataset.o); return { o, i: +el.dataset.i, it: o && o.items[+el.dataset.i] }; };
      const val = (f, el) => { const x = $(`[data-f=${f}][data-o="${el.dataset.o}"][data-i="${el.dataset.i}"]`, root); return x ? x.value.trim() : ''; };
      root.onclick = e => {
        const all = e.target.closest('[data-all]'); if (all) { $$('[data-chk]', root).forEach(c => (c.checked = all.checked)); return; }
        const b = e.target.closest('[data-act]'); if (!b || b.closest('[data-search]')) return;
        const act = b.dataset.act;
        if (act === 'xls') {
          const f = proRows(ADM.params());
          ADM.download('상품전체_' + PW.today() + '.csv', [['상품번호', '주문번호', '회원명', '사서함', '센터', '통관품목', '상품명', '쇼핑몰 오더번호', '트래킹번호', '단가(￥)', '수량', '총액(￥)', '랙번호', '입고스캔일', '입고상태', '메모']]
            .concat(f.map(r => [r.it.proNo, r.o.id, mname(r.o.memberId), mem(r.o.memberId).box, cname(r.o.centerId), r.it.category, r.it.name, r.it.shopOrderNo, r.it.tracking, r.it.price, r.it.qty, (r.it.price || 0) * (r.it.qty || 0), r.it.rack || r.o.rack, d10(r.it.arrivedAt), PW.ITEM_STATE[r.it.state], r.it.adminMemo || ''])));
          return;
        }
        const { o, i, it } = find(b); if (!it) return;
        if (act === 'trk') { const r = PW.setItemTracking(o.id, i, val('trk', b), ADM.ME); if (ADM.say(r)) ADM.toast(r.linked ? '저장했습니다. 먼저 와 있던 노데이터와 연결되어 입고 처리했습니다' : '트래킹번호를 저장했습니다'); }
        else if (act === 'shop') { it.shopOrderNo = val('shop', b); PW._.log(o, ADM.ME, '쇼핑몰 오더번호 ' + it.shopOrderNo + ' (' + it.name + ')'); PW.save(); ADM.toast('오더번호를 저장했습니다'); }
        else if (act === 'memo') { it.adminMemo = val('memo', b); PW._.log(o, ADM.ME, '상품 메모 등록 (' + it.name + ')'); PW.save(); ADM.toast('상품 메모를 등록했습니다'); }
        else if (act === 'log') proLog(o, i);
        else if (act === 'photo') { photoPop(it.tracking || it.name, photoRecs(o, it)); }
        else if (act === 'edit') { if (ADM.pop.proEdit) ADM.pop.proEdit(o.id, i); else proEdit(o.id, i); }
      };
      root.onchange = e => {
        const s = e.target.closest('select[data-f=st]'); if (!s) return;
        const { o, i, it } = find(s);
        if (!confirm('선택 상품의 상태를 변경하시겠습니까?')) { ADM.refresh(); return; }
        if (ADM.say(PW.setItemState(o.id, i, s.value, ADM.ME))) ADM.toast('입고상태를 바꿨습니다'); else ADM.refresh();
      };
    }
  });
  /* 상품 로그 (아름 OrderProLog_S): No / 작업자 / 내용(굵은 제목줄 + 세부줄) / 등록일 */
  function proLog(o, i) {
    const it = o.items[i], key = [it.tracking, it.name].filter(Boolean);
    const logs = (o.log || []).filter(x => key.some(k => String(x.text).indexOf(k) >= 0)).slice().reverse();
    ADM.modal('상품 로그 - 상품번호 : ' + it.proNo, `<table class="list"><thead><tr><th>No</th><th>작업자</th><th>내용</th><th>등록일</th></tr></thead><tbody>${logs.length ? logs.map((x, n) => {
      const ln = String(x.text).split('\n'), head = ln[0], rest = ln.slice(1);
      return `<tr><td>${logs.length - n}</td><td>${E(x.actor)}</td><td class="l oe-logc"><div class="oe-logh">${E(head)}</div>${rest.length ? `<div>${rest.map(E).join('<br>')}</div>` : ''}</td><td>${E(x.at)}</td></tr>`; }).join('') : '<tr><td colspan="4" class="empty">자료가 없습니다.</td></tr>'}</tbody></table>
      <div class="modal__foot"><button class="btn" data-close>닫 기</button></div>`, { width: 1000 });
  }
  function proEdit(orderId, i) {
    const o = PW.order(orderId), it = o && o.items[i]; if (!it) return;
    const F = [['name', '상품명'], ['nameEn', '영문 상품명'], ['category', '통관품목(분류)'], ['color', '색상'], ['size', '사이즈'], ['qty', '수량', 'number'], ['price', '단가(￥)', 'number'], ['shop', '쇼핑몰'], ['url', '상품 주소']];
    const body = ADM.modal('상품수정 · ' + orderId, `<table class="form">${F.map(f => `<tr><th>${f[1]}</th><td><input type="${f[2] || 'text'}" data-e="${f[0]}" value="${E(it[f[0]])}" style="width:100%"></td></tr>`).join('')}</table>
      <div class="modal__foot"><button class="btn fill lg" data-save>저장</button><button class="btn lg" data-close>닫 기</button></div>`, { width: 560 });
    $('[data-save]', body).onclick = () => {
      const ch = [];
      $$('[data-e]', body).forEach(x => { const k = x.dataset.e, v = x.type === 'number' ? +x.value || 0 : x.value.trim(); if (String(it[k] ?? '') !== String(v)) { ch.push(k + ' ' + (it[k] ?? '') + ' → ' + v); it[k] = v; } });
      if (ch.length) PW._.log(o, ADM.ME, '상품 수정 (' + it.name + '): ' + ch.join(', '));
      PW.save(); ADM.closeModal(body); ADM.toast(ch.length ? '상품을 수정했습니다' : '바뀐 곳이 없습니다');
    };
  }

  /* ================= 2. 입금(결제)확인 (order/pay) ================= */
  const PAYST = { WAITBANK: '입금대기중', PAID: '결제완료', UNPAID: '미입금' };
  const waitReqs = () => PW.db.depositReqs.filter(r => r.state === 'WAIT').sort((a, b) => b.at.localeCompare(a.at));
  const reqOf = o => waitReqs().filter(r => (r.orderIds || []).indexOf(o.id) >= 0)[0];
  function payState(o, ch) { return ch.state === 'PAID' ? 'PAID' : reqOf(o) ? 'WAITBANK' : 'UNPAID'; }
  function doneReq(o, ch) { return PW.db.depositReqs.filter(r => r.state === 'DONE' && (r.orderIds || []).indexOf(o.id) >= 0 && ch.paidAt && ch.paidAt >= r.doneAt).sort((a, b) => b.doneAt.localeCompare(a.doneAt))[0]; }
  function payer(o, ch) { if (ch.depositor) return ch.depositor; const r = ch.state === 'PAID' ? doneReq(o, ch) : reqOf(o); return r ? r.depositor : ''; }
  function payMethod(o, ch) {
    if (ch.state !== 'PAID') return reqOf(o) ? '무통장입금' : '-';
    return ch.method === 'card' ? '신용카드' : ch.method === 'bank' || ch.depositor || doneReq(o, ch) ? '무통장입금' : '예치금 결제';
  }
  const payNo = (ch) => 'Y41-' + String(ch.created || '').replace(/\D/g, '').slice(0, 12) + String(ch.id).slice(-4).toUpperCase();
  function payRows(p) {
    const out = []; let no = 0;
    PW.db.orders.slice().sort((a, b) => a.created.localeCompare(b.created)).forEach(o => (o.charges || []).forEach(ch => out.push({ o, ch, no: ++no })));
    return out.filter(r => {
      const { o, ch } = r, m = mem(o.memberId), meth = payMethod(o, ch);
      if (p.method && meth !== ({ 1: '무통장입금', 2: '신용카드', 3: '예치금 결제' })[p.method]) return false;
      if (p.st && payState(o, ch) !== p.st) return false;
      if (p.type && ch.type !== p.type) return false;
      if (!inRange(ch.created, p) || (p.pno && !has(ch.id, p.pno) && String(r.no) !== String(p.pno).trim()) || !has(o.id, p.ono)) return false;
      if (p.sv) { const k = p.sk || 'A'; if (!(k === 'A' ? has(m.name, p.sv) : k === 'B' ? has(m.loginId, p.sv) : has(payer(o, ch), p.sv))) return false; }
      return true;
    }).sort((a, b) => b.no - a.no);
  }
  let smsOn = 'N';
  function payRow(r) {
    const { o, ch } = r, st = payState(o, ch), da = `data-o="${E(o.id)}" data-c="${E(ch.id)}"`, m = mem(o.memberId), pd = payer(o, ch), meth = payMethod(o, ch);
    const bankAmt = meth === '무통장입금' ? ch.amount : 0, depAmt = meth === '예치금 결제' ? ch.amount : 0;
    const stTxt = st === 'PAID' ? '결제완료' : st === 'WAITBANK' ? '<b class="red">입금대기중</b>' : '<b class="muted">미입금</b>';
    const btns = st === 'PAID' ? `<button class="btn red" data-act="cancelpay" ${da}>결제취소</button>`
      : st === 'WAITBANK' ? `<button class="btn" data-act="bank" ${da}>입금확인</button><button class="btn red" data-act="reqno" ${da}>무통장입금 취소</button>`
        : `<button class="btn" data-act="bank" ${da}>입금확인</button>`;
    const more = st === 'PAID' ? '' : `<button class="btn green" data-act="dep" ${da}>예치금 결제</button><button class="btn gray" data-act="cancelchg" ${da}>청구취소</button>`;
    return `<tr class="${st === 'WAITBANK' ? 'oe-wait' : ''}"><td>${r.no}</td><td><b class="blue">${E(m.name)}</b></td><td>${E(d10(ch.created))}</td><td class="r"><b>${ADM.won(ch.amount)}</b></td>
      <td class="r">예치금 : <b>${ADM.won(depAmt)}</b><br>쿠폰할인 : <b>${ADM.won(0)}</b></td>
      <td class="r"><b class="oe-or">${ADM.won(bankAmt)}</b><br>${stTxt}</td>
      <td>${meth === '무통장입금' ? '무통장입금 [' + E(pd || m.name) + ']' : E(meth)}<br><small>${meth === '-' ? '' : E(payNo(ch))}</small></td>
      <td>${E(d10(ch.paidAt))}</td>
      <td class="l">주문번호: ${link(o.id)}(${E((o.receiver || {}).nameKo || m.name)}) - ${CT[ch.type]} : ${ADM.won(ch.amount)}</td>
      <td><div class="oe-stack">${btns}${more}<a class="btn gray" href="#/order/view?id=${encodeURIComponent(o.id)}" data-ordlink="${E(o.id)}">상세</a></div></td></tr>`;
  }
  ADM.screen({
    id: 'order/pay', menu: MENU, sub: '입금(결제)확인', order: 3, title: '입금(결제)확인',
    render(p) {
      const rows = payRows(p), pg = ADM.paginate(rows, p.page, +p.size || 20), reqs = waitReqs();
      const bar = searchBar([
        { k: 'size', label: 'page', type: 'select', opts: SIZES(50), cls: 'w-s', dv: '20' },
        { k: 'method', label: '결제수단', type: 'select', opts: [['', '= 전체'], [1, '무통장입금'], [2, '신용카드'], [3, '예치금 결제']] },
        { k: 'from', k2: 'to', label: '신청일', type: 'range' },
        { k: 'st', label: '결제여부', type: 'select', opts: [['', '= 전체'], ['WAITBANK', '입금대기중'], ['PAID', '결제완료'], ['UNPAID', '미입금']] },
        { k: 'pno', label: '결제번호' }, { k: 'ono', label: '주문번호' },
        { k: 'sk', label: '검색항목', type: 'select', opts: [['A', '회원이름'], ['B', '회원아이디'], ['C', '입금자명']] }, { k: 'sv', label: ' ', cls: 'w-l' }
      ], p, '', [{ k: 'type', label: '비용 종류', type: 'select', opts: [['', '전체'], ...Object.entries(CT)] }]);
      const reqTbl = `<div class="box" style="margin-top:14px"><h2>무통장 입금 신청(예치금 충전 신청) 대기 <span class="tag ${reqs.length ? 'bad' : 'gray'}">${reqs.length}건</span></h2>
        ${reqs.length ? `<table class="list"><thead><tr><th>신청일</th><th>회원명</th><th>입금자명</th><th>입금 금액</th><th>걸린 주문</th><th>처리</th></tr></thead><tbody>${reqs.map(r => `<tr class="oe-wait"><td>${E(r.at)}</td><td><b>${E(mname(r.memberId))}</b><br><span class="muted">${E(mem(r.memberId).box)}</span></td><td>${E(r.depositor)}</td><td class="r"><b>${ADM.won(r.amount)}</b></td>
          <td class="l">${(r.orderIds || []).length ? r.orderIds.map(link).join(', ') : '<span class="muted">충전만(주문 없음)</span>'}</td>
          <td><span class="btnrow" style="justify-content:center"><button class="btn" data-act="reqok" data-r="${E(r.id)}">입금 확인</button><button class="btn red" data-act="reqno" data-r="${E(r.id)}">취소</button></span></td></tr>`).join('')}</tbody></table>`
          : '<p class="empty">대기 중인 무통장 입금 신청이 없습니다.</p>'}</div>`;
      return bar + `<div class="tablewrap"><table class="list"><thead><tr><th>No</th><th>회원명</th><th>신청일자</th><th>결제비용</th><th>사용예치금</th><th>무통장금액</th><th>결제수단<br>결제주문번호</th><th>결제일자</th><th>내역</th>
        <th><select data-sms><option value="N" ${smsOn === 'N' ? 'selected' : ''}>SMS 발송안함</option><option value="Y" ${smsOn === 'Y' ? 'selected' : ''}>SMS 회원발송</option></select></th></tr></thead>
        <tbody>${pg.rows.length ? pg.rows.map(payRow).join('') : '<tr><td colspan="10" class="empty">자료가 없습니다.</td></tr>'}</tbody></table></div>${pg.html}` + reqTbl;
    },
    after(p, root) {
      bindSearch(root, 'order/pay');
      const smsTxt = (o, t) => { if (smsOn === 'Y') notice(o, 'PAYCFM', '[포스트윙] 주문 ' + o.id + ' ' + t); };
      const stamp = (o, r) => o.charges.forEach(c => { if (c.state === 'PAID' && c.paidAt === r.doneAt && !c.depositor) { c.depositor = r.depositor; c.via = 'bank'; } });
      root.onchange = e => { if (e.target.matches('[data-sms]')) smsOn = e.target.value; };
      root.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b || b.closest('[data-search]')) return;
        let act = b.dataset.act, o = b.dataset.o && PW.order(b.dataset.o), ch = o && o.charges.filter(c => c.id === b.dataset.c)[0], rq = b.dataset.r ? PW.db.depositReqs.filter(x => x.id === b.dataset.r)[0] : (o && reqOf(o));
        if (act === 'bank' && rq) act = 'reqok';
        if (act === 'reqno' && !b.dataset.r && !rq) return;
        if (act === 'reqok' || act === 'reqno') {
          const r = rq; if (!r) return;
          if (act === 'reqno') { if (confirm('무통장 입금건을 취소하시겠습니까?') && PW.cancelDeposit(r.id)) ADM.toast('무통장 입금 신청을 취소했습니다'); return; }
          if (!confirm('선택 무통장입금 건을 입금확인하시겠습니까?')) return;
          const orders = (r.orderIds || []).map(PW.order).filter(Boolean);
          if (PW.confirmDeposit(r.id, ADM.ME)) { orders.forEach(x => { stamp(x, r); smsTxt(x, '무통장 입금을 확인했습니다.'); }); PW.save(); ADM.toast('입금 확인했습니다. 예치금 충전 후 걸린 주문을 결제했습니다'); }
          else ADM.toast('이미 처리된 신청입니다', true);
          return;
        }
        if (!ch) return;
        if (act === 'bank') {
          const body = ADM.modal('입금확인 (무통장 받음 처리)', `<table class="form"><tr><th>주문번호</th><td>${E(o.id)} · ${E(mname(o.memberId))}</td></tr><tr><th>비용</th><td>${E(CT[ch.type])} ${ADM.won(ch.amount)}</td></tr>
            <tr><th>입금자명</th><td><input type="text" data-dep value="${E(mname(o.memberId))}" style="width:240px"></td></tr></table>
            <p class="note">통장에 들어온 돈을 받은 것으로 처리합니다(예치금에 충전된 뒤 바로 이 비용에 쓰입니다).</p>
            <div class="modal__foot"><button class="btn fill lg" data-ok>입금확인</button><button class="btn lg" data-close>닫 기</button></div>`, { width: 520 });
          $('[data-ok]', body).onclick = () => {
            const dep = $('[data-dep]', body).value.trim(); if (!dep) { ADM.toast('입금자명을 적어 주십시오', true); return; }
            const r = PW.pay(o.id, { method: 'bank', actor: ADM.ME, chargeId: ch.id, depositor: dep });
            if (!ADM.say(r)) return; ch.depositor = dep; ch.via = 'bank'; smsTxt(o, '무통장 입금을 확인했습니다.'); PW.save(); ADM.closeModal(body); ADM.toast('입금확인 처리했습니다');
          };
        } else if (act === 'dep') { if (ADM.say(PW.pay(o.id, { method: 'deposit', actor: ADM.ME, chargeId: ch.id }))) ADM.toast('예치금으로 결제했습니다'); }
        else if (act === 'cancelpay') { if (confirm('결제완료 건을 취소하시겠습니까? 취소하시면 결제내역은 삭제되며, 미입금 건으로 되돌려집니다.') && ADM.say(PW.cancelPay(o.id, ch.id, ADM.ME))) ADM.toast('결제를 취소하고 예치금으로 돌려줬습니다'); }
        else if (act === 'cancelchg') { if (confirm('이 청구를 취소하시겠습니까?\n' + CT[ch.type] + ' ' + ADM.won(ch.amount)) && ADM.say(PW.cancelCharge(o.id, ch.id, ADM.ME))) ADM.toast('청구를 취소했습니다'); }
      };
    }
  });
  ADM.topCounts.push({ label: '무통장결제', count: () => waitReqs().length, href: '#/order/pay?st=WAITBANK', unit: '건' });

  /* ================= 3. 노데이터 (order/nodata) ================= */
  const NDST = { 1: '미매칭', 2: '매칭완료', 3: '폐기', 4: '최종완료' };
  const ndState = n => n.state === 'DISCARD' ? 3 : n.state === 'MATCHED' ? (n.finalAt ? 4 : 2) : 1;
  const ndNo = n => PW.db.nodata.indexOf(n) + 1;
  function ndRows(p) {
    return PW.db.nodata.filter(n => {
      const m = mem(n.memberId);
      return (!p.center || n.centerId === p.center) && (!p.ms || ndState(n) === +p.ms) && inRange(n.at, p) && hasN(n.tracking, p.trk) && hasN(n.box || m.box, p.box)
        && (!p.mem || memHit(m, p.mem)) && has(n.rack, p.rack) && (!p.no || String(ndNo(n)) === String(p.no).trim());
    }).sort((a, b) => ndNo(b) - ndNo(a));
  }
  function ndRow(n) {
    const s = ndState(n), m = mem(n.memberId), da = `data-n="${E(n.id)}"`, cl = n.claim && s === 1 ? n.claim : null, ph = ndRecs(n);
    const btn = (a, t, c) => `<button class="btn ${c || ''}" data-act="${a}" ${da}>${t}</button>`;
    const acts = s === 1 ? btn('discard', '폐기', 'red') + btn('del', '삭제', 'red') + (cl ? btn('claimok', '신청대로 매칭', 'fill') : '') + btn('match', '매칭') + btn('assign', '회원지정', 'green')
      : s === 2 ? btn('match', '재매칭') + btn('unmatch', '매칭해제', 'red') + btn('final', '최종완료', 'green') : s === 3 ? btn('del', '삭제', 'red') : '';
    return `<tr class="${cl ? 'oe-claim' : ''}"><td>${ndNo(n)}</td><td>${E(cname(n.centerId))}</td>
      <td>${ph.length ? `<a href="#" data-act="photo" ${da}>${thumb(ph[0].src)}</a>` : thumb('')}</td>
      <td>${E(n.box || m.box || '')}<br>${n.memberId ? `<b class="blue">${E(m.name)}</b>` : ''}${cl ? `<br><span class="tag warn">신청 ${E(mname(cl.memberId))}</span>` : ''}</td>
      <td class="l"><b class="blue mono">${E(n.tracking)}</b><br>랙 : ${E(n.rack)}</td>
      <td><b>${ADM.num(n.qty || 0)}</b></td><td><b>${(+n.cod || 0).toFixed(2)}</b></td><td>${E(n.worker)}</td><td>${n.orderId ? link(n.orderId) : ''}</td><td>${E(n.at)}</td>
      <td>${NDST[s]}</td><td><span class="btnrow" style="justify-content:center">${acts}</span></td>
      <td class="l"><small>${(+n.weight || 0).toFixed(2)}kg${n.carrier ? ' · ' + E(n.carrier) : ''}${n.memo ? '<br>' + E(n.memo) : ''}</small></td></tr>`;
  }
  ADM.screen({
    id: 'order/nodata', menu: MENU, sub: '노데이터', order: 4, title: '노데이터(주인찾아요)',
    render(p) {
      const rows = ndRows(p), pg = ADM.paginate(rows, p.page, +p.size || 10), claims = PW.db.nodata.filter(n => n.state === 'OPEN' && n.claim).length;
      const bar = searchBar([
        { k: 'size', label: 'page', type: 'select', opts: SIZES(100), cls: 'w-s' },
        { k: 'from', k2: 'to', label: '일자검색', type: 'range' },
        { k: 'center', label: '센터', type: 'select', opts: [['', '= 전체'], ...PW.db.settings.centers.map(c => [c.id, ccity(c)])] },
        { k: 'box', label: '사서함번호' }, { k: 'rack', label: '랙번호' }, { k: 'trk', label: '트래킹번호' }, { k: 'no', label: '노데이터번호' },
        { k: 'ms', label: '매칭여부', type: 'select', opts: [['', '= 선택'], ...Object.entries(NDST)] }
      ], p, `<select data-del-kind><option value="D1">1년 전 전체 노데이터</option><option value="D2">1년 전 완료된 노데이터</option></select><button class="btn red" data-act="purge">오래된 노데이터 삭제</button><span class="oe-sep"></span><button class="btn fill" data-act="auto">자동 매칭</button><button class="btn pink" data-act="reg">노데이터 등록</button>`,
      [{ k: 'mem', label: '회원명' }]);
      return bar + `<div class="tablewrap"><table class="list"><thead><tr><th>번호</th><th>센터</th><th>사진</th><th>사서함<br>회원명</th><th>트래킹번호<br>랙번호</th><th>수량</th><th>착불비</th><th>입고자</th><th>주문번호</th><th>등록일</th><th>결과</th><th>-</th><th>무게 · 메모</th></tr></thead>
        <tbody>${pg.rows.length ? pg.rows.map(ndRow).join('') : '<tr><td colspan="13" class="empty">자료가 없습니다.</td></tr>'}</tbody></table></div>${pg.html}
        ${claims ? `<p class="note"><b class="red">고객이 자기 화물이라고 신청한 건 ${claims}건</b> (노란 줄) · [신청대로 매칭] 으로 그 신청대로 주문에 붙입니다.</p>` : ''}`;
    },
    after(p, root) {
      bindSearch(root, 'order/nodata');
      root.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b || (b.closest('[data-search]') && ['purge', 'auto', 'reg'].indexOf(b.dataset.act) < 0)) return; e.preventDefault();
        const act = b.dataset.act, n = b.dataset.n && ndGet(b.dataset.n);
        if (act === 'auto') { const c = PW.autoMatchNodata(ADM.ME); ADM.toast(c ? `총 ${c}건의 상품을 찾아 매칭하였습니다` : '자동으로 붙일 노데이터가 없습니다(송장이 같은 주문 상품을 찾지 못했습니다)'); }
        else if (act === 'reg') ndRegister();
        else if (act === 'purge') {
          const kind = $('[data-del-kind]', root).value, only = kind === 'D2', list = PW.db.nodata.filter(x => new Date(x.at.replace(' ', 'T')).getTime() < Date.now() - 365 * 864e5 && (!only || x.state === 'MATCHED' || x.state === 'DISCARD'));
          if (!list.length) { ADM.toast('1년 넘은 ' + (only ? '완료된 ' : '') + '노데이터가 없습니다'); return; }
          if (confirm(`1년 넘은 ${only ? '완료된 ' : ''}노데이터 ${list.length}건을 삭제하시겠습니까? 되돌릴 수 없습니다.`)) ADM.toast(PW.purgeNodata(365, only) + '건을 삭제했습니다');
        } else if (n) {
          if (act === 'match') ndMatch(n.id);
          else if (act === 'claimok') ndClaimOk(n);
          else if (act === 'assign') ndAssign(n);
          else if (act === 'discard') { if (confirm('선택 노데이터 건을 폐기시키시겠습니까?')) { PW.discardNodata(n.id); ADM.toast('폐기했습니다'); } }
          else if (act === 'del') { if (confirm('삭제하시겠습니까? 되돌릴 수 없습니다.') && ADM.say(PW.deleteNodata(n.id))) ADM.toast('삭제했습니다'); }
          else if (act === 'unmatch') { if (confirm('매칭 해제를 하면 매칭된 상품은 모두 입고대기로 변경됩니다.\n해제하시겠습니까?') && ADM.say(PW.unmatchNodata(n.id, ADM.ME))) ADM.toast('매칭을 풀었습니다'); }
          else if (act === 'final') { if (confirm('최종완료로 넘기시겠습니까?') && ADM.say(PW.finishNodata(n.id, ADM.ME))) ADM.toast('최종완료 처리했습니다'); }
          else if (act === 'photo') { photoPop(n.tracking, ndRecs(n)); }
        }
      };
    }
  });
  /* 신청대로 매칭: 고객이 건 신청(claim)의 회원·주문으로 붙임. 주문이 정해져 있지 않으면 매칭 팝업을 그 회원으로 열음 */
  function ndClaimOk(n) {
    const c = n.claim, o = c && c.orderId && PW.order(c.orderId);
    if (!o) { ndMatch(n.id); return; }
    let idx = o.items.findIndex(x => PW.norm(x.tracking) === PW.norm(n.tracking));
    if (idx < 0) idx = o.items.findIndex(x => !x.tracking && x.state === 'WAIT');
    if (idx < 0) idx = o.items.length;
    if (!confirm(`${mname(c.memberId)} 님의 신청대로 주문 ${o.id} 에 매칭하고 입고처리하시겠습니까?`)) return;
    if (PW.matchNodata(n.id, o.id, idx, ADM.ME)) { n.claim = null; PW.save(); ADM.toast('신청대로 매칭하고 입고처리했습니다'); } else ADM.toast('매칭하지 못했습니다', true);
  }
  function ndAssign(n) {
    const body = ADM.modal('회원지정 · ' + n.tracking, `<table class="form"><tr><th>트래킹번호</th><td class="mono">${E(n.tracking)} (사서함 ${E(n.box || '-')})</td></tr>
      <tr><th>회원</th><td><select data-m style="width:100%">${memberOpts(n.memberId || (n.claim && n.claim.memberId) || (PW.memberByBox(n.box) || {}).id || '', '회원 고르기')}</select></td></tr></table>
      <p class="note">주인 회원만 정해 둡니다. 주문에 붙이려면 [매칭]을 이어서 누르십시오.</p>
      <div class="modal__foot"><button class="btn fill lg" data-ok>지정</button><button class="btn lg" data-close>닫 기</button></div>`, { width: 520 });
    $('[data-ok]', body).onclick = () => { const v = $('[data-m]', body).value; if (!v) { ADM.toast('회원을 골라 주십시오', true); return; } PW.assignNodata(n.id, v); ADM.closeModal(body); ADM.toast(mname(v) + ' 님으로 지정했습니다'); };
  }
  /* 노데이터 상품매칭 팝업 (아름 NoData_S): 위 요약 → 후보 상품 표 → [입고처리][닫 기]. 아래에 회원을 바꿔 찾는 칸(우리가 보탬) */
  function ndMatch(id) {
    const n = ndGet(id); if (!n) return;
    const body = ADM.modal('노데이터 상품매칭', '', { width: 1000 });
    let mid = (n.claim && n.claim.memberId) || n.memberId || (PW.memberByBox(n.box) || {}).id || '';
    const draw = () => {
      const same = PW.findByTracking(n.tracking), cands = [];
      if (same && same.item.state !== 'ARRIVED' && same.order.status !== 'CANCEL') cands.push({ o: same.order, it: same.item, i: same.index, tag: '매칭' });
      if (mid) PW.db.orders.filter(o => o.memberId === mid && o.status !== 'CANCEL' && !PW.isOld(o)).forEach(o => o.items.forEach((it, i) => { if (it.state !== 'ARRIVED' && !(same && same.item === it)) cands.push({ o, it, i, tag: PW.norm(it.tracking) === PW.norm(n.tracking) ? '매칭' : '미매칭' }); }));
      const newRows = []; if (mid) PW.db.orders.filter(o => o.memberId === mid && REOPEN.indexOf(o.status) >= 0 && !PW.isOld(o)).forEach(o => newRows.push(o));
      body.innerHTML = `<table class="list oe-sumtbl"><thead><tr><th colspan="6" class="oe-sumh">노데이터번호 : ${ndNo(n)}</th></tr><tr><th>이름(사서함)</th><th>트래킹번호</th><th>랙번호</th><th>주문번호</th><th>입고자</th><th>결과</th></tr></thead>
        <tbody><tr><td>${n.memberId || n.box ? E(n.memberId ? mname(n.memberId) : '') + '(' + E(n.box || '') + ')' : ''}</td><td>${E(n.tracking)}</td><td>${E(n.rack)}</td><td>${E(n.orderId || '')}</td><td>${E(n.worker)}</td><td>${NDST[ndState(n)]}</td></tr></tbody></table>
        <table class="list"><thead><tr><th><input type="checkbox" data-allp> 상품번호</th><th>매칭정보</th><th>주문번호</th><th>상품이미지</th><th>입고상태<br>진행상태</th><th>트래킹번호<br>랙번호</th><th>상품정보</th></tr></thead><tbody>
        ${cands.length ? cands.map(c => `<tr class="${c.tag === '매칭' ? 'oe-claim' : ''}"><td><label><input type="checkbox" name="pick" value="${E(c.o.id)}|${c.i}" ${cands[0] === c ? 'checked' : ''}> ${E(c.it.proNo)}</label></td><td>${c.tag}</td><td>${link(c.o.id)}</td><td>${thumb(c.it.img)}</td>
          <td>${E(PW.ITEM_STATE[c.it.state])}<br><b>${E(PW.STATUS(c.o.status))}</b></td><td>${E(c.it.tracking || '')}<br>${E(c.it.rack || c.o.rack || '')}</td><td class="l">${E(c.it.name)}<br>${ADM.num(c.it.qty)}개 · ${yuan(c.it.price)}</td></tr>`).join('')
          : '<tr><td colspan="7" class="empty">자료가 없습니다.</td></tr>'}</tbody></table>
        <div class="modal__foot"><button class="btn fill" data-ok>입고처리</button><button class="btn" data-close>닫 기</button></div>
        <div class="oe-two" style="margin-top:14px"><b>다른 회원 주문에서 찾기</b><select data-mem style="min-width:300px">${memberOpts(mid, '회원 고르기')}</select>
        ${mid && newRows.length ? `<select data-newrow>${ADM.opts(newRows.map(o => [o.id + '|' + o.items.length, '주문 ' + o.id + ' 에 새 상품 줄로 추가']), '', '(새 상품 줄로 추가할 주문)')}</select>` : ''}</div>`;
      $('[data-mem]', body).onchange = e => { mid = e.target.value; draw(); };
      const nr = $('[data-newrow]', body); if (nr) nr.onchange = () => { if (nr.value) { $$('input[name=pick]', body).forEach(x => (x.checked = false)); } };
      $$('input[name=pick]', body).forEach(x => x.addEventListener('change', () => { if (x.checked) { $$('input[name=pick]', body).forEach(y => { if (y !== x) y.checked = false; }); if (nr) nr.value = ''; } }));
      $$('[data-close]', body).forEach(x => (x.onclick = () => ADM.closeModal(body)));
      $('[data-ok]', body).onclick = () => {
        const pk = $$('input[name=pick]:checked', body)[0], pv = pk ? pk.value : nr && nr.value; if (!pv) { ADM.toast('입고처리할 상품을 골라 주십시오', true); return; }
        const [oid, ix] = pv.split('|'), o = PW.order(oid), it = o.items[+ix];
        if (it && it.tracking && PW.norm(it.tracking) !== PW.norm(n.tracking) && !confirm('상품의 송장번호(' + it.tracking + ')가 이 화물(' + n.tracking + ')과 다릅니다. 그래도 입고처리하시겠습니까?')) return;
        if (!confirm('선택 주문 건을 입고처리 하시겠습니까?')) return;
        if (n.state === 'MATCHED' && !ADM.say(PW.unmatchNodata(n.id, ADM.ME))) return;
        if (PW.matchNodata(n.id, oid, +ix, ADM.ME)) { n.claim = null; PW.save(); ADM.closeModal(body); ADM.toast(`${oid} 에 매칭하고 입고처리했습니다`); } else ADM.toast('매칭하지 못했습니다', true);
      };
    };
    draw();
  }
  /* 노데이터 등록(관리자 손 등록): PW.scanInbound 로 넣음 — 주문에 없는 송장이면 노데이터가 됨 */
  function ndRegister() {
    const body = ADM.modal('노데이터 등록', `<table class="form">
      <tr><th>트래킹번호</th><td><input type="text" data-r="tracking" style="width:100%"></td></tr>
      <tr><th>센터</th><td><select data-r="centerId">${ADM.opts(PW.db.settings.centers.map(c => [c.id, ccity(c)]))}</select></td></tr>
      <tr><th>택배사</th><td><select data-r="carrier">${ADM.opts(PW.CN_CARRIERS, '', '(모름)')}</select></td></tr>
      <tr><th>무게(kg)</th><td><input type="number" step="0.01" data-r="weight" value="0"></td></tr>
      <tr><th>착불비(위안)</th><td><input type="number" step="0.01" data-r="cod" value="0"></td></tr>
      <tr><th>랙번호</th><td><select data-r="rack">${ADM.opts(PW.db.racks.map(r => r.code), '', '(없음)')}</select></td></tr>
      <tr><th>사서함번호</th><td><input type="text" data-r="box" placeholder="운송장에 적힌 번호"></td></tr>
      <tr><th>메모</th><td><input type="text" data-r="memo" style="width:100%"></td></tr></table>
      <p class="note">주문에 있는 송장이면 그 주문에 입고처리되고, 없으면 노데이터(미매칭)로 들어갑니다.</p>
      <div class="modal__foot"><button class="btn fill lg" data-ok>등록</button><button class="btn lg" data-close>닫 기</button></div>`, { width: 560 });
    $('[data-ok]', body).onclick = () => {
      const q = {}; $$('[data-r]', body).forEach(x => (q[x.dataset.r] = x.value.trim()));
      if (!q.tracking) { ADM.toast('트래킹번호를 적어 주십시오', true); return; }
      q.worker = ADM.ME; const r = PW.scanInbound(q);
      if (r.kind === 'dup') { ADM.toast('이미 입고된 트래킹번호입니다', true); return; }
      ADM.closeModal(body);
      ADM.toast(r.kind === 'order' ? `주문 ${r.order.id} 에 연결되어 입고처리했습니다` : r.member ? `노데이터로 등록했습니다 (사서함 회원 ${r.member.name})` : '노데이터로 등록했습니다');
    };
  }

  /* ================= 4. 주문문의 (order/chat) — 아름은 글 한 건이 한 줄 ================= */
  const unreadCount = () => PW.db.chats.filter(c => c.from === 'member' && !c.read).length;
  const askOrders = () => { const last = {}; PW.db.chats.slice().sort((a, b) => a.at.localeCompare(b.at)).forEach(c => (last[c.orderId] = c)); return last; };
  function chatRows(p) {
    const last = askOrders();
    return PW.db.chats.map((c, i) => ({ c, no: i + 1 })).filter(r => {
      const c = r.c, m = mem((PW.order(c.orderId) || {}).memberId || c.memberId), conf = c.from !== 'member' || c.read;
      return inRange(c.at, p) && has(c.orderId, p.ono) && (!p.mem || memHit(m, p.mem)) && has(c.text, p.txt) && (!p.conf || (p.conf === 'Y') === conf)
        && (!p.st || (p.st === 'ASK') === (last[c.orderId] && last[c.orderId].from === 'member'));
    }).sort((a, b) => b.no - a.no);
  }
  ADM.screen({
    id: 'order/chat', menu: MENU, sub: '주문문의', order: 5, title: '주문문의',
    render(p) {
      const rows = chatRows(p), pg = ADM.paginate(rows, p.page, +p.size || 10);
      const bar = searchBar([
        { k: 'size', label: 'page', type: 'select', opts: SIZES(100), cls: 'w-s' },
        { k: 'from', k2: 'to', label: '일자검색', type: 'range' },
        { k: 'ono', label: '주문번호' }, { k: 'mem', label: '회원명' }, { k: 'txt', label: '내용' },
        { k: 'conf', label: '확인여부', type: 'select', opts: [['', '= 선택'], ['Y', '확인'], ['N', '미확인']] }
      ], p, '', [{ k: 'st', label: '문의 상태(주문 기준)', type: 'select', opts: [['', '= 선택'], ['ASK', '문의중'], ['DONE', '답변완료']] }]);
      return bar + `<div class="tablewrap"><table class="list"><thead><tr><th>번호</th><th>주문번호</th><th>회원명</th><th>내용</th><th>작성자</th><th>확인여부</th><th>등록일</th><th>-</th></tr></thead><tbody>
        ${pg.rows.length ? pg.rows.map(r => {
          const c = r.c, o = PW.order(c.orderId), m = mem((o || {}).memberId || c.memberId), conf = c.from !== 'member' || c.read, da = `data-o="${E(c.orderId)}" data-c="${E(c.id)}"`, tx = c.text.replace(/\s+/g, ' ');
          return `<tr><td>${r.no}</td><td>${o ? link(c.orderId) : E(c.orderId)}</td><td><b class="blue">${E(m.name)}</b><br>(${E(m.loginId)})</td>
            <td class="l"><a href="#" data-act="open" ${da}>${E(tx.slice(0, 30))}${tx.length > 30 ? ' ....' : ''}</a></td><td>${c.from === 'member' ? E(m.name) : '관리자'}</td>
            <td>${conf ? '<b>확인</b>' : '<b class="red">미확인</b>'}</td><td>${E(c.at)}</td>
            <td><span class="btnrow" style="justify-content:center">${conf ? '' : `<button class="btn" data-act="read" ${da}>확인</button>`}<button class="btn red" data-act="del" ${da}>삭제</button><button class="btn green" data-act="open" ${da}>답변</button></span></td></tr>`;
        }).join('') : '<tr><td colspan="8" class="empty">자료가 없습니다.</td></tr>'}</tbody></table></div>${pg.html}`;
    },
    after(p, root) {
      bindSearch(root, 'order/chat');
      root.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b || b.closest('[data-search]')) return; e.preventDefault();
        const oid = b.dataset.o;
        if (b.dataset.act === 'open') chatPop(oid);
        else if (b.dataset.act === 'read') { if (confirm('해당 문의내역을 확인처리 하시겠습니까?')) { const c = PW.db.chats.filter(x => x.id === b.dataset.c)[0]; if (c) { c.read = true; PW.save(); } ADM.toast('확인 처리했습니다'); } }
        else if (b.dataset.act === 'del') { if (confirm('삭제하시겠습니까?')) { PW.deleteChat(b.dataset.c); ADM.toast('삭제했습니다'); } }
      };
    }
  });
  ADM.topCounts.push({ label: '주문문의 문의중', count: unreadCount, href: '#/order/chat?conf=N', unit: '개' });

  /* 대화 팝업 (아름 OrderChatPop_S). 다른 파일이 ADM.pop.chat 을 먼저 만들었으면 그것을 씀 */
  function chatPop(orderId) {
    const o = PW.order(orderId); if (!o) { ADM.toast('주문을 찾을 수 없습니다', true); return; }
    const body = ADM.modal('주문문의', '', { width: 1000 });
    let draft = '', notify = 'N';
    const draw = () => {
      const m = mem(o.memberId), chats = PW.chats(orderId).slice().sort((a, b) => a.at.localeCompare(b.at)); let day = '';
      const tot = o.items.reduce((s, i) => s + (+i.price || 0) * (+i.qty || 0), 0), qty = o.items.reduce((s, i) => s + (+i.qty || 0), 0), allIn = o.items.length && PW.arrived(o) === o.items.length;
      body.innerHTML = `<table class="list oe-sumtbl"><thead><tr><th colspan="8" class="oe-sumh">주문번호 : ${E(o.id)}</th></tr>
        <tr><th>신청구분<br>출고여부</th><th>배송센터<br>운송방식</th><th>수취인</th><th>트래킹수<br>입고수</th><th>수량<br>총액</th><th>랙번호</th><th>입고상태<br>진행상태</th><th>일자</th></tr></thead>
        <tbody><tr><td><b class="muted">${o.type === 'buy' ? '구매대행' : o.type === 'return' ? '반품' : '배송대행'}</b><br><b class="red">${o.autoPay ? '자동결제' : '수동결제'}</b></td><td><b>${E(cname(o.centerId))}</b><br><b>${E((PW.METHODS[o.methodId] || {}).name || '')}</b></td><td>${E((o.receiver || {}).nameKo || m.name)}</td>
        <td><b>${o.items.length}</b><br><b>${PW.arrived(o)}</b></td><td><b class="red">${ADM.num(qty)} / ${yuan(tot)}</b><br>${usd(tot)}</td><td>${E(o.rack)}</td><td>${allIn ? '입고완료' : '입고처리중'}<br><b>${E(PW.STATUS(o.status))}</b></td><td>${E(o.created)}<br>${E(o.updated)}</td></tr></tbody></table>
        <table class="list"><thead><tr><th>번호</th><th>이미지</th><th>[통관품목]<br>상품명</th><th>[브랜드/셀러]<br>상품코드</th><th>[Tracking No]<br>Order No</th><th>[색상]<br>사이즈</th><th>단가 * 수량<br>합계</th><th>[랙번호]<br>이전 랙번호</th><th>입고상태</th></tr></thead><tbody>
        ${o.items.map(it => `<tr><td>${E(it.proNo)}</td><td>${thumb(photoRecs(o, it)[0] ? photoRecs(o, it)[0].src : it.img)}</td><td class="l">[${E(it.category || '')}]<br><span class="blue">${E(it.name)}</span></td><td>[${E(it.brand || '')}]<br>${E(it.code || '')}</td><td><b>[${E(it.tracking)}]</b><br>${E(it.shopOrderNo)}</td><td><b>[${E(it.color || '')}]</b><br><b>${E(it.size || '')}</b></td><td class="r"><small>${yuan(it.price)} * ${ADM.num(it.qty)}</small><br><b>${yuan((it.price || 0) * (it.qty || 0))}</b> <small>${usd((it.price || 0) * (it.qty || 0))}</small></td><td>[${E(it.rack || o.rack || '')}]<br>${it.prevRack ? '[' + E(it.prevRack) + ']' : ''}</td><td><b>${E(PW.ITEM_STATE[it.state])}</b></td></tr>`).join('')}</tbody></table>
        <div class="oe-chatlog">${chats.length ? chats.map(c => { let h = ''; if (d10(c.at) !== day) { day = d10(c.at); h = `<div class="oe-day">${E(day)}</div>`; }
          const adm = c.from !== 'member';
          return h + `<div class="oe-msg ${adm ? 'adm' : ''}"><b>${adm ? E(ADM.ME) : E(m.name)}</b><p>${E(c.text)}</p><button class="btn red" data-del="${E(c.id)}">삭제</button></div>`; }).join('') : ''}</div>
        <textarea class="oe-chatin" data-in>${E(draft)}</textarea>
        <div class="modal__foot"><select data-notify><option value="N" ${notify === 'N' ? 'selected' : ''}>SMS 발송안함</option><option value="Y" ${notify === 'Y' ? 'selected' : ''}>SMS 발송</option></select><button class="btn fill" data-send>전송</button><button class="btn" data-x>닫 기</button></div>`;
      $$('a[href^="#/order/view"]', body).forEach(a => a.addEventListener('click', () => ADM.closeModal(body)));
      const log = $('.oe-chatlog', body); log.scrollTop = log.scrollHeight;
      $('[data-in]', body).oninput = e => (draft = e.target.value);
      $('[data-notify]', body).onchange = e => (notify = e.target.value);
      $('[data-x]', body).onclick = () => ADM.closeModal(body);
      $$('[data-del]', body).forEach(x => (x.onclick = () => { if (confirm('삭제하시겠습니까?')) PW.deleteChat(x.dataset.del); }));
      $('[data-send]', body).onclick = () => {
        const t = $('[data-in]', body).value.trim(); if (!t) { ADM.toast('내용을 적어 주십시오', true); return; }
        if (!confirm('해당 내용을 등록 하시겠습니까?')) return;
        draft = ''; PW.markChatsRead(orderId); PW.addChat(orderId, 'admin', t);
        if (notify === 'Y') { notice(o, 'CHAT', '[포스트윙] 주문 ' + o.id + ' 문의에 답변이 등록되었습니다. 주문 상세의 주문 문의에서 확인해 주십시오.'); PW.save(); }
        ADM.toast(notify === 'Y' ? '답변을 등록하고 회원 알림함에 알렸습니다' : '답변을 등록했습니다');
      };
    };
    draw();
    PW.on(() => { if (body.isConnected) { const k = $('[data-in]', body); if (k) draft = k.value; draw(); } });   // 고객이 새 글을 남기거나 저장이 되면 대화만 다시 그림
  }
  ADM.pop.chat = ADM.pop.chat || chatPop;
  ADM.pop.photo = ADM.pop.photo || Object.assign(function (orderId, idx, ndId) {
    const n = ndId && ndGet(ndId), o = PW.order(orderId), it = o && o.items[idx];
    photoPop(n ? n.tracking : it ? it.tracking : orderId, n ? ndRecs(n) : it ? photoRecs(o, it) : []);
  }, { _own: true });
})();
