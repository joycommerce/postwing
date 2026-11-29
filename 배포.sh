#!/usr/bin/env bash
# 홈페이지 올리기: web/ 폴더를 gh-pages 갈래로 내보내 postwing.co.kr 에 반영 (1~2분 뒤 새로고침)
set -e
cd "$(dirname "$0")"
git push origin main
git push origin "$(git subtree split --prefix web main)":refs/heads/gh-pages --force
