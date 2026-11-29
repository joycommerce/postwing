/* 포스트윙 작업자 모바일 (목업) — 입고스캔·실사·랙 / 포장·무게 / 출고스캔 / 랙 이동
   바코드: 블루투스 스캐너(글자판처럼 번호를 치고 Enter)와 휴대폰 카메라(BarcodeDetector) 둘 다. */
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = PW.norm, won = PW.won;

/* ---------- 말 (한국어 / 中文) ---------- */
const L = {
  ko: { app: '포스트윙 작업자', worker: '작업자', in: '입고 스캔', inSub: '도착한 택배 송장을 찍습니다', pack: '포장·무게', packSub: '입고 끝난 주문', out: '출고 스캔', outSub: '결제 끝난 주문', rack: '랙 이동', rackSub: '보관 자리 바꾸기', nodata: '주인 모르는 화물', nodataSub: '주문을 못 찾은 택배',
    scanPh: '송장 바코드', cont: '찍자마자 저장(연속)', weight: '무게(kg)', cod: '착불비(¥)', rackL: '랙', boxNo: '운송장의 사서함', memo: '메모', photo: '실사 사진', save: '입고 저장', saved: '입고 저장', dup: '이미 입고된 송장입니다',
    found: '주문 찾음', notFound: '주문 없음 → 주인 모르는 화물', nth: '번째', allIn: '모두 도착 → 입고완료', today: '오늘 찍은 것', none: '없음', startPack: '포장 시작', items: '담을 상품', box: '박스', addBox: '+ 박스 추가', real: '실무게', vol: '부피무게', apply: '적용', fee: '배송비', total: '합계',
    bill: '무게 저장 · 운임 청구', needW: '박스마다 실무게를 넣어 주십시오', needDim: '가로·세로·높이를 넣어 주십시오', needItems: '상품을 모두 담았는지 체크해 주십시오', billed: '운임 청구', outPh: '주문번호 또는 송장', krPh: '국내 운송장 바코드', toReady: '출고대기로', outDone: '출고대기', notPaid: '결제 전이라 출고할 수 없습니다', noOrder: '주문을 못 찾았습니다', waitOut: '출고 기다림', readyList: '출고대기', boxes: '박스', req: '요청', move: '옮기기', moved: '랙 옮김', errL: '상품 상태', eOk: '정상', e1: '파손', e2: '수량 부족', e3: '다른 상품', e4: '기타 이상', errSaved: '오류 표시 → 관리자 확인', camHint: '바코드를 네모 안에 맞춰 주십시오', camNo: '이 휴대폰은 카메라 스캔이 안 됩니다. 스캐너나 손 입력을 써 주십시오', offline: '오프라인', w: '가로', d: '세로', h: '높이', kg: 'kg', del: '빼기', member: '회원', wait: '기다림', order: '주문' },
  zh: { app: 'POSTWING 仓库', worker: '操作员', in: '入库扫描', inSub: '扫描到货快递单号', pack: '打包·称重', packSub: '已入库订单', out: '出库扫描', outSub: '已付款订单', rack: '货架移动', rackSub: '更换存放位置', nodata: '无主包裹', nodataSub: '未找到订单的快递',
    scanPh: '快递单条码', cont: '扫描后立即保存(连续)', weight: '重量(kg)', cod: '到付(¥)', rackL: '货架', boxNo: '面单上的会员号', memo: '备注', photo: '实拍照片', save: '保存入库', saved: '已入库', dup: '该单号已入库',
    found: '找到订单', notFound: '无订单 → 无主包裹', nth: '件', allIn: '全部到齐 → 入库完成', today: '今日扫描', none: '无', startPack: '开始打包', items: '装箱商品', box: '箱', addBox: '+ 加箱', real: '实重', vol: '体积重', apply: '计费', fee: '运费', total: '合计',
    bill: '保存重量 · 收取运费', needW: '请输入每箱实重', needDim: '请输入长宽高', needItems: '请确认商品已全部装箱', billed: '已收取运费', outPh: '订单号或单号', krPh: '韩国快递单条码', toReady: '转为待出库', outDone: '待出库', notPaid: '未付款，不能出库', noOrder: '未找到订单', waitOut: '等待出库', readyList: '待出库', boxes: '箱', req: '要求', move: '移动', moved: '已移动', errL: '商品状态', eOk: '正常', e1: '破损', e2: '数量不足', e3: '货不对板', e4: '其他异常', errSaved: '已标记异常 → 管理员确认', camHint: '请将条码对准方框', camNo: '此手机不支持相机扫描，请使用扫码枪或手动输入', offline: '离线', w: '长', d: '宽', h: '高', kg: 'kg', del: '删除', member: '会员', wait: '等待', order: '订单' }
};
let lang = localStorage.getItem('pw_m_lang') || 'ko';
const t = k => (L[lang][k] ?? L.ko[k] ?? k);
let worker = localStorage.getItem('pw_m_worker') || PW.db.settings.workers[1];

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
function go(name, arg) { route = { name, arg }; history.pushState(route, '', '#' + name + (arg ? '/' + arg : '')); draw(); }
window.onpopstate = e => { route = e.state || { name: 'home' }; draw(); };
$('#back').onclick = () => history.back();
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
const by = s => PW.activeOrders().filter(o => o.status === s);
const mem = o => PW.member(o.memberId) || {};
const todo = o => (o.addons || []).map(a => PW.addon(a.code)).filter(Boolean).map(a => a.name);
PW.on(() => { if (['home', 'pack', 'nodata'].includes(route.name)) draw(); });

