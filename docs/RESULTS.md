# Results — bible-similarity

Metrics only: no verse text and no per-pair listings (those are in the local, gitignored `artifacts/eval/report.md`). Section numbers (§) refer to [DESIGN.md](DESIGN.md). The test tables are from the 2026-10-04 build (config hash `183fd8d2ec2c` for evaluation), the one test run; the dev tables were refreshed from the 2026-11-01 build (M115). A paragraph's numbers are from its own run, and later runs are added to it with their milestone.

## Setup

| item | value |
|---|---|
| verses / chapters / pericopes / parashiyot | 23,206 / 929 / 3,482 / 54 (MAM versification) |
| OSHB words / aligned to MAM display tokens | 305,517 / 99.96 % |
| gold (Sefaria book↔book links) | 6,018 undirected verse pairs + 818 unit-level links |
| book split train / dev / test (§8.2) | 20 / 6 / 13 books; 4,513 / 602 / 903 verse pairs (75 / 10 / 15 %) |
| dev queries (verse / chapter / pericope) | 884 / 154 / 348 |
| test queries (verse / chapter / pericope) | 1,345 / 232 / 686 |
| parasha | no dev/test gold (all of the Torah is train) |

Dev books: Joshua, Judges, Haggai, Zechariah, Ecclesiastes, Nehemiah. Test books: I Samuel, Ezekiel, Micah, Nahum, Zephaniah, Proverbs, Job, Song of Songs, Ruth, Lamentations, Esther, Daniel, Ezra.

Metrics: recall@{1,5,10,50}, MRR@10 and nDCG@10 with binary relevance, macro-averaged over queries with ≥ 1 gold link; verse predictions have the ±2 same-book neighbours removed; unit gold = ≥ 2 shared verse links or an overlapping unit-level link (§8.3).

## Final systems

| mode | verse | chapter / pericope / parasha |
|---|---|---|
| lexical | `bm25_lemma` (lemma + bigram BM25, formula weight 0.2) | `tfidf` (sublinear TF-IDF on lemma bags) |
| semantic | `berel_sup_csls` (BEREL 3.0 supervised fine-tune + CSLS) | `berel_sup_csls_bma` (best-match average) |
| fused | `fused` (weighted RRF, `w_lex = w_sem = 1`, k = 60) | `fused` (same weights) |

All choices were made on dev; the test split was evaluated once, at the end (M9).

## Test (single run, final systems)

Evaluated 2026-10-04T12:11:49Z.

### verse
| system | recall@1 | recall@5 | recall@10 | recall@50 | mrr@10 | ndcg@10 | queries |
|---|---|---|---|---|---|---|---|
| fused | 0.071 | 0.155 | 0.199 | 0.314 | 0.130 | 0.136 | 1345 |
| bm25_lemma | 0.065 | 0.131 | 0.167 | 0.281 | 0.114 | 0.118 | 1345 |
| berel_sup_csls | 0.064 | 0.133 | 0.166 | 0.266 | 0.115 | 0.118 | 1345 |

### chapter
| system | recall@1 | recall@5 | recall@10 | recall@50 | mrr@10 | ndcg@10 | queries |
|---|---|---|---|---|---|---|---|
| fused | 0.066 | 0.168 | 0.230 | 0.449 | 0.177 | 0.157 | 232 |
| tfidf | 0.077 | 0.153 | 0.204 | 0.416 | 0.179 | 0.153 | 232 |
| berel_sup_csls_bma | 0.063 | 0.156 | 0.228 | 0.410 | 0.171 | 0.152 | 232 |

### pericope
| system | recall@1 | recall@5 | recall@10 | recall@50 | mrr@10 | ndcg@10 | queries |
|---|---|---|---|---|---|---|---|
| fused | 0.023 | 0.067 | 0.106 | 0.215 | 0.072 | 0.068 | 686 |
| tfidf | 0.025 | 0.056 | 0.097 | 0.167 | 0.068 | 0.062 | 686 |
| berel_sup_csls_bma | 0.021 | 0.064 | 0.097 | 0.227 | 0.065 | 0.061 | 686 |

Fusion is the best system at every level on test: verse nDCG@10 0.136 vs 0.118 for either input, chapter 0.157, pericope 0.068.

## Dev (all systems)

