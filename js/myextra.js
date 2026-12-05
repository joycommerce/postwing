/* 7차 d2_web — 고객 화면: 운송장 발송자 관리 · 자주 쓰는 통관품목(HS) 관리
   공용 함수(shared/store.work.js): PW.senders / saveSender / setSenderAlways / delSender · PW.favHs / addFavHs / delFavHs
   쓰는 곳: 회원정보 수정(#myx 자리에 두 칸을 그림) · 신청서(orderform.js 가 MYX.senderModal / MYX.favModal 을 팝업으로 엶)
   MYX.senderModal(onChange) · MYX.favModal(onChange) · MYX.panel('#myx') */
(function () {
  'use strict';
  if (!window.PW || !window.UI) return;
  var E = UI.esc, $ = UI.$, $$ = UI.$$;
  var CSS = '.myx{display:grid;grid-template-columns:minmax(0,1fr);gap:22px;margin-top:30px}.myx>section,.myx [data-box]{min-width:0}.myx h2{font-size:15px;font-weight:800;margin:0 0 4px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}' +
    '.myx p.myx-note{font-size:12.5px;color:var(--mute);margin:0 0 8px}' +
    '.myx-tbl{width:100%;border-collapse:collapse;font-size:13.5px}.myx-tbl th,.myx-tbl td{border-bottom:1px solid color-mix(in srgb,var(--ink) 12%,#fff);padding:8px 6px;text-align:left;vertical-align:middle}' +
    '.myx-tbl th{background:color-mix(in srgb,var(--ink) 4%,#fff);font-weight:700;white-space:nowrap}.myx-tbl td.c{text-align:center;white-space:nowrap}.myx-tbl td{overflow-wrap:anywhere}' +
    '.myx-badge{display:inline-block;background:#E4F4DA;color:#2E7D32;font-weight:700;font-size:12px;padding:1px 8px;border-radius:3px}' +
    '.myx-form{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:10px;align-items:end}.myx-form .f{display:grid;gap:4px;min-width:0}.myx-form .f.w2{grid-column:span 2}.myx-form .f.w4{grid-column:1/-1}' +
    '.myx-form label{font-size:12.5px;font-weight:700}.myx-form input,.myx-form select{font:inherit;font-size:13.5px;padding:6px 9px;border:1px solid color-mix(in srgb,var(--ink) 24%,#fff);border-radius:3px;min-height:34px;min-width:0;width:100%;background:#fff}' +
    '.myx-act{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;margin-top:8px}.myx-empty{padding:16px 6px;color:var(--mute);font-size:13.5px}' +
    '.myx-scroll{overflow-x:auto}' +
    '@media (max-width:640px){.myx-form{grid-template-columns:minmax(0,1fr)}.myx-form .f.w2{grid-column:auto}.myx-tbl .hide-s{display:none}}';
  var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

  function me() { return PW.me(); }
  function cItems() { return ((PW.db.settings || {}).customsItems || []).filter(function (c) { return c.use !== false; }); }
  function cName(c) { return '[' + (c.listOk ? '목록통관' : '일반통관') + '] ' + c.cat + '> ' + c.name; }

  /* ---------- 운송장 발송자 ---------- */
  function senderHtml(edit) {
    var list = PW.senders ? PW.senders(me().id) : [], e = edit || {};
    return '<p class="myx-note">운송장(라벨)의 「보내는 분」을 센터 대신 내 상호·주소로 찍습니다. 10개까지 등록, 「상시 적용」 하나는 신청서에서 고르지 않아도 늘 쓰입니다.</p>' +
      '<div class="myx-scroll"><table class="myx-tbl"><thead><tr><th>이름(상호)</th><th>연락처</th><th class="hide-s">우편번호</th><th>주소</th><th class="c">상시 적용</th><th class="c">관리</th></tr></thead><tbody>' +
      (list.length ? list.map(function (s) {
        return '<tr data-sid="' + E(s.id) + '"><td><b>' + E(s.name) + '</b></td><td>' + E(s.phone) + '</td><td class="hide-s">' + E(s.zip || '') + '</td><td>' + E(s.addr) + '</td>' +
          '<td class="c">' + (s.always ? '<span class="myx-badge">상시 적용 중</span> <button type="button" class="btn btn--xs btn--line" data-snd-off>끄기</button>' : '<button type="button" class="btn btn--xs btn--line" data-snd-always>상시 적용</button>') + '</td>' +
          '<td class="c"><button type="button" class="btn btn--xs btn--ink" data-snd-edit>수정</button> <button type="button" class="btn btn--xs btn--danger" data-snd-del>삭제</button></td></tr>';
      }).join('') : '<tr><td colspan="6" class="myx-empty">등록한 발송자가 없습니다. 아래에서 신규 등록하면 운송장에 내 상호가 찍힙니다.</td></tr>') + '</tbody></table></div>' +
      '<div class="myx-form" data-snd-form><input type="hidden" name="id" value="' + E(e.id || '') + '">' +
      '<div class="f"><label>이름(상호) <span class="req">*</span></label><input name="name" maxlength="40" value="' + E(e.name || '') + '" aria-label="발송자 이름(상호)"></div>' +
      '<div class="f"><label>연락처 <span class="req">*</span></label><input name="phone" maxlength="20" inputmode="tel" value="' + E(e.phone || '') + '" aria-label="발송자 연락처" placeholder="010-0000-0000"></div>' +
      '<div class="f"><label>우편번호</label><input name="zip" maxlength="5" inputmode="numeric" value="' + E(e.zip || '') + '" aria-label="발송자 우편번호"></div>' +
      '<div class="f"><label><input type="checkbox" name="always"' + (e.always ? ' checked' : '') + ' style="width:auto;min-height:0"> 상시 적용</label></div>' +
      '<div class="f w4"><label>주소 <span class="req">*</span></label><input name="addr" maxlength="120" value="' + E(e.addr || '') + '" aria-label="발송자 주소"></div></div>' +
      '<div class="myx-act">' + (e.id ? '<button type="button" class="btn btn--sm btn--line" data-snd-new>새로 쓰기</button>' : '') + '<button type="button" class="btn btn--sm" data-snd-save>' + (e.id ? '수정 저장' : '신규 등록') + '</button></div>';
  }
  function bindSender(box, onChange) {
    var edit = null;
    function draw() { box.innerHTML = senderHtml(edit); }
    draw();
    box.addEventListener('click', function (ev) {
      var t = ev.target, row = t.closest('[data-sid]'), sid = row ? row.dataset.sid : '', r;
      if (t.closest('[data-snd-save]')) {
        var f = $('[data-snd-form]', box), v = function (n) { return $('[name=' + n + ']', f); };
        r = PW.saveSender(me().id, { id: v('id').value || undefined, name: v('name').value, phone: v('phone').value, zip: v('zip').value, addr: v('addr').value, always: v('always').checked ? true : (v('id').value ? false : undefined) }, '회원');
        if (!r.ok) { UI.toast(r.why); return; }
        UI.toast(v('id').value ? '발송자를 수정했습니다' : '발송자를 등록했습니다'); edit = null; draw(); if (onChange) onChange(r.id);
      } else if (t.closest('[data-snd-new]')) { edit = null; draw(); }
      else if (t.closest('[data-snd-edit]')) { edit = PW.senders(me().id).filter(function (s) { return s.id === sid; })[0] || null; draw(); var n = $('[name=name]', box); if (n) n.focus(); }
      else if (t.closest('[data-snd-always]')) { r = PW.setSenderAlways(me().id, sid); UI.toast(r.ok ? '상시 적용 발송자로 정했습니다' : r.why); draw(); if (onChange) onChange(); }
      else if (t.closest('[data-snd-off]')) { r = PW.setSenderAlways(me().id, ''); UI.toast(r.ok ? '상시 적용을 껐습니다. 운송장에는 센터 기본 발송자가 찍힙니다' : r.why); draw(); if (onChange) onChange(); }
      else if (t.closest('[data-snd-del]')) {
        if (!window.confirm('삭제하시겠습니까?')) return;
        r = PW.delSender(me().id, sid); UI.toast(r.ok ? '발송자를 삭제했습니다' : r.why); if (edit && edit.id === sid) edit = null; draw(); if (onChange) onChange();
      }
    });
  }

  /* ---------- 자주 쓰는 통관품목 ---------- */
  function favHtml(kw) {
    var list = PW.favHs ? PW.favHs(me().id) : [], have = {}; list.forEach(function (f) { have[f.id] = 1; });
    var k = String(kw || '').trim().toLowerCase();
    var hits = cItems().filter(function (c) { return !have[c.id] && (!k || (c.cat + ' ' + c.name + ' ' + (c.nameEn || '') + ' ' + (c.nameCn || '') + ' ' + c.hs + ' ' + (c.no || '')).toLowerCase().indexOf(k) >= 0); });
    var noOf = function (id) { var c = cItems().filter(function (x) { return x.id === id; })[0]; return c && c.no ? c.no : ''; };
    return '<p class="myx-note">신청서 상품 칸의 「자주 쓰는 품목」에서 바로 고를 수 있습니다. ' + PW.FAV_HS_MAX + '개까지 등록할 수 있습니다. (' + list.length + ' / ' + PW.FAV_HS_MAX + ')</p>' +
      '<div class="myx-form"><div class="f"><label>품목 검색</label><input data-fav-q value="' + E(kw || '') + '" placeholder="이름 · HS CODE · 품목번호" aria-label="통관품목 검색"></div>' +
      '<div class="f w2"><label>통관품목 (' + hits.length + '건)</label><select data-fav-sel aria-label="등록할 통관품목"><option value="">= 통관품목 선택</option>' +
      hits.slice(0, 400).map(function (c) { return '<option value="' + E(c.id) + '">' + E(cName(c)) + ' · ' + E(c.hs) + '</option>'; }).join('') + '</select></div>' +
      '<div class="f"><button type="button" class="btn btn--sm" data-fav-add>자주 쓰는 품목 등록</button></div></div>' +
      '<div class="myx-scroll" style="margin-top:10px"><table class="myx-tbl"><thead><tr><th class="c"><input type="checkbox" data-fav-all aria-label="전체 선택"></th><th>품목번호</th><th>HS CODE</th><th>통관품목명</th><th class="hide-s">통관품목명[영문]</th></tr></thead><tbody>' +
      (list.length ? list.map(function (f) { return '<tr><td class="c"><input type="checkbox" data-fav-ck="' + E(f.id) + '" aria-label="' + E(f.name) + ' 고르기"></td><td>' + E(noOf(f.id)) + '</td><td>' + E(f.hs) + '</td><td>' + E(f.cat + '> ' + f.name) + (f.listOk ? '' : ' <small>(일반통관)</small>') + '</td><td class="hide-s">' + E(f.nameEn || '') + '</td></tr>'; }).join('')
        : '<tr><td colspan="5" class="myx-empty">등록한 품목이 없습니다.</td></tr>') + '</tbody></table></div>' +
      '<div class="myx-act"><button type="button" class="btn btn--sm btn--danger" data-fav-del>품목 삭제</button></div>';
  }
  function bindFav(box, onChange) {
    var kw = '';
    function draw() { box.innerHTML = favHtml(kw); }
    draw();
    box.addEventListener('input', function (ev) {
      if (ev.target.dataset.favQ == null) return;
      kw = ev.target.value; var pos = ev.target.selectionStart; draw(); var q = $('[data-fav-q]', box); q.focus(); try { q.setSelectionRange(pos, pos); } catch (e) { /* 무시 */ }
    });
    box.addEventListener('change', function (ev) { if (ev.target.dataset.favAll != null) $$('[data-fav-ck]', box).forEach(function (c) { c.checked = ev.target.checked; }); });
    box.addEventListener('click', function (ev) {
      var t = ev.target, r;
      if (t.closest('[data-fav-add]')) {
        var v = $('[data-fav-sel]', box).value;
        r = PW.addFavHs(me().id, v); if (!r.ok) { UI.toast(r.why); return; }
        UI.toast('자주 쓰는 품목에 등록했습니다'); draw(); if (onChange) onChange(v);
      } else if (t.closest('[data-fav-del]')) {
        var ids = $$('[data-fav-ck]:checked', box).map(function (c) { return c.dataset.favCk; });
        if (!ids.length) { UI.toast('삭제할 품목을 선택하십시오.'); return; }
        if (!window.confirm('삭제하시겠습니까?')) return;
        r = PW.delFavHs(me().id, ids); UI.toast(r.ok ? ids.length + '개 품목을 삭제했습니다' : r.why); draw(); if (onChange) onChange();
      }
    });
  }

  var MYX = window.MYX = {
    senderModal: function (onChange) { var m = UI.modal('운송장 발송자 관리', '<div class="myx" style="margin:0"><div data-box></div></div>'); bindSender($('[data-box]', m), onChange); return m; },
    favModal: function (onChange) { var m = UI.modal('자주 쓰는 통관품목', '<div class="myx" style="margin:0"><div data-box></div></div>'); bindFav($('[data-box]', m), onChange); return m; },
    /* 회원정보 수정 아래 두 칸 */
    panel: function (sel) {
      var box = $(sel); if (!box || !me() || !PW.senders) return;
      box.className = 'myx';
      box.innerHTML = '<section id="mySenders"><h2>운송장 발송자</h2><div data-box></div></section><section id="myFavHs"><h2>자주 쓰는 통관품목(HS)</h2><div data-box></div></section>';
      bindSender($('#mySenders [data-box]', box)); bindFav($('#myFavHs [data-box]', box));
    }
  };
  if (document.getElementById('myx')) MYX.panel('#myx');
})();
