/* 포스트윙 관리자 화면 — 통계관리 > 접속 통계 (카페24·아임웹의 기본 접속 통계 자리)
   자료는 서버(api.postwing.co.kr)에서만: GET /api/admin/visits/summary · /api/admin/visits/list (「통계관리」 권한, IP 전체는 대표 계정만)
   예시 자료 모드라도 이 브라우저에 서버 관리자 로그인이 살아 있으면 보이고, 없으면 짧게 안내만 */
(function () {
  'use strict';
  ADM.css('visit');
  const { $, $$, esc, num } = ADM;

  /* 中文: 이 화면 낱말(이미 있는 낱말은 그대로 둠) */
  Object.entries({
    '접속 통계': '访问统计', '지금 접속 중': '当前在线', '오늘': '今天', '어제': '昨天', '이번 주': '本周', '이번 달': '本月', '방문자': '访客', '페이지뷰': '浏览量',
    '일별 방문자·페이지뷰': '每日访客·浏览量', '시간대별 페이지뷰': '按时段浏览量', '유입 경로': '来源渠道', '검색엔진': '搜索引擎', '검색어': '搜索关键词', '유입 사이트': '来源网站', '검색엔진·SNS': '搜索引擎·SNS', '5분 안': '5分钟内',
    '많이 본 페이지': '热门页面', '기기': '设备', '브라우저': '浏览器', '운영체제': '操作系统', '최근 접속 목록': '最近访问记录', '시각': '时间', '페이지': '页面', '유입': '来源',
    '직접': '直接访问', '외부 사이트': '外部网站', '사이트 안 이동': '站内跳转', '모바일': '手机', '태블릿': '平板', '엑셀 내려받기': '下载Excel', '기간': '期间', '회원만': '仅会员',
    '7일': '7天', '예: 211.234': '例: 211.234', '30일': '30天', '불러오는 중…': '加载中…', '자료가 없습니다': '暂无数据', '쪽·유입·회원': '页面·来源·会员', '유입 구분': '来源类型', '기타': '其他',
    '서버 관리자 로그인 때만 보입니다.': '仅在服务器管理员登录时显示。', '서버 계정으로 로그인': '用服务器账号登录', '서버에 연결하지 못했습니다.': '无法连接服务器。',
    '네이버': 'Naver', '구글': 'Google', '카카오': 'Kakao', '카카오톡': 'KakaoTalk', '네이버앱': 'Naver App', '웨일': 'Whale', '삼성 인터넷': 'Samsung Internet', '인스타그램': 'Instagram', '페이스북': 'Facebook', '유튜브': 'YouTube', '바이두': '百度', '야후': 'Yahoo',
    'IP 는 대표 계정만 전체가 보입니다': '仅代表账号可查看完整IP', '가입 회원': '注册会员', '시간': '小时'
  }).forEach(([k, v]) => { if (!Object.prototype.hasOwnProperty.call(ADM.T, k)) ADM.T[k] = v; });
  if (ADM.tReset) ADM.tReset();

  /* 쪽 주소 → 이름(고객 화면 제목) */
  const PAGE = { '/index.html': '메인', '/about.html': '회사소개', '/addons.html': '부가서비스', '/addrbook.html': '받는 곳 주소록', '/address.html': '내 중국 창고 주소', '/apply.html': '배송대행 신청', '/bulk.html': '엑셀 대량 등록',
    '/buy.html': '구매대행 신청', '/calc.html': '배송비 계산기', '/cart.html': '장바구니', '/coupon.html': '쿠폰 내역', '/customs.html': '통관 조회', '/deposit.html': '예치금 내역', '/direct.html': '직출고 이용 방법', '/event.html': '이벤트',
    '/find.html': '아이디/비밀번호 찾기', '/guide.html': '이용안내', '/help.html': '고객센터', '/inbox.html': '알림함', '/join.html': '회원가입', '/login.html': '로그인', '/mall.html': '미니몰', '/member.html': '회원정보 수정',
    '/mypage.html': '주문 신청 현황', '/nodata.html': '노데이터', '/note.html': '쪽지', '/order.html': '주문 상세', '/pay.html': '결제 관리', '/rates.html': '국제운임', '/regpro.html': '등록 상품 관리', '/review.html': '이용후기',
    '/s1688.html': '1688 상품검색', '/shopinfo.html': '쇼핑정보', '/stock.html': '재고 관리', '/suggest.html': '제안하기', '/track.html': '배송 조회' };
  const pageCell = p => (PAGE[p] ? `${esc(PAGE[p])} <span class="muted mono" data-noi18n>${esc(p)}</span>` : `<span class="mono" data-noi18n>${esc(p)}</span>`);
  const SRC = { direct: '직접', search: '검색', sns: 'SNS', external: '외부 사이트', internal: '사이트 안 이동' };

  /* ---------- 서버 부르기 (화면 다시 그리기마다 부르지 않게 1분 기억) ---------- */
  const base = () => (PW.api && PW.api.enabled && PW.api.enabled() ? PW.api._base() : 'https://api.postwing.co.kr');
  const memo = {};
  function get(path) {
    return fetch(base() + path, { credentials: 'include', headers: { Accept: 'application/json' } })
      .then(r => r.json().catch(() => ({ ok: false, why: '서버 답을 읽지 못했습니다 (' + r.status + ')' })).then(j => Object.assign(j || {}, { status: r.status })),
        () => ({ ok: false, offline: true }));
  }
  function load(key, path) {
    const m = memo[key];
    if (m && (m.busy || Date.now() - m.at < 60000)) return m;
    memo[key] = { busy: true, at: Date.now() };
    get(path).then(j => { memo[key] = { at: Date.now(), data: j }; if (ADM.cur === 'stat/visit') ADM.refresh(); });
    return memo[key];
  }
  const qs = o => Object.entries(o).filter(([, v]) => v !== '' && v != null).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');

  /* ---------- 그리기 도구 ---------- */
  function bars(title, labels, series, opt) {
    opt = opt || {};
    const n = labels.length || 1, W = Math.max(1100, n * (series.length * 10 + 8) + 70), H = 200, L = 46, T = 10, B = 26, ph = H - T - B, pw = W - L - 10;
    let max = Math.max(4, ...series.flatMap(s => s.vals)); const mag = Math.pow(10, Math.floor(Math.log10(max))); max = [1, 2, 2.5, 5, 10].map(f => f * mag).find(v => v >= max); max = Math.ceil(max / 4) * 4;   // 눈금 4칸이 정수로
    let g = '';
    for (let i = 0; i <= 4; i++) { const y = T + ph - (ph * i) / 4; g += `<line x1="${L}" y1="${y}" x2="${W - 10}" y2="${y}" stroke="#E3E6EC"/><text x="${L - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="#666">${num((max * i) / 4)}</text>`; }
    const slot = pw / n, bw = Math.min(14, (slot - 3) / series.length), step = Math.ceil(n / Math.max(1, Math.floor(pw / 46)));
    labels.forEach((lb, i) => {
      const x0 = L + slot * i + (slot - bw * series.length) / 2;
      series.forEach((s, k) => { const h = (ph * s.vals[i]) / max; g += `<rect x="${x0 + k * bw}" y="${T + ph - h}" width="${Math.max(1, bw - 1)}" height="${h}" fill="${s.color}"><title>${esc(lb)} ${esc(s.name)} ${num(s.vals[i])}</title></rect>`; });
      if (i % step === 0) g += `<text x="${L + slot * i + slot / 2}" y="${H - 8}" text-anchor="middle" font-size="10" fill="#666">${esc(opt.lbl ? opt.lbl(lb) : lb)}</text>`;
    });
    return `<div class="st-chart vs-chart"><h4>${esc(title)}</h4><div class="st-leg">${series.map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}</div><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${g}</svg></div>`;
  }
  /* 순위 상자: 이름 · 막대 · 페이지뷰 · 비율 */
  function rank(title, rows, opt) {
    opt = opt || {};
    if (!rows.length && opt.hideEmpty) return '';
    const tot = rows.reduce((a, r) => a + r.pv, 0) || 1, max = Math.max(1, ...rows.map(r => r.pv));
    const list = rows.slice(0, opt.max || 10);
    return `<div class="vs-box"><h4>${esc(title)}</h4><table class="list vs-rank"><tbody>${list.map(r => `<tr><td class="vs-k" title="${esc(r.title || r.k)}">${r.html || esc(r.name || r.k)}</td><td class="vs-bar"><i style="width:${Math.max(2, Math.round((r.pv / max) * 100))}%"></i></td><td class="r">${num(r.pv)}</td><td class="r muted">${Math.round((r.pv / tot) * 1000) / 10}%</td></tr>`).join('') || '<tr><td colspan="4" class="empty">자료가 없습니다</td></tr>'}</tbody></table></div>`;
  }
  const card = (label, c, cls) => `<div class="vs-card ${cls || ''}"><span>${esc(label)}</span><b>${num(c.uv)}</b><small>페이지뷰 ${num(c.pv)}</small></div>`;
  function srcCell(r) {
    if (r.src === 'search') return `<b>검색</b> · ${esc(r.engine)}${r.keyword ? ` <span class="vs-kw">${esc(r.keyword)}</span>` : ''}`;
    if (r.src === 'sns') return `SNS · ${esc(r.engine)}`;
    if (r.src === 'external') return `<span title="${esc(r.ref)}">외부 사이트 · <span data-noi18n>${esc(r.refHost)}</span></span>`;
    if (r.src === 'internal') return `<span class="muted" title="${esc(r.ref)}">사이트 안 이동</span>`;
    return '직접';
  }

  ADM.screen({
    id: 'stat/visit', menu: '통계관리', sub: '접속 통계', order: 5,
    render(p) {
      const sq = qs({ from: p.from, to: p.to }), lq = qs({ from: p.from, to: p.to, ip: p.ip, q: p.q, src: p.src, member: p.mem ? '1' : '', page: p.page, size: p.size || 30 });
      const S = load('S|' + sq, '/api/admin/visits/summary?' + sq), Lm = load('L|' + lq, '/api/admin/visits/list?' + lq);
      const s = S.data, l = Lm.data;
      if (!s) return '<p class="empty">불러오는 중…</p>';
      if (!s.ok) {
        if (s.offline) return '<p class="empty">서버에 연결하지 못했습니다. <button class="btn" data-act="again">새로 보기</button></p>';
        if (s.status === 401) return `<p class="empty">서버 관리자 로그인 때만 보입니다. <a class="btn" href="./?server=1">서버 계정으로 로그인</a></p>`;
        return `<p class="empty">${esc(s.why || '')}</p>`;
      }
      const C = s.cards, lbl = k => k.slice(5);
      /* ① 결론: 지금·오늘·어제·이번 주·이번 달 */
      const top = `<div class="vs-cards">
        <div class="vs-card vs-now"><span>지금 접속 중</span><b>${num(s.online)}</b><small>5분 안</small></div>
        ${card('오늘', C.today, 'vs-today')}${card('어제', C.yesterday)}${card('이번 주', C.week)}${card('이번 달', C.month)}</div>`;
      /* ② 기간 고르기 */
      const bar = `<div class="search vs-search"><span class="st-range"><i>기간</i><span><input type="date" data-s="from" value="${esc(s.from)}"> ~ <input type="date" data-s="to" value="${esc(s.to)}"></span></span>
        <button class="btn fill js-search">검색</button><span class="vs-quick"><button class="btn" data-rng="0">오늘</button><button class="btn" data-rng="6">7일</button><button class="btn" data-rng="29">30일</button><button class="btn" data-rng="m">이번 달</button></span>
        <span class="vs-sum">${esc(s.from)} ~ ${esc(s.to)} · 방문자 <b>${num(s.total.uv)}</b>${s.total.approx ? '≈' : ''} · 페이지뷰 <b>${num(s.total.pv)}</b></span><button class="btn" data-act="again" style="margin-left:auto">새로 보기</button></div>`;
      /* ③ 그래프 */
      const g1 = bars('일별 방문자·페이지뷰', s.days.map(d => d.day), [{ name: '방문자', color: '#1677E8', vals: s.days.map(d => d.uv) }, { name: '페이지뷰', color: '#9DB7E0', vals: s.days.map(d => d.pv) }], { lbl });
      const g2 = bars('시간대별 페이지뷰', s.hours.map((_, i) => i + '시'), [{ name: '페이지뷰', color: '#14804A', vals: s.hours }]);
      /* ④ 유입·쪽·기기 */
      const inflow = s.src.filter(r => r.k !== 'internal').map(r => Object.assign({}, r, { name: SRC[r.k] || r.k }));
      const boxes = `<div class="vs-grid">
        ${rank('유입 경로', inflow)}
        ${rank('검색엔진·SNS', s.engines, { hideEmpty: true })}
        ${rank('검색어', s.keywords.map(r => Object.assign({}, r, { html: esc(r.k) })), { max: 15, hideEmpty: true })}
        ${rank('유입 사이트', s.refs.map(r => Object.assign({}, r, { html: `<span data-noi18n>${esc(r.k)}</span>` })), { max: 15 })}
        ${rank('많이 본 페이지', s.pages.map(r => Object.assign({}, r, { html: pageCell(r.k), title: r.k })), { max: 15 })}
        ${rank('기기', s.devices)}${rank('브라우저', s.browsers)}${rank('운영체제', s.oss)}</div>`;
      /* ⑤ 최근 접속 목록 */
      let list;
      if (!l) list = '<p class="empty">불러오는 중…</p>';
      else if (!l.ok) list = `<p class="empty">${esc(l.why || '서버에 연결하지 못했습니다.')}</p>`;
      else {
        const size = l.size, pg = ADM.paginate(new Array(l.total), l.page, size);
        list = `<div class="tablewrap"><table class="list vs-list"><thead><tr><th>시각</th><th${l.fullIp ? '' : ' title="IP 는 대표 계정만 전체가 보입니다"'}>IP</th><th>페이지</th><th>유입</th><th>기기</th><th>회원</th></tr></thead><tbody>${
          l.rows.map(r => `<tr><td class="mono">${esc(r.at.slice(5))}</td><td class="mono"><button class="st-link" data-ip="${esc(r.ip)}" data-noi18n>${esc(r.ip)}</button></td><td class="l">${pageCell(r.path)}</td><td class="l">${srcCell(r)}</td>
            <td>${esc(r.device)} <span class="muted">${esc(r.browser)} · ${esc(r.os)}</span></td><td>${r.member ? `<b data-noi18n>${esc(r.member.loginId)}</b> <span class="muted" data-noi18n>${esc(r.member.box)}</span>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">자료가 없습니다</td></tr>'}</tbody></table></div>${pg.html}`;
      }
      const lsearch = `<div class="search"><label>IP<input data-s="ip" value="${esc(p.ip || '')}" placeholder="예: 211.234"></label><label>쪽·유입·회원<input data-s="q" value="${esc(p.q || '')}" class="w-l"></label>
        <label>유입 구분<select data-s="src">${ADM.opts(Object.keys(SRC).map(k => [k, SRC[k]]), p.src || '', '전체')}</select></label><label class="vs-chk"><span><input type="checkbox" data-s="mem" value="1" ${p.mem ? 'checked' : ''}> 회원만</span></label>
        <label>page<select data-s="size">${ADM.opts(['30', '50', '100'], String(p.size || 30))}</select></label><button class="btn fill js-search">검색</button><button class="btn green" data-act="xls">엑셀 내려받기</button></div>`;
      return `${top}${bar}${g1}${g2}${boxes}<h3 class="sec" style="margin-top:24px">최근 접속 목록${l && l.ok ? ` <small class="muted">${num(l.total)}</small>` : ''}</h3>${lsearch}${list}`;
    },
    after(p, root) {
      const go = () => { const v = { page: '' }; $$('[data-s]', root).forEach(e => { v[e.dataset.s] = e.type === 'checkbox' ? (e.checked ? '1' : '') : e.value; }); ADM.setParams(v); };
      $$('.js-search', root).forEach(b => (b.onclick = go));
      $$('.search input', root).forEach(i => i.addEventListener('keydown', e => { if (e.key === 'Enter') go(); }));
      $$('[data-act="again"]', root).forEach(b => (b.onclick = () => { Object.keys(memo).forEach(k => delete memo[k]); ADM.refresh(); }));
      $$('[data-ip]', root).forEach(b => (b.onclick = () => ADM.setParams({ ip: b.dataset.ip.replace(/\*.*$/, '').replace(/\.$/, ''), page: '' })));
      const s = (memo['S|' + qs({ from: p.from, to: p.to })] || {}).data;
      $$('[data-rng]', root).forEach(b => (b.onclick = () => {
        const today = (s && s.today) || PW.today(), d = n => { const x = new Date(today + 'T00:00:00'); x.setDate(x.getDate() - n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
        ADM.setParams({ from: b.dataset.rng === 'm' ? today.slice(0, 8) + '01' : d(+b.dataset.rng), to: today, page: '' });
      }));
      $$('[data-act="xls"]', root).forEach(b => (b.onclick = () => {
        b.disabled = true;
        get('/api/admin/visits/list?' + qs({ from: p.from, to: p.to, ip: p.ip, q: p.q, src: p.src, member: p.mem ? '1' : '', export: '1' })).then(j => {
          b.disabled = false;
          if (!j.ok) { ADM.toast(j.why || '서버에 연결하지 못했습니다.', true); return; }
          const rows = [['시각', 'IP', '페이지', '쪽 이름', '유입 구분', '검색엔진·SNS', '검색어', '유입 사이트', '유입 주소', '기기', '브라우저', '운영체제', '회원 아이디', '사서함']];
          j.rows.forEach(r => rows.push([r.at, r.ip, r.path, PAGE[r.path] || '', r.srcName, r.engine, r.keyword, r.refHost, r.ref, r.device, r.browser, r.os, r.member ? r.member.loginId : '', r.member ? r.member.box : '']));
          ADM.download(`접속기록_${j.from}_${j.to}.xlsx`, rows);
        });
      }));
    }
  });
})();
