/* 포스트윙 — 신청서 공용 틀 (배송대행 apply.html · 구매대행 buy.html 이 함께 씀)
   PWOrderForm.init({ mode: 'delivery' | 'buy', root: '#formRoot' })
   구성(위→아래, 아름 신청서 순서): 서비스 신청 유의사항 → 물류센터 선택 | 운송방식 선택 → 받을 곳(포스트윙 추가) → 받는 사람 정보
   → 상품정보 입력 → 금액정보 입력 → 부가서비스 → 단추.
   저장: 새로 쓰기 PW.createOrder → PW.updateOrder(dest …) / 이어 쓰기 ?id=주문번호 → PW.updateOrder, 접수는 PW.setStatus(id,'REQ','회원') */
(function () {
  'use strict';
  var UI = window.UI; if (!window.PW || !UI) return;
  var $ = UI.$, $$ = UI.$$, esc = UI.esc;

  var CSS = '' +
    '.of .panel+.panel,.of .of-two,.of .of-two+.panel{margin-top:14px}.of-two{display:grid;grid-template-columns:1fr 1fr;gap:12px}.of-two>.panel{margin-top:0!important}' +
    '.of-red{color:#D32F2F}.of-star{font-size:12.5px;color:var(--mute);line-height:1.55;padding-left:10px;text-indent:-10px}.of-star::before{content:"* ";color:#D32F2F;font-weight:700}' +
    '.of-terms{max-height:236px;overflow:auto;font-size:13.5px;line-height:1.6;padding-right:8px}.of-terms ol{margin:0;padding-left:30px;display:grid;gap:8px;list-style:decimal}.of-terms li{padding-left:6px}' +
    '.of-agree{border-top:1px solid color-mix(in srgb,var(--ink) 12%,#fff);margin-top:14px;padding-top:12px;font-weight:700}' +
    '.of-recv{display:grid;grid-template-columns:1fr 1fr;gap:10px 12px}.of-col{display:grid;gap:8px;align-content:start;min-width:0}.of-lbl{font-weight:800;font-size:14px}' +
    '.of-row{display:flex;gap:6px;align-items:flex-start;flex-wrap:wrap}.of-row2{display:grid;grid-template-columns:1fr 1fr;gap:6px}.of-grow{flex:1 1 150px}.of-zip{flex:0 1 110px}' +
    '.of .f:not([class*="f--"]){grid-column:auto}.of [hidden]{display:none!important}.of-hr{border:0;border-top:1px solid color-mix(in srgb,var(--ink) 12%,#fff);margin:14px 0}' +
    '.of .of-gray{background:#EEF0F2;color:var(--ink);box-shadow:none;font-weight:600;white-space:nowrap}.of .of-gray:hover{background:#E1E4E8}' +
    '.of .of-blue{background:#fff;color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent);font-weight:600;white-space:nowrap}' +
    '.of .of-dark{background:#6B6F76;color:#fff;font-weight:700;white-space:nowrap}.of .of-dark:hover{background:#565A61}' +
    '.of-phone{position:relative}.of-phone>i{position:absolute;left:1px;top:1px;height:34px;width:32px;display:grid;place-items:center;border-right:1px solid color-mix(in srgb,var(--ink) 24%,#fff);color:var(--mute);font-size:16px}body[data-page] .of .of-phone input[type=tel]{padding-left:42px}' +
    '.of-ctms{font-size:13px;font-weight:700;align-self:center}.of-ctms.is-ok{color:#1B6B3A}.of-ctms.is-no{color:#C62828}' +
    '.it+.it{border-top:1px dashed color-mix(in srgb,var(--ink) 22%,#fff);margin-top:16px;padding-top:16px}' +
    '.it__head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px}.it__no{font-size:13.5px;color:var(--mute)}.it__no b{font-weight:500}.it__no .of-red{font-weight:700}' +
    '.it__btns{display:flex;gap:3px;flex-wrap:wrap}.it__btns .btn i{margin-right:2px}' +
    '.it__body{display:grid;grid-template-columns:120px minmax(0,1fr);gap:10px}.it__img{display:grid;gap:8px;justify-items:center;align-content:start}' +
    '.it__thumb{width:120px;height:120px;background:#EEF0F2;display:grid;place-items:center;color:#9AA0A8;font-size:44px;overflow:hidden}.it__thumb img{width:100%;height:100%;object-fit:contain}' +
    '.it__grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px 6px;align-content:start}.of .it__grid .f.c2{grid-column:span 2}' +
    'body[data-page] .of .f.must input,body[data-page] .of .f.must select{border-color:#E8563F}' +
    '.of-pre{position:relative}.of-pre>span{position:absolute;left:10px;top:8px;font-size:13.5px;color:#9AA0A8;pointer-events:none}body[data-page] .of .of-pre input[type=text]{text-align:right;padding-left:64px}' +
    'body[data-page] .of .f input[type=text][readonly],body[data-page] .of .f input:disabled,body[data-page] .of .f select:disabled{background:color-mix(in srgb,var(--accent) 6%,#F1F3F5);color:var(--ink)}' +
    '#items:not([data-dest="ROCKET"]) .only-rocket{display:none}' +
    '.of-sum{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.of-sum>div{display:flex;justify-content:space-between;align-items:center;gap:8px;min-height:36px;padding:0 10px;border:1px solid color-mix(in srgb,var(--ink) 18%,#fff);background:color-mix(in srgb,var(--accent) 5%,#F3F5F7);font-size:13.5px;color:var(--mute)}.of-sum b{color:#D32F2F;font-size:14.5px;font-variant-numeric:tabular-nums}' +
    '.of-sum2{display:grid;grid-template-columns:2fr 1fr;gap:8px;margin-top:8px;align-items:start}.of-ctmsbox{min-height:34px;display:grid;place-items:center;background:#FDE8E8;color:#D32F2F;font-size:13.5px;font-weight:600}.of-ctmsbox.is-gen{background:#FFF4DB;color:#6B4700}' +
    '.of-opt{display:grid;grid-template-columns:130px minmax(0,1fr);margin:-16px -18px 0;border-bottom:1px solid color-mix(in srgb,var(--ink) 12%,#fff)}' +
    '.of-opt>dt{background:color-mix(in srgb,var(--ink) 4%,#fff);padding:10px 12px;font-weight:800;font-size:13.5px;display:flex;align-items:center;border-top:1px solid color-mix(in srgb,var(--ink) 12%,#fff)}.of-opt>dt:first-of-type,.of-opt>dt:first-of-type+dd{border-top:0}' +
    '.of-opt>dd{margin:0;padding:6px 12px;border-top:1px solid color-mix(in srgb,var(--ink) 12%,#fff);display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2px 12px;align-items:start}' +
    '.of-packbar{grid-column:1/-1;display:flex;align-items:center;gap:12px;flex-wrap:wrap;border-top:1px dashed color-mix(in srgb,var(--ink) 20%,#fff);padding-top:12px;margin-top:4px;font-size:13px;color:#555}.of-packbar .btn{background:#7CB342;border:1px solid #7CB342;color:#fff;font-weight:800;padding:9px 18px;font-size:14px;border-radius:4px}.of-packbar .btn:hover{background:#689F38;border-color:#689F38}.of-packbar b{color:#E03131}.of-foldbar{border-top:0;padding-top:0;margin-top:0}.of-fold{grid-column:1/-1;display:grid;grid-template-columns:inherit;gap:inherit}.of-fold[hidden]{display:none}input[data-k="shop"]{padding-right:30px;background-image:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2712%27 height=%278%27%3E%3Cpath d=%27M0 0h12L6 8z%27 fill=%27%231B2A5C%27/%3E%3C/svg%3E")!important;background-repeat:no-repeat!important;background-position:right 11px center!important;cursor:pointer}.panel__title:has(.of-bookbtn){display:flex;align-items:center}.of-bookbtn{margin-left:auto;background:#1976E8;border:1px solid #1976E8;color:#fff;font-weight:800;font-size:14px;padding:7px 18px;border-radius:4px}.of-bookbtn:hover{background:#125FC0;border-color:#125FC0}.of-shopdd{position:absolute;z-index:1200;background:#fff;border:1px solid #C9D1E0;border-radius:8px;box-shadow:0 8px 24px rgba(20,30,60,.16);padding:4px;max-height:260px;overflow:auto}.of-shopdd[hidden]{display:none}.of-shopdd button{display:block;width:100%;text-align:left;border:0;background:none;padding:9px 12px;border-radius:6px;font:inherit;color:#222;cursor:pointer}.of-shopdd button:hover,.of-shopdd button.is-on{background:#EEF3FF;color:#1B4FD8}.of-fold{border:1.5px dashed #9CCC65;background:#F5FAE9;border-radius:8px;padding:12px 16px;margin-top:8px}.of-packrow{background:#F5FAE9;border-left:1.5px dashed #9CCC65;border-right:1.5px dashed #9CCC65;padding:10px 14px}.of-packbar+.of-packrow{border-top:1.5px dashed #9CCC65;border-radius:8px 8px 0 0;margin-top:8px}.of-packrow:not(:has(~ .of-packrow)){border-bottom:1.5px dashed #9CCC65;border-radius:0 0 8px 8px}.of-packbar+.of-packrow:not(:has(~ .of-packrow)){border-radius:8px}.of-packrow .of-packcat{background:#fff;border-left-color:#2E7D32}' +
    '.of-packh{grid-column:1/-1;font-weight:800;font-size:13.5px;color:var(--ink);background:color-mix(in srgb,var(--ink) 5%,#fff);padding:6px 10px;margin-top:8px;border-left:3px solid var(--accent)}.of-packu{margin-left:12px;font-weight:500;font-size:12.5px;color:#888}.of-packrow{grid-column:1/-1;display:grid;grid-template-columns:120px minmax(0,1fr);gap:12px;border-top:1px solid color-mix(in srgb,var(--ink) 10%,#fff);padding:10px 0}.of-packrow[hidden]{display:none}.of-packcat{display:flex;flex-direction:column;gap:2px;padding:4px 10px;border-left:3px solid var(--accent);background:color-mix(in srgb,var(--ink) 4%,#fff)}.of-packcat b{font-size:13.5px}.of-packcat small{font-size:12px;color:#888}.of-packrow .of-packg{grid-column:auto}@media (max-width:760px){.of-packrow{grid-template-columns:1fr}}.of-ad[hidden],.of-packh[hidden],.of-packg[hidden]{display:none}.of-packg{grid-column:1/-1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px 18px;align-items:start}.of-packg.of-packg3{grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:8px}@media (max-width:900px){.of-packg,.of-packg.of-packg3{grid-template-columns:repeat(2,minmax(0,1fr))}}' +
    '.of-ad{display:grid;gap:2px;padding:4px 0;font-size:13.5px}.of-ad label{display:flex;align-items:center;gap:8px;cursor:pointer}.of-ad label input{width:16px;height:16px;accent-color:var(--accent);flex:none}.of-ad small{color:var(--mute);font-size:12.5px;line-height:1.5}' +
    '.of-opt>dt:has(.of-optnote){flex-direction:column;align-items:flex-start;justify-content:center;gap:8px}.of-optnote{font-weight:400;font-size:12px;color:var(--mute);line-height:1.5}' +
    '.of-ad label input.of-ad__qty{width:64px;height:28px;accent-color:auto}.of-ad__qty::-webkit-inner-spin-button,.of-ad__qty::-webkit-outer-spin-button{opacity:1;height:24px;cursor:pointer}.of-ad__unit{font-size:12.5px;color:#555;margin-left:2px}.of-ad__qty[hidden]+.of-ad__unit{display:none}.of-ad__qty{width:64px;font:inherit;font-size:13px;padding:3px 6px;border:1px solid color-mix(in srgb,var(--ink) 24%,#fff);text-align:right;margin-left:4px}' +
    '.of-memo{display:grid;gap:6px;margin-top:14px}' +
    '.of-fav{font:inherit;font-size:12.5px;min-height:26px;padding:2px 6px;border:1px solid color-mix(in srgb,var(--ink) 24%,#fff);border-radius:3px;max-width:200px;background:#fff}' +
    '.of-warn{margin-top:20px;padding:14px 16px;background:#FDE8E8;color:#D8463F;font-size:13.5px;line-height:1.65}' +
    '.of-btns{display:flex;justify-content:center;gap:4px;margin-top:28px}body[data-page] .of-btns .btn{padding:12px 18px;font-size:17px;font-weight:700}' +
    '.of-pop .f{grid-column:auto}.of-pop__top{display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap}.of-pop__top .f{flex:1 1 160px}.of-pop__list{display:grid;border-top:1px solid var(--line)}' +
    '.of-pop__list>div{display:flex;gap:12px;align-items:center;padding:10px 4px;border-bottom:1px solid var(--line);font-size:13.5px}.of-pop__list p{flex:1;min-width:0;overflow-wrap:anywhere;color:var(--mute)}.of-pop__list b{color:var(--ink);font-size:14.5px}' +
    '.of-pop__btns{display:flex;justify-content:center;gap:4px;margin-top:16px}.of-pop textarea{width:100%;min-height:220px;font:inherit;font-size:13.5px;padding:8px 10px;border:1px solid color-mix(in srgb,var(--ink) 24%,#fff)}' +
    '.of-stk{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.of-stk>div{border:1px solid var(--line);background:#FAFAFA;padding:10px;display:grid;gap:8px}.of-stk__top{display:flex;gap:10px}.of-stk__img{width:72px;height:72px;flex:none;background:#EEE;display:grid;place-items:center;color:#AAA;font-size:28px;overflow:hidden}.of-stk__img img{width:100%;height:100%;object-fit:cover}' +
    '.of-stk__no{background:#FDE8E8;color:#C62828;padding:1px 6px;font-size:12.5px}.of-stk__pr{background:#E4F4DA;color:#2E7D32;padding:1px 6px;font-size:12.5px;margin-top:3px}.of-stk__pr b{color:#D32F2F}.of-stk__nm{font-size:12.5px;margin-top:3px;overflow-wrap:anywhere}' +
    '.of-stk__q{display:flex;gap:3px}.of-stk__q input{flex:1;min-width:0;text-align:center;border:1px solid var(--line);font:inherit;font-size:13px}' +
    '.of .f input[type=file]{font:inherit;font-size:13px;padding:5px;border:1px dashed color-mix(in srgb,var(--ink) 24%,#fff);background:#fff;width:100%;min-width:0}' +
    '@media (max-width:900px){.of-opt>dd{grid-template-columns:minmax(0,1fr)}.of-opt{grid-template-columns:104px minmax(0,1fr)}.of-stk{grid-template-columns:minmax(0,1fr)}}' +
    '@media (max-width:640px){.of-two{grid-template-columns:minmax(0,1fr);gap:10px}.of-recv{grid-template-columns:minmax(0,1fr)}.of-opt{margin:-12px -12px 0}' +
    '.it__body{grid-template-columns:minmax(0,1fr)}.it__head{justify-content:flex-start}.it__grid{grid-template-columns:repeat(2,minmax(0,1fr))}.of .it__grid .f.c2{grid-column:1 / -1}' +
    '.of-sum,.of-sum2{grid-template-columns:minmax(0,1fr)}.of-terms{max-height:260px}}';

  /* 서비스 신청 유의사항 (업무 규칙은 참고 솔루션과 같고, 이름·문장은 포스트윙 것) */
  function terms(buy) {
    var doc = buy ? '구매신청서' : '배송신청서';
    return [
      doc + '에 작성된 모든 정보는 세관신고서에 반영되므로 정확하게 작성하셔야 합니다.<br>허위정보 작성 및 정보 미기재에 의해 발생하는 불이익은 포스트윙에서 책임지지 않습니다.',
      '포스트윙은 관련 법규를 철저히 준수하며, 가품 및 이미테이션 제품은 절대 진행하지 않습니다.',
      '상품 이미지 미등록의 경우, 통관 시 세관 문의에 포스트윙에서 선대응이 어려워 통관이 지연될 수 있습니다.',
      '정확한 상품 영문명을 기입해 주시기 바랍니다. 부정확한 상품정보로 통관 시 과태료가 부과될 수 있습니다.',
      '선적이 불가능하거나 수입 금지된 품목 구매로 인해 발생하는 불이익은 포스트윙에서 책임지지 않습니다.',
      '$150 이상 또는 수량 과다 시 목록통관 취하로 과세될 수 있습니다.<br>상품명, 수량, 금액이 실제품과 다를 시 과태료가 나올 수 있습니다.',
      '합배송의 경우에도 하나의 배송요청서로 작성해 주시면 되며, 상품이 입고되기 전까지는 상품의 추가등록, 배송지 정보 수정이 가능합니다. 단, 입고가 완료된 상품의 내용 수정은 불가능합니다.',
      '합배송 신청은 같은 쇼핑몰에서 구매하시거나 서로 다른 쇼핑몰에서 구매한 주문을 포스트윙 1개 배송신청서(주문번호)로 신청한 경우 가능합니다.<br>묶음배송 신청은 2개 이상의 배송신청서(주문번호)를 묶어서 배송 요청하신 경우에 해당하며 미입고 상태에서는 무료로 진행됩니다.<br>단, 묶음은 접수신청·입고처리중 주문끼리만 신청할 수 있으며 입고완료 뒤에는 묶을 수 없습니다.',
      '트래킹번호를 반드시 입력해 주셔야 빠르고 정확한 입고 확인이 가능합니다.<br>트래킹번호가 부정확하거나 사서함번호 없이 입고된 경우 입고 확인이 늦어지거나 노데이터 처리될 수 있습니다.',
      '트래킹번호 미입력, 판매자 착불 발송의 경우 상품이 계속 입고 전 상태로 남을 수 있습니다.<br>실제 상품이 입고되어도 센터 입고 검수가 완료될 때까지 입고 전으로 표시될 수 있습니다.',
      '상품가가 부정확하거나 언더밸류가 의심되는 경우, 같은 날 같은 주소, 전화번호, 이름이 중복되는 경우 출고가 보류될 수 있습니다.',
      '신청하지 않은 착불 상품은 포스트윙에서 수취하지 않습니다. 판매자 착불 발송 시 물류 요청사항에 반드시 기재 바랍니다.(트래킹번호 포함)',
      '멀티박스, 창고 보관료, 제거 옵션 서비스 등은 센터의 판단이나 포스트윙 정책에 따라 추가 비용이 발생할 수 있습니다.',
      '결제하시기 전, 제공되는 무료 실사 사진을 통해 반드시 상품 오입고 및 파손 여부를 확인하시고 결제하시기 바랍니다.<br>정밀검수 옵션 미체크 시 사이즈, 품질, 불량 및 오배송(오입고) 등은 센터에서 확인하고 있지 않으며, 상품 상태에 대해 포스트윙은 책임지지 않습니다.',
      '배송비 결제 완료 후에는 받는 사람 정보 변경 및 반송 처리가 불가능합니다.',
      '출고 마감 시간은 오전 10시입니다. 오전 9시까지 결제 확인된 주문 건만 당일 출고됩니다.',
      '세관 심사 결과 관·부가세 납부 대상 상품의 경우 관·부가세 납부 후 통관되며, 이후 국내 택배사로 배송됩니다.',
      '전자담배 또는 가공식품류는 간이통관으로 진행되며, 심사를 위한 창고 보관료 8,000원이 별도로 부과됩니다.',
      '상품 반품, 교환 건은 해당 판매자와 협의 후 포스트윙 1:1 문의에 반품 주소, 받는 사람, 판매자 연락처를 남겨 주시면 진행 가능합니다. (리턴대행 수수료 2,000원, 중국 내 택배비 별도)',
      '운송 중 파손 가능성이 있는 상품(유리, 도자기, TV, 가구, 전자기기 등 부피가 큰 제품)은 고객님 요청 시 특수포장으로 접수해 드리며, 운송 중 파손에 대해서는 포스트윙에서 책임지지 않으니 신청 시 주의를 부탁드립니다.',
      '국내 택배에서 정한 규격, 무게를 넘으면 추가 운임이 부과됩니다.',
      '국내 배송은 일반 택배로 진행되며 택배사 규정상 한 상품의 부피가 가로+세로+높이 합 140cm 초과, 한 변의 길이 80cm 초과, 중량 20kg 초과인 경우 중량화물 운송사에 위탁되어 배송됩니다.<br>박스 총 중량이 20kg을 넘는 경우 포스트윙이 임의로 멀티박스를 진행하여 택배사에 인계하며 추가 비용 3,000원(추가 박스당, VAT 별도)이 발생합니다.',
      '정밀검수, 포장보완 요청 옵션을 선택하지 않은 상품의 경우 파손에 대해서는 포스트윙에서 책임지지 않으니 신청 시 주의를 부탁드립니다.'
    ];
  }
  var MEMOS = ['배송 전 연락 바랍니다', '부재 시 휴대폰으로 연락주세요', '부재 시 경비실에 맡겨주세요', '부재 시 집 앞에 놔주세요', '택배함에 맡겨주세요'];
  var DEST = { HOME: '직접 입력', ROCKET: '쿠팡 로켓그로스', NAVER: '네이버 N배송(3PL)', '3PL': '3PL·자사 창고' };
  var DEST_PICK = ['HOME', 'ROCKET', 'NAVER'];   /* 고를 수 있는 받을 곳(순서대로). 3PL 은 예전 신청서에만 남음 */
  /* 우편번호 검색 팝업에 쓰는 시안용 주소 */
  var ZIPS = [['04001', '서울 마포구 월드컵북로 12'], ['06236', '서울 강남구 테헤란로 152'], ['13494', '경기 성남시 분당구 판교역로 235'], ['13561', '경기 성남시 분당구 정자일로 95'],
    ['22800', '인천 서구 가좌로 84'], ['21999', '인천 연수구 센트럴로 123'], ['48058', '부산 해운대구 센텀중앙로 55'], ['34134', '대전 유성구 대학로 99'], ['63309', '제주 제주시 첨단로 242'], ['10881', '경기 파주시 회동길 77']];
  var ADDON_GROUPS = [['검수옵션', ['INSPECT', 'INSPECT_PRO', 'PHOTO']], ['포장옵션', ['REPACK']], ['제거옵션', ['UNBOX', 'LABEL_OFF']], ['통관옵션', ['BIZ_CUSTOMS']]];
  var MAX_ITEMS = 30;

  function init(opt) {
    var me = PW.me(); if (!me) return;
    /* 간편 가입이라 휴대폰·영문이름이 비었으면 신청서 대신 회원정보 수정으로(직꾸) */
    if (!String(me.phone || '').replace(/\D/g, '') || !String(me.nameEn || '').trim()) { alert(!String(me.phone || '').replace(/\D/g, '') ? '휴대폰 번호를 입력하신 후 신청서를 작성해주십시오.' : '영문이름을 입력하신 후 신청서를 작성해주십시오.'); location.replace('member.html'); return; }
    var S = PW.db.settings, buy = opt.mode === 'buy', page = buy ? 'buy.html' : 'apply.html';
    var root = $(opt.root || '#formRoot');
    if (!$('#ofCss')) { var st = document.createElement('style'); st.id = 'ofCss'; st.textContent = CSS; document.head.appendChild(st); }
    function centers() { return S.centers.filter(function (c) { return c.use !== false; }); }
    function cItems() { return (S.customsItems || []).filter(function (c) { return c.use !== false; }); }
    function cItem(id) { return (S.customsItems || []).filter(function (c) { return c.id === id; })[0]; }
    function cName(c) { return '[' + (c.listOk ? '목록통관' : '일반통관') + '] ' + c.cat + '> ' + c.name; }
    function say(el, msg) { if (el && el.closest && el.closest('.f')) UI.fieldError(el, msg); else if (el && el.setAttribute) { el.setAttribute('aria-invalid', 'true'); var clr = function () { el.removeAttribute('aria-invalid'); document.removeEventListener('change', clr, true); }; document.addEventListener('change', clr, true); }   // 12/16: 칸 묶음(.f) 밖의 고르기 칸(운송방식 등)도 어느 칸인지 표시
      UI.toast(msg); if (el && el.focus) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } return false; }

    /* ---------- 이어 쓰기·고치기 ---------- */
    var editId = UI.qs('id') || '', src = editId ? PW.order(editId) : null;
    /* 주문복사: ?copy=주문번호 (또는 sessionStorage pw_apply_copy). 내 주문일 때만 내용을 새 신청서에 채움 */
    var cp = null;
    if (!editId) {
      var cpId = UI.qs('copy') || '';
      try { cpId = cpId || sessionStorage.getItem('pw_apply_copy') || ''; sessionStorage.removeItem('pw_apply_copy'); } catch (e) { /* 저장소를 못 쓰면 주소 값만 씀 */ }
      var co = cpId ? PW.order(cpId) : null;
      if (co && co.memberId === me.id && (co.type === 'buy' || co.type === 'delivery')) {
        if ((co.type === 'buy') !== buy) { location.replace((co.type === 'buy' ? 'buy.html' : 'apply.html') + '?copy=' + encodeURIComponent(co.id)); return; }
        cp = JSON.parse(JSON.stringify(co));
        cp.items = (cp.items || []).slice(0, MAX_ITEMS).map(function (it) {
          ['state', 'arrivedAt', 'inWeight', 'cod', 'rack', 'stockOrderId', 'stockIdx', 'stockNo', 'stockRemain', 'stockShort', 'srcTracking', 'tracking', 'trackingLater', 'carrier', 'subTrackings', 'arrivedSubs', 'subWeight', 'subCod', 'log', 'memo', 'adminMemo',
            'errReason', 'errMemo', 'errPhotos', 'errResolved', 'photos', 'boxNo', 'boxId', 'proNo', 'prevProNo', 'srcOrderId', 'returnOrderId', 'nodataId', 'ndTrk', 'ndNew', 'splitFrom', 'remain', 'inAt'].forEach(function (k) { delete it[k]; });
          return it;
        });
        if (cp.dest) ['bookingNo', 'bookingDate', 'docsInside', 'docsAttach', 'work'].forEach(function (k) { delete cp.dest[k]; });   // 입고 예약·문서는 주문마다 새로
        try { history.replaceState(null, '', page); } catch (e) { /* 주소 정리 실패는 무시 */ }
      }
    }
    function lockMsg(title, text, btns) { root.innerHTML = '<div class="panel"><div class="empty"><b>' + title + '</b>' + text + '<br>' + btns + '</div></div>'; }
    if (editId && (!src || src.memberId !== me.id || (buy ? src.type !== 'buy' : src.type === 'buy'))) {
      lockMsg('신청서를 찾지 못했습니다', '주문번호를 다시 확인하거나 새 신청서를 써 주십시오.', '<a class="btn btn--sm" href="' + page + '">새 신청서 쓰기</a>'); return;
    }
    var perm = src ? PW.canCustomerEdit(src) : { items: true, receiver: true, waitItemsOnly: false };
    if (src && !perm.items && !perm.receiver) {
      lockMsg(esc(src.id) + ' 신청서는 ' + esc(UI.stName(src.status, src)) + ' 상태입니다', '이 단계에서는 신청서를 고칠 수 없습니다. 1:1 문의로 알려 주십시오.',
        '<a class="btn btn--sm" href="order.html?id=' + encodeURIComponent(src.id) + '">신청서 보기</a>'); return;
    }
    var isTemp = !src || src.status === 'TEMP';          // 접수대기(임시 저장) 단계: 전부 고칠 수 있음
    var headLock = !!src && !(PW.canEdit ? PW.canEdit(src, 'center', 'member').ok : src.status === 'TEMP');   // 센터·운송방식은 접수대기(임시저장)에서만 바꿈

    /* ---------- 처음 값 ---------- */
    function splitAddr(a) { a = String(a || ''); var k = a.lastIndexOf(', '); return k > 0 ? [a.slice(0, k), a.slice(k + 2)] : [a, '']; }
    var r0 = (src || cp) ? (src || cp).receiver || {} : { kind: me.kind, memo: '' };   /* 새 신청서는 받는 사람 칸을 비워 둠 — 「내 주소」를 눌러야 가입 때 저장한 내 정보가 들어감(12/19 대표 지시) */
    var centerId = (src || cp) ? (src || cp).centerId : centers()[0].id;
    var methodId = (src || cp) ? (src || cp).methodId : '';
    var dest = (src || cp) && (src || cp).dest ? JSON.parse(JSON.stringify((src || cp).dest)) : { type: 'HOME' }, mine = false;   /* 직접 입력이 기본. mine: 「내 주소」를 고른 상태(받을 곳 종류는 HOME 그대로) */
    var kind = r0.kind === 'biz' ? 'biz' : 'person';
    var noByKind = { person: r0.pccc || '', biz: r0.bizNo || '' };
    var ctmsChk = !!r0.pcccChecked, busy = false, uidSeq = 0;

    /* ---------- 틀 ---------- */
    function sec(title, body, id) { return '<section class="panel"' + (id ? ' id="' + id + '"' : '') + '><h2 class="panel__title">' + title + '</h2>' + body + '</section>'; }
    root.innerHTML = '<form id="form" class="of" novalidate autocomplete="off">' +
      sec('서비스 신청 유의사항', '<div class="of-terms" tabindex="0">' + (PW.pageHtml && PW.pageHtml(buy ? 'buy-notice' : 'apply-notice') ? '<div style="margin-bottom:10px;font-weight:700">' + PW.pageHtml(buy ? 'buy-notice' : 'apply-notice') + '</div>' : '') + '<ol>' + terms(buy).map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ol></div>' +
        '<label class="check of-agree"><input type="checkbox" id="agree"' + (src ? ' checked' : '') + '><span>주의사항을 모두 숙지하였으며, 위 약관에 동의합니다.<span class="of-red">(필수)</span></span></label>') +
      '<div class="of-two">' + sec('물류센터 선택', '<div class="seg" id="centers" role="radiogroup" aria-label="물류센터 선택"></div>') +
      sec('운송방식 선택', '<div class="seg" id="methods" role="radiogroup" aria-label="운송방식 선택"></div>') + '</div>' +
      '<p class="of-star" style="margin:10px 0 14px">포스트윙에서는 합배송, 단독배송 관련 없이 하나의 신청서로 ' + (buy ? '구매신청' : '배송신청') + '이 모두 완료됩니다.</p>' +
      sec('받을 곳', '<div class="seg" id="destPick" role="radiogroup" aria-label="받을 곳"></div><div id="destFields" style="margin-top:10px"></div>') +
      sec('받는 사람 정보<button type="button" class="btn btn--sm of-bookbtn" id="btnBook"><i class="ph ph-address-book" aria-hidden="true"></i> 주소록</button>',
        '<div class="of-recv"><div class="of-col"><span class="of-lbl">받는 사람</span>' +
        '<div class="of-row2"><div class="f"><input type="text" id="r_nameKo" maxlength="40" placeholder="받는 사람(한글)" aria-label="받는 사람(한글)"></div><div class="f"><input type="text" id="r_nameEn" maxlength="40" placeholder="받는 사람(영문)" aria-label="받는 사람(영문)"></div></div>' +
        '<div class="seg" role="radiogroup" aria-label="통관구분"><label id="kindPerson"><input type="radio" name="kind" value="person"><span>개인</span></label><label><input type="radio" name="kind" value="biz"><span>사업자</span></label></div>' +
        '<div class="of-row"><div class="f of-grow"><input type="text" id="r_no" maxlength="20" aria-label="통관번호" title="개인통관고유부호 또는 사업자 번호 또는 여권번호"></div>' +
        '<button type="button" class="btn btn--sm of-gray" id="btnCtms">개인통관부호유효체크</button><span class="of-ctms" id="ctmsRes" aria-live="polite"></span></div>' +
        '<p class="of-star" id="ctmsNote" hidden></p>' +
        '<div class="f of-phone"><i class="ph ph-phone" aria-hidden="true"></i><input type="tel" id="r_phone" maxlength="20" inputmode="numeric" aria-label="휴대폰번호" title="- 빼고 입력하세요"></div></div>' +
        '<div class="of-col"><span class="of-lbl">주소</span>' +
        '<div class="of-row"><div class="f of-zip"><input type="text" id="r_zip" readonly placeholder="우편번호" aria-label="우편번호"></div><button type="button" class="btn btn--sm of-gray" id="btnZip">우편번호 검색</button></div>' +
        '<div class="f"><input type="text" id="r_addr" readonly placeholder="주소" aria-label="주소"></div>' +
        '<div class="f"><input type="text" id="r_det" maxlength="100" placeholder="상세주소" aria-label="상세주소"></div>' +
        '<p class="of-star">도로명 주소를 써주십시오. 지번 주소 기재 시 통관/세관에서 오류로 분류시켜 통관지연이 될 수 있습니다</p></div></div>' +
        '<hr class="of-hr"><div class="of-recv"><div class="of-col"><label class="of-lbl" for="r_memoSel">배송 요청사항 선택</label>' +
        '<div class="f"><select id="r_memoSel"><option value="">= 직접기재</option>' + MEMOS.map(function (m) { return '<option>' + m + '</option>'; }).join('') + '</select></div>' +
        '<p class="of-star">국내 배송기사 분께 전달하고자 하는 요청사항을 남겨주세요(예: 부재 시 휴대폰으로 연락주세요)</p></div>' +
        '<div class="of-col"><label class="of-lbl" for="r_memo">배송 요청사항 직접기재</label><div class="f"><input type="text" id="r_memo" maxlength="100"></div></div></div>', 'secRecv') +
      sec('상품정보 입력', '<div id="items"></div>') +
      sec('금액정보 입력',
        '<div class="of-sum"><div><span>총 수량</span><b id="t_qty">0</b></div><div><span>총 금액 ¥</span><b id="t_cny">0.00</b></div><div><span>총 금액 $</span><b id="t_usd">0.00</b></div></div>' +
        (buy ? '<div class="of-sum" style="margin-top:8px"><div><span>중국 내 배송비 ¥</span><b id="t_cn">0.00</b></div><div><span>결제대행 수수료' + (PW.db.settings.buyFeePromo === false ? '' : ' (오픈 특가)') + '</span><b>' + (PW.buyFeeOf ? PW.buyFeeOf(PW.me()) : 0) + '%</b></div><div><span>예상 결제 금액 ₩</span><b id="t_krw">0</b></div></div>' : '') +
        '<div class="of-sum2"><div><p class="of-star">세관에 신고되는 금액입니다 (쇼핑몰 결제 금액과 동일)</p><p class="of-star">총금액이 미화 <span data-limit></span>달러 이상인 경우, 통관수수료가 부과됩니다.</p>' +
        '<p class="of-star">목록통관이 불가한 식품, 액체, 분말은 간이통관으로 진행합니다(*세관 적발 시 책임지지 않습니다. 주의하시기 바랍니다)</p>' +
        '<p class="of-star" id="t_fxc" hidden></p></div><div class="of-ctmsbox" id="ctmsBox">목록통관</div></div>') +
      sec('부가서비스', '<dl class="of-opt" id="opts"></dl><div class="of-memo"><label class="of-lbl" for="centerMemo">물류 요청사항</label><div class="f"><input type="text" id="centerMemo" maxlength="100"></div></div>' +
        (PW.senders ? '<div class="of-memo"><label class="of-lbl" for="senderSel">운송장 발송자</label><div class="of-row"><div class="f of-grow"><select id="senderSel"></select></div><button type="button" class="btn btn--sm of-gray" id="senderMng">발송자 관리</button></div><p class="of-star">운송장 「보내는 분」에 찍을 이름입니다. 등록한 상호가 없으면 센터 기본 발송자로 나갑니다.</p></div>' : '')) +
      (buy ? '<p class="of-warn">구매견적을 신청하신 후 견적이 완료되면 수정이 불가합니다.<br>(구매견적을 완료하신 후에 부득이한 사유로 요청서 수정이 필요한 경우에는 1:1문의를 주세요)</p>'
        : isTemp ? '<p class="of-warn">접수신청 뒤에도 상품이 입고되기 전까지는 주문 신청 현황에서 상품·받는 사람을 수정할 수 있습니다. 센터·운송방식은 접수대기에서만 바꿀 수 있습니다.<br>(입고 뒤에 부득이한 사유로 요청서 수정이 필요한 경우에는 1:1문의를 주세요)</p>'
          : '<p class="of-warn">' + esc(src.id) + ' 신청서는 ' + esc(UI.stName(src.status, src)) + ' 상태입니다. ' + (perm.waitItemsOnly ? '이미 입고된 상품과 센터·운송방식은 고칠 수 없습니다.' : '상품이 입고되기 전이라 고칠 수 있습니다. 센터·운송방식은 바꿀 수 없습니다.') + '</p>') +
      '<div class="of-btns">' + (buy ? '<button type="button" class="btn" data-save="1">구매견적</button>'
        : isTemp ? '<button type="button" class="btn btn--ink" data-save="0">접수대기</button><button type="button" class="btn" data-save="1">접수신청</button>'
          : '<button type="button" class="btn" data-save="keep">수정 저장</button>') + '</div></form>';
    $$('[data-limit]', root).forEach(function (x) { x.textContent = S.customs.listLimitUsd; });

    /* ---------- 물류센터·운송방식 ---------- */
    function drawCenter() {
      var c = PW.center(centerId) || centers()[0]; centerId = c.id;
      var dis = headLock ? ' disabled' : '';
      $('#centers').innerHTML = centers().map(function (x) { return '<label><input type="radio" name="center" value="' + esc(x.id) + '"' + (x.id === centerId ? ' checked' : '') + dis + '><span>' + esc(x.name.replace(/\s*센터$/, '')) + '</span></label>'; }).join('');
      if (c.methods.indexOf(methodId) < 0) methodId = '';
      $('#methods').innerHTML = c.methods.map(function (m) { return '<label><input type="radio" name="method" value="' + esc(m) + '"' + (m === methodId ? ' checked' : '') + dis + '><span>' + esc(((PW.METHODS[m] || {}).name || m).replace(/\s+/g, '')) + '</span></label>'; }).join('');
    }

    /* ---------- 받을 곳 (포스트윙 추가 구역) ---------- */
    function drawDestPick() {
      $('#destPick').innerHTML = DEST_PICK.concat(DEST_PICK.indexOf(dest.type) < 0 && DEST[dest.type] ? [dest.type] : []).map(function (k) { return '<label><input type="radio" name="dest" value="' + k + '"' + (k === dest.type && !(mine && k === 'HOME') ? ' checked' : '') + '><span>' + DEST[k] + '</span></label>'; }).join('') +
        '<label><input type="radio" name="dest" value="MINE"' + (mine && dest.type === 'HOME' ? ' checked' : '') + '><span>내 주소</span></label>';
    }
    function drawDestFields() {
      var t = dest.type, h = '', v = function (k) { return esc(dest[k] || ''); };
      function f(cls, label, inner, req, help) { return '<div class="f ' + cls + '"><label>' + label + (req ? ' <span class="req">*</span>' : '') + '</label>' + inner + (help ? '<small>' + help + '</small>' : '') + '</div>'; }
      function txt(k, attrs) { return '<input type="text" id="d_' + k + '" data-d="' + k + '" value="' + v(k) + '" ' + (attrs || '') + '>'; }
      function cnames(list) { return (list || []).filter(function (c) { return c && (typeof c === 'string' || c.use !== false); }).map(function (c) { return typeof c === 'string' ? c : c.name; }).filter(Boolean); }
      function sel(list, ph) {
        var names = cnames(list);
        if (dest.centerName && names.indexOf(dest.centerName) < 0) names.unshift(dest.centerName);
        return '<select id="d_centerName" data-d="centerName"><option value="">= ' + ph + '</option>' + names.map(function (n) { return '<option' + (n === dest.centerName ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select>';
      }
      var date = '<input type="date" id="d_bookingDate" data-d="bookingDate" min="' + PW.today() + '" value="' + v('bookingDate') + '">';
      function file(k, label, help) { return '<div class="f f--4"><label for="d_' + k + '">' + label + '</label><input type="file" id="d_' + k + '" data-file="' + k + '" accept=".pdf,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.zip"><small data-file-name="' + k + '">' + (dest[k] ? '올린 파일: ' + v(k) : help) + '</small></div>'; }
      function chk(k, text) { return '<label class="check"><input type="checkbox" id="d_' + k + '" data-d="' + k + '"' + (dest[k] ? ' checked' : '') + '><span>' + text + '</span></label>'; }
      var memo = f('f--12', '받을 곳 메모', txt('memo', 'maxlength="100"'));
      /* 국내 배송 방식(밀크런·N배송 수거 / 택배 / 트럭·용달)과 박스 기준 안내 — 쿠팡·네이버·3PL 직출고 공통 */
      var DM = PW.DOMESTIC || {}, BL = PW.BOX_LIMIT || {};
      if (t !== 'HOME' && !DM[dest.domestic]) dest.domestic = t === '3PL' ? 'PARCEL' : 'MILKRUN';   // 기본값: 쿠팡·네이버는 밀크런·N배송 수거, 3PL 은 택배
      function lim(k) { return BL[k] ? '세 변 합 ' + BL[k].sum.toLocaleString('ko-KR') + 'mm · ' + BL[k].weight + 'kg 미만' : ''; }
      var dom = '<div class="f f--12"><span class="label">국내 배송 방식 <span class="req">*</span></span><div class="seg" id="d_domestic" role="radiogroup" aria-label="국내 배송 방식">' + Object.keys(DM).map(function (k) { return '<label><input type="radio" name="domestic" value="' + k + '"' + (dest.domestic === k ? ' checked' : '') + '><span>' + esc(DM[k]) + '</span></label>'; }).join('') + '</div>' +
        '<small id="d_boxRule">박스 기준 · 밀크런·N배송 수거 : ' + lim('MILKRUN') + ' / 택배(직접 보내기) : ' + lim('PARCEL') + ' / 트럭·용달 : 기준 없음. 기준을 넘는 박스는 방식을 바꾸거나 나눠 포장합니다.</small></div>';
      if (t === 'ROCKET') {
        h = f('f--4', '쿠팡 물류센터', sel((S.coupangCenters || []).filter(function (c) { return c.use !== false; }).map(function (c) { return c.name || c; }), '물류센터 선택'), 1) + f('f--4', '입고 예약번호', txt('bookingNo', 'maxlength="30"')) + f('f--4', '입고 예약일', date) + dom +
          file('docsInside', '동봉 문서', '상자 안에 넣을 쿠팡 입고 문서') + file('docsAttach', '부착 문서', '상자 겉에 붙일 쿠팡 입고 문서') + file('barcodeFile', '상품 바코드 라벨 파일', '입고완료 전까지 바꿀 수 있습니다') +
          '<div class="f f--12"><span class="label">센터 작업 요청</span><div class="of-row" style="gap:6px 20px">' + chk('labelReq', '박스마다 쿠팡 입고 라벨 부착') + chk('pallet', '파렛트 적재 입고') + '</div></div>' + memo;
      } else if (t === 'NAVER') {
        h = f('f--4', '네이버 물류센터', sel(S.naverCenters || [], '물류센터 선택'), 1) + f('f--4', '입고 예약일', date) + dom + memo;
      } else if (t === '3PL') {
        h = f('f--4', '창고 이름', txt('centerName', 'maxlength="60" list="of3pl"') + '<datalist id="of3pl">' + cnames(S.threePlCenters).filter(function (n) { return n.indexOf('직접 입력') < 0; }).map(function (n) { return '<option value="' + esc(n) + '">'; }).join('') + '</datalist>', 1) + f('f--4', '담당자 연락처', txt('contact', 'maxlength="30" placeholder="이름과 전화번호"'), 1) + f('f--4', '창고 주소', txt('addr', 'maxlength="200"'), 1) + dom + memo;
      }
      $('#destFields').innerHTML = h ? '<div class="form-grid">' + h + '</div>'
        : '<p class="of-star">통관이 끝나면 아래 받는 사람 주소로 택배를 보냅니다.</p>';
      $('#items').dataset.dest = t;
    }

    /* ---------- 받는 사람 ---------- */
    function setCtms(state, note) {       // '' 지움 / 'ok' / 'no', note: 결과 아래 한 줄(형식만 확인했을 때의 안내)
      ctmsChk = state === 'ok'; var r = $('#ctmsRes');
      r.className = 'of-ctms' + (state ? ' is-' + state : ''); r.textContent = state === 'ok' ? '일치' : state === 'no' ? '불일치' : '';
      $('#ctmsNote').textContent = note || ''; $('#ctmsNote').hidden = !note;
    }
    function drawKind() {
      var lcl = methodId === 'LCL';
      if (lcl && kind !== 'biz') { noByKind[kind] = $('#r_no').value; kind = 'biz'; $('#r_no').value = noByKind.biz; }
      $$('input[name=kind]').forEach(function (x) { x.checked = x.value === kind; });
      $('#kindPerson').hidden = lcl;
      var biz = kind === 'biz';
      $('#r_no').placeholder = biz ? '사업자번호' : '개인통관고유부호';
      $('#btnCtms').hidden = biz; if (biz) { $('#ctmsRes').textContent = ''; $('#ctmsNote').hidden = true; }
      syncBizAddon();
    }
    function fillReceiver(r) {
      var a = r.addr1 != null ? [r.addr1, r.addrDet || ''] : splitAddr(r.addr);
      $('#r_nameKo').value = r.nameKo || ''; $('#r_nameEn').value = r.nameEn || ''; $('#r_phone').value = String(r.phone || '').replace(/\D/g, '');
      $('#r_zip').value = r.zip || ''; $('#r_addr').value = a[0]; $('#r_det').value = a[1];
    }
    /* 「내 주소」: 가입 때 저장한 내 이름·연락처·통관번호·주소를 받는 사람 칸에 넣음. 「직접 입력」으로 돌아오면 다시 비움 */
    function fillMine() {
      noByKind.person = me.pccc || noByKind.person; noByKind.biz = me.bizNo || noByKind.biz;
      kind = methodId === 'LCL' ? 'biz' : me.kind === 'biz' ? 'biz' : 'person';
      fillReceiver({ nameKo: me.name, nameEn: me.nameEn, phone: me.phone, zip: me.zip, addr: me.addr }); $('#r_no').value = noByKind[kind] || ''; setCtms(''); drawKind();
      ['r_nameKo', 'r_nameEn', 'r_phone', 'r_zip', 'r_addr', 'r_det', 'r_no'].forEach(function (k) { UI.fieldError($('#' + k), ''); });
      if (!me.addr) UI.toast('저장된 내 주소가 없습니다. 주소를 넣어 주십시오');
    }
    function clearReceiver() { noByKind = { person: '', biz: '' }; fillReceiver({}); $('#r_no').value = ''; setCtms(''); drawKind(); }
    function setMemo(m) {
      var k = MEMOS.indexOf(m); $('#r_memoSel').value = k >= 0 ? m : ''; $('#r_memo').value = m || ''; $('#r_memo').readOnly = k >= 0;
    }
    function openZip() {
      AddrKit.openZip(function (z) { $('#r_zip').value = z.zip; $('#r_addr').value = z.addr; UI.fieldError($('#r_zip'), ''); UI.fieldError($('#r_addr'), ''); $('#r_det').focus(); });
    }
    /* 주소록(me.addrBook: {id,label,type,name,phone,zip,addr,memo}). 직접 수령이면 받는 사람 칸을, 그 밖에는 받을 곳 칸을 채움 */
    function openBook() {
      AddrKit.openBook({ onPick: function (a) { mine = !!a.self; if (mine) dest.type = 'HOME';
        if (a.self) {
          noByKind.person = me.pccc || noByKind.person; noByKind.biz = me.bizNo || noByKind.biz;
          kind = methodId === 'LCL' ? 'biz' : me.kind === 'biz' ? 'biz' : 'person';
          fillReceiver({ nameKo: me.name, nameEn: me.nameEn, phone: me.phone, zip: me.zip, addr: me.addr }); $('#r_no').value = noByKind[kind]; setCtms(''); drawKind();
        } else if (!DEST[a.type] || a.type === 'HOME') {
          /* 아름: 이름·영문·통관구분·통관번호·휴대폰·우편번호·주소·상세·영문주소 를 한 번에 채우고 사업자면 사업자통관 자동 체크 */
          dest.type = 'HOME'; var sp = a.det ? [a.addr, a.det] : splitAddr(a.addr);
          $('#r_nameKo').value = a.name || ''; $('#r_nameEn').value = a.nameEn || AddrKit.roman(a.name); $('#r_phone').value = String(a.phone || '').replace(/\D/g, ''); $('#r_zip').value = a.zip || ''; $('#r_addr').value = sp[0]; $('#r_det').value = sp[1]; if (a.memo) setMemo(a.memo);
          if (a.ctmsNo) { kind = methodId === 'LCL' || a.ctmsKind === 'biz' ? 'biz' : 'person'; noByKind[a.ctmsKind === 'biz' ? 'biz' : 'person'] = a.ctmsNo; $('#r_no').value = noByKind[kind] || ''; drawKind(); }
          setCtms(''); ['r_nameKo', 'r_nameEn', 'r_phone', 'r_zip', 'r_addr', 'r_det', 'r_no'].forEach(function (k) { UI.fieldError($('#' + k), ''); });
        } else {
          dest.type = a.type; dest.centerName = a.label || ''; dest.addr = [a.zip, AddrKit.full(a)].filter(Boolean).join(' '); dest.contact = [a.name, a.phone].filter(Boolean).join(' '); if (a.memo) dest.memo = a.memo;
        }
        drawDestPick(); drawDestFields(); recalc(); UI.toast((a.label || a.name) + ' 정보로 채웠습니다');
      } });
    }

    /* ---------- 상품 줄 ---------- */
    /* 7차: 자주 쓰는 통관품목(회원별, PW.favHs) — 고르면 그 줄의 통관품목 칸을 채움 */
    function favSelHtml() {
      var l = PW.favHs ? PW.favHs(me.id) : [];
      return '<select class="of-fav" data-fav aria-label="자주 쓰는 품목"><option value="">★ 자주 쓰는 품목' + (l.length ? ' (' + l.length + ')' : '') + '</option>' +
        l.map(function (f) { return '<option value="' + esc(f.id) + '">' + esc(f.cat + '> ' + f.name) + ' [' + esc(f.hs) + ']</option>'; }).join('') + '<option value="__mng">+ 자주 쓰는 품목 관리</option></select>';
    }
    function refreshFavs() { $$('#items [data-fav]').forEach(function (x) { x.outerHTML = favSelHtml(); }); }
    /* 7차: 운송장 발송자(회원별, PW.senders) — o.senderId. 비우면 상시 적용 → 센터 기본 */
    var senderId = src && src.senderId ? src.senderId : '';
    function drawSenders() {
      var box = $('#senderSel'); if (!box || !PW.senders) return;
      var l = PW.senders(me.id), al = l.filter(function (x) { return x.always; })[0];
      if (senderId && !l.some(function (x) { return x.id === senderId; })) senderId = '';
      box.innerHTML = '<option value="">' + (al ? '= 상시 적용 발송자 (' + esc(al.name) + ')' : '= 센터 기본 발송자') + '</option>' + l.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === senderId ? ' selected' : '') + '>' + esc(x.name + ' · ' + x.phone) + '</option>'; }).join('');
    }
    function itemEl(it) {
      it = it || {}; var n = ++uidSeq, el = document.createElement('div'); el.className = 'it'; el._base = it;
      var stock = !!it.stockOrderId, arrived = !isTemp && perm.waitItemsOnly && !!it.state && it.state !== 'WAIT', ro = stock || arrived;   // 센터도착·입고완료·부분입고·오류입고 상품은 못 고침
      el._stock = stock; el._lock = arrived;
      function cell(cls, must, inner, note) { return '<div class="f ' + cls + (must ? ' must' : '') + '">' + inner + (note ? '<small class="of-star">' + note + '</small>' : '') + '</div>'; }
      function text(k, ph, max, extra) { return '<input type="text" data-k="' + k + '" maxlength="' + max + '" placeholder="' + ph + '" aria-label="' + ph + '" value="' + esc(it[k] == null ? '' : it[k]) + '"' + (ro ? ' readonly' : '') + (extra || '') + '>'; }
      function pre(k, label, val, mode) { return '<span>' + label + '</span><input type="text" data-k="' + k + '" maxlength="12" inputmode="' + mode + '" aria-label="' + label + '" value="' + esc(val) + '"' + (arrived || (stock && k !== 'qty') ? ' readonly' : '') + '>'; }
      var cid = it.customsId || '';
      var selHtml = '<select data-k="customsId" aria-label="통관품목 선택"' + (arrived || (stock && cid) ? ' disabled' : '') + '><option value="">= 통관품목 선택</option>' + cItems().map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === cid ? ' selected' : '') + '>' + esc(cName(c)) + '</option>'; }).join('') + '</select>';
      var g = cell('c2', buy, text('shop', '쇼핑몰 사이트', 100, ' autocomplete="off" role="combobox" aria-haspopup="listbox"')) +
        (buy ? '' : cell('c2', 0, text('shopOrderNo', '주문번호 Order No.', 40)) +
          cell('c2', 1, text('tracking', '트래킹번호(Tracking No)', 40), '트래킹번호 없는 경우 "마이페이지> 주문 신청 현황"에서 입력')) +
        cell('', 0, '<input type="text" data-q maxlength="40" placeholder="통관품목 검색" aria-label="통관품목 검색"' + (ro ? ' readonly' : '') + '>') + cell('', 1, selHtml) +
        cell('c2', 1, text('nameEn', '상품명 영문', 100), '정확한 작성을 해주셔야 통관지연을 막을 수 있습니다. (특수문자, 한글 입력 금지)') +
        cell('of-pre', 1, pre('qty', '수량', it.qty == null ? 1 : it.qty, 'numeric')) + cell('of-pre', 1, pre('price', '단가(¥)', it.price == null ? 0 : it.price, 'decimal')) +
        cell('', 1, text('color', '색상', 40)) + cell('', 1, text('size', '사이즈', 40)) + cell('c2', buy, text('url', '상품URL', 500)) +
        cell('c2', 1, text('img', '이미지URL', 500)) +
        (buy ? cell('c2', 0, text('sellerMsg', '판매자에게 남길 말', 200)) + cell('of-pre c2', 0, pre('cnShip', '중국 내 배송비(¥)', it.cnShip == null ? 0 : it.cnShip, 'decimal')) : '') +
        cell('c2 only-rocket', 0, text('barcode', '쿠팡 상품 바코드', 40));
      el.innerHTML = '<div class="it__head"><span class="it__no"><b data-no></b> <span class="of-red">* 적색 테두리 필수항목</span></span>' +
        (arrived ? '<span class="chip chip--done">입고된 상품 · 고칠 수 없음</span>' : '<span class="it__btns">' + (stock || !PW.favHs ? '' : favSelHtml() + '<button type="button" class="btn btn--xs of-gray" data-act="favAdd" title="고른 통관품목을 자주 쓰는 품목에 저장"><i class="ph ph-star" aria-hidden="true"></i>품목 저장</button>') +
          '<button type="button" class="btn btn--xs of-dark" data-act="reg">등록상품 불러오기</button><button type="button" class="btn btn--xs of-dark" data-act="url">상품URL 가져오기</button>' +
          '<button type="button" class="btn btn--xs of-dark" data-act="basket">장바구니/오더내역 복사</button>' + (buy ? '' : '<button type="button" class="btn btn--xs of-dark" data-act="stock">재고불러오기</button>') +
          (stock ? '' : '<button type="button" class="btn btn--xs of-gray" data-act="copy"><i class="ph ph-copy" aria-hidden="true"></i>복사</button>') +
          '<button type="button" class="btn btn--xs of-gray" data-act="add"><i class="ph ph-plus-square" aria-hidden="true"></i>추가</button>' +
          '<button type="button" class="btn btn--xs of-gray" data-act="del"><i class="ph ph-trash" aria-hidden="true"></i>삭제</button></span>') + '</div>' +
        '<div class="it__body"><div class="it__img"><div class="it__thumb" data-thumb></div>' +
        (ro ? '' : '<button type="button" class="btn btn--xs" data-act="img">이미지 업로드</button><input type="file" data-img-file accept="image/*" hidden>') + '</div>' +
        '<div class="it__grid">' + g + '</div></div>' +
        (stock ? '<p class="of-star" style="margin-top:8px">재고 상품(' + esc(it.stockNo || it.stockOrderId) + ')입니다. 수량을 제외한 정보를 변경해도 재고신청에 있는 상품정보를 기준으로 저장됩니다.</p>' : '');
      thumb(el); return el;
    }
    function thumb(el) {
      var u = $('[data-k="img"]', el).value.trim(), t = $('[data-thumb]', el);
      t.innerHTML = /^(https?:|data:image\/)/i.test(u) ? '<img src="' + esc(u) + '" alt="" onerror="this.replaceWith(Object.assign(document.createElement(\'i\'),{className:\'ph ph-image\'}))">' : '<i class="ph ph-image" aria-hidden="true"></i>';
    }
    function num(v) { v = parseFloat(String(v).replace(/,/g, '')); return isFinite(v) ? v : 0; }
    function readItem(el) {
      var g = function (k) { var x = $('[data-k="' + k + '"]', el); return x ? x.value.trim() : ''; };
      var o = {}; Object.keys(el._base).forEach(function (k) { o[k] = el._base[k]; });
      if (el._lock) return o;
      o.shop = g('shop'); o.color = g('color'); o.size = g('size'); o.url = clean(g('url')); o.img = clean(g('img'));
      if (!buy) { o.shopOrderNo = g('shopOrderNo'); o.tracking = g('tracking'); o.trackingLater = !o.tracking; }
      else { o.shopOrderNo = o.shopOrderNo || ''; o.tracking = o.tracking || ''; o.sellerMsg = g('sellerMsg'); o.cnShip = Math.max(0, num(g('cnShip'))); }
      var c = cItem(g('customsId'));
      o.customsId = c ? c.id : ''; o.category = c ? c.cat : (g('customsId') ? o.category : ''); o.hs = c ? c.hs : ''; o.customsName = c ? c.name : ''; o.listOk = c ? !!c.listOk : true;
      var oldEn = o.nameEn || ''; o.nameEn = g('nameEn'); if (!o.name || o.name === oldEn) o.name = o.nameEn || o.name;   // 한글 상품명(장바구니·미니몰에서 온 이름)은 그대로 두고 영문명만 바꿈
      o.qty = Math.floor(num(g('qty'))); o.price = Math.round(num(g('price')) * 100) / 100;
      if (dest.type === 'ROCKET') o.barcode = g('barcode');
      o.state = o.state || 'WAIT'; return o;
    }
    /* 아름: 저장하면 상품명이 「입력한 상품명 (통관품목 영문명)」 */
    function withCtmsName(it) {
      var c = cItem(it.customsId), en = c && c.nameEn ? String(c.nameEn) : '';
      if (!en || it.stockOrderId || !it.nameEn || it.nameEn.toLowerCase() === en.toLowerCase() || it.nameEn.toLowerCase().indexOf('(' + en.toLowerCase() + ')') >= 0) return it;
      var same = !it.name || it.name === it.nameEn; it.nameEn = (it.nameEn + ' (' + en + ')').slice(0, 140); if (same) it.name = it.nameEn; return it;
    }
    function clean(u) { return String(u || '').replace(/[<>"'`]/g, ''); }
    function rows() { return $$('#items .it'); }
    function isBlank(el) { var it = readItem(el); return !el._stock && !el._lock && !it.shop && !it.nameEn && !it.customsId && !it.color && !it.size && !it.url && !it.img && !it.tracking && !(it.price > 0); }
    function addItem(it, after, quiet) {
      if (rows().length >= MAX_ITEMS) { UI.toast('등록가능한 상품 수는 최대 ' + MAX_ITEMS + '개입니다.'); return null; }
      var el = itemEl(it); if (after) after.after(el); else $('#items').appendChild(el);
      if (!quiet) recalc(); return el;
    }
    /* 팝업에서 받은 상품들을 줄로 넣음: 누른 줄이 비어 있으면 그 줄부터 채움 */
    function putRows(list, from) {
      var n = 0, last = from;
      list.forEach(function (it) {
        if (last && last === from && n === 0 && isBlank(from)) { var el = itemEl(it); from.replaceWith(el); last = el; n++; return; }
        var e2 = addItem(it, last, true); if (e2) { last = e2; n++; }
      });
      recalc(); if (n) UI.toast('상품 ' + n + '줄을 넣었습니다'); return n;
    }
    function fromReg(r) {
      var c = cItem(r.customsId) || cItems().filter(function (x) { return r.hs && x.hs === r.hs; })[0];
      return { proCode: r.code || '', shop: r.shop || '', nameEn: r.nameEn || r.name || '', name: r.name || r.nameEn || '', customsId: c ? c.id : '', category: c ? c.cat : r.category || '', hs: c ? c.hs : r.hs || '',
        brand: r.brand || '', qty: r.qty || 1, price: r.price || 0, color: r.color || '', size: r.size || '', url: r.url || '', img: r.img || '', barcode: r.barcode || '' };
    }
    function openReg(el) {
      if (window.PWRegPro && PWRegPro.pick) return PWRegPro.pick(function (list) { putRows(list.map(fromReg), el); });
      var list = me.regPros || [];
      var m = UI.modal('등록상품 불러오기', '<div class="of-pop">' + (list.length ? '<div class="of-pop__list">' + list.map(function (r, i) {
        return '<div><p><b>' + esc(r.nameEn || r.name) + '</b><br>code : ' + esc(r.code || '') + ' · ' + UI.yuan(r.price) + '</p><button type="button" class="btn btn--xs" data-reg="' + i + '">선택</button></div>';
      }).join('') + '</div>' : '<div class="empty"><b>등록해 둔 상품이 없습니다</b><a class="btn btn--sm" href="regpro.html">등록 상품 관리로 가기</a></div>') + '</div>');
      m.addEventListener('click', function (e) { var b = e.target.closest('[data-reg]'); if (b) { putRows([fromReg(list[+b.dataset.reg])], el); m.close(); } });
    }
    function openUrl(el) {
      var m = UI.modal('상품URL 가져오기', '<div class="of-pop"><div class="of-pop__top"><div class="f" style="flex:0 1 180px"><select id="pgSite" aria-label="사이트"><option>taobao.com</option><option>tmall.com</option><option>1688.com</option></select></div>' +
        '<div class="f"><input type="text" id="pgUrl" placeholder="상품URL 입력" maxlength="500"></div></div>' +
        '<p class="of-star">1688 상품URL 붙여넣기 시 주의사항</p><p class="of-star">긴 상품URL 중 "https://detail.1688.com/offer/636683533140.html" 처럼 ".html" 까지만 복사해서 붙여넣기 하십시오.</p>' +
        '<p class="of-star">긴 URL 중 웹보안에 걸리는 문자가 포함될 수 있습니다.</p><p class="of-star">시안: 실제 서비스에서는 상품명·옵션·단가를 읽어 옵니다. 지금은 쇼핑몰과 상품URL만 줄에 채웁니다.</p>' +
        '<div class="of-pop__btns"><button type="button" class="btn btn--sm" id="pgGo">상품정보 가져오기</button><button type="button" class="btn btn--line btn--sm" data-close>닫기</button></div></div>');
      $('#pgGo', m).addEventListener('click', function () {
        var site = $('#pgSite', m).value, u = clean($('#pgUrl', m).value.trim());
        if (!site) return UI.toast('사이트를 선택하십시오.');
        if (!u) { UI.toast('상품URL을 입력하십시오.'); $('#pgUrl', m).focus(); return; }
        if (site === '1688.com') u = u.split('?')[0];
        if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
        putRows([{ shop: site, url: u, qty: 1, price: 0 }], el); m.close();
      });
    }
    /* 오더내역복사: 붙여넣기 풀기는 js/regpro-pick.js 의 PWBasket (재고 신청서·주문 상세와 함께 씀) */
    function openBasket(el) { PWBasket.open(function (list) { putRows(list, el); }); }
    /* 재고불러오기: 이 센터의 재고등록(사용가능) 재고에서 수량을 골라 줄로 넣음 */
    function stockList() {
      var out = [];
      (PW.stockOrders ? PW.stockOrders(me.id) : []).forEach(function (o) {
        if (o.status !== 'STOCK_READY' || o.centerId !== centerId) return;
        o.items.forEach(function (it, idx) {
          var used = 0; rows().forEach(function (el) { if (el._stock && el._base.stockOrderId === o.id && el._base.stockIdx === idx) used += readItem(el).qty || 0; });
          var remain = (+it.remain || 0) - used; if (remain > 0) out.push({ o: o, it: it, idx: idx, remain: remain, no: ((PW.stockNo && PW.stockNo(o)) || o.id) + (o.items.length > 1 ? '-' + (idx + 1) : '') });   // 재고 목록(stock.js)·관리자와 같은 번호
        });
      });
      return out;
    }
    function openStock(el) {
      var all = stockList(), qty = {}, spg = 1, SPER = 6;
      var m = UI.modal('재고상품 목록', '<div class="of-pop"><div class="of-pop__top"><div class="f"><input type="text" id="skNo" placeholder="재고번호"></div><div class="f"><input type="text" id="skNm" placeholder="상품명"></div><button type="button" class="btn btn--sm" id="skGo">검색 <i class="ph ph-magnifying-glass" aria-hidden="true"></i></button></div><div id="skList"></div>' +
        '<div class="of-pop__btns">' + (all.length ? '<button type="button" class="btn btn--sm" id="skOk">선택</button>' : '') + '<button type="button" class="btn btn--ink btn--sm" data-close>닫기</button></div></div>');
      $('.modal__box', m).style.width = 'min(960px,100%)';
      function draw() {
        var a = $('#skNo', m).value.trim().toLowerCase(), b = $('#skNm', m).value.trim().toLowerCase();
        var list = all.filter(function (s) { return (!a || s.no.toLowerCase().indexOf(a) >= 0) && (!b || ((s.it.name || '') + ' ' + (s.it.nameEn || '')).toLowerCase().indexOf(b) >= 0); });
        $('#skList', m).innerHTML = !all.length ? '<div class="empty"><b>사용 가능한 재고가 없습니다</b>' + esc((PW.center(centerId) || {}).name || '') + '에 재고등록(사용가능) 상태인 재고가 있어야 불러올 수 있습니다.<br><a class="btn btn--sm" href="stock.html">재고 신청으로 가기</a></div>'
          : !list.length ? '<div class="empty"><b>검색 결과가 없습니다</b></div>'
            : '<div class="of-stk">' + list.slice((spg - 1) * SPER, spg * SPER).map(function (s) {
              var k = all.indexOf(s);
              return '<div data-s="' + k + '"><div class="of-stk__top"><span class="of-stk__img">' + (s.it.img ? '<img src="' + esc(s.it.img) + '" alt="">' : '<i class="ph ph-image" aria-hidden="true"></i>') + '</span><div style="flex:1;min-width:0"><p class="of-stk__no">재고번호 : ' + esc(s.no) + '</p>' +
                '<p class="of-stk__pr">' + UI.yuan(s.it.price) + ' * <b>' + s.remain + '</b></p><p class="of-stk__nm">' + esc(s.it.name || '') + ' (' + esc(s.it.nameEn || '') + ')<br>' + esc(s.it.color || '') + ' / ' + esc(s.it.size || '') + '</p></div></div>' +
                '<div class="of-stk__q"><button type="button" class="btn btn--line btn--xs" data-sq="-1" aria-label="수량 줄이기">-</button><input type="number" min="0" max="' + s.remain + '" value="' + (qty[k] || 0) + '" aria-label="수량"><button type="button" class="btn btn--line btn--xs" data-sq="1" aria-label="수량 늘리기">+</button></div></div>';
            }).join('') + '</div>' + (list.length > SPER ? '<div class="ak-pg">' + Array.apply(null, Array(Math.ceil(list.length / SPER))).map(function (_, i) { return '<button type="button" data-spg="' + (i + 1) + '"' + (i + 1 === spg ? ' aria-current="page"' : '') + '>' + (i + 1) + '</button>'; }).join('') + '</div>' : '');
      }
      function setQ(card, v) { var k = +card.dataset.s; v = Math.max(0, Math.min(all[k].remain, Math.floor(+v || 0))); qty[k] = v; $('input', card).value = v; }
      m.addEventListener('click', function (e) {
        if (e.target.closest('#skGo')) { spg = 1; return draw(); }
        var pgb = e.target.closest('[data-spg]'); if (pgb) { spg = +pgb.dataset.spg; return draw(); }
        var q = e.target.closest('[data-sq]'); if (q) { var c = q.closest('[data-s]'); return setQ(c, (qty[+c.dataset.s] || 0) + (+q.dataset.sq)); }
        if (e.target.closest('#skOk')) {
          var pick = all.filter(function (s, k) { return qty[k] > 0; });
          if (!pick.length) return UI.toast('수량을 입력하십시오.');
          if (!window.confirm('입력한 재고 수량만큼 추가하시겠습니까?')) return;
          putRows(pick.map(function (s) {
            var it = s.it, c = cItems().filter(function (x) { return (it.customsId && x.id === it.customsId) || (it.hs && x.hs === it.hs) || (it.customsName && x.cat === it.category && x.name === it.customsName); })[0];
            return { stockOrderId: s.o.id, stockIdx: s.idx, stockNo: s.no, stockRemain: +it.remain || 0, shop: it.shop || '', shopOrderNo: it.shopOrderNo || '', tracking: '', srcTracking: it.tracking || '',
              name: it.name || it.nameEn || '', nameEn: it.nameEn || it.name || '', customsId: c ? c.id : '', category: c ? c.cat : it.category || '', hs: c ? c.hs : it.hs || '',
              brand: it.brand || '', qty: qty[all.indexOf(s)], price: it.price || 0, color: it.color || '', size: it.size || '', url: it.url || '', img: it.img || '', barcode: it.barcode || '' };
          }), el); m.close();
        }
      });
      m.addEventListener('change', function (e) { var c = e.target.closest('[data-s]'); if (c && e.target.type === 'number') setQ(c, e.target.value); });
      m.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.target.id === 'skNo' || e.target.id === 'skNm')) { e.preventDefault(); spg = 1; draw(); } });
      draw();
    }
    function uploadImg(el, file) {
      if (!file) return;
      if (!/^image\//.test(file.type)) return UI.toast('그림 파일만 올릴 수 있습니다.');
      var rd = new FileReader();
      rd.onload = function () {
        var im = new Image();
        im.onload = function () {       // 저장소가 작아 240px 로 줄여 담음
          var k = Math.min(1, 240 / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
          cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
          var inp = $('[data-k="img"]', el); inp.value = cv.toDataURL('image/jpeg', 0.8); UI.fieldError(inp, ''); thumb(el); UI.toast('이미지를 올렸습니다');
        };
        im.onerror = function () { UI.toast('그림을 읽지 못했습니다. 다른 파일로 올려 주십시오.'); };
        im.src = rd.result;
      };
      rd.readAsDataURL(file);
    }

    /* ---------- 부가서비스 ---------- */
    function addonList() { return S.addons.filter(function (a) { return a.use !== false && (a.pick || a.auto === 'biz'); }); }
    function groupOf(a) { if (a.group) return a.group; var g = ADDON_GROUPS.filter(function (x) { return x[1].indexOf(a.code) >= 0; })[0]; return g ? g[0] : '기타옵션'; }
    /* 포장옵션: 뽁뽁이·포장보완 요청·묶음배송만 펼쳐 두고, 포장재는 품목별로 묶어 접어 둠 */
    var PACK_KIND = [['에어캡', /에어캡/], ['모서리 보호', /코너|모서리/], ['발포지·노끈', /발포지|노끈/], ['OPP', /^opp/i], ['폴리백·마대', /폴리백|마대/], ['박스', /박스포장/]];
    var PACK_STRIP = [[/\s*에어캡/], [/\s*보호대/, /^모서리/], [], [/^opp/i], [/포장/], [/^박스포장/]];
    function packKind(a) { for (var i = 0; i < PACK_KIND.length; i++) if (PACK_KIND[i][1].test(a.name)) return i; return PACK_KIND.length; }
    function unitOf(desc) {
      var unit = '', text = String(desc || '').split('\n').map(function (l) {
        if (/M당/.test(l)) unit = 'M'; else if (/개당/.test(l)) unit = unit || '개';
        return l.replace(/^\s*\*\s*/, '').replace(/\s*이며\s*M당\s*금액입니다\.?/, '').replace(/M당\s*금액입니다\.?/, '').replace(/개당\s*비용입니다\.?/, '').replace(/^\((.*)\)$/, '$1').trim();
      }).filter(Boolean).join('\n');
      return { unit: unit, text: text };
    }
    function packHtml(list, item) {
      /* 늘 펼쳐 두는 줄: 뽁뽁이(기본 포장재) + 포장보완·묶음배송. 뽁뽁이는 단위를 설명 앞에 붙임 */
      var HEAD = /뽁뽁이|포장\s*보완|묶음배송/;
      var head = list.filter(function (a) { return HEAD.test(a.name); }), rest = list.filter(function (a) { return !HEAD.test(a.name); });
      /* 첫 줄 뽁뽁이(소·중·대), 둘째 줄 묶음배송·포장보완 — 한 줄 3칸 */
      var SZ = { '소': 1, '중': 2, '대': 3 }, sz = function (a) { var m = a.name.match(/\((소|중|대)\)/); return m ? SZ[m[1]] : 9; };
      var bub = head.filter(function (a) { return /뽁뽁이/.test(a.name); }).sort(function (x, y) { return sz(x) - sz(y); });
      var etc = head.filter(function (a) { return !/뽁뽁이/.test(a.name); }).sort(function (x, y) { return (/묶음/.test(y.name) ? 1 : 0) - (/묶음/.test(x.name) ? 1 : 0); });
      var html = '<div class="of-packg of-packg3">' + bub.map(function (a) {
        var u = unitOf(a.desc);
        return item(Object.assign({}, a, { desc: (u.unit ? (u.unit === 'M' ? 'M당 비용' : '개당 비용') + (u.text ? ' · ' : '') : '') + u.text, _u: u.unit }), false);
      }).join('') + '</div><div class="of-packg of-packg3">' + etc.map(function (a) { return item(a, false); }).join('') + '</div>';
      html += '<div class="of-packbar"><button type="button" class="btn btn--xs" id="packMore" aria-expanded="false"></button><span id="packSel"></span></div>';
      var groups = {};
      rest.forEach(function (a) { var k = packKind(a); (groups[k] = groups[k] || []).push(a); });
      Object.keys(groups).sort(function (x, y) { return x - y; }).forEach(function (k) {
        /* 'M당 금액입니다'·'개당비용입니다'는 품목 제목 옆에 한 번만, 칸마다 되풀이하지 않음 */
        var units = {}, list = groups[k].map(function (a) { var u = unitOf(a.desc); if (u.unit) units[u.unit] = 1; return Object.assign({}, a, { desc: u.text, _u: u.unit }); });
        var one = k < PACK_KIND.length && Object.keys(units).length === 1 ? Object.keys(units)[0] : '';
        if (!one) list = groups[k];
        list = list.map(function (a) { var n = a.name; (PACK_STRIP[k] || []).forEach(function (r) { n = n.replace(r, ''); }); n = n.trim(); return n && n !== a.name ? Object.assign({}, a, { name: n }) : a; });
        /* 왼쪽에 묶음 이름·단위, 오른쪽에 칸 */
        html += '<div class="of-packrow of-more" hidden><div class="of-packcat"><b>' + esc(k < PACK_KIND.length ? PACK_KIND[k][0] : '파렛트·기타') + '</b>' + (one ? '<small>' + (one === 'M' ? 'M당 비용' : '개당 비용') + '</small>' : '') + '</div><div class="of-packg">' + list.map(function (a) { return item(a, false); }).join('') + '</div></div>';
      });
      return html;
    }
    /* 통째로 접어 두는 묶음(가구옵션): [○○ 더 보기 (n종)] 단추 + 고른 것 이름 */
    var FOLD = ['가구옵션', '로켓그로스작업'], FOLD_NAME = { '로켓그로스작업': '로켓 작업' };   // 단추에 쓰는 이름
    function foldHtml(g, inner) {
      return '<div class="of-packbar of-foldbar" data-fold="' + esc(g) + '"><button type="button" class="btn btn--xs" data-foldbtn="' + esc(g) + '" aria-expanded="false"></button><span data-foldsel></span></div><div class="of-fold" data-foldbox="' + esc(g) + '" hidden>' + inner + '</div>';
    }
    function foldSync(open) {
      $$('[data-fold]').forEach(function (bar) {
        var g = bar.dataset.fold, box = $('[data-foldbox="' + g + '"]'), b = $('button', bar), ads = $$('.of-ad', box);
        if (open != null && open[g] != null) box.hidden = !open[g];
        b.setAttribute('aria-expanded', String(!box.hidden));
        var gn = FOLD_NAME[g] || g; b.textContent = box.hidden ? gn + ' 더 보기 (' + ads.length + '종) ▼' : gn + ' 접기 ▲';
        var on = ads.filter(function (x) { return x.querySelector('[data-addon]').checked; }).map(function (x) { return (PW.addon(x.querySelector('[data-addon]').dataset.addon) || {}).name || ''; });
        $('[data-foldsel]', bar).innerHTML = on.length ? '선택한 ' + esc(FOLD_NAME[g] || g) + ': <b>' + esc(on.join(', ')) + '</b>' : '';
      });
    }
    function packMore(open) {
      var b = $('#packMore'); if (!b) return;
      var rest = $$('.of-more'), ads = $$('.of-packrow .of-ad');
      if (open != null) { rest.forEach(function (x) { x.hidden = !open; }); b.setAttribute('aria-expanded', String(!!open)); b.textContent = open ? '포장재 접기 ▲' : '포장재 더 보기 (' + ads.length + '종) ▼'; }
      var on = ads.filter(function (x) { return x.querySelector('[data-addon]').checked; }).map(function (x) { return (PW.addon(x.querySelector('[data-addon]').dataset.addon) || {}).name || ''; });
      $('#packSel').innerHTML = on.length ? '선택한 포장재: <b>' + esc(on.join(', ')) + '</b>' : '선택한 포장재 없음';
    }
    function drawAddons() {
      var on = {}; (((src || cp) && (src || cp).addons) || []).forEach(function (a) { on[a.code] = a.qty || 1; });
      var auto = (src || cp) ? !!(src || cp).autoPay : false, names = (PW.ADDON_GROUPS || []).concat(ADDON_GROUPS.map(function (g) { return g[0]; })).filter(function (g, i, l) { return l.indexOf(g) === i; }), by = {}, fresh = !(src || cp);
      addonList().forEach(function (a) { var g = groupOf(a); if (names.indexOf(g) < 0) names.push(g); (by[g] = by[g] || []).push(a); });
      /* 가구옵션은 포장옵션 바로 밑 */
      if (names.indexOf('가구옵션') >= 0 && names.indexOf('포장옵션') >= 0) { names.splice(names.indexOf('가구옵션'), 1); names.splice(names.indexOf('포장옵션') + 1, 0, '가구옵션'); }
      $('#opts').innerHTML = '<dt>예치금 결제</dt><dd><div class="seg" role="radiogroup" aria-label="예치금 결제" style="grid-column:1 / -1"><label><input type="radio" name="autoPay" value="1"' + (auto ? ' checked' : '') + '><span>자동결제</span></label>' +
        '<label><input type="radio" name="autoPay" value="0"' + (auto ? '' : ' checked') + '><span>수동결제</span></label></div></dd>' +
        names.filter(function (g) { return by[g]; }).map(function (g) {
          return '<dt>' + esc(g) + (g === '포장옵션' ? '<small class="of-optnote">난이도에 따라 비용이 달라질 수 있습니다. 실사 확인 후 포장보완이 더 필요하면 추가 요청할 수 있습니다.</small><button type="button" class="btn btn--xs" id="packGuide">포장옵션 그림보기</button>' : '') + '</dt><dd>' + (g === '포장옵션' && by[g].length > 4 ? packHtml(by[g], function (a, more) { return adHtml(a, g, more); }) : FOLD.indexOf(g) >= 0 ? foldHtml(g, by[g].map(function (a) { return adHtml(a, g, false); }).join('')) : by[g].map(function (a) { return adHtml(a, g, false); }).join('')) + '</dd>';
        }).join('');
      function adHtml(a, g, more) {
            var c = on[a.code] != null || (fresh && a.def);
            return '<div class="of-ad' + (more ? ' of-more' : '') + '"' + (more ? ' hidden' : '') + '><label><input type="checkbox" data-addon="' + esc(a.code) + '" data-group="' + esc(g) + '"' + (c ? ' checked' : '') + '><span>' + esc(a.name.replace(/\s+통관$/, '통관')) + ' <span class="of-red">(₩' + Number(a.price).toLocaleString('ko-KR') + ')</span></span>' +
              (a.perQty ? '<input type="number" class="of-ad__qty" data-addon-qty="' + esc(a.code) + '" min="1" step="1" value="' + esc(on[a.code] || 1) + '" aria-label="' + esc(a.name) + ' 수량"' + (c ? '' : ' hidden') + '><span class="of-ad__unit">' + ((a._u ? a._u === 'M' : /M당|1M|미터/i.test(a.desc || '')) ? 'M' : '개') + '</span>' : '') + '</label>' +
              (a.desc ? '<small style="white-space:pre-line">' + esc(a.desc) + '</small>' : '') + '</div>';
      }
      packMore(false); foldSync({});
      $$('[data-foldbtn]').forEach(function (b) { b.onclick = function () { var o = {}; o[b.dataset.foldbtn] = b.getAttribute('aria-expanded') !== 'true'; foldSync(o); }; });
      if ($('#packMore')) $('#packMore').onclick = function () { packMore(this.getAttribute('aria-expanded') !== 'true'); };
      var pg = $('#packGuide');
      if (pg) pg.onclick = function () {
        var rows = addonList().filter(function (a) { return groupOf(a) === '포장옵션'; });
        UI.modal('포장옵션 안내', '<div class="tablewrap"><table class="table"><thead><tr><th>포장옵션</th><th>규격 · 설명</th><th>요금</th></tr></thead><tbody>' + rows.map(function (a) {
          return '<tr><td><b>' + esc(a.name) + '</b></td><td style="white-space:pre-line;text-align:left">' + esc(a.desc || '') + '</td><td style="white-space:nowrap">₩' + Number(a.price).toLocaleString('ko-KR') + (a.perQty ? ' × 수량' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>');
      };
    }
    /* 위해·광저우 센터 + 받을 곳 직접 입력(해외 직구 판매자): 새 신청서의 기본 선택을 자동결제·기본검수·목록통관으로.
       고객이 부가서비스·결제 방식을 한 번이라도 손대면 더 바꾸지 않음. 조건에서 벗어나면 원래 기본값으로 되돌림 */
    var optTouched = false, whOn = false;
    function whDefaults() {
      if (src || cp || optTouched) return;
      var c = PW.center(centerId) || {}, want = /위해|광저우/.test(c.name || '') && dest.type === 'HOME';
      if (!want) { if (whOn) { whOn = false; drawAddons(); syncBizAddon(); } return; }
      whOn = true;
      var ap = $('input[name=autoPay][value="1"]'); if (ap) ap.checked = true;
      var key = function (n) { return String(n || '').replace(/\s+/g, ''); };
      ['기본검수', '목록통관'].forEach(function (nm) {
        if (nm === '목록통관' && kind === 'biz') return;
        var a = addonList().filter(function (x) { return key(x.name) === nm; })[0]; if (!a) return;
        var el = $('[data-addon="' + a.code + '"]'); if (!el || el.checked) return;
        el.checked = true; exclude(el); var q = $('[data-addon-qty="' + a.code + '"]'); if (q) q.hidden = false;
      });
      recalc();
    }
    /* 통관구분이 사업자면 사업자통관을 켜고, 개인이면 끔 */
    /* 금액정보의 통관 표시(아름·네오티와 같게): 통관옵션 체크와 무관하게 금액(달러 한도)·품목으로 목록/일반, 사업자 통관구분이면 사업자통관 */
    function ctmsBadge(t) {
      var b = $('#ctmsBox'); if (!b) return; t = t || totals();
      var biz = kind === 'biz';
      b.textContent = biz ? '사업자통관' : t.list ? '목록통관' : '일반통관'; b.className = 'of-ctmsbox' + (biz || !t.list ? ' is-gen' : '');
    }
    function syncBizAddon() {
      addonList().forEach(function (a) { if (a.auto !== 'biz') return; var c = $('[data-addon="' + a.code + '"]'); if (!c) return; var was = c.checked; c.checked = kind === 'biz'; if (c.checked && !was) exclude(c); });
      ctmsBadge();
    }
    /* 같이 못 켜는 것: 설정의 not 목록 + 통관옵션끼리는 하나만 */
    /* 검수 단계(무검수·기본/일반검수·정밀검수)는 하나만: 정밀검수를 누르면 기본검수가 풀림 */
    function insp(el) { var a = PW.addon(el.dataset.addon) || {}; return el.dataset.group === '검수옵션' && /무검수|기본검수|일반검수|정밀검수/.test(a.name || ''); }
    function exclude(t) {
      var a = PW.addon(t.dataset.addon) || {}, not = a.not || [];
      $$('[data-addon]').forEach(function (c) {
        if (c === t || !c.checked) return;
        if (not.indexOf(c.dataset.addon) >= 0 || (t.dataset.group === '통관옵션' && c.dataset.group === '통관옵션') || (insp(t) && insp(c))) { c.checked = false; var q = $('[data-addon-qty="' + c.dataset.addon + '"]'); if (q) q.hidden = true; }
      });
    }
    function readAddons() {
      return $$('[data-addon]:checked').map(function (c) {
        var q = $('[data-addon-qty="' + c.dataset.addon + '"]'), o = { code: c.dataset.addon };
        if (q) o.qty = Math.max(1, parseInt(q.value, 10) || 1);
        return o;
      });
    }

    /* ---------- 금액정보 ---------- */
    function totals() {
      var qty = 0, cny = 0, cn = 0, gen = 0;
      rows().forEach(function (el) { var it = readItem(el); qty += it.qty || 0; cny += (it.qty || 0) * (it.price || 0); cn += it.cnShip || 0; if (it.customsId && it.listOk === false) gen++; });
      cny = Math.round(cny * 100) / 100;
      /* 세관 신고 금액: 관세청 고시환율(설정 > 관세청고시환율)이 위안·달러 둘 다 있으면 그 값으로 달러 환산, 없으면 설정의 위안/달러 값 */
      var fc = PW.fxCustomsNow ? PW.fxCustomsNow('CNY') : 0, fu = PW.fxCustomsNow ? PW.fxCustomsNow('USD') : 0;
      var rate = fc > 0 && fu > 0 ? fu / fc : +S.customs.usdCny || 0, usd = rate > 0 ? Math.round(cny / rate * 100) / 100 : cny, limit = +S.customs.listLimitUsd || 0;
      return { qty: qty, cny: cny, cn: cn, usd: usd, list: !(limit > 0) || (gen === 0 && !(usd > limit)), krw: Math.round((cny + cn) * S.fx.CNY), fxCustoms: fc, usdCny: Math.round(rate * 10000) / 10000, customsKrw: fc > 0 ? Math.round(cny * fc) : 0 };
    }
    function recalc() {
      rows().forEach(function (el, i) { $('[data-no]', el).textContent = '상품 ' + (i + 1); });
      var t = totals();
      $('#t_qty').textContent = t.qty.toLocaleString('ko-KR'); $('#t_cny').textContent = t.cny.toFixed(2); $('#t_usd').textContent = t.usd.toFixed(2);
      if (buy) { $('#t_cn').textContent = t.cn.toFixed(2); $('#t_krw').textContent = t.krw.toLocaleString('ko-KR'); }
      var b = $('#ctmsBox'); ctmsBadge(t);
      var fx = $('#t_fxc'); fx.hidden = !(t.fxCustoms > 0);
      if (t.fxCustoms > 0) fx.textContent = '관부가세 계산 기준(관세청 고시환율 ¥1 = ' + t.fxCustoms + '원) : ₩' + t.customsKrw.toLocaleString('ko-KR');
      airWarn();
    }
    /* 항공 반입금지 통관품목: 운송방식이 항공이면 그 상품 줄에 경고 */
    function airBan(id) { var c = cItem(id); return !!(c && c.airBan); }
    function airWarn() {
      rows().forEach(function (el) {
        var sel = $('[data-k="customsId"]', el), w = $('[data-air]', el), bad = methodId === 'AIR' && sel && airBan(sel.value);
        if (bad && !w) el.insertAdjacentHTML('beforeend', '<p class="note note--err" data-air style="margin-top:8px"><i class="ph ph-warning" aria-hidden="true"></i><span>항공으로 보낼 수 없는 통관품목입니다. 운송방식을 해운으로 바꾸거나 이 상품을 빼 주십시오.</span></p>');
        else if (!bad && w) w.remove();
      });
    }

    /* ---------- 모으기·검사 ---------- */
    function collect() {
      var no = $('#r_no').value.trim(); noByKind[kind] = no;
      var d = { type: dest.type };
      if (dest.type !== 'HOME') { d.centerName = (dest.centerName || '').trim(); d.memo = (dest.memo || '').trim(); d.domestic = dest.domestic || ''; }
      if (dest.type === 'ROCKET' || dest.type === 'NAVER') d.bookingDate = dest.bookingDate || '';
      if (dest.type === 'ROCKET') {
        d.bookingNo = (dest.bookingNo || '').trim(); d.docsInside = dest.docsInside || ''; d.docsAttach = dest.docsAttach || '';
        d.barcodeFile = dest.barcodeFile || ''; d.labelReq = !!dest.labelReq; d.pallet = !!dest.pallet;
      }
      if (dest.type === '3PL') { d.addr = (dest.addr || '').trim(); d.contact = (dest.contact || '').trim(); }
      var a1 = $('#r_addr').value.trim().replace(/@/g, 'ⓐ'), det = $('#r_det').value.trim().replace(/@/g, 'ⓐ'), t = totals();
      return {
        type: buy ? 'buy' : 'delivery', memberId: me.id, centerId: centerId, methodId: methodId,
        receiver: { kind: kind, nameKo: $('#r_nameKo').value.trim(), nameEn: $('#r_nameEn').value.trim(), phone: $('#r_phone').value.replace(/\s/g, ''),
          pccc: kind === 'person' ? no.toUpperCase() : '', bizNo: kind === 'biz' ? no : '', pcccChecked: kind === 'person' && ctmsChk,
          zip: $('#r_zip').value.trim(), addr: [a1, det].filter(Boolean).join(', '), addr1: a1, addrDet: det, addrEn: [AddrKit.enAddr(det), AddrKit.enAddr(a1)].filter(Boolean).join(', '), addrDetEn: AddrKit.enAddr(det), memo: $('#r_memo').value.trim() },
        items: rows().map(readItem), addons: readAddons(), centerMemo: $('#centerMemo').value.trim(),
        autoPay: ($('input[name=autoPay]:checked') || {}).value === '1', dest: d,
        customs: { list: t.list, totalQty: t.qty, totalCny: t.cny, totalUsd: t.usd, usdCny: t.usdCny, limitUsd: S.customs.listLimitUsd, fxCustoms: t.fxCustoms, totalKrw: t.customsKrw }
      };
    }
    function clearErrors() { $$('#form [aria-invalid="true"]').forEach(function (x) { UI.fieldError(x, ''); }); }
    /* 위에서 아래로 차례대로 보고 첫 번째 틀린 칸에서 멈춤(참고 신청서와 같은 순서·문구). 통과하면 true */
    function validate(d) {
      clearErrors();
      if (!$('#agree').checked) return say($('#agree'), '서비스 신청 유의사항 약관에 동의하셔야 합니다.');
      if (!PW.center(d.centerId)) return say($('input[name=center]'), '배송센터를 선택하십시오.');
      if (!d.methodId) return say($('input[name=method]'), '운송방식을 선택하십시오.');
      var t = d.dest.type;
      if (t !== 'HOME' && !d.dest.centerName) return say($('#d_centerName'), t === '3PL' ? '창고 이름을 입력하십시오.' : '입고할 물류센터를 선택하십시오.');
      if ((t === 'ROCKET' || t === 'NAVER') && d.dest.bookingDate && d.dest.bookingDate < PW.today()) return say($('#d_bookingDate'), '입고 예약일이 지났습니다. 오늘 이후 날짜로 선택하십시오.');
      if (t === '3PL' && !d.dest.contact) return say($('#d_contact'), '창고 담당자 연락처를 입력하십시오.');
      if (t === '3PL' && !d.dest.addr) return say($('#d_addr'), '창고 주소를 입력하십시오.');
      var r = d.receiver, biz = r.kind === 'biz';
      if (!r.nameKo) return say($('#r_nameKo'), '이름(한글)을 입력하십시오.');
      if (!r.nameEn) return say($('#r_nameEn'), '이름(영문)을 입력하십시오.');
      if (!$('input[name=kind]:checked')) return say($('input[name=kind]'), '통관구분을 선택하십시오.');
      if (!(biz ? r.bizNo : r.pccc)) return say($('#r_no'), (biz ? '사업자번호' : '개인통관고유부호') + '를 입력하십시오.');
      if (!biz && !ctmsChk) return say($('#btnCtms'), '통관부호 유효체크 버튼을 눌러 검증을 해주세요.');
      if (r.phone.replace(/\D/g, '').length < 9 || r.phone.length > 20) return say($('#r_phone'), '휴대폰번호를 입력하십시오.');   // 회원가입과 같은 기준(숫자 9자 이상)
      if (!r.zip || !r.addr1) return say($('#btnZip'), '우편번호 검색을 이용하여 주소를 선택하십시오.');
      if (!r.addrDet) return say($('#r_det'), '상세주소를 입력하십시오.');
      if (r.addrDet.length > 100 || (r.addrDetEn || '').length > 100) return say($('#r_det'), '상세주소가 너무 깁니다. 중복된 내용이 없는지 확인바랍니다. 지번 주소가 있다면 삭제해주십시오.');
      var list = rows(), seen = {};
      for (var i = 0; i < list.length; i++) {
        var el = list[i], it = d.items[i]; if (el._lock) continue;
        var q = function (k) { return $('[data-k="' + k + '"]', el); };
        if (el._stock) {      // 재고에서 불러온 줄: 상품정보는 재고신청 값 그대로(읽기 전용)이므로 통관품목·수량·남은 재고만 검사
          if (!it.customsId) return say(q('customsId'), '통관품목을 선택하십시오.');
          if (!(it.qty >= 1)) return say(q('qty'), '수량을 입력하십시오(최소 수량은 1입니다)'); if (q('qty') && !/^(\d+|\d{1,3}(,\d{3})+)$/.test(String(q('qty').value || '').trim())) return say(q('qty'), '수량은 1 이상의 정수로 입력하십시오(소수는 쓸 수 없습니다)');
          if (PW.checkStockLines) { var sk = PW.checkStockLines([it], { orderId: editId, memberId: me.id }); if (!sk.ok) return say(q('qty'), sk.why); }
          continue;
        }
        if (buy && !it.shop) return say(q('shop'), '쇼핑몰URL을 입력하십시오.');
        if (!it.customsId) return say(q('customsId'), '통관품목을 선택하십시오.');
        if (d.methodId === 'AIR' && airBan(it.customsId)) return say(q('customsId'), '항공으로 보낼 수 없는 통관품목입니다. 운송방식을 해운으로 바꾸거나 이 상품을 빼 주십시오.');
        if (!it.nameEn) return say(q('nameEn'), '상품명을 입력하십시오(영문을 입력해주십시오)');
        if (!(it.qty >= 1)) return say(q('qty'), '수량을 입력하십시오(최소 수량은 1입니다)'); if (q('qty') && !/^(\d+|\d{1,3}(,\d{3})+)$/.test(String(q('qty').value || '').trim())) return say(q('qty'), '수량은 1 이상의 정수로 입력하십시오(소수는 쓸 수 없습니다)');
        if (!(it.price >= 0.1)) return say(q('price'), '단가를 입력하십시오(단가는 최소 0.1입니다)');
        if (!it.color) return say(q('color'), '색상을 입력하십시오.');
        if (!it.size) return say(q('size'), '사이즈를 입력하십시오.');
        if (buy && !it.url) return say(q('url'), '상품URL을 입력하십시오.');
        if (!it.img) return say(q('img'), '이미지URL을 입력하시거나 이미지 업로드를 이용하십시오.');
        if (!buy && it.tracking) {
          var key = PW.norm(it.tracking), hit = PW.findByTracking(it.tracking);
          if (seen[key]) return say(q('tracking'), '상품 ' + seen[key] + '과 트래킹번호가 같습니다. 같은 트래킹번호에 여러 상품이면 한 줄에만 입력하십시오.');
          if (hit && hit.order.id !== editId) return say(q('tracking'), hit.order.type === 'stock' ? '재고 트래킹번호입니다. 재고불러오기를 통하여 신청하십시오.' : (hit.order.memberId === (PW.me() || {}).id ? '이미 등록된 트래킹번호는 등록할 수 없습니다. (' + hit.order.id + ')' : '다른 주문 건에서 입고된 트래킹번호입니다. 문제 시 1:1문의로 연락 주십시오.'));   // 9차(s6): 남의 주문번호를 보이지 않음(아름 글)
          seen[key] = i + 1;
        }
      }
      if (!$('input[name=autoPay]:checked')) return say($('input[name=autoPay]'), '예치금 자동결제 여부를 선택하십시오.');
      /* 재고에서 불러온 줄: 같은 재고를 여러 줄에 담은 것까지 합쳐서 남은 수량·내 재고인지 검사(저장하는 순간 재고가 차감됨) */
      if (PW.checkStockLines) { var ck = PW.checkStockLines(d.items, { orderId: editId, memberId: me.id }); if (!ck.ok) return say($('[data-k="qty"]', list.filter(function (x) { return x._stock; })[0] || list[0]), ck.why); }
      return true;
    }

    /* ---------- 저장 ---------- */
    function save(how) {            // '0' 접수대기 / '1' 접수신청(구매견적) / 'keep' 상태 그대로 수정
      if (busy) return UI.toast('주문정보를 등록중에 있습니다. 잠시만 기다려주십시오.');
      var d = collect();
      if (!validate(d)) return;
      if (!window.confirm('저장하시겠습니까?')) return;
      busy = true; rows().forEach(function (el, i) { if (!el._lock && !el._stock) d.items[i] = withCtmsName(d.items[i]); });
      var submit = how === '1', extra = { dest: d.dest, customs: d.customs }, id; delete d.dest; delete d.customs;
      if (buy) { var t = totals(); extra.buyQuote = { goodsYuan: t.cny, cnShipYuan: t.cn, fx: S.fx.CNY, estimateKrw: t.krw, feeRate: 0 }; }
      if (editId) {
        var patch = { receiver: d.receiver, items: d.items, addons: d.addons, centerMemo: d.centerMemo, autoPay: d.autoPay, dest: extra.dest, customs: extra.customs };
        if (PW.senders) patch.senderId = senderId;   // 7차: 운송장 발송자(공용 검사: 그 회원 것·수취인과 같은 잠금)
        if (!headLock) { patch.centerId = d.centerId; patch.methodId = d.methodId; }
        if (!PW.updateOrder(editId, patch, '회원')) { busy = false; UI.toast(PW.updateOrder.why || '저장하지 못했습니다. 주문 상태를 확인해 주십시오.'); return; }
        if (submit && isTemp) { var r = PW.setStatus(editId, 'REQ', '회원'); if (!r.ok) { busy = false; UI.toast(r.why); return; } }
        id = editId;
      } else {
        /* 받을 곳은 만들 때 함께 넘기고, 통관·견적 칸은 기록 없이 붙인다 — 만든 직후 PW.updateOrder 를 부르면 고객이 고친 적 없는 「신청서 수정」 기록이 한 줄 더 찍힘 */
        d.dest = extra.dest;
        id = PW.createOrder(d, submit);
        var made = PW.order(id);
        if (made) { if (extra.dest && !made.dest) made.dest = extra.dest; if (extra.customs !== undefined) made.customs = extra.customs; if (extra.buyQuote) made.buyQuote = extra.buyQuote; if (PW.senders && senderId) made.senderId = senderId; PW.save(); }
      }
      if (submit || how === 'keep' || how === '0') {   // 아름: 접수대기도 저장 뒤 주문 상세로 — 서버 모드는 저장이 서버에 닿고 서버 주문번호를 받은 뒤 옮김
        UI.toast('저장하고 있습니다. 잠시만 기다려 주십시오.');
        var go = function (rid) {
          var real = rid(id);
          if (!PW.order(real)) { busy = false; UI.toast((PW.createOrder && PW.createOrder.why) || '저장하지 못했습니다. 잠시 뒤 다시 해 주십시오.'); return; }   // 서버가 거부(되돌림)
          location.href = 'order.html?id=' + encodeURIComponent(real);
        };
        if (PW.afterSync) PW.afterSync(go); else go(function (x) { return x; });
        return;
      }
      editId = id; src = PW.order(id); rows().forEach(function (el, i) { el._base = src.items[i] || {}; });
      history.replaceState(null, '', page + '?id=' + encodeURIComponent(id));
      UI.toast(id + ' 접수대기로 저장했습니다. 주문 신청 현황에서 이어서 쓸 수 있습니다');
      busy = false;
    }

    /* ---------- 그리기 ---------- */
    /* 쇼핑몰 칸: 누르면 값이 들어 있어도 목록이 전부 펼쳐지는 드롭다운(직접 써 넣기도 됨) — 브라우저 기본 목록은 써 둔 글자와 맞는 것만 보여 줌(12/19 대표 지시) */
    var SHOPS = ['taobao', '1688', 'tmall', 'JD', 'pinduoduo'];
    document.body.insertAdjacentHTML('beforeend', '<div id="ofShopDd" class="of-shopdd" role="listbox" hidden>' + SHOPS.map(function (v) { return '<button type="button" role="option" tabindex="-1" data-v="' + v + '">' + v + '</button>'; }).join('') + '</div>');
    var shopDd = $('#ofShopDd'), shopFor = null;
    function shopOpen(inp) {
      if (inp.readOnly || inp.disabled) return;
      var r = inp.getBoundingClientRect(); shopFor = inp;
      shopDd.style.left = (r.left + window.pageXOffset) + 'px'; shopDd.style.top = (r.bottom + window.pageYOffset + 2) + 'px'; shopDd.style.width = r.width + 'px';
      [].forEach.call(shopDd.children, function (b) { b.classList.toggle('is-on', b.getAttribute('data-v') === inp.value.trim()); });
      shopDd.hidden = false; inp.setAttribute('aria-expanded', 'true');
    }
    function shopClose() { if (shopFor) shopFor.setAttribute('aria-expanded', 'false'); shopDd.hidden = true; shopFor = null; }
    document.addEventListener('mousedown', function (e) {
      var t = e.target;
      if (t.closest && t.closest('#ofShopDd')) { e.preventDefault(); return; }
      if (t.matches && t.matches('input[data-k="shop"]')) { if (shopFor === t) shopClose(); else shopOpen(t); return; }
      shopClose();
    });
    document.addEventListener('focusin', function (e) { var t = e.target; if (t.matches && t.matches('input[data-k="shop"]')) { if (shopFor !== t) shopOpen(t); } else if (!(t.closest && t.closest('#ofShopDd'))) shopClose(); });
    document.addEventListener('keydown', function (e) {
      if (!shopFor) { if (e.key === 'ArrowDown' && e.target.matches && e.target.matches('input[data-k="shop"]')) { shopOpen(e.target); e.preventDefault(); } return; }
      if (e.key === 'Escape' || e.key === 'Tab') { shopClose(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') return;
      var bs = [].slice.call(shopDd.children), k = -1; bs.forEach(function (b, n) { if (b.classList.contains('is-on')) k = n; });
      if (e.key === 'Enter') { if (k >= 0) { e.preventDefault(); bs[k].click(); } return; }
      e.preventDefault(); k = e.key === 'ArrowDown' ? (k + 1) % bs.length : (k <= 0 ? bs.length - 1 : k - 1);
      bs.forEach(function (b, n) { b.classList.toggle('is-on', n === k); });
    });
    shopDd.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || !shopFor) return;
      var inp = shopFor; inp.value = b.getAttribute('data-v'); shopClose();
      inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
    });
    window.addEventListener('resize', shopClose);
    drawCenter(); drawDestPick(); drawDestFields(); drawAddons();
    fillReceiver(r0); setMemo(r0.memo || ''); $('#r_no').value = noByKind[kind]; drawKind(); if (ctmsChk && kind === 'person') setCtms('ok');
    whDefaults();
    $('#centerMemo').value = (src || cp) ? (src || cp).centerMemo || '' : '';
    var first = src && src.items.length ? src.items : (cp && cp.items.length ? cp.items : null);
    var trk0 = !buy && !first ? String(UI.qs('trk') || '').replace(/[^0-9A-Za-z-]/g, '').slice(0, 40) : '';   // 노데이터 화면의 「이 송장으로 배송대행 신청」
    if (trk0) first = [{ tracking: trk0 }];
    if (!first && buy) {            // 미니몰·1688 장바구니에서 넘어온 상품
      try {
        var pre = JSON.parse(sessionStorage.getItem('pw_buy_prefill') || 'null'); sessionStorage.removeItem('pw_buy_prefill');
        if (pre && pre.length) first = pre.slice(0, MAX_ITEMS).map(function (p) {
          var nm = String(p.name || '');
          return { shop: p.shop || '', url: p.url || '', name: nm, nameEn: p.nameEn || nm, customsId: p.customsId || '', color: p.color || '', size: p.size || '', qty: Math.max(1, Math.floor(+p.qty || 1)), price: +p.price || 0, img: p.img || '' };
        });
      } catch (e) { first = null; }
    }
    (first || [null]).forEach(function (it) { addItem(it, null, true); });
    if (!perm.receiver) $$('#secRecv input,#secRecv select,#secRecv button').forEach(function (x) { x.disabled = true; });
    recalc();

    /* ---------- 이벤트 ---------- */
    var form = $('#form');
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    form.addEventListener('change', function (e) {
      var t = e.target;
      if (t.name === 'center') { centerId = t.value; drawCenter(); drawKind(); whDefaults(); }
      else if (t.name === 'method') { methodId = t.value; drawKind(); }
      else if (t.name === 'dest') { var was = mine; mine = t.value === 'MINE'; dest.type = mine ? 'HOME' : t.value; if (mine) fillMine(); else if (was && dest.type === 'HOME') clearReceiver(); drawDestFields(); whDefaults(); }
      else if (t.name === 'autoPay') optTouched = true;
      else if (t.name === 'domestic') dest.domestic = t.value;
      else if (t.name === 'kind') { noByKind[kind] = $('#r_no').value.trim(); kind = t.value; $('#r_no').value = noByKind[kind]; UI.fieldError($('#r_no'), ''); setCtms(''); drawKind(); }
      else if (t.id === 'r_memoSel') { $('#r_memo').value = t.value; $('#r_memo').readOnly = !!t.value; if (!t.value) $('#r_memo').focus(); }
      else if (t.id === 'r_phone') t.value = t.value.replace(/\D/g, '');
      else if (t.dataset.file) { var fk = t.dataset.file; if (t.files[0]) { dest[fk] = t.files[0].name; $('[data-file-name="' + fk + '"]').textContent = '올린 파일: ' + dest[fk]; } }
      else if (t.dataset.d) dest[t.dataset.d] = t.type === 'checkbox' ? t.checked : t.value;
      else if (t.dataset.imgFile != null) { uploadImg(t.closest('.it'), t.files[0]); t.value = ''; }
      else if (t.dataset.fav != null) {
        var fv = t.value, fel = t.closest('.it'); t.value = '';
        if (fv === '__mng') { if (window.MYX) MYX.favModal(refreshFavs); return; }
        var fc = cItem(fv), fsel = fel && $('[data-k="customsId"]', fel);
        if (fc && fsel && !fsel.disabled) {
          if (!$('option[value="' + fv + '"]', fsel)) fsel.insertAdjacentHTML('beforeend', '<option value="' + esc(fc.id) + '">' + esc(cName(fc)) + '</option>');
          fsel.value = fv; var fq = $('[data-q]', fel); if (fq) fq.value = fc.name; fsel.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return;
      }
      else if (t.id === 'senderSel') { senderId = t.value; return; }
      else if (t.dataset.k === 'customsId') { var c = cItem(t.value), en = $('[data-k="nameEn"]', t.closest('.it')); if (c && c.nameEn) { en.value = c.nameEn; UI.fieldError(en, ''); } }
      else if (t.dataset.k === 'qty') { var q0 = num(t.value), q1 = Math.max(0, Math.floor(q0)); if (q0 !== q1 && q0 > 0) UI.toast('수량은 정수만 됩니다. ' + q1 + '(으)로 바꿨습니다.'); t.value = q1; }   // 12/16: 소수 수량을 말없이 바꾸지 않음
      else if (t.dataset.k === 'price' || t.dataset.k === 'cnShip') t.value = (Math.round(Math.max(0, num(t.value)) * 100) / 100).toFixed(2);
      else if (t.dataset.k === 'img') thumb(t.closest('.it'));
      else if (t.dataset.addon) {
        optTouched = true;
        var q = $('[data-addon-qty="' + t.dataset.addon + '"]'); if (q) q.hidden = !t.checked;
        if (t.checked) exclude(t);
        syncBizAddon(); packMore(); foldSync();
      }
      if (t.getAttribute && t.getAttribute('aria-invalid') === 'true') UI.fieldError(t, '');
      recalc();
    });
    form.addEventListener('input', function (e) {
      var t = e.target;
      if (t.dataset.d && t.type !== 'checkbox') dest[t.dataset.d] = t.value;
      if (t.getAttribute('aria-invalid') === 'true') UI.fieldError(t, '');
      if (['r_nameKo', 'r_no', 'r_phone'].indexOf(t.id) >= 0 && kind === 'person' && ($('#ctmsRes').textContent || ctmsChk)) setCtms('');
      if (t.dataset.q != null) {      // 통관품목 검색: 고르기 목록을 걸러 줌
        var el = t.closest('.it'), sel = $('[data-k="customsId"]', el), cur = sel.value, kw = t.value.trim().toLowerCase();
        var hit = cItems().filter(function (c) { return !kw || (c.cat + ' ' + c.name + ' ' + c.nameEn + ' ' + (c.nameCn || '') + ' ' + c.hs).toLowerCase().indexOf(kw) >= 0 || c.id === cur; });
        sel.innerHTML = '<option value="">= 통관품목 선택' + (kw ? ' (' + hit.length + '건)' : '') + '</option>' + hit.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === cur ? ' selected' : '') + '>' + esc(cName(c)) + '</option>'; }).join('');
        /* 아름: 1글자부터 「분류> 품목명」 목록이 떠서 바로 고름 */
        var box = t.parentNode, ac = $('.of-ac', box); if (ac) ac.remove();
        var sug = kw ? cItems().filter(function (c) { return (c.cat + ' ' + c.name + ' ' + c.nameEn + ' ' + (c.nameCn || '') + ' ' + c.hs).toLowerCase().indexOf(kw) >= 0; }).slice(0, 12) : [];
        if (kw) { ac = document.createElement('div'); ac.className = 'of-ac'; ac.setAttribute('role', 'listbox'); box.style.position = 'relative';
          ac.style.cssText = 'position:absolute;left:0;right:0;top:100%;z-index:30;background:#fff;border:1px solid var(--ink);max-height:220px;overflow:auto;box-shadow:0 8px 20px rgba(0,0,0,.14)';
          ac.innerHTML = sug.length ? sug.map(function (c) { return '<button type="button" role="option" data-ac="' + esc(c.id) + '" style="display:block;width:100%;text-align:left;border:0;border-bottom:1px solid #EEF0F2;background:#fff;padding:8px 10px;font:inherit;font-size:13.5px;cursor:pointer">' + esc(cName(c)) + '</button>'; }).join('') : '<p style="margin:0;padding:8px 10px;font-size:13px;color:var(--mute)">맞는 통관품목이 없습니다</p>';
          box.appendChild(ac); }
      }
      if (t.dataset.k === 'qty' || t.dataset.k === 'price' || t.dataset.k === 'cnShip' || t.dataset.addonQty) recalc();
    });
    $('#items').addEventListener('click', function (e) {
      var acb = e.target.closest('[data-ac]');
      if (acb) { var ael = acb.closest('.it'), asel = $('[data-k="customsId"]', ael), ac1 = cItem(acb.dataset.ac);
        if (!$('option[value="' + acb.dataset.ac + '"]', asel)) asel.insertAdjacentHTML('beforeend', '<option value="' + esc(ac1.id) + '">' + esc(cName(ac1)) + '</option>');
        asel.value = acb.dataset.ac; $('[data-q]', ael).value = ac1.name; acb.parentNode.remove(); asel.dispatchEvent(new Event('change', { bubbles: true })); return; }
      var b = e.target.closest('[data-act]'); if (!b) return;
      var el = b.closest('.it'), a = b.dataset.act;
      if (a === 'reg') openReg(el);
      else if (a === 'url') openUrl(el);
      else if (a === 'basket') openBasket(el);
      else if (a === 'stock') openStock(el);
      else if (a === 'favAdd') {
        var fcid = ($('[data-k="customsId"]', el) || {}).value;
        if (!fcid) { UI.toast('통관품목을 먼저 선택하십시오.'); return; }
        var fr = PW.addFavHs(me.id, fcid); UI.toast(fr.ok ? '자주 쓰는 품목에 저장했습니다 (' + (cItem(fcid) || {}).name + ')' : fr.why); if (fr.ok) refreshFavs();
      }
      else if (a === 'img') $('[data-img-file]', el).click();
      else if (a === 'add') { var n1 = addItem(null); if (n1) $('[data-k="shop"]', n1).focus(); }
      else if (a === 'copy') {
        var c = readItem(el); ['state', 'arrivedAt', 'inWeight', 'cod', 'rack', 'stockOrderId', 'stockIdx', 'stockNo', 'subTrackings', 'arrivedSubs', 'log'].forEach(function (k) { delete c[k]; });
        var n2 = addItem(c, el); if (n2) UI.toast('복사했습니다. 트래킹번호가 같으면 접수할 수 없으니 확인해 주십시오');
      } else if (a === 'del') {
        if (rows().length < 2) return UI.toast('더이상 삭제할 수 없습니다. 상품은 최소 1개는 있어야 합니다.');
        el.remove(); recalc();
      }
    });
    document.addEventListener('click', function (e) { if (!e.target.closest('.of-ac') && !(e.target.dataset && e.target.dataset.q != null)) $$('.of-ac').forEach(function (x) { x.remove(); }); });
    /* 아름: 받는 사람(한글) 칸을 벗어나면 영문 칸을 로마자로 채움(홍길동 → HONGGILDONG) */
    var autoEn = '';
    $('#r_nameKo').addEventListener('blur', function () { var ko = $('#r_nameKo').value.trim(), en = $('#r_nameEn'); if (ko && /[가-힣]/.test(ko) && (!en.value.trim() || en.value === autoEn)) { autoEn = AddrKit.roman(ko); en.value = autoEn; UI.fieldError(en, ''); } });
    $('#btnZip').addEventListener('click', openZip);
    $('#btnBook').addEventListener('click', openBook);
    drawSenders(); if ($('#senderMng')) $('#senderMng').addEventListener('click', function () { if (window.MYX) MYX.senderModal(function (newId) { if (newId) senderId = newId; drawSenders(); }); });
    $('#btnCtms').addEventListener('click', function () {
      if (!$('#r_nameKo').value.trim()) return say($('#r_nameKo'), '받는 사람 이름을 입력하십시오.');
      var no = $('#r_no').value.trim();
      if (!no) return say($('#r_no'), '개인통관고유부호를 입력하십시오.');
      if (kind !== 'person') return UI.toast('개인통관만 체크 가능합니다.');
      var code = PW.norm(no);
      function done(r) {
        if (r.ok) { $('#r_no').value = code; UI.fieldError($('#r_no'), ''); setCtms('ok', r.real ? '' : '형식만 확인했습니다. 실제 서비스에서는 관세청에 조회합니다.'); UI.toast(r.real ? (r.why || '적합한 통관부호입니다.') : '형식만 확인했습니다.'); }
        else { setCtms('no'); say($('#r_no'), r.why || '개인통관고유부호가 일치하지 않습니다. 이름과 개인통관고유부호, 연락처가 맞는지 확인하십시오.'); }
      }
      if (window.PWCustoms && PWCustoms.checkPccc) {       // 공용 검증(관세청 조회 주소가 있으면 실제 조회, 없으면 형식만)
        var btn = $('#btnCtms'); btn.disabled = true;
        PWCustoms.checkPccc($('#r_nameKo').value.trim(), code, $('#r_phone').value.replace(/\D/g, '')).then(done, function () { done({ ok: false, why: '통관부호를 확인하지 못했습니다. 잠시 뒤 다시 눌러 주십시오.' }); }).then(function () { btn.disabled = false; });
      } else done({ ok: /^P\d{12}$/.test(code), real: false });
    });
    $$('[data-save]', root).forEach(function (b) { b.addEventListener('click', function () { save(b.dataset.save); }); });
  }

  window.PWOrderForm = { init: init };
})();
