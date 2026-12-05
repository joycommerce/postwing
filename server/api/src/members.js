/* 회원 자료: DB 줄 ↔ 화면이 쓰는 회원 객체(PW.register 가 돌려주는 꼴과 같은 칸 이름) */
'use strict';
const { t16 } = require('./db');
const { mask } = require('./secure');

const COLS = `id, login_id, box, kind, name, name_en, phone_enc, email, pccc_enc, biz_no, ceo, biz_name, biz_type, biz_item, manager, manager_phone_enc,
  zip, addr_enc, shops, grade, balance, point, approved, approved_at, approved_by, sms_ok, kakao_ok, email_ok, memo, left_yn, left_at, left_reason, final_left,
  joined_at, last_login, pw_at`;

function makeMembers(pool, sec) {
  const dec = (r, col, aad) => { try { return sec.dec(r[col], aad); } catch (e) { return ''; } };
  /* opt.reveal: 가리지 않은 값(본인 양식 채우기·대표 열람) · opt.admin: 관리자 메모 등 관리자만 보는 칸 */
  function toPW(r, opt) {
    opt = opt || {};
    const phone = dec(r, 'phone_enc', 'members.phone'), pccc = dec(r, 'pccc_enc', 'members.pccc'), addr = dec(r, 'addr_enc', 'members.addr'), mph = dec(r, 'manager_phone_enc', 'members.manager_phone');
    const m = {
      id: r.id, loginId: r.login_id, box: r.box, name: r.name, nameEn: r.name_en,
      phone: opt.reveal ? phone : mask.phone(phone), email: r.email, kind: r.kind, bizNo: r.biz_no,
      pccc: opt.reveal ? pccc : mask.pccc(pccc), zip: r.zip, addr: opt.reveal ? addr : mask.addr(addr),
      grade: r.grade, balance: Number(r.balance), point: Number(r.point), joined: t16(r.joined_at),
      addrBook: [], inquiries: [], coupons: [],
      manager: r.manager, managerPhone: opt.reveal ? mph : mask.phone(mph), shops: r.shops || [],
      ceo: r.ceo, bizName: r.biz_name, bizType: r.biz_type, bizItem: r.biz_item,
      smsOk: !!r.sms_ok, kakaoOk: !!r.kakao_ok, emailOk: !!r.email_ok,
      approved: !!r.approved, left: !!r.left_yn, leftAt: t16(r.left_at), leftReason: r.left_reason, finalLeft: !!r.final_left,
      lastLogin: t16(r.last_login), pwAt: t16(r.pw_at),
      masked: !opt.reveal       // true 면 phone·pccc·addr·managerPhone 은 가린 값 — 이 값을 그대로 다시 저장하면 안 됨
    };
    if (opt.admin) { m.memo = r.memo || ''; m.approvedAt = t16(r.approved_at); m.approvedBy = r.approved_by || ''; }
    return m;
  }
  async function byId(id, conn) {
    const [rows] = await (conn || pool).execute(`SELECT ${COLS} FROM members WHERE id = ?`, [id]);
    return rows[0] || null;
  }
  async function coupons(memberId) {
    const [rows] = await pool.execute('SELECT id, def_id, name, kind, value, src, issued_at, expires, used_at, order_id, cancelled FROM member_coupons WHERE member_id = ? ORDER BY issued_at', [memberId]);
    return rows.map(c => ({ id: c.id, defId: c.def_id, name: c.name, kind: c.kind, value: Number(c.value), src: c.src, issuedAt: t16(c.issued_at), expires: c.expires || '', usedAt: t16(c.used_at), orderId: c.order_id, cancelled: !!c.cancelled }));
  }
  return { COLS, toPW, byId, coupons };
}

module.exports = { makeMembers };
