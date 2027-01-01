"""The viewer's readable addresses (DESIGN.md §11, D174): a unit id <-> the path that names it.

    v:15291      psalms/14/1            a verse
    c:26:14      psalms/14              a chapter
    s:1          genesis/1/1-5          a paragraph; over two chapters genesis/1/29-2.3
    p:Noach      parasha/noach

`/<address>` is the unit's page, `/read/<address>` and `/neighbourhood/<address>` its other views,
and `/compare?a=psalms.14&b=psalms.53` names its two sides with dots. English pages have the same
addresses under `/en`. `web/src/lib/address.ts` is the viewer's half of the same scheme, built from
`canon()` (`/api/canon`): a change here is a change there.

`redirect` sends the forms that came before (`/unit/v:15291`), a Hebrew address (`/תהילים/יד/א`),
another name for a book (`/ps/14`) and a lone book (`/genesis`) to the one address each page has.
"""

from __future__ import annotations

import re
import sqlite3
from bisect import bisect_right
from typing import Any
from urllib.parse import parse_qsl, quote, urlencode

from bsim.api.resolve import resolve
from bsim.data.canon import BOOKS

VIEWS = ("read", "neighbourhood")  # a unit's pages beside its own, `/unit/<id>` of old
_ROMAN = {"I": "1", "II": "2"}
_QUERY_SAFE = (
    "!$%&'()*+,-./:;=?@[]_~"  # a query is sent as it came, but for raw letters no header holds
)
_SPAN = re.compile(r"(\d{1,3})(?:-(?:(\d{1,3})\.)?(\d{1,3}))?")


def slug(name: str) -> str:
    """`I Samuel` -> `1-samuel`, `Ha'Azinu` -> `haazinu`."""
    words = [_ROMAN.get(w, w) for w in re.sub("['’׳]", "", name).split()]
    return re.sub(r"[^a-z0-9]+", "-", " ".join(words).lower()).strip("-")


BOOK_SLUGS: tuple[str, ...] = tuple(slug(b.sefaria) for b in BOOKS)
_BOOK_OF = {s: i for i, s in enumerate(BOOK_SLUGS)}
# one-segment pages of the viewer that share a book's name keep it (`/psalms`: the psalms by form)
PAGE_NAMES = frozenset({"psalms"})
# the viewer's pages with a part after their name: never read as a book's
PART_PAGES = frozenset({"browse", "lemma", "sequences", "synopses", "domains", "root", "parasha"})


def _num(s: str) -> int | None:
    return int(s) if s.isascii() and s.isdigit() and len(s) <= 3 and s[0] != "0" else None


