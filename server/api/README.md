# 포스트윙 API 서버 (1단계: 회원·인증 · 2단계: 업무 엔진)

지금 사이트는 화면만 있고 자료는 모두 손님 브라우저(localStorage `pw_v2`)에 있습니다. 그래서 손님 A 가 가입해도 관리자 PC 에는 보이지 않고, 브라우저를 지우면 자료가 사라집니다. 실제 영업하려면 자료를 **우리 서버의 MySQL** 에 두고 화면은 서버에 묻게 바꿔야 합니다. 이 폴더가 그 서버입니다.

- 상태: **1단계(회원가입·아이디 중복·로그인·로그아웃·내 정보·비밀번호 변경·관리자 로그인·권한·회원 목록·상세·승인·승인제 설정) 동작 — 실제 MySQL 9.7.4 위에서 시험 95/95 통과**(`npm test`).
- 상태: **2단계(업무 엔진) 동작 — 검증된 `shared/store*.js` 의 `PW.*` 업무 함수를 서버 안에서 그대로 돌려, 고객 브라우저와 관리자 브라우저가 같은 MySQL 자료로 전 과정(가입 → 예치금 지급 → 신청서 → 입고 → 청구 → 예치금 결제 → 출고 → 배송 조회)을 이어 감.** 시험: `npm test`(1단계 95 + 흐름 46), 화면 `python -X utf8 test/browser_flow.py` 26/26. 자세한 설계·권한 표는 9절, 결과 보고 `tools/out/qa/r7/b2_server.md`.
- 운영 서버에는 아직 올리지 않았습니다. 화면은 `shared/api.js` 를 모두 불러 두었고, 서버 주소(`<meta name="pw-api">` 또는 `PW.API_BASE`)가 있을 때만 서버 모드로 켜집니다(없으면 지금처럼 localStorage).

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
| `sql/002_pw_state.sql` | 2단계 저장 자리: `pw_rows`(배열 자료 한 건 = 한 줄, 암호화 JSON) · `pw_kv`(설정 등) · `pw_rev`(자료 번호) · `members.pw_body` |
| `src/pwengine.js` | 업무 엔진: store*.js 를 vm 에 올려 실행, MySQL ↔ PW.db, 바뀐 건만 저장, 보이는 범위 거르기 |
| `src/pwperms.js` | 권한 표: 고객 함수 47개(인자 규칙), 관리자 함수 182개(메뉴별), 화면 직접 저장(PW.save) 규칙 |
| `src/pwroutes.js` | `/api/pw/rev` · `/api/pw/state` · `/api/pw/call` · `/api/pw/save` |
| `test/flow.js` | 2단계 흐름 시험 46개(서버만) |
| `test/browser_flow.py` · `test/devdb.js` | 화면 시험: 임시 MySQL + API 프로세스 + 고객·관리자 다른 브라우저(context) 26개, 캡처 `tools/out/qa/r7/b2_server/` |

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

## 9. 2단계: 업무 엔진 (업무 규칙을 다시 쓰지 않고 서버에서 그대로 돌림)

**왜 이 방식인가.** 업무 규칙(상태 전이·돈 계산·알림 기록)은 `shared/store*.js` 의 함수 406개에 있고 시험 수백 건으로 검증돼 있습니다. 서버에 새로 쓰면 두 벌이 생기고 옮기는 동안 어긋납니다. 그래서 서버가 같은 파일을 Node `vm` 에 올려 실행합니다. 서버만 진짜 자료(MySQL)를 갖고, 화면은 보일 몫만 받습니다.

```
화면(고객·관리자)  ── PW.createOrder(…) 같은 호출 ──▶ POST /api/pw/call {fn, args}
                                                   │ ① 권한 표 검사(고객: 자기 것만·인자 고쳐 넣기 / 관리자: 메뉴 권한)
                                                   │ ② 한 줄로 세움(프로세스 안 차례 + pw_rev FOR UPDATE)
                                                   │ ③ 서버 PW.db 위에서 그 함수 실행(같은 store*.js)
                                                   │ ④ 바뀐 건만 MySQL 에(한 트랜잭션, 본문 AES-GCM) · pw_rev+1
◀── {result, props(why), changes(보일 것만), rev} ──┘
3초마다 GET /api/pw/rev → 바뀌었으면 GET /api/pw/state → 제자리 갱신(PW.on 으로 다시 그림)
```

