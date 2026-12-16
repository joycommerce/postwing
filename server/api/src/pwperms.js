/* 권한 표(허용 목록) — 화면이 서버에서 부를 수 있는 PW.* 함수와, 화면이 직접 고친 자료(PW.save)를 받아 줄지 정하는 규칙
   원칙
   · 목록에 없는 함수는 거부(고객·관리자 모두)
   · 고객: 자기 회원·자기 주문·자기 신청 건만. 인자에 남의 회원 id·남의 주문 id 가 있으면 거부. 담당자(actor)는 언제나 '회원' 으로 바꿔 넣음
   · 돈을 만드는 함수(예치금 지급·입금 확인·청구·환불·포인트·쿠폰 발급)는 관리자 표에만 있음
   · 관리자: 그 함수가 속한 메뉴 권한(rolePerms, 대표는 전부)이 있어야 함 */
'use strict';

class Deny extends Error { constructor(why) { super(why); this.why = why; this.deny = true; } }

/* ---------------- 관리자: 메뉴 → 함수 ---------------- */
const ADMIN_MENU = {
  대행종합관리: ['createOrder', 'updateOrder', 'setStatus', 'setItemTracking', 'scanInbound', 'confirmInbound', 'matchNodata', 'assignNodata', 'discardNodata', 'finishNodata',
    'unmatchNodata', 'acceptNodataClaim', 'deleteNodata', 'autoMatchNodata', 'purgeNodata', 'addCharge', 'cancelCharge', 'cancelPay', 'markError', 'resolveError', 'archiveShipped',
    'pay', 'payMixed', 'startPack', 'scanOut', 'setReleaseDate', 'setKrTracking', 'setKrSubTrackings', 'setKrSubs', 'setCargoTrackings', 'addPhotos', 'setCod', 'shipOut',
    'mergeOrders', 'splitOrder', 'addChat', 'deleteChat', 'markChatsRead', 'setCenter', 'setItemState', 'setItemMemo', 'setItemField', 'addItem', 'copyItem', 'removeItem', 'updateItem',
    'setAddons', 'setSubTrackings', 'requestReturn', 'returnFromStock', 'setReturnInfo', 'setReturnTracking', 'completeReturn', 'refundReturn', 'customerResolveError', 'refundBuy',
    'requestStock', 'setStockProState', 'shipFromStock', 'cancelStockShip', 'adjustStock', 'updateStock', 'deleteStock', 'setDestInfo', 'setDestDoc', 'setItemBarcode', 'setReceiver',
    'setPcccResult', 'cancelBuyItem', 'buyToShip', 'requestMerge', 'cancelMerge', 'copyOrder', 'deleteOrder', 'setAdminMemo', 'setBoxCount', 'setAutoPay', 'setCustomsType', 'setDestWork',
    'requestPayNotice', 'freeRackIfEmpty', 'deleteScan', 'savePacking', 'markItemError', 'saveSender', 'setSenderAlways', 'delSender', 'addFavHs', 'delFavHs', 'stockBulkRegister',
    'useCoupon', 'unuseCoupon', 'usePoint', 'unusePoint', 'requestDeposit', 'cancelDeposit', 'confirmDeposit', 'answerInquiry', 'nextKrTracking', 'sendNote', 'orderNotice',
    // 자동구매(store.buyauto.js): 구매 작업 가져가기·결과 보고(일꾼 길 /api/buyer/* 도 같은 함수) · 다시 담기·수동 완료·작업 취소·설정
    'buyTake', 'buyWatchList', 'buyReport', 'buyRetry', 'buyManualDone', 'buyCancelJob', 'buyClearWarn', 'buyAutoScan', 'buyAutoSet'],
  회원관리: ['adjustDeposit', 'confirmDeposit', 'cancelDeposit', 'deleteDepositReq', 'requestDeposit', 'updateMember', 'leaveMember', 'restoreMember', 'finalLeaveMember', 'upgradeMember', 'addPoint',
    'sendNote', 'sendNoteToGroup', 'hideNotice', 'addBankIn', 'linkBankIn', 'setBankState', 'importBankTx', 'autoMatchBank', 'setBankAuto', 'setBizState', 'setBizDoc', 'completeRefund', 'rejectRefund', 'requestRefund', 'setTaxDone', 'setTaxDoc', 'setJoinApprove',
    'answerInquiry', 'issueCoupon', 'mkSetStudent', 'mkSetOpenAll', 'mkRetry', 'mkSkip', 'mkSetPccc', 'mkFollow'],   // mk*: 주문 자동처리(수강생 켜기·실패 건 다시 보내기 — store.market.js)
  쿠폰관리: ['issueCoupon', 'cancelCoupon', 'addCouponDef', 'toggleCouponDef', 'deleteCouponDef', 'issueCouponDef', 'registerCoupon'],
  SMS관리: ['sendNotice', 'sendSms', 'resendNotice', 'saveNotifyTpl', 'addNotifyTpl', 'removeNotifyTpl', 'saveSmsText', 'removeSmsText', 'addSmsPoint', 'saveNotifyApi', 'sendNote', 'sendNoteToGroup'],
  환경설정: ['rowSave', 'rowDelete', 'syncFx', 'saveGrade', 'deleteGrade', 'saveCenter', 'deleteCenter', 'sortCenters', 'saveRateRange', 'deleteRates', 'addBand', 'addBandsPaste',
    'toggleBand', 'deleteBand', 'applyAddonSet', 'applyRateSet', 'setMenu', 'setJoinApprove', 'scheduleSave', 'scheduleDelete', 'scheduleClose', 'mkSetOpenAll'],
  랙관리: ['rackLogAdd', 'rackBySize', 'setRack', 'moveRack', 'clearRack', 'assignRackAuto', 'addRacks', 'addRackMore', 'updateRackGroup', 'deleteRackGroup', 'resetRackGroup', 'freeRack', 'freeRackIfEmpty'],
  게시판관리: ['siteSave', 'siteDelete', 'siteSort', 'siteCopy', 'addComment', 'delComment', 'setPostState', 'setInquiryState', 'replyInquiry', 'delInquiryAnswer', 'deleteInquiry',
    'addInquiryComment', 'viewPost', 'viewInquiry', 'addInquiry', 'editInquiry'],   // 12/7 운영 QA: 관리자 1:1문의 글쓰기·고치기도 서버에서(회원 줄 통째 직접 저장이 다른 화면 변경과 부딪혀 409 로 사라지던 것)
  홈페이지관리: ['siteSave', 'siteDelete', 'siteSort', 'siteCopy', 'scheduleSave', 'scheduleDelete', 'scheduleClose'],
  미니몰: ['siteSave', 'siteDelete', 'siteSort', 'siteCopy', 'mallCatMove']
};
// 함수 → 이 함수를 부를 수 있는 메뉴들
const ADMIN_FN = Object.create(null);   // 9차(s2): valueOf 같은 물려받은 이름이 권한표로 보이지 않게
Object.keys(ADMIN_MENU).forEach(menu => ADMIN_MENU[menu].forEach(fn => { (ADMIN_FN[fn] = ADMIN_FN[fn] || []).push(menu); }));
// 돈을 만들거나 돌려주는 함수(고객 표에 절대 넣지 않음 — 시험이 이를 확인)
const MONEY_FNS = ['adjustDeposit', 'confirmDeposit', 'linkBankIn', 'addBankIn', 'importBankTx', 'autoMatchBank', 'completeRefund', 'addPoint', 'issueCoupon', 'issueCouponDef', 'addCharge', 'cancelPay', 'refundReturn', 'refundBuy'];

