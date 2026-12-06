# 포스트윙 운영 서버

2026-12-07 열었습니다. 비밀값(DB 비밀번호·암호화 키)은 서버 `/etc/postwing/api.env`(root 만 읽음)에만 있고, 이 문서·깃·기록에는 적지 않습니다.

| 항목 | 값 |
|---|---|
| 서버 | AWS Lightsail 서울(ap-northeast-2a) · Ubuntu 24.04 · 2GB/2vCPU/60GB · 월 $12 · 자동 스냅샷 매일 |
| 주소 | `https://api.postwing.co.kr` (고정 IP 54.116.243.184, 가비아 DNS A 레코드 `api`) · https 인증서 Let's Encrypt(자동 갱신) |
| 구성 | nginx(443) → Node API(127.0.0.1:8788, systemd `postwing-api`) → MySQL 8.4(도커 `pw-mysql`, 127.0.0.1:3306만) |
| 백업 | 매일 03:30 `mysqldump` → `/srv/backup`(14일) + Lightsail 자동 스냅샷 |
| 방화벽 | 22(SSH 키 접속만)·80·443 |
| AWS 계정 | 포스트윙 전용(조이커머스와 별도). 법인 설립 뒤 메일·카드를 법인 것으로 바꿈. 루트 MFA 는 14일 안에 등록 필요 |

## 자주 쓰는 명령 (서버 접속: `ssh -i ~/.ssh/postwing_lightsail ubuntu@54.116.243.184`)
- 최신 코드로 갱신: `sudo pw-update` (깃 받기 → 새 sql 적용 → API 다시 시작 → 상태 확인)
- 기록 보기: `sudo journalctl -u postwing-api -n 200 --no-pager`
- 처음 세팅(새 서버): `sudo bash server/deploy/setup.sh api.postwing.co.kr`
- 관리자 계정: `sudo bash -c 'set -a; . /etc/postwing/api.env; cd /srv/postwing/server/api && node scripts/create-admin.js --login <아이디> --role 대표'` (비밀번호는 실행 중 입력)

## 화면 연결
- 지금: 주소 끝에 `?server=1` 을 한 번 붙인 브라우저만 운영 서버를 씁니다(`?server=0` 이면 예시 자료로 돌아감). 다른 손님 화면은 그대로 예시 자료입니다.
- 모든 손님을 서버로 옮길 때: 화면 `<head>` 에 `<meta name="pw-api" content="https://api.postwing.co.kr">` 를 넣습니다(대표님 확인 뒤).
- 영업 시작 전: 시험 자료(「PW TEST」 회원·주문, `pwtest_*` 관리자)를 지우고 대표님 관리자 계정을 만듭니다.
