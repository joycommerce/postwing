/* 포스트윙 작업자 모바일 (목업) — 입고스캔·실사·랙 / 포장·무게 / 출고스캔 / 랙 이동
   바코드: 블루투스 스캐너(글자판처럼 번호를 치고 Enter)와 휴대폰 카메라(BarcodeDetector) 둘 다. */
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = PW.norm, won = PW.won;

/* ---------- 말 (한국어 / 中文) ---------- */
const L = {
  ko: { app: '포스트윙 작업자', worker: '작업자', in: '입고 스캔', inSub: '도착한 택배 송장을 찍습니다', pack: '포장·무게', packSub: '입고 끝난 주문', out: '출고 스캔', outSub: '결제 끝난 주문', rack: '랙 이동', rackSub: '보관 자리 바꾸기', nodata: '노데이터', nodataSub: '노데이터 화물',
    scanPh: '송장 바코드', cont: '찍자마자 저장(연속)', weight: '무게(kg)', cod: '착불비(¥)', rackL: '랙', boxNo: '운송장의 사서함', memo: '메모', photo: '실사 사진', save: '입고 저장', saved: '입고 저장', dup: '이미 입고된 송장입니다',
    found: '주문 찾음', notFound: '주문 없음 → 노데이터', nth: '번째', allIn: '모두 도착 → 입고완료', today: '오늘 찍은 것', none: '없음', startPack: '포장 시작', items: '담을 상품', box: '박스', addBox: '+ 박스 추가', real: '실무게', vol: '부피무게', apply: '적용', fee: '배송비', total: '합계',
    bill: '무게 저장 · 운임 청구', needW: '박스마다 실무게를 넣어 주십시오', needDim: '가로·세로·높이를 넣어 주십시오', needItems: '상품을 모두 담았는지 체크해 주십시오', billed: '운임 청구', outPh: '주문번호 또는 송장', krPh: '국내 운송장 바코드', toReady: '출고대기로', outDone: '출고대기', notPaid: '결제 전이라 출고할 수 없습니다', noOrder: '주문을 못 찾았습니다', waitOut: '출고 기다림', readyList: '출고대기', boxes: '박스', req: '요청', move: '옮기기', moved: '랙 옮김', errL: '상품 상태', eOk: '정상', e1: '파손', e2: '수량 부족', e3: '다른 상품', e4: '기타 이상', errSaved: '오류 표시 → 관리자 확인', camHint: '바코드를 네모 안에 맞춰 주십시오', camNo: '이 휴대폰은 카메라 스캔이 안 됩니다. 스캐너나 손 입력을 써 주십시오', offline: '오프라인', w: '가로', d: '세로', h: '높이', kg: 'kg', del: '빼기', member: '회원', wait: '기다림', order: '주문' },
  zh: { app: 'POSTWING 仓库', worker: '操作员', in: '入库扫描', inSub: '扫描到货快递单号', pack: '打包·称重', packSub: '已入库订单', out: '出库扫描', outSub: '已付款订单', rack: '货架移动', rackSub: '更换存放位置', nodata: '无主包裹', nodataSub: '未找到订单的快递',
    scanPh: '快递单条码', cont: '扫描后立即保存(连续)', weight: '重量(kg)', cod: '到付(¥)', rackL: '货架', boxNo: '面单上的会员号', memo: '备注', photo: '实拍照片', save: '保存入库', saved: '已入库', dup: '该单号已入库',
    found: '找到订单', notFound: '无订单 → 无主包裹', nth: '件', allIn: '全部到齐 → 入库完成', today: '今日扫描', none: '无', startPack: '开始打包', items: '装箱商品', box: '箱', addBox: '+ 加箱', real: '实重', vol: '体积重', apply: '计费', fee: '运费', total: '合计',
    bill: '保存重量 · 收取运费', needW: '请输入每箱实重', needDim: '请输入长宽高', needItems: '请确认商品已全部装箱', billed: '已收取运费', outPh: '订单号或单号', krPh: '韩国快递单条码', toReady: '转为待出库', outDone: '待出库', notPaid: '未付款，不能出库', noOrder: '未找到订单', waitOut: '等待出库', readyList: '待出库', boxes: '箱', req: '要求', move: '移动', moved: '已移动', errL: '商品状态', eOk: '正常', e1: '破损', e2: '数量不足', e3: '货不对板', e4: '其他异常', errSaved: '已标记异常 → 管理员确认', camHint: '请将条码对准方框', camNo: '此手机不支持相机扫描，请使用扫码枪或手动输入', offline: '离线', w: '长', d: '宽', h: '高', kg: 'kg', del: '删除', member: '会员', wait: '等待', order: '订单' }
};
Object.assign(L.ko, { single: '단독', merged: '묶음', cancel: '선택 취소', cost: '배송비용', goodsAmt: '상품금액', itemsTotal: '상품 총 수량', trkCnt: '트래킹 수', trkShort: '트래킹번호를 8자 이상 입력하십시오', trkEmpty: '트래킹번호를 입력하십시오.', saveAsk: '배송비용을 저장하시겠습니까?', center: '센터', all: '전체', search: '검색', orderNo: '주문번호', del: '빼기', delScan: '삭제', delAsk: '이 입고 기록을 지웁니다. 계속할까요?', delOnly: '주문에 연결된 입고는 관리자 화면에서 취소하십시오', label: '접수라벨', qty: '수량', from: '시작일', to: '종료일', trk: '트래킹번호',
  deposit: '예치금', memoL: '관리자 메모', memoPh: '메모입력', memoReg: '관리자 메모 등록', memoSaved: '메모를 등록했습니다', addonL: '부가서비스', each: '개', boxCnt: '박스 수', cjFee: 'CJ할증료(₩)', overMax: '요율표 끝 무게를 넘었습니다', paidTab: '결제완료', readyTab: '출고대기', ivcSearch: '운송장번호 검색', totalQty: '총 수량', totalW: '총 무게', noIvc: '현재 주문상태에서는 없는 운송장번호입니다', backConfirm: '출고대기에서 출고스캔을 하게 되면 결제완료로 다시 이동됩니다. 그래도 하시겠습니까?', backDone: '결제완료로 되돌렸습니다', rackFail: '랙 지정 못 함', print: '인쇄', close: '닫기', recvr: '수취인' });
Object.assign(L.ko, { reg: '등록', menuHome: '처음 화면', logout: '로그아웃', logoutAsk: '로그아웃 하시겠습니까?', outAlready: '이미 출고된 주문입니다', reFind: '재검색', rackInit: '초기화', rackInitDone: '랙을 비웠습니다', freeRack: '빈 랙', rackFreed: '랙 비움', errCnt: '오류입고', boxOverSaved: '박스 기준 초과로 저장됨' });
Object.assign(L.zh, { reg: '登记', menuHome: '首页', logout: '退出登录', logoutAsk: '确定退出登录吗？', outAlready: '该订单已出库', reFind: '重新搜索', rackInit: '重置', rackInitDone: '已清空货架', freeRack: '空货架', rackFreed: '已清空货架', errCnt: '异常入库', boxOverSaved: '已按超出箱规保存' });
Object.assign(L.ko, { pendFirst: '앞 화물의 [입고 저장]을 먼저 눌러 주십시오', isOrderNo: '주문번호입니다. 화물에 붙은 택배 송장을 찍어 주십시오', isKrNo: '국내 운송장입니다. 출고 스캔에서 찍어 주십시오' });
Object.assign(L.zh, { pendFirst: '请先点击上一件包裹的[保存入库]', isOrderNo: '这是订单号，请扫描包裹上的快递单号', isKrNo: '这是韩国运单号，请在出库扫描中扫描' });
Object.assign(L.ko, { confirmIn: '확정 · 랙 없이 입고완료', rackStep: '랙 지정 · 실사 저장', sizeL: '크기', directL: '랙 직접 지정', autoRack: '자동 배정(빈 랙)', rackSaveIn: '랙 저장 · 입고완료', rackSave: '랙 저장', later: '나중에', centerIn: '센터도착 · 랙 지정 전', needRack: '랙 지정 필요', inDone: '입고완료', rackBtn: '랙지정', rackSaved: '랙 지정', delDone: '입고 기록을 지웠습니다',
  applyL: '적용무게', applyAuto: '자동', applyReal: '실무게', applyVol: '부피무게', smsY: 'SMS 발송', smsN: 'SMS 발송안함', domesticL: '국내 배송', boxOver: '박스 기준 초과', boxOverAsk: '박스 기준을 넘는 박스가 있습니다. 그래도 저장하시겠습니까?' });
Object.assign(L.zh, { confirmIn: '确认 · 不指定货架入库完成', rackStep: '指定货架 · 保存实拍', sizeL: '尺寸', directL: '直接指定货架', autoRack: '自动分配(空货架)', rackSaveIn: '保存货架 · 入库完成', rackSave: '保存货架', later: '稍后', centerIn: '已到仓 · 未指定货架', needRack: '需指定货架', inDone: '入库完成', rackBtn: '指定货架', rackSaved: '已指定货架', delDone: '已删除入库记录',
  applyL: '计费重量', applyAuto: '自动', applyReal: '实重', applyVol: '体积重', smsY: '发送短信', smsN: '不发送短信', domesticL: '韩国境内配送', boxOver: '超出箱规', boxOverAsk: '有超出箱规的箱子，仍要保存吗？' });
Object.assign(L.zh, { single: '单独', merged: '合并', cancel: '取消选择', cost: '运费', goodsAmt: '商品金额', itemsTotal: '商品总数量', trkCnt: '单号数', trkShort: '请输入8位以上单号', trkEmpty: '请输入快递单号。', saveAsk: '确定保存运费吗？', center: '仓库', all: '全部', search: '查询', orderNo: '订单号', delScan: '删除', delAsk: '删除此入库记录，确定吗？', delOnly: '已关联订单的入库请在管理后台取消', label: '收货标签', qty: '数量', from: '开始日', to: '结束日', trk: '快递单号',
  deposit: '预付款', memoL: '管理员备注', memoPh: '输入备注', memoReg: '登记管理员备注', memoSaved: '备注已登记', addonL: '增值服务', each: '件', boxCnt: '箱数', cjFee: 'CJ附加费(₩)', overMax: '超过费率表最大重量', paidTab: '已付款', readyTab: '待出库', ivcSearch: '搜索运单号', totalQty: '总数量', totalW: '总重量', noIvc: '当前订单状态下没有此运单号', backConfirm: '在待出库中扫描将退回已付款，确定吗？', backDone: '已退回已付款', rackFail: '货架指定失败', print: '打印', close: '关闭', recvr: '收件人' });
Object.assign(L.ko, { in: '입고스캔', pack: '포장관리', out: '출고스캔', packOne: '포장관리 상세보기', codHead: '착불금 (元)', recvTime: '수취시간', codL: '착불금', rackNo: '랙번호', ndSaveAsk: '노데이터 정보를 저장하시겠습니까?', ndSaved: '노데이터 정보를 저장했습니다', ndBox: '사서함', saveB: '저장', detail: '상세', cust: '고객', img: '이미지', proNo: '상품번호', shot: '실사', noPhoto: '실사 사진이 없습니다',
  methodL: '운송방식', codFee: '착불비', addonSum: '부가서비스 총액', wInfo: '무게정보', lenL: '길이', volSum: '부피합', cjL: 'CJ할증료', applySel: '= 선택', totalMny: '총금액', listB: '목록', needReal: '실제무게를 입력하십시오', needApply: '적용무게를 선택하십시오', negNo: '무게·크기·금액은 0 이상으로 입력해 주십시오', mbCnt: '박스수',
  oursL: '포스트윙 추가', oursAddon: '포스트윙 추가 부가서비스', applyBase: '적용무게 기준', packChk: '상품 담기 확인', chkAsk: '체크하지 않은 상품이 있습니다. 그래도 저장하시겠습니까?', moveB: '이동', ivcPh: '운송장번호', movedOk: '이동되었습니다.', noIvcIn: '운송장번호가 없습니다.', boxW: '박스수 / 무게', noIvc: '현재 주문상태에서는 없는 운송장번호 입니다.', vol: '부피무게', real: '실무게' });
Object.assign(L.zh, { packOne: '打包管理详情', codHead: '到付金 (元)', recvTime: '签收时间', codL: '到付金', rackNo: '货架号', ndSaveAsk: '确定保存无主包裹信息吗？', ndSaved: '已保存无主包裹信息', ndBox: '会员号', saveB: '保存', detail: '详情', cust: '客户', img: '图片', proNo: '商品编号', shot: '实拍', noPhoto: '没有实拍照片',
  methodL: '运输方式', codFee: '到付费', addonSum: '增值服务合计', wInfo: '重量信息', lenL: '长', volSum: '三边之和', cjL: 'CJ附加费', applySel: '= 请选择', totalMny: '总金额', listB: '列表', needReal: '请输入实际重量', needApply: '请选择计费重量', negNo: '重量·尺寸·金额不能为负数', mbCnt: '箱数',
  oursL: 'POSTWING 附加', oursAddon: 'POSTWING 附加增值服务', applyBase: '计费重量标准', packChk: '装箱确认', chkAsk: '有未勾选的商品，仍要保存吗？', moveB: '移动', ivcPh: '运单号', movedOk: '已移动。', noIvcIn: '没有运单号。', boxW: '箱数 / 重量', w: '宽' });