// 작업자(창고 모바일) 등급은 돈을 만들거나 되돌리는 함수를 못 부름 — 포장 화면의 배송비용 저장(addCharge)만 허용
const WORKER_MONEY_OK = ['addCharge'];
// 9차(s2): 결제 처리·청구 취소·쿠폰·포인트도 작업자는 못 함(돈 없이 결제완료를 만들 수 있음)
const WORKER_DENY = ['deleteDepositReq', 'pay', 'payMixed', 'cancelCharge', 'chargeReset', 'requestDeposit', 'rejectRefund', 'setBankState', 'setBankAuto', 'setBizState', 'cancelCoupon', 'applyCoupon', 'usePoint', 'unusePoint', 'refundBuyItem', 'cancelBuyItem', 'updateMember', 'adjustPoint'];
// 고치는 함수: 화면이 그 건을 받은 뒤 다른 화면이 먼저 바꿨으면 덮어쓰지 않고 거부(엔진 checkSeen)
const CONFLICT_FNS = {};
['updateOrder', 'setReceiver', 'setItemField', 'updateItem', 'setItemMemo', 'setAdminMemo', 'setDestInfo', 'setDestDoc', 'setCustomsType', 'setStatus', 'setCenter', 'setAddons',
  'setBoxCount', 'setCod', 'updateMember', 'setItemState', 'setKrTracking', 'setReturnInfo', 'setSubTrackings', 'removeItem', 'addItem', 'deleteOrder', 'cancelCharge', 'savePacking',
  'setItemTracking', 'setItemBarcode', 'setAutoPay', 'setDestWork', 'setReleaseDate'].forEach(f => { CONFLICT_FNS[f] = 1; });

function adminCan(perms, fn, role) {
  const menus = Object.prototype.hasOwnProperty.call(ADMIN_FN, fn) ? ADMIN_FN[fn] : null;
  if (!menus || !Array.isArray(menus)) return { ok: false, why: '서버에서 부를 수 없는 기능입니다 (' + fn + ')' };
  if (role === '작업자' && (MONEY_FNS.includes(fn) || WORKER_DENY.includes(fn)) && !WORKER_MONEY_OK.includes(fn)) return { ok: false, why: '작업자 계정은 돈을 넣거나 돌려주는 일을 할 수 없습니다 (' + fn + ')' };
  if (perms[0] === '*' || menus.some(m => perms.includes(m))) return { ok: true };
  return { ok: false, why: '이 일을 할 메뉴 권한이 없습니다 (' + menus.join('·') + ')' };
}

/* ---------------- 고객: 함수별 인자 규칙 ----------------
   own: 주문 id 자리(그 주문이 내 것이어야 함) · me: 회원 id 자리(나로 바꿔 넣음) · actor: 담당자 자리('회원'으로) · fix(args, c): 그 밖의 검사·정리 */
