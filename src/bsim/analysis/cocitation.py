"""`bsim cocited`: verses that one rabbinic passage cites together (DESIGN.md §16.94).

- **Passages.** Sefaria's links (CC BY 4.0) between a rabbinic passage and a verse, as `bsim
  reception` reads them (its corpora and its rules: §16.77), and the midrashim of
  `cocited.midrash` as a fifth corpus of this stage only. A passage is what Sefaria cites
  (Berakhot 2a:1, Mishnah Yoma 8:9, Bereshit Rabbah 61:4). One that cites more than `max_verses`
  verses is a list of proofs and is left out.
- **Pairs.** Two verses of one passage, unordered; a verse's neighbours (the same book, within
  `retrieval.neighbor_window`: a passage that quotes on) are not a pair. A pair's weight is the
  passages that cite both, and the corpora they are of.
- **The claim, fixed in advance.** The rabbis read together what is alike: the share of the pairs
  where either verse has the other in its fused list (`top_k`) is higher than when the verses are
  shuffled over the citations, which keeps each passage's size and each verse's number of
  citations. Reported beside it, a stricter shuffle inside each book, which keeps the books each
  passage cites as well. **Known:** every pair of `known` is found.
- **A gold, reported only.** The pairs between books as a gold of the dev split (the Sefaria rule
  of the two books), at each of `gold_min_passages`: the final lists scored on it and on
  Sefaria's, and how many of its pairs Sefaria links too. It never trains a model
  (`train.pairs.REPORT_ONLY`).

Writes `artifacts/cocited/`: `pairs.parquet` (`pair_id, a, b, a_book, b_book, same_book,
same_chapter, passages, corpora, mishnah, tosefta, bavli, yerushalmi, midrash, fused_rank,
sefaria, known`; the most cited first), `passages.parquet` (`pair_id, corpus, cite, cite_he, url`)
and `cocited.meta.json`.
"""

from __future__ import annotations

import json
import re
import time
from collections.abc import Callable
from datetime import UTC, datetime
from itertools import combinations
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from bsim.analysis.reception import cite_he, read_citations, sefaria_url, source_he
from bsim.analysis.stats import empirical_p
from bsim.config import config_hash, resolve_path, write_meta
from bsim.data.canon import BOOKS
from bsim.data.refs import RefIndex

Log = Callable[[str], None]

CORPORA = ("mishnah", "tosefta", "bavli", "yerushalmi", "midrash")
MODES = ("lexical", "semantic", "fused")


def rules(cfg: dict[str, Any]) -> dict[str, Any]:
    """`reception`'s rules with the midrash as one corpus more."""
    rc = cfg["reception"]
    return {**rc, "corpora": {**rc["corpora"], "midrash": cfg["cocited"]["midrash"]}}


def blocks(cit: pd.DataFrame, max_verses: int) -> tuple[pd.DataFrame, dict[int, np.ndarray], int]:
    """The citations of the passages kept (at most `max_verses` verses), sorted by passage, and
    for each size of two or more the rows of its passages (`n × size`); the passages left out."""
    passage = cit.groupby(["corpus", "cite"], sort=False).ngroup().to_numpy()
    size = np.bincount(passage)
    keep = size[passage] <= max_verses
    kept = cit[keep].assign(passage=passage[keep]).sort_values(
        ["passage", "verse_id"], kind="stable", ignore_index=True
    )  # fmt: skip
    p = kept.passage.to_numpy()
    start = np.flatnonzero(np.r_[True, p[1:] != p[:-1]])
    length = np.diff(np.r_[start, len(p)])
    out = {
        int(s): start[length == s][:, None] + np.arange(s)[None, :]
        for s in np.unique(length)
        if s >= 2
    }
    return kept, out, int((size > max_verses).sum())


def pair_keys(
    v: np.ndarray, rows: dict[int, np.ndarray], book: np.ndarray, window: int
) -> np.ndarray:
    """The distinct pairs of the passages whose verses are `v` (by row), as `a * n + b` with
    a < b; a verse with itself or with a neighbour is no pair."""
    n = len(book)
    out = []
    for s, idx in rows.items():
        m = v[idx]
        for i, j in combinations(range(s), 2):
            a, b = np.minimum(m[:, i], m[:, j]), np.maximum(m[:, i], m[:, j])
            ok = (a != b) & ~((book[a] == book[b]) & (b - a <= window))
            out.append(a[ok].astype(np.int64) * n + b[ok])
    return np.unique(np.concatenate(out)) if out else np.zeros(0, np.int64)


def shuffled(v: np.ndarray, group: np.ndarray | None, rng: np.random.Generator) -> np.ndarray:
    """The verses dealt again over the rows: over all of them, or inside each `group`."""
    if group is None:
        return v[rng.permutation(len(v))]
    out = np.empty_like(v)
    out[np.argsort(group, kind="stable")] = v[np.lexsort((rng.random(len(v)), group))]
    return out


