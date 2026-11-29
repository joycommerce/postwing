/* 포스트윙 공용 자료 — 알림 확장: 알림톡·문자 문구 틀, 발송 내역, 발송 연동 자리 (store.js 뒤에 자동으로 불림)
   알림의 주인은 이 파일이다. store.js 의 기본 알림(settings.notices)은 PW.hooks.notify 로 가로채 여기 문구 틀(settings.notifyTpl)로 보낸다.

   자료
     db.settings.notifyTpl  [{code, name, group, when, channel('알림톡'|'문자'), on, must, text, sms, buttons[{name,url}], kakaoCode, arm, custom}]
     db.settings.notifyApi  {provider('없음'|'알리고'|'솔라피'|'NHN'), endpoint, token, sender, senderKey, apiKey, userId, fallbackSms, siteUrl}
                            — 실제 키는 발송 서버(server/notify)의 환경변수에만 둔다. senderKey·apiKey·userId 칸은 자리만 있고 비워 둔다.
     db.settings.notifyCost {알림톡, SMS, LMS, MMS}  건당 포인트 · db.settings.lmsFrom 긴 문자로 넘어가는 바이트 · db.settings.smsPoint 잔여 포인트
     db.notices             고객 알림함이 읽는 칸(id, at, memberId, orderId, tpl, text, read)에 더해
                            code, name, channel, kind('알림톡'|'SMS'|'LMS'), to, state('대기'|'발송'|'실패'|'모의'|'보내지 않음'), result, cost, sms, buttons, by, manual
     db.smsTexts            자주 쓰는 문구 [{id, no, title, text, on}]
     db.smsPoints           포인트 충전 기록 [{id, at, point, where, by, memo}]
   함수
     PW.sendNotice(memberId, code, vars, {orderId, force, channel, noSave, by})   문구 틀로 자동 알림
     PW.sendSms(회원 id 또는 전화번호 목록, text, {force, by, title})               손으로 보내는 문자
     PW.resendNotice(noticeId, by) · PW.noNotify(fn)(fn 안에서 일어난 일은 알림을 내지 않음)
     PW.notifyTpl(code) · PW.saveNotifyTpl(code, patch) · PW.addNotifyTpl(t) · PW.removeNotifyTpl(code) · PW.notifyPreview(code, vars)
     PW.smsBytes(text) · PW.smsKind(text) · PW.noticeCost(kind) · PW.NOTIFY_VARS(변수 설명표) · PW.NOTIFY_STATES
     PW.saveSmsText · PW.removeSmsText · PW.addSmsPoint · PW.saveNotifyApi · PW.notifyReady() · PW.notifyTransport(payload, api) → Promise */
