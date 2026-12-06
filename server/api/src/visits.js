/* 접속 통계(방문자 기록) — 홈페이지 업체(카페24·아임웹)의 기본 접속 통계와 같은 일
   고객(누구나, 로그인 없어도)
     POST /api/visit   본문(text/plain 또는 JSON, 4KB 까지) {p: 쪽 주소, r: 유입 주소(document.referrer), v: 방문자 번호, sw: 화면 폭, t: 터치 여부}
                       → 204 (기록하거나 로봇·관리자 쪽이라 건너뜀) · 403 허용 안 한 곳(Origin) · 400 쪽 주소 없음 · 429 IP 당 1분 VISIT_PER_MIN(120)번 넘음
                       navigator.sendBeacon 으로 와서 쿠키가 필요 없음. 서버 로그인 회원 쿠키가 실려 오면 회원 번호를 같이 적음
                       이 길은 기록 한 줄만 쓰고 다른 일을 하지 않음 — 공통 문지기(JSON 만 받음)보다 앞에 두되 Origin 은 따로 검사
   관리자(「통계관리」 권한)
     GET /api/admin/visits/summary?from=&to=     오늘·어제·이번 주·이번 달·지금 접속 중 + 기간 일별·시간대·유입·검색어·쪽·기기·브라우저·OS
     GET /api/admin/visits/list?from=&to=&ip=&q=&page=&size=&export=1   최근 접속 목록(IP 는 대표만 전체, 다른 등급은 가림). export=1 은 1만 줄까지 + 감사 기록
   보관: 원본(visits) 180일, 날짜별 묶음(visit_daily·visit_daily_dim) 계속. maintain() 이 지난 날을 묶고 180일 지난 원본을 지움(서버 30분마다) */
'use strict';
const crypto = require('crypto');
const express = require('express');

const KEEP_DAYS = 180;
const BOT = /bot|spider|crawl|slurp|headless|phantom|lighthouse|pagespeed|facebookexternalhit|preview|scrapy|curl\/|wget|python|java\/|go-http|node-fetch|axios|okhttp|httpclient|libwww|puppeteer|playwright|selenium|yeti|daumoa|bingpreview|petalbot|semrush|ahrefs|mj12/i;

