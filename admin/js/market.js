/* 포스트윙 관리자 화면 — 회원관리 > 주문 자동처리 (12/8, 포스트윙에만 있는 화면이라 작은 메뉴 맨 끝)
   셀러·수강생의 오픈마켓 주문 자동처리(store.market.js) 관리: 처리할 건(발송 실패·매칭 필요·통관부호) 두괄식 · 연동 회원 목록 · 실패 건 다시 보내기 · 모든 회원에게 열기
   수강생 켜기·끄기는 회원정보 수정 팝업의 「주문 자동처리」 칸에서도 함. 연동 키 원문은 서버만 가짐(이 화면에는 끝 4자리) */
(function () {
  'use strict';
  const { $, $$, esc, num } = ADM;
  const ID = 'member/market';
  const memberOf = id => PW.member(id) || { name: '(없는 회원)', loginId: '', box: '' };
  const tbl = (head, body) => `<div class="tablewrap"><table class="list"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
  const empty = (n, t) => `<tr><td colspan="${n}" class="l">${t || '자료가 없습니다.'}</td></tr>`;
  const server = () => !!(PW.api && PW.api.enabled && PW.api.enabled());
  let accs = null, live = null;
  function loadAccs() {
    if (!server()) return;
    PW.api._call('GET', '/api/admin/market/accounts').then(j => { accs = j.ok ? j.accounts : []; live = j.ok ? { on: j.live, why: j.why } : { on: false, why: j.why }; if (location.hash.indexOf(ID) >= 0) ADM.refresh(); });
  }

  ADM.screen({
    id: ID, menu: '회원관리', sub: '주문 자동처리', order: 12,
    render(p) {
      if (!PW.mkByMember) return '<p class="muted">업무 자료(store.market.js)가 없습니다.</p>';
      const by = PW.mkByMember(), all = PW.db.mkOrders || [];
      const fail = all.filter(r => r.state === 'FAIL'), need = all.filter(r => r.state === 'NEED_MATCH').length, pccc = all.filter(r => r.state === 'PCCC_CHECK').length;
      const issues = fail.length + need + pccc;
      const head = issues ? `<p style="font-size:16px;font-weight:800;margin:0 0 8px">처리할 건 ${issues}건</p>` : '<p class="muted" style="font-size:15px;font-weight:700;margin:0 0 8px">처리할 건 없음</p>';
      const lines = [fail.length ? `<li><b class="red">발송 실패 ${fail.length}건</b> — 마켓에 송장이 안 들어갔습니다. 아래 [다시 보내기] 또는 마켓에서 직접 발송처리</li>` : '',
        need ? `<li>매칭 필요 ${need}건 <span class="muted" title="셀러가 마켓 상품과 소싱 상품을 이어야 신청서가 만들어집니다">(셀러 몫)</span></li>` : '',
        pccc ? `<li>통관부호 확인 ${pccc}건 <span class="muted" title="구매자 이름·통관부호가 맞지 않아 신청서를 만들지 않고 멈춘 주문">(셀러 몫)</span></li>` : ''].join('');
      const liveLine = server() && live && !live.on ? `<p class="muted" title="${esc(live.why || '')}">마켓 연결 꺼짐(MARKET_LIVE) — 키 저장·화면만, 수집·발송처리 안 함</p>` : '';
      const failRows = fail.map(r => { const m = memberOf(r.memberId);
        return `<tr><td>${esc(String(r.at || '').slice(0, 16))}</td><td><a data-mem="${esc(r.memberId)}"><b>${esc(m.name)}</b></a> ${esc(m.loginId)}</td><td>${esc(PW.MK[r.market])}<br><span class="muted">${esc(r.orderNo)}</span></td><td class="l">${esc(r.productName)}</td>
          <td>${r.orderId ? `<a data-ord="${esc(r.orderId)}">${esc(r.orderId)}</a>` : ''}<br><span class="muted">${esc(r.ship ? PW.krCarrierName(r.ship.carrier) + ' ' + r.ship.tracking : '')}</span></td><td class="l red">${esc(r.why || '')} <span class="muted">(${r.ship ? r.ship.tries : 0}번)</span></td>
          <td><button class="btn" data-retry="${esc(r.id)}">다시 보내기</button> <button class="btn" data-skip="${esc(r.id)}">직접 처리</button></td></tr>`; }).join('');
      const accOf = id => (accs || []).filter(a => a.memberId === id);
      const memRows = by.sort((a, b) => (b.fail - a.fail) || String(b.last).localeCompare(String(a.last))).map(b => { const m = memberOf(b.memberId), ac = accOf(b.memberId);
        return `<tr><td><a data-mem="${esc(b.memberId)}"><b>${esc(m.name)}</b></a> ${esc(m.loginId)} <span class="muted">${esc(m.box || '')}</span></td><td>${m.student ? '수강생' : '<span class="muted">셀러</span>'}</td>
          <td>${server() ? (ac.length ? ac.map(a => `${esc(a.name)}${a.lastErr ? ` <b class="red" title="${esc(a.lastErr)}">수집 실패</b>` : ''}`).join(' · ') : '<span class="muted">없음</span>') : '<span class="muted">서버 모드에서</span>'}</td>
          <td>${num(b.total)}</td><td>${b.need ? num(b.need) : ''}</td><td>${b.pccc ? num(b.pccc) : ''}</td><td>${b.wait ? num(b.wait) : ''}</td><td>${b.sent ? num(b.sent) : ''}</td><td>${b.fail ? `<b class="red">${num(b.fail)}</b>` : ''}</td><td>${esc(String(b.last || '').slice(0, 16))}</td></tr>`; }).join('');
      return `${head}${lines ? `<ul style="margin:0 0 12px 18px">${lines}</ul>` : ''}${liveLine}
        ${fail.length ? `<h4 style="margin:14px 0 6px">발송 실패</h4>${tbl(['수집', '회원', '마켓 주문', '상품', '포스트윙 주문 · 운송장', '까닭', '-'], failRows)}` : ''}
        <h4 style="margin:14px 0 6px">연동 회원 <span class="muted" style="font-weight:400">(수강생 켜기·끄기는 회원 이름 → 회원정보 수정)</span></h4>
        ${tbl(['회원', '구분', '연동 마켓', '수집', '매칭 필요', '통관부호', '발송 대기', '발송 완료', '발송 실패', '마지막 수집'], memRows || empty(10, '주문 자동처리를 쓰는 회원이 없습니다.'))}
        <div class="btnrow" style="margin-top:10px"><label><input type="checkbox" id="mkOpenAll" ${PW.db.settings.mkOpenAll ? 'checked' : ''}> 수강생이 아닌 셀러 회원에게도 주문 자동처리 열기</label></div>`;
    },
    after(p, root) {
      if (accs === null) loadAccs();
      $$('[data-mem]', root).forEach(a => (a.onclick = () => ADM.pop.member(a.dataset.mem)));
      $$('[data-ord]', root).forEach(a => (a.onclick = () => (ADM.pop.order ? ADM.pop.order(a.dataset.ord) : ADM.go('order/all', { no: a.dataset.ord }))));
      $$('[data-retry]', root).forEach(b => (b.onclick = () => { const r = PW.mkOrder(b.dataset.retry); if (r && ADM.say(PW.mkRetry(r.memberId, r.id, ADM.ME))) { ADM.toast('다시 보냅니다'); ADM.refresh(); } }));
      $$('[data-skip]', root).forEach(b => (b.onclick = () => { const r = PW.mkOrder(b.dataset.skip); if (r && confirm('자동처리에서 빼고 마켓에서 직접 발송처리하겠습니까?') && ADM.say(PW.mkSkip(r.memberId, r.id, true, ADM.ME))) { ADM.toast('직접 처리로 뺐습니다'); ADM.refresh(); } }));
      const oa = $('#mkOpenAll', root);
      if (oa) oa.onchange = () => { if (!confirm(oa.checked ? '수강생이 아닌 셀러 회원에게도 주문 자동처리를 열까요?' : '수강생에게만 열도록 되돌릴까요?')) { oa.checked = !oa.checked; return; } if (ADM.say(PW.mkSetOpenAll(oa.checked))) ADM.toast(oa.checked ? '모든 셀러 회원에게 열었습니다' : '수강생에게만 엽니다'); };
    }
  });
})();