class Addresses:
    """The addresses of one results DB (`serve` reads it once)."""

    def __init__(self, conn: sqlite3.Connection) -> None:
        # the verses of each chapter; verse ids are canon ordinals, so the counts give every id
        self.verses: list[list[int]] = [[] for _ in BOOKS]
        self.start: dict[tuple[int, int], int] = {}
        rows = conn.execute(
            "SELECT book_id, chapter, min(verse_id), count(*) FROM verses"
            " GROUP BY book_id, chapter ORDER BY min(verse_id)"
        ).fetchall()
        self.n_verses = 0
        for book, chapter, first, n in rows:
            counts = self.verses[book]
            counts.extend([0] * (chapter - 1 - len(counts)))
            counts.append(n)
            self.start[book, chapter] = first
            self.n_verses += n
        self._chapters = sorted((first, b, c) for (b, c), first in self.start.items())
        # the paragraphs: `s:1`, `s:2`, … one after the other over the whole text
        per = conn.execute(
            "SELECT unit_id, start_verse_id, n_verses FROM units"
            " WHERE unit_type = 'pericope' ORDER BY start_verse_id"
        ).fetchall()
        at, whole = 0, True
        for i, (unit_id, first, n) in enumerate(per):
            whole = whole and unit_id == f"s:{i + 1}" and first == at
            at += n
        self.pericopes = [n for _, _, n in per] if whole and at == self.n_verses else []
        self._pericope_at: dict[tuple[int, int], int] = {}
        self._pericope_span: list[tuple[int, int]] = []
        at = 0
        for i, n in enumerate(self.pericopes):
            self._pericope_at[at, at + n - 1] = i + 1
            self._pericope_span.append((at, at + n - 1))
            at += n
        self.parashot: dict[str, str] = {
            u: slug(u.removeprefix("p:"))
            for (u,) in conn.execute(
                "SELECT unit_id FROM units WHERE unit_type = 'parasha' ORDER BY start_verse_id"
            )
        }
        self._parasha_of = {s: u for u, s in self.parashot.items()}

    def canon(self) -> dict[str, Any]:
        return {
            "books": [
                {"slug": s, "verses": v} for s, v in zip(BOOK_SLUGS, self.verses, strict=True)
            ],
            "pericopes": self.pericopes,
            "parashot": [{"unit_id": u, "slug": s} for u, s in self.parashot.items()],
        }

    def _place(self, verse_id: int) -> tuple[int, int, int] | None:
        if not 0 <= verse_id < self.n_verses:
            return None
        first, book, chapter = self._chapters[
            bisect_right(self._chapters, (verse_id, len(BOOKS), 0)) - 1
        ]
        return book, chapter, verse_id - first + 1

    def address(self, unit_id: str) -> str | None:
        """A unit's address without a slash before it, or None."""
        kind, _, rest = unit_id.partition(":")
        if kind == "p":
            s = self.parashot.get(unit_id)
            return s and f"parasha/{s}"
        if kind == "c":
            b, _, c = rest.partition(":")
            if b.isdecimal() and c.isdecimal() and (int(b), int(c)) in self.start:
                return f"{BOOK_SLUGS[int(b)]}/{int(c)}"
            return None
        if not rest.isdecimal() or len(rest) > 9:
            return None
        if kind == "v":
            p = self._place(int(rest))
            return p and f"{BOOK_SLUGS[p[0]]}/{p[1]}/{p[2]}"
        if kind == "s" and 1 <= int(rest) <= len(self._pericope_span):
            first, last = self._pericope_span[int(rest) - 1]
            a, b_ = self._place(first), self._place(last)
            assert a is not None and b_ is not None
            end = str(b_[2]) if b_[1] == a[1] else f"{b_[1]}.{b_[2]}"
            return f"{BOOK_SLUGS[a[0]]}/{a[1]}/{a[2]}-{end}"
        return None

    def _verse(self, book: int, chapter: int, verse: int) -> int | None:
        first = self.start.get((book, chapter))
        if first is None or not 1 <= verse <= self.verses[book][chapter - 1]:
            return None
        return first + verse - 1

    def unit(self, parts: list[str]) -> str | None:
        """The unit an address (split at its slashes) names."""
        if len(parts) == 2 and parts[0] == "parasha":
            return self._parasha_of.get(parts[1])
        book = _BOOK_OF.get(parts[0]) if parts else None
        chapter = _num(parts[1]) if len(parts) in (2, 3) and parts[1] else None
        if book is None or chapter is None or (book, chapter) not in self.start:
            return None
        if len(parts) == 2:
            return f"c:{book}:{chapter}"
        m = _SPAN.fullmatch(parts[2])
        if m is None or any(g is not None and _num(g) is None for g in m.groups()):
            return None
        first = self._verse(book, chapter, int(m[1]))
        if m[3] is None:
            return None if first is None else f"v:{first}"
        last = self._verse(book, int(m[2] or chapter), int(m[3]))
        k = None if first is None or last is None else self._pericope_at.get((first, last))
        return None if k is None else f"s:{k}"

    def ref(self, unit_id: str) -> str:
        """A unit in a query parameter (`/compare?a=`): its address with dots, or its id."""
        a = self.address(unit_id)
        return unit_id if a is None else a.replace("/", ".", 2)

    def of_ref(self, ref: str) -> str | None:
        """The unit a query parameter names, by its address with dots or its id."""
        return self.unit(ref.split(".", 2)) or (ref if self.address(ref) else None)

    def _named(self, parts: list[str]) -> str | None:
        """The address a reference written as a path means (`/ps/14/1`, `/תהילים/יד`)."""
        if not 2 <= len(parts) <= 3 or any(len(p) > 40 for p in parts):
            return None
        if parts[0] in _BOOK_OF and len(parts) == 3:
            m = _SPAN.fullmatch(parts[2])  # verses that are no paragraph: the first of them
            parts = [parts[0].replace("-", " "), parts[1], m[1] if m else parts[2]]
        else:
            parts = [parts[0].replace("-", " "), *parts[1:]]
        r = resolve(" ".join(parts))
        if r is None or (len(parts) == 3) != (r.verse is not None):
            return None
        chapter = r.chapter
        if r.verse is None:
            return self.address(f"c:{r.book.book_id}:{chapter}")
        v = self._verse(r.book.book_id, chapter, r.verse)
        return None if v is None else self.address(f"v:{v}")

    def redirect(self, path: str, query: str) -> str | None:
        """Where a page asked for by another address is (percent-encoded, with its query), or None
        when it has no other. `path` is decoded, `query` as sent."""
        parts = [p for p in path.split("/") if p]
        prefix = ""
        if parts and parts[0] == "en":
            prefix, parts = "/en", parts[1:]
        to: str | None = None
        if not parts or len(parts) > 4:
            return None
        head = parts[0]
        if head in ("unit", *VIEWS) and len(parts) == 2:
            a = self.address(parts[1])
            to = a and (a if head == "unit" else f"{head}/{a}")
        elif head in VIEWS and len(parts) > 2 and self.unit(parts[1:]) is None:
            a = self._named(parts[1:])
            to = a and f"{head}/{a}"
        elif head == "compare" and len(parts) == 1:
            pairs = parse_qsl(query, keep_blank_values=True)
            new = [(k, self.ref(v) if k in ("a", "b") else v) for k, v in pairs]
            if new == pairs:
                return None
            to, query = "compare", urlencode(new)
        elif len(parts) == 1 and head in _BOOK_OF and head not in PAGE_NAMES:
            to = f"browse/{_BOOK_OF[head]}"
        elif head not in PART_PAGES and self.unit(parts) is None:
            to = self._named(parts)
        if not to:
            return None
        return f"{prefix}/{quote(to)}" + (f"?{quote(query, safe=_QUERY_SAFE)}" if query else "")