let lang = localStorage.getItem('pw_m_lang') || 'ko';
/* 7차 d1: 박스별 담기·파렛트 · 실사 오류 8종 */
Object.assign(L.ko, { packBox: '박스별 담기·파렛트', boxTab: '박스포장', palTab: '파렛트작업', putIn: '담기', bulkPut: '일괄 담기', fromBox: '시작 박스', boxN: '박스 수', perBox: '박스당 수량', packedQ: '포장수량', addPal: '+ 파렛트', inPal: '실은 박스', pal: '파렛트', packSave: '포장정보 저장', packSaveAsk: '포장 박스의 중량/부피 정보를 저장하시겠습니까?', packSaved: '포장정보를 저장했습니다', qtyNeed: '수량을 입력하십시오.', canPut: '담을 수 있는 수량', noBoxAdd: '배송비가 청구된 주문은 박스를 늘릴 수 없습니다', lockNote: '배송비가 청구된 주문 — 박스 수·무게·치수는 그대로, 담은 상품만 바꿉니다', emptyBox: '담은 상품이 없습니다', errKind: '오류 종류', staleNote: '배송비 박스 수가 달라 다시 담아야 합니다' });
Object.assign(L.zh, { packBox: '按箱装货·托盘', boxTab: '装箱', palTab: '托盘作业', putIn: '装入', bulkPut: '批量装入', fromBox: '起始箱号', boxN: '箱数', perBox: '每箱数量', packedQ: '已装数量', addPal: '+ 托盘', inPal: '装载的箱子', pal: '托盘', packSave: '保存打包信息', packSaveAsk: '确定保存箱子的重量/体积信息吗？', packSaved: '已保存打包信息', qtyNeed: '请输入数量。', canPut: '可装数量', noBoxAdd: '已收运费的订单不能加箱', lockNote: '已收运费的订单 — 箱数·重量·尺寸不变，只改装箱商品', emptyBox: '没有装入商品', errKind: '异常类型', staleNote: '运费箱数不同，需重新装箱' });
const ZH = { '해운': '海运', '항공': '空运', 'LCL 해운': 'LCL海运', 'LCL해운': 'LCL海运', '위해': '威海', '광저우': '广州', '이우': '义乌', '일반': '普通', '노데이터': '无主', '재고': '库存', '소': '小', '중': '中', '대': '大', '일반검수': '普通检验', '정밀검수': '精细检验', '실사 촬영': '实拍', '포장 보완(에어캡)': '加固包装', '신발·의류 박스 제거': '去除鞋/衣盒', '영수증·라벨 제거': '去除小票/标签', '멀티박스(박스 추가)': '多箱', '도서산간': '偏远地区', '사업자 통관': '企业清关', '간이통관': '简易清关', '간이통관(본인선택)': '简易清关(自选)', '입고완료': '已入库', '입고예정': '待入库', '센터도착': '已到仓', '오류입고': '异常入库', '부분입고(수량)': '部分入库', '밀크런·N배송 수거': '牛奶取货·N配送揽收', '택배': '快递', '트럭·용달': '货车·专车', '일회용 파렛트': '一次性托盘', '박스 교체': '更换箱子', '입고처리중': '入库处理中', '접수신청': '已申请', '포장준비중': '打包中', '결제대기': '待付款', '결제완료': '已付款', '출고대기': '待出库', '출고완료': '已出库', '쿠팡 로켓그로스': '쿠팡火箭成长', '입고예약': '入库预约', '검수옵션': '检验选项', '포장옵션': '包装选项', '제거옵션': '去除选项', '통관옵션': '清关选项', '기타옵션': '其他选项' };
Object.assign(ZH, { '쿠팡 로켓그로스': '酷澎火箭仓', '네이버 N배송': 'NAVER N配送', '일반 배송지': '普通收货地址', '3PL 창고': '3PL仓库', '관리자': '管理员', '인천': '仁川', '동탄': '东滩', '센터': '中心', '직접 보내기 택배': '直发快递', '밀크런 택배': '牛奶取货快递',
  '무검수': '免检', '기본검수': '基本检验', '실사촬영': '实拍', '추가 촬영': '加拍', '추가 촬영 해주세요': '请加拍', '해주세요': '请拍摄', '목록통관': '目录清关', '사업자통관': '企业清关', '바로포장': '直接打包', '포장보완': '加固包装', '포장보완 요청': '加固包装', '묶음배송': '合箱配送', '묶음배송(합배송)': '合箱配送', '뽁뽁이포장(소)': '气泡膜包装(小)', '뽁뽁이포장(대)': '气泡膜包装(大)',
  '공기주입 에어캡(소)': '充气气泡袋(小)', '공기주입 에어캡(중)': '充气气泡袋(中)', '공기주입 에어캡(대)': '充气气泡袋(大)', '종이코너 보호대': '纸护角', '모서리보호대(플라스틱)': '塑料护角', '발포지': '珍珠棉', '노끈': '捆绳',
  'opp(소)': 'OPP袋(小)', 'opp(중)': 'OPP袋(中)', 'opp(대)': 'OPP袋(大)', 'opp(특대)': 'OPP袋(特大)', '폴리백포장(소)': '塑料袋包装(小)', '폴리백포장(중)': '塑料袋包装(中)', '폴리백포장(대)': '塑料袋包装(大)', '마대(중)': '编织袋(中)', '마대(대)': '编织袋(大)', '마대(특대)': '编织袋(特大)',
  '박스포장(미니)': '纸箱包装(迷你)', '박스포장(소1)': '纸箱包装(小1)', '박스포장(소2)': '纸箱包装(小2)', '박스포장(중)': '纸箱包装(中)', '박스포장(대)': '纸箱包装(大)', '박스포장(특대)': '纸箱包装(特大)', '파렛트 포장': '托盘包装', '랩핑포장': '缠绕膜包装', '멀티박스': '多箱', '분리배송': '分开配送',
  '창고료': '仓储费', '지게차': '叉车', '도장': '盖章', '스티커': '贴纸', '14세 스티커': '14岁贴纸', '미싱': '缝纫', '꼬리표 라벨': '吊牌标签', '핸드건(택총)': '吊牌枪', '바코드 부착': '贴条码', '부착문서': '粘贴文件', '동봉서류': '随箱文件', '로켓그로스 파렛트포장': '火箭仓托盘包装', '밀크런 택배 핸들링 비용': '牛奶取货快递操作费',
  '가구 정밀 검수': '家具精细检验', '박스 내부 에어캡 추가': '箱内加气泡膜', '박스 모서리 보완': '箱角加固', '외부 나무 보완 포장': '外部木架加固', '택배박스 제거': '去除快递箱', '영수증 및 라벨 제거': '去除小票及标签', 'KC마크 부착': '贴KC标', '도서산간[지역별상이]': '偏远地区[因地区而异]', '원산지 증명서 발급': '开具原产地证明', '취급주의 스티커': '易碎贴纸', '어댑터(돼지코)': '转换插头', '박스성형': '折箱', '통관수수료': '清关手续费',
  '원산지작업 옵션': '原产地作业选项', '로켓그로스작업': '火箭仓作业', '가구옵션': '家具选项', '오류무시': '忽略异常', '신청취소': '已取消', '추가비용 결제대기': '附加费待付款', '추가비용 결제완료': '附加费已付款', '출고보류': '暂缓出库', '재고소진': '库存用完', '부분입고': '部分入库', '현지 착불비': '当地到付费', '착불비': '到付费', 'CJ할증료': 'CJ附加费', '착불': '到付' });
/* 공용 계층이 돌려주는 거부 글(why)·안내 글을 中文 으로: 먼저 문장 틀, 그다음 낱말 */
const ZH_RE = [
  [/(\S+?)(?: 센터)? 주문\((\w+)\)의 화물입니다\. 입고 센터를 확인해 주십시오/, (m, c, id) => '这是' + (ZH[c] || c) + '仓订单(' + id + ')的包裹，请确认入库仓库'],
  [/(\S+)용 빈 랙이 없습니다 \(크기 (\S+)\)/, '没有$1用空货架(尺寸 $2)'], [/빈 칸:/, '空位:'],
  [/이미 출고된 주문에는 랙을 지정할 수 없습니다/, '已出库订单不能指定货架'], [/이미 끝난 주문에는 랙을 지정할 수 없습니다/, '已结束订单不能指定货架'], [/주문에는 랙을 지정할 수 없습니다/, '订单不能指定货架'], [/아직 입고되지 않은 주문입니다/, '尚未入库的订单'],
  [/이미 다른 화물이 들어 있는 랙입니다/, '该货架已有其他包裹'], [/없는 랙입니다/, '货架不存在'], [/다른 센터의 랙입니다/, '其他仓库的货架'],
  [/다른 주문\((\w+)\)에 이미 있는 운송장번호입니다/, '运单号已用于其他订单($1)'], [/국내 운송장 번호가 없습니다\. 운송장번호를 넣어야 출고대기로 넘어갑니다/, '没有韩国运单号，输入运单号后才能转为待出库'],
  [/결제 안 된 비용 (\S+) 이 있습니다/, '有未付费用 $1'], [/주문은 출고할 수 없습니다/, '订单不能出库'], [/주문 또는 화물을 찾지 못했습니다/, '未找到订单或包裹'], [/주문 없음/, '无订单'],
  [/비용을 책정한 주문의 입고는 지울 수 없습니다/, '已计费订单的入库记录不能删除'], [/원래 랙 (\S+) 에 그대로 두었습니다/, '仍保留在原货架 $1'],
  [/국내 배송 방식이 정해지지 않아 가장 엄격한 기준\(밀크런 택배\)으로 확인했습니다\. 국내 배송 방식을 먼저 골라 주십시오/, '韩国配送方式未定，已按最严格标准(牛奶取货快递)检查，请先选择配送方式'],
  [/국내 배송 방식 미정/, '韩国配送方式未定'], [/박스 기준 초과/, '超出箱规'], [/세 변 합/g, '三边之和'], [/\(기준 (\S+) 미만\)/g, '(标准 低于$1)'], [/무게 /g, '重量 '], [/(\d+)번 /g, '$1号箱 '],
  [/이미 입고된 송장입니다/, '该单号已入库'], [/상품 없음/, '无商品']];
const ZH_KEYS = Object.keys(ZH).filter(k => k.length >= 2).sort((a, b) => b.length - a.length);
const trs = x => { if (lang !== 'zh' || x == null) return x; let v = String(x); if (PW.whyZh) v = PW.whyZh(v);   /* 공용 거부 글 34틀(5차) 먼저, 남은 낱말은 아래 사전 */ ZH_RE.forEach(r => (v = v.replace(r[0], r[1]))); ZH_KEYS.forEach(k => { if (v.indexOf(k) >= 0) v = v.split(k).join(ZH[k]); }); return v; };
const tr = x => (lang === 'zh' && x != null ? String(x).replace(/\s*센터$/, '').split(' · ').map(w => ZH[w.trim()] || trs(w)).join(' · ') : x);
const stN = c => tr(PW.STATUS(c)), mnN = id => tr(PW.METHODS[id].name);
const t = k => (L[lang][k] ?? L.ko[k] ?? k);
let worker = localStorage.getItem('pw_m_worker') || PW.db.settings.workers[1];
const centersOn = () => (PW.centers ? PW.centers({ all: false }) : PW.db.settings.centers);
let center = localStorage.getItem('pw_m_center');
if (center == null) { const a = (PW.db.admins || []).find(x => x.name === worker); center = (a && a.centerIds && a.centerIds[0]) || ''; }
const inCenter = o => !center || o.centerId === center;
const ndIn = n => !center || !n.centerId || n.centerId === center;
/* 랙을 넣을 수 없는 주문이면 까닭 글(공용 PW.canRack — 출고완료·신청취소 등), 넣을 수 있으면 '' */
const rackWhy = id => { const o = id && PW.order(id); if (!o) return ''; const c = PW.canRack ? PW.canRack(o) : { ok: true }; return c.ok ? '' : c.why || (PW.rackBlock ? PW.rackBlock(o.id) : ''); };
const overChip = o => { const x = PW.boxOverText ? PW.boxOverText(o) : ''; return x ? `<small class="over">⚠ ${esc(trs(x))}</small>` : ''; };

/* ---------- 소리·진동·알림 ---------- */
let actx;
function beep(ok) {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain();
    o.frequency.value = ok ? 1250 : 240; o.type = ok ? 'sine' : 'square'; g.gain.value = .12;
    o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + (ok ? .09 : .32));
  } catch (e) { /* 소리 없는 기기 */ }
  if (navigator.vibrate) navigator.vibrate(ok ? 40 : [90, 60, 90]);
}
function flash(msg, bad) { const f = $('#flash'); f.textContent = trs(msg); f.className = 'flash' + (bad ? ' bad' : ''); f.hidden = false; clearTimeout(flash._t); flash._t = setTimeout(() => (f.hidden = true), 2400); }

/* ---------- 카메라 스캔 ----------
   12/7: 휴대폰 내장 판독(BarcodeDetector — 안드로이드 크롬)이 없거나 형식을 못 읽는 기기(아이폰 사파리·PC 크롬)는
   barcode-detector(zxing-wasm) 판독기를 그때만 불러 같은 방식으로 읽는다. 같은 값이 두 번 연달아 읽혀야 받음(잘못 읽기 막음) */
Object.assign(L.ko, { camDenied: '카메라 권한이 막혀 있습니다. 브라우저 설정에서 카메라를 허용하거나 스캐너·손 입력을 써 주십시오', camNone: '카메라를 찾지 못했습니다. 스캐너나 손 입력을 써 주십시오', camLoad: '카메라 판독기를 불러오지 못했습니다(인터넷 확인). 스캐너나 손 입력을 써 주십시오' });
Object.assign(L.zh, { camDenied: '相机权限被拒绝，请在浏览器设置中允许相机，或使用扫码枪/手动输入', camNone: '未找到相机，请使用扫码枪或手动输入', camLoad: '无法加载相机识别器（请检查网络），请使用扫码枪或手动输入' });
const CAM_FMT = ['code_128', 'code_39', 'code_93', 'ean_13', 'ean_8', 'upc_a', 'itf', 'codabar', 'qr_code', 'data_matrix'];
const PONY = 'https://cdn.jsdelivr.net/npm/barcode-detector@3.2.3/dist/iife/ponyfill.js';
let camStream = null, camTimer = null, camDet = null, camGen = 0;
function loadJs(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
async function getDetector() {
  if (camDet) return camDet;
  if ('BarcodeDetector' in window) {
    try { const sup = await BarcodeDetector.getSupportedFormats(), f = CAM_FMT.filter(x => sup.indexOf(x) >= 0); if (f.indexOf('code_128') >= 0) return (camDet = new BarcodeDetector({ formats: f })); } catch (e) { /* 판독기 쪽으로 */ }
  }
  if (!window.BarcodeDetectionAPI) await loadJs(PONY);
  return (camDet = new window.BarcodeDetectionAPI.BarcodeDetector({ formats: CAM_FMT }));
}
async function openCam(onCode) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { beep(false); return flash(t('camNo'), true); }
  const gen = ++camGen;
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
  } catch (e) { beep(false); return flash(t(e && e.name === 'NotAllowedError' ? 'camDenied' : e && (e.name === 'NotFoundError' || e.name === 'OverconstrainedError') ? 'camNone' : 'camNo'), true); }
  const v = $('#camVideo'); v.srcObject = camStream;
  $('#camHint').textContent = t('camHint'); $('#cam').hidden = false;
  try { await v.play(); } catch (e) { /* 자동 재생 막힘: 틀은 그대로 읽힘 */ }
  let det; try { det = await getDetector(); } catch (e) { closeCam(); beep(false); return flash(t('camLoad'), true); }
  if (gen !== camGen || !camStream) return;   // 그 사이 닫음
  let prev = '', busy = false;
  camTimer = setInterval(async () => {
    if (busy || !camStream || v.readyState < 2) return; busy = true;
    try {
      const r = await det.detect(v), code = r.length ? String(r[0].rawValue || '') : '';
      if (code && code === prev && camStream) { closeCam(); onCode(code); } else prev = code;
    } catch (e) { /* 다음 틀에서 다시 */ }
    busy = false;
  }, 150);
}
function closeCam() { camGen++; clearInterval(camTimer); if (camStream) camStream.getTracks().forEach(x => x.stop()); camStream = null; $('#cam').hidden = true; const c = $('#code'); if (c) c.focus(); }
$('#camClose').onclick = closeCam;

