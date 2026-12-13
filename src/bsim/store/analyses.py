"""What each analysis stage puts in `results.sqlite` (DESIGN.md §9): its files, tables and meta.

One `Source` per stage: the folder under `paths.artifacts` it writes, each Parquet file and the
table it fills (columns as in `schema.sql`), and the keys of its `*.meta.json` copied into the DB
`meta`. A `required` file must exist (`bsim build-db` stops and names the stage); any other may be
missing, and its table is then empty (the stage was not run, or ran without `bsim lexicon` /
`bsim syntax`). A table's `fix` adapts a non-empty frame: integer flags, a book column, an id,
columns that artifacts of an older stage lack. `store/db.py` loads every source, inserts every
table and adds the meta.
"""

from __future__ import annotations

import json
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import pandas as pd

from bsim.config import resolve_path
from bsim.data.canon import BOOKS
from bsim.store.links import sequence_gold
from bsim.store.schema import COLUMNS


@dataclass(frozen=True)
class Context:
    """What a table's fix may need beyond its own frame."""

    cfg: dict[str, Any]
    verses: pd.DataFrame  # verse_id, book_id, ...
    gold: pd.DataFrame  # the Sefaria verse pairs (`links.gold_verse_pairs`)

    def book_of(self, verse_ids: pd.Series) -> pd.Series:
        return verse_ids.map(self.verses.set_index("verse_id").book_id)


Fix = Callable[[pd.DataFrame, Context], pd.DataFrame]


@dataclass(frozen=True)
class Table:
    name: str  # the DB table (its columns: schema.sql)
    stem: str  # the Parquet file under the source's folder
    required: bool = False
    fix: Fix | None = None


@dataclass(frozen=True)
class Source:
    stage: str  # `bsim {stage}` writes the folder
    folder: str  # under paths.artifacts
    tables: tuple[Table, ...]
    meta_file: str | None = None  # under the folder
    meta: Callable[[dict[str, Any], dict[str, Any]], dict[str, Any]] = field(
        default=lambda m, cfg: {}
    )  # (the meta file, cfg) -> DB meta entries


def keys(name: str, *names: str) -> Callable[[dict[str, Any], dict[str, Any]], dict[str, Any]]:
    """The DB meta entry `name`: these keys of the stage's meta file."""
    return lambda m, cfg: {name: {k: m.get(k) for k in names}}


def as_int(*cols: str) -> Fix:
    return lambda d, ctx: d.assign(**{c: d[c].astype(int) for c in cols})


def numbered(col: str) -> Fix:
    return lambda d, ctx: d.assign(**{col: range(1, len(d) + 1)})


def then(*fixes: Fix) -> Fix:
    def run(d: pd.DataFrame, ctx: Context) -> pd.DataFrame:
        for f in fixes:
            d = f(d, ctx)
        return d

    return run


def book_from(col: str) -> Fix:
    return lambda d, ctx: d.assign(book_id=ctx.book_of(d[col]))


def _sequences(d: pd.DataFrame, ctx: Context) -> pd.DataFrame:
    return sequence_gold(d, ctx.gold).assign(
        same_chapter=lambda x: x.same_chapter.astype(int),
        # artifacts from before reverse / mixed chains hold forward chains only
        direction=lambda x: x.direction if "direction" in x else "forward",
    )


def _parallelism(d: pd.DataFrame, ctx: Context) -> pd.DataFrame:
    if "clauses" not in d:  # artifacts from before the clause segmentation
        d = d.assign(clauses=d.cola, next_prob=None)
    if "relation" not in d:  # run without the lexicon
        d = d.assign(relation=None, relation_pairs=None)
    return d


def _entities(d: pd.DataFrame, ctx: Context) -> pd.DataFrame:
    if "kind_source" not in d:  # run without the lexicon
        d = d.assign(kind_cues=d.kind, kind_source="cues")
    return d


def _speakers(d: pd.DataFrame, ctx: Context) -> pd.DataFrame:
    return d.assign(books=[json.dumps([int(b) for b in bs]) for bs in d.books])


