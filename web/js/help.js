/* 고객센터: 자주 묻는 질문 / 공지사항 / 1:1 문의 */
(function () {
  'use strict';
  var esc = UI.esc, $ = UI.$, $$ = UI.$$;

  var CATS = ['신청·입고', '요금·결제', '통관', '로켓그로스·N배송', '교환·반품'];
  var FAQ = [
    { c: 0, q: '처음 이용하는데 어떻게 시작하나요?', a: '회원가입을 하시면 중국 창고 사서함 주소가 바로 나옵니다. 그 주소를 타오바오·1688 등 중국 쇼핑몰의 배송지로 적어 상품을 사시고, 포스트윙에서 배송대행 신청서를 쓰시면 됩니다.' },
    { c: 0, q: '신청서에 중국 송장번호를 꼭 적어야 하나요?', a: '적어 주셔야 창고에 상품이 도착했을 때 어느 신청서의 상품인지 바로 맞춰 입고 처리합니다. 아직 송장번호가 없으면 "임시 저장"으로 두었다가 송장번호가 나오면 적고 "접수 신청"을 누르십시오.' },
    { c: 0, q: '임시 저장과 접수 신청은 무엇이 다른가요?', a: '임시 저장은 고객님이 계속 고칠 수 있는 상태이고, 접수 신청을 하면 창고가 입고를 준비합니다. 접수 신청 뒤에도 입고 전이면 임시 저장으로 되돌려 고치거나 취소할 수 있습니다.' },
    { c: 0, q: '상품이 창고에 도착했는지 어떻게 알 수 있나요?', a: '배송 조회 화면에 중국 송장번호나 주문번호를 넣으면 상품별로 입고 여부가 보입니다. 마이페이지의 신청 현황에서도 같은 단계를 볼 수 있고, 모든 상품이 도착하면 알림이 갑니다.' },
    { c: 0, q: '신청서에 없는 송장번호의 화물이 창고에 도착하면요?', a: '주인을 알 수 없는 화물은 "노데이터" 목록에 올라갑니다. 마이페이지의 노데이터에서 내 것을 찾아 신청서와 연결해 주십시오. 신청서에 같은 송장번호가 있으면 자동으로 이어집니다.' },
    { c: 0, q: '여러 판매자에게 산 상품을 한 번에 보낼 수 있나요?', a: '한 신청서에 상품을 여러 줄 넣으시면 창고에서 합쳐 포장합니다. 이미 따로 신청한 건은 입고 완료까지, 비용이 청구되기 전이면 묶거나 나눌 수 있습니다.' },
    { c: 1, q: '배송비는 어떻게 계산되나요?', a: '창고에서 상품을 포장해 실제로 잰 무게(항공은 부피 무게 포함)로 계산합니다. 계산이 끝나면 상태가 "결제대기"로 바뀌고 알림이 갑니다. 요금 기준은 요금 화면에서 볼 수 있습니다.' },
    { c: 1, q: '결제는 어떤 방법으로 하나요?', a: '예치금, 무통장 입금, 카드 중에서 고르실 수 있습니다. 예치금은 미리 충전해 두면 결제대기가 될 때 바로 쓰고, 신청서에서 자동결제를 켜 두면 예치금 안에서 알아서 결제됩니다.' },
    { c: 1, q: '결제대행 수수료는 얼마인가요?', a: '지금은 오픈 특가로 결제대행 수수료가 0%입니다. 타오바오·1688 판매자 대금 결제를 수수료 없이 대신합니다.' },
    { c: 1, q: '예치금은 어떻게 채우나요?', a: '마이페이지의 예치금에서 충전 신청을 하고 안내된 계좌로 입금하십시오. 입금을 확인하면 예치금에 반영됩니다.' },
    { c: 1, q: '결제한 뒤에 추가 비용이 생기기도 하나요?', a: '출고 뒤에 추가로 확인할 비용이 생기면 "추가비용 결제대기"로 따로 알려 드립니다. 어떤 비용인지 신청 현황의 주문 상세에서 확인하실 수 있습니다.' },
    { c: 2, q: '사업자 통관과 개인 통관은 무엇이 다른가요?', a: '사업자 통관은 사업자등록번호로, 개인 통관은 개인통관고유부호로 신고합니다. 신청서의 통관 구분에서 고르시면 됩니다.' },
    { c: 2, q: 'KC 인증이 필요한 상품은 어떻게 하나요?', a: '선적 전에 관세사가 요건을 확인해 알려 드립니다. 인증이 없으면 통관이 막힐 수 있어 미리 안내합니다.' },
    { c: 3, q: '쿠팡 로켓그로스로 바로 보내려면요?', a: '신청서의 받을 곳에서 쿠팡 로켓그로스를 고르고 쿠팡 윙에서 받은 바코드 파일, 입고 예약일, 물류센터 이름을 적어 주십시오. 보세창고에서 포스트윙이 바코드를 붙여 판매 창고로 바로 출고합니다.' },
    { c: 3, q: '네이버 N배송이나 제 창고로도 보낼 수 있나요?', a: '네. 받을 곳에서 네이버 N배송, 3PL·자사 창고, 직접 수령(택배) 중에 고르실 수 있습니다. 3PL·자사 창고는 쓰고 계신 창고 주소로 그대로 보냅니다.' },
    { c: 4, q: '상품이 파손되었거나 수량이 다르면요?', a: '창고 입고 때 확인한 내용이 "오류입고"로 알려지면 주문 문의에서 안내를 확인해 주십시오. 중국 판매자와의 교환·반품 연락도 대신합니다.' },
    { c: 4, q: '반품은 어떻게 신청하나요?', a: '신청 현황의 주문 상세에서 반품할 상품을 골라 반품을 신청하십시오. 반품 비용이 청구되면 "반품 결제대기"로 알려 드리고, 결제 뒤 반품이 끝나면 환불이 진행됩니다.' }
  ];

  var NOTICES = [
    { d: '2026-11-30', t: '시안 안내', b: '지금 보시는 화면은 가짜 자료로 움직이는 시안입니다. 입력한 내용은 이 브라우저에만 저장되며 실제 접수는 되지 않습니다. 실제 오픈 때 요금과 출항 일정이 확정됩니다.', n: 1 },
    { d: '2026-11-28', t: '결제대행 수수료 0% 오픈 특가', b: '오픈을 기념해 타오바오·1688 판매자 대금 결제대행 수수료를 받지 않습니다. 특가 기간은 따로 공지합니다.', n: 1 },
    { d: '2026-11-25', t: '포스트윙 오픈 안내', b: '중국 현지 입고부터 보세창고, 통관, 쿠팡 로켓그로스·네이버 N배송 직출고까지 포스트윙이 한 곳에서 맡습니다. 회원가입을 하시면 중국 창고 사서함 주소가 바로 나옵니다.', n: 0 }
  ];

  /* ---------- 탭 ---------- */
  /* 관리자 게시판 관리가 정본: 글이 0건이어도 관리자 자료를 그대로 씀(예비 글을 끼우지 않음). 게시판이 없을 때만 위의 예비 글 */
  var BOARD = { faq: true, notice: true };
  (function () {
    if (!PW.publicPosts || !PW.siteFind) return;
    var bf = PW.siteFind('boards', 'faq'), bn = PW.siteFind('boards', 'notice'), me = PW.me();
    if (bf) {
      BOARD.faq = bf.use !== false;
      CATS = PW.faqCats();
      FAQ = PW.publicPosts('faq', { member: me }).map(function (p) { return { cat: p.cls || '', q: p.title, a: p.body }; });
    } else FAQ = FAQ.map(function (f) { return { cat: CATS[f.c], q: f.q, a: f.a }; });
    if (bn) {
      BOARD.notice = bn.use !== false;
      NOTICES = PW.publicPosts('notice', { member: me }).map(function (p) { return { d: (p.created || '').slice(0, 10), t: p.title, b: p.body, h: !!p.html, n: !!p.pinned }; });
    }
  })();
  var TABS = ['faq', 'notice', 'inquiry'].filter(function (t) { return BOARD[t] !== false; });
  ['faq', 'notice'].forEach(function (t) { if (BOARD[t] === false) { $('#t-' + t).hidden = true; $('#p-' + t).remove(); } });
  function showTab() {
    var h = (location.hash || '').replace('#', '');
    if (TABS.indexOf(h) < 0) h = TABS[0];
    TABS.forEach(function (t) {
      var on = t === h;
      $('#p-' + t).hidden = !on;
      $('#t-' + t).setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (h === 'inquiry') { renderInqForm(); renderInqList(); }
  }
  $$('.tabs [data-tab]').forEach(function (b) {
    b.addEventListener('click', function () { location.hash = b.dataset.tab; });
  });
  window.addEventListener('hashchange', showTab);

  /* ---------- 자주 묻는 질문 ---------- */
  var cat = -1;
  function renderCats() {
    if (!$('#faqCats')) return;
    if (!CATS.length) { $('#faqCats').hidden = true; return; }
    var all = ['전체'].concat(CATS);
    $('#faqCats').innerHTML = all.map(function (n, i) {
      return '<label><input type="radio" name="faqcat" value="' + (i - 1) + '"' + (i - 1 === cat ? ' checked' : '') + '><span>' + esc(n) + '</span></label>';
    }).join('');
    $$('#faqCats input').forEach(function (r) { r.addEventListener('change', function () { cat = +r.value; renderFaq(); }); });
  }
  function renderFaq() {
    var q = $('#faqQ').value.trim().toLowerCase();
    var list = FAQ.filter(function (f) {
      return (cat < 0 || f.cat === CATS[cat]) && (!q || (f.q + ' ' + f.a).toLowerCase().indexOf(q) >= 0);
    });
    $('#faqList').innerHTML = list.length ? list.map(function (f) {
      return '<details><summary>' + (f.cat ? '<span class="hq-cat">' + esc(f.cat) + '</span>' : '') + '<span>' + esc(f.q) + '</span></summary><div class="hq-body"><p>' + esc(f.a) + '</p></div></details>';
    }).join('') : '<div class="empty"><b>찾는 질문이 없습니다</b>다른 말로 검색하시거나, 1:1 문의로 직접 물어봐 주십시오.<br><a class="btn btn--line" href="#inquiry">1:1 문의 쓰기</a></div>';
  }
  if ($('#faqQ')) $('#faqQ').addEventListener('input', renderFaq);

  /* ---------- 공지사항 ---------- */
  if ($('#noticeList')) $('#noticeList').innerHTML = NOTICES.length ? NOTICES.map(function (n) {
    return '<details><summary>' + (n.n ? '<span class="hq-new">NEW</span>' : '') + '<span>' + esc(n.t) + '</span><span class="hq-date">' + esc(n.d) + '</span></summary><div class="hq-body">' + (n.h && PW.safeHtml ? PW.safeHtml(n.b) : '<p>' + esc(n.b) + '</p>') + '</div></details>';
  }).join('') : '<div class="empty"><b>등록된 공지가 없습니다</b></div>';

  /* ---------- 1:1 문의 ---------- */
  var INQ_CATS = ['신청·입고', '요금·결제', '통관', '로켓그로스·N배송', '교환·반품', '기타'];
  var adminCats = PW.inquiryCats ? PW.inquiryCats() : []; if (adminCats.length) INQ_CATS = adminCats;   // 관리자 게시판관리 > 1:1문의 머릿글이 있으면 그것을 쓴다
  function renderInqForm() {
    var me = PW.me(), box = $('#inqForm');
    if (!me) {
      box.innerHTML = '<div class="panel"><div class="empty" style="padding:28px 8px"><b>로그인하면 1:1 문의를 쓸 수 있습니다</b>내 주문과 이어서 문의하면 담당자가 주문을 보고 바로 답해 드립니다.<br><a class="btn" href="login.html?next=' + encodeURIComponent('help.html#inquiry') + '">로그인</a></div></div>';
      return;
    }
    if ($('#inqSubmit', box)) return;           // 쓰는 중에는 다시 그리지 않음
    var orders = PW.myOrders(me.id);
    box.innerHTML = '<form class="panel" id="inqFm" novalidate><h2 class="panel__title">문의 쓰기</h2><div class="form-grid">' +
      '<div class="f"><label for="iCat">분류 <span class="req">*</span></label><select id="iCat">' + INQ_CATS.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select></div>' +
      '<div class="f"><label for="iOrder">관련 주문</label><select id="iOrder"><option value="">고르지 않음</option>' + orders.map(function (o) {
        var first = o.items[0] ? (o.items[0].name || '') : '';
        return '<option value="' + esc(o.id) + '">' + esc(o.id + ' · ' + UI.stName(o.status, o) + (first ? ' · ' + first : '')) + '</option>';
      }).join('') + '</select><small>주문을 고르면 그 주문의 대화로 이어집니다.</small></div>' +
      '<div class="f f--12"><div class="note"><i class="ph ph-info" aria-hidden="true"></i><span>주문을 고르면 그 주문의 대화로 이어져 주문 담당자가 답합니다. 고르지 않으면 일반 1:1 문의로 접수됩니다. 서비스 개선 의견은 <a href="suggest.html">제안하기</a>를 이용해 주십시오.</span></div></div>' +
      '<div class="f f--12"><label for="iTitle">제목 <span class="req">*</span></label><input type="text" id="iTitle" maxlength="60"></div>' +
      '<div class="f f--12"><label for="iText">내용 <span class="req">*</span></label><textarea id="iText" rows="5"></textarea></div>' +
      '</div><div class="actions"><button class="btn" id="inqSubmit" type="submit">문의 등록</button></div></form>';
    var pre = UI.qs('order');
    if (pre && $('#iOrder option[value="' + pre + '"]')) $('#iOrder').value = pre;
    $('#inqFm').addEventListener('submit', function (e) {
      e.preventDefault();
      var t = $('#iTitle'), x = $('#iText'), ok = true;
      UI.fieldError(t, t.value.trim() ? '' : '제목을 적어 주십시오.'); if (!t.value.trim()) ok = false;
      UI.fieldError(x, x.value.trim() ? '' : '내용을 적어 주십시오.'); if (!x.value.trim()) ok = false;
      if (!ok) return;
      var cat = $('#iCat').value, oid = $('#iOrder').value, title = t.value.trim(), text = x.value.trim();
      if (oid) {
        PW.addChat(oid, 'member', '[' + cat + '] ' + title + '\n' + text);
      } else {
        var m = PW.me(); m.inquiries = m.inquiries || [];
        m.inquiries.push({ id: 'i' + Date.now().toString(36), at: PW.now(), cat: cat, title: title, text: text, answer: '' });
        PW.save();
      }
      $('#inqFm').reset();
      UI.toast('문의를 등록했습니다. 답변이 달리면 알려 드립니다.');
      renderInqList();
    });
  }
  function msg(from, at, text) {
    var me = from === 'member';
    return '<div class="hq-msg' + (me ? ' hq-msg--me' : '') + '"><span>' + (me ? '나' : '포스트윙') + ' · ' + esc(at) + '</span><p>' + esc(text) + '</p></div>';
  }
  function renderInqList() {
    var me = PW.me(), box = $('#inqList');
    if (!me) { box.innerHTML = ''; return; }
    var html = '', n = 0;
    PW.myOrders(me.id).forEach(function (o) {
      var cs = PW.chats(o.id); if (!cs.length) return; n++;
      html += '<div class="hq-thread"><div class="hq-thread__head"><b>주문 ' + esc(o.id) + '</b><span>' + UI.chip(o.status) + ' <a class="btn btn--xs btn--line" href="order.html?id=' + encodeURIComponent(o.id) + '">주문 상세</a></span></div>' +
        cs.map(function (c) { return msg(c.from, c.at, c.text); }).join('') + '</div>';
    });
    (me.inquiries || []).slice().reverse().forEach(function (q) {
      n++;
      html += '<div class="hq-thread"><div class="hq-thread__head"><b>' + esc(q.title) + '</b><span class="chip chip--mute">' + esc(q.cat) + '</span></div>' +
        msg('member', q.at, q.text) + (q.answer ? msg('staff', q.answeredAt || q.at, q.answer) : '<p style="margin-top:10px;font-size:14px;color:var(--mute)">담당자가 확인하고 있습니다.</p>') + '</div>';
    });
    box.innerHTML = '<h2 class="panel__title" style="margin:28px 0 14px">내 문의</h2>' + (n ? html :
      '<div class="empty"><b>아직 남긴 문의가 없습니다</b>위 칸에 제목과 내용을 적어 등록하면 여기에 쌓입니다.</div>');
  }
  PW.on(function () { if ($('#p-inquiry') && !$('#p-inquiry').hidden) { renderInqForm(); renderInqList(); } });

  if ($('#faqList')) { renderCats(); renderFaq(); }
  showTab();
})();