const ORDER_PATCH_OK = ['items', 'centerId', 'methodId', 'centerMemo', 'addons', 'autoPay', 'dest', 'receiver', 'taxInvoice', 'customs', 'buyQuote', 'memo', 'type', 'customsType', 'boxCount', 'senderId'];
const ITEM_FIELD_OK = ['shopOrderNo', 'tracking', 'carrier', 'shop', 'name', 'nameEn', 'category', 'hs', 'qty', 'price', 'color', 'size', 'url', 'img', 'option', 'memo', 'customsId', 'barcode', 'proNo'];
const ITEM_DENY = ['state', 'rack', 'arrived', 'arrivedAt', 'weight', 'photos', 'err', 'errKind', 'errAt', 'inQty', 'scan', 'scanAt', 'discard', 'stockTaken', 'log', 'buyStep'];   // buyStep: 자동구매 진행(서버만 씀)
const MEMBER_PATCH_OK = ['name', 'nameEn', 'phone', 'email', 'zip', 'addr', 'pccc', 'bizNo', 'manager', 'managerPhone', 'ceo', 'bizName', 'bizType', 'bizItem', 'bizNameEn', 'bizAddrEn',
  'taxEmail', 'bizFile', 'smsOk', 'kakaoOk', 'emailOk', 'shops', 'regPros', 'addrBook', 'senders', 'favHs', 'cart'];
const POST_BOARDS = ['review', 'suggest', 'qna'];

/* 12/16 보안 점검: 상품 줄에 고객이 못 넣는 칸(서버·센터만 쓰는 칸) — shared/store.order.js LOCKED 와 맞춤 */
const ITEM_SERVER = ITEM_DENY.concat(['centerAt', 'partQty', 'barcodeData', 'barcodeAt', 'cancelQty', 'canceledAt', 'inWeight', 'cod', 'prevProNo', 'arrivedSubs', 'subWeight', 'subCod', 'returnOrderId', 'srcOrderId',
  'nodataId', 'ndTrk', 'ndNew', 'stockShort', 'splitFrom', 'errReason', 'errMemo', 'errPhotos', 'errResolved', 'adminMemo']);
const FILE_DATA = /^(data:(image\/(png|jpe?g|gif|webp)|application\/pdf);base64,[A-Za-z0-9+\/=]+|(https:\/\/api\.postwing\.co\.kr|http:\/\/localhost:\d+)?\/api\/files\/f[0-9a-f]{32})$/;
/* 수량·단가: 숫자(또는 숫자 글)만, 0~10억, 수량은 정수. proNo(상품번호)는 숫자만 — 글자를 넣어 관리자 화면에 그려지게 하지 못하게 */
function checkItem(it, strict) {
  if (!it || typeof it !== 'object' || Array.isArray(it)) throw new Deny('상품 줄의 꼴이 맞지 않습니다');
  ['qty', 'price'].forEach(k => {
    const v = it[k]; if (v == null || v === '') return;
    const okType = typeof v === 'number' || (typeof v === 'string' && /^\d+(\.\d+)?$/.test(v.trim())), x = okType ? Number(v) : NaN;   // true·배열·공백 같은 값이 숫자로 통하지 않게(GPT 교차검증)
    if (!(Number.isFinite(x) && x >= 0 && x <= 1e9)) throw new Deny(k === 'qty' ? '수량은 0 이상의 숫자로 적어 주십시오' : '단가는 0 이상의 숫자로 적어 주십시오');
    if (k === 'qty' && !Number.isInteger(x)) throw new Deny('수량은 정수로 적어 주십시오(소수는 쓸 수 없습니다)');
  });
  Object.keys(it).forEach(k => { if (k.charAt(0) === '_') delete it[k]; });   // _kept 같은 안쪽 표식을 고객이 넣지 못하게(GPT 교차검증)
  if (it.proNo != null && !((typeof it.proNo === 'number' || typeof it.proNo === 'string') && /^\d{1,15}$/.test(String(it.proNo)))) { if (strict) throw new Deny('상품번호 꼴이 맞지 않습니다'); delete it.proNo; }
  Object.keys(it).forEach(k => { const v = it[k]; if (typeof v === 'string' && v.length > 5000 && k !== 'img' && !ITEM_SERVER.includes(k)) throw new Deny('상품 칸의 글이 너무 깁니다 (' + k + ')'); });
}
function checkFile(f) {
  if (f == null || typeof f === 'string') return;   // 지움 · 파일 이름만
  if (typeof f !== 'object' || Array.isArray(f)) throw new Deny('파일 꼴이 맞지 않습니다');
  if (f.data != null && f.data !== '' && !(typeof f.data === 'string' && FILE_DATA.test(f.data))) throw new Deny('파일은 사진(jpg·png·gif·webp) 또는 PDF 만 올릴 수 있습니다');
}
const ARR_KEYS = ['shops', 'regPros', 'addrBook', 'senders', 'favHs', 'cart'];
function keysOnly(obj, ok, what) {
  const bad = Object.keys(obj || {}).filter(k => !ok.includes(k));
  if (bad.length) throw new Deny(what + ' 에서 바꿀 수 없는 칸입니다: ' + bad.join(', '));
}
function pick(obj, keys) { const o = {}; keys.forEach(k => { if (obj && obj[k] !== undefined) o[k] = obj[k]; }); return o; }

