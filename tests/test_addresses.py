"""The readable addresses (`api/addresses.py`, D174)."""

import re
import sqlite3

import pytest

from bsim.api.addresses import BOOK_SLUGS, PAGE_NAMES, PART_PAGES, Addresses, slug
from bsim.config import PROJECT_ROOT
from bsim.data.canon import BOOKS

CHAPTERS = {0: [5, 4], 7: [3], 26: [6, 7, 2], 30: [4]}  # verses of each chapter, by book
PERICOPES = [3, 4, 2, 3, 6, 7, 2, 1, 3]  # the second over two chapters, the eighth of one verse


@pytest.fixture
def addresses() -> Addresses:
    conn = sqlite3.connect(":memory:")
    conn.execute("CREATE TABLE verses (verse_id INTEGER, book_id INTEGER, chapter INTEGER)")
    conn.execute(
        "CREATE TABLE units (unit_id, unit_type, start_verse_id INTEGER, n_verses INTEGER)"
    )
    vid = 0
    for book, counts in CHAPTERS.items():
        for c, n in enumerate(counts, 1):
            for _ in range(n):
                conn.execute("INSERT INTO verses VALUES (?, ?, ?)", (vid, book, c))
                vid += 1
    at = 0
    for i, n in enumerate(PERICOPES, 1):
        conn.execute("INSERT INTO units VALUES (?, 'pericope', ?, ?)", (f"s:{i}", at, n))
        at += n
    assert at == vid
    for u, first in (("p:Noach", 0), ("p:Lech Lecha", 5), ("p:V'Zot HaBerachah", 9)):
        conn.execute("INSERT INTO units VALUES (?, 'parasha', ?, 1)", (u, first))
    return Addresses(conn)


def test_book_names():
    assert len(set(BOOK_SLUGS)) == len(BOOKS)
    assert (BOOK_SLUGS[7], BOOK_SLUGS[29]) == ("1-samuel", "song-of-songs")
    assert slug("Ha'Azinu") == "haazinu"


def test_every_unit_has_its_own_address(addresses):
    units = [f"v:{v}" for v in range(addresses.n_verses)]
    units += [f"c:{b}:{c}" for b, counts in CHAPTERS.items() for c in range(1, len(counts) + 1)]
    units += [f"s:{i}" for i in range(1, len(PERICOPES) + 1)] + list(addresses.parashot)
    found = {u: addresses.address(u) for u in units}
    assert len(set(found.values())) == len(units) and None not in found.values()
    for u, a in found.items():
        assert addresses.unit(a.split("/")) == u
        assert addresses.unit(addresses.ref(u).split(".", 2)) == u
    assert found["v:12"] == "psalms/1/1"
    assert found["s:2"] == "genesis/1/4-2.2"  # over two chapters
    assert found["s:8"] == "ruth/1/1-1"  # one verse, and not the verse's own address
    assert found["p:Lech Lecha"] == "parasha/lech-lecha"


NO_UNIT = [
    "v:99", "v:-1", "v:x", "c:0:3", "c:1:1", "s:0", "s:10", "p:x", "", "v:²", "c:0",
    "v:99999999999",
]  # fmt: skip


@pytest.mark.parametrize("unit_id", NO_UNIT)
def test_no_such_unit(addresses, unit_id):
    assert addresses.address(unit_id) is None
    assert addresses.ref(unit_id) == unit_id


@pytest.mark.parametrize(
    ("path", "query", "to"),
    [
        ("unit/v:12", "mode=semantic&k=20", "/psalms/1/1?mode=semantic&k=20"),
        ("unit/c:26:2", "", "/psalms/2"),
        ("read/c:26:2", "layers=mood", "/read/psalms/2?layers=mood"),
        ("neighbourhood/s:2", "", "/neighbourhood/genesis/1/4-2.2"),
        ("en/unit/p:Noach", "", "/en/parasha/noach"),
        ("compare", "a=c:26:1&b=c%3A26%3A2&m=1", "/compare?a=psalms.1&b=psalms.2&m=1"),
        ("תהילים/א/ב", "", "/psalms/1/2"),
        ("read/תהלים/ב", "", "/read/psalms/2"),
        ("ps/2", "", "/psalms/2"),
        ("1sam/1/2", "", "/1-samuel/1/2"),
        ("psalms/02", "", "/psalms/2"),
        ("genesis/1/1-2", "", "/genesis/1/1"),  # no paragraph: its first verse
        ("genesis", "", "/browse/0"),
        ("unit/v:12", "q=א%20b&x=1+2", "/psalms/1/1?q=%D7%90%20b&x=1+2"),  # raw letters
    ],
)  # fmt: skip
def test_redirects(addresses, path, query, to):
    assert addresses.redirect(path, query) == to
    # where it leads stays put
    at, _, q = to.partition("?")
    assert addresses.redirect(at.lstrip("/"), q) is None


STAYS = [
    "", "en", "psalms", "psalms/1", "psalms/9", "psalms/1/99", "search", "unit/v:99", "browse/0",
    "sequences/1", "nothing/1", "a/b/c/d/e", "ruth/1/2/3",
]  # fmt: skip


@pytest.mark.parametrize("path", STAYS)
def test_no_redirect(addresses, path):
    assert addresses.redirect(path, "") is None


def test_no_page_of_the_viewer_has_a_book_s_name():
    """A route of `App.tsx` whose first part is a book's name would hide the book (or be hidden)."""
    app = (PROJECT_ROOT / "web" / "src" / "App.tsx").read_text("utf-8")
    routes = re.findall(r'path="([^":*][^"]*)"', app)
    assert len(routes) > 60
    assert {r for r in routes if r in BOOK_SLUGS} == PAGE_NAMES
    parted = {r.split("/")[0] for r in routes if "/" in r} - {"unit", "read", "neighbourhood"}
    assert parted == PART_PAGES - {"parasha"}
