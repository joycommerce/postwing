/* 이벤트: 진행중·종료 탭, 목록, 상세(?id=). 자료는 관리자 이벤트 관리(PW.db.events) */
(function () {
  'use strict';
  var $ = UI.$, esc = UI.esc, tab = UI.qs('tab') === 'end' ? 'end' : 'run';
  function img(u) { return PW.safeUrl(u, 'img') || PW.safeUrl(u, 'rel'); }
  function period(e) { return (e.from || '') + (e.from || e.to ? ' ~ ' : '') + (e.to || ''); }
  function lists() {
    var t = PW.today(), run = PW.activeEvents(), ids = {};
    run.forEach(function (e) { ids[e.id] = 1; });
    var end = (PW.db.events || []).filter(function (e) { return e.use !== false && !ids[e.id] && (!e.showFrom || e.showFrom <= t); }).sort(function (a, b) { return String(b.to || '').localeCompare(String(a.to || '')); });
    return { run: run, end: end };
  }
  function list() {
    var L = lists(), rows = L[tab];
    $('#view').innerHTML = '<div class="tabs" role="tablist"><button role="tab" data-t="run" aria-selected="' + (tab === 'run') + '">진행중인 이벤트 (' + L.run.length + ')</button><button role="tab" data-t="end" aria-selected="' + (tab === 'end') + '">종료된 이벤트 (' + L.end.length + ')</button></div>' +
      (rows.length ? '<div class="ev-list">' + rows.map(function (e) {
        var im = img(e.thumb);
        return '<a class="ev-row" href="event.html?id=' + encodeURIComponent(e.id) + '"><div class="ev-thumb">' + (im ? '<img src="' + esc(im) + '" alt="" onerror="this.remove()">' : '<i class="ph ph-gift" aria-hidden="true"></i>') + '</div><div><b>' + esc(e.title) + '</b><small>' + esc(period(e)) + '</small></div></a>';
      }).join('') + '</div>' : '<div class="empty"><b>' + (tab === 'run' ? '진행중인 이벤트가 없습니다' : '종료된 이벤트가 없습니다') + '</b></div>');
  }
  function detail(e) {
    var im = img(e.thumb), t = PW.today(), ended = (e.to && e.to < t);
    document.title = e.title + ' | 포스트윙';
    $('#view').innerHTML = '<div class="panel"><h2 class="panel__title">' + esc(e.title) + '</h2><p style="font-size:13px;color:var(--mute)">이벤트 기간 ' + esc(period(e)) + (ended ? ' (종료)' : '') + '</p>' +
      (im ? '<p style="margin-top:12px"><img src="' + esc(im) + '" alt="" style="max-width:100%" onerror="this.remove()"></p>' : '') +
      '<div class="ev-body">' + PW.safeHtml(e.body || '') + '</div></div><div class="actions"><a class="btn btn--line" href="event.html' + (ended ? '?tab=end' : '') + '">목록</a></div>';
  }
  $('#view').addEventListener('click', function (ev) { var b = ev.target.closest('[data-t]'); if (b) { tab = b.dataset.t; list(); } });
  var id = UI.qs('id'), e = id && PW.eventById(id);
  if (e) detail(e); else list();
})();
