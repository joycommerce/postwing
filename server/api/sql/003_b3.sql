-- 3단계(b3): 서버 쪽 길을 채움 — 바깥 발송·모의 기록(outbox), 사진·파일(files)
SET NAMES utf8mb4;

-- 비밀번호 다시 설정(pw_resets)·본인 확인 번호(auth_codes) 표는 001 에 이미 있음 — 그대로 씀

CREATE TABLE IF NOT EXISTS outbox (                   -- 서버가 바깥(문자·알림톡)으로 보낸 것 / 운영 연결 전이라 보내지 않고 남긴 것(state MOCK)
  id          BIGINT        NOT NULL AUTO_INCREMENT PRIMARY KEY,
  at          DATETIME      NOT NULL,
  kind        VARCHAR(20)   NOT NULL,                 -- FIND_ID | RESET_PW | AUTH | NOTICE
  to_hmac     VARBINARY(32) NULL,
  to_tail     VARCHAR(4)    NOT NULL DEFAULT '',      -- 받는 번호 끝 4자리(찾기용)
  body_enc    BLOB          NULL,                     -- 보낸(보낼) 글 — 암호화
  state       VARCHAR(10)   NOT NULL,                 -- MOCK | SENT | FAIL
  result      VARCHAR(255)  NOT NULL DEFAULT '',
  KEY ix_outbox_at (at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS files (                    -- 사진·파일(실사 사진·바코드 파일 …). 본문은 FILES_DIR(또는 운영 객체 저장소)에 암호화해 둠
  id          VARCHAR(40)   NOT NULL PRIMARY KEY,     -- 추측할 수 없는 번호(주소에 씀)
  owner_type  VARCHAR(10)   NOT NULL,                 -- member | admin
  owner_id    VARCHAR(40)   NOT NULL,
  mime        VARCHAR(40)   NOT NULL,
  size        INT           NOT NULL,
  created_at  DATETIME      NOT NULL,
  KEY ix_files_owner (owner_type, owner_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
