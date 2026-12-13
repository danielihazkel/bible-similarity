"""The accents by name (DESIGN.md §16.96, D170): every accent of both systems, the signs two
accents share, a verse's sequence, the rare accents and the tradition's counts, the mode's tokens
and its claim, the stage on a toy corpus, the API, the reader and Findings."""

import json

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from bsim.analysis.teamim import (
    claim,
    known_answers,
    mode_tokens,
    read_verses,
    run_teamim,
    tables,
)
from bsim.api.app import create_app
from bsim.config import load_config
from bsim.fixture import fixture_encoder
from bsim.text import teamim as tm

GEN_1_1 = ["בְּרֵאשִׁ֖ית", "בָּרָ֣א", "אֱלֹהִ֑ים", "אֵ֥ת", "הַשָּׁמַ֖יִם", "וְאֵ֥ת", "הָאָֽרֶץ׃"]


def prose(text):
    return tm.word_accents(text.split(), False)


def poetry(text):
    return tm.word_accents(text.split(), True)


def test_every_sign_of_both_systems_has_a_name():
    for cp in range(0x0591, 0x05AF):
        ch = chr(cp)
        assert ch in tm.PROSE or ch in tm.POETIC, hex(cp)
    # the prose system has no ole, illuy, dehi, geresh muqdam or atnah hafukh; the poetic one no
    # segolta, zaqef, pashta, tevir, geresh, telisha, darga …
    assert not {"֫", "֬", "֭", "֝", "֢"} & set(tm.PROSE)
    assert not {"֒", "֔", "֕", "֙", "֛", "֜", "֠", "֧"} & set(tm.POETIC)
    for system in tm.SYSTEMS:
        names = tm.names(system)
        assert len(names) == len(set(names)) and "silluq" in names
        assert tm.DISJUNCTIVE[system] <= set(names)
        assert names[0] in tm.DISJUNCTIVE[system]  # the pauses first
    assert tm.kind("etnahta", "prose") == "disjunctive"
    assert tm.kind("munah", "prose") == "conjunctive"
    assert tm.kind("tarha", "poetic") == "conjunctive"
    assert tm.kind("dehi", "poetic") == "disjunctive"
    assert {"mayela", "legarmeh", "qarne_para", "merkha_kefula"} <= set(tm.names("prose"))
    assert {"revia_mugrash", "oleh_ve_yored", "shalshelet_gedola", "azla_legarmeh"} <= set(
        tm.names("poetic")
    )


def test_prose_accents_word_by_word():
    assert tm.word_accents(GEN_1_1, False) == [
        ["tipeha"], ["munah"], ["etnahta"], ["merkha"], ["tipeha"], ["merkha"], ["silluq"]
    ]  # fmt: skip
    assert tm.sequence(GEN_1_1, False)[-2:] == ["merkha", "silluq"]
    # a pashta MAM repeats on the stressed syllable is one accent; so a zarqa with its helper
    assert prose("תֹ֙הוּ֙ סוף")[0] == ["pashta"]
    assert prose("ע֘וֹד֮ סוף")[0] == ["zarqa"]
    # two accents on one word stay two (munah with zaqef)
    assert prose("וַיֹּ֣אמֶ֔ר סוף")[0] == ["munah", "zaqef_qatan"]
    # munah before a paseq is legarmeh; the paseq carries nothing; shalshelet keeps its name
    assert prose("א֣ ׀ ב֓ ׀ סוף") == [["legarmeh"], [], ["shalshelet"], [], ["silluq"]]
    # tipeha on the word of the etnahta or of the silluq is mayela
    assert prose("וַיֵּצֵ֖א־נֹ֑חַ סוף")[0] == ["mayela", "etnahta"]
    assert prose("א֑ ב֖ג")[-1] == ["mayela", "silluq"]
    # … or joined to it by a maqaf (display tokens end at the maqaf)
    assert prose("וַיֵּצֵ֖א־ נֹ֑חַ סוף")[:2] == [["mayela"], ["etnahta"]]
    assert prose("א֖־ ב֣ ג֑ ד")[0] == ["tipeha"]  # joined to a word that is neither
    assert prose("") == [] and prose("׀") == [[]]


