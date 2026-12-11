"""Full and defective spelling (DESIGN.md §16.95, D169): a form and its spellings, the share of
full spellings late against early, the shuffle, the parallel verses, the stage on a toy corpus,
the dating feature, the API."""

import json

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from bsim.analysis.dating import FEATURES, RATES, model_features, word_flags
from bsim.analysis.spelling import (
    content,
    flags,
    full_gap,
    known_answers,
    occurrences,
    parallels,
    run_spelling,
    shuffled,
    skeleton,
    tables,
    two_ways,
)
from bsim.api.app import create_app
from bsim.config import load_config
from bsim.data.canon import BY_OSIS
from bsim.fixture import fixture_encoder

GEN, CHR = BY_OSIS["Gen"].book_id, BY_OSIS["1Chr"].book_id


def words(rows):
    """`(verse_id, idx, lemma, surface, morph[, kq])` rows as a words table."""
    cols = ["verse_id", "idx", "lemma", "surface", "morph", "kq"]
    return pd.DataFrame([(*r, None)[:6] for r in rows], columns=cols)


# David spare twice and full once, a voice written both ways with a prefix, and words that are
# not spelling: another morphology, Aramaic, a qere
WORDS = words([
    (0, 0, "1732", "דָּוִד", "HNp"),
    (0, 1, "c/6963 a", "וְקֹל", "HC/Ncmsa"),
    (1, 0, "l/1732", "לְדָוִד", "HR/Np"),
    (1, 1, "6963 a", "קוֹל", "HNcmsa"),
    (2, 0, "1732", "דָּוִיד", "HNp"),
    (2, 1, "6963 a", "קוֹלוֹ", "HNcmsc/Sp3ms"),   # with a suffix: another form
    (2, 2, "1732", "דָּוִיד", "ANp"),            # Aramaic
    (2, 3, "1732", "דָּוִיד", "HNp", "q"),       # the qere of a ketiv
])  # fmt: skip


def test_a_form_is_a_lemma_with_its_morphology_and_its_skeleton():
    assert skeleton("דויד") == skeleton("דוד") == "דד"
    assert skeleton("יושב") == "ישב"  # the first letter is kept
    assert content("c/l/4723 c", "HC/R/Ncmsc") == ("4723c", "Ncmsc")
    assert content("b", "HR/Sp3ms") == ("b", "R/Sp3ms")  # a prefix alone is the word
    occ = occurrences(WORDS)
    assert occ.form.tolist() == ["דוד", "קל", "דוד", "קול", "דויד", "קולו"]  # prefixes stripped
    assert occ.lemma.tolist() == ["1732", "6963a", "1732", "6963a", "1732", "6963a"]
    assert occ.matres.tolist() == [1, 0, 1, 1, 2, 2]
    assert occ.index.tolist() == [0, 1, 2, 3, 4, 5]  # the Aramaic word and the qere left out


def test_two_ways_marks_the_fuller_spelling():
    var = two_ways(occurrences(WORDS))
    assert var.form.tolist() == ["דוד", "קל", "דוד", "קול", "דויד"]  # קולו has one spelling
    assert var.full.tolist() == [False, False, False, True, True]
    assert var.form_id.nunique() == 2
    f = flags(WORDS)
    assert f.plene_var.tolist() == [1, 1, 1, 1, 1, 0, 0, 0]
    assert f.plene_full.tolist() == [0, 0, 0, 1, 1, 0, 0, 0]


def test_the_gap_and_the_shuffle_inside_each_form():
    full = np.array([True, False, True, True, False, False])
    late = np.array([True, True, True, False, False, False])
    assert full_gap(full, late) == pytest.approx(2 / 3 - 1 / 3)
    assert full_gap(full, np.zeros(6, bool)) == 0.0
    group = np.array([1, 1, 2, 2, 2, 2])
    rng = np.random.default_rng(0)
    seen = set()
    for _ in range(50):
        s = shuffled(late, group, rng)
        assert s[:2].sum() == 2 and s[2:].sum() == 1  # each form keeps its late occurrences
        seen.add(tuple(s))
    assert len(seen) > 1


