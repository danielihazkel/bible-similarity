"""What a page says before the viewer runs (DESIGN.md §11, D175): the title, the description, the
address in each language and the picture of a shared link in the HTML's head, and a passage's text
with the passages most like it in its body. Search engines, WhatsApp and a reader without
JavaScript see that; the viewer replaces it.

The words come from the viewer's catalogs: its build writes `pages.json` beside `index.html`
(`web/src/lib/heads.ts`), with every page's name and description in both languages."""

from __future__ import annotations

import json
import re
import sqlite3
import threading
from collections.abc import Iterator
from dataclasses import dataclass
from html import escape
from pathlib import Path
from typing import TYPE_CHECKING, Any
from urllib.parse import parse_qs, quote

from bsim.api import queries
from bsim.api.addresses import PART_PAGES, VIEWS, Addresses
from bsim.data.canon import BOOKS
from bsim.store.db import similar

if TYPE_CHECKING:
    from bsim.api.cards import Passage

LOCALES = ("he", "en")
SIMILAR = 10  # the passages named in a page's body
DESCRIPTION = 200  # letters of a description at most
CARD_WORDS = 40  # the words of a passage a card is given: more than fit
PERSONAL = ("/labels", "/notebook")  # never listed for a search engine
_ACCENTS = re.compile("[\u0591-\u05af\u05bd]")
_HEAD = re.compile(r"<title>.*?</title>", re.DOTALL)
_ROOT = '<div id="root"></div>'


def _cut(text: str, n: int) -> str:
    return text if len(text) <= n else text[:n].rsplit(" ", 1)[0] + "…"


def _plain(text: str) -> str:
    """A verse with its vowels and without its accents, for a line of a list or a preview."""
    return _ACCENTS.sub("", text).strip()


@dataclass(frozen=True)
class Page:
    title: str
    description: str
    path: str  # without the language, from the slash on: the page's one address
    card: str = "site"  # the picture's path under /cards, without the language
    body: str = ""
    crumbs: tuple[tuple[str, str], ...] = ()  # (name, path), the site first
    status: int = 200
    index: bool = True