- 저장 꼴: 배열 자료 한 건 = `pw_rows` 한 줄(`coll`·`id`·`member_id` + 암호화 JSON), 나머지 = `pw_kv`, 회원 = 1단계 `members` 표(로그인·승인·개인정보 암호화 칸은 1단계 그대로, 나머지 칸은 `pw_body`). 잔액·포인트·승인·탈퇴는 `members` 칸에도 함께 써서 1단계 길과 값이 같습니다. 001 의 자세한 표(orders·charges·ledger …)는 SQL 보고서가 필요해질 때 이 본문에서 채웁니다.
- 처음 켤 때: store.js 의 처음 자료에서 가짜 회원·주문·돈 기록을 비우고 설정·요율·게시판 틀·페이지·랙 틀만 남겨 저장합니다.
- 고객에게 주는 자료: 자기 회원 줄, `memberId` 가 자기인 건(주문·결제·장부·신청·알림·문의…), 공개 자료(배너·페이지·이벤트·미니몰·쿠폰 정의(발급 명단 뺌)·후기·공개 게시글), 설정(알림 키·권한표·작업자 등 뺌), 미매칭 노데이터(메모·사서함·남의 신청자 뺌). 관리자: 전부(평문 비밀번호·목업 해시 칸은 어디에도 두지 않음).
- 화면이 함수 없이 `PW.db` 를 고치고 `PW.save()` 한 것: 바뀐 건만 보내고, 서버가 칸 단위로 허용 여부를 봅니다. 고객은 자기 회원의 주소록·장바구니·연락처 등, 자기 알림 읽음, 자기 주문의 받을 곳 몇 칸, 노데이터 "내 화물" 신청, 환불 신청 새 줄만. 관리자도 돈 자리(장부·결제·포인트·입금·신청·환불, 회원 잔액·포인트·쿠폰, 주문 청구)와 관리자 계정은 직접 못 고칩니다(함수로만). 화면이 받았던 자료의 지문(FNV)을 같이 보내 다른 화면이 먼저 바꾼 건이면 거부합니다.
- 화면 쪽(`shared/api.js` 아래쪽): 서버 모드일 때 모든 `PW.*` 함수를 감싸, 맨 바깥 호출이 서버 권한 표에 있으면 서버로, 아니면 화면에서 돌리고 `PW.save` 를 위 방식으로 보냅니다. 화면 코드가 값을 바로 돌려받는(동기) 꼴이라 화면에서 먼저 돌려 답을 주고, 서버 호출은 뒤에서 비동기로 보냅니다(4단계, 11절). 관리자 `ADM.login`·`logout`·`canMenu`·`start` 는 `admin/core.js` 를 고치지 않고 덧씌워 서버 계정·권한으로 바꿉니다(서버 모드는 로그인 없이 들어가는 길 없음).
- 켜는 법: 화면 `<head>` 에 `<meta name="pw-api" content="https://api.postwing.co.kr">`(또는 `PW.API_BASE`). 개발 PC: `.env` 에 `CORS_LOCALHOST=1`, `COOKIE_SECURE=0`, 화면은 `python -m http.server 8790 --bind 127.0.0.1` 로 띄운 `http://localhost:8790`(8787 은 다른 용도라 쓰지 않음, 모든 주소에 열지 않음), API 는 `http://localhost:8788`(둘 다 localhost 로 — 127.0.0.1 과 섞으면 쿠키가 안 감).


## 10. 3단계(b3): 서버에 남아 있던 길 채움

### 10-1. 관리자 화면 개인정보 — 등급별로 내려 줌
관리자 브라우저로 가는 자료(`/api/pw/state`·업무 함수 답)는 아래 표대로 가린 뒤 보냅니다. 가린 값을 화면이 그대로 돌려보내면(회원정보 수정·직접 저장) 서버가 원래 값을 유지합니다(`src/pii.js` threeWay·unmask).

| 값 | 대표 | CS | 센터장 | 작업자 |
|---|---|---|---|---|
| 회원 휴대폰·담당자 휴대폰·통관부호·주소·주소록 | 가림, [개인정보 보기]로 원래 값(감사 기록) | 가림 | 가림 | 가림 |
| 주문 수취인 이름·연락처·주소(운송장·라벨) | 원래 값 | 원래 값 | 원래 값 | 원래 값 |
| 주문 수취인 통관부호(통관 서류) | 원래 값 | 원래 값 | 원래 값 | 가림 |
| 환불 계좌 | 원래 값 | 원래 값 | 원래 값 | `****1234` |
| 알림 기록의 받는 번호 · 주문 기록 글 속 번호 | 가림 | 가림 | 가림 | 가림 |

