#!/usr/bin/env bash
# 포스트윙 API 운영 서버 처음 세팅 (AWS Lightsail 서울 · Ubuntu 24.04 · 메모리 2GB)
# 실행: 새 서버에 접속해  sudo bash setup.sh api.postwing.co.kr
# 하는 일: 보안 업데이트 자동 · 방화벽 · 스왑 2GB · Node 24 · MySQL 8.4(서버 안에서만 열림) · API 서비스 · nginx + https · 매일 DB 백업
# 비밀값(DB 비밀번호·암호화 키)은 이 서버의 /etc/postwing/api.env(root 만 읽음)에만 만들어짐. 이 파일·깃·기록에는 적지 않음.
set -euo pipefail
DOMAIN="${1:?도메인을 적어 주십시오. 예: sudo bash setup.sh api.postwing.co.kr}"
REPO="https://github.com/joycommerce/postwing.git"
APP=/srv/postwing
ENVF=/etc/postwing/api.env
[ "$(id -u)" = 0 ] || { echo "sudo 로 실행해 주십시오"; exit 1; }
export DEBIAN_FRONTEND=noninteractive

echo "== 1. 업데이트 · 자동 보안 업데이트 · 방화벽"
timedatectl set-timezone Asia/Seoul
apt-get update -q && apt-get upgrade -yq
apt-get install -yq unattended-upgrades ufw nginx certbot python3-certbot-nginx git curl ca-certificates gnupg fail2ban
dpkg-reconfigure -f noninteractive unattended-upgrades
ufw allow OpenSSH && ufw allow 'Nginx Full' && ufw --force enable
# SSH: 키 접속만 · root 금지 · ubuntu 만(12/7 보안 점검). 설정 검사(sshd -t)가 통과할 때만 다시 읽음 — 지금 접속은 끊기지 않음
cat > /etc/ssh/sshd_config.d/10-postwing-hardening.conf <<'SSHCONF'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitEmptyPasswords no
X11Forwarding no
AllowAgentForwarding no
MaxAuthTries 3
LoginGraceTime 30
AllowUsers ubuntu
SSHCONF
sshd -t && systemctl reload ssh
# SSH 무차별 대입 차단(10분 안 5번 실패 → 1시간)
cat > /etc/fail2ban/jail.d/postwing.local <<'F2B'
[DEFAULT]
ignoreip = 127.0.0.1/8 ::1
bantime = 1h
findtime = 10m
maxretry = 5
[sshd]
enabled = true
backend = systemd
F2B
systemctl enable --now fail2ban && systemctl restart fail2ban
# 기록(journald) 상한 1GB · 90일
mkdir -p /etc/systemd/journald.conf.d && printf '[Journal]\nSystemMaxUse=1G\nMaxRetentionSec=90day\n' > /etc/systemd/journald.conf.d/postwing.conf && systemctl restart systemd-journald

echo "== 2. 스왑 2GB (메모리가 잠깐 모자랄 때 서버가 죽지 않게)"
if [ ! -f /swapfile ]; then fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile && echo '/swapfile none swap sw 0 0' >> /etc/fstab; fi

echo "== 3. Node 24"
if ! node -v 2>/dev/null | grep -q '^v24'; then curl -fsSL https://deb.nodesource.com/setup_24.x | bash - && apt-get install -yq nodejs; fi

