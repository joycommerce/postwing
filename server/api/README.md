# 포스트윙 API 서버 (1단계: 회원·인증)

지금 사이트는 화면만 있고 자료는 모두 손님 브라우저(localStorage `pw_v2`)에 있습니다. 그래서 손님 A 가 가입해도 관리자 PC 에는 보이지 않고, 브라우저를 지우면 자료가 사라집니다. 실제 영업하려면 자료를 **우리 서버의 MySQL** 에 두고 화면은 서버에 묻게 바꿔야 합니다. 이 폴더가 그 서버입니다.

- 상태: **1단계(회원가입·아이디 중복·로그인·로그아웃·내 정보·비밀번호 변경·관리자 로그인·권한·회원 목록·상세·승인·승인제 설정) 동작 — 실제 MySQL 9.7.4 위에서 시험 95/95 통과**(`npm test`).
- 운영 서버에는 아직 올리지 않았습니다. 화면(`web/`, `admin/`)도 아직 서버를 부르지 않습니다 → `연동_할일.md`.

## 1. 구조

```
손님·관리자 브라우저
  │  postwing.co.kr (GitHub Pages — 화면 파일만, 지금 그대로)
  │  fetch(credentials:'include') + httpOnly 쿠키
  ▼
api.postwing.co.kr  ──  이 서버 (Node.js 24.7+ · Express 5 · mysql2)
  │                      · 업무 규칙(상태 전이·돈 계산)은 차례로 이쪽으로 옮김
  ▼
MySQL 8.4+/9.x (InnoDB · utf8mb4)  ── 매일 백업
  
옆 서버(이미 있음, 겹치지 않음)
  server/pccc-worker.js  통관부호 검증(Cloudflare Worker)
  server/notify/         알림톡·문자 발송(포트 8790) — 2단계부터 이 API 가 부름
```

- 화면과 API 가 같은 사이트(postwing.co.kr 의 하위 주소)라 쿠키는 `SameSite=Lax` 로 충분합니다. 쿠키 이름: 고객 `pw_sid`, 관리자 `pw_asid`.
- 화면 쪽 입구는 `shared/api.js`(`PW.api`) 하나입니다. `PW.API_BASE` 가 있으면 서버, 없으면 지금처럼 localStorage.

## 2. 파일

| 파일 | 하는 일 |
|---|---|
| `sql/001_init.sql` | 표 65개(`pw_v2` 전체 자리) + 처음 값(번호표·승인제 꺼짐·등급별 메뉴 권한) |
| `src/app.js` | 길(API) 전부, 문지기(CORS·CSRF·보안 머리글·크기 제한·오류 처리) |
| `src/auth.js` | 세션(쿠키 ↔ `sessions` 표), 로그인 실패 제한, 감사 기록 |
| `src/secure.js` | argon2id 비밀번호 해시(Node 내장), AES-256-GCM 암호화, HMAC, 가리기 |
| `src/validate.js` | 가입 칸 검사(가입 화면·`PW.pwWhy` 와 같은 규칙과 문구) |
| `src/members.js` | DB 줄 ↔ 화면 회원 객체(`PW.register` 가 돌려주는 칸 이름 그대로) |
| `src/config.js` · `.env.example` | 설정. 비밀값은 `.env`(깃 제외) 또는 서버 환경변수에만 |
| `scripts/migrate.js` | `sql/NNN_*.sql` 을 차례로 한 번씩 적용 |
| `scripts/create-admin.js` | 관리자 계정 만들기·비밀번호 다시 정하기(비밀번호는 실행 중 입력) |
| `test/run.js` | 진짜 MySQL 을 임시로 띄워 95개 항목 시험 |

## 3. 길(API) — 1단계

응답은 지금 화면 함수와 같은 꼴: 성공 `{ok:true, …}`, 실패 `{ok:false, why:'사람이 읽는 까닭', field?}`.

