"""Verses one rabbinic passage cites together (`bsim cocited`, `/cocited`, DESIGN.md §16.94)."""

import json

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from bsim.analysis.cocitation import (
    blocks,
    gold_links,
    pair_keys,
    pair_table,
    rules,
    run_cocited,
    shuffled,
)
from bsim.api.app import create_app
from bsim.config import load_config
from bsim.data.canon import BY_SEFARIA
from bsim.fixture import fixture_encoder, write_topk
from bsim.train.pairs import extra_links

GEN, EX = BY_SEFARIA["Genesis"].book_id, BY_SEFARIA["Exodus"].book_id


def citations(rows):
    return pd.DataFrame(rows, columns=["corpus", "title", "cite", "verse_id"])


def test_the_midrash_is_a_corpus_of_this_stage_only():
    cfg = load_config()
    assert "midrash" in rules(cfg)["corpora"] and "midrash" not in cfg["reception"]["corpora"]


def test_blocks_keep_the_short_passages():
    cit = citations([
        ("mishnah", "Mishnah Yoma", "Mishnah Yoma 8:9", 0), ("mishnah", "Mishnah Yoma",
                                                              "Mishnah Yoma 8:9", 9),
        ("bavli", "Yoma", "Yoma 85b:3", 4),
        *[("mishnah", "Mishnah Sotah", "Mishnah Sotah 7:1", v) for v in (1, 2, 3)],
    ])  # fmt: skip
    kept, rows, long_passages = blocks(cit, 2)
    assert long_passages == 1 and set(kept.cite) == {"Mishnah Yoma 8:9", "Yoma 85b:3"}
    assert list(rows) == [2] and kept.verse_id.to_numpy()[rows[2]].tolist() == [[0, 9]]


def test_pairs_leave_out_a_verse_with_itself_and_its_neighbours():
    book = np.array([0] * 6 + [1] * 4)
    rows = {2: np.array([[0, 1], [2, 3], [4, 5]]), 3: np.array([[6, 7, 8]])}
    # 0 with 2 (a neighbour), 0 with 9 (another book), 3 with 3, and 1 / 5 / 6 of one passage:
    # 5 and 6 are of two books, so one verse apart they are still a pair
    v = np.array([0, 2, 0, 9, 3, 3, 1, 5, 6])
    assert pair_keys(v, rows, book, 2).tolist() == [9, 15, 16, 56]
    assert pair_keys(np.array([4, 5]), {2: np.array([[0, 1]])}, book, 2).tolist() == []


def test_shuffles_keep_the_verses_and_the_stricter_one_their_books():
    rng = np.random.default_rng(3)
    v = np.arange(40)
    group = np.repeat([0, 1, 2, 3], 10)
    canon = shuffled(v, None, rng)
    assert sorted(canon) == list(range(40)) and canon.tolist() != v.tolist()
    inside = shuffled(v, group, rng)
    assert sorted(inside) == list(range(40)) and inside.tolist() != v.tolist()
    assert (group[inside] == group).all()  # every row still holds a verse of its book


def test_pair_table_weighs_a_pair_by_its_passages():
    cit = citations([
        ("mishnah", "Mishnah Yoma", "Mishnah Yoma 8:9", 0), ("mishnah", "Mishnah Yoma",
                                                              "Mishnah Yoma 8:9", 6),
        ("bavli", "Yoma", "Yoma 85b:3", 0), ("bavli", "Yoma", "Yoma 85b:3", 6),
        ("bavli", "Yoma", "Yoma 85b:3", 4),
    ])  # fmt: skip
    kept, _, _ = blocks(cit, 6)
    book, chapter = np.array([0] * 6 + [1] * 3), np.ones(9, int)
    pairs, src = pair_table(kept, book, chapter, 2)
    assert pairs[["a", "b", "passages", "corpora", "mishnah", "bavli", "same_chapter"]].to_dict(
        "records"
    ) == [
        {"a": 0, "b": 6, "passages": 2, "corpora": 2, "mishnah": 1, "bavli": 1, "same_chapter": 0},
        {"a": 0, "b": 4, "passages": 1, "corpora": 1, "mishnah": 0, "bavli": 1, "same_chapter": 1},
        {"a": 4, "b": 6, "passages": 1, "corpora": 1, "mishnah": 0, "bavli": 1, "same_chapter": 0},
    ]
    assert src[src.pair_id == 1].cite.tolist() == ["Mishnah Yoma 8:9", "Yoma 85b:3"]


