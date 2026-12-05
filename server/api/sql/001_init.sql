-- 포스트윙 MySQL 스키마 1판 (지금 브라우저 localStorage 'pw_v2' 자료 전체를 옮길 자리)
-- 규칙
--   · InnoDB · utf8mb4 (중국어·이모지까지)
--   · 돈(원)은 BIGINT 정수. 위안 등 외화 값만 DECIMAL (칸 이름 *_cny / *_usd)
--   · 시각은 DATETIME (서버 기준 Asia/Seoul). 날짜만 있는 칸은 DATE
--   · 상태값은 지금 코드(shared/store*.js)의 값 그대로 VARCHAR 로 둠 (ENUM 으로 묶지 않음 — 상태가 늘어도 스키마를 안 바꾸게)
--   · id 는 지금 자료의 id 그대로 쓸 수 있게 VARCHAR(40) (예: 회원 'm1', 주문 'PW2600001')
--   · 개인정보(휴대폰·개인통관고유부호·주소·담당자 휴대폰)는 *_enc VARBINARY 에 AES-256-GCM 으로 암호화해 저장
--     (형식: 1바이트 판 번호 + 12바이트 IV + 16바이트 태그 + 암호문). 중복 확인용으로는 HMAC-SHA256 값(*_hmac)만 둠
--   · 1단계 API 가 실제로 쓰는 표: members, member_coupons, admins, admin_role_perms, sessions, login_attempts, audit_log, seq, settings, coupon_defs
--     나머지는 2~4단계에서 채움(자리만 먼저 만듦)

SET NAMES utf8mb4;
SET time_zone = '+09:00';