/* ---------- 스캐너(블루투스·USB = 글자판처럼 치고 Enter/Tab) 공통 ----------
   · 찍은 값은 칸에서 바로 비움(거부돼도 다음 스캔이 앞 글자와 붙지 않게) · 앞뒤 제어문자·AIM 머리(]C1)·전각 글자 정리
   · Enter 두 번(CR+LF) 둘째는 조용히 넘김 · Tab 끝맺음도 Enter 처럼
   · 초점이 스캔칸 밖(무게칸·버튼·빈 곳)일 때 빠르게 들어온 글자 묶음은 스캔으로 받아 이 화면 스캔으로 보냄(그 칸 값은 되돌림) */
let scanSink = null, lastScanAt = 0;
const cleanScan = raw => String(raw == null ? '' : raw).replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[\u0000-\u001F\u007F　]/g, ' ').trim().replace(/^\][A-Za-z][0-9]/, '').trim();
function takeScan(inp, onCode) {
  const v = cleanScan(inp.value); inp.value = '';
  if (!v && Date.now() - lastScanAt < 1500) { inp.focus(); return; }   // CR+LF 의 둘째 Enter
  if (v) lastScanAt = Date.now();
  onCode(v);
  const c = $('#code'); if (c && document.activeElement !== c && !$('.layer') && !$('#kno')) c.focus();
}
function scanInput(inp, onCode) {
  if (!inp) return; inp.dataset.scan = '1';
  inp.addEventListener('keydown', e => { if (e.key === 'Tab' && !e.shiftKey && inp.value.trim()) { e.preventDefault(); takeScan(inp, onCode); } });
}
const burst = { s: '', t: 0, el: null, v0: null };
document.addEventListener('keydown', e => {
  const el = e.target, now = performance.now();
  if (!scanSink || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || !el) { burst.s = ''; return; }
  if ((el.dataset && el.dataset.scan) || (el.closest && el.closest('.layer, #pwLogin')) || el.tagName === 'TEXTAREA') { burst.s = ''; return; }
  if (e.key && e.key.length === 1) {
    if (now - burst.t > 60) { burst.s = ''; burst.el = el; burst.v0 = 'value' in el ? el.value : null; }
    burst.s += e.key; burst.t = now; return;
  }
  if ((e.key === 'Enter' || e.key === 'Tab') && burst.s.length >= 6 && now - burst.t < 100) {
    e.preventDefault(); e.stopPropagation();
    if (burst.el && burst.v0 != null) try { burst.el.value = burst.v0; } catch (x) { /* 못 되돌림 */ }
    const s = cleanScan(burst.s); burst.s = ''; lastScanAt = Date.now(); scanSink(s);
    return;
  }
  if (e.key !== 'Shift') burst.s = '';
}, true);

/* ---------- 사진 줄이기 (긴 변 640px JPEG) ---------- */
function shrink(file) {
  return new Promise(res => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 640 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', .6));
    };
    img.onerror = () => res(null); img.src = url;
  });
}

/* ---------- 틀 ---------- */
const views = { home: vHome, in: vIn, pack: vPack, packOne: vPackOne, packBox: (...a) => vPackBox(...a), out: vOut, rack: vRack, nodata: vNodata };
let route = { name: 'in', arg: null };   // 아름: 들어오면 바로 입고스캔. 타일 홈(#home)은 메뉴 끝
let depth = 0;
function go(name, arg) { depth++; route = { name, arg }; history.pushState(route, '', '#' + name + (arg ? '/' + arg : '')); draw(); }
window.onpopstate = e => { route = e.state || { name: 'home', arg: null }; if (!e.state) depth = 0; draw(); };
$('#back').onclick = () => { if (depth > 0) { depth--; history.back(); } else { route = { name: 'home', arg: null }; history.replaceState(route, '', '#home'); draw(); } };
$('#lang').onclick = () => { lang = lang === 'ko' ? 'zh' : 'ko'; localStorage.setItem('pw_m_lang', lang); draw(); };
function net() { const n = $('#net'); n.hidden = navigator.onLine; n.textContent = t('offline'); }
window.addEventListener('online', net); window.addEventListener('offline', net);
function headBar() {
  const hc = $('#hctr'), nav = $('#nav'), mb = $('#menu'); if (!hc || !nav || !mb) return;
  hc.innerHTML = `<option value="">${t('center')}: ${t('all')}</option>` + centersOn().map(c => `<option value="${esc(c.id)}" ${c.id === center ? 'selected' : ''}>${esc(tr(c.name.replace(/ 센터$/, '')))}</option>`).join('');
  hc.onchange = e => { center = e.target.value; localStorage.setItem('pw_m_center', center); draw(); };
  nav.innerHTML = [['in', t('in')], ['pack', t('pack')], ['out', t('out')], ['_logout', t('logout')], ['rack', t('rack')], ['nodata', t('nodata')], ['home', t('menuHome')]].map(x => `<button type="button" data-nav="${x[0]}" class="${x[0] === route.name ? 'on' : ''}">${esc(x[1])}</button>`).join('');
  mb.onclick = () => { nav.hidden = !nav.hidden; };
  $$('[data-nav]', nav).forEach(b => b.onclick = () => {
    nav.hidden = true; const k = b.dataset.nav;
    if (k === '_logout') { if (!confirm(t('logoutAsk'))) return; try { localStorage.setItem('pw_admin_out', '1'); localStorage.removeItem('pw_admin_id'); } catch (e) { /* 저장소 없음 */ } location.href = '../'; return; }
    if (k !== route.name) go(k);
  });
}
function draw() {
  headBar(); const nv = $('#nav'); if (nv) nv.hidden = true;
  document.documentElement.lang = lang === 'ko' ? 'ko' : 'zh-CN';
  $('#lang').textContent = lang === 'ko' ? '中文' : '한국어';
  $('#back').hidden = route.name === 'home';
  $('#title').textContent = route.name === 'home' ? t('app') : t(route.name);
  net(); scanSink = null; views[route.name](route.arg);
  window.scrollTo(0, 0);
}
const by = s => PW.activeOrders().filter(o => o.status === s && inCenter(o));
const mem = o => PW.member(o.memberId) || {};
const todo = o => (o.addons || []).map(a => PW.addon(a.code)).filter(Boolean).map(a => tr(a.name));
PW.on(() => { const idle = () => { const c = $('#code'); return !c || !c.value; }; if (['home', 'pack', 'nodata'].includes(route.name) || (route.name === 'out' && !outState.cur && idle()) || (route.name === 'rack' && !rackState.cur && idle())) draw(); });

