/* 포스트윙 관리자 화면 — 대행종합관리 > 주문전체 (order/all) · 주문 상세 (order/view)
   팝업은 order-pop.js 가 ADM.pop.* 로 등록한다(없으면 "준비 중" 알림). 자료 함수는 shared/store.js + store.order.js */
(function () {
  'use strict';
  const { $, $$, esc, won, num, toast, opts } = ADM;
  ADM.css('order-all');
  const me = () => ADM.ME;

  /* ---------- 상태판 (아름 이름·순서 그대로. 화면 이름만 맞추고 코드값은 store 그대로) ---------- */
  const BOARD = [
    ['구매대행', '🛒', [['BUY_QUOTE', '구매견적'], ['BUY_PAY_WAIT', '결제대기'], ['BUY_PAID', '결제완료'], ['BUY_DONE', '구매완료'], ['BUY_FINAL', '구매최종완료']]],
    ['배송대행', '🚚', [['TEMP', '임시저장'], ['REQ', '접수신청']]],
    ['입/출고', '⇥', [['IN_PROG', '입고처리중'], ['IN_DONE', '입고완료'], ['PAY_WAIT', '결제대기'], ['PAID', '결제완료'], ['OUT_READY', '출고대기'], ['OUT_DONE', '출고완료'], ['EXTRA_WAIT', '추가비용결제대기'], ['EXTRA_PAID', '추가비용결제완료'], ['OUT_OLD', '출고완료 30일후']]],
    ['오류', '⊗', [['ERR_IN', '오류입고'], ['ERR_IGN', '오류무시'], ['HOLD', '출고보류'], ['CANCEL', '신청취소'], ['CN_HOLD', '중국창고 임시보류']]],
    ['반품관리', '⟳', [['RET_REQ', '반품신청'], ['RET_PAY_WAIT', '결제대기'], ['RET_PAID', '결제완료'], ['RET_DONE', '반품완료']]],
    ['재고관리', '⬡', [['STOCK_ALL', '재고전체내역'], ['STOCK_REQ', '재고신청'], ['STOCK_ERR', '오류입고'], ['STOCK_IN', '입고완료'], ['STOCK_READY', '사용가능'], ['STOCK_OUT', '재고소진'], ['STOCK_USE', '재고배송내역']]]
  ];
  /* 화면에 보이는 상태 이름(아름 글자). store 에만 있는 상태는 가까운 아름 상태 뒤에 괄호로 */
  const ST_NAME = { BUY_QUOTE: '구매견적', BUY_PAY_WAIT: '결제대기', BUY_PAID: '결제완료', BUY_DONE: '구매완료', BUY_FINAL: '구매최종완료', TEMP: '임시저장', REQ: '접수신청',
    IN_PROG: '입고처리중', IN_DONE: '입고완료', PACK: '입고완료(포장중)', PAY_WAIT: '결제대기', PAID: '결제완료', OUT_READY: '출고대기', OUT_DONE: '출고완료', EXTRA_WAIT: '추가비용결제대기', EXTRA_PAID: '추가비용결제완료',
    ERR_IN: '오류입고', ERR_IGN: '오류무시', NOT_ARRIVED: '오류입고(미도착)', HOLD: '출고보류', CN_HOLD: '중국창고 임시보류', CANCEL: '신청취소',
    RET_REQ: '반품신청', RET_PAY_WAIT: '결제대기', RET_PAID: '결제완료', RET_DONE: '반품완료', REFUND_DONE: '반품완료(환불)',
    STOCK_REQ: '재고신청', STOCK_ERR: '오류입고', STOCK_IN: '입고완료', STOCK_READY: '사용가능', STOCK_OUT: '재고소진' };
  const GROUP = { '입출고': '입/출고', '반품': '반품관리' };
  const stName = c => ST_NAME[c] || PW.STATUS(c);
  const stGroup = c => { const g = (PW.STATUS_TABLE[c] || {}).group || ''; return GROUP[g] || g; };
  const stFull = c => '[' + stGroup(c) + '] ' + stName(c);
  const CHARGE_NAME = { SHIP: '국제 배송비용', BUY: '구매비용', EXTRA: '추가비용', CUSTOMS: '통관비용', RETURN: '반품비용' };
  const chName = t => CHARGE_NAME[t] || PW.CHARGE_TYPE[t] || t;
  const WAITPAY = ['PAY_WAIT', 'BUY_PAY_WAIT', 'EXTRA_WAIT', 'RET_PAY_WAIT'];
  const WITH = { IN_DONE: ['IN_DONE', 'PACK'], ERR_IN: ['ERR_IN', 'NOT_ARRIVED'], RET_DONE: ['RET_DONE', 'REFUND_DONE'] };   // 판에 따로 없는 상태는 이 목록에 함께
  function inState(o, key, withOld) {
    if (key === 'OUT_OLD') return PW.isOld(o) && (o.status === 'OUT_DONE' || o.status === 'EXTRA_PAID');
    if (key === 'STOCK_ALL') return o.type === 'stock';
    if (key === 'STOCK_USE') return !!o.stockOrderId;
    return (WITH[key] || [key]).indexOf(o.status) >= 0 && (withOld || !PW.isOld(o));
  }
  const cnt = key => PW.db.orders.filter(o => inState(o, key)).length;

  /* ---------- 자료 읽기 도구 ---------- */
  const mem = o => PW.member(o.memberId) || {};
  const qtySum = o => o.items.reduce((s, i) => s + (+i.qty || 0), 0);
  const cnySum = o => o.items.reduce((s, i) => s + (+i.qty || 0) * (+i.price || 0), 0);
  const yuan = n => '¥' + (Math.round(n * 100) / 100).toLocaleString('ko-KR');
  const kg = n => (Math.round((+n || 0) * 100) / 100) + '';
  const ctms = o => (o.receiver || {}).kind === 'biz' ? '사업자' : '개인';
  const centerName = o => ((PW.center(o.centerId) || {}).name || o.centerId || '').replace(/\s*센터$/, '');
  const methodName = o => (PW.METHODS[o.methodId] || {}).name || o.methodId || '';
  const addonText = o => (o.addons || []).map(a => { const m = PW.addon(a.code); return m ? m.name + (a.qty > 1 ? '×' + a.qty : '') : ''; }).filter(Boolean).join(' , ');
  const ship = o => (o.charges || []).filter(c => c.type === 'SHIP' && c.calc).pop();
  const itemNo = (o, i) => o.id + '-' + (i + 1);
  function photosOf(o, it) {
    let list = (it.photos || []).map(src => ({ src, by: '', at: it.arrivedAt || '', trk: it.tracking }));
    const trks = (PW.itemTrackings ? PW.itemTrackings(it) : [it.tracking]).concat(it.srcTracking || []).filter(Boolean).map(PW.norm);
    PW.db.packages.forEach(p => { if (trks.indexOf(PW.norm(p.tracking)) >= 0) (p.photos || []).forEach(src => list.push({ src, by: p.worker || '', at: p.at || '', trk: p.tracking })); });
    (it.errPhotos || []).forEach(src => list.push({ src, by: '', at: '', trk: it.tracking, err: true }));
    return list;
  }
  const photosOfOrder = o => o.items.reduce((a, it) => a.concat(photosOf(o, it)), []);
  const hasNodata = o => PW.db.nodata.some(n => n.orderId === o.id);
  const stateTag = o => { const g = (PW.STATUS_TABLE[o.status] || {}).group; return `<span class="tag ${g === '오류' ? 'bad' : WAITPAY.indexOf(o.status) >= 0 ? 'warn' : ['OUT_DONE', 'EXTRA_PAID', 'RET_DONE', 'REFUND_DONE', 'BUY_FINAL', 'STOCK_OUT'].indexOf(o.status) >= 0 ? 'gray' : 'ok'}">${esc(stName(o.status))}</span>`; };

  /* ---------- 검색 ---------- */
  const TEXT_KEYS = ['trk', 'ivc', 'no', 'shop', 'prono', 'en', 'login', 'name', 'cons', 'box', 'code', 'barcode', 'boxno', 'pname'];
  const SEL_KEYS = ['size', 'type', 'state', 'center', 'method', 'from', 'to', 'ware', 'ctms', 'nodata', 'stock', 'svc', 'subtrk', 'vac', 'old'];
  const has = (v, q) => String(v == null ? '' : v).toLowerCase().indexOf(String(q).toLowerCase()) >= 0;
  const hasN = (v, q) => PW.norm(v).indexOf(PW.norm(q)) >= 0;
  function match(o, p) {
    const m = mem(o), r = o.receiver || {};
    if (p.center && o.centerId !== p.center) return false;
    if (p.type && (o.type || 'delivery') !== p.type) return false;
    if (p.method && o.methodId !== p.method) return false;
    if (p.from && o.created.slice(0, 10) < p.from) return false;
    if (p.to && o.created.slice(0, 10) > p.to) return false;
    if (p.ware && PW.wareState(o) !== ({ WAIT: '입고예정', PART: '부분입고', DONE: '입고완료' })[p.ware]) return false;
    if (p.ctms && ctms(o) !== (p.ctms === 'biz' ? '사업자' : '개인')) return false;
    if (p.nodata && hasNodata(o) !== (p.nodata === 'Y')) return false;
    if (p.stock && (o.type === 'stock' || !!o.stockOrderId) !== (p.stock === 'Y')) return false;
    if (p.svc && !!o.autoPay !== (p.svc === 'A')) return false;
    if (p.vac && (!!o.vacuum || (o.addons || []).some(a => a.code === 'VACUUM')) !== (p.vac === 'Y')) return false;
    if (p.no && !(hasN(o.id, p.no) || (o.prevOrderIds || []).some(x => hasN(x, p.no)))) return false;
    if (p.ivc && !(hasN(o.krTracking, p.ivc) || (o.subTrackings || []).some(x => hasN(x.no || x, p.ivc)) || (o.cargoTrackings || []).some(x => hasN(x.no || x, p.ivc)) || hasN((o.returnInfo || {}).tracking, p.ivc))) return false;
    if (p.name && !has(m.name, p.name)) return false;
    if (p.login && !has(m.loginId, p.login)) return false;
    if (p.box && !hasN(m.box, p.box)) return false;
    if (p.cons && !(has(r.nameKo, p.cons) || has(r.nameEn, p.cons))) return false;
    const any = f => o.items.some(f);
    if (p.trk && !any(it => hasN(it.tracking, p.trk) || hasN(it.srcTracking, p.trk) || (p.subtrk === 'Y' && (it.subTrackings || []).some(s => hasN(s, p.trk))))) return false;
    if (p.shop && !any(it => has(it.shopOrderNo, p.shop))) return false;
    if (p.prono && !o.items.some((it, i) => hasN(itemNo(o, i), p.prono))) return false;
    if (p.en && !any(it => has(it.nameEn, p.en))) return false;
    if (p.pname && !any(it => has([it.name, it.color, it.size].join(' '), p.pname))) return false;
    if (p.code && !any(it => has(it.code, p.code))) return false;
    if (p.barcode && !any(it => hasN(it.barcode, p.barcode))) return false;
    if (p.boxno && !(has(o.boxNo, p.boxno) || (o.boxes || []).some(b => has(b.no, p.boxno)))) return false;
    return true;
  }
  function listOf(p) {
    const all = PW.db.orders;
    return all.map((o, i) => [o, i]).filter(([o]) => (p.state ? inState(o, p.state, p.old === '1') : (p.old === '1' || !PW.isOld(o))) && match(o, p))
      .sort((a, b) => b[0].created.localeCompare(a[0].created) || b[1] - a[1]).map(x => x[0]);
  }

  /* ---------- 팝업 부르기 ---------- */
  function pop(name, label, ...args) { if (typeof ADM.pop[name] === 'function') { ADM.pop[name](...args); return true; } toast(label + ' 팝업은 준비 중입니다'); return false; }
  /* 여러 건 저장을 한 번에: 중간에 화면을 다시 그리지 않음 */
  function batch(fn) { ADM._quiet = true; try { return fn(); } finally { ADM._quiet = false; ADM.refresh(); } }
  function report(what, done, fails) {
    toast(what + ' ' + done + '건 됨' + (fails.length ? ' · ' + fails.length + '건 안 됨: ' + fails[0] + (fails.length > 1 ? ' 외' : '') : ''), !!fails.length && !done);
  }
  /* 작은 양식 팝업. fields [{k, label, type:text|number|select|textarea|checks|note, options, value}] · onSave(값) → {ok} */
  function formModal(title, fields, onSave, opt) {
    opt = opt || {};
    const row = f => {
      const id = 'fm_' + f.k; let inp;
      if (f.type === 'select') inp = `<select data-k="${f.k}" id="${id}">${opts(f.options, f.value, f.first)}</select>`;
      else if (f.type === 'textarea') inp = `<textarea data-k="${f.k}" id="${id}" rows="3" style="width:100%">${esc(f.value || '')}</textarea>`;
      else if (f.type === 'checks') inp = f.options.map(x => `<label class="fm-ck"><input type="checkbox" data-ks="${f.k}" value="${esc(x[0])}" ${(f.value || []).indexOf(x[0]) >= 0 ? 'checked' : ''}> ${esc(x[1])}</label>`).join('');
      else if (f.type === 'note') return `<tr><td colspan="2" class="note">${f.html}</td></tr>`;
      else inp = `<input data-k="${f.k}" id="${id}" type="${f.type || 'text'}" value="${esc(f.value == null ? '' : f.value)}" style="width:${f.w || '100%'}" ${f.attr || ''}>`;
      return `<tr><th><label for="${id}">${esc(f.label)}</label></th><td>${inp}${f.hint ? ` <span class="muted">${esc(f.hint)}</span>` : ''}</td></tr>`;
    };
    const body = ADM.modal(title, `<table class="form">${fields.map(row).join('')}</table><div class="modal__foot"><button class="btn fill lg" data-save>${esc(opt.saveText || '저 장')}</button><button class="btn gray lg" data-close>닫 기</button></div>`, { width: opt.width || 620 });
    $('[data-save]', body).onclick = () => {
      const v = {}; $$('[data-k]', body).forEach(el => (v[el.dataset.k] = el.value.trim()));
      fields.filter(f => f.type === 'checks').forEach(f => (v[f.k] = $$(`[data-ks="${f.k}"]:checked`, body).map(el => el.value)));
      const r = onSave(v); if (r && r.ok === false) { toast(r.why, true); return; } ADM.closeModal(body); if (opt.done) opt.done(r, v);
    };
    return body;
  }
  function showPhotos(o, idx) {
    const it = idx == null ? null : o.items[idx];
    if (ADM.pop.photo) { ADM.pop.photo(it ? (it.tracking || o.id) : o.id); return; }
    const list = it ? photosOf(o, it) : photosOfOrder(o);
    ADM.modal('실사 이미지 — ' + (it ? (it.tracking || it.name) : o.id), list.length
      ? `<table class="list"><tr><th>번호</th><th>이미지</th><th>트래킹번호</th><th>작업자</th><th>실사일자</th></tr>${list.map((p, i) => `<tr><td>${i + 1}</td><td><a href="${esc(p.src)}" target="_blank" rel="noopener"><img class="ph-big" src="${esc(p.src)}" alt="실사 사진 ${i + 1}"></a></td><td class="mono">${esc(p.trk || '')}${p.err ? ' <span class="tag bad">오류</span>' : ''}</td><td>${esc(p.by)}</td><td>${esc(p.at)}</td></tr>`).join('')}</table>`
      : '<p class="empty">올라온 실사 사진이 없습니다.</p>', { width: 860 });
  }
  const camera = (o, idx) => { const n = (idx == null ? photosOfOrder(o) : photosOf(o, o.items[idx])).length; return n ? `<button class="cam" data-act="photo" data-id="${o.id}" ${idx == null ? '' : `data-idx="${idx}"`} title="실사 사진 ${n}장">📷${n}</button>` : ''; };

  /* ---------- 주문 한 건 처리 ---------- */
  function moveState(o, to, notify, memo) {
    if (o.status === to) return { ok: false, why: '이미 ' + stName(to) + ' 입니다 (' + o.id + ')' };
    if (to === 'OUT_DONE') {
      if (!o.krTracking) return { ok: false, why: '국내 운송장 번호가 없습니다 (' + o.id + ')' };
      if (PW.due(o) > 0) return { ok: false, why: '결제 안 된 비용이 있습니다 (' + o.id + ')' };
      if (o.status === 'PAID') { const a = PW.setStatus(o.id, 'OUT_READY', me(), { notify: false }); if (!a.ok) return a; }
    }
    if (to === 'RET_DONE' && !(o.returnInfo || {}).tracking) return { ok: false, why: '반품 송장번호를 먼저 등록해 주십시오 (' + o.id + ')' };
    if (to === 'IN_PROG' && o.status === 'BUY_DONE' && o.items.some(i => !i.tracking)) return { ok: false, why: '상품의 트래킹번호를 먼저 넣어 주십시오 (' + o.id + ')' };
    const r = PW.setStatus(o.id, to, me(), { notify: !!notify, memo: memo || '' });
    if (!r.ok) r.why += ' (' + o.id + ')';
    return r;
  }
  function payBank(o) { if (!confirm(o.id + ' 미입금 ' + won(PW.due(o)) + ' 을 무통장 입금으로 처리하시겠습니까?')) return; const r = PW.pay(o.id, { method: 'bank', actor: me(), depositor: mem(o).name }); if (ADM.say(r)) toast('무통장 처리했습니다 · ' + won(r.amount)); }
  function chargeReset(o) {
    if (ADM.pop.chargeReset) return ADM.pop.chargeReset(o.id);
    const open = PW.openCharges(o); if (!open.length) return toast('결제 전인 비용이 없습니다', true);
    if (!confirm('선택 비용을 리셋하시겠습니까?\n' + open.map(c => chName(c.type) + ' ' + won(c.amount)).join(', '))) return;
    batch(() => open.forEach(c => PW.cancelCharge(o.id, c.id, me(), '비용 리셋'))); toast('비용을 리셋했습니다');
  }
  function copyOrder(o) {
    if (ADM.pop.orderCopy) return ADM.pop.orderCopy(o.id);
    if (!confirm(o.id + ' 주문을 복사하시겠습니까? (임시저장으로 생기고 송장번호는 비워집니다)')) return;
    const r = PW.copyOrder(o.id, me()); if (ADM.say(r)) toast('복사했습니다 · 새 주문 ' + r.id);
  }
  function returnTracking(o) {
    const ri = o.returnInfo || {};
    formModal('반품 운송장 등록 - ' + o.id, [
      { k: 'carrier', label: '중국 택배사', type: 'select', options: PW.CN_CARRIERS, value: ri.carrier || PW.CN_CARRIERS[0] },
      { k: 'no', label: '반품 운송장번호', value: ri.tracking || '' }
    ], v => PW.setReturnTracking(o.id, v.carrier, v.no, me()), { done: () => toast('반품 운송장을 등록했습니다') });
  }
  function refundDone(o) {
    formModal('환불완료 - ' + o.id, [
      { k: 'amount', label: '예치금으로 돌려줄 금액(₩)', type: 'number', value: 0, hint: '판매자 환불을 회원 예치금으로 넣을 때만 적습니다' }
    ], v => PW.refundReturn(o.id, v.amount, me()), { done: () => toast('환불완료로 넘겼습니다') });
  }
  function returnForm(o, idxs) {
    const m = mem(o);
    formModal('반품하기 - ' + o.id + ' (상품 ' + idxs.length + '줄)', [
      { k: 'way', label: '반품방법', type: 'select', options: PW.RETURN_WAYS, value: PW.RETURN_WAYS[3] },
      { k: 'reason', label: '반품 사유' },
      { k: 'rname', label: '반품처 이름' }, { k: 'rphone', label: '연락처' }, { k: 'rzip', label: '우편번호', w: '120px' }, { k: 'raddr', label: '주소' },
      { k: 'memo', label: '센터 요청사항', type: 'textarea' },
      { type: 'note', k: '_', html: '회원 ' + esc(m.name || '') + ' 의 반품대행 주문이 새로 생깁니다. 일부만 반품하면 그 상품 줄은 이 주문에서 빠집니다.' }
    ], v => PW.requestReturn(o.id, idxs, { way: v.way, reason: v.reason, receiver: { name: v.rname, phone: v.rphone, zip: v.rzip, addr: v.raddr }, memo: v.memo }, me()),
    { done: r => { toast('반품 주문 ' + r.id + ' 을 만들었습니다'); ADM.go('order/view', { id: r.id }); } });
  }
  function returnInfoForm(o) {
    const ri = o.returnInfo || {}, rc = ri.receiver || {};
    formModal('반품정보 변경 - ' + o.id, [
      { k: 'way', label: '반품방법', type: 'select', options: PW.RETURN_WAYS, value: ri.way },
      { k: 'reason', label: '반품 사유', value: ri.reason },
      { k: 'rname', label: '반품처 이름', value: rc.name }, { k: 'rphone', label: '연락처', value: rc.phone }, { k: 'rzip', label: '우편번호', value: rc.zip, w: '120px' }, { k: 'raddr', label: '주소', value: rc.addr },
      { k: 'memo', label: '센터 요청사항', type: 'textarea', value: ri.memo }
    ], v => PW.setReturnInfo(o.id, { way: v.way, reason: v.reason, receiver: { name: v.rname, phone: v.rphone, zip: v.rzip, addr: v.raddr }, memo: v.memo }, me()), { done: () => toast('반품정보를 바꿨습니다') });
  }
  ADM.pop.stockShip = ADM.pop.stockShip || function (id) {
    const o = PW.order(id); if (!o) return;
    const body = ADM.modal('재고 배송 신청 - ' + o.id, `<table class="list"><tr><th>상품</th><th>바코드번호</th><th>랙</th><th>남은 수량</th><th>보낼 수량</th></tr>${o.items.map((it, i) => `<tr><td class="l">${esc(it.name || it.nameEn)}</td><td class="mono">${esc(it.barcode || '')}</td><td>${esc(it.rack || o.rack || '')}</td><td class="r">${num(it.remain)}</td><td><input type="number" min="0" max="${+it.remain || 0}" value="0" data-q="${i}" style="width:80px"></td></tr>`).join('')}</table>
      <table class="form" style="margin-top:10px"><tr><th>운송방식</th><td><select data-k="method">${opts(Object.keys(PW.METHODS).map(k => [k, PW.METHODS[k].name]), o.methodId)}</select></td></tr>
      <tr><th>받을 곳</th><td><select data-k="dest">${opts(Object.keys(PW.DEST).map(k => [k, PW.DEST[k]]), 'HOME')}</select> <input data-k="centerName" placeholder="물류센터 이름(직출고일 때)" style="width:220px"></td></tr>
      <tr><th>센터 요청사항</th><td><input data-k="memo" style="width:100%"></td></tr></table>
      <p class="note">수취인은 회원 기본 주소로 들어갑니다. 신청하면 입고완료 상태의 배송 주문이 새로 생기고 재고 수량이 줄어듭니다.</p>
      <div class="modal__foot"><button class="btn fill lg" data-save>배송 신청</button><button class="btn gray lg" data-close>닫 기</button></div>`, { width: 760 });
    $('[data-save]', body).onclick = () => {
      const g = k => $(`[data-k="${k}"]`, body).value.trim(), lines = $$('[data-q]', body).map(el => ({ idx: +el.dataset.q, qty: +el.value || 0 }));
      const dest = g('dest') === 'HOME' ? null : { type: g('dest'), centerName: g('centerName'), bookingDate: '', memo: '' };
      const r = PW.shipFromStock(o.id, lines, { methodId: g('method'), dest, centerMemo: g('memo') }, me());
      if (!ADM.say(r)) return; ADM.closeModal(body); toast('배송 주문 ' + r.id + ' 을 만들었습니다');
    };
  };

  /* ---------- 줄 단추 (상태마다 다름 — 아름 2-5 표) ---------- */
  const B = (label, act, o, cls, extra) => `<button class="btn ${cls || ''}" data-act="${act}" data-id="${o.id}" ${extra || ''}>${esc(label)}</button>`;
  function rowBtns(o) {
    const s = o.status, b = [], buy = o.type === 'buy', open = PW.openCharges(o), hasCh = t => open.some(c => c.type === t), on = list => list.indexOf(s) >= 0;
    if (o.type !== 'return' && o.type !== 'stock') b.push(B('주문복사', 'copy', o, 'green'));
    if (on(['REQ', 'IN_PROG', 'IN_DONE'])) b.push(B('묶음', 'merge', o), B('나눔', 'split', o));
    if (on(['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'ERR_IN', 'NOT_ARRIVED', 'CANCEL', 'BUY_QUOTE', 'RET_REQ', 'STOCK_REQ'])) b.push(B('삭제', 'del', o, 'red'));
    b.push(B('주문 문의', 'chat', o));
    if (buy && on(['BUY_PAID', 'BUY_DONE', 'IN_PROG', 'IN_DONE', 'ERR_IN'])) b.push(B('구매전체환불', 'refundBuy', o, 'red fillred'));
    if (on(['BUY_QUOTE', 'BUY_PAY_WAIT'])) b.push(B('구매비용', 'buyCharge', o, 'pink'));
    if (on(['IN_PROG', 'IN_DONE', 'PACK'])) b.push(B('배송비용', 'shipCharge', o, 'pink'));
    if (on(['RET_REQ', 'RET_PAY_WAIT'])) b.push(B('반품비용', 'returnCharge', o, 'pink'));
    if (on(['OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID'])) b.push(B('추가비용', 'extraCharge', o, 'pink'));
    if (on(['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'PACK', 'PAID', 'OUT_READY', 'BUY_QUOTE', 'BUY_PAY_WAIT', 'BUY_PAID', 'BUY_DONE', 'RET_REQ', 'CN_HOLD', 'NOT_ARRIVED'])) b.push(B('수취인수정', 'consignee', o));
    if (o.type === 'return' && on(['RET_REQ', 'RET_PAY_WAIT', 'RET_PAID'])) b.push(B('반품정보', 'retInfo', o));
    if (open.length) {
      const nm = hasCh('SHIP') ? '국제 배송비용' : hasCh('BUY') ? '구매비용' : hasCh('RETURN') ? '반품비용' : hasCh('CUSTOMS') ? '통관비용' : '추가비용';
      b.push(B(nm + ' 리셋', 'reset', o, 'red'), B(nm + ' 무통장 처리', 'bank', o, 'green'));
    }
    if (on(['BUY_PAID', 'PAID'])) b.push(B('결제취소', 'payDetail', o, 'red'));
    if (on(['IN_DONE', 'PACK', 'PAY_WAIT', 'PAID', 'OUT_READY', 'OUT_DONE', 'EXTRA_WAIT', 'HOLD', 'STOCK_IN', 'STOCK_READY', 'STOCK_OUT'])) b.push(B('운송장등록', 'ivcNo', o));
    if (on(['PAY_WAIT', 'PAID', 'OUT_READY'])) b.push(B('운송장 박스수 변경', 'subIvc', o), B('서브운송장 수정', 'subIvc', o));
    if (on(['REQ', 'IN_PROG', 'IN_DONE', 'PACK', 'PAY_WAIT', 'PAID', 'OUT_READY', 'OUT_DONE', 'STOCK_IN', 'STOCK_READY', 'STOCK_OUT'])) b.push(B('화물운송장등록', 'cargoIvc', o));
    if (o.krTracking) b.push(B('통관조회', 'customs', o, 'gray'));
    /* 아름에 없는 것은 끝에 */
    if (on(['RET_PAID', 'RET_DONE'])) b.push(B('반품 운송장등록', 'retTrk', o));
    if (s === 'RET_PAID') b.push(B('반품완료', 'retDone', o, 'fill'));
    if (s === 'RET_DONE') b.push(B('환불완료', 'refundDone', o, 'fill'));
    if (s === 'STOCK_READY') b.push(B('재고 배송신청', 'stockShip', o, 'fill'));
    if (on(['OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID'])) b.push(B('통관비용', 'customsCharge', o, 'pink'));
    if (on(['IN_DONE', 'PACK', 'PAID', 'OUT_READY', 'OUT_DONE'])) b.push(B('운송장출력', 'ivcPrint', o, 'gray'));
    b.push(B('고객메모', 'custMemo', o, 'gray'), B('랙발행', 'rackIssue', o, 'gray'));
    const next = (PW.STATUS_TABLE[s] || {}).next || [];
    const sel = `<select class="rowstate" data-chg="rowstate" data-id="${o.id}" aria-label="${o.id} 주문상태 변경"><option value="">${esc(stName(s))}</option>${next.map(c => `<option value="${c}">${esc(stFull(c))}</option>`).join('')}</select>`;
    return `<div class="ol-btns">${b.join('')}</div>${sel}`;
  }

  /* ---------- ＋ 펼침: 상품 줄 (아름 OrderPro_S) ---------- */
  const ITEM_STATES = ['WAIT', 'CENTER', 'ARRIVED', 'PART', 'ERR', 'SOLDOUT', 'DISCARD'];
  const usdOf = cny => (Math.round(cny * PW.db.settings.fx.CNY / (PW.db.settings.fx.USD || 1380) * 100) / 100).toFixed(2);
  const y2 = n => '¥' + (+n || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const ndNo = (o, it) => { const i = PW.db.nodata.findIndex(n => n.orderId === o.id && it.tracking && PW.norm(n.tracking) === PW.norm(it.tracking)); return i < 0 ? 0 : i + 1; };
  const trkLink = t => `https://www.baidu.com/s?wd=${encodeURIComponent(t)}`;
  function itemsBlock(o) {
    const rows = o.items.map((it, i) => {
      const subs = it.subTrackings || [], arr = (it.arrivedSubs || []).map(PW.norm), nd = ndNo(o, it), nph = photosOf(o, it).length, sum = (+it.price || 0) * (+it.qty || 0);
      const arrived = it.state === 'ARRIVED';
      const trk = it.tracking && it.state !== 'WAIT'
        ? `<b class="blue mono">[${esc(it.tracking)}]</b> <a class="blue bold" href="${trkLink(it.tracking)}" target="_blank" rel="noopener">[조회]</a>`
        : it.srcTracking ? `<span class="mono muted">[재고 ${esc(it.srcTracking)}]</span>`
          : `<input class="mono" data-trk="${i}" value="${esc(it.tracking || '')}" aria-label="트래킹번호" style="width:130px"> <button class="btn" data-act="trkSave" data-id="${o.id}" data-idx="${i}">트래킹저장</button>${it.tracking ? `<div><a class="blue bold" href="${trkLink(it.tracking)}" target="_blank" rel="noopener">[조회]</a></div>` : ''}`;
      return `<tr>
        <td><label><input type="checkbox" class="ick" value="${i}"> ${esc(itemNo(o, i))}</label>${nd ? `<div class="red bold">[노데이터${nd}]</div>` : ''}<div class="ol-btns"><button class="btn green" data-act="proLog" data-id="${o.id}" data-idx="${i}">상품로그</button><button class="btn" data-act="proEdit" data-id="${o.id}" data-idx="${i}">수정</button></div><div class="ol-btns"><button class="btn pink" data-act="subTrk" data-id="${o.id}" data-idx="${i}">Sub Tracking 등록</button></div></td>
        <td>${it.img ? `<img class="ph" src="${esc(it.img)}" alt="">` : '<span class="ph ph--none">사진 없음</span>'}</td>
        <td class="l">[${esc(it.category || '')}]<br>${it.url ? `<a class="blue" href="${esc(it.url)}" target="_blank" rel="noopener">${esc(it.name || it.nameEn)}</a>` : `<span class="blue">${esc(it.name || it.nameEn)}</span>`}${it.nameEn && it.name ? `<div class="muted">${esc(it.nameEn)}</div>` : ''}${it.errReason ? `<div class="red">오류: ${esc(it.errReason)}${it.errMemo ? ' · ' + esc(it.errMemo) : ''}</div>` : ''}</td>
        <td>[${esc(it.shop || it.brand || '')}]<br>${esc(it.code || it.barcode || '')}</td>
        <td>${trk}${subs.length ? `<div class="mono muted">[Sub Tracking] ${subs.map(s => esc(s) + (arr.indexOf(PW.norm(s)) >= 0 ? '✓' : '')).join(', ')}</div>` : ''}
          <div><button class="btn green" data-act="photo" data-id="${o.id}" data-idx="${i}">실사보기${nph ? ' 📷' + nph : ''}</button></div>
          <div><input data-ono="${i}" value="${esc(it.shopOrderNo || '')}" placeholder="오더번호 입력" aria-label="오더번호" style="width:130px"></div><div><button class="btn" data-act="onoSave" data-id="${o.id}" data-idx="${i}">오더번호저장</button></div></td>
        <td>[${esc(it.color || '')}]<br><b>${esc(it.size || '')}</b></td>
        <td class="r">${y2(it.price)} * <b class="blue">${num(it.qty)}</b><br><b>${y2(sum)}</b> ( $ ${usdOf(sum)} )${o.type === 'stock' ? `<div class="red">남은 수량 ${num(it.remain)}</div>` : ''}</td>
        <td>[${esc(it.rack || o.rack || '')}]<br><span class="muted">${esc(it.prevRack || '')}</span></td>
        <td><b class="${it.state === 'ERR' ? 'red' : arrived ? 'blue' : ''}">${esc(PW.ITEM_STATE[it.state] || it.state)}</b><br><select data-chg="itemstate" data-id="${o.id}" data-idx="${i}" aria-label="상품 입고상태">${opts(ITEM_STATES.map(k => [k, PW.ITEM_STATE[k]]), it.state)}</select>${it.arrivedAt ? `<div class="bold">[ ${esc(it.arrivedAt.slice(0, 10))} ]</div>` : ''}</td>
      </tr><tr class="imemo"><td></td><td colspan="8" class="l"><span class="imemo__h">상품 메모</span> : <input data-imemo="${i}" value="${esc(it.memo || '')}" aria-label="상품 메모" style="width:76%"> <button class="btn" data-act="imemoSave" data-id="${o.id}" data-idx="${i}">등록</button></td></tr>`;
    }).join('');
    return `<table class="list ol-items" data-items="${o.id}"><tr><th><label><input type="checkbox" data-iall> 번호</label></th><th></th><th>[통관품목]<br>상품명</th><th>[브랜드/셀러]<br>상품코드</th><th>[Tracking No]<br>Order No</th><th>[색상]<br>사이즈</th><th>단가 * 수량<br>총액</th><th>[랙번호]<br>이전 랙번호</th><th>-</th></tr>${rows}
      <tr class="imemo"><td colspan="9" class="l"><button class="plus" data-act="toggle" data-id="${o.id}" title="접기">－</button> <select data-istate="${o.id}" aria-label="선택 상품 상태변경">${opts(ITEM_STATES.map(k => [k, PW.ITEM_STATE[k]]), '', '= 상태변경')}</select> <button class="btn" data-act="itemsState" data-id="${o.id}">상태변경</button></td></tr></table>`;
  }

  /* ---------- 목록 한 줄 (아름 Order_L 11칸) ---------- */
  const pcccOk = r => r.kind === 'biz' ? '' : /^P\d{12}$/i.test(r.pccc || '') ? '유효' : '불일치';
  function row(o, open) {
    const m = mem(o), r = o.receiver || {}, sh = ship(o), dest = PW.destText(o), v = pcccOk(r);
    const kind = PW.orderKind ? PW.orderKind(o) : '배송대행', cny = cnySum(o), nph = photosOfOrder(o).length;
    const pays = (o.charges || []).map(c => `<button class="paybtn ${c.state === 'PAID' ? 'paid' : ''}" data-act="payDetail" data-id="${o.id}">${esc(chName(c.type))}(${c.state === 'PAID' ? '결제완료' : '미입금'})<br>${won(c.amount).replace('₩', '￦')}</button>`).join('');
    const weight = sh ? `<div class="muted">${kg(sh.calc.applyW)}${esc(sh.calc.unit)} (실 ${kg(sh.calc.realW)} / 부피 ${kg(sh.calc.volW)})</div>` : '';
    const prev = (o.prevOrderIds || []).map(x => PW.order(x) ? `<a href="#/order/view?id=${esc(x)}">${esc(x)}</a>` : `<span class="blue">${esc(x)}</span>`).join('<br>');
    const mreq = o.mergeReq ? `<div class="ol-mreq"><span class="tag warn">합배송 신청</span><br><span class="muted">${(o.mergeReq.ids || []).map(esc).join(', ')}</span><br>${B('묶음', 'mergeReq', o, 'fill')}</div>` : '';
    const cargo = (o.cargoTrackings || []).map(x => esc(x.no || x)).join(', ');
    const ware = PW.wareState(o), old = inState(o, 'OUT_OLD');
    const cls = (ware === '입고완료' && ['IN_DONE', 'PACK'].indexOf(o.status) >= 0 ? 'ol-in ' : '');
    const head = `<tr class="ol-row ${cls}" data-row="${o.id}">
      <td class="ol-no"><label><input type="checkbox" class="ck" value="${o.id}" aria-label="${o.id} 고르기"> <b class="ono">${esc(o.id)}</b></label>${o.type === 'return' || o.stockOrderId ? `<div class="muted">구매주문번호 :<br><span class="red">${(o.prevOrderIds || []).map(esc).join('<br>')}</span></div>` : ''}
        <div><button class="plus" data-act="toggle" data-id="${o.id}" aria-expanded="${open}" title="상품 ${open ? '접기' : '펼치기'}">${open ? '－' : '＋'}</button></div>
        <div class="ol-btns"><a class="btn gray" href="#/order/view?id=${o.id}">주문보기</a>${B('주문로그', 'orderLog', o, 'green')}</div>${nph ? `<div>${camera(o)}</div>` : ''}</td>
      <td><span class="muted">${esc(kind)}</span><br><b>${esc(centerName(o))} / ${esc(methodName(o))}</b><br><b class="${o.autoPay ? 'blue' : 'red'}">${o.autoPay ? '자동결제' : '수동결제'}</b>${dest ? `<div><span class="tag">${esc(dest)}</span></div>` : ''}${o.taxInvoice && o.taxInvoice.req ? '<div><span class="tag warn">세금계산서 요청</span></div>' : ''}</td>
      <td><b class="blue">${esc(m.name || '')} (${esc(m.box || '')})</b><br>${esc(r.nameKo || r.nameEn || '')} (${ctms(o)}/${v === '불일치' ? '<span class="red">불일치</span>' : v})</td>
      <td>${prev}${mreq}</td>
      <td>${o.items.filter(i => i.tracking || i.srcTracking).length}<br>${PW.arrived(o)}</td>
      <td class="r"><b class="red">${num(qtySum(o))} / ${y2(cny)}</b><br>( $ ${usdOf(cny)} )</td>
      <td>${pays}${weight}</td>
      <td>${o.krTracking ? `<button class="link mono" data-act="customs" data-id="${o.id}" title="${esc(o.krCarrier || '')}">${esc(o.krTracking)}</button>` : ''}${(o.subTrackings || []).length ? `<div class="muted mono">${o.subTrackings.map(x => esc(x.no || x)).join('<br>')}</div>` : ''}${cargo ? `<div class="mono">${esc(o.cargoCarrier || '화물')} ${cargo}</div>` : ''}${(o.returnInfo || {}).tracking ? `<div class="mono">반품 ${esc(o.returnInfo.tracking)}</div>` : ''}
        <div class="muted">${esc((o.shippedAt || '').slice(0, 10))}</div><div>${esc(o.rack || '')}</div>
        <div class="ol-boxn">박스 수 : <select data-chg="box" data-id="${o.id}" aria-label="${o.id} 박스 수">${opts(Array.from({ length: 20 }, (_, i) => i + 1), PW.boxCount ? PW.boxCount(o) : 1)}</select></div></td>
      <td><span class="${ware === '입고완료' ? 'blue' : ware === '입고예정' ? 'muted' : ''}">${ware}</span><br><b>${esc(old ? '출고완료 30일후' : stName(o.status))}</b>${o.stockOrderId || o.type === 'stock' ? '<br><b class="red">재고주문건</b>' : ''}${o.holdReason && o.status === 'HOLD' ? `<div class="muted">${esc(o.holdReason)}</div>` : ''}${o.cancelReason && o.status === 'CANCEL' ? `<div class="muted">${esc(o.cancelReason)}</div>` : ''}</td>
      <td class="ol-dt">${esc(o.created)}<br>${esc(o.updated || '')}</td>
      <td class="ol-act" rowspan="2">${rowBtns(o)}</td></tr>`;
    const sub = `<tr class="sub ${cls}"><td></td><td colspan="9">
      <div class="ol-sub"><span>부가서비스</span>: <b>${esc(addonText(o))}</b></div>
      <div class="ol-sub"><span>물류센터 요청사항</span>: ${esc(o.centerMemo || '')}</div>
      <div class="ol-sub"><span>관리자 메모</span>: <input data-memo="${o.id}" value="${esc(o.adminMemo || '')}" aria-label="${o.id} 관리자 메모"> <button class="btn" data-act="memoSave" data-id="${o.id}">등록</button></div>
      ${open ? itemsBlock(o) : ''}</td></tr>`;
    return head + sub;
  }

  /* ---------- 목록 아래 일괄 줄 (아름 2-6) ---------- */
  function bulkBar(p) {
    const st = p.state, real = st && PW.STATUS_TABLE[st];
    const next = real ? real.next : st ? [] : Object.keys(PW.STATUS_TABLE);
    const b = [`<select data-bulk="to" aria-label="바꿀 상태"><option value="">= 상태변경</option>${next.map(c => `<option value="${c}">${esc(stFull(c))}</option>`).join('')}</select>`,
      `<select data-bulk="sms" aria-label="SMS 발송"><option value="N">SMS 발송안함</option><option value="Y">SMS 발송</option></select>`,
      `<button class="btn" data-act="bulkState">상태변경</button>`];
    if (!st || WAITPAY.indexOf(st) >= 0) b.push('<button class="btn pink" data-act="bulkReq">입금요청</button>', '<button class="btn green" data-act="bulkPay">예치금 결제</button>');
    if (st === 'OUT_DONE' || st === 'OUT_OLD') b.push('<button class="btn red" data-act="bulkOutCancel">출고취소</button>');
    if (st === 'BUY_DONE') b.push('<button class="btn fill" data-act="bulkMove">배송전환</button>');
    b.push('<button class="btn red" data-act="bulkDel" title="임시저장·신청취소 주문만 지워집니다">삭제</button>');
    return `<div class="btnrow ol-bulk">${b.join('')}</div>`;
  }

  /* ---------- 화면: 주문전체 ---------- */
  function searchBox(p) {
    const S = PW.db.settings, t = (k, label, cls) => `<label>${label}<input data-s="${k}" value="${esc(p[k] || '')}" class="${cls || ''}"></label>`;
    const s = (k, label, list, first, cls) => `<label>${label}<select data-s="${k}" class="${cls || ''}">${opts(list, p[k], first)}</select></label>`;
    const states = BOARD.map(([g, , list]) => list.map(([k, n]) => `<option value="${k}" ${p.state === k ? 'selected' : ''}>[${g}] ${n}</option>`).join('')).join('');
    const yn = [['Y', '예'], ['N', '아니오']];
    const extraOn = ['login', 'en', 'pname', 'code', 'barcode', 'boxno', 'vac', 'nodata', 'stock', 'svc', 'old'].some(k => p[k]);
    return `<form class="search" id="olSearch">
      <label>page<select data-s="size" class="w-s">${opts([10, 20, 30, 40, 50, 60, 70, 80, 90, 100], +p.size || 20)}</select></label>
      ${s('center', '센터', S.centers.map(c => [c.id, '[중국] ' + c.name.replace(/\s*센터$/, '')]), '= 선택')}
      <label>주문상태<select data-s="state"><option value="">= 선택</option>${states}</select></label>
      ${s('type', '신청구분', [['delivery', '배송대행'], ['buy', '구매대행'], ['return', '반품대행'], ['stock', '재고관리']], '= 선택', 'w-s')}
      ${s('method', '운송방식', Object.keys(PW.METHODS).map(k => [k, PW.METHODS[k].name]), '= 선택', 'w-s')}
      ${s('ware', '입고상태', [['WAIT', '입고예정'], ['PART', '부분입고'], ['DONE', '입고완료']], '= 선택', 'w-s')}
      ${t('no', '주문번호', 'w-s')}${t('ivc', '운송장번호')}${t('name', '회원명', 'w-s')}${t('box', '사서함', 'w-s')}${t('cons', '수취인', 'w-s')}
      ${s('ctms', '통관구분', [['person', '개인'], ['biz', '사업자']], '= 선택', 'w-s')}
      ${t('prono', '상품번호', 'w-s')}${t('trk', '트래킹번호')}${t('shop', '샵오더번호')}
      ${s('subtrk', '서브트래킹', [['Y', '포함']], '= 전체', 'w-s')}
      <button type="submit" class="btn fill">검색</button>
      <span class="ol-brk"></span>
      <span class="ol-date">일자 <input type="date" data-s="from" value="${esc(p.from || '')}" aria-label="시작일"><button type="button" class="xbtn" data-act="clr" data-k="from" title="지우기">×</button> ~ <input type="date" data-s="to" value="${esc(p.to || '')}" aria-label="종료일"><button type="button" class="xbtn" data-act="clr" data-k="to" title="지우기">×</button></span>
      <details class="ol-more" ${extraOn ? 'open' : ''}><summary>추가 검색</summary><div class="ol-more__in">
        ${t('login', '아이디', 'w-s')}${t('en', '영문상품')}${t('pname', '상품명(옵션포함)', 'w-l')}${t('code', '자체관리코드')}${t('barcode', '바코드번호')}${t('boxno', '箱号', 'w-s')}
        ${s('vac', '진공포장팩', yn, '= 선택', 'w-s')}${s('nodata', '노데이터구분', yn, '= 선택', 'w-s')}${s('stock', '재고구분', yn, '= 선택', 'w-s')}${s('svc', '결제방식', [['A', '자동결제'], ['M', '수동결제']], '= 선택', 'w-s')}${s('old', '끝난 지 5일 넘은 주문', [['1', '포함']], '= 숨김')}
      </div></details></form>`;
  }
  let lastList = '';
  function renderList(p) {
    const boardOn = p.bd !== '0'; lastList = location.hash && location.hash.indexOf('order/view') < 0 ? location.hash : lastList;
    const board = boardOn ? `<div class="board">${BOARD.map(([g, ic, list]) => `<div class="board__col"><h3><i class="bd-ic" aria-hidden="true">${ic}</i> ${g}</h3>${list.map(([k, n]) => `<a href="#/order/all?state=${k}" data-state="${k}" class="${p.state === k ? 'on' : ''}"${k === 'OUT_OLD' ? ` title="끝난 지 ${PW.HIDE_DAYS}일 넘어 기본 목록에서 빠진 주문"` : ''}><span>${n}</span><b>${num(cnt(k))}</b></a>`).join('')}</div>`).join('')}</div>` : '';
    const size = +p.size || 20, list = listOf(p), pg = ADM.paginate(list, p.page, size);
    const openAll = p.open === 'all' || !!(p.trk || p.prono), openIds = (p.open || '').split(',');
    const rows = pg.rows.map(o => row(o, openAll || openIds.indexOf(o.id) >= 0)).join('');
    const mani = ['PAID', 'OUT_READY'].indexOf(p.state) >= 0 ? '<button class="btn" data-act="mani">매니패스트</button>' : '';
    return `${board}<div class="ol-fold"><button class="btn gray" data-act="foldBoard">${boardOn ? '× close' : '▼ 상태판 열기'}</button></div>
      <div class="btnrow between"><span class="btnrow"><button class="btn" data-act="scanIn">입고스캔</button></span>
        <span class="btnrow">${mani}<button class="btn" data-act="labelPrint">접수라벨출력</button><button class="btn" data-act="cargoUpload">화물운송장 업로드</button><button class="btn" data-act="ivcUpload">운송장업로드</button><button class="btn green" data-act="excel">엑셀다운로드</button><button class="btn green" data-act="excelPro">상품정보다운로드</button></span></div>
      ${searchBox(p)}
      <div class="btnrow ol-open"><button class="btn" data-act="openAll">${p.open === 'all' ? '상품전체닫기' : '상품전체펼쳐보기'}</button><button class="btn pink" data-act="oldMove">출고완료1개월이동</button></div>
      <div class="tablewrap"><table class="list ol-list"><thead><tr><th><label><input type="checkbox" data-all aria-label="전체 고르기"> 주문번호</label></th><th>신청구분<br>운송방식<br>출고여부</th><th>회원명<br>수취인</th><th>이전 주문번호</th><th>트래킹수<br>입고수</th><th>수량<br>총액</th><th>결제금액(무게)</th><th>운송장번호<br>출고일자<br>랙번호</th><th>입고상태<br>진행상태</th><th>등록일<br>수정일</th><th>-</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="11" class="empty">조건에 맞는 주문이 없습니다.</td></tr>`}</tbody></table></div>
      <div class="ol-foot">${bulkBar(p)}${pg.html}</div>`;
  }

  function excelRows(list) {
    const head = ['주문번호', '주문구분', '주문상태', '상품입고', '센터', '운송방식', '결제방식', '사서함', '회원명', '아이디', '수취인', '통관구분', '통관번호', '연락처', '우편번호', '주소', '받을 곳', '상품 줄', '수량', '총액(¥)', '결제금액(₩)', '미입금(₩)', '실제무게', '부피무게', '적용무게', '박스 수', '택배사', '운송장번호', '출고일', '랙', '부가서비스', '물류센터요청사항', '관리자메모', '등록일', '수정일'];
    return [head].concat(list.map(o => { const m = mem(o), r = o.receiver || {}, sh = ship(o);
      return [o.id, PW.orderKind(o), stName(o.status), PW.wareState(o), centerName(o), methodName(o), o.autoPay ? '자동결제' : '수동결제', m.box, m.name, m.loginId, r.nameKo, ctms(o), r.kind === 'biz' ? r.bizNo : r.pccc, r.phone, r.zip, r.addr, PW.destText(o), o.items.length, qtySum(o), cnySum(o), (o.fees || {}).total || 0, PW.due(o), sh ? sh.calc.realW : '', sh ? sh.calc.volW : '', sh ? sh.calc.applyW : '', PW.boxCount(o), o.krCarrier, o.krTracking, o.shippedAt, o.rack, addonText(o), o.centerMemo, o.adminMemo, o.created, o.updated]; }));
  }
  function excelProRows(list) {
    const rows = [['주문번호', '상품번호', '주문상태', '사서함', '회원명', '통관품목', '상품명', '영문상품', '색상', '사이즈', '수량', '단가(¥)', '총액(¥)', '쇼핑몰', '오더넘버', '택배사', '트래킹번호', '서브 트래킹', '바코드번호', '랙', '입고상태', '입고일', '입고무게', '착불(¥)', '상품 메모']];
    list.forEach(o => o.items.forEach((it, i) => rows.push([o.id, itemNo(o, i), stName(o.status), mem(o).box, mem(o).name, it.category, it.name, it.nameEn, it.color, it.size, it.qty, it.price, (+it.qty || 0) * (+it.price || 0), it.shop, it.shopOrderNo, it.carrier, it.tracking || it.srcTracking, (it.subTrackings || []).join(' '), it.barcode, it.rack || o.rack, PW.ITEM_STATE[it.state] || it.state, it.arrivedAt, it.inWeight, it.cod, it.memo])));
    return rows;
  }

  function afterList(p, root, screenId) {
    const checked = () => $$('.ck:checked', root).map(el => PW.order(el.value)).filter(Boolean);
    const need = () => { const l = checked(); if (!l.length) toast('주문을 먼저 골라 주십시오', true); return l; };
    const go = patch => ADM.go(screenId, Object.assign({}, p, patch));
    $('#olSearch', root).onsubmit = e => {
      e.preventDefault(); const q = { bd: p.bd, open: p.open === 'all' ? 'all' : '' };
      $$('[data-s]', root).forEach(el => (q[el.dataset.s] = el.value.trim())); if (q.size === '20') q.size = '';
      ADM.go(screenId, q);
    };
    $$('[data-all]', root).forEach(a => (a.onchange = () => { $$('.ck', root).forEach(c => (c.checked = a.checked)); $$('[data-all]', root).forEach(x => (x.checked = a.checked)); }));
    $$('[data-state]', root).forEach(a => (a.onclick = e => { e.preventDefault(); ADM.go(screenId, { state: a.dataset.state, size: p.size, bd: p.bd }); }));
    root.onchange = e => {
      const el = e.target, k = el.dataset.chg; if (el.dataset.iall !== undefined) { $$('.ick', el.closest('table')).forEach(c => (c.checked = el.checked)); return; }
      if (!k) { if (el.dataset.bulk) $$(`[data-bulk="${el.dataset.bulk}"]`, root).forEach(x => (x.value = el.value)); return; }
      const o = PW.order(el.dataset.id); if (!o) return;
      if (k === 'box') { if (ADM.say(PW.setBoxCount(o.id, el.value, me()))) toast(o.id + ' 박스 수 ' + el.value + '개'); }
      if (k === 'itemstate') { const r = PW.setItemState(o.id, +el.dataset.idx, el.value, me()); if (ADM.say(r)) toast('상품 입고상태를 바꿨습니다 · 주문 ' + stName(o.status)); else ADM.refresh(); }
      if (k === 'rowstate') {
        const to = el.value; if (!to) return;
        if (!confirm('선택 주문 건을 이동시키시겠습니까?\n' + o.id + ' → ' + stName(to))) { el.value = ''; return; }
        let memo = ''; if (to === 'HOLD' || to === 'CANCEL' || to === 'CN_HOLD') memo = prompt(stName(to) + ' 사유', '') || '';
        const r = moveState(o, to, false, memo); if (ADM.say(r)) toast(o.id + ' ' + stName(to) + ' (으)로 옮겼습니다'); else el.value = '';
      }
    };
    root.onclick = e => {
      const el = e.target.closest('[data-act]'); if (!el || !root.contains(el)) return;
      const act = el.dataset.act, o = el.dataset.id ? PW.order(el.dataset.id) : null, idx = el.dataset.idx == null ? null : +el.dataset.idx;
      if (el.tagName === 'A') e.preventDefault();
      const wrap = el.closest('table[data-items]') || root;
      switch (act) {
        case 'foldBoard': return go({ bd: p.bd === '0' ? '' : '0' });
        case 'allStates': return go({ state: '', page: '' });
        case 'resetSearch': return ADM.go(screenId, { state: p.state, bd: p.bd });
        case 'toggle': { if (p.open === 'all') return go({ open: '' }); const ids = (p.open || '').split(',').filter(Boolean), i = ids.indexOf(o.id); if (i >= 0) ids.splice(i, 1); else ids.push(o.id); ADM._keepScroll = true; return go({ open: ids.join(',') }); }
        case 'openAll': ADM._keepScroll = true; return go({ open: p.open === 'all' ? '' : 'all' });
        case 'scanIn': return pop('scanIn', '입고스캔');
        case 'labelPrint': { const l = need(); return l.length && pop('labelPrint', '접수라벨출력', l.map(x => x.id)); }
        case 'ivcFile': { const l = need(); return l.length && pop('ivcPrint', '운송장출력', l.map(x => x.id)); }
        case 'ivcUpload': return pop('ivcUpload', '운송장대량등록');
        case 'cargoUpload': return pop('cargoUpload', '화물운송장 업로드');
        case 'mani': return pop('manifest', '매니패스트', p.method || '', checked().map(x => x.id));
        case 'clr': { const inp = $(`[data-s="${el.dataset.k}"]`, root); if (inp) inp.value = ''; return; }
        case 'excel': { const l = checked().length ? checked() : listOf(p); ADM.download('주문전체_' + PW.today() + '.csv', excelRows(l)); return toast('주문 ' + l.length + '건을 내려받았습니다'); }
        case 'excelPro': { const l = checked().length ? checked() : listOf(p); ADM.download('상품정보_' + PW.today() + '.csv', excelProRows(l)); return toast('주문 ' + l.length + '건의 상품 정보를 내려받았습니다'); }
        case 'oldMove': { const n = PW.db.orders.filter(x => inState(x, 'OUT_OLD')).length; return alert('출고완료 뒤 ' + PW.HIDE_DAYS + '일이 지난 주문은 자동으로 [출고완료 ' + PW.HIDE_DAYS + '일후]로 옮겨져 기본 목록에서 빠집니다. 따로 누를 일이 없습니다.\n지금 옮겨져 있는 주문: ' + n + '건 (상태판 입/출고 > 출고완료 ' + PW.HIDE_DAYS + '일후)'); }
        /* 일괄 */
        case 'bulkState': {
          const l = need(); if (!l.length) return; const bar = el.closest('.ol-bulk'), to = $('[data-bulk="to"]', bar).value, sms = $('[data-bulk="sms"]', bar).value;
          if (!to) return toast('바꿀 상태를 골라 주십시오', true);
          if (!confirm('선택 주문 건을 이동시키시겠습니까?\n' + l.length + '건 → ' + stName(to) + (sms === 'Y' ? ' (회원에게 알림 발송)' : ''))) return;
          let memo = ''; if (to === 'HOLD' || to === 'CANCEL' || to === 'CN_HOLD') memo = prompt(stName(to) + ' 사유', '') || '';
          let done = 0; const fails = []; batch(() => l.forEach(x => { const r = moveState(x, to, sms === 'Y', memo); r.ok ? done++ : fails.push(r.why); }));
          return report('주문상태변경', done, fails);
        }
        case 'bulkPay': {
          const l = need(); if (!l.length) return; if (!confirm('선택 주문 ' + l.length + '건을 회원 예치금으로 결제하시겠습니까?')) return;
          let done = 0; const fails = []; batch(() => l.forEach(x => { const r = PW.pay(x.id, { method: 'deposit', actor: me() }); r.ok ? done++ : fails.push(x.id + ' ' + r.why); }));
          return report('예치금결제', done, fails);
        }
        case 'bulkReq': {
          const l = need(); if (!l.length) return; if (!confirm('선택 주문 건의 회원에게 입금요청 알림을 보내시겠습니까? (' + l.length + '건)')) return;
          let done = 0; const fails = []; batch(() => l.forEach(x => { const r = PW.requestPayNotice(x.id, me()); r.ok ? done++ : fails.push(r.why); }));
          return report('입금요청', done, fails);
        }
        case 'bulkOutCancel': {
          const l = need(); if (!l.length) return; if (!confirm('선택 주문 ' + l.length + '건을 출고취소(출고대기로 되돌림)하시겠습니까?')) return;
          let done = 0; const fails = []; batch(() => l.forEach(x => { const r = x.status === 'OUT_DONE' ? PW.setStatus(x.id, 'OUT_READY', me(), { notify: false, memo: '출고취소' }) : { ok: false, why: x.id + ' 출고완료 주문이 아닙니다' }; r.ok ? done++ : fails.push(r.why); }));
          return report('출고취소', done, fails);
        }
        case 'bulkDel': {
          const l = need(); if (!l.length) return; if (!confirm('선택 주문 ' + l.length + '건을 삭제하시겠습니까? (임시저장·신청취소만 지워집니다)')) return;
          let done = 0; const fails = []; batch(() => l.forEach(x => { const r = PW.deleteOrder(x.id, me()); r.ok ? done++ : fails.push(r.why); }));
          return report('삭제', done, fails);
        }
        case 'bulkMove': {
          const l = need(); if (!l.length) return; if (!confirm('선택 구매대행 주문 ' + l.length + '건을 배송(입고처리중)으로 전환하시겠습니까?')) return;
          let done = 0; const fails = []; batch(() => l.forEach(x => { const r = moveState(x, 'IN_PROG', false, '배송전환'); r.ok ? done++ : fails.push(r.why); }));
          return report('배송전환', done, fails);
        }
      }
      if (!o) return;
      switch (act) {
        case 'copy': return copyOrder(o);
        case 'del': { if (!confirm(o.id + ' 주문을 삭제하시겠습니까?')) return; if (ADM.say(PW.deleteOrder(o.id, me()))) toast(o.id + ' 삭제했습니다'); return; }
        case 'merge': return pop('merge', '묶음', [o.id]);
        case 'mergeReq': return pop('merge', '묶음', (o.mergeReq.ids || [o.id]).slice());
        case 'split': return pop('split', '나눔', o.id);
        case 'chat': return pop('chat', '주문 문의', o.id);
        case 'orderLog': return pop('orderLog', '주문로그', o.id);
        case 'consignee': return pop('consignee', '수취인수정', o.id);
        case 'custMemo': return pop('custMemo', '고객메모', o.id);
        case 'rackIssue': return pop('rackIssue', '랙발행', o.id);
        case 'shipCharge': return pop('shipCharge', '배송비용', o.id);
        case 'buyCharge': return pop('buyCharge', '구매비용', o.id);
        case 'extraCharge': return pop('extraCharge', '추가(결제)비용', o.id);
        case 'customsCharge': return pop('customsCharge', '통관비용', o.id);
        case 'returnCharge': return pop('returnCharge', '반품비용', o.id);
        case 'payDetail': return pop('payDetail', '결제 상세', o.id);
        case 'ivcNo': return pop('ivcNo', '운송장번호등록', o.id);
        case 'cargoIvc': return pop('cargoIvc', '경동송장번호등록', o.id);
        case 'subIvc': return pop('subIvc', '서브운송장', o.id);
        case 'ivcPrint': return pop('ivcPrint', '운송장출력', [o.id]);
        case 'customs': return pop('customs', '통관조회', o.id);
        case 'reset': return chargeReset(o);
        case 'bank': return payBank(o);
        case 'refundBuy': { if (!confirm(o.id + ' 구매비용을 전부 예치금으로 돌려주고 신청취소로 옮기시겠습니까?')) return; const r = PW.refundBuy(o.id, me()); if (ADM.say(r)) toast('구매전체환불 ' + won(r.amount) + ' · 신청취소로 옮겼습니다'); return; }
        case 'retInfo': return returnInfoForm(o);
        case 'retTrk': return returnTracking(o);
        case 'retDone': { if (ADM.say(PW.completeReturn(o.id, me()))) toast(o.id + ' 반품완료'); return; }
        case 'refundDone': return refundDone(o);
        case 'stockShip': return ADM.pop.stockShip(o.id);
        case 'goReturn': return ADM.go('order/view', { id: o.id, ret: 1 });
        case 'photo': return showPhotos(o, idx);
        case 'memoSave': { const v = $(`[data-memo="${o.id}"]`, root).value; if (ADM.say(PW.setAdminMemo(o.id, v, me()))) toast(o.id + ' 관리자메모를 등록했습니다'); return; }
        case 'proLog': return pop('proLog', '상품로그', o.id, idx);
        case 'proEdit': return pop('proEdit', '상품수정', o.id, idx);
        case 'subTrk': return pop('subTrk', 'Sub Tracking', o.id, idx);
        case 'trkSave': { const v = $(`[data-trk="${idx}"]`, wrap).value; if (!v.trim()) return toast('트래킹번호를 적어 주십시오', true); const r = PW.setItemTracking(o.id, idx, v, me()); if (ADM.say(r)) toast('트래킹번호를 저장했습니다' + (r.linked ? ' · 먼저 와 있던 화물과 연결해 입고 처리했습니다' : '')); return; }
        case 'onoSave': { if (ADM.say(PW.setItemField(o.id, idx, 'shopOrderNo', $(`[data-ono="${idx}"]`, wrap).value, me()))) toast('오더번호를 저장했습니다'); return; }
        case 'imemoSave': { if (ADM.say(PW.setItemMemo(o.id, idx, $(`[data-imemo="${idx}"]`, wrap).value, me()))) toast('상품 메모를 등록했습니다'); return; }
        case 'itemsState': {
          const to = $(`[data-istate="${o.id}"]`, wrap).value, ids = $$('.ick:checked', wrap).map(x => +x.value);
          if (!to) return toast('바꿀 입고상태를 골라 주십시오', true); if (!ids.length) return toast('상품을 먼저 골라 주십시오', true);
          let done = 0; const fails = []; batch(() => ids.forEach(i => { const r = PW.setItemState(o.id, i, to, me()); r.ok ? done++ : fails.push(r.why); }));
          return report('상품 상태변경', done, fails);
        }
      }
    };
  }
  const listScreen = id => ({ render: p => renderList(p), after: (p, root) => afterList(p, root, id) });
  ADM.screen(Object.assign({ id: 'order/all', menu: '대행종합관리', sub: '주문전체', order: 1 }, listScreen('order/all')));
  ADM.screen(Object.assign({ id: 'orders', menu: '대행종합관리', sub: '주문전체', hidden: true }, listScreen('orders')));   // 예전 주소(#/orders)

  /* ---------- 화면: 주문보기 (아름 Order_V 구역 순서 그대로, 아름에 없는 구역은 끝에) ---------- */
  const sec = (title, body, btns) => `<section class="vsec"><h2>${esc(title)}</h2>${body}${btns ? `<div class="btnrow vbtns">${btns}</div>` : ''}</section>`;
  const tr2 = (a, av, b, bv) => `<tr><th>${a}</th><td ${b == null ? 'colspan="3"' : ''}>${av}</td>${b == null ? '' : `<th>${b}</th><td>${bv}</td>`}</tr>`;
  const DEST_LABEL = { centerName: '물류센터', bookingDate: '입고 예약일', bookingNo: '입고 예약번호', addr: '주소', contact: '담당자·연락처', memo: '메모', labelReq: '바코드 부착 요청', pallet: '팔레트 적재', barcodeFile: '바코드 파일', docsAttach: '부착 서류', docsInside: '동봉 서류' };
  const isGeneral = o => o.customsType ? o.customsType === 'general' : +usdOf(cnySum(o)) > 150;
  function renderView(p) {
    const o = PW.order(p.id);
    if (!o) return `<p class="empty">주문 ${esc(p.id || '')} 을(를) 찾을 수 없습니다.</p><div class="modal__foot"><a class="btn fill lg" href="#/order/all">닫기</a></div>`;
    const m = mem(o), r = o.receiver || {}, c = PW.center(o.centerId) || {}, d = o.dest, ri = o.returnInfo, v = pcccOk(r), old = inState(o, 'OUT_OLD');
    const editable = ['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'NOT_ARRIVED', 'ERR_IN', 'ERR_IGN', 'CN_HOLD', 'BUY_QUOTE', 'BUY_PAY_WAIT', 'BUY_PAID', 'BUY_DONE', 'STOCK_REQ', 'STOCK_IN', 'STOCK_READY'].indexOf(o.status) >= 0;
    /* ① 배송센터 및 서비스 유형 */
    const s1 = sec('배송센터 및 서비스 유형', `<table class="form vform">
      ${tr2('주문번호 / 회원이름 / 사서함번호', `<span class="vbig">${esc(o.id)} &nbsp;/&nbsp; ${esc(m.name || '')} &nbsp;/&nbsp; ${esc(m.box || '')}</span>`, '진행상태 (상품입고상태)', `<b class="vbig">${esc(old ? '출고완료 30일후' : stName(o.status))}</b> (${PW.wareState(o)})${o.holdReason && o.status === 'HOLD' ? ` <span class="muted">${esc(o.holdReason)}</span>` : ''}${o.cancelReason && o.status === 'CANCEL' ? ` <span class="muted">${esc(o.cancelReason)}</span>` : ''}`)}
      ${tr2('신청구분 / 센터', `<span class="vbig">${esc(PW.orderKind(o))} &nbsp;/&nbsp; 중국 - ${esc(centerName(o))}</span>${o.stockOrderId || o.type === 'stock' ? ' <b class="red">재고주문건</b>' : ''}`, '운송장번호', `<span class="vbig">${esc(o.krTracking || '')}</span>${o.krTracking ? ` <span class="muted">${esc(o.krCarrier || '')}${o.shippedAt ? ' · 출고 ' + esc(o.shippedAt.slice(0, 10)) : ''}</span>` : ''}`)}
      ${tr2('센터요청사항', esc(o.centerMemo || ''))}
      ${tr2('운송방식', `<span class="vbig">${esc(methodName(o))}</span>`, '예치금 자동결제', `<span class="vbig">${o.autoPay ? '자동결제' : '수동결제'}</span>`)}
      ${(o.prevOrderIds || []).length ? tr2('이전 주문번호', o.prevOrderIds.map(x => PW.order(x) ? `<a href="#/order/view?id=${esc(x)}">${esc(x)}</a>` : esc(x)).join(', ')) : ''}
      ${ri ? tr2('반품방법', `${esc(ri.way || '')}${ri.reason ? ` <span class="muted">(${esc(ri.reason)})</span>` : ''}`, '리턴레이블 파일', esc(ri.labelFile || '')) + tr2('반품처', `${esc((ri.receiver || {}).name || '')} &nbsp; ${esc((ri.receiver || {}).phone || '')} &nbsp; (${esc((ri.receiver || {}).zip || '')}) ${esc((ri.receiver || {}).addr || '')}`, '반품 운송장번호', ri.tracking ? `${esc(ri.carrier || '')} <b class="mono">${esc(ri.tracking)}</b>` : '') : ''}
      </table>`, `<button class="btn" data-act="autoPay">예치금 ${o.autoPay ? '수동결제' : '자동결제'}</button><button class="btn" data-act="centerChg">센터 변경</button>${ri ? '<button class="btn" data-act="retInfo">반품정보 변경</button>' : ''}`);
    /* ② 상품정보 */
    const items = o.items.map((it, i) => {
      const ph = photosOf(o, it), nd = ndNo(o, it), sum = (+it.price || 0) * (+it.qty || 0), wait = it.state === 'WAIT';
      const trk = it.tracking && !wait ? `<span class="vbig mono">${esc(it.tracking)}</span>`
        : it.srcTracking ? `<span class="mono muted">재고 ${esc(it.srcTracking)}</span>`
          : `<input class="mono" data-trk="${i}" value="${esc(it.tracking || '')}" placeholder="트래킹번호 입력" aria-label="트래킹번호" style="width:170px"> <button class="btn" data-act="trkSave" data-idx="${i}">트래킹번호 저장</button>`;
      return `<table class="form vpro"><tr>
        <td class="vpro__l" rowspan="4"><label><input type="checkbox" class="vck" value="${i}"> 상품번호 : <b>${esc(itemNo(o, i))}</b></label>
          <div>${it.img ? `<a href="${esc(it.img)}" target="_blank" rel="noopener"><img class="ph ph--lg" src="${esc(it.img)}" alt="상품 사진"></a>` : '<span class="ph ph--lg ph--none">사진 없음</span>'}</div>
          ${nd ? `<div class="red bold">[노데이터번호 : ${nd}]</div>` : ''}
          ${ph.length ? `<div class="thumbs">${ph.slice(0, 3).map((x, k) => `<button class="thumb" data-act="photo" data-idx="${i}" title="실사 사진 크게 보기"><img src="${esc(x.src)}" alt="실사 사진 ${k + 1}"></button>`).join('')}</div><button class="cam" data-act="photo" data-idx="${i}">📷 실사 ${ph.length}장</button>` : ''}</td>
        <th>트래킹번호</th><td>${trk}${(it.subTrackings || []).length ? `<div class="muted mono">Sub : ${it.subTrackings.map(esc).join(', ')}</div>` : ''}</td><th>주문사이트</th><td>${esc(it.shop || '')}</td><th>오더번호</th><td><input data-ono="${i}" value="${esc(it.shopOrderNo || '')}" placeholder="오더번호 입력" aria-label="오더번호" style="width:130px"> <button class="btn" data-act="onoSave" data-idx="${i}">오더번호 저장</button></td></tr>
        <tr><th>상품명</th><td>${it.url ? `<a class="blue bold" href="${esc(it.url)}" target="_blank" rel="noopener">${esc(it.name || it.nameEn)}</a>` : `<b class="blue">${esc(it.name || it.nameEn)}</b>`}${it.name && it.nameEn ? ` <span class="muted">${esc(it.nameEn)}</span>` : ''}</td><th>통관품목</th><td>${esc(it.category || '')}</td><th>브랜드/셀러</th><td>${esc(it.brand || '')}</td></tr>
        <tr><th>색상</th><td>${esc(it.color || '')}</td><th>사이즈</th><td>${esc(it.size || '')}</td><th>입고상태</th><td>${it.state === 'ARRIVED' ? `<b class="blue">입고완료</b> &nbsp;( 입고일 : ${esc((it.arrivedAt || '').slice(0, 10))} )` : `<b class="${it.state === 'ERR' ? 'red' : ''}">${esc(PW.ITEM_STATE[it.state] || it.state)}</b>${it.errReason ? ` <span class="red">${esc(it.errReason)} ${esc(it.errMemo || '')}</span>` : ''}`}</td></tr>
        <tr><th>수량 * 단가 = 합계</th><td><span class="vbig">${num(it.qty)} 개 &nbsp;x&nbsp; ${(+it.price || 0).toFixed(2)} &nbsp;=&nbsp; <b class="red">${y2(sum)}</b></span>${o.type === 'stock' ? ` <span class="red">남은 수량 ${num(it.remain)}</span>` : ''}</td>
          <td colspan="2"><button class="btn pink" data-act="subTrk" data-idx="${i}">Sub Tracking 등록</button> <button class="btn" data-act="proEdit" data-idx="${i}">수정</button> <button class="btn" data-act="proCopy" data-idx="${i}">복사</button> <button class="btn green" data-act="proAdd">추가</button>${wait && editable ? ` <button class="btn red" data-act="proDel" data-idx="${i}">삭제</button>` : ''} <button class="btn green" data-act="proLog" data-idx="${i}">상품로그</button></td>
          <th>랙번호</th><td>${esc(it.rack || o.rack || '')}</td></tr></table>`; }).join('');
    const cny = cnySum(o), gen = isGeneral(o);
    const s2 = sec('상품정보', `${items}<div class="vsum"><span>트래킹수 <b>${o.items.filter(i => i.tracking || i.srcTracking).length}</b> 개 &nbsp; / &nbsp; 총수량 <b>${num(qtySum(o))}</b> 개 &nbsp; / &nbsp; 총금액 <b>${y2(cny).replace('¥', '¥ ')}</b> &nbsp; USD ${usdOf(cny)}</span><button class="vctms" data-act="ctms" title="누르면 목록통관 ↔ 일반통관을 바꿉니다">${gen ? '일반통관' : '목록통관'}</button></div>`,
      `${PW.canReturn(o) ? '<button class="btn red" data-act="doReturn">반품하기</button>' : ''}${o.status === 'STOCK_READY' ? '<button class="btn fill" data-act="stockShip">재고 배송신청</button>' : ''}`);
    /* ③ 부가서비스 */
    const s3 = sec('부가서비스', `<table class="form vform">${tr2('부가서비스', esc(addonText(o)))}${tr2('등록쿠폰', esc(o.coupon || ''))}</table>`, '<button class="btn" data-act="addonChg">부가서비스 변경</button>');
    /* ④ 결제금액 */
    const charges = (o.charges || []).map(ch => { const paid = ch.state === 'PAID', calc = ch.calc;
      const lines = [`- 총 결제 금액 : <b>${won(ch.amount).replace('₩', '￦')}</b> (${paid ? '결제완료' : '입금대기중'})${paid ? ` <span class="muted">${esc(({ deposit: '예치금', bank: '무통장', card: '카드' })[ch.method] || ch.method)} · ${esc(ch.paidAt)}</span>` : ''}`];
      if (calc) { lines.push(`- 적용무게 : ${kg(calc.applyW)} ${esc(calc.unit)} <span class="muted">(실무게 ${kg(calc.realW)} kg · 부피무게 ${kg(calc.volW)} kg)</span>`);
        (o.boxes || []).forEach((b, i) => lines.push(`&nbsp;<b>#${i + 1}</b> Box &nbsp;${kg(b.w)} kg<br>&nbsp;&nbsp;부피 : <b>${(+b.l || 0).toFixed(2)} + ${(+b.wd || 0).toFixed(2)} + ${(+b.h || 0).toFixed(2)} = ${((+b.l || 0) + (+b.wd || 0) + (+b.h || 0)).toFixed(2)} cm</b>`));
        lines.push(`- 배송비용 : ${won(calc.ship).replace('₩', '￦')}`); }
      (ch.lines || []).forEach(l => lines.push(`- ${esc(l.name)}${l.qty > 1 ? ' × ' + esc(l.qty) : ''} : ${won(l.amount).replace('₩', '￦')}`));
      if (ch.memo) lines.push(`<span class="muted">${esc(ch.memo)}</span>`);
      return `<tr><th>${esc(chName(ch.type))}</th><td><div class="vcharge">${lines.join('<br>')}</div></td>
        <td class="vact"><button class="btn" data-act="payDetail">결제 상세</button>${paid ? `<button class="btn red" data-act="payCancel" data-ch="${ch.id}">결제취소</button>` : `<button class="btn red" data-act="chReset" data-ch="${ch.id}">리셋</button><button class="btn green" data-act="chBank" data-ch="${ch.id}">무통장 처리</button><button class="btn" data-act="chDeposit" data-ch="${ch.id}">예치금 결제</button>`}</td></tr>`; }).join('');
    const tax = o.taxInvoice && o.taxInvoice.req ? `<tr><th>세금계산서</th><td colspan="2"><span class="tag warn">세금계산서 요청</span> (${esc(o.taxInvoice.email || '이메일 없음')})</td></tr>` : '';
    const s4 = charges || tax ? sec('결제금액', `<table class="form vform">${charges}${tax}</table>`) : '';
    /* ⑤ 수령인 정보 입력 */
    const s5 = sec('수령인 정보 입력', `<table class="form vform">
      ${tr2('이름(상호)', `<b>${esc(r.nameKo || '')}</b> (${esc(r.nameEn || '')}) &nbsp;/&nbsp; ${r.kind === 'biz' ? `사업자 : <b>${esc(r.bizNo || '')}</b>` : `개인 : <b>${esc(r.pccc || '')}(${v === '불일치' ? '<span class="red">불일치</span>' : v})</b>`}`)}
      ${tr2('주소 및 연락처', `<b>${esc(r.phone || '')} &nbsp; (${esc(r.zip || '')}) ${esc(r.addr || '')}</b>`)}
      ${tr2('배송 요청사항', esc(r.memo || ''))}${tr2('센터 요청사항', esc(o.centerMemo || ''))}</table>`, '<button class="btn" data-act="consignee">수취인주소 변경</button>');
    /* ⑥ 주문 문의 */
    const chats = PW.chats(o.id);
    const s6 = sec('주문 문의', `${chats.length ? `<div class="vchat">${chats.map(x => `<div class="vchat__msg ${x.from === 'member' ? '' : 'is-adm'}"><p>${esc(x.text).replace(/\n/g, '<br>')}</p><small>${x.from === 'member' ? esc(m.name || '회원') : '포스트윙'} · ${esc(x.at)}</small></div>`).join('')}</div>` : ''}`,
      `<button class="btn" data-act="chat">주문 문의</button>`);
    const close = `<div class="modal__foot"><a class="btn fill lg" href="${esc(lastList || '#/order/all')}" title="목록으로">닫기</a></div>`;
    /* ---- 아래는 아름에 없는 구역 ---- */
    const chargeBtns = [['IN_PROG,IN_DONE,PACK', 'shipCharge', '배송비용'], ['BUY_QUOTE,BUY_PAY_WAIT', 'buyCharge', '구매비용'], ['OUT_DONE,EXTRA_WAIT,EXTRA_PAID', 'extraCharge', '추가비용'], ['OUT_DONE,EXTRA_WAIT,EXTRA_PAID', 'customsCharge', '통관비용'], ['RET_REQ,RET_PAY_WAIT', 'returnCharge', '반품비용']]
      .filter(x => x[0].split(',').indexOf(o.status) >= 0).map(x => `<button class="btn pink" data-act="${x[1]}">${x[2]}</button>`).join('');
    const e0 = sec('관리자 처리', `<table class="form vform">
      ${tr2('결제할 금액', `<b class="${PW.due(o) ? 'red' : ''}">${won(PW.due(o))}</b> <span class="muted">· 회원 예치금 ${won(m.balance)}</span>`, '랙번호 / 박스 수', `${esc(o.rack || '-')} / ${PW.boxCount(o)}`)}
      <tr><th>코멘트</th><td colspan="3"><div class="vchat__in"><textarea data-chat rows="2" placeholder="회원에게 남길 안내·답변 (회원 화면의 주문 문의에 보입니다)" aria-label="코멘트"></textarea><button class="btn fill" data-act="chatSend">코멘트</button></div></td></tr></table>`,
      `${chargeBtns}${['IN_DONE', 'PACK', 'PAY_WAIT', 'PAID', 'OUT_READY', 'OUT_DONE'].indexOf(o.status) >= 0 ? '<button class="btn" data-act="ivcNo">운송장등록</button><button class="btn" data-act="cargoIvc">화물운송장등록</button>' : ''}${ri ? '<button class="btn" data-act="retTrk">반품 운송장등록</button>' : ''}<button class="btn green" data-act="orderLog">주문로그</button><button class="btn green" data-act="copy">주문복사</button>`);
    const w = (d && d.work) || {};
    const e1 = d && d.type && d.type !== 'HOME' ? sec('받을 곳 · 직출고 작업', `<table class="form vform">
      ${tr2('받을 곳', `<b class="blue">${esc(PW.DEST[d.type] || d.type)}</b>`, '요약', esc(PW.destText(o)))}
      ${Object.keys(DEST_LABEL).filter(k => d[k] !== undefined && d[k] !== '' && d[k] !== false && ['barcodeFile', 'docsAttach', 'docsInside'].indexOf(k) < 0).map(k => tr2(DEST_LABEL[k], d[k] === true ? '예' : esc(d[k]))).join('')}
      <tr><th>직출고 작업</th><td colspan="3">${[['label', '상품 바코드 부착'], ['boxLabel', '박스 물류 라벨 부착'], ['docs', '서류 동봉·부착'], ['booking', '입고 예약 확인'], ['pallet', '팔레트 적재']].map(x => `<label class="fm-ck"><input type="checkbox" data-work="${x[0]}" ${w[x[0]] ? 'checked' : ''}> ${x[1]}</label>`).join('')}
        <div><input data-workmemo value="${esc(w.memo || '')}" placeholder="작업 메모" aria-label="작업 메모" style="width:60%"> <button class="btn" data-act="workSave">작업 저장</button>${w.at ? ` <span class="muted">${esc(w.by || '')} ${esc(w.at)}</span>` : ''}</div></td></tr></table>`) : '';
    const files = [].concat((o.files || []).map(f => ['첨부', f.name || f]), d ? ['barcodeFile', 'docsAttach', 'docsInside'].filter(k => d[k]).map(k => [DEST_LABEL[k], d[k]]) : [], ri && ri.labelFile ? [['리턴레이블', ri.labelFile]] : []);
    const e2 = files.length ? sec('기타파일', `<table class="form vform">${files.map(f => tr2(esc(f[0]), esc(typeof f[1] === 'string' ? f[1] : (f[1].name || '파일')))).join('')}</table>`) : '';
    const allPh = photosOfOrder(o);
    const e3 = allPh.length ? sec('실사 사진 모아 보기', `<div class="vphotos">${allPh.map((x, k) => `<a href="${esc(x.src)}" target="_blank" rel="noopener" title="${esc(x.trk || '')} ${esc(x.by || '')} ${esc(x.at || '')}"><img src="${esc(x.src)}" alt="실사 사진 ${k + 1}"></a>`).join('')}</div>`) : '';
    const logs = (o.log || []).slice().reverse();
    const e4 = sec('주문 기록', `<table class="list"><tr><th style="width:60px">No</th><th style="width:140px">작업자</th><th>내용</th><th style="width:150px">등록일</th></tr>${logs.map((l, i) => `<tr><td>${logs.length - i}</td><td>${esc(l.actor)}</td><td class="l">${esc(l.text)}</td><td>${esc(l.at)}</td></tr>`).join('')}</table>`);
    return `<div class="view" data-view="${o.id}">${s1}${s2}${s3}${s4}${s5}${s6}${close}<div class="vextra">${e0}${e1}${e2}${e3}${e4}</div></div>`;
  }
  function afterView(p, root) {
    const o = PW.order(p.id); if (!o) return;
    const vsel = () => $$('.vck:checked', root).map(x => +x.value);
    if (p.ret) $$('.vck', root).forEach(x => (x.checked = true));
    root.onchange = null;
    root.onclick = e => {
      const el = e.target.closest('[data-act]'); if (!el || !root.contains(el)) return;
      const act = el.dataset.act, idx = el.dataset.idx == null ? null : +el.dataset.idx, ch = el.dataset.ch;
      const simple = { orderLog: '주문로그', consignee: '수취인수정', shipCharge: '배송비용', buyCharge: '구매비용', extraCharge: '추가(결제)비용', customsCharge: '통관비용', returnCharge: '반품비용', payDetail: '결제 상세', ivcNo: '운송장번호등록', cargoIvc: '경동송장번호등록', chat: '주문 문의' };
      if (simple[act]) return pop(act, simple[act], o.id);
      switch (act) {
        case 'copy': return copyOrder(o);
        case 'autoPay': { if (ADM.say(PW.setAutoPay(o.id, !o.autoPay, me()))) toast('결제 방식을 ' + (o.autoPay ? '자동결제' : '수동결제') + ' 로 바꿨습니다'); return; }
        case 'centerChg': return formModal('배송센터 수정 - ' + o.id, [
          { k: 'centerId', label: '배송센터', type: 'select', options: PW.db.settings.centers.map(c => [c.id, c.name]), value: o.centerId },
          { k: 'methodId', label: '운송방식', type: 'select', options: Object.keys(PW.METHODS).map(k => [k, PW.METHODS[k].name]), value: o.methodId },
          { type: 'note', k: '_', html: '도착센터: ' + esc((PW.db.settings.arrive || {}).name || '') }
        ], v => { if (PW.openCharges(o).length || (o.charges || []).length) return { ok: false, why: '비용을 청구한 뒤에는 센터·운송방식을 바꿀 수 없습니다. 비용을 리셋한 뒤 바꿔 주십시오' }; PW.updateOrder(o.id, { centerId: v.centerId, methodId: v.methodId }, me()); PW.log(o.id, me(), '센터·운송방식 → ' + (PW.center(v.centerId) || {}).name + ' / ' + PW.METHODS[v.methodId].name); return { ok: true }; }, { done: () => toast('센터·운송방식을 바꿨습니다') });
        case 'addonChg': return formModal('부가서비스 수정 - ' + o.id, [
          { k: 'addons', label: '부가서비스', type: 'checks', options: PW.db.settings.addons.map(a => [a.code, a.name + ' ' + won(a.price)]), value: (o.addons || []).map(a => a.code) },
          { k: 'centerMemo', label: '물류센터 요청사항', type: 'textarea', value: o.centerMemo }
        ], v => { const old = o.addons || []; PW.updateOrder(o.id, { addons: v.addons.map(code => old.filter(a => a.code === code)[0] || { code, qty: 1 }), centerMemo: v.centerMemo }, me()); PW.log(o.id, me(), '부가서비스 → ' + (addonText(o) || '없음')); return { ok: true }; }, { done: () => toast('부가서비스를 바꿨습니다') });
        case 'retInfo': return returnInfoForm(o);
        case 'retTrk': return returnTracking(o);
        case 'stockShip': return ADM.pop.stockShip(o.id);
        case 'photo': return showPhotos(o, idx);
        case 'proEdit': return pop('proEdit', '상품수정', o.id, idx);
        case 'subTrk': return pop('subTrk', 'Sub Tracking', o.id, idx);
        case 'proLog': return pop('proLog', '상품로그', o.id, idx);
        case 'onoSave': { if (ADM.say(PW.setItemField(o.id, idx, 'shopOrderNo', $(`[data-ono="${idx}"]`, root).value, me()))) toast('오더번호를 저장했습니다'); return; }
        case 'ctms': { const to = isGeneral(o) ? 'list' : 'general'; if (!confirm((to === 'list' ? '목록통관' : '일반통관') + ' 으로 바꾸시겠습니까?')) return; if (ADM.say(PW.setCustomsType(o.id, to, me()))) toast((to === 'list' ? '목록통관' : '일반통관') + ' 으로 바꿨습니다'); return; }
        case 'proCopy': { if (ADM.say(PW.copyItem(o.id, idx, me()))) toast('상품을 한 줄 복사했습니다'); return; }
        case 'proDel': { if (!confirm('이 상품 줄을 삭제하시겠습니까?')) return; if (ADM.say(PW.removeItem(o.id, idx, me()))) toast('상품을 삭제했습니다'); return; }
        case 'proAdd': {
          if (ADM.pop.proAdd) return ADM.pop.proAdd(o.id);
          return formModal('상품추가 - ' + o.id, [
            { k: 'tracking', label: '트래킹번호' }, { k: 'carrier', label: '중국 택배사', type: 'select', options: PW.CN_CARRIERS, first: '= 선택' }, { k: 'shop', label: '주문사이트' }, { k: 'shopOrderNo', label: '오더번호' },
            { k: 'name', label: '상품명' }, { k: 'nameEn', label: '상품명(영문)' }, { k: 'category', label: '통관품목', type: 'select', options: PW.db.settings.categories, first: '= 선택' },
            { k: 'color', label: '색상' }, { k: 'size', label: '사이즈' }, { k: 'qty', label: '수량', type: 'number', value: 1, w: '100px' }, { k: 'price', label: '단가(위안)', type: 'number', value: 0, w: '100px' }, { k: 'url', label: '상품 URL' }
          ], v => PW.addItem(o.id, v, me()), { done: () => toast('상품을 추가했습니다') });
        }
        case 'trkSave': { const v = $(`[data-trk="${idx}"]`, root).value; if (!v.trim()) return toast('트래킹번호를 적어 주십시오', true); const r = PW.setItemTracking(o.id, idx, v, me()); if (ADM.say(r)) toast('트래킹번호를 저장했습니다'); return; }
        case 'doReturn': { const ids = vsel(); if (!ids.length) return toast('반품할 상품을 먼저 골라 주십시오', true); return returnForm(o, ids); }
        case 'payCancel': { if (!confirm('이 결제를 취소하고 금액을 회원 예치금으로 돌려주시겠습니까?')) return; if (ADM.say(PW.cancelPay(o.id, ch, me(), ''))) toast('결제를 취소했습니다'); return; }
        case 'chReset': { if (!confirm('선택 비용을 리셋하시겠습니까?')) return; if (ADM.say(PW.cancelCharge(o.id, ch, me(), '비용 리셋'))) toast('비용을 리셋했습니다'); return; }
        case 'chBank': { if (!confirm('이 비용을 무통장 입금으로 처리하시겠습니까?')) return; const r = PW.pay(o.id, { method: 'bank', actor: me(), chargeId: ch, depositor: mem(o).name }); if (ADM.say(r)) toast('무통장 처리했습니다 · ' + won(r.amount)); return; }
        case 'chDeposit': { if (!confirm('이 비용을 회원 예치금으로 결제하시겠습니까?')) return; const r = PW.pay(o.id, { method: 'deposit', actor: me(), chargeId: ch }); if (ADM.say(r)) toast('예치금으로 결제했습니다 · ' + won(r.amount)); return; }
        case 'workSave': { const patch = { memo: $('[data-workmemo]', root).value.trim(), at: PW.now(), by: me() }; $$('[data-work]', root).forEach(x => (patch[x.dataset.work] = x.checked)); if (ADM.say(PW.setDestWork(o.id, patch, me()))) toast('직출고 작업을 저장했습니다'); return; }
        case 'chatSend': { const t = $('[data-chat]', root).value.trim(); if (!t) return toast('글을 적어 주십시오', true); PW.addChat(o.id, 'admin', t); PW.log(o.id, me(), '주문 문의 코멘트'); return toast('코멘트를 남겼습니다'); }
      }
    };
  }
  ADM.screen({ id: 'order/view', menu: '대행종합관리', sub: '주문전체', hidden: true, render: renderView, after: afterView });

  /* ---------- 맨 위 띠 건수 ---------- */
  const act = f => PW.activeOrders().filter(f).length;
  ADM.topCounts.push(
    { label: '배송대행 진행', unit: '건', href: '#/order/all?type=delivery', count: () => act(o => (o.type || 'delivery') === 'delivery' && ['TEMP', 'CANCEL', 'OUT_DONE', 'EXTRA_PAID'].indexOf(o.status) < 0) },
    { label: '구매대행 진행', unit: '건', href: '#/order/all?type=buy', count: () => act(o => o.type === 'buy' && ['CANCEL', 'OUT_DONE', 'EXTRA_PAID', 'BUY_FINAL'].indexOf(o.status) < 0) },
    { label: '리턴대행 진행', unit: '건', href: '#/order/all?type=return', count: () => act(o => o.type === 'return' && ['CANCEL', 'RET_DONE', 'REFUND_DONE'].indexOf(o.status) < 0) },
    { label: '재고관리 진행', unit: '건', href: '#/order/all?state=STOCK_ALL', count: () => act(o => o.type === 'stock' && ['CANCEL', 'STOCK_OUT'].indexOf(o.status) < 0) },
    { label: '주문전체', unit: '건', href: '#/order/all', count: () => PW.activeOrders().length }
  );
})();
