"""Response models of `api/routes/cocited.py` (DESIGN.md §16.94)."""

from __future__ import annotations

from typing import Any, Literal

from bsim.api.models.common import ApiModel, Page, Verse

CocitedCorpus = Literal["mishnah", "tosefta", "bavli", "yerushalmi", "midrash"]
CocitedFused = Literal["in", "out"]  # the pair in a fused list of the two verses, or in neither


class CocitedSource(ApiModel):
    """A passage that cites both verses."""

    corpus: CocitedCorpus
    cite: str  # as Sefaria cites it (Berakhot 2a:1)
    label: str  # in Hebrew, as printed editions cite it
    url: str  # the passage on Sefaria, in Hebrew


class CocitedPair(ApiModel):
    """Two verses one rabbinic passage cites together."""

    pair_id: int
    a_ref: str
    a_ref_he: str
    b_ref: str
    b_ref_he: str
    passages: int  # passages citing both
    corpora: int  # the corpora those are of
    by_corpus: dict[str, int]  # corpus -> its passages (the corpora that have one)
    fused_rank: int | None  # the better rank of the two fused lists; None: in neither
    sefaria: bool  # Sefaria links the two verses too
    known: str | None  # where the tradition joins them, for a pair named in advance
    known_he: str | None  # ... in Hebrew
    same_book: bool
    a_verse: Verse
    b_verse: Verse
    sources: list[CocitedSource]  # at most serve.cocited.max_sources


class CocitedPairs(Page[CocitedPair]):
    corpus: CocitedCorpus | None
    fused: CocitedFused | None
    least: int
    known: bool
    between: bool
    book: int | None
    unit: str | None


class CocitedKnown(ApiModel):
    """A pair named in advance (`cocited.known`)."""

    where: str  # the passage the tradition reads them in, as the config names it
    where_he: str  # ... in Hebrew, as printed editions cite it
    a_vid: int
    b_vid: int
    a_ref: str
    a_ref_he: str
    b_ref: str
    b_ref_he: str
    found: bool
    pair_id: int | None
    passages: int
    long_only: bool  # cited together only by a passage left out as a list


class CocitedResponse(ApiModel):
    citations: int
    passages: int
    passages_used: int  # passages citing two verses or more, up to `max_verses`
    passages_long: int  # ... citing more: left out
    pairs: int
    pairs_repeated: int  # cited together by two passages or more
    pairs_between_books: int
    pairs_sefaria: int  # pairs Sefaria links too
    by_corpus: dict[str, int]  # corpus -> pairs it cites together
    in_fused: int
    share: float  # of the pairs, in a fused list (`top_k`) of either verse
    null: dict[str, float]  # `canon` / `book`: the mean share under each shuffle
    null_max: dict[str, float]
    p: dict[str, float]
    holds: bool
    book_holds: bool
    leads: int
    known: list[CocitedKnown]
    known_found: int
    known_holds: bool
    gold: dict[str, Any] | None  # the final lists on the dev gold (see `cocitation.score_gold`)
    max_verses: int
    top_k: int
    shuffles: int
    alpha: float
    lead_min_passages: int
    window: int
