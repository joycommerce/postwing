/* 2단계 길: 화면의 PW.* 업무 함수를 서버에서 실행 · 자료 받기
   GET  /api/pw/rev                      자료 번호(바뀌었는지 보기 — 화면이 몇 초마다 부름)
   GET  /api/pw/state?scope=member|admin 보일 자료 전체(고객: 자기 것 + 공개 자료 / 관리자: 전부) + 누구인지 + 부를 수 있는 함수 이름
   POST /api/pw/call {scope, fn, args}   업무 함수 실행(권한 표 검사) → {ok, result, props, changes, rev}
   POST /api/pw/save {scope, items, kv}  화면이 직접 고친 건 저장(PW.save) → 같은 꼴 */
'use strict';
const P = require('./pwperms');

function mountPw(app, ctx) {
  const { pool, auth, engine, wrap, fail } = ctx;

  async function permsOf(a) {
    if (a.role === '대표') return ['*'];
    const [rows] = await pool.execute('SELECT menu FROM admin_role_perms WHERE role = ?', [a.role]);
    return rows.map(x => x.menu);
  }
  /* 누구인지: scope 가 admin 이면 관리자 쿠키만, 아니면 고객 쿠키만 본다(한 브라우저에 둘 다 있어도 섞지 않음) */
  async function whoOf(req, scope) {
    if (scope === 'admin') {
      const s = await auth.readSession(req, 'admin');
      const [rows] = s ? await pool.execute('SELECT id, login_id, name, role, use_yn FROM admins WHERE id = ?', [s.actorId]) : [[]];
      const a = rows[0];
      if (!a || !a.use_yn) return { kind: 'guest' };
      return { kind: 'admin', id: a.id, loginId: a.login_id, name: a.name, role: a.role, perms: await permsOf(a) };
    }
    const s = await auth.readSession(req, 'member');
    if (!s) return { kind: 'guest' };
    const [rows] = await pool.execute('SELECT id, name, approved, left_yn FROM members WHERE id = ?', [s.actorId]);
    const m = rows[0];
    if (!m || !m.approved || m.left_yn) return { kind: 'guest' };
    return { kind: 'member', id: m.id, name: m.name };
  }
  function callable(who) {
    if (who.kind === 'admin') return Object.keys(P.ADMIN_FN).filter(fn => P.adminCan(who.perms, fn).ok);
    if (who.kind === 'member') return Object.keys(P.CUSTOMER);
    return Object.keys(P.GUEST);
  }
  const scopeOf = v => (v === 'admin' ? 'admin' : 'member');
  const pub = who => ({ kind: who.kind, id: who.id || null, name: who.name || '', role: who.role || '', perms: who.perms || [], calls: callable(who) });

  app.get('/api/pw/rev', wrap(async (req, res) => res.json({ ok: true, rev: await engine.currentRev() })));

  app.get('/api/pw/state', wrap(async (req, res) => {
    const who = await whoOf(req, scopeOf(req.query.scope));
    const out = await engine.read((PW, rev) => ({ rev, db: engine.viewDb(who) }));
    if (who.kind === 'admin' && req.query.boot === '1') await auth.audit('admin', who.id, 'admin.state.read', 'pw_state', req);
    res.json({ ok: true, rev: out.rev, who: pub(who), db: out.db });
  }));

  function done(res, who, r) {
    const v = r.result || {};
    res.json({ ok: true, result: v.value === undefined ? null : v.value, props: v.props || {}, changes: r.changes, rev: r.rev });
  }
  function denied(res, e) {
    if (e && e.deny) return fail(res, 403, e.why, { denied: true });
    throw e;
  }

  app.post('/api/pw/call', wrap(async (req, res) => {
    const b = req.body || {}, fn = String(b.fn || ''), who = await whoOf(req, scopeOf(b.scope));
    if (!/^[A-Za-z][A-Za-z0-9_]{0,60}$/.test(fn)) return fail(res, 400, '기능 이름이 맞지 않습니다');
    if (who.kind === 'admin') { const c = P.adminCan(who.perms, fn); if (!c.ok) { await auth.audit('admin', who.id, 'pw.call.denied', fn, req); return fail(res, 403, c.why, { denied: true }); } }
    else if (who.kind === 'member') { if (!P.CUSTOMER[fn]) { await auth.audit('member', who.id, 'pw.call.denied', fn, req); return fail(res, 403, '고객 화면에서 부를 수 없는 기능입니다 (' + fn + ')', { denied: true }); } }
    else if (!P.GUEST[fn]) return fail(res, 401, '로그인이 필요합니다', { denied: true });
    try { done(res, who, await engine.call(who, fn, Array.isArray(b.args) ? b.args : [])); }
    catch (e) { if (e && e.deny && who.kind !== 'guest') await auth.audit(who.kind, who.id, 'pw.call.denied', fn, req, { why: e.why }); denied(res, e); }
  }));

  app.post('/api/pw/save', wrap(async (req, res) => {
    const b = req.body || {}, who = await whoOf(req, scopeOf(b.scope));
    if (who.kind === 'guest') return fail(res, 401, '로그인이 필요합니다', { denied: true });
    try { done(res, who, await engine.save(who, Array.isArray(b.items) ? b.items : [], Array.isArray(b.kv) ? b.kv : [])); }
    catch (e) { if (e && e.deny) await auth.audit(who.kind, who.id, 'pw.save.denied', '', req, { why: e.why }); denied(res, e); }
  }));
}

module.exports = { mountPw };
