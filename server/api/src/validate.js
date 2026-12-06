/* 입력 검사 — 고객 가입 화면(web/js/join.js)·공용 규칙(PW.pwWhy)과 같은 규칙. 서버가 마지막 문지기 */
'use strict';

const ID_RE = /^[a-z0-9]{4,20}$/;
const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max || 200);
const yes = v => v === true || v === 'Y' || v === 'y' || v === 1 || v === '1' || v === 'true';
const no = v => v === false || v === 'N' || v === 'n' || v === 0 || v === '0' || v === 'false';

/* PW.pwWhy 와 같은 규칙: 6~20자, 빈칸 없음 */
function pwWhy(pw) {
  pw = String(pw == null ? '' : pw);
  if (pw.length < 6 || pw.length > 20) return '비밀번호는 6~20자로 적어 주십시오';
  if (/\s/.test(pw)) return '비밀번호에 빈칸을 넣을 수 없습니다';
  return '';
}
function loginIdWhy(id) { return ID_RE.test(id) ? '' : '아이디는 영문 소문자와 숫자만, 4자 이상 20자 이하로 적어 주십시오'; }
const digits = v => String(v || '').replace(/\D/g, '');

/* 가입 칸 검사 → {ok, why, field, value(정리된 값)} */
function registerInput(b) {
  b = b && typeof b === 'object' ? b : {};
  const bad = (field, why) => ({ ok: false, field, why });
  const kind = b.kind === 'biz' ? 'biz' : b.kind === 'person' || b.kind == null || b.kind === '' ? 'person' : null;
  if (!kind) return bad('kind', '회원 종류(개인·사업자)를 골라 주십시오');
  const v = {
    kind,
    loginId: str(b.loginId, 40).toLowerCase(),
    pw: b.pw == null ? '' : String(b.pw),
    name: str(b.name, 100),
    nameEn: str(b.nameEn, 100).toUpperCase(),
    phone: str(b.phone, 20),
    email: str(b.email, 190).toLowerCase(),
    zip: str(b.zip, 10),
    addr: str(b.addr, 300),
    pccc: kind === 'person' ? str(b.pccc, 20).toUpperCase() : '',
    bizNo: kind === 'biz' ? str(b.bizNo, 12) : '',
    manager: kind === 'biz' ? str(b.manager, 100) : '',
    managerPhone: kind === 'biz' ? digits(b.managerPhone).slice(0, 11) : '',
    ceo: kind === 'biz' ? str(b.ceo, 100) : '',
    bizName: kind === 'biz' ? str(b.bizName, 100) : '',
    bizType: kind === 'biz' ? str(b.bizType, 100) : '',
    bizItem: kind === 'biz' ? str(b.bizItem, 100) : '',
    recommender: str(b.recommender, 40),
    shops: Array.isArray(b.shops) ? b.shops.slice(0, 20).map(s => str(s, 40)).filter(Boolean) : [],
    smsOk: !no(b.smsOk),
    agreeTerms: yes(b.agreeTerms),
    agreePrivacy: yes(b.agreePrivacy)
  };
  v.kakaoOk = b.kakaoOk !== undefined ? !no(b.kakaoOk) : v.smsOk;
  v.emailOk = b.emailOk !== undefined ? !no(b.emailOk) : v.smsOk;

  let w;
  if ((w = loginIdWhy(v.loginId))) return bad('loginId', w);
  if ((w = pwWhy(v.pw))) return bad('pw', w);
  if (b.pw2 !== undefined && String(b.pw2) !== v.pw) return bad('pw2', '비밀번호가 서로 다릅니다');
  if (!v.name) return bad('name', kind === 'biz' ? '상호를 적어 주십시오' : '이름을 적어 주십시오');
  // 간편 가입(대표 지시 12/6, 직꾸 방식): 영문 이름·휴대폰은 첫 신청 전에 회원정보에서 받음 — 적었을 때만 모양 검사
  if (v.nameEn && !/^[A-Za-z][A-Za-z .'-]*$/.test(v.nameEn)) return bad('nameEn', '영문 이름은 영문자로 적어 주십시오. 예: HONG GILDONG');
  if (kind === 'biz') {
    // 간편 가입: 사업자는 등록증 파일만 받고(직원이 보고 번호·상호를 넣음) — 번호를 적었으면 모양만 검사
    if (v.bizNo && !/^\d{3}-\d{2}-\d{5}$/.test(v.bizNo)) return bad('bizNo', '사업자등록번호는 000-00-00000 모양으로 적어 주십시오');
    if (v.managerPhone && !/^01\d{8,9}$/.test(v.managerPhone)) return bad('managerPhone', '담당자 휴대폰은 010 으로 시작하는 휴대폰 번호로 적어 주십시오');
  } else if (v.pccc && !/^P\d{12}$/.test(v.pccc)) return bad('pccc', '개인통관고유부호는 P와 숫자 12자리입니다. 예: P123456789012');
  const pd = digits(v.phone);
  if (v.phone && (!/^[\d\-+ ]+$/.test(v.phone) || pd.length < 9 || pd.length > 11)) return bad('phone', '휴대폰 번호를 숫자 9자리에서 11자리로 적어 주십시오');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) return bad('email', '이메일 주소 모양이 맞지 않습니다. 예: name@example.com');
  // 간편 가입: 주소는 첫 신청 때 받음 — 적었을 때만 검사
  if (v.zip && !/^\d{5}$/.test(v.zip)) return bad('zip', '우편번호는 숫자 5자리입니다');
  if (!v.agreeTerms || !v.agreePrivacy) return bad('agree', '필수 약관 두 가지에 모두 동의해 주십시오');
  v.phoneDigits = pd;
  return { ok: true, value: v };
}

module.exports = { pwWhy, loginIdWhy, registerInput, digits, str };
