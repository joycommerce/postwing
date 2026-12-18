-- 초기 비밀번호로 만든 관리자는 첫 로그인 때 새 비밀번호를 정해야 화면이 열림 (12/18 대표 결정)
ALTER TABLE admins ADD COLUMN must_pw TINYINT(1) NOT NULL DEFAULT 0;