class Heads:
    def __init__(
        self, dist: Path, addresses: Addresses, main_url: str | None, personal: bool
    ) -> None:
        self.dist = dist
        self.template = ""
        self.texts: dict[str, Any] | None = None
        self._built = 0
        self.refresh()
        self.addresses = addresses
        self.main_url = main_url.rstrip("/") if main_url else None
        self.personal = personal

    def refresh(self) -> None:
        """Read the build again if there is a new one: its `index.html` names the new scripts."""
        index = self.dist / "index.html"
        try:
            built = index.stat().st_mtime_ns
            if built == self._built:
                return
            template = index.read_text("utf-8")
            f = self.dist / "pages.json"  # not there: a viewer built before it
            texts = json.loads(f.read_text("utf-8")) if f.exists() else None
        except (OSError, ValueError):  # a build being written: the one before, for now
            return
        self.template, self.texts, self._built = template, texts, built

    # -- the pages ---------------------------------------------------------------------------

    def page(self, conn: sqlite3.Connection, parts: list[str], query: str, loc: str) -> Page:
        """The page at an address (its parts, the language taken off)."""
        assert self.texts is not None
        t = self.texts[loc]
        path = "/" + "/".join(parts)
        if path == "/compare" and query:
            pair = self._compare(conn, query, loc)
            if pair:
                return pair
        if path in t["pages"]:
            name, note = t["pages"][path]
            title = name if path == "/" else f"{name} · {t['name']}"
            hidden = path in PERSONAL
            crumbs = () if path == "/" else ((t["name"], "/"), (name, path))
            return Page(title, note, path, crumbs=crumbs, index=not hidden,
                        status=404 if hidden and not self.personal else 200)  # fmt: skip
        view = parts[0] if parts and parts[0] in VIEWS else "unit"
        unit_id = self.addresses.unit(parts if view == "unit" else parts[1:])
        u = queries.unit(conn, unit_id) if unit_id else None
        if u is not None:
            return self._passage(conn, u, view, loc)
        if len(parts) == 2 and parts[0] in PART_PAGES:
            if parts[0] == "browse":
                book = int(parts[1]) if parts[1].isascii() and parts[1].isdigit() else -1
                if 0 <= book < len(BOOKS) and any(self.addresses.verses[book]):
                    name = self._book(book, loc)
                    return Page(f"{name} · {t['name']}", t["bookNote"].replace("{book}", name),
                                path, body=self._book_body(book, name, loc),
                                crumbs=((t["name"], "/"), (name, path)))  # fmt: skip
            elif parts[0] != "parasha":  # a word, a chain, a domain: under its page's name
                parent = {"lemma": "/roots", "root": "/roots"}.get(parts[0], f"/{parts[0]}")
                name, note = t["pages"][parent]
                return Page(f"{name} · {t['name']}", note, path, index=False)
        return Page(f"{t['missing']} · {t['name']}", "", path, status=404, index=False)

    @staticmethod
    def _book(book: int, loc: str) -> str:
        return BOOKS[book].he if loc == "he" else BOOKS[book].sefaria

    def _at(self, path: str, loc: str) -> str:
        """A link to one of the site's pages in its language."""
        return quote(("/en" if loc == "en" else "") + ("" if path == "/" and loc == "en" else path))

    def _a(self, path: str, text: str, loc: str) -> str:
        return f'<a href="{self._at(path, loc)}">{escape(text)}</a>'

    def _link(self, unit: dict[str, Any], loc: str) -> str:
        return self._a(f"/{self.addresses.address(unit['unit_id'])}", unit[f"label_{loc}"], loc)

    def _closest(self, conn: sqlite3.Connection, u: dict[str, Any], k: int) -> list[dict[str, Any]]:
        rows = similar(conn, u["unit_type"], "fused", u["unit_id"], k=k)
        units = queries.units_by_id(conn, [r["tgt_id"] for r in rows])
        return [units[r["tgt_id"]] for r in rows]

    def parallel(self, conn: sqlite3.Connection, u: dict[str, Any]) -> dict[str, Any] | None:
        """The closest passage to show beside `u`: for a verse, one of another chapter if any."""
        if u["unit_type"] == "verse":
            rows = similar(conn, "verse", "fused", u["unit_id"], k=1, exclude=["chapter"])
            if rows:
                return queries.unit(conn, rows[0]["tgt_id"])
        return next(iter(self._closest(conn, u, 1)), None)

    def _opening(self, conn: sqlite3.Connection, u: dict[str, Any], n: int) -> str:
        v = queries.verses_by_id(conn, [u["start_verse_id"]])[u["start_verse_id"]]
        return _cut(_plain(v["text_display"]), n)

    def _passage(self, conn: sqlite3.Connection, u: dict[str, Any], view: str, loc: str) -> Page:
        assert self.texts is not None
        t = self.texts[loc]
        label = u[f"label_{loc}"]
        address = self.addresses.address(u["unit_id"])
        name = {"unit": "{label}", "read": t["read"], "neighbourhood": t["neighbourhood"]}[view]
        title = f"{name.replace('{label}', label)} · {t['name']}"
        other = self.parallel(conn, u)
        said = self._opening(conn, u, DESCRIPTION - 60)
        note = f"{said} {t['closest'].replace('{other}', other[f'label_{loc}'])}" if other else said

        verses = queries.verse_range(conn, u["start_verse_id"], u["end_verse_id"])
        first = BOOKS[u["book_id"]]
        book_name = first.he if loc == "he" else first.sefaria
        crumbs = [(t["name"], "/"), (book_name, f"/browse/{u['book_id']}")]
        if u["unit_type"] == "verse":
            ch = f"c:{u['book_id']}:{verses[0]['chapter']}"
            chapter = queries.unit(conn, ch)
            if chapter:
                crumbs.append((chapter[f"label_{loc}"], f"/{self.addresses.address(ch)}"))
        crumbs.append((label, f"/{address}"))

        he = 'lang="he" dir="rtl"'
        out = [
            "<nav>" + " › ".join(f'<a href="{self._at(p, loc)}">{escape(n)}</a>'
                                 for n, p in crumbs[:-1]) + "</nav>",
            f"<h1>{escape(label)}</h1>",
        ]  # fmt: skip
        if u["unit_type"] == "verse":
            out.append(f"<p {he}>{escape(verses[0]['text_display'].strip())}</p>")
        else:
            lines = []
            for v in verses:
                to = f"/{self.addresses.address('v:' + str(v['verse_id']))}"
                number = self._a(to, f"{v['chapter']}:{v['verse']}", loc)
                lines.append(f"<p>{number} {escape(v['text_display'].strip())}</p>")
            out.append(f"<div {he}>{''.join(lines)}</div>")
        hits = self._closest(conn, u, SIMILAR)
        if hits:
            texts = queries.verses_by_id(conn, [h["start_verse_id"] for h in hits])
            out.append(f"<h2>{escape(t['similar'])}</h2><ol>" + "".join(
                f"<li>{self._link(h, loc)} <span {he}>"
                f"{escape(_cut(_plain(texts[h['start_verse_id']]['text_display']), 160))}"
                "</span></li>" for h in hits) + "</ol>")  # fmt: skip
        near = dict(zip(("previous", "next"), queries.neighbours(conn, u), strict=True))
        beside = queries.units_by_id(conn, [n for n in near.values() if n])
        links = [f"{escape(t[k])}: {self._link(beside[n], loc)}" for k, n in near.items() if n]
        out.append(f"<p>{' · '.join(links)}</p>")
        return Page(title, note, f"/{address}", card=str(address), body="".join(out),
                    crumbs=tuple(crumbs))  # fmt: skip

    def _book_body(self, book: int, name: str, loc: str) -> str:
        chapters = (c for c, n in enumerate(self.addresses.verses[book], 1) if n)
        links = " · ".join(
            self._a(f"/{self.addresses.address(f'c:{book}:{c}')}", str(c), loc) for c in chapters
        )
        return f"<h1>{escape(name)}</h1><p>{links}</p>"

    def _compare(self, conn: sqlite3.Connection, query: str, loc: str) -> Page | None:
        assert self.texts is not None
        t, q = self.texts[loc], parse_qs(query)
        refs = [q.get(k, [""])[0] for k in "ab"]
        units = [queries.unit(conn, self.addresses.of_ref(r) or "") for r in refs]
        if None in units:
            return None
        a, b = (u[f"label_{loc}"] for u in units if u)
        fill = lambda s: s.replace("{a}", a).replace("{b}", b)  # noqa: E731
        return Page(f"{fill(t['compare'])} · {t['name']}", fill(t["compareNote"]),
                    f"/compare?a={quote(refs[0])}&b={quote(refs[1])}",
                    card=f"compare/{refs[0]}/{refs[1]}")  # fmt: skip

    # -- the HTML ----------------------------------------------------------------------------

    def html(self, page: Page, loc: str, origin: str) -> str:
        """The viewer's `index.html` with the page's own head and body. `origin`: the address the
        server was asked at, for a server that has no main one."""
        assert self.texts is not None
        origin = self.main_url or origin.rstrip("/")
        path, _, query = page.path.partition("?")
        query = f"?{query}" if query else ""
        at = {x: origin + self._at(path, x) + query for x in LOCALES}
        card = f"{origin}/cards/{'en/' if loc == 'en' else ''}{quote(page.card)}.png"
        name = self.texts[loc]["name"]

        def meta(key: str, value: str, kind: str = "property") -> str:
            return f'<meta {kind}="{key}" content="{escape(value)}" />'

        head = [f"<title>{escape(page.title)}</title>"]
        if page.description:
            head.append(meta("description", page.description, "name"))
        if not page.index or self.main_url is None:
            head.append(meta("robots", "noindex", "name"))
        if page.status == 200:
            head.append(f'<link rel="canonical" href="{escape(at[loc])}" />')
            head += [f'<link rel="alternate" hreflang="{x}" href="{escape(at[x])}" />'
                     for x in LOCALES]  # fmt: skip
            head.append(f'<link rel="alternate" hreflang="x-default" href="{escape(at["he"])}" />')
            head += [
                meta("og:type", "website" if page.card == "site" else "article"),
                meta("og:site_name", name),
                meta("og:title", page.title.removesuffix(f" · {name}")),
                meta("og:description", page.description),
                meta("og:url", at[loc]),
                meta("og:locale", "he_IL" if loc == "he" else "en_US"),
                meta("og:image", card),
                meta("og:image:width", "1200"),
                meta("og:image:height", "630"),
                meta("og:image:alt", page.title),
                meta("twitter:card", "summary_large_image", "name"),
            ]
            if page.crumbs:
                data = {"@context": "https://schema.org", "@type": "BreadcrumbList",
                        "itemListElement": [
                            {"@type": "ListItem", "position": i, "name": n,
                             "item": origin + self._at(p, loc)}
                            for i, (n, p) in enumerate(page.crumbs, 1)]}  # fmt: skip
                said = json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")
                head.append(f'<script type="application/ld+json">{said}</script>')
        # by function: what is put in may hold a backslash
        out = _HEAD.sub(lambda _: "\n    ".join(head), self.template, count=1)
        if loc == "en":
            out = out.replace('<html lang="he" dir="rtl">', '<html lang="en" dir="ltr">', 1)
        if page.body:
            out = out.replace(_ROOT, f'<div id="root"><div class="served">{page.body}</div></div>')
        return out

    # -- what search engines ask for ---------------------------------------------------------

    def robots(self) -> str:
        """A server with no main address is somebody's own: not for a search engine. /api stays
        open, since a search engine that runs the viewer needs its answers (they say `noindex`)."""
        if self.main_url is None or self.texts is None:
            return "User-agent: *\nDisallow: /\n"
        return (
            "User-agent: *\nDisallow: /api/export/\nDisallow: /docs\nDisallow: /redoc\n"
            f"\nSitemap: {self.main_url}/sitemap.xml\n"
        )

    SITEMAPS = ("pages", "verses-he", "verses-en")

    def sitemap(self, name: str | None) -> Iterator[str] | None:
        """`/sitemap.xml` (None) lists the files; each holds addresses, at most 50,000."""
        if self.main_url is None or self.texts is None:
            return None
        ns = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'
        top = '<?xml version="1.0" encoding="UTF-8"?>\n'
        if name is None:
            files = "".join(f"<sitemap><loc>{self.main_url}/sitemaps/{s}.xml</loc></sitemap>\n"
                            for s in self.SITEMAPS)  # fmt: skip
            return iter([f"{top}<sitemapindex {ns}>\n{files}</sitemapindex>\n"])
        if name not in self.SITEMAPS:
            return None
        a = self.addresses
        if name == "pages":
            paths = [p for p in self.texts["he"]["pages"] if p not in PERSONAL]
            paths += [f"/browse/{b}" for b, v in enumerate(a.verses) if any(v)]
            paths += [f"/{a.address(f'c:{b}:{c}')}" for b, c in a.start]
            paths += [f"/{a.address(p)}" for p in a.parashot]
            pairs = [(p, x) for p in paths for x in LOCALES]
        else:
            pairs = [(f"/{a.address(f'v:{v}')}", name[-2:]) for v in range(a.n_verses)]

        def lines() -> Iterator[str]:
            yield f"{top}<urlset {ns}>\n"
            for i in range(0, len(pairs), 1000):
                yield "".join(f"<url><loc>{self.main_url}{self._at(p, x)}</loc></url>\n"
                              for p, x in pairs[i : i + 1000])  # fmt: skip
            yield "</urlset>\n"

        return lines()


