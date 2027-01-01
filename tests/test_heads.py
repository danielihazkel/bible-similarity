"""Page heads, 404s, robots and sitemap, and the share cards (`api/heads.py`, `api/cards.py`,
D175)."""

import json
import os
import re
import struct
from html import unescape
from pathlib import Path
from urllib.parse import quote

import pytest
from fastapi.testclient import TestClient

from bsim.api import cards
from bsim.api.app import create_app
from test_api import fake_encoder

SITE = "https://site.test"
DRAWN = [
    "site", "en/site", "genesis/1/1",
    "en/genesis/1/1", "genesis/1", "compare/genesis.1.1/genesis.1.2",
]  # fmt: skip
MISSING = [
    "/genesis/99", "/genesis/1/99", "/nowhere", "/en/nowhere",
    "/browse/77", "/wp-login.php", "/unit/v:999", "/parasha/none",
]  # fmt: skip


def texts(name: str) -> dict:
    words = ("closest", "similar", "read", "neighbourhood", "compareNote", "bookNote")
    return {
        "name": name,
        "pages": {"/": [name, "the site"], "/findings": ["Findings", "what <holds>"],
                  "/compare": ["Compare", "two"], "/roots": ["Roots", "words"],
                  "/notebook": ["Notebook", "yours"]},
        "cardTitle": name, "cardLines": ["a", "b"], "compare": "{a} ↔ {b}",
        "previous": "Before", "next": "After", "missing": "Nothing here",
        **{w: f"{w} {{label}}{{other}}{{book}}{{a}}{{b}}" for w in words},
    }  # fmt: skip


@pytest.fixture
def site(built):
    """A server with a viewer build, its main address set (`serve` of the config) or not."""
    cfg, _ = built
    dist = Path(cfg["paths"]["web_dist"])
    dist.mkdir(parents=True)
    (dist / "index.html").write_text(
        '<html lang="he" dir="rtl"><head><title>x</title></head>'
        '<body><div id="root"></div></body></html>', encoding="utf-8")  # fmt: skip
    (dist / "pages.json").write_text(
        json.dumps({"he": texts("אתר"), "en": texts("Site")}), encoding="utf-8")  # fmt: skip

    def make(**serve):
        cfg["serve"].update({"main_url": SITE, "personal": True, **serve})
        return TestClient(create_app(cfg, encoder=fake_encoder, log=lambda _: None))

    return make


def meta(html: str, key: str) -> str | None:
    m = re.search(rf'<meta (?:name|property)="{re.escape(key)}" content="([^"]*)"', html)
    return unescape(m[1]) if m else None


def test_a_passage_says_what_it_is_without_javascript(site):
    client = site()
    he, en = client.get("/genesis/1/2").text, client.get("/en/genesis/1/2").text
    assert '<html lang="he" dir="rtl">' in he and '<html lang="en" dir="ltr">' in en
    for html, pre in ((he, ""), (en, "/en")):
        assert f'<link rel="canonical" href="{SITE}{pre}/genesis/1/2" />' in html
        assert f'hreflang="he" href="{SITE}/genesis/1/2"' in html
        assert f'hreflang="en" href="{SITE}/en/genesis/1/2"' in html
        assert meta(html, "og:image") == f"{SITE}/cards{pre}/genesis/1/2.png"
        assert meta(html, "og:url") == f"{SITE}{pre}/genesis/1/2"
        assert meta(html, "robots") is None
        # the verse, the passages like it and the way on, as links in the page's own language
        body = html.split('<div id="root">')[1]
        assert "<h1>" in body and f'<a href="{pre}/genesis/1/1">' in body
        links = re.findall(r'href="([^"]+)"', body)
        assert all(link.startswith("/en/") == bool(pre) for link in links if link != "/en")
        for link in links:
            assert client.get(link, follow_redirects=False).status_code == 200, link
    data = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', he)[1])
    items = data["itemListElement"]
    assert [i["position"] for i in items] == [1, 2, 3, 4]
    assert items[-1]["item"] == f"{SITE}/genesis/1/2"


def test_the_views_of_a_passage_have_its_address(site):
    client = site()
    for path in ("/read/genesis/1", "/neighbourhood/genesis/1", "/genesis/1?mode=semantic"):
        assert f'rel="canonical" href="{SITE}/genesis/1"' in client.get(path).text, path
    html = client.get("/compare?a=genesis.1&b=genesis.2&marks=changes").text
    assert unescape(re.search(r'canonical" href="([^"]+)"', html)[1]) == (
        f"{SITE}/compare?a=genesis.1&b=genesis.2"
    )
    assert client.get(meta(html, "og:image").removeprefix(SITE)).status_code == 200


