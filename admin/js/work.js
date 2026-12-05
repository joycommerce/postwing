/* 포스트윙 관리자 — 7차(d1_admin) 경쟁 솔루션 대조에서 빠진 기능
   ① 오늘 할 일(첫 화면) ② 포장작업(박스별 담기·파렛트) ③ 포장명세(인보이스) 엑셀 ④ 바코드 라벨 인쇄(Code128, 랙·박스·파렛트)
   ⑤ 실사 오류 8종·상품별 오류 기록 ⑥ 회원 운송장 발송자·자주 쓰는 HS ⑦ 재고 엑셀 대량등록
   자료·규칙은 shared/store.work.js(PW.todoCounts · savePacking · packingRows · markItemError · saveSender · addFavHs · stockBulkRegister). 아름에 없는 것이라 메뉴 끝·줄 단추 끝에 둔다. */
(function () {
  'use strict';
  const { $, $$, esc, num, toast } = ADM;
  ADM.css('work');
  const me = () => ADM.ME;
  const D = v => `<span data-noi18n>${esc(v == null ? '' : v)}</span>`;
  const f2 = n => (Math.round((+n || 0) * 100) / 100).toFixed(2), f3 = n => (Math.round((+n || 0) * 1000) / 1000).toFixed(3);
  const mem = o => PW.member(o.memberId) || {};

  /* 中文 낱말(화면 글자 그대로) */
  Object.entries({
    '오늘 할 일': '今日待办', '처리할 일': '待处理', '처리할 일이 없습니다.': '没有待处理事项。', '기준': '基准',
    '입고': '入库', '오류': '异常', '포장·출고': '打包·出库', '돈': '款项', '구매·반품': '代购·退货', '문의': '咨询',
    '입고 예정': '待入库', '오늘 도착': '今日到货', '포장 기다림': '等待打包', '출고할 것': '待出库', '구매할 것': '待采购', '반품할 것': '待退货', '랙 지정 대기': '等待指定货架', '미도착': '未到货',
    '포장중': '打包中', '추가비용 결제대기': '附加费待付款', '입금 확인 대기': '待确认汇款',
    '1:1문의 미답변': '1:1咨询未回复', '주문문의 미확인': '订单咨询未确认',
    '포장작업': '打包作业', '박스포장': '装箱', '파렛트작업': '托盘作业', '포장정보 저장': '保存打包信息', '포장명세': '装箱单', '포장명세 엑셀': '装箱单Excel', '박스 추가': '加箱', '파렛트 추가': '加托盘',
    '담기': '装入', '일괄 담기': '批量装入', '개별 담기': '单独装入', '박스번호': '箱号', '박스당 수량': '每箱数量', '시작 박스': '起始箱号', '박스 수': '箱数', '수량 / 포장수량': '数量 / 已装数量', '덜 담음': '未装完',
    '마킹번호': '唛头号', '박스라벨': '箱标签', '파렛트 라벨': '托盘标签', '전체 파렛트 라벨 인쇄': '打印全部托盘标签', '전체 박스 라벨 인쇄': '打印全部箱标签', '실은 박스': '装载的箱子', '빼기': '移除',
    '가로': '长', '세로': '宽', '높이': '高', '무게': '重量', '중문명': '中文名', '영문명': '英文名', '상품번호': '商品编号',
    '라벨인쇄': '打印标签', '전체 라벨 인쇄': '打印全部标签', '선택 라벨 인쇄': '打印所选标签', '랙번호상세': '货架号详情', '인 쇄': '打 印', '닫 기': '关 闭',
    '실사 오류 기록': '实拍异常记录', '오류 종류': '异常类型', '오류 내용': '异常内容', '수량오류': '数量错误', '색상오류': '颜色错误', '상품/부품부족': '商品/配件不足', '파손오류': '破损', '트래킹번호중복': '单号重复', '제품불일치': '货不对板', '포장불량': '包装不良', '사이즈오류': '尺码错误',
    '운송장 발송자': '运单发件人', '발송자': '发件人', '상시적용': '默认使用', '상시 적용': '默认使用', '자주 쓰는 HS': '常用HS', '자주 쓰는 HS 품목': '常用HS品类', '품목 추가': '添加品类',
    '재고 엑셀대량등록': '库存Excel批量登记', '양식 내려받기': '下载模板', '엑셀 파일': 'Excel文件', '붙여넣기': '粘贴', '미리보기': '预览', '등 록': '登 记', '포장중만': '仅打包中', '미도착만': '仅未到货', '환불완료': '已退款'
  }).forEach(([k, v]) => { if (!Object.prototype.hasOwnProperty.call(ADM.T, k)) ADM.T[k] = v; });
  if (ADM.tReset) ADM.tReset();

  /* ============================================================
     ① 오늘 할 일 — 관리자 첫 화면. 0 건인 칸은 숨기고(이슈만), 누르면 그 목록으로
     ============================================================ */
  const TODO_MENU = '오늘 할 일';
  function todoCards() {
    const list = PW.todoCounts().map(c => Object.assign({}, c));
    const chat = ADM.topCounts.filter(c => c.label === '주문문의 문의중')[0];
    if (chat) { let n = 0; try { n = +chat.count() || 0; } catch (e) { n = 0; } list.push({ key: 'chat', group: '문의', label: '주문문의 미확인', n, href: chat.href }); }
    const seen = c => { const id = c.go ? c.go.id : String(c.href || '').replace(/^#\//, '').split('?')[0], s = ADM.screens[id]; return !s || ADM.canMenu(s.menu); };
    return list.filter(c => c.n > 0 && seen(c));
  }
  ADM.screen({ id: 'todo', menu: TODO_MENU, sub: '오늘 할 일', order: 1, title: '오늘 할 일',
    render() {
      const cards = todoCards(), total = cards.reduce((s, c) => s + c.n, 0), groups = [];
      cards.forEach(c => { let g = groups.filter(x => x.name === c.group)[0]; if (!g) groups.push(g = { name: c.group, cards: [] }); g.cards.push(c); });
      const head = `<div class="td-head"><b class="${total ? 'td-hot' : ''}">${total ? '처리할 일 ' + num(cards.length) + '가지 · ' + num(total) + '건' : '처리할 일이 없습니다.'}</b><span class="muted" title="건수를 센 시각">${esc(PW.now().slice(11))} 기준</span></div>`;
      return head + groups.map(g => `<section class="td-grp"><h3>${esc(g.name)}</h3><div class="td-cards">${g.cards.map((c, i) => `<a class="td-card" href="${c.go ? '#/' + c.go.id + (Object.keys(c.go.params || {}).length ? '?' + Object.entries(c.go.params).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&') : '') : esc(c.href)}" data-td="${esc(c.key)}" title="${esc(c.tip || c.label)}"><span>${esc(c.label)}</span><b>${num(c.n)}</b></a>`).join('')}</div></section>`).join('');
    } });

  /* ============================================================
     ④ 바코드(Code128-B, 우리 코드로 그림) + 인쇄용 창
     ============================================================ */
  const C128 = ['212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313', '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111', '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412', '211214', '211232', '2331112'];
  /* 글자 → 막대 너비 줄(시작 B · 자료 · 검사 문자 · 끝). 인쇄할 수 없는 글자는 뺀다 */
  ADM.code128 = function (text) {
    const s = String(text == null ? '' : text).replace(/[^\x20-\x7E]/g, ''), vals = [104];
    for (const ch of s) vals.push(ch.charCodeAt(0) - 32);
    let sum = 104; for (let i = 1; i < vals.length; i++) sum += vals[i] * i;
    vals.push(sum % 103); vals.push(106);
    return { text: s, widths: vals.map(v => C128[v]).join(''), values: vals };
  };
  ADM.barcodeSvg = function (text, h, wmax) {
    const c = ADM.code128(text); h = h || 50; let x = 10, bars = '';   // 앞뒤 조용한 띠 10 모듈
    c.widths.split('').forEach((w, i) => { w = +w; if (i % 2 === 0) bars += `<rect x="${x}" y="0" width="${w}" height="${h}"/>`; x += w; });
    x += 10;
    return `<svg class="bc128" viewBox="0 0 ${x} ${h}" width="${Math.min(x * 2, wmax || 320)}" height="${h}" preserveAspectRatio="none" role="img" aria-label="바코드 ${esc(c.text)}" data-code="${esc(c.text)}" data-widths="${c.widths}">${bars}</svg>`;
  };
  /* 인쇄용 창: 새 창(막히면 팝업)으로 라벨을 늘어놓고 [인쇄]. size: 'rack'(100×50mm) | 'box'(100×70mm) | 'pallet'(A5 가로) */
  ADM.printLabels = function (title, labels, size) {
    size = size || 'rack';
    const page = { rack: '100mm 50mm', box: '100mm 70mm', pallet: '210mm 148mm' }[size] || '100mm 50mm';
    const css = `*{box-sizing:border-box}body{margin:0;font-family:'Wanted Sans Variable','Malgun Gothic',sans-serif;color:#111;background:#eef1f5}
      .bar{position:sticky;top:0;display:flex;gap:8px;align-items:center;padding:10px 14px;background:#0C2357;color:#fff}.bar b{flex:1}.bar button{font:inherit;padding:6px 16px;border:1px solid #fff;background:#fff;color:#0C2357;border-radius:4px;cursor:pointer}
      .wrap{display:flex;flex-wrap:wrap;gap:10px;padding:14px}.lb{width:${page.split(' ')[0]};height:${page.split(' ')[1]};background:#fff;border:1px dashed #9aa5b8;padding:3mm 4mm;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;page-break-after:always;break-after:page}
      .lb .t{display:flex;justify-content:space-between;font-size:11px;color:#444}.lb .big{font-size:${size === 'pallet' ? 44 : 26}px;font-weight:800;letter-spacing:.5px;text-align:center;line-height:1.1}.lb .sub{font-size:12px;text-align:center}.lb svg{display:block;margin:0 auto;fill:#000;max-width:100%}.lb .mono{font-family:Consolas,monospace;text-align:center;font-size:13px;letter-spacing:1px}
      .lb table{width:100%;border-collapse:collapse;font-size:11px}.lb td{border-top:1px solid #ddd;padding:1px 2px}
      @page{size:${page};margin:0}@media print{body{background:#fff}.bar{display:none}.wrap{display:block;padding:0}.lb{border:0;margin:0}}`;
    const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body><div class="bar"><b>${esc(title)} · ${labels.length}장</b><button type="button" onclick="print()">인 쇄</button><button type="button" onclick="close()">닫 기</button></div><div class="wrap">${labels.join('')}</div></body></html>`;
    const w = window.open('', '_blank', 'width=900,height=760');
    if (w && w.document) { w.document.open(); w.document.write(html); w.document.close(); ADM.lastPrint = { title, n: labels.length, win: w }; return w; }
    const body = ADM.modal(title, `<p class="note">새 창이 막혀 이 창에 보여 드립니다.</p><iframe class="wk-print" title="${esc(title)}"></iframe><div class="modal__foot"><button class="btn fill" data-pr>인 쇄</button><button class="btn" data-close>닫 기</button></div>`, { width: 980 });
    const fr = $('iframe', body); fr.srcdoc = html; $('[data-pr]', body).onclick = () => fr.contentWindow.print();
    ADM.lastPrint = { title, n: labels.length, frame: fr }; return null;
  };
  const rackLabel = code => { const rk = (PW.db.racks || []).filter(r => r.code === code)[0] || {}, c = PW.center(rk.centerId) || {}; return `<div class="lb"><div class="t"><span>${esc(c.name || '')}</span><span>${esc(rk.kind || '')} · ${esc(rk.size || '')}</span></div><div class="big">${esc(code)}</div>${ADM.barcodeSvg(code, 70, 340)}<div class="mono">${esc(code)}</div></div>`; };
  /* 랙 라벨: codes 를 주면 그것만, 없으면 그 센터(또는 전체) 랙 전부 */
  ADM.pop.rackLabels = function (codes, title) {
    codes = (codes || []).filter(Boolean); if (!codes.length) return toast('인쇄할 랙을 골라 주십시오', true);
    return ADM.printLabels(title || '랙 바코드 라벨', codes.map(rackLabel), 'rack');
  };

  /* ============================================================
     ② 포장작업 팝업 — 박스포장 / 파렛트작업 탭
     ============================================================ */
  const cItemOf = it => { const l = PW.db.settings.customsItems || []; return (it.customsId && l.filter(c => c.id === it.customsId)[0]) || (it.hs && l.filter(c => c.hs === it.hs)[0]) || null; };
  const cnName = it => it.nameCn || (cItemOf(it) || {}).nameCn || '';
  const itemNo = (o, i) => (o.items[i] && o.items[i].proNo ? String(o.items[i].proNo) : o.id + '-' + (i + 1));
  const boxLabel = (o, b, n) => { const m = mem(o), mk = PW.boxMark(o, b.no), qty = (b.items || []).reduce((s, x) => s + (+x.qty || 0), 0);
    return `<div class="lb"><div class="t"><span>${esc(m.name || '')} (${esc(m.box || '')})</span><span>BOX ${esc(b.no)} / ${n}</span></div><div class="big">${esc(mk)}</div>${ADM.barcodeSvg(mk, 56, 340)}
      <table>${(b.items || []).slice(0, 4).map(x => { const it = o.items[x.idx] || {}; return `<tr><td>${esc(itemNo(o, x.idx))}</td><td>${esc(it.nameEn || it.name || '')}</td><td style="text-align:right">${esc(x.qty)}</td></tr>`; }).join('')}${(b.items || []).length > 4 ? `<tr><td colspan="3">외 ${(b.items || []).length - 4}줄</td></tr>` : ''}<tr><td colspan="2">${f2(b.w)}kg · ${esc(b.l)}×${esc(b.wd)}×${esc(b.h)}cm · ${f3(PW.cbm(b))}CBM</td><td style="text-align:right"><b>${qty}</b></td></tr></table></div>`; };
  const palletLabel = (o, p, n, pk) => { const m = mem(o), mk = PW.palletMark(o, p.no), bx = (pk.boxes || []).filter(b => (p.boxes || []).indexOf(+b.no) >= 0);
    return `<div class="lb"><div class="t"><span>${esc(m.name || '')} (${esc(m.box || '')}) · ${esc(o.id)}</span><span>PALLET ${esc(p.no)} / ${n}</span></div><div class="big">${esc(mk)}</div>${ADM.barcodeSvg(mk, 80, 560)}
      <div class="sub">박스 ${bx.length}개 (${bx.map(b => '#' + b.no).join(', ')}) · ${f2(p.w)}kg · ${esc(p.l)}×${esc(p.wd)}×${esc(p.h)}cm · ${f3(PW.cbm(p))}CBM${p.label ? ' · ' + esc(p.label) : ''}</div></div>`; };
  ADM.pop.boxLabels = function (id, pk) { const o = PW.order(id); if (!o) return; pk = pk || PW.packOf(o); if (!pk.boxes.length) return toast('박스가 없습니다', true); return ADM.printLabels('박스 라벨 — ' + o.id, pk.boxes.map(b => boxLabel(o, b, pk.boxes.length)), 'box'); };
  ADM.pop.palletLabels = function (id, pk) { const o = PW.order(id); if (!o) return; pk = pk || PW.packOf(o); if (!pk.pallets.length) return toast('파렛트가 없습니다', true); return ADM.printLabels('파렛트 라벨 — ' + o.id, pk.pallets.map(p => palletLabel(o, p, pk.pallets.length, pk)), 'pallet'); };

  ADM.pop.pack = function (id) {
    const o0 = PW.order(id); if (!o0) return toast('주문 없음', true);
    if (o0.type === 'stock') return toast('재고 주문은 포장작업을 하지 않습니다', true);
    const S = JSON.parse(JSON.stringify(PW.packOf(o0))); S.tab = 'box';
    if (!S.boxes.length) S.boxes.push({ no: 1, items: [], w: '', l: '', wd: '', h: '' });
    const charged = (o0.charges || []).some(c => c.type === 'SHIP' && (c.state === 'WAIT' || c.state === 'PAID'));
    const m = mem(o0), body = ADM.modal('포장작업 — ' + o0.id, '<div class="wk-pack"></div>', { width: 1180 });
    const nextNo = () => S.boxes.reduce((a, b) => Math.max(a, +b.no || 0), 0) + 1;
    const packed = i => PW.packedQty(S, i);
    const draw = () => {
      const o = PW.order(id), wrap = $('.wk-pack', body); if (!o) return;
      const sum = PW.packSum(S), boxOpts = S.boxes.map(b => `<option value="${b.no}">${b.no}</option>`).join('');
      const info = `<table class="form wk-info"><tr><th>회원</th><td>${D(m.name)} (${D(m.box)})</td><th>센터 / 운송방식</th><td>${esc(((PW.center(o.centerId) || {}).name || ''))} / ${esc((PW.METHODS[o.methodId] || {}).name || '')}</td><th>주문상태</th><td>${esc(PW.STATUS(o.status))}</td></tr>
        <tr><th>받을 곳</th><td colspan="3">${esc(PW.destText(o) || '일반 배송지')}</td><th>저장</th><td>${S.at ? esc(S.at) + ' ' + D(S.by) : '<span class="muted">아직 저장 안 함</span>'}</td></tr></table>
        ${S.stale ? '<p class="red wk-warn">배송비를 다른 박스 수로 다시 재서 포장 명세가 맞지 않습니다. 박스에 다시 담아 저장해 주십시오.</p>' : ''}
        ${charged ? '<p class="note">배송비가 청구된 주문입니다. 박스 수와 무게·치수는 배송비용에서 잰 값 그대로이고, 여기서는 담은 상품만 바꿉니다.</p>' : ''}
        <div class="tabs wk-tabs"><button class="${S.tab === 'box' ? 'on' : ''}" data-tab="box">박스포장</button><button class="${S.tab === 'pal' ? 'on' : ''}" data-tab="pal">파렛트작업</button></div>`;
      let main = '';
      if (S.tab === 'box') {
        main = `<table class="list wk-items"><tr><th>상품번호</th><th>상품명 / 영문명</th><th>중문명</th><th>색상 / 사이즈</th><th>수량 / 포장수량</th><th>개별 담기</th></tr>${o.items.map((it, i) => { const p = packed(i), q = +it.qty || 0;
          return `<tr class="${p === q ? 'wk-done' : p > q ? 'wk-over' : ''}"><td class="mono">${esc(itemNo(o, i))}</td><td class="l">${D(it.name || '')}<div class="muted">${D(it.nameEn || '')}</div></td><td>${D(cnName(it))}</td><td>${D([it.color, it.size].filter(Boolean).join(' / '))}</td><td><b>${q}</b> / <b class="${p === q ? 'blue' : 'red'}">${p}</b></td>
            <td class="wk-put">박스 <select data-pb="${i}">${boxOpts}</select> <input type="number" min="1" data-pq="${i}" value="${Math.max(0, q - p) || ''}" placeholder="수량"> <button class="btn fill" data-put="${i}">담기</button></td></tr>`; }).join('')}</table>
          <div class="wk-bulk"><b>일괄 담기</b> 상품 <select data-bk="i">${o.items.map((it, i) => `<option value="${i}">${esc(itemNo(o, i))} ${esc((it.name || it.nameEn || '').slice(0, 18))}</option>`).join('')}</select>
            시작 박스 <input type="number" min="1" data-bk="from" value="${nextNo()}"> 박스 수 <input type="number" min="1" data-bk="n" value="1"> 박스당 수량 <input type="number" min="1" data-bk="per" value="">
            <button class="btn" data-act="bulk">일괄 담기</button> <span class="muted">없는 박스 번호는 새로 만듭니다</span></div>
          <div class="btnrow between"><span><button class="btn" data-act="addBox">박스 추가</button> <span class="muted" data-psum>박스 ${sum.boxN}개 · 담은 수량 ${num(sum.qty)} · 무게 ${f2(sum.w)}kg · ${f3(sum.cbm)} CBM</span></span><button class="btn" data-act="boxLabels">전체 박스 라벨 인쇄</button></div>
          <div class="wk-boxes">${S.boxes.map((b, k) => `<div class="wk-box" data-box="${k}"><div class="wk-box__h"><b>BOX ${esc(b.no)}</b> <span class="mono muted">마킹번호 ${esc(PW.boxMark(o, b.no))}</span><span><button class="btn" data-blabel="${k}">박스라벨</button> ${charged ? '' : `<button class="btn red" data-bdel="${k}">삭제</button>`}</span></div>
            <ul class="wk-in">${(b.items || []).filter(x => +x.qty > 0).map((x, j) => `<li><span class="mono">${esc(itemNo(o, x.idx))}</span> ${D((o.items[x.idx] || {}).name || (o.items[x.idx] || {}).nameEn || '')} <b>× ${esc(x.qty)}</b> <button class="link red" data-out="${k}:${j}">빼기</button></li>`).join('') || '<li class="muted">담은 상품이 없습니다</li>'}</ul>
            <div class="wk-dim">${[['w', '무게', 'kg'], ['l', '가로', 'cm'], ['wd', '세로', 'cm'], ['h', '높이', 'cm']].map(f => `<label>${f[1]}<input type="number" min="0" step="0.01" data-bd="${k}" data-k="${f[0]}" value="${esc(b[f[0]])}" ${charged ? 'disabled' : ''}>${f[2]}</label>`).join('')}<span>CBM <b data-cbm="${k}">${f3(PW.cbm(b))}</b></span></div></div>`).join('')}</div>`;
      } else {
        const inPal = {}; S.pallets.forEach(p => (p.boxes || []).forEach(n => (inPal[n] = p.no)));
        main = `<div class="btnrow between"><span><button class="btn" data-act="addPal">파렛트 추가</button> <span class="muted">파렛트 ${S.pallets.length}개 · 박스 ${S.boxes.length}개 중 실은 박스 ${Object.keys(inPal).length}개 · 파렛트 CBM ${f3(sum.palletCbm)}</span></span><button class="btn" data-act="palLabels">전체 파렛트 라벨 인쇄</button></div>
          ${S.pallets.map((p, k) => `<div class="wk-box" data-pal="${k}"><div class="wk-box__h"><b>PALLET ${esc(p.no)}</b> <span class="mono muted">${esc(PW.palletMark(o, p.no))}</span><span><button class="btn" data-plabel="${k}">파렛트 라벨</button> <button class="btn red" data-pdel="${k}">삭제</button></span></div>
            <div class="wk-pick">실은 박스: ${S.boxes.map(b => `<label class="${inPal[b.no] && inPal[b.no] !== p.no ? 'muted' : ''}"><input type="checkbox" data-pk="${k}" value="${b.no}" ${(p.boxes || []).indexOf(+b.no) >= 0 ? 'checked' : ''} ${inPal[b.no] && inPal[b.no] !== p.no ? 'disabled' : ''}> #${esc(b.no)}</label>`).join(' ')}</div>
            <div class="wk-dim">${[['w', '무게', 'kg'], ['l', '가로', 'cm'], ['wd', '세로', 'cm'], ['h', '높이', 'cm']].map(f => `<label>${f[1]}<input type="number" min="0" step="0.01" data-pd="${k}" data-k="${f[0]}" value="${esc(p[f[0]])}">${f[2]}</label>`).join('')}<label>메모<input data-pd="${k}" data-k="label" value="${esc(p.label || '')}" style="width:160px"></label><span>CBM <b data-pcbm="${k}">${f3(PW.cbm(p))}</b></span></div></div>`).join('') || '<p class="empty">파렛트가 없습니다. 쿠팡 밀크런·파렛트 운송일 때 「파렛트 추가」로 만듭니다.</p>'}`;
      }
      wrap.innerHTML = info + main + `<div class="modal__foot"><button class="btn fill lg" data-act="save">포장정보 저장</button><button class="btn green lg" data-act="xls">포장명세 엑셀</button><button class="btn gray lg" data-close>닫 기</button></div>`;
      bind(wrap);
    };
    const findBox = no => S.boxes.filter(b => +b.no === +no)[0];
    const put = (i, no, q) => {
      const o = PW.order(id), it = o.items[i]; q = Math.floor(+q || 0); if (!(q > 0)) return toast('수량을 입력하십시오.', true);
      if (packed(i) + q > (+it.qty || 0)) return toast('담을 수 있는 수량은 ' + ((+it.qty || 0) - packed(i)) + '개입니다', true);
      let b = findBox(no); if (!b) { if (charged) return toast('배송비가 청구된 주문은 박스를 늘릴 수 없습니다', true); b = { no: +no, items: [], w: '', l: '', wd: '', h: '' }; S.boxes.push(b); S.boxes.sort((a, c) => a.no - c.no); }
      const ex = b.items.filter(x => +x.idx === +i)[0]; if (ex) ex.qty = +ex.qty + q; else b.items.push({ idx: +i, qty: q });
      return true;
    };
    function bind(w) {
      $$('[data-tab]', w).forEach(b => (b.onclick = () => { S.tab = b.dataset.tab; draw(); }));
      $$('[data-put]', w).forEach(b => (b.onclick = () => { const i = +b.dataset.put; if (put(i, $(`[data-pb="${i}"]`, w).value, $(`[data-pq="${i}"]`, w).value) === true) draw(); }));
      $$('[data-out]', w).forEach(b => (b.onclick = () => { const [k, j] = b.dataset.out.split(':').map(Number), bx = S.boxes[k], live = bx.items.filter(x => +x.qty > 0); bx.items = bx.items.filter(x => x !== live[j]); draw(); }));
      $$('[data-bd]', w).forEach(i => (i.oninput = () => { const b = S.boxes[+i.dataset.bd]; b[i.dataset.k] = i.value; $(`[data-cbm="${i.dataset.bd}"]`, w).textContent = f3(PW.cbm(b)); const u = PW.packSum(S), ps = $('[data-psum]', w); if (ps) ps.textContent = `박스 ${u.boxN}개 · 담은 수량 ${num(u.qty)} · 무게 ${f2(u.w)}kg · ${f3(u.cbm)} CBM`; }));
      $$('[data-pd]', w).forEach(i => (i.oninput = () => { const p = S.pallets[+i.dataset.pd]; p[i.dataset.k] = i.value; const c = $(`[data-pcbm="${i.dataset.pd}"]`, w); if (c) c.textContent = f3(PW.cbm(p)); }));
      $$('[data-pk]', w).forEach(c => (c.onchange = () => { const p = S.pallets[+c.dataset.pk], n = +c.value; p.boxes = (p.boxes || []).filter(x => +x !== n); if (c.checked) p.boxes.push(n); p.boxes.sort((a, b) => a - b); draw(); }));
      $$('[data-bdel]', w).forEach(b => (b.onclick = () => { const bx = S.boxes[+b.dataset.bdel]; if (bx.items.some(x => +x.qty > 0) && !confirm('BOX ' + bx.no + ' 에 담은 상품도 함께 빠집니다. 삭제하시겠습니까?')) return; S.boxes.splice(+b.dataset.bdel, 1); S.pallets.forEach(p => (p.boxes = (p.boxes || []).filter(n => +n !== +bx.no))); if (!S.boxes.length) S.boxes.push({ no: 1, items: [], w: '', l: '', wd: '', h: '' }); draw(); }));
      $$('[data-pdel]', w).forEach(b => (b.onclick = () => { S.pallets.splice(+b.dataset.pdel, 1); draw(); }));
      $$('[data-blabel]', w).forEach(b => (b.onclick = () => ADM.printLabels('박스 라벨 — ' + id, [boxLabel(PW.order(id), S.boxes[+b.dataset.blabel], S.boxes.length)], 'box')));
      $$('[data-plabel]', w).forEach(b => (b.onclick = () => ADM.printLabels('파렛트 라벨 — ' + id, [palletLabel(PW.order(id), S.pallets[+b.dataset.plabel], S.pallets.length, S)], 'pallet')));
      $$('[data-act]', w).forEach(b => (b.onclick = () => {
        const a = b.dataset.act;
        if (a === 'addBox') { if (charged) return toast('배송비가 청구된 주문은 박스를 늘릴 수 없습니다', true); S.boxes.push({ no: nextNo(), items: [], w: '', l: '', wd: '', h: '' }); draw(); }
        else if (a === 'addPal') { const taken = {}; S.pallets.forEach(p => (p.boxes || []).forEach(n => (taken[n] = 1))); S.pallets.push({ no: S.pallets.reduce((x, p) => Math.max(x, +p.no || 0), 0) + 1, boxes: S.boxes.map(b => +b.no).filter(n => !taken[n]), l: 110, wd: 110, h: '', w: '', label: '' }); draw(); }
        else if (a === 'bulk') {
          const g = k => $(`[data-bk="${k}"]`, w).value, i = +g('i'), from = Math.floor(+g('from')), n = Math.floor(+g('n')), per = Math.floor(+g('per'));
          if (!(from > 0) || !(n > 0)) return toast('박스 번호와 박스 수를 적어 주십시오', true);
          if (!(per > 0)) return toast('박스당 수량을 입력하십시오.', true);
          const it = PW.order(id).items[i]; if (packed(i) + per * n > (+it.qty || 0)) return toast('담을 수 있는 수량은 ' + ((+it.qty || 0) - packed(i)) + '개입니다 (요청 ' + per * n + '개)', true);
          for (let k = 0; k < n; k++) if (put(i, from + k, per) !== true) break;
          draw();
        }
        else if (a === 'boxLabels') ADM.pop.boxLabels(id, S);
        else if (a === 'palLabels') ADM.pop.palletLabels(id, S);
        else if (a === 'xls') ADM.pop.packExcel([id]);
        else if (a === 'save') {
          if (!confirm('포장 박스의 중량/부피 정보를 저장하시겠습니까?')) return;
          const r = PW.savePacking(id, { boxes: S.boxes, pallets: S.pallets }, me()); if (!ADM.say(r)) return;
          const n = PW.packOf(id); S.boxes = JSON.parse(JSON.stringify(n.boxes)); S.pallets = JSON.parse(JSON.stringify(n.pallets)); S.at = n.at; S.by = n.by; S.stale = false;
          toast('포장정보를 저장했습니다' + (r.warn && r.warn.length ? ' · ' + r.warn[0] + (r.warn.length > 1 ? ' 외 ' + (r.warn.length - 1) + '건' : '') : '') + (r.dimsLocked ? ' · 무게·치수는 배송비용에서 잰 값 그대로' : ''), !!(r.warn && r.warn.length));
          draw();
        }
      }));
    }
    draw();
    return body;
  };

  /* ③ 포장명세(인보이스) 엑셀 — 주문 한 건·여러 건 */
  ADM.pop.packExcel = function (ids) {
    ids = [].concat(ids || []).filter(id => PW.order(id)); if (!ids.length) return toast('주문을 선택해 주십시오', true);
    const rows = PW.packingRows(ids), d = PW.today().replace(/-/g, '');
    ADM.download((ids.length === 1 ? 'PackingList_' + ids[0] : 'PackingList_' + ids.length + '건') + '_' + d + '.xlsx', rows);
    toast('포장명세 ' + ids.length + '건 · ' + (rows.length - 1) + '줄을 내려받았습니다');
    return rows;
  };

  /* ============================================================
     ⑤ 실사 오류 8종 — 상품 한 줄 오류 표시·기록 팝업 + 오류 기록 화면
     ============================================================ */
  ADM.pop.itemError = function (orderId, idx) {
    const o = PW.order(orderId), it = o && o.items[+idx]; if (!it) return toast('상품 없음', true);
    const hist = (it.errHist || []).slice().reverse();
    const body = ADM.modal('실사 오류 — ' + o.id + ' / ' + itemNo(o, +idx), `<table class="form"><tr><th>상품</th><td>${D(it.name || it.nameEn || '')} <span class="mono muted">${esc(it.tracking || '')}</span></td></tr>
      <tr><th>오류 종류 *</th><td class="wk-kinds">${PW.ERR_KINDS.map(k => `<label><input type="radio" name="ek" value="${esc(k)}" ${PW.errKindOf(it.errReason) === k ? 'checked' : ''}> ${esc(k)}</label>`).join('')}</td></tr>
      <tr><th>오류 내용</th><td><input id="ekMemo" style="width:100%" value="${esc(it.errMemo || '')}" placeholder="예) 3개 중 2개 도착"></td></tr>
      <tr><th>알림</th><td><label><input type="checkbox" id="ekNo"> 고객 알림 보내지 않음</label></td></tr></table>
      <h4 class="wk-h4">오류 기록 (${hist.length}건)</h4><table class="list"><tr><th>일시</th><th>작업자</th><th>오류 종류</th><th>오류 내용</th></tr>${hist.map(h => `<tr><td>${esc(h.at)}</td><td>${D(h.by)}</td><td>${esc(h.kind)}</td><td class="l">${D(h.memo)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">기록이 없습니다.</td></tr>'}</table>
      <div class="modal__foot"><button class="btn fill lg" data-save>오류 저장</button><button class="btn gray lg" data-close>닫 기</button></div>`, { width: 760 });
    $('[data-save]', body).onclick = () => {
      const k = ($('[name="ek"]:checked', body) || {}).value; if (!k) return toast('오류 종류를 골라 주십시오', true);
      const r = PW.markItemError(o.id, +idx, { kind: k, memo: $('#ekMemo', body).value, worker: me(), notify: $('#ekNo', body).checked ? false : undefined });
      if (!ADM.say(r)) return; ADM.closeModal(body); toast('오류를 저장했습니다 (' + k + ')');
    };
    return body;
  };
  ADM.screen({ id: 'order/errlog', menu: '대행종합관리', sub: '실사 오류 기록', order: 91,
    render(p) {
      const rows = PW.errorHistory({ kind: p.kind || '' }).filter(x => !p.q || PW.norm(x.orderId + x.tracking + x.name).indexOf(PW.norm(p.q)) >= 0), pg = ADM.paginate(rows, p.page, 30);
      const cnt = {}; PW.errorHistory().forEach(x => (cnt[x.kind] = (cnt[x.kind] || 0) + 1));
      return `<div class="wk-chips">${PW.ERR_KINDS.map(k => `<a href="#/order/errlog?kind=${encodeURIComponent(k)}" class="${p.kind === k ? 'on' : ''}">${esc(k)} <b>${num(cnt[k] || 0)}</b></a>`).join('')}${p.kind ? '<a href="#/order/errlog">전체</a>' : ''}</div>
        <div class="search"><label>주문번호·트래킹·상품명<input id="elq" value="${esc(p.q || '')}"></label><button class="btn fill" id="elGo">검색</button></div>
        <table class="list"><tr><th>일시</th><th>주문번호</th><th>상품번호</th><th>상품명</th><th>트래킹번호</th><th>오류 종류</th><th>오류 내용</th><th>작업자</th><th>지금 상품 상태</th><th>-</th></tr>
        ${pg.rows.map(x => { const o = PW.order(x.orderId); return `<tr><td>${esc(x.at)}</td><td><a class="blue" href="#/order/view?id=${esc(x.orderId)}">${esc(x.orderId)}</a></td><td class="mono">${esc(o ? itemNo(o, x.idx) : '')}</td><td class="l">${D(x.name)}</td><td class="mono">${esc(x.tracking)}</td><td><b class="red">${esc(x.kind)}</b></td><td class="l">${D(x.memo)}</td><td>${D(x.by)}</td><td>${esc(PW.ITEM_STATE[x.state] || x.state || '')}${x.resolved ? ' <span class="muted">(' + esc(x.resolved) + ')</span>' : ''}</td><td><button class="btn" data-ek="${esc(x.orderId)}:${x.idx}">오류 표시</button></td></tr>`; }).join('') || '<tr><td colspan="10" class="empty">오류 기록이 없습니다.</td></tr>'}</table>${pg.html}`;
    },
    after(p, r) { $('#elGo', r).onclick = () => ADM.setParams({ q: $('#elq', r).value.trim(), page: '' }); $$('[data-ek]', r).forEach(b => (b.onclick = () => { const [id, i] = b.dataset.ek.split(':'); ADM.pop.itemError(id, +i); })); } });

  /* ============================================================
     ⑥ 회원 운송장 발송자 · 자주 쓰는 HS
     ============================================================ */
  ADM.pop.senders = function (memberId) {
    const m = PW.member(memberId); if (!m) return toast('회원 없음', true);
    const body = ADM.modal('운송장 발송자 — ' + m.name + ' (' + m.box + ')', '<div class="wk-snd"></div>', { width: 900, live: true });
    let edit = null;
    const draw = () => {
      const l = PW.senders(memberId), e = edit || {};
      $('.wk-snd', body).innerHTML = `<p class="note">운송장 「보내는 분」 자리에 회사 대신 셀러 상호를 찍습니다. 상시 적용을 고른 발송자가 이 회원의 모든 운송장에 들어갑니다(고르지 않으면 회사 기본).</p>
        <table class="list"><tr><th>상시적용</th><th>발송자(상호)</th><th>연락처</th><th>우편번호</th><th>주소</th><th>-</th></tr>${l.map(s => `<tr><td><input type="radio" name="sa" value="${esc(s.id)}" ${s.always ? 'checked' : ''} aria-label="상시 적용"></td><td>${D(s.name)}</td><td>${D(s.phone)}</td><td>${D(s.zip)}</td><td class="l">${D(s.addr)}</td><td><button class="btn" data-ed="${esc(s.id)}">수정</button> <button class="btn red" data-del="${esc(s.id)}">삭제</button></td></tr>`).join('') || '<tr><td colspan="6" class="empty">등록한 발송자가 없습니다.</td></tr>'}
        <tr><td><input type="radio" name="sa" value="" ${l.some(s => s.always) ? '' : 'checked'} aria-label="회사 기본"></td><td colspan="5" class="l muted">회사 기본 (${esc((PW.db.settings.company || {}).name || '포스트윙')})</td></tr></table>
        <h4 class="wk-h4">${edit ? '발송자 수정' : '발송자 등록'}</h4><table class="form"><tr><th>발송자(상호) *</th><td><input id="sdN" value="${esc(e.name || '')}"></td><th>연락처 *</th><td><input id="sdP" value="${esc(e.phone || '')}"></td></tr>
        <tr><th>우편번호</th><td><input id="sdZ" value="${esc(e.zip || '')}" style="width:120px"></td><th>상시 적용</th><td><label><input type="checkbox" id="sdA" ${e.always ? 'checked' : ''}> 이 발송자를 상시 적용</label></td></tr><tr><th>주소 *</th><td colspan="3"><input id="sdR" style="width:100%" value="${esc(e.addr || '')}"></td></tr></table>
        <div class="modal__foot"><button class="btn fill lg" data-sv>${edit ? '수 정' : '등 록'}</button>${edit ? '<button class="btn lg" data-new>새로 등록</button>' : ''}<button class="btn gray lg" data-close>닫 기</button></div>`;
      $$('[data-close]', body).forEach(b => (b.onclick = () => ADM.closeModal(body)));
      $$('[name="sa"]', body).forEach(r => (r.onchange = () => { if (ADM.say(PW.setSenderAlways(memberId, r.value))) { toast(r.value ? '상시 적용 발송자를 바꿨습니다' : '회사 기본으로 바꿨습니다'); draw(); } }));
      $$('[data-ed]', body).forEach(b => (b.onclick = () => { edit = PW.senders(memberId).filter(s => s.id === b.dataset.ed)[0] || null; draw(); }));
      $$('[data-del]', body).forEach(b => (b.onclick = () => { if (confirm('삭제하시겠습니까?') && ADM.say(PW.delSender(memberId, b.dataset.del))) { if (edit && edit.id === b.dataset.del) edit = null; toast('삭제했습니다'); draw(); } }));
      const nw = $('[data-new]', body); if (nw) nw.onclick = () => { edit = null; draw(); };
      $('[data-sv]', body).onclick = () => { const r = PW.saveSender(memberId, { id: edit ? edit.id : '', name: $('#sdN', body).value, phone: $('#sdP', body).value, zip: $('#sdZ', body).value, addr: $('#sdR', body).value, always: $('#sdA', body).checked ? true : (edit && edit.always ? false : undefined) }, me()); if (!ADM.say(r)) return; toast(edit ? '수정했습니다' : '등록했습니다'); edit = null; draw(); };
    };
    draw(); return body;
  };
  ADM.pop.favHs = function (memberId) {
    const m = PW.member(memberId); if (!m) return toast('회원 없음', true);
    const body = ADM.modal('자주 쓰는 HS 품목 — ' + m.name + ' (' + m.box + ')', '<div class="wk-fav"></div>', { width: 900, live: true });
    let q = '';
    const draw = () => {
      const l = PW.favHs(memberId), have = l.map(x => x.id), all = (PW.db.settings.customsItems || []).filter(c => c.use !== false && have.indexOf(c.id) < 0 && (!q || (c.cat + ' ' + c.name + ' ' + c.nameEn + ' ' + (c.nameCn || '') + ' ' + c.hs).toLowerCase().indexOf(q.toLowerCase()) >= 0)).slice(0, 30);
      $('.wk-fav', body).innerHTML = `<p class="note">고객 신청서 「자주 쓰는 품목」에 이 목록이 먼저 나옵니다 (최대 ${PW.FAV_HS_MAX}개, 지금 ${l.length}개).</p>
        <table class="list"><tr><th><input type="checkbox" data-all aria-label="전체 선택"></th><th>카테고리</th><th>품목</th><th>영문</th><th>중문</th><th>HS CODE</th><th>통관</th><th>등록일</th></tr>${l.map(x => `<tr><td><input type="checkbox" data-ck value="${esc(x.id)}"></td><td>${esc(x.cat)}</td><td>${esc(x.name)}</td><td>${esc(x.nameEn)}</td><td>${esc(x.nameCn || '')}</td><td class="mono">${esc(x.hs)}</td><td>${x.listOk ? '목록통관' : '일반통관'}</td><td>${esc(String(x.at || '').slice(0, 10))}</td></tr>`).join('') || '<tr><td colspan="8" class="empty">등록한 품목이 없습니다.</td></tr>'}</table>
        <div class="btnrow"><button class="btn red" data-del>선택 삭제</button></div>
        <h4 class="wk-h4">품목 추가</h4><div class="search"><label>품목·HS 찾기<input id="fvQ" value="${esc(q)}"></label><button class="btn fill" data-q>검색</button></div>
        <table class="list"><tr><th>카테고리</th><th>품목</th><th>HS CODE</th><th>-</th></tr>${all.map(c => `<tr><td>${esc(c.cat)}</td><td class="l">${esc(c.name)} <span class="muted">${esc(c.nameEn)}</span></td><td class="mono">${esc(c.hs)}</td><td><button class="btn" data-add="${esc(c.id)}">추가</button></td></tr>`).join('') || '<tr><td colspan="4" class="empty">찾은 품목이 없습니다.</td></tr>'}</table>
        <div class="modal__foot"><button class="btn gray lg" data-close>닫 기</button></div>`;
      $$('[data-close]', body).forEach(b => (b.onclick = () => ADM.closeModal(body)));
      const all0 = $('[data-all]', body); if (all0) all0.onchange = () => $$('[data-ck]', body).forEach(c => (c.checked = all0.checked));
      $('[data-del]', body).onclick = () => { const ids = $$('[data-ck]:checked', body).map(c => c.value); if (!ids.length) return toast('삭제할 품목을 선택하십시오.', true); if (!confirm('삭제하시겠습니까?')) return; if (ADM.say(PW.delFavHs(memberId, ids))) { toast(ids.length + '개 삭제했습니다'); draw(); } };
      $('[data-q]', body).onclick = () => { q = $('#fvQ', body).value.trim(); draw(); };
      $('#fvQ', body).onkeydown = e => { if (e.key === 'Enter') { q = e.target.value.trim(); draw(); } };
      $$('[data-add]', body).forEach(b => (b.onclick = () => { if (ADM.say(PW.addFavHs(memberId, b.dataset.add))) { toast('추가했습니다'); draw(); } }));
    };
    draw(); return body;
  };

  /* ============================================================
     ⑦ 재고 엑셀 대량등록 — 엑셀(.xlsx) 올리기 또는 붙여넣기 → 미리보기(줄마다 확인) → 등록
     ============================================================ */
  /* 엑셀 읽기(첫 시트 글자·숫자만, 바깥 부품 없이 브라우저 압축 풀기) */
  ADM.readXlsx = async function (buf) {
    const u = new Uint8Array(buf), v = new DataView(buf), dec = new TextDecoder('utf-8');
    let eo = -1; for (let i = u.length - 22; i >= 0 && i >= u.length - 65557; i--) if (v.getUint32(i, true) === 0x06054b50) { eo = i; break; }
    if (eo < 0) throw new Error('엑셀(.xlsx) 파일이 아닙니다');
    const n = v.getUint16(eo + 10, true); let p = v.getUint32(eo + 16, true); const files = {};
    const inflate = async d => { if (typeof DecompressionStream === 'undefined') throw new Error('이 브라우저는 엑셀 파일 풀기를 지원하지 않습니다'); return new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); };
    for (let i = 0; i < n; i++) {
      if (v.getUint32(p, true) !== 0x02014b50) break;
      const meth = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), el = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true), name = dec.decode(u.subarray(p + 46, p + 46 + nl));
      if (/^xl\/(sharedStrings\.xml|worksheets\/sheet\d*\.xml)$/.test(name)) { const ds = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), d = u.subarray(ds, ds + cs); files[name] = dec.decode(meth === 0 ? d : await inflate(d)); }
      p += 46 + nl + el + cl;
    }
    const xml = s => new DOMParser().parseFromString(s, 'application/xml'), txt = node => [...node.getElementsByTagName('t')].filter(t => !(t.parentNode && t.parentNode.nodeName === 'rPh')).map(t => t.textContent).join('');
    const ss = files['xl/sharedStrings.xml'] ? [...xml(files['xl/sharedStrings.xml']).getElementsByTagName('si')].map(txt) : [];
    const sheetName = Object.keys(files).filter(k => /worksheets/.test(k)).sort()[0]; if (!sheetName) throw new Error('시트를 찾지 못했습니다');
    const col = ref => { const m = /^([A-Z]+)/.exec(ref || ''); let k = 0; if (!m) return -1; for (const ch of m[1]) k = k * 26 + ch.charCodeAt(0) - 64; return k - 1; };
    return [...xml(files[sheetName]).getElementsByTagName('row')].map(r => { const out = []; [...r.getElementsByTagName('c')].forEach((c, i) => { const t = c.getAttribute('t'), vEl = c.getElementsByTagName('v')[0], k = col(c.getAttribute('r')); let val = t === 's' ? ss[+(vEl ? vEl.textContent : 0)] || '' : t === 'inlineStr' ? txt(c) : vEl ? vEl.textContent : ''; out[k < 0 ? i : k] = val; }); for (let i = 0; i < out.length; i++) if (out[i] == null) out[i] = ''; return out; });
  };
  let bulkRows = null;   // 올린 줄(머리글 뺀 것). 화면이 다시 그려져도 남게 화면 밖에 둔다
  ADM.screen({ id: 'order/stockxls', menu: '대행종합관리', sub: '재고 엑셀대량등록', order: 90,
    render() {
      const chk = bulkRows ? PW.stockBulkCheck(bulkRows) : null;
      return `<div class="box wk-xls"><p class="note">한 줄이 상품 한 줄입니다. 같은 회원·센터·묶음번호 줄은 재고 신청 한 건으로 묶여 「재고신청」 상태로 생깁니다. 센터를 비우면 첫 센터, 사서함번호 칸에는 아이디도 됩니다.</p>
        <div class="btnrow"><button class="btn green" id="sxTpl">양식 내려받기</button><label class="btn">엑셀 파일 올리기<input type="file" id="sxFile" accept=".xlsx" hidden></label><button class="btn" id="sxPaste">붙여넣기</button>${bulkRows ? '<button class="btn gray" id="sxClear">비우기</button>' : ''}</div>
        <textarea id="sxText" rows="5" class="wk-paste" placeholder="엑셀에서 복사한 줄을 붙여 넣고 「붙여넣기」를 누릅니다 (머리글 줄은 있어도 되고 없어도 됩니다)" hidden></textarea></div>
        ${chk ? `<div class="td-head"><b class="${chk.ok ? '' : 'td-hot'}">${chk.ok ? '등록할 수 있습니다 · ' + chk.lines.length + '줄 → 재고 신청 ' + chk.groups + '건' : '고칠 것 ' + chk.bad + '줄 (' + chk.lines.length + '줄 중)'}</b></div>
          <table class="list wk-prev"><tr><th>줄</th><th>확인</th>${PW.STOCK_XLS_HEAD.map(h => `<th>${esc(h)}</th>`).join('')}</tr>${chk.lines.map((l, i) => `<tr class="${l.ok ? '' : 'wk-bad'}"><td>${l.row}</td><td class="l">${l.ok ? '<span class="blue">정상</span>' : `<span class="red">${esc(l.why)}</span>`}</td>${(bulkRows[i] || []).slice(0, PW.STOCK_XLS_HEAD.length).concat(Array(Math.max(0, PW.STOCK_XLS_HEAD.length - (bulkRows[i] || []).length)).fill('')).map(v => `<td>${D(v)}</td>`).join('')}</tr>`).join('')}</table>
          <div class="modal__foot"><button class="btn fill lg" id="sxGo" ${chk.ok ? '' : 'disabled'}>등 록</button></div>` : ''}`;
    },
    after(p, r) {
      $('#sxTpl', r).onclick = () => { const m = PW.db.members[0] || {}, c = PW.db.settings.centers[0] || {}; ADM.download('재고_대량등록_양식.xlsx', [PW.STOCK_XLS_HEAD, [m.box || 'PW1001', (c.name || '').replace(/\s*센터$/, ''), '수납 바구니', 'Storage basket', '8801234567890', 10, 3.5, 'YT0000000000', '圆通(YTO)', '흰색', 'L', '', 'A', '파손 주의']]); };
      const take = rows => { rows = (rows || []).filter(x => (x || []).some(v => String(v == null ? '' : v).trim())); if (rows.length && /사서함|아이디/.test(String(rows[0][0]))) rows = rows.slice(1); if (!rows.length) return toast('등록할 줄이 없습니다', true); bulkRows = rows; ADM.refresh(); };
      $('#sxFile', r).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { take(await ADM.readXlsx(await f.arrayBuffer())); } catch (er) { toast(er.message || '엑셀을 읽지 못했습니다', true); } };
      $('#sxPaste', r).onclick = () => { const t = $('#sxText', r); if (t.hidden) { t.hidden = false; t.focus(); return; } take(String(t.value || '').split(/\r?\n/).map(l => l.split('\t'))); };
      const cl = $('#sxClear', r); if (cl) cl.onclick = () => { bulkRows = null; ADM.refresh(); };
      const go = $('#sxGo', r); if (go) go.onclick = () => { if (!confirm('재고 신청을 등록하시겠습니까?')) return; const res = PW.stockBulkRegister(bulkRows, me()); if (!ADM.say(res)) return; bulkRows = null; toast('재고 신청 ' + res.count + '건(' + res.lines + '줄)을 등록했습니다: ' + res.made.map(x => x.stockNo).join(', ')); ADM.go('order/all', { state: 'STOCK_REQ' }); };
    } });
})();