def test_poetic_accents_word_by_word():
    # ole with its merkha on the same word, and on the next
    assert poetry("א֫ב֥ ג") == [["oleh_ve_yored"], ["silluq"]]
    assert poetry("א֫ ב֥ ג֥ ד") == [["oleh_ve_yored"], [], ["merkha"], ["silluq"]]
    # revia with geresh muqdam is revia mugrash; alone it is revia
    assert poetry("א֝ב֗ ג֗ ד") == [["revia_mugrash"], ["revia"], ["silluq"]]
    # shalshelet, mahpakh and azla before a paseq
    assert poetry("א֓ ׀ ב֓ ג") == [["shalshelet_gedola"], [], ["shalshelet_qetana"], ["silluq"]]
    assert [a for a in poetry("א֤ ׀ ב֨ ׀ ג֤ ד֨ ה") if a] == [
        ["mahpakh_legarmeh"], ["azla_legarmeh"], ["mahpakh"], ["azla"], ["silluq"]
    ]  # fmt: skip
    # the signs the poetic books read otherwise
    assert poetry("א֖ ב֘ ג֭ ד֮ ה֢ ו") == [
        ["tarha"], ["tsinnorit"], ["dehi"], ["tsinnor"], ["atnah_hafukh"], ["silluq"]
    ]  # fmt: skip
    assert prose("א֖ ב֮ ג")[:2] == [["tipeha"], ["zarqa"]]


def test_shared_signs_are_listed():
    by = {(s, sign): (names, apart) for s, sign, names, apart in tm.SHARED}
    assert by["prose", "֖"] == (("tipeha", "mayela"), True)
    assert by["prose", "֣"][1] is False  # a munah before a paseq is not always a legarmeh
    for (system, _), (names, _) in by.items():
        assert set(names) <= set(tm.names(system))


def test_mode_tokens_keep_the_systems_apart():
    assert tm.ngram_tokens(["munah", "etnahta", "silluq"], "prose", 2) == [
        "p:munah", "p:etnahta", "p:silluq", "p:munah etnahta", "p:etnahta silluq"
    ]  # fmt: skip
    assert tm.ngram_tokens(["etnahta"], "poetic", 4) == ["e:etnahta"]


VERSES = [
    ("Gen.1.1", 0, 1, 1, " ".join(GEN_1_1)),
    ("Gen.1.2", 0, 1, 2, "א֖ ב֣ ג֑ ד֥ ה֖ ו֥ ז"),            # chanted as Gen 1:1
    ("Gen.1.3", 0, 1, 3, "א֓ ׀ ב֖ ג"),                      # a shalshelet
    ("Gen.2.1", 0, 2, 1, "א֖ ב֣ ג֑ ד֥ ה֖ ו֥ ז"),
    ("Gen.2.2", 0, 2, 2, "א֦ ב֖ ג"),                        # a merkha kefula
    ("Gen.3.1", 0, 3, 1, "א֖ ב֣ ג֑ ד֥ ה֖ ו֥ ז"),
    ("Ps.1.1", 26, 1, 1, "א֫ב֥ ג֝ד֗ ה"),
    ("Ps.1.2", 26, 1, 2, "א֓ ב֗ ג"),                        # shalshelet qetana
    ("Job.1.1", 28, 1, 1, "א֖ ב֑ ג"),                       # Job's frame is prose
]  # fmt: skip


def verses_table():
    return pd.DataFrame(
        {
            "verse_id": range(len(VERSES)),
            "book_id": [v[1] for v in VERSES],
            "chapter": [v[2] for v in VERSES],
            "verse": [v[3] for v in VERSES],
            "ref": [f"R{i}" for i in range(len(VERSES))],
            "osis": [v[0] for v in VERSES],
            "display_tokens": [v[4].split() for v in VERSES],
        }
    )