/* ---------- 처음 ---------- */
function vHome() {
  const d = PW.db, c = { pack: by('IN_DONE').length + by('PACK').length, out: by('PAID').length + by('OUT_READY').length, nd: d.nodata.filter(n => n.state === 'OPEN' && ndIn(n)).length, in: by('REQ').length + by('IN_PROG').length };
  $('#view').innerHTML = `
    <div class="who">${t('worker')}<select id="who">${d.settings.workers.map(w => `<option value="${esc(w)}" ${w === worker ? 'selected' : ''}>${esc(tr(w))}</option>`).join('')}</select> ${t('center')}<select id="ctr"><option value="">${t('all')}</option>${centersOn().map(c => `<option value="${esc(c.id)}" ${c.id === center ? 'selected' : ''}>${esc(tr(c.name.replace(/ 센터$/, '')))}</option>`).join('')}</select></div>
    <div class="tiles">
      <button class="tile main" data-go="in"><b>${t('in')}</b><span>${t('inSub')}</span>${c.in ? `<em>${c.in}</em>` : ''}</button>
      <button class="tile" data-go="pack"><b>${t('pack')}</b><span>${t('packSub')}</span>${c.pack ? `<em>${c.pack}</em>` : ''}</button>
      <button class="tile" data-go="out"><b>${t('out')}</b><span>${t('outSub')}</span>${c.out ? `<em>${c.out}</em>` : ''}</button>
      <button class="tile" data-go="rack"><b>${t('rack')}</b><span>${t('rackSub')}</span></button>
      <button class="tile" data-go="nodata"><b>${t('nodata')}</b><span>${t('nodataSub')}</span>${c.nd ? `<em>${c.nd}</em>` : ''}</button>
    </div>`;
  $('#who').onchange = e => { worker = e.target.value; localStorage.setItem('pw_m_worker', worker); };
  $('#ctr').onchange = e => { center = e.target.value; localStorage.setItem('pw_m_center', center); draw(); };
  $$('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
}
/* 랙 고르기: 같은 센터·같은 구분·사용 중·비어 있는 칸만(지금 칸 포함). target 이 없으면(노데이터 입고) 이 센터의 비어 있는 노데이터 랙 */
const rackOpts = (sel, target) => {
  const list = target ? PW.rackChoices(target) : PW.emptyRacks(center || PW.db.settings.centers[0].id, '노데이터');
  return `<option value="">—</option>` + list.map(r => `<option value="${esc(r.code)}" ${r.code === sel ? 'selected' : ''}>${esc(r.code)} (${esc(r.size)})</option>`).join('');
};

/* ---------- 입고 스캔 ----------
   아름 실측 흐름: ① 스캔(무게·착불·상태) = 상품 센터도착, 주문 상태 그대로 → ② 랙 지정 저장(크기 소/중/대 → 빈 랙 자동 배정, 또는 랙 직접 지정) + 실사 사진 = 입고완료.
   연속 스캔일 때는 ②를 아래 목록의 [랙지정] 단추로 나중에 한다 */
const inState = { cont: localStorage.getItem('pw_m_cont') !== '0',   /* 아름: 찍으면 바로 저장이 기본. 풀면 무게·상품 상태·사진 양식(우리 것) */ pending: null, photos: [], last: null, rackFor: null, rackPhotos: [], size: '소' };
function vIn() {
  const S = inState, p = S.pending, today = PW.today();
  const F = S.f || (S.f = { from: today, to: today, trk: '' });
  const mine = PW.db.packages.filter(x => x.at.slice(0, 10) >= F.from && x.at.slice(0, 10) <= F.to && (!F.trk || norm(x.tracking).includes(norm(F.trk))) && (!center || x.centerId === center)).reverse();
  /* 입고 기록 한 건의 지금 상태: 주문 상품(센터도착·입고완료…) 또는 노데이터 */
  const pkInfo = x => {
    const o = x.orderId && PW.order(x.orderId), n = norm(x.tracking);
    const it = o && o.items.find(i => norm(i.tracking) === n || (i.subTrackings || []).some(s => norm(s) === n) || norm(i.ndTracking) === n);
    const nd = !o && PW.db.nodata.find(d => norm(d.tracking) === n && d.state === 'OPEN');
    const rack = (it && it.rack) || x.rack || (nd && nd.rack) || (it && it.state === 'ARRIVED' && o.rack) || '';
    return { o, it, nd, rack, wait: it ? it.state === 'CENTER' : !!nd && !nd.rack };
  };
  let res = '';
  if (S.rackFor) {   // ② 랙 지정 · 실사 저장
    const pk = PW.db.packages.find(x => norm(x.tracking) === norm(S.rackFor)), I = pk ? pkInfo(pk) : null;
    if (!pk) S.rackFor = null;
    else {
      const tgt = I.o ? { orderId: I.o.id, tracking: pk.tracking } : I.nd ? { nodataId: I.nd.id } : null;
      const choices = I.o ? PW.rackChoices({ orderId: I.o.id }) : PW.emptyRacks(pk.centerId || center || PW.db.settings.centers[0].id, '노데이터');
      const join = I.o && I.o.rack && I.wait;   // 이미 랙이 있는 주문에 뒤늦게 온 상품 → 같은 랙
      res = `<div class="res ${I.wait ? 'warn' : 'ok'}" id="rackStep"><p class="big">${t('rackStep')}</p>
          <p class="sub mono">${esc(pk.tracking)}</p><p class="sub">${I.o ? esc(I.o.id) + ' · ' + esc(mem(I.o).box || '') + ' ' + esc(mem(I.o).name || '') + (I.it ? ' · ' + esc(tr(PW.ITEM_STATE[I.it.state] || I.it.state)) : '') : t('nodata')} · ${t('rackL')}: <b class="mono">${esc(I.rack) || '—'}</b></p></div>
        <div class="card"><div class="fields">
          <label>${t('sizeL')}<select id="rkSize" ${join ? 'disabled' : ''}>${['소', '중', '대'].map(s => `<option value="${s}" ${s === S.size ? 'selected' : ''}>${esc(tr(s))}</option>`).join('')}</select></label>
          <label>${t('directL')}<select id="rkCode"><option value="">${join ? esc(I.o.rack) : t('autoRack')}</option>${choices.filter(r => !join || r.code !== I.o.rack).map(r => `<option value="${esc(r.code)}">${esc(r.code)} (${esc(tr(r.size))})</option>`).join('')}</select></label></div>
          <div class="photos" id="rph">${(pk.photos || []).concat(S.rackPhotos).map(phImg).join('')}<label>＋<input type="file" accept="image/*" capture="environment" multiple id="rkP"></label></div>
          <button class="btn" id="rkSave">${I.wait && I.o ? t('rackSaveIn') : t('rackSave')}</button><div class="btn2"><button class="btn sub" id="rkFind">${t('reFind')}</button><button class="btn sub" id="rkInit">${t('rackInit')}</button></div>${I.wait && I.o ? `<button class="btn dark" id="rkConfirm" style="margin-top:8px">${t('confirmIn')}</button>` : ''}<button class="btn sub" id="rkLater" style="margin-top:8px">${t('later')}</button></div>`;
      S._rk = { pk, I, tgt, join };
    }
  }
  if (!S.rackFor && p) {
    const hit = p.hit;
    res = hit ? `<div class="res ok"><p class="big">${esc(mem(hit.order).box)} ${esc(mem(hit.order).name)}</p>
        <p class="sub">${esc(hit.order.id)} · ${esc(hit.item.name)} × ${esc(hit.item.qty)} · ${PW.arrived(hit.order) + 1}/${hit.order.items.length} ${t('nth')}</p>
        <div class="todo">${todo(hit.order).map(x => `<span class="chip hot">${esc(x)}</span>`).join('')}${hit.order.centerMemo ? `<span class="chip">${t('req')}: ${esc(hit.order.centerMemo)}</span>` : ''}</div></div>`
      : `<div class="res warn"><p class="big">${t('notFound')}</p><p class="sub mono">${esc(p.tracking)}</p></div>`;
    res += `<div class="card"><div class="fields">
        <label>${t('weight')}<input id="fW" type="number" inputmode="decimal" step="0.01"></label>
        <label>${t('cod')}<input id="fC" type="number" inputmode="decimal" step="0.1" value="${esc(p.cod || '')}"></label>
        ${hit ? `<label>${t('errL')}<select id="fE"><option value="">${t('eOk')}</option>${(PW.ERR_KINDS || []).length ? PW.ERR_KINDS.map(k => `<option value="${esc(k)}">${esc(lang === 'zh' ? (PW.ERR_KINDS_ZH || {})[k] || k : k)}</option>`).join('') : ['e1', 'e2', 'e3', 'e4'].map(k => `<option value="${L.ko[k]}">${t(k)}</option>`).join('')}</select></label>` : `<label>${t('boxNo')}<input id="fB" placeholder="PW1001"></label><label>${t('qty')}<input id="fQ" type="number" inputmode="numeric" min="1" value="1"></label>`}
        <label class="wide">${t('memo')}<input id="fM"></label></div>
        <div class="photos" id="ph">${S.photos.map(phImg).join('')}<label>＋<input type="file" accept="image/*" capture="environment" multiple id="fP"></label></div>
        <button class="btn" id="fSave">${t('save')}</button></div>`;
  } else if (!S.rackFor && S.last) {
    const r = S.last;
    res = r.kind === 'error' ? `<div class="res bad"><p class="big">${esc(trs(r.why) || t('noOrder'))}</p><p class="sub mono">${esc(r.tracking)}</p></div>`
      : r.kind === 'dup' ? `<div class="res bad"><p class="big">${t('dup')}</p><p class="sub mono">${esc(r.tracking)}${r.package ? ' · ' + esc(r.package.at.slice(5)) + ' ' + esc(r.package.worker) : ''}</p></div>`
      : r.kind === 'order' ? `<div class="res ok"><p class="big">✓ ${esc(mem(r.order).box)} ${esc(mem(r.order).name)}</p><p class="sub">${esc(r.order.id)} · ${r.done ? t('allIn') : r.center ? t('centerIn') : r.arrived + '/' + r.total}</p></div>`
      : `<div class="res warn"><p class="big">✓ ${t('notFound')}</p><p class="sub mono">${esc(r.tracking)}</p></div>`;
  }
  $('#view').innerHTML = `
    <form id="scan"><table class="tot2 regt"><tr><th>${t('codHead')}</th><th>${t('trk')}</th></tr><tr><td><input id="codTop" inputmode="decimal" maxlength="7" autocomplete="off"></td><td><input id="code" class="mono" maxlength="40" autocomplete="off" autocapitalize="characters" enterkeyhint="done"></td></tr></table>
      <button type="submit" class="btn" id="regBtn">${t('reg')}</button></form>
    <div class="opt"><label><input type="checkbox" id="cont" ${S.cont ? 'checked' : ''}> ${t('cont')}</label><button type="button" class="btn sm sub" id="camBtn" aria-label="camera">◉</button></div>
    ${res}
    <form class="card sf" id="sf"><div class="fields"><label><input type="date" id="sfF" value="${esc(F.from)}" aria-label="${t('from')}"></label><label><input type="date" id="sfT" value="${esc(F.to)}" aria-label="${t('to')}"></label><label class="wide"><input id="sfK" value="${esc(F.trk)}" placeholder="${t('trk')}"></label></div><button class="btn dark" type="submit">${t('search')}</button></form>
    ${mine.length ? `<ul class="ocards">${mine.slice(0, 30).map(x => { const I = pkInfo(x), o = I.o; return `<li><h3><span>${t('orderNo')} : <b class="num">${o ? esc(o.id) + '(' + esc(mnN(o.methodId)) + '-' + ((o.prevOrderIds || []).length > 1 ? t('merged') : t('single')) + ')' : t('nodata')}</b></span><button type="button" class="trash" data-dl="${esc(x.tracking)}" aria-label="${t('delScan')}">🗑</button></h3>
        <table class="kv"><tr><th>${t('trk')}</th><td class="trkno mono">${esc(x.tracking)}</td></tr><tr><th>${t('recvTime')}</th><td>${esc(x.at.slice(0, 16))}</td></tr><tr><th>${t('codL')}</th><td class="red">￥${(+x.cod || 0).toFixed(2)}</td></tr><tr><th>${t('rackNo')}</th><td class="mono">${esc(I.rack)}</td></tr><tr><th>${t('worker')}</th><td>${esc(tr(x.worker))}</td></tr></table>
        <div class="cbtn"><button type="button" class="btn sm" data-rk="${esc(x.tracking)}">${t('rackBtn')}</button>${x.orderId ? `<button type="button" class="btn sm dark" data-lb="${esc(x.orderId)}">${t('label')}</button>` : ''}${I.nd ? `<button type="button" class="btn sm dark" data-nd="${esc(I.nd.id)}" data-ndt="${esc(I.nd.tracking)}">${t('nodata')}</button>` : ''}</div>
        <p class="ours"><span class="chip" data-st="${esc(x.tracking)}" style="background:${I.wait ? 'var(--warn-bg)' : 'var(--bg)'}">${I.it ? esc(tr(PW.ITEM_STATE[I.it.state] || I.it.state)) + (I.wait ? ' · ' + t('needRack') : '') : I.nd ? t('nodata') + (I.wait ? ' · ' + t('needRack') : '') + (I.nd.box ? ' · ' + esc(I.nd.box) : '') + (I.nd.qty ? ' · ' + t('qty') + ' ' + I.nd.qty : '') : ''}</span>${x.orderId ? ' ' + esc((PW.member(x.memberId) || {}).name || '') : ''}${x.weight ? ' · ' + x.weight + 'kg' : ''}${x.photos && x.photos.length ? ' · 📷' + x.photos.length : ''}</p></li>`; }).join('')}</ul>` : `<p class="empty">${t('none')}</p>`}`;
  const code = $('#code');
  if (!p && !S.rackFor) code.focus();
  $('#cont').onchange = e => { S.cont = e.target.checked; localStorage.setItem('pw_m_cont', S.cont ? '1' : '0'); code.focus(); };
  const commit = extra => {
    const q = Object.assign({ tracking: extra.tracking, worker, centerId: center || undefined }, extra); delete q.rack;   // 랙은 다음 단계(랙 지정 저장)에서 — 스캔은 센터도착까지만
    const r = PW.scanInbound(q) || { kind: 'error', why: '' }; r.tracking = q.tracking; S.last = r;
    if (r.kind === 'error' || (r.ok === false && !r.kind)) { r.kind = 'error'; beep(false); flash(r.why || t('noOrder'), true); return vIn(); }   // 다른 센터 주문·랙 문제: 입고 처리하지 않고 까닭만
    S.pending = null; S.photos = [];
    if (r.kind === 'nodata' && +extra.qty > 0) { r.nodata.qty = +extra.qty; PW.save(); }
    const good = r.kind === 'order' || r.kind === 'nodata';
    beep(r.kind === 'order'); flash(r.kind === 'dup' ? t('dup') : r.kind === 'order' ? (r.done ? t('allIn') : r.center ? t('centerIn') : t('saved') + ' ' + r.arrived + '/' + r.total) : t('notFound'), r.kind !== 'order');
    if (good && !S.cont && !(r.kind === 'order' && !r.center)) { S.rackFor = q.tracking; S.rackPhotos = []; }   // 바로 랙 지정 단계로
    vIn();
  };
  const onCode = raw => {
    const trk = cleanScan(raw); if (!trk) { beep(false); flash(t('trkEmpty'), true); if ($('#code')) $('#code').focus(); return; } if (trk.length < 8) { beep(false); return flash(t('trkShort') + ' : ' + trk, true); }
    if (S.pending && !S.rackFor) {   // 양식이 열린 채 다음 화물을 찍음: 앞 화물을 잃지 않게 막음
      if (norm(S.pending.tracking) === norm(trk)) { beep(true); return $('#fW') && $('#fW').focus(); }
      beep(false); return flash(t('pendFirst') + ' : ' + S.pending.tracking, true);
    }
    S.rackFor = null;
    const dp = PW.db.packages.find(x => norm(x.tracking) === norm(trk));
    if (dp) { S.last = { kind: 'dup', tracking: trk, package: dp }; S.pending = null; beep(false); return vIn(); }
    const hit = PW.findByTracking(trk);
    if (!hit) {   // 12/7: 주문번호·국내 운송장을 입고에서 찍으면 노데이터로 잡지 않음
      const ord = PW.order(norm(trk)), krO = !ord && PW.db.orders.find(o => o.krTracking && norm(o.krTracking) === norm(trk));
      if (ord || krO) { const why = (ord ? t('isOrderNo') : t('isKrNo')) + ' (' + (ord || krO).id + ')'; S.pending = null; S.last = { kind: 'error', tracking: trk, why }; beep(false); flash(why, true); return vIn(); }
    }
    if (hit && center && hit.order.status !== 'CANCEL' && hit.order.centerId !== center) {   // 고른 센터와 주문 센터가 다름: 양식을 띄우지 않고 바로 거부(공용 PW.scanInbound 와 같은 글)
      const why = ((PW.center(hit.order.centerId) || {}).name || hit.order.centerId) + ' 주문(' + hit.order.id + ')의 화물입니다. 입고 센터를 확인해 주십시오';
      S.pending = null; S.last = { kind: 'error', tracking: trk, why }; beep(false); flash(why, true); return vIn();
    }
    const codV = $('#codTop') ? $('#codTop').value.trim() : '';
    if (+codV < 0) { beep(false); return flash(lang === 'zh' ? '重量·到付不能为负数' : '무게·착불비는 0 이상으로 적어 주십시오', true); }
    if (S.cont) return commit({ tracking: trk, cod: codV });
    S.pending = { tracking: trk, cod: codV, hit: hit && hit.order.status !== 'CANCEL' ? hit : null }; S.last = null; S.photos = []; beep(!!S.pending.hit); vIn();
  };
  $('#scan').onsubmit = e => { e.preventDefault(); takeScan(code, onCode); };
  scanInput(code, onCode); scanSink = onCode;
  $('#camBtn').onclick = () => openCam(onCode);
  $('#sf').onsubmit = e => { e.preventDefault(); S.f = { from: $('#sfF').value || today, to: $('#sfT').value || today, trk: $('#sfK').value.trim() }; vIn(); };
  $$('[data-lb]').forEach(b => b.onclick = () => labelPop(b.dataset.lb));
  $$('[data-nd]').forEach(b => b.onclick = () => ndPop(b.dataset.nd, vIn, b.dataset.ndt));
  $$('[data-rk]').forEach(b => b.onclick = () => { const pk0 = PW.db.packages.find(x => norm(x.tracking) === norm(b.dataset.rk)), blk = pk0 && pk0.orderId ? rackWhy(pk0.orderId) : ''; if (blk) { beep(false); return flash(blk, true); }
    S.rackFor = b.dataset.rk; S.rackPhotos = []; S.pending = null; vIn(); });
  $$('[data-dl]').forEach(b => b.onclick = () => {   // 입고 기록 삭제(잘못 찍은 것). 주문에 연결된 입고도 공용 PW.deleteScan 으로(상품은 입고예정으로, 비용을 책정한 주문은 거부)
    if (!confirm(t('delAsk'))) return; const trk = b.dataset.dl, pk = PW.db.packages.find(x => norm(x.tracking) === norm(trk));
    const nd = pk && !pk.orderId && PW.db.nodata.find(x => norm(x.tracking) === norm(trk) && x.state === 'OPEN'); if (nd && nd.rack) PW.clearRack({ nodataId: nd.id }, worker);
    const r = PW.deleteScan(trk, worker); if (!r || r.ok === false) { beep(false); return flash((r && r.why) || t('delOnly'), true); }
    if (S.rackFor && norm(S.rackFor) === norm(trk)) S.rackFor = null; S.last = null; beep(true); flash(t('delDone') + (r.rackFreed ? ' · ' + t('rackL') + ' ' + r.rackFreed + ' ' + t('rackFreed') : '')); vIn();
  });
  if (S.rackFor && S._rk) {
    const K = S._rk;
    $('#rkSize').onchange = e => { S.size = e.target.value; };
    $('#rkP').onchange = async e => { for (const f of e.target.files) { const d = await shrink(f); if (d) S.rackPhotos.push(d); } $('#rph').insertAdjacentHTML('afterbegin', S.rackPhotos.slice(-e.target.files.length).map(phImg).join('')); };
    $('#rkLater').onclick = () => { S.rackFor = null; S.rackPhotos = []; vIn(); };
    /* 아름 실사 「확정」(12/6 실측): 랙 없이 이 트래킹 상품을 입고완료 — 모든 상품이 입고완료면 주문도 입고완료 */
    if ($('#rkConfirm')) $('#rkConfirm').onclick = () => {
      const blk = rackWhy(K.I.o.id); if (blk) { beep(false); return flash(blk, true); }
      const r = PW.confirmInbound(K.I.o.id, { tracking: K.pk.tracking }, worker);
      if (!r || r.ok === false) { beep(false); return flash((r && r.why) || t('rackFail'), true); }
      if (S.rackPhotos.length) PW.addPhotos({ tracking: K.pk.tracking }, S.rackPhotos.slice(), worker);
      const o = PW.order(K.I.o.id); S.last = { kind: 'order', order: o, tracking: K.pk.tracking, done: o.status === 'IN_DONE' || o.status === 'STOCK_IN', center: false, arrived: PW.arrived(o), total: o.items.length };
      S.rackFor = null; S.rackPhotos = []; beep(true); flash(S.last.done ? t('allIn') : t('inDone') + ' ' + S.last.arrived + '/' + S.last.total); vIn();
    };
    $('#rkFind').onclick = () => { const cid = K.I.o ? K.I.o.centerId : K.pk.centerId || center || PW.db.settings.centers[0].id, kind = K.I.o ? '일반' : '노데이터', sz = $('#rkSize').value, r = PW.freeRack ? PW.freeRack(cid, sz, kind) : null; beep(!!r); flash(r ? t('freeRack') + ' : ' + r.code : kind + '용 빈 랙이 없습니다 (크기 ' + sz + ')', !r); };
    $('#rkInit').onclick = () => { if (!K.tgt) return; const r = PW.clearRack(K.tgt, worker); if (!r || r.ok === false) { beep(false); return flash((r && r.why) || t('rackFail'), true); } beep(true); flash(t('rackInitDone')); vIn(); };
    $('#rkSave').onclick = () => {
      const direct = $('#rkCode').value, size = $('#rkSize').value, trk = K.pk.tracking;
      if (!K.tgt) { beep(false); return flash(t('noOrder'), true); }
      const blk = K.I.o ? rackWhy(K.I.o.id) : ''; if (blk) { beep(false); return flash(blk, true); }
      const r = direct ? PW.setRack(K.tgt, direct, worker) : K.join ? PW.setRack(K.tgt, K.I.o.rack, worker) : PW.rackBySize(trk, size, worker);
      if (!r || r.ok === false) { beep(false); return flash(t('rackFail') + ': ' + ((r && r.why) || ''), true); }
      if (S.rackPhotos.length) PW.addPhotos({ tracking: trk }, S.rackPhotos.slice(), worker);
      const o = K.I.o && PW.order(K.I.o.id), rack = r.rack || direct;
      S.last = o ? { kind: 'order', order: o, tracking: trk, done: o.status === 'IN_DONE' || o.status === 'STOCK_IN', center: false, arrived: PW.arrived(o), total: o.items.length } : { kind: 'nodata', tracking: trk };
      S.rackFor = null; S.rackPhotos = []; beep(true);
      const errN = o ? o.items.filter(i => i.state === 'ERR').length : 0;
      flash(`${t('rackL')} ${rack} · ${o ? (S.last.done ? t('allIn') : t('inDone') + ' ' + S.last.arrived + '/' + S.last.total + (errN ? ' · ' + t('errCnt') + ' ' + errN : '')) : t('rackSaved')}`); vIn();
    };
  }
  if (!S.rackFor && p) {
    $('#fW').focus();
    $('#fP').onchange = async e => { for (const f of e.target.files) { const d = await shrink(f); if (d) S.photos.push(d); } $('#ph').insertAdjacentHTML('afterbegin', S.photos.slice(-e.target.files.length).map(phImg).join('')); };
    $('#fSave').onclick = () => { const er = $('#fE') ? $('#fE').value : '', hitRef = p.hit, memoV = $('#fM').value;
      if (er && hitRef) setTimeout(() => { if (PW.markItemError && PW.errKindOf && PW.errKindOf(er)) PW.markItemError(hitRef.order.id, hitRef.index, { kind: er, memo: memoV, photos: [], worker, moveOrder: true }); else PW.markError(hitRef.order.id, hitRef.index, { reason: er, memo: memoV, photos: [], worker, moveOrder: true }); S.rackFor = null; beep(false); flash(t('errSaved'), true); vIn(); }, 0);
      if (+$('#fW').value < 0 || +$('#fC').value < 0) { beep(false); return flash(lang === 'zh' ? '重量·到付不能为负数' : '무게·착불비는 0 이상으로 적어 주십시오', true); }
      commit({ tracking: p.tracking, weight: $('#fW').value, cod: $('#fC').value, box: $('#fB') ? $('#fB').value : '', qty: $('#fQ') ? $('#fQ').value : '', memo: $('#fM').value, photos: S.photos.slice() }); };
  }
}

/* 노데이터 탭(아름 모바일 입고스캔의 레이어): 트래킹번호(읽기 전용)·사서함 → [저장] 확인창. 수량은 우리 것이라 끝 */
function ndPop(ndId, done, trk) {   // 12/7: 방금 찍은 노데이터는 서버 번호로 바뀌어 있을 수 있어 송장으로도 찾음
  const n = PW.db.nodata.find(x => x.id === ndId) || (trk ? PW.db.nodata.find(x => norm(x.tracking) === norm(trk) && x.state === 'OPEN') : null); if (!n) return; const box = document.createElement('div'); box.className = 'layer';
  box.innerHTML = `<div class="layer__in"><h3 class="tabh">${t('nodata')}</h3><div class="fields"><label class="wide">${t('trk')}<input id="ndT" class="mono" readonly value="${esc(n.tracking)}"></label><label class="wide">${t('ndBox')}<input id="ndB" maxlength="15" value="${esc(n.box || '')}" autocomplete="off"></label><label class="wide">${t('qty')}<input id="ndQ" type="number" inputmode="numeric" min="1" value="${esc(n.qty || 1)}"></label></div><div class="cbtn"><button class="btn sm" id="ndS">${t('saveB')}</button><button class="btn sm sub" id="ndX">${t('close')}</button></div></div>`;
  const shut = () => { box.remove(); const c = $('#code'); if (c) c.focus(); };
  document.body.appendChild(box); $('#ndX', box).onclick = shut;
  $('#ndS', box).onclick = () => {
    if (!confirm(t('ndSaveAsk'))) return;
    const bx = $('#ndB', box).value.trim().toUpperCase(), q = Math.max(1, Math.floor(+$('#ndQ', box).value || 1)), mb = bx && PW.db.members.find(m => String(m.box || '').toUpperCase() === bx);
    n.box = bx; n.qty = q; if (mb) PW.assignNodata(n.id, mb.id); else PW.save();
    shut(); beep(true); flash(t('ndSaved')); if (done) done();
  };
}

/* ---------- 포장관리 (아름 Packing_L · Packing_V 구성) ---------- */
const packState = { q: '', page: 1 };
const ARUM_SVC = ['일반검수', '정밀검수', '박스성형', '포장보완', '멀티박스', '신발박스 제거', '의류박스 제거', '영수증 및 라벨 제거', '통관수수료', '간이통관', '간이통관(본인선택)', '사업자통관', '도서산간[지역별상이]'];
const ARUM_GRP = ['검수옵션', '검수옵션', '포장옵션', '포장옵션', '포장옵션', '제거옵션', '제거옵션', '제거옵션', '통관옵션', '통관옵션', '통관옵션', '통관옵션', '기타옵션'];
const svcRank = a => { const k = ARUM_SVC.indexOf(a.code === 'MULTIBOX' ? '멀티박스' : a.name === '기본검수' ? '일반검수' : a.name); return k < 0 ? 99 : k; };
function vPack() {
  const S = packState, q = norm(S.q), all = [...by('PACK'), ...by('IN_DONE')].filter(o => !q || norm(o.id).includes(q)), PER = 20, pages = Math.max(1, Math.ceil(all.length / PER));
  if (S.page > pages) S.page = pages;
  const list = all.slice((S.page - 1) * PER, S.page * PER);
  $('#view').innerHTML = `<form class="scan" id="pq"><input id="pqi" value="${esc(S.q)}" placeholder="${t('orderNo')}" autocomplete="off" enterkeyhint="search"><button type="submit" aria-label="search">${t('search')}</button></form>` + (list.length ? `<ul class="ocards">${list.map(o => `<li><h3><span>${t('orderNo')} : <b class="num">${o.id}</b> (${esc(mem(o).box)})</span><button type="button" class="btn sm" data-o="${o.id}">${t('detail')}</button></h3>
      <table class="kv"><tr><th>${t('cust')}</th><td>${esc(mem(o).name)}</td></tr><tr><th>${t('recvr')}</th><td>${esc((o.receiver || {}).nameKo || '')}</td></tr><tr><th>${t('rackNo')}</th><td class="mono">${esc(o.rack || '')}</td></tr></table>
      <p class="ours"><span class="chip" style="background:${o.status === 'PACK' ? 'var(--warn-bg)' : 'var(--bg)'}">${stN(o.status)}</span> ${mnN(o.methodId)} · ${o.items.reduce((s, i) => s + i.qty, 0)}${todo(o).length ? ` · <b style="color:var(--bad)">${esc(todo(o).join(' · '))}</b>` : ''}</p>${overChip(o)}</li>`).join('')}</ul>
      <div class="pager">${Array.from({ length: pages }, (_, k) => `<button type="button" data-pg="${k + 1}" class="${k + 1 === S.page ? 'on' : ''}">${k + 1}</button>`).join('')}</div>` : `<p class="empty">${t('none')}</p>`);
  $('#pq').onsubmit = e => { e.preventDefault(); S.q = $('#pqi').value.trim(); S.page = 1; vPack(); };
  $$('[data-o]').forEach(b => b.onclick = () => go('packOne', b.dataset.o));
  $$('[data-pg]').forEach(b => b.onclick = () => { S.page = +b.dataset.pg; vPack(); window.scrollTo(0, 0); });
}
/* 6차 v4: 저장된 사진 값은 허용 주소(http·https·data:image)만, 속성값은 esc 로 — 따옴표가 든 값이 화면 속성으로 읽히지 않게 */
function phImg(x) { const u = PW.safeUrl ? PW.safeUrl(x, 'img') : ''; return u ? `<img src="${esc(u)}" alt="">` : ''; }
/* 실사 보기: 그 트래킹(재고에서 불러온 상품은 원래 화물)의 입고 사진 + 상품에 붙은 사진 */
function shotPop(o, it) {
  const k = norm(it.tracking || it.srcTracking || ''), list = [];
  if (k) PW.db.packages.forEach(p => { if (norm(p.tracking) === k) (p.photos || []).forEach(x => list.push(x)); });
  (it.photos || []).concat(it.errPhotos || []).forEach(x => { if (list.indexOf(x) < 0) list.push(x); });
  const box = document.createElement('div'); box.className = 'layer';
  box.innerHTML = `<div class="layer__in"><h3>${t('shot')} <small class="mono">${esc(it.tracking || it.srcTracking || '')}</small></h3>${list.some(x => phImg(x)) ? `<div class="photos big">${list.map(phImg).join('')}</div>` : `<p class="empty">${t('noPhoto')}</p>`}<button class="btn sub" data-x>${t('close')}</button></div>`;
  document.body.appendChild(box); $('[data-x]', box).onclick = () => box.remove();
}
const packDraft = {};
function vPackOne(id) {
  const o = PW.order(id); if (!o || !['IN_DONE', 'PACK'].includes(o.status)) return go('pack');
  const m = mem(o), pos = v => Math.max(0, +v || 0), r2 = x => Math.round(x * 100) / 100, fxCny = () => +((PW.db.settings.fx || {}).CNY) || 0;
  const cod0 = r2(o.items.reduce((s, i) => s + (+i.cod || 0), 0));
  const blank = () => ({ w: '', l: '', wd: '', h: '', add: '', auto: true });
  const D = packDraft[id] || (packDraft[id] = (() => { const pick = {}; (o.addons || []).forEach(a => { const d = PW.addon(a.code); if (d && a.code !== 'MULTIBOX') pick[a.code] = { on: true, amt: d.price * (d.perQty ? Math.max(1, +a.qty || 1) : 1) }; });
    const pb = o.packing && (o.packing.boxes || []).length ? o.packing.boxes.map(b => Object.assign(blank(), { w: b.w || '', l: b.l || '', wd: b.wd || '', h: b.h || '' })) : null;   // 7차: 박스별 담기에서 나눈 박스·잰 값으로 시작
    return { boxes: pb || [blank()], checked: {}, pick, cod: { on: cod0 > 0, amt: cod0 }, mb: { manual: false, on: false, amt: '' }, memo: o.adminMemo || '', applyBy: '', applyManual: '', sms: 'Y' }; })());
  const dom = o.dest && o.dest.type && o.dest.type !== 'HOME' && PW.domesticLabel ? PW.domesticLabel(o.dest.domestic) : '';
  const adds = PW.db.settings.addons.map((a, i) => [svcRank(a), i, a]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(x => x[2]);
  const arum = adds.filter(a => svcRank(a) < 99), ours = adds.filter(a => svcRank(a) >= 99), mbA = PW.addon('MULTIBOX'), mbPrice = mbA ? mbA.price : 0;
  const qtyOf = a => { const old = (o.addons || []).find(x => x.code === a.code); return a.perQty ? Math.max(1, +(old && old.qty) || 1) : 1; };
  const adRow = a => { const mb = a.code === 'MULTIBOX', p = mb ? D.mb : D.pick[a.code], on = mb ? (D.mb.manual ? D.mb.on : D.boxes.length > 1) : !!(p && p.on), val = mb ? (D.mb.manual && D.mb.amt !== '' ? D.mb.amt : D.boxes.length > 1 ? mbPrice * (D.boxes.length - 1) : mbPrice) : p && p.on ? p.amt : a.price * qtyOf(a);
    return `<tr><th><label><input type="checkbox" data-ad="${esc(a.code)}" ${on ? 'checked' : ''}> <span data-noi18n>${esc(tr(a.name))}</span>${a.perQty && !mb && qtyOf(a) > 1 ? ' × ' + qtyOf(a) : ''}</label></th><td><span class="unit"><input type="number" inputmode="numeric" min="0" data-aa="${esc(a.code)}" value="${esc(val)}" ${on ? '' : 'disabled'}><i>₩</i></span>${mb ? `<small>${t('mbCnt')} : ${D.boxes.length}${t('each')}</small>` : ''}</td></tr>`; };
  const grpRows = list => { let h = '', g0 = ''; list.forEach(a => { const g = svcRank(a) < 99 ? ARUM_GRP[svcRank(a)] : a.group || '기타옵션'; if (g !== g0) { h += `<tr class="grp"><td colspan="2">${esc(tr(g))}</td></tr>`; g0 = g; } h += adRow(a); }); return h; };
  const goods = o.items.reduce((a, i) => a + (+i.qty || 0) * (+i.price || 0), 0);
  const rt = PW.rateTable ? PW.rateTable(o.centerId, o.methodId, m.grade) : null, unit = (PW.METHODS[o.methodId] || {}).unit || 'kg', tiers = rt && rt.rows ? rt.rows.map(r => [r.w, r.amount]) : [];
  $('#view').innerHTML = `
    <div class="ohead">${t('orderNo')} : <b class="num">${esc(o.id)}</b> (${esc(m.box)})${o.rack ? `<br><span class="mono">${esc(o.rack)}</span>` : ''}</div>
    <table class="ptab"><thead><tr><th>${t('img')}</th><th>${t('qty')}</th><th>${t('trk')}</th></tr></thead><tbody>${o.items.map((i, x) => `<tr class="pno"><td colspan="3">${t('proNo')} : <b>${esc(i.proNo || x + 1)}</b></td></tr>
      <tr><td>${i.img ? `<img src="${esc(i.img)}" alt="">` : ''}</td><td><b>${+i.qty || 0}</b> ${t('each')}</td><td><b>${esc(i.nameEn || i.name || '')}</b><br><span class="trkno mono">${esc(i.tracking || i.srcTracking || '')}</span><br>${esc([i.color, i.size].filter(Boolean).join(' / '))}<br>${esc(tr(PW.ITEM_STATE[i.state] || i.state || ''))}<br><button type="button" class="lnk" data-shot="${x}">${t('shot')}</button></td></tr>`).join('')}</tbody></table>
    <p class="psum">${t('itemsTotal')} : <b>${o.items.reduce((a, i) => a + (+i.qty || 0), 0)}</b>, ${t('trkCnt')} : <b>${o.items.filter(i => i.tracking).length}</b></p>
    ${PW.savePacking ? `<button class="btn sub" id="toBox">${t('packBox')}${o.packing && (o.packing.boxes || []).length ? ' (' + o.packing.boxes.length + ' Box' + ((o.packing.pallets || []).length ? ' · ' + o.packing.pallets.length + ' PLT' : '') + ')' : ''}</button>` : ''}
    <input id="am" value="${esc(D.memo)}" placeholder="${t('memoPh')}"><button class="btn" id="amSave">${t('memoReg')}</button>
    <h2 class="dot">${t('cost')}</h2>
    <table class="kv"><tr><th>${t('center')}</th><td>${esc(tr((PW.center(o.centerId) || {}).name || ''))}</td></tr><tr><th>${t('methodL')}</th><td>${mnN(o.methodId)}</td></tr><tr><th>${t('goodsAmt')}</th><td><b>¥ ${goods.toFixed(2)}</b></td></tr><tr><th>${t('goodsAmt')}(USD)</th><td><b>$ ${(goods / ((PW.db.settings.customs || {}).usdCny || 6.85)).toFixed(2)}</b></td></tr></table>
    <h2 class="dot">${t('addonL')}</h2>
    <table class="kv adt">${grpRows(arum)}
      <tr><th><label><input type="checkbox" data-ad="_COD" ${D.cod.on ? 'checked' : ''}> ${t('codFee')}</label></th><td><span class="unit"><input type="number" inputmode="decimal" min="0" step="0.01" data-aa="_COD" value="${esc(D.cod.amt)}" ${D.cod.on ? '' : 'disabled'}><i>¥</i></span></td></tr>
      <tr><th>${t('addonSum')}</th><td>₩ <b id="adSum">0</b></td></tr>
      <tr><th>${t('boxCnt')}</th><td><select id="bc" style="width:90px">${Array.from({ length: Math.max(50, D.boxes.length) }, (_, k) => `<option ${D.boxes.length === k + 1 ? 'selected' : ''}>${k + 1}</option>`).join('')}</select> Box</td></tr></table>
    ${D.boxes.map((b, n) => `<h2 class="dot">${t('wInfo')} #${n + 1}</h2>
    <table class="kv wt" data-box="${n}"><tr><th>${t('real')}</th><td><span class="unit"><input type="number" inputmode="decimal" step="0.01" min="0" data-b="${n}" data-k="w" value="${esc(b.w)}"><i>kg</i></span></td></tr>
      <tr><td colspan="2"><div class="dim3">${[['l', 'w'], ['wd', 'lenL'], ['h', 'h']].map(k => `<label>${t(k[1])}<span class="unit"><input type="number" inputmode="decimal" step="0.1" min="0" data-b="${n}" data-k="${k[0]}" value="${esc(b[k[0]])}"><i>cm</i></span></label>`).join('')}</div></td></tr>
      <tr><th>${t('vol')}</th><td><input readonly tabindex="-1" data-ob="vol"></td></tr><tr><th>${t('volSum')}</th><td><input readonly tabindex="-1" data-ob="vsum"></td></tr><tr><th>CBM</th><td><span class="unit"><input readonly tabindex="-1" data-ob="cbm"><i>cbm</i></span></td></tr>
      <tr><th>${t('cjL')}</th><td><span class="unit"><input type="number" inputmode="numeric" min="0" data-b="${n}" data-k="add" value="${esc(b.add)}"><i>₩</i></span></td></tr></table>`).join('')}
    <h2 class="dot">${t('wInfo')}</h2>
    <table class="kv"><tr><th>${t('applyL')}</th><td><select id="ap"><option value="">${t('applySel')}</option>${tiers.map(x => `<option value="${x[0]}">${x[0]}${unit} (￦${x[1].toLocaleString()})</option>`).join('')}</select></td></tr>
      <tr><th>${t('totalMny')}</th><td><span class="unit"><input id="tot" readonly tabindex="-1" class="totin" value="0"><i>₩</i></span></td></tr>
      <tr><th>${t('deposit')}</th><td><b>${won(m.balance || 0)}</b></td></tr></table>
    <p class="sub" id="overMax" style="color:var(--bad);font-weight:700" hidden></p><p class="sub" id="boxWarn" style="color:var(--bad);font-weight:700" hidden></p>
    <select id="smsSel" class="smssel"><option value="Y" ${D.sms === 'Y' ? 'selected' : ''}>${t('smsY')}</option><option value="N" ${D.sms === 'N' ? 'selected' : ''}>${t('smsN')}</option></select>
    <div class="cbtn"><button class="btn sm" id="bill">${t('saveB')}</button><button class="btn sm sub" id="toList">${t('listB')}</button></div>
    <div class="card oursbox"><h2>${t('oursL')}</h2>
      <p class="sub">${mnN(o.methodId)}${tr(PW.destText(o)) ? ' · ' + esc(tr(PW.destText(o))) : ''}${dom ? ' · ' + t('domesticL') + ' ' + esc(tr(dom)) : ''} · ${stN(o.status)}</p>
      <div class="todo">${todo(o).map(x => `<span class="chip hot">${esc(x)}</span>`).join('')}${o.centerMemo ? `<span class="chip" style="background:var(--bg)">${t('req')}: ${esc(o.centerMemo)}</span>` : ''}</div>${overChip(o)}
      ${ours.length ? `<details ${ours.some(a => D.pick[a.code] && D.pick[a.code].on) ? 'open' : ''}><summary>${t('oursAddon')} (${ours.length})</summary><table class="kv adt">${grpRows(ours)}</table></details>` : ''}
      <div class="fields"><label class="wide">${t('applyBase')}<select id="ab">${[['', 'applyAuto'], ['real', 'applyReal'], ['vol', 'applyVol']].map(x => `<option value="${x[0]}" ${D.applyBy === x[0] ? 'selected' : ''}>${t(x[1])}</option>`).join('')}</select></label></div>
      <div class="sum" id="sum"></div>
      <p class="sub"><b>${t('packChk')}</b></p><ul class="items">${o.items.map((i, x) => `<li><input type="checkbox" data-i="${x}" ${D.checked[x] ? 'checked' : ''}><span>${esc(i.name)}</span><b>× ${esc(i.qty)}</b></li>`).join('')}</ul>
      ${o.status === 'IN_DONE' ? `<button class="btn sub" id="start">${t('startPack')}</button>` : ''}</div>`;
  if ($('#toBox')) $('#toBox').onclick = () => go('packBox', id);
  $('#amSave').onclick = () => { D.memo = $('#am').value.trim(); const r = PW.setAdminMemo ? PW.setAdminMemo(id, D.memo, worker) : null; if (r && r.ok === false) { beep(false); return flash(r.why || t('noOrder'), true); } beep(true); flash(t('memoSaved')); };
  $('#am').oninput = e => { D.memo = e.target.value; };
  if ($('#start')) $('#start').onclick = () => { PW.startPack(id, worker); beep(true); vPackOne(id); };
  $$('[data-shot]').forEach(b => b.onclick = () => shotPop(o, o.items[+b.dataset.shot]));
  const leave = () => { if (depth > 0) { depth--; history.back(); } else { route = { name: 'pack', arg: null }; history.replaceState(route, '', '#pack'); draw(); } };
  $('#toList').onclick = leave;
  const collect = () => {
    const ad = [], ex = [];
    adds.forEach(a => { if (a.code === 'MULTIBOX') return; const p = D.pick[a.code]; if (!p || !p.on) return; const q = qtyOf(a), amt = Math.round(pos(p.amt)); if (amt === a.price * q) ad.push({ code: a.code, qty: q }); else ex.push({ name: a.name, amount: amt }); });   // 금액을 고치면 그 금액 그대로 한 줄(PC 배송비용 팝업과 같음)
    const n = D.boxes.length, mbAuto = n > 1 ? mbPrice * (n - 1) : 0, mbWant = D.mb.manual ? (D.mb.on ? Math.round(pos(D.mb.amt === '' ? (n > 1 ? mbAuto : mbPrice) : D.mb.amt)) : 0) : mbAuto;
    let multibox; if (mbWant !== mbAuto) { if (n > 1) multibox = mbWant; else if (mbWant > 0) ex.push({ name: mbA ? mbA.name : '멀티박스', amount: mbWant }); }
    D.boxes.forEach(b => { if (b.auto && PW.parcelExtra) { const f = PW.parcelExtra({ w: pos(b.w), l: pos(b.l), wd: pos(b.wd), h: pos(b.h) }).fee || 0; b.add = f || ''; } });
    const bx = D.boxes.map(b => ({ w: pos(b.w), l: pos(b.l), wd: pos(b.wd), h: pos(b.h), add: Math.round(pos(b.add)) }));
    let addSum = 0; bx.forEach((b, i) => { if (b.add > 0) { addSum += b.add; ex.push({ name: '택배 추가비용(CJ할증료) #' + (i + 1), amount: b.add }); } });
    if (!addSum && PW.parcelExtra && bx.some(b => PW.parcelExtra(b).fee > 0)) ex.push({ name: '택배 추가비용 면제', amount: 0 });
    const view = ex.slice(), cod = D.cod.on ? r2(pos(D.cod.amt)) : 0;
    if (PW.islandFee) { const isl = PW.islandFee((o.receiver || {}).zip); if (isl && !ad.some(a => a.code === 'ISLAND') && !ex.some(e => String(e.name).indexOf('도서산간') === 0)) view.push({ name: '도서산간 배송비 (' + isl.region + ')', amount: isl.fee }); }
    if (cod > 0) view.push({ name: '현지 착불비 ¥' + cod, amount: Math.round(cod * fxCny()) });
    return { boxes: bx, addons: ad, extras: ex, view, cod, multibox };
  };
  const upd = () => {
    const q = collect(), base = { centerId: o.centerId, methodId: o.methodId, memberId: o.memberId, boxes: q.boxes, addons: q.addons, extras: q.view, applyBy: D.applyBy, multibox: q.multibox };
    let f = PW.calcFee(base); const autoW = f.applyW, sel = $('#ap');
    if (autoW > 0 && !$$('option', sel).some(x => x.value !== '' && +x.value === autoW)) sel.insertAdjacentHTML('beforeend', `<option value="${autoW}">${autoW}${f.unit} (￦${f.ship.toLocaleString()})</option>`);
    let manual = 0; if (D.applyManual !== '' && +D.applyManual > 0 && +D.applyManual !== autoW) { manual = +D.applyManual; f = PW.calcFee(Object.assign({}, base, { applyW: manual })); } else D.applyManual = '';
    sel.value = manual ? String(D.applyManual) : autoW > 0 ? String(($$('option', sel).find(x => x.value !== '' && +x.value === autoW) || {}).value || '') : '';
    $$('[data-box]').forEach((tb, i) => { const b = q.boxes[i]; $('[data-ob="vol"]', tb).value = r2(PW.volWeight(b)).toFixed(2); $('[data-ob="vsum"]', tb).value = r2(b.l + b.wd + b.h); $('[data-ob="cbm"]', tb).value = PW.cbm(b).toFixed(3); const a = $('[data-k="add"]', tb); if (D.boxes[i].auto && document.activeElement !== a) a.value = D.boxes[i].add; });
    $('#adSum').textContent = (f.addonSum + f.extraSum).toLocaleString(); $('#tot').value = f.total.toLocaleString();
    const om = $('#overMax'); om.hidden = !f.overMax; om.textContent = f.overMax ? t('overMax') + ' ' + f.overMax.max + f.unit : '';
    const bw = PW.checkBoxLimit ? PW.checkBoxLimit(o, q.boxes) : { ok: true, over: [] }, w = $('#boxWarn'), txt = bw.ok ? (bw.undecided && bw.why && q.boxes.some(b => b.w > 0) ? trs(bw.why) : '') : '⚠ ' + t('boxOver') + ' (' + trs(bw.name) + '): ' + bw.over.map(x => x.no + ' — ' + trs(x.why)).join(' / ') + (bw.why ? ' · ' + trs(bw.why) : '');
    w.hidden = !txt; w.textContent = txt;
    $('#sum').innerHTML = `<span>${t('real')}</span><b>${f.realW}kg</b><span>${t('vol')}</span><b>${f.volW}kg</b><span>${t('apply')}</span><b>${f.applyW}${f.unit}</b><span>${t('fee')}</span><b>${won(f.ship)}</b>${f.lines.map(l => `<span>${esc(trs(l.name))}${l.qty > 1 ? ' ×' + l.qty : ''}</span><b>${won(l.amount)}</b>`).join('')}<span class="t">${won(f.total)}</span>`;
    return { q, f, manual, bw };
  };
  const redraw = () => { const y = window.scrollY; vPackOne(id); window.scrollTo(0, y); };
  $$('[data-b]').forEach(i => { i.onfocus = () => i.select(); i.oninput = () => { const b = D.boxes[+i.dataset.b]; b[i.dataset.k] = i.value; if (i.dataset.k === 'add') b.auto = false; upd(); }; });
  $$('[data-i]').forEach(c => c.onchange = () => (D.checked[c.dataset.i] = c.checked));
  $$('[data-ad]').forEach(c => c.onchange = () => {
    const code = c.dataset.ad;
    if (code === '_COD') { D.cod.on = c.checked; if (c.checked && !(+D.cod.amt > 0)) D.cod.amt = cod0; }
    else if (code === 'MULTIBOX') { D.mb.manual = true; D.mb.on = c.checked; }
    else { const a = PW.addon(code); if (c.checked) { D.pick[code] = { on: true, amt: a.price * qtyOf(a) }; (a.not || []).forEach(x => { if (D.pick[x]) D.pick[x].on = false; }); } else if (D.pick[code]) D.pick[code].on = false; }
    redraw();
  });
  $$('[data-aa]').forEach(x => x.oninput = () => { const code = x.dataset.aa; if (code === '_COD') D.cod.amt = x.value; else if (code === 'MULTIBOX') { D.mb.manual = true; D.mb.on = true; D.mb.amt = x.value; } else if (D.pick[code]) D.pick[code].amt = x.value; upd(); });
  $('#bc').onchange = e => { const n = +e.target.value; while (D.boxes.length < n) D.boxes.push(blank()); D.boxes.length = n; D.mb.manual = false; D.mb.amt = ''; redraw(); };
  $('#ap').onchange = e => { D.applyManual = e.target.value; upd(); };
  $('#ab').onchange = e => { D.applyBy = e.target.value; D.applyManual = ''; upd(); };
  $('#smsSel').onchange = e => { D.sms = e.target.value; };
  $('#bill').onclick = () => {
    const bad = m => { beep(false); flash(m, true); }, r = upd();
    if (D.boxes.some(b => ['w', 'l', 'wd', 'h', 'add'].some(k => +b[k] < 0)) || $$('[data-aa]').some(x => !x.disabled && +x.value < 0)) return bad(t('negNo'));
    if (!(r.f.realW > 0) || D.boxes.some(b => !(+b.w > 0))) return bad(t('needReal'));
    if (!(r.f.applyW > 0)) return bad(t('needApply'));
    const chk = o.items.filter((_, x) => D.checked[x]).length; if (chk && chk < o.items.length && !confirm(t('chkAsk'))) return;   // 상품 담기 체크는 우리 것: 하나라도 쓰기 시작했을 때만 묻는다
    if (!r.bw.ok && !confirm(t('boxOverAsk'))) return;
    if (!confirm(t('saveAsk'))) return;
    if (D.memo !== (o.adminMemo || '') && PW.setAdminMemo) PW.setAdminMemo(id, $('#am').value.trim(), worker);
    const cur = PW.order(id), codBak = cur.items.map(i => i.cod), logN = (cur.log || []).length;
    if (r.q.cod !== cod0) { cur.items.forEach((it, i) => { it.cod = i ? 0 : r.q.cod; }); PW._.log(cur, worker, '착불비 수정 / ¥' + cod0 + ' → ¥' + r.q.cod); }
    const req = { type: 'SHIP', boxes: r.q.boxes, addons: r.q.addons, extras: r.q.extras, actor: worker, applyBy: D.applyBy || undefined, sms: D.sms === 'N' ? false : undefined };   // SMS 발송안함: 알림함에만 남김
    if (r.manual) req.applyW = r.manual;
    if (r.q.multibox != null) req.multibox = r.q.multibox;
    const ch = PW.addCharge(id, req);
    if (!ch || ch.ok === false) { cur.items.forEach((it, i) => { it.cod = codBak[i]; }); if (cur.log) cur.log.length = Math.min(cur.log.length, logN); PW.save(); return bad((ch && ch.why) || t('noOrder')); }
    const ov = PW.boxOverText ? PW.boxOverText(PW.order(id)) : '';
    delete packDraft[id]; beep(true); flash(`${id} ${t('billed')} ${won(ch.amount)}` + (ch.amount !== r.f.total ? ' (' + t('totalMny') + ' ' + won(r.f.total) + ')' : '') + (ov ? ' · ' + t('boxOverSaved') : ''));
    leave();
  };
  upd();
}

/* ---------- 7차: 박스별 담기 · 파렛트 (네오티 OrderPack_W1·파렛트 구성을 우리 화면으로) — 자료는 PW.savePacking ---------- */
const boxDraft = {};
function vPackBox(id) {
  const o = PW.order(id); if (!o || !PW.savePacking) return go('pack');
  const charged = (o.charges || []).some(c => c.type === 'SHIP' && (c.state === 'WAIT' || c.state === 'PAID'));
  const S = boxDraft[id] || (boxDraft[id] = Object.assign(JSON.parse(JSON.stringify(PW.packOf(o))), { tab: 'box' }));
  if (!S.boxes.length) S.boxes.push({ no: 1, items: [], w: '', l: '', wd: '', h: '' });
  const nextNo = () => S.boxes.reduce((a, b) => Math.max(a, +b.no || 0), 0) + 1, packed = i => PW.packedQty(S, i), sum = PW.packSum(S);
  const iname = it => esc(it.nameEn || it.name || ''), pno = (i) => esc(o.items[i] && o.items[i].proNo ? o.items[i].proNo : i + 1);
  const dims = (k, x, key) => `<div class="dim3 dim4">${[['w', 'real', 'kg'], ['l', 'w', 'cm'], ['wd', 'lenL', 'cm'], ['h', 'h', 'cm']].map(f => `<label>${t(f[1])}<span class="unit"><input type="number" inputmode="decimal" step="0.1" min="0" data-${key}="${k}" data-k="${f[0]}" value="${esc(x[f[0]])}" ${key === 'bd' && charged ? 'disabled' : ''}><i>${f[2]}</i></span></label>`).join('')}</div><p class="sub">CBM <b data-c${key}="${k}">${PW.cbm(x).toFixed(3)}</b></p>`;
  let body = `<div class="ohead">${t('orderNo')} : <b class="num">${esc(o.id)}</b> (${esc(mem(o).box)})</div>
    ${charged ? `<p class="sub" style="color:var(--warn)">${t('lockNote')}</p>` : ''}${S.stale ? `<p class="sub" style="color:var(--bad);font-weight:700">${t('staleNote')}</p>` : ''}
    <div class="seg"><button type="button" data-tab="box" class="${S.tab === 'box' ? 'on' : ''}">${t('boxTab')}</button><button type="button" data-tab="pal" class="${S.tab === 'pal' ? 'on' : ''}">${t('palTab')}</button></div>
    <p class="psum" id="pbSum">Box <b>${sum.boxN}</b> · ${t('qty')} <b>${sum.qty}</b> · <b>${sum.w.toFixed(2)}</b>kg · <b>${sum.cbm.toFixed(3)}</b> CBM${sum.palletN ? ` · ${t('pal')} <b>${sum.palletN}</b>` : ''}</p>`;
  if (S.tab === 'box') {
    body += `<ul class="ocards">${o.items.map((it, i) => { const p = packed(i), q = +it.qty || 0; return `<li><h3><span>${t('proNo')} <b>${pno(i)}</b> · ${iname(it)}</span><b style="color:${p === q ? 'var(--ok)' : 'var(--bad)'}">${p}/${q}</b></h3>
      <div class="putrow"><select data-pb="${i}">${S.boxes.map(b => `<option value="${b.no}">Box ${b.no}</option>`).join('')}${charged ? '' : `<option value="${nextNo()}">+ Box ${nextNo()}</option>`}</select><input type="number" inputmode="numeric" min="1" data-pq="${i}" value="${Math.max(0, q - p) || ''}"><button type="button" class="btn sm" data-put="${i}">${t('putIn')}</button></div></li>`; }).join('')}</ul>
      <details class="card"><summary><b>${t('bulkPut')}</b></summary><div class="fields"><label class="wide">${t('proNo')}<select id="bkI">${o.items.map((it, i) => `<option value="${i}">${pno(i)} ${iname(it)}</option>`).join('')}</select></label><label>${t('fromBox')}<input id="bkF" type="number" inputmode="numeric" min="1" value="${nextNo()}"></label><label>${t('boxN')}<input id="bkN" type="number" inputmode="numeric" min="1" value="1"></label><label class="wide">${t('perBox')}<input id="bkP" type="number" inputmode="numeric" min="1"></label></div><button type="button" class="btn sub" id="bkGo">${t('bulkPut')}</button></details>
      ${S.boxes.map((b, k) => `<div class="card"><h2>Box ${esc(b.no)} <small class="mono">${esc(PW.boxMark(o, b.no))}</small></h2><ul class="items">${(b.items || []).filter(x => +x.qty > 0).map((x, j) => `<li><span>${pno(x.idx)} ${iname(o.items[x.idx] || {})}</span><b>× ${esc(x.qty)}</b><button type="button" class="lnk" data-out="${k}:${j}">${t('del')}</button></li>`).join('') || `<li class="sub">${t('emptyBox')}</li>`}</ul>${dims(k, b, 'bd')}${charged || S.boxes.length < 2 ? '' : `<button type="button" class="btn sm sub" data-bdel="${k}">${t('del')} Box ${esc(b.no)}</button>`}</div>`).join('')}
      ${charged ? '' : `<button type="button" class="btn sub" id="addB">${t('addBox')}</button>`}`;
  } else {
    const inPal = {}; S.pallets.forEach(p => (p.boxes || []).forEach(n => (inPal[n] = p.no)));
    body += S.pallets.map((p, k) => `<div class="card"><h2>${t('pal')} ${esc(p.no)} <small class="mono">${esc(PW.palletMark(o, p.no))}</small></h2><p class="sub">${t('inPal')}</p><div class="boxpick">${S.boxes.map(b => `<label><input type="checkbox" data-pk="${k}" value="${b.no}" ${(p.boxes || []).indexOf(+b.no) >= 0 ? 'checked' : ''} ${inPal[b.no] && inPal[b.no] !== p.no ? 'disabled' : ''}> ${b.no}</label>`).join('')}</div>${dims(k, p, 'pd')}<button type="button" class="btn sm sub" data-pdel="${k}">${t('del')}</button></div>`).join('') + `<button type="button" class="btn sub" id="addP">${t('addPal')}</button>`;
  }
  body += `<div class="cbtn"><button class="btn sm" id="pkSave">${t('packSave')}</button><button class="btn sm sub" id="pkBack">${t('listB')}</button></div>`;
  $('#view').innerHTML = body;
  const redraw = () => { const y = window.scrollY; vPackBox(id); window.scrollTo(0, y); };
  const put = (i, no, q) => { q = Math.floor(+q || 0); const it = o.items[i]; if (!(q > 0)) { beep(false); flash(t('qtyNeed'), true); return false; }
    if (packed(i) + q > (+it.qty || 0)) { beep(false); flash(t('canPut') + ' ' + ((+it.qty || 0) - packed(i)), true); return false; }
    let b = S.boxes.find(x => +x.no === +no); if (!b) { if (charged) { beep(false); flash(t('noBoxAdd'), true); return false; } b = { no: +no, items: [], w: '', l: '', wd: '', h: '' }; S.boxes.push(b); S.boxes.sort((a, c) => a.no - c.no); }
    const ex = b.items.find(x => +x.idx === +i); if (ex) ex.qty = +ex.qty + q; else b.items.push({ idx: +i, qty: q }); return true; };
  $$('[data-tab]').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; redraw(); });
  $$('[data-put]').forEach(b => b.onclick = () => { const i = +b.dataset.put; if (put(i, $(`[data-pb="${i}"]`).value, $(`[data-pq="${i}"]`).value)) { beep(true); redraw(); } });
  if ($('#bkGo')) $('#bkGo').onclick = () => { const i = +$('#bkI').value, f = Math.floor(+$('#bkF').value), n = Math.floor(+$('#bkN').value), per = Math.floor(+$('#bkP').value);
    if (!(f > 0) || !(n > 0) || !(per > 0)) { beep(false); return flash(t('qtyNeed'), true); }
    if (packed(i) + per * n > (+o.items[i].qty || 0)) { beep(false); return flash(t('canPut') + ' ' + ((+o.items[i].qty || 0) - packed(i)), true); }
    for (let k = 0; k < n; k++) if (!put(i, f + k, per)) break; beep(true); redraw(); };
  $$('[data-out]').forEach(b => b.onclick = () => { const [k, j] = b.dataset.out.split(':').map(Number), bx = S.boxes[k], live = bx.items.filter(x => +x.qty > 0); bx.items = bx.items.filter(x => x !== live[j]); redraw(); });
  $$('[data-bdel]').forEach(b => b.onclick = () => { const bx = S.boxes[+b.dataset.bdel]; S.boxes.splice(+b.dataset.bdel, 1); S.pallets.forEach(p => (p.boxes = (p.boxes || []).filter(n => +n !== +bx.no))); redraw(); });
  $$('[data-bd]').forEach(i => { i.onfocus = () => i.select(); i.oninput = () => { const b = S.boxes[+i.dataset.bd]; b[i.dataset.k] = i.value; $(`[data-cbd="${i.dataset.bd}"]`).textContent = PW.cbm(b).toFixed(3); const u = PW.packSum(S), ps = $('#pbSum'), bs = ps && ps.querySelectorAll('b'); if (bs && bs.length >= 4) { bs[2].textContent = u.w.toFixed(2); bs[3].textContent = u.cbm.toFixed(3); } }; });
  $$('[data-pd]').forEach(i => { i.onfocus = () => i.select(); i.oninput = () => { const p = S.pallets[+i.dataset.pd]; p[i.dataset.k] = i.value; $(`[data-cpd="${i.dataset.pd}"]`).textContent = PW.cbm(p).toFixed(3); }; });
  $$('[data-pk]').forEach(c => c.onchange = () => { const p = S.pallets[+c.dataset.pk], n = +c.value; p.boxes = (p.boxes || []).filter(x => +x !== n); if (c.checked) p.boxes.push(n); p.boxes.sort((a, b) => a - b); redraw(); });
  $$('[data-pdel]').forEach(b => b.onclick = () => { S.pallets.splice(+b.dataset.pdel, 1); redraw(); });
  if ($('#addB')) $('#addB').onclick = () => { S.boxes.push({ no: nextNo(), items: [], w: '', l: '', wd: '', h: '' }); redraw(); };
  if ($('#addP')) $('#addP').onclick = () => { const taken = {}; S.pallets.forEach(p => (p.boxes || []).forEach(n => (taken[n] = 1))); S.pallets.push({ no: S.pallets.reduce((x, p) => Math.max(x, +p.no || 0), 0) + 1, boxes: S.boxes.map(b => +b.no).filter(n => !taken[n]), l: 110, wd: 110, h: '', w: '', label: '' }); redraw(); };
  const leave = () => { if (depth > 0) { depth--; history.back(); } else go('packOne', id); };
  $('#pkBack').onclick = leave;
  $('#pkSave').onclick = () => { if (!confirm(t('packSaveAsk'))) return; const r = PW.savePacking(id, { boxes: S.boxes, pallets: S.pallets }, worker);
    if (!r || r.ok === false) { beep(false); return flash((r && r.why) || t('noOrder'), true); }
    delete boxDraft[id]; delete packDraft[id]; beep(true); flash(t('packSaved') + (r.warn && r.warn.length ? ' · ' + r.warn[0] : ''), !!(r.warn && r.warn.length)); leave(); };
}