| 길 | 누가 | 하는 일 (지금 함수) |
|---|---|---|
| `GET /api/health` | 누구나 | 서버·DB 확인 |
| `GET /api/members/check-id?loginId=` | 누구나 | 아이디 중복 확인(가입 화면 [중복확인]) |
| `POST /api/members/check` | 누구나 | 아이디·휴대폰·이메일 중복(`PW.registerWhy`) |
| `POST /api/members/register` | 누구나 | 가입(`PW.register`): 개인·사업자 전 칸, 사서함 발급, 승인제, 가입 쿠폰, 승인제가 아니면 자동 로그인 |
| `POST /api/auth/login` · `/logout` | 고객 | 로그인(`PW.login(id,pw)`) — 틀림 / 탈퇴 / 미승인 / 잠김 구분 |
| `GET /api/me` | 고객 | 내 정보(가린 값) |
| `GET /api/me/private` | 고객 | 내 원래 값(양식 채우기용, 감사 기록 남김) |
| `POST /api/me/password` | 고객 | 비밀번호 변경(`PW.changePassword`), 다른 기기 로그인 끊음 |
| `POST /api/admin/login` · `/logout` · `GET /api/admin/me` | 관리자 | `ADM.login` + 메뉴 권한(`rolePerms`, 대표는 전부) |
| `POST /api/admin/password` | 관리자 | 관리자 비밀번호 변경(10자 이상) |
| `GET /api/admin/members?q=&approved=Y|N&left=Y|ALL&page=&size=` | 회원관리 권한 | 회원 목록(아이디·이름·사서함·이메일·휴대폰으로 찾기) |
| `GET /api/admin/members/:id[?reveal=1]` | 회원관리 / 전체 보기는 대표만 | 상세. 전체 보기는 감사 기록 |
| `POST /api/admin/members/:id/approve {approved}` | 회원관리 | 승인·미승인(미승인으로 돌리면 로그인 끊음) |
| `GET·PUT /api/admin/settings/join-approve {on}` | 보기 회원관리 / 바꾸기 환경설정 | 가입 승인제(`PW.setJoinApprove`) |

## 4. 보안

| 항목 | 한 것 |
|---|---|
| 비밀번호 | argon2id(m=19MiB, t=2, p=1, OWASP 권장 최소) — Node 24.7+ 내장 `crypto.argon2`, 따로 깔 것 없음. 없는 아이디도 같은 시간이 걸리게 가짜 해시와 견줌 |
| 세션 | 무작위 32바이트 토큰 → `HttpOnly; Secure; SameSite=Lax` 쿠키. DB 에는 토큰의 HMAC 만. 고객 12시간·관리자 8시간(쓰면 연장). 비밀번호를 바꾸면 다른 기기 세션 삭제 |
| 실패 제한 | 같은 아이디 15분 안 5번 틀리면 15분 잠김(맞는 비밀번호도 막음), 같은 IP 30번. 가입 IP 당 1분 10번, 중복 확인 1분 30번 |
| 입력 | 가입 화면과 같은 규칙을 서버에서 다시 검사. 본문 32KB 제한. SQL 은 자리표시자만 |
| CORS·CSRF | 허용: `https://postwing.co.kr`, `https://www.postwing.co.kr`(개발 때만 localhost). 바꾸는 요청은 허용한 Origin + JSON 만(폼 위조 막음) |
| 개인정보 | 휴대폰·개인통관고유부호·주소·담당자 휴대폰 → AES-256-GCM(칸 이름을 AAD 로 묶음). 휴대폰 중복·검색은 HMAC. 화면에는 `010-****-4402`, `P********3344`, `서울 마포구 월드컵북로 ***` |
| 비밀값 | `PW_ENC_KEY`·`PW_HMAC_KEY`·`PW_SESSION_KEY`·DB 비밀번호는 `.env`(깃 제외) / 서버 환경변수에만. 오류 기록에 요청 본문을 남기지 않음 |
| 감사 기록 | 가입·로그인 실패·잠김·승인·전체 보기·비밀번호 변경 → `audit_log` |

평문으로 둔 것: 이메일(로그인·중복 확인에 씀), 사업자번호(공개 정보), 이름. 필요하면 이메일도 HMAC 방식으로 바꿀 수 있습니다.

## 5. `pw_v2` 자료 → 표 대응

