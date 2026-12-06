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
    { d: '2026-11-30', c: '이벤트', t: '결제대행 수수료 0%', b: '타오바오·1688 판매자 대금 결제대행 수수료를 받지 않습니다. 자세한 내용은 고객센터로 문의해 주십시오.' },
    { d: '2026-11-28', c: '안내', t: 'OEM/ODM 제조 대행', b: '중국 공장과 연결해 OEM/ODM 제조를 대행합니다. 상담은 고객센터로 문의해 주십시오.' },
    { d: '2026-11-25', c: '안내', t: '포스트윙 오픈 안내', b: '중국 현지 입고부터 보세창고, 통관, 쿠팡 로켓그로스·네이버 N배송 직출고까지 포스트윙이 한 곳에서 맡습니다. 회원가입을 하시면 중국 창고 사서함 주소가 바로 나옵니다.', n: 0 }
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
      FAQ = PW.publicPosts('faq', { member: me }).map(function (p) { return { cat: p.cls || '', q: p.title, a: p.body, ah: p.bodyHtml || '' }; });
    } else FAQ = FAQ.map(function (f) { return { cat: CATS[f.c], q: f.q, a: f.a }; });
    if (bn) {
      BOARD.notice = bn.use !== false;
      NOTICES = PW.publicPosts('notice', { member: me }).map(function (p) { return { id: p.id, c: p.cls || '', d: (p.created || '').slice(0, 10), t: p.title, b: p.body, h: !!p.html, n: !!p.pinned, w: p.author || '관리자', v: p.views || 0, f: (p.files || []).filter(function (x) { return x && (x.name || typeof x === 'string'); }) }; });
    }
  })();
  var TABS = ['faq', 'notice', 'inquiry'].filter(function (t) { return BOARD[t] !== false; });
  ['faq', 'notice'].forEach(function (t) { if (BOARD[t] === false) { $('#t-' + t).hidden = true; $('#p-' + t).remove(); } });
  function showTab() {
    var h = (location.hash || '').replace('#', '');
    if (h.indexOf('notice-') === 0) {
      var nid = decodeURIComponent(h.slice(7)), hit = NOTICES.filter(function (x) { return x.id === nid; })[0];
      h = 'notice';
      if (hit && ntOpen !== nid) { ntOpen = nid; if (PW.viewPost) { PW.viewPost(nid); hit.v = (hit.v || 0) + 1; } if (typeof renderNotice === 'function') renderNotice(); }
    }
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
      return '<details><summary>' + (f.cat ? '<span class="hq-cat">' + esc(f.cat) + '</span>' : '') + '<span>' + esc(f.q) + '</span></summary><div class="hq-body">' + (f.ah && PW.safeHtml ? PW.safeHtml(f.ah) : '<p>' + esc(f.a) + '</p>') + '</div></details>';
    }).join('') : '<div class="empty"><b>찾는 질문이 없습니다</b>다른 말로 검색하시거나, 1:1 문의로 직접 물어봐 주십시오.<br><a class="btn btn--line" href="#inquiry">1:1 문의 쓰기</a></div>';
  }
  if ($('#faqQ')) $('#faqQ').addEventListener('input', renderFaq);

  /* ---------- 공지사항: 제목 검색 · No/제목(첨부)/글쓴이/작성일/조회수 · 상단 고정 「공지」 ---------- */
  var ntOpen = '';
  function renderNotice() {
    var box = $('#noticeList'); if (!box) return;
    var qel = $('#ntQ'), q = qel ? qel.value.trim().toLowerCase() : '';
    var list = NOTICES.filter(function (n) { return !q || String(n.t).toLowerCase().indexOf(q) >= 0; });
    var normal = NOTICES.filter(function (n) { return !n.n; }), no = {}; normal.forEach(function (n, k) { no[n.id || n.t] = normal.length - k; });
    box.innerHTML = '<form class="hq-bar" id="ntFm"><input type="search" id="ntQ" placeholder="제목 검색" aria-label="공지 제목 검색" value="' + esc(qel ? qel.value : '') + '"><button class="btn btn--sm btn--ink" type="submit">검색</button></form>' +
      (list.length ? '<div class="table-wrap"><table class="table table--cards hq-tbl"><thead><tr><th>No</th><th>제목</th><th>글쓴이</th><th>작성일</th><th class="num">조회수</th></tr></thead><tbody>' + list.map(function (n) {
        var key = n.id || n.t, open = ntOpen === key;
        return '<tr' + (n.n ? ' class="is-pin"' : '') + '><td data-th="No">' + (n.n ? '<span class="hq-new">공지</span>' : no[key]) + '</td><td data-th="제목" class="hq-t"><button type="button" class="hq-link" data-nt="' + esc(key) + '" aria-expanded="' + open + '">' + (n.c ? '<b class="nt-tag">' + esc(n.c) + '</b>' : '') + esc(n.t) + (n.f && n.f.length ? ' <i class="ph ph-paperclip" aria-label="첨부 ' + n.f.length + '개"></i>' : '') + '</button></td>' +
          '<td data-th="글쓴이">' + esc(n.w) + '</td><td data-th="작성일">' + esc(n.d) + '</td><td data-th="조회수" class="num">' + (n.v || 0).toLocaleString('ko-KR') + '</td></tr>' +
          (open ? '<tr class="hq-open"><td colspan="5"><div class="hq-body" style="padding:14px 6px">' + (n.h && PW.safeHtml ? PW.safeHtml(n.b) : '<p style="white-space:pre-wrap">' + esc(n.b) + '</p>') +
            (n.f && n.f.length ? '<p class="hq-files"><b>첨부</b> ' + n.f.map(function (x) { var nm = typeof x === 'string' ? x : x.name; return x.data ? '<a href="' + esc(x.data) + '" download="' + esc(nm) + '"><i class="ph ph-download-simple" aria-hidden="true"></i> ' + esc(nm) + '</a>' : '<span><i class="ph ph-paperclip" aria-hidden="true"></i> ' + esc(nm) + '</span>'; }).join(' ') + '</p>' : '') + '</div></td></tr>' : '');
      }).join('') + '</tbody></table></div>' : '<div class="empty"><b>' + (NOTICES.length ? '검색된 공지가 없습니다' : '등록된 공지가 없습니다') + '</b></div>');
  }
  if ($('#noticeList')) {
    $('#noticeList').addEventListener('submit', function (e) { e.preventDefault(); renderNotice(); });
    $('#noticeList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-nt]'); if (!b) return;
      var key = b.dataset.nt; ntOpen = ntOpen === key ? '' : key;
      if (ntOpen) { var n = NOTICES.filter(function (x) { return (x.id || x.t) === key; })[0]; if (n && n.id && PW.viewPost) { PW.viewPost(n.id); n.v = (n.v || 0) + 1; } }
      renderNotice();
    });
    renderNotice();
  }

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
      '<div class="f"><label for="iOrder">주문번호</label><div style="display:flex;gap:6px"><input type="text" id="iOrder" maxlength="20" placeholder="주문번호 직접 입력" style="min-width:0"><button type="button" class="btn btn--sm btn--ink" id="iOrderBtn" style="flex:none">주문정보 불러오기</button></div><small>주문번호를 적으면 문의에 그 주문이 함께 남습니다.</small></div>' +
      '<div class="f f--12"><label for="iTitle">제목 <span class="req">*</span></label><input type="text" id="iTitle" maxlength="60"></div>' +
      '<div class="f f--12"><label for="iText">내용 <span class="req">*</span></label><textarea id="iText" rows="5"></textarea></div>' +
      '<div class="f f--12"><label for="iFile">파일 첨부</label><input type="file" id="iFile" accept="image/*,.pdf,application/pdf" multiple><small>이미지·PDF, 파일마다 5MB 이하 (시안: 파일 이름과 크기만 남습니다)</small></div>' +
      '</div><div class="actions"><button class="btn" id="inqSubmit" type="submit">문의 등록</button></div></form>';
    var pre = UI.qs('order');
    if (pre && orders.some(function (o) { return o.id === pre; })) $('#iOrder').value = pre;
    $('#iOrderBtn').addEventListener('click', function () {
      var m = UI.modal('주문정보 불러오기', orders.length ? '<div class="table-wrap" style="max-height:50vh;overflow:auto"><table class="table table--cards"><thead><tr><th>주문번호</th><th>상태</th><th>상품</th><th></th></tr></thead><tbody>' + orders.map(function (o) {
        var first = o.items[0] ? (o.items[0].name || '') : '';
        return '<tr><td data-th="주문번호"><b>' + esc(o.id) + '</b></td><td data-th="상태">' + esc(UI.stName(o.status, o)) + '</td><td data-th="상품">' + esc(first) + (o.items.length > 1 ? ' 외 ' + (o.items.length - 1) : '') + '</td><td data-th=""><button type="button" class="btn btn--xs" data-io="' + esc(o.id) + '">선택</button></td></tr>';
      }).join('') + '</tbody></table></div>' : '<div class="empty"><b>불러올 주문이 없습니다</b></div>');
      m.addEventListener('click', function (e) { var b = e.target.closest('[data-io]'); if (b) { $('#iOrder').value = b.dataset.io; UI.fieldError($('#iOrder'), ''); m.close(); } });
    });
    $('#inqFm').addEventListener('submit', function (e) {
      e.preventDefault();
      var t = $('#iTitle'), x = $('#iText'), ok = true;
      UI.fieldError(t, t.value.trim() ? '' : '제목을 적어 주십시오.'); if (!t.value.trim()) ok = false;
      UI.fieldError(x, x.value.trim() ? '' : '내용을 적어 주십시오.'); if (!x.value.trim()) ok = false;
      if (!ok) return;
      var cat = $('#iCat').value, oid = $('#iOrder').value.trim().toUpperCase(), title = t.value.trim(), text = x.value.trim();
      if (oid && !orders.some(function (o) { return o.id === oid; })) { UI.fieldError($('#iOrder'), '내 주문에 없는 주문번호입니다. 「주문정보 불러오기」로 골라 주십시오.'); return; }
      UI.fieldError($('#iOrder'), '');
      var files = [].slice.call($('#iFile').files || []), big = files.filter(function (f) { return f.size > 5 * 1024 * 1024; })[0];
      if (big) { UI.fieldError($('#iFile'), big.name + ' 파일이 5MB 를 넘습니다.'); return; }
      if (files.some(function (f) { return !/^image\//.test(f.type) && !/\.pdf$/i.test(f.name); })) { UI.fieldError($('#iFile'), '이미지와 PDF 파일만 첨부할 수 있습니다.'); return; }
      UI.fieldError($('#iFile'), '');
      if (!window.confirm('해당 내용을 등록 하시겠습니까?')) return;
      var fl = files.map(function (f) { return { name: f.name, size: f.size }; });
      var r = PW.addInquiry ? PW.addInquiry(PW.me().id, { cat: cat, title: title, text: text, files: fl, orderId: oid || undefined }) : null;
      if (!r || !r.ok) { UI.toast((r && r.why) || '문의를 등록하지 못했습니다.'); return; }
      if (oid) { var mq = (PW.me().inquiries || []).filter(function (q) { return q.id === r.id; })[0]; if (mq) { mq.orderId = oid; PW.save(); } }
      $('#inqFm').reset();
      UI.toast('문의를 등록했습니다. 답변이 달리면 알려 드립니다.');
      renderInqList();
    });
  }
  function msg(from, at, text) {
    var me = from === 'member';
    return '<div class="hq-msg' + (me ? ' hq-msg--me' : '') + '"><span>' + (me ? '나' : '포스트윙') + ' · ' + esc(at) + '</span><p>' + esc(text) + '</p></div>';
  }
  /* 1:1문의 목록(아름): 분류 칩 + 제목 검색, No/제목[말머리·답글 수·첨부]/글쓴이/상태(문의중→확인중→답변완료)/작성일/조회수. 제목을 누르면 상세 + 댓글 달기 */
  var iq = { cat: '', q: '', open: '' };
  function answersOf(q) { return (q.answers && q.answers.length) ? q.answers : (q.answer ? [{ author: '포스트윙', text: q.answer, at: q.answeredAt || '' }] : []); }
  function renderInqList() {
    var me = PW.me(), box = $('#inqList');
    if (!me) { box.innerHTML = ''; return; }
    var all = (me.inquiries || []).slice().sort(function (a, b) { return String(a.at).localeCompare(String(b.at)); }); var noOf = {}; all.forEach(function (q, k) { noOf[q.id] = k + 1; });
    var list = all.filter(function (q) { return (!iq.cat || q.cat === iq.cat) && (!iq.q || String(q.title).toLowerCase().indexOf(iq.q.toLowerCase()) >= 0); }).reverse();
    var cats = [''].concat(INQ_CATS);
    var html = '<h2 class="panel__title" style="margin:28px 0 14px">내 문의</h2>' +
      '<div class="seg" id="iqCats" role="radiogroup" aria-label="문의 분류">' + cats.map(function (c) { return '<label><input type="radio" name="iqcat" value="' + esc(c) + '"' + (c === iq.cat ? ' checked' : '') + '><span>' + esc(c || '전체') + '</span></label>'; }).join('') + '</div>' +
      '<form class="hq-bar" id="iqFm"><input type="search" id="iqQ" placeholder="제목 검색" aria-label="문의 제목 검색" value="' + esc(iq.q) + '"><button class="btn btn--sm btn--ink" type="submit">검색</button></form>';
    html += list.length ? '<div class="table-wrap"><table class="table table--cards hq-tbl"><thead><tr><th>No</th><th>제목</th><th>글쓴이</th><th>상태</th><th>작성일</th><th class="num">조회수</th></tr></thead><tbody>' + list.map(function (q) {
      var an = answersOf(q), cm = q.comments || [], n = an.length + cm.length, open = iq.open === q.id, st = PW.inquiryState ? PW.inquiryState(q) : (q.answer ? '답변완료' : '문의중');
      var talk = an.map(function (a) { return { from: 'staff', at: a.at, text: a.text, html: a.html }; }).concat(cm.map(function (c) { return { from: 'member', at: c.at, text: c.text }; })).sort(function (a, b) { return String(a.at).localeCompare(String(b.at)); });
      return '<tr><td data-th="No">' + noOf[q.id] + '</td><td data-th="제목" class="hq-t"><button type="button" class="hq-link" data-iq="' + esc(q.id) + '" aria-expanded="' + open + '"><span class="hq-cat">' + esc(q.cat || '기타') + '</span> ' + esc(q.title) + (n ? ' <b class="hq-n">[' + n + ']</b>' : '') + ((q.files || []).length ? ' <i class="ph ph-paperclip" aria-label="첨부"></i>' : '') + '</button></td>' +
        '<td data-th="글쓴이">' + esc(me.name) + '</td><td data-th="상태"><span class="chip chip--' + (st === '답변완료' ? 'done' : st === '확인중' ? 'go' : 'wait') + '">' + esc(st) + '</span></td><td data-th="작성일">' + esc(String(q.at || '').slice(0, 10)) + '</td><td data-th="조회수" class="num">' + (q.views || 0) + '</td></tr>' +
        (open ? '<tr class="hq-open"><td colspan="6"><div class="hq-thread" style="border:0;padding:8px 2px">' + (q.orderId ? '<p style="font-size:14px;margin-bottom:6px">주문번호 : <a href="order.html?id=' + encodeURIComponent(q.orderId) + '"><b>' + esc(q.orderId) + '</b></a></p>' : '') +
          (q.html && PW.safeHtml ? '<div class="hq-msg hq-msg--me"><span>나 · ' + esc(q.at) + '</span><div class="hq-html">' + PW.safeHtml(q.html) + '</div></div>' : msg('member', q.at, q.text)) +
          ((q.files || []).length ? '<p class="hq-files"><b>첨부</b> ' + q.files.map(function (f) { return '<span><i class="ph ph-paperclip" aria-hidden="true"></i> ' + esc(f.name) + (f.size ? ' (' + Math.max(1, Math.round(f.size / 1024)).toLocaleString('ko-KR') + 'KB)' : '') + '</span>'; }).join(' ') + '</p>' : '') +
          talk.map(function (c) { return c.html && PW.safeHtml ? '<div class="hq-msg"><span>포스트윙 · ' + esc(c.at) + '</span><div class="hq-html">' + PW.safeHtml(c.html) + '</div></div>' : msg(c.from, c.at, c.text); }).join('') +
          (talk.length ? '' : '<p style="margin-top:10px;font-size:14px;color:var(--mute)">담당자가 확인하고 있습니다.</p>') +
          '<div class="hq-cmt"><label class="sr" for="iqC_' + esc(q.id) + '">댓글</label><textarea id="iqC_' + esc(q.id) + '" rows="2" placeholder="댓글 달기"></textarea><button type="button" class="btn btn--sm" data-iqc="' + esc(q.id) + '">댓글 달기</button></div></div></td></tr>' : '');
    }).join('') + '</tbody></table></div>' : '<div class="empty"><b>' + (all.length ? '검색된 문의가 없습니다' : '아직 남긴 문의가 없습니다') + '</b>' + (all.length ? '' : '위 칸에 제목과 내용을 적어 등록하면 여기에 쌓입니다.') + '</div>';
    /* 주문 상세에서 남긴 주문문의는 아래에 따로(우리 것 — 아름에는 없어 끝에 둠) */
    var oh = '';
    PW.myOrders(me.id).forEach(function (o) {
      var cs = PW.chats(o.id); if (!cs.length) return;
      oh += '<div class="hq-thread"><div class="hq-thread__head"><b>주문 ' + esc(o.id) + '</b><span>' + UI.chip(o.status) + ' <a class="btn btn--xs btn--line" href="order.html?id=' + encodeURIComponent(o.id) + '">주문 상세</a></span></div>' +
        cs.map(function (c) { return c.html && PW.safeHtml && c.from !== 'member' ? '<div class="hq-msg"><span>포스트윙 · ' + esc(c.at) + '</span><div class="hq-html">' + PW.safeHtml(c.html) + '</div></div>' : msg(c.from, c.at, c.text); }).join('') + '</div>';
    });
    box.innerHTML = html + (oh ? '<h2 class="panel__title" style="margin:28px 0 14px">주문 문의</h2>' + oh : '');
  }
  if ($('#inqList')) {
    $('#inqList').addEventListener('change', function (e) { if (e.target.name === 'iqcat') { iq.cat = e.target.value; renderInqList(); } });
    $('#inqList').addEventListener('submit', function (e) { e.preventDefault(); iq.q = $('#iqQ').value.trim(); renderInqList(); });
    $('#inqList').addEventListener('click', function (e) {
      var me = PW.me(), b = e.target.closest('[data-iq]'), c = e.target.closest('[data-iqc]'), q;
      if (b) {
        iq.open = iq.open === b.dataset.iq ? '' : b.dataset.iq;
        if (iq.open) { q = (me.inquiries || []).filter(function (x) { return x.id === iq.open; })[0]; if (q) { q.views = (q.views || 0) + 1; PW.save(); return; } }   // 저장하면 PW.on 이 다시 그림
        renderInqList(); return;
      }
      if (c) {
        var ta = $('#iqC_' + c.dataset.iqc), v = ta.value.trim();
        if (!v) { UI.toast('내용을 입력하십시오.'); ta.focus(); return; }
        q = (me.inquiries || []).filter(function (x) { return x.id === c.dataset.iqc; })[0]; if (!q) return;
        /* 공용 함수로 저장: 답변 뒤에 달린 고객 댓글이면 상태가 다시 「문의중」으로 돌아가 관리자 1:1문의에 뜬다 */
        if (PW.addInquiryComment) { var cr = PW.addInquiryComment(PW.me().id, q.id, v); if (!cr.ok) { UI.toast(cr.why || '댓글을 등록하지 못했습니다.'); return; } }
        else { q.comments = q.comments || []; q.comments.push({ id: 'cm' + Date.now().toString(36), from: 'member', text: v, at: PW.now() }); PW.save(); }
        UI.toast('댓글을 등록했습니다.'); renderInqList();
      }
    });
  }
  PW.on(function () { if ($('#p-inquiry') && !$('#p-inquiry').hidden) { renderInqForm(); renderInqList(); } });

  if ($('#faqList')) { renderCats(); renderFaq(); }
  showTab();
})();
