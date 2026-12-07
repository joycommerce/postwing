-- 주문 자동처리(12/8): 회원이 넣은 오픈마켓 연동 키(스마트스토어 커머스API · 쿠팡 OPEN API)
--   키 원문은 cred_enc(AES-256-GCM, AAD = 회원·마켓)에만. 화면·응답·로그에는 tail(끝 4자리)만. 수집한 주문·매칭표는 업무 자료(PW.db mkOrders·mkMaps)
CREATE TABLE IF NOT EXISTS market_accounts (
  id            VARCHAR(40)   NOT NULL PRIMARY KEY,
  member_id     VARCHAR(40)   NOT NULL,
  market        VARCHAR(10)   NOT NULL,                 -- naver · coupang
  cred_enc      VARBINARY(2048) NOT NULL,               -- {clientId, clientSecret} · {vendorId, accessKey, secretKey}
  tail          VARCHAR(200)  NOT NULL DEFAULT '',      -- 끝 4자리 모음(JSON) — 화면 표시용
  use_yn        TINYINT(1)    NOT NULL DEFAULT 1,
  sync_from     DATETIME      NULL,                     -- 다음 수집 시작 시각(네이버 변경 주문 기준)
  last_sync_at  DATETIME      NULL,
  last_ok_at    DATETIME      NULL,
  last_added    INT UNSIGNED  NOT NULL DEFAULT 0,
  last_err      VARCHAR(300)  NOT NULL DEFAULT '',
  created_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_member_market (member_id, market)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
