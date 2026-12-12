"""The accents: counts, the rare ones, the commonest sequences (DESIGN.md §16.96, D170)."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException

from bsim.api import queries
from bsim.api.models.teamim import (
    TeamimAccentDetail,
    TeamimResponse,
    TeamimSystem,
    TeamimWords,
)
from bsim.api.routes._common import Conn, State, check_page, stage, stage_missing
from bsim.text.teamim import SYSTEMS

router = APIRouter()


def _meta(state: State) -> dict[str, Any]:
    m = state.meta.get("teamim")
    if not m:
        raise stage_missing("teamim")
    return m


@router.get("/teamim", dependencies=[stage("teamim")], response_model=TeamimResponse)
def teamim(state: State, conn: Conn) -> dict[str, Any]:
    """The accents of both systems with their counts, the tradition's counts against the text,
    the claim, the mode's dev scores, and each system's commonest whole-verse sequences."""
    m = _meta(state)
    top = state.cfg["serve"]["teamim"]["sequences"]
    scores = [
        {"system": name, "ndcg": s["ndcg@10"], "mrr": s["mrr@10"], "recall50": s["recall@50"],
         "queries": int(s["queries"])}
        for name, s in (m.get("eval") or {}).items()
    ]  # fmt: skip
    return {
        **{k: m[k] for k in ("verses", "poetic", "rare_max", "double", "sequences", "max_n",
                             "claim", "known", "known_holds", "shared")},
        "total": m["accents"],
        "mode_system": m["system"],
        "scores": scores,
        "accents": queries.teamim_accents(conn),
        "common": [row for s in SYSTEMS for row in queries.teamim_common(conn, s, top)],
    }  # fmt: skip


@router.get("/teamim/words", dependencies=[stage("teamim")], response_model=TeamimWords)
def teamim_words(
    state: State,
    conn: Conn,
    system: TeamimSystem | None = None,
    accent: str | None = None,
    limit: int = 25,
    offset: int = 0,
) -> dict[str, Any]:
    """A page of the words that carry a rare accent, in canon order; `system` and `accent`
    narrow it to one."""
    _meta(state)
    check_page(state, limit, offset)
    total, rows = queries.teamim_words_page(conn, system, accent, limit, offset)
    return {"total": total, "offset": offset, "limit": limit, "items": rows, "system": system,
            "accent": accent}  # fmt: skip


@router.get(
    "/teamim/accent/{system}/{accent}",
    dependencies=[stage("teamim")],
    response_model=TeamimAccentDetail,
)
def teamim_accent(state: State, conn: Conn, system: TeamimSystem, accent: str) -> dict[str, Any]:
    """An accent's counts book by book."""
    _meta(state)
    row = queries.teamim_accent(conn, system, accent)
    if row is None:
        raise HTTPException(status_code=404, detail=f"no accent {accent!r} in the {system} books")
    return row
