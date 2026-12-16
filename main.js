// 모바일 메뉴
const menuBtn = document.querySelector('.menu');
const mnav = document.getElementById('mnav');
function setMenu(open) {
  menuBtn.setAttribute('aria-expanded', String(open));
  mnav.hidden = !open;
  menuBtn.querySelector('i').className = open ? 'ph ph-x' : 'ph ph-list';
  /* 홈의 투명한 머리 줄은 메뉴를 펼치면 흰 바탕으로(펼친 메뉴 글자가 사진에 묻히지 않게) */
  const top = document.querySelector('.home .top'); if (top) top.classList.toggle('is-clear', !open && window.scrollY < 30);
}
menuBtn.addEventListener('click', () => setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'));
mnav.addEventListener('click', e => { if (e.target.tagName === 'A') setMenu(false); });

// 견적 받기 (서버 연결 전: 화면 확인만)
const form = document.querySelector('.qform');
const msg = form.querySelector('.qform__msg');
const ERR = { item: '상품 링크나 상품명을 적어 주세요.', qty: '수량을 숫자로 적어 주세요.', tel: '연락받을 전화번호를 적어 주세요.' };
form.addEventListener('submit', e => {
  e.preventDefault();
  let firstBad = null;
  form.querySelectorAll('.err').forEach(n => n.remove());
  for (const [name, text] of Object.entries(ERR)) {
    const input = form.querySelector('[name="' + name + '"]');   // form.elements.item 은 브라우저 내장 함수라 칸을 직접 찾는다
    const bad = !input.value.trim() || (name === 'qty' && !/^\d+$/.test(input.value.trim()));
    input.setAttribute('aria-invalid', String(bad));
    if (bad) {
      const p = document.createElement('p');
      p.className = 'err'; p.id = 'err-' + name; p.textContent = text;
      input.setAttribute('aria-describedby', p.id);
      input.after(p);
      firstBad ??= input;
    } else input.removeAttribute('aria-describedby');
  }
  if (firstBad) { msg.textContent = ''; firstBad.focus(); return; }
  msg.textContent = '견적 요청을 받았습니다. 영업일 하루 안에 연락드립니다.';
  form.reset();
});

// 색 시안 고르기 (?theme=sky 처럼 주소로도 지정)
const root = document.documentElement;
const btns = document.querySelectorAll('.themes button');
/* 로그인·공지 칸 시안 미리보기 (?card=3 밝은 서리 유리). 주소에 없으면 기본(어두운 유리) */
const CARD = (new URLSearchParams(location.search).get('card') || '').replace(/[^0-9]/g, '');
if (CARD) root.dataset.card = CARD;
function setTheme(t) {
  root.dataset.theme = t;
  btns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === t)));
}
btns.forEach(b => b.addEventListener('click', () => setTheme(b.dataset.t)));
/* 사이트는 늘 기본(파랑). 예전 시안 주소(?theme=red 등)로 들어와도 기본으로 보이고 주소에서 뺌 */
setTheme('sky');
if (/[?&]theme=/.test(location.search)) { const q = new URLSearchParams(location.search); q.delete('theme'); history.replaceState(null, '', (q.toString() ? '?' + q : location.pathname) + location.hash); }

// 펼침 메뉴: 아래 메뉴를 누르면 닫힘
document.querySelectorAll('.nav__item').forEach(it => {
  it.addEventListener('click', e => { if (e.target.closest('.nav__sub a')) { it.classList.add('is-shut'); document.activeElement && document.activeElement.blur(); } });
  it.addEventListener('mouseleave', () => it.classList.remove('is-shut'));
});

