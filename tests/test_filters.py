"""The filters of a list of similar passages and of a search (D178)."""

import pytest
from fastapi.testclient import TestClient

from bsim.api.app import create_app
from test_api import fake_encoder


@pytest.fixture
def client(built):
    cfg, _ = built
    return TestClient(create_app(cfg, encoder=fake_encoder, log=lambda _: None))


def similar(client, **params):
    r = client.get("/api/similar/v:0", params={"mode": "lexical", "k": 50, **params})
    assert r.status_code == 200, r.text
    return r.json()


def test_within_a_book_or_a_section(client):
    whole = similar(client)
    assert whole["listed"] == whole["matching"] == len(whole["hits"]) > 0
    by_book: dict[int, int] = {}
    for h in whole["hits"]:
        by_book[h["unit"]["book_id"]] = by_book.get(h["unit"]["book_id"], 0) + 1
    for book, n in by_book.items():
        part = similar(client, within=str(book))
        assert {h["unit"]["book_id"] for h in part["hits"]} == {book}
        assert (part["matching"], part["listed"]) == (n, whole["listed"])
    torah = similar(client, within="torah")
    assert torah["matching"] == sum(n for b, n in by_book.items() if b < 5)
    assert similar(client, within="prophets", k=1)["listed"] == whole["listed"]
    for bad in ("99", "x", ""):
        assert client.get(f"/api/similar/v:0?within={bad}").status_code == 422


def test_closeness_and_order(client):
    whole = similar(client)["hits"]
    levels = client.app.state.serve.cfg["closeness"]
    for close in ("clear", "strong"):
        got = similar(client, close=close)
        want = [h["unit"]["unit_id"] for h in whole if h["close"]["level"] in levels[close]]
        assert [h["unit"]["unit_id"] for h in got["hits"]] == want
        assert got["matching"] == len(want)
    canon = similar(client, order="canon", k=3)["hits"]
    starts = [h["unit"]["start_verse_id"] for h in canon]
    assert starts == sorted(starts)  # the closest three, as they come in the Tanakh
    assert {h["rank"] for h in canon} == {h["rank"] for h in whole[:3]}


def test_search_within(client):
    def found(**params):
        r = client.get("/api/search", params={"q": "אלהים", "mode": "lexical", "k": 50, **params})
        return [h["verse"] for h in r.json()["hits"]]

    everywhere = found()
    assert everywhere
    torah = found(within="torah")
    assert [v["verse_id"] for v in torah] == [v["verse_id"] for v in everywhere if v["book_id"] < 5]
    book = everywhere[0]["book_id"]
    assert found(within=str(book)) == found(book=book)
