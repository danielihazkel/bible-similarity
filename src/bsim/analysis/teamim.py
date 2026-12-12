"""The accents verse by verse, the rare ones, and neighbours by chant (DESIGN.md §16.96).

`bsim teamim` names the accents of every word of the display text (`text.teamim`) and writes:

    teamim/verses.parquet    verse_id, system (prose | poetic), n (accents), seq (their names
                             in order, space-joined)
    teamim/accents.parquet   system, accent, kind (disjunctive | conjunctive), n, verses, books,
                             rare (written at most `teamim.rare_max` times in its system)
    teamim/books.parquet     book_id, system, accent, n
    teamim/rare.parquet      every word of a rare accent: system, accent, verse_id, display_idx,
                             word
    teamim/topk.parquet      the mode `teamim.system` (bm25_teamim): each verse's neighbours by
                             chant, in the top-k schema of `artifacts/topk/`. BM25 over runs of
                             1..max_n accents, the two systems apart. Its own mode: not fused,
                             and kept in this stage's folder, so no other stage reads it

Three things are fixed in config before the first run. The known answers: the tradition's counts
of the rare accents, with the verses where the source lists them. The claim: verses chanted
alike are built alike. For every verse of at least `min_accents` accents, its first `top`
neighbours by chant are looked for among its first `syntax_top` neighbours by clause shape
(`bm25_syntax`, §16.26); the null replaces each neighbour by a random verse of the same system
with the same number of accents, so a likeness of length alone is not counted. And the mode is
scored on the dev split beside the other form-only lists; it is not expected to find parallels.
"""

from __future__ import annotations

import time
from collections import Counter
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from bsim.analysis.stats import empirical_p
from bsim.config import config_hash, resolve_path, write_meta
from bsim.lexical import bm25
from bsim.retrieve.filters import apply_filters
from bsim.text import teamim as tm
from bsim.text.accents import poetic

Log = Callable[[str], None]


def read_verses(verses: pd.DataFrame) -> pd.DataFrame:
    """verse_id, system, n, seq (list) and the accents word by word (`words`)."""
    rows = []
    for vid, osis, chapter, verse, toks in zip(
        verses.verse_id, verses.osis, verses.chapter, verses.verse, verses.display_tokens,
        strict=True,
    ):  # fmt: skip
        is_poetic = poetic(str(osis).split(".")[0], int(chapter), int(verse))
        words = tm.word_accents([str(t) for t in toks], is_poetic)
        seq = [a for w in words for a in w]
        rows.append((int(vid), tm.system_of(is_poetic), len(seq), seq, words))
    return pd.DataFrame(rows, columns=["verse_id", "system", "n", "seq", "words"])


def tables(read: pd.DataFrame, verses: pd.DataFrame, rare_max: int) -> dict[str, pd.DataFrame]:
    book_of = dict(zip(verses.verse_id, verses.book_id, strict=True))
    tokens = dict(zip(verses.verse_id, verses.display_tokens, strict=True))
    n: Counter = Counter()
    in_verses: Counter = Counter()
    by_book: Counter = Counter()
    for vid, system, seq in zip(read.verse_id, read.system, read.seq, strict=True):
        for a in seq:
            n[system, a] += 1
            by_book[book_of[vid], system, a] += 1
        for a in set(seq):
            in_verses[system, a] += 1
    books_with: Counter = Counter((s, a) for _, s, a in by_book)
    accents = pd.DataFrame(
        [
            {
                "system": s,
                "accent": a,
                "kind": tm.kind(a, s),
                "n": n[s, a],
                "verses": in_verses[s, a],
                "books": books_with[s, a],
                "rare": int(n[s, a] <= rare_max),
            }
            for s in tm.SYSTEMS
            for a in tm.names(s)
            if n[s, a]
        ],
        columns=["system", "accent", "kind", "n", "verses", "books", "rare"],
    )
    is_rare = {(r.system, r.accent) for r in accents.itertuples() if r.rare}
    rare = [
        {"system": s, "accent": a, "verse_id": vid, "display_idx": i, "word": str(tokens[vid][i])}
        for vid, s, words in zip(read.verse_id, read.system, read.words, strict=True)
        for i, w in enumerate(words)
        for a in w
        if (s, a) in is_rare
    ]
    return {
        "verses": pd.DataFrame(
            {
                "verse_id": read.verse_id,
                "system": read.system,
                "n": read.n.astype(np.int32),
                "seq": [" ".join(s) for s in read.seq],
            }
        ),
        "accents": accents,
        "books": pd.DataFrame(
            [
                {"book_id": int(b), "system": s, "accent": a, "n": c}
                for (b, s, a), c in by_book.items()
            ],
            columns=["book_id", "system", "accent", "n"],
        ).sort_values(["system", "accent", "book_id"], ignore_index=True),
        "rare": pd.DataFrame(
            rare, columns=["system", "accent", "verse_id", "display_idx", "word"]
        ),
    }