/* ===== 관리자가 올린 사이트 내용 (store.js 의 PW 에서 읽음) ===== */
(function () {
  'use strict';
  if (typeof PW === 'undefined') return;
  const $ = id => document.getElementById(id);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const S = () => PW.db.settings;
  const DAY = ['일', '월', '화', '수', '목', '금', '토'];
  const head = (title, more) => '<div class="lv-head"><h2>' + title + '</h2>' + (more ? '<a href="' + more + '">더 보기</a>' : '') + '</div>';
  const show = (el, html) => { el.innerHTML = html; el.hidden = !html; };
  const img = u => PW.safeUrl(u, 'img') || PW.safeUrl(u, 'rel');
  let slide = 0, timer = null;

  /* 롤링 배너 */
  function banners() {
    const el = $('lvBanner'), list = PW.activeBanners();
    clearInterval(timer);
    if (!list.length) { show(el, ''); return; }
    if (slide >= list.length) slide = 0;
    el.innerHTML = '<div class="lv-slides">' + list.map((b, i) => {
      const url = PW.safeUrl(b.url, 'rel'), im = img(b.img);
      const inner = im ? '<img src="' + esc(im) + '" alt="' + esc(b.title || '') + '">' : '<span class="lv-slide__txt">' + esc(b.title || '') + '</span>';
      const attrs = ' class="lv-slide' + (im ? '' : ' lv-slide--txt') + '" data-i="' + i + '"' + (i === slide ? '' : ' hidden');
      return url ? '<a' + attrs + ' href="' + esc(url) + '"' + (b.target === 'blank' ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + inner + '</a>' : '<div' + attrs + '>' + inner + '</div>';
    }).join('') + '</div>' + (list.length > 1 ? '<button type="button" class="lv-arrow lv-arrow--l" aria-label="이전"><i class="ph ph-caret-left"></i></button><button type="button" class="lv-arrow lv-arrow--r" aria-label="다음"><i class="ph ph-caret-right"></i></button><div class="lv-dots">' + list.map((_, i) => '<button type="button" data-d="' + i + '" aria-label="' + (i + 1) + '번 배너"' + (i === slide ? ' aria-current="true"' : '') + '></button>').join('') + '</div>' : '');
    el.hidden = false;
    const go = n => { slide = (n + list.length) % list.length; el.querySelectorAll('.lv-slide').forEach(s => { s.hidden = +s.dataset.i !== slide; }); el.querySelectorAll('.lv-dots button').forEach(d => d.toggleAttribute('aria-current', +d.dataset.d === slide)); };
    const l = el.querySelector('.lv-arrow--l'), r = el.querySelector('.lv-arrow--r');
    if (l) { l.onclick = () => go(slide - 1); r.onclick = () => go(slide + 1); el.querySelectorAll('.lv-dots button').forEach(d => { d.onclick = () => go(+d.dataset.d); }); timer = setInterval(() => { if (!el.matches(':hover')) go(slide + 1); }, 5000); }
  }

  /* 한줄 공지: 가장 최근 공지 1건 */
  function notice() {
    const list = PW.publicPosts('notice', { member: PW.me() }).slice().sort((a, b) => String(b.created).localeCompare(String(a.created)));
    const el = $('lvNotice');
    if (!list.length) { show(el, ''); return; }
    el.innerHTML = '<b>한줄 공지</b><span>' + esc(list[0].title) + '</span><i class="ph ph-plus" aria-hidden="true"></i>'; el.hidden = false;
  }

  /* 출항 스케줄: 오늘부터 7일, 요일 맞고 마감이 아니면 O */
  function sail() {
    const el = $('lvSail'), centers = S().centers.filter(c => c.use !== false), rows = (S().schedule || []).filter(s => centers.some(c => c.id === s.centerId));
    if (!rows.length) { show(el, ''); return; }
    const days = [...Array(7)].map((_, i) => PW.dateAdd(PW.today(), i));
    show(el, head('출항 스케줄') + '<div class="lv-scroll"><table class="lv-table"><thead><tr><th>운송방식</th>' + days.map((d, i) => '<th>' + DAY[new Date(d.replace(/-/g, '/')).getDay()] + '<small>' + (i ? d.slice(5).replace('-', '/') : '오늘') + '</small></th>').join('') + '</tr></thead><tbody>' +
      rows.map(s => '<tr><th scope="row"' + (s.memo ? ' title="' + esc(s.memo) + '"' : '') + '>' + esc((PW.center(s.centerId) || {}).name || '') + ' / ' + esc((PW.METHODS[s.methodId] || {}).name || s.methodId) + '</th>' + days.map(d => PW.sails(s, d) ? '<td class="on">O</td>' : '<td>X</td>').join('') + '</tr>').join('') + '</tbody></table></div>');
  }

  /* 추천상품: MD Choice, Hot Deal */
  function recoms() {
    [['MD', 'lvMd', 'MD Choice'], ['HOT', 'lvHot', '핫딜 Hot Deal']].forEach(([k, id, name]) => {
      const list = PW.activeRecoms(k), el = $(id);
      if (!list.length) { show(el, ''); return; }
      show(el, head(name) + '<div class="lv-cards">' + list.map(r => {
        const m = r.mallId && PW.mallItem ? PW.mallItem(r.mallId) : null, href = m ? 'mall.html?id=' + encodeURIComponent(m.id) : r.safeUrl || 'mall.html', ext = !m && r.safeUrl, im = img(r.img);
        return '<a class="lv-card" href="' + esc(href) + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : '') + '><span class="lv-card__img">' + (im ? '<img src="' + esc(im) + '" alt="" loading="lazy" onerror="this.remove()">' : '<i class="ph ph-image" aria-hidden="true"></i>') + '</span><span class="lv-card__t">' + esc(r.title) + '</span>' +
          (+r.price > 0 ? '<b>¥ ' + (+r.price).toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</b>' : '') + '</a>';
      }).join('') + '</div>');
    });
  }

  /* 이용후기 최신 3건 */
  function reviews() {
    const el = $('lvReview'), b = PW.siteFind('boards', 'review');
    if (!b || b.use === false) { show(el, ''); return; }
    const list = PW.publicPosts('review', { member: PW.me() }).slice(0, 3);
    show(el, head('이용후기', 'review.html') + (list.length ? '<ul class="lv-rv">' + list.map(p => '<li><a href="review.html"><b>' + esc(p.title) + '</b><small>' + esc(String(p.created).slice(0, 10)) + '</small></a></li>').join('') + '</ul>' : '<p class="lv-note">' + (PW.boardAccess('review', PW.me()).canView ? '아직 후기가 없습니다.' : '회원에게 공개된 게시판입니다. <a href="login.html?next=review.html">로그인</a>') + '</p>'));
  }

  /* 오늘 환율: 구매대행(적용)환율, 고시(관세청)환율이 있으면 함께 */
  function fx() {
    const el = $('lvFx'), r = +(S().fx || {}).CNY;
    if (!(r > 0)) { show(el, ''); return; }
    const c = PW.fxCustomsNow ? PW.fxCustomsNow('CNY') : 0, f = n => '₩ ' + (Math.round(n * 100) / 100).toLocaleString('ko-KR', { minimumFractionDigits: 2 });
    show(el, '<div class="lv-head"><h2>중국 CNY 1위안</h2></div><div class="lv-fx">' + (c > 0 ? '<div><span>고시환율</span><b>' + f(c) + '</b></div>' : '') + '<div><span>적용환율</span><b>' + f(r) + '</b></div></div>');
  }

  /* 고객센터: 전화·운영시간·계좌 중 있는 것만 */
  function cs() {
    const el = $('lvCs'), co = Object.assign({}, S().company || {}), tel = co.csTel || co.tel;
    if (PW.bankFake && PW.bankFake(co.bank)) co.bank = '';   // 자리표시 계좌는 보이지 않음
    if (!tel && !co.csHours && !co.bank) { show(el, ''); return; }
    show(el, '<div class="lv-head"><h2>고객센터</h2></div><div class="lv-cs">' + (tel ? '<a class="lv-cs__tel" href="tel:' + esc(String(tel).replace(/[^0-9+]/g, '')) + '">' + esc(tel) + '</a>' : '') + (co.csHours ? '<p>' + esc(co.csHours) + '</p>' : '') + (co.csKakao ? '<p>카카오톡 ' + esc(co.csKakao) + '</p>' : '') + (co.bank ? '<p>' + esc(co.bank) + '</p>' : '') + '</div>');
  }

  /* 바닥 글: 회사 정보가 설정돼 있으면 그것을 */
  function foot() {
    const co = S().company || {}, rows = [['상호', co.name || '주식회사 포스트윙'], ['대표자', co.ceo || '김지은'], ['사업자등록번호', co.bizNo || '416-88-03059'], ['주소', co.addr || '경기도 김포시']];
    if (co.ecomNo) rows.splice(3, 0, ['통신판매업 신고번호', co.ecomNo]);   // 12/16 대표: 번호가 나오기 전에는 줄을 숨김
    if (co.tel || co.csTel) rows.push(['전화', co.csTel || co.tel]);
    if (co.email) rows.push(['이메일', co.email]);   // 12/16: 다른 화면 바닥과 같게
    $('homeBiz').innerHTML = rows.map(r => '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>').join('');
    const old = document.querySelector('.foot__copy'), h = String(PW.pageHtml('footer') || '').trim();
    if (old) old.remove();
    if (h) document.querySelector('.foot__credit').insertAdjacentHTML('beforebegin', '<div class="foot__copy">' + h + '</div>');
  }

  /* 팝업: 위치·크기·가운데 · 오늘 하루 열지 않음 */
  function popups() {
    document.querySelectorAll('.pw-pop').forEach(n => n.remove());
    const t = PW.today();
    /* 팝업 모양: 위 파랑 머리(제목 크게) · 본문 · 링크가 있으면 큰 단추 · 오늘 하루 열지 않음/닫기. 머리를 끌어 옮길 수 있음 */
    PW.activePopups().forEach((p, i) => {
      let hid = ''; try { hid = localStorage.getItem('pw_pop_' + p.id) || ''; } catch (e) { /* 저장소 막힘 */ }
      if (hid === t) return;
      const w = Math.min(+p.w || 420, innerWidth - 16), big = innerWidth < 700;
      const left = (p.center || big) ? Math.max(8, (innerWidth - w) / 2 + i * 14) : (+p.x || 0), top = (p.center || big) ? Math.max(8, 110 + i * 14) : (+p.y || 0);
      const el = document.createElement('div');
      el.className = 'pw-pop pp pp--C'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', p.title || '팝업');
      el.style.cssText = 'width:' + w + 'px;left:' + left + 'px;top:' + top + 'px;z-index:' + (60 + i);
      const link = p.link && PW.safeUrl ? (PW.safeUrl(p.link, 'rel') || PW.safeUrl(p.link)) : '';
      el.innerHTML = '<div class="pp__in"><div class="pp__head" title="끌어서 옮길 수 있습니다"><small>포스트윙</small><b>' + esc(p.title || '안내') + '</b></div>' +
        '<div class="pw-pop__body" style="max-height:' + (+p.h || 600) + 'px;overflow:auto">' + PW.safeHtml(p.body || '') + '</div>' +
        (link ? '<a class="pp__cta" href="' + esc(link) + '">' + esc(p.linkText || '자세히 보기') + '</a>' : '') +
        '<div class="pw-pop__foot">' + (p.hideToday ? '<button type="button" data-today>오늘 하루 열지 않음</button>' : '<span></span>') + '<button type="button" data-x>닫기</button></div></div>' +
        '<button type="button" class="pp__x" aria-label="닫기">&times;</button>';
      el.querySelectorAll('[data-x],.pp__x').forEach(b => { b.onclick = () => el.remove(); });
      const bt = el.querySelector('[data-today]'); if (bt) bt.onclick = () => { try { localStorage.setItem('pw_pop_' + p.id, t); } catch (e) { /* 저장소 막힘 */ } el.remove(); };
      /* 끌어 옮기기: 머리(파랑 부분)를 잡고 움직임. 화면 밖으로는 못 나감 */
      const hd = el.querySelector('.pp__head');
      hd.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        const r = el.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        hd.setPointerCapture(e.pointerId); el.classList.add('is-drag');
        const mv = ev => { el.style.left = Math.min(Math.max(0, ev.clientX - dx), innerWidth - 60) + 'px'; el.style.top = Math.min(Math.max(0, ev.clientY - dy), innerHeight - 40) + 'px'; };
        const up = () => { el.classList.remove('is-drag'); hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', up); };
        hd.addEventListener('pointermove', mv); hd.addEventListener('pointerup', up);
      });
      document.body.appendChild(el);
    });
  }

  /* 회원 칸: 로그인 전에는 로그인 칸, 로그인하면 내 정보(예치금 · 사서함 · 문의 · 노데이터 · 미결제) */
  let myKey = null;
  function mybox() {
    const el = $('mybox'); if (!el) return;
    const me = PW.me(), top = $('topLogin');
    if (top) { top.textContent = me ? '로그아웃' : '로그인'; top.href = me ? '#' : 'login.html'; top.onclick = me ? (e => { e.preventDefault(); PW.logout(); all(); const n = document.getElementById('ndPop'); if (n) n.remove(); }) : null; }
    /* 로그인 칸 아래: 공지사항 최근 4건(고정 공지 먼저). 누르면 고객센터 공지에서 그 글이 펼쳐짐 */
    const nts = PW.publicPosts('notice', { member: me }).slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(b.created).localeCompare(String(a.created))).slice(0, 4);
    /* 새 글: 가장 최근에 올린 공지 1건이 7일 안이면 제목을 버건디 빨강으로. 앞에 「신규」 상자 */
    const newest = nts.reduce((m, p) => (!m || String(p.created) > String(m.created) ? p : m), null);
    const isNew = p => p === newest && String(p.created).slice(0, 10) >= PW.dateAdd(PW.today(), -7);
    /* 공지 상자: 배경 있는 버전(12/7 대표 결정). 배경 없이 글씨만 보려면 class 에 is-plain 을 더함(styles.css 규칙은 남겨 둠) */
    const go = '<section class="mybox__nt" aria-labelledby="mbNtH"><div class="mybox__nth"><h2 id="mbNtH">공지사항</h2><a href="help.html#notice" aria-label="공지사항 전체 보기">전체 보기<i class="ph ph-caret-right" aria-hidden="true"></i></a></div>' +
      (nts.length ? '<ul>' + nts.map((p, i) => '<li><a' + (isNew(p) ? ' class="is-new"' : '') + ' href="help.html#notice-' + encodeURIComponent(p.id || '') + '"><span class="mybox__ntt">' + (isNew(p) ? '<b class="mybox__pin">' + esc(p.cls || '신규') + '</b>' : '') + esc(p.title) + '</span>' +
        '<small>' + esc(String(p.created).slice(5, 10).replace('-', '/')) + '</small></a></li>').join('') + '</ul>'
        : '<p class="mybox__nte">등록된 공지가 없습니다.</p>') + '</section>';
    const ntKey = nts.map(p => p.id + p.title + (p.cls || '')).join('|');
    if (!me) {
      if (myKey === 'out' + ntKey) return; myKey = 'out' + ntKey;
      el.innerHTML = '<form class="mybox__card" id="mbForm" novalidate><h2 class="mybox__h">로그인</h2>' +
        '<input id="mbId" autocomplete="username" placeholder="아이디" aria-label="아이디">' +
        '<input id="mbPw" type="password" autocomplete="current-password" placeholder="비밀번호" aria-label="비밀번호">' +
        '<div class="mybox__row"><label class="mybox__save"><input type="checkbox" id="mbSave"> 아이디 저장</label>' +
        '<div class="mybox__links"><a href="join.html">회원가입</a><a href="find.html">아이디 · 비밀번호 찾기</a></div></div>' +
        '<p class="mybox__msg" id="mbMsg" role="alert" hidden></p>' +
        '<button class="btn" type="submit">로그인</button></form>' + go;
      /* 아이디 저장: 이 브라우저에만 아이디를 남겨 다음에 미리 채움 */
      const svId = localStorage.getItem('pw_saveid'); if (svId) { $('mbId').value = svId; $('mbSave').checked = true; }
      $('mbForm').addEventListener('submit', e => {
        e.preventDefault();
        const id = $('mbId').value.trim(), msg = $('mbMsg');
        const fail = t => { msg.textContent = t; msg.hidden = false; };
        if (!id) return fail('아이디를 입력해 주십시오.');
        if (!$('mbPw').value) return fail('비밀번호를 입력해 주십시오.');
        const f = PW.db.members.filter(x => x.loginId === id || x.id === id)[0];
        if (f && f.approved === false) return fail('승인되지 않은 계정입니다. 승인 뒤 다시 로그인해 주십시오.');
        if (f && f.left) return fail('탈퇴를 신청한 계정입니다. 고객센터로 문의해 주십시오.');
        if (f && PW.checkPassword && !PW.checkPassword(f.id, $('mbPw').value)) { $('mbPw').value = ''; return fail('아이디 또는 비번이 틀립니다.'); }
        const keep = $('mbSave').checked;
        if (!PW.login(id, $('mbPw').value)) return fail('아이디 또는 비번이 틀립니다.');
        if (keep) localStorage.setItem('pw_saveid', id); else localStorage.removeItem('pw_saveid');
        all(); popups(); ndPop();
      });
      return;
    }
    let due = 0; PW.myOrders(me.id).forEach(o => { due += PW.openCharges(o).length; });
    const ask = (me.inquiries || []).filter(q => !q.answer).length;
    const nd = (PW.db.nodata || []).filter(n => n.memberId === me.id && n.state === 'OPEN').length;
    const bal = Math.round(me.balance || 0).toLocaleString('ko-KR');
    let note = 0; try { note = (PW.myNotes ? PW.myNotes(me.id) : []).filter(n => !n.read).length; } catch (e) { note = 0; }   // 안 읽은 쪽지(직꾸)
    const key = [me.id, bal, ask, nd, due, note, ntKey].join('|');
    if (myKey === key) return; myKey = key;
    const st = (href, name, val, cls) => '<a class="mybox__st' + (cls ? ' ' + cls : '') + '" href="' + href + '"><span>' + name + '</span><b>' + val + '</b></a>';
    /* 윗줄 「이름(아이디)님 환영합니다」, 그 아래 사서함 줄 → 예치금(12/6 대표 시안) */
    el.innerHTML = '<div class="mybox__card"><div class="mybox__top">' +
      '<p class="mybox__hi">' + esc(me.name) + (me.loginId ? '(' + esc(me.loginId) + ')' : '') + '님 환영합니다</p></div>' +
      '<div class="mybox__grid">' + st('address.html', '사서함', esc(me.box || '-'), 'is-wide') + st('deposit.html', '예치금', '₩' + bal, 'is-wide') + st('note.html', '쪽지', note + '건', note ? 'is-due' : '') + st('help.html#inquiry', '주문문의', ask + '건') +
      st('nodata.html', '노데이터', nd + '건') + st('pay.html', '미결제', due + '건', due ? 'is-due' : '') + '</div>' +
      '<div class="mybox__two"><a class="btn btn--sm" href="mypage.html">마이페이지</a><button class="btn btn--ghost btn--sm" type="button" id="mbOut">로그아웃</button></div></div>' + go;
    $('mbOut').onclick = () => { PW.logout(); all(); const n = document.getElementById('ndPop'); if (n) n.remove(); };
  }

  function all() {
    const fns = [mybox, banners, notice, sail, recoms, reviews, fx, cs, foot];
    fns.forEach(f => { try { f(); } catch (e) { console.warn(f.name, e); } });
    $('live').hidden = !['lvBanner', 'lvNotice', 'lvSail', 'lvMd', 'lvHot', 'lvReview', 'lvFx', 'lvCs'].some(id => !$(id).hidden);
  }
  /* 첫 화면 큰 사진: 가로 끝까지 깔고 몇 초마다 넘긴다(점 · 화살표로도 넘김) */
  (function hero() {
    const bg = $('heroBg'), nav = $('heroNav'), ti = $('heroTitle'), le = $('heroLead'), box = $('hero');
    if (!bg || !nav || !ti || !le) return;
    /* [사진, 머리 꼬리표, 제목 줄들(앞에 * 가 붙은 줄은 강조색), 설명] */
    const SL = [
      ['img/port-ship.jpg', 'AI 스마트물류 : 물류에 날개를 달다', ['입고가 되기 전에', '*AI는 이미 통관 준비를 끝냅니다'], '중국 창고 입고부터 통관, B2B(쿠팡·네이버) 직출고까지 한 회사가 시스템으로 처리합니다.', '', '당일출고율 99.9% · 오배송률 0.01%', null, 'img/hero-ai.svg'],
      ['img/buy-card.jpg', '사업자 전폭 지원', ['구매대행', '결제 수수료 *0%'], '상품 주소만 알려 주시면 결제부터 대신합니다. 오픈을 기념해 결제 수수료를 받지 않습니다.', 'center top'],
      ['img/center-trucks.jpg', '보세창고 직출고', ['통관이 끝나는 순간', '*B2B센터(쿠팡·네이버)로', '바로 출발합니다'], '통관을 마친 화물을 쿠팡 로켓그로스·네이버 N배송 창고로 직접 넣습니다.', '', '', null, 'img/hero-b2b.svg']
    ];
    const GO = [['배송대행 신청', 'apply.html'], ['구매대행 신청', 'buy.html'], ['로켓그로스 신청', 'apply.html']];
    const line = w => { const k = w.indexOf('*'); return '<span>' + (k < 0 ? esc(w) : esc(w.slice(0, k)) + '<em>' + esc(w.slice(k + 1)) + '</em>') + '</span>'; };
    const tag = $('heroTag');
    let cur = 0, t = null;
    bg.innerHTML = SL.map((x, i) => '<i' + (i ? '' : ' class="is-on"') + ' style="background-image:url(' + x[0] + ')' + (x[4] ? ';background-position:' + x[4] + ';transform-origin:50% 0' : '') + '"></i>').join('') +
      SL.map((x, i) => x[7] ? '<b class="hero__fx" data-i="' + i + '" style="transform-origin:' + ['70% 40%', '25% 60%', '55% 75%'][i % 3] + '"><img src="' + x[7] + '" alt=""></b>' : '').join('');
    nav.innerHTML = '<button type="button" class="hero__arw" data-go="-1" aria-label="이전 사진"><i class="ph ph-caret-left" aria-hidden="true"></i></button>' +
      SL.map((x, i) => '<button type="button" class="hero__dot" data-i="' + i + '" aria-label="' + (i + 1) + '번 사진"' + (i ? '' : ' aria-current="true"') + '></button>').join('') +
      '<button type="button" class="hero__arw" data-go="1" aria-label="다음 사진"><i class="ph ph-caret-right" aria-hidden="true"></i></button>';
    const go = n => {
      cur = (n + SL.length) % SL.length;
      bg.querySelectorAll('i').forEach((el, i) => el.classList.toggle('is-on', i === cur));
      bg.querySelectorAll('.hero__fx').forEach(el => el.classList.toggle('is-on', +el.dataset.i === cur));
      nav.querySelectorAll('.hero__dot').forEach((d, i) => d.toggleAttribute('aria-current', i === cur));
      if (tag) tag.textContent = SL[cur][1];
      ti.innerHTML = SL[cur][2].map(line).join(' ');
      le.textContent = SL[cur][3];
      /* 큰 파란 단추: 장마다 그 장에 맞는 신청으로 */
      const gb = $('heroGo'); if (gb) { gb.textContent = GO[cur][0]; gb.href = GO[cur][1]; }
      /* 설명 아래 한 줄 수치(있는 장에서만) */
      let stEl = $('heroStat'); if (!stEl) { stEl = document.createElement('p'); stEl.id = 'heroStat'; stEl.className = 'hero__stat'; le.after(stEl); }
      stEl.textContent = SL[cur][5] || ''; stEl.hidden = !SL[cur][5];
      /* 받을 곳 이름표(있는 장에서만): 꼬리표 옆에 나란히 */
      let bd = $('heroBadges'); if (!bd) { bd = document.createElement('p'); bd.id = 'heroBadges'; bd.className = 'hero__badges'; stEl.after(bd); }
      bd.innerHTML = (SL[cur][6] || []).map(x => '<span>' + esc(x) + '</span>').join(''); bd.hidden = !(SL[cur][6] || []).length;
      /* 글이 줄마다 차례로 올라오게 다시 틀고, 켜진 점은 넘어갈 때까지 차오른다 */
      const cp = ti.parentNode; cp.classList.remove('is-swap'); void cp.offsetWidth; cp.classList.add('is-swap');
      ti.querySelectorAll('span').forEach((sp, i) => sp.style.setProperty('--d', (0.12 + i * 0.12) + 's'));
    };
    const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const GAP = 7000;   // 넘어가는 간격
    box.style.setProperty('--gap', GAP + 'ms');
    /* 마우스를 올려도 멈추지 않는다. 로그인 칸에 글을 쓰는 중이거나 다른 탭을 보고 있을 때만 쉰다 */
    const busy = () => document.hidden || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
    const play = () => { clearInterval(t); if (!still) t = setInterval(() => { if (!busy()) go(cur + 1); }, GAP); };
    nav.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; go(b.dataset.go ? cur + (+b.dataset.go) : +b.dataset.i); play(); });
    bg.firstChild.classList.remove('is-on'); bg.querySelectorAll('.hero__fx').forEach(el => el.classList.remove('is-on')); void bg.offsetWidth;   // 첫 장도 처음부터 다가오게
    go(0); play();
  })();

  /* 노데이터 알림 팝업: 로그인한 회원 앞으로 주문서 없이 들어온 물품이 있으면 띄운다.
     주소 끝에 #ndtest 를 붙이면 자료가 없어도 보기용 예시로 띄운다(시안 확인용) */
  function ndPop(force) {
    const old = document.getElementById('ndPop'); if (old) old.remove();
    const me = PW.me(); if (!me) return;
    const test = /ndtest/.test(location.hash + location.search);
    let rows = (PW.db.nodata || []).filter(n => n.memberId === me.id && n.state === 'OPEN').sort((a, b) => String(b.at).localeCompare(String(a.at)));
    if (!rows.length && test) rows = [{ at: '2026-12-01 10:20', tracking: '962851437' }, { at: '2026-11-28 15:02', tracking: '78879738589306' }, { at: '2026-11-25 09:41', tracking: '73546023446578' }];
    if (!rows.length) return;
    const key = 'pw_ndpop_' + me.id, t = new Date().toISOString().slice(0, 10);
    let hid = ''; try { hid = localStorage.getItem(key) || ''; } catch (e) { hid = ''; }
    if (hid === t && !test && !force) return;
    const el = document.createElement('div');
    el.id = 'ndPop'; el.className = 'nd-pop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '노데이터 입고 안내');
    el.innerHTML = '<div class="nd-pop__body"><p class="nd-pop__h">주문서에 등록되지 않은 <b>' + esc(me.name) + '</b>님의 물품이 입고되었습니다.</p>' +
      '<table><thead><tr><th>입고일자</th><th>트래킹번호</th></tr></thead><tbody>' + rows.slice(0, 10).map(n => '<tr><td>' + esc(String(n.at || '').slice(0, 10)) + '</td><td>' + esc(n.tracking || '') + '</td></tr>').join('') + '</tbody></table>' +
      (rows.length > 10 ? '<p class="nd-pop__more">외 ' + (rows.length - 10) + '건</p>' : '') +
      '<a class="btn nd-pop__go" href="nodata.html">자세히 보기</a></div>' +
      '<div class="nd-pop__foot"><button type="button" data-today>오늘 하루 열지 않음</button><button type="button" data-x>닫기</button></div>';
    el.querySelector('[data-x]').onclick = () => el.remove();
    el.querySelector('[data-today]').onclick = () => { try { localStorage.setItem(key, t); } catch (e) { /* 저장소 막힘 */ } el.remove(); };
    document.body.appendChild(el);
  }

  all(); popups(); ndPop();
  PW.on(() => { all(); });
})();