/* ---------- 브라우저 이름표(UA) → 기기·브라우저·OS ---------- */
function parseUA(ua, hint) {
  ua = String(ua || ''); hint = hint || {};
  let os = '기타';
  if (/Windows/i.test(ua)) os = 'Windows';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/CrOS/i.test(ua)) os = 'ChromeOS';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';
  let device = 'PC';
  if (/iPad|Tablet|PlayBook|Silk|Kindle/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) device = '태블릿';
  else if (/Mobi|iPhone|iPod|Android|Windows Phone/i.test(ua)) device = '모바일';
  else if (os === 'macOS' && hint.touch) { device = '태블릿'; os = 'iOS'; }   // iPadOS 는 맥처럼 보이므로 터치로 가림
  const B = [[/KAKAOTALK/i, '카카오톡'], [/NAVER\(inapp|NAVER\//, '네이버앱'], [/Whale\//, '웨일'], [/SamsungBrowser\//, '삼성 인터넷'], [/Edg(e|A|iOS)?\//, 'Edge'],
    [/OPR\/|Opera/, 'Opera'], [/Instagram/i, '인스타그램'], [/FBAN|FBAV/, '페이스북'], [/Firefox\/|FxiOS\//, 'Firefox'], [/CriOS\/|Chrome\//, 'Chrome'], [/Safari\//, 'Safari'], [/Trident|MSIE/, 'IE']];
  const b = B.filter(x => x[0].test(ua))[0];
  return { device, browser: b ? b[1] : '기타', os };
}

/* ---------- 유입 주소 → 구분·검색엔진·검색어 ---------- */
const ENGINES = [   // [호스트 끝, 이름, 검색어 칸들]
  [/(^|\.)search\.naver\.com$/, '네이버', ['query']], [/(^|\.)naver\.com$/, '네이버', ['query']],
  [/(^|\.)google\.[a-z.]+$/, '구글', ['q']], [/(^|\.)search\.daum\.net$/, '다음', ['q']], [/(^|\.)daum\.net$/, '다음', ['q']],
  [/(^|\.)search\.kakao\.com$/, '카카오', ['q']], [/(^|\.)bing\.com$/, 'Bing', ['q']], [/(^|\.)zum\.com$/, '줌', ['query']],
  [/(^|\.)yahoo\.[a-z.]+$/, '야후', ['p', 'q']], [/(^|\.)baidu\.com$/, '바이두', ['wd', 'word']], [/(^|\.)duckduckgo\.com$/, 'DuckDuckGo', ['q']]
];
const SNS = [[/(^|\.)kakao\.com$|(^|\.)kakao\.co\.kr$|^kakaotalk/, '카카오'], [/(^|\.)instagram\.com$/, '인스타그램'], [/(^|\.)facebook\.com$|(^|\.)fb\.com$/, '페이스북'],
  [/(^|\.)youtube\.com$|(^|\.)youtu\.be$/, '유튜브'], [/(^|\.)band\.us$/, '밴드'], [/(^|\.)t\.co$|(^|\.)twitter\.com$|(^|\.)x\.com$/, 'X(트위터)'], [/(^|\.)threads\.net$/, '스레드']];
const SITE_HOSTS = /^(www\.)?postwing\.co\.kr$/;
function parseRef(ref, siteHosts) {
  const out = { src: 'direct', engine: '', keyword: '', refHost: '', ref: '' };
  ref = String(ref || '').trim();
  if (!ref) return out;
  let u; try { u = new URL(ref); } catch (e) { return out; }
  if (!/^https?:$/.test(u.protocol)) return out;
  const host = u.hostname.toLowerCase();
  if ((siteHosts || SITE_HOSTS).test(host)) { out.src = 'internal'; out.refHost = host; out.ref = u.pathname.slice(0, 300); return out; }   // 사이트 안 이동: 쪽 주소만(뒤의 ?토큰 등은 남기지 않음)
  out.refHost = host.slice(0, 190); out.ref = ref.slice(0, 500); out.src = 'external';
  // 네이버 블로그·카페 등 검색이 아닌 네이버 하위 사이트는 외부 사이트로
  const isNaverSearch = /(^|\.)search\.naver\.com$/.test(host) || (/(^|\.)naver\.com$/.test(host) && u.searchParams.has('query') && !/^(blog|cafe|m\.blog|m\.cafe|post|smartstore|shopping)\./.test(host));
  const isDaumSearch = /(^|\.)search\.daum\.net$/.test(host) || (/(^|\.)daum\.net$/.test(host) && u.searchParams.has('q') && !/^(blog|cafe|m\.cafe)\./.test(host));
  for (const [re, name, keys] of ENGINES) {
    if (!re.test(host)) continue;
    if (name === '네이버' && !isNaverSearch) break;
    if (name === '다음' && !isDaumSearch) break;
    out.src = 'search'; out.engine = name;
    for (const k of keys) { const q = u.searchParams.get(k); if (q) { out.keyword = q.replace(/\s+/g, ' ').trim().slice(0, 100); break; } }
    return out;
  }
  for (const [re, name] of SNS) if (re.test(host)) { out.src = 'sns'; out.engine = name; return out; }
  return out;
}

/* ---------- IP 가리기: IPv4 211.234.***.12 · IPv6 앞 두 마디 + 끝 마디 ---------- */
function maskIp(ip) {
  ip = String(ip || '');
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip);
  if (m) return `${m[1]}.${m[2]}.***.${m[4]}`;
  if (ip.includes(':')) { const p = ip.split(':').filter(Boolean); return p.length >= 3 ? `${p[0]}:${p[1]}:****:${p[p.length - 1]}` : '****'; }
  return ip ? '***' : '';
}
const cleanIp = ip => String(ip || '').replace(/^::ffff:/i, '').slice(0, 45);

const SRC_NAME = { direct: '직접', search: '검색', sns: 'SNS', external: '외부 사이트', internal: '사이트 안 이동' };
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const isDay = s => /^\d{4}-\d\d-\d\d$/.test(String(s || '')) && !isNaN(new Date(s + 'T00:00:00'));
const dayMs = s => new Date(s + 'T00:00:00').getTime();

function mountVisits(app, ctx) {
  const { cfg, pool, auth } = ctx;
  const perMin = +cfg.visitPerMin || +process.env.VISIT_PER_MIN || 120;
  const hits = new Map();
  const originOk = o => !!o && ((cfg.origins || []).includes(o) || (cfg.allowLocalhost && /^http:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(o)));
  const text = express.text({ type: () => true, limit: '4kb' });
  const stats = { saved: 0, bot: 0, skipped: 0, limited: 0, badOrigin: 0 };

  /* ---------- 고객: 한 쪽 열람 기록 ---------- */
  app.post('/api/visit', (req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'" });
    const o = req.headers.origin;
    if (!originOk(o)) { stats.badOrigin++; return res.status(403).end(); }
    res.set({ 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Credentials': 'true', Vary: 'Origin' });
    next();
  }, text, (req, res, next) => {
    const ip = cleanIp(auth.ip(req)), now = Date.now(), h = hits.get(ip) || { n: 0, at: now };
    if (now - h.at > 60000) { h.n = 0; h.at = now; }
    h.n += 1; hits.set(ip, h);
    if (hits.size > 50000) hits.clear();
    if (h.n > perMin) { stats.limited++; return res.status(429).end(); }
    let b = req.body;
    if (typeof b === 'string') { try { b = JSON.parse(b || '{}'); } catch (e) { return res.status(400).end(); } }
    if (!b || typeof b !== 'object' || Array.isArray(b)) return res.status(400).end();
    let path = String(b.p == null ? '' : b.p).split(/[?#]/)[0].replace(/[\u0000-\u001f\u007f]/g, '');
    if (!path.startsWith('/')) return res.status(400).end();
    path = (path === '/' ? '/index.html' : path).slice(0, 300);   // 첫 화면(/)과 /index.html 을 같은 쪽으로
    const ua = String(req.get('user-agent') || '').slice(0, 300);
    if (!ua || BOT.test(ua)) { stats.bot++; return res.status(204).end(); }
    if (/^\/admin(\/|$)/i.test(path)) { stats.skipped++; return res.status(204).end(); }
    const u = parseUA(ua, { touch: b.t === 1 || b.t === true || b.t === '1' });
    const r = parseRef(b.r);
    const vid = /^[A-Za-z0-9_-]{8,40}$/.test(String(b.v || '')) ? String(b.v) : 'h' + crypto.createHash('sha256').update(ip + '|' + ua).digest('base64url').slice(0, 21);
    (async () => {
      let memberId = null;
      try { if (/(^|;\s*)pw_sid=/.test(req.headers.cookie || '')) { const s = await auth.readSession(req, 'member'); memberId = s ? String(s.actorId).slice(0, 40) : null; } } catch (e) { memberId = null; }
      await pool.execute('INSERT INTO visits (at, day, vid, ip, path, src, engine, keyword, ref_host, ref, device, browser, os, ua, member_id) VALUES (NOW(3), CURDATE(), ?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [vid, ip, path, r.src, r.engine, r.keyword, r.refHost, r.ref, u.device, u.browser, u.os, ua, memberId]);
      stats.saved++;
      res.status(204).end();
    })().catch(next);
  });

  /* ---------- 날짜 묶음 ---------- */
  const DIMS = [
    ['page', 'LEFT(path, 190)', ''], ['src', 'src', ''], ['engine', 'engine', "AND engine <> ''"], ['keyword', "LEFT(CONCAT(engine, ' · ', keyword), 190)", "AND keyword <> ''"],
    ['ref', 'ref_host', "AND src IN ('search','sns','external')"], ['device', 'device', ''], ['browser', 'browser', ''], ['os', 'os', ''], ['hour', "LPAD(HOUR(at), 2, '0')", '']
  ];
  async function rollup(day) {
    const conn = await pool.getConnection();
    try {
      await conn.query("SET time_zone = '+09:00'");
      await conn.beginTransaction();
      const [[t]] = await conn.execute('SELECT COUNT(*) pv, COUNT(DISTINCT vid) uv, COUNT(DISTINCT member_id) members, ? < CURDATE() AS past FROM visits WHERE day = ?', [day, day]);
      await conn.execute('DELETE FROM visit_daily_dim WHERE day = ?', [day]);
      if (Number(t.pv) > 0) {
        await conn.execute('INSERT INTO visit_daily (day, pv, uv, members, final, updated_at) VALUES (?,?,?,?,?,NOW()) ON DUPLICATE KEY UPDATE pv = VALUES(pv), uv = VALUES(uv), members = VALUES(members), final = VALUES(final), updated_at = NOW()',
          [day, t.pv, t.uv, t.members, t.past ? 1 : 0]);
        for (const [dim, expr, where] of DIMS)
          await conn.execute(`INSERT INTO visit_daily_dim (day, dim, k, pv, uv) SELECT ?, ?, ${expr} AS kk, COUNT(*), COUNT(DISTINCT vid) FROM visits WHERE day = ? ${where} GROUP BY kk`, [day, dim, day]);
      } else await conn.execute('DELETE FROM visit_daily WHERE day = ?', [day]);   // 원본이 다 지워진 날(시험 기록 지움 등)은 묶음도 비움 — 단, 180일 지난 날은 maintain 이 원본을 지우기 전에 마감해 두므로 남음
      await conn.commit();
    } catch (e) { try { await conn.rollback(); } catch (_) { /* 끊김 */ } throw e; } finally { conn.release(); }
  }
  /* 지난 날 중 아직 다 묶지 않은 날을 묶고, 180일 지난 원본을 지움 */
  async function maintain() {
    const [days] = await pool.query(`SELECT DATE_FORMAT(v.day, '%Y-%m-%d') day FROM (SELECT DISTINCT day FROM visits WHERE day < CURDATE()) v LEFT JOIN visit_daily d ON d.day = v.day WHERE d.day IS NULL OR d.final = 0`);
    for (const d of days) await rollup(d.day);
    let removed = 0;
    for (let i = 0; i < 200; i++) {
      const [r] = await pool.execute(`DELETE FROM visits WHERE day < DATE_SUB(CURDATE(), INTERVAL ${KEEP_DAYS | 0} DAY) LIMIT 5000`);
      removed += r.affectedRows; if (r.affectedRows < 5000) break;
    }
    lastMaintain = Date.now();
    return { rolled: days.length, removed };
  }
  let lastMaintain = 0, lastToday = 0, job = null;
  async function fresh() {
    if (Date.now() - lastMaintain > 10 * 60000) await maintain();
    if (Date.now() - lastToday > 20000) { const [[d]] = await pool.query("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') d"); await rollup(d.d); lastToday = Date.now(); }
  }
  function startJob(ms) {
    if (job) return;
    const run = () => maintain().catch(e => console.warn('[visits] 묶음·지우기 실패:', e && e.message));
    setTimeout(run, 15000).unref();
    job = setInterval(run, ms || 30 * 60000); job.unref();
  }

  return { rollup, maintain, fresh, startJob, stats, mountAdmin };

  /* ---------- 관리자 ---------- */
  function mountAdmin(ctx2) {
    const { needAdmin, wrap, fail } = ctx2;
    const need = needAdmin({ menu: '통계관리' });
    async function range(q) {
      const [[c]] = await pool.query(`SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') today`);
      const today = c.today, t = new Date(today + 'T00:00:00');
      const add = (n) => { const d = new Date(t); d.setDate(d.getDate() + n); return ymd(d); };
      let from = isDay(q.from) ? q.from : add(-13), to = isDay(q.to) ? q.to : today;
      if (from > to) [from, to] = [to, from];
      if (Math.round((dayMs(to) - dayMs(from)) / 86400000) > 731) { const d = new Date(to + 'T00:00:00'); d.setDate(d.getDate() - 731); from = ymd(d); }
      return { from, to, today, add };
    }

    app.get('/api/admin/visits/summary', need, wrap(async (req, res) => {
      await fresh();
      const { from, to, today, add } = await range(req.query);
      const t = new Date(today + 'T00:00:00'), dow = (t.getDay() + 6) % 7;   // 월요일 = 0
      const weekFrom = add(-dow), monthFrom = today.slice(0, 8) + '01', yest = add(-1), oldest = add(-(KEEP_DAYS - 1));
      async function block(a, b) {
        const [[s]] = await pool.execute('SELECT COALESCE(SUM(pv),0) pv, COALESCE(SUM(uv),0) uvSum FROM visit_daily WHERE day BETWEEN ? AND ?', [a, b]);
        let uv = Number(s.uvSum), approx = false;
        if (a >= oldest) { const [[u]] = await pool.execute('SELECT COUNT(DISTINCT vid) uv FROM visits WHERE day BETWEEN ? AND ?', [a, b]); uv = Number(u.uv); }
        else approx = a !== b;
        return { from: a, to: b, pv: Number(s.pv), uv, approx };
      }
      const cards = { today: await block(today, today), yesterday: await block(yest, yest), week: await block(weekFrom, today), month: await block(monthFrom, today) };
      const [[on]] = await pool.query('SELECT COUNT(DISTINCT vid) n FROM visits WHERE at > DATE_SUB(NOW(3), INTERVAL 5 MINUTE)');
      const total = await block(from, to);
      const [drows] = await pool.execute("SELECT DATE_FORMAT(day, '%Y-%m-%d') day, pv, uv, members FROM visit_daily WHERE day BETWEEN ? AND ? ORDER BY day", [from, to]);
      const map = {}; drows.forEach(r => { map[r.day] = r; });
      const days = [];
      for (let d = new Date(from + 'T00:00:00'); ymd(d) <= to; d.setDate(d.getDate() + 1)) { const k = ymd(d), r = map[k]; days.push({ day: k, pv: r ? Number(r.pv) : 0, uv: r ? Number(r.uv) : 0, members: r ? Number(r.members) : 0 }); }
      const [dims] = await pool.execute('SELECT dim, k, SUM(pv) pv, SUM(uv) uv FROM visit_daily_dim WHERE day BETWEEN ? AND ? GROUP BY dim, k ORDER BY pv DESC', [from, to]);
      const by = {}; dims.forEach(r => { (by[r.dim] = by[r.dim] || []).push({ k: r.k, pv: Number(r.pv), uv: Number(r.uv) }); });
      const top = (d, n) => (by[d] || []).slice(0, n || 20);
      const hours = Array.from({ length: 24 }, (_, i) => { const x = (by.hour || []).filter(r => +r.k === i)[0]; return x ? x.pv : 0; });
      res.json({ ok: true, today, from, to, online: Number(on.n), cards, total, days, hours,
        src: top('src', 10).map(r => Object.assign(r, { name: SRC_NAME[r.k] || r.k })), engines: top('engine', 12), keywords: top('keyword', 30), refs: top('ref', 30),
        pages: top('page', 30), devices: top('device', 5), browsers: top('browser', 12), oss: top('os', 10), keepDays: KEEP_DAYS, fullIp: req.admin.role === '대표' });
    }));

    app.get('/api/admin/visits/list', need, wrap(async (req, res) => {
      const { from, to } = await range(req.query);
      const exp = req.query.export === '1', size = exp ? 10000 : Math.min(100, Math.max(10, +req.query.size || 30)), page = exp ? 1 : Math.max(1, +req.query.page || 1);
      const where = ['v.day BETWEEN ? AND ?'], args = [from, to];
      const ipq = String(req.query.ip || '').trim().slice(0, 45);
      if (ipq) { if (!/^[0-9a-fA-F:.]+$/.test(ipq)) return fail(res, 400, 'IP 는 숫자·점(.)·콜론(:)만 적어 주십시오'); where.push('v.ip LIKE ?'); args.push(ipq.replace(/[\\%_]/g, c => '\\' + c) + '%'); }
      const q = String(req.query.q || '').trim().slice(0, 100);
      if (q) { const like = '%' + q.replace(/[\\%_]/g, c => '\\' + c) + '%'; where.push('(v.path LIKE ? OR v.ref_host LIKE ? OR v.keyword LIKE ? OR m.login_id LIKE ? OR m.box = ?)'); args.push(like, like, like, like, q.toUpperCase()); }
      if (req.query.src && SRC_NAME[req.query.src]) { where.push('v.src = ?'); args.push(req.query.src); }
      if (req.query.member === '1') where.push('v.member_id IS NOT NULL');
      const w = 'WHERE ' + where.join(' AND ');
      const [[cnt]] = await pool.execute(`SELECT COUNT(*) n FROM visits v LEFT JOIN members m ON m.id = v.member_id ${w}`, args);
      const [rows] = await pool.execute(`SELECT DATE_FORMAT(v.at, '%Y-%m-%d %H:%i:%s') at, v.ip, v.vid, v.path, v.src, v.engine, v.keyword, v.ref_host, v.ref, v.device, v.browser, v.os, m.login_id, m.box
        FROM visits v LEFT JOIN members m ON m.id = v.member_id ${w} ORDER BY v.at DESC, v.id DESC LIMIT ${size | 0} OFFSET ${((page - 1) * size) | 0}`, args);
      const full = req.admin.role === '대표';
      if (exp) await auth.audit('admin', req.admin.id, 'admin.visits.export', from + '~' + to, req, { rows: rows.length, fullIp: full });
      res.json({ ok: true, from, to, total: Number(cnt.n), page, size, fullIp: full, rows: rows.map(r => ({
        at: r.at, ip: full ? r.ip : maskIp(r.ip), vid: String(r.vid).slice(0, 6), path: r.path, src: r.src, srcName: SRC_NAME[r.src] || r.src, engine: r.engine, keyword: r.keyword,
        refHost: r.ref_host, ref: r.ref, device: r.device, browser: r.browser, os: r.os, member: r.login_id ? { loginId: r.login_id, box: r.box || '' } : null })) });
    }));
  }
}

module.exports = { mountVisits, parseUA, parseRef, maskIp, KEEP_DAYS };