def test_tables_and_known_answers():
    var = two_ways(occurrences(WORDS))
    var["book_id"] = [GEN, GEN, GEN, CHR, CHR]
    t = tables(var, {GEN}, {CHR})
    david = t["lemmas"].set_index("lemma").loc["1732"]
    assert (david.spare, david.fuller, david.n, david.full) == ("דוד", "דויד", 3, 1)
    assert (david.early_n, david.early_full, david.late_n, david.late_full) == (2, 0, 1, 1)
    assert t["books"].set_index("book_id").loc[CHR].tolist() == [2, 2]
    forms = t["forms"]
    full = forms[forms.form == "דויד"][["full", "n", "early", "late"]].iloc[0]
    assert full.tolist() == [1, 1, 0, 1]
    known = known_answers(
        [{"lemma": "1732", "books": ["Gen"], "side": "spare"},
         {"lemma": "1732", "books": ["1Chr"], "side": "full"},
         {"lemma": "1732", "books": ["Ps"], "side": "spare"},    # no occurrence: does not hold
         {"lemma": "1732", "full": 1}, {"lemma": "6963a", "full": 5}],
        t["lemma_books"],
    )  # fmt: skip
    assert [k["holds"] for k in known] == [True, True, False, True, False]
    assert known[0]["share"] == 0.0 and known[3]["expected"] == 1 and known[4]["full"] == 1


def test_parallels_count_the_fuller_side():
    occ = occurrences(WORDS)
    changes = pd.DataFrame({
        "a": [0, 1, 0, 0], "b": [2, 1, 1, 2], "a_book": [GEN, GEN, GEN, GEN],
        "b_book": [CHR, CHR, CHR, CHR],
        "a_idx": pd.array([0, 0, 1, 1], dtype="Int64"),
        "b_idx": pd.array([0, 0, 1, None], dtype="Int64"),
        "op": ["spelling", "same", "spelling", "omitted"],
    })  # fmt: skip
    # David to דויד, David to David (no difference), קל to קול; an omitted word has no partner
    p = parallels(changes, occ, {GEN}, {CHR}, 2)
    assert p["pairs"] == 2 and p["by_books"] == [
        {"a_book": GEN, "b_book": CHR, "pairs": 2, "a_fuller": 0, "b_fuller": 2}
    ]
    assert p["synoptic"]["later_fuller"] == 2 and p["synoptic"]["tested"]
    assert not parallels(changes, occ, {GEN}, {CHR}, 3)["synoptic"]["tested"]  # too few to test
    back = parallels(changes.rename(columns={"a": "b", "b": "a", "a_idx": "b_idx", "b_idx": "a_idx",
                                             "a_book": "b_book", "b_book": "a_book"}),
                     occ, {GEN}, {CHR}, 2)  # fmt: skip
    assert back["synoptic"]["later_fuller"] == 2  # Chronicles on side A is still the later side


def toy(tmp_path):
    proc = tmp_path / "processed"
    proc.mkdir()
    rows = []
    for v in range(6):   # Genesis: David spare, the voice spare but once
        voice = "קוֹל" if v == 0 else "קֹל"
        rows += [(v, 0, "1732", "דָּוִד", "HNp"), (v, 1, "6963 a", voice, "HNcmsa")]
    for v in range(6, 12):   # Chronicles: both full
        rows += [(v, 0, "1732", "דָּוִיד", "HNp"), (v, 1, "6963 a", "קוֹל", "HNcmsa")]
    words(rows).to_parquet(proc / "words.parquet")
    pd.DataFrame({"verse_id": range(12), "book_id": [GEN] * 6 + [CHR] * 6}).to_parquet(
        proc / "verses.parquet"
    )
    cfg = load_config()
    cfg["paths"] = {**cfg["paths"], "data_processed": str(proc),
                    "artifacts": str(tmp_path / "artifacts")}  # fmt: skip
    cfg["spelling"] = {
        **cfg["spelling"], "shuffles": 199, "parallel_min": 2,
        "known": [{"lemma": "1732", "books": ["Gen"], "side": "spare"},
                  {"lemma": "1732", "books": ["1Chr"], "side": "full"},
                  {"lemma": "1732", "full": 5}],
    }  # fmt: skip
    return cfg


