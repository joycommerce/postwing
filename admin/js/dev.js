/* 포스트윙 관리자 화면 — 개발관리 (포스트윙에만 있는 메뉴)
   개발보드(아이디어 · 대기 · 개발 중 · 완료 카드) / 시스템 현황(연동 · 자료 · 화면 수)
   카드는 주문 자료(pw_v2)와 따로 pw_devboard 에 둔다 — 주문 자료를 초기화해도 메모가 남게.
   아래 SEED 는 개발 쪽이 올리는 카드다. 새 판에 카드가 늘면 처음 보는 것만 보드에 더해지고,
   대표님이 옮기거나 고친 카드는 덮어쓰지 않는다. */
(function () {
  'use strict';
  const { $, $$, esc, num, toast, opts } = ADM;
  ADM.css('dev');
  const MENU = '개발관리', KEY = 'pw_devboard';
  const COLS = [['plan', '아이디어 · 대기'], ['doing', '개발 중'], ['done', '완료']];
  const AREAS = ['고객 화면', '관리자', '연동', '운영', '대표 결정'];
  const AREA_TAG = { '고객 화면': 'ok', '관리자': 'gray', '연동': 'warn', '운영': 'gray', '대표 결정': 'bad' };

  const SEED = [
    /* 대기 */
    ['s-unipass', 'wait', '연동', '통관고유부호 실제 검증 (관세청 유니패스)', '보류. 유니패스 사업자 계정이 없어 인증키를 못 받음. 지금은 형식(P+숫자 12자리)만 확인. 계정을 만들어 인증키가 나오면 준비해 둔 서버 코드에 넣고 연결.'],
        ['s-bizinfo', 'wait', '고객 화면', '바닥 글 사업자 정보 넣기', '사업자등록이 끝나면 고객 화면 바닥과 회사소개에 대표자·사업자등록번호·통신판매업 신고번호 줄을 넣음. 개인정보 보호책임자 이름도 그때 정함. 그 전에는 줄을 보이지 않음.'],
    ['s-github', 'wait', '운영', '저장소를 전용 조직으로 옮기기', '조직을 만들고 저장소를 옮긴 뒤 도메인 연결을 다시 확인.'],
    ['s-bulk', 'wait', '고객 화면', '엑셀 대량 등록을 아름 양식으로', '26열 양식, 묶음번호로 주문 나누기, 줄별 수정 표. 지금은 임시저장 주문으로 만드는 데까지.'],
    ['s-server', 'done', '연동', '서버·DB 구축', '12/7 운영 서버(서울)와 DB 를 세우고 12/16 부터 모든 자료를 서버에 저장. 매일 새벽 백업.'],
    ['s-pg', 'wait', '연동', '카드·가상계좌 결제 연동 (PG)', 'PG 사 계약 뒤 진행. 지금은 예치금·무통장 흐름만 동작.'],
    ['s-alim', 'wait', '연동', '알림톡·문자 발송 연동', '발송 대행사 계약과 발신번호 등록 뒤 진행. 지금은 모의 발송으로 기록만 남음.'],
    ['s-real', 'wait', '대표 결정', '실제 값 받기: 요금표 · 센터 주소 · 전화 · 입금 계좌 · 사업자번호', '넣은 것: 중국 센터 주소·받는 사람(12/27), 해운 1kg 요금(12/27), 고객센터 전화·주소(12/29). 남은 것: 입금 계좌 · 이메일 · 카톡 채널 · 사업자번호(법인 등록 뒤).'],
    ['s-scope', 'wait', '대표 결정', '빼도 되는 메뉴 정하기', '아름을 그대로 따라 만든 재고 신청 · 미니몰 · 1688 상품검색 · 이벤트 · 쇼핑정보 가운데 안 쓰는 것.'],
    ['s-acct', 'wait', '운영', '샘플 사이트 계정 보관 방법', 'Aside 가 샘플 사이트 저장을 막음. 윈도우 자격 증명에 두는 안이 남아 있음.'],
    /* 개발 중 */
    ['s-paymem', 'done', '고객 화면', '결제 · 회원 · 조회 화면 검수 수정', '관리자 검수에서 나온 38건 가운데 결제·예치금·회원가입·조회 쪽. 12/16 100가지 시험과 보안 점검까지 반영해 끝냄.'],
    ['s-admtext', 'done', '관리자', '관리자 화면 글자를 아름과 맞추기', '구역 제목 · 상태 이름 · 검색 칸 · 열 · 단추 글자. 12/16 100가지 시험과 보안 점검까지 반영해 끝냄.'],
    ['s-storefix', 'done', '관리자', '공용 규칙 보완', '쿠팡 입고 칸 잠금, 접수 뒤 고객 수정 제한, 관세 달러 계산, 상품 단위 오류무시, 묶음 조건. 12/16 100가지 시험과 보안 점검까지 반영해 끝냄.'],
    /* 아이디어 */
    ['s-cargo', 'idea', '연동', '관세청 화물 진행 조회 연결', '통관 단계(반입·수리·반출)를 배송 조회에 함께 표시. 유니패스 인증키가 있어야 함.'],
    ['s-coupang', 'idea', '연동', '쿠팡 입고 예약 자료 자동 채우기', '입고 예약번호만 넣으면 센터·예약일·바코드를 불러오기.'],
    ['s-app', 'idea', '운영', '작업자 모바일을 앱처럼 설치', '창고 작업자가 휴대폰 바탕화면에서 바로 열어 송장 찍기.'],
    /* 완료 */
    ['s-home', 'done', '고객 화면', '홈페이지 · 색 시안 · 로고', ''],
    ['s-domain', 'done', '운영', 'postwing.co.kr 도메인 · 보안 접속(HTTPS)', ''],
    ['s-front', 'done', '고객 화면', '고객 화면 33개 (신청서 3종 · 마이페이지 · 결제 · 조회 · 고객센터 등)', '아름 구성 기준.'],
    ['s-admin', 'done', '관리자', '관리자 3판 · 작업자 모바일', '대행종합관리 · 회원 · 게시판 · 홈페이지 · 쿠폰 · SMS · 환경설정.'],
    ['s-flow', 'done', '운영', '통합 시험 17항목', '고객 신청 → 입고 · 청구 → 결제 → 출고 → 조회.'],
    ['s-study', 'done', '운영', '아름 · 네오티 샘플 분석과 실주문 시험', '접수부터 출고 완료까지 실측.'],
    ['s-orderfix', 'done', '고객 화면', '주문 흐름 수정 60건', '주문 복사 · 묶음 · 오류입고 · 쿠팡 입고 칸 잠금 · 항공 금지 품목.'],
    ['s-site', 'done', '고객 화면', '홈페이지가 관리자 글을 읽음', '배너 · 공지 · 출항 스케줄 · 환율 · 팝업 · 게시판.'],
    /* 4차 (2026-12-02) — 새 id 라 이미 본 브라우저의 보드에도 한 번 더해진다 */
    ['s-r4-qa', 'done', '운영', '4차 검수 10개 완료', '검수 일꾼 9명 + GPT 코드 검수. 주문전체 · 주문팝업 · 돈 흐름 · 입고출고·모바일 · 상품·입금·노데이터 · 회원·쿠폰·SMS · 설정·게시판·홈 · 고객 전체 흐름 · 아름 실측.', '2026-12-02'],
    ['s-r4-shared', 'done', '관리자', '4차 공용 계층 수정', '주문·결제 규칙 38건, 회원·알림·설정·사이트 규칙 46건 고침. 기본정보가 새로고침 뒤 가짜 값으로 바뀌던 것, 랙 이동 때 원래 랙이 지워지던 것, 지운 부가서비스가 되살아나던 것 포함.', '2026-12-02'],
    ['s-r4-rate', 'done', '관리자', '운임표를 직꾸 기준으로 (구간 요율)', '직꾸 공개 운임표의 식을 기본값으로 넣음. 무게 구간마다 식이 다른 구간 요율 지원. 환경설정 > 배송비요율 등록 팝업에서 구간별로 고침. 직꾸에 없는 구간(이우 해운 · 광저우)은 위해 값을 임시로 씀.', '2026-12-02'],
    ['s-r4-login', 'done', '관리자', '관리자 로그인 · 등급별 메뉴 권한', 'Logout 을 누르면 로그인 화면. 로그인한 관리자는 등급별 메뉴 권한대로 큰 메뉴가 가려짐. 정보수정 팝업.', '2026-12-02'],
    ['s-r4-board', 'done', '관리자', '게시판 글쓰기 화면 · 글 편집기', '글쓰기·글수정을 팝업에서 화면으로(제목 · 공지글 여부 · 머릿글 · 상태 · 본문 · 첨부). 굵게 · 색 · 정렬 · 링크 · 사진 편집 띠를 글쓰기 · 페이지 · 팝업 · 이벤트 · 미니몰 상세설명에 넣음.', '2026-12-02'],
    ['s-r4-screens', 'done', '관리자', '4차 화면 수정', '주문전체 · 주문 팝업 · 입금·노데이터·모바일 · 회원·SMS·세무정산 · 환경설정 · 랙 · 게시판 · 홈페이지 · 미니몰 · 고객 화면 반영.', '2026-12-02'],
    ['s-r4-stock', 'done', '관리자', '재고 화면 제작', '재고 목록(상품 단위 표 · 재고번호 · 상품상태) · 재고배송내역 · 팝업 4개(재고상품 수정 · 추가 · 재고 로그 · 신청 내역).', '2026-12-02'],
    ['s-r4-ratefix', 'wait', '대표 결정', '운임표 확정 값', '지금은 직꾸 공개 운임표 기준. 이우 해운 · 광저우 구간은 위해 값을 임시로 넣음. 확정 값을 주시면 배송비요율에 넣음.', '2026-12-02'],
    ['s-r4-addon', 'wait', '대표 결정', '부가서비스 항목 · 금액표', '지금 63개는 직꾸 신청서 값. 아름 샘플(13개)과 항목 · 금액이 다름. 어느 쪽으로 둘지 결정 필요.', '2026-12-02'],
    /* 2026-12-29 — 실제 상태와 맞춤(영업 시작) */
    ['s-1229-band', 'done', '대표 결정', '국내 택배 운송장 번호 대역 넣기', '특송사에서 받은 CJ대한통운 5만 개를 위해 해운 4만 · 항공 1만으로 넣음(12/31). LCL 은 택배 운송장을 쓰지 않음.', '2026-12-29'],
    ['s-1229-bank', 'wait', '대표 결정', '입금 계좌 넣기', '지금은 임시 번호라 고객이 무통장·예치금 입금을 할 수 없음. 계좌를 주시면 바로 넣음.', '2026-12-29'],
    ['s-1229-sec', 'wait', '운영', '해킹 대비 남은 것', '복구 연습(빈 서버에 백업 올려 보기) · 사고 대응 순서서 · 침입 알림 · 관리자 2단계 인증.', '2026-12-29'],
    ['s-1229-mobile', 'done', '고객 화면', '고객 모바일 화면', '12/18 반영.', '2026-12-29'],
    ['s-1229-search', 'done', '운영', '네이버 · 구글 검색 등록', '「포스트윙」 검색 첫 번째에 첫 화면이 나옴. 매일 아침 반려 여부 확인.', '2026-12-29'],
    ['s-1229-backup', 'done', '운영', '매일 백업 · 서버 지킴이', '새벽 백업을 서버와 서버 밖에 보관. 5분마다 살아 있는지 확인.', '2026-12-29'],
    ['s-0102-fx', 'done', '운영', '적용환율 208원 · 손해 막기', '적용환율이 고시환율보다 낮아 구매대행이 손해였음. 208원으로 올리고, 고시환율 이하 값은 저장되지 않게 함. 남은 것: 고시환율을 매주 자동으로 받아 오기.', '2027-01-02'],
  ].map(a => ({ id: a[0], col: a[1] === 'idea' || a[1] === 'wait' ? 'plan' : a[1], area: a[2], title: a[3], memo: a[4], date: a[5] || '2026-11-30', by: '개발' }));

  /* 올린 카드의 칸 옮기기(개발 쪽) — 이미 카드가 있는 브라우저에도 한 번만 반영한다(d.seen 에 표시).
     대표님이 다른 칸으로 옮겨 둔 카드는 건드리지 않고(from 칸에 그대로 있을 때만), 글은 올릴 때 글 그대로일 때만 새 글로 바꾼다 */
  const MOVES = [
    ['mv-1231-band', 's-1229-band', 'plan', 'done', '지금 대역은 시험용 번호. 택배 계약처에서 받은 실제 번호 범위를 환경설정 > 운송장 대역에 넣어야 출고 때 실제 송장이 붙음.'],
    ['mv-1229-server', 's-server', 'plan', 'done', '지금은 자료가 브라우저에만 저장되는 목업. 실제 운영에는 회원·주문을 담을 서버와 DB 가 필요.'],
    ['mv-1229-real', 's-real', 'plan', 'plan', '화면에는 임시 값이 들어 있음. 값을 주시면 환경설정에 넣음.'],
    ['mv-1229-paymem', 's-paymem', 'doing', 'done', '관리자 검수에서 나온 38건 가운데 결제·예치금·회원가입·조회 쪽.'],
    ['mv-1229-admtext', 's-admtext', 'doing', 'done', '구역 제목 · 상태 이름 · 검색 칸 · 열 · 단추 글자.'],
    ['mv-1229-storefix', 's-storefix', 'doing', 'done', '쿠팡 입고 칸 잠금, 접수 뒤 고객 수정 제한, 관세 달러 계산, 상품 단위 오류무시, 묶음 조건.'],
    ['mv-r5-screens', 's-r4-screens', 'doing', 'done', '주문전체 · 주문 팝업 · 환경설정 · 랙 · 게시판 · 홈페이지 · 미니몰은 반영. 입금·노데이터·모바일 · 회원·SMS·세무정산 · 고객 화면은 수정 중.'],
    ['mv-r5-stock', 's-r4-stock', 'doing', 'done', ''],
  ];

  /* 연동 상태 — 시스템 현황 화면 */
  const SYS = [
    ['도메인 · 보안 접속', 'ok', '연결됨', 'postwing.co.kr'],
    ['사이트 올리기', 'ok', '동작', 'GitHub Pages'],
    ['자료 저장', 'ok', '운영 서버', '서울 서버·DB 에 저장. 매일 새벽 백업'],
    ['통관고유부호 검증', 'warn', '보류', '형식만 확인. 유니패스 인증키 없음'],
    ['카드 · 가상계좌 결제', 'gray', '연동 전', 'PG 계약 필요'],
    ['알림톡 · 문자', 'gray', '연동 전', '모의 발송으로 기록만 남음'],
    ['배송 조회 (택배사)', 'gray', '연동 전', '송장번호 입력값만 표시'],
    ['운임표', 'warn', '임시 값', '직꾸 공개 운임표 기준(구간 요율). 확정 값은 환경설정 > 배송비요율에서 고침'],
    ['관리자 로그인 · 메뉴 권한', 'ok', '동작', 'Logout 뒤 로그인 화면 · 등급별 메뉴 권한'],
    ['4차 검수', 'ok', '완료', '검수 10개(일꾼 9명 + GPT) · 공용 계층 수정 · 화면 수정 반영'],
    ['재고 화면', 'ok', '완료', '재고 목록 · 재고배송내역 · 팝업 4개'],
  ];

  /* ---------- 저장 ---------- */
  function load() {
    let d; try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { d = null; }
    if (!d || !Array.isArray(d.cards)) d = { cards: [], seen: [] };
    d.cards.forEach(c => { if (c.col === 'idea' || c.col === 'wait') c.col = 'plan'; });
    const fresh = SEED.filter(s => !d.seen.includes(s.id));
    let dirty = fresh.length > 0;
    if (fresh.length) { d.cards = d.cards.concat(fresh.map(s => Object.assign({}, s))); d.seen = d.seen.concat(fresh.map(s => s.id)); }
    MOVES.forEach(([key, id, from, to, oldMemo]) => {
      if (d.seen.includes(key)) return; d.seen.push(key); dirty = true;
      const c = d.cards.find(x => x.id === id), s = SEED.find(x => x.id === id); if (!c || c.col !== from) return;
      c.col = to; if (s && oldMemo && c.memo === oldMemo && c.title === s.title) c.memo = s.memo;
    });
    if (dirty) save(d);
    return d;
  }
  function save(d) { localStorage.setItem(KEY, JSON.stringify(d)); }
  const today = () => { const t = new Date(), p = n => String(n).padStart(2, '0'); return t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate()); };
  const colName = c => (COLS.find(x => x[0] === c) || [])[1] || c;

  /* ---------- 1. 개발보드 ---------- */
  function cardHtml(c) {
    const i = COLS.findIndex(x => x[0] === c.col);
    return `<article class="dcard" draggable="true" data-id="${esc(c.id)}">
      <div class="dcard__top"><span class="tag ${AREA_TAG[c.area] || 'gray'}">${esc(c.area || '기타')}</span><span class="dcard__date">${esc((c.date || '').slice(5))}</span></div>
      <h4>${esc(c.title)}</h4>${c.memo ? `<p>${esc(c.memo)}</p>` : ''}${propHtml(c)}
      <div class="dcard__foot"><button class="dfb">피드백${(c.comments || []).length ? ' ' + c.comments.length : ''}</button><button class="dmove" data-to="${i > 0 ? COLS[i - 1][0] : ''}" ${i > 0 ? '' : 'disabled'} title="앞 칸으로">◀</button><button class="dmove" data-to="${i < COLS.length - 1 ? COLS[i + 1][0] : ''}" ${i < COLS.length - 1 ? '' : 'disabled'} title="다음 칸으로">▶</button><button class="dedit">수정</button></div>
    </article>`;
  }
  /* 개발 제안: 대표님 피드백에 개발 쪽이 다는 답. O 를 누르면 '개발 중'으로, X 면 그 자리에 반려로 남는다 */
  function propHtml(c) {
    const p = c.proposal; if (!p || !p.text) return '';
    const done = p.answer ? `<span class="tag ${p.answer === 'O' ? 'ok' : 'bad'}">${p.answer === 'O' ? 'O 승인' : 'X 반려'}</span>` : `<button class="dox dox--o" data-ox="O">O</button><button class="dox dox--x" data-ox="X">X</button>`;
    return `<div class="dprop"><b>개발 제안</b><p>${esc(p.text)}</p><div class="dprop__ox">${done}</div></div>`;
  }
  function answer(id, ox) {
    const d = load(), c = d.cards.find(x => x.id === id); if (!c || !c.proposal) return;
    c.proposal.answer = ox; c.proposal.answered = today();
    (c.comments = c.comments || []).push({ by: ADM.ME, text: '개발 제안에 ' + (ox === 'O' ? 'O (승인)' : 'X (반려)'), date: today() });
    if (ox === 'O' && c.col === 'plan') c.col = 'doing';
    save(d); ADM.refresh(); toast(ox === 'O' ? '승인했습니다. 개발 중으로 옮겼습니다' : '반려했습니다');
  }
  function feedback(id) {
    const d = load(), c = d.cards.find(x => x.id === id); if (!c) return;
    const list = () => (c.comments || []).map(m => `<li><b>${esc(m.by)}</b> <small>${esc(m.date)}</small><p>${esc(m.text)}</p></li>`).join('') || '<li class="dempty">아직 피드백이 없습니다</li>';
    const body = ADM.modal('피드백 — ' + c.title, `<ul class="dfbs">${list()}</ul>
      <form class="dform"><label>피드백<textarea name="text" rows="3" placeholder="고칠 점 · 바라는 것"></textarea></label>
      <label>개발 제안 (개발 쪽이 적는 답 — 카드에 O / X 단추로 나옴)<textarea name="prop" rows="2">${esc((c.proposal || {}).text || '')}</textarea></label>
      <div class="btnrow right"><button type="button" class="btn gray" data-close>닫기</button><button class="btn fill">저장</button></div></form>`, { width: 540 });
    const f = $('form', body);
    $$('[data-close]', body).forEach(b => (b.onclick = () => ADM.closeModal(body)));
    f.text.focus();
    f.onsubmit = e => {
      e.preventDefault();
      const t = f.text.value.trim(), pr = f.prop.value.trim();
      if (t) (c.comments = c.comments || []).push({ by: ADM.ME, text: t, date: today() });
      if (pr !== ((c.proposal || {}).text || '')) c.proposal = pr ? { text: pr, date: today(), answer: '' } : null;
      save(d); ADM.closeModal(body); ADM.refresh(); toast('저장했습니다');
    };
  }
  function editCard(id, col) {
    const d = load(), c = id ? d.cards.find(x => x.id === id) : { col: col || 'plan', area: '대표 결정', title: '', memo: '' };
    if (!c) return;
    const body = ADM.modal(id ? '카드 수정' : '메모 추가', `<form class="dform">
      <label>제목<input name="title" value="${esc(c.title)}" maxlength="80" required></label>
      <label>내용<textarea name="memo" rows="6">${esc(c.memo || '')}</textarea></label>
      <div class="dform__row"><label>칸<select name="col">${opts(COLS, c.col)}</select></label><label>분류<select name="area">${opts(AREAS, c.area)}</select></label></div>
      <div class="btnrow between">${id ? '<button type="button" class="btn red" id="dDel">삭제</button>' : '<span></span>'}<span class="btnrow"><button type="button" class="btn gray" data-close>닫기</button><button class="btn fill">저장</button></span></div>
    </form>`, { width: 520 });
    const f = $('form', body);
    $$('[data-close]', body).forEach(b => (b.onclick = () => ADM.closeModal(body)));
    f.title.focus();
    f.onsubmit = e => {
      e.preventDefault();
      const title = f.title.value.trim(); if (!title) return toast('제목을 적어 주십시오', true);
      if (id) Object.assign(c, { title, memo: f.memo.value.trim(), col: f.col.value, area: f.area.value });
      else d.cards.unshift({ id: 'u-' + Date.now(), col: f.col.value, area: f.area.value, title, memo: f.memo.value.trim(), date: today(), by: ADM.ME });
      save(d); ADM.closeModal(body); ADM.refresh(); toast('저장했습니다');
    };
    const del = $('#dDel', body);
    if (del) del.onclick = () => { if (!confirm('이 카드를 지웁니까?')) return; d.cards = d.cards.filter(x => x.id !== id); save(d); ADM.closeModal(body); ADM.refresh(); };
  }
  function move(id, to) { const d = load(), c = d.cards.find(x => x.id === id); if (!c || !to || c.col === to) return; c.col = to; c.date = today(); d.cards = [c].concat(d.cards.filter(x => x !== c)); save(d); ADM.refresh(); }

  ADM.screen({
    id: 'dev/board', menu: MENU, sub: '개발보드', order: 1,
    render(p) {
      const d = load(), area = p.area || '', q = (p.q || '').toLowerCase();
      const list = d.cards.filter(c => (!area || c.area === area) && (!q || (c.title + ' ' + (c.memo || '')).toLowerCase().includes(q)));
      return `<div class="search"><label>분류<select data-k="area">${opts(AREAS, area, '전체')}</select></label><label>찾기<input class="w-l" data-k="q" value="${esc(p.q || '')}" placeholder="제목 · 내용"></label><button class="btn fill" data-go>검색</button>
        <span class="dtools"><button class="btn fill" id="dAdd">+ 메모 추가</button><button class="btn gray" id="dOut">내보내기</button><button class="btn gray" id="dIn">가져오기</button><input type="file" id="dFile" accept=".json" hidden></span></div>
        <p class="dnote">피드백을 적으면 개발 쪽이 제안을 달고, 카드의 O / X 로 답합니다. 카드는 이 브라우저에 저장됩니다. 다른 기기에서 보려면 [내보내기] 한 파일을 그 기기에서 [가져오기] 하십시오.</p>
        ${list.filter(c => c.proposal && c.proposal.text && !c.proposal.answer).length ? `<p class="dwait">답을 기다리는 개발 제안 <b>${list.filter(c => c.proposal && c.proposal.text && !c.proposal.answer).length}</b>건</p>` : ''}<div class="dboard">${COLS.map(([k, n]) => { const cs = list.filter(c => c.col === k); return `<section class="dcol dcol--${k}" data-col="${k}"><h3>${n} <b>${cs.length}</b><button class="dplus" data-add="${k}" title="${n}에 추가">+</button></h3><div class="dcol__list">${cs.map(cardHtml).join('') || '<p class="dempty">카드 없음</p>'}</div></section>`; }).join('')}</div>`;
    },
    after(p, root) {
      const go = () => ADM.setParams({ area: $('[data-k=area]', root).value, q: $('[data-k=q]', root).value.trim() });
      $('[data-go]', root).onclick = go; $('[data-k=area]', root).onchange = go; $('[data-k=q]', root).onkeydown = e => { if (e.key === 'Enter') go(); };
      $('#dAdd', root).onclick = () => editCard(null, 'plan');
      $$('[data-add]', root).forEach(b => (b.onclick = () => editCard(null, b.dataset.add)));
      $$('.dcard', root).forEach(el => {
        const id = el.dataset.id;
        $('.dedit', el).onclick = () => editCard(id);
        $('.dfb', el).onclick = () => feedback(id);
        $$('[data-ox]', el).forEach(b => (b.onclick = () => answer(id, b.dataset.ox)));
        el.ondblclick = () => editCard(id);
        $$('.dmove', el).forEach(b => (b.onclick = () => move(id, b.dataset.to)));
        el.ondragstart = e => { e.dataTransfer.setData('text/plain', id); el.classList.add('drag'); };
        el.ondragend = () => el.classList.remove('drag');
      });
      $$('.dcol', root).forEach(col => {
        col.ondragover = e => { e.preventDefault(); col.classList.add('over'); };
        col.ondragleave = () => col.classList.remove('over');
        col.ondrop = e => { e.preventDefault(); col.classList.remove('over'); move(e.dataTransfer.getData('text/plain'), col.dataset.col); };
      });
      $('#dOut', root).onclick = () => {
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(load(), null, 1)], { type: 'application/json' }));
        a.download = '포스트윙_개발보드_' + today() + '.json'; document.body.appendChild(a); a.click(); a.remove();
      };
      $('#dIn', root).onclick = () => $('#dFile', root).click();
      $('#dFile', root).onchange = e => {
        const file = e.target.files[0]; if (!file) return;
        const r = new FileReader();
        r.onload = () => { try { const d = JSON.parse(r.result); if (!Array.isArray(d.cards)) throw 0; if (!confirm('지금 보드를 파일 내용(' + d.cards.length + '장)으로 바꿉니까?')) return; save({ cards: d.cards, seen: d.seen || [] }); ADM.refresh(); toast('가져왔습니다'); } catch (x) { toast('개발보드 파일이 아닙니다', true); } };
        r.readAsText(file);
      };
    },
  });

  /* ---------- 2. 시스템 현황 ---------- */
  /* 12/7 운영 QA: 서버 모드에서는 이 브라우저 저장소(pw_v2)가 비어 있어 「자료 전체 내려받기」가 {} 였음 → 서버에서 받은 화면 자료(등급에 맞게 가린 값)로 */
  const srvMode = () => !!(PW.api && PW.api.enabled && PW.api.enabled());
  const dbText = () => (srvMode() ? JSON.stringify(PW.db || {}) : (localStorage.getItem('pw_v2') || '{}'));
  const DATA_NAME = { orders: '주문', members: '회원', notices: '알림 발송', posts: '게시글', coupons: '쿠폰', deposits: '예치금 내역', nodata: '노데이터', stocks: '재고', products: '등록 상품', notes: '쪽지', logs: '기록' };
  ADM.screen({
    id: 'dev/system', menu: MENU, sub: '시스템 현황', order: 2,
    render() {
      const d = load(), cnt = k => d.cards.filter(c => c.col === k).length;
      const arrs = Object.entries(PW.db || {}).filter(([, v]) => Array.isArray(v)).sort((a, b) => b[1].length - a[1].length);
      const kb = Math.round(dbText().length / 1024);
      const menus = ADM.MENUS.map(m => [m, ADM.subs(m).length]).filter(x => x[1]);
      return `<div class="dsum">${COLS.map(([k, n]) => `<a href="#/dev/board" class="dsum__box dsum--${k}"><span>${n}</span><b>${cnt(k)}</b></a>`).join('')}</div>
        <div class="dgrid">
          <section><h3 class="dh">연동 상태</h3><div class="tablewrap"><table class="list"><thead><tr><th>항목</th><th>상태</th><th>내용</th></tr></thead><tbody>
            ${SYS.map(s => (s[0] === '자료 저장' && srvMode() ? ['자료 저장', 'ok', '서버', (PW.api._base ? PW.api._base().replace(/^https?:\/\//, '') : '서버') + ' · MySQL (서버 모드)'] : s)).map(s => `<tr><td class="l"><b>${esc(s[0])}</b></td><td><span class="tag ${s[1]}">${esc(s[2])}</span></td><td class="l">${esc(s[3])}</td></tr>`).join('')}</tbody></table></div></section>
          <section><h3 class="dh">저장된 자료 <small>${num(kb)} KB</small></h3><div class="tablewrap"><table class="list"><thead><tr><th>자료</th><th>건수</th></tr></thead><tbody>
            ${arrs.map(([k, v]) => `<tr><td class="l">${esc(DATA_NAME[k] || k)}</td><td class="r">${num(v.length)}</td></tr>`).join('')}</tbody></table></div>
            <div class="btnrow" style="margin-top:8px"><button class="btn gray" id="dbOut">자료 전체 내려받기</button></div></section>
          <section><h3 class="dh">화면 수</h3><div class="tablewrap"><table class="list"><thead><tr><th>구분</th><th>화면</th></tr></thead><tbody>
            <tr><td class="l">고객 사이트</td><td class="r">33</td></tr>
            ${menus.map(m => `<tr><td class="l">관리자 · ${esc(m[0])}</td><td class="r">${m[1]}</td></tr>`).join('')}
            <tr><td class="l">작업자 모바일</td><td class="r">1</td></tr></tbody></table></div>
            <h3 class="dh" style="margin-top:14px">고객 사이트 메뉴 노출</h3><div class="dmenu">${[['mall', '미니몰'], ['s1688', '1688 상품검색']].map(m => `<label><input type="checkbox" data-menu="${m[0]}" ${(PW.db.settings.menuOff || []).includes(m[0]) ? '' : 'checked'}> ${m[1]}</label>`).join('')}</div>
            <div class="btnrow" style="margin-top:8px"><a class="btn" href="../" target="_blank">고객 사이트 열기</a><a class="btn" href="m/" target="_blank">작업자 모바일 열기</a></div></section>
        </div>`;
    },
    after(p, root) {
      $$('[data-menu]', root).forEach(c => (c.onchange = () => { PW.setMenu(c.dataset.menu, c.checked); toast(c.checked ? '고객 사이트에 보입니다' : '고객 사이트에서 숨겼습니다'); }));
      $('#dbOut', root).onclick = () => {
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([dbText()], { type: 'application/json' }));
        a.download = '포스트윙_자료_' + today() + '.json'; document.body.appendChild(a); a.click(); a.remove();
      };
    },
  });
})();
