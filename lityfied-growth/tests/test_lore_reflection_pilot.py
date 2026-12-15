import unittest
from fastapi import FastAPI, Header, HTTPException
from fastapi.testclient import TestClient
from app.lore_reflection_pilot import build_router, URL

class PilotTest(unittest.TestCase):
    def setUp(self):
        self.calls = []
        self.env = {}
        def auth(authorization: str = Header(default="")):
            if not authorization:
                raise HTTPException(401, "Authentication required")
            return {"id": authorization}
        def provider(model, scenario):
            self.calls.append((model, scenario))
            return "What could the character check before following the signal?"
        app = FastAPI()
        app.include_router(build_router(auth, provider, self.env.get))
        self.client = TestClient(app)

    def post(self, body, owner="pilot"):
        return self.client.post("/v1/internal/lore-reflection", json=body, headers={"Authorization": owner})

    def enable(self):
        self.env.update(LORE_REFLECTION_ENABLED="1", LORE_REFLECTION_LOCAL_MODEL="local-test:1",
            LORE_REFLECTION_PILOT_WORKSPACE="pilot")

    def test_default_disabled_and_unauthenticated(self):
        self.assertEqual(self.post({"scenario":"A lantern goes out."}, "").status_code, 401)
        self.assertEqual(self.post({"scenario":"A lantern goes out."}).status_code, 503)
        self.assertEqual(self.calls, [])

    def test_workspace_and_input(self):
        self.enable()
        self.assertEqual(self.post({"scenario":"A lantern goes out."}, "other").status_code, 403)
        self.assertEqual(self.post({"scenario":"x"*501}).status_code, 422)
        self.assertEqual(self.post({"scenario":"x"*4097}).status_code, 413)
        self.assertEqual(self.calls, [])

    def test_success_and_static_sources(self):
        self.enable()
        r = self.post({"scenario":"A lantern goes out."})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(self.calls, [("local-test:1", "A lantern goes out.")])
        self.assertEqual(len(r.json()["sources"]), 2)
        self.assertEqual(URL, "http://127.0.0.1:11434/api/chat")

if __name__ == "__main__":
    unittest.main()
