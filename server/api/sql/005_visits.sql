-- 접속 통계(방문자 기록): 고객 화면 한 쪽을 열 때마다 한 줄(visits). 원본은 180일만 두고, 날짜별 묶음(visit_daily·visit_daily_dim)은 계속 둠
--   IP 는 개인정보 — 관리자 화면에서 전체 IP 는 대표 계정만, 다른 등급은 가린 값(211.234.***.12)
CREATE TABLE IF NOT EXISTS visits (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  at          DATETIME(3)   NOT NULL,
  day         DATE          NOT NULL,                   -- 한국 시각 날짜(묶음·지우기 기준)
  vid         VARCHAR(40)   NOT NULL,                   -- 방문자 번호(브라우저 localStorage 무작위 값, 없으면 IP+브라우저 요약)
  ip          VARCHAR(45)   NOT NULL,
  path        VARCHAR(300)  NOT NULL,                   -- 연 쪽(주소 뒤 ?·# 는 빼고)
  src         VARCHAR(10)   NOT NULL,                   -- direct 직접 · search 검색 · sns · external 외부 사이트 · internal 사이트 안 이동
  engine      VARCHAR(20)   NOT NULL DEFAULT '',        -- 네이버·구글·다음 … (검색·SNS 일 때)
  keyword     VARCHAR(100)  NOT NULL DEFAULT '',        -- 검색어(유입 주소에 실려 온 때만)
  ref_host    VARCHAR(190)  NOT NULL DEFAULT '',
  ref         VARCHAR(500)  NOT NULL DEFAULT '',        -- 유입 주소 전체(사이트 안 이동은 쪽 주소만)
  device      VARCHAR(10)   NOT NULL,                   -- PC · 모바일 · 태블릿
  browser     VARCHAR(30)   NOT NULL,
  os          VARCHAR(30)   NOT NULL,
  ua          VARCHAR(300)  NOT NULL DEFAULT '',
  member_id   VARCHAR(40)   NULL,                       -- 서버 로그인 회원이면
  KEY ix_day_vid (day, vid),
  KEY ix_at (at),
  KEY ix_ip (ip, at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS visit_daily (                -- 날짜별 방문자(고유)·페이지뷰 — 계속 둠
  day         DATE          NOT NULL PRIMARY KEY,
  pv          INT UNSIGNED  NOT NULL DEFAULT 0,
  uv          INT UNSIGNED  NOT NULL DEFAULT 0,
  members     INT UNSIGNED  NOT NULL DEFAULT 0,
  final       TINYINT(1)    NOT NULL DEFAULT 0,          -- 그 날이 끝난 뒤 묶었으면 1
  updated_at  DATETIME      NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS visit_daily_dim (            -- 날짜별 나눔(page·src·engine·keyword·ref·device·browser·os·hour) — 계속 둠
  day         DATE          NOT NULL,
  dim         VARCHAR(10)   NOT NULL,
  k           VARCHAR(190)  NOT NULL,
  pv          INT UNSIGNED  NOT NULL DEFAULT 0,
  uv          INT UNSIGNED  NOT NULL DEFAULT 0,
  PRIMARY KEY (day, dim, k)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