-- ============================================================
-- 0. 공통: 번호 매기기 · 설정 · 감사 기록
-- ============================================================
CREATE TABLE IF NOT EXISTS seq (                       -- db.seq {order, box, nodata, chat, pro, stock, mallItem}
  name        VARCHAR(32)  NOT NULL PRIMARY KEY,
  val         BIGINT       NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS settings (                  -- db.settings 중 표로 풀지 않은 것(company, tax, notices, joinApprove, customs, notifyCost, lmsFrom, smsPoint, autoIvc, menuOff, workers, categories, centerSort, workerIds, addonSet, rateSet …)
  k           VARCHAR(64)  NOT NULL PRIMARY KEY,
  v           JSON         NOT NULL,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  updated_by  VARCHAR(64)  NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS audit_log (                 -- 누가 무엇을 했는지(관리자 승인·개인정보 열람·비밀번호 변경 등). 서버에만 있음
  id          BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
  at          DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actor_type  VARCHAR(10)  NOT NULL,                   -- member | admin | system
  actor_id    VARCHAR(40)  NULL,
  action      VARCHAR(64)  NOT NULL,                   -- member.register, member.login.fail, admin.member.approve, admin.member.reveal …
  target      VARCHAR(80)  NULL,
  ip          VARCHAR(45)  NULL,
  detail      JSON         NULL,
  KEY ix_audit_at (at),
  KEY ix_audit_target (target)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================
-- 1. 회원 · 관리자 · 인증 (1단계)
-- ============================================================
CREATE TABLE IF NOT EXISTS members (                   -- db.members[]
  id              VARCHAR(40)   NOT NULL PRIMARY KEY,
  login_id        VARCHAR(20)   NOT NULL,              -- 영문 소문자·숫자 4~20자
  pw_hash         VARCHAR(255)  NULL,                  -- argon2id ($argon2id$v=19$m=…,t=…,p=…$salt$hash). 평문(member.pw)은 옮기지 않음
  pw_at           DATETIME      NULL,
  box             VARCHAR(20)   NOT NULL,              -- 사서함 'PW1001'
  kind            VARCHAR(10)   NOT NULL DEFAULT 'person',   -- person | biz
  name            VARCHAR(100)  NOT NULL,              -- 이름(사업자는 상호로 받는 화면)
  name_en         VARCHAR(100)  NOT NULL DEFAULT '',
  phone_enc       VARBINARY(255) NULL,                 -- 휴대폰 (암호화)
  phone_hmac      BINARY(32)    NULL,                  -- 휴대폰 숫자만의 HMAC — 중복 확인·찾기용
  email           VARCHAR(190)  NOT NULL DEFAULT '',   -- 소문자로 저장 (로그인·중복 확인에 씀, 평문)
  pccc_enc        VARBINARY(255) NULL,                 -- 개인통관고유부호 (암호화)
  biz_no          VARCHAR(12)   NOT NULL DEFAULT '',   -- 사업자등록번호 000-00-00000 (공개 정보라 평문)
  ceo             VARCHAR(100)  NOT NULL DEFAULT '',   -- 대표자명
  biz_name        VARCHAR(100)  NOT NULL DEFAULT '',   -- 상호
  biz_type        VARCHAR(100)  NOT NULL DEFAULT '',   -- 업태
  biz_item        VARCHAR(100)  NOT NULL DEFAULT '',   -- 종목
  manager         VARCHAR(100)  NOT NULL DEFAULT '',   -- 담당자 이름
  manager_phone_enc VARBINARY(255) NULL,               -- 담당자 휴대폰 (암호화)
  zip             VARCHAR(10)   NOT NULL DEFAULT '',
  addr_enc        VARBINARY(1024) NULL,                -- 주소 (암호화)
  shops           JSON          NULL,                  -- 가입 때 고른 이용 쇼핑몰 ['taobao', …]
  grade           TINYINT       NOT NULL DEFAULT 1,
  balance         BIGINT        NOT NULL DEFAULT 0,    -- 예치금 잔액(원). 3단계부터는 ledger 합계와 맞아야 함
  point           BIGINT        NOT NULL DEFAULT 0,
  approved        TINYINT(1)    NOT NULL DEFAULT 1,    -- 가입 승인제(settings.joinApprove)면 0 으로 가입
  approved_at     DATETIME      NULL,
  approved_by     VARCHAR(64)   NULL,
  sms_ok          TINYINT(1)    NOT NULL DEFAULT 1,
  kakao_ok        TINYINT(1)    NOT NULL DEFAULT 1,
  email_ok        TINYINT(1)    NOT NULL DEFAULT 1,
  memo            TEXT          NULL,                  -- 관리자 메모
  left_yn         TINYINT(1)    NOT NULL DEFAULT 0,    -- member.left
  left_at         DATETIME      NULL,
  left_reason     VARCHAR(255)  NOT NULL DEFAULT '',
  left_by         VARCHAR(64)   NOT NULL DEFAULT '',
  final_left      TINYINT(1)    NOT NULL DEFAULT 0,
  terms_at        DATETIME      NULL,                  -- 이용약관 동의 시각
  privacy_at      DATETIME      NULL,                  -- 개인정보 수집·이용 동의 시각
  joined_at       DATETIME      NOT NULL,
  last_login      DATETIME      NULL,
  updated_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY ux_members_login (login_id),
  UNIQUE KEY ux_members_box (box),
  KEY ix_members_phone (phone_hmac),
  KEY ix_members_email (email),
  KEY ix_members_joined (joined_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS member_addr_book (          -- member.addrBook[]
  id          VARCHAR(40)   NOT NULL PRIMARY KEY,
  member_id   VARCHAR(40)   NOT NULL,
  label       VARCHAR(100)  NOT NULL DEFAULT '',
  kind        VARCHAR(10)   NOT NULL DEFAULT 'person',
  name_ko     VARCHAR(100)  NOT NULL DEFAULT '',
  name_en     VARCHAR(100)  NOT NULL DEFAULT '',
  phone_enc   VARBINARY(255) NULL,
  pccc_enc    VARBINARY(255) NULL,
  biz_no      VARCHAR(12)   NOT NULL DEFAULT '',
  zip         VARCHAR(10)   NOT NULL DEFAULT '',
  addr_enc    VARBINARY(1024) NULL,
  memo        VARCHAR(255)  NOT NULL DEFAULT '',
  is_default  TINYINT(1)    NOT NULL DEFAULT 0,
  extra       JSON          NULL,                       -- 화면이 더 쓰는 칸
  created_at  DATETIME      NOT NULL,
  KEY ix_addr_member (member_id),
  CONSTRAINT fk_addr_member FOREIGN KEY (member_id) REFERENCES members(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS member_inquiries (          -- member.inquiries[] (회원 1:1 문의 — 게시판 qna 와 별도로 회원에 붙은 것)
  id          VARCHAR(40)   NOT NULL PRIMARY KEY,
  member_id   VARCHAR(40)   NOT NULL,
  at          DATETIME      NOT NULL,
  cat         VARCHAR(40)   NOT NULL DEFAULT '',
  title       VARCHAR(255)  NOT NULL,
  text        TEXT          NOT NULL,
  answer      TEXT          NULL,
  state       VARCHAR(20)   NOT NULL DEFAULT '문의중',
  extra       JSON          NULL,
  KEY ix_inq_member (member_id),
  CONSTRAINT fk_inq_member FOREIGN KEY (member_id) REFERENCES members(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS admins (                    -- db.admins[]
  id          VARCHAR(40)   NOT NULL PRIMARY KEY,
  login_id    VARCHAR(40)   NOT NULL,
  pw_hash     VARCHAR(255)  NULL,                       -- 비밀번호를 정하지 않은 계정은 로그인 불가(목업과 다름: 서버는 비밀번호 없이 못 들어옴)
  name        VARCHAR(100)  NOT NULL,
  role        VARCHAR(20)   NOT NULL,                   -- 대표 | CS | 센터장 | 작업자
  center_ids  JSON          NULL,
  use_yn      TINYINT(1)    NOT NULL DEFAULT 1,
  created_at  DATETIME      NOT NULL,
  last_login  DATETIME      NULL,
  UNIQUE KEY ux_admins_login (login_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS admin_role_perms (          -- settings.rolePerms {role: [메뉴…]}. 대표는 언제나 전부
  role        VARCHAR(20)   NOT NULL,
  menu        VARCHAR(40)   NOT NULL,                   -- 대행종합관리 · 미니몰 · 회원관리 · 게시판관리 · 홈페이지관리 · 쿠폰관리 · SMS관리 · 환경설정 · 랙관리 · 통계관리
  PRIMARY KEY (role, menu)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS sessions (                  -- 로그인 세션(고객·관리자 공용). 쿠키에는 무작위 토큰만, DB 에는 그 HMAC-SHA256(PW_SESSION_KEY)
  token_hash  BINARY(32)    NOT NULL PRIMARY KEY,
  actor_type  VARCHAR(10)   NOT NULL,                   -- member | admin
  actor_id    VARCHAR(40)   NOT NULL,
  created_at  DATETIME      NOT NULL,
  last_seen   DATETIME      NOT NULL,
  expires_at  DATETIME      NOT NULL,
  ip          VARCHAR(45)   NULL,
  ua          VARCHAR(255)  NULL,
  KEY ix_sess_actor (actor_type, actor_id),
  KEY ix_sess_exp (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS login_attempts (            -- 로그인 실패 횟수 제한(아이디별·IP별)
  id          BIGINT        NOT NULL AUTO_INCREMENT PRIMARY KEY,
  scope       VARCHAR(10)   NOT NULL,                   -- member | admin
  login_id    VARCHAR(64)   NOT NULL,
  ip          VARCHAR(45)   NOT NULL,
  ok          TINYINT(1)    NOT NULL,
  at          DATETIME(3)   NOT NULL,
  KEY ix_la_id (scope, login_id, at),
  KEY ix_la_ip (ip, at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS auth_codes (                -- db.authCodes[] 휴대폰 본인 확인 번호(3분). 번호는 해시로
  id          BIGINT        NOT NULL AUTO_INCREMENT PRIMARY KEY,
  phone_hmac  BINARY(32)    NOT NULL,
  code_hash   BINARY(32)    NOT NULL,
  at          DATETIME      NOT NULL,
  until_at    DATETIME      NOT NULL,
  tries       TINYINT       NOT NULL DEFAULT 0,
  KEY ix_ac_phone (phone_hmac)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS pw_resets (                 -- member.pwReset {token, at, until} 비밀번호 다시 설정 주소(10분). 토큰은 해시로
  token_hash  BINARY(32)    NOT NULL PRIMARY KEY,
  member_id   VARCHAR(40)   NOT NULL,
  at          DATETIME      NOT NULL,
  until_at    DATETIME      NOT NULL,
  used_at     DATETIME      NULL,
  KEY ix_pr_member (member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================
-- 2. 기본 설정 표 (settings 안의 배열들)
-- ============================================================
CREATE TABLE IF NOT EXISTS centers (                   -- settings.centers[] + settings.arrive(도착 센터 ICN, kind='ARRIVE')
  id          VARCHAR(20)   NOT NULL PRIMARY KEY,       -- WH, GZ, YW, ICN
  kind        VARCHAR(10)   NOT NULL DEFAULT 'SEND',    -- SEND(중국 출발) | ARRIVE(국내 도착)
  no          INT           NOT NULL DEFAULT 0,
  code        VARCHAR(20)   NOT NULL,
  name        VARCHAR(100)  NOT NULL,
  country     CHAR(2)       NOT NULL,
  addr        VARCHAR(500)  NOT NULL DEFAULT '',
  tel         VARCHAR(40)   NOT NULL DEFAULT '',
  zip         VARCHAR(10)   NOT NULL DEFAULT '',
  methods     JSON          NOT NULL,                   -- ['SEA','AIR','LCL']
  unit        VARCHAR(10)   NOT NULL DEFAULT 'kg',
  sort_order  INT           NOT NULL DEFAULT 0,         -- settings.centerSort
  use_yn      TINYINT(1)    NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS rates (                     -- settings.rates[] 운임표 (센터 × 운송방식 × 등급)
  id          BIGINT        NOT NULL AUTO_INCREMENT PRIMARY KEY,
  center_id   VARCHAR(20)   NOT NULL,
  method_id   VARCHAR(10)   NOT NULL,                   -- SEA | AIR | LCL
  grade       TINYINT       NULL,                       -- 없으면 전체 등급
  base        BIGINT        NOT NULL DEFAULT 0,         -- 원
  per         BIGINT        NOT NULL DEFAULT 0,         -- 원/kg(또는 cbm)
  min_w       DECIMAL(10,3) NOT NULL DEFAULT 0.5,
  step        DECIMAL(10,3) NOT NULL DEFAULT 0.5,
  max_w       DECIMAL(10,3) NOT NULL DEFAULT 0,
  tiers       JSON          NULL,                       -- [{upto, base, per}]
  UNIQUE KEY ux_rate (center_id, method_id, grade)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS addons (                    -- settings.addons[] 부가서비스
  code        VARCHAR(40)   NOT NULL PRIMARY KEY,
  name        VARCHAR(100)  NOT NULL,
  grp         VARCHAR(40)   NOT NULL DEFAULT '',        -- group
  price       BIGINT        NOT NULL DEFAULT 0,
  per_qty     TINYINT(1)    NOT NULL DEFAULT 0,
  pick        TINYINT(1)    NOT NULL DEFAULT 1,
  auto        VARCHAR(20)   NOT NULL DEFAULT '',
  def         TINYINT(1)    NOT NULL DEFAULT 0,
  not_with    JSON          NULL,                       -- not[]
  descr       TEXT          NULL,
  sort_order  INT           NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS grades (                    -- settings.grades[] 회원 등급
  no            TINYINT     NOT NULL PRIMARY KEY,
  name          VARCHAR(40) NOT NULL,
  from_cnt      INT         NOT NULL DEFAULT 0,
  to_cnt        INT         NOT NULL DEFAULT 0,
  buy_fee       DECIMAL(5,2) NOT NULL DEFAULT 0,        -- 구매대행 수수료 %
  point_rate    DECIMAL(5,2) NOT NULL DEFAULT 0,        -- 결제 적립 %
  coupon_amt    BIGINT      NOT NULL DEFAULT 0,
  coupon_cnt    INT         NOT NULL DEFAULT 0,
  up_coupon_amt BIGINT      NOT NULL DEFAULT 0,
  up_coupon_qty INT         NOT NULL DEFAULT 0,
  use_yn        TINYINT(1)  NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS fx_rates (                  -- settings.fx {CNY:195} · fxCustoms[] · fxHist[]
  id          VARCHAR(40)   NOT NULL PRIMARY KEY,
  kind        VARCHAR(10)   NOT NULL,                   -- SITE(사이트 적용 환율) | CUSTOMS(관세 환율) | HIST(바뀐 기록)
  cur         CHAR(3)       NOT NULL,                   -- CNY, USD
  rate        DECIMAL(12,4) NOT NULL,                   -- 1 외화 = rate 원
  from_date   DATE          NULL,
  at          DATETIME      NOT NULL,
  KEY ix_fx (kind, cur, from_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS customs_cats (              -- settings.customsCats[]
  id VARCHAR(40) NOT NULL PRIMARY KEY, name VARCHAR(100) NOT NULL, name_en VARCHAR(100) NOT NULL DEFAULT '', use_yn TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS customs_items (             -- settings.customsItems[] 품목(HS)
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  no          INT          NOT NULL DEFAULT 0,
  cat         VARCHAR(40)  NOT NULL DEFAULT '',
  name        VARCHAR(100) NOT NULL,
  name_en     VARCHAR(100) NOT NULL DEFAULT '',
  name_cn     VARCHAR(100) NOT NULL DEFAULT '',
  hs          VARCHAR(20)  NOT NULL DEFAULT '',
  list_ok     TINYINT(1)   NOT NULL DEFAULT 1,          -- 목록통관 가능
  air_ban     TINYINT(1)   NOT NULL DEFAULT 0,
  use_yn      TINYINT(1)   NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS dest_centers (              -- settings.coupangCenters[] · naverCenters[] · threePlCenters[] 직출고 창고
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  kind        VARCHAR(10)  NOT NULL,                    -- ROCKET | NAVER | 3PL
  name        VARCHAR(100) NOT NULL,
  addr        VARCHAR(500) NOT NULL DEFAULT '',
  use_yn      TINYINT(1)   NOT NULL DEFAULT 1,
  KEY ix_dc_kind (kind)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS island_fees (               -- settings.island[] 도서산간
  id VARCHAR(40) NOT NULL PRIMARY KEY, zip VARCHAR(10) NOT NULL, zip_to VARCHAR(10) NOT NULL DEFAULT '', region VARCHAR(100) NOT NULL DEFAULT '', fee BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS parcel_extra (              -- settings.parcelExtra[] 택배 무게·크기 추가 요금
  id VARCHAR(40) NOT NULL PRIMARY KEY, kind VARCHAR(20) NOT NULL, from_v DECIMAL(10,3) NOT NULL DEFAULT 0, to_v DECIMAL(10,3) NOT NULL DEFAULT 0, fee BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS ship_schedules (            -- settings.schedule[] 출고 요일
  id          BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
  center_id   VARCHAR(20)  NULL,
  method_id   VARCHAR(10)  NOT NULL,
  days        JSON         NOT NULL,                    -- [2,4,6]
  eta_days    INT          NULL,
  closed      JSON         NULL,                        -- 쉬는 날
  memo        VARCHAR(255) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS banks (                     -- settings.banks[] 무통장 입금 계좌
  id VARCHAR(40) NOT NULL PRIMARY KEY, bank VARCHAR(40) NOT NULL, no VARCHAR(40) NOT NULL, holder VARCHAR(100) NOT NULL, use_yn TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================
-- 3. 주문 · 상품 · 입고 (2단계)
-- ============================================================
CREATE TABLE IF NOT EXISTS orders (                    -- db.orders[]
  id              VARCHAR(20)  NOT NULL PRIMARY KEY,    -- 'PW' + 연도 2자리 + 5자리
  type            VARCHAR(10)  NOT NULL DEFAULT 'delivery',   -- delivery | buy | return | stock
  member_id       VARCHAR(40)  NOT NULL,
  center_id       VARCHAR(20)  NOT NULL,
  method_id       VARCHAR(10)  NOT NULL,
  status          VARCHAR(20)  NOT NULL,                -- TEMP REQ IN_PROG IN_DONE PACK PAY_WAIT PAID OUT_READY OUT_DONE EXTRA_WAIT EXTRA_PAID ERR_IN ERR_IGN NOT_ARRIVED HOLD CANCEL
                                                         -- BUY_QUOTE BUY_PAY_WAIT BUY_PAID BUY_DONE BUY_FINAL RET_REQ RET_PAY_WAIT RET_PAID RET_DONE REFUND_DONE CN_HOLD STOCK_REQ STOCK_ERR STOCK_IN STOCK_READY STOCK_OUT
  -- 받는 사람(order.receiver)
  rcv_kind        VARCHAR(10)  NOT NULL DEFAULT 'person',
  rcv_name_ko     VARCHAR(100) NOT NULL DEFAULT '',
  rcv_name_en     VARCHAR(100) NOT NULL DEFAULT '',
  rcv_phone_enc   VARBINARY(255) NULL,
  rcv_pccc_enc    VARBINARY(255) NULL,
  rcv_biz_no      VARCHAR(12)  NOT NULL DEFAULT '',
  rcv_zip         VARCHAR(10)  NOT NULL DEFAULT '',
  rcv_addr_enc    VARBINARY(1024) NULL,
  rcv_memo        VARCHAR(255) NOT NULL DEFAULT '',
  -- 직출고(order.dest)
  dest_type       VARCHAR(10)  NULL,                    -- HOME | ROCKET | NAVER | 3PL
  dest_center     VARCHAR(100) NOT NULL DEFAULT '',
  dest_booking    DATE         NULL,
  dest_barcode_file VARCHAR(500) NOT NULL DEFAULT '',
  dest_memo       VARCHAR(255) NOT NULL DEFAULT '',
  -- 운임 요약(order.fees)
  fee_ship        BIGINT       NOT NULL DEFAULT 0,
  fee_addon       BIGINT       NOT NULL DEFAULT 0,
  fee_extra       BIGINT       NOT NULL DEFAULT 0,
  fee_total       BIGINT       NOT NULL DEFAULT 0,
  center_memo     TEXT         NULL,
  admin_memo      TEXT         NULL,
  auto_pay        TINYINT(1)   NOT NULL DEFAULT 0,
  coupon_id       VARCHAR(40)  NOT NULL DEFAULT '',     -- order.coupon (회원 쿠폰 id)
  rack            VARCHAR(20)  NOT NULL DEFAULT '',
  rack_before     VARCHAR(20)  NOT NULL DEFAULT '',
  last_rack       VARCHAR(20)  NOT NULL DEFAULT '',
  kr_carrier      VARCHAR(40)  NOT NULL DEFAULT '',     -- CJ대한통운 · 한진택배 · 경동화물 · 대신화물 (저장값 그대로)
  kr_tracking     VARCHAR(40)  NOT NULL DEFAULT '',
  sub_trackings   JSON         NULL,
  photos          JSON         NULL,                    -- 사진 주소 목록(파일은 객체 저장소에)
  prev_order_ids  JSON         NULL,                    -- 합포장·나눔 전 주문
  reached         JSON         NULL,                    -- {ship: 7}
  tax_invoice     JSON         NULL,                    -- {req, email, done, doneAt}
  return_info     JSON         NULL,                    -- 반품 정보(판매자 주소 등)
  return_order_id VARCHAR(20)  NOT NULL DEFAULT '',
  cancel_reason   VARCHAR(255) NOT NULL DEFAULT '',
  hold_reason     VARCHAR(255) NOT NULL DEFAULT '',
  stock_no        VARCHAR(20)  NOT NULL DEFAULT '',
  stock_order_id  VARCHAR(20)  NOT NULL DEFAULT '',
  stock_taken     JSON         NULL,                    -- {'PW2600016|0': 50}
  created_at      DATETIME     NOT NULL,
  updated_at      DATETIME     NOT NULL,
  shipped_at      DATETIME     NULL,
  deleted_at      DATETIME     NULL,                    -- db.deleted[] 는 지운 표시로
  KEY ix_orders_member (member_id, created_at),
  KEY ix_orders_status (status, updated_at),
  KEY ix_orders_krtrk (kr_tracking),
  CONSTRAINT fk_orders_member FOREIGN KEY (member_id) REFERENCES members(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS order_items (               -- order.items[] (상품 줄)
  id              BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id        VARCHAR(20)  NOT NULL,
  idx             INT          NOT NULL,                -- 주문 안 순서(화면의 줄 번호)
  pro_no          INT          NULL,                    -- 상품 번호(seq.pro)
  prev_pro_no     INT          NULL,
  shop            VARCHAR(40)  NOT NULL DEFAULT '',
  shop_order_no   VARCHAR(60)  NOT NULL DEFAULT '',
  tracking        VARCHAR(60)  NOT NULL DEFAULT '',     -- 중국 송장(대문자·빈칸 없음)
  src_tracking    VARCHAR(60)  NOT NULL DEFAULT '',
  carrier         VARCHAR(40)  NOT NULL DEFAULT '',
  name            VARCHAR(255) NOT NULL DEFAULT '',
  name_en         VARCHAR(255) NOT NULL DEFAULT '',
  category        VARCHAR(60)  NOT NULL DEFAULT '',
  hs              VARCHAR(20)  NOT NULL DEFAULT '',
  qty             INT          NOT NULL DEFAULT 1,
  price_cny       DECIMAL(12,2) NOT NULL DEFAULT 0,     -- 단가(위안)
  color           VARCHAR(100) NOT NULL DEFAULT '',
  size            VARCHAR(100) NOT NULL DEFAULT '',
  url             VARCHAR(1000) NOT NULL DEFAULT '',
  img             VARCHAR(1000) NOT NULL DEFAULT '',
  barcode         VARCHAR(40)  NOT NULL DEFAULT '',
  state           VARCHAR(10)  NOT NULL DEFAULT 'WAIT', -- WAIT ARRIVED ERR DISCARD CENTER PART SOLDOUT
  in_weight       DECIMAL(10,3) NOT NULL DEFAULT 0,
  cod             BIGINT       NOT NULL DEFAULT 0,      -- 착불비
  remain          INT          NULL,                    -- 재고 남은 수량
  rack            VARCHAR(20)  NOT NULL DEFAULT '',
  arrived_at      DATETIME     NULL,
  center_at       DATETIME     NULL,
  in_at           DATETIME     NULL,
  src_order_id    VARCHAR(20)  NOT NULL DEFAULT '',
  stock_order_id  VARCHAR(20)  NOT NULL DEFAULT '',
  stock_idx       INT          NULL,
  err_reason      VARCHAR(255) NOT NULL DEFAULT '',
  err_memo        VARCHAR(500) NOT NULL DEFAULT '',
  err_photos      JSON         NULL,
  sub_trackings   JSON         NULL,
  arrived_subs    JSON         NULL,
  log             JSON         NULL,
  UNIQUE KEY ux_item (order_id, idx),
  KEY ix_item_tracking (tracking),
  CONSTRAINT fk_item_order FOREIGN KEY (order_id) REFERENCES orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS order_boxes (               -- order.boxes[] 포장 박스
  id        BIGINT        NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id  VARCHAR(20)   NOT NULL,
  idx       INT           NOT NULL,
  w         DECIMAL(10,3) NOT NULL DEFAULT 0,           -- kg
  l         DECIMAL(10,1) NOT NULL DEFAULT 0,           -- cm
  wd        DECIMAL(10,1) NOT NULL DEFAULT 0,
  h         DECIMAL(10,1) NOT NULL DEFAULT 0,
  UNIQUE KEY ux_box (order_id, idx),
  CONSTRAINT fk_box_order FOREIGN KEY (order_id) REFERENCES orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS order_addons (              -- order.addons[] {code, qty}
  order_id  VARCHAR(20)  NOT NULL,
  code      VARCHAR(40)  NOT NULL,
  qty       INT          NOT NULL DEFAULT 1,
  PRIMARY KEY (order_id, code),
  CONSTRAINT fk_oa_order FOREIGN KEY (order_id) REFERENCES orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS order_logs (                -- order.log[] 진행 기록
  id        BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id  VARCHAR(20)  NOT NULL,
  at        DATETIME     NOT NULL,
  actor     VARCHAR(64)  NOT NULL,
  text      VARCHAR(1000) NOT NULL,
  from_status VARCHAR(20) NULL,
  to_status   VARCHAR(20) NULL,
  KEY ix_ol_order (order_id, at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS order_merges (              -- db.merged[] 합포장 기록
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  at          DATETIME     NOT NULL,
  to_order_id VARCHAR(20)  NOT NULL,
  from_ids    JSON         NOT NULL,
  detail      JSON         NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS order_chats (               -- db.chats[] 주문 문의(쪽지)
  id        VARCHAR(40)  NOT NULL PRIMARY KEY,
  no        INT          NOT NULL,
  at        DATETIME     NOT NULL,
  order_id  VARCHAR(20)  NULL,
  member_id VARCHAR(40)  NULL,
  from_who  VARCHAR(10)  NOT NULL,                      -- member | admin
  text      TEXT         NOT NULL,
  is_read   TINYINT(1)   NOT NULL DEFAULT 0,
  KEY ix_chat_order (order_id),
  KEY ix_chat_member (member_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================
-- 4. 돈: 청구 · 결제 · 예치금 장부 · 입금 · 환불 · 쿠폰 · 포인트 · 세금계산서 (3단계)
-- ============================================================
CREATE TABLE IF NOT EXISTS charges (                   -- order.charges[] 청구 건
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  order_id    VARCHAR(20)  NOT NULL,
  type        VARCHAR(10)  NOT NULL,                    -- SHIP BUY EXTRA CUSTOMS RETURN
  amount      BIGINT       NOT NULL,                    -- 원
  state       VARCHAR(10)  NOT NULL DEFAULT 'WAIT',     -- WAIT | PAID | CANCEL
  method      VARCHAR(20)  NOT NULL DEFAULT '',         -- deposit | bank | card …
  fx          DECIMAL(12,4) NULL,                       -- 구매비용 환율
  calc        JSON         NULL,                        -- PW.calcFee 결과 그대로
  line_items  JSON         NULL,                        -- charge.lines
  memo        VARCHAR(500) NOT NULL DEFAULT '',
  point_given BIGINT       NOT NULL DEFAULT 0,
  created_at  DATETIME     NOT NULL,
  paid_at     DATETIME     NULL,
  pay_cancel_at DATETIME   NULL,
  KEY ix_charge_order (order_id),
  KEY ix_charge_state (state),
  CONSTRAINT fk_charge_order FOREIGN KEY (order_id) REFERENCES orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS payments (                  -- db.payments[] 결제 기록
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  at          DATETIME     NOT NULL,
  member_id   VARCHAR(40)  NOT NULL,
  order_id    VARCHAR(20)  NULL,
  charge_id   VARCHAR(40)  NULL,
  type        VARCHAR(10)  NOT NULL,
  method      VARCHAR(20)  NOT NULL,                    -- deposit | bank | card
  amount      BIGINT       NOT NULL,
  pg_tid      VARCHAR(100) NULL,                        -- 카드 결제(PG) 거래 번호 — 3단계
  cancel_at   DATETIME     NULL,
  KEY ix_pay_member (member_id, at),
  KEY ix_pay_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS ledger (                    -- db.ledger[] 예치금 장부 (지우지 않고 쌓기만)
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  at          DATETIME     NOT NULL,
  member_id   VARCHAR(40)  NOT NULL,
  kind        VARCHAR(10)  NOT NULL,                    -- CHARGE(충전) USE(사용) HOLD(환불 대기) REFUND(되돌림) WITHDRAW(환불 완료)
  amount      BIGINT       NOT NULL,                    -- +충전 / -사용
  balance     BIGINT       NOT NULL,                    -- 이 줄 뒤 잔액
  order_id    VARCHAR(20)  NULL,
  memo        VARCHAR(500) NOT NULL DEFAULT '',
  KEY ix_ledger_member (member_id, at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS deposit_reqs (              -- db.depositReqs[] 무통장 입금 신청(예치금 충전·주문 결제)
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  at          DATETIME     NOT NULL,
  member_id   VARCHAR(40)  NOT NULL,
  amount      BIGINT       NOT NULL,
  req_amount  BIGINT       NULL,                        -- 금액이 달라 수동 처리했을 때 처음 신청액
  depositor   VARCHAR(100) NOT NULL,
  state       VARCHAR(10)  NOT NULL DEFAULT 'WAIT',     -- WAIT | DONE | CANCEL
  order_ids   JSON         NULL,
  charge_ids  JSON         NULL,
  pay_date    DATE         NULL,
  bank_id     VARCHAR(40)  NOT NULL DEFAULT '',
  bank_in_id  VARCHAR(40)  NOT NULL DEFAULT '',
  memo        VARCHAR(500) NOT NULL DEFAULT '',
  done_at     DATETIME     NULL,
  KEY ix_dr_state (state, at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS bank_in (                   -- db.bankIn[] 통장 입금 내역
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  at          DATETIME     NOT NULL,
  account     VARCHAR(200) NOT NULL DEFAULT '',
  depositor   VARCHAR(100) NOT NULL,
  amount      BIGINT       NOT NULL,
  state       CHAR(1)      NOT NULL DEFAULT '1',        -- '1' 대기 · '2' 완료 · 그 밖은 코드 그대로
  req_id      VARCHAR(40)  NOT NULL DEFAULT '',
  member_id   VARCHAR(40)  NULL,
  diff        BIGINT       NOT NULL DEFAULT 0,
  memo        VARCHAR(500) NOT NULL DEFAULT '',
  done_at     DATETIME     NULL,
  KEY ix_bank_state (state, at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS refund_reqs (               -- db.refundReqs[] 예치금 환불 신청
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  at          DATETIME     NOT NULL,
  member_id   VARCHAR(40)  NOT NULL,
  amount      BIGINT       NOT NULL,
  bank        VARCHAR(40)  NOT NULL,
  account_enc VARBINARY(255) NOT NULL,                  -- 환불 계좌번호 (암호화)
  holder      VARCHAR(100) NOT NULL,
  state       VARCHAR(10)  NOT NULL DEFAULT 'WAIT',     -- WAIT | DONE | REJECT
  ledger_id   VARCHAR(40)  NOT NULL DEFAULT '',
  memo        VARCHAR(500) NOT NULL DEFAULT '',
  done_at     DATETIME     NULL,
  KEY ix_rf_state (state, at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS coupon_defs (               -- db.coupons[] 쿠폰 종류(이벤트·가입·쿠폰 번호)
  id            VARCHAR(40)  NOT NULL PRIMARY KEY,
  code          VARCHAR(40)  NULL,                      -- 쿠폰 번호(등록형)
  name          VARCHAR(200) NOT NULL,
  src           VARCHAR(10)  NOT NULL,                  -- SIGNUP | EVENT | ADMIN | GRADEUP
  kind          VARCHAR(10)  NOT NULL,                  -- FIXED(원) | RATE(%)
  value         BIGINT       NOT NULL,
  qty           INT          NOT NULL DEFAULT 1,
  limit_cnt     INT          NOT NULL DEFAULT 0,
  reg_count     INT          NOT NULL DEFAULT 0,
  issued_count  INT          NOT NULL DEFAULT 0,
  from_date     DATE         NULL,
  to_date       DATE         NULL,
  days          INT          NOT NULL DEFAULT 30,       -- 발급 뒤 유효 일수
  use_yn        CHAR(1)      NOT NULL DEFAULT 'Y',      -- 'Y' | 'N' (지금 코드 값)
  target        JSON         NULL,                      -- {type:'all'|'new'|…}
  created_at    DATETIME     NOT NULL,
  UNIQUE KEY ux_coupon_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS member_coupons (            -- member.coupons[] (+ coupon_defs.issuedTo 는 이 표로 셈)
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  member_id   VARCHAR(40)  NOT NULL,
  def_id      VARCHAR(40)  NOT NULL DEFAULT '',
  name        VARCHAR(200) NOT NULL,
  kind        VARCHAR(10)  NOT NULL,
  value       BIGINT       NOT NULL,
  src         VARCHAR(10)  NOT NULL,
  issued_at   DATETIME     NOT NULL,
  expires     DATE         NULL,
  used_at     DATETIME     NULL,
  order_id    VARCHAR(20)  NOT NULL DEFAULT '',
  cancelled   TINYINT(1)   NOT NULL DEFAULT 0,
  issued_by   VARCHAR(64)  NOT NULL DEFAULT '',
  KEY ix_mc_member (member_id),
  KEY ix_mc_def (def_id),
  CONSTRAINT fk_mc_member FOREIGN KEY (member_id) REFERENCES members(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS points (                    -- db.points[] 포인트 장부
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  at          DATETIME     NOT NULL,
  member_id   VARCHAR(40)  NOT NULL,
  amount      BIGINT       NOT NULL,
  balance     BIGINT       NOT NULL,
  memo        VARCHAR(500) NOT NULL DEFAULT '',
  by_who      VARCHAR(64)  NOT NULL DEFAULT '',
  order_id    VARCHAR(20)  NULL,
  charge_id   VARCHAR(40)  NULL,
  KEY ix_pt_member (member_id, at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS tax_docs (                  -- db.taxDocs[] 세금계산서·현금영수증 요청
  pay_id      VARCHAR(40)  NOT NULL PRIMARY KEY,
  kind        VARCHAR(10)  NOT NULL,                    -- TAX | CASH
  state       VARCHAR(10)  NOT NULL DEFAULT 'REQ',      -- REQ | DONE …
  req         TINYINT(1)   NOT NULL DEFAULT 1,
  doc_date    DATE         NULL,
  who         VARCHAR(64)  NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================
-- 5. 창고: 입고 기록 · 노데이터 · 재고 · 랙 · 송장 대역 (4단계)
-- ============================================================
CREATE TABLE IF NOT EXISTS packages (                  -- db.packages[] 중국 센터 입고 스캔 기록
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  at          DATETIME     NOT NULL,
  tracking    VARCHAR(60)  NOT NULL,
  center_id   VARCHAR(20)  NOT NULL,
  carrier     VARCHAR(40)  NOT NULL DEFAULT '',
  weight      DECIMAL(10,3) NOT NULL DEFAULT 0,
  cod         BIGINT       NOT NULL DEFAULT 0,
  rack        VARCHAR(20)  NOT NULL DEFAULT '',
  box         VARCHAR(20)  NOT NULL DEFAULT '',
  memo        VARCHAR(500) NOT NULL DEFAULT '',
  photos      JSON         NULL,
  worker      VARCHAR(64)  NOT NULL DEFAULT '',
  order_id    VARCHAR(20)  NULL,
  member_id   VARCHAR(40)  NULL,
  KEY ix_pkg_tracking (tracking),
  KEY ix_pkg_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS nodata (                    -- db.nodata[] 주인 모르는 입고
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  no          INT          NOT NULL,
  at          DATETIME     NOT NULL,
  tracking    VARCHAR(60)  NOT NULL DEFAULT '',
  center_id   VARCHAR(20)  NOT NULL,
  carrier     VARCHAR(40)  NOT NULL DEFAULT '',
  weight      DECIMAL(10,3) NOT NULL DEFAULT 0,
  cod         BIGINT       NOT NULL DEFAULT 0,
  rack        VARCHAR(20)  NOT NULL DEFAULT '',
  box         VARCHAR(20)  NOT NULL DEFAULT '',
  member_id   VARCHAR(40)  NULL,
  memo        VARCHAR(500) NOT NULL DEFAULT '',
  photos      JSON         NULL,
  worker      VARCHAR(64)  NOT NULL DEFAULT '',
  state       VARCHAR(10)  NOT NULL DEFAULT 'OPEN',     -- OPEN | MATCHED | DISCARD …
  order_id    VARCHAR(20)  NULL,
  UNIQUE KEY ux_nodata_no (no),
  KEY ix_nodata_tracking (tracking)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS stock_uses (                -- db.stockUses[] 재고 상품 꺼내 쓰기
  id              VARCHAR(40) NOT NULL PRIMARY KEY,
  at              DATETIME    NOT NULL,
  stock_order_id  VARCHAR(20) NOT NULL,
  order_id        VARCHAR(20) NOT NULL,
  member_id       VARCHAR(40) NOT NULL,
  line_items      JSON        NOT NULL,                 -- stockUse.lines [{idx, name, barcode, qty, remain}]
  actor           VARCHAR(64) NOT NULL DEFAULT '',
  KEY ix_su_stock (stock_order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS racks (                     -- db.racks[]
  code        VARCHAR(20)  NOT NULL,
  center_id   VARCHAR(20)  NOT NULL,
  kind        VARCHAR(20)  NOT NULL DEFAULT '일반',
  size        VARCHAR(10)  NOT NULL DEFAULT '',
  use_yn      TINYINT(1)   NOT NULL DEFAULT 1,
  created_at  DATE         NOT NULL,
  PRIMARY KEY (center_id, code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS rack_log (                  -- db.rackLog[]
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  no          INT          NOT NULL,
  at          DATETIME     NOT NULL,
  rack        VARCHAR(20)  NOT NULL DEFAULT '',
  from_rack   VARCHAR(20)  NOT NULL DEFAULT '',
  kind        VARCHAR(20)  NOT NULL,                    -- 등록 · 이동 · 해제 …
  order_id    VARCHAR(20)  NOT NULL DEFAULT '',
  tracking    VARCHAR(60)  NOT NULL DEFAULT '',
  stock_no    VARCHAR(20)  NOT NULL DEFAULT '',
  nodata_no   VARCHAR(20)  NOT NULL DEFAULT '',
  actor       VARCHAR(64)  NOT NULL DEFAULT '',
  KEY ix_rl_rack (rack, at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS ivc_bands (                 -- db.ivcBands[] 국내 송장번호 대역
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  no          INT          NOT NULL,
  title       VARCHAR(200) NOT NULL,
  center_id   VARCHAR(20)  NOT NULL,
  method_id   VARCHAR(10)  NOT NULL,
  carrier     VARCHAR(40)  NOT NULL,
  begin_no    VARCHAR(30)  NOT NULL,
  end_no      VARCHAR(30)  NOT NULL,
  used        INT          NOT NULL DEFAULT 0,
  use_yn      TINYINT(1)   NOT NULL DEFAULT 1,
  created_at  DATE         NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS ivc_log (                   -- db.ivcLog[] 송장 발급 기록 · db.ivcMiss[] 발급 못 한 기록(kind 로 구분)
  id          BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
  kind        VARCHAR(10)  NOT NULL DEFAULT 'ISSUE',    -- ISSUE | MISS
  at          DATETIME     NOT NULL,
  band_id     VARCHAR(40)  NULL,
  order_id    VARCHAR(20)  NULL,
  tracking    VARCHAR(40)  NULL,
  detail      JSON         NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================
-- 6. 알림 · 문자 (2~4단계)
-- ============================================================
CREATE TABLE IF NOT EXISTS notify_templates (          -- settings.notifyTpl[] 알림톡·문자 문구
  code        VARCHAR(30)  NOT NULL PRIMARY KEY,
  name        VARCHAR(100) NOT NULL,
  grp         VARCHAR(40)  NOT NULL DEFAULT '',
  when_txt    VARCHAR(200) NOT NULL DEFAULT '',
  channel     VARCHAR(10)  NOT NULL DEFAULT '알림톡',
  must        TINYINT(1)   NOT NULL DEFAULT 0,
  on_yn       TINYINT(1)   NOT NULL DEFAULT 1,
  text        TEXT         NOT NULL,
  sms         TEXT         NULL,
  buttons     JSON         NULL,
  kakao_code  VARCHAR(60)  NOT NULL DEFAULT '',
  arm         VARCHAR(20)  NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS notify_log (                -- db.notices[] 알림 기록 (보낸 것·모의·실패)
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  at          DATETIME     NOT NULL,
  member_id   VARCHAR(40)  NULL,
  order_id    VARCHAR(20)  NULL,
  tpl         VARCHAR(30)  NOT NULL,
  name        VARCHAR(100) NOT NULL DEFAULT '',
  channel     VARCHAR(10)  NOT NULL DEFAULT '',
  kind        VARCHAR(10)  NOT NULL DEFAULT '',         -- 알림톡 | SMS | LMS | MMS
  to_enc      VARBINARY(255) NULL,                      -- 받는 번호 (암호화)
  text        TEXT         NOT NULL,
  state       VARCHAR(20)  NOT NULL DEFAULT '',         -- 모의 · 성공 · 실패 …
  result      VARCHAR(500) NOT NULL DEFAULT '',
  cost        BIGINT       NOT NULL DEFAULT 0,
  is_read     TINYINT(1)   NOT NULL DEFAULT 0,
  KEY ix_nl_member (member_id, at),
  KEY ix_nl_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS note_tpls (                 -- db.noteTpls[] 쪽지 자주 쓰는 글
  id VARCHAR(40) NOT NULL PRIMARY KEY, title VARCHAR(200) NOT NULL, text TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS sms_texts (                 -- db.smsTexts[] 문자 자주 쓰는 글
  id VARCHAR(40) NOT NULL PRIMARY KEY, no INT NOT NULL, title VARCHAR(200) NOT NULL, text TEXT NOT NULL, on_yn TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS sms_points (                -- db.smsPoints[] 문자 포인트 충전·사용
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  at          DATETIME     NOT NULL,
  amount      BIGINT       NOT NULL,
  balance     BIGINT       NOT NULL,
  memo        VARCHAR(500) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================
-- 7. 게시판 · 홈페이지 · 미니몰 (4단계)
-- ============================================================
CREATE TABLE IF NOT EXISTS boards (                    -- db.boards[]
  code          VARCHAR(20)  NOT NULL PRIMARY KEY,      -- notice faq qna review …
  name          VARCHAR(100) NOT NULL,
  type          VARCHAR(10)  NOT NULL,                  -- ONE(1:1) | LIST …
  secret        TINYINT(1)   NOT NULL DEFAULT 0,
  use_class     TINYINT(1)   NOT NULL DEFAULT 0,
  classes       JSON         NULL,
  use_state     TINYINT(1)   NOT NULL DEFAULT 0,
  states        JSON         NULL,
  write_auth    TINYINT(1)   NOT NULL DEFAULT 1,
  view_auth     VARCHAR(10)  NOT NULL DEFAULT 'ALL',
  comment_auth  TINYINT(1)   NOT NULL DEFAULT 0,
  no            INT          NOT NULL DEFAULT 0,
  page_size     INT          NOT NULL DEFAULT 10,
  notice_cnt    INT          NOT NULL DEFAULT 5,
  file_mb       INT          NOT NULL DEFAULT 2,
  default_on    TINYINT(1)   NOT NULL DEFAULT 0,
  default_text  TEXT         NULL,
  use_yn        TINYINT(1)   NOT NULL DEFAULT 1,
  is_system     TINYINT(1)   NOT NULL DEFAULT 0,
  seq           INT          NOT NULL DEFAULT 0,
  sort_order    INT          NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS posts (                     -- db.posts[] + db.reviews[] (board 로 구분)
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  board       VARCHAR(20)  NOT NULL,
  no          INT          NOT NULL,
  cls         VARCHAR(40)  NOT NULL DEFAULT '',
  state       VARCHAR(20)  NOT NULL DEFAULT '',
  title       VARCHAR(255) NOT NULL,
  body        MEDIUMTEXT   NOT NULL,
  is_html     TINYINT(1)   NOT NULL DEFAULT 0,
  author      VARCHAR(100) NOT NULL DEFAULT '',
  author_id   VARCHAR(40)  NOT NULL DEFAULT '',
  member_id   VARCHAR(40)  NOT NULL DEFAULT '',
  views       INT          NOT NULL DEFAULT 0,
  pinned      TINYINT(1)   NOT NULL DEFAULT 0,
  use_yn      TINYINT(1)   NOT NULL DEFAULT 1,
  files       JSON         NULL,
  created_at  DATETIME     NOT NULL,
  updated_at  DATETIME     NOT NULL,
  UNIQUE KEY ux_post_no (board, no),
  KEY ix_post_member (author_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS post_comments (             -- post.comments[]
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  post_id     VARCHAR(40)  NOT NULL,
  author      VARCHAR(100) NOT NULL,
  author_id   VARCHAR(40)  NOT NULL DEFAULT '',
  is_admin    TINYINT(1)   NOT NULL DEFAULT 0,
  text        TEXT         NOT NULL,
  at          DATETIME     NOT NULL,
  KEY ix_pc_post (post_id),
  CONSTRAINT fk_pc_post FOREIGN KEY (post_id) REFERENCES posts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS pages (                     -- db.pages[] 이용약관·개인정보처리방침 등
  id VARCHAR(40) NOT NULL PRIMARY KEY, no INT NOT NULL, name VARCHAR(200) NOT NULL, slug VARCHAR(60) NOT NULL, body MEDIUMTEXT NOT NULL,
  use_yn TINYINT(1) NOT NULL DEFAULT 1, is_system TINYINT(1) NOT NULL DEFAULT 0, updated_at DATETIME NOT NULL,
  UNIQUE KEY ux_page_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS banners (                   -- db.banners[]
  id VARCHAR(40) NOT NULL PRIMARY KEY, title VARCHAR(200) NOT NULL, img VARCHAR(1000) NOT NULL DEFAULT '', url VARCHAR(1000) NOT NULL DEFAULT '',
  target VARCHAR(10) NOT NULL DEFAULT 'self', sort_order INT NOT NULL DEFAULT 0, use_yn TINYINT(1) NOT NULL DEFAULT 1, from_date DATE NULL, to_date DATE NULL, created_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS popups (                    -- db.popups[]
  id VARCHAR(40) NOT NULL PRIMARY KEY, no INT NOT NULL, title VARCHAR(200) NOT NULL, body MEDIUMTEXT NOT NULL, from_date DATE NULL, to_date DATE NULL,
  use_yn TINYINT(1) NOT NULL DEFAULT 1, w INT NOT NULL DEFAULT 500, h INT NOT NULL DEFAULT 600, x INT NOT NULL DEFAULT 100, y INT NOT NULL DEFAULT 100,
  center TINYINT(1) NOT NULL DEFAULT 1, hide_today TINYINT(1) NOT NULL DEFAULT 1, created_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS events (                    -- db.events[]
  id VARCHAR(40) NOT NULL PRIMARY KEY, no INT NOT NULL, title VARCHAR(200) NOT NULL, thumb VARCHAR(1000) NOT NULL DEFAULT '', body MEDIUMTEXT NOT NULL,
  from_date DATE NULL, to_date DATE NULL, show_from DATE NULL, show_to DATE NULL, use_yn TINYINT(1) NOT NULL DEFAULT 1, sort_order INT NOT NULL DEFAULT 0, created_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS recoms (                    -- db.recoms[] 추천 상품
  id VARCHAR(40) NOT NULL PRIMARY KEY, kind VARCHAR(10) NOT NULL, country CHAR(2) NOT NULL DEFAULT 'CN', title VARCHAR(200) NOT NULL,
  price_cny DECIMAL(12,2) NOT NULL DEFAULT 0, url VARCHAR(1000) NOT NULL DEFAULT '', img VARCHAR(1000) NOT NULL DEFAULT '', sort_order INT NOT NULL DEFAULT 0, use_yn TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS shop_cats (                 -- db.shopCats[] 쇼핑몰 바로가기 분류
  id VARCHAR(40) NOT NULL PRIMARY KEY, name VARCHAR(100) NOT NULL, sort_order INT NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS shop_sites (                -- db.shopSites[]
  id VARCHAR(40) NOT NULL PRIMARY KEY, country CHAR(2) NOT NULL DEFAULT 'CN', cat VARCHAR(40) NOT NULL DEFAULT '', name VARCHAR(100) NOT NULL,
  url VARCHAR(1000) NOT NULL DEFAULT '', img VARCHAR(1000) NOT NULL DEFAULT '', sort_order INT NOT NULL DEFAULT 0, use_yn TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS mall_cats (                 -- db.mallCats[] 미니몰 분류
  id VARCHAR(40) NOT NULL PRIMARY KEY, no INT NOT NULL, name VARCHAR(100) NOT NULL, parent VARCHAR(40) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0, use_yn TINYINT(1) NOT NULL DEFAULT 1, created_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS mall_items (                -- db.mall[] 미니몰 상품
  id          VARCHAR(40)  NOT NULL PRIMARY KEY,
  no          INT          NOT NULL,
  cat         VARCHAR(40)  NOT NULL DEFAULT '',
  name        VARCHAR(255) NOT NULL,
  name_en     VARCHAR(255) NOT NULL DEFAULT '',
  brand       VARCHAR(100) NOT NULL DEFAULT '',
  img         VARCHAR(1000) NOT NULL DEFAULT '',
  cost_cny    DECIMAL(12,2) NOT NULL DEFAULT 0,         -- cost
  cny         DECIMAL(12,2) NOT NULL DEFAULT 0,
  price       BIGINT       NOT NULL DEFAULT 0,          -- 판매가(원)
  stock       INT          NOT NULL DEFAULT 0,
  use_yn      TINYINT(1)   NOT NULL DEFAULT 1,
  always_on   TINYINT(1)   NOT NULL DEFAULT 1,
  from_date   DATE         NULL,
  to_date     DATE         NULL,
  options     JSON         NULL,
  hot         TINYINT(1)   NOT NULL DEFAULT 0,
  simple      VARCHAR(500) NOT NULL DEFAULT '',
  shop        VARCHAR(40)  NOT NULL DEFAULT '',
  url         VARCHAR(1000) NOT NULL DEFAULT '',
  origin      VARCHAR(40)  NOT NULL DEFAULT '',
  detail      MEDIUMTEXT   NULL,
  created_at  DATETIME     NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ============================================================
-- 8. 처음 값
-- ============================================================
INSERT IGNORE INTO seq (name, val) VALUES ('order', 0), ('box', 1000), ('nodata', 0), ('chat', 0), ('pro', 0), ('stock', 0), ('mallItem', 0), ('rackLog', 0);
INSERT IGNORE INTO settings (k, v) VALUES ('joinApprove', CAST('false' AS JSON));
INSERT IGNORE INTO admin_role_perms (role, menu) VALUES
  ('CS','대행종합관리'),('CS','미니몰'),('CS','회원관리'),('CS','게시판관리'),('CS','SMS관리'),('CS','쿠폰관리'),
  ('센터장','대행종합관리'),('센터장','회원관리'),('센터장','랙관리'),('센터장','통계관리'),
  ('작업자','대행종합관리'),('작업자','랙관리');