def known_answers(
    known: list[dict[str, Any]], read: pd.DataFrame, verses: pd.DataFrame
) -> list[dict[str, Any]]:
    """Each known count against the text: the number, and the verses where the source lists
    them (`missing`: listed but not found here; `extra`: found here but not listed)."""
    ref_of = dict(zip(verses.verse_id, verses.ref, strict=True))
    out = []
    for k in known:
        want = set(k["accents"])
        sel = read[read.system == k["system"]]
        found = [
            (int(vid), sum(a in want for a in seq))
            for vid, seq in zip(sel.verse_id, sel.seq, strict=True)
            if want & set(seq)
        ]
        n = sum(c for _, c in found)
        here = {ref_of[v] for v, _ in found}
        listed = k.get("verses")
        missing = sorted(set(listed) - here) if listed else []
        extra = sorted(here - set(listed)) if listed else []
        out.append(
            {
                "accents": list(k["accents"]),
                "system": k["system"],
                "expected": int(k["n"]),
                "n": int(n),
                "listed": len(listed) if listed else None,
                "missing": missing,
                "extra": extra,
                "holds": n == int(k["n"]) and not missing and not extra,
            }
        )
    return out


def mode_tokens(read: pd.DataFrame, n_verses: int, max_n: int) -> list[list[str]]:
    tokens: list[list[str]] = [[] for _ in range(n_verses)]
    for vid, system, seq in zip(read.verse_id, read.system, read.seq, strict=True):
        tokens[int(vid)] = tm.ngram_tokens(seq, system, max_n)
    return tokens


def mode_list(tokens: list[list[str]], tc: dict[str, Any], rc: dict[str, Any]) -> pd.DataFrame:
    """The verses' neighbours by chant, in the top-k schema (`retrieve.topk`)."""
    from bsim.retrieve.topk import get_device, sparse_scorer, topk_chunks, topk_frame

    index = bm25.build_bm25(tokens, [np.ones(len(t)) for t in tokens], tc["k1"], tc["b"])
    device = get_device(rc["device"])
    idx, score = topk_chunks(sparse_scorer(index), len(tokens), rc["k"], rc["chunk_size"], device)
    return topk_frame(idx, score, drop_nonpositive=True)


def int_list(df: pd.DataFrame) -> pd.DataFrame:
    """A top-k frame with integer `src` / `tgt` verse ids."""
    from bsim.retrieve.topk import parse_verse_ids

    return pd.DataFrame(
        {
            "src": parse_verse_ids(df.src_id),
            "tgt": parse_verse_ids(df.tgt_id),
            "rank": df["rank"].to_numpy(),
            "score": df.score.to_numpy(),
        }
    )


def claim(
    chant: pd.DataFrame,
    syntax: pd.DataFrame,
    n_accents: np.ndarray,
    system: np.ndarray,
    cc: dict[str, Any],
) -> dict[str, Any]:
    """Share of the first neighbours by chant that are also neighbours by clause shape, against
    neighbours replaced by random verses of the same system and number of accents. `chant` and
    `syntax`: neighbour-filtered lists with integer `src`, `tgt`, `rank`."""
    n = len(n_accents)
    top = chant[(chant["rank"] <= cc["top"]) & (n_accents[chant.src] >= cc["min_accents"])]
    src, tgt = top.src.to_numpy(np.int64), top.tgt.to_numpy(np.int64)
    syn = syntax[syntax["rank"] <= cc["syntax_top"]]
    keys = np.unique(syn.src.to_numpy(np.int64) * n + syn.tgt.to_numpy(np.int64))

    def share(t: np.ndarray) -> float:
        if not len(src) or not len(keys):
            return 0.0
        want = src * n + t
        at = np.minimum(np.searchsorted(keys, want), len(keys) - 1)
        return float((keys[at] == want).mean())

    observed = share(tgt)
    # verses grouped by (system, number of accents): a neighbour is redrawn inside its group
    code = np.unique(n_accents.astype(np.int64) * 2 + (system == "poetic"), return_inverse=True)[1]
    order = np.argsort(code, kind="stable")
    start = np.searchsorted(code[order], np.arange(code.max() + 2))
    lo, size = start[code[tgt]], (start[1:] - start[:-1])[code[tgt]]
    rng = np.random.default_rng(cc["seed"])
    null = np.array(
        [share(order[lo + rng.integers(0, size)]) for _ in range(int(cc["shuffles"]))]
    )
    p = empirical_p(observed, null)
    return {
        "verses": int(len(np.unique(src))),
        "pairs": int(len(src)),
        "shared": round(observed, 4),
        "null_mean": round(float(null.mean()), 4) if len(null) else None,
        "null_max": round(float(null.max()), 4) if len(null) else None,
        "p": p,
        "holds": bool(p <= cc["alpha"]),
        "top": int(cc["top"]),
        "syntax_top": int(cc["syntax_top"]),
        "min_accents": int(cc["min_accents"]),
    }


