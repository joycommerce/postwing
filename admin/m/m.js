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
Object.assign(L.ko, { cancel: '선택 취소', cost: '배송비용', goodsAmt: '상품금액', itemsTotal: '상품 총 수량', trkCnt: '트래킹 수', trkShort: '트래킹번호를 8자 이상 입력하십시오', saveAsk: '배송비용을 저장하시겠습니까?', center: '센터', all: '전체', search: '검색', orderNo: '주문번호', del: '빼기', delScan: '삭제', delAsk: '이 입고 기록을 지웁니다. 계속할까요?', delOnly: '주문에 연결된 입고는 관리자 화면에서 취소하십시오', label: '접수라벨', qty: '수량', from: '시작일', to: '종료일', trk: '트래킹번호',
  deposit: '예치금', memoL: '관리자 메모', memoPh: '메모입력', memoReg: '관리자 메모 등록', memoSaved: '메모를 등록했습니다', addonL: '부가서비스', each: '개', boxCnt: '박스 수', cjFee: 'CJ할증료(₩)', overMax: '요율표 끝 무게를 넘었습니다', paidTab: '결제완료', readyTab: '출고대기', ivcSearch: '운송장번호 검색', totalQty: '총 수량', totalW: '총 무게', noIvc: '현재 주문상태에서는 없는 운송장번호입니다', backConfirm: '출고대기에서 출고스캔을 하게 되면 결제완료로 다시 이동됩니다. 그래도 하시겠습니까?', backDone: '결제완료로 되돌렸습니다', rackFail: '랙 지정 못 함', print: '인쇄', close: '닫기', recvr: '수취인' });
Object.assign(L.zh, { cancel: '取消选择', cost: '运费', goodsAmt: '商品金额', itemsTotal: '商品总数量', trkCnt: '单号数', trkShort: '请输入8位以上单号', saveAsk: '确定保存运费吗？', center: '仓库', all: '全部', search: '查询', orderNo: '订单号', delScan: '删除', delAsk: '删除此入库记录，确定吗？', delOnly: '已关联订单的入库请在管理后台取消', label: '收货标签', qty: '数量', from: '开始日', to: '结束日', trk: '快递单号',
  deposit: '预付款', memoL: '管理员备注', memoPh: '输入备注', memoReg: '登记管理员备注', memoSaved: '备注已登记', addonL: '增值服务', each: '件', boxCnt: '箱数', cjFee: 'CJ附加费(₩)', overMax: '超过费率表最大重量', paidTab: '已付款', readyTab: '待出库', ivcSearch: '搜索运单号', totalQty: '总数量', totalW: '总重量', noIvc: '当前订单状态下没有此运单号', backConfirm: '在待出库中扫描将退回已付款，确定吗？', backDone: '已退回已付款', rackFail: '货架指定失败', print: '打印', close: '关闭', recvr: '收件人' });
let lang = localStorage.getItem('pw_m_lang') || 'ko';
const ZH = { '해운': '海运', '항공': '空运', 'LCL 해운': 'LCL海运', 'LCL해운': 'LCL海运', '위해': '威海', '광저우': '广州', '이우': '义乌', '일반': '普通', '노데이터': '无主', '재고': '库存', '소': '小', '중': '中', '대': '大', '일반검수': '普通检验', '정밀검수': '精细检验', '실사 촬영': '实拍', '포장 보완(에어캡)': '加固包装', '신발·의류 박스 제거': '去除鞋/衣盒', '영수증·라벨 제거': '去除小票/标签', '멀티박스(박스 추가)': '多箱', '도서산간': '偏远地区', '사업자 통관': '企业清关', '간이통관': '简易清关', '간이통관(본인선택)': '简易清关(自选)', '입고완료': '已入库', '입고예정': '待入库', '입고처리중': '入库处理中', '접수신청': '已申请', '포장준비중': '打包中', '결제대기': '待付款', '결제완료': '已付款', '출고대기': '待出库', '출고완료': '已出库', '쿠팡 로켓그로스': '쿠팡火箭成长', '입고예약': '入库预约', '검수옵션': '检验选项', '포장옵션': '包装选项', '제거옵션': '去除选项', '통관옵션': '清关选项', '기타옵션': '其他选项' };
const tr = x => (lang === 'zh' && x != null ? String(x).replace(/\s*센터$/, '').split(' · ').map(w => ZH[w.trim()] || w).join(' · ') : x);
const stN = c => tr(PW.STATUS(c)), mnN = id => tr(PW.METHODS[id].name);
const t = k => (L[lang][k] ?? L.ko[k] ?? k);
let worker = localStorage.getItem('pw_m_worker') || PW.db.settings.workers[1];
const centersOn = () => (PW.centers ? PW.centers({ all: false }) : PW.db.settings.centers);
let center = localStorage.getItem('pw_m_center');
if (center == null) { const a = (PW.db.admins || []).find(x => x.name === worker); center = (a && a.centerIds && a.centerIds[0]) || ''; }
const inCenter = o => !center || o.centerId === center;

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
function flash(msg, bad) { const f = $('#flash'); f.textContent = msg; f.className = 'flash' + (bad ? ' bad' : ''); f.hidden = false; clearTimeout(flash._t); flash._t = setTimeout(() => (f.hidden = true), 2400); }