def test_run(tmp_path):
    cfg = toy(tmp_path)
    out = run_spelling(cfg, log=lambda _: None).parent
    meta = json.loads((out / "spelling.meta.json").read_text("utf-8"))
    assert (meta["words"], meta["two_ways"], meta["occurrences"], meta["full"]) == (24, 2, 24, 13)
    c = meta["claim"]
    assert c["early_full"] == pytest.approx(1 / 12, abs=1e-4) and c["late_full"] == 1.0
    assert c["holds"] and c["p"] <= 0.05 and c["forms_both"] == 2
    assert meta["rest"]["occurrences"] == 12  # without David, the lemma of the known answers
    assert [k["holds"] for k in meta["known"]] == [True, True, False] and not meta["known_holds"]
    assert meta["parallels"] is None  # no `bsim diffs` run
    lemmas = pd.read_parquet(out / "lemmas.parquet")
    assert lemmas.lemma.tolist() == ["1732", "6963a"] and lemmas.late_full.tolist() == [6, 6]
    assert len(pd.read_parquet(out / "lemma_books.parquet")) == 4

    # with the aligned changes of parallel verses: Chronicles the fuller side
    diffs = tmp_path / "artifacts" / "diffs"
    diffs.mkdir()
    pd.DataFrame({
        "a": [1, 2], "b": [7, 8], "a_book": [GEN, GEN], "b_book": [CHR, CHR],
        "a_idx": pd.array([0, 1], dtype="Int64"), "b_idx": pd.array([0, 1], dtype="Int64"),
        "op": ["spelling", "spelling"],
    }).to_parquet(diffs / "changes.parquet")  # fmt: skip
    cfg["dating"] = {**cfg["dating"], "synoptic": {**cfg["dating"]["synoptic"], "a": ["Gen"]}}
    run_spelling(cfg, log=lambda _: None)
    syn = json.loads((out / "spelling.meta.json").read_text("utf-8"))["parallels"]["synoptic"]
    assert (syn["pairs"], syn["later_fuller"], syn["tested"]) == (2, 2, True)

    cfg["spelling"]["known"] = [{"lemma": "1732", "books": ["Nowhere"], "side": "full"}]
    with pytest.raises(RuntimeError, match="unknown book"):
        run_spelling(cfg, log=lambda _: None)


def test_the_dating_feature():
    assert "plene_share" in FEATURES and RATES["plene_share"] == ("plene_full", "plene_var")
    f = word_flags(WORDS, set(), plene=flags(WORDS))
    # the Aramaic word is no word of the profile; the qere is a word, but not a spelling
    assert f.plene_var.tolist() == [1, 1, 1, 1, 1, 0, 0] and f.plene_full.sum() == 2
    assert word_flags(WORDS, set()).plene_var.sum() == 0  # not given: the feature at its prior
    # adopted by the rule fixed before measuring (D169): no check was worse with it
    feats, gram = model_features(load_config()["dating"])
    assert "plene_share" in feats and "plene_share" in gram


@pytest.fixture
def client(built):
    cfg, _ = built
    return TestClient(create_app(cfg, encoder=fixture_encoder, log=lambda _: None))


def test_spelling_endpoint(client):
    r = client.get("/api/spelling").json()
    assert (r["two_ways"], r["occurrences"], r["full"], r["lemmas"]) == (2, 10, 7, 2)
    assert r["claim"]["holds"] and r["claim"]["late_full"] == 1.0 and r["rest"]["p"] == 0.04
    assert [(k["lemma"], k["holds"], k["book_ids"]) for k in r["known"]] == [
        ("7225", True, [GEN]), ("430", False, [])
    ]  # fmt: skip
    assert (r["known"][0]["spare"], r["known"][0]["fuller"]) == ("ראשת", "ראשית")
    assert r["known"][1]["expected"] == 5 and not r["known_holds"]
    assert r["synoptic"]["later_fuller"] == 21 and r["parallel_pairs"] == 25
    assert r["parallels"] == [
        {"a_book": 0, "b_book": 1, "pairs": 25, "a_fuller": 4, "b_fuller": 21}
    ]
    assert r["books"] == [{"book_id": 0, "n": 7, "full": 4}, {"book_id": 1, "n": 3, "full": 3}]
    assert GEN in r["early"] and CHR in r["late"] and r["gap_min"] >= 1