- 규칙: 수취인 연락처 = 「대행종합관리」 권한, 수취인 통관부호 = 「대행종합관리」+「회원관리」이고 작업자가 아님, 환불 계좌 = 「회원관리」, 회원 [보기] = 대표만. 등급별 권한을 바꾸면 따라 바뀝니다.
- 고객은 자기 자료를 원래 값으로 받습니다(자기 양식 채우기). 노데이터 목록의 남의 송장은 끝 4자리만.

### 10-2. 새 길
| 길 | 누가 | 하는 일 |
|---|---|---|
| `GET /api/pw/lookup?q=` | 누구나(1분 제한) | 송장·주문번호로 단계만(이름·연락처·주소·상품명 없음) |
| `GET /api/pw/nodata-find?trk=` | 회원 | 노데이터 송장 전체 번호 → 그 줄 |
| `POST /api/auth/find-id` · `/pw-reset` · `/pw-reset/apply` · `/code` · `/code/check` | 누구나(1분 제한) | 아이디 찾기·비밀번호 다시 설정(10분 주소)·본인 확인 번호(3분). 문자는 outbox 로만 |
| `GET/POST /api/admin/admins` · `PUT/DELETE /api/admin/admins/:id` | 대표 | 관리자 계정(서버 admins 표). 화면 `rowSave('admins')` 는 이 길로 |
| `PUT /api/admin/me` | 관리자 | 내 이름 |
| `GET /api/admin/reports/money` | 회원관리 | 결제·장부 합계(001 보고서 표) |
| `GET /api/admin/engine` | 대표 | 엔진 상태(보고서 표 반영 오류 수·발송 수) |
| `POST /api/files` · `GET /api/files/:id` | 로그인 | 사진·PDF(형식·내용 확인, 6MB, 디스크 암호화). 화면의 data: 사진은 `shared/api.js` 가 자동으로 올림 |
| `POST /api/pay/card/ready` | 회원 | 501 — PG 계약 뒤 연결 |

- 두 관리자 동시 수정: 화면이 마지막으로 받은 건의 지문(`seen`)을 함께 보내고, 그 사이 다른 화면이 바꿨으면 409(덮어쓰지 않음·감사 `pw.call.conflict`).
- 관리자 화면에서 회원 비밀번호 바꾸기(`updateMember` 의 pw) → 서버 비밀번호 해시 · 그 회원 로그인 끊음 · 감사 기록.
- 등급별 메뉴 권한(settings.rolePerms)은 대표만, 알림 설정·가입 승인·작업자 목록은 「환경설정」 권한만 저장.
- 엔진 변경분은 001 보고서 표(payments·ledger·orders·charges·coupon_defs·member_coupons)에도 같은 트랜잭션으로 적습니다.

### 10-3. 운영 연결 필요(자리만 만들어 둠)
| 무엇 | 환경변수 | 연결 자리 |
|---|---|---|
| 문자·알림톡 실제 발송 | `NOTIFY_URL` · `NOTIFY_TOKEN` | `src/outbox.js` send() → `server/notify` 의 `/send` |
| 사진 객체 저장소 | `FILES_S3_BUCKET` | `src/extra.js` makeFileStore |
| 카드 결제(PG) | `PG_PROVIDER` · `PG_MID` · `PG_API_KEY` | `src/extra.js` `/api/pay/card/ready` |
| 비밀번호 다시 설정 주소 | `SITE_URL` | `src/extra.js` pw-reset |

### 10-4. 시험
- `npm test` = 1단계 95 + 2단계 46 + 3단계 72(`test/flow3.js`)
- 화면: `python -X utf8 server/api/test/browser_b3.py` (작업자 모바일 로그인·입고·포장·출고, 관리자 66화면, 개인정보 보기, 두 관리자 충돌, 로그아웃 조회, 아이디/비밀번호 찾기)
- 성능: `npm run perf -- 3000`

## 11. 4단계(b4): 비동기 호출 · 일하는 몫만 받기 · 바뀐 건만 저장

### 11-1. 화면 → 서버 호출(비동기, `shared/api.js`)
- 업무 함수·`PW.save()`: 화면 자료에서 먼저 돌려 그 결과를 바로 화면에 돌려주고(낙관적 반영), 서버 호출은 한 줄 대기열로 차례대로 `fetch` 합니다. 동기 XHR 없음.
- 서버 답이 오면: 서버가 바꾼 건은 서버 값으로, 서버가 안 바꾼 건은 호출 전 값으로 되돌림(거부·충돌이면 화면이 고친 것이 사라지고 토스트). 화면에서 만든 임시 id 는 서버 id 와 짝지어 같은 객체를 고쳐 씀(`PW.api.srv.realId`). 뒤에 줄 선 호출이 건드린 건은 그 호출 답까지 화면 값 유지.
- 동기로 남긴 것(값이 서버에만 있어 화면에서 먼저 돌릴 수 없는 것): 처음 켤 때 자료, 로그인·로그아웃·가입·비밀번호·아이디 찾기·조회·노데이터 찾기·관리자 계정 저장. 회원정보 수정·[개인정보 보기]·작업자 모바일 로그인·로그아웃은 비동기.
- 시험에서 서버 답까지 기다리기: `await PW.api.srv.idle()` (마지막 호출 결과 `PW.api.srv.last`).

