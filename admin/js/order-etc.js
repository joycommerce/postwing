/* 포스트윙 관리자 화면 — 대행종합관리 작은 메뉴 4개: 상품전체(order/pro) · 입금(결제)확인(order/pay) · 노데이터(order/nodata) · 주문문의(order/chat)
   + 재고 목록·재고배송내역(주소는 #/order/all?state=STOCK_* 그대로, 아름 StockPro_L·StockUse_L 과 팝업 4개 — 파일 끝 5절)
   아름솔루션 OrderPro_L · Payment_L · NoData_L(+NoData_S·TrkPhoto_S) · OrderChat_L(+OrderChatPop_S) 구성. 자료는 PW(shared/store.js) 한 곳. */
(function () {
  'use strict';
  ADM.css('order-etc');
  const E = ADM.esc, $ = ADM.$, $$ = ADM.$$, MENU = '대행종합관리';

  /* ================= 이 화면에서 쓰는 값 (공용 함수는 shared/store*.js 에 있음 — 여기서 다시 만들지 않음) ================= */
  const ITEM_ORDER = ['WAIT', 'CENTER', 'ARRIVED', 'PART', 'ERR', 'SOLDOUT', 'DISCARD'];   // 아름 상품 입고상태 7종
  const ITEM_LABEL = { PART: '부분입고(수량)', SOLDOUT: '품절(배송)' };           // 아름 선택지 글자
  const itemLabel = c => ITEM_LABEL[c] || PW.ITEM_STATE[c] || c;
  const REOPEN = ['REQ', 'IN_PROG', 'IN_DONE', 'NOT_ARRIVED', 'ERR_IN'];   // 노데이터를 붙일 수 있는 입고 단계 주문(임시저장·구매결제·최종완료 제외)
  const ndGet = id => PW.db.nodata.filter(x => x.id === id)[0];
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
  const PRO_ST = ['TEMP', 'REQ', 'IN_PROG', 'IN_DONE'];
  function proRows(p) {
    p = Object.assign({}, p);
    if (p.from === undefined) p.from = sixMonthsAgo(); if (p.to === undefined) p.to = PW.today();
    const out = [];
    PW.db.orders.forEach(o => { if (o.type === 'stock' || PRO_ST.indexOf(o.status) < 0) return; o.items.forEach((it, i) => out.push({ o, it, i })); });   // 9차(s3): 안내 글대로 임시저장 ~ 입고완료 주문의 상품만
    return out.filter(r => {
      const { o, it } = r, m = mem(o.memberId);
      return (!p.center || o.centerId === p.center) && (!p.st || it.state === p.st) && inRange(o.created, p) && hasN(it.tracking, p.trk) && has(o.id, p.ono) && (!p.pno || String(it.proNo) === String(p.pno).trim())
        && hasN(it.shopOrderNo, p.shop) && (!p.mem || memHit(m, p.mem)) && hasN(m.box, p.box) && (!p.name || has(it.name, p.name) || has(it.nameEn, p.name)) && has(it.rack || o.rack, p.rack);
    }).sort((a, b) => (b.it.proNo || 0) - (a.it.proNo || 0));
  }
  const stLabel = o => (PW.statusLabel ? PW.statusLabel(o.status, o) : PW.STATUS(o.status));   // 화면 상태 이름은 아름 글자(공용 PW.statusLabel)
  const memoOf = it => PW.itemMemo(it);   // 상품 메모는 주문전체·주문 상세와 같은 한 칸(it.memo, PW.setItemMemo)
  function proRow(r) {
    const { o, it, i } = r, tot = (+it.price || 0) * (+it.qty || 0), da = `data-o="${E(o.id)}" data-i="${i}"`, arrived = it.state === 'ARRIVED', ph = photoRecs(o, it).length;
    const q = it.tracking ? ` <a href="https://www.kuaidi100.com/chaxun?nu=${encodeURIComponent(it.tracking)}" target="_blank" rel="noopener"><b>[조회]</b></a>` : '';
    const trk = arrived ? `<span class="mono">${E(it.tracking)}</span>${q}` : `<span class="oe-line"><input class="oe-in" data-f="trk" ${da} value="${E(it.tracking)}"><button class="btn" data-act="trk" ${da}>저장</button></span>${q ? '<br>' + q : ''}`;
    return `<tr>
      <td><label><input type="checkbox" data-chk> ${E(it.proNo)}</label><div class="oe-stack" style="margin-top:6px"><button class="btn green" data-act="log" ${da}>상품로그</button></div></td>
      <td>${thumb(it.img)}</td>
      <td>${link(o.id)}<br>${E(stLabel(o))}</td>
      <td class="l">[${E(it.category || '')}]<br><span class="blue" title="${E(it.nameEn && it.name && it.nameEn !== it.name ? it.name : '')}">${E(it.nameEn || it.name)}</span></td>
      <td><span class="oe-line"><input class="oe-in" data-f="shop" ${da} value="${E(it.shopOrderNo)}" placeholder="오더번호 입력"><button class="btn" data-act="shop" ${da}>저장</button></span></td>
      <td class="l">${trk}</td>
      <td class="r"><small>${yuan(it.price)} * ${ADM.num(it.qty)}</small><br><b>${yuan(tot)}</b> <small>${usd(tot)}</small></td>
      <td>[${E(it.rack || o.rack || '')}]<br>${it.prevRack ? '[' + E(it.prevRack) + ']' : ''}</td>
      <td><b>${E(d10(it.arrivedAt))}</b></td>
      <td><b class="${it.state === 'ARRIVED' ? 'blue' : it.state === 'ERR' ? 'red' : ''}">${E(PW.ITEM_STATE[it.state])}</b><br>
        <select data-f="st" ${da}>${ADM.opts(ITEM_ORDER.map(c => [c, itemLabel(c)]), it.state)}</select></td>
    </tr><tr class="sub"><td colspan="2" style="text-align:right">상품 메모</td><td colspan="8" class="oe-memo"><span class="oe-memorow">: <input data-f="memo" ${da} value="${E(memoOf(it))}"><button class="btn" data-act="memo" ${da}>등록</button>
      <button class="btn" data-act="photo" ${da}>실사보기${ph ? ' 📷' + ph : ''}</button><button class="btn gray" data-act="edit" ${da}>수정</button></span></td></tr>`;
  }
  ADM.screen({
    id: 'order/pro', menu: MENU, sub: '상품전체', order: 2, title: '상품전체',
    render(p) {
      const rows = proRows(p), pg = ADM.paginate(rows, p.page, +p.size || 20);
      const bar = searchBar([
        { k: 'size', label: 'page', type: 'select', opts: SIZES(100), cls: 'w-s', dv: '20' },
        { k: 'from', k2: 'to', label: '일자', type: 'range', def: { from: sixMonthsAgo(), to: PW.today() } },
        { k: 'ono', label: '주문번호' }, { k: 'pno', label: '상품번호' }, { k: 'trk', label: '트레킹번호' }, { k: 'shop', label: '쇼핑몰오더번호' }, { k: 'name', label: '상품명' }, { k: 'rack', label: '랙번호' }
      ], p, '<span class="oe-note">※ 임시저장 ~ 입고완료까지의 상품</span>', [
        { k: 'center', label: '센터', type: 'select', opts: [['', '전체'], ...PW.db.settings.centers.map(c => [c.id, ccity(c)])] },
        { k: 'st', label: '입고상태', type: 'select', opts: [['', '전체'], ...ITEM_ORDER.map(c => [c, itemLabel(c)])] },
        { k: 'mem', label: '회원명·아이디' }, { k: 'box', label: '사서함번호' }]);
      return bar + `<div class="tablewrap"><table class="list"><thead><tr><th><label><input type="checkbox" data-all> 상품번호</label></th><th>이미지</th><th>주문번호</th><th>통관품목<br>상품명</th><th>쇼핑몰 오더번호</th><th>트레킹번호</th><th>단가 * 수량<br>총액</th><th>랙번호<br>이전 랙번호</th><th>입고스캔일</th><th>입고상태</th></tr></thead>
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
            .concat(f.map(r => [r.it.proNo, r.o.id, mname(r.o.memberId), mem(r.o.memberId).box, cname(r.o.centerId), r.it.category, r.it.name, r.it.shopOrderNo, r.it.tracking, r.it.price, r.it.qty, (r.it.price || 0) * (r.it.qty || 0), r.it.rack || r.o.rack, d10(r.it.arrivedAt), PW.ITEM_STATE[r.it.state], memoOf(r.it)])));
          return;
        }
        const { o, i, it } = find(b); if (!it) return;
        if (act === 'trk') { const r = PW.setItemTracking(o.id, i, val('trk', b), ADM.ME); if (ADM.say(r)) ADM.toast(r.linked ? '저장했습니다. 먼저 와 있던 노데이터와 연결되어 입고 처리했습니다' : '트래킹번호를 저장했습니다'); }
        else if (act === 'shop') { it.shopOrderNo = val('shop', b); PW._.log(o, ADM.ME, '쇼핑몰 오더번호 ' + it.shopOrderNo + ' (' + it.name + ')'); PW.save(); ADM.toast('오더번호를 저장했습니다'); }
        else if (act === 'memo') { if (ADM.say(PW.setItemMemo(o.id, i, val('memo', b), ADM.ME))) ADM.toast('상품 메모를 등록했습니다'); }
        else if (act === 'log') proLog(o, i);
        else if (act === 'photo') { photoPop(it.tracking || it.name, photoRecs(o, it)); }
        else if (act === 'edit') { if (ADM.pop.proEdit) ADM.pop.proEdit(o.id, i); else proEdit(o.id, i); }
      };
      root.onchange = e => {
        const s = e.target.closest('select[data-f=st]'); if (!s) return;
        const { o, i, it } = find(s);
        if (!confirm('선택 상품의 상태를 변경하시겠습니까?')) { ADM.refresh(); return; }
        const r = PW.setItemState(o.id, i, s.value, ADM.ME);
        if (r && r.needRack) { ADM.refresh(); rackAsk(o.id, i, r.why); return; }   // 입고완료는 랙 지정 저장으로(랙을 함께 물음)
        if (r && r.ok) ADM.toast('입고상태를 바꿨습니다'); else { ADM.toast((r && r.why) || '입고상태를 바꾸지 못했습니다', true); ADM.refresh(); }   // 거절이면 까닭을 보이고 select 를 원래 값으로
      };
    }
  });
  /* 랙 없이 입고완료로 바꾸려 할 때: 크기(빈 랙 자동 배정) 또는 랙을 직접 골라 함께 저장 — 공용 PW.setItemState(…, {size | rack}) */
  function rackAsk(orderId, i, why) {
    const o = PW.order(orderId); if (!o) return;
    const direct = PW.rackChoices ? PW.rackChoices({ orderId }) : [];
    const body = ADM.modal('랙지정', `<p class="note">${E(why || '입고완료로 바꾸려면 랙을 지정해야 합니다')}</p><table class="form"><tr><th>주문번호</th><td>${E(o.id)}</td></tr><tr><th>상품번호</th><td>${E((o.items[i] || {}).proNo)} · ${E((o.items[i] || {}).tracking || '')}</td></tr>
      <tr><th>변경랙</th><td><select data-size>${ADM.opts(['소', '중', '대'], '소')}</select></td></tr>
      <tr><th>랙 직접 지정</th><td><select data-direct><option value="">= 크기로 자동 배정</option>${direct.map(r => `<option value="${E(r.code)}">${E(r.code)} (${E(r.size)})</option>`).join('')}</select></td></tr></table>
      <div class="modal__foot"><button class="btn fill" data-save>저장</button><button class="btn gray" data-close>취소</button></div>`, { width: 480 });
    $('[data-save]', body).onclick = () => {
      const dc = $('[data-direct]', body).value, r = PW.setItemState(orderId, i, 'ARRIVED', ADM.ME, dc ? { rack: dc } : { size: $('[data-size]', body).value });
      if (!ADM.say(r)) return; ADM.closeModal(body); ADM.toast('랙 ' + (r.rack || dc || '') + ' 지정 · 입고완료로 바꿨습니다');
    };
  }
  /* 상품 로그 (아름 OrderProLog_S): No / 작업자 / 내용(굵은 제목줄 + 세부줄) / 등록일 */
  function proLog(o, i) {
    const it = o.items[i], key = [it.tracking, it.name].filter(Boolean);
    const logs = (o.log || []).filter(x => key.some(k => String(x.text).indexOf(k) >= 0)).slice().reverse();
    ADM.modal('상품 로그 - 상품번호 : ' + it.proNo, `<table class="list"><thead><tr><th>No</th><th>작업자</th><th>내용</th><th>등록일</th></tr></thead><tbody>${logs.length ? logs.map((x, n) => {
      const ln = String(x.text).split('\n'), head = ln[0], rest = ln.slice(1);
      return `<tr><td>${n + 1}</td><td>${E(x.actor)}</td><td class="l oe-logc"><div class="oe-logh">${E(head)}</div>${rest.length ? `<div>${rest.map(E).join('<br>')}</div>` : ''}</td><td>${E(x.at)}</td></tr>`; }).join('') : '<tr><td colspan="4" class="empty">자료가 없습니다.</td></tr>'}</tbody></table>
      <div class="modal__foot"><button class="btn" data-close>닫 기</button></div>`, { width: 1000 });
  }
  function proEdit(orderId, i) {
    const o = PW.order(orderId), it = o && o.items[i]; if (!it) return;
    const F = [['name', '상품명'], ['nameEn', '영문 상품명'], ['category', '통관품목(분류)'], ['color', '색상'], ['size', '사이즈'], ['qty', '수량', 'number'], ['price', '단가(￥)', 'number'], ['shop', '쇼핑몰'], ['url', '상품 주소']];
    const body = ADM.modal('상품수정 · ' + orderId, `<table class="form">${F.map(f => `<tr><th>${f[1]}</th><td><input type="${f[2] || 'text'}" data-e="${f[0]}" value="${E(it[f[0]])}" style="width:100%"></td></tr>`).join('')}</table>
      <div class="modal__foot"><button class="btn fill lg" data-save>저장</button><button class="btn lg" data-close>닫 기</button></div>`, { width: 560 });
    $('[data-save]', body).onclick = () => {
      const o = PW.order(orderId), it = o && o.items[i]; if (!it) { ADM.toast('상품을 찾을 수 없습니다', true); return; }   // 저장 순간에 다시 찾음(다른 탭 저장으로 옛 객체가 버려졌을 수 있음)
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
  function payState(o, ch) { const st = view(o, ch).state; return st === 'PAID' ? 'PAID' : st === 'WAITBANK' ? 'WAITBANK' : 'UNPAID'; }
  function doneReq(o, ch) { return PW.db.depositReqs.filter(r => r.state === 'DONE' && (r.orderIds || []).indexOf(o.id) >= 0 && ch.paidAt && ch.paidAt >= r.doneAt).sort((a, b) => b.doneAt.localeCompare(a.doneAt))[0]; }
  const view = (o, ch) => PW.chargeView(o, ch) || { total: ch.amount, disc: 0, dep: 0, bank: 0, card: 0, paidDeposit: 0, paidBank: 0, paidCard: 0, waitBank: 0, state: ch.state === 'PAID' ? 'PAID' : 'WAIT', methodText: '', depositor: '' };   // 결제 모양은 공용 PW.chargeView 한 곳
  function payer(o, ch) { return view(o, ch).depositor || ''; }
  const payMethod = (o, ch) => view(o, ch).methodText || '-';
  /* 상품취소로 돌려준 돈(결제 기록의 refunded 합)과 그 뒤 받은 돈 — 공용 PW.payRefunded·PW.payNet */
  const livePays = ch => (PW.livePayments ? PW.livePayments() : PW.db.payments || []).filter(x => x.chargeId === ch.id);
  const refundOf = ch => PW.payRefunded ? livePays(ch).reduce((s, x) => s + PW.payRefunded(x), 0) : 0;
  const netOf = ch => livePays(ch).reduce((s, x) => s + (PW.payNet ? PW.payNet(x) : +x.amount || 0), 0);
  const payNo = (ch) => 'Y41-' + String(ch.created || '').replace(/\D/g, '').slice(0, 12) + String(ch.id).slice(-4).toUpperCase();
  const sameNo = (v, q) => String(v || '').trim().toLowerCase() === String(q || '').trim().toLowerCase();
  function payRows(p) {
    const out = []; let no = 0;
    PW.db.orders.slice().sort((a, b) => a.created.localeCompare(b.created)).forEach(o => (o.charges || []).forEach(ch => { no++; out.push({ o, ch, no: (typeof PW.chargeNo === 'function' && PW.chargeNo(ch)) || no }); }));   // 5차: 화면 줄 번호 대신 공용 번호(비용 건이 지워져도 안 바뀜)
    return out.filter(r => {
      const { o, ch } = r, m = mem(o.memberId), meth = payMethod(o, ch), v = view(o, ch);
      if (p.method && !(p.method == 1 ? v.paidBank > 0 || v.waitBank > 0 : p.method == 2 ? v.paidCard > 0 : v.paidDeposit > 0 && v.paidBank === 0 && v.paidCard === 0)) return false;
      if (p.st && payState(o, ch) !== p.st) return false;
      if (p.type && ch.type !== p.type) return false;
      if (!inRange(ch.created, p) || (p.pno && !(String(r.no) === String(p.pno).trim() || sameNo(ch.id, p.pno) || sameNo(payNo(ch), p.pno))) || !has(o.id, p.ono)) return false;   // 결제번호는 정확히 일치(부분 일치 없음)
      if (p.sv) { const k = p.sk || 'A'; if (!(k === 'A' ? has(m.name, p.sv) : k === 'B' ? has(m.loginId, p.sv) : has(v.paidBank > 0 || v.waitBank > 0 ? (payer(o, ch) || m.name) : '', p.sv))) return false; }
      return true;
    }).sort((a, b) => (payState(a.o, a.ch) === 'UNPAID' ? 1 : 0) - (payState(b.o, b.ch) === 'UNPAID' ? 1 : 0) || b.no - a.no);   // 아름 목록은 결제를 건 건(결제완료·입금대기중)만 — 우리가 보탠 미입금 줄은 맨 끝
  }
  let smsOn = 'N';
  function payRow(r) {
    const { o, ch } = r, st = payState(o, ch), da = `data-o="${E(o.id)}" data-c="${E(ch.id)}"`, m = mem(o.memberId), pd = payer(o, ch), meth = payMethod(o, ch), v = view(o, ch), rf = st === 'PAID' ? refundOf(ch) : 0;
    const stTxt = st === 'PAID' ? '결제완료' : st === 'WAITBANK' ? '<b class="red">입금대기중</b>' : '<b class="muted">미입금</b>';
    const cancelBtn = `<button class="btn red" data-act="cancelpay" ${da}>결제취소</button>`;
    const depOnly = st === 'PAID' && v.paidBank === 0 && v.paidCard === 0;                    // 아름: 결제취소는 예치금 결제 행에만(그 밖의 결제완료 행은 끝에 둠)
    const btns = st === 'PAID' ? (depOnly && (!PW.canCancelPay || PW.canCancelPay(o, ch)) ? cancelBtn : '')   // 9차(s3): 취소할 수 있는 건에만
      : st === 'WAITBANK' ? `<button class="btn" data-act="bank" ${da}>입금확인</button><button class="btn red" data-act="reqno" ${da}>무통장입금 취소</button>`
        : `<button class="btn" data-act="bank" ${da}>입금확인</button>`;
    const more = st === 'UNPAID' ? `<button class="btn green" data-act="dep" ${da}>예치금 결제</button><button class="btn gray" data-act="cancelchg" ${da}>청구취소</button>` : st === 'WAITBANK' ? `<button class="btn gray" data-act="cancelchg" ${da}>청구취소</button>` : '';
    return `<tr class="${st === 'WAITBANK' ? 'oe-wait' : ''}"><td>${r.no}</td><td><b class="blue">${E(m.name)}</b></td><td>${E(d10(ch.created))}</td><td class="r"><b>${ADM.won(v.orig != null ? v.orig : v.total)}</b>${rf ? `<br><small class="red" title="구매 상품취소로 예치금에 돌려준 금액">상품취소 환불 -${ADM.won(rf)}</small><br><small>환불 뒤 <b>${ADM.won(netOf(ch))}</b></small>` : ''}</td>
      <td class="r">예치금 : <b>${ADM.won(v.paidDeposit)}</b><br>쿠폰할인 : <b>${ADM.won(v.discount != null ? v.discount : v.disc)}</b>${ch.pointUsed > 0 ? `<br>포인트 : <b>${ADM.won(ch.pointUsed)}</b>` : ''}</td>
      <td class="r"><b class="oe-or">${ADM.won(st === 'WAITBANK' ? v.waitBank : v.paidBank + v.paidCard)}</b><br>${stTxt}</td>
      <td>${E(meth)}<br><small>${meth === '-' ? '' : E(payNo(ch))}</small></td>
      <td>${E(d10(ch.paidAt || (st === 'WAITBANK' ? v.payDate : '')))}</td>
      <td class="l">주문번호: ${link(o.id)}(${E((o.receiver || {}).nameKo || m.name)}) - ${CT[ch.type]} : ${ADM.won(ch.amount)}</td>
      <td><div class="oe-stack">${st === 'PAID' ? `<span class="oe-line">결제완료${btns}</span>` : btns}${more}<a class="btn gray" href="#/order/view?id=${encodeURIComponent(o.id)}" data-ordlink="${E(o.id)}">상세</a>${st === 'PAID' && !depOnly && (!PW.canCancelPay || PW.canCancelPay(o, ch)) ? cancelBtn : ''}</div></td></tr>`;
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
        ${reqs.length ? `<table class="list"><thead><tr><th>신청일</th><th>회원명</th><th>입금자명</th><th>입금 금액</th><th>입금예정일</th><th>입금 계좌</th><th>걸린 주문</th><th>처리</th></tr></thead><tbody>${reqs.map(r => `<tr class="oe-wait"><td>${E(r.at)}</td><td><b>${E(mname(r.memberId))}</b><br><span class="muted">${E(mem(r.memberId).box)}</span></td><td>${E(r.depositor)}</td><td class="r"><b>${ADM.won(r.amount)}</b></td><td>${E(PW.depositReqView(r).payDate || '-')}</td><td class="l">${E(PW.depositReqView(r).bankText || '-')}</td>
          <td class="l">${(r.orderIds || []).length ? r.orderIds.map(link).join(', ') : '<span class="muted">충전만(주문 없음)</span>'}</td>
          <td><span class="btnrow" style="justify-content:center"><button class="btn" data-act="reqok" data-r="${E(r.id)}">입금 확인</button><button class="btn red" data-act="reqno" data-r="${E(r.id)}">취소</button></span></td></tr>`).join('')}</tbody></table>`
          : '<p class="empty">대기 중인 무통장 입금 신청이 없습니다.</p>'}</div>`;
      return bar + `<div class="tablewrap"><table class="list"><thead><tr><th>No</th><th>회원명</th><th>신청일자</th><th>결제비용</th><th>사용예치금</th><th>무통장금액</th><th>결제수단<br>결제주문번호</th><th>결제일자</th><th>내역</th>
        <th><select data-sms><option value="N" ${smsOn === 'N' ? 'selected' : ''}>SMS 발송안함</option><option value="Y" ${smsOn === 'Y' ? 'selected' : ''}>SMS 회원발송</option></select></th></tr></thead>
        <tbody>${pg.rows.length ? pg.rows.map(payRow).join('') : '<tr><td colspan="10" class="empty">자료가 없습니다.</td></tr>'}</tbody></table></div>${pg.html}` + reqTbl;
    },
    after(p, root) {
      bindSearch(root, 'order/pay');
      root.onchange = e => { if (e.target.matches('[data-sms]')) smsOn = e.target.value; };
      root.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b || b.closest('[data-search]')) return;
        let act = b.dataset.act, o = b.dataset.o && PW.order(b.dataset.o), ch = o && o.charges.filter(c => c.id === b.dataset.c)[0], rq = b.dataset.r ? PW.db.depositReqs.filter(x => x.id === b.dataset.r)[0] : (o && reqOf(o));
        if (act === 'bank' && rq) act = 'reqok';
        if (act === 'reqno' && !b.dataset.r && !rq) return;
        if (act === 'reqok' || act === 'reqno') {
          const r = rq; if (!r) return;
          if (act === 'reqno') {
            if (!confirm('무통장입금 건을 취소하시겠습니까?')) return;
            const c = PW.cancelDeposit(r.id, ADM.ME); if (!c || c.ok === false) { ADM.toast((c && c.why) || '취소하지 못했습니다', true); return; }
            const back = +((PW.db.depositReqs.filter(x => x.id === r.id)[0] || {}).refundedPart) || 0;   // 혼합 결제에서 먼저 쓴 예치금을 돌려준 금액
            ADM.toast('무통장 입금 신청을 취소했습니다' + (back ? ' · 예치금 ' + ADM.won(back) + ' 환급' : '')); return;
          }
          if (!confirm('선택 무통장입금 건을 입금확인하시겠습니까?')) return;
          const hasOrd = (r.orderIds || []).length > 0, amt = r.amount;
          if (PW.confirmDeposit(r.id, ADM.ME, { notify: smsOn === 'Y' })) ADM.toast(hasOrd ? '입금 확인했습니다. 예치금 충전 후 걸린 주문을 결제했습니다' : '입금 확인했습니다. 예치금 ' + ADM.won(amt) + ' 을 충전했습니다');
          else ADM.toast(PW.confirmDeposit.why || '이미 처리된 신청입니다', true);   // 신청 회원과 주문 회원이 다르면 공용이 까닭을 줌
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
            const o2 = PW.order(o.id), c2 = o2 && o2.charges.filter(c => c.id === ch.id)[0];   // 팝업을 연 사이 다른 탭이 저장했을 수 있어 저장 순간에 다시 찾음
            if (!c2) { ADM.toast('비용 건을 찾을 수 없습니다', true); return; }
            const r = PW.pay(o2.id, { method: 'bank', actor: ADM.ME, chargeId: c2.id, depositor: dep, notify: smsOn === 'Y' });
            if (!ADM.say(r)) return; ADM.closeModal(body); ADM.toast('입금확인 처리했습니다');
          };
        } else if (act === 'dep') { if (ADM.say(PW.pay(o.id, { method: 'deposit', actor: ADM.ME, chargeId: ch.id, notify: smsOn === 'Y' }))) ADM.toast('예치금으로 결제했습니다'); }
        else if (act === 'cancelpay') {
          if (!confirm('결제완료 건을 취소하시겠습니까?\n취소하시면 결제내역은 삭제되며, 미입금 건으로 되돌려집니다.\n(받은 돈은 예치금으로 돌려줍니다)')) return;
          const r = PW.cancelPay(o.id, ch.id, ADM.ME); if (!ADM.say(r)) return;
          ADM.toast(r && r.removed ? '결제를 취소하고 예치금으로 돌려줬습니다 (신청취소 주문이라 청구도 함께 취소)' : '결제를 취소하고 예치금으로 돌려줬습니다');
          if (r && r.taxWarn) alert(r.taxWarn);   // 이미 증빙을 발행한 결제
        }
        else if (act === 'cancelchg') { if (confirm('이 청구를 취소하시겠습니까?\n' + CT[ch.type] + ' ' + ADM.won(ch.amount)) && ADM.say(PW.cancelCharge(o.id, ch.id, ADM.ME))) ADM.toast('청구를 취소했습니다'); }
      };
    }
  });
  ADM.topCounts.push({ label: '무통장결제', count: () => waitReqs().length, href: '#/order/pay?st=WAITBANK', unit: '건' });

  /* ================= 3. 노데이터 (order/nodata) ================= */
  const NDST = { 1: '미매칭', 2: '매칭완료', 3: '폐기', 4: '최종완료' };
  const ndState = n => n.state === 'DISCARD' ? 3 : n.state === 'MATCHED' ? (n.finalAt ? 4 : 2) : 1;
  const ndNo = n => n.no;   // 번호는 공용이 매기는 고정 no 칸(지워도 안 바뀜)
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
    id: 'order/nodata', menu: MENU, sub: '노데이터', order: 4, title: '노데이터',
    render(p) {
      const rows = ndRows(p), pg = ADM.paginate(rows, p.page, +p.size || 10), claims = PW.db.nodata.filter(n => n.state === 'OPEN' && n.claim).length;
      const bar = searchBar([
        { k: 'size', label: 'page', type: 'select', opts: SIZES(100), cls: 'w-s' },
        { k: 'from', k2: 'to', label: '일자검색', type: 'range' },
        { k: 'center', label: '센터', type: 'select', opts: [['', '= 전체'], ...PW.db.settings.centers.map(c => [c.id, ccity(c)])] },
        { k: 'box', label: '사서함번호' }, { k: 'rack', label: '랙번호' }, { k: 'trk', label: '트래킹번호' }, { k: 'no', label: '노데이터번호' },
        { k: 'ms', label: '매칭여부', type: 'select', opts: [['', '= 선택'], ...Object.entries(NDST)] }
      ], p, `<select data-del-kind><option value="D1">1년 전 전체 노데이터</option><option value="D2">1년 전 완료된 노데이터</option></select><button class="btn red oe-fillred" data-act="purge">오래된 노데이터 삭제</button><span class="oe-sep"></span><button class="btn fill" data-act="auto">자동 매칭</button><button class="btn pink" data-act="reg">노데이터 등록</button>`,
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
          else if (act === 'unmatch') { if (!confirm('매칭 해제를 하면 매칭된 상품은 모두 입고대기로 변경됩니다.\n해제하시겠습니까?')) return; const r = PW.unmatchNodata(n.id, ADM.ME); if (ADM.say(r)) ADM.toast('매칭을 풀었습니다' + (r && r.ownerBack ? ' · 화물을 원래 주인 ' + mname(r.ownerBack) + ' 님에게 되돌렸습니다' : '')); }
          else if (act === 'final') { if (confirm('최종완료로 넘기시겠습니까?') && ADM.say(PW.finishNodata(n.id, ADM.ME))) ADM.toast('최종완료 처리했습니다'); }
          else if (act === 'photo') { photoPop(n.tracking, ndRecs(n)); }
        }
      };
    }
  });
  /* 신청대로 매칭: 고객이 건 신청(claim)의 회원·주문으로 붙임. 주문이 정해져 있지 않으면 매칭 팝업을 그 회원으로 열음 */
  function ndClaimOk(n) {
    const c = n.claim; if (!c) return;
    if (!c.orderId || !PW.order(c.orderId)) { ndMatch(n.id); return; }
    if (!confirm(`${mname(c.memberId)} 님의 신청대로 주문 ${c.orderId} 에 매칭하고 입고처리하시겠습니까?`)) return;
    const opt = {}, trk = n.tracking, id = n.id;
    for (let k = 0; k < 4; k++) {   // 공용 PW.acceptNodataClaim 이 묻는 것(소유 회원 변경 · 송장 다름)을 차례로 확인
      const r = PW.acceptNodataClaim(id, ADM.ME, opt) || { ok: false, why: '매칭하지 못했습니다' };
      if (r.ok) { ADM.toast('신청대로 매칭했습니다' + (r.ownerChanged ? ' · 화물 소유 회원을 바꿨습니다' : '') + wareSay(r.orderId)); afterMatch(id, trk); return; }
      if (r.otherMember) { if (!confirm(r.why + '\n\n화물의 소유 회원이 ' + r.ownerName + ' 님에서 ' + r.claimName + ' 님으로 바뀝니다.\n소유 회원을 바꿔 연결하시겠습니까?')) return; opt.ownerOk = true; continue; }
      if (r.diffTracking) { if (!confirm(r.why + '\n그래도 입고처리하시겠습니까?')) return; opt.diffOk = true; opt.itemIndex = r.itemIndex; continue; }
      if (r.needItem || r.needOrder) { ADM.toast(r.why); ndMatch(id); return; }   // 붙일 상품을 매칭 팝업에서 고름
      ADM.toast('매칭하지 못했습니다' + (r.why ? ' — ' + r.why : ''), true); return;
    }
  }
  /* 매칭 뒤: 랙 없는 노데이터를 붙이면 상품이 센터도착에서 멈춤 → 랙지정 팝업(저장 = 입고완료)을 이어서 엶 */
  function afterMatch(ndId, trk) {
    const n = ndGet(ndId), o = n && n.orderId && PW.order(n.orderId); if (!o) return;
    const waitRack = o.items.some(it => it.state === 'CENTER' && (it.nodataId === n.id || PW.norm(it.tracking) === PW.norm(trk) || PW.norm(it.ndTracking) === PW.norm(trk)));
    if (waitRack && ADM.pop.rackReg) setTimeout(() => ADM.pop.rackReg(trk), 0);
  }
  function ndAssign(n) {
    const body = ADM.modal('회원지정 · ' + n.tracking, `<table class="form"><tr><th>트래킹번호</th><td class="mono">${E(n.tracking)} (사서함 ${E(n.box || '-')})</td></tr>
      <tr><th>회원</th><td><select data-m style="width:100%">${memberOpts(n.memberId || (n.claim && n.claim.memberId) || (PW.memberByBox(n.box) || {}).id || '', '회원 고르기')}</select></td></tr></table>
      <p class="note">주인 회원만 정해 둡니다. 주문에 붙이려면 [매칭]을 이어서 누르십시오.</p>
      <div class="modal__foot"><button class="btn fill lg" data-ok>지정</button><button class="btn lg" data-close>닫 기</button></div>`, { width: 520 });
    $('[data-ok]', body).onclick = () => { const v = $('[data-m]', body).value; if (!v) { ADM.toast('회원을 골라 주십시오', true); return; } const r = PW.assignNodata(n.id, v); if (r && r.ok === false) { ADM.toast(r.why || '지정하지 못했습니다', true); return; } ADM.closeModal(body); ADM.toast(mname(v) + ' 님으로 지정했습니다' + (r && r.claimCleared ? ' · ' + mname(r.claimMemberId) + ' 님의 신청은 정리했습니다' : '')); };
  }
  /* 노데이터 상품매칭 팝업 (아름 NoData_S): 위 요약 → 후보 상품 표 → [입고처리][닫 기]. 아래에 회원을 바꿔 찾는 칸(우리가 보탬) */
  function ndMatch(id) {
    const n = ndGet(id); if (!n) return;
    const body = ADM.modal('노데이터 상품매칭', '', { width: 1000 });
    let mid = (n.claim && n.claim.memberId) || n.memberId || (PW.memberByBox(n.box) || {}).id || '';
    const canPick = it => ['ARRIVED', 'CENTER', 'ERR'].indexOf(it.state) < 0;   // 이미 도착(입고완료·센터도착)했거나 오류입고인 상품은 후보에서 뺌(공용도 거부)
    const draw = () => {
      const same = PW.findByTracking(n.tracking), cands = [];
      if (same && canPick(same.item) && REOPEN.indexOf(same.order.status) >= 0) cands.push({ o: same.order, it: same.item, i: same.index, tag: '매칭' });
      if (mid) PW.db.orders.filter(o => o.memberId === mid && REOPEN.indexOf(o.status) >= 0 && !PW.isOld(o)).forEach(o => o.items.forEach((it, i) => { if (canPick(it) && !(same && same.item === it)) cands.push({ o, it, i, tag: PW.norm(it.tracking) === PW.norm(n.tracking) ? '매칭' : '미매칭' }); }));
      const other = c => !!n.memberId && c.o.memberId !== n.memberId;   // 화물에 지정된 회원이 아닌 회원의 주문
      cands.sort((a, b) => (other(a) ? 1 : 0) - (other(b) ? 1 : 0));          // 지정 회원 것 먼저
      const newRows = []; if (mid) PW.db.orders.filter(o => o.memberId === mid && REOPEN.indexOf(o.status) >= 0 && !PW.isOld(o)).forEach(o => newRows.push(o));
      body.innerHTML = `<table class="list oe-sumtbl"><thead><tr><th colspan="6" class="oe-sumh">노데이터번호 : ${ndNo(n)}</th></tr><tr><th>이름(사서함)</th><th>트래킹번호</th><th>랙번호</th><th>주문번호</th><th>입고자</th><th>결과</th></tr></thead>
        <tbody><tr><td>${n.memberId || n.box ? E(n.memberId ? mname(n.memberId) : '') + '(' + E(n.box || mem(n.memberId).box || '') + ')' : ''}</td><td>${E(n.tracking)}</td><td>${E(n.rack)}</td><td>${E(n.orderId || '')}</td><td>${E(n.worker)}</td><td>${NDST[ndState(n)]}</td></tr></tbody></table>
        <table class="list"><thead><tr><th><input type="checkbox" data-allp> 상품번호</th><th>매칭정보</th><th>주문번호</th><th>상품이미지</th><th>입고상태<br>진행상태</th><th>트래킹번호<br>랙번호</th><th>상품정보</th></tr></thead><tbody>
        ${cands.length ? cands.map(c => `<tr class="${c.tag === '매칭' ? 'oe-claim' : ''}"><td><label><input type="checkbox" name="pick" value="${E(c.o.id)}|${c.i}"> ${E(c.it.proNo)}</label></td><td>${c.tag}${other(c) ? '<br><b class="red">다른 회원</b>' : ''}</td><td>${link(c.o.id)}</td><td>${thumb(c.it.img)}</td>
          <td>${E(PW.ITEM_STATE[c.it.state])}<br><b>${E(PW.STATUS(c.o.status))}</b></td><td>${E(c.it.tracking || '')}<br>${E(c.it.rack || c.o.rack || '')}</td><td class="l">상품명 : ${E(c.it.name || c.it.nameEn)}<br>색상 / 사이즈 : ${E(c.it.color || '')} / ${E(c.it.size || '')}<br>수량 : ${ADM.num(c.it.qty)}<br>단가 : ${yuan(c.it.price)}</td></tr>`).join('')
          : '<tr><td colspan="7" class="empty">자료가 없습니다.</td></tr>'}</tbody></table>
        <div class="modal__foot"><button class="btn fill" data-ok>입고처리</button><button class="btn" data-close>닫 기</button></div>
        <div class="oe-two" style="margin-top:14px"><b>다른 회원 주문에서 찾기</b><select data-mem style="min-width:300px">${memberOpts(mid, '회원 고르기')}</select>
        ${mid && newRows.length ? `<select data-newrow>${ADM.opts(newRows.map(o => [o.id + '|' + o.items.length, '주문 ' + o.id + ' 에 새 상품 줄로 추가']), '', '(새 상품 줄로 추가할 주문)')}</select>` : ''}</div>`;
      $('[data-mem]', body).onchange = e => { mid = e.target.value; draw(); };
      const nr = $('[data-newrow]', body); if (nr) nr.onchange = () => { if (nr.value) { $$('input[name=pick]', body).forEach(x => (x.checked = false)); } };
      $$('input[name=pick]', body).forEach(x => x.addEventListener('change', () => { if (x.checked && nr) nr.value = ''; }));
      const allp = $('[data-allp]', body); if (allp) allp.onchange = () => { $$('input[name=pick]', body).forEach(y => (y.checked = allp.checked)); if (allp.checked && nr) nr.value = ''; };
      $$('[data-close]', body).forEach(x => (x.onclick = () => ADM.closeModal(body)));
      $('[data-ok]', body).onclick = () => {
        const n = ndGet(id); if (!n) { ADM.toast('노데이터를 찾을 수 없습니다', true); return; }   // 저장 순간에 다시 찾음
        const picks = $$('input[name=pick]:checked', body).map(x => x.value.split('|')), pv = picks.length ? null : nr && nr.value;
        if (!picks.length && !pv) { ADM.toast('입고처리할 상품을 골라 주십시오', true); return; }
        if (pv) picks.push(pv.split('|'));
        const oid = picks[0][0], ixs = picks.map(x => +x[1]), o = PW.order(oid);
        if (!o) { ADM.toast('주문을 찾을 수 없습니다', true); return; }
        if (picks.some(x => x[0] !== oid)) { ADM.toast('한 번에 한 주문의 상품만 붙일 수 있습니다', true); return; }
        const diffTrk = ixs.map(i => o.items[i]).filter(it => it && it.tracking && PW.norm(it.tracking) !== PW.norm(n.tracking));
        if (diffTrk.length && !confirm('상품의 송장번호(' + diffTrk[0].tracking + ')가 이 화물(' + n.tracking + ')과 다릅니다. 그래도 입고처리하시겠습니까?')) return;
        if (!confirm('선택 주문 건을 입고처리 하시겠습니까?')) return;
        // 화물에 지정된 회원과 주문 회원이 다르면 소유 회원을 바꿔 연결할지 따로 확인(기록에 남음)
        const diffOwner = !!n.memberId && o.memberId !== n.memberId;
        if (diffOwner && !confirm(`이 화물은 ${mname(n.memberId)} 님 사서함으로 들어왔습니다.
${mname(o.memberId)} 님 주문 ${oid} 에 붙이면 화물의 소유 회원이 바뀝니다.
소유 회원을 바꿔 연결하시겠습니까?`)) return;
        if (n.state === 'MATCHED' && !ADM.say(PW.unmatchNodata(n.id, ADM.ME))) return;
        if (PW.matchNodata(n.id, oid, ixs, ADM.ME, { force: diffOwner })) { const n2 = ndGet(id); if (n2 && n2.claim) { n2.claim = null; PW.save(); } ADM.closeModal(body); ADM.toast(`${oid} 에 매칭했습니다` + wareSay(oid)); afterMatch(id, n.tracking); } else ADM.toast('매칭하지 못했습니다' + (PW.matchNodata.why ? ' — ' + PW.matchNodata.why : ''), true);
      };
    };
    draw();
  }
  /* 매칭·등록 뒤 알림 글: 그 주문 상품의 지금 입고상태를 그대로 말한다(스캔·매칭만으로는 센터도착, 랙 지정 저장에서 입고완료) */
  const wareSay = oid => { const o = PW.order(oid); return o ? ' (' + PW.wareState(o) + ' · ' + PW.STATUS(o.status) + ')' : ''; };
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
      <tr><th>수량</th><td><input type="number" min="1" step="1" data-r="qty" value="1"></td></tr>
      <tr><th>메모</th><td><input type="text" data-r="memo" style="width:100%"></td></tr></table>
      <p class="note">주문에 있는 송장이면 그 주문에 입고처리되고, 없으면 노데이터(미매칭)로 들어갑니다.</p>
      <div class="modal__foot"><button class="btn fill lg" data-ok>등록</button><button class="btn lg" data-close>닫 기</button></div>`, { width: 560 });
    $('[data-ok]', body).onclick = () => {
      const q = {}; $$('[data-r]', body).forEach(x => (q[x.dataset.r] = x.value.trim()));
      if (!q.tracking) { ADM.toast('트래킹번호를 적어 주십시오', true); return; }
      if (q.tracking.length < 8) { ADM.toast('트래킹번호를 8자 이상 입력하십시오', true); return; }   // 입고스캔(PC·모바일)과 같은 검사
      if (+q.cod < 0 || +q.weight < 0) { ADM.toast('무게·착불비는 0 이상으로 적어 주십시오', true); return; }
      const qty = Math.max(1, Math.floor(+q.qty || 1)); delete q.qty;
      q.worker = ADM.ME; const r = PW.scanInbound(q);
      if (r.kind === 'nodata' && r.nodata) { r.nodata.qty = qty; PW.save(); }   // 수량은 모바일 입고와 같은 qty 칸
      if (r.kind === 'error') { ADM.toast(r.why || '등록하지 못했습니다', true); return; }
      if (r.kind === 'dup') { ADM.toast('이미 입고된 트래킹번호입니다', true); return; }
      ADM.closeModal(body);
      ADM.toast(r.kind === 'order' ? `주문 ${r.order.id} 에 연결했습니다` + wareSay(r.order.id) : r.member ? `노데이터로 등록했습니다 (사서함 회원 ${r.member.name})` : '노데이터로 등록했습니다');
    };
  }

  /* ================= 4. 주문문의 (order/chat) — 아름은 글 한 건이 한 줄 ================= */
  const unreadCount = () => PW.db.chats.filter(c => c.from === 'member' && !c.read).length;
  const askOrders = () => { const last = {}; PW.db.chats.slice().sort((a, b) => a.at.localeCompare(b.at)).forEach(c => (last[c.orderId] = c)); return last; };
  function chatRows(p) {
    const last = askOrders();
    return PW.db.chats.map(c => ({ c, no: c.no })).filter(r => {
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
        if (b.dataset.act === 'open') (ADM.pop.chat || chatPop)(oid);   // 5차: order-pop.js 의 주문문의 팝업(글 편집기)이 있으면 그것으로
        else if (b.dataset.act === 'read') { if (confirm('해당 문의내역을 확인처리 하시겠습니까?')) { const c = PW.db.chats.filter(x => x.id === b.dataset.c)[0]; if (c) { c.read = true; PW.save(); } ADM.toast('확인 처리했습니다'); } }
        else if (b.dataset.act === 'del') { if (confirm('삭제하시겠습니까?')) { PW.deleteChat(b.dataset.c); ADM.toast('삭제했습니다'); } }
      };
    }
  });
  ADM.topCounts.push({ label: '주문문의 문의중', count: unreadCount, href: '#/order/chat?conf=N', unit: '개' });

  /* 대화 팝업 (아름 OrderChatPop_S). 다른 파일이 ADM.pop.chat 을 먼저 만들었으면 그것을 씀 */
  function chatPop(orderId) {
    if (!PW.order(orderId)) { ADM.toast('주문을 찾을 수 없습니다', true); return; }
    const body = ADM.modal('주문문의', '', { width: 1000, onClose: () => ADM.refresh() });   // 닫으면 뒤 목록·위 띠 숫자를 새로
    let draft = '', notify = 'N';
    const draw = () => {
      const o = PW.order(orderId); if (!o) { ADM.closeModal(body); return; }   // 그릴 때마다 다시 찾음
      const m = mem(o.memberId), chats = PW.chats(orderId).slice().sort((a, b) => a.at.localeCompare(b.at)); let day = '';
      const tot = o.items.reduce((s, i) => s + (+i.price || 0) * (+i.qty || 0), 0), qty = o.items.reduce((s, i) => s + (+i.qty || 0), 0), allIn = o.items.length && PW.arrived(o) === o.items.length;
      body.innerHTML = `<table class="list oe-sumtbl"><thead><tr><th colspan="8" class="oe-sumh">주문번호 : ${E(o.id)}</th></tr>
        <tr><th>신청구분<br>출고여부</th><th>배송센터<br>운송방식</th><th>수취인</th><th>트래킹수<br>입고수</th><th>수량<br>총액</th><th>랙번호</th><th>입고상태<br>진행상태</th><th>일자</th></tr></thead>
        <tbody><tr><td><b class="muted">${o.type === 'buy' ? '구매대행' : o.type === 'return' ? '반품' : '배송대행'}</b><br><b class="red">${o.autoPay ? '자동결제' : '수동결제'}</b></td><td><b>${E(cname(o.centerId))}</b><br><b>${E((PW.METHODS[o.methodId] || {}).name || '')}</b></td><td>${E((o.receiver || {}).nameKo || m.name)}</td>
        <td><b>${o.items.length}</b><br><b>${PW.arrived(o)}</b></td><td><b class="red">${ADM.num(qty)} / ${yuan(tot)}</b><br>${usd(tot)}</td><td>${E(o.rack)}</td><td>${allIn ? '입고완료' : PW.arrived(o) ? '입고처리중' : '입고예정'}<br><b>${E(PW.STATUS(o.status))}</b></td><td>${E(o.created)}<br>${E(o.updated)}</td></tr></tbody></table>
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
        draft = ''; $('[data-in]', body).value = ''; PW.markChatsRead(orderId);   // 입력칸을 먼저 비움(저장 알림이 옛 값을 다시 읽지 않게)
        PW.addChat(orderId, 'admin', t, { notify: notify === 'Y' });   // 발송안함 0건 · 발송 1건
        ADM.toast(notify === 'Y' ? '답변을 등록하고 회원 알림함에 알렸습니다' : '답변을 등록했습니다');
      };
    };
    draw();
    PW.on(() => { if (body.isConnected) { const k = $('[data-in]', body); if (k) draft = k.value; draw(); if (ADM.topbar) ADM.topbar(); } });   // 고객이 새 글을 남기거나 저장이 되면 대화만 다시 그림
  }
  ADM.pop.chat = ADM.pop.chat || chatPop;
  ADM.pop.photo = ADM.pop.photo || Object.assign(function (orderId, idx, ndId) {
    const n = ndId && ndGet(ndId), o = PW.order(orderId), it = o && o.items[idx];
    photoPop(n ? n.tracking : it ? it.tracking : orderId, n ? ndRecs(n) : it ? photoRecs(o, it) : []);
  }, { _own: true });
  /* ================= 5. 재고 목록 (아름 StockPro_L) · 재고배송내역 (아름 StockUse_L) =================
     주소는 예전 그대로 #/order/all?state=STOCK_ALL|STOCK_REQ|STOCK_ERR|STOCK_IN|STOCK_READY|STOCK_OUT|STOCK_USE.
     주문전체 화면(order-all.js)이 주문 목록 틀로 그리던 재고 7칸을 여기서 아름 구성(재고번호 한 줄 = 상품 하나)으로 그린다. 상태판은 주문전체가 그린 것을 그대로 받아 쓴다.
     자료는 공용 재고 주문(type 'stock') 한 곳: 재고상태 = 재고 주문 상태, 상품상태 = PW.stockProState, 재고번호 = PW.stockNo */
  const STK = ['STOCK_REQ', 'STOCK_ERR', 'STOCK_IN', 'STOCK_READY', 'STOCK_OUT'];
  const STK_NAME = { STOCK_REQ: '재고신청', STOCK_ERR: '오류입고', STOCK_IN: '입고완료', STOCK_READY: '사용가능', STOCK_OUT: '재고소진' };
  const isStockKey = k => k === 'STOCK_ALL' || k === 'STOCK_USE' || STK.indexOf(k) >= 0;
  const stkNo = (o, i) => (PW.stockNo ? PW.stockNo(o) : o.id) + (o.items.length > 1 ? '-' + (i + 1) : '');   // 한 신청에 상품이 여럿이면 -순번
  const stkQty = it => (it.remain != null ? +it.remain || 0 : +it.qty || 0);                                   // 남은 수량(0 개까지 줄어듦)
  const proStates = () => Object.entries(PW.STOCK_PRO_STATE || { WAIT: '검수전', DONE: '검수완료', OUT: '재고소진' });
  const proStateOf = (o, it) => (PW.stockProState ? PW.stockProState(o, it) : 'WAIT');
  const d16 = s => String(s || '').slice(0, 16);
  const pagerTxt = h => h.replace(/total count (\d+) \/ page (\d+) \/ total (\d+)/, 'total count $1 / $2 Page / $3');
  const centerOpts = () => [['', '= 선택'], ...PW.db.settings.centers.map(c => [c.id, ccity(c)])];
  /* 주문전체가 그린 상태판(31칸)과 그 아랫줄만 떼어 옴 */
  function boardOf(p, render0) {
    try { const t = document.createElement('div'); t.innerHTML = render0(p) || ''; return ['.board', '.ol-oursline'].map(q => { const el = t.querySelector(q); return el ? el.outerHTML : ''; }).join(''); }
    catch (e) { console.error(e); return ''; }
  }
  function stockRows(p) {
    const st = p.state && p.state !== 'STOCK_ALL' ? p.state : '', out = [];
    PW.db.orders.forEach(o => { if (o.type === 'stock') o.items.forEach((it, i) => out.push({ o, it, i })); });
    return out.filter(r => {
      const { o, it, i } = r, m = mem(o.memberId);
      return (!st || o.status === st) && (!p.center || o.centerId === p.center) && (!p.pst || proStateOf(o, it) === p.pst) && inRange(o.created, p)
        && has(stkNo(o, i), p.sno) && hasN(it.tracking, p.trk) && has(m.name, p.mem) && (!p.name || has(it.name, p.name) || has(it.nameEn, p.name)) && hasN(m.box, p.box);
    }).sort((a, b) => String(b.o.created).localeCompare(String(a.o.created)) || a.i - b.i);
  }
  function stockRow(r) {
    const { o, it, i } = r, m = mem(o.memberId), q = stkQty(it), da = `data-o="${E(o.id)}" data-i="${i}"`, ps = proStateOf(o, it), live = STK.indexOf(o.status) >= 0, ph = photoRecs(o, it).length;
    const B = (a, t, c) => `<button class="btn ${c}" data-act="${a}" ${da}>${t}</button>`;
    const many = o.items.length > 1 ? ` title="같은 재고 신청(${E(o.id)})의 상품 ${o.items.length}개가 함께 바뀝니다"` : '';
    const ret = o.status === 'STOCK_ERR' || o.status === 'STOCK_IN';
    return `<tr>
      <td><label><input type="checkbox" class="sk-ck" value="${E(o.id)}"> <b>${E(stkNo(o, i))}</b></label></td>
      <td>${E(cname(o.centerId))}</td><td>${thumb(it.img)}</td>
      <td><span class="muted">${E(m.box)}</span><br><b class="blue">${E(m.name)} (${E(m.box)})</b></td>
      <td>${E(it.category || '')}<br><span class="blue" title="${E(it.name && it.nameEn && it.name !== it.nameEn ? it.name : '')}">${E(it.nameEn || it.name)}</span></td>
      <td><span class="mono">${E(it.tracking || '')}</span>${ph ? '<br>' + B('sphoto', '실사보기', 'sk-g') : ''}</td>
      <td>${E(it.color || '')}<br>${E(it.size || '')}</td>
      <td class="r"><span class="red"><b>${ADM.num(q)} 개</b> * ${yuan(it.price)}</span><br>${yuan(q * (+it.price || 0))}</td>
      <td>${E(it.rack || o.rack || '')}<br><span class="muted">${E(it.prevRack || '')}</span></td>
      <td>${E(d16(o.created))}<br>${E(d16(o.updated))}</td>
      <td class="sk-cell"><div class="sk-line"><span>${E(STK_NAME[o.status] || stLabel(o))}</span>${live ? `<select data-sst ${da}${many}>${ADM.opts(STK.map(c => [c, STK_NAME[c]]), o.status)}</select>` : ''}</div>
        <div class="sk-line">${B('sedit', '상품수정', 'sk-b')}${B('snew', '새상품등록', 'sk-b')}</div><div class="sk-line">${B('sdel', '상품삭제', 'sk-r')}</div>
        ${ret ? `<div class="sk-line">반품 수량 <input type="number" min="0" max="${q}" class="sk-qty" data-rq ${da}> 개 ${B('sret', '반품신청', 'sk-r')}</div>` : ''}
        ${o.status === 'STOCK_READY' ? `<div class="sk-line">${B('sship', '재고 배송신청', 'fill')}</div>` : ''}</td>
      <td class="sk-cell"><div class="sk-line"><span>${E((PW.STOCK_PRO_STATE || {})[ps] || '')}</span>${live ? `<select data-pst ${da}>${ADM.opts(proStates(), ps)}</select>` : ''}</div>
        <div class="sk-line">${B('slog', '변경로그', 'sk-g')}${B('suse', '신청내역', 'sk-g')}</div></td></tr>`;
  }
  function stockRender(p, render0) {
    const rows = stockRows(p), pg = ADM.paginate(rows, p.page, +p.size || 20), cur = p.state !== 'STOCK_ALL' ? p.state : '';
    const F = [
      { k: 'size', label: 'page', type: 'select', opts: SIZES(100), cls: 'w-s', dv: '20' },
      { k: 'center', label: '센터', type: 'select', opts: centerOpts() },
      { k: 'state', label: '재고상태', type: 'select', opts: [['STOCK_ALL', '= 선택'], ...STK.map(c => [c, STK_NAME[c]])] },
      { k: 'pst', label: '상품상태', type: 'select', opts: [['', '= 선택'], ...proStates()] },
      { k: 'from', k2: 'to', label: '일자검색', type: 'range' },
      { k: 'sno', label: '재고번호' }, { k: 'trk', label: '트래킹번호' }, { k: 'mem', label: '회원명' }, { k: 'name', label: '상품명' }, { k: 'box', label: '사서함' }];
    return boardOf(p, render0) + `<div class="search" data-ssearch>${F.map(f => fieldHtml(f, p)).join('')}<button class="btn fill" data-act="ssearch">검색</button></div>
      <div class="tablewrap"><table class="list sk-list"><thead><tr><th><label><input type="checkbox" data-sall> 재고번호</label></th><th>센터</th><th>상품이미지</th><th>사서함<br>회원명</th><th>통관품목<br>상품명</th><th>Tracking Number</th><th>색상<br>사이즈</th><th>수량*단가<br>총액</th><th>랙번호<br>이전 랙번호</th><th>등록일<br>수정일</th><th>재고상태</th><th>상품상태</th></tr></thead>
      <tbody>${pg.rows.length ? pg.rows.map(stockRow).join('') : '<tr><td colspan="12" class="empty">자료가 없습니다.</td></tr>'}</tbody></table></div>
      <div class="sk-foot"><span class="btnrow"><select data-sbulk>${ADM.opts(STK.filter(c => c !== cur).map(c => [c, STK_NAME[c]]), '', '= 상태변경')}</select><button class="btn sk-b" data-act="sbulk">상태변경</button></span>${pagerTxt(pg.html)}</div>`;
  }
  /* 재고상태 옮기기: 공용 전이 검사(PW.checkStockMove — 입고 안 된 재고는 입고완료·사용가능 거부) 뒤 PW.setStatus. 아름은 5개 상태 어디로든 옮길 수 있어 전이표 밖은 까닭을 붙여 옮김 */
  function stockMove(o, to) {
    if (o.status === to) return { ok: false, why: '기존과 같은 상태로 변경이 불가합니다.' };
    const ck = PW.checkStockMove ? PW.checkStockMove(o, to) : { ok: true }; if (!ck.ok) return ck;
    return PW.setStatus(o.id, to, ADM.ME, PW.canMove && PW.canMove(o, to) ? {} : { force: true, memo: '재고 목록에서 재고상태 변경' }) || { ok: false, why: '정상적으로 저장되지 않았습니다.' };
  }
  function searchGo(root, id, sel, keep) {
    const v = Object.assign({}, keep); $$(sel + ' [data-q]', root).forEach(x => { if (x.value !== '') v[x.dataset.q] = x.value; }); if (v.size === '20') delete v.size; ADM.go(id, v);
  }
  function boardBind(p, root, id) {
    root.oninput = null;
    const fold = $('[data-act="foldBoard"]', root); if (fold) fold.onclick = e => { e.stopPropagation(); ADM.go(id, Object.assign({}, p, { bd: p.bd === '0' ? '' : '0' })); };
  }
  function stockAfter(p, root, id) {
    boardBind(p, root, id);
    const find = el => { const o = PW.order(el.dataset.o); return { o, i: +el.dataset.i, it: o && o.items[+el.dataset.i] }; };
    root.onkeydown = e => { if (e.key === 'Enter' && e.target.matches('[data-ssearch] input')) searchGo(root, id, '[data-ssearch]', { bd: p.bd }); };
    root.onclick = e => {
      const c = e.target.closest('[data-clr]'); if (c) { const x = c.previousElementSibling; if (x) x.value = ''; return; }
      const all = e.target.closest('[data-sall]'); if (all) { $$('.sk-ck', root).forEach(x => (x.checked = all.checked)); return; }
      const b = e.target.closest('[data-act]'); if (!b) return;
      const act = b.dataset.act;
      if (act === 'ssearch') return searchGo(root, id, '[data-ssearch]', { bd: p.bd });
      if (act === 'sbulk') {
        const ids = $$('.sk-ck:checked', root).map(x => x.value).filter((v, k, a) => a.indexOf(v) === k), to = $('[data-sbulk]', root).value;
        if (!ids.length) return alert('변경할 재고번호를 선택하십시오.');
        if (!to) return alert('변경할 재고상태를 선택하십시오.');
        if (!confirm('선택 재고 건을 이동시키시겠습니까?')) return;
        let done = 0; const fails = [];
        ids.forEach(x => { const o = PW.order(x), r = o ? stockMove(o, to) : { ok: false, why: '존재하지 않는 재고 정보가 있습니다.' }; if (r && r.ok) done++; else fails.push((o ? PW.stockNo(o) + ' ' : '') + ((r && r.why) || '')); });
        ADM.toast(`재고 ${done}건을 ${STK_NAME[to]}(으)로 옮겼습니다` + (fails.length ? ` · 못 옮김 ${fails.length}건: ${fails[0]}` : ''), !done); if (fails.length) ADM.refresh();
        return;
      }
      if (!b.dataset.o) return;
      const { o, i, it } = find(b); if (!it) { ADM.toast('해당 재고 주문 정보가 존재하지 않습니다.', true); return; }
      if (act === 'sedit') stockEdit(o.id, i, false);
      else if (act === 'snew') stockEdit(o.id, i, true);
      else if (act === 'sdel') { if (!confirm('선택 상품을 삭제시키시겠습니까?')) return; const r = PW.deleteStock(o.id, i, ADM.ME); if (r && r.ok) ADM.toast('재고 상품을 삭제했습니다'); else ADM.toast('삭제할 수 없는 재고입니다.' + (r && r.why ? ' (' + r.why + ')' : ''), true); }
      else if (act === 'sret') stockReturn(o, i, ($(`[data-rq][data-o="${o.id}"][data-i="${i}"]`, root) || {}).value);
      else if (act === 'sship') { if (ADM.pop.stockShip) ADM.pop.stockShip(o.id); }
      else if (act === 'slog') stockLog(o, i);
      else if (act === 'suse') stockUsePop(o, i);
      else if (act === 'sphoto') photoPop(it.tracking || it.name, photoRecs(o, it));
    };
    root.onchange = e => {
      const s = e.target.closest('select[data-sst]'), q = e.target.closest('select[data-pst]'); if (!s && !q) return;
      const { o, i, it } = find(s || q); if (!it) { alert('해당 재고 주문 정보가 존재하지 않습니다.'); ADM.refresh(); return; }
      if (s) {
        if (!confirm('해당 재고 건을 이동시키시겠습니까?')) { ADM.refresh(); return; }
        const r = stockMove(o, s.value);
        if (r && r.ok) ADM.toast(`${PW.stockNo(o)} 재고상태를 ${STK_NAME[s.value]}(으)로 바꿨습니다`); else { ADM.toast((r && r.why) || '정상적으로 저장되지 않았습니다.', true); ADM.refresh(); }
      } else {
        if (!confirm('선택 상품의 상태를 변경하시겠습니까?')) { ADM.refresh(); return; }
        if (q.value === proStateOf(o, it)) { alert('기존과 같은 상태로 변경이 불가합니다.'); return; }
        const r = PW.setStockProState(o.id, i, q.value, ADM.ME);
        if (r && r.ok) ADM.toast('상품상태를 바꿨습니다'); else { ADM.toast((r && r.why) || '정상적으로 저장되지 않았습니다.', true); ADM.refresh(); }
      }
    };
  }
  /* 재고상품 수정 · 재고상품 추가 (아름 StockPro_W kind PM / PP). 추가는 같은 회원·센터의 새 재고 신청(새 재고번호)으로 만든다 — 공용 PW.requestStock */
  function stockEdit(orderId, i, isNew) {
    const o = PW.order(orderId), it = o && o.items[i]; if (!it) return;
    const early = o.status === 'STOCK_REQ' && it.state === 'WAIT', v = k => E(it[k] == null ? '' : it[k]);
    const cats = (PW.db.settings.categories || PW.CATEGORIES || []).map(c => (typeof c === 'string' ? c : c.name)).filter(Boolean);
    const lockQ = !isNew && !early;
    const body = ADM.modal(isNew ? '재고상품 추가' : '재고상품 수정', `<div class="sk-edit"><div class="sk-editimg"><span data-imgbox>${thumb(it.img)}</span><label class="btn green">이미지등록<input type="file" accept="image/*" data-imgfile hidden></label><input type="text" data-e="img" value="${v('img')}" placeholder="이미지 URL" title="아름에는 없는 칸: 사진 주소를 직접 넣을 때"></div>
      <table class="form"><tr><th>트래킹번호</th><td><input type="text" data-e="tracking" value="${isNew ? '' : v('tracking')}" ${isNew || early ? '' : 'readonly class="sk-ro"'}></td><th>주문사이트</th><td><input type="text" data-e="shop" value="${v('shop')}"></td><th>오더번호</th><td><input type="text" data-e="shopOrderNo" value="${v('shopOrderNo')}" placeholder="쇼핑몰 오더번호"></td></tr>
      <tr><th>통관품목</th><td colspan="5"><input type="text" data-catq placeholder="통관품목 검색" style="width:30%"> <select data-e="category" style="width:40%"><option value="">= 선택</option>${(cats.indexOf(it.category) < 0 && it.category ? [it.category] : []).concat(cats).map(c => `<option value="${E(c)}" ${c === it.category ? 'selected' : ''} data-noi18n>${E(c)}</option>`).join('')}</select></td></tr>
      <tr><th>상품명</th><td colspan="5"><input type="text" data-e="nameEn" value="${v('nameEn')}" placeholder="영문 상품명" style="width:90%"></td></tr>
      <tr><th>색상</th><td><input type="text" data-e="color" value="${v('color')}"></td><th>사이즈</th><td><input type="text" data-e="size" value="${v('size')}"></td><th>입고상태</th><td>${isNew ? '' : E(PW.ITEM_STATE[it.state] || '')}</td></tr>
      <tr><th>수량 / 단가</th><td><input type="number" min="1" data-e="qty" value="${v('qty')}" style="width:70px" ${lockQ ? 'readonly class="sk-ro"' : ''}> 개 / ￥<input type="number" min="0" step="0.01" data-e="price" value="${v('price')}" style="width:90px" ${lockQ ? 'readonly class="sk-ro"' : ''}></td><th>상품URL</th><td colspan="3"><input type="text" data-e="url" value="${v('url')}" placeholder="상품 URL" style="width:95%"></td></tr>
      <tr><th>상품명(한글)</th><td colspan="3"><input type="text" data-e="name" value="${v('name')}" style="width:95%"></td><th>바코드번호</th><td><input type="text" data-e="barcode" value="${v('barcode')}"></td></tr></table></div>
      <div class="modal__foot"><button class="btn fill" data-save>저 장</button><button class="btn" data-close>닫 기</button></div>`, { width: 1200 });
    /* 통관품목 검색: 적은 글이 들어간 품목만 목록에 남김(지금 고른 값은 그대로) */
    $('[data-catq]', body).oninput = e => { const q = e.target.value.trim().toLowerCase(), sel = $('[data-e="category"]', body); let first = null; $$('option', sel).forEach(op => { if (!op.value) return; const hit = !q || op.value.toLowerCase().indexOf(q) >= 0; op.hidden = !hit; op.disabled = !hit; if (hit && !first) first = op; }); if (q && first && (sel.selectedOptions[0] || {}).disabled) sel.value = first.value; };
    /* 이미지등록: 고른 사진을 긴 변 640px 로 줄여 상품 사진으로 */
    $('[data-imgfile]', body).onchange = e => { const f = e.target.files[0]; if (!f) return; if (!/^image\//.test(f.type)) { alert('이미지 파일만 등록할 수 있습니다.'); return; }
      const img = new Image(), url = URL.createObjectURL(f); img.onload = () => { const k = Math.min(1, 640 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        const d = c.toDataURL('image/jpeg', .7); $('[data-e="img"]', body).value = d; $('[data-imgbox]', body).innerHTML = thumb(d); }; img.onerror = () => alert('이미지를 읽지 못했습니다.'); img.src = url; };
    $('[data-save]', body).onclick = () => {
      const o2 = PW.order(orderId), it2 = o2 && o2.items[i]; if (!it2) { alert('존재하지 않는 재고 상품입니다.'); return; }
      const f = {}; $$('[data-e]', body).forEach(x => (f[x.dataset.e] = x.value.trim()));
      const bad = (msg, k) => { alert(msg); const el = $(`[data-e="${k}"]`, body); if (el) el.focus(); };
      if (isNew && !f.tracking) return bad('트래킹번호를 입력하십시오.', 'tracking');
      if (!f.nameEn && !f.name) return bad('상품명을 입력하십시오(영문을 입력해주십시오)', 'nameEn');
      if ((isNew || early) && !(+f.qty >= 1)) return bad('수량을 입력하십시오(최소 수량은 1입니다)', 'qty');
      if (isNew && PW.norm(f.tracking) === PW.norm(it2.tracking)) return bad('상품 추가 시 다른 트래킹번호를 입력하십시오.', 'tracking');
      if (!confirm('저장하시겠습니까?')) return;
      if (isNew) {
        if (PW.findByTracking(f.tracking)) return bad('상품 추가 시 다른 트래킹번호를 입력하십시오.', 'tracking');
        const r = PW.requestStock({ memberId: o2.memberId, centerId: o2.centerId, methodId: o2.methodId, actor: ADM.ME, items: [{ name: f.name || f.nameEn, nameEn: f.nameEn, barcode: f.barcode, qty: +f.qty, price: +f.price || 0, tracking: f.tracking, carrier: it2.carrier || '', category: f.category, color: f.color, size: f.size, img: f.img, shop: f.shop, shopOrderNo: f.shopOrderNo, url: f.url }] });
        if (!ADM.say(r)) return; ADM.closeModal(body); ADM.toast('재고 상품을 추가했습니다 (재고번호 ' + (r.stockNo || r.id) + ')'); return;
      }
      const patch = { name: f.name || f.nameEn, nameEn: f.nameEn, barcode: f.barcode, category: f.category, color: f.color, size: f.size, img: f.img };
      if (early) { patch.tracking = f.tracking; patch.qty = +f.qty; patch.price = +f.price || 0; }
      const r = PW.updateStock(orderId, i, patch, ADM.ME); if (!ADM.say(r)) return;
      const ex = {}; ['shop', 'shopOrderNo', 'url'].forEach(k => { if (String(it2[k] == null ? '' : it2[k]) !== f[k]) ex[k] = f[k]; });   // 주문사이트·오더번호·상품URL 은 공용 상품 수정으로
      if (Object.keys(ex).length) { const r2 = PW.updateItem(orderId, i, ex, ADM.ME); if (r2 && r2.ok === false) { ADM.toast('주문사이트·오더번호·상품URL 을 저장하지 못했습니다: ' + r2.why, true); return; } }
      ADM.closeModal(body); ADM.toast('재고 상품을 수정했습니다');
    };
  }
  /* 재고 로그 (아름 StockProLog_S): No / 작업자 / 내용 / 등록일 — 맨 위가 1번(최신) */
  function stockLog(o, i) {
    const it = o.items[i], src = o.items.length > 1 ? (it.log || []) : (o.log || []), logs = src.slice().reverse();
    ADM.modal('재고 로그 - ' + stkNo(o, i), `<table class="list"><thead><tr><th>No</th><th>작업자</th><th>내용</th><th>등록일</th></tr></thead><tbody>
      ${logs.length ? logs.map((x, n) => `<tr><td>${n + 1}</td><td>${E(x.actor)}</td><td class="l">${String(x.text || '').split('\n').map(E).join('<br>')}</td><td>${E(d16(x.at))}</td></tr>`).join('') : '<tr><td colspan="4" class="empty">자료가 없습니다.</td></tr>'}</tbody></table>
      <div class="modal__foot"><button class="btn" data-close>닫 기</button></div>`, { width: 1000 });
  }
  /* 이 재고(재고 주문 · 줄)를 쓴 신청: 재고 배송 신청과 신청서의 재고 불러오기 줄, 재고에서 넘어간 반품 */
  function stockUseRows(stockId, idx) {
    const out = [];
    PW.db.orders.forEach(x => { if (x.type === 'stock') return; (x.items || []).forEach((it, k) => {
      const sid = it.stockOrderId || (x.type === 'return' && it.srcOrderId && isStockId(it.srcOrderId) ? it.srcOrderId : '');
      if (!sid || (stockId && sid !== stockId) || (idx != null && it.stockOrderId && +it.stockIdx !== idx)) return;
      out.push({ o: x, it, k, stockId: sid });
    }); });
    return out;
  }
  const isStockId = id => { const s = PW.order(id) || (PW.db.deleted || []).filter(x => x.id === id)[0]; return !!s && s.type === 'stock'; };
  const stockNoOf = r => { const s = PW.order(r.stockId) || (PW.db.deleted || []).filter(x => x.id === r.stockId)[0]; return s ? (s.stockNo || s.id) + (s.items.length > 1 && r.it.stockIdx != null ? '-' + (+r.it.stockIdx + 1) : '') : r.stockId; };
  const wareOf = o => (PW.wareState ? PW.wareState(o) : '');
  function stockUsePop(o, i) {
    const rows = stockUseRows(o.id, i).sort((a, b) => String(b.o.created).localeCompare(String(a.o.created)));
    ADM.modal('재고 신청 내역 - ' + stkNo(o, i), `<table class="list"><thead><tr><th>주문번호</th><th>수량</th><th>주문상태</th><th>입고상태</th><th>사용일</th></tr></thead><tbody>
      ${rows.length ? rows.map(r => `<tr><td>${link(r.o.id)}${r.o.type === 'return' ? ' <span class="tag bad" title="재고에서 반품으로 넘긴 수량">반품</span>' : ''}</td><td>${ADM.num(r.it.qty)}</td><td>${E(stLabel(r.o))}</td><td>${E(wareOf(r.o))}</td><td>${E(d16(r.o.created))}</td></tr>`).join('') : '<tr><td colspan="5" class="empty">자료가 없습니다.</td></tr>'}</tbody></table>
      <div class="modal__foot"><button class="btn" data-close>닫 기</button></div>`, { width: 1000 });
  }
  /* 재고 반품신청 (아름 fnStockReturn_M): 수량 검사 → 확인 → 반품신청 목록으로. 우리 반품 주문은 사유·반품처가 꼭 있어야 해 그 칸을 이어서 받는다 */
  function stockReturn(o, i, raw) {
    const it = o.items[i], max = stkQty(it), n = Math.floor(+raw || 0);
    if (!String(raw || '').trim() || !(n > 0)) { alert('반품수량을 입력하십시오.'); return; }
    if (n > max) { alert('반품할 수량이 현재 재고수량 보다 큽니다.'); return; }
    if (o.status !== 'STOCK_ERR' && o.status !== 'STOCK_IN') { alert('반품신청할 수 없는 재고상태 입니다.'); return; }
    const partial = n < max;
    if (partial && !PW.returnFromStock) { alert('반품할 수량이 현재 재고수량(' + max + '개)과 다릅니다.\n지금은 남은 수량 전부(' + max + '개)만 반품으로 넘길 수 있습니다.'); return; }
    if (!confirm('입력한 수량 만큼 재고를 반품으로 이동하시겠습니까?')) return;
    const body = ADM.modal('재고 반품신청 - ' + stkNo(o, i) + ' (' + n + '개)', `<table class="form">
      <tr><th>반품방법</th><td><select data-k="way">${ADM.opts(PW.RETURN_WAYS || [], (PW.RETURN_WAYS || [])[3])}</select></td></tr>
      <tr><th>반품 사유 *</th><td><input type="text" data-k="reason" style="width:100%" value="${E(it.errReason || '')}"></td></tr>
      <tr><th>반품처 이름 *</th><td><input type="text" data-k="rname" style="width:100%"></td></tr><tr><th>연락처 *</th><td><input type="text" data-k="rphone" style="width:100%"></td></tr>
      <tr><th>우편번호</th><td><input type="text" data-k="rzip" style="width:120px"></td></tr><tr><th>주소 *</th><td><input type="text" data-k="raddr" style="width:100%"></td></tr></table>
      <p class="note">* 표시는 꼭 적어야 합니다. 저장하면 반품신청 목록에 반품 주문이 생기고 ${partial ? '이 재고는 남은 수량 ' + (max - n) + '개로 줄어듭니다.' : '이 재고는 재고 목록에서 빠집니다.'}</p>
      <div class="modal__foot"><button class="btn fill" data-save>반품신청</button><button class="btn" data-close>닫 기</button></div>`, { width: 560 });
    $('[data-save]', body).onclick = () => {
      const g = k => $(`[data-k="${k}"]`, body).value.trim(), miss = [['reason', '반품 사유'], ['rname', '반품처 이름'], ['rphone', '연락처'], ['raddr', '주소']].filter(x => !g(x[0])).map(x => x[1]);
      if (miss.length) { ADM.toast(miss.join('·') + ' 을(를) 적어 주십시오', true); return; }
      const info = { way: g('way'), reason: g('reason'), receiver: { name: g('rname'), phone: g('rphone'), zip: g('rzip'), addr: g('raddr') } };
      const r = partial ? PW.returnFromStock(o.id, i, n, info, ADM.ME) : PW.requestReturn(o.id, [i], info, ADM.ME);
      if (!ADM.say(r)) return;
      const ro = PW.order(r.id), ri = ro && ro.items[0];
      if (!partial && ri && +ri.qty !== n && PW.updateItem) PW.updateItem(r.id, 0, { qty: n }, ADM.ME);   // 이미 일부를 쓴 재고: 반품 주문 수량을 남은 수량으로 맞춤
      ADM.closeModal(body); ADM.toast('반품 주문 ' + r.id + ' 을 만들었습니다' + (partial && r.remain != null ? ' · 재고 남은 수량 ' + r.remain + '개' : '')); ADM.go('order/all', { state: 'RET_REQ' });
    };
  }

  /* ---------- 재고배송내역 (아름 StockUse_L): 한 줄 = 주문 × 재고번호. 처리 단추·체크박스·일괄 줄 없음 ---------- */
  const KIND = { delivery: '배송대행', buy: '구매대행', return: '반품대행', mall: '쇼핑몰' };
  const methodNm = id => String((PW.METHODS[id] || {}).name || id || '').replace(/^LCL\s+해운$/, 'LCL해운');
  const canCancelShip = o => !!o.stockOrderId && o.type !== 'stock' && ['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'PACK', 'NOT_ARRIVED', 'PAY_WAIT'].indexOf(o.status) >= 0 && !(o.charges || []).some(c => c.state === 'PAID' || c.paidPart > 0);
  function useRows(p) {
    return stockUseRows().filter(r => {
      const o = r.o, it = r.it, m = mem(o.memberId), rc = o.receiver || {};
      return (!p.center || o.centerId === p.center) && (!p.type || (o.type || 'delivery') === p.type) && (!p.method || o.methodId === p.method) && (!p.ap || (p.ap === 'Y') === !!o.autoPay) && inRange(o.created, p)
        && (!p.ware || wareOf(o) === p.ware) && has(m.name, p.mem) && hasN(m.box, p.box) && has(rc.nameKo, p.rcv) && (!p.trk || hasN(it.srcTracking, p.trk) || hasN(it.tracking, p.trk)) && has(o.id, p.ono) && hasN(o.krTracking, p.ivc);
    }).sort((a, b) => String(b.o.created).localeCompare(String(a.o.created)) || b.o.id.localeCompare(a.o.id) || a.k - b.k);
  }
  function useRow(r) {
    const o = r.o, it = r.it, m = mem(o.memberId), w = wareOf(o), tot = (+it.qty || 0) * (+it.price || 0);
    return `<tr><td>${link(o.id)}<div class="sk-line"><a class="btn sk-k" href="#/order/view?id=${encodeURIComponent(o.id)}" data-ordlink="${E(o.id)}">주문보기</a></div></td>
      <td><b>${E(stockNoOf(r))}</b></td><td>${thumb(it.img)}</td>
      <td><b class="muted">${E(KIND[o.type || 'delivery'] || '')}</b><br><b>${E(methodNm(o.methodId))}</b></td>
      <td><b class="blue">${E(m.name)} (${E(m.box)})</b><br>${E((o.receiver || {}).nameKo || '')}</td>
      <td>${E(it.color || '')} / ${E(it.size || '')}</td>
      <td class="r"><b class="red">${ADM.num(it.qty)} / ${yuan(tot)}</b></td>
      <td><b>${E(o.krTracking || '')}</b><br><span class="muted">${E(d10(o.shippedAt))}</span><br>${E(o.rack || '')}</td>
      <td><span class="${w === '입고완료' ? 'blue' : ''}">${E(w)}</span><br><b>${E(stLabel(o))}</b></td>
      <td>${E(d16(o.created))}<br>${E(d16(o.updated))}</td>
      <td>${canCancelShip(o) && r.k === 0 ? `<button class="btn sk-r" data-act="ucancel" data-o="${E(o.id)}" title="재고에서 만든 배송 신청을 취소하고 재고 수량을 되돌립니다">신청취소</button>` : ''}</td></tr>`;
  }
  function useRender(p, render0) {
    const rows = useRows(p), pg = ADM.paginate(rows, p.page, +p.size || 20), T = PW.STATUS_TABLE || {};
    const states = [['STOCK_USE', '재고배송내역'], ...Object.keys(T).map(c => [c, (T[c].group ? '[' + T[c].group + '] ' : '') + (PW.statusLabel ? PW.statusLabel(c) : PW.STATUS(c))])];
    const F = [
      { k: 'size', label: 'page', type: 'select', opts: SIZES(100), cls: 'w-s', dv: '20' },
      { k: 'center', label: '센터', type: 'select', opts: centerOpts() },
      { k: 'state', label: '주문상태', type: 'select', opts: states },
      { k: 'type', label: '신청구분', type: 'select', opts: [['', '= 선택'], ...Object.entries(KIND)] },
      { k: 'method', label: '운송방식', type: 'select', opts: [['', '= 선택'], ...Object.keys(PW.METHODS).map(k => [k, methodNm(k)])] },
      { k: 'ap', label: '서비스구분', type: 'select', opts: [['', '= 선택'], ['Y', '자동결제'], ['N', '수동결제']] },
      { k: 'from', k2: 'to', label: '일자검색', type: 'range' },
      { k: 'ware', label: '입고상태', type: 'select', opts: [['', '= 선택'], '입고예정', '부분입고', '입고완료'] },
      { k: 'mem', label: '회원명' }, { k: 'box', label: '사서함' }, { k: 'rcv', label: '수취인' }, { k: 'trk', label: '트래킹번호' }, { k: 'ono', label: '주문번호' }, { k: 'ivc', label: '운송장번호' }];
    return boardOf(p, render0) + `<div class="search" data-usearch>${F.map(f => fieldHtml(f, p)).join('')}<button class="btn fill" data-act="usearch">검색</button></div>
      <div class="tablewrap"><table class="list sk-list"><thead><tr><th>주문번호</th><th>재고번호</th><th>대표이미지</th><th>신청구분<br>운송방식</th><th>회원명<br>수취인</th><th>색상<br>사이즈</th><th>수량<br>총액</th><th>운송장번호<br>출고일자<br>랙번호</th><th>입고상태<br>주문상태</th><th>등록일<br>수정일</th><th>-</th></tr></thead>
      <tbody>${pg.rows.length ? pg.rows.map(useRow).join('') : '<tr><td colspan="11" class="empty">자료가 없습니다.</td></tr>'}</tbody></table></div>
      <div class="sk-foot"><span></span>${pagerTxt(pg.html)}</div>`;
  }
  function useAfter(p, root, id) {
    boardBind(p, root, id); root.onchange = null;
    root.onkeydown = e => { if (e.key === 'Enter' && e.target.matches('[data-usearch] input')) searchGo(root, id, '[data-usearch]', { bd: p.bd }); };
    root.onclick = e => {
      const c = e.target.closest('[data-clr]'); if (c) { const x = c.previousElementSibling; if (x) x.value = ''; return; }
      const b = e.target.closest('[data-act]'); if (!b) return;
      if (b.dataset.act === 'usearch') return searchGo(root, id, '[data-usearch]', { bd: p.bd });
      if (b.dataset.act === 'ucancel') {
        const o = PW.order(b.dataset.o); if (!o) return;
        if (!confirm('주문 ' + o.id + ' 의 재고 배송 신청을 취소하시겠습니까?\n주문은 신청취소로 가고 재고 수량이 되돌아갑니다.')) return;
        const r = PW.cancelStockShip(o.id, ADM.ME); if (!ADM.say(r)) return;
        ADM.toast('재고 배송 신청을 취소했습니다' + ((r.restored || []).length ? ' · 재고 ' + r.restored.reduce((s, x) => s + (+x.qty || 0), 0) + '개 되돌림' : ''));
      }
    };
  }
  /* 주문전체 화면(주소 그대로)에 재고 7칸만 끼워 넣음 */
  ['order/all', 'orders'].forEach(id => {
    const scr = ADM.screens[id]; if (!scr || scr._stock) return;
    const r0 = scr.render, a0 = scr.after;
    scr.render = p => (p.state === 'STOCK_USE' ? useRender(p, r0) : isStockKey(p.state) ? stockRender(p, r0) : r0(p));
    scr.after = (p, root) => (p.state === 'STOCK_USE' ? useAfter(p, root, id) : isStockKey(p.state) ? stockAfter(p, root, id) : a0 && a0(p, root));
    scr._stock = true;
  });
  ADM.pop.stockEdit = ADM.pop.stockEdit || stockEdit; ADM.pop.stockLog = ADM.pop.stockLog || ((id, i) => { const o = PW.order(id); if (o) stockLog(o, +i || 0); }); ADM.pop.stockUse = ADM.pop.stockUse || ((id, i) => { const o = PW.order(id); if (o) stockUsePop(o, +i || 0); });
})();