/* ---------- 출고 스캔 (아름 OutScan_L: 검색 → 탭 → 총 수량/총 무게 → 운송장번호 [이동] → 카드) ---------- */
const outState = { cur: null, tab: 'PAID', q: '' };
function vOut() {
  const S = outState, wait = by('PAID'), ready = by('OUT_READY'), inTab = S.tab === 'PAID' ? wait : ready;
  const q = norm(S.q), shown = inTab.filter(x => !q || norm(x.krTracking).includes(q) || norm(x.id).includes(q));
  const kg = l => l.reduce((s, x) => s + x.boxes.reduce((a, b) => a + (+b.w || 0), 0), 0), qty = l => l.reduce((s, x) => s + x.boxes.length, 0);
  if (S.cur && !inTab.some(x => x.id === S.cur)) S.cur = null;
  $('#view').innerHTML = `
    <form class="scan" id="sq"><input id="sqi" value="${esc(S.q)}" placeholder="${t('ivcPh')}" autocomplete="off" enterkeyhint="search"><button type="submit">${t('search')}</button></form>
    <div class="tabs2"><button data-tab="PAID" class="${S.tab === 'PAID' ? 'on' : ''}">${t('paidTab')} (${wait.length})</button><button data-tab="OUT_READY" class="${S.tab === 'OUT_READY' ? 'on' : ''}">${t('readyTab')} (${ready.length})</button></div>
    <table class="tot2"><tr><th>${t('totalQty')}</th><th>${t('totalW')}</th></tr><tr><td><b>${qty(shown)}</b></td><td><b>${Math.round(kg(shown) * 100) / 100}</b></td></tr>
      <tr><td colspan="2"><form class="scan mv" id="scan"><input id="code" type="tel" maxlength="40" placeholder="${t('ivcPh')}" autocomplete="off" enterkeyhint="done"><button type="submit" class="reg" id="mvBtn">${t('moveB')}</button><button type="button" id="camBtn" aria-label="camera">◉</button></form></td></tr></table>
    ${shown.length ? `<ul class="ocards">${shown.map(x => `<li data-o="${x.id}" class="${S.cur === x.id ? 'sel' : ''}"><h3><span>${t('orderNo')} : <b class="num">${x.id}</b></span></h3>
      <table class="kv"><tr><th>${t('recvr')}</th><td>${esc((x.receiver || {}).nameKo || mem(x).name || '')}</td></tr><tr><th>${t('boxW')}</th><td>${x.boxes.length} / ${kg([x]).toFixed(2)} kg</td></tr><tr><th>${t('ivcPh')}</th><td class="mono">${esc(x.krTracking || '')}</td></tr></table>${overChip(x)}
      ${tr(PW.destText(x)) ? `<p class="ours">${esc(tr(PW.destText(x)))}</p>` : ''}
      ${S.cur === x.id && S.tab === 'PAID' ? `<div class="ivcin"><select id="kc">${PW.KR_CARRIERS.map(c => `<option value="${esc(c)}" ${c === x.krCarrier ? 'selected' : ''}>${esc(tr(c))}</option>`).join('')}</select><input id="kno" class="mono" placeholder="${t('ivcPh')}" value="" autocomplete="off"><button type="button" class="btn sm" id="kgo">${t('moveB')}</button><button type="button" class="btn sm sub" id="pickX">${t('cancel')}</button></div>` : ''}</li>`).join('')}</ul>` : `<p class="empty">No Data</p>`}`;
  const code = $('#code'); if (!S.cur) code.focus(); else if ($('#kno')) $('#kno').focus();
  const msg = (k, bad) => { beep(!bad); flash(t(k), bad); };
  const move = (o, no, carrier) => { const r = PW.scanOut(o.id, { krTracking: no, krCarrier: carrier || o.krCarrier, worker }); if (!r || r.ok === false) { beep(false); flash((r && r.why) || t('noOrder'), true); return false; } S.cur = null; beep(true); flash(`${o.id} ${t('movedOk')}`); vOut(); return true; };
  const onCode = raw => {
    const v = cleanScan(raw); if (!v) return msg('noIvcIn', true);
    const byIvc = inTab.find(x => x.krTracking && norm(x.krTracking) === norm(v));
    if (S.tab === 'OUT_READY') {   // 아름: 출고대기에서 스캔하면 결제완료로 되돌림(확인창)
      if (!byIvc) return msg('noIvc', true);
      if (!confirm(t('backConfirm'))) return;
      const r = PW.setStatus(byIvc.id, 'PAID', worker); if (r === false || (r && r.ok === false)) { beep(false); return flash((r && r.why) || t('noOrder'), true); }
      beep(true); flash(`${byIvc.id} ${t('backDone')}`); return vOut();
    }
    if (byIvc) return move(byIvc, v);
    /* 아래는 우리 것: 주문번호·중국 송장으로도 찾는다. 운송장이 이미 있으면 바로 이동, 없으면 그 카드에 운송장 넣는 칸을 연다 */
    const hit = PW.order(norm(v)) || (PW.findByTracking(v) || {}).order;
    if (!hit) return msg('noIvc', true);
    if (['OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID'].indexOf(hit.status) >= 0) { beep(false); return flash(`${hit.id} ${stN(hit.status)} — ${t('outAlready')}`, true); }
    if (hit.status === 'OUT_READY') return msg('noIvc', true);
    if (hit.status !== 'PAID') { beep(false); return flash(`${hit.id} ${stN(hit.status)} — ${t('notPaid')}`, true); }
    if (!inCenter(hit)) return msg('noIvc', true);
    S.q = ''; S.cur = hit.id; beep(true); vOut();   // 9차(s5): 아름처럼 박스에 붙인 국내 운송장을 스캔해야 출고대기로 — 주문번호만으로는 카드만 엶
  };
  $('#scan').onsubmit = e => { e.preventDefault(); takeScan(code, onCode); };
  scanInput(code, onCode); scanSink = v => { if ($('#kno')) { $('#kno').value = v; $('#kgo').click(); } else onCode(v); };
  $('#sq').onsubmit = e => { e.preventDefault(); S.q = $('#sqi').value.trim(); vOut(); };
  $('#camBtn').onclick = () => openCam(onCode);
  $$('[data-tab]').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; S.cur = null; vOut(); });
  $$('li[data-o]').forEach(li => li.onclick = e => { if (S.tab !== 'PAID' || S.cur === li.dataset.o || e.target.closest('.ivcin')) return; S.cur = li.dataset.o; beep(true); vOut(); });
  if ($('#pickX')) {
    $('#pickX').onclick = e => { e.stopPropagation(); S.cur = null; vOut(); };
    const goK = () => { const o = PW.order(S.cur), no = cleanScan($('#kno').value); $('#kno').value = ''; if (!no) return msg('noIvcIn', true); if (o.krTracking && norm(no) !== norm(o.krTracking)) { beep(false); return flash(o.id + ' — ' + t('noIvc'), true); } move(o, no, $('#kc').value); };   // 9차(s5): 붙인 운송장과 맞을 때만
    $('#kgo').onclick = goK; $('#kno').dataset.scan = '1'; $('#kno').onkeydown = e => { if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey && $('#kno').value.trim())) { e.preventDefault(); if (!$('#kno').value.trim() && Date.now() - lastScanAt < 1500) return; lastScanAt = Date.now(); goK(); } };
  }
}

