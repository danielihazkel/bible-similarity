"""`bsim spelling`: full and defective spelling, the same form written with and without a vowel
letter (DESIGN.md §16.95, D169; M180).

Hebrew writes some vowels with ו / י and may leave them out: דוד and דויד, קל and קול, אלהם and
אליהם. Which spelling a book prefers is a known marker of date: the late books write fuller.

- **A form.** A word of OSHB by its lemma and its morphology, the prefixes stripped (ו, ב, כ, ל,
  מ, ש and the article) and suffixes kept. Aramaic is left out, and so is the qere of a ketiv:
  its letters are an editor's.
- **Its spellings.** The written forms of one form that are alike but for ו / י after the first
  letter (the skeleton `diffs` and `wordplay` use). A form with spellings of more and of fewer
  vowel letters is written two ways; a spelling is **full** when it has a vowel letter that
  another spelling of the same form leaves out, and spare otherwise.
- **The claim, fixed before the first run.** The late books (`dating.late`) spell the same forms
  fuller than the early ones (`dating.early`): the share of full spellings, late minus early,
  against the book groups shuffled over each form's occurrences (`shuffles`), one-sided at
  `alpha`. The shuffle keeps how often each side uses each form, so a book's choice of words
  does not count.
- **Known answers** (`known`): a lemma's share of full spellings in some books falls on a side
  of a half, or its full spellings in the whole Bible are a number the Masorah gives. The claim
  is also given without those lemmas (`rest`; added after the first run, to see that דויד alone
  does not carry it).
- **Parallel verses.** Of the words `bsim diffs` aligns in parallel passages, the pairs that are
  one form in two spellings, and which side is fuller; Samuel and Kings against Chronicles
  (`dating.synoptic`) by a sign test.

The share of full spellings is also a feature of the LBH profile (`plene_share`, §16.24).

Writes `artifacts/spelling/`: `forms.parquet` (one row per spelling of a form written two ways:
`form_id, lemma, morph, skeleton, form, matres, full, n, early, late`), `lemmas.parquet`
(`lemma, spare, fuller, forms, n, full, early_n, early_full, late_n, late_full`; the most written
first), `books.parquet` (`book_id, n, full`), `lemma_books.parquet` (`lemma, book_id, n, full`)
and `spelling.meta.json`.
"""

from __future__ import annotations

import time
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from bsim.analysis.stats import empirical_p
from bsim.config import config_hash, resolve_path, write_meta
from bsim.data.canon import BY_OSIS
from bsim.store.lexicon import PREFIX_LETTERS, strip_prefixes

Log = Callable[[str], None]
MATRES = "וי"  # the vowel letters
_DROP = str.maketrans("", "", MATRES)
KEY = ["lemma", "morph", "skeleton"]


def skeleton(form: str) -> str:
    """A written form without ו / י after its first letter."""
    return form[:1] + form[1:].translate(_DROP)


def content(lemma: str, morph: str) -> tuple[str, str]:
    """A word's lemma and morphology without its prefix morphemes (`c/l/4723 c`, `HC/R/Ncmsc` ->
    `4723c`, `Ncmsc`); a word that is a prefix alone (בו) keeps it."""
    parts = lemma.split("/")
    k = 0
    while k < len(parts) - 1 and parts[k] in PREFIX_LETTERS:
        k += 1
    key = "/".join(x.replace(" ", "").rstrip("+") for x in parts[k:])
    return key, "/".join(morph[1:].split("/")[k:])


def occurrences(words: pd.DataFrame) -> pd.DataFrame:
    """`verse_id, idx, lemma, morph, form, skeleton, matres` per Hebrew word (the row's index is
    the word's in `words`); Aramaic and the qere of a ketiv left out."""
    kq = words.kq if "kq" in words else pd.Series(None, index=words.index, dtype=object)
    idx = words.idx if "idx" in words else pd.Series(0, index=words.index)
    rows, at = [], []
    for i, v, n, lemma, surface, morph, q in zip(
        words.index, words.verse_id, idx, words.lemma, words.surface, words.morph, kq, strict=True
    ):
        if not isinstance(morph, str) or morph.startswith("A") or isinstance(q, str):
            continue
        form = strip_prefixes(str(surface), str(lemma)).replace(" ", "")
        if len(form) < 2:
            continue
        key, m = content(str(lemma), morph)
        sk = skeleton(form)
        rows.append((int(v), int(n), key, m, form, sk, len(form) - len(sk)))
        at.append(i)
    cols = ["verse_id", "idx", "lemma", "morph", "form", "skeleton", "matres"]
    return pd.DataFrame(rows, columns=cols, index=at)


