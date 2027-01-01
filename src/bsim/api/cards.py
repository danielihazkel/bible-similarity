"""The picture a shared link shows (DESIGN.md §11, D175): a parchment card of 1200 x 630 with a
passage, the passage closest to it and the words the two share in gold.

HarfBuzz places the letters, vowels and accents (`uharfbuzz`), each glyph is written as an outline
into an SVG, and `resvg` turns that into a PNG, so the server needs no font or text library of the
system. The fonts are the viewer's own Noto Serif Hebrew (`assets/fonts`, OFL)."""

from __future__ import annotations

from dataclasses import dataclass, field
from functools import cache, lru_cache
from pathlib import Path

import resvg_py
import uharfbuzz as hb

WIDTH, HEIGHT = 1200, 630
FONTS = Path(__file__).resolve().parents[1] / "assets" / "fonts"
PAPER, FRAME, INK = "#faf6ee", "#d9c9a8", "#2b2118"
BROWN, GOLD, SOFT = "#6b4f2a", "#a8690a", "#7a6c58"
TEXT_W = 1040  # a line of text at most
SIZES = (60, 54, 48, 43, 39)  # the largest at which both passages fit their lines and the card
MAX_H = 455  # the two passages and the sign between them at most
LABEL = 34
GAP = 84
LINES = 2
MAQAF = "־"


@dataclass(frozen=True)
class Passage:
    """One side of a card: its name and its first words (as displayed), `shared` the places of
    those in gold."""

    label: str
    words: tuple[str, ...]
    shared: frozenset[int] = field(default_factory=frozenset)
    more: bool = False  # the passage goes on after `words`


class _SvgPen:
    """A fontTools-style pen writing an SVG path."""

    def __init__(self) -> None:
        self.d: list[str] = []

    def moveTo(self, p: tuple[float, float]) -> None:  # noqa: N802
        self.d.append(f"M{p[0]:g} {p[1]:g}")

    def lineTo(self, p: tuple[float, float]) -> None:  # noqa: N802
        self.d.append(f"L{p[0]:g} {p[1]:g}")

    def curveTo(self, *p: tuple[float, float]) -> None:  # noqa: N802
        self.d.append("C" + " ".join(f"{x:g} {y:g}" for x, y in p))

    def qCurveTo(self, *p: tuple[float, float]) -> None:  # noqa: N802
        self.d.append("Q" + " ".join(f"{x:g} {y:g}" for x, y in p))

    def closePath(self) -> None:  # noqa: N802
        self.d.append("Z")

    endPath = closePath  # noqa: N815


class _Font:
    def __init__(self, path: Path) -> None:
        face = hb.Face(path.read_bytes())
        self.font, self.upem = hb.Font(face), face.upem
        self.codepoints = frozenset(face.unicodes)
        self.outlines: dict[int, str] = {}

    def outline(self, glyph: int) -> str:
        if glyph not in self.outlines:
            pen = _SvgPen()
            self.font.draw_glyph_with_pen(glyph, pen)
            self.outlines[glyph] = "".join(pen.d)
        return self.outlines[glyph]


@cache
def _fonts(weight: int) -> tuple[_Font, _Font]:
    return tuple(_Font(FONTS / f"NotoSerifHebrew-{s}-{weight}.ttf") for s in ("hebrew", "latin"))  # type: ignore[return-value]


@dataclass(frozen=True)
class _Shaped:
    """Text at 1 unit = 1/1000 of its size: outlines and their places from its left edge."""

    glyphs: tuple[tuple[str, float, float, float], ...]  # outline, x, y, scale
    width: float


@lru_cache(maxsize=4096)
def _shape(text: str, weight: int = 400, rtl: bool = True) -> _Shaped:
    """`text` in one line; a letter the Hebrew font lacks comes from the Latin one."""
    hebrew, latin = _fonts(weight)
    runs: list[tuple[_Font, str]] = []
    for ch in text:
        font = hebrew if ord(ch) in hebrew.codepoints else latin
        if not rtl and ord(ch) in latin.codepoints:
            font = latin
        if runs and runs[-1][0] is font:
            runs[-1] = (font, runs[-1][1] + ch)
        else:
            runs.append((font, ch))
    x, out = 0.0, []
    for font, run in reversed(runs) if rtl else runs:
        buf = hb.Buffer()
        buf.add_str(run)
        buf.guess_segment_properties()
        buf.direction = "rtl" if rtl else "ltr"
        hb.shape(font.font, buf, {})
        k = 1000 / font.upem
        for info, pos in zip(buf.glyph_infos, buf.glyph_positions, strict=True):
            d = font.outline(info.codepoint)
            if d:
                out.append((d, x + pos.x_offset * k, pos.y_offset * k, k))
            x += pos.x_advance * k
    return _Shaped(tuple(out), x)


def _paths(s: _Shaped, x: float, y: float, size: float, fill: str) -> str:
    k = size / 1000
    return f'<g fill="{fill}">' + "".join(
        f'<path transform="translate({x + gx * k:.2f} {y - gy * k:.2f})'
        f' scale({gk * k:.5f} {-gk * k:.5f})" d="{d}"/>'
        for d, gx, gy, gk in s.glyphs
    ) + "</g>"  # fmt: skip


def _line(text: str, y: float, size: float, fill: str, weight: int, rtl: bool, cx: float) -> str:
    s = _shape(text, weight, rtl)
    return _paths(s, cx - s.width * size / 2000, y, size, fill)


Chunk = list[tuple[str, bool]]  # words written together (joined by a maqaf), and which are gold


