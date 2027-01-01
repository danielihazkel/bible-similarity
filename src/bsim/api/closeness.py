"""How close two passages are, in a word (D176).

The score of the default list is a sum of reciprocal ranks (0.0328 for the same verse told twice
and for a best match that shares nothing), so it says nothing to a reader. Two measures do: the
**share of the wording** two passages have in common, a word counting more the fewer passages have
it, over the longer of the two; and for verses the **meaning score**, the semantic list's (a
neighbour's likeness less what is usual around both). `closeness` in the config turns them into a
level; its bounds were set on the dev split only. A paragraph has no level: neither measure tells
its linked pairs from the others.
"""

from __future__ import annotations

import math
import sqlite3
import threading
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from typing import Any

LEVELS = ("same", "much", "meaning", "some", "loose")  # the closest first
DF_SQL = {
    "verse": "SELECT lemma, count(*) FROM lemma_verses GROUP BY lemma",
    "chapter": "SELECT lemma, count(*) FROM (SELECT DISTINCT l.lemma, v.book_id, v.chapter"
    " FROM lemma_verses l JOIN verses v USING (verse_id)) GROUP BY lemma",
}


@dataclass(frozen=True)
class Close:
    level: str
    share: float  # of the wording, 0-1
    meaning: float | None  # the semantic list's score; None: not in it
    words: tuple[str, ...]  # the rarest lemmas both have


def level_of(bounds: dict[str, Any], share: float, meaning: float | None) -> str:
    """The closest level whose bound the pair reaches: of its wording or, where given, meaning."""
    for name in LEVELS[:-1]:
        b = bounds.get(name) or {}
        if "share" in b and share >= b["share"]:
            return name
        if "meaning" in b and meaning is not None and meaning >= b["meaning"]:
            return name
    return LEVELS[-1]


@dataclass
class Closeness:
    """Measures the hits of a list; the weights of the words are counted once per unit type."""

    cfg: dict[str, Any]
    n: dict[str, int]  # units per type
    _weights: dict[str, dict[str, float]] = field(default_factory=dict)
    _lock: threading.Lock = field(default_factory=threading.Lock)

    def weights(self, conn: sqlite3.Connection, unit_type: str) -> dict[str, float]:
        if unit_type not in self._weights:
            with self._lock:  # the preload may be counting them
                if unit_type not in self._weights:
                    n = self.n[unit_type]
                    rows = conn.execute(DF_SQL[unit_type])
                    self._weights[unit_type] = {lem: math.log(n / df) for lem, df in rows}
        return self._weights[unit_type]

    def of(
        self, conn: sqlite3.Connection, src: dict[str, Any], targets: list[dict[str, Any]]
    ) -> dict[str, Close]:
        """Per target unit id; empty for a unit type without levels."""
        bounds = self.cfg["levels"].get(src["unit_type"])
        if bounds is None or not targets:
            return {}
        weights = self.weights(conn, src["unit_type"])
        bags = self._bags(conn, [src, *targets])
        meaning = dict(
            conn.execute(
                "SELECT tgt_id, score FROM matches"
                " WHERE unit_type = ? AND mode = 'semantic' AND src_id = ?",
                (src["unit_type"], src["unit_id"]),
            )
        )
        a = bags[src["unit_id"]]
        total = _weight(a, weights)
        out = {}
        for t in targets:
            b = bags[t["unit_id"]]
            both = Counter({lem: min(n, b[lem]) for lem, n in a.items() if lem in b})
            whole = max(total, _weight(b, weights))
            share = _weight(both, weights) / whole if whole else 0.0
            sem = meaning.get(t["unit_id"])
            rare = sorted(both, key=lambda lem: -weights.get(lem, 0.0))[: self.cfg["words"]]
            out[t["unit_id"]] = Close(level_of(bounds, share, sem), share, sem, tuple(rare))
        return out

    def _bags(
        self, conn: sqlite3.Connection, units: list[dict[str, Any]]
    ) -> dict[str, Counter[str]]:
        """The content lemmas of each unit; a verse's counted once."""
        once = units[0]["unit_type"] == "verse"
        bags: dict[str, Counter[str]] = defaultdict(Counter)
        for u in units:
            for (lemmas,) in conn.execute(
                "SELECT content_lemmas FROM words WHERE verse_id BETWEEN ? AND ?",
                (u["start_verse_id"], u["end_verse_id"]),
            ):
                bags[u["unit_id"]].update(lemmas.split())
            if once:
                bags[u["unit_id"]] = Counter(dict.fromkeys(bags[u["unit_id"]], 1))
        return bags


def _weight(bag: Counter[str], weights: dict[str, float]) -> float:
    return sum((1 + math.log(n)) * weights.get(lem, 0.0) for lem, n in bag.items())
