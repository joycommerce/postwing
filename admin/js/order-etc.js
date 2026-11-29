/* 포스트윙 관리자 화면 — 대행종합관리 작은 메뉴 4개: 상품전체(order/pro) · 입금(결제)확인(order/pay) · 노데이터(order/nodata) · 주문문의(order/chat)
   아름솔루션 OrderPro_L · Payment_L · NoData_L(+NoData_S·TrkPhoto_S) · OrderChat_L(+OrderChatPop_S) 구성. 자료는 PW(shared/store.js) 한 곳. */
(function () {
  'use strict';
  ADM.css('order-etc');
  const E = ADM.esc, $ = ADM.$, $$ = ADM.$$, MENU = '대행종합관리';

  /* ================= 모자란 자료·함수 (없을 때만 보탬) ================= */
  const REOPEN = ['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'NOT_ARRIVED', 'ERR_IN'];   // 입고 단계 주문(포장·결제 전)
  /* 입고 단계 주문의 상태를 상품 입고상태에 맞게 다시 맞춤 */
  function recalcOrder(o, actor) {
    if (REOPEN.indexOf(o.status) < 0) return;
    const it = o.items; let to;
    if (it.some(x => x.state === 'ERR')) to = 'ERR_IN';
    else if (it.length && it.every(x => x.state === 'ARRIVED' || x.state === 'DISCARD') && it.some(x => x.state === 'ARRIVED')) to = 'IN_DONE';
    else if (it.some(x => x.state === 'ARRIVED')) to = 'IN_PROG';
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
    if (state === 'ARRIVED') { it.arrivedAt = it.arrivedAt || PW.now(); delete it.errResolved; }
    if (state === 'WAIT') it.arrivedAt = '';
    if (state === 'ERR') it.errReason = it.errReason || '관리자 지정';
    PW._.log(o, actor || ADM.ME, '상품 상태변경 - ' + (it.tracking || '송장 없음') + ' · ' + it.name + ' · 상품상태 : ' + PW.ITEM_STATE[before] + ' → ' + PW.ITEM_STATE[state]);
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
  const cname = id => (PW.center(id) || {}).name || id || '';
  const d10 = s => String(s || '').slice(0, 10);
  const yuan = n => '¥' + (Math.round((+n || 0) * 100) / 100).toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const has = (hay, q) => !q || String(hay || '').toLowerCase().indexOf(String(q).trim().toLowerCase()) >= 0;
  const hasN = (hay, q) => !q || PW.norm(hay).indexOf(PW.norm(q)) >= 0;
  const inRange = (at, p) => (!p.from || d10(at) >= p.from) && (!p.to || d10(at) <= p.to);
  const memHit = (m, q) => !q || has(m.name, q) || has(m.loginId, q) || has(m.box, q);
  function link(oid) { return `<a href="#/order/view?id=${encodeURIComponent(oid)}" class="bold"><b>${E(oid)}</b></a>`; }
  const memberOpts = (sel, first) => ADM.opts(PW.db.members.map(m => [m.id, m.name + ' (' + m.box + ' · ' + m.loginId + ')']), sel, first);

  /* 검색 줄: fields [{k,label,type,opts,cls}] · p = 주소 조건 */
  function searchBar(fields, p, tail) {
    return `<div class="search" data-search>${fields.map(f => {
      const v = p[f.k] || '';
      const inp = f.type === 'select' ? `<select data-q="${f.k}" class="${f.cls || ''}">${ADM.opts(f.opts, v)}</select>`
        : `<input data-q="${f.k}" type="${f.type || 'text'}" value="${E(v)}" class="${f.cls || ''}" placeholder="${E(f.ph || '')}">`;
      return `<label>${E(f.label)}${inp}</label>`;
    }).join('')}<button class="btn fill" data-act="search">검색</button><button class="btn gray" data-act="reset">초기화</button>${tail || ''}</div>`;
  }
  const SIZES = [10, 15, 20, 30, 50, 100].map(n => [n, String(n)]);
  function bindSearch(root, id) {
    const bar = $('[data-search]', root); if (!bar) return;
    const go = () => { const v = {}; $$('[data-q]', bar).forEach(x => { if (x.value !== '') v[x.dataset.q] = x.value; }); ADM.go(id, v); };
    bar.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b) return; if (b.dataset.act === 'search') go(); if (b.dataset.act === 'reset') ADM.go(id, {}); });
    bar.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) go(); });
  }

  /* 사진 보기 (ADM.pop.photo 가 따로 만들어져 있으면 그것을 먼저 씀) */
  const photoSrc = p => typeof p === 'string' ? p : (p && (p.url || p.src || p.data)) || '';
  function photoPop(title, photos, who) {
    const list = (photos || []).map(photoSrc).filter(Boolean);
    const body = ADM.modal(title, list.length ? `<div class="oe-photos">${list.map((s, i) => `<figure><img src="${E(s)}" alt="실사 ${i + 1}" data-big><figcaption>${i + 1}${who ? ' · ' + E(who) : ''}</figcaption></figure>`).join('')}</div>`
      : '<p class="empty">등록된 실사 사진이 없습니다.</p>', { width: 720 });
    body.addEventListener('click', e => { const im = e.target.closest('[data-big]'); if (im) ADM.modal('사진 크게 보기', `<img src="${E(im.src)}" alt="" style="max-width:100%;display:block;margin:auto">`, { width: 900 }); });
  }
  function itemPhotos(o, it) {
    let list = (it.photos || []).slice();
    PW.db.packages.forEach(p => { if (p.orderId === o.id && it.tracking && PW.norm(p.tracking) === PW.norm(it.tracking)) list = list.concat(p.photos || []); });
    return list;
  }
  function ndPhotos(n) {
    let list = (n.photos || []).slice();
    PW.db.packages.forEach(p => { if (PW.norm(p.tracking) === PW.norm(n.tracking)) (p.photos || []).forEach(x => { if (list.indexOf(x) < 0) list.push(x); }); });
    return list;
  }
  const thumb = src => `<span class="oe-img">${src ? `<img src="${E(photoSrc(src))}" alt="">` : '▣'}</span>`;

  /* ================= 1. 상품전체 (order/pro) ================= */
  const IST = [['', '전체'], ...Object.entries(PW.ITEM_STATE)];
  function proRows(p) {
    const out = [];
    PW.db.orders.forEach(o => o.items.forEach((it, i) => out.push({ o, it, i, no: o.id + '-' + (i + 1) })));
    return out.filter(r => {
      const { o, it } = r, m = mem(o.memberId);
      return (!p.center || o.centerId === p.center) && (!p.st || it.state === p.st) && inRange(o.created, p) && hasN(it.tracking, p.trk) && has(o.id, p.ono) && has(r.no, p.pno)
        && hasN(it.shopOrderNo, p.shop) && (!p.mem || memHit(m, p.mem)) && hasN(m.box, p.box) && (!p.name || has(it.name, p.name) || has(it.nameEn, p.name)) && has(it.rack || o.rack, p.rack);
    }).sort((a, b) => b.o.created.localeCompare(a.o.created) || a.i - b.i);
  }
  function proRow(r) {
    const { o, it, i } = r, fx = PW.db.settings.fx.CNY, tot = (+it.price || 0) * (+it.qty || 0), photos = itemPhotos(o, it).length;
    const da = `data-o="${E(o.id)}" data-i="${i}"`, arrived = it.state === 'ARRIVED';
    const trk = arrived ? `<span class="mono">${E(it.tracking)}</span>` : `<span class="oe-line"><input class="oe-in" data-f="trk" ${da} value="${E(it.tracking)}" placeholder="트래킹번호"><button class="btn" data-act="trk" ${da}>저장</button></span>`;
    return `<tr>
      <td><label><input type="checkbox" data-chk="${E(r.no)}"> <span class="mono">${E(r.no)}</span></label><div class="oe-stack" style="margin-top:4px"><button class="btn green" data-act="log" ${da}>상품로그</button></div></td>
      <td>${thumb(it.img)}</td>
      <td>${link(o.id)}<br><span class="muted">${E(PW.STATUS(o.status))}</span><br><span class="muted">${E(mname(o.memberId))} (${E(mem(o.memberId).box)})</span></td>
      <td class="l">${it.category ? `[${E(it.category)}] ` : ''}${E(it.nameEn || '')}<br><b>${E(it.name)}</b>${it.color || it.size ? `<br><span class="muted">${E([it.color, it.size].filter(Boolean).join(' / '))}</span>` : ''}</td>
      <td><span class="oe-line"><input class="oe-in" data-f="shop" ${da} value="${E(it.shopOrderNo)}" placeholder="오더번호 입력"><button class="btn" data-act="shop" ${da}>저장</button></span></td>
      <td>${trk}${it.tracking ? `<br><a href="https://www.kuaidi100.com/chaxun?nu=${encodeURIComponent(it.tracking)}" target="_blank" rel="noopener">[조회]</a>` : ''}</td>
      <td class="r">${yuan(it.price)} * ${ADM.num(it.qty)}<br><b>${yuan(tot)}</b><br><span class="muted">(${ADM.won(tot * fx)})</span></td>
      <td>${E(it.rack || o.rack || '')}</td>
      <td>${E(d10(it.arrivedAt))}</td>
      <td><b class="${it.state === 'ARRIVED' ? 'blue' : it.state === 'ERR' ? 'red' : ''}">${E(PW.ITEM_STATE[it.state])}</b><br>
        <select data-f="st" ${da}>${ADM.opts(Object.entries(PW.ITEM_STATE), it.state)}</select>
        <div class="oe-stack" style="margin-top:4px"><button class="btn" data-act="photo" ${da}>실사보기${photos ? ' 📷' + photos : ''}</button><button class="btn gray" data-act="edit" ${da}>수정</button></div></td>
    </tr><tr class="sub"><td></td><td colspan="9" class="oe-memo">상품 메모 : <input data-f="memo" ${da} value="${E(it.adminMemo)}"> <button class="btn" data-act="memo" ${da}>등록</button></td></tr>`;
  }
  ADM.screen({
    id: 'order/pro', menu: MENU, sub: '상품전체', order: 2, title: '상품전체',
    render(p) {
      const rows = proRows(p), pg = ADM.paginate(rows, p.page, +p.size || 20);
      const bar = searchBar([
        { k: 'size', label: 'page', type: 'select', opts: SIZES, cls: 'w-s' },
        { k: 'center', label: '센터', type: 'select', opts: [['', '전체'], ...PW.db.settings.centers.map(c => [c.id, c.name])] },
        { k: 'st', label: '상품 입고상태', type: 'select', opts: IST },
        { k: 'from', label: '일자', type: 'date' }, { k: 'to', label: '~', type: 'date' },
        { k: 'ono', label: '주문번호' }, { k: 'pno', label: '상품번호' }, { k: 'trk', label: '트래킹번호' }, { k: 'shop', label: '쇼핑몰오더번호' },
        { k: 'mem', label: '회원명·아이디' }, { k: 'box', label: '사서함번호' }, { k: 'name', label: '상품명' }, { k: 'rack', label: '랙번호' }
      ], p, '<span class="oe-note">※ 임시저장 ~ 입고완료까지의 상품 (상품 전체)</span>');
      return bar + `<div class="btnrow between"><span class="note">상품 ${ADM.num(rows.length)}줄</span><span class="btnrow"><button class="btn green" data-act="xls">엑셀다운로드</button></span></div>
        <div class="tablewrap"><table class="list"><thead><tr><th>상품번호</th><th>이미지</th><th>주문번호</th><th>통관품목<br>상품명</th><th>쇼핑몰 오더번호</th><th>트래킹번호</th><th>단가 * 수량<br>총액</th><th>랙번호<br>이전 랙번호</th><th>입고스캔일</th><th>입고상태</th></tr></thead>
        <tbody>${pg.rows.length ? pg.rows.map(proRow).join('') : '<tr><td colspan="10" class="empty">검색된 상품이 없습니다.</td></tr>'}</tbody></table></div>${pg.html}`;
    },
    after(p, root) {
      bindSearch(root, 'order/pro');
      const find = el => { const o = PW.order(el.dataset.o); return { o, i: +el.dataset.i, it: o && o.items[+el.dataset.i] }; };
      const val = (f, el) => { const x = $(`[data-f=${f}][data-o="${el.dataset.o}"][data-i="${el.dataset.i}"]`, root); return x ? x.value.trim() : ''; };
      root.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b || b.closest('[data-search]')) return;
        const act = b.dataset.act;
        if (act === 'xls') {
          const f = proRows(ADM.params());
          ADM.download('상품전체_' + PW.today() + '.csv', [['상품번호', '주문번호', '회원명', '사서함', '센터', '통관품목', '상품명', '쇼핑몰 오더번호', '트래킹번호', '단가(¥)', '수량', '총액(¥)', '랙번호', '입고스캔일', '입고상태', '메모']]
            .concat(f.map(r => [r.no, r.o.id, mname(r.o.memberId), mem(r.o.memberId).box, cname(r.o.centerId), r.it.nameEn, r.it.name, r.it.shopOrderNo, r.it.tracking, r.it.price, r.it.qty, (r.it.price || 0) * (r.it.qty || 0), r.it.rack || r.o.rack, d10(r.it.arrivedAt), PW.ITEM_STATE[r.it.state], r.it.adminMemo || ''])));
          return;
        }
        const { o, i, it } = find(b); if (!it) return;
        if (act === 'trk') { const r = PW.setItemTracking(o.id, i, val('trk', b), ADM.ME); if (ADM.say(r)) ADM.toast(r.linked ? '저장했습니다. 먼저 와 있던 노데이터와 연결되어 입고 처리했습니다' : '트래킹번호를 저장했습니다'); }
        else if (act === 'shop') { it.shopOrderNo = val('shop', b); PW._.log(o, ADM.ME, '쇼핑몰 오더번호 ' + it.shopOrderNo + ' (' + it.name + ')'); PW.save(); ADM.toast('오더번호를 저장했습니다'); }
        else if (act === 'memo') { it.adminMemo = val('memo', b); PW._.log(o, ADM.ME, '상품 메모 등록 (' + it.name + ')'); PW.save(); ADM.toast('상품 메모를 등록했습니다'); }
        else if (act === 'log') proLog(o, i);
        else if (act === 'photo') { if (ADM.pop.photo && !ADM.pop.photo._own) ADM.pop.photo(o.id, i); else photoPop('실사 사진 · ' + (it.tracking || it.name), itemPhotos(o, it)); }
        else if (act === 'edit') { if (ADM.pop.proEdit) ADM.pop.proEdit(o.id, i); else proEdit(o.id, i); }
      };
      root.onchange = e => {
        const s = e.target.closest('select[data-f=st]'); if (!s) return;
        const { o, i, it } = find(s);
        if (!confirm('선택 상품의 상태를 변경하시겠습니까?\n' + it.name + ' : ' + PW.ITEM_STATE[it.state] + ' → ' + PW.ITEM_STATE[s.value])) { ADM.refresh(); return; }
        if (ADM.say(PW.setItemState(o.id, i, s.value, ADM.ME))) ADM.toast('입고상태를 바꿨습니다'); else ADM.refresh();
      };
    }
  });
  function proLog(o, i) {
    const it = o.items[i], key = [it.tracking, it.name].filter(Boolean);
    const logs = (o.log || []).filter(x => key.some(k => String(x.text).indexOf(k) >= 0)).slice().reverse();
    ADM.modal('상품로그 · ' + it.name, `<p class="note">주문 ${E(o.id)} · ${E(it.tracking || '송장 없음')} · 이 상품이 나온 기록</p>
      <table class="list"><thead><tr><th>No</th><th>작업자</th><th>내용</th><th>등록일</th></tr></thead><tbody>${logs.length ? logs.map((x, n) => `<tr><td>${logs.length - n}</td><td>${E(x.actor)}</td><td class="l">${E(x.text)}</td><td>${E(x.at)}</td></tr>`).join('') : '<tr><td colspan="4" class="empty">기록이 없습니다.</td></tr>'}</tbody></table>
      <div class="modal__foot"><button class="btn" data-close>닫 기</button></div>`, { width: 820 });
  }
  function proEdit(orderId, i) {
    const o = PW.order(orderId), it = o && o.items[i]; if (!it) return;
    const F = [['name', '상품명'], ['nameEn', '영문 상품명'], ['category', '통관품목(분류)'], ['color', '색상'], ['size', '사이즈'], ['qty', '수량', 'number'], ['price', '단가(¥)', 'number'], ['shop', '쇼핑몰'], ['url', '상품 주소']];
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
  const PAYST = { UNPAID: '미입금', WAITBANK: '입금대기중', PAID: '결제완료' };
  const waitReqs = () => PW.db.depositReqs.filter(r => r.state === 'WAIT').sort((a, b) => b.at.localeCompare(a.at));
  const reqOf = o => waitReqs().filter(r => (r.orderIds || []).indexOf(o.id) >= 0)[0];
  function payState(o, ch) { return ch.state === 'PAID' ? 'PAID' : reqOf(o) ? 'WAITBANK' : 'UNPAID'; }
  function doneReq(o, ch) { return PW.db.depositReqs.filter(r => r.state === 'DONE' && (r.orderIds || []).indexOf(o.id) >= 0 && ch.paidAt && ch.paidAt >= r.doneAt).sort((a, b) => b.doneAt.localeCompare(a.doneAt))[0]; }
  function payer(o, ch) { if (ch.depositor) return ch.depositor; const r = ch.state === 'PAID' ? doneReq(o, ch) : reqOf(o); return r ? r.depositor : ''; }
  function payMethod(o, ch) {
    if (ch.state !== 'PAID') return reqOf(o) ? '무통장입금' : '-';
    return ch.method === 'card' ? '신용카드' : ch.method === 'bank' || ch.depositor || doneReq(o, ch) ? '무통장입금' : '예치금 결제';
  }
  function payRows(p) {
    const out = []; let no = 0;
    PW.db.orders.slice().sort((a, b) => a.created.localeCompare(b.created)).forEach(o => (o.charges || []).forEach(ch => out.push({ o, ch, no: ++no })));
    return out.filter(r => {
      const { o, ch } = r, m = mem(o.memberId), meth = payMethod(o, ch);
      if (p.method && meth !== ({ bank: '무통장입금', card: '신용카드', deposit: '예치금 결제' })[p.method]) return false;
      if (p.st && payState(o, ch) !== p.st) return false;
      if (p.type && ch.type !== p.type) return false;
      if (!inRange(ch.created, p) || !has(ch.id, p.pno) || !has(o.id, p.ono)) return false;
      if (p.sv) { const k = p.sk || 'A'; if (!(k === 'A' ? has(m.name, p.sv) : k === 'B' ? has(m.loginId, p.sv) : has(payer(o, ch), p.sv))) return false; }
      return true;
    }).sort((a, b) => b.ch.created.localeCompare(a.ch.created) || b.no - a.no);
  }
  let smsOn = 'N';
  function payRow(r) {
    const { o, ch } = r, st = payState(o, ch), da = `data-o="${E(o.id)}" data-c="${E(ch.id)}"`, m = mem(o.memberId), pd = payer(o, ch);
    const stTag = st === 'PAID' ? '<span class="tag ok">결제완료</span>' : st === 'WAITBANK' ? '<span class="tag bad">입금대기중</span>' : '<span class="tag gray">미입금</span>';
    const btns = ch.state === 'PAID' ? `<button class="btn red" data-act="cancelpay" ${da}>결제취소</button>`
      : `<button class="btn" data-act="bank" ${da}>입금확인</button><button class="btn green" data-act="dep" ${da}>예치금 결제</button><button class="btn red" data-act="cancelchg" ${da}>청구취소</button>`;
    return `<tr class="${st === 'WAITBANK' ? 'oe-wait' : ''}"><td>${r.no}</td><td>${link(o.id)}</td><td><b>${E(m.name)}</b><br><span class="muted">${E(m.loginId)} · ${E(m.box)}</span></td>
      <td>${E(PW.CHARGE_TYPE[ch.type])}</td><td class="r"><b>${ADM.won(ch.amount)}</b></td><td>${E(payMethod(o, ch))}</td><td>${stTag}</td>
      <td>${E(ch.created)}</td><td>${E(ch.paidAt || '')}</td><td>${E(pd)}</td>
      <td><div class="oe-stack">${btns}<a class="btn gray" href="#/order/view?id=${encodeURIComponent(o.id)}">상세</a></div></td></tr>`;
  }
  ADM.screen({
    id: 'order/pay', menu: MENU, sub: '입금(결제)확인', order: 3, title: '입금(결제)확인',
    render(p) {
      const rows = payRows(p), pg = ADM.paginate(rows, p.page, +p.size || 20), reqs = waitReqs();
      const bar = searchBar([
        { k: 'size', label: 'page', type: 'select', opts: SIZES, cls: 'w-s' },
        { k: 'method', label: '결제수단', type: 'select', opts: [['', '= 전체'], ['bank', '무통장입금'], ['card', '신용카드'], ['deposit', '예치금 결제']] },
        { k: 'type', label: '비용 종류', type: 'select', opts: [['', '전체'], ...Object.entries(PW.CHARGE_TYPE)] },
        { k: 'from', label: '신청일', type: 'date' }, { k: 'to', label: '~', type: 'date' },
        { k: 'st', label: '결제여부', type: 'select', opts: [['', '전체'], ...Object.entries(PAYST)] },
        { k: 'pno', label: '결제번호' }, { k: 'ono', label: '주문번호' },
        { k: 'sk', label: '검색항목', type: 'select', opts: [['A', '회원이름'], ['B', '회원아이디'], ['C', '입금자명']] }, { k: 'sv', label: '검색어', cls: 'w-l' }
      ], p);
      const reqTbl = `<div class="box"><h2>무통장 입금 신청(예치금 충전 신청) 대기 <span class="tag ${reqs.length ? 'bad' : 'gray'}">${reqs.length}건</span></h2>
        ${reqs.length ? `<table class="list"><thead><tr><th>신청일</th><th>회원명</th><th>입금자명</th><th>입금 금액</th><th>걸린 주문</th><th>처리</th></tr></thead><tbody>${reqs.map(r => `<tr class="oe-wait"><td>${E(r.at)}</td><td><b>${E(mname(r.memberId))}</b><br><span class="muted">${E(mem(r.memberId).box)}</span></td><td>${E(r.depositor)}</td><td class="r"><b>${ADM.won(r.amount)}</b></td>
          <td class="l">${(r.orderIds || []).length ? r.orderIds.map(link).join(', ') : '<span class="muted">충전만(주문 없음)</span>'}</td>
          <td><span class="btnrow" style="justify-content:center"><button class="btn fill" data-act="reqok" data-r="${E(r.id)}">입금 확인</button><button class="btn red" data-act="reqno" data-r="${E(r.id)}">취소</button></span></td></tr>`).join('')}</tbody></table>`
          : '<p class="empty">대기 중인 무통장 입금 신청이 없습니다.</p>'}</div>`;
      return reqTbl + bar + `<div class="tablewrap"><table class="list"><thead><tr><th>No</th><th>주문번호</th><th>회원명</th><th>비용 종류</th><th>금액</th><th>결제수단</th><th>결제상태</th><th>신청일</th><th>결제일</th><th>입금자명</th>
        <th><select data-sms><option value="N" ${smsOn === 'N' ? 'selected' : ''}>SMS 발송안함</option><option value="Y" ${smsOn === 'Y' ? 'selected' : ''}>SMS 회원발송</option></select></th></tr></thead>
        <tbody>${pg.rows.length ? pg.rows.map(payRow).join('') : '<tr><td colspan="11" class="empty">검색된 결제 내역이 없습니다.</td></tr>'}</tbody></table></div>${pg.html}`;
    },
    after(p, root) {
      bindSearch(root, 'order/pay');
      const smsTxt = (o, t) => { if (smsOn === 'Y') notice(o, 'PAYCFM', '[포스트윙] 주문 ' + o.id + ' ' + t); };
      const stamp = (o, r) => o.charges.forEach(c => { if (c.state === 'PAID' && c.paidAt === r.doneAt && !c.depositor) { c.depositor = r.depositor; c.via = 'bank'; } });
      root.onchange = e => { if (e.target.matches('[data-sms]')) smsOn = e.target.value; };
      root.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b || b.closest('[data-search]')) return;
        const act = b.dataset.act;
        if (act === 'reqok' || act === 'reqno') {
          const r = PW.db.depositReqs.filter(x => x.id === b.dataset.r)[0]; if (!r) return;
          if (act === 'reqno') { if (confirm('무통장입금 신청을 취소하시겠습니까?') && PW.cancelDeposit(r.id)) ADM.toast('입금 신청을 취소했습니다'); return; }
          if (!confirm(`${mname(r.memberId)} · ${r.depositor} · ${ADM.won(r.amount)} 입금을 확인하시겠습니까?`)) return;
          const orders = (r.orderIds || []).map(PW.order).filter(Boolean);
          if (PW.confirmDeposit(r.id, ADM.ME)) { orders.forEach(o => { stamp(o, r); smsTxt(o, '무통장 입금을 확인했습니다.'); }); PW.save(); ADM.toast('입금 확인했습니다. 예치금 충전 후 걸린 주문을 결제했습니다'); }
          else ADM.toast('이미 처리된 신청입니다', true);
          return;
        }
        const o = PW.order(b.dataset.o), ch = o && o.charges.filter(c => c.id === b.dataset.c)[0]; if (!ch) return;
        if (act === 'bank') {
          const rq = reqOf(o);
          if (rq) { b.dataset.act = 'reqok'; b.dataset.r = rq.id; b.click(); return; }
          const body = ADM.modal('입금확인 (무통장 받음 처리)', `<table class="form"><tr><th>주문번호</th><td>${E(o.id)} · ${E(mname(o.memberId))}</td></tr><tr><th>비용</th><td>${E(PW.CHARGE_TYPE[ch.type])} ${ADM.won(ch.amount)}</td></tr>
            <tr><th>입금자명</th><td><input type="text" data-dep value="${E(mname(o.memberId))}" style="width:240px"></td></tr></table>
            <p class="note">통장에 들어온 돈을 받은 것으로 처리합니다(예치금에 충전된 뒤 바로 이 비용에 쓰입니다).</p>
            <div class="modal__foot"><button class="btn fill lg" data-ok>입금확인</button><button class="btn lg" data-close>닫 기</button></div>`, { width: 520 });
          $('[data-ok]', body).onclick = () => {
            const dep = $('[data-dep]', body).value.trim(); if (!dep) { ADM.toast('입금자명을 적어 주십시오', true); return; }
            const r = PW.pay(o.id, { method: 'bank', actor: ADM.ME, chargeId: ch.id, depositor: dep });
            if (!ADM.say(r)) return; ch.depositor = dep; ch.via = 'bank'; smsTxt(o, '무통장 입금을 확인했습니다.'); PW.save(); ADM.closeModal(body); ADM.toast('입금확인 처리했습니다');
          };
        } else if (act === 'dep') { if (ADM.say(PW.pay(o.id, { method: 'deposit', actor: ADM.ME, chargeId: ch.id }))) ADM.toast('예치금으로 결제했습니다'); }
        else if (act === 'cancelpay') { if (confirm('결제완료 건을 취소하시겠습니까?\n취소하시면 낸 돈은 예치금으로 돌아가고, 미입금 건으로 되돌려집니다.') && ADM.say(PW.cancelPay(o.id, ch.id, ADM.ME))) ADM.toast('결제를 취소하고 예치금으로 돌려줬습니다'); }
        else if (act === 'cancelchg') { if (confirm('이 청구를 취소하시겠습니까?\n' + PW.CHARGE_TYPE[ch.type] + ' ' + ADM.won(ch.amount)) && ADM.say(PW.cancelCharge(o.id, ch.id, ADM.ME))) ADM.toast('청구를 취소했습니다'); }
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
    }).sort((a, b) => b.at.localeCompare(a.at));
  }
  function ndRow(n) {
    const s = ndState(n), m = mem(n.memberId), da = `data-n="${E(n.id)}"`, cl = n.claim && s === 1 ? n.claim : null, ph = ndPhotos(n);
    const btn = (a, t, c) => `<button class="btn ${c || ''}" data-act="${a}" ${da}>${t}</button>`;
    const acts = s === 1 ? (cl ? btn('claimok', '신청대로 매칭', 'fill') : '') + btn('match', '매칭') + btn('assign', '회원지정', 'green') + btn('discard', '폐기', 'red') + btn('del', '삭제', 'gray')
      : s === 2 ? btn('match', '재매칭') + btn('unmatch', '매칭해제', 'gray') + btn('final', '최종완료', 'green') : s === 3 ? btn('del', '삭제', 'red') : '';
    return `<tr class="${cl ? 'oe-claim' : ''}"><td>${ndNo(n)}</td><td>${E(cname(n.centerId))}</td><td>${E(n.at)}</td>
      <td class="l"><b class="mono">${E(n.tracking)}</b>${n.carrier ? `<br><span class="muted">${E(n.carrier)}</span>` : ''}${n.memo ? `<br><span class="muted">${E(n.memo)}</span>` : ''}</td>
      <td>${E(n.box)}</td><td>${n.memberId ? `<b>${E(m.name)}</b>` : '<span class="muted">-</span>'}${cl ? `<br><span class="tag warn">신청 ${E(mname(cl.memberId))}</span>` : ''}</td>
      <td>${ADM.num(n.qty || 0)} / ${(+n.weight || 0).toFixed(2)}kg</td><td class="r">${(+n.cod || 0) ? yuan(n.cod) : '0.00'}</td><td>${E(n.rack)}</td><td>${E(n.worker)}</td>
      <td>${n.orderId ? link(n.orderId) : ''}</td>
      <td><b class="${s === 1 ? 'red' : s === 3 ? 'muted' : 'blue'}">${NDST[s]}</b></td>
      <td>${ph.length ? `<a href="#" data-act="photo" ${da}>${thumb(ph[0])}${ph.length > 1 ? '<br>' + ph.length + '장' : ''}</a>` : thumb('')}</td>
      <td><div class="oe-stack">${acts}</div></td></tr>`;
  }
  ADM.screen({
    id: 'order/nodata', menu: MENU, sub: '노데이터', order: 4, title: '노데이터(주인찾아요)',
    render(p) {
      const rows = ndRows(p), pg = ADM.paginate(rows, p.page, +p.size || 10), claims = PW.db.nodata.filter(n => n.state === 'OPEN' && n.claim).length;
      const bar = searchBar([
        { k: 'size', label: 'page', type: 'select', opts: SIZES, cls: 'w-s' },
        { k: 'from', label: '일자검색', type: 'date' }, { k: 'to', label: '~', type: 'date' },
        { k: 'center', label: '센터', type: 'select', opts: [['', '= 전체'], ...PW.db.settings.centers.map(c => [c.id, c.name])] },
        { k: 'box', label: '사서함번호' }, { k: 'mem', label: '회원명' }, { k: 'rack', label: '랙번호' }, { k: 'trk', label: '트래킹번호' }, { k: 'no', label: '노데이터번호', cls: 'w-s' },
        { k: 'ms', label: '매칭여부', type: 'select', opts: [['', '= 선택'], ...Object.entries(NDST)] }
      ], p, `<span class="oe-sep"></span><select data-del-kind><option value="D1">1년 전 전체 노데이터</option><option value="D2">1년 전 완료된 노데이터</option></select><button class="btn red" data-act="purge">오래된 노데이터 삭제</button>`);
      return bar + `<div class="btnrow between"><span class="note">${claims ? `<b class="red">고객이 자기 화물이라고 신청한 건 ${claims}건</b> (노란 줄) · ` : ''}총 ${ADM.num(rows.length)}건</span>
        <span class="btnrow"><button class="btn fill" data-act="auto">자동 매칭</button><button class="btn pink" data-act="reg">노데이터 등록</button></span></div>
        <div class="tablewrap"><table class="list"><thead><tr><th>번호</th><th>센터</th><th>입고일</th><th>트래킹번호</th><th>사서함</th><th>회원명</th><th>수량 / 무게</th><th>착불비</th><th>랙번호</th><th>입고자</th><th>주문번호</th><th>매칭여부</th><th>사진</th><th>-</th></tr></thead>
        <tbody>${pg.rows.length ? pg.rows.map(ndRow).join('') : '<tr><td colspan="14" class="empty">노데이터가 없습니다.</td></tr>'}</tbody></table></div>${pg.html}`;
    },
    after(p, root) {
      bindSearch(root, 'order/nodata');
      root.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b || (b.closest('[data-search]') && b.dataset.act !== 'purge')) return; e.preventDefault();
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
          else if (act === 'unmatch') { if (confirm('매칭 해제를 하면 매칭된 상품은 모두 입고예정으로 변경됩니다.\n해제하시겠습니까?') && ADM.say(PW.unmatchNodata(n.id, ADM.ME))) ADM.toast('매칭을 풀었습니다'); }
          else if (act === 'final') { if (confirm('최종완료로 넘기시겠습니까?') && ADM.say(PW.finishNodata(n.id, ADM.ME))) ADM.toast('최종완료 처리했습니다'); }
          else if (act === 'photo') { if (ADM.pop.photo && !ADM.pop.photo._own) ADM.pop.photo(n.orderId || '', -1, n.id); else photoPop('실사 사진 · ' + n.tracking, ndPhotos(n), n.worker); }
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
  /* 노데이터 상품매칭 팝업 (아름 NoData_S): 회원 고르기 → 그 회원의 입고 안 된 상품에서 하나 고름 → 입고처리 */
  function ndMatch(id) {
    const n = ndGet(id); if (!n) return;
    const body = ADM.modal('노데이터 상품매칭', '', { width: 1000 });
    let mid = (n.claim && n.claim.memberId) || n.memberId || (PW.memberByBox(n.box) || {}).id || '';
    const draw = () => {
      const same = PW.findByTracking(n.tracking), cands = [];
      const add = (o, it, i, tag) => cands.push({ o, it, i, tag });
      if (same && same.item.state !== 'ARRIVED' && same.order.status !== 'CANCEL') add(same.order, same.item, same.index, '매칭');
      if (mid) PW.db.orders.filter(o => o.memberId === mid && o.status !== 'CANCEL' && !PW.isOld(o) && o.type !== 'return').forEach(o => {
        o.items.forEach((it, i) => { if (it.state !== 'ARRIVED' && !(same && same.item === it)) add(o, it, i, PW.norm(it.tracking) === PW.norm(n.tracking) ? '매칭' : '미매칭'); });
      });
      const orders = []; cands.forEach(c => { if (orders.indexOf(c.o) < 0) orders.push(c.o); });
      if (mid) PW.db.orders.filter(o => o.memberId === mid && o.status !== 'CANCEL' && !PW.isOld(o) && orders.indexOf(o) < 0 && REOPEN.indexOf(o.status) >= 0).forEach(o => orders.push(o));
      body.innerHTML = `<table class="list oe-sumtbl"><thead><tr><th colspan="6">노데이터번호 : ${ndNo(n)}</th></tr><tr><th>이름(사서함)</th><th>트래킹번호</th><th>랙번호</th><th>주문번호</th><th>입고자</th><th>결과</th></tr></thead>
        <tbody><tr><td>${E(n.memberId ? mname(n.memberId) : '-')}(${E(n.box || '')})</td><td class="mono">${E(n.tracking)}</td><td>${E(n.rack)}</td><td>${E(n.orderId || '')}</td><td>${E(n.worker)}</td><td>${NDST[ndState(n)]}</td></tr></tbody></table>
        ${n.claim ? `<p class="note"><b class="red">고객 신청:</b> ${E(mname(n.claim.memberId))} 님이 이 화물이 자기 것이라고 신청했습니다.</p>` : ''}
        <div class="oe-two"><b>회원</b><select data-mem style="min-width:300px">${memberOpts(mid, '회원 고르기 (주문을 찾을 회원)')}</select></div>
        <table class="list" style="margin-top:8px"><thead><tr><th>선택</th><th>매칭정보</th><th>주문번호</th><th>입고상태<br>진행상태</th><th>트래킹번호<br>랙번호</th><th>상품정보</th></tr></thead><tbody>
        ${orders.length ? orders.map(o => {
          const mine = cands.filter(c => c.o === o);
          return mine.map(c => `<tr class="${c.tag === '매칭' ? 'oe-claim' : ''}"><td><input type="radio" name="pick" value="${E(o.id)}|${c.i}" ${cands[0] === c ? 'checked' : ''}></td><td>${c.tag === '매칭' ? '<span class="tag ok">매칭</span>' : '<span class="tag gray">미매칭</span>'}</td><td>${link(o.id)}</td>
            <td>${E(PW.ITEM_STATE[c.it.state])}<br><b>${E(PW.STATUS(o.status))}</b></td><td class="mono">${E(c.it.tracking || '(송장 없음)')}<br>${E(c.it.rack || o.rack || '')}</td><td class="l">${E(c.it.name)} · ${ADM.num(c.it.qty)}개 · ${yuan(c.it.price)}</td></tr>`).join('')
            + (REOPEN.indexOf(o.status) >= 0 ? `<tr><td><input type="radio" name="pick" value="${E(o.id)}|${o.items.length}"></td><td><span class="tag warn">새 줄</span></td><td>${link(o.id)}</td><td colspan="3" class="l">이 주문에 새 상품 줄을 만들어 이 화물을 입고처리</td></tr>` : '');
        }).join('') : `<tr><td colspan="6" class="empty">${mid ? '입고처리할 수 있는 주문 상품이 없습니다.' : '회원을 고르면 그 회원의 주문 상품이 나옵니다.'} 자료가 없습니다.</td></tr>`}
        </tbody></table><div class="modal__foot"><button class="btn fill lg" data-ok>입고처리</button><button class="btn lg" data-close>닫 기</button></div>`;
      $('[data-mem]', body).onchange = e => { mid = e.target.value; draw(); };
      $$('a[href^="#/order/view"]', body).forEach(a => a.addEventListener('click', () => ADM.closeModal(body)));
      $$('[data-close]', body).forEach(x => (x.onclick = () => ADM.closeModal(body)));
      $('[data-ok]', body).onclick = () => {
        const pk = $('input[name=pick]:checked', body); if (!pk) { ADM.toast('입고처리할 상품을 골라 주십시오', true); return; }
        const [oid, ix] = pk.value.split('|'), o = PW.order(oid), it = o.items[+ix];
        if (it && it.tracking && PW.norm(it.tracking) !== PW.norm(n.tracking) && !confirm('상품의 송장번호(' + it.tracking + ')가 이 화물(' + n.tracking + ')과 다릅니다. 그래도 입고처리하시겠습니까?')) return;
        if (n.state === 'MATCHED' && !confirm('이미 매칭된 노데이터입니다. 다른 주문으로 다시 매칭하시겠습니까?')) return;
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
      <tr><th>센터</th><td><select data-r="centerId">${ADM.opts(PW.db.settings.centers.map(c => [c.id, c.name]))}</select></td></tr>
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

  /* ================= 4. 주문문의 (order/chat) ================= */
  function threads() {
    const by = {};
    PW.db.chats.forEach(c => (by[c.orderId] = by[c.orderId] || []).push(c));
    return Object.keys(by).map(oid => {
      const l = by[oid].slice().sort((a, b) => a.at.localeCompare(b.at)), last = l[l.length - 1], o = PW.order(oid);
      return { oid, o, list: l, last, unread: l.filter(c => c.from === 'member' && !c.read).length, ask: last.from === 'member', memberId: (o && o.memberId) || last.memberId };
    }).sort((a, b) => b.last.at.localeCompare(a.last.at));
  }
  const askCount = () => threads().filter(t => t.ask).length;
  ADM.screen({
    id: 'order/chat', menu: MENU, sub: '주문문의', order: 5, title: '주문문의',
    render(p) {
      const rows = threads().filter(t => (!p.st || (p.st === 'ASK') === t.ask) && (!p.conf || (p.conf === 'N') === (t.unread > 0)) && inRange(t.last.at, p) && has(t.oid, p.ono)
        && (!p.mem || memHit(mem(t.memberId), p.mem)) && (!p.txt || t.list.some(c => has(c.text, p.txt))));
      const pg = ADM.paginate(rows, p.page, +p.size || 10);
      const bar = searchBar([
        { k: 'size', label: 'page', type: 'select', opts: SIZES, cls: 'w-s' },
        { k: 'from', label: '일자검색', type: 'date' }, { k: 'to', label: '~', type: 'date' },
        { k: 'ono', label: '주문번호' }, { k: 'mem', label: '회원명' }, { k: 'txt', label: '내용' },
        { k: 'st', label: '문의 상태', type: 'select', opts: [['', '= 선택'], ['ASK', '문의중'], ['DONE', '답변완료']] },
        { k: 'conf', label: '확인여부', type: 'select', opts: [['', '= 선택'], ['Y', '확인'], ['N', '미확인']] }
      ], p);
      return bar + `<div class="tablewrap"><table class="list"><thead><tr><th>번호</th><th>주문번호</th><th>회원명</th><th>마지막 글</th><th>작성자</th><th>문의 상태</th><th>안 읽은 글</th><th>등록일</th><th>-</th></tr></thead><tbody>
        ${pg.rows.length ? pg.rows.map((t, k) => {
          const m = mem(t.memberId), da = `data-o="${E(t.oid)}"`;
          return `<tr><td>${rows.length - ((pg.page - 1) * (+p.size || 10) + k)}</td><td>${t.o ? link(t.oid) : E(t.oid)}</td><td><b>${E(m.name)}</b><br><span class="muted">(${E(m.loginId)})</span></td>
            <td class="l"><a href="#" data-act="open" ${da}>${E(t.last.text.replace(/\s+/g, ' ').slice(0, 70))}</a> <span class="muted">(${t.list.length}개)</span></td>
            <td>${t.last.from === 'member' ? E(m.name) : '포스트윙'}</td><td>${t.ask ? '<b class="red">문의중</b>' : '<b class="blue">답변완료</b>'}</td>
            <td>${t.unread ? `<b class="red">미확인 ${t.unread}</b>` : '확인'}</td><td>${E(t.last.at)}</td>
            <td><div class="oe-stack">${t.unread ? `<button class="btn" data-act="read" ${da}>확인</button>` : ''}<button class="btn green" data-act="open" ${da}>답변</button><button class="btn red" data-act="del" ${da}>삭제</button></div></td></tr>`;
        }).join('') : '<tr><td colspan="9" class="empty">주문문의가 없습니다.</td></tr>'}</tbody></table></div>${pg.html}`;
    },
    after(p, root) {
      bindSearch(root, 'order/chat');
      root.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b || b.closest('[data-search]')) return; e.preventDefault();
        const oid = b.dataset.o;
        if (b.dataset.act === 'open') ADM.pop.chat(oid);
        else if (b.dataset.act === 'read') { if (confirm('해당 문의내역을 확인처리 하시겠습니까?')) { PW.markChatsRead(oid); ADM.toast('확인 처리했습니다'); } }
        else if (b.dataset.act === 'del') { if (confirm('이 주문의 문의 대화를 모두 삭제하시겠습니까? 되돌릴 수 없습니다.')) { PW.db.chats.filter(c => c.orderId === oid).forEach(c => PW.deleteChat(c.id)); ADM.toast('삭제했습니다'); } }
      };
    }
  });
  ADM.topCounts.push({ label: '주문문의 문의중', count: askCount, href: '#/order/chat?st=ASK', unit: '개' });

  /* 대화 팝업 (아름 OrderChatPop_S). 다른 파일이 ADM.pop.chat 을 먼저 만들었으면 그것을 씀 */
  function chatPop(orderId) {
    const o = PW.order(orderId); if (!o) { ADM.toast('주문을 찾을 수 없습니다', true); return; }
    PW.markChatsRead(orderId);
    const body = ADM.modal('주문문의', '', { width: 980 });
    let draft = '', notify = 'N';
    const draw = () => {
      const m = mem(o.memberId), chats = PW.chats(orderId).slice().sort((a, b) => a.at.localeCompare(b.at)); let day = '';
      const tot = o.items.reduce((s, i) => s + (+i.price || 0) * (+i.qty || 0), 0), qty = o.items.reduce((s, i) => s + (+i.qty || 0), 0);
      body.innerHTML = `<table class="list oe-sumtbl"><tbody><tr class="sub"><td colspan="8" style="text-align:center"><b>주문번호 : ${E(o.id)}</b> <a href="#/order/view?id=${encodeURIComponent(o.id)}" data-nav>[주문 보기]</a></td></tr></tbody>
        <thead><tr><th>신청구분</th><th>배송센터<br>운송방식</th><th>수취인</th><th>트래킹수<br>입고수</th><th>수량<br>총액</th><th>랙번호</th><th>입고상태<br>진행상태</th><th>일자</th></tr></thead>
        <tbody><tr><td>${o.type === 'buy' ? '구매대행' : o.type === 'return' ? '반품' : '배송대행'}<br><span class="muted">${E(m.name)}</span></td><td><b>${E(cname(o.centerId))}</b><br>${E((PW.METHODS[o.methodId] || {}).name || '')}</td><td>${E((o.receiver || {}).nameKo || m.name)}</td>
        <td><b>${o.items.length}</b><br><b>${PW.arrived(o)}</b></td><td><b class="red">${ADM.num(qty)} / ${yuan(tot)}</b></td><td>${E(o.rack)}</td><td>${PW.arrived(o)}/${o.items.length}<br><b>${E(PW.STATUS(o.status))}</b></td><td>${E(o.created)}<br>${E(o.updated)}</td></tr></tbody></table>
        <table class="list"><thead><tr><th>번호</th><th>이미지</th><th>[통관품목]<br>상품명</th><th>[Tracking No]<br>Order No</th><th>[색상] 사이즈</th><th>단가 * 수량<br>합계</th><th>랙번호</th><th>입고상태</th></tr></thead><tbody>
        ${o.items.map((it, i) => `<tr><td>${i + 1}</td><td>${thumb(itemPhotos(o, it)[0] || it.img)}</td><td class="l">${it.category ? `[${E(it.category)}] ` : ''}<b>${E(it.name)}</b></td><td><b>${E(it.tracking)}</b><br>${E(it.shopOrderNo)}</td><td>${E([it.color, it.size].filter(Boolean).join(' / '))}</td><td class="r">${yuan(it.price)} * ${ADM.num(it.qty)}<br><b>${yuan((it.price || 0) * (it.qty || 0))}</b></td><td>${E(it.rack || o.rack)}</td><td><b>${E(PW.ITEM_STATE[it.state])}</b></td></tr>`).join('')}</tbody></table>
        <div class="oe-chatlog">${chats.length ? chats.map(c => { let h = ''; if (d10(c.at) !== day) { day = d10(c.at); h = `<div class="oe-day">${E(day)}</div>`; }
          return h + `<div class="oe-msg ${c.from === 'member' ? '' : 'me'}"><b>${c.from === 'member' ? E(m.name) + ` <span class="muted">(${E(m.loginId)})</span>` : '포스트윙 (관리자)'}<small>${E(c.at.slice(11))}</small></b><p>${E(c.text)}</p><button class="btn red" data-del="${E(c.id)}">삭제</button></div>`; }).join('') : '<p class="empty">주고받은 글이 없습니다.</p>'}</div>
        <textarea class="oe-chatin" data-in placeholder="답변을 적어 주십시오">${E(draft)}</textarea>
        <div class="modal__foot"><select data-notify><option value="N" ${notify === 'N' ? 'selected' : ''}>알림 발송안함</option><option value="Y" ${notify === 'Y' ? 'selected' : ''}>알림 발송 (회원 알림함)</option></select><button class="btn fill lg" data-send>전송</button><button class="btn lg" data-x>닫 기</button></div>`;
      $$('[data-nav]', body).forEach(a => a.addEventListener('click', () => ADM.closeModal(body)));
      const log = $('.oe-chatlog', body); log.scrollTop = log.scrollHeight;
      $('[data-in]', body).oninput = e => (draft = e.target.value);
      $('[data-notify]', body).onchange = e => (notify = e.target.value);
      $('[data-x]', body).onclick = () => ADM.closeModal(body);
      $$('[data-del]', body).forEach(x => (x.onclick = () => { if (confirm('이 글을 삭제하시겠습니까?')) { PW.deleteChat(x.dataset.del); } }));
      $('[data-send]', body).onclick = () => {
        const t = $('[data-in]', body).value.trim(); if (!t) { ADM.toast('내용을 적어 주십시오', true); return; }
        if (!confirm('해당 내용을 등록 하시겠습니까?')) return;
        draft = ''; PW.addChat(orderId, 'admin', t);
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
    photoPop('실사 사진', n ? ndPhotos(n) : it ? itemPhotos(o, it) : o ? (o.photos || []) : []);
  }, { _own: true });
})();
