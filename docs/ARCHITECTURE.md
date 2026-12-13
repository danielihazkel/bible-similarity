# Architecture — bible-similarity

## 1. Goal & scope

For every unit of the Hebrew Bible (Tanakh), compute the **top-k most similar units of the same type**, under three similarity modes, and browse the results in a local web viewer.

| Unit type | Count (approx.) | Compared against |
|---|---|---|
| Verse | ~23,200 | all verses in Tanakh |
| Chapter | 929 | all chapters in Tanakh |
| Pericope (Masoretic *petucha/setuma* section) | ~2–5k | all pericopes in Tanakh |
| Parasha | 54 | other parashiyot (Torah only) |

| Mode | Meaning | Signal |
|---|---|---|
| `lexical` | shared wording | BM25 / TF-IDF over OSHB lemmas |
| `structural` | shared grammatical shape | BM25 / TF-IDF over morphology n-grams (§16.5 of DESIGN) |
| `domain` | shared semantic fields | BM25 / TF-IDF over SDBH domains (§16.22) |
| `syntax` | built the same way | BM25 / TF-IDF over BHSA clause shapes (§16.26) |
| `semantic` | shared meaning / theme / parallel | fine-tuned BEREL 3.0 sentence embeddings |
| `fused` | both | weighted Reciprocal Rank Fusion of the two |

Hebrew only (no translations). Personal/research use. Everything runs locally on a single **GTX 1080 Ti (11 GB, Pascal)**.

## 2. System overview

```mermaid
flowchart TD
    subgraph Sources
        OSHB[OSHB morphhb<br/>WLC + lemmas + morph]
        MAM[Sefaria-Export<br/>Miqra al pi ha-Masorah JSON]
        SCH[Sefaria-Export<br/>schemas: Parasha alts]
        LNK[Sefaria-Export<br/>links0..N.csv]
    end

    OSHB --> DL[bsim download]
    MAM --> DL
    SCH --> DL
    LNK --> DL
    DL --> RAW[(data/raw + manifest.json)]

    RAW --> CORPUS[bsim build-corpus<br/>parse, normalize, align, units]
    CORPUS --> PROC[(data/processed<br/>verses / words / units / unit_members .parquet)]

    RAW --> LINKS[bsim build-links<br/>filter Tanakh-Tanakh, expand ranges, split by book]
    PROC --> LINKS
    LINKS --> GOLD[(links.parquet + splits.json)]
    GOLD --> GOLDS[bsim build-golds<br/>OpenBible / ETCBC pairs, same split]
    GOLDS --> TRAIN

    PROC --> LEX[bsim lexical<br/>BM25 lemmas, formula down-weighting]
    PROC --> EMB[bsim embed<br/>BEREL-mean, BGE-M3, SimCSE, supervised]
    GOLD --> TRAIN[bsim train-simcse / train-sup]
    PROC --> TRAIN
    LEX -->|hard negatives| TRAIN
    TRAIN --> MODELS[(models/)]
    MODELS --> EMB

    LEX --> TOPK[bsim topk<br/>verse-level top-50 per mode]
    EMB --> TOPK
    TOPK --> UNITS[bsim units<br/>chapter / pericope / parasha aggregation]
    TOPK --> FUSE[bsim fuse<br/>weighted RRF]
    UNITS --> FUSE
    FUSE --> ART[(artifacts/topk/*.parquet)]

    ART --> EVAL[bsim evaluate]
    GOLD --> EVAL
    EVAL --> REP[(artifacts/eval/report.md)]

    ART --> DB[bsim build-db]
    PROC --> DB
    DB --> SQL[(results.sqlite)]

    SQL --> API[FastAPI<br/>bsim serve]
    MODELS -->|query-time encoder| API
    EMB -->|verse matrix .npy| API
    API --> WEB[React + Vite viewer]
```

The system has two halves:

1. **Offline pipeline** (Python, `bsim` CLI): deterministic, stage-by-stage, each stage reads files written by earlier stages and writes its own artifacts. Any stage can be re-run independently.
2. **Online viewer**: FastAPI reads `results.sqlite` (precomputed matches) plus the verse embedding matrix and the final encoder (for free-text search and on-demand compare). React SPA talks to it over JSON.

## 3. Repository layout

