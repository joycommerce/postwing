/* 포스트윙 공용 자료 — 설정 확장: 회원등급·센터·요율표·계좌·환율·품목·운송장 대역·부가서비스·관리자·랙 (store.js 뒤에 자동으로 불림)
   이 파일이 더하는 칸(settings): grades[].couponAmt/couponCnt/pointRate/use · centers[].code/unit/use/addr/tel/zip · arrive.(code·addr·tel·zip·methods·use)
     rates[].grade/max · banks · fxCustoms · fxHist · customs{listLimitUsd,usdCny} · customsCats · customsItems[{cat,name,nameEn,nameCn,hs,listOk,airBan,use}] · categories(이름 배열, customsCats 에서 만듦)
     coupangCenters · naverCenters · threePlCenters · addons[].desc/auto · island · parcelExtra · rolePerms · autoIvc · company(상호·사업자·고객센터·shipperEn 인보이스 Shipper)
   db 에 더하는 칸: ivcBands · ivcLog · admins · rackLog · (racks[].use/created) */
(function (root) {
  'use strict';
  var PW = root.PW, U = PW._;
  var COUPANG = ('고양1 광주2 광주4 광주5 김해2 대구6 대구8 동탄1 마장1 목천1 부천1 시흥2 안산2 안성4 안성5 안성8 양산1 용인1 이천1 이천2 이천3 이천4 ' +
    '인천4 인천5 인천14 인천16 인천28 인천30 인천36 창원1 창원3 창원4 천안1 천안2 평택1 호법1 경기광주1 경기광주3 경기광주5').split(' ');
  var EN = { '의류': 'Clothing', '신발': 'Shoes', '가방·잡화': 'Bags & Accessories', '생활용품': 'Household', '주방용품': 'Kitchenware', '가구·인테리어': 'Furniture & Interior', '전자기기': 'Electronics', '완구·취미': 'Toys & Hobby', '문구': 'Stationery', '기타': 'Etc' };
  var DONE = ['OUT_DONE', 'CANCEL', 'EXTRA_PAID', 'EXTRA_WAIT', 'RET_DONE', 'REFUND_DONE', 'TEMP'];
  PW.COUNTRY = { CN: '중국', KR: '대한민국' };
  PW.ROLES = ['대표', 'CS', '센터장', '작업자'];
  PW.ADMIN_MENUS = ['대행종합관리', '미니몰', '회원관리', '게시판관리', '홈페이지관리', '쿠폰관리', 'SMS관리', '환경설정', '랙관리', '통계관리'];
  PW.CARRIERS_KR = PW.KR_CARRIERS;

  function db() { return PW.db; }
  function S() { return PW.db.settings; }
  function pad3(n) { return String(n).padStart(3, '0'); }
  function nat(a, b) { return String(a).localeCompare(String(b), 'ko', { numeric: true }); }
  function fail(why) { return { ok: false, why: why }; }

  /* ================= 처음 자료·빈 칸 채우기 ================= */
  PW.ensure(function (d) {
    var s = d.settings, i;
    // 회원등급
    s.grades.forEach(function (g) {
      // 등업 쿠폰은 couponAmt/couponCnt 가 정본, 회원 쪽(upCouponAmt/upCouponQty)은 같은 값을 거울처럼 따라 감
      if (g.couponAmt === undefined) g.couponAmt = g.upCouponAmt != null ? +g.upCouponAmt || 0 : 0;
      if (g.couponCnt === undefined) g.couponCnt = g.upCouponQty != null ? +g.upCouponQty || 0 : 0;
      if (!s._gradeCpn && !g.couponAmt && !g.couponCnt && g.upCouponAmt) { g.couponAmt = +g.upCouponAmt || 0; g.couponCnt = +g.upCouponQty || 0; }
      g.upCouponAmt = g.couponAmt; g.upCouponQty = g.couponCnt;
      if (g.pointRate === undefined) g.pointRate = 0;
      if (g.use === undefined || g.use === 'Y') g.use = true; else if (g.use === 'N') g.use = false;
    });
    s._gradeCpn = true;
    // 등급 이름·구간을 아름 첫 화면(1레벨·2레벨·3레벨)과 맞춤 — 한 번만
    if (!s._gradeNames) {
      s._gradeNames = true;
      var GN = { '일반': [1, 0, 1], '우수': [2, 2, 10], 'VIP': [3, 11, 999999] };
      s.grades.forEach(function (g) { var x = GN[g.name]; if (x && (g.no === 1 || g.no === 2 || g.no === 3)) { g.name = g.no + '레벨'; g.from = [0, 2, 11][g.no - 1]; g.to = [1, 10, 90][g.no - 1]; } });
    }
    // 3레벨 끝을 아름 값 90 으로(한 번만). 90건을 넘은 회원은 PW.gradeByCount 가 맨 위 구간 등급으로 본다
    if (!s._grade90) { s._grade90 = true; s.grades.forEach(function (g) { if (g.no === 3 && g.name === '3레벨' && g.from === 11 && g.to === 999999) g.to = 90; }); }
    // 센터: 코드·단위·사용 / 도착센터 상세
    s.centers.forEach(function (c) { if (!c.code) c.code = c.id; if (!c.unit) c.unit = 'kg'; if (c.use === undefined) c.use = true; });
    var a = s.arrive; if (!a.code && !s._arriveSeed) { a.code = a.id; a.country = 'KR'; a.addr = a.addr || ''; a.tel = a.tel || '032-000-0000'; a.zip = a.zip || '22300'; a.methods = a.methods || ['SEA', 'AIR']; a.unit = 'kg'; a.use = true; }
    s._arriveSeed = true;
    if (!s.centerSort) s.centerSort = s.centers.map(function (c) { return c.id; }).concat([a.id]);
    // 광저우·이우 (홈페이지 문구와 맞춤, 한 번만)
    if (!s._cityCenters) {
      s._cityCenters = true;
      if (!PW.center('GZ')) s.centers.push({ id: 'GZ', code: 'GZ', name: '광저우 센터', country: 'CN', addr: '广东省广州市白云区 ○○路 00号 POSTWING仓库 (임시)', tel: '000-0000-0001', zip: '510000', methods: ['AIR', 'SEA'], unit: 'kg', use: true });
      if (!PW.center('YW')) s.centers.push({ id: 'YW', code: 'YW', name: '이우 센터', country: 'CN', addr: '浙江省义乌市 ○○路 00号 POSTWING仓库 (임시)', tel: '000-0000-0002', zip: '322000', methods: ['SEA', 'LCL'], unit: 'kg', use: true });
      [['GZ', 'AIR', 6000, 2200, 0.5, 0.5], ['GZ', 'SEA', 5500, 1600, 1, 0.5], ['YW', 'SEA', 5000, 1500, 1, 0.5], ['YW', 'LCL', 22000, 33000, 0.1, 0.1]].forEach(function (r) {
        if (!PW.rate(r[0], r[1])) s.rates.push({ centerId: r[0], methodId: r[1], base: r[2], per: r[3], min: r[4], step: r[5] });
      });
      s.centerSort = s.centerSort.filter(function (x) { return x !== a.id; }).concat(['GZ', 'YW'].filter(function (x) { return s.centerSort.indexOf(x) < 0; }), [a.id]);
    }
    // 센터 번호(아름 화면의 「위해 (5)」 표기)
    var NO = { WH: 5, GZ: 9, YW: 12 }; s.centers.forEach(function (c) { if (!c.no) c.no = NO[c.id] || Math.max.apply(null, [20].concat(s.centers.map(function (x) { return x.no || 0; }))) + 1; }); if (!s.arrive.no) s.arrive.no = 6;
    // 요율 표시 범위
    s.rates.forEach(function (r) { if (!r.max) r.max = r.methodId === 'LCL' ? 3 : 30; });
    // 입금계좌
    if (!s.banks) { s.banks = [{ id: 'bk1', bank: '기업은행', no: '000-000000-00-000', holder: '(주)포스트윙', use: true }]; }
    // 환율
    if (!s.fxCustoms) s.fxCustoms = [{ id: 'fc1', cur: 'CNY', date: '2026-11-22', rate: 201.42 }, { id: 'fc2', cur: 'CNY', date: '2026-11-15', rate: 200.1 }];
    if (!s.fxHist) s.fxHist = [{ id: 'fh1', cur: 'CNY', from: '2025-07-01', rate: 190, at: '2025-07-01 09:00' }, { id: 'fh2', cur: 'CNY', from: '2026-01-01', rate: s.fx.CNY || 195, at: '2026-01-01 09:00' }];
    if (!s.customs) s.customs = { listLimitUsd: 150, usdCny: 6.85 };
    // 통관 카테고리·품목
    if (!s.customsCats) s.customsCats = s.categories.map(function (n, k) { return { id: 'cc' + (k + 1), name: n, nameEn: EN[n] || n, use: true }; });
    if (!s.customsItems) {
      var it = function (cat, name, en, cn, hs, o) { o = o || {}; return { id: U.uid('ci'), cat: cat, name: name, nameEn: en, nameCn: cn, hs: hs, listOk: o.listOk !== false, airBan: !!o.airBan, use: true }; };
      s.customsItems = [
        it('의류', '니트 가디건', 'Knit cardigan', '针织开衫', '6110.20'), it('의류', '원피스', 'Dress', '连衣裙', '6204.43'), it('의류', '티셔츠', 'T-shirt', 'T恤', '6109.10'),
        it('신발', '샌들', 'Sandals', '凉鞋', '6402.99'), it('신발', '운동화', 'Sneakers', '运动鞋', '6404.11'),
        it('가방·잡화', '가방', 'Bag', '包', '4202.22'), it('가방·잡화', '머리띠', 'Hair band', '发带', '9615.19'),
        it('생활용품', '수납 바구니', 'Storage basket', '收纳篮', '3924.90'), it('생활용품', '보조배터리', 'Power bank', '充电宝', '8507.60', { airBan: true }),
        it('주방용품', '머그컵', 'Mug', '马克杯', '6912.00'), it('주방용품', '원목 트레이', 'Wood tray', '木托盘', '4419.90'),
        it('가구·인테리어', '스탠드 조명', 'Floor lamp', '落地灯', '9405.20'), it('가구·인테리어', '러그', 'Rug', '地毯', '5703.90'),
        it('전자기기', '블루투스 키보드', 'Bluetooth keyboard', '蓝牙键盘', '8471.60'), it('전자기기', '휴대폰 케이스', 'Phone case', '手机壳', '3926.90'),
        it('완구·취미', '캠핑 의자', 'Camping chair', '露营椅', '9401.79'), it('문구', '노트', 'Notebook', '笔记本', '4820.10'),
        it('기타', '통관품목선택필요', 'Select item', '请选择品目', '9999.99'), it('기타', '가공식품', 'Processed food', '加工食品', '2106.90', { listOk: false })
      ];
    }
    s.customsItems.forEach(function (i) { if (!i.no) i.no = 347 + s.customsItems.indexOf(i); });
    syncCats();
    // 직출고 센터
    if (!s.coupangCenters) s.coupangCenters = COUPANG.map(function (n) { return { id: U.uid('cp'), name: n, addr: '', use: true }; });
    if (!s.naverCenters) s.naverCenters = [{ id: U.uid('nv'), name: 'N배송 김포센터', addr: '경기 김포시 (임시)', use: true }, { id: U.uid('nv'), name: 'N배송 이천센터', addr: '경기 이천시 (임시)', use: true }];
    if (!s.threePlCenters) s.threePlCenters = [{ id: U.uid('tp'), name: '3PL 창고 (직접 입력)', addr: '', use: true }];
    // 부가서비스
    s.addons.forEach(function (x) {
      if (x.desc === undefined) x.desc = '';
      if (x.auto === undefined) x.auto = { MULTIBOX: 'boxes', ISLAND: 'island', BIZ_CUSTOMS: 'biz' }[x.code] || '';
    });
    // 간이통관 2종 + 묶음(검수·포장·제거·통관·기타)과 같이 못 켜는 코드 (고객 신청서가 읽음)
    // 처음 한 번만 넣는다(settings._addonBase). 읽을 때마다 넣으면 관리자가 지운 항목이 새로고침마다 되살아난다
    if (!s._addonBase) {
      s._addonBase = true;
      var has = function (code) { return s.addons.some(function (x) { return x.code === code; }); };
      if (!has('SIMPLE_CUSTOMS')) s.addons.push({ code: 'SIMPLE_CUSTOMS', name: '간이통관', price: 3000, perQty: false, pick: true, desc: '', auto: '' });
      if (!has('SIMPLE_CUSTOMS_SELF')) s.addons.push({ code: 'SIMPLE_CUSTOMS_SELF', name: '간이통관(본인선택)', price: 3000, perQty: false, pick: true, desc: '', auto: '' });
      if (!has('PALLET')) s.addons.push({ code: 'PALLET', name: '일회용 파렛트', price: 10000, perQty: true, pick: true, desc: '쿠팡·네이버 센터 입고용 일회용 파렛트 (1개당)', auto: '' });
      if (!has('BOX_CHANGE')) s.addons.push({ code: 'BOX_CHANGE', name: '박스 교체', price: 0, perQty: false, pick: true, desc: '여분 박스 동봉 시 무료', auto: '' });
      if (!has('BOX_SHAPE')) s.addons.push({ code: 'BOX_SHAPE', name: '박스성형', price: 0, perQty: false, pick: false, desc: '', auto: '' });
      if (!has('CUSTOMS_FEE')) s.addons.push({ code: 'CUSTOMS_FEE', name: '통관수수료', price: 0, perQty: false, pick: false, desc: '', auto: '' });
    }
    var GRP = { PALLET: '포장옵션', BOX_CHANGE: '포장옵션', BOX_SHAPE: '포장옵션', CUSTOMS_FEE: '통관옵션', INSPECT: '검수옵션', INSPECT_PRO: '검수옵션', PHOTO: '검수옵션', REPACK: '포장옵션', MULTIBOX: '포장옵션', UNBOX: '제거옵션', LABEL_OFF: '제거옵션', SIMPLE_CUSTOMS: '통관옵션', SIMPLE_CUSTOMS_SELF: '통관옵션', BIZ_CUSTOMS: '통관옵션', ISLAND: '기타옵션' };
    var NOT = { INSPECT: ['INSPECT_PRO'], INSPECT_PRO: ['INSPECT'], SIMPLE_CUSTOMS: ['SIMPLE_CUSTOMS_SELF', 'BIZ_CUSTOMS'], SIMPLE_CUSTOMS_SELF: ['SIMPLE_CUSTOMS', 'BIZ_CUSTOMS'], BIZ_CUSTOMS: ['SIMPLE_CUSTOMS', 'SIMPLE_CUSTOMS_SELF'] };
    s.addons.forEach(function (x) { if (x.group === undefined) x.group = GRP[x.code] || '기타옵션'; if (x.not === undefined) x.not = NOT[x.code] || []; });
    // 도서산간·택배 추가비용
    if (!s.island) s.island = [{ id: 'is1', zip: '63000', zipTo: '63644', region: '제주특별자치도', fee: 4000 }, { id: 'is2', zip: '40200', zipTo: '40240', region: '경북 울릉군', fee: 6000 }];
    if (!s.parcelExtra) s.parcelExtra = [
      { id: 'pe1', kind: 'kw', from: 20, to: 30, fee: 15000 }, { id: 'pe2', kind: 'kw', from: 30, to: 50, fee: 22000 }, { id: 'pe3', kind: 'kw', from: 50, to: 100, fee: 38000 },
      { id: 'pe4', kind: 'kv', from: 160, to: 200, fee: 15000 }, { id: 'pe5', kind: 'kv', from: 200, to: 250, fee: 25000 }];
    // 권한표
    if (!s.rolePerms) s.rolePerms = { '대표': PW.ADMIN_MENUS.slice(), 'CS': ['대행종합관리', '미니몰', '회원관리', '게시판관리', 'SMS관리', '쿠폰관리'], '센터장': ['대행종합관리', '회원관리', '랙관리', '통계관리'], '작업자': ['대행종합관리', '랙관리'] };
    // 기본 정보
    var co = s.company; ['ceo', 'bizNo', 'ecomNo', 'addr', 'tel', 'email', 'csTel', 'csHours', 'csKakao', 'shipperEn'].forEach(function (k) { if (co[k] === undefined) co[k] = ''; });   // shipperEn: 인보이스·위해 매니페스트의 Shipper(영문, 매니·인패킹 창에서도 저장)
    // 처음 자료일 때 한 번만 넣는다(settings._coSeed). 빈 값은 '관리자가 비운 것'이므로 다시 채우지 않는다(대표자를 비우고 저장하면 7칸이 가짜 값으로 바뀌던 오류)
    if (!s._coSeed) {
      s._coSeed = true;
      if (!co.ceo && !co.bizNo && !co.addr && !co.tel && !co.email && !co.csTel && !co.csHours) { co.addr = '인천광역시'; co.csHours = '평일 10:00 ~ 18:00 (점심 12:30 ~ 13:30)'; }
    }
    // 12/14 대표 지시: 사업자번호·주소 자리 값(000-00-00000 · 서울특별시 ○○구)이 남아 있으면 실제 값으로
    // 12/16 밤샘 시험 T085: 가짜 자리 값(대표자명 · 02-000-0000 · 1600-0000 · help@postwing.example)이 고객 화면 바닥에 그대로 보임 → 비워서 그 줄을 숨김(실제 값은 설정 > 기본정보에서)
    if (!s._coBlank1224) { s._coBlank1224 = true; co.ceo = ''; co.bizNo = ''; }   // 12/24 대표 지시: 대표자·사업자등록번호를 한 번 비움(법인 사업자등록이 나오면 설정 > 기본정보에서 다시 넣음)
    if (co.ceo === '대표자명') co.ceo = '';
    if (co.tel === '02-000-0000') co.tel = '';
    if (co.csTel === '1600-0000') co.csTel = '';
    if (/@postwing\.example$/.test(co.email || '')) co.email = '';
    if (co.bizNo === '000-00-00000') co.bizNo = '';
    if (/○○/.test(co.addr || '')) co.addr = '인천광역시';
    // 국내 운송장 대역
    if (s.autoIvc === undefined) s.autoIvc = { on: true, carrier: '' };
    if (s.buyFeePromo === undefined) s.buyFeePromo = true;   // 9차(s7): 결제대행 수수료 0% 오픈 특가(고객 화면 안내와 같게) — 끄면 등급 수수료
    if (!d.ivcBands) {
      var b = function (no, c, m, car, ti, bg, en) { return { id: 'iv' + no, no: no, title: ti, centerId: c, methodId: m, carrier: car, begin: bg, end: en, used: 0, use: true, created: PW.today() }; };
      d.ivcBands = [b(1, 'WH', 'SEA', 'CJ대한통운', '위해 해운 기본 대역', '500000100001', '500000100500'), b(2, 'WH', 'AIR', 'CJ대한통운', '위해 항공 기본 대역', '500000200001', '500000200300'),
        b(3, 'WH', 'LCL', 'CJ대한통운', '위해 LCL 기본 대역', '500000300001', '500000300100'), b(4, 'GZ', 'AIR', 'CJ대한통운', '광저우 항공 대역', '500000400001', '500000400200'),
        b(5, 'GZ', 'SEA', 'CJ대한통운', '광저우 해운 대역', '500000500001', '500000500200'), b(6, 'YW', 'SEA', 'CJ대한통운', '이우 해운 대역', '500000600001', '500000600200'), b(7, 'YW', 'LCL', 'CJ대한통운', '이우 LCL 대역', '500000700001', '500000700100')];
    }
    if (!d.ivcLog) d.ivcLog = [];
    // 12/7: 예전 대역(fmt 없음)은 「시작 번호 + 쓴 수」를 그대로 내줬음. 처음·끝이 끝자리 규칙에 맞는 CJ·한진 대역은 이제 맞는 번호만 내므로,
    //       이미 내준 마지막 번호 뒤부터 이어지게 쓴 수(used)를 바꿈(같은 번호를 다시 내지 않게). 규칙과 안 맞는 대역(기본 예시 대역 등)은 예전 그대로
    d.ivcBands.forEach(function (b) {
      if (b.fmt) return; b.fmt = 2;
      var sp = PW.bandSpec(b); if (sp.mode !== 'full' || !(b.used > 0)) return;
      var last = +b.begin + b.used - 1, s = Math.floor(last / 10), r = PW.krNoRule(b.carrier); if (s * 10 + s % r.mod > last) s--;   // 예전에 내준 마지막 번호 이하의 맞는 번호까지는 쓴 것으로
      b.usedOld = b.used; b.used = Math.max(0, Math.min(sp.total, s - sp.from + 1));
    });
    // 관리자 계정
    if (!d.admins) {
      d.admins = [{ id: 'ad1', loginId: 'admin', name: '관리자', role: '대표', centerIds: [], use: true, created: PW.today() },
        { id: 'ad2', loginId: 'wangfang', name: '王芳', role: '작업자', centerIds: ['WH'], use: true, created: PW.today() },
        { id: 'ad3', loginId: 'liqiang', name: '李强', role: '작업자', centerIds: ['WH'], use: true, created: PW.today() },
        { id: 'ad4', loginId: 'cs1', name: 'CS담당', role: 'CS', centerIds: [], use: true, created: PW.today() }];
    }
    syncWorkers();
    syncBanks(true); syncFx();
    // 랙
    d.racks.forEach(function (r) { if (r.kind === '노데이타') r.kind = '노데이터'; if (r.use === undefined) r.use = true; if (!r.created) r.created = PW.today(); });
    if (!s._rackCenters) {   // 광저우·이우 센터에 랙이 한 칸도 없어 그 센터 주문을 입고완료할 수 없던 것 — 랙이 0칸일 때 한 번만 기본 칸을 넣음
      s._rackCenters = true;
      [['GZ', 'G'], ['YW', 'Y']].forEach(function (c) {
        if (!s.centers.some(function (x) { return x.id === c[0]; }) || d.racks.some(function (r) { return r.centerId === c[0]; })) return;
        [['A', '일반'], ['C', '노데이터']].forEach(function (z) {
          for (var k = 1; k <= 8; k++) { var code = c[1] + z[0] + '-' + pad3(k); if (!d.racks.some(function (r) { return r.code === code; })) d.racks.push({ code: code, centerId: c[0], kind: z[1], size: k <= 4 ? '소' : k <= 6 ? '중' : '대', use: true, created: PW.today() }); }
        });
      });
    }
    if (!s._rackStock) {   // 5차: 재고 랙이 한 칸도 없는 센터에 기본 재고 랙 8칸(소 4 · 중 2 · 대 2)을 한 번만 넣음(아름: 센터마다 일반·노데이타·재고). 관리자가 지우면 다시 생기지 않음
      s._rackStock = true;
      [['WH', 'S'], ['GZ', 'GS'], ['YW', 'YS']].forEach(function (c) {
        if (!s.centers.some(function (x) { return x.id === c[0]; }) || d.racks.some(function (r) { return r.centerId === c[0] && r.kind === '재고'; })) return;
        if (d.racks.some(function (r) { return String(r.code).replace(/-\d+$/, '') === c[1]; })) return;   // 같은 랙코드를 이미 다른 쓰임으로 쓰는 중이면 넣지 않음
        for (var k = 1; k <= 8; k++) d.racks.push({ code: c[1] + '-' + pad3(k), centerId: c[0], kind: '재고', size: k <= 4 ? '소' : k <= 6 ? '중' : '대', use: true, created: PW.today() });
      });
    }
    if (!d.rackLog) {
      d.rackLog = [];
      d.orders.forEach(function (o) { if (o.rack && activeOrder(o)) d.rackLog.push({ id: U.uid('rl'), no: d.rackLog.length + 1, at: o.updated || PW.now(), rack: o.rack, from: '', kind: '등록', orderId: o.id, tracking: (o.items[0] || {}).tracking || '', stockNo: '', nodataNo: '', actor: '시스템' }); });
      d.nodata.forEach(function (n, k) { if (n.rack && n.state === 'OPEN') d.rackLog.push({ id: U.uid('rl'), no: d.rackLog.length + 1, at: n.at, rack: n.rack, from: '', kind: '등록', orderId: '', tracking: n.tracking, stockNo: '', nodataNo: String(k + 1), actor: n.worker || '시스템' }); });
    }
    if (!d.ivcMiss) d.ivcMiss = [];
  });

  /* ================= 목록 공통 저장·삭제 ================= */
  var HOST = { banks: 's', fxCustoms: 's', fxHist: 's', customsItems: 's', customsCats: 's', addons: 's', island: 's', parcelExtra: 's', coupangCenters: 's', naverCenters: 's', threePlCenters: 's', admins: 'd' };
  function arr(name) { if (!Object.prototype.hasOwnProperty.call(HOST, name)) return null; return (HOST[name] === 's' ? S() : db())[name]; }   // 9차(s2): 정해 둔 목록만(회원·주문·장부 같은 자료는 못 씀)
  var PFX = { banks: 'bk', fxCustoms: 'fc', fxHist: 'fh', customsItems: 'ci', customsCats: 'cc', island: 'is', parcelExtra: 'pe', coupangCenters: 'cp', naverCenters: 'nv', threePlCenters: 'tp', admins: 'ad' };
  var VALID = {
    banks: function (r) { if (!r.bank || !r.no || !r.holder) return '은행·계좌번호·예금주를 모두 적어 주십시오'; var dn = String(r.no).replace(/\D/g, ''); if (S().banks.some(function (b) { return b.id !== r.id && b.bank === r.bank && String(b.no).replace(/\D/g, '') === dn; })) return '이미 등록된 계좌입니다'; },   // 9차(s7)
    fxCustoms: function (r) { if (!(+r.rate > 0)) return '환율을 적어 주십시오'; if (!r.date) return '기준일을 골라 주십시오'; },
    fxHist: function (r) { if (!(+r.rate > 0)) return '적용 환율을 적어 주십시오'; if (!r.from) return '적용 시작일을 골라 주십시오'; var gc = (!r.cur || r.cur === 'CNY') && PW.fxCustomsNow ? PW.fxCustomsNow('CNY') : 0; if (gc > 0 && +r.rate <= gc) return '적용 환율(' + r.rate + ')이 관세청 고시환율(' + gc + ')보다 높아야 합니다. 같거나 낮으면 구매대행에서 손해가 납니다'; },
    customsItems: function (r) { if (!r.name) return '품목 이름을 적어 주십시오'; if (S().customsItems.some(function (i) { return i.id !== r.id && i.cat === r.cat && String(i.name).trim() === String(r.name).trim(); })) return '같은 카테고리에 같은 이름의 품목이 있습니다';   /* 9차(s7) */ if (!r.cat) return '카테고리를 골라 주십시오'; if (r.hs && !/^\d{4}(\.\d{2}(\.\d{2,4})?|\d{2,6})?$/.test(String(r.hs).trim())) return 'HS CODE 는 숫자와 점(예 6110.20)으로 적어 주십시오'; },
    customsCats: function (r, old) { if (!r.name) return '카테고리 이름을 적어 주십시오'; if (S().customsCats.some(function (c) { return c.name === r.name && c.id !== r.id; })) return '같은 이름의 카테고리가 있습니다'; },
    addons: function (r, old) {
      if (!r.code || !/^[A-Z0-9_]+$/.test(r.code)) return '코드는 영문 대문자·숫자·밑줄로 적어 주십시오'; if (!r.name) return '이름을 적어 주십시오'; if (!(+r.price >= 0)) return '요금을 적어 주십시오';
      if (!old && PW.addon(r.code)) return '이미 있는 코드입니다';
    },
    island: function (r) { if (!/^\d{5}$/.test(r.zip) || (r.zipTo && !/^\d{5}$/.test(r.zipTo))) return '우편번호는 숫자 5자리입니다'; if (r.zipTo && r.zipTo < r.zip) return '끝 우편번호가 시작보다 작습니다'; if (!(+r.fee >= 0)) return '금액을 적어 주십시오'; },
    parcelExtra: function (r) { if (!(+r.to > +r.from)) return '종료 값이 시작 값보다 커야 합니다'; if (!(+r.fee >= 0)) return '추가비용을 적어 주십시오'; },
    coupangCenters: function (r) { if (!r.name) return '센터 이름을 적어 주십시오'; }, naverCenters: function (r) { if (!r.name) return '센터 이름을 적어 주십시오'; }, threePlCenters: function (r) { if (!r.name) return '센터 이름을 적어 주십시오'; },
    admins: function (r) {
      if (!r.loginId || !r.name) return '아이디와 이름을 적어 주십시오';
      if (db().admins.some(function (a) { return a.loginId === r.loginId && a.id !== r.id; })) return '이미 있는 아이디입니다';
      if (PW.ROLES.indexOf(r.role) < 0) return '관리자 등급을 골라 주십시오';
      var others = db().admins.filter(function (a) { return a.id !== r.id && a.role === '대표' && a.use; });
      if (!others.length && (r.role !== '대표' || !r.use)) return '사용 중인 대표 계정이 하나는 있어야 합니다';
    }
  };
  PW.rowSave = function (name, row) {
    var a = arr(name); if (!a) return fail('알 수 없는 목록');
    var idf = name === 'addons' ? 'code' : 'id', old = row[idf] ? a.filter(function (x) { return x[idf] === row[idf]; })[0] : null;
    if (name === 'addons') {   // 9차(s7): 새로 등록(_orig 빈칸)하거나 코드를 바꿀 때 이미 있는 코드면 덮어쓰지 않고 거부
      var orig = row._orig || ''; delete row._orig;
      if (!orig && old) return fail('이미 있는 코드입니다 (' + old.code + ' ' + (old.name || '') + ')');
      if (orig && orig !== row.code && old) return fail('이미 있는 코드입니다 (' + old.code + ' ' + (old.name || '') + ')');
      if (orig) old = PW.addon(orig);
    }
    if (!old && !row[idf] && name !== 'addons') row[idf] = U.uid(PFX[name] || 'x');
    var why = VALID[name] && VALID[name](row, old); if (why) return fail(why);
    if (name === 'customsCats' && old && old.name !== row.name) S().customsItems.forEach(function (i) { if (i.cat === old.name) i.cat = row.name; });
    if (name === 'customsItems' && !S().customsCats.some(function (c) { return c.name === row.cat; })) S().customsCats.push({ id: U.uid('cc'), name: row.cat, nameEn: EN[row.cat] || row.cat, use: true });
    if (name === 'admins' && !old) row.created = PW.today();
    if (name === 'customsItems' && !old) row.no = Math.max.apply(null, [346].concat(S().customsItems.map(function (i) { return i.no || 0; }))) + 1;
    if (old) Object.keys(row).forEach(function (k) { old[k] = row[k]; }); else a.push(row);
    syncAll(); PW.save();
    var res = { ok: true, row: old || row };
    if (name === 'banks' && !PW.usedBanks().length) res.warn = '사용 중인 입금계좌가 없습니다. 고객 예치금·결제 화면에 입금 계좌가 나오지 않습니다';
    return res;
  };
  PW.rowDelete = function (name, id) {
    var a = arr(name); if (!a) return fail('알 수 없는 목록');
    var idf = name === 'addons' ? 'code' : 'id', row = a.filter(function (x) { return x[idf] === id; })[0]; if (!row) return fail('찾을 수 없습니다');
    if (name === 'addons' && ['MULTIBOX', 'ISLAND', 'BIZ_CUSTOMS'].indexOf(id) >= 0) return fail('자동 계산에 쓰이는 기본 서비스는 지울 수 없습니다(신청서 노출만 끌 수 있습니다)');
    if (name === 'addons') {   // 진행 중인 주문이 쓰는 항목은 지우지 않는다(주문보기 부가서비스 칸이 비고 청구 때 이름·요금을 못 찾음)
      var users = db().orders.filter(function (o) { return activeOrder(o) && (o.addons || []).some(function (x) { return x.code === id; }); });
      if (users.length) return { ok: false, inUse: users.length, orderIds: users.map(function (o) { return o.id; }), why: '진행 중인 주문 ' + users.length + '건(' + users.slice(0, 3).map(function (o) { return o.id; }).join(', ') + (users.length > 3 ? ' 외' : '') + ')이 쓰는 부가서비스라 지울 수 없습니다. 신청서 노출을 꺼 주십시오' };
    }
    if (name === 'customsCats' && S().customsItems.some(function (i) { return i.cat === row.name; })) return fail('이 카테고리에 품목이 있어 지울 수 없습니다');
    if ((name === 'fxHist' || name === 'fxCustoms') && a.filter(function (x) { return x.cur === row.cur; }).length < 2) return fail('이력이 하나는 남아 있어야 합니다');
    if (name === 'admins') { var left = a.filter(function (x) { return x.id !== id && x.role === '대표' && x.use; }); if (row.role === '대표' && !left.length) return fail('마지막 대표 계정은 지울 수 없습니다'); }
    var i = a.indexOf(row); a.splice(i, 1); syncAll(); PW.save();
    var res = { ok: true };
    if (name === 'banks' && !PW.usedBanks().length) res.warn = '사용 중인 입금계좌가 없습니다. 고객 예치금·결제 화면에 입금 계좌가 나오지 않습니다';   // 저장(rowSave) 때와 같은 경고 — 화면이 res.warn 을 보여 준다
    return res;
  };

  function syncAll() { syncCats(); syncWorkers(); syncBanks(); syncFx(); }
  function syncCats() { var s = S(); if (s.customsCats) s.categories = s.customsCats.filter(function (c) { return c.use !== false; }).map(function (c) { return c.name; }); }
  function syncWorkers() {
    var d = db(), w = (d.admins || []).filter(function (a) { return a.use && a.role !== 'CS'; }).map(function (a) { return a.name; });
    S().workers = w.length ? w : ['관리자'];
    // 작업자 이름 → 아이디(작업자통계 아이디 검색·엑셀이 읽음). 관리자를 등록·수정할 때마다 맞춘다(전에는 새로고침해야 들어갔음)
    var ids = S().workerIds = S().workerIds || {};
    (d.admins || []).forEach(function (a) { if (a.name && a.loginId) ids[a.name] = a.loginId; });
  }
  function syncBanks(keep) {
    var s = S(), used = (s.banks || []).filter(function (b) { return b.use; });
    if (keep && !used.length) return;
    s.company.bank = used.map(function (b) { return b.bank + ' ' + b.no + ' ' + b.holder; }).join(' / ');
  }
  PW.usedBanks = function () { return S().banks.filter(function (b) { return b.use; }); };
  /* 적용환율: 오늘 이전에 시작한 가장 늦은 줄의 값을 settings.fx 로 */
  function syncFx() {
    var s = S(), t = PW.today(), by = {};
    (s.fxHist || []).forEach(function (h) { if (h.from <= t && (!by[h.cur] || h.from > by[h.cur].from || (h.from === by[h.cur].from && h.at > by[h.cur].at))) by[h.cur] = h; });
    Object.keys(by).forEach(function (c) { s.fx[c] = +by[c].rate; });
  }
  PW.syncFx = function () { syncFx(); PW.save(); };
  PW.fxLatest = function (list, dateKey, cur) { return (S()[list] || []).filter(function (h) { return h.cur === cur && (list === 'fxCustoms' || h[dateKey] <= PW.today()); }).sort(function (a, b) { return String(b[dateKey]).localeCompare(String(a[dateKey])); })[0]; };

  /* ================= 회원등급 ================= */
  PW.saveGrade = function (g) {
    var s = S(), old = g.no ? s.grades.filter(function (x) { return x.no === +g.no; })[0] : null;
    if (!g.name) return fail('등급 이름을 적어 주십시오');
    if (s.grades.some(function (x) { return x !== old && String(x.name).trim() === String(g.name).trim(); })) return fail('같은 이름의 등급이 있습니다');   // 9차(s7)
    if (!(+g.from >= 0) || !(+g.to >= +g.from)) return fail('배송건수 구간을 확인해 주십시오');
    if (!(+g.buyFee >= 0 && +g.buyFee <= 100) || !(+g.pointRate >= 0 && +g.pointRate <= 100)) return fail('수수료·적립률은 0~100 사이입니다');
    var clash = s.grades.filter(function (x) { return x !== old && x.use !== false && g.use !== false && !(+g.to < x.from || +g.from > x.to); })[0];
    if (clash) return fail('배송건수 구간이 「' + clash.name + '」(' + clash.from + '~' + clash.to + ')과 겹칩니다');
    var row = { no: old ? old.no : Math.max.apply(null, [0].concat(s.grades.map(function (x) { return x.no; }))) + 1, name: g.name, from: +g.from, to: +g.to, buyFee: +g.buyFee, couponAmt: +g.couponAmt || 0, couponCnt: +g.couponCnt || 0, pointRate: +g.pointRate || 0, use: g.use !== false };
    row.upCouponAmt = row.couponAmt; row.upCouponQty = row.couponCnt;
    if (old) Object.keys(row).forEach(function (k) { old[k] = row[k]; }); else s.grades.push(row);
    s.grades.sort(function (a, b) { return a.no - b.no; }); PW.save(); return { ok: true, grade: row };
  };
  /* 배송건수에 맞는 사용 중 등급(사용안함은 제외). 회원 파일의 같은 이름 함수는 use 가 'N' 글자일 때만 걸러서 true/false 로 저장한 설정을 못 읽음 */
  PW.gradeByCount = function (n) {
    var hit = null, top = null;
    (S().grades || []).forEach(function (g) { if (g.use === false || g.use === 'N') return; if (n >= g.from && n <= g.to) hit = g; if (!top || g.to > top.to) top = g; });
    return hit || (top && n > top.to ? top : null);   // 맨 위 구간 끝(아름 3레벨 90건)을 넘으면 맨 위 등급 그대로
  };
  PW.deleteGrade = function (no) {
    var s = S(); if (db().members.some(function (m) { return m.grade === no; })) return fail('이 등급의 회원이 있어 지울 수 없습니다');
    if (s.grades.length < 2) return fail('등급이 하나는 있어야 합니다');
    s.grades = s.grades.filter(function (g) { return g.no !== no; }); s.rates = s.rates.filter(function (r) { return r.grade !== no; }); PW.save(); return { ok: true };
  };

  /* ================= 센터 ================= */
  PW.saveCenter = function (c, isArrive) {
    var s = S(); if (!c.name || !c.code) return fail('센터 이름과 코드를 적어 주십시오');
    if (!c.methods || !c.methods.length) return fail('운송방식을 하나 이상 고르십시오');
    var code = String(c.code).toUpperCase().replace(/[^A-Z0-9]/g, ''); if (!code) return fail('코드는 영문·숫자로 적어 주십시오');
    var body = { name: c.name, code: code, country: c.country || 'CN', addr: c.addr || '', tel: c.tel || '', zip: c.zip || '', recv: c.recv || '', methods: c.methods.slice(), unit: 'kg', use: c.use !== false };
    if (isArrive) { Object.keys(body).forEach(function (k) { s.arrive[k] = body[k]; }); PW.save(); return { ok: true }; }
    var old = c.id ? PW.center(c.id) : null;
    if (!old && PW.center(code)) return fail('이미 있는 센터 코드입니다');
    /* 9차(s7): 요율이 하나도 없는 센터는 고객 화면에 나오면 배송비가 0원 → 요율을 넣기 전에는 사용으로 둘 수 없음(새 센터는 미사용으로 저장) */
    var hasRate = (S().rates || []).some(function (r) { return r.centerId === (old ? old.id : code); });
    if (body.use && !hasRate) { if (old) return fail('이 센터에는 배송비요율이 없습니다. 배송비요율을 먼저 등록한 뒤 사용으로 바꾸십시오'); body.use = false; }
    if (old) Object.keys(body).forEach(function (k) { old[k] = body[k]; }); else { body.id = code; body.no = Math.max.apply(null, [20].concat(s.centers.map(function (x) { return x.no || 0; }))) + 1; s.centers.push(body); s.centerSort.splice(s.centerSort.length - 1, 0, code); }
    PW.save(); return { ok: true, isNew: !old, warn: old ? '' : (body.use ? '' : '요율이 없어 「미사용」으로 저장했습니다. 배송비요율을 등록한 뒤 사용으로 바꾸십시오. ') + '새 센터에는 배송비요율·운송장 대역폭·랙이 아직 없습니다. 만들기 전에는 요금이 0원으로 계산됩니다' };
  };
  /* 발송센터 목록. PW.centers() 전부 / PW.centers({all:false}) 사용 중인 것만 (고객 화면은 이쪽) */
  PW.centers = function (opt) { var l = S().centers.slice(); if (opt && opt.all === false) l = l.filter(function (c) { return c.use !== false; }); return l; };
  PW.deleteCenter = function (id) {
    var s = S(); if (db().orders.some(function (o) { return o.centerId === id; })) return fail('이 센터의 주문이 있어 지울 수 없습니다. 사용 안 함으로 바꿔 주십시오');
    if (s.centers.length < 2) return fail('발송센터가 하나는 있어야 합니다');
    s.centers = s.centers.filter(function (c) { return c.id !== id; }); s.rates = s.rates.filter(function (r) { return r.centerId !== id; });
    s.centerSort = s.centerSort.filter(function (x) { return x !== id; }); PW.save(); return { ok: true };
  };
  PW.sortCenters = function (ids) {
    var s = S(); s.centerSort = ids.slice();
    s.centers.sort(function (a, b) { return ids.indexOf(a.id) - ids.indexOf(b.id); }); PW.save();
  };
  /* 9차(s7): 회원에게 지금 적용할 구매대행 수수료(%) — 오픈 특가 중이면 0, 아니면 등급 수수료 */
  PW.buyFeeOf = function (m) { var s = S(); if (s.buyFeePromo) return 0; var g = (s.grades || []).filter(function (x) { return m && x.no === m.grade; })[0]; return g ? +g.buyFee || 0 : 8; };
  PW.centerList = function () { var s = S(); return s.centerSort.map(function (id) { return id === s.arrive.id ? Object.assign({ kind: 'arrive' }, s.arrive) : Object.assign({ kind: 'send' }, PW.center(id)); }).filter(function (c) { return c.id; }); };

  /* ================= 배송비 요율 (식: base + per × 적용무게, 등급별 줄은 rates[].grade) ================= */
  var _rate = PW.rate;
  PW.rate = function (centerId, methodId, grade) {
    if (grade == null) grade = PW._grade;
    if (grade == null) { try { var me = PW.me(); if (me) grade = me.grade; } catch (e) { /* 관리자 쪽은 로그인 없음 */ } }
    var list = S().rates.filter(function (r) { return r.centerId === centerId && r.methodId === methodId; });
    var hit = grade != null ? list.filter(function (r) { return r.grade === grade; })[0] : null;
    var common = list.filter(function (r) { return r.grade == null; })[0];
    if (hit || common) return hit || common;
    // 등급별 줄만 있는데 이 등급의 줄이 없으면 다른 등급 요율을 빌려 쓰지 않음(요율 없음)
    return grade != null && list.length && list.every(function (r) { return r.grade != null; }) ? undefined : list[0];
  };
  var _calc = PW.calcFee;
  function withGrade(g, fn) { var old = PW._grade; PW._grade = g; try { return fn(); } finally { PW._grade = old; } }
  PW.calcFee = function (q) {
    var g = q && (q.grade != null ? q.grade : q.memberId ? (PW.member(q.memberId) || {}).grade : null);
    var res = g == null ? _calc.apply(PW, arguments) : withGrade(g, (function (args) { return function () { return _calc.apply(PW, args); }; })(arguments));
    // 요율표 끝(종료무게)을 넘은 무게는 계산은 하되 표시를 붙여 화면이 알릴 수 있게 함
    try { var rt = res && q && PW.rate(q.centerId, q.methodId, g); if (rt && rt.max && res.applyW > rt.max + 1e-9) res.overMax = { max: rt.max, applyW: res.applyW }; } catch (e) { /* 표시만 */ }
    return res;
  };
  /* 등급 줄이 따로 없으면 공통 줄. 표로 펼침 */
  PW.rateTable = function (centerId, methodId, grade) {
    var r = PW.rate(centerId, methodId, grade == null ? -1 : grade); if (!r) return { rate: null, rows: [] };
    var rows = [], max = r.max || (methodId === 'LCL' ? 3 : 30), x, n = 0;
    for (x = r.min; x <= max + 1e-9 && n < 4000; x += r.step, n++) { var w = Math.round(x * 100) / 100; rows.push({ w: w, amount: PW.rateAmount(r, w) }); }
    return { rate: r, rows: rows, own: S().rates.some(function (q) { return q.centerId === centerId && q.methodId === methodId && q.grade === grade; }) };
  };
  /* 등록 팝업 값 → 식. q: {centerId, methodId, grade(없으면 전 등급 공통), from, to, interval, startAmt, amtInterval} */
  PW.saveRateRange = function (q) {
    var from = +q.from, to = +q.to, iv = +q.interval, sa = +q.startAmt, ai = +q.amtInterval;
    if (!PW.center(q.centerId)) return fail('센터를 골라 주십시오');
    if (!(iv > 0)) return fail('무게 간격을 골라 주십시오');
    if (!(from >= 0) || !(to > from)) return fail('종료 무게는 시작 무게보다 커야 합니다');
    if (!(sa >= 0) || !(ai >= 0)) return fail('금액을 확인해 주십시오');
    if (q.amtInterval === '' || q.amtInterval == null || q.startAmt === '' || q.startAmt == null) return fail('시작금액과 금액간격을 적어 주십시오');   // 6차 v4: 빈 칸을 0원으로 받지 않음
    /* 6차 v4: 시작 무게 0 이면 첫 실제 줄은 무게 간격(minW)이고 그 줄의 금액이 시작금액이다(예전에는 0kg 을 기준으로 삼아 첫 줄에 금액 간격이 한 번 더 붙었음) */
    var per = ai / iv, grade = q.grade === '' || q.grade == null ? null : +q.grade, minW = from > 0 ? from : iv, base = sa - per * minW, tiers = null;
    var r2 = function (x) { return Math.round(x * 100) / 100; };
    /* 5차: 구간 요율을 한 번에. q.tiers = [{upto 구간 끝 무게, startAmt 구간 첫 무게의 금액, amtInterval 무게 간격마다 더할 금액}] (끝 무게 오름차순). {upto, base, per} 꼴도 받음.
       구간이 있으면 q.startAmt·q.amtInterval 은 「마지막 구간 다음 무게부터」의 시작금액·금액간격이다(등록 팝업의 맨 아래 줄). 구간이 없으면(안 주거나 빈 배열) 예전처럼 한 식으로 저장하고 옛 구간은 지움 */
    if (q.tiers && q.tiers.length) {
      var prev = null, bad = '';
      tiers = q.tiers.map(function (t, i) {
        var up = +t.upto, st = prev == null ? minW : r2(prev + iv), b, p;
        if (!(up > 0) || (prev != null && !(up > prev))) bad = bad || (i + 1) + '번째 구간의 끝 무게를 확인해 주십시오 (앞 구간보다 커야 합니다)';
        /* 6차 v4: 구간 끝은 요율 줄의 무게여야 한다(구간 첫 줄 이상 · 시작 무게에서 무게 간격으로 떨어지는 값). 줄이 하나도 없는 구간·간격 사이에 걸친 끝은 다음 구간 금액을 어긋나게 함 */
        var kk = (up - minW) / iv;
        if (!bad && (up < st - 1e-9 || Math.abs(kk - Math.round(kk)) > 1e-6)) bad = (i + 1) + '번째 구간의 끝 무게(' + up + ')는 ' + st + ' 이상이고 무게 간격(' + iv + ')에 맞는 값이어야 합니다';
        if (t.startAmt == null && t.base != null) { b = +t.base; p = +t.per || 0; if (isNaN(b) || !(p >= 0) || !(b + p * st >= 0)) bad = bad || (i + 1) + '번째 구간의 금액을 확인해 주십시오'; }
        else { var s1 = +t.startAmt, g1 = +t.amtInterval; if (t.startAmt === '' || t.startAmt == null || t.amtInterval === '' || t.amtInterval == null || !(s1 >= 0) || !(g1 >= 0)) bad = bad || (i + 1) + '번째 구간의 금액을 확인해 주십시오 (0 이상)'; p = g1 / iv; b = s1 - p * st; }
        prev = up; return { upto: up, base: r2(b), per: r2(p) };
      });
      if (bad) return fail(bad);
      if (!(to > prev)) return fail('종료 무게는 마지막 구간 끝(' + prev + ')보다 커야 합니다');
      base = sa - per * r2(prev + iv);
      tiers = tiers.filter(function (t) { return t.upto + 1e-9 >= minW; });
    }
    var row = { centerId: q.centerId, methodId: q.methodId, base: r2(base), per: r2(per), min: minW, step: iv, max: to };
    if (grade != null) row.grade = grade;
    if (tiers && tiers.length) row.tiers = tiers;
    var list = S().rates, old = list.filter(function (r) { return r.centerId === row.centerId && r.methodId === row.methodId && (r.grade == null ? null : r.grade) === grade; })[0];
    if (old) { delete old.tiers; Object.keys(row).forEach(function (k) { old[k] = row[k]; }); } else list.push(row);
    /* 6차 v2 표1-1: 등급을 고르지 않고 저장하면 안내문대로 모든 등급에 같은 요율 — 그 센터·운송방식의 등급별 줄을 지워 공통 줄이 전 등급에 쓰이게 한다. q.keepGrades:true 면 등급별 줄을 그대로 둠 */
    var cleared = 0;
    if (grade == null && !q.keepGrades) { var keep = list.filter(function (r) { return !(r.centerId === row.centerId && r.methodId === row.methodId && r.grade != null); }); cleared = list.length - keep.length; if (cleared) S().rates = keep; }
    PW.save(); return { ok: true, rate: old || row, tiers: (tiers || []).length, lines: Math.floor((to - row.min) / iv + 1e-9) + 1, clearedGrades: cleared };
  };
  PW.deleteRates = function (centerId, methodId, grade) {
    var before = S().rates.length;
    S().rates = S().rates.filter(function (r) { return !(r.centerId === centerId && r.methodId === methodId && (grade === 'all' || (r.grade == null ? '' : String(r.grade)) === String(grade))); });
    var n = before - S().rates.length; if (!n) return fail('지울 요율이 없습니다'); PW.save(); return { ok: true, count: n };
  };

  /* ================= 도서산간·택배 추가비용 ================= */
  PW.islandFee = function (zip) {
    var z = String(zip || '').replace(/\D/g, '').slice(0, 5); if (z.length < 5) return null;
    var hit = (S().island || []).filter(function (r) { return z >= r.zip && z <= (r.zipTo || r.zip); })[0];
    return hit ? { fee: +hit.fee, region: hit.region } : null;
  };
  /* 6차 v2 표1-5: 표의 끝 구간을 넘는 값(예: 경동 무게 표가 100kg 까지인데 200kg)은 0원이 아니라 마지막 구간 값 */
  function lookup(kind, v) {
    var rows = (S().parcelExtra || []).filter(function (x) { return x.kind === kind; }), r = rows.filter(function (x) { return v >= x.from && v < x.to; })[0];
    if (!r && rows.length) { var last = rows.slice().sort(function (a, b) { return b.to - a.to; })[0]; if (v >= last.to) r = last; }
    return r ? +r.fee : 0;
  }
  /* 박스 하나의 택배 추가비용. 경동(화물) 조건: 3변 합 160 초과 또는 20kg 초과 또는 한 변 100 이상 */
  PW.parcelExtra = function (b) {
    var w = +b.w || 0, sum = (+b.l || 0) + (+b.wd || 0) + (+b.h || 0), side = Math.max(+b.l || 0, +b.wd || 0, +b.h || 0);
    if (sum > 160 || w > 20 || side >= 100) return { kind: '경동(화물)', fee: Math.max(lookup('kw', w), lookup('kv', sum)) };
    return { kind: '택배', fee: Math.max(lookup('w', w), lookup('v', sum)) };
  };
  /* 운임 청구에 자동으로 붙는 줄(도서산간·택배 추가비용)을 더한 입력 */
  function shipInput(o, c) {
    c = Object.assign({}, c); c.extras = (c.extras || []).slice();
    var has = function (p) { return c.extras.some(function (e) { return String(e.name).indexOf(p) === 0; }); };
    var isl = PW.islandFee((o.receiver || {}).zip), ads = c.addons || o.addons || [];
    if (isl && !has('도서산간') && !ads.some(function (a) { return a.code === 'ISLAND'; })) c.extras.push({ name: '도서산간 배송비 (' + isl.region + ')', amount: isl.fee });
    var ex = 0, kind = ''; (c.boxes || []).forEach(function (b) { var p = PW.parcelExtra(b); if (p.fee) { ex += p.fee; kind = p.kind; } });
    if (ex && !has('택배 추가') && !has('경동')) c.extras.push({ name: (kind === '택배' ? '택배 추가비용' : '경동(화물) 추가비용'), amount: ex });
    return c;
  }
  var _addCharge = PW.addCharge;
  PW.addCharge = function (orderId, c) {
    var o = PW.order(orderId); if (!o) return _addCharge.apply(PW, arguments);
    var m = PW.member(o.memberId), g = m ? m.grade : null;
    if (c.type === 'SHIP') c = shipInput(o, c);
    return withGrade(g, function () { return _addCharge.call(PW, orderId, c); });
  };
  /* 운임 미리보기: PW.addCharge(SHIP) 가 저장할 금액과 같은 계산(주문 회원 등급 요율·착불비·도서산간·택배 추가비용). q: {boxes, addons, extras} → PW.calcFee 결과 */
  PW.shipQuote = function (orderId, q) {
    var o = PW.order(orderId); if (!o) return null; q = q || {};
    var m = PW.member(o.memberId), g = m ? m.grade : null, c = shipInput(o, { boxes: q.boxes || [], addons: q.addons, extras: q.extras });
    // 감싼 PW.calcFee 를 거친다 — 요율표 끝을 넘은 무게의 overMax 표시가 일반 계산과 같게 붙음
    return PW.calcFee({ grade: g, centerId: o.centerId, methodId: o.methodId, boxes: c.boxes, addons: c.addons || o.addons, extras: c.extras.concat(PW.codExtras(o)), applyBy: q.applyBy, applyW: q.applyW, multibox: q.multibox });
  };

  /* ================= 국내 운송장 대역 ================= */
  /* 대역 안 i번째(0부터) 번호 */
  function bandNo(b, sp, i) { var s = String(sp.from + i).padStart(sp.width, '0'); return sp.mode === 'raw' ? s : PW.krNoMake(b.carrier, s); }
  PW.bandInfo = function (b) { var sp = PW.bandSpec(b), u = b.used || 0, left = Math.max(0, sp.total - u); return { total: sp.total, used: u, left: left, next: left ? bandNo(b, sp, u) : '', mode: sp.mode, first: sp.total ? bandNo(b, sp, 0) : '', last: sp.total ? bandNo(b, sp, sp.total - 1) : '' }; };
  /* 대역이 실제로 내는 번호의 처음~끝(겹침 검사용, 운송장번호 꼴) */
  function bandRange(b) { var sp = PW.bandSpec(b); if (!sp.total) return [0, -1]; return [+bandNo(b, sp, 0), +bandNo(b, sp, sp.total - 1)]; }
  PW.addBand = function (q) {
    var d = db(), begin = String(q.begin || '').replace(/[\s-]/g, ''), end = String(q.end || '').replace(/[\s-]/g, '');
    if (!PW.center(q.centerId)) return fail('센터를 골라 주십시오'); if (!q.carrier) return fail('국내 운송사를 골라 주십시오');
    if (!/^\d+$/.test(begin) || !/^\d+$/.test(end) || begin.length > 15 || end.length > 15) return fail('시작·끝 번호는 숫자만 적어 주십시오');
    if (begin.length !== end.length) return fail('시작 번호와 끝 번호의 자릿수가 다릅니다 (' + begin.length + '자리 · ' + end.length + '자리)');
    if (+end < +begin) return fail('끝 번호가 시작 번호보다 작습니다');
    var nb = { carrier: q.carrier, begin: begin, end: end }, sp = PW.bandSpec(nb);
    if (!sp.total) return fail('이 대역에는 번호가 없습니다');
    var rg = bandRange(nb);
    if (d.ivcBands.some(function (b) { if (b.carrier !== q.carrier || !b.use) return false; var x = bandRange(b); return !(rg[1] < x[0] || rg[0] > x[1]); })) return fail('같은 택배사에서 겹치는 대역이 이미 있습니다');
    var no = Math.max.apply(null, [0].concat(d.ivcBands.map(function (b) { return b.no; }))) + 1;
    var b = { id: 'iv' + no, no: no, title: q.title || PW.today() + ' - 운송장대역폭 등록', centerId: q.centerId, methodId: q.methodId, carrier: q.carrier, begin: begin, end: end, used: 0, use: true, fmt: 2, created: PW.today() };
    d.ivcBands.push(b); d.ivcMiss = (d.ivcMiss || []).filter(function (m) { return !(m.centerId === b.centerId && m.methodId === b.methodId); }); PW.save(); return { ok: true, band: b, info: PW.bandInfo(b) };
  };
  /* 엑셀 붙여넣기: 한 줄에 "시작번호 끝번호" (탭·쉼표·공백). 줄마다 대역 하나 */
  PW.addBandsPaste = function (q, text) {
    var rows = String(text || '').split(/\r?\n/).map(function (l) { return l.trim().split(/[\t,\s]+/).filter(Boolean); }).filter(function (r) { return r.length >= 2 && /^\d+$/.test(r[0]); });
    if (!rows.length) return fail('붙여넣은 글에서 번호 줄을 찾지 못했습니다');
    var ok = 0, errs = [];
    rows.forEach(function (r, i) { var res = PW.addBand({ title: q.title, centerId: q.centerId, methodId: q.methodId, carrier: q.carrier, begin: r[0], end: r[1] }); if (res.ok) ok++; else errs.push((i + 1) + '번째 줄: ' + res.why); });
    return ok ? { ok: true, count: ok, errs: errs } : fail(errs.join(' / '));
  };
  PW.toggleBand = function (id) { var b = db().ivcBands.filter(function (x) { return x.id === id; })[0]; if (!b) return fail('대역 없음'); b.use = !b.use; PW.save(); return { ok: true }; };
  PW.deleteBand = function (id) { var d = db(), b = d.ivcBands.filter(function (x) { return x.id === id; })[0]; if (!b) return fail('대역 없음'); if (b.used > 0) return fail('이미 ' + b.used + '개 번호를 배정한 대역은 지울 수 없습니다. 「사용안함」으로 바꿔 주십시오'); d.ivcBands = d.ivcBands.filter(function (x) { return x !== b; }); PW.save(); return { ok: true }; };
  function pickTracking(centerId, methodId, carrier, orderId) {
    var d = db(), band = d.ivcBands.filter(function (b) { return b.use && b.centerId === centerId && b.methodId === methodId && (!carrier || b.carrier === carrier) && PW.bandInfo(b).left > 0; }).sort(function (a, b) { return a.no - b.no; })[0];
    if (!band) return fail('사용할 수 있는 운송장 대역이 없습니다');
    var no = PW.bandInfo(band).next; band.used = (band.used || 0) + 1;
    // 손으로 넣어 이미 다른 주문에 있는 번호는 건너뜀(같은 운송장이 두 주문에 붙지 않게). 건너뛴 번호도 쓴 수에 들어감
    while (no && PW.krTrackingUsed && PW.krTrackingUsed(no, orderId)) { var nx = PW.bandInfo(band).next; if (!nx) return pickTracking(centerId, methodId, carrier, orderId); no = nx; band.used++; }
    d.ivcLog.push({ at: PW.now(), bandId: band.id, no: no, carrier: band.carrier, orderId: orderId || '' }); if (d.ivcLog.length > 500) d.ivcLog.shift();
    return { ok: true, no: no, tracking: no, carrier: band.carrier, bandId: band.id };
  }
  /* 다음 번호 뽑기: 센터·운송방식(·택배사)에 맞는 사용 중 대역에서 한 장. 대역이 비면 {ok:false} */
  PW.nextKrTracking = function (centerId, methodId, carrier, orderId) { var r = pickTracking(centerId, methodId, carrier, orderId); if (r.ok) PW.save(); return r; };
  function autoIvc(o) {
    var s = S(); if (!s.autoIvc || !s.autoIvc.on || o.krTracking || o.type === 'return' || o.type === 'stock') return false;   // 반품·재고 주문은 국내 운송장을 쓰지 않음
    var r = pickTracking(o.centerId, o.methodId, s.autoIvc.carrier || '', o.id);
    if (!r.ok && o.methodId === 'LCL' && !db().ivcBands.some(function (b) { return b.use && b.methodId === 'LCL'; })) return false;   // LCL 은 화물로 나가 택배 운송장을 쓰지 않음 — LCL 대역을 따로 등록했을 때만 배정·알림
    if (!r.ok) {
      U._log_(o, '시스템', '국내 운송장 자동 배정 못 함 — ' + r.why);   // 관리자용 기록(internal)
      (db().ivcMiss = db().ivcMiss || []).push({ at: PW.now(), orderId: o.id, centerId: o.centerId, methodId: o.methodId }); return true;
    }
    o.krTracking = r.no; o.krCarrier = r.carrier; U.log(o, '시스템', '국내 운송장 대역에서 자동 배정 ' + r.carrier + ' ' + r.no); return true;
  }
  /* 대역 잔여 경고: 센터·운송방식별 사용 중 대역의 남은 번호가 적거나(20개·10% 이하) 없거나, 자동 배정을 못 한 주문이 있을 때. 관리자 화면·상단 건수용 */
  PW.bandAlerts = function () {
    var d = db(), by = {}, out = [];
    d.ivcBands.filter(function (b) { return b.use; }).forEach(function (b) { var k = b.centerId + '|' + b.methodId, i = PW.bandInfo(b), x = by[k] || (by[k] = { centerId: b.centerId, methodId: b.methodId, total: 0, left: 0 }); x.total += i.total; x.left += i.left; });
    Object.keys(by).forEach(function (k) { var x = by[k]; if (x.left <= 0 || x.left <= 20 || x.left <= x.total * 0.1) out.push({ centerId: x.centerId, methodId: x.methodId, left: x.left, total: x.total, level: x.left <= 0 ? 'zero' : 'low', miss: 0 }); });
    (d.ivcMiss || []).forEach(function (m) { var k = m.centerId + '|' + m.methodId, hit = out.filter(function (a) { return a.centerId === m.centerId && a.methodId === m.methodId; })[0]; if (!hit) { hit = { centerId: m.centerId, methodId: m.methodId, left: (by[k] || { left: 0 }).left, total: (by[k] || { total: 0 }).total, level: 'zero', miss: 0 }; out.push(hit); } hit.miss++; });
    return out;
  };
  PW.hooks.status.push(function (o, from, to) { if (to === 'REQ' || to === 'BUY_QUOTE') autoIvc(o); });
  PW.hooks.status.push(function (o, from, to) { if (to === 'CANCEL' && o.krTracking && !o.shippedAt) { U._log_(o, '시스템', '신청취소 — 배정했던 국내 운송장 ' + o.krTracking + ' 비움'); o.krTracking = ''; } });   // 9차(s9): 취소 주문에 [통관조회]·운송장이 남지 않게   // 9차(s3): 아름처럼 구매대행도 구매견적부터 국내 운송장
  var _create = PW.createOrder;
  PW.createOrder = function (draft, submit) {
    var id = _create.apply(PW, arguments);
    try { var o = PW.order(id); if (o && (o.status === 'REQ' || o.status === 'BUY_QUOTE') && autoIvc(o)) PW.save(); } catch (e) { console.error(e); }
    return id;
  };

  /* ================= 랙 ================= */
  function activeOrder(o) { return DONE.indexOf(o.status) < 0; }
  PW.RACK_KINDS = ['일반', '노데이터', '재고']; PW.RACK_SIZES = ['소', '중', '대'];
  /* 랙 구분·크기 낱말 바로잡기: 화면 언어가 中文 일 때 선택지의 번역된 글자(无主包裹·库存·小 …)나 옛 표기(노데이타)가 값으로 들어와도 우리 값으로 읽는다.
     PW.rackWord('无主包裹') → '노데이터' · PW.rackWord('大') → '대' · 모르는 글자는 그대로 돌려줌 */
  var RACK_WORD = { '노데이타': '노데이터', '无主包裹': '노데이터', '無主包裹': '노데이터', '无数据': '노데이터', '库存': '재고', '庫存': '재고', '普通': '일반', '一般': '일반', '小': '소', '中': '중', '大': '대' };
  PW.rackWord = function (v) {
    v = String(v == null ? '' : v).trim(); if (RACK_WORD[v]) return RACK_WORD[v];
    try { var T = root.ADM && root.ADM.T, all = PW.RACK_KINDS.concat(PW.RACK_SIZES); if (T) for (var i = 0; i < all.length; i++) if (T[all[i]] === v) return all[i]; } catch (e) { /* 사전 없음 */ }
    return v;
  };
  /* 5차: 공용 계층이 돌려주는 거부 글(why)을 中文 으로(작업자 모바일·中文 화면용). PW.whyZh(글) → 中文 글. 모르는 글은 그대로 돌려준다.
     문장 틀만 바꾸고 주문 상태·센터 같은 낱말은 화면 사전(m.js ZH · ADM.T)이 이어서 바꾼다 — 화면은 trs(PW.whyZh(r.why)) 처럼 쓴다. 틀을 더할 때는 긴 문장을 앞에 */
  var WHY_ZH = [
    [/빈 (\S+) 랙이 없습니다(?: \(크기 (\S+)\))?/, function (m, k, z) { return '没有空的' + k + '货架' + (z ? '(尺寸 ' + z + ')' : ''); }],
    [/(\S+)용 빈 랙이 없습니다(?: \(크기 (\S+)\))?/, function (m, k, z) { return '没有' + k + '用空货架' + (z ? '(尺寸 ' + z + ')' : ''); }],
    [/ — 빈 칸: /, ' — 空位: '], [/ — 원래 랙 (\S+) 에 그대로 두었습니다/, ' — 仍保留在原货架 $1'],
    [/이미 출고된 주문에는 랙을 지정할 수 없습니다/, '已出库订单不能指定货架'], [/이미 끝난 주문에는 랙을 지정할 수 없습니다/, '已结束订单不能指定货架'],
    [/(\S+) 주문에는 랙을 지정할 수 없습니다/, '$1 订单不能指定货架'], [/아직 입고되지 않은 주문입니다/, '订单尚未入库'],
    [/이미 다른 화물이 들어 있는 랙입니다/, '该货架已有其他包裹'], [/사용을 중지한 랙입니다/, '该货架已停用'], [/다른 센터의 랙입니다/, '其他仓库的货架'], [/없는 랙입니다/, '货架不存在'],
    [/주문 또는 화물을 찾지 못했습니다/, '未找到订单或包裹'], [/사용 중인 랙이 있어 지울 수 없습니다\. 먼저 초기화해 주십시오/, '有使用中的货架，无法删除，请先清空'],
    [/들어 있는 화물이 있어 사용 구분을 바꿀 수 없습니다/, '货架内有包裹，不能更改用途'], [/들어 있는 화물이 있어 크기를 바꿀 수 없습니다/, '货架内有包裹，不能更改尺寸'],
    [/랙 묶음을 찾지 못했습니다/, '未找到货架组'], [/랙코드를 적어 주십시오/, '请输入货架代码'], [/랙코드에는 빈칸을 넣을 수 없습니다/, '货架代码不能包含空格'],
    [/사용 구분과 크기를 골라 주십시오/, '请选择用途和尺寸'], [/센터를 골라 주십시오/, '请选择仓库'], [/추가할 수를 적어 주십시오/, '请输入要增加的数量'],
    [/번호는 1~999 사이이고 시작이 끝보다 작아야 합니다/, '编号须在1~999之间，且起始小于结束'], [/(\S+) 가 이미 있습니다/, '$1 已存在'],
    [/국내 운송장 번호가 없습니다/, '没有韩国运单号'], [/결제 안 된 비용 (\S+) 이 있습니다/, '有未付费用 $1'], [/(\S+) 주문은 출고할 수 없습니다/, '$1 订单不能出库'],
    [/이미 입고된 송장입니다/, '该单号已入库'], [/반품수량을 입력하십시오/, '请输入退货数量'], [/반품할 수량이 현재 재고수량 보다 큽니다/, '退货数量大于当前库存数量'],
    [/재고 상품 없음/, '无库存商品'], [/상품 없음/, '无商品'], [/주문 없음/, '无订单'], [/회원 없음/, '无会员']
  ];
  PW.WHY_ZH = WHY_ZH;
  PW.whyZh = function (text) {
    if (text == null) return text; var v = String(text);
    WHY_ZH.forEach(function (r) { v = v.replace(r[0], r[1]); });
    v = v.replace(/(空位: )([^—]*)/, function (m, a, b) { return a + b.replace(/소/g, '小').replace(/중/g, '中').replace(/대/g, '大'); });
    return v.replace(/일반/g, '普通').replace(/노데이터/g, '无主').replace(/재고/g, '库存').replace(/\(尺寸 소\)/, '(尺寸 小)').replace(/\(尺寸 중\)/, '(尺寸 中)').replace(/\(尺寸 대\)/, '(尺寸 大)');
  };
  /* 랙을 넣을 수 없는 주문(이미 나갔거나 끝난 주문) → 까닭 글, 넣을 수 있으면 '' */
  var RACK_END = ['OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID', 'RET_DONE', 'REFUND_DONE', 'CANCEL', 'BUY_FINAL', 'STOCK_OUT'];   // store.order.js PW.canRack 의 목록과 같게
  function rackBlock(e) {
    if (!e || e.type !== 'order') return '';
    if (!(PW.rackClosed ? PW.rackClosed(e.o) : RACK_END.indexOf(e.o.status) >= 0)) return '';   // 5차: 목록은 store.order.js 의 PW.RACK_CLOSED 한 곳(RACK_END 는 그 파일 없이 쓸 때만) // 아직 도착 전인 주문은 여기서 막지 않는다(입고상태를 바꾸며 랙을 함께 넣는 길). 그 검사는 PW.assignRackAuto·화면이 PW.canRack 으로
    var c = PW.canRack ? PW.canRack(e.o) : null;       // 글은 공용 한 곳(store.order.js PW.canRack)의 것
    return c && c.ok === false ? c.why : '이미 끝난 주문에는 랙을 지정할 수 없습니다 (' + PW.STATUS(e.o.status) + ')';
  }
  PW.rackBlock = function (target) { var e = resolve(typeof target === 'string' ? { orderId: target } : target); return e ? rackBlock(e) : '주문 또는 화물을 찾지 못했습니다'; };
  /* 그 크기에 빈 칸이 없을 때 덧붙일 안내: ' — 빈 칸: 소 2 · 중 1' (다른 크기에 빈 칸이 없으면 '') */
  function freeHint(cid, kind, size) {
    var parts = PW.RACK_SIZES.filter(function (z) { return z !== size; }).map(function (z) { var n = PW.emptyRacks(cid, kind, z).length; return n ? z + ' ' + n : ''; }).filter(Boolean);
    return size && parts.length ? ' — 빈 칸: ' + parts.join(' · ') : '';
  }
  var justCleared = null;   // 방금 한 화물의 랙을 비운 기록 {id, rack, t} — 비운 직후 자동 배정이 실패하면 원래 랙으로 되돌린다
  function prefixOf(code) { return String(code).replace(/-\d+$/, ''); }
  function numOf(code) { return +String(code).match(/(\d+)$/)[1]; }
  function addLog(e) { var d = db(); e.id = U.uid('rl'); e.at = e.at || PW.now(); e.no = Math.max.apply(null, [0].concat(d.rackLog.map(function (x) { return x.no; }))) + 1; e.from = e.from || ''; e.orderId = e.orderId || ''; e.tracking = e.tracking || ''; e.stockNo = e.stockNo || ''; e.nodataNo = e.nodataNo || ''; d.rackLog.push(e); }
  /* 이 랙에 들어 있는 것 — rows: [{type:'주문'|'노데이터'|'재고', no, tracking, member, at}] */
  /* 랙 기록 한 줄 남기기(공용 함수가 직접 칸을 쓰는 경우용): PW.rackLogAdd({rack, from, kind:'등록'|'이동'|'초기화', orderId, tracking, actor}) */
  PW.rackLogAdd = function (e) { addLog(Object.assign({ actor: ADMNAME() }, e)); };
  PW.rackUse = function (code) {
    var d = db(), rows = [], orders = [], nodata = [], stock = [];
    d.orders.forEach(function (o) {
      if (!activeOrder(o)) return;
      var mine = o.items.filter(function (i) { return i.rack === code || (!i.rack && o.rack === code && i.state === 'ARRIVED'); });
      if (o.rack === code || mine.length) {
        orders.push(o);
        (mine.length ? mine : [{ tracking: '' }]).forEach(function (i) { rows.push({ type: '주문', no: o.id, tracking: i.tracking || '', member: (PW.member(o.memberId) || {}).name || '', orderId: o.id, at: o.updated }); });
      }
    });
    d.nodata.forEach(function (n, k) { if (n.state === 'OPEN' && n.rack === code) { nodata.push(n); rows.push({ type: '노데이터', no: String(n.no || k + 1), tracking: n.tracking, member: (PW.member(n.memberId) || {}).name || '', nodataId: n.id, at: n.at }); } });
    (d.stocks || []).forEach(function (s) { if (s.rack === code && !s.out && s.state !== 'OUT' && s.state !== 'DONE') { stock.push(s); rows.push({ type: '재고', no: s.no || s.id, tracking: s.tracking || '', member: (PW.member(s.memberId) || {}).name || '', stockId: s.id, at: s.at || '' }); } });
    return { code: code, rack: d.racks.filter(function (r) { return r.code === code; })[0], orders: orders, nodata: nodata, stock: stock, rows: rows, count: rows.length };
  };
  /* 5차: 재고 주문(type 'stock')은 그 센터에 빈 재고 랙이 있으면 재고 랙, 없으면 예전처럼 일반 랙 */
  function orderKind(o, size) { return o && o.type === 'stock' && PW.emptyRacks(o.centerId, '재고', size || undefined).length ? '재고' : '일반'; }
  function occMap() { var m = {}; db().racks.forEach(function (r) { m[r.code] = PW.rackUse(r.code).count; }); return m; }
  function resolve(t) {
    t = t || {}; var d = db();
    if (t.orderId) { var o = PW.order(t.orderId); return o ? { type: 'order', o: o } : null; }
    if (t.nodataId) { var n = d.nodata.filter(function (x) { return x.id === t.nodataId; })[0]; return n ? { type: 'nodata', n: n } : null; }
    if (t.tracking) {
      var h = PW.findByTracking(t.tracking); if (h) return { type: 'order', o: h.order };
      var nn = d.nodata.filter(function (x) { return PW.norm(x.tracking) === PW.norm(t.tracking) && x.state === 'OPEN'; })[0]; if (nn) return { type: 'nodata', n: nn };
    }
    return null;
  }
  function curRack(e) { return e.type === 'order' ? e.o.rack || '' : e.n.rack || ''; }
  function setOn(e, code) {
    if (e.type === 'order') { var from = e.o.rack; e.o.rack = code; e.o.items.forEach(function (i) { if (i.state === 'ARRIVED' && (!i.rack || i.rack === from || code === '')) i.rack = code; }); }
    else e.n.rack = code;
  }
  function logFor(e, code, from, kind, actor) {
    addLog({ rack: code || from, from: kind === '이동' ? from : '', kind: kind, actor: actor || ADMNAME(), orderId: e.type === 'order' ? e.o.id : '', tracking: e.type === 'order' ? ((e.o.items.filter(function (i) { return i.tracking; })[0] || {}).tracking || '') : e.n.tracking,
      nodataNo: e.type === 'nodata' ? String(e.n.no || db().nodata.indexOf(e.n) + 1) : '' });
    if (e.type === 'order') U._log_(e.o, actor, kind === '초기화' ? '랙 비움 ' + from : kind === '이동' ? '랙 이동 ' + from + ' → ' + code : '랙 지정 ' + code);
  }
  /* 관리자용 기록: 고객 화면이 log.internal 줄을 빼야 함 */
  U._log_ = function (o, actor, text) { o.log = o.log || []; o.log.push({ at: PW.now(), actor: actor || '관리자', text: text, internal: true }); o.updated = PW.now(); };
  function ADMNAME() { try { return (root.ADM && root.ADM.ME) || '관리자'; } catch (e) { return '관리자'; } }
  /* 랙 지정 저장 = 입고 확정(아름 실측): 주문의 센터도착 상품을 입고완료로 넘긴다. target 에 tracking 이 함께 있으면 그 송장의 상품만 */
  function confirmIn(e, target, code, actor) {
    if (e.type !== 'order' || !PW.confirmInbound) return null;
    var r = PW.confirmInbound(e.o.id, { tracking: (target && target.tracking) || '', rack: code }, actor || ADMNAME());
    return r && r.ok !== false ? r : null;
  }
  /* 입고 기록(packages)의 랙 칸도 함께 맞춤: target.tracking 이 있으면 그 송장 + 랙이 비었거나 옮기기 전 랙이던 기록 */
  function pkRack(e, target, code, from) {
    var tn = PW.norm((target && target.tracking) || '');
    db().packages.forEach(function (k) {
      if (e.type === 'order') { if (k.orderId === e.o.id && ((tn && PW.norm(k.tracking) === tn) || (!tn && !k.rack) || (from && k.rack === from))) k.rack = code; }
      else if (PW.norm(k.tracking) === PW.norm(e.n.tracking)) k.rack = code;
    });
  }
  /* 랙에 넣기(처음이면 등록, 다른 랙에 있었으면 이동). target: {orderId} | {nodataId} | {tracking} | {orderId, tracking}
     주문에 센터도착(스캔만 된) 상품이 있으면 이 저장에서 입고완료가 된다 → 결과에 confirmed(입고완료된 상품 수)·done(주문이 입고완료인지) */
  PW.setRack = function (target, code, actor) {
    var e = resolve(target); if (!e) return fail('주문 또는 화물을 찾지 못했습니다');
    var blk = rackBlock(e); if (blk) return fail(blk);
    var rack = db().racks.filter(function (r) { return r.code === code; })[0];
    if (!rack) return fail('없는 랙입니다'); if (rack.use === false) return fail('사용을 중지한 랙입니다');
    var cid = e.type === 'order' ? e.o.centerId : e.n.centerId; if (cid && rack.centerId !== cid) return fail('다른 센터의 랙입니다');
    var from = curRack(e), cf;
    if (from === code) { cf = confirmIn(e, target, code, actor); if (cf && cf.count) { pkRack(e, target, code, ''); PW.save(); } return { ok: true, same: true, rack: code, confirmed: cf ? cf.count : 0, done: !!(cf && cf.done) }; }   // 같은 랙에 뒤늦게 온 상품을 넣는 경우
    var occ = PW.rackUse(code), selfId = e.type === 'order' ? e.o.id : e.n.id;
    if (occ.rows.some(function (r) { return (r.orderId || r.nodataId) !== selfId; })) return fail('이미 다른 화물이 들어 있는 랙입니다');
    cf = confirmIn(e, target, '', actor);
    setOn(e, code); pkRack(e, target, code, from); logFor(e, code, from, from ? '이동' : '등록', actor); PW.save(); return { ok: true, from: from, rack: code, confirmed: cf ? cf.count : 0, done: !!(cf && cf.done) };
  };
  PW.moveRack = function (target, toCode, actor) { return PW.setRack(target, toCode, actor); };
  /* 비우기. target: {rack:'A-001'} 그 칸 전부 | {orderId}|{nodataId}|{tracking} 그 화물만 */
  function clearOne(e, actor) { var from = curRack(e); if (!from) return 0; setOn(e, ''); logFor(e, '', from, '초기화', actor); return 1; }
  function clearCode(code, actor) {
    var u = PW.rackUse(code), n = 0;
    u.orders.forEach(function (o) { n += clearOne({ type: 'order', o: o }, actor); if (o.rack === code) o.rack = ''; });
    u.nodata.forEach(function (x) { n += clearOne({ type: 'nodata', n: x }, actor); });
    (u.stock || []).forEach(function (s) { s.rack = ''; addLog({ rack: code, kind: '초기화', actor: actor || ADMNAME(), stockNo: s.no || s.id, tracking: s.tracking }); n++; });
    // 끝난 주문(신청취소·출고완료 등)에 남아 있던 이 칸의 랙 값도 지운다(칸은 이미 빈 칸으로 세므로 건수에는 넣지 않음)
    db().orders.forEach(function (o) {
      if (activeOrder(o)) return; var hit = false;
      if (o.rack === code) { o.rack = ''; hit = true; }
      (o.items || []).forEach(function (i) { if (i.rack === code) { i.rack = ''; hit = true; } });
      if (hit) stale++;
    });
    return n;
  }
  var stale = 0;   // clearCode 가 지운 '끝난 주문의 남은 랙 값' 수(저장할지 정할 때만 씀)
  PW.clearRack = function (target, actor) {
    var n = 0; stale = 0;
    if (target && target.rack) { if (!db().racks.some(function (r) { return r.code === target.rack; })) return fail('없는 랙입니다'); n = clearCode(target.rack, actor); }
    else {
      var e = resolve(target); if (!e) return fail('주문 또는 화물을 찾지 못했습니다');
      var was = curRack(e); n = clearOne(e, actor);
      if (n) justCleared = { id: e.type === 'order' ? e.o.id : e.n.id, rack: was, t: Date.now() };
    }
    if (n || stale) PW.save(); return { ok: true, count: n };
  };
  /* 크기만 고르면 같은 센터·구분의 빈 랙을 자동 배정. key: 주문번호 | 트래킹번호 | 노데이터 id */
  /* opt.move === true: 이미 랙이 있어도 그 크기의 빈 칸으로 옮긴다(랙 이동 팝업에서 크기만 고른 경우). 빈 칸이 없으면 거부하고 원래 랙은 그대로 둔다.
     화면은 옮기기 전에 PW.clearRack 을 먼저 부르지 않는다 — 부른 직후(1초 안) 배정이 실패하면 비웠던 랙을 되돌려 놓는다(결과 kept) */
  PW.assignRackAuto = function (key, size, actor, opt) {
    var d = db(), e = resolve({ orderId: key }) || resolve({ tracking: key }) || resolve({ nodataId: key });
    if (!e) return fail('주문 또는 화물을 찾지 못했습니다');
    size = PW.rackWord(size); opt = opt || {};
    var blk = rackBlock(e); if (blk) return fail(blk);
    var cur = curRack(e); if (cur && !opt.move) { var c0 = confirmIn(e, { tracking: e.type === 'order' && !PW.order(key) ? key : '' }, cur, actor); return { ok: true, rack: cur, already: true, confirmed: c0 ? c0.count : 0, done: !!(c0 && c0.done) }; }
    if (e.type === 'order' && !(e.o.items || []).some(function (i) { return i.state === 'ARRIVED' || i.state === 'PART' || i.state === 'CENTER'; }) && ['REQ', 'TEMP', 'NOT_ARRIVED', 'BUY_QUOTE', 'BUY_WAIT', 'BUY_DONE', 'CANCEL'].indexOf(e.o.status) >= 0) return fail('아직 입고되지 않은 주문입니다 (' + PW.STATUS(e.o.status) + ')');
    var kind = e.type === 'order' ? orderKind(e.o, size) : '노데이터', cid = e.type === 'order' ? e.o.centerId : e.n.centerId, occ = occMap();
    var rack = d.racks.filter(function (r) { return r.centerId === cid && r.kind === kind && r.use !== false && (!size || r.size === size) && !occ[r.code]; }).sort(function (a, b) { return nat(a.code, b.code); })[0];
    if (!rack) {
      var why = '빈 ' + kind + ' 랙이 없습니다' + (size ? ' (크기 ' + size + ')' : '') + freeHint(cid, kind, size), selfId = e.type === 'order' ? e.o.id : e.n.id, jc = justCleared;
      if (!cur && jc && jc.id === selfId && Date.now() - jc.t < 1000 && !PW.rackUse(jc.rack).count) {   // 방금 비운 랙을 되돌림(화물 위치를 잃지 않게)
        justCleared = null; setOn(e, jc.rack); logFor(e, jc.rack, '', '등록', actor); PW.save();
        return { ok: false, why: why + ' — 원래 랙 ' + jc.rack + ' 에 그대로 두었습니다', kept: jc.rack };
      }
      return { ok: false, why: why + (cur ? ' — 원래 랙 ' + cur + ' 에 그대로 두었습니다' : ''), kept: cur || '' };
    }
    var r = PW.setRack(e.type === 'order' ? { orderId: e.o.id, tracking: PW.order(key) ? '' : key } : { nodataId: e.n.id }, rack.code, actor); if (r.ok) r.auto = true; return r;
  };
  /* 랙 묶음(코드 앞부분·구분·크기가 같은 칸들) */
  PW.rackGroups = function (centerId) {
    var occ = occMap(), g = {}, out = [];
    db().racks.forEach(function (r) {
      if (centerId && r.centerId !== centerId) return;
      var p = prefixOf(r.code), key = [r.centerId, p, r.kind, r.size].join('|'), x = g[key];
      if (!x) { x = g[key] = { key: key, centerId: r.centerId, prefix: p, kind: r.kind, size: r.size, from: 1e9, to: 0, total: 0, used: 0, use: true, created: r.created || '', codes: [] }; out.push(x); }
      var n = numOf(r.code); x.from = Math.min(x.from, n); x.to = Math.max(x.to, n); x.total++; if (occ[r.code]) x.used++; if (r.use === false) x.use = false; x.codes.push(r.code);
    });
    out.forEach(function (x) { x.free = x.total - x.used; x.codes.sort(nat); });
    var ko = { '일반': 0, '노데이터': 1, '재고': 2 }; return out.sort(function (a, b) { return ko[a.kind] - ko[b.kind] || nat(a.prefix, b.prefix); });
  };
  function group(key) { return PW.rackGroups().filter(function (g) { return g.key === key; })[0]; }
  PW.addRacks = function (q) {
    q = Object.assign({}, q, { kind: PW.rackWord(q.kind), size: PW.rackWord(q.size) });   // 번역된 선택지 글자가 값으로 와도 받음
    var d = db(), c1 = String(q.code1 || '').trim(), c2 = String(q.code2 || '').trim(), from = +q.from, to = +q.to;
    if (!c1) return fail('랙코드를 적어 주십시오'); if (/\s/.test(c1 + c2)) return fail('랙코드에는 빈칸을 넣을 수 없습니다');
    if (!/^[A-Za-z0-9-]+$/.test(c1) || (c2 && !/^[A-Za-z0-9-]+$/.test(c2))) return fail('랙코드는 영문·숫자·하이픈(-)만 쓸 수 있습니다');
    if (!(from >= 1) || !(to <= 999) || to < from) return fail('번호는 1~999 사이이고 시작이 끝보다 작아야 합니다');
    if (PW.RACK_KINDS.indexOf(q.kind) < 0 || PW.RACK_SIZES.indexOf(q.size) < 0) return fail('사용 구분과 크기를 골라 주십시오');
    if (!PW.center(q.centerId)) return fail('센터를 골라 주십시오');
    var prefix = c2 ? c1 + '-' + c2 : c1, n = 0;
    for (var i = from; i <= to; i++) if (d.racks.some(function (r) { return r.centerId === q.centerId && r.code === prefix + '-' + pad3(i); })) return fail(prefix + '-' + pad3(i) + ' 가 이미 있습니다');
    for (i = from; i <= to; i++) { d.racks.push({ code: prefix + '-' + pad3(i), centerId: q.centerId, kind: q.kind, size: q.size, use: q.use !== false, created: PW.today() }); n++; }
    PW.save(); return { ok: true, count: n, prefix: prefix };
  };
  PW.addRackMore = function (key, n) {
    var g = group(key); n = +n; if (!g) return fail('랙 묶음을 찾지 못했습니다'); if (!(n >= 1)) return fail('추가할 수를 적어 주십시오');
    var all = db().racks.filter(function (r) { return r.centerId === g.centerId && prefixOf(r.code) === g.prefix; }), max = Math.max.apply(null, all.map(function (r) { return numOf(r.code); }));
    if (max + n > 999) return fail('한 코드 안에는 999번까지만 만들 수 있습니다 (추가 가능 ' + Math.max(0, 999 - max) + ')');
    for (var i = 1; i <= n; i++) db().racks.push({ code: g.prefix + '-' + pad3(max + i), centerId: g.centerId, kind: g.kind, size: g.size, use: g.use, created: PW.today() });
    PW.save(); return { ok: true, count: n };
  };
  PW.updateRackGroup = function (key, q) {
    var g = group(key); if (!g) return fail('랙 묶음을 찾지 못했습니다');
    q = Object.assign({}, q); if (q.kind) q.kind = PW.rackWord(q.kind); if (q.size) q.size = PW.rackWord(q.size);
    if ((q.kind && PW.RACK_KINDS.indexOf(q.kind) < 0) || (q.size && PW.RACK_SIZES.indexOf(q.size) < 0)) return fail('사용 구분과 크기를 골라 주십시오');
    if (q.kind && q.kind !== g.kind && g.used) return fail('들어 있는 화물이 있어 사용 구분을 바꿀 수 없습니다');
    if (g.used && q.size && q.size !== g.size) return fail('들어 있는 화물이 있어 크기를 바꿀 수 없습니다');
    db().racks.forEach(function (r) { if (g.codes.indexOf(r.code) >= 0 && r.centerId === g.centerId) { if (q.kind) r.kind = q.kind; if (q.size) r.size = q.size; if (q.use != null) r.use = !!q.use; } });
    PW.save(); return { ok: true };
  };
  PW.deleteRackGroup = function (key) {
    var g = group(key); if (!g) return fail('랙 묶음을 찾지 못했습니다'); if (g.used) return fail('사용 중인 랙이 있어 지울 수 없습니다. 먼저 초기화해 주십시오');
    db().racks = db().racks.filter(function (r) { return !(r.centerId === g.centerId && g.codes.indexOf(r.code) >= 0); }); PW.save(); return { ok: true };
  };
  PW.resetRackGroup = function (key, actor) {
    var g = group(key); if (!g) return fail('랙 묶음을 찾지 못했습니다'); var n = 0;
    stale = 0; g.codes.forEach(function (c) { n += clearCode(c, actor); }); if (n || stale) PW.save(); return { ok: true, count: n, stale: stale };
  };
  PW.emptyRacks = function (centerId, kind, size) { kind = PW.rackWord(kind); size = size ? PW.rackWord(size) : size; var occ = occMap(); return db().racks.filter(function (r) { return r.centerId === centerId && r.kind === kind && r.use !== false && (!size || r.size === size) && !occ[r.code]; }).sort(function (a, b) { return nat(a.code, b.code); }); };
  /* 빈 랙 찾기: 크기(소/중/대)와 쓰임(일반/노데이터)만 주면 비어 있는 첫 랙 (관리자 화면 파일에 있던 것을 공용으로) */
  PW.freeRack = function (centerId, size, kind) { return PW.emptyRacks(centerId, kind || '일반', size)[0] || null; };
  /* 랙지정: 크기만 고르면 그 쓰임의 빈 랙을 자동 배정. key = 주문번호 또는 트래킹번호. 랙 기록(rackLog)에 남는다 */
  PW.rackBySize = function (key, size, actor) {
    var d = db(), o = PW.order(key), n = PW.norm(key), p = !o && d.packages.filter(function (x) { return PW.norm(x.tracking) === n; })[0];
    if (!o && !p) return fail('주문 또는 화물을 찾지 못했습니다');
    var ord = o || (p.orderId && PW.order(p.orderId)) || null, kind = ord ? '일반' : '노데이터', cid = ord ? ord.centerId : p.centerId;
    size = PW.rackWord(size); if (ord) kind = orderKind(ord, size);
    var blk = ord ? rackBlock({ type: 'order', o: ord }) : ''; if (blk) return fail(blk);
    var trk = o ? '' : p.tracking, tn = PW.norm(trk);
    // 이미 랙이 있는 주문에 뒤늦게 도착한(센터도착) 상품: 새 랙을 잡지 않고 같은 랙에 넣어 입고완료
    if (ord && ord.rack && PW.confirmInbound && ord.items.some(function (i) { return i.state === 'CENTER' && (!tn || PW.norm(i.tracking) === tn || (i.subTrackings || []).some(function (s) { return PW.norm(s) === tn; })); })) {
      var j = PW.setRack({ orderId: ord.id, tracking: trk }, ord.rack, actor); if (j && j.ok === false) return j;
      d.packages.forEach(function (k) { if (k.orderId === ord.id && !k.rack && (!tn || PW.norm(k.tracking) === tn)) k.rack = ord.rack; });
      PW.save(); return { ok: true, rack: ord.rack, joined: true, confirmed: j.confirmed || 0, done: !!j.done };
    }
    var r = PW.freeRack(cid, size, kind); if (!r) return fail(kind + '용 빈 랙이 없습니다 (크기 ' + size + ')' + freeHint(cid, kind, size));
    var before = ord ? ord.rack : p.rack;
    var x = PW.setRack(ord ? { orderId: ord.id, tracking: trk } : { tracking: p.tracking }, r.code, actor); if (x && x.ok === false) return x;
    d.packages.forEach(function (k) { if (k === p || (ord && k.orderId === ord.id && (!k.rack || k.rack === before))) k.rack = r.code; });
    PW.save(); return { ok: true, rack: r.code, confirmed: (x && x.confirmed) || 0, done: !!(x && x.done) };
  };
  /* 작업자 모바일·화면용: 이 주문·화물이 들어갈 수 있는 랙(같은 센터·같은 구분·사용 중·비어 있음, 지금 있는 칸 포함) */
  PW.rackChoices = function (target, size) {
    var e = resolve(target); if (!e || rackBlock(e)) return [];
    size = size ? PW.rackWord(size) : size;
    var kind = e.type === 'order' ? '일반' : '노데이터', cid = e.type === 'order' ? e.o.centerId : e.n.centerId, cur = curRack(e), occ = occMap(), stk = e.type === 'order' && e.o.type === 'stock';   // 재고 주문은 재고 랙도 고를 수 있음
    return db().racks.filter(function (r) { return (!cid || r.centerId === cid) && (r.kind === kind || (stk && r.kind === '재고')) && r.use !== false && (!size || r.size === size) && (r.code === cur || !occ[r.code]); }).sort(function (a, b) { return nat(a.code, b.code); });
  };
  /* 관세청고시환율(통관 계산용) 지금 값, 항공 반입이 금지된 통관품목인지 */
  PW.fxCustomsNow = function (cur) { var h = PW.fxLatest('fxCustoms', 'date', cur || 'CNY'); return h ? +h.rate : 0; };
  PW.airBanned = function (nameOrId) { var k = String(nameOrId || ''); return S().customsItems.some(function (i) { return i.use !== false && i.airBan && (i.id === k || i.name === k || i.nameEn === k); }); };
  /* 시험 자료 정리 — 함수들이 다 만들어진 뒤에 도는 자료 채우기 */
  PW.ensure(function (d) { try {
    // 시험 자료 정리(한 번만): 출고완료 주문에 남은 랙을 비우고, 한 칸에 두 주문이 든 것은 빈 칸으로 나눔
    // 이미 쓰던 자료(한 번이라도 저장된 자료)는 건드리지 않는다 — 운영 중인 랙 위치를 읽을 때 자동으로 옮기면 현장 위치와 달라진다
    var sample = !d.rev || PW._fresh === true;
    if (!d._rackFix && !sample) d._rackFix = true;
    if (!d._rackFix) {
      d._rackFix = true;
      d.orders.forEach(function (o) { if (o.status === 'OUT_DONE' && o.rack) { o.lastRack = o.rack; o.rack = ''; (o.items || []).forEach(function (i) { if (i.rack) i.rack = ''; }); } });
      var seen = {};
      d.orders.filter(activeOrder).forEach(function (o) {
        if (!o.rack) return;
        if (!seen[o.rack]) { seen[o.rack] = o.id; return; }
        var rk = d.racks.filter(function (r) { return r.code === o.rack; })[0], from = o.rack; o.rack = ''; (o.items || []).forEach(function (i) { if (i.rack === from) i.rack = ''; });
        var cand = d.racks.filter(function (r) { return r.centerId === o.centerId && r.kind === '일반' && r.use !== false && (!rk || r.size === rk.size) && !seen[r.code] && !PW.rackUse(r.code).count; }).sort(function (a, b) { return nat(b.code, a.code); })[0];   // 뒤쪽 빈 칸부터(앞쪽 칸은 새 입고용으로 비워 둠)
        if (cand) { o.rack = cand.code; seen[cand.code] = o.id; (o.items || []).forEach(function (i) { if (i.state === 'ARRIVED') i.rack = cand.code; }); d.rackLog.push({ id: U.uid('rl'), no: d.rackLog.length + 1, at: PW.now(), rack: cand.code, from: from, kind: '이동', orderId: o.id, tracking: '', stockNo: '', nodataNo: '', actor: '시스템' }); }
      });
    }
  } catch (e) { console.error(e); } });
  // 출고완료되면 랙을 자동으로 비움(출고 뒤에는 활성 주문이 아니라 칸이 바로 비는 것으로 보이지만 주문의 랙 칸·기록도 정리)
  PW.hooks.status.push(function (o, from, to, opt, actor) {
    if (to === 'OUT_DONE' && o.rack) { var r = o.rack; o.lastRack = r; clearOne({ type: 'order', o: o }, '출고완료 자동'); }
    // 출고취소(출고완료 → 출고대기)로 돌아오면 비웠던 랙을 다시 잡음(그 칸이 비어 있을 때만)
    if (from === 'OUT_DONE' && to !== 'OUT_DONE' && o.lastRack && !o.rack) {
      var rk = db().racks.filter(function (x) { return x.code === o.lastRack; })[0];
      if (rk && rk.use !== false && rk.centerId === o.centerId && !PW.rackUse(rk.code).count) { setOn({ type: 'order', o: o }, rk.code); logFor({ type: 'order', o: o }, rk.code, '', '등록', '출고취소 복구'); }
    }
  });
  /* ---------- 부가서비스 묶음 (직꾸 배송대행 신청서와 같은 항목·요금·설명·같이 못 켜는 조합) ----------
     한 번만 넣는다(settings.addonSet). 그 뒤에는 환경설정 > 부가서비스에서 고친 값이 그대로 남는다.
     처음 만든 시험 자료(한 번도 저장되지 않은 자료)에는 묶음 값을 그대로 넣고, 이미 쓰던 자료(표시만 없는 옛 자료)에는 빠진 항목만 더한다 — 관리자가 고친 이름·요금·수량 기준·조합은 건드리지 않고 빈 칸(설명·묶음)만 채움
     줄: [코드, 이름, 요금, 수량마다, 묶음, 설명, 같이 못 켜는 코드, 처음부터 켜 둠] */
  PW.ADDON_GROUPS = ['검수옵션', '통관옵션', '포장옵션', '원산지작업 옵션', '로켓그로스작업', '가구옵션', '제거옵션', '기타옵션'];
  PW.ADDON_SET = [
    ["NO_INSPECT", "무검수", 0, 0, "검수옵션", "도착하자마자 빠른 출고를 원할시", ["INSPECT", "INSPECT_PRO", "PHOTO"]],
    ["INSPECT", "기본검수", 0, 0, "검수옵션", "운송장 상 품목 확인", ["NO_INSPECT"], 1],
    ["INSPECT_PRO", "정밀검수", 1000, 1, "검수옵션", "기본 제공 : 개봉 후 촬영 5컷\n오염,찢김,파손,기스 등 검수\n* 개당비용이며 제품 난이도에 따라 추가 요청", []],
    ["PHOTO", "해주세요", 1000, 0, "검수옵션", "* 여러 장 각도별 체크, 특별 요청시 체크\n센터 요청사항 ex.모서리부분 찍어주세요/라벨 뒷면 찍어주세요", []],
    ["LIST_CUSTOMS", "목록통관", 0, 0, "통관옵션", "제품금액 150달러 이하시 체크\n* 취하될시 간이통관 진행 + 과세처리 될수있습니다.", []],
    ["SIMPLE_CUSTOMS", "간이통관", 2500, 0, "통관옵션", "통관수수료 2500원\n항공  해운 보관료 2~5000원\n통관시 청구 됩니다.", []],
    ["BIZ_CUSTOMS", "사업자통관", 0, 0, "통관옵션", "항공 · 해운 · LCL 통관비용\n+ 통관수수료 : 33,000원\n+ 관세사 : 33,000\n+ 관·부가세 : 실비\n+ 국내 도착 후 운임 : 착불(용달 · 화물택배)\n* 직접 픽업 또는 배차 가능\n* 통관시 합산 청구 됩니다.", []],
    ["PACK_ASIS", "바로포장", 0, 0, "포장옵션", "센터에 도착한 포장된 상태 그대로 실사촬영후 바로 발송", []],
    ["REPACK", "포장보완 요청", 0, 0, "포장옵션", "난이도에 따라 비용이 달라질 수 있습니다.\n실사확인후 포장보완이 더 필요한경우 추가요청 가능\n포장보완 이후 실사확인후 결제시 포스트윙은 출고이후 파손에 대해 책임지지 않습니다.", ["NO_INSPECT"]],
    ["BUNDLE_SHIP", "묶음배송(합배송)", 1000, 0, "포장옵션", "주문건 2건이내 무료 2건이상시 건당 1000원부과\n*합포장 박스규격초과시 박스비용 추가비용 발생합니다.\n출고대기 이후로 불가능 또는 묶음수수료 건당 2000원 추가발생", []],
    ["OPT35", "뽁뽁이포장(소)", 800, 1, "포장옵션", "*M당 금액입니다(높이40cm)", ["NO_INSPECT", "OPT36", "OPT37"]],
    ["OPT37", "뽁뽁이포장(대)", 1000, 1, "포장옵션", "*M당 금액입니다(높이70cm)", ["NO_INSPECT", "OPT35", "OPT36"]],
    ["OPT61", "공기주입 에어캡(소)", 2000, 1, "포장옵션", "*높이 30cm이며 M당 금액입니다.", ["NO_INSPECT", "OPT62", "OPT63"]],
    ["OPT62", "공기주입 에어캡(중)", 3000, 1, "포장옵션", "*높이 50cm이며 M당 금액입니다.", ["NO_INSPECT", "OPT61", "OPT63"]],
    ["OPT63", "공기주입 에어캡(대)", 4000, 1, "포장옵션", "*높이 70cm이며 M당 금액입니다.", ["NO_INSPECT", "OPT61", "OPT62"]],
    ["OPT64", "종이코너 보호대", 2000, 1, "포장옵션", "*M당 금액입니다.", ["NO_INSPECT"]],
    ["OPT65", "모서리보호대(플라스틱)", 2000, 1, "포장옵션", "*상부4개/하부4개(총8개 금액입니다)", ["NO_INSPECT"]],
    ["OPT66", "발포지", 2000, 1, "포장옵션", "*M당 금액입니다.", ["NO_INSPECT"]],
    ["OPT83", "노끈", 300, 1, "포장옵션", "*M당 금액입니다.", []],
    ["OPT74", "opp(소)", 200, 1, "포장옵션", "17 x 18\n*개당비용입니다.", ["OPT75", "OPT76", "OPT77"]],
    ["OPT75", "opp(중)", 300, 1, "포장옵션", "40 x 60\n*개당비용입니다.", ["OPT74", "OPT76", "OPT77"]],
    ["OPT76", "opp(대)", 400, 1, "포장옵션", "60 x 80\n*개당비용입니다.", ["OPT74", "OPT75", "OPT77"]],
    ["OPT77", "opp(특대)", 1000, 1, "포장옵션", "100 x 150\n*개당비용입니다.(PE 특대봉투)", ["OPT74", "OPT75", "OPT76"]],
    ["OPT38", "폴리백포장(소)", 300, 1, "포장옵션", "25 x 35\n*개당비용입니다.", ["NO_INSPECT", "OPT39", "OPT40"]],
    ["OPT39", "폴리백포장(중)", 600, 1, "포장옵션", "40 x 50\n*개당비용입니다.", ["NO_INSPECT", "OPT38", "OPT40"]],
    ["OPT40", "폴리백포장(대)", 900, 1, "포장옵션", "50 x 70\n*개당비용입니다.", ["NO_INSPECT", "OPT38", "OPT39"]],
    ["OPT78", "마대(중)", 600, 1, "포장옵션", "80 x 100\n*개당비용입니다.", []],
    ["OPT79", "마대(대)", 900, 1, "포장옵션", "120 x 150\n*개당비용입니다.", []],
    ["OPT85", "마대(특대)", 1200, 1, "포장옵션", "160 x 220\n*개당비용입니다.", []],
    ["OPT80", "박스포장(미니)", 800, 1, "포장옵션", "24*14*11\n*개당비용입니다.", []],
    ["OPT41", "박스포장(소1)", 1500, 1, "포장옵션", "43*21*27\n*개당비용입니다.", ["NO_INSPECT", "OPT42", "OPT43", "OPT44", "OPT88"]],
    ["OPT88", "박스포장(소2)", 2000, 1, "포장옵션", "53*23*29\n*개당비용입니다.", ["NO_INSPECT", "OPT41", "OPT42", "OPT43", "OPT44"]],
    ["OPT42", "박스포장(중)", 2800, 1, "포장옵션", "30 x 50 x 60\n*개당비용입니다.", ["NO_INSPECT", "OPT41", "OPT43", "OPT44", "OPT88"]],
    ["OPT43", "박스포장(대)", 3500, 1, "포장옵션", "40 x 50 x 60\n*개당비용입니다.", ["NO_INSPECT", "OPT41", "OPT42", "OPT44", "OPT88"]],
    ["OPT44", "박스포장(특대)", 7500, 1, "포장옵션", "110 x 65 x 45\n*개당비용입니다.", ["NO_INSPECT", "OPT41", "OPT42", "OPT43", "OPT88"]],
    ["OPT84", "파렛트 포장", 50000, 1, "포장옵션", "포스트윙 파렛트사용 및 랩작업비용 입니다\n포스트윙 파렛트사이즈 100*120,다른 사이즈 원하시 고객센터로 문의 해주세요", []],
    ["OPT92", "랩핑포장", 20000, 1, "포장옵션", "", []],
    ["MULTIBOX", "멀티박스", 2000, 1, "포장옵션", "멀티건은 첫 번째 박스만 무료이고 나머지 박스는\n유료로 진행됩니다", []],
    ["SPLIT_SHIP", "분리배송", 0, 1, "포장옵션", "무료 센터에 박스가1개 도착했으나 주문서 여러개로 출고희망시 체크(부자재 필요시 비용 별도)\n*운송비용 결제 이후로 변경시 분리수수료 2000원발생", []],
    ["OPT93", "창고료", 500, 1, "포장옵션", "", []],
    ["OPT94", "지게차", 20000, 1, "포장옵션", "", []],
    ["OPT51", "도장", 100, 1, "원산지작업 옵션", "*개당비용입니다.\n불멸잉크(지워지지않는)로 작업됩니다", []],
    ["OPT52", "스티커", 70, 1, "원산지작업 옵션", "*개당비용입니다.", []],
    ["OPT95", "14세 스티커", 150, 1, "원산지작업 옵션", "", []],
    ["OPT53", "미싱", 200, 1, "원산지작업 옵션", "*개당비용입니다.", []],
    ["OPT86", "꼬리표 라벨", 150, 1, "원산지작업 옵션", "*개당비용입니다.", []],
    ["OPT87", "핸드건(택총)", 300, 1, "원산지작업 옵션", "*개당비용입니다.", []],
    ["OPT82", "바코드 부착", 150, 1, "로켓그로스작업", "*개당비용입니다.", []],
    ["OPT89", "부착문서", 500, 1, "로켓그로스작업", "*.개당 비용입니다.", []],
    ["OPT91", "동봉서류", 500, 1, "로켓그로스작업", "* 개당비용입니다.", []],
    ["OPT90", "로켓그로스 파렛트포장", 45000, 0, "로켓그로스작업", "쿠팡 파렛트로 랩작업 비용입니다", []],
    ["OPT98", "밀크런 택배 핸들링 비용", 10000, 0, "로켓그로스작업", "", []],
    ["OPT45", "가구 정밀 검수", 20000, 1, "가구옵션", "색상, 다리여부, 기타 부속품 여부 확인\n난이도에 따라 별도 추가 청구비용발생", []],
    ["OPT46", "박스 내부 에어캡 추가", 3000, 1, "가구옵션", "의자 다리, 팔걸이 등 배송 중 흔들릴 수 있는 부분에\n에어캡 추가하여 흔들림 방지\n*1M당 3000원", []],
    ["OPT48", "박스 모서리 보완", 2000, 1, "가구옵션", "박스 모서리 부분 손상 방지를 위해 종이아대 보완 포장\n*1M당 비용", []],
    ["OPT50", "외부 나무 보완 포장", 10000, 1, "가구옵션", "사이즈별 차등 / 외부에 수출용 목재 보완 포장", []],
    ["UNBOX", "택배박스 제거", 0, 0, "제거옵션", "*무료\n신발박스제거/의류박스제거", ["NO_INSPECT"]],
    ["LABEL_OFF", "영수증 및 라벨 제거", 0, 0, "제거옵션", "*무료\n수량 5개이상부터 500원/개", ["NO_INSPECT"]],
    ["OPT81", "KC마크 부착", 300, 1, "기타옵션", "*개당비용입니다.", []],
    ["ISLAND", "도서산간[지역별상이]", 3000, 0, "기타옵션", "제주도 및 도서산간지역 필수로 체크해주세요\n지역별로 금액이 상이할수있으며 진행이후\n추가금 청구될수있습니다.", []],
    ["OPT69", "원산지 증명서 발급", 30000, 0, "기타옵션", "", []],
    ["OPT70", "취급주의 스티커", 100, 0, "기타옵션", "", []],
    ["OPT73", "어댑터(돼지코)", 1800, 0, "기타옵션", "", []]
  ];
  PW.applyAddonSet = function (d) {
    var s = (d || PW.db).settings; if (!s || !s.addons || s.addonSet === 'zk1') return false;
    var old = {}, fresh = !(d || PW.db).rev || PW._fresh === true; s.addons.forEach(function (a) { old[a.code] = a; });
    var out = PW.ADDON_SET.map(function (r) {
      var a = old[r[0]], isNew = !a; if (isNew) a = { code: r[0], pick: true, auto: '' }; delete old[r[0]];
      if (isNew || fresh) { a.name = r[1]; a.price = r[2]; a.perQty = !!r[3]; a.group = r[4]; a.desc = r[5]; a.not = r[6]; a.def = !!r[7]; }
      else {   // 쓰던 자료에 이미 있는 항목: 운영 값은 그대로, 빈 칸만
        if (!a.name) a.name = r[1]; if (a.price === undefined || a.price === null || a.price === '') a.price = r[2]; if (a.perQty === undefined) a.perQty = !!r[3];
        if (!a.group) a.group = r[4]; if (!a.desc) a.desc = r[5]; if (a.not === undefined) a.not = r[6]; if (a.def === undefined) a.def = !!r[7];
      }
      if (a.pick === undefined) a.pick = true; if (a.auto === undefined) a.auto = '';
      return a;
    });
    Object.keys(old).forEach(function (k) { out.push(old[k]); });   // 포스트윙에만 있던 항목(일회용 파렛트·박스 교체 등)은 뒤에 그대로
    s.addons = out; s.addonSet = 'zk1';
    return true;
  };
  /* 검수옵션 설명 바꿈(대표 지시 12/6) — 한 번만, 옛 기본 글 그대로일 때만(관리자가 고친 글은 그대로) */
  PW.ensure(function (d) {
    PW.applyAddonSet(d);   // 처음 자료는 묶음 값을 먼저 넣은 뒤 고침(아래 묶음 넣기가 덮어쓰지 않게)
    var s = d.settings; if (!s || !s.addons || s.addonDesc1) return;
    var sp = function (t) { return String(t || '').replace(/\s+/g, ' ').trim(); };
    var NEW = { NO_INSPECT: ['포스트윙 센터 도착후 불법제품인지 개봉 및 확인후 다시 테이프로 재포장합니다.', '도착하자마자 빠른 출고를 원할시'], INSPECT: ['운송장 내 품목확인', '운송장 상 품목 확인'],
      INSPECT_PRO: ['100개이상 800원/개 오염,찢김,파손,기스 검수 개당비용이며 제품 난이도에 따라', '기본 제공 : 개봉 후 촬영 5컷\n오염,찢김,파손,기스 등 검수\n* 개당비용이며 제품 난이도에 따라 추가 요청'] };
    s.addons.forEach(function (a) { var r = NEW[a.code]; if (r && sp(a.desc) === r[0]) a.desc = r[1]; });
    s.addonDesc1 = true; if (d.rev) PW.save();
  });
  /* 포장옵션(대표 지시 12/6): 바로포장은 고객 신청서에서 숨김(사용 안 함 — 지난 주문 기록 때문에 지우지 않음), 포장보완 → 포장보완 요청. 한 번만 */
  PW.ensure(function (d) {
    PW.applyAddonSet(d);   // 처음 자료는 묶음 값을 먼저 넣은 뒤 고침(아래 묶음 넣기가 덮어쓰지 않게)
    var s = d.settings; if (!s || !s.addons || s.addonPack1) return;
    s.addons.forEach(function (a) { if (a.code === 'PACK_ASIS') { a.pick = false; a.def = false; } if (a.code === 'REPACK' && (a.name === '포장보완' || a.name === '포장 보완(에어캡)')) a.name = '포장보완 요청'; });
    s.addonPack1 = true; if (d.rev) PW.save();
  });
  /* 포장옵션 2차(대표 시안 12/6): 묶음배송 → 묶음배송(합배송), 포장보완 요청 설명 세 줄, 실사촬영 설명 두 줄. 한 번만, 옛 기본 값일 때만 */
  PW.ensure(function (d) {
    PW.applyAddonSet(d);
    var s = d.settings; if (!s || !s.addons || s.addonPack7) return;
    var sp = function (t) { return String(t || '').replace(/\s+/g, ''); };
    var OLD = '난이도에 따라 비용이 달라질 수 있습니다. 실사확인후 포장보완이 더 필요한경우 추가요청 가능 포장보완 이후 실사확인후 결제시 포스트윙은 출고이후 파손에 대해 책임지지 않습니다.';
    s.addons.forEach(function (a) {
      if (a.code === 'BUNDLE_SHIP' && a.name === '묶음배송') a.name = '묶음배송(합배송)';
      if (a.code === 'PHOTO' && ['실사촬영', '실사 촬영', '추가 촬영', '실사촬영 해주세요', '추가 촬영 해주세요'].indexOf(a.name) >= 0) a.name = '해주세요';
      if (a.code === 'PHOTO' && (sp(a.desc) === sp('*여러 장 각도별 사진 필요시 체크 (개당비용) ex.모서리부분 찍어주세요/라벨 뒷면 찍어주세요') || sp(a.desc) === sp('* 여러 장 각도별 특별 촬영 요청시 체크 (기본 5장) 센터 요청사항 ex.모서리부분 찍어주세요/라벨 뒷면 찍어주세요'))) a.desc = '* 여러 장 각도별 체크, 특별 요청시 체크\n센터 요청사항 ex.모서리부분 찍어주세요/라벨 뒷면 찍어주세요';   // 옛 기본 글·12/6 중간 글 둘 다
      if (a.code === 'REPACK' && sp(a.desc) === sp(OLD)) a.desc = '난이도에 따라 비용이 달라질 수 있습니다.\n실사확인후 포장보완이 더 필요한경우 추가요청 가능\n포장보완 이후 실사확인후 결제시 포스트윙은 출고이후 파손에 대해 책임지지 않습니다.';
    });
    s.addonPack7 = true; if (d.rev) PW.save();
  });
  /* 개당·M당 항목 수량 받기(대표 지적 12/6 "개당 비용이라는데 개수가 안 나오네"): 설명이 개당인데 수량마다(perQty)가 꺼진 항목을 켬. 한 번만 — 그 뒤 관리자가 끈 것은 그대로 */
  PW.ensure(function (d) {
    PW.applyAddonSet(d);
    var s = d.settings; if (!s || !s.addons || s.addonQty1) return;
    var ON = ['INSPECT_PRO', 'OPT51', 'OPT52', 'OPT53', 'OPT86', 'OPT87', 'OPT82', 'OPT89', 'OPT91', 'OPT81', 'OPT95'];
    s.addons.forEach(function (a) { if (ON.indexOf(a.code) >= 0 && !a.perQty) a.perQty = true; });
    s.addonQty1 = true; if (d.rev) PW.save();
  });
  /* 사업자통관 설명 통째로 바꿈(대표 지시 12/6, 글자 그대로) — 한 번만 */
  PW.ensure(function (d) {
    PW.applyAddonSet(d);
    var s = d.settings; if (!s || !s.addons || s.addonBizDesc1) return;
    s.addons.forEach(function (a) { if (a.code === 'BIZ_CUSTOMS') a.desc = "항공 · 해운 · LCL 통관비용\n+ 통관수수료 : 33,000원\n+ 관세사 : 33,000\n+ 관·부가세 : 실비\n+ 국내 도착 후 운임 : 착불(용달 · 화물택배)\n* 직접 픽업 또는 배차 가능\n* 통관시 합산 청구 됩니다."; });
    s.addonBizDesc1 = true; if (d.rev) PW.save();
  });
  /* 부가서비스 요금 브라우저마다 다르던 오류(대표 지시 12/6 "회원마다 부가서비스 가격은 똑같아야 된다"):
     처음 자료인데도 앞의 다른 채우기가 저장해 rev 가 올라가 「쓰던 자료」로 보여, store.js 옛 기본 이름·요금이 남았음.
     옛 기본값(요금·수량마다가 옛 기본과 같음)이 그대로인 항목만 PW.ADDON_SET 값으로 맞춤 — 관리자가 바꾼 값은 그대로. 한 번만 */
  var OLD_BASE = { INSPECT: [1000, true], INSPECT_PRO: [3000, true], PHOTO: [1000, true], REPACK: [2000, false], UNBOX: [1000, true], LABEL_OFF: [500, true], MULTIBOX: [3000, true], ISLAND: [3000, false], BIZ_CUSTOMS: [5000, false] };
  var OLD_NAMES = { INSPECT: ['일반검수'], UNBOX: ['신발·의류 박스 제거'], LABEL_OFF: ['영수증·라벨 제거'], MULTIBOX: ['멀티박스(박스 추가)'], ISLAND: ['도서산간'], BIZ_CUSTOMS: ['사업자 통관'] };
  PW.ensure(function (d) {
    PW.applyAddonSet(d);
    var s = d.settings; if (!s || !s.addons || s.addonFix1) return;
    var SET = {}; PW.ADDON_SET.forEach(function (r) { SET[r[0]] = r; });
    s.addons.forEach(function (a) {
      var o = OLD_BASE[a.code], r = SET[a.code]; if (!r) return;
      if (o && +a.price === o[0] && !!a.perQty === o[1] && (+a.price !== r[2] || !!a.perQty !== !!r[3])) { a.price = r[2]; if (!(a.code === 'INSPECT_PRO' && a.perQty)) a.perQty = !!r[3]; }
      if (OLD_NAMES[a.code] && OLD_NAMES[a.code].indexOf(a.name) >= 0) a.name = r[1];
    });
    s.addonFix1 = true; if (d.rev) PW.save();
  });
  PW.ensure(function (d) { try { PW.applyAddonSet(d); if (!d.settings.menuOff) d.settings.menuOff = ['mall']; if (!d.settings.addonDef) { d.settings.addonDef = 1; d.settings.addons.forEach(function (x) { if (x.code === 'INSPECT') x.def = true; }); }
    (d.pages || []).forEach(function (pg) { if (pg.slug === 'footer' && (pg.body === '<p>© 주식회사 포스트윙. All rights reserved.</p>' || pg.body === '<p>© Since 2018 주식회사 포스트윙. All rights reserved.</p>')) pg.body = '<p>포스트윙은 관세법 등 관련 규정을 준수하고 불법 물품을 취급하지 않으며, 분할배송에 의한 가격 허위신고(15만원 이하로 임의 조정) 등 구매자의 불법 사항 요청에는 일체 협조하지 않습니다. 또한 자가사용 목적을 제외한 판매용·사업 용도로 구입한 상품은 사업자 명의로 배송 신청을 하셔야 하며, 허위신고로 발생하는 불이익은 책임지지 않습니다.</p><p>© Since 2018 주식회사 포스트윙. All rights reserved.</p>'; }); } catch (e) { console.error(e); } });
  /* 운임표 기본값 (2026-12-02 대표 지시 "직꾸 기준으로 일단 운임표는 만들어봐"): 직꾸 공개 운임표의 식을 옮김. 한 번만 넣는다(settings.rateSet).
     그 뒤에는 환경설정 > 배송비 요율에서 고친 값이 그대로 남는다. 등급 없는 줄 = 1레벨(Basic), grade 2 = Seller, grade 3 = VIP.
     줄: [센터, 방식, 최소, 단위, 끝, [등급별 기본 base], per, 구간([upto, [등급별 base], per])…] */
  var ZK_RATES = [
    ['WH', 'SEA', 1, 0.5, 1600, [4640, 4440, 4240], [1460, 1460, 1460], []],
    ['WH', 'AIR', 0.5, 0.5, 400, [4580, 4290, 3990], [3040, 3040, 3040], [[0.5, [7120, 6830, 6530], [0, 0, 0]], [200, [4120, 3830, 3530], [4000, 4000, 4000]]]],
    ['WH', 'LCL', 0.5, 0.1, 100, [5000, 5000, 5000], [105000, 102000, 100000], [[0.5, [90000, 87000, 85000], [0, 0, 0]], [1, [118000, 115000, 113000], [0, 0, 0]], [80, [5000, 5000, 5000], [113000, 110000, 108000]]]],
    ['YW', 'LCL', 1, 0.1, 120, [5000, 5000, 5000], [107000, 104000, 102000], [[80, [5000, 5000, 5000], [117000, 114000, 112000]]]],
    // 직꾸에 없는 구간은 위해 값을 임시로 씀(확정 전)
    ['YW', 'SEA', 1, 0.5, 1600, [4640, 4440, 4240], [1460, 1460, 1460], []],
    ['GZ', 'SEA', 1, 0.5, 1600, [4640, 4440, 4240], [1460, 1460, 1460], []],
    ['GZ', 'AIR', 0.5, 0.5, 400, [4580, 4290, 3990], [3040, 3040, 3040], [[0.5, [7120, 6830, 6530], [0, 0, 0]], [200, [4120, 3830, 3530], [4000, 4000, 4000]]]]
  ];
  PW.applyRateSet = function (d) {
    var s = (d || PW.db).settings; if (!s || !s.rates || s.rateSet === 'zk1') return false;
    ZK_RATES.forEach(function (z) {
      if (!s.centers.some(function (c) { return c.id === z[0]; })) return;
      s.rates = s.rates.filter(function (r) { return !(r.centerId === z[0] && r.methodId === z[1]); });
      [null, 2, 3].forEach(function (g, i) {
        if (g != null && !(s.grades || []).some(function (x) { return x.no === g; })) return;
        var row = { centerId: z[0], methodId: z[1], base: z[5][i], per: z[6][i], min: z[2], step: z[3], max: z[4] };
        if (z[7].length) row.tiers = z[7].map(function (t) { return { upto: t[0], base: t[1][i], per: t[2][i] }; });
        if (g != null) row.grade = g;
        s.rates.push(row);
      });
    });
    s.rateSet = 'zk1';
    return true;
  };
  PW.ensure(function (d) { try { PW.applyRateSet(d); } catch (e) { console.error(e); } });
  /* 2026-12-27 대표 지시: 중국 창고 실제 주소를 넣음. 임시 주소(○○)로 남아 있는 센터만 바꾸고, 관리자가 고친 주소는 건드리지 않음. 한 번만(settings._ctrAddr1227).
     주소 끝에 회원 사서함 번호가 붙어 「… (邮翼物流) PW0000」 꼴이 됨. recv = 창고에서 받는 사람 이름(있으면 회원 이름 대신 씀) */
  var CENTER_ADDR = {
    WH: { addr: '山东省威海市经济技术开发区 海埠路288号海联集装箱场站(北蓝色大棚C05号 普明收货区) (邮翼物流)', tel: '13081493568', recv: '肖晓斌', zip: '264200' },
    YW: { addr: '浙江省金华市义乌市 塔下州1区46幢1单元1楼仓库 (邮翼物流)', tel: '17757954143', recv: '邮翼的货', zip: '322000' },
    GZ: { addr: '广东省广州市白云区 白云湖街道 夏花一路 176-4-A101 广银进出口有限公司 (邮翼物流)', tel: '19128297662', recv: '阿伟', zip: '510000' }
  };
  PW.ensure(function (d) {
    try {
      var s = d.settings; if (!s || !s.centers || s._ctrAddr1227) return;
      s.centers.forEach(function (c) { var n = CENTER_ADDR[c.id]; if (n && /○○/.test(c.addr || '')) { c.addr = n.addr; c.tel = n.tel; c.recv = n.recv; c.zip = n.zip; } });
      s._ctrAddr1227 = true; if (d.rev) PW.save();
    } catch (e) { console.error(e); }
  });
  /* 2026-12-27 대표 지시 "우리도 1kg 5900원에 맞춰 봐": 해운 기본(1레벨) 1kg 만 6,100 → 5,900. 1.5kg 부터와 등급 줄은 그대로. 요율을 손으로 고친 줄은 건드리지 않음. 한 번만(settings._sea1kg5900) */
  PW.ensure(function (d) {
    try {
      var s = d.settings; if (!s || !s.rates || s._sea1kg5900) return;
      s.rates.forEach(function (r) { if (r.methodId === 'SEA' && r.grade == null && +r.base === 4640 && +r.per === 1460 && +r.min === 1 && !(r.tiers && r.tiers.length)) r.tiers = [{ upto: 1, base: 5900, per: 0 }]; });
      s._sea1kg5900 = true; if (d.rev) PW.save();
    } catch (e) { console.error(e); }
  });
  /* 2026-12-29 대표 지시: 고객센터 전화를 넣음. 인천 센터는 없으므로(사무소) 임시 주소·전화를 지우고, 바닥 글·약관의 주소는 「인천광역시」로만 적음. 한 번만(settings._co1229) */
  PW.ensure(function (d) {
    try {
      var s = d.settings; if (!s || !s.company || s._co1229) return;
      var co = s.company, a = s.arrive;
      if (!co.csTel) co.csTel = '010-8593-8688';
      if (!co.addr || co.addr === '경기도 김포시') co.addr = '인천광역시';
      if (a) { if (/○○/.test(a.addr || '')) a.addr = ''; if (a.tel === '032-000-0000') a.tel = ''; }
      (d.pages || []).forEach(function (p) { if (p && typeof p.body === 'string' && p.body.indexOf('주식회사 포스트윙 · 경기도 김포시') >= 0) p.body = p.body.split('주식회사 포스트윙 · 경기도 김포시').join('주식회사 포스트윙 · 인천광역시'); });
      s._co1229 = true; if (d.rev) PW.save();
    } catch (e) { console.error(e); }
  });
  /* 2026-12-31 대표 지시: 특송사에서 받은 CJ대한통운 운송장 5만 개(일련번호 30983127601 ~ 30983177600)를 넣음. 전자상거래는 위해만 — 해운 4만 · 항공 1만.
     LCL 은 택배 운송장을 쓰지 않으므로 「자동 배정 못 함」 기록에서 뺌. 한 번만(settings._band1231) */
  PW.ensure(function (d) {
    try {
      var s = d.settings; if (!s || s._band1231 || !d.ivcBands) return;
      var mk = function (n) { return PW.krNoMake('CJ대한통운', String(n)); };
      var add = function (title, m, f, t) {
        if (d.ivcBands.some(function (b) { return b.use && b.carrier === 'CJ대한통운' && String(b.begin) === mk(f); })) return;
        var no = Math.max.apply(null, [0].concat(d.ivcBands.map(function (b) { return b.no || 0; }))) + 1;
        d.ivcBands.push({ id: 'iv' + no, no: no, title: title, centerId: 'WH', methodId: m, carrier: 'CJ대한통운', begin: mk(f), end: mk(t), used: 0, use: true, fmt: 2, created: PW.today() });
      };
      add('위해 해운 (특송사 2026-11-13 발급분)', 'SEA', 30983127601, 30983167600);
      add('위해 항공 (특송사 2026-11-13 발급분)', 'AIR', 30983167601, 30983177600);
      d.ivcMiss = (d.ivcMiss || []).filter(function (m) { return !(m.methodId === 'LCL' || (m.centerId === 'WH' && (m.methodId === 'SEA' || m.methodId === 'AIR'))); });
      s._band1231 = true; if (d.rev) PW.save();
    } catch (e) { console.error(e); }
  });
  /* 2027-01-02 대표 지시: 적용환율(195)이 고시환율(201.42)·시세(약 199.9)보다 낮아 구매대행이 손해.
     오늘부터 208원(시세 + 약 4%)을 적용. 한 번만(settings._fx0102) */
  PW.ensure(function (d) {
    try {
      var s = d.settings; if (!s || s._fx0102 || !s.fxHist || !s.fx) return;
      if (!(+s.fx.CNY >= 208)) {
        s.fxHist.push({ id: 'fh0102', cur: 'CNY', from: '2027-01-02', rate: 208, at: '2027-01-02 08:00' });
        s.fx.CNY = 208;
      }
      s._fx0102 = true; if (d.rev) PW.save();
    } catch (e) { console.error(e); }
  });

  /* 고객 사이트 큰 메뉴 켜고 끄기. key: mall · s1688. 관리자 > 개발관리 > 시스템 현황에서 바꾼다 */
  /* 7차 d2_web: 통관품목 기본 자료 확대(19개 → 아름 품목관리 수준 카테고리 15 · 품목 299).
     품목 이름·영문·중문·목록통관 여부는 아름 품목관리 원본(기획/참고캡처/아름_3_설정랙/23_ctmsitem.json)의 공개 분류 이름, HS CODE 는 관세율표(HS 6단위) 기준으로 붙인 값.
     기존 자료가 있는 브라우저에도 한 번만 더함(settings._ctms300). 같은 카테고리에 같은 이름 품목이 이미 있으면 건드리지 않고 건너뜀.
     한 줄 = 카테고리|이름|영문|중문|HS|표시(N 일반통관 · A 항공 반입 금지) */
  PW.CUSTOMS_BASE = [
      '가구/조명|가구부품|furniture parts|家具配件|9403.90|~가구/조명|랜턴등|Lantern|灯具|9405.40|~가구/조명|램프|Lamp|灯具|9405.20|~가구/조명|매트리스|Mattresses|床垫|9404.29|~가구/조명|방석|Cushions|靠垫|9404.90|~가구/조명|베개|Pillow|枕头|9404.90|',
      '가구/조명|보행기|baby walker|推车|9401.80|~가구/조명|블라인드|Blind|窗帘用品|6303.92|~가구/조명|선반|shelf|架子|9403.20|~가구/조명|쇼파|sofa|沙发|9401.61|~가구/조명|수납장|storage|收纳箱|9403.60|~가구/조명|슬리핑백(침낭)|Sleeping bag|睡袋|9404.30|',
      '가구/조명|시계|clock|表|9105.21|~가구/조명|실내조명기구|Indoor Lighting Fixtures|照明灯具|9405.10|~가구/조명|아동용침대|Children’s bed|儿童床|9403.50|~가구/조명|액자|frame|相框|4414.00|~가구/조명|양탄자류|Carpet|地垫|5703.30|~가구/조명|유아용의자|Baby chair|儿童椅|9401.71|',
      '가구/조명|의료용의자|Medical Chairs|医用椅子|9402.10|~가구/조명|의자|Chair|椅子|9401.79|~가구/조명|이불|Quilt|被子|9404.90|~가구/조명|인테리어 장식품|Interior decorations|装饰品|3926.40|~가구/조명|전기방석|Electric Cushion|电垫座垫|6301.10|~가구/조명|전기스탠드|Floor lamp|灯具|9405.20|',
      '가구/조명|전기장판|Electric blanket|电热毯|6301.10|~가구/조명|정리함|utility box|收纳箱|3924.90|~가구/조명|책상|Desk|桌子|9403.30|~가구/조명|책장|Bookcase|书架|9403.60|~가구/조명|침대|Bed|床|9403.50|~가구/조명|침대커버|Bedcover|床罩|6304.19|',
      '가구/조명|카시트|Car Seat|汽车垫|9401.20|~가구/조명|카펫|Carpet|地垫|5703.30|~가구/조명|커튼|Curtain|窗帘|6303.92|~가구/조명|쿠션|Cushion|靠垫|9404.90|~가구/조명|쿠션솜|Cushion Cotton|棉垫|5601.22|~가구/조명|테이블|Table|桌子|9403.60|',
      '가구/조명|테이블보|Tablecloths|桌垫|6302.59|~가구/조명|행거|hanger|衣挂|9403.20|~가구/조명|형광등기구|Luminaire|灯具|9405.10|~가구/조명|화분|flowerpot|花盆|6914.90|~가구/조명|휴대용전등|Portable lights|移动光源|8513.10|~가구/조명|LED램프|LED Lamp|灯具|8539.50|',
      '고무|밴드|rubber band|橡皮圈儿|4016.99|~고무|콘돔|condom|安全套|4014.10|~고무|튜브|rubber tube|橡皮圈|4009.11|~기타품목|기타|etc|기타|9999.99|~기타품목|통관품목선택필요|Select item|통관품목선택필요|9999.99|~디지털/공구|가습기|humidifier|加湿器|8509.80|',
      '디지털/공구|가전제품|home appliances|家用电器|8509.80|~디지털/공구|건전지|battery|电池|8506.10|~디지털/공구|계산기|calculator|计算器|8470.10|~디지털/공구|고데기|straightener|矫直机|8516.32|~디지털/공구|공구/기계|tool|工具|8205.59|~디지털/공구|공기청정기|air cleaner|空气净化器|8421.39|',
      '디지털/공구|공기청정기필터|air cleaner filter|空气滤清器|8421.99|~디지털/공구|그래픽카드|graphic card|显示卡|8473.30|~디지털/공구|네비게이션|navigation|导航仪|8526.91|~디지털/공구|네일아트용램프|nail lamp|美甲用品|8543.70|~디지털/공구|노트북 PC|notebook|笔记本电脑|8471.30|~디지털/공구|드라이어|hair dryer|吹风机|8516.31|',
      '디지털/공구|디지털제품|Digital Products|数码产品|8543.70|~디지털/공구|라디오|radio|收音机|8527.19|~디지털/공구|라우터|router|路由器|8517.62|~디지털/공구|마이크|microphone|麦克风|8518.10|~디지털/공구|메인보드|mainboard|主板|8473.30|~디지털/공구|모니터|monitor|显示屏|8528.52|',
      '디지털/공구|무선마우스|wireless mouse|无线鼠标|8471.60|~디지털/공구|무선키보드|wireless keyboard|无线键盘|8471.60|~디지털/공구|문구용품|stationery|文具用品|4820.10|~디지털/공구|믹서기|blender|榨汁机|8509.40|~디지털/공구|바코드스캐너|barcode scanner|条形码扫描机|8471.90|~디지털/공구|배터리케이스|battery case|电池盒|8507.60|A',
      '디지털/공구|보조배터리|power bank|充电宝|8507.60|A~디지털/공구|보풀제거기|lint removal|数码产品|8509.80|~디지털/공구|블랙박스|black box|黑匣子|8525.89|~디지털/공구|블루투스스피커|bluetooth speaker|蓝牙音箱|8518.21|~디지털/공구|사무용품|office supplies|办公用品|3926.10|~디지털/공구|셀카봉|selfie stick|自拍杆|9620.00|',
      '디지털/공구|스마트워치|smartwatch|智能手表|8517.62|~디지털/공구|스마트폰|smart phone|智能手机|8517.13|~디지털/공구|안마기|massager|按摩仪|9019.10|~디지털/공구|암밴드|armband|数码产品|4202.32|~디지털/공구|액정보호필름|phone film|手机用品|3919.90|~디지털/공구|어댑터|adapter|适配器|8504.40|',
      '디지털/공구|유선마우스|mouse|鼠标|8471.60|~디지털/공구|유선스피커|speaker|扬声器|8518.22|~디지털/공구|유선키보드|keyboard|键盘|8471.60|~디지털/공구|이발기|hair-clipper|理发推子|8510.20|~디지털/공구|이어캡|earcap|耳套|8518.90|~디지털/공구|이어폰|earphone|耳机|8518.30|',
      '디지털/공구|인두기|soldering iron|熨斗|8515.11|~디지털/공구|자동차부품|car parts|汽车配件|8708.99|~디지털/공구|전기면도기|electric shaver|电动剃须刀|8510.10|~디지털/공구|전자담배|Electronic cigarette|电子烟|8543.40|A~디지털/공구|전자사전|electronic dictionary|电子词典|8543.70|~디지털/공구|충전지|rechargeable battery|充电宝|8507.60|A',
      '디지털/공구|카드리더기|card reader|读卡器|8471.90|~디지털/공구|카메라|camera|相机|8525.89|~디지털/공구|카메라렌즈|camera lens|摄影机镜头|9002.11|~디지털/공구|커넥터|connector|连接器|8536.69|~디지털/공구|커피머신|Coffee machine|咖啡机|8516.71|~디지털/공구|컴퓨터|computer|电脑|8471.41|',
      '디지털/공구|컴퓨터부품|computer parts|电脑配件|8473.30|~디지털/공구|케이블|cable|数据线|8544.42|~디지털/공구|태블릿 PC|tablet pc|平板电脑|8471.30|~디지털/공구|프로젝터|projector|投影机|8528.62|~디지털/공구|프린터|printer|印相机|8443.32|~디지털/공구|핸드폰 케이스|phone case|手机壳|3926.90|',
      '디지털/공구|핸드폰악세사리|phone accessory|手机配件|8517.79|~디지털/공구|헤드폰|headphone|头戴式受话机|8518.30|~디지털/공구|휴대폰|phone|手机|8517.13|~디지털/공구|CD플레이어|CD player|CD播放器|8519.81|~디지털/공구|CPU|CPU|处理器|8542.31|~디지털/공구|HDD|Hard Disk Drive|硬盘|8471.70|',
      '디지털/공구|MP3|MP3|MP3|8519.81|~디지털/공구|ODD|ODD|数码产品|8471.70|~디지털/공구|RAM|RAM|存储器|8473.30|~디지털/공구|SD카드|sd card|存储卡|8523.51|~디지털/공구|SSD|Solid State Disk|硬盘|8523.51|~디지털/공구|TV|TV|电视|8528.72|',
      '디지털/공구|USB메모리|usb memory|U盘|8523.51|~디지털/공구|USB허브|USB hub|USB集线器|8471.80|~생활/건강|지팡이|walking stick|拐杖|6602.00|~서적/인쇄물|기타 인쇄물|Other prints|其他印刷品|4911.99|~서적/인쇄물|신문|newspaper|报纸|4902.10|~서적/인쇄물|악보|score|乐谱|4904.00|',
      '서적/인쇄물|잡지|magazine|杂志|4902.90|~서적/인쇄물|책|book|书|4901.99|~서적/인쇄물|캘린더|calendar|日历|4910.00|~서적/인쇄물|화보집|photo book|画报|4901.99|~스포츠/레저|골프용품|golf goods|高乐夫产品|9506.39|~스포츠/레저|낚시용품|fishing goods|渔具用品|9507.90|',
      '스포츠/레저|등산용품|hiking goods|登山用品|9506.99|~스포츠/레저|보드용품|snowboard goods|滑雪板产品|9506.19|~스포츠/레저|스키용품|ski goods|滑雪产品|9506.11|~스포츠/레저|요가/기타|health goods|健身用品|9506.91|~스포츠/레저|자전거용품|bike goods|自行车产品|8714.99|~스포츠/레저|전기스쿠터|Electric scooter|电动滑板车|8711.60|A',
      '스포츠/레저|캠핑용품|camping goods|户外用品|6306.22|~식품|음식|food|食品|2106.90|N~신발|구두|shoes|鞋|6403.99|~신발|부츠|boots|靴子|6403.91|~신발|샌들|sandal|凉鞋|6402.99|~신발|슈트리|Shoe tree|鞋撑|4417.00|',
      '신발|스니커즈|sneakers|休闲鞋|6404.11|~신발|슬리퍼|slipper|拖鞋|6402.99|~신발|운동화|sneakers|运动鞋|6404.11|~신발|특수용 방화신발등|FIREPROOF SHOES|防火鞋|6401.10|~유아/생활/식품|교육완구|educational toy|益智玩具|9503.00|~유아/생활/식품|애완용품|pet items|宠物用品|4201.00|',
      '유아/생활/식품|욕실용품|bath supplies|浴室用品|3924.90|~유아/생활/식품|유리/사기류|dishware|餐具|6911.10|~유아/생활/식품|유모차|baby carriage|婴儿推车|8715.00|~유아/생활/식품|인테리어|interior|装饰品|3926.40|~유아/생활/식품|인형|doll|玩具|9503.00|~유아/생활/식품|인형옷|dolls clothing|玩具服装|9503.00|',
      '유아/생활/식품|장난감|toy|玩具|9503.00|~유아/생활/식품|주방용품|kitchen supplies|厨房用品|3924.10|~유아/생활/식품|컵|cup|水杯|3924.10|~유아/생활/식품|킥보드|kickboard|滑板车|9503.00|~유아/생활/식품|가공식품|processed food|加工食品|2106.90|N~유아/생활/식품|비타민|vitamin|维生素|2106.90|N',
      '의류|가디건|cardigan|开身衫|6110.30|~의류|가죽류|leather clothes|皮衣|4203.10|~의류|가죽장갑|Leather gloves|皮手套|4203.29|~의류|가죽포함된의류|LEATHER CLOTHES|皮衣|4203.10|~의류|강아지옷|Dog clothes|宠物服装|4201.00|~의류|고무장갑|rubber gloves|橡胶手套|4015.19|',
      '의류|넥타이|necktie|领带|6215.20|~의류|니트|knit wear|编织|6110.30|~의류|담요/모포|blanket|毯子|6301.40|~의류|드레스|Dress|连衣裙|6204.43|~의류|레깅스|leggings|打底裤|6104.63|~의류|면바지|Cotton trousers|棉质长裤|6203.42|',
      '의류|면벨트|cotton belting|棉腰带|6217.10|~의류|면장갑|cotton gloves|棉手套|6116.92|~의류|모자류|hat|帽子|6505.00|~의류|모피류(목록불가)|fur clothes|毛皮衣服|4303.10|~의류|목도리/머플러|muffler|围巾|6117.10|~의류|바지|PANTS|裤子|6203.43|',
      '의류|반바지|shorts|短裤|6203.43|~의류|베게커버|pillow cover|枕套|6302.31|~의류|셔츠|SHIRTS|衬衫|6205.20|~의류|속옷|underwear|内衣|6108.22|~의류|수영복|swimsuit|泳装|6112.41|~의류|스웨터|sweater|毛衣|6110.30|',
      '의류|스카프|scarf|丝巾|6214.40|~의류|스커트|SKIRT|裙子|6204.53|~의류|스타킹|stocking|丝袜|6115.21|~의류|스포츠용구명복|life vest|救生衣|6307.20|~의류|스포츠용장갑|Sports gloves|运动手套|6116.93|~의류|양말|socks|袜子|6115.95|',
      '의류|운동복|sportswear|运动服|6112.12|~의류|원피스|Dress|连衣裙|6204.43|~의류|유아용캐리어|child carrier|儿童行礼箱|6307.90|~의류|이불|Blanket|毯子|9404.90|~의류|인형옷|dolls clothing|娃娃衣服|9503.00|~의류|자켓/외투|JACKET|夹克|6201.40|',
      '의류|잠수복|diving suit|潜水服|6113.00|~의류|잠옷|sleepwear|睡衣|6108.32|~의류|조끼|vest|马甲|6211.43|~의류|청바지|jeans|牛仔服|6203.42|~의류|침대커버|bed cover|床罩|6304.19|~의류|커튼|curtain|窗帘|6303.92|',
      '의류|코스프레|costume play clothes|动漫服装|9505.90|~의류|코트|coat|大衣|6202.40|~의류|코팅된 기저귀커버|DIAPER COVER|尿布兜|6111.30|~의류|티셔츠|T shirt|T恤|6109.10|~의류|패딩점퍼|padded jumper|外套|6201.40|~의류|후드|hood|卫衣|6110.30|',
      '잡화|가방(가죽류)|leather bag|皮包|4202.21|~잡화|거울|mirror|镜子|7009.92|~잡화|공예용비즈|beads|小珠子|7018.10|~잡화|광택제|polish|光泽剂|3405.10|~잡화|귀걸이|earrings|耳饰|7117.19|~잡화|금고|strongbox|金库|8303.00|',
      '잡화|다이어리|schedule book|日记|4820.10|~잡화|렌즈|Lens|隐形眼镜|9001.30|~잡화|머리핀|hairpin|发饰|9615.90|~잡화|목걸이|necklace|项链|7117.19|~잡화|반지|ring|戒指|7117.19|~잡화|반지(진주)|ring|戒指|7116.10|',
      '잡화|백팩|backpack|背包|4202.92|~잡화|보온병|thermos bottle|保温瓶|9617.00|~잡화|비누/삼퓨/기타|facial cleanser|洗刷用品|3401.30|~잡화|비누/세재/광택제/양초|candle|蜡烛|3406.00|~잡화|빗|comb|梳子|9615.11|~잡화|서류가방|briefcase|文件包|4202.12|',
      '잡화|선글라스|sunglasses|太阳镜|9004.10|~잡화|손목시계|watch|手表|9102.11|~잡화|시계줄|watch band|手表带|9113.90|~잡화|안경|eyeglasses|眼镜|9004.90|~잡화|안경테|glasses frame|眼镜框|9003.11|~잡화|양산|parasol|阳伞|6601.99|',
      '잡화|에코백|eco bag|环保袋|4202.22|~잡화|여권지갑|passport holder|护照夹|4202.31|~잡화|여행용가방|suitcase|手提箱|4202.12|~잡화|연필|pencil|铅笔|9609.10|~잡화|열쇠|key|钥匙|8301.70|~잡화|열쇠고리|key ring|钥匙环|7117.90|',
      '잡화|우산|umbrella|雨伞|6601.91|~잡화|웨딩악세사리|wedding accessory|婚礼用饰品|7117.90|~잡화|웨딩쥬얼리|wedding|婚礼用饰品|7117.19|~잡화|자물쇠|lock|锁|8301.40|~잡화|지갑|wallet|钱包|4202.32|~잡화|지갑(가죽류)|leather wallet|钱包|4202.31|',
      '잡화|치아미백제|teeth whitening kit|牙齿美白剂|3306.90|~잡화|케이블|cable|缆绳|8544.42|~잡화|클러치백|clutch bag|手拿包|4202.22|~잡화|팔찌|bracelet|手链|7117.19|~잡화|펜|pen|笔尖|9608.10|~잡화|평면상롤상 필름|Film|胶片|3920.20|',
      '잡화|향수/방향제|perfume|香水|3303.00|~잡화|헤어밴드|hairband|发饰|9615.19|~잡화|헨드백/숄더백|handbag|手提包|4202.22|~잡화|화장품 파우치|pouch|小袋|4202.92|~주방|가위|scissors|可谓|8213.00|~주방|노트류|note|文具|4820.10|',
      '주방|물휴지|wet wipes|湿巾|3307.90|~주방|밀폐용기|airtight container|密闭容器|3924.10|~주방|벽지|wallpaper|墙纸|4814.20|~주방|봉투|envelope|信封|4817.10|~주방|상자|basket|篮子|4819.10|~주방|스테인레스 도시락|stainless steel lunch box|不锈钢盒饭|7323.93|',
      '주방|스테인레스 식판|stainless steel plate|不锈钢餐盘|7323.93|~주방|스푼|spoon|汤匙|8215.99|~주방|신문|newspaper|报纸|4902.10|~주방|엽서|postcard|明信片|4909.00|~주방|유리접시|glass plate|玻璃碟子|7013.49|~주방|유리컵|glass cup|玻璃杯|7013.37|',
      '주방|일반화장지|toilet paper|卫生纸|4818.10|~주방|일회용기저귀|disposable diapers|一次性尿布|9619.00|~주방|젓가락|chopsticks|筷子|4419.90|~주방|종이쟁반|paper tray|纸盘|4823.69|~주방|종이접시|paper plate|纸盘|4823.69|~주방|종이컵|paper cup|纸杯|4823.69|',
      '주방|종이타올|paper towel|纸巾|4818.20|~주방|칼|knife|厨房刀|8211.92|~주방|컵|cup|杯子|3924.10|~주방|편지지|letter|信纸|4820.10|~주방|포크|fork|餐叉|8215.99|~주방|플라스틱 식판|plastic food tray|塑料餐盘|3924.10|',
      '패션/뷰티|가발|Wig|假发|6704.11|~패션/뷰티|네일글루|Nail glue|美甲用品|3506.10|~패션/뷰티|네일아트 툴|nail tool|美甲用品|8214.20|~패션/뷰티|네일아트용 스티커|nail sticker|美甲用品|3304.30|~패션/뷰티|네일아트용 파츠|stone for nail art|美甲用品|7018.10|~패션/뷰티|네일폴리시|Nail polish|美甲用品|3304.30|',
      '패션/뷰티|로션/크림 류|facial cream|化妆品|3304.99|~패션/뷰티|립스틱|lipstick|口红|3304.10|~패션/뷰티|마스카라|mascara|睫毛膏|3304.20|~패션/뷰티|메이크업 브러쉬|cosmetic brushes|化妆刷|9603.30|~패션/뷰티|아이라이너|eyeliner pencil|眼线笔|3304.20|~패션/뷰티|아이쉐도우|eyeshadow|眼影|3304.20|',
      '패션/뷰티|인조속눈썹|false eyelashes|假睫毛|6704.90|~패션/뷰티|파우더/팩트|compact powder|粉饼|3304.91|~CD/DVD|게임팩|game pack|游戏包|9504.50|~CD/DVD|영상|video cd|影音光碟|8523.49|~CD/DVD|음악|music cd|音乐CD|8523.49|'
  ].join('~').split('~').map(function (l) { var c = l.split('|'); return { cat: c[0], name: c[1], nameEn: c[2], nameCn: c[3], hs: c[4], listOk: (c[5] || '').indexOf('N') < 0, airBan: (c[5] || '').indexOf('A') >= 0 }; });
  PW.CUSTOMS_CAT_EN = {"가구/조명": "Furniture & Lighting", "고무": "Rubber", "기타품목": "Others", "디지털/공구": "Digital & Tools", "생활/건강": "Living & Health", "서적/인쇄물": "Books & Prints", "스포츠/레저": "Sports & Leisure", "식품": "Food", "신발": "Shoes", "유아/생활/식품": "Baby & Living", "의류": "Clothing", "잡화": "Accessories", "주방": "Kitchen", "패션/뷰티": "Fashion & Beauty", "CD/DVD": "CD/DVD"};
  PW.ensure(function (d) {
    var s = d.settings; if (!s || s._ctms300 || !s.customsItems || !s.customsCats) return;
    var have = {}, no = Math.max.apply(null, [346].concat(s.customsItems.map(function (i) { return +i.no || 0; })));
    s.customsItems.forEach(function (i) { have[i.cat + '|' + i.name] = 1; if (i.name === '통관품목선택필요') have['*|' + i.name] = 1; });
    PW.CUSTOMS_BASE.forEach(function (b) {
      if (have[b.cat + '|' + b.name] || have['*|' + b.name]) return;
      if (!s.customsCats.some(function (c) { return c.name === b.cat; })) s.customsCats.push({ id: U.uid('cc'), name: b.cat, nameEn: PW.CUSTOMS_CAT_EN[b.cat] || b.cat, use: true });
      s.customsItems.push({ id: U.uid('ci'), cat: b.cat, name: b.name, nameEn: b.nameEn, nameCn: b.nameCn, hs: b.hs, listOk: b.listOk, airBan: b.airBan, use: true, no: ++no });
      have[b.cat + '|' + b.name] = 1;
    });
    s._ctms300 = 1; syncCats();
  });
  PW.setMenu = function (key, on) { var s = PW.db.settings, l = (s.menuOff || []).filter(function (k) { return k !== key; }); if (!on) l.push(key); s.menuOff = l; PW.save(); return { ok: true }; };
})(typeof window !== 'undefined' ? window : globalThis);
