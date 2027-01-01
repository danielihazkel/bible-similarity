"""Response models of `api/routes/core.py` (DESIGN.md §10)."""

from __future__ import annotations

from typing import Any, Literal

from bsim.api.models.common import (
    ApiModel,
    BookCount,
    ConcordanceHit,
    Exclude,
    GoldLink,
    LemmaForm,
    LemmaStat,
    Page,
    UnitSummary,
    UnitType,
    Verse,
)
from bsim.api.models.notes import PairNote
from bsim.api.models.vocabulary import LemmaFirst

Mode = Literal["lexical", "semantic", "fused", "structural", "domain", "syntax", "teamim"]


SearchMode = Literal["lexical", "semantic", "fused"]  # no morphology for free text


class CanonBook(ApiModel):
    slug: str  # its name in an address: `1-samuel`
    verses: list[int]  # of each chapter, the first first


class CanonParasha(ApiModel):
    unit_id: str
    slug: str


class Canon(ApiModel):
    books: list[CanonBook]  # by book_id
    pericopes: list[int]  # the verses of `s:1`, `s:2`, …, one after the other over the whole text
    parashot: list[CanonParasha]


class UnitDetail(ApiModel):
    unit: UnitSummary
    verses: list[Verse]
    parents: list[UnitSummary]  # the units of the other types that contain its first verse
    prev_id: str | None
    next_id: str | None


class Breakdown(ApiModel):
    """`lex_*` / `sem_*` are set on fused results only (a list missing the target: None); `phr_*`
    on fused results of a unit type whose fusion has the phrase list (§16.50)."""

    score: float
    lex_score: float | None = None
    lex_rank: int | None = None
    sem_score: float | None = None
    sem_rank: int | None = None
    phr_score: float | None = None
    phr_rank: int | None = None


class PhraseInfo(ApiModel):
    score: float  # local-alignment score (idf-weighted matched lemmas minus penalties)
    n_tokens: int  # matched lemma tokens


class Close(ApiModel):
    """How close a hit is, in a word (D176)."""

    level: Literal["same", "much", "meaning", "some", "loose"]
    share: float  # of the wording the two have in common, rare words counting more (0-1)
    meaning: float | None  # the semantic list's score; None: not in that list
    words: list[LemmaForm]  # the rarest words both have


class Hit(Breakdown):
    rank: int
    unit: UnitSummary
    verse: Verse | None = None  # verse hits
    preview: str | None = None  # larger units: start of the first verse's display text
    link: GoldLink | None = None  # None: not a Sefaria-linked pair
    phrase: PhraseInfo | None = None  # verse hits sharing an aligned phrase with the source
    cocited: int | None = None  # verse hits: rabbinic passages citing the two together (§16.94)
    close: Close | None = None  # None: no levels for the unit type (paragraphs, parashot)


Closest = Literal["all", "clear", "strong"]  # every hit | at least some likeness | the closest
HitOrder = Literal["closest", "canon"]


class SimilarResponse(ApiModel):
    unit: UnitSummary
    mode: Mode
    k: int
    exclude: list[Exclude]
    hits: list[Hit]
    phrases: bool = False  # the fused list has a third list: the phrases the units share (§16.50)
    listed: int  # hits the stored list has without `within` and `close` (at most `retrieval.k`)
    matching: int  # of them, those the two filters leave; `hits` is their first `k`


class Discovery(ApiModel):
    """An unordered strong pair without a Sefaria link (`a` = the earlier unit)."""

    score: float
    tie: float  # secondary sort: semantic score for fused pairs, else the score
    rank_ab: int | None  # rank of b in a's list; None when b is not in it
    rank_ba: int | None
    a: UnitSummary
    b: UnitSummary
    a_verse: Verse | None = None  # verse pairs
    b_verse: Verse | None = None
    a_preview: str | None = None  # larger units
    b_preview: str | None = None
    note: PairNote | None = None  # Claude's reading of a verse pair (§16.88); personal servers


class DiscoveriesResponse(Page[Discovery]):
    unit_type: UnitType
    mode: Mode
    book: int | None
    cross_book: bool
    unit: str | None  # only the pairs this unit is in