/* 관리자가 꺼 둔 메뉴는 홈에서도 감춘다(settings.menuOff: ['mall'] 등) */
(function () {
  try {
    var off = (window.PW && PW.db && PW.db.settings && PW.db.settings.menuOff) || ['mall'];   // 홈은 store.js 만 읽으므로 기본값을 여기에도 둔다
    off = off.concat(['s1688']);   // 1688 상품검색은 예시 상품뿐이라 준비될 때까지 홈에서도 뺌(12/9 운영 점검)
    var PAGE = { mall: 'mall.html', s1688: 's1688.html' }, NAME = { mall: '미니몰', s1688: '1688 구매대행' };
    var hide = function (el) { if (el) { el.hidden = true; el.style.display = 'none'; } };   // .addrbtn 처럼 display 를 정한 단추는 hidden 만으로 안 숨음
    off.forEach(function (k) {
      var href = PAGE[k]; if (!href) return;
      document.querySelectorAll('.nav__item').forEach(function (it) { var t = it.querySelector('.nav__top'); if (t && t.getAttribute('href') === href) hide(it); });
      document.querySelectorAll('#mnav .mnav__group').forEach(function (g) {
        if (g.textContent.trim() !== NAME[k]) return;
        var n = g.nextElementSibling; while (n && !n.classList.contains('mnav__group')) { hide(n); n = n.nextElementSibling; }
        hide(g);
      });
      document.querySelectorAll('.top a.addrbtn[href="' + href + '"]').forEach(hide);
      if (k === 'mall') ['lvMd', 'lvHot'].forEach(function (id) { hide(document.getElementById(id)); });
      document.querySelectorAll('footer a[href="' + href + '"]').forEach(hide);
    });
  } catch (e) { console.error(e); }
})();

