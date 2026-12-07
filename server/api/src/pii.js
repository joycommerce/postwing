/* 관리자 화면에 주는 자료의 개인정보 가리기 · 가린 값으로 돌아온 저장을 원래 값으로 되돌리기
   원칙(README 10절 표): 관리자에게 보내는 자료는 가린 값. 원래 값은
     · 회원 개인정보(휴대폰·담당자 휴대폰·통관부호·주소·주소록) — 대표가 [개인정보 보기]를 누를 때만(/api/admin/members/:id?reveal=1, 감사 기록)
     · 주문 수취인 이름·연락처·주소 — 운송장을 뽑는 업무 권한(대행종합관리)
     · 주문 수취인 통관부호 — 통관 서류를 만드는 사무 권한(대행종합관리 + 회원관리, 작업자 제외)
     · 환불 신청 계좌 — 환불을 보내는 권한(회원관리)
     · 알림 기록의 받는 번호 — 모두 가림(다시 보내기는 서버가 원래 번호로)
   화면이 가린 값을 그대로 돌려보내면(수정 팝업의 안 바꾼 칸) 서버가 원래 값으로 되돌려 저장한다 */
'use strict';
const { mask } = require('./secure');

function policyOf(who) {
  if (!who || who.kind !== 'admin') return null;
  const all = (who.perms || [])[0] === '*', has = m => all || (who.perms || []).includes(m);
  return {
    rcvContact: has('대행종합관리'),
    rcvPccc: has('대행종합관리') && has('회원관리') && who.role !== '작업자',
    refundAcct: has('회원관리'),
    memberReveal: who.role === '대표'
  };
}
const isStr = v => typeof v === 'string' && v !== '';
const tail = (v, n) => { const s = String(v || ''); return s ? '****' + s.slice(-n) : ''; };
const nameMask = v => { const s = String(v || ''); return s ? s.charAt(0) + '*'.repeat(Math.max(1, Math.min(4, s.length - 1))) : ''; };
const PCCC_RE = /P\d{12}/gi, PHONE_RE = /01\d[- ]?\d{3,4}[- ]?\d{4}/g;
function scrubText(s, pol) {
  if (typeof s !== 'string') return s;
  if (!pol.rcvPccc) s = s.replace(PCCC_RE, m => mask.pccc(m));
  if (!pol.rcvContact) s = s.replace(PHONE_RE, m => mask.phone(m));
  return s;
}
function maskAddrBook(list) {
  return Array.isArray(list) ? list.map(a => {
    if (!a || typeof a !== 'object') return a;
    const c = Object.assign({}, a);
    ['phone', 'phone2', 'tel'].forEach(k => { if (isStr(c[k])) c[k] = mask.phone(c[k]); });
    if (isStr(c.pccc)) c.pccc = mask.pccc(c.pccc);
    ['addr', 'addr1'].forEach(k => { if (isStr(c[k])) c[k] = mask.addr(c[k]); });
    ['addrDet', 'addr2'].forEach(k => { if (isStr(c[k])) c[k] = '***'; });
    return c;
  }) : list;
}
function maskReceiver(r, pol) {
  if (!r || typeof r !== 'object') return r;
  const c = Object.assign({}, r);
  if (!pol.rcvContact) {
    ['phone', 'phone2'].forEach(k => { if (isStr(c[k])) c[k] = mask.phone(c[k]); });
    ['addr', 'addr1'].forEach(k => { if (isStr(c[k])) c[k] = mask.addr(c[k]); });
    ['addrDet', 'addr2'].forEach(k => { if (isStr(c[k])) c[k] = '***'; });
    if (isStr(c.nameKo)) c.nameKo = nameMask(c.nameKo);
  }
  if (!pol.rcvPccc && isStr(c.pccc)) c.pccc = mask.pccc(c.pccc);
  return c;
}
/* row 는 이미 복사본(clone) — 바로 고쳐도 됨 */
function maskRow(coll, row, pol) {
  if (!pol || !row || typeof row !== 'object') return row;
  if (coll === 'members') {
    ['phone', 'managerPhone'].forEach(k => { if (isStr(row[k])) row[k] = mask.phone(row[k]); });
    if (isStr(row.pccc)) row.pccc = mask.pccc(row.pccc);
    if (isStr(row.addr)) row.addr = mask.addr(row.addr);
    if (row.addrBook) row.addrBook = maskAddrBook(row.addrBook);
    row.piiMasked = true;   // 화면 표시용: 가린 값이라는 표시(저장할 때 서버가 원래 값으로 되돌림)
    return row;
  }
  if (coll === 'orders') {
    if (row.receiver) row.receiver = maskReceiver(row.receiver, pol);
    if ((!pol.rcvPccc || !pol.rcvContact) && Array.isArray(row.log)) row.log = row.log.map(l => (l && typeof l === 'object' ? Object.assign({}, l, { text: scrubText(l.text, pol) }) : l));
    return row;
  }
  if (coll === 'mkOrders') { if (row.receiver) row.receiver = maskReceiver(row.receiver, pol); return row; }   // 주문 자동처리: 마켓 구매자(수취인)도 주문 수취인과 같은 규칙
  if (coll === 'refundReqs') { if (!pol.refundAcct && isStr(row.account)) row.account = tail(row.account, 4); return row; }
  if (coll === 'notices') { if (isStr(row.to)) row.to = mask.phone(row.to); return row; }
  return row;
}

