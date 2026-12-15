/* 포스트윙 관리자 화면 — 대행종합관리 > 주문전체 (order/all) · 주문 상세 (order/view)
   팝업은 order-pop.js 가 ADM.pop.* 로 등록한다(없으면 "준비 중" 알림). 자료 함수는 shared/store.js + store.order.js */
(function () {
  'use strict';
  const { $, $$, esc, won, num, toast, opts } = ADM;
  ADM.css('order-all');
  const me = () => ADM.ME;

  /* ---------- 상태판 (아름 이름·순서 그대로 31칸. 화면 이름만 맞추고 코드값은 store 그대로) ---------- */
  const BOARD = [
    ['구매대행', '🛒', [['BUY_QUOTE', '구매견적'], ['BUY_PAY_WAIT', '결제대기'], ['BUY_PAID', '결제완료'], ['BUY_DONE', '구매완료'], ['BUY_FINAL', '구매최종완료']]],
    ['배송대행', '🚚', [['TEMP', '임시저장'], ['REQ', '접수신청']]],
    ['입/출고', '⇥', [['IN_PROG', '입고처리중'], ['IN_DONE', '입고완료'], ['PAY_WAIT', '결제대기'], ['PAID', '결제완료'], ['OUT_READY', '출고대기'], ['OUT_DONE', '출고완료'], ['EXTRA_WAIT', '추가비용결제대기'], ['EXTRA_PAID', '추가비용결제완료'], ['OUT_OLD', '출고완료 30일후']]],
    ['오류', '⊗', [['ERR_IN', '오류입고'], ['ERR_IGN', '오류무시'], ['HOLD', '출고보류'], ['CANCEL', '신청취소']]],
    ['반품관리', '⟳', [['RET_REQ', '반품신청'], ['RET_PAY_WAIT', '결제대기'], ['RET_PAID', '결제완료'], ['RET_DONE', '반품완료']]],
    ['재고관리', '⬡', [['STOCK_ALL', '재고전체내역'], ['STOCK_REQ', '재고신청'], ['STOCK_ERR', '오류입고'], ['STOCK_IN', '입고완료'], ['STOCK_READY', '사용가능'], ['STOCK_OUT', '재고소진'], ['STOCK_USE', '재고배송내역']]]
  ];
  /* 아름에 없는 우리 상태: 상태판 밖 맨 끝에 흐린 글자로 */
  const OURS = [['CN_HOLD', '중국창고 임시보류'], ['PACK', '포장중만'], ['NOT_ARRIVED', '미도착만'], ['REFUND_DONE', '환불완료']];   // 7차 g2 D1: 포장중·미도착·환불완료만 따로 보기(판의 입고완료·오류입고·반품완료 칸에는 그대로 함께 셈)
  /* 화면에 보이는 상태 이름은 공용 PW.STATUS_LABEL(아름 글자 하나) · 우리에게만 있는 상태의 덧글은 PW.STATUS_SUB(포장중·미도착·환불, 흐리게) */
  const ST_SUB = PW.STATUS_SUB || {};
  const GROUP = { '입출고': '입/출고', '반품': '반품관리' };
  const stName = (c, o) => (PW.statusLabel ? PW.statusLabel(c, o) : PW.STATUS(c));
  const stSub = c => (ST_SUB[c] ? ` <small class="ol-ours">(${ST_SUB[c]})</small>` : '');
  const stGroup = c => { const g = (PW.STATUS_TABLE[c] || {}).group || ''; return GROUP[g] || g; };
  const stFull = c => '[' + stGroup(c) + '] ' + stName(c) + (ST_SUB[c] ? '(' + ST_SUB[c] + ')' : '');
  const CHARGE_NAME = { SHIP: '국제 배송비용', BUY: '구매비용', EXTRA: '추가비용', CUSTOMS: '통관비용', RETURN: '반품비용' };
  const chName = t => CHARGE_NAME[t] || PW.CHARGE_TYPE[t] || t;
  const WAITPAY = ['PAY_WAIT', 'BUY_PAY_WAIT', 'EXTRA_WAIT', 'RET_PAY_WAIT'];
  const WITH = { IN_DONE: ['IN_DONE', 'PACK'], ERR_IN: ['ERR_IN', 'NOT_ARRIVED'], RET_DONE: ['RET_DONE', 'REFUND_DONE'] };   // 판에 따로 없는 상태는 이 목록에 함께
  /* 「출고완료 30일후」 = [출고완료1개월이동] 으로 보관된(archived) 주문. 그 밖에 자동으로 숨기는 주문은 없다(아름과 같음) */
  const isArch = o => (PW.isArchived ? PW.isArchived(o) : !!o.archived);
  function inState(o, key, withArch) {
    if (key === 'OUT_OLD') return isArch(o);
    if (key === 'STOCK_ALL') return o.type === 'stock';
    if (key === 'STOCK_USE') return o.type !== 'stock' && (!!o.stockOrderId || (o.items || []).some(i => i.stockOrderId));
    return (WITH[key] || [key]).indexOf(o.status) >= 0 && (withArch || !isArch(o));
  }
  const cnt = key => PW.db.orders.filter(o => inState(o, key)).length + (PW.api && PW.api.hiddenCount ? PW.api.hiddenCount(o => inState(o, key)) : 0);   // 서버 모드: 첫 화면에 안 받은 옛 주문 수도(b4)
  /* 상태변경 select 선택지: 아름 전이표(next) 그대로, 우리에게만 있는 길(nextExtra)은 구분선 뒤 맨 끝 */
  function nextOpts(code, o, codes) {
    const t = PW.STATUS_TABLE[code] || {}, all = c => { const x = PW.STATUS_TABLE[c] || {}; return (x.next || []).concat(x.nextExtra || []); };
    const note = c => (code === 'PACK' && c === 'IN_DONE' ? ' (포장 취소)' : '');   // 포장중 → 입고완료: 이름이 같아 보여 덧글
    const op = c => `<option value="${c}">${esc(stFull(c) + note(c))}</option>`;
    const keep = c => (!codes || codes.every(k => all(k).indexOf(c) >= 0)) && (!o || o.type !== 'stock' || typeof PW.checkStockMove !== 'function' || PW.checkStockMove(o, c).ok);
    const nx = (t.next || []).filter(keep), ex = (t.nextExtra || []).filter(keep);
    return nx.map(op).join('') + (ex.length ? '<option disabled>──────────</option>' + ex.map(op).join('') : '');
  }
  /* 입력 중인 글(관리자 메모·상품 메모·오더번호·트래킹번호)은 저장 단추를 누르기 전까지 여기 두었다가 화면을 다시 그릴 때 되살린다 */
  const draft = {};
  const dv = (key, saved) => (Object.prototype.hasOwnProperty.call(draft, key) ? draft[key] : (saved == null ? '' : saved));
  const dk = el => { const d = el.dataset, id = d.oid || ''; return d.memo ? 'memo:' + d.memo : d.imemo != null ? 'imemo:' + id + ':' + d.imemo : d.ono != null ? 'ono:' + id + ':' + d.ono : d.trk != null ? 'trk:' + id + ':' + d.trk : d.chat != null ? 'chat:' + id : ''; };
  const keepDraft = root => (root.oninput = e => { const k = e.target.dataset && dk(e.target); if (k) draft[k] = e.target.value; });
  const dropDraft = k => { delete draft[k]; };
  let draftAt = '';   // 지금 화면 자리(화면 + 상태 / 주문보기 주문번호). 자리가 바뀌면 저장 안 한 글은 버린다 — 남아 있으면 저장된 것처럼 보임
  const draftScope = key => { if (draftAt !== key) { Object.keys(draft).forEach(k => delete draft[k]); draftAt = key; } };
  /* 자료 글자(회원명·상품명·메모·주소 …)는 번역하지 않는다 */
  const D = v => `<span data-noi18n>${esc(v == null ? '' : v)}</span>`;
  /* 출고보류·신청취소·중국창고 임시보류 사유(임시보류 사유는 공용이 따로 두지 않아 주문 기록의 마지막 이동 줄에서 읽음) */
  function reasonOf(o) {
    if (o.status === 'HOLD') return o.holdReason || '';
    if (o.status === 'CANCEL') return o.cancelReason || '';
    if (o.status !== 'CN_HOLD') return '';
    if (o.holdReason) return o.holdReason;
    const key = '→ ' + PW.STATUS('CN_HOLD'), l = (o.log || []).filter(x => String(x.text || '').indexOf(key) >= 0).pop(), t = l ? String(l.text) : '', i = t.indexOf(' · ', t.indexOf(key));
    return i < 0 ? '' : t.slice(i + 3);
  }

  /* ---------- 자료 읽기 도구 ---------- */
  const mem = o => PW.member(o.memberId) || {};
  const qtySum = o => o.items.reduce((s, i) => s + (+i.qty || 0), 0);
  const cnySum = o => o.items.reduce((s, i) => s + (+i.qty || 0) * (+i.price || 0), 0);
  const yuan = n => '¥' + (Math.round(n * 100) / 100).toLocaleString('ko-KR');
  const kg = n => (Math.round((+n || 0) * 100) / 100) + '';
  const ctms = o => (o.receiver || {}).kind === 'biz' ? '사업자' : '개인';
  const centerName = o => ((PW.center(o.centerId) || {}).name || o.centerId || '').replace(/\s*센터$/, '');
  const mLabel = k => String((PW.METHODS[k] || {}).name || k || '').replace(/^LCL\s+해운$/, 'LCL해운');   // 아름 글자 'LCL해운'
  const methodName = o => mLabel(o.methodId);
  const addonText = o => (o.addons || []).map(a => { const m = PW.addon(a.code); return m ? m.name + (a.qty > 1 ? '×' + a.qty : '') : ''; }).filter(Boolean).join(' , ');
  const ship = o => (o.charges || []).filter(c => c.type === 'SHIP' && c.calc).pop();
  const itemNo = (o, i) => { const it = o.items[i] || {}; return it.proNo ? String(it.proNo) : o.id + '-' + (i + 1); };   // 상품번호 = 전체 일련번호(아름), 아직 없으면 주문번호-순번
  const can = (o, what) => (PW.canEdit ? PW.canEdit(o, what, 'admin') : { ok: true });
  const couponName = id => { if (!id) return ''; let c = null; PW.db.members.some(m => (c = (m.coupons || []).filter(x => x.id === id)[0])); return c ? c.name + (PW.couponText ? ' (' + PW.couponText(c) + ')' : '') : id; };
  /* 검색어와 맞는 글자를 색칠(아름: 상품번호·트래킹번호 검색) */
  const hl = (v, q) => { const t = String(v == null ? '' : v); if (!q) return esc(t); const i = t.toLowerCase().indexOf(String(q).toLowerCase()); return i < 0 ? esc(t) : esc(t.slice(0, i)) + '<mark class="ol-hit">' + esc(t.slice(i, i + String(q).length)) + '</mark>' + esc(t.slice(i + String(q).length)); };
  function photosOf(o, it) {
    let list = (it.photos || []).map(src => ({ src, by: '', at: it.arrivedAt || '', trk: it.tracking }));
    const trks = (PW.itemTrackings ? PW.itemTrackings(it) : [it.tracking]).concat(it.srcTracking || []).filter(Boolean).map(PW.norm);
    PW.db.packages.forEach(p => { if (trks.indexOf(PW.norm(p.tracking)) >= 0) (p.photos || []).forEach(src => list.push({ src, by: p.worker || '', at: p.at || '', trk: p.tracking })); });
    (it.errPhotos || []).forEach(src => list.push({ src, by: '', at: '', trk: it.tracking, err: true }));
    return list;
  }
  const photosOfOrder = o => o.items.reduce((a, it) => a.concat(photosOf(o, it)), []);
  /* 쿠팡·네이버 주문의 국내 배송 방식(주문 dest.domestic). 이름은 공용 PW.domesticLabel 이 있을 때만 */
  const domText = o => { const d = o.dest || {}; return d.domestic && d.type && d.type !== 'HOME' && typeof PW.domesticLabel === 'function' ? String(PW.domesticLabel(d.domestic) || '') : ''; };
  const hasNodata = o => PW.db.nodata.some(n => n.orderId === o.id);
  const stateTag = o => { const g = (PW.STATUS_TABLE[o.status] || {}).group; return `<span class="tag ${g === '오류' ? 'bad' : WAITPAY.indexOf(o.status) >= 0 ? 'warn' : ['OUT_DONE', 'EXTRA_PAID', 'RET_DONE', 'REFUND_DONE', 'BUY_FINAL', 'STOCK_OUT'].indexOf(o.status) >= 0 ? 'gray' : 'ok'}">${esc(stName(o.status))}</span>`; };

  /* ---------- 검색 ---------- */
  const KEYWORDS = ['no', 'ivc', 'trk'];   // 이 칸에 글이 있으면 보관(출고완료 30일후) 주문까지 찾음
  const COND = ['center', 'type', 'method', 'ware', 'no', 'ivc', 'name', 'box', 'cons', 'ctms', 'prono', 'trk', 'shop', 'subtrk', 'login', 'en', 'pname', 'code', 'barcode', 'boxno', 'vac', 'nodata', 'stock', 'svc'];
  const has = (v, q) => String(v == null ? '' : v).toLowerCase().indexOf(String(q).toLowerCase()) >= 0;
  const hasN = (v, q) => PW.norm(v).indexOf(PW.norm(q)) >= 0;
  const pad2 = n => (n < 10 ? '0' : '') + n, ymd = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  /* 일자 기본값: 오늘 기준 6개월 전 ~ 오늘(아름). 주소에 from/to 가 있으면(빈 글 포함) 그 값 */
  function dates(p) { const t = new Date(), f = new Date(); f.setMonth(f.getMonth() - 6); const v = (x, def) => (x === undefined || x === '' ? def : x === '-' ? '' : x); return { from: v(p.from, ymd(f)), to: v(p.to, ymd(t)) }; }   // '-' = 지움
  function match(o, p) {
    const m = mem(o), r = o.receiver || {};
    if (p.center && o.centerId !== p.center) return false;
    if (p.type && (o.type || 'delivery') !== p.type) return false;
    if (p.method && o.methodId !== p.method) return false;
    /* 일자(등록일) 조건. 주문번호·운송장번호·트래킹번호로 찾을 때는 일자를 보지 않는다 — 6개월 넘은 주문을 번호로도 못 찾으면 업무가 막힘(아름이 그렇게 하는지는 미확인) */
    if (!KEYWORDS.some(k => p[k])) {
      const dt = dates(p);
      if (dt.from && o.created.slice(0, 10) < dt.from) return false;
      if (dt.to && o.created.slice(0, 10) > dt.to) return false;
    }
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
    if (p.subtrk === 'Y' && !p.trk && !any(it => (it.subTrackings || []).length)) return false;   // 서브트래킹만 고르면 서브 트래킹이 있는 주문
    if (p.shop && !any(it => has(it.shopOrderNo, p.shop))) return false;
    if (p.prono && !o.items.some((it, i) => hasN(itemNo(o, i), p.prono) || hasN(o.id + '-' + (i + 1), p.prono))) return false;
    if (p.en && !any(it => has(it.nameEn, p.en))) return false;
    if (p.pname && !any(it => has([it.name, it.color, it.size].join(' '), p.pname))) return false;
    if (p.code && !any(it => has(it.code, p.code))) return false;
    if (p.barcode && !any(it => hasN(it.barcode, p.barcode))) return false;
    if (p.boxno && !(has(o.boxNo, p.boxno) || (o.boxes || []).some(b => has(b.no, p.boxno)))) return false;
    return true;
  }
  /* 조건(주문상태·검색 칸) 없이 열면 목록을 내지 않는다(아름 실측 q9 표1-1: 0건 + 안내 글. 일자만 넓혀도 0건) */
  const hasCond = p => !!p.state || COND.some(k => p[k]);
  const EMPTY_GUIDE = '전체목록은 주문양이 많으면 부하가 걸리니 주문상태 클릭 또는 검색을 이용하십시오.';
  function listOf(p) {
    if (!hasCond(p)) return [];
    const all = PW.db.orders, kw = KEYWORDS.some(k => p[k]);
    return all.map((o, i) => [o, i]).filter(([o]) => (!p.state || inState(o, p.state, kw)) && match(o, p))
      .sort((a, b) => b[0].created.localeCompare(a[0].created) || b[1] - a[1]).map(x => x[0]);
  }

  /* ---------- 팝업 부르기 ---------- */
  function pop(name, label, ...args) { if (typeof ADM.pop[name] === 'function') { ADM.pop[name](...args); return true; } toast(label + ' 팝업은 준비 중입니다'); return false; }
  /* 여러 건 저장을 한 번에: 중간에 화면을 다시 그리지 않음 */
  let keepCk = null;   // 일괄 처리 뒤 다시 그려도 골라 둔 주문을 그대로
  function batch(fn) { ADM._quiet = true; keepCk = $$('.ol-list .ck:checked').map(el => el.value); try { return fn(); } finally { ADM._quiet = false; ADM.refresh(); } }
  function report(what, done, fails, note) {
    toast(what + ' ' + done + '건 됨' + (note || '') + (fails.length ? ' · ' + fails.length + '건 안 됨: ' + fails[0] + (fails.length > 1 ? ' 외' : '') : ''), !!fails.length && !done);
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
    if (ADM.pop.photo && !(it && !it.tracking && it.srcTracking && !(it.photos || []).length)) { if (it && !it.tracking) ADM.pop.photo(o.id, idx); else ADM.pop.photo(it ? it.tracking : o.id); return; }   // 트래킹 없는 상품은 그 상품 사진만. 재고에서 불러온 줄(srcTracking)은 그 화물 사진을 아래 표로
    const list = it ? photosOf(o, it) : photosOfOrder(o);
    ADM.modal('실사 이미지 — ' + (it ? (it.tracking || it.name) : o.id), list.length
      ? `<table class="list"><tr><th>번호</th><th>이미지</th><th>트래킹번호</th><th>작업자</th><th>실사일자</th></tr>${list.map((p, i) => `<tr><td>${i + 1}</td><td><a href="${esc(safeSrc(p.src))}" target="_blank" rel="noopener"><img class="ph-big" src="${esc(safeSrc(p.src))}" alt="실사 사진 ${i + 1}"></a></td><td class="mono">${esc(p.trk || '')}${p.err ? ' <span class="tag bad">오류</span>' : ''}</td><td>${esc(p.by)}</td><td>${esc(p.at)}</td></tr>`).join('')}</table>`
      : '<p class="empty">올라온 실사 사진이 없습니다.</p>', { width: 860 });
  }
  const camera = (o, idx) => { const n = (idx == null ? photosOfOrder(o) : photosOf(o, o.items[idx])).length; return n ? `<button class="cam" data-act="photo" data-id="${o.id}" ${idx == null ? '' : `data-idx="${idx}"`} title="실사 사진 ${n}장">📷${n}</button>` : ''; };

  /* ---------- 주문 한 건 처리 ---------- */
  /* sms: 일괄 줄의 「SMS 발송」 선택(줄 select 는 아름처럼 항상 발송안함). 사이트 알림함에는 늘 남기도록 notify 는 켜고, 문자·알림톡만 opt.sms 로 가린다 */
  function moveState(o, to, sms, memo) {
    if (o.status === to) return { ok: false, why: '이미 ' + stName(to) + ' 입니다 (' + o.id + ')' };
    const opt = { notify: true, sms: !!sms, memo: memo || '', quietBack: true };   // 되돌리는 변경에는 고객 알림(알림함·문자)을 내지 않는다 → 결과 r.back
    if (to === 'OUT_DONE') {
      if (!o.krTracking) return { ok: false, why: '국내 운송장 번호가 없습니다 (' + o.id + ')' };
      if (PW.due(o) > 0) return { ok: false, why: '결제 안 된 비용이 있습니다 (' + o.id + ')' };
    }
    if (to === 'OUT_READY' && !o.krTracking) return { ok: false, why: '운송장번호를 먼저 등록해 주십시오 (' + o.id + ')' };
    if (to === 'RET_DONE' && !(o.returnInfo || {}).tracking) return { ok: false, why: '반품 송장번호를 먼저 등록해 주십시오 (' + o.id + ')' };
    if (to === 'IN_PROG' && o.status === 'BUY_DONE' && o.items.some(i => !i.tracking)) return { ok: false, why: '상품의 트래킹번호를 먼저 넣어 주십시오 (' + o.id + ')' };
    const r = PW.setStatus(o.id, to, me(), opt);
    if (!r.ok && String(r.why || '').indexOf(o.id) < 0) r.why += ' (' + o.id + ')';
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
  /* 반품정보 수정(아름 OrderReturnPop_W). 반품신청은 팝업(order-pop.js), 팝업이 열리지 않는 상태(반품 결제대기·결제완료)는 같은 칸의 양식으로 — 저장 규칙은 공용 PW.canEdit(o, 'returnInfo') */
  function returnInfoEdit(o) {
    const c = can(o, 'returnInfo'); if (!c.ok) return toast(c.why, true);
    const n = $$('.modal').length;
    if (typeof ADM.pop.returnInfo === 'function') { ADM.pop.returnInfo(o.id); if ($$('.modal').length > n) return; const t = $('#toast'); if (t) t.hidden = true; }
    const ri = o.returnInfo || {}, rc = ri.receiver || {};
    formModal('반품정보 수정 - ' + o.id, [
      { k: 'way', label: '반품방법', type: 'select', options: PW.RETURN_WAYS, value: ri.way || PW.RETURN_WAYS[3] },
      { k: 'reason', label: '반품 사유', value: ri.reason || '' },
      { k: 'rname', label: '반품처 이름', value: rc.name || '' }, { k: 'rphone', label: '연락처', value: rc.phone || '' }, { k: 'rzip', label: '우편번호', value: rc.zip || '', w: '120px' }, { k: 'raddr', label: '주소', value: rc.addr || '' },
      { k: 'memo', label: '센터 요청사항', type: 'textarea', value: ri.memo || '' }
    ], v => { if (!v.rname || !v.rphone || !v.raddr) return { ok: false, why: '반품처 이름·연락처·주소를 적어 주십시오' };
      return PW.setReturnInfo(o.id, { way: v.way, reason: v.reason, receiver: Object.assign({}, rc, { name: v.rname, phone: v.rphone, zip: v.rzip, addr: v.raddr }), memo: v.memo }, me()); },
    { done: () => toast('반품정보를 저장했습니다') });
  }
  function refundDone(o) {
    formModal('환불완료 - ' + o.id, [
      { k: 'amount', label: '예치금으로 돌려줄 금액(₩)', type: 'number', value: 0, hint: '판매자 환불을 회원 예치금으로 넣을 때만 적습니다' }
    ], v => PW.refundReturn(o.id, v.amount, me()), { done: () => toast('환불완료로 넘겼습니다') });
  }
  /* 반품하기: 사유·반품처(이름·연락처·주소)는 꼭 적어야 함 */
  function returnForm(o, idxs) {
    const m = mem(o), need = [['reason', '반품 사유'], ['rname', '반품처 이름'], ['rphone', '반품처 연락처'], ['raddr', '반품처 주소']];
    formModal('반품하기 - ' + o.id + ' (상품 ' + idxs.length + '줄)', [
      { k: 'way', label: '반품방법', type: 'select', options: PW.RETURN_WAYS, value: PW.RETURN_WAYS[3] },
      { k: 'reason', label: '반품 사유 *', attr: 'required' },
      { k: 'rname', label: '반품처 이름 *', attr: 'required' }, { k: 'rphone', label: '연락처 *', attr: 'required' }, { k: 'rzip', label: '우편번호', w: '120px' }, { k: 'raddr', label: '주소 *', attr: 'required' },
      { k: 'memo', label: '센터 요청사항', type: 'textarea' },
      { type: 'note', k: '_', html: '* 표시는 꼭 적어야 합니다. 회원 ' + esc(m.name || '') + ' 의 반품대행 주문이 새로 생깁니다. 일부만 반품하면 그 상품 줄은 이 주문에서 빠집니다.' }
    ], v => { const miss = need.filter(x => !v[x[0]]).map(x => x[1]); if (miss.length) return { ok: false, why: miss.join('·') + ' 을(를) 적어 주십시오' };
      return PW.requestReturn(o.id, idxs, { way: v.way, reason: v.reason, receiver: { name: v.rname, phone: v.rphone, zip: v.rzip, addr: v.raddr }, memo: v.memo }, me()); },
    { done: r => { toast('반품 주문 ' + r.id + ' 을 만들었습니다'); ADM.go('order/view', { id: r.id }); } });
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

  /* ---------- 줄 단추 (상태마다 다름 — 아름 2-5 표. 아름에 없는 단추는 select 아래 맨 끝 줄에) ---------- */
  const B = (label, act, o, cls, extra) => `<button class="btn ${cls || ''}" data-act="${act}" data-id="${o.id}" ${extra || ''}>${esc(label)}</button>`;
  const MERGE_ST = () => PW.MERGE_STATES || ['REQ', 'IN_PROG'];
  function rowBtns(o) {
    const s = o.status, b = [], x = [], buy = o.type === 'buy', open = PW.openCharges(o), hasCh = t => open.some(c => c.type === t), on = list => list.indexOf(s) >= 0;
    if (isArch(o)) {   // 출고완료 30일후: 주문복사·주문 문의·통관조회만(아름), 상태변경 선택지 없음
      if (o.type !== 'return' && o.type !== 'stock') b.push(B('주문복사', 'copy', o, 'green'));
      b.push(B('주문 문의', 'chat', o)); if (o.krTracking) b.push(B('통관조회', 'customs', o, 'gray'));
      return `<div class="ol-btns">${b.join('')}</div><select class="rowstate" disabled aria-label="${o.id} 주문상태 변경"><option>${esc(stName(s, o))}</option></select><div class="ol-btns ol-btns--ours">${B('고객메모', 'custMemo', o, 'gray')}${camera(o)}</div>`;
    }
    if (o.type !== 'return' && o.type !== 'stock') b.push(B('주문복사', 'copy', o, 'green'));
    if (MERGE_ST().indexOf(s) >= 0 || s === 'IN_DONE') b.push(B('묶음', 'merge', o));   // 아름 2-5 표: 접수신청·입고처리중·입고완료 줄에 단추(입고완료 주문도 묶음 팝업에서 묶임 — 비용 청구 뒤 주문은 공용이 거부)
    if (on(['REQ', 'IN_PROG', 'IN_DONE'])) b.push(B('나눔', 'split', o));
    if (on(['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'ERR_IN', 'NOT_ARRIVED', 'CANCEL', 'BUY_QUOTE', 'RET_REQ', 'STOCK_REQ'])) b.push(B('삭제', 'del', o, 'red'));
    b.push(B('주문 문의', 'chat', o));
    if (on(['BUY_PAID', 'PAID']) && (o.charges || []).some(c => c.type === 'BUY' && c.state === 'PAID')) b.push(B('결제취소', 'payList', o, 'red'));   // 아름 실측(q9 표1-6): 「구매비용(결제완료)」가 있는 주문에만. 줄 순서: 주문 문의 → 결제취소 → 구매전체환불 → 비용 → 수취인수정
    if (buy && on(['BUY_PAID', 'BUY_DONE', 'IN_PROG', 'IN_DONE', 'ERR_IN'])) b.push(B('구매전체환불', 'refundBuy', o, 'red'));
    if (on(['BUY_QUOTE', 'BUY_PAY_WAIT'])) b.push(B('구매비용', 'buyCharge', o, 'pink'));
    if (on(['IN_PROG', 'IN_DONE', 'PACK'])) b.push(B('배송비용', 'shipCharge', o, 'pink'));   // 오류무시 줄은 아름에 [배송비용] 없음(q9 표1-5) → 아래 우리 줄로
    if (on(['OUT_DONE'])) b.push(B('추가비용', 'extraCharge', o, 'pink'));
    if (on(['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'PACK', 'PAID', 'OUT_READY', 'BUY_QUOTE', 'BUY_PAY_WAIT', 'BUY_PAID', 'BUY_DONE', 'RET_REQ', 'CN_HOLD'])) b.push(B('수취인수정', 'consignee', o));
    if (o.type === 'return' && on(['RET_REQ', 'RET_PAY_WAIT'])) b.push(B('수취인수정', 'retInfo', o, '', 'title="반품정보 수정"'));   // 아름: 같은 글자 「수취인수정」 단추가 반품정보 팝업(OrderReturnPop_W)을 엶
    if (on(['RET_REQ', 'RET_PAY_WAIT'])) b.push(B('반품비용', 'returnCharge', o, 'pink'));
    if (open.length) {
      const nm = hasCh('SHIP') ? '국제 배송비용' : hasCh('BUY') ? '구매비용' : hasCh('RETURN') ? '반품비용' : hasCh('CUSTOMS') ? '통관비용' : '추가비용';
      b.push(B(nm + ' 리셋', 'reset', o, 'red'), B(nm + ' 무통장 처리', 'bank', o, 'red'));   // 아름: 둘 다 빨강 테두리
    }
    if (on(['IN_DONE', 'PACK', 'PAY_WAIT', 'PAID', 'OUT_READY', 'OUT_DONE']) && o.type !== 'stock' && o.type !== 'return') b.push(B('운송장등록', 'ivcNo', o));
    if (on(['PAY_WAIT', 'PAID', 'OUT_READY'])) b.push(B('운송장 박스수 변경', 'boxCount', o), B('서브운송장 수정', 'subIvc', o));
    if (on(['REQ', 'IN_PROG', 'IN_DONE', 'PACK', 'PAY_WAIT', 'PAID', 'OUT_READY', 'OUT_DONE', 'EXTRA_WAIT'])) b.push(B('화물운송장등록', 'cargoIvc', o));
    if (o.krTracking) b.push(B('통관조회', 'customs', o, 'gray'));
    /* 아름에 없는 것 */
    const krOk = typeof PW.canKr === 'function' ? PW.canKr(o, 'no').ok : o.type !== 'stock' && o.type !== 'return';   // 재고·반품·신청취소 주문에는 국내 운송장 단추를 내지 않음
    if (s === 'NOT_ARRIVED') x.push(B('수취인수정', 'consignee', o));
    /* 6차 v1 표2-1: 오류무시 줄에는 [배송비용] 단추를 내지 않는다(아름 q9 표1-5 — 주문복사·삭제·주문 문의·통관조회뿐). 배송비용은 주문보기 화면의 단추나 입고완료로 옮긴 뒤에 */
    if (on(['EXTRA_WAIT', 'EXTRA_PAID'])) x.push(B('추가비용', 'extraCharge', o, 'pink'));
    if (on(['EXTRA_WAIT', 'HOLD']) && krOk) x.push(B('운송장등록', 'ivcNo', o));
    if (o.type === 'return' && s === 'RET_PAID' && can(o, 'returnInfo').ok) x.push(B('반품정보', 'retInfo', o));
    if (o.stockOrderId && o.type !== 'stock' && on(['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'PACK', 'NOT_ARRIVED', 'PAY_WAIT']) && typeof PW.cancelStockShip === 'function') x.push(B('신청취소', 'stockShipCancel', o, 'red', 'title="재고 배송 신청을 취소하고 재고 수량을 되돌립니다"'));
    if ((o.dest || {}).type === 'ROCKET' && typeof ADM.pop.coupangDocs === 'function') x.push(B('쿠팡 문서', 'coupangDocs', o));
    if (on(['RET_PAID', 'RET_DONE'])) x.push(B('반품 운송장등록', 'retTrk', o));
    if (s === 'RET_PAID') x.push(B('반품완료', 'retDone', o, 'fill'));
    if (s === 'RET_DONE') x.push(B('환불완료', 'refundDone', o, 'fill'));
    if (s === 'STOCK_READY') x.push(B('재고 배송신청', 'stockShip', o, 'fill'));
    if (on(['OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID'])) x.push(B('통관비용', 'customsCharge', o, 'pink'));
    if (on(['IN_DONE', 'PACK', 'PAID', 'OUT_READY', 'OUT_DONE'])) x.push(B('운송장출력', 'ivcPrint', o, 'gray'));
    x.push(B('고객메모', 'custMemo', o, 'gray'));
    if (typeof ADM.pop.pack === 'function' && o.type !== 'stock' && o.type !== 'return' && (PW.PACK_STATES || []).indexOf(s) >= 0) x.push(B('포장작업', 'pack', o, 'green', 'title="박스별 상품 담기 · 파렛트"'));   // 7차 g2 A3
    if (typeof ADM.pop.packExcel === 'function' && o.type !== 'stock' && (o.packing || (o.boxes || []).length)) x.push(B('포장명세', 'packXls', o, 'green', 'title="포장명세(인보이스) 엑셀 · 중·한 병기"'));   // 7차 g2 A4
    if (typeof PW.canRack !== 'function' || PW.canRack(o).ok) x.push(B('랙발행', 'rackIssue', o, 'gray'));   // 나간 화물·끝난 주문·미입고 주문에는 랙 단추 없음
    const nb = PW.boxCount ? PW.boxCount(o) : 1;
    x.push(`<label class="ol-boxsel" title="박스 수를 바로 바꿉니다(아름은 [운송장 박스수 변경] 팝업)">박스 수 <select data-chg="box" data-id="${o.id}" aria-label="${o.id} 박스 수">${opts(Array.from({ length: Math.max(20, nb) }, (_, i) => i + 1), nb)}</select></label>`);
    const cam = camera(o); if (cam) x.push(cam);
    const sel = `<select class="rowstate" data-chg="rowstate" data-id="${o.id}" aria-label="${o.id} 주문상태 변경"><option value="">${esc(stName(s, o) + (ST_SUB[s] ? '(' + ST_SUB[s] + ')' : ''))}</option>${nextOpts(s, o)}</select>`;
    return `<div class="ol-btns">${b.join('')}</div>${sel}<div class="ol-btns ol-btns--ours" title="아름에 없는 단추">${x.join('')}</div>`;
  }

  /* ---------- ＋ 펼침: 상품 줄 (아름 OrderPro_S) ---------- */
  const ITEM_STATES = ['WAIT', 'CENTER', 'ARRIVED', 'PART', 'ERR', 'SOLDOUT', 'DISCARD'];
  const usdOf = cny => (Math.round(cny * PW.db.settings.fx.CNY / (PW.db.settings.fx.USD || 1380) * 100) / 100).toFixed(2);
  const y2 = n => '¥' + (+n || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const ndNo = (o, it) => { const i = PW.db.nodata.findIndex(n => n.orderId === o.id && it.tracking && PW.norm(n.tracking) === PW.norm(it.tracking)); return i < 0 ? 0 : i + 1; };
  const CN_TRACK = 'https://www.guoguo-app.com';   // 중국 택배 조회(菜鸟): 번호를 복사하고 새 창
  const trkBtn = t => `<button type="button" class="link blue bold" data-act="cnTrk" data-trk-no="${esc(t)}" title="번호를 복사하고 중국 택배 조회를 엽니다">[조회]</button>`;
  /* 고객이 넣은 주소는 http:/https: 만 링크로(사진은 data:image 도). 아니면 빈 글 → 링크 없이 글자만 */
  const safeUrl = u => (PW.safeUrl ? PW.safeUrl(u) : (/^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : ''));
  const safeSrc = u => (PW.safeUrl ? PW.safeUrl(u, 'img') : (/^(https?:\/\/|data:image\/)/i.test(String(u || '').trim()) ? String(u).trim() : ''));
  const imemo = it => (PW.itemMemo ? PW.itemMemo(it) : it.memo || '');
  /* 오더번호를 고칠 수 있는 상태(아름 주문보기 실측: 결제완료·출고보류·출고완료·추가비용·신청취소·반품 결제 뒤에는 칸이 글자로) */
  /* 트래킹번호를 넣을 수 있는 상태: 비용 청구 전·끝나지 않은 주문(입고예정 상품만 — 공용 setItemTracking 이 입고된 상품은 막음) */
  const trkOk = o => !isArch(o) && ['PACK', 'PAY_WAIT', 'PAID', 'OUT_READY', 'OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID', 'HOLD', 'RET_PAY_WAIT', 'RET_PAID', 'RET_DONE', 'REFUND_DONE', 'CANCEL', 'BUY_FINAL', 'STOCK_READY', 'STOCK_OUT'].indexOf(o.status) < 0;
  const onoOk = o => isArch(o) || ['PAID', 'HOLD', 'OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID', 'CANCEL', 'RET_PAY_WAIT', 'RET_PAID', 'RET_DONE', 'REFUND_DONE', 'BUY_FINAL', 'STOCK_OUT'].indexOf(o.status) < 0;
  /* 고객 화면이 얹은 칸(통관 품명·목록통관 여부·중국 내 배송비·판매자 메모·바코드·재고에서 불러온 줄)과 재고 부족 표시 */
  function itemExtra(o, it) {
    const a = [];
    if (it.stockShort) a.push('<span class="tag bad">재고 부족</span>');
    if (it.stockOrderId) a.push(`<span class="tag warn" title="재고에서 불러온 상품 줄">재고 ${esc(it.stockNo || it.stockOrderId)}${it.stockIdx != null && it.stockIdx !== '' ? '-' + (+it.stockIdx + 1) : ''}</span>`);
    if (it.customsName || it.listOk != null) a.push(`<span class="${it.listOk === false ? 'red' : 'muted'}">[${it.listOk === false ? '일반통관' : '목록통관'}] ${D(it.customsName || '')}</span>`);
    if (it.barcode) a.push(`<span class="muted">바코드 <span class="mono">${esc(it.barcode)}</span></span>`);
    if (+it.cnShip > 0) a.push(`<span class="muted">중국 내 배송비 ${y2(it.cnShip)}</span>`);
    if (it.sellerMsg) a.push(`<span class="muted">판매자에게: ${D(it.sellerMsg)}</span>`);
    return a;
  }
  const BUY_CANCEL = ['BUY_QUOTE', 'BUY_PAY_WAIT', 'BUY_PAID', 'BUY_DONE', 'REQ', 'IN_PROG', 'IN_DONE', 'ERR_IN', 'NOT_ARRIVED'];   // 상품취소가 되는 상태(공용 PW.cancelBuyItem 과 같음)
  function itemsBlock(o, p) {
    p = p || {};
    const ce = can(o, 'items'), cs = can(o, 'state'), arch = isArch(o), edit = ce.ok && !arch, ono = onoOk(o), stOk = cs.ok && !arch, tOk = trkOk(o);
    const cancelBuy = o.type === 'buy' && typeof PW.cancelBuyItem === 'function' && BUY_CANCEL.indexOf(o.status) >= 0 && !(o.charges || []).some(c => c.type !== 'BUY');
    const rows = o.items.map((it, i) => {
      const subs = it.subTrackings || [], arr = (it.arrivedSubs || []).map(PW.norm), nd = ndNo(o, it), nph = photosOf(o, it).length, sum = (+it.price || 0) * (+it.qty || 0);
      const arrived = it.state === 'ARRIVED', ex = itemExtra(o, it);
      const trk = it.tracking && (it.state !== 'WAIT' || !tOk)
        ? `<b class="blue mono">[${hl(it.tracking, p.trk)}]</b> ${trkBtn(it.tracking)}`
        : it.srcTracking ? `<span class="mono muted">[재고 ${hl(it.srcTracking, p.trk)}]</span>`
          : tOk ? `<input class="mono" data-trk="${i}" data-oid="${o.id}" value="${esc(dv('trk:' + o.id + ':' + i, it.tracking))}" aria-label="트래킹번호" style="width:130px"> <button class="btn" data-act="trkSave" data-id="${o.id}" data-idx="${i}">트래킹저장</button>${it.tracking ? `<div>${trkBtn(it.tracking)}</div>` : ''}` : '';
      return `<tr>
        <td><label><input type="checkbox" class="ick" value="${i}"> ${hl(itemNo(o, i), p.prono)}</label>${nd ? `<div class="red bold">[노데이터${nd}]</div>` : ''}<div class="ol-btns"><button class="btn green" data-act="proLog" data-id="${o.id}" data-idx="${i}">상품로그</button>${edit ? `<button class="btn" data-act="proEdit" data-id="${o.id}" data-idx="${i}">수정</button>` : ''}</div>${edit ? `<div class="ol-btns"><button class="btn pink" data-act="subTrk" data-id="${o.id}" data-idx="${i}">Sub Tracking 등록</button></div>` : ''}</td>
        <td>${safeSrc(it.img) ? `<img class="ph" src="${esc(safeSrc(it.img))}" alt="">` : '<span class="ph ph--none">사진 없음</span>'}</td>
        <td class="l">[${esc(it.category || '')}]<br>${safeUrl(it.url) ? `<a class="blue" data-noi18n href="${esc(safeUrl(it.url))}" target="_blank" rel="noopener">${esc(it.name || it.nameEn)}</a>` : `<span class="blue" data-noi18n>${esc(it.name || it.nameEn)}</span>`}${it.nameEn && it.name && it.nameEn !== it.name ? `<div class="muted" data-noi18n>${esc(it.nameEn)}</div>` : ''}${it.errReason ? `<div class="red">오류: ${D(it.errReason + (it.errMemo ? ' · ' + it.errMemo : ''))}</div>` : ''}${ex.length ? `<div class="ol-ix">${ex.join(' ')}</div>` : ''}</td>
        <td data-noi18n>[${esc(it.shop || it.brand || '')}]<br>${esc(it.code || '')}</td>
        <td>${trk}${subs.length ? `<div class="mono muted">[Sub Tracking] ${subs.map(s => (p.subtrk === 'Y' ? hl(s, p.trk) : esc(s)) + (arr.indexOf(PW.norm(s)) >= 0 ? '✓' : '')).join(', ')}</div>` : ''}
          <div><button class="btn green" data-act="photo" data-id="${o.id}" data-idx="${i}">실사보기${nph ? ' 📷' + nph : ''}</button></div>
          ${ono ? `<div><input data-ono="${i}" data-oid="${o.id}" value="${esc(dv('ono:' + o.id + ':' + i, it.shopOrderNo))}" placeholder="오더번호 입력" aria-label="오더번호" style="width:130px"></div><div><button class="btn" data-act="onoSave" data-id="${o.id}" data-idx="${i}">오더번호저장</button></div>` : `<div>${esc(it.shopOrderNo || '')}</div>`}</td>
        <td data-noi18n>[${esc(it.color || '')}]<br><b>${esc(it.size || '')}</b></td>
        <td class="r">${y2(it.price)} * <b class="blue">${num(it.qty)}</b><br><b>${y2(sum)}</b> ( $ ${usdOf(sum)} )${o.type === 'stock' ? `<div class="red">남은 수량 ${num(it.remain)}</div>` : ''}${cancelBuy && !/SOLDOUT|DISCARD/.test(it.state) ? `<div class="ol-cq"><select data-cq="${i}" aria-label="취소할 수량">${opts(Array.from({ length: Math.max(1, +it.qty || 1) }, (_, k) => k + 1), +it.qty || 1)}</select> <button class="btn red" data-act="proCancel" data-id="${o.id}" data-idx="${i}">상품취소</button></div>` : ''}</td>
        <td>[${esc(it.rack || o.rack || '')}]<br><span class="muted">${esc(it.prevRack || '')}</span></td>
        <td><b class="${it.state === 'ERR' ? 'red' : arrived ? 'blue' : ''}">${esc(PW.ITEM_STATE[it.state] || it.state)}</b>${it.state === 'PART' && it.partQty ? ` <span class="muted">${num(it.partQty)}개</span>` : ''}<br><select data-chg="itemstate" data-id="${o.id}" data-idx="${i}" aria-label="상품 입고상태" ${stOk ? '' : `disabled title="${esc(cs.why || '출고완료 30일후 주문입니다')}"`}>${opts(ITEM_STATES.map(k => [k, PW.ITEM_STATE[k]]), it.state)}</select>${it.arrivedAt ? `<div class="bold">[ ${esc(it.arrivedAt.slice(0, 10))} ]</div>` : ''}</td>
      </tr><tr class="imemo"><td></td><td colspan="8" class="l"><span class="imemo__h">상품 메모</span> : <input data-imemo="${i}" data-oid="${o.id}" value="${esc(dv('imemo:' + o.id + ':' + i, imemo(it)))}" aria-label="상품 메모" style="width:76%"> <button class="btn" data-act="imemoSave" data-id="${o.id}" data-idx="${i}">등록</button></td></tr>`;
    }).join('');
    return `<table class="list ol-items" data-items="${o.id}"><tr><th><label><input type="checkbox" data-iall> 번호</label></th><th></th><th>[통관품목]<br>상품명</th><th>[브랜드/셀러]<br>상품코드</th><th>[Tracking No]<br>Order No</th><th>[색상]<br>사이즈</th><th>단가 * 수량<br>총액</th><th>[랙번호]<br>이전 랙번호</th><th>-</th></tr>${rows}
      <tr class="imemo"><td colspan="9" class="l"><button class="plus" data-act="toggle" data-id="${o.id}" title="접기">－</button> <select data-istate="${o.id}" aria-label="선택 상품 상태변경" ${stOk ? '' : 'disabled'}>${opts(ITEM_STATES.map(k => [k, PW.ITEM_STATE[k]]), '', '= 상태변경')}</select> <button class="btn" data-act="itemsState" data-id="${o.id}" ${stOk ? '' : `disabled title="${esc(cs.why || '')}"`}>상태변경</button></td></tr></table>`;
  }

  /* ---------- 목록 한 줄 (아름 Order_L 11칸) ---------- */
  /* 개인통관고유부호 확인 결과(아름 글자 둘): 유효 / 불일치(형식이 틀리거나 조회 결과가 다름). 사업자·통관 정보 없는 주문은 빈 글 */
  function pcccOk(r) {
    if (!r || r.kind === 'biz' || !r.pccc) return '';
    if (typeof PW.pcccView === 'function') return PW.pcccView({ receiver: r }).state;   // 5차: 공용 기준(형식만 확인 = 유효, 형식 틀림·조회 결과 다름 = 불일치)
    if (!/^P\d{12}$/i.test(r.pccc)) return '불일치';
    return r.pcccBad ? '불일치' : '유효';
  }
  const pcccWhy = r => (typeof PW.pcccView === 'function' && r ? PW.pcccView({ receiver: r }).why : '') || '';
  /* 화면 글자는 아름처럼 둘뿐. 관세청 조회 전(형식만 맞음)인 유효는 마우스를 올리면 설명 */
  const pcccTip = r => (r && r.pccc && /^P\d{12}$/i.test(r.pccc) && !r.pcccBad && r.pcccReal !== true ? '관세청 조회 전입니다 (형식만 확인)' : '');
  const pcccHtml = (v, r) => (v === '불일치' ? `<span class="red">불일치${pcccWhy(r) ? '[' + D(pcccWhy(r)) + ']' : ''}</span>` : pcccTip(r) ? `<span title="${pcccTip(r)}">유효</span>` : v);
  function row(o, open, p) {
    p = p || {};
    const m = mem(o), r = o.receiver || {}, sh = ship(o), dest = PW.destText(o), v = pcccOk(r), d = o.dest || {};
    const kind = PW.orderKind ? PW.orderKind(o) : '배송대행', cny = cnySum(o), nph = photosOfOrder(o).length;
    /* 결제금액 칸(아름 3가지): 미입금 · 입금대기중(고객이 무통장 입금을 신청해 둠) · 결제완료. 결제완료 구매비용은 상품취소 환불을 뺀 금액 */
    const payState = c => { if (c.state === 'PAID') return '결제완료'; const cv = PW.chargeView ? PW.chargeView(o, c) : null; return cv && cv.waitBank > 0 ? '입금대기중' : '미입금'; };
    const payAmt = c => (c.state === 'PAID' && typeof PW.chargeNet === 'function' ? PW.chargeNet(c) : c.amount);
    const pays = (o.charges || []).map(c => `<button class="paybtn ${c.state === 'PAID' ? 'paid' : ''}" data-act="payDetail" data-id="${o.id}">${esc(chName(c.type))}(${payState(c)})<br>${won(payAmt(c)).replace('₩', '￦')}</button>`).join('');
    const weight = sh ? `<div class="muted">${kg(sh.calc.applyW)}${esc(sh.calc.unit)} (실 ${kg(sh.calc.realW)} / 부피 ${kg(sh.calc.volW)})</div>` : '';
    const prev = (o.prevOrderIds || []).map(x => `<button type="button" class="link blue" data-act="preOrder" data-id="${o.id}" data-prev="${esc(x)}" title="사전 주문 보기">${esc(x)}</button>`).join('<br>');
    const mreq = o.mergeReq ? `<div class="ol-mreq"><span class="tag warn">묶음 신청</span><br><span class="muted">${(o.mergeReq.ids || []).map(esc).join(', ')}</span>${MERGE_ST().indexOf(o.status) < 0 && o.status !== 'IN_DONE' ? '<br>' + B('묶음', 'merge', o, 'fill') : ''}</div>` : '';
    const cargo = (o.cargoTrackings || []).map(x => esc(x.no || x)).join(', ');
    const ware = PW.wareState(o), stockLine = o.type !== 'stock' && (!!o.stockOrderId || o.items.some(i => i.stockOrderId));
    const cls = '';   // 아름: 입고완료 줄도 흰 바탕
    const src = o.type === 'return' ? ['원 주문번호', o.prevOrderIds || []] : o.stockOrderId ? ['재고번호', [(typeof PW.stockNo === 'function' && PW.stockNo(o.stockOrderId)) || o.stockOrderId]] : null;   // 6차 v3 표1-6: 재고 목록과 같은 번호(S…)
    const cons = r.nameKo || r.nameEn ? `${D(r.nameKo || r.nameEn || '')} (${ctms(o)}/${pcccHtml(v, r)})` : '';
    const book = d.type && d.type !== 'HOME' && d.bookingNo ? `<div class="muted" title="${esc([d.memo, d.labelReq ? '바코드 부착 요청' : ''].filter(Boolean).join(' · '))}">예약번호 <span data-noi18n>${esc(d.bookingNo)}</span></div>` : '';   // 입고예약일은 위 태그(PW.destText)에 이미 있음
    const why = reasonOf(o), over = typeof PW.boxOverText === 'function' ? PW.boxOverText(o) : '';
    const cargoName = PW.krCarrierName ? PW.krCarrierName(o.cargoCarrier) : o.cargoCarrier;
    const head = `<tr class="ol-row ${cls}" data-row="${o.id}">
      <td class="ol-no"><label><input type="checkbox" class="ck" value="${o.id}" aria-label="${o.id} 고르기"> <b class="ono">${hl(o.id, p.no)}</b></label>${src && src[1].length ? `<div class="muted">${src[0]} :<br><span class="red">${src[1].map(esc).join('<br>')}</span></div>` : ''}
        <div><button class="plus" data-act="toggle" data-id="${o.id}" aria-expanded="${open}" title="상품 ${open ? '접기' : '펼치기'}">${open ? '－' : '＋'}</button></div>
        <div class="ol-btns"><a class="btn gray" href="#/order/view?id=${o.id}">주문보기</a>${B('주문로그', 'orderLog', o, 'green')}</div></td>
      <td><span class="muted">${esc(kind)}</span><br><b>${esc(centerName(o))} / ${esc(methodName(o))}</b><br><b class="${o.autoPay ? 'blue' : 'red'}">${o.autoPay ? '자동결제' : '수동결제'}</b>${dest ? `<div><span class="tag">${esc(dest)}</span>${domText(o) ? ` <span class="tag gray ol-dom" title="국내 배송 방식">${esc(domText(o))}</span>` : ''}</div>` : ''}${book}${o.taxInvoice && o.taxInvoice.req ? '<div><span class="tag warn">세금계산서 요청</span></div>' : ''}</td>
      <td><b class="blue" data-noi18n>${esc(m.name || '')} (${esc(m.box || '')})</b><br>${cons}</td>
      <td>${prev}${mreq}</td>
      <td>${o.items.filter(i => i.tracking || i.srcTracking).length}<br>${PW.arrived(o)}</td>
      <td class="r"><b class="red">${num(qtySum(o))} / ${y2(cny)}</b><br>( $ ${usdOf(cny)} )</td>
      <td>${pays}${weight}</td>
      <td>${o.krTracking ? `<button class="link mono" data-act="customs" data-id="${o.id}" title="${esc(o.krCarrier || '')}">${hl(o.krTracking, p.ivc)}</button>` : ''}${(o.subTrackings || []).length ? `<div class="muted mono">${o.subTrackings.map(x => esc(x.no || x)).join('<br>')}</div>` : ''}${cargo ? `<div class="mono">${esc(cargoName || '화물')} ${cargo}</div>` : ''}${(o.returnInfo || {}).tracking ? `<div class="mono">반품 ${esc(o.returnInfo.tracking)}</div>` : ''}
        <div class="muted">${esc((o.shippedAt || '').slice(0, 10))}</div><div>${esc(o.rack || '')}</div>
        <div class="ol-boxn">박스 수 : ${PW.boxCount ? PW.boxCount(o) : 1}</div>${over ? `<div class="red ol-over" title="${esc(over)}">박스 기준 초과</div>` : ''}</td>
      <td><span class="${ware === '입고완료' ? 'blue' : ware === '입고예정' ? 'muted' : ''}">${ware}</span><br><b>${esc(stName(o.status, o))}</b>${isArch(o) ? '' : stSub(o.status)}${o.type === 'stock' || stockLine ? '<br><b class="red">재고주문건</b>' : ''}${o.items.some(i => i.stockShort) ? '<br><span class="tag bad">재고 부족</span>' : ''}${!isArch(o) && typeof PW.needRack === 'function' && PW.needRack(o) ? '<br><span class="tag warn" title="센터에 도착했고 랙 지정을 기다리는 상품이 있습니다">랙 지정 대기</span>' : ''}${why ? `<div class="muted" data-noi18n>${esc(why)}</div>` : ''}</td>
      <td class="ol-dt">${esc(o.created)}<br>${esc(o.updated || '')}</td>
      <td class="ol-act" rowspan="2">${rowBtns(o)}</td></tr>`;
    const sub = `<tr class="sub ${cls}"><td></td><td colspan="9">
      <div class="ol-sub"><span>부가서비스</span>: <b>${esc(addonText(o))}</b></div>
      <div class="ol-sub"><span>물류센터 요청사항</span>: ${D(o.centerMemo || '')}</div>
      <div class="ol-sub"><span>관리자 메모</span>: <input data-memo="${o.id}" value="${esc(dv('memo:' + o.id, o.adminMemo))}" aria-label="${o.id} 관리자 메모"> <button class="btn" data-act="memoSave" data-id="${o.id}">등록</button></div>
      ${open ? itemsBlock(o, p) : ''}</td></tr>`;
    return head + sub;
  }

  /* ---------- 목록 아래 일괄 줄 (아름 2-6) ---------- */
  function bulkBar(p, rows) {
    const st = p.state, real = st && PW.STATUS_TABLE[st];
    if (!st) return '';   // 9차(s3): 아름처럼 주문상태를 고르지 않은 기본 목록에는 일괄줄 없음
    /* 한 칸에 여러 상태가 함께 나오는 목록(오류입고 + 미도착 등)은 보이는 줄 모두에 통하는 선택지만 */
    const codes = real ? (rows || []).filter(o => !isArch(o)).map(o => o.status).filter((c, i, a) => a.indexOf(c) === i) : [];
    const b = [`<select data-bulk="to" aria-label="바꿀 상태" ${real ? '' : 'title="주문상태를 고른 목록에서 씁니다"'}><option value="">= 상태변경</option>${real ? nextOpts(codes.indexOf(st) >= 0 || !codes.length ? st : codes[0], null, codes.length > 1 ? codes : null) : ''}</select>`,
      `<select data-bulk="sms" aria-label="SMS 발송"><option value="N">SMS 발송안함</option><option value="Y">SMS 발송</option></select>`,
      `<button class="btn" data-act="bulkState">상태변경</button>`];
    if (WAITPAY.indexOf(st) >= 0) b.push('<button class="btn green" data-act="bulkReq">입금요청</button>', '<button class="btn" data-act="bulkPay">예치금 결제</button>');   // 아름 색: 초록 테두리 / 파랑 테두리
    if (st === 'OUT_DONE') b.push('<button class="btn red" data-act="bulkOutCancel">출고취소</button>');
    if (st === 'BUY_DONE') b.push('<button class="btn purple" data-act="bulkMove">배송전환</button>');   // 아름 색: 보라 테두리 흰 바탕
    b.push('<button class="btn green ol-ours-btn" data-act="bulkPackXls" title="고른 주문의 포장명세(인보이스) 엑셀 · 아름에 없는 단추">포장명세 엑셀</button>');   // 7차 g2 A4
    b.push('<button class="btn red ol-ours-btn" data-act="bulkDel" title="아름에 없는 단추 · 입고완료된 건이 있는 주문은 지워지지 않습니다">삭제</button>');
    return `<div class="btnrow ol-bulk">${b.join('')}</div>`;
  }
  /* ---------- 화면: 주문전체 ---------- */
  /* 검색 줄: 아름 한 줄 구성(17칸 + 검색) 그대로. 「추가 검색」 11칸과 엑셀 단추 2개는 아름에 없으므로 그 다음 맨 끝 줄에 */
  function searchBox(p) {
    const S = PW.db.settings, dt = dates(p), t = (k, label, cls) => `<label>${label}<input data-s="${k}" value="${esc(p[k] || '')}" class="${cls || ''}"></label>`;
    const s = (k, label, list, first, cls) => `<label>${label}<select data-s="${k}" class="${cls || ''}">${opts(list, p[k], first)}</select></label>`;
    const states = BOARD.map(([g, , list]) => `<optgroup label="[${g}]">${list.map(([k, n]) => `<option value="${k}" ${p.state === k ? 'selected' : ''}>${n}</option>`).join('')}</optgroup>`).join('')
      + `<optgroup label="[포스트윙]">${OURS.map(([k, n]) => `<option value="${k}" ${p.state === k ? 'selected' : ''}>${n}</option>`).join('')}</optgroup>`;   // 7차 D1: 아름에 없는 상태는 맨 끝 묶음으로 늘 고를 수 있게
    const yn = [['Y', '예'], ['N', '아니오']], SEL = '= 선택';
    const extraOn = ['login', 'en', 'pname', 'code', 'barcode', 'boxno', 'vac', 'nodata', 'stock', 'svc'].some(k => p[k]);
    const centers = S.centers.filter(c => c.use !== false || c.id === p.center).map(c => [c.id, '[중국] ' + c.name.replace(/\s*센터$/, '')]);
    return `<form class="search" id="olSearch">
      <label>page<select data-s="size" class="w-s">${opts([10, 20, 30, 40, 50, 60, 70, 80, 90, 100], +p.size || 20)}</select></label>
      ${s('center', '센터', centers, SEL)}
      <label>주문상태<select data-s="state"><option value="">${SEL}</option>${states}</select></label>
      ${s('type', '신청구분', [['delivery', '배송대행'], ['buy', '구매대행'], ['return', '반품대행'], ['mall', '쇼핑몰'], ['stock', '재고관리']], SEL, 'w-s')}
      ${s('method', '운송방식', Object.keys(PW.METHODS).map(k => [k, mLabel(k)]), SEL, 'w-s')}
      ${s('ware', '입고상태', [['WAIT', '입고예정'], ['PART', '부분입고'], ['DONE', '입고완료']], SEL, 'w-s')}
      ${t('no', '주문번호', 'w-s')}${t('ivc', '운송장번호')}${t('name', '회원명', 'w-s')}${t('box', '사서함', 'w-s')}${t('cons', '수취인', 'w-s')}
      ${s('ctms', '통관구분', [['person', '개인'], ['biz', '사업자']], SEL, 'w-s')}
      ${t('prono', '상품번호', 'w-s')}${t('trk', '트래킹번호')}${t('shop', '샵오더번호')}
      ${s('subtrk', '서브트래킹', [['Y', '포함']], '= 전체', 'w-s')}
      <button type="submit" class="btn fill">검색</button>
      <span class="ol-brk"></span>
      <span class="ol-date"><i>일자</i><span><input type="date" data-s="from" value="${esc(dt.from)}" aria-label="시작일"><button type="button" class="xbtn" data-act="clr" data-k="from" title="지우기">×</button> ~ <input type="date" data-s="to" value="${esc(dt.to)}" aria-label="종료일"><button type="button" class="xbtn" data-act="clr" data-k="to" title="지우기">×</button></span></span>
      <span class="ol-brk"></span>
      <details class="ol-more" ${extraOn ? 'open' : ''}><summary>추가 검색</summary><div class="ol-more__in">
        ${t('login', '아이디', 'w-s')}${t('en', '영문상품')}${t('pname', '상품명(옵션포함)', 'w-l')}${t('code', '자체관리코드')}${t('barcode', '바코드번호')}${t('boxno', '박스번호', 'w-s')}
        ${s('vac', '진공포장팩', yn, SEL, 'w-s')}${s('nodata', '노데이터구분', yn, SEL, 'w-s')}${s('stock', '재고구분', yn, SEL, 'w-s')}${s('svc', '결제방식', [['A', '자동결제'], ['M', '수동결제']], SEL, 'w-s')}
      </div></details>
      <span class="ol-xls"><button type="button" class="btn green" data-act="excel">엑셀다운로드</button><button type="button" class="btn green" data-act="excelPro">상품정보다운로드</button></span></form>`;
  }
  let lastList = '';
  function renderList(p) {
    const boardOn = p.bd !== '0'; lastList = location.hash && location.hash.indexOf('order/view') < 0 ? location.hash : lastList;
    draftScope('list:' + (p.state || ''));
    const cell = ([k, n]) => `<a href="#/order/all?state=${k}" data-state="${k}" class="${p.state === k ? 'on' : ''}"><span>${n}</span><b>${num(cnt(k))}</b></a>`;
    const board = boardOn ? `<div class="board">${BOARD.map(([g, ic, list]) => `<div class="board__col"><h3><i class="bd-ic" aria-hidden="true">${ic}</i> ${g}</h3>${list.map(cell).join('')}</div>`).join('')}</div>` : '';
    const ours = `<div class="ol-oursline">${OURS.map(([k, n]) => `<a href="#/order/all?state=${k}" data-state="${k}" class="${p.state === k ? 'on' : ''}" title="아름에 없는 상태">${n} ${num(cnt(k))}</a>`).join('')}<button type="button" data-act="foldBoard">${boardOn ? '상태판 접기' : '상태판 열기'}</button></div>`;
    const size = +p.size || 20, list = listOf(p), pg = ADM.paginate(list, p.page, size);
    const pager = pg.html.replace(/total count (\d+) \/ page (\d+) \/ total (\d+)/, 'total count $1 / $2 Page / $3').replace(/(total count 0 \/ 1 Page \/ )1</, '$10<');   // 아름 글자(0건이면 「total count 0 / 1 Page / 0」)
    const openAll = p.open === 'all' || !!(p.trk || p.prono), openIds = (p.open || '').split(',');
    const rows = pg.rows.map(o => row(o, openAll || openIds.indexOf(o.id) >= 0, p)).join('');
    const mani = ['PAID', 'OUT_READY'].indexOf(p.state) >= 0 ? '<button class="btn" data-act="mani">매니패스트</button><button class="btn" data-act="inpack" title="위해 매니페스트 + 마크별 인보이스·패킹(zip) · 체크한 주문, 없으면 이 탭 목록 전체 · 상태는 바뀌지 않음">매니·인패킹</button>' : '';
    return `${board}
      <div class="btnrow between"><span class="btnrow"><button class="btn" data-act="scanIn">입고스캔</button></span>
        <span class="btnrow"><button class="btn" data-act="labelPrint">접수라벨출력</button><button class="btn" data-act="cargoUpload">화물운송장 업로드</button><button class="btn" data-act="ivcUpload">운송장업로드</button>${mani}</span></div>
      ${searchBox(p)}
      <div class="btnrow ol-open"><button class="btn" data-act="openAll">${p.open === 'all' ? '상품전체닫기' : '상품전체펼쳐보기'}</button><button class="btn pink" data-act="oldMove">출고완료1개월이동</button></div>
      <div class="tablewrap"><table class="list ol-list"><thead><tr><th><label><input type="checkbox" data-all aria-label="전체 고르기"> 주문번호</label></th><th>신청구분<br>운송방식<br>출고여부</th><th>회원명<br>수취인</th><th>이전 주문번호</th><th>트래킹수<br>입고수</th><th>수량<br>총액</th><th>결제금액(무게)</th><th>운송장번호<br>출고일자<br>랙번호</th><th>입고상태<br>진행상태</th><th>등록일<br>수정일</th><th>-</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="11" class="empty">${EMPTY_GUIDE}</td></tr>`}</tbody></table></div>
      <div class="ol-foot">${bulkBar(p, pg.rows)}${pager}</div>${ours}`;
  }

  function excelRows(list) {
    const head = ['주문번호', '주문구분', '주문상태', '상품입고', '센터', '운송방식', '결제방식', '사서함', '회원명', '아이디', '수취인', '통관구분', '통관번호', '연락처', '우편번호', '주소', '받을 곳', '상품 줄', '수량', '총액(¥)', '결제금액(₩)', '미입금(₩)', '실제무게', '부피무게', '적용무게', '박스 수', '택배사', '운송장번호', '출고일', '랙', '부가서비스', '물류센터요청사항', '관리자메모', '등록일', '수정일'];
    return [head].concat(list.map(o => { const m = mem(o), r = o.receiver || {}, sh = ship(o);
      return [o.id, PW.orderKind(o), stName(o.status, o), PW.wareState(o), centerName(o), methodName(o), o.autoPay ? '자동결제' : '수동결제', m.box, m.name, m.loginId, r.nameKo, ctms(o), r.kind === 'biz' ? r.bizNo : r.pccc, r.phone, r.zip, r.addr, [PW.destText(o), domText(o)].filter(Boolean).join(' / '), o.items.length, qtySum(o), cnySum(o), (o.fees || {}).total || 0, PW.due(o), sh ? sh.calc.realW : '', sh ? sh.calc.volW : '', sh ? sh.calc.applyW : '', PW.boxCount(o), o.krCarrier, o.krTracking, o.shippedAt, o.rack, addonText(o), o.centerMemo, o.adminMemo, o.created, o.updated]; }));
  }
  function excelProRows(list) {
    const rows = [['주문번호', '상품번호', '주문상태', '사서함', '회원명', '통관품목', '상품명', '영문상품', '색상', '사이즈', '수량', '단가(¥)', '총액(¥)', '쇼핑몰', '오더넘버', '택배사', '트래킹번호', '서브 트래킹', '바코드번호', '랙', '입고상태', '입고일', '입고무게', '착불(¥)', '상품 메모']];
    list.forEach(o => o.items.forEach((it, i) => rows.push([o.id, itemNo(o, i), stName(o.status, o), mem(o).box, mem(o).name, it.category, it.name, it.nameEn, it.color, it.size, it.qty, it.price, (+it.qty || 0) * (+it.price || 0), it.shop, it.shopOrderNo, it.carrier, it.tracking || it.srcTracking, (it.subTrackings || []).join(' '), it.barcode, it.rack || o.rack, PW.ITEM_STATE[it.state] || it.state, it.arrivedAt, it.inWeight, it.cod, imemo(it)])));
    return rows;
  }
  /* 상품 입고상태 바꾸기: 부분입고는 수량, 오류입고는 사유를 받는다(아름). 돌려줌 {ok, why} 또는 null(그만둠) */
  function setItemState(o, idx, to) {
    const it = o.items[idx]; if (!it) return { ok: false, why: '상품 없음' };
    const ce = can(o, 'state'); if (!ce.ok) return ce;
    if (to === 'ERR') {
      /* 7차 g3: 실사 오류 표준 8종(번호) + 내용. 「번호 내용」 꼴(예: 1 3개 중 2개 도착) */
      const K = PW.ERR_KINDS || [], cur = Math.max(0, K.indexOf(PW.errKindOf ? PW.errKindOf(it.errReason) : '')) + 1;
      const ans = prompt('오류 종류 번호와 내용을 적어 주십시오 (예: 1 3개 중 2개 도착)\n' + K.map((k, i) => (i + 1) + ' ' + k).join('  '), K.length ? cur + ' ' + (it.errMemo || '') : it.errReason || ''); if (ans == null) return null;
      if (!K.length || typeof PW.markItemError !== 'function') { if (!ans.trim()) return { ok: false, why: '오류입고 사유를 적어 주십시오' }; return PW.markError(o.id, idx, { reason: ans.trim(), worker: me() }); }
      const m = /^\s*(\d+)\s*([\s\S]*)$/.exec(ans), kind = m && K[+m[1] - 1];
      if (!kind) return { ok: false, why: '오류 종류 번호(1~' + K.length + ')를 먼저 적어 주십시오' };
      return PW.markItemError(o.id, idx, { kind, memo: m[2].trim(), worker: me() });
    }
    let part = 0;
    if (to === 'PART') {
      const v = prompt('입고된 수량을 적어 주십시오 (신청 수량 ' + (+it.qty || 0) + '개)', it.partQty || ''); if (v == null) return null;
      part = Math.floor(+v); if (!(part > 0) || part >= (+it.qty || 0)) return { ok: false, why: '부분입고 수량은 1 이상, 신청 수량(' + (+it.qty || 0) + ')보다 적어야 합니다' };
    }
    let r = PW.setItemState(o.id, idx, to, me(), to === 'PART' ? { qty: part } : {});
    if (r && r.ok === false && r.needRack) {   // 랙 지정 저장 = 입고완료: 크기(소·중·대)면 빈 랙 자동 배정, 그 밖의 글은 랙번호
      const v = prompt('랙이 지정되지 않은 상품입니다.\n랙 크기(소·중·대) 또는 랙번호를 적어 주십시오', '소'); if (v == null) return null;
      const x = v.trim(); if (!x) return { ok: false, why: '랙 크기 또는 랙번호를 적어 주십시오' };
      r = PW.setItemState(o.id, idx, to, me(), /^(소|중|대)$/.test(x) ? { size: x } : { rack: x });
    }
    return r;
  }
  function cnTrack(no) {
    const done = () => toast('트래킹번호 ' + no + ' 을(를) 복사했습니다');
    try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(no).then(done, () => {}); } catch (e) { /* 복사를 못 해도 조회 창은 엶 */ }
    window.open(CN_TRACK, '_blank', 'noopener');
  }
  /* 목록·주문보기 공통 상품 줄 저장(오더번호·상품 메모·트래킹번호). wrap = 그 입력칸이 있는 곳 */
  function itemSave(act, o, idx, wrap) {
    const val = sel => { const el = $(sel, wrap); return el ? el.value : ''; };
    if (act === 'onoSave') {
      const v = val(`[data-ono="${idx}"]`).trim(); if (!v) return toast('오더번호를 입력하십시오', true);
      if (ADM.say(PW.setItemField(o.id, idx, 'shopOrderNo', v, me()))) { dropDraft('ono:' + o.id + ':' + idx); toast('오더번호를 저장했습니다'); } return true;
    }
    if (act === 'imemoSave') { const v = val(`[data-imemo="${idx}"]`); dropDraft('imemo:' + o.id + ':' + idx); if (ADM.say(PW.setItemMemo(o.id, idx, v, me()))) toast('상품 메모를 등록했습니다'); return true; }
    if (act === 'trkSave') {
      const v = val(`[data-trk="${idx}"]`); if (!v.trim()) return toast('트래킹번호를 적어 주십시오', true);
      if (!trkOk(o)) return toast('수정할 수 없는 상태입니다. 확인 후 다시 시도해주십시오. (' + stName(o.status, o) + ' 주문은 트래킹번호를 바꿀 수 없습니다)', true);
      if (PW.norm(v) === PW.norm((o.items[idx] || {}).tracking || '')) return toast('바뀐 내용이 없습니다', true);   // 9차(s9)
      dropDraft('trk:' + o.id + ':' + idx);
      const r = PW.setItemTracking(o.id, idx, v, me()); if (ADM.say(r)) toast('트래킹번호를 저장했습니다' + (r.linked ? ' · 먼저 와 있던 화물과 연결해 입고 처리했습니다' : '')); return true;
    }
    return false;
  }

  function afterList(p, root, screenId) {
    const checked = () => $$('.ck:checked', root).map(el => PW.order(el.value)).filter(Boolean);
    const need = () => { const l = checked(); if (!l.length) toast('주문을 먼저 골라 주십시오', true); return l; };
    const go = patch => ADM.go(screenId, Object.assign({}, p, patch));
    if (keepCk) { const ids = keepCk; keepCk = null; $$('.ck', root).forEach(c => (c.checked = ids.indexOf(c.value) >= 0)); }
    keepDraft(root);
    $('#olSearch', root).onsubmit = e => {
      e.preventDefault(); const q = { bd: p.bd, open: p.open === 'all' ? 'all' : '' }, def = dates({});
      $$('[data-s]', root).forEach(el => (q[el.dataset.s] = el.value.trim())); if (q.size === '20') q.size = '';
      ['from', 'to'].forEach(k => (q[k] = q[k] === def[k] ? '' : q[k] || '-'));   // 기본값이면 주소에 안 싣고, 지웠으면 '-'
      ADM.go(screenId, q);
    };
    $$('[data-all]', root).forEach(a => (a.onchange = () => { $$('.ck', root).forEach(c => (c.checked = a.checked)); $$('[data-all]', root).forEach(x => (x.checked = a.checked)); }));
    $$('[data-state]', root).forEach(a => (a.onclick = e => { e.preventDefault(); ADM.go(screenId, { state: a.dataset.state, size: p.size, bd: p.bd }); }));
    root.onchange = e => {
      const el = e.target, k = el.dataset.chg; if (el.dataset.iall !== undefined) { $$('.ick', el.closest('table')).forEach(c => (c.checked = el.checked)); return; }
      if (!k) { if (el.dataset.bulk) $$(`[data-bulk="${el.dataset.bulk}"]`, root).forEach(x => (x.value = el.value)); return; }
      const o = PW.order(el.dataset.id); if (!o) return;
      if (k === 'box') { if (ADM.say(PW.setBoxCount(o.id, el.value, me()))) toast(o.id + ' 박스 수 ' + el.value + '개'); }
      if (k === 'itemstate') { const r = setItemState(o, +el.dataset.idx, el.value); if (r && ADM.say(r)) toast('상품 입고상태를 바꿨습니다 · 주문 ' + stName(PW.order(o.id).status)); else ADM.refresh(); }
      if (k === 'rowstate') {
        const to = el.value; if (!to) return;
        if (!confirm('선택 주문 건을 이동시키시겠습니까?\n' + o.id + ' → ' + stName(to))) { el.value = ''; return; }
        let memo = ''; if (to === 'HOLD' || to === 'CANCEL' || to === 'CN_HOLD') memo = prompt(stName(to) + ' 사유', '') || '';
        const r = moveState(o, to, false, memo); if (ADM.say(r)) toast(o.id + ' ' + stName(to) + ' (으)로 옮겼습니다' + (r.back ? ' · 되돌린 변경이라 고객 알림은 보내지 않았습니다' : '')); else el.value = '';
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
        case 'toggle': { keepCk = $$('.ol-list .ck:checked', root).map(x => x.value); if (p.open === 'all') return go({ open: '' }); const ids = (p.open || '').split(',').filter(Boolean), i = ids.indexOf(o.id); if (i >= 0) ids.splice(i, 1); else ids.push(o.id); ADM._keepScroll = true; return go({ open: ids.join(',') }); }
        case 'openAll': keepCk = $$('.ol-list .ck:checked', root).map(x => x.value); ADM._keepScroll = true; return go({ open: p.open === 'all' ? '' : 'all' });
        case 'scanIn': return pop('scanIn', '입고스캔');
        case 'labelPrint': { const l = need(); return l.length && pop('labelPrint', '접수라벨출력', l.map(x => x.id)); }
        case 'ivcFile': { const l = need(); return l.length && pop('ivcPrint', '운송장출력', l.map(x => x.id)); }
        case 'ivcUpload': return pop('ivcUpload', '운송장대량등록');
        case 'cargoUpload': return pop('cargoUpload', '화물운송장 업로드');
        case 'mani': return pop('manifest', '매니패스트', p.method || '', checked().map(x => x.id));
        case 'inpack': { const l = checked().length ? checked() : listOf(p); return pop('inPack', '매니·인패킹', l.map(x => x.id)); }   // 매니패스트와 같은 자리·규칙(결제완료·출고대기 탭만, 상태 변경 없음)
        case 'clr': { const inp = $(`[data-s="${el.dataset.k}"]`, root); if (inp) inp.value = ''; return; }
        case 'cnTrk': return cnTrack(el.dataset.trkNo);
        case 'excel': { const l = checked().length ? checked() : listOf(p); ADM.download('주문전체_' + PW.today() + '.xlsx', excelRows(l)); return toast('주문 ' + l.length + '건을 내려받았습니다'); }
        case 'excelPro': { const l = checked().length ? checked() : listOf(p); ADM.download('상품정보_' + PW.today() + '.xlsx', excelProRows(l)); return toast('주문 ' + l.length + '건의 상품 정보를 내려받았습니다'); }
        case 'oldMove': {
          if (!confirm('출고완료에 있는 주문 건 중 30일 이전 건을 [출고완료 1개월후]로 이동하시겠습니까?')) return;
          if (typeof PW.archiveShipped !== 'function') return toast('출고완료 30일후 이동 기능을 불러오지 못했습니다', true);
          const r = PW.archiveShipped(30, me()); if (!ADM.say(r)) return;
          return toast(r.count ? '출고완료 ' + r.count + '건을 [출고완료 30일후]로 옮겼습니다' : '옮길 주문이 없습니다 (출고 뒤 30일이 지난 출고완료 주문 0건)');
        }
        /* 일괄 */
        case 'bulkState': {
          const l = need(); if (!l.length) return; const bar = el.closest('.ol-bulk'), to = $('[data-bulk="to"]', bar).value, sms = $('[data-bulk="sms"]', bar).value;
          if (!to) return toast(p.state ? '바꿀 상태를 골라 주십시오' : '주문상태를 먼저 고른 뒤(상태판 클릭) 바꿀 상태를 골라 주십시오', true);
          if (!confirm('선택 주문 건을 이동시키시겠습니까?\n' + l.length + '건 → ' + stName(to) + (sms === 'Y' ? ' (회원에게 SMS 발송)' : ''))) return;
          let memo = ''; if (to === 'HOLD' || to === 'CANCEL' || to === 'CN_HOLD') memo = prompt(stName(to) + ' 사유', '') || '';
          let done = 0, back = 0; const fails = []; batch(() => l.forEach(x => { const r = moveState(x, to, sms === 'Y', memo); if (r.ok) { done++; if (r.back) back++; } else fails.push(r.why); }));
          return report('주문상태변경', done, fails, back ? ' (되돌림 ' + back + '건은 고객 알림 없음)' : '');
        }
        case 'bulkPay': {
          const l = need(); if (!l.length) return; if (!confirm('선택 주문 ' + l.length + '건을 회원 예치금으로 결제하시겠습니까?')) return;
          let done = 0; const fails = []; batch(() => l.forEach(x => { const r = PW.pay(x.id, { method: 'deposit', actor: me() }); r.ok ? done++ : fails.push(x.id + ' ' + r.why); }));
          return report('예치금결제', done, fails);
        }
        case 'bulkReq': {
          const l = need(); if (!l.length) return; if (!confirm('선택 주문 건의 회원에게 SMS를 발송하시겠습니까? (' + l.length + '건)')) return;
          /* 알림이 실제로 나간 건만 '됨'. 방금 보낸 알림을 바로 다시 누르면 공용이 {ok:false, sent:false, why} 를 준다 */
          let done = 0; const fails = []; batch(() => l.forEach(x => { const r = PW.requestPayNotice(x.id, me()) || {}; r.ok && r.sent !== false ? done++ : fails.push(r.why || '입금요청 알림을 보내지 않았습니다 (' + x.id + ')'); }));
          return report('입금요청', done, fails);
        }
        case 'bulkOutCancel': {
          const l = need(); if (!l.length) return; if (!confirm('선택 주문 ' + l.length + '건을 출고취소(출고대기로 되돌림)하시겠습니까?')) return;
          let done = 0; const fails = []; batch(() => l.forEach(x => { const r = x.status === 'OUT_DONE' ? PW.setStatus(x.id, 'OUT_READY', me(), { notify: false, memo: '출고취소' }) : { ok: false, why: x.id + ' 출고완료 주문이 아닙니다' }; r.ok ? done++ : fails.push(r.why); }));
          return report('출고취소', done, fails);
        }
        case 'bulkPackXls': { const l = need(); return l.length && pop('packExcel', '포장명세', l.map(x => x.id)); }
        case 'bulkDel': {
          const l = need(); if (!l.length) return; if (!confirm('선택 주문 ' + l.length + '건을 삭제하시겠습니까?')) return;
          let done = 0; const fails = []; batch(() => l.forEach(x => { const r = PW.deleteOrder(x.id, me()); r.ok ? done++ : fails.push(r.why); }));
          return report('삭제', done, fails);
        }
        case 'bulkMove': {
          const l = need(); if (!l.length) return; if (!confirm('선택 주문 건을 배송전환 시키시겠습니까?')) return;
          let done = 0, fails = [];
          if (typeof PW.buyToShip === 'function') {   // 공용 일괄 함수: {ok, done|count|ids, fails:[까닭…]}
            let r = null; batch(() => { r = PW.buyToShip(l.map(x => x.id), me()); }); r = r || {};
            done = r.done != null ? (Array.isArray(r.done) ? r.done.length : +r.done) : r.count != null ? +r.count : (r.ids || []).length;
            fails = (r.fails || r.failed || []).map(f => (typeof f === 'string' ? f : (f.id || '') + ' ' + (f.why || '')));
            if (r.ok === false && !done && !fails.length) fails = [r.why || '배송전환을 하지 못했습니다'];
          } else batch(() => l.forEach(x => { const r = moveState(x, 'IN_PROG', false, '배송전환'); r.ok ? done++ : fails.push(r.why); }));
          if (fails.length) toast('배송전환이 안된 주문 건들은 상품의 트래킹번호를 확인하십시오', true);
          return report('배송전환', done, fails);
        }
      }
      if (!o) return;
      if (itemSave(act, o, idx, wrap)) return;
      switch (act) {
        case 'pack': return pop('pack', '포장작업', o.id);
        case 'packXls': return pop('packExcel', '포장명세', [o.id]);
        case 'copy': return copyOrder(o);
        case 'del': { if (!confirm('선택 주문 건을 삭제시키시겠습니까?\n' + o.id)) return; if (ADM.say(PW.deleteOrder(o.id, me()))) toast(o.id + ' 삭제했습니다'); return; }
        case 'merge': return pop('merge', '묶음', [o.id]);
        case 'split': return pop('split', '나눔', o.id);
        case 'chat': return pop('chat', '주문 문의', o.id);
        case 'orderLog': return pop('orderLog', '주문로그', o.id);
        case 'consignee': return pop('consignee', '수취인수정', o.id);
        case 'custMemo': return pop('custMemo', '고객메모', o.id);
        case 'rackIssue': { const c = typeof PW.canRack === 'function' ? PW.canRack(o) : { ok: true }; if (!c.ok) return toast(c.why, true); return pop('rackIssue', '랙발행', o.id); }
        case 'shipCharge': return pop('shipCharge', '배송비용', o.id);
        case 'buyCharge': return pop('buyCharge', '구매비용', o.id);
        case 'extraCharge': return pop('extraCharge', '추가(결제)비용', o.id);
        case 'customsCharge': return pop('customsCharge', '통관비용', o.id);
        case 'returnCharge': return pop('returnCharge', '반품비용', o.id);
        case 'payDetail': return pop('payDetail', '결제 상세', o.id);
        case 'payList': return ADM.go('order/pay', { ono: o.id });   // 결제취소 = 입금(결제)확인 화면을 그 주문으로 엶(아름)
        case 'ivcNo': return pop('ivcNo', '운송장번호등록', o.id);
        case 'cargoIvc': return pop('cargoIvc', '경동송장번호등록', o.id);
        case 'subIvc': return pop('subIvc', '서브운송장', o.id);
        case 'boxCount': return pop('boxCount', '운송장 박스수 변경', o.id);
        case 'ivcPrint': return pop('ivcPrint', '운송장출력', [o.id]);
        case 'customs': return pop('customs', '통관조회', o.id);
        case 'preOrder': return pop('preOrder', '사전 주문', el.dataset.prev);
        case 'reset': return chargeReset(o);
        case 'bank': return payBank(o);
        case 'refundBuy': { if (!confirm(o.id + ' 구매비용을 전부 예치금으로 돌려주고 신청취소로 옮기시겠습니까?')) return; const r = PW.refundBuy(o.id, me()); if (ADM.say(r)) toast('구매전체환불 ' + won(r.amount) + ' · 신청취소로 옮겼습니다'); return; }
        case 'retInfo': return returnInfoEdit(o);
        case 'coupangDocs': return pop('coupangDocs', '쿠팡 문서', o.id);
        case 'stockShipCancel': {
          const memo = prompt('재고 배송 신청을 취소하시겠습니까? 재고 수량이 되돌아갑니다.\n취소 사유', ''); if (memo == null) return;
          const r = PW.cancelStockShip(o.id, me(), memo.trim()); if (ADM.say(r)) toast(o.id + ' 신청취소 · 재고 ' + (r.restored || []).reduce((a, x) => a + (+x.qty || 0), 0) + '개를 되돌렸습니다'); return;
        }
        case 'retTrk': return returnTracking(o);
        case 'retDone': { if (!confirm(o.id + ' 주문을 반품완료로 바꾸시겠습니까? (고객에게 알림이 나갑니다)')) return; if (ADM.say(PW.completeReturn(o.id, me()))) toast(o.id + ' 반품완료'); return; }
        case 'refundDone': return refundDone(o);
        case 'stockShip': return ADM.pop.stockShip(o.id);
        case 'goReturn': return ADM.go('order/view', { id: o.id, ret: 1 });
        case 'photo': return showPhotos(o, idx);
        case 'memoSave': { const v = $(`[data-memo="${o.id}"]`, root).value; dropDraft('memo:' + o.id); if (ADM.say(PW.setAdminMemo(o.id, v, me()))) toast(o.id + ' 관리자메모를 등록했습니다'); return; }
        case 'proLog': return pop('proLog', '상품로그', o.id, idx);
        case 'proEdit': { const ce = can(o, 'items'); if (!ce.ok) return toast(ce.why, true); return pop('proEdit', '상품수정', o.id, idx); }
        case 'subTrk': { const ce = can(o, 'items'); if (!ce.ok) return toast(ce.why, true); return pop('subTrk', 'Sub Tracking', o.id, idx); }
        case 'proCancel': {
          const q = +$(`[data-cq="${idx}"]`, wrap).value || 0; if (!confirm('선택 상품 ' + q + '개를 취소(품절)하고 상품금액과 수수료를 예치금으로 돌려주시겠습니까?')) return;
          const r = PW.cancelBuyItem(o.id, idx, me(), { qty: q }); if (ADM.say(r)) toast('상품취소 ' + q + '개' + (r.amount ? ' · 환불 ' + won(r.amount) : '') + (r.canceled ? ' · 남은 상품이 없어 신청취소로 옮겼습니다' : '')); return;
        }
        case 'itemsState': {
          const to = $(`[data-istate="${o.id}"]`, wrap).value, ids = $$('.ick:checked', wrap).map(x => +x.value);
          if (!to) return toast('바꿀 입고상태를 골라 주십시오', true); if (!ids.length) return toast('상품을 먼저 골라 주십시오', true);
          let done = 0, stop = false; const fails = []; batch(() => ids.forEach(i => { if (stop) return; const r = setItemState(PW.order(o.id), i, to); if (!r) { stop = true; return; } r.ok ? done++ : fails.push(r.why); }));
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
  const isGeneral = o => o.customsType ? o.customsType === 'general' : o.customs && o.customs.list != null ? !o.customs.list : (+usdOf(cnySum(o)) > 150 || o.items.some(i => i.listOk === false));
  /* 주문보기 단추가 보이는 상태(아름 Order_V 상태별 실측 18화면). 글자 뜻:
     a 예치금 자동/수동결제 · c 센터 변경 · r 반품정보 변경 · t 트래킹번호 저장 · s Sub Tracking 등록 · e 수정·복사·추가 · d 삭제 · R 반품하기 · v 부가서비스 변경 · x 수취인주소 변경
     (오더번호 저장은 onoOk). 실측이 없는 상태는 가장 가까운 상태를 따름. 보이는 단추라도 공용 PW.canEdit 가 막는 상태면 눌리지 않게 흐리게 막는다 */
  const V_BTN = { BUY_QUOTE: 'actedRvx', BUY_PAY_WAIT: 'tR', BUY_PAID: 'actvx', BUY_DONE: 'actsedRvx', BUY_FINAL: 'R',
    TEMP: 'actsedRvx', REQ: 'actsedRvx', IN_PROG: 'actsedRvx', IN_DONE: 'aceRvx', PACK: 'aceRvx', PAY_WAIT: 'R', PAID: 'Rx', OUT_READY: 'Rx', OUT_DONE: 'R', EXTRA_WAIT: 'aRv', EXTRA_PAID: 'aRv',
    ERR_IN: 'actsedRv', NOT_ARRIVED: 'actsedRv', ERR_IGN: 'actsedRv', CN_HOLD: 'actsedRv', HOLD: 'aR', CANCEL: 'ateR',
    RET_REQ: 'rtedvx', RET_PAY_WAIT: 'v', RET_PAID: '', RET_DONE: '', REFUND_DONE: '',
    STOCK_REQ: 'actsedvx', STOCK_ERR: 'actsedv', STOCK_IN: 'acevx', STOCK_READY: '', STOCK_OUT: '' };
  const vShow = (o, ch) => (isArch(o) ? 'aRv' : V_BTN[o.status] || '').indexOf(ch) >= 0;
  /* 아름 주문보기: 단추는 상태 표대로 보이고 눌림. 공용 규칙이 막는 상태면 누를 때 아름 안내 문구(「수정할 수 없는 상태입니다」)와 까닭을 알림 — 흐리게 막지 않음 */
  const vb = (label, act, cls, lock, extra) => `<button class="btn ${cls || ''}" data-act="${act}" ${extra || ''} ${lock && !lock.ok ? `data-lock="${esc(lock.why || '수정할 수 없는 상태입니다')}"` : ''}>${esc(label)}</button>`;
  const LOCK_PRO = ['proEdit', 'proCopy', 'proAdd', 'proDel', 'subTrk'];
  function renderView(p) {
    const o = PW.order(p.id); draftScope('view:' + (p.id || ''));
    if (!o) return `<p class="empty">주문 ${esc(p.id || '')} 을(를) 찾을 수 없습니다.</p><div class="modal__foot"><a class="btn fill lg" href="#/order/all">닫기</a></div>`;
    const m = mem(o), r = o.receiver || {}, d = o.dest, ri = o.returnInfo, v = pcccOk(r), arch = isArch(o);
    const cItems = arch ? { ok: false, why: '출고완료 30일후 주문은 상품을 고칠 수 없습니다' } : can(o, 'items'), cRecv = can(o, 'receiver'), cAdd = arch ? { ok: true } : can(o, 'addons'), cCen = can(o, 'center');
    /* ① 배송센터 및 서비스 유형 */
    const b1 = (vShow(o, 'a') ? vb('예치금 ' + (o.autoPay ? '수동결제' : '자동결제'), 'autoPay') : '') + (vShow(o, 'c') ? vb('센터 변경', 'centerChg') : '') + (ri && vShow(o, 'r') ? vb('반품정보 변경', 'retInfo') : '');
    const s1 = sec('배송센터 및 서비스 유형', `<table class="form vform">
      ${tr2('주문번호 / 회원이름 / 사서함번호', `<span class="vbig" data-noi18n>${esc(o.id)} &nbsp;/&nbsp; ${esc(m.name || '')} &nbsp;/&nbsp; ${esc(m.box || '')}</span>`, '진행상태 (상품입고상태)', `<b class="vbig">${esc(stName(o.status, o))}</b>${arch ? '' : stSub(o.status)} (${PW.wareState(o)})${reasonOf(o) ? ` <span class="muted" data-noi18n>${esc(reasonOf(o))}</span>` : ''}`)}
      ${tr2('신청구분 / 센터', `<span class="vbig">${esc(PW.orderKind(o))} &nbsp;/&nbsp; 중국 - ${esc(centerName(o))}</span>${o.type === 'stock' || o.stockOrderId || o.items.some(i => i.stockOrderId) ? ' <b class="red">재고주문건</b>' : ''}`, '운송장번호', `<span class="vbig">${esc(o.krTracking || '')}</span>${o.krTracking ? ` <span class="muted">${esc(o.krCarrier || '')}${o.shippedAt ? ' · 출고 ' + esc(o.shippedAt.slice(0, 10)) : ''}</span>` : ''}`)}
      ${tr2('센터요청사항', D(o.centerMemo || ''))}
      ${tr2('운송방식', `<span class="vbig">${esc(methodName(o))}</span>`, '예치금 자동결제', `<span class="vbig">${o.autoPay ? '자동결제' : '수동결제'}</span>`)}
      ${(o.prevOrderIds || []).length ? tr2('이전 주문번호', o.prevOrderIds.map(x => `<button type="button" class="link blue" data-act="preOrder" data-prev="${esc(x)}" title="사전 주문 보기">${esc(x)}</button>`).join(', ')) : ''}
      ${ri ? tr2('반품방법', `${esc(ri.way || '')}${ri.reason ? ` <span class="muted">(${esc(ri.reason)})</span>` : ''}`, '리턴레이블 파일', esc(typeof ri.labelFile === 'string' ? ri.labelFile : (ri.labelFile || {}).name || '')) + tr2('반품처', `${esc((ri.receiver || {}).name || '')} &nbsp; ${esc((ri.receiver || {}).phone || '')} &nbsp; (${esc((ri.receiver || {}).zip || '')}) ${esc((ri.receiver || {}).addr || '')}`, '반품 운송장번호', ri.tracking ? `${esc(ri.carrier || '')} <b class="mono">${esc(ri.tracking)}</b>` : '') : ''}
      </table>`, b1);
    /* ② 상품정보 */
    const ono = onoOk(o), se = vShow(o, 'e'), sd = vShow(o, 'd'), ss = vShow(o, 's'), st = vShow(o, 't');
    const cancelBuy = !arch && o.type === 'buy' && typeof PW.cancelBuyItem === 'function' && BUY_CANCEL.indexOf(o.status) >= 0 && !(o.charges || []).some(c => c.type !== 'BUY');
    const items = o.items.map((it, i) => {
      const ph = photosOf(o, it), nd = ndNo(o, it), sum = (+it.price || 0) * (+it.qty || 0), wait = it.state === 'WAIT', ex = itemExtra(o, it);
      const tV = trkOk(o) || o.status === 'CANCEL';
      const trk = it.tracking && (!wait || !st || !tV) ? `<span class="vbig mono">${esc(it.tracking)}</span> ${trkBtn(it.tracking)}`
        : it.srcTracking ? `<span class="mono muted">재고 ${esc(it.srcTracking)}</span>`
          : st && tV ? `<input class="mono" data-trk="${i}" data-oid="${o.id}" value="${esc(dv('trk:' + o.id + ':' + i, it.tracking))}" placeholder="트래킹번호 입력" aria-label="트래킹번호" style="width:170px"> <button class="btn" data-act="trkSave" data-idx="${i}">트래킹번호 저장</button>` : '';
      const btns = (ss ? vb('Sub Tracking 등록', 'subTrk', 'pink', cItems, `data-idx="${i}"`) + ' ' : '')
        + (se ? vb('수정', 'proEdit', '', cItems, `data-idx="${i}"`) + ' ' + vb('복사', 'proCopy', '', cItems, `data-idx="${i}"`) + ' ' + vb('추가', 'proAdd', 'green', cItems) + ' ' : '')
        + (sd && wait ? vb('삭제', 'proDel', 'red', cItems, `data-idx="${i}"`) : '');
      return `<table class="form vpro"><tr>
        <td class="vpro__l" rowspan="${ex.length ? 5 : 4}"><label><input type="checkbox" class="vck" value="${i}"> 상품번호 : <b>${esc(itemNo(o, i))}</b></label>
          ${it.srcOrderId ? `<div class="muted">구매상품번호 : ${esc(it.srcProNo || it.srcOrderId)}</div>` : ''}
          <div>${safeSrc(it.img) ? `<a href="${esc(safeSrc(it.img))}" target="_blank" rel="noopener"><img class="ph ph--lg" src="${esc(safeSrc(it.img))}" alt="상품 사진"></a>` : '<span class="ph ph--lg ph--none">사진 없음</span>'}</div>
          ${nd ? `<div class="red bold">[노데이터번호 : ${nd}]</div>` : ''}
          ${ph.length ? `<div class="thumbs">${ph.slice(0, 3).map((x, k) => `<button class="thumb" data-act="photo" data-idx="${i}" title="실사 사진 크게 보기"><img src="${esc(safeSrc(x.src))}" alt="실사 사진 ${k + 1}"></button>`).join('')}</div><button class="cam" data-act="photo" data-idx="${i}">📷 실사 ${ph.length}장</button>` : ''}</td>
        <th>트래킹번호</th><td>${trk}${(it.subTrackings || []).length ? `<div class="muted mono">Sub : ${it.subTrackings.map(esc).join(', ')}</div>` : ''}</td><th>주문사이트</th><td>${esc(it.shop || '')}</td><th>오더번호</th><td>${ono ? `<input data-ono="${i}" data-oid="${o.id}" value="${esc(dv('ono:' + o.id + ':' + i, it.shopOrderNo))}" placeholder="오더번호 입력" aria-label="오더번호" style="width:130px"> <button class="btn" data-act="onoSave" data-idx="${i}">오더번호 저장</button>` : esc(it.shopOrderNo || '')}</td></tr>
        <tr><th>상품명</th><td>${safeUrl(it.url) ? `<a class="blue bold" href="${esc(safeUrl(it.url))}" target="_blank" rel="noopener">${esc(it.name || it.nameEn)}</a>` : `<b class="blue">${esc(it.name || it.nameEn)}</b>`}${it.name && it.nameEn && it.name !== it.nameEn ? ` <span class="muted">${esc(it.nameEn)}</span>` : ''}</td><th>통관품목</th><td>${esc(it.category || '')}</td><th>브랜드/셀러</th><td>${esc(it.brand || '')}</td></tr>
        <tr><th>색상</th><td>${esc(it.color || '')}</td><th>사이즈</th><td>${esc(it.size || '')}</td><th>입고상태</th><td>${it.state === 'ARRIVED' ? `<b class="blue">입고완료</b> &nbsp;( 입고일 : ${esc((it.arrivedAt || '').slice(0, 10))} )` : `<b class="${it.state === 'ERR' ? 'red' : ''}">${esc(PW.ITEM_STATE[it.state] || it.state)}</b>${it.state === 'PART' && it.partQty ? ` <span class="muted">${num(it.partQty)}개</span>` : ''}${it.errReason ? ` <span class="red">${esc(it.errReason)} ${esc(it.errMemo || '')}</span>` : ''}`}${typeof ADM.pop.itemError === 'function' ? ` <button class="btn red ol-ours-btn" data-act="itemErr" data-id="${o.id}" data-idx="${i}" title="실사 오류 표준 8종 · 상품별 오류 기록">실사 오류${(it.errHist || []).length ? ' ' + it.errHist.length + '건' : ''}</button>` : ''}</td></tr>
        <tr><th>수량 * 단가 = 합계</th><td><span class="vbig">${num(it.qty)} 개 &nbsp;x&nbsp; ${(+it.price || 0).toFixed(2)} &nbsp;=&nbsp; <b class="red">${y2(sum)}</b></span>${o.type === 'stock' ? ` <span class="red">남은 수량 ${num(it.remain)}</span>` : ''}</td>
          <td colspan="2">${btns}<span class="vpro__ours">${cancelBuy && !/SOLDOUT|DISCARD/.test(it.state) ? `<span class="ol-cq"><select data-cq="${i}" aria-label="취소할 수량">${opts(Array.from({ length: Math.max(1, +it.qty || 1) }, (_, k) => k + 1), +it.qty || 1)}</select> <button class="btn red" data-act="proCancel" data-idx="${i}" title="아름 주문보기에는 없는 단추">상품취소</button></span> ` : ''}<button class="btn green" data-act="proLog" data-idx="${i}" title="아름 주문보기에는 없는 단추">상품로그</button></span></td>
          <th>랙번호</th><td>${esc(it.rack || o.rack || '')}</td></tr>
        ${ex.length ? `<tr class="vpro__x"><th>고객 입력·재고</th><td colspan="5">${ex.join(' &nbsp; ')}</td></tr>` : ''}</table>`; }).join('');
    const cny = cnySum(o), gen = isGeneral(o);
    const s2 = sec('상품정보', `${items}<div class="vsum"><span>트래킹수 <b>${o.items.filter(i => i.tracking || i.srcTracking).length}</b> 개 &nbsp; / &nbsp; 총수량 <b>${num(qtySum(o))}</b> 개 &nbsp; / &nbsp; 총금액 <b>${y2(cny).replace('¥', '¥ ')}</b> &nbsp; USD ${usdOf(cny)}</span><button class="vctms" data-act="ctms" title="누르면 목록통관 ↔ 일반통관을 바꿉니다">${gen ? '일반통관' : '목록통관'}</button></div>`,
      `${vShow(o, 'R') && o.type !== 'return' ? '<button class="btn red" data-act="doReturn">반품하기</button>' : ''}`);
    /* ③ 부가서비스 */
    const s3 = sec('부가서비스', `<table class="form vform">${tr2('부가서비스', esc(addonText(o)))}${tr2('등록쿠폰', esc(couponName(o.coupon)))}</table>`, vShow(o, 'v') ? vb('부가서비스 변경', 'addonChg', '', cAdd) : '');
    /* ④ 결제금액 (쿠폰 할인·부분 결제는 공용 PW.chargeView 값) */
    const W = n => won(n).replace('₩', '￦');
    const charges = (o.charges || []).map(ch => { const paid = ch.state === 'PAID', calc = ch.calc, cv = PW.chargeView ? PW.chargeView(o, ch) : null;
      const how = cv && cv.methodText ? cv.methodText : ({ deposit: '예치금', bank: '무통장', card: '카드' })[ch.method] || ch.method || '';
      const lines = [`- 총 결제 금액 : <b>${W(ch.amount)}</b> (${paid ? '결제완료' : '입금대기중'})${paid ? ` <span class="muted">${esc(how)} · ${esc(ch.paidAt || '')}</span>` : ''}`];
      if (cv && cv.discount > 0) lines.push(`- 쿠폰 할인 : <b class="red">- ${W(cv.discount)}</b> <span class="muted">${esc(cv.coupon || '')} · 할인 전 ${W(cv.orig)}</span>`);
      if (ch.pointUsed > 0) lines.push(`- 포인트 사용 : <b class="red">- ${W(ch.pointUsed)}</b>`);
      const part = paid ? 0 : Math.max(+ch.paidPart || 0, cv ? cv.paid : 0), partHow = cv ? [cv.paidDeposit ? '예치금 ' + W(cv.paidDeposit) : '', cv.paidBank ? '무통장 ' + W(cv.paidBank) : '', cv.paidCard ? '카드 ' + W(cv.paidCard) : ''].filter(Boolean).join(' · ') : '';
      if (part > 0) lines.push(`- 부분 결제 : <b>${W(part)}</b> 냄${partHow ? ` <span class="muted">(${partHow})</span>` : ''} · 남은 금액 <b class="red">${W(Math.max(0, ch.amount - part))}</b>`);
      if (cv && paid && [cv.paidDeposit, cv.paidBank, cv.paidCard].filter(x => x > 0).length > 1) lines.push(`- 결제 나눔 : ${[cv.paidDeposit ? '예치금 ' + W(cv.paidDeposit) : '', cv.paidBank ? '무통장 ' + W(cv.paidBank) : '', cv.paidCard ? '카드 ' + W(cv.paidCard) : ''].filter(Boolean).join(' + ')}`);
      if (cv && cv.waitBank > 0) lines.push(`- 무통장 입금대기 : <b>${W(cv.waitBank)}</b>${cv.depositor ? ` <span class="muted">입금자 ${esc(cv.depositor)}${cv.payDate ? ' · 입금예정 ' + esc(cv.payDate) : ''}</span>` : ''}`);
      if (calc) { lines.push(`- 적용무게 : ${kg(calc.applyW)} ${esc(calc.unit)} <span class="muted">(실무게 ${kg(calc.realW)} kg · 부피무게 ${kg(calc.volW)} kg)</span>`);
        (o.boxes || []).forEach((b, i) => lines.push(`&nbsp;<b>#${i + 1}</b> Box &nbsp;${kg(b.w)} kg<br>&nbsp;&nbsp;부피 : <b>${(+b.l || 0).toFixed(2)} + ${(+b.wd || 0).toFixed(2)} + ${(+b.h || 0).toFixed(2)} = ${((+b.l || 0) + (+b.wd || 0) + (+b.h || 0)).toFixed(2)} cm</b>`));
        lines.push(`- 배송비용 : ${W(calc.ship)}`); }
      (ch.lines || []).forEach(l => lines.push(`- ${esc(l.name)}${l.qty > 1 ? ' × ' + esc(l.qty) : ''} : ${W(l.amount)}`));
      if (ch.memo) lines.push(`<span class="muted">${esc(ch.memo)}</span>`);
      return `<tr><th>${esc(chName(ch.type))}</th><td><div class="vcharge">${lines.join('<br>')}</div></td></tr>`; }).join('');
    const s4 = charges ? sec('결제금액', `<table class="form vform">${charges}</table>`) : '';
    /* ⑤ 수령인 정보 입력 */
    const addr = r.addr1 != null && r.addr1 !== '' ? `${esc(r.addr1)} <span class="vaddr2">${esc(r.addrDet || '')}</span>` : esc(r.addr || '');
    const s5 = sec('수령인 정보 입력', `<table class="form vform">
      ${tr2('이름(상호)', `<b>${esc(r.nameKo || '')}</b> (${esc(r.nameEn || '')}) &nbsp;/&nbsp; ${r.kind === 'biz' ? `사업자 : <b>${esc(r.bizNo || '')}</b>` : `개인 : <b>${esc(r.pccc || '')}${v ? '(' + pcccHtml(v, r) + ')' : ''}</b>`}`)}
      ${tr2('주소 및 연락처', `<b data-noi18n>${esc(r.phone || '')} &nbsp; (${esc(r.zip || '')}) ${addr}</b>`)}
      ${tr2('배송 요청사항', D(r.memo || ''))}${tr2('센터 요청사항', D(o.centerMemo || ''))}</table>`, vShow(o, 'x') ? vb('수취인주소 변경', 'consignee', '', cRecv) : '');
    /* ⑥ 주문 문의 */
    const chats = PW.chats(o.id);
    const s6 = sec('주문 문의', `${chats.length ? `<div class="vchat">${chats.map(x => `<div class="vchat__msg ${x.from === 'member' ? '' : 'is-adm'}"><p data-noi18n>${esc(x.text).replace(/\n/g, '<br>')}</p><small>${x.from === 'member' ? esc(m.name || '회원') : '포스트윙'} · ${esc(x.at)}</small></div>`).join('')}</div>` : ''}`,
      `<button class="btn" data-act="chat">주문 문의</button>`);
    const close = `<div class="modal__foot"><a class="btn fill lg" href="${esc(lastList || '#/order/all')}" title="목록으로">닫기</a></div>`;
    /* ---- 아래는 아름에 없는 구역 ---- */
    const chargeBtns = arch ? '' : [['IN_PROG,IN_DONE,PACK,ERR_IGN', 'shipCharge', '배송비용'], ['BUY_QUOTE,BUY_PAY_WAIT', 'buyCharge', '구매비용'], ['OUT_DONE,EXTRA_WAIT,EXTRA_PAID', 'extraCharge', '추가비용'], ['OUT_DONE,EXTRA_WAIT,EXTRA_PAID', 'customsCharge', '통관비용'], ['RET_REQ,RET_PAY_WAIT', 'returnCharge', '반품비용']]
      .filter(x => x[0].split(',').indexOf(o.status) >= 0).map(x => `<button class="btn pink" data-act="${x[1]}">${x[2]}</button>`).join('');
    const chRows = (o.charges || []).map(ch => { const paid = ch.state === 'PAID';
      return `<tr><th>${esc(chName(ch.type))} 처리</th><td colspan="3"><b>${W(ch.amount)}</b> (${paid ? '결제완료' : '입금대기중'}) &nbsp; <button class="btn" data-act="payDetail">결제 상세</button> ${paid && (!PW.canCancelPay || PW.canCancelPay(o, ch)) ? `<button class="btn red" data-act="payCancel" data-ch="${ch.id}">결제취소</button>` : `<button class="btn red" data-act="chReset" data-ch="${ch.id}">리셋</button> <button class="btn green" data-act="chBank" data-ch="${ch.id}">무통장 처리</button> <button class="btn" data-act="chDeposit" data-ch="${ch.id}">예치금 결제</button>`}</td></tr>`; }).join('');
    const cu = o.customs, tx = o.taxInvoice;
    const cuRow = cu ? tr2('통관 판정(신청 때)', `<b class="${cu.list === false ? 'red' : 'blue'}">${cu.list === false ? '일반통관' : '목록통관'}</b> <span class="muted">· 총 ${num(cu.totalQty)}개 · ¥${num(cu.totalCny)} · $${num(cu.totalUsd)} (환율 ${esc(cu.usdCny == null ? '' : cu.usdCny)} · 목록통관 한도 $${esc(cu.limitUsd == null ? '' : cu.limitUsd)})</span>`) : '';
    const txRow = tx && (tx.req || tx.done) ? tr2('세금계산서', `${tx.req ? '<span class="tag warn">세금계산서 요청</span>' : ''} ${esc(tx.email || '이메일 없음')}${tx.done ? ` <span class="tag ok">발행 ${esc(tx.doneAt || '')}</span>` : ' <span class="muted">미발행</span>'}`) : '';
    const e0 = sec('관리자 처리', `<table class="form vform">
      ${tr2('결제할 금액', `<b class="${PW.due(o) ? 'red' : ''}">${won(PW.due(o))}</b> <span class="muted">· 회원 예치금 ${won(m.balance)}</span>`, '랙번호 / 박스 수', `${esc(o.rack || '-')} / ${PW.boxCount(o)}${typeof PW.boxOverText === 'function' && PW.boxOverText(o) ? `<div class="red">${esc(PW.boxOverText(o))}</div>` : ''}`)}
      ${chRows}${cuRow}${txRow}
      <tr><th>코멘트</th><td colspan="3"><div class="vchat__in"><textarea data-chat data-oid="${o.id}" rows="2" placeholder="회원에게 남길 안내·답변 (회원 화면의 주문 문의에 보입니다)" aria-label="코멘트">${esc(dv('chat:' + o.id, ''))}</textarea><button class="btn fill" data-act="chatSend">코멘트</button></div></td></tr></table>`,
      `${chargeBtns}${!arch && o.type !== 'stock' && o.type !== 'return' && ['IN_DONE', 'PACK', 'PAY_WAIT', 'PAID', 'OUT_READY', 'OUT_DONE'].indexOf(o.status) >= 0 ? '<button class="btn" data-act="ivcNo">운송장등록</button><button class="btn" data-act="cargoIvc">화물운송장등록</button>' : ''}${!arch && ['PAY_WAIT', 'PAID', 'OUT_READY'].indexOf(o.status) >= 0 ? '<button class="btn" data-act="boxCount">운송장 박스수 변경</button>' : ''}${ri && !vShow(o, 'r') && ['RET_PAY_WAIT', 'RET_PAID'].indexOf(o.status) >= 0 ? '<button class="btn" data-act="retInfo">반품정보 변경</button>' : ''}${ri ? '<button class="btn" data-act="retTrk">반품 운송장등록</button>' : ''}${o.status === 'STOCK_READY' ? '<button class="btn fill" data-act="stockShip">재고 배송신청</button>' : ''}<button class="btn green" data-act="orderLog">주문로그</button><button class="btn green" data-act="copy">주문복사</button>`);
    const w = (d && d.work) || {};
    const e1 = d && d.type && d.type !== 'HOME' ? sec('받을 곳 · 직출고 작업', `<table class="form vform">
      ${tr2('받을 곳', `<b class="blue">${esc(PW.DEST[d.type] || d.type)}</b>${domText(o) ? ` <span class="tag gray" title="국내 배송 방식">${esc(domText(o))}</span>` : ''}`, '요약', esc(PW.destText(o)))}
      ${Object.keys(DEST_LABEL).filter(k => d[k] !== undefined && d[k] !== '' && d[k] !== false && ['barcodeFile', 'docsAttach', 'docsInside'].indexOf(k) < 0).map(k => tr2(DEST_LABEL[k], d[k] === true ? '예' : esc(d[k]))).join('')}
      <tr><th>직출고 작업</th><td colspan="3">${[['label', '상품 바코드 부착'], ['boxLabel', '박스 물류 라벨 부착'], ['docs', '서류 동봉·부착'], ['booking', '입고 예약 확인'], ['pallet', '팔레트 적재']].map(x => `<label class="fm-ck"><input type="checkbox" data-work="${x[0]}" ${w[x[0]] ? 'checked' : ''}> ${x[1]}</label>`).join('')}
        <div><input data-workmemo value="${esc(w.memo || '')}" placeholder="작업 메모" aria-label="작업 메모" style="width:60%"> <button class="btn" data-act="workSave">작업 저장</button>${d.type === 'ROCKET' && typeof ADM.pop.coupangDocs === 'function' ? ' <button class="btn fill" data-act="coupangDocs">쿠팡 문서</button>' : ''}${w.at ? ` <span class="muted">${esc(w.by || '')} ${esc(w.at)}</span>` : ''}</div></td></tr></table>`) : '';
    const files = [].concat((o.files || []).map(f => ['첨부', f.name || f]), d ? ['barcodeFile', 'docsAttach', 'docsInside'].filter(k => d[k]).map(k => [DEST_LABEL[k], d[k]]) : [], ri && ri.labelFile ? [['리턴레이블', ri.labelFile]] : []);
    const e2 = files.length ? sec('기타파일', `<table class="form vform">${files.map(f => tr2(esc(f[0]), esc(typeof f[1] === 'string' ? f[1] : (f[1].name || '파일')))).join('')}</table>`) : '';
    const allPh = photosOfOrder(o);
    const e3 = allPh.length ? sec('실사 사진 모아 보기', `<div class="vphotos">${allPh.map((x, k) => `<a href="${esc(safeSrc(x.src))}" target="_blank" rel="noopener" title="${esc(x.trk || '')} ${esc(x.by || '')} ${esc(x.at || '')}"><img src="${esc(safeSrc(x.src))}" alt="실사 사진 ${k + 1}"></a>`).join('')}</div>`) : '';
    const logs = (o.log || []).slice().reverse();
    const e4 = sec('주문 기록', `<table class="list"><tr><th style="width:60px">No</th><th style="width:140px">작업자</th><th>내용</th><th style="width:150px">등록일</th></tr>${logs.map((l, i) => `<tr><td>${logs.length - i}</td><td>${esc(l.actor)}</td><td class="l">${esc(l.text)}</td><td>${esc(l.at)}</td></tr>`).join('')}</table>`);
    return `<div class="view" data-view="${o.id}">${s1}${s2}${s3}${s4}${s5}${s6}${close}<div class="vextra">${e0}${e1}${e2}${e3}${e4}</div></div>`;
  }
  function afterView(p, root) {
    const o0 = PW.order(p.id); if (!o0) return;
    const vsel = () => $$('.vck:checked', root).map(x => +x.value);
    if (p.ret) $$('.vck', root).forEach(x => (x.checked = true));
    root.onchange = null; keepDraft(root);
    root.onclick = e => {
      const el = e.target.closest('[data-act]'); if (!el || !root.contains(el) || el.disabled) return;
      const o = PW.order(p.id); if (!o) return;   // 누르는 순간의 주문(다른 탭이 바꿨을 수 있음)
      const act = el.dataset.act, idx = el.dataset.idx == null ? null : +el.dataset.idx, ch = el.dataset.ch;
      if (el.dataset.lock) return toast((LOCK_PRO.indexOf(act) >= 0 ? '해당 상품은 수정이 불가한 상태입니다. 관리자에게 문의하십시오.' : '수정할 수 없는 상태입니다. 확인 후 다시 시도해주십시오.') + ' (' + el.dataset.lock + ')', true);
      const lock = what => { const c = can(o, what); if (!c.ok) toast(c.why, true); return !c.ok; };
      const simple = { orderLog: '주문로그', shipCharge: '배송비용', buyCharge: '구매비용', extraCharge: '추가(결제)비용', customsCharge: '통관비용', returnCharge: '반품비용', payDetail: '결제 상세', ivcNo: '운송장번호등록', cargoIvc: '경동송장번호등록', boxCount: '운송장 박스수 변경', chat: '주문 문의' };
      if (simple[act]) return pop(act, simple[act], o.id);
      if (itemSave(act, o, idx, root)) return;
      switch (act) {
        case 'copy': return copyOrder(o);
        case 'cnTrk': return cnTrack(el.dataset.trkNo);
        case 'itemErr': return pop('itemError', '실사 오류', o.id, idx);
        case 'pack': return pop('pack', '포장작업', o.id);
        case 'packXls': return pop('packExcel', '포장명세', [o.id]);
        case 'preOrder': return pop('preOrder', '사전 주문', el.dataset.prev);
        case 'autoPay': { if (!confirm('출고방식을 바꾸시겠습니까?')) return; const to = !o.autoPay; if (ADM.say(PW.setAutoPay(o.id, to, me()))) toast('결제 방식을 ' + (to ? '자동결제' : '수동결제') + ' 로 바꿨습니다'); return; }
        case 'centerChg': return pop('centerEdit', '센터 변경', o.id);
        case 'addonChg': return pop('svcEdit', '부가서비스 변경', o.id);
        case 'retInfo': return returnInfoEdit(o);
        case 'consignee': { if (lock('receiver')) return; return pop('consignee', '수취인수정', o.id); }
        case 'retTrk': return returnTracking(o);
        case 'stockShip': return ADM.pop.stockShip(o.id);
        case 'photo': return showPhotos(o, idx);
        case 'proEdit': { if (lock('items')) return; return pop('proEdit', '상품수정', o.id, idx); }
        case 'subTrk': { if (lock('items')) return; return pop('subTrk', 'Sub Tracking', o.id, idx); }
        case 'proLog': return pop('proLog', '상품로그', o.id, idx);
        case 'proCancel': {
          if (typeof PW.cancelBuyItem !== 'function') return toast('상품취소 기능을 불러오지 못했습니다', true);
          const q = +$(`[data-cq="${idx}"]`, root).value || 0; if (!confirm('선택 상품 ' + q + '개를 취소(품절)하고 상품금액과 수수료를 예치금으로 돌려주시겠습니까?')) return;
          const r = PW.cancelBuyItem(o.id, idx, me(), { qty: q }); if (ADM.say(r)) toast('상품취소 ' + q + '개' + (r.amount ? ' · 환불 ' + won(r.amount) : '') + (r.canceled ? ' · 남은 상품이 없어 신청취소로 옮겼습니다' : '')); return;
        }
        case 'coupangDocs': return pop('coupangDocs', '쿠팡 문서', o.id);
        case 'ctms': { const to = isGeneral(o) ? 'list' : 'general'; if (!confirm((to === 'list' ? '목록통관' : '일반통관') + ' 으로 바꾸시겠습니까?')) return; if (ADM.say(PW.setCustomsType(o.id, to, me()))) toast((to === 'list' ? '목록통관' : '일반통관') + ' 으로 바꿨습니다'); return; }
        case 'proCopy': { if (lock('items')) return; if (!confirm('선택 상품을 복사하시겠습니까?')) return; if (ADM.say(PW.copyItem(o.id, idx, me()))) toast('상품을 한 줄 복사했습니다'); return; }
        case 'proDel': { if (lock('items')) return; if (!confirm('이 상품 줄을 삭제하시겠습니까?')) return; if (ADM.say(PW.removeItem(o.id, idx, me()))) toast('상품을 삭제했습니다'); return; }
        case 'proAdd': {
          if (lock('items')) return;
          if (ADM.pop.proAdd) return ADM.pop.proAdd(o.id);
          return formModal('상품추가 - ' + o.id, [
            { k: 'tracking', label: '트래킹번호' }, { k: 'carrier', label: '중국 택배사', type: 'select', options: PW.CN_CARRIERS, first: '= 선택' }, { k: 'shop', label: '주문사이트' }, { k: 'shopOrderNo', label: '오더번호' },
            { k: 'name', label: '상품명' }, { k: 'nameEn', label: '상품명(영문)' }, { k: 'category', label: '통관품목', type: 'select', options: PW.db.settings.categories, first: '= 선택' },
            { k: 'color', label: '색상' }, { k: 'size', label: '사이즈' }, { k: 'qty', label: '수량', type: 'number', value: 1, w: '100px' }, { k: 'price', label: '단가(위안)', type: 'number', value: 0, w: '100px' }, { k: 'url', label: '상품 URL' }
          ], v => PW.addItem(o.id, v, me()), { done: () => toast('상품을 추가했습니다') });
        }
        case 'doReturn': {
          if (!PW.canReturn(o)) return toast(stName(o.status, o) + ' 주문은 반품할 수 없습니다 (접수신청·입고처리중·입고완료·오류입고·오류무시·출고완료 주문만)', true);
          const ids = vsel(); if (!ids.length) return toast('반품할 상품을 먼저 골라 주십시오', true); return returnForm(o, ids);
        }
        case 'payCancel': { if (!confirm('이 결제를 취소하고 금액을 회원 예치금으로 돌려주시겠습니까?')) return; if (ADM.say(PW.cancelPay(o.id, ch, me(), ''))) toast('결제를 취소했습니다'); return; }
        case 'chReset': { if (!confirm('선택 비용을 리셋하시겠습니까?')) return; if (ADM.say(PW.cancelCharge(o.id, ch, me(), '비용 리셋'))) toast('비용을 리셋했습니다'); return; }
        case 'chBank': { if (!confirm('이 비용을 무통장 입금으로 처리하시겠습니까?')) return; const r = PW.pay(o.id, { method: 'bank', actor: me(), chargeId: ch, depositor: mem(o).name }); if (ADM.say(r)) toast('무통장 처리했습니다 · ' + won(r.amount)); return; }
        case 'chDeposit': { if (!confirm('이 비용을 회원 예치금으로 결제하시겠습니까?')) return; const r = PW.pay(o.id, { method: 'deposit', actor: me(), chargeId: ch }); if (ADM.say(r)) toast('예치금으로 결제했습니다 · ' + won(r.amount)); return; }
        case 'workSave': { const patch = { memo: $('[data-workmemo]', root).value.trim(), at: PW.now(), by: me() }; $$('[data-work]', root).forEach(x => (patch[x.dataset.work] = x.checked)); if (ADM.say(PW.setDestWork(o.id, patch, me()))) toast('직출고 작업을 저장했습니다'); return; }
        case 'chatSend': { const t = $('[data-chat]', root).value.trim(); if (!t) return toast('글을 적어 주십시오', true); dropDraft('chat:' + o.id); PW.addChat(o.id, 'admin', t); PW.log(o.id, me(), '주문 문의 코멘트'); return toast('코멘트를 남겼습니다'); }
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