# -- the pictures ------------------------------------------------------------------------------


class Cards:
    """Draws the cards, one at a time (a small server has one processor), and keeps the last."""

    def __init__(self, heads: Heads, cache: Any) -> None:
        self.heads, self.cache = heads, cache
        self._lock = threading.Lock()

    def _side(self, conn: sqlite3.Connection, u: dict[str, Any], loc: str,
              shared: frozenset[int] = frozenset()) -> Passage:  # fmt: skip
        from bsim.api.cards import Passage

        words: list[str] = []
        last = u["start_verse_id"] - 1
        first = u["start_verse_id"]
        for v in queries.verse_range(conn, first, min(u["end_verse_id"], first + CARD_WORDS)):
            words += v["display_tokens"]
            last = v["verse_id"]
            if len(words) >= CARD_WORDS:
                break
        return Passage(u[f"label_{loc}"], tuple(words), shared, more=last < u["end_verse_id"])

    def _shared(self, conn: sqlite3.Connection, a: int, b: int) -> dict[int, frozenset[int]]:
        """The display places of the content words two verses have in common, by verse."""
        at: dict[int, dict[str, set[int]]] = {a: {}, b: {}}
        for w in queries.words(conn, [a, b]):
            if w["display_idx"] is not None:
                for lemma in w["content_lemmas"].split():
                    at[w["verse_id"]].setdefault(lemma, set()).add(w["display_idx"])
        both = at[a].keys() & at[b].keys()
        return {v: frozenset(i for lem in both for i in at[v][lem]) for v in (a, b)}

    def draw(self, conn: sqlite3.Connection, path: str) -> bytes | None:
        """The picture at `/cards/<path>.png`, or None where the path names no passage."""
        t = self.heads.texts
        if t is None or len(path) > 200:
            return None
        found = self.cache.get(path)
        if found is not None:
            return found
        parts = path.split("/")
        loc = "en" if parts[0] == "en" else "he"
        if loc == "en":
            parts = parts[1:]
        units: list[dict[str, Any]] = []
        if parts != ["site"]:
            pair = len(parts) == 3 and parts[0] == "compare"
            ids = (
                [self.heads.addresses.of_ref(r) for r in parts[1:]]
                if pair
                else [self.heads.addresses.unit(parts)]
            )
            got = [queries.unit(conn, i) if i else None for i in ids]
            units = [u for u in got if u is not None]
            if len(units) < len(ids):
                return None
            if not pair:
                other = self.heads.parallel(conn, units[0])
                units += [other] if other else []
        from bsim.api import cards

        site = (self.heads.main_url or "").partition("://")[2]
        name, rtl = t[loc]["name"], loc == "he"
        with self._lock:
            found = self.cache.get(path)  # another request drew it meanwhile
            if found is not None:
                return found
            if not units:
                png = cards.site_card(t[loc]["cardTitle"], t[loc]["cardLines"], name, site, rtl)
            else:
                shared: dict[int, frozenset[int]] = {}
                if len(units) == 2 and all(u["unit_type"] == "verse" for u in units):
                    shared = self._shared(conn, *(u["start_verse_id"] for u in units))
                sides = [self._side(conn, u, loc, shared.get(u["start_verse_id"], frozenset()))
                         for u in units]  # fmt: skip
                second = sides[1] if len(sides) > 1 else None
                png = cards.passage_card(sides[0], second, name, site, rtl)
            self.cache.put(path, png)
        return png
