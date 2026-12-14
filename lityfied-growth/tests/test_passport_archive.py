from itertools import product

from test_passport_shelf import setup_shelf
from app import passport_shelf as shelf


def test_archive_mission_first_party_answer_graph(monkeypatch):
    client, rows, changes = setup_shelf(monkeypatch, True)
    route = "/v1/account/passport/archive-mission/evaluate"
    headers = {"Origin": "https://creator.example.test"}
    assert client.post(route, json={"answers": [0, 1, 2, 1]}, headers=headers).status_code == 404
    monkeypatch.setattr(shelf, "flag", lambda name: True)
    assert client.post(route, json={"answers": [0, 1, 2, 1]}, headers=headers).status_code == 401
    client.cookies.set("__Host-lityfied_clip", "account-a")
    assert client.post(route, json={"answers": [0, 1, 2, 1]}, headers={"Origin": "https://lityfied.com"}).status_code == 403
    for body in ({"answers": [0, 1, 2, True]}, {"answers": [0, 1]}, {"answers": [0, 1, 2, 3]}, {"answers": [0, 1, 2, 1], "xp": 100}):
        assert client.post(route, json=body, headers=headers).status_code == 400
    assert client.post(route, json={"answers": ["x" * 130]}, headers=headers).status_code == 413
    for route_choices in product(range(3), repeat=4):
        response = client.post(route, json={"answers": route_choices}, headers=headers)
        assert response.status_code == 200
        result = response.json()
        score = sum(a == b for a, b in zip(route_choices, (0, 1, 2, 1)))
        assert result == {"mission": "archive-mission-v1", "clues": score, "total": 4,
                          "ending": "open-door" if score == 4 else "unfinished-archive", "progress_saved": False}
        assert "no-store" in response.headers["cache-control"]
    assert not rows and not changes
