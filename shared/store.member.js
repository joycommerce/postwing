/* 포스트윙 공용 자료 — 회원 확장: 등급 칸·쿠폰·포인트·탈퇴·쪽지·무통장 자동확인 (store.js 뒤에 자동으로 불림)
   회원에 얹는 칸: coupons[] · left/leftAt/leftReason/finalLeft · approved · lastLogin · memo · smsOk/kakaoOk/emailOk
                   managerPhone(담당자 휴대폰 — 사업자 회원의 전화가 대표번호(02 등)일 때 알림을 받는 번호. 알림 쪽 PW.noticePhone 이 읽음)
   db 에 얹는 칸 : coupons(쿠폰 정의=이벤트) · points(포인트 장부) · bankIn(은행 입금 내역) · noteTpls(쪽지 문구 보관함) · taxDocs(세무정산 발행 기록) */
(function (root) {
  'use strict';
  var PW = root.PW;
  var U = PW._;

  var ISSUE = { SIGNUP: '회원가입 이벤트', EVENT: '이벤트 발급', ADMIN: '관리자 발급', GRADEUP: '회원등업 쿠폰발급' };
  var KIND = { FIXED: '배송비 할인(정액)', RATE: '배송비 할인(정률)' };
  var BANK_STATE = { '1': '미확인', '2': '완료', '3': '수동처리', '4': '보류', '5': '취소' };
  PW.COUPON_ISSUE = ISSUE; PW.COUPON_KIND = KIND; PW.BANK_STATE = BANK_STATE;

  function addDays(dateStr, n) {
    var d = new Date(String(dateStr).slice(0, 10) + 'T12:00:00'); d.setDate(d.getDate() + (+n || 0));
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  PW.addDays = addDays;

  function fillMember(m) {
    if (m.coupons === undefined) m.coupons = [];
    if (m.left === undefined) { m.left = false; m.leftAt = ''; m.leftReason = ''; m.finalLeft = false; }
    if (m.approved === undefined) m.approved = true;
    if (m.lastLogin === undefined) m.lastLogin = '';
    if (m.memo === undefined) m.memo = '';
    if (m.smsOk === undefined) m.smsOk = true;
    if (m.kakaoOk === undefined) m.kakaoOk = true;
    if (m.emailOk === undefined) m.emailOk = true;
    if (m.point === undefined) m.point = 0;
    if (m.managerPhone === undefined) m.managerPhone = '';
    m.addrBook = m.addrBook || []; m.inquiries = m.inquiries || [];
  }

  PW.ensure(function (db) {
    db.points = db.points || [];
    db.coupons = db.coupons || [];
    db.bankIn = db.bankIn || [];
    db.noteTpls = db.noteTpls || [];
    db.refundReqs = db.refundReqs || [];
    db.members.forEach(fillMember);
    // 등급 칸: 아름의 배송건수 구간(from~to)·구매수수료·포인트적립·등업쿠폰·사용여부
    // 등업쿠폰은 설정 화면(환경설정 > 회원등급관리)이 쓰는 couponAmt/couponCnt 한 칸만 읽는다. 옛 칸(upCouponAmt/upCouponQty)이 있으면 처음 한 번 옮겨 담음
    var DEF = { 1: { pointRate: 0, amt: 0, cnt: 0 }, 2: { pointRate: 1, amt: 1000, cnt: 1 }, 3: { pointRate: 2, amt: 2000, cnt: 1 } };
    (db.settings.grades || []).forEach(function (g) {
      var d = DEF[g.no] || { pointRate: 0, amt: 0, cnt: 0 };
      if (g.pointRate === undefined) g.pointRate = d.pointRate;
      if (g.couponAmt === undefined) g.couponAmt = g.upCouponAmt != null ? +g.upCouponAmt || 0 : d.amt;
      if (g.couponCnt === undefined) g.couponCnt = g.upCouponQty != null ? +g.upCouponQty || 0 : d.cnt;
      if (g.use === undefined) g.use = true;
    });
    if (!db.couponCodeSeeded) { // 고객 화면의 쿠폰 번호 등록 시험용(한 번만)
      db.couponCodeSeeded = true;
      var mkDef = function (id, code, name, kind, value, limit) { return { id: id, code: code, limit: limit, regCount: 0, name: name, src: 'EVENT', kind: kind, value: value, qty: 1, from: '2026-11-01', to: '2027-12-31', days: 60, use: 'Y', target: { type: 'all' }, created: PW.now(), issuedCount: 0, issuedTo: {} }; };
      if (!db.coupons.some(function (c) { return c.code === 'WELCOME2026'; })) db.coupons.push(mkDef('ev_welcome', 'WELCOME2026', '신규 가입 환영 쿠폰', 'FIXED', 3000, 0));
      if (!db.coupons.some(function (c) { return c.code === 'POSTWING10'; })) db.coupons.push(mkDef('ev_pw10', 'POSTWING10', '배송비 10% 할인 쿠폰', 'RATE', 10, 100));
    }
    if (!db._inqCatFix) { // 시험 자료의 문의 머릿글 '배송'은 게시판 머릿글 선택지에 없는 낱말 → '신청·입고'로(한 번만, 그 시험 글만)
      db._inqCatFix = true;
      db.members.forEach(function (m) { (m.inquiries || []).forEach(function (q) { if (q.cat === '배송' && q.title === '샌들 박스를 빼고 보내 주실 수 있나요?') q.cat = '신청·입고'; }); });
    }
    if (!db._mgrPhoneSeed) { // 시험 자료의 사업자 회원(대표번호 02)에 담당자 휴대폰을 한 번 넣어 둠 — 처음 만든 시험 자료에서만(쓰던 자료의 회원 정보는 건드리지 않음)
      db._mgrPhoneSeed = true;
      if (!db.rev) db.members.forEach(function (m) { if (m.id === 'm3' && m.loginId === 'mono' && !m.managerPhone && !/^01\d/.test(String(m.phone || '').replace(/\D/g, ''))) m.managerPhone = '010-5550-0103'; });
    }
    if (db.memberSeeded) return;
    db.memberSeeded = true;
    var ago = U.ago;
    // 가짜 시험 자료: 탈퇴 회원 1명, 포인트·쿠폰, 이벤트 쿠폰, 은행 입금 줄, 쪽지 문구
    var left = { id: 'm6', loginId: 'test6', box: 'PW1006', name: '정하늘', nameEn: 'JUNG HANEUL', phone: '010-3345-8821', email: 'haneul@example.com', kind: 'person', bizNo: '', pccc: 'P250011002233', zip: '06236', addr: '서울 강남구 테헤란로 152, 1203호', grade: 1, balance: 0, point: 0, joined: ago(60, 11), addrBook: [], inquiries: [] };
    fillMember(left); left.left = true; left.leftAt = ago(3, 15); left.leftReason = '회원 요청';
    db.members.push(left);
    db.members.forEach(function (m, i) { if (!m.lastLogin && !m.left) m.lastLogin = ago(i % 5, 9 + i, 10); });
    var m1 = db.members.filter(function (m) { return m.id === 'm1'; })[0], m3 = db.members.filter(function (m) { return m.id === 'm3'; })[0];
    if (m3) { m3.point = 3000; db.points.push({ id: U.uid('pt'), at: ago(5, 10), memberId: 'm3', amount: 3000, balance: 3000, memo: '가입 감사 적립', by: '관리자' }); }
    if (m1) m1.coupons.push({ id: U.uid('cp'), defId: '', name: '첫 주문 감사 쿠폰', kind: 'FIXED', value: 1000, src: 'ADMIN', issuedAt: ago(4, 11), expires: addDays(PW.today(), 56), usedAt: '', orderId: '', cancelled: false });
    db.coupons.push({ id: 'ev1', name: '회원가입 이벤트', src: 'SIGNUP', kind: 'FIXED', value: 1000, qty: 5, from: '2023-07-05', to: '2023-08-31', days: 60, use: 'N', target: { type: 'new' }, created: ago(30), issuedCount: 0, issuedTo: {} });
    var par = db.members.filter(function (m) { return m.id === 'm4'; })[0];
    if (par && !db.members.some(function (m) { return (m.inquiries || []).length; })) {
      par.inquiries.push({ id: 'iq' + Date.now().toString(36), at: ago(1, 14, 20), cat: '신청·입고', title: '샌들 박스를 빼고 보내 주실 수 있나요?', text: '샌들 박스를 제거하고 포장해 주시면 부피가 줄 것 같은데 가능한지 궁금합니다.', answer: '' });
    }
    var req = db.depositReqs.filter(function (r) { return r.state === 'WAIT'; })[0];
    var acct = (db.settings.company || {}).bank || '기업은행 000-000000-00-000';
    db.bankIn.push({ id: U.uid('bk'), at: ago(0, 10, 40), account: acct, depositor: req ? req.depositor : '이준호', amount: req ? req.amount : 50000, state: '1', doneAt: '', reqId: '' });
    db.bankIn.push({ id: U.uid('bk'), at: ago(0, 9, 5), account: acct, depositor: '김민지', amount: 30000, state: '1', doneAt: '', reqId: '' });
    db.bankIn.push({ id: U.uid('bk'), at: ago(2, 16, 30), account: acct, depositor: '홍길동', amount: 24160, state: '1', doneAt: '', reqId: '' });
    db.bankIn.push({ id: U.uid('bk'), at: ago(3, 11, 15), account: acct, depositor: '박서연', amount: 100000, state: '4', doneAt: ago(3, 12), reqId: '' });
    db.noteTpls.push({ id: U.uid('nt'), title: '휴무 안내', text: '센터 휴무로 입고·출고가 쉬는 날이 있습니다. 일정은 공지사항을 확인해 주십시오.' });
    db.noteTpls.push({ id: U.uid('nt'), title: '서비스 점검 안내', text: '오늘 밤 서비스 점검이 있습니다. 점검 중에는 신청과 결제가 어렵습니다.' });
  });

  /* ---------- 공통 도우미 ---------- */
  PW.grade = function (no) { return (PW.db.settings.grades || []).filter(function (g) { return g.no === no; })[0]; };
  /* 등급 이름은 고객·관리자 화면 모두 이 함수 하나로(아름 표기): 이름이 'N레벨' 이면 그대로, 따로 지은 이름이면 '이름(N레벨)' */
  PW.gradeName = function (no) {
    no = +no || 1; var g = PW.grade(no), lv = no + '레벨', nm = g ? String(g.name || '').trim() : '';
    return !nm || nm === lv ? lv : /레벨/.test(nm) ? nm : nm + '(' + lv + ')';
  };
  PW.gradeOn = function (g) { return !!g && g.use !== 'N' && g.use !== false && g.use !== 0 && g.use !== '0'; };   // 사용안함 등급 거르기(설정은 true/false, 옛 자료는 'Y'/'N')
  PW.usedGrades = function () { return (PW.db.settings.grades || []).filter(PW.gradeOn); };
  /* 그 등급의 등업쿠폰 {amt 금액, cnt 장수} — 설정 화면이 저장하는 칸(couponAmt/couponCnt) */
  PW.gradeCoupon = function (g) {
    if (!g || typeof g !== 'object') g = PW.grade(+g); if (!g) return { amt: 0, cnt: 0 };
    return { amt: +(g.couponAmt != null ? g.couponAmt : g.upCouponAmt) || 0, cnt: +(g.couponCnt != null ? g.couponCnt : g.upCouponQty) || 0 };
  };
  /* 알림은 store.notify.js 의 문구 틀로 한 번만. 그 파일 없이 쓸 때만 쪽지로 대신 남김 */
  function tell(memberId, code, vars, opt, title, text, from) {
    if (PW.sendNotice && PW.notifyTpl && PW.notifyTpl(code)) return PW.sendNotice(memberId, code, vars, opt);
    if (title) pushNote(memberId, title, text, from);
    return { ok: !!title };
  }
  PW.activeMembers = function () { return PW.db.members.filter(function (m) { return !m.left; }); };

  /* ---------- 쪽지 ---------- */
  /* 회원 알림함(notices)에 글 한 건 넣음. 고객 알림함(inbox)에 '[제목] 내용' 으로 보임 */
  /* 5차: 여섯째 인자 opt {html} — 꾸민 글(편집기 HTML)을 PW.safeHtml 로 걸러 쪽지의 html 칸에 함께 남긴다(text 는 글자만 그대로). 돌려줌 {ok, id} */
  PW.sendNote = function (memberId, title, text, from, orderId, opt) {
    var m = PW.member(memberId); if (!m) return { ok: false, why: '회원 없음' };
    if (!String(title || '').trim()) return { ok: false, why: '제목을 적어 주십시오' };
    var n = pushNote(memberId, title, text, from, orderId, opt);
    PW.save(); return { ok: true, id: n.id };
  };
  /* 고객 알림함(db.notices)에 쪽지 한 건: kind 'note', title, text(본문만) */
  function pushNote(memberId, title, text, from, orderId, opt) {
    var m = PW.member(memberId) || {}, html = opt && opt.html != null && String(opt.html).trim() ? (PW.safeHtml ? PW.safeHtml(String(opt.html)) : '') : '';
    if (html && !String(text || '').trim()) text = html.replace(/<br\s*\/?>|<\/p>|<\/div>|<\/li>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim();   // 글자만 본문이 비면 꾸민 글에서 뽑음(알림함 목록·검색용)
    if (PW.fillText) { title = PW.fillText(title, memberId, orderId); text = PW.fillText(text, memberId, orderId); }   // 쪽지 글의 #{이름}·#{사서함} 등을 그 회원 값으로
    PW.db.notices.push({ id: U.uid('n'), at: PW.now(), memberId: memberId, orderId: orderId || null, tpl: '', kind: 'note', title: title, text: text || '', from: from || '관리자', read: false,
      code: 'NOTE', name: title, channel: '쪽지', to: m.phone || '', state: '보내지 않음', result: '쪽지(알림함에만 남김)', cost: 0, by: from || '관리자' });
    var made = PW.db.notices[PW.db.notices.length - 1]; if (html) made.html = html;
    return made;
  }
  /* 쪽지와 알림 가르기: 쪽지는 kind 'note' 만(PW.sendNote 로 보낸 글), 그 밖은 전부 알림. 고객 쪽지함·알림함, 관리자 알림메시지 화면이 같이 씀 */
  PW.isNote = function (n) { return !!n && n.kind === 'note'; };
  PW.myNotes = function (memberId) { return PW.db.notices.filter(function (n) { return n.memberId === memberId && !n.hidden && PW.isNote(n); }); };
  PW.myNotices = function (memberId) { return PW.db.notices.filter(function (n) { return n.memberId === memberId && !n.hidden && !PW.isNote(n); }); };
  /* 고객이 알림을 지움: 자료는 남기고 hidden. 관리자 알림메시지 화면에는 '고객 삭제'로 보임 */
  PW.hideNotice = function (id) {
    var n = PW.db.notices.filter(function (x) { return x.id === id; })[0]; if (!n) return { ok: false, why: '알림 없음' };
    n.hidden = true; n.hiddenAt = PW.now(); PW.save(); return { ok: true };
  };
  /* gradeNo 0 = 회원 전체 */
  PW.sendNoteToGroup = function (gradeNo, title, text, from, opt) {
    var list = PW.activeMembers().filter(function (m) { return !gradeNo || m.grade === +gradeNo; });
    if (!String(title || '').trim()) return { ok: false, why: '제목을 적어 주십시오' };
    if (!list.length) return { ok: false, why: '받을 회원이 없습니다' };
    list.forEach(function (m) { pushNote(m.id, title, text, from, null, opt); });
    PW.save(); return { ok: true, count: list.length };
  };

  /* ---------- 회원 정보 ---------- */
  PW.updateMember = function (memberId, patch, actor) {
    var m = PW.member(memberId); if (!m) return { ok: false, why: '회원 없음' };
    /* 9차(s2): 잔액·포인트·쿠폰은 장부가 남는 기능(예치금 적립/차감·포인트·쿠폰 발급)으로만, 아이디·id 는 바꾸지 않음(사서함은 아름처럼 관리자가 고침) — 넘어와도 버림 */
    patch = Object.assign({}, patch || {}); ['id', 'balance', 'point', 'coupons', 'loginId', 'pwHash', 'created'].forEach(function (k) { delete patch[k]; });
    /* 회원정보 수정 필수(대표 지시 12/6 간편 가입): 고객 본인은 영문 이름·휴대폰만 필수. 관리자는 빈 칸으로 둘 수 있음(간편 가입 회원의 다른 칸을 고칠 때 막히지 않게).
       사업자번호·통관부호·우편번호는 적었을 때만 모양 검사 */
    var self = actor === '회원';
    if (patch.nameEn !== undefined) {
      var ne = String(patch.nameEn || '').trim();
      if (!ne && self) return { ok: false, why: '영문 이름을 적어 주십시오' };
      if (ne && !/^[A-Za-z][A-Za-z .'-]*$/.test(ne)) return { ok: false, why: '영문 이름은 영문자로 적어 주십시오. 예: HONG GILDONG' };
    }
    if (patch.bizNo !== undefined && String(patch.bizNo).trim() && !/^\d{3}-?\d{2}-?\d{5}$/.test(String(patch.bizNo).trim())) return { ok: false, why: '사업자등록번호는 000-00-00000 모양으로 적어 주십시오' };
    if (patch.pccc !== undefined && String(patch.pccc).trim() && !/^P\d{12}$/i.test(String(patch.pccc).trim())) return { ok: false, why: '개인통관고유부호는 P와 숫자 12자리입니다. 예: P123456789012' };
    if (patch.zip !== undefined && String(patch.zip).trim() && !/^\d{5}$/.test(String(patch.zip).trim())) return { ok: false, why: '우편번호는 숫자 5자리입니다' };
    if (patch.phone !== undefined) {
      var ph = PW.norm(patch.phone), phd = String(patch.phone || '').replace(/\D/g, '');
      if (!ph && self) return { ok: false, why: '휴대폰 번호를 적어 주십시오' };
      if (ph && (phd.length < 9 || phd.length > 11)) return { ok: false, why: '휴대폰 번호를 숫자 9자리에서 11자리로 적어 주십시오' };
      if (ph && PW.db.members.some(function (x) { return x.id !== m.id && PW.norm(x.phone) === ph; })) return { ok: false, why: '이미 있는 휴대폰 번호입니다' };
    }
    if (patch.box !== undefined) {
      var bx = PW.norm(patch.box);
      if (!bx) return { ok: false, why: '사서함 번호를 적어 주십시오' };
      if (PW.db.members.some(function (x) { return x.id !== m.id && PW.norm(x.box) === bx; })) return { ok: false, why: '이미 쓰는 사서함 번호입니다' };
      patch.box = bx;
    }
    if (patch.name !== undefined && !String(patch.name).trim()) return { ok: false, why: '이름을 적어 주십시오' };
    if (patch.pw !== undefined && patch.pw !== '' && PW.pwWhy(patch.pw)) return { ok: false, why: PW.pwWhy(patch.pw) };
    if (patch.managerPhone !== undefined && String(patch.managerPhone).trim() && !/^01\d{8,9}$/.test(String(patch.managerPhone).replace(/\D/g, ''))) return { ok: false, why: '담당자 휴대폰은 010 으로 시작하는 휴대폰 번호로 적어 주십시오' };
    // 등급이 바뀌면 등급 변경 길(PW.upgradeMember)로 — 회원정보 수정 팝업에서 바꿔도 목록 [등급변경]과 같은 알림(올림 = 회원등업 알림, 내림 = 쪽지)이 나간다. patch.gradeNotify === false 면 알림 없이 값만
    var gradeTo = patch.grade !== undefined && +patch.grade !== +m.grade && PW.grade(+patch.grade) ? +patch.grade : null, quiet = patch.gradeNotify === false;
    Object.keys(patch).forEach(function (k) { if (k === 'gradeNotify' || (k === 'grade' && gradeTo != null && !quiet)) return; m[k] = k === 'grade' ? +patch[k] || patch[k] : patch[k]; });
    var res = { ok: true };
    if (gradeTo != null && !quiet) { var up = PW.upgradeMember(m.id, gradeTo, actor || '관리자', {}); res.gradeChanged = !!(up && up.ok); res.before = up && up.before; res.grade = up && up.grade; }
    PW.save(); return res;
  };
  PW.leaveMember = function (memberId, reason, actor) {
    var m = PW.member(memberId); if (!m) return { ok: false, why: '회원 없음' };
    if (m.left) return { ok: false, why: '이미 탈퇴한 회원입니다' };
    if ((+m.balance || 0) > 0) return { ok: false, why: '예치금 잔액 ' + PW.won(m.balance) + '이 남아 있습니다. 예치금 환불(또는 차감) 뒤 탈퇴할 수 있습니다' };   // 9차(s7)
    m.left = true; m.leftAt = PW.now(); m.leftReason = reason || ''; m.leftBy = actor || '관리자'; PW.save(); return { ok: true };
  };
  PW.restoreMember = function (memberId, actor) {
    var m = PW.member(memberId); if (!m || !m.left) return { ok: false, why: '탈퇴 회원이 아닙니다' };
    if (m.finalLeft) return { ok: false, why: '최종 탈퇴한 회원은 복구할 수 없습니다' };
    m.left = false; m.leftAt = ''; m.leftReason = ''; PW.save(); return { ok: true };
  };
  PW.finalLeaveMember = function (memberId, actor) {
    var m = PW.member(memberId); if (!m || !m.left) return { ok: false, why: '탈퇴 회원이 아닙니다' };
    m.finalLeft = true; PW.save(); return { ok: true };
  };
  /* 로그인: 탈퇴 회원은 막고, 들어오면 마지막 접속일을 남김.
     PW.login(아이디, 비밀번호) — 둘째 인자를 주면 비밀번호를 검사한다(틀리면 null, 까닭은 PW.login.why). 고객 로그인 화면은 반드시 비밀번호를 함께 넘긴다.
     둘째 인자 없이 부르는 것은 관리자 「로그인 대행」·가입 직후 자동 로그인·시험용(비밀번호 검사 없음) */
  var baseLogin = PW.login;
  PW.login = function (loginId, pw) {
    var m = PW.db.members.filter(function (x) { return x.loginId === loginId || x.id === loginId; })[0];
    PW.login.why = '';
    if (m && m.left) { PW.login.why = '탈퇴한 계정입니다'; return null; }
    if (pw !== undefined && (!m || !PW.checkPassword(m.id, pw))) { PW.login.why = '아이디 또는 비번이 틀립니다'; return null; }
    var r = baseLogin(loginId);
    if (r) { r.lastLogin = PW.now(); PW.save(); }
    return r;
  };

  /* ---------- 등급 ---------- */
  /* 회원 등급 올리기/내리기. withCoupon 이면 그 등급의 등업쿠폰(금액·개수)을 days 일 유효로 발급 */
  PW.upgradeMember = function (memberId, gradeNo, actor, opt) {
    opt = opt || {};
    var m = PW.member(memberId), g = PW.grade(+gradeNo);
    if (!m || !g) return { ok: false, why: '회원 또는 등급 없음' };
    var before = m.grade; m.grade = g.no;
    var issued = 0, cp = PW.gradeCoupon(g), name = PW.gradeName(g.no);
    if (opt.withCoupon && cp.amt > 0 && cp.cnt > 0 && g.no > before) {
      for (var i = 0; i < cp.cnt; i++) { PW.issueCoupon(m.id, { name: name + ' 등업 쿠폰', kind: 'FIXED', value: cp.amt, days: opt.days || 60, src: 'GRADEUP', quiet: true }, actor); issued++; }
    }
    // 한 가지 일에 알림은 한 번: 올림은 회원등업 알림(GRADE_UP) 하나, 내림은 쪽지 하나, 같은 등급이면 아무것도 보내지 않음
    var body = '구매대행 수수료 ' + g.buyFee + '%' + (issued ? ', 등업 쿠폰 ' + issued + '장이 발급되었습니다.' : '.');
    if (g.no > before) tell(m.id, 'GRADE_UP', { '등급': name, '쿠폰': issued ? name + ' 등업 쿠폰(' + PW.won(cp.amt) + ') ' + issued + '장' : '' }, { by: actor, key: 'grade:' + before + '>' + g.no }, '회원 등급이 ' + name + '(으)로 올랐습니다', '축하드립니다. ' + body, actor);
    else if (g.no < before) pushNote(m.id, '회원 등급이 ' + name + '(으)로 바뀌었습니다', body, actor);
    PW.save(); return { ok: true, issued: issued, before: before, grade: g.no };
  };
  PW.DONE_STATUS = ['OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID'];
  /* 기간(days, 0=누적) 안에 출고 끝난 주문 수 */
  PW.doneCount = function (memberId, days) {
    var cut = days ? PW.addDays(PW.today(), -days) : '';
    return PW.db.orders.filter(function (o) { return o.memberId === memberId && PW.DONE_STATUS.indexOf(o.status) >= 0 && (!cut || String(o.shippedAt || o.created).slice(0, 10) >= cut); }).length;
  };
  PW.gradeByCount = function (n) {
    var hit = null, top = null;
    (PW.db.settings.grades || []).forEach(function (g) { if (!PW.gradeOn(g)) return; if (n >= g.from && n <= g.to) hit = g; if (!top || g.to > top.to) top = g; });
    return hit || (top && n > top.to ? top : null);   // 맨 위 구간 끝(아름 3레벨 90건)을 넘으면 맨 위 등급 그대로
  };
  /* 등업 대상: [{member, done, cur, next}] — 배송건수 구간이 지금 등급보다 높은 회원 */
  PW.gradeCandidates = function (days) {
    var out = [];
    PW.activeMembers().forEach(function (m) {
      var done = PW.doneCount(m.id, days), nx = PW.gradeByCount(done);
      if (nx && nx.no > m.grade) out.push({ member: m, done: done, cur: PW.grade(m.grade), next: nx });
    });
    return out;
  };

  /* ---------- 포인트 ---------- */
  PW.addPoint = function (memberId, amount, memo, actor) {
    var m = PW.member(memberId); amount = Math.round(+amount || 0);
    if (!m) return { ok: false, why: '회원 없음' };
    if (!amount) return { ok: false, why: '금액을 적어 주십시오' };
    if ((m.point || 0) + amount < 0) return { ok: false, why: '포인트가 모자랍니다 (현재 ' + (m.point || 0) + 'P)' };
    m.point = (m.point || 0) + amount;
    PW.db.points.push({ id: U.uid('pt'), at: PW.now(), memberId: m.id, amount: amount, balance: m.point, memo: memo || '', by: actor || '관리자' });
    PW.save(); return { ok: true, balance: m.point };
  };

  /* 결제 적립: 비용 건이 결제완료가 되면 회원 등급의 포인트 적립률(grades[].pointRate %)만큼 적립(원 미만 버림). 비용 건에 pointGiven 으로 남겨 두 번 주지 않고, 결제취소 때 그만큼 되가져감 */
  function givePoint(o, c) {
    if (!o || !c || c.state !== 'PAID' || c.pointGiven || !(c.amount > 0)) return 0;
    var m = PW.member(o.memberId), g = m && PW.grade(m.grade), rate = g && PW.gradeOn(g) ? +g.pointRate || 0 : 0, pt = Math.floor(c.amount * rate / 100);
    if (!m || pt <= 0) return 0;
    m.point = (m.point || 0) + pt; c.pointGiven = pt;
    PW.db.points.push({ id: U.uid('pt'), at: PW.now(), memberId: m.id, amount: pt, balance: m.point, memo: '결제 적립 ' + rate + '% (' + o.id + ' ' + (PW.CHARGE_TYPE[c.type] || c.type) + ' ' + PW.won(c.amount) + ')', by: '시스템', orderId: o.id, chargeId: c.id });
    return pt;
  }
  function takePoint(o, c) {
    if (!o || !c || !c.pointGiven) return 0;
    var m = PW.member(o.memberId), pt = m ? Math.min(c.pointGiven, m.point || 0) : 0; delete c.pointGiven;
    if (pt > 0) { m.point -= pt; PW.db.points.push({ id: U.uid('pt'), at: PW.now(), memberId: m.id, amount: -pt, balance: m.point, memo: '결제취소 적립 회수 (' + o.id + ' ' + (PW.CHARGE_TYPE[c.type] || c.type) + ')', by: '시스템', orderId: o.id, chargeId: c.id }); }
    return pt;
  }
  /* 이 금액을 이 회원이 결제하면 쌓일 포인트(고객 결제 화면 안내용) */
  PW.pointFor = function (memberId, amount) { var m = PW.member(memberId), g = m && PW.grade(m.grade), rate = g && PW.gradeOn(g) ? +g.pointRate || 0 : 0; return Math.floor((+amount || 0) * rate / 100); };
  PW.pointLog = function (memberId) { return PW.db.points.filter(function (p) { return p.memberId === memberId; }); };
  /* 예치금 장부 줄의 사용구분 글(관리자 예치금사용내역·고객 예치금 화면 공용). 줄에 kindName 이 있으면 그것(예: 환불 거절(되돌림)) */
  PW.LEDGER_KIND = { CHARGE: '예치금 충전', WITHDRAW: '예치금 환불', HOLD: '예치금 환불', USE: '결제비용 사용', REFUND: '결제비용 취소', ADJ: '관리자 예치금 적립/차감' };
  PW.ledgerKindName = function (l) { return !l ? '' : l.kindName || PW.LEDGER_KIND[l.kind] || l.kind || ''; };
  /* 5차: 비용 건의 바뀌지 않는 번호(결제내역의 No · 예치금 장부 글의 결제번호). 처음 부를 때 번호 없는 건에 주문 등록 순서대로 매긴다(db.seq.charge) — 지금 결제내역 화면의 줄 번호와 같은 순서 */
  function numberCharges() {
    var db = PW.db, todo = false; db.seq = db.seq || {};
    if (PW.api && PW.api.enabled && PW.api.enabled() && PW.api.srv) return;   // 8차: 서버 모드 화면은 매기지 않음(서버가 청구를 만들 때 매김 · 화면이 매기면 저장이 거부되어 화면만 달라짐)
    db.orders.forEach(function (o) { (o.charges || []).concat(o.voidCharges || []).forEach(function (c) { if (!c.no) todo = true; else if (c.no > (db.seq.charge || 0)) db.seq.charge = c.no; }); });
    if (!todo) return;
    db.orders.slice().sort(function (a, b) { return String(a.created).localeCompare(String(b.created)); }).forEach(function (o) { (o.charges || []).concat(o.voidCharges || []).forEach(function (c) { if (!c.no) c.no = db.seq.charge = (db.seq.charge || 0) + 1; }); });
    /* 6차 v4: 매긴 번호를 바로 저장한다(화면을 그리는 중에 불리므로 다시 그리기를 일으키는 PW.save 대신 조용히 적음). 처음 만든 자료의 첫 저장을 기다리는 중이면 그 저장에 함께 실림 */
    if (!PW._fresh) { try { localStorage.setItem('pw_v2', JSON.stringify(db)); } catch (e) { console.error(e); } }
  }
  /* 8차: 서버(화면이 아닌 곳)에서는 자료를 불러올 때 번호 없는 옛 청구에 번호를 매김 — 서버 reload 가 ensure 가 바꾼 것을 곧바로 저장한다 */
  PW.ensure(function (db) { if (typeof document === 'undefined' && (db.orders || []).some(function (o) { return (o.charges || []).concat(o.voidCharges || []).some(function (c) { return !c.no; }); })) numberCharges(); });
  PW.chargeNo = function (ch) {
    if (typeof ch === 'string') { var id = ch; ch = null; PW.db.orders.some(function (o) { ch = (o.charges || []).concat(o.voidCharges || []).filter(function (c) { return c.id === id; })[0] || null; return !!ch; }); }
    if (!ch) return 0; if (!ch.no) numberCharges(); return ch.no || 0;
  };
  /* 5차: 예치금 장부 줄의 내용 글(아름 예치금사용내역 「내용」 칸). 결제 사용 줄 = 「결제비용 사용 - 결제번호」, 구매 상품취소 환불 = 「상품 구매비용 환불 · 구매수수료 환불」, 그 밖은 적어 둔 글(memo) 그대로.
     l.memo 는 바꾸지 않는다(예전 화면·시험이 읽음). 옛 사용 줄(chargeIds 없음)은 같은 주문·같은 시각의 결제 기록으로 비용 건을 찾고, 못 찾으면 memo */
  PW.ledgerCharges = function (l) {
    if (!l || l.kind !== 'USE' || !l.orderId) return [];
    if (l.chargeIds && l.chargeIds.length) return l.chargeIds.slice();
    var ids = []; (PW.db.payments || []).forEach(function (p) { if (p.orderId === l.orderId && p.at === l.at && p.memberId === l.memberId && ids.indexOf(p.chargeId) < 0) ids.push(p.chargeId); });
    return ids;
  };
  PW.ledgerMemo = function (l) {
    if (!l) return '';
    if (l.parts && l.parts.length) return l.parts.map(function (x) { return x.name; }).join(' · ');
    var nos = PW.ledgerCharges(l).map(function (id) { return PW.chargeNo(id); }).filter(Boolean);
    if (nos.length) return '결제비용 사용 - ' + nos.join(', ');
    return l.memo || '';
  };

  /* ---------- 쿠폰 ---------- */
  PW.couponState = function (c) {
    if (c.cancelled) return 'CANCEL';
    if (c.usedAt) return 'USED';
    if (c.expires && c.expires < PW.today()) return 'EXPIRED';
    return 'OK';
  };
  PW.COUPON_STATE = { OK: '사용가능', USED: '사용', EXPIRED: '만료', CANCEL: '발급취소' };
  PW.couponValue = function (c, amount) {
    if (c.kind === 'RATE') return Math.round((+amount || 0) * c.value / 100);
    return Math.min(c.value, Math.max(0, +amount || 0));
  };
  PW.couponText = function (c) { return c.kind === 'RATE' ? c.value + '%' : '₩' + Math.round(c.value).toLocaleString('ko-KR'); };
  PW.myCoupons = function (memberId, onlyUsable) {
    var m = PW.member(memberId); if (!m) return [];
    return (m.coupons || []).filter(function (c) { return !onlyUsable || PW.couponState(c) === 'OK'; });
  };
  /* spec: {name, kind:'FIXED'|'RATE', value, days(발급일로부터), src, defId, quiet} */
  PW.issueCoupon = function (memberId, spec, actor) {
    var m = PW.member(memberId); if (!m) return { ok: false, why: '회원 없음' };
    var value = +spec.value || 0;
    if (spec.kind !== 'RATE') value = Math.floor(value);   // 정액 쿠폰은 원 단위(0.4 → 0원 쿠폰이 발급되던 것 막음)
    if (value <= 0) return { ok: false, why: spec.kind === 'RATE' ? '쿠폰 금액을 적어 주십시오' : '쿠폰 금액을 1원 이상으로 적어 주십시오' };
    if (spec.kind === 'RATE' && value > 100) return { ok: false, why: '정률 쿠폰은 100% 를 넘을 수 없습니다' };
    var c = { id: U.uid('cp'), defId: spec.defId || '', name: spec.name || '배송비 쿠폰', kind: spec.kind === 'RATE' ? 'RATE' : 'FIXED', value: value, src: spec.src || 'ADMIN',
      issuedAt: PW.now(), expires: addDays(PW.today(), spec.days == null ? 60 : spec.days), usedAt: '', orderId: '', cancelled: false, by: actor || '관리자' };
    m.coupons = m.coupons || []; m.coupons.push(c);
    if (!spec.quiet) { // 쿠폰 발급 알림(COUPON) 하나만 — 화면이 따로 문자·쪽지를 더 보내지 않는다. spec.count: 같은 쿠폰을 여러 장 줄 때 알림에 적을 장수
      var amt = c.kind === 'RATE' ? c.value + '%' : PW.won(c.value), cnt = +spec.count > 1 ? ' ' + (+spec.count) + '장' : '';
      tell(m.id, 'COUPON', { '쿠폰': c.name + '(' + amt + ')' + cnt, '날짜': c.expires }, { by: actor || '관리자', key: 'coupon:' + c.id }, '쿠폰이 발급되었습니다', c.name + ' ' + amt + cnt + ' (' + c.expires + '까지)', actor || '관리자');
    }
    PW.save(); return { ok: true, coupon: c };
  };
  /* 비용 건(charge)에 쿠폰 적용: charge.discount·couponId 를 남기고 charge.amount 를 줄임(원래 금액은 origAmount). 결제 전인 건만 */
  function findCoupon(memberId, couponId) { var m = PW.member(memberId); return m && (m.coupons || []).filter(function (x) { return x.id === couponId; })[0]; }
  /* 9차(GPT2): 옛 자료 — 포인트를 먼저 쓰고 쿠폰을 쓴 청구는 origAmount 가 포인트를 뺀 값이었음 → 한 번만 할인 전 금액으로 바로잡음(grossV2 표시) */
  PW.ensure(function (db) { (db.orders || []).forEach(function (o) { (o.charges || []).forEach(function (c) { if (c.origAmount == null || c.grossV2) return; if (c.pointUsed > 0 && !c.pointAfterCoupon) c.origAmount = +c.origAmount + (+c.pointUsed); c.grossV2 = 1; }); }); });
  /* 비용 건의 할인 전 금액(쿠폰·포인트를 쓰기 전) */
  PW.grossOf = function (c) { return c.origAmount != null ? +c.origAmount : (+c.amount || 0) + (+c.pointUsed > 0 ? +c.pointUsed : 0); };
  PW.useCoupon = function (memberId, couponId, orderId, chargeId) {
    var m = PW.member(memberId), c = findCoupon(memberId, couponId), o = PW.order(orderId);
    if (!m || !c) return { ok: false, why: '쿠폰 없음' };
    if (!o || o.memberId !== memberId) return { ok: false, why: '주문 없음' };
    var ch = (o.charges || []).filter(function (x) { return x.id === chargeId; })[0];
    if (!ch) return { ok: false, why: '비용 건이 없습니다' };
    if (ch.state !== 'WAIT') return { ok: false, why: '결제 전인 비용에만 쿠폰을 쓸 수 있습니다' };
    if (['SHIP', 'EXTRA', 'CUSTOMS'].indexOf(ch.type) < 0) return { ok: false, why: '배송 관련 비용에만 쿠폰을 쓸 수 있습니다' };
    if (ch.couponId) return { ok: false, why: '이미 쿠폰을 적용한 비용입니다' };
    if (ch.paidPart > 0) return { ok: false, why: '일부 결제된 비용에는 쿠폰을 쓸 수 없습니다' };
    var st = PW.couponState(c); if (st !== 'OK') return { ok: false, why: '사용할 수 없는 쿠폰입니다 (' + PW.COUPON_STATE[st] + ')' };
    var d = Math.min(ch.amount, PW.couponValue(c, ch.amount));
    ch.origAmount = ch.amount + (+ch.pointUsed || 0); ch.grossV2 = 1; ch.discount = d; ch.couponId = c.id; ch.amount = ch.amount - d;   // 9차(s4): origAmount 는 언제나 할인(쿠폰·포인트) 전 금액
    c.usedAt = PW.now(); c.orderId = o.id; c.chargeId = ch.id;
    U.refreshFees(o);
    U.log(o, '회원', PW.CHARGE_TYPE[ch.type] + ' 쿠폰 적용 (' + c.name + ' -' + PW.won(d) + ') ' + PW.won(ch.origAmount) + ' → ' + PW.won(ch.amount));
    PW.save(); return { ok: true, discount: d, amount: ch.amount, free: ch.amount === 0 };   // free: 쿠폰으로 0원이 됨 → 결제를 누르면 돈·결제 기록 없이 결제완료
  };
  function reviveCoupon(o, ch) {
    var c = ch.couponId && findCoupon(o.memberId, ch.couponId);
    if (c) { c.usedAt = ''; c.orderId = ''; c.chargeId = ''; }
    return !!c;
  }
  PW.unuseCoupon = function (orderId, chargeId) {
    var o = PW.order(orderId), ch = o && (o.charges || []).filter(function (x) { return x.id === chargeId; })[0];
    if (!ch || !ch.couponId) return { ok: false, why: '쿠폰을 적용한 비용이 아닙니다' };
    if (ch.state !== 'WAIT') return { ok: false, why: '결제 전인 비용만 쿠폰을 되돌릴 수 있습니다' };
    if (ch.paidPart > 0) return { ok: false, why: '일부 결제된 비용은 쿠폰을 되돌릴 수 없습니다' };
    reviveCoupon(o, ch);
    ch.amount = Math.max(0, ch.origAmount - (+ch.pointUsed || 0)); ch.discount = 0; ch.couponId = ''; delete ch.origAmount;   // 포인트는 남은 채로
    U.refreshFees(o); U.log(o, '회원', PW.CHARGE_TYPE[ch.type] + ' 쿠폰 적용 취소 → ' + PW.won(ch.amount)); PW.save(); return { ok: true, amount: ch.amount };
  };
  /* 청구 취소·다시 청구될 때 쿠폰 되살림, 부분 결제분은 예치금으로 돌려줌 */
  var baseCancelCharge = PW.cancelCharge;
  PW.cancelCharge = function (orderId, chargeId, actor, memo) {
    var o = PW.order(orderId), ch = o && o.charges.filter(function (c) { return c.id === chargeId; })[0], m = o && PW.member(o.memberId);
    var part = ch && ch.state === 'WAIT' ? (ch.paidPart || 0) : 0, had = ch && ch.couponId;
    var r = baseCancelCharge(orderId, chargeId, actor, memo);
    if (r && r.ok) {
      if (had) reviveCoupon(o, ch);
      if (part > 0 && m) U.ledger(m, 'REFUND', part, o.id, '청구 취소 · 일부 결제분 환급');
      if (had || part > 0) PW.save();
    }
    return r;
  };
  var baseAddCharge = PW.addCharge;
  PW.addCharge = function (orderId, c) {
    var o = PW.order(orderId);
    if (o && c && c.type === 'SHIP' && PW.shipChargeBlock(o)) return { ok: false, why: PW.shipChargeBlock(o) };
    if (o && c && c.type === 'SHIP') o.charges.forEach(function (x) { if (x.type === 'SHIP' && x.state === 'WAIT') { if (x.couponId) reviveCoupon(o, x); if (x.paidPart > 0) { var m = PW.member(o.memberId); if (m) U.ledger(m, 'REFUND', x.paidPart, o.id, '운임 재청구 · 일부 결제분 환급'); } } });
    return baseAddCharge(orderId, c);
  };
  var baseCancelPay = PW.cancelPay;
  PW.cancelPay = function (orderId, chargeId, actor, memo) {
    var o = PW.order(orderId), ch = o && o.charges.filter(function (c) { return c.id === chargeId; })[0];
    var r = baseCancelPay(orderId, chargeId, actor, memo);
    if (r && r.ok && ch) { // 다시 결제 전으로: 일부 결제분·입금자명·결제 길 표시를 지움(남으면 다음 예치금 결제가 무통장으로 잘못 보임)
      ch.paidPart = 0; delete ch.depositor; delete ch.via; delete ch.mixed; delete ch.free;
      takePoint(o, ch);
      // 증빙을 이미 발행한 결제가 취소됨 → 발행 기록에 표시하고(세무정산에 '결제취소' 줄로 남음) 결과에 알림 글을 실어 줌
      var hit = 0; PW.db.payments.forEach(function (p) { if (p.chargeId !== ch.id || p.state !== 'CANCEL') return; var d = taxDoc(p.id); if (d && d.state === 'DONE' && !d.payCancelAt) { d.payCancelAt = PW.now(); d.payCancelBy = actor || '관리자'; if (d.total == null) d.total = p.amount; hit++; } });
      if (hit) { o.log = o.log || []; o.log.push({ at: PW.now(), actor: actor || '관리자', text: '증빙(세금계산서·현금영수증)을 발행한 결제가 취소되었습니다 — 세무정산에서 수정 발행 뒤 [발행취소] 처리가 필요합니다', internal: true }); r.taxWarn = '이미 증빙을 발행한 결제입니다. 세무정산 화면에 「결제취소」 줄로 남았으니 수정 발행 뒤 발행취소로 정리해 주십시오'; }
      PW.save();
    }
    return r;
  };
  /* ---------- 일부 결제(예치금 + 무통장) ---------- */
  PW.due = function (o) { return PW.openCharges(o).reduce(function (s, c) { return s + Math.max(0, c.amount - (c.paidPart || 0)); }, 0); };
  var basePay = PW.pay;
  var bankCtx = null;   // 입금 신청 확인(PW.confirmDeposit)으로 결제하는 동안: {left 이 입금으로 낼 수 있는 남은 돈, depositor, reqId}
  var METHOD_NAME = { deposit: '예치금', bank: '무통장', card: '카드' };
  /* 결제. store.js 의 PW.pay 에 더하는 것
     ① 0원 비용(쿠폰 전액 할인)은 장부·결제 기록 없이 닫음(c.free)
     ② 결제 기록(payments)을 낸 길 그대로 남김: 무통장 받음 처리는 입금자명, 입금 신청 확인으로 낸 돈은 method 'bank'(신청 금액까지)·나머지만 'deposit'
        → 혼합 결제는 "예치금 5,000 한 줄 + 무통장 8,750 한 줄". 비용 건에는 depositor·via('bank')·mixed 를 남김 */
  PW.pay = function (orderId, p) {
    var o = PW.order(orderId), m = o && PW.member(o.memberId); p = p || {};
    if (!o) return { ok: false, why: '주문 없음' };
    var ids = PW.payIds(p), list = PW.openCharges(o).filter(function (c) { return !ids || ids.indexOf(c.id) >= 0; });
    var zero = list.filter(function (c) { return !(c.amount > 0) && !(c.paidPart > 0); }), n0 = PW.db.payments.length, l0 = PW.db.ledger.length, r;
    if (zero.length) {
      zero.forEach(function (c) { c.state = 'PAID'; c.method = 'deposit'; c.free = true; c.paidAt = PW.now(); });
      U.log(o, p.actor || '회원', zero.map(function (c) { return PW.CHARGE_TYPE[c.type]; }).join('·') + ' 0원 (쿠폰 전액 할인) 결제완료 처리');
      list = list.filter(function (c) { return zero.indexOf(c) < 0; });
      if (!list.length) {
        var to0 = { PAY_WAIT: 'PAID', EXTRA_WAIT: 'EXTRA_PAID', BUY_PAY_WAIT: 'BUY_PAID', RET_PAY_WAIT: 'RET_PAID' }[o.status];
        if (to0 && !PW.openCharges(o).length) PW.setStatus(o.id, to0, p.actor || '회원', { system: true, noSave: true, amount: 0 });
        U.closeDeposit(o); PW.save(); return { ok: true, amount: 0, free: true };
      }
      p = Object.assign({}, p, { chargeIds: list.map(function (c) { return c.id; }) }); delete p.chargeId;
    }
    r = list.some(function (c) { return c.paidPart > 0; }) ? payRest(o, m, p, list) : basePay(orderId, p);
    if (r && r.ok) { tagPayments(o, p, n0, list); tagLedger(o, l0, list); var pts = 0; list.forEach(function (c) { pts += givePoint(o, c); }); if (pts) r.point = pts; PW.save(); }
    else if (zero.length) PW.save();
    return r;
  };
  /* 5차: 이번 결제로 생긴 예치금 장부 사용 줄(USE)에 어느 비용 건을 냈는지 남김(chargeIds) → PW.ledgerMemo 가 아름 글 「결제비용 사용 - 번호」 를 만든다 */
  function tagLedger(o, l0, list) {
    var ids = list.map(function (c) { return c.id; });
    PW.db.ledger.slice(l0).forEach(function (l) { if (l.kind === 'USE' && l.orderId === o.id && !l.chargeIds) l.chargeIds = ids.slice(); });
  }
  function tagPayments(o, p, n0, list) {
    var rows = PW.db.payments.slice(n0).filter(function (x) { return x.orderId === o.id; }), ctx = bankCtx && p.actor === '입금 확인' ? bankCtx : null;
    rows.forEach(function (row) {
      if (row.method === 'bank') { if (p.depositor) row.depositor = p.depositor; return; }
      if (!ctx || row.method !== 'deposit' || ctx.left <= 0) return;
      var part = Math.min(row.amount, ctx.left); ctx.left -= part;
      if (part < row.amount) { // 신청 금액보다 비용이 크면 넘는 몫만 예치금 줄로 남김
        row.amount -= part;
        PW.db.payments.push({ id: U.uid('p'), at: row.at, memberId: row.memberId, orderId: row.orderId, chargeId: row.chargeId, type: row.type, method: 'bank', amount: part, depositor: ctx.depositor, reqId: ctx.reqId });
      } else { row.method = 'bank'; row.depositor = ctx.depositor; row.reqId = ctx.reqId; }
    });
    var live = PW.livePayments();
    list.forEach(function (c) {
      if (c.state !== 'PAID') return;
      var mine = live.filter(function (x) { return x.chargeId === c.id; }), kinds = {}, bank = null;
      mine.forEach(function (x) { kinds[x.method] = 1; if (x.method === 'bank') bank = x; });
      if (bank) { c.method = 'bank'; c.via = 'bank'; if (bank.depositor) c.depositor = bank.depositor; }
      if (Object.keys(kinds).length > 1) c.mixed = true;
    });
  }
  function payRest(o, m, p, list) {
    var orderId = o.id;
    var sum = list.reduce(function (s, c) { return s + c.amount - (c.paidPart || 0); }, 0), method = p.method || 'deposit';
    var what = list.map(function (c) { return PW.CHARGE_TYPE[c.type]; }).join('·') + ' (나머지)';
    if (method === 'deposit') { if (m.balance < sum) return { ok: false, why: '예치금이 ' + PW.won(sum - m.balance) + ' 모자랍니다' }; if (sum > 0) U.ledger(m, 'USE', -sum, o.id, what); }
    else if (method === 'bank') { U.ledger(m, 'CHARGE', sum, o.id, '무통장 받음 처리' + (p.depositor ? ' (' + p.depositor + ')' : '')); U.ledger(m, 'USE', -sum, o.id, what); }
    list.forEach(function (c) {
      var rest = c.amount - (c.paidPart || 0);
      c.state = 'PAID'; c.method = method; c.paidAt = PW.now();
      PW.db.payments.push({ id: U.uid('p'), at: PW.now(), memberId: m.id, orderId: o.id, chargeId: c.id, type: c.type, method: method, amount: rest });
    });
    var viaReq = bankCtx && p.actor === '입금 확인' && bankCtx.left > 0;   // 입금 신청 확인으로 내는 나머지는 무통장
    U.log(o, p.actor || '회원', '결제 ' + PW.won(sum) + ' (나머지, ' + (viaReq ? '무통장 입금 확인' : METHOD_NAME[method]) + ')');
    var to = { PAY_WAIT: 'PAID', EXTRA_WAIT: 'EXTRA_PAID', BUY_PAY_WAIT: 'BUY_PAID', RET_PAY_WAIT: 'RET_PAID' }[o.status];
    // 알림의 금액은 나머지만이 아니라 이 비용들의 전체 금액(예치금으로 먼저 낸 몫 포함)
    if (to && !PW.openCharges(o).length) PW.setStatus(o.id, to, p.actor || '회원', { system: true, noSave: true, amount: list.reduce(function (a, c) { return a + c.amount; }, 0) });
    if (method === 'bank') U.closeDeposit(o);
    PW.save(); return { ok: true, amount: sum };
  };
  /* 예치금 일부 + 나머지 무통장(또는 카드). opt: {deposit: 예치금으로 쓸 금액, depositor, payDate, bankId, rest:'bank'(기본)|'card'}
     고른 비용 건(chargeIds)만 결제한다. 예치금 사용분은 바로 빠지고(장부 USE) 비용 건에 paidPart 로 쌓임.
     남은 금액은 입금 확인 대기(PW.requestDeposit, 그 비용 건만 걸림)로, rest 'card' 면 카드로 바로 결제 */
  PW.payMixed = function (orderId, chargeIds, opt) {
    var o = PW.order(orderId), m = o && PW.member(o.memberId); opt = opt || {};
    if (!o) return { ok: false, why: '주문 없음' };
    var list = PW.openCharges(o).filter(function (c) { return !(chargeIds && chargeIds.length) || chargeIds.indexOf(c.id) >= 0; });
    if (!list.length) return { ok: false, why: '결제할 비용이 없습니다' };
    var total = list.reduce(function (s, c) { return s + c.amount - (c.paidPart || 0); }, 0), use = Math.round(+opt.deposit || 0);
    if (use < 0) return { ok: false, why: '예치금 사용액이 올바르지 않습니다' };
    if (use > m.balance) return { ok: false, why: '예치금 잔액(' + PW.won(m.balance) + ')보다 많이 쓸 수 없습니다' };
    var pick = list.map(function (c) { return c.id; });
    // 이미 입금 확인을 기다리는 신청이 걸린 비용은 다시 신청하지 않는다(같은 비용에 신청이 두 건 생겨 한 건이 충전으로만 처리되던 것). 예치금·카드로 전부 내는 것은 그대로 됨
    if (use < total && opt.rest !== 'card') {
      var waiting = PW.db.depositReqs.filter(function (r) { return r.state === 'WAIT' && (r.orderIds || []).indexOf(o.id) >= 0 && (!(r.chargeIds || []).length || r.chargeIds.some(function (id) { return pick.indexOf(id) >= 0; })); })[0];
      if (waiting) return { ok: false, why: '이미 입금 확인을 기다리는 신청(' + PW.won(waiting.amount) + ')이 있습니다. 그 신청을 취소한 뒤 다시 신청해 주십시오', reqId: waiting.id, waiting: true };
    }
    if (use >= total) { var rr = PW.pay(orderId, { method: 'deposit', actor: opt.actor, chargeIds: pick }); return rr.ok ? { ok: true, paid: total, wait: 0 } : rr; }
    var left = use;
    list.forEach(function (c) {
      var rest = c.amount - (c.paidPart || 0), part = Math.min(rest, left); if (part <= 0) return;
      left -= part; c.paidPart = (c.paidPart || 0) + part;
      U.ledger(m, 'USE', -part, o.id, PW.CHARGE_TYPE[c.type] + ' 일부 결제(예치금)'); PW.db.ledger[PW.db.ledger.length - 1].chargeIds = [c.id];
      PW.db.payments.push({ id: U.uid('p'), at: PW.now(), memberId: m.id, orderId: o.id, chargeId: c.id, type: c.type, method: 'deposit', amount: part });
      if (c.paidPart >= c.amount) { c.state = 'PAID'; c.method = 'deposit'; c.paidAt = PW.now(); givePoint(o, c); }
    });
    var wait = total - use, open = list.filter(function (c) { return c.state === 'WAIT'; }).map(function (c) { return c.id; });
    if (opt.rest === 'card') {
      U.log(o, opt.actor || '회원', use > 0 ? '일부 결제: 예치금 ' + PW.won(use) + ' 사용, 나머지 ' + PW.won(wait) + ' 카드' : '카드 결제 ' + PW.won(wait));
      var cr = open.length ? PW.pay(orderId, { method: 'card', actor: opt.actor, chargeIds: open }) : { ok: true };
      PW.save(); return cr.ok ? { ok: true, paid: total, wait: 0, card: wait } : cr;
    }
    U.log(o, opt.actor || '회원', use > 0 ? '일부 결제: 예치금 ' + PW.won(use) + ' 사용, 나머지 ' + PW.won(wait) + ' 무통장 입금 대기' : '무통장 입금 대기 ' + PW.won(wait));
    var req = PW.requestDeposit(m.id, wait, opt.depositor || m.name, [o.id], { chargeIds: open, payDate: opt.payDate, bankId: opt.bankId });
    PW.save(); return { ok: true, paid: use, wait: wait, req: req };
  };
  /* 입금 신청 확인: 그 입금으로 낸 결제 기록을 무통장(method 'bank', 입금자명·reqId)으로 남기게 PW.pay 에 알려 줌 */
  var baseConfirmDeposit = PW.confirmDeposit;
  PW.confirmDeposit = function (reqId, actor) {
    var r = PW.db.depositReqs.filter(function (x) { return x.id === reqId; })[0], prev = bankCtx;
    bankCtx = r && r.state === 'WAIT' ? { left: r.amount, depositor: r.depositor || '', reqId: r.id } : null;
    try { return baseConfirmDeposit.apply(PW, arguments); } finally { bankCtx = prev; }
  };
  /* 입금 계좌 글: settings.banks 의 id → '기업은행 000-… (주)포스트윙'. 없으면 회사 기본 계좌 */
  /* 12/16: 처음 넣어 둔 자리표시 계좌(000-000000-00-000)는 실제 계좌가 아님 — 고객 화면은 이 값을 계좌 없음으로 봄(실제 계좌를 넣으면 바로 보임) */
  PW.bankFake = function (t) { return /0{3}-0{6}-0{2}-0{3}/.test(String(t == null ? '' : t)); };
  PW.bankText = function (bankId) {
    var s = PW.db.settings, b = (s.banks || []).filter(function (x) { return x.id === bankId; })[0];
    return b ? [b.bank, b.no, b.holder].filter(Boolean).join(' ') : (s.company || {}).bank || '';
  };
  /* 입금(예치금·결제) 신청 한 건을 화면에 보일 값으로: 관리자 예치금신청내역·입금확인, 고객 예치금 화면이 같이 씀
     → {payDate 입금예정일, bankId, bankText 고객이 고른 계좌(없으면 회사 기본 계좌), depositor, amount, reqAmount(입금액이 달라 고친 경우 처음 신청액), kind 'pay'(주문 결제용)|'dep'(충전), orderIds, chargeIds} */
  PW.depositReqView = function (r) {
    if (typeof r === 'string') r = PW.db.depositReqs.filter(function (x) { return x.id === r; })[0];
    if (!r) return null;
    return { id: r.id, payDate: r.payDate || '', bankId: r.bankId || '', bankText: r.bankId ? PW.bankText(r.bankId) : (r.bank || PW.bankText('')), depositor: r.depositor || '', amount: r.amount,
      reqAmount: r.reqAmount != null ? r.reqAmount : r.amount, kind: (r.orderIds || []).length ? 'pay' : 'dep', orderIds: (r.orderIds || []).slice(), chargeIds: (r.chargeIds || []).slice(), state: r.state };
  };
  /* 비용 건 하나를 화면에 보일 값으로 — 관리자(결제 상세·입금확인)와 고객(결제내역·주문 상세)이 같은 값을 쓰게 하는 하나뿐인 계산
     → {orig 할인 전 금액, discount 쿠폰 할인, coupon 쿠폰 이름, amount 낼 금액(=orig-discount),
        paidDeposit·paidBank·paidCard 살아 있는 결제 기록의 길별 합, paid 그 합, due 아직 안 낸 돈,
        waitBank 입금 확인을 기다리는 돈, reqId·payDate 그 신청, depositor 입금자명(무통장으로 냈거나 기다리는 경우만),
        state 'PAID'|'WAITBANK'|'WAIT', methodText '예치금 결제'·'무통장입금 [김민지]'·'예치금 + 무통장입금 [김민지]'·'무통장 입금대기 [김민지]'·''} */
  PW.chargeView = function (o, c) {
    if (typeof o === 'string') o = PW.order(o);
    if (o && typeof c === 'string') c = (o.charges || []).filter(function (x) { return x.id === c; })[0];
    if (!o || !c) return null;
    var sum = { deposit: 0, bank: 0, card: 0 }, depositor = '', n = 0;
    PW.livePayments().forEach(function (p) { if (p.chargeId !== c.id) return; n++; sum[p.method] = (sum[p.method] || 0) + p.amount; if (p.method === 'bank' && p.depositor) depositor = p.depositor; });
    if (!n && c.state === 'PAID' && c.amount > 0) sum[c.method === 'bank' || c.via === 'bank' ? 'bank' : c.method === 'card' ? 'card' : 'deposit'] = c.amount;   // 결제 기록이 없는 옛 자료
    if (sum.bank > 0 && !depositor) depositor = c.depositor || '';
    var paid = sum.deposit + sum.bank + sum.card, due = c.state === 'WAIT' ? Math.max(0, c.amount - (c.paidPart || 0)) : 0, req = null;
    if (due > 0) req = PW.db.depositReqs.filter(function (r) { return r.state === 'WAIT' && (r.orderIds || []).indexOf(o.id) >= 0 && (!(r.chargeIds || []).length || r.chargeIds.indexOf(c.id) >= 0); })[0] || null;
    var waitBank = req ? Math.min(due, req.amount) : 0, cp = c.couponId ? findCoupon(o.memberId, c.couponId) : null;
    if (req && !depositor) depositor = req.depositor || '';
    var parts = [], who = depositor ? ' [' + depositor + ']' : '';
    if (sum.deposit > 0) parts.push('예치금');
    if (sum.bank > 0) parts.push('무통장입금' + who);
    if (sum.card > 0) parts.push('카드');
    if (waitBank > 0) parts.push('무통장 입금대기' + who);
    var text = c.free ? '쿠폰 전액 할인' : parts.length === 1 && c.state === 'PAID' && sum.deposit > 0 ? '예치금 결제' : parts.length === 1 && c.state === 'PAID' && sum.card > 0 ? '카드 결제' : parts.join(' + ');
    return { id: c.id, type: c.type, orig: PW.grossOf(c), discount: +c.discount || 0, coupon: cp ? cp.name : '', amount: c.amount,
      paidDeposit: sum.deposit, paidBank: sum.bank, paidCard: sum.card, paid: paid, due: due, waitBank: waitBank, reqId: req ? req.id : '', payDate: req ? req.payDate || '' : '',
      total: PW.grossOf(c), disc: +c.discount || 0, dep: sum.deposit, bank: sum.bank, card: sum.card,   // 짧은 이름(같은 값)
      depositor: sum.bank > 0 || waitBank > 0 ? depositor : '', state: c.state === 'PAID' ? 'PAID' : waitBank > 0 ? 'WAITBANK' : 'WAIT', methodText: text, paidAt: c.paidAt || '' };
  };
  /* 주문의 비용 건 전부(chargeView 의 배열)와 합계 */
  PW.orderPayView = function (o) {
    if (typeof o === 'string') o = PW.order(o); if (!o) return null;
    var rows = (o.charges || []).map(function (c) { return PW.chargeView(o, c); }), t = { orig: 0, discount: 0, amount: 0, paidDeposit: 0, paidBank: 0, paidCard: 0, paid: 0, due: 0, waitBank: 0 };
    rows.forEach(function (v) { Object.keys(t).forEach(function (k) { t[k] += v[k]; }); });
    t.rows = rows; return t;
  };
  PW.cancelCoupon = function (memberId, couponId, actor) {
    var m = PW.member(memberId), c = m && (m.coupons || []).filter(function (x) { return x.id === couponId; })[0];
    if (!c) return { ok: false, why: '쿠폰 없음' };
    if (c.usedAt) return { ok: false, why: '이미 사용한 쿠폰은 취소할 수 없습니다' };
    if (c.cancelled) return { ok: false, why: '이미 취소한 쿠폰입니다' };
    c.cancelled = true; c.cancelledAt = PW.now(); PW.save(); return { ok: true };
  };
  /* 이벤트 쿠폰(정의) 만들기: {name, src:'SIGNUP'|'EVENT', kind, value, qty, from, to, days, use, target:{type:'all'|'grade'|'members'|'new', grades:[], ids:[]}} */
  PW.addCouponDef = function (d) {
    if (!String(d.name || '').trim()) return { ok: false, why: '쿠폰 이름을 적어 주십시오' };
    if (!(+d.value > 0) || (d.kind !== 'RATE' && Math.floor(+d.value) < 1)) return { ok: false, why: '금액을 적어 주십시오' };
    if (d.kind === 'RATE' && +d.value > 100) return { ok: false, why: '정률은 100% 를 넘을 수 없습니다' };
    if (!(+d.days > 0)) return { ok: false, why: '유효일을 적어 주십시오' };
    if (d.from && d.to && d.from > d.to) return { ok: false, why: '이벤트 기간의 시작이 끝보다 늦습니다' };
    var t = d.target || { type: 'all' };
    if (d.src !== 'SIGNUP' && t.type === 'grade' && !(t.grades || []).length) return { ok: false, why: '대상 등급을 골라 주십시오' };
    if (d.src !== 'SIGNUP' && t.type === 'members' && !(t.ids || []).length) return { ok: false, why: '대상 회원을 골라 주십시오' };
    var code = String(d.code || '').trim().toUpperCase();
    if (code && PW.db.coupons.some(function (x) { return x.code === code; })) return { ok: false, why: '이미 있는 쿠폰 번호입니다' };
    var def = { id: U.uid('ev'), code: code, limit: Math.max(0, +d.limit || 0), regCount: 0, name: d.name.trim(), src: d.src || 'EVENT', kind: d.kind === 'RATE' ? 'RATE' : 'FIXED', value: +d.value, qty: Math.min(10, Math.max(1, +d.qty || 1)), from: d.from || '', to: d.to || '',
      days: +d.days, use: d.use === 'N' ? 'N' : 'Y', target: d.src === 'SIGNUP' ? { type: 'new' } : t, created: PW.now(), issuedCount: 0, issuedTo: {} };
    PW.db.coupons.push(def); PW.save(); return { ok: true, def: def };
  };
  PW.toggleCouponDef = function (defId) { var d = PW.db.coupons.filter(function (x) { return x.id === defId; })[0]; if (!d) return { ok: false, why: '이벤트 없음' }; d.use = d.use === 'Y' ? 'N' : 'Y'; PW.save(); return { ok: true, use: d.use }; };
  PW.deleteCouponDef = function (defId) { var n = PW.db.coupons.length; PW.db.coupons = PW.db.coupons.filter(function (x) { return x.id !== defId; }); PW.save(); return { ok: n !== PW.db.coupons.length }; };
  PW.couponTargets = function (def) {
    var t = def.target || { type: 'all' }, all = PW.activeMembers();
    if (t.type === 'grade') return all.filter(function (m) { return (t.grades || []).indexOf(m.grade) >= 0; });
    if (t.type === 'members') return all.filter(function (m) { return (t.ids || []).indexOf(m.id) >= 0; });
    if (t.type === 'new') return [];
    return all;
  };
  /* 일괄 발급: 대상 회원 모두에게 qty 장씩. 이미 이 이벤트로 받은 회원은 건너뜀 */
  PW.issueCouponDef = function (defId, actor) {
    var d = PW.db.coupons.filter(function (x) { return x.id === defId; })[0];
    if (!d) return { ok: false, why: '이벤트 없음' };
    if (d.use !== 'Y') return { ok: false, why: '중지된 이벤트입니다. 먼저 사용으로 바꿔 주십시오' };
    if ((d.target || {}).type === 'new') return { ok: false, why: '회원가입 이벤트는 가입할 때 자동으로 발급됩니다' };
    var list = PW.couponTargets(d); if (!list.length) return { ok: false, why: '대상 회원이 없습니다' };
    var n = 0, skip = 0;
    list.forEach(function (m) {
      if (d.issuedTo[m.id]) { skip++; return; }
      for (var i = 0; i < d.qty; i++) PW.issueCoupon(m.id, { name: d.name, kind: d.kind, value: d.value, days: d.days, src: d.src === 'SIGNUP' ? 'SIGNUP' : 'EVENT', defId: d.id, quiet: i > 0, count: d.qty }, actor);
      d.issuedTo[m.id] = PW.now(); d.issuedCount += d.qty; n++;
    });
    PW.save(); return { ok: true, members: n, skipped: skip, coupons: n * d.qty };
  };
  /* 고객이 쿠폰 번호를 넣어 등록: 이벤트 쿠폰(정의)의 code 와 맞으면 qty 장 발급. 기간·사용여부·한도·중복 검사 */
  PW.registerCoupon = function (memberId, code) {
    var m = PW.member(memberId); if (!m) return { ok: false, why: '회원 없음' };
    var c = String(code || '').trim().toUpperCase(); if (!c) return { ok: false, why: '쿠폰 번호를 적어 주십시오' };
    var d = PW.db.coupons.filter(function (x) { return x.code && x.code === c; })[0];
    if (!d) return { ok: false, why: '없는 쿠폰 번호입니다' };
    var today = PW.today();
    if (d.use !== 'Y') return { ok: false, why: '사용할 수 없는 쿠폰 번호입니다' };
    if ((d.from && today < d.from) || (d.to && today > d.to)) return { ok: false, why: '사용 기간이 아닙니다 (' + (d.from || '') + ' ~ ' + (d.to || '') + ')' };
    if (!d.issuedTo) d.issuedTo = {};   // 서버 모드 고객 화면은 발급 명단을 받지 않음(서버가 다시 검사) — 화면에서 먼저 돌릴 때 멈추지 않게
    if (d.issuedTo[m.id]) return { ok: false, why: '이미 등록한 쿠폰 번호입니다' };
    if (d.limit > 0 && (d.regCount || 0) >= d.limit) return { ok: false, why: '발급 수량이 모두 소진된 쿠폰입니다' };
    for (var i = 0; i < d.qty; i++) PW.issueCoupon(m.id, { name: d.name, kind: d.kind, value: d.value, days: d.days, src: d.src === 'SIGNUP' ? 'SIGNUP' : 'EVENT', defId: d.id, quiet: i > 0, count: d.qty }, '쿠폰 번호 등록');
    d.issuedTo[m.id] = PW.now(); d.issuedCount += d.qty; d.regCount = (d.regCount || 0) + 1; PW.save();
    return { ok: true, count: d.qty, name: d.name };
  };
  /* 가입하면 사용 중인 회원가입 이벤트 쿠폰 자동 발급 */
  var baseRegister = PW.register;
  function boxNo(box) { var x = /^PW(\d+)$/i.exec(String(box || '').trim()); return x ? +x[1] : 0; }
  /* f 에 더 받는 칸: pw(비밀번호) · smsOk/kakaoOk/emailOk(수신 동의 — 가입 알림이 나가기 전에 여기서 반영됨) · notify:false(가입 알림 안 냄)
     사서함 번호는 탈퇴 회원까지 포함한 전체에서 가장 큰 번호 다음(겹치면 중국 창고 주소가 겹침) */
  /* 가입해도 되는지(아름: 휴대폰·이메일이 이미 있으면 각각 "이미 가입된 …"). → 까닭 글, 되면 ''. 고객 가입 화면이 PW.register 앞에서 부른다(PW.register 는 전처럼 회원을 돌려줌) */
  PW.registerWhy = function (f) {
    f = f || {}; var id = String(f.loginId || '').trim(), ph = PW.norm(f.phone || ''), em = String(f.email || '').trim().toLowerCase();
    if (id && PW.db.members.some(function (x) { return String(x.loginId || '').toLowerCase() === id.toLowerCase(); })) return '이미 사용 중인 아이디입니다';
    if (ph && PW.db.members.some(function (x) { return !x.finalLeft && PW.norm(x.phone) === ph; })) return '이미 가입된 휴대폰 번호입니다';
    if (em && PW.db.members.some(function (x) { return !x.finalLeft && String(x.email || '').trim().toLowerCase() === em; })) return '이미 가입된 이메일입니다';
    return '';
  };
  /* 가입 승인제: settings.joinApprove 가 true 면 새 회원은 미승인(approved:false)으로 가입 → 관리자가 승인하기 전에는 로그인 화면이 「승인되지 않은 계정입니다」 */
  PW.setJoinApprove = function (on) { PW.db.settings.joinApprove = !!on; PW.save(); return { ok: true, on: !!on }; };
  PW.register = function (f) {
    f = f || {};
    var m = baseRegister(f); fillMember(m);
    if (PW.db.settings.joinApprove) m.approved = false;
    var max = 0; PW.db.members.forEach(function (x) { if (x !== m) max = Math.max(max, boxNo(x.box)); });
    if (boxNo(m.box) <= max) m.box = 'PW' + (max + 1);
    if (f.pw != null && String(f.pw) !== '') m.pw = String(f.pw);
    m.smsOk = f.smsOk !== false && f.smsOk !== 'N';
    m.kakaoOk = f.kakaoOk !== undefined ? f.kakaoOk !== false && f.kakaoOk !== 'N' : m.smsOk;
    // 이메일 수신: 따로 받으면 그 값, 안 받았으면 문자 수신 동의를 따름(문자 수신을 끄고 가입했는데 이메일만 동의로 남던 것)
    m.emailOk = f.emailOk !== undefined ? f.emailOk !== false && f.emailOk !== 'N' : m.smsOk;
    if (f.managerPhone) m.managerPhone = String(f.managerPhone);
    ['ceo', 'bizName', 'bizType', 'bizItem'].forEach(function (k) { if (f[k] != null && String(f[k]).trim() !== '') m[k] = String(f[k]).trim(); });   // 6차 v3 표1-1: 사업자 가입의 대표자명·상호·업태·종목
    var today = PW.today();
    PW.db.coupons.forEach(function (d) {
      if (d.src !== 'SIGNUP' || d.use !== 'Y') return;
      if ((d.from && today < d.from) || (d.to && today > d.to)) return;
      for (var i = 0; i < d.qty; i++) PW.issueCoupon(m.id, { name: d.name, kind: d.kind, value: d.value, days: d.days, src: 'SIGNUP', defId: d.id, quiet: true }, '시스템');   // 가입 알림(JOIN) 하나만 나감
      d.issuedCount += d.qty; d.issuedTo[m.id] = PW.now();
    });
    PW.save(); return m;
  };

  /* ---------- 은행 입금 · 무통장 자동확인 ---------- */
  PW.addBankIn = function (q) {
    var amount = Math.round(+q.amount || 0); if (!(amount > 0)) return { ok: false, why: '금액을 적어 주십시오' };
    if (!String(q.depositor || '').trim()) return { ok: false, why: '입금인을 적어 주십시오' };
    var b = { id: U.uid('bk'), at: q.at || PW.now(), account: q.account || ((PW.db.settings.company || {}).bank || ''), depositor: q.depositor.trim(), amount: amount, state: '1', doneAt: '', reqId: '' };
    PW.db.bankIn.push(b); PW.save(); return { ok: true, bank: b };
  };
  /* 후보: by 'name'|'amount', kind 'pay'(주문에 건 입금 신청)|'dep'(예치금 충전 신청) — 아직 대기 중인 신청 */
  PW.bankCandidates = function (bankId, by, kind) {
    var b = PW.db.bankIn.filter(function (x) { return x.id === bankId; })[0]; if (!b) return [];
    return PW.db.depositReqs.filter(function (r) {
      if (r.state !== 'WAIT') return false;
      var isPay = (r.orderIds || []).length > 0;
      if (kind === 'pay' && !isPay) return false;
      if (kind === 'dep' && isPay) return false;
      if (by === 'amount') return r.amount === b.amount;
      var a = PW.norm(r.depositor), c = PW.norm(b.depositor);
      var mem = PW.member(r.memberId); var mn = mem ? PW.norm(mem.name) : '';
      return !!c && (a === c || mn === c);   // 12/16 보안: 부분 일치 빼고 완전히 같을 때만(이름을 여럿 이어 붙여 남의 입금에 맞추던 길)
    });
  };
  /* 입금 줄을 신청 건에 연결 → 입금 확인(예치금 충전·걸린 주문 결제). 금액이 다르면 force 가 있어야 함 */
  PW.linkBankIn = function (bankId, reqId, actor, force) {
    var b = PW.db.bankIn.filter(function (x) { return x.id === bankId; })[0], r = PW.db.depositReqs.filter(function (x) { return x.id === reqId; })[0];
    if (!b || !r) return { ok: false, why: '입금 내역 또는 신청 건이 없습니다' };
    if (b.kind === 'OUT') return { ok: false, why: '출금 거래는 신청에 연결할 수 없습니다' };
    if (b.state === '2') return { ok: false, why: '이미 완료된 입금입니다' };
    if (r.state !== 'WAIT') return { ok: false, why: '대기 중인 신청 건이 아닙니다' };
    if (b.amount !== r.amount && !force) return { ok: false, why: '입금 금액(' + PW.won(b.amount) + ')과 신청 금액(' + PW.won(r.amount) + ')이 다릅니다' };
    var before = (r.orderIds || []).filter(function (id) { var o = PW.order(id); return o && PW.due(o) > 0; });
    // 금액이 다른데 수동처리(force)하면 실제 들어온 돈(입금액)만큼 충전하고, 처음 신청액·차액을 양쪽에 남김
    var asked = r.amount, diff = b.amount - asked;
    if (diff) { r.reqAmount = asked; r.amount = b.amount; }
    if (!PW.confirmDeposit(r.id, actor || '관리자')) { if (diff) { r.amount = asked; delete r.reqAmount; } return { ok: false, why: '입금 확인을 하지 못했습니다' }; }
    b.state = '2'; b.doneAt = PW.now(); b.reqId = r.id; b.memberId = r.memberId; r.bankInId = b.id;
    if (diff) { b.diff = diff; b.memo = r.memo = '신청 ' + PW.won(asked) + ' · 입금 ' + PW.won(b.amount) + ' (' + (diff > 0 ? '더 들어옴 ' : '모자람 ') + PW.won(Math.abs(diff)) + ') — 입금액만큼 충전'; }
    var paid = before.filter(function (id) { var o = PW.order(id); return o && PW.due(o) === 0; });
    PW.save(); return { ok: true, paidOrders: paid, charged: b.amount, asked: asked, diff: diff };
  };
  PW.setBankState = function (bankId, state) {
    var b = PW.db.bankIn.filter(function (x) { return x.id === bankId; })[0]; if (!b) return { ok: false, why: '입금 내역 없음' };
    if (b.kind === 'OUT') return { ok: false, why: '출금 거래는 상태가 없습니다' };
    if (b.state === '2') return { ok: false, why: '완료된 입금은 상태를 바꿀 수 없습니다' };
    if (!BANK_STATE[state] || state === '2') return { ok: false, why: '고를 수 없는 상태입니다' };
    b.state = state; b.doneAt = state === '1' ? '' : PW.now(); PW.save(); return { ok: true };
  };

  /* ---------- 통장 거래내역(12/6 대표 지시): 은행 조회 API(서버가 5분마다)·은행 거래내역 엑셀 → bankIn(입금·출금) → 입금은 무통장 신청과 자동 확인 ----------
     bankIn 줄: {id, at, kind:'IN'|'OUT', account, depositor(보낸분/받는분), amount, balance, memo, src:'api'|'excel'|'manual', tid, state('1' 미확인 … '2' 완료, 출금은 'OUT'), doneAt, reqId} */
  function bankDigits(v) { var n = String(v == null ? '' : v).replace(/[,\s원₩]/g, ''); return /^-?\d+(\.\d+)?$/.test(n) ? Math.round(+n) : 0; }
  function bankAt(d, t) {
    var x = String(d || '').trim().replace(/[./]/g, '-'), m = x.match(/^(\d{4})-?(\d{1,2})-?(\d{1,2})(?:[ T]+(\d{1,2}):(\d{2})(?::\d{2})?)?/);
    if (!m) return '';
    var tt = m[4] ? m : String(t || '').match(/(\d{1,2}):?(\d{2})/), hh = m[4] ? m[4] : tt ? tt[1] : '00', mm = m[4] ? m[5] : tt ? tt[2] : '00';
    var p2 = function (n) { return ('0' + n).slice(-2); };
    return m[1] + '-' + p2(m[2]) + '-' + p2(m[3]) + ' ' + p2(hh) + ':' + p2(mm);
  }
  /* 은행 거래내역 엑셀을 복사해 붙인 글(탭) 또는 CSV → [{at, kind, name, amount, balance, memo}]. 머리 줄의 이름으로 칸을 찾음(국민·신한·우리·하나·농협 공통 이름) */
  PW.parseBankText = function (text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n').filter(function (l) { return l.trim(); });
    var split = function (l) { return l.indexOf('\t') >= 0 ? l.split('\t') : l.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(function (c) { return c.replace(/^"|"$/g, ''); }); };
    var hi = -1, H = null;
    for (var i = 0; i < Math.min(lines.length, 20); i++) { var c = split(lines[i]).map(function (x) { return x.replace(/\s/g, ''); }); if (c.some(function (x) { return /거래일|일자|일시/.test(x); }) && c.some(function (x) { return /입금|맡기신/.test(x); })) { hi = i; H = c; break; } }
    if (hi < 0) return { ok: false, why: '머리 줄(거래일시·입금액 칸)을 찾지 못했습니다. 은행 거래내역 엑셀의 머리 줄까지 함께 복사해 주십시오', rows: [] };
    var col = function (re, not) { for (var k = 0; k < H.length; k++) if (re.test(H[k]) && !(not && not.test(H[k]))) return k; return -1; };
    var cD = col(/거래일시|거래일자|일시|일자/), cT = col(/^(거래)?시간$|시각/), cIn = col(/입금|맡기신/, /입금자|입금인/), cOut = col(/출금|찾으신|지급/), cBal = col(/잔액/);
    var cName = col(/보낸분|받는분|입금자|입금인|기재내용|의뢰인|거래내용|내용/), cMemo = col(/메모|적요|비고/, /기재/);
    var rows = [], bad = 0;
    lines.slice(hi + 1).forEach(function (l) {
      var c = split(l), at = bankAt(c[cD], cT >= 0 ? c[cT] : ''), vin = cIn >= 0 ? bankDigits(c[cIn]) : 0, vout = cOut >= 0 ? bankDigits(c[cOut]) : 0;
      if (!at || (!vin && !vout)) { if (c.join('').trim()) bad++; return; }
      rows.push({ at: at, kind: vin > 0 ? 'IN' : 'OUT', name: cName >= 0 ? String(c[cName] || '').trim() : '', amount: vin > 0 ? vin : vout, balance: cBal >= 0 ? bankDigits(c[cBal]) : null, memo: cMemo >= 0 && cMemo !== cName ? String(c[cMemo] || '').trim() : '' });
    });
    return { ok: true, rows: rows, skipped: bad };
  };
  function bankKey(b) { return b.tid ? 'T' + b.tid : [b.at, b.kind || 'IN', b.amount, PW.norm(b.depositor || ''), b.balance == null ? '' : b.balance].join('|'); }
  /* 거래 넣기: 같은 거래(은행 거래번호, 없으면 시각·구분·금액·이름·잔액)는 한 번만. 자동확인이 켜져 있으면 바로 맞춰 봄 */
  PW.importBankTx = function (rows, opt) {
    opt = opt || {}; if (!Array.isArray(rows)) return { ok: false, why: '거래 목록이 없습니다' };
    var seen = {}; PW.db.bankIn.forEach(function (b) { seen[bankKey(b)] = 1; });
    var acct = opt.account || ((PW.db.settings.company || {}).bank || ''), added = [], dup = 0, bad = 0;
    rows.slice(0, 5000).forEach(function (r) {
      var amount = bankDigits(r.amount), at = bankAt(r.at), kind = r.kind === 'OUT' ? 'OUT' : 'IN';
      if (!(amount > 0) || !at) { bad++; return; }
      var b = { id: U.uid('bk'), at: at, kind: kind, account: String(r.account || acct).slice(0, 60), depositor: String(r.name || r.depositor || '').trim().slice(0, 40), amount: amount, balance: r.balance == null || r.balance === '' ? null : bankDigits(r.balance), memo: String(r.memo || '').slice(0, 100), src: opt.src === 'api' ? 'api' : 'excel', tid: String(r.tid || '').slice(0, 60), state: kind === 'IN' ? '1' : 'OUT', doneAt: '', reqId: '' };
      var k = bankKey(b); if (seen[k]) { dup++; return; } seen[k] = 1;
      PW.db.bankIn.push(b); added.push(b.id);
    });
    var st = PW.db.settings.bankSync = PW.db.settings.bankSync || {};
    st.lastAt = PW.now(); st.lastSrc = opt.src === 'api' ? 'api' : 'excel'; st.lastAdded = added.length;
    var auto = PW.db.settings.bankAuto && added.length ? PW.autoMatchBank(opt.actor || '자동확인') : null;
    PW.save(); return { ok: true, added: added.length, dup: dup, bad: bad, linked: auto ? auto.linked : 0 };
  };
  /* 자동확인: 미확인 입금마다 「금액이 같고 이름이 맞는 대기 신청」이 딱 하나일 때만 연결(둘 이상·금액 다름은 사람이 화면에서) */
  PW.autoMatchBank = function (actor) {
    var linked = [], used = {};
    PW.db.bankIn.filter(function (b) { return b.kind !== 'OUT' && b.state === '1'; }).sort(function (a, b) { return String(a.at).localeCompare(String(b.at)); }).forEach(function (b) {
      var c = PW.bankCandidates(b.id, 'name', 'pay').concat(PW.bankCandidates(b.id, 'name', 'dep')).filter(function (r) { return r.amount === b.amount && !used[r.id]; });
      var same = PW.db.bankIn.filter(function (x) { return x !== b && x.kind !== 'OUT' && x.state === '1' && x.amount === b.amount && PW.norm(x.depositor) === PW.norm(b.depositor); }).length;
      if (c.length !== 1 || same) return;   // 같은 이름·금액 입금이 또 있으면 어느 신청인지 모름 → 사람
      var r = PW.linkBankIn(b.id, c[0].id, actor || '자동확인', false);
      if (r && r.ok) { used[c[0].id] = 1; linked.push({ bankId: b.id, reqId: c[0].id, paidOrders: r.paidOrders }); }
    });
    PW.save(); return { ok: true, linked: linked.length, list: linked };
  };
  PW.setBankAuto = function (on) { PW.db.settings.bankAuto = !!on; PW.save(); return { ok: true, on: !!on }; };

  /* ---------- 사업자등록증 확인(간편 가입: 사업자 회원은 등록증 파일만 올리고, 직원이 보고 등록·미등록) ----------
     m.bizDoc = {name, type, data(data: 주소 또는 서버 /api/files 주소), at} · m.bizState = NONE(등록증 없음)·WAIT(확인 대기)·OK(등록)·NO(미등록·반려)
     m.bizCheckedAt · m.bizCheckedBy · m.bizMemo(반려 사유) */
  PW.BIZ_STATE = { NONE: '등록증 없음', WAIT: '확인 대기', OK: '등록', NO: '미등록' };
  /* 등록증 확인 대상: 사업자 회원, 또는 등록증을 올린 개인 회원(직꾸처럼 개인도 회원정보 수정에서 올림 — 대표 지시 12/6) */
  PW.bizApplies = function (m) { return !!m && (m.kind === 'biz' || !!(m.bizDoc && m.bizDoc.data) || !!PW.BIZ_STATE[m.bizState]); };
  PW.bizState = function (m) {
    if (!PW.bizApplies(m)) return '';
    if (PW.BIZ_STATE[m.bizState]) return m.bizState;
    return m.bizDoc && m.bizDoc.data ? 'WAIT' : 'NONE';
  };
  var BIZ_TYPES = /^(image\/(png|jpe?g|gif|webp)|application\/pdf)$/;
  /* 등록증 올리기·바꾸기(고객 가입·마이페이지, 관리자 대신 올림) → 확인 대기 */
  PW.setBizDoc = function (memberId, doc, actor) {
    var m = PW.member(memberId); if (!m) return { ok: false, why: '회원 없음' };
    doc = doc || {};
    var data = String(doc.data || ''), type = String((/^data:([^;,]+)/.exec(data) || [])[1] || doc.type || '').toLowerCase();   // 12/16 보안: 형식은 파일 머리(data:)가 먼저 — 적어 보낸 type 으로 속이지 못하게
    if (!data) return { ok: false, why: '사업자등록증 파일을 골라 주십시오' };
    if (!BIZ_TYPES.test(type)) return { ok: false, why: '사업자등록증은 사진(jpg·png·gif·webp) 또는 PDF 만 올릴 수 있습니다' };
    if (/^data:/.test(data) && data.length > 8.2 * 1024 * 1024) return { ok: false, why: '파일은 6MB 까지 올릴 수 있습니다' };
    if (!/^data:/.test(data) && !/^(https:\/\/api\.postwing\.co\.kr|http:\/\/localhost:\d+)?\/api\/files\/f[0-9a-f]{32}$/.test(data)) return { ok: false, why: '파일 꼴이 맞지 않습니다' };
    m.bizDoc = { name: String(doc.name || '사업자등록증').slice(0, 120), type: type, data: data, at: PW.now() };
    m.bizState = 'WAIT'; m.bizMemo = ''; m.bizCheckedAt = ''; m.bizCheckedBy = '';
    (m.bizLog = m.bizLog || []).push({ at: PW.now(), by: actor || '회원', text: '등록증 올림' });
    PW.save(); return { ok: true, state: 'WAIT' };
  };
  /* 직원 확인: OK(등록) = 사업자등록번호·상호 필수(대표자·주소는 적으면 저장) · NO(미등록) = 사유 필수 · WAIT = 확인 대기로 되돌림 */
  PW.setBizState = function (memberId, state, info, actor) {
    var m = PW.member(memberId); if (!m) return { ok: false, why: '회원 없음' };
    if (!PW.bizApplies(m)) return { ok: false, why: '사업자등록증을 올리지 않은 개인 회원입니다' };
    if (['OK', 'NO', 'WAIT'].indexOf(state) < 0) return { ok: false, why: '처리 상태가 맞지 않습니다' };
    info = info || {};
    var t = function (k, n) { return info[k] == null ? '' : String(info[k]).trim().slice(0, n); };
    if (state === 'OK') {
      var no = t('bizNo', 20).replace(/\D/g, '') || String(m.bizNo || '').replace(/\D/g, '');
      if (!/^\d{10}$/.test(no)) return { ok: false, why: '사업자등록번호 10자리를 적어 주십시오' };
      var nm = t('bizName', 100) || m.bizName || '';
      if (!nm) return { ok: false, why: '상호를 적어 주십시오' };
      if (!(m.bizDoc && m.bizDoc.data) && !info.noDoc) return { ok: false, why: '올린 사업자등록증이 없습니다' };
      m.bizNo = no.replace(/^(\d{3})(\d{2})(\d{5})$/, '$1-$2-$3'); m.bizName = nm;
      if (t('ceo', 100)) m.ceo = t('ceo', 100);
      if (t('addr', 300)) m.bizAddr = t('addr', 300);
      m.bizMemo = t('memo', 300);
    } else if (state === 'NO') {
      if (!t('memo', 300)) return { ok: false, why: '미등록(반려) 사유를 적어 주십시오' };
      m.bizMemo = t('memo', 300);
    } else m.bizMemo = '';
    var before = PW.bizState(m);
    m.bizState = state; m.bizCheckedAt = state === 'WAIT' ? '' : PW.now(); m.bizCheckedBy = state === 'WAIT' ? '' : (actor || '관리자');
    (m.bizLog = m.bizLog || []).push({ at: PW.now(), by: actor || '관리자', text: PW.BIZ_STATE[before] + ' → ' + PW.BIZ_STATE[state] + (m.bizMemo ? ' (' + m.bizMemo + ')' : '') });
    if (state !== 'WAIT' && before !== state && PW.sendNote) {
      if (state === 'OK') PW.sendNote(m.id, '사업자등록증 확인 완료', '보내 주신 사업자등록증을 확인해 사업자 회원으로 등록했습니다. (사업자등록번호 ' + m.bizNo + ')', actor || '관리자');
      else PW.sendNote(m.id, '사업자등록증 다시 올려 주십시오', '보내 주신 사업자등록증을 확인하지 못했습니다. 사유: ' + m.bizMemo + '\n마이페이지 회원정보에서 등록증을 다시 올려 주십시오.', actor || '관리자');
    }
    PW.save(); return { ok: true, state: state };
  };

  /* ---------- 고객이 부르는 것: 탈퇴·비밀번호·예치금 환불 ---------- */
  var END_STATUS = ['OUT_DONE', 'EXTRA_PAID', 'CANCEL', 'RET_DONE', 'REFUND_DONE', 'TEMP'];
  PW.openOrdersOf = function (memberId) { return PW.db.orders.filter(function (o) { return o.memberId === memberId && END_STATUS.indexOf(o.status) < 0; }); };
  /* 고객 탈퇴: 진행 중 주문·예치금 잔액이 있으면 막음. 관리자 탈퇴회원에 보이고 복구 가능 */
  PW.withdraw = function (memberId, reason) {
    var m = PW.member(memberId); if (!m) return { ok: false, why: '회원 없음' };
    var open = PW.openOrdersOf(memberId);
    if (open.length) return { ok: false, why: '진행 중인 주문이 ' + open.length + '건 있어 탈퇴할 수 없습니다. 주문이 끝난 뒤 다시 신청해 주십시오.' };
    if ((m.balance || 0) > 0) return { ok: false, why: '예치금 잔액 ' + PW.won(m.balance) + ' 이 남아 있습니다. 환불 신청 후 탈퇴해 주십시오.' };
    var pend = PW.db.refundReqs.filter(function (r) { return r.memberId === memberId && r.state === 'WAIT'; });
    if (pend.length) return { ok: false, why: '처리 중인 예치금 환불 신청이 있습니다' };
    return PW.leaveMember(memberId, reason || '회원 탈퇴 신청', m.name);
  };
  /* 목업: member.pw 에 그대로 둠(화면에는 보이지 않음). 처음 비밀번호가 없는 회원은 현재 비밀번호 검사를 건너뜀 */
  /* 비밀번호 규칙은 여기 한 곳(가입·변경·관리자 수정이 같이 씀): 틀리면 까닭, 맞으면 빈 글 */
  PW.pwWhy = function (pw) { pw = String(pw == null ? '' : pw); return pw.length < 6 || pw.length > 20 ? '비밀번호는 6~20자로 적어 주십시오' : /\s/.test(pw) ? '비밀번호에 빈칸을 넣을 수 없습니다' : ''; };
  /* 저장된 비밀번호와 맞는지. 비밀번호가 없는 회원(가짜 시험 자료)은 무엇을 넣어도 맞음 */
  PW.checkPassword = function (memberId, pw) {
    var m = PW.member(memberId) || PW.db.members.filter(function (x) { return x.loginId === memberId; })[0];
    return !!m && (!m.pw || String(pw == null ? '' : pw) === m.pw);
  };
  PW.changePassword = function (memberId, oldPw, newPw) {
    var m = PW.member(memberId); if (!m) return { ok: false, why: '회원 없음' };
    if (m.pw && !String(oldPw == null ? '' : oldPw)) return { ok: false, why: '현재 비밀번호를 적어 주십시오' };
    if (!PW.checkPassword(m.id, oldPw)) return { ok: false, why: '현재 비밀번호가 맞지 않습니다' };
    newPw = String(newPw || '');
    var why = PW.pwWhy(newPw); if (why) return { ok: false, why: '새 ' + why };
    if (m.pw && newPw === m.pw) return { ok: false, why: '새 비밀번호가 현재 비밀번호와 같습니다' };
    m.pw = newPw; m.pwAt = PW.now(); PW.save(); return { ok: true };
  };
  /* ---------- 아이디·비밀번호 찾기, 본인 확인 번호 (알림 틀 FIND_ID · RESET_PW · AUTH 를 실제로 내보냄) ---------- */
  function findLive(test) { return PW.db.members.filter(function (x) { return !x.left && test(x); })[0]; }
  /* 아이디 찾기: 이름+전화번호가 맞으면 그 번호로 아이디를 보냄 → {ok, masked 화면에 보일 가린 아이디, sent 문자로 나갔는지} */
  PW.findId = function (name, phone) {
    var ph = PW.norm(phone), nm = String(name || '').trim();
    var m = ph && nm && findLive(function (x) { return PW.norm(x.phone) === ph && x.name === nm; });
    if (!m) return { ok: false, why: '일치하는 회원이 없습니다' };
    var id = String(m.loginId || ''), r = tell(m.id, 'FIND_ID', {}, { force: true, by: '시스템' });
    return { ok: true, masked: id.length <= 2 ? id.charAt(0) + '*' : id.slice(0, 2) + new Array(id.length - 1).join('*'), sent: !!(r && r.ok) };
  };
  /* 비밀번호 찾기: 아이디+전화번호가 맞으면 다시 설정하는 주소(10분 유효)를 보냄. 새 비밀번호는 PW.applyPwReset(token, newPw) */
  PW.requestPwReset = function (loginId, phone) {
    var ph = PW.norm(phone), id = String(loginId || '').trim();
    var m = ph && id && findLive(function (x) { return PW.norm(x.phone) === ph && x.loginId === id; });
    if (!m) return { ok: false, why: '일치하는 회원이 없습니다' };
    var token = U.uid('rs') + Math.random().toString(36).slice(2, 10), site = String(((PW.db.settings.notifyApi || {}).siteUrl) || 'https://postwing.co.kr').replace(/\/$/, '');
    m.pwReset = { token: token, at: PW.now(), until: Date.now() + 10 * 60000 };
    var r = tell(m.id, 'RESET_PW', { '링크': site + '/find.html?reset=' + token + '#pw' }, { force: true, by: '시스템' });
    PW.save(); return { ok: true, sent: !!(r && r.ok), token: token };
  };
  PW.applyPwReset = function (token, newPw) {
    var m = token && PW.db.members.filter(function (x) { return x.pwReset && x.pwReset.token === token; })[0];
    if (!m || m.left) return { ok: false, why: '쓸 수 없는 주소입니다. 비밀번호 찾기를 다시 해 주십시오' };
    if (Date.now() > m.pwReset.until) { delete m.pwReset; PW.save(); return { ok: false, why: '10분이 지나 쓸 수 없는 주소입니다. 비밀번호 찾기를 다시 해 주십시오' }; }
    var why = PW.pwWhy(newPw); if (why) return { ok: false, why: '새 ' + why };
    m.pw = String(newPw); m.pwAt = PW.now(); delete m.pwReset; PW.save(); return { ok: true, loginId: m.loginId };
  };
  /* 본인 확인 번호: 그 휴대폰으로 6자리 번호(3분 유효)를 보냄 → PW.checkAuthCode(phone, code) 로 확인. 가입 전(회원 없음)에도 씀 */
  PW.sendAuthCode = function (phone) {
    var ph = String(phone || '').replace(/\D/g, '');
    if (!/^01\d{8,9}$/.test(ph)) return { ok: false, why: '휴대폰 번호를 바르게 적어 주십시오' };
    var db = PW.db, code = String(Math.floor(100000 + Math.random() * 900000)), m = db.members.filter(function (x) { return String(x.phone || '').replace(/\D/g, '') === ph; })[0];
    db.authCodes = (db.authCodes || []).filter(function (a) { return a.phone !== ph && a.until > Date.now(); });
    db.authCodes.push({ phone: ph, code: code, at: PW.now(), until: Date.now() + 3 * 60000, tries: 0 });
    var r = PW.sendNotice ? PW.sendNotice(m ? m.id : null, 'AUTH', { '인증번호': code }, { to: phone, force: true, by: '시스템', hide: true }) : { ok: false };
    PW.save(); return { ok: true, sent: !!(r && r.ok), state: r && r.state };
  };
  PW.checkAuthCode = function (phone, code) {
    var ph = String(phone || '').replace(/\D/g, ''), a = (PW.db.authCodes || []).filter(function (x) { return x.phone === ph; })[0];
    if (!a) return { ok: false, why: '확인 번호를 먼저 받아 주십시오' };
    if (Date.now() > a.until) return { ok: false, why: '3분이 지났습니다. 확인 번호를 다시 받아 주십시오' };
    if (++a.tries > 5) { PW.save(); return { ok: false, why: '여러 번 틀렸습니다. 확인 번호를 다시 받아 주십시오' }; }
    if (String(code || '').trim() !== a.code) { PW.save(); return { ok: false, why: '확인 번호가 맞지 않습니다' }; }
    PW.db.authCodes = PW.db.authCodes.filter(function (x) { return x !== a; }); PW.save(); return { ok: true };
  };
  /* 예치금 환불 신청: 신청 금액을 바로 잔액에서 빼 두고(장부 HOLD) 완료 때 그 줄을 WITHDRAW 로, 거절 때 REFUND 로 되돌림 */
  PW.requestRefund = function (memberId, amount, acct) {
    var m = PW.member(memberId); amount = Math.round(+amount || 0); acct = acct || {};
    if (!m) return { ok: false, why: '회원 없음' };
    if (!(amount > 0)) return { ok: false, why: '환불 금액을 적어 주십시오' };
    if (amount > (m.balance || 0)) return { ok: false, why: '환불 금액이 예치금 잔액(' + PW.won(m.balance) + ')보다 많습니다' };
    if (!acct.bank || !acct.account || !acct.holder) return { ok: false, why: '은행·계좌번호·예금주를 모두 적어 주십시오' };
    U.ledger(m, 'HOLD', -amount, null, '예치금 환불 신청 (처리 대기)');
    var led = PW.db.ledger[PW.db.ledger.length - 1];
    var r = { id: U.uid('rf'), at: PW.now(), memberId: memberId, amount: amount, bank: acct.bank, account: acct.account, holder: acct.holder, state: 'WAIT', doneAt: '', memo: '', ledgerId: led.id };
    PW.db.refundReqs.push(r); PW.save(); return { ok: true, req: r };
  };
  PW.completeRefund = function (reqId, actor, memo) {
    var r = PW.db.refundReqs.filter(function (x) { return x.id === reqId; })[0]; if (!r || r.state !== 'WAIT') return { ok: false, why: '대기 중인 환불 신청이 아닙니다' };
    var led = PW.db.ledger.filter(function (l) { return l.id === r.ledgerId; })[0];
    if (led) { led.kind = 'WITHDRAW'; led.memo = '예치금 환불 완료 (' + r.bank + ' ' + r.account + ')'; }
    r.state = 'DONE'; r.doneAt = PW.now(); r.memo = memo || r.memo;
    // 예치금 환불 알림(DEPOSIT_REFUND) 하나만 — 쪽지를 따로 보내지 않음
    tell(r.memberId, 'DEPOSIT_REFUND', { amount: r.amount, '계좌': r.bank + ' ' + r.account }, { by: actor, key: 'refund:' + r.id }, '예치금 환불이 완료되었습니다', PW.won(r.amount) + '을 ' + r.bank + ' ' + r.account + ' 계좌로 보냈습니다.', actor);
    PW.save(); return { ok: true };
  };
  PW.rejectRefund = function (reqId, actor, memo) {
    var r = PW.db.refundReqs.filter(function (x) { return x.id === reqId; })[0], m = r && PW.member(r.memberId); if (!r || r.state !== 'WAIT') return { ok: false, why: '대기 중인 환불 신청이 아닙니다' };
    U.ledger(m, 'REFUND', r.amount, null, '예치금 환불 거절 · 잔액으로 되돌림' + (memo ? ' (' + memo + ')' : ''));
    var back = PW.db.ledger[PW.db.ledger.length - 1]; if (back) { back.sub = 'REFUND_REJECT'; back.kindName = '환불 거절(되돌림)'; back.refundReqId = r.id; }   // 사용구분 글: 화면은 PW.ledgerKindName(줄) 로 읽는다
    r.state = 'REJECT'; r.doneAt = PW.now(); r.memo = memo || '';
    var why = String(memo || '').trim(); if (why && !/[.!?]$/.test(why)) why += '.';
    tell(r.memberId, 'DEPOSIT_REFUND_NO', { amount: r.amount, '까닭': why || '사유는 고객센터에 문의해 주십시오.' }, { by: actor, key: 'refund:' + r.id }, '예치금 환불 신청이 반려되었습니다', (why || '사유는 고객센터에 문의해 주십시오.') + ' 신청 금액 ' + PW.won(r.amount) + '은 예치금 잔액으로 되돌렸습니다.', actor);
    PW.save(); return { ok: true };
  };
  /* 자료 대조: 돈이 어긋난 곳을 찾아 돌려줌(없으면 빈 배열). kind: ledger 잔액≠장부 / payment 결제 기록≠비용 / deposit 낼 비용 없는 주문에 걸린 대기 입금 신청 / coupon 쓴 쿠폰의 비용 없음 / stock 재고 음수 */
  PW.audit = function () {
    var db = PW.db, out = [], ch = {}, by = {};
    function add(kind, text, ref) { out.push({ kind: kind, text: text, ref: ref || '' }); }
    db.members.forEach(function (m) {
      var s = db.ledger.filter(function (l) { return l.memberId === m.id; }).reduce(function (a, l) { return a + l.amount; }, 0);
      if (s !== (m.balance || 0)) add('ledger', m.name + ' 예치금 잔액 ' + PW.won(m.balance) + ' ≠ 장부 합 ' + PW.won(s), m.id);
      (m.coupons || []).forEach(function (c) {
        if (!c.usedAt || !c.chargeId) return;
        var o = PW.order(c.orderId), x = o && (o.charges || []).filter(function (k) { return k.id === c.chargeId; })[0];
        if (!x || x.couponId !== c.id) add('coupon', m.name + ' 쿠폰 "' + c.name + '" 이 쓰인 비용 건이 없습니다', c.id);
      });
    });
    db.orders.concat(db.merged || [], db.deleted || []).forEach(function (o) {
      (o.charges || []).forEach(function (c) { ch[c.id] = { c: c, o: o }; });
      if (o.type === 'stock') o.items.forEach(function (i) { if (+i.remain < 0) add('stock', o.id + ' ' + (i.name || '') + ' 남은 수량 ' + i.remain, o.id); });
    });
    PW.livePayments().forEach(function (p) { (by[p.chargeId] = by[p.chargeId] || []).push(p); if (!ch[p.chargeId]) add('payment', p.orderId + ' 비용 건이 없는 결제 기록 ' + PW.won(p.amount), p.id); });
    Object.keys(ch).forEach(function (id) {
      var c = ch[id].c, sum = (by[id] || []).reduce(function (a, p) { return a + p.amount; }, 0);
      if (c.state === 'PAID' && sum !== c.amount) add('payment', ch[id].o.id + ' ' + PW.CHARGE_TYPE[c.type] + ' 결제완료 ' + PW.won(c.amount) + ' ≠ 결제 기록 합 ' + PW.won(sum), id);
      if (c.state === 'WAIT' && sum !== (c.paidPart || 0)) add('payment', ch[id].o.id + ' ' + PW.CHARGE_TYPE[c.type] + ' 미결제인데 결제 기록 ' + PW.won(sum) + ' (일부 결제 ' + PW.won(c.paidPart || 0) + ')', id);
    });
    db.depositReqs.forEach(function (r) {
      if (r.state !== 'WAIT') return;
      (r.orderIds || []).forEach(function (oid) {
        var o = PW.order(oid), ids = r.chargeIds && r.chargeIds.length ? r.chargeIds : null;
        if (!o || !PW.openCharges(o).some(function (c) { return !ids || ids.indexOf(c.id) >= 0; })) add('deposit', '입금 신청 ' + PW.won(r.amount) + ' 이 낼 비용이 없는 주문 ' + oid + ' 에 걸려 있습니다', r.id);
      });
    });
    return out;
  };
  /* 세금계산서 발행 요청: 주문의 taxInvoice{req, email, done, doneAt} */
  PW.taxRequests = function () { return PW.db.orders.filter(function (o) { return o.taxInvoice && o.taxInvoice.req; }); };
  PW.setTaxDone = function (orderId, done, actor) {
    var o = PW.order(orderId); if (!o || !o.taxInvoice || !o.taxInvoice.req) return { ok: false, why: '세금계산서 요청이 없는 주문입니다' };
    o.taxInvoice.done = !!done; o.taxInvoice.doneAt = done ? PW.now() : '';
    // 세무정산 발행 기록(taxDocs)도 같은 값으로 맞춘다(카드 결제는 카드 전표가 증빙이라 뺌)
    var rowsNow = PW.taxRows({});
    taxGroups(PW.livePayments().filter(function (p) { return p.orderId === o.id && p.method !== 'card'; })).forEach(function (g) {
      var d = groupDoc(g); if (!d) { d = { payId: g.primary, kind: 'TAX', state: 'REQ', date: '', who: '', req: true }; PW.db.taxDocs.push(d); }
      PW.db.taxDocs = PW.db.taxDocs.filter(function (x) { return x === d || g.ids.indexOf(x.payId) < 0; }); d.payId = g.primary;
      d.kind = 'TAX'; d.req = true; d.state = done ? 'DONE' : 'REQ'; d.date = done ? PW.now().slice(0, 10) : ''; d.who = done ? (actor || '관리자') : '';
      var row = rowsNow.filter(function (r) { return r.payId === g.primary && !r.cancelled; })[0];
      if (done) d.total = row ? row.total : g.gross; else delete d.total;
    });
    U.log(o, actor || '관리자', '세금계산서 ' + (done ? '발행 처리' : '발행 취소')); PW.save(); return { ok: true };
  };

  /* ---------- 세무정산: 결제 건별 공급가액·부가세, 세금계산서·현금영수증 발행 기록 ----------
     db.taxDocs[] = { payId, kind 'TAX'(세금계산서)|'CASH'(현금영수증), state 'REQ'(요청)|'DONE'(발행완료), date(발행일), who, req(고객 요청에서 온 것) }
     db.settings.tax = { rate(부가세율 %), taxable[과세로 보는 비용 종류] } — 기본은 전체 금액을 부가세 포함 합계로 본다(과세 범위는 세무사 확인 뒤 이 값만 바꿈) */
  PW.TAX_TYPE = { SHIP: '배송비', BUY: '구매비', EXTRA: '추가', CUSTOMS: '관세', RETURN: '반품' };
  PW.TAX_KIND = { TAX: '세금계산서', CASH: '현금영수증' };
  PW.TAX_STATE = { REQ: '요청', DONE: '발행완료' };
  PW.PAY_METHOD_NAME = { deposit: '예치금', bank: '무통장', card: '카드' };
  function taxDoc(payId) { return (PW.db.taxDocs || []).filter(function (d) { return d.payId === payId; })[0]; }
  PW.ensure(function (db) {
    db.taxDocs = db.taxDocs || [];
    db.settings.tax = db.settings.tax || {};
    if (db.settings.tax.rate === undefined) db.settings.tax.rate = 10;
    if (!db.settings.tax.taxable) db.settings.tax.taxable = ['SHIP', 'BUY', 'EXTRA', 'CUSTOMS', 'RETURN'];
    // 주문에 세금계산서 요청 표시(taxInvoice.req/done)가 있으면 그 주문의 결제 건에 발행 기록을 맞춰 둔다(없는 것만)
    var has = {}; db.taxDocs.forEach(function (d) { has[d.payId] = 1; });
    (db.orders || []).forEach(function (o) {
      var t = o.taxInvoice; if (!t || !t.req) return;
      (db.payments || []).forEach(function (p) {
        if (p.orderId !== o.id || p.state === 'CANCEL' || p.method === 'card' || has[p.id]) return;
        db.taxDocs.push({ payId: p.id, kind: 'TAX', state: t.done ? 'DONE' : 'REQ', date: t.done ? String(t.doneAt || '').slice(0, 10) : '', who: '', req: true }); has[p.id] = 1;
      });
    });
    if (!db.taxSeeded) { // 가짜 시험 자료(한 번만): 사업자 회원의 결제 건을 세금계산서 요청으로
      db.taxSeeded = true;
      (db.payments || []).forEach(function (p) {
        var m = (db.members || []).filter(function (x) { return x.id === p.memberId; })[0];
        if (m && m.kind === 'biz' && p.state !== 'CANCEL' && p.method !== 'card' && !has[p.id]) { db.taxDocs.push({ payId: p.id, kind: 'TAX', state: 'REQ', date: '', who: '', req: true }); has[p.id] = 1; }
      });
    }
    if (!db._taxReqFix) { // 세금계산서 요청 기록(세무정산)은 있는데 주문에 요청 표시가 없어 세금계산서요청 화면·위 띠 건수와 어긋나던 것 — 주문 쪽 표시를 한 번 맞춤
      db._taxReqFix = true;
      db.taxDocs.forEach(function (d) {
        if (!d.req || d.kind !== 'TAX') return;
        var p = (db.payments || []).filter(function (x) { return x.id === d.payId; })[0]; if (!p || p.state === 'CANCEL') return;
        var o = (db.orders || []).filter(function (x) { return x.id === p.orderId; })[0]; if (!o || (o.taxInvoice && o.taxInvoice.req)) return;
        var mm = (db.members || []).filter(function (x) { return x.id === o.memberId; })[0] || {};
        o.taxInvoice = { req: true, email: mm.taxEmail || mm.email || '', done: false, doneAt: '' };
      });
      (db.orders || []).forEach(function (o) { // done 은 그 주문의 결제 건이 모두 발행완료일 때만
        var t = o.taxInvoice; if (!t || !t.req || t.done) return;
        var ps = (db.payments || []).filter(function (p) { return p.orderId === o.id && p.state !== 'CANCEL' && p.method !== 'card'; });
        if (ps.length && ps.every(function (p) { return db.taxDocs.some(function (d) { return d.payId === p.id && d.state === 'DONE'; }); })) { t.done = true; t.doneAt = t.doneAt || PW.now(); }
      });
    }
  });
  /* 합계 → 공급가액·부가세. 과세 종류면 공급가액 = 합계/(1+세율) 반올림, 부가세 = 합계 − 공급가액. 과세가 아닌 종류면 부가세 0 */
  PW.taxSplit = function (total, type) {
    var cf = PW.db.settings.tax || {}, rate = cf.rate === undefined ? 10 : +cf.rate || 0, on = !cf.taxable || cf.taxable.indexOf(type) >= 0;
    total = Math.round(+total || 0);
    if (!on || !rate) return { supply: total, vat: 0 };
    var supply = Math.round(total / (1 + rate / 100)); return { supply: supply, vat: total - supply };
  };
  /* 세무정산 줄. filter = { from, to(결제일), q(회원 이름·아이디·사서함), mkind 'person'|'biz', doc 'TAX'|'CASH'|'NONE', state 'REQ'|'DONE'|'NONE', type(비용 종류) }
     결제 취소(CANCEL)는 뺀다. 발행 기록이 없는 결제는 증빙 미발행·발행상태 미요청(주문에 요청 표시가 있으면 세금계산서 요청으로 읽음) */
  /* 결제 기록을 증빙 단위로 묶음: 비용 한 건 = 증빙 한 줄(예치금 + 무통장으로 나눠 낸 것은 한 줄, 카드로 낸 몫은 카드 전표가 증빙이라 따로 한 줄).
     → [{ids[결제 id], primary(대표 결제 id), pays[], chargeId, card, gross(낸 돈 합)}]. list 를 안 주면 살아 있는 결제 전부 */
  function taxGroups(list) {
    var by = {}, out = [];
    (list || PW.livePayments()).forEach(function (p) {
      var k = p.chargeId ? p.chargeId + '|' + (p.method === 'card' ? 'card' : 'cash') : 'p|' + p.id, g = by[k];
      if (!g) { g = by[k] = { ids: [], pays: [], primary: p.id, chargeId: p.chargeId || '', card: p.method === 'card', gross: 0 }; out.push(g); }
      g.ids.push(p.id); g.pays.push(p); g.gross += Math.round(+p.amount || 0);
    });
    return out;
  }
  function groupOf(payId) { return taxGroups().filter(function (g) { return g.ids.indexOf(payId) >= 0; })[0]; }
  function groupDoc(g) { var ds = (PW.db.taxDocs || []).filter(function (d) { return g.ids.indexOf(d.payId) >= 0; }); return ds.filter(function (d) { return d.state === 'DONE'; })[0] || ds[0]; }
  function chargeOf(o, id) { return o && (o.charges || []).filter(function (c) { return c.id === id; })[0]; }
  /* 그 비용 건에서 결제 뒤 돌려준 돈(구매대행 상품취소 환불 등): 결제 기록에 환불액이 연결돼 있으면(p.refunded) 그 합, 없으면 비용 건의 refunded */
  function payBack(p) { return PW.payRefunded ? PW.payRefunded(p) : +p.refunded || 0; }
  function refundedOf(o, chargeId, pays) {
    var c = chargeOf(o, chargeId), byPay = (pays || []).reduce(function (s, p) { return s + payBack(p); }, 0);
    return Math.max(byPay, c ? +c.refunded || 0 : 0);
  }
  function taxRow(g, o, cancelled) {
    var p = g.pays[0], m = PW.member(p.memberId) || {}, d = groupDoc(g), t = o && o.taxInvoice, biz = m.kind === 'biz';
    if (!d && !cancelled && t && t.req && !g.card) d = { payId: g.primary, kind: 'TAX', state: t.done ? 'DONE' : 'REQ', date: t.done ? String(t.doneAt || '').slice(0, 10) : '', who: '', req: true };
    var kinds = {}, names = []; g.pays.forEach(function (x) { if (!kinds[x.method]) { kinds[x.method] = 1; names.push(PW.PAY_METHOD_NAME[x.method] || x.method); } });
    var total = cancelled ? 0 : Math.max(0, g.gross - (g.refundShare || 0)), sp = PW.taxSplit(total, p.type);
    // 발행완료 뒤에 금액이 달라졌으면(부분 환불) 정정 필요, 결제가 취소됐으면 수정 발행 필요
    var amend = !cancelled && !!d && d.state === 'DONE' && d.total != null && +d.total !== total;
    var stateName = d ? PW.TAX_STATE[d.state] : '미요청';
    if (cancelled) stateName = '발행완료 · 결제취소(수정 발행 필요)'; else if (amend) stateName = '발행완료 · 금액 바뀜(정정 필요)';
    return { payId: g.primary, payIds: g.ids.slice(), chargeId: g.chargeId, at: p.at, date: String(p.at || '').slice(0, 10), orderId: p.orderId, memberId: p.memberId, name: m.name || '(없는 회원)', loginId: m.loginId || '', box: m.box || '',
      mkind: biz ? 'biz' : 'person', mkindName: biz ? '사업자' : '개인', bizNo: m.bizNo || '', bizName: biz ? (m.bizName || m.name || '') : '', ceo: m.ceo || '', addr: m.addr || '', email: (t && t.email) || m.taxEmail || m.email || '', phone: m.phone || '',
      type: p.type, typeName: PW.TAX_TYPE[p.type] || PW.CHARGE_TYPE[p.type] || p.type, supply: sp.supply, vat: sp.vat, total: total,
      gross: g.gross, refunded: cancelled ? 0 : (g.refundShare || 0), cancelled: !!cancelled, cancelAt: cancelled ? (d && d.payCancelAt) || p.cancelAt || '' : '', amend: amend, issuedTotal: d && d.total != null ? +d.total : null,
      method: names.length > 1 ? 'mixed' : p.method, methodName: names.join(' + '), card: g.card,
      kind: d ? d.kind : '', kindName: d ? PW.TAX_KIND[d.kind] : '미발행', state: d ? d.state : '', stateName: stateName, docDate: d ? d.date || '' : '', who: d ? d.who || '' : '' };
  }
  /* 4차에 바뀐 점
     · 비용 한 건 = 한 줄: 예치금 + 무통장으로 나눠 낸 결제는 한 줄(payId = 대표 결제, payIds = 묶인 결제 전부, methodName '예치금 + 무통장'). 공급가액·부가세를 합계에서 한 번만 나눠 1원 어긋남이 없음
     · 결제 뒤 돌려준 돈(구매대행 상품취소 환불)은 뺀 금액이 total(gross 낸 돈, refunded 돌려준 돈). 이미 발행완료한 줄의 금액이 달라졌으면 amend:true · stateName '발행완료 · 금액 바뀜(정정 필요)'
     · 발행완료한 결제를 취소하면 줄을 지우지 않고 cancelled:true 줄(금액 0, stateName '발행완료 · 결제취소(수정 발행 필요)')로 남김 → PW.setTaxDoc(payId, '') (발행취소)로 정리하면 사라짐 */
  PW.taxRows = function (filter) {
    var f = filter || {}, q = String(f.q || '').trim().toLowerCase(), groups = taxGroups(), rows = [], left = {};
    // 돌려준 돈: 결제 기록에 연결된 환불액(payments[].refunded)은 그 줄에서 그대로 빼고, 연결 없이 비용 건에만 적힌 옛 환불분은 현금성(예치금·무통장) 줄에서 먼저, 남으면 카드 줄에서 뺌
    var own = {};
    groups.forEach(function (g) { g.refundOwn = g.pays.reduce(function (s, p) { return s + payBack(p); }, 0); if (g.chargeId) own[g.chargeId] = (own[g.chargeId] || 0) + g.refundOwn; });
    groups.forEach(function (g) {
      var o = PW.order(g.pays[0].orderId); if (!g.chargeId || left[g.chargeId] !== undefined) return;
      left[g.chargeId] = Math.max(0, refundedOf(o, g.chargeId, PW.livePayments().filter(function (p) { return p.chargeId === g.chargeId; })) - own[g.chargeId]);
    });
    groups.slice().sort(function (a, b) { return (a.card ? 1 : 0) - (b.card ? 1 : 0); }).forEach(function (g) {
      var r = Math.min(g.gross, g.refundOwn), more = g.chargeId ? Math.min(g.gross - r, left[g.chargeId] || 0) : 0; g.refundShare = r + more; if (more) left[g.chargeId] -= more;
    });
    groups.forEach(function (g) { rows.push(taxRow(g, PW.order(g.pays[0].orderId), false)); });
    // 발행완료 뒤 취소된 결제: 취소 줄로 남김
    var gone = PW.db.payments.filter(function (p) { return p.state === 'CANCEL' && (PW.db.taxDocs || []).some(function (d) { return d.payId === p.id && d.state === 'DONE'; }); });
    taxGroups(gone).forEach(function (g) { rows.push(taxRow(g, PW.order(g.pays[0].orderId), true)); });
    return rows.filter(function (r) {
      if (f.from && r.date < f.from) return false;
      if (f.to && r.date > f.to) return false;
      if (q && [r.name, r.loginId, r.box].join(' ').toLowerCase().indexOf(q) < 0) return false;
      if (f.mkind && r.mkind !== f.mkind) return false;
      if (f.doc && (f.doc === 'NONE' ? r.kind !== '' : r.kind !== f.doc)) return false;
      if (f.state && (f.state === 'NONE' ? r.state !== '' : r.state !== f.state)) return false;
      if (f.type && r.type !== f.type) return false;
      return true;
    }).sort(function (a, b) { return String(b.at).localeCompare(String(a.at)) || String(b.payId).localeCompare(String(a.payId)); });
  };
  PW.taxSum = function (rows) { return (rows || []).reduce(function (s, r) { s.supply += r.supply; s.vat += r.vat; s.total += r.total; s.n++; return s; }, { supply: 0, vat: 0, total: 0, n: 0 }); };
  /* 손봐야 할 증빙: 발행완료 뒤 결제가 취소됐거나(cancelled) 금액이 바뀐(amend) 줄 — 화면 머리·위 띠 건수용 */
  PW.taxAlerts = function () { return PW.taxRows({}).filter(function (r) { return r.cancelled || r.amend; }); };
  /* 발행 기록 바꾸기. state: 'DONE'(발행완료 처리) · 'REQ'(요청으로) · ''(발행취소 — 요청에서 온 것은 요청으로 되돌리고, 아니면 기록을 지움)
     kind 를 안 주면 이미 있는 기록의 종류, 없으면 사업자 = 세금계산서 · 개인 = 현금영수증. 카드 결제는 카드 전표가 증빙이라 건너뜀(skipped) */
  PW.setTaxDoc = function (payIds, state, who, kind) {
    var ids = Array.isArray(payIds) ? payIds : [payIds], n = 0, skipped = 0, touched = {};
    if (['DONE', 'REQ', ''].indexOf(state || '') < 0) return { ok: false, why: '발행 상태 값이 올바르지 않습니다' };
    if (kind && !PW.TAX_KIND[kind]) return { ok: false, why: '증빙 종류가 올바르지 않습니다' };
    var seenG = {}, rowsNow = null;
    ids.forEach(function (id) {
      var any = PW.db.payments.filter(function (x) { return x.id === id; })[0]; if (!any) { skipped++; return; }
      if (any.state === 'CANCEL') { // 취소된 결제의 발행 기록: 발행취소(수정 발행을 마침)만 받는다 — 같은 비용 건의 취소된 결제 기록을 함께 지움
        var gone = PW.db.payments.filter(function (x) { return x.state === 'CANCEL' && (any.chargeId ? x.chargeId === any.chargeId && (x.method === 'card') === (any.method === 'card') : x.id === any.id); }).map(function (x) { return x.id; });
        var had = PW.db.taxDocs.filter(function (x) { return gone.indexOf(x.payId) >= 0 && x.state === 'DONE'; });
        if (state || !had.length) { skipped++; return; }
        PW.db.taxDocs = PW.db.taxDocs.filter(function (x) { return gone.indexOf(x.payId) < 0; });
        var oc = PW.order(any.orderId); if (oc) { oc.log = oc.log || []; oc.log.push({ at: PW.now(), actor: who || '관리자', text: '취소된 결제의 증빙 발행취소(수정 발행) 처리', internal: true }); }
        n++; touched[any.orderId] = 1; return;
      }
      var g = groupOf(id); if (!g) { skipped++; return; }
      if (seenG[g.primary]) return; seenG[g.primary] = 1;   // 같은 줄(묶인 결제)을 두 번 넘겨도 한 번만
      var p = g.pays[0];
      if (g.card) { skipped++; return; }
      var d = groupDoc(g), m = PW.member(p.memberId) || {};
      // 묶인 결제의 기록은 대표 결제 하나로 모음
      PW.db.taxDocs = PW.db.taxDocs.filter(function (x) { return x === d || g.ids.indexOf(x.payId) < 0; }); if (d) d.payId = g.primary;
      if (!state) {
        if (!d || d.state !== 'DONE') { skipped++; return; }
        if (d.req) { d.state = 'REQ'; d.date = ''; d.who = ''; delete d.total; } else PW.db.taxDocs = PW.db.taxDocs.filter(function (x) { return x !== d; });
      } else {
        // 금액이 바뀐 발행완료 줄(정정 필요)은 다시 [발행완료]를 누르면 지금 금액으로 고쳐 적음
        rowsNow = rowsNow || PW.taxRows({}); var row = rowsNow.filter(function (r) { return r.payId === g.primary && !r.cancelled; })[0], nowTotal = row ? row.total : g.gross;
        if (d && d.state === state && (!kind || d.kind === kind) && !(state === 'DONE' && d.total != null && +d.total !== nowTotal)) { skipped++; return; }
        if (!d) { d = { payId: g.primary, kind: kind || (m.kind === 'biz' ? 'TAX' : 'CASH'), state: state, date: '', who: '', req: state === 'REQ' }; PW.db.taxDocs.push(d); }
        if (kind) d.kind = kind;
        d.state = state; d.date = state === 'DONE' ? PW.now().slice(0, 10) : ''; d.who = state === 'DONE' ? (who || '관리자') : '';
        if (state === 'DONE') d.total = nowTotal; else delete d.total;
        // 세금계산서 요청으로 돌리면 주문에도 요청 표시(세금계산서요청 화면·위 띠 건수와 같게)
        if (state === 'REQ' && d.kind === 'TAX') { var or = PW.order(p.orderId); if (or && !(or.taxInvoice && or.taxInvoice.req)) or.taxInvoice = { req: true, email: m.taxEmail || m.email || '', done: false, doneAt: '' }; }
      }
      n++; touched[p.orderId] = 1;
    });
    // 주문의 세금계산서 요청 표시(고객 화면이 읽음)를 결제 건 기록과 맞춤: 그 주문의 결제 건이 모두 발행완료면 done
    Object.keys(touched).forEach(function (oid) {
      var o = PW.order(oid); if (!o || !o.taxInvoice || !o.taxInvoice.req) return;
      var gs = taxGroups(PW.livePayments().filter(function (p) { return p.orderId === oid && p.method !== 'card'; }));
      var all = gs.length > 0 && gs.every(function (g) { var d = groupDoc(g); return d && d.state === 'DONE'; });
      if (!!o.taxInvoice.done !== all) { o.taxInvoice.done = all; o.taxInvoice.doneAt = all ? PW.now() : ''; U.log(o, who || '관리자', '세금계산서 ' + (all ? '발행 처리' : '발행 취소')); }
    });
    if (!n) return { ok: false, why: skipped ? '바꿀 건이 없습니다(카드 결제·이미 같은 상태·발행 전인 건은 건너뜁니다)' : '결제 건을 선택해 주십시오', skipped: skipped };
    PW.save(); return { ok: true, n: n, skipped: skipped };
  };
})(typeof window !== 'undefined' ? window : globalThis);