def _chunks(p: Passage) -> list[Chunk]:
    out: list[Chunk] = []
    for i, w in enumerate(p.words):
        word = (w, i in p.shared)
        if out and out[-1][-1][0].endswith(MAQAF):
            out[-1].append(word)
        else:
            out.append([word])
    return out


def _wrap(p: Passage, size: float) -> tuple[list[list[Chunk]], bool]:
    """The passage in at most `LINES` lines, and whether all of it fits."""
    k = size / 1000
    space = _shape(" ").width * k
    end = _shape("…").width * k
    lines: list[list[Chunk]] = [[]]
    used, whole = 0.0, True
    for c in _chunks(p):
        w = sum(_shape(t).width for t, _ in c) * k
        if lines[-1] and used + space + w > TEXT_W:
            if len(lines) == LINES:
                whole = False
                break
            lines.append([])
            used = 0.0
        used += (space if lines[-1] else 0) + w
        lines[-1].append(c)
    if not whole or p.more:
        while len(lines[-1]) > 1 and used + end > TEXT_W:
            used -= space + sum(_shape(t).width for t, _ in lines[-1].pop()) * k
        lines[-1].append([("…", False)])
    return (_balanced(lines) if whole and not p.more else lines), whole


def _balanced(lines: list[list[Chunk]]) -> list[list[Chunk]]:
    """Two lines of about one width, the first the longer, rather than a last word on its own."""
    if len(lines) != 2:
        return lines
    words = lines[0] + lines[1]
    widths = [sum(_shape(t).width for t, _ in c) for c in words]
    space = _shape(" ").width
    total, first = sum(widths) + space * (len(words) - 2), 0.0
    for i, w in enumerate(widths[:-1]):
        first += w + (space if i else 0)
        if first >= total - first:
            return [words[: i + 1], words[i + 1 :]] if i + 1 <= len(lines[0]) else lines
    return lines


def _text(lines: list[list[Chunk]], y: float, size: float, leading: float) -> str:
    k = size / 1000
    space = _shape(" ").width * k
    out = []
    for n, line in enumerate(lines):
        width = sum(sum(_shape(t).width for t, _ in c) * k for c in line)
        width += space * (len(line) - 1)
        x = WIDTH / 2 + width / 2  # from the right
        for c in line:
            for t, gold in c:
                s = _shape(t)
                x -= s.width * k
                out.append(_paths(s, x, y + n * leading, size, GOLD if gold else INK))
            x -= space
    return "".join(out)


def _svg(body: str) -> bytes:
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{WIDTH}" height="{HEIGHT}">'
        f'<rect width="{WIDTH}" height="{HEIGHT}" fill="{PAPER}"/>'
        f'<rect x="22" y="22" width="{WIDTH - 44}" height="{HEIGHT - 44}" fill="none"'
        f' stroke="{FRAME}" stroke-width="3"/>'
        f'<rect x="31" y="31" width="{WIDTH - 62}" height="{HEIGHT - 62}" fill="none"'
        f' stroke="{FRAME}" stroke-width="1"/>{body}</svg>'
    )
    return bytes(resvg_py.svg_to_bytes(svg_string=svg))


def _foot(name: str, site: str, rtl: bool) -> str:
    return _line(name, 584, 27, BROWN, 600, rtl, WIDTH / 2) + (
        _paths(_shape(site, 400, False), 58, 582, 22, SOFT) if site else ""
    )


def passage_card(a: Passage, b: Passage | None, name: str, site: str, rtl: bool) -> bytes:
    """A passage and the one closest to it (or the passage alone), as a PNG. `name` is the site's,
    `site` its address; `rtl`: whether the labels are Hebrew (the text always is)."""
    sides = [a] if b is None else [a, b]
    gap = GAP if b is not None else 0
    for size in SIZES:
        wrapped = [_wrap(p, size) for p in sides]
        leading = size * 1.5
        # each side: its name, then its lines
        heights = [LABEL * 1.1 + size * 1.35 + leading * (len(lines) - 1) for lines, _ in wrapped]
        if all(whole for _, whole in wrapped) and sum(heights) + gap <= MAX_H:
            break
    y = 40 + (500 - sum(heights) - gap) / 2  # in the middle of the frame, over the foot
    body = ""
    for i, (p, (lines, _), h) in enumerate(zip(sides, wrapped, heights, strict=True)):
        body += _line(p.label, y + LABEL * 0.9, LABEL, BROWN, 600, rtl, WIDTH / 2)
        body += _text(lines, y + LABEL * 1.1 + size * 1.1, size, leading)
        y += h
        if i == 0 and b is not None:
            mid = y + gap / 2 + 2
            for x1, x2 in ((380, 560), (640, 820)):
                body += f'<path d="M{x1} {mid:.1f}H{x2}" stroke="{FRAME}" stroke-width="2"/>'
            # the sign of likeness, drawn: two waves
            for dy in (-6, 7):
                body += (
                    f'<path d="M580 {mid + dy:.1f}q10 -11 20 0t20 0" fill="none" stroke="{GOLD}"'
                    ' stroke-width="4" stroke-linecap="round"/>'
                )
            y += gap
    return _svg(body + _foot(name, site, rtl))


def site_card(title: str, lines: list[str], name: str, site: str, rtl: bool) -> bytes:
    """The card of every page that is no passage: what the site is, in its language."""
    size = min(76, TEXT_W * 1000 / _shape(title, 600, rtl).width)
    body = _line(title, 245, size, INK, 600, rtl, WIDTH / 2)
    for i, t in enumerate(lines):
        body += _line(t, 345 + i * 56, 36, BROWN, 400, rtl, WIDTH / 2)
    return _svg(body + _foot(name, site, rtl))
