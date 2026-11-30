/* 쇼핑정보: 관리자가 올린 쇼핑몰 링크를 분류별로 보임 (PW.shopCats, PW.activeShopSites) */
(function () {
  'use strict';
  var $ = UI.$, esc = UI.esc, cat = '';
  function render() {
    var cats = PW.shopCats(), all = PW.activeShopSites(), known = {};
    cats.forEach(function (c) { known[c.id] = 1; });
    var groups = cats.map(function (c) { return { id: c.id, name: c.name, list: all.filter(function (s) { return s.cat === c.id; }) }; });
    var etc = all.filter(function (s) { return !known[s.cat]; }); if (etc.length) groups.push({ id: '_etc', name: '기타', list: etc });
    groups = groups.filter(function (g) { return g.list.length; });
    if (!groups.length) { $('#view').innerHTML = '<div class="empty"><b>등록된 쇼핑몰이 없습니다</b></div>'; return; }
    if (cat && !groups.some(function (g) { return g.id === cat; })) cat = '';
    var show = groups.filter(function (g) { return !cat || g.id === cat; });
    $('#view').innerHTML = '<div class="seg" role="radiogroup" aria-label="분류"><label><input type="radio" name="sc" value=""' + (cat ? '' : ' checked') + '><span>전체</span></label>' +
      groups.map(function (g) { return '<label><input type="radio" name="sc" value="' + esc(g.id) + '"' + (cat === g.id ? ' checked' : '') + '><span>' + esc(g.name) + '</span></label>'; }).join('') + '</div>' +
      show.map(function (g) {
        return '<section class="panel" style="margin-top:16px"><h2 class="panel__title">' + esc(g.name) + '</h2><div class="si-grid">' + g.list.map(function (s) {
          var im = PW.safeUrl(s.img, 'img');
          return '<a href="' + esc(s.safeUrl) + '" target="_blank" rel="noopener noreferrer">' + (im ? '<img src="' + esc(im) + '" alt="" onerror="this.remove()">' : '') + '<span>' + esc(s.name) + '</span></a>';
        }).join('') + '</div></section>';
      }).join('');
  }
  $('#view').addEventListener('change', function (e) { if (e.target.name === 'sc') { cat = e.target.value; render(); } });
  PW.on(render); render();
})();
