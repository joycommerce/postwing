/* 마이페이지 공통 윗부분(제목 · 단추 3개 · 요약 띠)과 여러 화면이 같이 쓰는 팝업(비용 상세 · 묶음배송 · 실사)
   쓰는 화면: mypage · order · pay · deposit · member.  MY.head('#top', '주문 신청 현황') */
(function () {
  'use strict';
  var E = UI.esc, $ = UI.$, $$ = UI.$$;
  var DEST = { ROCKET: '쿠팡 로켓그로스', NAVER: '네이버 N배송(3PL)', '3PL': '3PL·자사 창고', HOME: '직접 입력' };
  var CSS = '.my-title{text-align:center;margin:0 0 26px}.my-title h1{display:inline-block;font-size:21px;font-weight:800;letter-spacing:-.03em;padding-top:14px;position:relative}' +
    '.my-title h1::before{content:"";position:absolute;top:0;left:50%;width:30px;height:3px;margin-left:-15px;background:var(--ink)}' +
    '.my-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px;margin-bottom:20px}' +
    '.my-3 a{display:block;text-align:center;padding:5px 8px;border:1px solid var(--accent);border-radius:3px;color:var(--accent);font-size:13.5px;font-weight:600;text-decoration:none;background:#fff}.my-3 a:hover{background:var(--tint)}' +
    'body[data-page] .my-band{grid-template-columns:repeat(5,minmax(0,1fr));margin-bottom:20px}.my-band .stat{gap:2px}.my-band .stat a{display:grid;gap:2px;color:inherit;text-decoration:none}.my-band .stat b.is-grade{color:#8FE3E8}' +
    '.pop-tbl{width:100%;border-collapse:collapse;font-size:13.5px}.pop-tbl th,.pop-tbl td{border:1px solid color-mix(in srgb,var(--ink) 14%,#fff);padding:8px 10px;text-align:left}.pop-tbl th{background:color-mix(in srgb,var(--ink) 4%,#fff);font-weight:700;white-space:nowrap}.pop-tbl td.num{text-align:right}.pop-tbl tr.is-total td,.pop-tbl tr.is-total th{font-weight:800;color:#C62828}' +
    '.pop-h{font-size:14px;font-weight:800;margin:14px 0 6px}.pop-h:first-child{margin-top:0}.pop-scroll{overflow-x:auto}.pop-photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}.pop-photos img{width:100%;display:block;border-radius:3px}' +
    '.pop-cap{margin:0 0 10px;font-size:14px}.pop-shots th.pop-item{width:190px;white-space:normal;text-align:center;font-weight:500;vertical-align:top}.pop-item b,.pop-item span{display:block}.pop-item span{font-size:12.5px;color:var(--mute);overflow-wrap:anywhere}.pop-item img{width:110px;height:110px;object-fit:cover;border-radius:6px;margin:8px auto 0;display:block;border:1px solid color-mix(in srgb,var(--ink) 14%,#fff)}.pop-shots .pop-photos{grid-template-columns:repeat(auto-fill,minmax(96px,1fr))}.pop-shots .pop-photos img{aspect-ratio:1;object-fit:cover}.pop-none{color:var(--mute);font-size:13px}' +
    '@media (max-width:640px){.my-3{gap:8px}.my-3 a span{display:none}body[data-page] .my-band{grid-template-columns:repeat(6,minmax(0,1fr))}.my-band .stat{grid-column:span 2}.my-band .stat:nth-child(n+4){grid-column:span 3}.my-band .stat:nth-child(odd){border-left:1px solid color-mix(in srgb,#fff 16%,transparent)}.my-band .stat:nth-child(1),.my-band .stat:nth-child(4){border-left:0}.my-band .stat:nth-child(3){border-top:0}}';
  CSS += '.pw-zoom{cursor:zoom-in;display:block}.pw-zoombox{position:fixed;inset:0;z-index:9999;background:rgba(8,14,30,.86);display:grid;place-items:center;padding:24px;cursor:zoom-out}.pw-zoombox img{max-width:100%;max-height:calc(100vh - 48px);border-radius:6px;background:#fff;box-shadow:0 20px 70px rgba(0,0,0,.5)}.pw-zoombox .zb-x{position:fixed;top:14px;right:18px;width:42px;height:42px;border:0;border-radius:50%;background:#fff;color:#111;font-size:22px;cursor:pointer}' +
    '.pw-zoombox img{cursor:zoom-in;width:min(calc(100vw - 150px),900px);max-width:min(calc(100vw - 150px),1000px);height:auto;max-height:calc(100vh - 80px);object-fit:contain}.pw-zoombox .zb-tip{position:fixed;bottom:14px;left:50%;transform:translateX(-50%);color:#fff;font-size:13px;opacity:.75;pointer-events:none}.pw-zoombox img.is-in{animation:zbIn .28s ease}@keyframes zbIn{from{opacity:0;transform:scale(.97)}to{opacity:1;transform:none}}' +
    '.zb-nav{position:fixed;top:50%;transform:translateY(-50%);width:56px;height:56px;border:0;border-radius:50%;background:rgba(255,255,255,.14);color:#fff;font-size:28px;display:grid;place-items:center;cursor:pointer;transition:background .15s,transform .1s}.zb-nav:hover{background:rgba(255,255,255,.3)}.zb-nav:active{transform:translateY(-50%) scale(.92)}.zb-prev{left:max(12px,calc(50% - 560px))}.zb-next{right:max(12px,calc(50% - 560px))}' +
    '.zb-n{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);color:#fff;font-size:14px;font-weight:700;background:rgba(0,0,0,.4);padding:4px 12px;border-radius:999px}';
  var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  /* 사진 크게 보기: a.pw-zoom 을 누르면 새 탭 대신 그 자리에서 사진만 키워 보여 준다. 바깥·닫기·Esc 로 닫는다 */
  /* 사진 크게 보기: a.pw-zoom 을 누르면 그 자리에서 크게. 같은 창 안 사진이 여러 장이면 좌우 화살표·키보드 ←→·밀기로 넘김. 바깥·닫기·Esc 로 닫음 */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a.pw-zoom'); if (!a) return;
    e.preventDefault(); e.stopPropagation();
    var scope = a.closest('.om-shots, .modal, [role=dialog], .pop-scroll') || document;
    var list = Array.prototype.slice.call(scope.querySelectorAll('a.pw-zoom')).map(function (x) { return x.getAttribute('href'); });
    var cur = Math.max(0, list.indexOf(a.getAttribute('href'))), many = list.length > 1;
    var box = document.createElement('div'); box.className = 'pw-zoombox'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', '사진 크게 보기');
    /* 실사 팝업창: 화면에 맞춰 크게, 사진을 누르면 원래 크기로, ←/→ 로 넘김 */
    function popShots(urls, at) {
      urls = urls.map(function (u) { return new URL(u, location.href).href; });
      var W = Math.min(screen.availWidth - 60, 1400), H = screen.availHeight - 60;
      var w = window.open('', 'pwshot', 'width=' + W + ',height=' + H + ',left=' + Math.max(0, (screen.availWidth - W) / 2) + ',top=20,resizable=yes,scrollbars=yes');
      if (!w) { location.href = urls[at]; return; }
      w.document.open();
      w.document.write('<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>실사 사진</title><style>html,body{margin:0;height:100%;background:#111;color:#fff;font:14px sans-serif}#v{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;overflow:auto}#v img{max-width:100vw;max-height:100vh;object-fit:contain;cursor:zoom-in}#v.big{display:block}#v.big img{max-width:none;max-height:none;cursor:zoom-out}button{position:fixed;top:50%;transform:translateY(-50%);width:52px;height:52px;border-radius:50%;border:0;background:rgba(255,255,255,.18);color:#fff;font-size:26px;cursor:pointer}#p{left:14px}#n{right:14px}#c{position:fixed;top:10px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,.5);padding:3px 12px;border-radius:12px}</style></head><body><div id="v"><img alt="실사 사진"></div><button id="p" aria-label="이전">&#8249;</button><button id="n" aria-label="다음">&#8250;</button><span id="c"></span></body></html>');
      w.document.close();
      var d = w.document, v = d.getElementById('v'), im = v.firstChild, i = at;
      function go(k) { i = (k + urls.length) % urls.length; im.src = urls[i]; v.classList.remove('big'); d.getElementById('c').textContent = (i + 1) + ' / ' + urls.length; }
      d.getElementById('p').hidden = d.getElementById('n').hidden = urls.length < 2;
      d.getElementById('p').onclick = function () { go(i - 1); }; d.getElementById('n').onclick = function () { go(i + 1); };
      im.onclick = function () { v.classList.toggle('big'); };
      d.onkeydown = function (e) { if (e.key === 'ArrowLeft') go(i - 1); else if (e.key === 'ArrowRight') go(i + 1); else if (e.key === 'Escape') w.close(); };
      go(at); w.focus();
    }
    box.innerHTML = '<button type="button" class="zb-x" aria-label="닫기">×</button><img alt="크게 본 사진"><span class="zb-tip">사진을 누르면 팝업창으로 크게 봅니다</span>' +
      (many ? '<button type="button" class="zb-nav zb-prev" aria-label="이전 사진"><i class="ph ph-caret-left" aria-hidden="true"></i></button><button type="button" class="zb-nav zb-next" aria-label="다음 사진"><i class="ph ph-caret-right" aria-hidden="true"></i></button><span class="zb-n"></span>' : '');
    var img = box.querySelector('img'), num = box.querySelector('.zb-n');
    function show(k) { cur = (k + list.length) % list.length; img.classList.remove('is-in'); void img.offsetWidth; img.src = list[cur]; img.classList.add('is-in'); if (num) num.textContent = (cur + 1) + ' / ' + list.length; }
    function close() { box.remove(); document.removeEventListener('keydown', key, true); }
    function key(ev) {
      if (ev.key === 'Escape') { ev.stopImmediatePropagation(); close(); }
      else if (many && ev.key === 'ArrowLeft') { ev.preventDefault(); show(cur - 1); }
      else if (many && ev.key === 'ArrowRight') { ev.preventDefault(); show(cur + 1); }
    }
    box.addEventListener('click', function (ev) {
      if (ev.target.closest('.zb-prev')) return show(cur - 1);
      if (ev.target.closest('.zb-next')) return show(cur + 1);
      if (ev.target === img) { popShots(list, cur); return; }   /* 사진을 누르면 따로 뜨는 팝업창에서 크게 */
      close();
    });
    var sx = null;
    box.addEventListener('touchstart', function (ev) { sx = ev.touches[0].clientX; }, { passive: true });
    box.addEventListener('touchend', function (ev) { if (sx == null || !many) return; var dx = ev.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) show(cur + (dx < 0 ? 1 : -1)); sx = null; });
    document.addEventListener('keydown', key, true);
    document.body.appendChild(box); show(cur); box.querySelector('.zb-x').focus();
  }, true);

  function itemName(it) { return it.name || it.nameEn || '상품'; }
  function sumYuan(o) { return o.items.reduce(function (s, i) { return s + (+i.qty || 0) * (+i.price || 0); }, 0); }
  function sumQty(o) { return o.items.reduce(function (s, i) { return s + (+i.qty || 0); }, 0); }
  function usd(yuan) { var c = (PW.db.settings.customs || {}).usdCny || 0; return c ? Math.round(yuan / c * 100) / 100 : 0; }
  function fix2(n) { return (Math.round((+n || 0) * 100) / 100).toFixed(2); }
  function trkCount(o) { var m = {}; o.items.forEach(function (i) { (PW.itemTrackings ? PW.itemTrackings(i) : [i.tracking]).forEach(function (t) { if (t) m[PW.norm(t)] = 1; }); }); return Object.keys(m).length; }
  function unpaid(me) { var n = 0; PW.myOrders(me.id).forEach(function (o) { n += PW.openCharges(o).length; }); return n; }
  function centerName(o) { return (PW.center(o.centerId) || {}).name || ''; }
  function methodName(o) { return (PW.METHODS[o.methodId] || {}).name || ''; }

  /* [data-copytrk=번호] 를 누르면 어느 화면에서나 번호 복사 */
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-copytrk]'); if (b) MY.copyTrk(b.dataset.copytrk); });
  var MY = window.MY = {
    /* 트래킹번호를 누르면 복사(아름: 「트래킹번호 복사되었습니다」) */
    copyTrk: function (no) {
      no = String(no || ''); if (!no) return;
      function ok() { UI.toast('트래킹번호 복사되었습니다 (' + no + ')'); }
      function old() { var ta = document.createElement('textarea'); ta.value = no; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-999px;top:0'; document.body.appendChild(ta); ta.select(); var done = false; try { done = document.execCommand('copy'); } catch (e) { done = false; } ta.remove(); if (done) ok(); else UI.toast('복사하지 못했습니다. 번호를 직접 골라 복사해 주십시오.'); }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(no).then(ok, old); else old();
    },
    DEST: DEST, itemName: itemName, sumYuan: sumYuan, sumQty: sumQty, usd: usd, fix2: fix2, trkCount: trkCount, centerName: centerName, methodName: methodName,
    destType: function (o) { return (o.dest && o.dest.type) || 'HOME'; },
    /* 화면에 보이는 상태 이름: 관리자 상태판과 같은 공용 이름표(PW.statusLabel) + 덧글(포장중·미도착·환불) */
    stLabel: function (code, o) {
      var n = PW.statusLabel ? PW.statusLabel(code, o) : PW.STATUS(code), sub = (PW.STATUS_SUB || {})[code];
      return n + (sub ? '(' + sub + ')' : '');
    },
    itemNo: function (o, i) { var it = o.items[i]; return it && it.proNo ? String(it.proNo) : o.id + '-' + (i + 1); },   // 상품 고유번호(관리자 상품전체와 같은 번호), 없으면 주문번호-순번
    /* 주문 상세의 「(상품 : …)」: 스캔만 된 상품이 있으면 센터도착(아름 실측). 목록은 wareState 그대로 */
    wareDetail: function (o) { if (PW.wareState && PW.wareState.length > 1) return PW.wareState(o, true); var w = MY.wareState(o); return w === '입고예정' && PW.needRack && PW.needRack(o) ? '센터도착' : w; },
    wareState: function (o) { return PW.wareState ? PW.wareState(o) : (PW.arrived(o) === o.items.length && o.items.length ? '입고완료' : PW.arrived(o) ? '부분입고' : '입고예정'); },
    chargeName: function (c) { return ({ SHIP: '배송비', BUY: '구매비용', EXTRA: '추가비용', CUSTOMS: '통관비용', RETURN: '반품비용' })[c.type] || PW.CHARGE_TYPE[c.type] || c.type; },
    /* 입금 확인을 기다리는 무통장 신청(주문이 걸린 것) → {주문번호: 신청} */
    waitMap: function (me) { var m = {}; PW.db.depositReqs.forEach(function (r) { if (r.memberId === me.id && r.state === 'WAIT') (r.orderIds || []).forEach(function (id) { m[id] = r; }); }); return m; },
    photosOf: function (o, it) {
      var list = (it.photos || []).slice();
      PW.db.packages.forEach(function (p) { if (p.orderId === o.id && it.tracking && PW.norm(p.tracking) === PW.norm(it.tracking)) list = list.concat(p.photos || []); });
      return list;
    },
    allPhotos: function (o) { var l = (o.photos || []).slice(); o.items.forEach(function (it) { l = l.concat(MY.photosOf(o, it)); }); return l; },

    /* 제목 + 단추 3개 + 요약 띠 */
    head: function (sel, title) {
      var box = $(sel); if (!box) return;
      function draw() {
        var me = PW.me(); if (!me) return;
        var cp = PW.myCoupons ? PW.myCoupons(me.id, true).length : 0, w = unpaid(me);
        box.innerHTML = '<div class="my-title"><h1>' + E(title) + '</h1></div>' +
          '<div class="my-3"><a href="address.html"><span>나의 </span>배송대행지</a><a href="rates.html"><span>나의 </span>배송 요율표</a><a href="addrbook.html"><span>나의 </span>주소록</a></div>' +
          '<div class="stats my-band">' +
          '<div class="stat"><span>' + E(me.name) + '</span><b class="is-grade">' + E(PW.gradeName ? PW.gradeName(me.grade) : '') + '</b></div>' +
          '<div class="stat"><span>나의 사서함</span><b>' + E(me.box) + '</b></div>' +
          '<div class="stat"><a href="deposit.html"' + (+me.point ? ' title="포인트 ' + Math.round(me.point).toLocaleString('ko-KR') + 'P"' : '') + '><span>예치금(₩)' + (+me.point ? ' · 포인트 ' + Math.round(me.point).toLocaleString('ko-KR') + 'P' : '') + '</span><b>' + Math.round(me.balance || 0).toLocaleString('ko-KR') + '</b></a></div>' +
          '<div class="stat"><a href="coupon.html"><span>쿠폰</span><b>' + cp + '</b></a></div>' +
          '<div class="stat"><a href="pay.html"><span>미결제</span><b>' + w + '</b></a></div></div>';
      }
      draw(); PW.on(draw);
    },

    /* 비용 상세 팝업 */
    chargeRows: function (o, c) {
      var rows = [];
      if (c.calc) {
        rows.push(['배송비용', UI.won(c.calc.ship)]);
        rows.push(['적용 무게', E(c.calc.applyW + ' ' + c.calc.unit)]);
        (o.boxes || []).forEach(function (b, i) {
          rows.push(['#' + (i + 1) + ' Box', '부피 : ' + fix2(b.l) + ' + ' + fix2(b.wd) + ' + ' + fix2(b.h) + ' = ' + fix2((+b.l || 0) + (+b.wd || 0) + (+b.h || 0)) + ' cm · 중량 ' + E(b.w) + ' kg']);
        });
      }
      (c.lines || []).forEach(function (l) { rows.push([E(l.name) + (l.qty > 1 ? ' × ' + E(l.qty) : ''), UI.won(l.amount)]); });
      var gross = PW.grossOf(c);
      if (!rows.length) rows.push([E(MY.chargeName(c)), UI.won(gross)]);
      if (c.discount) rows.push(['쿠폰 할인', '-' + UI.won(c.discount)]);
      if (c.pointUsed > 0) rows.push(['포인트 사용', '-' + Math.round(c.pointUsed).toLocaleString('ko-KR') + 'P']);   // 7차: 결제에 쓴 포인트(PW.usePoint)
      if (c.memo) rows.push(['메모', E(c.memo)]);
      return rows;
    },
    chargeDetail: function (o, c) {
      var rows = MY.chargeRows(o, c);
      return UI.modal('비용 상세', '<p class="pop-h">' + E(MY.chargeName(c)) + ' · 주문번호 : ' + E(o.id) + '</p><table class="pop-tbl"><tbody>' +
        rows.map(function (r) { return '<tr><th>' + r[0] + '</th><td class="num">' + r[1] + '</td></tr>'; }).join('') +
        '<tr class="is-total"><th>총 결제비용</th><td class="num">' + UI.won(c.amount) + '</td></tr></tbody></table>' +
        '<div class="actions" style="margin-top:14px;justify-content:center"><button type="button" class="btn btn--sm btn--ink" data-close>닫기</button></div>');
    },

    /* 7차: 포장정보(박스별 상품·수량·치수·CBM·파렛트) — 센터가 포장을 저장했거나 배송비를 잰 박스가 있을 때만 */
    hasPack: function (o) { return !!(o && PW.packOf && PW.packingRows && o.type !== 'stock' && ((o.packing && (o.packing.boxes || []).length) || (o.boxes || []).length)); },
    packDown: function (o) {
      if (!MY.hasPack(o)) { UI.toast('센터에서 포장을 마친 뒤 내려받을 수 있습니다'); return; }
      if (!window.XL) { UI.toast('엑셀 도구를 불러오지 못했습니다. 새로고침해 주십시오'); return; }
      var rows = PW.packingRows([o.id]), d = PW.today().replace(/-/g, '');
      XL.download('PackingList_' + o.id + '_' + d + '.xlsx', rows, '포장명세');
      UI.toast('포장정보 엑셀을 내려받았습니다 (' + (rows.length - 1) + '줄)');
    },
    packHtml: function (o) {
      var pk = PW.packOf(o), sum = PW.packSum ? PW.packSum(pk) : null, f3 = function (n) { return Math.round((+n || 0) * 1000) / 1000; };
      var palOf = function (no) { return (pk.pallets || []).filter(function (p) { return (p.boxes || []).indexOf(+no) >= 0; })[0]; };
      return '<p class="pop-cap">박스 <b>' + pk.boxes.length + '</b>개' + ((pk.pallets || []).length ? ' · 파렛트 <b>' + pk.pallets.length + '</b>개' : '') + (sum ? ' · 총 ' + f3(sum.cbm) + ' CBM · ' + (Math.round(sum.w * 100) / 100) + ' kg' : '') + (pk.at ? ' <small style="color:var(--mute)">(' + E(String(pk.at).slice(0, 16)) + ' 포장)</small>' : '') + '</p>' +
        '<div class="pop-scroll"><table class="pop-tbl"><thead><tr><th>박스번호</th><th>담은 상품 · 수량</th><th>부피(cm)</th><th>CBM</th><th>중량</th>' + ((pk.pallets || []).length ? '<th>파렛트</th>' : '') + '</tr></thead><tbody>' +
        pk.boxes.map(function (b) {
          var p = palOf(b.no), items = (b.items || []).map(function (x) { var it = o.items[x.idx] || {}; return E(itemName(it)) + ([it.color, it.size].filter(Boolean).length ? ' <small>(' + E([it.color, it.size].filter(Boolean).join(' / ')) + ')</small>' : '') + ' × <b>' + E(x.qty) + '</b>'; });
          return '<tr><td><b>' + E(PW.boxMark(o, b.no)) + '</b></td><td>' + (items.length ? items.join('<br>') : '<span style="color:var(--mute)">담은 상품 기록 없음</span>') + '</td><td>' + E((+b.l || 0) + '×' + (+b.wd || 0) + '×' + (+b.h || 0)) + '</td><td class="num">' + f3(PW.cbm(b)) + '</td><td class="num">' + E(+b.w || 0) + ' kg</td>' +
            ((pk.pallets || []).length ? '<td>' + (p ? E(PW.palletMark(o, p.no)) : '-') + '</td>' : '') + '</tr>';
        }).join('') + '</tbody></table></div>';
    },
    packModal: function (o) {
      var m = UI.modal('포장정보', '<p class="pop-h">주문번호 : ' + E(o.id) + '</p>' + MY.packHtml(o) + '<div class="actions" style="margin-top:14px;justify-content:center"><button type="button" class="btn btn--sm" data-packdl>포장정보 다운</button><button type="button" class="btn btn--sm btn--ink" data-close>닫기</button></div>');
      m.querySelector('[data-packdl]').addEventListener('click', function () { MY.packDown(o); });
      return m;
    },

    /* 실사보기 */
    photos: function (o) {
      var r = o.receiver || {}, n = 0;
      var cell = function (l) { n += l.length; return l.length ? '<div class="pop-photos">' + l.map(function (u) { return '<a class="pw-zoom" href="' + E(u) + '"><img src="' + E(u) + '" alt="실사 사진" loading="lazy"></a>'; }).join('') + '</div>' : '<span class="pop-none">실사 사진이 없습니다</span>'; };
      var rows = o.items.map(function (it) {
        var im = PW.safeUrl ? PW.safeUrl(it.img, 'img') : it.img;
        return '<tr><th class="pop-item"><b>' + E(itemName(it)) + '</b><span>' + E(it.tracking || '') + '</span><span>' + E([it.size, it.color].filter(Boolean).join(' / ')) + '</span>' + (im ? '<img src="' + E(im) + '" alt="">' : '') + '</th><td>' + cell(MY.photosOf(o, it)) + '</td></tr>';
      }).join('');
      if ((o.photos || []).length) rows += '<tr><th class="pop-item"><b>주문 전체</b><span>포장 · 출고 사진</span></th><td>' + cell(o.photos) + '</td></tr>';
      return UI.modal('상품 실사촬영 목록', '<p class="pop-cap">주문번호 : <b>' + E(o.id) + '</b> · 수취인 : <b>' + E(r.nameKo || '') + '</b> · 사진 ' + n + '장</p>' +
        '<div class="pop-scroll"><table class="pop-tbl pop-shots"><thead><tr><th>품목명 · 트래킹번호 · 사이즈/색상</th><th>실사사진</th></tr></thead><tbody>' + rows + '</tbody></table></div>');
    },

    /* 묶음배송 팝업: 접수신청·입고처리중인 내 주문끼리만(공용 PW.MERGE_STATES — 아름 실측: 입고완료 뒤에는 묶음 불가). 같은 센터·운송방식·받을 곳, 비용 청구 전 */
    canBundle: function (o) { return (PW.MERGE_STATES || ['REQ', 'IN_PROG']).indexOf(o.status) >= 0 && !(o.charges || []).length && o.type !== 'stock' && o.type !== 'return'; },
    bundle: function (o) {
      var me = PW.me();
      function line(x) { return sumQty(x) + ' 개 / ¥' + fix2(sumYuan(x)) + ' ($' + fix2(usd(sumYuan(x))) + ')'; }
      var list = PW.myOrders(me.id).filter(function (x) { return x.id !== o.id && MY.canBundle(x) && x.centerId === o.centerId && x.methodId === o.methodId && MY.destType(x) === MY.destType(o); });
      var req = o.mergeReq;
      var html = '<p class="pop-h">현재 주문정보</p><div class="pop-scroll"><table class="pop-tbl"><thead><tr><th>주문번호</th><th>수취인</th><th>센터/운송방식</th><th>총수량/가격</th><th>트래킹수/입고수</th><th>신청일자</th></tr></thead><tbody><tr>' +
        '<td>' + E(o.id) + '</td><td>' + E((o.receiver || {}).nameKo) + '</td><td>' + E(centerName(o)) + ' / ' + E(methodName(o)) + '</td><td>' + line(o) + '</td><td>' + trkCount(o) + ' 개 / ' + PW.arrived(o) + ' 개</td><td>' + E(o.created.slice(0, 10)) + '</td></tr></tbody></table></div>';
      if (req) {
        html += '<div class="note" style="margin-top:14px"><i class="ph ph-info" aria-hidden="true"></i><span>묶음 신청 중입니다 (' + E((req.ids || []).join(', ')) + '). 센터에서 확인한 뒤 한 건으로 합칩니다.</span></div>' +
          '<div class="actions" style="margin-top:14px;justify-content:center"><button type="button" class="btn btn--sm btn--danger" id="bdCancel">묶음 취소</button><button type="button" class="btn btn--sm btn--ink" data-close>닫기</button></div>';
      } else {
        html += '<p class="pop-h">주문목록</p>' + (list.length
          ? '<div class="pop-scroll"><table class="pop-tbl"><thead><tr><th></th><th>주문번호</th><th>주문상태 (입고상태)</th><th>총수량/가격</th><th>트래킹수/입고수</th></tr></thead><tbody>' + list.map(function (x) {
            return '<tr><td><input type="checkbox" data-bd="' + E(x.id) + '" aria-label="' + E(x.id) + ' 고르기"></td><td>' + E(x.id) + '</td><td>' + E(MY.stLabel(x.status, x)) + ' (' + E(MY.wareState(x)) + ')</td><td>' + line(x) + '</td><td>' + trkCount(x) + ' / ' + PW.arrived(x) + '</td></tr>';
          }).join('') + '</tbody></table></div>'
          : '<div class="empty" style="padding:20px"><b>묶을 수 있는 주문이 없습니다</b>접수신청·입고처리중이고 같은 센터·운송방식·받을 곳인 주문끼리만 묶을 수 있습니다.</div>') +
          '<div class="actions" style="margin-top:14px;justify-content:center">' + (list.length ? '<button type="button" class="btn btn--sm" id="bdGo">묶음</button>' : '') + '<button type="button" class="btn btn--sm btn--ink" data-close>닫기</button></div>';
      }
      var m = UI.modal('묶음배송', html);
      var go = $('#bdGo', m), cc = $('#bdCancel', m);
      if (go) go.addEventListener('click', function () {
        var ids = [o.id].concat($$('[data-bd]:checked', m).map(function (c) { return c.dataset.bd; }));
        if (ids.length < 2) { UI.toast('주문번호를 선택하십시오.'); return; }
        var r = PW.requestMerge(ids, me.id);
        if (!r.ok) { UI.toast(r.why || '묶음을 신청하지 못했습니다'); return; }   // 공용 규칙이 알려 준 까닭 그대로
        m.close(); UI.toast('묶음을 신청했습니다 (' + ids.join(', ') + ')');
      });
      if (cc) cc.addEventListener('click', function () { PW.cancelMerge([o.id]); m.close(); UI.toast('묶음 신청을 취소했습니다'); });
      return m;
    }
  };
})();
