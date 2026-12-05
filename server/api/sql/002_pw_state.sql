-- 2단계: 업무 엔진(shared/store*.js 를 서버에서 그대로 돌림)의 자료 자리
-- 왜 "키 칸 + 암호화한 JSON 본문" 인가: 지금 업무 규칙 380여 함수가 pw_v2 객체 꼴(주문 안에 상품·박스·비용·기록이 들어 있는 꼴)을 그대로 읽고 쓴다.
--   65개 표로 칸마다 풀어 두면 함수 하나 고칠 때마다 표·변환 코드를 같이 고쳐야 하고, 옮기는 동안 두 규칙이 어긋난다.
--   그래서 이번 단계는 "한 줄 = 자료 한 건(주문 1건, 결제 1건 …)" 으로 두고, 찾기에 필요한 칸(coll·id·member_id)만 따로 둔다.
--   001 의 자세한 표(orders·charges·ledger …)는 보고서·검색이 서버 쪽 SQL 로 필요해질 때 이 본문에서 채운다(README 6절).
-- 본문(body)은 AES-256-GCM 으로 암호화(AAD = 'pw:<coll>:<id>') — 주문 안의 받는 사람 휴대폰·주소·통관부호까지 한꺼번에 보호.
SET NAMES utf8mb4;

-- 회원 본문: 1단계 칸(로그인·승인·개인정보 암호화 칸)은 그대로 두고, 나머지 칸(주소록·쿠폰·장바구니·문의 …)은 암호화 JSON 으로
ALTER TABLE members ADD COLUMN pw_body MEDIUMBLOB NULL AFTER pw_at;

CREATE TABLE IF NOT EXISTS pw_rows (                 -- pw_v2 의 배열 자료 한 건씩 (orders, payments, ledger, depositReqs, notices, chats, posts …)
  coll        VARCHAR(40)   NOT NULL,                -- 'orders' 같은 pw_v2 칸 이름
  id          VARCHAR(80)   NOT NULL,                -- 그 자료의 id 그대로
  member_id   VARCHAR(40)   NULL,                    -- 고객 화면에 줄 때 거르는 칸(memberId)
  body        MEDIUMBLOB    NOT NULL,                -- 암호화한 JSON
  updated_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (coll, id),
  KEY ix_pw_rows_member (member_id, coll)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS pw_kv (                   -- pw_v2 의 나머지(settings·seq·racks·boards·고침 표시 …)와 배열의 순서(@order:<coll>)
  k           VARCHAR(80)   NOT NULL PRIMARY KEY,
  body        MEDIUMBLOB    NOT NULL,                -- 암호화한 JSON
  updated_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS pw_rev (                  -- 자료가 바뀔 때마다 +1. 여러 서버 프로세스·화면이 "새 자료가 있는지" 를 이 숫자로 앎
  id          TINYINT       NOT NULL PRIMARY KEY,
  rev         BIGINT        NOT NULL DEFAULT 0
) ENGINE=InnoDB;
INSERT IGNORE INTO pw_rev (id, rev) VALUES (1, 0);
