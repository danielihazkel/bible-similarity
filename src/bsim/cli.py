"""`bsim` command line: one command per pipeline stage (ARCHITECTURE.md §4)."""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Annotated

import typer

from bsim.config import load_config

# Logs carry Hebrew and signs such as ≤; a redirected stream on Windows defaults to cp1252.
for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure") and (_stream.encoding or "").lower() != "utf-8":
        _stream.reconfigure(encoding="utf-8")

app = typer.Typer(
    help="Hebrew Bible similarity pipeline.",
    no_args_is_help=True,
    add_completion=False,
)

ConfigOpt = Annotated[
    Path | None, typer.Option("--config", "-c", help="Config file (default: configs/default.yaml)")
]


@app.command()
def download(
    only: Annotated[
        list[str] | None,
        typer.Option(
            help="Restrict to groups: oshb, text, schemas, links, lexicon, syntax, parallels,"
            " geo, leyning, witnesses (repeatable)"
        ),
    ] = None,
    workers: Annotated[int, typer.Option(help="Parallel downloads")] = 8,
    config: ConfigOpt = None,
) -> None:
    """Download OSHB, Sefaria MAM text, schemas and links into data/raw."""
    from bsim.data.download import GROUPS, run_download

    groups = only or list(GROUPS)
    unknown = set(groups) - set(GROUPS)
    if unknown:
        raise typer.BadParameter(f"unknown groups {sorted(unknown)}; choose from {GROUPS}")
    try:
        run_download(load_config(config), groups=groups, workers=workers, log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("build-corpus")
def build_corpus(config: ConfigOpt = None) -> None:
    """Parse, normalize and align texts; build verses/words/units tables."""
    from bsim.data.corpus import run_build_corpus

    try:
        run_build_corpus(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("build-links")
def build_links(config: ConfigOpt = None) -> None:
    """Filter and expand Sefaria Tanakh links; split by book."""
    from bsim.data.links import run_build_links

    try:
        run_build_links(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("build-golds")
def build_golds(config: ConfigOpt = None) -> None:
    """OpenBible and ETCBC verse pairs, split by book (extra training pairs; dev golds)."""
    from bsim.data.golds import run_build_golds

    try:
        run_build_golds(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def lexicon(config: ConfigOpt = None) -> None:
    """Tag every word with its SDBH sense and semantic domains; read Strong's name types."""
    from bsim.data.lexicon import run_lexicon

    try:
        run_lexicon(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def laws(config: ConfigOpt = None) -> None:
    """The law codes side by side: each law's form, the laws another code gives again (§16.93)."""
    from bsim.analysis.laws import run_laws

    try:
        run_laws(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def prophetic(config: ConfigOpt = None) -> None:
    """The forms of prophetic speech: messenger formula, woe, nations, lawsuit, call (§16.92)."""
    from bsim.analysis.prophetic import run_prophetic

    try:
        run_prophetic(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def mainline(config: ConfigOpt = None) -> None:
    """The narrative main line (wayyiqtol) and where a story pauses for background (§16.91)."""
    from bsim.analysis.mainline import run_mainline

    try:
        run_mainline(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def spelling(config: ConfigOpt = None) -> None:
    """Full and defective spelling: the forms written two ways, by book; fuller late (§16.95)."""
    from bsim.analysis.spelling import run_spelling

    try:
        run_spelling(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def teamim(config: ConfigOpt = None) -> None:
    """The accents verse by verse: the rare ones, the counts, neighbours by chant (§16.96)."""
    from bsim.analysis.teamim import run_teamim

    try:
        run_teamim(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def theophoric(config: ConfigOpt = None) -> None:
    """Personal names built on God's name: their forms by book, the short ending late (§16.90)."""
    from bsim.analysis.theophoric import run_theophoric

    try:
        run_theophoric(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def dating(config: ConfigOpt = None) -> None:
    """Score every chapter's Late Biblical Hebrew profile; validate on the synoptic parallels."""
    from bsim.analysis.dating import run_dating

    try:
        run_dating(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def mirrors(config: ConfigOpt = None) -> None:
    """Test chiastic against parallel order of repeated words and of clause constituents."""
    from bsim.analysis.mirrors import run_mirrors

    try:
        run_mirrors(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def refrains(config: ConfigOpt = None) -> None:
    """Phrases that come back inside a passage: refrains, their spacing and the turns they mark."""
    from bsim.analysis.refrains import run_refrains

    run_refrains(load_config(config), log=typer.echo)


@app.command()
def psalms(config: ConfigOpt = None) -> None:
    """The form of each psalm against Gunkel's genres, and where the laments turn to praise."""
    from bsim.analysis.psalms import run_psalms

    run_psalms(load_config(config), log=typer.echo)


@app.command()
def pentateuch(config: ConfigOpt = None) -> None:
    """An unsupervised P / non-P split of Genesis-Numbers by synonym choice."""
    from bsim.analysis.pentateuch import run_pentateuch

    run_pentateuch(load_config(config), log=typer.echo)


@app.command()
def dialogue(config: ConfigOpt = None) -> None:
    """Who speaks to whom: addressees, exchanges and three checks fixed in advance."""
    from bsim.analysis.dialogue import run_dialogue

    run_dialogue(load_config(config), log=typer.echo)


@app.command()
def forms(config: ConfigOpt = None) -> None:
    """Graded numerical sayings (three, and four) and lists of verses shaped alike."""
    from bsim.analysis.forms import run_forms

    run_forms(load_config(config), log=typer.echo)


@app.command()
def gematria(config: ConfigOpt = None) -> None:
    """Letter values (gematria) of every word form, lemma and verse, in four systems."""
    from bsim.analysis.gematria import run_gematria

    run_gematria(load_config(config), log=typer.echo)


@app.command("gematria-links")
def gematria_links(config: ConfigOpt = None) -> None:
    """Do equal letter values link related words? Against matched pairs; Gen 1:1's numbers."""
    from bsim.analysis.gematria_links import run_gematria_links

    run_gematria_links(load_config(config), log=typer.echo)


@app.command()
def ciphers(config: ConfigOpt = None) -> None:
    """Names hidden by atbash and albam, against random letter swaps."""
    from bsim.analysis.ciphers import run_ciphers

    run_ciphers(load_config(config), log=typer.echo)


@app.command()
def divine(config: ConfigOpt = None) -> None:
    """The divine names across the canon: where the mix changes; the Elohistic Psalter."""
    from bsim.analysis.divine import run_divine

    run_divine(load_config(config), log=typer.echo)


@app.command()
def etiologies(config: ConfigOpt = None) -> None:
    """Names given in the text: does the explanation sound like the name?"""
    from bsim.analysis.etiologies import run_etiologies

    run_etiologies(load_config(config), log=typer.echo)


@app.command()
def brackets(config: ConfigOpt = None) -> None:
    """Resumptive repetition: a clause repeated after a block that interrupts its story."""
    from bsim.analysis.brackets import run_brackets

    run_brackets(load_config(config), log=typer.echo)


@app.command()
def retold(config: ConfigOpt = None) -> None:
    """Retold speech: what changes when something said or told is told again."""
    from bsim.analysis.retold import run_retold

    run_retold(load_config(config), log=typer.echo)


@app.command()
def haftarot(config: ConfigOpt = None) -> None:
    """Each parasha's haftarah against the Prophets as the systems rank them."""
    from bsim.analysis.haftarot import run_haftarot

    run_haftarot(load_config(config), log=typer.echo)


@app.command()
def chronology(config: ConfigOpt = None) -> None:
    """The text's own dates: years from Adam, the kings' synchronisms, Gen 5's numbers."""
    from bsim.analysis.chronology import run_chronology

    run_chronology(load_config(config), log=typer.echo)


@app.command()
def frameworks(config: ConfigOpt = None) -> None:
    """The narrative frameworks: the judges' cycle and the kings' regnal accounts."""
    from bsim.analysis.frameworks import run_frameworks

    run_frameworks(load_config(config), log=typer.echo)


@app.command()
def binomials(config: ConfigOpt = None) -> None:
    """Fixed word pairs (A and B) and their order: the shorter first, the late books' turns."""
    from bsim.analysis.binomials import run_binomials

    run_binomials(load_config(config), log=typer.echo)


@app.command()
def sums(config: ConfigOpt = None) -> None:
    """Do the sums add up? Lists against their stated totals; the numbers of parallel passages."""
    from bsim.analysis.sums import run_sums

    run_sums(load_config(config), log=typer.echo)


@app.command()
def vocabulary(config: ConfigOpt = None) -> None:
    """The vocabulary over the canon: new lemmas per book against Heaps' law, hapax, first uses."""
    from bsim.analysis.vocabulary import run_vocabulary

    run_vocabulary(load_config(config), log=typer.echo)


@app.command()
def reception(config: ConfigOpt = None) -> None:
    """Where the Mishnah, the Tosefta and the two Talmuds cite the Bible (Sefaria's links)."""
    from bsim.analysis.reception import run_reception

    run_reception(load_config(config), log=typer.echo)


@app.command()
def cocited(config: ConfigOpt = None) -> None:
    """Verses one rabbinic passage cites together, against the fused lists (§16.94)."""
    from bsim.analysis.cocitation import run_cocited

    try:
        run_cocited(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def witnesses(config: ConfigOpt = None) -> None:
    """The Samaritan Pentateuch and the Dead Sea Scrolls against the MT, word by word."""
    from bsim.analysis.witnesses import run_witnesses

    run_witnesses(load_config(config), log=typer.echo)


@app.command()
def places(config: ConfigOpt = None) -> None:
    """The gazetteer: each place the text names, which site it is, where it lies and its kind."""
    from bsim.analysis.places import run_places

    run_places(load_config(config), log=typer.echo)


@app.command()
def genealogy(config: ConfigOpt = None) -> None:
    """The family tree: TIPNR's families with proof verses, and the reviewed blocks applied."""
    from bsim.analysis.genealogy import run_genealogy

    try:
        run_genealogy(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("genealogy-review")
def genealogy_review(
    block: Annotated[str, typer.Argument(help="a block of genealogy.blocks, e.g. b01-gen-1-11")],
    config: ConfigOpt = None,
) -> None:
    """Write a block's review sheet: its links and verses, and the cue verses no link uses."""
    from bsim.analysis.genealogy import run_genealogy_review

    try:
        run_genealogy_review(load_config(config), block, log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("place-lists")
def place_lists(config: ConfigOpt = None) -> None:
    """Are the place lists ordered on the ground? Paths and districts against shuffles."""
    from bsim.analysis.place_lists import run_place_lists

    run_place_lists(load_config(config), log=typer.echo)


@app.command("place-arc")
def place_arc(config: ConfigOpt = None) -> None:
    """Where each chapter takes place: the arc, the known moves, the oracles' reach."""
    from bsim.analysis.place_arc import run_place_arc

    run_place_arc(load_config(config), log=typer.echo)


@app.command("place-links")
def place_links(config: ConfigOpt = None) -> None:
    """Do places named together lie together? Link strength against distance."""
    from bsim.analysis.place_links import run_place_links

    run_place_links(load_config(config), log=typer.echo)


@app.command()
def masorah(config: ConfigOpt = None) -> None:
    """The Masorah's counts (middle letter, words and verse; verse totals) on our text."""
    from bsim.analysis.masorah import run_masorah

    run_masorah(load_config(config), log=typer.echo)


@app.command()
def els(config: ConfigOpt = None) -> None:
    """Equidistant letter sequences: names at equal skips against shuffled and other texts."""
    from bsim.analysis.els import run_els

    run_els(load_config(config), log=typer.echo)


@app.command()
def roots(config: ConfigOpt = None) -> None:
    """Root families from Strong's, words of one root side by side, Leitworte counted by root."""
    from bsim.analysis.roots import run_roots

    try:
        run_roots(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def meter(config: ConfigOpt = None) -> None:
    """Count stresses per line from the te'amim and test the falling lament line."""
    from bsim.analysis.meter import run_meter

    try:
        run_meter(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def allusions(config: ConfigOpt = None) -> None:
    """Find passages sharing rare words spread over a few verses (shuffle null)."""
    from bsim.analysis.allusions import run_allusions

    try:
        run_allusions(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def echoes(config: ConfigOpt = None) -> None:
    """Give the cross-book echoes a direction: citations, borrowing, then the language profile."""
    from bsim.analysis.echoes import run_echoes

    try:
        run_echoes(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def citations(config: ConfigOpt = None) -> None:
    """Resolve verses that say they quote or fulfil another to their sources."""
    from bsim.analysis.citations import run_citations

    try:
        run_citations(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def ketiv(config: ConfigOpt = None) -> None:
    """Compare what is written (ketiv) with what is read (qere): letters, grammar, parallels."""
    from bsim.analysis.ketiv import run_ketiv

    try:
        run_ketiv(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def segments(config: ConfigOpt = None) -> None:
    """Test whether paragraph breaks and chapters fall where the text's cohesion drops."""
    from bsim.analysis.segments import run_segments

    try:
        run_segments(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def voices(config: ConfigOpt = None) -> None:
    """Profile each speaker's style against the other speech of their books (shuffle null)."""
    from bsim.analysis.voices import run_voices

    try:
        run_voices(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def senses(config: ConfigOpt = None) -> None:
    """Compare each frequent lemma's SDBH senses and contextual uses across corpus groups."""
    from bsim.analysis.senses import run_senses

    try:
        run_senses(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def lexical(config: ConfigOpt = None) -> None:
    """Build the lemma BM25 index and detect formulas."""
    from bsim.lexical.build import run_lexical

    try:
        run_lexical(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def embed(
    model: Annotated[
        list[str], typer.Option(help="Encoder system name, e.g. berel_mean (repeatable)")
    ],
    config: ConfigOpt = None,
) -> None:
    """Embed all verses with an encoder."""
    from bsim.embed.encoders import run_embed

    cfg = load_config(config)
    try:
        for name in model:
            run_embed(cfg, name, log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("train-simcse")
def train_simcse(config: ConfigOpt = None) -> None:
    """Unsupervised SimCSE adaptation of BEREL."""
    from bsim.train.simcse import run_train_simcse

    try:
        run_train_simcse(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("train-sup")
def train_sup(
    init: Annotated[
        str | None,
        typer.Option(help="Start point: a checkpoint under models/ or 'base' (default: config)"),
    ] = None,
    hard_negatives: Annotated[
        bool | None,
        typer.Option("--hard-negatives/--no-hard-negatives", help="BM25 hard negatives"),
    ] = None,
    output: Annotated[
        str | None, typer.Option(help="Output checkpoint name under models/ (default: config)")
    ] = None,
    extra: Annotated[
        str | None,
        typer.Option(
            help="Extra train-split pairs: openbible,etcbc (comma-separated) or 'none'"
            " (default: config)"
        ),
    ] = None,
    config: ConfigOpt = None,
) -> None:
    """Supervised contrastive fine-tune on Sefaria links (and other golds' train pairs)."""
    from bsim.train.supervised import run_train_sup

    extra_pairs = None
    if extra is not None:
        extra_pairs = [] if extra == "none" else [s.strip() for s in extra.split(",") if s.strip()]
    try:
        run_train_sup(
            load_config(config),
            log=typer.echo,
            init=init,
            hard_negatives=hard_negatives,
            output=output,
            extra_pairs=extra_pairs,
        )
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def topk(
    system: Annotated[
        list[str], typer.Option(help="Retrieval system name, e.g. bm25_lemma (repeatable)")
    ],
    config: ConfigOpt = None,
) -> None:
    """Compute verse-level top-k for one or more systems."""
    from bsim.retrieve.topk import run_topk

    cfg = load_config(config)
    try:
        for name in system:
            run_topk(cfg, name, log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def units(
    system: Annotated[
        list[str],
        typer.Option(help="'tfidf' (lexical) or a dense / *_csls verse system (repeatable)"),
    ],
    config: ConfigOpt = None,
) -> None:
    """Aggregate to chapter / pericope / parasha top-k."""
    from bsim.retrieve.units import run_units

    cfg = load_config(config)
    try:
        for name in system:
            run_units(cfg, name, log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def fuse(
    tune: Annotated[
        bool, typer.Option(help="Score fusion.w_lex_grid on dev instead of writing fused lists")
    ] = False,
    config: ConfigOpt = None,
) -> None:
    """Fuse lexical and semantic rankings with weighted RRF."""
    from bsim.retrieve.fusion import run_fuse, run_fuse_tune

    try:
        (run_fuse_tune if tune else run_fuse)(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def evaluate(
    split: Annotated[str, typer.Option(help="dev or test")] = "dev",
    force: Annotated[
        bool, typer.Option(help="Replace an existing test run (the test split is run once)")
    ] = False,
    config: ConfigOpt = None,
) -> None:
    """Evaluate all systems against Sefaria links."""
    if split not in {"dev", "test"}:
        raise typer.BadParameter("split must be 'dev' or 'test'")
    from bsim.eval.report import run_evaluate

    try:
        run_evaluate(load_config(config), split=split, log=typer.echo, force=force)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("train-rerank")
def train_rerank(config: ConfigOpt = None) -> None:
    """Fine-tune the cross-encoder reranker on train-split links (epoch chosen on dev)."""
    from bsim.train.rerank import run_train_rerank

    try:
        run_train_rerank(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def rerank(
    tune: Annotated[bool, typer.Option(help="Score rerank.w_ce_grid on dev first")] = False,
    config: ConfigOpt = None,
) -> None:
    """Rerank the fused verse lists with the cross-encoder."""
    from bsim.train.rerank import run_rerank

    try:
        run_rerank(load_config(config), log=typer.echo, tune=tune)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("embed-context")
def embed_context(config: ConfigOpt = None) -> None:
    """Embed every verse with its neighbours (window and late-chunked systems; dev experiment)."""
    from bsim.embed.context import run_embed_context

    try:
        run_embed_context(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def maxsim(config: ConfigOpt = None) -> None:
    """Score the fused verse lists by token late interaction (MaxSim)."""
    from bsim.retrieve.maxsim import run_maxsim

    try:
        run_maxsim(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("unit-exp")
def unit_exp(config: ConfigOpt = None) -> None:
    """Score a third fusion list (sequences, phrases, verse hits) for chapters and pericopes."""
    from bsim.eval.unit_experiments import run_unit_experiments

    try:
        run_unit_experiments(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("encoder-exp")
def encoder_exp(
    retrain: Annotated[
        bool, typer.Option("--retrain", help="Train every candidate again, even if it exists")
    ] = False,
    only: Annotated[
        list[str] | None, typer.Option(help="Run only this candidate (repeatable)")
    ] = None,
    config: ConfigOpt = None,
) -> None:
    """Score newer encoders (DictaBERT trained, multilingual embedders zero-shot) on dev."""
    from bsim.eval.newer_encoders import run_encoder_experiments

    try:
        run_encoder_experiments(load_config(config), log=typer.echo, retrain=retrain, only=only)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("supervision-exp")
def supervision_exp(
    retrain: Annotated[
        bool, typer.Option("--retrain", help="Train every variant again, even if its model exists")
    ] = False,
    only: Annotated[
        list[str] | None, typer.Option(help="Run only this variant (repeatable)")
    ] = None,
    config: ConfigOpt = None,
) -> None:
    """Retrain the encoder with more supervision (OpenBible, ETCBC pairs) and compare on dev."""
    from bsim.eval.supervision import run_supervision_experiments

    try:
        run_supervision_experiments(load_config(config), log=typer.echo, retrain=retrain, only=only)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("retrieval-exp")
def retrieval_exp(config: ConfigOpt = None) -> None:
    """Compare contextual and MaxSim lists with the fused lists on dev (bootstrap CIs)."""
    from bsim.eval.experiments import run_retrieval_experiments

    try:
        run_retrieval_experiments(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def phrases(config: ConfigOpt = None) -> None:
    """Find shared phrases between verses (local alignment of lemma streams)."""
    from bsim.analysis.phrases import run_phrases

    try:
        run_phrases(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def sequences(config: ConfigOpt = None) -> None:
    """Find passages that run parallel verse by verse in the same order."""
    from bsim.analysis.sequences import run_sequences

    try:
        run_sequences(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def diffs(config: ConfigOpt = None) -> None:
    """Align parallel sequences word by word and record what changed."""
    from bsim.analysis.diffs import run_diffs

    try:
        run_diffs(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def parallelism(config: ConfigOpt = None) -> None:
    """Split verses at their main accent pauses and score how parallel the halves are."""
    from bsim.analysis.parallelism import run_parallelism

    try:
        run_parallelism(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def acrostics(config: ConfigOpt = None) -> None:
    """Find alphabetic acrostics, whole or broken, in every chapter."""
    from bsim.analysis.acrostic import run_acrostics

    try:
        run_acrostics(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def network(config: ConfigOpt = None) -> None:
    """Build the network of echoes between chapters / pericopes: central passages, communities."""
    from bsim.analysis.network import run_network

    try:
        run_network(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def typescenes(config: ConfigOpt = None) -> None:
    """Align the verb sequences of pericopes: the same actions in the same order."""
    from bsim.analysis.typescenes import run_typescenes

    try:
        run_typescenes(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def sound(config: ConfigOpt = None) -> None:
    """Find alliteration within cola and rhyme across consecutive cola."""
    from bsim.analysis.sound import run_sound

    try:
        run_sound(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def wordplay(config: ConfigOpt = None) -> None:
    """Find sound-alike words close together (paronomasia)."""
    from bsim.analysis.wordplay import run_wordplay

    try:
        run_wordplay(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def entities(config: ConfigOpt = None) -> None:
    """Classify names as people or places and link the ones that appear together."""
    from bsim.analysis.entities import run_entities

    try:
        run_entities(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def seams(config: ConfigOpt = None) -> None:
    """Find where the style of each book changes (stylometric seams)."""
    from bsim.analysis.seams import run_seams

    try:
        run_seams(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("eval-openbible")
def eval_openbible(config: ConfigOpt = None) -> None:
    """Score the final verse systems on OpenBible cross-references (dev split only)."""
    from bsim.eval.openbible import run_eval_openbible

    try:
        run_eval_openbible(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("eval-etcbc")
def eval_etcbc(config: ConfigOpt = None) -> None:
    """Score the final verse systems and the parallel analyses on ETCBC's parallel passages."""
    from bsim.eval.etcbc import run_eval_etcbc

    try:
        run_eval_etcbc(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def borrowing(config: ConfigOpt = None) -> None:
    """Estimate which side of each cross-book parallel is the borrower (checked on known pairs)."""
    from bsim.analysis.borrowing import run_borrowing

    try:
        run_borrowing(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def syntax(config: ConfigOpt = None) -> None:
    """Align the BHSA clauses and phrases to OSHB words; mark direct speech and its speakers."""
    from bsim.data.bhsa import run_syntax

    try:
        run_syntax(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("eval-labels")
def eval_labels(config: ConfigOpt = None) -> None:
    """Score the final verse systems on your own labels (labels.split only, DESIGN.md §16.25)."""
    from bsim.eval.labels import run_eval_labels

    try:
        run_eval_labels(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("llm-triage")
def llm_triage(
    config: ConfigOpt = None,
    dry_run: Annotated[
        bool,
        typer.Option("--dry-run", help="Write the requests and the cost estimate; send nothing"),
    ] = False,
) -> None:
    """Claude's suggestions for the label queue, in one Message Batch (paid; DESIGN.md §16.81)."""
    from bsim.eval.llm_triage import run_llm_triage

    try:
        run_llm_triage(load_config(config), log=typer.echo, dry_run=dry_run)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("llm-train")
def llm_train(
    config: ConfigOpt = None,
    dry_run: Annotated[
        bool,
        typer.Option("--dry-run", help="Write the requests and the cost estimate; send nothing"),
    ] = False,
) -> None:
    """Claude judges the label queue's next pairs, for `extra_pairs: [llm]` (paid; §16.84)."""
    from bsim.eval.llm_train import run_llm_train

    try:
        run_llm_train(load_config(config), log=typer.echo, dry_run=dry_run)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("llm-rerank")
def llm_rerank(
    config: ConfigOpt = None,
    dry_run: Annotated[
        bool,
        typer.Option("--dry-run", help="Write the requests and the cost estimate; send nothing"),
    ] = False,
) -> None:
    """Claude judges the cross-encoder's negatives, as soft targets (paid; DESIGN.md §16.85)."""
    from bsim.eval.llm_rerank import run_llm_rerank

    try:
        run_llm_rerank(load_config(config), log=typer.echo, dry_run=dry_run)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("llm-audit")
def llm_audit(
    config: ConfigOpt = None,
    dry_run: Annotated[
        bool,
        typer.Option("--dry-run", help="Write the requests and the cost estimate; send nothing"),
    ] = False,
    population: Annotated[
        str | None,
        typer.Option(
            "--population",
            help="strongest (each detector's strongest) or pages (what the pages list); "
            "default llm_audit.population",
        ),
    ] = None,
    detectors: Annotated[
        str | None,
        typer.Option("--detectors", help="Comma-separated: judge only these (default all)"),
    ] = None,
    tag: Annotated[
        str | None, typer.Option("--tag", help="Write to its own folder (with --detectors)")
    ] = None,
) -> None:
    """Claude judges a sample of each detector's findings: their precision (paid; §16.86)."""
    from bsim.eval.llm_audit import run_llm_audit

    cfg = load_config(config)
    if population is not None:
        cfg["llm_audit"]["population"] = population
    if detectors is not None:
        cfg["llm_audit"]["detectors"] = [d.strip() for d in detectors.split(",") if d.strip()]
    if tag is not None:
        cfg["llm_audit"]["tag"] = tag
    try:
        run_llm_audit(cfg, log=typer.echo, dry_run=dry_run)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("llm-speakers")
def llm_speakers(
    config: ConfigOpt = None,
    dry_run: Annotated[
        bool,
        typer.Option("--dry-run", help="Write the requests and the cost estimate; send nothing"),
    ] = False,
) -> None:
    """Claude names the speaker of a sample of quotations (paid; DESIGN.md §16.87)."""
    from bsim.eval.llm_speakers import run_llm_speakers

    try:
        run_llm_speakers(load_config(config), log=typer.echo, dry_run=dry_run)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("llm-genealogy")
def llm_genealogy(
    config: ConfigOpt = None,
    dry_run: Annotated[
        bool,
        typer.Option("--dry-run", help="Write the requests and the cost estimate; send nothing"),
    ] = False,
) -> None:
    """Claude checks the family tree's unreviewed links, as suggestions (paid; §16.87)."""
    from bsim.eval.llm_genealogy import run_llm_genealogy

    try:
        run_llm_genealogy(load_config(config), log=typer.echo, dry_run=dry_run)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("speaker-eval")
def speaker_eval(config: ConfigOpt = None) -> None:
    """Each speaker rule's agreement with Claude's answers; the owner's check (DESIGN.md §16.87)."""
    from bsim.eval.llm_speakers import run_speaker_eval

    try:
        run_speaker_eval(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("llm-notes")
def llm_notes(
    config: ConfigOpt = None,
    dry_run: Annotated[
        bool,
        typer.Option("--dry-run", help="Write the requests and the cost estimate; send nothing"),
    ] = False,
) -> None:
    """Claude reads the strongest parallels, as notes beside them (paid; DESIGN.md §16.88)."""
    from bsim.eval.llm_notes import run_llm_notes

    try:
        run_llm_notes(load_config(config), log=typer.echo, dry_run=dry_run)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("llm-ui-review")
def llm_ui_review(
    config: ConfigOpt = None,
    dry_run: Annotated[
        bool,
        typer.Option("--dry-run", help="Write the requests and the cost estimate; send nothing"),
    ] = False,
) -> None:
    """Claude reviews the Hebrew interface catalogs: a report for you (paid; DESIGN.md §16.89)."""
    from bsim.eval.llm_ui import run_llm_ui

    try:
        run_llm_ui(load_config(config), log=typer.echo, dry_run=dry_run)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("llm-pool")
def llm_pool(
    config: ConfigOpt = None,
    dry_run: Annotated[
        bool,
        typer.Option("--dry-run", help="Write the requests and the cost estimate; send nothing"),
    ] = False,
    score: Annotated[
        bool,
        typer.Option("--score", help="Score the dev lists on the judged pool; send nothing"),
    ] = False,
) -> None:
    """Claude judges the dev lists' top pairs, a gold beside Sefaria's (paid; DESIGN.md §16.83)."""
    from bsim.eval.llm_pool import run_llm_pool, run_pool_scores

    try:
        cfg = load_config(config)
        if score:
            run_pool_scores(cfg, log=typer.echo)
        else:
            run_llm_pool(cfg, log=typer.echo, dry_run=dry_run)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def structure(config: ConfigOpt = None) -> None:
    """Score inclusio and chiasm for every chapter, pericope and parasha."""
    from bsim.analysis.structure import run_structure

    try:
        run_structure(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("map")
def corpus_map(config: ConfigOpt = None) -> None:
    """Lay out units in 2-D, cluster them and measure book-to-book affinity."""
    from bsim.analysis.corpus_map import run_map

    try:
        run_map(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command()
def stylometry(config: ConfigOpt = None) -> None:
    """Style profiles: feature rates, Burrows' Delta between books, chapter PCA."""
    from bsim.analysis.stylometry import run_stylometry

    try:
        run_stylometry(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("build-db")
def build_db(config: ConfigOpt = None) -> None:
    """Build artifacts/results.sqlite for the viewer."""
    from bsim.store.db import run_build_db

    try:
        run_build_db(load_config(config), log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("deploy-bundle")
def deploy_bundle(
    out: Annotated[
        Path | None, typer.Option(help="Where to write it (default: deploy.out, bundle/)")
    ] = None,
    no_nc: Annotated[
        bool,
        typer.Option("--no-nc", help="Leave out the CC BY-NC data (deploy.noncommercial)"),
    ] = False,
    embeddings: Annotated[
        bool, typer.Option(help="Include the verse vectors (/compare, semantic structure)")
    ] = True,
    config: ConfigOpt = None,
) -> None:
    """Copy what a public read-only server needs, nothing personal (docs/DEPLOY.md)."""
    from bsim.deploy import run_deploy_bundle

    try:
        run_deploy_bundle(
            load_config(config), out, no_nc=no_nc, embeddings=embeddings, log=typer.echo
        )
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


@app.command("compare-builds")
def compare_builds(
    old: Annotated[Path, typer.Argument(help="The earlier results DB")],
    new: Annotated[Path, typer.Argument(help="The later results DB")],
    json_out: Annotated[
        Path | None, typer.Option("--json", help="Also write the full comparison as JSON")
    ] = None,
    fail_on_diff: Annotated[
        bool, typer.Option("--fail-on-diff", help="Exit with code 1 when the builds differ")
    ] = False,
    config: ConfigOpt = None,
) -> None:
    """What changed between two results DBs: tables, rows and meta (DESIGN.md §16.49)."""
    import json

    from bsim.store import compare

    try:
        out = compare.compare_builds(load_config(config), old, new)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e
    typer.echo(compare.report(out), nl=False)
    if json_out is not None:
        json_out.parent.mkdir(parents=True, exist_ok=True)
        json_out.write_text(json.dumps(out, ensure_ascii=False, indent=1), "utf-8")
    if fail_on_diff and not out["identical"]:
        raise typer.Exit(code=1)


@app.command()
def serve(
    host: Annotated[str | None, typer.Option(help="Bind address (default: serve.host)")] = None,
    port: Annotated[int | None, typer.Option(help="Port (default: serve.port)")] = None,
    config: ConfigOpt = None,
) -> None:
    """Run the FastAPI viewer backend."""
    import uvicorn

    from bsim.api.app import create_app

    cfg = load_config(config)
    try:
        api = create_app(cfg, log=typer.echo)
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e
    uvicorn.run(api, host=host or cfg["serve"]["host"], port=port or cfg["serve"]["port"])


def _fixture_app(workdir: Path, public: bool = False):
    """The API over the tiny synthetic DB of `bsim.fixture`, built in `workdir`, with the
    viewer build of the default config and a stub query encoder (no model, no GPU); `public`:
    configs/public.yaml's serve switches (nothing personal, no query encoder)."""
    from bsim.api.app import create_app
    from bsim.config import PROJECT_ROOT, merge
    from bsim.fixture import build_fixture_db, fixture_encoder

    cfg, _ = build_fixture_db(workdir)
    cfg["paths"]["web_dist"] = load_config()["paths"]["web_dist"]
    if public:
        prof = load_config(PROJECT_ROOT / "configs" / "public.yaml")
        cfg = merge(cfg, {"serve": prof["serve"], "labels": prof["labels"]})
        return create_app(cfg, log=lambda _: None)
    return create_app(cfg, encoder=fixture_encoder, log=lambda _: None)


@app.command("fixture-serve")
def fixture_serve(
    port: Annotated[int, typer.Option(help="Port")] = 8778,
    public: Annotated[
        bool, typer.Option("--public", help="As configs/public.yaml serves (DEPLOY.md)")
    ] = False,
) -> None:
    """Serve the viewer over a tiny synthetic DB (CI end-to-end tests; no data or model)."""
    import tempfile

    import uvicorn

    with tempfile.TemporaryDirectory(prefix="bsim-fixture-", ignore_cleanup_errors=True) as tmp:
        uvicorn.run(_fixture_app(Path(tmp), public), host="127.0.0.1", port=port)


@app.command()
def openapi(
    out: Annotated[Path, typer.Option(help="Where to write the schema")] = Path(
        "web/src/api/openapi.json"
    ),
) -> None:
    """Write the API's OpenAPI schema (input of the viewer's generated types)."""
    import json
    import tempfile

    with tempfile.TemporaryDirectory(prefix="bsim-openapi-", ignore_cleanup_errors=True) as tmp:
        schema = _fixture_app(Path(tmp)).openapi()
    out.write_text(json.dumps(schema, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    typer.echo(f"wrote {out}")


@app.command("all")
def run_all(
    start: Annotated[
        str | None, typer.Option("--from", help="First stage to run (default: download)")
    ] = None,
    stop: Annotated[
        str | None, typer.Option("--to", help="Last stage to run (default: build-db)")
    ] = None,
    skip: Annotated[list[str] | None, typer.Option(help="Stage to leave out (repeatable)")] = None,
    force: Annotated[
        bool, typer.Option("--force", help="Run every selected stage, even when up to date")
    ] = False,
    rerun: Annotated[
        list[str] | None, typer.Option(help="Run this stage even when up to date (repeatable)")
    ] = None,
    dry_run: Annotated[
        bool, typer.Option("--dry-run", help="Only say which stages would run and why")
    ] = False,
    adopt: Annotated[
        bool,
        typer.Option(
            "--adopt", help="Record the selected stages' current outputs as up to date, run nothing"
        ),
    ] = False,
    config: ConfigOpt = None,
) -> None:
    """Run the offline pipeline end to end (download ... build-db), skipping stages up to date."""
    from bsim import pipeline

    try:
        pipeline.select_stages(start, stop, skip or ())
        if unknown := sorted(set(rerun or ()) - set(pipeline.STAGES)):
            raise ValueError(f"unknown stage(s) {unknown}")
    except ValueError as e:
        raise typer.BadParameter(str(e)) from e
    try:
        pipeline.run_all(
            load_config(config),
            log=typer.echo,
            start=start,
            stop=stop,
            skip=skip or (),
            force=force,
            rerun=rerun or (),
            dry_run=dry_run,
            adopt=adopt,
        )
    except RuntimeError as e:
        typer.echo(str(e), err=True)
        raise typer.Exit(code=1) from e


if __name__ == "__main__":
    app()
