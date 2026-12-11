"""Full and defective spelling (DESIGN.md §16.95, D169)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter

from bsim.api import queries
from bsim.api.models.spelling import (
    SpellingLemmaDetail,
    SpellingLemmas,
    SpellingOrder,
    SpellingResponse,
)
from bsim.api.routes._common import Conn, State, check_page, stage, stage_missing
from bsim.data.canon import BY_OSIS

router = APIRouter()


def _meta(state: State) -> dict[str, Any]:
    m = state.meta.get("spelling")
    if not m:
        raise stage_missing("spelling")
    return m


def _ids(osis: list[str]) -> list[int]:
    return [BY_OSIS[o].book_id for o in osis if o in BY_OSIS]


@router.get("/spelling", dependencies=[stage("spelling")], response_model=SpellingResponse)
def spelling(state: State, conn: Conn) -> dict[str, Any]:
    """The claim and its shuffle, the known answers, the parallel verses, the books."""
    m = _meta(state)
    labels = queries.spelling_labels(conn, sorted({k["lemma"] for k in m["known"]}))
    known = [
        {
            **{f: k[f] for f in ("lemma", "side", "expected", "n", "full", "share", "holds")},
            "spare": labels.get(k["lemma"], (None, None))[0],
            "fuller": labels.get(k["lemma"], (None, None))[1],
            "book_ids": _ids(k["books"]),
        }
        for k in m["known"]
    ]
    par = m.get("parallels") or {}
    dc = state.cfg["dating"]
    return {
        **{k: m[k] for k in ("words", "forms", "two_ways", "occurrences", "full", "lemmas",
                             "claim", "shuffles", "alpha", "known_holds")},
        "rest": m.get("rest"),
        "known": known,
        "synoptic": par.get("synoptic"),
        "parallel_pairs": par.get("pairs"),
        "parallels": par.get("by_books", []),
        "books": queries.spelling_books(conn),
        "early": _ids(dc["early"]),
        "late": _ids(dc["late"]),
        "gap_min": state.cfg["serve"]["spelling"]["gap_min"],
    }  # fmt: skip


@router.get("/spelling/lemmas", dependencies=[stage("spelling")], response_model=SpellingLemmas)
def spelling_lemmas(
    state: State,
    conn: Conn,
    order: SpellingOrder = "n",
    q: str | None = None,
    limit: int = 25,
    offset: int = 0,
) -> dict[str, Any]:
    """A page of the lemmas written two ways: the most written first, or (`gap`) those the late
    books spell fuller than the early ones by the most; `q`: a spelling."""
    _meta(state)
    check_page(state, limit, offset)
    q = (q or "").strip() or None
    gap_min = state.cfg["serve"]["spelling"]["gap_min"]
    total, rows = queries.spelling_lemmas_page(conn, order, q, gap_min, limit, offset)
    return {"total": total, "offset": offset, "limit": limit, "items": rows, "order": order,
            "q": q}  # fmt: skip


@router.get(
    "/spelling/lemma/{lemma}", dependencies=[stage("spelling")], response_model=SpellingLemmaDetail
)
def spelling_lemma(state: State, conn: Conn, lemma: str) -> dict[str, Any]:
    """A lemma's spellings, form by form, and the books each stands in; empty for a lemma
    written one way."""
    _meta(state)
    row = queries.spelling_lemma(conn, lemma)
    if row is None:
        return {"lemma": lemma, "spare": None, "fuller": None, "n": 0, "full": 0, "forms": [],
                "books": []}  # fmt: skip
    return row
