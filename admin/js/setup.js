/* 포스트윙 관리자 — 환경설정(회원등급·센터·배송비요율·입금계좌·환율·품목·운송장대역폭·부가서비스·추가비용·도서산간·관리자·출항일정·직출고센터·기본정보) + 랙관리(랙관리·랙사용관리·랙정보 로그)
   자료·규칙은 shared/store.setup.js */
(function () {
  'use strict';
  ADM.css('setup');
  const { $, $$, esc, num, toast, say, opts, paginate, modal, closeModal } = ADM;
  const S = () => PW.db.settings, D = () => PW.db;
  const MENU = '환경설정', RMENU = '랙관리';
  const methodName = id => (PW.METHODS[id] || {}).name || id;
  const centerName = id => short(((PW.center(id) || (S().arrive.id === id ? S().arrive : null)) || {}).name || id || '');
  const YN = v => (v === false ? '사용안함' : '사용');
  const v = (b, n) => { const e = $('[name="' + n + '"]', b); return e ? (e.type === 'checkbox' ? e.checked : e.value.trim()) : ''; };
  const inp = (n, val, extra) => `<input type="text" name="${n}" value="${esc(val ?? '')}" ${extra || ''}>`;
  const numi = (n, val, extra) => `<input type="number" name="${n}" value="${esc(val ?? '')}" step="any" ${extra || ''}>`;
  const useSel = (n, on) => `<select name="${n}"><option value="1" ${on !== false ? 'selected' : ''}>사용</option><option value="0" ${on === false ? 'selected' : ''}>사용안함</option></select>`;
  const rowsForm = rows => `<table class="form2">${rows.map(r => (r.length >= 4 ? `<tr><th>${r[0]}</th><td>${r[1]}</td><th>${r[2]}</th><td>${r[3]}</td></tr>` : `<tr><th>${r[0]}</th><td colspan="3">${r[1]}</td></tr>`)).join('')}</table>`;
  const mname = id => (id === 'LCL' ? 'LCL해운' : methodName(id));
  const short = n => String(n || '').replace(/ 센터$/, '');
  /* 팝업 + 저장 단추. save(body) 가 false 를 돌려주면 안 닫음 */
  function pop(title, w, html, save, label) {
    const b = modal('■ ' + title, html + `<div class="modal__foot"><button class="btn fill" data-save>${label || '저 장'}</button><button class="btn" data-close>닫 기</button></div>`, { width: Math.max(w, 900) });
    $('[data-save]', b).onclick = () => { if (save(b) !== false) closeModal(b); };
    return b;
  }
  /* 저장 결과를 받아: 실패면 알리고 false, 성공이면 글 띄움 */
  const done = (r, msg) => { if (!say(r)) return false; if (r && r.warn) toast(r.warn, true); else if (msg) toast(msg); return true; };
  const ask = (msg, fn) => { if (confirm(msg)) fn(); };
  const on = (root, sel, fn) => $$(sel, root).forEach(b => (b.onclick = () => fn(b)));
  const head = cols => `<tr>${cols.map(c => `<th>${c}</th>`).join('')}</tr>`;

  /* ================= 1. 회원등급관리 ================= */
  function gradePop(no) {
    const g = no ? S().grades.find(x => x.no === no) : { name: '', from: 0, to: 0, buyFee: 5, couponAmt: 0, couponCnt: 0, pointRate: 0, use: true };
    pop('회원등급 관리', 900, rowsForm([
      ['등급이름', inp('name', g.name, 'maxlength="20" style="width:316px"'), '구매수수료(%)', numi('buyFee', g.buyFee, 'min="0" max="100" class="w-s"') + '%'],
      ['배송건수', numi('from', g.from, 'min="0" class="w-s"') + ' ~ ' + numi('to', g.to, 'min="0" class="w-s"'), '포인트적립(%)', numi('pointRate', g.pointRate, 'min="0" max="100" class="w-s"') + '%'],
      ['등업쿠폰', '<input type="radio" checked> ￦ ' + numi('couponAmt', g.couponAmt, 'min="0"') + ' <select name="couponCnt">' + [0, 1, 2, 3, 4, 5].map(i => `<option ${i === g.couponCnt ? 'selected' : ''} value="${i}">${i ? i : '없음'}</option>`).join('') + '</select> 개', '사용여부', useSel('use', g.use)]]),
    b => done(PW.saveGrade({ no, name: v(b, 'name'), buyFee: v(b, 'buyFee'), from: v(b, 'from'), to: v(b, 'to'), pointRate: v(b, 'pointRate'), couponAmt: v(b, 'couponAmt'), couponCnt: +v(b, 'couponCnt'), use: v(b, 'use') === '1' }), '저장했습니다'));
  }
  ADM.screen({ id: 'setup/grade', menu: MENU, sub: '회원등급관리', order: 1,
    render() {
      const rows = S().grades.map(g => `<tr><td>${g.no}</td><td class="l"><b>${esc(g.name)}</b></td><td>${g.from} ~ ${g.to}</td><td>${g.buyFee}％</td><td>￦${g.couponAmt} / ${g.couponCnt}개</td><td>${g.pointRate}％</td><td>${YN(g.use)}</td>
        <td><button class="btn" data-edit="${g.no}">수정</button> <button class="btn red" data-del="${g.no}">삭제</button></td></tr>`).join('');
      return `<div class="btnrow"><button class="btn" id="add">회원등급 등록</button> <label style="margin-left:12px"><input type="checkbox" id="promo" ${S().buyFeePromo ? 'checked' : ''}> 결제대행 수수료 0% 오픈 특가 적용 중 (고객 화면 안내·구매 견적 기본값)</label></div><br><table class="list">${head(['등급번호', '등급이름', '배송건수', '구매수수료(％)', '등업쿠폰', '포인트적립(％)', '사용여부', '-'])}${rows}</table>
        <p class="note">배송건수 구간을 넘으면 회원이 자동으로 다음 등급이 됩니다. 구매수수료는 구매대행 견적에, 배송비요율의 등급별 줄은 배송비에 쓰입니다.</p>`;
    },
    after(p, r) {
      $('#add', r).onclick = () => gradePop();
      $('#promo', r).onchange = e => { const on2 = e.target.checked; if (!confirm(on2 ? '오픈 특가(수수료 0%)를 켭니다' : '오픈 특가를 끄고 등급별 구매수수료를 적용합니다')) { e.target.checked = !on2; return; } S().buyFeePromo = on2; PW.save(); ADM.toast('저장했습니다'); };   // 9차(s7)
      on(r, '[data-edit]', b => gradePop(+b.dataset.edit));
      on(r, '[data-del]', b => ask('이 회원등급을 삭제하시겠습니까?', () => done(PW.deleteGrade(+b.dataset.del), '삭제했습니다')));
    } });

  /* ================= 2. 센터관리 ================= */
  function centerPop(id, arrive) {
    const c = arrive ? S().arrive : id ? PW.center(id) : { name: '', code: '', country: 'CN', addr: '', tel: '', zip: '', methods: ['SEA'], use: true };
    const ms = Object.keys(PW.METHODS).map(m => `<label><input type="checkbox" name="m_${m}" ${c.methods.includes(m) ? 'checked' : ''}> ${mname(m)}</label>`).join(' ');
    pop(arrive ? '도착센터 등록/수정' : '센터 등록/수정', 900, rowsForm([
      ['국가', `<select name="country">${opts(Object.entries(PW.COUNTRY), c.country)}</select>`, '센터', inp('name', c.name)],
      ['센터코드', inp('code', c.code, (id || arrive ? 'readonly' : '') + ' maxlength="8"'), '측정무게단위', 'kg'], ['운송방식', ms, '발송센터', arrive ? '도착센터' : '발송센터'],
      ['주소', inp('addr', c.addr, 'style="width:100%"'), '우편번호', inp('zip', c.zip)], ['전화번호', inp('tel', c.tel), '사용여부', useSel('use', c.use)], ['받는 사람', inp('recv', c.recv || ''), '', '비우면 회원 이름을 씀. 뒤에 사서함 번호가 붙음']]),
    b => done(PW.saveCenter({ id, name: v(b, 'name'), code: v(b, 'code'), country: v(b, 'country'), addr: v(b, 'addr'), zip: v(b, 'zip'), tel: v(b, 'tel'), recv: v(b, 'recv'), use: v(b, 'use') === '1',
      methods: Object.keys(PW.METHODS).filter(m => v(b, 'm_' + m)) }, arrive), '저장했습니다'));
  }
  function sortPop() {
    let ids = S().centerSort.slice();
    const b = modal('■ 센터 정렬', '<table class="form2"><tr><th style="width:20%">센터관리</th><td></td></tr><tr><th>순서</th><td id="srt"></td></tr></table><div class="modal__foot"><button class="btn fill" data-save>저 장</button><button class="btn" data-close>닫 기</button></div>', { width: 900 });
    const draw = () => { $('#srt', b).innerHTML = ids.map((id, i) => `<div class="sortrow"><b>${esc(PW.COUNTRY[(PW.center(id) || S().arrive).country] || '')}(${esc(centerName(id))})</b><span><button class="btn" data-up="${i}">▲</button> <button class="btn" data-dn="${i}">▼</button></span></div>`).join('');
      on(b, '[data-up]', x => { const i = +x.dataset.up; if (i > 0) { [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]]; draw(); } });
      on(b, '[data-dn]', x => { const i = +x.dataset.dn; if (i < ids.length - 1) { [ids[i + 1], ids[i]] = [ids[i], ids[i + 1]]; draw(); } }); };
    draw(); $('[data-save]', b).onclick = () => { PW.sortCenters(ids); toast('순서를 저장했습니다'); closeModal(b); };
  }
  ADM.screen({ id: 'setup/center', menu: MENU, sub: '센터관리', order: 2,
    render() {
      const rows = PW.centerList().map(c => { const ar = c.kind === 'arrive';
        return `<tr><td class="l">${ADM.flag ? ADM.flag(c.country) + ' ' : ''}${esc(PW.COUNTRY[c.country] || '')} (${c.country === 'KR' ? 1 : 3})</td><td class="l"><b>${esc(centerName(c.id))}</b> (${c.no})</td><td class="l"><b>${esc(c.code)}</b></td><td class="l">kg</td><td class="l">${['AIR', 'SEA', 'LCL'].filter(m => (c.methods || []).includes(m)).map(mname).join(', ')}</td>
          <td class="l">${esc(c.addr)} ${esc(c.zip)}</td><td class="l">${esc(c.tel)}</td><td class="l">${ar ? '도착센터' : '발송센터'}</td><td class="l">${YN(c.use)}</td>
          <td><button class="btn" data-edit="${esc(c.id)}" data-ar="${ar ? 1 : ''}">수정</button> ${ar ? '' : `<button class="btn red" data-del="${esc(c.id)}">삭제</button>`}</td></tr>`; }).join('');
      return `<div class="btnrow"><button class="btn green" id="sort">센터 정렬</button><button class="btn" id="add">센터 등록</button></div><br><table class="list">${head(['국가', '센터', '센터코드', '측정무게단위', '운송방식', '주소', '전화번호', '발송센터', '사용여부', '-'])}${rows}</table>
        <p class="note">발송센터의 주소·전화·우편번호는 고객의 「내 중국 창고 주소」 안내에 그대로 나옵니다.</p>`;
    },
    after(p, r) {
      $('#add', r).onclick = () => centerPop(); $('#sort', r).onclick = sortPop;
      on(r, '[data-edit]', b => centerPop(b.dataset.edit, !!b.dataset.ar));
      on(r, '[data-del]', b => ask('이 센터를 삭제하시겠습니까? (요율도 함께 지워집니다)', () => done(PW.deleteCenter(b.dataset.del), '삭제했습니다')));
    } });

  /* ================= 3. 배송비요율 ================= */
  const combos = () => { const o = []; S().centers.forEach(c => { c.methods.forEach(m => o.push([c.id + '|' + m, short(c.name) + ' / ' + mname(m) + (c.use === false ? ' (미사용)' : '')])); }); /* 9차(GPT2): 미사용 센터도 요율을 넣을 수 있어야 사용으로 바꿈 */ return o; };
  /* 배송비요율 등록 팝업 (아름: 센터/운송방식 = 선택, 무게 빈 칸, 금액 0 으로 열림).
     센터/운송방식(과 회원등급)을 고르면 지금 요율을 불러온다. 구간 요율(rates[].tiers)이 있으면 구간별 줄(어디까지 / 시작금액 / 금액간격)로 보여 주고, 저장하면 고친 구간만 바뀐다. */
  const r2 = x => Math.round(x * 100) / 100;
  function ratePop() {
    let tiered = false;
    const gopts = '<option value="">= 선택</option>' + S().grades.map(g => `<option value="${g.no}">${g.no}레벨</option>`).join('');
    const b = pop('배송비요율 등록', 900, rowsForm([
      ['센터/운송방식', `<select name="combo">${opts(combos(), '', '= 선택')}</select>`, '회원등급', `<select name="grade">${gopts}</select>`],
      ['시작 ~ 종료무게', numi('from', '', 'class="w-s" min="0"') + ' <span data-u>kg</span> ~ ' + numi('to', '', 'class="w-s" min="0"') + ' <span data-u>kg</span>', '무게간격', `<select name="interval">${opts([[0.5, '0.5'], [0.2, '0.2'], [0.1, '0.1'], [1, '1.0']], 0.5)}</select> <span data-u>kg</span>`],
      ['시작금액', '￦ ' + numi('startAmt', 0, 'min="0"'), '금액간격', '￦ ' + numi('amtInterval', 0, 'min="0"')]]) + '<div id="tiers"></div><p class="note" id="pv"></p>',
    b => {
      const combo = v(b, 'combo'); if (!combo) { toast('센터/운송방식을 골라 주십시오', true); return false; }
      const [c, m] = combo.split('|'), from = +v(b, 'from'), to = +v(b, 'to'), iv = +v(b, 'interval');
      if (v(b, 'from') === '' || v(b, 'to') === '') { toast('시작 ~ 종료무게를 적어 주십시오', true); return false; }
      const q = { centerId: c, methodId: m, grade: v(b, 'grade'), from: from, to: to, interval: iv, startAmt: v(b, 'startAmt'), amtInterval: v(b, 'amtInterval') };
      /* 6차 v2 표1-1: 회원등급을 고르지 않고 저장 = 안내문대로 모든 등급에 같은 요율. 등급별 요율이 따로 있으면 그 줄이 지워지므로 저장 전에 한 번 묻는다 */
      if (!tiered && (!(+q.startAmt >= 0) || q.startAmt === '' || !(+q.amtInterval >= 0) || !(from >= 0) || !(to >= from))) { toast('금액을 확인해 주십시오', true); return false; }   // 9차(s7): 입력 검사를 확인창보다 먼저
      const gl = q.grade === '' ? S().rates.filter(x => x.centerId === c && x.methodId === m && x.grade != null).map(x => x.grade + '레벨') : [];
      if (gl.length && !confirm('이 센터/운송방식에는 등급별 요율이 따로 있습니다 (' + gl.join(', ') + ')\n회원등급을 고르지 않고 저장하면 등급별 요율을 지우고 모든 등급에 같은 요율을 적용합니다. 계속하시겠습니까?')) return false;
      const allNote = r => (r && r.clearedGrades ? ' · 등급별 요율 ' + r.clearedGrades + '개를 지우고 모든 등급에 적용했습니다' : '');
      if (!tiered) { const r0 = PW.saveRateRange(q); return done(r0, '요율을 저장했습니다' + allNote(r0)); }
      /* 구간 요율: 줄마다 {어디까지, 시작금액, 금액간격}을 공용에 한 번에 넘김(5차 — 검사·저장은 PW.saveRateRange 가 함). 맨 아래 칸(시작금액·금액간격)은 마지막 구간 다음 무게부터의 값 */
      const tiers = $$('#tiers tr[data-t]', b).map(tr => ({ upto: $('[data-up]', tr).value, startAmt: $('[data-sa]', tr).value, amtInterval: $('[data-gap]', tr).value }));
      const res = PW.saveRateRange(Object.assign({}, q, { tiers })); if (!say(res)) return false;
      toast('요율을 저장했습니다 (구간 ' + (res.tiers != null ? res.tiers : tiers.length) + '개 + 그 뒤 구간)' + allNote(res));
    });
    const unit = () => ((v(b, 'combo').split('|')[1] || '') === 'LCL' ? 'cbm' : 'kg');
    const drawTiers = r => {
      const box = $('#tiers', b), u = unit(), ts = (r && r.tiers) || []; tiered = ts.length > 0;
      $$('[data-u]', b).forEach(x => (x.textContent = u));
      /* 구간 요율이면 위 「시작금액」 칸은 마지막 구간(구간 끝 다음 무게부터)의 값 — 칸 이름에 그 무게를 적음 */
      const lastSt = tiered ? r2(ts[ts.length - 1].upto + r.step) : null, sth = $('[name=startAmt]', b).closest('td').previousElementSibling;
      if (sth) sth.textContent = tiered ? `시작금액 (${lastSt}${u}~)` : '시작금액';
      if (!tiered) { box.innerHTML = ''; return; }
      let prev = null;
      const rows = ts.map((t, i) => { const st = prev == null ? r.min : r2(prev + r.step); prev = t.upto;
        return `<tr data-t="${i}"><td>${st} ${u} ~ <input type="number" step="any" min="0" data-up value="${t.upto}" class="w-s" aria-label="${i + 1}번째 구간 끝 무게"> ${u} 까지</td><td>￦ <input type="number" step="any" min="0" data-sa value="${Math.round(t.base + t.per * st)}" aria-label="${i + 1}번째 구간 시작금액"></td><td>￦ <input type="number" step="any" min="0" data-gap value="${r2(t.per * r.step)}" aria-label="${i + 1}번째 구간 금액간격"></td></tr>`; }).join('');
      box.innerHTML = `<table class="list ratetier" style="margin-top:10px">${head(['구간 (어디까지)', '시작금액', '금액간격'])}${rows}<tr><td class="muted">${lastSt} ${u} ~ 종료무게</td><td class="muted" colspan="2">위 「시작금액 (${lastSt}${u}~) · 금액간격」 칸</td></tr></table>`;
      $$('input', box).forEach(e => (e.oninput = pv));
    };
    /* 고른 센터/운송방식·등급의 지금 요율을 칸에 채움 */
    const load = () => {
      const combo = v(b, 'combo'); if (!combo) { drawTiers(null); return pv(); }
      const [cid, mid] = combo.split('|'), g = v(b, 'grade'), r = PW.rateTable(cid, mid, g === '' ? null : +g).rate;
      const set = (n, val) => { $('[name="' + n + '"]', b).value = val; };
      if (r) { const ts = r.tiers || [], st = ts.length ? r2(ts[ts.length - 1].upto + r.step) : r.min;
        set('from', r.min); set('to', r.max || (mid === 'LCL' ? 3 : 30)); set('interval', String(r.step)); if ($('[name=interval]', b).value === '') { $('[name=interval]', b).insertAdjacentHTML('beforeend', `<option value="${r.step}">${r.step}</option>`); set('interval', String(r.step)); }
        set('startAmt', Math.round(r.base + r.per * st)); set('amtInterval', r2(r.per * r.step)); }
      else { set('from', ''); set('to', ''); set('startAmt', 0); set('amtInterval', 0); }
      drawTiers(r); pv();
    };
    function pv() {
      const el = $('#pv', b); if (!el) return; const f = +v(b, 'from'), iv = +v(b, 'interval'), sa = +v(b, 'startAmt'), ai = +v(b, 'amtInterval'), to = +v(b, 'to');
      if (!v(b, 'combo') || !(iv > 0) || !(to > 0)) { el.textContent = '회원등급을 고르지 않으면 모든 등급에 같은 요율이 적용됩니다.'; return; }
      const lines = Math.max(0, Math.floor((to - (f > 0 ? f : iv)) / iv + 1e-9) + 1);
      el.textContent = tiered ? `구간 요율입니다. 고친 구간의 금액만 바뀝니다 · ${num(lines)}줄` : `회원등급을 고르지 않으면 모든 등급에 같은 요율이 적용됩니다. 저장되는 식: 금액 = ${num(sa - (ai / iv) * (f > 0 ? f : iv))} + ${num(ai / iv)} × 적용무게 · ${num(lines)}줄 자동 생성`;
    }
    $$('input,select', b).forEach(e => (e.oninput = e.onchange = pv));
    $('[name=combo]', b).onchange = load; $('[name=grade]', b).onchange = load; pv();
    return b;
  }
  const RATE_PAGE = 200;   // 요율 표는 처음 200줄만 그리고 [더 보기]로 늘림(해운 1~1600kg 은 3,199줄)
  let rateRows = [];
  const rateNote = (r, unit) => { const f = (bs, pr) => (pr ? num(bs) + ' + ' + num(pr) + ' × ' + unit : num(bs)); return (r.tiers || []).map(t => `${t.upto}${unit} 까지 ${f(t.base, t.per)}`).concat([((r.tiers || []).length ? '그 뒤 ' : '') + f(r.base, r.per)]).join(' · '); };
  ADM.screen({ id: 'setup/rate', menu: MENU, sub: '배송비요율', order: 3,
    render(p) {
      const cs = combos(), key = p.tab && cs.some(x => x[0] === p.tab) ? p.tab : (cs[0] || [''])[0], [cid, mid] = key.split('|'), unit = mid === 'LCL' ? 'cbm' : 'kg';
      const tabs = `<div class="tabs">${cs.map(x => `<a href="#/setup/rate?tab=${encodeURIComponent(x[0])}" class="${x[0] === key ? 'on' : ''}">${esc(x[1])}</a>`).join('')}</div>`;
      const grades = S().grades.filter(g => g.use !== false), tabs3 = grades.map(g => PW.rateTable(cid, mid, g.no)), n = Math.max(0, ...tabs3.map(t => t.rows.length));
      rateRows = [];
      for (let i = 0; i < n; i++) rateRows.push('<tr>' + tabs3.map(t => { const x = t.rows[i]; return x ? `<td class="wt">${x.w} ${unit}</td><td><b>￦${num(x.amount)}</b></td>` : '<td class="wt"></td><td></td>'; }).join('') + '</tr>');
      const body = rateRows.slice(0, RATE_PAGE).join('');
      const delGrades = S().grades.map(g => `<option value="${g.no}">${g.no}레벨</option>`).join('') + '<option value="">공통</option><option value="all">전체</option>';
      const notes = grades.map((g, i) => { const r = tabs3[i].rate; return r ? `${g.no}레벨: ${rateNote(r, unit)}${tabs3[i].own ? '' : ' (공통 요율)'}` : ''; }).filter(Boolean).join(' / ');
      const r0 = (tabs3.find(t => t.rate) || {}).rate;
      return `${tabs}<div class="btnrow"><button class="btn" id="add">배송비요율등록</button><select id="dc"><option value="">= 센터별 요율 삭제</option>${opts(cs, '')}</select><select id="dg">${delGrades}</select><button class="btn red" id="del">삭제</button></div>
        <table class="list ratetbl" style="margin-top:10px">${'<tr>' + grades.map(g => `<th>무게</th><th><b>${g.no}레벨</b></th>`).join('') + '</tr>'}<tbody id="rateBody">${body || '<tr><td colspan="' + grades.length * 2 + '" class="empty">이 센터·운송방식에는 요율이 없습니다.</td></tr>'}</tbody></table>
        ${n > RATE_PAGE ? `<div class="btnrow ratemore"><button class="btn" id="more">더 보기 (${RATE_PAGE}줄)</button><button class="btn" id="moreAll">전체 보기</button><span class="muted" id="moreCnt">${num(RATE_PAGE)} / ${num(n)}줄</span></div>` : ''}
        <p class="note">${r0 ? `최소 ${r0.min}${unit} · ${r0.step}${unit} 단위 올림. ` : ''}${esc(notes)} — 바꾸면 주문 배송비 계산과 고객 요금 화면에 바로 반영됩니다.</p>`;
    },
    after(p, r) {
      $('#add', r).onclick = () => ratePop();
      $('#del', r).onclick = () => { const k = $('#dc', r).value; if (!k) return toast('삭제할 센터/운송방식을 고르십시오', true); const [c, m] = k.split('|'), g = $('#dg', r).value; ask('이 조합의 요율을 삭제하시겠습니까? 지우면 그 센터·운송방식 배송비가 0원으로 계산됩니다.', () => done(PW.deleteRates(c, m, g), '삭제했습니다')); };
      const more = $('#more', r); if (!more) return;
      let shown = RATE_PAGE;
      const add = cnt => { const next = rateRows.slice(shown, shown + cnt); $('#rateBody', r).insertAdjacentHTML('beforeend', next.join('')); shown += next.length; $('#moreCnt', r).textContent = num(shown) + ' / ' + num(rateRows.length) + '줄'; if (shown >= rateRows.length) { more.remove(); $('#moreAll', r).remove(); } };
      more.onclick = () => add(RATE_PAGE); $('#moreAll', r).onclick = () => add(rateRows.length);
    } });

  /* ================= 4. 입금계좌관리 ================= */
  function bankPop(id) {
    const b0 = id ? S().banks.find(x => x.id === id) : { bank: '', no: '', holder: '', use: true };
    pop('입금계좌 등록/수정', 900, rowsForm([['은행이름', inp('bank', b0.bank), '계좌번호', inp('no', b0.no, 'style="width:316px"')], ['예금주', inp('holder', b0.holder), '사용여부', useSel('use', b0.use)]]),
      b => done(PW.rowSave('banks', { id, bank: v(b, 'bank'), no: v(b, 'no'), holder: v(b, 'holder'), use: v(b, 'use') === '1' }), '저장했습니다'));
  }
  ADM.screen({ id: 'setup/bank', menu: MENU, sub: '입금계좌관리', order: 4,
    render() {
      const rows = S().banks.map((b, i) => `<tr><td class="l">${i + 1}</td><td class="l"><b>${esc(b.bank)}</b></td><td class="l"><b>${esc(b.no)}</b></td><td class="l"><b>${esc(b.holder)}</b></td><td class="l">${YN(b.use)}</td><td class="l"><button class="btn" data-edit="${b.id}">수정</button> <button class="btn red" data-del="${b.id}">삭제</button></td></tr>`).join('');
      return `<div class="btnrow"><button class="btn" id="add">입금계좌 등록</button></div><br><table class="list">${head(['순번', '은행이름', '계좌번호', '예금주', '사용여부', '-'])}${rows}</table>
        <p class="note">고객 결제 안내(무통장 입금)에 나오는 글: <b id="bankText">${esc(S().company.bank) || '(사용 중인 계좌 없음)'}</b></p>`;
    },
    after(p, r) { $('#add', r).onclick = () => bankPop(); on(r, '[data-edit]', b => bankPop(b.dataset.edit)); on(r, '[data-del]', b => ask('이 계좌를 삭제하시겠습니까?', () => done(PW.rowDelete('banks', b.dataset.del), '삭제했습니다'))); } });

  /* ================= 5·6. 환율 ================= */
  const dots = d => String(d || '').replace(/-/g, '.');
  /* 기간(제목)에 적은 글에서 날짜를 읽음: 2026-12-02 · 2026.12.2 · 2026년 12월 2일 → '2026-12-02', 날짜가 아니면 '' */
  const fxDate = t => { const m = /^\s*(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?/.exec(String(t || '')); if (!m) return ''; const d = m[1] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[3]).padStart(2, '0'), x = new Date(d + 'T00:00:00'); return !isNaN(x) && x.getMonth() + 1 === +m[2] && x.getDate() === +m[3] ? d : ''; };
  function fxScreen(id, sub, order, list, dateKey, title) {
    ADM.screen({ id, menu: MENU, sub, order,
      render(p) {
        const cur = 'CNY', rows = S()[list].filter(h => h.cur === cur);   // 등록 순서(아름과 같음)
        const latest = PW.fxLatest(list, dateKey, cur);
        const pg = paginate(rows, p.page, 20);
        let extra = '';
        if (list === 'fxCustoms') { const c = S().customs; extra = `<div class="box" style="margin-top:14px"><h2>목록통관 기준</h2><div class="btnrow">목록통관 한도 US$ <input type="number" id="lim" value="${c.listLimitUsd}" class="w-s"> 달러-위안 1달러 = ￥ <input type="number" step="0.01" id="ucny" value="${c.usdCny}" class="w-s"> <button class="btn fill" id="savec">저장</button></div></div>`; }
        return `<div class="tabs"><a href="#/${id}" class="on">중국</a></div>
          <div class="btnrow"><button class="btn" id="add">환율등록</button></div>
          <div class="fxbig">중국 : ￥ 1.00 = ￦ <span id="cur">${latest ? latest.rate : 0}</span></div>
          <table class="list">${head(['순번', '국가', '기간(제목)', '환율', '-'])}${pg.rows.map((h, i) => `<tr><td class="l">${(pg.page - 1) * 20 + i + 1}</td><td class="l">중국</td><td class="l" title="적용 시작 ${esc(dots(h[dateKey]))}" data-noi18n><b>${h.title ? esc(h.title) : esc(dots(h[dateKey])) + (list === 'fxHist' ? ' ~' : '')}</b></td><td class="l"><b>${h.rate}</b></td><td class="l"><button class="btn red" data-del="${h.id}">삭제</button></td></tr>`).join('')}</table>
          ${pg.html.replace(/total count \d+ \/ /, '')}${extra}
          <p class="note">${title}</p>`;
      },
      after(p, r) {
        $('#add', r).onclick = () => pop('환율 등록', 900, rowsForm([['국가', `<select name="cur">${opts([['CNY', '중국 (CN)']], 'CNY', '= 선택')}</select>`, '기간(제목)', inp('d', '', 'maxlength="40" style="width:316px"')], ['환율', numi('rate', '', 'min="0"'), '', '']]) + '<p class="note">기간(제목)에 날짜(예: 2026-12-02 · 2026.12.02 · 2026년 12월 2일)를 적으면 그 날짜부터, 다른 글이면 오늘부터 적용됩니다.</p>',
          b => { if (!v(b, 'cur')) { toast('국가를 골라 주십시오', true); return false; } const t = v(b, 'd'), d = fxDate(t); if (!t) { toast('기간(제목)을 적어 주십시오', true); return false; }
            const row = { cur: v(b, 'cur'), [dateKey]: d || PW.today(), rate: +v(b, 'rate'), at: PW.now() }; if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(t)) row.title = t; return done(PW.rowSave(list, row), '저장했습니다'); });
        on(r, '[data-del]', b => ask('삭제하시겠습니까?', () => done(PW.rowDelete(list, b.dataset.del), '삭제했습니다')));
        const sc = $('#savec', r); if (sc) sc.onclick = () => { const l = +$('#lim', r).value, u = +$('#ucny', r).value; if (!(l > 0) || !(u > 0)) return toast('한도와 환율을 확인해 주십시오', true); S().customs = { listLimitUsd: l, usdCny: u }; PW.save(); toast('저장했습니다'); };
      } });
  }
  fxScreen('setup/fxcustoms', '관세청고시환율', 5, 'fxCustoms', 'date', '관세청 고시환율 이력입니다. 가장 늦은 기준일이 현재 값입니다(PW.fxCustomsNow). 아래 「목록통관 기준」과 함께 고객 통관 계산이 읽도록 연결 중입니다.');
  fxScreen('setup/fx', '적용환율', 6, 'fxHist', 'from', '오늘 날짜 이전에 시작한 가장 늦은 줄이 고객 구매 견적과 착불비 환산(1위안 = ￦)에 쓰입니다.');

  /* ================= 7. 품목관리 ================= */
  function catPop(id) {
    const c = id ? S().customsCats.find(x => x.id === id) : { name: '', nameEn: '', use: true };
    pop('통관품목 카테고리 등록/수정', 900, rowsForm([['카테고리 이름', inp('name', c.name), '카테고리 이름(영문)', inp('nameEn', c.nameEn)], ['사용여부', useSel('use', c.use), '', '']]),
      b => done(PW.rowSave('customsCats', { id, name: v(b, 'name'), nameEn: v(b, 'nameEn'), use: v(b, 'use') === '1' }), '저장했습니다'));
  }
  function itemPop(id) {
    const i = id ? S().customsItems.find(x => x.id === id) : { cat: '', name: '', nameEn: '', nameCn: '', hs: '', listOk: true, airBan: false, use: true };
    pop('통관품목 등록/수정', 900, rowsForm([['카테고리', `<select name="cat">${opts(S().customsCats.filter(c => c.use !== false).map(c => c.name), i.cat, '선택')}</select>`, 'HS CODE', inp('hs', i.hs)],
      ['품목이름', inp('name', i.name), '품목이름(영문)', inp('nameEn', i.nameEn)],
      ['품목이름(중문)', inp('nameCn', i.nameCn), '목록통관 여부', `<select name="listOk"><option value="1" ${i.listOk ? 'selected' : ''}>목록통관</option><option value="0" ${i.listOk ? '' : 'selected'}>일반통관</option></select>`],
      ['항공반입금지', `<select name="airBan"><option value="0" ${i.airBan ? '' : 'selected'}>가능</option><option value="1" ${i.airBan ? 'selected' : ''}>항공 반입 금지</option></select>`, '사용여부', useSel('use', i.use)]]),
    b => done(PW.rowSave('customsItems', { id, cat: v(b, 'cat'), hs: v(b, 'hs'), name: v(b, 'name'), nameEn: v(b, 'nameEn'), nameCn: v(b, 'nameCn'), listOk: v(b, 'listOk') === '1', airBan: v(b, 'airBan') === '1', use: v(b, 'use') === '1' }), '저장했습니다'));
  }
  ADM.screen({ id: 'setup/item', menu: MENU, sub: '품목관리', order: 7,
    render(p) {
      const tab = p.tab === 'cat' ? 'cat' : 'item', tabs = `<div class="tabs"><a href="#/setup/item" class="${tab === 'item' ? 'on' : ''}">통관품목</a><a href="#/setup/item?tab=cat" class="${tab === 'cat' ? 'on' : ''}">통관품목 카테고리</a></div>`;
      if (tab === 'cat') return tabs + `<div class="btnrow"><button class="btn" id="addc">카테고리 등록</button></div><br><table class="list">${head(['카테고리 이름', '카테고리 이름(영문)', '사용여부', '-'])}${S().customsCats.map(c => `<tr><td class="l"><b>${esc(c.name)}</b></td><td class="l">${esc(c.nameEn)}</td><td class="l">${YN(c.use)}</td><td class="l"><button class="btn" data-ec="${c.id}">수정</button> <button class="btn red" data-dc="${c.id}">삭제</button></td></tr>`).join('')}</table>
        <p class="note">사용 중인 카테고리 이름이 고객 신청서의 품목 목록이 됩니다.</p>`;
      const list = S().customsItems;
      return tabs + `<div class="btnrow"><button class="btn" id="addi">통관품목 등록</button></div><br>
        <table class="list">${head(['품목번호', 'HS CODE', '카테고리', '품목이름', '품목이름(영문)', '품목이름(중문)', '목록통관 여부', '-', '항공반입금지', '사용'])}${list.map(i => `<tr><td class="l">${i.no}</td><td class="l"><b>${esc(i.hs)}</b></td><td class="l">${esc(i.cat)}</td><td class="l"><b>${esc(i.name)}</b></td><td class="l">${esc(i.nameEn)}</td><td class="l">${esc(i.nameCn)}</td><td>${i.listOk ? '목록통관' : '일반통관'}</td><td class="l"><button class="btn" data-ei="${i.id}">수정</button> <button class="btn red" data-di="${i.id}">삭제</button></td><td>${i.airBan ? '<span class="red">금지</span>' : ''}</td><td>${YN(i.use)}</td></tr>`).join('') || '<tr><td colspan="10" class="empty">품목이 없습니다.</td></tr>'}</table>`;
    },
    after(p, r) {
      const a = $('#addc', r); if (a) { a.onclick = () => catPop(); on(r, '[data-ec]', b => catPop(b.dataset.ec)); on(r, '[data-dc]', b => ask('삭제하시겠습니까?', () => done(PW.rowDelete('customsCats', b.dataset.dc), '삭제했습니다'))); return; }
      $('#addi', r).onclick = () => itemPop();
      on(r, '[data-ei]', b => itemPop(b.dataset.ei)); on(r, '[data-di]', b => ask('삭제하시겠습니까?', () => done(PW.rowDelete('customsItems', b.dataset.di), '삭제했습니다')));
    } });

  /* ================= 8. 운송장대역폭관리 ================= */
  const krName = c => (PW.krCarrierName ? PW.krCarrierName(c) : c);
  const carrierOpts = (sel, first) => opts(PW.KR_CARRIERS.map(c => [c, krName(c)]), sel, first == null ? '= 선택' : first);
  /* 센터 라디오 + 운송방식 칸(센터를 고르면 그 센터의 방식이 채워짐) */
  const centerRadio = first => S().centers.map(c => `<label style="margin-right:14px"><input type="radio" name="center" value="${esc(c.id)}" ${c.id === first ? 'checked' : ''}> ${esc(short(c.name))}</label>`).join('');
  const methodSel = b => { const sync = () => { const c = PW.center(($('[name=center]:checked', b) || {}).value); $('#mth', b).innerHTML = c ? `<select name="method">${c.methods.map(m => `<option value="${m}">${mname(m)}</option>`).join('')}</select>` : ''; }; $$('[name=center]', b).forEach(r => (r.onchange = sync)); sync(); };
  /* 택배사를 고르면 그 택배사의 번호 규칙(끝자리 검사 숫자)을 보여 줌 */
  const ruleHint = car => { const r = PW.krNoRule && PW.krNoRule(car); return !car ? '' : r ? `<b>${esc(krName(car))}</b> ${esc(r.text)}. 택배사가 준 대역을 그대로 적으십시오. 처음·끝 번호가 이 규칙에 맞으면 그 사이의 끝자리 맞는 번호만, 맞지 않으면 적은 번호를 1씩 그대로 배정합니다. 끝자리를 붙여야 하는지는 택배사 영업소에 확인하십시오.` : `<b>${esc(krName(car))}</b> 끝자리 규칙을 모르는 택배사 — 적은 번호를 1씩 늘려 그대로 배정합니다.`; };
  const ruleSync = b => { const s = $('[name=carrier]', b), h = $('#rule', b); if (!s || !h) return; const f = () => { h.innerHTML = ruleHint(s.value); }; s.addEventListener('change', f); f(); };
  const bandDone = r => { if (!say(r)) return false; const i = r.info || {}; toast(r.count ? r.count + '개 대역을 등록했습니다' : '대역을 등록했습니다 — 쓸 수 있는 번호 ' + num(i.total || 0) + '개' + (i.first ? ' (처음 ' + i.first + ' · 끝 ' + i.last + ')' : '')); return true; };
  function bandPop() {
    const b = pop('운송장 대역폭 등록', 900, rowsForm([['제목', inp('title', '', 'style="width:850px;max-width:100%"')], ['센터', centerRadio(S().centers[0].id)], ['운송방식', '<span id="mth"></span>'], ['국내운송사', `<select name="carrier">${carrierOpts('')}</select>`],
      ['대역폭', inp('begin', '', 'style="width:392px"') + ' ~ ' + inp('end', '', 'style="width:392px"')], ['번호 규칙', '<span id="rule" class="muted"></span>']]),
    b => bandDone(PW.addBand({ title: v(b, 'title'), centerId: ($('[name=center]:checked', b) || {}).value, methodId: v(b, 'method'), carrier: v(b, 'carrier'), begin: v(b, 'begin'), end: v(b, 'end') })));
    methodSel(b); ruleSync(b);
  }
  /* 엑셀(xlsx) 읽기·만들기 — 외부 부품 없이: zip 안의 xml 을 풀어 첫 시트의 칸 글자를 돌려줌 */
  async function readXlsx(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf), td = new TextDecoder();
    let e = u8.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('엑셀(xlsx) 파일이 아닙니다');
    const n = dv.getUint16(e + 10, true), files = {}; let off = dv.getUint32(e + 16, true);
    for (let i = 0; i < n; i++) { const nl = dv.getUint16(off + 28, true), el = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true); files[td.decode(u8.subarray(off + 46, off + 46 + nl))] = { method: dv.getUint16(off + 10, true), csz: dv.getUint32(off + 20, true), lh: dv.getUint32(off + 42, true) }; off += 46 + nl + el + cl; }
    const get = async name => {
      const f = files[name]; if (!f) return ''; const start = f.lh + 30 + dv.getUint16(f.lh + 26, true) + dv.getUint16(f.lh + 28, true), data = u8.subarray(start, start + f.csz);
      if (f.method === 0) return td.decode(data);
      const ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter(); w.write(data); w.close(); return new Response(ds.readable).text();
    };
    const dp = new DOMParser(), xml = t => dp.parseFromString(t, 'application/xml');
    const ssText = await get('xl/sharedStrings.xml'), strs = ssText ? [...xml(ssText).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join('')) : [];
    const sheetName = Object.keys(files).filter(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0]; if (!sheetName) throw new Error('시트를 찾지 못했습니다');
    const col = ref => { let c = 0; String(ref).replace(/[A-Z]+/, m => { for (const ch of m) c = c * 26 + ch.charCodeAt(0) - 64; }); return c - 1; };
    return [...xml(await get(sheetName)).getElementsByTagName('row')].map(r => {
      const row = [];
      [...r.getElementsByTagName('c')].forEach(c => { const t = c.getAttribute('t'), vEl = c.getElementsByTagName('v')[0], isEl = c.getElementsByTagName('is')[0]; row[col(c.getAttribute('r'))] = t === 's' ? (strs[+vEl.textContent] || '') : t === 'inlineStr' ? (isEl ? isEl.textContent : '') : (vEl ? vEl.textContent : ''); });
      return Array.from(row, x => (x == null ? '' : x));
    });
  }
  const makeXlsx = rows => ADM.xlsx(rows);   // 엑셀 파일 만들기는 공용(core.js ADM.xlsx)
  window.__setupXlsx = { readXlsx, makeXlsx };
  function bandPastePop() {
    const b = modal('■ 엑셀 운송장대역폭 업로드', rowsForm([['운송장업로드샘플', '<button class="btn" id="smp">엑셀 운송장대역폭 업로드 샘플 다운로드</button>'], ['제목', inp('title', PW.today() + ' - 엑셀 운송장대역폭 등록', 'style="width:718px"')],
      ['센터', centerRadio(S().centers[0].id)], ['운송방식', '<span id="mth"></span>'], ['국내운송사', `<select name="carrier">${carrierOpts('')}</select>`], ['번호 규칙', '<span id="rule" class="muted"></span>'], ['파일 등록', '<input type="file" id="fl" accept=".xlsx,.csv,.txt"> <span class="muted">엑셀(xlsx) 첫 시트의 두 칸(시작번호, 끝번호)을 읽습니다</span>'],
      ['붙여넣기', '<textarea name="paste" rows="6" style="width:100%" placeholder="엑셀에서 두 칸(시작번호, 끝번호)을 복사해 붙여 넣으십시오. 한 줄이 대역 하나입니다."></textarea>']]) +
      '<div class="btnrow" style="margin-top:14px"><button class="btn fill" data-save>등 록</button><button class="btn" data-close>닫 기</button></div>', { width: 900 });
    methodSel(b); ruleSync(b);
    $('[data-save]', b).onclick = () => { const r = PW.addBandsPaste({ title: v(b, 'title'), centerId: ($('[name=center]:checked', b) || {}).value, methodId: v(b, 'method'), carrier: v(b, 'carrier') }, $('[name=paste]', b).value); if (!say(r)) return; toast(r.count + '개 대역을 등록했습니다' + (r.errs.length ? ' (못 한 줄 ' + r.errs.length + ')' : '')); closeModal(b); };
    $('#smp', b).onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(makeXlsx([['시작번호', '끝번호'], ['500009000001', '500009000100']])); a.download = '엑셀_운송장대역폭_업로드_샘플.xlsx'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
    $('#fl', b).onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      if (/\.xlsx$/i.test(f.name)) { try { const rows = await readXlsx(await f.arrayBuffer()); $('[name=paste]', b).value = rows.filter(r => /^\d+$/.test(String(r[0] || '').trim())).map(r => r[0] + '\t' + (r[1] || '')).join('\n'); if (!$('[name=paste]', b).value) toast('시작번호·끝번호 숫자 줄을 찾지 못했습니다', true); } catch (err) { toast(err.message || '엑셀을 읽지 못했습니다', true); } return; }
      const fr = new FileReader(); fr.onload = () => { $('[name=paste]', b).value = String(fr.result).replace(/^\ufeff/, ''); }; fr.readAsText(f);
    };
  }
  ADM.topCounts.push({ label: '운송장 대역 부족', count: () => PW.bandAlerts().length, href: '#/setup/ivc', unit: '건' });
  ADM.screen({ id: 'setup/ivc', menu: MENU, sub: '운송장대역폭관리', order: 8,
    render() {
      const a = S().autoIvc, bands = D().ivcBands.slice().sort((x, y) => y.no - x.no);
      const rows = bands.map(b => { const i = PW.bandInfo(b); return `<tr><td>${b.no}</td><td><b>${esc(centerName(b.centerId))} / ${esc(mname(b.methodId))}</b></td><td><b>${esc(krName(b.carrier))}</b></td><td>${esc(b.title)}</td><td>${esc(b.begin)} ~ ${esc(b.end)}${i.left ? `<br><span class="muted">다음 ${esc(i.next)}</span>` : ''}</td><td>${num(i.total)}</td><td>${num(i.used)}</td><td class="red bold" title="${i.left ? '다음 번호 ' + esc(i.next) : '다 썼습니다'}${i.mode !== 'raw' ? ' · 끝자리 규칙에 맞는 번호만 셈' : ''}">${num(i.left)}</td><td class="${b.use ? 'bold' : 'red'}">${b.use ? '사용중' : '사용안함'}</td><td>${esc(b.created.replace(/-/g, '.'))}</td><td><button class="btn" data-tg="${b.id}">${b.use ? '사용안함' : '사용함'}</button> <button class="btn red" data-del="${b.id}">삭제</button></td></tr>`; }).join('');
      const al = PW.bandAlerts(), alBox = al.length ? `<div class="box" style="border-color:#d33;color:#b00;margin-bottom:8px"><b>운송장 대역 부족 ${al.length}건</b> — ${al.map(x => `${esc(centerName(x.centerId))} / ${esc(mname(x.methodId))}: ${x.left ? '남은 번호 ' + num(x.left) + '개' : '남은 번호 없음'}${x.miss ? ' · 자동 배정 못 한 주문 ' + x.miss + '건' : ''}`).join(' · ')}</div>` : '';
      return `${alBox}<div class="btnrow"><button class="btn" id="add">운송장대역폭 등록</button><button class="btn" id="xl">엑셀 운송장대역폭 등록</button></div><br>
        <table class="list">${head(['대역폭순번', '센터/운송방식', '택배사', '제목', '운송장 대역폭', '총 대역폭 수', '사용한 운송장 수', '사용가능한 운송장 수', '사용 여부', '등록일', '-'])}${rows || '<tr><td colspan="11" class="empty">등록된 대역이 없습니다.</td></tr>'}</table>
        <div class="box" style="margin-top:14px"><label><input type="checkbox" id="auto" ${a.on ? 'checked' : ''}> 접수신청이 되면 국내 운송장을 대역에서 자동 배정</label> 택배사 <select id="acar">${carrierOpts(a.carrier, '대역이 있는 택배사 아무거나')}</select> <button class="btn fill" id="asave">저장</button>
        <span class="muted">대역이 비어 있으면 배정하지 않고 넘어갑니다. 운송장등록 팝업에 이 번호가 미리 채워집니다.</span></div>`;
    },
    after(p, r) {
      $('#add', r).onclick = bandPop; $('#xl', r).onclick = bandPastePop;
      $('#asave', r).onclick = () => { S().autoIvc = { on: $('#auto', r).checked, carrier: $('#acar', r).value }; PW.save(); toast('저장했습니다'); };
      on(r, '[data-tg]', b => done(PW.toggleBand(b.dataset.tg))); on(r, '[data-del]', b => ask('이 대역을 삭제하시겠습니까?', () => done(PW.deleteBand(b.dataset.del), '삭제했습니다')));
    } });

  /* ================= 9. 부가서비스관리 ================= */
  const AUTO = { '': '없음', boxes: '박스 수에 따라 자동(멀티박스)', island: '도서산간 우편번호에 따라 자동', biz: '사업자 통관이면 자동' };
  function addonPop(code) {
    const a = code ? PW.addon(code) : { code: '', name: '', price: 0, perQty: false, pick: true, desc: '', auto: '', group: '기타옵션', not: [] };
    pop(code ? '부가서비스 수정' : '부가서비스 등록', 760, rowsForm([['코드', inp('code', a.code, (code ? 'readonly' : '') + ' placeholder="영문 대문자"')], ['이름', inp('name', a.name)], ['요금(₩)', numi('price', a.price, 'min="0"')],
      ['수량마다 요금', `<label><input type="checkbox" name="perQty" ${a.perQty ? 'checked' : ''}> 수량(개수)만큼 곱함</label>`], ['신청서 노출', `<label><input type="checkbox" name="pick" ${a.pick ? 'checked' : ''}> 고객 신청서에서 고를 수 있음</label>`],
      ['자동 조건', `<select name="auto">${opts(Object.entries(AUTO), a.auto)}</select>`], ['묶음', `<select name="group">${opts(PW.ADDON_GROUPS || ['검수옵션', '통관옵션', '포장옵션', '원산지작업 옵션', '로켓그로스작업', '가구옵션', '제거옵션', '기타옵션'], a.group || '기타옵션')}</select>`], ['같이 못 켜는 코드', inp('not', (a.not || []).join(','), 'placeholder="예: INSPECT_PRO,INSPECT"')], ['고객 설명', `<textarea name="desc" rows="3" style="width:100%">${esc(a.desc)}</textarea>`]]),
    b => done(PW.rowSave('addons', { _orig: code || '', code: v(b, 'code').toUpperCase(), name: v(b, 'name'), price: +v(b, 'price'), perQty: v(b, 'perQty'), pick: v(b, 'pick'), auto: v(b, 'auto'), group: v(b, 'group'), not: v(b, 'not').split(/[,\s]+/).map(x => x.toUpperCase()).filter(Boolean), desc: $('[name=desc]', b).value.trim() }), '저장했습니다'));
  }
  ADM.screen({ id: 'setup/addon', menu: MENU, sub: '부가서비스관리', order: 9,
    render() {
      return `<div class="btnrow"><button class="btn" id="add">부가서비스 등록</button></div><br><table class="list">${head(['코드', '부가서비스 이름', '요금', '수량마다', '신청서 노출', '자동 조건', '묶음', '고객 설명', '-'])}${S().addons.map(a => `<tr><td class="mono">${esc(a.code)}</td><td class="l"><b>${esc(a.name)}</b></td><td class="r">₩${num(a.price)}</td><td>${a.perQty ? '개당' : '건당'}</td><td>${a.pick ? '노출' : '<span class="muted">숨김</span>'}</td><td class="l">${esc(AUTO[a.auto] || '')}</td><td>${esc(a.group || '')}</td><td class="l">${esc(a.desc)}</td><td><button class="btn" data-ed="${a.code}">수정</button> <button class="btn red" data-del="${a.code}">삭제</button></td></tr>`).join('')}</table>
        <p class="note">요금을 바꾸면 신청서·요금 화면·배송비 계산에 바로 반영됩니다. 멀티박스·도서산간·사업자 통관은 자동 계산에 쓰여 지울 수 없습니다.</p>`;
    },
    after(p, r) { $('#add', r).onclick = () => addonPop(); on(r, '[data-ed]', b => addonPop(b.dataset.ed)); on(r, '[data-del]', b => ask('삭제하시겠습니까?', () => done(PW.rowDelete('addons', b.dataset.del), '삭제했습니다'))); } });

  /* ================= 10. 택배추가비용 ================= */
  const EK = { w: ['택배추가비용(무게)', 'kg'], v: ['택배추가비용(3변 합)', 'cm'], kw: ['경동비용(무게)', 'kg'], kv: ['경동비용(3변 합)', 'cm'] };
  ADM.screen({ id: 'setup/extra', menu: MENU, sub: '택배추가비용', order: 10,
    render(p) {
      const k = EK[p.k] ? p.k : 'w', rows = S().parcelExtra.filter(x => x.kind === k).sort((a, b) => a.from - b.from);
      return `<div class="tabs">${Object.keys(EK).map(x => `<a href="#/setup/extra?k=${x}" class="${x === k ? 'on' : ''}">${EK[x][0]}</a>`).join('')}</div><div class="btnrow"><button class="btn" id="add">추가비용 등록</button></div><br>
        <table class="list">${head(['구분', '시작 ~ 종료', '추가비용', '-'])}${rows.map(x => `<tr><td>${EK[k][0]}</td><td>${x.from} ~ ${x.to} ${EK[k][1]}</td><td class="r">₩${num(x.fee)}</td><td><button class="btn" data-ed="${x.id}">수정</button> <button class="btn red" data-del="${x.id}">삭제</button></td></tr>`).join('') || '<tr><td colspan="4" class="empty">등록된 구간이 없습니다.</td></tr>'}</table>
        <div class="box"><h2>조건 시험</h2><div class="btnrow">무게 <input id="tw" class="w-s" value="25"> 가로 <input id="tl" class="w-s" value="60"> 세로 <input id="tc" class="w-s" value="50"> 높이 <input id="th" class="w-s" value="40"> <button class="btn" id="tst">계산</button> <b id="tres"></b></div>
        <p class="note">3변 합 160cm 초과·20kg 초과·한 변 100cm 이상이면 경동(화물) 비용, 아니면 택배 추가비용 중 큰 값이 배송비 청구에 더해집니다.</p></div>`;
    },
    after(p, r) {
      const k = EK[p.k] ? p.k : 'w';
      const P = id => {
        const x = id ? S().parcelExtra.find(y => y.id === id) : { kind: k, from: 0, to: 0, fee: 0 };
        pop(id ? '추가비용 수정' : '추가비용 등록', 640, rowsForm([['구분', `<select name="kind">${opts(Object.keys(EK).map(y => [y, EK[y][0]]), x.kind)}</select>`], ['시작 ~ 종료', numi('from', x.from, 'class="w-s"') + ' ~ ' + numi('to', x.to, 'class="w-s"')], ['추가비용(₩)', numi('fee', x.fee, 'min="0"')]]),
          b => done(PW.rowSave('parcelExtra', { id, kind: v(b, 'kind'), from: +v(b, 'from'), to: +v(b, 'to'), fee: +v(b, 'fee') }), '저장했습니다'));
      };
      $('#add', r).onclick = () => P(); on(r, '[data-ed]', b => P(b.dataset.ed)); on(r, '[data-del]', b => ask('삭제하시겠습니까?', () => done(PW.rowDelete('parcelExtra', b.dataset.del), '삭제했습니다')));
      $('#tst', r).onclick = () => { const x = PW.parcelExtra({ w: +$('#tw', r).value, l: +$('#tl', r).value, wd: +$('#tc', r).value, h: +$('#th', r).value }); $('#tres', r).textContent = x.kind + ' 추가비용 ₩' + num(x.fee); };
    } });

  /* ================= 11. 도서산간배송비 ================= */
  ADM.screen({ id: 'setup/island', menu: MENU, sub: '도서산간배송비', order: 11,
    render(p) {
      let rows = S().island.slice().sort((a, b) => a.zip.localeCompare(b.zip)); if (p.zip) rows = rows.filter(x => p.zip >= x.zip && p.zip <= (x.zipTo || x.zip) || x.zip.startsWith(p.zip));
      return `<div class="search"><label>우편번호<input id="zq" value="${esc(p.zip || '')}" maxlength="5"></label><button class="btn fill" id="go">검색</button><button class="btn" id="add">도서산간 등록</button></div>
        <table class="list">${head(['우편번호', '지역명', '금액', '-'])}${rows.map(x => `<tr><td class="mono">${esc(x.zip)}${x.zipTo && x.zipTo !== x.zip ? ' ~ ' + esc(x.zipTo) : ''}</td><td>${esc(x.region)}</td><td class="r">₩${num(x.fee)}</td><td><button class="btn" data-ed="${x.id}">수정</button> <button class="btn red" data-del="${x.id}">삭제</button></td></tr>`).join('') || '<tr><td colspan="4" class="empty">등록된 지역이 없습니다.</td></tr>'}</table>
        <p class="note">수취인 우편번호가 이 표에 있으면 배송비 청구에 도서산간 배송비가 자동으로 더해집니다.</p>`;
    },
    after(p, r) {
      const P = id => { const x = id ? S().island.find(y => y.id === id) : { zip: '', zipTo: '', region: '', fee: 0 };
        pop(id ? '도서산간 수정' : '도서산간 등록', 640, rowsForm([['우편번호', inp('zip', x.zip, 'maxlength="5" class="w-s"') + ' ~ ' + inp('zipTo', x.zipTo, 'maxlength="5" class="w-s" placeholder="끝(선택)"')], ['지역명', inp('region', x.region)], ['도선료(₩)', numi('fee', x.fee, 'min="0"')]]),
          b => done(PW.rowSave('island', { id, zip: v(b, 'zip'), zipTo: v(b, 'zipTo'), region: v(b, 'region'), fee: +v(b, 'fee') }), '저장했습니다')); };
      $('#add', r).onclick = () => P(); $('#go', r).onclick = () => ADM.setParams({ zip: $('#zq', r).value.trim() }); on(r, '[data-ed]', b => P(b.dataset.ed)); on(r, '[data-del]', b => ask('삭제하시겠습니까?', () => done(PW.rowDelete('island', b.dataset.del), '삭제했습니다')));
    } });

  /* ================= 12. 관리자권한관리 ================= */
  function adminPop(id) {
    const a = id ? D().admins.find(x => x.id === id) : { loginId: '', name: '', role: '작업자', centerIds: [], use: true };
    pop(id ? '관리자 수정' : '관리자 등록', 700, rowsForm([['아이디', inp('loginId', a.loginId)], ['이름', inp('name', a.name)], ['관리자등급', `<select name="role">${opts(PW.ROLES, a.role)}</select>`],
      ['담당센터', S().centers.map(c => `<label><input type="checkbox" name="c_${c.id}" ${a.centerIds.includes(c.id) ? 'checked' : ''}> ${esc(c.name)}</label>`).join(' ') + ' <span class="muted">비우면 전체 센터</span>'], ['사용여부', useSel('use', a.use)]]),
    b => done(PW.rowSave('admins', { id, loginId: v(b, 'loginId'), name: v(b, 'name'), role: v(b, 'role'), centerIds: S().centers.filter(c => v(b, 'c_' + c.id)).map(c => c.id), use: v(b, 'use') === '1' }), '저장했습니다 (작업자 모바일 목록에도 반영됩니다)'));
  }
  ADM.screen({ id: 'setup/admin', menu: MENU, sub: '관리자권한관리', order: 12,
    render() {
      const rows = D().admins.map((a, i) => `<tr><td>${i + 1}</td><td>${a.centerIds.length ? a.centerIds.map(centerName).join(', ') : '전체'}</td><td><span class="tag ${a.role === '대표' ? '' : 'gray'}">${esc(a.role)}</span></td><td>${esc(a.name)}</td><td>${esc(a.loginId)}</td><td>${esc(a.created)}</td><td>${YN(a.use)}</td><td><button class="btn" data-ed="${a.id}">수정</button> <button class="btn red" data-del="${a.id}">삭제</button></td></tr>`).join('');
      const perms = `<table class="list perm">${head(['메뉴'].concat(PW.ROLES))}${PW.ADMIN_MENUS.map(m => `<tr><td class="l">${m}</td>${PW.ROLES.map(r => `<td><input type="checkbox" data-r="${r}" data-m="${m}" ${(S().rolePerms[r] || []).includes(m) ? 'checked' : ''} ${r === '대표' ? 'disabled' : ''}></td>`).join('')}</tr>`).join('')}</table>`;
      return `<div class="btnrow"><button class="btn" id="add">관리자 등록</button></div><br><table class="list">${head(['코드', '담당센터', '관리자등급', '이름', '아이디', '등록일', '사용여부', '-'])}${rows}</table>
        <h3 class="sec">등급별 메뉴 권한</h3>${perms}<p class="note">이름은 작업자 모바일의 작업자 목록에 쓰입니다(CS 등급 제외). 로그인해서 들어온 관리자는 등급별 메뉴 권한대로 큰 메뉴가 가려지고, 주소로 직접 열어도 막힙니다(대표 등급은 전체).</p>`;
    },
    after(p, r) {
      $('#add', r).onclick = () => adminPop(); on(r, '[data-ed]', b => adminPop(b.dataset.ed)); on(r, '[data-del]', b => ask('삭제하시겠습니까?', () => done(PW.rowDelete('admins', b.dataset.del), '삭제했습니다')));
      $$('input[data-r]', r).forEach(c => (c.onchange = () => { const rp = S().rolePerms; rp[c.dataset.r] = rp[c.dataset.r] || []; const i = rp[c.dataset.r].indexOf(c.dataset.m); if (c.checked && i < 0) rp[c.dataset.r].push(c.dataset.m); if (!c.checked && i >= 0) rp[c.dataset.r].splice(i, 1); PW.save(); }));
    } });

  /* ================= 13. 출항일정 ================= */
  const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
  ADM.screen({ id: 'setup/schedule', menu: MENU, sub: '출항일정', order: 13,
    render() {
      return `<table class="list">${head(['센터', '운송방식'].concat(DAYS, ['-']))}${S().schedule.map((s, i) => `<tr><td>${esc(centerName(s.centerId))}</td><td><b>${esc(mname(s.methodId))}</b></td>${DAYS.map((d, k) => `<td><input type="checkbox" data-i="${i}" data-d="${k}" ${s.days.includes(k) ? 'checked' : ''}></td>`).join('')}<td></td></tr>`).join('')}</table>
        <p class="note">체크한 요일이 고객 배송 조회 화면의 「이번 주 출항 일정」에 나옵니다. 바로 저장됩니다. 센터·운송방식 줄을 더하거나 지우는 것은 <a href="#/home/schedule">홈페이지관리 &gt; 출항스케쥴관리</a>에서 합니다.</p>`;
    },
    after(p, r) { $$('input[data-d]', r).forEach(c => (c.onchange = () => { const s = S().schedule[+c.dataset.i], d = +c.dataset.d; s.days = s.days.filter(x => x !== d); if (c.checked) s.days.push(d); s.days.sort(); PW.save(); toast('저장했습니다'); })); } });

  /* ================= 14. 직출고 센터 ================= */
  const DK = { coupangCenters: '쿠팡 로켓그로스', naverCenters: '네이버 N배송', threePlCenters: '3PL·자사 창고' };
  ADM.screen({ id: 'setup/direct', menu: MENU, sub: '직출고 센터', order: 14,
    render(p) {
      const k = DK[p.k] ? p.k : 'coupangCenters', rows = S()[k];
      return `<div class="tabs">${Object.keys(DK).map(x => `<a href="#/setup/direct?k=${x}" class="${x === k ? 'on' : ''}">${DK[x]}</a>`).join('')}</div><div class="btnrow"><button class="btn" id="add">센터 등록</button></div><br>
        <table class="list">${head(['번호', '센터 이름', '주소', '사용', '-'])}${rows.map((c, i) => `<tr><td>${i + 1}</td><td class="l"><b>${esc(c.name)}</b></td><td class="l">${esc(c.addr)}</td><td>${YN(c.use)}</td><td><button class="btn" data-ed="${c.id}">수정</button> <button class="btn red" data-del="${c.id}">삭제</button></td></tr>`).join('')}</table>
        <p class="note">고객 신청서에서 받을 곳을 고를 때 사용 중인 센터가 목록에 나옵니다.</p>`;
    },
    after(p, r) {
      const k = DK[p.k] ? p.k : 'coupangCenters';
      const P = id => { const x = id ? S()[k].find(y => y.id === id) : { name: '', addr: '', use: true };
        pop(id ? '센터 수정' : '센터 등록', 700, rowsForm([['센터 이름', inp('name', x.name)], ['주소', inp('addr', x.addr, 'style="width:100%"')], ['사용여부', useSel('use', x.use)]]), b => done(PW.rowSave(k, { id, name: v(b, 'name'), addr: v(b, 'addr'), use: v(b, 'use') === '1' }), '저장했습니다')); };
      $('#add', r).onclick = () => P(); on(r, '[data-ed]', b => P(b.dataset.ed)); on(r, '[data-del]', b => ask('삭제하시겠습니까?', () => done(PW.rowDelete(k, b.dataset.del), '삭제했습니다')));
    } });

  /* ================= 15. 기본정보 ================= */
  const CO = [['name', '상호'], ['ceo', '대표자'], ['bizNo', '사업자등록번호'], ['ecomNo', '통신판매업 신고번호'], ['addr', '사업장 주소'], ['tel', '대표 전화'], ['email', '대표 이메일'], ['csTel', '고객센터 전화'], ['csHours', '상담 시간'], ['csKakao', '카카오톡 채널'], ['shipperEn', 'Shipper (인보이스·위해 매니페스트)']];
  ADM.screen({ id: 'setup/company', menu: MENU, sub: '기본정보', order: 15,
    render() { const c = S().company; return `<table class="form" style="max-width:760px">${CO.map(f => `<tr><th>${f[1]}</th><td><input type="text" data-f="${f[0]}" value="${esc(c[f[0]])}" style="width:100%"></td></tr>`).join('')}<tr><th>입금계좌</th><td>${esc(c.bank) || '-'} <a href="#/setup/bank">입금계좌관리</a></td></tr><tr><th>회원가입 승인</th><td><label><input type="checkbox" id="joinAp" ${S().joinApprove ? 'checked' : ''}> 가입 승인제 사용</label> <span class="muted">켜면 새 회원이 미승인으로 가입하고, 회원목록에서 승인해야 이용할 수 있습니다</span></td></tr></table><br><button class="btn fill lg" id="save">저장</button>${PW.api && PW.api.enabled && PW.api.enabled() ? '' : ' <button class="btn red lg" id="reset" style="margin-left:30px">시험 자료 처음으로 되돌리기</button>'}`; },
    after(p, r) { if ($('#reset', r)) $('#reset', r).onclick = () => ask('지금까지 넣은 자료를 지우고 처음 가짜 자료로 되돌립니다. 고객 사이트 쪽 자료도 함께 돌아갑니다. 계속할까요?', () => { PW.reset(); toast('처음 상태로 되돌렸습니다'); }); $('#save', r).onclick = () => { $$('[data-f]', r).forEach(i => (S().company[i.dataset.f] = i.value.trim())); if (!S().company.name) return toast('상호를 적어 주십시오', true); const ja = $('#joinAp', r); if (ja && PW.setJoinApprove && !!S().joinApprove !== ja.checked) PW.setJoinApprove(ja.checked); PW.save(); toast('저장했습니다'); }; } });

  /* ================= 랙관리 ================= */
  const rackCenter = p => (p.center === 'all' ? '' : p.center && PW.center(p.center) ? p.center : S().centers[0].id);
  const useText = r => `- ${r.type === '주문' ? '주문번호' : r.type === '노데이터' ? '노데이터번호' : '재고번호'} : <span class="blue">${esc(r.no)}</span>`;
  const rkOpts = (list, sel) => '<option value="">== 선택</option>' + list.map(x => `<option value="${esc(x)}" ${x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('');
  function rackRegPop(cid) {
    pop('랙 등록', 900, rowsForm([
      ['랙코드_1', inp('c1', '', 'class="w-s"') + ' ex) AA, AB, AC, 가, 나 등', '랙코드_2', inp('c2', '', 'class="w-s"') + ' ex) A, B, C, 1, 2, 3 등'],
      ['시작번호', numi('from', '', 'min="1" class="w-s"') + ' 최소 : 1', '종료번호', numi('to', '', 'max="999" class="w-s"') + ' 최대 : 999'],
      ['사이즈', `<select name="size">${rkOpts(PW.RACK_SIZES)}</select>`, '사용 구분', `<select name="kind">${rkOpts(PW.RACK_KINDS)}</select>`],
      ['사용여부', useSel('use', true), '조합형태', 'ex) AA-1-001, 가-A-001 등']]),
    b => done(PW.addRacks({ centerId: cid, code1: v(b, 'c1'), code2: v(b, 'c2'), from: v(b, 'from'), to: v(b, 'to'), size: v(b, 'size'), kind: v(b, 'kind'), use: v(b, 'use') === '1' }), '랙을 만들었습니다'));
  }
  function rackDetailPop(key) {
    const g = PW.rackGroups().find(x => x.key === key); if (!g) return;
    let rowsHtml = '';
    for (let i = 0; i < g.codes.length; i += 3) {
      rowsHtml += '<tr>' + [0, 1, 2].map(k => {
        const c = g.codes[i + k]; if (!c) return '<td></td><td></td>';
        const u = PW.rackUse(c);
        return `<td class="rn ${u.count ? 'usedrow blue' : ''}"><label><input type="checkbox" class="rk-ck" data-lc="${esc(c)}" aria-label="${esc(c)} 라벨 고르기"><b>${esc(c)}</b></label></td><td class="l ${u.count ? 'usedrow' : ''}">${u.rows.map(r => `<div>${useText(r)}</div>`).join('')}<button class="btn red" data-cl="${esc(c)}">초기화</button></td>`;
      }).join('') + '</tr>';
    }
    const b = modal('■ 랙번호상세', `<table class="form2"><tr><th>랙코드</th><td><b>${esc(g.prefix)}</b></td><th>총 랙 수</th><td>${g.total}</td></tr><tr><th>사용 가능한 랙 수</th><td class="blue bold">${g.free}</td><th>사용한 랙 수</th><td>${g.used}</td></tr></table><br>
      <div class="rackcells"><table class="list">${head(['랙번호', '내역', '랙번호', '내역', '랙번호', '내역'])}${rowsHtml}</table></div><div class="modal__foot">${ADM.pop.rackLabels ? '<button class="btn" data-lsel>선택 라벨 인쇄</button><button class="btn" data-lall>전체 라벨 인쇄</button>' : ''}<button class="btn" data-close>닫 기</button></div>`, { width: 1000 });
    /* 7차 g2 A2: 랙 바코드 라벨(Code128) — 고른 칸 / 이 랙 전부 */
    if (ADM.pop.rackLabels) { $('[data-lsel]', b).onclick = () => { const l = $$('[data-lc]:checked', b).map(x => x.dataset.lc); if (!l.length) return toast('인쇄할 랙번호를 골라 주십시오', true); ADM.pop.rackLabels(l, '랙 바코드 라벨 — ' + g.prefix); }; $('[data-lall]', b).onclick = () => ADM.pop.rackLabels(g.codes, '랙 바코드 라벨 — ' + g.prefix + ' 전체'); }
    on(b, '[data-cl]', x => PW.rackUse(x.dataset.cl).count ? ask(x.dataset.cl + ' 칸을 비우시겠습니까?', () => { if (done(PW.clearRack({ rack: x.dataset.cl }, ADM.ME), '비웠습니다')) { closeModal(b); rackDetailPop(key); } }) : toast(x.dataset.cl + ' 칸은 비어 있어 비울 것이 없습니다'));
  }
  function rackMapPop(cid) {
    const gs = PW.rackGroups(cid);
    const html = gs.map(g => `<div class="mapgrp"><h4>${esc(g.kind)} · ${esc(g.prefix)} (${esc(g.size)}) <small>${g.used}/${g.total}</small></h4><div class="mapcells">${g.codes.map(c => { const u = PW.rackUse(c), rk = D().racks.find(r => r.code === c); return `<i class="cell ${rk.use === false ? 'off' : u.count ? 'used' : 'free'}" data-c="${esc(c)}" title="${esc(c)}${u.count ? ' — ' + u.rows.map(r => r.type + ' ' + r.no).join(', ') : ''}">${c.slice(-3)}</i>`; }).join('')}</div></div>`).join('');
    const b = modal('■ 랙 지도 — ' + centerName(cid), `<p class="note"><i class="cell free">&nbsp;</i> 빈 칸 <i class="cell used">&nbsp;</i> 사용 중 <i class="cell off">&nbsp;</i> 중지 · 칸에 마우스를 올리면 내용이 보입니다.</p>${html || '<p class="empty">랙이 없습니다.</p>'}<div class="modal__foot"><button class="btn" data-close>닫 기</button></div>`, { width: 900 });
    on(b, 'i[data-c]', i => { const u = PW.rackUse(i.dataset.c); if (u.count) toast(i.dataset.c + ' : ' + u.rows.map(r => r.type + ' ' + r.no).join(', ')); });
  }
  ADM.screen({ id: 'rack/list', menu: RMENU, sub: '랙관리', order: 1,
    render(p) {
      const cid = rackCenter(p), gs = PW.rackGroups(cid);
      const rows = gs.map(g => `<tr><td>${esc(g.kind)}</td><td><b>${esc(g.prefix)}</b></td><td>${esc(g.size)}</td><td><b>${g.from} ~ ${g.to}</b></td><td>${g.total}</td><td class="blue bold">${g.free}</td><td>${g.used}</td><td class="${g.use ? '' : 'red'}">${g.use ? '사용' : '중지'}</td><td>${esc(dots(g.created))}</td>
        <td><button class="btn" data-dt="${esc(g.key)}">랙번호상세</button> <button class="btn" data-mr="${esc(g.key)}">랙번호추가</button> <button class="btn" data-ed="${esc(g.key)}">수정</button> <button class="btn red" data-rs="${esc(g.key)}">초기화</button>${g.used ? '' : ` <button class="btn red" data-del="${esc(g.key)}">삭제</button>`}${ADM.pop.rackLabels ? ` <button class="btn" data-lb="${esc(g.key)}" title="이 랙의 바코드 라벨 전부">라벨인쇄</button>` : ''}</td></tr>`).join('');
      return `<div class="btnrow"><select id="rc">${opts(S().centers.map(c => [c.id, '[' + (PW.COUNTRY[c.country] || '') + '] ' + short(c.name)]), cid, cid ? null : '= 선택')}</select><button class="btn" id="add">랙 등록</button><button class="btn green" id="map">랙 지도</button>${ADM.pop.rackLabels ? '<button class="btn" id="lbAll" title="이 센터 랙의 바코드 라벨 전부">전체 라벨 인쇄</button>' : ''}</div><br>
        <table class="list">${head(['사용 구분', '랙코드', '사이즈', '시작 ~ 종료번호', '총 랙수', '사용가능 랙 수', '사용한 랙 수', '사용여부', '등록일', '-'])}${rows || `<tr><td colspan="10" class="empty">${cid ? '이 센터에는 랙이 없습니다. 「랙 등록」으로 만들어 주십시오.' : '랙이 없습니다.'}</td></tr>`}</table>`;
    },
    after(p, r) {
      const cid = rackCenter(p);
      $('#rc', r).onchange = e => ADM.setParams({ center: e.target.value || 'all' }); $('#add', r).onclick = () => (cid ? rackRegPop(cid) : toast('센터를 먼저 골라 주십시오', true)); $('#map', r).onclick = () => (cid ? rackMapPop(cid) : toast('센터를 먼저 골라 주십시오', true));
      on(r, '[data-dt]', b => rackDetailPop(b.dataset.dt));
      on(r, '[data-lb]', b => { const g = PW.rackGroups().find(x => x.key === b.dataset.lb); if (g) ADM.pop.rackLabels(g.codes, '랙 바코드 라벨 — ' + g.prefix); });
      const la = $('#lbAll', r); if (la) la.onclick = () => { const codes = PW.rackGroups(cid).reduce((a, g) => a.concat(g.codes), []); if (!codes.length) return toast('랙이 없습니다', true); ADM.pop.rackLabels(codes, '랙 바코드 라벨 — ' + (cid ? centerName(cid) : '전체')); };
      on(r, '[data-mr]', b => { const g = PW.rackGroups().find(x => x.key === b.dataset.mr), max = 999 - g.to;
        pop('랙 번호 추가', 900, rowsForm([['랙코드', `<b>${esc(g.prefix)}</b>`, '총 랙 수', g.total], ['시작번호', g.from, '종료번호', g.to], ['추가 랙 수', numi('n', '', `min="1" max="${max}" style="width:260px"`) + ` 추가 가능한 최대 랙 수 : ${max}`]]), x => done(PW.addRackMore(g.key, v(x, 'n')), '추가했습니다')); });
      on(r, '[data-ed]', b => { const g = PW.rackGroups().find(x => x.key === b.dataset.ed);
        const bb = pop('랙 정보 수정', 900, '<div class="wideth">' + rowsForm([['랙코드', `<b>${esc(g.prefix)}</b>`], ['사이즈', `<select name="size">${rkOpts(PW.RACK_SIZES, g.size)}</select>`], ['사용 구분', `<select name="kind">${rkOpts(PW.RACK_KINDS, g.kind)}</select>`], ['사용 여부', `<select name="use"><option value="1" ${g.use ? 'selected' : ''}>사용</option><option value="0" ${g.use ? '' : 'selected'}>중지</option></select>`]]) + '</div>',
          x => (!v(x, 'size') || !v(x, 'kind') ? (toast('사용 구분과 크기를 골라 주십시오', true), false) : done(PW.updateRackGroup(g.key, { size: v(x, 'size'), kind: v(x, 'kind'), use: v(x, 'use') === '1' }), '저장했습니다'))); });
      on(r, '[data-rs]', b => ask('이 랙의 모든 번호를 비우시겠습니까? 들어 있던 화물의 랙 정보가 지워집니다.', () => { const res = PW.resetRackGroup(b.dataset.rs, ADM.ME); if (done(res)) toast(res.count + '건 비웠습니다'); }));
      on(r, '[data-del]', b => ask('이 랙을 삭제하시겠습니까?', () => done(PW.deleteRackGroup(b.dataset.del), '삭제했습니다')));
    } });

  /* 랙 지정으로 함께 입고완료된 것을 알림 글 끝에 덧붙임(아름: 랙지정 저장 = 입고완료) */
  const inTail = r => (r && r.confirmed ? ' · 상품 ' + r.confirmed + '개 입고완료' + (r.done ? ' · 주문 입고완료' : '') : '');
  function movePop(row, cid) {
    const e = row.orderId ? { orderId: row.orderId } : { nodataId: row.nodataId };
    const o = row.orderId ? PW.order(row.orderId) : null, n = row.nodataId ? D().nodata.find(x => x.id === row.nodataId) : null, c = (o || n || {}).centerId || cid, kind = o ? '일반' : '노데이터';
    const empt = PW.rackChoices(e).filter(r => r.code !== (o || n || {}).rack).map(r => [r.code, r.code + ' (' + r.size + ')']);
    return pop('랙 이동', 900, rowsForm([['대상', esc(row.type + ' ' + row.no), '지금 랙', esc((o || n || {}).rack || '-')], ['옮길 랙', `<select name="to">${opts(empt, '', '빈 랙 고르기')}</select>`, '또는 자동 배정', `<select name="size">${opts(PW.RACK_SIZES, '', '크기 선택')}</select>`]]) + '<p class="note">크기만 고르면 같은 센터·구분의 빈 랙을 자동으로 정합니다.</p>',
      x => { const to = v(x, 'to'), sz = v(x, 'size'); if (!to && !sz) { toast('옮길 랙이나 크기를 골라 주십시오', true); return false; }
        const why = PW.rackBlock ? PW.rackBlock(e) : ''; if (why) { toast(why, true); return false; }
        /* 크기만 고른 경우: 원래 랙을 먼저 비우지 않고 {move:true} 한 번으로 — 빈 칸이 없으면 원래 랙 그대로(q7 표1-2) */
        const res = to ? PW.moveRack(e, to, ADM.ME) : PW.assignRackAuto(row.orderId || row.nodataId, sz, ADM.ME, { move: true });
        if (!say(res)) return false; toast((to ? '옮겼습니다' : '자동 배정했습니다') + ': ' + (res.rack || to) + inTail(res)); }, '옮기기');
  }
  function autoPop() {
    pop('랙 자동 배정', 900, rowsForm([['주문번호/트래킹번호', inp('key', '', 'style="width:100%"'), '크기', `<select name="size">${opts(PW.RACK_SIZES, '소')}</select>`]]),
      b => { const key = v(b, 'key'); if (!key) { toast('주문번호나 트래킹번호를 적어 주십시오', true); return false; }
        const r = PW.assignRackAuto(key, v(b, 'size'), ADM.ME); if (!say(r)) return false; toast((r.already ? '이미 랙이 있습니다: ' : '배정했습니다: ') + r.rack + inTail(r)); });
  }
  const useRows = p => {
    const cid = p.center && p.center !== 'all' && PW.center(p.center) ? p.center : '', out = [];
    D().racks.forEach(rk => { if (cid && rk.centerId !== cid) return; if (p.kind && rk.kind !== p.kind) return; PW.rackUse(rk.code).rows.forEach(x => out.push(Object.assign({ rk }, x))); });
    let rows = out; if (p.q) { const q = PW.norm(p.q); rows = rows.filter(x => PW.norm(x.rk.code + x.no + x.tracking + x.member).includes(q)); }
    return rows.sort((a, b) => String(a.rk.code).localeCompare(String(b.rk.code), 'ko', { numeric: true }));
  };
  ADM.screen({ id: 'rack/use', menu: RMENU, sub: '랙사용관리', order: 2,
    render(p) {
      const rows = useRows(p), cid = p.center && p.center !== 'all' ? p.center : '';
      return `<table class="list">${head(['랙코드', '랙번호', '사이즈', '트래킹번호', '재고번호', '노데이터번호', '등록일', '-', '사용 구분', '주문번호', '회원명'])}${rows.map((x, i) => `<tr><td>${esc(x.rk.code.replace(/-\d+$/, ''))}</td><td><b>${esc(x.rk.code)}</b></td><td>${esc(x.rk.size)}</td><td class="mono navy">${esc(x.tracking)}</td><td>${x.type === '재고' ? esc(x.no) : ''}</td><td>${x.type === '노데이터' ? esc(x.no) : ''}</td><td>${esc(dots((x.at || '').slice(0, 10)))}</td><td><button class="btn red" data-cl="${i}">초기화</button> <button class="btn" data-mv="${i}">랙 이동</button></td><td>${esc(x.rk.kind)}</td><td>${x.type === '주문' ? esc(x.no) : ''}</td><td>${esc(x.member)}</td></tr>`).join('') || '<tr><td colspan="11" class="empty">사용 중인 랙이 없습니다.</td></tr>'}</table>
        <div class="search" style="margin-top:14px"><label>센터<select id="uc">${opts(S().centers.map(c => [c.id, c.name]), cid, '전체')}</select></label><label>사용 구분<select id="uk">${opts(PW.RACK_KINDS, p.kind, '전체')}</select></label><label>랙·번호·회원<input id="uq" value="${esc(p.q || '')}"></label><button class="btn fill" id="go">검색</button><button class="btn" id="auto">랙 자동 배정</button></div>`;
    },
    after(p, r) {
      const rows = useRows(p);
      $('#go', r).onclick = () => ADM.setParams({ center: $('#uc', r).value || 'all', kind: $('#uk', r).value, q: $('#uq', r).value.trim() }); $('#auto', r).onclick = autoPop;
      on(r, '[data-mv]', b => movePop(rows[+b.dataset.mv], ''));
      on(r, '[data-cl]', b => { const x = rows[+b.dataset.cl]; ask(x.rk.code + ' 칸을 비우시겠습니까?', () => done(PW.clearRack(x.orderId ? { orderId: x.orderId } : x.nodataId ? { nodataId: x.nodataId } : { rack: x.rk.code }, ADM.ME), '비웠습니다')); });
    } });

  const logMember = x => { const o = x.orderId && PW.order(x.orderId), n = x.nodataNo && (D().nodata.find(y => String(y.no) === String(x.nodataNo)) || D().nodata[+x.nodataNo - 1]), m = PW.member((o && o.memberId) || (n && n.memberId)); return m ? m.name : ''; };
  ADM.screen({ id: 'rack/log', menu: RMENU, sub: '랙정보 로그', order: 3,
    render(p) {
      let rows = D().rackLog.slice().sort((a, b) => b.no - a.no);
      const f = (k, g) => { if (p[k]) rows = rows.filter(g); };
      f('from', x => x.at.slice(0, 10) >= p.from); f('to', x => x.at.slice(0, 10) <= p.to); f('rack', x => PW.norm(x.rack).includes(PW.norm(p.rack))); f('trk', x => PW.norm(x.tracking).includes(PW.norm(p.trk)));
      f('stock', x => PW.norm(x.stockNo).includes(PW.norm(p.stock))); f('nd', x => x.nodataNo === p.nd); f('who', x => (String(x.actor || '') + ' ' + ((S().workerIds || {})[x.actor] || '')).toLowerCase().includes(p.who.toLowerCase()));
      const PGS = [10, 15, 20, 25, 30, 35, 40, 45, 50], size = PGS.includes(+p.size) ? +p.size : 15, pg = paginate(rows, p.page, size);
      return `<div class="rlog"><div class="search"><label>page<select id="lz" class="w-s">${PGS.map(n => `<option ${n === size ? 'selected' : ''}>${n}</option>`).join('')}</select></label><span class="su-range"><i>일자</i><span><input type="date" id="lf" value="${esc(p.from || '')}" aria-label="시작일"><button type="button" class="su-clr" data-suclr="lf" title="지우기">×</button> ~ <input type="date" id="lt" value="${esc(p.to || '')}" aria-label="종료일"><button type="button" class="su-clr" data-suclr="lt" title="지우기">×</button></span></span>
        <label>랙번호<input id="lr" value="${esc(p.rack || '')}"></label><label>트래킹번호<input id="ltk" value="${esc(p.trk || '')}"></label><label>재고번호<input id="ls" value="${esc(p.stock || '')}"></label><label>노데이터번호<input id="ln" value="${esc(p.nd || '')}"></label><label>회원명<input id="lw" value="${esc(p.who || '')}"></label><button class="btn fill" id="go">검색</button></div>
        <table class="list">${head(['로그번호', '랙번호', '트래킹번호', '재고번호', '노데이터번호', '등록구분', '회원명', '등록일'])}${pg.rows.map(x => `<tr><td>${x.no}</td><td class="mono"><b>${esc(x.rack)}</b></td><td class="mono navy">${esc(x.tracking)}</td><td class="navy">${esc(x.stockNo)}</td><td class="navy">${esc(x.nodataNo)}</td><td>${esc(x.kind)}${x.from ? ' <small class="muted">(' + esc(x.from) + ' → ' + esc(x.rack) + ')</small>' : ''}</td><td title="${esc(logMember(x) ? '고객 ' + logMember(x) : '')}" data-noi18n>${esc((S().workerIds || {})[x.actor] || x.actor || '')}</td><td>${esc(x.at)}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">기록이 없습니다.</td></tr>'}</table>${pg.html}</div>`;
    },
    after(p, r) { r.querySelectorAll('[data-suclr]').forEach(x => (x.onclick = () => { $('#' + x.dataset.suclr, r).value = ''; })); $('#go', r).onclick = () => ADM.setParams({ size: $('#lz', r).value, from: $('#lf', r).value, to: $('#lt', r).value, rack: $('#lr', r).value.trim(), trk: $('#ltk', r).value.trim(), stock: $('#ls', r).value.trim(), nd: $('#ln', r).value.trim(), who: $('#lw', r).value.trim(), page: '' }); } });
})();