SOURCES: tuple[Source, ...] = (
    Source(
        "phrases",
        "phrases",
        (
            Table(
                "phrases",
                "verse",
                required=True,
                fix=lambda d, ctx: d.assign(a_book=ctx.book_of(d.a), b_book=ctx.book_of(d.b)),
            ),
        ),
    ),
    Source(
        "sequences",
        "sequences",
        (Table("sequences", "verse", required=True, fix=_sequences),),
    ),
    Source(
        "diffs",
        "diffs",
        (
            Table("diff_changes", "changes", required=True),
            Table("rewrites", "rewrites", required=True),
            Table("rewrite_profiles", "profiles", required=True),
        ),
        "diffs.meta.json",
        keys("diffs", "verse_pairs", "loose_pairs", "ops", "rewrites"),
    ),
    Source(
        "acrostics",
        "acrostics",
        (Table("acrostics", "units", required=True),),
        "acrostics.meta.json",
        keys("acrostics", "known_q", "known_recall", "report_q"),
    ),
    Source(
        "parallelism",
        "parallelism",
        (
            Table("parallelism", "verses", required=True, fix=_parallelism),
            Table("word_pairs", "word_pairs"),
        ),
        "parallelism.meta.json",
        lambda m, cfg: {
            "parallelism": {
                k: m.get(k)
                for k in (
                    "coefficients",
                    "held_out_auc",
                    "known_poems",
                    "book_means",
                    "cross_pairs",
                    "cross_parallel",
                    "typing",
                )
            }
            | {"parallel_at": cfg["parallelism"]["parallel_at"]}
        },
    ),
    Source(
        "typescenes",
        "typescenes",
        (Table("typescenes", "pairs", required=True, fix=as_int("parallel_text")),),
    ),
    Source(
        "sound",
        "sound",
        (
            Table(
                "alliteration",
                "alliteration",
                required=True,
                fix=book_from("verse_id"),
            ),
            Table("rhymes", "rhymes", required=True, fix=book_from("start_vid")),
        ),
        "sound.meta.json",
        keys("sound", "cola", "alliterations", "rhymes", "rhymes_q_below_0.05", "top_endings"),
    ),
    Source(
        "wordplay",
        "wordplay",
        (Table("wordplay", "pairs", required=True, fix=book_from("a_vid")),),
        "wordplay.meta.json",
        keys("wordplay", "pairs", "null_pairs_per_rep", "kinds"),
    ),
    Source(
        "entities",
        "entities",
        (
            Table("entities", "entities", required=True, fix=_entities),
            Table("entity_mentions", "mentions", required=True),
            Table("entity_links", "links", required=True),
        ),
        "entities.meta.json",
        keys("entities", "names", "kinds", "pairs", "kind_sources", "lexicon_vs_cues"),
    ),
    Source(
        "places",
        "places",
        (
            Table("places", "places"),
            Table("place_mentions", "mentions"),
            Table("name_kinds", "name_kinds"),
            Table("map_shapes", "basemap"),
        ),
        "places.meta.json",
        keys(
            "places",
            "max_shift",
            "tipnr",
            "openbible",
            "mentions",
            "how",
            "places",
            "placed_names",
            "located",
            "located_openbible",
            "kinds",
            "unkinded",
            "multi_site_strongs",
            "name_kinds",
            "hand_check",
            "map",
        ),
    ),
    Source(
        "genealogy",
        "genealogy",
        (
            Table("genealogy_persons", "persons", fix=as_int("reviewed")),
            Table("genealogy_links", "links", fix=as_int("drawn", "doubt")),
            Table("genealogy_proofs", "proofs"),
            Table("genealogy_conflicts", "conflicts"),
            Table("genealogy_identities", "identities"),
            Table("genealogy_blocks", "blocks"),
            Table("genealogy_mentions", "mentions"),
        ),
        "genealogy.meta.json",
        keys(
            "genealogy",
            "persons",
            "kinds",
            "links",
            "parent_links",
            "proved",
            "best_cue",
            "descendant_links",
            "doubtful_links",
            "placement",
            "unmatched_refs",
            "conflicts",
            "identities",
            "reviewed_links",
            "blocks",
        ),
    ),
    Source(
        "place-lists",
        "place_lists",
        (
            Table("place_lists", "lists"),
            Table("place_list_steps", "steps"),
            Table("place_districts", "districts"),
            Table("place_district_towns", "members"),
        ),
        "place_lists.meta.json",
        keys(
            "place_lists",
            "shuffles",
            "alpha",
            "sure_score",
            "min_places",
            "lists",
            "order",
            "districts",
        ),
    ),
    Source(
        "place-arc",
        "place_arc",
        (
            Table("place_arc_chapters", "chapters"),
            Table("place_arc_books", "books"),
        ),
        "place_arc.meta.json",
        keys(
            "place_arc",
            "shuffles",
            "alpha",
            "min_mentions",
            "min_chapters",
            "regions",
            "arc",
            "moves",
            "oracles",
        ),
    ),
    Source(
        "place-links",
        "place_links",
        (Table("place_links", "pairs"), Table("place_link_bins", "bins")),
        "place_links.meta.json",
        keys(
            "place_links",
            "shuffles",
            "alpha",
            "min_together",
            "sure_score",
            "lists",
            "far_km",
            "leads",
            "top",
            "tests",
            "known",
            "far_pairs",
        ),
    ),
    Source(
        "els",
        "els",
        (Table("els_terms", "terms"), Table("els_draws", "draws")),
        "els.meta.json",
        keys(
            "els",
            "text",
            "min_skip",
            "max_skip",
            "shuffles",
            "alpha",
            "smooth",
            "terms",
            "scopes",
            "known",
            "holds",
        ),
    ),
    Source(
        "senses",
        "senses",
        (
            Table("lemma_shifts", "lemmas"),
            Table("lemma_senses", "senses"),
        ),
        "senses.meta.json",
        keys("senses", "groups", "encoder", "lemmas", "nmi_mean", "nmi_null_mean", "nmi_lemmas"),
    ),
    Source(
        "mainline",
        "mainline",
        (
            Table("mainline_pauses", "pauses", fix=as_int("known")),
            Table("mainline_pericopes", "pericopes"),
            Table("mainline_books", "books"),
            Table("mainline_clauses", "clauses"),
        ),
        "mainline.meta.json",
        keys(
            "mainline",
            "clauses",
            "main",
            "background",
            "pauses",
            "min_run",
            "opening",
            "claim",
            "shuffles",
            "alpha",
            "known",
            "known_found",
            "known_holds",
        ),  # fmt: skip
    ),
    Source(
        "laws",
        "laws",
        (
            Table("laws", "laws", fix=as_int("casuistic", "apodictic")),
            Table("law_pairs", "pairs"),
            Table("law_marks", "marks"),
            Table("law_codes", "codes"),
        ),
        "laws.meta.json",
        keys(
            "laws",
            "laws",
            "pairs",
            "linked",
            "top_k",
            "min_links",
            "forms",
            "known",
            "known_found",
            "known_total",
            "known_holds",
            "known_strict",
            "kept_mean",
        ),  # fmt: skip
    ),
    Source(
        "prophetic",
        "prophetic",
        (
            Table("prophetic_items", "items", fix=as_int("known")),
            Table("prophetic_books", "books"),
            Table("prophetic_words", "words"),
        ),
        "prophetic.meta.json",
        keys(
            "prophetic",
            "counts",
            "items",
            "known",
            "known_found",
            "known_total",
            "known_holds",
            "known_cover",
            "known_overlap",
        ),  # fmt: skip
    ),
    Source(
        "theophoric",
        "theophoric",
        (Table("theophoric_names", "names"), Table("theophoric_books", "books")),
        "theophoric.meta.json",
        keys(
            "theophoric",
            "names",
            "occurrences",
            "forms",
            "claim",
            "shuffles",
            "alpha",
            "known",
            "known_holds",
        ),  # fmt: skip
    ),
    Source(
        "dating",
        "dating",
        (
            Table("dating_chapters", "chapters", fix=as_int("out_of_domain")),
            Table("dating_books", "books", fix=as_int("out_of_domain")),
        ),
        "dating.meta.json",
        keys(
            "dating",
            "features",
            "coefficients",
            "train_chapters",
            "held_out_auc",
            "held_out_auc_grammar",
            "held_out_books",
            "synoptic",
        ),
    ),
    Source(
        "borrowing",
        "borrowing",
        (
            Table("borrowing_sequences", "sequences"),
            Table("borrowing_books", "books"),
        ),
        "borrowing.meta.json",
        keys(
            "borrowing",
            "checks",
            "used_signs",
            "held_out",
            "used_vote",
            "known_sequences",
            "sequences",
        ),
    ),
    Source(
        "voices",
        "voices",
        (
            Table("voice_speakers", "speakers", fix=_speakers),
            Table("voice_features", "features"),
            Table("voice_pairs", "pairs"),
        ),
        "voices.meta.json",
        keys(
            "voices",
            "speakers",
            "features",
            "speech_clauses",
            "words",
            "significant",
            "calibration",
            "sensitivity",
            "order",
            "checks",
        ),
    ),
    Source(
        "segments",
        "segments",
        (
            Table("segment_gaps", "gaps"),
            Table("segment_books", "books"),
        ),
        "segments.meta.json",
        keys(
            "segments",
            "window",
            "window_grid",
            "gaps",
            "groups",
            "contrasts",
            "calibration",
            "seams",
            "agreement",
            "kinds",
        ),
    ),
    Source(
        "ketiv",
        "ketiv",
        (
            Table("kq_pairs", "pairs"),
            Table("kq_letters", "letters", fix=as_int("lookalike")),
            Table("kq_books", "books"),
        ),
        "ketiv.meta.json",
        keys("ketiv", "pairs", "classes", "grammar", "euphemisms", "features", "checks"),
    ),
    Source(
        "citations",
        "citations",
        (
            Table("citations", "citations"),
            Table("citation_books", "books"),
        ),
        "citations.meta.json",
        keys(
            "citations",
            "citations",
            "resolved",
            "families",
            "gold",
            "word_lag_median",
            "book_pairs",
        ),
    ),
    Source(
        "allusions",
        "allusions",
        (Table("allusions", "pairs"),),
        "allusions.meta.json",
        keys(
            "allusions",
            "rare_lemmas",
            "window",
            "pairs",
            "known",
            "max_q",
            "strong",
            "strong_known",
            "best_new_q",
        ),
    ),
    Source(
        "echoes",
        "echoes",
        (
            Table("echo_edges", "edges"),
            Table("echo_books", "books"),
            Table("echo_chapters", "chapters"),
        ),
        "echoes.meta.json",
        keys(
            "echoes",
            "language_gap",
            "pairs",
            "network_pairs",
            "in_domain",
            "bases",
            "checks",
            "language_forward",
            "language_backward",
            "cycles",
        ),
    ),
    Source(
        "mirrors",
        "mirrors",
        (
            Table("mirror_verses", "verses", fix=as_int("poetic")),
            Table(
                "mirror_clauses",
                "clauses",
                fix=then(numbered("pair_id"), as_int("poetic")),
            ),
        ),
        "mirrors.meta.json",
        keys("mirrors", "words", "clauses", "full_mirrors", "full_mirrors_q", "min_words"),
    ),
    Source(
        "meter",
        "meter",
        (
            Table("meter_lines", "lines"),
            Table(
                "meter_chapters",
                "chapters",
                fix=lambda d, ctx: d.rename(columns={"group": "grp"}),
            ),
        ),
        "meter.meta.json",
        keys(
            "meter",
            "min_stresses",
            "max_stresses",
            "min_lines",
            "pool_quantile",
            "pool_prob",
            "lines",
            "split",
            "test",
            "test_poetic",
            "test_chapters",
            "control",
            "named",
            "grid",
            "groups",
        ),
    ),
    Source(
        "roots",
        "roots",
        (
            Table("lemma_roots", "lemmas"),
            Table(
                "root_pairs",
                "pairs",
                fix=then(numbered("pair_id"), book_from("verse_id")),
            ),
            Table("root_books", "books"),
            Table("root_leitworte", "leitworte", fix=as_int("hidden")),
        ),
        "roots.meta.json",
        keys(
            "roots",
            "entries",
            "derived",
            "joined",
            "lemmas",
            "families",
            "family_lemmas",
            "window",
            "shuffles",
            "pairs",
            "tests",
            "known",
            "known_top_lemma",
            "known_top_root",
            "known_better",
            "top",
            "hidden",
        ),
    ),
    Source(
        "refrains",
        "refrains",
        (
            Table("refrains", "refrains", fix=as_int("strongest")),
            Table("refrain_verses", "occurrences"),
        ),
        "refrains.meta.json",
        keys(
            "refrains",
            "min_tokens",
            "min_count",
            "max_gap",
            "alpha",
            "shuffles",
            "candidates",
            "detect",
            "refrains",
            "distinct",
            "known",
            "known_found",
            "known_share",
            "regular",
            "turns",
        ),
    ),
    Source(
        "psalms",
        "psalms",
        (
            Table("psalms", "psalms"),
            Table("psalm_verses", "verses"),
        ),
        "psalms.meta.json",
        keys(
            "psalms",
            "psalms",
            "labelled",
            "genres",
            "features",
            "k",
            "alpha",
            "draws",
            "title_words",
            "genre_test",
            "crosstab",
            "checks",
            "checks_held",
            "profiles",
            "cluster_profiles",
            "known_turns",
            "laments_vs_hymns",
            "tolerance",
            "min_side",
            "robustness",
        ),
    ),
    Source(
        "pentateuch",
        "pentateuch",
        (
            Table("pentateuch_verses", "verses", fix=as_int("core")),
            Table("pentateuch_chapters", "chapters"),
        ),
        "pentateuch.meta.json",
        keys(
            "pentateuch",
            "verses",
            "assigned",
            "reference_p",
            "p_like",
            "chunks",
            "core_verses",
            "synonym_sets",
            "alpha",
            "draws",
            "agreement",
            "tests",
            "confusion",
            "books",
            "names",
            "features",
            "synonyms",
            "grid",
            "prefixes",
        ),
    ),
    Source(
        "dialogue",
        "dialogue",
        (
            Table("dialogue_pairs", "pairs"),
            Table("dialogue_exchanges", "exchanges"),
        ),
        "dialogue.meta.json",
        keys(
            "dialogue",
            "quotations",
            "with_addressee",
            "addressee",
            "reliable",
            "hand_check",
            "pairs",
            "exchanges",
            "unequal",
            "shuffles",
            "alpha",
            "tests",
            "sensitivity",
            "opener",
            "lengths",
        ),
    ),
    Source(
        "forms",
        "forms",
        (
            Table("forms_sayings", "sayings"),
            Table("forms_pairs", "pairs"),
            Table("forms_lists", "lists"),
            Table("forms_books", "books"),
        ),
        "forms.meta.json",
        keys(
            "forms",
            "window",
            "alpha",
            "shuffles",
            "numbers",
            "free",
            "sayings",
            "graded_pairs",
            "steps",
            "chance",
            "parallel",
            "known",
            "known_found",
            "known_share",
            "lists",
        ),
    ),
    Source(
        "gematria",
        "gematria",
        (
            Table("gematria_forms", "forms"),
            Table("gematria_lemmas", "lemmas"),
            Table("gematria_verses", "verses"),
        ),
        "gematria.meta.json",
        keys(
            "gematria",
            "systems",
            "forms",
            "words",
            "lemmas",
            "lemmas_by_headword",
            "verses",
            "known",
        ),
    ),
    Source(
        "gematria-links",
        "gematria_links",
        (Table("gematria_pairs", "pairs"),),
        "gematria_links.meta.json",
        keys(
            "gematria_links",
            "system",
            "draws",
            "alpha",
            "min_count",
            "lemmas",
            "pairs",
            "same_letters",
            "tested",
            "root_pairs",
            "tests",
            "equivalences",
            "verse",
            "properties",
        ),
    ),
    Source(
        "ciphers",
        "ciphers",
        (
            Table("cipher_hits", "hits", fix=numbered("hit_id")),
            Table("cipher_chapters", "chapters"),
        ),
        "ciphers.meta.json",
        keys(
            "ciphers",
            "min_letters",
            "rare_form",
            "shuffles",
            "alpha",
            "names",
            "spans",
            "single_spans",
            "distinct_spans",
            "chapters",
            "n_chapters",
            "hits",
            "random_hits",
            "known",
            "known_found",
            "tests",
            "chapters_q",
        ),
    ),
    Source(
        "divine",
        "divine",
        (
            Table("divine_chapters", "chapters"),
            Table("divine_books", "books", fix=as_int("split")),
            Table("divine_pairs", "pairs"),
            Table("divine_words", "words"),
        ),
        "divine.meta.json",
        keys(
            "divine",
            "names",
            "measure",
            "min_segment",
            "shuffles",
            "alpha",
            "totals",
            "books_split",
            "books_q",
            "elohistic",
            "doubled",
        ),
    ),
    Source(
        "etiologies",
        "etiologies",
        (Table("etiologies", "namings", fix=as_int("known")),),
        "etiologies.meta.json",
        keys(
            "etiologies",
            "namings",
            "places",
            "explained",
            "mean_own",
            "mean_null",
            "p",
            "shuffles",
            "alpha",
            "holds",
            "leads",
            "known",
            "known_found",
            "known_echo",
            "known_rank",
            "known_share",
            "known_holds",
        ),
    ),
    Source(
        "brackets",
        "brackets",
        (Table("brackets", "brackets", fix=as_int("known")),),
        "brackets.meta.json",
        keys(
            "brackets",
            "candidates",
            "repetitions",
            "brackets",
            "books",
            "mean",
            "mean_null",
            "p",
            "draws",
            "window",
            "alpha",
            "holds",
            "leads",
            "known",
            "known_found",
            "known_beat",
            "known_holds",
        ),
    ),
    Source(
        "retold",
        "retold",
        (
            Table(
                "retold_pairs",
                "pairs",
                fix=then(as_int("known"), lambda d, ctx: d.rename(columns={"group": "grp"})),
            ),
            Table("retold_marks", "marks"),
        ),  # fmt: skip
        "retold.meta.json",
        keys(
            "retold",
            "pairs",
            "groups",
            "rates",
            "claim",
            "difference",
            "p",
            "shuffles",
            "bins",
            "alpha",
            "holds",
            "known",
            "known_found",
            "known_holds",
        ),
    ),
    Source(
        "haftarot",
        "haftarot",
        (
            Table("haftarot", "pairs", fix=as_int("known")),
            Table("haftarah_lists", "lists", fix=as_int("haftarah")),
        ),
        "haftarot.meta.json",
        keys(
            "haftarot",
            "parashot",
            "candidates",
            "thematic",
            "claim_mode",
            "shuffles",
            "alpha",
            "list",
            "thematic_pct",
            "shuffled_pct",
            "p",
            "holds",
            "calendar_pct",
            "difference",
            "calendar_p",
            "calendar_holds",
            "modes",
            "known",
            "known_rank",
            "known_holds",
        ),
    ),
    Source(
        "chronology",
        "chronology",
        (
            Table("chronology_events", "events", fix=as_int("used", "conflict")),
            Table("chronology_kings", "kings", fix=as_int("short")),
            Table("chronology_syncs", "syncs"),
            Table("chronology_numbers", "numbers"),
        ),
        "chronology.meta.json",
        keys(
            "chronology",
            "events",
            "conflicts",
            "known",
            "known_holds",
            "kings",
            "syncs",
            "intervals",
            "agree",
            "rules",
            "rule_counts",
            "tolerance",
            "shuffles",
            "alpha",
            "expected",
            "p",
            "holds",
            "absolute",
            "division",
            "ends",
            "tradition",
            "digits",
            "digits_chapter",
            "digits_compare",
            "digits_ends",
            "digits_min",
        ),
    ),
    Source(
        "frameworks",
        "frameworks",
        (
            Table("frameworks_episodes", "episodes"),
            Table("frameworks_slots", "slots"),
            Table("frameworks_kings", "kings"),
        ),
        "frameworks.meta.json",
        keys(
            "frameworks",
            "episodes",
            "slots",
            "open",
            "rho",
            "cycle_p",
            "cycle_holds",
            "known_cycle",
            "known_cycle_holds",
            "kings",
            "verdicts",
            "good",
            "bad",
            "within",
            "within_all",
            "between",
            "difference",
            "expected",
            "verdict_p",
            "verdict_holds",
            "known_verdicts",
            "known_verdicts_holds",
            "regnal",
            "by_kingdom",
            "shuffles",
            "alpha",
        ),
    ),
    Source(
        "binomials",
        "binomials",
        (
            Table("binomials", "types"),
            Table("binomial_occurrences", "occurrences", fix=as_int("own")),
        ),
        "binomials.meta.json",
        keys(
            "binomials",
            "pairs",
            "binomials",
            "min_pairs",
            "both_ways",
            "letters",
            "syllables",
            "short_holds",
            "rate_early",
            "rate_late",
            "n_early",
            "n_late",
            "difference",
            "expected",
            "late_p",
            "late_holds",
            "without_known",
            "known",
            "known_late",
            "known_holds",
            "examples",
            "shuffles",
            "alpha",
        ),
    ),
    Source(
        "sums",
        "sums",
        (
            Table("sums_lists", "lists", fix=as_int("adds_up", "expected", "holds")),
            Table("sums_items", "items"),
            Table(
                "sums_parallels",
                "parallels",
                fix=lambda d, ctx: d.assign(
                    same=d.same.astype(int), one_step=d.one_step.astype("Int64")
                ),
            ),
        ),
        "sums.meta.json",
        keys(
            "sums",
            "lists",
            "lists_adding_up",
            "lists_holds",
            "min_value",
            "pairs",
            "pairs_used",
            "numbers",
            "numbers_same",
            "numbers_differ",
            "across",
            "every",
            "step_holds",
            "known_parallels",
            "known_holds",
            "min_shared",
            "min_big",
            "shuffles",
            "alpha",
        ),  # fmt: skip
    ),
    Source(
        "vocabulary",
        "vocabulary",
        (
            Table("vocabulary_books", "books"),
            Table("vocabulary_lemmas", "lemmas", fix=as_int("counted", "hapax")),
        ),
        "vocabulary.meta.json",
        keys(
            "vocabulary",
            "words",
            "lemmas",
            "hapax",
            "one_corpus",
            "heaps_k",
            "heaps_b",
            "late_novelty",
            "early_novelty",
            "difference",
            "late_p",
            "splits",
            "late_holds",
            "known",
            "known_holds",
            "orders",
            "alpha",
        ),  # fmt: skip
    ),
    Source(
        "reception",
        "reception",
        (
            Table("reception_citations", "citations"),
            Table("reception_verses", "verses"),
            Table("reception_chapters", "chapters"),
            Table("reception_books", "books"),
        ),
        "reception.meta.json",
        keys(
            "reception",
            "citations",
            "verses_cited",
            "by_corpus",
            "passages",
            "dropped_long",
            "dropped_invalid",
            "legal_verses",
            "narrative_verses",
            "ratios",
            "law_p",
            "law_holds",
            "gap",
            "gap_p",
            "gap_holds",
            "known",
            "known_holds",
            "max_span",
            "shifts",
            "alpha",
        ),  # fmt: skip
    ),
    Source(
        "cocited",
        "cocited",
        (
            Table("cocited_pairs", "pairs"),
            Table("cocited_passages", "passages"),
        ),
        "cocited.meta.json",
        keys(
            "cocited",
            "citations",
            "passages",
            "passages_used",
            "passages_long",
            "pairs",
            "pairs_repeated",
            "pairs_between_books",
            "pairs_sefaria",
            "by_corpus",
            "in_fused",
            "share",
            "null",
            "null_max",
            "p",
            "holds",
            "book_holds",
            "leads",
            "known",
            "known_found",
            "known_holds",
            "gold",
            "max_verses",
            "top_k",
            "shuffles",
            "alpha",
            "lead_min_passages",
            "window",
        ),  # fmt: skip
    ),
    Source(
        "spelling",
        "spelling",
        (
            Table("spelling_forms", "forms"),
            Table("spelling_lemmas", "lemmas"),
            Table("spelling_books", "books"),
            Table("spelling_lemma_books", "lemma_books"),
        ),
        "spelling.meta.json",
        keys(
            "spelling",
            "words",
            "forms",
            "two_ways",
            "occurrences",
            "full",
            "lemmas",
            "claim",
            "rest",
            "shuffles",
            "alpha",
            "known",
            "known_holds",
            "parallels",
        ),  # fmt: skip
    ),
    Source(
        "teamim",
        "teamim",
        (
            Table("teamim_verses", "verses"),
            Table("teamim_accents", "accents"),
            Table("teamim_books", "books"),
            Table("teamim_rare", "rare"),
        ),
        "teamim.meta.json",
        keys(
            "teamim",
            "verses",
            "poetic",
            "accents",
            "rare",
            "rare_words",
            "rare_max",
            "double",
            "sequences",
            "system",
            "max_n",
            "claim",
            "eval",
            "known",
            "known_holds",
            "shared",
        ),  # fmt: skip
    ),
    Source(
        "witnesses",
        "witnesses",
        (
            Table("witnesses_verses", "verses"),
            Table("witnesses_changes", "changes"),
            Table("witnesses_books", "books"),
            Table("witnesses_scrolls", "scrolls"),
            Table("witnesses_chronology", "chronology", fix=as_int("death")),
        ),
        "witnesses.meta.json",
        keys(
            "witnesses",
            "samaritan",
            "scrolls",
            "plus_min",
            "max_unc",
            "sp_pluses",
            "parallel_verses",
            "plus_in_parallel",
            "plus_elsewhere",
            "ratio",
            "null_mean",
            "p",
            "shifts",
            "alpha",
            "holds",
            "known",
            "chronology_known",
            "known_holds",
        ),  # fmt: skip
    ),
    Source(
        "masorah",
        "masorah",
        (
            Table("masorah_middles", "middles"),
            Table("masorah_totals", "totals"),
            Table("masorah_books", "books"),
        ),
        "masorah.meta.json",
        keys("masorah", "tolerance", "text", "kq", "torah", "bible", "checks"),
    ),
    Source(
        "seams",
        "seams",
        (
            Table("seam_curve", "curve", required=True),
            Table("seams", "seams", required=True),
        ),
        "seams.meta.json",
        lambda m, cfg: {
            "seams": {
                "thresholds": m.get("thresholds", {}),
                "block_words": cfg["seams"]["block_words"],
            }
        },
    ),
    Source(
        "structure",
        "structure",
        (Table("structure", "units", required=True),),
        "units.meta.json",
        lambda m, cfg: {"leitwort_numbers": m.get("leitwort_numbers")},
    ),
    Source(
        "network",
        "network",
        (
            Table("network_nodes", "nodes", required=True),
            Table("network_edges", "edges", required=True),
            Table("network_communities", "communities", required=True),
        ),
    ),
    Source(
        "map",
        "map",
        (
            Table("map_points", "points", required=True),
            Table("map_clusters", "clusters", required=True),
            Table("book_affinity", "book_affinity", required=True),
            Table("book_examples", "book_examples", required=True),
        ),
        "map.meta.json",
        lambda m, cfg: {"book_order": m.get("book_order", [b.book_id for b in BOOKS])},
    ),
    Source(
        "stylometry",
        "stylometry",
        (
            Table("stylo_points", "points", required=True),
            Table("stylo_delta", "book_delta", required=True),
            Table("stylo_features", "book_features", required=True),
        ),
        "stylometry.meta.json",
        keys("stylometry", "book_order", "axes", "book_words", "features"),
    ),
)


