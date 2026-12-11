# bible-similarity

Find, for every **verse, chapter, parasha and Masoretic pericope** of the Hebrew Bible, the top-k most similar units. Four similarity modes are available:

- **lexical**: shared wording (BM25 / TF-IDF over OSHB lemmas, with repeated formulas down-weighted)
- **semantic**: shared meaning (BEREL 3.0 fine-tuned with SimCSE and Sefaria cross-links)
- **fused**: both combined (weighted reciprocal rank fusion)
- **structural**: shared grammatical shape (morphology n-grams; shown, not fused)
- **domains**: shared semantic fields (SDBH domains; shown, not fused)
- **clauses**: built the same way (BHSA clause types and phrase functions; shown, not fused)

On top of retrieval, the pipeline looks for patterns in the text: shared phrases, passages that run parallel verse by verse (in the same, mirrored or another order) and how they differ word by word and which changes are systematic, inclusio / chiasm / Leitworte, alphabetic acrostics, parallel verse halves and finer clauses from the te'amim, fixed word pairs of parallel lines, recurring action sequences, wordplay, alliteration and rhyme, people and places, semantic domains and a passage's themes, antithetic and synonymous parallelism, how a word's senses and uses differ across the canon, a Late Biblical Hebrew profile of every chapter, a corpus map, a network of echoes between passages, stylometry and style seams, stresses per line with a test of the falling lament line, root families: words of one root side by side and Leitworte counted by root, refrains: phrases that come back inside a passage, the psalms' genres counted from their form, with where the laments turn to praise, an unsupervised split of Genesis–Numbers tested against the source critics' Priestly source, who speaks to whom, and graded numerical sayings (three, and four) and lists found by the shape of their verses. A pattern search finds constructions of your own: words described by lemma, root, form and syntax, in order, within a verse. A notebook keeps verses and passages with your notes, in collections you name, exportable as Markdown or CSV.

Everything is precomputed into SQLite and browsed in a local FastAPI + React viewer: a layered reader that paints speakers, Leitworte, verse halves, wordplay, rare words and turns onto the text, shared-word highlighting, side-by-side comparison with word-level changes, free-text Hebrew search, a concordance, list pages for every analysis and an evaluation page.

Status: milestones M0–M28 and hardening rounds H1–H3 are done (see [docs/TASKS.md](docs/TASKS.md)). On the held-out test books, fused retrieval reaches nDCG@10 **0.136** at verse level (lexical 0.118, semantic 0.118), 0.157 for chapters and 0.068 for pericopes; see [docs/RESULTS.md](docs/RESULTS.md).

## Docs
- [Architecture](docs/ARCHITECTURE.md): system overview, pipeline stages, repo layout, stack
- [Design](docs/DESIGN.md): data sources, text processing, models, evaluation, DB/API/UI design, decision log
- [Pattern analyses](docs/design/ANALYSES.md): DESIGN's §16, one section per analysis
- [Tasks](docs/TASKS.md): open milestones and the latest series, with acceptance criteria; the finished ones in [TASKS_DONE.md](docs/TASKS_DONE.md)
- [Results](docs/RESULTS.md): evaluation metrics (dev, the single test run, ablations)