def test_sequences_counts_and_rare_words():
    v = verses_table()
    read = read_verses(v)
    assert read.system.tolist() == ["prose"] * 6 + ["poetic"] * 2 + ["prose"]
    assert read.seq[1] == read.seq[0] and read.n[0] == 7
    assert read.seq[6] == ["oleh_ve_yored", "revia_mugrash", "silluq"]
    tabs = tables(read, v, rare_max=1)
    acc = tabs["accents"].set_index(["system", "accent"])
    assert acc.loc[("prose", "silluq"), "n"] == 7 and acc.loc[("prose", "silluq"), "books"] == 2
    assert acc.loc[("prose", "etnahta"), "verses"] == 5
    assert not acc.loc[("prose", "etnahta"), "rare"]
    assert acc.loc[("prose", "shalshelet"), "rare"] and acc.loc[("poetic", "revia"), "rare"]
    assert ("poetic", "geresh_muqdam") not in acc.index  # never written alone: no row
    rare = tabs["rare"]
    hit = rare[rare.accent == "merkha_kefula"].iloc[0]
    assert (hit.verse_id, hit.display_idx, hit.word) == (4, 0, "א֦")
    assert set(rare.accent) >= {"shalshelet", "merkha_kefula", "shalshelet_qetana"}
    assert tabs["verses"].seq[2] == "shalshelet tipeha silluq"
    books = tabs["books"]
    assert books[(books.accent == "silluq") & (books.system == "prose")].n.tolist() == [6, 1]

    known = known_answers(
        [
            {"accents": ["shalshelet"], "system": "prose", "n": 1, "verses": ["R2"]},
            {"accents": ["merkha_kefula"], "system": "prose", "n": 1, "verses": ["R0"]},
            {"accents": ["shalshelet_gedola", "shalshelet_qetana"], "system": "poetic", "n": 2},
        ],
        read, v,
    )  # fmt: skip
    assert [k["holds"] for k in known] == [True, False, False]
    assert (known[1]["missing"], known[1]["extra"]) == (["R0"], ["R4"])
    assert (known[2]["n"], known[2]["listed"]) == (1, None)

    toks = mode_tokens(read, len(v), 2)
    assert toks[0][0] == "p:tipeha" and "p:munah etnahta" in toks[0]
    assert all(t.startswith("e:") for t in toks[6])  # the poetic books' own tokens


def test_the_claim_redraws_neighbours_of_the_same_length():
    # 40 verses of 5 accents, 40 of 9: by chant each verse's neighbour is the next of its length;
    # by syntax the same verse, so every pair is shared, and a redrawn one hardly ever is
    n = 80
    n_accents = np.array([5] * 40 + [9] * 40)
    system = np.array(["prose"] * n, dtype=object)
    src = np.arange(n)
    tgt = np.r_[(np.arange(40) + 1) % 40, 40 + (np.arange(40) + 1) % 40]
    chant = pd.DataFrame({"src": src, "tgt": tgt, "rank": 1})
    cc = {"top": 10, "syntax_top": 50, "min_accents": 4, "shuffles": 99, "seed": 1, "alpha": 0.05}
    c = claim(chant, chant, n_accents, system, cc)
    assert c["shared"] == 1.0 and c["null_mean"] < 0.1 and c["holds"] and c["p"] == 0.01
    assert (c["verses"], c["pairs"]) == (80, 80)
    # against a syntax list of other verses nothing is shared
    other = chant.assign(tgt=(chant.tgt + 7) % n)
    assert claim(chant, other, n_accents, system, cc)["shared"] < 0.2
    # short verses take no part
    assert claim(chant, chant, n_accents, system, {**cc, "min_accents": 6})["verses"] == 40


def toy(tmp_path):
    cfg = load_config()
    proc, art = tmp_path / "processed", tmp_path / "artifacts"
    proc.mkdir()
    cfg["paths"] = {**cfg["paths"], "data_processed": str(proc), "artifacts": str(art)}
    cfg["retrieval"] = {**cfg["retrieval"], "device": "cpu", "k": 5, "neighbor_window": 0}
    cfg["teamim"] = {
        **cfg["teamim"],
        "rare_max": 1,
        "claim": {**cfg["teamim"]["claim"], "shuffles": 19},
        "known": [{"accents": ["shalshelet"], "system": "prose", "n": 1, "verses": ["R2"]}],
    }
    verses_table().to_parquet(proc / "verses.parquet")
    return cfg


