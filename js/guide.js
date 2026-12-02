/* 이용안내: 탭 9개, 주소의 #이름 으로 바로 열림. 글만 있고 요금·한도 숫자는 쓰지 않음(요금은 요금 화면 링크) */
(function () {
  'use strict';
  var $ = UI.$, esc = UI.esc;

  function steps(list) { return '<ol class="g-steps">' + list.map(function (s) { return '<li><h3>' + s[0] + '</h3><p>' + s[1] + '</p></li>'; }).join('') + '</ol>'; }
  function cards(list) { return '<div class="g-cards">' + list.map(function (c) { return '<div class="g-card"><i class="ph ph-' + c[0] + '" aria-hidden="true"></i><h3>' + c[1] + '</h3><p>' + c[2] + '</p></div>'; }).join('') + '</div>'; }
  function list(items, icon, ok) { return '<ul class="g-list' + (ok ? ' g-list--ok' : '') + '">' + items.map(function (t) { return '<li><i class="ph ph-' + icon + '" aria-hidden="true"></i><span>' + t + '</span></li>'; }).join('') + '</ul>'; }
  function flow(tag, nodes, us) { return '<div class="g-cmp__row' + (us ? ' g-cmp__row--us' : '') + '"><span class="g-cmp__tag">' + tag + '</span>' + nodes.map(function (n) { return '<span class="n">' + n + '</span>'; }).join('<i class="ph ph-caret-right" aria-hidden="true"></i>') + '</div>'; }

  /* 주요 품목 기본 관세율(관세율표 기본세율, 참고용). [품목, 관세율 %, 부가세 0 이면 면세] */
  var TAX_RATES = [['의류·패션잡화', 13], ['신발', 13], ['가방·지갑', 8], ['시계', 8], ['화장품', 6.5], ['가전·전자기기', 8], ['컴퓨터·주변기기', 0], ['완구·인형', 8], ['가구', 8], ['주방용품', 8], ['서적·인쇄물', 0, 0]];
  function taxCalc() {
    var g = function (id) { var e = $('#' + id); return e ? parseFloat(e.value) || 0 : 0; }, out = $('#tx_out'); if (!out) return;
    var price = g('tx_price'), base = Math.round(price * g('tx_fx') + g('tx_ship')), sel = $('#tx_rate'), rate = parseFloat(sel.value) || 0, book = /서적/.test(sel.options[sel.selectedIndex].text);
    if (!(price > 0)) { out.textContent = '물품가격을 넣으면 예상 세액이 나옵니다.'; return; }
    var duty = Math.floor(base * rate / 100 / 10) * 10, vat = book ? 0 : Math.floor((base + duty) * 0.1 / 10) * 10;
    out.innerHTML = '과세가격 <b>' + PW.won(base) + '</b> · 관세 <b>' + PW.won(duty) + '</b> · 부가세 <b>' + PW.won(vat) + '</b> · 예상 세액 합계 <b id="tx_total">' + PW.won(duty + vat) + '</b>';
  }
  document.addEventListener('input', function (e) { if (e.target.id && e.target.id.indexOf('tx_') === 0) taxCalc(); });
  document.addEventListener('change', function (e) { if (e.target.id === 'tx_rate') taxCalc(); });

  var TABS = [
    { id: 'delivery', name: '배송대행 이용 순서', intro: '중국 쇼핑몰에서 산 상품을 포스트윙 창고로 받아, 한국으로 보내 드립니다.',
      html: function () {
        return steps([
          ['회원가입', '개인 또는 사업자로 가입하면 나만의 사서함 번호가 생깁니다.'],
          ['내 중국 창고 주소 확인', '<a href="address.html">내 중국 창고 주소</a>를 복사해 중국 쇼핑몰의 받는 곳에 넣습니다. 사서함 번호를 꼭 함께 적어 주십시오.'],
          ['중국 쇼핑몰에서 구매', '타오바오, 1688 등에서 상품을 사고 받는 곳을 위 주소로 합니다. 판매자가 보낸 중국 송장 번호를 확인해 둡니다.'],
          ['배송대행 신청서 작성', '상품 정보와 중국 송장 번호, 받는 곳, 통관부호를 적어 접수합니다. 송장 번호가 있어야 도착한 상품이 내 신청서로 연결됩니다.'],
          ['입고·검품', '창고에 도착하면 수량과 상태를 확인하고 사진을 남깁니다. 문제가 있으면 신청서의 문의로 알려 드립니다.'],
          ['배송비 결제', '실제로 잰 무게와 크기로 배송비가 정해지면 결제합니다. 예치금, 무통장, 카드 중에서 고릅니다. 계산 방법은 <a href="calc.html">배송비 계산기</a>에서 볼 수 있습니다.'],
          ['통관', '결제가 끝나면 수입 통관 절차를 진행합니다. 통관에 필요한 내용은 <a href="#tax">관세·부가세 안내</a>를 확인해 주십시오.'],
          ['국내 배송 또는 직출고', '개인은 택배로 받고, 사업자는 쿠팡·네이버 물류센터나 내 창고로 바로 보낼 수 있습니다. 자세한 내용은 <a href="#direct">직출고 안내</a>에 있습니다.']
        ]) + '<h2 class="g-h">꼭 지켜 주실 규칙</h2>' + list([
          '쇼핑몰에서 한 번에 결제한 상품은 신청서 하나에 함께 적어 주십시오.',
          '상품이 하나라도 센터에 도착하면 그 상품은 고칠 수 없습니다. 묶음(합배송)은 도착 전에 신청해 주십시오.',
          '배송비를 결제한 뒤에는 받는 사람을 바꿀 수 없습니다.',
          '통관이 끝나고 보통 1~2일 뒤에 받으실 수 있습니다.'
        ], 'check-circle', true);
      }, next: ['배송대행 신청', 'apply.html', '준비가 되셨다면 바로 신청서를 쓰실 수 있습니다.'] },

    { id: 'direct', name: '로켓그로스·N배송 직출고', intro: '판매 채널에 넣을 상품을 국내 창고에 한 번 더 내리지 않고, 보세창고에서 라벨 작업 후 바로 입고합니다.',
      html: function () {
        return '<div class="g-cmp">' +
          flow('일반 배대지', ['중국 창고', '보세창고', '국내 창고', '재포장', '판매 창고']) +
          flow('포스트윙 직출고', ['중국 창고', '보세창고에서 라벨 작업', '판매 창고'], true) + '</div>' +
          '<h2 class="g-h">진행 순서</h2>' +
          steps([
            ['신청서에서 받을 곳 고르기', '쿠팡 로켓그로스, 네이버 N배송, 3PL·자사 창고 중 하나를 고릅니다.'],
            ['준비물 올리기', '로켓그로스는 쿠팡 윙에서 받은 바코드 파일을 올립니다. 입고 예약이 필요한 경우 예약일과 물류센터 이름도 적습니다.'],
            ['보세창고에서 라벨 작업', '통관이 끝난 상품에 바코드와 필요한 라벨을 붙이고, 박스는 쿠팡 입고 기준을 따라 포장합니다.'],
            ['판매 창고로 바로 입고', '준비된 박스를 예약한 물류센터나 내 창고로 보냅니다. 진행은 신청 현황에서 확인합니다.']
          ]) +
          '<h2 class="g-h">국내 배송 방식과 박스 기준</h2>' +
          '<div class="table-wrap"><table class="table" id="boxLimit"><thead><tr><th style="text-align:left">국내 배송 방식</th><th style="text-align:left">박스 기준 (한 박스)</th><th style="text-align:left">쓰는 때</th></tr></thead><tbody>' +
          [['MILKRUN', '쿠팡 밀크런·네이버 N배송 수거로 물류센터에 넣을 때'], ['PARCEL', '택배로 물류센터·창고에 직접 보낼 때'], ['TRUCK', '수량이 많아 트럭·용달로 한 번에 넣을 때']].map(function (r) {
            var l = (PW.BOX_LIMIT || {})[r[0]];
            return '<tr><td style="text-align:left"><b>' + esc(PW.domesticLabel ? PW.domesticLabel(r[0]) : r[0]) + '</b></td><td style="text-align:left">' + (l ? '세 변 합 ' + l.sum.toLocaleString('ko-KR') + 'mm 미만 · ' + l.weight + 'kg 미만' : '기준 없음') + '</td><td style="text-align:left">' + r[1] + '</td></tr>';
          }).join('') + '</tbody></table></div>' +
          '<p style="font-size:13.5px;color:var(--mute);margin-top:8px">신청서의 받을 곳에서 국내 배송 방식을 고릅니다. 포장한 박스가 기준을 넘으면 주문 상세에 알려 드리며, 방식을 바꾸거나 박스를 나눠 포장합니다.</p>' +
          '<h2 class="g-h">받을 곳별 준비물</h2>' +
          cards([
            ['package', '쿠팡 로켓그로스', '쿠팡 바코드 파일, 입고 예약일, 물류센터 이름이 필요합니다. 박스 규격과 입고 조건은 쿠팡 입고 기준을 따릅니다.'],
            ['storefront', '네이버 N배송', 'N배송 물류센터 입고 기준에 맞춰 포장합니다. 필요한 서류는 신청 때 안내해 드립니다.'],
            ['warehouse', '3PL · 자사 창고', '쓰고 계신 창고 주소와 담당자 연락처를 적으면 그대로 보냅니다.']
          ]) +
          '<div class="note" style="margin-top:20px"><i class="ph ph-info" aria-hidden="true"></i><span>직출고는 사업자 통관이 필요합니다. 입고 기준은 채널에서 바뀔 수 있어, 신청 전에 담당자가 최신 기준을 확인해 안내합니다.</span></div>';
      }, next: ['직출고로 배송대행 신청', 'apply.html', '신청서에서 받을 곳을 쿠팡 로켓그로스나 네이버 N배송으로 고르세요.'] },

    { id: 'buy', name: '구매대행 이용 순서', intro: '중국 쇼핑몰 결제가 어려울 때, 상품 링크만 주시면 대신 사서 보내 드립니다.',
      html: function () {
        return steps([
          ['구매대행 신청', '상품 링크, 옵션, 수량을 적어 견적을 요청합니다.'],
          ['견적 확인', '상품 대금과 수수료가 적힌 견적이 나옵니다. 내용을 확인하고 결제합니다.'],
          ['결제 후 구매', '결제가 확인되면 판매자에게 구매합니다. 견적 요청 뒤에는 상품 정보를 바꾸기 어렵습니다.'],
          ['입고·검품', '구매한 상품이 창고에 도착하면 수량과 상태를 확인합니다.'],
          ['배송비 결제', '무게와 크기로 정해진 국제 배송비와 부가서비스를 한 번 더 결제합니다.'],
          ['배송·통관', '통관을 거쳐 받는 곳으로 보냅니다.']
        ]) + '<h2 class="g-h">꼭 알아 두실 규칙</h2>' + list([
          '쇼핑몰 재고가 없어 구매하지 못한 상품은 결제하신 금액을 전액 환불합니다.',
          '구매하는 사이 상품 가격이나 부가 비용이 바뀌면 결제를 취소하고 다시 결제를 요청드립니다.'
        ], 'check-circle', true) + '<div class="note" style="margin-top:20px"><i class="ph ph-percent" aria-hidden="true"></i><span>오픈 특가 기간에는 결제대행 수수료가 0%입니다. 자세한 내용은 <a href="calc.html#fee"><b>요금</b></a>에서 볼 수 있습니다.</span></div>';
      }, next: ['구매대행 신청', 'buy.html', '링크와 수량만 적으면 견적이 나옵니다.'] },

    { id: 'taobao', name: '타오바오 주소 입력 방법', intro: '중국 쇼핑몰의 받는 곳에 포스트윙 센터 주소와 내 사서함 번호를 넣는 방법입니다. 로그인하지 않아도 읽을 수 있습니다.',
      html: function () {
        var c = (PW.db.settings.centers || []).filter(function (x) { return x.use !== false; })[0] || {}, me = PW.me();
        return steps([
          ['받는 곳 관리 열기', '타오바오·1688 에 로그인한 뒤 내 정보의 받는 곳(收货地址) 관리에서 새 주소 추가(添加新地址)를 누릅니다.'],
          ['지역 고르기', '성(省)·시(市)·구(区)를 센터 주소에 맞게 고릅니다.'],
          ['상세 주소 넣기', '상세 주소(详细地址) 끝에 내 사서함 번호를 꼭 붙여 적습니다. 사서함 번호가 빠지면 도착한 화물의 주인을 찾지 못합니다.'],
          ['받는 사람·전화', '받는 사람(收货人)에는 이름과 사서함 번호를, 전화(手机号码)에는 센터 전화번호를 넣습니다.'],
          ['기본 주소로 저장', '기본 주소(设为默认)로 저장해 두면 주문할 때마다 다시 고르지 않아도 됩니다.']
        ]) + '<div class="note" style="margin-top:16px"><i class="ph ph-map-pin" aria-hidden="true"></i><span>' + (me ? '내 사서함 번호 <b>' + esc(me.box) + '</b> 가 들어간 주소는 <a href="address.html"><b>내 중국 창고 주소</b></a>에서 칸마다 복사할 수 있습니다.' : '센터 주소 : ' + esc(c.addr || '') + (c.zip ? ' (' + esc(c.zip) + ')' : '') + ' · 사서함 번호는 <a href="join.html"><b>회원가입</b></a> 뒤에 나옵니다. <button type="button" class="btn btn--xs btn--line" data-addrpop>주소 보기</button>') + '</span></div>';
      }, next: ['내 중국 창고 주소', 'address.html', '내 사서함 번호가 들어간 주소를 복사해 쓰십시오.'] },

    { id: 'tax', name: '관세·부가세 안내', intro: '중국에서 들어오는 물품에는 세금이 붙을 수 있습니다. 통관 방식에 따라 필요한 서류가 다릅니다.',
      html: function () {
        return '<div class="g-formula"><span><b>관세</b> = 과세가격 × 해당 품목의 관세율</span><span><b>부가세</b> = (과세가격 + 관세) × 10%</span></div>' +
          '<div class="g-formula" style="margin-top:10px"><span><b>과세가격</b> = (물품가격 + 현지 운임·세금) × 고시환율 + 과세운임</span><span>고시환율은 관세청이 주 단위로 정합니다. 과세운임은 물품가격이 20만원 이하이면 우체국 선편 일반소포 요금표, 넘으면 특급탁송 요금표를 따릅니다.</span></div>' +
          '<h2 class="g-h">관·부가세 계산기</h2><div class="g-tax"><div class="form-grid">' +
          '<div class="f f--4"><label for="tx_price">물품가격(¥)</label><input type="number" id="tx_price" min="0" step="0.01" inputmode="decimal"></div>' +
          '<div class="f f--4"><label for="tx_fx">환율 (1위안 = 원)</label><input type="number" id="tx_fx" min="0" step="0.01" value="' + esc(((PW.db.settings.fxCustoms || [])[0] || {}).rate || PW.db.settings.fx.CNY) + '"></div>' +
          '<div class="f f--4"><label for="tx_ship">과세운임(원)</label><input type="number" id="tx_ship" min="0" step="100" value="0"></div>' +
          '<div class="f f--4"><label for="tx_rate">품목 (관세율)</label><select id="tx_rate">' + TAX_RATES.map(function (r) { return '<option value="' + r[1] + '">' + esc(r[0]) + ' · ' + (r[1] ? r[1] + '%' : '면세') + '</option>'; }).join('') + '</select></div>' +
          '<div class="f f--8" style="align-self:end"><p id="tx_out" class="g-taxout" aria-live="polite">물품가격을 넣으면 예상 세액이 나옵니다.</p></div></div>' +
          '<p style="font-size:13px;color:var(--mute);margin-top:6px">예상값입니다. 실제 세액은 세관 신고 때 품목 분류(HS)와 고시환율로 정해집니다.</p></div>' +
          '<h2 class="g-h">주요 품목 관세율 (기본세율)</h2><div class="table-wrap"><table class="table table--cards"><thead><tr><th>품목</th><th class="num">관세율</th><th class="num">부가세</th></tr></thead><tbody>' +
          TAX_RATES.map(function (r) { return '<tr><td data-th="품목">' + esc(r[0]) + '</td><td class="num" data-th="관세율">' + (r[1] ? r[1] + '%' : '면세') + '</td><td class="num" data-th="부가세">' + (r[2] === 0 ? '면세' : '10%') + '</td></tr>'; }).join('') + '</tbody></table></div>' +
          '<h2 class="g-h">통관 방식</h2>' +
          cards([
            ['user', '목록통관', '개인이 쓰려고 사는 소량 물품에 쓰는 간단한 방식입니다. 총 물품가가 기준 금액 이하일 때 가능하고, 개인통관고유부호가 필요합니다. 기준 금액과 대상 품목은 관세청 제도에 따르며 바뀔 수 있어, 선적 전에 관세사가 확인해 안내합니다.'],
            ['stamp', '일반통관', '목록통관 대상이 아니거나 기준 금액을 넘는 물품에 쓰는 방식입니다. 수입 신고를 하고 관세와 부가세를 냅니다. 식품, 액체, 분말처럼 목록통관이 안 되는 품목도 이 방식을 따릅니다.'],
            ['buildings', '사업자 통관', '판매용 상품은 사업자등록번호로 통관합니다. 쿠팡 로켓그로스, 네이버 N배송 직출고도 사업자 통관입니다.']
          ]) +
          '<h2 class="g-h">알아 두실 점</h2>' +
          list([
            '세금은 배송비와 별개입니다. 세관에 내는 세금은 포스트윙 배송비에 포함되지 않습니다.',
            '세율은 품목마다 다릅니다. 같은 분류여도 상품에 따라 달라질 수 있습니다.',
            '세금 계산에 쓰는 환율은 세관 고시환율이며, 상품을 살 때 적용된 환율과 다를 수 있습니다.',
            '품목에 따라 개별소비세 같은 다른 세금이 더 붙을 수 있습니다.',
            '받는 곳 주소는 도로명 주소로 적어 주십시오. 지번 주소는 통관이 늦어지는 원인이 됩니다.',
            '품목별 세율과 기준 금액은 관세사가 선적 전에 확인해 안내합니다.'
          ], 'check-circle', true);
      }, next: ['세금이 궁금한 상품 문의', 'help.html', '상품명과 가격을 알려 주시면 관세사가 확인합니다.'] },

    { id: 'banned', name: '수입 금지·주의 품목', intro: '아래 품목은 한국으로 들어올 수 없거나 통관이 막힐 수 있습니다. 신청 전에 확인해 주십시오.',
      html: function () {
        return '<h2 class="g-h" style="margin-top:0">반입이 금지된 품목</h2>' +
          list([
            '야생 동식물, 씨앗, 종자',
            '금괴, 화폐, 수표, 유가증권과 그 위조품',
            '폭발성, 인화성 등 위험한 물품',
            '마약류와 불법 의약품',
            '총기, 도검, 화약류와 그 부품',
            '준 무기류(모의 총기류 등)',
            '성인용품, 음란물 등 사회 풍속을 해치는 물품',
            '식품의약품안전처 수입 불허 의약품과 유해 성분이 든 제품',
            '핵·방사선 물질과 장치',
            '의료기기',
            '상표권, 지식재산권을 침해하는 위조품'
          ], 'prohibit') +
          '<h2 class="g-h">미리 확인이 필요한 품목</h2>' +
          list([
            '식품, 건강기능식품, 농산물(가공이 안 된 것 포함): 성분과 수량에 따라 검역이나 별도 요건이 필요할 수 있습니다.',
            '액체, 분말, 화장품: 목록통관이 안 되고 일반 통관으로 진행될 수 있습니다.',
            '전자담배 등 특수 품목: 별도 보관과 확인이 필요할 수 있습니다.',
            '인증이 필요한 전기·전자·어린이 제품: 선적 전에 관세사가 요건을 확인해 알려 드립니다.',
            '항공 반입이 제한되는 품목: 항공으로 보낼 수 없으면 다른 운송방식을 안내합니다.'
          ], 'warning') +
          '<div class="note note--warn" style="margin-top:20px"><i class="ph ph-warning" aria-hidden="true"></i><span>목록에 없어도 성분에 따라 반입이 막힐 수 있습니다. 판단이 어려우면 신청 전에 상품 링크와 함께 문의해 주십시오.</span></div>';
      }, next: ['반입 가능 여부 문의', 'help.html', '상품 링크를 보내 주시면 확인해 드립니다.'] },

    { id: 'return', name: '교환·반품·폐기', intro: '창고에 도착한 뒤 상품에 문제가 있거나 보내지 않기로 했을 때의 안내입니다.',
      html: function () {
        return '<h2 class="g-h" style="margin-top:0">교환·반품</h2>' +
          steps([
            ['판매자와 먼저 협의', '교환·반품은 중국 판매자가 동의해야 진행됩니다. 동의를 받으신 뒤 신청해 주십시오.'],
            ['반품 신청', '신청 현황의 해당 주문에서 반품할 상품을 골라 반품을 신청합니다. 판매자의 반품 주소와 받는 사람 정보를 함께 적습니다.'],
            ['비용 결제', '반품 대행 수수료와 중국 내 배송비는 결제 후 진행합니다. 금액은 요금 확정 후 안내합니다.'],
            ['반품 완료', '판매자에게 발송되면 반품 완료로 바뀌고, 환불 대상이면 환불이 이어집니다.']
          ]) +
          list(['반품 신청은 센터에 입고완료된 상품만 할 수 있습니다.', '센터에 도착하기 전에는 수취 거절로 돌려보낼 수 없습니다. 도착한 뒤 반품을 신청해 주십시오.', '반품은 한국으로 출발하기 전, 중국 안에서만 진행합니다.'], 'check-circle', true) +
          '<div class="note" style="margin-top:16px"><i class="ph ph-info" aria-hidden="true"></i><span>한국으로 출고된 뒤에는 대행 반품이 어렵고, 직접 해외로 보내셔야 할 수 있습니다.</span></div>' +
          '<h2 class="g-h">폐기·검역</h2>' +
          cards([
            ['trash', '폐기', '반입이 금지된 물품이거나 통관 요건을 맞출 수 없는 상품은 폐기 처분될 수 있습니다. 진행 전에 관세사가 설명해 드립니다.'],
            ['package', '박스 나눔', '통관 과정에서 박스를 나누어 진행해야 하는 경우가 있습니다. 필요하면 먼저 알려 드립니다.'],
            ['magnifying-glass', '검역', '식품, 동식물 관련 상품은 검역을 거칠 수 있습니다. 소요 시간은 상품에 따라 다릅니다.']
          ]);
      }, next: ['반품이 필요한 주문 보기', 'mypage.html', '신청 현황에서 해당 주문을 골라 반품을 신청하세요.'] },
    { id: 'disposal', name: '폐기·검역 안내', intro: '통관이 어려운 상품이 있을 때 진행되는 세 가지 절차입니다. 어느 경우든 관세사가 먼저 설명해 드립니다.',
      html: function () {
        return cards([
          ['trash', '폐기처분', '주문한 상품 모두 또는 일부가 통관 불가한 경우, 해당 상품을 세관 허가 후 통관장에서 폐기합니다. 관세사가 고객님께 설명드린 뒤 관련 서류와 절차를 대행합니다.'],
          ['arrows-split', '카톤분할', '배송 의뢰한 상품 중 일부가 통관 불가한 경우, 불가한 상품만 분리해 내는 과정입니다. 카톤분할을 거쳐 통관 가능한 품목과 불가 품목을 나누어 통관 가능한 상품만 진행합니다. 발생 시 관세사가 설명드린 뒤 서류와 절차를 대행합니다.'],
          ['magnifying-glass', '검역', '해외에서 국내로 수입되는 동물, 식물 또는 그 가공품, 식품 등의 안전성을 판단하기 위한 절차이며 세관 지정 대상 품목에 한해 실시합니다. 이때 발생하는 수수료는 관세사가 설명드린 뒤 서류와 절차를 대행합니다.']
        ]);
      }, next: ['수입 금지 품목 보기', '#banned', '신청 전에 반입 가능한 상품인지 확인해 보세요.'] },

    { id: 'stock', name: '재고 관리 시스템', intro: '중국 창고에 상품을 먼저 보관해 두고, 필요할 때 배송대행 신청서에서 꺼내 보내는 방법입니다.',
      html: function () {
        return steps([
          ['로그인하기', '<a href="login.html">로그인</a>합니다.'],
          ['배송대행 메뉴의 재고 신청으로 이동', '윗메뉴 배송대행 아래의 재고 신청을 누릅니다.'],
          ['재고 신청서 쓰기', '상품 정보를 적고 재고 신청 단추를 눌러 신청을 마칩니다.'],
          ['재고 신청 뒤 마이페이지에서 확인', '신청한 내용을 확인하고, 틀린 부분은 수정 단추로 고칩니다.'],
          ['마이페이지에서 사용 가능 확인', '검수가 끝나 사용 가능 상태가 되었는지 확인하고, 재고번호를 목록에서 확인합니다.'],
          ['재고 소진', '배송대행 신청 중 상품정보 입력에서 재고 불러오기를 누르고, 재고번호와 내용을 확인한 뒤 필요한 수량을 넣어 선택합니다. 재고 정보가 자동으로 채워지면 확인하고 신청을 마칩니다.'],
          ['주문 및 남은 재고 확인', '사용 가능 칸에서 남은 수량을, 재고 주문 내역에서 신청한 주문을 확인합니다.']
        ]);
      }, next: ['재고 신청', 'stock.html', '먼저 보관할 상품을 신청해 두세요.'] },

    { id: 'nodata', name: '노데이터 처리 방법', intro: '노데이터는 어느 신청서에도 연결되지 않은 채 창고에 도착한 화물입니다.',
      html: function () {
        return '<h2 class="g-h" style="margin-top:0">이런 때 생깁니다</h2>' + list([
          '신청서를 쓴 뒤 송장번호를 아직 적지 않았는데 상품이 먼저 도착한 경우',
          '송장번호를 잘못 적은 경우',
          '판매자가 나누어 보내 신청서에 없는 송장번호로 도착한 경우',
          '판매자가 잘못된 송장번호를 등록해 실제 도착한 송장번호와 다른 경우'
        ], 'question') + '<h2 class="g-h">처리 순서</h2>' + steps([
          ['로그인하기', '<a href="login.html">로그인</a>합니다.'],
          ['고객센터의 노데이터로 이동', '<a href="nodata.html">노데이터</a> 화면을 엽니다.'],
          ['검색이나 목록에서 내 화물 찾아 확인', '송장번호로 검색하거나 목록에서 찾고, 눌러서 실사 사진으로 내 물건인지 확인합니다.'],
          ['주문건 확인 뒤 신청서 쓰기', '<a href="apply.html">배송대행 신청</a>에서 신청서를 쓰면 담당자가 연결 작업을 진행하고 정상 처리됩니다.']
        ]);
      }, next: ['노데이터 보기', 'nodata.html', '내 화물이 있는지 찾아 보세요.'] }
  ];

  var tabsEl = $('#g-tabs'), bodyEl = $('#g-body');
  tabsEl.innerHTML = TABS.map(function (t) { return '<a href="#' + t.id + '" role="tab" id="tab-' + t.id + '" aria-controls="panel-' + t.id + '">' + esc(t.name) + '</a>'; }).join('');
  /* 탭 → 관리자 페이지관리 글(slug). 글이 있으면 그것을, 없으면 아래 고정 글을 보임 */
  var SLUG = { delivery: 'guide-delivery', buy: 'guide-buy', tax: 'guide-tax', banned: 'guide-banned', 'return': 'guide-return', disposal: 'disposal', stock: 'stock-system', nodata: 'nodata' };
  /* 관리자 글이 짧은 기본 글(한두 줄)이면 그 아래에 단계·규칙 안내를 이어서 보인다. 관리자가 길게 써 둔 글은 그것만 보인다 */
  function body(t) {
    var h = SLUG[t.id] ? String(PW.pageHtml(SLUG[t.id]) || '').trim() : '';
    if (!h) return t.html();
    var plain = h.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    return '<div class="g-admin">' + h + '</div>' + (plain.length < 400 ? t.html() : '');
  }
  function renderBody() {
    bodyEl.innerHTML = TABS.map(function (t) {
      return '<section class="panel" role="tabpanel" id="panel-' + t.id + '" aria-labelledby="tab-' + t.id + '" hidden>' +
        '<h2 class="panel__title">' + esc(t.name) + '</h2><p class="g-intro">' + esc(t.intro) + '</p>' + body(t) +
        '<div class="g-next"><p>' + esc(t.next[2]) + '</p><a class="btn" href="' + t.next[1] + '">' + esc(t.next[0]) + '</a></div></section>';
    }).join('');
  }
  renderBody();

  function show() {
    var id = location.hash.replace('#', ''), ok = TABS.some(function (t) { return t.id === id; });
    if (!ok) id = TABS[0].id;
    TABS.forEach(function (t) {
      var sel = t.id === id;
      var a = $('#tab-' + t.id); a.setAttribute('aria-selected', String(sel)); if (sel) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      $('#panel-' + t.id).hidden = !sel;
    });
    var cur = $('#tab-' + id); if (cur && cur.scrollIntoView) { try { tabsEl.scrollTo({ left: cur.offsetLeft - 16 }); } catch (e) {} }
  }
  window.addEventListener('hashchange', function () { show(); window.scrollTo(0, 0); });
  show();
  PW.on(function () { renderBody(); show(); });
})();
