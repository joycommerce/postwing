/* 머리 줄의 [배송대행 주소보기] 단추와 「나의 배송대행지」 팝업.
   홈(index.html)과 안쪽 화면(shell.js) 둘 다 이 파일 하나를 쓴다. 누르는 곳: [data-addrpop] */
/* 휴대폰 브라우저에서 「데스크톱 사이트」를 켜면(주소창 메뉴) 브라우저는 PC 인 척(Android·Mobile 없는 이름)만 하고
   화면 폭은 휴대폰 그대로라 우리 반응형 화면이 휴대폰 모양으로 나온다. 그때만 화면 폭을 PC(1440)로 잡아 PC 화면을 보여 준다. */
(function () {
  try {
    var ua = navigator.userAgent, touch = navigator.maxTouchPoints > 0, narrow = Math.min(screen.width, screen.height) < 600;
    if (touch && narrow && !/Android|Mobile|iPhone|iPod/i.test(ua)) {
      var m = document.querySelector('meta[name=viewport]');
      if (m && m.content.indexOf('width=1440') < 0) m.setAttribute('content', 'width=1440');
    }
  } catch (e) { /* 그대로 둠 */ }
})();
(function () {
  'use strict';
  if (window.PWAddr || typeof PW === 'undefined') return;
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var st = document.createElement('style');
  st.textContent =
    '.addrbtn{display:inline-flex;align-items:center;gap:8px;font:inherit;font-size:14px;font-weight:700;padding:9px 14px;border-radius:8px;background:none;cursor:pointer;color:var(--ink);border:1.5px solid color-mix(in srgb,var(--ink) 55%,#fff);white-space:nowrap}' +
    '.addrbtn:hover{background:var(--ink);color:#fff}.addrbtn i{font-size:12px}' +
    '.top.is-clear .addrbtn{color:#fff;border-color:color-mix(in srgb,#fff 75%,transparent)}.top.is-clear .addrbtn:hover{background:#fff;color:var(--ink)}' +
    '.top__in>.addrbtn{margin-left:auto}.top__in>.addrbtn+.addrbtn{margin-left:-16px}.top__act .addrbtn+.addrbtn{margin-left:-12px}' +
    '@media (max-width:900px){.top .addrbtn{display:none}}' +
    '.ap{position:fixed;inset:0;z-index:9000;background:rgba(8,14,30,.55);display:grid;place-items:center;padding:16px}' +
    '.ap__box{width:min(720px,100%);max-height:calc(100vh - 32px);overflow:auto;background:#fff;border-radius:14px;box-shadow:0 24px 80px rgba(0,0,0,.4);color:var(--ink)}' +
    '.ap__head{display:flex;align-items:center;justify-content:space-between;background:var(--ink);color:#fff;padding:16px 22px;position:sticky;top:0}' +
    '.ap__head h2{font-size:18px;font-weight:800;margin:0}.ap__head button{border:0;background:none;color:#fff;font-size:24px;cursor:pointer;line-height:1}' +
    '.ap__body{padding:20px 22px 24px;display:grid;gap:14px}' +
    '.ap__tabs{display:flex;flex-wrap:wrap;gap:0;border-bottom:1px solid color-mix(in srgb,var(--ink) 16%,#fff)}' +
    '.ap__tabs button{font:inherit;font-size:14.5px;font-weight:700;padding:10px 16px;border:1px solid color-mix(in srgb,var(--ink) 16%,#fff);border-bottom:0;margin-right:-1px;background:color-mix(in srgb,var(--ink) 4%,#fff);color:var(--mute);cursor:pointer}' +
    '.ap__tabs button[aria-selected="true"]{background:var(--accent);border-color:var(--accent);color:#fff}' +
    '.ap__tbl{width:100%;border-collapse:collapse;font-size:15px}.ap__tbl th,.ap__tbl td{border-bottom:1px solid color-mix(in srgb,var(--ink) 12%,#fff);padding:12px;text-align:left}' +
    '.ap__tbl th{width:150px;background:color-mix(in srgb,var(--ink) 4%,#fff);font-weight:600;font-size:13.5px;color:var(--mute);text-align:center}' +
    '.ap__tbl td:nth-child(2){overflow-wrap:anywhere;font-weight:600}.ap__tbl td:last-child{width:76px;text-align:right}' +
    '.ap__cp{font:inherit;font-size:13px;font-weight:700;padding:6px 12px;border:0;border-radius:4px;background:color-mix(in srgb,var(--ink) 80%,#fff);color:#fff;cursor:pointer}.ap__cp:hover{background:var(--accent)}' +
    '.ap__note{background:var(--tint);border-radius:8px;padding:12px 14px;font-size:13.5px;color:var(--mute);margin:0}' +
    '.ap__warn{background:#FFF1F0;color:#C62828;border-radius:8px;padding:12px 14px;font-size:14px;margin:0}.ap__warn a{color:inherit;font-weight:800}' +
    '.ap__row{display:flex;gap:8px;justify-content:center}.ap__row .btn{padding:10px 22px;font-size:14.5px}' +
    '.ap__ok{position:fixed;left:50%;bottom:36px;transform:translateX(-50%);z-index:9100;background:#111;color:#fff;padding:10px 18px;border-radius:999px;font-size:14px}' +
    '@media (max-width:560px){.ap__tbl th{width:92px;font-size:12.5px}.ap__tbl th,.ap__tbl td{padding:10px 8px}}';
  document.head.appendChild(st);

  function parts(addr) {
    var m = /^(\S*?省|\S*?自治区)\s*(\S*?市)\s*(.*)$/.exec(addr || '');
    if (!m) return { prov: '', city: '', rest: addr || '' };
    var r = /^(\S*?[区县])\s*(.*)$/.exec(m[3]);
    return { prov: m[1], city: m[2], dist: r ? r[1] : '', rest: r ? r[2] : m[3] };
  }
  function rows(c, me) {
    var p = parts(c.addr), box = me ? me.box : '[사서함 번호]', name = me ? me.name : '[이름]';
    var r = [
      ['收货人 (받는 사람)', name + ' ' + box],
      ['电话 (전화)', c.tel],
      ['省·市·区 (성·시·구)', [p.prov, p.city, p.dist].filter(Boolean).join(' ')],
      ['详细地址 (상세 주소)', p.prov ? (p.rest ? p.rest + ' ' : '') + box : (c.addr || '') + ' ' + box],
      ['邮政编码 (우편번호)', c.zip]
    ];
    if (!p.prov) r.splice(2, 1);
    return r;
  }
  function toast(t) { var d = document.createElement('div'); d.className = 'ap__ok'; d.setAttribute('role', 'status'); d.textContent = t; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 1600); }
  function copy(text, what) {
    var fb = function () { var ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; } ta.remove(); toast(ok ? what + ' 복사했습니다' : '복사하지 못했습니다. 글자를 직접 골라 복사해 주십시오'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { toast(what + ' 복사했습니다'); }, fb); else fb();
  }

  function open() {
    var old = document.querySelector('.ap'); if (old) old.remove();
    var me = PW.me(), cs = ((PW.db.settings || {}).centers || []).filter(function (c) { return c.use !== false; }), cur = 0, last = document.activeElement;
    var el = document.createElement('div'); el.className = 'ap'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '나의 배송대행지');
    function close() { el.remove(); document.removeEventListener('keydown', key); if (last && last.focus) last.focus(); }
    function key(e) { if (e.key === 'Escape') close(); }
    function draw() {
      var c = cs[cur], rs = c ? rows(c, me) : [];
      el.innerHTML = '<div class="ap__box"><div class="ap__head"><h2>나의 배송대행지</h2><button type="button" data-x aria-label="닫기">×</button></div><div class="ap__body">' +
        (!c ? '<p class="ap__warn">등록된 센터가 없습니다. 고객센터로 문의해 주십시오.</p>' :
          (me ? '' : '<p class="ap__warn">로그인하면 내 사서함 번호가 들어간 주소가 나옵니다. <a href="login.html?next=address.html">로그인</a> · <a href="join.html">회원가입</a></p>') +
          (cs.length > 1 ? '<div class="ap__tabs" role="tablist">' + cs.map(function (x, i) { return '<button type="button" role="tab" data-c="' + i + '" aria-selected="' + (i === cur) + '">' + esc(x.name) + '</button>'; }).join('') + '</div>' : '') +
          '<table class="ap__tbl"><tbody>' + rs.map(function (r, i) { return '<tr><th>' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td><td><button type="button" class="ap__cp" data-cp="' + i + '">복사</button></td></tr>'; }).join('') + '</tbody></table>' +
          '<p class="ap__note">타오바오·1688 배송지에 그대로 넣어 주십시오. 사서함 번호가 빠지면 도착한 화물의 주인을 찾지 못해 입고가 늦어집니다. 특수문자를 받지 않는 칸에는 # 같은 기호를 빼고 적습니다.</p>' +
          '<div class="ap__row">' + (me ? '<button type="button" class="btn btn--sm" data-all>주소 전체 복사</button>' : '') + '<a class="btn btn--ghost btn--sm" href="address.html">주소 입력 방법 보기</a></div>') +
        '</div></div>';
      el.querySelectorAll('[data-c]').forEach(function (b) { b.onclick = function () { cur = +b.dataset.c; draw(); }; });
      el.querySelectorAll('[data-cp]').forEach(function (b) { b.onclick = function () { var r = rs[+b.dataset.cp]; copy(r[1], r[0].replace(/\s*\(.*$/, '') + ' 칸을'); }; });
      var all = el.querySelector('[data-all]'); if (all) all.onclick = function () { copy(rs.map(function (r) { return r[1]; }).join('\n'), '주소 전체를'); };
      el.querySelector('[data-x]').onclick = close;
    }
    el.addEventListener('click', function (e) { if (e.target === el) close(); });
    document.addEventListener('keydown', key);
    draw(); document.body.appendChild(el); el.querySelector('[data-x]').focus();
  }
  /* 오른쪽 아래 떠 있는 단추 묶음: [구매대행 신청] [배송대행 신청] [카카오톡 상담].
     카카오 채널 주소는 관리자 회사 정보(settings.company.kakao) → 없으면 KAKAO_URL. 둘 다 없으면 누를 때 1:1 문의로 안내.
     넓은 화면에서 오른쪽 바로가기 막대(.quickbar)가 보이는 쪽은 신청 단추가 겹치므로 카카오만 둔다. */
  var KAKAO_URL = '';
  (function dock() {
    var s2 = document.createElement('style');
    s2.textContent =
      '.kdock{position:fixed;right:24px;bottom:24px;z-index:8000;display:flex;flex-direction:column;align-items:flex-end;gap:10px}' +
      '.kdock__go{display:inline-flex;align-items:center;gap:8px;height:48px;padding:0 20px 0 16px;border-radius:999px;background:var(--accent,#1E6FE8);color:#fff;font:inherit;font-size:14.5px;font-weight:800;text-decoration:none;box-shadow:0 8px 24px rgba(10,30,70,.22);transition:transform .15s,background .15s}' +
      '.kdock__go--ink{background:var(--ink,#0E1B33)}' +
      '.kdock__go i{font-size:20px}' +
      '.kdock__go:hover{transform:translateY(-2px);background:var(--accent-dk,#1557BD)}.kdock__go--ink:hover{background:#000}' +
      '.kfab{display:inline-flex;align-items:center;gap:8px;height:48px;padding:0 20px 0 16px;border-radius:999px;background:#FEE500;color:#191919;font:inherit;font-size:14.5px;font-weight:800;text-decoration:none;border:0;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.18);transition:transform .15s,box-shadow .15s}' +
      '.kfab:hover{transform:translateY(-2px);box-shadow:0 12px 28px rgba(0,0,0,.22)}.kfab:active,.kdock__go:active{transform:translateY(0)}' +
      '.kfab:focus-visible,.kdock__go:focus-visible{outline:3px solid #191919;outline-offset:3px}' +
      '.kfab svg{width:20px;height:20px;flex:none}' +
      '.kfab__tip{width:260px;background:#fff;color:var(--ink,#111);border-radius:12px;box-shadow:0 12px 32px rgba(0,0,0,.2);padding:16px;font-size:14px;line-height:1.55}' +
      '.kfab__tip a{font-weight:800}' +
      '@media (min-width:1640px){body:has(.quickbar) .kdock__go{display:none}}' +
      '@media (max-width:900px){.kdock{right:16px;bottom:16px;gap:8px}.kdock__go{display:none}.kfab,.kdock__go{width:52px;height:52px;padding:0;justify-content:center}.kfab span,.kdock__go span{display:none}}' +
      '@media print{.kdock{display:none}}';
    document.head.appendChild(s2);
    function url() { var u = ((PW.db && PW.db.settings && PW.db.settings.company) || {}).kakao || KAKAO_URL; return /^https?:\/\//i.test(u) ? u : ''; }
    function draw() {
      var old = document.querySelector('.kdock'); if (old) old.remove();
      var d = document.createElement('div'); d.className = 'kdock';
      var u = url();
      d.innerHTML = '<a class="kdock__go" href="buy.html" aria-label="구매대행 신청"><i class="ph ph-shopping-cart" aria-hidden="true"></i><span>구매대행 신청</span></a>' +
        '<a class="kdock__go kdock__go--ink" href="apply.html" aria-label="배송대행 신청"><i class="ph ph-airplane-tilt" aria-hidden="true"></i><span>배송대행 신청</span></a>' +
        (u ? '<a class="kfab" href="' + esc(u) + '" target="_blank" rel="noopener" aria-label="카카오톡 상담">' : '<button type="button" class="kfab" aria-label="카카오톡 상담">') +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#191919" d="M12 3.2C6.6 3.2 2.2 6.6 2.2 10.9c0 2.7 1.8 5.1 4.5 6.5l-1 3.6c-.1.3.3.6.6.4l4.3-2.8c.5.1.9.1 1.4.1 5.4 0 9.8-3.4 9.8-7.8S17.4 3.2 12 3.2z"/></svg><span>카카오톡 상담</span>' +
        (u ? '</a>' : '</button>');
      var k = d.querySelector('.kfab');
      if (!u) k.onclick = function () {
        var t = d.querySelector('.kfab__tip'); if (t) { t.remove(); return; }
        t = document.createElement('div'); t.className = 'kfab__tip'; t.setAttribute('role', 'status');
        t.innerHTML = '카카오톡 상담 채널을 준비하고 있습니다. 지금은 <a href="help.html#inquiry">1:1 문의</a>로 남겨 주시면 답해 드립니다.';
        d.insertBefore(t, k);
      };
      document.body.appendChild(d);
    }
    if (document.body) draw(); else document.addEventListener('DOMContentLoaded', draw);
    if (PW.on) PW.on(function () { var k = document.querySelector('.kfab'); if (!k || (k.tagName === 'A') !== !!url()) draw(); });
  })();
  window.PWAddr = { open: open };
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-addrpop]'); if (b) { e.preventDefault(); open(); } });
})();