echo "== 4. MySQL 8.4 (도커 · 127.0.0.1 에서만)"
if ! command -v docker >/dev/null; then curl -fsSL https://get.docker.com | sh; fi
mkdir -p /etc/postwing && chmod 700 /etc/postwing
rnd() { node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"; }
pw()  { node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"; }
if [ ! -f "$ENVF" ]; then
  umask 077
  cat > "$ENVF" <<EOF
PORT=8788
TRUST_PROXY=1
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=postwing
DB_PASSWORD=$(pw)
DB_ROOT_PASSWORD=$(pw)
DB_NAME=postwing
DB_POOL=10
PW_ENC_KEY=$(rnd)
PW_HMAC_KEY=$(rnd)
PW_SESSION_KEY=$(rnd)
COOKIE_SECURE=1
COOKIE_DOMAIN=.postwing.co.kr
CORS_ORIGINS=https://postwing.co.kr,https://www.postwing.co.kr
CORS_LOCALHOST=0
SITE_URL=https://postwing.co.kr
FILES_DIR=/srv/postwing-files
EOF
fi
set -a; . "$ENVF"; set +a
mkdir -p /srv/mysql /srv/postwing-files /srv/backup
if ! docker ps -a --format '{{.Names}}' | grep -qx pw-mysql; then
  docker run -d --name pw-mysql --restart unless-stopped -p 127.0.0.1:3306:3306 -v /srv/mysql:/var/lib/mysql \
    -e MYSQL_ROOT_PASSWORD="$DB_ROOT_PASSWORD" -e MYSQL_DATABASE="$DB_NAME" -e MYSQL_USER="$DB_USER" -e MYSQL_PASSWORD="$DB_PASSWORD" \
    -e TZ=Asia/Seoul mysql:8.4 --character-set-server=utf8mb4 --collation-server=utf8mb4_0900_ai_ci --innodb-buffer-pool-size=384M
fi
echo -n "MySQL 기다림"; for i in $(seq 1 60); do docker exec pw-mysql mysqladmin ping -uroot -p"$DB_ROOT_PASSWORD" --silent 2>/dev/null && break; echo -n .; sleep 2; done; echo
# 서버 공개키를 파일로 받아 둠(TLS 없이 caching_sha2 로그인 — 키를 네트워크로 받지 않게)
for i in $(seq 1 60); do [ -s /srv/mysql/public_key.pem ] && break; sleep 2; done
install -m 644 /srv/mysql/public_key.pem /etc/postwing-mysql-pub.pem
grep -q '^DB_PUBKEY_FILE=' "$ENVF" || echo 'DB_PUBKEY_FILE=/etc/postwing-mysql-pub.pem' >> "$ENVF"
set -a; . "$ENVF"; set +a

echo "== 5. 프로그램 받기 · 표 만들기"
id postwing >/dev/null 2>&1 || useradd --system --home "$APP" --shell /usr/sbin/nologin postwing
if [ -d "$APP/.git" ]; then git -c safe.directory="$APP" -C "$APP" pull -q; else git clone -q --depth 1 "$REPO" "$APP"; fi
cd "$APP/server/api" && npm ci --omit=dev --ignore-scripts -q   # 받은 꾸러미의 설치 스크립트를 root 로 돌리지 않음
# 도커 MySQL 은 처음 켤 때 임시로 한 번 떴다가 다시 시작함 → 표 만들기가 될 때까지 다시 시도
for i in $(seq 1 30); do node scripts/migrate.js && break; echo "MySQL 준비 중 — 다시 시도 $i"; sleep 4; done
chown -R postwing:postwing "$APP" /srv/postwing-files

echo "== 6. API 서비스(서버가 켜지면 자동 시작 · 죽으면 다시 시작)"
cat > /etc/systemd/system/postwing-api.service <<EOF
[Unit]
Description=Postwing API
After=network-online.target docker.service
[Service]
User=postwing
WorkingDirectory=$APP/server/api
EnvironmentFile=$ENVF
ExecStart=/usr/bin/node src/server.js
Restart=always
RestartSec=3
NoNewPrivileges=true
ProtectSystem=full
[Install]
WantedBy=multi-user.target
EOF
# 가두기(12/7 보안 점검): 사진 폴더만 쓰기, 나머지는 읽기만 · 권한 올리기·커널 설정 막음 · 새 파일은 본인만 읽음
mkdir -p /etc/systemd/system/postwing-api.service.d
cat > /etc/systemd/system/postwing-api.service.d/hardening.conf <<'UNIT'
[Service]
UMask=0077
PrivateTmp=true
PrivateDevices=true
ProtectHome=true
ProtectSystem=strict
ReadWritePaths=/srv/postwing-files
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectKernelLogs=true
ProtectControlGroups=true
ProtectClock=true
ProtectHostname=true
RestrictSUIDSGID=true
RestrictRealtime=true
RestrictNamespaces=true
LockPersonality=true
CapabilityBoundingSet=
AmbientCapabilities=
SystemCallArchitectures=native
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
UNIT
# 최신 코드로 갱신하는 명령(sudo pw-update)
cat > /usr/local/bin/pw-update <<'UPD'
#!/bin/bash
# 운영 서버를 깃 main 최신으로: 받기 → 표 만들기(새 sql 만) → API 다시 시작 → 상태 확인
set -e
cd /srv/postwing && git -c safe.directory=/srv/postwing pull -q
cd server/api && npm ci --omit=dev --ignore-scripts -q >/dev/null 2>&1
set -a; . /etc/postwing/api.env; set +a; node scripts/migrate.js
chown -R postwing:postwing /srv/postwing
systemctl restart postwing-api; sleep 2; curl -fsS http://127.0.0.1:8788/api/health; echo; git -c safe.directory=/srv/postwing -C /srv/postwing log --oneline -1
UPD
chmod 755 /usr/local/bin/pw-update
systemctl daemon-reload && systemctl enable --now postwing-api && systemctl restart postwing-api

echo "== 7. nginx (https 는 DNS 가 이 서버를 가리킨 뒤 certbot)"
# 12/7 보안 점검: 버전 숨김 · IP 별 횟수 제한(로그인·가입·중복확인 분당 30번, 나머지 초당 20번) · 다른 이름으로 온 요청 끊기 · 본문 10MB · 느린 요청 끊기
# X-Forwarded-For 는 실제 접속 IP 하나로 덮어씀(손님이 보낸 값을 이어 붙이지 않음 — API 의 실패 제한이 진짜 IP 를 씀)
cat > /etc/nginx/conf.d/postwing-security.conf <<'NGSEC'
server_tokens off;
limit_req_zone $binary_remote_addr zone=pw_auth:10m rate=30r/m;
limit_req_zone $binary_remote_addr zone=pw_api:10m rate=20r/s;
limit_conn_zone $binary_remote_addr zone=pw_conn:10m;
limit_req_status 429;
limit_conn_status 429;
NGSEC
# 12/7: API 가 다시 켜지는 1~2초(502)·횟수 제한(429)도 화면이 읽을 수 있는 JSON + CORS 로
cat > /etc/nginx/conf.d/postwing-cors-map.conf <<'NGMAP'
map $http_origin $pw_cors { ~^https://(www\.)?postwing\.co\.kr$ $http_origin; default ""; }
NGMAP
cat > /etc/nginx/snippets/pw-errors.conf <<'NGERR'
error_page 502 503 504 = @pw_down;
error_page 429 = @pw_slow;
location @pw_down { default_type application/json; add_header Access-Control-Allow-Origin $pw_cors always; add_header Access-Control-Allow-Credentials true always; add_header Vary Origin always; add_header Retry-After 2 always; return 503 "{\"ok\":false,\"why\":\"서버를 다시 켜는 중입니다. 잠시 뒤 다시 시도해 주십시오\"}"; }
location @pw_slow { default_type application/json; add_header Access-Control-Allow-Origin $pw_cors always; add_header Access-Control-Allow-Credentials true always; add_header Vary Origin always; add_header Retry-After 5 always; return 429 "{\"ok\":false,\"why\":\"요청이 너무 잦습니다. 잠시 뒤 다시 시도해 주십시오\"}"; }
NGERR
HOSTRE="^${DOMAIN//./\\.}\$"
cat > /etc/nginx/sites-available/postwing-api <<EOF
server {
  listen 80; server_name $DOMAIN;
  if (\$host !~* $HOSTRE) { return 444; }
  client_max_body_size 10m;
  client_body_timeout 20s; client_header_timeout 20s; send_timeout 60s; keepalive_timeout 30s;
  limit_conn pw_conn 60;
  include snippets/pw-errors.conf;
  proxy_http_version 1.1;
  proxy_set_header Host \$host;
  proxy_set_header X-Forwarded-For \$remote_addr;
  proxy_set_header X-Forwarded-Proto \$scheme;
  proxy_set_header X-Real-IP "";
  proxy_connect_timeout 5s; proxy_read_timeout 60s; proxy_send_timeout 60s;
  location ~ ^/api/(auth/|admin/login|members/register|members/check) { limit_req zone=pw_auth burst=20 nodelay; proxy_pass http://127.0.0.1:8788; }
  location / { limit_req zone=pw_api burst=200 nodelay; proxy_pass http://127.0.0.1:8788; }
}
EOF
ln -sf /etc/nginx/sites-available/postwing-api /etc/nginx/sites-enabled/postwing-api
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
if getent hosts "$DOMAIN" | grep -q "$(curl -fsS https://checkip.amazonaws.com)"; then
  certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect
else echo "!! $DOMAIN 이 아직 이 서버를 가리키지 않아 https 는 나중에: sudo certbot --nginx -d $DOMAIN"; fi

echo "== 8. 매일 03:30 DB 백업(14일 보관)"
# 12/7 보안 점검: 비밀번호를 명령줄에 싣지 않음(컨테이너 안 환경변수 → MYSQL_PWD) · 백업 파일은 root 만(600) · 압축이 온전할 때만 바꿔 넣음
chmod 700 /srv/backup
cat > /usr/local/bin/pw-backup <<'BAK'
#!/bin/bash
set -euo pipefail
umask 077
f=/srv/backup/pw_$(date +%Y%m%d).sql.gz
docker exec pw-mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -uroot --single-transaction --routines --triggers --events --no-tablespaces "$MYSQL_DATABASE"' | gzip > "$f.tmp"
gzip -t "$f.tmp" && mv -f "$f.tmp" "$f"
find /srv/backup -name "pw_*.sql.gz" -mtime +14 -delete
echo "백업 $(du -h "$f" | cut -f1) $f"
BAK
chmod 750 /usr/local/bin/pw-backup
echo '30 3 * * * root /usr/local/bin/pw-backup >/dev/null' > /etc/cron.d/postwing-backup

echo "== 확인"
sleep 2; curl -fsS http://127.0.0.1:8788/api/health && echo && echo "세팅 끝. 관리자 계정: sudo bash -c 'set -a; . $ENVF; cd $APP/server/api && node scripts/create-admin.js'"