def test_run(tmp_path):
    cfg = toy(tmp_path)
    out = run_teamim(cfg, log=lambda _: None).parent
    meta = json.loads((out / "teamim.meta.json").read_text("utf-8"))
    assert (meta["verses"], meta["poetic"], meta["known_holds"]) == (9, 2, True)
    assert meta["claim"] is None and meta["eval"] is None  # no syntax list, no links
    assert meta["shared"][0]["accents"] == ["tipeha", "mayela"]
    topk = pd.read_parquet(out / "topk.parquet")
    assert list(topk.columns) == ["unit_type", "src_id", "rank", "tgt_id", "score"]
    first = topk[topk.src_id == "v:0"].sort_values("rank")
    assert set(first.tgt_id[:3]) == {"v:1", "v:3", "v:5"}  # the verses chanted as Gen 1:1
    psalm = topk[topk.src_id == "v:6"]
    assert set(psalm.tgt_id) <= {"v:7"}  # a poetic verse finds poetic verses only
    side = json.loads((out / "topk.meta.json").read_text("utf-8"))
    assert side["system"] == "bm25_teamim" and side["rows"] == len(topk)

    # with a clause-shape list the claim is tested
    lists = tmp_path / "artifacts" / "topk" / "verse"
    lists.mkdir(parents=True)
    topk.to_parquet(lists / "bm25_syntax.parquet")
    run_teamim(cfg, log=lambda _: None)
    c = json.loads((out / "teamim.meta.json").read_text("utf-8"))["claim"]
    assert c["shared"] == 1.0 and c["pairs"] > 0

    cfg["teamim"]["known"] = [{**cfg["teamim"]["known"][0], "verses": ["X"]}]
    with pytest.raises(RuntimeError, match="unknown verse"):
        run_teamim(cfg, log=lambda _: None)
    cfg["teamim"]["known"] = [{"accents": ["dehi"], "system": "prose", "n": 1}]
    with pytest.raises(RuntimeError, match="unknown accent"):
        run_teamim(cfg, log=lambda _: None)


@pytest.fixture
def client(built):
    cfg, _ = built
    return TestClient(create_app(cfg, encoder=fixture_encoder, log=lambda _: None))


def test_teamim_endpoint(client):
    r = client.get("/api/teamim").json()
    assert (r["verses"], r["poetic"], r["total"], r["sequences"]) == (6, 0, 14, 3)
    assert r["claim"]["holds"] and r["claim"]["shared"] == 0.2 and r["mode_system"] == "bm25_teamim"
    assert [(k["accents"], k["holds"], k["missing"]) for k in r["known"]] == [
        (["shalshelet"], True, []), (["merkha_kefula"], False, ["B0 1:0", "B0 1:1"])
    ]  # fmt: skip
    assert not r["known_holds"] and r["shared"][0]["told_apart"]
    assert [a["accent"] for a in r["accents"]] == [
        "silluq",
        "tipeha",
        "etnahta",
        "shalshelet",
        "munah",
    ]  # the pauses first, by count
    assert [a["rare"] for a in r["accents"]] == [False, False, False, True, False]
    assert [(s["seq"], s["n"], s["verse_id"]) for s in r["common"]] == [
        (["tipeha", "silluq"], 4, 1), (["munah", "etnahta", "tipeha", "silluq"], 1, 0),
        (["shalshelet", "silluq"], 1, 2),
    ]  # fmt: skip
    assert r["common"][0]["label_he"]
    assert [(s["system"], s["ndcg"]) for s in r["scores"]] == [
        ("bm25_teamim", 0.006), ("bm25_syntax", 0.03)
    ]  # fmt: skip


