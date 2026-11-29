#!/usr/bin/env bash
# 올리기: main 에 커밋된 web/(홈페이지) + admin/(관리자 목업) + shared/(공용 자료) 를 gh-pages 갈래로 내보내 postwing.co.kr 에 반영 (1~2분 뒤 새로고침)
#   postwing.co.kr/        ← web/
#   postwing.co.kr/admin/  ← admin/   (작업자 모바일은 /admin/m/)
#   postwing.co.kr/shared/ ← shared/
# 커밋된 것만 나감(작업 중인 파일은 안 나감).
set -e
cd "$(dirname "$0")"
git push origin main
url="$(git remote get-url origin)"
tmp="$(mktemp -d)"
git archive HEAD web admin shared | tar -x -C "$tmp"
mkdir "$tmp/out"
cp -r "$tmp/web/." "$tmp/out/"
cp -r "$tmp/admin" "$tmp/out/admin"
cp -r "$tmp/shared" "$tmp/out/shared"
touch "$tmp/out/.nojekyll"
cd "$tmp/out"
git init -q -b gh-pages
git add -A
git -c user.name="joycommerce" -c user.email="joycommerce@users.noreply.github.com" commit -q -m "배포 $(date '+%Y-%m-%d %H:%M')"
git push -q --force "$url" gh-pages:gh-pages
cd / && rm -rf "$tmp"
echo "올림: https://postwing.co.kr/  ·  https://postwing.co.kr/admin/"
