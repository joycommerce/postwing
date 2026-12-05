/* 이용후기: PW.db.posts 중 board 'review'. 보기는 누구나, 글쓰기는 로그인 */
(function () {
  'use strict';
  var $ = UI.$, esc = UI.esc, PER = 8, page = 1, q = '';
  function mask(s) { s = String(s || ''); return s.length <= 2 ? s.charAt(0) + '*' : s.charAt(0) + new Array(s.length - 1).join('*') + s.slice(-1); }
  function acc() { return PW.boardAccess('review', PW.me()); }
  function posts() { return PW.publicPosts('review', { member: PW.me() }).filter(function (p) { return !q || p.title.indexOf(q) >= 0; }); }
  function safeImg(u) { return /^https?:\/\//i.test(u || '') ? u : ''; }
  function blocked() {
    var a = acc(), b = PW.siteFind('boards', 'review');
    if (!a.use) { $('#view').innerHTML = '<div class="empty"><b>이용후기는 지금 운영하지 않습니다</b></div>'; return true; }
    if (!a.canView) { $('#view').innerHTML = '<div class="empty"><b>회원에게만 공개된 게시판입니다</b>로그인하면 이용후기를 볼 수 있습니다.<br><a class="btn" href="login.html?next=review.html">로그인</a></div>'; return true; }
    void b; return false;
  }
  function list() {
    if (blocked()) return;
    PER = acc().pageSize || 8;
    var all = posts(), pages = Math.max(1, Math.ceil(all.length / PER)); if (page > pages) page = pages;
    var rows = all.slice((page - 1) * PER, page * PER), me = PW.me();
    var notices = PW.publicPosts('notice').filter(function (p) { return p.pinned; }).slice(0, 1);
    $('#view').innerHTML = '<form class="sbox" id="sf"><input id="q" type="text" placeholder="제목" value="' + esc(q) + '" aria-label="제목"><button class="btn btn--sm" type="submit">검색 <i class="ph ph-magnifying-glass" aria-hidden="true"></i></button></form>' +
      '<div class="tbl-top"><span>Total : ' + all.length + '</span>' + (PW.siteFind('boards', 'review').writeAuth ? '<button class="btn btn--line btn--sm" id="wr" type="button">글쓰기</button>' : '') + '</div>' +
      (!rows.length ? '<div class="empty"><b>등록된 후기가 없습니다</b>첫 후기를 남겨 주십시오.</div>' : '<div class="rv">' + rows.map(function (p) {
        var im = safeImg(p.img);
        return '<a href="#" data-v="' + esc(p.id) + '"><div class="ph-box">' + (im ? '<img src="' + esc(im) + '" alt="" onerror="this.remove()">' : '<i class="ph ph-image" aria-hidden="true"></i>') + '</div><b>' + esc(p.title) + '</b><small>' + esc(mask(p.author)) + ' / ' + esc(p.created.slice(0, 10).replace(/-/g, '.')) + ' / ' + (p.views || 0) + '</small></a>';
      }).join('') + '</div>') +
      '<div class="pager">' + Array.apply(null, Array(pages)).map(function (_, i) { return '<button type="button" data-p="' + (i + 1) + '"' + (i + 1 === page ? ' class="on"' : '') + '>' + (i + 1) + '</button>'; }).join('') + '</div>';
    void notices; void me;
  }
  function view(id) {
    if (blocked()) return;
    var p = PW.viewPost(id); if (!p || p.use === false) return list();
    var im = safeImg(p.img), mine = PW.me() && PW.me().id === p.authorId;
    $('#view').innerHTML = '<div class="panel"><h2 class="panel__title">' + esc(p.title) + '</h2><p style="font-size:13px;color:var(--mute)">' + esc(mask(p.author)) + ' / ' + esc(p.created.slice(0, 16)) + ' / 조회 ' + (p.views || 0) + (p.orderId ? ' / 주문 ' + esc(p.orderId) : '') + '</p>' +
      (im ? '<p><img src="' + esc(im) + '" alt="" style="max-width:100%" onerror="this.remove()"></p>' : '') + (p.bodyHtml && PW.safeHtml ? '<div class="rv-body" style="margin:14px 0;line-height:1.7;overflow-wrap:anywhere">' + PW.safeHtml(p.bodyHtml) + '</div>' : '<p style="white-space:pre-wrap;margin:14px 0">' + esc(p.body) + '</p>') +
      (p.comments || []).map(function (c) { return '<div class="note" style="margin-top:8px"><span><b>' + esc(c.author) + '</b> ' + esc(c.text) + '</span></div>'; }).join('') + '</div>' +
      '<div class="actions"><button class="btn btn--line" id="back" type="button">목록</button>' + (mine ? '<button class="btn btn--danger" id="rm" type="button">삭제</button>' : '') + '</div>';
    $('#back').onclick = list;
    if (mine) $('#rm').onclick = function () { PW.siteDelete('posts', p.id); UI.toast('삭제했습니다.'); list(); };
  }
  function write() {
    var me = PW.me();
    if (!me) { location.href = 'login.html?next=review.html'; return; }
    if (!acc().canWrite) { UI.toast('이용후기는 글쓰기가 막혀 있습니다.'); return; }
    var orders = PW.myOrders(me.id).filter(function (o) { return o.status !== 'TEMP'; });
    $('#view').innerHTML = '<div class="panel"><h2 class="panel__title">글쓰기</h2><form id="wf" novalidate><div class="form-grid">' +
      '<div class="f f--12"><label for="t">제목 <span class="req">*</span></label><input id="t" type="text" maxlength="60"></div>' +
      '<div class="f f--12"><label for="o">관련 주문</label><select id="o"><option value="">고르지 않음</option>' + orders.map(function (o) { return '<option value="' + esc(o.id) + '">' + esc(o.id) + '</option>'; }).join('') + '</select></div>' +
      '<div class="f f--12"><label for="b">내용 <span class="req">*</span></label><textarea id="b" rows="8"></textarea></div>' +
      '<div class="f f--12"><label for="i">그림 주소</label><input id="i" type="url" placeholder="https://"><small>그림 파일을 올릴 수 없어 주소로 넣습니다.</small></div></div>' +
      '<div class="actions"><button class="btn" type="submit">등록</button><button class="btn btn--line" id="cn" type="button">목록</button></div></form></div>';
    $('#cn').onclick = list;
    $('#wf').addEventListener('submit', function (e) {
      e.preventDefault();
      var t = $('#t'), b = $('#b'), i = $('#i'), bad = false;
      [t, b, i].forEach(function (x) { UI.fieldError(x, ''); });
      if (!t.value.trim()) { UI.fieldError(t, '제목을 적어 주십시오.'); bad = true; }
      if (!b.value.trim()) { UI.fieldError(b, '내용을 적어 주십시오.'); bad = true; }
      if (i.value.trim() && !safeImg(i.value.trim())) { UI.fieldError(i, '그림 주소는 http 또는 https 로 시작해야 합니다.'); bad = true; }
      if (bad) return;
      var r = PW.siteSave('posts', { board: 'review', title: t.value.trim(), body: b.value.trim(), author: me.name, authorId: me.id, img: i.value.trim(), orderId: $('#o').value, use: true });
      if (!r.ok) { UI.toast(r.why); return; }
      UI.toast('후기를 등록했습니다.'); q = ''; page = 1; list();
    });
  }
  $('#view').addEventListener('click', function (e) {
    var a = e.target.closest('[data-v]'); if (a) { e.preventDefault(); view(a.dataset.v); return; }
    var p = e.target.closest('[data-p]'); if (p) { page = +p.dataset.p; list(); return; }
    if (e.target.id === 'wr') write();
  });
  $('#view').addEventListener('submit', function (e) { if (e.target.id === 'sf') { e.preventDefault(); q = $('#q').value.trim(); page = 1; list(); } });
  list();
})();
