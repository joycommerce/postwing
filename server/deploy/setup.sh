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
apt-get install -yq unattended-upgrades ufw nginx certbot python3-certbot-nginx git curl ca-certificates gnupg
dpkg-reconfigure -f noninteractive unattended-upgrades
ufw allow OpenSSH && ufw allow 'Nginx Full' && ufw --force enable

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
cd "$APP/server/api" && npm ci --omit=dev -q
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
systemctl daemon-reload && systemctl enable --now postwing-api && systemctl restart postwing-api

echo "== 7. nginx (https 는 DNS 가 이 서버를 가리킨 뒤 certbot)"
cat > /etc/nginx/sites-available/postwing-api <<EOF
server {
  listen 80; server_name $DOMAIN;
  client_max_body_size 20m;
  location / { proxy_pass http://127.0.0.1:8788; proxy_set_header Host \$host; proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto \$scheme; }
}
EOF
ln -sf /etc/nginx/sites-available/postwing-api /etc/nginx/sites-enabled/postwing-api
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
if getent hosts "$DOMAIN" | grep -q "$(curl -fsS https://checkip.amazonaws.com)"; then
  certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect
else echo "!! $DOMAIN 이 아직 이 서버를 가리키지 않아 https 는 나중에: sudo certbot --nginx -d $DOMAIN"; fi

echo "== 8. 매일 03:30 DB 백업(14일 보관)"
cat > /etc/cron.d/postwing-backup <<'EOF'
30 3 * * * root . /etc/postwing/api.env && docker exec pw-mysql mysqldump -uroot -p"$DB_ROOT_PASSWORD" --single-transaction --routines "$DB_NAME" | gzip > /srv/backup/pw_$(date +\%Y\%m\%d).sql.gz && find /srv/backup -name 'pw_*.sql.gz' -mtime +14 -delete
EOF

echo "== 확인"
sleep 2; curl -fsS http://127.0.0.1:8788/api/health && echo && echo "세팅 끝. 관리자 계정: sudo bash -c 'set -a; . $ENVF; cd $APP/server/api && node scripts/create-admin.js'"