def pair_table(kept: pd.DataFrame, book: np.ndarray, chapter: np.ndarray, window: int
               ) -> tuple[pd.DataFrame, pd.DataFrame]:  # fmt: skip
    """The pairs with their weights, the most cited first, and each pair's passages."""
    two = kept[["passage", "corpus", "title", "cite", "verse_id"]]
    m = two.merge(two[["passage", "verse_id"]], on="passage", suffixes=("", "_b"))
    m = m[m.verse_id < m.verse_id_b].rename(columns={"verse_id": "a", "verse_id_b": "b"})
    a, b = m.a.to_numpy(), m.b.to_numpy()
    m = m[~((book[a] == book[b]) & (b - a <= window))]
    cols = ["a", "b", "passages", "corpora", *CORPORA]
    if m.empty:
        extra = ["a_book", "b_book", "same_book", "same_chapter"]
        return pd.DataFrame(columns=["pair_id", *cols, *extra], dtype=int), pd.DataFrame(
            columns=["pair_id", "corpus", "title", "cite"]
        )
    by = m.groupby(["a", "b"])
    pairs = by.agg(passages=("passage", "nunique"), corpora=("corpus", "nunique")).reset_index()
    per = m.pivot_table(index=["a", "b"], columns="corpus", values="passage", aggfunc="nunique",
                        fill_value=0).reindex(columns=list(CORPORA), fill_value=0)  # fmt: skip
    pairs = pairs.merge(per.reset_index(), on=["a", "b"])
    pairs = pairs.sort_values(
        ["passages", "corpora", "a", "b"], ascending=[False, False, True, True], ignore_index=True
    )
    pairs.insert(0, "pair_id", range(1, len(pairs) + 1))
    order = {c: i for i, c in enumerate(CORPORA)}
    src = m.merge(pairs[["pair_id", "a", "b"]], on=["a", "b"])
    src = src[["pair_id", "corpus", "title", "cite"]]
    src = src.drop_duplicates().assign(o=lambda d: d.corpus.map(order))
    src = src.sort_values(["pair_id", "o", "cite"], ignore_index=True).drop(columns="o")
    a, b = pairs.a.to_numpy(), pairs.b.to_numpy()
    pairs["a_book"], pairs["b_book"] = book[a], book[b]
    pairs["same_book"] = (book[a] == book[b]).astype(int)
    pairs["same_chapter"] = ((book[a] == book[b]) & (chapter[a] == chapter[b])).astype(int)
    return pairs.astype({c: int for c in cols}), src


def fused_ranks(path: Path, top_k: int, n: int) -> pd.Series:
    """pair key -> the better rank of the two verses' fused lists, within `top_k`."""
    from bsim.retrieve.topk import read_topk

    df = read_topk(path)
    df = df[df["rank"] <= top_k]
    lo, hi = np.minimum(df.src, df.tgt).to_numpy(), np.maximum(df.src, df.tgt).to_numpy()
    key = lo.astype(np.int64) * n + hi
    return pd.Series(df["rank"].to_numpy(), index=key).groupby(level=0).min()


def gold_links(pairs: pd.DataFrame, split_of_book: dict[int, str]) -> pd.DataFrame:
    """The pairs between books as a gold: `src_vid, tgt_vid, passages, split`, both directions,
    the split by the Sefaria rule of the two books."""
    p = pairs[pairs.same_book == 0]
    sa, sb = p.a_book.map(split_of_book), p.b_book.map(split_of_book)
    split = np.where((sa == "test") | (sb == "test"), "test",
                     np.where((sa == "dev") | (sb == "dev"), "dev", "train"))  # fmt: skip
    fwd = pd.DataFrame({"src_vid": p.a, "tgt_vid": p.b, "passages": p.passages, "split": split})
    back = fwd.rename(columns={"src_vid": "tgt_vid", "tgt_vid": "src_vid"})
    return pd.concat([fwd, back[fwd.columns]], ignore_index=True)


