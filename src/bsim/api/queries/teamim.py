"""SQL helpers of `api/routes/teamim.py` (DESIGN.md §16.96)."""

from __future__ import annotations

import sqlite3
from typing import Any

from bsim.api.queries.common import _dicts, count, verse_labels


def teamim_accents(conn: sqlite3.Connection) -> list[dict[str, Any]]:
    """Every accent, the prose system first, the pauses before the joining accents, by count."""
    return _dicts(
        conn.execute(
            "SELECT * FROM teamim_accents"
            " ORDER BY system = 'poetic', kind = 'conjunctive', n DESC, accent"
        )
    )


def teamim_accent(conn: sqlite3.Connection, system: str, accent: str) -> dict[str, Any] | None:
    rows = _dicts(
        conn.execute(
            "SELECT * FROM teamim_accents WHERE system = ? AND accent = ?", (system, accent)
        )
    )
    if not rows:
        return None
    books = _dicts(
        conn.execute(
            "SELECT book_id, n FROM teamim_books WHERE system = ? AND accent = ? ORDER BY book_id",
            (system, accent),
        )
    )
    return {**rows[0], "by_book": books}


def teamim_common(conn: sqlite3.Connection, system: str, limit: int) -> list[dict[str, Any]]:
    """The whole-verse sequences most verses of a system are chanted to."""
    rows = _dicts(
        conn.execute(
            "SELECT system, seq, COUNT(*) AS n, MIN(verse_id) AS verse_id FROM teamim_verses"
            " WHERE system = ? GROUP BY seq ORDER BY n DESC, verse_id LIMIT ?",
            (system, limit),
        )
    )
    labels = verse_labels(conn, [r["verse_id"] for r in rows])
    return [
        {**r, "seq": r["seq"].split(), "label_en": labels[r["verse_id"]][0],
         "label_he": labels[r["verse_id"]][1]}
        for r in rows
    ]  # fmt: skip


def teamim_words_page(
    conn: sqlite3.Connection, system: str | None, accent: str | None, limit: int, offset: int
) -> tuple[int, list[dict[str, Any]]]:
    """The words of the rare accents in canon order."""
    where, args = ["1"], []
    if system:
        where.append("r.system = ?")
        args.append(system)
    if accent:
        where.append("r.accent = ?")
        args.append(accent)
    w = " AND ".join(where)
    total = count(conn, f"SELECT COUNT(*) FROM teamim_rare r WHERE {w}", args)
    cur = conn.execute(
        "SELECT r.system, r.accent, r.verse_id, r.display_idx, r.word, u.label_en, u.label_he,"
        " u.book_id FROM teamim_rare r JOIN units u ON u.unit_id = 'v:' || r.verse_id"
        f" WHERE {w} ORDER BY r.verse_id, r.display_idx, r.accent LIMIT ? OFFSET ?",
        [*args, limit, offset],
    )
    return total, _dicts(cur)