| `pw_v2` 자리 | 표 | 비고 |
|---|---|---|
| `members[]` | `members` | `pw` 평문은 옮기지 않음(서버 이전 때 회원은 비밀번호 다시 설정) |
| `members[].addrBook` · `.inquiries` · `.coupons` | `member_addr_book` · `member_inquiries` · `member_coupons` | |
| `admins[]` · `settings.rolePerms` | `admins` · `admin_role_perms` | 목업 `pwh`(짧은 요약값)는 옮기지 않음 → `create-admin` 으로 다시 정함 |
| (새로) 세션·로그인 시도·감사 | `sessions` · `login_attempts` · `audit_log` | |
| `authCodes[]` · `members[].pwReset` | `auth_codes` · `pw_resets` | 번호·토큰은 해시로 |
| `orders[]` | `orders` | `receiver`·`dest`·`fees` 는 칸으로 풀고, `reached`·`taxInvoice`·`returnInfo`·`stockTaken` 은 JSON |
| `orders[].items` · `.boxes` · `.addons` · `.log` · `.charges` | `order_items` · `order_boxes` · `order_addons` · `order_logs` · `charges` | 위안 단가는 `price_cny DECIMAL` |
| `merged[]` · `deleted[]` · `chats[]` | `order_merges` · `orders.deleted_at` · `order_chats` | |
| `payments[]` · `ledger[]` · `depositReqs[]` · `bankIn[]` · `refundReqs[]` | `payments` · `ledger` · `deposit_reqs` · `bank_in` · `refund_reqs` | 돈은 전부 BIGINT 원. 환불 계좌번호 암호화 |
| `coupons[]` · `points[]` · `taxDocs[]` | `coupon_defs` · `points` · `tax_docs` | `issuedTo` 는 `member_coupons` 로 셈 |
| `packages[]` · `nodata[]` · `stockUses[]` | `packages` · `nodata` · `stock_uses` | |
| `racks[]` · `rackLog[]` · `ivcBands[]` · `ivcLog[]` · `ivcMiss[]` | `racks` · `rack_log` · `ivc_bands` · `ivc_log`(kind ISSUE/MISS) | |
| `notices[]` · `settings.notifyTpl` · `noteTpls` · `smsTexts` · `smsPoints` | `notify_log` · `notify_templates` · `note_tpls` · `sms_texts` · `sms_points` | 받는 번호 암호화 |
| `boards` · `posts` + `reviews` · 댓글 | `boards` · `posts`(board 로 구분) · `post_comments` | |
| `pages` · `banners` · `popups` · `events` · `recoms` · `shopCats` · `shopSites` · `mallCats` · `mall` | 같은 이름 표(`mall` → `mall_items`) | |
| `settings.centers` + `arrive` · `rates` · `addons` · `grades` | `centers`(kind SEND/ARRIVE) · `rates` · `addons` · `grades` | |
| `settings.fx` · `fxCustoms` · `fxHist` | `fx_rates`(kind SITE/CUSTOMS/HIST) | |
| `settings.customsCats` · `customsItems` · `coupang/naver/threePlCenters` · `island` · `parcelExtra` · `schedule` · `banks` | `customs_cats` · `customs_items` · `dest_centers` · `island_fees` · `parcel_extra` · `ship_schedules` · `banks` | |
| 나머지 `settings.*`(company·tax·joinApprove·customs·notifyCost·autoIvc·menuOff …) | `settings`(k → JSON) | `notifyApi` 의 토큰·키는 DB 에 두지 않고 notify 서버 환경변수로 |
| `seq` | `seq` | |
| `_xxxFix`·`…Seeded` 같은 목업 고침 표시 | 옮기지 않음 | 서버에서는 `schema_migrations` 가 대신함 |

상태값은 지금 코드 그대로입니다: 주문 `TEMP REQ IN_PROG IN_DONE PACK PAY_WAIT PAID OUT_READY OUT_DONE EXTRA_WAIT EXTRA_PAID ERR_IN ERR_IGN NOT_ARRIVED HOLD CANCEL BUY_QUOTE BUY_PAY_WAIT BUY_PAID BUY_DONE BUY_FINAL RET_REQ RET_PAY_WAIT RET_PAID RET_DONE REFUND_DONE CN_HOLD STOCK_REQ STOCK_ERR STOCK_IN STOCK_READY STOCK_OUT`, 상품 줄 `WAIT ARRIVED ERR DISCARD CENTER PART SOLDOUT`, 청구 `WAIT PAID CANCEL`, 장부 `CHARGE USE HOLD REFUND WITHDRAW`.

## 6. 업무 규칙을 서버로 옮기는 순서

지금 규칙은 `shared/store*.js` 의 `PW.*` 함수 약 380개에 있습니다. 화면이 같은 함수 이름을 부르게 두고 속만 서버 호출로 바꿉니다(`store.js` 머리말의 원칙).

