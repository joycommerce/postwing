/* 세션(httpOnly·Secure·SameSite 쿠키 + DB 표 sessions) · 로그인 실패 제한 · 감사 기록 */
'use strict';
const { newToken } = require('./secure');

const COOKIE = { member: 'pw_sid', admin: 'pw_asid' };

function parseCookies(h) {
  const out = {};
  // 12/7 보안: 깨진 % 글자가 든 쿠키도 500 이 아니라 "없는 쿠키"로(decodeURIComponent 오류를 삼킴)
  String(h || '').split(';').forEach(p => { const i = p.indexOf('='); if (i > 0) { const v = p.slice(i + 1).trim(); let d; try { d = decodeURIComponent(v); } catch (e) { d = ''; } out[p.slice(0, i).trim()] = d; } });
  return out;
}

function makeAuth(cfg, pool, sec) {
  function cookieStr(name, val, maxAgeSec) {
    const a = [`${name}=${val}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAgeSec}`];
    if (cfg.cookieSecure) a.push('Secure');
    if (cfg.cookieDomain) a.push('Domain=' + cfg.cookieDomain);
    return a.join('; ');
  }
  const ip = req => String(req.ip || req.socket.remoteAddress || '').slice(0, 45);

  async function audit(actorType, actorId, action, target, req, detail) {
    await pool.execute('INSERT INTO audit_log (actor_type, actor_id, action, target, ip, detail) VALUES (?,?,?,?,?,?)',
      [actorType, actorId || null, action, target || null, req ? ip(req) : null, detail ? JSON.stringify(detail) : null]);
  }

  async function startSession(res, req, type, actorId) {
    const token = newToken(), hours = type === 'admin' ? cfg.adminHours : cfg.memberHours;
    await pool.execute('INSERT INTO sessions (token_hash, actor_type, actor_id, created_at, last_seen, expires_at, ip, ua) VALUES (?,?,?,NOW(),NOW(),DATE_ADD(NOW(), INTERVAL ? HOUR),?,?)',
      [sec.tokenHash(token), type, actorId, hours, ip(req), String(req.get('user-agent') || '').slice(0, 255)]);
    res.append('Set-Cookie', cookieStr(COOKIE[type], token, hours * 3600));
  }
  async function endSession(res, req, type) {
    const t = parseCookies(req.headers.cookie)[COOKIE[type]];
    if (t) await pool.execute('DELETE FROM sessions WHERE token_hash = ?', [sec.tokenHash(t)]);
    res.append('Set-Cookie', cookieStr(COOKIE[type], '', 0));
  }
  async function endAllSessions(type, actorId, exceptReq) {
    const keep = exceptReq ? parseCookies(exceptReq.headers.cookie)[COOKIE[type]] : null;
    if (keep) await pool.execute('DELETE FROM sessions WHERE actor_type = ? AND actor_id = ? AND token_hash <> ?', [type, actorId, sec.tokenHash(keep)]);
    else await pool.execute('DELETE FROM sessions WHERE actor_type = ? AND actor_id = ?', [type, actorId]);
  }
  /* 쿠키 → 세션 줄. 쓸 때마다 만료를 뒤로 밀고(10분에 한 번만 씀) 지난 것은 지움 */
  async function readSession(req, type) {
    const t = parseCookies(req.headers.cookie)[COOKIE[type]];
    if (!t || t.length > 100) return null;
    const h = sec.tokenHash(t);
    const [rows] = await pool.execute('SELECT actor_id, expires_at < NOW() AS expired, last_seen < DATE_SUB(NOW(), INTERVAL 10 MINUTE) AS stale FROM sessions WHERE token_hash = ? AND actor_type = ?', [h, type]);
    const s = rows[0];
    if (!s) return null;
    if (s.expired) { await pool.execute('DELETE FROM sessions WHERE token_hash = ?', [h]); return null; }
    if (s.stale) await pool.execute('UPDATE sessions SET last_seen = NOW(), expires_at = DATE_ADD(NOW(), INTERVAL ? HOUR) WHERE token_hash = ?', [type === 'admin' ? cfg.adminHours : cfg.memberHours, h]);
    return { actorId: s.actor_id };
  }

  /* 로그인 실패 제한: 같은 아이디가 창(15분) 안에서 마지막 성공 뒤 cfg.loginMaxFail 번 틀리면 막음. 같은 IP 도 따로 셈 */
  async function lockWhy(scope, loginId, req) {
    const w = cfg.loginWindowMin;
    const [[a]] = await pool.execute(
      `SELECT COUNT(*) n, MAX(at) last FROM login_attempts WHERE scope = ? AND login_id = ? AND ok = 0 AND at > DATE_SUB(NOW(3), INTERVAL ? MINUTE)
         AND at > COALESCE((SELECT MAX(at) FROM login_attempts x WHERE x.scope = ? AND x.login_id = ? AND x.ok = 1), '1970-01-01')`,
      [scope, loginId, w, scope, loginId]);
    if (a.n >= cfg.loginMaxFail) return `비밀번호를 ${cfg.loginMaxFail}번 틀려 ${w}분 동안 로그인할 수 없습니다. 잠시 뒤 다시 해 주십시오`;
    const [[b]] = await pool.execute('SELECT COUNT(*) n FROM login_attempts WHERE ip = ? AND ok = 0 AND at > DATE_SUB(NOW(3), INTERVAL ? MINUTE)', [ip(req), w]);
    if (b.n >= cfg.loginIpMaxFail) return `이 곳에서 로그인 실패가 많아 ${w}분 동안 막았습니다. 잠시 뒤 다시 해 주십시오`;
    return '';
  }
  async function recordAttempt(scope, loginId, req, ok) {
    await pool.execute('INSERT INTO login_attempts (scope, login_id, ip, ok, at) VALUES (?,?,?,?,NOW(3))', [scope, loginId, ip(req), ok ? 1 : 0]);
  }

  return { startSession, endSession, endAllSessions, readSession, lockWhy, recordAttempt, audit, ip };
}

module.exports = { makeAuth, parseCookies, COOKIE };