/* ---------- 카메라 스캔 ---------- */
let camStream = null, camTimer = null;
async function openCam(onCode) {
  if (!('BarcodeDetector' in window) || !navigator.mediaDevices) { beep(false); return flash(t('camNo'), true); }
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
  } catch (e) { beep(false); return flash(t('camNo'), true); }
  const v = $('#camVideo'); v.srcObject = camStream; await v.play();
  $('#camHint').textContent = t('camHint'); $('#cam').hidden = false;
  const det = new BarcodeDetector({ formats: ['code_128', 'code_39', 'ean_13', 'itf', 'qr_code', 'codabar'] });
  camTimer = setInterval(async () => {
    try { const r = await det.detect(v); if (r.length) { const code = r[0].rawValue; closeCam(); onCode(code); } } catch (e) { /* 다음 틀에서 다시 */ }
  }, 220);
}
function closeCam() { clearInterval(camTimer); if (camStream) camStream.getTracks().forEach(x => x.stop()); camStream = null; $('#cam').hidden = true; }
$('#camClose').onclick = closeCam;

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
const views = { home: vHome, in: vIn, pack: vPack, packOne: vPackOne, out: vOut, rack: vRack, nodata: vNodata };
let route = { name: 'home', arg: null };
let depth = 0;
function go(name, arg) { depth++; route = { name, arg }; history.pushState(route, '', '#' + name + (arg ? '/' + arg : '')); draw(); }
window.onpopstate = e => { route = e.state || { name: 'home', arg: null }; if (!e.state) depth = 0; draw(); };
$('#back').onclick = () => { if (depth > 0) { depth--; history.back(); } else { route = { name: 'home', arg: null }; history.replaceState(route, '', '#home'); draw(); } };
$('#lang').onclick = () => { lang = lang === 'ko' ? 'zh' : 'ko'; localStorage.setItem('pw_m_lang', lang); draw(); };
function net() { const n = $('#net'); n.hidden = navigator.onLine; n.textContent = t('offline'); }
window.addEventListener('online', net); window.addEventListener('offline', net);
function draw() {
  document.documentElement.lang = lang === 'ko' ? 'ko' : 'zh-CN';
  $('#lang').textContent = lang === 'ko' ? '中文' : '한국어';
  $('#back').hidden = route.name === 'home';
  $('#title').textContent = route.name === 'home' ? t('app') : route.name === 'packOne' ? route.arg : t(route.name);
  net(); views[route.name](route.arg);
  window.scrollTo(0, 0);
}
const by = s => PW.activeOrders().filter(o => o.status === s && inCenter(o));
const mem = o => PW.member(o.memberId) || {};
const todo = o => (o.addons || []).map(a => PW.addon(a.code)).filter(Boolean).map(a => tr(a.name));
PW.on(() => { const idle = () => { const c = $('#code'); return !c || !c.value; }; if (['home', 'pack', 'nodata'].includes(route.name) || (route.name === 'out' && !outState.cur && idle()) || (route.name === 'rack' && !rackState.cur && idle())) draw(); });