class WordRef(ApiModel):
    idx: int  # words.idx (OSHB word order)
    display_idx: int | None  # index into the verse's display_tokens; None when unaligned
    in_formula: bool


class SharedLemma(ApiModel):
    lemma: str
    he_lemma: str
    formula: bool  # every occurrence in both verses lies inside a formula
    a_words: list[WordRef]
    b_words: list[WordRef]


class ExplainResponse(ApiModel):
    a: int
    b: int
    shared: list[SharedLemma]


class Pair(ApiModel):
    src: int  # verse_id in the "from" unit
    tgt: int  # its best-matching verse_id in the other unit
    cosine: float
    shared: list[LemmaForm]


class CompareResponse(ApiModel):
    a: UnitSummary
    b: UnitSummary
    bma: float  # ½(mean best cosine A→B + mean best cosine B→A)
    a_to_b: list[Pair]
    b_to_a: list[Pair]
    verses: dict[int, Verse]  # every verse of A and B, by verse_id


class SearchHit(Breakdown):
    rank: int
    verse: Verse
    label_en: str
    label_he: str
    marks: list[int] = []  # the verse's display tokens that are words of the query
    found: int = 0  # how many of the query's different words (`SearchResponse.n_words`) it has


class NearWord(ApiModel):
    word: str
    query: str  # the whole query with it in the place of the word not found
    n_verses: int


class NotFound(ApiModel):
    """A word of the query that no verse has, and the Tanakh's words spelled most like it."""

    word: str
    near: list[NearWord]


class SearchResponse(ApiModel):
    book: int | None = None
    query: str
    normalized: str
    tokens: list[str]  # lexical tokens after prefix stripping (bigrams not listed)
    mode: Mode
    k: int
    n_words: int = 0  # the query's different words
    not_found: list[NotFound] = []
    hits: list[SearchHit]


class ResolveResponse(ApiModel):
    query: str
    unit: UnitSummary | None  # the verse or chapter the query names; None if it is not a reference


class LemmaLookup(ApiModel):
    query: str
    items: list[LemmaStat]  # exact matches first, then prefixes; the commonest first


class RootRef(ApiModel):
    """A content lemma's root family (DESIGN.md §16.38), when the family has other words."""

    lemma: str
    root: str  # Strong's number of the root
    root_he: str  # the root's Strong's headword


class WordDetail(ApiModel):
    idx: int
    display_idx: int | None
    surface: str  # OSHB (WLC) form, morphemes separated by `/`
    lemma: str  # raw OSHB lemma attribute, e.g. b/7225
    morph: str | None  # OSHB code, e.g. HR/Ncfsa
    morph_he: list[str]  # Hebrew description per morpheme (text/morph.py)
    in_formula: bool
    lemmas: list[LemmaStat]  # its content lemmas
    domains: list[str]  # SDBH domain codes of its content morphemes (`/domains` names them)
    roots: list[RootRef] = []  # its content lemmas' root families (`bsim roots`)


class ConcordanceResponse(Page[ConcordanceHit]):
    lemma: str
    he_lemma: str
    n_words: int
    n_verses: int
    by_book: list[BookCount]  # canon order, books without it left out
    book: int | None
    first: LemmaFirst | None = None  # its place in the vocabulary (`bsim vocabulary`; None without)


class Meta(ApiModel):
    build: dict[str, Any]  # the DB `meta` table
    runtime: dict[str, Any]


class EvalResponse(ApiModel):
    splits: dict[str, Any]  # artifacts/eval/metrics.json `splits` (empty before `bsim eval`)
    openbible: dict[str, Any] | None  # artifacts/eval/openbible.json
    etcbc: dict[str, Any] | None  # artifacts/eval/etcbc.json
    supervision: dict[str, Any] | None  # artifacts/eval/supervision_experiments.json
    encoders: dict[str, Any] | None  # artifacts/eval/encoder_experiments.json
    units: dict[str, Any] | None  # artifacts/eval/unit_experiments.json
    final: dict[str, dict[str, str]]  # unit type -> mode -> system served for it