def evaluate(cfg: dict[str, Any], lists: dict[str, pd.DataFrame]) -> dict[str, Any] | None:
    """Dev-split metrics of the mode and the lists it stands beside, by the Sefaria gold."""
    from bsim.eval.report import EvalContext

    proc = resolve_path(cfg, "data_processed")
    if not (proc / "links.parquet").exists():
        return None
    ctx = EvalContext.load(cfg, "dev")
    return {
        name: {k: round(float(v), 4) for k, v in ctx.score("verse", df).items()}
        for name, df in lists.items()
    }


def run_teamim(cfg: dict[str, Any], log: Log = print) -> Path:
    from bsim.retrieve.topk import read_topk

    tc, rc = cfg["teamim"], cfg["retrieval"]
    proc, art = resolve_path(cfg, "data_processed"), resolve_path(cfg, "artifacts")
    out = art / "teamim"
    t0 = time.perf_counter()
    verses = pd.read_parquet(
        proc / "verses.parquet",
        columns=["verse_id", "book_id", "chapter", "verse", "ref", "osis", "display_tokens"],
    ).sort_values("verse_id", ignore_index=True)
    refs = set(verses.ref)
    for k in tc["known"]:
        if k["system"] not in tm.SYSTEMS or not set(k["accents"]) <= set(tm.names(k["system"])):
            raise RuntimeError(f"teamim.known: unknown accent or system in {k['accents']!r}")
        for ref in k.get("verses") or []:
            if ref not in refs:
                raise RuntimeError(f"teamim.known: unknown verse {ref!r}")

    read = read_verses(verses)
    tabs = tables(read, verses, int(tc["rare_max"]))
    acc = tabs["accents"]
    log(
        f"{len(read)} verses ({int((read.system == 'poetic').sum())} poetic), "
        f"{int(read.n.sum())} accents; {int(acc.rare.sum())} rare accents, "
        f"{len(tabs['rare'])} words"
    )
    known = known_answers(tc["known"], read, verses)
    log(f"known: {sum(k['holds'] for k in known)} of {len(known)}")

    n = len(verses)
    topk = mode_list(mode_tokens(read, n, int(tc["max_n"])), tc, rc)
    window = rc["neighbor_window"]
    book_id, chapter = verses.book_id.to_numpy(), verses.chapter.to_numpy()
    chant = apply_filters(int_list(topk), book_id, chapter, {"neighbors"}, window)
    lists = {tc["system"]: int_list(topk)}
    cl = None
    for name in dict.fromkeys(["bm25_syntax", *tc["eval_systems"]]):
        path = art / "topk" / "verse" / f"{name}.parquet"
        if not path.exists():
            log(f"  {path} missing (`bsim lexical-topk`): left out")
            continue
        df = read_topk(path)
        if name in tc["eval_systems"]:
            lists[name] = df
        if name == "bm25_syntax":
            syntax = apply_filters(df, book_id, chapter, {"neighbors"}, window)
            cl = claim(chant, syntax, read.n.to_numpy(), read.system.to_numpy(), tc["claim"])
            log(
                f"chanted alike, built alike: {cl['shared']} of the neighbours shared, "
                f"{cl['null_mean']} by length alone, p {cl['p']:.4g}"
            )
    ev = evaluate(cfg, lists)

    out.mkdir(parents=True, exist_ok=True)
    for name, df in tabs.items():
        df.to_parquet(out / f"{name}.parquet", index=False)
    topk.to_parquet(out / "topk.parquet", index=False)
    prose = read[read.system == "prose"]
    meta = {
        "config_hash": config_hash(cfg, "teamim", "retrieval"),
        "built_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "verses": int(n),
        "poetic": int((read.system == "poetic").sum()),
        "accents": int(read.n.sum()),
        "rare": int(acc.rare.sum()),
        "rare_words": int(len(tabs["rare"])),
        "rare_max": int(tc["rare_max"]),
        # prose verses written with two sets of accents (the Decalogue's two chants): both read
        "double": int(sum(seq.count("etnahta") > 1 for seq in prose.seq)),
        "sequences": int(read.seq.map(tuple).nunique()),
        "system": tc["system"],
        "max_n": int(tc["max_n"]),
        "k": int(rc["k"]),
        "rows": int(len(topk)),
        "claim": cl,
        "eval": ev,
        "known": known,
        "known_holds": all(k["holds"] for k in known),
        "shared": [
            {"system": s, "sign": sign, "accents": list(names), "told_apart": apart}
            for s, sign, names, apart in tm.SHARED
        ],
        "seconds": round(time.perf_counter() - t0, 1),
    }
    write_meta(out / "teamim.meta.json", meta)
    side = {k: meta[k] for k in ("system", "config_hash", "built_at", "k", "rows", "max_n")}
    write_meta(out / "topk.meta.json", {"unit_type": "verse", "kind": "sparse", **side})
    log(f"done: {meta['accents']} accents, {meta['rows']} list rows ({meta['seconds']} s) -> {out}")
    return out / "verses.parquet"
