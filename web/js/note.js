/* 쪽지: PW.db.notices 중 kind 'note' 만(PW.isNote). 삭제는 PW.hideNotice, 읽음은 read */
(function () {
  'use strict';
  if (window.MY && MY.head && PW.me()) MY.head('#myHead', '쪽지');
  var me = PW.me(); if (!me) return;
  var $ = UI.$, esc = UI.esc;
  $('#side').innerHTML = UI.side();
  function split(n) {
    var t = n.title, b = n.text || '';
    if (!t) { var m = /^\[([^\]]+)\]\s*([\s\S]*)$/.exec(b); if (m && m[1] !== '포스트윙') { t = m[1]; b = m[2]; } else { b = m ? m[2] : b; t = b.length > 28 ? b.slice(0, 28) + '…' : b; } }
    return { title: t, body: b };
  }
  function mine() {
    var a = $('#d1').value, z = $('#d2').value, rs = $('#rs').value;
    return PW.db.notices.filter(function (n) { return n.memberId === me.id && !n.hidden && (PW.isNote ? PW.isNote(n) : n.kind === 'note'); })
      .filter(function (n) { var d = n.at.slice(0, 10); return (!a || d >= a) && (!z || d <= z) && (!rs || (rs === 'Y') === !!n.read); })
      .sort(function (x, y) { return y.at.localeCompare(x.at); });
  }
  function render() {
    var list = mine();
    $('#total').textContent = 'Total : ' + list.length;
    $('#list').innerHTML = '<div class="table-wrap"><table class="table table--cards"><thead><tr><th style="width:36px"><input type="checkbox" id="all" aria-label="전체 선택"></th><th>No</th><th>제목</th><th>글쓴이</th><th>작성일</th><th>읽음여부</th></tr></thead><tbody>' + (!list.length ? '<tr><td colspan="6" class="empty">받은 쪽지가 없습니다.</td></tr>' : list.map(function (n, i) {
      return '<tr><td data-th=""><input type="checkbox" class="ck" value="' + esc(n.id) + '" aria-label="선택"></td><td data-th="No">' + (list.length - i) + '</td><td class="tl" data-th="제목"><a href="#" data-open="' + esc(n.id) + '"' + (n.read ? '' : ' style="font-weight:800"') + '>' + esc(split(n).title) + '</a>' + (n.read ? '' : '<span class="new">new</span>') + '</td><td data-th="글쓴이">' + esc(n.from || '관리자') + '</td><td data-th="작성일">' + esc(n.at.slice(0, 10)) + '</td><td data-th="읽음여부">' + (n.read ? esc((n.readAt || n.at).slice(0, 10)) : '<span class="red">읽지않음</span>') + '</td></tr>';
    }).join('')) + '</tbody></table></div>';
  }
  function setRead(n) { if (!n.read) { n.read = true; n.readAt = PW.now(); } }
  function checked() { return UI.$$('.ck:checked').map(function (c) { return c.value; }); }
  $('#list').addEventListener('click', function (e) {
    if (e.target.id === 'all') { UI.$$('.ck').forEach(function (c) { c.checked = e.target.checked; }); return; }
    var a = e.target.closest('[data-open]'); if (!a) return; e.preventDefault();
    var n = PW.db.notices.filter(function (x) { return x.id === a.dataset.open; })[0]; if (!n) return;
    setRead(n); PW.save();
    var s = split(n);
    UI.modal('쪽지', '<dl class="dl"><dt>제목</dt><dd>' + esc(s.title) + '</dd><dt>글쓴이</dt><dd>' + esc(n.from || '관리자') + '</dd><dt>작성일</dt><dd>' + esc(n.at) + '</dd></dl>' + (n.html && PW.safeHtml ? '<div class="note-html" style="margin:14px 0;line-height:1.7;overflow-wrap:anywhere">' + PW.safeHtml(n.html) + '</div>' : '<p style="white-space:pre-wrap;margin:14px 0">' + esc(s.body) + '</p>') + (n.orderId ? '<a class="btn btn--line btn--sm" href="order.html?id=' + encodeURIComponent(n.orderId) + '">주문 ' + esc(n.orderId) + ' 보기</a>' : ''));
  });
  $('#go').addEventListener('click', render);
  $('#rd').addEventListener('click', function () { var ids = checked(); if (!ids.length) { UI.toast('읽음으로 바꿀 쪽지를 골라 주십시오.'); return; } if (!window.confirm('선택 쪽지 건을 읽음처리하시겠습니까?')) return; PW.db.notices.forEach(function (n) { if (ids.indexOf(n.id) >= 0) setRead(n); }); PW.save(); });
  $('#del').addEventListener('click', function () {
    var ids = checked(); if (!ids.length) { UI.toast('삭제할 쪽지를 골라 주십시오.'); return; }
    var m = UI.modal('쪽지 삭제', '<p>선택한 쪽지 ' + ids.length + '통을 삭제합니다.</p><div class="actions"><button class="btn btn--danger" id="yes" type="button">삭제</button><button class="btn btn--line" data-close type="button">취소</button></div>');
    UI.$('#yes', m).addEventListener('click', function () { ids.forEach(function (id) { PW.hideNotice(id); }); m.close(); UI.toast('삭제했습니다.'); });
  });
  PW.on(render); render();
})();