/* 원래 값(raw)·가린 값(view)을 견줘 "가린 글 → 원래 글" 짝을 모음 */
function pairs(raw, view, out, d) {
  out = out || new Map(); d = d || 0;
  if (d > 6 || raw == null || view == null) return out;
  if (typeof raw === 'string' && typeof view === 'string') { if (raw !== view && view.indexOf('*') >= 0) out.set(view, raw); return out; }
  if (typeof raw !== 'object' || typeof view !== 'object') return out;
  if (Array.isArray(raw) && Array.isArray(view)) { for (let i = 0; i < Math.min(raw.length, view.length); i++) pairs(raw[i], view[i], out, d + 1); return out; }
  Object.keys(view).forEach(k => pairs(raw[k], view[k], out, d + 1));
  return out;
}
/* 인자·새 줄 안의 가린 글을 원래 글로(짝에 있는 것만) */
function unmaskDeep(v, map, d) {
  d = d || 0;
  if (!map.size || d > 8 || v == null) return v;
  if (typeof v === 'string') return v.indexOf('*') >= 0 && map.has(v) ? map.get(v) : v;
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = unmaskDeep(v[i], map, d + 1); return v; }
  if (typeof v === 'object') { Object.keys(v).forEach(k => { v[k] = unmaskDeep(v[k], map, d + 1); }); return v; }
  return v;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const plain = v => v && typeof v === 'object' && !Array.isArray(v);
/* 세 갈래 합치기: 화면이 받은 꼴(view)에서 화면이 바꾼 칸(next)만 원래 자료(raw) 위에 얹음.
   view 와 같은 칸은 raw 그대로(가린 값·화면에 안 준 칸이 덮어쓰이지 않게) */
function threeWay(raw, view, next) {
  if (same(next, view)) return raw;
  if (plain(raw) && plain(view) && plain(next)) {
    const out = {};
    Object.keys(raw).forEach(k => { if (!(k in view)) out[k] = raw[k]; });           // 화면에 안 준 칸
    new Set(Object.keys(view).concat(Object.keys(next))).forEach(k => {
      if (!(k in next)) return;                                                         // 화면이 지운 칸
      out[k] = k in view ? threeWay(raw[k], view[k], next[k]) : next[k];
    });
    return out;
  }
  if (Array.isArray(raw) && Array.isArray(view) && Array.isArray(next)) {
    const byId = a => { const m = new Map(); a.forEach((x, i) => { if (plain(x) && x.id != null) m.set(String(x.id), i); }); return m; };
    const rI = byId(raw), vI = byId(view);
    return next.map((x, i) => {
      if (plain(x) && x.id != null && vI.has(String(x.id)) && rI.has(String(x.id))) return threeWay(raw[rI.get(String(x.id))], view[vI.get(String(x.id))], x);
      if (!(plain(x) && x.id != null) && i < view.length && i < raw.length && raw.length === view.length) return threeWay(raw[i], view[i], x);
      return x;
    });
  }
  return next;
}

module.exports = { policyOf, maskRow, pairs, unmaskDeep, threeWay, scrubText };
