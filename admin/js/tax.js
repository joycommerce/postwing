/* 포스트윙 관리자 화면 — 회원관리 > 세무정산 (아름에 없는 화면이라 작은 메뉴 맨 끝)
   네오티 「계산서발급」(계산서발급관리·현금영수증발급관리, 발급여부 변경, 엑셀·국세청 업로드용 양식)에 해당.
   결제 건(취소 제외)마다 공급가액·부가세를 나누고, 세금계산서·현금영수증 발행 기록을 남긴다.
   자료·함수는 shared/store.member.js (PW.taxRows · PW.taxSum · PW.setTaxDoc · PW.taxSplit, db.taxDocs, db.settings.tax) */
(function () {
  'use strict';
  ADM.css('tax');
  const { $, $$, esc, num } = ADM;
  const ID = 'member/taxsettle';
  const SIZES = [20, 50, 100, 200];
  /* 비용 이름은 다른 화면과 같은 글자(국제 배송비용·구매비용·추가비용·통관비용·반품비용) */
  const typeName = r => (PW.CHARGE_TYPE && PW.CHARGE_TYPE[r.type]) || r.typeName;
  const TYPES = Object.keys(PW.TAX_TYPE).map(k => [k, (PW.CHARGE_TYPE && PW.CHARGE_TYPE[k]) || PW.TAX_TYPE[k]]);
  const lab = (t, h) => `<label>${t}${h}</label>`;
  const filt = p => ({ from: p.from, to: p.to, q: p.q, mkind: p.mkind, doc: p.doc, state: p.state, type: p.type });
  const stateTag = r => r.card ? '<span class="tag gray" title="신용카드 결제는 카드 전표가 증빙입니다">카드전표</span>' : `<span class="tag ${r.cancelled || r.amend ? 'bad' : r.state === 'DONE' ? 'ok' : r.state === 'REQ' ? 'warn' : 'gray'}"${r.cancelled ? ' title="결제가 취소됐습니다. 수정 발행을 마친 뒤 [발행취소]로 정리합니다"' : r.amend ? ' title="발행 뒤 금액이 바뀌었습니다. 정정 발행 뒤 [발행완료 처리]를 다시 누르면 지금 금액으로 고쳐 적습니다"' : ''}>${esc(r.stateName)}</span>`;
  /* 합계 칸 덧글: 결제 뒤 돌려준 돈(구매 상품취소 환불)·발행 때 금액 */
  const totalNote = r => (r.refunded > 0 ? `환불 −${num(r.refunded)}` : '') + (r.cancelled && r.issuedTotal != null ? `발행 금액 ${num(r.issuedTotal)}` : r.amend && r.issuedTotal != null ? `${r.refunded > 0 ? ' · ' : ''}발행 금액 ${num(r.issuedTotal)}` : '');
  const today = () => PW.now().slice(0, 10);

  const HEAD = ['결제일', '주문번호', '회원', '사업자등록번호', '상호', '비용 종류', '공급가액', '부가세', '합계', '결제수단', '증빙', '발행상태', '발행일'];
  /* 엑셀: 화면 열 + 세금계산서를 끊을 때 필요한 칸(대표자·주소·이메일) */
  function sheet(rows) {
    const s = PW.taxSum(rows);
    return [HEAD.slice(0, 3).concat(['아이디', '사서함', '회원구분'], HEAD.slice(3, 5), ['대표자', '주소', '이메일'], HEAD.slice(5), ['낸 돈', '환불', '손볼 것', '발행 때 금액'])]
      .concat(rows.map(r => [r.date, r.orderId, r.name, r.loginId, r.box, r.mkindName, r.bizNo, r.bizName, r.ceo, r.addr, r.email, typeName(r), r.supply, r.vat, r.total, r.methodName, r.card ? '카드전표' : r.kindName, r.card ? '' : r.stateName, r.docDate, r.gross, r.refunded || 0, r.cancelled ? '결제취소' : r.amend ? '금액 바뀜' : '', r.issuedTotal == null ? '' : r.issuedTotal]))
      .concat([['합계', s.n + '건', '', '', '', '', '', '', '', '', '', '', s.supply, s.vat, s.total, '', '', '', '', rows.reduce((a, r) => a + (r.gross || 0) * (r.cancelled ? 0 : 1), 0), rows.reduce((a, r) => a + (r.refunded || 0), 0), '', '']]);
  }
  /* 홈택스 전자세금계산서 일괄발급에 옮겨 적을 기본 열. 공식 양식의 열과 대조가 필요하다(결과 문서에 적어 둠) */
  const HT_HEAD = ['공급받는자 등록번호', '상호', '대표자', '주소', '이메일', '작성일자', '품목', '공급가액', '세액'];
  function hometax(rows) {
    return [HT_HEAD].concat(rows.map(r => [String(r.bizNo).replace(/\D/g, ''), r.bizName, r.ceo, r.addr, r.email, String(r.date || '').replace(/-/g, ''), typeName(r) + ' (' + r.orderId + ')', r.supply, r.vat]));   // 작성일자 = 결제일(공급 시기)
  }

  ADM.screen({
    id: ID, menu: '회원관리', sub: '세무정산', order: 11,
    render(p) {
      const rows = PW.taxRows(filt(p)), sum = PW.taxSum(rows), pg = ADM.paginate(rows, p.page, +p.size || 50);
      const cf = PW.db.settings.tax || {}, all = !cf.taxable || TYPES.every(t => cf.taxable.indexOf(t[0]) >= 0);
      const alerts = PW.taxAlerts ? PW.taxAlerts() : [], aC = alerts.filter(r => r.cancelled).length, aA = alerts.length - aC;
      const body = pg.rows.map(r => `<tr data-pay="${esc(r.payId)}"${r.cancelled || r.amend ? ' class="tax-alert"' : ''}>
        <td><input type="checkbox" class="ck" value="${esc(r.payId)}" ${r.card ? 'disabled' : ''}></td>
        <td>${esc(r.date)}</td>
        <td><a href="#/order/view?id=${encodeURIComponent(r.orderId)}"><b>${esc(r.orderId)}</b></a></td>
        <td class="l"><b>${esc(r.name)}</b> <span class="muted">(${esc(r.loginId)} · ${esc(r.box)})</span><br><span class="muted">${esc(r.mkindName)}</span></td>
        <td class="mono">${esc(r.bizNo)}</td><td class="l">${esc(r.bizName)}</td><td>${esc(typeName(r))}</td>
        <td class="r">${num(r.supply)}</td><td class="r">${num(r.vat)}</td><td class="r"><b>${num(r.total)}</b>${totalNote(r) ? `<br><span class="tax-sub">${esc(totalNote(r))}</span>` : ''}</td>
        <td>${esc(r.methodName)}</td><td>${r.card ? '' : esc(r.kindName)}</td><td>${stateTag(r)}</td><td>${esc(r.docDate)}</td></tr>`).join('');
      const foot = rows.length ? `<tr class="tax-sum"><td colspan="7" class="r">합계 <span id="taxN">${num(sum.n)}</span>건</td><td class="r" id="taxSupply">${num(sum.supply)}</td><td class="r" id="taxVat">${num(sum.vat)}</td><td class="r" id="taxTotal"><b>${num(sum.total)}</b></td><td colspan="4"></td></tr>` : '';
      return `${alerts.length ? `<p class="tax-warn" id="taxAlert">손볼 증빙 <b>${alerts.length}</b>건${aC ? ` · 발행 뒤 결제취소 ${aC}건(수정 발행 뒤 [발행취소])` : ''}${aA ? ` · 발행 뒤 금액 바뀜 ${aA}건(정정 발행 뒤 [발행완료 처리])` : ''}</p>` : ''}<p class="note tax-note">${all ? `전체 금액을 부가세 포함 합계로 계산합니다(공급가액 = 합계 ÷ ${esc(String(1 + (+cf.rate || 0) / 100))}).` : '과세 비용 종류만 부가세를 나눕니다.'} <b>과세 범위는 세무사 확인 뒤 확정</b></p>
        <div class="search tax-search">
          ${lab('page', `<select name="size" class="w-s">${ADM.opts(SIZES, p.size || 50)}</select>`)}
          ${lab('결제일', `<span class="tax-dt"><input type="date" name="from" value="${esc(p.from || '')}"> ~ <input type="date" name="to" value="${esc(p.to || '')}"></span>`)}
          ${lab('회원', `<input name="q" value="${esc(p.q || '')}" placeholder="이름 · 아이디 · 사서함">`)}
          ${lab('회원구분', `<select name="mkind">${ADM.opts([['person', '개인'], ['biz', '사업자']], p.mkind, '= 전체')}</select>`)}
          ${lab('증빙', `<select name="doc">${ADM.opts([['TAX', '세금계산서'], ['CASH', '현금영수증'], ['NONE', '미발행']], p.doc, '= 전체')}</select>`)}
          ${lab('발행상태', `<select name="state">${ADM.opts([['REQ', '요청'], ['DONE', '발행완료'], ['NONE', '미요청']], p.state, '= 전체')}</select>`)}
          ${lab('비용 종류', `<select name="type">${ADM.opts(TYPES, p.type, '= 전체')}</select>`)}
          <button class="btn fill" data-go>검색</button>
        </div>
        <div class="btnrow between">
          <span><button class="btn green" id="taxDone">발행완료 처리</button> <button class="btn red" id="taxCancel">발행취소</button></span>
          <span><button class="btn" id="taxXls">엑셀 다운로드</button> <button class="btn" id="taxHt">홈택스 일괄발행 양식 다운로드</button></span>
        </div>
        <div class="tablewrap"><table class="list tax-list"><thead><tr><th><input type="checkbox" data-all></th>${HEAD.map(h => `<th>${h}</th>`).join('')}</tr></thead>
          <tbody>${body || `<tr><td colspan="${HEAD.length + 1}" class="empty">조건에 맞는 결제 건이 없습니다.</td></tr>`}${foot}</tbody></table></div>
        ${pg.html}`;
    },
    after(p, root) {
      const go = () => { const v = {}; $$('.search [name]', root).forEach(e => { if (e.value !== '') v[e.name] = e.value; }); ADM.go(ID, v); };
      $('[data-go]', root).onclick = go;
      $$('.search input', root).forEach(i => (i.onkeydown = e => { if (e.key === 'Enter') go(); }));
      $('[data-all]', root).onchange = e => $$('.ck:not([disabled])', root).forEach(x => (x.checked = e.target.checked));
      const picked = () => $$('.ck:checked', root).map(x => x.value);
      const change = (state, okText) => {
        const ids = picked(); if (!ids.length) return ADM.toast('결제 건을 선택해 주십시오', true);
        /* 결제가 취소된 줄은 [발행취소]만 받는다 */
        const cut = state ? rows.filter(x => x.cancelled && ids.indexOf(x.payId) >= 0).length : 0;
        if (cut && cut === ids.length) return ADM.toast('결제가 취소된 줄은 [발행취소]로만 정리할 수 있습니다', true);
        const r = PW.setTaxDoc(ids, state, ADM.ME); if (!ADM.say(r)) return;
        ADM.toast(`${r.n}건 ${okText}` + (r.skipped ? ` · ${r.skipped}건 건너뜀` : ''));
      };
      const rows = PW.taxRows(filt(p));
      $('#taxDone', root).onclick = () => change('DONE', '발행완료 처리했습니다');
      $('#taxCancel', root).onclick = () => change('', '발행을 취소했습니다');
      $('#taxXls', root).onclick = () => { if (!rows.length) return ADM.toast('내려받을 결제 건이 없습니다', true); ADM.download('세무정산_' + today() + '.xlsx', sheet(rows)); };
      /* 고른 줄이 있으면 그 줄만, 없으면 검색된 줄 전부. 사업자등록번호가 있는 줄만 싣는다(카드 결제 제외) */
      $('#taxHt', root).onclick = () => {
        const ids = picked(), base = ids.length ? rows.filter(r => ids.indexOf(r.payId) >= 0) : rows;
        const list = base.filter(r => !r.card && !r.cancelled && String(r.bizNo).replace(/\D/g, '').length === 10);
        if (!list.length) return ADM.toast('사업자등록번호가 있는 결제 건이 없습니다', true);
        ADM.download('홈택스_일괄발행_' + today() + '.xlsx', hometax(list));
        /* 대표자·주소·이메일이 빈 줄은 홈택스에 올리기 전에 채워야 하므로 건수를 알림 */
        const hole = list.filter(r => !r.ceo || !r.email || !r.addr).length;
        ADM.toast(`${list.length}건을 담았습니다` + (base.length - list.length ? ` · 사업자등록번호 없는 ${base.length - list.length}건 제외` : '') + (hole ? ` · 대표자·주소·이메일 빈 칸 ${hole}건(회원정보에서 채워 주십시오)` : ''), hole > 0);
      };
    }
  });
})();
