#!/usr/bin/env bash
# 고객 화면(web/)만 올리기: 지금 올라가 있는 admin/·shared/ 는 그대로 두고 main 에 커밋된 web/ 만 바꿈.
set -e
cd "$(dirname "$0")/.."
# 노출 금지어 검사(12/24 대표 지시): 금지 낱말이 하나라도 있으면 올리지 않는다
PYTHONIOENCODING=utf-8 python -X utf8 tools/qa/leak_check.py || { [ $? -eq 2 ] || { echo "올리지 않음: 금지 낱말이 있습니다"; exit 1; }; }
git push -q origin main
url="$(git remote get-url origin)"; tmp="$(mktemp -d)"
git clone -q --depth 1 -b gh-pages "$url" "$tmp/site"
git archive HEAD web | tar -x -C "$tmp"
cd "$tmp/site"
find . -maxdepth 1 -type f ! -name CNAME ! -name .nojekyll -delete
rm -rf js img
cp -r "$tmp/web/." .
git add -A
git -c user.name="postwing" -c user.email="postwing@users.noreply.github.com" commit -q -m "고객 화면 배포 $(date '+%Y-%m-%d %H:%M')" || echo "바뀐 것 없음"
git push -q origin gh-pages
cd / && rm -rf "$tmp"
echo "올림(고객 화면만): https://postwing.co.kr/"