/* 홈 구역: 펼쳐지는 사업소개 카드 · 탭 · 센터 안내 · 후기 줄 */
(function () {
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var row = document.getElementById('svcRow');
  if (row) {
    var cards = row.querySelectorAll('.svc__card');
    var on = function (c) { cards.forEach(function (x) { x.classList.toggle('is-on', x === c); }); };
    cards.forEach(function (c) { c.addEventListener('mouseenter', function () { on(c); }); c.addEventListener('focusin', function () { on(c); }); c.addEventListener('click', function () { on(c); }); });
  }
  document.querySelectorAll('[data-osx]').forEach(function (b) {
    b.addEventListener('click', function () {
      document.querySelectorAll('[data-osx]').forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); });
      document.querySelectorAll('.osx__panel').forEach(function (p) { p.hidden = p.id !== 'osx-' + b.dataset.osx; });
    });
  });
  /* --- 흐르는 이름표 · 실적 막대 · 성과 원 (숫자는 시안용 예시 값. 실제 값이 나오면 아래 표만 고친다) --- */
  var MARQ = [['타오바오', '1688', '티몰', '핀둬둬', '징둥', '알리바바', '더우인'], ['쿠팡 로켓그로스', '네이버 N배송', '스마트스토어', '11번가', 'G마켓', '옥션', '카페24'], ['자사몰', '3PL 창고', '위해 센터', '광저우 센터', '이우 센터', '인천 보세창고', '직접 배송']];
  var STATS = [
    { k: '누적 회원', icon: 'buildings', unit: '', say: '많은 경험이 실력을 증명합니다', y: [120, 310, 520, 760, 940, 1100, 1200] },
    { k: '누적 처리 상품', icon: 'package', unit: '', say: '상품 하나하나 검수해 보냈습니다', y: [8200, 19500, 33000, 48000, 62000, 76000, 85000] },
    { k: '누적 출고', icon: 'truck', unit: '', say: '오늘도 한국으로 출발합니다', y: [21000, 64000, 118000, 176000, 232000, 286000, 320000] }
  ];
  var YEARS = [2020, 2021, 2022, 2023, 2024, 2025, 2026];
  var RINGS = [['입고율', 99.9, '정확하고 신속한 입고', 0], ['출고율', 99.8, '빠르고 정확한 출고', 0], ['배송율', 99.9, '안정적인 배송 운영', 0], ['문의 처리율', 96, '신속한 고객 응대', 0], ['반품 처리율', 99.8, '빠른 반품·교환 처리', 1], ['오배송율', 0.01, '정확한 배송 품질', 1]];
  var num = function (n) { return Number(n).toLocaleString('ko-KR'); };
  var mq = document.getElementById('marq');
  var BRAND = { '타오바오': '#FF5000', '1688': '#FF6A00', '티몰': '#E2231A', '핀둬둬': '#E02E24', '징둥': '#E1251B', '알리바바': '#FF6A00', '더우인': '#161823', '쿠팡 로켓그로스': '#C4302B', '네이버 N배송': '#03C75A', '스마트스토어': '#03C75A', '11번가': '#F43142', 'G마켓': '#2DB400', '옥션': '#E4001C', '카페24': '#1A2B6D', '자사몰': '#1677E8', '3PL 창고': '#5B4BDB', '위해 센터': '#0F7AD8', '광저우 센터': '#0F7AD8', '이우 센터': '#0F7AD8', '인천 보세창고': '#0B3C8C', '직접 배송': '#F08C00' };
  /* 로고 그림이 있는 채널: [파일, 로고 옆 글자] (로고 파일 출처: 위키미디어 공용·위키백과) */
  var LOGO = { '타오바오': ['taobao.svg'], '티몰': ['tmall.svg'], '핀둬둬': ['pdd.svg'], '징둥': ['jd.png'], '알리바바': ['alibaba.svg'], '더우인': ['douyin.svg'], '쿠팡 로켓그로스': ['coupang.svg', '로켓그로스'], '네이버 N배송': ['naver-n.svg', 'N배송'], '스마트스토어': ['naver-n.svg', '스마트스토어'], 'G마켓': ['gmarket.svg'], '옥션': ['auction.gif'], '카페24': ['cafe24.png'] };
  if (mq) mq.innerHTML = MARQ.map(function (col) { var one = col.map(function (t) { var lg = LOGO[t]; return '<span style="--bc:' + (BRAND[t] || '#0F2A4A') + '"' + (lg ? ' class="has-logo" title="' + esc(t) + '"' : '') + '>' + (lg ? '<img src="img/logo/' + lg[0] + '" alt="' + esc(t) + '">' + (lg[1] ? '<em>' + esc(lg[1]) + '</em>' : '') : esc(t)) + '</span>'; }).join(''); return '<div class="marq__col">' + one + one + '</div>'; }).join('');
  var pc = document.getElementById('proofCards'), pb = document.getElementById('proofBars'), cur = 0;
  function bars() {
    var st = STATS[cur], max = Math.max.apply(null, st.y);
    document.getElementById('proofSay').textContent = st.say;
    pb.innerHTML = st.y.map(function (v, i) {
      var last = i === st.y.length - 1, h = Math.max(4, Math.round(v / max * (last ? 82 : 70)));
      return '<div class="bar' + (last ? ' bar--now' : '') + '" style="--h:' + h + '%"><b>' + num(v) + (last ? '+' : '') + '</b><i></i><small>' + YEARS[i] + '년</small></div>';
    }).join('');
    pc.querySelectorAll('button').forEach(function (b, i) { b.setAttribute('aria-selected', String(i === cur)); });
  }
  if (pc && pb) {
    pc.innerHTML = STATS.map(function (st, i) { return '<button type="button" class="proof__card" role="tab" data-i="' + i + '"><i class="ph ph-' + st.icon + '" aria-hidden="true"></i><span>' + esc(st.k) + '</span><b>' + num(st.y[st.y.length - 1]) + ' +</b></button>'; }).join('');
    pc.querySelectorAll('button').forEach(function (b) { var go = function () { cur = +b.dataset.i; bars(); }; b.addEventListener('click', go); b.addEventListener('mouseenter', go); });
    bars();
  }
  var wg = document.getElementById('wpiGrid');
  if (wg) wg.innerHTML = RINGS.map(function (r) {
    var C = 2 * Math.PI * 46, len = (r[0] === '오배송율' ? 96 : Math.min(100, r[1])) / 100 * C * 0.94;
    return '<div class="ring" style="--rc:' + (r[3] ? '#12E06B' : '#1677E8') + ';--len:' + len.toFixed(1) + '"><div class="ring__c"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="ring__bg" cx="50" cy="50" r="46"/><circle class="ring__fg" cx="50" cy="50" r="46"/></svg>' +
      '<div class="ring__in"><span>' + esc(r[0]) + '</span><b>' + r[1] + '<small>%</small></b></div></div><p>' + esc(r[2]) + '</p></div>';
  }).join('');

  /* 성과 원: 화면에 들어오면 숫자도 0부터 차오른다 */
  if (wg && 'IntersectionObserver' in window && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    var bs = wg.querySelectorAll('.ring__in b');
    bs.forEach(function (b, i) { b.dataset.v = RINGS[i][1]; b.firstChild.nodeValue = '0'; });
    var ro = new IntersectionObserver(function (es) {
      if (!es.some(function (e) { return e.isIntersecting; })) return; ro.disconnect();
      var t0 = performance.now();
      (function step(t) {
        var k = Math.min(1, Math.max(0, (t - t0) / 1600)), e = 1 - Math.pow(1 - k, 3);
        bs.forEach(function (b) { var v = +b.dataset.v, d = (String(v).split('.')[1] || '').length; b.firstChild.nodeValue = (v * e).toFixed(d); });
        if (k < 1) requestAnimationFrame(step);
      })(t0);
    }, { threshold: 0.3 });
    ro.observe(wg);
  }
  if (typeof PW === 'undefined') return;
  (function () { var t = ((PW.db.settings || {}).company || {}), tel = t.csTel || t.tel, a = document.getElementById('ctaTel'); if (a && tel) { a.textContent = '전화 상담 ' + tel; a.href = 'tel:' + String(tel).replace(/[^0-9+]/g, ''); } })();
  function net() {
    var map = document.getElementById('netMap'), side = document.getElementById('netSide'); if (!map || !side) return;
    var st = PW.db.settings || {}, cs = (st.centers || []).filter(function (c) { return c.use !== false; }), arr = (st.arrive || {}).name || '국내 보세창고'; if (!/보세/.test(arr)) arr += ' (보세)';
    var mname = function (c) { return (c.methods || []).map(function (m) { return (PW.METHODS[m] || {}).name || m; }); };
    /* 지도 위 자리(%): 중국 동부·한국 지도 img/map-east.svg 기준 */
    var GEO = [['위해', 64.8, 18.7], ['상해', 62.4, 44.9], ['상하이', 62.4, 44.9], ['이우', 57.4, 52.9], ['광주', 33.1, 78.6], ['광저우', 33.1, 78.6]], HUB = [81.1, 18.9];
    var at = function (name) { var g = GEO.filter(function (x) { return String(name).indexOf(x[0]) >= 0; })[0]; return g ? [g[1], g[2]] : null; };
    var pins = cs.map(function (c) { return { c: c, p: at(c.name) }; }).filter(function (x) { return x.p; });
    /* 지도에는 위해·상해·이우·광주를 늘 찍는다(등록된 센터가 없으면 도시 이름만) */
    [['위해', 64.8, 18.7], ['상해', 62.4, 44.9], ['이우', 57.4, 52.9], ['광주', 33.1, 78.6]].forEach(function (g) {
      if (!pins.some(function (x) { return x.p[0] === g[1] && x.p[1] === g[2]; })) pins.push({ c: { name: g[0] + ' 센터' }, p: [g[1], g[2]] });
    });
    var X = function (v) { return (v * 7.27).toFixed(1); }, Y = function (v) { return (v * 7.2).toFixed(1); };
    var route = function (p) { var mx = (p[0] + HUB[0]) / 2 + 6, my = Math.min(p[1], HUB[1]) + (p[1] - HUB[1]) * 0.25 - 6; return 'M' + X(p[0]) + ' ' + Y(p[1]) + 'Q' + X(mx) + ' ' + Y(my) + ' ' + X(HUB[0]) + ' ' + Y(HUB[1]); };
    map.classList.add('net__map--geo');
    map.innerHTML = '<div class="geo"><img src="img/map-east.svg" alt="">' +
      '<svg class="geo__fx" viewBox="0 0 727 720" aria-hidden="true">' + pins.map(function (x, i) { var d = route(x.p); return '<path class="geo__rt" d="' + d + '"/><circle r="5" class="geo__run"><animateMotion dur="' + (3 + i * 0.6) + 's" repeatCount="indefinite" path="' + d + '"/></circle>'; }).join('') + '</svg>' +
      pins.map(function (x) { return '<span class="geo__pin" style="left:' + x.p[0] + '%;top:' + x.p[1] + '%"><i></i><b>' + esc(x.c.name) + '</b></span>'; }).join('') +
      '<span class="geo__pin geo__pin--hub" style="left:' + HUB[0] + '%;top:' + HUB[1] + '%"><i></i><b>' + esc(arr) + '</b></span></div>' +
      '<div class="geo__head"><small>물류 거점 지도</small><b>중국 센터에서 인천으로</b></div>' +
      '<div class="geo__key"><p>센터 구분</p><span><i></i>중국 센터</span><span><i class="is-hub"></i>통관 · 출고</span></div>';
    side.innerHTML = '<div class="net__total"><b>' + cs.length + '</b><span>중국 센터 운영 중</span></div>' +
      cs.map(function (c) { return '<div class="net__item"><b>' + esc(c.name) + mname(c).map(function (m) { return '<em>' + esc(m) + '</em>'; }).join('') + '</b><span>중국 · 입고 · 검수 · 포장</span></div>'; }).join('') +
      '<div class="net__item"><b>' + esc(arr) + '<em>통관</em></b><span>국내 · 통관 · 라벨 작업 · 출고</span></div>';
  }
  function voices() {
    var sec = document.getElementById('voices'), box = document.getElementById('voiceRow'); if (!sec || !box || !PW.publicPosts) return;
    var list = []; try { list = PW.publicPosts('review', { member: PW.me() }).slice(0, 12); } catch (e) { list = []; }
    sec.hidden = !list.length;
    var txt = function (h) { var d = document.createElement('div'); d.innerHTML = PW.safeHtml ? PW.safeHtml(h || '') : ''; return (d.textContent || String(h || '')).trim(); };
    box.innerHTML = list.map(function (p) { var t = txt(p.body); return '<a class="voice" href="review.html"><b>' + esc(p.title) + '</b><p>' + esc(t.length > 90 ? t.slice(0, 90) + '…' : t) + '</p><small>' + esc(p.author || '') + ' · ' + esc(String(p.created || '').slice(0, 10)) + '</small></a>'; }).join('');
  }
  var run = function () { try { net(); } catch (e) { console.warn(e); } try { voices(); } catch (e) { console.warn(e); } };
  run(); if (PW.on) PW.on(run);
})();

