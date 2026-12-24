"""포스트윙 운영 서버 지킴이 (이 PC 작업 스케줄러가 부름).
  python pw_watch.py health  — 5분마다: 서버(api)·홈페이지가 살아 있는지. 2번 연속(약 10분) 실패면 카톡 「포스트윙 AI보고」 방에 한 번 알림(같은 고장에 한 번만)
  python pw_watch.py pull    — 하루 한 번: 서버의 가장 새 DB 백업(gz)을 이 PC 로 내려받아 30개 보관(서버가 해킹·고장 나도 한 벌이 서버 밖에 남음)
비밀값은 쓰지 않음(접속은 ~/.ssh/postwing_lightsail 키)."""
import datetime as dt
import json
import os
import subprocess
import sys
import urllib.request
from pathlib import Path

HOME = Path.home()
STATE = HOME / "포스트윙_백업" / "watch_state.json"
BACKUP = HOME / "포스트윙_백업" / "db"
KEY = HOME / ".ssh" / "postwing_lightsail"
HOST = "ubuntu@api.postwing.co.kr"
KAKAO = Path(os.environ.get("PW_KAKAO_DIR") or (HOME / "포스트윙_백업" / "kakao_dir.txt").read_text(encoding="utf-8").strip())   # 알림 보내는 프로그램 폴더: 공개 창고에 적지 않고 PC 의 설정 파일에서 읽음
ROOM = "포스트윙 AI보고"


def now() -> str:
    return f"{dt.datetime.now():%Y-%m-%d %H:%M}"


def load() -> dict:
    try:
        return json.loads(STATE.read_text(encoding="utf-8"))
    except Exception:
        return {}


def save(s: dict) -> None:
    STATE.parent.mkdir(parents=True, exist_ok=True)
    STATE.write_text(json.dumps(s, ensure_ascii=False, indent=1), encoding="utf-8")


def kakao(text: str, key: str) -> bool:
    sys.path.insert(0, str(KAKAO))
    import kk_postq  # noqa: E402
    return kk_postq.add(ROOM, text, "postwing_alert", key)


def ok(url: str) -> bool:
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "pw-watch"}), timeout=20) as r:
            return 200 <= r.status < 400
    except Exception:
        return False


def health() -> None:
    s = load()
    bad = [n for n, u in (("서버(api)", "https://api.postwing.co.kr/api/health"), ("홈페이지", "https://postwing.co.kr/")) if not ok(u)]
    if not bad:
        s.update(fails=0, down_sent="", last_ok=now())
    else:
        s["fails"] = int(s.get("fails", 0)) + 1
        if s["fails"] >= 2 and not s.get("down_sent"):
            kakao(f"[포스트윙 서버 멈춤] {', '.join(bad)} 응답 없음 — {now()} 기준 약 10분째\n제가 원인을 보고 다시 살리겠습니다.", "pwdown|" + now())
            s["down_sent"] = now()
    save(s)


def pull() -> None:
    BACKUP.mkdir(parents=True, exist_ok=True)
    cmd = ["ssh", "-i", str(KEY), "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=accept-new", HOST,
           "sudo sh -c 'f=$(ls -1 /root/pw_backup/daily/pw_*.json.gz | tail -1); echo $(basename $f); cat $f' "]
    r = subprocess.run(cmd, capture_output=True, timeout=300)
    head, _, body = r.stdout.partition(b"\n")
    name = head.decode(errors="replace").strip()
    s = load()
    if r.returncode or not name.startswith("pw_") or len(body) < 1000:
        kakao(f"[포스트윙 백업 못 받음] {now()} 서버 백업을 이 PC 로 내려받지 못했습니다. 제가 확인하겠습니다.", "pwpull|" + f"{dt.date.today()}")
        s["pull_fail"] = now()
    else:
        (BACKUP / name).write_bytes(body)
        files = sorted(BACKUP.glob("pw_*.json.gz"))
        for f in files[:-30]:
            f.unlink()
        s["last_pull"] = f"{now()} {name} {len(body)}"
    save(s)
    print(s.get("last_pull") or s.get("pull_fail"))


if __name__ == "__main__":
    {"health": health, "pull": pull}[sys.argv[1]]()