/* ---------- 처음 ---------- */
function vHome() {
  const d = PW.db, c = { pack: by('IN_DONE').length + by('PACK').length, out: by('PAID').length + by('OUT_READY').length, nd: d.nodata.filter(n => n.state === 'OPEN').length, in: by('REQ').length + by('IN_PROG').length };
  $('#view').innerHTML = `
    <div class="who">${t('worker')}<select id="who">${d.settings.workers.map(w => `<option ${w === worker ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select> ${t('center')}<select id="ctr"><option value="">${t('all')}</option>${centersOn().map(c => `<option value="${esc(c.id)}" ${c.id === center ? 'selected' : ''}>${esc(tr(c.name.replace(/ 센터$/, '')))}</option>`).join('')}</select></div>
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

/* ---------- 입고 스캔 ---------- */
const inState = { cont: localStorage.getItem('pw_m_cont') === '1', rack: '', pending: null, photos: [], last: null };
function vIn() {
  const S = inState, p = S.pending, today = PW.today();
  const F = S.f || (S.f = { from: today, to: today, trk: '' });
  const mine = PW.db.packages.filter(x => x.at.slice(0, 10) >= F.from && x.at.slice(0, 10) <= F.to && (!F.trk || norm(x.tracking).includes(norm(F.trk))) && (!center || x.centerId === center)).reverse();
  let res = '';
  if (p) {
    const hit = p.hit;
    res = hit ? `<div class="res ok"><p class="big">${esc(mem(hit.order).box)} ${esc(mem(hit.order).name)}</p>
        <p class="sub">${esc(hit.order.id)} · ${esc(hit.item.name)} × ${hit.item.qty} · ${PW.arrived(hit.order) + 1}/${hit.order.items.length} ${t('nth')}</p>
        <div class="todo">${todo(hit.order).map(x => `<span class="chip hot">${esc(x)}</span>`).join('')}${hit.order.centerMemo ? `<span class="chip">${t('req')}: ${esc(hit.order.centerMemo)}</span>` : ''}</div></div>`
      : `<div class="res warn"><p class="big">${t('notFound')}</p><p class="sub mono">${esc(p.tracking)}</p></div>`;
    res += `<div class="card"><div class="fields">
        <label>${t('weight')}<input id="fW" type="number" inputmode="decimal" step="0.01"></label>
        <label>${t('cod')}<input id="fC" type="number" inputmode="decimal" step="0.1"></label>
        <label>${t('rackL')}<select id="fR">${rackOpts(hit ? (hit.order.rack || '') : S.rack, hit ? { orderId: hit.order.id } : null)}</select></label>
        ${hit ? `<label>${t('errL')}<select id="fE"><option value="">${t('eOk')}</option>${['e1', 'e2', 'e3', 'e4'].map(k => `<option value="${L.ko[k]}">${t(k)}</option>`).join('')}</select></label>` : `<label>${t('boxNo')}<input id="fB" placeholder="PW1001"></label><label>${t('qty')}<input id="fQ" type="number" inputmode="numeric" min="1" value="1"></label>`}
        <label class="wide">${t('memo')}<input id="fM"></label></div>
        <div class="photos" id="ph">${S.photos.map(x => `<img src="${x}" alt="">`).join('')}<label>＋<input type="file" accept="image/*" capture="environment" multiple id="fP"></label></div>
        <button class="btn" id="fSave">${t('save')}</button></div>`;
  } else if (S.last) {
    const r = S.last;
    res = r.kind === 'dup' ? `<div class="res bad"><p class="big">${t('dup')}</p><p class="sub mono">${esc(r.tracking)}${r.package ? ' · ' + esc(r.package.at.slice(5)) + ' ' + esc(r.package.worker) : ''}</p></div>`
      : r.kind === 'order' ? `<div class="res ok"><p class="big">✓ ${esc(mem(r.order).box)} ${esc(mem(r.order).name)}</p><p class="sub">${esc(r.order.id)} · ${r.done ? t('allIn') : r.arrived + '/' + r.total}</p></div>`
      : `<div class="res warn"><p class="big">✓ ${t('notFound')}</p><p class="sub mono">${esc(r.tracking)}</p></div>`;
  }
  $('#view').innerHTML = `
    <form class="scan" id="scan"><input id="code" placeholder="${t('scanPh')}" autocomplete="off" autocapitalize="characters" enterkeyhint="done"><button type="button" id="camBtn" aria-label="camera">◉</button></form>
    <div class="opt"><label><input type="checkbox" id="cont" ${S.cont ? 'checked' : ''}> ${t('cont')}</label></div>
    ${res}
    <div class="card"><h2>${t('today')} ${mine.length}</h2>
      <form class="fields" id="sf"><label>${t('from')}<input type="date" id="sfF" value="${esc(F.from)}"></label><label>${t('to')}<input type="date" id="sfT" value="${esc(F.to)}"></label><label class="wide">${t('trk')}<input id="sfK" value="${esc(F.trk)}"></label><button class="btn sm sub" type="submit">${t('search')}</button></form>
      ${mine.length ? `<ul class="list">${mine.slice(0, 30).map(x => `<li><div class="row"><b>${esc(x.tracking)}</b><small>${esc(x.at.slice(5, 16))}</small></div><small>${x.orderId ? esc(x.orderId) + ' · ' + esc((PW.member(x.memberId) || {}).name) : t('nodata')}${x.weight ? ' · ' + x.weight + 'kg' : ''}${x.cod ? ' · ¥' + x.cod : ''}${x.rack ? ' · ' + esc(x.rack) : ''}${x.photos && x.photos.length ? ' · 📷' + x.photos.length : ''} · ${esc(x.worker)}</small>
        <div class="row">${x.orderId ? `<button class="btn sm sub" data-lb="${esc(x.orderId)}">${t('label')}</button>` : `<button class="btn sm sub" data-dl="${esc(x.tracking)}">${t('delScan')}</button>`}</div></li>`).join('')}</ul>` : `<p class="empty">${t('none')}</p>`}</div>`;
  const code = $('#code');
  if (!p) code.focus();
  $('#cont').onchange = e => { S.cont = e.target.checked; localStorage.setItem('pw_m_cont', S.cont ? '1' : '0'); code.focus(); };
  const commit = extra => {
    const q = Object.assign({ tracking: extra.tracking, worker, rack: S.rack, centerId: center || undefined }, extra), wantRack = q.rack; q.rack = '';
    const r = PW.scanInbound(q); r.tracking = q.tracking; S.last = r; S.pending = null; S.photos = [];
    let rackBad = '';
    if (wantRack && (r.kind === 'order' || r.kind === 'nodata')) {
      const tgt = r.kind === 'order' ? (r.order.rack ? null : { orderId: r.order.id }) : { nodataId: r.nodata.id };
      if (tgt) { const x = PW.setRack(tgt, wantRack, worker); if (x && x.ok === false) rackBad = x.why; }
    }
    if (r.kind === 'nodata' && +extra.qty > 0) { r.nodata.qty = +extra.qty; PW.save(); }
    beep(r.kind === 'order' && !rackBad); flash(rackBad ? t('rackFail') + ': ' + rackBad : r.kind === 'dup' ? t('dup') : r.kind === 'order' ? (r.done ? t('allIn') : t('saved') + ' ' + r.arrived + '/' + r.total) : t('notFound'), r.kind !== 'order' || !!rackBad);
    vIn();
  };
  const onCode = raw => {
    const trk = String(raw).trim(); if (!trk) return; if (trk.length < 8) { beep(false); return flash(t('trkShort'), true); }
    const dp = PW.db.packages.find(x => norm(x.tracking) === norm(trk));
    if (dp) { S.last = { kind: 'dup', tracking: trk, package: dp }; S.pending = null; beep(false); return vIn(); }
    const hit = PW.findByTracking(trk);
    if (S.cont) return commit({ tracking: trk });
    S.pending = { tracking: trk, hit: hit && hit.order.status !== 'CANCEL' ? hit : null }; S.last = null; S.photos = []; beep(!!S.pending.hit); vIn();
  };
  $('#scan').onsubmit = e => { e.preventDefault(); onCode(code.value); };
  $('#camBtn').onclick = () => openCam(onCode);
  $('#sf').onsubmit = e => { e.preventDefault(); S.f = { from: $('#sfF').value || today, to: $('#sfT').value || today, trk: $('#sfK').value.trim() }; vIn(); };
  $$('[data-lb]').forEach(b => b.onclick = () => labelPop(b.dataset.lb));
  $$('[data-dl]').forEach(b => b.onclick = () => {   // 주인 모르는(노데이터) 입고 기록만 여기서 지움. 주문에 붙은 입고는 관리자 화면에서 취소
    if (!confirm(t('delAsk'))) return; const trk = b.dataset.dl, d = PW.db, pk = d.packages.find(x => norm(x.tracking) === norm(trk)); if (!pk || pk.orderId) { beep(false); return flash(t('delOnly'), true); }
    const nd = d.nodata.find(x => norm(x.tracking) === norm(trk) && x.state === 'OPEN'); if (nd && nd.rack) PW.clearRack({ nodataId: nd.id }, worker);
    d.packages = d.packages.filter(x => x !== pk); if (nd) d.nodata = d.nodata.filter(x => x !== nd); PW.save(); beep(true); vIn();
  });
  if (p) {
    $('#fW').focus();
    $('#fP').onchange = async e => { for (const f of e.target.files) { const d = await shrink(f); if (d) S.photos.push(d); } $('#ph').insertAdjacentHTML('afterbegin', S.photos.slice(-e.target.files.length).map(x => `<img src="${x}" alt="">`).join('')); };
    $('#fSave').onclick = () => { S.rack = $('#fR').value; const er = $('#fE') ? $('#fE').value : '', hitRef = p.hit, memoV = $('#fM').value, ph = S.photos.slice();
      if (er && hitRef) setTimeout(() => { PW.markError(hitRef.order.id, hitRef.index, { reason: er, memo: memoV, photos: [], worker }); beep(false); flash(t('errSaved'), true); }, 0);
      commit({ tracking: p.tracking, weight: $('#fW').value, cod: $('#fC').value, rack: S.rack, box: $('#fB') ? $('#fB').value : '', qty: $('#fQ') ? $('#fQ').value : '', memo: $('#fM').value, photos: S.photos.slice() }); };
  }
}

/* ---------- 포장·무게 ---------- */
const packState = { q: '' };
function vPack() {
  const S = packState, q = norm(S.q), list = [...by('PACK'), ...by('IN_DONE')].filter(o => !q || norm(o.id).includes(q));
  $('#view').innerHTML = `<form class="scan" id="pq"><input id="pqi" value="${esc(S.q)}" placeholder="${t('orderNo')}" autocomplete="off" enterkeyhint="search"><button type="submit" aria-label="search">${t('search')}</button></form>` + (list.length ? `<ul class="list">${list.map(o => `<li class="tap" data-o="${o.id}"><div class="row"><b>${o.id} <small class="muted">(${esc(mem(o).box)})</small></b><span class="chip" style="background:${o.status === 'PACK' ? 'var(--warn-bg)' : 'var(--bg)'}">${stN(o.status)}</span></div>
      <small>${esc(mem(o).name)} → ${esc((o.receiver || {}).nameKo || '')} · ${mnN(o.methodId)} · ${o.items.reduce((s, i) => s + i.qty, 0)}${o.rack ? ' · ' + t('rackL') + ' ' + esc(o.rack) : ''}</small>
      ${todo(o).length ? `<small style="color:var(--bad);font-weight:700">${esc(todo(o).join(' · '))}</small>` : ''}</li>`).join('')}</ul>` : `<p class="empty">${t('none')}</p>`);
  $('#pq').onsubmit = e => { e.preventDefault(); S.q = $('#pqi').value.trim(); vPack(); };
  $$('[data-o]').forEach(li => li.onclick = () => go('packOne', li.dataset.o));
}
const packDraft = {};
function vPackOne(id) {
  const o = PW.order(id); if (!o || !['IN_DONE', 'PACK'].includes(o.status)) return go('pack');
  const D = packDraft[id] || (packDraft[id] = { boxes: [{ w: '', l: '', wd: '', h: '' }], checked: {}, addons: new Set((o.addons || []).map(a => a.code)), cj: '', memo: o.adminMemo || '' });
  const adds = PW.db.settings.addons.filter(a => a.pick !== false || D.addons.has(a.code)), groups = [...new Set(adds.map(a => a.group || '기타옵션'))];
  const addonList = () => [...D.addons].map(c => { const old = (o.addons || []).find(a => a.code === c); return { code: c, qty: old ? old.qty : 1 }; });
  const m = mem(o), cod = PW.codExtras ? PW.codExtras(o) : [];
  $('#view').innerHTML = `
    <div class="res ok"><p class="big">${esc(m.box)} ${esc(m.name)}</p><p class="sub">${mnN(o.methodId)}${o.rack ? ' · ' + t('rackL') + ' ' + esc(o.rack) : ''}${tr(PW.destText(o)) ? ' · ' + esc(tr(PW.destText(o))) : ''} · ${t('deposit')} ${won(m.balance || 0)}</p>
      <div class="todo">${todo(o).map(x => `<span class="chip hot">${esc(x)}</span>`).join('')}${o.centerMemo ? `<span class="chip">${t('req')}: ${esc(o.centerMemo)}</span>` : ''}</div></div>
    ${o.status === 'IN_DONE' ? `<button class="btn" id="start">${t('startPack')}</button>` : ''}
    <div class="card"><h2>${t('items')}</h2><ul class="items">${o.items.map((i, x) => `<li>${o.status === 'PACK' ? `<input type="checkbox" data-i="${x}" ${D.checked[x] ? 'checked' : ''}>` : ''}<span>${esc(i.name)}<br><small class="muted mono">${esc(i.tracking)} · ${esc(tr(PW.ITEM_STATE[i.state] || i.state || ''))}</small></span><b>× ${i.qty}</b></li>`).join('')}</ul><p class="sub">${t('itemsTotal')} ${o.items.reduce((a, i) => a + (+i.qty || 0), 0)}, ${t('trkCnt')} ${o.items.filter(i => i.tracking).length}</p></div>
    <div class="card"><h2>${t('cost')}</h2><p class="sub">${esc(tr((PW.center(o.centerId) || {}).name || ''))} · ${mnN(o.methodId)} · ${t('goodsAmt')} ¥${o.items.reduce((a, i) => a + (+i.qty || 0) * (+i.price || 0), 0).toFixed(2)} / $${(o.items.reduce((a, i) => a + (+i.qty || 0) * (+i.price || 0), 0) / ((PW.db.settings.customs || {}).usdCny || 6.85)).toFixed(2)}</p></div>
    <div class="card"><h2>${t('memoL')}</h2><div class="fields"><label class="wide"><input id="am" value="${esc(D.memo)}" placeholder="${t('memoPh')}"></label></div><button class="btn sm sub" id="amSave">${t('memoReg')}</button></div>
    ${o.status === 'IN_DONE' ? '' : `
    <div class="card"><h2>${t('addonL')}</h2>${groups.map(g => `<p class="sub"><b>${esc(tr(g))}</b></p>${adds.filter(a => (a.group || '기타옵션') === g).map(a => `<label class="opt"><input type="checkbox" data-ad="${esc(a.code)}" ${D.addons.has(a.code) ? 'checked' : ''}> ${esc(tr(a.name))} <small class="muted">${won(a.price)}${a.perQty ? '/' + t('each') : ''}</small></label>`).join('')}`).join('')}${cod.length ? `<p class="sub">${cod.map(x => esc(x.name) + ' ' + won(x.amount)).join(' · ')}</p>` : ''}</div>
    <div class="card"><h2>${t('box')}</h2>
      <label class="opt">${t('boxCnt')} <select id="bc">${Array.from({ length: 50 }, (_, k) => `<option ${D.boxes.length === k + 1 ? 'selected' : ''}>${k + 1}</option>`).join('')}</select></label>
      <div class="box boxhead"><span></span><span>${t('kg')}</span><span>${t('w')}</span><span>${t('d')}</span><span>${t('h')}</span></div>
      ${D.boxes.map((b, n) => `<div class="box"><b>${n + 1}</b>${['w', 'l', 'wd', 'h'].map(k => `<input type="number" inputmode="decimal" step="0.01" data-b="${n}" data-k="${k}" value="${b[k]}">`).join('')}</div>`).join('')}
      <div class="fields"><label class="wide">${t('cjFee')}<input id="cj" type="number" inputmode="decimal" step="1" value="${esc(D.cj)}"></label></div>
      <div class="sum" id="sum"></div>
      <button class="btn" id="bill">${t('bill')}</button></div>`}`;
  const saveMemo = () => { D.memo = $('#am').value.trim(); const r = PW.setAdminMemo ? PW.setAdminMemo(id, D.memo, worker) : null; if (r && r.ok === false) { beep(false); return flash(r.why || t('noOrder'), true); } beep(true); flash(t('memoSaved')); };
  $('#amSave').onclick = saveMemo;
  if (o.status === 'IN_DONE') return ($('#start').onclick = () => { PW.startPack(id, worker); beep(true); vPackOne(id); });
  const extras = () => (+D.cj > 0 ? [{ name: 'CJ할증료', amount: +D.cj }] : []);
  const upd = () => { const f = PW.shipQuote ? PW.shipQuote(id, { boxes: D.boxes, addons: addonList(), extras: extras() }) : PW.calcFee({ centerId: o.centerId, methodId: o.methodId, memberId: o.memberId, boxes: D.boxes, addons: addonList(), extras: extras().concat(PW.codExtras(o)) });
    $('#sum').innerHTML = `<span>${t('real')}</span><b>${f.realW}kg</b><span>${t('vol')}</span><b>${f.volW}kg</b><span>${t('apply')}</span><b>${f.applyW}${f.unit}</b>${f.overMax ? `<span class="t" style="color:var(--bad)">${t('overMax')} ${f.overMax.max}${f.unit}</span>` : ''}<span>${t('fee')}</span><b>${won(f.ship)}</b>${f.lines.map(l => `<span>${esc(l.name)}${l.qty > 1 ? ' ×' + l.qty : ''}</span><b>${won(l.amount)}</b>`).join('')}<span class="t">${won(f.total)}</span>`; };
  $$('[data-b]').forEach(i => i.oninput = () => { D.boxes[+i.dataset.b][i.dataset.k] = i.value; upd(); });
  $$('[data-i]').forEach(c => c.onchange = () => (D.checked[c.dataset.i] = c.checked));
  $$('[data-ad]').forEach(c => c.onchange = () => {
    const a = PW.addon(c.dataset.ad);
    if (c.checked) { D.addons.add(a.code); (a.not || []).forEach(x => D.addons.delete(x)); } else D.addons.delete(a.code);
    vPackOne(id);
  });
  $('#bc').onchange = e => { const n = +e.target.value; while (D.boxes.length < n) D.boxes.push({ w: '', l: '', wd: '', h: '' }); D.boxes.length = n; vPackOne(id); };
  $('#cj').oninput = e => { D.cj = e.target.value; upd(); };
  $('#bill').onclick = () => {
    const bad = m => { beep(false); flash(m, true); };
    if (o.items.some((_, x) => !D.checked[x])) return bad(t('needItems'));
    if (D.boxes.some(b => !(+b.w > 0))) return bad(t('needW'));
    if (o.methodId !== 'SEA' && D.boxes.some(b => !(+b.l > 0 && +b.wd > 0 && +b.h > 0))) return bad(t('needDim'));
    if (!confirm(t('saveAsk'))) return;
    if (D.memo !== (o.adminMemo || '') && PW.setAdminMemo) PW.setAdminMemo(id, $('#am').value.trim(), worker);
    const ch = PW.addCharge(id, { type: 'SHIP', boxes: D.boxes.map(b => ({ w: +b.w, l: +b.l || 0, wd: +b.wd || 0, h: +b.h || 0 })), addons: addonList(), extras: extras(), actor: worker });
    if (!ch || ch.ok === false) return bad((ch && ch.why) || t('noOrder'));
    delete packDraft[id]; beep(true); flash(`${id} ${t('billed')} ${won(ch.amount)}`); history.back();
  };
  upd();
}

/* ---------- 출고 스캔 (탭: 결제완료 / 출고대기) ---------- */
const outState = { cur: null, tab: 'PAID', q: '' };
function vOut() {
  const S = outState, o = S.cur && PW.order(S.cur), wait = by('PAID'), ready = by('OUT_READY'), inTab = S.tab === 'PAID' ? wait : ready;
  const q = norm(S.q), shown = inTab.filter(x => !q || norm(x.krTracking).includes(q) || norm(x.id).includes(q));
  const kg = l => l.reduce((s, x) => s + x.boxes.reduce((a, b) => a + (+b.w || 0), 0), 0).toFixed(2), qty = l => l.reduce((s, x) => s + x.boxes.length, 0);
  $('#view').innerHTML = `
    <div class="tabs2"><button data-tab="PAID" class="${S.tab === 'PAID' ? 'on' : ''}">${t('paidTab')} (${wait.length})</button><button data-tab="OUT_READY" class="${S.tab === 'OUT_READY' ? 'on' : ''}">${t('readyTab')} (${ready.length})</button></div>
    <form class="scan" id="scan"><input id="code" placeholder="${o ? t('krPh') : t('outPh')}" autocomplete="off" enterkeyhint="done"><button type="button" id="camBtn">◉</button></form>
    ${o ? `<div class="res ok"><p class="big">${o.id}</p><p class="sub">${esc(mem(o).name)} · ${o.boxes.length}${t('boxes')} · ${kg([o])}kg${tr(PW.destText(o)) ? ' · ' + esc(tr(PW.destText(o))) : ''}</p><p class="sub">${esc(o.receiver.addr || '')}</p>
      <div class="fields"><label class="wide"><select id="kc">${PW.KR_CARRIERS.map(c => `<option ${c === o.krCarrier ? 'selected' : ''}>${c}</option>`).join('')}</select></label></div><button class="btn sm sub" id="pickX">${t('cancel')}</button></div>` : ''}
    <form class="scan" id="sq"><input id="sqi" value="${esc(S.q)}" placeholder="${t('ivcSearch')}" autocomplete="off" enterkeyhint="search"><button type="submit">${t('search')}</button></form>
    <div class="card"><h2>${t('totalQty')} ${qty(shown)} · ${t('totalW')} ${kg(shown)}kg</h2>${shown.length ? `<ul class="list">${shown.map(x => `<li class="tap" data-o="${x.id}"><div class="row"><b>${x.id}</b><small>${x.boxes.length}${t('boxes')} / ${kg([x])}kg</small></div><small>${esc((x.receiver || {}).nameKo || mem(x).name)}${tr(PW.destText(x)) ? ' · ' + esc(tr(PW.destText(x))) : ''}${x.krTracking ? ' · <span class="mono">' + esc(x.krTracking) + '</span>' : ''}</small></li>`).join('')}</ul>` : `<p class="empty">${t('none')}</p>`}</div>`;
  const code = $('#code'); code.focus();
  const msg = (k, bad) => { beep(!bad); flash(t(k), bad); };
  const onCode = raw => {
    const v = String(raw).trim(); if (!v) return;
    if (!S.cur) {
      const byIvc = inTab.find(x => x.krTracking && norm(x.krTracking) === norm(v));
      if (S.tab === 'OUT_READY') {   // 아름: 출고대기에서 스캔하면 결제완료로 되돌림(확인창)
        if (!byIvc) return msg('noIvc', true);
        if (!confirm(t('backConfirm'))) return;
        const r = PW.setStatus(byIvc.id, 'PAID', worker); if (r === false || (r && r.ok === false)) { beep(false); return flash((r && r.why) || t('noOrder'), true); }
        beep(true); flash(`${byIvc.id} ${t('backDone')}`); return vOut();
      }
      if (byIvc) { const r = PW.scanOut(byIvc.id, { krTracking: v, krCarrier: byIvc.krCarrier, worker }); if (!r.ok) { beep(false); return flash(r.why, true); } beep(true); flash(`${byIvc.id} ${t('outDone')}`); return vOut(); }
      const hit = PW.order(v.toUpperCase()) || (PW.findByTracking(v) || {}).order;
      if (!hit) return msg('noIvc', true);
      if (hit.status !== 'PAID' && hit.status !== 'OUT_READY') { beep(false); return flash(`${hit.id} ${stN(hit.status)} — ${t('notPaid')}`, true); }
      S.cur = hit.id; beep(true); return vOut();
    }
    const r = PW.scanOut(S.cur, { krTracking: v, krCarrier: $('#kc').value, worker });
    if (!r.ok) { beep(false); return flash(r.why, true); }
    beep(true); flash(`${S.cur} ${t('outDone')}`); S.cur = null; vOut();
  };
  $('#scan').onsubmit = e => { e.preventDefault(); onCode(code.value); };
  if ($('#pickX')) $('#pickX').onclick = () => { S.cur = null; vOut(); };
  $('#sq').onsubmit = e => { e.preventDefault(); S.q = $('#sqi').value.trim(); vOut(); };
  $('#camBtn').onclick = () => openCam(onCode);
  $$('[data-tab]').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; S.cur = null; vOut(); });
  $$('[data-o]').forEach(li => li.onclick = () => { if (S.tab === 'PAID') { S.cur = li.dataset.o; beep(true); vOut(); } });
}

