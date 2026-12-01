/* 포스트윙 관리자 화면 — SMS관리 (아름 SMS관리와 같은 메뉴·같은 칸)
   SMS 발송 / 알림톡 발송내역 / 알림톡(SMS) 관리 / SMS 문구관리 / 포인트내역 + (아름에 없어 맨 끝에 덧붙인) 발송 연동 설정
   화면 구성은 아름 그대로이고, 아름에 없는 것(덧붙임)은 각 화면의 끝(검색 줄 둘째 줄·표 마지막 칸·표 아래)에만 둔다.
   자료·발송 규칙은 shared/store.notify.js (PW.sendNotice · PW.sendSms · db.settings.notifyTpl · db.notices)
   다른 파일에서 부르는 팝업: ADM.pop.sms(회원 id·전화번호 또는 그 목록) · ADM.pop.noticeView(알림 id) · ADM.pop.tplEdit(틀 코드) · ADM.pop.smsText(문구 id) */
(function () {
  'use strict';
  const { $, $$, esc, num, toast, say, opts } = ADM;
  ADM.css('sms');
  const MENU = 'SMS관리';
  const db = () => PW.db, S = () => PW.db.settings;
  const digits = s => String(s || '').replace(/\D/g, '');
  const PAGES = [10, 15, 20, 25, 30, 35, 40, 45, 50];
  const grades = () => (S().grades || []).map(g => [g.no, g.no + '레벨']);
  const whenText = t => PW.STATUS_TABLE[t.when] ? '주문 상태가 ' + PW.STATUS(t.when) + '(으)로 바뀜' : t.when;
  const STATE_TAG = { '발송': 'ok', '모의': 'gray', '대기': 'warn', '실패': 'bad', '보내지 않음': 'gray' };
  const stateTag = n => `<span class="tag ${STATE_TAG[n.state] || 'gray'}" title="${esc(n.result || '')}">${esc(n.state === '모의' ? '모의(연동 전)' : n.state)}</span>`;
  const byteLine = text => { const b = PW.smsBytes(text); return `${b} byte · ${b > S().lmsFrom ? 'LMS' : 'SMS'}`; };
  /* 잔여 포인트가 없거나 모자라면 발송 단추에서 미리 막고 까닭을 알림. need = 이번에 드는 포인트(모르면 0) */
  const lowPoint = need => {
    const pt = +(PW.smsPointLeft ? PW.smsPointLeft() : S().smsPoint) || 0;
    if (pt <= 0) { toast(`잔여 포인트가 ${num(pt)}P 입니다. 포인트를 충전한 뒤 보내 주십시오 (SMS관리 > 포인트내역 > 포인트 충전 등록)`, true); return true; }
    if (need > pt) { toast(`포인트가 모자랍니다. 이번 발송에 ${num(need)}P 가 드는데 남은 포인트는 ${num(pt)}P 입니다`, true); return true; }
    return false;
  };
  const EMPTY = n => `<tr><td colspan="${n}" class="l smsempty">자료가 없습니다.</td></tr>`;
  /* 검색 줄: [data-k] 칸을 모아 주소에 싣는다 */
  function bindSearch(root) {
    const go = () => { const p = { page: 1 }; $$('.search [data-k]', root).forEach(el => (p[el.dataset.k] = el.value.trim())); if ('ym' in p && !p.ym) p.ym = 'all'; ADM.setParams(p); };
    const b = $('.search [data-go]', root); if (b) b.onclick = go;
    $$('.search input', root).forEach(i => (i.onkeydown = e => { if (e.key === 'Enter') go(); }));
  }
  /* 카카오톡 말풍선 모양 미리보기 */
  function bubble(text, buttons, channel) {
    if (channel === '문자') return `<div class="phone phone--sms"><div class="phone__from">${esc(S().notifyApi.sender || '발신번호')}</div><div class="sms__b">${esc(text)}</div><div class="phone__meta">${esc(byteLine(text))}</div></div>`;
    return `<div class="phone"><div class="phone__from">포스트윙</div><div class="kko"><div class="kko__head">알림톡 도착</div><div class="kko__body">${esc(text)}</div>` +
      (buttons || []).filter(b => b.name).map(b => `<div class="kko__btn" title="${esc(b.url || '')}">${esc(b.name)}</div>`).join('') + `</div></div>`;
  }

  /* =====================================================================
     1. SMS 발송 (아름 Sms_W 개인 / SmsGrade_W 단체 · 오른쪽 SmsText_S 문자보관함·회원목록)
     ===================================================================== */
  const D = { mode: 'P', to: '', grade: '', text: '', pane: 'box', q: { size: 10, grade: '', id: '', name: '', box: '', page: 1, done: false } };
  const toList = () => D.to.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
  function addTo(v) {
    const m = PW.member(v), phone = m ? m.phone : String(v).trim(); if (!phone) return;
    if (!toList().some(t => digits(t) === digits(phone))) D.to = toList().concat(phone).join(', ');
  }
  function groupTargets() { return D.grade === 'all' ? db().members : db().members.filter(m => String(m.grade) === String(D.grade)); }
  function compose(el, inModal) {
    const cost = PW.noticeCost;
    function plan() {
      /* 예상 인원은 실제 발송과 같은 기준(공용 PW.smsPlan): 탈퇴 회원·휴대폰 아닌 번호·수신 거부·겹친 번호를 뺌 */
      const targets = D.mode === 'P' ? toList() : (D.grade ? groupTargets().map(m => m.id) : []);
      const pl = PW.smsPlan ? PW.smsPlan(targets) : { total: targets.length, send: targets.length, skipped: [] }, kind = PW.smsKind(D.text);
      return { list: { length: pl.total }, okN: pl.send, kind, need: pl.send * cost(kind), skipped: pl.skipped };
    }
    function info() {
      const { list, okN, kind, need, skipped } = plan(), pt = +S().smsPoint || 0;
      return `받는 사람 <b>${num(okN)}</b>명${list.length - okN ? ` <span class="red" title="${esc(skipped.slice(0, 8).map(x => (x.name || x.to) + ': ' + x.why).join(' / '))}">(제외 ${num(list.length - okN)}명)</span>` : ''} · ${kind} · 예상 <b>${num(need)}</b>P` +
        (pt <= 0 ? ' <b class="red">· 잔여 포인트가 없어 보낼 수 없습니다</b>' : need > pt ? ' <b class="red">· 포인트가 모자랍니다</b>' : '');
    }
    function draw() {
      const q = D.q, rows = db().members.filter(m => (!q.grade || String(m.grade) === q.grade) && (!q.id || (m.loginId || '').includes(q.id)) && (!q.name || (m.name || '').includes(q.name)) && (!q.box || PW.norm(m.box).includes(PW.norm(q.box))));
      const size = +q.size || 10, pages = Math.max(1, Math.ceil(rows.length / size)); q.page = Math.min(Math.max(1, q.page), pages);
      const mem = q.done ? rows.slice((q.page - 1) * size, q.page * size) : [];
      el.innerHTML = `<div class="smsc">
<div class="smsc__left">
  <div class="btnrow smsc__top"><button class="btn" data-mode="${D.mode === 'P' ? 'T' : 'P'}">${D.mode === 'P' ? '단체발송' : '개인발송'}</button><button class="btn green" data-pane="box">문자보관함</button><button class="btn green" data-pane="mem">회원목록</button></div>
  <table class="form smsc__form">
    ${D.mode === 'P'
      ? `<tr><th>받는 사람</th><td><label><input type="radio" checked> 개인</label> <input type="text" id="smsTo" value="${esc(D.to)}"></td></tr>`
      : `<tr><th>회원 등급</th><td><label><input type="radio" checked> 등급</label> <select id="smsGrade">${opts(grades().concat([['all', '전체 회원']]), D.grade, '= 선택')}</select></td></tr>`}
    <tr><th>보내는 사람</th><td>${S().notifyApi.sender ? esc(S().notifyApi.sender) : '<span class="muted">발신번호 미등록</span>'}</td></tr>
    <tr><th>문자 내용<div class="smsc__bytes"><b id="smsBytes">${PW.smsBytes(D.text)}</b> bytes</div></th><td><textarea id="smsText" rows="5">${esc(D.text)}</textarea></td></tr>
  </table>
  <div class="smsc__note">현재 남은 건수는 <b${(+S().smsPoint || 0) <= 0 ? ' class="red"' : ''}>${num(S().smsPoint)}</b>P 입니다.<br>문자 발송은 ${S().lmsFrom}Byte이고 넘어가시면 LMS로 발송됩니다.<br>SMS은 문자 발송의 <b>${cost('SMS')}</b>P 입니다.<br>LMS은 문자 발송의 <b>${cost('LMS')}</b>P 입니다.<br>MMS은 문자 발송의 <b>${cost('MMS')}</b>P입니다. (이미지 파일 첨부)
    <div id="smsInfo">${info()}</div></div>
  <div class="btnrow between"><button class="btn fill" data-act="send">전송하기</button><span class="btnrow"><button class="btn" data-act="close">닫기</button>${D.mode === 'P' ? '<a class="btn green" href="#/sms/text">SMS 문구관리</a>' : ''}</span></div>
</div>
<div class="smsc__right">
  ${D.pane === 'box'
    ? `<h3 class="smsc__h">문자보관함</h3><div class="smsbox">${db().smsTexts.filter(t => t.on).sort((a, b) => a.title.localeCompare(b.title, 'ko')).map(t => `<button class="smsbox__it" data-pick="${esc(t.id)}"><b>${esc(t.title)}</b><span>${esc(t.text)}</span></button>`).join('')}</div>`
    : `<h3 class="smsc__h">회원목록</h3>
       <div class="search"><label>Page<select data-q="size" class="w-s">${opts(PAGES, q.size)}</select></label><label>등급<select data-q="grade" class="w-s">${opts(grades(), q.grade, '= 선택')}</select></label>
        <label>아이디<input data-q="id" value="${esc(q.id)}"></label><label>회원명<input data-q="name" value="${esc(q.name)}"></label><label>사서함<input data-q="box" value="${esc(q.box)}"></label><button class="btn fill" data-act="memsearch">검색</button></div>
       <table class="list"><tr><th>회원명(아이디)</th><th>등급</th><th>핸드폰번호</th><th>-</th></tr>
       ${!q.done ? '<tr><td colspan="4" class="l smsempty">회원목록을 검색해주세요.</td></tr>' : mem.map(m => `<tr><td>${esc(m.name)}(${esc(m.loginId)})</td><td>${m.grade}레벨</td><td>${esc(m.phone)}${m.smsOk === false ? ' <span class="tag gray">수신 거부</span>' : ''}</td><td><button class="btn" data-addm="${esc(m.id)}">선택</button></td></tr>`).join('') || EMPTY(4)}</table>
       <div class="pager"><button data-mp="${q.page - 1}" ${q.page <= 1 ? 'disabled' : ''}>‹</button>${q.done ? `<button class="on">${q.page}</button>` : ''}<button data-mp="${q.page + 1}" ${q.page >= pages ? 'disabled' : ''}>›</button><span class="pager__n">total count ${q.done ? rows.length : 0} / page ${q.page} / total ${q.done ? pages : 0}</span></div>`}
</div></div>`;
      const ta = $('#smsText', el), upd = () => ($('#smsInfo', el).innerHTML = info());
      ta.oninput = () => { D.text = ta.value; $('#smsBytes', el).textContent = PW.smsBytes(D.text); upd(); };
      const to = $('#smsTo', el); if (to) to.oninput = () => { D.to = to.value; upd(); };
      const gr = $('#smsGrade', el); if (gr) gr.onchange = () => { D.grade = gr.value; upd(); };
      $$('[data-q]', el).forEach(i => { i.onchange = () => (D.q[i.dataset.q] = i.value.trim()); i.onkeydown = e => { if (e.key === 'Enter') act('memsearch'); }; });
    }
    function act(a) {
      if (a === 'memsearch') { $$('[data-q]', el).forEach(i => (D.q[i.dataset.q] = i.value.trim())); D.q.page = 1; D.q.done = true; draw(); }
      else if (a === 'close') { if (inModal) ADM.closeModal(el); else { D.to = ''; D.text = ''; D.grade = ''; draw(); } }
      else if (a === 'send') {
        if (D.mode === 'P') { if (!toList().length) return toast('받는 사람을 입력해 주십시오', true); if (toList().some(t => digits(t).length < 10)) return toast('받는 사람은 10자리 이상 전화번호로 적어 주십시오', true); }
        else if (!D.grade) return toast('회원 등급을 선택해 주십시오', true);
        if (!D.text.trim()) return toast('문자 내용을 입력해 주십시오', true);
        const targets = D.mode === 'P' ? toList() : groupTargets().map(m => m.id);
        if (!targets.length) return toast('그 등급에 회원이 없습니다', true);
        if (lowPoint(plan().need)) return;
        const raw = (D.text.match(/#\{[^}]+\}/g) || []);
        if (raw.length && D.mode === 'P' && toList().some(t => !db().members.some(x => digits(x.phone) === digits(t))) && !confirm(`회원이 아닌 번호에는 ${raw.slice(0, 3).join(' ')} 같은 변수가 값 없이 빈칸으로 나갑니다. 그래도 보내시겠습니까?`)) return;
        /* 회원에게 보내도 값이 없는 변수(#{주문번호}·#{금액}·없는 변수 이름)는 빈칸으로 나감 → 보내기 전에 알림 */
        if (raw.length && PW.notifyBlanks) {
          const blank = [];
          targets.slice(0, 200).forEach(t => { const m = PW.member(t) || db().members.find(x => digits(x.phone) && digits(x.phone) === digits(t)); if (!m) return; PW.notifyBlanks(D.text, m.id, '').forEach(k => { if (blank.indexOf(k) < 0) blank.push(k); }); });
          if (blank.length && !confirm(`${blank.map(k => '#{' + k + '}').join(' ')} 은(는) 넣을 값이 없어 빈칸으로 나갑니다. 그래도 보내시겠습니까?`)) return;
        }
        if (!confirm('문자를 발송하시겠습니까?')) return;
        const r = PW.sendSms(targets, D.text, { by: ADM.ME });
        if (!say(r)) return;
        D.text = ''; D.to = '';
        toast(`${num(r.sent)}건 ${PW.notifyReady() ? '발송 요청' : '모의 발송(연동 전 — 실제 문자는 나가지 않음)'}${r.skipped ? ' · 제외 ' + num(r.skipped) + '건' : ''}`);
        if (el.isConnected) draw();
      }
    }
    el.onclick = e => {
      const b = e.target.closest('button'); if (!b || !el.contains(b)) return;
      if (b.dataset.mode) { D.mode = b.dataset.mode; draw(); }
      else if (b.dataset.pane) { D.pane = b.dataset.pane; draw(); }
      else if (b.dataset.pick) { const t = db().smsTexts.find(x => x.id === b.dataset.pick); if (t) { D.text = t.text; draw(); } }
      else if (b.dataset.addm) { addTo(b.dataset.addm); D.mode = 'P'; draw(); }
      else if (b.dataset.mp) { D.q.page = +b.dataset.mp; draw(); }
      else if (b.dataset.act) act(b.dataset.act);
    };
    draw();
  }
  ADM.screen({ id: 'sms/send', menu: MENU, sub: 'SMS 발송', order: 1, title: 'SMS 문자 발송',
    render: () => '<div class="box" id="smsCompose"></div>',
    after: (p, root) => { if (p.to) { D.mode = 'P'; String(p.to).split(',').forEach(addTo); } compose($('#smsCompose', root), false); } });
  /* 다른 화면(회원 말풍선의 SMS발송 등)에서: ADM.pop.sms('m1') · ADM.pop.sms(['m1','010-1234-5678']) */
  ADM.pop.sms = function (targets) {
    D.mode = 'P'; D.to = ''; (Array.isArray(targets) ? targets : targets ? [targets] : []).forEach(addTo);
    compose(ADM.modal('SMS 문자 발송', '', { width: 1200 }), true);
  };

  /* =====================================================================
     2. 알림톡 발송내역 (아름 SmsSend_L) — 검색: page · 년도/월 · 핸드폰번호 / 열: No · 전송정보 · 전송내용 · 구분 · 결과
        덧붙임: 검색 둘째 줄(회원·주문번호·문구·구분·결과·엑셀), 마지막 칸(보기·재발송)
     ===================================================================== */
  /* [재발송]: 다시 보낼 수 없는 줄(쪽지 · 「SMS 발송안함」 알림함 줄 · 탈퇴 회원 · 수신 거부 · 휴대폰 번호 없음)은 단추를 잠그고 까닭을 설명으로(공용 PW.canResend) */
  const canRe = n => (PW.canResend ? PW.canResend(n.id) : { ok: true });
  const resendBtn = (n, attr) => { const c = canRe(n); return c.ok ? `<button class="btn pink" ${attr || `data-resend="${esc(n.id)}"`}>재발송</button>` : `<button class="btn gray" disabled title="${esc(c.why || '')}">재발송</button>`; };
  function resend(id) {
    const c = PW.canResend ? PW.canResend(id) : { ok: true }; if (!c.ok) { toast(c.why, true); return false; }
    if (lowPoint(0)) return false; if (!confirm('같은 내용을 다시 발송하시겠습니까?')) return false;
    const x = PW.resendNotice(id, ADM.ME); if (!say(x)) return false;
    toast('다시 보냈습니다' + (x.state === '모의' ? ' (모의 · 연동 전)' : '')); return true;
  }
  function logRows(p) {
    const ym = p.ym === 'all' ? '' : (p.ym || PW.today().slice(0, 7)), mem = (p.mem || '').toLowerCase(), ph = digits(p.phone);
    return db().notices.filter(n => {
      if (ym && n.at.slice(0, 7) !== ym) return false;
      if (ph && !digits(n.to).includes(ph)) return false;
      if (p.order && !(n.orderId || '').toUpperCase().includes(p.order.toUpperCase())) return false;
      if (p.code && n.code !== p.code) return false;
      if (p.kind && (n.kind || n.channel) !== p.kind && !(p.kind === '알림함' && (n.inboxOnly || n.channel === '알림함'))) return false;
      if (p.state && n.state !== p.state) return false;
      if (mem) { const m = PW.member(n.memberId) || {}; if (![m.name, m.loginId, m.box].some(v => String(v || '').toLowerCase().includes(mem))) return false; }
      return true;
    }).sort((a, b) => b.at.localeCompare(a.at) || db().notices.indexOf(b) - db().notices.indexOf(a));
  }
  ADM.screen({ id: 'sms/log', menu: MENU, sub: '알림톡 발송내역', order: 2,
    render(p) {
      const size = +p.size || 20, all = logRows(p), pg = ADM.paginate(all, p.page, size);
      const codes = [['SMS', '직접 발송']].concat(S().notifyTpl.map(t => [t.code, t.name]));
      return `<div class="search">
  <label>page<select data-k="size" class="w-s">${opts(PAGES, size)}</select></label>
  <label>년도/월<input data-k="ym" class="w-s" style="width:80px" value="${esc(p.ym === 'all' ? '' : (p.ym || PW.today().slice(0, 7)))}" placeholder="전체"></label>
  <label>핸드폰번호<input data-k="phone" value="${esc(p.phone || '')}"></label>
  <button class="btn fill" data-go>검색</button>
  <div class="search__more"><label>회원(이름·아이디·사서함)<input data-k="mem" value="${esc(p.mem || '')}"></label><label>주문번호<input data-k="order" value="${esc(p.order || '')}"></label>
  <label>문구<select data-k="code" class="w-l">${opts(codes, p.code, '전체')}</select></label><label>구분<select data-k="kind" class="w-s">${opts(['알림톡', 'SMS', 'LMS', '알림함'], p.kind, '전체')}</select></label>
  <label>결과<select data-k="state" class="w-s">${opts(PW.NOTIFY_STATES, p.state, '전체')}</select></label><button class="btn green" data-act="xls">엑셀다운로드</button></div>
</div>
<div class="tablewrap"><table class="list smslog"><tr><th>No</th><th>전송정보</th><th>전송내용</th><th>구분</th><th>결과</th><th>-</th></tr>
${pg.rows.map((n, i) => { const m = PW.member(n.memberId); return `<tr>
  <td>${pg.total - (pg.page - 1) * size - i}</td>
  <td>${esc(n.at)}<br>${m ? `${esc(m.name)}(${esc(m.loginId)})<br>` : ''}${esc(n.to || '-')}</td>
  <td class="l"><b>${esc(n.name || n.code || '')}</b>${n.orderId ? ` <span class="muted">${esc(n.orderId)}</span>` : ''}<div class="pre">${esc(n.text)}</div></td>
  <td>${esc(n.kind || n.channel || '')}</td>
  <td>${stateTag(n)}${n.result && !(n.state === '발송' && n.result === '보냄') ? `<br><span class="${n.state === '실패' ? 'red' : 'muted'}">${esc(n.result)}</span>` : ''}</td>
  <td><button class="btn" data-view="${esc(n.id)}">보기</button> ${resendBtn(n)}</td></tr>`; }).join('') || EMPTY(6)}
</table></div>${pg.html}`;
    },
    after(p, root) {
      bindSearch(root);
      root.onclick = e => {
        const v = e.target.closest('[data-view]'); if (v) return ADM.pop.noticeView(v.dataset.view);
        const r = e.target.closest('[data-resend]'); if (r) { resend(r.dataset.resend); return; }
        if (e.target.closest('[data-act=xls]')) {
          const rows = [['No', '전송일시', '회원명', '아이디', '수신번호', '주문번호', '문구', '전송내용', '구분', '결과', '비고', '포인트', '보낸 사람']];
          logRows(p).forEach((n, i, l) => { const m = PW.member(n.memberId) || {}; rows.push([l.length - i, n.at, m.name || '', m.loginId || '', n.to, n.orderId || '', n.name || n.code, n.text, n.kind, n.state, n.result || '', n.state === '발송' ? n.cost : 0, n.by || '']); });
          ADM.download('알림톡_발송내역_' + PW.today() + '.csv', rows); toast(`${num(rows.length - 1)}건 내려받았습니다`);
        }
      };
    } });
  ADM.pop.noticeView = function (id) {
    const n = db().notices.find(x => x.id === id); if (!n) return toast('발송 내역이 없습니다', true);
    const m = PW.member(n.memberId);
    const body = ADM.modal('전송내용', `<div class="smsview"><div>
<table class="form">
  <tr><th>전송정보</th><td>${esc(n.at)} · ${m ? `${esc(m.name)}(${esc(m.loginId)}) · ` : ''}${esc(n.to || '-')}</td></tr>
  <tr><th>주문번호</th><td>${n.orderId ? esc(n.orderId) : '-'}</td></tr>
  <tr><th>문구</th><td>${esc(n.name || '')} <span class="muted mono">${esc(n.code || '')}</span>${n.kakaoCode ? ` <span class="muted">카카오 템플릿 ${esc(n.kakaoCode)}</span>` : ''}</td></tr>
  <tr><th>구분</th><td>${esc(n.kind || n.channel || '')}</td></tr>
  <tr><th>결과</th><td>${stateTag(n)} ${esc(n.result || '')}</td></tr>
  <tr><th>보낸 사람</th><td>${esc(n.by || '시스템')}${n.manual ? ' (직접)' : ' (자동)'}</td></tr>
  ${n.sms ? `<tr><th>대체 문자</th><td class="pre">${esc(n.sms)}</td></tr>` : ''}
</table></div><div>${bubble(n.text, n.buttons, n.channel)}</div></div>
<div class="modal__foot">${resendBtn(n, 'data-re')}<button class="btn" data-close>닫 기</button></div>${canRe(n).ok ? '' : `<p class="note smsview__why">재발송할 수 없습니다 — ${esc(canRe(n).why || '')}</p>`}`, { width: 860 });
    const re = $('[data-re]', body); if (re) re.onclick = () => { if (resend(id)) ADM.closeModal(body); };
  };

  /* =====================================================================
     3. 알림톡(SMS) 관리 (아름 SmsSetEtc_S) — 열: 코드 · 제목 · 알림톡 문구 · SMS 문구 [카카오톡 미발송 시 대체문구] · SMS 문구 Byte · 전송여부 · -
        덧붙임: 마지막 칸의 [수정][미리보기], 표 아래 [치환 변수][문구 추가]
     ===================================================================== */
  /* 이 틀이 실제로 걸리는 곳이 있는지: 공용 틀 목록(PW.notifyTpl)의 when 칸이 주문 상태 코드면 그 상태로 바뀔 때 나가고,
     그 밖의 틀은 공용 코드에서 부르는 곳이 있는 것만 '걸림'. 공용이 PW.NOTIFY_HOOKS 를 내면 그것을 우선한다. */
  /* 걸림 표시는 공용 표(PW.NOTIFY_HOOKS) 하나만 읽는다 — 화면에 목록을 따로 두지 않음(4차 q6 표1-3: 실제로 나가는 틀 10개가 「걸리는 곳 없음」으로 보였음) */
  const hookOf = t => {
    if (PW.NOTIFY_HOOKS && PW.NOTIFY_HOOKS[t.code] !== undefined) return PW.NOTIFY_HOOKS[t.code] ? 'ok' : 'none';
    if (t.custom) return 'hand';
    if (PW.STATUS_TABLE[t.when]) return 'ok';
    return db().notices.some(n => n.code === t.code && !n.manual) ? 'ok' : 'none';
  };
  const hookTag = t => { const h = hookOf(t), cnt = db().notices.filter(n => n.code === t.code).length;
    return h === 'ok' ? `<span class="tag ok" title="${esc(whenText(t))}">걸림</span>` : h === 'hand' ? '<span class="tag gray" title="직원이 직접 보낼 때만 씁니다">직접 발송용</span>' : `<span class="tag bad" title="지금은 이 틀을 부르는 곳이 없어 자동으로 나가지 않습니다(사용으로 해 두어도 나가지 않음)">걸리는 곳 없음</span>`; };
  ADM.screen({ id: 'sms/tpl', menu: MENU, sub: '알림톡(SMS) 관리', order: 3,
    render() {
      return `<div class="tablewrap"><table class="list smstpl"><tr><th>코드</th><th>제목</th><th>알림톡 문구</th><th>SMS 문구 &nbsp;[카카오톡 미발송 시 대체문구]</th><th>SMS 문구<br>Byte</th><th>전송여부</th><th>-</th></tr>
${S().notifyTpl.map(t => { const sms = t.sms || t.text; return `<tr data-code="${esc(t.code)}">
  <td class="l" title="${esc(t.code)}">${esc(t.arm || String(S().notifyTpl.indexOf(t) + 1).padStart(3, '0'))}</td>
  <td class="l" title="${esc(whenText(t))}">${esc(t.name)}<div class="smstpl__when">${esc(whenText(t))} ${hookTag(t)}</div></td>
  <td class="l pre">${esc(t.text)}</td>
  <td><textarea data-sms rows="5">${esc(sms)}</textarea></td>
  <td class="l"><input type="text" data-bytes value="${PW.smsBytes(sms)}" readonly><br>${S().lmsFrom} byte 이상 부터 LMS로 발송</td>
  <td><select data-on>${opts([['Y', '사용'], ['N', '사용안함']], t.on ? 'Y' : 'N')}</select></td>
  <td><button class="btn" data-save>SMS문구 저장</button><div class="smstpl__more"><button class="btn pink" data-edit>수정</button> <button class="btn gray" data-prev>미리보기</button></div></td></tr>`; }).join('')}
</table></div>
<div class="btnrow right" style="margin-top:10px"><button class="btn" data-act="vars">치환 변수 보기</button><button class="btn green" data-act="add">문구 추가</button></div>`;
    },
    after(p, root) {
      $$('[data-sms]', root).forEach(ta => (ta.oninput = () => ($('[data-bytes]', ta.closest('tr')).value = PW.smsBytes(ta.value))));
      root.onclick = e => {
        const a = e.target.closest('[data-act]');
        if (a) { if (a.dataset.act === 'vars') return ADM.pop.tplVars(); if (a.dataset.act === 'add') return ADM.pop.tplEdit(''); }
        const tr = e.target.closest('tr[data-code]'); if (!tr) return; const code = tr.dataset.code, t = PW.notifyTpl(code);
        if (e.target.closest('[data-save]')) {
          const sms = $('[data-sms]', tr).value;
          if (say(PW.saveNotifyTpl(code, { sms: sms.trim() === t.text.trim() ? '' : sms, on: $('[data-on]', tr).value === 'Y' }))) toast('저장되었습니다');
        } else if (e.target.closest('[data-edit]')) ADM.pop.tplEdit(code);
        else if (e.target.closest('[data-prev]')) ADM.modal(t.name + ' 미리보기', `<div class="smsview smsview--2">${bubble(PW.notifyPreview(t.text), (t.buttons || []), '알림톡')}${bubble(PW.notifyPreview($('[data-sms]', tr).value), [], '문자')}</div><p class="note">보기 값으로 채운 모습입니다. 왼쪽은 알림톡, 오른쪽은 알림톡이 안 갈 때 나가는 문자입니다.</p><div class="modal__foot"><button class="btn" data-close>닫 기</button></div>`, { width: 700 });
      };
    } });
  ADM.pop.tplVars = function () {
    ADM.modal('치환 변수', `<p class="note">문구에 <b class="mono">#{이름}</b> 처럼 적으면 보낼 때 실제 값으로 바뀝니다. 값이 없는 변수는 빈칸으로 나갑니다.</p>
<table class="list"><tr><th>변수</th><th>들어가는 값</th><th>보기</th></tr>${PW.NOTIFY_VARS.map(v => `<tr><td class="mono">#{${esc(v[0])}}</td><td class="l">${esc(v[1])}</td><td class="l">${esc(v[2])}</td></tr>`).join('')}</table>
<div class="modal__foot"><button class="btn" data-close>닫 기</button></div>`, { width: 640 });
  };
  /* 문구 수정 팝업(code 가 비면 새 문구) — 아름에 없는 덧붙임 */
  ADM.pop.tplEdit = function (code) {
    const isNew = !code, t = isNew ? { code: '', name: '', when: '직원이 보냄', channel: '알림톡', on: true, must: false, text: '[포스트윙] ', sms: '', buttons: [], kakaoCode: '', custom: true } : PW.notifyTpl(code);
    if (!t) return toast('문구가 없습니다', true);
    const btns = JSON.parse(JSON.stringify(t.buttons || []));
    const body = ADM.modal(isNew ? '알림톡(SMS) 문구 추가' : '알림톡(SMS) 문구 수정', `<div class="smsview"><div>
<table class="form">
  <tr><th>코드</th><td>${isNew ? '<input type="text" id="tCode" placeholder="영문 대문자·숫자·밑줄" style="width:200px">' : `${esc(t.code)}${t.arm ? ` <span class="muted">(아름 ${esc(t.arm)} 자리)</span>` : ''}`}</td></tr>
  <tr><th>제목</th><td><input type="text" id="tName" value="${esc(t.name)}" style="width:260px"></td></tr>
  <tr><th>발송 시점</th><td>${t.custom ? `<input type="text" id="tWhen" value="${esc(t.when)}" style="width:260px">` : esc(whenText(t))}</td></tr>
  <tr><th>발송 방법</th><td><select id="tCh">${opts(['알림톡', '문자'], t.channel)}</select> <label title="결제·출고처럼 거래에 꼭 필요한 알림"><input type="checkbox" id="tMust" ${t.must ? 'checked' : ''}> 수신 거부 회원에게도 발송</label></td></tr>
  <tr><th>전송여부</th><td><select id="tOn">${opts([['Y', '사용'], ['N', '사용안함']], t.on ? 'Y' : 'N')}</select></td></tr>
  <tr><th>카카오 템플릿 코드</th><td><input type="text" id="tKko" value="${esc(t.kakaoCode || '')}" style="width:200px"> <span class="muted">비어 있으면 연동 뒤 문자로 나갑니다</span></td></tr>
  <tr><th>알림톡 문구</th><td><textarea id="tText" rows="6">${esc(t.text)}</textarea><div class="muted" id="tTextB"></div></td></tr>
  <tr><th>변수 넣기</th><td><div class="varbtns">${PW.NOTIFY_VARS.map(v => `<button type="button" class="btn gray" data-var="${esc(v[0])}" title="${esc(v[1])}">#{${esc(v[0])}}</button>`).join('')}</div></td></tr>
  <tr><th>SMS 문구</th><td><textarea id="tSms" rows="4" placeholder="비워 두면 알림톡 문구와 같은 글이 문자로 나갑니다">${esc(t.sms || '')}</textarea><div class="muted" id="tSmsB"></div></td></tr>
  <tr><th>단추</th><td><div id="tBtns"></div><button type="button" class="btn" data-addbtn>단추 추가</button></td></tr>
</table></div><div><div id="tPrev"></div><p class="note">보기 값으로 채운 모습입니다.</p></div></div>
<div class="modal__foot"><button class="btn fill" data-savet>저 장</button>${!isNew && t.custom ? '<button class="btn red" data-delt>삭 제</button>' : ''}<button class="btn" data-close>닫 기</button></div>`, { width: 1040 });
    let last = $('#tText', body);
    const drawBtns = () => { $('#tBtns', body).innerHTML = btns.map((b, i) => `<div class="tbtn"><input type="text" data-bn="${i}" value="${esc(b.name)}" placeholder="단추 이름" style="width:120px"> <input type="text" data-bu="${i}" value="${esc(b.url)}" placeholder="주소" style="width:290px"> <button type="button" class="btn red" data-bd="${i}">삭제</button></div>`).join(''); };
    const prev = () => {
      const ch = $('#tCh', body).value, text = $('#tText', body).value, sms = $('#tSms', body).value;
      $('#tTextB', body).textContent = byteLine(PW.notifyPreview(text)) + ' (보기 값 기준)';
      $('#tSmsB', body).textContent = sms ? byteLine(PW.notifyPreview(sms)) + ' (보기 값 기준)' : '';
      $('#tPrev', body).innerHTML = bubble(PW.notifyPreview(ch === '문자' && sms ? sms : text), ch === '문자' ? [] : btns, ch);
    };
    drawBtns(); prev();
    body.oninput = e => { const el = e.target; if (el.dataset.bn) btns[+el.dataset.bn].name = el.value; if (el.dataset.bu) btns[+el.dataset.bu].url = el.value; prev(); };
    body.addEventListener('focusin', e => { if (e.target.id === 'tText' || e.target.id === 'tSms') last = e.target; });
    body.addEventListener('click', e => {
      const v = e.target.closest('[data-var]');
      if (v) { const s = last.selectionStart ?? last.value.length, ins = '#{' + v.dataset.var + '}'; last.value = last.value.slice(0, s) + ins + last.value.slice(last.selectionEnd ?? s); last.focus(); last.selectionStart = last.selectionEnd = s + ins.length; return prev(); }
      if (e.target.closest('[data-addbtn]')) { if (btns.length >= 5) return toast('단추는 5개까지입니다', true); btns.push({ name: '', url: 'https://postwing.co.kr/order.html?id=#{주문번호}' }); drawBtns(); return prev(); }
      const bd = e.target.closest('[data-bd]'); if (bd) { btns.splice(+bd.dataset.bd, 1); drawBtns(); return prev(); }
      if (e.target.closest('[data-delt]')) { if (!confirm('삭제하시겠습니까?')) return; if (say(PW.removeNotifyTpl(t.code))) { toast('삭제되었습니다'); ADM.closeModal(body); } return; }
      if (e.target.closest('[data-savet]')) {
        const f = { name: $('#tName', body).value.trim(), channel: $('#tCh', body).value, on: $('#tOn', body).value === 'Y', must: $('#tMust', body).checked, kakaoCode: $('#tKko', body).value.trim(),
          text: $('#tText', body).value, sms: $('#tSms', body).value.trim(), buttons: btns.filter(b => b.name.trim()).map(b => ({ name: b.name.trim(), url: b.url.trim() })) };
        if (!f.name) return toast('제목을 입력해 주십시오', true);
        if ($('#tWhen', body)) f.when = $('#tWhen', body).value.trim() || '직원이 보냄';
        const cur = PW.notifyTpl(t.code) || t;   // 저장 순간의 틀
        if (!isNew && cur.kakaoCode && f.kakaoCode === cur.kakaoCode && f.text !== cur.text && !confirm('알림톡 문구는 카카오에서 승인 받은 글과 한 글자라도 다르면 알림톡으로 나가지 않고 문자로 대신 나갑니다. 그래도 바꾸시겠습니까?')) return;
        const r = isNew ? PW.addNotifyTpl(Object.assign({ code: $('#tCode', body).value }, f)) : PW.saveNotifyTpl(t.code, f);
        if (say(r)) { toast('저장되었습니다'); ADM.closeModal(body); }
      }
    });
  };

  /* =====================================================================
     4. SMS 문구관리 (아름 SmsCont_L / SmsCont_W) — [SMS문구 등록] · 열: SMS 번호 · 제목 · 문자내용 · 바이트 · 사용여부 · -
        덧붙임: 마지막 칸의 [삭제]
     ===================================================================== */
  ADM.screen({ id: 'sms/text', menu: MENU, sub: 'SMS 문구관리', order: 4,
    render() {
      const rows = db().smsTexts.slice().sort((a, b) => a.title.localeCompare(b.title, 'ko'));
      return `<div class="btnrow" style="margin-bottom:10px"><button class="btn" data-new>SMS문구 등록</button></div>
<div class="tablewrap"><table class="list smstext"><tr><th>SMS 번호</th><th>제목</th><th>문자내용</th><th>바이트</th><th>사용여부</th><th>-</th></tr>
${rows.map(t => `<tr><td><b>${t.no}</b></td><td class="l">${esc(t.title)}</td><td class="l">${esc(t.text)}</td><td><b>${PW.smsBytes(t.text)}</b></td><td><b class="${t.on ? '' : 'red'}">${t.on ? '사용' : '사용안함'}</b></td><td class="l"><button class="btn" data-edit="${esc(t.id)}">수정</button> <button class="btn red" data-del="${esc(t.id)}">삭제</button></td></tr>`).join('') || EMPTY(6)}
</table></div>`;
    },
    after(p, root) {
      root.onclick = e => {
        if (e.target.closest('[data-new]')) return ADM.pop.smsText('');
        const ed = e.target.closest('[data-edit]'); if (ed) return ADM.pop.smsText(ed.dataset.edit);
        const del = e.target.closest('[data-del]'); if (del && confirm('삭제하시겠습니까?')) { PW.removeSmsText(del.dataset.del); toast('삭제되었습니다'); }
      };
    } });
  ADM.pop.smsText = function (id) {
    const t = db().smsTexts.find(x => x.id === id) || { title: '', text: '', on: true };
    const body = ADM.modal('SMS 문구 등록', `<table class="form smstextw">
  <tr><th>제목</th><td colspan="3"><input type="text" id="stTitle" value="${esc(t.title)}"></td></tr>
  <tr><th>문자내용</th><td colspan="3"><textarea id="stText" rows="5">${esc(t.text)}</textarea></td></tr>
  <tr><th>바이트</th><td><span id="stBytes">${PW.smsBytes(t.text)}</span> &nbsp;byte</td><th>사용유무</th><td><select id="stOn">${opts([['Y', '사용'], ['N', '사용안함']], t.on ? 'Y' : 'N')}</select></td></tr>
</table><div class="modal__foot"><button class="btn fill" data-ok>저 장</button><button class="btn" data-close>닫 기</button></div>`, { width: 850 });
    $('#stText', body).oninput = e => ($('#stBytes', body).textContent = PW.smsBytes(e.target.value));
    $('[data-ok]', body).onclick = () => { if (say(PW.saveSmsText(id, { title: $('#stTitle', body).value, text: $('#stText', body).value, on: $('#stOn', body).value === 'Y' }))) { toast('저장되었습니다'); ADM.closeModal(body); } };
  };

  /* =====================================================================
     5. 포인트내역 (아름 SmsPoint_L) — 검색: page · 년도/월 / 열: No · 충전point · 위치 · 날짜
        덧붙임(표 아래): 잔여 포인트 · 충전 등록 · 건당 단가
     ===================================================================== */
  ADM.screen({ id: 'sms/point', menu: MENU, sub: '포인트내역', order: 5,
    render(p) {
      const size = +p.size || 20, ym = p.ym === 'all' ? '' : (p.ym || PW.today().slice(0, 7)), c = S().notifyCost;
      const rows = db().smsPoints.filter(r => !ym || r.at.slice(0, 7) === ym).sort((a, b) => b.at.localeCompare(a.at)), pg = ADM.paginate(rows, p.page, size);
      const month = PW.today().slice(0, 7), used = db().notices.filter(n => n.state === '발송' && n.at.slice(0, 7) === month);
      const cnt = k => used.filter(n => n.kind === k).length, usedP = used.reduce((s, n) => s + (n.cost || 0), 0);
      return `<div class="search"><label>page<select data-k="size" class="w-s">${opts(PAGES, size)}</select></label><label>년도/월<input data-k="ym" style="width:80px" value="${esc(ym)}" placeholder="전체"></label><button class="btn fill" data-go>검색</button></div>
<div class="tablewrap"><table class="list"><tr><th>No</th><th>충전point</th><th>위치</th><th>날짜</th></tr>
${pg.rows.map((r, i) => `<tr><td>${pg.total - (pg.page - 1) * size - i}</td><td>${num(r.point)}</td><td>${esc(r.where)}${r.memo ? ` <span class="muted">${esc(r.memo)}</span>` : ''}</td><td>${esc(r.at)}</td></tr>`).join('') || EMPTY(4)}
</table></div>${pg.html}
<div class="grid2 smsextra">
<div class="box smspoint"><h2>SMS 잔여 포인트</h2><p class="smspoint__n${S().smsPoint < 0 ? ' red' : ''}"><b>${num(S().smsPoint)}</b> P</p>
  ${used.length ? `<p class="note">이번 달 사용 ${num(usedP)} P — 알림톡 ${num(cnt('알림톡'))}건 · SMS ${num(cnt('SMS'))}건 · LMS ${num(cnt('LMS'))}건</p>` : ''}
  <div class="btnrow"><button class="btn fill" data-act="charge">포인트 충전 등록</button></div></div>
<div class="box"><h2>건당 포인트</h2><table class="form">
  <tr><th>알림톡</th><td><input type="number" id="cK" min="0" value="${c['알림톡']}" style="width:80px"> P</td><th>SMS</th><td><input type="number" id="cS" min="0" value="${c.SMS}" style="width:80px"> P</td></tr>
  <tr><th>LMS</th><td><input type="number" id="cL" min="0" value="${c.LMS}" style="width:80px"> P</td><th>LMS 기준</th><td><input type="number" id="cB" value="${S().lmsFrom}" style="width:80px"> Byte</td></tr>
</table><div class="btnrow right" style="margin-top:8px"><button class="btn fill" data-act="cost">저 장</button></div></div></div>`;
    },
    after(p, root) {
      bindSearch(root);
      root.onclick = e => {
        const a = e.target.closest('[data-act]'); if (!a) return;
        if (a.dataset.act === 'cost') { if (say(PW.saveNotifyApi({ cost: { '알림톡': $('#cK', root).value, SMS: $('#cS', root).value, LMS: $('#cL', root).value }, lmsFrom: $('#cB', root).value }))) toast('저장되었습니다'); }
        else if (a.dataset.act === 'charge') {
          const body = ADM.modal('포인트 충전 등록', `<p class="note">대행사에서 충전한 포인트를 여기에 맞춰 적습니다(1 이상).</p><table class="form">
  <tr><th>충전point</th><td><input type="number" id="spP" min="1" style="width:140px"> P</td></tr>
  <tr><th>위치</th><td><input type="text" id="spW" value="대행사 충전" style="width:240px"></td></tr>
  <tr><th>메모</th><td><input type="text" id="spM" style="width:100%"></td></tr>
</table><div class="modal__foot"><button class="btn fill" data-ok>저 장</button><button class="btn" data-close>닫 기</button></div>`, { width: 520 });
          $('[data-ok]', body).onclick = () => { if (say(PW.addSmsPoint($('#spP', body).value, $('#spW', body).value.trim(), ADM.ME, $('#spM', body).value.trim()))) { toast('저장되었습니다'); ADM.closeModal(body); } };
        }
      };
    } });

  /* =====================================================================
     6. 발송 연동 설정 (아름에 없음 — 작은 메뉴 맨 끝) : 대행사 · 발송 서버 · 발신번호 · 시험 발송
     ===================================================================== */
  const TS = { to: '', what: 'SMS', msg: '[포스트윙] 시험 발송입니다.' };   // 시험 발송 칸(저장·발송 뒤 화면이 다시 그려져도 남김)
  const ENV = { '알리고': ['ALIGO_API_KEY', 'ALIGO_USER_ID', 'ALIGO_SENDER_KEY'], '솔라피': ['SOLAPI_API_KEY', 'SOLAPI_API_SECRET', 'SOLAPI_PF_ID'] };
  ADM.screen({ id: 'sms/api', menu: MENU, sub: '발송 연동 설정', order: 6,
    render() {
      const a = S().notifyApi, ready = PW.notifyReady(), noKko = S().notifyTpl.filter(t => t.on && t.channel === '알림톡' && !t.kakaoCode).length;
      return `<p class="smshead">${ready ? `<b class="green">연동됨 — ${esc(a.provider)}</b> · 알림이 실제로 나갑니다` : '<b class="red">연동 전</b> — 알림은 발송내역과 고객 알림함에만 남고 실제 카카오톡·문자는 나가지 않습니다'}${ready && noKko ? ` · <span class="red">카카오 템플릿 코드 없는 문구 ${noKko}개는 문자로 나갑니다</span>` : ''}</p>
<div class="grid2"><div class="box"><h2>발송 연동</h2><table class="form">
  <tr><th>대행사</th><td><select id="aP">${opts(PW.NOTIFY_PROVIDERS, a.provider)}</select></td></tr>
  <tr><th>발송 서버 주소</th><td><input type="text" id="aE" value="${esc(a.endpoint)}" placeholder="https://notify.postwing.co.kr" style="width:100%"></td></tr>
  <tr><th>접속 토큰</th><td><input type="password" id="aT" value="${esc(a.token)}" autocomplete="off" style="width:240px"> <span class="muted">발송 서버에 정해 둔 값</span></td></tr>
  <tr><th>발신번호</th><td><input type="text" id="aS" value="${esc(a.sender)}" placeholder="대행사에 등록한 번호" style="width:180px"></td></tr>
  <tr><th>대체 발송</th><td><label><input type="checkbox" id="aF" ${a.fallbackSms !== false ? 'checked' : ''}> 알림톡이 안 가면 같은 글을 문자로 보냄</label></td></tr>
  <tr><th>사이트 주소</th><td><input type="text" id="aU" value="${esc(a.siteUrl)}" style="width:260px"> <span class="muted">#{링크} 에 쓰임</span></td></tr>
  <tr><th>API 키</th><td class="muted">대행사 API 키·발신 프로필 키는 발송 서버의 환경변수에만 둡니다(${esc((ENV[a.provider] || ENV['알리고']).join(' · '))}). [서버 확인]으로 들어 있는지 봅니다.</td></tr>
</table><div class="btnrow right" style="margin-top:8px"><button class="btn" data-act="health">서버 확인</button><button class="btn fill" data-act="save">저 장</button></div><div id="aHealth"></div></div>
<div class="box"><h2>시험 발송</h2><table class="form">
  <tr><th>받는 사람</th><td><input type="text" id="tTo" value="${esc(TS.to)}" placeholder="010-0000-0000" style="width:180px"></td></tr>
  <tr><th>보낼 것</th><td><select id="tWhat">${opts([['SMS', '문자(직접 입력)']].concat(S().notifyTpl.filter(t => t.on).map(t => [t.code, '알림톡 · ' + t.name])), TS.what)}</select></td></tr>
  <tr><th>문자 내용</th><td><textarea id="tMsg" rows="3" style="width:100%">${esc(TS.msg)}</textarea></td></tr>
</table><div class="btnrow right" style="margin-top:8px"><button class="btn pink" data-act="test">시험 발송</button></div>
<h2 class="sec">준비 순서</h2><ol class="smssteps"><li>카카오톡 채널 개설 · 비즈니스 인증</li><li>대행사(알리고 또는 솔라피) 가입 · 발신번호 등록</li><li>대행사에서 카카오 채널 연결 → 발신 프로필 키 받기</li><li>문구를 대행사에 등록해 카카오 심사 → 승인된 템플릿 코드를 [알림톡(SMS) 관리] → [수정]의 카카오 템플릿 코드 칸에 넣기</li><li>발송 서버를 띄우고 위 주소·토큰·발신번호 저장 → 시험 발송</li></ol></div></div>`;
    },
    after(p, root) {
      const form = () => ({ provider: $('#aP', root).value, endpoint: $('#aE', root).value.trim().replace(/\/$/, ''), token: $('#aT', root).value, sender: $('#aS', root).value.trim(), fallbackSms: $('#aF', root).checked, siteUrl: $('#aU', root).value.trim() || 'https://postwing.co.kr' });
      const keepTs = () => { const g = id => $(id, root); if (g('#tTo')) { TS.to = g('#tTo').value; TS.what = g('#tWhat').value; TS.msg = g('#tMsg').value; } };
      root.oninput = root.onchange = keepTs;
      root.onclick = e => {
        const a = e.target.closest('[data-act]'); if (!a) return;
        keepTs();
        if (a.dataset.act === 'save') { if (say(PW.saveNotifyApi(form()))) toast(PW.notifyReady() ? '저장되었습니다. 이제 알림이 실제로 나갑니다' : '저장되었습니다 (연동 전)'); }
        else if (a.dataset.act === 'health') {
          const f = form(), box = $('#aHealth', root); if (!/^https?:\/\//.test(f.endpoint)) return toast('발송 서버 주소를 입력해 주십시오', true);
          box.innerHTML = '<p class="note">서버에 묻는 중…</p>';
          fetch(f.endpoint + '/health', { headers: { 'X-Notify-Token': f.token } }).then(r => r.json()).then(j => {
            const host = $('#aHealth'); if (!host) return;
            host.innerHTML = j.ok === false ? `<p class="note red">서버가 거절했습니다: ${esc(j.why || '')}</p>`
              : `<table class="form" style="margin-top:8px"><tr><th>서버</th><td><span class="tag ok">응답함</span>${j.dry ? ' <span class="tag warn" title="대행사를 부르지 않고 성공만 돌려주는 모드">연습 모드</span>' : ''}</td></tr>${Object.keys(j.providers || {}).map(k => `<tr><th>${esc(k)}</th><td>${j.providers[k].ready ? '<span class="tag ok">키 설정됨</span>' : `<span class="tag bad">키 없음</span> <span class="muted">${esc((j.providers[k].missing || []).join(', '))}</span>`}</td></tr>`).join('')}</table>`;
          }).catch(err => { const host = $('#aHealth'); if (host) host.innerHTML = `<p class="note red">발송 서버에 닿지 못했습니다: ${esc(err.message)}</p>`; });
        } else if (a.dataset.act === 'test') {
          const to = $('#tTo', root).value.trim(), what = $('#tWhat', root).value;
          if (digits(to).length < 10) return toast('받는 사람 번호를 입력해 주십시오', true);
          if (lowPoint(0)) return;
          let r;
          if (what === 'SMS') r = PW.sendSms([to], $('#tMsg', root).value, { by: ADM.ME, title: '직접 입력', force: true, test: true });   // test: 회원 번호여도 고객 알림함에 남기지 않음
          else { // 알림톡 문구 시험: 회원 번호면 그 회원 값으로, 아니면 보기 값으로 채워 그 번호로
            const t = PW.notifyTpl(what), m = db().members.find(x => digits(x.phone) === digits(to));
            r = m ? PW.sendNotice(m.id, what, {}, { force: true, test: true, by: ADM.ME }) : PW.sendSms([to], PW.notifyPreview(t.text), { by: ADM.ME, title: '시험 발송 · ' + t.name, force: true });
          }
          if (say(r)) toast(PW.notifyReady() ? '시험 발송을 요청했습니다. 결과는 알림톡 발송내역에서 봅니다' : '연동 전이라 발송내역에 모의로만 남겼습니다');
        }
      };
    } });

  /* 맨 위 띠: SMS 잔여 포인트 */
  ADM.topCounts.push({ label: 'SMS 잔여 포인트', count: () => S().smsPoint || 0, href: '#/sms/point', unit: 'P' });
})();