Refreshed 2026-11-01 (M115) to the current build: the encoder retrained on OpenBible's and ETCBC's pairs (M64, then M115's fuller OpenBible), chapters fused with the phrase list (D86). The aggregation and fusion-weight choices were made on the M9 numbers and still hold. The test tables above and the training table below are as they were.

### verse
| system | recall@1 | recall@5 | recall@10 | recall@50 | mrr@10 | ndcg@10 | queries |
|---|---|---|---|---|---|---|---|
| fused | 0.103 | 0.213 | 0.275 | 0.407 | 0.189 | 0.193 | 884 |
| bm25_lemma | 0.102 | 0.194 | 0.237 | 0.356 | 0.178 | 0.176 | 884 |
| berel_sup_csls | 0.072 | 0.174 | 0.213 | 0.354 | 0.149 | 0.150 | 884 |
| berel_sup | 0.079 | 0.167 | 0.210 | 0.345 | 0.146 | 0.149 | 884 |
| bm25_surface | 0.081 | 0.162 | 0.203 | 0.297 | 0.143 | 0.144 | 884 |
| bge_m3_csls | 0.080 | 0.149 | 0.183 | 0.259 | 0.135 | 0.135 | 884 |
| berel_simcse_csls | 0.066 | 0.154 | 0.190 | 0.304 | 0.130 | 0.132 | 884 |
| berel_mean_csls | 0.069 | 0.134 | 0.172 | 0.275 | 0.124 | 0.124 | 884 |
| berel_simcse | 0.060 | 0.140 | 0.181 | 0.302 | 0.121 | 0.123 | 884 |
| bge_m3 | 0.071 | 0.140 | 0.167 | 0.228 | 0.124 | 0.123 | 884 |
| berel_mean | 0.060 | 0.121 | 0.161 | 0.253 | 0.111 | 0.113 | 884 |

### chapter
| system | recall@1 | recall@5 | recall@10 | recall@50 | mrr@10 | ndcg@10 | queries |
|---|---|---|---|---|---|---|---|
| fused | 0.068 | 0.199 | 0.280 | 0.446 | 0.234 | 0.196 | 154 |
| tfidf | 0.091 | 0.189 | 0.243 | 0.427 | 0.232 | 0.192 | 154 |
| phrases | 0.082 | 0.199 | 0.238 | 0.333 | 0.242 | 0.188 | 154 |
| berel_sup_csls_bma | 0.057 | 0.172 | 0.208 | 0.391 | 0.181 | 0.156 | 154 |
| bge_m3_csls_bma | 0.064 | 0.144 | 0.195 | 0.355 | 0.178 | 0.148 | 154 |
| berel_sup_csls_mean | 0.057 | 0.139 | 0.203 | 0.342 | 0.167 | 0.144 | 154 |
| berel_sup_bma | 0.053 | 0.151 | 0.204 | 0.382 | 0.166 | 0.143 | 154 |
| berel_sup_mean | 0.055 | 0.116 | 0.176 | 0.319 | 0.151 | 0.129 | 154 |
| bge_m3_csls_mean | 0.058 | 0.110 | 0.151 | 0.307 | 0.160 | 0.120 | 154 |
| berel_mean_bma | 0.033 | 0.121 | 0.159 | 0.305 | 0.134 | 0.115 | 154 |
| berel_mean_mean | 0.054 | 0.103 | 0.155 | 0.295 | 0.144 | 0.115 | 154 |

### pericope
| system | recall@1 | recall@5 | recall@10 | recall@50 | mrr@10 | ndcg@10 | queries |
|---|---|---|---|---|---|---|---|
| fused | 0.049 | 0.109 | 0.177 | 0.322 | 0.129 | 0.118 | 348 |
| tfidf | 0.051 | 0.112 | 0.146 | 0.293 | 0.134 | 0.112 | 348 |
| berel_sup_csls_bma | 0.047 | 0.101 | 0.151 | 0.309 | 0.122 | 0.104 | 348 |
| berel_sup_mean | 0.043 | 0.093 | 0.148 | 0.314 | 0.111 | 0.098 | 348 |
| berel_sup_csls_mean | 0.044 | 0.093 | 0.138 | 0.289 | 0.112 | 0.097 | 348 |
| berel_sup_bma | 0.034 | 0.087 | 0.121 | 0.302 | 0.102 | 0.086 | 348 |
| bge_m3_csls_bma | 0.036 | 0.074 | 0.113 | 0.218 | 0.091 | 0.078 | 348 |
| bge_m3_csls_mean | 0.036 | 0.071 | 0.100 | 0.237 | 0.092 | 0.073 | 348 |
| berel_mean_mean | 0.028 | 0.061 | 0.102 | 0.246 | 0.080 | 0.068 | 348 |
| berel_mean_bma | 0.027 | 0.056 | 0.081 | 0.206 | 0.069 | 0.057 | 348 |


### Unit aggregation: BMA vs mean (dev)

**chapter**
| system | ndcg@10 bma | ndcg@10 mean | recall@10 bma | recall@10 mean | recall@50 bma | recall@50 mean |
|---|---|---|---|---|---|---|
| berel_mean | 0.115 | 0.115 | 0.159 | 0.155 | 0.305 | 0.295 |
| berel_sup | 0.143 | 0.129 | 0.204 | 0.176 | 0.382 | 0.319 |
| berel_sup_csls | 0.156 | 0.144 | 0.208 | 0.203 | 0.391 | 0.342 |
| bge_m3_csls | 0.148 | 0.120 | 0.195 | 0.151 | 0.355 | 0.307 |

**pericope**
| system | ndcg@10 bma | ndcg@10 mean | recall@10 bma | recall@10 mean | recall@50 bma | recall@50 mean |
|---|---|---|---|---|---|---|
| berel_mean | 0.057 | 0.068 | 0.081 | 0.102 | 0.206 | 0.246 |
| berel_sup | 0.086 | 0.098 | 0.121 | 0.148 | 0.302 | 0.314 |
| berel_sup_csls | 0.104 | 0.097 | 0.151 | 0.138 | 0.309 | 0.289 |
| bge_m3_csls | 0.078 | 0.073 | 0.113 | 0.100 | 0.218 | 0.237 |

With CSLS, best-match average beats mean pooling at both levels → `unit_aggregation: bma`.

### Fusion weight (dev nDCG@10, `w_sem = 1`)

| unit type | lexical | semantic | w_lex 0.25 | 0.5 | 0.75 | **1.0** | 1.5 | 2.0 |
|---|---|---|---|---|---|---|---|---|
| verse | 0.176 | 0.150 | 0.178 | 0.188 | 0.190 | **0.193** | 0.190 | 0.193 |
| chapter | 0.192 | 0.156 | 0.199 | 0.196 | 0.199 | 0.196 | 0.194 | 0.195 |
| pericope | 0.112 | 0.104 | 0.119 | 0.120 | 0.120 | 0.118 | 0.119 | 0.120 |

One weight for all unit types, chosen on verse dev. At chapter level fusion did not beat TF-IDF on dev until the phrase list joined it (D86; it did on test).

## Training (dev, verse level)

| run | recall@10 | nDCG@10 |
|---|---|---|
| raw BEREL, mean pooling (`berel_mean`) | 0.161 | 0.113 |
| SimCSE epoch 1 / **2** / 3 | 0.176 / **0.181** / 0.179 | — / 0.123 / — |
| supervised, SimCSE init + hard negatives | 0.208 | 0.141 |
| supervised, SimCSE init, no hard negatives | 0.205 | 0.140 |
| **supervised, raw BEREL init + hard negatives** (`berel_sup`) | **0.210** | **0.144** |
| `berel_sup` + CSLS (`berel_sup_csls`) | 0.226 | 0.150 |

CSLS helps every encoder (nDCG@10: `berel_mean` 0.113 → 0.124, `bge_m3` 0.123 → 0.135, `berel_simcse` 0.123 → 0.132, `berel_sup` 0.144 → 0.150). No dense system alone beats `bm25_lemma` (0.176) on dev; fusion does (0.189 then; 0.193 in the current build, above). Supervised training peaks at 3.8 GB VRAM on the GTX 1080 Ti (fp32).

## Serving

| item | value |
|---|---|
| `results.sqlite` | 241 MB, 4,144,976 matches (3 modes × 4 unit types × top-50), built in ~40–50 s |
| `/similar` (SQLite, k = 50, neighbours excluded) | median 0.53 ms, max 2.3 ms |
| `/search` on CPU, median (max) of 20 queries | lexical 7.7 (14.8) ms, semantic 57 (87) ms, fused 72 (82) ms |
| `/lemmas` (jump box) | ~1 ms; the first call reads the 9,204-lemma list (~0.12 s) |
| `bsim serve` startup | serving after ~12–14 s, query encoder ready after ~32 s |
| spot checks | Ps 14:1 → Ps 53:2 and Ex 20:2 → Deut 5:6 at rank 1 in every mode; II Sam 22 ↔ Ps 18 compare pairs all 51 verses (BMA 0.90) |

## Reproduction

`git clone` → `uv sync` → `uv run bsim all` in an empty clone (2026-10-04, GTX 1080 Ti, Windows 11; BEREL 3.0 and BGE-M3 already in the Hugging Face cache): **38 min 28 s**, exit 0.

| stage | time | stage | time |
|---|---|---|---|
| download | 1:47 | embed | 2:32 |
| build-corpus | 1:34 | topk | 0:15 |
| build-links | 0:25 | units | 0:16 |
| lexical | 0:14 | fuse | 0:31 |
| lexical-topk | 0:14 | evaluate | 0:26 |
| train-simcse | 10:08 | build-db | 0:40 |
| train-sup | 19:28 | | |

Incremental runs (§16.35, 2026-10-10): with download … evaluate adopted, the 26 analysis stages and build-db ran in 17 min (a first run stopped in `senses` on a console encoding error; the rerun skipped the ten stages already done and went on from there); a second `bsim all` with nothing changed took 2.3 s; `--rerun mirrors` ran mirrors (27 s) and build-db (3:09; `mirrors.meta.json` carries a build time, so build-db follows) and skipped the other 38 stages: 3 min 42 s, against 38 min for the whole pipeline.

Every dev and test metric above (all systems, all unit types) came out identical to three decimals, and `results.sqlite` again held 4,144,976 matches (`/similar` median 0.58 ms). `data/` + `models/` + `artifacts/` take 2.8 GB. `bsim serve` on the clone (after `npm ci && npm run build` in `web/`) served the viewer and answered Ps 14:1 → Ps 53:2 at rank 1 in all three modes and the search "בראשית ברא אלהים" → Genesis 1:1 first in every mode.

## Later experiments (dev only)

The test split was run once, at M9; these systems are compared on dev only, each with the fused list of its day (0.189 before M64 and M115; 0.193 now).

| system | R@1 | R@5 | R@10 | R@50 | MRR@10 | nDCG@10 |
|---|---|---|---|---|---|---|
| fused (final) | 0.098 | 0.213 | 0.274 | 0.400 | 0.184 | 0.189 |
| fused_rerank (cross-encoder, w_ce 0.25) | 0.103 | 0.217 | 0.274 | 0.400 | 0.188 | 0.194 |
| cross-encoder alone (epoch 1) | 0.076 | 0.142 | 0.195 | 0.400 | 0.134 | 0.135 |
| bm25_morph (structural mode) | 0.044 | 0.074 | 0.092 | 0.132 | 0.069 | 0.068 |
| 3-way RRF lex + sem + morph (w_morph 0.1) | | | | | | 0.192 |
| bm25_domain (SDBH semantic domains) | | | | | | 0.075 |
| bm25_lemma_domain (lemmas + domains, β 0.75) | | | | | | 0.180 |
| RRF bm25_lemma_domain + semantic | | | | | | 0.190 |
| bm25_syntax (BHSA clause shapes) | | | | | | 0.027 |
| bm25_morph_syntax (word shapes + clause shapes) | | | | | | 0.072 |

Paired bootstrap (884 dev queries) of fused_rerank − fused nDCG@10: +0.0042, 95 % CI [−0.0007, +0.0092]; the blend weight was chosen on the same queries. Not adopted (DESIGN §16.3, D31). The structural mode is shown in the viewer as its own mode, not fused (§16.5, D32). Semantic domains (§16.22, D56): `bm25_lemma_domain` beats `bm25_lemma` (+0.0045, CI [+0.0003, +0.0087]), but in place of the lexical list in the fusion the cross-fitted gain is −0.0021, CI [−0.0075, +0.0030]: not adopted.

The judged dev pool (§16.83, D139, M149): Claude (Sonnet 5.5, Message Batches) judged the top 5 of the lexical, semantic, fused and reranked lists for each of the 884 dev queries, 9,239 pairs Sefaria does not link, for $18.60. Calibration fixed before the run, all 602 fair dev Sefaria links against 602 random dev pairs: AUC 0.966 (holds); 358 of the links called real (recall 0.595), 4 of the random pairs. The pool: 4,095 real, 3,935 not, 1,208 unsure (unjudged). Scored as condensed lists (unjudged targets dropped), with the Sefaria pairs relevant too:

| system | Sefaria nDCG@10 | Sefaria P@5 | pool nDCG@10 | pool P@5 | judged of top 10 |
|---|---|---|---|---|---|
| lexical | 0.176 | 0.052 | 0.671 | 0.576 | 0.54 |
| semantic | 0.150 | 0.047 | 0.673 | 0.607 | 0.53 |
| fused | 0.193 | 0.057 | 0.764 | 0.668 | 0.74 |
| fused_rerank | 0.194 | 0.057 | 0.766 | 0.671 | 0.67 |
| bge_m3_csls (not pooled) | 0.135 | 0.038 | 0.497 | 0.493 | 0.22 |
| berel_mean_csls (not pooled) | 0.124 | 0.036 | 0.591 | 0.580 | 0.31 |
| bm25_surface (not pooled) | 0.144 | 0.043 | 0.567 | 0.556 | 0.30 |

About two thirds of the fused list's top 5 are connections Claude calls real, where Sefaria records one in eighteen. Fusion's lead holds on the pool: lexical −0.093 [−0.105, −0.082] and semantic −0.091 [−0.103, −0.080] against fused (paired bootstrap over the 884 queries). The cross-encoder is level, +0.002 [−0.006, +0.010], as on Sefaria. A pair only the lexical list pooled is real 27 % of the time, one only the semantic list pooled 33 %, one all four pooled 92 %. Real pairs by kind: shared formula 1,084, thematic 874, allusion 825, shared phrase 682, parallel account 590, quotation 40. The lists not pooled are judged on 22–31 % of their top 10, so their pool scores are rougher. One model judged, with the references in view.

Training on Claude's verdicts (§16.84, D140, M150): the `llm` variant adds 1,810 rows from 10,500 judged queue pairs (real with p ≥ 0.7 positive, not with p ≤ 0.3 hard negatives) to `m115`'s sources. Gains over `berel_sup`, dev nDCG@10, paired over queries:

| list | Sefaria | OpenBible | ETCBC | judged pool |
|---|---|---|---|---|
| semantic | +0.0062 [+0.0003, +0.0124] | +0.0012 [−0.0011, +0.0034] | +0.0025 [−0.0135, +0.0191] | +0.0053 [−0.0003, +0.0110] |
| fused | +0.0010 [−0.0042, +0.0064] | +0.0006 [−0.0013, +0.0025] | −0.0034 [−0.0144, +0.0076] | +0.0064 [+0.0018, +0.0111] |

Not adopted: the fused OpenBible gain's CI reaches 0 and the gain is below the noise bar (`m115_seed14`, 0.0007). The judged pool gains, but no rule reads it, and the same judge wrote the training verdicts.

The reranker taught by Claude (§16.85, D141, M151): the cross-encoder trained with Claude's `p_real` as the target of 5,000 judged negatives (and the judged queue pairs as rows), beside the model in use. The `fused_rerank` list in use was built on 2026-10-04 over an older fused list, so the model in use was also run over today's (the control). Dev nDCG@10, each at its grid's best `w_ce`:

| list | `w_ce` | Sefaria | OpenBible | ETCBC | judged pool | judged of top 10 |
|---|---|---|---|---|---|---|
| fused | | 0.193 | 0.132 | 0.824 | 0.764 | 0.74 |
| `fused_rerank` (in use, 2026-10-04) | 0.25 | 0.194 | 0.126 | 0.843 | 0.766 | 0.67 |
| control (model in use, today's fused) | 0.25 | 0.201 | 0.134 | 0.839 | 0.768 | 0.73 |
| soft targets (`fused_rerank_llm`) | 1.0 | 0.204 | 0.133 | 0.831 | 0.784 | 0.61 |

Against the control, paired: Sefaria +0.0029 [−0.0035, +0.0095], OpenBible −0.0016 [−0.0050, +0.0018], ETCBC −0.0072 [−0.0232, +0.0080], the judged pool +0.0163 [+0.0106, +0.0222]. Not adopted: the lead over the list in use (Sefaria +0.0079 [+0.0002, +0.0161]) is the newer fused list's, and only the judge's own pool gains, on 61 % of its top 10 (the pool was drawn from the other lists). `fused_rerank` was then rebuilt over today's fused list with the model in use (2026-11-05, `bsim rerank --tune`; the grid's best is still 0.25, and the list is the control's, row for row): against fused, Sefaria +0.0077 [+0.0026, +0.0130], OpenBible +0.0021 [−0.0001, +0.0043], ETCBC +0.0146 [+0.0044, +0.0271], the weight chosen on the same queries as before. The October list is kept as `fused_rerank.before-2026-11-05.parquet`.

Hard negatives from the model's own mistakes (§16.80, D133, M143): `self` draws each training row's negative from the model in use's semantic list instead of BM25's, and `self_ce` also draws again where the cross-encoder scores the negative above 0.5 (2,205 rows). Both keep `m115`'s 74,716 rows and its recipe (2026-11-11; 2 h 21 min and 2 h 17 min on the GPU; best steps 830 and 800, dev recall@10 0.219 each). Gains over `berel_sup`, dev nDCG@10, paired over queries:

| variant | list | Sefaria | OpenBible | ETCBC | judged pool |
|---|---|---|---|---|---|
| `self` | semantic | +0.0050 [−0.0012, +0.0113] | +0.0030 [+0.0004, +0.0055] | +0.0152 [+0.0012, +0.0297] | +0.0042 [−0.0011, +0.0097] |
| `self` | fused | +0.0019 [−0.0033, +0.0074] | +0.0009 [−0.0012, +0.0029] | +0.0098 [−0.0005, +0.0216] | +0.0031 [−0.0016, +0.0081] |
| `self_ce` | semantic | +0.0049 [−0.0012, +0.0111] | +0.0030 [+0.0004, +0.0055] | +0.0103 [−0.0035, +0.0248] | +0.0017 [−0.0040, +0.0075] |
| `self_ce` | fused | +0.0003 [−0.0049, +0.0054] | +0.0007 [−0.0014, +0.0027] | +0.0092 [+0.0013, +0.0191] | +0.0040 [−0.0009, +0.0091] |

Neither adopted: for both, the fused OpenBible gain's CI reaches 0, and the gain (+0.0009, +0.0007) is at the noise bar (`m115_seed14`, 0.0007). Nothing is lost on any list. The semantic list gains on OpenBible with both (CI above 0) and on ETCBC with `self`, but fusion takes most of that back. The cross-encoder's screen, which redrew 3 % of the rows, changes the result by no more than the noise; the fused ETCBC gain with `self_ce` is the one CI above 0, on 24 queries that move.

The narrative main line (§16.91, D153, M164): of the narrator's 27,167 independent clauses, 14,625 are on the wayyiqtol chain; 1,250 pauses of background inside the chain in the narrative books. Scene-setting at paragraph openings, fixed before the run, is not borne out: −0.9 points against +2.9 with the clauses shuffled within paragraphs (p 1.0). Claude's reading of 50 pauses drawn from the list, for $0.22: 28 right, 21 wrong, 1 unsure, precision 0.57 [0.43, 0.70]; the wrong ones lists without a story, speech BHSA does not mark, and the closing formulas of laws.

Forms of prophetic speech (§16.92, D154, M165): by rule over their words, 801 messenger formulas, 38 woe sayings, 70 oracles against the nations, 62 covenant lawsuits and 12 call narratives. The 16 passages the commentaries name, fixed before the run, are all found (the nations in Isa 13–23 cover 0.59, Amos 1–2 0.52). Claude's reading of 50 findings of the four judged forms, for $0.24: 26 right, 23 wrong, 1 unsure, precision 0.53 [0.39, 0.66]; woe 9 of 11, nations 13 of 23, call 1 of 1, lawsuit 3 of 14 (any mountain counts as a witness, any call to hear, prayers among them).

The law codes side by side (§16.93, D155, M166): 257 laws in five codes (107 casuistic, 109 apodictic, 41 other; the Covenant Code mostly casuistic, 21 of 32, the Holiness Code mostly apodictic, 32 of 45). 344 law pairs matched across the codes on the fused list. Of the 21 pairs of passages the commentaries set side by side, fixed before the run, 18 are found, by the aligned verses themselves also 18; not found the sabbatical year in Leviticus and Deuteronomy, and Deut 14:21's kid against both Exodus verses. Aligned word by word, 11 % of the positions keep their lemma on average.

The accents by name (§16.96, D170, M181), the claim and the tradition's counts fixed in advance: 265,421 accents are read on the 23,206 verses, 48 accents in the two systems. The counts hold 5 of 5 on MAM's text: 7 shalshelets in the prose books and 39 in the poetic ones, 16 qarne para with their 16 galgals, 14 merkha kefula, verse for verse where the source lists them. 9 accents are rare (at most 50 in their system), 197 words. The verses are chanted to 13,431 different sequences. A verse's first 10 neighbours by chant stand among its first 50 neighbours by clause shape in 2.0 % of 229,870 pairs, against 0.4 % for verses of the same length drawn at random (p 0.001, 1,000 draws). As retrieval the chant list is not a system: dev nDCG@10 0.006 (`bm25_syntax` 0.027, `bm25_morph` 0.068).

Full and defective spelling (§16.95, D169, M180), the claim and the known answers fixed in advance: 2,169 forms (a lemma with its morphology) are written with and without a vowel letter, 52,266 occurrences, 39.3 % of them full. The late books write 52.9 % of them full and Genesis–Kings 32.5 %: 20.4 points apart, against 8.9 with the book groups shuffled inside each form (p 0.001, 1,000 shuffles); without David and Jerusalem 19.1 against 10.6. All 5 known answers hold: דוד in Samuel–Kings (3 full of 672) and the Psalms, דויד in Chronicles (261 of 261), Ezra and Nehemiah, and ירושלים with its yod the 5 times the Masorah counts. In parallel verses Chronicles has the fuller spelling in 262 of the 297 words it writes otherwise than Samuel–Kings (p 4e-44). As a late-language feature (`plene_share`, by M163's rule): held-out AUC 0.948 → 0.970, without the lexemes 0.895 → 0.952, Chronicles later in 24 of 24 parallels as before; adopted. After it the echoes direct 578 of 2,684 chapter pairs (491 by language, 65 of them against the canon), and their spelling check, 25 of 25, is no longer independent of the profile.

Verses cited together (§16.94, D168, M179), the claim and the known pairs fixed in advance: 71,101 citations in 29,964 passages of the Mishnah, the Tosefta, the two Talmuds and thirteen midrashim (Sefaria's links, CC BY 4.0); the 11,285 passages that cite two to six verses give 27,873 pairs, 3,026 of them cited together more than once. In 18.95 % of the pairs one verse has the other in its fused top 50, against 0.71 % with the verses shuffled over the citations and 1.46 % shuffled inside each book (p 0.005 each, 200 shuffles): the rabbis cite together what is alike. The seven pairs the tradition reads together (במועדו in Pesachim 66a, קיחה קיחה in Kiddushin 2a and five from the Mishnah) are all found, and none of them is on the fused list; 1,821 pairs cited together twice or more are not on it either (the leads). As a gold on dev, reported only (nDCG@10 lexical / semantic / fused): cited together once or more 0.029 / 0.030 / 0.035 (3,700 pairs, 1,757 verses), twice or more 0.063 / 0.078 / 0.092 (276 pairs, 216 verses), against 0.176 / 0.150 / 0.193 on Sefaria's links; Sefaria holds 1.5 % and 5.1 % of its pairs.

The short ending of names built on God's name as a late-language feature (§16.24, §16.90, D152, M163): the late-language profile with `yah_short` (the share of ‑יה among the endings of such names, by chapter) against without, by the rule fixed before measuring (no worse on any check): held-out AUC 0.948 → 0.889, without the lexemes 0.895 → 0.852, Chronicles later in 24 → 22 of 24 synoptic parallels. Not adopted: 2 Chronicles, trained as late, keeps the long spellings of Kings (15 % short), and the claim itself is not borne out for the same names (late 64 % short, early 26 %, p 0.053 against the within-name shuffle).

Detector precision by Claude's reading (§16.86, D142, M152): 50 findings drawn from each detector's 200 strongest (its own order), judged with the detector's definition, the claim and the pointed verses, for $1.53. Calibration fixed before the run: the owner's place sample 45 / 50 right (owner 49 / 50; 85 % needed), the known answers 127 / 138 (80 % needed): holds. Precision right / (right + wrong), unsure left out:

| detector | right | wrong | unsure | precision | 95 % CI | known right |
|---|---|---|---|---|---|---|
| wordplay | 39 | 6 | 5 | 0.87 | [0.74, 0.94] | |
| allusions | 42 | 8 | 0 | 0.84 | [0.72, 0.92] | 61 / 67 |
| lists | 40 | 8 | 2 | 0.83 | [0.70, 0.91] | 11 / 11 |
| retold speech | 39 | 10 | 1 | 0.80 | [0.66, 0.89] | 4 / 4 |
| fixed word pairs | 39 | 10 | 1 | 0.80 | [0.66, 0.89] | |
| naming etiologies | 29 | 18 | 3 | 0.62 | [0.47, 0.74] | 15 / 16 |
| chiasm within a verse | 25 | 24 | 1 | 0.51 | [0.38, 0.64] | |
| refrains | 20 | 27 | 3 | 0.43 | [0.30, 0.57] | 7 / 7 |
| seams | 16 | 31 | 3 | 0.34 | [0.22, 0.48] | |
| type scenes (not parallel texts) | 14 | 35 | 1 | 0.29 | [0.18, 0.42] | |
| numerical sayings | 12 | 38 | 0 | 0.24 | [0.14, 0.37] | 23 / 27 |
| acrostics | 4 | 46 | 0 | 0.08 | [0.03, 0.19] | |
| resumptive repetition | 3 | 46 | 1 | 0.06 | [0.02, 0.17] | 3 / 3 |
| ciphers | 1 | 49 | 0 | 0.02 | [0.00, 0.11] | 3 / 3 |

The population is each detector's 200 strongest, not what it calls significant: resumptive repetition has no finding at q ≤ 0.05, acrostics 13, type scenes 6 beyond the parallel texts, and the ciphers are chance hits checked against three known ones, so their low shares say that most of what lies past the significant few is noise, as their own tests said. The detectors whose findings are read as found (wordplay, allusions, lists, retold speech, fixed pairs) are right four times in five; etiologies, refrains and the numerical sayings mix real cases with formula matches. The wrong findings are listed by key in `artifacts/eval/llm_audit.md`, material for known-miss milestones. One model judged, with the references in view.

Detector precision on what the pages list (§16.86, D147, M158): M152 judged each detector's 200 strongest, but most pages list everything by default, and the three that filter (acrostics and type scenes at q ≤ 0.05, allusions new pairs only) list few. So 50 findings were drawn uniformly from each page's default list (all of it when shorter), and from what a page marks as strong, with the same prompt, definitions and calibration, for $1.37. Calibration: the owner's place sample 46 / 50 right, the known answers 87 / 91: holds.

| detector | page lists | judged | right | wrong | unsure | precision, 95 % CI | M152's strongest |
|---|---|---|---|---|---|---|---|
| naming etiologies | 111 | 50 | 26 | 18 | 6 | 0.59 [0.44, 0.72] | 0.62 |
| resumptive repetition | 3404 | 50 | 0 | 49 | 1 | 0.00 [0.00, 0.07] | 0.06 |
| retold speech | 1480 | 50 | 27 | 23 | 0 | 0.54 [0.40, 0.67] | 0.80 |
| fixed word pairs | 128 | 50 | 38 | 11 | 1 | 0.78 [0.64, 0.87] | 0.80 |
| type scenes (not parallel texts) | 6 | 6 | 2 | 4 | 0 | 0.33 [0.10, 0.70] | 0.29 |
| acrostics | 13 | 13 | 10 | 3 | 0 | 0.77 [0.50, 0.92] | 0.08 |
| wordplay | 400 | 50 | 27 | 15 | 8 | 0.64 [0.49, 0.77] | 0.87 |
| allusions | 9 | 9 | 4 | 4 | 1 | 0.50 [0.21, 0.79] | 0.84 |
| refrains | 551 | 50 | 13 | 32 | 5 | 0.29 [0.18, 0.43] | 0.43 |
| numerical sayings | 91 | 50 | 13 | 37 | 0 | 0.26 [0.16, 0.40] | 0.24 |
| lists | 82 | 50 | 41 | 9 | 0 | 0.82 [0.69, 0.90] | 0.83 |
| chiasm within a verse | 94 | 50 | 25 | 25 | 0 | 0.50 [0.37, 0.63] | 0.51 |
| ciphers | 175 | 50 | 1 | 49 | 0 | 0.02 [0.00, 0.10] | 0.02 |
| seams | 241 | 50 | 14 | 33 | 3 | 0.30 [0.19, 0.44] | 0.34 |

Marked as strong: the 8 etiologies at q ≤ 0.05, 7 right and 1 unsure; the 302 resumptive repetitions at p ≤ 0.05, 2 right of 50 (0.04 [0.01, 0.14]), no better than the rest. Where a page filters, the filter works: the 13 acrostics at q ≤ 0.05 are right three times in four against 0.08 for the 200 strongest. Where a page lists everything, its full list is weaker than its top: retold speech 0.54 against 0.80, wordplay 0.64 against 0.87, refrains 0.29 against 0.43; the allusions a reader sees by default, the 9 not yet known as parallels, are right half the time, where M152's sample was mostly known ones. Resumptive repetition and the ciphers are noise as listed, marked or not. The wrong findings are in `artifacts/eval/llm_audit_pages_m158.md` (the run kept in `artifacts/llm_audit_pages_m158/`), the material for M159.

After the fixes (§16.86, D148, M159): the rules chosen from these wrong findings, then a fresh draw from what each page lists now (seed 202), for $1.22. Calibration: the owner's place sample 47 / 50 right, the known answers 87 / 91: holds.

| detector | page lists | judged | right | wrong | unsure | precision, 95 % CI | M158 |
|---|---|---|---|---|---|---|---|
| naming etiologies | 65 (was 111) | 50 | 41 | 7 | 2 | 0.85 [0.73, 0.93] | 0.59 |
| resumptive repetition | 3 named (was all 3404) | 3 | 3 | 0 | 0 | 1.00 [0.44, 1.00] | 0.00 |
| retold speech | 1480 | 50 | 30 | 19 | 1 | 0.61 [0.47, 0.74] | 0.54 |
| fixed word pairs | 128 | 50 | 41 | 8 | 1 | 0.84 [0.71, 0.92] | 0.78 |
| type scenes (not parallel texts) | 5 (was 6) | 5 | 2 | 3 | 0 | 0.40 [0.12, 0.77] | 0.33 |
| acrostics | 13 | 13 | 11 | 2 | 0 | 0.85 [0.58, 0.96] | 0.77 |
| wordplay | 400 | 50 | 18 | 21 | 11 | 0.46 [0.32, 0.61] | 0.64 |
| allusions | 9 | 9 | 4 | 4 | 1 | 0.50 [0.21, 0.79] | 0.50 |
| refrains | 440 (was 551) | 50 | 17 | 30 | 3 | 0.36 [0.24, 0.51] | 0.29 |
| numerical sayings | 70 (was 91) | 50 | 15 | 35 | 0 | 0.30 [0.19, 0.44] | 0.26 |
| lists | 82 | 50 | 38 | 12 | 0 | 0.76 [0.63, 0.86] | 0.82 |
| chiasm within a verse | 94 | 50 | 30 | 20 | 0 | 0.60 [0.46, 0.72] | 0.50 |
| ciphers | 3 named (was all 175) | 3 | 3 | 0 | 0 | 1.00 [0.44, 1.00] | 0.02 |
| seams | 159 (was 241) | 49 | 30 | 17 | 2 | 0.64 [0.49, 0.76] | 0.30 |

The six detectors left as they were measure the noise of two draws: wordplay 0.64 → 0.46, mirrors 0.50 → 0.60, retold 0.54 → 0.61, lists 0.82 → 0.76, binomials 0.78 → 0.84, up to 0.18 apart. Against that, etiologies explained in their verse (0.59 → 0.85) and seams moved to a paragraph's start (0.30 → 0.64) are clear gains; refrains (0.29 → 0.36) and sayings (0.26 → 0.30) are within the noise, though the lists are shorter by what Claude had called wrong, and the sayings' 0.47 on the findings judged before did not hold on a fresh draw (what remains wrong is mostly steps other than one … two in counts of things). Resumptive repetition after its formulas are left out is still noise (the 132 marked strong: 4 right of 49, 0.08 [0.03, 0.19]), so its page and the ciphers' list their known answers by default. Every detector's known answers are found as before (etiologies 16 / 16, refrains 8 / 9, sayings 18 / 19, acrostics 13 / 14, brackets 3 / 3). The wrong findings are in `artifacts/eval/llm_audit_pages.md`; each page and Findings show this run (personal server only).

Speakers by Claude's reading (§16.87, D143, M153): 454 quotations, 100 of each rule source (formula 20 and framed 34, all there are), for $0.87. Where Claude named a speaker in the passage: explicit 94 named, the rule agrees 83 (88 %); formula 18, 17; carried 89, 55 (62 %); enclosing 73, 46 (63 %); framed 4 of 34 named (the passage shown, at most five verses before, rarely names Moses); of the 100 with no rule speaker, Claude named 54. The owner's check (2026-11-05): 26 of 30 answers right (87 %, Wilson 95 % [70 %, 95 %]); the four wrong took a word for the speaker that was only part of him (1 Kgs 20:35 אחד, Deut 21:6 זקני, 2 Chr 18:25 מלך) or the wrong one (Josh 10:12 יהושע), so the agreement is usable as a gold for the rules, an upper bound off by about one answer in eight. A lemma mismatch can still be the same person by another word (a title, יהוה and אלהים).

The family tree's unreviewed links (§16.87, D143, M153): calibration, 100 confirmed against the 45 rejected parent links with proof verses, AUC 0.952 (holds); $0.78. Of the 50 siblings no shared reviewed parent implies, 3 right, 27 wrong, 20 unsure; of the 315 attachments to a named people or tribe, 241 right, 23 wrong (19 of them priests of Ezra 10 and Nehemiah 10-12 attached to Levi, which the same lists' first verses had Claude call right; Genesis 14's kings to Canaan), 51 unsure (3 of 510 rationales came back empty, "x"). Read against the Hebrew at the owner's word: 44 sibling links rejected (25 of those called wrong, and 19 more of the same readings: Nehemiah 12:36's kinsmen, Koz's children with Jabez) and the Meunites taken off Canaan; the priests, the kings and Ahuzzath kept; 2 siblings left open (docs/genealogy/PROGRESS.md).

Claude's notes beside the strongest parallels (§16.88, D144, M154): the 5,000 strongest fused verse discoveries no other run had read, for $9.23; calibration AUC 0.976 (holds). Of them 4,469 called real (89 %), 304 not, 226 unsure. With the other runs' readings, 29,117 verse pairs carry a note (13,413 real, 12,094 not, 3,610 unsure), shown on Compare and the discovery cards of a personal server; no rationale was hidden for a gloss.

The Hebrew interface (§16.89, D145, M155): Claude Opus 5.5 at effort high read the 54 catalog groups, English beside Hebrew, for $2.41, and suggests 252 changes: wording 79, meaning 61 (the Hebrew says otherwise than the English), agreement 34, consistency 31, grammar 24, term 23 (e.g. למות where the glossary says ערכים מילוניים). All applied at the owner's word, and the same terms carried through the catalogs; the terms are listed in `docs/HEBREW_UI.md`.

Syntax (§16.26, D60): `bm25_syntax` as a third list in the fusion +0.0005, CI [−0.0031, +0.0044]; `bm25_morph_syntax` against `bm25_morph` +0.0039, CI [−0.0007, +0.0086] (Sefaria), +0.0036, CI [+0.0015, +0.0058] (OpenBible): not adopted; clause-shape neighbours are shown as "built the same way" instead. Speakers revised (M116, D119): quotations stop at a book's end and at a clause of their own level that is not speech (a psalm's superscription), carried subjects skip relative clauses, the messenger formula names God in its paragraph and Deuteronomy's frame names Moses: unknown quotation clauses 21,616 → 18,773 (formula 1,153, framed 1,892; Deuteronomy 20 % → 74 % attributed). Fresh check of 50 changed by the rules: 37 of the 45 given a speaker right (1 of 9 before); 20 changed by the quotation-end rule: wrong speakers 10 → 2–3, right ones 7 → 3–4.

Direction of borrowing (§16.27, D61), 35 parallels of accepted direction: language 30 / 35, spelling 29 / 31, smoothing 15 / 28, expansion 15 / 33; language + spelling chosen without each book pair, scored on it: 30 / 32 right, 3 undecided. Current build (42 parallels, 34 of accepted direction): language 28 / 34, spelling 29 / 31, smoothing 18 / 29, expansion 14 / 32; held out 28 / 30 right, 4 undecided (p 9 × 10⁻⁷).

Speaker voices (§16.28, D63): 23 speakers, 18 distinct at q ≤ 0.05 against a within-book label shuffle (calibration shuffle: 0 / 23; explicit-only ρ 0.88). Author over character: David (Samuel / Chronicles) cross 0.153, p 0.001; God (Kings / Chronicles) 0.046, p 0.045; Solomon (Kings / Chronicles) no difference, p 0.92. Elihu second of five Job speakers (expected first). After the speakers were revised (M116): 18 distinct, ρ 0.93; David 0.133 (p 0.001), God 0.047 (p 0.049); Solomon underpowered (214 words in 2 Chronicles, his prayer there no longer attributed).

Where the text divides (§16.29, D65), 23,167 verse boundaries scored by lemma and embedding cohesion (window 4, chosen on dev), mean within-book percentile against random boundaries (p 0.001 each): MAM open paragraphs 0.650, closed 0.554 (open − closed +0.095, p 0.001); breaks in both MAM and Leningrad 0.604 vs one only 0.550 (p 0.001); chapter starts with a paragraph break 0.728, without 0.616 (p 0.002); parashot 0.771; style seams 0.611 and 68 % within 2 verses of a division (random 55 %); calibration shuffle 0.507 (p 0.065). As segmentations: MAM paragraphs Pk 0.399 vs 0.463 random (better in 18 / 38 books), chapters 0.438 vs 0.487 (10 / 38). Lists: 250 unmarked turns, 20 chapters in running text (Gen 47:1, Isa 64:1, Hag 2:1, Hos 6:1, Song 7:1, …), 114 quiet breaks.

Written and read (§16.30, D66), 1,260 ketiv / qere of the OSHB: 583 vowel letter, 457 one letter, 56 vowel letter moved, 25 word division, 112 other. Look-alike letters 71 % of one-letter swaps vs 3.9 % by letter frequency (without ו / י 12 % vs 1.3 %, p 1e-12). Written form fuller in 82 % of vowel-letter pairs in the late books vs 40 % elsewhere (books permuted, p 0.006). Aligned parallels write the qere 57 times, the ketiv 11 (p 1e-8). 82 of 142 singular → plural readings are a written ־ו read ־יו. 14 euphemisms. `results.sqlite` 655 MB.

Explicit citations (§16.31, D67): 116 verses with a formula of reference, 41 resolved (BM25 and cosine agree on the source). Against random verses under the same rules: as commanded 55 % vs 32 % (p 0.0008), the word fulfilled 32 % vs 27 % (p 0.32), as it is written 11 % vs 8 % (p 0.36). Gold (20 named sources): 15 at rank 1, 17 in the top 5, resolved 10 / 10 right. In the current build, before M126 (the retrained encoder, the later speakers): 41 resolved; as commanded 51 % vs 34 % (p 0.0096), the word fulfilled 35 % vs 27 % (p 0.19), as it is written 14 % vs 10 % (p 0.29); gold 13 at rank 1, 17 in the top 5, resolved 11 / 11 right. **A citation's own copy excluded** (M126, D122; after the first run): a partner in a parallel passage carrying the same formula is not a source. Isa 39:8, 2 Chr 6:10 and 2 Chr 10:15 lose the copy they had found and stay unresolved: 38 resolved; the word fulfilled 26 % against 24 % (p 0.63; 35 % against 27 %, p 0.19 before); as commanded 51 % against 34 % (p 0.0096) and the gold check unchanged. A first form, every partner left out, also removed the commands of Exodus 28 and 29 that Exodus 39 and Leviticus 8 carry out (as commanded p 0.12); it was narrowed for that reason, and both runs are reported.

Rare words over a few verses (§16.32, D68): 176 three-verse window pairs sharing ≥ 3 rare lemmas, 171 known parallels; 3 at q ≤ 0.05 (within-chapter verse shuffle), all known; the 5 new pairs (Exod 28 / Deut 33, Deut 29 / Jer 9, Gen 18 / 1 Sam 28, Lev 13 / 14, Ps 103 / Neh 9) at q ≥ 0.82: leads, not findings.

Chiasm at the small scale (§16.33, D69): repeated words mirror their order in 2,099 verses and repeat it in 2,790 (p 5e-23; 43 % of pairs mirrored, 42–44 %; poetry 39 %). Clause pairs reverse their constituents in 23.5 % of poetry vs 16.7 % of prose (genre permuted over chapters, p 0.0003; object-verb 29 % vs 19 %). 94 full mirrors, none beyond chance after BH.

A third list for passages (§16.50, D86): units ranked by the verse pairs they hold — parallel sequences, shared phrases, fused verse hits — tried as a third RRF list against a rule fixed in advance. Phrases pass for chapters: cross-fitted Sefaria dev +0.0266 (CI [+0.0066, +0.0461]), OpenBible +0.0123, ETCBC +0.0677; chapter fused 0.1710 → 0.1976, now above TF-IDF (0.1916). Nothing passes for pericopes (fused verse hits nearest: +0.0095, CI [−0.0002, +0.0190]). Alone, the chapter phrase list scores 0.188. The chapter network and the echoes over it moved (2,454 → 2,638 directed pairs); all 32 findings keep their verdict. The test split is not rerun.

Newer encoders (§16.48, D84): DictaBERT base and large fine-tuned with BEREL's recipe and pairs (best dev recall@10 0.184 and 0.175 against BEREL's 0.212), multilingual-E5-large and Qwen3-Embedding-0.6B zero-shot. None passes the rule fixed in advance; fused dev nDCG@10 against `berel_sup` (0.1946 / 0.1516 / 0.8325, Sefaria / OpenBible / ETCBC): DictaBERT base −0.0164 / −0.0031 / +0.0275; large −0.0213 / −0.0085 / +0.0160; multilingual-E5 −0.0271 / −0.0209 / +0.0376; Qwen3 −0.0476 / −0.0352 / +0.0068. Every candidate is worse on Sefaria's cross-references and higher on ETCBC's near-verbatim parallels (significantly for DictaBERT base and E5). Against BGE-M3 (semantic list), multilingual-E5 is level (Sefaria −0.0083, CI [−0.0195, +0.0027]) and Qwen3 lower. BEREL stays.

Graded numerical sayings and lists (§16.45, D81): 6,307 number words, 3,240 not part of a compound number; 105 graded pairs in 91 verses (1 / 2 57, 3 / 4 14). The sayings named in advance: 18 of 19 (Deut 32:30 missed). Graded pairs against the books' number values permuted: 105 against 96.2, p 0.196, not borne out (without 1 / 2, described after the first run: 48 against 37.0, p 0.037). Sayings in parallel lines: 12.1 % of 91 against 5.1 % of 511 other number-pair verses, p 0.026. Lists: 69 runs of verses shaped alike over 863 verses against 0.7 with shuffled verse orders; 8 of the 10 named in advance (Num 7 and Neh 3 missed); compared six verses back as well (M117, after the first run), 9 of 10 (Num 7 found) and 61 lists against 0.9. 6 s. Alike in their first four words as well (M126, after the second run): still 9 of 10 (Neh 3 reached on 12 of its 31 verses, short of the two thirds that count as found), 82 lists over 1,091 verses against 1.6 — the new ones mostly series that open alike (the days of creation, Amos 1–2 and 7, Eccl 3:2–8, Lev 20:10–20).

Who speaks to whom (§16.44, D80): an addressee for 2,901 of 5,489 quotations (explicit 1,264, vocative 494, pronoun 622, turn 521; hand check 42 / 50, explicit 21 / 21, vocative 11 / 11, turn 6 / 9, pronoun 4 / 9). On explicit and vocative addressees: "your servant" 13.1 per 1,000 words in speech to God or a king against 1.5 (p 0.001; without Solomon's temple prayer 11.7); נא after 14 % of the commands to them against 4 % (p 0.003); in 170 exchanges between unequal parties the higher one has the last word 96 times against 89.4 expected (p 0.17), not borne out (first run, before the exchange definition was tightened: 142 / 250 against 130.5, p 0.075). Every addressee: deference p 0.001, נא p 0.001. 4 s. After the speakers were revised (M116), with Psalm 3's quotation no longer running to Psalm 150: deference 6.7 against 1.8 (p 0.001): holds; נא 4.6 % against 5.9 %: **not borne out** (the psalms' prayers to God, 96 quotations, now count as speech up and seldom use נא; without Psalms, described, 13.3 % against 6.6 %, p 0.002); last word 95 / 172 against 89.9, p 0.26. In between, with quotations stopped at a book's end but not yet at a superscription, both failed (deference p 0.057, נא p 0.48). **The statistic revised** (M124, D121; after the result was seen): the checks had compared rates pooled over all books against a shuffle within books, whose differences did not centre on 0 (נא: −0.041, so p 0.001 sat beside "not borne out"); now the difference within each book, weighted by its "up" denominator, and quotations with no known speaker left out of the rank tests. Deference **+9.7 per 1,000 words** within books (12.1 against 3.0 pooled; null 0.19), p 0.001: holds; נא **+7.0 points** within books (14.3 % against 8.8 %, 20 / 140 and 57 / 651; null −0.004), **p 0.012: holds**. Each change alone also turns נא: within books with every speaker +0.024 (p 0.002), pooled with known speakers only 14.3 % against 8.8 % (p 0.014). Every addressee: deference p 0.001, נא p 0.008.

The Pentateuch's sources (§16.43, D79): Genesis–Numbers split in two by 18 synonym choices and 60 function words, without the reference and without the divine names; against Noth's P (2,787 verses, entered by hand): agreement 78 %, kappa 0.559 against 0.161 for the split shifted within books (p 0.001); within Genesis kappa 0.301 against 0.002 (p 0.004); before Exodus 6 the P-like side has יהוה in 37 % of its divine names against 43 % (p 0.28; the reference itself 1 % against 49 %): not borne out. Leviticus, all P, only 69 % P-like. Kappa 0.37–0.70 over chunk size × smoothing. 6 s.

Psalm genres (§16.42, D78): persons, imperatives, questions and words of distress and praise per word, without superscriptions, in 7 Ward clusters against Gunkel's genres for 119 psalms: NMI 0.262 against 0.082 shuffled (p 0.001); the form alone 0.294, the domains alone 0.142. Six genre profiles named in advance: 6 / 6 (individual laments "I" 24.1 per 100 words against 7.5, communal laments "we" 11.6 against 1.5, hymns plural imperatives 5.4 against 0.7). The turn (where praise − distress per word rises most): 7 of 12 named turns within a verse against 3.4 by chance (p 0.016; within 2 verses p 0.24); individual laments turning above chance 7 / 37 against hymns 2 / 30 (p 0.13, not borne out). 9 s.

Fuller gold, retrained (M115, §16.13, §16.41, D118): OpenBible's English references renumbered by the KJV rules and the Psalm titles instead of dropped (Psalms in; unresolved 22,714 → 379, verse pairs 30,311 → 57,543, dev 6,318 → 10,286 directed pairs), OSHB ↔ MAM words divided otherwise aligned (unaligned 134 → 32; the encoder's text unchanged). The encoder retrained on the new pairs, under a rule fixed before training, against the model in use on the new golds, fused nDCG@10: OpenBible +0.0035, CI [+0.0011, +0.0059] (above the 0.0009 bar), Sefaria −0.0012, CI [−0.0072, +0.0045], ETCBC −0.0085, CI [−0.0219, +0.0044]: adopted. After the rebuild: fused 0.193 (Sefaria), 0.132 (OpenBible, new gold), 0.824 (ETCBC); chapter 0.196, pericope 0.118. The test split is not rerun.

More supervision (§16.41, D77): the encoder retrained with OpenBible's and ETCBC's pairs between train books (+29,560 rows to Sefaria's 9,026), chosen by a rule fixed before training among three variants and a reseeded control, and adopted. Dev nDCG@10, fused: Sefaria 0.1895 → 0.1946 (+0.0051, CI [−0.0018, +0.0122]), OpenBible 0.1460 → 0.1516 (+0.0056, CI [+0.0017, +0.0096]), ETCBC 0.8319 → 0.8325; semantic `berel_sup_csls` 0.150 → 0.156; chapter fused 0.168 → 0.171, pericope 0.114 → 0.118. OpenBible alone gains most on Sefaria and OpenBible but loses 0.030 on ETCBC; ETCBC alone the reverse. The test split is the Sefaria-only model's (M9) and is not rerun; the dev tables above were refreshed at M115. All 18 findings keep their verdict. The noise bar re-measured on the new gold (M127, rule fixed before the run): the model in use's recipe with another seed moves fused OpenBible dev by −0.0007 [−0.0025, +0.0012], so the bar is 0.0007 and M115's +0.0035 still clears it; the adoption stands.

Refrains (§16.40, D76): three or more lemmas coming back in three or more verses of a book within 20 verses, scored by burst against the book rate: 925 refrains against 46 runs as strong in books with shuffled verse order (551 distinct; most are lists — census, offerings, genealogies). Named in advance: 8 of 9 found (the Song of Songs' adjuration missed: a gap of 40, tried in M117, makes its run, but four verses over 84 of the book's 117 are no burst, p 0.32; not kept). Even spacing: 27 of 179 testable (15 % vs 5 %, p 3 × 10⁻⁷), almost all lists and Genesis 1. Turns: a refrain verse's sharper neighbouring gap 0.679 against 0.650 (p 0.001). Three choices changed after the first run (the known match, names, untestable spacing), all reported; robust over seed length, gap and names. 6 s.

Root families (§16.38, D74): Strong's derivations at most two links up, kept where the word is the root's strong radicals in a Hebrew shape: 1,225 families over 4,442 of 6,123 content lemmas. A verb with a noun of its own root within three words: 1,677 against 406 with content words permuted within chapters (4.1×, p 0.005 over 200 shuffles); other same-root pairs 514 against 241; 473 infinitive absolutes (Chronicles 0.15 per 1,000 words, Kings 0.9–1.2). Eight named Leitworte: 6 in their chapter's top 12 by root, 6 by lemma (3 rank higher by root, 3 lower): not borne out. 896 hidden key roots (leads). 35 s.

Stresses per line (§16.37, D73), 54,594 accent lines (52,007 split into two stressed members), net fall = falling − rising share of lines of 4–7 stresses: Lamentations 1–4 0.39 (Lam 1 0.19, 2 0.44, 3 0.61, 4 0.32) against 0.17 for 174 prose-accented poetry chapters (p 0.008) and 0.14 for Psalms, Proverbs and Job (p 0.001); line lengths 3–8, 4–6, 5–7, 4–8: p 0.004–0.011 (pool), 0.0004–0.004 (poetic books). 3:2 is Lamentations' commonest line (82 of 237). Lam 5 (control) at the 74th percentile of the pool. The 12 chapters naming קינה: 0.20 against 0.17, p 0.26 (Ezek 19 96th, Ezek 27 93rd percentile). Line lengths and statistic chosen in view of Lamentations; the קינה check fixed before. 5 s. After the poetry model stopped training on Job's prose frame and the psalm titles (M125, §16.9): held-out AUC Job 0.873, Ps 0.839, Prov 0.897; the pool p 0.0071, the poetic books unchanged; no verdict changes.

Who echoes whom (§16.36, D72): 459 of 2,422 cross-book chapter pairs directed (14 cited, 82 borrowed, 363 by the late-language profile at a gap ≥ 0.3). The language direction agrees with the spelling sign of the parallels in 23 of 23 (p 2e-7), with the citations 2 of 2 (too few) and with the borrowing estimates 58 of 59 (same features). 50 language directions run against the canon: 23 among the late Writings, 12 from 1 Kgs 20 alone, Ezek 44 → Lev 21, Judg 5 → Num 24 / Deut 33. Two book contradictions, both known misses of §16.27 (2 Kings ↔ Jeremiah, Psalms ↔ 1 Chronicles). 5 s; DB 655 MB. After M126: 507 of 2,684 pairs directed (11 cited, 76 borrowed, 420 by language); the language direction agreed with the spelling sign in 22 of 22 (p 5e-7) and with the borrowing estimates in 55 of 56; no cited pair was left to compare (M126 took the citations' parallel copies away); 57 language directions ran against the canon. Current build (after M180, the profile with `plene_share`): 578 of 2,684 pairs directed (11 cited, 76 borrowed, 491 by language); the language direction agrees with the spelling sign in 25 of 25, which is expected now that spelling is in the profile, and with the borrowing estimates in 59 of 59; 65 language directions run against the canon; the same two book contradictions.

ETCBC parallel passages (§16.34, D70), a string-similarity gold: 1,973 parallels (13,645 formula and list pairs set apart). Dev nDCG@10 (current build): lexical 0.853, fused 0.824, semantic 0.762 (0.832 and 0.749 before the encoder was retrained); fused recall@10 0.89 / 0.96 / 1.00 by similarity band. All parallels: 96 % in the fused top 10, 80 % share a phrase, 38 % in a strong sequence; 57 % of strong-sequence pairs are ETCBC parallels; 11 % are Sefaria links, 23 % OpenBible.

Other witnesses (§16.78, D130), claims fixed in advance: the Samaritan Pentateuch (CC BY-NC 4.0) in 5,834 verses, 82,335 words: 3,548 spelled otherwise, 1,671 another form, 1,890 another word, 356 lacking, 2,923 added; 89 verses with a plus. 262 scrolls, 11,689 verse copies, 44,402 words read whole. The Samaritan's pluses in the 374 Torah verses with a parallel 1.87 %, elsewhere 1.50 %: 1.25 times against 1.55 with the parallels shifted round their books (p 0.637): not borne out. Seven known readings found and the Samaritan Flood in 1307: holds. Two rules changed after the first run (a restored word broke a plus; a final ו / י left the skeleton): first run 88 plus verses, 1.26 against 1.57, p 0.635, 4QSam-a's Nahash missed; no verdict changed. 25 s; five tables.

Rabbinic reception (§16.77, D128), claims fixed in advance: 40,060 citations (a passage with a verse) of 8,861 verses from Sefaria's links (CC BY 4.0): Mishnah 3,596, Tosefta 1,604, Bavli 23,574, Yerushalmi 11,286. In the Torah the Mishnah cites the law 10.55 times as often per verse as the rest (the law's blocks shifted round their books 999 times: p 0.001): holds; the Bavli 6.78, a gap of 3.76 (corpora shuffled: p 0.001): holds; four known citations found: holds. Most cited: Deut 24:1 (143), Deut 25:5 (121), Lev 5:15 (98). A rule changed after the first run (Alfasi and the Daf Shevui were counted as the Bavli): 41,813 citations, Bavli 6.75, gap 3.80; no verdict changed. 13 s; four tables.

The vocabulary over the canon (§16.76, D124), claims fixed in advance: 261,195 Hebrew common words, 6,103 lemmas, 1,869 found once; Heaps' law in canon order V = 5.31 N^0.565. Novelty (a book's new lemmas against Heaps' law, averaged over 999 random book orders): the late books −0.31, the early −0.56, exact p 0.042 over 12,376 splits: holds. Known: the Song first by hapax per 1,000 words (37.8), Job fifth (22.9), not in the first three: not borne out. 5 s; two tables.

Do the sums add up (§16.75, D123), claims and known answers fixed in advance: 9 of 13 lists add up to the total the text states, each as known (Num 1 603,550; Num 26 601,730; Ezra 2 29,818 and Neh 7 31,089 against 42,360; Ezra 1 2,499 against 5,400; Num 3 22,300 against 22,000): holds, after the number reader and the ordinals were fixed (the first run misread Num 2). Parallels in different books: of 309 aligned numbers that differ, 105 (34 %) are one step apart (a power of ten, one decimal place) against 16.5 % drawn from the book (p 0.001): holds; every pair, the first run's rule, 27 % against 16.3 %. David's census, Solomon's stalls and Jehoiachin's age as known. 7 s; three tables.

Fixed word pairs (§16.72, D112), claims and known answers fixed in advance: 134 binomials (A וB, 5 or more times). Shorter word first: letters 60 of 87 (p 0.0003), syllables 39 of 64 (p 0.052): not borne out (both were fixed). The rarer order in the late books 17.4 % against 7.1 % in the early (p 0.029): holds; without כסף וזהב p 0.19 (described). שמים וארץ 90 %, איש ואשה 100 %, זהב וכסף 25 % early and 56 % late: holds. 5 s; two tables. Without כל (M117, after the first run): 128 binomials; shorter first in letters 60 of 81 (p 8 × 10⁻⁶), syllables 39 of 58 (p 0.006): **holds** — the six pairs dropped were all longer first; the late books 18.1 % against 7.5 % (p 0.030): holds.

Narrative frameworks (§16.71, D111), claims and known answers fixed in advance. The judges' cycle: Othniel 6 of 6 slots, Ehud 6, Deborah 5, Gideon 5, Jephthah 4, Samson 3; rho −0.97 against book order, exact p 0.006: holds; Othniel whole and Samson without cry or rest: holds. The kings' verdicts: 34 of 39 found; worded alike within Israel 0.39, within Judah 0.29, across 0.27 (p 0.0001): holds; seven known verdicts 7 of 7 (5 of 7 before the negation rule was fixed after the first run). Judah's accounts alone give age and mother, Israel's alone the sins of Jeroboam. 3 s; three tables.

The text's own chronology (§16.70, D110), three claims fixed in advance, every number read from its verse. Known dates: the Flood 1656, Abram 1948, the Exodus 2448, as Seder Olam: holds (two conflicts, both known: Arpachshad 1656 by Shem's age against 1658 after the Flood; the Exodus 2668 by Exod 12:40's 430 years in Egypt). Synchronisms: 19 of 30 intervals agree in Judah's and Israel's counts within a year, both by the accession rule, against 4.7 with the reigns shuffled (p 0.0001): holds; 5 of 31 agree outright from the division. Gen 5: 27 of 28 year numbers end in 0, 2, 5 or 7 against 72 % elsewhere (p 0.002): holds. 4 s; four tables.

Haftarot (§16.69, D109), two claims and known answers fixed in advance, Hebcal's Ashkenazi haftarot as gold: every parasha against the 380 chapters of the Prophets. The 44 chosen for their parasha at percentile 12.4 % (fused), shuffled among the parashot 32.4 % (p 0.0001): holds. The calendar's ten at 32.5 % (p 0.004): holds. Noach 17th, Vayera 3rd: not borne out. Five haftarot first of all 380 (Tetzaveh, Vayakhel, Kedoshim, Emor, Chukat). As retrieval: words MRR 0.236, meaning 0.204, both 0.199; 15–16 of 44 in the first 10. 6 s; two tables.

Retold speech (§16.68, D108), a claim and known answers fixed in advance: 1,330 passages told again (by another speaker 109, the same 197, the narrator as done 232, narration in speech 126, narration again 420, a speaker not known 246). Words changed (substituted, omitted, added, moved): retold by another 29.0 %, carried out 30.0 % (p 0.66 within length strata): not borne out; repeated by the same speaker 24.9 %. Known: Gen 3:2–3 and 41:17–24 found, 24:37–41 missed: not borne out. Seeds became windows after a first run that found 1 of 3. 68 s; two tables. Six seeds a piece (M117, after the first run) and the revised speakers: 1,480 retellings; retold 27.3 %, carried 29.4 % (p 0.77): not borne out; Gen 24:37–41 found, known 3 / 3: holds.

Resumptive repetition (§16.67, D107), a claim and known answers fixed in advance: 2,105 repetitions 3–40 verses apart (mutual best of 5,280). Their bracket score (the verses around a block cohering beyond it, words and meaning) averages −0.156 against −0.190 for random brackets of the same spans (p 0.001): holds. The three editors' brackets: Exod 6:12 / 6:30 found and beyond chance (p 0.003), Gen 37:36 / 39:1 found but not (p 0.19), Ezra 4:5 / 4:24 lost to the mutual rule: not borne out. 205 at p ≤ 0.05 one by one (105 expected), none after BH. 210 s; one table. Paired forward (M117, after the first run): 3,404 repetitions, −0.161 against −0.186 (p 0.001): holds; Ezra 4:5 / 4:24 found, p 0.42: the known check still fails (3 found, 1 beyond chance).

Naming etiologies (§16.66, D106), a claim and known answers fixed in advance: 112 namings by the formula (27 of places). A name's consonants found in order in one word of its own verse: 51 % on average, 25 % with the explanations shuffled among the namings (p 0.0001 against 9,999 shuffles): holds. The 16 recognised etiologies (Jacob's sons, שת, נח, משה, באר שבע, בית אל): all found, 11 echo in the top 10 % of explanations against the 12 asked for: not borne out (שת, ראובן, שמעון, לוי, בית אל). Against 9,999 random verses, BH: 8 namings at q ≤ 0.05 (נפתלי, יעקב of 27:36, זבלון, אלון בכות, פרץ twice, עשק, תבערה). 27 s; one table. A קרא after אל named no one (M117): Ruth 1:20's נעמי dropped, its מרא kept; 111 namings, the claim holds (0.514 against 0.255).

The names of God (§16.65, D105), two checks fixed in advance: יהוה 6,827, אלהים 2,599 words. Psalms cut in three where the mix changes most: 1–41, 42–84, 85–150 with יהוה at 85 %, 17 %, 85 % of the two (named 42–83, tolerance 2; p 0.001 against 999 shuffled orders): the Elohistic Psalter, found, holds. The doubled psalms (53 / 14, 70 / 40, 57 and 60 / 108): the copy inside 42–83 has אלהים for יהוה 6 times, the reverse once (sign test p 0.0625): not borne out. 26 books split; Psalms and Isaiah (35–37) at q ≤ 0.05. 11 s; four tables, 10,590 name words.

The workbench (§16.64, D104), a known answer: Psalms 42–83 (740 verses, 5,879 words) against the rest of Psalms (1,787, 13,710) by lemma, 671 scored: 7 commoner in A and 20 in B at q ≤ 0.05; first in A אלהים (245 / 117, G² 222), first in B יהוה (40 / 647, G² 260). `[lemma=430]` checked on the same set: 41.7 per 1,000 words against 18.5 for Psalms verses drawn at random (999 draws, p 0.001). A contrast takes under 0.1 s and a check 0.02–0.3 s once the word table is loaded.

Unit dossier (D64): `/dossier/{unit}` computed in ~12 ms in-process on the real DB (40 cold chapters, 0.48 s), then cached; `results.sqlite` 652 MB with the voices tables and the new indexes.
