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
    const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = false;
    clearTimeout(ADM.toast._t); ADM.toast._t = setTimeout(() => (t.hidden = true), 2800);
  };
  /* PW 함수 결과({ok:false, why})를 받아 실패면 알리고 false */
  ADM.say = r => { if (r && r.ok === false) { ADM.toast(r.why, true); return false; } return true; };
  ADM.opts = (list, sel, first) => (first != null ? `<option value="">${esc(first)}</option>` : '') + list.map(x => { const v = Array.isArray(x) ? x[0] : x, n = Array.isArray(x) ? x[1] : x; return `<option value="${esc(v)}" ${String(v) === String(sel ?? '') ? 'selected' : ''}>${esc(n)}</option>`; }).join('');
  /* 쪽 나누기: rows 를 size 씩. 돌려줌 {rows, html} — html 안의 [data-page] 는 틀이 묶어 준다(params.page) */
  ADM.paginate = function (rows, page, size) {
    size = size || 20; const total = rows.length, pages = Math.max(1, Math.ceil(total / size)); page = Math.min(Math.max(1, +page || 1), pages);
    let nums = ''; for (let i = Math.max(1, page - 4); i <= Math.min(pages, page + 4); i++) nums += `<button data-page="${i}" class="${i === page ? 'on' : ''}">${i}</button>`;
    return { rows: rows.slice((page - 1) * size, page * size), page, pages, total,
      html: `<div class="pager"><button data-page="${page - 1}" ${page <= 1 ? 'disabled' : ''}>‹</button>${nums}<button data-page="${page + 1}" ${page >= pages ? 'disabled' : ''}>›</button><span class="pager__n">total count ${total} / page ${page} / total ${pages}</span></div>` };
  };
  /* 엑셀로 내려받기(쉼표 파일, 엑셀에서 바로 열림). rows = [[칸,…],…] 첫 줄이 머리글 */
  ADM.download = function (name, rows) {
    const csv = '﻿' + rows.map(r => r.map(c => { c = String(c ?? ''); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    ADM.lastDownload = { name, rows };
  };
  /* 엑셀에서 복사해 붙인 글 → [[칸,…],…] */
  ADM.parsePaste = text => String(text || '').split(/\r?\n/).map(l => l.split(/\t|,/).map(s => s.trim())).filter(r => r.some(Boolean));

  /* ---------- 팝업(모달) — 아름의 새 창 팝업 자리. 겹쳐 열 수 있음 ---------- */
  const stack = [];
  ADM.modal = function (title, html, opt) {
    opt = opt || {};
    const el = document.createElement('div'); el.className = 'modal';
    el.innerHTML = `<div class="modal__bg"></div><div class="modal__box" style="width:${opt.width || 900}px" role="dialog" aria-modal="true"><div class="modal__head"><h3>${esc(title)}</h3><button class="modal__x" aria-label="닫기">×</button></div><div class="modal__body">${html}</div></div>`;
    document.body.appendChild(el); stack.push({ el, opt });
    const close = () => ADM.closeModal(el);
    $('.modal__x', el).onclick = close; $('.modal__bg', el).onclick = close;
    $$('[data-close]', el).forEach(b => (b.onclick = close));
    return $('.modal__body', el);
  };
  ADM.closeModal = function (el) {
    const i = el ? stack.findIndex(s => s.el === el || s.el.contains(el)) : stack.length - 1; if (i < 0) return;
    const s = stack.splice(i, 1)[0]; s.el.remove(); if (s.opt.onClose) s.opt.onClose();
  };
  ADM.modalOpen = () => stack.length > 0;
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && stack.length) ADM.closeModal(); });

  /* ---------- 메뉴·화면 등록 ---------- */
  ADM.MENUS = ['대행종합관리', '미니몰', '회원관리', '게시판관리', '홈페이지관리', '쿠폰관리', 'SMS관리', '환경설정', '랙관리', '통계관리', '개발관리'];
  const ICON = { '대행종합관리': '▣', '미니몰': '🛍', '회원관리': '👤', '게시판관리': '☰', '홈페이지관리': '🖥', '쿠폰관리': '🏷', 'SMS관리': '✉', '환경설정': '⚙', '랙관리': '▤', '통계관리': '◔', '개발관리': '🛠' };
  ADM.screens = {};
  /* def: {id:'order/all', menu:'대행종합관리', sub:'주문전체', order:1, hidden:false, render(params)→html, after(params, root)} */
  ADM.screen = function (def) { ADM.screens[def.id] = def; };
  ADM.pop = {};   // 팝업 함수 모음: ADM.pop.charge(orderId) 처럼 다른 파일에서 부름
  /* 화면 파일 전용 꾸밈: admin/css/<name>.css */
  ADM.css = function (name) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/' + name + '.css?v=11300858'; document.head.appendChild(l); };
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
    ADM.cur = id;
    const scr = ADM.screens[id], subs = ADM.subs(scr.menu);
    $('#gnb').innerHTML = ADM.MENUS.filter(m => ADM.subs(m).length).map(m => `<a href="#/${ADM.subs(m)[0].id}" class="${m === scr.menu ? 'on' : ''}"><i>${ICON[m] || ''}</i>${esc(m)}</a>`).join('');
    $('#snb').innerHTML = subs.map(s => `<a href="#/${s.id}" class="${s.id === id || (scr.hidden && s.sub === scr.sub) ? 'on' : ''}">${esc(s.sub)}</a>`).join('');
    $('#crumb').textContent = scr.menu + ' > ' + scr.sub;
    $('#title').textContent = scr.title || scr.sub;
    const view = $('#view'), y = ADM._keepScroll ? window.scrollY : 0; ADM._keepScroll = false;
    const fr = $('#fresh'); if (fr) fr.hidden = true;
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
    $('#who').innerHTML = `<b>${esc(ADM.ME)}</b> 관리자님 접속중`;
    $('#topcounts').innerHTML = ADM.topCounts.map(c => { let n = 0; try { n = c.count(); } catch (e) { n = 0; } return `<a href="${c.href}">${esc(c.label)} : <b>${ADM.num(n)}</b> ${esc(c.unit || '개')}</a>`; }).join('');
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
      stack.forEach(s => {
        if (s.el.querySelector('.modal__stale')) return;
        const body = s.el.querySelector('.modal__body'), n = document.createElement('div');
        n.className = 'modal__stale'; n.textContent = '다른 화면에서 자료가 바뀌었습니다. 이 창을 닫고 다시 열어 주십시오.';
        body.insertBefore(n, body.firstChild);
        s.el.querySelectorAll('.modal__body button:not([data-close]), .modal__body input[type=submit]').forEach(x => (x.disabled = true));
        s.el.querySelectorAll('.modal__body form').forEach(f => f.addEventListener('submit', e => { e.preventDefault(); e.stopImmediatePropagation(); }, true));
      });
      const a = document.activeElement, typing = a && $('#view').contains(a) && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !/^(checkbox|radio|button|submit)$/.test(a.type || '') && a.value !== (a.defaultValue || '');
      if (typing || stack.length) { $('#fresh').hidden = false; return; }
      ADM.refresh();
    });
    $('#freshGo').onclick = () => { $('#fresh').hidden = true; ADM.refresh(); };
    $('#navToggle').onclick = () => document.body.classList.toggle('nav-hide');
    $('#logout').onclick = e => { e.preventDefault(); ADM.toast('목업에서는 로그아웃이 없습니다'); };
    $('#myinfo').onclick = e => { e.preventDefault(); const n = prompt('관리자 이름(기록에 남는 이름)', ADM.ME); if (n) { ADM.ME = n.trim(); localStorage.setItem('pw_admin_name', ADM.ME); ADM.topbar(); } };
    ADM.render();
  };
})();