def test_the_gold_is_between_books_and_split_by_the_sefaria_rule():
    pairs = pd.DataFrame({
        "a": [0, 0, 5], "b": [6, 4, 8], "a_book": [0, 0, 0], "b_book": [1, 0, 2],
        "same_book": [0, 1, 0], "passages": [2, 1, 1],
    })  # fmt: skip
    links = gold_links(pairs, {0: "train", 1: "dev", 2: "test"})
    assert sorted(zip(links.src_vid, links.tgt_vid, links.split, strict=True)) == [
        (0, 6, "dev"), (5, 8, "test"), (6, 0, "dev"), (8, 5, "test"),
    ]  # fmt: skip


def test_the_gold_never_trains():
    with pytest.raises(RuntimeError, match="never trains"):
        extra_links(load_config(), "cocited")


def toy(tmp_path):
    """Genesis 1:1-6 and Exodus 20:1-3 (verses 0-8) with links to them, and fused lists."""
    rows = [(GEN, 1, v) for v in range(1, 7)] + [(EX, 20, v) for v in range(1, 4)]
    names = {GEN: "Genesis", EX: "Exodus"}
    proc, art = tmp_path / "processed", tmp_path / "artifacts"
    proc.mkdir()
    pd.DataFrame({
        "verse_id": range(len(rows)), "book_id": [b for b, _, _ in rows],
        "chapter": [c for _, c, _ in rows], "verse": [v for _, _, v in rows],
        "ref": [f"{names[b]} {c}:{v}" for b, c, v in rows],
    }).to_parquet(proc / "verses.parquet")  # fmt: skip
    links = tmp_path / "raw" / "sefaria" / "links"
    links.mkdir(parents=True)
    head = "Citation 1,Citation 2,Conection Type,Text 1,Text 2,Category 1,Category 2"

    def cite(c, title, cat, ref):
        return f"{c},{ref},,{title},{ref.split(' ')[0]},{cat},Tanakh"

    lines = [
        head,
        cite("Mishnah Yoma 8:9", "Mishnah Yoma", "Mishnah", "Genesis 1:1"),
        cite("Mishnah Yoma 8:9", "Mishnah Yoma", "Mishnah", "Exodus 20:1"),
        cite("Yoma 85b:3", "Yoma", "Talmud", "Genesis 1:1"),
        cite("Yoma 85b:3", "Yoma", "Talmud", "Exodus 20:1"),
        cite("Berakhot 2a:1", "Berakhot", "Talmud", "Genesis 1:1-2"),  # a verse and the next
        cite("Bereshit Rabbah 1:1", "Bereshit Rabbah", "Midrash", "Genesis 1:6"),
        cite("Bereshit Rabbah 1:1", "Bereshit Rabbah", "Midrash", "Exodus 20:3"),
        cite("Midrash Tehillim 1:1", "Midrash Tehillim", "Midrash", "Genesis 1:6"),
        cite("Midrash Tehillim 1:1", "Midrash Tehillim", "Midrash", "Exodus 20:2"),
        cite("Rashi on Yoma 85b:3", "Rashi on Yoma", "Talmud", "Exodus 20:2"),
        *[cite("Mishnah Sotah 7:1", "Mishnah Sotah", "Mishnah", r)
          for r in ("Genesis 1:2", "Genesis 1:4", "Genesis 1:6", "Exodus 20:2")],
    ]  # fmt: skip
    (links / "links0.csv").write_text("\n".join(lines) + "\n", "utf-8")
    cfg = load_config()
    cfg["paths"] = {**cfg["paths"], "data_raw": str(tmp_path / "raw"),
                    "data_processed": str(proc), "artifacts": str(art)}  # fmt: skip
    cfg["cocited"] = {
        **cfg["cocited"], "max_verses": 3, "shuffles": 19,
        "known": [["Genesis 1:1", "Exodus 20:1", "Mishnah Yoma 8:9"],
                  ["Genesis 1:2", "Exodus 20:2", "Mishnah Sotah 7:1"],
                  ["Genesis 1:3", "Exodus 20:3", "nowhere"]],
    }  # fmt: skip
    lists = [("v:0", "v:6", 1), ("v:6", "v:0", 3), ("v:0", "v:4", 2), ("v:8", "v:1", 1)]
    from bsim.retrieve.fusion import final_systems

    for name in set(final_systems(cfg, "verse").values()):
        write_topk(art, "verse", name, lists, fused=name == cfg["final_systems"]["fused"])
    return cfg, proc