## Quickstart
Requirements: [uv](https://docs.astral.sh/uv/), an NVIDIA GPU with a driver for CUDA 12.6 (developed on a GTX 1080 Ti; training on CPU is impractically slow), Node 20+ for the viewer, internet access for the first run, and about 11 GB (Python environment 4.5 GB, Hugging Face models ~3 GB, `data/` + `models/` + `artifacts/` 2.8 GB) of free disk.

```bash
uv sync                      # installs PyTorch cu126 (needed for Pascal GPUs such as the GTX 1080 Ti)
uv run bsim all              # download → corpus → links → lexical → train → embed → top-k → eval → DB
(cd web && npm ci && npm run build)   # viewer → web/dist
uv run bsim serve            # API + viewer on http://localhost:8000
```

`bsim all` took 38 minutes on the GTX 1080 Ti from an empty clone, with BEREL 3.0 and BGE-M3 already in the Hugging Face cache (they are fetched on first use, about 3 GB). It runs these stages, each also available as its own command (`uv run bsim --help`):

`download` → `build-corpus` → `build-links` → `build-golds` → `lexicon` → `syntax` → `lexical` → `lexical-topk` → `train-simcse` → `train-sup` → `embed` → `topk` → `units` → `phrases` → `fuse` → `evaluate` → `eval-openbible` → `sequences` → `diffs` → `typescenes` → `parallelism` → `acrostics` → `wordplay` → `sound` → `entities` → `senses` → `dating` → `borrowing` → `seams` → `structure` → `map` → `network` → `stylometry` → `voices` → `segments` → `ketiv` → `citations` → `allusions` → `echoes` → `mirrors` → `meter` → `roots` → `refrains` → `psalms` → `pentateuch` → `dialogue` → `forms` → `eval-etcbc` → `build-db`

Later runs are incremental: a stage whose code, config keys and input files have not changed since it last ran is skipped, so after editing one analysis `uv run bsim all` reruns that stage, whatever reads its output, and the DB. `--dry-run` says what would run and why, `--rerun STAGE` and `--force` run regardless, and `--adopt` records existing artifacts as up to date (for a build made before this, so nothing is retrained). `--from`, `--to` and `--skip` still select a slice. The test split is evaluated only on the first run; later runs refresh dev metrics and keep the recorded test numbers (`bsim evaluate --split test --force` replaces them). To see what a change did to what the viewer serves, keep a copy of `artifacts/results.sqlite` and run `uv run bsim compare-builds OLD artifacts/results.sqlite` after the rebuild.

Your labels: mark pairs on Discoveries or in a passage's similar list as *real*, *not* or *unsure*; Parallels → Your labels shows how each mode separates them, and `uv run bsim eval-labels` scores the final systems on the dev-split ones. They are kept in `data/labels.sqlite`, apart from the rebuilt results DB.

Viewer development: run `uv run bsim serve` and, in `web/`, `npm run dev` (http://localhost:5173, proxies `/api`). `npm run lint` and `npm test` check the frontend; `npm run e2e` runs the Playwright smoke and accessibility tests against `bsim serve` (the real DB), and `npm run e2e:fixture` the same kind of checks against `bsim fixture-serve`, a tiny synthetic DB that needs no data or model (what CI runs). After changing an API response model, run `npm run gen:api` (in `web/`) to regenerate the API schema types; `tsc` then reports any hand-written type in `src/api/types.ts` that no longer matches.

## Licence

The code and the docs of this repository are under the [MIT licence](LICENSE). To cite the project, see [CITATION.cff](CITATION.cff).

The licence covers what is in the repository, and the repository holds no data: no text of the Bible beyond single verses quoted in tests, no downloaded source, no model and no result. `bsim download` fetches the sources below, each under its own terms, and what you build from them (the results DB, a fine-tuned encoder, a public copy of the viewer) carries those terms, not the MIT licence. Four of the sources allow non-commercial use only, and two are share-alike: [docs/DEPLOY.md](docs/DEPLOY.md), step 4, says what each asks of a copy you publish.

The family tree's review files (`curation/genealogy/`) name each person by the key STEPBible's TIPNR gives them (CC BY 4.0); the links and their proof verses are this project's.

## Data and their terms
- Hebrew text and morphology: [OSHB morphhb](https://github.com/openscriptures/morphhb) (WLC: public domain; morphology: CC BY 4.0)
- Display text: Sefaria, *Miqra according to the Masorah* (CC BY-SA)
- Parasha boundaries, cross-links and the rabbinic citations of each verse: [Sefaria-Export](https://github.com/Sefaria/Sefaria-Export) (the links: CC BY 4.0)
- Word senses and semantic domains: [UBS Dictionary of Biblical Hebrew](https://github.com/ubsicap/ubs-open-license) (© United Bible Societies, adapted from the Semantic Dictionary of Biblical Hebrew; CC BY-SA 4.0)
- Strong's parts of speech and name types: [OpenScriptures HebrewLexicon](https://github.com/openscriptures/HebrewLexicon) (CC BY 4.0)
- A second gold set, and places with their coordinates: OpenBible.info cross-references and Geocoding (CC BY)
- Which person or place each name is: STEPBible TIPNR (CC BY 4.0)
- The base map: Natural Earth (public domain)
- Haftarot: Hebcal leyning (BSD 2-Clause)
- The Masorah's reference figures: Ginsburg's Masorah, 1897 (public domain)
- Clauses, phrases and their functions: [ETCBC BHSA](https://github.com/ETCBC/bhsa) (Eep Talstra Centre for Bible and Computer; **CC BY-NC 4.0**)
- A third gold set, also extra training pairs of the encoder: the ETCBC parallels (**CC BY-NC 4.0**)
- Other witnesses: the Samaritan Pentateuch (DT-UCPH) and the Dead Sea Scrolls (ETCBC `dss`) (**CC BY-NC 4.0**)
- Models: [BEREL 3.0](https://huggingface.co/dicta-il/BEREL_3.0) (Apache-2.0), [BGE-M3](https://huggingface.co/BAAI/bge-m3) (MIT)

The viewer's footer credits the sources of what it shows, and says "For personal and research use": that is about the data a server shows, which the non-commercial sources limit, not about the code.
