/* 7차 d2_web — 고객 재고 엑셀 대량등록 (재고 관리 > 「엑셀 대량등록」 탭, stock.html#bulk)
   공용(shared/store.work.js): 양식 머리글 PW.STOCK_XLS_HEAD(14칸) · 검사 PW.stockBulkCheck(rows) · 등록 PW.stockBulkRegister(rows, actor)
   고객 화면에서는 「사서함번호」 칸을 늘 로그인 회원 것으로 바꿔 넘긴다(남의 사서함으로 등록 못 함). 같은 센터·묶음번호 줄은 재고 신청 한 건.
   엑셀 읽기·쓰기: web/js/xlsx-lite.js (XL.read / XL.download) */
(function () {
  'use strict';
  var me = PW.me(); if (!me) return;
  var box = document.getElementById('pane_bulk'); if (!box || !PW.stockBulkCheck) return;
  var E = UI.esc, $ = UI.$, rows = [], fileName = '';
  var S = PW.db.settings;
  var css = '.sx-steps{margin:0 0 12px 18px;font-size:13.5px;display:grid;gap:3px}.sx-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center}' +
    '.sx-paste{width:100%;min-height:110px;font:inherit;font-size:13px;padding:8px 10px;border:1px solid color-mix(in srgb,var(--ink) 24%,#fff);border-radius:3px;margin-top:8px}' +
    '.sx-tbl{width:100%;border-collapse:collapse;font-size:13px;margin-top:10px}.sx-tbl th,.sx-tbl td{border:1px solid color-mix(in srgb,var(--ink) 14%,#fff);padding:6px 8px;text-align:left;vertical-align:top}.sx-tbl th{background:color-mix(in srgb,var(--ink) 4%,#fff);white-space:nowrap}' +
    '.sx-tbl tr.is-bad td{background:#FDECEC}.sx-tbl td.why{color:#C62828;font-weight:700}.sx-tbl td.ok{color:#2E7D32;font-weight:700}.sx-scroll{overflow-x:auto}.sx-sum{margin:12px 0 0;font-size:14px;font-weight:700}' +
    '.sx-agree{display:flex;gap:6px;align-items:center;font-size:13.5px;margin-top:10px}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  function centersTxt() { return S.centers.filter(function (c) { return c.use !== false; }).map(function (c) { return c.name.replace(/\s*센터$/, ''); }).join(' · '); }
  function mine(r) { r = (r || []).slice(0, PW.STOCK_XLS_HEAD.length); while (r.length < PW.STOCK_XLS_HEAD.length) r.push(''); r[0] = me.box; return r; }
  function bodyRows(all) {
    /* 머리글 줄(첫 칸이 「사서함번호」)과 빈 줄은 뺀다 */
    return (all || []).filter(function (r) { return r && r.some(function (v) { return String(v == null ? '' : v).trim(); }); }).filter(function (r) { return String(r[0] || '').trim() !== PW.STOCK_XLS_HEAD[0]; }).map(mine);
  }
  function draw() {
    var chk = rows.length ? PW.stockBulkCheck(rows) : null;
    box.innerHTML = '<section class="panel"><h2 class="panel__title">재고 엑셀 대량등록</h2>' +
      '<ol class="sx-steps"><li>[엑셀 양식 내려받기]로 받은 파일에 한 줄에 상품 하나씩 적습니다. 첫 칸 사서함번호는 자동으로 ' + E(me.box) + ' 로 들어갑니다.</li>' +
      '<li>센터는 ' + E(centersTxt()) + ' 가운데 하나(비우면 첫 센터), 통관품목은 품목 이름 또는 HS CODE 로 적습니다.</li>' +
      '<li>같은 센터·같은 「묶음번호」 줄은 재고 신청 한 건으로 묶입니다. 묶음번호를 비우면 센터별로 한 건입니다.</li>' +
      '<li>[엑셀 올리기] 또는 엑셀에서 복사해 아래 칸에 붙여넣은 뒤 [상품정보 확인]을 누르고, 빨간 줄이 없으면 [재고신청]을 누릅니다.</li></ol>' +
      '<div class="sx-bar"><button type="button" class="btn btn--sm btn--line" id="sxTpl"><i class="ph ph-download-simple" aria-hidden="true"></i> 엑셀 양식 내려받기</button>' +
      '<button type="button" class="btn btn--sm btn--line" id="sxItems"><i class="ph ph-list-bullets" aria-hidden="true"></i> 통관품목 목록 내려받기</button>' +
      '<label class="btn btn--sm btn--ink" for="sxFile" style="cursor:pointer"><i class="ph ph-upload-simple" aria-hidden="true"></i> 엑셀 올리기</label><input type="file" id="sxFile" accept=".xlsx" hidden>' +
      (fileName ? '<small>올린 파일 : ' + E(fileName) + '</small>' : '') + '</div>' +
      '<textarea class="sx-paste" id="sxPaste" placeholder="엑셀에서 머리글 없이 줄을 복사해 붙여넣어도 됩니다 (칸 순서: ' + E(PW.STOCK_XLS_HEAD.join(' · ')) + ')" aria-label="엑셀 붙여넣기"></textarea>' +
      '<div class="sx-bar" style="margin-top:8px"><button type="button" class="btn btn--sm" id="sxCheck">상품정보 확인</button>' + (rows.length ? '<button type="button" class="btn btn--sm btn--line" id="sxClear">비우기</button>' : '') + '</div>' +
      (chk ? '<p class="sx-sum" id="sxSum">' + chk.lines.length + '줄 · 재고 신청 ' + chk.groups + '건' + (chk.bad ? ' · <span style="color:#C62828">고칠 줄 ' + chk.bad + '개</span>' : ' · 모두 정상') + '</p>' +
        '<div class="sx-scroll"><table class="sx-tbl"><thead><tr><th>줄</th><th>센터</th><th>상품명</th><th>수량</th><th>단가(¥)</th><th>트래킹번호</th><th>통관품목</th><th>묶음번호</th><th>확인</th></tr></thead><tbody>' +
        chk.lines.map(function (l, i) { var r = rows[i] || [];
          return '<tr class="' + (l.ok ? '' : 'is-bad') + '"><td>' + l.row + '</td><td>' + E(l.center || '') + '</td><td>' + E(l.item.name || '') + '</td><td>' + E(l.item.qty) + '</td><td>' + E(l.item.price) + '</td><td>' + E(l.item.tracking || '') + '</td><td>' + E(l.item.category ? l.item.category + ' (' + l.item.hs + ')' : (r[11] || '')) + '</td><td>' + E(r[12] || '') + '</td>' +
            (l.ok ? '<td class="ok">정상</td>' : '<td class="why">' + E(l.why) + '</td>') + '</tr>'; }).join('') + '</tbody></table></div>' +
        '<label class="sx-agree"><input type="checkbox" id="sxAgree"> 재고신청 주의사항(보관 기간·검수 기준)을 확인했습니다.</label>' +
        '<div class="actions" style="justify-content:center;margin-top:12px"><button type="button" class="btn" id="sxGo"' + (chk.ok ? '' : ' disabled title="빨간 줄을 고친 뒤 다시 확인해 주십시오"') + '>재고신청 (' + chk.groups + '건)</button></div>' : '') +
      '</section>';
  }
  function parsePaste(t) { return String(t || '').split(/\r?\n/).map(function (l) { return l.split('\t'); }); }
  box.addEventListener('click', function (e) {
    var t = e.target;
    if (t.closest('#sxItems')) {   // 통관품목 칸에 적을 이름·HS CODE 목록(쓰는 품목만)
      if (!window.XL) { UI.toast('엑셀 도구를 불러오지 못했습니다. 새로고침해 주십시오'); return; }
      var il = (S.customsItems || []).filter(function (x) { return x.use !== false; });
      XL.download('통관품목_목록.xlsx', [['분류', '품목 이름', '영문', 'HS CODE', '목록통관', '항공 불가']].concat(il.map(function (x) { return [x.cat || '', x.name || '', x.nameEn || '', x.hs || '', x.listOk ? '가능' : '', x.airBan ? '불가' : '']; })), '통관품목');
      UI.toast('통관품목 ' + il.length + '개를 내려받았습니다');
      return;
    }
    if (t.closest('#sxTpl')) {
      if (!window.XL) { UI.toast('엑셀 도구를 불러오지 못했습니다. 새로고침해 주십시오'); return; }
      var c0 = S.centers.filter(function (c) { return c.use !== false; })[0], ci = (S.customsItems || []).filter(function (x) { return x.use !== false && x.listOk; })[0];
      XL.download('재고대량등록_양식.xlsx', [PW.STOCK_XLS_HEAD.slice(), [me.box, c0 ? c0.name.replace(/\s*센터$/, '') : '', '예시 머그컵', 'sample mug', '', 10, 3.5, 'YT0000000000', '', 'white', 'M', ci ? ci.name : '', 'A', '박스 개봉 없이 보관']], '신청');
      UI.toast('양식을 내려받았습니다. 둘째 줄(예시)은 지우고 적어 주십시오');
    } else if (t.closest('#sxCheck')) {
      var txt = $('#sxPaste').value;
      if (txt.trim()) { rows = bodyRows(parsePaste(txt)); fileName = ''; }
      if (!rows.length) { UI.toast('등록할 줄이 없습니다. 엑셀을 올리거나 붙여넣어 주십시오'); return; }
      draw(); var bad = PW.stockBulkCheck(rows).bad; UI.toast(bad ? bad + '줄에 고칠 것이 있습니다' : '모든 줄이 정상입니다. 재고신청을 눌러 주십시오');
    } else if (t.closest('#sxClear')) { rows = []; fileName = ''; draw(); }
    else if (t.closest('#sxGo')) {
      if (!$('#sxAgree').checked) { UI.toast('[재고신청 주의사항] 내용을 모두 확인하셔야 합니다.'); $('#sxAgree').focus(); return; }
      var chk = PW.stockBulkCheck(rows); if (!chk.ok) { UI.toast(chk.why); draw(); return; }
      if (!window.confirm('재고신청서를 작성하시겠습니까? (' + chk.groups + '건 · ' + chk.lines.length + '줄)')) return;
      var r = PW.stockBulkRegister(rows, '회원');
      if (!r.ok) { UI.toast(r.why || '등록하지 못했습니다'); draw(); return; }
      rows = []; fileName = ''; draw();
      UI.toast('재고 신청 ' + r.count + '건(' + r.lines + '줄)을 등록했습니다: ' + r.made.map(function (x) { return x.stockNo || x.id; }).join(', '));
      location.hash = '#list';
    }
  });
  box.addEventListener('change', function (e) {
    var t = e.target; if (t.id !== 'sxFile' || !t.files[0]) return;
    var f = t.files[0]; t.value = '';
    if (!/\.xlsx$/i.test(f.name)) { UI.toast('엑셀(.xlsx) 파일만 올릴 수 있습니다'); return; }
    if (!window.XL) { UI.toast('엑셀 도구를 불러오지 못했습니다. 새로고침해 주십시오'); return; }
    f.arrayBuffer().then(XL.read).then(function (all) {
      rows = bodyRows(all); fileName = f.name; draw();
      if (!rows.length) { UI.toast('파일에 등록할 줄이 없습니다'); return; }
      var bad = PW.stockBulkCheck(rows).bad; UI.toast(rows.length + '줄을 읽었습니다' + (bad ? ' · 고칠 줄 ' + bad + '개' : ' · 모두 정상'));
    }).catch(function (err) { UI.toast((err && err.message) || '엑셀을 읽지 못했습니다'); });
  });
  draw();
})();
