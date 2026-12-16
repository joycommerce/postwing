/* 포스트윙 관리자 3판 — 주문전체 화면에서 열리는 팝업 전부 (아름의 새 창 팝업 자리 = ADM.modal)
   제목·구역 순서·칸 이름·선택지·단추 글자는 아름 팝업 그대로. 아름에 없는 것은 각 팝업 맨 끝에만 덧붙인다.
   부르는 법: ADM.pop.shipCharge('PW2600004') 처럼 다른 파일에서 부른다. 꾸밈: admin/css/order-pop.css */
(function () {
  'use strict';
  const { $, $$, esc, won, num } = ADM;
  const P = ADM.pop;
  ADM.css('order-pop');

  /* ================= 공통 도구 ================= */
  const FX = () => PW.db.settings.fx || {};
  const fx = () => +FX().CNY || 195;
  const mem = o => PW.member(o.memberId) || {};
  const r2 = n => Math.round((+n || 0) * 100) / 100;
  const f2 = n => r2(n).toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const yuan = n => '¥' + f2(n);
  /* 위안 옆 괄호: 아름처럼 달러 `( $ 1.46 )`. 주문 목록(order-all.js usdOf)과 같은 식(달러 환율이 설정에 없으면 1380)이라 목록·팝업 금액이 같음 */
  const usdRate = () => +FX().USD || 1380;
  const sub$ = cny => '( $ ' + f2(cny * fx() / usdRate()) + ' )';
  const qtySum = o => o.items.reduce((s, i) => s + (+i.qty || 0), 0);
  const amtSum = o => o.items.reduce((s, i) => s + (+i.qty || 0) * (+i.price || 0), 0);
  const mname = k => String((PW.METHODS[k] || {}).name || '').replace(/\s/g, '');
  const method = o => mname(o.methodId);
  const short = s => String(s || '').replace(/\s*센터$/, '');
  const cname = id => short((PW.center(id) || {}).name);
  const country = c => (PW.COUNTRY && PW.COUNTRY[(c || {}).country]) || ((c || {}).country === 'KR' ? '대한민국' : '중국');
  const arrive = () => PW.db.settings.arrive || { name: '인천 센터' };
  /* 센터 글자 앞 국기(아름 팝업 자리). 그림 파일 없이 우리 코드로 그림 */
  const FLAG = { CN: '<svg class="op-flag" viewBox="0 0 30 20" aria-label="중국"><rect width="30" height="20" fill="#DE2910"/><path fill="#FFDE00" d="M7.5 3.2l1.06 3.26h3.43L9.21 8.48l1.06 3.26L7.5 9.72l-2.77 2.02 1.06-3.26L3.01 6.46h3.43z"/><circle cx="14" cy="3" r=".9" fill="#FFDE00"/><circle cx="16.2" cy="5.4" r=".9" fill="#FFDE00"/><circle cx="16.2" cy="8.6" r=".9" fill="#FFDE00"/><circle cx="14" cy="11" r=".9" fill="#FFDE00"/></svg>',
    KR: '<svg class="op-flag" viewBox="0 0 30 20" aria-label="대한민국"><rect width="30" height="20" fill="#fff" stroke="#C9CED8" stroke-width=".6"/><path d="M10 10a5 5 0 0 1 10 0z" fill="#CD2E3A"/><path d="M10 10a5 5 0 0 0 10 0z" fill="#0047A0"/><circle cx="12.5" cy="10" r="2.5" fill="#CD2E3A"/><circle cx="17.5" cy="10" r="2.5" fill="#0047A0"/><g stroke="#000" stroke-width=".8"><path d="M4 5.2l3-2.6M4.9 6.2l3-2.6M22 3.6l3 2.6M22.9 2.6l3 2.6M4 14.8l3 2.6M4.9 13.8l3 2.6M22 16.4l3-2.6M22.9 17.4l3-2.6"/></g></svg>' };
  const flag = c => FLAG[(c || {}).country === 'KR' ? 'KR' : 'CN'];
  const centerLine = o => `${flag(PW.center(o.centerId))} <b>${esc(country(PW.center(o.centerId)))} - ${esc(cname(o.centerId))}</b> &nbsp;→&nbsp; ${FLAG.KR} <b>대한민국 - ${esc(short(arrive().name))}</b>`;
  const TYPE = o => (PW.orderKind ? PW.orderKind(o) : { delivery: '배송대행', buy: '구매대행' }[o.type] || '배송대행');
  const pno = (it, i) => esc(String((it && it.proNo) || i + 1));   // 12/16 보안: 고객이 넣은 값이 그대로 그려지지 않게   // 상품번호
  const itemState = it => PW.ITEM_STATE[it.state] || it.state || '';
  const wareState = o => { if (PW.wareState) return PW.wareState(o); const a = PW.arrived(o); return a === 0 ? '입고예정' : a < o.items.length ? '부분입고' : '입고완료'; };
  const arr = v => (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]);
  /* 기본값이 발송안함인 팝업(주문문의·화물운송장 업로드)은 아름처럼 「SMS 발송안함」이 먼저 */
  const sms = def => (def === 'N' ? '<select data-sms><option value="N" selected>SMS 발송안함</option><option value="Y">SMS 발송</option></select>' : '<select data-sms><option value="Y" selected>SMS 발송</option><option value="N">SMS 발송안함</option></select>');
  const smsOn = body => { const s = $('[data-sms]', body); return !!s && s.value === 'Y'; };
  const FOOT = (save, pre) => `<div class="modal__foot op-noprint">${pre || ''}${save ? `<button class="btn fill" data-save>${save}</button>` : ''}<button class="btn" data-close>닫 기</button></div>`;
  const sec = t => `<div class="op-sec">${t}</div>`;
  const NOIMG = '<span class="op-thumb op-thumb--no">NO IMAGE</span>';
  const thumb = it => (it && it.img ? `<img class="op-thumb" src="${esc(it.img)}" alt="">` : NOIMG);
  const cats = () => (PW.db.settings.categories || []).map(c => (c && typeof c === 'object' ? c.name || c.title || '' : c)).filter(Boolean);

  /* 저장 순간에 주문을 다시 찾음. 없으면 까닭을 알리고 팝업은 닫지 않음 */
  function live(id) { const o = PW.order(id); if (!o) ADM.toast('주문 ' + id + ' 을(를) 찾을 수 없습니다. 다른 곳에서 지웠거나 묶은 주문입니다 — 저장하지 않았습니다', true); return o; }
  function need(id) { const o = PW.order(id); if (!o) ADM.toast('주문을 찾을 수 없습니다: ' + (id || ''), true); return o; }
  /* 팝업 열기. 안쪽을 다시 그려도 [data-close] 가 먹게 묶어 둠 */
  function pop(title, width) {
    const body = ADM.modal(title, '', { width: width || 1000 }); body.classList.add('op');
    // 이 파일의 팝업은 저장 순간에 주문을 다시 찾아(live·PW.order(id)·공용 함수) 쓰므로, 다른 탭이 저장해도 저장 단추를 잠그지 않게 틀(core.js)에 "이미 처리함" 표시를 둠
    const root = body.closest('.modal'); if (root && !root.querySelector('.modal__stale')) root.insertAdjacentHTML('beforeend', '<i class="modal__stale" data-live hidden style="display:none"></i>');
    body.addEventListener('click', e => { if (e.target.closest('[data-close]')) ADM.closeModal(body); });
    return body;
  }
  /* 「SMS 발송안함」이면 그 처리 동안 문자·알림톡을 내지 않고 사이트 알림함에만 남김(공용 PW.noSms, 없으면 PW.noNotify). 발송이면 공용 계층이 상태 변화에 맞춰 한 건을 냄 */
  function withSms(send, fn) { return send ? fn() : PW.noSms ? PW.noSms(fn) : PW.noNotify ? PW.noNotify(fn) : fn(); }
  /* 상태 변화 없이 보내는 알림(문의 답변·화물 운송장 등) 한 건: 문구 틀이 있으면 공용 알림, 없으면 공용 문자. 알림 장부에 직접 넣지 않음 */
  function sendSms(o, code, text, vars) {
    try {
      const t = PW.sendNotice && PW.notifyTpl && PW.notifyTpl(code);
      if (t) { const r = PW.sendNotice(o.memberId, code, vars || {}, { orderId: o.id, by: ADM.ME, force: true }); if (r && r.id) return r; }
      if (PW.sendSms) return PW.sendSms([o.memberId], text, { by: ADM.ME, orderId: o.id });
    } catch (e) { console.error(e); }
    return null;
  }
  /* 비용 이름(아름 글자: 「국제 배송비용」) */
  const ctName = t => String(PW.CHARGE_TYPE[t] || t || '').replace(/^국제 배송비$/, '국제 배송비용');
  /* 고칠 수 있는 주문인지(공용 PW.canEdit). 안 되면 까닭을 알리고 false */
  function editable(o, what) { const r = PW.canEdit ? PW.canEdit(o, what, 'admin') : { ok: true }; if (!r.ok) ADM.toast(r.why || '수정할 수 없는 상태입니다', true); return r.ok; }
  /* 국내 운송장번호 겹침 검사. 공용 검사(PW.checkKrNo)가 있으면 그 결과를 그대로, 없으면 여기서 모든 주문의 대표·서브·화물 운송장과 견줌.
     mine: 이 주문에 함께 저장할 다른 번호들(대표·서브·화물). 돌려주는 값 = 까닭 글(겹치지 않으면 빈 글) */
  function krDup(orderId, no, mine, kind) {
    const n = PW.norm(no); if (!n) return '';
    if ((mine || []).some(x => PW.norm(x) === n)) return '같은 운송장번호를 두 번 넣었습니다 (' + no + ')';
    const chk = PW.checkKrNo || PW.checkKrTracking;
    if (chk) { const r = chk(orderId, no, kind || 'main'); return r && r.ok === false ? r.why || '쓸 수 없는 운송장번호입니다' : ''; }
    if (PW.krTrackingUsed) { const used = PW.krTrackingUsed(no, orderId); return used ? '다른 주문(' + used + ')에 이미 있는 운송장번호입니다 (' + no + ')' : ''; }   // 공용 검사: 모든 주문의 대표·서브·화물 번호
    for (const x of PW.db.orders) {
      if (x.id === orderId) continue;
      const hit = x.krTracking && PW.norm(x.krTracking) === n ? '대표 운송장' : (x.subTrackings || []).some(v => PW.norm(v) === n) ? '서브 운송장' : (x.cargoTrackings || []).some(v => PW.norm(v) === n) ? '화물 운송장' : '';
      if (hit) return '다른 주문(' + x.id + ')의 ' + hit + '번호와 같습니다 (' + no + ')';
    }
    return '';
  }
  /* ---- 날짜 칸(아름 팝업의 달력): 읽기 전용 글 칸 + 빨간 × 지우기, 누르면 아래로 달력(◀ 월 선택 · 연 선택 ▶ · Su~Sa · 오늘 노란 칸). 값 꼴은 2026-12-03 ---- */
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const p2 = n => (n < 10 ? '0' + n : '' + n), ymd = (y, m, d) => y + '-' + p2(m + 1) + '-' + p2(d);
  const dateHtml = (attr, val, ph, cls) => `<span class="op-date"><input type="text" ${attr} data-cal readonly class="${cls || ''}" placeholder="${esc(ph)}" value="${esc(val || '')}" aria-label="${esc(ph)}" autocomplete="off"><button type="button" class="op-x" data-calx title="${esc(ph)} 지우기" aria-label="${esc(ph)} 지우기">×</button></span>`;
  function bindDates(root) {
    $$('.op-date', root).forEach(box => {
      const inp = $('[data-cal]', box); if (!inp || box.dataset.on) return; box.dataset.on = '1';
      let view = null;
      const close = () => { const c = $('.op-cal', box); if (c) c.remove(); document.removeEventListener('mousedown', out, true); };
      const out = ev => { if (!box.contains(ev.target)) close(); };
      const set = v => { inp.value = v; inp.dispatchEvent(new Event('change', { bubbles: true })); };
      function draw() {
        const y = view.getFullYear(), m = view.getMonth(), first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate(), today = PW.today(), ys = [];
        for (let k = y - 10; k <= y + 10; k++) ys.push(k);
        let cells = ''; for (let i = 0; i < first; i++) cells += '<td></td>';
        for (let d = 1; d <= days; d++) { const v = ymd(y, m, d); cells += `<td><button type="button" data-day="${v}" class="${v === today ? 'is-today' : ''}${v === inp.value ? ' is-on' : ''}">${d}</button></td>`; if ((first + d) % 7 === 0 && d < days) cells += '</tr><tr>'; }
        let c = $('.op-cal', box); if (!c) { c = document.createElement('div'); c.className = 'op-cal'; box.appendChild(c); }
        c.innerHTML = `<div class="op-cal__h"><button type="button" data-mv="-1" aria-label="이전 달">◀</button><select data-cm aria-label="월 선택">${MON.map((n, i) => `<option value="${i}" ${i === m ? 'selected' : ''}>${n}</option>`).join('')}</select><select data-cy aria-label="연 선택">${ys.map(k => `<option ${k === y ? 'selected' : ''}>${k}</option>`).join('')}</select><button type="button" data-mv="1" aria-label="다음 달">▶</button></div>
          <table><tr>${['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(w => `<th>${w}</th>`).join('')}</tr><tr>${cells}</tr></table>`;
        $$('[data-mv]', c).forEach(b => (b.onclick = () => { view = new Date(y, m + +b.dataset.mv, 1); draw(); }));
        $('[data-cm]', c).onchange = ev => { view = new Date(y, +ev.target.value, 1); draw(); };
        $('[data-cy]', c).onchange = ev => { view = new Date(+ev.target.value, m, 1); draw(); };
        $$('[data-day]', c).forEach(b => (b.onclick = () => { set(b.dataset.day); close(); }));
      }
      const open = () => { if ($('.op-cal', box)) return; const v = realDate(inp.value) ? inp.value : PW.today(); view = new Date(+v.slice(0, 4), +v.slice(5, 7) - 1, 1); draw(); document.addEventListener('mousedown', out, true); };
      inp.addEventListener('click', open);
      inp.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === 'ArrowDown') { ev.preventDefault(); open(); } else if (ev.key === 'Escape') close(); });
      $('[data-calx]', box).onclick = () => { set(''); close(); };
    });
  }
  /* ---- 글 편집기(아름 주문문의의 편집기 자리): 바깥 프로그램 없이 굵게·밑줄·기울임·취소선·글자색·배경색·정렬·링크 + [사진]. 저장할 글은 PW.safeHtml 로 걸러 씀 ---- */
  const cleanHtml = h => { const s = PW.safeHtml ? PW.safeHtml(h) : esc(String(h || '').replace(/<[^>]*>/g, '')); return s.replace(/<\/?(?:form|input|button|select|textarea|meta|link|base|svg|math)\b[^>]*>/gi, ''); };
  const editorHtml = () => `<div class="op-ed" data-ed>
      <div class="op-ed__bar op-noprint" role="toolbar" aria-label="글 편집 도구">
        <select data-edsize title="글자 크기" aria-label="글자 크기"><option value="2">9pt</option><option value="3">10pt</option><option value="4">12pt</option><option value="5">14pt</option><option value="6">18pt</option></select>
        <button type="button" data-edcmd="bold" title="굵게"><b>가</b></button><button type="button" data-edcmd="underline" title="밑줄"><u>가</u></button><button type="button" data-edcmd="italic" title="기울임"><i>가</i></button><button type="button" data-edcmd="strikeThrough" title="취소선"><s>가</s></button>
        <label class="op-ed__color" title="글자색">가<input type="color" data-edcolor="foreColor" value="#e60012" aria-label="글자색"></label><label class="op-ed__color op-ed__bg" title="배경색">가<input type="color" data-edcolor="hiliteColor" value="#fff200" aria-label="배경색"></label>
        <button type="button" data-edcmd="justifyLeft" title="왼쪽 정렬">좌</button><button type="button" data-edcmd="justifyCenter" title="가운데 정렬">중</button><button type="button" data-edcmd="justifyRight" title="오른쪽 정렬">우</button>
        <button type="button" data-edlink title="링크 넣기">링크</button><button type="button" data-edcmd="removeFormat" title="꾸밈 지우기">지움</button>
        <label class="op-ed__photo" title="사진 넣기">사진<input type="file" accept="image/*" data-edphoto hidden></label>
      </div>
      <div class="op-ed__area" data-edarea contenteditable="true" role="textbox" aria-multiline="true" aria-label="문의 답변 내용" data-ph="문의 답변을 입력해 주십시오"></div>
    </div>`;
  /* 편집기 묶기 → { el, text(): 꾸밈 뺀 글, html(): 걸러 낸 글, rich(): 꾸밈·사진이 있는지, clear(), set(html) } */
  function bindEditor(root, onInput) {
    const box = $('[data-ed]', root), area = $('[data-edarea]', box);
    const cmd = (c, v) => { area.focus(); try { document.execCommand(c, false, v); } catch (err) { console.error(err); } if (onInput) onInput(); };
    $$('[data-edcmd]', box).forEach(b => { b.onmousedown = ev => ev.preventDefault(); b.onclick = () => cmd(b.dataset.edcmd); });
    $$('[data-edcolor]', box).forEach(c => (c.oninput = () => cmd(c.dataset.edcolor, c.value)));
    $('[data-edsize]', box).onchange = ev => cmd('fontSize', ev.target.value);
    $('[data-edlink]', box).onmousedown = ev => ev.preventDefault();
    $('[data-edlink]', box).onclick = () => { const u = (prompt('링크 주소를 입력하십시오', 'https://') || '').trim(); if (!u || u === 'https://') return; if (!/^(https?:\/\/|mailto:|tel:)/i.test(u)) return ADM.toast('링크 주소는 http:// 또는 https:// 로 시작해야 합니다', true); const sel = window.getSelection(); if (sel && !sel.isCollapsed && area.contains(sel.anchorNode)) cmd('createLink', u); else cmd('insertHTML', `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a>`); };
    $('[data-edphoto]', box).onchange = ev => { const f = ev.target.files[0]; ev.target.value = ''; if (!f || !/^image\//.test(f.type)) return; const rd = new FileReader(); rd.onload = () => { const im = new Image(); im.onload = () => { const k = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); cmd('insertHTML', `<img src="${c.toDataURL('image/jpeg', 0.8)}" alt="첨부 사진">`); }; im.onerror = () => ADM.toast('사진을 읽지 못했습니다', true); im.src = rd.result; }; rd.readAsDataURL(f); };
    area.addEventListener('paste', ev => { const t = ev.clipboardData; if (!t) return; ev.preventDefault(); cmd('insertText', t.getData('text/plain')); });   // 붙여 넣는 글은 꾸밈 없이
    area.addEventListener('input', () => { if (onInput) onInput(); });
    const text = () => String(area.innerText || '').replace(/ /g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    return { el: area, text: text, html: () => cleanHtml(area.innerHTML), rich: () => /<(b|i|u|s|strong|em|strike|font|a|img)\b|style=/i.test(area.innerHTML), hasImg: () => /<img\b/i.test(area.innerHTML), clear: () => { area.innerHTML = ''; }, set: h => { area.innerHTML = cleanHtml(h || ''); } };
  }
  const realDate = v => { if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false; const d = new Date(v + 'T00:00:00'); return !isNaN(d) && d.getFullYear() === +v.slice(0, 4) && d.getMonth() + 1 === +v.slice(5, 7) && d.getDate() === +v.slice(8, 10); };

  /* ---- 엑셀(.xlsx) 읽기·쓰기: 아름처럼 엑셀 파일로 올리고 샘플도 엑셀로 내려받음(바깥 프로그램 없이 브라우저만으로) ---- */
  const CRC = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = t[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }; })();
  const xmlEsc = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const colName = i => { let n = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) n = String.fromCharCode(65 + (i - 1) % 26) + n; return n; };
  function xlsxBlob(rows) {
    const enc = new TextEncoder(), X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const files = [['[Content_Types].xml', X + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
      ['_rels/.rels', X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', X + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
      ['xl/worksheets/sheet1.xml', X + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + rows.map((r, i) => `<row r="${i + 1}">` + r.map((v, j) => `<c r="${colName(j)}${i + 1}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`).join('') + '</row>').join('') + '</sheetData></worksheet>']];
    const parts = [], cen = []; let off = 0;
    const u16 = n => [n & 255, (n >> 8) & 255], u32 = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
    files.forEach(f => {
      const name = enc.encode(f[0]), data = enc.encode(f[1]), crc = CRC(data);
      const head = [].concat(u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0));
      parts.push(new Uint8Array([0x50, 0x4B, 3, 4].concat(head)), name, data);
      cen.push(new Uint8Array([0x50, 0x4B, 1, 2].concat(u16(20), head, u16(0), u16(0), u16(0), u32(0), u32(off))), name);
      off += 30 + name.length + data.length;
    });
    const cl = cen.reduce((a, b) => a + b.length, 0);
    return new Blob(parts.concat(cen, [new Uint8Array([0x50, 0x4B, 5, 6].concat(u16(0), u16(0), u16(files.length), u16(files.length), u32(cl), u32(off), u16(0)))]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  function saveBlob(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  async function xlsxRows(buf) {
    const b = new Uint8Array(buf), dv = new DataView(buf), dec = new TextDecoder(), files = {};
    let e = b.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('엑셀(.xlsx) 파일이 아닙니다');
    let p = dv.getUint32(e + 16, true); const n = dv.getUint16(e + 10, true);
    for (let i = 0; i < n; i++) {
      const meth = dv.getUint16(p + 10, true), cs = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      const name = dec.decode(b.subarray(p + 46, p + 46 + nl)); p += 46 + nl + el + cl;
      if (!/^xl\/(sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(name)) continue;
      const ds = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), raw = b.subarray(ds, ds + cs);
      files[name] = meth === 0 ? dec.decode(raw) : await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    }
    const un = t => String(t).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d)).replace(/&amp;/g, '&');
    const texts = x => (x.match(/<t[ >][\s\S]*?<\/t>/g) || []).map(t => un(t.replace(/<[^>]+>/g, ''))).join('');
    const sst = ((files['xl/sharedStrings.xml'] || '').match(/<si>[\s\S]*?<\/si>|<si\/>/g) || []).map(si => texts(si.replace(/<rPh[\s\S]*?<\/rPh>/g, '')));
    const sheet = files[Object.keys(files).filter(k => /sheet\d+\.xml$/.test(k)).sort()[0]] || '';
    return (sheet.match(/<row[^>]*>[\s\S]*?<\/row>/g) || []).map(r => {
      const out = [];
      (r.match(/<c [^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []).forEach(c => {
        const ref = (c.match(/ r="([A-Z]+)\d+"/) || [])[1] || '', ty = (c.match(/ t="(\w+)"/) || [])[1] || '';
        let ci = 0; for (const ch of ref) ci = ci * 26 + ch.charCodeAt(0) - 64; ci = ref ? ci - 1 : out.length;
        const v = (c.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
        const val = ty === 's' ? sst[+v] || '' : ty === 'inlineStr' ? texts(c) : v == null ? '' : un(v);
        while (out.length < ci) out.push(''); out[ci] = String(val).trim();
      });
      return out;
    }).filter(r => r.some(Boolean));
  }
  /* 아름 「주문번호 : X」 머리 표 (묶음·나눔·주문문의 공통) */
  const BH = '<td>신청구분<br>출고여부</td><td>배송센터<br>운송방식</td><td>수취인</td><td>트래킹수<br>입고수</td><td>수량<br>총액</td><td>랙번호</td><td>입고상태<br>진행상태</td><td>일자</td>';
  const bundleCells = (o, kind) => `<td><span class="muted bold">${esc(TYPE(o))}</span><br><b class="red">${o.autoPay ? '자동결제' : '수동결제'}</b></td>
    <td><b>${esc(cname(o.centerId))}</b><br><b>${esc(method(o))}</b></td><td><span data-noi18n>${esc((o.receiver || {}).nameKo || '')}</span>${kind ? `<br>(${(o.receiver || {}).kind === 'biz' ? '사업자' : '개인'})` : ''}</td>
    <td><b>${o.items.filter(i => i.tracking).length}</b><br><b>${PW.arrived(o)}</b></td><td><b class="red">${num(qtySum(o))} / ${yuan(amtSum(o))}</b><br>${sub$(amtSum(o))}</td><td>${esc(o.rack || '')}</td>
    <td>${esc(wareState(o))}<br><b>${esc(PW.STATUS(o.status))}</b></td><td>${esc(o.created)}<br>${esc(o.updated)}</td>`;
  const baseHead = o => `<table class="list op-base"><tr><td colspan="8" class="op-big">주문번호 : ${esc(o.id)}</td></tr><tr class="op-sub">${BH}</tr><tr>${bundleCells(o)}</tr></table>`;
  function bindCommon(body, o) {
    $$('[data-photo]', body).forEach(b => (b.onclick = () => P.photo(b.dataset.photo)));
    const ms = $('[data-memo-save]', body);
    if (ms) ms.onclick = () => { const v = $('[data-memo]', body).value.trim(); if (!v) return ADM.toast('메모를 입력하십시오.', true); if (PW.setAdminMemo) PW.setAdminMemo(o.id, v, ADM.ME); else { o.adminMemo = v; PW._.log(o, ADM.ME, '관리자메모 : ' + (v || '(지움)')); PW.save(); } ADM.toast('관리자 메모를 저장했습니다'); };
  }
  const memoRow = (o, span) => `<tr><th>관리자 메모</th><td colspan="${span}" class="l"><div class="op-row"><input type="text" data-memo value="${esc(o.adminMemo || '')}" style="flex:1"><button class="btn fill" data-memo-save>저장</button></div></td></tr>`;
  const photoBtn = it => { if (!it.tracking) return ''; const n = PW.db.packages.filter(p => PW.norm(p.tracking) === PW.norm(it.tracking)).reduce((s, p) => s + (p.photos || []).length, 0) + (it.photos || []).length; return `<button class="btn" data-photo="${esc(it.tracking)}">실사보기${n ? ' ' + n : ''}</button>`; };

  /* 바코드(Code 39) 그림 */
  const C39 = { 0: 'nnnwwnwnn', 1: 'wnnwnnnnw', 2: 'nnwwnnnnw', 3: 'wnwwnnnnn', 4: 'nnnwwnnnw', 5: 'wnnwwnnnn', 6: 'nnwwwnnnn', 7: 'nnnwnnwnw', 8: 'wnnwnnwnn', 9: 'nnwwnnwnn',
    A: 'wnnnnwnnw', B: 'nnwnnwnnw', C: 'wnwnnwnnn', D: 'nnnnwwnnw', E: 'wnnnwwnnn', F: 'nnwnwwnnn', G: 'nnnnnwwnw', H: 'wnnnnwwnn', I: 'nnwnnwwnn', J: 'nnnnwwwnn', K: 'wnnnnnnww', L: 'nnwnnnnww', M: 'wnwnnnnwn',
    N: 'nnnnwnnww', O: 'wnnnwnnwn', P: 'nnwnwnnwn', Q: 'nnnnnnwww', R: 'wnnnnnwwn', S: 'nnwnnnwwn', T: 'nnnnwnwwn', U: 'wwnnnnnnw', V: 'nwwnnnnnw', W: 'wwwnnnnnn', X: 'nwnnwnnnw', Y: 'wwnnwnnnn', Z: 'nwwnwnnnn',
    '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '*': 'nwnnwnwnn' };
  function barcode(text, h) {
    const s = '*' + String(text || '').toUpperCase().replace(/[^0-9A-Z\-. ]/g, '') + '*'; let x = 0, bars = '';
    s.split('').forEach(ch => { (C39[ch] || C39['-']).split('').forEach((e, i) => { const w = e === 'w' ? 3 : 1; if (i % 2 === 0) bars += `<rect x="${x}" y="0" width="${w}" height="${h || 44}"/>`; x += w; }); x += 1; });
    return `<svg class="op-bar" viewBox="0 0 ${x} ${h || 44}" width="${Math.min(x * 1.1, 300)}" height="${h || 44}" preserveAspectRatio="none" aria-label="바코드 ${esc(text)}">${bars}</svg>`;
  }
  function addDays(str, d, hh) { const t = new Date(String(str).replace(' ', 'T')); t.setDate(t.getDate() + d); if (hh != null) t.setHours(hh, 10, 0, 0); const p = n => (n < 10 ? '0' + n : n); return t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate()) + ' ' + p(t.getHours()) + ':' + p(t.getMinutes()); }
  /* 체크 + 금액 칸 한 쌍(아름 부가서비스 줄). cur: 'W' 원 / 'Y' 위안 */
  const feeCell = (code, name, cur, val, def, on, lock) => `<th><label class="op-chk"><input type="checkbox" data-f="${esc(code)}" ${on ? 'checked' : ''} ${lock ? 'disabled' : ''}> ${esc(name)}</label></th>
    <td class="l">${cur === 'Y' ? '¥' : '₩'} <input type="number" min="0" step="${cur === 'Y' ? '0.01' : '1'}" class="op-m" data-fa="${esc(code)}" value="${esc(val)}" ${on && !lock ? '' : 'disabled'}> <span class="op-def">(기본금액 : ${cur === 'Y' ? '¥' : '₩'}${esc(def)})</span></td>`;
  const pairRows = cells => { let h = ''; for (let i = 0; i < cells.length; i += 2) h += `<tr>${cells[i]}${cells[i + 1] || '<td colspan="2"></td>'}</tr>`; return h; };

  /* ================= 4-1. 배송비용 (다중 배송비 무게측정) ================= */
  /* 아름 OrderChargeMulti_W: 입고완료 주문만 · 이미 배송비용이 있으면 "리셋 후 다시 측정" · 결제건이 있으면 "결제취소 후 다시" · 적용무게는 자동으로 고르되 손으로도 고름 */
  /* 아름 배송비용·부가서비스 팝업의 항목 순서. 여기에 없는 우리 항목은 뒤로 (기본검수 = 아름 일반검수 자리) */
  const ARUM_SVC = ['일반검수', '정밀검수', '박스성형', '포장보완', '멀티박스', '신발박스 제거', '의류박스 제거', '영수증 및 라벨 제거', '통관수수료', '간이통관', '간이통관(본인선택)', '사업자통관', '도서산간[지역별상이]'];
  const svcRank = a => { const k = ARUM_SVC.indexOf(a.code === 'MULTIBOX' ? '멀티박스' : a.name === '기본검수' ? '일반검수' : a.name === '포장보완 요청' ? '포장보완' : a.name); return k < 0 ? 99 : k; };
  const SHIP_OK = ['IN_PROG', 'IN_DONE', 'PACK', 'ERR_IGN'];
  const MSG_OLD = '이미 배송비용 책정된 주문 건 입니다. 배송비용 리셋 후 다시 측정하시기 바랍니다.', MSG_PAID = '결제건이 있어 비용을 저장할 수 없습니다. 입금대기중 또는 결제완료 건은 결제취소 후 다시 하십시오.';
  P.shipCharge = function (id) {
    const o = need(id); if (!o) return;
    const body = pop('다중 배송비 무게측정', 1100), m = mem(o);
    const old = o.charges.filter(c => c.type === 'SHIP' && c.state === 'WAIT')[0];
    const paid = PW.shipChargeBlock ? PW.shipChargeBlock(o) : (o.charges.some(c => c.type === 'SHIP' && c.state === 'PAID') ? '이미 결제된 배송비가 있습니다. 결제 취소 뒤 다시 청구하십시오' : '');
    const okState = SHIP_OK.indexOf(o.status) >= 0 || ((old || paid) && ['PAY_WAIT', 'PAID'].indexOf(o.status) >= 0);
    const addons = PW.db.settings.addons, mbPrice = (PW.addon('MULTIBOX') || {}).price || 0;
    const cod0 = r2(o.items.reduce((s, i) => s + (+i.cod || 0), 0));
    const blank = () => ({ w: '0.0', l: '0.0', wd: '0.0', h: '0.0', add: 0, auto: true });
    // 처음 값: 이미 책정한 비용이 있으면 그 값(보기용), 없으면 회원이 신청서에서 고른 부가서비스(아름: 사전 체크)
    const pick = {}; let boxes = [blank()], mbManual = false, applyManual = '';
    if (old || paid) {
      const src = old || o.charges.filter(c => c.type === 'SHIP')[0];
      (src.lines || []).forEach(l => { if (l.code && l.code !== 'ETC') pick[l.code] = { qty: l.qty, amount: l.amount }; else if (l.code === 'ETC') { const a = addons.filter(x => x.name === l.name)[0]; if (a) pick[a.code] = { qty: 1, amount: l.amount }; } });
      if (o.boxes && o.boxes.length) boxes = o.boxes.map(b => ({ w: b.w || '0.0', l: b.l || '0.0', wd: b.wd || '0.0', h: b.h || '0.0', add: b.add || 0, auto: false }));
    } else (o.addons || []).forEach(a => { const d = PW.addon(a.code); if (d && a.code !== 'MULTIBOX') { const q = d.perQty ? Math.max(1, +a.qty || 1) : 1; pick[a.code] = { qty: q, amount: d.price * q }; } });
    /* 7차 g2 A3: 포장작업에서 박스를 나눠 담았으면 그 박스 수·무게·치수로 시작(청구 전만) */
    if (!(old || paid) && o.packing && (o.packing.boxes || []).length) boxes = o.packing.boxes.map(b => ({ w: b.w || '0.0', l: b.l || '0.0', wd: b.wd || '0.0', h: b.h || '0.0', add: 0, auto: true }));
    const shown = addons.map((a, i) => [svcRank(a), i, a]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(x => x[2]);   // 아름 팝업의 순서 먼저, 우리 항목은 뒤(자료 순서는 그대로)
    const cells = shown.map(a => { const p = pick[a.code], mb = a.code === 'MULTIBOX'; return feeCell(a.code, a.name + (a.perQty && !mb && p && p.qty > 1 ? ' × ' + p.qty : ''), 'W', p ? p.amount : a.price, a.price, !!p); });
    cells.splice(shown.filter(a => svcRank(a) < 99).length, 0, feeCell('_COD', '착불비', 'Y', cod0, 0, cod0 > 0));
    const rt = PW.rateTable ? PW.rateTable(o.centerId, o.methodId, m.grade) : null, unit = (PW.METHODS[o.methodId] || {}).unit || 'kg';
    const tiers = rt && rt.rows && rt.rows.length ? rt.rows.map(r => [r.w, r.amount]) : (() => { const r = PW.rate(o.centerId, o.methodId) || { base: 0, per: 0, min: 0.5, step: 0.5 }, out = []; for (let x = r.min, n = 0; n < 600 && x <= (r.max || (o.methodId === 'LCL' ? 3 : 300)) + 1e-9; x += r.step, n++) { const w = r2(x); out.push([w, PW.rateAmount ? PW.rateAmount(r, w) : Math.round(r.base + r.per * w)]); } return out; })();   // 구간 요율(r.tiers)은 공용 PW.rateAmount 가 셈
    const tierAmt = w => { const t = tiers.filter(x => +x[0] === +w)[0]; return t ? t[1] : null; };
    const boxMax = Math.max(20, boxes.length);
    body.innerHTML = `
      ${okState ? '' : `<p class="op-warn">${esc(PW.STATUS(o.status))} 주문입니다. 배송비용은 입고처리중·입고완료 주문에만 넣을 수 있습니다.</p>`}
      ${PW.boxOverText && PW.boxOverText(o) ? `<p class="op-warn" data-boxover>${esc(PW.boxOverText(o))}</p>` : ''}
      ${paid ? `<p class="op-warn">${esc(MSG_PAID)}<br>${esc(paid)} — 아래 [비용 리셋]에서 결제를 취소한 뒤 다시 측정합니다.</p>` : old ? `<p class="op-warn">${esc(MSG_OLD)} (지금 책정 금액 ${won(old.amount)} · 미입금)</p>` : ''}
      ${sec('주문정보')}
      <table class="form op-info">
        <tr><th>전체 주문번호</th><td colspan="3">${esc([o.id].concat(o.prevOrderIds || []).join(', '))}</td></tr>
        <tr><th>대표 주문번호 / 회원명</th><td class="op-big">${esc(o.id)} / <span data-noi18n>${esc(m.name)}</span>( ${esc(m.box)} )</td><th>센터</th><td>${centerLine(o)}</td></tr>
        <tr><th>트래킹 수</th><td class="op-big">${o.items.filter(i => i.tracking).length} 개</td><th>수취인</th><td class="op-big">${esc((o.receiver || {}).nameKo || '')}</td></tr>
        <tr><th>총 수량 / 총금액</th><td colspan="3" class="op-big">${num(qtySum(o))} 개 / ${yuan(amtSum(o))} <small>${sub$(amtSum(o))}</small></td></tr>
      </table>
      ${sec('부가서비스')}
      <table class="form op-addon">${pairRows(cells)}
        <tr><th>부가서비스 총액</th><td colspan="3" class="l">₩ <b data-o="addon">0</b></td></tr>
        <tr><th>박스 수</th><td colspan="3" class="l"><select data-boxn>${ADM.opts(Array.from({ length: boxMax }, (_, i) => i + 1), boxes.length)}</select> Box</td></tr>
      </table>
      <div data-boxes></div>
      ${sec('배송비용')}
      <table class="form"><tr><th>적용무게 (배송비)</th><td class="l"><select data-apply><option value="">= 선택</option>${tiers.map(t => `<option value="${t[0]}">${t[0]} ${unit} ( ${won(t[1])} )</option>`).join('')}</select></td><th>총금액</th><td class="l">₩ <input type="text" class="op-m op-must" data-o="total" readonly value="0"></td></tr></table>
      <p class="red bold" data-over></p>
      ${o.dest && o.dest.type && o.dest.type !== 'HOME' && PW.DOMESTIC ? `<table class="form" data-domrow><tr><th>국내 배송 방식</th><td class="l"><select data-dom><option value="">= 선택</option>${Object.keys(PW.DOMESTIC).map(c => `<option value="${c}" ${o.dest.domestic === c ? 'selected' : ''}>${esc(PW.domesticLabel(c))}</option>`).join('')}</select> <span class="muted">${esc(PW.DEST[o.dest.type] || '')} ${esc(o.dest.centerName || '')}</span> <button class="btn" data-docs>${o.dest.type === 'ROCKET' ? '쿠팡' : '직출고'} 문서</button></td></tr></table><p class="red bold" data-boxlimit></p>` : ''}
      ${FOOT('저 장', sms())}
      ${old || paid ? '<p class="note op-noprint">다시 측정하려면 먼저 <button class="btn red" data-reset>비용 리셋</button> 을 누릅니다. 리셋하면 주문이 입고완료로 돌아가고, 결제된 돈은 회원 예치금으로 돌려줍니다.</p>' : ''}`;

    const boxHtml = (b, i) => `<div class="op-sec">박스 무게정보 - #${i + 1} <button class="btn fill" data-copy="${i}">복사</button></div>
      <table class="form op-box" data-box="${i}">
        <tr><th>중량</th><td class="l"><input type="number" step="0.1" min="0" data-b="w" value="${esc(b.w)}"> kg</td><th>CBM</th><td class="l"><input data-ob="cbm" readonly tabindex="-1"></td><th>CJ할증료</th><td class="l">₩ <input type="number" min="0" data-b="add" value="${esc(b.add)}"></td></tr>
        <tr><th>부피무게</th><td colspan="5" class="l"><div class="op-row">가로(cm) <input type="number" step="0.1" min="0" data-b="l" value="${esc(b.l)}"> x 길이 <input type="number" step="0.1" min="0" data-b="wd" value="${esc(b.wd)}"> x 높이 <input type="number" step="0.1" min="0" data-b="h" value="${esc(b.h)}"> = 부피무게(kg) <input data-ob="vol" readonly tabindex="-1"> 부피합(cm) <input data-ob="vsum" readonly tabindex="-1"> cm</div></td></tr>
      </table>`;
    const pos = v => Math.max(0, +v || 0);   // 음수는 계산에 넣지 않음(저장 때는 거부)
    function drawBoxes() {
      $('[data-boxes]', body).innerHTML = boxes.map(boxHtml).join('');
      $$('[data-b]', body).forEach(inp => { inp.onfocus = () => inp.select(); inp.oninput = () => { const b = boxes[+inp.closest('[data-box]').dataset.box]; b[inp.dataset.b] = inp.value; if (inp.dataset.b === 'add') b.auto = false; inp.classList.toggle('op-bad', +inp.value < 0); calc(); }; });
      $$('[data-copy]', body).forEach(btn => (btn.onclick = () => { const i = +btn.dataset.copy; if (i) boxes[i] = Object.assign({}, boxes[i - 1]); else boxes = boxes.map(() => Object.assign({}, boxes[0])); drawBoxes(); }));
      calc();
    }
    const codNow = () => { const c = $('[data-f="_COD"]', body); return c && c.checked ? r2(pos($('[data-fa="_COD"]', body).value)) : 0; };
    function collect() {
      const ad = [], ex = [];
      addons.forEach(a => {
        if (a.code === 'MULTIBOX') return; const c = $(`[data-f="${a.code}"]`, body); if (!c.checked) return;
        const q = pick[a.code] && a.perQty ? Math.max(1, +pick[a.code].qty || 1) : 1, amt = Math.round(pos($(`[data-fa="${a.code}"]`, body).value));
        if (amt === a.price * q) ad.push({ code: a.code, qty: q }); else ex.push({ name: a.name, amount: amt });   // 금액을 고쳐 넣으면 그 금액 그대로 한 줄
      });
      // 멀티박스: 박스 수로 자동(기본금액 × (박스 수 - 1)). 체크를 풀거나 금액을 고치면 그 차이를 조정 줄로 넘겨 저장 뒤 멀티박스 줄에 합침
      const mbC = $('[data-f="MULTIBOX"]', body);
      if (mbC) { const auto = boxes.length > 1 ? mbPrice * (boxes.length - 1) : 0, want = mbC.checked ? Math.round(pos($('[data-fa="MULTIBOX"]', body).value)) : 0; if (want !== auto) ex.push({ name: ADJ_MB, amount: want - auto }); }
      // CJ할증료: 택배 추가비용 표(설정)가 있으면 박스 크기로 미리 채우고, 손으로 고치면 그 값
      boxes.forEach(b => { if (b.auto && PW.parcelExtra) { const f = PW.parcelExtra({ w: pos(b.w), l: pos(b.l), wd: pos(b.wd), h: pos(b.h) }).fee || 0; b.add = f || 0; } });
      const bx = boxes.map(b => ({ w: pos(b.w), l: pos(b.l), wd: pos(b.wd), h: pos(b.h), add: Math.round(pos(b.add)) }));
      let addSum = 0; bx.forEach((b, i) => { if (b.add > 0) { addSum += b.add; ex.push({ name: '택배 추가비용(CJ할증료) #' + (i + 1), amount: b.add }); } });
      if (!addSum && PW.parcelExtra && bx.some(b => PW.parcelExtra(b).fee > 0)) ex.push({ name: '택배 추가비용 면제', amount: 0 });
      // 도서산간(설정의 우편번호 표)·착불비: 저장 때 공용 계층이 붙이는 줄을 화면 합계에도 같이 셈
      const view = ex.slice(), cod = codNow();
      if (PW.islandFee) { const isl = PW.islandFee((o.receiver || {}).zip); if (isl && !ad.some(a => a.code === 'ISLAND') && !ex.some(e => String(e.name).indexOf('도서산간') === 0)) view.push({ name: '도서산간 배송비 (' + isl.region + ')', amount: isl.fee }); }
      if (cod > 0) view.push({ name: '현지 착불비 ¥' + cod, amount: Math.round(cod * fx()) });
      return { boxes: bx, addons: ad, extras: ex, view: view, cod: cod };
    }
    function calc() {
      const q = collect(), c = PW.calcFee({ centerId: o.centerId, methodId: o.methodId, memberId: o.memberId, boxes: q.boxes, addons: q.addons, extras: q.view });
      $$('[data-box]', body).forEach((t, i) => { const b = q.boxes[i]; $('[data-ob="cbm"]', t).value = PW.cbm(b).toFixed(3); $('[data-ob="vol"]', t).value = (Math.round(PW.volWeight(b) * 100) / 100).toFixed(2); $('[data-ob="vsum"]', t).value = r2(b.l + b.wd + b.h); const ad = $('[data-b="add"]', t); if (boxes[i].auto && document.activeElement !== ad) ad.value = boxes[i].add; });
      const mb = $('[data-f="MULTIBOX"]', body);
      if (mb && !mbManual) { mb.checked = boxes.length > 1; const a = $('[data-fa="MULTIBOX"]', body); a.value = boxes.length > 1 ? mbPrice * (boxes.length - 1) : mbPrice; a.disabled = !mb.checked; }
      $('[data-o="addon"]', body).textContent = num(c.addonSum + c.extraSum);
      const sel = $('[data-apply]', body);
      if (c.applyW > 0 && !$$('option', sel).some(x => x.value !== '' && +x.value === c.applyW)) sel.insertAdjacentHTML('beforeend', `<option value="${c.applyW}">${c.applyW} ${c.unit} ( ${won(c.ship)} )</option>`);
      const auto = c.applyW > 0 ? String(($$('option', sel).filter(x => x.value !== '' && +x.value === c.applyW)[0] || {}).value || '') : '';
      sel.dataset.auto = auto;
      // 손으로 고른 적용무게가 있으면 그 요금으로(자동 값과의 차이를 조정 줄로 넘겨 저장 뒤 배송비용에 합침)
      let shipAdj = 0, applyW = c.applyW;
      if (applyManual !== '' && tierAmt(applyManual) != null && +applyManual !== c.applyW) { shipAdj = tierAmt(applyManual) - c.ship; applyW = +applyManual; sel.value = applyManual; } else { applyManual = ''; sel.value = auto; }
      $('[data-o="total"]', body).value = c.total + shipAdj;
      const ov = $('[data-over]', body); if (ov) ov.textContent = c.over && !shipAdj ? '요율표 범위(' + c.max + ' ' + c.unit + ')를 넘는 무게입니다. 금액을 확인해 주십시오.' : '';
      const bl = $('[data-boxlimit]', body);   // 박스 기준(국내 배송 방식별): 직접 보내기 택배 2500mm·30kg 미만 / 밀크런 택배 1600mm·20kg 미만
      if (bl && PW.checkBoxLimit) { const lim = PW.checkBoxLimit({ dest: Object.assign({}, o.dest, { domestic: $('[data-dom]', body).value }) }, q.boxes); bl.textContent = lim.ok ? (lim.undecided && lim.why ? lim.why : '') : '박스 기준 초과 (' + lim.name + ' : 세 변 합 ' + num(lim.limit.sum) + 'mm 미만 · ' + lim.limit.weight + 'kg 미만) — ' + lim.over.map(x => '#' + x.no + ' ' + x.why).join(' / ') + (lim.undecided && lim.why ? ' · ' + lim.why : ''); bl.dataset.over = lim.ok ? '' : '1'; }
      return { q: q, c: c, total: c.total + shipAdj, shipAdj: shipAdj, applyW: applyW };
    }
    $$('[data-f]', body).forEach(c => (c.onchange = () => {
      const code = c.dataset.f, amt = $(`[data-fa="${code}"]`, body); amt.disabled = !c.checked;
      if (code === 'MULTIBOX') { mbManual = true; if (c.checked && !(+amt.value > 0)) amt.value = boxes.length > 1 ? mbPrice * (boxes.length - 1) : mbPrice; }
      else if (code === '_COD') { if (c.checked && !(+amt.value > 0)) amt.value = cod0; }
      else { const a = PW.addon(code); if (a && c.checked) amt.value = a.price * (pick[a.code] && a.perQty ? pick[a.code].qty : 1); }
      calc();
    }));
    $$('[data-fa]', body).forEach(x => (x.oninput = () => { if (x.dataset.fa === 'MULTIBOX') mbManual = true; x.classList.toggle('op-bad', +x.value < 0); calc(); }));
    $('[data-boxn]', body).onchange = e => { const n = +e.target.value; while (boxes.length < n) boxes.push(blank()); boxes.length = n; mbManual = false; drawBoxes(); };
    $('[data-apply]', body).onchange = e => { applyManual = e.target.value; calc(); };
    const domSel = $('[data-dom]', body);
    if (domSel) {
      domSel.onchange = () => { const r = PW.setDestInfo(id, { domestic: domSel.value }, ADM.ME); if (!r || r.ok === false) { ADM.toast((r && r.why) || '국내 배송 방식을 저장하지 못했습니다', true); domSel.value = (PW.order(id).dest || {}).domestic || ''; } else ADM.toast('국내 배송 방식 : ' + (PW.domesticLabel(domSel.value) || '선택 안 함')); calc(); };
      $('[data-docs]', body).onclick = () => P.coupangDocs(id);
    }
    const rs = $('[data-reset]', body);
    if (rs) rs.onclick = () => {
      const cur = PW.order(id), list = cur.charges.filter(c => c.type === 'SHIP'), pd = list.filter(c => c.state === 'PAID');
      if (!confirm(pd.length ? '결제된 배송비용 ' + won(pd.reduce((s, c) => s + c.amount, 0)) + ' 의 결제를 취소(예치금으로 돌려줌)하고 비용을 리셋하시겠습니까?' : '배송비용을 리셋하시겠습니까?')) return;
      const n = resetCharges(cur, list); if (!n) return;
      ADM.closeModal(body); ADM.toast('배송비용을 리셋했습니다 · ' + PW.STATUS(PW.order(id).status)); P.shipCharge(id);
    };
    $('[data-save]', body).onclick = () => {
      const r = calc(), cur = PW.order(id);
      if (cur.charges.some(c => c.type === 'SHIP' && c.state === 'PAID')) return ADM.toast(MSG_PAID, true);
      if (cur.charges.some(c => c.type === 'SHIP')) return ADM.toast(MSG_OLD, true);
      if (SHIP_OK.indexOf(cur.status) < 0) return ADM.toast(PW.STATUS(cur.status) + ' 주문입니다. 배송비용은 입고처리중·입고완료 주문에만 넣을 수 있습니다', true);
      if (boxes.some(b => ['w', 'l', 'wd', 'h', 'add'].some(k => +b[k] < 0)) || $$('[data-fa]', body).some(x => !x.disabled && +x.value < 0)) return ADM.toast('무게·크기·금액은 0 이상으로 입력해 주십시오', true);
      if (!(r.c.realW > 0)) return ADM.toast('실제무게를 입력하십시오', true);
      if (!(r.applyW > 0)) return ADM.toast(o.methodId === 'LCL' ? '가로·길이·높이를 입력해 주십시오(CBM 기준)' : '적용무게를 선택하십시오', true);
      const blim = $('[data-boxlimit]', body); if (blim && blim.dataset.over && !confirm(blim.textContent + '\n\n그래도 저장하시겠습니까?')) return;
      if (!confirm('배송비용을 저장하시겠습니까?')) return;
      // 착불비를 손으로 고쳤으면 주문의 착불비 기록을 그 값으로 맞춤(공용 계층이 이 값으로 착불비 줄을 붙임)
      const codBak = cur.items.map(it => it.cod), logN = (cur.log || []).length;
      if (r.q.cod !== cod0) { cur.items.forEach((it, i) => { it.cod = i ? 0 : r.q.cod; }); PW._.log(cur, ADM.ME, '착불비 수정 / ¥' + cod0 + ' → ¥' + r.q.cod); }
      let extras = r.q.extras.slice(); const req = { type: 'SHIP', boxes: r.q.boxes, addons: r.q.addons, actor: ADM.ME };
      if (r.shipAdj) req.applyW = r.applyW;   // 적용무게 직접 고름 → 공용이 그 무게로 계산
      const mbAdj = extras.filter(e => e.name === ADJ_MB)[0];
      if (mbAdj && r.q.boxes.length > 1) { req.multibox = mbPrice * (r.q.boxes.length - 1) + mbAdj.amount; extras = extras.filter(e => e !== mbAdj); }   // 멀티박스 금액 수정 → 공용이 그 금액으로
      req.extras = extras;
      const send = smsOn(body), special = extras.some(e => e.name === ADJ_W || e.name === ADJ_MB);
      // 조정 줄이 있으면(박스 1개에 멀티박스를 넣은 경우) 저장 뒤 금액 줄을 정리한 다음에 알림 한 건을 보냄
      const ch = special && send ? PW.noNotify(() => PW.addCharge(cur.id, req)) : withSms(send, () => PW.addCharge(cur.id, req));
      if (!ch || ch.ok === false) { cur.items.forEach((it, i) => { it.cod = codBak[i]; }); if (cur.log) cur.log.length = Math.min(cur.log.length, logN); }
      if (!ch || ch.ok === false) return ADM.toast(((ch && ch.why) || '저장하지 못했습니다') + (ch && ch.why && /이미 결제된 배송비/.test(ch.why) ? ' — [비용 리셋]으로 결제를 취소한 뒤 다시 측정해 주십시오' : ''), true);
      if (special) {
        tidyShip(cur, ch, r.shipAdj ? r.applyW : null);
        if (send) { const now = PW.order(id), code = now.status === 'PAID' ? 'PAID' : 'PAY_WAIT'; if (PW.sendNotice) PW.sendNotice(now.memberId, code, { amount: ch.amount }, { orderId: now.id, tpl: code, by: ADM.ME }); }
      }
      const overTxt = PW.boxOverText ? PW.boxOverText(PW.order(id)) : '';   // 기준을 넘긴 채 저장하면 공용이 주문에 남김(o.boxOver + 주문로그)
      ADM.closeModal(body); ADM.toast('배송비용 ' + won(ch.amount) + ' 저장 · ' + PW.STATUS(PW.order(id).status) + (ch.amount !== r.total ? ' (화면 합계 ' + won(r.total) + ' 와 다릅니다 — 확인해 주십시오)' : '') + (overTxt ? ' · ' + overTxt : ''), ch.amount !== r.total);
    };
    drawBoxes();
    return body;
  };
  /* 저장 때 넘긴 조정 줄(적용무게 수동 선택·멀티박스 금액 수정)을 본래 줄에 합쳐 비용 내역을 깔끔하게. 합계는 그대로 */
  const ADJ_W = '적용무게 조정', ADJ_MB = '멀티박스 금액 조정';
  function tidyShip(o, ch, manualW) {
    const c = ch.calc; if (!c) return;
    const take = name => { const i = (ch.lines || []).findIndex(l => l.name === name); if (i < 0) return null; const l = ch.lines.splice(i, 1)[0]; c.extraSum -= l.amount; return l.amount; };
    const w = take(ADJ_W);
    if (w != null && manualW) { PW._.log(o, ADM.ME, '적용무게 수동 선택 / ' + c.applyW + c.unit + ' → ' + manualW + c.unit); c.autoW = c.applyW; c.applyW = manualW; c.ship += w; }
    const mb = take(ADJ_MB);
    if (mb != null) {
      const a = PW.addon('MULTIBOX') || { name: '멀티박스' }; let l = ch.lines.filter(x => x.code === 'MULTIBOX')[0];
      if (!l) { l = { code: 'MULTIBOX', name: a.name, qty: 1, amount: 0 }; ch.lines.push(l); }
      l.amount += mb; c.addonSum += mb; if (!l.amount) ch.lines = ch.lines.filter(x => x !== l);
    }
    if (c.lines && c.lines !== ch.lines) c.lines = ch.lines;
    if (PW._.refreshFees) PW._.refreshFees(o);
    PW.save();
  }
  /* ================= 비용 리셋 (국제 배송비용 리셋 · 구매비용 리셋 · 추가비용 리셋 · 반품비용 리셋) ================= */
  function resetCharges(o, list) {
    let n = 0;
    for (const ch of list) {
      if (ch.state === 'PAID') { if (!ADM.say(PW.cancelPay(o.id, ch.id, ADM.ME, '비용 리셋'))) return n; }
      if (!ADM.say(PW.cancelCharge(o.id, ch.id, ADM.ME, '비용 리셋'))) return n; n++;
    }
    const x = PW.order(o.id);   // 아름: 배송비용을 리셋하면 입고완료로 돌아감
    if (x.status === 'PACK' && !x.charges.some(c => c.type === 'SHIP')) PW.setStatus(x.id, 'IN_DONE', ADM.ME, { system: true, notify: false });
    return n;
  }
  const chargeLabel = c => ctName(c.type) + '(' + (c.state === 'PAID' ? '결제완료' : '미입금') + ') ' + won(c.amount);
  P.chargeReset = function (id) {
    const o = need(id); if (!o) return;
    const waits = PW.openCharges(o), paids = o.charges.filter(c => c.state === 'PAID');
    if (!waits.length && !paids.length) return ADM.toast('리셋할 비용이 없습니다');
    if (waits.length === 1 && !paids.length) {
      if (!confirm('선택 비용을 리셋하시겠습니까?\n' + chargeLabel(waits[0]))) return;
      const cur = live(id); if (!cur) return;
      if (resetCharges(cur, PW.openCharges(cur))) ADM.toast('비용을 리셋했습니다 · ' + PW.STATUS(PW.order(id).status));
      return;
    }
    const body = pop('비용 리셋 - ' + o.id, 620);
    body.innerHTML = `<table class="list"><tr><th></th><th>비용</th><th>금액</th><th>결제여부</th><th>등록일</th></tr>
      ${o.charges.map(c => `<tr><td><input type="checkbox" data-c="${esc(c.id)}" ${c.state === 'WAIT' ? 'checked' : ''}></td><td class="l">${esc(ctName(c.type))}</td><td class="r">${won(c.amount)}</td><td>${c.state === 'PAID' ? '<b class="blue">결제완료</b>' : '<b class="red">미입금</b>'}</td><td>${esc(c.created)}</td></tr>`).join('')}</table>
      <p class="note">결제완료 비용을 고르면 결제를 먼저 취소(받은 돈은 예치금으로 돌려줌)한 뒤 비용을 지웁니다.</p>
      ${FOOT('리 셋')}`;
    $('[data-save]', body).onclick = () => {
      const ids = $$('[data-c]:checked', body).map(c => c.dataset.c), list = PW.order(id).charges.filter(c => ids.indexOf(c.id) >= 0);
      if (!list.length) return ADM.toast('리셋할 비용을 선택해 주십시오', true);
      const paid = list.filter(c => c.state === 'PAID');
      if (paid.length && !confirm('결제된 비용 ' + paid.length + '건(' + won(paid.reduce((s, c) => s + c.amount, 0)) + ')이 있습니다.\n결제를 취소하고 비용을 리셋하시겠습니까?')) return;
      if (!paid.length && !confirm('선택 비용을 리셋하시겠습니까?')) return;
      const n = resetCharges(PW.order(id), list); ADM.closeModal(body); if (n) ADM.toast('비용 ' + n + '건을 리셋했습니다 · ' + PW.STATUS(PW.order(id).status));
    };
    return body;
  };

  /* ================= 4-2·4-3. 구매비용 · 추가비용 · 통관비용 · 반품비용 (아름 OrderCharge_W) ================= */
  const FEES = {
    BUY: { title: '구매비용 견적', ok: o => ['BUY_QUOTE', 'BUY_PAY_WAIT'].indexOf(o.status) >= 0, why: '구매견적 주문에만 구매비용을 넣을 수 있습니다',
      rows: [{ code: 'BUY_LOCAL', name: '현지배송비', cur: 'Y', def: '0.00' }, { code: 'BUY_ETC', name: '추가비용', cur: 'Y', def: '0.00' }] },
    EXTRA: { title: '추가비용', ok: o => ['TEMP', 'CANCEL'].indexOf(o.status) < 0,
      rows: [{ code: 'OVERSIZE', name: '규격외 화물비용', cur: 'W', def: 0 }, { code: 'ETC_FEE', name: '기타 수수료', cur: 'W', def: 0 }] },
    CUSTOMS: { title: '통관비용', ok: o => ['TEMP', 'CANCEL'].indexOf(o.status) < 0,
      rows: [{ code: 'DUTY', name: '관/부가세', cur: 'W', def: 0 }, { code: 'DISPOSE', name: '폐기수수료', cur: 'W', def: 0 }, { code: 'QUARANTINE', name: '검역수수료', cur: 'W', def: 0 }, { code: 'BL_SPLIT', name: '카툰분할 수 신고/BL 분할', cur: 'W', def: 0 }, { code: 'FINE', name: '과태료', cur: 'W', def: 0 }, { code: 'STORAGE', name: '보관료', cur: 'W', def: 0 }, { code: 'BONDED', name: '세관 창고비', cur: 'W', def: 0 }] },
    RETURN: { title: '반품비용', ok: o => ['RET_REQ', 'RET_PAY_WAIT'].indexOf(o.status) >= 0, why: '반품신청 주문에만 반품비용을 넣을 수 있습니다',
      rows: [{ code: 'RET_FEE', name: '반품비용', cur: 'W', def: 3000 }, { code: 'RET_LOCAL', name: '현지배송비용', cur: 'W', def: 0 }] }
  };
  function feePop(id, type) {
    const o = need(id); if (!o) return;
    const F = FEES[type], body = pop(F.title, 1100), m = mem(o), r = o.receiver || {}, old = o.charges.filter(c => c.type === type && c.state === 'WAIT')[0], ok = F.ok(o);
    const oldLine = code => (old && (old.lines || []).filter(l => l.code === code)[0]) || null;
    const paidSum = x => x.charges.filter(c => c.type === type && c.state === 'PAID').reduce((s, c) => s + (+c.amount || 0), 0);
    const grade = (PW.db.settings.grades || []).filter(g => g.no === m.grade)[0] || { buyFee: 8 };
    const cells = F.rows.map(x => { const l = oldLine(x.code); return feeCell(x.code, x.name, x.cur, l ? (x.cur === 'Y' ? l.cny : l.amount) : x.def, x.def, !!l); });
    const lp = oldLine('BUY_PRO'), lf = oldLine('BUY_FEE'), rate0 = old && old.fx ? old.fx : fx();
    const rateIn = `¥1.00 &nbsp;=&nbsp; ₩ <input type="number" min="1" step="0.01" class="op-n2 op-must" data-rate value="${rate0}">`;
    const totalCell = '<th>총금액</th><td class="l">₩ <input type="number" min="0" class="op-m op-must" data-total value="0"></td>';
    const info = type === 'RETURN'
      ? `<tr><th>주문번호</th><td class="bold">${esc(o.id)}</td><th>배송 센터</th><td class="bold">${esc(country(PW.center(o.centerId)))} - ${esc(cname(o.centerId))}</td></tr><tr><th>총 수량/총액</th><td colspan="3" class="bold">${num(qtySum(o))}개 / ${yuan(amtSum(o))}</td></tr>`
      : type === 'BUY'
        ? `<tr><th>주문번호 / 회원명</th><td class="op-big">${esc(o.id)} / <span data-noi18n>${esc(m.name)}</span>( ${esc(m.box)} )</td><th>센터</th><td>${centerLine(o)}</td></tr><tr><th>트래킹 수</th><td class="op-big">${o.items.filter(i => i.tracking).length} 개</td><th>수취인</th><td class="op-big">${esc(r.nameKo || '')}</td></tr><tr><th>총 수량</th><td class="op-big">${num(qtySum(o))} 개</td><th>총금액</th><td class="op-big">${yuan(amtSum(o))} <small>${sub$(amtSum(o))}</small></td></tr>`
        : `<tr><th>주문번호 / 회원명</th><td class="op-big">${esc(o.id)} / <span data-noi18n>${esc(m.name)}</span>( ${esc(m.box)} )</td><th>센터</th><td>${centerLine(o)}</td></tr><tr><th>총 수량 / 총금액</th><td class="op-big">${num(qtySum(o))} 개 / ${yuan(amtSum(o))} <small>${sub$(amtSum(o))}</small></td><th>운송장번호</th><td class="op-big">${esc(o.krTracking || '')}</td></tr><tr><th>수취인 주소</th><td colspan="3" class="bold" data-noi18n>${esc(r.zip || '')} ${esc(r.addr || '')} - ${esc(r.nameKo || '')} ${esc(String(r.phone || '').replace(/\D/g, ''))}</td></tr>`;
    const items = type === 'BUY'
      ? `<table class="list op-plain"><tr><th>상품번호</th><th>이미지</th><th>수량</th><th>단가</th><th>합계</th><th>색상</th><th>사이즈</th></tr>${o.items.map((it, i) => `<tr><td class="bold">${pno(it, i)}</td><td>${thumb(it)}</td><td class="bold">${num(it.qty)} 개</td><td class="bold">${yuan(it.price)}</td><td class="bold">${yuan((+it.qty || 0) * (+it.price || 0))}</td><td class="bold">${esc(it.color || '')}</td><td class="bold">${esc(it.size || '')}</td></tr>`).join('')}${memoRow(o, 6)}</table>`
      : `<table class="list op-plain"><tr><th>상품번호</th><th>상품명</th><th>이미지</th><th>수량</th><th>트래킹번호</th><th>상태</th><th>목록통관</th><th>실사</th></tr>${o.items.map((it, i) => `<tr><td class="bold">${pno(it, i)}</td><td><span data-noi18n>${esc(it.nameEn || it.name || '')}</span><br>[${esc(it.category || '')}]</td><td>${thumb(it)}</td><td class="bold">${num(it.qty)} 개</td><td class="bold">${esc(it.tracking || '')}</td><td class="bold">${esc(itemState(it))}</td><td class="bold">${it.customs === '일반' ? '일반' : '목록'}</td><td>${photoBtn(it)}</td></tr>`).join('')}${memoRow(o, 7)}</table>`;
    const form = type === 'BUY' ? sec('구매비용 견적') + `<table class="form op-addon">
          <tr><th>적용환율</th><td colspan="3" class="l">${rateIn}</td></tr>
          <tr><th>상품 구매비용</th><td class="l">¥ <input type="number" min="0" step="0.01" class="op-m op-must" data-pro readonly value="${lp ? lp.cny : r2(amtSum(o))}"></td>
            <th>구매 수수료</th><td class="l">¥ <input type="number" min="0" step="0.01" class="op-n2 op-must" data-fee value="${lf ? lf.cny : 0}"> &nbsp; 구매수수료(%) : <input type="number" min="0" step="0.1" class="op-n2 op-must" data-pct value="${lf && lf.pct != null ? lf.pct : (PW.buyFeeOf ? PW.buyFeeOf(m) : grade.buyFee)}">${PW.db.settings.buyFeePromo ? ' <small class="note">(오픈 특가 0% 적용 중 — 환경설정 회원등급)</small>' : ''} %</td></tr>
          ${pairRows(cells)}
          <tr>${totalCell}<th>현재 예치금</th><td class="l op-big">${won(m.balance)}</td></tr></table>`
      : type === 'RETURN' ? sec('부가서비스') + `<table class="form op-addon">${pairRows(cells)}</table>` + sec('비용정보') + `<table class="form op-addon">
          <tr><th>무게</th><td class="l"><input type="number" min="0" step="0.1" class="op-n2 op-must" data-rw value="${esc(o.retWeight || 0)}"> kg</td><th>반품 운송장번호</th><td class="l"><input type="text" data-rt style="width:300px" value="${esc((o.returnInfo || {}).tracking || o.retTracking || '')}"></td></tr>
          <tr><th>적용환율</th><td class="l">${rateIn}</td>${totalCell}</tr></table>`
        : sec('부가서비스') + `<table class="form op-addon"><tr><th>박스 수</th><td colspan="3" class="l"><b>${PW.boxCount ? PW.boxCount(o) : Math.max(1, (o.boxes || []).length)}</b> Box</td></tr>${pairRows(cells)}<tr><th>적용환율</th><td class="l">${rateIn}</td>${totalCell}</tr></table>`;
    body.innerHTML = `
      ${ok ? '' : `<p class="op-warn">${esc(PW.STATUS(o.status))} 주문입니다. ${esc(F.why || '이 주문에는 비용을 넣을 수 없습니다')}.</p>`}
      ${old ? `<p class="note">이미 등록한 ${esc(ctName(type))} ${won(old.amount)}(미입금)을 불러왔습니다. 저장하면 이 비용을 바꿉니다.</p>` : ''}
      ${type !== 'BUY' && paidSum(o) > 0 ? `<p class="op-warn" data-paidwarn>이미 결제된 ${esc(ctName(type))} ${won(paidSum(o))} 이(가) 있습니다. 저장하면 그와 별도로 한 번 더 청구됩니다.</p>` : ''}
      ${sec('주문정보')}<table class="form op-info">${info}</table>
      ${type === 'RETURN' ? '' : sec('상품정보') + items}
      ${form}
      ${FOOT('저 장', sms())}`;
    let manual = false;
    function calc(fromFee) {
      const rate = +$('[data-rate]', body).value || 0, lines = []; let total = 0;
      const add = (code, name, cny, more) => { const amt = cny * rate; total += amt; lines.push(Object.assign({ code: code, name: name + ' ¥' + r2(cny), qty: 1, amount: Math.round(amt), cny: r2(cny) }, more || {})); };
      if (type === 'BUY') {
        const pro = +$('[data-pro]', body).value || 0, pct = +$('[data-pct]', body).value || 0, feeEl = $('[data-fee]', body);
        if (!fromFee) feeEl.value = r2(pro * pct / 100);
        add('BUY_PRO', '상품 구매비용', pro); add('BUY_FEE', '구매 수수료', +feeEl.value || 0, { pct: pct });
      }
      F.rows.forEach(x => { if (!$(`[data-f="${x.code}"]`, body).checked) return; const v = +$(`[data-fa="${x.code}"]`, body).value || 0;
        if (x.cur === 'Y') add(x.code, x.name, v); else { total += v; lines.push({ code: x.code, name: x.name, qty: 1, amount: Math.round(v) }); } });
      total = Math.ceil(total - 1e-9);
      { const gap = total - lines.reduce((a, l) => a + l.amount, 0); if (gap && lines.length) lines[0].amount += gap; }   // 9차(s1): 줄마다 반올림한 합 = 청구 금액(1원 차이는 첫 줄에)
      const tEl = $('[data-total]', body); if (!manual) tEl.value = total;
      const fin = manual ? Math.round(+tEl.value || 0) : total, out = lines.filter(l => l.amount > 0 || l.code === 'BUY_PRO');
      if (fin !== total) out.push({ code: 'ADJ', name: '금액 조정', qty: 1, amount: fin - total });
      return { total: fin, lines: out, rate: rate };
    }
    $$('[data-f]', body).forEach(c => (c.onchange = () => { $(`[data-fa="${c.dataset.f}"]`, body).disabled = !c.checked; manual = false; calc(); }));
    $$('[data-fa],[data-rate],[data-pro],[data-pct]', body).forEach(x => (x.oninput = () => { manual = false; calc(); }));
    const fe = $('[data-fee]', body); if (fe) fe.oninput = () => { manual = false; calc(true); };
    $('[data-total]', body).oninput = () => { manual = true; };
    calc(!!lf);
    $('[data-save]', body).onclick = () => {
      const o = live(id); if (!o) return;   // 저장 순간에 주문을 다시 찾음(팝업을 연 사이 다른 탭이 저장하면 열 때 잡은 객체는 옛것이 됨)
      const q = calc(true);
      if (!ok) return ADM.toast(F.why || '이 주문에는 비용을 넣을 수 없습니다', true);
      if (!(q.rate > 0)) return ADM.toast('적용환율을 입력해 주십시오', true);
      // 아름 js_OrderCharge_W: 추가·통관·반품비용은 항목을 한 개 이상 골라야 함(금액 조정 줄만으로는 저장 안 됨). 검사는 공용 PW.checkChargeLines
      const lc = PW.checkChargeLines ? PW.checkChargeLines(type, q.lines) : { ok: true }; if (!lc.ok) return ADM.toast(lc.why || '부가서비스를 한개 이상 선택하십시오.', true);
      if (!(q.total > 0)) return ADM.toast('총금액을 입력해 주십시오', true);
      const pd = type !== 'BUY' ? paidSum(o) : 0;
      if (pd > 0 && !confirm('이미 결제된 ' + ctName(type) + ' ' + won(pd) + ' 이(가) 있습니다.\n' + won(q.total) + ' 을(를) 한 번 더 청구하시겠습니까?')) return;
      if (!confirm(F.title.replace(' 견적', '') + '을 저장하시겠습니까?')) return;
      const ch = withSms(smsOn(body), () => {
        const cur = PW.order(id).charges.filter(c => c.type === type && c.state === 'WAIT')[0];
        if (cur) PW.cancelCharge(id, cur.id, ADM.ME, '다시 계산');
        if (type === 'RETURN') { o.retWeight = +$('[data-rw]', body).value || 0; const t = $('[data-rt]', body).value.trim(); o.retTracking = t; if (t && PW.setReturnTracking && o.type === 'return' && t !== (o.returnInfo || {}).tracking) PW.setReturnTracking(o.id, '', t, ADM.ME); }
        return PW.addCharge(id, { type: type, amount: q.total, lines: q.lines, actor: ADM.ME, strict: true });
      });
      if (!ch || ch.ok === false) return ADM.toast((ch && ch.why) || '저장하지 못했습니다', true);
      if (ch.fx !== q.rate) { ch.fx = q.rate; PW.save(); }
      ADM.closeModal(body); ADM.toast(ctName(type) + ' ' + won(ch.amount) + ' 저장 · ' + PW.STATUS(PW.order(id).status));
    };
    bindCommon(body, o);
    return body;
  }
  P.buyCharge = id => feePop(id, 'BUY');
  P.extraCharge = id => feePop(id, 'EXTRA');
  P.customsCharge = id => feePop(id, 'CUSTOMS');
  P.returnCharge = id => feePop(id, 'RETURN');

  /* ================= 결제 상세 (주문번호 X - 비용정보) ================= */
  /* 비용 건 하나의 결제 모습. 공용 PW.chargeView(관리자·고객 공통 계산)가 있으면 그 값을 그대로, 없으면 결제 기록(payments)·paidPart·discount·origAmount 로 같은 꼴을 만듦 */
  function chargeView(o, c) {
    if (PW.chargeView) { const v = PW.chargeView(o, c); if (v) return v; }
    const sum = { deposit: 0, bank: 0, card: 0 }; let who = '';
    PW.db.payments.forEach(p => { if (p.chargeId === c.id && p.state !== 'CANCEL') { sum[p.method] = (sum[p.method] || 0) + (+p.amount || 0); if (p.method === 'bank' && p.depositor) who = p.depositor; } });
    if (!(sum.deposit + sum.bank + sum.card) && c.state === 'PAID' && c.amount > 0) sum[c.method === 'bank' ? 'bank' : c.method === 'card' ? 'card' : 'deposit'] = c.amount;
    const due = c.state === 'WAIT' ? Math.max(0, c.amount - (c.paidPart || 0)) : 0;
    const req = due > 0 ? PW.db.depositReqs.filter(r => r.state === 'WAIT' && (r.orderIds || []).indexOf(o.id) >= 0 && (!(r.chargeIds || []).length || r.chargeIds.indexOf(c.id) >= 0))[0] : null;
    const waitBank = req ? Math.min(due, req.amount) : 0; if (req && !who) who = req.depositor || '';
    return { id: c.id, type: c.type, orig: PW.grossOf ? PW.grossOf(c) : (c.origAmount != null ? c.origAmount : c.amount), discount: +c.discount || 0, coupon: '', amount: c.amount, paidDeposit: sum.deposit, paidBank: sum.bank, paidCard: sum.card, paid: sum.deposit + sum.bank + sum.card,
      due: due, waitBank: waitBank, depositor: sum.bank > 0 || waitBank > 0 ? who : '', state: c.state === 'PAID' ? 'PAID' : waitBank > 0 ? 'WAITBANK' : 'WAIT', methodText: '', paidAt: c.paidAt || '' };
  }
  /* 낸 길별 금액 글: "예치금 ₩5,000 + 무통장입금 ₩8,750 [김민지]" · 기다리는 입금 · 남은 돈 */
  function payParts(v) {
    const who = v.depositor ? ' [' + esc(v.depositor) + ']' : '', p = [];
    if (v.paidDeposit > 0) p.push('예치금 ' + won(v.paidDeposit));
    if (v.paidBank > 0) p.push('무통장입금 ' + won(v.paidBank) + who);
    if (v.paidCard > 0) p.push('카드 ' + won(v.paidCard));
    if (v.waitBank > 0) p.push('<span class="red">무통장 입금대기 ' + won(v.waitBank) + who + '</span>');
    if (v.due - v.waitBank > 0 && (v.paid > 0 || v.waitBank > 0)) p.push('<span class="red">남은 금액 ' + won(v.due - v.waitBank) + '</span>');
    return p.join(' + ');
  }
  const payState = v => (v.state === 'PAID' ? '결제완료' : v.state === 'WAITBANK' ? '입금대기중' : '미입금');
  P.payDetail = function (id) {
    if (!need(id)) return;
    const body = pop('주문번호 ' + id + ' - 비용정보', 1000);
    const LK = { CHARGE: '충전', USE: '사용', REFUND: '환불', ADJ: '조정' }, MT = { deposit: '예치금 결제', bank: '무통장', card: '카드' };
    function draw(keep) {
      const o = PW.order(id), m = mem(o), db = PW.db;
      const pays = db.payments.filter(p => p.orderId === id), led = db.ledger.filter(l => l.orderId === id);
      // 아름 비용정보 표: 비용 이름(환율) · 총 결제 금액(결제여부) · 할인 금액 / 공급무게 / 항목 줄. 항목 합 - 할인 = 총 결제 금액
      const block = c => { const v = chargeView(o, c), parts = payParts(v);
        return `<tr class="op-chead"><td>${esc(ctName(c.type))}<br>( 환율: ¥${esc(c.fx || fx())} )</td><td>총 결제 금액 : ${won(v.amount)} (${payState(v)})</td><td>할인 금액</td></tr>
        ${c.calc ? `<tr><td class="l bold">공급무게</td><td class="l"><b>적용무게</b> : ${c.calc.applyW} ${esc(c.calc.unit)}, <b>중량</b> : ${c.calc.realW} kg${(o.boxes || []).map((b, i) => `<br><b>#${i + 1} Box</b><br>&nbsp;&nbsp;<b>부피</b> : ${f2(b.l)} + ${f2(b.wd)} + ${f2(b.h)} = ${f2((+b.l || 0) + (+b.wd || 0) + (+b.h || 0))} cm`).join('')}</td><td></td></tr>
          <tr><td class="l">배송비용</td><td class="l">${won(c.calc.ship)}</td><td></td></tr>` : ''}
        ${(c.lines || []).map(l => `<tr><td class="l">${esc(l.name)}${l.qty > 1 ? ' × ' + esc(l.qty) : ''}</td><td class="l">${won(l.amount)}</td><td></td></tr>`).join('')}
        ${v.discount > 0 ? `<tr data-row="discount"><td class="l">쿠폰 할인${v.coupon ? ' (' + esc(v.coupon) + ')' : ''}</td><td class="l red">- ${won(v.discount)} <span class="muted">(할인 전 ${won(v.orig)})</span></td><td class="red bold">${won(v.discount)}</td></tr>` : ''}
        ${c.pointUsed > 0 ? `<tr data-row="point"><td class="l">포인트 사용</td><td class="l red">- ${won(c.pointUsed)}</td><td class="red bold">${won(c.pointUsed)}</td></tr>` : ''}
        ${parts ? `<tr data-row="paid"><td class="l">결제 방법</td><td class="l">${parts}</td><td></td></tr>` : ''}`; };
      body.innerHTML = `
        ${o.charges.length ? `<table class="list op-charge">${o.charges.map(block).join('')}</table>` : '<p class="empty">등록된 비용이 없습니다</p>'}
        ${FOOT()}
        ${PW.boxOverText && PW.boxOverText(o) ? `<p class="op-warn" data-boxover>${esc(PW.boxOverText(o))}</p>` : ''}
        ${sec('결제 처리')}
        <table class="list" data-tbl="pay"><tr><th>비용</th><th>금액</th><th>결제여부</th><th>결제수단 · 결제일자</th><th>처리</th></tr>
          ${o.charges.map(c => { const v = chargeView(o, c); return `<tr><td class="l">${esc(ctName(c.type))}</td><td class="r">${won(v.amount)}${v.discount > 0 ? `<br><span class="muted">쿠폰 할인 ${won(v.discount)}</span>` : ''}${c.pointUsed > 0 ? `<br><span class="muted">포인트 ${won(c.pointUsed)}</span>` : ''}</td><td>${v.state === 'PAID' ? '<b class="blue">결제완료</b>' : `<b class="red">${payState(v)}</b>`}</td><td class="l">${payParts(v)}${v.state === 'PAID' && v.paidAt ? ' · ' + esc(v.paidAt) : ''}</td>
            <td>${c.state === 'WAIT' ? `<button class="btn green" data-bank="${esc(c.id)}">무통장 처리</button> <button class="btn" data-dep="${esc(c.id)}">예치금 결제</button>` : `<button class="btn red" data-cancel="${esc(c.id)}">결제취소</button>`}</td></tr>`; }).join('') || '<tr><td colspan="5" class="empty">등록된 비용이 없습니다</td></tr>'}</table>
        <div class="op-row op-payopt">입금자명 <input type="text" data-depositor value="${esc(m.name || '')}"> ${sms('N')} <span class="muted">현재 예치금 ${won(m.balance)} · 미입금 ${won(PW.due(o))}</span></div>
        ${sec('결제 내역')}
        ${pays.length ? `<table class="list" data-tbl="hist"><tr><th>No</th><th>결제일자</th><th>내역</th><th>결제수단</th><th>결제비용</th></tr>${pays.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.at)}</td><td class="l">주문번호: ${esc(id)}(${esc(m.name)}) - ${esc(ctName(p.type))} : ${won(p.amount)}</td><td>${esc(MT[p.method] || p.method)}${p.method === 'bank' && p.depositor ? ' [' + esc(p.depositor) + ']' : ''}${p.state === 'CANCEL' ? ` <b class="red" title="${esc((p.cancelAt || '') + ' ' + (p.cancelBy || ''))}">결제취소</b>` : ''}</td><td class="r">${p.state === 'CANCEL' ? `<s class="muted">${won(p.amount)}</s>` : won(p.amount)}</td></tr>`).join('')}</table>` : '<p class="empty">결제 내역이 없습니다</p>'}
        ${sec('예치금 장부')}
        ${led.length ? `<table class="list"><tr><th>No</th><th>일자</th><th>구분</th><th>내용</th><th>금액</th><th>잔액</th></tr>${led.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.at)}</td><td>${esc(LK[l.kind] || l.kind)}</td><td class="l">${esc(String(l.memo || '').replace(/국제 배송비(?!용)/g, '국제 배송비용'))}</td><td class="r ${l.amount < 0 ? 'red' : 'blue'}">${l.amount < 0 ? '-' : '+'}${won(Math.abs(l.amount))}</td><td class="r">${won(l.balance)}</td></tr>`).join('')}</table>` : '<p class="empty">이 주문의 예치금 장부 줄이 없습니다</p>'}`;
      if (keep) { $('[data-sms]', body).value = keep[0]; $('[data-depositor]', body).value = keep[1]; }
      const run = (msg, fn, done) => { if (!confirm(msg)) return; const k = [$('[data-sms]', body).value, $('[data-depositor]', body).value]; const r = withSms(smsOn(body), fn); if (ADM.say(r)) ADM.toast(done(r)); draw(k); };
      $$('[data-bank]', body).forEach(b => (b.onclick = () => { const dep = $('[data-depositor]', body).value.trim(); if (!dep) { ADM.toast('입금자명을 입력하십시오', true); $('[data-depositor]', body).focus(); return; } run('무통장 처리 하시겠습니까?', () => PW.pay(id, { method: 'bank', actor: ADM.ME, chargeId: b.dataset.bank, depositor: dep }), r => '무통장 ' + won(r.amount) + ' 결제 처리 · ' + PW.STATUS(PW.order(id).status)); }));
      $$('[data-dep]', body).forEach(b => (b.onclick = () => run('회원 예치금으로 결제하시겠습니까?', () => PW.pay(id, { method: 'deposit', actor: ADM.ME, chargeId: b.dataset.dep }), r => '예치금 ' + won(r.amount) + ' 결제 · ' + PW.STATUS(PW.order(id).status))));
      $$('[data-cancel]', body).forEach(b => (b.onclick = () => run('결제를 취소하시겠습니까?\n받은 돈은 회원 예치금으로 돌려줍니다.', () => PW.cancelPay(id, b.dataset.cancel, ADM.ME), r => (r && r.removed ? '결제를 취소하고 청구도 함께 없앴습니다(신청취소 주문) · ' : '결제를 취소했습니다 · ') + PW.STATUS(PW.order(id).status) + (r && r.taxWarn ? ' · ' + r.taxWarn : ''))));
    }
    draw();
    return body;
  };
  /* ================= 4-4. 운송장등록 (운송장번호 등록 - 상태번호) ================= */
  const PARCEL = ['CJ대한통운', '한진택배'], CARGO = [['경동화물', '경동택배'], ['대신화물', '대신택배']];
  const cargoLab = v => (CARGO.filter(c => c[0] === v)[0] || [v, v || ''])[1];
  const SEQ = { TEMP: 1, REQ: 2, IN_PROG: 3, IN_DONE: 4, PACK: 4, PAY_WAIT: 5, PAID: 6, OUT_READY: 7, OUT_DONE: 8, ERR_IN: 9, ERR_IGN: 10, HOLD: 11, CANCEL: 13, BUY_QUOTE: 14, BUY_PAY_WAIT: 15, BUY_PAID: 16, BUY_DONE: 17, RET_REQ: 18, RET_PAY_WAIT: 19, RET_PAID: 20, RET_DONE: 21, EXTRA_WAIT: 28, EXTRA_PAID: 29, BUY_FINAL: 34 };
  const krOk = (o, what) => (PW.canKr ? PW.canKr(o, what) : { ok: true });
  /* 출고일자 저장(공용 PW.setReleaseDate: 결제완료 뒤 주문에만, 기록 한 줄) → {ok, why, same} */
  function setRelease(o, date) {
    if (PW.setReleaseDate) return PW.setReleaseDate(o.id, date || '', ADM.ME);
    const b = o.releaseDate || ''; if (b === (date || '')) return { ok: true, same: true };
    o.releaseDate = date || ''; if (date && o.shippedAt) o.shippedAt = date + o.shippedAt.slice(10); PW._.log(o, ADM.ME, '출고일자 ' + (b || '없음') + ' → ' + (date || '없음')); PW.save(); return { ok: true };
  }
  P.ivcNo = function (id) {
    const o = need(id); if (!o) return;
    const can = krOk(o, 'no'); if (!can.ok) return ADM.toast(can.why || '운송장번호를 넣을 수 없는 주문입니다', true);   // 신청취소·재고·반품 주문(공용 기준)
    const dOk = krOk(o, 'date');
    const body = pop('운송장번호 등록 - ' + (SEQ[o.status] || ''), 760);
    body.innerHTML = `<table class="form op-c">
        <tr><th>운송장번호</th><td class="l"><input type="text" data-no class="op-must" placeholder="운송장번호" value="${esc(o.krTracking || '')}" style="width:160px"></td></tr>
        <tr><th>국내택배사</th><td class="l"><select data-car>${ADM.opts(PARCEL.indexOf(o.krCarrier) < 0 && o.krCarrier ? PARCEL.concat([o.krCarrier]) : PARCEL, o.krCarrier || PARCEL[0])}</select></td></tr>
        <tr><th>출고일자</th><td class="l">${dateHtml('data-date', o.releaseDate || (o.shippedAt || '').slice(0, 10), '출고일자', 'op-must')}</td></tr>
      </table>${FOOT('저 장')}
      ${dOk.ok ? '' : `<p class="note" data-datewhy>${esc(dOk.why)}</p>`}
      ${PW.nextKrTracking ? '<p class="note"><button class="btn" data-next>운송장 대역에서 다음 번호 받기</button></p>' : ''}`;
    bindDates(body);
    const nx = $('[data-next]', body);
    if (nx) nx.onclick = () => { try { const car = $('[data-car]', body).value, r = PW.nextKrTracking(o.centerId, o.methodId, car, o.id); if (r && r.ok) { $('[data-no]', body).value = r.no; if (r.carrier && PARCEL.indexOf(r.carrier) >= 0) $('[data-car]', body).value = r.carrier; } else ADM.toast((r && r.why) || '사용할 수 있는 운송장 대역이 없습니다', true); } catch (e) { console.error(e); ADM.toast('번호를 받지 못했습니다', true); } };
    $('[data-save]', body).onclick = () => {
      const o = live(id); if (!o) return;   // 저장 순간에 주문을 다시 찾음(팝업을 연 사이 다른 탭이 저장하면 열 때 잡은 객체는 옛것이 됨)
      const no = $('[data-no]', body).value.trim(), car = $('[data-car]', body).value, date = $('[data-date]', body).value;
      if (!no) return ADM.toast('운송장번호를 입력해 주십시오', true);
      if (date && !realDate(date)) return ADM.toast('출고일자를 다시 확인해 주십시오', true);
      const why = krDup(o.id, no, (o.subTrackings || []).concat(o.cargoTrackings || []), 'main'); if (why) return ADM.toast(why, true);
      const b = [o.krTracking || '', o.krCarrier || '', o.releaseDate || (o.shippedAt || '').slice(0, 10)];
      const noChg = PW.norm(b[0]) !== PW.norm(no) || b[0] !== no || (b[1] || PARCEL[0]) !== car, dateChg = b[2] !== date;
      if (!noChg && !dateChg) { ADM.closeModal(body); return ADM.toast('바뀐 내용이 없습니다'); }
      const ck = krOk(o, 'no'); if (!ck.ok) return ADM.toast(ck.why, true);
      const cd = noChg && PW.krNoCheck ? PW.krNoCheck(car, no) : { ok: true }; if (!cd.ok && !confirm(cd.why + '\n\n그래도 이 번호로 저장하시겠습니까?')) return;   // 끝자리(검사 숫자) 틀림 — 잘못 친 번호일 가능성
      // 출고일자는 결제완료 뒤 주문에만(공용 PW.canKr 'date'). 그 전 주문은 번호만 저장하고 까닭을 알림. 번호가 그대로인데 날짜만 넣으려 했으면 저장할 것이 없음
      const dk = dateChg && date ? krOk(o, 'date') : { ok: true };
      if (!dk.ok && !noChg) return ADM.toast(dk.why, true);
      if (!confirm('운송장번호를 등록 하시겠습니까?')) return;
      // 주문로그는 바뀐 것만 한 줄씩: 번호·택배사도 출고일자도 공용 함수가 남김
      if (noChg) { const r = PW.setKrTracking(o.id, car, no, ADM.ME); if (r === false || (r && r.ok === false)) return ADM.toast((r && r.why) || PW.setKrTracking.why || '운송장번호를 저장하지 못했습니다', true); }
      let dateWhy = '';
      if (dateChg) { if (!dk.ok) dateWhy = dk.why; else { const r = setRelease(o, date); if (!r || r.ok === false) dateWhy = (r && r.why) || '출고일자를 저장하지 못했습니다'; } }
      ADM.closeModal(body); ADM.toast('운송장번호를 등록했습니다' + (dateWhy ? ' · 출고일자는 저장하지 않았습니다 — ' + dateWhy : ''), !!dateWhy);
    };
    return body;
  };

  /* ================= 4-5. 화물운송장등록 (추가 운송장번호 등록) ================= */
  P.cargoIvc = function (id) {
    const o = need(id); if (!o) return;
    const body = pop('운송장번호 등록', 760); let nos = (o.cargoTrackings || []).slice(), car = o.cargoCarrier || CARGO[0][0]; if (!nos.length) nos = [''];
    function draw() {
      body.innerHTML = `<table class="form op-c">
          <tr><th>주문번호</th><td class="l bold">${esc(o.id)}</td></tr>
          <tr><th>운송장번호</th><td class="l bold">${esc(o.krTracking || '')}</td></tr>
          <tr><th>국내택배사</th><td class="l"><select data-car>${ADM.opts(CARGO, car)}</select></td></tr>
        </table>
        <p class="op-star">* 추가 운송장번호 등록</p>
        <table class="form op-c">${nos.map((n, i) => `<tr><th>추가 운송장번호</th><td class="l"><input type="text" class="op-must" data-n="${i}" value="${esc(n)}" style="width:160px"></td><td class="l" style="width:200px"><button class="btn" data-add="${i}">추가</button> <button class="btn red" data-del="${i}">삭제</button></td></tr>`).join('')}</table>
        ${FOOT('저 장')}`;
      const read = () => { nos = $$('[data-n]', body).map(x => x.value.trim()); car = $('[data-car]', body).value; };
      $$('[data-add]', body).forEach(b => (b.onclick = () => { read(); nos.splice(+b.dataset.add + 1, 0, ''); draw(); }));
      $$('[data-del]', body).forEach(b => (b.onclick = () => { read(); if (nos.length < 2 && !(o.cargoTrackings || []).length) return ADM.toast('추가 운송장번호는 최소 1개는 있어야 합니다', true); nos.splice(+b.dataset.del, 1); if (!nos.length) nos = ['']; draw(); }));
      $('[data-save]', body).onclick = () => {
        const o = live(id); if (!o) return;   // 저장 순간에 주문을 다시 찾음(팝업을 연 사이 다른 탭이 저장하면 열 때 잡은 객체는 옛것이 됨)
        read(); const list = nos.filter(Boolean), had = (o.cargoTrackings || []).length;
        if (!list.length && !had) return ADM.toast('추가 운송장번호를 입력하십시오', true);
        for (let i = 0; i < list.length; i++) { const why = krDup(o.id, list[i], list.slice(0, i).concat([o.krTracking]).concat(o.subTrackings || []), 'cargo'); if (why) return ADM.toast(why, true); }
        if (!confirm(list.length ? '추가 운송장번호를 등록 하시겠습니까?' : '등록된 추가 운송장번호 ' + had + '건을 모두 지우시겠습니까?')) return;
        if (PW.setCargoTrackings) { const r = PW.setCargoTrackings(o.id, car, list, ADM.ME); if (!r || r.ok === false) return ADM.toast((r && r.why) || '화물 운송장번호를 저장하지 못했습니다', true); }   // 공용 검사(겹침)·기록
        else { o.cargoCarrier = list.length ? car : ''; o.cargoTrackings = list; PW._.log(o, ADM.ME, '화물운송장번호 등록 / ' + cargoLab(car) + ' : ' + (list.join(', ') || '(삭제)')); PW.save(); }
        ADM.closeModal(body); ADM.toast(list.length ? '등록되었습니다' : '추가 운송장번호를 지웠습니다');
      };
    }
    draw();
    return body;
  };

  /* ================= 4-5-2. 서브운송장 수정 (아름 IvcNoSub_W) · 운송장 박스수 변경 (아름 IvcNoSubBox_W) ================= */
  const boxN = o => Math.max(1, PW.boxCount ? PW.boxCount(o) : +o.boxCount || 0, (o.subTrackings || []).length + 1);
  P.subIvc = function (id) {
    const o = need(id); if (!o) return;
    const body = pop('서브운송장번호 등록', 760), n = boxN(o), subs = (o.subTrackings || []).slice(); while (subs.length < n - 1) subs.push('');
    body.innerHTML = `<table class="form op-c">
        <tr><th>주문번호</th><td class="l bold">${esc(o.id)}</td></tr>
        <tr><th>대표 운송장번호</th><td class="l bold">${esc(o.krTracking || '')}</td></tr>
        <tr><th>서브 운송장번호</th><td class="l">${subs.map((s, i) => `<div class="op-gap"><input type="text" class="op-must" data-s="${i}" value="${esc(s)}" style="width:200px"></div>`).join('')}</td></tr>
        <tr><th>국내택배사</th><td class="l bold">${esc(o.krCarrier || '')}</td></tr>
        <tr><td colspan="2" class="l">* 빈값의 운송장번호를 입력하면 해당 서브 운송장번호는 삭제됩니다.</td></tr>
      </table>${FOOT('저 장')}
      ${subs.length ? '' : '<p class="note">박스 수가 1 Box 라 서브 운송장번호 칸이 없습니다. <button class="btn" data-box>운송장 박스수 변경</button> 에서 박스 수를 늘려 주십시오.</p>'}`;
    const bx = $('[data-box]', body); if (bx) bx.onclick = () => { ADM.closeModal(body); P.boxCount(id); };
    $('[data-save]', body).onclick = () => {
      const o = live(id); if (!o) return;   // 저장 순간에 주문을 다시 찾음(팝업을 연 사이 다른 탭이 저장하면 열 때 잡은 객체는 옛것이 됨)
      const list = $$('[data-s]', body).map(x => x.value.trim()).filter(Boolean), before = (o.subTrackings || []).join(', ');
      for (let i = 0; i < list.length; i++) {
        if (o.krTracking && PW.norm(list[i]) === PW.norm(o.krTracking)) return ADM.toast('대표 운송장번호와 같은 번호는 서브 운송장번호로 넣을 수 없습니다 (' + list[i] + ')', true);
        const why = krDup(o.id, list[i], list.slice(0, i).concat(o.cargoTrackings || []), 'sub'); if (why) return ADM.toast(why, true);
      }
      if (before === list.join(', ')) { ADM.closeModal(body); return ADM.toast('바뀐 내용이 없습니다'); }
      if (!confirm('서브 운송장번호를 수정하시겠습니까?')) return;
      if (PW.setKrSubTrackings) { const r = PW.setKrSubTrackings(o.id, list, ADM.ME); if (!r || r.ok === false) return ADM.toast((r && r.why) || '서브 운송장번호를 저장하지 못했습니다', true); if (!o.boxCount) { o.boxCount = n; PW.save(); } }   // 공용 검사·기록
      else { o.subTrackings = list; if (!o.boxCount) o.boxCount = n; PW._.log(o, ADM.ME, '서브운송장 수정 / ' + (before || '없음') + ' → ' + (list.join(', ') || '없음')); PW.save(); }
      ADM.closeModal(body); ADM.toast('서브 운송장번호 ' + list.length + '건을 저장했습니다');
    };
    return body;
  };
  P.boxCount = function (id) {
    const o = need(id); if (!o) return;
    const body = pop('서브운송장번호 등록', 760), n = boxN(o);
    body.innerHTML = `<table class="form op-c">
        <tr><th>주문번호</th><td class="l bold">${esc(o.id)}</td></tr>
        <tr><th>대표 운송장번호</th><td class="l bold">${esc(o.krTracking || '')}</td></tr>
        <tr><th>서브 운송장번호</th><td class="l bold">${esc((o.subTrackings || []).join(', '))}</td></tr>
        <tr><th>박스 수</th><td class="l"><select data-n>${ADM.opts(Array.from({ length: 50 }, (_, i) => i + 1), n)}</select> Box</td></tr>
        <tr><td colspan="2" class="l">* 기존 박스보다 적게 선택 시 박스 수 차이만큼 서브운송장번호는 삭제됩니다.</td></tr>
      </table>${FOOT('저 장')}`;
    $('[data-save]', body).onclick = () => {
      const o = live(id); if (!o) return;   // 저장 순간에 주문을 다시 찾음(팝업을 연 사이 다른 탭이 저장하면 열 때 잡은 객체는 옛것이 됨)
      const v = +$('[data-n]', body).value, lack = o.krTracking && PW.nextKrTracking ? v - 1 - (o.subTrackings || []).length : 0;
      if (v === boxN(o) && !(lack > 0)) { ADM.closeModal(body); return ADM.toast('바뀐 내용이 없습니다'); }
      if (!confirm('박스 수를 변경하여 서브 운송장번호를 발급 받으시겠습니까?')) return;
      if (PW.setBoxCount) { if (!ADM.say(PW.setBoxCount(id, v, ADM.ME))) return; }
      else { o.boxCount = v; if ((o.subTrackings || []).length > v - 1) o.subTrackings = o.subTrackings.slice(0, v - 1); PW._.log(o, ADM.ME, '박스 수 ' + n + ' → ' + v); PW.save(); }
      // 늘어난 박스만큼 서브 운송장번호를 운송장 대역에서 발급(대표 운송장번호가 있을 때). 대역이 없으면 [서브운송장 수정]에서 직접 넣음
      const cur = PW.order(id), got = []; let miss = '';
      if (cur.krTracking && PW.nextKrTracking) {
        const subs = (cur.subTrackings || []).slice();
        while (subs.length < v - 1) { let r = null; try { r = PW.nextKrTracking(cur.centerId, cur.methodId, cur.krCarrier || '', cur.id); } catch (e) { console.error(e); } if (!r || !r.ok || !r.no || krDup(cur.id, r.no, [cur.krTracking].concat(subs), 'sub')) { miss = (r && r.why) || '사용할 수 있는 운송장 대역이 없습니다'; break; } subs.push(r.no); got.push(r.no); }
        if (got.length) {   // 저장은 공용(같은 번호 두 번·대표와 같은 번호·다른 주문 번호 검사 + 기록 한 줄)
          if (PW.setKrSubTrackings) { const sr = PW.setKrSubTrackings(cur.id, subs, ADM.ME); if (!sr || sr.ok === false) { miss = (sr && sr.why) || '서브 운송장번호를 저장하지 못했습니다'; got.length = 0; } }
          else { cur.subTrackings = subs; PW._.log(cur, ADM.ME, '서브운송장 발급 / ' + got.join(', ')); PW.save(); }
        }
      }
      const need2 = v - 1 - (PW.order(id).subTrackings || []).length;
      ADM.closeModal(body); ADM.toast('박스 수를 ' + v + ' Box 로 바꿨습니다' + (got.length ? ' · 서브 운송장번호 ' + got.length + '건 발급' : '') + (need2 > 0 ? ' · 서브 운송장번호 ' + need2 + '건은 [서브운송장 수정]에서 넣어 주십시오' + (miss ? ' (' + miss + ')' : '') : ''));
    };
    return body;
  };

  /* ================= 운송장업로드 · 화물운송장 업로드 (아름 IvcUpExcel_W · AddIvcUpExcel_W) =================
     엑셀(.xlsx)·CSV 파일을 올리거나 엑셀에서 복사해 붙여 넣음. 등록하면 줄마다 결과(넣음/못 넣음)와 못 넣은 까닭을 보여 줌 */
  function uploadPop(cfg) {
    const body = pop(cfg.title, 900);
    body.innerHTML = `<table class="form op-c">
        <tr><th>운송장업로드샘플</th><td class="l"><button class="btn" data-sample>${esc(cfg.sampleBtn)}</button></td></tr>
        <tr><th>파일 등록</th><td class="l">${cfg.sms ? sms('N') + ` <select data-car><option value="">= 선택</option>${ADM.opts(CARGO, CARGO[0][0])}</select> ` : ''}<input type="file" accept=".xlsx,.csv,.txt" data-file></td></tr>
      </table>
      <div class="modal__foot op-left"><button class="btn fill" data-save>등 록</button><button class="btn" data-close>닫 기</button></div>
      <div data-result></div>
      <p class="note">엑셀 파일(.xlsx)이나 CSV 를 고르면 아래 칸에 내용이 들어옵니다. 엑셀에서 복사해 바로 붙여 넣어도 됩니다 (${esc(cfg.head.join(' / '))}).</p>
      <textarea data-text rows="7" class="op-paste mono" placeholder="${esc(cfg.head.join('\t') + '\n' + cfg.sample.join('\t'))}"></textarea>`;
    $('[data-sample]', body).onclick = () => { ADM.lastDownload = { name: cfg.file, rows: [cfg.head, cfg.sample] }; saveBlob(cfg.file, xlsxBlob([cfg.head, cfg.sample])); };
    const put = rows => { $('[data-text]', body).value = rows.map(r => r.join('\t')).join('\n'); $('[data-result]', body).innerHTML = `<p class="op-result">파일에서 ${Math.max(0, rows.length - (rows.length && rows[0][0] === cfg.head[0] ? 1 : 0))}줄을 읽었습니다. [등 록]을 누르면 넣습니다.</p>`; };
    $('[data-file]', body).onchange = e => {
      const f = e.target.files[0]; if (!f) return;
      if (/\.xls$/i.test(f.name)) { e.target.value = ''; return ADM.toast('옛 엑셀(.xls) 파일은 .xlsx 로 저장해 올려 주십시오', true); }
      const rd = new FileReader();
      if (/\.xlsx$/i.test(f.name)) { rd.onload = () => xlsxRows(rd.result).then(put).catch(err => { console.error(err); e.target.value = ''; ADM.toast('엑셀 파일을 읽지 못했습니다. 샘플과 같은 모양인지 확인해 주십시오', true); }); rd.readAsArrayBuffer(f); }
      else { rd.onload = () => { $('[data-text]', body).value = String(rd.result).replace(/^﻿/, ''); }; rd.readAsText(f); }
    };
    $('[data-save]', body).onclick = () => {
      // 엑셀에서 붙여 넣은 줄(탭)은 탭으로만 나눔 — 운임 「24,200」의 쉼표가 칸을 가르지 않게. 탭이 없으면 CSV(쉼표)
      const txt = $('[data-text]', body).value;
      let rows = txt.indexOf('\t') >= 0 ? txt.split(/\r?\n/).filter(l => l.trim()).map(l => l.split('\t')) : ADM.parsePaste(txt); if (rows.length && String(rows[0][0]).trim() === cfg.head[0]) rows = rows.slice(1);
      if (!rows.length) return ADM.toast('파일을 등록해 주십시오', true);
      const carSel = $('[data-car]', body), car = carSel ? carSel.value : PARCEL[0], send = smsOn(body), out = []; let ok = 0;
      if (carSel && !car) return ADM.toast('택배사를 선택하십시오', true);
      ADM._quiet = true;
      try { rows.forEach((r, i) => { r = r.map(x => String(x == null ? '' : x).trim()); let why = ''; try { why = cfg.apply(r, car, cfg.sms && send); } catch (err) { console.error(err); why = '처리 중 오류'; } if (!why) ok++; out.push([i + 1, r, why]); }); } finally { ADM._quiet = false; }
      PW.save();
      const bad = out.length - ok;
      $('[data-result]', body).innerHTML = `<p class="op-result"><b>${ok}건 넣음</b>${bad ? ` · <b class="red">${bad}건 못 넣음</b>` : ''}</p>
        <table class="list" data-tbl="rows"><tr><th>줄</th>${cfg.head.map(h => `<th>${esc(h)}</th>`).join('')}<th>결과</th><th>못 넣은 까닭</th></tr>${out.map(x => `<tr class="${x[2] ? 'op-badrow' : ''}"><td>${x[0]}</td>${cfg.head.map((_, k) => `<td class="mono">${esc(x[1][k] || '')}</td>`).join('')}<td>${x[2] ? '<b class="red">못 넣음</b>' : '<b class="blue">넣음</b>'}</td><td class="l red">${esc(x[2])}</td></tr>`).join('')}</table>`;
      ADM.toast(ok + '건 넣음' + (bad ? ' · ' + bad + '건 못 넣음' : ''), !ok);
    };
    return body;
  }
  /* 날짜 칸: 2026-01-31 · 2026.1.31 · 2026/01/31 · 엑셀 날짜 일련번호 → 2026-01-31 (비면 빈 글, 못 읽으면 null) */
  function dateCell(v) {
    v = String(v || '').trim(); if (!v) return '';
    if (/^\d{5}(\.\d+)?$/.test(v)) return new Date(Math.round((+v - 25569) * 86400000)).toISOString().slice(0, 10);
    const m = v.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/); if (!m) return null;
    const d = m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2); return realDate(d) ? d : null;
  }
  /* 운송장번호·출고일자를 넣을 수 있는 주문인지는 운송장등록 팝업과 같은 공용 기준(PW.canKr): 번호는 결제 전·출고보류 주문도 됨, 신청취소·재고·반품 주문은 거부 / 출고일자는 결제완료 뒤 주문에만 */
  P.ivcUpload = () => uploadPop({ title: '운송장 업로드', sampleBtn: '운송장 업로드 샘플 다운로드', head: ['주문번호', '운송장번호', '출고일자'], sample: ['PW2600002', '684021937723', PW.today()], file: '운송장_업로드_샘플.xlsx',
    apply(r) {
      const o = PW.order((r[0] || '').toUpperCase()), no = r[1] || '', date = dateCell(r[2]);
      if (!r[0]) return '주문번호 없음'; if (!o) return '없는 주문번호'; if (!no) return '운송장번호 없음'; if (date == null) return '출고일자 꼴이 다르거나 없는 날짜 (예: 2026-01-31)';
      const ck = krOk(o, 'no'); if (!ck.ok) return ck.why || PW.STATUS(o.status) + ' 주문에는 운송장번호를 넣을 수 없음';
      const why = krDup(o.id, no, (o.subTrackings || []).concat(o.cargoTrackings || []), 'main'); if (why) return why;
      const b = o.krTracking || '', car = PARCEL.indexOf(o.krCarrier) >= 0 ? o.krCarrier : PARCEL[0];
      if (b !== no || o.krCarrier !== car) { const x = PW.setKrTracking(o.id, car, no, ADM.ME); if (x === false || (x && x.ok === false)) return (x && x.why) || PW.setKrTracking.why || '저장하지 못함'; }
      if (date && (o.releaseDate || '') !== date) { const d = setRelease(o, date); if (!d || d.ok === false) return '운송장번호는 넣음 · 출고일자는 못 넣음 — ' + ((d && d.why) || '저장하지 못함'); }
      return '';
    } });
  P.cargoUpload = () => uploadPop({ title: '화물운송장 업로드', sampleBtn: '화물 운송장 업로드 샘플', head: ['접수일', '원송장번호', '화물운송장번호', '운임(부가세포함)'], sample: [PW.today(), '684021937710', '3209111430158', '24200'], file: '화물_운송장_업로드_샘플.xlsx', sms: true,
    apply(r, car, send) {
      const date = dateCell(r[0]), src = r[1] || '', no = r[2] || '', fareTxt = String(r[3] || '').replace(/[,\s₩원]/g, '');
      if (date == null) return '접수일 꼴이 다르거나 없는 날짜 (예: 2026-01-31)'; if (!src) return '원송장번호 없음'; if (!no) return '화물운송장번호 없음';
      if (fareTxt && !/^\d+(\.\d+)?$/.test(fareTxt)) return '운임이 숫자가 아님 (' + r[3] + ')';
      const fare = Math.round(+fareTxt || 0);
      const o = PW.db.orders.filter(x => x.krTracking && PW.norm(x.krTracking) === PW.norm(src))[0]; if (!o) return '원송장번호와 같은 주문이 없음';
      if ((o.cargoTrackings || []).some(x => PW.norm(x) === PW.norm(no))) return '이미 등록된 화물운송장번호';
      const why = krDup(o.id, no, [o.krTracking].concat(o.subTrackings || []), 'cargo'); if (why) return why;
      if (PW.setCargoTrackings) {   // 저장·겹침 검사·기록은 공용(등록 팝업과 같은 길). 운임·접수일은 opt 로
        const sr = PW.setCargoTrackings(o.id, car, (o.cargoTrackings || []).concat([no]), ADM.ME, { fare: (o.cargoFare || 0) + fare, date: date });
        if (!sr || sr.ok === false) return (sr && sr.why) || '저장하지 못함';
        if (fare) PW._.log(PW.order(o.id), ADM.ME, '화물 운임(업로드) / ' + no + ' : ' + won(fare));
      } else {
        o.cargoTrackings = (o.cargoTrackings || []).concat([no]); o.cargoCarrier = car; o.cargoFare = (o.cargoFare || 0) + fare; o.cargoDate = date;
        PW._.log(o, ADM.ME, '화물운송장번호 등록(업로드) / ' + cargoLab(car) + ' : ' + no + (fare ? ' / 운임 ' + won(fare) : ''));
      }
      // 알림 한 건: 공용 화물 운송장 알림(FREIGHT). 틀이 없을 때만 문자로
      if (send) { const r = PW.orderNotice ? PW.orderNotice(o.id, 'FREIGHT', { '택배사': cargoLab(car), '운송장': no }, { by: ADM.ME, force: true }) : null; if (!r || !r.id) sendSms(o, 'FREIGHT', '[포스트윙] 주문 ' + o.id + ' 화물 운송장 ' + cargoLab(car) + ' ' + no, { '택배사': cargoLab(car), '운송장': no }); }
      return '';
    } });
  /* ================= 운송장출력 · 접수라벨출력 (인쇄) ================= */
  function printPop(title, html, n, width) {
    const body = pop(title, width || 560); body.classList.add('op-print');
    body.innerHTML = `<div class="btnrow between op-noprint"><span class="muted">${n}장</span><span><button class="btn fill" data-print>인 쇄</button> <button class="btn" data-close>닫 기</button></span></div><div class="op-labels">${html}</div>`;
    $('[data-print]', body).onclick = () => window.print();
    return body;
  }
  P.ivcPrint = function (ids) {
    const list = arr(ids).map(PW.order).filter(Boolean); if (!list.length) return ADM.toast('주문을 선택해 주십시오', true);
    const none = list.filter(o => !o.krTracking), co = PW.db.settings.company || {}; let html = '', n = 0;
    list.filter(o => o.krTracking).forEach(o => {
      const r = o.receiver || {}, nos = [o.krTracking].concat(o.subTrackings || []), total = Math.max(nos.length, boxN(o));
      for (let i = 0; i < total; i++) {
        const no = nos[i] || o.krTracking; n++;
        html += `<div class="op-label op-way"><div class="op-way__top"><b>${esc(o.krCarrier || '')}</b><span>${i + 1} / ${total}</span><span class="mono op-way__no">${esc(no)}</span></div>
          <div class="op-way__bar">${barcode(no, 54)}</div>
          <dl><dt>받는 분</dt><dd><b class="op-way__name">${esc(r.nameKo || '')}</b> ${esc(r.phone || '')}<br>(${esc(r.zip || '')}) ${esc(r.addr || '')}</dd>
            <dt>보내는 분</dt><dd>${(snd => (snd ? `${esc(snd.name)} · ${esc(snd.phone)}<br>${snd.zip ? '(' + esc(snd.zip) + ') ' : ''}${esc(snd.addr)}` : `${esc(co.name || '포스트윙')} · ${esc(arrive().name || '')}`))(PW.senderFor ? PW.senderFor(o) : null)}</dd>
            <dt>품명</dt><dd>${esc(o.items.map(x => x.name || x.nameEn).slice(0, 3).join(', '))}${o.items.length > 3 ? ' 외 ' + (o.items.length - 3) + '건' : ''} · 수량 ${num(qtySum(o))}</dd>
            <dt>배송 요청</dt><dd>${esc(r.memo || '')}</dd><dt>주문번호</dt><dd class="mono">${esc(o.id)} · ${esc(mem(o).box || '')}</dd></dl></div>`;
      }
    });
    if (!n) return ADM.toast('운송장번호가 없습니다 (' + none.map(o => o.id).join(', ') + ')', true);
    const body = printPop('운송장출력', html, n, 620);
    if (none.length) $('.btnrow .muted', body).innerHTML = `${n}장 · <span class="red">운송장번호 없음 ${none.length}건: ${esc(none.map(o => o.id).join(', '))}</span>`;
    return body;
  };
  /* 아름 접수라벨: "1/1 홍길동(SP28)" · 주문번호 바코드 · 부가서비스 · 트래킹번호 · 물류센터 · 운송장번호 바코드(큰 글자) */
  function inLabel(o, it, i, total) {
    const m = mem(o), svc = (o.addons || []).map(a => (PW.addon(a.code) || {}).name).filter(Boolean).join(', '), no = o.krTracking || '';
    return `<div class="op-label op-in"><div class="op-in__top"><b>${i}/${total}</b> &nbsp; <b class="op-in__name">${esc(m.name || '')}</b><small>(${esc(m.box || '')})</small></div>
      <div class="op-in__bar">${barcode(o.id, 44)}<b>${esc(o.id)}</b></div>
      <p>부가서비스 : ${esc(svc)}</p><p>트래킹번호 : ${esc(it ? it.tracking || '' : '')}</p><p class="op-in__ctr">물류센터 : ${esc(o.centerMemo || '')}</p>
      <div class="op-in__rack">${no ? barcode(no, 40) : ''}<b>${esc(no)}</b></div></div>`;
  }
  P.labelPrint = function (ids) {
    const list = arr(ids).map(PW.order).filter(Boolean); if (!list.length) return ADM.toast('주문을 선택해 주십시오', true);
    let html = '', n = 0;
    list.forEach(o => { html += inLabel(o, o.items.filter(i => i.tracking)[0] || null, 1, 1); n++; });   // 아름 실측(q9 표1-26): 트래킹이 여러 개여도 주문마다 1장, 트래킹번호는 첫 번째 하나
    return printPop('접수라벨출력', html, n, 520);
  };

  /* ================= 매니패스트 (통관 목록 엑셀 — 아름 실측 30열) ================= */
  /* 상품의 통관품목(설정 > 통관 품목): 고객이 고른 customsId, 없으면 HS·품목 이름으로 찾음 */
  const cItems = () => (PW.db.settings.customsItems || []).filter(c => c && c.use !== false);
  const cItemOf = it => { const l = PW.db.settings.customsItems || []; return (it.customsId && l.filter(c => c.id === it.customsId)[0]) || (it.hs && l.filter(c => c.hs === it.hs)[0]) || (it.customsName && l.filter(c => c.name === it.customsName)[0]) || null; };
  P.manifest = function (kind, ids) {
    const k = /AIR|항공/i.test(kind || '') ? 'AIR' : 'SEA', nm = k === 'AIR' ? '항공' : '해운';
    const list = arr(ids).length ? arr(ids).map(PW.order).filter(Boolean) : PW.db.orders.filter(o => ['PAID', 'OUT_READY'].indexOf(o.status) >= 0 && (k === 'AIR' ? o.methodId === 'AIR' : o.methodId !== 'AIR'));
    if (!list.length) return ADM.toast('매니패스트(' + nm + ') 대상 주문이 없습니다 · 결제완료·출고대기 0건');
    const maxItems = Math.max.apply(null, list.map(o => o.items.length));
    // 아름 실측 30열(아름_5_실주문흐름.md): 이름·순서 그대로. 상품이 여러 줄이면 아이템 N·품목수량 N·품목단가 N 이 옆으로 늘어남
    const head = ['신청번호', '송장번호(HBL)', 'Shipper 이름', '화주명', '화주 주소', '전화번호', '화물명', '화물명(중문)', '용도(중문)', '재질/모델명(중문)', '브랜드명(중문)', '포장개수', '무게', '체적', '총금액', '실제 수량', 'HS', '개인:1 회사:2', '통관종류', '거래구분', 'SITE 명', '우편번호', '화주주소', '통관고유부호', '판매자 선택', '판매자 선택2', '판매자 선택3'];
    for (let i = 1; i <= maxItems; i++) head.push('아이템 ' + i, '품목수량 ' + i, '품목단가 ' + i);
    const rows = [head];
    list.forEach(o => {
      const r = o.receiver || {}, it0 = o.items[0] || {}, c0 = cItemOf(it0) || {}, biz = r.kind === 'biz', bx = o.boxes || [];
      const realW = bx.reduce((s, b) => s + (+b.w || 0), 0), volW = bx.reduce((s, b) => s + PW.volWeight(b), 0);
      const general = o.customsType === 'general' || (o.customsType !== 'list' && o.items.some(it => it.customs === '일반' || it.listOk === false));
      const row = [o.id, o.krTracking || '', '', r.nameKo || '', r.addr || '', String(r.phone || '').replace(/\D/g, ''), (it0.nameEn || it0.name || '') + ' ' + qtySum(o), it0.nameCn || c0.nameCn || '', it0.useCn || '家用', it0.modelCn || '', it0.brandCn || it0.brand || '无品牌',
        PW.boxCount ? PW.boxCount(o) : boxN(o), realW.toFixed(2), volW.toFixed(2), r2(amtSum(o)), qtySum(o), String(it0.hs || c0.hs || '').replace(/\D/g, ''), biz ? 2 : 1, general ? '일반' : '목', 'E', it0.shop || '', r.zip || '', r.addr || '', biz ? r.bizNo || '' : r.pccc || '', '', '', ''];
      o.items.forEach(it => row.push(it.nameEn || it.name || '', it.qty, it.price));
      while (row.length < head.length) row.push('');
      rows.push(row);
    });
    // 아름과 같은 꼴: HTML 표를 엑셀(.xls)로 내려받음 — 「매니패스트_날짜.xls」
    const html = '<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"><style>body, th, td { mso-number-format:\\@; } td.head { background-color:#BADFEC; }</style></head><body><table border="1">' +
      rows.map((r, i) => '<tr>' + r.map(v => `<td${i ? '' : ' class="head"'}>${esc(v == null ? '' : v)}</td>`).join('') + '</tr>').join('') + '</table></body></html>';
    ADM.lastDownload = { name: '매니패스트_' + PW.today() + '.xls', rows: rows };
    saveBlob('매니패스트_' + PW.today() + '.xls', new Blob(['﻿' + html], { type: 'application/vnd.ms-excel;charset=utf-8' }));
    ADM.toast('매니패스트(' + nm + ') ' + list.length + '건을 내려받았습니다');
    return rows;
  };

  /* ================= 매니·인패킹 (위해 매니페스트 + 마크별 인보이스·패킹, zip 하나) =================
     아름 fnExcelDown 처럼 고른 주문(없으면 그 탭 목록 전체)을 엑셀로만 내려받고 상태는 바꾸지 않는다.
     칸 자리·글자는 공용 PW.shipManifestRows · PW.inPackBooks(shared/store.work.js) 가 정함 */
  const fileSafe = s => String(s || '').replace(/[\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '') || '마크없음';
  P.inPack = function (ids) {
    const list = arr(ids).map(PW.order).filter(Boolean);
    if (!list.length) return ADM.toast('매니·인패킹 대상 주문이 없습니다 · 결제완료·출고대기 0건');
    if (typeof PW.shipManifestRows !== 'function' || typeof ADM.xlsxBook !== 'function') return ADM.toast('매니·인패킹 기능을 불러오지 못했습니다. 화면을 새로 고쳐 주십시오', true);
    const co = PW.db.settings.company || {}, saved = String(co.shipperEn || ''), marks = {};
    list.forEach(o => { marks[PW.markOf(PW.member(o.memberId) || { id: o.memberId })] = 1; });
    const body = pop('매니·인패킹', 520);
    const mbox = body.closest('.modal__box'); if (mbox) { mbox.style.maxWidth = 'calc(100vw - 24px)'; mbox.style.boxSizing = 'border-box'; }   // 휴대폰 폭(390)에서도 창이 화면 안에
    body.innerHTML = `<table class="form op-c op-inpack" style="width:100%;table-layout:fixed"><colgroup><col style="width:92px"><col></colgroup>
        <tr><th>대상</th><td class="l"><b>주문 ${num(list.length)}건</b> · 마크 ${num(Object.keys(marks).length)}개</td></tr>
        <tr><th>선적예정일</th><td class="l"><input type="date" data-ship value="${esc(PW.today())}" aria-label="선적예정일"></td></tr>
        <tr><th>출발일</th><td class="l"><input type="date" data-dep value="" aria-label="출발일(광주출발날짜)"></td></tr>
        <tr><th>Shipper</th><td class="l"><input type="text" data-shipper value="${esc(saved)}" maxlength="200" placeholder="영문 상호·주소" style="width:100%;box-sizing:border-box">
          <label class="op-chk op-plainlab" data-keepwrap style="display:none"><input type="checkbox" data-keep checked> 설정(기본정보)에 저장</label></td></tr>
      </table>
      <p class="muted op-inpack__note">위해매니페스트 1개 + 마크마다 인보이스·패킹 1개를 zip 하나로 받습니다. 주문 상태는 바뀌지 않습니다.</p>
      ${FOOT('내려받기')}`;
    const inp = $('[data-shipper]', body), wrap = $('[data-keepwrap]', body);
    const keepOn = () => inp.value.trim() !== saved.trim();
    inp.oninput = () => { wrap.style.display = keepOn() ? '' : 'none'; };
    $('[data-save]', body).onclick = async () => {
      const shipDate = $('[data-ship]', body).value, departDate = $('[data-dep]', body).value, shipper = inp.value.trim();
      if (!realDate(shipDate)) return ADM.toast('선적예정일을 골라 주십시오', true);
      if (departDate && !realDate(departDate)) return ADM.toast('출발일을 다시 골라 주십시오', true);
      const now = arr(ids).map(PW.order).filter(Boolean); if (!now.length) return ADM.toast('대상 주문을 찾지 못했습니다. 목록을 새로 고쳐 주십시오', true);
      const opt = { shipDate, departDate, shipper }, ymd = shipDate.replace(/-/g, '');
      const man = PW.shipManifestRows(now.map(o => o.id), opt), books = PW.inPackBooks(now.map(o => o.id), opt);
      man.cols = [12, 22, 24, 12, 7, 6, 9, 6, 8, 8, 26, 22, 9, 15, 11, 11, 11, 9, 7, 34, 10, 8, 9, 11, 34];
      const iCols = [10, 12, 14, 16, 8, 8, 13, 9, 11, 11, 11, 8], used = {};
      const files = [['위해매니페스트_' + ymd + '.xlsx', ADM.xlsxBook([man])]];
      books.forEach(b => {
        let n = '인패킹_' + fileSafe(b.mark) + '_' + ymd, k = 2; while (used[n]) n = '인패킹_' + fileSafe(b.mark) + '_' + ymd + '_' + k++; used[n] = 1;
        files.push([n + '.xlsx', ADM.xlsxBook([Object.assign({ cols: iCols }, b.invoice), Object.assign({ cols: iCols }, b.packing), Object.assign({ cols: [16, 14, 16, 24, 18, 8, 16, 8, 10, 40, 40] }, b.pro)])]);
      });
      const name = '매니인패킹_' + ymd + '.zip', zip = await ADM.zipBlob(files);
      if (keepOn() && $('[data-keep]', body).checked) { PW.db.settings.company.shipperEn = shipper; PW.save(); }
      ADM.lastDownload = { name, blob: zip, files: files.map(f => f[0]), manifest: man, books };
      saveBlob(name, zip);
      ADM.closeModal(body);
      ADM.toast('매니·인패킹 내려받음 · 주문 ' + now.length + '건 · 마크 ' + books.length + '개');
    };
    return body;
  };

  /* ================= 4-6. 묶음 · 나눔 · 주문복사 ================= */
  const MERGEABLE = ['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'NOT_ARRIVED', 'ERR_IN'];
  P.merge = function (ids) {
    ids = arr(ids); const base = need(ids[0]); if (!base) return;
    const body = pop('묶음 배송', 1100);
    const want = ids.concat((base.mergeReq || {}).ids || []);   // 고객이 합배송(묶음)을 신청한 주문은 미리 체크
    const cand = PW.db.orders.filter(o => o.id !== base.id && o.memberId === base.memberId && o.centerId === base.centerId && o.methodId === base.methodId && MERGEABLE.indexOf(o.status) >= 0 && !o.charges.length);
    const rc = o => ((o.receiver || {}).nameKo || '') + ' · ' + ((o.receiver || {}).addr || '') + (PW.destText && PW.destText(o) ? ' · ' + PW.destText(o) : '');
    body.innerHTML = `${baseHead(base)}
      <table class="list"><tr><th><label><input type="checkbox" data-all> 주문번호</label></th><th>신청구분<br>출고여부</th><th>배송센터<br>운송방식</th><th>수취인</th><th>트래킹수<br>입고수</th><th>수량<br>총액</th><th>랙번호</th><th>입고상태<br>진행상태</th><th>일자</th></tr>
        ${cand.map(o => `<tr><td><label><input type="checkbox" data-m="${esc(o.id)}" ${want.indexOf(o.id) >= 0 ? 'checked' : ''}> <b>${esc(o.id)}</b></label>${(o.mergeReq || {}).ids && want.indexOf(o.id) >= 0 && (base.mergeReq || {}).ids ? '<br><span class="tag warn">고객 묶음 신청</span>' : ''}</td>${bundleCells(o, true)}</tr>`).join('') || '<tr><td colspan="9" class="empty">묶을 수 있는 주문 건이 없습니다</td></tr>'}</table>
      ${FOOT('묶음 저장')}
      <table class="form op-c op-tail"><tr><th>수취인이 다른 주문 묶기</th><td class="l"><select data-rcv><option value="">= 선택 안 함 (수취인·받을 곳이 같은 주문만 묶음)</option>${[base].concat(cand).map(o => `<option value="${esc(o.id)}" data-noi18n>${esc(o.id + ' · ' + rc(o))}</option>`).join('')}</select><div class="muted">받는 사람이나 받을 곳이 서로 다른 주문을 묶어야 할 때만, 묶은 주문이 쓸 수취인을 고릅니다.</div></td></tr></table>`;
    $('[data-all]', body).onchange = e => $$('[data-m]', body).forEach(c => (c.checked = e.target.checked));
    $('[data-save]', body).onclick = () => {
      const pick = [base.id].concat($$('[data-m]:checked', body).map(c => c.dataset.m)), rcv = $('[data-rcv]', body).value;
      if (pick.length < 2) return ADM.toast('주문번호를 선택하십시오', true);
      if (rcv && pick.indexOf(rcv) < 0) return ADM.toast('수취인은 묶는 주문 가운데에서 선택해 주십시오', true);
      if (!confirm('선택 주문 건과 묶음 시키시겠습니까?')) return;
      // 검사는 공용 PW.mergeOrders 가 함(같은 회원·센터·운송방식, 비용 청구 전, 수취인·받을 곳 같음). 거부 까닭을 그대로 보여 줌
      const r = PW.mergeOrders(pick, ADM.ME, rcv ? { receiverFrom: rcv, force: true } : { force: true });   // force: 아름처럼 입고완료 주문까지 묶음(비용 청구 뒤·수취인이 다른 주문은 그대로 거부)
      if (!r || r.ok === false) return ADM.toast('묶음 처리할 수 없는 주문 건입니다. ' + ((r && r.why) || ''), true);
      ADM.closeModal(body); ADM.toast('묶음 처리되었습니다 · 새 주문 ' + r.id);
    };
    return body;
  };
  P.split = function (id) {
    const o = need(id); if (!o) return;
    const body = pop('나눔 배송', 1100);
    body.innerHTML = `${baseHead(o)}
      <table class="list"><tr><th>상품번호</th><th><label><input type="checkbox" data-all> 상품번호</label></th><th>상품 이미지</th><th>SHOP MALL<br>(품목명.) 상품명</th><th>색상<br>사이즈</th><th>수량/단가<br>총액</th><th>트래킹번호<br>랙번호</th><th>입고상태</th><th>등록일<br>수정일</th></tr>
        ${o.items.map((it, i) => `<tr><td class="bold">${pno(it, i)}</td><td><input type="checkbox" data-i="${i}"><br><input type="number" class="op-n" min="1" max="${esc(it.qty)}" value="${esc(it.qty)}" data-q="${i}" aria-label="나눌 수량" disabled></td><td>${thumb(it)}</td>
          <td class="l">SITE : ${esc(it.shop || '')}<br>품목 : ${esc(it.category || '')}<br>상품명 : ${esc(it.name || '')}${it.nameEn ? ' (' + esc(it.nameEn) + ')' : ''}</td><td>${esc(it.color || '')}<br>${esc(it.size || '')}</td>
          <td><b class="red">${num(it.qty)} / ${yuan(it.price)}</b><br><b>${yuan((+it.qty || 0) * (+it.price || 0))}</b> ${sub$((+it.qty || 0) * (+it.price || 0))}</td><td><b>${esc(it.tracking || '')}</b><br>${esc(it.rack || '')}</td><td>${esc(itemState(it))}</td><td>${esc(o.created)}<br>${esc(it.arrivedAt || o.updated)}</td></tr>`).join('')}</table>
      ${FOOT('나눔 저장')}`;
    const qOpen = () => $$('[data-i]', body).forEach(c => { $(`[data-q="${c.dataset.i}"]`, body).disabled = !c.checked; });
    $('[data-all]', body).onchange = e => { $$('[data-i]', body).forEach(c => (c.checked = e.target.checked)); qOpen(); };
    $$('[data-i]', body).forEach(c => (c.onchange = qOpen));
    $('[data-save]', body).onclick = () => {
      const cur = PW.order(id), picks = $$('[data-i]:checked', body).map(c => ({ idx: +c.dataset.i, qty: Math.floor(+$(`[data-q="${c.dataset.i}"]`, body).value || 0) }));
      if (!picks.length) return ADM.toast('상품을 선택하십시오', true);
      for (const p of picks) { const it = cur.items[p.idx]; if (!it) return ADM.toast('주문서에 없는 상품이 있습니다', true); if (p.qty < 1) return ADM.toast('나누려는 상품의 수를 다시 확인하십시오 (상품번호 : ' + (p.idx + 1) + ')', true); if (p.qty > +it.qty) return ADM.toast('나눔할 수량이 초과되었으니 다시 실행하시기 바랍니다 (상품번호 : ' + (p.idx + 1) + ', 최대 ' + it.qty + ')', true); }
      if (picks.length === cur.items.length && picks.every(p => p.qty >= +cur.items[p.idx].qty)) return ADM.toast('전체 상품을 나누는 것은 불가합니다', true);
      if (!confirm('선택하신 상품 건을 나눔 하시겠습니까?')) return;
      // 수량 일부 나눔은 공용 PW.splitOrder 가 [{idx, qty}] 로 받아 줄을 쪼갬(송장·입고 상태 규칙도 공용). 거부 까닭을 그대로 보여 줌
      const r = PW.splitOrder(cur.id, picks, ADM.ME);
      if (!r || r.ok === false) return ADM.toast('나눔 처리할 수 없는 주문 건입니다. ' + ((r && r.why) || ''), true);
      ADM.closeModal(body); ADM.toast('나눔 처리되었습니다 · 새 주문 ' + r.id);
    };
    return body;
  };
  P.orderCopy = function (id) {
    const o = need(id); if (!o) return;
    if (!confirm('선택 주문 건을 복사하시겠습니까?')) return;
    let nid;
    if (PW.copyOrder) { const r = PW.copyOrder(id, ADM.ME); if (r && r.ok === false) { ADM.say(r); return; } nid = r && typeof r === 'object' ? r.id : r; }
    else {
      const c = PW._.clone;
      nid = PW.createOrder({ type: o.type, memberId: o.memberId, centerId: o.centerId, methodId: o.methodId, receiver: c(o.receiver || {}), addons: c(o.addons || []), centerMemo: o.centerMemo, autoPay: o.autoPay, coupon: '', dest: o.dest ? c(o.dest) : null, actor: ADM.ME,
        items: o.items.map(i => { const x = c(i); ['state', 'arrivedAt', 'inWeight', 'cod', 'rack', 'errReason', 'errMemo', 'errPhotos', 'errResolved', 'photos', 'subTrackings', 'log'].forEach(k => delete x[k]); x.tracking = ''; return x; }) }, true);   // 트래킹번호는 한 주문에만 있어야 해서 비움
      PW.log(nid, ADM.ME, '주문복사 / 원본 주문번호 : ' + o.id);
    }
    ADM.toast('주문을 복사했습니다 · 새 주문 ' + nid); return nid;
  };

  /* ================= 4-8. 수취인수정 (수취인주소 변경) · 반품정보 변경 ================= */
  const REQS = ['배송 전 연락 바랍니다', '부재시 휴대폰으로 연락주세요', '부재시 경비실에 맡겨주세요', '부재시 집앞에 놔주세요', '택배함에 맡겨주세요'];
  P.consignee = function (id) {
    const o = need(id); if (!o) return;
    if (!editable(o, 'receiver')) return;
    const r = o.receiver || {}, body = pop('수취인주소 변경', 1000), biz = r.kind === 'biz', m = mem(o);
    const a1 = r.addr1 != null ? r.addr1 : r.addr || '', a2 = r.addr1 != null ? r.addrDet || '' : '';   // 고객 화면이 주소·상세주소를 나눠 얹은 주문은 나눠서 보여 줌
    const pcccTag = () => (r.kind !== 'biz' && r.pccc ? (r.pcccChecked ? `<span class="tag ok" data-pccc>${r.pcccReal ? '통관부호 확인됨' : '통관부호 형식 확인'}</span>` : '<span class="tag warn" data-pccc>통관부호 미확인</span>') : '');
    body.innerHTML = `<table class="form op-c op-adrs">
        <tr><th>이름(상호)</th><td class="l"><div class="op-line"><span>한글</span><input type="text" data-k="nameKo" value="${esc(r.nameKo || '')}" class="op-must" style="width:160px"></div>
          <div class="op-line"><span>영문</span><input type="text" data-k="nameEn" value="${esc(r.nameEn || '')}" class="op-must" style="width:160px"> &nbsp; *사업자 영문명은 반드시 고쳐주세요 (한글발음나는대로 입력시 통관지연)</div></td></tr>
        <tr><th>통관구분</th><td class="l"><label class="op-chk op-plainlab"><input type="radio" name="opKind" value="person" ${biz ? '' : 'checked'}> 개인</label> &nbsp;&nbsp; <label class="op-chk op-plainlab"><input type="radio" name="opKind" value="biz" ${biz ? 'checked' : ''}> 사업자</label> &nbsp;&nbsp;
          <input type="text" data-ctms class="op-must mono" style="width:160px" placeholder="${biz ? '사업자번호' : '개인통관고유부호'}" value="${esc(biz ? r.bizNo || '' : r.pccc || '')}"></td></tr>
        <tr><th>주소 및 연락처</th><td class="l">
          <div class="op-line"><span class="w">연락처</span><input type="text" data-k="phone" value="${esc(r.phone || '')}" class="op-must" style="width:160px"></div>
          <div class="op-line"><span class="w">주소 검색</span><input type="text" data-q style="width:140px"> <button class="btn op-green" data-find>우편번호 검색</button></div>
          <div data-found></div>
          <div class="op-line"><span class="w">우편번호</span><input type="text" data-k="zip" value="${esc(r.zip || '')}" maxlength="5" class="op-must" style="width:60px" readonly></div>
          <div class="op-line"><span class="w">주소</span><input type="text" data-k="addr" value="${esc(a1)}" class="op-must" style="width:660px" readonly></div>
          <div class="op-line"><span class="w">상세주소</span><input type="text" data-k="addr2" value="${esc(a2)}" class="op-must" style="width:660px"></div>
          <div class="op-line"><span class="w"></span>* 도로명 주소를 써주세요. 지번 주소 기재 시 통관/세관에서 오류로 분류시켜 통관지연이 될 수 있습니다.</div></td></tr>
        <tr><th>배송 요청사항</th><td class="l"><select data-req>${ADM.opts(REQS, REQS.indexOf(r.memo) >= 0 ? r.memo : '', '= 직접기재')}</select>
          <input type="text" data-k="memo" value="${esc(r.memo || '')}" class="op-wide" style="margin:5px 0">
          <div>* 국내 배송기사 분께 전달하고자 하는 요청사항을 남겨주세요(예: 부재 시 휴대폰으로 연락주세요.)</div></td></tr>
      </table>${FOOT('저 장')}
      <table class="form op-c op-tail">
        <tr><th>주소 직접 입력</th><td class="l"><label class="op-chk op-plainlab"><input type="checkbox" data-manual> 우편번호·주소를 직접 입력</label><div class="muted">주소 검색에 나오지 않는 주소일 때만 씁니다. 주소 검색은 이 회원의 주소·주소록·다른 주문의 수취인 주소에서 찾습니다.</div></td></tr>
        ${pcccTag() ? `<tr><th>통관부호 확인</th><td class="l">${pcccTag()}</td></tr>` : ''}
      </table>`;
    $('[data-manual]', body).onchange = ev => { ['zip', 'addr'].forEach(k => { $(`[data-k=${k}]`, body).readOnly = !ev.target.checked; }); if (ev.target.checked) $('[data-k=zip]', body).focus(); };
    $('[data-q]', body).onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); $('[data-find]', body).click(); } };
    const kind = () => $('[name=opKind]:checked', body).value;
    $$('[name=opKind]', body).forEach(x => (x.onchange = () => { $('[data-ctms]', body).value = kind() === 'biz' ? r.bizNo || '' : r.pccc || ''; $('[data-ctms]', body).placeholder = kind() === 'biz' ? '사업자번호' : '개인통관고유부호'; }));
    $('[data-req]', body).onchange = e => { if (e.target.value) $('[data-k=memo]', body).value = e.target.value; };
    // 주소 검색: 회원 주소·주소록·이 회원의 다른 주문 수취인에서 찾음
    $('[data-find]', body).onclick = () => {
      const q = $('[data-q]', body).value.trim(), pool = [{ zip: m.zip, addr: m.addr }].concat((m.addrBook || []).map(a => ({ zip: a.zip, addr: a.addr }))).concat(PW.db.orders.filter(x => x.memberId === o.memberId).map(x => ({ zip: (x.receiver || {}).zip, addr: (x.receiver || {}).addr })));
      const seen = {}, hit = pool.filter(a => a.addr && !seen[a.addr] && (seen[a.addr] = 1) && (!q || (a.addr + ' ' + a.zip).indexOf(q) >= 0));
      $('[data-found]', body).innerHTML = hit.length ? `<ul class="op-found">${hit.slice(0, 8).map((a, i) => `<li><button class="btn" data-pick="${i}">선택</button> (${esc(a.zip || '')}) ${esc(a.addr)}</li>`).join('')}</ul>` : '<p class="op-line muted">검색된 주소가 없습니다. 우편번호와 주소를 직접 입력해 주십시오.</p>';
      $$('[data-pick]', body).forEach(b => (b.onclick = () => { const a = hit[+b.dataset.pick]; $('[data-k=zip]', body).value = a.zip || ''; $('[data-k=addr]', body).value = a.addr; $('[data-k=addr2]', body).value = ''; $('[data-found]', body).innerHTML = ''; $('[data-k=addr2]', body).focus(); }));
    };
    $('[data-save]', body).onclick = () => {
      const o = live(id); if (!o) return; const r = o.receiver || {};   // 저장 순간에 주문을 다시 찾음(팝업을 연 사이 다른 탭이 저장하면 열 때 잡은 객체는 옛것이 됨)
      const n = Object.assign({}, r, { kind: kind() }); $$('[data-k]', body).forEach(x => (n[x.dataset.k] = x.value.trim()));
      const c = $('[data-ctms]', body).value.trim(); if (n.kind === 'biz') n.bizNo = c; else n.pccc = c.toUpperCase();
      if (!editable(o, 'receiver')) return;
      if (!n.nameKo) return ADM.toast('이름(한글)을 입력하십시오', true);
      if (!n.nameEn) return ADM.toast('이름(영문)을 입력하십시오', true);
      if (!n.phone) return ADM.toast('휴대폰번호를 입력하십시오', true);
      if (!n.zip || !n.addr) return ADM.toast('우편번호 검색을 이용하여 주소를 선택하십시오.', true);
      if (!n.addr2) { $('[data-k=addr2]', body).focus(); return ADM.toast('상세주소를 입력하십시오.', true); }   // 아름 js_OrderAdrsPop_W
      if (n.kind === 'person' && !n.pccc) { $('[data-ctms]', body).focus(); return ADM.toast('개인통관고유부호를 입력하십시오.', true); }   // 아름: 통관번호 필수
      if (n.kind === 'person' && !/^P\d{12}$/.test(n.pccc)) return ADM.toast('개인통관고유부호는 P 와 숫자 12자리입니다', true);
      if (n.kind === 'biz' && !n.bizNo) return ADM.toast('사업자번호를 입력하십시오.', true);
      n.addr1 = n.addr; n.addrDet = n.addr2 || '';   // 고객 화면이 쓰는 칸(주소·상세주소)도 같이 맞춤
      if (n.addr2) n.addr = n.addr + ' ' + n.addr2;   // 한 칸으로 보는 화면(목록·운송장)을 위해 합친 주소
      delete n.addr2;
      const NM = { nameKo: '이름', nameEn: '영문 이름', kind: '통관구분', pccc: '개인통관고유부호', bizNo: '사업자번호', phone: '연락처', zip: '우편번호', addr: '주소', memo: '배송 요청사항' };
      const diff = Object.keys(NM).filter(k => String(r[k] || '') !== String(n[k] || '')).map(k => NM[k] + ' : ' + (r[k] || '') + ' → ' + (n[k] || ''));
      if (!diff.length) { ADM.closeModal(body); return ADM.toast('바뀐 내용이 없습니다'); }
      const pcccNew = n.kind === 'person' && n.pccc && (n.pccc !== r.pccc || n.nameKo !== r.nameKo || !r.pcccChecked);
      if (n.kind !== 'person' || !n.pccc || pcccNew) { n.pcccChecked = false; delete n.pcccBad; delete n.pcccWhy; delete n.pcccReal; delete n.pcccAt; }
      o.receiver = n; PW._.log(o, ADM.ME, '수취인주소 변경 / ' + diff.join(' / ')); PW.save();
      ADM.closeModal(body); ADM.toast('수취인 정보를 저장했습니다');
      // 개인통관고유부호 확인: 결과(유효·불일치)를 알리고 receiver.pcccChecked 에 남김. 조회 서버가 없으면 형식만 확인
      if (pcccNew && window.PWCustoms && window.PWCustoms.checkPccc) window.PWCustoms.checkPccc(n.nameKo, n.pccc, n.phone).then(res => {
        const cur = PW.order(o.id); if (!cur || (cur.receiver || {}).pccc !== n.pccc) return;
        if (PW.setPcccResult) PW.setPcccResult(cur.id, res, ADM.ME);   // 5차: receiver.pcccChecked·pcccReal·pcccBad·pcccWhy·pcccAt + 주문 기록 한 줄(공용)
        else { cur.receiver.pcccChecked = !!res.ok; cur.receiver.pcccReal = !!res.real; PW._.log(cur, ADM.ME, '개인통관고유부호 확인 : ' + (res.ok ? (res.real ? '유효' : '형식만 확인') : '불일치') + (res.why ? ' (' + res.why + ')' : '')); PW.save(); }
        ADM.toast('개인통관고유부호 ' + (res.ok ? (res.real ? '유효합니다' : '형식만 확인했습니다') : '불일치 — ' + (res.why || '')), !res.ok);
      }).catch(() => {});
    };
    return body;
  };
  P.returnInfo = function (id) {
    const o = need(id); if (!o) return;
    if (o.type !== 'return') return ADM.toast('반품 주문이 아닙니다 (' + o.id + ' ' + TYPE(o) + ')', true);
    if (!editable(o, 'returnInfo')) return;
    const ri = o.returnInfo || {}, rc = ri.receiver || {}, ways = PW.RETURN_WAYS || ['리턴레이블(첨부파일)', '리턴레이블(박스동봉)', '반품접수번호', '센터택배이용'], body = pop('반품정보 수정', 1000);
    body.innerHTML = `<table class="form op-c op-adrs">
        <tr><th>반품방법</th><td class="l">${ways.map(w => `<label class="op-chk op-plainlab"><input type="radio" name="opWay" value="${esc(w)}" ${(ri.way || ways[0]) === w ? 'checked' : ''}> ${esc(w)}</label>`).join(' &nbsp;&nbsp; ')}</td></tr>
        <tr><th>반품처 주소</th><td class="l">
          <div class="op-line"><span class="w">반품처 이름</span><input type="text" data-k="name" value="${esc(rc.name || '')}" style="width:140px"></div>
          <div class="op-line"><span class="w">연락처</span><input type="text" data-k="phone" value="${esc(rc.phone || '')}" style="width:140px"></div>
          <div class="op-line"><span class="w">우편번호</span><input type="text" data-k="zip" value="${esc(rc.zip || '')}" class="op-must" style="width:120px"></div>
          <div class="op-line"><span class="w">주소</span><input type="text" data-k="addr" value="${esc(rc.addr || '')}" class="op-must" style="width:700px"></div></td></tr>
        <tr><th>센터 요청사항</th><td class="l"><input type="text" data-memo class="op-wide" value="${esc(ri.memo || '')}"></td></tr>
        <tr><th>리턴레이블</th><td class="l"><input type="file" data-file> ${ri.labelFile ? `<span class="muted">등록됨: ${esc(ri.labelName || '파일')}</span>` : ''}</td></tr>
      </table>${FOOT('저 장')}`;
    let label = null; $('[data-file]', body).onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => (label = { data: rd.result, name: f.name }); rd.readAsDataURL(f); };
    $('[data-save]', body).onclick = () => {
      const o = live(id); if (!o) return; const ri = o.returnInfo || {};   // 저장 순간에 주문을 다시 찾음(팝업을 연 사이 다른 탭이 저장하면 열 때 잡은 객체는 옛것이 됨)
      if (o.type !== 'return') return ADM.toast('반품 주문이 아닙니다', true);
      const rcv = {}; $$('[data-k]', body).forEach(x => (rcv[x.dataset.k] = x.value.trim()));
      const way = $('[name=opWay]:checked', body);
      if (!way) return ADM.toast('반품방법을 선택하십시오', true);
      if (!rcv.zip) return ADM.toast('우편번호를 입력하십시오', true);
      if (!rcv.addr) return ADM.toast('주소를 입력하십시오', true);
      if (!confirm('반품신청 정보를 수정 하시겠습니까?')) return;
      const patch = { way: way.value, receiver: rcv, memo: $('[data-memo]', body).value.trim() }; if (label) { patch.labelFile = label.data; patch.labelName = label.name; }
      if (PW.setReturnInfo && o.type === 'return') { if (!ADM.say(PW.setReturnInfo(id, patch, ADM.ME))) return; }
      else { o.returnInfo = Object.assign({}, ri, patch); PW._.log(o, ADM.ME, '반품정보 변경 / 반품방법 : ' + patch.way); PW.save(); }
      ADM.closeModal(body); ADM.toast('반품정보를 저장했습니다');
    };
    return body;
  };

  /* ================= 4-7. 상품 팝업: 수정 · 추가 · Sub Tracking · 부가서비스 변경 · 센터 변경 ================= */
  /* 통관품목 선택지(아름: 「[목록통관] 가구/조명> 가구부품」). 설정의 통관 품목에서 만들고, 값은 품목 id. 품목 표에 없는 옛 품목 글자는 'cat:글자' 로 그대로 둠 */
  const cLabel = c => '[' + (c.listOk === false ? '일반통관' : '목록통관') + '] ' + c.cat + '> ' + c.name;
  const catOpts = it => {
    const list = cItems(), cur = it && it.customsId && list.filter(c => c.id === it.customsId)[0], legacy = !cur && it && it.category ? 'cat:' + it.category : '';
    if (!list.length) { const c = cats(), sel = (it && it.category) || ''; return ADM.opts((c.indexOf(sel) < 0 && sel ? c.concat([sel]) : c).map(x => ['cat:' + x, '[목록통관] ' + x]), sel ? 'cat:' + sel : '', '= 통관품목 선택'); }
    return '<option value="">= 통관품목 선택</option>' + (legacy ? `<option value="${esc(legacy)}" selected>[목록통관] ${esc(it.category)}</option>` : '') + list.map(c => `<option value="${esc(c.id)}" ${cur && cur.id === c.id ? 'selected' : ''}>${esc(cLabel(c))}</option>`).join('');
  };
  /* 고른 통관품목 → 상품 칸(category·hs·customsId·customsName·listOk). 고객 신청서와 같은 칸을 채움 */
  const catPatch = v => { if (!v) return { category: '', customsId: '', customsName: '' }; if (v.indexOf('cat:') === 0) return { category: v.slice(4) }; const c = cItems().filter(x => x.id === v)[0]; return c ? { customsId: c.id, category: c.cat, customsName: c.name, hs: c.hs || '', listOk: c.listOk !== false } : {}; };
  function bindCatSearch(root) { $$('[data-catq]', root).forEach(q => (q.oninput = () => { const s = q.closest('td').querySelector('[data-cat]'), v = q.value.trim(); if (!v) return; const hit = $$('option', s).filter(x => x.value && x.textContent.indexOf(v) >= 0)[0]; if (hit) { s.value = hit.value; s.dispatchEvent(new Event('change')); } })); }
  P.proEdit = function (id, idx) {
    const o = need(id); if (!o) return;
    if (idx == null || idx < 0 || !o.items[idx]) return P.proAdd(id);
    if (!editable(o, 'items')) return;   // 비용 청구 뒤(결제대기 이후)·출고 뒤에는 상품을 못 고침(공용 PW.canEdit)
    const it = o.items[idx], lock = it.state === 'ARRIVED' || it.state === 'PART', body = pop('상품정보 수정', 1100);
    const f = (k, cls, ph, w, extra) => `<input type="text" data-k="${k}" value="${esc(it[k] == null ? '' : it[k])}" class="${cls || ''}" placeholder="${esc(ph || '')}" style="width:${w || 200}px" ${extra || ''}>`;
    const stock = it.stockOrderId ? it.stockOrderId + ' · ' + (+it.stockIdx + 1) + '번 상품' + (it.stockShort ? ' (재고 부족)' : '') : '';
    body.innerHTML = `<table class="form op-c op-pro">
        <tr><td colspan="7" class="op-noti"><b class="red">적색 입력 항목</b>은 꼭 입력해주십시오. <b class="red">회색 입력 항목</b>은 수정을 할 수 없습니다.</td></tr>
        <tr><td rowspan="5" class="op-imgcell"><div data-img>${thumb(it)}</div><label class="btn op-green">이미지등록<input type="file" accept="image/*" data-file hidden></label></td>
          <th>트래킹번호</th><td class="l">${f('tracking', lock ? 'op-lock' : 'op-must', '트래킹번호', 250, lock ? 'disabled' : '')}</td><th>주문사이트</th><td class="l">${f('shop', 'op-must', '주문사이트', 170)}</td><th>오더번호</th><td class="l">${f('shopOrderNo', '', '쇼핑몰 오더번호', 220)}</td></tr>
        <tr><th>상품명</th><td colspan="5" class="l">${f('nameEn', 'op-must', '영문 상품명', 820)}</td></tr>
        <tr><th>통관품목</th><td colspan="5" class="l"><input type="text" data-catq placeholder="통관품목 검색" style="width:230px"> <select data-cat style="width:580px">${catOpts(it)}</select></td></tr>
        <tr><th>색상</th><td class="l">${f('color', 'op-must', '색상', 250)}</td><th>사이즈</th><td class="l">${f('size', '', '사이즈', 170)}</td><th>입고상태</th><td class="l bold">${esc(itemState(it))}</td></tr>
        <tr><th>수량 / 단가</th><td class="l"><input type="number" min="1" data-k="qty" value="${esc(it.qty)}" class="op-must" placeholder="수량" style="width:64px"> 개 / ¥ <input type="number" min="0" step="0.01" data-k="price" value="${esc(it.price)}" class="op-must" placeholder="단가" style="width:96px"></td><th>상품URL</th><td colspan="3" class="l">${f('url', '', '상품 URL', 500)}</td></tr>
      </table>${FOOT('저 장')}
      <table class="form op-c op-tail">
        <tr><th>상품명(한글)</th><td class="l">${f('name', '', '', 280)}</td><th>브랜드/셀러</th><td class="l">${f('brand', '', '', 170)}</td><th>바코드번호</th><td class="l">${f('barcode', 'mono', '', 170)}</td></tr>
        <tr><th>중국 택배사</th><td class="l"><select data-k="carrier">${ADM.opts(PW.CN_CARRIERS, it.carrier || '', '= 선택')}</select></td><th>HS</th><td class="l">${f('hs', 'mono', '', 170)}</td><th>이미지 URL</th><td class="l">${f('img', '', '', 170)}</td></tr>
        <tr><th>자체관리코드</th><td class="l">${f('code', 'mono', '', 170)}</td><th>중국 내 배송비</th><td class="l">¥ <input type="number" min="0" step="0.01" data-k="cnShip" value="${esc(it.cnShip == null ? '' : it.cnShip)}" style="width:96px"></td><th>재고 연결</th><td class="l">${esc(stock) || '<span class="muted">없음</span>'}</td></tr>
        <tr><th>판매자 요청사항</th><td colspan="5" class="l">${f('sellerMsg', '', '', 820)}</td></tr>
      </table>`;
    bindCatSearch(body);
    $('[data-cat]', body).onchange = e => { const p = catPatch(e.target.value); if (p.hs !== undefined) $('[data-k=hs]', body).value = p.hs; };
    $('[data-file]', body).onchange = e => { const fl = e.target.files[0]; if (!fl) return; const rd = new FileReader(); rd.onload = () => { $('[data-k=img]', body).value = rd.result; $('[data-img]', body).innerHTML = `<img class="op-thumb" src="${esc(rd.result)}" alt="">`; }; rd.readAsDataURL(fl); };
    $('[data-save]', body).onclick = () => {
      const v = {}; $$('[data-k]', body).forEach(x => (v[x.dataset.k] = x.value.trim()));
      const cat = $('[data-cat]', body).value;
      if (!v.name && !v.nameEn) return ADM.toast('상품명을 입력하십시오(영문을 입력해주십시오)', true);
      if (!cat) return ADM.toast('통관품목을 선택하십시오', true);
      if (!(Math.floor(+v.qty) >= 1)) return ADM.toast('수량을 입력하십시오(최소 수량은 1입니다)', true);
      if (!(+v.price >= 0.1)) return ADM.toast('단가를 입력하십시오(단가는 최소 0.1입니다)', true);
      v.qty = Math.floor(+v.qty); v.price = r2(v.price); if (v.cnShip === '') delete v.cnShip; else v.cnShip = r2(v.cnShip);
      if (lock) delete v.tracking;   // 입고된 상품의 트래킹번호는 못 바꿈(회색 칸)
      const cp = catPatch(cat); if (cp.hs !== undefined && v.hs) delete cp.hs;   // HS 를 손으로 적었으면 그 값
      const patch = Object.assign({}, v, cp);
      // 공용 PW.updateItem: 고칠 수 있는 주문인지·트래킹번호 겹침을 검사하고 바뀐 칸을 주문로그·상품로그에 남김
      const r = PW.updateItem(o.id, idx, patch, ADM.ME);
      if (!r || r.ok === false) return ADM.toast((r && r.why) || '해당 상품은 수정이 불가한 상태입니다', true);
      ADM.closeModal(body); ADM.toast(r.changed && !r.changed.length ? '바뀐 내용이 없습니다' : '상품 정보를 저장했습니다');
    };
    return body;
  };
  P.proAdd = function (id) {
    const o = need(id); if (!o) return;
    if (!editable(o, 'items')) return;
    const body = pop('상품정보 추가', 1100), blank = () => ({ tracking: '', shop: '', shopOrderNo: '', nameEn: '', cat: '', qty: '', price: '', url: '', color: '', size: '', img: '' }); let rows = [blank()];
    const read = () => { $$('[data-row]', body).forEach((t, i) => { $$('[data-k]', t).forEach(x => (rows[i][x.dataset.k] = x.value.trim())); rows[i].cat = $('[data-cat]', t).value; }); };
    function sum() { read(); $('[data-o=q]', body).textContent = num(rows.reduce((s, r) => s + (+r.qty || 0), 0)); $('[data-o=a]', body).textContent = f2(rows.reduce((s, r) => s + (+r.qty || 0) * (+r.price || 0), 0)); }
    function draw() {
      const f = (r, k, cls, ph, w, type) => `<input type="${type || 'text'}" ${type === 'number' ? 'min="0" step="0.01"' : ''} data-k="${k}" value="${esc(r[k])}" class="${cls || ''}" placeholder="${esc(ph)}" style="width:${w}px">`;
      body.innerHTML = rows.map((r, i) => `<table class="form op-c op-pro" data-row="${i}">
          <tr><td rowspan="5" class="op-imgcell"><div data-img>${thumb(r)}</div><label class="btn op-green">이미지등록<input type="file" accept="image/*" data-file="${i}" hidden></label><input type="hidden" data-k="img" value="${esc(r.img)}"></td>
            <th>트래킹번호</th><td class="l">${f(r, 'tracking', 'op-must', '트래킹번호', 250)}</td><th>주문사이트</th><td class="l">${f(r, 'shop', '', '주문사이트', 170)}</td><th>오더번호</th><td class="l">${f(r, 'shopOrderNo', '', '쇼핑몰 오더번호', 220)}</td></tr>
          <tr><th>상품명</th><td colspan="5" class="l">${f(r, 'nameEn', 'op-must', '영문 상품명', 820)}</td></tr>
          <tr><th>통관품목</th><td colspan="5" class="l"><input type="text" data-catq placeholder="통관품목 검색" style="width:230px"> <select data-cat style="width:580px">${catOpts(null)}</select></td></tr>
          <tr><th>수량 / 단가</th><td class="l">${f(r, 'qty', 'op-must', '수량', 80, 'number')} 개 / ¥ ${f(r, 'price', 'op-must', '단가', 100, 'number')}</td><th>상품URL</th><td colspan="3" class="l">${f(r, 'url', '', '상품 URL', 500)}</td></tr>
          <tr><th>색상</th><td class="l">${f(r, 'color', '', '색상', 250)}</td><th>사이즈</th><td class="l">${f(r, 'size', '', '사이즈', 170)}</td><th>입고상태</th><td><button class="btn" data-copy="${i}">복사</button> <button class="btn" data-add="${i}">추가</button> <button class="btn red" data-del="${i}">삭제</button></td></tr>
        </table>`).join('') + `<div class="op-sumbar">총수량 &nbsp; <b class="red" data-o="q">0</b> 개 &nbsp;&nbsp; / &nbsp;&nbsp; 총금액 &nbsp; ¥ <b class="red" data-o="a">0</b></div>${FOOT('저 장')}`;
      $$('[data-row]', body).forEach((t, i) => { $('[data-cat]', t).value = rows[i].cat || ''; });
      bindCatSearch(body);
      $$('[data-k="qty"],[data-k="price"]', body).forEach(x => (x.oninput = sum));
      $$('[data-file]', body).forEach(x => (x.onchange = e => { const fl = e.target.files[0]; if (!fl) return; const rd = new FileReader(); rd.onload = () => { read(); rows[+x.dataset.file].img = rd.result; draw(); }; rd.readAsDataURL(fl); }));
      $$('[data-copy]', body).forEach(b => (b.onclick = () => { read(); const c = Object.assign({}, rows[+b.dataset.copy]); c.tracking = ''; rows.splice(+b.dataset.copy + 1, 0, c); draw(); }));
      $$('[data-add]', body).forEach(b => (b.onclick = () => { read(); rows.splice(+b.dataset.add + 1, 0, blank()); draw(); }));
      $$('[data-del]', body).forEach(b => (b.onclick = () => { read(); if (rows.length < 2) return ADM.toast('더이상 삭제할 수 없습니다. 상품은 최소 1개는 있어야 합니다', true); rows.splice(+b.dataset.del, 1); draw(); }));
      $('[data-save]', body).onclick = () => {
        read(); const seen = {};
        for (let i = 0; i < rows.length; i++) { const r = rows[i], n = '#' + (i + 1) + ' ';
          if (!r.nameEn) return ADM.toast(n + '상품명을 입력하십시오(영문을 입력해주십시오)', true);
          if (!r.cat) return ADM.toast(n + '통관품목을 선택하십시오', true);
          if (!(+r.qty >= 1)) return ADM.toast(n + '수량을 입력하십시오(최소 수량은 1입니다)', true);
          if (!(+r.price >= 0.1)) return ADM.toast(n + '단가를 입력하십시오(단가는 최소 0.1입니다)', true);
          if (r.tracking) { const k = PW.norm(r.tracking), hit = PW.findByTracking(r.tracking); if (hit) return ADM.toast(n + '입력하신 트래킹 번호는 이미 사용중입니다 (주문 ' + hit.order.id + ')', true); if (seen[k]) return ADM.toast(n + '같은 트래킹번호를 두 번 넣었습니다', true); seen[k] = 1; } }
        if (!confirm('상품을 추가하시겠습니까?')) return;
        let n = 0;
        for (const r of rows) {   // 공용 PW.addItem 이 고칠 수 있는 주문인지(결제 뒤 거부)·트래킹번호 겹침을 검사
          const item = Object.assign({ shop: r.shop, shopOrderNo: r.shopOrderNo, tracking: r.tracking, carrier: '', name: r.nameEn, nameEn: r.nameEn, category: '기타', hs: '', qty: Math.floor(+r.qty), price: r2(r.price), color: r.color, size: r.size, url: r.url, img: r.img }, catPatch(r.cat));
          const x = PW.addItem(id, item, ADM.ME); if (!x || x.ok === false) { ADM.toast((x && x.why) || '상품을 추가하지 못했습니다', true); break; }
          n++;
        }
        if (n) { ADM.closeModal(body); ADM.toast('상품 ' + n + '건을 추가했습니다'); }
      };
      sum();
    }
    draw();
    return body;
  };
  P.subTrk = function (id, idx) {
    const o = need(id); if (!o) return; const it = o.items[idx]; if (!it) return ADM.toast('상품을 찾을 수 없습니다', true);
    if (!editable(o, 'items')) return;   // 결제 뒤에는 Sub Tracking 도 못 바꿈
    const body = pop('Sub Tracking 등록', 900);
    const save = (list, msg) => {   // 겹침(대표 송장·같은 주문 다른 상품·다른 주문)·입고 뒤 변경 검사는 공용 PW.setSubTrackings 가 하고, 까닭을 그대로 보여 줌
      const cur = PW.order(id); if (!cur || !editable(cur, 'items')) return false;
      const r = PW.setSubTrackings(id, idx, list, ADM.ME); if (!r || r.ok === false) { ADM.toast((r && r.why) || '해당 상품은 서브트래킹번호가 등록 불가한 상태입니다', true); return false; }
      ADM.toast(msg); return true;
    };
    function draw() {
      const now = PW.order(id), cur = ((now && now.items[idx]) || it).subTrackings || [];   // 다시 그릴 때마다 지금 자료에서 읽음
      body.innerHTML = `<table class="form op-c"><tr><th>Sub Tracking</th><td class="l"><input type="text" data-s placeholder="Sub Tracking Number" class="op-wide"></td></tr></table>${FOOT('저 장')}
        ${cur.length ? `<table class="list" style="margin-top:12px"><tr><th>No</th><th>등록된 Sub Tracking</th><th></th></tr>${cur.map((s, i) => `<tr><td>${i + 1}</td><td class="mono">${esc(s)}</td><td><button class="btn red" data-del="${i}">삭제</button></td></tr>`).join('')}</table>` : ''}`;
      $('[data-save]', body).onclick = () => { const v = $('[data-s]', body).value.trim(); if (!v) return ADM.toast('서브트래킹번호를 입력하십시오', true); if (cur.some(s => PW.norm(s) === PW.norm(v))) return ADM.toast('이미 등록된 트래킹번호입니다 (' + v + ')', true); if (save(cur.concat([v]), 'Sub Tracking 을 등록했습니다')) draw(); };
      $('[data-s]', body).onkeydown = e => { if (e.key === 'Enter') $('[data-save]', body).click(); };
      $$('[data-del]', body).forEach(b => (b.onclick = () => { if (!confirm('삭제하시겠습니까?')) return; if (save(cur.filter((_, i) => i !== +b.dataset.del), 'Sub Tracking 을 삭제했습니다')) draw(); }));
    }
    draw();
    return body;
  };
  P.svcEdit = function (id) {
    const o = need(id); if (!o) return;
    if (!editable(o, 'addons')) return;
    const body = pop('부가서비스 수정', 1000), has = c => (o.addons || []).filter(a => a.code === c)[0];
    const G = [['검수옵션', /검수|촬영|실사/], ['포장옵션', /포장|성형|에어캡/], ['제거옵션', /제거/], ['통관옵션', /통관/]], used = {};
    const list = PW.db.settings.addons.filter(a => a.code !== 'MULTIBOX' && a.code !== 'ISLAND');
    const byArum = l => l.map((a, i) => [svcRank(a), i, a]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(x => x[2]);
    // 아름 팝업의 고객 선택 10개(일반검수·정밀검수 / 박스성형·포장보완 / 신발박스·의류박스·영수증 및 라벨 제거 / 간이통관·간이통관(본인선택)·사업자통관)만 아름 4묶음에, 나머지 우리 항목은 표 맨 끝에 같은 묶음 이름으로
    const inArum = a => svcRank(a) < 99 && a.name !== '통관수수료';
    const groups = G.map(g => [g[0], byArum(list.filter(a => inArum(a) && !used[a.code] && (g[1].test(a.name) || (g[0] === '검수옵션' && a.code === 'PHOTO')) && (used[a.code] = 1)))]);
    const ours = G.map(g => [g[0] + ' 추가', list.filter(a => !used[a.code] && (g[1].test(a.name) || (g[0] === '검수옵션' && a.code === 'PHOTO')) && (used[a.code] = 1))]).filter(g => g[1].length); const etc = list.filter(a => !used[a.code]); if (etc.length) ours.push(['기타옵션', etc]);
    const optRow = g => `<tr><th>${g[0]}</th><td class="l"><div class="op-opts">${g[1].map(a => { const h = has(a.code); return `<label class="op-chk"><input type="checkbox" data-a="${esc(a.code)}" ${h ? 'checked' : ''}> ${esc(a.name)} <b class="op-price">(${won(a.price)})</b>${a.perQty ? ` <input type="number" min="1" class="op-n" data-aq="${esc(a.code)}" value="${h ? Math.max(1, +h.qty || 1) : 1}" title="수량">` : ''}</label>`; }).join('')}</div></td></tr>`;
    const coupons = PW.myCoupons ? PW.myCoupons(o.memberId, true) : [];
    body.innerHTML = `${sec('부가서비스')}<table class="form op-c">
        <tr><th>출고요청 방식</th><td class="l"><label class="op-chk"><input type="radio" name="opAuto" value="1" ${o.autoPay ? 'checked' : ''}> 자동결제</label> &nbsp;&nbsp; <label class="op-chk"><input type="radio" name="opAuto" value="0" ${o.autoPay ? '' : 'checked'}> 수동결제</label></td></tr>
        ${groups.map(optRow).join('')}
        <tr><th>쿠폰사용</th><td class="l"><select data-coupon><option value="">= 선택</option>${coupons.map(c => `<option value="${esc(c.id)}" ${o.coupon === c.id ? 'selected' : ''}>${esc(c.name || c.title || c.id)}${PW.couponText ? ' (' + esc(PW.couponText(c)) + ')' : ''}</option>`).join('')}</select></td></tr>
        <tr><th>물류센터 요청사항</th><td class="l"><input type="text" data-memo class="op-wide" value="${esc(o.centerMemo || '')}"></td></tr>
        ${ours.length ? `<tr class="op-ourhead"><td colspan="2">포스트윙 추가 부가서비스 (아름 팝업에 없는 항목)</td></tr>` + ours.map(optRow).join('') : ''}
      </table>${FOOT('저 장')}`;
    $('[data-save]', body).onclick = () => {
      const o = live(id); if (!o) return;   // 저장 순간에 주문을 다시 찾음(팝업을 연 사이 다른 탭이 저장하면 열 때 잡은 객체는 옛것이 됨)
      // 수량 칸이 없는 항목은 주문에 있던 값(수량 포함)을 그대로 둠 — 「기본검수×4」가 그대로 [저 장]만 눌러도 지워지던 것(4차 q2 표1-2). 팝업에 안 보이는 항목(멀티박스·도서산간)도 그대로
      const was = c => (o.addons || []).filter(a => a.code === c)[0], shown = {}; $$('[data-a]', body).forEach(c => (shown[c.dataset.a] = 1));
      const ad = $$('[data-a]:checked', body).map(c => { const q = $(`[data-aq="${c.dataset.a}"]`, body), w = was(c.dataset.a); return q ? Object.assign({}, w || {}, { code: c.dataset.a, qty: Math.max(1, +q.value || 1) }) : w ? Object.assign({}, w) : { code: c.dataset.a }; })
        .concat((o.addons || []).filter(a => !shown[a.code]).map(a => Object.assign({}, a)));
      const auto = $('[name=opAuto]:checked', body).value === '1', memo = $('[data-memo]', body).value.trim(), cp = $('[data-coupon]', body).value;
      const nm = l => l.map(a => ((PW.addon(a.code) || {}).name || a.code) + (a.qty > 1 ? '×' + a.qty : '')).sort().join(', ') || '없음', diff = [];
      if (nm(o.addons || []) !== nm(ad)) diff.push('부가서비스 : ' + nm(o.addons || []) + ' → ' + nm(ad));
      if (!!o.autoPay !== auto) diff.push('출고요청 방식 : ' + (o.autoPay ? '자동결제' : '수동결제') + ' → ' + (auto ? '자동결제' : '수동결제'));
      if ((o.centerMemo || '') !== memo) diff.push('물류센터 요청사항 : ' + (o.centerMemo || '') + ' → ' + memo);
      if ((o.coupon || '') !== cp) diff.push('쿠폰사용 : ' + (o.coupon || '없음') + ' → ' + (cp || '없음'));
      if (cp && !auto) return ADM.toast('쿠폰을 사용하시려면 예치금 자동결제를 선택하십시오', true);
      if (diff.length) {
        if (nm(o.addons || []) !== nm(ad) && PW.setAddons) { const r = PW.setAddons(o.id, ad, ADM.ME); if (!r || r.ok === false) return ADM.toast((r && r.why) || '부가서비스를 저장하지 못했습니다', true); diff.shift(); }   // 부가서비스는 공용 함수가 검사·기록
        else if (nm(o.addons || []) !== nm(ad)) o.addons = ad;
        const cur = PW.order(o.id); cur.autoPay = auto; cur.centerMemo = memo; cur.coupon = cp; if (diff.length) PW._.log(cur, ADM.ME, '부가서비스 수정 / ' + diff.join(' / ')); PW.save();
        diff.push('');
      }
      ADM.closeModal(body); ADM.toast(diff.length ? '부가서비스를 저장했습니다' : '바뀐 내용이 없습니다');
    };
    return body;
  };
  P.centerEdit = function (id) {
    const o = need(id); if (!o) return;
    const body = pop('배송센터 수정', 1000), cs = PW.db.settings.centers, ms = Object.keys(PW.METHODS);
    body.innerHTML = `<table class="form op-c">
        <tr><th>배송센터</th><td class="l">${cs.map(c => `<label class="op-chk"><input type="radio" name="opCenter" value="${esc(c.id)}" ${c.id === o.centerId ? 'checked' : ''}> ${flag(c)} ${esc(cname(c.id))}</label>`).join(' &nbsp;&nbsp; ')}</td><th>도착센터</th><td class="l bold">${FLAG.KR} 대한민국 - ${esc(short(arrive().name))}</td></tr>
        <tr><th>운송방식</th><td colspan="3" class="l">${ms.map(k => `<label class="op-chk op-plainlab"><input type="radio" name="opMethod" value="${k}" ${k === o.methodId ? 'checked' : ''}> ${esc(mname(k))}</label>`).join(' &nbsp;&nbsp; ')}</td></tr>
      </table>${FOOT('저 장')}`;
    // 고른 센터가 하지 않는 운송방식은 흐리게(고를 수는 있으나 저장 때 공용 검사가 거부하고 까닭을 알림)
    const mark = () => { const cen = PW.center(($('[name=opCenter]:checked', body) || {}).value); $$('[name=opMethod]', body).forEach(x => { const off = !!(cen && cen.methods && cen.methods.indexOf(x.value) < 0); x.closest('label').classList.toggle('op-off', off); x.closest('label').title = off ? cname(cen.id) + ' 센터는 ' + mname(x.value) + ' 운송을 하지 않습니다' : ''; }); };
    $$('[name=opCenter]', body).forEach(x => (x.onchange = mark)); mark();
    $('[data-save]', body).onclick = () => {
      const o = live(id); if (!o) return;   // 저장 순간에 주문을 다시 찾음(팝업을 연 사이 다른 탭이 저장하면 열 때 잡은 객체는 옛것이 됨)
      const cEl = $('[name=opCenter]:checked', body), mEl = $('[name=opMethod]:checked', body);
      if (!cEl) return ADM.toast('배송센터를 선택하십시오', true);
      if (!mEl) return ADM.toast('운송방식을 선택하십시오', true);
      const c = cEl.value, mth = mEl.value;
      if (c === o.centerId && mth === o.methodId) { ADM.closeModal(body); return ADM.toast('바뀐 내용이 없습니다'); }
      // 공용 검사: 그 센터가 하는 운송방식인지(PW.checkCenterMethod) · 바꿀 수 있는 주문인지(PW.canEdit 'center') — 거부 까닭을 그대로 보여 줌
      let r;
      if (PW.setCenter) r = PW.setCenter(o.id, c, mth, ADM.ME);
      else { const cen = PW.center(c); if (cen && cen.methods && cen.methods.indexOf(mth) < 0) r = { ok: false, why: cname(c) + ' 센터는 ' + mname(mth) + ' 운송을 하지 않습니다' }; else if (o.charges.length) r = { ok: false, why: '비용이 책정된 주문은 센터·운송방식을 바꿀 수 없습니다' }; else { PW._.log(o, ADM.ME, '배송센터 수정 / 배송센터 : ' + cname(o.centerId) + ' → ' + cname(c) + ' / 운송방식 : ' + method(o) + ' → ' + mname(mth)); o.centerId = c; o.methodId = mth; PW.save(); r = { ok: true }; } }
      if (!r || r.ok === false) return ADM.toast((r && r.why) || '배송센터를 저장하지 못했습니다', true);
      ADM.closeModal(body); ADM.toast('배송센터를 저장했습니다');
    };
    return body;
  };

  /* ================= 고객메모 (목록 줄의 [고객메모]: 배송 요청·물류센터 요청사항 보기·수정) ================= */
  P.custMemo = function (id) {
    const o = need(id); if (!o) return;
    const lock0 = PW.canEdit ? PW.canEdit(o, 'receiver', 'admin') : { ok: true };
    const body = pop('고객메모 - ' + o.id, 760), svc = (o.addons || []).map(a => { const d = PW.addon(a.code); return d ? d.name + (a.qty > 1 ? ' × ' + a.qty : '') : ''; }).filter(Boolean).join(', ');
    body.innerHTML = `<table class="form op-c">
        <tr><th>부가서비스</th><td class="l">${esc(svc)}</td></tr>
        ${PW.destText(o) ? `<tr><th>받을 곳</th><td class="l">${esc(PW.destText(o))}${o.dest && o.dest.memo ? ' · ' + esc(o.dest.memo) : ''}</td></tr>` : ''}
        <tr><th>물류센터 요청사항</th><td class="l"><textarea data-k="centerMemo" rows="4" ${lock0.ok ? '' : 'readonly class="op-lock" title="' + esc(lock0.why || '') + '"'}>${esc(o.centerMemo || '')}</textarea></td></tr>
        <tr><th>배송 요청사항</th><td class="l"><input type="text" data-k="rmemo" class="op-wide${lock0.ok ? '' : ' op-lock'}" value="${esc((o.receiver || {}).memo || '')}" ${lock0.ok ? '' : 'readonly title="' + esc(lock0.why || '') + '"'}></td></tr>
        <tr><th>관리자메모</th><td class="l"><textarea data-k="adminMemo" rows="3">${esc(o.adminMemo || '')}</textarea></td></tr>
      </table>${FOOT('저 장')}
      ${lock0.ok ? '' : `<p class="note" data-lockwhy>${esc(lock0.why || '')} — 배송 요청사항·물류센터 요청사항은 고칠 수 없고 관리자메모만 저장됩니다.</p>`}`;
    $('[data-save]', body).onclick = () => {
      const o = live(id); if (!o) return;   // 저장 순간에 주문을 다시 찾음(팝업을 연 사이 다른 탭이 저장하면 열 때 잡은 객체는 옛것이 됨)
      const v = {}; $$('[data-k]', body).forEach(x => (v[x.dataset.k] = x.value.trim())); const diff = [];
      const lk = PW.canEdit ? PW.canEdit(o, 'receiver', 'admin') : { ok: true };   // 저장 순간에 다시 검사(연 뒤에 출고됐을 수 있음)
      if (!lk.ok && (v.centerMemo !== (o.centerMemo || '') || v.rmemo !== ((o.receiver || {}).memo || ''))) return ADM.toast((lk.why || '수정할 수 없는 상태입니다') + ' — 배송 요청사항·물류센터 요청사항은 고칠 수 없습니다', true);
      if (v.centerMemo !== (o.centerMemo || '')) { diff.push('물류센터 요청사항 : ' + (o.centerMemo || '') + ' → ' + v.centerMemo); o.centerMemo = v.centerMemo; }
      if (v.rmemo !== ((o.receiver || {}).memo || '')) { diff.push('배송 요청사항 : ' + ((o.receiver || {}).memo || '') + ' → ' + v.rmemo); o.receiver = Object.assign({}, o.receiver, { memo: v.rmemo }); }
      if (v.adminMemo !== (o.adminMemo || '')) { diff.push('관리자메모 : ' + (o.adminMemo || '') + ' → ' + v.adminMemo); o.adminMemo = v.adminMemo; }
      if (diff.length) { PW._.log(o, ADM.ME, '메모 수정 / ' + diff.join(' / ')); PW.save(); }
      ADM.closeModal(body); ADM.toast(diff.length ? '메모를 저장했습니다' : '바뀐 내용이 없습니다');
    };
    return body;
  };

  /* ================= 4-9. 주문로그 · 상품로그 · 주문 문의 · 사전 주문 · 통관조회 · 실사 ================= */
  function logPop(title, rows) {
    const body = pop(title, 1000);
    const cont = t => { const p = String(t).split(/ \/ | · /); return `<div class="op-log__h">${esc(p[0])}</div>${p.length > 1 ? `<div class="op-log__b">${p.slice(1).map(esc).join('<br>')}</div>` : ''}`; };
    body.innerHTML = `<table class="list op-log"><tr><th style="width:8%">No</th><th style="width:15%">작업자</th><th>내용</th><th style="width:12%">등록일</th></tr>${rows.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.actor)}</td><td class="l op-log__c">${cont(l.text)}</td><td>${esc(l.at)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">로그가 없습니다</td></tr>'}</table>${FOOT()}`;
    return body;
  }
  P.orderLog = function (id) { const o = need(id); if (!o) return; return logPop('주문 로그 - ' + o.id, (o.log || []).slice().reverse()); };
  P.proLog = function (id, idx) {
    const o = need(id); if (!o) return; const it = o.items[idx]; if (!it) return ADM.toast('상품을 찾을 수 없습니다', true);
    const keys = [it.name, it.nameEn, it.tracking].concat(it.subTrackings || []).filter(Boolean), seen = {};
    const rows = (it.log || []).concat((o.log || []).filter(l => keys.some(k => l.text.indexOf(k) >= 0))).filter(l => { const k = l.at + '|' + l.text; if (seen[k]) return false; seen[k] = 1; return true; });
    rows.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
    return logPop('상품 로그 - 상품번호 : ' + pno(it, idx), rows);
  };
  P.chat = function (id) {
    if (!need(id)) return;
    const body = pop('주문문의', 1100); let draft = '', ed = null;
    const msgHtml = c => (c.html ? cleanHtml(c.html) : esc(c.text).replace(/\n/g, '<br>'));   // 편집기로 쓴 글(c.html)은 걸러서, 그 밖의 글은 글자 그대로
    function draw(keepSms) {
      const o = PW.order(id), m = mem(o), chats = PW.chats(id), noTrk = o.items.filter(i => !i.tracking && !i.srcTracking && i.state !== 'ARRIVED').length;
      if (chats.some(c => c.from === 'member' && !c.read)) setTimeout(() => { if (PW.markChatsRead) PW.markChatsRead(id); else { PW.chats(id).forEach(c => { if (c.from === 'member') c.read = true; }); PW.save(); } }, 0);
      body.innerHTML = `${baseHead(o)}
        <table class="list" style="margin-top:14px"><tr><th>번호</th><th>이미지</th><th>[통관품목]<br>상품명</th><th>[브랜드/셀러]<br>상품코드</th><th>[Tracking No]<br>Order No</th><th>[색상]<br>사이즈</th><th>단가 * 수량<br>합계</th><th>[랙번호]<br>이전 랙번호</th><th>입고상태</th></tr>
          ${o.items.map((it, i) => `<tr><td>${pno(it, i)}</td><td>${thumb(it)}</td><td class="l">[${esc(it.category || '')}]<br><span class="blue" data-noi18n>${esc(it.nameEn || it.name || '')}</span></td><td>[${esc(it.brand || '')}]<br>${esc(it.code || '')}</td><td><b>[${esc(it.tracking || '')}]</b><br>${esc(it.shopOrderNo || '')}</td><td><b>[${esc(it.color || '')}]</b><br><b>${esc(it.size || '')}</b></td>
            <td class="r">${yuan(it.price)} * ${num(it.qty)}<br><b>${yuan((+it.qty || 0) * (+it.price || 0))}</b> ${sub$((+it.qty || 0) * (+it.price || 0))}</td><td>[${esc(it.rack || '')}]<br>${esc(it.prevRack || '')}</td><td class="bold">${esc(itemState(it))}</td></tr>`).join('')}</table>
        <div class="op-chat">${chats.map(c => `<div class="op-msg"><div class="op-msg__d">${esc(c.at)}</div><div class="op-msg__n">${c.from === 'member' ? esc(m.name) : '<span class="blue">' + esc(c.by || '관리자') + '</span>'}</div><div class="op-msg__t">${msgHtml(c)}</div><button class="btn red" data-del="${esc(c.id)}">삭제</button></div>`).join('')}</div>
        ${editorHtml()}
        ${FOOT('전송', sms('N'))}
        ${noTrk && ['TEMP', 'REQ', 'IN_PROG', 'NOT_ARRIVED'].indexOf(o.status) >= 0 ? `<p class="note op-noprint" data-trkrow>트래킹번호가 없는 상품 ${noTrk}개 <button class="btn" data-trkask>트래킹 입력 요청 알림 보내기</button></p>` : ''}`;
      if (keepSms) $('[data-sms]', body).value = keepSms;
      ed = bindEditor(body, () => { draft = ed.el.innerHTML; }); if (draft) ed.set(draft);
      $$('[data-del]', body).forEach(b => (b.onclick = () => { if (!confirm('해당 내용을 삭제 하시겠습니까?')) return; if (PW.deleteChat) PW.deleteChat(b.dataset.del); else { PW.db.chats = PW.db.chats.filter(c => c.id !== b.dataset.del); PW.save(); } draw($('[data-sms]', body).value); }));
      const ta = $('[data-trkask]', body);
      if (ta) ta.onclick = () => { if (!confirm('트래킹번호 입력 요청 알림을 보내시겠습니까?')) return; const r = PW.orderNotice ? PW.orderNotice(id, 'TRK_ASK', {}, { by: ADM.ME }) : null; ADM.toast(r && r.ok !== false && r.id ? '트래킹 입력 요청 알림을 보냈습니다' : '알림을 보내지 않았습니다 — ' + ((r && r.why) || '알림 틀(TRK_ASK)이 꺼져 있거나 없습니다'), !(r && r.ok !== false && r.id)); };
      $('[data-save]', body).onclick = () => {
        const sv = $('[data-sms]', body).value, rich = ed.rich(), t = ed.text() || (ed.hasImg() ? '(사진)' : ''), html = rich ? ed.html() : '';
        if (!t) return ADM.toast('내용을 입력하십시오', true);
        if (!live(id)) return;
        // 같은 답변이 연달아 등록되는 것을 막음: 바로 앞 글이 같은 관리자 답변이면 한 번 더 물음
        const prev = PW.chats(id).slice(-1)[0];
        if (prev && prev.from !== 'member' && prev.text === t && (prev.html || '') === html && !confirm('바로 앞 답변과 같은 내용입니다.\n한 번 더 등록하시겠습니까?')) return;
        if (!confirm('해당 내용을 등록 하시겠습니까?')) return;
        draft = ''; ed.clear();   // 입력 칸을 먼저 비움 — 저장 알림(PW.on)으로 다시 그려질 때 보낸 글이 되살아나지 않게
        const n0 = PW.db.notices.length;
        // 「SMS 발송」이면 알림 한 건(공용 계층의 문의 답변 알림), 「SMS 발송안함」이면 0건
        withSms(sv === 'Y', () => PW.addChat(id, 'admin', t)); const last = PW.chats(id).slice(-1)[0]; if (last && last.from === 'admin' && last.text === t) { last.by = ADM.ME; if (html) last.html = html; PW.save(); }
        if (sv === 'Y' && PW.db.notices.length === n0) sendSms(PW.order(id), 'CHAT', '[포스트윙] 주문 ' + id + ' 문의에 답변이 등록되었습니다.');   // 같은 알림 10분 제한 등으로 안 나갔을 때만 한 건
        draft = ''; ADM.toast('전송했습니다'); draw(sv);
      };
    }
    draw();
    PW.on(() => { if (body.isConnected && PW.chats(id).length !== $$('.op-msg', body).length) draw($('[data-sms]', body).value); });   // 고객이 새 글을 남기면 대화를 다시 그림(쓰던 글은 draft 로 지킴)
    return body;
  };
  /* 사전 주문(「이전 주문번호」): 묶음·나눔 전 원래 주문의 상품정보(읽기) */
  P.preOrder = function (pid) {
    const o = (PW.db.merged || []).filter(x => x.id === pid)[0] || PW.order(pid) || (PW.db.deleted || []).filter(x => x.id === pid)[0];
    if (!o) return ADM.toast('이전 주문을 찾을 수 없습니다: ' + (pid || ''), true);
    const body = pop('이전 주문번호 : ' + o.id, 1100);
    body.innerHTML = sec('상품정보') + o.items.map((it, i) => `<table class="form op-c op-pro op-pre">
        <tr><td rowspan="4" class="op-imgcell">상품번호 : <b>${pno(it, i)}</b><br>${thumb(it)}</td><th>트래킹번호</th><td class="l op-big">${esc(it.tracking || '')}</td><th>주문사이트</th><td class="l bold">${esc(it.shop || '')}</td><th>오더번호</th><td class="l bold">${esc(it.shopOrderNo || '')}</td></tr>
        <tr><th>상품명</th><td class="l bold blue">${esc(it.nameEn || it.name || '')}</td><th>통관품목</th><td class="l bold">${esc(it.category || '')}</td><th>브랜드/셀러</th><td class="l bold">${esc(it.brand || '')}</td></tr>
        <tr><th>색상</th><td class="l bold">${esc(it.color || '')}</td><th>사이즈</th><td class="l bold">${esc(it.size || '')}</td><th>입고상태</th><td class="l"><b class="blue">${esc(itemState(it))}</b>${it.arrivedAt ? ' &nbsp; ( 입고일 : ' + esc(String(it.arrivedAt).slice(0, 10)) + ' )' : ''}</td></tr>
        <tr><th>수량 * 단가 = 합계</th><td class="l op-big">${num(it.qty)} 개 &nbsp; x &nbsp; ${f2(it.price)} &nbsp; = &nbsp; <span class="red">${yuan((+it.qty || 0) * (+it.price || 0))}</span></td><td colspan="2"></td><th>랙번호</th><td class="l bold">${esc(it.rack || '')}</td></tr>
      </table>`).join('') + '<div class="modal__foot"><button class="btn fill" data-close>닫기</button></div>';
    return body;
  };
  P.customs = function (id) {
    const o = need(id); if (!o) return;
    const body = pop('통관조회', 1200), r = o.receiver || {}, now = PW.now();
    const steps = o.shippedAt ? [['출고(' + cname(o.centerId) + ')', o.shippedAt, '센터 출고'], ['선적', addDays(o.shippedAt, 1, 9), method(o) + ' 선적'], ['입항', addDays(o.shippedAt, 2, 7), short(arrive().name)], ['반입신고', addDays(o.shippedAt, 2, 11), '보세구역 반입'],
      ['수입신고', addDays(o.shippedAt, 2, 15), r.kind === 'biz' ? '사업자통관' : '목록통관'], ['수입신고 수리', addDays(o.shippedAt, 3, 10), '통관 완료'], ['반출', addDays(o.shippedAt, 3, 14), '국내 택배사 인계 ' + (o.krCarrier || '')]] : [];
    body.innerHTML = `<div class="op-ctms">
        <div class="op-ctms__h">» 주문정보</div>
        <div class="op-ctms__b op-ctms__order">${thumb(o.items[0])}<span class="op-ctms__no"><span class="muted">${esc(TYPE(o))}</span> ${esc(o.id)}</span><span class="op-ctms__chip">${esc(method(o))} / ${o.autoPay ? '자동결제' : '수동결제'} / ${esc(r.nameKo || '')}</span><span class="op-ctms__sum">${num(qtySum(o))} 개 / ${yuan(amtSum(o))}${+FX().USD > 0 ? ' / $' + f2(amtSum(o) * fx() / FX().USD) : ''}</span></div>
        <div class="op-ctms__h">» 통관정보</div>
        <div class="op-ctms__b">${steps.length ? `<table class="list"><tr><th>No</th><th>처리단계</th><th>처리일시</th><th>내용</th><th>상태</th></tr>${steps.map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s[0])}</td><td>${s[1] <= now ? esc(s[1]) : ''}</td><td class="l">${esc(s[2])}</td><td>${s[1] <= now ? '<b class="blue">완료</b>' : '<span class="muted">예정</span>'}</td></tr>`).join('')}</table><p class="note" data-ctmsnote>관세청 화물 진행 조회가 연결되기 전이라, 출고일에서 셈한 예상 일정입니다(실제 통관 결과가 아닙니다).</p>` : ''}</div>
        <div class="op-ctms__h">» 국내택배 정보</div>
        <div class="op-ctms__b">${o.krTracking ? `<table class="form op-c"><tr><th>택배사</th><td class="l">${esc(o.krCarrier || '')}</td><th>운송장번호</th><td class="l mono">${esc([o.krTracking].concat(o.subTrackings || []).join(', '))}</td><th>출고일자</th><td class="l">${esc(o.releaseDate || (o.shippedAt || '').slice(0, 10))}</td></tr>
          ${(o.cargoTrackings || []).length ? `<tr><th>화물 운송장</th><td colspan="5" class="l">${esc(cargoLab(o.cargoCarrier))} <span class="mono">${esc(o.cargoTrackings.join(', '))}</span></td></tr>` : ''}</table>` : ''}</div>
      </div>${FOOT()}
      ${o.shippedAt || ['OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID'].indexOf(o.status) >= 0 ? `<table class="form op-c op-tail op-noprint"><tr><th>통관·배송 알림</th><td class="l"><div class="op-row">${[['CUSTOMS_ING', '통관 진행'], ['CUSTOMS_DONE', '통관 완료'], ['KR_SHIP', '국내 배송 시작'], ['DELIVERED', '배송 완료']].map(x => `<button class="btn" data-notice="${x[0]}">${x[1]} 알림</button>`).join('')}</div><div class="muted">누르면 회원에게 그 단계 알림 한 건을 보냅니다(같은 알림은 10분 안에 다시 나가지 않습니다).</div></td></tr></table>` : ''}`;
    $$('[data-notice]', body).forEach(b => (b.onclick = () => {
      const cur = PW.order(id); if (!cur) return; const code = b.dataset.notice, name = b.textContent.trim();
      if ((code === 'KR_SHIP' || code === 'DELIVERED') && !cur.krTracking) return ADM.toast('국내 운송장번호가 없는 주문입니다. 운송장번호를 먼저 등록해 주십시오', true);
      if (!confirm(name + '을 보내시겠습니까?')) return;
      const r = PW.orderNotice ? PW.orderNotice(id, code, { '택배사': cur.krCarrier || '', '운송장': cur.krTracking || '' }, { by: ADM.ME }) : null, okr = !!(r && r.ok !== false && r.id);
      if (okr) PW.log(id, ADM.ME, name + ' 발송');
      ADM.toast(okr ? name + '을 보냈습니다' : name + '을 보내지 않았습니다 — ' + ((r && r.why) || '알림 틀이 꺼져 있거나 없습니다'), !okr);
    }));
    return body;
  };
  /* 실사보기. key = 트래킹번호 또는 주문번호. (다른 화면이 쓰는 꼴: photo(주문번호, 상품 순번) · photo('', -1, 노데이터 id) 도 받음) */
  P.photo = function (key, idx, ndId) {
    const db = PW.db, groups = [], raw = l => (l || []).map(s => ({ src: s, worker: '', at: '', fix: '' }));
    const pkg = t => { const k = PW.norm(t), rows = []; const add = (list, worker, at, kind, fix) => (list || []).forEach(src => rows.push({ src: src, worker: worker || '', at: at || '', kind: kind, fix: fix || '' }));
      let seen = false; db.packages.forEach(p => { if (PW.norm(p.tracking) === k) { seen = true; add(p.photos, p.worker, p.at, '', p.photoFixedAt || p.at); } });
      if (!seen) db.nodata.forEach(n => { if (PW.norm(n.tracking) === k) add(n.photos, n.worker, n.at, '', n.at); });
      const hit = PW.findByTracking(t); if (hit) { add(hit.item.photos, '', hit.item.arrivedAt, '', hit.item.arrivedAt); add(hit.item.errPhotos, '', hit.item.arrivedAt, '오류', ''); }
      return rows; };
    const nd = ndId && db.nodata.filter(n => n.id === ndId)[0], o = PW.order(key);
    if (nd) groups.push([nd.tracking, pkg(nd.tracking)]);
    const tk = it => it.tracking || it.srcTracking || '';   // 재고에서 불러온 상품은 원래 화물 송장(srcTracking)의 사진(목록의 📷 숫자와 같은 기준)
    const itRows = it => { const rows = tk(it) ? pkg(tk(it)) : [], have = {}; rows.forEach(r => (have[r.src] = 1)); return rows.concat(raw(it.photos).filter(r => !have[r.src])); };
    if (nd) { /* 위에서 넣음 */ }
    else if (o && idx != null && idx >= 0 && o.items[idx]) groups.push([tk(o.items[idx]) || o.id, itRows(o.items[idx])]);
    else if (o) { o.items.forEach(it => { if (tk(it)) groups.push([tk(it), itRows(it)]); else if ((it.photos || []).length) groups.push([it.name || it.nameEn || o.id, raw(it.photos)]); }); if ((o.photos || []).length) groups.push([o.id, raw(o.photos)]); }
    else groups.push([key, pkg(key)]);
    const show = groups.filter(g => g[1].length), all = []; show.forEach(g => g[1].forEach(r => all.push(r)));
    const body = pop('실사 이미지', 1100); let no = 0;
    // 실사 사진 올리기(아름 TrkPhoto_W): 트래킹번호 하나를 볼 때. 입고 기록(화물)이 있으면 그 기록에, 없으면 그 상품에 붙임
    const upKey = nd ? nd.tracking : o && idx != null && idx >= 0 && o.items[idx] ? o.items[idx].tracking || '' : o ? '' : key;
    const upItem = !upKey && o && idx != null && idx >= 0 && o.items[idx] ? [o.id, idx] : null;
    const upHtml = upKey || upItem ? `<div class="op-row op-up op-noprint"><label class="btn op-green">실사 이미지 등록<input type="file" accept="image/*" multiple data-up hidden></label><span class="muted">사진을 고르면 바로 올라갑니다 (여러 장 가능)</span></div>` : '';
    body.innerHTML = (show.length ? show : groups.slice(0, 1).concat(groups.length ? [] : [[key, []]])).map(g => `<table class="list op-plain op-photos"><tr><td colspan="4" class="op-big red">${esc(show.length || groups.length < 2 ? g[0] : key)}</td></tr><tr><th style="width:10%">번호</th><th>이미지</th><th style="width:12%">작업자</th><th style="width:12%">실사일자<br>확정일자</th></tr>
        ${g[1].map(r => { const i = no++; return `<tr><td>${i + 1}</td><td><img class="op-photo" src="${esc(r.src)}" alt="실사 이미지 ${i + 1}" data-big="${i}">${r.kind ? `<div class="red bold">${esc(r.kind)}</div>` : ''}</td><td>${esc(r.worker)}</td><td>${esc(r.at)}<br><b>${esc(r.fix)}</b></td></tr>`; }).join('') || '<tr><td colspan="4" class="empty">등록된 실사 사진이 없습니다</td></tr>'}</table>`).join('') + FOOT() + upHtml;
    const up = $('[data-up]', body);
    if (up) up.onchange = async e => {
      const files = Array.from(e.target.files || []).filter(f => /^image\//.test(f.type)); if (!files.length) return;
      const shrink = f => new Promise(res => { const rd = new FileReader(); rd.onload = () => { const im = new Image(); im.onload = () => { const k = Math.min(1, 1280 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', 0.8)); }; im.onerror = () => res(rd.result); im.src = rd.result; }; rd.onerror = () => res(''); rd.readAsDataURL(f); });
      const data = (await Promise.all(files.map(shrink))).filter(Boolean); if (!data.length) return ADM.toast('사진을 읽지 못했습니다', true);
      // 저장 순간에 자료를 다시 찾아 붙임. 공용 PW.addPhotos({tracking} | {orderId, idx} | {nodataId}, 사진들, 작업자)가 입고 기록 → 노데이터 → 상품 순으로 찾아 붙이고 주문 기록을 남김
      if (PW.addPhotos) {
        const r = PW.addPhotos(nd ? { nodataId: nd.id, tracking: nd.tracking } : upItem ? { orderId: upItem[0], idx: upItem[1] } : { tracking: upKey }, data, ADM.ME);
        if (!r || r.ok === false) return ADM.toast((r && r.why) || '사진을 저장하지 못했습니다', true);
        if (r.orderId && PW.orderNotice) { try { PW.orderNotice(r.orderId, 'PHOTO_DONE', { '트래킹': upKey || '' }, { by: ADM.ME }); } catch (err) { console.error(err); } }   // 실사 등록 알림(공용 문구 틀·중복 10분 제한)
        ADM.closeModal(body); ADM.toast('실사 이미지 ' + data.length + '장을 등록했습니다'); P.photo(key, idx, ndId); return;
      }
      const n = PW.norm(upKey), p = upKey && PW.db.packages.filter(x => PW.norm(x.tracking) === n)[0], ndx = upKey && !p && PW.db.nodata.filter(x => PW.norm(x.tracking) === n)[0];
      const hit = upItem ? (() => { const x = PW.order(upItem[0]); return x && x.items[upItem[1]] ? { order: x, item: x.items[upItem[1]] } : null; })() : upKey ? PW.findByTracking(upKey) : null;
      if (p) { p.photos = (p.photos || []).concat(data); p.photoFixedAt = PW.now(); if (!p.worker) p.worker = ADM.ME; }
      else if (ndx) ndx.photos = (ndx.photos || []).concat(data);
      else if (hit) hit.item.photos = (hit.item.photos || []).concat(data);
      else return ADM.toast('사진을 붙일 입고 기록이나 상품을 찾지 못했습니다 (' + (upKey || '') + ')', true);
      if (hit) PW._.log(hit.order, ADM.ME, '실사 이미지 등록 / 트래킹번호 : ' + (upKey || hit.item.tracking || '') + ' / ' + data.length + '장');
      if (hit && PW.orderNotice) { try { PW.orderNotice(hit.order.id, 'PHOTO_DONE', { '트래킹': upKey || hit.item.tracking || '' }, { by: ADM.ME }); } catch (err) { console.error(err); } }   // 실사 등록 알림(공용 문구 틀·중복 10분 제한)
      PW.save(); ADM.closeModal(body); ADM.toast('실사 이미지 ' + data.length + '장을 등록했습니다'); P.photo(key, idx, ndId);
    };
    $$('[data-big]', body).forEach(im => (im.onclick = () => { const b = pop('실사 이미지 ' + (+im.dataset.big + 1) + ' / ' + all.length, 1200); b.innerHTML = `<img class="op-photo-big" src="${esc(im.src)}" alt="">` + FOOT(); }));
    return body;
  };


  /* ================= 쿠팡 문서 (직출고 주문 — 네오티 실측) =================
     예약번호·입고센터·픽업일(결제완료부터 고객 잠김) · 국내 배송 방식 · 동봉/부착 문서(출고완료 뒤에도 올리고 지움) · 상품별 바코드(입고완료부터 고객 잠김, 관리자는 출고 전까지 교체)
     행마다 보기/삭제/업로드. 저장은 모두 공용(PW.setDestInfo · PW.setDestDoc · PW.setItemBarcode) — 잠겼으면 까닭을 그대로 보여 줌 */
  const DEST_SET = { ROCKET: 'coupangCenters', NAVER: 'naverCenters', '3PL': 'threePlCenters' };
  function readFile(f) { return new Promise(res => { if (!f) return res(null); if (f.size > 1024 * 1024) return res({ big: true }); const rd = new FileReader(); rd.onload = () => res({ name: f.name, data: rd.result }); rd.onerror = () => res(null); rd.readAsDataURL(f); }); }
  function viewFile(name, data) {
    if (!data) return ADM.toast('파일 이름만 등록된 문서입니다 (' + (name || '') + ') — 내용은 다시 올려야 볼 수 있습니다', true);
    /* 12/16 보안: 사진·PDF 자료 주소(data:)와 우리 서버 파일 주소만 화면에 엶 — javascript: 같은 주소가 iframe 에 들어가지 않게 */
    data = String(data);
    if (!/^(data:(image\/(png|jpe?g|gif|webp)|application\/pdf);base64,[A-Za-z0-9+\/=]+|(https:\/\/api\.postwing\.co\.kr|http:\/\/localhost:\d+)?\/api\/files\/f[0-9a-f]{32})$/.test(data)) return ADM.toast('화면에서 열 수 없는 형식의 파일입니다 (' + (name || '') + ')', true);
    const b = pop('문서 보기 - ' + (name || ''), 900);
    b.innerHTML = (/^data:image\//.test(data) ? `<img class="op-photo-big" src="${esc(data)}" alt="${esc(name || '')}">` : `<iframe class="op-docview" src="${esc(data)}" title="${esc(name || '')}"></iframe>`) + FOOT('', `<a class="btn" href="${esc(data)}" download="${esc(name || 'file')}">내려받기</a>`);
    return b;
  }
  P.coupangDocs = function (id) {
    const o0 = need(id); if (!o0) return;
    if (!o0.dest || !o0.dest.type || o0.dest.type === 'HOME') { ADM.toast('직출고(쿠팡·네이버·3PL) 주문이 아닙니다 (' + o0.id + ')', true); return; }
    const body = pop((o0.dest.type === 'ROCKET' ? '쿠팡' : (PW.DEST[o0.dest.type] || '직출고')) + ' 문서', 1000); body.dataset.pop = 'coupangDocs';
    const say = (r, okMsg) => { if (!r || r.ok === false) { ADM.toast((r && r.why) || '저장하지 못했습니다', true); return false; } if (okMsg) ADM.toast(okMsg); return true; };
    function draw() {
      const o = PW.order(id); if (!o) return ADM.closeModal(body);
      const d = o.dest, files = d.files || {}, m = mem(o);
      const lk = w => (PW.canEdit ? PW.canEdit(o, w, 'admin') : { ok: true }), cu = w => (PW.canEdit ? PW.canEdit(o, w, 'member') : { ok: true });
      const eD = lk('dest'), eB = lk('barcode'), eDoc = lk('docs'), cD = cu('dest'), cB = cu('barcode'), cDoc = cu('docs');
      const tag = (a, c) => (!a.ok ? `<span class="tag bad" title="${esc(a.why || '')}">잠김</span>` : !c.ok ? `<span class="tag warn" title="${esc(c.why || '')}">고객 잠김 · 관리자만 수정</span>` : '<span class="tag ok">고객 수정 가능</span>');
      const names = ((PW.db.settings[DEST_SET[d.type]] || []).filter(c => c && (typeof c === 'string' || c.use !== false)).map(c => (typeof c === 'string' ? c : c.name)).filter(Boolean));
      if (d.centerName && names.indexOf(d.centerName) < 0) names.unshift(d.centerName);
      const lim = PW.checkBoxLimit ? PW.checkBoxLimit(o) : { ok: true, over: [] }, dis = eD.ok ? '' : 'disabled';
      const docRow = (k, label) => { const name = d[k] === true ? '등록됨' : d[k] || '', f = files[k];
        return `<tr data-doc="${k}"><th>${label}</th><td class="l">${name ? `<b>${esc(name)}</b>${f && f.at ? ` <span class="muted">${esc(f.at)} ${esc(f.by || '')}</span>` : ''}` : '<span class="muted">등록된 문서가 없습니다</span>'}</td>
          <td class="op-docbtn">${name ? `<button class="btn" data-view="${k}">보기</button> <button class="btn red" data-del="${k}" ${eDoc.ok ? '' : 'disabled'}>삭제</button> ` : ''}<label class="btn op-green${eDoc.ok ? '' : ' op-off'}">업로드<input type="file" data-up="${k}" hidden ${eDoc.ok ? '' : 'disabled'}></label></td></tr>`; };
      body.innerHTML = `
        ${sec('주문정보')}
        <table class="form op-info"><tr><th>주문번호 / 회원명</th><td class="op-big">${esc(o.id)} / ${esc(m.name || '')}( ${esc(m.box || '')} )</td><th>주문상태</th><td class="op-big">${esc(PW.statusLabel ? PW.statusLabel(o.status, o) : PW.STATUS(o.status))} <small>(${esc(wareState(o))})</small></td></tr>
          <tr><th>받을 곳</th><td colspan="3">${esc(PW.DEST[d.type] || d.type)}${d.addr ? ' · ' + esc(d.addr) : ''}${d.contact ? ' · ' + esc(d.contact) : ''}</td></tr></table>
        ${sec('입고 예약 ' + tag(eD, cD))}
        <table class="form" data-sec="dest">
          <tr><th>예약번호</th><td class="l"><input type="text" maxlength="30" data-k="bookingNo" value="${esc(d.bookingNo || '')}" ${dis}></td><th>입고센터</th><td class="l"><select data-k="centerName" ${dis}><option value="">= 입고센터 선택</option>${names.map(n => `<option ${n === d.centerName ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></td></tr>
          <tr><th>픽업일</th><td class="l"><input type="date" data-k="bookingDate" value="${esc(d.bookingDate || '')}" ${dis}></td><th>국내 배송 방식</th><td class="l"><select data-k="domestic" ${dis}><option value="">= 선택</option>${Object.keys(PW.DOMESTIC || {}).map(c => `<option value="${c}" ${d.domestic === c ? 'selected' : ''}>${esc(PW.domesticLabel(c))}</option>`).join('')}</select></td></tr>
        </table>
        ${eD.ok ? '' : `<p class="op-warn" data-why="dest">${esc(eD.why)}</p>`}
        ${!lim.ok ? `<p class="op-warn" data-boxlimit>박스 기준 초과 (${esc(lim.name)} : 세 변 합 ${num(lim.limit.sum)}mm 미만 · ${lim.limit.weight}kg 미만) — ${lim.over.map(x => '#' + x.no + ' ' + esc(x.why)).join(' / ')}</p>` : lim.limit ? `<p class="muted" data-boxlimit>박스 기준 (${esc(lim.name)}) : 세 변 합 ${num(lim.limit.sum)}mm 미만 · ${lim.limit.weight}kg 미만</p>` : ''}
        <div class="modal__foot op-noprint"><button class="btn fill" data-savedest ${dis}>입고 예약 저장</button></div>
        ${sec('동봉 / 부착 문서 ' + tag(eDoc, cDoc))}
        <table class="form op-docs" data-sec="docs">${docRow('docsInside', '동봉 문서')}${docRow('docsAttach', '부착 문서')}</table>
        ${sec('상품별 바코드 ' + tag(eB, cB))}
        <table class="list op-plain" data-sec="barcode"><tr><th style="width:8%">상품번호</th><th>상품명</th><th style="width:8%">수량</th><th style="width:10%">입고상태</th><th style="width:20%">바코드번호</th><th style="width:18%">바코드 파일</th><th style="width:22%">보기 / 삭제 / 업로드</th></tr>
          ${o.items.map((it, i) => `<tr data-item="${i}"><td>${esc(pno(it, i))}</td><td class="l" data-noi18n>${esc(it.name || it.nameEn || '')}</td><td>${num(it.qty)}</td><td>${esc(itemState(it))}</td>
            <td><input type="text" maxlength="40" data-bar="${i}" value="${esc(it.barcode || '')}" ${eB.ok ? '' : 'disabled'} style="width:100%"></td>
            <td class="l">${it.barcodeFile ? `<b>${esc(it.barcodeFile)}</b>` : '<span class="muted">없음</span>'}</td>
            <td class="op-docbtn">${it.barcodeFile ? `<button class="btn" data-bview="${i}">보기</button> <button class="btn red" data-bdel="${i}" ${eB.ok ? '' : 'disabled'}>삭제</button> ` : ''}<label class="btn op-green${eB.ok ? '' : ' op-off'}">업로드<input type="file" data-bup="${i}" hidden ${eB.ok ? '' : 'disabled'}></label></td></tr>`).join('')}
        </table>
        ${eB.ok ? '' : `<p class="op-warn" data-why="barcode">${esc(eB.why)}</p>`}
        <div class="modal__foot op-noprint"><button class="btn fill" data-savebar ${eB.ok ? '' : 'disabled'}>바코드번호 저장</button><button class="btn" data-close>닫 기</button></div>`;
      $('[data-savedest]', body).onclick = () => {
        const patch = {}; $$('[data-sec="dest"] [data-k]', body).forEach(x => { patch[x.dataset.k] = x.value.trim(); });
        if (o.dest.type === 'ROCKET' && !patch.centerName) return ADM.toast('입고센터를 선택하십시오', true);
        const r = PW.setDestInfo(id, patch, ADM.ME); if (say(r, r && r.changed && r.changed.length ? '입고 예약 정보를 저장했습니다' : '바뀐 내용이 없습니다')) draw();
      };
      $$('[data-up]', body).forEach(inp => (inp.onchange = async e => { const f = await readFile(e.target.files[0]); if (!f) return; if (f.big) return ADM.toast('파일이 너무 큽니다 (1MB 이하)', true); if (say(PW.setDestDoc(id, inp.dataset.up, f, ADM.ME), '문서를 올렸습니다 (' + f.name + ')')) draw(); }));
      $$('[data-del]', body).forEach(b => (b.onclick = () => { if (!confirm('이 문서를 삭제하시겠습니까?')) return; if (say(PW.setDestDoc(id, b.dataset.del, null, ADM.ME), '문서를 삭제했습니다')) draw(); }));
      $$('[data-view]', body).forEach(b => (b.onclick = () => { const k = b.dataset.view, x = PW.order(id).dest; viewFile(x[k] === true ? '' : x[k], ((x.files || {})[k] || {}).data); }));
      $$('[data-bup]', body).forEach(inp => (inp.onchange = async e => { const f = await readFile(e.target.files[0]); if (!f) return; if (f.big) return ADM.toast('파일이 너무 큽니다 (1MB 이하)', true); if (say(PW.setItemBarcode(id, +inp.dataset.bup, { file: f }, ADM.ME), '바코드 파일을 올렸습니다 (' + f.name + ')')) draw(); }));
      $$('[data-bdel]', body).forEach(b => (b.onclick = () => { if (!confirm('이 상품의 바코드 파일을 삭제하시겠습니까?')) return; if (say(PW.setItemBarcode(id, +b.dataset.bdel, { file: null }, ADM.ME), '바코드 파일을 삭제했습니다')) draw(); }));
      $$('[data-bview]', body).forEach(b => (b.onclick = () => { const it = PW.order(id).items[+b.dataset.bview]; viewFile(it.barcodeFile, it.barcodeData); }));
      $('[data-savebar]', body).onclick = () => {
        let n = 0; for (const inp of $$('[data-bar]', body)) { const i = +inp.dataset.bar, cur = PW.order(id).items[i]; if (!cur || (cur.barcode || '') === inp.value.trim()) continue; const r = PW.setItemBarcode(id, i, { barcode: inp.value }, ADM.ME); if (!say(r)) return draw(); n++; }
        ADM.toast(n ? '바코드번호 ' + n + '건을 저장했습니다' : '바뀐 내용이 없습니다'); draw();
      };
    }
    draw();
    return body;
  };

  /* ================= 랙지정 (아름 RackReg_W) — 랙발행(주문) · 입고스캔의 랙지정(트래킹) ================= */
  function rackPop(key, isOrder) {
    const body = pop('랙지정', 520); body.classList.add('op-print');
    function draw(found) {
      const db = PW.db, n = PW.norm(key), o = isOrder ? PW.order(key) : null, p = isOrder ? null : db.packages.filter(x => PW.norm(x.tracking) === n)[0];
      const ord = o || (p && p.orderId && PW.order(p.orderId)) || null, cur = (p && p.rack) || (ord || {}).rack || '', kind = ord ? '일반' : '노데이터', cid = ord ? ord.centerId : (p || {}).centerId;
      const size = ($('[data-size]', body) || {}).value || '소';
      // 아름 실측: 입고스캔은 센터도착까지, 랙지정 저장에서 입고완료. 이 화물(주문이면 주문 전체)의 상품 입고상태를 함께 보여 줌
      const its = ord ? ord.items.filter(i => isOrder || PW.norm(i.tracking) === n || (i.subTrackings || []).some(s => PW.norm(s) === n) || PW.norm(i.ndTracking) === n) : [];
      const wait = its.filter(i => i.state === 'CENTER').length, stTxt = its.length ? its.map(i => itemState(i)).filter((v, k, a) => a.indexOf(v) === k).join(' · ') : '';
      const direct = ord ? (PW.rackChoices ? PW.rackChoices({ orderId: ord.id }) : []) : (PW.emptyRacks ? PW.emptyRacks(cid, '노데이터') : []);
      const blk = ord && PW.canRack ? PW.canRack(ord) : { ok: true };
      body.innerHTML = `${blk.ok ? '' : `<p class="op-warn op-noprint" data-rackwhy>${esc(blk.why || '랙을 지정할 수 없는 주문입니다')}</p>`}<p class="op-rackh op-noprint">${isOrder ? '주문번호' : '트래킹번호'} : <b class="red">${esc(key)}</b></p>
        <table class="form op-c op-noprint">
          <tr><th>주문번호</th><td class="l">${ord ? esc(ord.id) : '<span class="muted">노데이터</span>'}</td></tr>
          <tr><th>랙번호</th><td class="l bold" data-cur>${esc(cur)}</td></tr>
          <tr><th>변경랙</th><td class="l"><select data-size>${['소', '중', '대'].map(s => `<option ${s === size ? 'selected' : ''}>${s}</option>`).join('')}</select> <span data-found class="bold blue">${esc(found || '')}</span></td></tr>
        </table>
        <div class="modal__foot op-noprint"><button class="btn op-dark" data-re>재검색</button><button class="btn fill" data-save>저장</button><button class="btn" data-init>초기화</button></div>
        <div class="modal__foot op-noprint"><button class="btn gray op-widebtn" data-close>취소</button></div>
        <table class="form op-c op-noprint op-tail">
          ${ord ? `<tr><th>입고상태</th><td class="l" data-ware><b class="${wait ? 'red' : 'blue'}">${esc(stTxt)}</b> <span class="muted">· 주문 ${esc(PW.STATUS(ord.status))}${wait ? ' — 저장하면 입고완료가 됩니다' : ''}</span></td></tr>` : ''}
          <tr><th>랙 직접 지정</th><td class="l"><select data-direct><option value="">= 크기로 자동 배정</option>${direct.map(r => `<option value="${esc(r.code)}">${esc(r.code)} (${esc(r.size)})</option>`).join('')}</select></td></tr>
        </table>
        ${cur ? `<div class="op-labels"><div class="op-label op-rack"><b class="op-rack__code">${esc(cur)}</b>${barcode(cur, 50)}<p>${ord ? esc(ord.id) + ' · ' + esc(mem(ord).name || '') + '(' + esc(mem(ord).box || '') + ')' : esc(key)}</p></div></div>
        <div class="modal__foot op-noprint"><button class="btn" data-print>라벨 인쇄</button></div>` : ''}`;
      $('[data-re]', body).onclick = () => { const s = $('[data-size]', body).value, r = PW.freeRack(cid, s, kind); draw(r ? '빈 랙 : ' + r.code : kind + '용 빈 랙이 없습니다'); };
      $('[data-save]', body).onclick = () => {
        const now0 = ord && PW.order(ord.id), ck = now0 && PW.canRack ? PW.canRack(now0) : { ok: true }; if (!ck.ok) return ADM.toast(ck.why || '랙을 지정할 수 없는 주문입니다', true);   // 출고완료·신청취소·반품완료·미입고 주문 거부
        const dc = $('[data-direct]', body).value;   // 랙을 직접 고르면 그 랙으로, 아니면 크기에 맞는 빈 랙 자동 배정. 어느 쪽이든 센터도착 상품이 입고완료가 됨(공용)
        const r = dc ? PW.setRack(ord ? (isOrder ? { orderId: ord.id } : { orderId: ord.id, tracking: key }) : { tracking: key }, dc, ADM.ME) : PW.rackBySize(key, $('[data-size]', body).value, ADM.ME);
        if (!ADM.say(r)) return;
        const now = ord && PW.order(ord.id);
        ADM.toast('랙 ' + (r.rack || dc || '') + ' 지정' + (r.confirmed ? ' · 상품 ' + r.confirmed + '개 입고완료' + (now ? ' · 주문 ' + PW.STATUS(now.status) : '') : '')); draw();
      };
      $('[data-init]', body).onclick = () => {
        if (!cur) return ADM.toast('지정된 랙이 없습니다');
        if (!confirm('랙번호를 초기화하시겠습니까?')) return;
        if (PW.clearRack) PW.clearRack(ord ? { orderId: ord.id } : { tracking: key }, ADM.ME);
        if (ord && (isOrder || ord.rack === cur || !ord.rack)) { ord.items.forEach(i => { if (i.rack === cur) i.rack = ''; }); if (ord.rack === cur) ord.rack = ''; if (!PW.clearRack) PW._.log(ord, ADM.ME, '랙 초기화 / 랙번호 : ' + cur + ' → '); db.packages.forEach(x => { if (x.orderId === ord.id && x.rack === cur) x.rack = ''; }); }
        if (p) p.rack = '';
        if (!ord) db.nodata.forEach(x => { if (PW.norm(x.tracking) === n) x.rack = ''; });
        PW.save(); draw();
      };
      const pr = $('[data-print]', body); if (pr) pr.onclick = () => window.print();
    }
    draw();
    return body;
  }
  P.rackIssue = function (id) {
    const o = need(id); if (!o) return;
    if (PW.canRack) { const ck = PW.canRack(o); if (!ck.ok && (o.rack || !o.items.some(i => i.rack)) && /출고|수 없습니다/.test(ck.why || '') && !/입고되지 않은/.test(ck.why || '')) return ADM.toast(ck.why, true); }   // 아름: 출고완료 줄에는 랙발행이 없음 → 끝난 주문은 팝업을 열지 않고 까닭을 알림
    return rackPop(id, true);
  };
  P.rackReg = function (tracking) { return rackPop(tracking, false); };

  /* ================= 5. 입고스캔 (주문전체의 [입고스캔] — 아름 WareScan_L) ================= */
  P.scanIn = function () {
    const body = pop('입고스캔', 760), S = { tab: 'scan', center: localStorage.getItem('pw_scan_center') || PW.db.settings.centers[0].id, last: null, from: '', to: '', key: '' };
    if (!PW.center(S.center)) S.center = PW.db.settings.centers[0].id;
    const lastHtml = () => { const r = S.last; if (!r) return '';
      if (r.bad) return `<p class="op-scan bad">${esc(r.bad)}</p>`;
      if (r.kind === 'order') return `<p class="op-scan ${r.center ? 'warn' : 'ok'}"><b>${esc(r.tracking)}</b> → 주문번호 ${esc(r.order.id)}(${esc(method(r.order))}) · ${r.center ? '센터도착 — 아래 [랙지정]을 저장하면 입고완료가 됩니다' : '입고 ' + r.arrived + '/' + r.total + (r.done ? ' · 입고완료' : '')}</p>`;
      if (r.kind === 'dup') return `<p class="op-scan bad"><b>${esc(r.tracking)}</b> 이미 입고스캔된 트래킹번호입니다${r.order ? ' (주문번호 ' + esc(r.order.id) + ')' : ''}</p>`;
      return `<p class="op-scan warn"><b>${esc(r.tracking)}</b> → 노데이터${r.member ? ' · 사서함 ' + esc(r.member.box) + ' ' + esc(r.member.name) : ''}</p>`; };
    function draw(focus) {
      const db = PW.db, key = PW.norm(S.key);
      const list = db.packages.filter(p => p.centerId === S.center && (key ? PW.norm(p.tracking).indexOf(key) >= 0 : p.at.slice(0, 10) >= (S.from || PW.today()) && p.at.slice(0, 10) <= (S.to || S.from || PW.today()))).slice().reverse();
      body.innerHTML = `<div class="op-mbar"><b>Admin</b><select data-center aria-label="센터">${ADM.opts(db.settings.centers.map(c => [c.id, cname(c.id)]), S.center)}</select></div>
        <div class="op-mtitle">${S.tab === 'scan' ? '입고스캔' : '노데이터 등록'}</div>
        ${S.tab === 'scan' ? '<table class="list op-scanform"><tr><th style="width:40%">착불금 (元)</th><th>트래킹번호</th></tr><tr><td><input type="number" min="0" step="0.01" data-cod></td><td><input type="text" data-trk class="mono" autocomplete="off"></td></tr></table>'
          : '<table class="list op-scanform"><tr><th>트래킹번호</th><th style="width:25%">사서함</th><th style="width:20%">수량</th></tr><tr><td><input type="text" data-trk class="mono" autocomplete="off"></td><td><input type="text" data-box class="mono"></td><td><input type="number" min="1" data-qty value="1"></td></tr></table>'}
        <button class="btn fill op-reg" data-reg>${S.tab === 'scan' ? '등록' : '저장'}</button>
        ${lastHtml()}
        <div class="op-scanfind">${dateHtml('data-from', S.from, '시작일')}${dateHtml('data-to', S.to, '종료일')}<input type="text" data-key class="mono" placeholder="트래킹번호" value="${esc(S.key)}"><button class="btn gray" data-find>검색 <span aria-hidden="true">🔍</span></button></div>
        <div class="op-cards">${list.slice(0, 100).map(p => { const o = p.orderId && PW.order(p.orderId), m = !o && p.memberId && PW.member(p.memberId);
          return `<div class="op-card"><div class="op-card__h"><span>주문번호 : <b class="red">${o ? esc(o.id) + '(' + esc(method(o)) + '-' + ((o.prevOrderIds || []).length > 1 ? '묶음' : '단독') + ')' : '노데이터' + (m ? ' (' + esc(m.box) + ')' : p.box ? ' (' + esc(p.box) + ')' : '')}</b></span><button class="btn fill red" data-delscan="${esc(p.tracking)}" title="입고스캔 삭제" aria-label="입고스캔 삭제">🗑</button></div>
            <table class="form op-c"><tr><th>트래킹번호</th><td class="l"><a href="#" class="mono" data-photo="${esc(p.tracking)}">${esc(p.tracking)}</a>${(p.photos || []).length ? ' <span class="muted">실사 ' + p.photos.length + '</span>' : ''}</td></tr><tr><th>수취시간</th><td class="l">${esc(p.at)}</td></tr><tr><th>착불금</th><td class="l red bold">¥${r2(p.cod).toFixed(2)}</td></tr><tr><th>랙번호</th><td class="l bold">${esc(p.rack || '')}</td></tr><tr><th>작업자</th><td class="l">${esc(p.worker || '')}</td></tr></table>
            <div class="modal__foot"><button class="btn fill" data-rack="${esc(p.tracking)}">랙지정</button>${o ? `<button class="btn gray" data-label="${esc(o.id)}">접수라벨</button>` : ''}</div>
            ${o ? (() => { const k = PW.norm(p.tracking), it = o.items.filter(i => PW.norm(i.tracking) === k || (i.subTrackings || []).some(s => PW.norm(s) === k) || PW.norm(i.ndTracking) === k)[0]; return it ? `<p class="op-card__st" data-ware="${esc(p.tracking)}">입고상태 : <b class="${it.state === 'CENTER' ? 'red' : 'blue'}">${esc(itemState(it))}</b> <span class="muted">· 주문 ${esc(PW.STATUS(o.status))}</span></p>` : ''; })() : ''}</div>`; }).join('')}</div>
        <div class="op-scantail op-noprint"><span class="muted">${S.tab === 'scan' ? '주문에 없는 화물(노데이터)을 사서함·수량과 함께 넣으려면' : '입고스캔으로 돌아가려면'}</span> <span class="tabs"><button data-tab="scan" class="${S.tab === 'scan' ? 'on' : ''}">입고스캔</button><button data-tab="nodata" class="${S.tab === 'nodata' ? 'on' : ''}">노데이터</button></span></div>`;
      bindDates(body);
      $$('[data-tab]', body).forEach(b => (b.onclick = () => { S.tab = b.dataset.tab; S.last = null; draw(true); }));
      $('[data-center]', body).onchange = e => { S.center = e.target.value; localStorage.setItem('pw_scan_center', S.center); draw(true); };
      const trk = $('[data-trk]', body);
      const reg = () => {
        const t = trk.value.trim();
        if (t.length < 8) { S.last = { bad: '트래킹번호를 8자 이상 입력해 주십시오' }; return draw(true); }
        // 다른 센터로 신청한 주문의 송장이면 받지 않음(센터를 잘못 고른 채 스캔하는 일을 막음)
        const hit = PW.findByTracking(t), oc = hit && hit.order && ['CANCEL'].indexOf(hit.order.status) < 0 ? hit.order.centerId : '';
        if (oc && oc !== S.center) { S.last = { bad: t + ' 은(는) ' + cname(oc) + ' 센터 주문(' + hit.order.id + ')의 트래킹번호입니다. 위쪽 센터를 ' + cname(oc) + '(으)로 바꾼 뒤 스캔해 주십시오' }; return draw(true); }
        const q = { tracking: t, centerId: S.center, worker: ADM.ME }; let ndQty = 0;
        if (S.tab === 'scan') { const cv = $('[data-cod]', body).value; if (cv !== '' && !(+cv >= 0)) { S.last = { bad: '착불금은 0 이상으로 입력해 주십시오' }; return draw(true); } q.cod = r2(+cv || 0); }
        else { q.box = $('[data-box]', body).value.trim(); ndQty = Math.floor(+$('[data-qty]', body).value || 0); if (ndQty < 1) { S.last = { bad: '수량은 1부터 기재가능합니다' }; return draw(true); } }
        let r = PW.scanInbound(q); if (!r || r.kind === 'error' || (r.ok === false && !r.kind)) r = { bad: t + ' — ' + ((r && r.why) || '입고스캔을 저장하지 못했습니다') };   // 공용 거부(다른 센터·랙 문제)는 까닭 그대로
        if (ndQty && r.kind === 'nodata' && r.nodata) { r.nodata.qty = ndQty; PW.save(); }   // 수량은 모바일 입고스캔과 같은 칸(nodata.qty)에
        r.tracking = t; S.last = r; S.from = S.to = ''; S.key = ''; draw(true);
      };
      $('[data-reg]', body).onclick = reg;
      trk.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); reg(); } };
      $('[data-find]', body).onclick = () => { S.from = $('[data-from]', body).value; S.to = $('[data-to]', body).value; S.key = $('[data-key]', body).value.trim(); draw(); };
      $('[data-key]', body).onkeydown = e => { if (e.key === 'Enter') $('[data-find]', body).click(); };
      $$('[data-rack]', body).forEach(b => (b.onclick = () => P.rackReg(b.dataset.rack)));
      $$('[data-label]', body).forEach(b => (b.onclick = () => P.labelPrint([b.dataset.label])));
      $$('[data-photo]', body).forEach(b => (b.onclick = e => { e.preventDefault(); P.photo(b.dataset.photo); }));
      // 삭제는 공용 PW.deleteScan: 주문에 입고된 상품이 안 남으면 랙도 풀고 {rackFreed} 를 돌려줌(4차 q2 표1-1)
      $$('[data-delscan]', body).forEach(b => (b.onclick = () => { if (!confirm('삭제하시겠습니까?')) return; const r = PW.deleteScan(b.dataset.delscan, ADM.ME); if (ADM.say(r)) { S.last = null; ADM.toast('입고스캔을 삭제했습니다' + (r && r.rackFreed ? ' · 랙 ' + r.rackFreed + ' 비움' : '')); draw(); } }));
      if (focus) trk.focus();
    }
    draw(true);
    PW.on(() => { if (body.isConnected && document.activeElement && !body.contains(document.activeElement)) draw(); });   // 랙지정 팝업에서 저장하면 목록의 랙번호를 다시 그림
    return body;
  };
})();