def _read_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text("utf-8")) if path.exists() else {}


def load(cfg: dict[str, Any]) -> tuple[dict[str, pd.DataFrame], dict[str, dict[str, Any]]]:
    """(table -> frame as written by its stage, stage -> its meta file)."""
    art = resolve_path(cfg, "artifacts")
    frames, metas = {}, {}
    for s in SOURCES:
        folder = art / s.folder
        for t in s.tables:
            path = folder / f"{t.stem}.parquet"
            if path.exists():
                frames[t.name] = pd.read_parquet(path)
            elif t.required:
                raise RuntimeError(f"{path} missing; run `bsim {s.stage}` first")
            else:
                frames[t.name] = pd.DataFrame()
        metas[s.stage] = _read_json(folder / s.meta_file) if s.meta_file else {}
    return frames, metas


def ran(cfg: dict[str, Any]) -> list[str]:
    """The stages whose folder holds any of their tables' files (they ran, maybe finding
    nothing): DB meta `stages_run`, which the API reads to tell "not computed" from "none"."""
    art = resolve_path(cfg, "artifacts")
    return [
        s.stage for s in SOURCES
        if any((art / s.folder / f"{t.stem}.parquet").exists() for t in s.tables)
    ]  # fmt: skip


def tables(frames: dict[str, pd.DataFrame], ctx: Context) -> dict[str, pd.DataFrame]:
    """Every source table ready to insert: fixed, or empty with its columns."""
    out = {}
    for s in SOURCES:
        for t in s.tables:
            df = frames[t.name]
            if len(df) and t.fix is not None:
                df = t.fix(df, ctx)
            out[t.name] = df if len(df) else pd.DataFrame(columns=COLUMNS[t.name])
    return out


def meta(metas: dict[str, dict[str, Any]], cfg: dict[str, Any]) -> dict[str, Any]:
    """The DB meta entries of every source."""
    out: dict[str, Any] = {}
    for s in SOURCES:
        out |= s.meta(metas[s.stage], cfg)
    return out
