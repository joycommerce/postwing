/* 포스트윙 관리자 화면 — 회원관리 · 쿠폰관리 (아름솔루션과 같은 구성)
   회원관리: 회원목록 · 탈퇴회원 · 예치금신청내역 · 예치금사용내역 · 무통장자동확인 · 알림메시지 · 회원등업관리 (+ 끝에 덧붙임: 예치금환불신청 · 1:1문의 · 세금계산서요청)
   쿠폰관리: 쿠폰발급내역 · 이벤트쿠폰
   자료·함수는 shared/store.member.js (PW.issueCoupon · PW.addPoint · PW.leaveMember · PW.linkBankIn …) */
(function () {
  'use strict';
  ADM.css('member');
  const { $, $$, esc, won, num } = ADM;
  const M = '회원관리', C = '쿠폰관리';

  /* ---------- 도구 ---------- */
  const curId = () => location.hash.replace(/^#\/?/, '').split('?')[0];
  const lvl = no => PW.gradeName(no);   // 등급 이름은 공용 하나(고객 화면과 같음)
  const mname = m => `[${esc(lvl(m.grade))}] ${esc(m.name)}`;
  const mcode = m => (/^m\d+$/.test(m.id) ? m.id.slice(1) : String(PW.db.members.indexOf(m) + 1));   // 회원코드는 숫자만(고객 가입분 내부 글자 대신 순번)
  const gUse = g => g.use !== false && g.use !== 'N';
  const inR = (at, p) => { const d = String(at || '').slice(0, 10); return (!p.from || d >= p.from) && (!p.to || d <= p.to); };
  const has = (v, q) => !q || String(v || '').toLowerCase().indexOf(String(q).toLowerCase()) >= 0;
  const lab = (t, h) => `<label>${t}${h}</label>`;
  const inp = (n, p, w) => `<input name="${n}" value="${esc(p[n] || '')}" class="${w || ''}">`;
  const sel = (n, p, list, first, w) => `<select name="${n}" class="${w || ''}">${ADM.opts(list, p[n], first)}</select>`;
  const SIZES = [10, 15, 20, 25, 30, 35, 40, 45, 50];
  const sizeF = (p, d) => lab('page', `<select name="size" class="w-s">${ADM.opts(SIZES, p.size || d || 20)}</select>`);
  const clr = n => `<i class="mem-x" data-clr="${n}" title="지우기">×</i>`;
  const dateF = p => lab('일자', `<span class="mem-dt"><input type="date" name="from" value="${esc(p.from || '')}">${clr('from')} ~ <input type="date" name="to" value="${esc(p.to || '')}">${clr('to')}</span>`);
  const goBtn = '<button class="btn fill" data-go>검색</button>';
  /* 사용안함 등급은 고르는 칸에서 뺌(cur 는 그 회원의 지금 등급이라 남겨 둠) */
  const gradeOpts = cur => PW.db.settings.grades.filter(g => PW.gradeOn(g) || g.no === cur).map(g => [g.no, lvl(g.no)]);
  const size = (p, d) => +p.size || d || 20;
  const noteTitle = n => n.title || ((n.name || (n.tpl ? PW.STATUS(n.tpl) : (String(n.text || '').replace(/^\[[^\]]*\]\s*/, '').slice(0, 24) || '알림'))) + (n.orderId ? ' - 주문번호 : ' + n.orderId : ''));
  const fillNote = n => {
    if (n.kind === 'note') return n.text || '';
    if (n.body !== undefined) return n.body;
    const o = n.orderId ? PW.order(n.orderId) : null, m = PW.member(n.memberId) || {};
    return String(n.text || '').replace(/#\{([^}]+)\}/g, (_, k) => ({ 이름: m.name, 사서함: m.box, 주문번호: n.orderId, 택배사: o && o.krCarrier, 운송장: o && o.krTracking, 금액: o ? won(PW.due(o) || (o.fees && o.fees.total)) : '' })[k] || '');
  };
  /* 번호 칸 검색은 그 번호만(1 을 찾는데 10~16 이 딸려 나오지 않게) */
  const hasNo = (v, q) => !String(q || '').trim() || String(v) === String(q).trim().replace(/^0+(?=\d)/, '');
  const onlyNum = v => String(v || '').replace(/\D/g, '');
  const telShow = v => /\*/.test(String(v || '')) ? String(v) : onlyNum(v);   // 가린 번호(010-****-1234)는 별표째 보여 줌 — 숫자만 남기면 0101234 같은 가짜 번호로 보임(12/16)
  const hyphen = d => (/^01\d{8,9}$/.test(d) ? d.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3') : d);
  /* 예치금 장부 사용구분 글: 공용(PW.ledgerKindName) 하나. 구매대행 상품취소 환불은 아름 글자 「구매상품 환불」 */
  const kindName = l => (l && l.sub === 'BUY_ITEM_CANCEL' && !l.kindName ? '구매상품 환불' : PW.ledgerKindName ? PW.ledgerKindName(l) : (l && l.kind) || '');   // 앞 차수에 쌓인 줄(kindName 없음)만 화면에서 채움
  /* 예치금 장부 내용 글(5차): 공용 PW.ledgerMemo — 결제 사용 줄 「결제비용 사용 - 번호」, 구매 상품취소 환불은 두 몫(l.parts), 그 밖은 적어 둔 글 */
  const ledMemo = l => (PW.ledgerMemo ? PW.ledgerMemo(l) : (l && l.memo) || '');
  const ledMemoHtml = l => (l && l.parts && l.parts.length ? l.parts.map(x => `${esc(x.name)} <b>${num(x.amount)}</b>`).join('<br>') : esc(ledMemo(l)));
  const memberOf = id => PW.member(id) || { name: '(없는 회원)', loginId: '', box: '', grade: 1, balance: 0, point: 0 };
  const mlink = m => `<a data-mem="${m.id}"><b>${esc(m.name)}</b></a> <span>(${esc(m.loginId)})</span>`;

  function bind(root) {
    const go = () => { const v = {}; $$('.search [name]', root).forEach(e => { if (e.value !== '') v[e.name] = e.value; }); ADM.go(curId(), v); };
    $$('[data-go]', root).forEach(b => (b.onclick = go));
    $$('.search input', root).forEach(i => (i.onkeydown = e => { if (e.key === 'Enter') go(); }));
    $$('[data-clr]', root).forEach(x => (x.onclick = () => { $(`[name=${x.dataset.clr}]`, root).value = ''; }));
    $$('[data-all]', root).forEach(c => (c.onchange = () => $$('.ck:not([disabled])', root).forEach(x => (x.checked = c.checked))));
    $$('[data-mem]', root).forEach(a => (a.onclick = () => ADM.pop.memberMenu(a.dataset.mem)));
  }
  const checked = root => $$('.ck:checked', root).map(x => x.value);
  const pager = (rows, p, d) => ADM.paginate(rows, p.page, size(p, d));
  const tbl = (head, body, cls) => `<div class="tablewrap ${cls || ''}"><table class="list"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
  const empty = (cols, t) => `<tr><td colspan="${cols}" class="l">${t || '자료가 없습니다.'}</td></tr>`;
  const ckAll = t => `<input type="checkbox" data-all> ${t}`;
  /* 여러 건을 하나씩 처리하고 결과를 모아 알림: 공용이 {ok:false, why} 를 돌려주면 그 까닭을 그대로 보이고 성공 문구는 성공한 만큼만 */
  function batch(ids, fn, okText) {
    let n = 0; const why = [];
    ids.forEach(id => { const r = fn(id); if (r && r.ok === false) why.push((memberOf(id).name || id) + ': ' + (r.why || '처리하지 못했습니다')); else n++; });
    /* 알림 칸이 하나라 성공 글과 실패 글을 한 줄에 함께(4차 q6 표1-15: 성공 글이 실패 글에 덮였음) */
    if (why.length) ADM.toast((n ? okText(n) + ' · ' : '') + `${why.length}건 처리하지 못했습니다 — ${why.slice(0, 3).join(' / ')}`, true);
    else if (n) ADM.toast(okText(n));
    return n;
  }

  /* 회원 찾기(아름 Mem 검색): [회원아이디▼][검색어][검색] [= 회원 선택▼] — 고르면 바로 담김. nameEl 에 이름을 보여 줌 */
  function picker(root, opt) {
    opt = opt || {}; const ids = (opt.init || []).slice();
    root.innerHTML = `<div class="mem-pick"><select class="pk-by"><option value="id">회원아이디</option><option value="name">회원이름</option><option value="box">사서함번호</option></select> <input class="pk-q" style="width:260px"> <button type="button" class="btn gray pk-find">검색</button> &nbsp; <select class="pk-res"><option value="">= 회원 선택</option></select></div>`;
    const draw = () => {
      if (!opt.nameEl) return;
      opt.nameEl.innerHTML = opt.multi
        ? ids.map(id => { const m = memberOf(id); return `<span class="tag">${esc(m.name)} (${esc(m.loginId)})<button type="button" data-rm="${id}">×</button></span>`; }).join(' ')
        : ids.map(id => { const m = memberOf(id); return `${esc(m.name)} (${esc(m.loginId)}) <span class="muted">현재 예치금 ${won(m.balance)}</span>`; }).join('');
      $$('[data-rm]', opt.nameEl).forEach(b => (b.onclick = () => { ids.splice(ids.indexOf(b.dataset.rm), 1); draw(); if (opt.onChange) opt.onChange(ids); }));
    };
    $('.pk-find', root).onclick = () => {
      const by = $('.pk-by', root).value, q = $('.pk-q', root).value.trim();
      if (!q) return ADM.toast('검색어를 입력해 주십시오', true);
      const list = PW.activeMembers().filter(m => has(by === 'id' ? m.loginId : by === 'name' ? m.name : m.box, q)).slice(0, 50);
      $('.pk-res', root).innerHTML = '<option value="">= 회원 선택</option>' + list.map(m => `<option value="${m.id}">${esc(m.name)} (${esc(m.loginId)})</option>`).join('');
      if (!list.length) ADM.toast('검색된 회원이 없습니다', true);
    };
    $('.pk-q', root).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('.pk-find', root).click(); } };
    $('.pk-res', root).onchange = e => {
      const v = e.target.value; if (!v) return;
      if (opt.multi) { if (ids.indexOf(v) >= 0) return ADM.toast('이미 추가된 회원입니다', true); ids.push(v); } else { ids.length = 0; ids.push(v); }
      draw(); if (opt.onChange) opt.onChange(ids);
    };
    draw(); return { get: () => ids.slice() };
  }

  /* 화면 안에서 자료가 바뀌면 다시 그려야 하는 팝업 조각 */
  const live = [];
  PW.on(() => { for (let i = live.length - 1; i >= 0; i--) { if (!document.body.contains(live[i].el)) live.splice(i, 1); else live[i].fn(); } });
  const liveBox = (el, fn) => { live.push({ el, fn }); fn(); };

  /* ================= 팝업 ================= */
  /* 회원 말풍선(MemPopMenu_S) */
  ADM.pop.memberMenu = function (id) {
    const m = memberOf(id);
    const items = [['info', '회원정보보기'], ['note', '알림메시지'], ['sms', 'SMS발송'], ['orders', '주문내역'], ['pay', '입금(결제)확인'], ['use', '예치금 사용내역'], ['dep', '예치금 적립/차감'], ['cp', '쿠폰발급'], ['cplist', '쿠폰발급내역'], ['login', '로그인 대행(고객 사이트 열기)']].concat(ADM.pop.senders ? [['snd', '운송장 발송자'], ['fav', '자주 쓰는 HS 품목']] : []);   // 7차 g3: 아름에 없는 것은 끝에
    const body = ADM.modal('회원 메뉴', `<h3 style="margin:0 0 8px">${esc(m.name)} (예치금: ${won(m.balance)})</h3><ul class="mem-menu"><li>- 사서함번호 : ${esc(m.box)}</li>${items.map(a => `<li>- <a data-m="${a[0]}">${a[1]}</a></li>`).join('')}</ul>`, { width: 360 });
    $$('[data-m]', body).forEach(a => (a.onclick = () => { ADM.closeModal(body); act(a.dataset.m, id); }));
  };
  function act(a, id) {
    const m = PW.member(id); if (!m) return;
    if (a === 'info' || a === 'edit') ADM.pop.member(id);
    else if (a === 'note') ADM.pop.noteSend(id);
    else if (a === 'sms') ADM.pop.smsTo(id);
    else if (a === 'orders') ADM.go('order/all', { login: m.loginId });
    else if (a === 'pay') ADM.go('order/pay', { sk: 'B', sv: m.loginId });
    else if (a === 'use' || a === 'ledger') ADM.go('member/depuse', { loginId: m.loginId });
    else if (a === 'dep') ADM.pop.deposit(id);
    else if (a === 'pt') ADM.pop.point(id);
    else if (a === 'cp') ADM.pop.couponIssue('member', id);
    else if (a === 'cplist') ADM.go('coupon/list', { usable: 'A', loginId: m.loginId });
    else if (a === 'login') loginAs(id);
    else if (a === 'leave') leave(id);
    else if (a === 'snd' && ADM.pop.senders) ADM.pop.senders(id);
    else if (a === 'fav' && ADM.pop.favHs) ADM.pop.favHs(id);
  }
  /* 로그인 대행: 같은 사이트 탭을 여는 순간 이 탭의 sessionStorage 가 복사되므로, 로그인 표시를 잠깐 넣고 연 뒤 지움 */
  function loginAs(id) {
    const m = PW.member(id); if (m.left) return ADM.toast('탈퇴한 회원입니다', true);
    try { sessionStorage.setItem('pw_v2_me', m.id); } catch (e) { return ADM.toast('이 브라우저에서는 로그인 대행을 열 수 없습니다. 고객 사이트 로그인 화면에 아이디 ' + m.loginId + ' 를 넣어 주십시오', true); }
    const w = window.open('../mypage.html', '_blank');
    sessionStorage.removeItem('pw_v2_me');
    if (!w) ADM.toast('팝업이 막혔습니다. 허용한 뒤 다시 눌러 주십시오', true); else ADM.toast(m.name + ' 님으로 고객 사이트를 열었습니다');
  }
  function leave(id) {
    const m = PW.member(id), open = PW.openOrdersOf(id).length;
    const warn = (open ? `\n※ 진행 중인 주문 ${open}건이 있습니다.` : '') + (m.balance > 0 ? `\n※ 예치금 잔액 ${won(m.balance)} 이 남아 있습니다.` : '');
    if (!confirm(`선택 회원을 탈퇴시키시겠습니까?${warn}`)) return;
    if (ADM.say(PW.leaveMember(id, '관리자 처리', ADM.ME))) ADM.toast('탈퇴 처리했습니다');
  }
  ADM.pop.smsTo = function (id) {
    const m = PW.member(id);
    if (ADM.pop.sms) return ADM.pop.sms(id);
    const body = ADM.modal('SMS 발송 — ' + m.name, `<table class="form"><tr><th>받는 사람</th><td>${esc(m.name)} ${esc(m.phone)}</td></tr><tr><th>내용</th><td><textarea id="smsT" style="width:100%;min-height:90px"></textarea></td></tr></table><div class="modal__foot"><button class="btn fill lg" id="smsGo">전송하기</button><button class="btn lg" data-close>닫기</button></div>`, { width: 520 });
    $('#smsGo', body).onclick = () => { const t = $('#smsT', body).value.trim(); if (!t) return ADM.toast('내용을 적어 주십시오', true); if (PW.sendSms) { if (!ADM.say(PW.sendSms(id, t, { by: ADM.ME }))) return; } else PW.sendNote(id, 'SMS 문자', t, ADM.ME); ADM.toast('보냈습니다'); ADM.closeModal(body); };
  };

  /* 예치금 등록(DepositUse_W) */
  ADM.pop.deposit = function (memberId) {
    const body = ADM.modal('■ 예치금 등록', `<table class="form mem-arum"><tr><th>회원검색</th><td><div id="dpPick"></div></td></tr><tr><th>회원이름</th><td id="dpName">&nbsp;</td></tr><tr><th>내용</th><td><input id="dpMemo" class="mem-wide"></td></tr><tr><th>금액</th><td>₩ <select id="dpSign" style="width:56px"><option value="1">+</option><option value="-1">-</option></select> <input id="dpAmt" type="number" min="1" style="width:260px"></td></tr></table><div class="modal__foot"><button class="btn fill" id="dpSave">저 장</button><button class="btn" data-close>닫 기</button></div>`, { width: 800 });
    let cur = memberId || '';
    picker($('#dpPick', body), { init: cur ? [cur] : [], nameEl: $('#dpName', body), onChange: ids => { cur = ids[0] || ''; } });
    $('#dpSave', body).onclick = () => {
      const m = PW.member(cur), amt = +String($('#dpAmt', body).value || '').replace(/,/g, '') || 0, memo = $('#dpMemo', body).value.trim(), sign = $('#dpSign', body).value === '1' ? 1 : -1;
      if (!m) return ADM.toast('회원을 선택해 주십시오', true);
      if (!memo) return ADM.toast('내용을 입력해 주십시오', true);
      if (amt <= 0) return ADM.toast('금액은 0보다 커야 합니다', true);
      if (!Number.isInteger(amt)) return ADM.toast('금액은 원 단위 정수로 입력해 주십시오', true);   // 9차(s4): 소수를 몰래 반올림하지 않음
      if (sign < 0 && m.balance < amt) return ADM.toast(`예치금이 ${won(amt - m.balance)} 모자랍니다`, true);
      PW.adjustDeposit(m.id, sign * amt, memo, 'ADJ');
      ADM.toast(`${m.name} 님 예치금 ${sign > 0 ? '+' : '-'}${won(amt)} → 잔액 ${won(PW.member(m.id).balance)}`); ADM.closeModal(body);
    };
  };
  /* 포인트: 결제 적립률(등급)과 내역 — 결제완료 때 공용이 쌓고 결제취소 때 회수한다(PW.pointFor · PW.pointLog) */
  const pointRule = id => {
    const m = memberOf(id), g = PW.grade(m.grade), rate = g && PW.gradeOn(g) ? +g.pointRate || 0 : 0;
    return rate ? `결제 적립 ${rate}% (${lvl(m.grade)}) — 10,000원 결제에 ${num(PW.pointFor ? PW.pointFor(id, 10000) : Math.floor(100 * rate))}P` : `결제 적립 없음 (${lvl(m.grade)} 적립률 0%)`;
  };
  const pointTable = (id, n) => {
    const pts = (PW.pointLog ? PW.pointLog(id) : PW.db.points.filter(x => x.memberId === id)).slice(-n).reverse();
    return tbl(['일자', '포인트', '잔액', '내용', '주문번호'], pts.map(l => `<tr><td>${esc(l.at)}</td><td class="r"><b class="${l.amount < 0 ? 'red' : ''}">${l.amount > 0 ? '+' : ''}${num(l.amount)}</b></td><td class="r">${num(l.balance)}</td><td class="l">${esc(l.memo)}</td><td>${l.orderId ? `<a href="#/order/view?id=${encodeURIComponent(l.orderId)}">${esc(l.orderId)}</a>` : ''}</td></tr>`).join('') || empty(5, '포인트 내역이 없습니다.'));
  };
  /* 포인트 적립/차감 */
  ADM.pop.point = function (memberId) {
    const m = memberOf(memberId);
    const body = ADM.modal('■ 포인트 적립/차감 — ' + m.name, `<table class="form mem-arum"><tr><th>현재 포인트</th><td>${num(m.point)} P <span class="muted">· ${esc(pointRule(memberId))}</span></td></tr><tr><th>내용 *</th><td><input id="ptMemo" class="mem-wide"></td></tr><tr><th>포인트 *</th><td><select id="ptSign" style="width:56px"><option value="1">+</option><option value="-1">-</option></select> <input id="ptAmt" type="number" min="1" style="width:200px"> P</td></tr></table><div class="modal__foot"><button class="btn fill" id="ptSave">저 장</button><button class="btn" data-close>닫 기</button></div>
      <div class="mem-sec"><h4>포인트 내역 (최근 20건)</h4>${pointTable(memberId, 20)}</div>`, { width: 700 });
    $('#ptSave', body).onclick = () => {
      const amt = Math.round(+$('#ptAmt', body).value || 0); if (amt <= 0) return ADM.toast('포인트는 0보다 커야 합니다', true);
      if (!$('#ptMemo', body).value.trim()) return ADM.toast('내용을 입력해 주십시오', true);
      if (ADM.say(PW.addPoint(memberId, +$('#ptSign', body).value * amt, $('#ptMemo', body).value.trim(), ADM.ME))) { ADM.toast('저장했습니다'); ADM.closeModal(body); }
    };
  };

  /* 회원정보 수정(Mem_W) — 위쪽은 아름 그대로, 아래에 포스트윙에만 있는 칸을 덧붙임 */
  const DOMAINS = ['chol.com', 'dreamwiz.com', 'empal.com', 'freechal.com', 'gmail.com', 'hanafos.com', 'hanmail.net', 'hanmir.com', 'hitel.net', 'intizen.com', 'lycos.co.kr', 'netian.com', 'paran.com', 'naver.com', 'hotmail.com', 'nate.com', 'korea.com', 'yahoo.co.kr'];
  /* ---------- 사업자등록증 확인(간편 가입의 사업자 회원: 등록증 파일만 받고 직원이 보고 등록·미등록) ---------- */
  const BIZ_CLS = { NONE: 'muted', WAIT: 'red', OK: 'blue', NO: 'red' };
  const bizBadge = m => { const st = PW.bizState(m); return st ? `<b class="${BIZ_CLS[st]}">${esc(PW.BIZ_STATE[st])}</b>` : ''; };
  const docUrl = d => new Promise(ok => {
    const s = String((d && d.data) || '');
    /* 12/16 보안: 사진·PDF 만 엶(고객이 형식을 속여 올린 HTML 이 관리자 주소에서 열리지 않게) */
    if (!/^data:/.test(s)) return ok(/^(https:\/\/api\.postwing\.co\.kr|http:\/\/localhost:\d+)?\/api\/files\/f[0-9a-f]{32}$/.test(s) ? s : '');
    if (!/^data:(image\/(png|jpe?g|gif|webp)|application\/pdf);base64,/.test(s)) return ok('');
    fetch(s).then(r => r.blob()).then(b => ok(/^(image\/(png|jpeg|jpg|gif|webp)|application\/pdf)$/.test(b.type) ? URL.createObjectURL(b) : '')).catch(() => ok(''));
  });
  function bizBox(el, id) {
    const draw = () => {
      const m = memberOf(id), st = PW.bizState(m), d = m.bizDoc || {}, v = k => esc(m[k] || '');
      if (!PW.bizApplies(m)) { el.innerHTML = ''; return; }
      const isImg = /^image\//.test(d.type || '') || /^data:image\//.test(d.data || '');
      el.innerHTML = `<div class="mem-sec" id="bizSec"><h4>사업자등록증 확인 — ${bizBadge(m)}${m.bizCheckedAt ? ` <span class="muted">${esc(m.bizCheckedAt)} ${esc(m.bizCheckedBy || '')}</span>` : ''}</h4>
        <table class="form"><tr><th>올린 파일</th><td colspan="3">${d.data ? `<b>${esc(d.name || '사업자등록증')}</b> <span class="muted">${esc(d.at || '')} · ${isImg ? '사진' : 'PDF'}</span> <button type="button" class="btn" data-bz="view">보기</button> <button type="button" class="btn" data-bz="down">내려받기</button>` : '<span class="red">올린 등록증이 없습니다</span>'}
          <label class="btn" style="margin-left:8px">대신 올리기<input type="file" accept="image/*,application/pdf" data-bz="file" style="display:none"></label></td></tr>
        ${d.data && isImg ? `<tr><th>미리보기</th><td colspan="3"><img data-bz="img" alt="사업자등록증" style="max-width:420px;max-height:420px;border:1px solid #ddd;cursor:zoom-in"></td></tr>` : ''}
        <tr><th class="req">사업자등록번호</th><td><input name="bzNo" value="${v('bizNo')}" placeholder="000-00-00000" maxlength="12"></td><th class="req">상호</th><td><input name="bzName" value="${esc(m.bizName || m.name || '')}"></td></tr>
        <tr><th>대표자</th><td><input name="bzCeo" value="${v('ceo')}"></td><th>사업장 주소</th><td><input name="bzAddr" value="${esc(m.bizAddr || '')}" style="width:100%"></td></tr>
        <tr><th>메모 · 반려 사유</th><td colspan="3"><input name="bzMemo" value="${v('bizMemo')}" style="width:100%" placeholder="미등록(반려)일 때 고객에게 보낼 사유"></td></tr>
        ${(m.bizLog || []).length ? `<tr><th>처리 기록</th><td colspan="3" class="muted">${(m.bizLog || []).slice(-5).reverse().map(x => `${esc(x.at)} ${esc(x.by)} · ${esc(x.text)}`).join('<br>')}</td></tr>` : ''}</table>
        <div class="btnrow right" style="margin-top:6px"><button type="button" class="btn fill" data-bz="OK">등록(확인)</button><button type="button" class="btn red" data-bz="NO">미등록(반려)</button>${st === 'OK' || st === 'NO' ? '<button type="button" class="btn" data-bz="WAIT">확인 대기로 되돌림</button>' : ''}</div></div>`;
      const img = $('[data-bz=img]', el); if (img) docUrl(d).then(u => { img.src = u; img.onclick = () => window.open(u, '_blank'); });
      const vw = $('[data-bz=view]', el); if (vw) vw.onclick = () => docUrl(d).then(u => { if (!u || !window.open(u, '_blank')) ADM.toast('파일을 열지 못했습니다. 팝업 허용 뒤 다시 눌러 주십시오', true); });
      const dn = $('[data-bz=down]', el); if (dn) dn.onclick = () => docUrl(d).then(u => { if (!u) return ADM.toast('파일을 내려받지 못했습니다', true); const a = document.createElement('a'); a.href = u; a.download = d.name || ('사업자등록증_' + (m.loginId || '')); document.body.appendChild(a); a.click(); a.remove(); });
      $('[data-bz=file]', el).onchange = e => {
        const f = e.target.files[0]; if (!f) return;
        if (f.size > 6 * 1024 * 1024) return ADM.toast('파일은 6MB 까지 올릴 수 있습니다', true);
        const rd = new FileReader(); rd.onload = () => { if (ADM.say(PW.setBizDoc(id, { name: f.name, type: f.type, data: rd.result }, ADM.ME))) { ADM.toast('등록증을 올렸습니다 · 확인 대기'); draw(); } }; rd.readAsDataURL(f);
      };
      $$('[data-bz=OK],[data-bz=NO],[data-bz=WAIT]', el).forEach(b => (b.onclick = () => {
        const g = n => $(`[name=${n}]`, el).value.trim(), to = b.dataset.bz;
        if (to === 'NO' && !confirm('미등록(반려) 처리하고 고객에게 사유를 알릴까요?')) return;
        const r = PW.setBizState(id, to, { bizNo: g('bzNo'), bizName: g('bzName'), ceo: g('bzCeo'), addr: g('bzAddr'), memo: g('bzMemo') }, ADM.ME);
        if (ADM.say(r)) { ADM.toast(to === 'OK' ? '사업자 회원으로 등록했습니다 · 고객에게 알림' : to === 'NO' ? '미등록(반려) 처리했습니다 · 고객에게 사유 알림' : '확인 대기로 되돌렸습니다'); draw(); const ex = $('[name=bizNo]', el.parentNode); if (ex && to === 'OK') ex.value = memberOf(id).bizNo || ''; const bs = $('#mgBizSt', el.parentNode); if (bs) bs.innerHTML = bizBadge(memberOf(id)); }
      }));
    };
    draw();
  }
  ADM.pop.member = function (id) {
    const m = PW.member(id); if (!m) return;
    const [eId, eDom] = String(m.email || '').split('@'), v = k => esc(m[k] || '');
    const html = `<table class="form mem-arum mem-4"><tr><th colspan="4" class="mem-head">회원 정보</th></tr>
      <tr><th class="req">이름</th><td><input name="name" value="${v('name')}" placeholder="한글이름(필수)" maxlength="40" style="width:136px"> 사서함번호 : <input name="box" value="${v('box')}" maxlength="10" style="width:96px"></td><th class="req">영문이름</th><td><input name="nameEn" value="${v('nameEn')}" placeholder="영문이름(필수)" maxlength="40" style="width:136px"></td></tr>
      <tr><th class="req">아이디</th><td><b>${esc(m.loginId)}</b></td><th class="req">회원등급 / 승인여부</th><td><select name="grade">${ADM.opts(gradeOpts(m.grade), m.grade, '= 선택')}</select> <select name="approved">${ADM.opts([['Y', '승인'], ['N', '미승인']], m.approved === false ? 'N' : 'Y')}</select></td></tr>
      <tr><th class="req">휴대폰</th><td><input name="phone" value="${esc(telShow(m.phone))}" maxlength="20" style="width:136px"></td><th>비밀번호변경</th><td><input name="pw" type="password" maxlength="20" style="width:96px" autocomplete="new-password"></td></tr>
      <tr><th class="req">이메일</th><td colspan="3"><input name="emailId" value="${esc(eId || '')}" style="width:130px"> @ <input name="emailDom" value="${esc(eDom || '')}" style="width:130px"> <select id="mgDom"><option value="">직접입력</option>${DOMAINS.map(d => `<option>${d}</option>`).join('')}</select></td></tr>
      <tr><th>수신 및 이용동의</th><td colspan="3"><label><input type="checkbox" name="kakaoOk" ${m.kakaoOk === false ? '' : 'checked'}> 카카오톡 이용 동의</label> &nbsp; &nbsp; <label><input type="checkbox" name="smsOk" ${m.smsOk === false ? '' : 'checked'}> SMS 수신동의</label> &nbsp; &nbsp; <label><input type="checkbox" name="emailOk" ${m.emailOk === false ? '' : 'checked'}> 이메일 수신동의</label></td></tr>
      <tr><th>추천인</th><td colspan="3" data-noi18n>${esc(m.recommender || '-')}</td></tr>
      <tr><th>메모</th><td colspan="3"><textarea name="memo" rows="10" style="width:100%;min-height:150px">${v('memo')}</textarea></td></tr></table>
      <table class="form mem-arum mem-4" style="margin-top:20px"><tr><th colspan="4" class="mem-head">회원 통계</th></tr>
      <tr><th>가입일자</th><td>${v('joined')}</td><th>최근접속일자</th><td>${v('lastLogin')}</td></tr>
      <tr><th>예치금</th><td><b class="blue" id="mgBal"></b></td><th>포인트</th><td><b id="mgPt"></b></td></tr></table>
      <div class="modal__foot"><button class="btn fill" id="mgSave">저 장</button><button class="btn" data-close>닫 기</button></div>
      <div id="mgExtra"></div><div id="mgLive"></div>`;
    const body = ADM.modal('■ 회원정보 수정', html, { width: 1000 });
    $('#mgDom', body).onchange = e => { if (e.target.value) $('[name=emailDom]', body).value = e.target.value; };
    const g = (k, root) => { const e = $(`[name=${k}]`, root || body); return e.type === 'checkbox' ? e.checked : e.value.trim(); };
    $('#mgSave', body).onclick = () => {
      const patch = { name: g('name'), nameEn: g('nameEn'), grade: +g('grade'), approved: g('approved') !== 'N', email: g('emailId') ? g('emailId') + '@' + g('emailDom') : '', kakaoOk: g('kakaoOk'), smsOk: g('smsOk'), emailOk: g('emailOk'), memo: g('memo') };
      const cur = memberOf(id);   // 저장 순간의 회원(다른 탭이 저장해 자료가 새로 읽혔을 수 있음)
      if (g('box') !== String(cur.box || '')) patch.box = g('box');        // 바뀐 칸만 보냄(안 바꾼 사서함·휴대폰이 중복 검사에 걸리지 않게)
      /* 휴대폰 칸은 아름처럼 숫자만 보임 — 숫자가 달라졌을 때만 보내고, 저장 꼴(010-0000-0000)은 다른 화면과 같게 맞춤 */
      if (/\*/.test(g('phone')) && g('phone') !== telShow(m.phone)) return ADM.toast('휴대폰 번호를 바꾸려면 별표 없이 전체 번호를 적어 주십시오', true);   // 가린 값을 일부만 고친 것은 저장하지 않고 알림
      if (!/\*/.test(g('phone')) && onlyNum(g('phone')) !== onlyNum(cur.phone)) patch.phone = hyphen(onlyNum(g('phone'))) || g('phone');
      if (!patch.name) return ADM.toast('이름을 입력해 주십시오', true);
      if (!patch.nameEn) return ADM.toast('영문이름을 입력해 주십시오', true);
      if (!patch.grade) return ADM.toast('회원등급을 선택해 주십시오', true);
      const pw = g('pw'); if (pw) { const bad = PW.pwWhy ? PW.pwWhy(pw) : (pw.length < 6 || pw.length > 20 ? '비밀번호는 6~20자로 입력해 주십시오' : ''); if (bad) return ADM.toast(bad, true); patch.pw = pw; }
      const gradeFrom = +cur.grade, r = PW.updateMember(id, patch, ADM.ME);
      if (!ADM.say(r)) return;
      /* 등급을 바꾸면 공용이 목록 [등급변경]과 같은 알림을 냄(올림 = 회원등업 알림, 내림 = 쪽지) — 저장 글에 함께 알림 */
      ADM.toast('회원 정보를 저장했습니다' + (r.gradeChanged ? ` · 등급 ${lvl(gradeFrom)} → ${lvl(patch.grade)} 변경 알림을 보냈습니다` : ''));
      ADM.closeModal(body);
    };
    /* 아름에 없는 칸(포스트윙 추가): 통관·사업자·인보이스·주소 */
    $('#mgExtra', body).innerHTML = `<div class="mem-sec"><h4>추가 정보 (포스트윙)</h4><table class="form">
      <tr><th>개인/사업자</th><td><select name="kind">${ADM.opts([['person', '개인'], ['biz', '사업자']], m.kind)}</select></td><th>개인통관고유부호</th><td><input name="pccc" value="${v('pccc')}"></td></tr>
      <tr><th>사업자등록번호</th><td><input name="bizNo" value="${v('bizNo')}"></td><th>사업자등록증</th><td>${PW.bizApplies(m) ? '<span id="mgBizSt">' + bizBadge(m) + '</span> <span class="muted">(아래 「사업자등록증 확인」)</span>' : '<span class="muted">등록증 없음</span>'}</td></tr>
      <tr><th>영문 상호</th><td><input name="bizNameEn" value="${v('bizNameEn')}"></td><th>세금계산서 이메일</th><td><input name="taxEmail" value="${v('taxEmail')}"></td></tr>
      <tr><th>영문 사업자 주소</th><td colspan="3"><input name="bizAddrEn" value="${v('bizAddrEn')}" style="width:500px"></td></tr>
      <tr><th>주소</th><td colspan="3"><input name="zip" value="${v('zip')}" style="width:70px"> <input name="addr" value="${v('addr')}" style="width:420px"></td></tr>
      <tr><th>영문 주소(인보이스)</th><td colspan="3"><input name="addrEn" value="${v('addrEn')}" style="width:500px"></td></tr>
      <tr><th>담당자</th><td><input name="manager" value="${esc(typeof m.manager === 'string' ? m.manager : (m.manager && m.manager.name) || '')}"></td><th>담당자 휴대폰</th><td><input name="managerPhone" value="${esc(telShow(m.managerPhone))}" maxlength="20" placeholder="01000000000"> <span class="muted" id="mgNtc"></span></td></tr>
      <tr><th>주로 쓰는 판매처</th><td colspan="3"><input name="shops" value="${esc((m.shops || []).join(', '))}" placeholder="쉼표로 나눔" style="width:500px"></td></tr>
      ${PW.mkSetStudent ? `<tr><th>주문 자동처리</th><td colspan="3"><label><input type="checkbox" id="mgStudent" ${m.student ? 'checked' : ''}> 수강생 (켜면 마이페이지에 「주문 자동처리」가 보입니다)</label>${PW.db.settings.mkOpenAll ? ' <span class="muted">· 지금은 모든 회원에게 열려 있음</span>' : ''}</td></tr>` : ''}</table>
      <div class="btnrow right" style="margin-top:6px"><button class="btn fill" id="mgSave2">추가 정보 저장</button></div></div><div id="mgBiz"></div>`;
    bizBox($('#mgBiz', body), id);
    const stu = $('#mgStudent', body);   // 수강생(주문 자동처리) 켜기·끄기 — 바로 저장
    if (stu) stu.onchange = () => { if (ADM.say(PW.mkSetStudent(id, stu.checked, ADM.ME))) ADM.toast(stu.checked ? '수강생으로 켰습니다 · 주문 자동처리를 쓸 수 있습니다' : '수강생을 껐습니다'); else stu.checked = !stu.checked; };
    $('#mgSave2', body).onclick = () => {
      const ex = $('#mgExtra', body);
      const patch = { kind: g('kind', ex), pccc: g('pccc', ex).toUpperCase(), bizNo: g('bizNo', ex), bizNameEn: g('bizNameEn', ex), taxEmail: g('taxEmail', ex), bizAddrEn: g('bizAddrEn', ex), zip: g('zip', ex), addr: g('addr', ex), addrEn: g('addrEn', ex), manager: g('manager', ex), shops: g('shops', ex).split(',').map(s => s.trim()).filter(Boolean) };
      const cur = memberOf(id), mp = onlyNum(g('managerPhone', ex));
      if (!/\*/.test(g('managerPhone', ex)) && mp !== onlyNum(cur.managerPhone)) patch.managerPhone = hyphen(mp);   // 회원 전화가 휴대폰이 아니면(사업자 대표번호) 알림이 이 번호로 나감
      if (ADM.say(PW.updateMember(id, patch, ADM.ME))) { ADM.toast('추가 정보를 저장했습니다'); ntc(); }
    };
    /* 알림(카카오톡·문자)이 실제로 가는 번호를 담당자 휴대폰 칸 옆에 보여 줌 */
    const ntc = () => { const mm = memberOf(id), to = PW.noticePhone ? PW.noticePhone(mm) : mm.phone, ok = /^01\d{8,9}$/.test(onlyNum(to)); const el = $('#mgNtc', body); if (el) { el.textContent = ok ? '알림 받는 번호 ' + onlyNum(to) : '알림 받을 휴대폰 번호가 없습니다'; el.className = ok ? 'muted' : 'red'; } };
    ntc();
    liveBox($('#mgLive', body), () => {
      const m = memberOf(id), orders = PW.myOrders(id), open = PW.openOrdersOf(id).length;
      $('#mgBal', body).textContent = won(m.balance); $('#mgPt', body).textContent = num(m.point) + ' P';
      const cps = (m.coupons || []), led = PW.db.ledger.filter(x => x.memberId === id).slice(-5).reverse();
      $('#mgLive', body).innerHTML = `
        <div class="mem-sec"><h4>예치금 · 포인트 · 주문 (주문 ${orders.length}건 · 진행 ${open}건 · ${esc(pointRule(id))})</h4><div class="btnrow"><button class="btn" data-a="dep">예치금 넣기/빼기</button><button class="btn" data-a="pt">포인트 적립/차감</button><button class="btn" data-a="orders">주문보기</button></div>
          <div class="grid2" style="margin-top:6px"><div>${tbl(['일자', '구분', '금액', '잔액', '내용'], led.map(l => `<tr><td>${esc(l.at)}</td><td>${esc(kindName(l))}</td><td class="r">${num(l.amount)}</td><td class="r">${num(l.balance)}</td><td class="l">${ledMemoHtml(l)}</td></tr>`).join('') || empty(5, '예치금 내역이 없습니다.'))}</div>
          <div>${pointTable(id, 5)}</div></div></div>
        <div class="mem-sec"><h4>쿠폰함 (${PW.myCoupons(id, true).length}장 사용가능)</h4><div class="btnrow"><button class="btn" data-a="cp">쿠폰발급</button></div>
          ${tbl(['쿠폰종류 (발급구분)', '금액', '유효일자', '사용여부', '발급일자', '-'], cps.map(c => `<tr><td>배송비용 (${esc(PW.COUPON_ISSUE[c.src] || c.src)}) <span class="muted">${esc(c.name || '')}</span></td><td>${esc(PW.couponText(c))}</td><td>${esc(c.expires)}</td><td>${esc(PW.COUPON_STATE[PW.couponState(c)])}${c.orderId ? ' (' + esc(c.orderId) + ')' : ''}</td><td>${esc(c.issuedAt)}</td><td>${PW.couponState(c) === 'OK' ? `<button class="btn red" data-cc="${c.id}">삭제</button>` : ''}</td></tr>`).join('') || empty(6, '쿠폰이 없습니다.'))}</div>
        ${ADM.pop.senders ? `<div class="mem-sec"><h4>운송장 발송자 (${(m.senders || []).length}개${(m.senders || []).some(x => x.always) ? ' · 상시 적용 ' + esc((m.senders.filter(x => x.always)[0] || {}).name || '') : ' · 회사 기본'}) · 자주 쓰는 HS (${(m.favHs || []).length}개)</h4><div class="btnrow"><button class="btn" data-a="snd">운송장 발송자</button><button class="btn" data-a="fav">자주 쓰는 HS 품목</button></div></div>` : ''}
        <div class="mem-sec"><h4>등록 상품 (${(m.regPros || []).length}건)</h4>${tbl(['상품코드', '상품명', '판매처', '통관 분류', '등록일'], (m.regPros || []).slice(-20).reverse().map(r => `<tr><td>${esc(r.code || '')}</td><td class="l">${esc(r.name || '')}</td><td>${esc(r.shop || '')}</td><td>${esc(r.customsId || '')}</td><td>${esc(String(r.created || '').slice(0, 10))}</td></tr>`).join('') || empty(5, '등록한 상품이 없습니다.'))}</div>
        <div class="mem-sec"><h4>장바구니 (${(m.cart || []).length}건)</h4>${tbl(['담은 곳', '상품', '옵션', '수량', '단가', '구간가·최소수량'], (m.cart || []).map(c => `<tr><td>${esc(c.src || '')}</td><td class="l">${esc(c.name || c.title || c.id || '')}</td><td>${esc(c.option || '')}</td><td>${num(c.qty)}</td><td class="r">${c.price !== undefined ? num(c.price) : ''}</td><td class="l">${c.tiers ? esc((c.tiers || []).map(t => (t.min !== undefined ? t.min + '개~' : '') + (t.price !== undefined ? t.price : '')).join(' / ')) : ''}${c.min ? ' · 최소 ' + esc(c.min) + '개' : ''}</td></tr>`).join('') || empty(6, '장바구니가 비어 있습니다.'))}</div>
        <div class="mem-sec"><h4>주소록 (${(m.addrBook || []).length}건)</h4>${tbl(['이름', '별칭', '구분', '연락처', '우편번호', '주소', '-'], (m.addrBook || []).map(a => `<tr><td>${esc(a.name)}</td><td>${esc(a.label)}</td><td>${esc(PW.DEST[a.type] || '일반 배송지')}</td><td>${esc(a.phone)}</td><td>${esc(a.zip)}</td><td class="l">${esc(a.addr)}</td><td><button class="btn red" data-ad="${esc(a.id)}">삭제</button></td></tr>`).join('') || empty(7, '주소록이 비어 있습니다.'))}</div>`;
      $$('[data-a]', $('#mgLive', body)).forEach(b => (b.onclick = () => act(b.dataset.a, id)));
      $$('[data-cc]', body).forEach(b => (b.onclick = () => { if (confirm('선택 쿠폰을 삭제하시겠습니까?') && ADM.say(PW.cancelCoupon(id, b.dataset.cc, ADM.ME))) ADM.toast('삭제했습니다'); }));
      $$('[data-ad]', body).forEach(b => (b.onclick = () => { if (!confirm('이 주소를 삭제하시겠습니까?')) return; const mm = PW.member(id); mm.addrBook = mm.addrBook.filter(a => a.id !== b.dataset.ad); PW.save(); }));
    });
  };
  const KIND = { CHARGE: '예치금 충전', WITHDRAW: '예치금 환불', HOLD: '예치금 환불', USE: '결제비용 사용', REFUND: '결제비용 취소', ADJ: '관리자 예치금 적립/차감' };
  const KIND_FILTER = [['1', '예치금 충전'], ['2', '예치금 환불'], ['3', '결제비용 사용'], ['4', '결제비용 취소'], ['5', '관리자 예치금 결제'], ['6', '관리자 예치금 적립/차감'], ['7', '구매상품 환불']];
  const kindNo = l => l.sub === 'BUY_ITEM_CANCEL' ? '7' : ({ CHARGE: '1', WITHDRAW: '2', HOLD: '2', USE: '3', REFUND: '4', ADJ: '6' })[l.kind] === '4' && /구매/.test(l.memo || '') ? '7' : ({ CHARGE: '1', WITHDRAW: '2', HOLD: '2', USE: /관리자/.test(l.memo || '') ? '5' : '3', REFUND: '4', ADJ: '6' })[l.kind];

  /* 글 편집기(아름 알림메시지 본문의 편집기 자리): 바깥 프로그램 없이 글자 크기·굵게·밑줄·기울임·취소선·글자색·배경색·정렬 + 아래 Editor / HTML / TEXT 탭.
     → { text(): 꾸밈 뺀 글, html(): 걸러 낸 글, rich(): 꾸밈이 있는지, set(글, html) } */
  const cleanHtml = h => (PW.safeHtml ? PW.safeHtml(h) : esc(String(h || '').replace(/<[^>]*>/g, ''))).replace(/<\/?(?:form|input|button|select|textarea|meta|link|base|svg|math)\b[^>]*>/gi, '').replace(/<img\b(?![^>]*\ssrc="data:image\/(?:jpeg|png|gif|webp);base64,)[^>]*>/gi, '');   // 사진은 편집기 [사진]으로 넣은 것(data:image)만 남김
  const ED_FONTS = [['', '글꼴'], ['나눔고딕, NanumGothic, sans-serif', '나눔고딕'], ['맑은 고딕, Malgun Gothic, sans-serif', '맑은 고딕'], ['돋움, Dotum, sans-serif', '돋움'], ['굴림, Gulim, sans-serif', '굴림'], ['바탕, Batang, serif', '바탕'], ['궁서, Gungsuh, serif', '궁서'], ['Arial', 'Arial'], ['Tahoma', 'Tahoma'], ['Times New Roman', 'Times New Roman'], ['Verdana', 'Verdana']];
  const ED_PHOTO_MAX = 600, ED_HTML_MAX = 400000;   // 쪽지는 회원마다 한 건씩 쌓이므로 사진을 작게(긴 변 600) 줄이고 꾸민 글 길이를 막음
  function noteEditor(host) {
    host.innerHTML = `<div class="mem-ed"><div class="mem-ed__bar" role="toolbar" aria-label="글 편집 도구">
        <select data-edfont title="글꼴" aria-label="글꼴" data-noi18n>${ED_FONTS.map(x => `<option value="${esc(x[0])}">${esc(x[1])}</option>`).join('')}</select>
        <select data-edsize title="글자 크기" aria-label="글자 크기"><option value="2">9pt</option><option value="3">10pt</option><option value="4">12pt</option><option value="5">14pt</option><option value="6">18pt</option></select>
        <button type="button" data-edcmd="bold" title="굵게"><b>가</b></button><button type="button" data-edcmd="underline" title="밑줄"><u>가</u></button><button type="button" data-edcmd="italic" title="기울임"><i>가</i></button><button type="button" data-edcmd="strikeThrough" title="취소선"><s>가</s></button>
        <label class="mem-ed__color" title="글자색">가<input type="color" data-edcolor="foreColor" value="#e60012" aria-label="글자색"></label><label class="mem-ed__color mem-ed__bg" title="배경색">가<input type="color" data-edcolor="hiliteColor" value="#fff200" aria-label="배경색"></label>
        <button type="button" data-edcmd="justifyLeft" title="왼쪽 정렬">좌</button><button type="button" data-edcmd="justifyCenter" title="가운데 정렬">중</button><button type="button" data-edcmd="justifyRight" title="오른쪽 정렬">우</button><button type="button" data-edcmd="justifyFull" title="양쪽 정렬">양</button>
        <button type="button" data-edcmd="removeFormat" title="꾸밈 지우기">지움</button>
        <label class="mem-ed__photo" title="사진 넣기">사진<input type="file" accept="image/*" data-edphoto hidden></label></div>
      <div class="mem-ed__area" id="nsText" contenteditable="true" role="textbox" aria-multiline="true" aria-label="알림메시지 내용" data-noi18n></div>
      <textarea class="mem-ed__src" id="nsSrc" hidden aria-label="알림메시지 내용(HTML · TEXT)"></textarea>
      <div class="mem-ed__tabs"><button type="button" data-edtab="E" class="on">Editor</button><button type="button" data-edtab="H">HTML</button><button type="button" data-edtab="T">TEXT</button></div></div>`;
    const area = $('.mem-ed__area', host), src = $('.mem-ed__src', host); let mode = 'E';
    const text0 = () => String(area.innerText || '').replace(/ /g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    Object.defineProperty(area, 'value', { get: () => text0(), set: v => { area.innerText = v == null ? '' : v; }, configurable: true });   // 예전 글 칸처럼 .value 로도 읽고 쓸 수 있게
    const cmd = (c, v) => { if (mode !== 'E') return; area.focus(); try { document.execCommand(c, false, v); } catch (err) { console.error(err); } };
    $$('[data-edcmd]', host).forEach(b => { b.onmousedown = ev => ev.preventDefault(); b.onclick = () => cmd(b.dataset.edcmd); });
    $$('[data-edcolor]', host).forEach(c => (c.oninput = () => cmd(c.dataset.edcolor, c.value)));
    $('[data-edsize]', host).onchange = ev => cmd('fontSize', ev.target.value);
    $('[data-edfont]', host).onchange = ev => { if (ev.target.value) cmd('fontName', ev.target.value); };
    $('[data-edphoto]', host).onchange = ev => { const fl = ev.target.files[0]; ev.target.value = ''; if (!fl || !/^image\//.test(fl.type)) return; if (mode !== 'E') return ADM.toast('사진은 Editor 탭에서 넣어 주십시오', true);
      const rd = new FileReader(); rd.onload = () => { const im = new Image(); im.onload = () => { const k = Math.min(1, ED_PHOTO_MAX / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); cmd('insertHTML', `<img src="${c.toDataURL('image/jpeg', 0.75)}" alt="첨부 사진">`); }; im.onerror = () => ADM.toast('사진을 읽지 못했습니다', true); im.src = rd.result; }; rd.readAsDataURL(fl); };
    area.addEventListener('paste', ev => { const t = ev.clipboardData; if (!t) return; ev.preventDefault(); cmd('insertText', t.getData('text/plain')); });   // 붙여 넣는 글은 꾸밈 없이
    /* HTML·TEXT 탭에서 고친 글을 편집 칸으로 되돌려 넣음 */
    const sync = () => { if (mode === 'H') area.innerHTML = cleanHtml(src.value); else if (mode === 'T') area.innerText = src.value; };
    const fillSrc = () => { if (mode === 'H') src.value = cleanHtml(area.innerHTML); else if (mode === 'T') src.value = text0(); };
    $$('[data-edtab]', host).forEach(b => (b.onclick = () => {
      sync(); mode = b.dataset.edtab;
      $$('[data-edtab]', host).forEach(x => x.classList.toggle('on', x === b));
      area.hidden = mode !== 'E'; src.hidden = mode === 'E'; fillSrc();
    }));
    return {
      text: () => { sync(); return text0(); },
      html: () => { sync(); return cleanHtml(area.innerHTML); },
      rich: () => { sync(); return /<(b|i|u|s|strong|em|strike|font|span|img)\b|style=|align=/i.test(area.innerHTML); },
      set: (t, h) => { if (h) area.innerHTML = cleanHtml(h); else area.innerText = t || ''; fillSrc(); }
    };
  }

  /* 알림메시지 발송(Note_W) */
  ADM.pop.noteSend = function (memberId) {
    const html = `<div class="mem-note"><div><table class="form mem-arum"><tr><th style="width:110px">받는회원</th><td><select id="nsTo"><option value="0">회원전체</option>${gradeOpts().map(g => `<option value="g${g[0]}">${esc(g[1])}</option>`).join('')}<option value="one" ${memberId ? 'selected' : ''}>회원 한 명 고르기</option></select> <span id="nsNames"></span></td></tr>
      <tr><th>제목</th><td><input id="nsTitle" maxlength="100" style="width:400px;max-width:100%"></td></tr><tr><td colspan="2"><div id="nsEd"></div></td></tr>
      <tr id="nsOne"><th>회원 한 명 고르기</th><td><div id="nsPick"></div></td></tr></table>
      <div class="modal__foot"><button class="btn fill" id="nsSend">발송</button><button class="btn gfill" id="nsSendKeep">발송(보관)</button><button class="btn" data-close>닫기</button><span style="width:14px"></span><button class="btn gfill" id="nsKeep">보관</button></div></div>
      <div><table class="list"><thead><tr><th style="width:50px">No</th><th>제목</th></tr></thead><tbody id="nsTpl"></tbody></table></div></div>`;
    const body = ADM.modal('■ 알림메시지 발송', html, { width: 1200 });
    const ed = noteEditor($('#nsEd', body));
    const pk = picker($('#nsPick', body), { multi: false, init: memberId ? [memberId] : [], nameEl: $('#nsNames', body) });
    /* 아름에 없는 「회원 한 명 고르기」: 선택지는 맨 끝, 회원 검색 줄은 양식 맨 아래 줄 */
    const toggle = () => { $('#nsOne', body).hidden = $('#nsNames', body).hidden = $('#nsTo', body).value !== 'one'; }; $('#nsTo', body).onchange = toggle; toggle();
    const drawTpl = () => { $('#nsTpl', body).innerHTML = PW.db.noteTpls.map((t, i) => `<tr data-t="${t.id}" style="cursor:pointer"><td>${i + 1}</td><td class="l">${esc(t.title)}</td></tr>`).join('') || empty(2); $$('[data-t]', body).forEach(a => (a.onclick = () => { const t = PW.db.noteTpls.filter(x => x.id === a.dataset.t)[0]; $('#nsTitle', body).value = t.title; ed.set(t.text, t.html); })); };
    drawTpl();
    const keep = () => { const t = $('#nsTitle', body).value.trim(), x = ed.text(); if (!t || !x) { ADM.toast('제목과 내용을 입력해 주십시오', true); return false; } const row = { id: PW._.uid('nt'), title: t, text: x }; if (ed.rich()) row.html = ed.html(); PW.db.noteTpls.push(row); PW.save(); drawTpl(); return true; };
    const send = k => {
      const t = $('#nsTitle', body).value.trim(), x = ed.text(), to = $('#nsTo', body).value;
      const rich = ed.rich(), rh = rich ? ed.html() : '', photo = /<img\b/i.test(rh);
      if (!t) return ADM.toast('제목을 입력해 주십시오', true); if (!x && !photo) return ADM.toast('내용을 입력해 주십시오', true);
      if (rh.length > ED_HTML_MAX) return ADM.toast('사진이 너무 많거나 큽니다. 사진을 줄여 주십시오', true);
      let r; const from = PW.db.notices.length;
      if (to === 'one') { const ids = pk.get(); if (!ids.length) return ADM.toast('받는 회원을 골라 주십시오', true); r = PW.sendNote(ids[0], t, x || '(사진)', ADM.ME, null, rich ? { html: rh } : undefined); if (r.ok) r.count = 1; }
      else r = PW.sendNoteToGroup(to === '0' ? 0 : +to.slice(1), t, x || '(사진)', ADM.ME, rich ? { html: rh } : undefined);
      if (!ADM.say(r)) return;
      /* 꾸민 글(html)은 공용(PW.sendNote 의 {html})이 걸러 남긴다(5차). 꾸민 글 안의 #{이름} 같은 변수만 회원 값으로 채움(공용은 제목·글자만 채움) */
      if (rich && /#\{/.test(rh) && PW.fillText) { PW.db.notices.slice(from).filter(n => PW.isNote(n) && n.html).forEach(n => { n.html = PW.fillText(n.html, n.memberId, n.orderId); }); PW.save(); }
      if (k) keep(); ADM.toast(`${r.count}명에게 알림메시지를 보냈습니다`); ADM.closeModal(body);
    };
    $('#nsSend', body).onclick = () => send(false); $('#nsSendKeep', body).onclick = () => send(true); $('#nsKeep', body).onclick = () => { if (keep()) ADM.toast('문구를 보관했습니다'); };
  };

  /* 쿠폰 발급(Coupon_W 회원별 / CouponGrade_W 등급별). mode 'member' | 'grade' */
  ADM.pop.couponIssue = function (mode, memberId) {
    const issueOpts = '<option value="">= 선택</option><option value="SIGNUP">회원가입 이벤트</option><option value="ADMIN">관리자 발급</option><option value="GRADEUP">회원등업 쿠폰발급</option>';
    const head = mode === 'grade'
      ? `<tr><th>회원등급</th><td colspan="3"><label><input type="radio" name="cgG" value="0" checked> 회원등급 전체</label> &nbsp; ${gradeOpts().map(g => `<label><input type="radio" name="cgG" value="${g[0]}"> ${esc(g[1])}</label> &nbsp; `).join('')}</td></tr>`
      : '<tr><th>회원검색</th><td colspan="3"><div id="ciPick"></div></td></tr><tr><th>회원이름</th><td colspan="3" id="ciNames">&nbsp;</td></tr>';
    const html = `<table class="form mem-arum mem-4">${head}
      <tr><th>쿠폰종류</th><td><select id="ciKindT"><option value="">= 선택</option><option value="ship">배송비용</option></select></td><th>발급구분</th><td><select id="ciSrc">${issueOpts}</select></td></tr>
      <tr><th>금액</th><td class="mem-amt"><select id="ciCur"><option value="FIXED">￦</option><option value="RATE">%</option></select> <input id="ciVal" type="number" min="1" maxlength="10"> <select id="ciQty">${ADM.opts([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 1)}</select> 개</td><th>유효일</th><td>발급일로 부터 <input id="ciDays" type="number" min="1" value="60" style="width:54px"> 일</td></tr></table>
      <div class="modal__foot"><select id="ciSms"><option value="N">SMS 발송안함</option><option value="Y">SMS 발송</option></select> <button class="btn fill" id="ciGo">저 장</button><button class="btn" data-close>닫 기</button></div>
      <div class="mem-sec mem-plus"><label>쿠폰 이름(선택) <input id="ciName" placeholder="비우면 '배송비 쿠폰'" style="width:260px"></label></div>`;
    const body = ADM.modal('■ 쿠폰 발급', html, { width: 800 });
    const pk = mode === 'grade' ? null : picker($('#ciPick', body), { multi: true, init: memberId ? [memberId] : [], nameEl: $('#ciNames', body) });
    $('#ciGo', body).onclick = () => {
      let targets;
      if (mode === 'grade') { const g = +($('[name=cgG]:checked', body).value); targets = PW.activeMembers().filter(m => !g || m.grade === g).map(m => m.id); } else targets = pk.get();
      if (!targets.length) return ADM.toast(mode === 'grade' ? '받을 회원이 없습니다' : '회원을 선택해 주십시오', true);
      if (!$('#ciKindT', body).value) return ADM.toast('쿠폰종류를 선택해 주십시오', true);
      const src = $('#ciSrc', body).value; if (!src) return ADM.toast('발급구분을 선택해 주십시오', true);
      const kind = $('#ciCur', body).value, val = +$('#ciVal', body).value, qty = +$('#ciQty', body).value, days = +$('#ciDays', body).value, sms = $('#ciSms', body).value === 'Y';
      if (!(val > 0)) return ADM.toast('금액을 입력해 주십시오', true); if (!(days > 0)) return ADM.toast('유효일을 입력해 주십시오', true);
      if (kind !== 'RATE' && (val < 1 || val !== Math.floor(val))) return ADM.toast('금액은 1원 이상, 원 단위로 입력해 주십시오', true);
      const name = $('#ciName', body).value.trim() || '배송비 쿠폰';
      let n = 0; const from = PW.db.notices.length;
      for (const id of targets) for (let i = 0; i < qty; i++) {
        const go = () => PW.issueCoupon(id, { name, kind, value: val, days, src, quiet: i > 0, count: qty }, ADM.ME);   // count: 알림에 적을 장수
        const r = sms || i > 0 ? go() : PW.noNotify(go);   // 쿠폰 발급 알림은 공용(COUPON 틀)이 한 건만 — 'SMS 발송안함'이면 알림 없이
        if (!r.ok) return ADM.say(r); n++;
      }
      /* SMS 발송으로 발급했는데 알림이 안 간 회원(수신 거부·휴대폰 번호 없음)을 함께 알림 */
      const miss = sms ? PW.db.notices.slice(from).filter(x => x.code === 'COUPON' && x.state === '보내지 않음' && !x.inboxOnly) : [];
      ADM.toast(`${targets.length}명에게 쿠폰 ${n}장을 발급했습니다` + (miss.length ? ` · 알림 못 보냄 ${miss.length}명 (${miss.slice(0, 3).map(x => memberOf(x.memberId).name + ': ' + (x.result || '보내지 않음')).join(' / ')})` : ''), miss.length > 0);
      ADM.closeModal(body);
    };
  };

  /* 1:1 문의 답변 */
  ADM.pop.inquiry = function (memberId, inqId) {
    const m = memberOf(memberId), q = (m.inquiries || []).filter(x => x.id === inqId)[0]; if (!q) return;
    const body = ADM.modal('■ 1:1문의 답변', `<table class="form mem-arum"><tr><th>회원</th><td>${esc(m.name)} (${esc(m.loginId)})</td></tr><tr><th>분류·제목</th><td>[${esc(q.cat)}] ${esc(q.title)} <span class="muted">${esc(q.at)}</span></td></tr><tr><th>문의 내용</th><td style="white-space:pre-wrap">${esc(q.text)}</td></tr>
      <tr><th>답변 *</th><td><textarea id="iqAns" style="width:100%;min-height:120px">${esc(q.answer || '')}</textarea>${q.answeredAt ? `<div class="muted">답변일시 ${esc(q.answeredAt)}</div>` : ''}</td></tr></table><div class="modal__foot"><button class="btn fill" id="iqGo">${q.answer ? '답변 수정' : '답변 등록'}</button><button class="btn" data-close>닫 기</button></div>`, { width: 720 });
    $('#iqGo', body).onclick = () => {
      const t = $('#iqAns', body).value.trim(); if (!t) return ADM.toast('답변을 입력해 주십시오', true);
      if (!PW.answerInquiry(memberId, inqId, t)) return ADM.toast('답변을 저장하지 못했습니다', true);   // 고객 알림은 공용(answerInquiry)이 한 건만 냄 — 화면이 따로 넣지 않음
      ADM.toast('답변을 등록했습니다'); ADM.closeModal(body);
    };
  };

  /* ================= 회원목록 / 탈퇴회원 ================= */
  function memberFilter(p, left) {
    return PW.db.members.filter(m => !!m.left === left && (!p.grade || m.grade === +p.grade) && (!p.mkind || (m.kind === 'biz' ? 'biz' : 'person') === p.mkind) && (!p.biz || PW.bizState(m) === p.biz) && has(m.loginId, p.id) && has(m.name, p.name) && has(m.box, p.box) && has(String(m.phone).replace(/-/g, ''), String(p.phone || '').replace(/-/g, ''))).reverse();
  }
  function memberScreen(left) {
    return {
      menu: M, sub: left ? '탈퇴회원' : '회원목록', order: left ? 2 : 1, id: left ? 'member/left' : 'member/list',
      render(p) {
        const all = memberFilter(p, left), pg = pager(all, p, 10);
        const rows = pg.rows.map(m => `<tr><td class="l"><label><input type="checkbox" class="ck" value="${m.id}"> <b>${esc(mcode(m))}</b></label></td>
          <td><a data-mem="${m.id}" class="mem-nm"><b>${mname(m)}</b></a></td><td><b>${esc(m.loginId)}</b></td><td class="mono"><b>${esc(m.box)}</b></td><td>${esc(telShow(m.phone))}</td>
          <td>${m.kind === 'biz' ? '사업자<br>' + bizBadge(m) : PW.bizApplies(m) ? '개인<br>' + bizBadge(m) : '개인'}</td><td><b class="red">${num(m.balance)}</b></td><td>${esc(m.lastLogin || '')}</td><td class="muted">${esc(String(m.joined || ''))}</td>
          <td class="l">${left ? `<span class="muted">${m.finalLeft ? '최종탈퇴' : '탈퇴'} ${esc(String(m.leftAt || '').slice(0, 10))}${m.leftReason ? ' · ' + esc(m.leftReason) : ''}</span>` : `<button class="btn" data-act="edit" data-id="${m.id}">수정</button> <button class="btn red" data-act="leave" data-id="${m.id}">탈퇴</button>`}</td></tr>`).join('');
        return `<div class="search mem-tight">${sizeF(p, 10)}${lab('회원등급', sel('grade', p, gradeOpts(), '= 선택'))}${lab('아이디', inp('id', p, 'w-l'))}${lab('회원이름', inp('name', p))}${lab('사서함번호', inp('box', p))}${lab('휴대폰번호', inp('phone', p))}${lab('구분', sel('mkind', p, [['person', '개인'], ['biz', '사업자']], '= 선택'))}${lab('사업자등록증', sel('biz', p, [['WAIT', '확인 대기'], ['OK', '등록'], ['NO', '미등록'], ['NONE', '등록증 없음']], '= 선택'))}${goBtn}</div>
          ${tbl([ckAll('회원코드'), '회원이름', '아이디', '사서함번호', '휴대폰번호', '구분<br>사업자등록증', '예치금(￦)', '마지막 접속일', '가입일', '-'], rows || empty(10))}
          <div class="btnrow between"><div class="btnrow">${left
            ? '<button class="btn" id="reGo">탈퇴취소</button><button class="btn red" id="finGo">최종탈퇴</button><button class="btn green" data-xls>엑셀다운로드</button>'
            : `<select id="gradeTo">${ADM.opts(gradeOpts(), '', '= 등급선택')}</select><button class="btn" id="gradeGo">등급변경</button><button class="btn" id="noteSel">선택 회원에게 알림메시지</button><button class="btn green" data-xls>엑셀다운로드</button>`}</div></div>${pg.html}`;
      },
      after(p, root) {
        bind(root);
        root.onclick = e => { const b = e.target.closest('[data-act]'); if (b) act(b.dataset.act, b.dataset.id); };
        const g = $('#gradeGo', root); if (g) g.onclick = () => {
          const ids = checked(root), to = +$('#gradeTo', root).value; if (!ids.length) return ADM.toast('변경할 회원을 선택해 주십시오', true); if (!to) return ADM.toast('등급을 선택해 주십시오', true);
          if (!confirm('선택 회원의 등급을 변경시키시겠습니까?')) return; batch(ids, id => PW.upgradeMember(id, to, ADM.ME), n => `${n}명의 등급을 ${lvl(to)}(으)로 바꿨습니다`);
        };
        const ns = $('#noteSel', root); if (ns) ns.onclick = () => { const ids = checked(root); if (!ids.length) return ADM.toast('회원을 선택해 주십시오', true); ADM.pop.noteSend(ids[0]); };
        const re = $('#reGo', root); if (re) re.onclick = () => { const ids = checked(root); if (!ids.length) return ADM.toast('회원을 선택해 주십시오', true); if (!confirm('선택 회원의 탈퇴를 취소하시겠습니까?')) return; batch(ids, id => PW.restoreMember(id, ADM.ME), n => `${n}명의 탈퇴를 취소했습니다. 다시 로그인할 수 있습니다`); };
        const fi = $('#finGo', root); if (fi) fi.onclick = () => { const ids = checked(root); if (!ids.length) return ADM.toast('회원을 선택해 주십시오', true); if (!confirm('선택 회원을 최종 탈퇴시키시겠습니까?')) return; batch(ids, id => PW.finalLeaveMember(id, ADM.ME), n => `${n}명을 최종 탈퇴 처리했습니다`); };
        $('[data-xls]', root).onclick = () => ADM.download(left ? '탈퇴회원.csv' : '회원목록.csv', [['회원코드', '이름', '영문이름', '아이디', '등급', '사서함', '휴대폰', '이메일', '구분', '사업자등록증', '사업자등록번호', '예치금', '포인트', '가입일', '마지막접속']].concat(memberFilter(p, left).map(m => [mcode(m), m.name, m.nameEn, m.loginId, lvl(m.grade), m.box, m.phone, m.email, m.kind === 'biz' ? '사업자' : '개인', PW.BIZ_STATE[PW.bizState(m)] || '', m.bizNo || '', m.balance, m.point, m.joined, m.lastLogin])));
      }
    };
  }
  ADM.screen(memberScreen(false)); ADM.screen(memberScreen(true));

  /* ================= 예치금신청내역 (신청 + 환불) ================= */
  const acct = () => (PW.db.settings.company || {}).bank || '';
  /* 고객이 고른 입금 계좌: 공용이 남기는 bankId(설정의 계좌 id) → 은행·번호·예금주, 없으면 고객 화면이 얹은 r.bank 글자, 그것도 없으면 회사 기본 계좌 */
  const acctOf = r => PW.depositReqView(r).bankText;
  const acctOf0 = r => { const b = r.bankId && (PW.db.settings.banks || []).filter(x => x.id === r.bankId)[0]; return b ? `${b.bank} ${b.no} (${b.holder})` : (typeof r.bank === 'string' && r.bank ? r.bank : acct()); };
  function reqRows(p) {
    const rows = PW.db.depositReqs.map(r => ({ t: 'D', id: r.id, memberId: r.memberId, amount: r.amount, who: r.depositor, acct: acctOf(r), state: r.state, at: r.at, doneAt: r.doneAt, orderIds: r.orderIds || [], payDate: r.payDate || '', memo: r.memo || '' }))
      .concat(PW.db.refundReqs.map(r => ({ t: 'R', id: r.id, memberId: r.memberId, amount: r.amount, who: r.holder, acct: r.bank + ' ' + r.account, state: r.state === 'REJECT' ? 'CANCEL' : r.state, rejected: r.state === 'REJECT', at: r.at, doneAt: r.doneAt, orderIds: [] })))
      .sort((a, b) => a.at.localeCompare(b.at)).map((r, i) => Object.assign({ no: i + 1 }, r));
    const st = { N: 'WAIT', Y: 'DONE' }[p.state] || p.state;
    /* 아름처럼 신청(대기) 줄이 맨 위, 그 안에서는 새 신청부터 */
    return rows.filter(r => inR(r.at, p) && (!p.kind || (p.kind === '1') === (r.t === 'D')) && (!st || r.state === st) && hasNo(r.no, p.no) && has(memberOf(r.memberId).name, p.name) && has(r.who, p.depositor) && has(r.acct, p.acct)).reverse()
      .sort((a, b) => (a.state === 'WAIT' ? 0 : 1) - (b.state === 'WAIT' ? 0 : 1));
  }
  ADM.screen({
    id: 'member/depreq', menu: M, sub: '예치금신청내역', order: 3,
    render(p) {
      const pg = pager(reqRows(p), p), S = { WAIT: '<span class="blue">신청</span>', DONE: '완료', CANCEL: '<span class="muted">취소</span>' };
      const body = pg.rows.map(r => { const m = memberOf(r.memberId), refund = r.t === 'R';
        return `<tr><td class="l">${r.state === 'WAIT' ? `<label><input type="checkbox" class="ck" value="${r.t}|${r.id}"> <b>${r.no}</b></label>` : `<b style="margin-left:21px">${r.no}</b>`}</td><td><a data-mem="${m.id}"><b>${esc(m.name)}</b></a> (${won(m.balance)})</td><td>${refund ? '<b class="red">환불</b>' : '신청'}</td>
          <td><b>${refund ? '' : num(r.amount)}</b></td><td><b class="red">${refund ? num(r.amount) : ''}</b></td><td>${esc(r.who)}</td><td>${esc(r.acct)}</td><td${r.memo ? ` title="${esc(r.memo)}"` : ''}>${r.rejected ? '<span class="muted">거절</span>' : S[r.state]}</td><td>${esc(r.payDate || '')}</td><td class="muted">${esc(r.at)}</td>
          <td>${r.state === 'WAIT' ? `<button class="btn" data-ok="${r.t}|${r.id}">완료</button> <button class="btn red" data-no="${r.t}|${r.id}">취소</button>` : ''}</td></tr>`; }).join('');
      return `<div class="search mem-tight">${sizeF(p)}${dateF(p)}${lab('신청구분', sel('kind', p, [['1', '신청'], ['2', '환불']], '= 선택'))}${lab('완료여부', sel('state', p, [['N', '신청'], ['Y', '완료']], '= 선택'))}${lab('신청번호', inp('no', p))}${lab('회원이름', inp('name', p))}${lab('입금자(예금주)', inp('depositor', p))}${lab('계좌번호', inp('acct', p, 'w-l'))}${goBtn}</div>
        ${tbl([ckAll('No'), '회원이름', '신청구분', '입금(￦)', '환불(￦)', '입금자(예금주)', '계좌정보', '완료여부', '입금예정일', '신청일자', '-'], body || empty(11))}
        <div class="btnrow between"><div class="btnrow"><button class="btn" id="allOk">완료</button><button class="btn red" id="allDel">삭제</button></div></div>${pg.html}`;
    },
    after(p, root) {
      bind(root);
      const one = (v, fn) => { const [t, id] = v.split('|'); return fn(t, id); };
      const done = (t, id) => { if (t === 'R') return ADM.say(PW.completeRefund(id, ADM.ME)); const r = PW.db.depositReqs.filter(x => x.id === id)[0]; const before = (r.orderIds || []).filter(o => PW.order(o) && PW.due(PW.order(o)) > 0); if (!PW.confirmDeposit(id, ADM.ME)) return false; const n = before.filter(o => PW.due(PW.order(o)) === 0).length; if (n) ADM.toast(`입금 확인 · 걸린 주문 ${n}건 결제됨`); return true; };
      /* 처리 결과를 알림: 걸린 주문이 결제됐으면 done 이 따로 알리므로 그때는 덮지 않음 */
      const okSay = v => { const [t, id] = v.split('|'); const r = t === 'D' && PW.db.depositReqs.filter(x => x.id === id)[0]; const od = r ? (r.orderIds || []).filter(o => PW.order(o) && PW.due(PW.order(o)) > 0).length : 0; const ok = one(v, done); if (ok && !od) ADM.toast(t === 'R' ? '환불 완료 처리했습니다' : '입금 확인 · 예치금을 충전했습니다'); else if (!ok && t === 'D') ADM.toast(PW.confirmDeposit.why || '완료 처리하지 못했습니다', true); return ok; };
      $$('[data-ok]', root).forEach(b => (b.onclick = () => { if (confirm('해당 신청 건을 완료 하시겠습니까?')) okSay(b.dataset.ok); }));
      $$('[data-no]', root).forEach(b => (b.onclick = () => { if (!confirm('해당 신청 건을 취소 하시겠습니까?')) return; one(b.dataset.no, (t, id) => { if (t === 'R') { if (ADM.say(PW.rejectRefund(id, ADM.ME, '관리자 취소'))) ADM.toast('환불 신청을 취소하고 예치금을 되돌렸습니다'); return; } const r = PW.db.depositReqs.filter(x => x.id === id)[0], od = r ? (r.orderIds || []).length : 0; if (PW.cancelDeposit(id, ADM.ME)) ADM.toast('입금 신청을 취소했습니다' + (od ? ` · 걸린 주문 ${od}건은 결제대기로 남음` : '')); else ADM.toast('취소하지 못했습니다(이미 처리된 신청)', true); }); }));
      $('#allOk', root).onclick = () => { const ids = checked(root); if (!ids.length) return ADM.toast('신청 건을 선택해 주십시오', true); if (!confirm('선택 신청 건을 완료 하시겠습니까?')) return; const n = ids.filter(v => one(v, done)).length; ADM.toast(`${n}건 완료 처리했습니다` + (ids.length > n ? ` · ${ids.length - n}건 처리하지 못했습니다` : ''), ids.length > n); };
      $('#allDel', root).onclick = () => { const ids = checked(root); if (!ids.length) return ADM.toast('신청 건을 선택해 주십시오', true); if (!confirm('선택 신청 건을 삭제하시겠습니까?\n※ 걸린 주문이 있으면 결제대기로 남고, 고객에게 삭제 알림이 갑니다.')) return; let n = 0, od = 0; ids.forEach(v => one(v, (t, id) => { if (t === 'R') return; const r = PW.deleteDepositReq(id, ADM.ME); if (!r || !r.ok) { if (r && r.why) ADM.toast(r.why, true); return; } od += r.orders || 0; n++; }));   /* 9차(s1): 공용 함수로(서버가 돈 기록 직접 고침을 거부해도 쪽지만 나가던 것) */ ADM.toast(`${n}건 삭제했습니다` + (od ? ` · 걸린 주문 ${od}건은 결제대기로 남음` : '') + (ids.length > n ? ' (환불 건은 [취소]로 처리해 주십시오)' : '')); };
    }
  });

  /* ================= 예치금사용내역 ================= */
  function ledgerRows(p) {
    return PW.db.ledger.map((l, i) => Object.assign({ no: i + 1 }, l)).filter(l => { const m = memberOf(l.memberId);
      return inR(l.at, p) && (!p.kind || kindNo(l) === p.kind) && hasNo(l.no, p.no) && has(m.name, p.name) && has(m.loginId, p.loginId) && has(ledMemo(l) + ' ' + (l.memo || '') + ' ' + (l.orderId || ''), p.memo) && (!p.memberId || l.memberId === p.memberId); })
      .sort((a, b) => b.no - a.no);
  }
  ADM.screen({
    id: 'member/depuse', menu: M, sub: '예치금사용내역', order: 4,
    render(p) {
      const pg = pager(ledgerRows(p), p), total = PW.db.members.reduce((s, m) => s + (m.balance || 0), 0);
      const body = pg.rows.map(l => { const m = memberOf(l.memberId); return `<tr><td><b>${l.no}</b></td><td>${mlink(m)}</td><td>${esc(kindName(l))}</td><td class="l">${ledMemoHtml(l)}${l.orderId ? ` <span class="muted">- 주문번호 : ${esc(l.orderId)}</span>` : ''}</td><td><b class="${l.amount < 0 ? 'red' : ''}">${num(l.amount)}</b></td><td><b>${num(l.balance)}</b></td><td class="muted">${esc(l.at)}</td><td></td></tr>`; }).join('');
      return `<div class="search mem-tight">${sizeF(p)}${dateF(p)}${lab('사용구분', sel('kind', p, KIND_FILTER, '= 선택', 'w-l'))}${lab('예치금사용번호', inp('no', p))}${lab('회원이름', inp('name', p))}${lab('회원아이디', inp('loginId', p, 'w-l'))}${lab('내용', inp('memo', p))}${goBtn}<button class="btn" id="dpNew">예치금 등록</button><button class="btn green" id="dpXls">엑셀다운로드</button><span class="mem-tot">전체 예치금 : <b class="red">${won(total)}</b></span></div>
        ${tbl(['No', '회원명(아이디)', '사용구분', '내용', '예치금(￦)', '잔여 예치금(￦)', '일자', '-'], body || empty(8))}${pg.html}`;
    },
    after(p, root) {
      bind(root);
      $('#dpNew', root).onclick = () => ADM.pop.deposit('');
      $('#dpXls', root).onclick = () => ADM.download('예치금사용내역.csv', [['No', '회원', '아이디', '사용구분', '내용', '주문번호', '예치금', '잔여 예치금', '일자']].concat(ledgerRows(p).map(l => [l.no, memberOf(l.memberId).name, memberOf(l.memberId).loginId, kindName(l), ledMemo(l), l.orderId || '', l.amount, l.balance, l.at])));
    }
  });

  /* ================= 통장 거래내역 (12/6 대표 지시: 관리자끼리 보는 통장 입·출금 내역, 은행 조회 API 로 실시간) =================
     자료: PW.db.bankIn(입금·출금). 들어오는 길: ① 서버가 은행 조회 API 로 5분마다(/api/admin/bank/*) ② 은행 거래내역 엑셀을 복사해 붙이기(PW.parseBankText → PW.importBankTx)
     입금 줄은 「무통장자동확인」과 같은 자료라, 자동확인이 켜져 있으면 금액·이름이 딱 맞는 신청 하나와 바로 연결해 입금 확인 */
  let bankStat = null, bankStatAt = 0;
  const loadBankStat = () => {
    if (!(PW.api && PW.api.enabled && PW.api.enabled())) return;
    if (Date.now() - bankStatAt < 30000) return; bankStatAt = Date.now();
    PW.api._call('GET', '/api/admin/bank/status').then(j => { bankStat = j; if (curId() === 'member/banktx') ADM.refresh(); });
  };
  ADM.screen({
    id: 'member/banktx', menu: M, sub: '통장 거래내역', order: 4.5,
    render(p) {
      loadBankStat();
      const from = p.from || PW.addDays(PW.today(), -6), to = p.to || PW.today(), q = Object.assign({}, p, { from, to });
      const rows = PW.db.bankIn.filter(b => inR(b.at, q) && (!p.kind || (b.kind || 'IN') === p.kind) && (!p.st || (p.st === 'wait' ? (b.kind !== 'OUT' && b.state === '1') : b.state === '2')) && (has(b.depositor, p.q) || has(b.memo, p.q) || has(String(b.amount), p.q)))
        .sort((a, b) => String(b.at).localeCompare(String(a.at)));
      const ins = rows.filter(b => b.kind !== 'OUT'), outs = rows.filter(b => b.kind === 'OUT'), wait = ins.filter(b => b.state === '1');
      const sum = l => l.reduce((t, b) => t + b.amount, 0);
      const ss = PW.db.settings.bankSync || {}, server = PW.api && PW.api.enabled && PW.api.enabled();
      const conn = !server ? '<span class="red">시안 화면 — 은행 연결은 서버에서만</span>'
        : !bankStat ? '확인 중…' : bankStat.ready ? `<b class="blue">연결됨</b> · ${esc(bankStat.bank || '')} ${esc(bankStat.account || '')} · ${esc(bankStat.every || '')}마다` : `<span class="red">미연결</span> — ${esc(bankStat.why || '서버에 은행 조회 키를 넣어야 합니다')}`;
      const pg = pager(rows, p, 30);
      const stTxt = b => b.kind === 'OUT' ? '' : b.state === '2' ? `<span class="blue">확인</span> ${esc(memberOf(b.memberId).name)}${b.diff ? ' <span class="red">(차액)</span>' : ''}` : b.state === '1' ? `<a href="#/member/bankin?sel=${esc(b.id)}&from=${esc(String(b.at).slice(0, 10))}&to=${esc(String(b.at).slice(0, 10))}" class="red">미확인 → 연결</a>` : esc(PW.BANK_STATE[b.state] || '');
      const body = pg.rows.map(b => `<tr><td>${esc(b.at)}</td><td>${b.kind === 'OUT' ? '<span class="red">출금</span>' : '<span class="blue">입금</span>'}</td><td class="l">${esc(b.depositor)}</td>
        <td class="r">${b.kind === 'OUT' ? '' : '<b>' + num(b.amount) + '</b>'}</td><td class="r">${b.kind === 'OUT' ? num(b.amount) : ''}</td><td class="r">${b.balance == null ? '' : num(b.balance)}</td>
        <td class="l">${esc(b.memo || '')}</td><td>${{ api: '은행', excel: '엑셀', manual: '손입력' }[b.src || 'manual']}</td><td>${stTxt(b)}</td></tr>`).join('');
      return `<div class="mem-ttl">은행 연결: ${conn}${ss.lastAt ? ` · 마지막 가져옴 ${esc(ss.lastAt)}(${ss.lastSrc === 'api' ? '은행' : '엑셀'}, 새 거래 ${num(ss.lastAdded || 0)}건)` : ''}</div>
        <div class="search mem-tight">${lab('기간', `<input type="date" name="from" value="${esc(from)}"> ~ <input type="date" name="to" value="${esc(to)}">`)}
          ${lab('구분', sel('kind', p, [['IN', '입금'], ['OUT', '출금']], '전체'))}${lab('확인', sel('st', p, [['wait', '미확인 입금'], ['done', '확인됨']], '전체'))}${lab('보낸분·메모·금액', inp('q', p, 'w-l'))}
          <div class="mem-col">${goBtn}<button class="btn green" data-xls>엑셀 다운로드</button></div></div>
        <div class="btnrow" style="justify-content:flex-start;gap:6px;margin:6px 0">
          ${server ? '<button class="btn fill" id="bkSync">지금 은행에서 가져오기</button>' : ''}<button class="btn" id="bkPaste">은행 거래내역 엑셀 붙여넣기</button>
          <label style="margin-left:10px"><input type="checkbox" id="bkAuto" ${PW.db.settings.bankAuto ? 'checked' : ''}> 자동확인(금액·이름이 딱 맞는 신청 하나면 바로 입금 확인)</label>
          <button class="btn" id="bkRun">자동확인 지금 돌리기</button></div>
        <div class="mem-ttl">입금 ${ins.length}건 <b class="blue">${num(sum(ins))}원</b> · 출금 ${outs.length}건 <b class="red">${num(sum(outs))}원</b>${wait.length ? ` · <span class="red">미확인 입금 ${wait.length}건 ${num(sum(wait))}원</span>` : ''}</div>
        ${tbl(['거래일시', '구분', '보낸분/받는분', '입금', '출금', '잔액', '메모', '출처', '확인'], body || empty(9))}${pg.html}`;
    },
    after(p, root) {
      bind(root);
      $('#bkAuto', root).onchange = e => { ADM.say(PW.setBankAuto(e.target.checked)); ADM.toast(e.target.checked ? '자동확인을 켰습니다' : '자동확인을 껐습니다'); };
      $('#bkRun', root).onclick = () => { if (!confirm('미확인 입금을 대기 중인 신청과 맞춰 봅니다.\n금액·이름이 딱 맞는 신청이 하나일 때만 입금 확인합니다. 진행할까요?')) return; const r = PW.autoMatchBank(ADM.ME); if (ADM.say(r)) { ADM.toast(r.linked ? `${r.linked}건 입금 확인했습니다` : '딱 맞는 신청이 없어 확인한 건이 없습니다'); ADM.refresh(); } };
      const sy = $('#bkSync', root); if (sy) sy.onclick = () => { sy.disabled = true; PW.api._call('POST', '/api/admin/bank/sync', {}).then(j => { sy.disabled = false; if (!j.ok) return ADM.toast(j.why || '가져오지 못했습니다', true); ADM.toast(`새 거래 ${j.added || 0}건` + (j.linked ? ` · 자동확인 ${j.linked}건` : '')); bankStatAt = 0; if (PW.load) PW.load(); ADM.refresh(); }); };
      $('#bkPaste', root).onclick = () => {
        const body = ADM.modal('■ 은행 거래내역 붙여넣기', `<p class="mem-ttl">인터넷뱅킹 → 거래내역조회 → 엑셀 저장 → 엑셀에서 <b>머리 줄(거래일시·입금액…)부터</b> 끝까지 복사해 아래에 붙여 넣으십시오. 이미 들어온 거래는 다시 넣지 않습니다.</p>
          <textarea id="bkT" style="width:100%;height:220px;font-family:monospace;font-size:12px"></textarea><p id="bkPv" class="mem-ttl"></p>
          <div class="modal__foot"><button class="btn" id="bkChk">확 인</button><button class="btn fill" id="bkSave" disabled>올 리 기</button><button class="btn" data-close>닫 기</button></div>`, { width: 760 });
        let parsed = null;
        $('#bkChk', body).onclick = () => {
          parsed = PW.parseBankText($('#bkT', body).value);
          if (!parsed.ok) { $('#bkPv', body).innerHTML = `<span class="red">${esc(parsed.why)}</span>`; $('#bkSave', body).disabled = true; return; }
          const i = parsed.rows.filter(r => r.kind === 'IN'), o = parsed.rows.filter(r => r.kind === 'OUT');
          $('#bkPv', body).innerHTML = `읽은 거래 ${parsed.rows.length}건 — 입금 ${i.length}건 ${num(i.reduce((t, r) => t + r.amount, 0))}원 · 출금 ${o.length}건 ${num(o.reduce((t, r) => t + r.amount, 0))}원${parsed.skipped ? ` · <span class="red">못 읽은 줄 ${parsed.skipped}</span>` : ''}`;
          $('#bkSave', body).disabled = !parsed.rows.length;
        };
        $('#bkSave', body).onclick = () => { if (!parsed || !parsed.ok) return; const r = PW.importBankTx(parsed.rows, { src: 'excel', actor: ADM.ME }); if (ADM.say(r)) { ADM.toast(`새 거래 ${r.added}건 올림` + (r.dup ? ` · 이미 있는 ${r.dup}건 건너뜀` : '') + (r.linked ? ` · 자동확인 ${r.linked}건` : '')); ADM.closeModal(body); ADM.refresh(); } };
      };
      $('[data-xls]', root).onclick = () => ADM.download('통장거래내역.csv', [['거래일시', '구분', '보낸분/받는분', '입금', '출금', '잔액', '메모', '출처', '확인']].concat(PW.db.bankIn.slice().sort((a, b) => String(b.at).localeCompare(String(a.at))).map(b => [b.at, b.kind === 'OUT' ? '출금' : '입금', b.depositor, b.kind === 'OUT' ? '' : b.amount, b.kind === 'OUT' ? b.amount : '', b.balance == null ? '' : b.balance, b.memo || '', b.src || 'manual', b.kind === 'OUT' ? '' : PW.BANK_STATE[b.state] || ''])));
    }
  });

  /* ================= 무통장자동확인 ================= */
  const bankIns = () => PW.db.bankIn.filter(b => b.kind !== 'OUT');   /* 통장 거래내역의 출금 줄은 이 화면에 안 보임 */
  const bankNo = b => bankIns().sort((x, y) => String(x.at).localeCompare(String(y.at)) || PW.db.bankIn.indexOf(x) - PW.db.bankIn.indexOf(y)).findIndex(x => x.id === b.id) + 1;
  ADM.screen({
    id: 'member/bankin', menu: M, sub: '무통장자동확인', order: 5,
    render(p) {
      /* 기본 기간은 아름처럼 오늘 ~ 오늘. No 는 입금 시각 순번(목록은 새 입금부터라 위에서 아래로 줄어듦) */
      const from = p.from || PW.today(), to = p.to || PW.today(), q = Object.assign({}, p, { from, to });
      const all = bankIns().map(b => Object.assign({ no: bankNo(b) }, b));
      const rows = all.filter(b => inR(b.at, q) && (!p.state || b.state === p.state) && (!p.done || (p.done === 'Y') === (b.state === '2')) && has(b.account, p.account) && has(b.depositor, p.depositor) && (!p.amount || String(b.amount) === String(p.amount).replace(/,/g, ''))).sort((a, b) => b.at.localeCompare(a.at));
      const pg = pager(rows, p, 10);
      const btns = (b, by) => b.state === '2' ? '' : `<br><button class="btn" data-find="${b.id}" data-by="${by}" data-kind="pay">결제</button><br><button class="btn green mem-stack" data-find="${b.id}" data-by="${by}" data-kind="dep">예치금</button>`;
      const body = pg.rows.map(b => { const [d, t] = b.at.split(' '), sp = b.account.indexOf(' ');
        return `<tr class="${p.sel === b.id ? 'mem-hl' : ''}"><td>${b.no}</td><td>${esc(d)}<br>${esc(t || '')}</td><td>${esc(sp > 0 ? b.account.slice(0, sp) : b.account)}<br>${esc(sp > 0 ? b.account.slice(sp + 1) : '')}</td>
          <td>${esc(b.depositor)}${btns(b, 'name')}</td><td><b>${num(b.amount)} 원</b>${btns(b, 'amount')}</td>
          <td>${b.state === '2' ? '완료' : '<span class="red">미완료</span>'}</td>
          <td>${b.state === '2' ? '완료' : `<select data-st="${b.id}">${ADM.opts([['1', '미확인'], ['3', '수동처리'], ['4', '보류'], ['5', '취소']], b.state)}</select>`}</td><td>${esc(b.doneAt || '')}</td><td></td></tr>`; }).join('');
      let right = '';
      const b = p.sel && PW.db.bankIn.filter(x => x.id === p.sel)[0];
      if (b) {
        const by = p.by || 'name', kind = p.kind || 'pay', cands = PW.bankCandidates(b.id, by, kind), no = bankNo(b);
        const head = kind === 'pay' ? ['No', '신청일자', '회원명(아이디)', '입금자명', '결제금액', '상태', '-'] : ['No', '입금일자', '회원명(아이디)', '입금자명', '금액', '상태', '등록일', '-'];
        right = `<div class="mem-ttl">※ 무통장입금 번호 ${no} 에 대한 "${esc(by === 'name' ? b.depositor : num(b.amount))}" 검색 : ${kind === 'pay' ? '결제 신청 목록' : '예치금 신청 목록'}</div>
          ${tbl(head, cands.map(r => { const m = memberOf(r.memberId); return `<tr><td class="l"><input type="checkbox" class="ck" value="${r.id}"><br>${no}</td><td>${esc(r.at)}</td><td>${esc(m.name)}(${esc(m.loginId)})</td><td><b>${esc(r.depositor)}</b></td><td><b class="${r.amount === b.amount ? 'blue' : 'red'}">${num(r.amount)} 원</b></td><td>${kind === 'pay' ? '미결제' : '미확인'}</td>${kind === 'pay' ? '' : `<td>${esc(r.at)}</td>`}<td><button class="btn" data-link="${r.id}">수동처리</button></td></tr>`; }).join('') || empty(head.length, kind === 'pay' ? '검색된 결제 건이 없습니다' : '검색된 예치금 건이 없습니다'))}
          <div style="margin-top:8px"><button class="btn" id="linkMany">무통장입금 수동처리</button></div>`;
      } else right = '<div class="mem-ttl">※ 우측 : 무통장 입금 및 예치금 신청 건 목록</div>';
      return `<div class="mem-split"><div class="mem-bk"><div class="search mem-tight"><div class="mem-col">${sizeF(p, 10)}</div><div class="mem-col">${lab('시작일 ~ 종료일', `<input type="date" name="from" value="${esc(from)}"><input type="date" name="to" value="${esc(to)}">`)}</div>
        ${lab('상태', sel('state', p, Object.entries(PW.BANK_STATE).map(([k, v]) => [k, v]), '전체'))}${lab('완료여부', sel('done', p, [['N', '미완료'], ['Y', '완료']], '전체'))}${lab('계좌번호', inp('account', p))}${lab('입금인', inp('depositor', p, 'w-l'))}${lab('금액', inp('amount', p))}
        <div class="mem-col">${goBtn}<button class="btn green" data-xls>엑셀 다운로드</button></div></div>
        ${tbl(['No', '입금일', '계좌번호', '입금인', '금액', '완료여부', '상태', '처리일', '-'], body || empty(9))}${pg.html}${PW.api && PW.api.enabled && PW.api.enabled() ? '' : '<div class="btnrow"><button class="btn" id="bkNew">입금 내역 추가(목업)</button></div>'}</div><div>${right}</div></div>`;
    },
    after(p, root) {
      bind(root);
      $$('[data-find]', root).forEach(b => (b.onclick = () => ADM.setParams({ sel: b.dataset.find, by: b.dataset.by, kind: b.dataset.kind })));
      $$('[data-st]', root).forEach(s => (s.onchange = () => { if (!confirm('선택한 상태로 변경하시겠습니까?')) { ADM.refresh(); return; } ADM.say(PW.setBankState(s.dataset.st, s.value)); }));
      const link = ids => {
        const b = PW.db.bankIn.filter(x => x.id === p.sel)[0]; if (!b) return;
        const reqs = ids.map(id => PW.db.depositReqs.filter(r => r.id === id)[0]).filter(Boolean), sum = reqs.reduce((s, r) => s + r.amount, 0);
        if (!reqs.length) return ADM.toast('연결할 신청 건을 선택해 주십시오', true);
        if (!confirm(`선택 결제(예치금)을 무통장입금 번호(${bankNo(b)})에 연결시키시겠습니까?` + (sum !== b.amount ? `\n※ 입금 ${won(b.amount)} 과 신청 합계 ${won(sum)} 이 다릅니다.` : ''))) return;
        let paid = 0;
        for (const r of reqs) { const x = PW.linkBankIn(b.id, r.id, ADM.ME, true); if (!ADM.say(x)) return; paid += x.paidOrders.length; }
        ADM.toast('연결해 입금 확인했습니다' + (paid ? ` · 걸린 주문 ${paid}건 결제됨` : '') + (sum !== b.amount ? ` · 입금 ${won(b.amount)} / 신청 ${won(sum)} — 입금액만큼 충전` : '')); ADM.setParams({ sel: '' });
      };
      $$('[data-link]', root).forEach(b => (b.onclick = () => link([b.dataset.link])));
      const lm = $('#linkMany', root); if (lm) lm.onclick = () => link(checked(root));
      if ($('#bkNew', root)) $('#bkNew', root).onclick = () => {
        const body = ADM.modal('■ 입금 내역 추가(목업)', `<table class="form mem-arum"><tr><th>입금인</th><td><input id="bkN"></td></tr><tr><th>금액</th><td><input id="bkA" type="number" min="1"> 원</td></tr></table><div class="modal__foot"><button class="btn fill" id="bkS">저 장</button><button class="btn" data-close>닫 기</button></div>`, { width: 460 });
        $('#bkS', body).onclick = () => { if (ADM.say(PW.addBankIn({ depositor: $('#bkN', body).value, amount: $('#bkA', body).value }))) { ADM.toast('입금 내역을 추가했습니다'); ADM.closeModal(body); } };
      };
      $('[data-xls]', root).onclick = () => ADM.download('무통장입금내역.csv', [['No', '입금일', '계좌', '입금인', '금액', '상태', '처리일']].concat(bankIns().sort((a, b) => bankNo(b) - bankNo(a)).map(b => [bankNo(b), b.at, b.account, b.depositor, b.amount, PW.BANK_STATE[b.state], b.doneAt])));
    }
  });

  /* ================= 알림메시지 ================= */
  /* 보낸사람 칸: 아름은 관리자 아이디. 쪽지에 남은 보낸 사람 이름(n.from)으로 관리자 줄을 찾아 아이디를 보이고, 못 찾으면 적힌 이름 그대로 */
  const fromId = n => { const nm = n.from || (n.kind === 'note' ? '관리자' : '시스템'), a = ((PW.db.admins || []).filter(x => x.name === nm || x.loginId === nm)[0]) || (nm === '관리자' && ADM.admin && ADM.admin()) || null; return a && a.loginId ? a.loginId : nm; };
  ADM.screen({
    id: 'member/note', menu: M, sub: '알림메시지', order: 6,
    render(p) {
      const rows = PW.db.notices.map((n, i) => Object.assign({ no: i + 1 }, n)).filter(n => PW.isNote(n) && inR(n.at, p) && (!p.read || (p.read === 'Y') === !!n.read) && has(n.orderId, p.orderNo) && has(memberOf(n.memberId).name, p.name) && has(noteTitle(n), p.title) && has(fillNote(n), p.cont)).sort((a, b) => b.at.localeCompare(a.at));
      const pg = pager(rows, p), body = pg.rows.map(n => { const m = memberOf(n.memberId);
        return `<tr><td class="l"><label><input type="checkbox" class="ck" value="${n.id}"> ${n.no}</label></td><td class="l">${esc(m.name)} (${esc(m.loginId)})</td><td><b class="blue">${esc(n.orderId || '')}</b></td><td class="l"><a data-v="${n.id}"><b>${esc(noteTitle(n))}</b></a></td><td title="${esc(n.from || '관리자')}" data-noi18n>${esc(fromId(n))}</td><td>${n.read ? esc(String(n.readAt || '').slice(0, 16) || '읽음') : '읽지않음'}${n.hidden ? ' <span class="muted">(고객 삭제)</span>' : ''}</td><td class="muted">${esc(n.at)}</td></tr>`; }).join('');
      return `<div class="search mem-tight">${sizeF(p)}${dateF(p)}${lab('읽음여부', sel('read', p, [['Y', '읽음'], ['N', '읽지않음']], '= 선택'))}${lab('주문번호', inp('orderNo', p))}${lab('회원이름', inp('name', p))}${lab('제목', inp('title', p, 'w-l'))}${lab('내용', inp('cont', p, 'w-l'))}${goBtn}<button class="btn" id="ntNew">알림메시지발송</button></div>
        ${tbl([ckAll('No'), '회원이름', '주문번호', '제목', '보낸사람', '읽음', '보낸일자'], body || empty(7))}
        <div class="btnrow between"><button class="btn red" id="ntDel">삭제</button></div>${pg.html}`;
    },
    after(p, root) {
      bind(root);
      $$('[data-v]', root).forEach(a => (a.onclick = () => { const n = PW.db.notices.filter(x => x.id === a.dataset.v)[0]; ADM.modal(noteTitle(n), `<table class="form"><tr><th>받은 회원</th><td>${esc(memberOf(n.memberId).name)}</td></tr><tr><th>보낸 사람 · 일자</th><td>${esc(n.from || '시스템')} · ${esc(n.at)}${n.hidden ? ' · 고객 삭제' : ''}</td></tr><tr><th>내용</th><td ${n.html ? 'class="mem-rich">' + cleanHtml(n.html) : 'style="white-space:pre-wrap">' + esc(fillNote(n))}</td></tr></table><div class="modal__foot"><button class="btn" data-close>닫 기</button></div>`, { width: 600 }); }));
      $('#ntNew', root).onclick = () => ADM.pop.noteSend('');
      $('#ntDel', root).onclick = () => { const ids = checked(root); if (!ids.length) return ADM.toast('삭제할 알림메시지를 선택해 주십시오', true); if (!confirm('선택 알림메시지 건을 삭제하시겠습니까?')) return; PW.db.notices = PW.db.notices.filter(n => ids.indexOf(n.id) < 0); PW.save(); ADM.toast(`${ids.length}건 삭제했습니다`); };
    }
  });

  /* ================= 회원등업관리 ================= */
  ADM.screen({
    id: 'member/gradeup', menu: M, sub: '회원등업관리', order: 7,
    render(p) {
      const days = p.period === undefined ? 365 : +p.period;
      const list = PW.gradeCandidates(days).filter(c => !p.grade || c.member.grade === +p.grade);
      const cpA = g => PW.gradeCoupon(g).amt, cpQ = g => PW.gradeCoupon(g).cnt;   // 환경설정 > 회원등급관리에서 저장한 값
      const gi = g => `배송건수 ${g.from}~${g.to >= 999999 ? '' : g.to} / 구매수수료 ${g.buyFee}% / 포인트적립 ${g.pointRate || 0}% / 등업쿠폰 ${cpA(g) ? '￦' + num(cpA(g)) + ' ' + cpQ(g) + '개' : '없음'}`;
      const body = list.map(c => `<tr><td class="l"><label><input type="checkbox" class="ck" value="${c.member.id}"> ${esc(mcode(c.member))}</label></td><td>${esc(c.member.name)}</td><td>${esc(lvl(c.member.grade))}</td><td><b>${c.done}</b></td><td><b class="blue">${esc(lvl(c.next.no))}</b></td><td class="l">${esc(gi(c.next))}</td></tr>`).join('');
      return `<div class="search mem-tight mem-narrow">${lab('회원등급', sel('grade', p, gradeOpts(), '= 전체', 'w-s'))}${lab('일수', `<select name="period">${ADM.opts([['180', '6개월'], ['365', '1년'], ['0', '누적']], days)}</select>`)}${goBtn}<span style="width:70px"></span>${lab('발급여부', `<select name="cpn" class="w-l">${ADM.opts([['Y', '등업쿠폰 발급'], ['N', '등업쿠폰 미발급']], p.cpn || 'Y')}</select>`)}${lab('유효일', `<select name="valid" class="w-s">${ADM.opts([[30, '30일'], [60, '60일'], [90, '90일'], [120, '120일']], p.valid || 30)}</select>`)}<button class="btn" id="guGo">회원등업처리</button></div>
        ${tbl([ckAll('회원코드'), '회원이름', '현재등급', '완료건수', '다음등급', '다음등급정보'], body || empty(6), 'mem-narrow')}`;
    },
    after(p, root) {
      bind(root);
      $('#guGo', root).onclick = () => {
        const ids = checked(root); if (!ids.length) return ADM.toast('등업할 회원을 선택해 주십시오', true);
        if (!confirm('선택 회원을 등업처리하시겠습니까?')) return;
        /* 누르는 순간 화면의 선택값을 읽음(검색을 다시 누르지 않아도 고른 값대로) */
        const days = p.period === undefined ? 365 : +p.period, withCoupon = $('[name=cpn]', root).value === 'Y', valid = +$('[name=valid]', root).value || 30; let cp = 0, ok = 0; const why = [];
        ids.forEach(id => { const nx = PW.gradeByCount(PW.doneCount(id, days)); if (!nx) { why.push(memberOf(id).name + ': 올라갈 등급이 없습니다'); return; } const r = PW.upgradeMember(id, nx.no, ADM.ME, { withCoupon, days: valid }); if (r && r.ok === false) why.push(memberOf(id).name + ': ' + (r.why || '실패')); else { ok++; cp += (r && r.issued) || 0; } });
        if (ok) ADM.toast(`${ok}명 등업 처리했습니다` + (cp ? ` · 등업쿠폰 ${cp}장 발급` : withCoupon ? '' : ' · 등업쿠폰 미발급'));
        if (why.length) ADM.toast(`${why.length}건 처리하지 못했습니다 — ${why.slice(0, 3).join(' / ')}`, true);
      };
    }
  });

  /* ================= (아름에 없음, 끝에 덧붙임) 예치금환불신청 ================= */
  ADM.screen({
    id: 'member/refund', menu: M, sub: '예치금환불신청', order: 8,
    render(p) {
      const rows = PW.db.refundReqs.filter(r => inR(r.at, p) && (!p.state || r.state === p.state) && has(memberOf(r.memberId).name, p.name) && has(r.holder, p.holder)).sort((a, b) => b.at.localeCompare(a.at));
      const pg = pager(rows, p), S = { WAIT: '<span class="tag warn">환불 대기</span>', DONE: '<span class="tag ok">환불 완료</span>', REJECT: '<span class="tag bad">거절</span>' };
      const body = pg.rows.map((r, i) => { const m = memberOf(r.memberId); return `<tr><td>${pg.total - ((pg.page - 1) * size(p) + i)}</td><td>${mlink(m)}<br><span class="muted">잔액 ${won(m.balance)}</span></td><td><b>${num(r.amount)}</b></td><td class="l">${esc(r.bank)} ${esc(r.account)}<br>예금주 ${esc(r.holder)}</td><td>${S[r.state]}</td><td>${esc(r.at)}</td><td>${esc(r.doneAt || '')}</td><td class="l">${esc(r.memo || '')}</td>
        <td>${r.state === 'WAIT' ? `<button class="btn" data-rok="${r.id}">환불 완료</button> <button class="btn red" data-rno="${r.id}">거절</button>` : ''}</td></tr>`; }).join('');
      return `<div class="search mem-tight">${sizeF(p)}${dateF(p)}${lab('상태', sel('state', p, [['WAIT', '환불 대기'], ['DONE', '환불 완료'], ['REJECT', '거절']], '= 선택'))}${lab('회원이름', inp('name', p))}${lab('예금주', inp('holder', p))}${goBtn}<button class="btn green" data-xls>엑셀다운로드</button></div>
        ${tbl(['No', '회원', '환불 금액(￦)', '환불 계좌', '상태', '신청일자', '처리일', '메모', '-'], body || empty(9))}${pg.html}`;
    },
    after(p, root) {
      bind(root);
      $$('[data-rok]', root).forEach(b => (b.onclick = () => { if (confirm('환불 계좌로 송금을 마쳤습니까? 환불 완료 처리합니다.') && ADM.say(PW.completeRefund(b.dataset.rok, ADM.ME))) ADM.toast('환불 완료 처리했습니다'); }));
      $$('[data-rno]', root).forEach(b => (b.onclick = () => { const memo = prompt('거절 사유', '계좌 정보를 확인할 수 없습니다'); if (memo === null) return; if (ADM.say(PW.rejectRefund(b.dataset.rno, ADM.ME, memo))) ADM.toast('거절하고 예치금을 되돌렸습니다'); }));
      $('[data-xls]', root).onclick = () => ADM.download('예치금환불신청.csv', [['No', '신청일', '회원', '아이디', '금액', '은행', '계좌', '예금주', '상태', '처리일', '메모']].concat(PW.db.refundReqs.filter(r => inR(r.at, p) && (!p.state || r.state === p.state)).map((r, i) => [i + 1, r.at, memberOf(r.memberId).name, memberOf(r.memberId).loginId, r.amount, r.bank, r.account, r.holder, { WAIT: '대기', DONE: '완료', REJECT: '거절' }[r.state], r.doneAt, r.memo])));
    }
  });

  /* ================= (아름에 없음, 끝에 덧붙임) 1:1문의 ================= */
  function allInq() { const out = []; PW.db.members.forEach(m => (m.inquiries || []).forEach(q => out.push({ m, q }))); return out.sort((a, b) => b.q.at.localeCompare(a.q.at)); }
  ADM.screen({
    id: 'member/inquiry', menu: M, sub: '1:1문의', order: 9,
    render(p) {
      const rows = allInq().filter(x => inR(x.q.at, p) && (!p.state || (p.state === 'open') === !x.q.answer) && has(x.m.name, p.name) && has(x.q.title + ' ' + x.q.text, p.title) && (!p.cat || x.q.cat === p.cat));
      const pg = pager(rows, p), cats = [...new Set(allInq().map(x => x.q.cat))];
      const body = pg.rows.map((x, i) => `<tr><td>${pg.total - ((pg.page - 1) * size(p) + i)}</td><td>${mlink(x.m)}</td><td>${esc(x.q.cat)}</td><td class="l"><a data-iq="${x.m.id}|${x.q.id}"><b>${esc(x.q.title)}</b></a></td><td class="muted">${esc(x.q.at)}</td><td>${x.q.answer ? '답변완료' : '<span class="red">문의중</span>'}</td><td>${esc(x.q.answeredAt || '')}</td><td><button class="btn ${x.q.answer ? '' : 'fill'}" data-iq="${x.m.id}|${x.q.id}">${x.q.answer ? '답변 보기' : '답변'}</button></td></tr>`).join('');
      return `<div class="search mem-tight">${sizeF(p)}${dateF(p)}${lab('상태', sel('state', p, [['open', '문의중'], ['done', '답변완료']], '= 선택'))}${lab('분류', sel('cat', p, cats, '= 선택'))}${lab('회원이름', inp('name', p))}${lab('제목·내용', inp('title', p, 'w-l'))}${goBtn}</div>
        ${tbl(['No', '회원', '분류', '제목', '등록일', '상태', '답변일', '-'], body || empty(8))}${pg.html}`;
    },
    after(p, root) { bind(root); $$('[data-iq]', root).forEach(a => (a.onclick = () => { const [m, q] = a.dataset.iq.split('|'); ADM.pop.inquiry(m, q); })); }
  });
  ADM.topCounts.push({ label: '1:1문의 문의중', count: () => PW.openInquiries().length, href: '#/board/l-qna?tab=' + encodeURIComponent('문의중'), unit: '개' });

  /* ================= (아름에 없음, 끝에 덧붙임) 세금계산서요청 ================= */
  ADM.screen({
    id: 'member/tax', menu: M, sub: '세금계산서요청', order: 10,
    render(p) {
      const rows = PW.taxRequests().filter(o => inR(o.created, p) && (!p.done || (p.done === 'Y') === !!o.taxInvoice.done) && has(o.id, p.orderNo) && has(memberOf(o.memberId).name, p.name)).sort((a, b) => b.created.localeCompare(a.created));
      const pg = pager(rows, p);
      const body = pg.rows.map(o => { const m = memberOf(o.memberId), t = o.taxInvoice; return `<tr><td><input type="checkbox" class="ck" value="${o.id}"></td><td><a href="#/order/view?id=${esc(o.id)}"><b>${esc(o.id)}</b></a></td><td>${mlink(m)}</td><td class="mono">${esc(m.bizNo || (o.receiver || {}).bizNo || '')}</td><td><b>${num((o.fees || {}).total)}</b></td><td>${esc(t.email || m.email || '')}</td><td>${esc(PW.STATUS(o.status))}</td><td>${t.done ? `발행 ${esc(t.doneAt || '')}` : '<span class="red">발행 전</span>'}</td><td>${t.done ? `<button class="btn" data-tx="${o.id}" data-v="0">발행 취소</button>` : `<button class="btn fill" data-tx="${o.id}" data-v="1">발행 처리</button>`}</td></tr>`; }).join('');
      return `<div class="search mem-tight">${sizeF(p)}${dateF(p)}${lab('발행여부', sel('done', p, [['N', '발행 전'], ['Y', '발행']], '= 선택'))}${lab('주문번호', inp('orderNo', p))}${lab('회원이름', inp('name', p))}${goBtn}</div>
        ${tbl(['', '주문번호', '회원명(아이디)', '사업자번호', '금액(￦)', '받을 이메일', '주문상태', '발행 여부', '-'], body || empty(9, '세금계산서 발행 요청이 없습니다.'))}
        <div class="btnrow between"><button class="btn" id="txAll">선택 발행 처리</button></div>${pg.html}`;
    },
    after(p, root) {
      bind(root);
      $$('[data-tx]', root).forEach(b => (b.onclick = () => { if (ADM.say(PW.setTaxDone(b.dataset.tx, b.dataset.v === '1', ADM.ME))) ADM.toast(b.dataset.v === '1' ? '발행 처리했습니다' : '발행을 취소했습니다'); }));
      $('#txAll', root).onclick = () => { const ids = checked(root); if (!ids.length) return ADM.toast('주문을 선택해 주십시오', true); ids.forEach(id => PW.setTaxDone(id, true, ADM.ME)); ADM.toast(`${ids.length}건 발행 처리했습니다`); };
    }
  });
  ADM.topCounts.push({ label: '세금계산서 요청', count: () => PW.taxRequests().filter(o => !o.taxInvoice.done).length, href: '#/member/tax?done=N', unit: '건' });

  /* ================= 쿠폰관리 > 쿠폰발급내역 ================= */
  function couponRows(p) {
    const out = [], usable = p.usable || 'Y';
    PW.db.members.forEach(m => (m.coupons || []).forEach(c => out.push({ m, c })));
    return out.filter(({ m, c }) => { const ok = PW.couponState(c) === 'OK';
      return inR(c.issuedAt, p) && (usable === 'A' || (usable === 'Y') === ok) && (!p.issue || c.src === p.issue) && (!p.ckind || p.ckind === 'ship') && has(m.name, p.name) && has(m.loginId, p.loginId) && has(m.box, p.box) && has(c.orderId, p.orderNo); })
      .sort((a, b) => b.c.issuedAt.localeCompare(a.c.issuedAt));
  }
  ADM.screen({
    id: 'coupon/list', menu: C, sub: '쿠폰발급내역', order: 1,
    render(p) {
      const pg = pager(couponRows(p), p);
      const body = pg.rows.map(({ m, c }, i) => { const st = PW.couponState(c); return `<tr><td class="l"><label><input type="checkbox" class="ck" value="${m.id}|${c.id}" ${st === 'OK' ? '' : 'disabled'}> ${pg.total - ((pg.page - 1) * size(p) + i)}</label></td><td title="${esc(c.name)}">배송비용 (${esc(PW.COUPON_ISSUE[c.src] || c.src)})</td><td><b>${esc(PW.couponText(c))}</b></td><td>${esc(c.expires)}</td><td>${mlink(m)}</td><td>${st === 'OK' ? '사용가능' : st === 'USED' ? `사용${c.orderId ? ' (' + esc(c.orderId) + ')' : ''}` : `<span class="muted">${PW.COUPON_STATE[st]}</span>`}</td><td class="muted">${esc(c.issuedAt)}</td></tr>`; }).join('');
      return `<div class="search mem-tight">${sizeF(p)}${dateF(p)}${lab('사용가능여부', `<select name="usable">${ADM.opts([['A', '= 선택'], ['Y', '사용가능'], ['N', '사용불가']], p.usable || 'Y')}</select>`)}${lab('발급구분', sel('issue', p, [['SIGNUP', '회원가입 이벤트'], ['ADMIN', '관리자 발급'], ['GRADEUP', '회원등업 쿠폰발급'], ['EVENT', '이벤트 발급']], '= 선택', 'w-l'))}${lab('쿠폰종류', sel('ckind', p, [['ship', '배송비용']], '= 선택'))}${lab('회원이름', inp('name', p))}${lab('회원아이디', inp('loginId', p, 'w-l'))}${lab('사서함번호', inp('box', p))}${lab('주문번호', inp('orderNo', p))}${goBtn}<button class="btn" id="cpMem">회원별 쿠폰발급</button><button class="btn" id="cpGrade">등급별 쿠폰발급</button></div>
        ${tbl([ckAll('No'), '쿠폰종류 (발급구분)', '금액', '유효일자', '소유회원', '사용여부', '발급일자'], body || empty(7))}
        <div class="btnrow between"><button class="btn red" id="cpDel">삭제</button></div>${pg.html}`;
    },
    after(p, root) {
      bind(root);
      $('#cpMem', root).onclick = () => ADM.pop.couponIssue('member'); $('#cpGrade', root).onclick = () => ADM.pop.couponIssue('grade');
      $('#cpDel', root).onclick = () => { const ids = checked(root); if (!ids.length) return ADM.toast('쿠폰을 선택해 주십시오', true); if (!confirm('선택 쿠폰을 삭제하시겠습니까?')) return; ids.forEach(v => { const [m, c] = v.split('|'); PW.cancelCoupon(m, c, ADM.ME); }); ADM.toast(`${ids.length}장 삭제했습니다`); };
    }
  });

  /* ================= 쿠폰관리 > 이벤트쿠폰 ================= */
  const targetText = d => { const t = d.target || {}; return t.type === 'new' ? '신규 가입자' : t.type === 'grade' ? (t.grades || []).map(lvl).join('·') : t.type === 'members' ? `회원 ${(t.ids || []).length}명` : '회원 전체'; };
  /* 아름에 없는 설정(쿠폰 번호·등록 한도·대상·정률)까지 만드는 상세 팝업 */
  function defPop() {
    const html = `<table class="form mem-arum">
      <tr><th>쿠폰 이름 *</th><td><input id="dfName" style="width:280px" placeholder="예: 12월 배송비 할인"></td></tr>
      <tr><th>발급구분</th><td><select id="dfSrc"><option value="EVENT">이벤트 발급(관리자가 일괄 발급)</option><option value="SIGNUP">회원가입 이벤트(가입 때 자동 발급)</option></select></td></tr>
      <tr><th>쿠폰종류</th><td><select id="dfKind"><option value="FIXED">배송비용 정액(￦)</option><option value="RATE">배송비용 정률(%)</option></select></td></tr>
      <tr><th>금액 *</th><td><input id="dfVal" type="number" min="1" style="width:120px"> <span id="dfUnit">원</span> &nbsp; <select id="dfQty">${ADM.opts([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 1)}</select> 개(1인당)</td></tr>
      <tr><th>쿠폰 번호</th><td><input id="dfCode" style="width:200px" placeholder="고객이 번호로 등록할 때 쓰는 글자(선택)"> &nbsp; 등록 한도 <input id="dfLimit" type="number" min="0" value="0" style="width:80px"> 명(0 = 제한 없음)</td></tr>
      <tr><th>이벤트기간</th><td><input type="date" id="dfFrom"> ~ <input type="date" id="dfTo"></td></tr>
      <tr><th>유효일 *</th><td>발급일로 부터 <input id="dfDays" type="number" min="1" value="60" style="width:70px"> 일</td></tr>
      <tr><th>사용여부</th><td><select id="dfUse"><option value="Y">사용</option><option value="N">중지</option></select></td></tr>
      <tr id="dfTgtRow"><th>대상</th><td><label><input type="radio" name="dfT" value="all" checked> 회원 전체</label> <label><input type="radio" name="dfT" value="grade"> 등급</label> <label><input type="radio" name="dfT" value="members"> 회원 고르기</label>
        <div id="dfGr" hidden style="margin-top:4px">${gradeOpts().map(g => `<label><input type="checkbox" class="dfg" value="${g[0]}"> ${esc(g[1])}</label>`).join(' ')}</div><div id="dfPk" hidden></div><div id="dfNames" hidden></div></td></tr>
      <tr id="dfNowRow"><th>바로 발급</th><td><label><input type="checkbox" id="dfNow"> 저장하고 바로 일괄 발급</label></td></tr></table>
      <div class="modal__foot"><button class="btn fill" id="dfSave">저 장</button><button class="btn" data-close>닫 기</button></div>`;
    const body = ADM.modal('■ 쿠폰 만들기(상세)', html, { width: 820 });
    const pk = picker($('#dfPk', body), { multi: true, nameEl: $('#dfNames', body) });
    const upd = () => { const t = $('[name=dfT]:checked', body).value, signup = $('#dfSrc', body).value === 'SIGNUP'; $('#dfGr', body).hidden = t !== 'grade'; $('#dfPk', body).hidden = $('#dfNames', body).hidden = t !== 'members'; $('#dfTgtRow', body).hidden = signup; $('#dfNowRow', body).hidden = signup; $('#dfUnit', body).textContent = $('#dfKind', body).value === 'RATE' ? '%' : '원'; };
    $$('[name=dfT],#dfSrc,#dfKind', body).forEach(e => (e.onchange = upd)); upd();
    $('#dfSave', body).onclick = () => {
      const t = $('[name=dfT]:checked', body).value, src = $('#dfSrc', body).value;
      const r = PW.addCouponDef({ name: $('#dfName', body).value, src, kind: $('#dfKind', body).value, value: $('#dfVal', body).value, qty: $('#dfQty', body).value, from: $('#dfFrom', body).value, to: $('#dfTo', body).value, days: $('#dfDays', body).value, use: $('#dfUse', body).value, code: $('#dfCode', body).value, limit: $('#dfLimit', body).value,
        target: { type: t, grades: $$('.dfg:checked', body).map(x => +x.value), ids: pk.get() } });
      if (!ADM.say(r)) return;
      let msg = '쿠폰을 만들었습니다';
      if (src !== 'SIGNUP' && $('#dfNow', body).checked) { const x = PW.issueCouponDef(r.def.id, ADM.ME); if (!ADM.say(x)) return; msg += ` · ${x.members}명에게 ${x.coupons}장 발급`; }
      ADM.toast(msg); ADM.closeModal(body);
    };
  }
  ADM.screen({
    id: 'coupon/event', menu: C, sub: '이벤트쿠폰', order: 2,
    render(p) {
      const body = PW.db.coupons.map((d, i) => `<tr><td><b>${esc(PW.COUPON_ISSUE[d.src] || d.src)}</b> (${i + 1})</td><td>배송비용</td><td><b>${esc(PW.couponText(d))} &nbsp; ${d.qty}개</b></td><td>${d.from || d.to ? esc(d.from || '') + ' ~ ' + esc(d.to || '') : ''}</td><td>${d.days} 일</td><td>${d.use === 'Y' ? '사용' : '<span class="red">중지</span>'}</td>
        <td class="l"><button class="btn fill" data-tg="${d.id}">${d.use === 'Y' ? '중지' : '사용'}</button>${d.src === 'SIGNUP' ? '' : ` <button class="btn" data-is="${d.id}">일괄 발급</button>`} <button class="btn red" data-dl="${d.id}">삭제</button></td>
        <td class="l">${esc(d.name)}</td><td>${esc(d.code || '')}${d.limit ? ` (${d.regCount || 0}/${d.limit}명)` : ''}</td><td>${esc(targetText(d))}</td><td>${d.issuedCount}장</td></tr>`).join('');
      return `<div class="search mem-tight">
        ${lab('발급구분', '<select id="evSrc" style="width:120px"><option value="">= 선택</option><option value="SIGNUP">회원가입 이벤트</option><option value="EVENT">이벤트 발급(전체 회원)</option></select>')}
        ${lab('쿠폰종류', '<select id="evKind" class="w-s"><option value="">= 선택</option><option value="ship">배송비용</option></select>')}
        ${lab('금액', `<span><select id="evCur" style="width:64px"><option value="">= 선택</option><option value="FIXED">￦</option><option value="RATE">%</option></select> <input id="evVal" type="number" style="width:108px"> <select id="evQty" style="width:44px">${ADM.opts([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 1)}</select> 개</span>`)}
        ${lab('이벤트기간', '<span><input type="date" id="evFrom"> ~ <input type="date" id="evTo"></span>')}
        ${lab('유효일', '<span>발급일로 부터 <input id="evDays" type="number" value="60" style="width:44px"> 일</span>')}
        ${lab('사용여부', '<select id="evUse" class="w-s"><option value="Y">사용</option><option value="N">중지</option></select>')}
        <button class="btn fill" id="evSave">저장</button><button class="btn" id="dfNew">쿠폰 만들기(상세)</button></div>
        ${tbl(['발급구분', '쿠폰종류', '금액', '기간', '발급일로부터', '사용여부', '-', '쿠폰 이름', '쿠폰 번호(등록)', '대상', '발급 누계'], body || empty(11, '이벤트 쿠폰이 없습니다.'))}`;
    },
    after(p, root) {
      $('#dfNew', root).onclick = defPop;
      $('#evSave', root).onclick = () => {
        const src = $('#evSrc', root).value; if (!src) return ADM.toast('발급구분을 선택해 주십시오', true);
        if (!$('#evKind', root).value) return ADM.toast('쿠폰종류를 선택해 주십시오', true);
        const kind = $('#evCur', root).value; if (!kind) return ADM.toast('화폐를 선택해 주십시오', true);
        const r = PW.addCouponDef({ name: src === 'SIGNUP' ? '회원가입 이벤트' : '이벤트 쿠폰', src, kind, value: $('#evVal', root).value, qty: $('#evQty', root).value, from: $('#evFrom', root).value, to: $('#evTo', root).value, days: $('#evDays', root).value, use: $('#evUse', root).value, target: { type: 'all' } });
        if (ADM.say(r)) ADM.toast('저장했습니다');
      };
      $$('[data-tg]', root).forEach(b => (b.onclick = () => { if (confirm('해당 이벤트의 사용 변경을 하시겠습니까?')) PW.toggleCouponDef(b.dataset.tg); }));
      $$('[data-is]', root).forEach(b => (b.onclick = () => { const d = PW.db.coupons.filter(x => x.id === b.dataset.is)[0]; if (!confirm(`${String(d.name || '').replace(/\s*쿠폰\s*$/, '')} 쿠폰을 ${targetText(d)}에게 ${d.qty}장씩 발급하시겠습니까?`)) return; const r = PW.issueCouponDef(d.id, ADM.ME); if (ADM.say(r)) ADM.toast(`${r.members}명에게 ${r.coupons}장 발급` + (r.skipped ? ` (이미 받은 ${r.skipped}명 제외)` : '')); }));
      $$('[data-dl]', root).forEach(b => (b.onclick = () => { if (confirm('이 이벤트를 삭제하시겠습니까? (이미 발급한 쿠폰은 그대로입니다)')) PW.deleteCouponDef(b.dataset.dl); }));
    }
  });
})();