const CUSTOMER = {
  createOrder: { fix(a, c) {
    /* 12/16 밤샘 시험 T094: 꼴이 틀린 신청(items 가 글자 → 500, 수량·단가 음수 접수, receiver 배열)을 400 안내로 막음 */
    if (a[0] != null && (typeof a[0] !== 'object' || Array.isArray(a[0]))) throw new Deny('신청 내용의 꼴이 맞지 않습니다');
    a[0] = a[0] || {};
    if (a[0].items != null && !Array.isArray(a[0].items)) throw new Deny('상품 목록의 꼴이 맞지 않습니다');
    if ((a[0].items || []).length > 500) throw new Deny('상품 줄이 너무 많습니다(한 신청서에 500줄까지)');
    if (a[0].receiver != null && (typeof a[0].receiver !== 'object' || Array.isArray(a[0].receiver))) throw new Deny('받는 사람 정보의 꼴이 맞지 않습니다');
    (a[0].items || []).forEach(it => checkItem(it, false));
    a[0] = Object.assign({}, a[0], { memberId: c.me, actor: '회원' }); if (Array.isArray(a[0].items)) a[0].items = a[0].items.map(it => { const x = Object.assign({}, it); ITEM_SERVER.concat(['proNo']).forEach(k => { delete x[k]; }); return x; });   // 9차(s2): 입고 칸·담당자는 고객이 못 넣음
    if (a[0].type && !['delivery', 'buy', 'stock', 'return'].includes(a[0].type)) throw new Deny('신청 종류가 맞지 않습니다');
    // 12/7: 이미 다른 주문에 있는 트래킹번호로는 새 신청서를 받지 않음(화면 검사를 건너뛴 요청도) — 문구는 신청서 화면(orderform.js)과 같게, 남의 주문번호는 보이지 않음
    if (a[0].type !== 'return' && Array.isArray(a[0].items) && c.findTrk) a[0].items.forEach(it => {
      const hit = it && it.tracking ? c.findTrk(it.tracking) : null; if (!hit) return;
      throw new Deny(hit.order.type === 'stock' ? '재고 트래킹번호입니다. 재고불러오기를 통하여 신청하십시오.' : hit.order.memberId === c.me ? '이미 등록된 트래킹번호는 등록할 수 없습니다. (' + hit.order.id + ')' : '다른 주문 건에서 입고된 트래킹번호입니다. 문제 시 1:1문의로 연락 주십시오.');
    }); } },
  updateOrder: { own: [0], actor: 2, fix(a) { keysOnly(a[1], ORDER_PATCH_OK, '주문');
    if (a[1] && a[1].items !== undefined) { if (!Array.isArray(a[1].items) || a[1].items.length > 500) throw new Deny('상품 목록의 꼴이 맞지 않습니다'); a[1].items.forEach(it => checkItem(it, true)); }   // 12/16 보안: 상품 줄 안쪽도 신청 때와 같은 검사(잠긴 칸은 store.order memberPatchGuard 가 서버 값으로 되돌림)
    if (a[1] && a[1].receiver != null && (typeof a[1].receiver !== 'object' || Array.isArray(a[1].receiver))) throw new Deny('받는 사람 정보의 꼴이 맞지 않습니다'); } },
  setStatus: { own: [0], actor: 2, fix(a) { if (!['REQ', 'CANCEL'].includes(a[1])) throw new Deny('고객은 접수신청·신청취소만 할 수 있습니다'); a.length = 3; } },
  deleteOrder: { own: [0], actor: 1 },
  setItemTracking: { own: [0], actor: 3 },
  setItemField: { own: [0], actor: 4, fix(a) { if (!ITEM_FIELD_OK.includes(a[2]) || a[2] === 'proNo') throw new Deny('바꿀 수 없는 상품 칸입니다: ' + a[2]); if (a[3] != null && typeof a[3] === 'object') throw new Deny('값의 꼴이 맞지 않습니다'); } },
  addItem: { own: [0], actor: 2, fix(a) { checkItem(a[1], false); ITEM_SERVER.concat(['proNo']).forEach(k => { delete a[1][k]; }); } },
  copyItem: { own: [0], actor: 2 },
  removeItem: { own: [0], actor: 2 },
  updateItem: { own: [0], actor: 3, fix(a) { if (a[2] != null) checkItem(a[2], false); if (a[2]) ITEM_SERVER.filter(k => !ITEM_DENY.includes(k)).forEach(k => { delete a[2][k]; }); const bad = Object.keys(a[2] || {}).filter(k => ITEM_DENY.includes(k)); if (bad.length) throw new Deny('바꿀 수 없는 상품 칸입니다: ' + bad.join(', ')); } },
  setAddons: { own: [0], actor: 2 },
  setCenter: { own: [0], actor: 3 },
  setSubTrackings: { own: [0], actor: 3 },
  setDestInfo: { own: [0], actor: 2 },
  setDestDoc: { own: [0], actor: 3, fix(a) { checkFile(a[2]); } },
  setItemBarcode: { own: [0], actor: 3, fix(a) { if (a[2] != null && (typeof a[2] !== 'object' || Array.isArray(a[2]))) throw new Deny('바코드 정보의 꼴이 맞지 않습니다'); if (a[2]) { checkFile(a[2].file); if (a[2].barcode != null && typeof a[2].barcode === 'object') throw new Deny('바코드 번호의 꼴이 맞지 않습니다'); } } },
  setAutoPay: { own: [0], actor: 2 },
  setReturnInfo: { own: [0], actor: 2 },
  requestReturn: { own: [0], actor: 3 },
  customerResolveError: { own: [0] },
  requestStock: { fix(a, c) { a[0] = Object.assign({}, a[0], { memberId: c.me }); } },
  shipFromStock: { own: [0], actor: 3 },
  cancelStockShip: { own: [0], actor: 1 },
  requestMerge: { me: [1], fix(a, c) { (a[0] || []).forEach(id => c.ownOrder(id)); } },
  cancelMerge: { fix(a, c) { (a[0] || []).forEach(id => c.ownOrder(id)); } },
  addChat: { own: [0], fix(a) { a[1] = 'member'; } },
  markChatsRead: { own: [0] },
  // 결제: 예치금만(카드는 PG 계약 전, 무통장은 입금 신청 → 관리자 확인). 담당자 '입금 확인' 같은 안쪽 길을 못 쓰게 칸을 골라 다시 만듦
  pay: { own: [0], fix(a) { const p = pick(a[1], ['chargeId', 'chargeIds']); if (a[1] && a[1].method && a[1].method !== 'deposit') throw new Deny('고객 결제는 예치금으로만 할 수 있습니다(무통장은 입금 신청, 카드는 준비 중)'); a[1] = Object.assign(p, { method: 'deposit', actor: '회원' }); } },
  payMixed: { own: [0], fix(a) { if (a[2] && a[2].rest === 'card') throw new Deny('카드 결제는 아직 준비 중입니다'); a[2] = Object.assign(pick(a[2], ['deposit', 'depositor', 'payDate', 'bankId']), { actor: '회원' }); if (a[2].deposit !== undefined && !(Number.isInteger(+a[2].deposit) && +a[2].deposit >= 0)) throw new Deny('사용할 예치금은 0 이상 정수로 적어 주십시오'); } },   // 9차(s8)
  requestDeposit: { me: [0], fix(a, c) { if (a[3] != null && !Array.isArray(a[3])) throw new Deny('주문 목록의 꼴이 맞지 않습니다'); if (a[2] != null && (typeof a[2] !== 'string' || a[2].trim().length > 20)) throw new Deny('입금자명은 20자까지 적어 주십시오'); if (typeof a[2] === 'string') a[2] = a[2].trim();   // 12/16 보안: 여러 이름을 이어 붙여 남의 입금에 맞추지 못하게
    (a[3] || []).forEach(id => c.ownOrder(id)); if (!(Number.isInteger(+a[1]) && +a[1] >= 1 && +a[1] <= 100000000)) throw new Deny('입금 금액은 1원~1억 원의 정수로 적어 주십시오'); } },   // 9차(s2)
  cancelDeposit: { actor: 1, fix(a, c) { c.ownRow('depositReqs', a[0]); } },
  useCoupon: { me: [0], own: [2] },
  unuseCoupon: { own: [0] },
  usePoint: { me: [0], own: [1], actor: 4 },
  unusePoint: { own: [0], actor: 2 },
  registerCoupon: { me: [0] },
  updateMember: { me: [0], actor: 2, fix(a) { if (a[1] != null && (typeof a[1] !== 'object' || Array.isArray(a[1]))) throw new Deny('회원정보의 꼴이 맞지 않습니다'); keysOnly(a[1], MEMBER_PATCH_OK, '회원정보');
    Object.keys(a[1] || {}).forEach(k => { const v = a[1][k]; if (ARR_KEYS.includes(k)) { if (!Array.isArray(v) || v.length > 2000) throw new Deny('회원정보 칸의 꼴이 맞지 않습니다 (' + k + ')'); } else if (v != null && typeof v === 'object') throw new Deny('회원정보 칸의 꼴이 맞지 않습니다 (' + k + ')'); }); } },
  setBizDoc: { me: [0], actor: 2, fix(a) { a[1] = pick(a[1], ['name', 'type', 'data']); if (!(typeof a[1].data === 'string' && FILE_DATA.test(a[1].data))) throw new Deny('사업자등록증은 사진(jpg·png·gif·webp) 또는 PDF 만 올릴 수 있습니다'); const t = /^data:([^;,]+)/.exec(a[1].data); if (t) a[1].type = t[1].toLowerCase(); } },   // 12/16 보안: 형식은 고객이 적은 type 이 아니라 파일 머리에서   // 사업자등록증 올리기(확인 대기로) — 등록·미등록 처리(setBizState)는 관리자만
  withdraw: { me: [0] },
  requestRefund: { me: [0], fix(a) { if (!(Number.isInteger(+a[1]) && +a[1] >= 1)) throw new Deny('환불 금액은 1원 이상 정수로 적어 주십시오'); } },   // 9차(s2)
  hideNotice: { fix(a, c) { c.ownRow('notices', a[0]); } },
  addInquiry: { me: [0] },
  editInquiry: { me: [0] },
  addInquiryComment: { me: [0] },
  viewInquiry: { me: [0] },
  siteSave: { fix(a, c) {
    if (a[0] !== 'posts') throw new Deny('고객은 게시글만 쓸 수 있습니다');
    const r = Object.assign({}, a[1]);
    if (!POST_BOARDS.includes(r.board)) throw new Deny('이 게시판에는 쓸 수 없습니다');
    if (r.id) { const p = (c.db.posts || []).filter(x => x.id === r.id)[0]; if (!p || p.authorId !== c.me) throw new Deny('내 글만 고칠 수 있습니다'); }
    ['state', 'answer', 'answers', 'notice', 'top', 'views', 'comments'].forEach(k => delete r[k]);
    r.authorId = c.me; r.author = c.member.name; a[1] = r;
  } },
  siteDelete: { fix(a, c) { if (a[0] !== 'posts') throw new Deny('고객은 게시글만 지울 수 있습니다'); const p = (c.db.posts || []).filter(x => x.id === a[1])[0]; if (!p || p.authorId !== c.me) throw new Deny('내 글만 지울 수 있습니다'); } },
  viewPost: {},
  /* 주문 자동처리(store.market.js): 수강생(관리자가 켬) 또는 「모든 셀러에게 열기」일 때만. 자기 매칭표·자기 수집 주문만(me + 행 주인 검사).
     주문 넣기(mkImport)·발송처리 꺼내기·결과(mkTakeDue·mkShipResult)는 서버만 — 고객·관리자 표 어디에도 없음 */
  mkSaveMap: { me: [0], fix(a, c) { mkGate(c); } },
  mkDelMap: { me: [0], fix(a, c) { mkGate(c); } },
  mkSetPccc: { me: [0], actor: 3, fix(a, c) { mkGate(c); a[2] = pick(a[2], ['nameKo', 'pccc', 'confirm']); } },
  mkSkip: { me: [0], actor: 3, fix(a, c) { mkGate(c); } },
  mkRetry: { me: [0], actor: 2, fix(a, c) { mkGate(c); } },
  mkSetConf: { me: [0], actor: 2, fix(a, c) { mkGate(c); a[1] = pick(a[1], ['auto', 'centerId', 'methodId', 'autoPay', 'feeRate']); } }
};
function mkGate(c) { if (!(c.member && c.member.student === true) && !(c.db.settings && c.db.settings.mkOpenAll)) throw new Deny('주문 자동처리는 수강생·허용 회원만 쓸 수 있습니다'); }
const GUEST = { viewPost: {} };
MONEY_FNS.forEach(f => { if (CUSTOMER[f]) throw new Error('돈을 만드는 함수가 고객 표에 있음: ' + f); });