def test_spelling_lemmas(client, built):
    r = client.get("/api/spelling/lemmas").json()
    assert r["total"] == 2 and [x["lemma"] for x in r["items"]] == ["430", "7225"]
    assert r["items"][1]["late_full"] == 3 and r["order"] == "n"
    assert [x["lemma"] for x in client.get("/api/spelling/lemmas", params={"q": "ראשית"}).json()[
        "items"]] == ["7225"]  # fmt: skip
    assert client.get("/api/spelling/lemmas", params={"q": "אלהם"}).json()["total"] == 1
    assert client.get("/api/spelling/lemmas", params={"q": "שלום"}).json()["total"] == 0
    # by the gap: a lemma needs occurrences on both sides
    assert client.get("/api/spelling/lemmas", params={"order": "gap"}).json()["total"] == 0
    cfg, _ = built
    low = {**cfg, "serve": {**cfg["serve"], "spelling": {"gap_min": 2}}}
    c = TestClient(create_app(low, encoder=fixture_encoder, log=lambda _: None))
    assert [x["lemma"] for x in c.get("/api/spelling/lemmas", params={"order": "gap"}).json()[
        "items"]] == ["7225"]  # fmt: skip
    assert client.get("/api/spelling/lemmas", params={"order": "abc"}).status_code == 422


def test_spelling_lemma(client):
    r = client.get("/api/spelling/lemma/7225").json()
    assert (r["spare"], r["fuller"], r["n"], r["full"]) == ("ראשת", "ראשית", 5, 3)
    assert [(f["form"], f["full"], f["n"], f["late"]) for f in r["forms"]] == [
        ("ראשת", False, 2, 0), ("ראשית", True, 3, 3)
    ]  # fmt: skip
    assert r["books"] == [{"book_id": 0, "n": 2, "full": 0}, {"book_id": 1, "n": 3, "full": 3}]
    none = client.get("/api/spelling/lemma/999").json()  # written one way: an empty answer
    assert none["n"] == 0 and none["forms"] == [] and none["spare"] is None


def test_spelling_export_and_findings(client):
    r = client.get("/api/export/spelling-lemmas.csv")
    assert r.status_code == 200
    head, *rows = r.text.lstrip("\ufeff").strip().splitlines()
    assert len(rows) == 2 and {"lemma", "spare", "fuller", "late_full"} <= set(head.split(","))
    found = {f["key"]: f for f in client.get("/api/findings").json()["items"]}
    assert found["spelling"]["verdict"] == "holds"
    assert found["spelling"]["values"]["late"] == 1.0 and found["spelling"]["values"]["forms"] == 2
    assert found["spelling_known"]["verdict"] == "fails"
    assert found["spelling_known"]["values"] == {"found": 1, "of": 2}
    assert found["spelling_parallels"]["values"] == {"later": 21, "of": 25, "p": 0.0009}


def test_spelling_without_the_stage_and_on_a_public_server(built):
    import sqlite3

    cfg, db = built
    pub = {**cfg, "serve": {**cfg["serve"], "personal": False}}
    c = TestClient(create_app(pub, encoder=fixture_encoder, log=lambda _: None))
    assert c.get("/api/spelling").status_code == 200  # the text's own spellings: nothing personal
    assert c.get("/api/spelling/lemmas").json()["total"] == 2
    conn = sqlite3.connect(db)
    for t in ("spelling_forms", "spelling_lemmas", "spelling_books", "spelling_lemma_books"):
        conn.execute(f"DELETE FROM {t}")
    meta = json.loads(conn.execute("SELECT value FROM meta WHERE key = 'stages_run'").fetchone()[0])
    conn.execute("UPDATE meta SET value = ? WHERE key = 'stages_run'",
                 (json.dumps([s for s in meta if s != "spelling"]),))  # fmt: skip
    conn.execute("DELETE FROM meta WHERE key = 'spelling'")
    conn.commit()
    conn.close()
    c = TestClient(create_app(cfg, encoder=fixture_encoder, log=lambda _: None))
    for path in ("/api/spelling", "/api/spelling/lemmas", "/api/spelling/lemma/7225"):
        r = c.get(path)
        assert r.status_code == 503 and r.json()["detail"]["code"] == "stage_missing"
    assert "spelling" not in {f["key"] for f in c.get("/api/findings").json()["items"]}