def test_run_cocited(tmp_path):
    cfg, _ = toy(tmp_path)
    out = run_cocited(cfg, log=lambda _: None)
    pairs = pd.read_parquet(out / "pairs.parquet")
    # the two passages' pair first; the midrash's; the range, the commentary, the midrash that is
    # not one of the corpus and the passage of four verses give none
    assert pairs[["a", "b", "passages", "corpora", "midrash"]].to_dict("records") == [
        {"a": 0, "b": 6, "passages": 2, "corpora": 2, "midrash": 0},
        {"a": 5, "b": 8, "passages": 1, "corpora": 1, "midrash": 1},
    ]
    assert pairs.fused_rank[0] == 1 and pd.isna(pairs.fused_rank[1])
    assert pairs.known[0] == "Mishnah Yoma 8:9" and pd.isna(pairs.known[1])
    assert pairs.same_book.tolist() == [0, 0] and pairs.sefaria.tolist() == [0, 0]
    src = pd.read_parquet(out / "passages.parquet")
    assert src.cite_he.tolist() == ["משנה יומא ח:ט", "בבלי יומא פה ע״ב", "בראשית רבה א:א"]
    assert src.url[2] == "https://www.sefaria.org/Bereshit_Rabbah.1.1?lang=he"
    meta = json.loads((out / "cocited.meta.json").read_text("utf-8"))
    assert meta["pairs"] == 2 and meta["passages_used"] == 4 and meta["passages_long"] == 1
    assert meta["share"] == 0.5 and meta["in_fused"] == 1 and meta["pairs_repeated"] == 1
    assert meta["by_corpus"] == {"mishnah": 1, "tosefta": 0, "bavli": 1, "yerushalmi": 0,
                                 "midrash": 1}  # fmt: skip
    assert [(k["found"], k["long_only"]) for k in meta["known"]] == [
        (True, False), (False, True), (False, False),
    ]  # fmt: skip
    assert meta["known_found"] == 1 and not meta["known_holds"]
    assert set(meta["null"]) == {"canon", "book"} and 0 < meta["p"]["canon"] <= 1
    assert meta["gold"] is None  # no splits here
    assert meta["leads"] == 0  # the midrash's pair is cited together once