/* 고객 인자 검사: 표 규칙 → 남은 인자 전체에서 남의 회원·주문·신청 id 찾기 */
function checkCustomer(fn, args, c) {
  const spec = Object.prototype.hasOwnProperty.call(CUSTOMER, fn) ? CUSTOMER[fn] : null;
  if (!spec || typeof spec !== 'object') throw new Deny('고객 화면에서 부를 수 없는 기능입니다 (' + fn + ')');
  /* 12/16 보안: __proto__ 같은 키로 검사 뒤에 값이 나타나게 하는 길 막음 */
  (function bad(v, d) { if (v == null || typeof v !== 'object' || d > 40) return; Object.keys(v).forEach(k => { if (k === '__proto__' || k === 'constructor' || k === 'prototype') throw new Deny('자료 꼴이 맞지 않습니다'); bad(v[k], d + 1); }); })(args, 0);
  (spec.me || []).forEach(i => { if (args[i] !== undefined && args[i] !== c.me) throw new Deny('다른 회원의 자료는 다룰 수 없습니다'); args[i] = c.me; });
  (spec.own || []).forEach(i => c.ownOrder(args[i]));
  if (spec.actor !== undefined) { while (args.length < spec.actor) args.push(undefined); args[spec.actor] = '회원'; }
  if (spec.fix) spec.fix(args, c);
  // 남은 글자 인자 어디에든 남의 id 가 섞여 있으면 거부(깊이 4까지)
  const seen = new Set();
  (function scan(v, d) {
    if (v == null) return;
    if (d > 8) throw new Deny('자료 꼴이 너무 깊습니다');   // 9차(s2): 깊이 제한을 넘는 인자는 거부(남의 id 숨기기 막음)
    if (typeof v === 'string') { const o = c.owner(v); if (o && o !== c.me) throw new Deny('다른 회원의 자료는 다룰 수 없습니다'); return; }
    if (typeof v !== 'object' || seen.has(v)) return; seen.add(v);
    (Array.isArray(v) ? v : Object.values(v)).forEach(x => scan(x, d + 1));
  })(args, 0);
  return args;
}

