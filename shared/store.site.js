/* 포스트윙 공용 자료 — 사이트 확장: 게시판·배너·팝업·페이지·미니몰·출항일정·통계 (store.js 뒤에 자동으로 불림)
   db.boards / db.posts / db.banners / db.popups / db.pages / db.mall / db.mallCats / db.recoms / db.shopSites / db.shopCats / db.events
   settings.schedule[] = {centerId, methodId, days[0=일..6=토], memo, etaDays, closed[날짜]}  ← 고객 화면(track.js)이 읽는 칸(methodId, days)은 그대로
   통계: PW.stats.orders / members / memberMonthly / workers / workerLog */
(function (root) {
  'use strict';
  var PW = root.PW;
  var _ = function () { return PW._; };
  function pad(n) { return String(n).length < 2 ? '0' + n : String(n); }
  function dstr(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function pd(s) { var p = String(s).slice(0, 10).split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(s, n) { var d = pd(s); d.setDate(d.getDate() + n); return dstr(d); }
  PW.dateAdd = addDays;

  /* FAQ 분류(아름 글자 그대로) · 옛 기본 분류 → 새 분류 */
  var FAQ_CLS = ['회원가입', '배송대행 신청', '합포장 신청', '해외반품 신청', '입/출고 및 배송', '서비스 비용', '통관 및 관/부가세', '보상'];
  var FAQ_OLD = ['신청·입고', '요금·결제', '통관', '로켓그로스·N배송', '교환·반품'];
  var FAQ_MOVE = ['배송대행 신청', '서비스 비용', '통관 및 관/부가세', '입/출고 및 배송', '해외반품 신청'];
  var FAQ_BY_TITLE = { '처음 이용하는데 어떻게 시작하나요?': '회원가입', '상품이 창고에 도착했는지 어떻게 알 수 있나요?': '입/출고 및 배송', '신청서에 없는 송장번호의 화물(노데이터)이 창고에 도착하면요?': '입/출고 및 배송',
    '여러 판매자에게 산 상품을 한 번에 보낼 수 있나요?': '합포장 신청', '상품이 파손되었거나 수량이 다르면요?': '보상' };
  var GUIDE_STUB = {
    'guide-delivery': '<ol><li>회원가입</li><li>내 중국 창고 주소 확인</li><li>중국 쇼핑몰에서 구매</li><li>배송대행 신청서 작성</li><li>입고·검품</li><li>배송비 결제</li><li>통관</li><li>국내 배송 또는 직출고</li></ol>',
    'guide-buy': '<p>구매대행은 상품 링크와 수량을 알려 주시면 견적을 보내 드리고, 결제하시면 대신 구매합니다.</p>',
    'guide-tax': '<p>수입 상품에는 품목별 관세와 부가세 10% 가 붙습니다. 개인 목록통관 한도 안의 상품은 면제됩니다.</p>',
    'guide-banned': '<p>총포·도검, 마약류, 위조품, 식물·동물 검역 대상 등은 수입할 수 없습니다.</p>',
    'disposal': '<p>검역 대상 상품은 검역에 걸리면 반송이 어려워 폐기될 수 있습니다.</p>',
    'guide-return': '<p>입고 뒤 반품이 필요하면 신청 현황의 주문 상세에서 반품을 신청하십시오. 반품 비용은 따로 청구됩니다.</p>',
    'stock-system': '<p>재고로 보관할 상품은 재고신청으로 등록하고, 필요할 때 배송을 신청합니다.</p>',
    'nodata': '<p>신청서와 연결되지 않은 화물은 노데이터로 올라갑니다. 마이페이지의 노데이터에서 내 것을 찾아 연결해 주십시오.</p>'
  };
  /* ================= 가짜 기본 자료 ================= */
  PW.ensure(function (db) {
    var u = _().uid, ago = _().ago;
    // 예전 이름 옮기기: 미니몰 상품은 db.mall, 이용후기는 db.reviews
    if (db.mallItems && !db.mall) { db.mall = db.mallItems; delete db.mallItems; }
    if (db.posts && !db.reviews) { db.reviews = db.posts.filter(function (x) { return x.board === 'review'; }); db.posts = db.posts.filter(function (x) { return x.board !== 'review'; }); }
    if (!db.settings.workerIds) db.settings.workerIds = { '관리자': 'admin', '王芳': 'wangfang', '李强': 'liqiang' };
    // 출항 일정: 예전 자료에 새 칸 채우기
    var eta = { SEA: 7, AIR: 3, LCL: 10 }, memo = { SEA: '평일 오전 10시, 주말 오후 1시 출발', AIR: '오후 3시 마감', LCL: '' };
    (db.settings.schedule || []).forEach(function (s) {
      if (!s.centerId) s.centerId = (db.settings.centers[0] || {}).id || 'WH';
      if (s.memo === undefined) s.memo = memo[s.methodId] || '';
      if (s.etaDays === undefined) s.etaDays = eta[s.methodId] || 7;
      if (!s.closed) s.closed = [];
    });
    // 이전 자료 채우기(바뀌지 않는 번호): 이벤트·팝업·미니몰 카테고리 No
    ['events', 'popups', 'mallCats'].forEach(function (k) {
      var list = db[k] || [], max = list.reduce(function (m, x) { return Math.max(m, x.no || 0); }, 0);
      list.slice().sort(function (a, b) { return String(a.created || '').localeCompare(String(b.created || '')); }).forEach(function (x) { if (!x.no) x.no = ++max; });
    });
    // 4차: FAQ 분류를 아름 8개로(q7 표2-11 · q8 표2-83). 분류가 우리 옛 기본값 그대로일 때만 한 번 바꾸고, 그 분류의 글은 새 분류로 옮김(관리자가 고친 분류는 건드리지 않음)
    if (db.boards && !db._faqCls8) {
      db._faqCls8 = true;
      var fb = db.boards.filter(function (x) { return x.code === 'faq'; })[0];
      if (fb && (fb.classes || []).join('|') === FAQ_OLD.join('|')) {
        fb.classes = FAQ_CLS.slice();
        (db.posts || []).forEach(function (p) { if (p.board !== 'faq') return; var k = FAQ_OLD.indexOf(p.cls); if (k < 0) return; p.cls = FAQ_BY_TITLE[p.title] || FAQ_MOVE[k]; });
      }
    }
    // 4차: 이용안내 탭의 페이지 글이 한두 줄짜리 처음 글 그대로면 비워 둔다 → 고객 이용안내 화면이 단계별 기본 안내를 보임(q8 표2-101). 관리자가 글을 쓰면 그 글이 보임
    if (db.pages && !db._pgGuideBlank) {
      db._pgGuideBlank = true;
      db.pages.forEach(function (pg) { if (GUIDE_STUB[pg.slug] && pg.body === GUIDE_STUB[pg.slug]) pg.body = ''; });
    }
    if (db.mall && !db.seq) db.seq = {};
    if (db.mall) { db.seq.mallItem = Math.max(db.seq.mallItem || 0, db.mall.reduce(function (m, x) { return Math.max(m, x.no || 0); }, 0)); var seenNo = {}; db.mall.forEach(function (x) { if (!x.no || seenNo[x.no]) x.no = ++db.seq.mallItem; seenNo[x.no] = 1; }); }
    if (db.boards) return;
    // 게시판
    function B(code, name, type, o) {
      var b = { code: code, name: name, type: type, secret: false, useClass: false, classes: [], useState: false, states: [], writeAuth: false, viewAuth: 'ALL', commentAuth: false,
        no: 0, pageSize: 10, noticeCnt: 5, fileMB: 0, defaultOn: false, defaultText: '', use: true, system: false, seq: 0, order: 0 };
      Object.keys(o || {}).forEach(function (k) { b[k] = o[k]; });
      return b;
    }
    var INQ = ['신청·입고', '요금·결제', '통관', '로켓그로스·N배송', '교환·반품', '기타'];
    db.boards = [
      B('qna', '1:1문의', 'ONE', { useClass: true, classes: INQ, useState: true, states: ['문의중', '확인중', '답변완료'], writeAuth: true, viewAuth: 'MEMBER', commentAuth: true, fileMB: 2, system: true, order: 1, no: 2 }),
      B('notice', '공지사항', 'NORMAL', { order: 2, system: true, no: 1 }),
      B('suggest', '서비스 문의/제안하기', 'ONE', { secret: true, writeAuth: true, viewAuth: 'MEMBER', order: 3, no: 6 }),
      B('review', '이용후기', 'REVIEW', { writeAuth: true, viewAuth: 'MEMBER', commentAuth: true, order: 4, no: 4 }),
      B('faq', '자주하는질문(FAQ)', 'FAQ', { useClass: true, classes: FAQ_CLS.slice(), noticeCnt: 0, order: 5, system: true, no: 3 })
    ];
    db.posts = []; db.reviews = [];
    var FAQ = [
      [0, '처음 이용하는데 어떻게 시작하나요?', '회원가입을 하시면 중국 창고 사서함 주소가 바로 나옵니다. 그 주소를 타오바오·1688 등 중국 쇼핑몰의 배송지로 적어 상품을 사시고, 포스트윙에서 배송대행 신청서를 쓰시면 됩니다.'],
      [0, '신청서에 중국 송장번호를 꼭 적어야 하나요?', '적어 주셔야 창고에 상품이 도착했을 때 어느 신청서의 상품인지 바로 맞춰 입고 처리합니다. 아직 송장번호가 없으면 "임시 저장"으로 두었다가 송장번호가 나오면 적고 "접수 신청"을 누르십시오.'],
      [0, '임시 저장과 접수 신청은 무엇이 다른가요?', '임시 저장은 고객님이 계속 고칠 수 있는 상태이고, 접수 신청을 하면 창고가 입고를 준비합니다. 접수 신청 뒤에도 입고 전이면 임시 저장으로 되돌려 고치거나 취소할 수 있습니다.'],
      [0, '상품이 창고에 도착했는지 어떻게 알 수 있나요?', '배송 조회 화면에 중국 송장번호나 주문번호를 넣으면 상품별로 입고 여부가 보입니다. 마이페이지의 신청 현황에서도 같은 단계를 볼 수 있고, 모든 상품이 도착하면 알림이 갑니다.'],
      [0, '신청서에 없는 송장번호의 화물(노데이터)이 창고에 도착하면요?', '신청서와 연결되지 않은 화물은 "노데이터" 목록에 올라갑니다. 마이페이지의 노데이터에서 내 것을 찾아 신청서와 연결해 주십시오. 신청서에 같은 송장번호가 있으면 자동으로 이어집니다.'],
      [0, '여러 판매자에게 산 상품을 한 번에 보낼 수 있나요?', '한 신청서에 상품을 여러 줄 넣으시면 창고에서 합쳐 포장합니다. 이미 따로 신청한 건은 입고 완료까지, 비용이 청구되기 전이면 묶거나 나눌 수 있습니다.'],
      [1, '배송비는 어떻게 계산되나요?', '창고에서 상품을 포장해 실제로 잰 무게(항공은 부피 무게 포함)로 계산합니다. 계산이 끝나면 상태가 "결제대기"로 바뀌고 알림이 갑니다. 요금 기준은 요금 화면에서 볼 수 있습니다.'],
      [1, '결제는 어떤 방법으로 하나요?', '예치금, 무통장 입금, 카드 중에서 고르실 수 있습니다. 예치금은 미리 충전해 두면 결제대기가 될 때 바로 쓰고, 신청서에서 자동결제를 켜 두면 예치금 안에서 알아서 결제됩니다.'],
      [1, '결제대행 수수료는 얼마인가요?', '지금은 오픈 특가로 결제대행 수수료가 0%입니다. 타오바오·1688 판매자 대금 결제를 수수료 없이 대신합니다.'],
      [1, '예치금은 어떻게 채우나요?', '마이페이지의 예치금에서 충전 신청을 하고 안내된 계좌로 입금하십시오. 입금을 확인하면 예치금에 반영됩니다.'],
      [1, '결제한 뒤에 추가 비용이 생기기도 하나요?', '출고 뒤에 추가로 확인할 비용이 생기면 "추가비용 결제대기"로 따로 알려 드립니다. 어떤 비용인지 신청 현황의 주문 상세에서 확인하실 수 있습니다.'],
      [2, '사업자 통관과 개인 통관은 무엇이 다른가요?', '사업자 통관은 사업자등록번호로, 개인 통관은 개인통관고유부호로 신고합니다. 신청서의 통관 구분에서 고르시면 됩니다.'],
      [2, 'KC 인증이 필요한 상품은 어떻게 하나요?', '선적 전에 관세사가 요건을 확인해 알려 드립니다. 인증이 없으면 통관이 막힐 수 있어 미리 안내합니다.'],
      [3, '쿠팡 로켓그로스로 바로 보내려면요?', '신청서의 받을 곳에서 쿠팡 로켓그로스를 고르고 쿠팡 윙에서 받은 바코드 파일, 입고 예약일, 물류센터 이름을 적어 주십시오. 보세창고에서 포스트윙이 바코드를 붙여 판매 창고로 바로 출고합니다.'],
      [3, '네이버 N배송이나 제 창고로도 보낼 수 있나요?', '네. 받을 곳에서 네이버 N배송, 3PL·자사 창고, 직접 수령(택배) 중에 고르실 수 있습니다. 3PL·자사 창고는 쓰고 계신 창고 주소로 그대로 보냅니다.'],
      [4, '상품이 파손되었거나 수량이 다르면요?', '창고 입고 때 확인한 내용이 "오류입고"로 알려지면 주문 문의에서 안내를 확인해 주십시오. 중국 판매자와의 교환·반품 연락도 대신합니다.'],
      [4, '반품은 어떻게 신청하나요?', '신청 현황의 주문 상세에서 반품할 상품을 골라 반품을 신청하십시오. 반품 비용이 청구되면 "반품 결제대기"로 알려 드리고, 결제 뒤 반품이 끝나면 환불이 진행됩니다.']
    ];
    function P(board, o) {
      var b = db.boards.filter(function (x) { return x.code === board; })[0]; b.seq += 1;
      var p = { id: u('p'), board: board, no: b.seq, cls: '', state: '', title: '', body: '', author: '관리자', authorId: '', memberId: '', views: 0, pinned: false, use: true, files: [], comments: [], created: PW.now(), updated: PW.now() };
      Object.keys(o).forEach(function (k) { p[k] = o[k]; }); (board === 'review' ? db.reviews : db.posts).push(p); return p;
    }
    FAQ.forEach(function (f, i) { P('faq', { cls: FAQ_BY_TITLE[f[1]] || FAQ_MOVE[f[0]], title: f[1], body: f[2], created: '2026-11-25 09:' + pad(i), updated: '2026-11-25 09:' + pad(i), views: 20 + i * 7 }); });
    P('notice', { title: '포스트윙 오픈 안내', body: '중국 현지 입고부터 보세창고, 통관, 쿠팡 로켓그로스·네이버 N배송 직출고까지 포스트윙이 한 곳에서 맡습니다. 회원가입을 하시면 중국 창고 사서함 주소가 바로 나옵니다.', created: '2026-11-25 10:00', views: 58 });
    P('notice', { title: 'OEM/ODM 제조 대행', cls: '안내', body: '중국 공장을 통한 OEM(주문자 상표 생산)·ODM(제조자 설계 생산) 제조 대행을 맡습니다. 공장 찾기, 견본 확인, 생산 진행, 검수부터 한국 입고까지 포스트윙이 이어서 처리합니다. 만들고 싶은 상품과 수량을 1:1문의로 남겨 주시면 상담해 드립니다.', created: '2026-11-28 10:00', views: 41, pinned: true });
    P('notice', { title: '결제대행 수수료 0%', cls: '이벤트', body: '오픈을 기념해 타오바오·1688 판매자 대금 결제대행 수수료를 받지 않습니다. 구매대행 신청서에서 결제대행을 고르시면 수수료 없이 진행됩니다. 특가 기간은 따로 공지합니다.', created: '2026-11-30 09:00', views: 12, pinned: true });
    var rv = P('review', { title: '소량인데도 꼼꼼하게 합포장해 주셨어요', body: '타오바오에서 세 곳에 나눠 산 상품을 한 박스로 받았습니다. 입고 사진이 와서 안심이었습니다.', author: '김민지', authorId: 'm1', created: ago(6, 11, 0), views: 14 });
    rv.comments.push({ id: u('c'), author: '관리자', text: '좋은 후기 감사합니다.', at: ago(5, 9, 30), admin: true });
    P('review', { title: '사업자 통관 빨랐습니다', body: '쿠팡 로켓그로스로 바로 입고되어 재포장 비용이 줄었습니다.', author: '(주)모노리빙', authorId: 'm3', created: ago(3, 15, 10), views: 9 });
    P('review', { title: '송장 번호를 늦게 넣었는데도 연결됐어요', body: '임시저장으로 두었다가 송장을 넣었더니 입고된 상품과 바로 이어졌습니다.', author: '박서연', authorId: 'm4', created: ago(1, 18, 40), views: 3 });
    P('suggest', { title: '도착 예정일을 알림으로 받고 싶습니다', body: '출항 일정과 함께 한국 도착 예정일도 알림으로 알려 주시면 좋겠습니다.', author: '이준호', authorId: 'm2', state: '', created: ago(2, 10, 5), views: 2 });
    // 1:1 문의(회원 칸 inquiries 에 들어감 — 고객 화면과 같은 자리)
    var m1 = db.members[0], m4 = db.members[3];
    if (m1 && !(m1.inquiries || []).length) m1.inquiries = [{ id: u('i'), at: ago(2, 13, 20), cat: '요금·결제', title: '배송비 결제 시점이 궁금합니다', text: '포장 무게가 나오면 바로 결제하라고 알림이 오는지 알고 싶습니다.', answer: '', state: '문의중' }];
    if (m4 && !(m4.inquiries || []).length) m4.inquiries = [{ id: u('i'), at: ago(4, 9, 50), cat: '통관', title: '개인통관고유부호를 바꿨습니다', text: '신청서의 통관부호를 어디서 고치나요?', answer: '마이페이지 회원정보에서 고치시면 새 신청서부터 적용됩니다. 접수된 신청서는 주문 문의로 알려 주십시오.', answeredAt: ago(4, 14, 0), state: '답변완료' }];

    // 홈페이지
    db.banners = [
      { id: u('bn'), title: '결제대행 수수료 0% 오픈 특가', img: '', url: 'rates.html', target: 'self', order: 1, use: true, from: '', to: '', created: ago(5, 10, 0) },
      { id: u('bn'), title: '로켓그로스·N배송 직출고', img: '', url: 'guide.html#direct', target: 'self', order: 2, use: true, from: '', to: '', created: ago(5, 10, 5) },
      { id: u('bn'), title: '배송대행 신청 바로가기', img: '', url: 'apply.html', target: 'self', order: 3, use: false, from: '2026-12-01', to: '2026-12-31', created: ago(4, 10, 5) }
    ];
    db.recoms = [
      { id: u('rc'), kind: 'MD', country: 'CN', title: '접이식 수납 박스 세트', price: 38, url: 'https://detail.1688.com/', img: '', order: 1, use: true },
      { id: u('rc'), kind: 'MD', country: 'CN', title: '무선 미니 청소기', price: 129, url: 'https://item.taobao.com/', img: '', order: 2, use: true },
      { id: u('rc'), kind: 'HOT', country: 'CN', title: '캠핑 접이식 의자', price: 128, url: 'https://item.taobao.com/', img: '', order: 1, use: true },
      { id: u('rc'), kind: 'HOT', country: 'CN', title: '여름 린넨 원피스', price: 79, url: 'https://item.taobao.com/', img: '', order: 2, use: true }
    ];
    db.shopCats = ['의류', '신발/잡화', '가구/가전', '유아/아동', '스포츠 웨어', '종합몰', '화장품'].map(function (n, i) { return { id: 'sc' + (i + 1), name: n, order: i + 1 }; });
    db.shopSites = [
      { id: u('ss'), country: 'CN', cat: 'sc1', name: 'VVIC', url: 'https://www.vvic.com', img: '', order: 1, use: true },
      { id: u('ss'), country: 'CN', cat: 'sc6', name: '타오바오', url: 'https://www.taobao.com', img: '', order: 2, use: true },
      { id: u('ss'), country: 'CN', cat: 'sc6', name: '티몰', url: 'https://www.tmall.com', img: '', order: 3, use: true },
      { id: u('ss'), country: 'CN', cat: 'sc6', name: '1688', url: 'https://www.1688.com', img: '', order: 4, use: true }
    ];
    db.events = [
      { id: u('ev'), title: '오픈 기념 결제대행 수수료 0%', thumb: '', from: '2026-11-25', to: '2026-12-31', showFrom: '2026-11-25', showTo: '2026-12-31', body: '오픈 기간 동안 타오바오·1688 결제대행 수수료를 받지 않습니다.', use: true, order: 1, created: ago(5, 9, 0) },
      { id: u('ev'), title: '사전 가입 이벤트', thumb: '', from: '2026-10-01', to: '2026-11-20', showFrom: '2026-10-01', showTo: '2026-11-20', body: '사전 가입 회원께 첫 배송비 쿠폰을 드렸습니다.', use: true, order: 2, created: ago(40, 9, 0) }
    ];
    db.popups = [
      { id: u('pp'), title: '오픈 안내', body: '<p>포스트윙 오픈을 기념해 결제대행 수수료를 0% 로 해 드립니다.</p>', from: '2026-11-25', to: '2026-12-31', use: true, w: 500, h: 600, x: 100, y: 100, center: true, hideToday: true, link: 'rates.html', linkText: '요금 보기', created: ago(5, 9, 0) },
      { id: u('pp'), title: '사전 가입 안내', body: '<p>사전 가입이 끝났습니다.</p>', from: '2026-10-01', to: '2026-11-20', use: true, w: 400, h: 400, x: 50, y: 50, center: false, hideToday: true, created: ago(40, 9, 0) }
    ];
    var PG = [
      [1, '개인정보 수집, 제공 및 활용 동의', 'privacy', '<h3>1. 수집하는 개인정보</h3><p>이름, 연락처, 주소, 개인통관고유부호 또는 사업자등록번호를 통관과 배송을 위해 수집합니다.</p><h3>2. 보유 기간</h3><p>관계 법령이 정한 기간 동안 보관한 뒤 파기합니다.</p>'],
      [2, '이용약관', 'terms', '<h3>제1조 (목적)</h3><p>이 약관은 주식회사 포스트윙(이하 "회사")이 제공하는 배송대행·구매대행 서비스의 이용 조건과 절차, 회사와 회원의 권리·의무를 정합니다.</p><h3>제2조 (정의)</h3><p>"회원"이란 이 약관에 동의하고 가입한 사람을, "사서함"이란 회원마다 부여하는 창고 식별 번호를 말합니다.</p><h3>제3조 (서비스)</h3><p>회사는 중국 현지 창고 입고, 검수, 포장, 통관, 국내 배송 또는 직출고를 대행합니다.</p>'],
      [3, '배송대행 이용방법', 'guide-delivery', '<ol><li>회원가입</li><li>내 중국 창고 주소 확인</li><li>중국 쇼핑몰에서 구매</li><li>배송대행 신청서 작성</li><li>입고·검품</li><li>배송비 결제</li><li>통관</li><li>국내 배송 또는 직출고</li></ol>'],
      [4, '구매대행 이용방법', 'guide-buy', '<p>구매대행은 상품 링크와 수량을 알려 주시면 견적을 보내 드리고, 결제하시면 대신 구매합니다.</p>'],
      [5, '타오바오 주소입력 방법', 'taobao-address', '<p>타오바오 배송지에 내 중국 창고 주소와 사서함 번호를 함께 적어 주십시오.</p>'],
      [6, '관/부가세 안내', 'guide-tax', '<p>수입 상품에는 품목별 관세와 부가세 10% 가 붙습니다. 개인 목록통관 한도 안의 상품은 면제됩니다.</p>'],
      [7, '수입금지품목', 'guide-banned', '<p>총포·도검, 마약류, 위조품, 식물·동물 검역 대상 등은 수입할 수 없습니다.</p>'],
      [8, '폐기/검역 안내', 'disposal', '<p>검역 대상 상품은 검역에 걸리면 반송이 어려워 폐기될 수 있습니다.</p>'],
      [9, '교환/반품 안내', 'guide-return', '<p>입고 뒤 반품이 필요하면 신청 현황의 주문 상세에서 반품을 신청하십시오. 반품 비용은 따로 청구됩니다.</p>'],
      [10, '재고관리 시스템', 'stock-system', '<p>재고로 보관할 상품은 재고신청으로 등록하고, 필요할 때 배송을 신청합니다.</p>'],
      [11, '노데이터 처리방법', 'nodata', '<p>신청서와 연결되지 않은 화물은 노데이터로 올라갑니다. 마이페이지의 노데이터에서 내 것을 찾아 연결해 주십시오.</p>'],
      [12, '하단카피라이트', 'footer', '<p>포스트윙은 관세법 등 관련 규정을 준수하고 불법 물품을 취급하지 않으며, 분할배송에 의한 가격 허위신고(15만원 이하로 임의 조정) 등 구매자의 불법 사항 요청에는 일체 협조하지 않습니다. 또한 자가사용 목적을 제외한 판매용·사업 용도로 구입한 상품은 사업자 명의로 배송 신청을 하셔야 하며, 허위신고로 발생하는 불이익은 책임지지 않습니다.</p><p>© Since 2018 주식회사 포스트윙. All rights reserved.</p>'],
      [13, '배송대행 신청 - 주의사항', 'apply-notice', '<p>송장번호와 사서함 번호를 꼭 적어 주십시오.</p>'],
      [14, '구매대행 신청 - 주의사항', 'buy-notice', '<p>상품 링크와 옵션을 정확히 적어 주십시오.</p>'],
      [16, '구매배송이란?', 'buy-ship', '<p>구매대행과 배송대행을 한 번에 처리하는 서비스입니다.</p>'],
      [17, '미사용', 'unused-17', ''],
      [18, '안심케어 안내', 'care', '<p>입고 검수 중 파손·분실에 대한 보상 안내입니다.</p>'],
      [19, '미사용', 'unused-19', ''],
      [20, '배송비용안내', 'rates', '<p>배송비는 센터에서 잰 실무게(항공은 부피무게 포함) 또는 CBM 으로 계산합니다. 세부 요금은 요금 화면의 계산기를 이용하십시오.</p>']
    ];
    db.pages = PG.map(function (p) { return { id: 'pg' + p[0], no: p[0], name: p[1], slug: p[2], body: GUIDE_STUB[p[2]] ? '' : p[3], use: true, system: true, updated: ago(3, 10, 0) }; });   // 이용안내 탭 글은 비워 둠(고객 화면의 단계별 기본 안내가 보임)
    db._faqCls8 = true; db._pgGuideBlank = true;

    // 미니몰
    var cs = [['의류', ''], ['원피스', 'c1'], ['바지', 'c1'], ['티셔츠', 'c1'], ['잡화', ''], ['가방', 'c5'], ['시계', 'c5'], ['신발', ''], ['슬리퍼', 'c8'], ['생활용품', '']];
    db.mallCats = cs.map(function (c, i) { return { id: 'c' + (i + 1), name: c[0], parent: c[1], order: i + 1, use: true, created: ago(20, 9, i) }; });
    function MI(cat, name, brand, cny, krw, stock, o) {
      var it = { id: u('mi'), cat: cat, name: name, nameEn: '', brand: brand, img: '', cost: Math.round(cny * 0.8), cny: cny, price: krw, stock: stock, use: true, always: true, from: '', to: '', options: { color: [], size: [] }, hot: false, simple: '', shop: 'taobao', url: '', origin: '중국', detail: '', created: ago(10, 11, 0) };
      Object.keys(o || {}).forEach(function (k) { it[k] = o[k]; }); return it;
    }
    db.mall = [
      MI('c2', '분홍 플라워 원피스', 'Yi Meishan', 80, 15600, 30, { options: { color: ['분홍', '흰색'], size: ['S', 'M', 'L'] }, hot: true }),
      MI('c3', '와이드 데님 팬츠', 'AOLE', 55, 10700, 12, { options: { color: ['청색'], size: ['S', 'M', 'L', 'XL'] } }),
      MI('c4', '오버핏 면 티셔츠', 'feiyue', 32, 6200, 0),
      MI('c6', '레더 토트백', 'leather', 500, 97500, 5, { shop: '1688' }),
      MI('c7', '미니멀 손목시계', 'Bear', 199, 38800, 8),
      MI('c9', '여름 슬리퍼', 'lovo', 20, 3900, 100, { always: false, from: '2026-06-01', to: '2026-08-31' }),
      MI('c10', '접이식 수납 박스 세트', 'Daily', 38, 7400, 40),
      MI('c10', '무선 미니 청소기', 'Daily', 129, 25100, 3, { use: false })
    ];
    db.mall.forEach(function (it, i) { it.no = i + 1; });
    ['events', 'popups', 'mallCats'].forEach(function (k) { db[k].forEach(function (x, i) { x.no = i + 1; }); });
    db.seq = db.seq || {}; db.seq.mallItem = db.mall.length;
    PW.save();
  });

  /* 공지: 쿠팡 로켓그로스·네이버 N배송 출고 안내 (꾸밈 글 html:true — 고객 화면은 PW.safeHtml 로 그림). 이미 자료가 있는 브라우저에도 한 번 넣음 */
  var ROCKET_NOTICE = "<div style=\"font-size:15px;color:#24272C\"><div style=\"background:var(--ink,#0C2357);color:#fff;border-radius:14px;padding:22px 22px 20px\"><div style=\"font-size:13px;font-weight:700;opacity:.8;letter-spacing:.02em\">위해 · 광저우 · 이우 센터 공통</div><div style=\"font-size:22px;font-weight:800;line-height:1.35;margin-top:6px\">쿠팡 로켓그로스 · 네이버 N배송<br>판매 창고 직출고 안내</div><div style=\"margin-top:10px;font-size:14.5px;opacity:.9\">중국 센터에서 통관을 거쳐 쿠팡·네이버 물류센터 입고 대기까지 포스트윙이 맡습니다.</div></div><div style=\"border:2px solid var(--accent,#1677E8);border-radius:14px;padding:18px 20px;margin-top:14px;background:#fff\"><div style=\"font-size:14px;font-weight:700;color:var(--accent,#1677E8)\">쿠팡 · 네이버 직출고 기본비용</div><div style=\"font-size:26px;font-weight:800;color:var(--ink,#0C2357);margin:2px 0 8px\">88,000원 <span style=\"font-size:13px;font-weight:600;color:#5E6B85\">(부가세 별도)</span></div><div style=\"display:flex;flex-wrap:wrap;gap:6px\"><span style=\"background:var(--tint,#EEF5FD);color:var(--ink,#0C2357);border-radius:99px;padding:4px 12px;font-size:13.5px;font-weight:700\">관세사 수수료 무료</span><span style=\"background:var(--tint,#EEF5FD);color:var(--ink,#0C2357);border-radius:99px;padding:4px 12px;font-size:13.5px;font-weight:700\">BL 차지 무료</span><span style=\"background:var(--tint,#EEF5FD);color:var(--ink,#0C2357);border-radius:99px;padding:4px 12px;font-size:13.5px;font-weight:700\">컨테이너 작업비 무료</span><span style=\"background:var(--tint,#EEF5FD);color:var(--ink,#0C2357);border-radius:99px;padding:4px 12px;font-size:13.5px;font-weight:700\">핸들링비 무료</span><span style=\"background:var(--tint,#EEF5FD);color:var(--ink,#0C2357);border-radius:99px;padding:4px 12px;font-size:13.5px;font-weight:700\">원산지증명서(품목 20가지) 무료</span></div><p style=\"margin:10px 0 0;line-height:1.7;color:#5E6B85;font-size:14px\">국제 운송비는 센터별 요금표대로 따로 계산합니다. 한국 통관 뒤 밀크런·N배송 파렛트 포장부터 판매 창고 출고 대기까지는 기본비용에 들어 있습니다.</p></div><h3 style=\"margin:26px 0 10px;font-size:17px;font-weight:800;color:var(--ink,#0C2357)\">1. 배송 방식은 두 가지입니다</h3><div style=\"overflow-x:auto\"><table style=\"width:100%;border-collapse:collapse;font-size:14.5px;margin:0 0 8px\"><thead><tr><th style=\"background:var(--tint,#EEF5FD);color:var(--ink,#0C2357);font-weight:700;text-align:left;padding:9px 12px;border:1px solid #E2E7EF\">방식</th><th style=\"background:var(--tint,#EEF5FD);color:var(--ink,#0C2357);font-weight:700;text-align:left;padding:9px 12px;border:1px solid #E2E7EF\">어떻게 가나</th><th style=\"background:var(--tint,#EEF5FD);color:var(--ink,#0C2357);font-weight:700;text-align:left;padding:9px 12px;border:1px solid #E2E7EF\">이런 점을 보십시오</th></tr></thead><tbody><tr><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\"><b style=\"color:var(--ink,#0C2357)\">밀크런 · N배송 수거</b> <span style=\"background:var(--accent,#1677E8);color:#fff;border-radius:99px;padding:1px 8px;font-size:12px;font-weight:700\">권장</span></td><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\">쿠팡·네이버가 한국 출고 창고에 와서 직접 실어 갑니다.</td><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\">쿠팡 윙·네이버에 포스트윙 출고지를 먼저 등록하셔야 합니다(아래 3번).</td></tr><tr><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\"><b style=\"color:var(--ink,#0C2357)\">직배송</b></td><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\">통관 뒤 트럭·화물택배·일반택배로 판매 창고에 보냅니다. 비용은 선불입니다.</td><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\">파렛트 화물은 판매 창고 대기가 길어 기사님이 배송을 거절하는 일이 잦습니다.</td></tr></tbody></table></div><div style=\"background:#FDE8EB;border-radius:12px;padding:12px 16px;margin:0 0 8px;line-height:1.7\"><b style=\"color:#C8102E\">트럭 직배송 대기비</b> 대기 1시간에 20,000원입니다. 그래서 배송비와 함께 <b style=\"color:#C8102E\">대기 보증금 200,000원(10시간분)</b>을 예치금으로 먼저 받고 진행하며, 남은 금액은 돌려 드립니다. 비용과 변수가 많으니 되도록 밀크런·N배송 수거를 고르시기 바랍니다.</div><h3 style=\"margin:26px 0 10px;font-size:17px;font-weight:800;color:var(--ink,#0C2357)\">2. 박스 크기와 무게 기준</h3><div style=\"overflow-x:auto\"><table style=\"width:100%;border-collapse:collapse;font-size:14.5px;margin:0 0 8px\"><thead><tr><th style=\"background:var(--tint,#EEF5FD);color:var(--ink,#0C2357);font-weight:700;text-align:left;padding:9px 12px;border:1px solid #E2E7EF\">보내는 방식</th><th style=\"background:var(--tint,#EEF5FD);color:var(--ink,#0C2357);font-weight:700;text-align:left;padding:9px 12px;border:1px solid #E2E7EF\">박스 하나의 기준</th></tr></thead><tbody><tr><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\">직접 보내기 · 택배</td><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\">세 변의 합 2,500mm 미만, 30kg 미만</td></tr><tr><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\">밀크런 · 택배</td><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\">세 변의 합 1,600mm 미만, 20kg 미만</td></tr></tbody></table></div><p style=\"margin:0 0 8px;line-height:1.7\">큰 박스 안에 작은 박스를 넣은 경우 겉 박스는 크기 제한이 없고, 안쪽 박스마다 위 기준을 지켜야 합니다.</p><h3 style=\"margin:26px 0 10px;font-size:17px;font-weight:800;color:var(--ink,#0C2357)\">3. 밀크런 · N배송 출고지 정보</h3><p style=\"margin:0 0 8px;line-height:1.7\">쿠팡 윙과 네이버에서 출고지를 새로 등록하거나 추가할 때 아래 내용을 적으십시오. 회송지도 같은 곳입니다.</p><div style=\"overflow-x:auto\"><table style=\"width:100%;border-collapse:collapse;font-size:14.5px;margin:0 0 8px\"><thead><tr><th style=\"background:var(--tint,#EEF5FD);color:var(--ink,#0C2357);font-weight:700;text-align:left;padding:9px 12px;border:1px solid #E2E7EF\">항목</th><th style=\"background:var(--tint,#EEF5FD);color:var(--ink,#0C2357);font-weight:700;text-align:left;padding:9px 12px;border:1px solid #E2E7EF\">적을 내용</th></tr></thead><tbody><tr><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\">출고지 · 회송지 주소</td><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\"><span style=\"color:#5E6B85\">오픈 때 확정해 이 공지에 올립니다</span></td></tr><tr><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\">담당자 · 연락처</td><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\"><span style=\"color:#5E6B85\">오픈 때 확정해 이 공지에 올립니다</span></td></tr><tr><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\">들어올 수 있는 차량</td><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\"><span style=\"color:#5E6B85\">오픈 때 확정해 이 공지에 올립니다</span></td></tr><tr><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\">상차 가능 시간</td><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\"><span style=\"color:#5E6B85\">오픈 때 확정해 이 공지에 올립니다</span></td></tr><tr><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\">지게차</td><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\"><span style=\"color:#5E6B85\">오픈 때 확정해 이 공지에 올립니다</span></td></tr><tr><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\">파렛트 렌탈사</td><td style=\"padding:9px 12px;border:1px solid #E2E7EF;vertical-align:top\"><span style=\"color:#5E6B85\">오픈 때 확정해 이 공지에 올립니다</span></td></tr></tbody></table></div><h3 style=\"margin:26px 0 10px;font-size:17px;font-weight:800;color:var(--ink,#0C2357)\">4. 이용 순서</h3><ol style=\"list-style:decimal;margin:0 0 8px;padding-left:22px;line-height:1.85\"><li>쿠팡 윙(또는 네이버)에 상품을 등록하고 <b style=\"color:var(--ink,#0C2357)\">상품 바코드 파일</b>을 내려받습니다.</li><li>포스트윙 <b style=\"color:var(--ink,#0C2357)\">배송대행 신청서</b>에서 받을 곳을 <b style=\"color:var(--ink,#0C2357)\">쿠팡 로켓그로스 또는 네이버 N배송</b>로 고르고 바코드 파일을 올립니다.</li><li>중국 센터에 상품이 들어오면 검수하고 바코드를 붙여 포장합니다. 이때 <b style=\"color:var(--ink,#0C2357)\">박스 수와 무게</b>가 정해집니다.</li><li>쿠팡 윙에서 입고를 만들고 <b style=\"color:var(--ink,#0C2357)\">입고 예약번호·부착 문서·동봉 문서</b>를 받아, 신청 현황의 주문 상세에 올립니다.</li><li>포스트윙이 문서를 붙이고 넣어 통관한 뒤, 고르신 방식으로 판매 창고에 보냅니다.</li></ol><h3 style=\"margin:26px 0 10px;font-size:17px;font-weight:800;color:var(--ink,#0C2357)\">5. 박스 교체와 파렛트</h3><ul style=\"list-style:disc;margin:0 0 8px;padding-left:20px;line-height:1.75\"><li>박스가 찌그러지거나 상하면 쿠팡·네이버가 입고를 거부해 되돌려 보내는 일이 있습니다. <b style=\"color:var(--ink,#0C2357)\">여분 박스를 미리 같이 보내 주시면</b> 한국 창고에서 <b style=\"color:var(--ink,#0C2357)\">무료로 교체</b>해 드립니다. 중국 판매자에게 여분 박스를 부탁해 상품과 같이 보내 달라고 하십시오.</li><li>LCL 화물은 여러 화주의 상품과 함께 실립니다. 깨지기 쉬운 상품은 <b style=\"color:var(--ink,#0C2357)\">일회용 파렛트(10,000원)</b>를 함께 신청하시기 바랍니다.</li></ul><h3 style=\"margin:26px 0 10px;font-size:17px;font-weight:800;color:var(--ink,#0C2357)\">6. 꼭 확인하십시오</h3><ul style=\"list-style:disc;margin:0 0 8px;padding-left:20px;line-height:1.75\"><li>받는 물류센터가 서로 다른 주문을 합쳐 한 건(BL 하나)으로 내보내면, 한국 창고에 모두 들어온 뒤 물류센터별로 나누어 다시 출고합니다.</li><li>한국에서 드는 비용은 모두 부가세 별도입니다.</li><li>포스트윙은 회원님이 신청서에 적은 내용과 올린 문서대로 작업합니다. 바코드·문서·박스 기준이 맞지 않아 쿠팡·네이버가 되돌려 보낸 경우의 비용은 회원님 부담이니, 출고 전에 하나씩 확인해 주십시오.</li></ul></div>";
  PW.ensure(function (db) {
    if (db.noticeRocket1 || !db.boards || !db.posts) return;
    var b = db.boards.filter(function (x) { return x.code === 'notice'; })[0]; if (!b) return;
    b.seq = (b.seq || 0) + 1;
    db.posts.push({ id: _().uid('p'), board: 'notice', no: b.seq, cls: '', state: '', title: '쿠팡 로켓그로스 · 네이버 N배송 출고 안내', body: ROCKET_NOTICE, html: true, author: '관리자', authorId: '', memberId: '', views: 0, pinned: true, use: true, files: [], comments: [], created: '2026-11-30 10:00', updated: '2026-11-30 10:00' });
    db.noticeRocket1 = true; PW.save();
  });
  /* 팝업 단추(대표 C안 12/6): 처음 「오픈 안내」 팝업에 요금 보기 단추 — 비어 있을 때만, 한 번만 */
  PW.ensure(function (db) {
    if (db._popupLink1 || !db.popups) return;
    db.popups.forEach(function (x) { if (x.title === '오픈 안내' && !x.link && !x.linkText) { x.link = 'rates.html'; x.linkText = '요금 보기'; } });
    db._popupLink1 = true; PW.save();
  });
  /* 공지사항 머릿글(첫 화면 공지 제목 앞 네모 상자): 한 번만 — 머릿글을 켜고 빠진 분류만 더함, 처음 공지 4건은 머릿글이 비었을 때만 채움 */
  var NOTICE_CLS = ['안내', '공지', '휴무', '이벤트'];
  var NOTICE_CLS_BY_TITLE = { '포스트윙 오픈 안내': '안내', '결제대행 수수료 0%': '이벤트', 'OEM/ODM 제조 대행': '안내', '쿠팡 로켓그로스 · 네이버 N배송 출고 안내': '공지' };
  /* 처음 공지 2건 바꿈(대표 지시 12/6): 「결제대행 수수료 0% 오픈 특가」 → 「OEM/ODM 제조 대행」, 「시안 안내」 → 「결제대행 수수료 0%」 (이 차례로 — 같은 제목이 겹치지 않게) */
  var NOTICE_RENAME = [['결제대행 수수료 0% 오픈 특가', 'OEM/ODM 제조 대행', '안내', '중국 공장을 통한 OEM(주문자 상표 생산)·ODM(제조자 설계 생산) 제조 대행을 맡습니다. 공장 찾기, 견본 확인, 생산 진행, 검수부터 한국 입고까지 포스트윙이 이어서 처리합니다. 만들고 싶은 상품과 수량을 1:1문의로 남겨 주시면 상담해 드립니다.'], ['시안 안내', '결제대행 수수료 0%', '이벤트', '오픈을 기념해 타오바오·1688 판매자 대금 결제대행 수수료를 받지 않습니다. 구매대행 신청서에서 결제대행을 고르시면 수수료 없이 진행됩니다. 특가 기간은 따로 공지합니다.']];
  PW.ensure(function (db) {
    if (db._noticeCls1 || !db.boards || !db.posts) return;
    var b = db.boards.filter(function (x) { return x.code === 'notice'; })[0]; if (!b) return;
    b.useClass = true; b.classes = Array.isArray(b.classes) ? b.classes : [];
    NOTICE_CLS.forEach(function (c) { if (b.classes.indexOf(c) < 0) b.classes.push(c); });
    NOTICE_RENAME.forEach(function (r) { db.posts.forEach(function (p) { if (p.board === 'notice' && p.title === r[0] && !p.html) { p.title = r[1]; p.cls = r[2]; p.body = r[3]; p.updated = PW.now ? PW.now() : p.updated; } }); });
    db.posts.forEach(function (p) { if (p.board === 'notice' && !p.cls && NOTICE_CLS_BY_TITLE[p.title]) p.cls = NOTICE_CLS_BY_TITLE[p.title]; });
    db._noticeCls1 = true; PW.save();
  });

  /* ================= 링크·본문 걸러 내기 =================
     PW.safeUrl(주소)        http:/https: 만 돌려줌(아니면 빈 글). 둘째 인자 'img' 면 data:image 도, 'rel' 이면 같은 사이트 안 주소(rates.html, #/order/all)도 허용
     PW.safeHtml(본문 HTML)  script·style·iframe 등과 on* 속성·javascript: 주소를 걸러 낸 HTML. 페이지·팝업 본문을 저장할 때와 화면에 넣을 때(innerHTML) 거친다
     PW.pageHtml(slug)       고객 화면이 쓰는 페이지 본문(걸러 낸 것) */
  PW.safeUrl = function (u, mode) {
    var raw = String(u == null ? '' : u).trim(), s = raw.replace(/[\u0000-\u0020\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/g, '');
    if (!s) return '';
    if (/^https?:\/\//i.test(s)) return raw;
    if (mode === 'img' && /^data:image\/(png|jpe?g|gif|webp|svg\+xml)[;,]/i.test(s)) return raw;
    if (mode === 'rel' && !/^[a-z][a-z0-9+.\-]*:/i.test(s) && !/^[\/\\]{2}/.test(s)) return raw;
    return '';
  };
  var DROP_PAIR = /<\s*(script|style|iframe|object|embed|applet|noscript|template|textarea|title|xmp|noembed|noframes|svg|math)\b[\s\S]*?<\s*\/\s*\1\s*>/gi;
  var DROP_TAG = { script: 1, style: 1, iframe: 1, frame: 1, frameset: 1, object: 1, embed: 1, applet: 1, base: 1, meta: 1, link: 1, svg: 1, math: 1, noscript: 1, template: 1, plaintext: 1, xmp: 1, title: 1, textarea: 1, noembed: 1, noframes: 1 };
  var URL_ATTR = { href: 1, src: 1, action: 1, formaction: 1, poster: 1, background: 1, cite: 1, data: 1, 'xlink:href': 1 };
  function unent(v) {
    return String(v).replace(/&#x([0-9a-f]+);?/gi, function (_, h) { return String.fromCharCode(parseInt(h, 16) || 32); }).replace(/&#(\d+);?/g, function (_, d) { return String.fromCharCode(+d || 32); })
      .replace(/&(colon|tab|newline|amp|lpar|rpar);?/gi, function (_, n) { return ({ colon: ':', tab: ' ', newline: ' ', amp: '&', lpar: '(', rpar: ')' })[n.toLowerCase()]; });
  }
  function urlOk(name, v) {
    var s = unent(v).replace(/[\u0000-\u0020\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/g, '');
    if (!s) return true;
    if (/^(https?:|mailto:|tel:)/i.test(s)) return true;
    if (name === 'src' && /^data:image\/(png|jpe?g|gif|webp)[;,]/i.test(s)) return true;
    return !/^[a-z][a-z0-9+.\-]*:/i.test(s) && !/^[\/\\]{2}/.test(s);   // 같은 사이트 안 주소
  }
  PW.safeHtml = function (html) {
    var s = String(html == null ? '' : html).replace(/<!--[\s\S]*?-->/g, '').replace(DROP_PAIR, '');
    return s.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>|</g, function (all, close, tag, attrs) {
      if (!tag) return '&lt;';
      tag = tag.toLowerCase();
      if (DROP_TAG[tag]) return '';
      if (close) return '</' + tag + '>';
      var out = '<' + tag;
      String(attrs || '').replace(/([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g, function (_, name, v1, v2, v3) {
        var n = name.toLowerCase(), has = v1 !== undefined || v2 !== undefined || v3 !== undefined, v = v1 !== undefined ? v1 : v2 !== undefined ? v2 : v3 !== undefined ? v3 : '';
        if (!/^[a-z_:][a-z0-9_:.\-]*$/.test(n) || /^on/.test(n) || n === 'srcdoc' || n === 'srcset') return '';
        if (URL_ATTR[n] && !urlOk(n, v)) return '';
        if (n === 'style' && /expression|javascript:|vbscript:|behavior|@import|-moz-binding/i.test(unent(v))) return '';
        out += ' ' + n + (has ? '="' + v.replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '"' : '');
        return '';
      });
      return out + '>';
    });
  };
  PW.pageHtml = function (slug) { var p = PW.pageBySlug(slug); return p ? PW.safeHtml(p.body) : ''; };

  /* ================= 목록 저장·삭제·정렬 (공통) ================= */
  var PREFIX = { boards: 'bd', posts: 'p', banners: 'bn', popups: 'pp', pages: 'pg', mall: 'mi', mallCats: 'mc', recoms: 'rc', shopSites: 'ss', shopCats: 'sc', events: 'ev' };
  function keyOf(coll) { return coll === 'boards' ? 'code' : 'id'; }
  function find(coll, id) { var k = keyOf(coll), hit = (PW.db[coll] || []).filter(function (r) { return r[k] === id; })[0]; if (!hit && coll === 'posts') hit = (PW.db.reviews || []).filter(function (r) { return r.id === id; })[0]; return hit; }
  PW.siteFind = find;
  function check(coll, r, strict) {
    var req = { boards: [['name', '게시판 이름을 적어 주십시오']], posts: [['title', '제목을 적어 주십시오']], popups: [['title', '제목을 적어 주십시오']], pages: [['name', '페이지 이름을 적어 주십시오']],
      mall: [['name', '상품명을 적어 주십시오']], mallCats: [['name', '카테고리 이름을 적어 주십시오']], recoms: [['title', '상품 이름을 적어 주십시오']], shopSites: [['name', '사이트 이름을 적어 주십시오'], ['url', '사이트 주소를 적어 주십시오']],
      shopCats: [['name', '카테고리 이름을 적어 주십시오']], events: [['title', '이벤트 제목을 적어 주십시오']], banners: [] }[coll] || [];
    for (var i = 0; i < req.length; i++) if (!String(r[req[i][0]] == null ? '' : r[req[i][0]]).trim()) return req[i][1];
    if (coll === 'banners' && !String(r.title || '').trim() && !String(r.img || '').trim()) return '제목이나 이미지 중 하나는 있어야 합니다';
    if (coll === 'popups' && r.from && r.to && r.from > r.to) return '시작일이 종료일보다 늦습니다';
    if (coll === 'events' && ((r.from && r.to && r.from > r.to) || (r.showFrom && r.showTo && r.showFrom > r.showTo))) return '시작일이 종료일보다 늦습니다';
    if (coll === 'banners' && r.from && r.to && r.from > r.to) return '시작일이 종료일보다 늦습니다';
    if ((coll === 'banners' || coll === 'recoms' || coll === 'shopSites' || coll === 'mall') && String(r.url || '').trim() && !PW.safeUrl(r.url, coll === 'banners' ? 'rel' : null)) return '주소는 http:// 또는 https:// 로 시작해야 합니다(javascript: 등은 쓸 수 없습니다)';
    if ((coll === 'banners' || coll === 'recoms' || coll === 'shopSites' || coll === 'events' || coll === 'mall') && ['img', 'thumb', 'thumbImg'].some(function (f) { return String(r[f] || '').trim() && !PW.safeUrl(r[f], 'img') && !PW.safeUrl(r[f], 'rel'); })) return '이미지는 파일을 올리거나 http(s) 주소로 적어 주십시오';
    if (coll === 'popups' && r.link && !PW.safeUrl(r.link, 'rel')) return '단추 주소는 rates.html 같은 사이트 안 주소나 https:// 주소로 적어 주십시오';
    if (coll === 'popups' && r.link && !String(r.linkText || '').trim()) return '단추 글자를 적어 주십시오(예: 요금 보기)';
    if (coll === 'popups') { if (['w', 'h', 'x', 'y'].some(function (f) { return r[f] != null && r[f] !== '' && !(+r[f] >= 0); })) return '팝업 크기·좌표는 0 이상의 숫자로 적어 주십시오'; if (!(+r.w > 0) || !(+r.h > 0)) return '팝업 사이즈(가로 x 세로)를 1 이상 숫자로 적어 주십시오'; }
    if (coll === 'mall') {
      if (strict && !r.cat) return '카테고리를 골라 주십시오';
      if (strict && !r.item) return '통관품목을 골라 주십시오';
      if (!(+r.price >= 0)) return '판매 가격을 숫자로 적어 주십시오';
      if (!(+r.stock >= 0)) return '재고를 0 이상으로 적어 주십시오';
      if (!r.always && r.from && r.to && r.from > r.to) return '판매 시작일이 종료일보다 늦습니다';
    }
    if (coll === 'boards') {
      var dup = PW.db.boards.filter(function (b) { return b.name === r.name && b.code !== r.code; })[0];
      if (dup) return '같은 이름의 게시판이 있습니다';
    }
    if (coll === 'pages' && r.slug) {
      var d2 = PW.db.pages.filter(function (p) { return p.slug === r.slug && p.id !== r.id; })[0];
      if (d2) return '같은 주소 이름(' + r.slug + ')의 페이지가 있습니다';
    }
    return '';
  }
  /* 저장: 없는 칸은 새로 만들고, 있으면 바뀐 칸만 덮음. 돌려줌 {ok, rec} */
  var SITE_COLLS = ['boards', 'posts', 'reviews', 'banners', 'recoms', 'shopCats', 'shopSites', 'events', 'popups', 'pages', 'mallCats', 'mall'];   // 9차(s2): 홈페이지·게시판·미니몰 자료만(회원·주문·장부는 못 씀)
  PW.siteSave = function (coll, rec) {
    if (SITE_COLLS.indexOf(coll) < 0) return { ok: false, why: '알 수 없는 자료입니다' };
    var db = PW.db, strict = !!(rec && rec.__strict); db[coll] = db[coll] || [];
    if (strict) { rec = Object.assign({}, rec); delete rec.__strict; }   // 화면 입력창에서 부른 저장(필수 칸 검사)
    if ((coll === 'pages' || coll === 'popups') && rec && rec.body != null) { rec = Object.assign({}, rec); rec.body = PW.safeHtml(rec.body); }   // 본문 HTML 은 걸러서 저장
    if (coll === 'posts' && rec && PW.safeHtml) {   // 5차: 게시글 꾸밈 글(bodyHtml, 그리고 html:true 인 글의 body)도 저장할 때 한 번 더 거름
      var kp = keyOf(coll), curP = rec[kp] ? find(coll, rec[kp]) : null, isHtml = rec.html != null ? rec.html === true : !!(curP && curP.html === true);
      if (rec.bodyHtml != null || (isHtml && rec.body != null)) { rec = Object.assign({}, rec); if (rec.bodyHtml != null) rec.bodyHtml = PW.safeHtml(String(rec.bodyHtml)); if (isHtml && rec.body != null) rec.body = PW.safeHtml(String(rec.body)); }
    }
    var k = keyOf(coll), cur = rec[k] ? find(coll, rec[k]) : null;
    var why = check(coll, cur ? Object.assign({}, cur, rec) : rec, strict); if (why) return { ok: false, why: why };
    if (cur) { Object.keys(rec).forEach(function (f) { cur[f] = rec[f]; }); if ('updated' in cur || coll === 'posts' || coll === 'pages') cur.updated = PW.now(); PW.save(); return { ok: true, rec: cur }; }
    var r = _().clone(rec), arr = coll === 'posts' && rec.board === 'review' ? 'reviews' : coll; db[arr] = db[arr] || [];
    if (!r[k]) r[k] = _().uid(PREFIX[coll] || 'x');
    if (r.order === undefined && coll !== 'posts' && coll !== 'pages') r.order = db[arr].reduce(function (m, x) { return Math.max(m, x.order || 0); }, 0) + 1;
    if (!r.created) r.created = PW.now();
    if (coll === 'posts') { var b = find('boards', r.board); if (b) { b.seq = (b.seq || 0) + 1; r.no = b.seq; } r.updated = PW.now(); r.comments = r.comments || []; r.files = r.files || []; r.views = r.views || 0; }
    if (coll === 'pages') { r.no = db.pages.reduce(function (m, x) { return Math.max(m, x.no || 0); }, 0) + 1; r.updated = PW.now(); }
    if ((coll === 'events' || coll === 'popups' || coll === 'mallCats') && !r.no) r.no = db[arr].reduce(function (m, x) { return Math.max(m, x.no || 0); }, 0) + 1;
    if (coll === 'mall') { db.seq = db.seq || {}; db.seq.mallItem = Math.max(db.seq.mallItem || 0, db.mall.reduce(function (m, x) { return Math.max(m, x.no || 0); }, 0)) + 1; r.no = db.seq.mallItem; }
    if (coll === 'boards') r.no = db.boards.reduce(function (m, x) { return Math.max(m, x.no || 0); }, 0) + 1;
    if (coll === 'posts') r.memberId = r.authorId || '';
    db[arr].push(r); PW.save(); return { ok: true, rec: r };
  };
  PW.siteDelete = function (coll, id) {
    if (SITE_COLLS.indexOf(coll) < 0) return { ok: false, why: '알 수 없는 자료입니다' };
    var db = PW.db, k = keyOf(coll), r = find(coll, id); if (!r) return { ok: false, why: '이미 지워졌습니다' };
    if (coll === 'boards') { if (r.system) return { ok: false, why: '기본 게시판은 지울 수 없습니다. 쓰지 않으려면 "사용안함"으로 바꿔 주십시오' }; db.posts = db.posts.filter(function (p) { return p.board !== id; }); db.reviews = (db.reviews || []).filter(function (p) { return p.board !== id; }); }
    if (coll === 'mallCats') {
      if (db.mallCats.some(function (c) { return c.parent === id; })) return { ok: false, why: '하위 카테고리가 있어 지울 수 없습니다. 먼저 하위 카테고리를 옮기거나 지워 주십시오' };
      db.mall.forEach(function (i) { if (i.cat === id) i.cat = ''; });
    }
    if (coll === 'shopCats') db.shopSites.forEach(function (s) { if (s.cat === id) s.cat = ''; });
    if (coll === 'pages' && r.system) return { ok: false, why: '기본 페이지는 지울 수 없습니다. 쓰지 않으려면 "사용안함"으로 바꿔 주십시오' };
    db[coll] = db[coll].filter(function (x) { return x[k] !== id; }); if (coll === 'posts') db.reviews = (db.reviews || []).filter(function (x) { return x.id !== id; }); PW.save(); return { ok: true };
  };
  /* ids 순서대로 order 를 1부터 다시 매김(정렬 화면) */
  PW.siteSort = function (coll, ids) { ids.forEach(function (id, i) { var r = find(coll, id); if (r) r.order = i + 1; }); PW.save(); return { ok: true }; };
  PW.siteCopy = function (coll, id) {
    var r = find(coll, id); if (!r) return { ok: false, why: '없는 자료입니다' };
    var c = _().clone(r); delete c[keyOf(coll)]; delete c.order; delete c.no; c.created = ''; if (c.name) c.name += ' (복사)'; return PW.siteSave(coll, c);
  };

  /* ================= 게시판 ================= */
  PW.boardPosts = function (code) { return (code === 'review' ? PW.db.reviews || [] : PW.db.posts).filter(function (p) { return p.board === code; }); };
  /* 고객이 보는 글(노출 중). 상단 고정이 먼저, 그 안에서 최신순 */
  /* opt.member: 로그인한 회원(없으면 비로그인). 게시판이 사용안함이거나 보기 권한이 「회원만」인데 비로그인이면 빈 목록. 공지가 0건이면 빈 목록(고객 화면이 예비 글을 끼워 넣지 말 것) */
  PW.publicPosts = function (code, opt) {
    var b = find('boards', code); if (!b || b.use === false) return [];
    if (b.viewAuth === 'MEMBER' && !(opt && opt.member)) return [];
    return PW.boardPosts(code).filter(function (p) { return p.use !== false; }).sort(function (a, b) { return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.created.localeCompare(a.created); });
  };
  /* 게시판 사용 여부·권한 한 번에: {use, canView, canWrite, canComment, classes, states, pageSize} */
  PW.boardAccess = function (code, member) {
    var b = find('boards', code); if (!b) return { use: false, canView: false, canWrite: false, canComment: false, classes: [], states: [], pageSize: 10 };
    var on = b.use !== false;
    return { use: on, canView: on && (b.viewAuth !== 'MEMBER' || !!member), canWrite: on && !!b.writeAuth && !!member, canComment: on && !!b.commentAuth && !!member, classes: b.useClass ? (b.classes || []).slice() : [], states: b.useState ? (b.states || []).slice() : [], pageSize: b.pageSize || 10, secret: !!b.secret, noticeCnt: b.noticeCnt || 0 };
  };
  /* 1:1 문의 분류 선택지 = 게시판관리 > 1:1문의의 머릿글(고객 문의 쓰기·관리자 글쓰기가 같은 목록을 쓰게) */
  /* 5차: 1:1문의 머릿글을 아름 것(배송대행/구매대행/예치금/결제/기타)으로. 머릿글이 우리 옛 기본값 그대로일 때만 한 번 바꾸고(관리자가 고친 머릿글은 그대로), 옛 머릿글로 쓴 문의는 새 머릿글로 옮김.
     고객 문의 쓰기(web/js/help.js)는 PW.inquiryCats() 를 읽으므로 함께 바뀐다 */
  var INQ_OLD = ['신청·입고', '요금·결제', '통관', '로켓그로스·N배송', '교환·반품', '기타'], INQ_ARM = ['배송대행', '구매대행', '예치금', '결제', '기타'];
  var INQ_MOVE = { '신청·입고': '배송대행', '요금·결제': '결제', '통관': '배송대행', '로켓그로스·N배송': '배송대행', '교환·반품': '기타', '기타': '기타' };
  PW.ensure(function (db) {
    if (!db.boards || db._inqCls5) return;
    db._inqCls5 = true;
    var qb = db.boards.filter(function (x) { return x.code === 'qna'; })[0];
    if (!qb || (qb.classes || []).join('|') !== INQ_OLD.join('|')) return;
    qb.classes = INQ_ARM.slice();
    (db.members || []).forEach(function (m) { (m.inquiries || []).forEach(function (q) { if (INQ_MOVE[q.cat]) q.cat = INQ_MOVE[q.cat]; }); });
  });
  PW.inquiryCats = function () { var b = find('boards', 'qna'); return b && b.useClass ? (b.classes || []).slice() : []; };
  PW.faqCats = function () { var b = find('boards', 'faq'); return b && b.use !== false && b.useClass ? (b.classes || []).slice() : []; };
  PW.viewPost = function (id) { var p = find('posts', id); if (p) { p.views = (p.views || 0) + 1; PW.save(); } return p; };
  /* 회원에게 알림함 글(SMS 발송 선택 시) */
  function tell(memberId, text) { if (!memberId) return; if (PW.sendNote) PW.sendNote(memberId, '게시판 알림', text, '관리자'); }
  PW.addComment = function (postId, c) {
    var p = find('posts', postId); if (!p) return { ok: false, why: '글이 없습니다' };
    if (!String(c.text || '').trim()) return { ok: false, why: '덧글 내용을 적어 주십시오' };
    p.comments = p.comments || []; p.comments.push({ id: _().uid('c'), author: c.author || '관리자', text: String(c.text).trim(), at: PW.now(), admin: c.admin !== false });
    if (c.sms && p.authorId) tell(p.authorId, '[포스트윙] "' + p.title + '" 글에 답이 달렸습니다.');
    PW.save(); return { ok: true };
  };
  PW.delComment = function (postId, commentId) { var p = find('posts', postId); if (!p) return { ok: false, why: '글이 없습니다' }; p.comments = (p.comments || []).filter(function (c) { return c.id !== commentId; }); PW.save(); return { ok: true }; };
  PW.setPostState = function (postId, state, sms) {
    var p = find('posts', postId); if (!p) return { ok: false, why: '글이 없습니다' };
    p.state = state; if (sms && p.authorId) tell(p.authorId, '[포스트윙] "' + p.title + '" 글의 처리 상태가 "' + state + '"(으)로 바뀌었습니다.');
    PW.save(); return { ok: true };
  };
  /* 1:1 문의(회원 inquiries): 글 목록으로 모아 보기·상태·답변 */
  PW.inquiries = function () {
    var out = []; PW.db.members.forEach(function (m) { (m.inquiries || []).forEach(function (q) { out.push({ member: m, q: q, state: PW.inquiryState(q) }); }); });
    out.sort(function (a, b) { return a.q.at.localeCompare(b.q.at); }); out.forEach(function (x, i) { x.no = i + 1; }); return out;
  };
  /* 6차 v3 표1-3: 고객이 답변 뒤에 단 댓글(q.comments[{id, from:'member', text, at}])이 있으면 다시 「문의중」 — 관리자가 답변을 달거나 상태를 답변완료로 바꾸면 풀린다(q.cmSeen = 그때까지 본 고객 댓글 수).
     저장된 상태 칸은 건드리지 않고 읽을 때 계산한다(고객 화면이 q.comments 에 직접 넣어도 같은 결과). cmSeen 이 없는 옛 자료는 마지막 답변 시각보다 늦은 댓글만 새 댓글 */
  function memberCmts(q) { return ((q && q.comments) || []).filter(function (c) { return c && c.from !== 'admin'; }); }
  PW.inquiryNewComments = function (q) {
    var cm = memberCmts(q); if (!cm.length) return 0;
    if (q.cmSeen != null) return Math.max(0, cm.length - (+q.cmSeen || 0));
    var t = String(q.answeredAt || ''); return cm.filter(function (c) { return String(c.at || '') > t; }).length;
  };
  PW.inquiryState = function (q) { return q.answer ? (PW.inquiryNewComments(q) > 0 ? '문의중' : '답변완료') : (q.state === '확인중' ? '확인중' : '문의중'); };
  /* 고객 댓글 등록(5차 r5_web 요청): PW.addInquiryComment(memberId, id, text) → {ok, id} | {ok:false, why} */
  PW.addInquiryComment = function (memberId, id, text) {
    var m = PW.member(memberId), q = m && (m.inquiries || []).filter(function (x) { return x.id === id; })[0]; if (!q) return { ok: false, why: '문의가 없습니다' };
    var v = String(text == null ? '' : text).trim(); if (!v) return { ok: false, why: '내용을 입력하십시오.' };
    if (q.cmSeen == null) q.cmSeen = memberCmts(q).length - PW.inquiryNewComments(q);
    var c = { id: _().uid('cm'), from: 'member', text: v, at: PW.now() }; q.comments = q.comments || []; q.comments.push(c);
    PW.save(); return { ok: true, id: c.id };
  };
  /* 관리자 글 보기용: 답변(관리자)과 고객 댓글을 시간순으로 한 줄로. [{id, author, text, at, from:'admin'|'member'}] */
  PW.inquiryThread = function (q, memberName) {
    var out = PW.inquiryAnswers(q).map(function (a, i) { return { id: a.id, author: a.author, text: a.text, at: a.at || '', from: 'admin', k: i }; });
    memberCmts(q).forEach(function (c, i) { out.push({ id: c.id, author: memberName || '고객', text: c.text, at: c.at || '', from: 'member', k: 1000 + i }); });
    return out.sort(function (a, b) { return String(a.at).localeCompare(String(b.at)) || a.k - b.k; });
  };
  PW.addInquiry = function (memberId, f) {
    var m = PW.member(memberId); if (!m) return { ok: false, why: '회원을 골라 주십시오' };
    if (!String(f.title || '').trim() || !String(f.text || '').trim()) return { ok: false, why: '제목과 내용을 적어 주십시오' };
    var q = { id: _().uid('i'), at: PW.now(), cat: f.cat || '기타', title: f.title.trim(), text: f.text.trim(), answer: '', state: '문의중' };
    if (f.orderId && PW.order(f.orderId)) q.orderId = String(f.orderId);   // 6차(5차 r5_web 요청): 문의 쓰기에서 고른 주문번호
    inqExtra(q, f); if (f.state === '확인중') q.state = '확인중';   // 5차: 꾸밈 글·첨부·상태를 한 번에(답변완료는 답변이 있어야 하므로 여기서 받지 않음)
    m.inquiries = m.inquiries || []; m.inquiries.push(q); PW.save(); return { ok: true, id: q.id };
  };
  /* 5차: 1:1문의의 꾸밈 글(html — PW.safeHtml 로 거름)·첨부(files [{name, size}] — 이름·크기만)를 문의에 붙임. 넘기지 않은 칸은 그대로 */
  function inqExtra(q, f) {
    if (f.html !== undefined) { var h = f.html == null ? '' : String(f.html).trim(); if (h && PW.safeHtml) q.html = PW.safeHtml(h); else delete q.html; }
    if (f.files !== undefined) q.files = (f.files || []).filter(function (x) { return x && x.name; }).map(function (x) { return { name: String(x.name), size: +x.size || 0 }; });
  }
  PW.editInquiry = function (memberId, id, f) {
    var m = PW.member(memberId), q = m && (m.inquiries || []).filter(function (x) { return x.id === id; })[0]; if (!q) return { ok: false, why: '문의가 없습니다' };
    if (!String(f.title || '').trim()) return { ok: false, why: '제목을 적어 주십시오' };
    q.title = f.title.trim(); q.text = f.text; q.cat = f.cat || q.cat; inqExtra(q, f);
    if (f.state && f.state !== PW.inquiryState(q)) { var sr = PW.setInquiryState(memberId, id, f.state, false); if (sr && sr.ok === false) { PW.save(); return sr; } }   // 5차: 상태도 함께(답변 없는 답변완료는 거부 글 그대로)
    PW.save(); return { ok: true };
  };
  PW.setInquiryState = function (memberId, id, state, sms) {
    var m = PW.member(memberId), q = m && (m.inquiries || []).filter(function (x) { return x.id === id; })[0]; if (!q) return { ok: false, why: '문의가 없습니다' };
    if (state === '답변완료' && !q.answer) return { ok: false, why: '답변을 먼저 달아 주십시오' };
    if (state !== '답변완료') { q.answer = ''; q.answeredAt = ''; } else q.cmSeen = memberCmts(q).length;
    q.state = state;
    if (sms) tell(memberId, '[포스트윙] 1:1 문의 "' + q.title + '" 의 처리 상태가 "' + state + '"(으)로 바뀌었습니다.');
    PW.save(); return { ok: true };
  };
  PW.replyInquiry = function (memberId, id, text, sms) {
    if (!String(text || '').trim()) return { ok: false, why: '답변 내용을 적어 주십시오' };
    var q0 = (PW.member(memberId) || { inquiries: [] }).inquiries.filter(function (x) { return x.id === id; })[0];
    if (!q0) return { ok: false, why: '문의가 없습니다' };
    if (!q0.answers) q0.answers = q0.answer ? [{ id: _().uid('an'), author: '포스트윙', text: q0.answer, at: q0.answeredAt || '' }] : [];   // 앞 답변은 덧글로 남김
    if (!PW.answerInquiry(memberId, id, String(text).trim())) return { ok: false, why: '문의가 없습니다' };
    var q = q0; q.answers.push({ id: _().uid('an'), author: '포스트윙', text: String(text).trim(), at: q.answeredAt || PW.now() }); q.state = '답변완료'; q.cmSeen = memberCmts(q).length;
    if (sms) tell(memberId, '[포스트윙] 1:1 문의 "' + q.title + '" 에 답변이 달렸습니다.');
    PW.save(); return { ok: true };
  };
  /* 문의 답변(덧글) 하나 지우기. 남은 답변이 없으면 문의중으로 돌아감. 고객 화면은 q.answer(가장 마지막 답변)를 읽음 */
  PW.delInquiryAnswer = function (memberId, id, answerId) {
    var m = PW.member(memberId), q = m && (m.inquiries || []).filter(function (x) { return x.id === id; })[0]; if (!q) return { ok: false, why: '문의가 없습니다' };
    if (!q.answers) q.answers = q.answer ? [{ id: 'ans', author: '포스트윙', text: q.answer, at: q.answeredAt || '' }] : [];
    q.answers = q.answers.filter(function (a) { return a.id !== answerId; });
    var last = q.answers[q.answers.length - 1];
    if (last) { q.answer = last.text; q.answeredAt = last.at; q.state = '답변완료'; } else { q.answer = ''; q.answeredAt = ''; q.state = '문의중'; }
    PW.save(); return { ok: true };
  };
  PW.inquiryAnswers = function (q) { return (q.answers && q.answers.length) ? q.answers : (q.answer ? [{ id: 'ans', author: '포스트윙', text: q.answer, at: q.answeredAt || '' }] : []); };
  PW.viewInquiry = function (memberId, id) { var m = PW.member(memberId), q = m && (m.inquiries || []).filter(function (x) { return x.id === id; })[0]; if (q) { q.views = (q.views || 0) + 1; PW.save(); } return q; };
  PW.deleteInquiry = function (memberId, id) { var m = PW.member(memberId); if (!m) return { ok: false, why: '회원이 없습니다' }; m.inquiries = (m.inquiries || []).filter(function (x) { return x.id !== id; }); PW.save(); return { ok: true }; };

  /* ================= 홈페이지 ================= */
  function inRange(from, to, d) { return (!from || d >= from) && (!to || d <= to); }
  PW.activeBanners = function (d) { d = d || PW.today(); return PW.db.banners.filter(function (b) { return b.use && inRange(b.from, b.to, d); }).sort(function (a, b) { return a.order - b.order; }); };
  PW.activePopups = function (d) { d = d || PW.today(); return PW.db.popups.filter(function (p) { return p.use && inRange(p.from, p.to, d); }); };
  PW.pageBySlug = function (slug) { return PW.db.pages.filter(function (p) { return p.slug === slug && p.use; })[0]; };
  PW.activeEvents = function (d) { d = d || PW.today(); return PW.db.events.filter(function (e) { return e.use && inRange(e.showFrom, e.showTo, d); }).sort(function (a, b) { return a.order - b.order; }); };
  /* 고객 화면이 바로 쓰는 읽기 함수 (사용함·기간 안만, 정렬 순서대로) */
  PW.activeRecoms = function (kind) { return PW.db.recoms.filter(function (r) { return r.use !== false && (!kind || r.kind === kind); }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); }).map(function (r) { return Object.assign({}, r, { safeUrl: PW.safeUrl(r.url) }); }); };
  PW.shopCats = function () { return PW.db.shopCats.slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ko'); }); };
  PW.activeShopSites = function (catId) { return PW.db.shopSites.filter(function (x) { return x.use !== false && (!catId || x.cat === catId); }).sort(function (a, b) { return (a.order || 0) - (b.order || 0); }).map(function (x) { return Object.assign({}, x, { safeUrl: PW.safeUrl(x.url), catName: (find('shopCats', x.cat) || {}).name || '' }); }); };
  PW.eventById = function (id) { return PW.db.events.filter(function (e) { return e.id === id && e.use !== false; })[0] || null; };
  /* 고객에게 보일 미니몰 카테고리: 사용중이고 위 단계도 모두 사용중인 것 */
  function catVisible(id) { var c = find('mallCats', id), n = 0; while (c && n++ < 10) { if (c.use === false) return false; c = c.parent ? find('mallCats', c.parent) : null; } return true; }
  PW.mallCatVisible = function (id) { return !id || catVisible(id); };
  /* 판매 중인 미니몰 상품: 사용중·기간 안·카테고리 사용중. opt {cat(하위 포함), q, soldOut:true 면 품절도} */
  PW.mallItems = function (opt) {
    opt = opt || {}; var ids = opt.cat ? PW.mallCatIds(opt.cat) : null, q = String(opt.q || '').trim().toLowerCase();
    return PW.db.mall.filter(function (i) {
      var st = PW.mallState(i); if (st !== '판매중' && !(opt.soldOut && st === '품절')) return false;
      if (i.cat && !catVisible(i.cat)) return false;
      if (ids && ids.indexOf(i.cat) < 0) return false;
      return !q || String(i.name + ' ' + (i.nameEn || '') + ' ' + (i.brand || '')).toLowerCase().indexOf(q) >= 0;
    });
  };
  PW.mallCatsPublic = function () { return PW.mallCatTree().filter(function (n) { return catVisible(n.cat.id); }).map(function (n) { return { cat: n.cat, depth: n.depth, count: PW.mallItems({ cat: n.cat.id, soldOut: true }).length }; }); };
  /* 상품 하나(고객용). 사용안함·카테고리 중지면 null. 상태는 item.state */
  PW.mallItem = function (id) { var i = find('mall', id); if (!i || i.use === false || (i.cat && !catVisible(i.cat))) return null; return Object.assign({}, i, { state: PW.mallState(i) }); };
  /* 가격 기준은 한 가지: 판매가격(₩)이 장바구니·구매신청에서 내는 돈. 표시가격(¥)은 보여 주기용이고, 구매신청서 ¥ 단가는 판매가격 ÷ 적용환율(buyCny)로 채워 ¥ × 환율 = ₩ 가 맞게 함 */
  PW.mallPrice = function (item) {
    var fx = +(PW.db.settings.fx || {}).CNY || 1, krw = +item.price || 0;
    return { krw: krw, cny: +item.cny || 0, fx: fx, buyCny: Math.round(krw / fx * 100) / 100, basis: 'KRW' };
  };
  /* 출항 일정 저장. key = 센터+운송방식. 새로 만들 땐 이미 있으면 거부 */
  PW.scheduleSave = function (f, isNew) {
    var list = PW.db.settings.schedule; f.days = (f.days || []).map(Number).sort();
    if (!f.methodId || !PW.METHODS[f.methodId]) return { ok: false, why: '운송방식을 골라 주십시오' };
    if (!f.days.length) return { ok: false, why: '출항 요일을 하나 이상 골라 주십시오' };
    var cur = list.filter(function (s) { return s.centerId === f.centerId && s.methodId === f.methodId; })[0];
    if (isNew && cur) return { ok: false, why: '이미 같은 센터·운송방식의 일정이 있습니다. 수정으로 고쳐 주십시오' };
    if (!(+f.etaDays >= 0)) return { ok: false, why: '도착 예정 일수를 0 이상으로 적어 주십시오' };
    if (cur) { cur.days = f.days; cur.memo = f.memo || ''; cur.etaDays = +f.etaDays; }
    else list.push({ centerId: f.centerId, methodId: f.methodId, days: f.days, memo: f.memo || '', etaDays: +f.etaDays, closed: [] });
    PW.save(); return { ok: true };
  };
  PW.scheduleDelete = function (centerId, methodId) {
    var s = PW.db.settings; s.schedule = s.schedule.filter(function (x) { return !(x.centerId === centerId && x.methodId === methodId); });
    PW.save(); return { ok: true };
  };
  /* 날짜별 마감 켜고 끄기 */
  PW.scheduleClose = function (centerId, methodId, date) {
    var s = PW.db.settings.schedule.filter(function (x) { return x.centerId === centerId && x.methodId === methodId; })[0]; if (!s) return { ok: false, why: '일정이 없습니다' };
    s.closed = s.closed || []; var i = s.closed.indexOf(date); if (i >= 0) s.closed.splice(i, 1); else s.closed.push(date); s.closed.sort();
    PW.save(); return { ok: true, closed: i < 0 };
  };
  /* 그날 출항하는지(요일 맞고 마감 아님) / 다음 출항일과 도착 예정일 */
  PW.sails = function (s, date) { return (s.days || []).indexOf(pd(date).getDay()) >= 0 && (s.closed || []).indexOf(date) < 0; };
  PW.nextSail = function (centerId, methodId, from) {
    var s = PW.db.settings.schedule.filter(function (x) { return x.centerId === centerId && x.methodId === methodId; })[0]; if (!s) return null;
    for (var i = 0; i < 400; i++) { var d = addDays(from || PW.today(), i); if (PW.sails(s, d)) return { date: d, arrive: addDays(d, +s.etaDays || 0) }; }
    return null;
  };

  /* ================= 미니몰 ================= */
  /* 판매 여부: 사용 안 함 → 중지 / 상시 → 판매중 / 기간 앞 → 미오픈 / 기간 뒤 → 종료 / 재고 0 → 품절 */
  PW.mallState = function (it, d) {
    d = d || PW.today(); if (!it.use) return '중지';
    if (!it.always) { if (it.from && d < it.from) return '미오픈'; if (it.to && d > it.to) return '종료'; }
    return (+it.stock || 0) <= 0 ? '품절' : '판매중';
  };
  PW.mallCatPath = function (id) { var out = [], c = find('mallCats', id), n = 0; while (c && n++ < 10) { out.unshift(c.name); c = c.parent ? find('mallCats', c.parent) : null; } return out.join(' > '); };
  PW.mallCatTree = function () {
    var out = [];
    (function walk(parent, depth) { PW.db.mallCats.filter(function (c) { return (c.parent || '') === parent; }).sort(function (a, b) { return a.order - b.order; }).forEach(function (c) { out.push({ cat: c, depth: depth }); walk(c.id, depth + 1); }); })('', 0);
    return out;
  };
  /* 카테고리와 그 아래 카테고리 번호 모두 */
  PW.mallCatIds = function (id) { var ids = [id]; PW.db.mallCats.forEach(function (c) { if (c.parent === id) ids = ids.concat(PW.mallCatIds(c.id)); }); return ids; };
  PW.mallCatMove = function (id, parent) {
    var c = find('mallCats', id); if (!c) return { ok: false, why: '카테고리가 없습니다' };
    if (parent && PW.mallCatIds(id).indexOf(parent) >= 0) return { ok: false, why: '자기 아래 카테고리로는 옮길 수 없습니다' };
    c.parent = parent || ''; c.order = PW.db.mallCats.reduce(function (m, x) { return Math.max(m, x.order || 0); }, 0) + 1; PW.save(); return { ok: true };
  };

  /* ================= 통계 ================= */
  var SHIPPED = ['OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID'];
  function allOrders() { return PW.db.orders.concat(PW.db.merged || []); }
  function orderOf(id) { return PW.order(id) || (PW.db.merged || []).filter(function (o) { return o.id === id; })[0]; }
  function isShipped(o) { return !!o.shippedAt && SHIPPED.indexOf(o.status) >= 0; }
  function sumBoxes(o) { return (o.boxes || []).reduce(function (s, b) { return s + (+b.w || 0); }, 0); }
  function shipCalc(o) { var c = (o.charges || []).filter(function (x) { return x.type === 'SHIP' && x.calc; })[0]; return c ? c.calc : null; }
  function r2(n) { return Math.round(n * 100) / 100; }
  var COSTS = ['SHIP', 'BUY', 'EXTRA', 'CUSTOMS', 'RETURN'];

  /* 기간 안의 날짜·달·해 칸(빈 칸도 0 으로 보이게). unit: day | month | year */
  PW.statKeys = function (from, to, unit) {
    var out = [], k, n = 0;
    if (unit === 'year') { for (var y = +from.slice(0, 4); y <= +to.slice(0, 4) && n++ < 200; y++) out.push(String(y)); return out; }
    if (unit === 'month') { var y2 = +from.slice(0, 4), m2 = +from.slice(5, 7); while ((k = y2 + '-' + pad(m2)) <= to.slice(0, 7) && n++ < 600) { out.push(k); m2++; if (m2 > 12) { m2 = 1; y2++; } } return out; }
    for (var d = from; d <= to && n++ < 1500; d = addDays(d, 1)) out.push(d);
    return out;
  };
  function keyFor(date, unit) { return unit === 'year' ? date.slice(0, 4) : unit === 'month' ? date.slice(0, 7) : date.slice(0, 10); }
  PW.statDefaults = function (unit) {
    var t = PW.today(), y = t.slice(0, 4);
    return unit === 'year' ? { from: (+y - 4) + '-01-01', to: t } : unit === 'month' ? { from: y + '-01-01', to: t } : { from: addDays(t, -29), to: t };
  };

  PW.stats = {};
  /* 주문 통계. 접수 = 접수일(임시저장 제외) / 출고 = 출고완료일 / 무게는 출고한 주문 기준 / 매출 = 결제일 기준 결제 금액
     opt: {from,to,centerId,methodId,type,unit} → {unit, rows:[{key,recv,ship,realW,applyW,cbm,rev,revBy{}}], total} */
  PW.stats.orders = function (opt) {
    opt = opt || {}; var unit = opt.unit || 'day', def = PW.statDefaults(unit), from = opt.from || def.from, to = opt.to || def.to;
    function ok(o) { return o && (!opt.centerId || o.centerId === opt.centerId) && (!opt.methodId || o.methodId === opt.methodId) && (!opt.type || o.type === opt.type); }
    var map = {}, rows = PW.statKeys(from, to, unit).map(function (k) { var r = { key: k, recv: 0, ship: 0, realW: 0, applyW: 0, cbm: 0, rev: 0, revBy: {} }; COSTS.forEach(function (c) { r.revBy[c] = 0; }); map[k] = r; return r; });
    PW.db.orders.forEach(function (o) {
      if (!ok(o)) return;
      var d = (o.created || '').slice(0, 10);
      if (o.status !== 'TEMP' && inRange(from, to, d) && map[keyFor(d, unit)]) map[keyFor(d, unit)].recv += 1;
      if (isShipped(o)) {
        var sd = o.shippedAt.slice(0, 10); if (!inRange(from, to, sd) || !map[keyFor(sd, unit)]) return;
        var r = map[keyFor(sd, unit)], c = shipCalc(o); r.ship += 1; r.realW += sumBoxes(o);
        if (c) { if (o.methodId === 'LCL') r.cbm += c.cbm || 0; else r.applyW += c.applyW || 0; }
      }
    });
    PW.livePayments().forEach(function (p) {
      var o = orderOf(p.orderId); if (!ok(o) && (opt.centerId || opt.methodId || opt.type)) return;
      var d = (p.at || '').slice(0, 10); if (!inRange(from, to, d) || !map[keyFor(d, unit)]) return;
      var r = map[keyFor(d, unit)]; var net = PW.payNet ? PW.payNet(p) : p.amount; r.rev += net; r.revBy[p.type] = (r.revBy[p.type] || 0) + net;   // 9차(s7): 상품취소 환불분을 뺀 순결제액
    });
    var total = { key: '합계', recv: 0, ship: 0, realW: 0, applyW: 0, cbm: 0, rev: 0, revBy: {} }; COSTS.forEach(function (c) { total.revBy[c] = 0; });
    rows.forEach(function (r) { r.realW = r2(r.realW); r.applyW = r2(r.applyW); r.cbm = Math.round(r.cbm * 1000) / 1000; ['recv', 'ship', 'realW', 'applyW', 'cbm', 'rev'].forEach(function (f) { total[f] += r[f]; }); COSTS.forEach(function (c) { total.revBy[c] += r.revBy[c]; }); });
    total.realW = r2(total.realW); total.applyW = r2(total.applyW); total.cbm = Math.round(total.cbm * 1000) / 1000;
    return { unit: unit, from: from, to: to, rows: rows, total: total };
  };
  /* 회원별 통계(기간 안). 정렬은 결제 금액 큰 순 → 출고 건수 → 이름 */
  PW.stats.members = function (opt) {
    opt = opt || {}; var from = opt.from || '', to = opt.to || '';
    var map = {}, rows = PW.db.members.map(function (m) { var r = { memberId: m.id, name: m.name, box: m.box, loginId: m.loginId, recv: 0, ship: 0, paid: 0, weight: 0, balance: m.balance }; map[m.id] = r; return r; });
    PW.db.orders.forEach(function (o) {
      var r = map[o.memberId]; if (!r) return;
      if (o.status !== 'TEMP' && inRange(from, to, (o.created || '').slice(0, 10))) r.recv += 1;
      if (isShipped(o) && inRange(from, to, o.shippedAt.slice(0, 10))) { r.ship += 1; r.weight += sumBoxes(o); }
    });
    PW.livePayments().forEach(function (p) { var r = map[p.memberId]; if (r && inRange(from, to, (p.at || '').slice(0, 10))) r.paid += PW.payNet ? PW.payNet(p) : p.amount; });
    rows.forEach(function (r) { r.weight = r2(r.weight); });
    rows.sort(function (a, b) { return b.paid - a.paid || b.ship - a.ship || a.name.localeCompare(b.name); });
    rows.forEach(function (r, i) { r.rank = i + 1; });
    return rows;
  };

  /* 아름식 표: 년(월 12칸) 또는 년+월(일 칸) 안에서 신청구분별 완료 건수와 비용 구분별 결제 금액. memberId·centerId 로 좁힘
     돌려줌 {n, ship:{delivery:[],buy:[],return:[],mall:[]}, cost:{BUY:[],SHIP:[],RETURN:[],CUSTOMS:[],EXTRA:[],MALL:[]}} */
  var MTYPES = ['delivery', 'buy', 'return', 'mall'], MCOSTS = ['BUY', 'SHIP', 'RETURN', 'CUSTOMS', 'EXTRA', 'MALL'];
  PW.MTYPE_NAME = { delivery: '배송대행', buy: '구매대행', 'return': '반품대행', mall: '쇼핑몰' };
  PW.MCOST_NAME = { BUY: '구매비용', SHIP: '국제 배송비용', RETURN: '반품비용', CUSTOMS: '통관비용', EXTRA: '추가비용', MALL: '쇼핑몰비용' };
  PW.stats.matrix = function (opt) {
    var y = String(opt.year), mo = opt.month ? pad(opt.month) : '', n = mo ? new Date(+y, +mo, 0).getDate() : 12, res = { n: n, ship: {}, cost: {} };
    function arr() { var a = []; for (var i = 0; i < n; i++) a.push(0); return a; }
    MTYPES.forEach(function (t) { res.ship[t] = arr(); }); MCOSTS.forEach(function (c) { res.cost[c] = arr(); });
    function idx(date) { if (date.slice(0, 4) !== y) return -1; if (mo) return date.slice(5, 7) === mo ? +date.slice(8, 10) - 1 : -1; return +date.slice(5, 7) - 1; }
    function ok(o) { return o && (!opt.memberId || o.memberId === opt.memberId) && (!opt.centerId || o.centerId === opt.centerId); }
    function logDate(o, needle) { var hit = null; (o.log || []).forEach(function (l) { if (String(l.text).indexOf(needle) >= 0) hit = l; }); return hit ? hit.at.slice(0, 10) : (o.updated || o.created || '').slice(0, 10); }
    var BUY_EARLY = ['TEMP', 'BUY_QUOTE', 'BUY_PAY_WAIT', 'BUY_PAID', 'CANCEL'];
    PW.db.orders.forEach(function (o) {
      if (!ok(o) || !res.ship[o.type]) return;
      var dt = '';
      if (o.type === 'return') { if (['RET_DONE', 'REFUND_DONE'].indexOf(o.status) >= 0) dt = logDate(o, '반품완료'); }
      else if (o.type === 'buy') { if (isShipped(o)) dt = o.shippedAt.slice(0, 10); else if (BUY_EARLY.indexOf(o.status) < 0) dt = logDate(o, '구매완료'); }   // 구매 건수는 구매완료(배송으로 이어졌으면 출고완료) 때 셈
      else if (isShipped(o)) dt = o.shippedAt.slice(0, 10);
      if (!dt) return; var i = idx(dt); if (i >= 0) res.ship[o.type][i] += 1;
    });
    PW.livePayments().forEach(function (p) { var o = orderOf(p.orderId); if (!ok(o) && (opt.memberId || opt.centerId)) return; if (!res.cost[p.type]) return; var i = idx((p.at || '').slice(0, 10)); if (i >= 0) res.cost[p.type][i] += PW.payNet ? PW.payNet(p) : p.amount; });
    return res;
  };
  PW.stats.memberMatrix = function (opt) {
    return PW.db.members.map(function (m) { var r = PW.stats.matrix({ year: opt.year, month: opt.month, memberId: m.id }); r.member = m; return r; });
  };
  /* 회원 × 12달 (출고 건수·접수 건수) */
  PW.stats.memberMonthly = function (year) {
    var map = {}, rows = PW.db.members.map(function (m) { var r = { memberId: m.id, name: m.name, box: m.box, ship: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], recv: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }; map[m.id] = r; return r; });
    PW.db.orders.forEach(function (o) {
      var r = map[o.memberId]; if (!r) return;
      if (o.status !== 'TEMP' && (o.created || '').slice(0, 4) === String(year)) r.recv[+o.created.slice(5, 7) - 1] += 1;
      if (isShipped(o) && o.shippedAt.slice(0, 4) === String(year)) r.ship[+o.shippedAt.slice(5, 7) - 1] += 1;
    });
    return rows;
  };
  /* 작업자 일: 입고스캔(db.packages[].worker) · 포장(주문 기록 중 '→ 포장준비중' 의 마지막 사람) · 출고(주문 기록 중 '→ 출고대기' 의 마지막 사람) */
  function lastEvent(o, needle, from, to) {
    var hit = null; (o.log || []).forEach(function (l) { if (l.text.indexOf(needle) >= 0 && inRange(from, to, l.at.slice(0, 10))) hit = l; }); return hit;
  }
  PW.stats.workers = function (opt) {
    opt = opt || {}; var from = opt.from || '', to = opt.to || '', map = {};
    function W(n) { n = n || '(이름 없음)'; return map[n] || (map[n] = { worker: n, inbound: 0, pack: 0, out: 0, total: 0, days: 0 }); }
    (PW.db.settings.workers || []).forEach(function (n) { W(n); });
    PW.db.packages.forEach(function (p) { if (inRange(from, to, (p.at || '').slice(0, 10))) W(p.worker).inbound += 1; });
    allOrders().forEach(function (o) { var a = lastEvent(o, '→ 포장준비중', from, to), b = lastEvent(o, '→ 출고대기', from, to); if (a) W(a.actor).pack += 1; if (b) W(b.actor).out += 1; });
    var span = from && to ? Math.max(1, Math.round((pd(to) - pd(from)) / 864e5) + 1) : 1;
    return Object.keys(map).map(function (k) { var r = map[k]; r.total = r.inbound + r.pack + r.out; r.avg = r2(r.total / span); r.span = span; return r; });
  };
  /* 작업자 로그: 포장한 주문 1건 = 1줄 */
  PW.stats.workerLog = function (opt) {
    opt = opt || {}; var from = opt.from || '', to = opt.to || '', out = [];
    allOrders().forEach(function (o) {
      var a = lastEvent(o, '→ 포장준비중', from, to); if (!a) return;
      var m = PW.member(o.memberId) || {}, trk = (o.items || []).map(function (i) { return i.tracking; }).filter(Boolean);
      out.push({ orderId: o.id, memberId: o.memberId, memberName: m.name || '', box: m.box || '', receiver: (o.receiver || {}).nameKo || '', krTracking: o.krTracking || '', trackings: trk, packedAt: a.at, worker: a.actor, shippedAt: isShipped(o) ? o.shippedAt : '' });
    });
    out.sort(function (a, b) { return b.packedAt.localeCompare(a.packedAt); }); return out;
  };
})(typeof window !== 'undefined' ? window : globalThis);