```
bible-similarity/
├── README.md
├── LICENSE / CITATION.cff          # the code: MIT (D167); the data keeps its sources' terms (README, docs/DEPLOY.md)
├── CLAUDE.md
├── pyproject.toml / uv.lock        # uv-managed; torch from the cu126 index, in the default `ml` group (left out of the public image)
├── docs/                           # ARCHITECTURE, DESIGN (§16 in design/ANALYSES.md), TASKS (finished ones in TASKS_DONE), RESULTS (metrics only), DEPLOY (a public copy); releases/ (notes per version); genealogy/PROGRESS.md (the family tree's hand-off)
├── curation/genealogy/             # the family tree's review files, one per block (keys and references only; §16.63)
├── configs/
│   ├── default.yaml                # all paths, hyperparameters, k, seeds
│   ├── public.yaml                 # a public read-only server: extends default.yaml (docs/DEPLOY.md)
│   └── docker.yaml                 # the image's: extends public.yaml
├── Dockerfile / .dockerignore      # the public image: viewer + server without the ML libraries (docs/DEPLOY.md)
├── src/bsim/
│   ├── cli.py                      # Typer app: one command per pipeline stage
│   ├── config.py                   # load + hash config (sections or dotted keys); `extends:` profiles
│   ├── deploy.py                   # `bsim deploy-bundle`: what a public server needs, nothing personal (§10.3)
│   ├── fixture.py                  # tiny synthetic results DB (pytest, `bsim fixture-serve`, `bsim openapi`)
│   ├── pipeline.py                 # `bsim all`: stage order, stage graph (DEPS), system lists from config
│   ├── incremental.py              # `bsim all` skips stages up to date: code, config keys, file hashes (§16.35)
│   ├── data/
│   │   ├── download.py             # fetch sources, write manifest (url, sha256, date)
│   │   ├── corpus.py               # build-corpus orchestration + corpus_report.md
│   │   ├── oshb.py                 # parse OSHB OSIS XML -> words
│   │   ├── sefaria.py              # parse MAM JSON (strip HTML, kq, markers), schemas
│   │   ├── canon.py                # book list, Jewish canon order, ref <-> verse_id, OSIS ids
│   │   ├── align.py                # OSHB word <-> MAM display word alignment
│   │   ├── units.py                # chapters, parashiyot, pericopes
│   │   ├── refs.py                 # Sefaria citation -> verse range
│   │   ├── links.py                # Sefaria links: filter, parse, expand, symmetrize, split
│   │   ├── golds.py                # `bsim build-golds`: OpenBible / ETCBC verse pairs, before training (§16.41)
│   │   ├── geo.py                  # STEPBible TIPNR (names, families) and OpenBible.info geocoding readers (§16.56, §16.63)
│   │   ├── kjv.py                  # English (KJV) verse numbers -> ours, for TIPNR's references (§16.63)
│   │   ├── basemap.py              # Natural Earth land / lakes / rivers clipped and simplified, plain Python (§16.57)
│   │   └── bhsa.py                 # `bsim syntax`: BHSA clauses / phrases on OSHB words, speakers (§16.26)
│   ├── text/
│   │   ├── accents.py              # te'amim: main pauses -> verse halves (cola) (§16.9)
│   │   ├── teamim.py               # te'amim: every accent of a word by name, prose and poetic systems; the chant mode's tokens (§16.96)
│   │   ├── ciphers.py              # atbash, albam and random letter swaps (§16.54)
│   │   ├── gematria.py             # letter values in four systems (§16.53)
│   │   ├── normalize.py            # strip points, maqaf, finals, prefix stripping
│   │   └── morph.py                # OSHB morphology code -> Hebrew description
│   ├── lexical/
│   │   ├── tokens.py               # lemma / surface token streams, bigrams
│   │   ├── bm25.py                 # sparse BM25 (verse level)
│   │   ├── tfidf.py                # unit-level TF-IDF cosine
│   │   ├── formulas.py             # frequent-formula detection & down-weighting
│   │   ├── morph.py                # word-shape tokens for the structural mode (§16.5)
│   │   ├── syntax.py               # clause-shape tokens, `bm25_syntax` (§16.26)
│   │   └── build.py                # `bsim lexical` orchestration + lexical_report.md
│   ├── embed/
│   │   ├── encoders.py             # BEREL mean-pool, BGE-M3, fine-tuned ST models
│   │   ├── context.py              # verses encoded with their neighbours (§16.21)
│   │   └── csls.py                 # hubness correction
│   ├── train/
│   │   ├── simcse.py
│   │   ├── supervised.py           # CachedMNRL fine-tune
│   │   ├── negatives.py            # hard-negative mining: BM25, the model's own list, the cross-encoder's screen (§16.80)
│   │   ├── pairs.py                # training pairs: Sefaria + `extra_pairs` (OpenBible, ETCBC, your labels) (§16.41, §16.79)
│   │   └── rerank.py               # cross-encoder reranker (§16.3)
│   ├── retrieve/
│   │   ├── topk.py                 # chunked GPU matmul + topk
│   │   ├── units.py                # mean-pool & best-match-average aggregation
│   │   ├── fusion.py               # weighted RRF (+ the phrase list for chapters, §16.50)
│   │   ├── unit_pairs.py           # unit lists summed from weighted verse pairs: the chapter phrase list (§16.50)
│   │   ├── maxsim.py               # token late interaction over the fused lists (§16.21)
│   │   └── filters.py              # self / neighbour / chapter / book exclusion
│   ├── analysis/
│   │   ├── phrases.py              # `bsim phrases`: Smith-Waterman shared phrases (§16.1)
│   │   ├── sequences.py            # `bsim sequences`: same-order parallel passages, q-values (§16.7)
│   │   ├── diffs.py                # `bsim diffs`: word-level changes inside parallel sequences (§16.8)
│   │   ├── parallelism.py          # `bsim parallelism`: te'amim verse halves, poetic parallelism (§16.9)
│   │   ├── wordplay.py             # `bsim wordplay`: sound-alike words close together (§16.10)
│   │   ├── acrostic.py             # `bsim acrostics`: alphabetic acrostics, whole or broken (§16.15)
│   │   ├── stats.py                # shared p / Benjamini–Hochberg q, group-preserving shuffles, 2 × 2 G² (§16.14)
│   │   ├── sound.py                # `bsim sound`: alliteration and rhyme (§16.19)
│   │   ├── typescenes.py           # `bsim typescenes`: verb-order alignment of pericopes (§16.20)
│   │   ├── entities.py             # `bsim entities`: people / places, co-occurrence network (§16.11)
│   │   ├── places.py               # `bsim places`: the gazetteer, which place each name is and where it lies (§16.56)
│   │   ├── genealogy.py            # `bsim genealogy`: the family tree from TIPNR's families, proof verses by cue, the reviewed blocks applied; `bsim genealogy-review` (§16.63)
│   │   ├── place_lists.py          # `bsim place-lists`: list paths and districts against shuffles, on all and on sure sites (§16.58)
│   │   ├── place_arc.py            # `bsim place-arc`: chapter centres, consecutive chapters against shuffles, known moves, the oracles' spread (§16.60)
│   │   ├── place_links.py          # `bsim place-links`: places named together, link strength against km with shuffled coordinates, far pairs as leads (§16.61)
│   │   ├── seams.py                # `bsim seams`: where a book's style changes (§16.12)
│   │   ├── structure.py            # `bsim structure` + /structure: inclusio, chiasm, Leitwort (§16.2)
│   │   ├── corpus_map.py           # `bsim map`: t-SNE layout, clusters, book affinity (§16.4)
│   │   ├── network.py              # `bsim network`: echo graph, PageRank, communities (§16.17)
│   │   ├── stylometry.py           # `bsim stylometry`: style profiles, Delta, PCA (§16.6)
│   │   ├── binomials.py            # `bsim binomials`: fixed word pairs (A וB), their order, length and the late books' turns (§16.72)
│   │   ├── sums.py                 # `bsim sums`: lists against their stated totals; the numbers of parallel verses (§16.75)
│   │   ├── vocabulary.py           # `bsim vocabulary`: new lemmas per book against Heaps' law, hapax, first uses (§16.76)
│   │   ├── reception.py            # `bsim reception`: where the Mishnah, the Tosefta and the Talmuds cite each verse (Sefaria's links; §16.77)
│   │   ├── cocitation.py           # `bsim cocited`: the verses one rabbinic passage cites together, against shuffles, and as a gold that is only reported (§16.94)
│   │   ├── witnesses.py            # `bsim witnesses`: the Samaritan Pentateuch and the Dead Sea Scrolls against the MT, word by word; the Samaritan chronology (§16.78)
│   │   ├── borrowing.py            # `bsim borrowing`: which side of a parallel looks later (§16.27)
│   │   ├── theophoric.py           # `bsim theophoric`: names built on God's name, their spellings by book (§16.90)
│   │   ├── spelling.py             # `bsim spelling`: the forms written with and without a vowel letter, by book; the late books fuller (§16.95)
│   │   ├── teamim.py               # `bsim teamim`: the accents verse by verse, the rare ones, the tradition's counts, the list by chant (§16.96)
│   │   ├── mainline.py             # `bsim mainline`: the narrator's wayyiqtol chain and where it pauses (§16.91)
│   │   ├── prophetic.py            # `bsim prophetic`: the messenger formula, woe sayings, oracles against the nations, the lawsuit, the call (§16.92)
│   │   ├── laws.py                 # `bsim laws`: the law codes cut into laws, each law's form, the laws another code gives again, side by side (§16.93)
│   │   ├── voices.py               # `bsim voices`: each speaker's style against the same books (§16.28)
│   │   ├── segments.py             # `bsim segments`: paragraphs, chapters and seams against cohesion (§16.29)
│   │   ├── ketiv.py                # `bsim ketiv`: ketiv against qere, letters, grammar, parallels (§16.30)
│   │   ├── citations.py            # `bsim citations`: formulas of reference resolved to sources (§16.31)
│   │   ├── allusions.py            # `bsim allusions`: rare words shared over a few verses (§16.32)
│   │   ├── echoes.py               # `bsim echoes`: a direction on the cross-book echoes (§16.36)
│   │   ├── mirrors.py              # `bsim mirrors`: chiasm in repeated words and clause pairs (§16.33)
│   │   ├── meter.py                # `bsim meter`: stresses per line, the falling lament line (§16.37)
│   │   ├── roots.py                # `bsim roots`: root families, words of one root side by side, Leitworte by root (§16.38)
│   │   ├── refrains.py             # `bsim refrains`: phrases that come back inside a passage, their spacing and turns (§16.40)
│   │   ├── psalms.py               # `bsim psalms`: the counted form of each psalm against Gunkel's genres, the lament's turn (§16.42)
│   │   ├── pentateuch.py           # `bsim pentateuch`: an unsupervised P / non-P split of Genesis–Numbers against the critics' P (§16.43)
│   │   ├── dialogue.py             # `bsim dialogue`: who speaks to whom — pairs, exchanges, deference, נא, the last word (§16.44)
│   │   ├── forms.py                # `bsim forms`: graded numerical sayings (three, and four) and lists of verses shaped alike (§16.45)
│   │   ├── gematria.py             # `bsim gematria`: letter values of every written form, lemma and verse (§16.53)
│   │   ├── gematria_links.py       # `bsim gematria-links`: equal values against matched pairs on domains, roots and BEREL vectors; Gen 1:1's numbers (§16.59)
│   │   ├── els.py                  # `bsim els`: names at equal skips against shuffled letters, shuffled verses and other books; the tradition's sequences (§16.62)
│   │   ├── chronology.py           # `bsim chronology`: dates from Adam read from the verses, the kings' reigns and synchronisms, Gen 5's last digits (§16.70)
│   │   ├── frameworks.py           # `bsim frameworks`: the judges' cycle slot by slot, the kings' verdicts and regnal slots (§16.71)
│   │   ├── haftarot.py             # `bsim haftarot`: each parasha's haftarah against the 380 chapters of the Prophets, by words, meaning and both (§16.69)
│   │   ├── retold.py               # `bsim retold`: passages told again (by another speaker, the same one, the narrator), diffed word by word (§16.68)
│   │   ├── brackets.py             # `bsim brackets`: resumptive repetition: verses repeated 3–40 apart, the block between against random brackets (§16.67)
│   │   ├── etiologies.py           # `bsim etiologies`: naming formulas and the word of the verse that echoes the name; shuffled explanations and random verses (§16.66)
│   │   ├── divine.py               # `bsim divine`: the names of God per chapter, books cut where the mix changes, the Elohistic Psalter, the doubled psalms (§16.65)
│   │   ├── ciphers.py              # `bsim ciphers`: names hidden by atbash and albam, against random letter swaps (§16.54)
│   │   ├── masorah.py              # `bsim masorah`: the Masorah's middles and verse totals on our text, written and read (§16.55)
│   │   └── speech.py               # narration / speech shares and speakers, built by build-db (§16.26)
│   ├── eval/
│   │   ├── metrics.py              # recall@k, MRR, nDCG, paired bootstrap
│   │   ├── experiments.py          # `bsim retrieval-exp`: dev comparisons with CIs (§16.21)
│   │   ├── supervision.py          # `bsim supervision-exp`: the encoder retrained with more pairs, rule fixed in advance (§16.41)
│   │   ├── unit_experiments.py     # `bsim unit-exp`: a third fusion list for chapters and pericopes, rule fixed in advance (§16.50)
│   │   ├── newer_encoders.py       # `bsim encoder-exp`: DictaBERT fine-tuned, multilingual embedders zero-shot, against BEREL (§16.48)
│   │   ├── openbible.py            # `bsim eval-openbible`: second gold set, dev only (§16.13)
│   │   ├── etcbc.py                # `bsim eval-etcbc`: ETCBC parallel passages as a third gold (§16.34)
│   │   ├── labels.py               # your labels: live separation per mode, `bsim eval-labels` (§16.25)
│   │   ├── llm_audit.py            # `bsim llm-audit`: detector precision by Claude's reading of a sample, of the strongest or of what the pages list (§16.86)
│   │   ├── llm_batch.py            # the Claude jobs' Message Batches core: request, answer check, budget, submit / resume / collect (§16.82)
│   │   ├── llm_genealogy.py        # `bsim llm-genealogy`: the family tree's unreviewed links checked, as suggestions (§16.87)
│   │   ├── llm_notes.py            # `bsim llm-notes`: Claude's notes on verse pairs, gathered from every run (§16.88)
│   │   ├── llm_pool.py             # `bsim llm-pool`: a judged dev pool, the `llm` gold on condensed lists (§16.83)
│   │   ├── llm_rerank.py           # `bsim llm-rerank`: Claude judges the cross-encoder's negatives, as soft targets (§16.85)
│   │   ├── llm_train.py            # `bsim llm-train`: Claude judges more queue pairs, for `extra_pairs: [llm]` (§16.84)
│   │   ├── llm_triage.py           # `bsim llm-triage`: Claude's suggestions for the label queue, by Message Batch (§16.81)
│   │   ├── llm_speakers.py         # `bsim llm-speakers` / `speaker-eval`: who speaks each quotation, a gold for the rules (§16.87)
│   │   ├── llm_ui.py               # `bsim llm-ui-review`: the Hebrew interface catalogs reviewed, a report (§16.89)
│   │   └── report.py               # markdown report of all systems
│   ├── store/
│   │   ├── schema.sql              # every table and column of results.sqlite
│   │   ├── schema.py               # the column names, read from schema.sql
│   │   ├── db.py                   # build results.sqlite: corpus, matches, discoveries, meta; `similar()`
│   │   ├── analyses.py             # each analysis stage's files, tables, fixes and meta keys (one `Source` each)
│   │   ├── lexicon.py              # lemma display forms, concordance, formula flags, SDBH domains
│   │   ├── links.py                # Sefaria gold pairs, unit links, sequence gold flags, discoveries
│   │   ├── compare.py              # `bsim compare-builds`: what changed between two results DBs (§16.49)
│   │   ├── notebook.py             # your notebook: entries with notes and collections, in the labels file (§16.47)
│   │   └── labels.py               # your labels: a small writable SQLite file (paths.labels, §16.25)
│   └── api/
│       ├── app.py                  # FastAPI app factory, startup loading
│       ├── align.py                # two verses' words linked through the encoder's token vectors, for Compare (§16.73)
│       ├── synopsis.py             # parallel sequences chained into synopses: rows, columns, the lead book's order (§16.74)
│       ├── routes/                 # /api endpoints, one router per feature: core, phrases, parallels,
│       │                           #   align, synopsis, poetics, corpus, domains, senses, dating (+ theophoric), syntax (+ voices), borrowing, labels, segments, ketiv, citations, echoes, mirrors, meter, roots, refrains, psalms, pentateuch, dialogue, forms, gematria, ciphers, divine, etiologies, brackets, retold, mainline, haftarot, chronology, frameworks, binomials, sums, vocabulary, reception, cocited, spelling, teamim, witnesses, source_find, week, masorah, els, places, patterns, workbench, notebook, notes, precision, reader, neighbourhood, dossier, findings, export (+ _common: dependencies, parameter checks)
│       ├── models/                 # pydantic response models, one module per route module + common
│       ├── patterns.py             # pattern search: the query language, the word table, matching (§16.46)
│       ├── workbench.py            # the workbench: sets of verses, contrast by G², a pattern checked against shuffles (§16.64)
│       ├── queries/                # read-only SQL helpers, one module per route module + common (re-exported: `queries.fn`)
│       ├── resolve.py              # reference parsing for /resolve
│       ├── source_find.py          # the source finder: a pasted text's biblical phrases, by seeds and Smith-Waterman (§11.1)
│       ├── label_queue.py          # the label queue: train-book pairs the lexical and semantic lists disagree on (§16.79)
│       ├── notes.py, precision.py  # Claude's notes on pairs (§16.88) and the detectors' precision (§16.86), read from the runs' files
│       ├── neighbourhood.py        # a unit's parallels two steps out as a graph: the stored lists walked, the links joined, a seeded layout (§11.1, D149)
│       └── search.py               # free-text search (dense + surface BM25)
├── web/                            # Vite + React + TypeScript viewer (npm; build → web/dist)
│   ├── e2e/                        # Playwright + axe: smoke.spec.ts against `bsim serve` (`npm run e2e`, local Edge),
│   │                               #   fixture.spec.ts against `bsim fixture-serve` (`npm run e2e:fixture`, CI);
│   │                               #   tables.ts: the tables' rules both suites check in the page (M175)
│   │                               #   pages.ts: the fixture's routes; touch.ts + touch.spec.ts: a finger's rules on every route and
│   │                               #   what a tap, a drag and a pinch do, the fixture's `touch` project (M182)
│   ├── scripts/gen-api.mjs         # `npm run gen:api`: OpenAPI → src/api/schema.gen.ts + drift.gen.ts
│   ├── scripts/icons.mjs           # the app's PNG icons (public/), drawn from the favicon's design
│   ├── scripts/shots.mjs           # screenshots of every fixture route (both languages and themes) and their comparison,
│   │                               #   for a change of look that is checked by eye (M176)
│   ├── scripts/touch-audit.mjs     # every fixture route on a touch phone: overflow, cut-off content, target sizes, tooltips, fields,
│   │                               #   wide tables, pinned bars, each fault named by its place (M182)
│   ├── vite.config.ts              # the build, and the offline app: manifest + service worker (DESIGN.md §11.1)
│   └── src/
│       ├── api/                    # types (aliases of the generated schema; open JSON fields by hand + drift check), fetch client, TanStack Query hooks
│       ├── lib/                    # Hebrew text modes, URL state, highlights, formatting, the nav's page list, the pinned and recent pages (`recent.ts`), the window's place per history entry (`scroll.ts`), books by the start of a name (`books.ts`), the unit page's panel registry (`unitPanels.ts`), the theme, SVG export, the family tree's poster and the notebook's study page, media queries and a drawing's scale on screen (`media.ts`), what a tap says of a tooltip (`titleTip.ts`) (+ vitest)
│       ├── i18n/                   # interface strings: en.ts (the core; page groups register themselves), he.ts (same shape), pages/ per page group, imported by the modules that read it
│       ├── context/                # te'amim / niqqud / consonants, interface-language and theme (auto / light / dark) preferences
│       ├── components/             # HebrewText, controls, hit card, unit picker, paged list + pager, jump box (Ctrl+K), layout + footer, the toaster (what a save did, M177), the popover a tap opens for a tooltip (`TitleTips`, M182), the Display menu (text display, language, theme, copy link), the pin star, the copy buttons (`CopyButton.tsx`), a page's section strip (`SectionStrip.tsx`), the unit page's panel registry (UnitPanels)
│       ├── pages/                  # the start page with the books, findings, book, unit, compare, search, discoveries, phrases, sequences, synopses, changes (+ rewrites), poetry, wordplay, names, domains, structure, acrostics, roots, refrains, forms, gematria, ciphers, names of God, masorah, equal values, letters at equal skips, places (the map), place lists, the geographic arc, places named together, query, workbench, notebook, psalms, reader, map, network, style, shifts, language, pentateuch, lemma, eval, sums, vocabulary, spelling, the accents (teamim), reception, verses cited together, other witnesses, source finder, glossary, tours, week, about, the index of every page (`/pages`)
│       └── styles/                 # global.css (tokens: colours, the scales, the chart palettes; base, layout, what pages share); pages/<Page>.css and components/<Component>.css, each imported by its module (D150); scales.test.ts holds every stylesheet to the scales (M176)
├── video/                          # two short films about the project: scripts, voice, score, subtitles,
│                                   #   a line-art page rendered in Edge (video/README.md; renders in video/out/, gitignored)
├── tests/                          # pytest (fixture DB: src/bsim/fixture.py)
├── .github/workflows/ci.yml        # CI: ruff, pytest, viewer lint / tests / types / build, fixture e2e
├── data/          (gitignored)     # raw/ interim/ processed/
├── models/        (gitignored)     # fine-tuned checkpoints
└── artifacts/     (gitignored)     # embeddings/ topk/ eval/ results.sqlite
```