/* ---------------- 화면이 직접 고친 자료(PW.save) ----------------
   고객: 내 회원(아래 칸만) · 내 알림(읽음) · 내 주문(받을 곳 같은 칸) · 노데이터 "내 화물입니다" 신청 · 예치금 환불 신청 새 줄
   관리자: 돈 자리(장부·결제·포인트·입금·신청·환불, 회원 잔액·포인트·쿠폰, 주문 청구)와 관리자 계정은 함수로만 */
const MEMBER_SELF_SAVE = MEMBER_PATCH_OK.concat(['inquiries']);
const MONEY_COLLS = ['ledger', 'payments', 'points', 'bankIn', 'depositReqs', 'refundReqs'];
function changedKeys(a, b) {
  const ks = new Set(Object.keys(a || {}).concat(Object.keys(b || {})));
  return [...ks].filter(k => JSON.stringify((a || {})[k]) !== JSON.stringify((b || {})[k]));
}
/* 9차: 관리자 직접 저장 — 자료 묶음마다 고칠 수 있는 메뉴(하나라도 있으면) */
const SAVE_MENU = {
  orders: ['대행종합관리', '랙관리'], packages: ['대행종합관리'], nodata: ['대행종합관리'], chats: ['대행종합관리', '게시판관리'], merged: ['대행종합관리'], stockUses: ['대행종합관리'],
  deleted: ['대행종합관리', '회원관리'], ivcBands: ['대행종합관리', '환경설정'], ivcLog: ['대행종합관리'], ivcMiss: ['대행종합관리'],
  racks: ['랙관리', '대행종합관리'], rackLog: ['랙관리', '대행종합관리'],
  members: ['회원관리', '대행종합관리'], notices: ['회원관리', 'SMS관리', '대행종합관리'], noteTpls: ['회원관리', 'SMS관리'], taxDocs: ['회원관리'],
  smsTexts: ['SMS관리'], smsPoints: ['SMS관리'], coupons: ['쿠폰관리', '회원관리'],
  boards: ['게시판관리'], posts: ['게시판관리', '대행종합관리', '홈페이지관리'], reviews: ['게시판관리', '홈페이지관리'],
  banners: ['홈페이지관리'], recoms: ['홈페이지관리'], shopCats: ['홈페이지관리'], shopSites: ['홈페이지관리'], events: ['홈페이지관리'], popups: ['홈페이지관리'], pages: ['홈페이지관리'],
  mallCats: ['미니몰'], mall: ['미니몰'], mkOrders: ['회원관리'], mkMaps: ['회원관리'],
  buyJobs: ['대행종합관리']   // 자동구매 작업(store.buyauto.js) — 화면은 함수로만 고치지만 직접 저장 규칙도 같은 메뉴로
};
/* 12/7 운영 QA: 홈페이지·게시판·미니몰 공용 함수(siteSave 등)는 메뉴 하나만 있으면 다른 묶음(배너·페이지·상품)까지 고칠 수 있었음
   → 인자의 자료 묶음마다 직접 저장과 같은 메뉴(SAVE_MENU)가 있어야 함. 발송 연동(대행사·주소·토큰·발신번호)은 직접 저장 규칙과 같게 환경설정만 */