/* 홈 다듬기: 맨 위에서는 머리 줄을 사진 위에 투명하게, 내려가면 구역이 아래에서 스르륵 나타난다 */
(function () {
  var top = document.querySelector('.home .top');
  if (top) {
    var clear = function () { top.classList.toggle('is-clear', window.scrollY < 30 && !top.querySelector('.menu[aria-expanded="true"]')); };
    clear(); window.addEventListener('scroll', clear, { passive: true });
  }
  if (!('IntersectionObserver' in window) || !document.body.classList.contains('home')) return;
  var list = [];
  document.querySelectorAll('main > section:not(.hero)').forEach(function (sec) {
    var kids = sec.querySelectorAll(':scope > .wrap > *, :scope > :not(.wrap)');
    (kids.length ? Array.prototype.slice.call(kids) : [sec]).forEach(function (el, i) {
      if (el.querySelector && el.matches('.wrap')) return;
      el.classList.add('rv'); el.style.setProperty('--rv-d', Math.min(i, 4) * 90 + 'ms'); list.push(el);
    });
  });
  document.documentElement.classList.add('js-rv');
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  list.forEach(function (el) { io.observe(el); });
  /* 화면에 이미 보이는 것, 닻 링크로 건너뛴 곳은 바로 보이게 */
  setTimeout(function () { list.forEach(function (el) { if (el.getBoundingClientRect().top < window.innerHeight) el.classList.add('is-in'); }); }, 60);
})();

/* 성과 지표 둥근 막대: 화면에 보이는 동안 5초마다 비웠다가 다시 주르륵 채운다(움직임 줄이기 설정이면 안 함) */
(function () {
  var g = document.querySelector('.wpi__grid');
  if (!g || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  var seen = false;
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { seen = es[0].isIntersecting; }, { threshold: 0.2 }).observe(g);
  setInterval(function () {
    if (!seen || document.hidden) return;
    g.classList.add('ring-reset'); void g.offsetWidth; g.classList.remove('ring-reset');
  }, 5000);
})();
