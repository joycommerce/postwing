"""web/*.html 이 부르는 css·js 주소에 판 번호(?v=시각)를 붙임. 배포 전에 실행: python tools/bump.py
브라우저가 예전 스타일·스크립트를 기억해 화면이 깨지는 것을 막는다."""
import re, glob, time, os
v = time.strftime('%m%d%H%M'); root = os.path.join(os.path.dirname(__file__), '..', 'web'); n = 0
for f in glob.glob(os.path.join(root, '*.html')):
    s = open(f, encoding='utf-8').read()
    t = re.sub(r'((?:href|src)=")((?:\.\./shared/|js/)?[\w.\-]+\.(?:css|js))(?:\?v=\w+)?(")', lambda m: m.group(1) + m.group(2) + '?v=' + v + m.group(3), s)
    if t != s: open(f, 'w', encoding='utf-8', newline='\n').write(t); n += 1
print('판 번호', v, '·', n, '개 파일')

# 올리기 전 문법 검사: web 의 js 가 하나라도 깨져 있으면 멈춤
import subprocess, sys
bad = [f for f in glob.glob(os.path.join(root, 'js', '*.js')) + [os.path.join(root, 'shell.js'), os.path.join(root, 'main.js')] if subprocess.run(['node', '--check', f], capture_output=True).returncode]
if bad: print('문법 오류:', bad); sys.exit(1)