1. **회원·인증 (이번)** — 가입·로그인·내 정보·비밀번호·관리자 로그인·권한·승인. 남은 것: 아이디·비밀번호 찾기(`findId`·`requestPwReset`·`applyPwReset`), 본인 확인 번호(`sendAuthCode`) — notify 서버와 함께, 회원 수정·탈퇴·복구(`updateMember`·`withdraw`·`leaveMember`), 주소록.
2. **주문·상품·상태 전이** — `createOrder`, 상태표 `STATUS_TABLE`/`canMove`/`hooks.guard` 를 서버에서 검사, 입고 스캔(`packages`)·노데이터 매칭, 합포장·나눔, 주문 문의. 알림(JOIN·IN_DONE …)을 서버가 notify 서버로 보냄. 관리자 화면 목록·검색을 서버 쪽 페이지 나눔으로.
3. **돈** — 청구(`calcFee` 를 서버가 계산), 예치금 결제(한 묶음 처리 + `ledger` 잔액), 무통장 입금 매칭(`bankIn`·`linkBankIn`), 카드 결제(PG 계약 뒤), 환불·결제 취소, 쿠폰 사용, 포인트 적립, 세금계산서. 금액은 화면이 보낸 값을 믿지 않고 서버가 다시 계산.
4. **창고·게시판·설정** — 노데이터·재고·랙·송장 대역, 게시판·후기·문의, 홈페이지(배너·팝업·이벤트·페이지), 미니몰, 환경설정 표 전부. 사진은 객체 저장소로.

각 단계 끝에 `pw_v2` 내보내기 → 서버 넣기 이전 스크립트를 만들고, 그 단계 화면을 `PW.api` 로 바꿉니다.

## 7. 띄우는 법

```bash
cd server/api
npm install                      # node_modules 는 이 폴더 안에만(깃 제외)
cp .env.example .env             # 값 채우기 — 키 만드는 명령은 .env.example 안에
npm run migrate                  # 표 만들기
npm run create-admin -- --login admin --name 관리자 --role 대표   # 비밀번호는 물어봄
npm start                        # 기본 포트 8788 — 앞에 nginx(https)를 두고 TRUST_PROXY=1
npm test                         # 시험(MySQL 을 임시로 내려받아 띄움, 끝나면 지움)
```

운영 체크: `COOKIE_SECURE=1`, `COOKIE_DOMAIN=.postwing.co.kr`, `CORS_LOCALHOST=0`, DB 는 바깥에서 못 붙게(서버 안쪽 주소만), 매일 백업, `PW_ENC_KEY` 는 따로 안전하게 보관(잃으면 개인정보를 못 풂).

## 8. 운영 서버 후보와 월 비용 (2026-12-05 공식 가격표 확인)

| 안 | 구성 | 월 비용 | 확인 |
|---|---|---|---|
| A. AWS Lightsail 서울 | 서버 2GB(2vCPU·60GB·전송 3TB) + 관리형 DB 1GB 표준 | 서버 **$12** + DB **$15** = **$27**(약 4만 원, 환율·VAT 별도). DB 2GB(암호화 지원)면 $30 → 합 $42 | aws.amazon.com/lightsail/pricing — 가격표에 리전별 차이 표기 없음, DB 엔진(MySQL) 표기는 가격표에 없어 콘솔에서 확인 필요 |
| B. 카페24 가상서버호스팅(Linux) | 비즈니스 2GB·SSD 40GB·트래픽 500GB, MySQL 은 같은 서버에 직접 설치 | **16,000원**(VAT 포함) + 설치비 22,000원(한 번). 4GB(자이언트)는 33,000원 | hosting.cafe24.com — **지금 전 상품 "재고 일시 소진"** 표시 |
| C. 네이버 클라우드(NCP) 서버 + Cloud DB for MySQL | 국내 관리형 DB·백업 | **확인 필요** — 공식 페이지에 금액이 나오지 않고 요금 계산기에서만 보임 | ncloud.com |
| (참고) NHN Cloud | | **확인 필요** — 요금 페이지에 금액이 표시되지 않음 | nhncloud.com |

추천: 처음에는 **A안**(관리형 DB 라 백업·패치를 맡길 수 있고 바로 만들 수 있음). 국내 업체·원화 결제가 꼭 필요하면 C안 견적을 요금 계산기로 받아 비교. B안은 가장 싸지만 지금 재고가 없고 DB 백업을 우리가 맡아야 합니다.
그 밖에 드는 것: 도메인 `api.postwing.co.kr` DNS 1줄(추가 비용 없음), https 인증서(Let's Encrypt 무료), 알림톡·문자(건당 — `server/notify/README.md`).
