/* 회원정보 수정: 아름 칸(아이디·사서함·이름·영문이름·비밀번호·휴대폰·이메일·마지막 로그인·수신동의) + 통관·배송 정보 + 탈퇴 */
(function () {
  'use strict';
  var $ = UI.$, $$ = UI.$$, esc = UI.esc;
  var me = PW.me(); if (!me) return;
  MY.head('#top', '회원정보 수정');
  var SHOPS = ['쿠팡 로켓그로스', '네이버 N배송', '기타'];

  function inp(id, val, type, attr) { return '<input type="' + (type || 'text') + '" id="' + id + '" value="' + esc(val == null ? '' : val) + '"' + (attr ? ' ' + attr : '') + '>'; }
  function row(label, html, wide, req) { return '<dt>' + label + (req ? ' <span class="req">*</span>' : '') + '</dt><dd' + (wide ? ' class="is-wide"' : '') + '>' + html + '</dd>'; }

  function bizNow() {
    var d = me.bizDoc, st = PW.BIZ_STATE && PW.bizState ? PW.BIZ_STATE[PW.bizState(me)] : '';
    return d && d.name ? '올린 파일 : ' + esc(d.name) + (st && me.kind === 'biz' ? ' (' + esc(st) + ')' : '') : me.bizFile ? '올린 파일 : ' + esc(me.bizFile) : '';
  }
  function render() {
    me = PW.me(); var biz = me.kind === 'biz';
    $('#base').innerHTML =
      row('아이디', '<b>' + esc(me.loginId) + '</b>') + row('사서함 번호', '<b>' + esc(me.box) + '</b>') +
      row(biz ? '상호' : '이름', inp('name', me.name), 0, 1) + row('영문이름', inp('nameEn', me.nameEn), 0, 1) +
      row('비밀번호', '<button type="button" class="btn btn--xs btn--ink" id="pwBtn">비밀번호변경</button>') + row('휴대폰', inp('phone', me.phone, 'tel'), 0, 1) +
      row('이메일', inp('email', me.email, 'email', 'placeholder="name@example.com"')) + row('마지막 로그인', esc(me.lastLogin || '')) +
      row('추천인코드', esc(me.recommender || '')) +
      row('수신동의(필수)', '<label><input type="checkbox" id="smsOk"' + (me.smsOk === false ? '' : ' checked') + '> SMS/카카오 알림톡 : 지속적인 현황을 알 수 있습니다(견적, 입고, 출고, 배송, 오류)</label>') +
      row('사업자 등록증', '<label class="btn btn--xs btn--line mf-file">파일찾기<input type="file" id="bizFile" accept=".pdf,.jpg,.jpeg,.png,.gif,.webp" aria-label="사업자등록증 파일" hidden></label> <span class="mf-max">파일 최대 크기 : 6 MB</span> <button type="button" class="btn btn--xs" id="bizSave">저장</button> <small id="bizFileName">' + bizNow() + '</small>', 1);
    var h = row('회원 구분', (biz ? '사업자' : '개인') + ' · ' + esc(PW.gradeName ? PW.gradeName(me.grade) : '') + ' <small>가입일 ' + esc(String(me.joined || '').slice(0, 10)) + '</small>');
    if (biz) {
      h += row('사업자등록번호', inp('bizNo', me.bizNo, 'text', 'placeholder="000-00-00000"')) +
        row('상호', inp('bizName', me.bizName || '')) + row('대표자명', inp('ceo', me.ceo || '')) + row('업태', inp('bizType', me.bizType || '')) + row('종목', inp('bizItem', me.bizItem || '')) + row('담당자 휴대폰', inp('managerPhone', me.managerPhone || '', 'tel')) +
        row('영문 상호', inp('bizNameEn', me.bizNameEn || me.nameEn, 'text', 'placeholder="예: MONO LIVING CO., LTD."')) + row('담당자', inp('manager', me.manager || '')) +
        row('영문 주소', inp('bizAddrEn', me.bizAddrEn || '', 'text', 'placeholder="인보이스에 적는 영문 사업장 주소"'), 1) +
        row('세금계산서 이메일', inp('taxEmail', me.taxEmail || me.email, 'email'), 1);
    } else {
      h += row('개인통관고유부호', inp('pccc', me.pccc, 'text', 'placeholder="P123456789012"'));
    }
    h += row('우편번호', inp('zip', me.zip, 'text', 'maxlength="5" inputmode="numeric" style="max-width:140px"') + (window.AddrKit ? ' <button type="button" class="btn btn--xs btn--ink" id="zipBtn">우편번호 검색</button>' : ''), 1) + row('주소', inp('addr', me.addr), 1) +
      row('주로 쓰는 판매처', SHOPS.map(function (s) { return '<label><input type="checkbox" name="shop" value="' + esc(s) + '"' + ((me.shops || []).indexOf(s) >= 0 ? ' checked' : '') + '> ' + esc(s) + '</label>'; }).join(''), 1);
    $('#more').innerHTML = h;
  }

  function fe(inpEl, text) {
    var box = inpEl.parentNode, old = $('.err', box); if (old) old.remove();
    inpEl.setAttribute('aria-invalid', text ? 'true' : 'false');
    if (text) { var p = document.createElement('p'); p.className = 'err'; p.textContent = text; box.appendChild(p); }
  }
  function req(id, test, msg, empty) {
    var i = $('#' + id), v = i.value.trim(), bad = !v ? (empty || '필수 항목입니다.') : (test && !test(v) ? msg : '');
    fe(i, bad); return !bad;
  }
  function save() {
    var ok = true; function chk(r) { if (!r) ok = false; }
    var biz = me.kind === 'biz';
    chk(req('name'));
    chk(req('nameEn', function (v) { return /^[A-Za-z][A-Za-z0-9 .,'&-]*$/.test(v); }, '영문이름은 영문자로 적어 주십시오.', '이름(영문)을 입력하십시오.'));
    chk(req('phone', function (v) { var d = v.replace(/\D/g, ''); return d.length >= 9 && d.length <= 11; }, '휴대폰 번호를 숫자 9~11자리로 적어 주십시오.', '휴대폰번호를 입력하십시오.'));
    var em = $('#email'), ev = em.value.trim(), eb = ev && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ev) ? '이메일 주소 모양이 맞지 않습니다.' : '';
    fe(em, eb); if (eb) ok = false;
    /* 간편 가입: 필수는 영문이름·휴대폰만(직꾸). 사업자번호·통관부호·주소는 적었을 때만 모양 검사 */
    function opt(id, test, msg) { var i = $('#' + id); if (!i || !i.value.trim()) { if (i) fe(i, ''); return true; } return req(id, test, msg); }
    if (biz) chk(opt('bizNo', function (v) { return /^\d{3}-\d{2}-\d{5}$/.test(v); }, '사업자등록번호는 000-00-00000 모양으로 적어 주십시오.'));
    else chk(opt('pccc', function (v) { return window.PWCustoms ? PWCustoms.format(v) : /^P\d{12}$/i.test(v); }, '개인통관고유부호는 P와 숫자 12자리입니다.'));
    chk(opt('zip', function (v) { return /^\d{5}$/.test(v); }, '우편번호는 숫자 5자리입니다.'));
    if (!ok) { var first = $('[aria-invalid="true"]', $('#f')); if (first) first.focus(); return; }
    var patch = { name: $('#name').value.trim(), nameEn: $('#nameEn').value.trim().toUpperCase(), email: ev, zip: $('#zip').value.trim(), addr: $('#addr').value.trim(),
      shops: $$('input[name=shop]:checked').map(function (c) { return c.value; }), smsOk: $('#smsOk').checked, kakaoOk: $('#smsOk').checked };
    if ($('#phone').value.trim() !== me.phone) patch.phone = $('#phone').value.trim();
    if (biz) {
      patch.bizNo = $('#bizNo').value.trim(); patch.manager = $('#manager').value.trim(); patch.bizNameEn = $('#bizNameEn').value.trim(); patch.bizAddrEn = $('#bizAddrEn').value.trim(); patch.taxEmail = $('#taxEmail').value.trim();
      ['bizName', 'ceo', 'bizType', 'bizItem', 'managerPhone'].forEach(function (k) { if ($('#' + k)) patch[k] = $('#' + k).value.trim(); });
    } else patch.pccc = $('#pccc').value.trim().toUpperCase();
    if (!window.confirm('수정하시겠습니까?')) return;
    var r;
    if (PW.updateMember) r = PW.updateMember(me.id, patch, '회원');
    else { Object.keys(patch).forEach(function (k) { me[k] = patch[k]; }); PW.save(); r = { ok: true }; }
    if (!r.ok) { UI.toast('저장하지 못했습니다. ' + (r.why || '')); if (/휴대폰/.test(r.why || '')) fe($('#phone'), r.why); return; }
    render(); UI.refreshHeader(); UI.toast('회원정보를 수정했습니다.');
  }
  /* 휴대폰·담당자 휴대폰 칸: 숫자와 - 가 아닌 글자는 치는 즉시 지움(아름) */
  $('#f').addEventListener('input', function (e) { var t = e.target; if (t.id !== 'phone' && t.id !== 'managerPhone') return; var v = t.value.replace(/[^\d-]/g, ''); if (v !== t.value) t.value = v; });
  $('#f').addEventListener('submit', function (e) {
    e.preventDefault();
    if (!$('#smsOk').checked) {
      var m = UI.modal('수신동의', '<p>수신동의를 끄면 무게측정·출고완료 문자를 받지 못합니다. 그래도 수정하시겠습니까?</p><div class="actions"><button type="button" class="btn btn--sm btn--line" data-close>닫기</button><button type="button" class="btn btn--sm" id="smsGo">정보수정</button></div>');
      $('#smsGo', m).addEventListener('click', function () { m.close(); save(); }); return;
    }
    save();
  });

  /* 비밀번호 변경 */
  /* 우편번호 검색(신청서·주소록과 같은 실제 주소 검색 팝업, 12/9 운영 점검) */
  $('#f').addEventListener('click', function (e) {
    if (!e.target.closest('#zipBtn') || !window.AddrKit) return;
    AddrKit.openZip(function (z) { $('#zip').value = z.zip; $('#addr').value = z.addr + ' '; UI.fieldError($('#zip'), ''); $('#addr').focus(); });
  });
  $('#f').addEventListener('click', function (e) {
    if (!e.target.closest('#pwBtn')) return;
    var m = UI.modal('비밀번호 변경', '<div class="form-grid">' +
      '<div class="f f--12"><label for="pwOld">기존 비밀번호</label><input type="password" id="pwOld" autocomplete="current-password"></div>' +
      '<div class="f f--12"><label for="pwNew">새 비밀번호</label><input type="password" id="pwNew" autocomplete="new-password"><small>6~20자</small></div>' +
      '<div class="f f--12"><label for="pwNew2">새 비밀번호 확인</label><input type="password" id="pwNew2" autocomplete="new-password"></div></div>' +
      '<div class="actions" style="justify-content:center"><button type="button" class="btn btn--sm" id="pwGo">변경</button><button type="button" class="btn btn--sm btn--ink" data-close>닫기</button></div>');
    $('#pwGo', m).addEventListener('click', function () {
      var o = $('#pwOld', m), n = $('#pwNew', m), n2 = $('#pwNew2', m);
      UI.fieldError(o, ''); UI.fieldError(n, ''); UI.fieldError(n2, '');
      var pwBad = PW.pwWhy ? PW.pwWhy(n.value) : (n.value.length < 6 || n.value.length > 20 ? '비밀번호는 6~20자로 적어 주십시오' : '');
      if (pwBad) { UI.fieldError(n, '새 ' + pwBad); n.focus(); return; }
      if (n.value !== n2.value) { UI.fieldError(n2, '새 비밀번호와 확인이 다릅니다'); n2.focus(); return; }
      if (o.value && o.value === n.value) { UI.fieldError(n, '기존에 사용 중인 비밀번호입니다'); n.focus(); return; }
      var r = PW.changePassword ? PW.changePassword(me.id, o.value, n.value) : { ok: false, why: '비밀번호 변경은 준비 중입니다' };
      if (!r.ok) { UI.fieldError(/현재|기존/.test(r.why || '') ? o : n, r.why || '변경하지 못했습니다'); return; }
      m.close(); UI.toast('비밀번호를 변경했습니다.');
    });
  });

  /* 탈퇴 */
  $('#leave').addEventListener('click', function () {
    var m = UI.modal('탈퇴하기', '<p style="font-size:14px;line-height:1.7">탈퇴를 신청하면 먼저 로그인이 불가능해지고, 관리자가 확인한 뒤 최종 탈퇴 처리됩니다. 최종 탈퇴 뒤에는 개인정보가 삭제됩니다. 최종 탈퇴 전에는 고객센터에 문의하여 탈퇴를 취소할 수 있습니다.</p>' +
      '<div class="form-grid" style="margin-top:12px"><div class="f f--12"><label for="lvWhy">탈퇴 사유</label><input type="text" id="lvWhy" maxlength="100"></div></div>' +
      '<p class="err" id="lvErr" style="color:#C62828;font-size:13.5px;margin-top:8px" hidden></p>' +
      '<div class="actions" style="justify-content:center"><button type="button" class="btn btn--sm btn--danger" id="lvGo">탈퇴하기</button><button type="button" class="btn btn--sm btn--ink" data-close>닫기</button></div>');
    $('#lvGo', m).addEventListener('click', function () {
      var r = PW.withdraw ? PW.withdraw(me.id, $('#lvWhy', m).value.trim()) : { ok: false, why: '탈퇴는 고객센터로 문의해 주십시오' };
      if (!r.ok) { var p = $('#lvErr', m); p.textContent = r.why || '탈퇴하지 못했습니다'; p.hidden = false; return; }
      m.close(); UI.toast('탈퇴를 신청했습니다.');
      (PW.afterSync || function (f) { f(); })(function () { PW.logout(); setTimeout(function () { location.href = 'index.html'; }, 900); });   // 서버 모드: 탈퇴 신청이 서버에 닿은 뒤 로그아웃(먼저 끊으면 신청이 401)
    });
  });
  /* 사업자 등록증(직꾸): 파일찾기 → 저장 을 누르면 바로 올림 → 관리자 회원 정보에서 「확인 대기」 */
  var bizPick = null;
  $('#f').addEventListener('change', function (e) {
    if (e.target.id !== 'bizFile') return;
    var file = e.target.files && e.target.files[0]; bizPick = null; if (!file) return;
    if (!/^image\/|^application\/pdf$/.test(file.type)) { e.target.value = ''; UI.toast('사진 또는 PDF 파일만 올릴 수 있습니다.'); return; }
    if (file.size > 6 * 1024 * 1024) { e.target.value = ''; UI.toast('파일은 6MB 까지 올릴 수 있습니다.'); return; }
    var rd = new FileReader();
    rd.onload = function () { bizPick = { name: file.name, type: file.type, data: String(rd.result) }; $('#bizFileName').textContent = '고른 파일 : ' + file.name + ' (저장을 누르면 올라갑니다)'; };
    rd.readAsDataURL(file);
  });
  $('#f').addEventListener('click', function (e) {
    if (!e.target.closest('#bizSave')) return;
    if (!bizPick) { UI.toast('사업자등록증 파일을 골라 주십시오.'); return; }
    var r = PW.setBizDoc ? PW.setBizDoc(me.id, bizPick, '회원') : { ok: false, why: '' };
    if (!r.ok) { UI.toast('저장하지 못했습니다. ' + (r.why || '')); return; }
    bizPick = null; me = PW.me(); $('#bizFileName').textContent = bizNow(); UI.toast('사업자등록증을 올렸습니다.');
  });

  render();
})();