def two_ways(occ: pd.DataFrame) -> pd.DataFrame:
    """The occurrences of the forms written two ways, with `form_id` and `full` (a vowel letter
    more than the form's sparest spelling)."""
    g = occ.groupby(KEY, sort=False).matres
    lo, hi = g.transform("min"), g.transform("max")
    out = occ[hi > lo].copy()
    out["full"] = (out.matres > lo[hi > lo]).to_numpy()
    out["form_id"] = out.groupby(KEY, sort=True).ngroup() + 1
    return out


def flags(words: pd.DataFrame) -> pd.DataFrame:
    """Per word of `words` (its index): `plene_var` (a form written two ways) and `plene_full`
    (in a full spelling), for the LBH profile's `plene_share`."""
    var = two_ways(occurrences(words))
    out = pd.DataFrame({"plene_var": 0, "plene_full": 0}, index=words.index)
    out.loc[var.index, "plene_var"] = 1
    out.loc[var.index[var.full.to_numpy()], "plene_full"] = 1
    return out


def full_gap(full: np.ndarray, late: np.ndarray) -> float:
    """The share of full spellings in the late books, less the share in the early ones."""
    return float(full[late].mean() - full[~late].mean()) if late.any() and (~late).any() else 0.0


def shuffled(labels: np.ndarray, group: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """`labels` permuted inside each group."""
    order = np.lexsort((rng.random(len(labels)), group))
    by_group = np.argsort(group, kind="stable")
    out = np.empty_like(labels)
    out[by_group] = labels[order]
    return out


def claim(var: pd.DataFrame, early: set[int], late: set[int], sc: dict[str, Any]) -> dict[str, Any]:
    """Late against early over the same forms, the book groups shuffled inside each form."""
    t = var[var.book_id.isin(early | late)]
    full = t.full.to_numpy()
    is_late = t.book_id.isin(late).to_numpy()
    group = t.form_id.to_numpy()
    observed = full_gap(full, is_late)
    rng = np.random.default_rng(sc["seed"])
    null = np.array([full_gap(full, shuffled(is_late, group, rng)) for _ in range(sc["shuffles"])])
    p = empirical_p(observed, null)
    both = t.groupby("form_id").book_id.agg(lambda b: b.isin(late).any() and b.isin(early).any())
    return {
        "early_full": round(float(full[~is_late].mean()), 4) if (~is_late).any() else None,
        "late_full": round(float(full[is_late].mean()), 4) if is_late.any() else None,
        "difference": round(observed, 4),
        "null_mean": round(float(null.mean()), 4),
        "null_max": round(float(null.max()), 4),
        "p": p,
        "holds": bool(observed > null.mean() and p <= sc["alpha"]),
        "occurrences": int(len(t)),
        "early_n": int((~is_late).sum()),
        "late_n": int(is_late.sum()),
        "forms": int(t.form_id.nunique()),
        "forms_both": int(both.sum()),
    }


def tables(var: pd.DataFrame, early: set[int], late: set[int]) -> dict[str, pd.DataFrame]:
    """`forms`, `lemmas`, `books` and `lemma_books` of the forms written two ways."""
    v = var.assign(early=var.book_id.isin(early), late=var.book_id.isin(late))
    forms = (
        v.groupby(["form_id", *KEY, "form", "matres", "full"], sort=True)
        .agg(n=("form", "size"), early=("early", "sum"), late=("late", "sum"))
        .reset_index()
        .astype({"full": int, "early": int, "late": int})
    )
    lemma = v.groupby("lemma")
    # a lemma is shown by its most written form: that form's commonest spare and full spelling
    size = v.groupby(["lemma", "form_id"]).size().rename("k").reset_index()
    main = size.sort_values(["lemma", "k", "form_id"], ascending=[True, False, True])
    main = main.drop_duplicates("lemma").form_id
    top = (
        v[v.form_id.isin(main)].groupby(["lemma", "full", "form"]).size().rename("k").reset_index()
        .sort_values(["lemma", "full", "k", "form"], ascending=[True, True, False, True])
        .drop_duplicates(["lemma", "full"])
        .pivot(index="lemma", columns="full", values="form")
    )  # fmt: skip
    lemmas = pd.DataFrame(
        {
            "spare": top[False],
            "fuller": top[True],
            "forms": lemma.form_id.nunique(),
            "n": lemma.size(),
            "full": lemma.full.sum().astype(int),
            "early_n": lemma.early.sum().astype(int),
            "early_full": v[v.early].groupby("lemma").full.sum(),
            "late_n": lemma.late.sum().astype(int),
            "late_full": v[v.late].groupby("lemma").full.sum(),
        }
    ).reset_index()
    lemmas[["early_full", "late_full"]] = lemmas[["early_full", "late_full"]].fillna(0).astype(int)
    lemmas = lemmas.sort_values(["n", "lemma"], ascending=[False, True], ignore_index=True)
    count = lambda g: g.agg(n=("full", "size"), full=("full", "sum")).reset_index()  # noqa: E731
    books = count(v.groupby("book_id")).astype({"full": int})
    lemma_books = count(v.groupby(["lemma", "book_id"])).astype({"full": int})
    return {"forms": forms, "lemmas": lemmas, "books": books, "lemma_books": lemma_books}


def known_answers(known: list[dict[str, Any]], lemma_books: pd.DataFrame) -> list[dict[str, Any]]:
    """Each known answer with what the text has: a side of a half, or a count."""
    out = []
    for k in known:
        rows = lemma_books[lemma_books.lemma == str(k["lemma"])]
        if "full" in k and "side" not in k:
            got = int(rows.full.sum())
            out.append({"lemma": str(k["lemma"]), "books": [], "side": None, "expected": k["full"],
                        "n": int(rows.n.sum()), "full": got, "share": None,
                        "holds": got == k["full"]})  # fmt: skip
            continue
        rows = rows[rows.book_id.isin([BY_OSIS[b].book_id for b in k["books"]])]
        n, full = int(rows.n.sum()), int(rows.full.sum())
        share = full / n if n else None
        ok = share is not None and (share < 0.5 if k["side"] == "spare" else share > 0.5)
        out.append({"lemma": str(k["lemma"]), "books": list(k["books"]), "side": k["side"],
                    "expected": None, "n": n, "full": full,
                    "share": share if share is None else round(share, 4),
                    "holds": bool(ok)})  # fmt: skip
    return out


def parallels(
    changes: pd.DataFrame, occ: pd.DataFrame, a_books: set[int], b_books: set[int], min_n: int
) -> dict[str, Any]:
    """Aligned words of parallel verses that are one form in two spellings: per pair of books
    which side is fuller, and Chronicles (`b_books`) against Samuel and Kings (`a_books`)."""
    from bsim.analysis.dating import sign_test

    at = occ.set_index(["verse_id", "idx"])[[*KEY, "matres"]]
    at = at[~at.index.duplicated()]
    c = changes[changes.a_idx.notna() & changes.b_idx.notna()]
    a = at.reindex(pd.MultiIndex.from_arrays([c.a, c.a_idx.astype(int)])).reset_index(drop=True)
    b = at.reindex(pd.MultiIndex.from_arrays([c.b, c.b_idx.astype(int)])).reset_index(drop=True)
    same = a.lemma.notna() & (a[KEY] == b[KEY]).all(axis=1) & (a.matres != b.matres)
    pairs = pd.DataFrame(
        {
            "a_book": c.a_book.to_numpy()[same],
            "b_book": c.b_book.to_numpy()[same],
            "b_fuller": (b.matres > a.matres).to_numpy()[same],
        }
    )
    by_books = [
        {"a_book": int(ab), "b_book": int(bb), "pairs": int(len(g)),
         "a_fuller": int((~g.b_fuller).sum()), "b_fuller": int(g.b_fuller.sum())}
        for (ab, bb), g in pairs.groupby(["a_book", "b_book"])
    ]  # fmt: skip
    fwd = pairs.a_book.isin(a_books) & pairs.b_book.isin(b_books)
    back = pairs.a_book.isin(b_books) & pairs.b_book.isin(a_books)
    later = int(pairs.b_fuller[fwd].sum() + (~pairs.b_fuller[back]).sum())
    n = int(fwd.sum() + back.sum())
    tested = n >= min_n
    p = sign_test(later, n) if tested else None
    return {
        "pairs": int(len(pairs)),
        "by_books": by_books,
        "synoptic": {"pairs": n, "later_fuller": later, "earlier_fuller": n - later, "p": p,
                     "tested": tested, "holds": bool(tested and later > n - later and p <= 0.05)},
    }  # fmt: skip


def run_spelling(cfg: dict[str, Any], log: Log = print) -> Path:
    sc, dc = cfg["spelling"], cfg["dating"]
    proc, art = resolve_path(cfg, "data_processed"), resolve_path(cfg, "artifacts")
    out = art / "spelling"
    t0 = time.perf_counter()
    for k in sc["known"]:
        for b in k.get("books", []):
            if b not in BY_OSIS:
                raise RuntimeError(f"spelling.known: unknown book {b!r}")
    verses = pd.read_parquet(proc / "verses.parquet", columns=["verse_id", "book_id"])
    words = pd.read_parquet(
        proc / "words.parquet", columns=["verse_id", "idx", "lemma", "surface", "morph", "kq"]
    )
    occ = occurrences(words)
    var = two_ways(occ)
    var["book_id"] = var.verse_id.map(dict(zip(verses.verse_id, verses.book_id, strict=True)))
    n_forms = int(occ.groupby(KEY).ngroups)
    log(
        f"{len(occ)} words in {n_forms} forms; {var.form_id.nunique()} forms written two ways, "
        f"{len(var)} occurrences"
    )

    early = {BY_OSIS[b].book_id for b in dc["early"]}
    late = {BY_OSIS[b].book_id for b in dc["late"]}
    cl = claim(var, early, late, sc)
    named = {str(k["lemma"]) for k in sc["known"]}
    rest = claim(var[~var.lemma.isin(named)], early, late, sc)
    log(f"full spellings: early {cl['early_full']}, late {cl['late_full']}, p {cl['p']:.4g}")
    tabs = tables(var, early, late)
    known = known_answers(sc["known"], tabs["lemma_books"])
    log(f"known: {sum(k['holds'] for k in known)} of {len(known)}")

    par = None
    changes = art / "diffs" / "changes.parquet"
    if changes.exists():
        syn = dc["synoptic"]
        par = parallels(
            pd.read_parquet(changes), occ,
            {BY_OSIS[b].book_id for b in syn["a"]}, {BY_OSIS[b].book_id for b in syn["b"]},
            int(sc["parallel_min"]),
        )  # fmt: skip
        s = par["synoptic"]
        log(
            f"parallel verses: {par['pairs']} pairs; "
            f"Chronicles fuller in {s['later_fuller']} of {s['pairs']}"
        )
    else:
        log("no aligned changes (`bsim diffs`): the parallel verses are left out")

    out.mkdir(parents=True, exist_ok=True)
    for name, df in tabs.items():
        df.to_parquet(out / f"{name}.parquet", index=False)
    meta = {
        "config_hash": config_hash(cfg, "spelling", "dating"),
        "built_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "words": int(len(occ)),
        "forms": n_forms,
        "two_ways": int(var.form_id.nunique()),
        "occurrences": int(len(var)),
        "full": int(var.full.sum()),
        "lemmas": int(len(tabs["lemmas"])),
        "claim": cl,
        "rest": rest,
        "shuffles": int(sc["shuffles"]),
        "alpha": sc["alpha"],
        "known": known,
        "known_holds": all(k["holds"] for k in known),
        "parallels": par,
        "seconds": round(time.perf_counter() - t0, 1),
    }
    write_meta(out / "spelling.meta.json", meta)
    log(f"done: {meta['two_ways']} forms, {meta['lemmas']} lemmas ({meta['seconds']} s) -> {out}")
    return out / "forms.parquet"