/* ---------- 접수 라벨 (아름 LabelPrt) ---------- */
function labelPop(orderId) {
  const o = PW.order(orderId); if (!o) return; const m = mem(o), box = document.createElement('div');
  box.className = 'cam'; box.style.cssText = 'display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.6);z-index:50';
  box.innerHTML = `<div style="background:#fff;color:#111;width:300px;padding:16px;border-radius:10px"><div style="border:2px solid #111;padding:10px;line-height:1.5"><b style="font-size:20px">${esc(o.id)}</b><br>${esc(m.box)} ${esc(m.name)}<br>${t('recvr')}: ${esc((o.receiver || {}).nameKo || '')}<br>${mnN(o.methodId)} · ${esc(tr(PW.destText(o)) || '')}<br>${o.rack ? t('rackL') + ': ' + esc(o.rack) : ''}</div><div style="display:flex;gap:8px;margin-top:12px"><button class="btn" id="lbP">${t('print')}</button><button class="btn sub" id="lbX">${t('close')}</button></div></div>`;
  document.body.appendChild(box); $('#lbX', box).onclick = () => box.remove(); $('#lbP', box).onclick = () => window.print();
}

/* ---------- 랙 이동 ---------- */
const rackState = { cur: null };
function vRack() {
  const S = rackState, c = S.cur;
  $('#view').innerHTML = `
    <form class="scan" id="scan"><input id="code" placeholder="${t('outPh')}" autocomplete="off" enterkeyhint="done"><button type="button" id="camBtn">◉</button></form>
    ${c ? `<div class="res ok"><p class="big">${esc(c.label)}</p><p class="sub">${t('rackL')}: <b class="mono">${esc(c.rack) || '—'}</b></p>
      <div class="fields"><label class="wide">${t('rackL')}<select id="to">${rackOpts(c.rack, c.type === 'o' ? { orderId: c.id } : { nodataId: c.id })}</select></label></div><button class="btn" id="mv">${t('move')}</button></div>` : ''}
    <div class="card"><h2>${t('rackL')}</h2><ul class="list">${PW.db.racks.map(r => { const os = PW.db.orders.filter(o => o.rack === r.code && !['OUT_DONE', 'CANCEL', 'EXTRA_PAID'].includes(o.status)), nd = PW.db.nodata.filter(n => n.rack === r.code && n.state === 'OPEN'); return os.length + nd.length ? `<li><div class="row"><b>${esc(r.code)}</b><small>${esc(tr(r.kind))} · ${esc(tr(r.size))}</small></div><small>${[...os.map(o => esc(o.id) + ' ' + esc(mem(o).name)), ...nd.map(n => t('nodata') + ' ' + esc(n.tracking))].join(' / ')}</small></li>` : ''; }).join('')}</ul></div>`;
  const code = $('#code'); if (!c) code.focus();
  const onCode = raw => {
    const v = String(raw).trim(), o = PW.order(v.toUpperCase()) || (PW.findByTracking(v) || {}).order, n = !o && PW.db.nodata.find(x => norm(x.tracking) === norm(v) && x.state === 'OPEN');
    if (!o && !n) { beep(false); return flash(t('noOrder'), true); }
    S.cur = o ? { type: 'o', id: o.id, label: o.id + ' ' + mem(o).name, rack: o.rack } : { type: 'n', id: n.id, label: t('nodata') + ' ' + n.tracking, rack: n.rack };
    beep(true); vRack();
  };
  $('#scan').onsubmit = e => { e.preventDefault(); onCode(code.value); };
  $('#camBtn').onclick = () => openCam(onCode);
  if (c) $('#mv').onclick = () => {
    const to = $('#to').value;
    const target = c.type === 'o' ? { orderId: c.id } : { nodataId: c.id };
    const r = to ? PW.moveRack(target, to, worker) : PW.clearRack(target, worker);
    if (!r || r.ok === false) { beep(false); return flash((r && r.why) || t('noOrder'), true); }
    beep(true); flash(`${t('moved')} → ${to || '—'}`); S.cur = null; vRack();
  };
}

/* ---------- 노데이터 ---------- */
function vNodata() {
  const list = PW.db.nodata.filter(n => n.state === 'OPEN');
  $('#view').innerHTML = list.length ? `<ul class="list">${list.map(n => `<li><div class="row"><b>${esc(n.tracking)}</b><small>${esc(n.at.slice(5))}</small></div><small>${n.weight ? n.weight + 'kg · ' : ''}${n.rack ? t('rackL') + ' ' + esc(n.rack) + ' · ' : ''}${esc(n.box || '')} ${esc(n.memo)}</small>${n.photos && n.photos.length ? `<div class="photos">${n.photos.map(x => `<img src="${x}" alt="">`).join('')}</div>` : ''}</li>`).join('')}</ul>` : `<p class="empty">${t('none')}</p>`;
}

/* ---------- 시작 ---------- */
(function () {
  const h = location.hash.slice(1).split('/');
  if (views[h[0]]) route = { name: h[0], arg: h[1] || null };
  history.replaceState(route, '', location.hash || '#home');
  draw();
})();
