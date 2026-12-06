/* 접속 통계 시험: 고객 기록(POST /api/visit) 받기·거절(Origin·크기·로봇·관리자 쪽), IP 횟수 제한, 회원 표시, 날짜 묶음·180일 지우기, 관리자 IP 가림(대표만 전체)
   실행: node test/flow_visits.js   (npm test 에 포함) */
'use strict';
const crypto = require('crypto');
const { createDB } = require('mysql-memory-server');
const { migrate } = require('../scripts/migrate');
const { createApp } = require('../src/app');
const { makePool } = require('../src/db');
const { hashPassword } = require('../src/secure');
const { parseUA, parseRef, maskIp } = require('../src/visits');

const results = [];
function check(name, cond, info) {
  results.push({ name, ok: !!cond });
  console.log((cond ? '  통과 ' : '  실패 ') + name + (info !== undefined ? '  → ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 240) : ''));
}
const UA_PC = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const UA_TAB = 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const UA_SAMSUNG = 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36';
const UA_BOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

(async () => {
  const t0 = Date.now();
  console.log('MySQL 임시 서버를 띄웁니다…');
  const mdb = await createDB({ logLevel: 'ERROR' });
  let pool, server;
  const dbc = { host: '127.0.0.1', port: mdb.port, user: mdb.username, password: '', database: mdb.dbName, connectionLimit: 5 };
  const rnd = () => crypto.randomBytes(32);
  const cfg = { db: dbc, encKey: rnd(), hmacKey: rnd(), sessionKey: rnd(), cookieSecure: true, cookieDomain: '', trustProxy: true, origins: ['https://postwing.co.kr', 'https://www.postwing.co.kr'], allowLocalhost: false,
    memberHours: 12, adminHours: 8, loginMaxFail: 5, loginIpMaxFail: 30, loginWindowMin: 15, checkPerMin: 100, registerPerMin: 100, findPerMin: 40, pwPerMin: 2000, siteUrl: 'https://postwing.co.kr',
    notifyUrl: '', notifyToken: '', visitPerMin: 20 };
  try {
    await migrate(dbc, () => {});
    pool = makePool(dbc);
    const app = createApp(cfg, pool);
    server = await new Promise(ok => { const s = app.listen(0, '127.0.0.1', () => ok(s)); });
    const base = 'http://127.0.0.1:' + server.address().port;
    const V = app.locals.visits;
    const apw = 'Adm!n-' + crypto.randomBytes(6).toString('hex');
    for (const [id, login, name, role] of [['ad1', 'admin', '대표님', '대표'], ['ad3', 'ct1', '센터장', '센터장'], ['ad4', 'cs1', 'CS담당', 'CS']])
      await pool.execute('INSERT INTO admins (id, login_id, pw_hash, name, role, center_ids, use_yn, created_at) VALUES (?,?,?,?,?,JSON_ARRAY(),1,NOW())', [id, login, await hashPassword(apw), name, role]);

    /* 손님 비콘: text/plain 본문(sendBeacon 과 같음) */
    async function beacon(body, o) {
      o = o || {};
      const h = { 'Content-Type': o.type || 'text/plain;charset=UTF-8', 'User-Agent': o.ua === undefined ? UA_PC : o.ua, 'X-Forwarded-For': o.ip || '211.234.56.12' };
      if (o.origin !== null) h.Origin = o.origin || 'https://postwing.co.kr';
      if (o.cookie) h.Cookie = o.cookie;
      const r = await fetch(base + '/api/visit', { method: 'POST', headers: h, body: typeof body === 'string' ? body : JSON.stringify(body) });
      return r.status;
    }
    const count = async () => Number((await pool.query('SELECT COUNT(*) n FROM visits'))[0][0].n);
    const last = async () => (await pool.query('SELECT * FROM visits ORDER BY id DESC LIMIT 1'))[0][0];

    console.log('\n[1] 이름표 풀기(부품)');
    check('PC 크롬 윈도', JSON.stringify(parseUA(UA_PC)) === JSON.stringify({ device: 'PC', browser: 'Chrome', os: 'Windows' }), parseUA(UA_PC));
    check('아이폰 사파리', JSON.stringify(parseUA(UA_IPHONE)) === JSON.stringify({ device: '모바일', browser: 'Safari', os: 'iOS' }), parseUA(UA_IPHONE));
    check('안드로이드 태블릿', parseUA(UA_TAB).device === '태블릿' && parseUA(UA_TAB).os === 'Android', parseUA(UA_TAB));
    check('삼성 인터넷', parseUA(UA_SAMSUNG).browser === '삼성 인터넷' && parseUA(UA_SAMSUNG).device === '모바일', parseUA(UA_SAMSUNG));
    const nv = parseRef('https://search.naver.com/search.naver?where=nexearch&query=%EB%B0%B0%EC%86%A1%EB%8C%80%ED%96%89+%EC%B6%94%EC%B2%9C');
    check('네이버 검색 → 검색·네이버·검색어', nv.src === 'search' && nv.engine === '네이버' && nv.keyword === '배송대행 추천', nv);
    check('구글(검색어 없이 호스트만) → 검색·구글', parseRef('https://www.google.com/').engine === '구글' && parseRef('https://www.google.com/').src === 'search');
    check('다음 검색어', parseRef('https://search.daum.net/search?w=tot&q=%ED%8F%AC%EC%8A%A4%ED%8A%B8%EC%9C%99').keyword === '포스트윙');
    check('네이버 블로그 → 외부 사이트', parseRef('https://blog.naver.com/abc/123').src === 'external', parseRef('https://blog.naver.com/abc/123'));
    check('카카오톡 → SNS·카카오', parseRef('https://talk.kakao.com/x').src === 'sns' && parseRef('https://talk.kakao.com/x').engine === '카카오');
    const inn = parseRef('https://postwing.co.kr/find.html?reset=SECRETTOKEN#pw');
    check('사이트 안 이동은 쪽 주소만(토큰 안 남김)', inn.src === 'internal' && inn.ref === '/find.html' && !JSON.stringify(inn).includes('SECRET'), inn);
    check('IP 가리기 v4 · v6', maskIp('211.234.56.12') === '211.234.***.12' && maskIp('2001:db8:85a3::8a2e:370:7334') === '2001:db8:****:7334', [maskIp('211.234.56.12'), maskIp('2001:db8:85a3::8a2e:370:7334')]);

    console.log('\n[2] 기록 받기 · 거절');
    let st = await beacon({ p: '/index.html', r: 'https://search.naver.com/search.naver?query=%EB%B0%B0%EC%86%A1%EB%8C%80%ED%96%89', v: 'vidAAAA1111', sw: 1920, t: 0 });
    let row = await last();
    check('허용 Origin + text/plain → 204 · 한 줄', st === 204 && (await count()) === 1, st);
    check('IP·쪽·유입·기기 칸', row && row.ip === '211.234.56.12' && row.path === '/index.html' && row.src === 'search' && row.engine === '네이버' && row.keyword === '배송대행' && row.device === 'PC' && row.browser === 'Chrome' && row.os === 'Windows' && row.member_id === null, row && { ip: row.ip, path: row.path, src: row.src, kw: row.keyword, dev: row.device });
    st = await beacon({ p: '/rates.html?x=1#y', r: '', v: 'vidAAAA1111' }, { type: 'application/json' });
    row = await last();
    check('JSON 본문도 받음 · 주소 뒤 ?·# 뺌 · 유입 없음 = 직접', st === 204 && row.path === '/rates.html' && row.src === 'direct', { st, path: row.path, src: row.src });
    const n0 = await count();
    st = await beacon({ p: '/index.html' }, { origin: 'https://evil.example' });
    check('다른 사이트 Origin → 403 · 기록 없음', st === 403 && (await count()) === n0, st);
    st = await beacon({ p: '/index.html' }, { origin: null });
    check('Origin 없음 → 403', st === 403 && (await count()) === n0, st);
    st = await beacon({ p: '/index.html', v: 'vidBOT00001' }, { ua: UA_BOT });
    check('로봇(Googlebot) → 204 · 기록 없음', st === 204 && (await count()) === n0, st);
    st = await beacon({ p: '/index.html' }, { ua: '' });
    check('이름표(UA) 없음 → 기록 없음', st === 204 && (await count()) === n0, st);
    st = await beacon({ p: '/admin/index.html' });
    check('관리자 쪽 → 기록 없음', st === 204 && (await count()) === n0, st);
    st = await beacon('x'.repeat(5000));
    check('4KB 넘는 본문 → 413', st === 413 && (await count()) === n0, st);
    st = await beacon('{not json');
    check('깨진 본문 → 400', st === 400, st);
    st = await beacon({ p: 'index.html' });
    check('쪽 주소가 / 로 시작하지 않음 → 400', st === 400, st);
    st = await beacon({ p: '/' + 'a'.repeat(1000), r: 'https://example.com/' + 'b'.repeat(900), v: 'x'.repeat(80) });
    row = await last();
    check('긴 칸은 잘라 저장(쪽 300 · 유입 500) · 이상한 방문자 번호는 IP+UA 요약', st === 204 && row.path.length === 300 && row.ref.length === 500 && /^h[A-Za-z0-9_-]{21}$/.test(row.vid), { st, path: row.path && row.path.length, ref: row.ref && row.ref.length, vid: row.vid });
    st = await beacon({ p: '/mypage.html', v: 'vidIPHONE01', t: 1 }, { ua: UA_IPHONE, ip: '1.2.3.4' });
    row = await last();
    check('아이폰 → 모바일·iOS·Safari', st === 204 && row.device === '모바일' && row.os === 'iOS' && row.browser === 'Safari', row && [row.device, row.os, row.browser]);

    console.log('\n[3] 다른 길은 그대로(CSRF 문 안 열림)');
    let r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { Origin: 'https://postwing.co.kr', 'Content-Type': 'text/plain' }, body: '{"loginId":"a","pw":"b"}' });
    check('로그인 길 text/plain → 415(그대로)', r.status === 415, r.status);
    r = await fetch(base + '/api/visit', { method: 'OPTIONS', headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'POST' } });
    check('다른 사이트 사전 확인(OPTIONS) → 403', r.status === 403, r.status);
    r = await fetch(base + '/api/visit', { method: 'GET', headers: { Origin: 'https://postwing.co.kr' } });
    check('GET /api/visit → 404(읽는 길 없음)', r.status === 404, r.status);

    console.log('\n[4] 회원 로그인 쿠키가 실려 오면 회원 표시');
    const reg = await fetch(base + '/api/members/register', { method: 'POST', headers: { Origin: 'https://postwing.co.kr', 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'person', loginId: 'visitmem1', pw: 'Visit#2026', pw2: 'Visit#2026', name: '방문회원', nameEn: 'VISIT MEM', phone: '010-3131-4141', email: 'v1@example.com', agreeTerms: true, agreePrivacy: true }) });
    const regJ = await reg.json(), ck = reg.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
    check('준비: 회원가입·자동 로그인', regJ.ok && /pw_sid=/.test(ck), regJ.why);
    st = await beacon({ p: '/order.html', v: 'vidMEMBER01' }, { cookie: ck, ip: '5.6.7.8' });
    row = await last();
    check('회원 번호가 같이 적힘', st === 204 && row.member_id === regJ.member.id, row && row.member_id);
    st = await beacon({ p: '/order.html', v: 'vidMEMBER01' }, { cookie: 'pw_sid=zzzznotreal', ip: '5.6.7.8' });
    check('가짜 쿠키 → 회원 없이 기록', st === 204 && (await last()).member_id === null);

    console.log('\n[5] IP 당 1분 횟수 제한(시험값 20)');
    const codes = [];
    for (let i = 0; i < 24; i++) codes.push(await beacon({ p: '/calc.html', v: 'vidFLOOD001' }, { ip: '9.9.9.9' }));
    check('21번째부터 429', codes.slice(0, 20).every(c => c === 204) && codes.slice(20).every(c => c === 429), codes.join(','));
    check('다른 IP 는 그대로 받음', (await beacon({ p: '/calc.html', v: 'vidOTHER001' }, { ip: '9.9.9.10' })) === 204);

    console.log('\n[6] 날짜 묶음 · 180일 지우기');
    await pool.query('DELETE FROM visits');
    const ins = (dayOff, hour, vid, ip, path, src, eng, kw, host, dev, br, os, mem) => pool.execute(
      `INSERT INTO visits (at, day, vid, ip, path, src, engine, keyword, ref_host, ref, device, browser, os, ua, member_id) VALUES (TIMESTAMP(DATE_SUB(CURDATE(), INTERVAL ? DAY), MAKETIME(?, 10, 0)), DATE_SUB(CURDATE(), INTERVAL ? DAY), ?,?,?,?,?,?,?,'',?,?,?,'t',?)`,
      [dayOff, hour, dayOff, vid, ip, path, src, eng, kw, host, dev, br, os, mem || null]);
    // 어제: 방문자 3명, 페이지뷰 5 (A 3번 · B 1번 · C 1번)
    await ins(1, 9, 'vA', '211.234.56.12', '/index.html', 'search', '네이버', '배송대행', 'search.naver.com', 'PC', 'Chrome', 'Windows');
    await ins(1, 9, 'vA', '211.234.56.12', '/rates.html', 'internal', '', '', 'postwing.co.kr', 'PC', 'Chrome', 'Windows');
    await ins(1, 10, 'vA', '211.234.56.12', '/calc.html', 'internal', '', '', 'postwing.co.kr', 'PC', 'Chrome', 'Windows');
    await ins(1, 21, 'vB', '1.2.3.4', '/index.html', 'direct', '', '', '', '모바일', 'Safari', 'iOS');
    await ins(1, 21, 'vC', '5.6.7.8', '/index.html', 'sns', '카카오', '', 'talk.kakao.com', '모바일', '카카오톡', 'Android', regJ.member.id);
    // 그제: A 다시 1번(이번 주·달 고유 방문자는 A 를 한 번만 셈)
    await ins(2, 14, 'vA', '211.234.56.12', '/index.html', 'direct', '', '', '', 'PC', 'Chrome', 'Windows');
    // 오늘: D 2번
    await ins(0, 0, 'vD', '8.8.4.4', '/index.html', 'external', '', '', 'blog.naver.com', '태블릿', 'Chrome', 'Android');
    await ins(0, 0, 'vD', '8.8.4.4', '/guide.html', 'internal', '', '', 'postwing.co.kr', '태블릿', 'Chrome', 'Android');
    // 200일 전(지울 것)
    await ins(200, 12, 'vOld', '7.7.7.7', '/index.html', 'direct', '', '', '', 'PC', 'Chrome', 'Windows');
    const m1 = await V.maintain();
    const [[y]] = await pool.query("SELECT pv, uv, members, final FROM visit_daily WHERE day = DATE_SUB(CURDATE(), INTERVAL 1 DAY)");
    check('어제 묶음: 페이지뷰 5 · 방문자 3 · 회원 1 · 마감', y && y.pv === 5 && y.uv === 3 && y.members === 1 && y.final === 1, y);
    const [[old]] = await pool.query("SELECT pv, uv FROM visit_daily WHERE day = DATE_SUB(CURDATE(), INTERVAL 200 DAY)");
    const [[oldRaw]] = await pool.query("SELECT COUNT(*) n FROM visits WHERE day = DATE_SUB(CURDATE(), INTERVAL 200 DAY)");
    check('200일 전: 원본은 지우고 날짜 묶음은 남김', old && old.pv === 1 && Number(oldRaw.n) === 0 && m1.removed === 1, { old, raw: oldRaw.n, m1 });
    const [[pg]] = await pool.query("SELECT pv, uv FROM visit_daily_dim WHERE day = DATE_SUB(CURDATE(), INTERVAL 1 DAY) AND dim = 'page' AND k = '/index.html'");
    check('어제 쪽별: /index.html 3번 · 3명', pg && pg.pv === 3 && pg.uv === 3, pg);
    const m2 = await V.maintain();
    check('다시 돌려도 이미 마감한 날은 건드리지 않음', m2.rolled === 0 && m2.removed === 0, m2);

    console.log('\n[7] 관리자 화면 자료 · IP 가림');
    async function admin(login) {
      const lr = await fetch(base + '/api/admin/login', { method: 'POST', headers: { Origin: 'https://postwing.co.kr', 'Content-Type': 'application/json', 'X-Forwarded-For': '10.0.0.' + login.length }, body: JSON.stringify({ loginId: login, pw: apw }) });
      const c = lr.headers.getSetCookie().map(x => x.split(';')[0]).join('; ');
      return async p => { const x = await fetch(base + p, { headers: { Origin: 'https://postwing.co.kr', Cookie: c } }); return { status: x.status, body: await x.json() }; };
    }
    r = await fetch(base + '/api/admin/visits/summary'); check('로그인 없이 → 401', r.status === 401, r.status);
    const AD = await admin('admin'), CT = await admin('ct1'), CS = await admin('cs1');
    let s = await AD('/api/admin/visits/summary');
    const S = s.body;
    check('요약 200', s.status === 200 && S.ok, S.why);
    check('오늘: 방문자 1 · 페이지뷰 2', S.cards.today.uv === 1 && S.cards.today.pv === 2, S.cards.today);
    check('어제: 방문자 3 · 페이지뷰 5', S.cards.yesterday.uv === 3 && S.cards.yesterday.pv === 5, S.cards.yesterday);
    check('기간(기본 14일): 방문자 4(A 는 한 번) · 페이지뷰 8', S.total.uv === 4 && S.total.pv === 8 && S.days.length === 14, { total: S.total, days: S.days.length });
    const yd = S.days[S.days.length - 2];
    check('일별 표: 어제 줄 5/3', yd.pv === 5 && yd.uv === 3, yd);
    check('시간대: 9시 2 · 21시 2 · 0시 2', S.hours[9] === 2 && S.hours[21] === 2 && S.hours[0] === 2 && S.hours[14] === 1, S.hours);
    const src = Object.fromEntries(S.src.map(x => [x.k, x.pv]));
    check('유입 구분: 검색 1 · SNS 1 · 외부 1 · 직접 2 · 안 이동 3', src.search === 1 && src.sns === 1 && src.external === 1 && src.direct === 2 && src.internal === 3, src);
    check('검색어: 네이버 · 배송대행', S.keywords[0] && S.keywords[0].k === '네이버 · 배송대행', S.keywords);
    check('외부 유입 사이트: search.naver.com·talk.kakao.com·blog.naver.com (사이트 안은 뺌)', S.refs.length === 3 && !S.refs.some(x => /postwing/.test(x.k)), S.refs.map(x => x.k));
    check('많이 본 쪽 1위 /index.html 5', S.pages[0].k === '/index.html' && S.pages[0].pv === 5, S.pages[0]);
    check('기기: PC 4 · 모바일 2 · 태블릿 2', JSON.stringify(Object.fromEntries(S.devices.map(x => [x.k, x.pv]))) === JSON.stringify({ PC: 4, '모바일': 2, '태블릿': 2 }), S.devices);
    check('대표 → fullIp', S.fullIp === true);
    let L = await AD('/api/admin/visits/list');
    check('목록: 8줄 · 최근 먼저 · 대표는 전체 IP', L.body.total === 8 && L.body.rows[0].at >= L.body.rows[7].at && L.body.rows.some(x => x.ip === '211.234.56.12'), L.body.rows.map(x => x.ip));
    const memRow = L.body.rows.filter(x => x.member)[0];
    check('회원 줄: 아이디·사서함', memRow && memRow.member.loginId === 'visitmem1' && /^PW\d+$/.test(memRow.member.box), memRow && memRow.member);
    L = await AD('/api/admin/visits/list?ip=211.234');
    check('IP 로 찾기(앞부분)', L.body.total === 4 && L.body.rows.every(x => x.ip === '211.234.56.12'), L.body.total);
    L = await AD('/api/admin/visits/list?ip=1%27or');
    check('IP 칸에 이상한 글자 → 400', L.status === 400, L.status);
    L = await AD('/api/admin/visits/list?q=visitmem1');
    check('회원 아이디로 찾기', L.body.total === 1, L.body.total);
    L = await CT('/api/admin/visits/list');
    check('센터장(통계관리 권한) → 가린 IP 만', L.status === 200 && L.body.fullIp === false && L.body.rows.every(x => !/^\d+\.\d+\.\d+\.\d+$/.test(x.ip)) && L.body.rows.some(x => x.ip === '211.234.***.12'), L.body.rows && L.body.rows.map(x => x.ip));
    s = await CT('/api/admin/visits/summary');
    check('센터장 요약 → fullIp false · IP 칸 없음', s.status === 200 && s.body.fullIp === false && !JSON.stringify(s.body).includes('211.234.56.12'));
    L = await CS('/api/admin/visits/list');
    check('CS(통계관리 권한 없음) → 403', L.status === 403, L.body.why);
    L = await AD('/api/admin/visits/list?export=1');
    const [[au]] = await pool.query("SELECT COUNT(*) n FROM audit_log WHERE action = 'admin.visits.export'");
    check('내려받기(export=1) → 전부 · 감사 기록', L.body.rows.length === 8 && Number(au.n) === 1, { rows: L.body.rows.length, audit: au.n });
    // 지금 접속 중: 방금 들어온 비콘
    await beacon({ p: '/index.html', v: 'vidNOW00001' }, { ip: '3.3.3.3' });
    await beacon({ p: '/rates.html', v: 'vidNOW00001' }, { ip: '3.3.3.3' });
    await new Promise(ok => setTimeout(ok, 21000));   // 오늘 묶음은 20초마다 새로
    s = await AD('/api/admin/visits/summary');
    check('지금 접속 중(5분) 1 · 오늘 방문자 2 · 페이지뷰 4', s.body.online === 1 && s.body.cards.today.uv === 2 && s.body.cards.today.pv === 4, { online: s.body.online, today: s.body.cards.today });
    s = await AD('/api/admin/visits/summary?from=2026-13-01&to=abc');
    check('날짜가 이상하면 기본 기간(14일)', s.status === 200 && s.body.days.length === 14);
    await pool.query('DELETE FROM visits WHERE day = CURDATE()');
    await V.rollup((await pool.query("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') d"))[0][0].d);
    const [[td]] = await pool.query('SELECT COUNT(*) n FROM visit_daily WHERE day = CURDATE()'), [[tdd]] = await pool.query('SELECT COUNT(*) n FROM visit_daily_dim WHERE day = CURDATE()');
    check('오늘 원본을 지우고 다시 묶으면 오늘 묶음도 빔', Number(td.n) === 0 && Number(tdd.n) === 0, { td: td.n, tdd: tdd.n });
  } catch (e) {
    console.error(e);
    check('예외 없이 끝남', false, e && e.message);
  } finally {
    if (server) await new Promise(ok => server.close(ok));
    if (pool) await pool.end();
    await mdb.stop();
  }
  const bad = results.filter(r => !r.ok);
  console.log(`\n접속 통계 시험: ${results.length - bad.length}/${results.length} 통과 (${((Date.now() - t0) / 1000).toFixed(1)}초)`);
  process.exit(bad.length ? 1 : 0);
})();
