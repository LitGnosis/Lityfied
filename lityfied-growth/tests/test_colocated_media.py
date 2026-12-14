import json
import os
import select
import shutil
import signal
import subprocess
import sys
import unittest
from threading import Event
from unittest.mock import Mock

from tools import colocated_media as m

ENV = {
    "PATH": "/usr/bin:/bin",
    "LITYFIED_COLOCATED_WORKERS": m.AUTH,
    "LITYFIED_COLOCATED_MEDIA_MODE": "synthetic-local-only",
    "LITYFIED_MEDIA_PROVIDER_FENCE": "true",
    "DATABASE_URL": "unused-test-value",
    "FAL_KEY": "unused-test-value",
    "OPENAI_API_KEY": "unused-test-value",
}


class Tests(unittest.TestCase):
    def test_missing_or_unsafe_mode_is_fatal(self):
        for mode in ("", "ordinary-production", "enabled"):
            with self.subTest(mode=mode):
                r = subprocess.run(
                    [sys.executable, "-B", "-m", "tools.colocated_media", "--once"],
                    env=dict(ENV, LITYFIED_COLOCATED_MEDIA_MODE=mode),
                    timeout=5, capture_output=True, text=True,
                )
                self.assertEqual(r.returncode, 1)
                self.assertFalse(r.stdout)

    def test_graceful_in_flight_drain_starts_no_second_job(self):
        stop = Event()
        emit = Mock()
        def perform(_):
            stop.set()
            return {"fixture": True}
        call = Mock(side_effect=perform)
        self.assertEqual(m.serve(once=False, stop=stop, perform=call, emit=emit), 0)
        call.assert_called_once()
        self.assertEqual(json.loads(emit.call_args.args[0])["event"], "local_media_job_completed")

    def test_no_success_for_failed_encode(self):
        emit = Mock()
        with self.assertRaises(RuntimeError):
            m.serve(once=True, stop=Event(), perform=Mock(side_effect=RuntimeError), emit=emit)
        emit.assert_not_called()

    @unittest.skipUnless(os.path.exists(m.FFMPEG) and os.path.exists(m.FFPROBE), "local media binaries required")
    def test_live_entrypoint_progress_and_sigterm(self):
        with subprocess.Popen(
            [sys.executable, "-B", "-m", "tools.colocated_media"],
            env=ENV, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
        ) as p:
            try:
                self.assertTrue(select.select([p.stdout], [], [], 8)[0])
                line = p.stdout.readline()
                self.assertTrue(line, "expected real video encode/decode progress")
                msg = json.loads(line)
                self.assertEqual(msg["event"], "local_media_job_completed")
                self.assertEqual(msg["duration_seconds"], 1.0)
                self.assertEqual(msg["codecs"], ["h264", "aac"])
                p.send_signal(signal.SIGTERM)
                self.assertEqual(p.wait(timeout=3), 0)
            finally:
                if p.poll() is None:
                    p.kill()
                    p.wait(timeout=3)


if __name__ == "__main__":
    unittest.main()