## 4. Pipeline stages & artifact contract

| # | Command | Reads | Writes |
|---|---|---|---|
| 1 | `bsim download` | internet | `data/raw/oshb/*.xml`, `data/raw/sefaria/{text,schemas,links}/…`, `data/raw/lexicon/…`, `data/raw/geo/…`, `data/raw/leyning/aliyot.json`, `data/raw/manifest.json` |
| 2 | `bsim build-corpus` | raw | `data/processed/verses.parquet`, `words.parquet`, `units.parquet`, `unit_members.parquet`, `corpus_report.md` |
| 3 | `bsim build-links` | raw links, verses | `data/processed/links.parquet`, `splits.json`, `links_report.md` |
| 3a | `bsim build-golds` | verses, splits, OpenBible file (downloaded once), ETCBC `crossref` + BHSA verse grid | `data/processed/openbible_links.parquet`, `etcbc_links.parquet` (+ `.meta.json`) (§16.13, §16.34, §16.41) |
| 3b | `bsim lexicon` | raw lexicon (SDBH, HebrewStrong.xml), words, verses | `data/processed/word_senses.parquet`, `lexicon_{senses,domains,relations,lemmas}.parquet`, `lexicon_meta.json` (§16.22) |
| 3c | `bsim syntax` | raw BHSA Text-Fabric files, verses, words, word senses | `data/processed/syntax_{clauses,phrases}.parquet`, `syntax_meta.json` (§16.26) |
| 4 | `bsim lexical` | verses, words, units | `artifacts/lexical/{bm25_lemma,bm25_surface}.{doc,query}.npz` + `.vocab.json`, `tfidf_{chapter,pericope,parasha}.npz` + `.ids.json`, `formulas.parquet`, `lexical_report.md` |
| 4' | `bsim topk` (lexical systems; `bsim all`: `lexical-topk`) | lexical indexes | `artifacts/topk/verse/{bm25_lemma,…}.parquet`, before training: `train-sup` mines its hard negatives from `bm25_lemma` |
| 5 | `bsim train-simcse` | verses | `models/berel-simcse/` |
| 6 | `bsim train-sup [--extra openbible,etcbc\|none]` | verses, links (train/dev), OpenBible / ETCBC train pairs (`extra_pairs`), lexical | `models/berel-sup/`, `artifacts/train/hard_negatives.parquet` |
| 7 | `bsim embed --model X` | verses, model | `artifacts/embeddings/{X}.npy` (float32, L2-normalized, row = verse_id) |
| 8 | `bsim topk --system X` | embeddings or lexical | `artifacts/topk/verse/{X}.parquet` + `{X}.meta.json` |
| 9 | `bsim units --system X` | embeddings or unit TF-IDF, units | `artifacts/topk/{chapter,pericope,parasha}/{X}_{bma,mean}.parquet` (dense / `*_csls` X) or `tfidf.parquet` (X = `tfidf`) |
| 9a | `bsim phrases` | words, final lexical verse topk | `artifacts/phrases/verse.parquet` + `.meta.json` (§16.1); runs before fuse (§16.50) |
| 10 | `bsim fuse [--tune]` | final lexical + semantic topk, phrases (chapters) | `artifacts/topk/*/fused.parquet`, `topk/chapter/phrases.parquet`; `--tune`: `artifacts/eval/fusion_tuning.json` (dev grid) |
| 11 | `bsim evaluate [--split test]` | topk, links, splits, units | `artifacts/eval/report.md`, `metrics.json` (test: final systems only, once) |
| — | `bsim train-rerank` / `bsim rerank [--tune]` | verses, links, fused verse topk | `models/berel-rerank/`; `artifacts/topk/verse/fused_rerank.parquet`, `eval/rerank_tuning.json` (§16.3; manual, not a final system) |
| — | `bsim embed-context`, `bsim maxsim`, `bsim retrieval-exp` | verses, encoders, fused verse topk, dev golds | `artifacts/embeddings/berel_sup_{ctx,late}.npy`, `maxsim/{encoder}.parquet`, `topk/verse/fused_maxsim.parquet`, `eval/retrieval_experiments.{json,md}` (§16.21; manual, not final systems) |
| — | `bsim supervision-exp [--retrain] [--only NAME]` | verses, links, golds, lexical, `berel_sup` embeddings | `models/berel-sup-{variant}/`, `artifacts/train/hard_negatives_{variant}.parquet`, `eval/supervision_experiments.{json,md}` (§16.41; manual, never edits the config) |
| — | `bsim unit-exp` | units, links, golds, unit topk, phrases, sequences, fused verse topk | `eval/unit_experiments.{json,md}` (§16.50; manual, never edits the config) |
| — | `bsim encoder-exp [--retrain] [--only NAME]` | verses, links, golds, lexical, `berel_sup` and `bge_m3` embeddings | `models/{name}-sup/`, `artifacts/train/hard_negatives_{name}.parquet`, `eval/encoder_experiments.{json,md}` (§16.48; manual, never edits the config) |
| 11a | `bsim eval-openbible` | OpenBible pairs, splits, final verse topk | `artifacts/eval/openbible.{json,md}` (§16.13) |
| — | `bsim eval-labels` | `paths.labels` (written by the viewer), verses, splits, links, final verse topk | `artifacts/eval/labels.{json,md}` (§16.25; run by hand, not in `bsim all`) |
| — | `bsim llm-triage` | verses, links, golds, splits, the results DB (the label queue), `paths.labels`; the Anthropic API (`ANTHROPIC_API_KEY`, paid) | `artifacts/llm/{pairs,calibration,triage}.parquet`, `llm_triage.meta.json`, `batch.json` (§16.81; run by hand, not in `bsim all`) |
| — | `bsim llm-pool` | verses, links, golds, splits, the final verse lists, `fused_rerank`; the Anthropic API (paid) | `artifacts/llm_pool/{pairs,calibration,judged}.parquet`, `llm_pool.meta.json`, `batch.json`; `--score`: `artifacts/eval/llm_pool.{json,md}` (§16.83; by hand, not in `bsim all`) |
| — | `bsim llm-train` | verses, links, golds, splits, the results DB (the label queue), the triage's run; the Anthropic API (paid) | `artifacts/llm_train/{pairs,calibration,judged}.parquet`, `llm_train.meta.json`, `batch.json` (§16.84; by hand, not in `bsim all`) |
| — | `bsim llm-rerank` | verses, links, golds, splits, the fused list (the cross-encoder's training draw); the Anthropic API (paid) | `artifacts/llm_rerank/{pairs,calibration,judged}.parquet`, `llm_rerank.meta.json`, `batch.json` (§16.85; by hand, not in `bsim all`) |
| — | `bsim llm-audit` | the results DB (the detectors' tables), the places sample; the Anthropic API (paid) | `artifacts/llm_audit/{items,judged}.parquet`, `llm_audit.meta.json`; `artifacts/eval/llm_audit.md`; with `--population pages` the same in `llm_audit_pages/` (§16.86, D147); read by `/detector-precision` |
| — | `bsim llm-speakers` / `speaker-eval` | the quotations (`bsim dialogue`), the results DB; the Anthropic API (paid) | `artifacts/llm_speakers/{items,judged}.parquet`, `review.csv`; `artifacts/eval/speaker_eval.json` (§16.87) |
| — | `bsim llm-genealogy` | `artifacts/genealogy/` (links, persons, mentions, proofs), verses; the Anthropic API (paid) | `artifacts/llm_genealogy/{items,judged}.parquet`, `review.md` (§16.87; never `curation/`) |
| — | `bsim llm-notes` | the results DB (fused verse discoveries), the other series-L runs; the Anthropic API (paid) | `artifacts/llm_notes/{pairs,notes}.parquet`, `llm_notes.meta.json`; read by `/pair-note` and `/discoveries` (§16.88; personal only) |
| — | `bsim llm-ui-review` | `web/src/i18n/` catalogs, DESIGN.md's rules; the Anthropic API (paid, Opus 5.5) | `artifacts/llm_ui/{items,issues}.parquet`, `review.md` (§16.89) |
| 11b' | `bsim sequences` | verses, fused verse topk | `artifacts/sequences/verse.parquet` + `.meta.json` (§16.7) |
| 11b'' | `bsim diffs` | words, sequences | `artifacts/diffs/changes.parquet` + `diffs.meta.json` (§16.8) |
| 11b''' | `bsim parallelism` | verses, words, final encoder | `artifacts/parallelism/verses.parquet` + `.meta.json` (§16.9) |
| 11b'''' | `bsim wordplay` | verses, words | `artifacts/wordplay/pairs.parquet` + `.meta.json` (§16.10) |
| 11a''' | `bsim typescenes` | units, words, sequences | `artifacts/typescenes/pairs.parquet` + `.meta.json` (§16.20) |
| 11b'''''' | `bsim sound` | verses, words, parallelism cola | `artifacts/sound/{alliteration,rhymes}.parquet` + `sound.meta.json` (§16.19) |
| 11b''''' | `bsim acrostics` | verses, units, parallelism cola | `artifacts/acrostics/units.parquet` + `.meta.json` (§16.15) |
| 11b⁵ | `bsim entities` | words | `artifacts/entities/{entities,mentions,links}.parquet` + `.meta.json` (§16.11) |
| 11b⁵' | `bsim places` | entities, word senses, `data/raw/geo` | `artifacts/places/{places,mentions,name_kinds,basemap}.parquet` + `places.meta.json`, `sample.json` (§16.56) |
| 11b⁵ᵍ | `bsim genealogy` | words, verses, `data/raw/geo` (TIPNR), `curation/genealogy/*.yaml`, `data/raw/sefaria/links` (the rabbinic identifications' sources checked, M139) | `artifacts/genealogy/{persons,links,proofs,conflicts,blocks}.parquet` + `genealogy.meta.json` (§16.63) |
| — | `bsim genealogy-review <block>` | genealogy, words, verses, `curation/genealogy` | `artifacts/genealogy/review/<block>.md`: a block's review sheet (§16.63) |
| 11b⁵'' | `bsim place-lists` | places, mentions, words, verses | `artifacts/place_lists/{lists,steps,districts,members}.parquet` + `place_lists.meta.json` (§16.58) |
| 11b⁵''' | `bsim place-arc` | places, mentions, verses | `artifacts/place_arc/{chapters,books}.parquet` + `place_arc.meta.json` (§16.60) |
| 11b⁵'''' | `bsim place-links` | places, mentions, verses | `artifacts/place_links/{pairs,bins}.parquet` + `place_links.meta.json` (§16.61) |
| 11b⁶ | `bsim seams` | verses, words | `artifacts/seams/{curve,seams}.parquet` + `.meta.json` (§16.12) |
| 11c | `bsim structure` | units, words, final semantic embeddings | `artifacts/structure/units.parquet` + `.meta.json` (§16.2) |
| 11d | `bsim map` | units, words, final semantic embeddings, fused verse topk | `artifacts/map/{points,clusters,book_affinity,book_examples}.parquet` + `map.meta.json` (§16.4) |
| 11d' | `bsim network` | units, words, fused chapter / pericope topk | `artifacts/network/{nodes,edges,communities}.parquet` + `network.meta.json` (§16.17) |
| 11e | `bsim stylometry` | verses, words, units | `artifacts/stylometry/{points,book_delta,book_features}.parquet` + `.meta.json` (§16.6) |
| 11f | `bsim senses` | verses, words, word senses, BEREL | `artifacts/senses/{lemmas,senses}.parquet` + `senses.meta.json` (§16.23) |
| 11g | `bsim dating` | verses, words, parallelism, sequences, HebrewStrong.xml | `artifacts/dating/{chapters,books}.parquet` + `dating.meta.json` (§16.24) |
| 11g‴ | `bsim teamim` | verses (the display tokens), `bm25_syntax`'s verse list, the links (dev scores) | `artifacts/teamim/{verses,accents,books,rare}.parquet`, `topk.parquet` (the mode `bm25_teamim`) + `teamim.meta.json` (§16.96) |
| 11g″ | `bsim spelling` | verses, words, the aligned changes of `bsim diffs`, `dating.early` / `late` | `artifacts/spelling/{forms,lemmas,books,lemma_books}.parquet` + `spelling.meta.json` (§16.95) |
| 11g' | `bsim theophoric` | verses, words, HebrewStrong.xml | `artifacts/theophoric/{names,books}.parquet` + `theophoric.meta.json` (§16.90) |
| 11g'' | `bsim mainline` | verses, units, BHSA clauses (`bsim syntax`) | `artifacts/mainline/{pericopes,pauses,books,clauses}.parquet` + `mainline.meta.json` (§16.91) |
| 11g''' | `bsim prophetic` | verses, words, units, BHSA clauses (`bsim syntax`), HebrewStrong.xml (headwords) | `artifacts/prophetic/{items,books,words}.parquet` + `prophetic.meta.json` (§16.92) |
| 11g'''' | `bsim laws` | verses, words, units, BHSA clauses (`bsim syntax`), the fused verse top-k | `artifacts/laws/{laws,pairs,marks,codes}.parquet` + `laws.meta.json` (§16.93) |
| 11h | `bsim borrowing` | verses, words, sequences, diffs | `artifacts/borrowing/{sequences,books}.parquet` + `borrowing.meta.json` (§16.27) |
| 11e' | `bsim voices` | verses, words, syntax clauses | `artifacts/voices/{speakers,features,pairs}.parquet` + `voices.meta.json` (§16.28; empty without `bsim syntax`) |
| 11e'' | `bsim segments` | verses, words, units, final semantic embeddings, seams | `artifacts/segments/{gaps,books}.parquet` + `segments.meta.json` (§16.29) |
| 11e''' | `bsim ketiv` | raw OSHB, verses, words, sequences | `artifacts/ketiv/{pairs,letters,books}.parquet` + `ketiv.meta.json` (§16.30) |
| 11e'''' | `bsim citations` | verses, final lexical index, final semantic embeddings | `artifacts/citations/{citations,books}.parquet` + `citations.meta.json` (§16.31) |
| 11e''''' | `bsim allusions` | verses, words, fused verse top-k, sequences | `artifacts/allusions/pairs.parquet` + `allusions.meta.json` (§16.32) |
| 11e''''''' | `bsim echoes` | units, network edges, citations, borrowing sequences, dating chapters | `artifacts/echoes/{edges,books,chapters}.parquet` + `echoes.meta.json` (§16.36) |
| 11e'''''' | `bsim mirrors` | verses, words, syntax phrases, parallelism | `artifacts/mirrors/{verses,clauses}.parquet` + `mirrors.meta.json` (§16.33) |
| 11e⁸ | `bsim meter` | verses, words, parallelism | `artifacts/meter/{lines,chapters}.parquet` + `meter.meta.json` (§16.37) |
| 11e⁹ | `bsim roots` | raw HebrewStrong.xml, verses, words, units | `artifacts/roots/{lemmas,pairs,books,leitworte}.parquet` + `roots.meta.json` (§16.38) |
| 11e¹⁰ | `bsim refrains` | verses, words, segment gaps | `artifacts/refrains/{refrains,occurrences}.parquet` + `refrains.meta.json` (§16.40) |
| 11e¹¹ | `bsim psalms` | verses, words, word senses | `artifacts/psalms/{psalms,verses}.parquet` + `psalms.meta.json` (§16.42) |
| 11e¹² | `bsim pentateuch` | verses, words | `artifacts/pentateuch/{verses,chapters}.parquet` + `pentateuch.meta.json` (§16.43) |
| 11e¹³ | `bsim dialogue` | syntax clauses (with addressees), verses, words | `artifacts/dialogue/{quotations,pairs,exchanges}.parquet` + `dialogue.meta.json` (§16.44) |
| 11e¹⁴ | `bsim forms` | verses, words, parallelism verses | `artifacts/forms/{sayings,pairs,lists,books}.parquet` + `forms.meta.json` (§16.45) |
| 11e¹⁵ | `bsim gematria` | verses (display tokens), words, HebrewStrong.xml | `artifacts/gematria/{forms,lemmas,verses}.parquet` + `gematria.meta.json` (§16.53) |
| 11e¹⁵' | `bsim gematria-links` | gematria lemmas and verses, roots, word senses, words (BEREL on the GPU) | `artifacts/gematria_links/{pairs,tests,equivalences,properties,verses}.parquet` + `gematria_links.meta.json` (§16.59) |
| 11e¹⁶ | `bsim ciphers` | verses (display tokens), words (`Np` names) | `artifacts/ciphers/{hits,chapters}.parquet` + `ciphers.meta.json` (§16.54) |
| 11e¹⁶'' | `bsim divine` | verses, words, diffs config | `artifacts/divine/{chapters,books,pairs,words}.parquet` + `divine.meta.json` (§16.65) |
| 11e¹⁶''' | `bsim etiologies` | verses, words | `artifacts/etiologies/namings.parquet` + `etiologies.meta.json` (§16.66) |
| 11e¹⁶'''' | `bsim brackets` | verses, words, phrases and lexical config, embeddings | `artifacts/brackets/brackets.parquet` + `brackets.meta.json` (§16.67) |
| 11e¹⁶''''' | `bsim retold` | verses, words, syntax clauses, dialogue quotations, phrases / diffs / lexical config | `artifacts/retold/{pairs,marks}.parquet` + `retold.meta.json` (§16.68) |
| 11e¹⁶'''''' | `bsim haftarot` | units, words, verse embeddings, `leyning/aliyot.json` | `artifacts/haftarot/{pairs,lists}.parquet` + `haftarot.meta.json` (§16.69) |
| 11e¹⁶''''''' | `bsim chronology` | verses, words | `artifacts/chronology/{events,kings,syncs,numbers}.parquet` + `chronology.meta.json` (§16.70) |
| 11e¹⁶'''''''' | `bsim frameworks` | verses, words, `chronology.kings` | `artifacts/frameworks/{episodes,slots,kings}.parquet` + `frameworks.meta.json` (§16.71) |
| 11e¹⁶''''''''' | `bsim binomials` | verses, words, `dating.early` / `late` | `artifacts/binomials/{types,occurrences}.parquet` + `binomials.meta.json` (§16.72) |
| 11e¹⁶'''''''''' | `bsim sums` | verses, words, `chronology.numbers`, sequences, ETCBC and Sefaria links | `artifacts/sums/{lists,items,parallels}.parquet` + `sums.meta.json` (§16.75) |
| 11e¹⁶ʹ | `bsim vocabulary` | verses, words, `dating.early` / `late` | `artifacts/vocabulary/{books,lemmas}.parquet` + `vocabulary.meta.json` (§16.76) |
| 11e¹⁶ʺ | `bsim reception` | verses, `raw/sefaria/links/*.csv` | `artifacts/reception/{citations,verses,chapters,books}.parquet` + `reception.meta.json` (§16.77) |
| 11e¹⁶ʺ′ | `bsim cocited` | verses, `raw/sefaria/links/*.csv`, links, splits, the final verse lists (`bsim fuse`) | `artifacts/cocited/{pairs,passages}.parquet` + `cocited.meta.json` (§16.94) |
| 11e¹⁶‴ | `bsim witnesses` | words, verses, sequences, chronology, `raw/samaritan/*.tf`, `raw/scrolls/*.tf` | `artifacts/witnesses/{verses,changes,books,scrolls,chronology}.parquet` + `witnesses.meta.json` (§16.78) |
| 11e¹⁷ | `bsim masorah` | verses (display tokens), words, ketiv pairs | `artifacts/masorah/{middles,totals,books}.parquet` + `masorah.meta.json` (§16.55) |
| 11e¹⁶' | `bsim els` | ketiv pairs, words, verses (the written letters, as `bsim masorah`; GPU) | `artifacts/els/{terms,draws}.parquet` + `els.meta.json` (§16.62) |
| 11f' | `bsim eval-etcbc` | ETCBC pairs, final verse top-k, sequences, phrases | `artifacts/eval/etcbc.{json,md}` (§16.34) |
| 12 | `bsim build-db` | processed (+ `links.parquet`) + final topk + phrases + sequences + diffs + parallelism + acrostics + wordplay + entities + seams + structure + map + network + stylometry | `artifacts/results.sqlite` |
| 13 | `bsim serve` | sqlite, final embeddings, final model | HTTP :8000 |
| — | `bsim fixture-serve` / `bsim openapi` | — (builds `bsim.fixture` in a temp dir) | HTTP :8778 for CI e2e / the OpenAPI schema for `npm run gen:api` |
| — | `bsim compare-builds OLD NEW [--json PATH] [--fail-on-diff]` | two results DBs | a Markdown report on stdout: tables, rows and `meta` that differ (§16.49; manual) |
| — | `bsim all [--from S] [--to S] [--skip S] [--force] [--rerun S] [--dry-run] [--adopt]` | `paths.pipeline_state` | skips each stage whose code, config keys and input files are unchanged (§16.35); runs 1–12 with config defaults (`bsim/pipeline.py`): download, build-corpus, build-links, build-golds, lexicon, syntax, lexical, lexical top-k (`pipeline.lexical_systems`, needed for hard negatives), train-simcse, train-sup, embed (every `encoders.systems`), top-k (+ `_csls`), units (`pipeline.unit_systems`), phrases, fuse (`--tune` grid, then the fused lists), evaluate (dev; test only if `metrics.json` has none), eval-openbible, sequences, diffs, typescenes, parallelism, acrostics, wordplay, sound, entities, places, genealogy, place-lists, place-arc, place-links, senses, dating, borrowing, seams, structure, map, network, stylometry, voices, segments, ketiv, citations, allusions, mirrors, meter, roots, refrains, psalms, pentateuch, dialogue, forms, gematria, gematria-links, ciphers, divine, etiologies, brackets, retold, haftarot, chronology, frameworks, binomials, sums, vocabulary, reception, witnesses, masorah, els, eval-etcbc, build-db |

Top-k Parquet schema (all systems, all unit types):
`unit_type, src_id, rank, tgt_id, score` (+ `lex_score, lex_rank, sem_score, sem_rank, phr_score, phr_rank` for `fused`; `phr_*` set for chapters only, §16.50).

A *system* is a named retrieval configuration (e.g. `bm25_lemma`, `berel_mean`, `bge_m3`, `berel_simcse`, `berel_sup`, `berel_sup_csls`, `fused`). Only the chosen `lexical`, `semantic` and `fused` systems go into the SQLite DB; all systems go into the eval report.

## 5. Tech stack

| Layer | Choice |
|---|---|
| Python | 3.11, managed by **uv** (`pyproject.toml`, `uv.lock`) |
| Data | pandas, pyarrow (Parquet), numpy, scipy.sparse, lxml |
| Lexical | custom sparse BM25 on scipy (fast all-pairs via sparse matmul); scikit-learn `TfidfVectorizer` for units |
| DL | PyTorch from the **cu126** wheel index (Pascal `sm_61` support), transformers, sentence-transformers |
| CLI / config | Typer, PyYAML (+ config hash stored with every artifact) |
| Storage | Parquet (pipeline), `.npy` (embeddings), SQLite (serving) |
| API | FastAPI + uvicorn, pydantic models |
| Frontend | React + TypeScript + Vite, TanStack Query, react-router |
| Quality | ruff (lint, and `ruff format --check` in CI), pytest; no type checker (pyright was tried at M121 and not kept) |

## 6. Runtime model of the viewer

- At startup the API opens `results.sqlite` read-only, memory-maps the final verse embedding matrix (~23k × 768 × 4 B ≈ 70 MB), and starts loading the final encoder (CPU or GPU) for free-text queries and the surface-form BM25 index on background threads (M109), so it answers at once; a search that needs one before it is ready gets a 503 "warming". torch is imported only by the encoder (M119), so the server starts in a few seconds.
- Precomputed queries (`/similar`) are a single indexed SQLite lookup; query-time filters (neighbours / chapter / book) are applied in SQL over the stored 50.
- `/compare` and `/search` compute on demand from the embedding matrix (milliseconds).
- In dev, Vite proxies `/api` to FastAPI. For "production" use, `web/dist` is served by FastAPI as static files — a single `bsim serve` process. The production build installs a service worker (M146): the viewer opens offline, with the answers already fetched.

## 7. Hardware constraints (GTX 1080 Ti)

- 11 GB VRAM, compute capability 6.1, no tensor cores, no bf16, slow fp16 → **all training and inference in fp32**.
- PyTorch **cu128+ wheels dropped Pascal**; pin the **cu126** index in `pyproject.toml` and assert `torch.cuda.get_device_capability() == (6, 1)` works at setup.
- BEREL 3.0 (~0.2B params, BERT-base) fine-tunes comfortably at max_len 128; larger effective batches come from **CachedMultipleNegativesRankingLoss** (gradient caching).
- BGE-M3 (568M) is used **for inference only** as a baseline.
- All-pairs verse similarity (23k × 23k) is computed in GPU chunks; never materialized fully.
