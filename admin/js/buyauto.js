/* 포스트윙 관리자 — 자동구매(대행종합관리 > 자동구매) · 12/8
   구매대행 결제완료 주문의 상품을 일꾼(tools/buyer)이 1688·타오바오 장바구니에 담고 주문서(待付款)까지 올려 둔다. 결제는 대표님이 카드로 직접.
   자료·규칙은 shared/store.buyauto.js(PW.buySummary · buyRetry · buyManualDone · buyCancelJob · buyClearWarn · buyAutoScan · buyAutoSet).
   화면 머리(두괄식): 결제대기 N건 · 합계 ¥X + 쇼핑몰별 결제 화면 링크 → 사람이 볼 것(가격변동·실패·수동구매·확인 필요)만 → 상태별 건수(0 은 숨김) → 목록.
   끝난 지(중국발송·취소) 5일 넘은 작업은 기본 목록에서 빼고 「지난 작업 보기」에서만. */
(function () {
  'use strict';
  const { $, $$, esc, num, toast } = ADM;
  ADM.css('buyauto');
  const D = v => `<span data-noi18n>${esc(v == null ? '' : v)}</span>`;
  const cny = n => '¥' + (Math.round((+n || 0) * 100) / 100).toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  const ST = () => PW.BUY_JOB_STATE || {}, PF = () => PW.BUY_PLATFORM || {};
  const ISSUE = ['PRICE', 'FAIL', 'MANUAL'];
  const OLD_DAYS = 5;

  Object.entries({
    '자동구매': '自动采购', '결제대기': '待付款', '합계': '合计', '결제하러 가기': '去付款', '사람이 볼 것': '需人工处理', '이슈 없음': '无异常',
    '담기대기': '待加购', '장바구니담음': '已加购', '결제완료': '已付款', '중국발송': '国内已发货', '가격변동 확인': '价格变动确认', '실패': '失败', '수동구매': '手动采购', '취소': '取消', '확인 필요': '需确认',
    '작업': '任务', '회원': '会员', '상품': '商品', '옵션': '规格', '수량': '数量', '견적가': '报价', '플랫폼 금액': '平台金额', '플랫폼 주문번호': '平台订单号', '중국 운송장': '国内运单号', '사유': '原因',
    '다시 담기': '重新加购', '수동 완료': '手动完成', '확인했음': '已确认', '기록': '记录', '결제완료 주문 불러오기': '载入已付款订单', '자동 생성': '自动生成', '허용 상승률': '允许涨幅', '설정 저장': '保存设置',
    '지난 작업 보기': '查看过往任务', '전체': '全部', '켜짐': '开启', '꺼짐': '关闭', '작업이 없습니다.': '没有任务。', '택배사': '快递公司', '플랫폼 결제 금액': '平台付款金额'
  }).forEach(([k, v]) => { if (!Object.prototype.hasOwnProperty.call(ADM.T, k)) ADM.T[k] = v; });
  if (ADM.tReset) ADM.tReset();

  const jobs = () => (PW.db.buyJobs || []);
  const daysAgo = s => { const t = Date.parse(String(s || '').replace(' ', 'T')); return isNaN(t) ? 0 : (Date.now() - t) / 864e5; };
  const isOld = j => (j.state === 'SHIPPED' || j.state === 'CANCEL') && !j.warn && daysAgo(j.updated) > OLD_DAYS;
  const mem = id => PW.member(id) || {};
  const ordUrl = j => (PW.buyOrderUrl ? PW.buyOrderUrl(j) : '');

  function rows(p) {
    const q = String(p.q || '').trim().toLowerCase();
    return jobs().filter(j => {
      if (p.st === 'WARN') { if (!j.warn) return false; } else if (p.st) { if (j.state !== p.st) return false; } else if (!p.old && isOld(j)) return false;
      if (p.pf && j.platform !== p.pf) return false;
      if (q) { const m = mem(j.memberId); if ([j.orderId, j.proNo, j.name, j.option, j.platformOrderNo, j.cnTracking, m.name, m.loginId, j.box].join(' ').toLowerCase().indexOf(q) < 0) return false; }
      return true;
    }).sort((a, b) => (PW.BUY_JOB_ORDER.indexOf(a.state) - PW.BUY_JOB_ORDER.indexOf(b.state)) || (b.warn ? 1 : 0) - (a.warn ? 1 : 0) || String(b.updated).localeCompare(String(a.updated)));
  }

  function head(sm) {
    const pays = Object.keys(sm.pay || {});
    const orderN = pays.reduce((n, k) => n + (sm.pay[k].orderCount || 0), 0), many = pays.length > 1;   // 건수 = 결제할 플랫폼 주문 수(같은 판매자 묶음은 한 건)
    const payLine = sm.payN
      ? `<div class="ba-pay"><b title="상품 ${num(sm.payN)}줄">결제대기 ${num(orderN)}건 · 합계 ${D(cny(sm.payCny))}</b>${pays.map(k => { const p = sm.pay[k]; return ` <a class="btn pink" target="_blank" rel="noopener" href="${esc(PW.BUY_PAY_URL[k] || '#')}">${esc(PF()[k] || k)}${many ? ' ' + num(p.orderCount) + '건 ' + D(cny(p.cny)) : ''} 결제하러 가기</a>`; }).join('')}</div>`
      : '';
    const issues = ISSUE.filter(s => sm.count[s]).map(s => [s, ST()[s], sm.count[s]]);
    if (sm.warn) issues.push(['WARN', '확인 필요', sm.warn]);
    const iss = issues.length
      ? `<ol class="ba-issue">${issues.map(x => `<li><a href="#/order/buyauto?st=${x[0]}"><b class="red">${esc(x[1])} ${num(x[2])}건</b></a></li>`).join('')}</ol>`
      : (sm.payN ? '' : '<div class="ba-ok">이슈 없음</div>');
    return payLine + iss;
  }

  function chips(sm, p) {
    const live = PW.BUY_JOB_ORDER.filter(s => sm.count[s]);
    return `<div class="ba-chips">${live.map(s => `<a href="#/order/buyauto?st=${s}" class="${p.st === s ? 'on' : ''}">${esc(ST()[s])} <b>${num(sm.count[s])}</b></a>`).join('')}${p.st || p.old ? '<a href="#/order/buyauto">전체</a>' : `<a href="#/order/buyauto?old=1" class="muted">지난 작업 보기</a>`}</div>`;
  }

  function row(j) {
    const m = mem(j.memberId), st = ST()[j.state] || j.state, u = ordUrl(j);
    const cls = j.state === 'PRICE' || j.state === 'FAIL' ? 'red' : j.state === 'ORDERED' ? 'blue' : j.state === 'MANUAL' ? 'oe-or' : '';
    const quote = (+j.quoteCny || 0) * (+j.qty || 0), plat = j.amountCny || (j.unitCny ? j.unitCny * j.qty : 0);
    const btn = [];
    if (['PRICE', 'FAIL', 'MANUAL', 'CART', 'WAIT'].indexOf(j.state) >= 0 && j.platform !== 'etc') btn.push(`<button class="btn green" data-act="retry" data-j="${esc(j.id)}">다시 담기</button>`);
    if (['CANCEL', 'SHIPPED'].indexOf(j.state) < 0) btn.push(`<button class="btn" data-act="done" data-j="${esc(j.id)}">수동 완료</button>`);
    if (j.state !== 'CANCEL') btn.push(`<button class="btn red" data-act="cancel" data-j="${esc(j.id)}">취소</button>`);
    if (j.warn) btn.push(`<button class="btn pink" data-act="clear" data-j="${esc(j.id)}">확인했음</button>`);
    btn.push(`<button class="btn gray" data-act="log" data-j="${esc(j.id)}">기록</button>`);
    return `<tr class="${j.warn ? 'ba-warn' : ''}"><td><b class="${cls}">${esc(st)}</b><br><small class="muted">${esc(PF()[j.platform] || j.platform)} · #${esc(j.no)}</small></td>
      <td><a class="blue" href="#/order/view?id=${encodeURIComponent(j.orderId)}">${esc(j.orderId)}</a></td>
      <td>${D(m.name || '')}<br><small class="muted">${esc(j.box || m.box || '')}</small></td>
      <td class="l">${PW.safeUrl(j.url) ? `<a href="${esc(PW.safeUrl(j.url))}" target="_blank" rel="noopener">${D(j.name || '(상품)')}</a>` : D(j.name)}${j.seller ? `<br><small class="muted">${D(j.seller)}</small>` : ''}</td>
      <td class="l">${D(j.option || '-')}</td><td>${num(j.qty)}</td>
      <td class="r">${D(cny(quote))}<br><small class="muted">${D(cny(j.quoteCny))} × ${num(j.qty)}</small></td>
      <td class="r">${plat ? D(cny(plat)) : '-'}${j.unitCny ? `<br><small class="muted">${D(cny(j.unitCny))}</small>` : ''}</td>
      <td class="mono">${j.platformOrderNo ? (u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(j.platformOrderNo)}</a>` : esc(j.platformOrderNo)) : '-'}</td>
      <td class="mono">${j.cnTracking ? esc(j.cnTracking) + (j.cnCarrier ? `<br><small>${D(j.cnCarrier)}</small>` : '') : '-'}</td>
      <td class="l">${j.reason ? D(j.reason) : ''}${j.warn ? `${j.reason ? '<br>' : ''}<b class="red">${D(j.warn)}</b>` : ''}</td>
      <td><div class="ba-btns">${btn.join('')}</div></td></tr>`;
  }

  ADM.screen({
    id: 'order/buyauto', menu: '대행종합관리', sub: '자동구매', order: 80, title: '자동구매',
    render(p) {
      const sm = PW.buySummary ? PW.buySummary() : { count: {}, pay: {}, payN: 0, payCny: 0, warn: 0, on: false, priceTol: 5 };
      const list = rows(p), pg = ADM.paginate(list, p.page, 30);
      return `${head(sm)}${chips(sm, p)}
        <div class="search"><label>쇼핑몰<select id="baPf">${ADM.opts([['', '전체']].concat(Object.keys(PF()).map(k => [k, PF()[k]])), p.pf || '')}</select></label>
          <label>주문번호·회원·상품·플랫폼 주문번호<input id="baQ" value="${esc(p.q || '')}"></label><button class="btn fill" id="baGo">검색</button>
          <span class="ba-set">자동 생성 <b class="${sm.on ? 'blue' : 'red'}">${sm.on ? '켜짐' : '꺼짐'}</b> · 허용 상승률 ${num(sm.priceTol)}% <button class="btn" id="baSet">설정</button> <button class="btn green" id="baScan">결제완료 주문 불러오기</button></span></div>
        <div class="tablewrap"><table class="list"><thead><tr><th>상태</th><th>주문번호</th><th>회원</th><th>상품</th><th>옵션</th><th>수량</th><th>견적가</th><th>플랫폼 금액</th><th>플랫폼 주문번호</th><th>중국 운송장</th><th>사유</th><th>-</th></tr></thead>
        <tbody>${pg.rows.length ? pg.rows.map(row).join('') : '<tr><td colspan="12" class="empty">작업이 없습니다.</td></tr>'}</tbody></table></div>${pg.html}`;
    },
    after(p, root) {
      const go = () => ADM.setParams({ q: $('#baQ', root).value.trim(), pf: $('#baPf', root).value, page: '' });
      $('#baGo', root).onclick = go; $('#baQ', root).onkeydown = e => { if (e.key === 'Enter') go(); };
      $('#baScan', root).onclick = () => { const r = PW.buyAutoScan(ADM.ME); if (!ADM.say(r)) return; toast(r.made ? '작업 ' + r.made + '건을 만들었습니다' : '성공 · 새로 만들 작업 0건'); };
      $('#baSet', root).onclick = settings;
      root.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const id = b.dataset.j, j = PW.buyJob(id); if (!j) return toast('작업을 찾을 수 없습니다', true);
        const act = b.dataset.act;
        if (act === 'retry') { if (j.state === 'PRICE' && !confirm('지금 단가 ' + cny(j.unitCny) + '(견적 ' + cny(j.quoteCny) + ')로 사도록 허락하고 다시 담겠습니까?')) return; if (ADM.say(PW.buyRetry(id, ADM.ME))) toast('담기대기로 돌렸습니다'); }
        else if (act === 'cancel') { if (!confirm('이 작업을 취소하시겠습니까?' + (j.platformOrderNo ? '\n플랫폼 주문(' + j.platformOrderNo + ')은 쇼핑몰에서 따로 취소해야 합니다.' : ''))) return; const r = PW.buyCancelJob(id, ADM.ME); if (ADM.say(r)) toast(r.warn ? '취소했습니다 · ' + r.warn : '취소했습니다'); }
        else if (act === 'clear') { if (ADM.say(PW.buyClearWarn(id, ADM.ME))) toast('확인 표시를 지웠습니다'); }
        else if (act === 'done') manualDone(j);
        else if (act === 'log') logPop(j);
      };
    }
  });

  function manualDone(j) {
    const body = ADM.modal('수동 완료 · ' + j.orderId, `<p class="note">쇼핑몰에서 직접 산 경우 적습니다. 운송장까지 적으면 중국발송, 아니면 결제완료로 바뀝니다.</p>
      <table class="form"><tr><th>상품</th><td>${D(j.name)} · ${D(j.option || '-')} × ${num(j.qty)}</td></tr>
      <tr><th>플랫폼 주문번호 *</th><td><input id="bmNo" value="${esc(j.platformOrderNo || '')}" style="width:100%"></td></tr>
      <tr><th>플랫폼 결제 금액(¥)</th><td><input id="bmAmt" type="number" step="0.01" value="${esc(j.amountCny || '')}"></td></tr>
      <tr><th>중국 운송장</th><td><input id="bmTrk" value="${esc(j.cnTracking || '')}" style="width:100%"></td></tr>
      <tr><th>택배사</th><td><input id="bmCar" value="${esc(j.cnCarrier || '')}"></td></tr></table>
      <div class="modal__foot"><button class="btn fill lg" data-save>저장</button><button class="btn gray lg" data-close>닫 기</button></div>`, { width: 560 });
    $('[data-save]', body).onclick = () => {
      const r = PW.buyManualDone(j.id, { platformOrderNo: $('#bmNo', body).value.trim(), amountCny: +$('#bmAmt', body).value || 0, cnTracking: $('#bmTrk', body).value.trim(), cnCarrier: $('#bmCar', body).value.trim() }, ADM.ME);
      if (!ADM.say(r)) return; ADM.closeModal(body); toast('수동 완료로 저장했습니다');
    };
  }
  function logPop(j) {
    const l = (j.log || []).slice().reverse();
    ADM.modal('작업 기록 · #' + j.no + ' ' + j.orderId, `<table class="list"><thead><tr><th>일시</th><th>누가</th><th>내용</th></tr></thead><tbody>${l.map(x => `<tr><td>${esc(x.at)}</td><td>${D(x.by)}</td><td class="l">${D(x.text)}</td></tr>`).join('') || '<tr><td colspan="3" class="empty">기록이 없습니다.</td></tr>'}</tbody></table>
      <div class="modal__foot"><button class="btn" data-close>닫 기</button></div>`, { width: 760 });
  }
  function settings() {
    const s = PW.buySummary();
    const body = ADM.modal('자동구매 설정', `<table class="form"><tr><th>자동 생성</th><td><label><input type="checkbox" id="bsOn" ${s.on ? 'checked' : ''}> 구매대행 결제완료 때 작업을 자동으로 만듭니다</label></td></tr>
      <tr><th>허용 상승률(%)</th><td><input id="bsTol" type="number" min="0" max="100" value="${esc(s.priceTol)}"> <span class="note">견적 단가보다 이만큼 넘게 오르면 담지 않고 「가격변동 확인」으로 멈춥니다</span></td></tr></table>
      <div class="modal__foot"><button class="btn fill lg" data-save>설정 저장</button><button class="btn gray lg" data-close>닫 기</button></div>`, { width: 560 });
    $('[data-save]', body).onclick = () => { const r = PW.buyAutoSet({ on: $('#bsOn', body).checked, priceTol: +$('#bsTol', body).value }, ADM.ME); if (!ADM.say(r)) return; ADM.closeModal(body); toast('설정을 저장했습니다'); };
  }

  ADM.topCounts.push({ label: '자동구매 확인', count: () => { const s = PW.buySummary ? PW.buySummary() : null; return s ? ISSUE.reduce((n, k) => n + (s.count[k] || 0), 0) + s.warn : 0; }, href: '#/order/buyauto', unit: '건' });
})();
