#!/bin/bash
# 고친 뒤 다시 돌리기: 모둠 A~E 를 하나씩(서로 부하가 겹치지 않게). 로그는 tools/out/qa/night/rerun_<모둠>.log
cd "$(dirname "$0")/../.."
for g in A B C D E; do
  PYTHONIOENCODING=utf-8 python -X utf8 tools/qa/night_$g.py > tools/out/qa/night/rerun_$g.log 2>&1
  echo "$g 끝: $(grep -a '통과 →' tools/out/qa/night/rerun_$g.log | tail -1)"
  ping -n 70 127.0.0.1 > /dev/null   # 가입 횟수 제한(1분 10번)이 풀리게 쉼
done
