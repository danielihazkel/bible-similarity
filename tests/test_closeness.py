"""How close two passages are, in a word (`api/closeness.py`, D176)."""

import pytest
from fastapi.testclient import TestClient

from bsim.api.app import create_app
from bsim.api.closeness import LEVELS, level_of
from bsim.config import load_config
from test_api import fake_encoder

VERSE = {
    "same": {"share": 0.7},
    "much": {"share": 0.5},
    "meaning": {"meaning": 0.2},
    "some": {"share": 0.35, "meaning": 0.1},
}


@pytest.mark.parametrize(
    ("share", "meaning", "level"),
    [
        (1.0, None, "same"),
        (0.7, -0.5, "same"),
        (0.69, 0.9, "much"),  # the wording is said first
        (0.1, 0.2, "meaning"),
        (0.4, 0.05, "some"),
        (0.0, 0.1, "some"),
        (0.34, 0.09, "loose"),
        (0.0, None, "loose"),
    ],
)
def test_the_first_level_reached(share, meaning, level):
    assert level_of(VERSE, share, meaning) == level


def test_the_config_s_levels_are_known_and_descend():
    cfg = load_config()["closeness"]
    for unit_type, bounds in cfg["levels"].items():
        assert unit_type in ("verse", "chapter")
        assert list(bounds) == [n for n in LEVELS if n in bounds]
        shares = [b["share"] for b in bounds.values() if "share" in b]
        assert shares == sorted(shares, reverse=True)


@pytest.fixture
def client(built):
    cfg, _ = built
    return TestClient(create_app(cfg, encoder=fake_encoder, log=lambda _: None))


def test_hits_say_how_close_they_are(client):
    """The same pair says the same in both directions and in every list."""
    seen: dict[frozenset[str], dict] = {}
    n = 0
    for mode in ("fused", "lexical", "semantic"):
        for v in range(4):
            body = client.get(f"/api/similar/v:{v}?mode={mode}").json()
            for h in body["hits"]:
                c = h["close"]
                assert c["level"] in LEVELS and 0 <= c["share"] <= 1
                assert bool(c["words"]) == (c["share"] > 0)
                assert all(w["he_lemma"] for w in c["words"])
                n += 1
                pair = frozenset((f"v:{v}", h["unit"]["unit_id"]))
                assert seen.setdefault(pair, c["share"]) == c["share"]
    assert n


def test_a_type_without_levels_has_none(built):
    cfg, _ = built
    del cfg["closeness"]["levels"]["chapter"]
    client = TestClient(create_app(cfg, encoder=fake_encoder, log=lambda _: None))
    hits = client.get("/api/similar/c:0:1").json()["hits"]
    assert hits and all(h["close"] is None for h in hits)
    assert all(h["close"] for h in client.get("/api/similar/v:0").json()["hits"])


def test_the_weights_are_counted_when_the_server_starts(client, built):
    state = client.app.state.serve
    state.warm_closeness()  # what the start-up thread runs
    assert set(state._closeness._weights) == set(built[0]["closeness"]["levels"])