def test_other_pages_and_the_ones_that_are_not_there(site):
    client = site()
    html = client.get("/findings").text
    assert "<title>Findings · אתר</title>" in html
    assert meta(html, "description") == "what <holds>"  # escaped in the page
    assert meta(html, "og:image") == f"{SITE}/cards/site.png"
    assert client.get("/browse/0").status_code == 200
    for path in MISSING:
        r = client.get(path)
        assert r.status_code == 404 and '<div id="root">' in r.text, path
        assert meta(r.text, "robots") == "noindex" and "og:image" not in r.text, path
    assert client.head("/genesis/1").status_code == 200
    assert client.head("/genesis/99").status_code == 404
    # your own pages: never listed, and not there on a public server
    assert meta(client.get("/notebook").text, "robots") == "noindex"
    assert site(personal=False).get("/notebook").status_code == 404


def test_an_address_cannot_write_into_the_page(site):
    client = site()
    script = '"><script>alert(1)</script>'
    for path in (f"/{quote(script)}/1", f"/{quote(script)}", f"/compare?a={script}&b=x"):
        assert "alert(1)" not in client.get(path).text


def test_robots_and_sitemap(site):
    client = site()
    robots = client.get("/robots.txt").text
    assert f"Sitemap: {SITE}/sitemap.xml" in robots and "Disallow: /\n" not in robots
    assert client.get("/api/books").headers["x-robots-tag"] == "noindex"
    files = re.findall("<loc>(.*?)</loc>", client.get("/sitemap.xml").text)
    assert len(files) == 3
    maps = [client.get(f.removeprefix(SITE)).text for f in files]
    found = [u for text in maps for u in re.findall("<loc>(.*?)</loc>", text)]
    assert len(found) == len(set(found)) and f"{SITE}/en/genesis/1/2" in found
    assert not [u for u in found if u.endswith("/notebook")]
    for u in found:  # each is a page, at its own address
        r = client.get(u.removeprefix(SITE) or "/", follow_redirects=False)
        assert r.status_code == 200 and f'rel="canonical" href="{u}"' in r.text, u
    assert client.get("/sitemaps/none.xml").status_code == 404


def test_somebody_s_own_server_is_not_for_a_search_engine(site):
    client = site(main_url=None)
    assert client.get("/robots.txt").text == "User-agent: *\nDisallow: /\n"
    assert client.get("/sitemap.xml").status_code == 404
    html = client.get("/genesis/1").text
    assert meta(html, "robots") == "noindex"
    assert meta(html, "og:image") == "http://testserver/cards/genesis/1.png"


def size_of(png: bytes) -> tuple[int, int]:
    assert png[:8] == b"\x89PNG\r\n\x1a\n"
    return struct.unpack(">II", png[16:24])


def test_cards(site):
    client = site()
    seen = set()
    for path in DRAWN:
        r = client.get(f"/cards/{path}.png")
        assert r.status_code == 200 and r.headers["content-type"] == "image/png", path
        assert size_of(r.content) == (1200, 630)
        seen.add(r.content)
        assert client.get(f"/cards/{path}.png").content == r.content  # the kept one
    assert len(seen) == 6
    for path in ("genesis/99", "nothing", "compare/genesis.1/x", "x/" * 300):
        assert client.get(f"/cards/{path}.png").status_code == 404, path


def test_a_long_passage_is_cut_at_a_word():
    words = ("וַיֹּאמֶר", "אֶל־", "מֹשֶׁה") * 12
    p = cards.Passage("x", words)
    lines, whole = cards._wrap(p, 39)
    assert not whole and len(lines) == cards.LINES
    assert lines[-1][-1] == [("…", False)]
    for line in lines:
        width = sum(cards._shape(t).width for c in line for t, _ in c) * 0.039
        assert width + cards._shape(" ").width * 0.039 * (len(line) - 1) <= cards.TEXT_W + 1
    # a maqaf keeps its words together
    assert [("אֶל־", False), ("מֹשֶׁה", False)] in lines[0]


def test_two_lines_are_balanced():
    lines, whole = cards._wrap(cards.Passage("x", ("דבר",) * 13), 60)
    assert whole and [len(x) for x in lines] in ([13], [7, 6])


def test_vowels_stand_under_their_letters():
    """The fonts place marks; without that a vowel would take room of its own."""
    assert cards._shape("בָּרָא").width == pytest.approx(cards._shape("ברא").width, rel=0.02)


def test_a_new_build_is_served_without_a_restart(site, built):
    client = site()
    assert "new.js" not in client.get("/genesis/1").text
    index = Path(built[0]["paths"]["web_dist"]) / "index.html"
    was = index.stat().st_mtime_ns
    index.write_text(index.read_text("utf-8").replace("</head>", "new.js</head>"), "utf-8")
    os.utime(index, ns=(was + 10**9, was + 10**9))
    assert "new.js" in client.get("/genesis/1").text
