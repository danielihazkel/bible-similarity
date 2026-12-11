"""Response models of `api/routes/spelling.py` (DESIGN.md §16.95)."""

from __future__ import annotations

from typing import Any, Literal

from bsim.api.models.common import ApiModel, Page

SpellingOrder = Literal["n", "gap"]  # the most written first, or the widest late-early gap


class SpellingBook(ApiModel):
    """A book's occurrences of the forms written two ways."""

    book_id: int
    n: int
    full: int  # ... in a full spelling


class SpellingKnown(ApiModel):
    """A known answer (`spelling.known`): a side of a half in some books, or a count."""

    lemma: str
    spare: str | None  # the lemma's commonest spare and full spelling
    fuller: str | None
    book_ids: list[int]
    side: Literal["spare", "full"] | None
    expected: int | None  # the full spellings the Masorah counts in the whole Bible
    n: int
    full: int
    share: float | None
    holds: bool


class SpellingParallel(ApiModel):
    """Spelling-only differences between two books' parallel verses."""

    a_book: int
    b_book: int
    pairs: int
    a_fuller: int
    b_fuller: int


class SpellingResponse(ApiModel):
    words: int  # Hebrew words read (Aramaic and the qere of a ketiv left out)
    forms: int  # a lemma with its morphology
    two_ways: int  # forms with a fuller and a sparer spelling
    occurrences: int  # ... their occurrences
    full: int  # ... in a full spelling
    lemmas: int
    claim: dict[str, Any]  # early_full, late_full, difference, null_mean, null_max, p, holds, ...
    rest: dict[str, Any] | None  # the claim without the lemmas of the known answers
    shuffles: int
    alpha: float
    known: list[SpellingKnown]
    known_holds: bool
    synoptic: dict[str, Any] | None  # Chronicles against Samuel and Kings: pairs, later_fuller, p
    parallel_pairs: int | None
    parallels: list[SpellingParallel]
    books: list[SpellingBook]
    early: list[int]  # the book ids of `dating.early` and `dating.late`
    late: list[int]
    gap_min: int  # occurrences a lemma needs on each side to be ordered by its gap


class SpellingLemma(ApiModel):
    """A lemma with a form written two ways."""

    lemma: str
    spare: str | None  # its most written form's commonest spare spelling
    fuller: str | None
    forms: int
    n: int
    full: int
    early_n: int
    early_full: int
    late_n: int
    late_full: int


class SpellingLemmas(Page[SpellingLemma]):
    order: SpellingOrder
    q: str | None


class SpellingForm(ApiModel):
    """One spelling of a form."""

    form_id: int
    morph: str
    form: str
    full: bool
    n: int
    early: int
    late: int


class SpellingLemmaDetail(ApiModel):
    """A lemma's spellings and where each stands; empty when it is written one way."""

    lemma: str
    spare: str | None
    fuller: str | None
    n: int
    full: int
    forms: list[SpellingForm]
    books: list[SpellingBook]
