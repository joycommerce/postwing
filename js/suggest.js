/* 제안하기: 관리자 게시판 「서비스 문의/제안하기」(code suggest)에 글쓰기. 로그인 필요 */
(function () {
  'use strict';
  var $ = UI.$, esc = UI.esc;
  function rows(me, b) {
    return PW.boardPosts('suggest').filter(function (p) { return p.use !== false && (!b.secret || p.authorId === me.id); })
      .sort(function (a, c) { return String(c.created).localeCompare(String(a.created)); });
  }
  function render() {
    var me = PW.me(), b = PW.siteFind('boards', 'suggest'), a = PW.boardAccess('suggest', me);
    if (!b || !a.use) { $('#view').innerHTML = '<div class="empty"><b>제안하기는 지금 받지 않습니다</b></div>'; return; }
    if (!me) { $('#view').innerHTML = '<div class="panel"><div class="empty" style="padding:28px 8px"><b>로그인하면 서비스 문의와 제안을 남길 수 있습니다</b>남겨 주신 글은 담당자가 확인하고 답합니다.<br><a class="btn" href="login.html?next=suggest.html">로그인</a></div></div>'; return; }
    var list = rows(me, b);
    $('#view').innerHTML = (a.canWrite ? '<form class="panel" id="sgFm" novalidate><h2 class="panel__title">글쓰기</h2><div class="form-grid">' +
      '<div class="f f--12"><label for="sgT">제목 <span class="req">*</span></label><input id="sgT" type="text" maxlength="60"></div>' +
      '<div class="f f--12"><label for="sgB">내용 <span class="req">*</span></label><textarea id="sgB" rows="6"></textarea>' + (b.secret ? '<small>내가 쓴 글은 나와 담당자만 볼 수 있습니다.</small>' : '') + '</div></div>' +
      '<div class="actions"><button class="btn" id="sgSubmit" type="submit">등록</button></div></form>' : '<div class="note"><span>이 게시판은 글쓰기가 막혀 있습니다.</span></div>') +
      '<h2 class="panel__title" style="margin:24px 0 10px">' + (b.secret ? '내가 남긴 글' : '등록된 글') + '</h2>' +
      (list.length ? '<div class="sg-list">' + list.map(function (p) {
        return '<details><summary><b>' + esc(p.title) + '</b>' + (p.state ? '<span class="chip chip--mute">' + esc(p.state) + '</span>' : '') + '<small>' + esc(String(p.created).slice(0, 10)) + '</small></summary><div class="sg-body">' + (p.bodyHtml && PW.safeHtml ? PW.safeHtml(p.bodyHtml) : esc(p.body)) +
          (p.comments || []).map(function (c) { return '<div class="note" style="margin-top:8px"><span><b>' + esc(c.author) + '</b> ' + esc(c.text) + '</span></div>'; }).join('') + '</div></details>';
      }).join('') + '</div>' : '<div class="empty"><b>아직 남긴 글이 없습니다</b>서비스 이용 중 바라는 점을 위 칸에 적어 주십시오.</div>');
    var fm = $('#sgFm'); if (!fm) return;
    fm.addEventListener('submit', function (e) {
      e.preventDefault();
      var t = $('#sgT'), x = $('#sgB'), bad = false;
      UI.fieldError(t, t.value.trim() ? '' : '제목을 적어 주십시오.'); if (!t.value.trim()) bad = true;
      UI.fieldError(x, x.value.trim() ? '' : '내용을 적어 주십시오.'); if (!x.value.trim()) bad = true;
      if (bad) return;
      var r = PW.siteSave('posts', { board: 'suggest', title: t.value.trim(), body: x.value.trim(), author: me.name, authorId: me.id, use: true });
      if (!r.ok) { UI.toast(r.why); return; }
      UI.toast('등록했습니다. 담당자가 확인하고 답합니다.');
      render();
    });
  }
  PW.on(function () { var t = $('#sgT'), x = $('#sgB'); if (!(t && t.value) && !(x && x.value)) render(); });
  render();
})();