/* ---------- 처음 ---------- */
function vHome() {
  const d = PW.db, c = { pack: by('IN_DONE').length + by('PACK').length, out: by('PAID').length + by('OUT_READY').length, nd: d.nodata.filter(n => n.state === 'OPEN').length, in: by('REQ').length + by('IN_PROG').length };
  $('#view').innerHTML = `
    <div class="who">${t('worker')}<select id="who">${d.settings.workers.map(w => `<option ${w === worker ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select></div>
    <div class="tiles">
      <button class="tile main" data-go="in"><b>${t('in')}</b><span>${t('inSub')}</span>${c.in ? `<em>${c.in}</em>` : ''}</button>
      <button class="tile" data-go="pack"><b>${t('pack')}</b><span>${t('packSub')}</span>${c.pack ? `<em>${c.pack}</em>` : ''}</button>
      <button class="tile" data-go="out"><b>${t('out')}</b><span>${t('outSub')}</span>${c.out ? `<em>${c.out}</em>` : ''}</button>
      <button class="tile" data-go="rack"><b>${t('rack')}</b><span>${t('rackSub')}</span></button>
      <button class="tile" data-go="nodata"><b>${t('nodata')}</b><span>${t('nodataSub')}</span>${c.nd ? `<em>${c.nd}</em>` : ''}</button>
    </div>`;
  $('#who').onchange = e => { worker = e.target.value; localStorage.setItem('pw_m_worker', worker); };
  $$('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
}
const rackOpts = sel => `<option value="">—</option>` + PW.db.racks.map(r => `<option ${r.code === sel ? 'selected' : ''}>${r.code}</option>`).join('');

/* ---------- 입고 스캔 ---------- */
const inState = { cont: localStorage.getItem('pw_m_cont') === '1', rack: '', pending: null, photos: [], last: null };
function vIn() {
  const S = inState, p = S.pending, today = PW.today();
  const mine = PW.db.packages.filter(x => x.at.startsWith(today) && x.worker === worker).reverse();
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
        <label>${t('rackL')}<select id="fR">${rackOpts(S.rack || (hit && hit.order.rack))}</select></label>
        ${hit ? `<label>${t('errL')}<select id="fE"><option value="">${t('eOk')}</option>${['e1', 'e2', 'e3', 'e4'].map(k => `<option value="${L.ko[k]}">${t(k)}</option>`).join('')}</select></label>` : `<label>${t('boxNo')}<input id="fB" placeholder="PW1001"></label>`}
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
    <div class="card"><h2>${t('today')} ${mine.length}</h2>${mine.length ? `<ul class="list">${mine.slice(0, 20).map(x => `<li><div class="row"><b>${esc(x.tracking)}</b><small>${esc(x.at.slice(11))}</small></div><small>${x.orderId ? esc(x.orderId) + ' · ' + esc((PW.member(x.memberId) || {}).name) : t('nodata')}${x.weight ? ' · ' + x.weight + 'kg' : ''}${x.rack ? ' · ' + esc(x.rack) : ''}${x.photos && x.photos.length ? ' · 📷' + x.photos.length : ''}</small></li>`).join('')}</ul>` : `<p class="empty">${t('none')}</p>`}</div>`;
  const code = $('#code');
  if (!p) code.focus();
  $('#cont').onchange = e => { S.cont = e.target.checked; localStorage.setItem('pw_m_cont', S.cont ? '1' : '0'); code.focus(); };
  const commit = extra => {
    const q = Object.assign({ tracking: extra.tracking, worker, rack: S.rack }, extra);
    const r = PW.scanInbound(q); r.tracking = q.tracking; S.last = r; S.pending = null; S.photos = [];
    beep(r.kind === 'order'); flash(r.kind === 'dup' ? t('dup') : r.kind === 'order' ? (r.done ? t('allIn') : t('saved') + ' ' + r.arrived + '/' + r.total) : t('notFound'), r.kind !== 'order');
    vIn();
  };
  const onCode = raw => {
    const trk = String(raw).trim(); if (!trk) return;
    const dp = PW.db.packages.find(x => norm(x.tracking) === norm(trk));
    if (dp) { S.last = { kind: 'dup', tracking: trk, package: dp }; S.pending = null; beep(false); return vIn(); }
    const hit = PW.findByTracking(trk);
    if (S.cont) return commit({ tracking: trk });
    S.pending = { tracking: trk, hit: hit && hit.order.status !== 'CANCEL' ? hit : null }; S.last = null; S.photos = []; beep(!!S.pending.hit); vIn();
  };
  $('#scan').onsubmit = e => { e.preventDefault(); onCode(code.value); };
  $('#camBtn').onclick = () => openCam(onCode);
  if (p) {
    $('#fW').focus();
    $('#fP').onchange = async e => { for (const f of e.target.files) { const d = await shrink(f); if (d) S.photos.push(d); } $('#ph').insertAdjacentHTML('afterbegin', S.photos.slice(-e.target.files.length).map(x => `<img src="${x}" alt="">`).join('')); };
    $('#fSave').onclick = () => { S.rack = $('#fR').value; const er = $('#fE') ? $('#fE').value : '', hitRef = p.hit, memoV = $('#fM').value, ph = S.photos.slice();
      if (er && hitRef) setTimeout(() => { PW.markError(hitRef.order.id, hitRef.index, { reason: er, memo: memoV, photos: ph, worker }); beep(false); flash(t('errSaved'), true); }, 0);
      commit({ tracking: p.tracking, weight: $('#fW').value, cod: $('#fC').value, rack: S.rack, box: $('#fB') ? $('#fB').value : '', memo: $('#fM').value, photos: S.photos.slice() }); };
  }
}

/* ---------- 포장·무게 ---------- */
function vPack() {
  const list = [...by('PACK'), ...by('IN_DONE')];
  $('#view').innerHTML = list.length ? `<ul class="list">${list.map(o => `<li class="tap" data-o="${o.id}"><div class="row"><b>${o.id}</b><span class="chip" style="background:${o.status === 'PACK' ? 'var(--warn-bg)' : 'var(--bg)'}">${PW.STATUS(o.status)}</span></div>
      <small>${esc(mem(o).box)} ${esc(mem(o).name)} · ${PW.METHODS[o.methodId].name} · ${o.items.reduce((s, i) => s + i.qty, 0)}${o.rack ? ' · ' + esc(o.rack) : ''}</small>
      ${todo(o).length ? `<small style="color:var(--bad);font-weight:700">${esc(todo(o).join(' · '))}</small>` : ''}</li>`).join('')}</ul>` : `<p class="empty">${t('none')}</p>`;
  $$('[data-o]').forEach(li => li.onclick = () => go('packOne', li.dataset.o));
}
const packDraft = {};
function vPackOne(id) {
  const o = PW.order(id); if (!o || !['IN_DONE', 'PACK'].includes(o.status)) return go('pack');
  const D = packDraft[id] || (packDraft[id] = { boxes: [{ w: '', l: '', wd: '', h: '' }], checked: {} });
  $('#view').innerHTML = `
    <div class="res ok"><p class="big">${esc(mem(o).box)} ${esc(mem(o).name)}</p><p class="sub">${PW.METHODS[o.methodId].name}${o.rack ? ' · ' + t('rackL') + ' ' + esc(o.rack) : ''}${PW.destText(o) ? ' · ' + esc(PW.destText(o)) : ''}</p>
      <div class="todo">${todo(o).map(x => `<span class="chip hot">${esc(x)}</span>`).join('')}${o.centerMemo ? `<span class="chip">${t('req')}: ${esc(o.centerMemo)}</span>` : ''}</div></div>
    ${o.status === 'IN_DONE' ? `<button class="btn" id="start">${t('startPack')}</button>` : `
    <div class="card"><h2>${t('items')}</h2><ul class="items">${o.items.map((i, x) => `<li><input type="checkbox" data-i="${x}" ${D.checked[x] ? 'checked' : ''}><span>${esc(i.name)}<br><small class="muted mono">${esc(i.tracking)}</small></span><b>× ${i.qty}</b></li>`).join('')}</ul></div>
    <div class="card"><h2>${t('box')}</h2>
      <div class="box boxhead"><span></span><span>${t('kg')}</span><span>${t('w')}</span><span>${t('d')}</span><span>${t('h')}</span></div>
      ${D.boxes.map((b, n) => `<div class="box"><b>${n + 1}</b>${['w', 'l', 'wd', 'h'].map(k => `<input type="number" inputmode="decimal" step="0.01" data-b="${n}" data-k="${k}" value="${b[k]}">`).join('')}</div>`).join('')}
      <div class="row"><button class="btn sm sub" id="addBox">${t('addBox')}</button>${D.boxes.length > 1 ? `<button class="btn sm sub" id="delBox">${t('del')}</button>` : ''}</div>
      <div class="sum" id="sum"></div>
      <button class="btn" id="bill">${t('bill')}</button></div>`}`;
  if (o.status === 'IN_DONE') return ($('#start').onclick = () => { PW.startPack(id, worker); beep(true); vPackOne(id); });
  const upd = () => { const f = PW.calcFee({ centerId: o.centerId, methodId: o.methodId, boxes: D.boxes, addons: o.addons, extras: PW.codExtras(o) });
    $('#sum').innerHTML = `<span>${t('real')}</span><b>${f.realW}kg</b><span>${t('vol')}</span><b>${f.volW}kg</b><span>${t('apply')}</span><b>${f.applyW}${f.unit}</b><span>${t('fee')}</span><b>${won(f.ship)}</b>${f.lines.map(l => `<span>${esc(l.name)}${l.qty > 1 ? ' ×' + l.qty : ''}</span><b>${won(l.amount)}</b>`).join('')}<span class="t">${won(f.total)}</span>`; };
  $$('[data-b]').forEach(i => i.oninput = () => { D.boxes[+i.dataset.b][i.dataset.k] = i.value; upd(); });
  $$('[data-i]').forEach(c => c.onchange = () => (D.checked[c.dataset.i] = c.checked));
  $('#addBox').onclick = () => { D.boxes.push({ w: '', l: '', wd: '', h: '' }); vPackOne(id); };
  if ($('#delBox')) $('#delBox').onclick = () => { D.boxes.pop(); vPackOne(id); };
  $('#bill').onclick = () => {
    const bad = m => { beep(false); flash(m, true); };
    if (o.items.some((_, x) => !D.checked[x])) return bad(t('needItems'));
    if (D.boxes.some(b => !(+b.w > 0))) return bad(t('needW'));
    if (o.methodId !== 'SEA' && D.boxes.some(b => !(+b.l > 0 && +b.wd > 0 && +b.h > 0))) return bad(t('needDim'));
    const ch = PW.addCharge(id, { type: 'SHIP', boxes: D.boxes.map(b => ({ w: +b.w, l: +b.l || 0, wd: +b.wd || 0, h: +b.h || 0 })), addons: o.addons, actor: worker });
    delete packDraft[id]; beep(true); flash(`${id} ${t('billed')} ${won(ch.amount)}`); history.back();
  };
  upd();
}

/* ---------- 출고 스캔 ---------- */
const outState = { cur: null };
function vOut() {
  const S = outState, o = S.cur && PW.order(S.cur), wait = by('PAID'), ready = by('OUT_READY');
  const kg = l => l.reduce((s, x) => s + x.boxes.reduce((a, b) => a + (+b.w || 0), 0), 0).toFixed(1);
  $('#view').innerHTML = `
    <form class="scan" id="scan"><input id="code" placeholder="${o ? t('krPh') : t('outPh')}" autocomplete="off" enterkeyhint="done"><button type="button" id="camBtn">◉</button></form>
    ${o ? `<div class="res ok"><p class="big">${o.id}</p><p class="sub">${esc(mem(o).name)} · ${o.boxes.length}${t('boxes')} · ${kg([o])}kg${PW.destText(o) ? ' · ' + esc(PW.destText(o)) : ''}</p><p class="sub">${esc(o.receiver.addr || '')}</p>
      <div class="fields"><label class="wide"><select id="kc">${PW.KR_CARRIERS.map(c => `<option>${c}</option>`).join('')}</select></label></div></div>` : ''}
    <div class="card"><h2>${t('waitOut')} ${wait.length} · ${kg(wait)}kg</h2>${wait.length ? `<ul class="list">${wait.map(x => `<li class="tap" data-o="${x.id}"><div class="row"><b>${x.id}</b><small>${x.boxes.length}${t('boxes')}</small></div><small>${esc(mem(x).name)}${PW.destText(x) ? ' · ' + esc(PW.destText(x)) : ''}</small></li>`).join('')}</ul>` : `<p class="empty">${t('none')}</p>`}</div>
    ${ready.length ? `<div class="card"><h2>${t('readyList')} ${ready.length} · ${kg(ready)}kg</h2><ul class="list">${ready.map(x => `<li><div class="row"><b>${x.id}</b><small class="mono">${esc(x.krTracking)}</small></div><small>${esc(mem(x).name)}</small></li>`).join('')}</ul></div>` : ''}`;
  const code = $('#code'); code.focus();
  const onCode = raw => {
    const v = String(raw).trim(); if (!v) return;
    if (!S.cur) {
      const hit = PW.order(v.toUpperCase()) || (PW.findByTracking(v) || {}).order || PW.db.orders.find(x => norm(x.krTracking) === norm(v) && x.krTracking);
      if (!hit) { beep(false); return flash(t('noOrder'), true); }
      if (hit.status !== 'PAID' && hit.status !== 'OUT_READY') { beep(false); return flash(`${hit.id} ${PW.STATUS(hit.status)} — ${t('notPaid')}`, true); }
      S.cur = hit.id; beep(true); return vOut();
    }
    const r = PW.scanOut(S.cur, { krTracking: v, krCarrier: $('#kc').value, worker });
    if (!r.ok) { beep(false); return flash(r.why, true); }
    beep(true); flash(`${S.cur} ${t('outDone')}`); S.cur = null; vOut();
  };
  $('#scan').onsubmit = e => { e.preventDefault(); onCode(code.value); };
  $('#camBtn').onclick = () => openCam(onCode);
  $$('[data-o]').forEach(li => li.onclick = () => { S.cur = li.dataset.o; beep(true); vOut(); });
}

/* ---------- 랙 이동 ---------- */
const rackState = { cur: null };
function vRack() {
  const S = rackState, c = S.cur;
  $('#view').innerHTML = `
    <form class="scan" id="scan"><input id="code" placeholder="${t('outPh')}" autocomplete="off" enterkeyhint="done"><button type="button" id="camBtn">◉</button></form>
    ${c ? `<div class="res ok"><p class="big">${esc(c.label)}</p><p class="sub">${t('rackL')}: <b class="mono">${esc(c.rack) || '—'}</b></p>
      <div class="fields"><label class="wide">${t('rackL')}<select id="to">${rackOpts(c.rack)}</select></label></div><button class="btn" id="mv">${t('move')}</button></div>` : ''}
    <div class="card"><h2>${t('rackL')}</h2><ul class="list">${PW.db.racks.map(r => { const os = PW.db.orders.filter(o => o.rack === r.code && !['OUT_DONE', 'CANCEL', 'EXTRA_PAID'].includes(o.status)), nd = PW.db.nodata.filter(n => n.rack === r.code && n.state === 'OPEN'); return os.length + nd.length ? `<li><div class="row"><b>${r.code}</b><small>${r.kind} · ${r.size}</small></div><small>${[...os.map(o => o.id + ' ' + esc(mem(o).name)), ...nd.map(n => t('nodata') + ' ' + esc(n.tracking))].join(' / ')}</small></li>` : ''; }).join('')}</ul></div>`;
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
    if (c.type === 'o') { const o = PW.order(c.id); const from = o.rack; o.rack = to; PW.log(c.id, worker, `랙 이동 ${from || '없음'} → ${to || '없음'}`); }
    else { PW.db.nodata.find(x => x.id === c.id).rack = to; PW.save(); }
    beep(true); flash(`${t('moved')} → ${to || '—'}`); S.cur = null; vRack();
  };
}

/* ---------- 주인 모르는 화물 ---------- */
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
