/* 회사소개: 이용약관 / 개인정보 처리방침 / 사이트맵 (주소 #terms #privacy #sitemap) */
(function () {
  'use strict';
  var $ = UI.$, esc = UI.esc;
  var DRAFT = '<div class="note note--warn" style="margin-bottom:14px"><i class="ph ph-warning" aria-hidden="true"></i><span>초안: 법률 검토 전</span></div>';
  function clauses(list) { return '<div class="cl">' + list.map(function (c) { return '<h3>' + c[0] + '</h3><p>' + c[1] + '</p>'; }).join('') + '</div>'; }
  /* 관리자가 페이지 관리에서 쓴 글이 있으면 그것을 보임 (PW.pageHtml 이 위험한 태그·속성을 걸러 줌) */
  function page(slug) { var h = PW.pageHtml ? PW.pageHtml(slug) : ''; return String(h).trim() ? '<div class="cl">' + h + '</div>' : ''; }
  var NAV = [
    ['이용안내', [['배송대행 이용 방법', 'guide.html#delivery'], ['구매대행 이용 방법', 'guide.html#buy'], ['로켓그로스·N배송 직출고', 'guide.html#direct'], ['타오바오 주소 입력 방법', 'address.html'], ['국제운임', 'rates.html'], ['부가서비스', 'addons.html'], ['관·부가세 안내', 'guide.html#tax'], ['수입 금지 품목', 'guide.html#banned'], ['폐기·검역 안내', 'guide.html#disposal'], ['교환·반품 안내', 'guide.html#return'], ['재고 관리 시스템', 'guide.html#stock'], ['노데이터 처리 방법', 'guide.html#nodata']]],
    ['배송대행', [['배송대행 신청', 'apply.html'], ['엑셀 대량 등록', 'bulk.html']]],
    ['구매대행', [['구매대행 신청', 'buy.html'], ['등록 상품 관리', 'regpro.html'], ['등록 상품 엑셀 등록', 'regpro.html#excel']]],
    ['재고관리', [['재고 신청', 'stock.html'], ['재고 목록', 'stock.html#list']]],
    ['미니몰', [['상품 목록', 'mall.html'], ['장바구니', 'cart.html']]],
    ['쿠팡로켓/N배송', [['로켓그로스 직출고 이용 방법', 'direct.html#rocket'], ['N배송 직출고 이용 방법', 'direct.html#nbae']]],
    ['1688 구매대행', [['상품 검색', 's1688.html'], ['장바구니', 'cart.html#1688']]],
    ['고객센터', [['공지사항', 'help.html#notice'], ['자주 하는 질문', 'help.html#faq'], ['이용후기', 'review.html'], ['노데이터', 'nodata.html'], ['통관 조회', 'customs.html'], ['배송 조회', 'track.html']]],
    ['마이페이지', [['주문 신청 현황', 'mypage.html'], ['결제 관리', 'pay.html'], ['예치금', 'deposit.html'], ['쿠폰', 'coupon.html'], ['쪽지', 'note.html'], ['1:1 문의', 'help.html#inquiry'], ['알림함', 'inbox.html'], ['회원정보 수정', 'member.html']]],
    ['회사소개', [['이용약관', 'about.html#terms'], ['개인정보 처리방침', 'about.html#privacy'], ['사이트맵', 'about.html#sitemap']]]
  ];
  function company() {
    var c = (PW.db.settings || {}).company || {}, rows = [['상호', c.name], ['대표자', c.ceo], ['사업자등록번호', c.bizNo], ['주소', c.addr], ['전화', c.tel], ['고객센터', c.cs], ['이메일', c.email]].filter(function (r) { return r[1]; });
    return (page('company') || '<div class="cl"><p>포스트윙은 중국에서 산 상품을 한국의 집·쿠팡 로켓그로스·네이버 N배송 물류센터까지 한 번에 보내 드리는 배송대행·구매대행 서비스입니다. 중국 창고 입고부터 검수·포장·통관·국내 배송까지 진행 상황을 주문 신청 현황에서 확인할 수 있습니다.</p></div>') +
      (rows.length ? '<dl class="dl" style="margin-top:16px">' + rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>' : '') +
      '<div class="actions" style="justify-content:flex-start;margin-top:16px"><a class="btn btn--sm" href="guide.html">이용안내</a><a class="btn btn--sm btn--line" href="help.html">고객센터</a></div>';
  }
  var TABS = [
    { id: 'company', name: '회사소개', html: company },
    { id: 'terms', name: '이용약관', html: function () { return page('terms') || DRAFT + clauses([
      ['제1조 (목적)', '이 약관은 주식회사 포스트윙(대표 김지은, 이하 "회사")이 제공하는 중국발 배송대행·구매대행 서비스의 이용 조건과 절차, 회사와 회원의 권리와 의무를 정합니다.'],
      ['제2조 (정의)', '"회원"은 이 약관에 동의하고 가입한 사람, "사서함"은 회원마다 부여하는 창고 식별 번호, "배송대행"은 회원이 산 상품을 회사 창고로 받아 한국으로 보내는 일을 말합니다.'],
      ['제3조 (약관의 효력과 변경)', '이 약관은 사이트에 게시하여 효력이 생기며, 바뀌는 경우 적용일 전에 공지합니다.'],
      ['제4조 (회원가입과 탈퇴)', '회원은 정해진 정보를 적어 가입하며, 언제든 탈퇴를 신청할 수 있습니다. 탈퇴 처리는 회사 확인 뒤 마무리됩니다.'],
      ['제5조 (서비스 내용)', '회사는 중국 창고 입고, 검수, 포장, 통관, 국내 배송 또는 직출고와 구매대행을 제공합니다.'],
      ['제6조 (신청과 수정)', '신청서는 상품이 창고에 도착하기 전까지 고칠 수 있으며, 도착 뒤에는 회사에 문의해야 합니다.'],
      ['제7조 (요금과 결제)', '배송비는 창고에서 잰 무게와 크기로 정해지며, 결제가 확인된 뒤 출고합니다. 요금은 요금 화면의 기준을 따릅니다.'],
      ['제8조 (통관과 세금)', '관세와 부가세 등 수입 세금은 회원이 부담하며, 통관에 필요한 정보는 회원이 정확히 적어야 합니다.'],
      ['제9조 (수입 금지 품목)', '법령으로 수입이 금지되거나 제한된 상품은 접수와 배송이 거절될 수 있습니다.'],
      ['제10조 (교환·반품·폐기)', '교환과 반품은 판매자의 동의가 필요하며, 통관이 불가능한 상품은 폐기될 수 있습니다.'],
      ['제11조 (보관과 방치 화물)', '정해진 기간 안에 찾아가지 않거나 결제하지 않은 화물은 별도 안내 뒤 처리될 수 있습니다.'],
      ['제12조 (손해배상과 면책)', '회사의 잘못으로 상품이 분실되거나 파손된 경우 회사가 정한 기준으로 배상하며, 천재지변이나 통관 지연 등 회사가 막을 수 없는 일은 책임을 지지 않습니다.'],
      ['제13조 (분쟁 해결)', '분쟁은 먼저 협의하여 풀고, 풀리지 않으면 관련 법령에 따릅니다.']]); } },
    { id: 'privacy', name: '개인정보 처리방침', html: function () { return page('privacy') || DRAFT + clauses([
      ['1. 수집하는 개인정보', '이름, 연락처, 이메일, 주소, 개인통관고유부호 또는 사업자등록번호를 가입과 통관, 배송을 위해 수집합니다.'],
      ['2. 이용 목적', '회원 확인, 주문 처리, 통관 신고, 배송, 요금 결제, 고객 문의 응대에 사용합니다.'],
      ['3. 보유와 이용 기간', '회원 탈퇴 때까지 보관하며, 법령이 따로 정한 기간이 있으면 그 기간 동안 보관한 뒤 파기합니다.'],
      ['4. 제3자 제공', '통관과 배송에 필요한 범위에서 관세사, 운송사 등에 제공하며, 그 밖에는 동의 없이 제공하지 않습니다.'],
      ['5. 처리 위탁', '문자 발송, 결제, 배송 등 일부 업무를 외부 업체에 맡길 수 있으며, 맡길 때 안전하게 관리하도록 합니다.'],
      ['6. 이용자의 권리', '회원은 언제든 자신의 정보를 보고 고치거나 삭제를 요청할 수 있습니다.'],
      ['7. 안전성 확보 조치', '접근 권한 관리와 암호화 등 필요한 보호 조치를 합니다.'],
      ['8. 개인정보 보호책임자', '대표 김지은이 책임자로서 문의를 받습니다.']]); } },
    { id: 'sitemap', name: '사이트맵', html: function () { return '<div class="sm">' + NAV.map(function (g) { return '<div><h3>' + esc(g[0]) + '</h3>' + g[1].map(function (l) { return '<a href="' + l[1] + '">' + esc(l[0]) + '</a>'; }).join('') + '</div>'; }).join('') + '</div>'; } }
  ];
  $('#tabs').innerHTML = TABS.map(function (t) { return '<a href="#' + t.id + '" role="tab" id="tab-' + t.id + '">' + t.name + '</a>'; }).join('');
  function show() {
    var id = location.hash.replace('#', ''); if (!TABS.some(function (t) { return t.id === id; })) id = 'company';
    var t = TABS.filter(function (x) { return x.id === id; })[0];
    TABS.forEach(function (x) { var a = $('#tab-' + x.id); a.setAttribute('aria-selected', String(x.id === id)); if (x.id === id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    $('#body').innerHTML = '<section class="panel"><h2 class="panel__title">' + t.name + '</h2>' + t.html() + '</section>';
    document.title = t.name + ' | 포스트윙';
  }
  window.addEventListener('hashchange', show); show();
})();
