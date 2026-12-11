"""SQL helpers of `api/routes/cocited.py` (DESIGN.md §16.94)."""

from __future__ import annotations

import sqlite3
from typing import Any

from bsim.api.queries.common import _dicts, count

CORPORA = ("mishnah", "tosefta", "bavli", "yerushalmi", "midrash")


def cocited_pairs_page(
    conn: sqlite3.Connection,
    corpus: str | None,
    fused: str | None,
    least: int,
    known: bool,
    between: bool,
    book_id: int | None,
    span: tuple[int, int] | None,
    limit: int,
    offset: int,
) -> tuple[int, list[dict[str, Any]]]:
    """Pairs cited together, the most cited first; `span`: either verse inside it."""
    where, args = ["passages >= ?"], [least]
    if corpus is not None:
        if corpus not in CORPORA:
            raise ValueError(corpus)
        where.append(f"{corpus} > 0")
    if fused is not None:
        where.append("fused_rank IS NOT NULL" if fused == "in" else "fused_rank IS NULL")
    if known:
        where.append("known IS NOT NULL")
    if between:
        where.append("same_book = 0")
    if book_id is not None:
        where.append("(a_book = ? OR b_book = ?)")
        args += [book_id, book_id]
    if span is not None:
        where.append("(a BETWEEN ? AND ? OR b BETWEEN ? AND ?)")
        args += [*span, *span]
    w = " AND ".join(where)
    total = count(conn, f"SELECT COUNT(*) FROM cocited_pairs WHERE {w}", args)
    cur = conn.execute(
        f"SELECT * FROM cocited_pairs WHERE {w} ORDER BY pair_id LIMIT ? OFFSET ?",
        [*args, limit, offset],
    )
    return total, _dicts(cur)


def cocited_sources(
    conn: sqlite3.Connection, pair_ids: list[int], cap: int
) -> dict[int, list[dict[str, Any]]]:
    """pair_id -> its passages, in the corpora's order (at most `cap` each)."""
    out: dict[int, list[dict[str, Any]]] = {i: [] for i in pair_ids}
    if not pair_ids:
        return out
    marks = ",".join("?" * len(pair_ids))
    cur = conn.execute(
        f"SELECT pair_id, corpus, cite, cite_he, url FROM cocited_passages"
        f" WHERE pair_id IN ({marks}) ORDER BY rowid",
        pair_ids,
    )
    for r in _dicts(cur):
        if len(out[r["pair_id"]]) < cap:
            out[r["pair_id"]].append(r)
    return out


def cocited_touching(conn: sqlite3.Connection, span: tuple[int, int]) -> int:
    """Pairs with a verse inside these verses (the dossier)."""
    try:
        return count(
            conn,
            "SELECT COUNT(*) FROM cocited_pairs WHERE a BETWEEN ? AND ? OR b BETWEEN ? AND ?",
            [*span, *span],
        )
    except sqlite3.OperationalError:  # a build without the table
        return 0


def cocited_between(
    conn: sqlite3.Connection, spans: list[tuple[int, int]]
) -> list[tuple[int, int]]:
    """The pairs with a verse inside one of `spans` (the neighbourhood joins those with both)."""
    seen: set[tuple[int, int]] = set()
    for s, e in spans:
        cur = conn.execute(
            "SELECT a, b FROM cocited_pairs WHERE a BETWEEN ? AND ? OR b BETWEEN ? AND ?",
            [s, e, s, e],
        )
        seen.update((int(a), int(b)) for a, b in cur.fetchall())
    return sorted(seen)