def score_gold(cfg: dict[str, Any], links: pd.DataFrame, log: Log) -> dict[str, Any] | None:
    """The final verse lists on the dev gold at each of `gold_min_passages`, beside Sefaria's."""
    from bsim.eval.metrics import evaluate_system
    from bsim.eval.openbible import gold_of, overlap
    from bsim.eval.report import EvalContext, ranked_lists
    from bsim.retrieve.fusion import final_systems

    proc, art = resolve_path(cfg, "data_processed"), resolve_path(cfg, "artifacts")
    if not (proc / "links.parquet").exists():
        log("no links.parquet: the gold is not scored")
        return None
    ctx = EvalContext.load(cfg, "dev")
    sef, ev = ctx.gold("verse"), cfg["eval"]
    systems = final_systems(cfg, "verse")
    ranked = {}
    for mode in MODES:
        f = art / "topk" / "verse" / f"{systems[mode]}.parquet"
        if not f.exists():
            log(f"{f} missing: the gold is not scored")
            return None
        ranked[mode] = ranked_lists(ctx.filter("verse", ctx.read(f, "verse")))
    key = f"ndcg@{ev['rank_k']}"
    out: dict[str, Any] = {
        "split": "dev",
        "systems": {m: systems[m] for m in MODES},
        "sefaria": {m: evaluate_system(ranked[m], sef, ev["ks"], ev["rank_k"]) for m in MODES},
        "sefaria_pairs": sum(map(len, sef.values())),
        "at": {},
    }
    for least in cfg["cocited"]["gold_min_passages"]:
        gold = gold_of(links[links.passages >= least], "dev")
        n = sum(map(len, gold.values()))
        res = {m: evaluate_system(ranked[m], gold, ev["ks"], ev["rank_k"]) for m in MODES}
        out["at"][str(least)] = {
            "pairs": n, "queries": len(gold), "results": res,
            "also_sefaria": round(overlap(gold, sef) / n, 4) if n else None,
        }  # fmt: skip
        log(
            f"gold, {least}+ passages: {n} directed dev pairs over {len(gold)} verses; {key} "
            + ", ".join(f"{m} {res[m].get(key, float('nan')):.3f}" for m in MODES)
        )
    return out


