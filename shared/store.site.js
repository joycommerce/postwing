/* 포스트윙 공용 자료 — 사이트 확장: 게시판·배너·팝업·페이지·미니몰·출항일정·통계 (store.js 뒤에 자동으로 불림)
   db.boards / db.posts / db.banners / db.popups / db.pages / db.mall / db.mallCats / db.recoms / db.shopSites / db.shopCats / db.events
   settings.schedule[] = {centerId, methodId, days[0=일..6=토], memo, etaDays, closed[날짜]}  ← 고객 화면(track.js)이 읽는 칸(methodId, days)은 그대로
   통계: PW.stats.orders / members / memberMonthly / workers / workerLog */
(function (root) {
  'use strict';
  var PW = root.PW;
  var _ = function () { return PW._; };
  /* TERMS-BEGIN (tools/build_terms.py 가 만든 글 — 손으로 고치지 말고 그 파일의 값을 고쳐 다시 만들 것) */
  var TERMS_VER = "2026-12-24";
  var TERMS_HTML = "<h3>제1장 총칙</h3><h4>제1조 (목적)</h4><p>이 약관은 주식회사 포스트윙(이하 \"회사\")이 포스트윙 웹사이트(이하 \"사이트\")에서 제공하는 배송대행·구매대행·결제대행·재고보관 및 이에 딸린 서비스(이하 \"서비스\")를 이용할 때 회사와 회원 사이의 권리·의무, 책임 사항과 이용 절차를 정하는 것을 목적으로 합니다.</p><h4>제2조 (정의)</h4><p>이 약관에서 쓰는 말의 뜻은 다음과 같습니다.</p><p>1. \"회원\"이란 이 약관에 동의하고 사이트에 가입하여 아이디를 받은 사람을 말하며, 개인 회원과 사업자 회원으로 나눕니다.</p><p>2. \"개인 회원\"이란 본인이 쓸 물품을 들여오기 위해 가입한 회원을 말합니다.</p><p>3. \"사업자 회원\"이란 사업자등록증을 내고 회사의 확인을 받은 회원을 말합니다. 판매·사업 목적의 수입, 사업자 통관, LCL, 재고보관, 직출고, 오픈마켓 연동은 사업자 회원만 이용할 수 있습니다.</p><p>4. \"사서함 번호\"란 회사가 회원마다 정해 주는 고유 번호로, 센터에 도착한 물품의 주인을 가리는 데 씁니다.</p><p>5. \"센터\"란 회사가 중국에서 물품을 받고 검수·포장·보관·출고하는 물류 센터를 말하며, 위해·광저우·이우 센터가 있습니다.</p><p>6. \"배송대행\"이란 회원이 중국 쇼핑몰에서 직접 산 물품을 센터에서 받아 검수·포장한 뒤 해운·항공·LCL 로 인천까지 운송하고, 통관을 거쳐 회원이 정한 국내 주소나 마켓 물류센터까지 보내는 서비스를 말합니다.</p><p>7. \"구매대행\"이란 회원이 알려 준 상품(1688·타오바오 등)을 회사가 회원을 대신하여 주문·결제하고, 센터로 받은 뒤 배송대행으로 이어 주는 서비스를 말합니다.</p><p>8. \"결제대행\"이란 회원이 중국 판매자와 직접 거래하되 대금만 회사가 회원을 대신하여 판매자에게 지급하는 서비스를 말합니다.</p><p>9. \"재고보관\"이란 사업자 회원의 물품을 센터에 재고로 보관하다가 회원의 출고 지시에 따라 꺼내 보내는 서비스(3PL)를 말합니다.</p><p>10. \"직출고\"란 통관을 마친 물품을 회원의 쿠팡 로켓그로스 또는 네이버 N배송 물류센터로 바로 보내는 서비스를 말합니다.</p><p>11. \"오픈마켓 연동\"이란 회원이 맡긴 오픈마켓 연동 키(API 키 등)로 회사가 회원의 마켓 주문을 불러와 신청서 작성·출고에 쓰는 기능을 말합니다.</p><p>12. \"신청서\"란 회원이 서비스를 신청하면서 품목·수량·단가·받는 사람 등을 적어 내는 사이트의 양식을 말합니다.</p><p>13. \"예치금\"이란 회원이 서비스 요금을 내기 위해 회사에 미리 넣어 둔 돈을 말합니다.</p><p>14. \"미신청 물품(노데이터)\"이란 신청서 없이 센터에 도착하여 주인을 확인할 수 없는 물품을 말합니다.</p><p>15. \"요금표\"란 배송비·대행 수수료·부가서비스 요금·보관료 등을 사이트에 공지한 표를 말합니다.</p><h4>제3조 (약관의 게시와 개정)</h4><p>1. 회사는 이 약관과 상호, 대표자, 주소, 사업자등록번호, 통신판매업 신고번호, 연락처, 개인정보 보호책임자를 사이트 첫 화면 바닥에 게시합니다.</p><p>2. 회사는 「약관의 규제에 관한 법률」, 「전자상거래 등에서의 소비자보호에 관한 법률」 등 관계 법령을 어기지 않는 범위에서 이 약관을 고칠 수 있습니다.</p><p>3. 약관을 고칠 때에는 적용일과 고치는 까닭을 밝혀 적용일 7일 전부터 사이트에 공지합니다. 회원에게 불리하게 바꾸는 경우에는 적용일 30일 전부터 공지하고, 가입할 때 적은 이메일·문자 등으로 따로 알립니다.</p><p>4. 회원이 적용일까지 거부 의사를 밝히지 않으면 고친 약관에 동의한 것으로 본다는 내용을 제3항의 공지·통지에 함께 적습니다. 고친 약관에 동의하지 않는 회원은 탈퇴할 수 있습니다.</p><p>5. 고친 약관은 적용일 이후에 성립하는 이용 계약에만 적용하며, 그 전에 성립한 계약에는 고치기 전 약관을 적용합니다.</p><h4>제4조 (약관 밖의 사항)</h4><p>1. 요금표, 이용안내, 수입금지품목 안내 등 사이트에 공지한 개별 안내는 이 약관의 일부로 봅니다. 개별 안내와 이 약관이 다르면 회원에게 유리한 쪽을 적용합니다.</p><p>2. 이 약관에 정하지 않은 사항은 관계 법령과 공정거래위원회가 정한 해외구매 관련 표준약관, 일반 상관례에 따릅니다.</p><h3>제2장 회원</h3><h4>제5조 (회원가입)</h4><p>1. 가입을 원하는 사람은 회사가 정한 양식에 정보를 적고 이 약관과 개인정보 수집·이용에 동의하여 가입을 신청합니다. 회사는 신청을 받으면 사서함 번호를 정해 주고 가입을 마칩니다.</p><p>2. 만 14세 미만은 가입할 수 없습니다.</p><p>3. 회사는 다음 중 하나에 해당하는 신청은 받지 않거나, 가입 뒤라도 해지할 수 있습니다.</p><p style=\"padding-left:32px\">1. 다른 사람의 이름·연락처·사업자 정보를 쓴 경우</p><p style=\"padding-left:32px\">2. 적은 내용이 사실과 다르거나 필수 항목이 빠진 경우</p><p style=\"padding-left:32px\">3. 제10조에 따라 자격을 잃은 뒤 다시 가입하려는 경우</p><p style=\"padding-left:32px\">4. 법령을 어기는 목적으로 서비스를 쓰려는 것이 분명한 경우</p><p>4. 사업자 회원은 가입할 때 또는 가입 뒤 회원정보 수정에서 사업자등록증을 내야 하며, 회사가 확인하기 전까지는 개인 회원과 같은 서비스만 이용할 수 있습니다.</p><h4>제6조 (회원정보의 변경)</h4><p>1. 회원은 이름·연락처·이메일·배송지·사업자 정보가 바뀌면 바로 사이트에서 고쳐야 합니다.</p><p>2. 회원이 정보를 고치지 않아 생긴 통지 누락·배송 오류·통관 지연은 회사가 책임지지 않습니다. 다만 회사의 고의 또는 과실이 있는 경우에는 그렇지 않습니다.</p><h4>제7조 (아이디와 비밀번호의 관리)</h4><p>1. 아이디와 비밀번호는 회원이 관리하며, 다른 사람에게 빌려주거나 넘길 수 없습니다.</p><p>2. 회원은 아이디·비밀번호가 도용되었거나 다른 사람이 쓰고 있음을 안 때에는 바로 회사에 알리고 안내에 따라야 합니다.</p><p>3. 회원이 제1항·제2항을 지키지 않아 생긴 손해는 회사가 책임지지 않습니다. 다만 회사의 시스템 관리 잘못으로 생긴 손해는 그렇지 않습니다.</p><h4>제8조 (회원에 대한 통지)</h4><p>1. 회사는 회원이 적은 휴대폰(알림톡·문자)·이메일·사이트 알림으로 회원에게 알립니다.</p><p>2. 모든 회원에게 알릴 일은 사이트 공지사항에 7일 이상 게시하는 것으로 개별 통지를 대신할 수 있습니다. 다만 요금 청구, 보관기간 만료, 물품 처분, 손해배상처럼 회원의 거래에 큰 영향을 주는 일은 개별로 알립니다.</p><h4>제9조 (회원 탈퇴)</h4><p>1. 회원은 언제든지 사이트에서 탈퇴를 신청할 수 있으며, 회사는 바로 처리합니다.</p><p>2. 다만 센터에 보관 중이거나 운송 중인 물품, 결제하지 않은 요금, 남은 예치금이 있으면 이를 정리한 뒤 탈퇴가 끝납니다. 회사는 탈퇴 신청 때 정리할 내용을 알립니다.</p><p>3. 남은 예치금은 회원이 알려 준 본인 명의 계좌로 돌려드립니다.</p><p>4. 탈퇴하면 개인정보는 개인정보처리방침에 따라 파기합니다. 다만 법령이 보관을 정한 기록은 그 기간 동안 따로 보관합니다.</p><h4>제10조 (회원 자격의 제한·정지·상실)</h4><p>1. 회사는 회원이 다음 중 하나에 해당하면 서비스 이용을 제한하거나 정지할 수 있습니다.</p><p style=\"padding-left:32px\">1. 가입 또는 신청 때 거짓 내용을 적은 경우</p><p style=\"padding-left:32px\">2. 요금을 결제 기한이 지나도록 내지 않은 경우</p><p style=\"padding-left:32px\">3. 제15조의 허위신고·분할신고, 제14조의 금지 물품 반입처럼 법령이나 이 약관이 금지하는 일을 한 경우</p><p style=\"padding-left:32px\">4. 다른 회원의 이용을 방해하거나 회사의 업무를 방해한 경우</p><p>2. 회사는 이용을 제한하거나 정지하기 전에 그 까닭과 기간을 알리고 15일 이상 소명할 기회를 드립니다. 다만 수사기관·세관의 요청이 있는 등 급한 경우에는 먼저 조치한 뒤 알릴 수 있습니다.</p><p>3. 제한·정지 뒤에도 같은 일이 되풀이되거나 15일 안에 고쳐지지 않으면 회사는 회원 자격을 없앨 수 있으며, 그 전에 다시 한 번 알리고 소명 기회를 드립니다.</p><p>4. 자격을 잃은 회원의 보관 물품·예치금은 제9조 제2항·제3항에 따라 정리합니다.</p><h3>제3장 공통 사항</h3><h4>제11조 (서비스의 종류)</h4><p>회사가 제공하는 서비스는 다음과 같습니다. 서비스별 세부 조건과 요금은 이용안내와 요금표에 공지합니다.</p><p>1. 배송대행 (해운·항공·LCL, 개인 통관·사업자 통관)</p><p>2. 구매대행 (1688·타오바오 상품 대리 주문, 자동 주문 포함)</p><p>3. 결제대행</p><p>4. 재고보관(3PL)</p><p>5. 쿠팡 로켓그로스·네이버 N배송 직출고</p><p>6. 오픈마켓 연동</p><p>7. 검수·사진·재포장·합배송 등 부가서비스</p><h4>제12조 (이용 계약의 성립)</h4><p>1. 회원이 사이트에서 신청서를 내고, 회사가 접수 확인을 회원에게 알려 그 알림이 회원에게 도달한 때에 그 신청에 대한 이용 계약이 성립합니다.</p><p>2. 배송대행의 경우 계약 성립 이후 회사는 센터에서 물품을 받는 일부터 책임을 집니다.</p><p>3. 회사는 접수 확인 알림에 신청 내용과 이후 절차(입고 확인, 요금 청구, 결제, 출고)를 함께 적습니다.</p><h4>제13조 (신청의 보완과 거절)</h4><p>1. 회사는 신청 내용에 다음과 같은 문제가 있으면 먼저 회원에게 보완을 요청하고, 보완되면 정상으로 처리합니다.</p><p style=\"padding-left:32px\">1. 품목·수량·단가·받는 사람 정보가 빠졌거나 실제 물품과 다른 경우</p><p style=\"padding-left:32px\">2. 판매자의 포장이 약해 그대로 운송하기 어려운 경우</p><p style=\"padding-left:32px\">3. 회원과 연락이 닿지 않는 경우</p><p>2. 보완 요청 뒤 7일이 지나도 보완되지 않거나, 다음 중 하나에 해당하면 회사는 신청을 거절하거나 계약을 해제할 수 있습니다. 이 경우 그 까닭을 알립니다.</p><p style=\"padding-left:32px\">1. 제14조의 수입금지·제한 물품인 경우</p><p style=\"padding-left:32px\">2. 제15조를 어겨 거짓 신고나 분할 신고를 요구하는 경우</p><p style=\"padding-left:32px\">3. 미성년자가 「청소년 보호법」상 유해물품을 신청하는 경우</p><p style=\"padding-left:32px\">4. 선택한 운송 수단(항공 등)으로 보낼 수 없는 물품인 경우</p><p>3. 제2항에 따라 계약을 해제할 때 이미 생긴 반송비·보관료 등 실제 비용은 회원이 부담합니다. 다만 회사의 잘못으로 거절한 경우에는 그렇지 않습니다.</p><h4>제14조 (수입금지·제한 물품)</h4><p>1. 회원은 관세법, 대외무역법, 식품위생법, 약사법, 전파법, 화학물질 관련 법령 등 대한민국과 중국의 법령이 수출입을 금지하거나 제한하는 물품을 신청할 수 없습니다. 주요 품목은 사이트 「수입금지품목」 안내에 공지합니다.</p><p>2. 운송사가 받지 않는 물품(배터리·액체·스프레이·분말 등 항공 불가 품목, 위험물)은 운송 수단에 따라 제한됩니다.</p><p>3. 센터 검수에서 금지·제한 물품이 확인되면 회사는 회원에게 알리고 반송·폐기·다른 운송 수단 중 처리 방법을 정하도록 요청합니다. 회원이 7일 안에 정하지 않으면 회사는 다시 한 번 알린 뒤 판매자 반송 또는 폐기할 수 있으며, 그 비용은 회원이 부담합니다.</p><p>4. 세관 검사에서 통관이 거부되거나 폐기·반송 명령이 내려진 물품은 세관의 결정에 따르며, 그에 따른 관세·벌금·과태료·폐기비·반송비는 회원이 부담합니다. 다만 회사가 신청 내용과 다르게 신고하는 등 회사의 잘못으로 생긴 경우에는 회사가 부담합니다.</p><p>5. 수사기관·세관 등 관계 기관이 법에 따라 물품을 요구하면 회사는 회원에게 알리고 그 기관에 넘깁니다.</p><h4>제15조 (정확한 신고와 분할 배송 허위신고 금지)</h4><p>1. 신청서에 적은 품목·수량·단가·받는 사람은 그대로 세관에 신고되므로, 회원은 사실대로 적어야 합니다.</p><p>2. 회원은 다음 일을 회사에 요구하거나 스스로 해서는 안 됩니다.</p><p style=\"padding-left:32px\">1. 면세 한도 안에 들도록 가격을 낮추어 적거나(저가 신고) 품목을 다르게 적는 일</p><p style=\"padding-left:32px\">2. 한 번에 들어올 물품을 면세를 받으려고 여러 건으로 나누어 신고하는 일(분할 배송)</p><p style=\"padding-left:32px\">3. 다른 사람의 개인통관고유부호·사업자등록번호를 쓰는 일</p><p style=\"padding-left:32px\">4. 개인 통관으로 판매용 물품을 들여오는 일</p><p>3. 회사는 제2항에 해당한다고 볼 만한 사정이 있으면 신청을 보완하도록 요청하거나 거절할 수 있습니다.</p><p>4. 회원이 제1항·제2항을 어겨 생긴 관세 추징, 가산세, 과태료, 통관 지연, 회사가 입은 손해는 회원이 부담합니다.</p><h4>제16조 (통관)</h4><p>1. 개인 통관은 받는 사람을 납세의무자로 하여 개인통관고유부호로 진행하며, 사업자 통관은 사업자 회원을 수입자로 하여 사업자등록번호로 진행합니다.</p><p>2. 회사는 회사가 정한 관세사·통관 업체를 통해 통관 절차를 밟습니다. 관세·부가세 등 세금은 통관 업체가 먼저 세관에 내고, 회사가 회원에게 청구하여 정산합니다.</p><p>3. 같은 날 들어오는 여러 건은 세관이 합쳐서 과세할 수 있으며, 이에 따른 세금은 회원이 부담합니다.</p><p>4. 전자기기의 전파 인증, 식품·화장품의 요건 확인처럼 품목별 수입 요건을 갖추는 일은 회원의 책임입니다. 회사는 아는 범위에서 미리 안내합니다.</p><h4>제17조 (요금과 결제)</h4><p>1. 서비스 요금은 요금표에 따라 정하며, 배송대행 요금은 센터 입고·검수·포장 뒤 무게와 부피로 확정하여 회원에게 청구합니다.</p><p>2. 결제 방법은 무통장입금과 예치금입니다. 회사가 다른 결제 방법을 더하면 사이트에 공지합니다.</p><p>3. 회원은 청구를 받은 날부터 30일 안에 결제해야 합니다. 결제된 물품부터 차례로 출고합니다.</p><p>4. 요금표를 바꿀 때에는 적용일 7일 전에 공지하며, 이미 성립한 계약에는 바꾸기 전 요금을 적용합니다.</p><p>5. 무통장입금은 회원 이름(또는 상호)과 입금자명이 다르면 확인이 늦어질 수 있으므로, 다를 때에는 사이트에서 입금자명을 알려 주셔야 합니다.</p><h4>제18조 (예치금)</h4><p>1. 회원은 무통장입금으로 예치금을 넣을 수 있으며, 회사는 입금이 확인되면 예치금에 반영합니다.</p><p>2. 예치금은 서비스 요금 결제에만 쓸 수 있으며, 이자가 붙지 않습니다.</p><p>3. 회원은 언제든 남은 예치금을 본인 명의 계좌로 돌려받도록 신청할 수 있으며, 회사는 신청일부터 7영업일 안에 돌려드립니다. 송금 수수료는 회사가 부담합니다.</p><p>4. 이벤트 등으로 회사가 무상으로 준 금액(쿠폰·포인트)은 돌려받을 수 있는 예치금에 들어가지 않습니다.</p><h4>제19조 (차액정산)</h4><p>1. 회원이 낸 금액과 실제 비용(상품 가격, 중국 내 배송비, 환율, 실제 무게, 관세율·품목분류 변경 등)이 다르면 회사는 그 차이를 비율과 관계없이 정산합니다.</p><p>2. 더 받은 금액은 회원의 예치금으로 돌려드리거나, 회원이 원하면 계좌로 돌려드립니다. 모자란 금액은 회원에게 청구합니다.</p><p>3. 회사는 정산 내역과 근거를 사이트에서 볼 수 있게 합니다.</p><h3>제4장 배송대행</h3><h4>제20조 (신청과 입고)</h4><p>1. 회원은 중국 쇼핑몰에서 결제할 때 배송지에 회사가 알려 준 센터 주소를 적고, 받는 사람 칸에 사서함 번호를 붙여야 합니다.</p><p>2. 회원은 물품이 센터에 도착하기 전에 신청서를 내고, 판매자가 발송하면 운송장(트래킹) 번호를 입력합니다.</p><p>3. 회사는 물품이 센터에 도착하면 입고 사실을 회원에게 알립니다.</p><p>4. 사서함 번호나 운송장 번호가 빠져 주인을 확인할 수 없는 물품은 제24조의 미신청 물품으로 처리합니다.</p><h4>제21조 (검수)</h4><p>1. 기본 검수는 겉포장 상태와 품목·수량이 신청서와 맞는지 확인하는 것이며, 확인 결과와 사진을 사이트에 올립니다. 기본 검수의 자세한 범위는 이용안내에 공지합니다.</p><p>2. 상품의 작동, 진품 여부, 세부 사양(색상·사이즈 등)까지 확인하는 정밀 검수는 회원이 신청한 경우에 요금표에 따른 요금을 받고 합니다.</p><p>3. 검수에서 신청서와 다른 점이 확인되면 회사는 회원에게 알리고 처리 방법을 묻습니다.</p><p>4. 회사는 회원이 신청한 검수 범위에서 확인했어야 할 잘못을 놓친 경우 책임을 집니다.</p><h4>제22조 (포장과 재포장)</h4><p>1. 회사는 판매자가 보낸 포장 그대로 운송하는 것을 원칙으로 합니다.</p><p>2. 운송비를 줄이거나 안전하게 보내기 위한 재포장(박스 줄이기, 보강 포장 등)은 신청서에서 회원이 고르거나 미리 동의한 경우에만 합니다.</p><p>3. 다만 겉포장이 찢어져 그대로 보내면 파손·분실 위험이 큰 경우에는 최소한의 보강을 하고 바로 회원에게 알립니다.</p><h4>제23조 (합배송과 분할배송)</h4><p>1. 회원은 센터에 도착했거나 도착할 여러 건을 한 번에 보내도록(합배송) 신청할 수 있습니다.</p><p>2. 회원은 한 건을 여러 건으로 나누어 보내도록(분할배송) 신청할 수 있습니다. 다만 제15조 제2항 제2호의 면세를 위한 분할은 받지 않습니다.</p><p>3. 합배송 중 일부가 30일이 지나도 도착하지 않으면 회사는 회원과 상의하여 도착한 물품부터 청구·출고할 수 있습니다.</p><h4>제24조 (미신청 물품)</h4><p>1. 회사는 미신청 물품이 도착하면 사진과 운송장 번호 등 확인할 수 있는 정보를 사이트 「노데이터」 게시판에 올립니다.</p><p>2. 회원은 본인 물품임을 밝히고 신청서를 내어 찾아갈 수 있으며, 도착일부터 신청일까지의 보관료를 함께 냅니다.</p><p>3. 게시일부터 60일이 지나도 주인이 나타나지 않으면 회사는 사이트에 처리 예정을 다시 30일 이상 게시한 뒤 판매자 반송·폐기 또는 처분할 수 있으며, 처분한 경우 그 내역을 게시합니다.</p><h4>제25조 (보관 기간과 보관료, 기간을 넘긴 물품의 처리)</h4><p>1. 무료 보관 기간은 센터에 입고된 날부터 30일입니다. 이를 넘기면 31일째에 5,000원, 그 뒤 하루 500원의 보관료를 받습니다. 부피가 큰 화물(LCL 등)의 보관료는 요금표에 따릅니다.</p><p>2. 청구 뒤 결제 기한이 지나도 결제하지 않으면 회사는 15일 이상의 기간을 정하여 결제를 요청합니다(이하 \"최고\").</p><p>3. 최고한 기간이 지나도 결제하지 않거나 연락이 닿지 않으면, 회사는 처분 예정일을 15일 전에 다시 알린 뒤 물품을 처분하여 밀린 요금과 보관료에 충당할 수 있습니다. 충당하고 남은 금액은 회원에게 돌려드리고, 모자란 금액은 회원에게 청구합니다.</p><p>4. 보관 기간을 넘긴 물품이 도난·분실·훼손되어도 회사는 고의 또는 중대한 과실이 없으면 책임지지 않습니다.</p><h4>제26조 (이상 물품의 임시 조치)</h4><p>1. 입고 때 냄새, 액체 샘, 부패, 위험물 의심 등 이상이 있으면 회사는 다른 물품을 지키기 위해 그 물품을 따로 옮겨 두는 등 임시 조치를 하고 바로 회원에게 알립니다.</p><p>2. 임시 조치 뒤 처리는 회원의 요청에 따르며, 그 비용은 회원이 부담합니다. 다만 이상이 회사의 잘못으로 생긴 경우에는 회사가 부담합니다.</p><p>3. 임시 조치 중 생긴 손해는 회사에 고의 또는 중대한 과실이 없으면 회사가 책임지지 않습니다.</p><h4>제27조 (출고와 운송)</h4><p>1. 회사는 결제가 확인된 물품을 회원이 고른 운송 수단(해운·항공·LCL)으로 인천까지 보냅니다.</p><p>2. 통관을 마친 물품은 CJ대한통운으로 회원이 적은 국내 주소에 배송하거나, 제36조에 따라 마켓 물류센터로 직출고합니다.</p><p>3. 회사는 출항·통관 일정을 사이트에 공지하며, 날씨·선박 사정·세관 검사·연휴 등으로 늦어질 수 있습니다. 늦어지는 경우 회사는 아는 즉시 회원에게 알립니다.</p><p>4. 회원은 사이트에서 입고부터 국내 배송까지 진행 상황을 볼 수 있습니다.</p><h4>제28조 (변경·취소·반송)</h4><p>1. 회원은 물품이 센터에 도착하기 전이나 센터에 보관 중일 때 신청 내용을 바꾸거나 취소하고, 판매자에게 반송하도록 신청할 수 있습니다.</p><p>2. 반송에는 요금표에 따른 반송 수수료(건당 2,000원)와 중국 내 반송비가 들며, 회원은 청구를 받은 날부터 7일 안에 결제해야 합니다.</p><p>3. 출고되어 국제 운송이 시작된 뒤에는 변경·취소·반송을 할 수 없습니다. 국내 배송을 마친 뒤 중국으로 돌려보내는 일은 회원이 모든 비용을 부담하는 조건으로 회사가 도울 수 있습니다.</p><p>4. 판매자에게 돌려받는 환불·교환은 회원과 판매자 사이의 일이며, 회사는 반송 운송장 번호 등 필요한 자료를 드립니다.</p><h3>제5장 구매대행과 결제대행</h3><h4>제29조 (구매대행의 신청과 견적)</h4><p>1. 회원은 상품 링크·옵션·수량을 적어 구매대행을 신청합니다. 오픈마켓 연동 주문으로 자동 주문을 신청한 경우에도 같습니다.</p><p>2. 회사는 상품 가격, 중국 내 배송비, 구매대행 수수료, 적용 환율을 적은 견적을 회원에게 알립니다.</p><p>3. 적용 환율은 사이트에 공지한 구매 적용 환율을 따르며, 견적 시점의 환율을 결제 때까지 그대로 적용합니다.</p><h4>제30조 (구매대행 계약의 성립과 주문)</h4><p>1. 회원이 견적 금액을 결제하고 회사가 결제 확인을 알린 때 구매대행 계약이 성립합니다.</p><p>2. 회사는 결제가 확인되면 회원을 대신하여 판매자에게 주문하고 대금을 직접 지급하며, 주문 결과(주문 번호, 판매자 발송 여부)를 회원에게 알립니다.</p><p>3. 품절·가격 변동·판매자 주문 거절 등으로 주문할 수 없으면 회사는 바로 알리고, 회원의 선택에 따라 다른 옵션으로 바꾸거나 해당 금액을 전액 돌려드립니다.</p><p>4. 구매대행으로 산 물품이 센터에 도착하면 이후는 제4장 배송대행 규정을 따릅니다.</p><h4>제31조 (구매대행에서 회사의 책임 범위)</h4><p>1. 회사는 회원을 대신하여 주문·결제하는 대리인이며, 상품을 직접 팔지 않습니다. 상품의 품질·성능·진품 여부·지식재산권 침해 여부는 판매자가 책임지며, 회사는 이를 보증하지 않습니다.</p><p>2. 회사는 다음 잘못에 대해서는 책임을 집니다.</p><p style=\"padding-left:32px\">1. 회원이 신청한 것과 다른 상품·옵션·수량을 주문한 경우</p><p style=\"padding-left:32px\">2. 결제 확인 뒤 정당한 까닭 없이 주문을 늦추어 품절·가격 인상이 생긴 경우</p><p style=\"padding-left:32px\">3. 회사가 판매자에게 잘못된 배송지를 알려 분실된 경우</p><p>3. 제2항의 경우 회사는 다시 주문하거나, 회원이 낸 상품 대금·수수료·이미 낸 배송비를 돌려드립니다.</p><p>4. 판매자가 잘못 보낸 상품, 불량, 수량 부족이 확인되면 회사는 회원을 대신하여 판매자에게 교환·환불을 요청하는 등 협조합니다. 판매자가 받아들이지 않는 경우의 최종 결과는 회사가 책임지지 않습니다.</p><h4>제32조 (구매대행의 취소·반품·환불)</h4><p>1. 회사가 판매자에게 주문하기 전에는 회원이 언제든 취소할 수 있으며, 회사는 낸 금액 전부를 돌려드립니다.</p><p>2. 주문한 뒤의 취소·반품은 판매자의 정책에 따르며, 판매자가 받아들이는 경우에만 할 수 있습니다. 이때 중국 내 반송비와 판매자가 정한 비용은 회원이 부담합니다. 다만 제31조 제2항의 회사 잘못이나 판매자의 잘못(오배송·불량)인 경우에는 회원이 부담하지 않습니다.</p><p>3. 해외 판매자에게서 산 상품도 「전자상거래 등에서의 소비자보호에 관한 법률」의 청약철회 규정이 적용되는 범위에서는 그에 따르며, 국제 반송비 등 실제 비용의 부담은 같은 법이 정한 바에 따릅니다.</p><p>4. 환불은 결제한 방법(무통장입금은 본인 계좌, 예치금은 예치금)으로 판매자 환불 확인일부터 7영업일 안에 합니다. 환율 차이로 생긴 금액은 제19조에 따라 정산합니다.</p><h4>제33조 (결제대행)</h4><p>1. 회원은 거래할 판매자와 상품, 금액을 정한 뒤 회사에 결제만 맡길 수 있습니다.</p><p>2. 회사는 회원이 알려 준 판매자·금액과 회원의 결제 확인을 받은 뒤에만 지급하며, 지급 결과를 알립니다.</p><p>3. 결제대행에서 판매자 선택, 계약 조건, 상품의 품질·배송은 회원과 판매자 사이의 일이며, 회사는 지급을 정확히 하는 데에만 책임을 집니다.</p><p>4. 회사는 사기가 의심되거나 법령이 금지하는 거래로 보이는 결제는 하지 않을 수 있으며, 그 경우 받은 금액을 돌려드립니다.</p><p>5. 결제대행 수수료와 적용 환율은 요금표에 공지합니다.</p><h3>제6장 재고보관·직출고·오픈마켓 연동</h3><h4>제34조 (재고보관의 신청과 입고)</h4><p>1. 사업자 회원은 재고신청서로 보관할 상품(상품명, 옵션, 바코드, 수량)을 등록합니다.</p><p>2. 회사는 입고된 수량을 세어 사이트 재고에 반영하고, 신청 수량과 다르면 회원에게 알립니다.</p><p>3. 회사가 확인한 입고 수량이 재고의 기준이 됩니다. 회원은 입고 알림을 받은 날부터 7일 안에 이의를 낼 수 있습니다.</p><h4>제35조 (재고 관리와 보관료)</h4><p>1. 재고 보관료의 기준과 단위는 요금표에 따릅니다.</p><p>2. 회사는 재고를 선량한 관리자의 주의로 보관하며, 사이트에서 회원이 언제든 재고 수량과 입출고 내역을 볼 수 있게 합니다.</p><p>3. 회사가 보관 중인 재고가 장부보다 모자라면 회사는 그 원인을 확인하여 알리고, 회사의 잘못이면 제39조에 따라 배상합니다.</p><p>4. 유통기한이 있는 상품, 온도·습도 관리가 필요한 상품은 미리 회사와 협의한 경우에만 받습니다.</p><h4>제36조 (쿠팡 로켓그로스·네이버 N배송 직출고)</h4><p>1. 사업자 회원은 통관된 물품을 본인의 쿠팡 로켓그로스 또는 네이버 N배송 물류센터로 바로 보내도록 신청할 수 있습니다.</p><p>2. 마켓 물류센터의 입고 기준(바코드 라벨, 박스 규격, 입고 예약, 서류)을 지키는 일은 회원의 책임이며, 회원이 사이트에 알려 준 내용에 따라 회사가 라벨 부착·포장 등 작업을 합니다.</p><p>3. 회원이 알려 준 정보가 틀려 마켓에서 입고를 거부하거나 되돌려 보낸 경우 그 비용은 회원이 부담합니다. 회사의 작업 잘못(라벨 오부착, 수량 착오 등)으로 거부된 경우에는 회사가 다시 작업하고 그 비용을 부담합니다.</p><p>4. 마켓 물류센터에 입고된 뒤의 보관·판매·반품은 회원과 해당 마켓 사이의 일입니다.</p><h4>제37조 (재고보관의 종료)</h4><p>1. 회원은 언제든 재고 전부를 출고하거나 돌려받는 것으로 재고보관을 끝낼 수 있습니다.</p><p>2. 마지막 출고일부터 90일 동안 출고가 없고 보관료도 3개월 이상 밀린 재고는 제25조 제2항·제3항의 최고·통지 절차를 거쳐 처분할 수 있습니다.</p><h4>제38조 (오픈마켓 연동)</h4><p>1. 사업자 회원은 오픈마켓의 연동 키(API 키, 판매자 아이디 등)를 회사에 맡겨 주문을 불러오고 송장 번호를 마켓에 올리는 기능을 쓸 수 있습니다.</p><p>2. 회사는 맡긴 키를 암호화하여 서버에 저장하고, 회원이 고른 기능(주문 수집, 송장 등록 등)에만 씁니다. 상품 등록·가격 변경·정산 조회 등 회원이 허락하지 않은 일에는 쓰지 않습니다.</p><p>3. 회원은 언제든 사이트에서 연동을 끊을 수 있으며, 끊으면 회사는 저장한 키를 바로 지웁니다. 탈퇴할 때에도 같습니다.</p><p>4. 마켓의 정책 변경, 키 만료, 회원이 마켓에서 키를 바꾸거나 권한을 줄여 연동이 멈춘 경우의 주문 누락은 회사가 책임지지 않습니다. 다만 회사는 연동이 멈춘 것을 안 때 바로 회원에게 알립니다.</p><p>5. 회사의 보안 관리 잘못으로 키가 새어 나가 생긴 손해는 회사가 배상합니다.</p><h3>제7장 손해배상과 책임</h3><h4>제39조 (회사의 손해배상)</h4><p>1. 회사는 계약 성립 뒤 센터 입고부터 회원(또는 마켓 물류센터)에게 인도할 때까지 회사, 회사의 직원, 회사가 운송·보관에 쓴 업체(운송사·통관 업체·국내 택배사 포함)가 주의를 게을리하여 물품이 분실되거나 파손된 경우 그 손해를 배상합니다. 회사가 주의를 게을리하지 않았음을 증명하면 그렇지 않습니다.</p><p>2. 배상액은 신청서에 적힌 상품 구매가격(구매 영수증 등으로 확인한 금액), 그 물품에 대해 낸 중국 내 배송비·대행 수수료·국제 배송비·관세·부가세를 합한 금액을 기준으로 합니다. 일부만 파손된 경우에는 수리비 또는 파손된 부분의 가액으로 합니다.</p><p>3. 회원이 출고 전에 요금표에 따른 보험(추가 보상)에 든 경우에는 그 보장 금액까지 배상합니다.</p><p>4. 분실 배상은 판매자 운송장 번호로 조회한 결과 물품이 센터에 도착한 것이 확인되거나, 회사가 입고를 확인한 물품에 대해 합니다.</p><p>5. 회사는 배상이 확정되면 확정일부터 14일 안에 지급합니다.</p><h4>제40조 (손해배상 신청)</h4><p>1. 회원은 물품을 받은 날부터 10일 안에 사이트 1:1 문의 또는 고객센터로 파손·누락을 알리고, 겉박스와 내용물 사진, 운송장 등 자료를 내야 합니다.</p><p>2. 분실(받지 못함)의 경우에는 회사가 알린 배송 예정일부터 30일 안에 알려야 합니다.</p><p>3. 제1항·제2항의 기간이 지난 경우에도 회사가 파손·분실을 알고 있었거나 회사에 고의 또는 중대한 과실이 있으면 배상 신청을 받습니다.</p><p>4. 국내 택배 구간에서 생긴 파손·분실도 회원은 회사에 신청하면 되며, 회사가 택배사와 처리합니다.</p><h4>제41조 (회사의 면책)</h4><p>회사는 다음 경우에는 책임지지 않습니다. 다만 회사에 고의 또는 중대한 과실이 있는 경우에는 그렇지 않습니다.</p><p>1. 천재지변, 전쟁, 파업, 세관·검역 기관의 조치, 운항 중단 등 회사가 막을 수 없는 일로 생긴 지연·손해</p><p>2. 판매자의 오배송·불량·늦은 발송, 판매자의 일방적 주문 취소 (구매대행의 경우 제31조를 따름)</p><p>3. 회원이 거짓 또는 잘못 적은 신청 내용, 제15조를 어긴 신고로 생긴 손해</p><p>4. 세관이 금지·제한 물품에 대해 내린 반송·폐기 결정</p><p>5. 유리·도자기·액체 등 깨지기 쉬운 물품을 회원이 보강 포장을 신청하지 않아 생긴 파손. 다만 회사가 물품을 함부로 다루어 생긴 파손은 제외합니다.</p><p>6. 회원이 신청하지 않은 정밀 검수 범위에서만 확인할 수 있는 상품 자체의 문제</p><h4>제42조 (회원의 손해배상)</h4><p>회원이 이 약관이나 법령을 어겨 회사에 손해(과태료, 통관 업체·운송사에 대한 배상, 다른 회원 물품의 오염 등)를 끼친 경우 회원은 그 손해를 배상해야 합니다.</p><h3>제8장 기타</h3><h4>제43조 (서비스의 중단)</h4><p>1. 회사는 서버 점검·교체·고장, 통신 장애 등이 있으면 사이트 서비스를 잠시 멈출 수 있으며, 미리 공지합니다. 급한 경우에는 멈춘 뒤 바로 알립니다.</p><p>2. 제1항의 중단으로 회원이 손해를 입으면 회사는 배상합니다. 다만 회사에 고의 또는 과실이 없음을 증명하면 그렇지 않습니다.</p><p>3. 회사가 사업을 접거나 다른 회사와 합치는 등으로 서비스를 계속할 수 없게 되면 30일 전에 알리고, 보관 중인 물품의 출고·반송과 예치금 반환을 마칩니다.</p><h4>제44조 (게시물과 저작권)</h4><p>1. 사이트의 글·그림·디자인·프로그램에 대한 권리는 회사에 있으며, 회원은 회사의 허락 없이 이를 복제·배포하여 영리 목적으로 쓸 수 없습니다.</p><p>2. 회원이 올린 후기·문의 글의 권리는 회원에게 있습니다. 회사는 다른 사람의 권리를 침해하거나 법령을 어기는 게시물을 알린 뒤 가리거나 지울 수 있습니다.</p><h4>제45조 (개인정보 보호)</h4><p>회사는 회원의 개인정보를 「개인정보 보호법」과 사이트에 공개한 개인정보처리방침에 따라 처리합니다.</p><h4>제46조 (분쟁의 해결)</h4><p>1. 회사는 회원의 불만과 피해 신고를 받는 고객센터(사이트 1:1 문의)를 두고, 받은 날부터 3영업일 안에 처리 결과나 처리 일정을 알립니다.</p><p>2. 회사와 회원 사이의 분쟁은 한국소비자원 또는 「전자상거래 등에서의 소비자보호에 관한 법률」 등이 정한 분쟁조정기구의 조정을 신청하여 해결할 수 있습니다.</p><h4>제47조 (준거법과 관할 법원)</h4><p>1. 회사와 회원 사이의 분쟁에는 대한민국 법을 적용합니다.</p><p>2. 회사와 회원 사이의 소송은 「민사소송법」에 따른 관할 법원에 제기합니다.</p><h3>부칙</h3><p>이 약관은 2026년 12월 16일부터 시행합니다.</p>";
  var PRIVACY_HTML = "<h3>개인정보 수집·이용, 제3자 제공, 국외 이전 및 처리 위탁 동의</h3><p>주식회사 포스트윙(이하 \"회사\")은 서비스 제공에 필요한 최소한의 개인정보만 받습니다. 아래 내용을 읽고 동의해 주십시오.</p><h3>1. 개인정보 수집·이용 (필수)</h3><table class=\"tbl\" style=\"width:100%;border-collapse:collapse;margin:8px 0\"><tr><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">받는 때</th><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">받는 항목</th><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">쓰는 목적</th><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">보관 기간</th></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">회원가입 (개인)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">아이디, 비밀번호, 이름, 영문이름, 휴대폰 번호, 이메일</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">회원 확인, 사서함 번호 발급, 서비스 알림, 문의 답변</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">탈퇴할 때까지</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">회원가입 (사업자)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">아이디, 비밀번호, 상호, 대표자 이름, 영문이름, 휴대폰 번호, 이메일, 사업자등록증 사본(사업자등록번호·사업장 주소 포함)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">위와 같음, 사업자 회원 확인</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">탈퇴할 때까지</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">배송대행·구매대행 신청</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">받는 사람 이름·영문이름, 휴대폰 번호, 우편번호·주소, 개인통관고유부호(개인 통관) 또는 사업자등록번호(사업자 통관), 담당자 이름·연락처(사업자), 주문 품목·수량·단가·운송장 번호</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">센터 입고 확인, 수입 신고·통관, 국내 배송</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">거래 기록은 법령에 따라 5년 (아래 표 참고)</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">직출고 신청 (사업자)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">마켓 판매자 정보(입고 예약 번호, 판매자 코드), 받는 물류센터 주소</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">쿠팡 로켓그로스·네이버 N배송 입고</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">거래 기록과 같음</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">오픈마켓 연동 (사업자, 쓰는 경우만)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">마켓 연동 키(API 키·판매자 아이디), 마켓 주문의 받는 사람 이름·연락처·주소</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">주문 불러오기, 송장 번호 등록</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">연동을 끊거나 탈퇴할 때 바로 삭제 (주문 정보는 거래 기록과 같음)</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">결제·환불</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">입금자명, 환불받을 은행·계좌번호·예금주</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">입금 확인, 예치금·차액 환불</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">거래 기록과 같음</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">서비스를 쓰는 동안 자동으로</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">접속 IP, 접속 일시, 쿠키, 브라우저·기기 정보, 서비스 이용 기록</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">부정 이용 방지, 보안, 접속 유지</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">접속 기록 3개월, 그 밖은 탈퇴할 때까지</td></tr></table><p><b>법령에 따라 탈퇴 뒤에도 보관하는 기록</b></p><table class=\"tbl\" style=\"width:100%;border-collapse:collapse;margin:8px 0\"><tr><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">기록</th><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">근거</th><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">기간</th></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">계약 또는 청약철회 등에 관한 기록</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">전자상거래 등에서의 소비자보호에 관한 법률</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">5년</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">대금결제 및 재화 등의 공급에 관한 기록</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">같은 법</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">5년</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">소비자의 불만 또는 분쟁처리에 관한 기록</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">같은 법</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">3년</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">수입 신고에 관한 자료</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">관세법</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">5년</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">세금계산서·장부 등 거래 증빙</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">국세기본법·부가가치세법</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">5년</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">웹사이트 접속 기록</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">통신비밀보호법</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">3개월</td></tr></table><p>※ 회사는 주민등록번호를 받지 않습니다. 개인통관고유부호는 관세청 유니패스에서 받는 번호이며, 받는 사람 본인의 부호여야 합니다.</p><p><b>동의하지 않을 권리</b>: 위 항목은 서비스 제공에 꼭 필요한 정보입니다. 동의하지 않으실 수 있으나, 그 경우 가입과 서비스 이용이 어렵습니다.</p><p>☐ 개인정보 수집·이용에 동의합니다. (필수)</p><h3>2. 개인정보 제3자 제공 (필수 · 해당 서비스를 신청한 경우)</h3><p>통관과 배송을 위해 아래 곳에 필요한 정보만 넘깁니다.</p><table class=\"tbl\" style=\"width:100%;border-collapse:collapse;margin:8px 0\"><tr><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">받는 곳</th><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">받는 곳의 이용 목적</th><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">넘기는 항목</th><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">받는 곳의 보관 기간</th></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">관세청(세관)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">수입 신고·통관 심사</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">받는 사람 이름, 개인통관고유부호 또는 사업자등록번호, 주소, 연락처, 품목·수량·가격</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">관세법이 정한 기간</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">관세사·통관 업체(회사와 계약한 관세사)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">수입 신고 대행, 관세·부가세 납부</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">위와 같음</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">관세법이 정한 기간 (5년)</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">국제 운송사(회사와 계약한 해운·항공 포워더)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">중국 → 인천 운송, 적하목록(화물 목록) 작성</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">받는 사람 이름·영문이름, 주소, 연락처, 개인통관고유부호, 품목·수량·무게</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">운송 완료 후 1년</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">쿠팡 로켓그로스 / 네이버 N배송 (직출고를 신청한 사업자 회원만)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">물류센터 입고 처리</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">판매자 코드, 입고 예약 번호, 상품·수량, 보내는 곳 정보</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">해당 회사의 정책에 따름</td></tr></table><p>※ 회원이 본인의 마켓 물류센터로 보내라고 지시한 직출고 정보는 회원의 요청에 따른 전달입니다.</p><p><b>동의하지 않을 권리</b>: 동의하지 않으실 수 있으나, 그 경우 통관·국제 운송·직출고를 할 수 없습니다.</p><p>☐ 개인정보 제3자 제공에 동의합니다. (필수)</p><h3>3. 개인정보 국외 이전 (필수 · 배송대행·구매대행을 신청한 경우)</h3><p>물품을 받고 포장하는 센터가 중국에 있어, 아래 정보를 중국 센터로 보냅니다.</p><table class=\"tbl\" style=\"width:100%;border-collapse:collapse;margin:8px 0\"><tr><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">항목</th><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">내용</th></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">이전받는 자</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">회사의 중국 현지 센터 운영사(위해·광저우·이우) · 연락처: 회사 고객센터(사이트 1:1 문의)</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">이전되는 나라</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">중화인민공화국 (산둥성 위해시, 광둥성 광저우시, 저장성 이우시)</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">이전 일시와 방법</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">신청서를 내거나 고칠 때마다, 회사 시스템을 통해 암호화된 통신으로 전송</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">이전 항목</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">사서함 번호, 받는 사람 이름·영문이름, 연락처, 주소, 개인통관고유부호 또는 사업자등록번호, 품목·수량·단가, 판매자 운송장 번호</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">이전 목적</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">입고 확인, 검수·포장, 인보이스·패킹리스트·화물 목록 작성, 출고</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">보유·이용 기간</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">출고 완료 후 90일 (이후 지움)</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">거부 방법과 효과</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">동의하지 않으실 수 있으나, 그 경우 중국 센터를 거치는 배송대행·구매대행을 이용할 수 없습니다.</td></tr></table><p>☐ 개인정보 국외 이전에 동의합니다. (필수)</p><h3>4. 개인정보 처리 위탁 (안내)</h3><p>회사는 서비스 운영을 위해 아래 업체에 일을 맡깁니다. 위탁은 동의 대상이 아니며 안내드리는 내용입니다.</p><table class=\"tbl\" style=\"width:100%;border-collapse:collapse;margin:8px 0\"><tr><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">맡는 곳</th><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">맡기는 일</th></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">Amazon Web Services (서울 리전)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">서버·데이터 보관 (사이트 운영)</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">CJ대한통운</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">국내 택배 배송</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">문자·알림톡 발송 업체(정해지면 이 표에 이름을 올립니다)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">문자·카카오 알림톡 발송</td></tr></table><p>위탁 업체가 바뀌면 개인정보처리방침에 바로 반영하여 알립니다.</p><h3>5. 알림톡·문자 수신 (필수)</h3><p>견적, 입고, 요금 청구, 출고, 통관, 배송, 보관기간 만료처럼 회원님의 거래에 필요한 소식을 휴대폰 알림톡·문자와 이메일로 보내 드립니다. 거래와 관련 없는 광고는 이 동의로 보내지 않습니다.</p><p>☐ 거래 알림(알림톡·문자) 수신에 동의합니다. (필수)</p><h3>6. 광고성 정보 수신 (선택)</h3><p>이벤트·할인·새 서비스 소식을 문자·알림톡·이메일로 받으실지 고르실 수 있습니다. 동의하지 않아도 서비스 이용에는 영향이 없으며, 회원정보 수정에서 언제든 끌 수 있습니다.</p><p>☐ 문자·알림톡 ☐ 이메일 (선택)</p><hr><h3>포스트윙 개인정보처리방침</h3><p>주식회사 포스트윙(이하 \"회사\")은 「개인정보 보호법」에 따라 정보주체의 개인정보를 보호하고 관련 고충을 빨리 처리하기 위해 다음과 같이 개인정보처리방침을 정하여 공개합니다.</p><h3>제1조 (개인정보의 처리 목적)</h3><p>회사는 다음 목적으로만 개인정보를 처리하며, 목적이 바뀌면 「개인정보 보호법」 제18조에 따라 따로 동의를 받는 등 필요한 조치를 합니다.</p><p>1. <b>회원 관리</b>: 가입 의사 확인, 본인 확인, 사서함 번호 발급, 사업자 회원 확인, 부정 이용 방지, 탈퇴 처리</p><p>2. <b>배송대행</b>: 센터 입고 확인, 검수·포장, 인보이스·화물 목록 작성, 수입 신고·통관, 국제 운송, 국내 배송</p><p>3. <b>구매대행·결제대행</b>: 판매자 주문·대금 지급, 주문 결과 안내, 취소·환불</p><p>4. <b>재고보관·직출고</b>: 재고 입출고 관리, 쿠팡 로켓그로스·네이버 N배송 물류센터 입고</p><p>5. <b>오픈마켓 연동</b>: 회원이 맡긴 마켓의 주문 불러오기, 송장 번호 등록</p><p>6. <b>요금 결제와 정산</b>: 입금 확인, 예치금 관리, 차액정산, 환불, 세금계산서 발급</p><p>7. <b>고객 응대</b>: 문의 답변, 분쟁 처리, 손해배상 처리, 거래 알림(알림톡·문자·이메일) 발송</p><p>8. <b>광고성 정보 발송</b>: 따로 동의한 회원에게만 이벤트·새 서비스 안내</p><h3>제2조 (처리하는 개인정보 항목)</h3><table class=\"tbl\" style=\"width:100%;border-collapse:collapse;margin:8px 0\"><tr><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">구분</th><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">항목</th></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">개인 회원 가입 (필수)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">아이디, 비밀번호, 이름, 영문이름, 휴대폰 번호, 이메일</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">사업자 회원 가입 (필수)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">아이디, 비밀번호, 상호, 대표자 이름, 영문이름, 휴대폰 번호, 이메일, 사업자등록증 사본(사업자등록번호·사업장 주소)</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">가입 (선택)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">추천인 아이디</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">서비스 신청 (필수)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">받는 사람 이름·영문이름, 휴대폰 번호, 우편번호·주소, 개인통관고유부호 또는 사업자등록번호, 사업자 담당자 이름·연락처, 품목·수량·단가·운송장 번호</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">직출고 (사업자, 해당 시)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">마켓 판매자 코드, 입고 예약 번호, 받는 물류센터</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">오픈마켓 연동 (사업자, 해당 시)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">마켓 연동 키(API 키·판매자 아이디), 마켓 주문의 받는 사람 이름·연락처·주소</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">결제·환불</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">입금자명, 환불 계좌(은행·계좌번호·예금주)</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">자동 생성</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">접속 IP, 접속 일시, 쿠키, 브라우저·기기 정보, 서비스 이용 기록</td></tr></table><p>- 회사는 주민등록번호를 처리하지 않습니다.</p><p>- 회사는 만 14세 미만 아동의 가입을 받지 않습니다.</p><p>- 오픈마켓 주문의 받는 사람 정보는 회원(판매자)이 마켓에서 받은 정보로, 회사는 회원의 위탁을 받아 배송 목적으로만 처리합니다.</p><h3>제3조 (개인정보의 처리 및 보유 기간)</h3><p>1. 회원 정보는 탈퇴할 때까지 보유하며, 탈퇴하면 지체 없이 파기합니다. 다만 다음의 경우에는 그 기간까지 보유합니다.</p><p style=\"padding-left:32px\">1. 수사·조사가 진행 중인 경우: 그 수사·조사가 끝날 때까지</p><p style=\"padding-left:32px\">2. 요금·예치금 등 정산할 채권·채무가 남은 경우: 정산이 끝날 때까지</p><p>2. 법령에 따라 보관하는 기록은 다음과 같습니다.</p><table class=\"tbl\" style=\"width:100%;border-collapse:collapse;margin:8px 0\"><tr><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">기록</th><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">근거 법령</th><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">기간</th></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">계약 또는 청약철회 등에 관한 기록</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">전자상거래 등에서의 소비자보호에 관한 법률</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">5년</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">대금결제 및 재화 등의 공급에 관한 기록</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">같은 법</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">5년</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">소비자의 불만 또는 분쟁처리에 관한 기록</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">같은 법</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">3년</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">표시·광고에 관한 기록</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">같은 법</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">6개월</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">수입 신고에 관한 자료</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">관세법</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">5년</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">세금계산서·장부 등 거래 증빙</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">국세기본법·부가가치세법</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">5년</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">웹사이트 접속 기록</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">통신비밀보호법</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">3개월</td></tr></table><p>3. 오픈마켓 연동 키는 회원이 연동을 끊거나 탈퇴하면 바로 지웁니다.</p><p>4. 1년 넘게 로그인하지 않은 회원의 정보도 따로 나누지 않고, 탈퇴할 때까지 위 기간에 따라 보관합니다.</p><h3>제4조 (개인정보의 제3자 제공)</h3><p>1. 회사는 제1조의 목적 범위에서만 개인정보를 처리하며, 정보주체의 동의가 있거나 법률에 특별한 규정이 있는 경우 등 「개인정보 보호법」 제17조·제18조에 해당하는 경우에만 제3자에게 제공합니다.</p><p>2. 회사가 제공하는 곳은 다음과 같습니다.</p><table class=\"tbl\" style=\"width:100%;border-collapse:collapse;margin:8px 0\"><tr><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">받는 곳</th><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">목적</th><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">항목</th><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">받는 곳의 보유 기간</th></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">관세청(세관)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">수입 신고·통관 심사</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">받는 사람 이름, 개인통관고유부호 또는 사업자등록번호, 주소, 연락처, 품목·수량·가격</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">관세법이 정한 기간</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">관세사·통관 업체(회사와 계약한 관세사)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">수입 신고 대행, 관세·부가세 납부</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">위와 같음</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">5년 (관세법)</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">국제 운송사(회사와 계약한 해운·항공 포워더)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">중국 → 인천 운송, 화물 목록 작성</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">받는 사람 이름·영문이름, 주소, 연락처, 개인통관고유부호, 품목·수량·무게</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">운송 완료 후 1년</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">쿠팡 로켓그로스 / 네이버 N배송 (직출고 회원만)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">물류센터 입고</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">판매자 코드, 입고 예약 번호, 상품·수량, 보내는 곳 정보</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">해당 회사 정책</td></tr></table><h3>제5조 (개인정보의 국외 이전)</h3><p>회사는 중국 센터에서 물품을 받고 포장·출고하기 위해 다음과 같이 개인정보를 국외로 이전합니다.</p><table class=\"tbl\" style=\"width:100%;border-collapse:collapse;margin:8px 0\"><tr><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">항목</th><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">내용</th></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">이전받는 자</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">회사의 중국 현지 센터 운영사(위해·광저우·이우)</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">이전받는 자의 연락처 (개인정보 담당)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">회사 고객센터(사이트 1:1 문의)를 통해 연락</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">이전되는 나라</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">중화인민공화국 (산둥성 위해시, 광둥성 광저우시, 저장성 이우시)</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">이전 일시와 방법</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">신청서를 내거나 고칠 때마다, 회사 시스템을 통해 암호화된 통신으로 전송</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">이전 항목</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">사서함 번호, 받는 사람 이름·영문이름, 연락처, 주소, 개인통관고유부호 또는 사업자등록번호, 품목·수량·단가, 판매자 운송장 번호</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">이전 목적</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">입고 확인, 검수·포장, 인보이스·패킹리스트·화물 목록 작성, 출고</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">보유·이용 기간</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">출고 완료 후 90일</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">이전 근거</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">정보주체의 동의 (「개인정보 보호법」 제28조의8 제1항)</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">거부 방법과 효과</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">국외 이전을 거부하시려면 고객센터 또는 개인정보 보호책임자에게 알려 주십시오. 거부하시면 중국 센터를 거치는 배송대행·구매대행을 이용할 수 없습니다.</td></tr></table><p>회사는 이전받는 자와 계약으로 목적 밖 이용 금지, 안전한 보관, 기간이 지난 정보의 삭제를 정하고 지키는지 확인합니다.</p><h3>제6조 (개인정보 처리의 위탁)</h3><p>1. 회사는 원활한 업무를 위해 다음과 같이 개인정보 처리를 맡깁니다.</p><table class=\"tbl\" style=\"width:100%;border-collapse:collapse;margin:8px 0\"><tr><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">맡는 곳</th><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">맡기는 일</th></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">Amazon Web Services, Inc. (서울 리전에 저장)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">서버·데이터 보관 등 사이트 운영</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">CJ대한통운</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">국내 택배 배송</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">문자·알림톡 발송 업체(정해지면 이 표에 이름을 올립니다)</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">문자·카카오 알림톡 발송</td></tr></table><p>2. 회사는 위탁 계약 때 「개인정보 보호법」 제26조에 따라 목적 밖 처리 금지, 기술적·관리적 보호조치, 재위탁 제한, 관리·감독, 손해배상 책임을 문서로 정하고, 맡는 곳이 개인정보를 안전하게 처리하는지 감독합니다.</p><p>3. 맡는 곳이나 맡기는 일이 바뀌면 이 방침을 고쳐 공개합니다.</p><h3>제7조 (개인정보의 파기 절차와 방법)</h3><p>1. 보유 기간이 지나거나 처리 목적을 이루면 지체 없이 파기합니다.</p><p>2. 법령에 따라 계속 보관해야 하는 정보는 다른 데이터와 분리하여 보관하고, 그 법령이 정한 목적 밖으로 쓰지 않습니다.</p><p>3. 파기 방법</p><p style=\"padding-left:32px\">- 전자 파일: 되살릴 수 없는 방법으로 지웁니다.</p><p style=\"padding-left:32px\">- 종이 서류(사업자등록증 출력본, 인보이스 등): 분쇄하거나 태웁니다.</p><p>4. 파기 절차: 파기 사유가 생긴 정보를 골라 개인정보 보호책임자의 승인을 받아 파기합니다.</p><h3>제8조 (정보주체와 법정대리인의 권리·의무 및 행사 방법)</h3><p>1. 정보주체는 회사에 언제든지 개인정보의 열람, 정정·삭제, 처리 정지, 동의 철회, 자동화된 결정에 대한 거부·설명 요구를 할 수 있습니다.</p><p>2. 권리는 사이트 회원정보 수정 화면, 1:1 문의, 이메일, 서면으로 행사할 수 있으며, 회사는 지체 없이(10일 안에) 조치합니다.</p><p>3. 법정대리인이나 위임을 받은 사람을 통해서도 권리를 행사할 수 있으며, 이 경우 위임장을 내야 합니다.</p><p>4. 다른 법령이 수집 대상으로 정한 개인정보는 삭제를 요구할 수 없으며, 법령에 따라 열람·처리 정지가 제한될 수 있습니다.</p><p>5. 회사는 요구한 사람이 본인이거나 정당한 대리인인지 확인합니다.</p><p>6. 정보주체는 본인 정보와 다른 사람의 개인통관고유부호·연락처를 함부로 쓰거나 남의 정보를 침해해서는 안 됩니다.</p><h3>제9조 (개인정보의 안전성 확보 조치)</h3><p>회사는 「개인정보 보호법」 제29조에 따라 다음 조치를 합니다.</p><p>1. <b>관리적 조치</b>: 내부 관리계획 수립·시행, 개인정보 취급 직원 최소화와 정기 교육</p><p>2. <b>기술적 조치</b></p><p style=\"padding-left:32px\">- 비밀번호는 되돌릴 수 없는 방식(일방향 암호화)으로 저장합니다.</p><p style=\"padding-left:32px\">- 개인통관고유부호, 계좌번호, 오픈마켓 연동 키는 암호화하여 저장합니다.</p><p style=\"padding-left:32px\">- 사이트와 회원 사이 통신은 보안 연결(HTTPS)로 암호화합니다.</p><p style=\"padding-left:32px\">- 관리자 화면 접근 권한을 직원별로 나누고, 접속 기록을 1년 이상 보관·점검합니다.</p><p style=\"padding-left:32px\">- 서버는 AWS 서울 리전에 두고 방화벽으로 외부 접근을 막으며, 보안 프로그램을 최신으로 유지합니다.</p><p>3. <b>물리적 조치</b>: 종이 서류와 센터 출력물은 잠금장치가 있는 곳에 보관하고, 쓴 뒤 바로 파기합니다.</p><h3>제10조 (개인정보 자동 수집 장치(쿠키)의 설치·운영 및 거부)</h3><p>1. 회사는 로그인 유지, 장바구니·화면 설정 기억, 방문 통계를 위해 쿠키(브라우저에 저장되는 작은 데이터)와 이와 비슷한 저장 기술을 씁니다.</p><p>2. 쿠키 거부 방법: 브라우저 설정에서 쿠키 저장을 막을 수 있습니다.</p><p style=\"padding-left:32px\">- 크롬: 설정 → 개인정보 보호 및 보안 → 서드 파티 쿠키 / 인터넷 사용 기록 삭제</p><p style=\"padding-left:32px\">- 엣지: 설정 → 쿠키 및 사이트 권한 → 쿠키 및 사이트 데이터 관리</p><p style=\"padding-left:32px\">- 사파리: 설정 → Safari → 모든 쿠키 차단</p><p>3. 쿠키를 막으면 로그인 등 일부 기능을 쓸 수 없습니다.</p><p>4. 회사는 맞춤형 광고를 위한 행태정보를 수집하지 않습니다. 앞으로 수집하게 되면 이 방침에 먼저 밝힙니다.</p><h3>제11조 (개인정보 보호책임자)</h3><p>회사는 개인정보 처리 업무를 총괄하고 고충 처리와 피해 구제를 맡는 개인정보 보호책임자를 다음과 같이 정합니다.</p><table class=\"tbl\" style=\"width:100%;border-collapse:collapse;margin:8px 0\"><tr><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">구분</th><th style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">내용</th></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">개인정보 보호책임자</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">포스트윙 고객센터 담당자 · 연락처: 사이트 1:1 문의(고객센터)</td></tr><tr><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">개인정보 보호 담당 부서</td><td style=\"border:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top\">부서 고객센터 · 연락처: 사이트 1:1 문의</td></tr></table><h3>제12조 (개인정보 열람 청구 접수 부서)</h3><p>정보주체는 제8조에 따른 열람 청구를 다음 부서에 할 수 있습니다: 고객센터 (사이트 1:1 문의)</p><h3>제13조 (권익침해 구제 방법)</h3><p>개인정보 침해에 대한 신고나 상담은 아래 기관에 문의하실 수 있습니다.</p><p>- 개인정보 분쟁조정위원회: (국번 없이) 1833-6972 · www.kopico.go.kr</p><p>- 개인정보침해 신고센터(한국인터넷진흥원): (국번 없이) 118 · privacy.kisa.or.kr</p><p>- 대검찰청: (국번 없이) 1301 · www.spo.go.kr</p><p>- 경찰청: (국번 없이) 182 · ecrm.police.go.kr</p><h3>제14조 (개인정보처리방침의 변경)</h3><p>1. 이 방침은 2026년 12월 16일부터 적용합니다.</p><p>2. 이 방침을 고치는 경우 적용일 7일 전부터 사이트 공지사항으로 알리며, 회원 권리에 중요한 변경은 30일 전부터 알립니다.</p><p>3. 이전 방침은 이 화면 아래 「이전 개인정보처리방침」에서 볼 수 있습니다.</p><p><b>사업자 정보</b>: 주식회사 포스트윙 · 경기도 김포시 · 고객센터: 사이트 1:1 문의</p>";
  /* TERMS-END */
  /* 12/16 대표 결정: 임시 약관(짧은 글)을 아름 기반 숫자로 채운 약관으로 바꿈. 관리자가 이미 길게 고쳐 쓴 글(3,000자 이상)은 건드리지 않음 */
  PW.ensure(function (db) { (db.pages || []).forEach(function (p) { var h = p.slug === 'terms' ? TERMS_HTML : p.slug === 'privacy' ? PRIVACY_HTML : ''; if (h && p.termsVer !== TERMS_VER && (String(p.body || '').length < 3000 || p.termsVer === '2026-12-16'))   /* 12/24: 12/16 판 약관(우리가 넣은 글)은 길어도 새 판으로 바꿈 */ { p.body = h; p.termsVer = TERMS_VER; } }); });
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
      [1, '개인정보 수집, 제공 및 활용 동의', 'privacy', PRIVACY_HTML],
      [2, '이용약관', 'terms', TERMS_HTML],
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
