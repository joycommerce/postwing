"""운영 DB 백업을 서버 밖(이 PC)에도 한 벌 둔다 — 서버가 해킹·고장 나도 되살릴 수 있게(12/21 대표 지시: 해킹 대비).
서버 /root/pw_backup/daily 의 가장 새 파일을 tools/out/backup/ 으로 내려받고 30개만 남긴다(폴더는 깃에 안 올라감).
회원 개인정보·주문 본문은 DB 안에서 이미 암호화된 값 그대로다. 예약 작업 「PostwingBackupPull」이 하루 한 번 부른다.
실행: python tools/watch/pw_backup_pull.py   (끝 줄: PULL_OK 파일 크기 / PULL_FAIL 까닭)"""
import gzip, json, os, subprocess, sys

HOST = 'ubuntu@api.postwing.co.kr'
KEY = os.path.expanduser('~/.ssh/postwing_lightsail')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'out', 'backup')
KEEP = 30
SSH = ['ssh', '-i', KEY, '-o', 'ConnectTimeout=20', '-o', 'BatchMode=yes', HOST]


def main():
    os.makedirs(OUT, exist_ok=True)
    r = subprocess.run(SSH + ['sudo ls /root/pw_backup/daily'], capture_output=True, timeout=60)
    names = sorted(n for n in r.stdout.decode().split() if n.startswith('pw_') and n.endswith('.json.gz'))
    if r.returncode or not names:
        print('PULL_FAIL 서버 백업 목록을 못 읽음: ' + r.stderr.decode(errors='replace').strip()[:200]); return 1
    name = names[-1]; dst = os.path.join(OUT, name)
    if not os.path.exists(dst):
        r = subprocess.run(SSH + ['sudo cat /root/pw_backup/daily/' + name], capture_output=True, timeout=300)
        if r.returncode or not r.stdout:
            print('PULL_FAIL 내려받기 실패 ' + name); return 1
        try:
            tables = json.loads(gzip.decompress(r.stdout))   # 깨진 파일을 사본이라고 두지 않음
        except Exception as e:
            print('PULL_FAIL 파일이 열리지 않음 ' + name + ' ' + str(e)[:100]); return 1
        if 'members' not in tables:
            print('PULL_FAIL 회원 표가 없음 ' + name); return 1
        with open(dst + '.part', 'wb') as f: f.write(r.stdout)
        os.replace(dst + '.part', dst)
    have = sorted(n for n in os.listdir(OUT) if n.startswith('pw_') and n.endswith('.json.gz'))
    for n in have[:-KEEP]: os.remove(os.path.join(OUT, n))
    print('PULL_OK %s %d bytes · PC 사본 %d개' % (name, os.path.getsize(dst), min(len(have), KEEP))); return 0


if __name__ == '__main__':
    sys.exit(main())
