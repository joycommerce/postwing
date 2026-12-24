#!/usr/bin/env bash
# 관리자(admin/)와 공용 자료(shared/)만 gh-pages 에 올린다. web/ 은 건드리지 않는다(홈페이지는 tools/deploy_web.sh).
# 작업 폴더의 지금 파일을 그대로 올린다(커밋 여부와 무관). 쓰는 법: bash tools/deploy_admin.sh "올리는 까닭"
set -e
cd "$(dirname "$0")/.."
# 노출 금지어 검사(12/24 대표 지시): 금지 낱말이 하나라도 있으면 올리지 않는다
PYTHONIOENCODING=utf-8 python -X utf8 tools/qa/leak_check.py || { [ $? -eq 2 ] || { echo "올리지 않음: 금지 낱말이 있습니다"; exit 1; }; }
ROOT="$(pwd)"
MSG="${1:-관리자 올림}"
for f in admin/core.js admin/js/*.js admin/m/m.js shared/*.js; do node --check "$f"; done
D="${TEMP:-/tmp}/pw_ghp_$(date +%m%d%H%M%S)"
git clone -q --depth 1 --branch gh-pages "$(git remote get-url origin)" "$D"
mkdir -p "$D/admin/js" "$D/admin/css" "$D/admin/m" "$D/shared"
cp "$ROOT"/admin/index.html "$ROOT"/admin/core.js "$ROOT"/admin/admin.css "$ROOT"/admin/favicon.svg "$D/admin/"
cp "$ROOT"/admin/js/*.js "$D/admin/js/"
cp "$ROOT"/admin/css/*.css "$D/admin/css/"
cp "$ROOT"/admin/m/* "$D/admin/m/"
cp "$ROOT"/shared/*.js "$D/shared/"
# 브라우저가 옛 파일을 기억하지 않게 주소에 시각을 붙임
V="$(date +%m%d%H%M)"
sed -i -E "s#(src|href)=\"((\.\./shared/|\.\./\.\./shared/|js/|core|admin|m\.)[^\"?]*\.(js|css))(\?v=[^\"]*)?\"#\1=\"\2?v=$V\"#g" "$D/admin/index.html" "$D/admin/m/index.html"
# 확장 파일(store.*.js)과 화면 전용 꾸밈도 새 판을 받게
sed -i -E "s#(document\.write\('<script src=\"' \+ base \+ 'store\.' \+ n \+ '\.js)#\1?v=$V#" "$D/shared/store.js"
sed -i -E "s#l\.href = 'css/' \+ name \+ '\.css'#l.href = 'css/' + name + '.css?v=$V'#" "$D/admin/core.js"
# 고객 신청서가 새 센터 자료 꼴(객체)을 읽게 — 홈페이지 쪽이 고쳐 올리면 이 줄은 아무 일도 하지 않음
if [ -f "$D/js/orderform.js" ]; then
  sed -i "s#sel(S.coupangCenters || \[\], '물류센터 선택')#sel((S.coupangCenters || []).filter(function (c) { return c.use !== false; }).map(function (c) { return c.name || c; }), '물류센터 선택')#" "$D/js/orderform.js"
fi
cd "$D"
git add -A
if git diff --cached --quiet; then echo "바뀐 것 없음"; exit 0; fi
git -c user.name="postwing" -c user.email="postwing@users.noreply.github.com" commit -q -m "$MSG"
git push -q origin gh-pages
echo "올림 v=$V: https://postwing.co.kr/admin/"