def test_run_cocited_scores_the_gold(tmp_path):
    cfg, proc = toy(tmp_path)
    (proc / "splits.json").write_text(
        json.dumps({"books": {b.sefaria: "dev" if b.sefaria == "Exodus" else "train"
                              for b in BY_SEFARIA.values()}}), "utf-8"
    )  # fmt: skip
    pd.DataFrame({
        "level": ["verse", "verse"], "split": ["dev", "dev"], "src_vid": [0, 6],
        "tgt_vid": [6, 0], "src_end_vid": [0, 6], "tgt_end_vid": [6, 0],
    }).to_parquet(proc / "links.parquet")  # fmt: skip
    out = run_cocited(cfg, log=lambda _: None)
    meta = json.loads((out / "cocited.meta.json").read_text("utf-8"))
    gold = meta["gold"]
    assert gold["split"] == "dev" and set(gold["at"]) == {"1", "2"}
    assert gold["at"]["1"]["pairs"] == 4 and gold["at"]["2"]["pairs"] == 2
    assert gold["at"]["2"]["also_sefaria"] == 1.0 and gold["at"]["1"]["also_sefaria"] == 0.5
    # each of the two verses has the other first in its list; the midrash's pair is in none
    assert gold["at"]["2"]["results"]["fused"]["recall@1"] == 1.0
    assert gold["at"]["1"]["results"]["fused"]["recall@1"] == 0.5
    assert meta["pairs_sefaria"] == 1
    assert pd.read_parquet(out / "pairs.parquet").sefaria.tolist() == [1, 0]


def test_run_cocited_needs_the_fused_list(tmp_path):
    cfg, _ = toy(tmp_path)
    for f in (tmp_path / "artifacts" / "topk" / "verse").glob("*"):
        f.unlink()
    with pytest.raises(RuntimeError, match="bsim fuse"):
        run_cocited(cfg, log=lambda _: None)


@pytest.fixture
def client(built):
    cfg, _ = built
    return TestClient(create_app(cfg, encoder=fixture_encoder, log=lambda _: None))


def test_cocited_endpoint(client):
    r = client.get("/api/cocited").json()
    assert r["holds"] and r["pairs"] == 3 and r["share"] == 0.3333 and r["leads"] == 1
    assert r["null"] == {"canon": 0.05, "book": 0.1} and r["p"]["canon"] == 0.01
    assert [(k["found"], k["long_only"]) for k in r["known"]] == [(True, False), (False, True)]
    assert r["known"][0]["a_ref"] and r["known"][0]["b_ref_he"] and r["known"][0]["pair_id"] == 1
    assert r["known"][0]["where_he"] == "משנה יומא ח:ט"
    assert r["gold"]["at"]["2"]["results"]["fused"]["ndcg@10"] == 0.3


def test_cocited_pairs(client):
    r = client.get("/api/cocited/pairs").json()
    assert r["total"] == 3 and [p["pair_id"] for p in r["items"]] == [1, 2, 3]
    first = r["items"][0]
    assert first["a_verse"]["verse_id"] == 0 and first["b_verse"]["verse_id"] == 3
    assert first["by_corpus"] == {"mishnah": 1, "bavli": 1} and first["fused_rank"] == 2
    assert first["known"] == "Mishnah Yoma 8:9" and first["same_book"] and not first["sefaria"]
    assert first["known_he"] == "משנה יומא ח:ט"
    assert [s["label"] for s in first["sources"]] == ["משנה יומא ח:ט", "בבלי יומא פה ע״ב"]
    assert first["sources"][0]["url"].endswith("?lang=he")

    def ids(**params):
        return [p["pair_id"] for p in client.get("/api/cocited/pairs", params=params).json()[
            "items"]]  # fmt: skip

    assert ids(fused="out") == [2, 3] and ids(fused="in") == [1]
    assert ids(least=2) == [1, 2] and ids(least=2, fused="out") == [2]  # the lead
    assert ids(corpus="midrash") == [3] and ids(corpus="bavli") == [1, 2]
    assert ids(known="true") == [1] and ids(between="true") == [2, 3]
    assert ids(book=1) == [2, 3] and ids(unit="v:1") == [3] and ids(unit="c:0:2") == [1]
    assert client.get("/api/cocited/pairs", params={"corpus": "zohar"}).status_code == 422
    assert client.get("/api/cocited/pairs", params={"least": 0}).status_code == 422
    assert client.get("/api/cocited/pairs", params={"unit": "v:99"}).status_code == 404
    assert client.get("/api/cocited/pairs", params={"book": 99}).status_code == 404


