#!/usr/bin/env python3
"""Stop hook: run the fast checks when code changed since they last passed.

First failure: Claude is sent back with the output. Still failing after that: only the user is told,
so a failure Claude did not cause cannot trap the session. Setup problems never block.
"""
import hashlib
import json
import subprocess
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
NAME = "rs-indicator-fe"
PATHS = ["src", "tests", "scripts", "index.html", "vite.config.ts", "package.json", "tsconfig*.json", ".oxlintrc.json"]
NEEDS = "node_modules/.bin/tsc"  # checks cannot run without it
CHECKS = [
    ["npm", "run", "--silent", "lint"],
    ["node_modules/.bin/tsc", "-b"],
    ["npm", "test", "--silent"],
]
TIMEOUT = 100


def git(*args):
    return subprocess.run(["git", *args], cwd=REPO, capture_output=True, check=True).stdout


def fingerprint():
    """Hash of the checked files as they are on disk, so committing alone changes nothing."""
    names = git("ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", *PATHS)
    digest = hashlib.sha256()
    for name in sorted(set(names.split(b"\0")) - {b""}):
        path = REPO / name.decode()
        digest.update(name + b"\0")
        digest.update(path.read_bytes() if path.is_file() else b"-")
    return digest.hexdigest()


def tell_user(text):
    print(json.dumps({"systemMessage": f"[{NAME} 자동 검사] {text}"}, ensure_ascii=False))


def main():
    try:
        retried = bool(json.load(sys.stdin).get("stop_hook_active"))
    except ValueError:
        retried = False
    stamp = Path(git("rev-parse", "--absolute-git-dir").decode().strip()) / "quick-check-passed"
    current = fingerprint()
    if stamp.exists() and stamp.read_text() == current:
        return 0
    if not (REPO / NEEDS).exists():
        tell_user(f"{NEEDS} 가 없어 건너뛰었습니다.")
        return 0
    for command in CHECKS:
        try:
            r = subprocess.run(command, cwd=REPO, text=True, stdout=subprocess.PIPE,
                               stderr=subprocess.STDOUT, timeout=TIMEOUT)
        except subprocess.TimeoutExpired:
            tell_user(f"{TIMEOUT}초 안에 끝나지 않아 멈췄습니다: {' '.join(command)}")
            return 0
        if r.returncode:
            if retried:
                tell_user("아직 실패합니다: " + " ".join(command))
                return 0
            print(f"[{NAME}] quick check failed: {' '.join(command)}\n{r.stdout[-4000:]}\n"
                  "If your change caused this, fix it. If not, do not touch it: tell the user what fails and stop.",
                  file=sys.stderr)
            return 2
    stamp.write_text(current)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:  # a broken check must not block work
        tell_user(f"검사를 실행하지 못했습니다: {e}")
        sys.exit(0)
