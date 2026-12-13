"""Verses one rabbinic passage cites together (DESIGN.md §16.94, D168)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from bsim.analysis.reception import source_he
from bsim.api import queries
from bsim.api.models.cocited import (
    CocitedCorpus,
    CocitedFused,
    CocitedPairs,
    CocitedResponse,
)
from bsim.api.queries.cocited import CORPORA
from bsim.api.routes._common import (
    BookFilter,
    Conn,
    State,
    check_min,
    check_page,
    stage,
    stage_missing,
    unit_span,
)

router = APIRouter()


def _meta(state: State) -> dict[str, Any]:
    m = state.meta.get("cocited")
    if not m:
        raise stage_missing("cocited")
    return m


@router.get("/cocited", dependencies=[stage("cocited")], response_model=CocitedResponse)
def cocited(state: State, conn: Conn) -> dict[str, Any]:
    """The claim and its shuffles, the pairs named in advance, the gold's scores."""
    m = _meta(state)
    labels = queries.verse_labels(conn, [v for k in m["known"] for v in (k["a_vid"], k["b_vid"])])
    known = [
        {
            **{
                f: k[f]
                for f in ("where", "a_vid", "b_vid", "found", "pair_id", "passages", "long_only")
            },
            "where_he": source_he(k["where"]) or k["where"],
            "a_ref": labels[k["a_vid"]][0],
            "a_ref_he": labels[k["a_vid"]][1],
            "b_ref": labels[k["b_vid"]][0],
            "b_ref_he": labels[k["b_vid"]][1],
        }  # fmt: skip
        for k in m["known"]
    ]
    return {**m, "known": known}


@router.get("/cocited/pairs", dependencies=[stage("cocited")], response_model=CocitedPairs)
def cocited_pairs(
    state: State,
    conn: Conn,
    corpus: CocitedCorpus | None = None,
    fused: CocitedFused | None = None,
    least: int = 1,
    known: bool = False,
    between: bool = False,
    book: BookFilter = None,
    unit: str | None = None,
    limit: int = 20,
    offset: int = 0,
) -> dict[str, Any]:
    """A page of pairs, the most cited first, each with both verses and its passages; `fused`:
    in a fused list of the two verses or in neither, `least`: passages citing both, `between`:
    of two books, `unit`: a verse of the pair inside it."""
    _meta(state)
    check_page(state, limit, offset)
    check_min(least, "least")
    total, rows = queries.cocited_pairs_page(
        conn, corpus, fused, least, known, between, book, unit_span(conn, unit), limit, offset
    )
    verses = queries.verses_by_id(conn, [v for r in rows for v in (r["a"], r["b"])])
    cap = state.cfg["serve"]["cocited"]["max_sources"]
    sources = queries.cocited_sources(conn, [r["pair_id"] for r in rows], cap)
    items = [
        {
            **{k: r[k] for k in ("pair_id", "passages", "corpora", "fused_rank", "known")},
            "known_he": r["known"] and (source_he(r["known"]) or r["known"]),
            "a_ref": verses[r["a"]]["ref"],
            "a_ref_he": verses[r["a"]]["ref_he"],
            "b_ref": verses[r["b"]]["ref"],
            "b_ref_he": verses[r["b"]]["ref_he"],
            "by_corpus": {c: r[c] for c in CORPORA if r[c]},
            "sefaria": bool(r["sefaria"]),
            "same_book": bool(r["same_book"]),
            "a_verse": verses[r["a"]],
            "b_verse": verses[r["b"]],
            "sources": [
                {"corpus": s["corpus"], "cite": s["cite"], "label": s["cite_he"], "url": s["url"]}
                for s in sources[r["pair_id"]]
            ],
        }  # fmt: skip
        for r in rows
    ]
    return {"total": total, "offset": offset, "limit": limit, "items": items, "corpus": corpus,
            "fused": fused, "least": least, "known": known, "between": between, "book": book,
            "unit": unit}  # fmt: skip
