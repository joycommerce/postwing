/* 내 중국 창고 주소: 설정값(centers) + 내 사서함 번호 */
(function () {
  'use strict';
  var $ = UI.$, $$ = UI.$$, esc = UI.esc;
  var me = PW.me(); if (!me) return;
  $('#side').innerHTML = UI.side();
  var centers = PW.db.settings.centers.filter(function (c) { return c.use !== false; }), cur = centers[0] && centers[0].id;

  /* 글자 선택으로 되돌리는 복사 */
  function selectText(inp) { inp.focus(); inp.select(); try { inp.setSelectionRange(0, inp.value.length); } catch (e) {} }
  function copy(inp) {
    var text = inp.value;
    function fallback() {
      selectText(inp);
      var done = false; try { done = document.execCommand('copy'); } catch (e) {}
      UI.toast(done ? '복사했습니다.' : '글자를 선택했습니다. Ctrl+C 로 복사해 주세요.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { UI.toast('복사했습니다.'); }, fallback);
    else fallback();
  }

  /* 설정의 주소 원문을 성·시·나머지로 나눔(찾지 못하면 상세 주소 한 줄) */
  function parts(addr) {
    var m = /^(\S*?省|\S*?自治区)\s*(\S*?市)\s*(.*)$/.exec(addr || '');
    if (!m) return { prov: '', city: '', rest: addr || '' };
    var r = /^(\S*?[区县])\s*(.*)$/.exec(m[3]);
    return { prov: m[1], city: m[2], dist: r ? r[1] : '', rest: r ? r[2] : m[3] };
  }

  function rows(c) {
    var p = parts(c.addr), recv = (c.recv || me.name) + ' ' + me.box;
    var r = [
      ['받는 사람', recv, true],
      ['상세 주소', p.prov ? [p.dist, p.rest].filter(Boolean).join(' ') + ' ' + me.box : c.addr + ' ' + me.box, false],
      ['사서함번호', me.box, true],
      ['성', p.prov, false],
      ['시', p.city, false],
      ['우편번호', c.zip, false],
      ['연락처', c.tel, false]
    ];
    return r.filter(function (x) { return x[1]; });
  }

  function render() {
    var c = PW.center(cur); if (!c) { $('#addrPanel').innerHTML = '<div class="empty"><b>등록된 창고가 없습니다</b>고객센터에 문의해 주세요.</div>'; return; }
    var seg = centers.length > 1 ? '<div class="seg" style="margin-bottom:14px">' + centers.map(function (x) {
      return '<label><input type="radio" name="ct" value="' + esc(x.id) + '"' + (x.id === cur ? ' checked' : '') + '><span>' + esc(x.name) + '</span></label>';
    }).join('') + '</div>' : '';
    var rs = rows(c);
    $('#addrPanel').innerHTML = '<div class="panel__title">' + esc(c.name) + ' <button class="btn btn--line btn--xs" type="button" id="copyAll"><i class="ph ph-copy" aria-hidden="true"></i> 전체 복사</button></div>' + seg +
      rs.map(function (r, i) {
        return '<div class="arow' + (r[2] ? ' is-key' : '') + '"><label for="a' + i + '">' + esc(r[0]) + '</label><input id="a' + i + '" type="text" readonly value="' + esc(r[1]) + '">' +
          '<button type="button" class="btn btn--line btn--sm" data-copy="a' + i + '"><i class="ph ph-copy" aria-hidden="true"></i> 복사</button></div>';
      }).join('') +
      '<p class="note" style="margin-top:14px">사서함 번호 ' + esc(me.box) + ' 가 빠지면 도착한 화물의 주인을 찾지 못해 입고가 늦어집니다. 특수문자를 받지 않는 칸에는 # 같은 기호를 빼고 적어 주세요.</p>';
    $$('[data-copy]').forEach(function (b) { b.addEventListener('click', function () { copy($('#' + b.dataset.copy)); }); });
    $('#copyAll').addEventListener('click', function () {
      var t = rs.map(function (r) { return r[0] + ': ' + r[1]; }).join('\n');
      var ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta);
      function ok() { ta.remove(); UI.toast('주소 전체를 복사했습니다.'); }
      function fb() { ta.select(); var d = false; try { d = document.execCommand('copy'); } catch (e) {} ta.remove(); UI.toast(d ? '주소 전체를 복사했습니다.' : '복사하지 못했습니다. 칸마다 복사 단추를 눌러 주세요.'); }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, fb); else fb();
    });
    $$('input[name=ct]').forEach(function (r) { r.addEventListener('change', function () { cur = r.value; render(); }); });
  }
  render();
})();