const COLL_FNS = ['siteSave', 'siteDelete', 'siteSort', 'siteCopy'];
const NOTIFY_API_KEYS = ['provider', 'endpoint', 'token', 'sender', 'fallbackSms', 'siteUrl'];
function adminArgsCan(perms, fn, args) {
  perms = perms || []; args = Array.isArray(args) ? args : [];
  if (perms[0] === '*') return { ok: true };
  if (COLL_FNS.includes(fn)) {
    const coll = String(args[0] || ''), need = (Object.prototype.hasOwnProperty.call(SAVE_MENU, coll) && SAVE_MENU[coll]) || ['환경설정'];
    if (!need.some(m => perms.includes(m))) return { ok: false, why: '이 자료(' + coll + ')를 고칠 메뉴 권한이 없습니다 (' + need.join('·') + ')' };
  }
  if (fn === 'saveNotifyApi' && args[0] && typeof args[0] === 'object' && NOTIFY_API_KEYS.some(k => args[0][k] !== undefined) && !perms.includes('환경설정'))
    return { ok: false, why: '발송 연동(대행사·주소·발신번호)은 환경설정 권한이 있어야 바꿀 수 있습니다' };
  return { ok: true };
}
function checkSaveRow(who, coll, cur, next, c) {
  if (who.kind === 'admin') {
    if (MONEY_COLLS.includes(coll)) throw new Deny('돈 기록(' + coll + ')은 화면에서 바로 고칠 수 없습니다 — 서버 함수로만');
    if (coll === 'admins') throw new Deny('관리자 계정은 서버 계정 관리(create-admin)로만 바꿉니다');
    const ks = changedKeys(cur, next);
    if (coll === 'members' && ks.some(k => ['balance', 'point', 'coupons', 'loginId', 'box'].includes(k))) throw new Deny('회원 잔액·포인트·쿠폰·아이디·사서함은 화면에서 바로 고칠 수 없습니다');
    if (coll === 'orders' && ks.includes('charges')) throw new Deny('청구(비용) 건은 화면에서 바로 고칠 수 없습니다 — 배송비용 청구·취소 기능으로');
    if (coll === 'orders' && ks.some(k => ['status', 'memberId'].includes(k))) throw new Deny('주문 상태·회원은 화면에서 바로 고칠 수 없습니다 — 상태 변경 기능으로');   // 9차(GPT)
    const need = SAVE_MENU[coll] || ['환경설정'], perms = who.perms || [];   // 9차(GPT): 직접 저장도 메뉴 권한으로
    if (perms[0] !== '*' && !need.some(mn => perms.includes(mn))) throw new Deny('이 자료(' + coll + ')를 고칠 메뉴 권한이 없습니다 (' + need.join('·') + ')');
    return;
  }
  if (who.kind !== 'member') throw new Deny('로그인이 필요합니다');
  const me = c.me, ks = changedKeys(cur, next);
  if (coll === 'members') {
    if (!cur || cur.id !== me || !next) throw new Deny('다른 회원의 자료는 다룰 수 없습니다');
    const bad = ks.filter(k => !MEMBER_SELF_SAVE.includes(k)); if (bad.length) throw new Deny('회원정보에서 바꿀 수 없는 칸입니다: ' + bad.join(', '));
    if (ks.includes('inquiries')) {   // 9차(s2): 문의의 관리자 답변·처리 상태 칸은 고객이 못 씀
      const was = new Map(((cur && cur.inquiries) || []).map(q => [q && q.id, q]));
      ((next && next.inquiries) || []).forEach(q => { const p = was.get(q && q.id) || {};
        ['answer', 'answers', 'answeredAt', 'answerBy', 'state'].forEach(k => { if (JSON.stringify(q && q[k]) !== JSON.stringify(p[k]) && !(p[k] === undefined && (q[k] === undefined || q[k] === '' || (k === 'answers' && Array.isArray(q[k]) && !q[k].length)))) throw new Deny('문의의 답변·처리 상태는 고칠 수 없습니다'); }); });
    }
    return;
  }
  if (coll === 'notices') { if (!cur || cur.memberId !== me || !next) throw new Deny('내 알림만 고칠 수 있습니다'); const bad = ks.filter(k => !['read', 'readAt', 'hidden'].includes(k)); if (bad.length) throw new Deny('알림에서 바꿀 수 없는 칸입니다: ' + bad.join(', ')); return; }
  if (coll === 'orders') { if (!cur || cur.memberId !== me || !next) throw new Deny('내 주문만 고칠 수 있습니다'); const bad = ks.filter(k => !['dest', 'customs', 'buyQuote', 'centerMemo', 'taxInvoice', 'senderId'].includes(k));
    if (ks.includes('senderId') && next.senderId) {   // 8차: 운송장 발송자 — 내 발송자만, 출고 뒤에는 못 바꿈
      if (!((c.member && c.member.senders) || []).some(x => x.id === next.senderId)) throw new Deny('발송자 정보를 찾지 못했습니다');
      if (['OUT_DONE', 'CANCEL', 'RET_DONE', 'REFUND_DONE', 'EXTRA_PAID'].includes(cur.status)) throw new Deny('출고된 주문은 발송자를 바꿀 수 없습니다');
    } if (bad.length) throw new Deny('주문에서 바꿀 수 없는 칸입니다: ' + bad.join(', ')); return; }
  if (coll === 'nodata') {
    if (!cur || cur.claim || !next || ks.join() !== 'claim') throw new Deny('노데이터는 "내 화물입니다" 신청만 할 수 있습니다');
    const cl = next.claim || {}; if (cl.memberId !== me) throw new Deny('다른 회원 이름으로 신청할 수 없습니다'); if (cl.orderId) c.ownOrder(cl.orderId);
    next.claim = { memberId: me, orderId: cl.orderId || '', at: c.now() }; return;
  }
  if (coll === 'refundReqs') throw new Deny('예치금 환불은 환불 신청 기능으로만 할 수 있습니다');   // 9차(GPT): 직접 만들면 잔액 차감(HOLD)이 빠짐 — PW.requestRefund 로만
  throw new Deny('이 자료(' + coll + ')는 고객 화면에서 고칠 수 없습니다');
}
/* 설정 직접 저장: 관리자만. 등급별 메뉴 권한(rolePerms)은 대표만, 발송 연동·가입 승인제·메뉴 끄기는 대표·환경설정 권한만(권한을 스스로 넓히지 못하게) */
const SETTING_GUARD = { rolePerms: 'boss', notifyApi: '환경설정', joinApprove: '환경설정', menuOff: '환경설정', workers: '환경설정', workerIds: '환경설정' };
const SETTING_MENU = { notifyTpl: ['SMS관리', '환경설정'], lmsFrom: ['SMS관리', '환경설정'], notifyCost: ['SMS관리', '환경설정'], smsPoint: ['SMS관리', '환경설정'], _statusOn: ['SMS관리', '환경설정'],
  tax: ['회원관리', '환경설정'], _rackCenters: ['랙관리', '환경설정'], _rackStock: ['랙관리', '환경설정'], schedule: ['환경설정', '홈페이지관리'] };
