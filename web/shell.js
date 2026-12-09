/* 포스트윙 고객 사이트 — 안쪽 화면 공통 틀 (머리·메뉴·바닥·도구)
   쓰는 법: <body data-page="apply" data-auth="required"> … <main id="main" class="page"><div class="wrap">…</div></main>
   불러오는 순서: ../shared/store.js → shell.js → 화면별 js
   자료는 전부 PW(shared/store.js)에서 읽고 씀. 이 파일은 화면 틀과 UI 도구만 맡음. */
(function () {
  'use strict';
  /* 윗메뉴: [page, 글자, 주소, [[아래 메뉴 글자, 주소], …]] */
  var NAV = [["about", "회사소개", "about.html", [["회사소개", "about.html#company"], ["이용약관", "about.html#terms"], ["개인정보 처리방침", "about.html#privacy"], ["사이트맵", "about.html#sitemap"]]], ["guide", "이용안내", "guide.html", [["배송대행 이용 방법", "guide.html#delivery"], ["구매대행 이용 방법", "guide.html#buy"], ["로켓그로스·N배송 직출고", "guide.html#direct"], ["타오바오 주소 입력 방법", "guide.html#taobao"], ["국제운임", "rates.html"], ["부가서비스", "addons.html"], ["관·부가세 안내", "guide.html#tax"], ["수입 금지 품목", "guide.html#banned"], ["폐기·검역 안내", "guide.html#disposal"], ["교환·반품 안내", "guide.html#return"], ["재고 관리 시스템", "guide.html#stock"], ["노데이터 처리 방법", "guide.html#nodata"]]], ["apply", "배송대행", "apply.html", [["배송대행 신청", "apply.html"], ["엑셀 대량 등록", "bulk.html"]]], ["buy", "구매대행", "buy.html", [["구매대행 신청", "buy.html"], ["등록 상품 관리", "regpro.html"], ["등록 상품 엑셀 등록", "regpro.html#excel"]]], ["stock", "재고관리", "stock.html", [["재고 신청", "stock.html"], ["재고 목록", "stock.html#list"], ["엑셀 대량등록", "stock.html#bulk"]]], ["mall", "미니몰", "mall.html", [["상품 목록", "mall.html"], ["장바구니", "cart.html"]]], ["direct", "쿠팡로켓/N배송", "direct.html", [["로켓그로스 직출고 이용 방법", "direct.html#rocket"], ["N배송 직출고 이용 방법", "direct.html#nbae"]]], ["help", "고객센터", "help.html", [["공지사항", "help.html#notice"], ["자주 하는 질문", "help.html#faq"], ["이용후기", "review.html"], ["노데이터", "nodata.html"], ["통관 조회", "customs.html"], ["배송 조회", "track.html"], ["이벤트", "event.html"], ["쇼핑정보", "shopinfo.html"], ["제안하기", "suggest.html"]]], ["mypage", "마이페이지", "mypage.html", [["주문 신청 현황", "mypage.html"], ["결제 관리", "pay.html"], ["예치금", "deposit.html"], ["쿠폰", "coupon.html"], ["쪽지", "note.html"], ["1:1 문의", "help.html#inquiry"], ["알림함", "inbox.html"], ["회원정보 수정", "member.html"]]]];
  var GROUP = { bulk: 'apply', regpro: 'buy', cart: 'mall', rates: 'guide', addons: 'guide', calc: 'guide', address: 'guide', track: 'help', review: 'help', nodata: 'help', customs: 'help', event: 'help', shopinfo: 'help', suggest: 'help', pay: 'mypage', deposit: 'mypage', coupon: 'mypage', note: 'mypage', inbox: 'mypage', member: 'mypage', addrbook: 'mypage', order: 'mypage', market: 'mypage' };
  /* 마이페이지 옆 메뉴: [묶음 이름, [[page, 글자, 주소], …]] */
  var MY = [
    ['주문', [['mypage', '주문 신청 현황', 'mypage.html'], ['pay', '결제 관리', 'pay.html'], ['stock', '재고 관리', 'stock.html#list'], ['nodata', '노데이터', 'nodata.html'], ['market', '주문 자동처리', 'market.html']]],   // 주문 자동처리: 수강생·허용 회원에게만 보임(PW.mkAllowed)
    ['지갑', [['deposit', '예치금', 'deposit.html'], ['coupon', '쿠폰', 'coupon.html']]],
    ['내 정보', [['note', '쪽지', 'note.html'], ['inbox', '알림함', 'inbox.html'], ['address', '내 중국 창고 주소', 'address.html'], ['addrbook', '받는 곳 주소록', 'addrbook.html'], ['member', '회원정보 수정', 'member.html']]]
  ];
  var WAIT = ['TEMP', 'PAY_WAIT', 'EXTRA_WAIT', 'BUY_PAY_WAIT', 'RET_PAY_WAIT'];
  var ERR = ['ERR_IN', 'NOT_ARRIVED', 'HOLD'];
  var DONE = ['OUT_DONE', 'EXTRA_PAID', 'BUY_DONE', 'RET_DONE', 'REFUND_DONE'];
  var MUTE = ['CANCEL', 'ERR_IGN'];

  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var page = document.body.dataset.page || '';
  var here = location.pathname.split('/').pop() || 'index.html';

  var LOGO = '<a class="logo" href="index.html" aria-label="포스트윙 처음으로"><svg class="logo__mark" viewBox="0 0 64 44" aria-hidden="true"><path class="mark-speed" d="M2 30h9M4 35h10M7 40h8"/><path class="mark-wing" d="M10 2c4 9 13 14 24 17l-2 11c-8 3-15 2-19-3 5 1 10 0 14-2-8 0-15-3-18-9 5 3 11 4 16 4C16 17 11 11 10 2z"/><path class="mark-box" d="M32 13l14-6 14 6v19l-14 7-14-6z"/><path class="mark-box" d="M32 13l14 6 14-6M46 19v20" fill="none"/><path class="mark-tape" d="M39 10l14 6v6l-3 1v-5l-14-6z"/></svg><span class="logo__word"><span class="logo__en">POST<i>WING</i></span><span class="logo__ko">포스트윙</span></span></a>';

  function waitCount(me) {
    return PW.myOrders(me.id).filter(function (o) { return PW.due(o) > 0; }).length;
  }
  function header() {
    var me = PW.me();
    var cur = GROUP[page] || page;
    /* 관리자가 꺼 둔 메뉴는 감춘다(settings.menuOff) */
    var off = ((PW.db && PW.db.settings && PW.db.settings.menuOff) || []).concat(['s1688']);   // 1688 상품검색은 예시 상품뿐이라 준비될 때까지 메뉴에서 뺌(12/9 운영 점검)
    NAV = NAV.filter(function (n) { return off.indexOf(n[0]) < 0; });
    var nav = NAV.map(function (n) {
      return '<div class="nav__item"><a class="nav__top" href="' + n[2] + '"' + (n[0] === cur ? ' aria-current="page"' : '') + '>' + n[1] + '<i class="ph ph-caret-down" aria-hidden="true"></i></a>' +
        '<div class="nav__sub">' + n[3].map(function (c) { return '<a href="' + c[1] + '">' + c[0] + '</a>'; }).join('') + '</div></div>';
    }).join('');
    var w = me ? waitCount(me) : 0;
    var m = NAV.map(function (n) {
      return '<p class="mnav__group">' + n[1] + '</p>' + n[3].map(function (c) { return '<a href="' + c[1] + '">' + c[0] + '</a>'; }).join('');
    }).join('') + (off.indexOf('s1688') < 0 ? '<p class="mnav__group">1688 구매대행</p><a href="s1688.html">상품 검색</a><a href="cart.html#1688">장바구니</a>' : '') + (me ? '<a href="#" data-logout>로그아웃</a>' : '<p class="mnav__group">회원</p><a href="login.html">로그인</a><a href="join.html">회원가입</a>');
    var title = (document.title.split('|')[0] || '').trim();
    var grp = NAV.filter(function (n) { return n[0] === cur; })[0];
    /* 윗줄(아름 차례): 즐겨찾기 | 이름(등급) | 노데이터 N | 미결제 N | 예치금 | 쪽지 N(펼침) | 나의 해외주소 | 로그아웃. 좁은 화면은 이름·미결제·예치금·쪽지만 */
    var nd = 0, nt = 0;
    if (me) {
      try { nd = (PW.db.nodata || []).filter(function (n) { return n.state !== 'DISCARD' && n.state !== 'MATCHED' && (n.memberId === me.id || (n.claim && n.claim.memberId === me.id)); }).length; } catch (e) { nd = 0; }
      try { nt = (PW.myNotes ? PW.myNotes(me.id) : []).filter(function (n) { return !n.read; }).length; } catch (e2) { nt = 0; }
    }
    var fav = '<a class="util__hide" href="#" data-fav><i class="ph ph-star" aria-hidden="true"></i>즐겨찾기</a>';
    var util = me
      ? fav + '<a href="mypage.html" title="사서함 ' + esc(me.box) + '"><b>' + esc(me.name) + '</b>' + (PW.gradeName ? '(' + esc(PW.gradeName(me.grade)) + ')' : '') + '<span class="util__hide"> ' + esc(me.box) + '</span></a>' +
        '<a class="util__hide" href="nodata.html">노데이터 <b>' + nd + '</b></a>' +
        '<a' + (w ? ' class="is-wait"' : '') + ' href="pay.html">미결제 <b>' + w + '</b></a>' +
        '<a href="deposit.html">예치금 <b>' + PW.won(me.balance) + '</b></a>' +
        '<span class="util__dd"><button type="button" class="util__ddb" aria-expanded="false" aria-haspopup="true">쪽지 <b>' + nt + '</b><i class="ph ph-caret-down" aria-hidden="true"></i></button>' +
        '<span class="util__ddm" hidden><a href="note.html">쪽지 전체 보기</a><a href="mypage.html">My page</a><a href="inbox.html">알림함</a><a href="#" data-logout>Logout</a></span></span>' +
        '<a class="util__hide" href="address.html" data-addrpop>나의 해외주소</a><a class="util__hide" href="#" data-logout>로그아웃</a>'
      : fav + '<a href="address.html" data-addrpop>나의 해외주소</a><a href="login.html">로그인</a><a href="join.html">회원가입</a><a class="util__hide" href="find.html">아이디·비번찾기</a><a class="util__hide" href="track.html">배송 조회</a>';
    return '<a class="skip" href="#main">본문으로 건너뛰기</a>' +
      '<div class="util"><div class="wrap util__in"><div class="util__list">' + util + '</div></div></div>' +
      '<header class="top"><div class="wrap top__in">' + LOGO +
      '<nav class="nav" aria-label="주요 메뉴">' + nav + '</nav>' +
      '<button type="button" class="addrbtn" data-addrpop>배송대행 주소보기 <i class="ph ph-caret-right" aria-hidden="true"></i></button>' +
      (off.indexOf('s1688') < 0 ? '<a class="addrbtn addrbtn--1688" href="s1688.html">1688 구매대행 <i class="ph ph-caret-right" aria-hidden="true"></i></a>' : '') +
      '<a class="top__user" href="' + (me ? 'mypage.html' : 'login.html') + '" aria-label="' + (me ? '마이페이지' : '로그인') + '"><i class="ph ph-user" aria-hidden="true"></i></a>' +
      '<button class="menu" aria-expanded="false" aria-controls="mnav"><i class="ph ph-list" aria-hidden="true"></i><span class="sr">메뉴</span></button></div>' +
      '<nav id="mnav" class="mnav" aria-label="모바일 메뉴" hidden>' + m + '</nav></header>' +
      '<div class="band"><div class="wrap band__in"><a href="index.html" aria-label="처음으로"><i class="ph ph-house" aria-hidden="true"></i></a>' +
      (grp ? '<a href="' + grp[2] + '">' + grp[1] + '</a>' : '') + '<span>' + esc(title) + '</span></div></div>' +
      '<nav class="quickbar" aria-label="바로 가기"><a href="apply.html">배송대행<br>신청</a><a href="buy.html">구매대행<br>신청</a><a href="bulk.html">엑셀 대량<br>등록</a><a href="stock.html">재고 관리<br>신청</a></nav>';
  }
  function footer() {
    var co = (PW.db && PW.db.settings && PW.db.settings.company) || {};
    var rows = [['상호', co.name || '주식회사 포스트윙'], ['대표자', co.ceo || '김지은'], ['사업자등록번호', co.bizNo || '000-00-00000']];
    if (co.ecomNo) rows.push(['통신판매업 신고번호', co.ecomNo]);
    if (co.addr) rows.push(['주소', co.addr]);
    if (co.tel || co.csTel) rows.push(['전화', co.csTel || co.tel]);
    if (co.email) rows.push(['이메일', co.email]);
    var copy = PW.pageHtml ? String(PW.pageHtml('footer') || '').trim() : '';   // 관리자 페이지관리의 「하단카피라이트」
    return '<footer class="foot"><div class="wrap foot__in"><p class="foot__brand">POSTWING 포스트윙</p>' +
      '<dl class="biz">' + rows.map(function (r) { return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('') + '</dl>' +
      '<p><a href="about.html#terms">이용약관</a> · <a href="about.html#privacy">개인정보 처리방침</a> · <a href="help.html">고객센터</a> · <a href="guide.html">이용안내</a> · <a href="rates.html">국제운임</a></p>' +
      (copy ? '<div class="foot__copy">' + copy + '</div>' : '') + '</div></footer>' +
      '<div class="toast" id="toast" role="status" aria-live="polite" hidden></div>';
  }

  /* ---------- UI 도구 (화면별 js 에서 UI.xxx 로 씀) ---------- */
  var UI = window.UI = {
    esc: esc, $: $, $$: $$,
    won: function (n) { return PW.won(n); },
    yuan: function (n) { return '¥' + (Math.round((n || 0) * 100) / 100).toLocaleString('ko-KR'); },
    qs: function (k) { return new URLSearchParams(location.search).get(k); },
    toast: function (msg) { var t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(UI._t); UI._t = setTimeout(function () { t.hidden = true; }, 2600); },
    /* 상태 코드 → 색 알약 */
    /* 화면에 보이는 상태 이름: 관리자 상태판과 같은 이름(PW.statusLabel) + 덧글(입고완료(포장중) 등). 기록용 이름 PW.STATUS 는 쓰지 않는다 */
    stName: function (code, o) { var n = PW.statusLabel ? PW.statusLabel(code, o) : PW.STATUS(code), sub = (PW.STATUS_SUB || {})[code]; return n + (sub ? '(' + sub + ')' : ''); },
    chip: function (code, o) {
      var c = WAIT.indexOf(code) >= 0 ? 'wait' : ERR.indexOf(code) >= 0 ? 'err' : DONE.indexOf(code) >= 0 ? 'done' : MUTE.indexOf(code) >= 0 ? 'mute' : 'go';
      return '<span class="chip chip--' + c + '">' + esc(UI.stName(code, o)) + '</span>';
    },
    /* 팝업: UI.modal('제목', html) → 닫는 함수 돌려줌. 안의 [data-close] 를 누르면 닫힘 */
    modal: function (title, html) {
      var el = document.createElement('div'); el.className = 'modal'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', title);
      el.innerHTML = '<div class="modal__box"><div class="modal__head"><h2>' + esc(title) + '</h2><button class="modal__x" data-close aria-label="닫기">×</button></div><div class="modal__body">' + html + '</div></div>';
      var last = document.activeElement;
      function close() { el.remove(); document.removeEventListener('keydown', key); if (last && last.focus) last.focus(); }
      function key(e) { if (e.key === 'Escape') close(); }
      el.addEventListener('click', function (e) { if (e.target === el || e.target.closest('[data-close]')) close(); });
      document.addEventListener('keydown', key);
      document.body.appendChild(el);
      var f = $('input,select,textarea,button:not(.modal__x)', el); if (f) f.focus();
      el.close = close; return el;
    },
    /* 마이페이지 옆 메뉴 html */
    side: function () {
      return '<nav class="side" aria-label="마이페이지 메뉴">' + MY.map(function (g) {
        return '<div class="side__group">' + g[0] + '</div>' + g[1].filter(function (a) { var me0 = a[0] === 'market' && PW.me && PW.me(); return a[0] !== 'market' || !!(me0 && PW.mkAllowed && PW.mkAllowed(me0.id)); }).map(function (a) { return '<a href="' + a[2] + '"' + (a[0] === page ? ' aria-current="page"' : '') + '>' + a[1] + '</a>'; }).join('');
      }).join('') + '</nav>';
    },
    /* 칸 오류 표시: UI.fieldError(input, '글') / 글이 없으면 지움 */
    fieldError: function (input, text) {
      var box = input.closest('.f') || input.parentNode, old = $('.err', box); if (old) old.remove();
      input.setAttribute('aria-invalid', text ? 'true' : 'false');
      if (text) { var p = document.createElement('p'); p.className = 'err'; p.textContent = text; box.appendChild(p); }
    },
    /* 로그인 필요한 화면에서 로그인 안 했으면 로그인 화면으로 */
    requireLogin: function () {
      var me = PW.me(); if (me) return me;
      location.replace('login.html?next=' + encodeURIComponent(here + location.search)); return null;
    },
    refreshHeader: function () { var tmp = document.createElement('div'); tmp.innerHTML = header(); ['.util', 'header.top'].forEach(function (q) { var o = $(q), n = $(q, tmp); if (o && n) o.replaceWith(n); }); bindHeader(); }
  };

  function bindHeader() {
    var b = $('.menu'), mnav = $('#mnav');
    if (b) b.addEventListener('click', function () { var open = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', String(open)); mnav.hidden = !open; $('i', b).className = open ? 'ph ph-x' : 'ph ph-list'; });
    $$('.nav__item').forEach(function (it) {
      it.addEventListener('click', function (e) { if (e.target.closest('.nav__sub a')) { it.classList.add('is-shut'); if (document.activeElement) document.activeElement.blur(); } });
      it.addEventListener('mouseleave', function () { it.classList.remove('is-shut'); });
    });
    $$('[data-fav]').forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); UI.toast((/Mac/i.test(navigator.platform) ? 'Cmd' : 'Ctrl') + ' + D 를 누르면 즐겨찾기에 추가됩니다.'); }); });
    var ddb = $('.util__ddb'), ddm = $('.util__ddm');
    if (ddb) {
      ddb.addEventListener('click', function (e) { e.stopPropagation(); var open = ddm.hidden; ddm.hidden = !open; ddb.setAttribute('aria-expanded', String(open)); });
      document.addEventListener('click', function (e) { if (ddm.isConnected && !ddm.hidden && !e.target.closest('.util__dd')) { ddm.hidden = true; ddb.setAttribute('aria-expanded', 'false'); } });
    }
    $$('[data-logout]').forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); PW.logout(); location.href = 'index.html'; }); });
  }

  /* ---------- 붙이기 ---------- */
  if (document.body.dataset.auth === 'required' && !PW.me()) { UI.requireLogin(); return; }
  var t = localStorage.getItem('pw_theme'); if (t) document.documentElement.dataset.theme = t;
  document.body.insertAdjacentHTML('afterbegin', header());
  document.body.insertAdjacentHTML('beforeend', footer());
  /* [배송대행 주소보기] 팝업(홈과 같은 파일) */
  (function () { var sc = document.createElement('script'); sc.src = 'addrpop.js?v=1'; document.head.appendChild(sc); })();
  bindHeader();
  PW.on(function () { UI.refreshHeader(); });               // 다른 탭(관리자)이 저장하면 머리 숫자 갱신
})();
/* 회원 줄 높이를 재서 머리말이 그 아래에 붙게(--utilh) */
(function () {
  function fit() { var u = document.querySelector('.util'); if (u) document.documentElement.style.setProperty('--utilh', u.offsetHeight + 'px'); }
  if (document.readyState !== 'loading') setTimeout(fit, 0); else document.addEventListener('DOMContentLoaded', fit);
  window.addEventListener('load', fit); window.addEventListener('resize', fit);
})();