def run_cocited(cfg: dict[str, Any], log: Log = print) -> Path:
    cc = cfg["cocited"]
    raw, proc, art = (resolve_path(cfg, k) for k in ("data_raw", "data_processed", "artifacts"))
    t0 = time.perf_counter()
    from bsim.retrieve.fusion import final_systems

    fused = art / "topk" / "verse" / f"{final_systems(cfg, 'verse')['fused']}.parquet"
    if not fused.exists():
        raise RuntimeError(f"{fused} missing; run the pipeline up to `bsim fuse` first")
    verses = pd.read_parquet(proc / "verses.parquet", columns=["verse_id", "book_id", "chapter",
                                                               "verse"])  # fmt: skip
    verses = verses.sort_values("verse_id")
    index = RefIndex(verses)
    n = int(verses.verse_id.max()) + 1
    book = np.full(n, -1, np.int64)
    chapter = np.zeros(n, np.int64)
    book[verses.verse_id.to_numpy()] = verses.book_id.to_numpy()
    chapter[verses.verse_id.to_numpy()] = verses.chapter.to_numpy()
    window = int(cfg["retrieval"]["neighbor_window"])

    pattern = re.compile(cfg["sources"]["sefaria"]["links_regex"])
    paths = sorted(p for p in (raw / "sefaria" / "links").glob("*.csv")
                   if pattern.match(f"links/{p.name}"))  # fmt: skip
    cit, _ = read_citations(paths, rules(cfg), index)
    max_verses = int(cc["max_verses"])
    kept, rows, long_passages = blocks(cit, max_verses)
    pairs, src = pair_table(kept, book, chapter, window)
    multi = sum(len(r) for r in rows.values())
    log(
        f"{len(cit)} citations in {cit.groupby(['corpus', 'cite']).ngroups} passages; {multi} cite"
        f" two to {max_verses} verses ({long_passages} cite more, left out): {len(pairs)} pairs"
    )

    # the claim: the pairs in a fused list, against the verses shuffled over the citations
    top_k = int(cc["top_k"])
    ranks = fused_ranks(fused, top_k, n)
    in_list = ranks.index.to_numpy()
    v = kept.verse_id.to_numpy()

    def share(keys: np.ndarray) -> float:
        return float(np.isin(keys, in_list).mean()) if len(keys) else float("nan")

    keys = pair_keys(v, rows, book, window)
    assert len(keys) == len(pairs)
    observed = share(keys)
    rng = np.random.default_rng(int(cc["seed"]))
    reps = int(cc["shuffles"])
    by_book = book[v]
    null = {
        name: np.array([share(pair_keys(shuffled(v, g, rng), rows, book, window))
                        for _ in range(reps)])
        for name, g in (("canon", None), ("book", by_book))
    }  # fmt: skip
    p = {name: empirical_p(observed, x) for name, x in null.items()}
    alpha = float(cc["alpha"])
    holds = bool(observed > null["canon"].mean() and p["canon"] <= alpha)
    log(
        f"pairs in a fused top {top_k}: {observed:.4f}; shuffled over the canon"
        f" {null['canon'].mean():.4f} (p {p['canon']:.4g}), inside each book"
        f" {null['book'].mean():.4f} (p {p['book']:.4g})"
    )

    key = pairs.a.to_numpy(np.int64) * n + pairs.b.to_numpy(np.int64)
    pairs["fused_rank"] = pd.array(ranks.reindex(key).to_numpy(), dtype="Int64")
    sefaria = set()
    if (proc / "links.parquet").exists():
        ln = pd.read_parquet(proc / "links.parquet")
        ln = ln[ln.level == "verse"]
        sefaria = set((np.minimum(ln.src_vid, ln.tgt_vid).to_numpy(np.int64) * n
                       + np.maximum(ln.src_vid, ln.tgt_vid)).tolist())  # fmt: skip
    pairs["sefaria"] = [int(k in sefaria) for k in key.tolist()]

    # known pairs
    at = dict(zip(key.tolist(), range(len(pairs)), strict=True))
    every = cit.groupby(["corpus", "cite"]).verse_id.agg(set)
    known = []
    pairs["known"] = None
    for ref_a, ref_b, where in cc["known"]:
        a, b = sorted((index.resolve(ref_a)[0], index.resolve(ref_b)[0]))
        i = at.get(a * n + b)
        together = int(sum(a in s and b in s for s in every))
        known.append({
            "a": ref_a, "b": ref_b, "where": where, "a_vid": a, "b_vid": b, "found": i is not None,
            "pair_id": None if i is None else int(pairs.pair_id[i]),
            "passages": 0 if i is None else int(pairs.passages[i]),
            "long_only": bool(i is None and together > 0),
        })  # fmt: skip
        if i is not None:
            pairs.loc[i, "known"] = where
    known_holds = all(k["found"] for k in known)
    log(f"known: {sum(k['found'] for k in known)} of {len(known)} found")

    # the gold, reported only
    gold = None
    if (proc / "splits.json").exists():
        splits = json.loads((proc / "splits.json").read_text("utf-8"))["books"]
        split_of_book = {b.book_id: splits[b.sefaria] for b in BOOKS if b.sefaria in splits}
        gold = score_gold(cfg, gold_links(pairs, split_of_book), log)

    src["cite_he"] = [
        (source_he(c) or c) if corpus == "midrash" else cite_he(corpus, title, c)
        for corpus, title, c in zip(src.corpus, src.title, src.cite, strict=True)
    ]
    src["url"] = src.cite.map(sefaria_url)
    lead = (pairs.passages >= int(cc["lead_min_passages"])) & pairs.fused_rank.isna()

    out = art / "cocited"
    out.mkdir(parents=True, exist_ok=True)
    pairs[["pair_id", "a", "b", "a_book", "b_book", "same_book", "same_chapter", "passages",
           "corpora", *CORPORA, "fused_rank", "sefaria", "known"]].to_parquet(
        out / "pairs.parquet", index=False
    )  # fmt: skip
    src[["pair_id", "corpus", "cite", "cite_he", "url"]].to_parquet(
        out / "passages.parquet", index=False
    )
    meta = {
        "config_hash": config_hash(cfg, "cocited", "reception", "sources.sefaria",
                                   "retrieval.neighbor_window"),
        "built_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "citations": len(cit), "passages": int(cit.groupby(["corpus", "cite"]).ngroups),
        "passages_used": multi, "passages_long": long_passages, "pairs": len(pairs),
        "pairs_repeated": int((pairs.passages >= 2).sum()),
        "pairs_between_books": int((pairs.same_book == 0).sum()),
        "pairs_sefaria": int(pairs.sefaria.sum()),
        "by_corpus": {c: int((pairs[c] > 0).sum()) for c in CORPORA},
        "in_fused": int(pairs.fused_rank.notna().sum()),
        "share": round(observed, 4),
        "null": {k: round(float(x.mean()), 4) for k, x in null.items()},
        "null_max": {k: round(float(x.max()), 4) for k, x in null.items()},
        "p": p, "holds": holds, "book_holds": bool(p["book"] <= alpha),
        "leads": int(lead.sum()),
        "known": known, "known_found": sum(k["found"] for k in known),
        "known_holds": known_holds, "gold": gold,
        "max_verses": max_verses, "top_k": top_k, "shuffles": reps, "alpha": alpha,
        "lead_min_passages": int(cc["lead_min_passages"]), "window": window,
        "seconds": round(time.perf_counter() - t0, 1),
    }  # fmt: skip
    write_meta(out / "cocited.meta.json", meta)
    log(
        f"done: the claim {'holds' if holds else 'is not borne out'}, known"
        f" {meta['known_found']} of {len(known)}, {meta['leads']} leads"
        f" ({meta['seconds']} s) -> {out}"
    )
    return out
