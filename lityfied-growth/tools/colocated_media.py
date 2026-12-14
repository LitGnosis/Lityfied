"""Provider-free media smoke child; never claims production media jobs."""
import argparse
import json
import os
import signal
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from threading import Event

AUTH = "reviewed-and-authorized"
FFMPEG = "/usr/bin/ffmpeg"
FFPROBE = "/usr/bin/ffprobe"
INTERVAL_SECONDS = 300
TOOL_TIMEOUT_SECONDS = 4
LOCAL_PROTOCOLS = "file,pipe"
TOOL_ENV = {"PATH": "/usr/bin:/bin", "LANG": "C", "LC_ALL": "C"}


def require_authorization(env):
    if env.get("LITYFIED_COLOCATED_WORKERS") != AUTH:
        raise ValueError("co-location not authorized")
    if env.get("LITYFIED_MEDIA_PROVIDER_FENCE") != "true":
        raise ValueError("provider fence not set")
    if env.get("LITYFIED_COLOCATED_MEDIA_MODE") != "synthetic-local-only":
        raise ValueError("media lane not restricted to local synthetic jobs")


def command(argv):
    return subprocess.run(
        argv, check=True, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
        stderr=subprocess.PIPE, env=TOOL_ENV, timeout=TOOL_TIMEOUT_SECONDS,
    ).stdout


def smoke(workdir):
    # Fixed generated assets and private temporary output; no tenant input, paths,
    # credentials, SDKs, endpoints, external uploads or notification handlers.
    target = str(Path(workdir) / "local-media-check.mp4")
    command([
        FFMPEG, "-nostdin", "-v", "error",
        "-filter_threads", "1", "-filter_complex_threads", "1",
        "-protocol_whitelist", LOCAL_PROTOCOLS,
        "-f", "lavfi", "-i", "color=c=0x572e82:s=160x90:r=24:d=1",
        "-protocol_whitelist", LOCAL_PROTOCOLS,
        "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000:duration=1",
        "-c:v", "libx264", "-threads:v", "1", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-ac", "2", "-movflags", "+faststart", target,
    ])
    result = json.loads(command([
        FFPROBE, "-v", "error", "-protocol_whitelist", LOCAL_PROTOCOLS,
        "-show_streams", "-show_format", "-of", "json", target,
    ]))
    streams = result["streams"]
    expected_video = any((s.get("codec_name"), s.get("width"), s.get("height"))
                         == ("h264", 160, 90) for s in streams)
    expected_audio = any((s.get("codec_name"), s.get("channels")) == ("aac", 2)
                         for s in streams)
    duration = float(result["format"]["duration"])
    if not expected_video or not expected_audio or not 0.95 <= duration <= 1.10:
        raise ValueError("unexpected local media output")
    command([
        FFMPEG, "-nostdin", "-v", "error", "-xerror", "-threads", "1",
        "-protocol_whitelist", LOCAL_PROTOCOLS,
        "-i", target, "-map", "0:v:0", "-map", "0:a:0", "-f", "null", "-",
    ])
    return {"codecs": ["h264", "aac"], "duration_seconds": duration,
            "resolution": [160, 90], "audio_channels": 2}


def serve(*, once, stop, perform=smoke, emit=print):
    sequence = 0
    while not stop.is_set():
        with tempfile.TemporaryDirectory(prefix="lityfied-local-media-") as workdir:
            result = perform(workdir)
        sequence += 1
        emit(json.dumps({"event": "local_media_job_completed",
                         "sequence": sequence, "unix_time": int(time.time()), **result}),
             flush=True)
        # TERM received during processing drains the bounded job; TERM while
        # idle wakes the event immediately. No further work can start on drain.
        if once or stop.wait(INTERVAL_SECONDS):
            break
    return 0


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--once", action="store_true")
    args = parser.parse_args(argv)
    stop = Event()
    old = {}
    def request_stop(*_):
        stop.set()
    try:
        require_authorization(os.environ)
        for sig in (signal.SIGTERM, signal.SIGINT):
            old[sig] = signal.signal(sig, request_stop)
        from tools.colocated_workers import report_progress
        def emit(line, **kwargs):
            report_progress('completed')
            print(line, **kwargs)
        return serve(once=args.once, stop=stop, emit=emit)
    except Exception:
        print("FAIL CLOSED: local media verification failed", file=sys.stderr, flush=True)
        return 1
    finally:
        for sig, handler in old.items():
            signal.signal(sig, handler)


if __name__ == "__main__":
    sys.exit(main())