def test_teamim_words_and_accent(client):
    r = client.get("/api/teamim/words").json()
    assert r["total"] == 1 and r["items"][0]["word"] == "רֵאשִׁית"
    assert (r["items"][0]["verse_id"], r["items"][0]["accent"], r["items"][0]["book_id"]) == (
        2, "shalshelet", 0
    )  # fmt: skip
    assert client.get("/api/teamim/words", params={"accent": "qarne_para"}).json()["total"] == 0
    assert client.get("/api/teamim/words", params={"system": "poetic"}).json()["total"] == 0
    assert client.get("/api/teamim/words", params={"system": "x"}).status_code == 422
    a = client.get("/api/teamim/accent/prose/silluq").json()
    assert (a["n"], a["kind"]) == (6, "disjunctive")
    assert a["by_book"] == [{"book_id": 0, "n": 5}, {"book_id": 1, "n": 1}]
    assert client.get("/api/teamim/accent/prose/dehi").status_code == 404
    assert client.get("/api/teamim/accent/both/silluq").status_code == 422


def test_the_mode_and_the_reader(client):
    hits = client.get("/api/similar/v:0", params={"mode": "teamim"}).json()["hits"]
    assert [h["unit"]["unit_id"] for h in hits] == ["v:1", "v:3", "v:5", "v:2"]
    assert hits[0]["score"] == 0.25
    assert client.get("/api/similar/c:0:1", params={"mode": "teamim"}).json()["hits"] == []
    # chant is no parallel waiting to be found: no discoveries of the mode
    assert client.get("/api/discoveries", params={"mode": "teamim"}).json()["total"] == 0
    v = client.get("/api/reader/v:0").json()["verses"][0]
    assert v["teamim"] == ["", "", "", "silluq"] and v["teamim_system"] == "prose"


def test_teamim_export_and_findings(client):
    r = client.get("/api/export/teamim-words.csv")
    assert r.status_code == 200
    head, *rows = r.text.lstrip("\ufeff").strip().splitlines()
    assert len(rows) == 1 and {"accent", "word", "label_en"} <= set(head.split(","))
    found = {f["key"]: f for f in client.get("/api/findings").json()["items"]}
    assert found["teamim"]["verdict"] == "holds" and found["teamim"]["values"]["shared"] == 0.2
    assert found["teamim_known"]["verdict"] == "fails"
    assert found["teamim_known"]["values"] == {"found": 1, "of": 2}


def test_teamim_without_the_stage_and_on_a_public_server(built):
    import sqlite3

    cfg, db = built
    pub = {**cfg, "serve": {**cfg["serve"], "personal": False}}
    c = TestClient(create_app(pub, encoder=fixture_encoder, log=lambda _: None))
    assert c.get("/api/teamim").status_code == 200  # the text's own accents: nothing personal
    assert c.get("/api/teamim/words").json()["total"] == 1
    conn = sqlite3.connect(db)
    for t in ("teamim_verses", "teamim_accents", "teamim_books", "teamim_rare"):
        conn.execute(f"DELETE FROM {t}")
    meta = json.loads(conn.execute("SELECT value FROM meta WHERE key = 'stages_run'").fetchone()[0])
    conn.execute("UPDATE meta SET value = ? WHERE key = 'stages_run'",
                 (json.dumps([s for s in meta if s != "teamim"]),))  # fmt: skip
    conn.execute("DELETE FROM meta WHERE key = 'teamim'")
    conn.commit()
    conn.close()
    c = TestClient(create_app(cfg, encoder=fixture_encoder, log=lambda _: None))
    for path in ("/api/teamim", "/api/teamim/words", "/api/teamim/accent/prose/silluq"):
        r = c.get(path)
        assert r.status_code == 503 and r.json()["detail"]["code"] == "stage_missing"
    assert "teamim" not in {f["key"] for f in c.get("/api/findings").json()["items"]}
    # the reader still names each word's accents: they are read from the text
    assert c.get("/api/reader/v:0").json()["verses"][0]["teamim"][-1] == "silluq"
