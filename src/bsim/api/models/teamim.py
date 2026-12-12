"""Response models of `api/routes/teamim.py` (DESIGN.md §16.96)."""

from __future__ import annotations

from typing import Literal

from bsim.api.models.common import ApiModel, Page

TeamimSystem = Literal["prose", "poetic"]
TeamimKind = Literal["disjunctive", "conjunctive"]


class TeamimAccent(ApiModel):
    """An accent of one system and how often it is written."""

    system: TeamimSystem
    accent: str  # its key (`text/teamim.py`); the viewer names it
    kind: TeamimKind
    n: int
    verses: int
    books: int
    rare: bool  # at most `rare_max` in its system: its words are listed


class TeamimBook(ApiModel):
    book_id: int
    n: int


class TeamimAccentDetail(TeamimAccent):
    by_book: list[TeamimBook]


class TeamimKnown(ApiModel):
    """A count the tradition gives (`teamim.known`) against the text."""

    accents: list[str]
    system: TeamimSystem
    expected: int
    n: int
    listed: int | None  # verses the source lists; None: it gives the number only
    missing: list[str]  # listed, not found here
    extra: list[str]  # found here, not listed
    holds: bool


class TeamimClaim(ApiModel):
    """Chanted alike, built alike: the first neighbours by chant among a verse's neighbours by
    clause shape, against neighbours redrawn among verses of the same length."""

    verses: int
    pairs: int
    shared: float
    null_mean: float | None
    null_max: float | None
    p: float
    holds: bool
    top: int
    syntax_top: int
    min_accents: int


class TeamimShared(ApiModel):
    """A sign read as more than one accent, and whether the position tells them apart."""

    system: TeamimSystem
    sign: str
    accents: list[str]
    told_apart: bool


class TeamimSequence(ApiModel):
    """A whole-verse accent sequence and the verses chanted to it."""

    system: TeamimSystem
    seq: list[str]
    n: int
    verse_id: int  # the first of them
    label_en: str
    label_he: str


class TeamimScore(ApiModel):
    """A list's dev-split metrics by the Sefaria gold."""

    system: str
    ndcg: float
    mrr: float
    recall50: float
    queries: int


class TeamimResponse(ApiModel):
    verses: int
    poetic: int
    total: int  # accents read
    rare_max: int
    double: int  # prose verses written with two sets of accents
    sequences: int  # distinct whole-verse sequences
    mode_system: str
    max_n: int
    claim: TeamimClaim | None
    scores: list[TeamimScore]
    known: list[TeamimKnown]
    known_holds: bool
    shared: list[TeamimShared]
    accents: list[TeamimAccent]
    common: list[TeamimSequence]


class TeamimWord(ApiModel):
    """A word carrying a rare accent."""

    system: TeamimSystem
    accent: str
    verse_id: int
    display_idx: int
    word: str
    label_en: str
    label_he: str
    book_id: int


class TeamimWords(Page[TeamimWord]):
    system: TeamimSystem | None
    accent: str | None
