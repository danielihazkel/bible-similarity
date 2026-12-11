"""SQL helpers of `api/routes/spelling.py` (DESIGN.md §16.95)."""

from __future__ import annotations

import sqlite3
from typing import Any

from bsim.api.queries.common import _dicts, count

_GAP = "(1.0 * late_full / late_n - 1.0 * early_full / early_n)"


def spelling_books(conn: sqlite3.Connection) -> list[dict[str, Any]]:
    return _dicts(conn.execute("SELECT * FROM spelling_books ORDER BY book_id"))


def spelling_lemmas_page(
    conn: sqlite3.Connection, order: str, q: str | None, gap_min: int, limit: int, offset: int
) -> tuple[int, list[dict[str, Any]]]:
    """Lemmas written two ways: the most written first, or (`gap`) the widest gap between the
    late books' share of full spellings and the early ones', with `gap_min` occurrences on each
    side. `q`: a spelling of the lemma (consonants)."""
    where, args = ["1"], []
    if q:
        where.append("lemma IN (SELECT lemma FROM spelling_forms WHERE form = ? OR skeleton = ?)")
        args += [q, q]
    if order == "gap":
        where.append("early_n >= ? AND late_n >= ?")
        args += [gap_min, gap_min]
    w = " AND ".join(where)
    by = f"{_GAP} DESC, n DESC, lemma" if order == "gap" else "n DESC, lemma"
    total = count(conn, f"SELECT COUNT(*) FROM spelling_lemmas WHERE {w}", args)
    cur = conn.execute(
        f"SELECT * FROM spelling_lemmas WHERE {w} ORDER BY {by} LIMIT ? OFFSET ?",
        [*args, limit, offset],
    )
    return total, _dicts(cur)


def spelling_lemma(conn: sqlite3.Connection, lemma: str) -> dict[str, Any] | None:
    """A lemma's row, its spellings (the most written form first) and its books."""
    rows = _dicts(conn.execute("SELECT * FROM spelling_lemmas WHERE lemma = ?", (lemma,)))
    if not rows:
        return None
    forms = _dicts(
        conn.execute(
            "SELECT f.form_id, f.morph, f.form, f.full, f.n, f.early, f.late FROM spelling_forms f"
            " JOIN (SELECT form_id, SUM(n) AS k FROM spelling_forms WHERE lemma = ?"
            " GROUP BY form_id) g USING (form_id) ORDER BY g.k DESC, f.form_id, f.full, f.n DESC",
            (lemma,),
        )
    )
    books = _dicts(
        conn.execute(
            "SELECT book_id, n, full FROM spelling_lemma_books WHERE lemma = ? ORDER BY book_id",
            (lemma,),
        )
    )
    return {**rows[0], "forms": forms, "books": books}


def spelling_labels(conn: sqlite3.Connection, lemmas: list[str]) -> dict[str, tuple[Any, Any]]:
    """`lemma -> (spare, fuller)` of the given lemmas."""
    marks = ", ".join("?" * len(lemmas))
    cur = conn.execute(
        f"SELECT lemma, spare, fuller FROM spelling_lemmas WHERE lemma IN ({marks})", lemmas
    )
    return {r["lemma"]: (r["spare"], r["fuller"]) for r in _dicts(cur)}