def test_cocited_sources_are_capped(built):
    cfg, _ = built
    cfg = {**cfg, "serve": {**cfg["serve"], "cocited": {"max_sources": 1}}}
    c = TestClient(create_app(cfg, encoder=fixture_encoder, log=lambda _: None))
    first = c.get("/api/cocited/pairs").json()["items"][0]
    assert first["passages"] == 2 and len(first["sources"]) == 1


def test_cocited_export(client):
    r = client.get("/api/export/cocited-pairs.csv", params={"least": 2})
    assert r.status_code == 200
    head, *rows = r.text.lstrip("﻿").strip().splitlines()
    assert len(rows) == 2
    cols = head.split(",")
    assert {"a_ref", "b_ref", "passages", "sources", "fused_rank"} <= set(cols)
    assert "text_display" not in head and "משנה יומא ח:ט; בבלי יומא פה ע״ב" in rows[0]


def test_cocited_on_a_hit_in_the_dossier_and_in_the_graph(client):
    hits = client.get("/api/similar/v:0", params={"mode": "fused", "k": 10}).json()["hits"]
    by = {h["unit"]["unit_id"]: h["cocited"] for h in hits}
    assert by["v:3"] == 2 and by["v:5"] is None
    d = client.get("/api/dossier/v:5").json()["entries"]
    e = next(x for x in d if x["kind"] == "cocited")
    assert e["computed"] and e["count"] == 2
    ch = next(x for x in client.get("/api/dossier/c:0:1").json()["entries"]
              if x["kind"] == "cocited")  # fmt: skip
    assert ch["count"] == 3
    g = client.get("/api/neighbourhood/v:0").json()
    edge = next(x for x in g["edges"] if {x["a"], x["b"]} == {"v:0", "v:3"})
    assert "cocited" in edge["kinds"]


def test_cocited_findings(client):
    found = {f["key"]: f for f in client.get("/api/findings").json()["items"]}
    assert found["cocited"]["verdict"] == "holds"
    assert found["cocited"]["values"]["share"] == 0.3333
    assert found["cocited"]["values"]["null"] == 0.05
    assert found["cocited_known"]["verdict"] == "fails"
    assert found["cocited_known"]["values"] == {"found": 1, "of": 2}


def test_cocited_without_the_stage_and_on_a_public_server(built):
    import sqlite3

    cfg, db = built
    pub = {**cfg, "serve": {**cfg["serve"], "personal": False}}
    c = TestClient(create_app(pub, encoder=fixture_encoder, log=lambda _: None))
    assert c.get("/api/cocited").status_code == 200  # Sefaria's links: nothing personal
    assert c.get("/api/cocited/pairs").json()["total"] == 3
    conn = sqlite3.connect(db)
    conn.execute("DELETE FROM cocited_pairs")
    conn.execute("DELETE FROM cocited_passages")
    meta = json.loads(conn.execute("SELECT value FROM meta WHERE key = 'stages_run'").fetchone()[0])
    conn.execute("UPDATE meta SET value = ? WHERE key = 'stages_run'",
                 (json.dumps([s for s in meta if s != "cocited"]),))  # fmt: skip
    conn.execute("DELETE FROM meta WHERE key = 'cocited'")
    conn.commit()
    conn.close()
    c = TestClient(create_app(cfg, encoder=fixture_encoder, log=lambda _: None))
    r = c.get("/api/cocited")
    assert r.status_code == 503 and r.json()["detail"]["code"] == "stage_missing"
    hits = c.get("/api/similar/v:0", params={"mode": "fused"}).json()["hits"]
    assert all(h["cocited"] is None for h in hits)
    e = next(x for x in c.get("/api/dossier/v:0").json()["entries"] if x["kind"] == "cocited")
    assert not e["computed"] and e["count"] == 0
    found = {f["key"] for f in c.get("/api/findings").json()["items"]}
    assert "cocited" not in found