function checkSaveKv(who, k, before, after) {
  if (who.kind !== 'admin') throw new Deny('설정은 관리자만 바꿀 수 있습니다');
  if (k === 'admins') throw new Deny('관리자 계정은 서버 계정 관리로만 바꿉니다');
  if (k === 'seq') {   // 9차(s2): 번호표는 늘리기만(되돌리면 주문·사서함 번호가 겹침)
    const bf = before || {}, af = after || {};
    Object.keys(bf).forEach(x => { if (!(+af[x] >= +bf[x])) throw new Deny('번호표(' + x + ')는 되돌릴 수 없습니다'); });
    return;
  }
  if (k !== 'settings') return;
  const all = (who.perms || [])[0] === '*', perms = who.perms || [];
  changedKeys(before || {}, after || {}).forEach(sk => {
    // 9차(s2): 설정은 칸마다 고칠 메뉴가 있음 — 기본은 환경설정(입금 계좌·요율·환율·회사 정보 등)
    const need = SETTING_MENU[sk] || ['환경설정'];
    if (!all && !need.some(m => perms.includes(m))) throw new Deny('이 설정(' + sk + ')을 바꿀 메뉴 권한이 없습니다 (' + need.join('·') + ')');
    const g = SETTING_GUARD[sk]; if (!g) return;
    if (g === 'boss' && who.role !== '대표') throw new Deny('등급별 메뉴 권한은 대표 계정만 바꿀 수 있습니다');
    if (g !== 'boss' && !all && !(who.perms || []).includes(g)) throw new Deny('이 설정(' + sk + ')을 바꿀 메뉴 권한이 없습니다 (' + g + ')');
  });
}

module.exports = { CONFLICT_FNS, WORKER_MONEY_OK, changedKeys, Deny, ADMIN_MENU, ADMIN_FN, MONEY_FNS, CUSTOMER, GUEST, adminCan, adminArgsCan, checkCustomer, checkSaveRow, checkSaveKv };