(function (root) {
  'use strict';
  var PW = root.PW; if (!PW || !PW.ensure) return;
  var uid = PW._.uid;

  /* ================= 치환 변수 설명표 ================= */
  PW.NOTIFY_VARS = [
    ['이름', '회원 이름', '김민지'], ['아이디', '회원 아이디', 'test1'], ['사서함', '사서함 번호', 'PW1001'], ['등급', '회원 등급 이름', '우수'],
    ['주문번호', '주문번호', 'PW2600012'], ['상태', '바뀐 주문 상태', '입고완료'], ['상품명', '상품 이름(첫 줄 + 외 N)', '니트 가디건 외 1'],
    ['트래킹', '중국 송장번호', 'SF1402938471'], ['송장수', '주문의 화물 수', '3'], ['입고수', '도착한 화물 수', '1'], ['박스수', '포장 박스 수', '2'],
    ['무게', '적용무게와 단위', '3.5kg'], ['금액', '그 일의 금액', '12,500원'], ['잔액', '남은 예치금', '37,500원'],
    ['충전금액', '입금·충전 신청 금액', '50,000원'], ['입금자', '입금자 이름', '김민지'], ['입금계좌', '회사 입금 계좌', '기업은행 000-000000-00-000 (주)포스트윙'],
    ['택배사', '국내 택배사', 'CJ대한통운'], ['운송장', '국내 운송장 번호', '684021937710'], ['센터', '물류센터 이름', '위해 센터'],
    ['까닭', '오류·보류·취소·추가비용 까닭', '수량 부족'], ['제목', '문의 제목', '배송 일정 문의'], ['쿠폰', '쿠폰 이름·금액', '배송비 3,000원 쿠폰'],
    ['날짜', '기한·예정일', '2026-12-05'], ['처리', '묶음·나눔', '묶음'], ['인증번호', '본인 확인 번호', '482913'],
    ['링크', '바로가기 주소(주문이면 주문 상세)', 'https://postwing.co.kr/order.html?id=PW2600012'], ['사이트', '사이트 이름', '포스트윙']
  ];
  PW.NOTIFY_STATES = ['대기', '발송', '실패', '모의', '보내지 않음'];
  PW.NOTIFY_PROVIDERS = ['없음', '알리고', '솔라피', 'NHN'];

  /* ================= 기본 문구 틀 =================
     [code, 이름, 묶음, 걸리는 때, 필수(수신 거부여도 나감), 사용, 문구, 단추 이름, 아름 틀 코드] — when 은 상태 코드이거나 일 이름 */
  var L = '#{링크}';
  var BASE = [
    ['JOIN', '회원가입', '회원', '가입 완료', 0, 1, '[포스트윙] #{이름}님 가입을 환영합니다. 사서함 번호는 #{사서함}입니다. 중국 쇼핑몰 배송지 끝에 꼭 적어 주십시오.', '사서함 주소 보기', 'DLKKO001'],
    ['GRADE_UP', '회원등업', '회원', '등급 올림', 0, 1, '[포스트윙] #{이름}님 등급이 #{등급}(으)로 올랐습니다.', '', 'DLKKO018'],
    ['COUPON', '쿠폰 발급', '회원', '쿠폰 발급', 0, 1, '[포스트윙] #{이름}님께 #{쿠폰}을 드렸습니다. #{날짜}까지 쓸 수 있습니다.', '쿠폰 보기', ''],
    ['FIND_ID', '회원 - 아이디 찾기', '회원', '아이디 찾기 요청', 1, 1, '[포스트윙] 아이디는 #{아이디}입니다.', '', 'DLKKO020_01'],
    ['RESET_PW', '회원 - 비밀번호 찾기', '회원', '비밀번호 찾기 요청', 1, 1, '[포스트윙] 비밀번호 다시 설정: #{링크} (10분 안에 눌러 주십시오)', '', 'DLKKO020_02'],
    ['AUTH', '본인 확인 번호', '회원', '가입·휴대폰 바꿀 때', 1, 1, '[포스트윙] 본인 확인 번호 #{인증번호} (3분 안에 넣어 주십시오)', '', ''],

    ['REQ', '접수신청', '배송대행', 'REQ', 0, 1, '[포스트윙] 주문 #{주문번호} 접수했습니다. #{상품명}. 화물이 #{센터}에 도착하면 알려 드립니다.', '주문 보기', 'DLKKO002'],
    ['IN_PROG', '입고(부분)', '배송대행', 'IN_PROG', 0, 1, '[포스트윙] 주문 #{주문번호} 화물 #{송장수}개 중 #{입고수}개가 센터에 도착했습니다. 나머지가 오면 다시 알려 드립니다.', '주문 보기', 'DLKKO002'],
    ['IN_DONE', '입고(완료)', '배송대행', 'IN_DONE', 0, 1, '[포스트윙] 주문 #{주문번호} 화물 #{송장수}개가 모두 센터에 도착했습니다. 무게를 재는 대로 배송비를 알려 드립니다.', '주문 보기', 'DLKKO002'],
    ['PHOTO_DONE', '실사처리완료', '배송대행', '실사 사진 올림', 0, 1, '[포스트윙] 주문 #{주문번호} 실사 사진이 올라왔습니다. 송장 #{트래킹}.', '사진 보기', 'DLKKO012'],
    ['ERR_IN', '오류입고', '배송대행', 'ERR_IN', 1, 1, '[포스트윙] 주문 #{주문번호} 도착 화물에 확인할 점이 있습니다: #{까닭}. 사진을 보고 그대로 진행할지 알려 주십시오.', '확인하기', 'DLKKO003'],
    ['ERR_FIXED', '오류 해결 안내', '배송대행', '오류 풀기', 0, 1, '[포스트윙] 주문 #{주문번호} 확인을 마쳤습니다. 정상 진행합니다.', '', ''],
    ['NODATA', '노데이터 안내', '배송대행', '노데이터 등록·회원 지정', 0, 1, '[포스트윙] #{이름}님 사서함으로 신청서 없는 화물이 도착했습니다. 송장 #{트래킹}. 신청서를 쓰면 바로 입고 처리됩니다.', '신청서 쓰기', 'DLKKO32'],
    ['NOT_ARRIVED', '미도착 안내', '배송대행', 'NOT_ARRIVED', 0, 1, '[포스트윙] 주문 #{주문번호} 화물 #{송장수}개 중 #{입고수}개만 도착했습니다. 판매자에게 확인해 주십시오.', '주문 보기', ''],
    ['TRK_ASK', '트래킹 입력 요청', '배송대행', '직원이 누름', 0, 1, '[포스트윙] 주문 #{주문번호}에 송장번호가 빠진 상품이 있습니다. 넣어 주셔야 입고됩니다.', '송장번호 넣기', ''],
    ['MERGE', '묶음·나눔 처리 안내', '배송대행', '묶음·나눔 저장', 0, 1, '[포스트윙] 주문을 #{처리}했습니다. 새 주문번호 #{주문번호}.', '주문 보기', ''],
    ['CANCEL', '신청취소 안내', '배송대행', 'CANCEL', 0, 1, '[포스트윙] 주문 #{주문번호} 신청을 취소했습니다. #{까닭}', '', 'DLKKO002'],
    ['HOLD', '출고보류 안내', '배송대행', 'HOLD', 1, 1, '[포스트윙] 주문 #{주문번호} 출고를 잠시 멈췄습니다: #{까닭}. 확인해 주십시오.', '주문 보기', ''],
    ['STATUS', '주문서 상태 변경', '배송대행', '따로 틀이 없는 상태로 바뀜', 0, 0, '[포스트윙] 주문 #{주문번호} 상태가 #{상태}(으)로 바뀌었습니다.', '주문 보기', 'DLKKO002'],

    ['PAY_WAIT', '결제요청(배송비)', '결제', 'PAY_WAIT', 1, 1, '[포스트윙] 주문 #{주문번호} 배송비 #{금액}. 적용무게 #{무게}. 결제하시면 출고합니다.', '결제하기', 'DLKKO004_04'],
    ['BUY_PAY_WAIT', '결제요청(구매비)', '결제', 'BUY_PAY_WAIT', 1, 1, '[포스트윙] 구매대행 #{주문번호} 견적 #{금액}. 결제하시면 구매합니다.', '결제하기', 'DLKKO005'],
    ['EXTRA_WAIT', '결제요청(추가비용)', '결제', 'EXTRA_WAIT', 1, 1, '[포스트윙] 주문 #{주문번호} 추가비용 #{금액}. #{까닭}', '결제하기', 'DLKKO014'],
    ['RET_PAY_WAIT', '결제요청(반품비)', '결제', 'RET_PAY_WAIT', 1, 1, '[포스트윙] 반품 #{주문번호} 비용 #{금액}. 결제하시면 판매자에게 보냅니다.', '결제하기', 'DLKKO006'],
    ['PAY_ASK', '입금요청', '결제', '직원이 [입금요청] 누름', 1, 1, '[포스트윙] 주문 #{주문번호} 미결제 #{금액}이 있습니다. 결제하셔야 다음 단계로 갑니다. 무통장: #{입금계좌}', '결제하기', 'DLKKO017'],
    ['PAID', '결제완료', '결제', 'PAID', 1, 1, '[포스트윙] 주문 #{주문번호} 결제 #{금액} 완료. 남은 예치금 #{잔액}.', '주문 보기', 'DLKKO013'],
    ['BANK_OK', '무통장 입금 확인', '결제', '무통장 입금 확인', 1, 1, '[포스트윙] 주문 #{주문번호} 무통장 입금 #{금액} 확인했습니다.', '주문 보기', 'DLKKO008'],
    ['DEPOSIT_REQ', '예치금 신청 안내', '결제', '무통장 충전 신청', 1, 1, '[포스트윙] #{충전금액} 입금을 기다립니다. #{입금계좌}. 입금자명 #{입금자}(으)로 보내 주십시오.', '', 'DLKKO033'],
    ['DEPOSIT_OK', '예치금 충전', '결제', '충전 입금 확인', 1, 1, '[포스트윙] #{충전금액} 입금 확인. 예치금 #{잔액}.', '예치금 보기', 'DLKKO007'],
    ['DEPOSIT_REFUND', '예치금 환불', '결제', '예치금 환불 송금', 1, 1, '[포스트윙] 예치금 #{금액} 환불했습니다. 남은 예치금 #{잔액}.', '예치금 보기', ''],

    ['OUT_DONE', '출고완료(운송장)', '출고·배송', 'OUT_DONE', 1, 1, '[포스트윙] 주문 #{주문번호} 출고했습니다. #{택배사} #{운송장} (박스 #{박스수}). 통관 뒤 국내 배송이 시작됩니다.', '배송 조회', 'DLKKO011'],
    ['FREIGHT', '화물택배 안내', '출고·배송', '화물 운송장 등록', 1, 1, '[포스트윙] 주문 #{주문번호} 화물택배로 보냅니다. #{택배사} #{운송장}. 화물 운임은 받으실 때 내는 착불입니다.', '배송 조회', ''],
    ['CUSTOMS_ING', '통관 진행', '출고·배송', '국내 도착·통관 진행', 0, 1, '[포스트윙] 주문 #{주문번호} 국내에 도착해 통관 중입니다.', '배송 조회', ''],
    ['CUSTOMS_DONE', '통관 완료', '출고·배송', '통관 완료', 0, 1, '[포스트윙] 주문 #{주문번호} 통관을 마쳤습니다. 택배사로 넘깁니다.', '배송 조회', ''],
    ['KR_SHIP', '국내 배송 시작', '출고·배송', '택배사 수거', 0, 1, '[포스트윙] 주문 #{주문번호} 국내 배송을 시작했습니다. #{택배사} #{운송장}', '배송 조회', ''],
    ['DELIVERED', '배송 완료', '출고·배송', '배송 완료', 0, 0, '[포스트윙] 주문 #{주문번호} 배송을 마쳤습니다. #{택배사} #{운송장}', '', ''],

    ['BUY_QUOTE', '구매 견적 접수', '구매대행', 'BUY_QUOTE', 0, 1, '[포스트윙] 구매대행 #{주문번호} 견적 요청을 받았습니다. #{상품명}. 견적이 나오면 알려 드립니다.', '주문 보기', ''],
    ['BUY_DONE', '구매완료', '구매대행', 'BUY_DONE', 0, 1, '[포스트윙] 구매대행 #{주문번호} 구매를 마쳤습니다. 센터에 도착하면 알려 드립니다.', '주문 보기', 'DLKKO015'],
    ['BUY_SOLDOUT', '구매대행 품절 안내', '구매대행', '품절 처리', 1, 1, '[포스트윙] 구매대행 #{주문번호} \'#{상품명}\' 품절입니다. #{금액}을 예치금으로 돌려 드렸습니다.', '주문 보기', 'DLKKO016'],

    ['RET_REQ', '반품 접수', '반품', 'RET_REQ', 0, 1, '[포스트윙] 반품 #{주문번호} 신청을 받았습니다. 비용이 나오면 알려 드립니다.', '주문 보기', ''],
    ['RET_DONE', '반품 완료', '반품', 'RET_DONE', 0, 1, '[포스트윙] 반품 #{주문번호} 판매자에게 보냈습니다. 송장 #{트래킹}.', '주문 보기', ''],
    ['REFUND_DONE', '환불 완료', '반품', 'REFUND_DONE', 1, 1, '[포스트윙] 주문 #{주문번호} #{금액} 환불했습니다. #{까닭}', '', ''],

    ['CHAT', '주문문의 답변알림', '문의', '주문 문의에 직원이 답함', 0, 1, '[포스트윙] 주문 #{주문번호} 문의에 답이 달렸습니다.', '답 보기', 'DLKKO027'],
    ['INQUIRY', '1:1문의 답변 완료', '문의', '1:1 문의 답변', 0, 1, '[포스트윙] #{이름}님, 문의하신 \'#{제목}\'에 답변을 올렸습니다.', '답 보기', 'DLKKO009']
  ];
  /* 단추 주소: 카카오 심사는 주소의 앞부분(도메인)이 고정이어야 하므로 #{링크} 통째가 아니라 고정 주소 + 변수로 둔다 */
  var SITE = 'https://postwing.co.kr', ORDER = SITE + '/order.html?id=#{주문번호}';
  var BTN_URL = { JOIN: SITE + '/address.html', COUPON: SITE + '/mypage.html', NODATA: SITE + '/nodata.html', INQUIRY: SITE + '/help.html',
    DEPOSIT_OK: SITE + '/deposit.html', DEPOSIT_REFUND: SITE + '/deposit.html',
    PAY_WAIT: SITE + '/pay.html?id=#{주문번호}', BUY_PAY_WAIT: SITE + '/pay.html?id=#{주문번호}', EXTRA_WAIT: SITE + '/pay.html?id=#{주문번호}', RET_PAY_WAIT: SITE + '/pay.html?id=#{주문번호}', PAY_ASK: SITE + '/pay.html?id=#{주문번호}' };
  function tplFrom(a) {
    return { code: a[0], name: a[1], group: a[2], when: a[3], channel: '알림톡', must: !!a[4], on: !!a[5], text: a[6], sms: '',
      buttons: a[7] ? [{ name: a[7], url: BTN_URL[a[0]] || ORDER }] : [], kakaoCode: '', arm: a[8] || '' };
  }
  var SMS_TEXTS = [
    ['[국내도착] 국내배송', '[포스트윙] 택배사에서 화물을 수거했습니다. 내일 배송 예정입니다.', 1],
    ['[국내도착] 통관완료(미결제)', '[포스트윙] 통관을 마쳤습니다. 미결제 비용을 결제해 주셔야 배송을 시작합니다.', 1],
    ['[국내도착] 통관진행', '[포스트윙] 화물이 국내에 도착해 통관 중입니다.', 0],
    ['[오류] 오류입고', '[포스트윙] 도착 화물에 확인할 점이 있습니다. 주문 문의를 봐 주십시오.', 1],
    ['[해외 입/출고] 임시저장', '[포스트윙] 임시저장한 신청서가 있습니다. 접수 신청을 눌러 주셔야 입고됩니다.', 0],
    ['[해외 입/출고] 입고대기', '[포스트윙] 화물이 아직 센터에 도착하지 않았습니다. 판매자 발송을 확인해 주십시오.', 0],
    ['[해외 입/출고] 입고완료', '[포스트윙] 화물이 센터에 도착했습니다.', 0],
    ['[해외 입/출고] 접수신청', '[포스트윙] 신청서를 접수했습니다.', 0],
    ['[해외 입/출고] 출고완료', '[포스트윙] 화물을 출고했습니다.', 1],
    ['결제 요청', '[포스트윙] 주문 건 배송비 결제 바랍니다. 무통장: 기업은행 000-000000-00-000 (주)포스트윙', 1],
    ['주문(상품) 관련 알림', '[포스트윙] 주문 건에 알림 메시지가 있으니 확인 바랍니다.', 1]
  ];

  /* ================= 자료 칸 채우기 ================= */
  PW.ensure(function (db) {
    var s = db.settings;
    if (!s.notifyTpl) s.notifyTpl = BASE.map(tplFrom);
    else BASE.forEach(function (a) { if (!s.notifyTpl.some(function (t) { return t.code === a[0]; })) s.notifyTpl.push(tplFrom(a)); }); // 나중에 생긴 틀 채우기
    s.notifyApi = s.notifyApi || {};
    var d = { provider: '없음', endpoint: '', token: '', sender: '', senderKey: '', apiKey: '', userId: '', fallbackSms: true, siteUrl: 'https://postwing.co.kr' };
    Object.keys(d).forEach(function (k) { if (s.notifyApi[k] === undefined) s.notifyApi[k] = d[k]; });
    s.notifyCost = s.notifyCost || { '알림톡': 9, SMS: 15, LMS: 35, MMS: 100 };
    if (!s.lmsFrom) s.lmsFrom = 80;
    if (s.smsPoint === undefined) s.smsPoint = 0;
    if (!db.smsTexts) db.smsTexts = SMS_TEXTS.map(function (a, i) { return { id: 'st' + (i + 1), no: [11, 4, 3, 8, 9, 10, 7, 2, 1, 13, 12][i], title: a[0], text: a[1], on: !!a[2] }; });
    db.smsPoints = db.smsPoints || [];
    db.notices = db.notices || [];
    // store.js 가 처음 자료를 만들 때 남긴 알림(옛 칸만 있음)에 새 칸 채우기
    db.notices.forEach(function (n) {
      if (n.state) return;
      var m = PW.member(n.memberId) || {}, t = s.notifyTpl.filter(function (x) { return x.code === n.tpl; })[0];
      n.code = n.tpl || ''; n.name = t ? t.name : (PW.STATUS(n.tpl) || ''); n.channel = '알림톡'; n.kind = '알림톡'; n.to = m.phone || '';
      n.state = '모의'; n.result = '연동 전(화면에만 남김)'; n.cost = 0;
    });
  });

  /* ================= 도구 ================= */
  PW.smsBytes = function (text) { var b = 0, s = String(text || ''); for (var i = 0; i < s.length; i++) b += s.charCodeAt(i) > 127 ? 2 : 1; return b; };
  PW.smsKind = function (text) { return PW.smsBytes(text) > (PW.db.settings.lmsFrom || 80) ? 'LMS' : 'SMS'; };
  PW.noticeCost = function (kind) { return +(PW.db.settings.notifyCost || {})[kind] || 0; };
  PW.notifyTpl = function (code) { return PW.db.settings.notifyTpl.filter(function (t) { return t.code === code; })[0]; };
  PW.notifyReady = function () { var a = PW.db.settings.notifyApi; return !!(a && a.provider && a.provider !== '없음' && a.endpoint); };
  function digits(s) { return String(s || '').replace(/\D/g, ''); }
  function isMobile(s) { return /^01\d{8,9}$/.test(digits(s)); }
  function mins(at) { return (Date.now() - new Date(String(at).replace(' ', 'T')).getTime()) / 60000; }
  function fill(text, V) {
    return String(text || '').replace(/#\{([^}]+)\}/g, function (_, k) { var v = V[k]; return v == null ? '' : String(v); })
      .replace(/[ \t]{2,}/g, ' ').replace(/ +([.,])/g, '$1').replace(/: *\./g, '.').trim();
  }
  /* 회원·주문에서 치환 값 만들기. extra 의 한글 열쇠가 가장 우선 */
  function buildVars(m, o, extra) {
    var db = PW.db, s = db.settings, x = extra || {}, V = {};
    var site = String((s.notifyApi || {}).siteUrl || 'https://postwing.co.kr').replace(/\/$/, '');
    V['사이트'] = '포스트윙'; V['날짜'] = PW.today(); V['입금계좌'] = (s.company || {}).bank || '';
    V['링크'] = site + (o ? '/order.html?id=' + encodeURIComponent(o.id) : '/mypage.html');
    if (m) {
      V['이름'] = m.name; V['아이디'] = m.loginId; V['사서함'] = m.box; V['잔액'] = PW.won(m.balance); V['입금자'] = m.name;
      var g = (s.grades || []).filter(function (r) { return r.no === m.grade; })[0]; V['등급'] = g ? g.name : '';
    }
    if (o) {
      var items = o.items || [], first = items[0] || {}, ship = (o.charges || []).filter(function (c) { return c.type === 'SHIP' && c.calc; }).pop();
      V['주문번호'] = o.id; V['상태'] = PW.STATUS(o.status); V['택배사'] = o.krCarrier || ''; V['운송장'] = o.krTracking || '';
      V['상품명'] = (first.name || '') + (items.length > 1 ? ' 외 ' + (items.length - 1) : '');
      V['트래킹'] = (items.filter(function (i) { return i.tracking; })[0] || {}).tracking || '';
      V['송장수'] = items.length; V['입고수'] = PW.arrived(o); V['박스수'] = (o.boxes || []).length || 1;
      V['센터'] = (PW.center(o.centerId) || {}).name || ''; V['무게'] = ship ? ship.calc.applyW + ship.calc.unit : '';
      var due = PW.due(o), paid = (o.charges || []).filter(function (c) { return c.state === 'PAID'; }).pop();
      V['금액'] = due > 0 ? PW.won(due) : paid ? PW.won(paid.amount) : '';
      V['까닭'] = o.status === 'HOLD' ? (o.holdReason || '') : o.status === 'CANCEL' ? (o.cancelReason || '') : '';
    }
    if (x.amount != null && x.amount !== '') V['금액'] = PW.won(x.amount);
    if (x.memo) V['까닭'] = x.memo;
    Object.keys(x).forEach(function (k) { if (/[가-힣]/.test(k) && x[k] != null) V[k] = (k === '금액' || k === '충전금액') && typeof x[k] === 'number' ? PW.won(x[k]) : x[k]; });
    return V;
  }
  PW.notifyVars = buildVars;
  /* 미리보기: 변수 설명표의 보기 값으로 채운 글 */
  PW.notifyPreview = function (codeOrText, vars) {
    var t = PW.notifyTpl(codeOrText), V = {};
    PW.NOTIFY_VARS.forEach(function (a) { V[a[0]] = a[2]; });
    Object.keys(vars || {}).forEach(function (k) { V[k] = vars[k]; });
    return fill(t ? t.text : codeOrText, V);
  };

  /* ================= 발송 ================= */
  var muted = 0, queue = [];
  /* fn 안에서 일어난 일은 알림을 내지 않음(관리자가 "발송안함"을 고른 경우, 처음 자료 만들기) */
  PW.noNotify = function (fn) { muted++; try { return fn(); } finally { muted--; } };
  function find(id) { return PW.db.notices.filter(function (n) { return n.id === id; })[0]; }

  /* 알림 한 건을 장부에 남기고 발송 대기열에 넣음. r: {memberId, orderId, tpl, code, name, channel, to, text, sms, buttons, kakaoCode, skip(보내지 않는 까닭), by, manual} */
  function record(r, opt) {
    var kind = r.channel === '알림톡' ? '알림톡' : PW.smsKind(r.text);
    var n = { id: uid('n'), at: PW.now(), memberId: r.memberId || null, orderId: r.orderId || null, tpl: r.tpl || '', text: r.text, read: false,
      code: r.code, name: r.name || '', channel: r.channel, kind: kind, to: r.to || '', state: '대기', result: '', cost: PW.noticeCost(kind),
      sms: r.sms || '', buttons: r.buttons || [], kakaoCode: r.kakaoCode || '', by: r.by || '시스템', manual: !!r.manual };
    if (r.skip) { n.state = '보내지 않음'; n.result = r.skip; n.cost = 0; }
    else if (!PW.notifyReady()) { n.state = '모의'; n.result = '연동 전(화면에만 남김)'; }
    else { queue.push(n.id); if (root.setTimeout) root.setTimeout(PW.flushNotices, 0); }
    PW.db.notices.push(n);
    if (!(opt && opt.noSave)) PW.save();
    return n;
  }
  /* 문구 틀로 보내는 자동 알림 */
  PW.sendNotice = function (memberId, code, vars, opt) {
    opt = opt || {};
    if (muted && !opt.force) return { ok: false, why: '알림을 내지 않는 처리입니다' };
    var t = PW.notifyTpl(code); if (!t) return { ok: false, why: '문구 틀이 없습니다: ' + code };
    if (!t.on && !opt.force) return { ok: false, why: '사용안함으로 둔 문구입니다', off: true };
    var m = PW.member(memberId); if (!m) return { ok: false, why: '회원이 없습니다' };
    var o = opt.orderId ? PW.order(opt.orderId) : null;
    if (!opt.force) { // 같은 주문·같은 틀 10분 안 중복 막기(주문이 없으면 같은 회원·같은 틀)
      var dup = PW.db.notices.some(function (n) {
        return n.code === code && n.memberId === m.id && (n.orderId || null) === (o ? o.id : null) && !n.manual && mins(n.at) < 10;
      });
      if (dup) return { ok: false, why: '같은 알림을 10분 안에 이미 보냈습니다', dup: true };
    }
    var V = buildVars(m, o, vars), channel = opt.channel || t.channel || '알림톡';
    var text = fill(channel === '문자' && t.sms ? t.sms : t.text, V), sms = fill(t.sms || t.text, V);
    var skip = !isMobile(m.phone) ? '휴대폰 번호 없음' : (m.smsOk === false && !t.must && !opt.force) ? '수신 거부' : '';
    var n = record({ memberId: m.id, orderId: o ? o.id : null, tpl: opt.tpl || (PW.STATUS_TABLE[code] ? code : ''), code: code, name: t.name, channel: channel,
      to: m.phone || '', text: text, sms: sms === text ? '' : sms, kakaoCode: t.kakaoCode || '', by: opt.by,
      buttons: (t.buttons || []).map(function (b) { return { name: b.name, url: fill(b.url, V) }; }), skip: skip }, opt);
    return { ok: !skip, id: n.id, state: n.state, why: skip || undefined, notice: n };
  };
  /* 손으로 보내는 문자. targets: 회원 id·전화번호(섞어도 됨). 수신 거부 회원은 건너뜀(force 면 보냄) */
  PW.sendSms = function (targets, text, opt) {
    opt = opt || {}; text = String(text || '').trim();
    if (!text) return { ok: false, why: '문자 내용을 적어 주십시오' };
    var list = (Array.isArray(targets) ? targets : [targets]).filter(Boolean), seen = {}, out = { ok: true, total: 0, sent: 0, skipped: 0, cost: 0, ids: [] };
    if (!list.length) return { ok: false, why: '받는 사람을 골라 주십시오' };
    list.forEach(function (t) {
      var m = PW.member(t) || PW.db.members.filter(function (x) { return digits(x.phone) && digits(x.phone) === digits(t); })[0];
      var to = m ? m.phone : String(t), key = digits(to) || (m && m.id); if (!key || seen[key]) return; seen[key] = 1;
      var skip = !isMobile(to) ? '휴대폰 번호 아님' : (m && m.smsOk === false && !opt.force) ? '수신 거부' : '';
      var n = record({ memberId: m ? m.id : null, code: 'SMS', name: opt.title || '직접 발송', channel: '문자', to: to,
        text: fill(text, buildVars(m, null, {})), by: opt.by || '관리자', manual: true, skip: skip }, { noSave: true });
      out.total++; out.ids.push(n.id); if (skip) out.skipped++; else { out.sent++; out.cost += n.cost; }
    });
    PW.save();
    if (!out.sent) { out.ok = false; out.why = '보낼 수 있는 번호가 없습니다(수신 거부·번호 오류 ' + out.skipped + '건)'; }
    return out;
  };
  /* 다시 보내기: 같은 글을 새 건으로(사람이 누른 것이라 중복 막기 예외) */
  PW.resendNotice = function (id, by) {
    var a = find(id); if (!a) return { ok: false, why: '발송 내역이 없습니다' };
    if (!isMobile(a.to)) return { ok: false, why: '휴대폰 번호가 없어 보낼 수 없습니다' };
    var n = record({ memberId: a.memberId, orderId: a.orderId, tpl: a.tpl, code: a.code, name: a.name, channel: a.channel, to: a.to, text: a.text, sms: a.sms,
      buttons: a.buttons, kakaoCode: a.kakaoCode, by: by || '관리자', manual: true });
    n.resendOf = a.id; PW.save();
    return { ok: true, id: n.id, state: n.state };
  };

  /* 발송 연동: 설정이 있으면 우리 발송 서버(server/notify)의 POST /send 로 넘김. 키는 서버 환경변수에만 있고 여기서는 접속 토큰만 실어 보냄 */
  PW.notifyTransport = function (p, api) {
    if (!root.fetch) return Promise.resolve({ ok: false, why: '이 환경에서는 보낼 수 없습니다' });
    return root.fetch(String(api.endpoint).replace(/\/$/, '') + '/send', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Notify-Token': api.token || '' }, body: JSON.stringify(p) })
      .then(function (res) { return res.json().catch(function () { return { ok: false, why: '서버 응답을 읽지 못했습니다 (' + res.status + ')' }; }); });
  };
  function payload(n, api) {
    var talk = n.channel === '알림톡' && !!n.kakaoCode; // 카카오 승인 코드가 없는 틀은 문자로 보냄
    return { provider: api.provider, channel: talk ? '알림톡' : '문자', to: digits(n.to), from: digits(api.sender), code: n.code, kakaoCode: n.kakaoCode || '',
      text: talk ? n.text : (n.sms || n.text), sms: n.sms || n.text, buttons: n.buttons || [], fallbackSms: api.fallbackSms !== false, ref: n.id };
  }
  function done(id, r) {
    var n = find(id); if (!n) return; r = r || {};
    if (r.ok) {
      n.state = '발송'; n.msgId = r.msgId || '';
      if (r.channel === '문자' && n.channel === '알림톡') { n.result = r.fallback ? '알림톡 실패 → 문자로 대신 보냄' : '승인 코드 없음 → 문자로 보냄'; n.kind = r.kind || PW.smsKind(n.sms || n.text); }
      else { n.result = '보냄'; if (r.kind) n.kind = r.kind; }
      n.cost = PW.noticeCost(n.kind); PW.db.settings.smsPoint = (PW.db.settings.smsPoint || 0) - n.cost;
    } else { n.state = '실패'; n.result = r.why || '보내지 못했습니다'; n.cost = 0; }
    n.sentAt = PW.now(); PW.save();
  }
  /* 대기열 비우기. 이 탭에서 만든 건만 보냄(다른 탭이 만든 '대기'는 그 탭이 보냄 — 두 번 나가지 않게) */
  PW.flushNotices = function () {
    var api = PW.db.settings.notifyApi, ids = queue.splice(0);
    ids.forEach(function (id) {
      var n = find(id); if (!n || n.state !== '대기') return;
      var p; try { p = Promise.resolve(PW.notifyTransport(payload(n, api), api)); } catch (e) { p = Promise.reject(e); }
      p.then(function (r) { done(id, r); }, function (e) { done(id, { ok: false, why: '발송 서버에 닿지 못했습니다: ' + (e && e.message || e) }); });
    });
    return ids.length;
  };

  /* ================= 설정 고치기 ================= */
  PW.saveNotifyTpl = function (code, patch) {
    var t = PW.notifyTpl(code); if (!t) return { ok: false, why: '문구 틀이 없습니다' };
    if (patch.text !== undefined && !String(patch.text).trim()) return { ok: false, why: '문구를 적어 주십시오' };
    ['name', 'when', 'channel', 'on', 'must', 'text', 'sms', 'buttons', 'kakaoCode', 'group'].forEach(function (k) { if (patch[k] !== undefined) t[k] = patch[k]; });
    PW.save(); return { ok: true };
  };
  PW.addNotifyTpl = function (t) {
    var code = String(t.code || '').trim().toUpperCase();
    if (!/^[A-Z0-9_]{2,20}$/.test(code)) return { ok: false, why: '코드는 영문 대문자·숫자·밑줄 2~20자로 적어 주십시오' };
    if (PW.notifyTpl(code)) return { ok: false, why: '이미 있는 코드입니다' };
    if (!String(t.name || '').trim() || !String(t.text || '').trim()) return { ok: false, why: '제목과 문구를 적어 주십시오' };
    PW.db.settings.notifyTpl.push({ code: code, name: t.name.trim(), group: t.group || '기타', when: t.when || '직원이 보냄', channel: t.channel || '알림톡', must: !!t.must, on: t.on !== false,
      text: t.text, sms: t.sms || '', buttons: t.buttons || [], kakaoCode: t.kakaoCode || '', arm: '', custom: true });
    PW.save(); return { ok: true, code: code };
  };
  PW.removeNotifyTpl = function (code) {
    var t = PW.notifyTpl(code); if (!t || !t.custom) return { ok: false, why: '기본 문구 틀은 지울 수 없습니다. 사용안함으로 바꿔 주십시오' };
    PW.db.settings.notifyTpl = PW.db.settings.notifyTpl.filter(function (x) { return x !== t; }); PW.save(); return { ok: true };
  };
  PW.saveSmsText = function (id, f) {
    if (!String(f.title || '').trim() || !String(f.text || '').trim()) return { ok: false, why: '제목과 문자내용을 적어 주십시오' };
    var list = PW.db.smsTexts, t = id ? list.filter(function (x) { return x.id === id; })[0] : null;
    if (!t) { t = { id: uid('st'), no: list.reduce(function (a, x) { return Math.max(a, x.no || 0); }, 0) + 1 }; list.push(t); }
    t.title = f.title.trim(); t.text = f.text; t.on = f.on !== false; PW.save(); return { ok: true, id: t.id };
  };
  PW.removeSmsText = function (id) { PW.db.smsTexts = PW.db.smsTexts.filter(function (x) { return x.id !== id; }); PW.save(); return { ok: true }; };
  PW.addSmsPoint = function (point, where, by, memo) {
    point = Math.round(+point || 0); if (!point) return { ok: false, why: '포인트를 숫자로 적어 주십시오' };
    PW.db.smsPoints.push({ id: uid('sp'), at: PW.now(), point: point, where: where || '관리자 등록', by: by || '관리자', memo: memo || '' });
    PW.db.settings.smsPoint = (PW.db.settings.smsPoint || 0) + point; PW.save(); return { ok: true };
  };
  PW.saveNotifyApi = function (f) {
    var a = PW.db.settings.notifyApi;
    if (f.provider && PW.NOTIFY_PROVIDERS.indexOf(f.provider) < 0) return { ok: false, why: '대행사를 골라 주십시오' };
    if (f.provider && f.provider !== '없음') {
      if (!/^https?:\/\//.test(f.endpoint || '')) return { ok: false, why: '발송 서버 주소를 http(s):// 로 시작하게 적어 주십시오' };
      if (digits(f.sender).length < 8) return { ok: false, why: '발신번호를 적어 주십시오' };
    }
    ['provider', 'endpoint', 'token', 'sender', 'fallbackSms', 'siteUrl'].forEach(function (k) { if (f[k] !== undefined) a[k] = f[k]; });
    if (f.cost) PW.db.settings.notifyCost = { '알림톡': +f.cost['알림톡'] || 0, SMS: +f.cost.SMS || 0, LMS: +f.cost.LMS || 0, MMS: +(f.cost.MMS || PW.db.settings.notifyCost.MMS) || 100 };
    if (f.lmsFrom) PW.db.settings.lmsFrom = +f.lmsFrom || 80;
    PW.save(); return { ok: true };
  };

  /* ================= 기본 알림 가로채기 =================
     store.js 는 상태가 바뀔 때 notify(주문, 상태 코드, opt) 를 부른다(opt.notify === false 면 부르지 않음 = 발송안함).
     여기서 상태 코드를 문구 틀로 바꿔 보내고 true 를 돌려줘 기본 알림을 대신한다. */
  var SAME_AS = { EXTRA_PAID: 'PAID', BUY_PAID: 'PAID', RET_PAID: 'PAID' };
  PW.hooks.notify.push(function (o, tpl, extra) {
    extra = extra || {};
    var code = SAME_AS[tpl] || tpl;
    if (tpl === 'PAY_WAIT') { // 결제대기로 되돌린 추가·통관 비용은 추가비용 틀로
      var last = PW.openCharges(o).pop(); if (last && (last.type === 'EXTRA' || last.type === 'CUSTOMS')) code = 'EXTRA_WAIT';
    }
    if (!PW.notifyTpl(code)) code = PW.STATUS_TABLE[tpl] ? 'STATUS' : code;
    var vars = {}; if (extra.amount != null) vars.amount = extra.amount; if (extra.memo) vars.memo = extra.memo;
    Object.keys(extra).forEach(function (k) { if (/[가-힣]/.test(k)) vars[k] = extra[k]; });
    PW.sendNotice(o.memberId, code, vars, { orderId: o.id, tpl: PW.STATUS_TABLE[tpl] ? tpl : '', noSave: true });
    return true;
  });
  /* 입고스캔으로 첫 화물이 도착했을 때(입고처리중) — store.js 는 스캔마다 알림이 나가지 않게 꺼 두므로 첫 도착 한 번만 여기서 보냄 */
  PW.hooks.status.push(function (o, from, to, opt) {
    if (to === 'IN_PROG' && opt && opt.system && opt.notify === false && ['REQ', 'TEMP', 'NOT_ARRIVED', 'BUY_DONE'].indexOf(from) >= 0)
      PW.sendNotice(o.memberId, 'IN_PROG', {}, { orderId: o.id, tpl: 'IN_PROG', noSave: true });
  });

  /* 상태 변화가 아닌 일(가입·접수·충전 신청·문의 답 등)은 store.js 함수를 감싸서 보냄. 원래 함수의 결과는 그대로 돌려줌 */
  function wrap(name, after) {
    var base = PW[name]; if (typeof base !== 'function') return;
    PW[name] = function () {
      var args = arguments, r = base.apply(PW, args);
      if (!muted) { try { after(r, args); } catch (e) { if (root.console) root.console.error(e); } }
      return r;
    };
  }
  function mutedWrap(name, after) { // 안에서 부르는 다른 함수의 알림은 끄고, 끝난 뒤 한 번만
    var base = PW[name]; if (typeof base !== 'function') return;
    PW[name] = function () {
      var args = arguments, was = muted, r; muted++;
      try { r = base.apply(PW, args); } finally { muted--; }
      if (!was && after) { try { after(r, args); } catch (e) { if (root.console) root.console.error(e); } }
      return r;
    };
  }
  mutedWrap('load');   // 처음 자료를 만드는 동안에는 알림을 내지 않음
  wrap('register', function (m) { if (m && m.id) PW.sendNotice(m.id, 'JOIN', {}); });
  wrap('createOrder', function (id, a) {
    var o = PW.order(id), d = a[0] || {}; if (!o || d.notify === false) return;
    if (o.status === 'REQ' || o.status === 'BUY_QUOTE') PW.sendNotice(o.memberId, o.status, {}, { orderId: o.id });
  });
  wrap('requestDeposit', function (r) { if (r && r.memberId) PW.sendNotice(r.memberId, 'DEPOSIT_REQ', { '충전금액': PW.won(r.amount), '입금자': r.depositor }); });
  wrap('confirmDeposit', function (ok, a) {
    var r = PW.db.depositReqs.filter(function (x) { return x.id === a[0]; })[0]; if (!ok || !r) return;
    // 이 입금으로 주문 결제까지 끝났으면 결제완료 알림이 이미 나갔으므로 충전 알림은 겹쳐 보내지 않음
    var paid = (r.orderIds || []).some(function (id) { var o = PW.order(id); return o && PW.due(o) === 0; });
    if (!paid) PW.sendNotice(r.memberId, 'DEPOSIT_OK', { '충전금액': PW.won(r.amount) });
  });
  wrap('answerInquiry', function (ok, a) {
    var m = PW.member(a[0]), q = m && (m.inquiries || []).filter(function (x) { return x.id === a[1]; })[0];
    if (ok && q) PW.sendNotice(m.id, 'INQUIRY', { '제목': q.title || '', '링크': String(PW.db.settings.notifyApi.siteUrl).replace(/\/$/, '') + '/help.html' }, { force: false });
  });
  wrap('addChat', function (r, a) {
    var o = PW.order(a[0]); if (!o || !a[2] || a[1] === 'member') return;
    PW.sendNotice(o.memberId, 'CHAT', {}, { orderId: o.id });
  });
  wrap('scanInbound', function (r) { if (r && r.kind === 'nodata' && r.member) PW.sendNotice(r.member.id, 'NODATA', { '트래킹': r.nodata.tracking }); });
  wrap('assignNodata', function (r, a) {
    var n = PW.db.nodata.filter(function (x) { return x.id === a[0]; })[0]; if (n && PW.member(a[1])) PW.sendNotice(a[1], 'NODATA', { '트래킹': n.tracking });
  });
  wrap('resolveError', function (r, a) { var o = PW.order(a[0]); if (r && r.ok && o) PW.sendNotice(o.memberId, 'ERR_FIXED', {}, { orderId: o.id }); });
  mutedWrap('mergeOrders', function (r) { var o = r && r.ok && PW.order(r.id); if (o) PW.sendNotice(o.memberId, 'MERGE', { '처리': '묶음' }, { orderId: o.id }); });
  mutedWrap('splitOrder', function (r) { var o = r && r.ok && PW.order(r.id); if (o) PW.sendNotice(o.memberId, 'MERGE', { '처리': '나눔' }, { orderId: o.id }); });
})(typeof window !== 'undefined' ? window : globalThis);
