/* 포스트윙 관리자 화면 — 게시판관리 · 홈페이지관리 · 미니몰 · 통계관리 (아름솔루션과 같은 메뉴·열·단추·팝업)
   자료: shared/store.site.js (db.boards/posts/reviews/banners/popups/pages/recoms/shopSites/shopCats/events/mall/mallCats, settings.schedule, PW.stats.*) */
(function () {
  'use strict';
  ADM.css('site');
  const { $, $$, esc, num } = ADM;
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];
  const yn = (b, y, n) => (b ? (y || '사용') : (n || '사용안함'));
  const today = () => PW.today();
  const D = () => PW.db;
  const PAGES10 = ['10', '20', '30', '40', '50', '60', '70', '80', '90', '100'], PAGES = ['10', '15', '20', '25', '30', '35', '40', '45', '50'];   // 아름: 게시판·홈페이지관리·작업자로그는 5단위, 미니몰 상품목록은 10단위

  /* ---------- 공통 도구 ---------- */
  const thumb = src => (src ? `<img class="st-th" src="${esc(src)}" alt="">` : '<span class="st-th st-th--none">NO IMAGE</span>');
  const imgField = (name, val) => `<input type="file" accept="image/*" data-img="${name}"><input type="text" class="st-in" name="${name}" value="${esc(val)}" placeholder="이미지 주소(https://…)" style="margin-top:3px"><div class="st-pv" data-pv="${name}"></div>`;
  function bindImg(body) {
    $$('[data-img]', body).forEach(f => {
      const inp = $('[name=' + f.dataset.img + ']', body), pv = $('[data-pv=' + f.dataset.img + ']', body);
      const show = () => { pv.innerHTML = inp.value ? `<img src="${esc(inp.value)}" alt="">` : ''; };
      inp.addEventListener('input', show);
      f.onchange = () => {
        const file = f.files[0]; if (!file) return;
        if (file.size > 400 * 1024) { ADM.toast('이미지는 400KB 이하만 올릴 수 있습니다', true); f.value = ''; return; }
        const r = new FileReader(); r.onload = () => { inp.value = r.result; show(); }; r.readAsDataURL(file);
      };
      show();
    });
  }
  function form(body) {
    const o = {};
    $$('[name]', body).forEach(e => {
      if (e.type === 'radio') { if (e.checked) o[e.name] = e.value; }
      else if (e.type === 'checkbox') o[e.name] = e.checked;
      else if (e.type !== 'file') o[e.name] = e.value;
    });
    return o;
  }
  /* ---------- 글 편집기 (아름의 본문 편집기 자리) ----------
     바깥 프로그램 없이 굵게·밑줄·기울임·취소선·글자색·배경색·정렬·링크·사진 + 아래 Editor / HTML / TEXT 탭. 주문문의 팝업(order-pop.js)의 편집 띠와 같은 모양·같은 방식.
     저장할 글은 늘 textarea[name] 에 들어 있고(PW.safeHtml 로 거른 HTML), 손대지 않으면 처음 글 그대로다. opt.plain: 처음 글이 꾸밈 없는 글(줄바꿈만) */
  const cleanHtml = h => PW.safeHtml(h).replace(/<\/?(?:form|input|button|select|textarea|meta|link|base|svg|math)\b[^>]*>/gi, '');
  const textToHtml = t => esc(String(t == null ? '' : t)).replace(/\r?\n/g, '<br>');
  const htmlText = h => { const d = document.createElement('div'); d.innerHTML = cleanHtml(h).replace(/<br\s*\/?>/gi, '\n').replace(/<(?:div|p|li|tr|h[1-6])\b[^>]*>/gi, '\n'); return String(d.textContent || '').replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').trim(); };
  const isRich = h => /<(?:b|i|u|s|strong|em|strike|font|a|img|table|ul|ol|h[1-6]|span|blockquote)\b|\sstyle=|\salign=/i.test(String(h || ''));
  /* 5차: 글꼴 고르기 · 표 넣기(아름 편집기에 있는 것) */
  const ED_FONTS = [['', '글꼴'], ['나눔고딕, NanumGothic, sans-serif', '나눔고딕'], ['맑은 고딕, Malgun Gothic, sans-serif', '맑은 고딕'], ['돋움, Dotum, sans-serif', '돋움'], ['굴림, Gulim, sans-serif', '굴림'], ['바탕, Batang, serif', '바탕'], ['궁서, Gungsuh, serif', '궁서'], ['Arial', 'Arial'], ['Tahoma', 'Tahoma'], ['Times New Roman', 'Times New Roman'], ['Verdana', 'Verdana']];
  const richField = (name, val, opt) => { opt = opt || {}; const src = opt.plain ? textToHtml(val) : String(val == null ? '' : val);
    return `<div class="st-ed" data-ed="${name}" data-mode="edit">
      <div class="st-ed__bar" role="toolbar" aria-label="글 편집 도구">
        <select data-edfont title="글꼴" aria-label="글꼴" data-noi18n>${ED_FONTS.map(x => `<option value="${esc(x[0])}">${esc(x[1])}</option>`).join('')}</select>
        <select data-edsize title="글자 크기" aria-label="글자 크기"><option value="2">9pt</option><option value="3" selected>10pt</option><option value="4">12pt</option><option value="5">14pt</option><option value="6">18pt</option></select>
        <button type="button" data-edcmd="bold" title="굵게"><b>가</b></button><button type="button" data-edcmd="underline" title="밑줄"><u>가</u></button><button type="button" data-edcmd="italic" title="기울임"><i>가</i></button><button type="button" data-edcmd="strikeThrough" title="취소선"><s>가</s></button>
        <label class="st-ed__color" title="글자색">가<input type="color" data-edcolor="foreColor" value="#e60012" aria-label="글자색"></label><label class="st-ed__color st-ed__bg" title="배경색">가<input type="color" data-edcolor="hiliteColor" value="#fff200" aria-label="배경색"></label>
        <button type="button" data-edcmd="justifyLeft" title="왼쪽 정렬">좌</button><button type="button" data-edcmd="justifyCenter" title="가운데 정렬">중</button><button type="button" data-edcmd="justifyRight" title="오른쪽 정렬">우</button>
        <button type="button" data-edlink title="링크 넣기">링크</button><button type="button" data-edtable title="표 넣기">표</button><button type="button" data-edcmd="removeFormat" title="꾸밈 지우기">지움</button>
        <label class="st-ed__photo" title="사진 넣기">사진<input type="file" accept="image/*" data-edphoto hidden></label>
      </div>
      <div class="st-ed__area" data-edarea data-noi18n contenteditable="true" role="textbox" aria-multiline="true" aria-label="${esc(opt.label || '본문')}" style="min-height:${opt.height || 300}px"></div>
      <textarea class="st-ed__src" name="${name}" data-noi18n spellcheck="false" aria-label="${esc(opt.label || '본문')} HTML">${esc(src)}</textarea>
      <textarea class="st-ed__txt" data-edtext data-noi18n aria-label="${esc(opt.label || '본문')} TEXT"></textarea>
      <div class="st-ed__tabs" role="tablist"><button type="button" data-edtab="edit" class="on">Editor</button><button type="button" data-edtab="html">HTML</button><button type="button" data-edtab="text">TEXT</button></div>
    </div>`; };
  /* 편집기 묶기. 묶은 뒤 edOf(root, name) → { html(): 걸러 낸 HTML, text(): 꾸밈 뺀 글, rich(): 꾸밈·사진이 있는지 } */
  function bindRich(root) {
    $$('[data-ed]', root).forEach(box => {
      if (box._ed) return;
      const area = $('[data-edarea]', box), src = $('.st-ed__src', box), txt = $('[data-edtext]', box);
      area.innerHTML = cleanHtml(src.value);
      const push = () => { src.value = cleanHtml(area.innerHTML); };
      const cmd = (c, val) => { area.focus(); try { document.execCommand(c, false, val); } catch (err) { console.error(err); } push(); };
      $$('[data-edcmd]', box).forEach(b => { b.onmousedown = ev => ev.preventDefault(); b.onclick = () => cmd(b.dataset.edcmd); });
      $$('[data-edcolor]', box).forEach(c => (c.oninput = () => cmd(c.dataset.edcolor, c.value)));
      $('[data-edsize]', box).onchange = ev => cmd('fontSize', ev.target.value);
      $('[data-edfont]', box).onchange = ev => { if (ev.target.value) cmd('fontName', ev.target.value); };
      $('[data-edtable]', box).onmousedown = ev => ev.preventDefault();
      $('[data-edtable]', box).onclick = () => { const m = /^\s*(\d{1,2})\s*[xX×*,\s]\s*(\d{1,2})\s*$/.exec(prompt('표의 줄 수 × 칸 수를 입력하십시오 (예: 3x3)', '3x3') || ''); if (!m) return; const R = Math.min(20, +m[1]), C = Math.min(10, +m[2]); if (!(R > 0) || !(C > 0)) return ADM.toast('줄 수와 칸 수는 1 이상이어야 합니다', true);
        const cell = '<td style="border:1px solid #999;padding:4px 8px;min-width:40px">&nbsp;</td>'; cmd('insertHTML', `<table style="border-collapse:collapse;width:100%"><tbody>${('<tr>' + cell.repeat(C) + '</tr>').repeat(R)}</tbody></table><p><br></p>`); };
      $('[data-edlink]', box).onmousedown = ev => ev.preventDefault();
      $('[data-edlink]', box).onclick = () => { const u = (prompt('링크 주소를 입력하십시오', 'https://') || '').trim(); if (!u || u === 'https://') return; if (!/^(https?:\/\/|mailto:|tel:)/i.test(u)) return ADM.toast('링크 주소는 http:// 또는 https:// 로 시작해야 합니다', true); const sel = window.getSelection(); if (sel && !sel.isCollapsed && area.contains(sel.anchorNode)) cmd('createLink', u); else cmd('insertHTML', `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a>`); };
      $('[data-edphoto]', box).onchange = ev => { const f = ev.target.files[0]; ev.target.value = ''; if (!f || !/^image\//.test(f.type)) return; const rd = new FileReader(); rd.onload = () => { const im = new Image(); im.onload = () => { const k = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); cmd('insertHTML', `<img src="${c.toDataURL('image/jpeg', 0.8)}" alt="첨부 사진">`); }; im.onerror = () => ADM.toast('사진을 읽지 못했습니다', true); im.src = rd.result; }; rd.readAsDataURL(f); };
      area.addEventListener('paste', ev => { const t = ev.clipboardData; if (!t) return; ev.preventDefault(); cmd('insertText', t.getData('text/plain')); });   // 붙여 넣는 글은 꾸밈 없이
      area.addEventListener('input', push);
      src.addEventListener('input', () => { area.innerHTML = cleanHtml(src.value); });            // HTML 탭에서 고친 글 → 편집 칸
      txt.addEventListener('input', () => { area.innerHTML = textToHtml(txt.value); push(); });     // TEXT 탭에서 고친 글(꾸밈 없음)
      $$('[data-edtab]', box).forEach(t => (t.onclick = () => { const m = t.dataset.edtab; if (m === 'text') txt.value = htmlText(src.value); box.dataset.mode = m; $$('[data-edtab]', box).forEach(x => x.classList.toggle('on', x === t)); }));
      box._ed = { html: () => cleanHtml(src.value), text: () => htmlText(src.value), rich: () => isRich(src.value) };
    });
  }
  const edOf = (root, name) => ($('[data-ed="' + name + '"]', root) || {})._ed;

  /* 등록·수정 팝업. rows: [머리글, 칸] 또는 [머리글, 칸, 머리글, 칸](한 줄에 두 칸 — 아름 팝업과 같은 배치) */
  function editor(title, rows, save, opt) {
    opt = opt || {};
    const tr = r => (r.length === 4 ? `<tr><th>${r[0]}</th><td>${r[1]}</td><th>${r[2]}</th><td>${r[3]}</td></tr>` : `<tr><th>${r[0]}</th><td colspan="3">${r[1]}</td></tr>`);
    const html = `<table class="form st-form"><tbody>${rows.map(tr).join('')}</tbody></table><div class="modal__foot"><button class="btn fill lg" data-save>${opt.saveText || '저 장'}</button><button class="btn gray lg" data-close>${opt.closeText || '닫 기'}</button></div>`;
    const body = ADM.modal(title, html, { width: opt.width || 800 });
    bindImg(body); bindRich(body); if (opt.init) opt.init(body);
    $('[data-save]', body).onclick = () => { const r = save(form(body), body); if (ADM.say(r)) { ADM.toast(opt.done || '저장했습니다'); ADM.closeModal(body); } };
    return body;
  }
  const act = (root, name, fn) => $$('[data-act="' + name + '"]', root).forEach(b => (b.onclick = e => { e.preventDefault(); fn(b.dataset.id, b); }));
  const ok = r => ADM.say(r);
  const del = (msg, fn) => { if (confirm(msg)) fn(); };
  const chk = (name, v, label) => `<label><input type="checkbox" name="${name}" ${v ? 'checked' : ''}> ${label || ''}</label>`;
  const selYN = (name, v, a, b) => `<select name="${name}">${ADM.opts([['1', a || '사용'], ['0', b || '사용안함']], v ? '1' : '0')}</select>`;
  const sf = (label, html) => `<label>${label}${html}</label>`;
  const sIn = (k, v, ph) => `<input data-s="${k}" value="${esc(v || '')}" ${ph ? `placeholder="${ph}"` : ''}>`;
  const sDate = (k, v) => `<input type="date" data-s="${k}" value="${esc(v || '')}">`;
  /* 일자 범위: 아름처럼 한 칸 안에 「시작일 × ~ 종료일 ×」 (× = 지우기) */
  const sRange = (label, k1, v1, k2, v2) => `<span class="st-range"><i>${label}</i><span>${sDate(k1, v1)}<button type="button" class="st-clr" data-sclr="${k1}" title="지우기">×</button> ~ ${sDate(k2, v2)}<button type="button" class="st-clr" data-sclr="${k2}" title="지우기">×</button></span></span>`;
  const sSel = (k, v, list, first) => `<select data-s="${k}">${ADM.opts(list, v, first)}</select>`;
  const sPage = (p, def, list) => { const L = list || PAGES, cur = String(+p.size || def || 10); return sf('page', sSel('size', cur, L.includes(cur) ? L : L.concat(cur).sort((a, b) => a - b))); };
  function bindSearch(root) {
    const go = () => { const v = { page: '' }; $$('[data-s]', root).forEach(e => { if (e.type === 'radio') { if (e.checked) v[e.dataset.s] = e.value; } else v[e.dataset.s] = e.value; }); ADM.setParams(v); };
    const b = $('.js-search', root); if (b) b.onclick = go;
    $$('[data-sclr]', root).forEach(x => (x.onclick = () => { const i = $(`[data-s="${x.dataset.sclr}"]`, root); if (i) i.value = ''; }));
    $$('.search input, [data-auto-in]', root).forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') go(); }));
    $$('[data-tab]', root).forEach(t => (t.onclick = () => ADM.setParams({ tab: t.dataset.tab, page: '' })));
    $$('select[data-auto]', root).forEach(s => (s.onchange = () => ADM.setParams({ [s.dataset.auto]: s.value, page: '' })));
  }
  const rowNo = (i, total, page, size) => total - ((page - 1) * size + i);
  const inR = (from, to, d) => (!from || d >= from) && (!to || d <= to);
  const per = (from, to) => (from || to ? `${esc(from || '')} ~ ${esc(to || '')}` : '상시');
  const sizeOf = p => Math.max(5, +p.size || 10);
  const bySort = list => list.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  const upDown = (id, i, n) => `<span class="st-mv"><button data-up="${id}" ${i === 0 ? 'disabled' : ''}>▲</button><button data-down="${id}" ${i === n - 1 ? 'disabled' : ''}>▼</button></span>`;
  /* 순서 바꾸기 팝업: ▲▼ 로 옮기고 [저 장] 을 눌러야 적용 */
  function sortModal(title, subtitle, coll, getList, label) {
    const body = ADM.modal(title, '<table class="form st-form"><tbody><tr><th>' + esc(subtitle) + '</th><td data-sub></td></tr><tr><th>순서</th><td data-box></td></tr></tbody></table><div class="modal__foot"><button class="btn fill lg" data-save>저 장</button><button class="btn gray lg" data-close>닫 기</button></div>', { width: 560 });
    let list = getList();
    const draw = () => {
      $('[data-box]', body).innerHTML = list.length ? `<table class="list"><tbody>${list.map((r, i) => `<tr><td class="l">${esc(label(r))}</td><td style="width:70px">${upDown(r.id, i, list.length)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">정렬할 항목이 없습니다</p>';
      const mv = (id, d) => { const i = list.findIndex(x => x.id === id); if (i + d < 0 || i + d >= list.length) return; [list[i], list[i + d]] = [list[i + d], list[i]]; draw(); };
      $$('[data-up]', body).forEach(b => (b.onclick = () => mv(b.dataset.up, -1)));
      $$('[data-down]', body).forEach(b => (b.onclick = () => mv(b.dataset.down, 1)));
    };
    draw();
    $('[data-save]', body).onclick = () => { PW.siteSort(coll, list.map(x => x.id)); ADM.toast('순서를 저장했습니다'); ADM.closeModal(body); };
    return { body, setList: l => { list = l; draw(); }, sub: $('[data-sub]', body) };
  }

  /* =====================================================================
     게시판관리
     ===================================================================== */
  const BTYPES = [['NORMAL', '일반'], ['ONE', '1:1문의(본인글)'], ['REVIEW', '후기'], ['FAQ', 'FAQ']];
  const typeName = t => (BTYPES.filter(x => x[0] === t)[0] || [0, t])[1];
  const INQ = code => code === 'qna';

  ADM.screen({
    id: 'board/set', menu: '게시판관리', sub: '게시판설정', order: 1,
    render() {
      const list = bySort(D().boards);
      return `<div class="btnrow"><button class="btn" data-act="new">게시판 등록</button></div><div class="tablewrap" style="margin-top:8px"><table class="list"><thead><tr><th>게시판이름</th><th>타입</th><th>비밀글여부</th><th>머릿글 사용여부</th><th>상태 사용여부</th><th>쓰기권한 여부</th><th>보기권한 여부</th><th>덧글권한 여부</th><th>페이지글수</th><th>공지글수</th><th>사용여부</th><th>-</th></tr></thead><tbody>${
        list.map(b => `<tr><td class="bold">${esc(b.name)} (${b.no})</td><td>${esc(typeName(b.type))}</td><td class="bold">${yn(b.secret)}</td><td>${yn(b.useClass)}</td><td>${yn(b.useState)}</td><td>${yn(b.writeAuth)}</td><td>${b.viewAuth === 'ALL' ? '모두' : '회원만가능'}</td><td>${yn(b.commentAuth)}</td><td>${b.pageSize}</td><td>${b.noticeCnt}</td><td>${yn(b.use)}</td><td><button class="btn" data-act="edit" data-id="${esc(b.code)}">수정</button> <button class="btn red" data-act="del" data-id="${esc(b.code)}">삭제</button></td></tr>`).join('')}</tbody></table></div>`;
    },
    after(p, root) {
      act(root, 'new', () => boardForm({}));
      act(root, 'edit', id => boardForm(PW.siteFind('boards', id)));
      act(root, 'del', id => { const b = PW.siteFind('boards', id); const n = PW.boardPosts(id).length; del(`"${b.name}" 게시판을 지웁니다.` + (n ? ` 글 ${n}건도 함께 지워집니다.` : '') + ' 계속할까요?', () => { if (ok(PW.siteDelete('boards', id))) ADM.toast('게시판을 지웠습니다'); }); });
    }
  });
  function boardForm(b) {
    const isNew = !b.code, yes = v => (v ? 'Y' : 'N'), YN = [['N', '사용안함'], ['Y', '사용']], YN2 = [['Y', '사용'], ['N', '사용안함']];   // 9차(s3): 글쓰기·덧글쓰기는 아름 순서 사용|사용안함
    const rows = [
      ['게시판이름', `<input class="st-in" name="name" value="${esc(b.name)}">`, '타입', `<select name="type">${ADM.opts(BTYPES, b.type || '', '= 선택')}</select><div class="note">1:1(본인글)은 본인만 보는 게시판입니다.</div>`],
      ['페이지수', `<input type="text" name="pageSize" value="${b.pageSize || ''}" style="width:70px"> 개`, '공지수', `<select name="noticeCnt">${ADM.opts([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], b.noticeCnt == null ? 0 : b.noticeCnt)}</select> 개`],
      ['머릿글 설정', `<select name="useClass">${ADM.opts(YN, yes(b.useClass))}</select> <input name="classes" value="${esc((b.classes || []).join('|'))}" style="width:60%"> <span class="note">ex) 배송대행|구매대행|결제|예치금|기타</span>`],
      ['상태 설정', `<select name="useState">${ADM.opts(YN, yes(b.useState))}</select> <input name="states" value="${esc((b.states || []).join('|'))}" style="width:60%"> <span class="note">ex) 문의중|문의취소|답변완료</span>`],
      ['파일사이즈', `<input type="text" name="fileMB" value="${b.fileMB == null ? '' : b.fileMB}" style="width:70px"> MB 까지 ( 0MB이면 업로드 불가 )`, '비밀글여부', `<select name="secret">${ADM.opts(YN, yes(b.secret))}</select>`],
      ['보기 여부', `<select name="viewAuth">${ADM.opts([['ALL', '모두'], ['MEMBER', '회원만가능']], b.viewAuth || 'ALL')}</select>`, '글쓰기 / 덧글쓰기 여부', `쓰기 <select name="writeAuth">${ADM.opts(YN2, isNew ? 'Y' : yes(b.writeAuth))}</select> 덧글 <select name="commentAuth">${ADM.opts([['Y', '사용'], ['N', '사용안함']], isNew ? 'Y' : yes(b.commentAuth))}</select>`],
      ['기본내용사용여부', `<select name="defaultOn">${ADM.opts([['Y', '사용'], ['N', '사용안함']], isNew ? 'Y' : yes(b.defaultOn))}</select>`, '사용여부', `<select name="use">${ADM.opts([['Y', '사용'], ['N', '사용안함']], b.use === false ? 'N' : 'Y')}</select>`],
      ['기본 내용', `<textarea class="st-in" name="defaultText" rows="5">${esc(b.defaultText)}</textarea>`]
    ];
    editor('게시판 등록/수정', rows, v => {
      const split = s => String(s || '').split('|').map(x => x.trim()).filter(Boolean);
      if (!v.type) return { ok: false, why: '타입을 골라 주십시오' };
      if (!(+v.pageSize >= 1)) return { ok: false, why: '페이지수를 숫자로 적어 주십시오' };
      if (v.fileMB !== '' && !(+v.fileMB >= 0)) return { ok: false, why: '파일사이즈를 숫자로 적어 주십시오' };
      const rec = { name: v.name.trim(), type: v.type, pageSize: +v.pageSize, noticeCnt: +v.noticeCnt, useClass: v.useClass === 'Y', classes: split(v.classes), useState: v.useState === 'Y', states: split(v.states), fileMB: +v.fileMB || 0, secret: v.secret === 'Y', viewAuth: v.viewAuth, writeAuth: v.writeAuth === 'Y', commentAuth: v.commentAuth === 'Y', defaultOn: v.defaultOn === 'Y', defaultText: v.defaultText, use: v.use === 'Y' };
      if (rec.useClass && !rec.classes.length) return { ok: false, why: '머릿글을 사용하려면 머릿글 목록을 적어 주십시오' };
      if (rec.useState && !rec.states.length) return { ok: false, why: '상태를 사용하려면 상태 목록을 적어 주십시오' };
      if (!isNew) rec.code = b.code; else { rec.system = false; rec.seq = 0; }
      return PW.siteSave('boards', rec);
    }, { width: 900 });
  }

  /* ----- 게시판마다 작은 메뉴 (게시판설정에서 만든 순서대로) ----- */
  function syncBoards() {
    Object.keys(ADM.screens).forEach(k => { if (k.indexOf('board/l-') === 0) delete ADM.screens[k]; });
    bySort(D().boards).forEach((b, i) => ADM.screen({ id: 'board/l-' + b.code, menu: '게시판관리', sub: b.name, order: 10 + i, title: b.name, render: p => boardList(b.code, p), after: (p, r) => boardListAfter(b.code, p, r) }));
  }
  PW.on(syncBoards); syncBoards();

  function rowsOf(b) {
    if (INQ(b.code)) return PW.inquiries().map(x => ({ key: x.member.id + '~' + x.q.id, no: x.no, cls: x.q.cat, title: x.q.title, body: x.q.text, state: x.state, author: x.member.name, views: x.q.views || 0, created: x.q.at, pinned: false, use: true, cmt: PW.inquiryThread(x.q).length }));
    return PW.boardPosts(b.code).map(q => ({ key: q.id, no: q.no, cls: q.cls, title: q.title, body: q.body, state: q.state, author: q.author, views: q.views || 0, created: q.created, pinned: q.pinned, use: q.use !== false, cmt: (q.comments || []).length }));
  }
  function boardList(code, p) {
    const b = PW.siteFind('boards', code); if (!b) return '<p class="empty">게시판이 없습니다</p>';
    const all = rowsOf(b), counts = {}; all.forEach(r => (counts[r.state] = (counts[r.state] || 0) + 1));
    const q = s => (p[s] || '').trim().toLowerCase();
    const rows = all.filter(r => (!p.tab || r.state === p.tab) && inR(p.from, p.to, r.created.slice(0, 10)) && (!p.cls || r.cls === p.cls) && (!q('author') || r.author.toLowerCase().includes(q('author'))) && (!q('title') || r.title.toLowerCase().includes(q('title'))) && (!q('body') || (r.body || '').toLowerCase().includes(q('body'))))
      .sort((a, c) => c.created.localeCompare(a.created));
    /* 아름: 공지 글은 맨 위 「공지」 줄로 먼저(게시판설정의 공지글수까지), 아래 번호 줄에도 다시 나옴 */
    const pins = rows.filter(r => r.pinned).slice(0, Math.max(0, b.noticeCnt || 0));
    const size = +p.size || b.pageSize || 10, pg = ADM.paginate(rows, p.page, size);
    const tabs = b.useState ? `<div class="tabs"><button data-tab="" class="${!p.tab ? 'on' : ''}">전체</button>${b.states.map(s => `<button data-tab="${esc(s)}" class="${p.tab === s ? 'on' : ''}">${esc(s)}</button>`).join('')}</div>` : '';
    const search = `<div class="search">${sPage(p, b.pageSize)}${sRange('일자', 'from', p.from, 'to', p.to)}${b.useClass ? sf('머릿말', sSel('cls', p.cls, b.classes, '= 선택')) : ''}${sf('회원이름', sIn('author', p.author))}${sf('제목', sIn('title', p.title))}${sf('내용', sIn('body', p.body))}<button class="btn fill js-search">검색</button><button class="btn" data-act="write">글쓰기</button></div>`;
    const line = (r, no, pin) => `<tr class="${pin ? 'st-pinned' : ''} ${r.use ? '' : 'st-hide'}"><td>${no}</td><td class="l" data-noi18n>${r.cls && (b.useClass) ? `<span class="muted">[${esc(r.cls)}]</span> ` : ''}<a href="#/board/view?code=${esc(code)}&id=${encodeURIComponent(r.key)}">${esc(r.title)}</a>${r.cmt ? `<small class="blue">[${r.cmt}]</small>` : ''}${r.use ? '' : ' <span class="tag gray">숨김</span>'}</td>${b.useState ? `<td class="bold">${esc(r.state || '-')}</td>` : ''}<td class="bold" data-noi18n>${esc(r.author)}</td><td>${r.views}</td><td class="muted">${esc(r.created)}</td></tr>`;
    const body = pins.map(r => line(r, '공지', true)).join('') + pg.rows.map((r, i) => line(r, rowNo(i, rows.length, pg.page, size), false)).join('');
    return `${tabs}${search}<div class="tablewrap"><table class="list"><thead><tr><th style="width:70px">번호</th><th>제목</th>${b.useState ? '<th style="width:100px">진행상태</th>' : ''}<th style="width:130px">작성자</th><th style="width:70px">조회수</th><th style="width:140px">등록일</th></tr></thead><tbody>${body || `<tr><td colspan="${b.useState ? 6 : 5}" class="empty">글이 없습니다</td></tr>`}</tbody></table></div>${pg.html}`;
  }
  function boardListAfter(code, p, root) {
    bindSearch(root);
    const b = PW.siteFind('boards', code);
    act(root, 'write', () => ADM.go('board/write', { code }));
  }
  /* ----- 글쓰기 · 글수정 화면 (아름: 팝업이 아니라 화면. 제목 = 게시판 이름, 작은 메뉴는 그 게시판 강조) -----
     표: 제목(+ ☐ 공지글 여부) / 머릿글 / 상태 / 본문 편집기 / 다중 첨부파일 / 가운데 [저 장] [취 소]. 우리가 더한 칸(작성 회원·작성자·고객 화면에 보임·후기 칸)은 표 맨 끝 */
  const curBoard = () => PW.siteFind('boards', ADM.params().code);
  const curBoardName = () => (curBoard() || {}).name || '게시판';
  const HTML_BOARDS = ['notice'];   // 고객 화면이 꾸밈 글(html:true)을 그리는 게시판. 그 밖의 게시판은 글자(body)와 꾸밈(bodyHtml)을 따로 둠
  /* 쓰던 글 지키기: 글을 쓰는 중에 다른 화면·탭에서 자료가 바뀌어 화면이 다시 그려져도 친 글이 남게(틀의 「입력 중」 판단은 글상자만 봄). 화면을 떠나면 버림 */
  let draft = null;
  const draftKey = p => (p.code || '') + '|' + (p.id || '');
  window.addEventListener('hashchange', () => { if (location.hash.indexOf('#/board/write') !== 0) draft = null; });
  const findInq = id => { const [mid, qid] = String(id || '').split('~'), m = PW.member(mid), q = m && (m.inquiries || []).filter(x => x.id === qid)[0]; return q ? { member: m, q } : null; };
  ADM.screen({
    id: 'board/write', menu: '게시판관리', hidden: true, get sub() { return curBoardName(); }, get title() { return curBoardName(); },
    render(p) {
      const b = PW.siteFind('boards', p.code); if (!b) return '<p class="empty">게시판이 없습니다</p>';
      const inq = INQ(b.code), isNew = !p.id, back = `<div class="btnrow"><a class="btn" href="#/board/l-${esc(b.code)}">목록</a></div>`;
      let c;
      if (inq) { const ref = isNew ? null : findInq(p.id); if (!isNew && !ref) return '<p class="empty">글이 없습니다 (지워졌습니다)</p>' + back;
        const q = ref ? ref.q : { cat: '', title: '', text: b.defaultOn ? b.defaultText : '', files: [] };
        c = { title: q.title, cls: q.cat, state: ref ? PW.inquiryState(q) : '', body: q.html || q.text, plain: !q.html, files: q.files || [], pinned: false };
      } else { const x = isNew ? null : PW.siteFind('posts', p.id); if (!isNew && !x) return '<p class="empty">글이 없습니다 (지워졌습니다)</p>' + back;
        c = x ? { title: x.title, cls: x.cls, state: x.state, body: x.html ? x.body : x.bodyHtml || x.body, plain: !x.html && !x.bodyHtml, files: x.files || [], pinned: x.pinned, use: x.use !== false, author: x.author, orderId: x.orderId, img: x.img }
          : { title: '', cls: '', state: '', body: b.defaultOn ? b.defaultText : '', plain: true, files: [], pinned: false, use: true, author: ADM.ME }; }
      if (draft && draft.key === draftKey(p)) { const d = draft.v; c = Object.assign(c, { title: d.title, cls: d.cls == null ? c.cls : d.cls, state: d.state == null ? c.state : d.state, body: d.body, plain: false, pinned: !!d.pinned }); if (d.author != null) { c.author = d.author; c.use = d.use; c.orderId = d.orderId; c.img = d.img; } c.mid = d.mid; }
      const classes = c.cls && !b.classes.includes(c.cls) ? b.classes.concat(c.cls) : b.classes;
      const files = `${c.files.map((f, i) => `<div><label><input type="checkbox" data-keep="${i}" checked> <span data-noi18n>${esc(f.name)}</span> <span class="muted">(${Math.round(f.size / 1024)}KB)</span></label></div>`).join('')}${b.fileMB ? '<input type="file" multiple data-files>' : '<span class="muted">이 게시판은 파일을 올릴 수 없습니다 (게시판설정의 파일사이즈 0MB)</span>'}`;
      const rows = [`<tr><th>제목</th><td><input class="st-in" name="title" value="${esc(c.title)}" maxlength="120" style="width:75%"> ${!inq && b.noticeCnt > 0 ? chk('pinned', c.pinned, '공지글 여부') : ''}</td></tr>`];
      if (b.useClass) rows.push(`<tr><th>머릿글</th><td><select name="cls">${ADM.opts(classes, c.cls, '= 선택')}</select></td></tr>`);
      if (b.useState) rows.push(`<tr><th>상태</th><td><select name="state">${ADM.opts(b.states, c.state || b.states[0])}</select></td></tr>`);
      rows.push(`<tr><td colspan="2" class="st-edcell">${richField('body', c.body, { plain: c.plain, height: 340, label: '본문' })}</td></tr>`,
        `<tr><th>다중 첨부파일<div class="note">최대 수량 : 5개<br>1개 파일 최대 용량 : ${b.fileMB || 0} MB</div></th><td>${files}</td></tr>`);
      if (inq && isNew) rows.push(`<tr><th>작성 회원</th><td><select name="mid">${ADM.opts(D().members.map(m => [m.id, `${m.name} (${m.box})`]), c.mid || '', '= 선택')}</select> <span class="note">1:1문의는 회원 글이라 누구 이름으로 올릴지 고릅니다</span></td></tr>`);
      if (!inq) rows.push(`<tr><th>작성자</th><td><input name="author" value="${esc(c.author)}"> ${chk('use', c.use !== false, '고객 화면에 보임')}</td></tr>`);
      if (!inq && b.type === 'REVIEW') rows.push(`<tr><th>연결 주문번호</th><td><input class="st-in" name="orderId" value="${esc(c.orderId || '')}" style="width:220px"></td></tr>`, `<tr><th>그림 주소</th><td><input class="st-in" name="img" value="${esc(c.img || '')}"></td></tr>`);
      return `<div data-wbox><table class="form st-form st-write"><tbody>${rows.join('')}</tbody></table><div class="btnrow st-center"><button class="btn fill lg" data-act="save">저 장</button><button class="btn lg" data-act="cancel">취 소</button></div></div>`;
    },
    after(p, root) {
      const b = PW.siteFind('boards', p.code); if (!b || !$('[data-act="save"]', root)) return;
      bindRich(root);
      const inq = INQ(b.code), isNew = !p.id, toList = () => ADM.go('board/l-' + b.code), toView = id => ADM.go('board/view', { code: b.code, id });
      const keep = () => { draft = { key: draftKey(p), v: form(root) }; };
      const wbox = $('[data-wbox]', root); wbox.addEventListener('input', keep); wbox.addEventListener('change', keep);
      act(root, 'cancel', () => { draft = null; return isNew ? toList() : toView(p.id); });
      act(root, 'save', () => {
        const v = form(root), ed = edOf(root, 'body'), rich = ed.rich(), text = ed.text(), html = ed.html(), title = String(v.title || '').trim();
        if (!title) return ADM.toast('제목을 입력하십시오', true);
        if (!text && !/<img\b/i.test(html)) return ADM.toast('내용을 입력하십시오', true);
        /* 첨부파일: 남길 것 + 새로 고른 것(5개·게시판 파일사이즈까지) */
        const old = inq ? ((findInq(p.id) || { q: {} }).q.files || []) : ((PW.siteFind('posts', p.id) || {}).files || []);
        const files = old.filter((f, i) => { const k = $('[data-keep="' + i + '"]', root); return !k || k.checked; }), fi = $('[data-files]', root);
        if (fi && fi.files.length) {
          if (files.length + fi.files.length > 5) return ADM.toast('파일은 5개까지 올릴 수 있습니다', true);
          for (const f of fi.files) { if (f.size > b.fileMB * 1048576) return ADM.toast(`"${f.name}" 이 ${b.fileMB}MB 를 넘습니다`, true); files.push({ name: f.name, size: f.size }); }
        }
        if (inq) {
          /* 5차: 꾸밈 글(html — 공용이 거름)·첨부(이름·크기)·상태를 공용에 한 번에 넘김. 글자는 text 그대로(고객 화면은 text 를 읽음) */
          let mid, qid, tail = '';
          const f = { cat: v.cls || '', title, text: text || '(사진)', html: rich ? html : '', files };
          if (b.useState && v.state) f.state = v.state;
          if (isNew) { mid = v.mid; const r = PW.addInquiry(mid, f); if (!ok(r)) return; qid = r.id; }
          else {
            [mid, qid] = String(p.id).split('~'); const r = PW.editInquiry(mid, qid, f);
            if (r && r.ok === false) { const q0 = (((PW.member(mid) || {}).inquiries) || []).filter(x => x.id === qid)[0]; if (!q0 || q0.title !== title) { ok(r); return; } tail = ' · 상태는 그대로 두었습니다: ' + r.why; }   // 글은 저장되고 상태만 거부된 경우(답변 없는 답변완료)
          }
          const q = (((PW.member(mid) || {}).inquiries) || []).filter(x => x.id === qid)[0];
          if (!tail && q && f.state && f.state !== PW.inquiryState(q)) tail = ' · 상태는 「' + PW.inquiryState(q) + '」 그대로 두었습니다: 답변을 먼저 달아 주십시오';
          draft = null; ADM.toast((isNew ? '글을 등록했습니다' : '글을 고쳤습니다') + tail, !!tail); return isNew ? toList() : toView(p.id);
        }
        const cur = isNew ? null : PW.siteFind('posts', p.id);
        if (v.pinned && !(cur && cur.pinned) && PW.boardPosts(b.code).filter(x => x.pinned).length >= b.noticeCnt) return ADM.toast(`공지글은 ${b.noticeCnt}개까지 고정할 수 있습니다`, true);
        const author = String(v.author || '').trim() || '관리자', mem = D().members.filter(m => m.name === author)[0];
        const asHtml = rich && (HTML_BOARDS.includes(b.code) || (cur && cur.html));
        const rec = { board: b.code, title, body: asHtml ? html : text, html: !!asHtml, bodyHtml: rich && !asHtml ? html : '', cls: v.cls || '', state: v.state || '', pinned: !!v.pinned, use: v.use, author, authorId: mem ? mem.id : '', files };
        if (b.type === 'REVIEW') { rec.orderId = (v.orderId || '').trim(); rec.img = (v.img || '').trim(); if (rec.img && !PW.safeUrl(rec.img, 'img')) return ADM.toast('그림 주소는 http(s) 주소나 올린 그림이어야 합니다', true); }
        if (!isNew) rec.id = cur.id;
        const r = PW.siteSave('posts', rec); if (!ok(r)) return;
        draft = null; ADM.toast(isNew ? '글을 등록했습니다' : '글을 고쳤습니다'); return isNew ? toList() : toView(p.id);
      });
    }
  });

  /* ----- 글 보기 ----- */
  const centerNm = id => (PW.center(id) || {}).name || id;
  const TYPE_NM = { delivery: '배송대행', buy: '구매대행' };
  ADM.screen({
    id: 'board/view', menu: '게시판관리', hidden: true, get sub() { return curBoardName(); }, get title() { return curBoardName(); },   // 아름: 제목 = 게시판 이름, 작은 메뉴는 그 게시판 강조
    render(p) {
      const b = PW.siteFind('boards', p.code); if (!b) return '<p class="empty">게시판이 없습니다</p>';
      const list = `<a class="btn" href="#/board/l-${esc(b.code)}">목록</a>`;
      let r;
      if (INQ(b.code)) {
        const [mid, qid] = String(p.id || '').split('~'), m = PW.member(mid), q = m && (m.inquiries || []).filter(x => x.id === qid)[0];
        if (!q) return `<p class="empty">글이 없습니다 (지워졌습니다)</p><div class="btnrow right">${list}</div>`;
        r = { no: PW.inquiries().filter(x => x.q.id === q.id)[0].no, cls: q.cat, title: q.title, body: q.text, rich: q.html || '', state: PW.inquiryState(q), author: m.name, authorId: m.id, views: q.views || 0, created: q.at, files: q.files || [], orderId: q.orderId, cmts: PW.inquiryThread(q, m.name), newCm: PW.inquiryNewComments(q) };   // 6차 v3 표1-3: 고객 댓글(q.comments)도 시간순으로 함께
      } else {
        const x = PW.siteFind('posts', p.id); if (!x) return `<p class="empty">글이 없습니다 (지워졌습니다)</p><div class="btnrow right">${list}</div>`;
        r = { no: x.no, cls: x.cls, title: x.title, body: x.body, rich: x.html ? x.body : x.bodyHtml || '', state: x.state, author: x.author, authorId: x.authorId, views: x.views || 0, created: x.created, files: x.files || [], cmts: x.comments || [], pinned: x.pinned, use: x.use !== false, orderId: x.orderId, img: x.img };
      }
      const o = r.orderId && PW.order(r.orderId);
      const ordTbl = o ? `<table class="list" style="margin:10px 0"><thead><tr><th>주문번호</th><th>센터</th><th>신청구분<br>운송방식</th><th>수취인</th><th>트래킹수</th><th>수량/총액</th><th>입고상태/진행상태</th><th>등록일/수정일</th><th>-</th></tr></thead><tbody><tr><td class="bold">${esc(o.id)}</td><td>${esc(centerNm(o.centerId))}</td><td>${esc(TYPE_NM[o.type] || o.type)}<br>${esc((PW.METHODS[o.methodId] || {}).name || '')}</td><td>${esc((o.receiver || {}).nameKo || '')}</td><td>${o.items.filter(i => i.tracking).length}</td><td>${o.items.reduce((s, i) => s + (+i.qty || 0), 0)} 개 / ￥${o.items.reduce((s, i) => s + (+i.qty || 0) * (+i.price || 0), 0).toFixed(2)}</td><td>${o.items.some(i => i.state === 'ARRIVED') ? '입고완료' : '입고예정'}<br>${esc(PW.STATUS(o.status))}</td><td>${esc(o.created)}<br>${esc(o.updated)}</td><td><a class="btn" href="#/order/view?id=${encodeURIComponent(o.id)}">주문보기</a></td></tr></tbody></table>` : '';
      const mem = r.authorId ? PW.member(r.authorId) : null;
      return `<table class="form"><tbody>
        <tr><th>게시글 번호</th><td colspan="3">${r.pinned ? '공지' : r.no}</td></tr>
        <tr><th>제목</th><td colspan="3" class="bold">${r.cls ? `<span class="muted">[${esc(r.cls)}]</span> ` : ''}${esc(r.title)} ${r.use === false ? '<span class="tag gray">숨김</span>' : ''}</td></tr>
        <tr><th>작성자</th><td class="bold">${esc(r.author)}${mem ? ` <span class="muted">(${esc(mem.box)})</span>` : ''} &nbsp; <span class="muted">${esc(r.created)}</span></td><th>조회수</th><td>${r.views}</td></tr>
        ${b.useState ? `<tr><th>상태</th><td colspan="3">${esc(r.state || '-')}</td></tr>` : ''}</tbody></table>
        ${r.rich ? `<div class="st-body st-body--html" data-noi18n>${PW.safeHtml(r.rich)}</div>` : `<div class="st-body" data-noi18n>${esc(r.body)}</div>`}${r.files.length ? `<div class="note">첨부파일: ${r.files.map(f => esc(f.name)).join(', ')}</div>` : ''}${r.img && PW.safeUrl(r.img, 'img') ? `<div class="st-body"><img src="${esc(PW.safeUrl(r.img, 'img'))}" alt="" style="max-width:360px"></div>` : ''}${r.orderId && !o ? `<div class="note">연결 주문번호 ${esc(r.orderId)} (찾을 수 없음)</div>` : ''}${ordTbl}
        <div class="btnrow" style="margin:10px 0"><button class="btn" data-act="edit">수정</button> <button class="btn red" data-act="del">삭제</button> ${list}
          ${b.useState ? `<span style="margin-left:20px"></span><select id="stSms"><option value="">SMS 발송안함</option><option value="1">SMS 발송</option></select> <select id="stSel">${ADM.opts(b.states, r.state || b.states[0])}</select> <button class="btn" data-act="state">상태변경</button>` : ''}
          ${!INQ(b.code) && b.noticeCnt > 0 ? `<span style="margin-left:20px"></span><button class="btn" data-act="pin">${r.pinned ? '상단 고정 해제' : '상단 고정'}</button>` : ''}${!INQ(b.code) ? ` <button class="btn" data-act="show">${r.use === false ? '고객에게 보이기' : '숨기기'}</button>` : ''}</div>
        <div class="box"><p class="note" style="margin-top:0">욕설, 도배, 비방, 루머 등 운영정책에 어긋나는 게시물 등록 시에는 글쓰기 제한 등 불이익을 받으실 수 있습니다</p><div style="display:flex;gap:6px;align-items:flex-start"><textarea class="st-in" id="cmtText" rows="3" aria-label="덧글 내용"></textarea><div><button class="btn st-cmtbtn" data-act="cmt">덧글쓰기</button><select id="cmtSms" style="display:block;margin-top:4px" aria-label="덧글 SMS 발송 여부"><option value="">SMS 발송안함</option><option value="1">SMS 발송</option></select></div></div></div>
        <p class="note">전체 ${r.cmts.length}개의 덧글이 있습니다${r.newCm ? ` <span class="tag warn">고객 새 댓글 ${r.newCm}</span>` : ''}</p>
        <div>${r.cmts.map(c => `<div class="st-cmt${c.from === 'member' ? ' st-cmt--mem' : ''}"><div>${c.from === 'member' ? '<span class="tag blue">고객</span> ' : ''}<span data-noi18n><b>${esc(c.author)}</b> &nbsp; <span class="muted">${esc(c.at)}</span></span><p data-noi18n>${esc(c.text)}</p></div>${c.from === 'member' ? '' : `<button class="btn red st-x" data-act="dcm" data-id="${esc(c.id)}">X</button>`}</div>`).join('')}</div>
        <div class="btnrow" style="margin-top:12px"><a class="btn" href="#/board/l-${esc(b.code)}">목 록</a></div>`;
    },
    after(p, root) {
      const b = PW.siteFind('boards', p.code); if (!b) return;
      const back = () => ADM.go('board/l-' + b.code);
      if (INQ(b.code)) {
        const [mid, qid] = String(p.id || '').split('~'), m = PW.member(mid), q = m && (m.inquiries || []).filter(x => x.id === qid)[0]; if (!q) return;
        act(root, 'edit', () => ADM.go('board/write', { code: b.code, id: p.id }));
        act(root, 'del', () => del('이 문의를 지웁니다. 계속할까요?', () => { if (ok(PW.deleteInquiry(mid, qid))) { ADM.toast('지웠습니다'); back(); } }));
        act(root, 'state', () => { if (ok(PW.setInquiryState(mid, qid, $('#stSel', root).value, $('#stSms', root).value === '1'))) ADM.toast('상태를 바꿨습니다'); });
        act(root, 'cmt', () => { if (ok(PW.replyInquiry(mid, qid, $('#cmtText', root).value, $('#cmtSms', root).value === '1'))) ADM.toast('답변을 등록했습니다'); });
        act(root, 'dcm', aid => del('이 답변을 지웁니다.' + (PW.inquiryAnswers(q).length < 2 ? ' 남은 답변이 없으면 "문의중" 상태로 돌아갑니다.' : '') + ' 계속할까요?', () => { if (ok(PW.delInquiryAnswer(mid, qid, aid))) ADM.toast('답변을 지웠습니다'); }));
        return;
      }
      const x = PW.siteFind('posts', p.id); if (!x) return;
      act(root, 'edit', () => ADM.go('board/write', { code: b.code, id: x.id }));
      act(root, 'del', () => del('이 글을 지웁니다. 계속할까요?', () => { if (ok(PW.siteDelete('posts', x.id))) { ADM.toast('지웠습니다'); back(); } }));
      act(root, 'pin', () => { if (!x.pinned && PW.boardPosts(b.code).filter(y => y.pinned).length >= b.noticeCnt) return ADM.toast(`공지글은 ${b.noticeCnt}개까지 고정할 수 있습니다`, true); ok(PW.siteSave('posts', { id: x.id, pinned: !x.pinned })); });
      act(root, 'show', () => ok(PW.siteSave('posts', { id: x.id, use: x.use === false })));
      act(root, 'state', () => { if (ok(PW.setPostState(x.id, $('#stSel', root).value, $('#stSms', root).value === '1'))) ADM.toast('상태를 바꿨습니다'); });
      act(root, 'cmt', () => { if (ok(PW.addComment(x.id, { author: ADM.ME, text: $('#cmtText', root).value, sms: $('#cmtSms', root).value === '1' }))) ADM.toast('덧글을 등록했습니다'); });
      act(root, 'dcm', id => del('덧글을 지웁니다. 계속할까요?', () => ok(PW.delComment(x.id, id))));
    }
  });

  /* =====================================================================
     홈페이지관리
     ===================================================================== */
  /* ----- 메인롤링배너 ----- */
  ADM.screen({
    id: 'home/banner', menu: '홈페이지관리', sub: '메인롤링배너', order: 1,
    render(p) {
      const list = bySort(D().banners), pg = ADM.paginate(list, p.page, 10);
      return `<div class="tabs"><button class="on">메인 - 롤링배너</button></div><div class="btnrow"><button class="btn" data-act="new">배너등록</button><button class="btn green" data-act="sort">배너정렬</button><button class="btn fill" data-act="tpl">배너템플릿</button></div><div class="tablewrap" style="margin-top:8px"><table class="list"><thead><tr><th>이미지</th><th>제목</th><th>URL</th><th>타겟</th><th>사용여부</th><th>-</th></tr></thead><tbody>${
        pg.rows.map(b => `<tr class="${b.use ? '' : 'st-off'}" title="노출기간 ${esc(per(b.from, b.to))}"><td>${b.img ? thumb(b.img) : `<span class="st-ban">${esc(b.title || '')}</span>`}</td><td class="l">${esc(b.title)}</td><td class="l">${esc(b.url)}</td><td>${b.target === 'blank' ? '새창' : '자신'}</td><td>${yn(b.use)}</td><td><button class="btn" data-act="edit" data-id="${b.id}">수정</button> <button class="btn red" data-act="del" data-id="${b.id}">삭제</button></td></tr>`).join('') || '<tr><td colspan="6" class="empty">등록된 배너가 없습니다</td></tr>'}</tbody></table></div>${pg.html}`;
    },
    after(p, root) {
      act(root, 'new', () => bannerForm({}));
      act(root, 'edit', id => bannerForm(PW.siteFind('banners', id)));
      act(root, 'del', id => del('이 배너를 지웁니다. 계속할까요?', () => { if (ok(PW.siteDelete('banners', id))) ADM.toast('지웠습니다'); }));
      act(root, 'sort', () => sortModal('배너 정렬', '배너관리', 'banners', () => bySort(D().banners), b => b.title || '(제목 없음)').sub.textContent = '메인 - 롤링배너');
      act(root, 'tpl', () => ADM.modal('배너템플릿', '<table class="form st-form"><tbody><tr><th>권장 크기</th><td>가로 1920px × 세로 600px (모바일은 가로 750px × 세로 450px)</td></tr><tr><th>파일</th><td>JPG · PNG · GIF, 400KB 이하</td></tr><tr><th>글자 위치</th><td>왼쪽 40% 안에 글을 두면 모바일에서도 잘리지 않습니다</td></tr></tbody></table><div class="modal__foot"><button class="btn gray lg" data-close>닫 기</button></div>', { width: 640 }));
    }
  });
  function bannerForm(b) {
    const isNew = !b.id;
    editor('배너 등록/수정', [
      ['등록구분', '<select><option>메인 - 롤링배너</option></select>', '제목', `<input class="st-in" name="title" value="${esc(b.title)}">`],
      ['이미지', imgField('img', b.img), 'URL', `<input class="st-in" name="url" value="${esc(b.url)}">`],
      ['사용유무', selYN('use', b.use !== false), '타겟', `<select name="target">${ADM.opts([['self', '자신'], ['blank', '새창']], b.target || 'self')}</select>`],
      ['노출기간', `<input type="date" name="from" value="${esc(b.from)}"> ~ <input type="date" name="to" value="${esc(b.to)}"> <span class="note">비우면 상시</span>`]
    ], v => PW.siteSave('banners', Object.assign({}, isNew ? {} : { id: b.id }, { title: v.title.trim(), img: v.img.trim(), url: v.url.trim(), target: v.target, from: v.from, to: v.to, use: v.use === '1' })));
  }

  /* ----- 추천상품관리 ----- */
  const cny = n => '￥' + (+n || 0).toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  ADM.screen({
    id: 'home/recom', menu: '홈페이지관리', sub: '추천상품관리', order: 2,
    render(p) {
      const tab = p.tab === 'HOT' ? 'HOT' : 'MD', size = sizeOf(p);
      const list = bySort(D().recoms.filter(r => r.kind === tab)).filter(r => (!p.country || r.country === p.country) && (!p.q || r.title.toLowerCase().includes(p.q.toLowerCase())));
      const pg = ADM.paginate(list, p.page, size);
      const radio = `<span style="display:flex;gap:8px;height:26px;align-items:center"><label style="display:inline-flex;gap:2px;flex-direction:row"><input type="radio" name="rcCountry" data-s="country" value="" ${!p.country ? 'checked' : ''}> 전체</label><label style="display:inline-flex;gap:2px;flex-direction:row"><input type="radio" name="rcCountry" data-s="country" value="CN" ${p.country === 'CN' ? 'checked' : ''}> 중국</label></span>`;
      const mallOff = (PW.db.settings.menuOff || ['mall']).indexOf('mall') >= 0;   // 9차(s7): 고객 첫 화면은 미니몰 메뉴가 꺼져 있으면 MD Choice·Hot Deal 칸을 숨김
      return `${mallOff ? '<p class="note" style="color:#c0392b">※ 고객 사이트의 미니몰 메뉴가 꺼져 있어 첫 화면에 MD Choice·Hot Deal 칸이 나오지 않습니다. (환경설정에서 미니몰 메뉴를 켜면 보입니다)</p>' : ''}<div class="tabs"><button data-tab="MD" class="${tab === 'MD' ? 'on' : ''}">MD Choice</button><button data-tab="HOT" class="${tab === 'HOT' ? 'on' : ''}">Hot Deal</button></div>
      <div class="search">${sPage(p)}${sf('국가', radio)}${sf('상품이름', sIn('q', p.q))}<button class="btn fill js-search">검색</button><button class="btn" data-act="new">상품등록</button></div>
      <div class="tablewrap"><table class="list"><thead><tr><th>No</th><th>이미지</th><th>국가</th><th>상품이름</th><th>가격</th><th>-</th></tr></thead><tbody>${
        pg.rows.map((r, i) => `<tr class="${r.use ? '' : 'st-off'}"><td>${i + 1 + (pg.page - 1) * size}</td><td>${thumb(r.img)}</td><td>중국</td><td class="l"><a href="${esc(PW.safeUrl(r.url, 'rel'))}" target="_blank" rel="noopener">${esc(r.title)}</a></td><td class="r">${cny(r.price)}</td><td><button class="btn" data-act="edit" data-id="${r.id}">수정</button> <button class="btn red" data-act="del" data-id="${r.id}">삭제</button></td></tr>`).join('') || '<tr><td colspan="6" class="empty">등록된 상품이 없습니다</td></tr>'}</tbody></table></div>${pg.html}`;
    },
    after(p, root) {
      bindSearch(root); const tab = p.tab === 'HOT' ? 'HOT' : 'MD';
      act(root, 'new', () => recomForm({ kind: tab, country: 'CN' }));
      act(root, 'edit', id => recomForm(PW.siteFind('recoms', id)));
      act(root, 'del', id => del('이 상품을 지웁니다. 계속할까요?', () => { if (ok(PW.siteDelete('recoms', id))) ADM.toast('지웠습니다'); }));
    }
  });
  function recomForm(r) {
    const isNew = !r.id;
    editor('추천상품 등록/수정', [
      ['추천구분', `<select name="kind">${ADM.opts([['MD', 'MD Choice'], ['HOT', 'Hot Deal']], r.kind || '', '= 선택')}</select>`, '국가', `<select name="country">${ADM.opts([['CN', '중국 (￥)']], r.country || '', '= 선택')}</select>`],
      ['상품이름', `<input class="st-in" name="title" value="${esc(r.title)}">`, '가격', `<input type="text" name="price" value="${r.price == null ? '' : r.price}">`],
      ['상품URL', `<input class="st-in" name="url" value="${esc(r.url)}">`, '상품이미지', imgField('img', r.img)],
      ['사용여부', selYN('use', r.use !== false)]
    ], v => (!v.kind ? { ok: false, why: '추천구분을 골라 주십시오' } : !v.country ? { ok: false, why: '국가를 골라 주십시오' } : !(+v.price >= 0) || v.price === '' ? { ok: false, why: '가격을 숫자로 적어 주십시오' } : PW.siteSave('recoms', Object.assign({}, isNew ? {} : { id: r.id }, { kind: v.kind, country: v.country, title: v.title.trim(), price: +v.price, url: v.url.trim(), img: v.img.trim(), use: v.use === '1' }))));
  }

  /* ----- 출항스케쥴관리 ----- */
  const cname = id => ((PW.center(id) || {}).name || id).replace(/ 센터$/, '');
  const mname = id => (id === 'LCL' ? 'LCL해운' : (PW.METHODS[id] || {}).name || id);
  const month0 = p => (/^\d{4}-\d{2}$/.test(p.month || '') ? p.month : today().slice(0, 7));
  ADM.screen({
    id: 'home/schedule', menu: '홈페이지관리', sub: '출항스케쥴관리', order: 3,
    render(p) {
      const sch = D().settings.schedule;
      if (p.tab !== 'cal') {
        const pg = ADM.paginate(sch, p.page, 10);
        return `<div class="btnrow"><button class="btn" data-act="new">스케쥴 등록</button><button class="btn" data-tab="cal">달력 보기</button></div><div class="tablewrap" style="margin-top:8px"><table class="list"><thead><tr><th>센터</th><th>운송방식</th><th>요일</th><th>메모</th><th>수정/삭제</th></tr></thead><tbody>${
          pg.rows.map(s => `<tr><td class="bold">${esc(cname(s.centerId))}</td><td>${esc(mname(s.methodId))}</td><td class="bold">${DOW.map((d, i) => `[${d}:${(s.days || []).includes(i) ? 'O' : 'X'}]`).join(' ')}</td><td class="l">${esc(s.memo)}</td><td><button class="btn" data-act="edit" data-id="${s.centerId}|${s.methodId}">수정</button> <button class="btn red" data-act="del" data-id="${s.centerId}|${s.methodId}">삭제</button></td></tr>`).join('') || '<tr><td colspan="5" class="empty">등록된 스케쥴이 없습니다</td></tr>'}</tbody></table></div>${pg.html}`;
      }
      const mo = month0(p), [y, m] = mo.split('-').map(Number), first = new Date(y, m - 1, 1), start = new Date(y, m - 1, 1 - first.getDay());
      const prev = new Date(y, m - 2, 1), next = new Date(y, m, 1), fm = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      let cells = '';
      for (let w = 0; w < 6; w++) {
        cells += '<tr>';
        for (let i = 0; i < 7; i++) {
          const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + i), ds = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
          const chips = sch.filter(s => (s.days || []).includes(i)).map(s => { const closed = (s.closed || []).includes(ds); return `<button class="st-sail ${closed ? 'closed' : ''}" data-act="close" data-id="${s.centerId}|${s.methodId}|${ds}" title="${closed ? '마감함 (누르면 풀림)' : '누르면 이 날 마감'} · 도착 예정 ${PW.dateAdd(ds, +s.etaDays || 0)}">${esc(mname(s.methodId))}${closed ? ' 마감' : `<small>→${PW.dateAdd(ds, +s.etaDays || 0).slice(5)}</small>`}</button>`; }).join('');
          cells += `<td class="${d.getMonth() !== m - 1 ? 'out' : ''} ${ds === today() ? 'today' : ''} ${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}"><b>${d.getDate()}</b>${chips}</td>`;
        }
        cells += '</tr>';
      }
      return `<div class="btnrow"><button class="btn" data-tab="">목록으로</button></div><div class="st-calnav"><button class="btn" data-month="${fm(prev)}">‹ 이전 달</button><h3>${y}년 ${m}월</h3><button class="btn" data-month="${fm(next)}">다음 달 ›</button><button class="btn gray" data-month="${today().slice(0, 7)}">이번 달</button></div>
      <p class="st-legend">운송방식을 누르면 그 날짜만 마감 처리됩니다(고객 화면 일정에서 빠짐). 화살표 뒤 날짜는 도착 예정일입니다.</p>
      <table class="st-cal"><thead><tr>${DOW.map(d => `<th>${d}</th>`).join('')}</tr></thead><tbody>${cells}</tbody></table>`;
    },
    after(p, root) {
      bindSearch(root);
      $$('[data-month]', root).forEach(b => (b.onclick = () => ADM.setParams({ month: b.dataset.month })));
      act(root, 'new', () => scheduleForm(null));
      act(root, 'edit', id => { const [c, m] = id.split('|'); scheduleForm(D().settings.schedule.filter(s => s.centerId === c && s.methodId === m)[0]); });
      act(root, 'del', id => { const [c, m] = id.split('|'); del(`${cname(c)} ${mname(m)} 일정을 지웁니다. 계속할까요?`, () => { if (ok(PW.scheduleDelete(c, m))) ADM.toast('지웠습니다'); }); });
      act(root, 'close', id => { const [c, m, d] = id.split('|'); const r = PW.scheduleClose(c, m, d); if (ok(r)) ADM.toast(`${d} ${mname(m)} ${r.closed ? '마감했습니다' : '마감을 풀었습니다'}`); });
    }
  });
  function scheduleForm(s) {
    const isNew = !s; s = s || { centerId: (D().settings.centers[0] || {}).id, methodId: '', days: [], memo: '', etaDays: 7 };
    editor(isNew ? '출항 스케쥴 - 등록' : '출항 스케쥴 - 수정', [
      ['센터', isNew ? `<select name="centerId">${ADM.opts(D().settings.centers.map(c => [c.id, c.name]), s.centerId)}</select>` : `${esc(cname(s.centerId))}<input type="hidden" name="centerId" value="${esc(s.centerId)}">`],
      ['운송방식', isNew ? `<select name="methodId">${ADM.opts(Object.keys(PW.METHODS).map(k => [k, PW.METHODS[k].name]), s.methodId, '= 선택')}</select>` : `${esc(mname(s.methodId))}<input type="hidden" name="methodId" value="${esc(s.methodId)}">`],
      ['요일 선택', `<div class="st-days">${DOW.map((d, i) => `<label>[${d} <input type="checkbox" name="d${i}" ${(s.days || []).includes(i) ? 'checked' : ''}>]</label>`).join('')}</div>`],
      ['메모', `<input class="st-in" name="memo" value="${esc(s.memo)}">`],
      ['도착 예정', `출항 후 <input type="number" name="etaDays" min="0" max="60" value="${s.etaDays}" style="width:70px"> 일`]
    ], v => PW.scheduleSave({ centerId: v.centerId, methodId: v.methodId, days: DOW.map((d, i) => (v['d' + i] ? i : -1)).filter(i => i >= 0), etaDays: v.etaDays, memo: v.memo.trim() }, isNew), { width: 640 });
  }

  /* ----- 쇼핑정보관리 ----- */
  const scName = id => ((PW.siteFind('shopCats', id)) || {}).name || '';
  ADM.screen({
    id: 'home/shop', menu: '홈페이지관리', sub: '쇼핑정보관리', order: 4,
    render(p) {
      const cat = p.tab === 'cat';
      const tabs = `<div class="tabs"><button data-tab="" class="${cat ? '' : 'on'}">쇼핑정보관리</button><button data-tab="cat" class="${cat ? 'on' : ''}">카테고리관리</button></div>`;
      if (cat) {
        const list = D().shopCats.slice().sort((a, c) => String(a.name).localeCompare(String(c.name), 'ko')), half = Math.ceil(list.length / 2), cell = c => (c ? `<td class="bold">${esc(c.name)}</td><td><button class="btn" data-act="editc" data-id="${c.id}">수정</button> <button class="btn red" data-act="delc" data-id="${c.id}">삭제</button></td>` : '<td></td><td></td>');
        let rows = ''; for (let i = 0; i < half; i++) rows += `<tr>${cell(list[i])}${cell(list[i + half])}</tr>`;
        return `${tabs}<div class="btnrow"><button class="btn" data-act="newc">카테고리 등록</button></div><div class="tablewrap" style="margin-top:8px"><table class="list"><thead><tr><th>카테고리 이름</th><th>-</th><th>카테고리 이름</th><th>-</th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="empty">카테고리가 없습니다</td></tr>'}</tbody></table></div>`;
      }
      const size = sizeOf(p), list = bySort(D().shopSites).filter(s => (!p.country || s.country === p.country) && (!p.cat || s.cat === p.cat) && (!p.q || s.name.toLowerCase().includes(p.q.toLowerCase())));
      const pg = ADM.paginate(list, p.page, size);
      return `${tabs}<div class="search">${sPage(p)}${sf('국가', sSel('country', p.country, [['CN', '중국']], '= 전체'))}${sf('카테고리', sSel('cat', p.cat, D().shopCats.slice().sort((a, c) => String(a.name).localeCompare(String(c.name), 'ko')).map(c => [c.id, c.name]), '= 전체'))}${sf('상품이름', sIn('q', p.q))}<button class="btn fill js-search">검색</button><button class="btn" data-act="new">사이트 등록</button></div>
      <div class="tablewrap"><table class="list"><thead><tr><th>No</th><th>이미지</th><th>국가</th><th>카테고리</th><th>사이트 이름</th><th>사이트 URL</th><th>-</th></tr></thead><tbody>${
        pg.rows.map((s, i) => `<tr class="${s.use ? '' : 'st-off'}"><td>${i + 1 + (pg.page - 1) * size}</td><td>${thumb(s.img)}</td><td>중국</td><td>${esc(scName(s.cat))}</td><td class="bold">${esc(s.name)}</td><td class="l"><a href="${esc(PW.safeUrl(s.url, 'rel'))}" target="_blank" rel="noopener">${esc(s.url)}</a></td><td><button class="btn" data-act="edit" data-id="${s.id}">수정</button> <button class="btn red" data-act="del" data-id="${s.id}">삭제</button></td></tr>`).join('') || '<tr><td colspan="7" class="empty">등록된 사이트가 없습니다</td></tr>'}</tbody></table></div>${pg.html}`;
    },
    after(p, root) {
      bindSearch(root);
      act(root, 'new', () => shopForm({ country: 'CN' }));
      act(root, 'edit', id => shopForm(PW.siteFind('shopSites', id)));
      act(root, 'del', id => del('이 사이트를 지웁니다. 계속할까요?', () => { if (ok(PW.siteDelete('shopSites', id))) ADM.toast('지웠습니다'); }));
      act(root, 'newc', () => shopCatForm({}));
      act(root, 'editc', id => shopCatForm(PW.siteFind('shopCats', id)));
      act(root, 'delc', id => { const n = D().shopSites.filter(s => s.cat === id).length; del('이 카테고리를 지웁니다.' + (n ? ` 사이트 ${n}건은 카테고리 없음이 됩니다.` : '') + ' 계속할까요?', () => { if (ok(PW.siteDelete('shopCats', id))) ADM.toast('지웠습니다'); }); });
    }
  });
  function shopForm(s) {
    const isNew = !s.id;
    editor('쇼핑정보 등록/수정', [
      ['국가', `<select name="country">${ADM.opts([['CN', '중국']], s.country || '', '= 선택')}</select>`, '카테고리', `<select name="cat">${ADM.opts(D().shopCats.map(c => [c.id, c.name]), s.cat, '= 선택')}</select>`],
      ['사이트 이름', `<input class="st-in" name="name" value="${esc(s.name)}">`, '사이트 URL', `<input class="st-in" name="url" value="${esc(s.url)}">`],
      ['이미지', imgField('img', s.img)], ['사용여부', selYN('use', s.use !== false)]
    ], v => (!v.country ? { ok: false, why: '국가를 골라 주십시오' } : PW.siteSave('shopSites', Object.assign({}, isNew ? {} : { id: s.id }, { country: v.country, cat: v.cat, name: v.name.trim(), url: v.url.trim(), img: v.img.trim(), use: v.use === '1' }))));
  }
  function shopCatForm(c) {
    const isNew = !c.id;
    editor('카테고리 등록/수정', [['카테고리 이름', `<input class="st-in" name="name" value="${esc(c.name)}">`]], v => PW.siteSave('shopCats', Object.assign({}, isNew ? {} : { id: c.id }, { name: v.name.trim() })), { width: 560 });
  }

  /* ----- 이벤트관리 ----- */
  ADM.screen({
    id: 'home/event', menu: '홈페이지관리', sub: '이벤트관리', order: 5,
    render(p) {
      const size = sizeOf(p), list = D().events.slice().sort((a, b) => (b.no || 0) - (a.no || 0) || b.created.localeCompare(a.created)).filter(e => (!p.q || e.title.toLowerCase().includes(p.q.toLowerCase())) && (!p.show || (p.show === 'Y') === (e.use && inR(e.showFrom, e.showTo, today()))) && (!p.ing || (p.ing === 'Y') === inR(e.from, e.to, today())));
      const pg = ADM.paginate(list, p.page, size);
      return `<div class="search">${sPage(p)}${sf('제목', sIn('q', p.q))}${sf('노출여부', sSel('show', p.show, [['Y', '노출중'], ['N', '만료']], '= 선택'))}${sf('이벤트여부', sSel('ing', p.ing, [['Y', '이벤트중'], ['N', '만료']], '= 선택'))}<button class="btn fill js-search">검색</button><button class="btn" data-act="new">이벤트등록</button></div>
      <div class="tablewrap"><table class="list"><thead><tr><th>No</th><th>이미지</th><th>제목</th><th>기간</th><th>노출기간</th><th>이벤트여부</th><th>사용여부</th><th>-</th></tr></thead><tbody>${
        pg.rows.map(e => `<tr class="${e.use ? '' : 'st-off'}"><td>${e.no || ''}</td><td>${thumb(e.thumb)}</td><td class="l">${esc(e.title)}</td><td>${per(e.from, e.to)}</td><td>${per(e.showFrom, e.showTo)}</td><td class="bold ${inR(e.from, e.to, today()) ? '' : 'red'}">${inR(e.from, e.to, today()) ? '이벤트중' : '마감'}</td><td>${yn(e.use)}</td><td><button class="btn" data-act="edit" data-id="${e.id}">수정</button> <button class="btn red" data-act="del" data-id="${e.id}">삭제</button></td></tr>`).join('') || '<tr><td colspan="8" class="empty">등록된 이벤트가 없습니다</td></tr>'}</tbody></table></div>${pg.html}`;
    },
    after(p, root) {
      bindSearch(root);
      act(root, 'new', () => eventForm({}));
      act(root, 'edit', id => eventForm(PW.siteFind('events', id)));
      act(root, 'del', id => del('이 이벤트를 지웁니다. 계속할까요?', () => { if (ok(PW.siteDelete('events', id))) ADM.toast('지웠습니다'); }));
    }
  });
  function eventForm(e) {
    const isNew = !e.id;
    editor('이벤트 등록/수정', [
      ['제목', `<input class="st-in" name="title" value="${esc(e.title)}">`, '썸네일', imgField('thumb', e.thumb)],
      ['이벤트 기간', `<input type="date" name="from" value="${esc(e.from)}"> ~ <input type="date" name="to" value="${esc(e.to)}">`, '노출 기간', `<input type="date" name="showFrom" value="${esc(e.showFrom)}"> ~ <input type="date" name="showTo" value="${esc(e.showTo)}">`],
      ['본문', richField('body', e.body, { height: 220, label: '이벤트 본문' })], ['사용여부', selYN('use', e.use !== false)]
    ], v => {
      const rec = Object.assign({}, isNew ? {} : { id: e.id }, { title: v.title.trim(), thumb: v.thumb.trim(), from: v.from, to: v.to, showFrom: v.showFrom, showTo: v.showTo, body: PW.safeHtml(v.body), use: v.use === '1' });
      return PW.siteSave('events', rec);
    }, { width: 900 });
  }

  /* ----- 팝업관리 ----- */
  ADM.screen({
    id: 'home/popup', menu: '홈페이지관리', sub: '팝업관리', order: 6,
    render(p) {
      const open = x => inR(x.from, x.to, today()), size = sizeOf(p);
      const list = D().popups.slice().sort((a, b) => (b.no || 0) - (a.no || 0)).filter(x => (!p.q || x.title.toLowerCase().includes(p.q.toLowerCase())) && (!p.open || (p.open === 'Y') === open(x)) && (!p.use || (p.use === 'Y') === !!x.use));
      const pg = ADM.paginate(list, p.page, size);
      return `<div class="search">${sPage(p)}${sf('제목', sIn('q', p.q))}${sf('오픈여부', sSel('open', p.open, [['Y', '오픈중'], ['N', '종료']], '= 선택'))}${sf('사용여부', sSel('use', p.use, [['Y', '사용'], ['N', '중지']], '= 선택'))}<button class="btn fill js-search">검색</button><button class="btn" data-act="new">팝업등록</button></div>
      <div class="tablewrap"><table class="list"><thead><tr><th>No</th><th>제목</th><th>좌표</th><th>중앙여부</th><th>사이즈</th><th>오픈여부</th><th>사용여부</th><th>-</th></tr></thead><tbody>${
        pg.rows.map(x => `<tr class="${x.use ? '' : 'st-off'}" title="기간 ${esc(per(x.from, x.to))}"><td>${x.no || ''}</td><td class="l"><button type="button" class="st-link" style="font-weight:400" data-act="edit" data-id="${x.id}">${esc(x.title)}</button></td><td>${x.x || 0} * ${x.y || 0}</td><td>${x.center ? '중앙' : '-'}</td><td>${x.w} x ${x.h}</td><td class="bold ${open(x) ? '' : 'red'}">${open(x) ? '오픈중' : '종료'}</td><td>${yn(x.use, '사용', '중지')}</td><td><button class="btn" data-act="edit" data-id="${x.id}">수정</button> <button class="btn red" data-act="del" data-id="${x.id}">삭제</button> <button class="btn gray" data-act="view" data-id="${x.id}">미리보기</button></td></tr>`).join('') || '<tr><td colspan="8" class="empty">등록된 팝업이 없습니다</td></tr>'}</tbody></table></div>${pg.html}`;
    },
    after(p, root) {
      bindSearch(root);
      act(root, 'new', () => popupForm({}));
      act(root, 'edit', id => popupForm(PW.siteFind('popups', id)));
      act(root, 'del', id => del('이 팝업을 지웁니다. 계속할까요?', () => { if (ok(PW.siteDelete('popups', id))) ADM.toast('지웠습니다'); }));
      act(root, 'view', id => { const x = PW.siteFind('popups', id); ADM.modal(x.title, `<div style="min-height:${Math.min(+x.h || 300, 500)}px">${PW.safeHtml(x.body)}</div>${x.link && x.linkText && PW.safeUrl(x.link, 'rel') ? `<p style="text-align:center"><a class="btn fill" href="${esc(PW.safeUrl(x.link, 'rel'))}" target="_blank" rel="noopener">${esc(x.linkText)}</a></p>` : ''}${x.hideToday ? '<p class="note" style="text-align:right">☐ 오늘 하루 이 창을 열지 않음</p>' : ''}`, { width: Math.min(+x.w || 500, 900) }); });
    }
  });
  function popupForm(x) {
    const isNew = !x.id; x = Object.assign({ w: 500, h: 600, x: 0, y: 0, center: false, hideToday: true, use: true, body: '' }, x);
    editor('팝업 등록/수정', [
      ['제목', `<input class="st-in" name="title" value="${esc(x.title)}">`, '기간', `<input type="date" name="from" value="${esc(x.from)}"> ~ <input type="date" name="to" value="${esc(x.to)}">`],
      ['사용여부', `<select name="use">${ADM.opts([['1', '사용'], ['0', '중지']], x.use ? '1' : '0')}</select>`, '사이즈', `<input type="text" name="w" value="${x.w}" style="width:70px"> x <input type="text" name="h" value="${x.h}" style="width:70px">`],
      ['좌표설정', `<input type="text" name="x" value="${x.x}" style="width:70px"> * <input type="text" name="y" value="${x.y}" style="width:70px">`, '중앙여부', chk('center', x.center)],
      ['단추 주소', `<input class="st-in" name="link" value="${esc(x.link || '')}" placeholder="rates.html 또는 https://…">`, '단추 글자', `<input class="st-in" name="linkText" value="${esc(x.linkText || '')}" placeholder="요금 보기" maxlength="20"> <span class="note">둘 다 적으면 팝업 아래에 단추가 나옴</span>`],
      ['본문', richField('body', x.body, { height: 220, label: '팝업 본문' })], ['오늘 하루 안 보기', chk('hideToday', x.hideToday, '고객이 "오늘 하루 열지 않음"을 고를 수 있게 함')]
    ], v => {
      const rec = Object.assign({}, isNew ? {} : { id: x.id }, { title: v.title.trim(), from: v.from, to: v.to, use: v.use === '1', w: +v.w || 0, h: +v.h || 0, x: +v.x || 0, y: +v.y || 0, center: v.center, hideToday: v.hideToday, body: v.body, link: String(v.link || '').trim(), linkText: String(v.linkText || '').trim() });
      if (['w', 'h', 'x', 'y'].some(k => String(v[k]).trim() !== '' && !(+v[k] >= 0))) return { ok: false, why: '사이즈·좌표는 숫자로 적어 주십시오' };
      return PW.siteSave('popups', rec);
    }, { width: 900 });
  }

  /* ----- 페이지관리 ----- */
  ADM.screen({
    id: 'home/page', menu: '홈페이지관리', sub: '페이지관리', order: 7,
    render() {
      const list = D().pages.slice().sort((a, b) => a.name.localeCompare(b.name, 'ko'));
      return `<div class="btnrow"><button class="btn" data-act="new">페이지 등록</button></div><div class="tablewrap" style="margin-top:8px"><table class="list"><thead><tr><th>순번</th><th>페이지이름</th><th>사용여부</th><th>-</th></tr></thead><tbody>${
        list.map(x => `<tr class="${x.use ? '' : 'st-off'}"><td>${x.no}</td><td class="l"><button type="button" class="st-link" data-act="edit" data-id="${x.id}">${esc(x.name)}</button></td><td>${x.use ? '사용' : '사용안함'}</td><td><button class="btn" data-act="edit" data-id="${x.id}">수정</button>${x.system ? '' : ` <button class="btn red" data-act="del" data-id="${x.id}">삭제</button>`}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">페이지가 없습니다</td></tr>'}</tbody></table></div>`;
    },
    after(p, root) {
      act(root, 'new', () => pageForm({}));
      act(root, 'edit', id => pageForm(PW.siteFind('pages', id)));
      act(root, 'del', id => del('이 페이지를 지웁니다. 계속할까요?', () => { if (ok(PW.siteDelete('pages', id))) ADM.toast('지웠습니다'); }));
    }
  });
  function pageForm(x) {
    const isNew = !x.id; x = Object.assign({ use: true, body: '' }, x);
    editor('HTML PAGE 등록/수정', [
      ['페이지이름', `<input class="st-in" name="name" value="${esc(x.name)}">`, '사용여부', `<select name="use">${ADM.opts([['1', '사용'], ['0', '사용안함']], x.use ? '1' : '0')}</select>`],
      ['본문', richField('body', x.body, { height: 320, label: '페이지 본문' }) + `<div class="btnrow" style="margin-top:6px"><button class="btn" type="button" data-pv-btn>미리보기</button></div><div class="st-preview" data-pvbox hidden></div>`],
      ['주소 이름', `<input name="slug" value="${esc(x.slug)}" class="mono"> <span class="note">고객 화면이 이 이름으로 본문을 불러옵니다(영문·숫자·-)</span>`]
    ], v => {
      if (v.slug && !/^[A-Za-z0-9-]+$/.test(v.slug.trim())) return { ok: false, why: '주소 이름은 영문·숫자·-만 쓸 수 있습니다' };
      return PW.siteSave('pages', Object.assign({}, isNew ? { system: false } : { id: x.id }, { name: v.name.trim(), slug: v.slug.trim(), use: v.use === '1', body: v.body }));
    }, { width: 960, init(body) { $('[data-pv-btn]', body).onclick = () => { const b = $('[data-pvbox]', body); b.hidden = !b.hidden; b.innerHTML = PW.safeHtml($('[name=body]', body).value); }; } });
  }

  /* =====================================================================
     미니몰
     ===================================================================== */
  const catSel = (sel, first) => `<option value="">${esc(first)}</option>` + PW.mallCatTree().map(n => `<option value="${n.cat.id}" ${n.cat.id === sel ? 'selected' : ''}>${'　'.repeat(n.depth)}${esc(n.cat.name)}</option>`).join('');
  const saleNm = s => ({ 판매중: '오픈중', 미오픈: '미오픈', 종료: '마감', 품절: '오픈중', 중지: '중지' })[s] || s;
  ADM.screen({
    id: 'mall/item', menu: '미니몰', sub: '상품목록', order: 1,
    render(p) {
      const cnt = id => D().mall.filter(i => PW.mallCatIds(id).includes(i.cat)).length;
      const tops = PW.mallCatTree().filter(n => !n.cat.parent);
      const items = D().mall.filter(i => {
        if (p.cat === '-') { if (i.cat) return false; } else if (p.cat && !PW.mallCatIds(p.cat).includes(i.cat)) return false;
        const st = PW.mallState(i), base = st === '품절' ? '판매중' : st;
        return (!p.use || (p.use === 'Y') === !!i.use) && (!p.sale || base === p.sale) && (!p.shop || (i.shop || '').toLowerCase().includes(p.shop.toLowerCase())) && (!p.brand || (i.brand || '').toLowerCase().includes(p.brand.toLowerCase())) && (!p.q || i.name.toLowerCase().includes(p.q.toLowerCase()));
      }).sort((a, b) => (b.no || 0) - (a.no || 0) || b.created.localeCompare(a.created));   // 아름: No 내림차순 한 가지
      const size = sizeOf(p), pg = ADM.paginate(items, p.page, size);
      const strip = `<div class="st-cats"><button data-cat="" class="${!p.cat ? 'on' : ''}">전체</button>${tops.map(n => `<button data-cat="${n.cat.id}" class="${p.cat === n.cat.id ? 'on' : ''}">${esc(n.cat.name)}<small>(${cnt(n.cat.id)})</small></button>`).join('')}<button data-cat="-" class="${p.cat === '-' ? 'on' : ''}">미분류<small>(${D().mall.filter(i => !i.cat).length})</small></button></div>`;
      const sub = p.cat && p.cat !== '-' ? D().mallCats.filter(c => c.parent === p.cat) : [];
      const subStrip = sub.length ? `<div class="st-cats st-sub">${sub.map(c => `<button data-cat="${c.id}">${esc(c.name)}<small>(${cnt(c.id)})</small></button>`).join('')}</div>` : '';
      return `${strip}${subStrip}<div class="search">${sPage(p, 10, PAGES10)}${sf('사용여부', sSel('use', p.use, [['Y', '사용중'], ['N', '중지']], '= 전체'))}${sf('판매여부', sSel('sale', p.sale, [['판매중', '판매중'], ['미오픈', '미오픈'], ['종료', '종료']], '= 전체'))}${sf('사이트', sIn('shop', p.shop))}${sf('브랜드', sIn('brand', p.brand))}${sf('상품명', sIn('q', p.q))}<button class="btn fill js-search">검색</button><button class="btn" data-act="new">상품등록</button></div>
      <div class="tablewrap"><table class="list"><thead><tr><th>No.</th><th>카테고리</th><th>이미지</th><th>상품명</th><th>브랜드</th><th title="위안(￥)">표시가격</th><th title="원(￦)">판매가격</th><th>사용여부</th><th>판매여부</th><th>판매기간</th><th>등록일</th><th>-</th></tr></thead><tbody>${
        pg.rows.map(i => { const s = PW.mallState(i); return `<tr class="${i.use ? '' : 'st-off'}"><td>${i.no || ''}</td><td>${esc(((PW.siteFind('mallCats', i.cat) || {}).name) || '')}</td><td>${thumb(i.img)}</td><td class="l"><span class="muted">${esc(i.url || i.shop || '')}</span><br><b>${esc(i.name)}</b></td><td class="bold">${esc(i.brand)}</td><td class="r">${cny(i.cny)}</td><td class="r red bold">₩${num(i.price)}</td><td>${yn(i.use)}</td><td class="bold ${s === '판매중' || s === '품절' ? '' : 'red'}">${saleNm(s)}</td><td>${i.always ? '항상 노출' : `${esc(i.from)} ~ ${esc(i.to)}`}</td><td class="muted">${esc(i.created.slice(0, 16))}</td><td><button class="btn" data-act="edit" data-id="${i.id}">수정</button> <button class="btn green" data-act="copy" data-id="${i.id}">복사</button> <button class="btn red" data-act="del" data-id="${i.id}">삭제</button> ${+i.stock <= 0 ? '<span class="tag bad">품절</span>' : `<span class="muted">재고 ${num(i.stock)}</span>`}${i.hot ? ' <span class="tag warn">추천</span>' : ''}</td></tr>`; }).join('') || '<tr><td colspan="12" class="empty">상품이 없습니다</td></tr>'}</tbody></table></div>${pg.html}`;
    },
    after(p, root) {
      bindSearch(root);
      $$('[data-cat]', root).forEach(b => (b.onclick = () => ADM.setParams({ cat: b.dataset.cat, page: '' })));
      act(root, 'new', () => mallForm({ cat: p.cat && p.cat !== '-' ? p.cat : '' }));
      act(root, 'edit', id => mallForm(PW.siteFind('mall', id)));
      act(root, 'copy', id => { if (ok(PW.siteCopy('mall', id))) ADM.toast('상품을 복사했습니다'); });
      act(root, 'del', id => del('이 상품을 지웁니다. 계속할까요?', () => { if (ok(PW.siteDelete('mall', id))) ADM.toast('지웠습니다'); }));
    }
  });
  const splitOpt = s => String(s || '').split(/[,|\/]/).map(x => x.trim()).filter(Boolean);
  function mallForm(i) {
    const isNew = !i.id; i = Object.assign({ always: true, use: true, stock: 0, price: '', cny: '', cost: '', origin: '', shop: '', options: { color: [], size: [] } }, i);
    const cit = (D().settings.customsItems || []).filter(c => c.use !== false || c.id === i.item), items = cit.map(c => [c.id, '[' + (c.listOk === false ? '일반통관' : '목록통관') + '] ' + c.cat + '> ' + c.name]), curItem = (cit.find(c => c.id === i.item || c.name === i.item) || {}).id || '';
    editor(isNew ? '상품 등록' : '상품 수정', [
      ['카테고리', `<select name="cat">${catSel(i.cat, '= 선택')}</select>`, '브랜드', `<input class="st-in" name="brand" value="${esc(i.brand)}">`],
      ['상품명', `<input class="st-in" name="name" value="${esc(i.name)}">`],
      ['상품 원가', `구입 가격 : ￥ <input type="text" name="cost" value="${i.cost}" style="width:80px"> / 표시 가격 : ￥ <input type="text" name="cny" value="${i.cny}" style="width:80px">`, '판매 가격', `￦ <input type="text" name="price" value="${i.price}" style="width:100px">`],
      ['품목', `<select name="item">${ADM.opts(items, curItem, '= 통관품목 선택')}</select>`],
      ['판매 기간', `<input type="date" name="from" value="${esc(i.from)}"> ~ <input type="date" name="to" value="${esc(i.to)}"> ${chk('always', i.always, '항상 노출')}`],
      ['썸네일 이미지', imgField('thumbImg', i.thumbImg || ''), '상품 이미지', imgField('img', i.img)],
      ['색상', `<input class="st-in" name="color" value="${esc((i.options.color || []).join('|'))}">`, '사이즈', `<input class="st-in" name="size" value="${esc((i.options.size || []).join('|'))}">`],
      ['', '<span class="note">* 색상과 사이즈를 여러개 입력할 경우 "|"로 구분하여 입력하십시오. ex) Black|White|Blue|Green</span>'],
      ['간략 설명', `<input class="st-in" name="simple" value="${esc(i.simple)}">`],
      ['사이트주소', `<input class="st-in" name="shop" value="${esc(i.shop)}">`, '원산지', `<input class="st-in" name="origin" value="${esc(i.origin)}">`],
      ['사용 여부', `<select name="use">${ADM.opts([['1', '사용'], ['0', '사용안함']], i.use ? '1' : '0')}</select>`],
      ['상세설명', richField('detail', i.detail, { height: 200, label: '상세설명' })],
      ['재고', `<input type="text" name="stock" value="${i.stock}" style="width:90px"> <span class="note">0 이면 품절로 보입니다</span>`, '영문 상품명', `<input class="st-in" name="nameEn" value="${esc(i.nameEn)}">`],
      ['상품 주소', `<input class="st-in" name="url" value="${esc(i.url)}">`, '추천(인기) 상품', chk('hot', i.hot, '고객 화면 추천 자리에 올림')]
    ], v => {
      if (!v.cat) return { ok: false, why: '카테고리를 골라 주십시오' };
      if (!v.item) return { ok: false, why: '품목(통관품목)을 골라 주십시오' };
      if (v.price === '' || !(+v.price >= 0)) return { ok: false, why: '판매 가격을 숫자로 적어 주십시오' };
      if (v.stock === '' || !(+v.stock >= 0)) return { ok: false, why: '재고를 0 이상으로 적어 주십시오' };
      const rec = Object.assign({}, isNew ? {} : { id: i.id }, { cat: v.cat, brand: v.brand.trim(), name: v.name.trim(), nameEn: v.nameEn, item: v.item, cost: +v.cost || 0, cny: +v.cny || 0, price: +v.price, stock: +v.stock, from: v.from, to: v.to, always: v.always, thumbImg: v.thumbImg.trim(), img: v.img.trim(), options: { color: splitOpt(v.color), size: splitOpt(v.size) }, simple: v.simple, shop: v.shop.trim(), url: v.url.trim(), origin: v.origin, use: v.use === '1', hot: v.hot, detail: PW.safeHtml(v.detail) });
      rec.__strict = true;
      return PW.siteSave('mall', rec);
    }, { width: 1000 });
  }

  ADM.screen({
    id: 'mall/cat', menu: '미니몰', sub: '카테고리 관리', order: 2,
    render() {
      const tree = PW.mallCatTree();
      return `<div class="btnrow"><button class="btn" data-act="new">카테고리 등록</button><button class="btn" data-act="sort">카테고리 정렬</button></div><div class="tablewrap" style="margin-top:8px"><table class="list st-tree"><thead><tr><th>No</th><th>카테고리 이름</th><th>사용여부</th><th>등록일시</th><th>-</th></tr></thead><tbody>${
        tree.map(n => { const c = n.cat; return `<tr class="${c.use ? '' : 'st-off'}"><td>${c.no || ''}</td><td class="l"><span class="st-ind">${'　'.repeat(n.depth)}${n.depth ? '└ ' : ''}</span>${esc(c.name)}</td><td>${yn(c.use)}</td><td class="muted">${esc(c.created.slice(0, 16))}</td><td><button class="btn" data-act="edit" data-id="${c.id}">수정</button> <button class="btn red" data-act="del" data-id="${c.id}">삭제</button></td></tr>`; }).join('') || '<tr><td colspan="5" class="empty">카테고리가 없습니다</td></tr>'}</tbody></table></div>`;
    },
    after(p, root) {
      act(root, 'new', () => mallCatForm({}));
      act(root, 'edit', id => mallCatForm(PW.siteFind('mallCats', id)));
      act(root, 'del', id => { const c = PW.siteFind('mallCats', id), n = D().mall.filter(x => x.cat === id).length; del(`"${c.name}" 카테고리를 지웁니다.` + (n ? ` 상품 ${n}건은 카테고리 없음이 됩니다.` : '') + ' 계속할까요?', () => { if (ok(PW.siteDelete('mallCats', id))) ADM.toast('지웠습니다'); }); });
      act(root, 'sort', () => {
        const sibs = par => bySort(D().mallCats.filter(c => (c.parent || '') === par));
        const m = sortModal('카테고리 정렬', '상위 카테고리', 'mallCats', () => sibs(''), c => c.name);
        m.sub.innerHTML = `<select data-par>${catSel('', '(맨 위 단계)')}</select> <span class="note">고른 카테고리 바로 아래 단계의 순서를 바꿉니다</span>`;
        $('[data-par]', m.body).onchange = e => m.setList(sibs(e.target.value));
      });
    }
  });
  function mallCatForm(c) {
    const isNew = !c.id, self = isNew ? [] : PW.mallCatIds(c.id);
    const par = `<select name="parent">${'<option value="">(맨 위 단계)</option>' + PW.mallCatTree().filter(n => !self.includes(n.cat.id)).map(n => `<option value="${n.cat.id}" ${n.cat.id === (c.parent || '') ? 'selected' : ''}>${'　'.repeat(n.depth)}${esc(n.cat.name)}</option>`).join('')}</select>`;
    editor('카테고리 등록/수정', [
      ['카테고리 이름', `<input class="st-in" name="name" value="${esc(c.name)}">`, '사용 여부', `<select name="use">${ADM.opts([['1', '사용'], ['0', '중지']], c.use === false ? '0' : '1')}</select>`],
      ['상위 카테고리', par]
    ], v => {
      if (isNew) return PW.siteSave('mallCats', { parent: v.parent || '', name: v.name.trim(), use: v.use === '1' });
      const r = PW.siteSave('mallCats', { id: c.id, name: v.name.trim(), use: v.use === '1' });
      return r.ok && (v.parent || '') !== (c.parent || '') ? PW.mallCatMove(c.id, v.parent) : r;
    }, { width: 700 });
  }

  /* =====================================================================
     통계관리
     ===================================================================== */
  const kg = n => (n ? (+n).toFixed(2) : '0');
  const MCOST_ORDER = ['BUY', 'SHIP', 'RETURN', 'CUSTOMS', 'EXTRA', 'MALL'];
  const MTYPE_ORDER = ['delivery', 'buy', 'return', 'mall'];
  const NOTE = '* 통계의 주문 건수와 금액의 산정 기준은 모두 완료 시의 기준입니다( 배송/구매 : [출고완료], 반품 : [반품완료] )';
  const cell0 = n => (n ? `<td class="red bold">${num(n)}</td>` : '<td class="bold">0</td>');
  const yrOpts = sel => { const cur = +today().slice(0, 4), a = []; for (let y = Math.max(2026, cur); y >= 2019; y--) a.push(String(y)); return ADM.opts(a, String(sel)); };
  const centerOpts = sel => ADM.opts(D().settings.centers.map(c => [c.id, (c.country === 'CN' ? '[중국] ' : '') + c.name.replace(/ 센터$/, '')]), sel || '', '= 전체');
  const moOpts = sel => ADM.opts(Array.from({ length: 12 }, (_, i) => String(i + 1)), String(sel));
  const hdr = (first, n, unit, link) => `<tr>${first.map(f => `<th>${f}</th>`).join('')}${Array.from({ length: n }, (_, i) => `<th>${link ? `<a href="#/stat/order?tab=month&year=${link}&month=${i + 1}" style="color:#fff">${i + 1}${unit}</a>` : i + 1 + unit}</th>`).join('')}</tr>`;
  /* 막대 그래프(순수 svg) */
  function chart(title, labels, series, fmt, ints) {
    const n = labels.length || 1, W = Math.max(680, n * (series.length * 12 + 8) + 80), H = 220, L = 64, T = 10, B = 30, ph = H - T - B, pw = W - L - 12;
    let max = Math.max(1, ...series.flatMap(s => s.vals)); const mag = Math.pow(10, Math.floor(Math.log10(max))); max = [1, 2, 2.5, 5, 10].map(f => f * mag).find(v => v >= max); if (ints) max = Math.max(4, Math.ceil(max / 4) * 4);
    let g = '';
    for (let i = 0; i <= 4; i++) { const y = T + ph - (ph * i) / 4; g += `<line x1="${L}" y1="${y}" x2="${W - 12}" y2="${y}" stroke="#E3E6EC"/><text x="${L - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="#666">${fmt(Math.round((max * i) / 4 * 100) / 100)}</text>`; }
    const slot = pw / n, bw = Math.min(16, (slot - 4) / series.length), step = Math.ceil(n / Math.max(1, Math.floor(pw / 52)));
    labels.forEach((lb, i) => {
      const x0 = L + slot * i + (slot - bw * series.length) / 2;
      series.forEach((s, k) => { const h = (ph * s.vals[i]) / max; g += `<rect x="${x0 + k * bw}" y="${T + ph - h}" width="${Math.max(1, bw - 1)}" height="${h}" fill="${s.color}"><title>${esc(lb)} ${esc(s.name)} ${fmt(s.vals[i])}</title></rect>`; });
      if (i % step === 0) g += `<text x="${L + slot * i + slot / 2}" y="${H - 10}" text-anchor="middle" font-size="10" fill="#666">${esc(lb)}</text>`;
    });
    return `<div class="st-chart"><h4>${esc(title)}</h4><div class="st-leg">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${g}</svg></div>`;
  }

  /* ----- 주문통계: 년별 / 월별 (아름) + 아래에 기간별 통계(추가) ----- */
  ADM.screen({
    id: 'stat/order', menu: '통계관리', sub: '주문통계', order: 1,
    render(p) {
      const month = p.tab === 'month', y = +p.year || +today().slice(0, 4), mo = +p.month || +today().slice(5, 7);
      const m = PW.stats.matrix({ year: y, month: month ? mo : 0, centerId: p.center }), unit = month ? '일' : '월';
      const tabs = `<div class="tabs"><button data-tab="" class="${month ? '' : 'on'}">년별 주문통계</button><button data-tab="month" class="${month ? 'on' : ''}">월별 주문통계</button></div>`;
      const top = `<div class="st-sel"><select data-auto="year">${yrOpts(y)}</select> 년 ${month ? `<select data-auto="month">${moOpts(mo)}</select> 월 ` : ''}<select data-auto="center">${centerOpts(p.center)}</select> 센터 <span class="note">${NOTE}</span></div>`;
      const types = month ? MTYPE_ORDER : ['delivery', 'buy'], costs = month ? MCOST_ORDER : ['BUY', 'SHIP'];
      const t1 = `<table class="list"><thead>${hdr(['신청구분'], m.n, unit, month ? '' : y)}</thead><tbody>${types.map(t => `<tr><td class="bold">${PW.MTYPE_NAME[t]}</td>${m.ship[t].map(cell0).join('')}</tr>`).join('')}</tbody></table>`;
      const t2 = `<table class="list"><thead>${hdr(month ? ['비용구분', '합계'] : ['비용구분'], m.n, unit)}</thead><tbody>${costs.map(c => `<tr><td class="bold">${PW.MCOST_NAME[c]}</td>${month ? cell0(m.cost[c].reduce((a, b) => a + b, 0)) : ''}${m.cost[c].map(cell0).join('')}</tr>`).join('')}</tbody></table>`;
      return `${tabs}${top}<div class="tablewrap">${t1}</div><h3 class="sec" style="margin-top:26px">- ${month ? '월별' : '년별'} 결제 비용</h3><div class="tablewrap">${t2}</div><div class="btnrow right" style="margin-top:8px"><button class="btn green" data-act="xlsm">엑셀 내려받기</button></div>${extraOrder(p)}`;
    },
    after(p, root) {
      bindSearch(root);
      $$('[data-unit]', root).forEach(b => (b.onclick = () => ADM.setParams({ xu: b.dataset.unit, xfrom: '', xto: '' })));
      act(root, 'xlsm', () => {
        const month = p.tab === 'month', y = +p.year || +today().slice(0, 4), mo = +p.month || +today().slice(5, 7), m = PW.stats.matrix({ year: y, month: month ? mo : 0, centerId: p.center });
        const head = ['구분'].concat(Array.from({ length: m.n }, (_, i) => i + 1 + (month ? '일' : '월'))), rows = [head];
        MTYPE_ORDER.forEach(t => rows.push([PW.MTYPE_NAME[t]].concat(m.ship[t]))); MCOST_ORDER.forEach(c => rows.push([PW.MCOST_NAME[c]].concat(m.cost[c])));
        ADM.download(`주문통계_${y}${month ? '-' + mo : ''}.csv`, rows);
      });
      act(root, 'xls', () => {
        const unit = ['day', 'month', 'year'].includes(p.xu) ? p.xu : 'day', d = PW.statDefaults(unit), from = p.xfrom || d.from, to = p.xto || d.to, r = PW.stats.orders({ from, to, unit, centerId: p.xcenter, methodId: p.xmethod, type: p.xtype });
        const rows = [['기간', '접수 건수', '출고 건수', '실무게(kg)', '적용무게(kg)', 'CBM(LCL)', '국제 배송비', '구매비용', '추가비용', '통관비용', '반품비용', '매출 합계']];
        r.rows.concat([r.total]).forEach(x => rows.push([x.key, x.recv, x.ship, x.realW, x.applyW, x.cbm, x.revBy.SHIP, x.revBy.BUY, x.revBy.EXTRA, x.revBy.CUSTOMS, x.revBy.RETURN, x.rev]));
        ADM.download(`기간별주문통계_${unit}_${from}_${to}.csv`, rows);
      });
    }
  });
  /* 아름에 없는 것(맨 아래): 기간·센터·운송방식별 접수·출고 건수, 무게, 매출 일/월/년 표 + 그래프 */
  function extraOrder(p) {
    const unit = ['day', 'month', 'year'].includes(p.xu) ? p.xu : 'day', d = PW.statDefaults(unit), from = p.xfrom || d.from, to = p.xto || d.to;
    const r = PW.stats.orders({ from, to, unit, centerId: p.xcenter, methodId: p.xmethod, type: p.xtype }), t = r.total;
    const UN = [['day', '일별'], ['month', '월별'], ['year', '년별']], lbl = k => (unit === 'day' ? k.slice(5) : k), zero = x => (!x.recv && !x.ship && !x.rev ? 'st-zero' : '');
    return `<h3 class="sec" style="margin-top:34px">기간별 주문 통계 (추가)</h3>
      <div class="tabs">${UN.map(u => `<button data-unit="${u[0]}" class="${u[0] === unit ? 'on' : ''}">${u[1]}</button>`).join('')}</div>
      <div class="search">${sf('시작일', sDate('xfrom', from))}${sf('종료일', sDate('xto', to))}${sf('센터', sSel('xcenter', p.xcenter, D().settings.centers.map(c => [c.id, c.name]), '= 전체'))}${sf('운송방식', sSel('xmethod', p.xmethod, Object.keys(PW.METHODS).map(k => [k, PW.METHODS[k].name]), '= 전체'))}${sf('신청구분', sSel('xtype', p.xtype, [['delivery', '배송대행'], ['buy', '구매대행']], '= 전체'))}<button class="btn fill js-search">검색</button><button class="btn green" data-act="xls">엑셀 내려받기</button></div>
      <div class="st-note">접수 건수는 접수일(임시저장 제외), 출고 건수·무게는 출고완료일, 매출은 결제일 기준 결제 금액입니다.</div>
      ${chart('접수·출고 건수', r.rows.map(x => lbl(x.key)), [{ name: '접수', color: '#9DB7E0', vals: r.rows.map(x => x.recv) }, { name: '출고', color: '#1677E8', vals: r.rows.map(x => x.ship) }], v => String(Math.round(v * 100) / 100), true)}
      ${chart('매출(결제 금액, ₩)', r.rows.map(x => lbl(x.key)), [{ name: '매출', color: '#14804A', vals: r.rows.map(x => x.rev) }], v => num(v))}
      <div class="tablewrap"><table class="list" id="xTable"><thead><tr><th>기간</th><th>접수 건수</th><th>출고 건수</th><th>실무게(kg)</th><th>적용무게(kg)</th><th>CBM(LCL)</th><th>매출(₩)</th></tr></thead><tbody>${
        r.rows.map(x => `<tr class="${zero(x)}"><td>${esc(x.key)}</td><td>${num(x.recv)}</td><td>${num(x.ship)}</td><td class="r">${kg(x.realW)}</td><td class="r">${kg(x.applyW)}</td><td class="r">${x.cbm}</td><td class="r">${num(x.rev)}</td></tr>`).join('')}
        <tr class="st-total"><td>합계</td><td>${num(t.recv)}</td><td>${num(t.ship)}</td><td class="r">${kg(t.realW)}</td><td class="r">${kg(t.applyW)}</td><td class="r">${t.cbm}</td><td class="r">${num(t.rev)}</td></tr></tbody></table></div>`;
  }

  /* ----- 회원별통계: 년별 / 월별 (아름) + 순위(추가) ----- */
  ADM.screen({
    id: 'stat/member', menu: '통계관리', sub: '회원별통계', order: 2,
    render(p) {
      const tab = p.tab === 'month' ? 'month' : p.tab === 'rank' ? 'rank' : 'year', y = +p.year || +today().slice(0, 4), mo = +p.month || +today().slice(5, 7);
      const tabs = `<div class="tabs"><button data-tab="" class="${tab === 'year' ? 'on' : ''}">년별 회원통계</button><button data-tab="month" class="${tab === 'month' ? 'on' : ''}">월별 회원통계</button><button data-tab="rank" class="${tab === 'rank' ? 'on' : ''}">회원 순위 (추가)</button></div>`;
      if (tab === 'rank') return tabs + rankHtml(p);
      const month = tab === 'month', unit = month ? '일' : '월';
      const top = `<div class="st-sel"><select data-auto="year">${yrOpts(y)}</select> 년 ${month ? `<select data-auto="month">${moOpts(mo)}</select> 월 ` : ''}<input data-s="q" data-auto-in value="${esc(p.q || '')}" placeholder="회원명" style="width:100px"> <button class="btn fill js-search">검색</button> <span class="note">${NOTE}</span></div>`;
      const mats = PW.stats.memberMatrix({ year: y, month: month ? mo : 0 }).filter(m => !p.q || m.member.name.includes(p.q) || m.member.loginId.includes(p.q));
      const pg = ADM.paginate(mats, p.page, 10), n = mats[0] ? mats[0].n : (month ? new Date(y, mo, 0).getDate() : 12);
      const nameTd = (m, rs) => `<td rowspan="${rs}" class="st-mname"><b>${esc(m.member.name)}</b><br><span class="muted">${esc(m.member.loginId)}</span></td>`;
      const t1 = `<table class="list st-small"><thead>${hdr(['회원명', '신청구분'], n, unit)}</thead><tbody>${pg.rows.map(m => MTYPE_ORDER.map((t, j) => `<tr>${j === 0 ? nameTd(m, 4) : ''}<td class="bold">${PW.MTYPE_NAME[t]}</td>${m.ship[t].map(cell0).join('')}</tr>`).join('')).join('') || `<tr><td colspan="${n + 2}" class="empty">회원이 없습니다</td></tr>`}</tbody></table>`;
      const t2 = `<table class="list st-small"><thead>${hdr(['회원명', '신청구분'], n, unit)}</thead><tbody>${pg.rows.map(m => MCOST_ORDER.map((c, j) => `<tr>${j === 0 ? nameTd(m, 6) : ''}<td class="bold">${PW.MCOST_NAME[c]}</td>${m.cost[c].map(cell0).join('')}</tr>`).join('')).join('')}</tbody></table>`;
      return `${tabs}${top}<div class="tablewrap">${t1}</div><h3 class="sec" style="margin-top:26px">- ${month ? '월별' : '년별'} 결제 비용</h3><div class="tablewrap">${t2}</div>${pg.html}<div class="btnrow right"><button class="btn green" data-act="xlsm">엑셀 내려받기</button></div>`;
    },
    after(p, root) {
      bindSearch(root);
      act(root, 'xlsm', () => {
        const month = p.tab === 'month', y = +p.year || +today().slice(0, 4), mo = +p.month || +today().slice(5, 7), rows = [];
        PW.stats.memberMatrix({ year: y, month: month ? mo : 0 }).filter(m => !p.q || m.member.name.includes(p.q) || m.member.loginId.includes(p.q)).forEach((m, k) => {
          if (!k) rows.push(['회원명', '아이디', '구분'].concat(Array.from({ length: m.n }, (_, i) => i + 1 + (month ? '일' : '월'))));
          MTYPE_ORDER.forEach(t => rows.push([m.member.name, m.member.loginId, PW.MTYPE_NAME[t]].concat(m.ship[t]))); MCOST_ORDER.forEach(c => rows.push([m.member.name, m.member.loginId, PW.MCOST_NAME[c]].concat(m.cost[c])));
        });
        ADM.download(`회원별통계_${y}${month ? '-' + mo : ''}.csv`, rows);
      });
      act(root, 'xls', () => {
        const rows = [['순위', '회원이름', '사서함', '아이디', '접수 건수', '출고 건수', '출고 무게(kg)', '결제 금액', '예치금 잔액']];
        rankRows(p).forEach(r => rows.push([r.rank, r.name, r.box, r.loginId, r.recv, r.ship, r.weight, r.paid, r.balance])); ADM.download('회원순위.csv', rows);
      });
    }
  });
  function rankRows(p) {
    const sort = p.sort || 'paid', rows = PW.stats.members({ from: p.from || '', to: p.to || '' }).filter(r => !p.q || r.name.includes(p.q) || r.box.toUpperCase().includes(p.q.toUpperCase()));
    rows.sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : b[sort] - a[sort] || b.paid - a.paid)); rows.forEach((r, i) => (r.rank = i + 1)); return rows;
  }
  function rankHtml(p) {
    const rows = rankRows(p), sort = p.sort || 'paid', T = rows.reduce((a, r) => ({ recv: a.recv + r.recv, ship: a.ship + r.ship, weight: a.weight + r.weight, paid: a.paid + r.paid, balance: a.balance + r.balance }), { recv: 0, ship: 0, weight: 0, paid: 0, balance: 0 });
    return `<div class="st-note">접수 건수는 접수일, 출고 건수는 출고완료일, 결제 금액은 결제일 기준입니다. 예치금 잔액은 지금 값입니다. 기간을 비우면 전체 기간입니다.</div>
      ${chart('회원별 결제 금액(₩)', rows.slice(0, 20).map(r => (r.name.length > 6 ? r.name.slice(0, 6) + '…' : r.name)), [{ name: '결제 금액', color: '#1677E8', vals: rows.slice(0, 20).map(r => r.paid) }], v => num(v))}
      <div class="search">${sf('시작일', sDate('from', p.from))}${sf('종료일', sDate('to', p.to))}${sf('회원이름·사서함', sIn('q', p.q))}${sf('정렬', sSel('sort', sort, [['paid', '결제 금액'], ['ship', '출고 건수'], ['recv', '접수 건수'], ['balance', '예치금 잔액'], ['name', '이름']]))}<button class="btn fill js-search">검색</button><button class="btn green" data-act="xls">엑셀 내려받기</button></div>
      <div class="tablewrap"><table class="list"><thead><tr><th>순위</th><th>회원이름</th><th>사서함</th><th>아이디</th><th>접수 건수</th><th>출고 건수</th><th>출고 무게(kg)</th><th>결제 금액(₩)</th><th>예치금 잔액(₩)</th></tr></thead><tbody>${
        rows.map(r => `<tr><td class="st-rank">${r.rank}</td><td class="bold">${esc(r.name)}</td><td>${esc(r.box)}</td><td>${esc(r.loginId)}</td><td>${r.recv}</td><td>${r.ship}</td><td class="r">${kg(r.weight)}</td><td class="r">${num(r.paid)}</td><td class="r">${num(r.balance)}</td></tr>`).join('') || '<tr><td colspan="9" class="empty">회원이 없습니다</td></tr>'}
        <tr class="st-total"><td colspan="4">합계</td><td>${T.recv}</td><td>${T.ship}</td><td class="r">${kg(T.weight)}</td><td class="r">${num(T.paid)}</td><td class="r">${num(T.balance)}</td></tr></tbody></table></div>`;
  }

  /* ----- 작업자통계 ----- */
  const wid = n => (D().settings.workerIds || {})[n] || n;
  ADM.screen({
    id: 'stat/worker', menu: '통계관리', sub: '작업자통계', order: 3,
    render(p) {
      const from = p.from || today(), to = p.to || today(), sort = p.sort || 'T', rev = from > to;
      const rows = PW.stats.workers({ from, to }).filter(r => (!p.q || r.worker.includes(p.q)) && (!p.wid || wid(r.worker).toLowerCase().includes(p.wid.toLowerCase()))).sort((a, b) => (sort === 'P' ? b.pack - a.pack : b.inbound - a.inbound) || a.worker.localeCompare(b.worker));
      const span = rows[0] ? rows[0].span : 1, avg = n => { const v = Math.round((n / span) * 100) / 100; return v; };
      return `<div class="search">${sRange('일자', 'from', from, 'to', to)}${sf('정렬방식', sSel('sort', sort, [['T', '실사건수'], ['P', '포장건수']]))}${sf('작업자 이름', sIn('q', p.q))}${sf('작업자 아이디', sIn('wid', p.wid))}<button class="btn fill js-search">검색</button><button class="btn green" data-act="xls">엑셀 내려받기</button></div>${rev ? '<p class="note" style="color:#b00">시작일이 종료일보다 늦습니다. 날짜를 확인해 주십시오.</p>' : ''}
      <div class="tablewrap"><table class="list"><thead><tr><th>작업자이름</th><th>실사건수</th><th>실사평균</th><th>포장건수</th><th>포장평균</th><th>출고건수</th><th>합계</th></tr></thead><tbody>${
        rows.map(r => `<tr><td><b>${esc(r.worker)}</b> (${esc(wid(r.worker))})</td><td class="bold">${r.inbound}</td><td class="bold">${avg(r.inbound)}</td><td class="bold">${r.pack}</td><td class="bold">${avg(r.pack)}</td><td class="bold">${r.out}</td><td class="bold">${r.total}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">작업자가 없습니다</td></tr>'}</tbody></table></div>
      <p class="note">실사건수 = 입고스캔(입고 기록), 포장건수 = "포장준비중"으로 넘긴 주문, 출고건수 = "출고대기"로 넘긴 주문입니다. 평균은 기간(${span}일) 하루 평균입니다.</p>`;
    },
    after(p, root) {
      bindSearch(root);
      act(root, 'xls', () => {
        const from = p.from || today(), to = p.to || today(), rows = [['작업자이름', '작업자 아이디', '실사건수', '실사평균', '포장건수', '포장평균', '출고건수', '합계']];
        PW.stats.workers({ from, to }).filter(r => (!p.q || r.worker.includes(p.q)) && (!p.wid || wid(r.worker).toLowerCase().includes(p.wid.toLowerCase()))).forEach(r => rows.push([r.worker, wid(r.worker), r.inbound, Math.round((r.inbound / r.span) * 100) / 100, r.pack, Math.round((r.pack / r.span) * 100) / 100, r.out, r.total]));
        ADM.download(`작업자통계_${from}_${to}.csv`, rows);
      });
    }
  });

  /* ----- 작업자로그 ----- */
  ADM.screen({
    id: 'stat/workerlog', menu: '통계관리', sub: '작업자로그', order: 4,
    render(p) {
      const N = PW.norm, size = sizeOf(p), list = logRows(p), pg = ADM.paginate(list, p.page, size);
      return `<div class="search">${sPage(p)}${sf('트래킹번호', sIn('trk', p.trk))}${sf('운송장번호', sIn('kr', p.kr))}${sf('주문번호', sIn('oid', p.oid))}${sf('회원이름', sIn('mem', p.mem))}${sf('수취인이름', sIn('rcv', p.rcv))}${sf('사서함번호', sIn('box', p.box))}${sf('작업자이름', sIn('worker', p.worker))}${sf('작업자아이디', sIn('wid', p.wid))}<button class="btn fill js-search">검색</button>${sRange('포장일자', 'from', p.from, 'to', p.to)}<button class="btn green" data-act="xls">엑셀 내려받기</button></div>
      <div class="tablewrap"><table class="list"><thead><tr><th>No</th><th>주문번호</th><th>회원이름/사서함</th><th>수취인이름</th><th>운송장번호</th><th>포장일시</th><th>작업자이름</th><th>출고일자</th><th>-</th></tr></thead><tbody>${
        pg.rows.map((r, i) => `<tr><td>${rowNo(i, list.length, pg.page, size)}</td><td class="bold"><a href="#/order/view?id=${encodeURIComponent(r.orderId)}">${esc(r.orderId)}</a></td><td><b class="blue">${esc(r.memberName)} (${esc(r.box)})</b></td><td>${esc(r.receiver)}</td><td class="bold blue mono">${esc(r.krTracking)}</td><td class="muted">${esc(r.packedAt)}</td><td><b>${esc(r.worker)}</b> (${esc(wid(r.worker))})</td><td class="muted">${esc((r.shippedAt || '').slice(0, 10))}</td><td></td></tr>`).join('') || '<tr><td colspan="9" class="empty">기록이 없습니다</td></tr>'}</tbody></table></div>${pg.html}`;
    },
    after(p, root) {
      bindSearch(root);
      act(root, 'xls', () => { const rows = [['주문번호', '회원이름', '사서함', '수취인이름', '운송장번호', '포장일시', '작업자이름', '작업자 아이디', '출고일자']]; logRows(p).forEach(r => rows.push([r.orderId, r.memberName, r.box, r.receiver, r.krTracking, r.packedAt, r.worker, wid(r.worker), (r.shippedAt || '').slice(0, 10)])); ADM.download('작업자로그.csv', rows); });
    }
  });
  function logRows(p) {
    const N = PW.norm;
    return PW.stats.workerLog({ from: p.from || '', to: p.to || '' }).filter(r => (!p.trk || r.trackings.some(t => N(t).includes(N(p.trk)))) && (!p.kr || N(r.krTracking).includes(N(p.kr))) && (!p.oid || N(r.orderId).includes(N(p.oid))) && (!p.mem || r.memberName.includes(p.mem)) && (!p.rcv || r.receiver.includes(p.rcv)) && (!p.box || N(r.box).includes(N(p.box))) && (!p.worker || r.worker.includes(p.worker)) && (!p.wid || wid(r.worker).toLowerCase().includes(p.wid.toLowerCase())));
  }
})();