### 11-2. 관리자: 일하는 몫만 받기 · 나머지는 서버 검색
- `GET /api/pw/state`(관리자): 끝나지 않은 주문 전부 + 최근 `PW_WINDOW_DAYS`(기본 45)일 안에 바뀐 주문, 그 주문에 딸린 결제·장부·포장·알림 등. 나머지는 `__win`(시작일·빠진 건수·상태별 묶음 건수)으로만. `full=1` 이면 전부(화면 `PW.API_FULL = true`).
- `GET /api/pw/rows?coll=&q=&id=&ids=&memberId=&from=&to=&status=&stock=1&archived=1&page=&size=` (관리자): 서버 검색·쪽 나눔. 주문이면 딸린 기록도 함께.
- 화면: 주문 목록이 검색어·옛 날짜·끝난 상태(출고완료 30일후 등)를 고르면 서버에서 받아 붙임, 팝업이 안 받은 주문·회원을 열면 먼저 받아 옴. 상태판 건수 = 받은 것 + `PW.api.hiddenCount`.
- 3초 받기: `GET /api/pw/changes?since=rev` → 그 뒤 바뀐 건만(기록이 모자라면 `full:true` → 전체 다시).

### 11-3. 바뀐 건만 저장(서버 엔진)
- 업무 함수가 `PW.db` 를 고치는 동안 Proxy 로 건드린 건·칸을 적고(`src/track.js`), 그 건만 직렬화해 견주고 씁니다. 순서는 `pw_rows.pos`(`sql/004_b4.sql`)로 앞·뒤에 붙인 것만 적고, 그 밖의 순서 바뀜·통째 바꿈은 전체 비교로 떨어집니다(`engine.stats.fullDiff`·`fullWhy`).
- 행 넣기는 200줄씩 묶어 한 문장.

### 11-4. 시험
- `npm test` (95 + 46 + 72)
- `node test/perf_b4.js 30000` — 3만 건 넣고 첫 자료(전체 vs 일하는 몫)·호출 시간·검색·3초 받기·MySQL = 메모리 확인
- `python -X utf8 server/api/test/browser_b4.py [--no-30k]` — 관리자 팝업 단추 전수(단추마다 화면 자료 = 서버 자료), 고객 직접 저장, PW.save 부른 곳 집계, 3만 건 관리자 첫 화면


## 12. 접속 통계(방문자 기록) — 관리자 > 통계관리 > 접속 통계

- 고객 화면(`shared/api.js` 맨 끝)이 쪽을 열 때마다 `POST /api/visit` 한 번(sendBeacon, text/plain, 쿠키·로그인 필요 없음). 예시 자료 모드·서버 모드 같게, 관리자·작업자 화면은 보내지 않음. postwing.co.kr 밖에서는 `PW.VISIT_URL` 을 정했을 때만.
- 서버(`src/visits.js`): 허용 Origin(`CORS_ORIGINS`)만 · 본문 4KB · IP 당 1분 `VISIT_PER_MIN`(기본 120)번 · 로봇·헤드리스·관리자 쪽 건너뜀 · 쪽 300자/유입 500자/UA 300자로 자름 · 사이트 안 이동은 쪽 주소만(뒤 ?토큰 안 남김). 공통 문지기(JSON 만)보다 앞에 두되 다른 길은 그대로(시험으로 확인).
- 표(`sql/005_visits.sql`): `visits` 원본 180일 · `visit_daily`·`visit_daily_dim` 날짜별 묶음 계속. 서버가 30분마다 지난 날을 묶고 180일 지난 원본을 지움.
- 관리자 길(「통계관리」 권한): `GET /api/admin/visits/summary?from=&to=`, `GET /api/admin/visits/list?from=&to=&ip=&q=&src=&member=1&page=&size=&export=1`. IP 전체는 대표만, 다른 등급은 `211.234.***.12`. 내려받기(export)는 감사 기록 `admin.visits.export`.
- 시험: `node test/flow_visits.js` (npm test 에 포함).