/* ---------- 접수 라벨 (아름 LabelPrt) ---------- */
function labelPop(orderId) {
  const o = PW.order(orderId); if (!o) return; const m = mem(o), box = document.createElement('div');
  box.className = 'cam'; box.style.cssText = 'display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.6);z-index:50';
  box.innerHTML = `<div style="background:#fff;color:#111;width:300px;padding:16px;border-radius:10px"><div style="border:2px solid #111;padding:10px;line-height:1.5"><b style="font-size:20px">${esc(o.id)}</b><br>${esc(m.box)} ${esc(m.name)}<br>${t('recvr')}: ${esc((o.receiver || {}).nameKo || '')}<br>${mnN(o.methodId)} · ${esc(tr(PW.destText(o)) || '')}<br>${o.rack ? t('rackL') + ': ' + esc(o.rack) : ''}</div><div style="display:flex;gap:8px;margin-top:12px"><button class="btn" id="lbP">${t('print')}</button><button class="btn sub" id="lbX">${t('close')}</button></div></div>`;
  document.body.appendChild(box); $('#lbX', box).onclick = () => { box.remove(); const c = $('#code'); if (c) c.focus(); }; $('#lbP', box).onclick = () => window.print();
}

/* ---------- 랙 이동 ---------- */
const rackState = { cur: null };
function vRack() {
  const S = rackState, c = S.cur;
  $('#view').innerHTML = `
    <form class="scan" id="scan"><input id="code" placeholder="${t('outPh')}" autocomplete="off" enterkeyhint="done"><button type="button" id="camBtn">◉</button></form>
    ${c ? `<div class="res ok"><p class="big">${esc(c.label)}</p><p class="sub">${t('rackL')}: <b class="mono">${esc(c.rack) || '—'}</b></p>
      <div class="fields"><label class="wide">${t('rackL')}<select id="to">${rackOpts(c.rack, c.type === 'o' ? { orderId: c.id } : { nodataId: c.id })}</select></label></div><button class="btn" id="mv">${t('move')}</button></div>` : ''}
    <div class="card"><h2>${t('rackL')}</h2><ul class="list">${PW.db.racks.filter(r => !center || r.centerId === center).map(r => { const os = PW.db.orders.filter(o => o.rack === r.code && !['OUT_DONE', 'CANCEL', 'EXTRA_PAID'].includes(o.status)), nd = PW.db.nodata.filter(n => n.rack === r.code && n.state === 'OPEN'); return os.length + nd.length ? `<li><div class="row"><b>${esc(r.code)}</b><small>${esc(tr(r.kind))} · ${esc(tr(r.size))}</small></div><small>${[...os.map(o => esc(o.id) + ' ' + esc(mem(o).name)), ...nd.map(n => t('nodata') + ' ' + esc(n.tracking))].join(' / ')}</small></li>` : ''; }).join('')}</ul></div>`;
  const code = $('#code'); if (!c) code.focus();
  const onCode = raw => {
    const v = cleanScan(raw); if (!v) return; const o = PW.order(norm(v)) || (PW.findByTracking(v) || {}).order, n = !o && PW.db.nodata.find(x => norm(x.tracking) === norm(v) && x.state === 'OPEN');
    if (!o && !n) { beep(false); return flash(t('noOrder'), true); }
    const blk = o ? rackWhy(o.id) : ''; if (blk) { S.cur = null; beep(false); flash(blk, true); return vRack(); }   // 출고완료·신청취소 등 끝난 주문은 랙을 옮길 수 없음
    S.cur = o ? { type: 'o', id: o.id, label: o.id + ' ' + mem(o).name, rack: o.rack } : { type: 'n', id: n.id, label: t('nodata') + ' ' + n.tracking, rack: n.rack };
    beep(true); vRack();
  };
  $('#scan').onsubmit = e => { e.preventDefault(); takeScan(code, onCode); };
  scanInput(code, onCode); scanSink = onCode;
  $('#camBtn').onclick = () => openCam(onCode);
  if (c) $('#mv').onclick = () => {
    const to = $('#to').value;
    const target = c.type === 'o' ? { orderId: c.id } : { nodataId: c.id };
    const blk = c.type === 'o' ? rackWhy(c.id) : ''; if (blk) { beep(false); S.cur = null; flash(blk, true); return vRack(); }
    const r = to ? PW.moveRack(target, to, worker) : PW.clearRack(target, worker);
    if (!r || r.ok === false) { beep(false); return flash((r && r.why) || t('noOrder'), true); }
    beep(true); flash(`${t('moved')} → ${to || '—'}`); S.cur = null; vRack();
  };
}

/* ---------- 노데이터 ---------- */
function vNodata() {
  const list = PW.db.nodata.filter(n => n.state === 'OPEN' && ndIn(n));
  $('#view').innerHTML = list.length ? `<ul class="list">${list.map(n => `<li><div class="row"><b>${esc(n.tracking)}</b><small>${esc(n.at.slice(5))}</small></div><small>${n.weight ? n.weight + 'kg · ' : ''}${n.rack ? t('rackL') + ' ' + esc(n.rack) + ' · ' : ''}${esc(n.box || '')} ${esc(n.memo)}</small>${n.photos && n.photos.length ? `<div class="photos">${n.photos.map(x => `<img src="${x}" alt="">`).join('')}</div>` : ''}</li>`).join('')}</ul>` : `<p class="empty">${t('none')}</p>`;
}

/* ---------- 시작 ---------- */
(function () {
  const h = location.hash.slice(1).split('/');
  if (views[h[0]]) route = { name: h[0], arg: h[1] || null };
  history.replaceState(route, '', location.hash && views[h[0]] ? location.hash : '#in');
  draw();
})();
