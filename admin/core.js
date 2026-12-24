/* 포스트윙 관리자 3판 — 공통 틀 (아름솔루션과 같은 구성: 위 큰 메뉴 → 작은 메뉴 → 화면)
   화면은 admin/js/*.js 가 ADM.screen({...}) 으로 등록한다. 규약: 기획/관리자_제작규약.md */
(function () {
  'use strict';
  const ADM = window.ADM = {};
  ADM.ME = localStorage.getItem('pw_admin_name') || '관리자';

  /* ---------- 도구 ---------- */
  const $ = ADM.$ = (s, el = document) => el.querySelector(s);
  const $$ = ADM.$$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = ADM.esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  ADM.won = n => '₩' + Math.round(n || 0).toLocaleString('ko-KR');
  ADM.num = n => Math.round(n || 0).toLocaleString('ko-KR');
  ADM.norm = PW.norm;
  ADM.toast = function (msg, bad) {
    if (ADM.lang === 'zh' && PW.whyZh && typeof msg === 'string' && (PW.WHY_ZH || []).some(r => r[0].test(msg))) msg = PW.whyZh(msg);   // 中文: 공용 거부 글의 문장 틀을 먼저 바꾸고(5차) 남은 낱말은 사전이 바꿈
    const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = false;
    clearTimeout(ADM.toast._t); ADM.toast._t = setTimeout(() => (t.hidden = true), 2800);
  };
  /* PW 함수 결과({ok:false, why})를 받아 실패면 알리고 false */
  ADM.say = r => { if (r && r.ok === false) { ADM.toast(r.why, true); return false; } return true; };
  ADM.opts = (list, sel, first) => (first != null ? `<option value="">${esc(first)}</option>` : '') + list.map(x => { const v = Array.isArray(x) ? x[0] : x, n = Array.isArray(x) ? x[1] : x; return `<option value="${esc(v)}" ${String(v) === String(sel ?? '') ? 'selected' : ''}>${esc(n)}</option>`; }).join('');
  /* 쪽 글자(아름 실측 두 가지): 주문·환율·스케쥴 등은 「total count 3 / 1 Page / 1」, 게시판·홈페이지 목록은 「total count 49 / page 1 / total 5」 */
  ADM.pageText = (total, page, pages) => (/^(board|home)\//.test(ADM.cur || '') && ADM.cur !== 'home/schedule' ? `total count ${total} / page ${page} / total ${pages}` : `total count ${total} / ${page} Page / ${pages}`);
  /* 쪽 나누기: rows 를 size 씩. 돌려줌 {rows, html} — html 안의 [data-page] 는 틀이 묶어 준다(params.page) */
  ADM.paginate = function (rows, page, size) {
    size = size || 20; const total = rows.length, pages = Math.max(1, Math.ceil(total / size)); page = Math.min(Math.max(1, +page || 1), pages);
    let nums = ''; for (let i = Math.max(1, page - 4); i <= Math.min(pages, page + 4); i++) nums += `<button data-page="${i}" class="${i === page ? 'on' : ''}">${i}</button>`;
    return { rows: rows.slice((page - 1) * size, page * size), page, pages, total,
      html: `<div class="pager"><button data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>‹</button>${nums}<button data-page="${page + 1}" ${page >= pages ? 'disabled' : ''}>›</button><span class="pager__n">${ADM.pageText(total, page, pages)}</span></div>` };
  };
  /* zip(무압축) 묶기 — 엑셀(xlsx)·여러 파일 내려받기 공통. files = [[이름, 글|Uint8Array], …] → Uint8Array 조각들(Blob 에 그대로 넣음) */
  const ZIP_T = (() => { const T = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; } return T; })();
  const zipParts = files => {
    const te = new TextEncoder(), crc = d => { let c = 0xFFFFFFFF; for (let i = 0; i < d.length; i++) c = ZIP_T[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
    const parts = [], cen = []; let pos = 0;
    files.forEach(([name, text]) => {
      const nb = te.encode(name), d = typeof text === 'string' ? te.encode(text) : text, c = crc(d), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, nb.length, true);
      parts.push(new Uint8Array(h.buffer), nb, d);
      const g = new DataView(new ArrayBuffer(46));
      g.setUint32(0, 0x02014b50, true); g.setUint16(4, 20, true); g.setUint16(6, 20, true); g.setUint16(8, 0x0800, true); g.setUint32(16, c, true); g.setUint32(20, d.length, true); g.setUint32(24, d.length, true); g.setUint16(28, nb.length, true); g.setUint32(42, pos, true);
      cen.push(new Uint8Array(g.buffer), nb); pos += 30 + nb.length + d.length;
    });
    const csz = cen.reduce((a, y) => a + y.length, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csz, true); end.setUint32(16, pos, true);
    return [...parts, ...cen, new Uint8Array(end.buffer)];
  };
  /* 파일 여러 개를 zip 하나로: ADM.zipBlob([[이름, Uint8Array|Blob|글], …]) → Promise<Blob>(Blob 은 읽어서 넣어야 해서 비동기) */
  ADM.zipBlob = async function (files) {
    const list = [];
    for (const [name, v] of files || []) list.push([String(name), v instanceof Blob ? new Uint8Array(await v.arrayBuffer()) : v instanceof Uint8Array ? v : String(v == null ? '' : v)]);
    return new Blob(zipParts(list), { type: 'application/zip' });
  };
  /* 엑셀(xlsx) 시트 여러 장 · 병합 칸 · 서류 서식: ADM.xlsxBook([{name, rows:[[칸…]…], merges:['A1:Y1', …], cols:[너비…],
       border:['A3:Y6'](가는 테두리·줄바꿈), head:['A3:Y3'](굵게·가운데·옅은 바탕·테두리), title:['A1'](굵게 큰 글씨·가운데), heights:{줄번호:높이}, print:{landscape, fitWidth}}]) → Blob
     숫자는 숫자 칸으로, 빈 값은 칸을 만들지 않음(서식 범위 안의 빈 칸은 서식만 있는 칸). 서식 칸이 하나도 없으면 예전과 같은 파일(styles 없음) */
  ADM.xlsxBook = function (sheets) {
    const col = i => { let s = ''; for (i += 1; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
    const colNo = s => { let n = 0; for (const ch of s) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
    const x = v => String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const cell = (v, ci, ri, st) => { const r = col(ci) + (ri + 1), s = st ? ` s="${st}"` : ''; if (v == null || v === '') return st ? `<c r="${r}"${s}/>` : ''; return typeof v === 'number' && isFinite(v) ? `<c r="${r}"${s}><v>${v}</v></c>` : `<c r="${r}"${s} t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`; };
    const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', NS = 'http://schemas.openxmlformats.org/', RT = NS + 'officeDocument/2006/relationships';
    sheets = (sheets && sheets.length ? sheets : [{ rows: [] }]).map((sh, i) => Object.assign({}, sh, { name: (String(sh.name || 'Sheet' + (i + 1)).replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31).trim() || 'Sheet' + (i + 1)) }));
    const used = {}; sheets.forEach((sh, i) => { let n = sh.name, k = 2; while (used[n.toLowerCase()]) n = sh.name.slice(0, 28) + ' ' + k++; used[n.toLowerCase()] = 1; sh.name = n; });
    let styled = false;
    const sheetXml = sh => {
      const cols = (sh.cols || []).map((w, i) => (w ? `<col min="${i + 1}" max="${i + 1}" width="${+w}" customWidth="1"/>` : '')).join('');
      const mg = (sh.merges || []).filter(m => /^[A-Z]+\d+:[A-Z]+\d+$/.test(m));
      const st = {}, rows = (sh.rows || []).map(r => (r || []).slice());   // st['줄,칸'] = 서식 번호(1 테두리 · 2 머리글 · 3 제목)
      [['border', 1], ['head', 2], ['title', 3]].forEach(([k, n]) => (sh[k] || []).forEach(rg => {
        const m = String(rg).match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/); if (!m) return;
        const c1 = colNo(m[1]), r1 = +m[2] - 1, c2 = m[3] ? colNo(m[3]) : c1, r2 = m[4] ? +m[4] - 1 : r1;
        for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { st[r + ',' + c] = n; while (rows.length <= r) rows.push([]); }
      }));
      if (Object.keys(st).length) styled = true;
      const ht = sh.heights || {}, pr = sh.print || {};
      const rowXml = (r, ri) => { const n = Math.max(r.length, ...Object.keys(st).filter(k => +k.split(',')[0] === ri).map(k => +k.split(',')[1] + 1)), out = [];
        for (let ci = 0; ci < n; ci++) out.push(cell(r[ci], ci, ri, st[ri + ',' + ci])); return `<row r="${ri + 1}"${ht[ri + 1] ? ` ht="${+ht[ri + 1]}" customHeight="1"` : ''}>${out.join('')}</row>`; };
      return H + `<worksheet xmlns="${NS}spreadsheetml/2006/main">` + (pr.fitWidth ? '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' : '') + (cols ? `<cols>${cols}</cols>` : '') + '<sheetData>' + rows.map(rowXml).join('') + '</sheetData>'
        + (mg.length ? `<mergeCells count="${mg.length}">${mg.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '')
        + (pr.fitWidth || pr.landscape ? '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9"' + (pr.landscape ? ' orientation="landscape"' : '') + (pr.fitWidth ? ' fitToWidth="1" fitToHeight="0"' : '') + '/>' : '') + '</worksheet>';
    };
    const sheetFiles = sheets.map((s, i) => ['xl/worksheets/sheet' + (i + 1) + '.xml', sheetXml(s)]);
    const B = '<left style="thin"><color rgb="FF808080"/></left><right style="thin"><color rgb="FF808080"/></right><top style="thin"><color rgb="FF808080"/></top><bottom style="thin"><color rgb="FF808080"/></bottom><diagonal/>';
    const styles = H + `<styleSheet xmlns="${NS}spreadsheetml/2006/main"><fonts count="3"><font><sz val="10"/><name val="맑은 고딕"/></font><font><b/><sz val="10"/><name val="맑은 고딕"/></font><font><b/><sz val="16"/><name val="맑은 고딕"/></font></fonts>`
      + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDDEBF7"/><bgColor indexed="64"/></patternFill></fill></fills>'
      + `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${B}</border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>`
      + '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
      + '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>'
      + '<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'
      + '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf></cellXfs>'
      + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
    const files = [
      ['[Content_Types].xml', H + `<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` + sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + (styled ? '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' : '') + '</Types>'],
      ['_rels/.rels', H + `<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${RT}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', H + `<workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${RT}"><sheets>` + sheets.map((s, i) => `<sheet name="${x(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', H + `<Relationships xmlns="${NS}package/2006/relationships">` + sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="${RT}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + (styled ? `<Relationship Id="rId${sheets.length + 1}" Type="${RT}/styles" Target="styles.xml"/>` : '') + '</Relationships>']]
      .concat(sheetFiles, styled ? [['xl/styles.xml', styles]] : []);
    return new Blob(zipParts(files), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  };
  /* 엑셀(xlsx) 파일 만들기(시트 1장, 이름 Sheet1). rows = [[칸,…],…] 첫 줄이 머리글. 숫자는 숫자 칸으로 — 예전 호출 그대로 */
  ADM.xlsx = function (rows) { return ADM.xlsxBook([{ name: 'Sheet1', rows: rows || [] }]); };
  /* 엑셀로 내려받기(아름과 같이 엑셀 파일 .xlsx). rows = [[칸,…],…] 첫 줄이 머리글. 이름이 .csv 로 와도 .xlsx 로 바꿔 내려준다 */
  ADM.download = function (name, rows) {
    name = String(name || '내려받기').replace(/\.(csv|xls)$/i, '') ; if (!/\.xlsx$/i.test(name)) name += '.xlsx';
    rows = (rows || []).map(r => (r || []).map(c => (c == null ? '' : typeof c === 'number' ? c : String(c))));
    const blob = ADM.xlsx(rows), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    ADM.lastDownload = { name, rows, blob };
  };
  /* 엑셀에서 복사해 붙인 글 → [[칸,…],…] */
  ADM.parsePaste = text => String(text || '').split(/\r?\n/).map(l => l.split(/\t|,/).map(s => s.trim())).filter(r => r.some(Boolean));

  /* ---------- 팝업(모달) — 아름의 새 창 팝업 자리. 겹쳐 열 수 있음 ---------- */
  const stack = [];
  ADM.modal = function (title, html, opt) {
    opt = opt || {};
    const el = document.createElement('div'); el.className = 'modal';
    el.innerHTML = `<div class="modal__bg"></div><div class="modal__box" style="width:${opt.width || 900}px" role="dialog" aria-modal="true"><div class="modal__head"><h3>${esc(title)}</h3><button class="modal__x" aria-label="닫기">×</button></div><div class="modal__body">${html}</div></div>`;
    if (opt.live) el.dataset.live = '1';
    document.body.appendChild(el); stack.push({ el, opt, at: Date.now() });
    const close = () => ADM.closeModal(el);
    $('.modal__x', el).onclick = close; $('.modal__bg', el).onclick = close;
    $$('[data-close]', el).forEach(b => (b.onclick = close));
    return $('.modal__body', el);
  };
  ADM.closeModal = function (el) {
    const i = el ? stack.findIndex(s => s.el === el || s.el.contains(el)) : stack.length - 1; if (i < 0) return;
    const s = stack.splice(i, 1)[0]; s.el.remove(); if (s.opt.onClose) s.opt.onClose();
    /* 팝업이 열린 동안 다른 화면이 자료를 바꿔 미뤄 둔 다시 그리기: 마지막 팝업이 닫히면 바로 한다(글을 치는 중이면 띠만 남김) */
    const fr = $('#fresh'); if (!stack.length && fr && !fr.hidden && !ADM._typing()) ADM.refresh();
  };
  ADM._typing = () => { const a = document.activeElement, v = $('#view'); return !!(a && v && v.contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !/^(checkbox|radio|button|submit)$/.test(a.type || '') && a.value !== (a.defaultValue || '')); };
  ADM.modalOpen = () => stack.length > 0;
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && stack.length) ADM.closeModal(); });

  /* ---------- 메뉴·화면 등록 ---------- */
  /* 9차(s4): 단추를 빠르게 두 번 누르면 첫 처리 뒤 다시 그려진 목록의 다른 줄(다른 회원 신청·다른 결제)이 둘째 클릭을 받는다 →
     같은 자리 두 번째 클릭(detail≥2)과, 확인창을 거친 처리 직후 0.7초 안의 단추 클릭은 버린다 */
  if (typeof document !== 'undefined') {
    let lastOk = 0; const conf = window.confirm.bind(window);
    window.confirm = function (m) { const r = conf(m); if (r) lastOk = Date.now(); return r; };
    document.addEventListener('click', e => {
      const b = e.target && e.target.closest && e.target.closest('button, .btn'); if (!b) return;
      if (e.detail > 1 || (lastOk && Date.now() - lastOk < 700 && b.closest('table') && !b.closest('.modal, [role=dialog]'))) { /* GPT2: 목록 줄 단추만(메뉴·다른 단추는 그대로) */ e.stopImmediatePropagation(); e.preventDefault(); }
    }, true);
  }
  ADM.MENUS = ['대행종합관리', '미니몰', '회원관리', '게시판관리', '홈페이지관리', '쿠폰관리', 'SMS관리', '환경설정', '랙관리', '통계관리', '오늘 할 일', '개발관리'];   // 9차(s3): 아름에 없는 메뉴는 맨 끝(규약 ★)
  const ICON = { '오늘 할 일': '✓', '대행종합관리': '▣', '미니몰': '🛍', '회원관리': '👤', '게시판관리': '☰', '홈페이지관리': '🖥', '쿠폰관리': '🏷', 'SMS관리': '✉', '환경설정': '⚙', '랙관리': '▤', '통계관리': '◔', '개발관리': '🛠' };
  ADM.screens = {};
  /* def: {id:'order/all', menu:'대행종합관리', sub:'주문전체', order:1, hidden:false, render(params)→html, after(params, root)} */
  ADM.screen = function (def) { ADM.screens[def.id] = def; };
  ADM.pop = {};   // 팝업 함수 모음: ADM.pop.charge(orderId) 처럼 다른 파일에서 부름
  /* 화면 파일 전용 꾸밈: admin/css/<name>.css */
  ADM.css = function (name) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/' + name + '.css?v=12241837'; document.head.appendChild(l); };
  ADM.subs = menu => Object.values(ADM.screens).filter(s => s.menu === menu && !s.hidden).sort((a, b) => (a.order || 0) - (b.order || 0));

  /* ---------- 길 찾기 ---------- */
  function parse() {
    const h = location.hash.replace(/^#\/?/, ''), [path, qs] = h.split('?'), params = {};
    (qs || '').split('&').filter(Boolean).forEach(kv => { const i = kv.indexOf('='); params[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1)); });
    return { id: path, params };
  }
  ADM.params = () => parse().params;
  /* 화면 옮기기. params 를 주면 주소에 실린다(검색 조건·쪽 번호를 주소에 둬서 새로고침해도 남게) */
  ADM.go = function (id, params) {
    const qs = Object.entries(params || {}).filter(([, v]) => v !== '' && v != null).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
    const h = '#/' + id + (qs ? '?' + qs : '');
    if (location.hash === h) ADM.render(); else location.hash = h;
  };
  /* 지금 화면의 조건만 바꾸기 */
  ADM.setParams = function (patch) { const r = parse(); ADM.go(ADM.cur || r.id, Object.assign({}, r.params, patch)); };

  ADM.render = function () {
    let { id, params } = parse();
    if (!ADM.screens[id]) { const first = ADM.subs(ADM.MENUS[0])[0]; if (!first) return; id = first.id; }
    /* 다른 화면으로 옮기면 열려 있던 팝업은 닫는다(뒤 화면 단추를 가리지 않게). 옮기면서 바로 연 팝업(0.15초 안)은 둔다 */
    if (ADM.cur && ADM.cur !== id) stack.slice().forEach(s => { if (Date.now() - (s.at || 0) > 150) ADM.closeModal(s.el); });
    ADM.cur = id;
    const scr = ADM.screens[id], subs = ADM.subs(scr.menu), okMenu = ADM.canMenu(scr.menu);
    $('#gnb').innerHTML = ADM.MENUS.filter(m => ADM.subs(m).length && ADM.canMenu(m)).map(m => `<a href="#/${ADM.subs(m)[0].id}" class="${m === scr.menu ? 'on' : ''}"><i>${ICON[m] || ''}</i>${esc(m)}</a>`).join('');
    $('#snb').innerHTML = subs.map(s => `<a href="#/${s.id}" class="${s.id === id || (scr.hidden && s.sub === scr.sub) ? 'on' : ''}">${esc(s.sub)}</a>`).join('');
    $('#crumb').textContent = scr.menu + ' > ' + scr.sub;
    $('#title').textContent = scr.title || scr.sub;
    const view = $('#view'), y = ADM._keepScroll ? window.scrollY : 0; ADM._keepScroll = false;
    const fr = $('#fresh'); if (fr) fr.hidden = true;
    if (!okMenu) { view.innerHTML = `<p class="empty">이 메뉴를 볼 권한이 없습니다. (${esc(scr.menu)} · 관리자 등급 ${esc((ADM.admin() || {}).role || '')})</p>`; window.scrollTo(0, 0); ADM.topbar(); return; }
    try { view.innerHTML = scr.render(params) || ''; if (scr.after) scr.after(params, view); }
    catch (e) { console.error(e); view.innerHTML = `<p class="empty">화면을 그리다 오류가 났습니다: ${esc(e.message)}</p>`; }
    $$('[data-page]', view).forEach(b => (b.onclick = () => { if (!b.disabled) ADM.setParams({ page: b.dataset.page }); }));
    window.scrollTo(0, y);
    ADM.topbar();
  };
  /* 자료가 바뀌면(저장·다른 탭) 다시 그림. 팝업이 열려 있으면 뒤 화면만 조용히 다시 그림 */
  ADM.refresh = function () { ADM._keepScroll = true; ADM.render(); };

  /* ---------- 맨 위 띠 ---------- */
  ADM.topCounts = [];  // [{label, count:()=>n, href, unit}] — 화면 파일이 넣음(1:1문의, 주문문의, 무통장결제, SMS 잔여 포인트)
  ADM.topbar = function () {
    $('#who').innerHTML = `<b data-noi18n>${esc(ADM.ME)}</b> 관리자님 접속중`;
    const AR = ['1:1문의 문의중', '주문문의 문의중', '무통장결제', 'SMS 잔여 포인트'], rank = c => { const i = AR.indexOf(c.label); return i < 0 ? AR.length : i; };
    /* 6차 v2 표1-9: 볼 수 없는 큰 메뉴의 건수 칸은 싣지 않는다(칸의 주소 → 화면 → 큰 메뉴 권한) */
    const seen = c => { const id = String(c.href || '').replace(/^#\//, '').split('?')[0], s = ADM.screens[id]; return !s || !ADM.canMenu || ADM.canMenu(s.menu); };
    $('#topcounts').innerHTML = ADM.topCounts.filter(seen).map((c, i) => [c, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(x => x[0]).map(c => { let n = 0; try { n = c.count(); } catch (e) { n = 0; } if (rank(c) >= AR.length && !(+n > 0)) return '';   // 우리가 더한 칸은 0 이면 싣지 않음(아름 4칸은 늘 보임)
      return `<a href="${c.href}" class="${rank(c) < AR.length ? '' : 'top__ours'}">${esc(c.label)} : <b>${ADM.num(+n || 0)}</b> ${esc(c.unit || '개')}</a>`; }).join('');
  };

  /* ---------- 관리자 번역 (한국어 ↔ 中文) ----------
     위 띠의 언어 선택(#lang)을 中文 으로 두면 큰 메뉴·작은 메뉴·공통 단추·주문 상태·대행종합관리 화면의 표 머리와 검색 칸 이름을 중국어(간체)로 바꾼다.
     화면 파일은 한국어로만 그리고, 그려진 글자 노드를 여기서 바꾼다(MutationObserver). 원문은 노드마다 기억해 두었다가 한국어로 돌아갈 때 그대로 되돌린다.
     글자 덩어리 전체가 사전에 있는 말로만 이루어졌을 때만 바꾼다 — 고객 이름·상품명·메모·입력값은 사전에 없으니 그대로 남는다.
     낱말은 작업자 모바일(admin/m/m.js)의 한·중 낱말과 같게 맞춘다. */
  ADM.T = {
    /* 큰 메뉴 */
    '오늘 할 일': '今日待办', '대행종합관리': '综合管理', '미니몰': '迷你商城', '회원관리': '会员管理', '게시판관리': '公告板管理', '홈페이지관리': '网站管理', '쿠폰관리': '优惠券管理', 'SMS관리': '短信管理', '환경설정': '设置', '랙관리': '货架管理', '통계관리': '统计管理', '개발관리': '开发管理',
    /* 작은 메뉴 */
    '주문전체': '全部订单', '상품전체': '全部商品', '입금(결제)확인': '查看付款记录', '노데이터': '无主包裹', '주문문의': '订单咨询',
    '회원목록': '会员列表', '통장 거래내역': '银行流水', '탈퇴회원': '已注销会员', '예치금신청내역': '预付款申请记录', '예치금사용내역': '预付款使用记录', '무통장자동확인': '汇款自动确认', '알림메시지': '通知消息', '회원등업관리': '会员升级管理', '예치금환불신청': '预付款退款申请', '1:1문의': '1:1咨询', '세금계산서요청': '税务发票申请', '세무정산': '税务结算',
    '쿠폰발급내역': '优惠券发放记录', '이벤트쿠폰': '活动优惠券',
    'SMS 발송': '发送短信', '알림톡 발송내역': '通知发送记录', '알림톡(SMS) 관리': '通知(短信)管理', 'SMS 문구관리': '短信文案管理', '포인트내역': '积分记录', '발송 연동 설정': '发送接口设置',
    '회원등급관리': '会员等级管理', '센터관리': '仓库管理', '배송비요율': '运费价格表', '입금계좌관리': '收款账户管理', '관세청고시환율': '海关公告汇率', '적용환율': '适用汇率', '품목관리': '品类管理', '운송장대역폭관리': '运单号段管理', '부가서비스관리': '增值服务管理', '택배추가비용': '快递附加费', '도서산간배송비': '偏远地区运费', '관리자권한관리': '管理员权限管理', '출항일정': '开船日程', '직출고 센터': '直发仓库', '기본정보': '基本信息',
    '랙사용관리': '货架使用管理', '랙정보 로그': '货架日志',
    '게시판설정': '公告板设置', '공지사항': '公告', '서비스 문의/제안하기': '服务咨询/建议', '이용후기': '使用评价', '자주하는질문(FAQ)': '常见问题(FAQ)',
    '메인롤링배너': '首页轮播图', '추천상품관리': '推荐商品管理', '출항스케쥴관리': '开船日程管理', '쇼핑정보관리': '购物信息管理', '이벤트관리': '活动管理', '팝업관리': '弹窗管理', '페이지관리': '页面管理',
    '상품목록': '商品列表', '카테고리 관리': '分类管理', '주문통계': '订单统计', '회원별통계': '会员统计', '작업자통계': '操作员统计', '작업자로그': '操作员日志', '개발보드': '开发看板', '시스템 현황': '系统状态',
    /* 위 띠 */
    '배송대행 관리 –': '转运管理 –', '관리자님 접속중': '管理员已登录', '1:1문의 문의중': '1:1咨询 待回复', '주문문의 문의중': '订单咨询 待回复', '무통장결제': '汇款付款', 'SMS 잔여 포인트': '短信剩余点数', '배송대행 진행': '转运进行中', '구매대행 진행': '代购进行中', '리턴대행 진행': '退货进行中', '재고관리 진행': '库存进行中', '세금계산서 요청': '税务发票申请',
    '⚙ 정보수정': '⚙ 修改信息', '작업자 모바일': '操作员手机版', '홈페이지': '主页', '개': '个', '건': '件', '다른 화면에서 자료가 바뀌었습니다.': '其他页面已更新数据。', '새로 보기': '刷新',
    /* 공통 단추·말 */
    '검색': '查询', '저장': '保存', '닫기': '关闭', '삭제': '删除', '수정': '修改', '등록': '登记', '취소': '取消', '확인': '确认', '추가': '添加', '초기화': '重置', '전체': '全部', '선택': '选择', '상세': '详情', '보기': '查看', '목록': '列表', '답변': '回复', '처리': '处理', '인쇄': '打印', '적용': '应用', '복사': '复制', '예': '是', '아니오': '否', '포함': '包含', '없음': '无',
    '엑셀다운로드': '下载Excel', '엑셀 다운로드': '下载Excel', '엑셀업로드': '上传Excel', '추가 검색': '更多查询条件', '일자': '日期', '내용': '内容', '번호': '编号', '사진': '照片', '결과': '结果', '작성자': '作者', '이미지': '图片', '메모': '备注', '제목': '标题', '사용여부': '是否使用', '사용': '使用', '사용안함': '不使用', '금액': '金额', '합계': '合计', '이름': '姓名', '연락처': '联系方式', '주소': '地址', '이메일': '邮箱',
    /* 주문 상태(상태판·목록·상태변경 선택지) */
    '구매대행': '代购', '구매견적': '代购报价', '결제대기': '待付款', '결제완료': '已付款', '구매완료': '已采购', '구매최종완료': '代购最终完成',
    '배송대행': '转运', '임시저장': '草稿', '접수신청': '已申请',
    '입/출고': '入库/出库', '입고처리중': '入库处理中', '입고완료': '已入库', '출고대기': '待出库', '출고완료': '已出库', '추가비용결제대기': '附加费待付款', '추가비용결제완료': '附加费已付款', '추가비용 결제대기': '附加费待付款', '추가비용 결제완료': '附加费已付款', '출고완료 30일후': '出库满30天',
    '오류': '异常', '오류입고': '异常入库', '오류무시': '忽略异常', '출고보류': '暂缓出库', '신청취소': '取消申请', '중국창고 임시보류': '中国仓库暂存', '미도착': '未到货', '포장준비중': '打包中', '포장중': '打包中',
    '반품관리': '退货管理', '반품신청': '申请退货', '반품완료': '退货完成', '반품 결제대기': '退货待付款', '반품 결제완료': '退货已付款', '환불완료': '已退款',
    '구매 견적요청': '代购报价', '구매 결제대기': '代购待付款', '구매 결제완료': '代购已付款',
    '재고관리': '库存管理', '재고전체내역': '全部库存记录', '재고신청': '库存申请', '사용가능': '可用', '재고소진': '库存用完', '재고배송내역': '库存发货记录', '재고입고': '库存入库', '재고등록': '库存登记', '재고 오류입고': '库存异常入库', '재고': '库存',
    '반품대행': '退货', '쇼핑몰': '商城', '리턴대행': '退货',
    /* 대행종합관리 > 주문전체: 상태판 아래 단추 · 검색 칸 */
    '상태판 접기': '收起状态栏', '상태판 펼치기': '展开状态栏', '입고스캔': '入库扫描', '접수라벨출력': '打印收货标签', '화물운송장 업로드': '上传货运单', '운송장업로드': '上传运单', '상품정보다운로드': '下载商品信息', '상품전체펼쳐보기': '展开全部商品', '상품전체보기': '查看全部商品', '출고완료1개월이동': '移至出库满1个月', '운송장대량등록': '批量登记运单',
    '센터': '仓库', '주문상태': '订单状态', '신청구분': '申请类型', '운송방식': '运输方式', '입고상태': '入库状态', '주문번호': '订单号', '운송장번호': '运单号', '회원명': '会员名', '사서함': '会员箱号', '사서함번호': '会员箱号', '수취인': '收件人', '수취인명': '收件人', '통관구분': '清关类型', '상품번호': '商品编号', '트래킹번호': '快递单号', '트레킹번호': '快递单号', '샵오더번호': '店铺订单号', '쇼핑몰오더번호': '商城订单号', '쇼핑몰 오더번호': '商城订单号', '서브트래킹': '子快递单号',
    '아이디': '账号', '영문상품': '英文品名', '상품명': '商品名', '상품명(옵션포함)': '商品名(含规格)', '자체관리코드': '自管编码', '바코드번호': '条码号', '진공포장팩': '真空包装袋', '노데이터구분': '无主包裹类型', '재고구분': '库存类型', '결제방식': '付款方式', '자동결제': '自动付款', '수동결제': '手动付款',
    '= 선택': '= 选择', '= 전체': '= 全部', '= 상태변경': '= 更改状态', '개인': '个人', '사업자': '企业', '입고예정': '待入库', '부분입고': '部分入库', '부분입고(수량)': '部分入库', '센터도착': '已到仓', '품절(배송)': '缺货(配送)', '폐기': '废弃',
    '해운': '海运', '항공': '空运', 'LCL해운': 'LCL海运', 'LCL 해운': 'LCL海运', '위해': '威海', '광저우': '广州', '이우': '义乌', '중국': '中国',
    '주문상태 클릭 또는 검색을 이용하십시오.': '请点击订单状态或使用查询。',
    /* 주문전체: 표 머리 */
    '출고여부': '是否出库', '이전 주문번호': '原订单号', '트래킹수': '快递单数', '입고수': '入库数', '수량': '数量', '총액': '总额', '결제금액(무게)': '付款金额(重量)', '출고일자': '出库日期', '랙번호': '货架号', '이전 랙번호': '原货架号', '진행상태': '进度', '등록일': '登记日', '수정일': '修改日',
    /* 주문전체: 줄 단추 · 덧줄 · 일괄 줄 */
    '주문보기': '查看订单', '주문로그': '订单日志', '주문복사': '复制订单', '주문 문의': '订单咨询', '구매비용': '代购费用', '수취인수정': '修改收件人', '고객메모': '客户备注', '랙발행': '分配货架', '부가서비스': '增值服务', '물류센터 요청사항': '仓库要求', '관리자 메모': '管理员备注', '박스 수': '箱数', '재고번호': '库存号', '원 주문번호': '原订单号',
    '묶음': '合箱', '나눔': '分箱', '배송묶음': '合箱发货', '나눔배송': '分箱发货', '화물운송장등록': '登记货运单', '배송비용': '运费', '운송장등록': '登记运单', '운송장번호등록': '登记运单号', '운송장출력': '打印运单', '운송장 박스수 변경': '修改运单箱数', '서브운송장 수정': '修改子运单', '반품비용': '退货费用', '반품정보': '退货信息', '반품 운송장등록': '登记退货运单', '구매전체환불': '代购全额退款', '결제취소': '取消付款', '통관조회': '清关查询', '출고취소': '取消出库', '재고 배송신청': '库存发货申请', '입금요청': '催款', '예치금결제': '预付款支付', '예치금 결제': '预付款支付', '추가결제비용': '附加付款费用', '비용리셋': '重置费用',
    '국제 배송비용': '国际运费', '추가비용': '附加费', '통관비용': '清关费', '미입금': '未付款', '리셋': '重置', '무통장 처리': '汇款处理', '국제 배송비용 리셋': '重置国际运费', '국제 배송비용 무통장 처리': '国际运费汇款处理', '구매비용 리셋': '重置代购费用', '구매비용 무통장 처리': '代购费用汇款处理',
    '상태변경': '更改状态', '주문상태변경': '更改订单状态', 'SMS 발송': '发送短信', 'SMS 발송안함': '不发送短信', 'SMS 회원발송': '向会员发送短信', '발송안함': '不发送', '유효': '有效', '실사촬영': '实拍', '추가 촬영': '加拍', '추가 촬영 해주세요': '请加拍', '해주세요': '请拍摄', '실사보기': '查看实拍', '재고주문건': '库存订单',
    /* 상품전체 · 입금(결제)확인 · 노데이터 · 주문문의 */
    '통관품목': '清关品类', '단가 * 수량': '单价 * 数量', '입고스캔일': '入库扫描日', '상품로그': '商品日志', '상품 메모': '商品备注', '회원명·아이디': '会员名·账号', '오더번호 입력': '输入订单号',
    '결제수단': '付款方式', '무통장입금': '银行汇款', '신용카드': '信用卡', '신청일': '申请日', '결제여부': '付款状态', '입금대기중': '等待汇款', '결제번호': '付款编号', '검색항목': '查询项', '회원이름': '会员姓名', '회원아이디': '会员账号', '입금자명': '汇款人', '비용 종류': '费用类型', '신청일자': '申请日期', '결제비용': '付款费用', '사용예치금': '使用预付款', '무통장금액': '汇款金额', '결제주문번호': '付款订单号', '결제일자': '付款日期', '내역': '明细', '입금확인': '确认到账', '입금 확인': '确认到账', '청구취소': '取消收费', '무통장입금 취소': '取消银行汇款', '입금 금액': '汇款金额', '입금예정일': '预计汇款日', '입금 계좌': '收款账户', '걸린 주문': '关联订单',
    '일자검색': '日期查询', '노데이터번호': '无主包裹编号', '매칭여부': '匹配状态', '미매칭': '未匹配', '매칭완료': '已匹配', '최종완료': '最终完成', '오래된 노데이터 삭제': '删除旧无主包裹', '자동 매칭': '自动匹配', '노데이터 등록': '登记无主包裹', '착불비': '到付费', '입고자': '入库人', '무게 · 메모': '重量 · 备注', '매칭': '匹配', '회원지정': '指定会员', '랙': '货架',
    '확인여부': '确认状态', '미확인': '未确认', '문의중': '咨询中', '답변완료': '已回复', '문의 상태(주문 기준)': '咨询状态(按订单)',
    /* 세무정산 */
    '결제일': '付款日', '회원': '会员', '회원구분': '会员类型', '증빙': '凭证', '발행상태': '开票状态', '발행일': '开票日', '사업자등록번호': '营业执照号', '상호': '公司名', '공급가액': '不含税金额', '부가세': '增值税', '세금계산서': '税务发票', '현금영수증': '现金收据', '미발행': '未开票', '요청': '已申请', '발행완료': '已开票', '미요청': '未申请', '발행완료 처리': '标记已开票', '발행취소': '取消开票', '홈택스 일괄발행 양식 다운로드': '下载Hometax批量开票表', '배송비': '运费', '구매비': '代购费', '관세': '关税', '반품': '退货', '예치금': '预付款', '무통장': '汇款', '카드': '银行卡', '카드전표': '刷卡凭证'
  };
  /* 4차: 남은 화면 글 사전(한 줄에 여러 낱말). 긴 글은 낱말 이어 붙이기(tSeg)로 풀린다 */
  Object.entries({
    "닫 기": "关 闭",
    "저 장": "保 存",
    "취 소": "取 消",
    "목 록": "列 表",
    "미리보기": "预览",
    "노출": "显示",
    "지우기": "清除",
    "지움": "已清除",
    "SMS문구 저장": "保存短信文案",
    "걸림": "命中",
    "개당": "每个",
    "건당": "每件",
    "일반": "普通",
    "목록통관": "清单通关",
    "일반통관": "一般通关",
    "피드백": "反馈",
    "본문(HTML)": "正文(HTML)",
    "본문": "正文",
    "관리자": "管理员",
    "앞 칸으로": "移到前一列",
    "다음 칸으로": "移到下一列",
    "조회": "查询",
    "사이즈": "尺码",
    "색상": "颜色",
    "페이지이름": "页面名称",
    "랙 이동": "移动货架",
    "완료": "完成",
    "소": "小",
    "중": "中",
    "대": "大",
    "국가": "国家",
    "중지": "停用",
    "카테고리": "分类",
    "예치금 충전": "预付款充值",
    "상태": "状态",
    "고객 화면": "客户页面",
    "연동": "对接",
    "운영": "运营",
    "박스번호": "箱号",
    "아름에 없는 단추": "原系统没有的按钮",
    "아름에 없는 상태": "原系统没有的状态",
    "쿠폰할인": "优惠券折扣",
    "상시판매": "长期销售",
    "상품 펼치기": "展开商品",
    "상품 접기": "收起商品",
    "접기": "收起",
    "사용중": "使用中",
    "오픈중": "开放中",
    "결제": "付款",
    "발송센터": "发货仓库",
    "우편번호": "邮编",
    "작업자": "操作员",
    "기간": "期间",
    "포장옵션": "包装选项",
    "통관옵션": "清关选项",
    "기타옵션": "其他选项",
    "검수옵션": "验货选项",
    "가구옵션": "家具选项",
    "제거옵션": "拆除选项",
    "원산지작업 옵션": "原产地作业选项",
    "기본금액": "基本金额",
    "계좌번호": "账号",
    "보류": "暂缓",
    "분류": "类别",
    "기타": "其他",
    "종합몰": "综合商城",
    "쇼핑몰비용": "商城费用",
    "대표 결정": "负责人决定",
    "총금액": "总金额",
    "탈퇴": "注销",
    "수동처리": "手动处理",
    "미완료": "未完成",
    "회원만가능": "仅会员",
    "글쓰기": "写帖",
    "조회수": "浏览量",
    "자신": "本人",
    "상품이름": "商品名称",
    "중앙여부": "是否居中",
    "쿠폰 발급": "发放优惠券",
    "통관 완료": "清关完成",
    "구분": "区分",
    "코드": "编码",
    "걸리는 곳 없음": "无命中",
    "무게": "重量",
    "숨김": "隐藏",
    "로켓그로스작업": "Rocket Growth作业",
    "사용 구분": "使用类型",
    "사용구분": "使用类型",
    "랙코드": "货架编码",
    "엑셀 내려받기": "下载Excel",
    "개발 중": "开发中",
    "주문정보": "订单信息",
    "상품정보": "商品信息",
    "오더번호저장": "保存订单号",
    "오더번호 저장": "保存订单号",
    "오더번호": "订单号",
    "브랜드": "品牌",
    "셀러": "卖家",
    "회원등급": "会员等级",
    "휴대폰번호": "手机号",
    "휴대폰": "手机",
    "신청": "申请",
    "완료여부": "是否完成",
    "자료가 없습니다.": "没有数据。",
    "예금주": "户名",
    "발행 전": "开票前",
    "모두": "全部",
    "회원가입": "会员注册",
    "순번": "序号",
    "이벤트": "活动",
    "일": "日",
    "문구": "文案",
    "배송 완료": "配送完成",
    "알림톡": "通知消息",
    "연동 전": "对接前",
    "화면에만 남김": "仅保留在页面",
    "환율": "汇率",
    "사용 여부": "是否使用",
    "대표": "负责人",
    "1월": "1月",
    "2월": "2月",
    "3월": "3月",
    "4월": "4月",
    "5월": "5月",
    "6월": "6月",
    "7월": "7月",
    "8월": "8月",
    "9월": "9月",
    "10월": "10月",
    "11월": "11月",
    "12월": "12月",
    "월": "月",
    "화": "火",
    "수": "水",
    "목": "木",
    "금": "金",
    "토": "土",
    "년": "年",
    "년도": "年度",
    "쉼표로 나눔": "用逗号分隔",
    "다중 첨부파일": "多个附件",
    "첨부파일": "附件",
    "고객 화면에 보임": "在客户页面显示",
    "팝업": "弹窗",
    "좌표설정": "坐标设置",
    "좌표": "坐标",
    "오늘 하루 안 보기": "今天不再显示",
    "대한민국": "韩国",
    "인천": "仁川",
    "쿠팡 문서": "Coupang文件",
    "배송센터": "配送仓库",
    "배송 요청사항": "配送要求",
    "상품코드": "商品编码",
    "주문사이트": "下单网站",
    "단가": "单价",
    "코멘트": "留言",
    "종료": "结束",
    "판매기간": "销售期间",
    "카테고리 이름": "分类名称",
    "회원코드": "会员编码",
    "예치금 환불": "预付款退款",
    "환불 완료": "退款完成",
    "발행 처리": "开票处理",
    "게시판이름": "公告板名称",
    "타입": "类型",
    "비밀글여부": "是否私密",
    "후기": "评价",
    "공지": "公告",
    "타겟": "打开方式",
    "가격": "价格",
    "사이트 이름": "网站名称",
    "사이트": "网站",
    "노출기간": "显示期间",
    "발급구분": "发放类型",
    "쿠폰종류": "优惠券类型",
    "받는 사람": "收件人",
    "보내는 사람": "发件人",
    "등급이름": "等级名称",
    "배송건수": "配送件数",
    "등업쿠폰": "升级优惠券",
    "센터코드": "仓库编码",
    "측정무게단위": "计重单位",
    "전화번호": "电话",
    "은행이름": "银行名称",
    "품목이름": "品类名称",
    "영문": "英文",
    "중문": "中文",
    "목록통관 여부": "是否清单通关",
    "항공반입금지": "禁止空运",
    "항공 반입 금지": "禁止空运",
    "택배사": "快递公司",
    "신청서 노출": "申请单显示",
    "자동 조건": "自动条件",
    "고객 설명": "客户说明",
    "지역명": "地区名",
    "담당센터": "负责仓库",
    "관리자등급": "管理员等级",
    "센터장": "仓库主管",
    "등록구분": "登记类型",
    "작업자이름": "操作员姓名",
    "상위 카테고리": "上级分类",
    "순서": "顺序",
    "공지글 여부": "是否公告",
    "칸": "格",
    "총 수량": "总数量",
    "수취인주소 변경": "修改收件地址",
    "주소 및 연락처": "地址及联系方式",
    "국내택배사": "韩国快递公司",
    "센터 요청사항": "仓库要求",
    "센터요청사항": "仓库要求",
    "사전 주문 보기": "查看原订单",
    "판매여부": "销售状态",
    "상품등록": "登记商品",
    "마감": "截止",
    "카테고리 정렬": "分类排序",
    "마지막 접속일": "最后登录日",
    "가입일": "注册日",
    "입금자": "汇款人",
    "입금인": "汇款人",
    "처리일": "处理日",
    "읽음": "已读",
    "유효일": "有效期",
    "머릿말": "分类标签",
    "머릿글": "分类标签",
    "통관": "清关",
    "보상": "赔偿",
    "배너템플릿": "横幅模板",
    "상시": "长期",
    "만료": "过期",
    "이벤트여부": "是否活动",
    "이벤트중": "活动中",
    "오픈여부": "是否开放",
    "미사용": "未使用",
    "대상": "对象",
    "일괄 발급": "批量发放",
    "문자보관함": "短信存档",
    "문자 내용": "短信内容",
    "결제 요청": "付款请求",
    "재발송": "重发",
    "시험 발송": "测试发送",
    "환율등록": "登记汇率",
    "시작": "开始",
    "사용한 랙 수": "已用货架数",
    "이동": "移动",
    "실사건수": "实拍件数",
    "포장건수": "打包件数",
    "상품 원가": "商品成本",
    "판매 가격": "销售价格",
    "품목": "品类",
    "썸네일 이미지": "缩略图",
    "썸네일": "缩略图",
    "대표이미지": "主图",
    "간단설명": "简介",
    "쇼핑 사이트": "购物网站",
    "원산지": "原产地",
    "상세설명": "详细说明",
    "영문 상품명": "英文品名",
    "상품 주소": "商品链接",
    "등록/수정": "登记/修改",
    "페이지수": "页数",
    "공지수": "公告数",
    "설정": "设置",
    "파일사이즈": "文件大小",
    "보기 여부": "是否可看",
    "쓰기": "写",
    "덧글": "评论",
    "덧글쓰기": "写评论",
    "여부": "与否",
    "기본내용사용여부": "是否使用默认内容",
    "기본 내용": "默认内容",
    "배너": "横幅",
    "사용유무": "是否使用",
    "새창": "新窗口",
    "비우면 상시": "留空为长期",
    "추천상품": "推荐商品",
    "추천구분": "推荐类型",
    "추천": "推荐",
    "상품URL": "商品URL",
    "상품이미지": "商品图片",
    "요일 선택": "选择星期",
    "요일": "星期",
    "도착 예정": "预计到达",
    "출항 후": "开船后",
    "쇼핑정보": "购物信息",
    "이벤트 기간": "活动期间",
    "노출 기간": "显示期间",
    "구매수수료": "代购手续费",
    "포인트적립": "积分累积",
    "입금계좌": "收款账户",
    "가능": "可以",
    "국내운송사": "韩国承运商",
    "요금": "费用",
    "수량마다 요금": "按数量计费",
    "같이 못 켜는 코드": "不可同时启用的编码",
    "영문 대문자": "英文大写",
    "도선료": "渡船费",
    "비우면 전체 센터": "留空为全部仓库",
    "시작번호": "起始号",
    "종료번호": "结束号",
    "총 랙 수": "货架总数",
    "트래킹 수": "快递单数",
    "중량": "重量",
    "받을 곳": "收货地",
    "서브운송장번호 등록": "登记子运单号",
    "대표 운송장번호": "主运单号",
    "서브 운송장번호": "子运单号",
    "구매비용 견적": "代购费用报价",
    "실사": "实拍",
    "바코드": "条码",
    "재고에서 불러온 상품 줄": "从库存调入的商品行",
    "배송센터 및 서비스 유형": "配送仓库及服务类型",
    "상품입고상태": "商品入库状态",
    "총수량": "总数量",
    "반품하기": "申请退货",
    "등록쿠폰": "已登记优惠券",
    "수령인 정보 입력": "收件人信息",
    "관리자 처리": "管理员处理",
    "결제할 금액": "应付金额",
    "실사 사진 모아 보기": "查看全部实拍照片",
    "주문 기록": "订单记录",
    "실사 사진 크게 보기": "放大实拍照片",
    "실사 사진": "实拍照片",
    "목록으로": "返回列表",
    "부피": "体积",
    "미분류": "未分类",
    "판매중": "销售中",
    "미오픈": "未开放",
    "표시가격": "标价",
    "판매가격": "售价",
    "품절": "缺货",
    "위안": "元",
    "원": "韩元",
    "카테고리 등록": "登记分类",
    "등록일시": "登记时间",
    "등급선택": "选择等级",
    "등급변경": "更改等级",
    "선택 회원에게 알림메시지": "向所选会员发通知",
    "탈퇴취소": "取消注销",
    "최종탈퇴": "最终注销",
    "환불": "退款",
    "신청번호": "申请编号",
    "입금": "汇款",
    "계좌정보": "账户信息",
    "구매상품 환불": "代购商品退款",
    "잔여 예치금": "剩余预付款",
    "시작일": "开始日",
    "종료일": "结束日",
    "입금일": "汇款日",
    "읽음여부": "是否已读",
    "읽지않음": "未读",
    "알림메시지발송": "发送通知消息",
    "보낸사람": "发送人",
    "보낸일자": "发送日期",
    "일수": "天数",
    "6개월": "6个月",
    "1년": "1年",
    "누적": "累计",
    "발급여부": "是否发放",
    "발급": "发放",
    "미발급": "未发放",
    "30일": "30天",
    "60일": "60天",
    "90일": "90天",
    "120일": "120天",
    "회원등업처리": "会员升级处理",
    "현재등급": "当前等级",
    "완료건수": "完成件数",
    "다음등급": "下一等级",
    "다음등급정보": "下一等级信息",
    "환불 대기": "待退款",
    "거절": "拒绝",
    "환불 금액": "退款金额",
    "환불 계좌": "退款账户",
    "답변일": "回复日",
    "발행여부": "是否开票",
    "발행 여부": "是否开票",
    "발행": "开票",
    "받을 이메일": "接收邮箱",
    "선택 발행 처리": "所选开票处理",
    "게시판 등록": "登记公告板",
    "게시판": "公告板",
    "사용여부": "是否使用",
    "쓰기권한 여부": "写权限",
    "보기권한 여부": "查看权限",
    "덧글권한 여부": "评论权限",
    "페이지글수": "每页条数",
    "공지글수": "公告条数",
    "확인중": "确认中",
    "배너등록": "登记横幅",
    "배너정렬": "横幅排序",
    "스케쥴 등록": "登记日程",
    "달력 보기": "查看日历",
    "카테고리관리": "分类管理",
    "사이트 등록": "登记网站",
    "노출여부": "是否显示",
    "노출중": "显示中",
    "이벤트등록": "登记活动",
    "팝업등록": "登记弹窗",
    "중앙": "居中",
    "페이지 등록": "登记页面",
    "페이지": "页面",
    "사용가능여부": "是否可用",
    "사용불가": "不可用",
    "관리자 발급": "管理员发放",
    "회원등업 쿠폰발급": "会员升级优惠券",
    "회원별 쿠폰발급": "按会员发放优惠券",
    "등급별 쿠폰발급": "按等级发放优惠券",
    "소유회원": "持有会员",
    "발급일자": "发放日期",
    "이벤트기간": "活动期间",
    "발급일로 부터": "自发放日起",
    "발급일로부터": "自发放日起",
    "쿠폰 이름": "优惠券名称",
    "쿠폰": "优惠券",
    "발급 누계": "累计发放",
    "신규 가입자": "新注册会员",
    "단체발송": "群发",
    "발신번호 미등록": "未登记发件号码",
    "레벨": "级",
    "수정할 수 없는 상태입니다.": "当前状态无法修改。",
    "주문을 먼저 골라 주십시오": "请先选择订单",
    "선택 주문 건을 이동시키시겠습니까?": "确定要移动所选订单吗?",
    "선택 주문 건을 삭제시키시겠습니까?": "确定要删除所选订单吗?",
    "선택 주문 건을 배송전환 시키시겠습니까?": "确定要将所选订单转为配送吗?",
    "선택 비용을 리셋하시겠습니까?": "确定要重置所选费用吗?",
    "바꿀 상태를 골라 주십시오": "请选择要更改的状态",
    "사유": "原因",
    "됨": "成功",
    "안 됨": "失败",
    "외": "等",
    "되돌림": "回退",
    "은 고객 알림 없음": "不通知客户",
    "되돌린 변경이라 고객 알림은 보내지 않았습니다": "属于回退操作,未通知客户",
    "로 옮겼습니다": "已移动",
    "(으)로 옮겼습니다": "已移动",
    "전체목록은 주문양이 많으면 부하가 걸리니 주문상태 클릭 또는 검색을 이용하십시오.": "订单量大时全部列表会造成负担,请点击订单状态或使用查询。",
    "관세청 조회 전입니다 (형식만 확인)": "尚未向海关查询(仅核对格式)",
    "번호를 복사하고 중국 택배 조회를 엽니다": "复制单号并打开中国快递查询",
    "주문상태를 고른 목록에서 씁니다": "在已选订单状态的列表中使用",
    "아름에 없는 단추 · 입고완료된 건이 있는 주문은 지워지지 않습니다": "原系统没有的按钮 · 含已入库商品的订单无法删除",
    "아름 주문보기에는 없는 단추": "原系统订单详情中没有的按钮",
    "재고 배송 신청을 취소하고 재고 수량을 되돌립니다": "取消库存发货申请并恢复库存数量",
    "누르면 목록통관 ↔ 일반통관을 바꿉니다": "点击切换清单通关 ↔ 一般通关",
    "박스 기준 초과": "超出箱规",
    "랙 지정 대기": "待分配货架",
    "센터에 도착했고 랙 지정을 기다리는 상품이 있습니다": "有已到仓待分配货架的商品",
    "재고 부족": "库存不足",
    "세금계산서 요청": "税务发票申请",
    "국내 배송 방식": "韩国境内配送方式",
    "예약번호": "预约号",
    "입고예약": "入库预约",
    "묶음 신청": "合箱申请",
    "사진 없음": "无照片",
    "상품전체닫기": "收起全部商品",
    "배송전환": "转为配送",
    "반품비용 리셋": "重置退货费用",
    "반품비용 무통장 처리": "退货费用汇款处理",
    "추가비용 리셋": "重置附加费",
    "추가비용 무통장 처리": "附加费汇款处理",
    "통관비용 리셋": "重置清关费",
    "통관비용 무통장 처리": "清关费汇款处理",
    "Sub Tracking 등록": "登记Sub Tracking",
    "트래킹저장": "保存快递单号",
    "트래킹번호 저장": "保存快递单号",
    "트래킹번호 입력": "输入快递单号",
    "상품취소": "取消商品",
    "남은 수량": "剩余数量",
    "노데이터번호": "无主包裹编号",
    "오류": "异常",
    "판매자에게": "致卖家",
    "중국 내 배송비": "中国境内运费",
    "실": "实重",
    "반품": "退货",
    "화물": "货运",
    "쿠팡 로켓그로스": "Coupang Rocket Growth",
    "네이버 N배송": "Naver N配送",
    "박스 수를 바로 바꿉니다(아름은 [운송장 박스수 변경] 팝업)": "直接修改箱数(原系统为[修改运单箱数]弹窗)",
    "상태판 열기": "展开状态栏",
    "반품정보 수정": "修改退货信息",
    "반품정보 변경": "修改退货信息",
    "센터 변경": "更改仓库",
    "부가서비스 변경": "更改增值服务",
    "예치금 자동결제": "预付款自动付款",
    "예치금 수동결제": "预付款手动付款",
    "결제 상세": "付款详情",
    "예치금 결제": "预付款支付",
    "화물운송장등록": "登记货运单",
    "반품완료": "退货完成",
    "주문번호 / 회원이름 / 사서함번호": "订单号 / 会员姓名 / 会员箱号",
    "회원이름": "会员姓名",
    "신청구분 / 센터": "申请类型 / 仓库",
    "트래킹수": "快递单数",
    "이름(상호)": "姓名(公司名)",
    "랙번호 / 박스 수": "货架号 / 箱数",
    "고객 입력·재고": "客户填写·库存",
    "입고일": "入库日",
    "직출고 작업": "直发作业",
    "작업 메모": "作业备注",
    "작업 저장": "保存作业",
    "기타파일": "其他文件",
    "처리": "处理",
    "주문 건": "订单",
    "아이디 기억하기": "记住账号",
    "회원정보 수정": "修改会员信息",
    "등급": "等级",
    "비밀번호": "密码",
    "한글이름(필수)": "韩文姓名(必填)",
    "마스터관리자": "超级管理员",
    "저장했습니다": "已保存",
    "이름을 입력하십시오.": "请输入姓名。",
    "아이디를 입력하십시오.": "请输入账号。",
    "아이디 또는 비밀번호가 맞지 않습니다": "账号或密码不正确",
    "사용이 중지된 관리자 계정입니다": "该管理员账号已停用",
    "이 메뉴를 볼 권한이 없습니다.": "无权查看此菜单。",
    "다른 화면에서 자료가 바뀌었습니다. 이 창을 닫고 다시 열어 주십시오.": "其他页面已更新数据,请关闭此窗口后重新打开。",
    "언어": "语言",
    "메뉴 접기": "收起菜单",
    "건은 고객 알림 없음": "件不通知客户",
    "주문상태변경": "更改订单状态",
    "건 됨": "件成功",
    "건 안 됨": "件失败",
    "건": "件",
    "개": "个",
    "장": "张",
    "줄": "行",
    "번": "号",
    "포장 취소": "取消打包",
    "검수전": "待验货",
    "검수완료": "已验货",
    "상품수정": "修改商品",
    "새상품등록": "登记新商品",
    "상품삭제": "删除商品",
    "변경로그": "变更日志",
    "신청내역": "申请记录",
    "상품상태": "商品状态",
    "상품 등록": "登记商品",
    "상품 수정": "修改商品",
    "전송하기": "发送",
    "핸드폰번호": "手机号",
    "직접 발송": "直接发送",
    "대기": "等待",
    "발송": "发送",
    "실패": "失败",
    "모의": "模拟",
    "보내지 않음": "未发送",
    "전송정보": "发送信息",
    "전송내용": "发送内容",
    "전송여부": "发送状态",
    "치환 변수 보기": "查看替换变量",
    "문자내용": "短信内容",
    "바이트": "字节",
    "위치": "位置",
    "날짜": "日期",
    "포인트 충전 등록": "登记积分充值",
    "건당 포인트": "每条点数",
    "기준": "标准",
    "발송 연동": "发送对接",
    "대행사": "代理商",
    "발송 서버 주소": "发送服务器地址",
    "접속 토큰": "访问令牌",
    "발신번호": "发件号码",
    "대체 발송": "替代发送",
    "서버 확인": "检查服务器",
    "보낼 것": "发送内容",
    "준비 순서": "准备步骤",
    "센터 정렬": "仓库排序",
    "도착센터": "到达仓库",
    "공통": "通用",
    "목록통관 기준": "清单通关标准",
    "금지": "禁止",
    "운송장대역폭 등록": "登记运单号段",
    "엑셀 운송장대역폭 등록": "Excel登记运单号段",
    "대역폭순번": "号段序号",
    "운송장 대역폭": "运单号段",
    "총 대역폭 수": "号段总数",
    "사용한 운송장 수": "已用运单数",
    "사용가능한 운송장 수": "可用运单数",
    "다음 번호": "下一个号码",
    "수량마다": "按数量",
    "등록된 구간이 없습니다.": "没有已登记的区间。",
    "조건 시험": "条件测试",
    "가로": "长",
    "세로": "宽",
    "높이": "高",
    "계산": "计算",
    "도서산간 등록": "登记偏远地区",
    "등급별 메뉴 권한": "各等级菜单权限",
    "메뉴": "菜单",
    "대표자": "法人代表",
    "통신판매업 신고번호": "通信销售业申报号",
    "사업장 주소": "营业地址",
    "대표 전화": "总机电话",
    "고객센터 전화": "客服电话",
    "상담 시간": "咨询时间",
    "카카오톡 채널": "KakaoTalk频道",
    "랙 지도": "货架地图",
    "총 랙수": "货架总数",
    "랙 자동 배정": "自动分配货架",
    "로그번호": "日志编号",
    "년별 주문통계": "年度订单统计",
    "월별 주문통계": "月度订单统计",
    "비용구분": "费用类型",
    "일별": "按日",
    "월별": "按月",
    "년별": "按年",
    "접수": "受理",
    "출고": "出库",
    "매출": "销售额",
    "접수 건수": "受理件数",
    "출고 건수": "出库件数",
    "실무게": "实重",
    "년별 회원통계": "年度会员统计",
    "월별 회원통계": "月度会员统计",
    "정렬방식": "排序方式",
    "실사평균": "实拍平均",
    "포장평균": "打包平均",
    "출고건수": "出库件数",
    "포장일자": "打包日期",
    "포장일시": "打包时间",
    "찾기": "查找",
    "내보내기": "导出",
    "가져오기": "导入",
    "항목": "项目",
    "연결됨": "已连接",
    "동작": "运行",
    "자료 저장": "数据存储",
    "목업": "样机",
    "저장된 자료": "已存数据",
    "자료": "数据",
    "건수": "件数",
    "주문": "订单",
    "게시글": "帖子",
    "알림 발송": "通知发送",
    "자료 전체 내려받기": "下载全部数据",
    "화면 수": "页面数",
    "화면": "页面",
    "고객 사이트": "客户网站",
    "고객 사이트 열기": "打开客户网站",
    "작업자 모바일 열기": "打开操作员手机版",
    "연결 주문번호": "关联订单号",
    "그림 주소": "图片地址",
    "배너 정렬": "横幅排序",
    "배너관리": "横幅管理",
    "권장 크기": "建议尺寸",
    "파일": "文件",
    "글자 위치": "文字位置",
    "출항 스케쥴": "开船日程",
    "완료에 추가": "添加到完成",
    "개발 중에 추가": "添加到开发中",
    "관리자 예치금 적립/차감": "管理员预付款增/减",
    "관리자 예치금 결제": "管理员预付款支付",
    "무통장 입금대기": "等待银行汇款",
    "고객 신청서에서 고를 수 있음": "客户申请单可选",
    "수량(개수)만큼 곱함": "按数量相乘",
    "회원등급 관리": "会员等级管理",
    "입고대기": "待入库",
    "해외 입/출고": "海外入库/出库",
    "국내도착": "抵达韩国",
    "국내배송": "韩国境内配送",
    "통관진행": "清关中",
    "통관완료": "清关完成",
    "미결제": "未付款",
    "직출고": "直发",
    "창고": "仓库",
    "사전 가입 안내": "预注册说明",
    "오픈 안내": "开业通知",
    "명": "人",
    "예상": "预计",
    "끝": "结束",
    "구입 가격": "采购价",
    "표시 가격": "标价",
    "맨 위 단계": "最上级"
  }).forEach(([k, v]) => { if (!Object.prototype.hasOwnProperty.call(ADM.T, k)) ADM.T[k] = v; });
  /* 4차 사전 끝 */
  /* 5차 사전: 재고 화면 · 게시판 글쓰기 · 배송비요율 · 미니몰 · 기본정보에 새로 생긴 낱말(요청_core.js 4차 두 줄). 이미 있는 낱말은 덮지 않음 */
  Object.entries({
    "서비스구분": "服务类别", "재고상품 추가": "添加库存商品", "재고상품 수정": "修改库存商品", "재고 로그": "库存日志", "재고 신청 내역": "库存申请记录",
    "작성 회원": "发帖会员", "가입 승인제 사용": "启用注册审核", "회원가입 승인": "会员注册审核", "가입 승인제": "注册审核制",
    "더 보기": "查看更多", "줄": "行", "구간": "区间", "어디까지": "到哪里", "금액간격": "金额间隔", "그 뒤": "之后", "종료무게": "结束重量", "옮기기": "移动",
    "상품 이미지": "商品图片", "이미지": "图片", "판매 기간": "销售期间", "항상 노출": "始终显示", "간략 설명": "简要说明",
    "랙 등록": "货架登记", "글꼴": "字体", "표": "表格", "표 넣기": "插入表格", "사진 넣기": "插入照片", "링크 넣기": "插入链接",
    "최대 수량": "最多数量", "최대 용량": "最大容量", "1개 파일 최대 용량": "单个文件最大容量", "링크": "链接",
    "상품 구매비용 환불": "商品代购费用退款", "구매수수료 환불": "代购手续费退款", "결제비용 사용": "使用付款费用"
  }).forEach(([k, v]) => { if (!Object.prototype.hasOwnProperty.call(ADM.T, k)) ADM.T[k] = v; });
  /* 5차 사전 끝 */
  /* 5차 사전 2: 주문 팝업 19개에 남아 있던 낱말(요청_core.js 5차). 부가서비스 이름 63개는 작업자 모바일(m.js)의 中文 과 같게 */
  Object.entries({
    "기본검수": "基本检验",
    "정밀검수": "精细检验",
    "박스성형": "折箱",
    "포장보완": "加固包装",
    "멀티박스": "多箱",
    "영수증 및 라벨 제거": "去除小票及标签",
    "통관수수료": "清关手续费",
    "간이통관": "简易清关",
    "간이통관(본인선택)": "简易清关(自选)",
    "도서산간[지역별상이]": "偏远地区[因地区而异]",
    "무검수": "免检",
    "바로포장": "直接打包",
    "묶음배송": "合箱配送",
    "묶음배송(합배송)": "合箱配送",
    "뽁뽁이포장(소)": "气泡膜包装(小)",
    "뽁뽁이포장(대)": "气泡膜包装(大)",
    "공기주입 에어캡(소)": "充气气泡袋(小)",
    "공기주입 에어캡(중)": "充气气泡袋(中)",
    "공기주입 에어캡(대)": "充气气泡袋(大)",
    "종이코너 보호대": "纸护角",
    "모서리보호대(플라스틱)": "塑料护角",
    "발포지": "珍珠棉",
    "노끈": "捆绳",
    "opp(특대)": "OPP袋(特大)",
    "폴리백포장(소)": "塑料袋包装(小)",
    "폴리백포장(중)": "塑料袋包装(中)",
    "폴리백포장(대)": "塑料袋包装(大)",
    "마대(중)": "编织袋(中)",
    "마대(대)": "编织袋(大)",
    "마대(특대)": "编织袋(特大)",
    "박스포장(미니)": "纸箱包装(迷你)",
    "박스포장(소1)": "纸箱包装(小1)",
    "박스포장(소2)": "纸箱包装(小2)",
    "박스포장(중)": "纸箱包装(中)",
    "박스포장(대)": "纸箱包装(大)",
    "박스포장(특대)": "纸箱包装(特大)",
    "파렛트 포장": "托盘包装",
    "랩핑포장": "缠绕膜包装",
    "분리배송": "分开配送",
    "창고료": "仓储费",
    "지게차": "叉车",
    "도장": "盖章",
    "스티커": "贴纸",
    "14세 스티커": "14岁贴纸",
    "미싱": "缝纫",
    "꼬리표 라벨": "吊牌标签",
    "핸드건(택총)": "吊牌枪",
    "바코드 부착": "贴条码",
    "부착문서": "粘贴文件",
    "동봉서류": "随箱文件",
    "로켓그로스 파렛트포장": "火箭仓托盘包装",
    "밀크런 택배 핸들링 비용": "牛奶取货快递操作费",
    "가구 정밀 검수": "家具精细检验",
    "박스 내부 에어캡 추가": "箱内加气泡膜",
    "박스 모서리 보완": "箱角加固",
    "외부 나무 보완 포장": "外部木架加固",
    "택배박스 제거": "去除快递箱",
    "KC마크 부착": "贴KC标",
    "원산지 증명서 발급": "开具原产地证明",
    "취급주의 스티커": "易碎贴纸",
    "어댑터(돼지코)": "转换插头",
    "일회용 파렛트": "一次性托盘",
    "박스 교체": "更换箱子",
    "CJ할증료": "CJ附加费",
    "밀크런·N배송 수거": "牛奶取货·N配送揽收",
    "택배": "快递",
    "트럭·용달": "货车·专车",
    "수취인이 다른 주문 묶기": "合并收件人不同的订单",
    "= 선택 안 함 (수취인·받을 곳이 같은 주문만 묶음)": "= 不选择 (仅合并收件人·收货地相同的订单)",
    "(품목명.) 상품명": "(品类.) 商品名称",
    "주소 직접 입력": "直接输入地址",
    "= 직접기재": "= 直接填写",
    "배송 전 연락 바랍니다": "配送前请联系",
    "부재시 휴대폰으로 연락주세요": "不在时请打手机",
    "부재시 경비실에 맡겨주세요": "不在时请放保安室",
    "부재시 집앞에 놔주세요": "不在时请放门口",
    "택배함에 맡겨주세요": "请放快递柜",
    "운송장 대역에서 다음 번호 받기": "从运单号段获取下一个号码",
    "CJ대한통운": "CJ大韩通运",
    "한진택배": "韩进快递",
    "경동택배": "京东快递(Kyungdong)",
    "대신택배": "大信快递(Daesin)",
    "출고일자는 결제완료 뒤 주문에만 넣을 수 있습니다": "出库日期只能在已付款之后的订单中填写",
    "좌": "左",
    "우": "右",
    "전송": "发送",
    "변경랙": "变更货架",
    "랙 직접 지정": "直接指定货架",
    "재검색": "重新搜索",
    "라벨 인쇄": "打印标签",
    "= 크기로 자동 배정": "= 按尺寸自动分配",
    "비용": "费用",
    "결제 내역이 없습니다": "没有付款记录",
    "이 주문의 예치금 장부 줄이 없습니다": "该订单没有预存款账目",
    "박스 수가 1 Box 라 서브 운송장번호 칸이 없습니다.": "箱数为 1 Box，没有子运单号栏。",
    "에서 박스 수를 늘려 주십시오.": "中请增加箱数。",
    "상품 구매비용": "商品代购费用",
    "구매 수수료": "代购手续费",
    "현지배송비": "当地运费",
    "현지배송비용": "当地运费",
    "현재 예치금": "当前预存款",
    "규격외 화물비용": "超规货物费用",
    "기타 수수료": "其他手续费",
    "관/부가세": "关税/增值税",
    "폐기수수료": "废弃手续费",
    "검역수수료": "检疫手续费",
    "카툰분할 수 신고/BL 분할": "分箱数申报/BL分单",
    "과태료": "罚款",
    "보관료": "保管费",
    "세관 창고비": "海关仓库费",
    "처리단계": "处理阶段",
    "처리일시": "处理时间",
    "통관·배송 알림": "清关·配送通知",
    "통관 진행 알림": "清关进行通知",
    "통관 완료 알림": "清关完成通知",
    "국내 배송 시작 알림": "韩国境内配送开始通知",
    "배송 완료 알림": "配送完成通知",
    "관세청 화물 진행 조회가 연결되기 전이라, 출고일에서 셈한 예상 일정입니다(실제 통관 결과가 아닙니다).": "尚未对接海关货物进度查询，以下为按出库日推算的预计日程(并非实际清关结果)。",
    "배송 센터": "配送仓库",
    "반품방법": "退货方式",
    "반품처 주소": "退货地址",
    "리턴레이블": "退货标签",
    "이미지등록": "上传图片",
    "통관품목 검색": "搜索清关品类",
    "불일치": "不一致",
    "유효": "有效"
  }).forEach(([k, v]) => { if (!Object.prototype.hasOwnProperty.call(ADM.T, k)) ADM.T[k] = v; });
  /* 5차 사전 2 끝 */
  /* 6차 사전: 재검수 v2 「中文 남은 한국어」 표의 화면 안 틀 글자(안내문·선택지·틀 이름·개발보드 카드)와 확인창 글. 이미 있는 낱말은 덮지 않음. 자료 글자(회원명·주소·상품명·문구 본문)는 넣지 않음 */
  Object.entries({
    "※ 임시저장 ~ 입고완료까지의 상품": "※ 临时保存 ~ 入库完成的商品",
    "상품 ": "商品 ",
    "1년 전 전체 노데이터": "1年前的全部无数据",
    "1년 전 완료된 노데이터": "1年前已完成的无数据",
    "쿠폰 만들기(상세)": "创建优惠券(详细)",
    "전체 금액을 부가세 포함 합계로 계산합니다(공급가액 = 합계 ÷ 1.1).": "全部金额按含增值税合计计算(供应价 = 合计 ÷ 1.1)。",
    "과세 범위는 세무사 확인 뒤 확정": "征税范围待税务师确认后确定",
    "SMS 문자 발송": "发送短信",
    "주문(상품) 관련 알림": "订单(商品)相关通知",
    "주문서 상태 변경": "订单状态变更",
    "배송비 측정": "运费测算",
    "배송비 요금안내": "运费通知",
    "구매비 측정": "代购费测算",
    "리턴비용 측정": "退货费测算",
    "실사 완료 처리_트래킹": "实拍完成_快递单号",
    "구매대행 상태 변경": "代购状态变更",
    "구매대행 품절 안내": "代购缺货通知",
    "비용입금요청안내": "费用汇款请求通知",
    "회원등업": "会员升级",
    "주문문의 답변알림": "订单咨询回复通知",
    "노데이터 안내 기본": "无数据通知(基本)",
    "예치금 신청 안내": "预存款申请通知",
    "본인 확인 번호": "本人验证码",
    "입고(부분)": "入库(部分)",
    "입고(완료)": "入库(完成)",
    "오류 해결 안내": "异常解决通知",
    "미도착 안내": "未到货通知",
    "트래킹 입력 요청": "请求填写快递单号",
    "묶음·나눔 처리 안내": "合单·拆单处理通知",
    "신청취소 안내": "申请取消通知",
    "출고보류 안내": "出库暂缓通知",
    "예치금 환불 반려": "预存款退款驳回",
    "화물택배 안내": "货运快递通知",
    "통관 진행": "清关进行",
    "국내 배송 시작": "国内配送开始",
    "구매 견적 접수": "代购报价受理",
    "알림함": "通知箱",
    "SMS 문구 [카카오톡 미발송 시 대체문구]": "短信文案 [KakaoTalk 未发送时的替代文案]",
    "충전point": "充值point",
    "알리고": "Aligo",
    "솔라피": "Solapi",
    "발송 서버에 정해 둔 값": "发送服务器上设定的值",
    "알림톡이 안 가면 같은 글을 문자로 보냄": "通知消息未送达时以短信发送相同内容",
    "API 키": "API 密钥",
    "대행사 API 키·발신 프로필 키는 발송 서버의 환경변수에만 둡니다(ALIGO_API_KEY · ALIGO_USER_ID · ALIGO_SENDER_KEY). [서버 확인]으로 들어 있는지 봅니다.": "代理商 API 密钥·发送档案密钥只放在发送服务器的环境变量中(ALIGO_API_KEY · ALIGO_USER_ID · ALIGO_SENDER_KEY)。用[服务器确认]查看是否已设置。",
    "문자(직접 입력)": "短信(直接输入)",
    "배송건수 구간을 넘으면 회원이 자동으로 다음 등급이 됩니다. 구매수수료는 구매대행 견적에, 배송비요율의 등급별 줄은 배송비에 쓰입니다.": "超过配送件数区间后会员自动升到下一等级。代购手续费用于代购报价,运费费率的等级行用于运费。",
    "발송센터의 주소·전화·우편번호는 고객의 「내 중국 창고 주소」 안내에 그대로 나옵니다.": "发货中心的地址·电话·邮编会原样显示在客户的「我的中国仓库地址」说明中。",
    "= 센터별 요율 삭제": "= 按中心删除费率",
    "최소 ": "最少 ",
    "단위 올림. ": "单位进位。",
    "공통 요율": "通用费率",
    "바꾸면 주문 배송비 계산과 고객 요금 화면에 바로 반영됩니다.": "修改后立即反映到订单运费计算和客户费用页面。",
    "고객 결제 안내(무통장 입금)에 나오는 글:": "客户付款说明(银行汇款)中显示的文字:",
    "목록통관 한도 US$": "简易清关限额 US$",
    "달러-위안 1달러 = ￥": "美元-人民币 1美元 = ￥",
    "관세청 고시환율 이력입니다. 가장 늦은 기준일이 현재 값입니다(PW.fxCustomsNow). 아래 「목록통관 기준」과 함께 고객 통관 계산이 읽도록 연결 중입니다.": "这是海关公告汇率的记录。最新基准日为当前值(PW.fxCustomsNow)。正在与下方「简易清关标准」一起接入客户清关计算。",
    "오늘 날짜 이전에 시작한 가장 늦은 줄이 고객 구매 견적과 착불비 환산(1위안 = ￦)에 쓰입니다.": "今天之前开始的最新一行用于客户代购报价和到付费换算(1元 = ￦)。",
    "접수신청이 되면 국내 운송장을 대역에서 자동 배정": "受理申请后从号段自动分配国内运单",
    "대역이 있는 택배사 아무거나": "任意有号段的快递公司",
    "대역이 비어 있으면 배정하지 않고 넘어갑니다. 운송장등록 팝업에 이 번호가 미리 채워집니다.": "号段为空时不分配并跳过。此号码会预先填入运单登记弹窗。",
    "요금을 바꾸면 신청서·요금 화면·배송비 계산에 바로 반영됩니다. 멀티박스·도서산간·사업자 통관은 자동 계산에 쓰여 지울 수 없습니다.": "修改费用后立即反映到申请单·费用页面·运费计算。多箱·偏远地区·企业清关用于自动计算,不能删除。",
    "택배추가비용(3변 합)": "快递附加费(三边之和)",
    "경동비용(무게)": "庆东费用(重量)",
    "경동비용(3변 합)": "庆东费用(三边之和)",
    "3변 합 160cm 초과·20kg 초과·한 변 100cm 이상이면 경동(화물) 비용, 아니면 택배 추가비용 중 큰 값이 배송비 청구에 더해집니다.": "三边之和超过160cm·超过20kg·单边100cm以上时按庆东(货运)费用,否则按快递附加费中的较大值加到运费账单。",
    "수취인 우편번호가 이 표에 있으면 배송비 청구에 도서산간 배송비가 자동으로 더해집니다.": "收件人邮编在此表中时,运费账单会自动加上偏远地区运费。",
    "이름은 작업자 모바일의 작업자 목록에 쓰입니다(CS 등급 제외). 로그인해서 들어온 관리자는 등급별 메뉴 권한대로 큰 메뉴가 가려지고, 주소로 직접 열어도 막힙니다(대표 등급은 전체).": "姓名用于作业员手机端的作业员列表(CS 等级除外)。登录的管理员按等级菜单权限隐藏主菜单,直接打开地址也会被拦截(代表等级为全部)。",
    "체크한 요일이 고객 배송 조회 화면의 「이번 주 출항 일정」에 나옵니다. 바로 저장됩니다. 센터·운송방식 줄을 더하거나 지우는 것은": "勾选的星期会显示在客户配送查询页面的「本周开船日程」。立即保存。添加或删除中心·运输方式行请在",
    "에서 합니다.": "中操作。",
    "3PL·자사 창고": "3PL·自有仓库",
    "고객 신청서에서 받을 곳을 고를 때 사용 중인 센터가 목록에 나옵니다.": "客户在申请单中选择收货地时,使用中的中心会显示在列表中。",
    "켜면 새 회원이 미승인으로 가입하고, 회원목록에서 승인해야 이용할 수 있습니다": "开启后新会员以未审核状态注册,需在会员列表中审核后才能使用",
    "시험 자료 처음으로 되돌리기": "将测试数据恢复到初始状态",
    "합포장 신청": "合并包装申请",
    "해외반품 신청": "海外退货申请",
    "입/출고 및 배송": "入/出库及配送",
    "서비스 비용": "服务费用",
    "통관 및 관/부가세": "清关及关税/增值税",
    "가": "字",
    "이 게시판은 파일을 올릴 수 없습니다 (게시판설정의 파일사이즈 0MB)": "此版块不能上传文件 (版块设置的文件大小为 0MB)",
    "욕설, 도배, 비방, 루머 등 운영정책에 어긋나는 게시물 등록 시에는 글쓰기 제한 등 불이익을 받으실 수 있습니다": "发布辱骂、刷屏、诽谤、谣言等违反运营政策的内容时,可能会受到限制发帖等处理",
    "개의 덧글이 있습니다": "条评论",
    "전체 ": "共 ",
    "고객 새 댓글 ": "客户新评论 ",
    "메인 - 롤링배너": "首页 - 轮播横幅",
    "가구/가전": "家具/家电",
    "스포츠 웨어": "运动服饰",
    "신발/잡화": "鞋/杂货",
    "유아/아동": "婴幼儿/儿童",
    "의류": "服装",
    "화장품": "化妆品",
    "잡화": "杂货",
    "신발": "鞋",
    "생활용품": "生活用品",
    "개인정보 수집, 제공 및 활용 동의": "同意收集、提供及使用个人信息",
    "관/부가세 안내": "关税/增值税说明",
    "교환/반품 안내": "换货/退货说明",
    "구매대행 신청 - 주의사항": "代购申请 - 注意事项",
    "구매대행 이용방법": "代购使用方法",
    "구매배송이란?": "什么是代购配送?",
    "노데이터 처리방법": "无数据处理方法",
    "배송대행 신청 - 주의사항": "转运申请 - 注意事项",
    "배송대행 이용방법": "转运使用方法",
    "배송비용안내": "运费说明",
    "수입금지품목": "禁止进口物品",
    "안심케어 안내": "安心保障说明",
    "이용약관": "使用条款",
    "재고관리 시스템": "库存管理系统",
    "타오바오 주소입력 방법": "淘宝地址填写方法",
    "폐기/검역 안내": "废弃/检疫说明",
    "하단카피라이트": "底部版权",
    "* 통계의 주문 건수와 금액의 산정 기준은 모두 완료 시의 기준입니다( 배송/구매 : [출고완료], 반품 : [반품완료] )": "* 统计的订单件数和金额均以完成时为准( 转运/代购 : [出库完成], 退货 : [退货完成] )",
    "기간별 주문 통계 (추가)": "按期间订单统计 (新增)",
    "회원 순위 (추가)": "会员排名 (新增)",
    "실사건수 = 입고스캔(입고 기록), 포장건수 = \"포장준비중\"으로 넘긴 주문, 출고건수 = \"출고대기\"로 넘긴 주문입니다. 평균은 기간(1일) 하루 평균입니다.": "实拍件数 = 入库扫描(入库记录),包装件数 = 转为\"包装准备中\"的订单,出库件数 = 转为\"待出库\"的订单。平均为期间(1天)的日均值。",
    "아이디어 · 대기": "想法 · 待办",
    "통관고유부호 실제 검증 (관세청 유니패스)": "清关编号实际验证 (海关 UNI-PASS)",
    "GitHub 를 postwing 조직으로 분리": "将 GitHub 分离到 postwing 组织",
    "엑셀 대량 등록을 아름 양식으로": "Excel 批量登记改为 Areum 格式",
    "서버·DB 구축": "搭建服务器·数据库",
    "카드·가상계좌 결제 연동 (PG)": "对接银行卡·虚拟账户支付 (PG)",
    "알림톡·문자 발송 연동": "对接通知消息·短信发送",
    "실제 값 받기: 요금표 · 센터 주소 · 전화 · 입금 계좌 · 사업자번호": "获取实际值: 费用表 · 中心地址 · 电话 · 收款账户 · 营业执照号",
    "빼도 되는 메뉴 정하기": "确定可以去掉的菜单",
    "샘플 사이트 계정 보관 방법": "样板网站账号的保管方法",
    "관세청 화물 진행 조회 연결": "对接海关货物进度查询",
    "쿠팡 입고 예약 자료 자동 채우기": "自动填写 Coupang 入库预约资料",
    "작업자 모바일을 앱처럼 설치": "作业员手机端像应用一样安装",
    "운임표 확정 값": "运价表确定值",
    "부가서비스 항목 · 금액표": "附加服务项目 · 金额表",
    "결제 · 회원 · 조회 화면 검수 수정": "付款 · 会员 · 查询页面验收修改",
    "관리자 화면 글자를 아름과 맞추기": "管理页面文字与 Areum 保持一致",
    "공용 규칙 보완": "完善公共规则",
    "홈페이지 · 색 시안 · 로고": "主页 · 配色方案 · 标志",
    "postwing.co.kr 도메인 · 보안 접속(HTTPS)": "postwing.co.kr 域名 · 安全连接(HTTPS)",
    "고객 화면 33개 (신청서 3종 · 마이페이지 · 결제 · 조회 · 고객센터 등)": "客户页面 33个 (申请单 3种 · 我的页面 · 付款 · 查询 · 客服中心等)",
    "관리자 3판 · 작업자 모바일": "管理后台第3版 · 作业员手机端",
    "통합 시험 17항목": "综合测试 17项",
    "아름 · 네오티 샘플 분석과 실주문 시험": "Areum · Neoti 样板分析与实际订单测试",
    "주문 흐름 수정 60건": "订单流程修改 60项",
    "홈페이지가 관리자 글을 읽음": "主页读取管理员发布的内容",
    "4차 검수 10개 완료": "第4次验收 10项完成",
    "4차 공용 계층 수정": "第4次公共层修改",
    "운임표를 직꾸 기준으로 (구간 요율)": "运价表改为 Zikkoo 基准 (区间费率)",
    "관리자 로그인 · 등급별 메뉴 권한": "管理员登录 · 按等级的菜单权限",
    "게시판 글쓰기 화면 · 글 편집기": "版块发帖页面 · 文本编辑器",
    "4차 화면 수정": "第4次页面修改",
    "재고 화면 제작": "制作库存页面",
    "임시 값": "临时值",
    "1688 상품검색": "1688 商品搜索",
    "©Copyright 2026 주식회사 포스트윙 · 목업(가짜 자료, 이 브라우저에만 저장)": "©Copyright 2026 株式会社POSTWING · 样板(模拟数据,仅保存在本浏览器)",
    "선택 주문 ": "所选订单 ",
    "건을 삭제하시겠습니까?": "条,确定要删除吗?",
    "선택 주문 건의 회원에게 SMS를 발송하시겠습니까? (": "确定要向所选订单的会员发送短信吗? (",
    "건)": "条)",
    "건을 회원 예치금으로 결제하시겠습니까?": "条,确定要用会员预存款付款吗?",
    " 미입금 ": " 未付款 ",
    " 을 무통장 입금으로 처리하시겠습니까?": " 确定要按银行汇款处理吗?",
    "건을 출고취소(출고대기로 되돌림)하시겠습니까?": "条,确定要取消出库(退回待出库)吗?",
    "선택 주문 건을 배송전환 시키시겠습니까?": "确定要将所选订单转为配送吗?",
    " 주문을 복사하시겠습니까? (임시저장으로 생기고 송장번호는 비워집니다)": " 确定要复制该订单吗? (以临时保存生成,快递单号将清空)",
    "선택 주문 건을 삭제시키시겠습니까?": "确定要删除所选订单吗?",
    "이 센터/운송방식에는 등급별 요율이 따로 있습니다 (": "该中心/运输方式另有按等级的费率 (",
    "회원등급을 고르지 않고 저장하면 등급별 요율을 지우고 모든 등급에 같은 요율을 적용합니다. 계속하시겠습니까?": "不选择会员等级保存时,将删除按等级的费率并对所有等级应用相同费率。确定继续吗?",
    " · 등급별 요율 ": " · 已删除按等级的费率 ",
    "개를 지우고 모든 등급에 적용했습니다": "个并应用到所有等级",
    "요율을 저장했습니다": "费率已保存",
    "카카오톡 미발송 시 대체문구": "KakaoTalk 未发送时的替代文案",
    "SMS 문구": "短信文案"
  }).forEach(([k, v]) => { if (!Object.prototype.hasOwnProperty.call(ADM.T, k)) ADM.T[k] = v; });
  /* 6차 사전 끝 */
  const LANG_KEY = 'pw_admin_lang', HAN = /[가-힣]/;
  ADM.lang = (() => { try { return localStorage.getItem(LANG_KEY) === 'zh' ? 'zh' : 'ko'; } catch (e) { return 'ko'; } })();
  /* 글 하나를 中文 으로.
     ① 줄마다 따로 본다(확인창·알림글의 여러 줄). ② 통째로 사전에 있으면 그대로.
     ③ 아니면 앞에서부터 사전 낱말로 이어 붙여 본다(가장 긴 낱말부터, 막히면 짧은 낱말로 되돌아가 다시).
        한글이 아닌 글자(주문번호·숫자·기호)는 그대로 지나가고, 사전에 없는 한글이 한 글자라도 남으면 손대지 않고 원문을 돌려준다
        — 고객 이름·상품명·메모는 사전 낱말로 다 덮이지 않으니 그대로 남는다.
     한 글자 낱말(개·건·원·랙 …)은 앞뒤가 한글이 아닐 때만(「3 건」「2개」) 낱말로 친다. */
  let tMax = 0; const tCache = new Map();
  ADM.tReset = () => { tMax = 0; tCache.clear(); };
  function tSeg(str) {
    const T = ADM.T, n = str.length, memo = new Array(n + 1);
    if (!tMax) Object.keys(T).forEach(k => { if (k.length > tMax) tMax = k.length; });
    const isH = c => c >= '가' && c <= '힣';
    const go = i => {
      if (i >= n) return '';
      if (memo[i] !== undefined) return memo[i];
      let r = null;
      for (let l = Math.min(tMax, n - i); l >= 1 && r == null; l--) {
        const k = str.substr(i, l); if (!Object.prototype.hasOwnProperty.call(T, k)) continue;
        if (l === 1 && isH(k) && ((i > 0 && isH(str[i - 1])) || (i + 1 < n && isH(str[i + 1])))) continue;
        const rest = go(i + l); if (rest != null) r = T[k] + rest;
      }
      if (r == null && !isH(str[i])) { const rest = go(i + 1); if (rest != null) r = str[i] + rest; }
      return (memo[i] = r);
    };
    return go(0);
  }
  function tLine(s) {
    if (!HAN.test(s)) return s;
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), core = m[2], T = ADM.T;
    if (Object.prototype.hasOwnProperty.call(T, core)) return m[1] + T[core] + m[3];
    let z = tCache.get(core);
    if (z === undefined) { z = core.length > 400 ? null : tSeg(core); if (tCache.size > 6000) tCache.clear(); tCache.set(core, z); }
    return z == null ? s : m[1] + z + m[3];
  }
  ADM.t = function (text) {
    const s = String(text == null ? '' : text); if (!HAN.test(s)) return s;
    return s.indexOf('\n') < 0 ? tLine(s) : s.split('\n').map(tLine).join('\n');
  };
  /* 확인창·입력창·알림창의 글도 中文 일 때 바꿔 보여 준다(돌려주는 값은 그대로) */
  ['confirm', 'prompt', 'alert'].forEach(k => { const f = window[k]; if (typeof f !== 'function') return; window[k] = function (msg) { const a = [].slice.call(arguments); if (ADM.lang === 'zh' && a.length) a[0] = ADM.t(a[0]); return f.apply(window, a); }; });
  const tMemo = new WeakMap(), aMemo = new WeakMap();   // 글자 노드 → {ko, zh} / 요소 → {속성: {ko, zh}}
  const ATTRS = ['placeholder', 'title'], SKIP = 'script,style,textarea,[contenteditable],[data-noi18n],#lang';
  const skip = el => !el || !!el.closest(SKIP);
  function trText(n) {
    const v = n.nodeValue, r = tMemo.get(n); if (r && r.zh === v) return;   // 이미 바꾼 글
    const pe = n.parentElement; if (skip(pe)) return;
    const z = ADM.t(v); if (z !== v) {
      /* value 속성이 없는 선택지는 글자가 곧 값이다 → 바꾸기 전 원문을 value 로 붙들어 둔다(中文 에서 골라도 저장 값은 한국어 원문) */
      if (pe.tagName === 'OPTION' && !pe.hasAttribute('value')) pe.setAttribute('value', pe.text);
      tMemo.set(n, { ko: v, zh: z }); n.nodeValue = z; } else if (r) tMemo.delete(n);
  }
  function trAttrs(el) {
    if (skip(el)) return;
    const names = /^(button|submit|reset)$/.test(el.type || '') && el.tagName === 'INPUT' ? ATTRS.concat('value') : ATTRS;
    names.forEach(a => {
      const v = el.getAttribute(a); if (v == null) return;
      const rec = aMemo.get(el) || {}, r = rec[a]; if (r && r.zh === v) return;
      const z = ADM.t(v); if (z !== v) { rec[a] = { ko: v, zh: z }; aMemo.set(el, rec); el.setAttribute(a, z); }
    });
  }
  const A_SEL = '[placeholder],[title],input[type=button],input[type=submit]';
  function trTree(root) {
    if (root.nodeType === 3) return trText(root);
    if (root.nodeType !== 1) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; const list = []; while ((n = w.nextNode())) list.push(n);
    list.forEach(trText);
    if (root.matches(A_SEL)) trAttrs(root); root.querySelectorAll(A_SEL).forEach(trAttrs);
  }
  function restoreTree(root) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { const r = tMemo.get(n); if (r) { if (n.nodeValue === r.zh) n.nodeValue = r.ko; tMemo.delete(n); } }
    root.querySelectorAll(A_SEL).forEach(el => { const rec = aMemo.get(el); if (!rec) return; Object.keys(rec).forEach(a => { if (el.getAttribute(a) === rec[a].zh) el.setAttribute(a, rec[a].ko); }); aMemo.delete(el); });
  }
  const langWatch = new MutationObserver(list => {
    if (ADM.lang !== 'zh') return;
    list.forEach(mu => {
      if (mu.type === 'characterData') trText(mu.target);
      else if (mu.type === 'attributes') trAttrs(mu.target);
      else mu.addedNodes.forEach(trTree);
    });
  });
  /* 언어 바꾸기: 'ko' | 'zh'. 고른 값은 이 브라우저에 기억한다 */
  ADM.setLang = function (lang) {
    lang = lang === 'zh' ? 'zh' : 'ko'; ADM.lang = lang;
    try { localStorage.setItem(LANG_KEY, lang); } catch (e) { /* 저장 못 해도 화면은 바꾼다 */ }
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'ko';
    const sel = $('#lang'); if (sel) sel.value = lang;
    $$('[data-lang]').forEach(b => b.classList.toggle('on', b.dataset.lang === lang));
    langWatch.disconnect();
    if (lang === 'zh') { trTree(document.body); langWatch.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS.concat('value') }); }
    else restoreTree(document.body);
  };

  /* ---------- 국기(그림 파일 없이 글자·CSS): ADM.flag('CN'|'KR') ---------- */
  const FLAG = { KR: ['kr', '대한민국'], KO: ['kr', '대한민국'], CN: ['cn', '중국'], ZH: ['cn', '중국'] };
  ADM.flag = code => { const f = FLAG[String(code || '').toUpperCase()]; return f ? `<i class="flag flag--${f[0]}" role="img" aria-label="${f[1]}" title="${f[1]}"></i>` : ''; };

  /* ---------- 관리자 로그인 · 로그아웃 · 정보수정 (아름: Login / 정보수정 팝업 MyAdm_W / Logout)
     지금 관리자는 이 브라우저에 기억한다(pw_admin_id). 기억된 관리자가 없으면 예전처럼 「관리자」(대표)로 바로 들어간다 — [Logout] 을 눌렀을 때만 로그인 화면이 뜬다.
     비밀번호는 코드에 없다. 관리자 자료(db.admins[].pwh — 정보수정에서 정한 값의 요약)와만 견준다. 아직 정하지 않은 계정은 아이디만 맞으면 들어간다(목업). ---------- */
  const OUT_KEY = 'pw_admin_out', ID_KEY = 'pw_admin_id', SAVE_KEY = 'pw_admin_saveid';
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* 저장 못 해도 화면은 계속 */ } };
  const admins = () => (PW.db && PW.db.admins) || [];
  const pwHash = v => { let h1 = 0x811c9dc5, h2 = 0x1b873593; const t = 'pw:' + String(v); for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 + c, 0x85ebca6b) ^ (h2 >>> 13); } return (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16); };
  /* 지금 들어와 있는 관리자 줄(로그인한 적이 없으면 이름으로 찾고, 그래도 없으면 null) */
  ADM.admin = function () { const id = lsGet(ID_KEY), l = admins(); return (id && l.filter(a => a.id === id)[0]) || l.filter(a => a.name === ADM.ME)[0] || null; };
  /* 큰 메뉴 권한(환경설정 > 관리자권한관리 > 등급별 메뉴 권한). 로그인해서 들어온 관리자에게만 건다 — 대표와 로그인 없이 들어온 경우는 전부 보임 */
  ADM.canMenu = function (menu) {
    if (menu === '오늘 할 일') return true;   // 7차: 첫 화면은 누구나(칸마다 그 메뉴 권한이 있는 것만 보임 — work.js)
    const id = lsGet(ID_KEY), a = id && admins().filter(x => x.id === id)[0]; if (!a || a.role === '대표') return true;
    const rp = ((PW.db.settings || {}).rolePerms || {})[a.role]; return !rp || rp.indexOf(menu) >= 0;
  };
  ADM.login = function (loginId, pw) {
    const a = admins().filter(x => x.loginId === String(loginId || '').trim())[0];
    if (!a) return { ok: false, why: '아이디 또는 비밀번호가 맞지 않습니다' };
    if (a.use === false) return { ok: false, why: '사용이 중지된 관리자 계정입니다' };
    if (a.pwh && a.pwh !== pwHash(pw || '')) return { ok: false, why: '아이디 또는 비밀번호가 맞지 않습니다' };
    ADM.ME = a.name; lsSet('pw_admin_name', a.name); lsSet(ID_KEY, a.id); lsSet(OUT_KEY, null);
    return { ok: true, admin: a };
  };
  ADM.logout = function () {
    stack.slice().forEach(s => ADM.closeModal(s.el));
    lsSet(OUT_KEY, '1'); lsSet(ID_KEY, null); ADM.loginScreen();
  };
  ADM.loginScreen = function () {
    if ($('#login')) return;
    const el = document.createElement('div'); el.id = 'login'; el.className = 'login';
    const saved = lsGet(SAVE_KEY) || '';
    el.innerHTML = `<form class="login__box" autocomplete="off"><div class="login__ic" aria-hidden="true">⇥</div><h1>Login</h1><p class="login__sub">ADMINISTRATOR</p>
      <label for="loginId">ID:</label><input id="loginId" name="loginId" type="text" value="${esc(saved)}" autocomplete="username">
      <label for="loginPw">Password:</label><input id="loginPw" name="loginPw" type="password" autocomplete="current-password">
      <label class="login__save"><input type="checkbox" id="loginSave" ${saved ? 'checked' : ''}> 아이디 기억하기</label>
      <p class="login__err" id="loginErr" role="alert" hidden></p>
      <button type="submit" class="login__go">Login</button></form>`;
    document.body.appendChild(el); document.body.classList.add('is-login');
    const f = $('form', el), err = $('#loginErr', el);
    f.onsubmit = e => {
      e.preventDefault(); const id = $('#loginId', el).value.trim(), pw = $('#loginPw', el).value;
      if (!id) { err.textContent = '아이디를 입력하십시오.'; err.hidden = false; return $('#loginId', el).focus(); }
      if (f.dataset.first) {   // 초기 비밀번호 계정: 새 비밀번호 정하기
        const n1 = $('#loginNew', el).value, n2 = $('#loginNew2', el).value;
        if (n1.length < 10 || /\s/.test(n1)) { err.textContent = '새 비밀번호는 빈칸 없이 10자 이상으로 적어 주십시오.'; err.hidden = false; return $('#loginNew', el).focus(); }
        if (n1 !== n2) { err.textContent = '새 비밀번호 두 칸이 서로 다릅니다.'; err.hidden = false; return $('#loginNew2', el).focus(); }
        const r1 = ADM.firstPw ? ADM.firstPw(id, pw, n1) : { ok: false, why: '새 비밀번호를 정하지 못했습니다' };
        if (!r1.ok) { err.textContent = r1.why; err.hidden = false; return; }
      } else {
        const r = ADM.login(id, pw);
        if (!r.ok && r.mustChange) {
          f.dataset.first = '1';
          $('#loginPw', el).insertAdjacentHTML('afterend', '<label for="loginNew">새 비밀번호 (10자 이상):</label><input id="loginNew" type="password" autocomplete="new-password"><label for="loginNew2">새 비밀번호 한 번 더:</label><input id="loginNew2" type="password" autocomplete="new-password">');
          $('#loginId', el).readOnly = true; $('#loginPw', el).readOnly = true; $('.login__go', el).textContent = '비밀번호 정하고 들어가기';
          err.textContent = '초기 비밀번호입니다. 새 비밀번호를 정해 주십시오.'; err.hidden = false; return $('#loginNew', el).focus();
        }
        if (!r.ok) { err.textContent = r.why; err.hidden = false; return; }
      }
      lsSet(SAVE_KEY, $('#loginSave', el).checked ? id : null);
      el.remove(); document.body.classList.remove('is-login'); ADM.render();
    };
    setTimeout(() => { const x = $(saved ? '#loginPw' : '#loginId', el); if (x) x.focus(); }, 0);
  };
  /* 정보수정 팝업(아름 MyAdm_W 700×300): 아이디(읽기) · 등급 / 이름 · 비밀번호 / [저 장] [닫 기] */
  ADM.myInfo = function () {
    const a = ADM.admin();
    const body = ADM.modal('회원정보 수정', `<table class="form myadm"><tr><th>아이디</th><td data-noi18n>${esc(a ? a.loginId : '')}</td><th>등급</th><td>${esc(a ? (a.role === '대표' ? '마스터관리자' : a.role) : '관리자')}</td></tr>
      <tr><th><label for="myNm">이름</label></th><td><input id="myNm" type="text" value="${esc(ADM.ME)}" placeholder="한글이름(필수)"></td><th><label for="myPw">비밀번호</label></th><td><input id="myPw" type="password" autocomplete="new-password"></td></tr></table>
      <div class="modal__foot"><button class="btn fill lg" data-save>저 장</button><button class="btn gray lg" data-close>닫 기</button></div>`, { width: 700 });
    $('[data-save]', body).onclick = () => {
      const nm = $('#myNm', body).value.trim(), pw = $('#myPw', body).value;
      if (!nm) { ADM.toast('이름을 입력하십시오.', true); return $('#myNm', body).focus(); }
      if (a) {   // 관리자 자료(환경설정 > 관리자권한관리)에 함께 반영. 비밀번호 칸을 비우면 예전 값 그대로
        const row = { id: a.id, loginId: a.loginId, name: nm, role: a.role, centerIds: a.centerIds || [], use: a.use !== false }; if (pw) row.pwh = pwHash(pw);
        const r = PW.rowSave ? PW.rowSave('admins', row) : { ok: true }; if (!ADM.say(r)) return;
        lsSet(ID_KEY, a.id);
      }
      ADM.ME = nm; lsSet('pw_admin_name', nm); ADM.closeModal(body); ADM.topbar(); ADM.toast('저장했습니다');
    };
  };

  ADM.start = function () {
    window.addEventListener('hashchange', ADM.render);
    /* 자료가 바뀌면 다시 그림.
       내가 저장한 것(local)이면 바로 다시 그린다.
       다른 화면(고객 사이트·작업자 모바일·다른 탭)이 저장한 것(remote)이면:
         - 열려 있는 팝업은 옛 자료를 들고 있으니 저장을 막고 "다시 열어 주십시오" 를 띄운다
         - 화면에서 글을 치는 중이면 다시 그리지 않고 위에 [새로 보기] 띠를 띄운다(치던 글이 날아가지 않게) */
    PW.on(() => {
      if (ADM._quiet) return;
      if (PW.changeSource !== 'remote') return ADM.refresh();
      /* 서버 모드: 무엇이 바뀌었는지 알 때(PW.remoteTouched)는 그 팝업에 나온 건(주문번호·회원 id·아이디·사서함)이 바뀌었거나 설정이 바뀐 때만 잠근다.
         새로 생긴 건(새 가입·새 신청)과 번호표(seq)는 열려 있는 창의 자료를 낡게 하지 않는다. 무엇이 바뀌었는지 모르면(전체 다시 받기·저장소 모드) 예전처럼 모두 잠금 (12/16 밤샘 시험 모둠 D) */
      const tc = PW.remoteTouched, stale = s => {
        if (!Array.isArray(tc)) return true;
        const html = s.el.innerHTML;
        return tc.some(c => c.coll ? (!c.isNew && c.keys.some(k => k.length < 3 || html.indexOf(k) >= 0)) : (c.k && c.k !== 'seq'));
      };
      stack.forEach(s => {
        if (!stale(s)) return;
        if (s.opt.live || s.el.dataset.live === '1' || s.el.querySelector('[data-live]') || s.el.querySelector('.modal__stale')) return;   // {live:true} 팝업은 잠그지 않음
        const body = s.el.querySelector('.modal__body'), n = document.createElement('div');
        n.className = 'modal__stale'; n.textContent = '다른 화면에서 자료가 바뀌었습니다. 이 창을 닫고 다시 열어 주십시오.';
        body.insertBefore(n, body.firstChild);
        s.el.querySelectorAll('.modal__body button:not([data-close]), .modal__body input[type=submit]').forEach(x => (x.disabled = true));
        s.el.querySelectorAll('.modal__body form').forEach(f => f.addEventListener('submit', e => { e.preventDefault(); e.stopImmediatePropagation(); }, true));
      });
      ADM.topbar();   // 위 띠 건수는 팝업이 열려 있어도 바로 맞춘다
      if (ADM._typing() || stack.length) { $('#fresh').hidden = false; return; }
      ADM.refresh();
    });
    $('#freshGo').onclick = () => { $('#fresh').hidden = true; ADM.refresh(); };
    $('#navToggle').onclick = () => document.body.classList.toggle('nav-hide');
    const lang = $('#lang'); if (lang) { lang.onchange = () => ADM.setLang(lang.value); lang.value = ADM.lang; }
    $$('[data-lang]').forEach(b => (b.onclick = () => ADM.setLang(b.dataset.lang)));
    $('#logout').onclick = e => { e.preventDefault(); ADM.logout(); };
    $('#myinfo').onclick = e => { e.preventDefault(); ADM.myInfo(); };
    if (lsGet(OUT_KEY) === '1') ADM.loginScreen();
    ADM.render();
    ADM.setLang(ADM.lang);
  };
})();