/* 국내 택배 운송장 조회 주소(번호를 넘기면 결과가 바로 열림)와 작은 새 창 열기. 주문 현황·통관 조회가 같이 씀 */
window.PWTrack = (function () {
  var Q = {
    'CJ대한통운': 'https://trace.cjlogistics.com/next/tracking.html?wblNo={no}',
    '한진택배': 'https://www.hanjin.com/kor/CMS/DeliveryMgr/WaybillResult.do?mCode=MN038&schLang=KR&wblnumText2={no}',
    '롯데택배': 'https://www.lotteglogis.com/home/reservation/tracking/linkView?InvNo={no}',
    '우체국택배': 'https://service.epost.go.kr/trace.RetrieveDomRigiTraceList.comm?sid1={no}',
    '로젠택배': 'https://www.ilogen.com/web/personal/trace/{no}',
    '경동화물': 'https://kdexp.com/service/delivery/etc/delivery.do?barcode={no}',
    '대신화물': 'https://www.ds3211.co.kr/freight/internalFreightSearch.ht?billno={no}'
  };
  function url(carrier, no) { var n = String(no || '').replace(/[^0-9A-Za-z]/g, ''), q = Q[carrier] || Q[String(carrier || '').replace(/택배$/, '화물')]; return q && n ? q.replace('{no}', encodeURIComponent(n)) : ''; }
  function pop(u, name) { var w = window.open(u, name || 'pwpop', 'width=1000,height=780,scrollbars=yes,resizable=yes'); if (!w) location.href = u; else w.focus(); }
  /* data-pop 이 달린 링크는 작은 새 창으로 */
  document.addEventListener('click', function (e) { var a = e.target.closest && e.target.closest('a[data-pop]'); if (!a) return; e.preventDefault(); pop(a.href, a.dataset.pop || 'pwpop'); });
  /* ?pop=1 로 열린 화면은 머리말·바닥글 없이 내용만 */
  if (/[?&]pop=1/.test(location.search)) document.documentElement.classList.add('is-pop');
  return { url: url, pop: pop };
})();
