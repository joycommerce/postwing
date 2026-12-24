"""노출 금지어 검사: 올리기 전에 깃에 든 모든 글 파일(과 --live 면 실제 사이트 화면)에 금지 낱말이 없는지 본다.
낱말 목록은 공개 창고에 올리지 않는 기획/노출금지어.txt 에 둔다. 실행: python -X utf8 tools/qa/leak_check.py [--live]
끝 값 0 = 없음, 1 = 나옴(올리지 않음), 2 = 목록 파일 없음."""
import io, os, subprocess, sys, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LIST = os.path.join(ROOT, '기획', '노출금지어.txt')


def load():
    words, allow = [], []
    for ln in io.open(LIST, encoding='utf-8'):
        ln = ln.strip()
        if not ln or ln.startswith('#'):
            continue
        if ln.startswith('allow:'):
            f, _, t = ln[6:].strip().partition('|'); allow.append((f.strip(), t.strip().lower()))
        else:
            words.append(ln.lower())
    return words, allow


def scan(name, text, words, allow):
    hits = []
    for i, line in enumerate(text.splitlines(), 1):
        low = line.lower()
        for f, t in allow:
            if f == name:
                low = low.replace(t, '')
        for w in words:
            if w in low:
                hits.append('%s:%d  [%s]  %s' % (name, i, w, line.strip()[:120]))
    return hits


def main():
    if not os.path.exists(LIST):
        print('LEAK_SKIP 금지어 목록(기획/노출금지어.txt)이 이 PC 에 없음'); return 2
    words, allow = load(); hits = []
    files = subprocess.run(['git', '-c', 'core.quotepath=false', 'ls-files'], cwd=ROOT, capture_output=True, text=True, encoding='utf-8').stdout.splitlines()
    for f in files:
        try:
            raw = open(os.path.join(ROOT, f), 'rb').read()
        except OSError:
            continue
        if b'\0' in raw[:4000]:
            hits += scan(f, f, words, allow) and ['%s (파일 이름)' % f] or []
            continue
        hits += scan(f, f + '\n' + raw.decode('utf-8', 'replace'), words, allow)
    if '--live' in sys.argv:
        pages = [f[4:] for f in files if f.startswith('web/') and f.endswith(('.html', '.js', '.css', '.xml', '.txt'))]
        pages += [f for f in files if f.startswith(('admin/', 'shared/')) and f.endswith(('.html', '.js', '.css', '.json'))]   # 관리자·공용 파일도 누구나 받을 수 있음
        for pth in pages:
            for base in ('https://postwing.co.kr/',):
                try:
                    t = urllib.request.urlopen(urllib.request.Request(base + pth + '?lk=1', headers={'User-Agent': 'Mozilla/5.0'}), timeout=20).read().decode('utf-8', 'replace')
                except Exception as e:
                    if '404' in str(e):
                        continue   # 사이트에 올리지 않는 파일
                    hits.append('LIVE %s 못 읽음 %s' % (pth, str(e)[:60])); continue
                hits += scan('LIVE ' + pth, t, words, allow)
    if hits:
        print('LEAK_FOUND %d' % len(hits)); print('\n'.join(hits)); return 1
    print('LEAK_OK 파일 %d개%s · 금지 낱말 %d개 없음' % (len(files), ' + 실제 사이트' if '--live' in sys.argv else '', len(words))); return 0


if __name__ == '__main__':
    sys.exit(main())
