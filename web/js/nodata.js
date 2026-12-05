/* 노데이터: 목록(송장 뒤 4자리만) · 송장 전체로 찾기 · 내 화물입니다 신청 */
(function () {
  'use strict';
  var me0 = PW.me(); if (!me0) return;
  UI.$('#side').innerHTML = UI.side();

  function mask(t) { t = String(t || ''); return t.length <= 4 ? t : '*'.repeat(t.length - 4) + t.slice(-4); }
  function cname(id) { var c = PW.center(id); return c ? c.name : ''; }
  function card(n, extra) {
    var ph = (n.photos || []).filter(Boolean);
    return '<tr><td data-th="송장번호" class="mono">' + (ph.length ? '<button type="button" class="nd-ph" data-photo="' + UI.esc(n.id) + '" aria-label="실사 사진 ' + ph.length + '장 보기"><img src="' + UI.esc(ph[0]) + '" alt="" loading="lazy"></button> ' : '') + UI.esc(mask(n.tracking)) + '</td><td data-th="택배사">' + UI.esc(n.carrier || '-') + '</td>' +
      '<td data-th="도착 센터">' + UI.esc(cname(n.centerId)) + '</td><td data-th="입고일시">' + UI.esc(n.at || '') + '</td><td data-th="상태">' + extra + '</td></tr>';
  }
  function table(rows) {
    return '<div class="table-wrap"><table class="table table--cards"><thead><tr><th>송장번호</th><th>택배사</th><th>도착 센터</th><th>입고일시</th><th>상태</th></tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  }
  function mineChip(n) {
    var link = n.orderId ? ' <a href="order.html?id=' + encodeURIComponent(n.orderId) + '">' + UI.esc(n.orderId) + '</a>' : '';
    if (n.state === 'MATCHED') return n.finalAt ? '<span class="chip chip--done">최종 완료</span>' + link : '<span class="chip chip--done">신청서에 연결됨 (매칭 완료)</span>' + link;
    if (n.memberId && (n.unmatchedAt || n.unmatched)) return '<span class="chip chip--wait">연결이 풀렸습니다. 신청서의 송장번호를 확인해 주십시오</span>';
    if (n.memberId) return '<span class="chip chip--go">내 화물로 지정됨</span> <a href="apply.html?trk=' + encodeURIComponent(n.tracking || '') + '">이 송장으로 배송대행 신청</a>';
    return '<span class="chip chip--go">관리자 확인 중</span>';
  }
  function render() {
    var all = PW.db.nodata;
    var mine = all.filter(function (n) { return n.memberId === me0.id && n.state !== 'DISCARD'; });
    var claimedByMe = all.filter(function (n) { return n.state === 'OPEN' && !n.memberId && n.claim && n.claim.memberId === me0.id; });
    var mineAll = mine.concat(claimedByMe);
    var open = all.filter(function (n) { return n.state === 'OPEN' && !n.memberId && !(n.claim && n.claim.memberId === me0.id); });
    /* 검색(아름): 상태 · 노데이타 전체/본인 사서함만 · 기간 · 트래킹번호(일부만 적어도 됨 — 번호는 뒤 4자리만 보임) */
    var F = { st: val('#ndSt'), who: val('#ndWho'), from: val('#ndFrom'), to: val('#ndTo'), q: PW.norm(val('#ndQ')) };
    function hit(n) { var d = String(n.at || '').slice(0, 10); return (!F.from || d >= F.from) && (!F.to || d <= F.to) && (!F.q || PW.norm(n.tracking).indexOf(F.q) >= 0); }
    mineAll = mineAll.filter(hit).filter(function (n) { return !F.st || (F.st === 'OPEN' ? n.state !== 'MATCHED' : n.state === 'MATCHED'); });
    open = F.who === 'mine' || F.st === 'MATCHED' ? [] : open.filter(hit);

    UI.$('#mineBox').hidden = !mineAll.length;
    UI.$('#mine').innerHTML = mineAll.length ? table(mineAll.map(function (n) { return card(n, n.claim && !n.memberId ? '<span class="chip chip--go">내 화물 신청함, 확인 중</span>' + (n.claim.orderId ? ' <small>' + UI.esc(n.claim.orderId) + '</small>' : '') : mineChip(n)); })) : '';
    UI.$('#openCount').textContent = open.length ? open.length + '건' : '';
    UI.$('#open').innerHTML = !open.length
      ? '<div class="empty"><b>노데이터 화물이 없습니다</b>송장번호가 맞지 않는 화물이 센터에 도착하면 이곳에 나타납니다.</div>'
      : table(open.map(function (n) { return card(n, n.claim ? '<span class="chip chip--mute">다른 신청 확인 중</span>' : '<span class="chip chip--wait">주인 찾는 중</span>'); }));
  }

  function val(q) { var e = UI.$(q); return e ? e.value : ''; }
  function myOrders() { return PW.myOrders(me0.id).filter(function (o) { return o.type !== 'stock' && ['TEMP', 'REQ', 'IN_PROG', 'NOT_ARRIVED', 'ERR_IN', 'IN_DONE'].indexOf(o.status) >= 0; }); }
  function find() {
    var inp = UI.$('#trk'), v = PW.norm(inp.value), box = UI.$('#result');
    box.innerHTML = '';
    if (v.length < 5) { UI.fieldError(inp, '송장번호 전체를 적어 주십시오'); return; }
    UI.fieldError(inp, '');
    var hit = PW.api && PW.api.nodataFind ? PW.api.nodataFind(v) : PW.db.nodata.filter(function (n) { return n.state === 'OPEN' && !n.memberId && PW.norm(n.tracking) === v; })[0];   // 서버 모드: 목록의 송장은 끝 4자리라 전체 번호 비교는 서버가
    if (!hit) {
      box.innerHTML = '<div class="note note--warn" style="margin-top:16px"><i class="ph ph-warning" aria-hidden="true"></i><span>입력하신 송장번호와 같은 화물을 찾지 못했습니다. 숫자와 영문을 다시 확인해 주십시오. 신청서에 이미 적은 송장이라면 별도로 처리하지 않아도 됩니다.</span></div>';
      return;
    }
    var c = hit.claim;
    if (c && c.memberId === me0.id) { box.innerHTML = '<div class="found"><b>이미 신청하셨습니다.</b> 관리자가 확인 뒤 신청서에 연결합니다.</div>'; return; }
    if (c) { box.innerHTML = '<div class="note note--warn" style="margin-top:16px"><span>이 화물은 다른 신청이 먼저 접수되어 관리자가 확인 중입니다. 고객센터로 문의해 주십시오.</span></div>'; return; }
    box.innerHTML = '<div class="found"><div class="dl"><dt>송장번호</dt><dd class="mono">' + UI.esc(hit.tracking) + '</dd><dt>택배사</dt><dd>' + UI.esc(hit.carrier || '-') + '</dd><dt>도착</dt><dd>' + UI.esc(cname(hit.centerId)) + ' · ' + UI.esc(hit.at) + '</dd></div>' +
      '<div class="f" style="margin-top:12px;max-width:360px"><label for="claimOrder">연결할 주문 (선택)</label><select id="claimOrder"><option value="">모르겠음 (관리자가 확인)</option>' + myOrders().map(function (o) { return '<option value="' + UI.esc(o.id) + '">' + UI.esc(o.id + ' ' + UI.stName(o.status, o) + ' · 상품 ' + o.items.length + '개') + '</option>'; }).join('') + '</select></div>' +
      '<div class="actions"><button type="button" class="btn" id="claim" data-id="' + UI.esc(hit.id) + '">내 화물입니다</button></div>' +
      '<p style="margin-top:10px;font-size:14px;color:var(--mute)">신청하면 관리자가 확인 뒤 신청서에 연결합니다. 아직 신청서가 없으면 <a href="apply.html?trk=' + encodeURIComponent(hit.tracking) + '"><b>이 송장으로 배송대행 신청</b></a>을 먼저 해 주십시오.</p></div>';
  }
  if (UI.$('#ndFm')) { UI.$('#ndFm').addEventListener('submit', function (e) { e.preventDefault(); render(); }); UI.$('#ndFm').addEventListener('reset', function () { setTimeout(render, 0); }); }
  UI.$('#find').addEventListener('click', find);
  UI.$('#trk').addEventListener('keydown', function (e) { if (e.key === 'Enter') find(); });
  UI.$('#result').addEventListener('click', function (e) {
    var b = e.target.closest('#claim'); if (!b) return;
    var n = PW.db.nodata.filter(function (x) { return x.id === b.dataset.id; })[0];
    if (!n || n.claim) return;
    var sel = UI.$('#claimOrder'); n.claim = { memberId: me0.id, orderId: sel && sel.value ? sel.value : '', at: PW.now() };
    PW.save();
    UI.$('#result').innerHTML = '<div class="found"><b>내 화물로 신청했습니다.</b> 관리자가 확인 뒤 신청서에 연결합니다.</div>';
    UI.$('#trk').value = '';
  });
  /* 실사 팝업: 사진 썸네일을 누르면 그 화물 사진을 크게(아름: 카드를 누르면 실사 팝업) */
  var st = document.createElement('style'); st.textContent = '.nd-ph{padding:0;border:1px solid color-mix(in srgb,var(--ink) 16%,#fff);border-radius:4px;background:#fff;vertical-align:middle;cursor:zoom-in;line-height:0}.nd-ph img{width:44px;height:44px;object-fit:cover;border-radius:3px;display:block}.nd-photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}.nd-photos img{width:100%;display:block;border-radius:4px}'; document.head.appendChild(st);
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-photo]'); if (!b) return;
    var n = PW.db.nodata.filter(function (x) { return x.id === b.dataset.photo; })[0]; if (!n) return;
    UI.modal('실사 사진 · ' + mask(n.tracking), '<div class="nd-photos">' + (n.photos || []).map(function (s) { return '<img src="' + UI.esc(s) + '" alt="실사 사진">'; }).join('') + '</div><div class="actions" style="justify-content:center;margin-top:14px"><button type="button" class="btn btn--sm btn--ink" data-close>닫기</button></div>');
  });
  PW.on(render); render();
})();
