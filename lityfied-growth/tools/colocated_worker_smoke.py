"""One-shot offline co-location smoke: synthetic jobs, never live queue consumers."""
import concurrent.futures
import hashlib
import json
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
import tempfile

MEDIA_JOB = "test-local-video"
AUTOMATION_JOB = "test-local-automation"


def local_env(path):
    # Deliberately do not inherit app, cloud, database, payment or AI credentials.
    return {"PATH": os.defpath, "HOME": path, "TMPDIR": path, "LANG": "C.UTF-8",
            "PYTHONDONTWRITEBYTECODE": "1", "PYTHONUNBUFFERED": "1"}


def media_fixture(directory):
    path = Path(directory) / "fixture.mp4"
    common = ["ffmpeg", "-nostdin", "-v", "error", "-xerror"]
    subprocess.run(common + ["-f", "lavfi", "-i", "color=c=black:s=160x90:r=12",
                   "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000",
                   "-t", "1", "-c:v", "libx264", "-threads", "1", "-pix_fmt", "yuv420p",
                   "-c:a", "aac", str(path)], check=True, timeout=15)
    info = json.loads(subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)],
        timeout=10))
    tracks = {x["codec_type"]: x for x in info["streams"]}
    v = tracks["video"]
    if (v["codec_name"], v["width"], v["height"], tracks["audio"]["codec_name"]) != ("h264", 160, 90, "aac"):
        raise RuntimeError("unexpected synthetic output")
    if not 0.9 <= float(info["format"]["duration"]) <= 1.2:
        raise RuntimeError("unexpected synthetic runtime")
    subprocess.run(common + ["-i", str(path), "-f", "null", "-"], check=True, timeout=10)
    return {"fixture": MEDIA_JOB, "status": "verified", "duration": float(info["format"]["duration"])}


def automation_fixture(directory):
    # Run a local job lifecycle and dedupe transaction. Never import app.worker.
    path = Path(directory) / "smoke.sqlite"
    sql = sqlite3.connect(path, timeout=2)
    try:
        with sql:
            sql.execute("CREATE TABLE jobs(id TEXT PRIMARY KEY, state TEXT, result TEXT)")
            sql.execute("INSERT INTO jobs VALUES(?, 'queued', NULL)", (AUTOMATION_JOB,))
            assert sql.execute("UPDATE jobs SET state='running' WHERE id=? AND state='queued'",
                               (AUTOMATION_JOB,)).rowcount == 1
            assert sql.execute("UPDATE jobs SET state='running' WHERE id=? AND state='queued'",
                               (AUTOMATION_JOB,)).rowcount == 0
            checksum = hashlib.sha256(b"lityfied-synthetic-collocated-smoke").hexdigest()
            assert sql.execute("UPDATE jobs SET state='done', result=? WHERE id=? AND state='running'",
                               (checksum, AUTOMATION_JOB)).rowcount == 1
        assert sql.execute("SELECT state,result FROM jobs").fetchall() == [("done", checksum)]
    finally:
        sql.close()
    return {"fixture": AUTOMATION_JOB, "status": "verified", "duplicate_claims": 0}


def launch(name, directory):
    if not shutil.which("ffmpeg", path=os.defpath) or not shutil.which("ffprobe", path=os.defpath):
        raise RuntimeError("missing local ffmpeg/ffprobe")
    p = subprocess.run([sys.executable, "-B", "-m", "tools.colocated_worker_smoke", name, directory],
                       env=local_env(directory), capture_output=True, text=True, timeout=35, check=True)
    result = json.loads(p.stdout)
    if result.get("fixture") != name or result.get("status") != "verified":
        raise RuntimeError("unexpected child result")
    return result


def main():
    if len(sys.argv) == 3 and sys.argv[1] in (MEDIA_JOB, AUTOMATION_JOB):
        f = media_fixture if sys.argv[1] == MEDIA_JOB else automation_fixture
        print(json.dumps(f(sys.argv[2])))
        return 0
    if len(sys.argv) != 1:
        return 2
    with tempfile.TemporaryDirectory(prefix="lityfied-collocated-smoke-") as root:
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            futures = [pool.submit(launch, name, root) for name in (MEDIA_JOB, AUTOMATION_JOB)]
            values = [job.result() for job in futures]
    print(json.dumps({"mode": "offline_synthetic_only", "jobs": values,
                      "production_worker_launched": False, "database_or_provider_contacted": False}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
