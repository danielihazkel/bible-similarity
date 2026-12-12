-- results.sqlite (DESIGN.md §9). Written by `bsim build-db`; read-only for the API.
-- Indexes beyond the primary keys are created after loading (db.INDEXES).

CREATE TABLE books (
    book_id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,             -- Sefaria title
    he_name TEXT NOT NULL,
    osis TEXT NOT NULL,
    section TEXT NOT NULL,          -- Torah | Prophets | Writings
    n_chapters INTEGER NOT NULL
);

CREATE TABLE verses (
    verse_id INTEGER PRIMARY KEY,   -- canon ordinal = embedding row
    book_id INTEGER NOT NULL,
    chapter INTEGER NOT NULL,
    verse INTEGER NOT NULL,
    ref TEXT NOT NULL,
    osis TEXT NOT NULL,
    text_display TEXT NOT NULL,     -- MAM, pointed + te'amim
    text_plain TEXT NOT NULL,       -- consonantal MAM
    ketiv_note TEXT,
    display_tokens TEXT NOT NULL    -- JSON list; words.display_idx indexes it
);

CREATE TABLE words (
    verse_id INTEGER NOT NULL,
    idx INTEGER NOT NULL,
    display_idx INTEGER,            -- NULL when not aligned to a MAM token
    surface TEXT NOT NULL,
    lemma TEXT NOT NULL,            -- OSHB lemma attribute, e.g. b/7225
    content_lemmas TEXT NOT NULL,   -- space-joined content lemmas, e.g. 7225
    morph TEXT,
    in_formula INTEGER NOT NULL,    -- 1 if inside a down-weighted formula occurrence
    domains TEXT,                   -- space-joined SDBH domain codes of its content morphemes (§16.22)
    PRIMARY KEY (verse_id, idx)
) WITHOUT ROWID;

CREATE TABLE units (
    unit_id TEXT PRIMARY KEY,
    unit_type TEXT NOT NULL,
    label_en TEXT NOT NULL,
    label_he TEXT NOT NULL,
    book_id INTEGER NOT NULL,
    start_verse_id INTEGER NOT NULL,
    end_verse_id INTEGER NOT NULL,
    n_verses INTEGER NOT NULL,
    marker TEXT                     -- pericope closing marker: pe | samekh
);

CREATE TABLE unit_members (
    unit_id TEXT NOT NULL,
    verse_id INTEGER NOT NULL,
    PRIMARY KEY (unit_id, verse_id)
) WITHOUT ROWID;

CREATE TABLE matches (
    unit_type TEXT NOT NULL,
    mode TEXT NOT NULL,             -- lexical | semantic | fused | … (store/db.py MODES)
    src_id TEXT NOT NULL,
    rank INTEGER NOT NULL,          -- 1-based, self excluded
    tgt_id TEXT NOT NULL,
    score REAL NOT NULL,
    lex_score REAL,                 -- breakdown: fused rows only
    lex_rank INTEGER,
    sem_score REAL,
    sem_rank INTEGER,
    phr_score REAL,                 -- the phrase list, where a unit type's fusion has it (§16.50)
    phr_rank INTEGER,
    link_level TEXT,                -- Sefaria gold link: verse (direct) | unit (passage) | NULL
    link_type TEXT,                 -- comma-joined connection types ('' when untyped)
    PRIMARY KEY (unit_type, mode, src_id, rank)
) WITHOUT ROWID;

-- Strong unlinked pairs (db.discoveries): unordered (a = earlier unit), min rank <= max_rank,
-- no Sefaria link, verse neighbours dropped.
CREATE TABLE discoveries (
    unit_type TEXT NOT NULL,
    mode TEXT NOT NULL,
    a_id TEXT NOT NULL,
    b_id TEXT NOT NULL,
    score REAL NOT NULL,            -- max of the two directional scores
    tie REAL NOT NULL,              -- secondary sort: semantic score for fused pairs, else score
    rank_ab INTEGER,                -- rank of b in a's list (NULL: not in it)
    rank_ba INTEGER,
    a_book INTEGER NOT NULL,
    b_book INTEGER NOT NULL,
    PRIMARY KEY (unit_type, mode, a_id, b_id)
) WITHOUT ROWID;

-- Shared phrases between verses (`bsim phrases`), a < b; *_words = JSON lists of words.idx.
CREATE TABLE phrases (
    a INTEGER NOT NULL,
    b INTEGER NOT NULL,
    score REAL NOT NULL,
    n_tokens INTEGER NOT NULL,
    a_words TEXT NOT NULL,
    b_words TEXT NOT NULL,
    spread INTEGER NOT NULL,        -- verses sharing the exact matched lemma sequence (2 = unique)
    a_book INTEGER NOT NULL,
    b_book INTEGER NOT NULL,
    PRIMARY KEY (a, b)
) WITHOUT ROWID;

-- Same-order parallel passages (`bsim sequences`, DESIGN.md §16.7); pairs = JSON [[a, b, w, gold], ...];
-- n_gold = aligned pairs that are a Sefaria gold link (verse- or passage-level, either direction).
CREATE TABLE sequences (
    seq_id INTEGER PRIMARY KEY,     -- 1 = strongest chain
    a_start INTEGER NOT NULL,
    a_end INTEGER NOT NULL,
    b_start INTEGER NOT NULL,
    b_end INTEGER NOT NULL,
    direction TEXT NOT NULL,        -- forward | reverse | mixed (order of the b side)
    a_book INTEGER NOT NULL,
    b_book INTEGER NOT NULL,
    same_chapter INTEGER NOT NULL,
    n_pairs INTEGER NOT NULL,
    score REAL NOT NULL,
    q REAL NOT NULL,                -- expected share of chance chains at least this strong
    pairs TEXT NOT NULL,
    n_gold INTEGER NOT NULL
);

-- Word-level changes inside parallel sequences (`bsim diffs`, DESIGN.md §16.8); A = earlier verse.
-- op: spelling | form | substitution | omitted | added | moved; *_idx = words.idx (NULL: no word).
CREATE TABLE diff_changes (
    seq_id INTEGER NOT NULL,
    a INTEGER NOT NULL,
    b INTEGER NOT NULL,
    a_book INTEGER NOT NULL,
    b_book INTEGER NOT NULL,
    op TEXT NOT NULL,
    a_idx INTEGER,
    b_idx INTEGER,
    a_key TEXT,
    b_key TEXT,
    a_form TEXT,                    -- consonantal surface as written
    b_form TEXT
);

-- Verse halves from the te'amim and their parallelism (`bsim parallelism`, DESIGN.md §16.9).
-- cola = JSON inclusive display-token spans; features and prob NULL for a one-colon verse.
CREATE TABLE parallelism (
    verse_id INTEGER PRIMARY KEY,
    n_cola INTEGER NOT NULL,
    cola TEXT NOT NULL,
    pauses TEXT NOT NULL,           -- JSON accent names of the pauses between cola
    cos REAL,
    shared REAL,
    shape REAL,
    balance REAL,
    prob REAL,                      -- probability the halves are parallel like poetry
    clauses TEXT NOT NULL,          -- JSON spans between accent pauses of level 1-2 (§16.18)
    next_prob REAL,                 -- bicolon with the next verse (two one-colon verses)
    relation TEXT,                  -- antithetic | synonymous | NULL (parallel verses, §16.22)
    relation_pairs TEXT             -- JSON [a, b, kind] lemma pairs that decided it
);

-- Fixed word pairs across the members of parallel lines (`bsim parallelism`, §16.18).
CREATE TABLE word_pairs (
    a_lemma TEXT NOT NULL,          -- in the first member
    b_lemma TEXT NOT NULL,          -- in the second
    n INTEGER NOT NULL,
    expected REAL NOT NULL,
    g2 REAL NOT NULL,
    p REAL NOT NULL,
    q REAL NOT NULL,
    reverse INTEGER NOT NULL,       -- the pair in the other order
    examples TEXT NOT NULL          -- JSON verse ids
);

-- Sound-alike words close together (`bsim wordplay`, DESIGN.md §16.10); *_idx = words.idx.
CREATE TABLE wordplay (
    a_vid INTEGER NOT NULL,
    a_idx INTEGER NOT NULL,
    b_vid INTEGER NOT NULL,
    b_idx INTEGER NOT NULL,
    a_lemma TEXT NOT NULL,
    b_lemma TEXT NOT NULL,
    a_form TEXT NOT NULL,           -- heard form: consonants without prefixes
    b_form TEXT NOT NULL,
    kind TEXT NOT NULL,             -- substitution | metathesis | extension
    gap INTEGER NOT NULL,           -- words apart
    score REAL NOT NULL,
    q REAL NOT NULL,
    book_id INTEGER NOT NULL
);

-- Recurring action sequences between pericopes (`bsim typescenes`, DESIGN.md §16.20).
CREATE TABLE typescenes (
    a_unit TEXT NOT NULL,
    b_unit TEXT NOT NULL,
    a_book INTEGER NOT NULL,
    b_book INTEGER NOT NULL,
    score REAL NOT NULL,
    n_matches INTEGER NOT NULL,
    aligned TEXT NOT NULL,          -- JSON [a_vid, b_vid, lemma] per matched verb
    parallel_text INTEGER NOT NULL, -- a significant parallel sequence joins the two
    q REAL NOT NULL
);

-- Alliteration per colon (`bsim sound`, DESIGN.md §16.19); words = JSON display indexes.
CREATE TABLE alliteration (
    verse_id INTEGER NOT NULL,
    colon INTEGER NOT NULL,
    sound TEXT NOT NULL,
    count INTEGER NOT NULL,
    n_words INTEGER NOT NULL,
    words TEXT NOT NULL,
    p REAL NOT NULL,
    q REAL NOT NULL,
    book_id INTEGER NOT NULL
);

-- Runs of cola ending alike (`bsim sound`); members = JSON [verse_id, display_idx] of each end.
CREATE TABLE rhymes (
    start_vid INTEGER NOT NULL,
    end_vid INTEGER NOT NULL,
    n_cola INTEGER NOT NULL,
    ending TEXT NOT NULL,
    members TEXT NOT NULL,
    p REAL NOT NULL,
    q REAL NOT NULL,
    book_id INTEGER NOT NULL
);

-- People and places (`bsim entities`, DESIGN.md §16.11): name lemmas, kind from context cues.
CREATE TABLE entities (
    lemma TEXT PRIMARY KEY,
    he TEXT NOT NULL,
    kind TEXT NOT NULL,             -- person | place | mixed | unclear
    n_mentions INTEGER NOT NULL,
    n_verses INTEGER NOT NULL,
    first_vid INTEGER NOT NULL,
    last_vid INTEGER NOT NULL,
    place REAL NOT NULL,            -- context cue scores
    person REAL NOT NULL,
    kind_cues TEXT NOT NULL,        -- the kind from the context cues alone
    kind_source TEXT NOT NULL       -- lexicon (Strong's part of speech) | cues
) WITHOUT ROWID;

CREATE TABLE entity_mentions (
    lemma TEXT NOT NULL,
    verse_id INTEGER NOT NULL,
    n INTEGER NOT NULL,
    PRIMARY KEY (lemma, verse_id)
) WITHOUT ROWID;

-- Names sharing verses more often than chance (G²), each name's strongest links, both directions.
CREATE TABLE entity_links (
    a TEXT NOT NULL,
    b TEXT NOT NULL,
    n_verses INTEGER NOT NULL,
    expected REAL NOT NULL,
    g2 REAL NOT NULL,
    PRIMARY KEY (a, b)
) WITHOUT ROWID;

-- The gazetteer (`bsim places`, DESIGN.md §16.56): each place the text names, where it lies.
CREATE TABLE places (
    place_id INTEGER PRIMARY KEY,   -- canon order of first mention
    tipnr TEXT NOT NULL,            -- TIPNR's unique name (an English join key, never shown)
    he TEXT NOT NULL,               -- its Hebrew name (consonants)
    lemmas TEXT NOT NULL,           -- JSON: the name lemmas that are this place, most mentioned first
    names TEXT NOT NULL,            -- JSON: its Hebrew names (TIPNR's, of those lemmas), its own first
    n_verses INTEGER NOT NULL,
    first_vid INTEGER NOT NULL,
    kind TEXT,                      -- town | region | landform | water
    kind_source TEXT,               -- sdbh | openbible
    sdbh_kind TEXT,                 -- its mentions' commonest SDBH name subdomain
    lat REAL,
    lon REAL,
    score INTEGER,                  -- OpenBible's votes for the identification, 0..1000
    coord_source TEXT,              -- openbible | tipnr
    runner_up REAL,                 -- the second identification's votes as a share of the best
    n_identifications INTEGER NOT NULL,
    openbible TEXT,                 -- OpenBible's id
    ob_types TEXT NOT NULL          -- JSON: OpenBible's types
);

-- Which place each name mention is (lemma × verse; mentions that are no place are left out).
CREATE TABLE place_mentions (
    lemma TEXT NOT NULL,
    verse_id INTEGER NOT NULL,
    place_id INTEGER NOT NULL,
    how TEXT NOT NULL,              -- exact | shifted | only
    shift INTEGER,                  -- verses to TIPNR's nearest reference
    PRIMARY KEY (lemma, verse_id)
) WITHOUT ROWID;

-- The family tree (`bsim genealogy`, §16.63): TIPNR's people, numbered in canon order of first
-- verse, with the virtual nodes the tree needs ("unattached" and its books).
CREATE TABLE genealogy_persons (
    person_id INTEGER PRIMARY KEY,
    key TEXT NOT NULL,              -- TIPNR's unique name or a review's anon: key (never shown)
    he TEXT NOT NULL,               -- Hebrew name, consonants ('' for the unnamed and virtual nodes)
    sex TEXT,                       -- m | f
    kind TEXT NOT NULL,             -- person | group | anon | virtual
    tribe TEXT,                     -- TIPNR's tribe / nation of the father (English; never shown)
    first_vid INTEGER,
    n_verses INTEGER NOT NULL,
    reviewed INTEGER NOT NULL,      -- 1: every parent link checked in a review file
    placement TEXT NOT NULL,        -- root | tree | tribe | spouse | unattached | virtual
    book_id INTEGER,                -- a virtual book node under "unattached": its book
    founded TEXT NOT NULL           -- JSON: TIPNR keys of the places they founded
);

-- Links between people: parents (father | mother), spouse and sibling pairs, and the unstated
-- links that hang a person on its tribe or on "unattached".
CREATE TABLE genealogy_links (
    link_id INTEGER PRIMARY KEY,
    parent_id INTEGER NOT NULL,     -- spouse / sibling: the one first in key order
    child_id INTEGER NOT NULL,
    role TEXT NOT NULL,             -- father | mother | spouse | sibling | unstated
    kind TEXT NOT NULL,             -- son | descendant | adopted | levirate | founder | unstated (spouse, sibling: the role)
    drawn INTEGER NOT NULL,         -- 1: the link the tree draws (the primary parent)
    doubt INTEGER NOT NULL,         -- TIPNR's (?) on it
    marker TEXT NOT NULL,           -- TIPNR's markers (a d ?)
    status TEXT NOT NULL,           -- tipnr | confirmed | fixed | added | rejected | reading
    source TEXT NOT NULL,           -- tipnr | curated | tribe
    block TEXT,                     -- the review block that checked it
    conflict_id INTEGER,
    seq INTEGER,                    -- the child's place in the parent's offspring (TIPNR)
    n_candidates INTEGER NOT NULL,  -- verses that could prove it
    cue TEXT                        -- the best proof's cue
);

-- The proof verses of each link, best first (`source`: auto | curated).
CREATE TABLE genealogy_proofs (
    link_id INTEGER NOT NULL,
    rank INTEGER NOT NULL,
    verse_id INTEGER NOT NULL,
    cue TEXT NOT NULL,              -- construct | sons_of | wife | begot | kin | together | nearby
    tokens TEXT NOT NULL,           -- JSON: the display tokens of both names
    source TEXT NOT NULL,
    PRIMARY KEY (link_id, rank)
) WITHOUT ROWID;

-- Where the text disagrees with itself: a person's readings (link ids, the first drawn).
CREATE TABLE genealogy_conflicts (
    conflict_id INTEGER PRIMARY KEY,
    kind TEXT NOT NULL,             -- bible | descendant
    child_id INTEGER NOT NULL,
    block TEXT,
    readings TEXT NOT NULL,         -- JSON: link ids
    note_en TEXT,
    note_he TEXT
);

-- One person under several of TIPNR's keys (the review's `same:`): `merged` into one person, or
-- `possible` or `rabbinic` (the rabbis' reading, with its sources), both kept and cross-referred
-- in the panel.
CREATE TABLE genealogy_identities (
    identity_id INTEGER PRIMARY KEY,
    status TEXT NOT NULL,           -- merged | possible | rabbinic
    person_id INTEGER NOT NULL,     -- merged: the person they became; else the first key's
    other_id INTEGER,               -- possible, rabbinic: the other key's person
    keys TEXT NOT NULL,             -- JSON: TIPNR's keys, as the review file lists them
    proofs TEXT NOT NULL,           -- JSON: [{verse_id, tokens}], the names' display tokens
    block TEXT,
    note_en TEXT,
    note_he TEXT,
    sources TEXT                    -- JSON: [{cite, cite_he, url}], a rabbinic one's (Sefaria)
);

-- The review blocks (`genealogy.blocks`) and how far each has got.
CREATE TABLE genealogy_blocks (
    block TEXT PRIMARY KEY,
    first_vid INTEGER NOT NULL,
    last_vid INTEGER NOT NULL,
    status TEXT NOT NULL,           -- todo | draft | reviewed
    n_links INTEGER NOT NULL,
    n_conflicts INTEGER NOT NULL,
    n_missed INTEGER NOT NULL,
    file TEXT
);

-- The verses that name each person (TIPNR's references, merged keys folded): the unit dossier's
-- `people` entry.
CREATE TABLE genealogy_mentions (
    person_id INTEGER NOT NULL,
    verse_id INTEGER NOT NULL,
    PRIMARY KEY (person_id, verse_id)
) WITHOUT ROWID;

-- The base map (§16.57): Natural Earth's land, lakes and rivers in the region, simplified.
CREATE TABLE map_shapes (
    shape_id INTEGER PRIMARY KEY,
    layer TEXT NOT NULL,            -- land | lakes | rivers
    name TEXT NOT NULL,             -- Natural Earth's (English; never shown)
    rank REAL,                      -- Natural Earth's scalerank (lower: more important)
    rings TEXT NOT NULL             -- JSON: [[[lon, lat], ...], ...] (a line's pieces for rivers)
);

-- Are the place lists ordered on the ground? (`bsim place-lists`, §16.58): each list's path in the
-- text's order against random orders of the same places, per variant (all located | sure sites).
CREATE TABLE place_lists (
    list_key TEXT NOT NULL,         -- `place_lists.lists` key
    variant TEXT NOT NULL,          -- all | sure
    ref TEXT NOT NULL,
    kind TEXT NOT NULL,             -- itinerary | boundary | towns | nations
    first_vid INTEGER NOT NULL,
    last_vid INTEGER NOT NULL,
    n_named INTEGER NOT NULL,       -- places of the kinds counted that the verses name
    n INTEGER NOT NULL,             -- ... located (and sure, for `sure`)
    path_km REAL,                   -- NULL: too few places to test
    null_mean REAL,                 -- the random orders' mean path
    null_sd REAL,
    p REAL,                         -- the share of random orders as short
    short_km REAL,                  -- a short path through the same places (nearest neighbour + 2-opt)
    order_score REAL,               -- (null_mean - path_km) / (null_mean - short_km): 0 random, 1 as short
    hist TEXT,                      -- JSON {lo, hi, counts}: the random orders' paths binned
    PRIMARY KEY (list_key, variant)
) WITHOUT ROWID;

-- A list's located places in the text's order.
CREATE TABLE place_list_steps (
    list_key TEXT NOT NULL,
    pos INTEGER NOT NULL,           -- from 1
    place_id INTEGER NOT NULL,
    verse_id INTEGER NOT NULL,      -- where the list first names it
    km REAL,                        -- from the place before (NULL for the first)
    sure INTEGER NOT NULL,          -- a sure site (`place_lists.sure_score`)
    short_pos INTEGER NOT NULL,     -- its place on the short path
    PRIMARY KEY (list_key, pos)
) WITHOUT ROWID;

-- Town lists by district: mean km between two towns of one district against shuffled labels.
CREATE TABLE place_districts (
    grouping TEXT NOT NULL,         -- `place_lists.districts` key
    variant TEXT NOT NULL,
    district INTEGER NOT NULL,      -- from 1, in the order of `groups`
    ref TEXT NOT NULL,
    first_vid INTEGER NOT NULL,
    last_vid INTEGER NOT NULL,
    n INTEGER NOT NULL,
    within_km REAL,                 -- NULL: a single town
    null_mean REAL,
    p REAL,
    PRIMARY KEY (grouping, variant, district)
) WITHOUT ROWID;

CREATE TABLE place_district_towns (
    grouping TEXT NOT NULL,
    district INTEGER NOT NULL,
    place_id INTEGER NOT NULL,
    verse_id INTEGER NOT NULL,
    sure INTEGER NOT NULL,
    PRIMARY KEY (grouping, place_id)
) WITHOUT ROWID;

-- The geographic arc (`bsim place-arc`, §16.60): every chapter's centre, the mean on the sphere of
-- the places it names (one point per (place, verse) mention), its spread and reach.
CREATE TABLE place_arc_chapters (
    book_id INTEGER NOT NULL,
    chapter INTEGER NOT NULL,
    first_vid INTEGER NOT NULL,
    last_vid INTEGER NOT NULL,
    n_mentions INTEGER NOT NULL,    -- (place, verse) mentions of located places
    n_places INTEGER,               -- NULL: not placed (fewer than `place_arc.min_mentions`)
    lat REAL,
    lon REAL,
    spread_km REAL,                 -- the mean km of its mentions from its centre
    reach_km REAL,                  -- its centre's km from the canaan anchor (Jerusalem)
    top_place INTEGER,              -- the place it names most
    step_km REAL,                   -- from the centre of the book's placed chapter before
    prev_chapter INTEGER,           -- ... that chapter
    oracle INTEGER NOT NULL,        -- in the oracles against the nations
    prophetic INTEGER NOT NULL,     -- in the books of the prophets
    PRIMARY KEY (book_id, chapter)
) WITHOUT ROWID;

-- Per book: consecutive placed chapters against shuffled orders of the same chapters.
CREATE TABLE place_arc_books (
    book_id INTEGER PRIMARY KEY,
    chapters INTEGER NOT NULL,
    n INTEGER NOT NULL,             -- placed chapters
    mean_step REAL,                 -- NULL: fewer than `place_arc.min_chapters` placed
    null_mean REAL,                 -- the shuffled orders' mean step
    ratio REAL,                     -- the book's path over the shuffles' mean
    p REAL                          -- the share of shuffled orders as short
);

-- Do places named together lie together? (`bsim place-links`, §16.61): every pair of located places
-- named together in `place_links.min_together` verses or more (more often than independence).
CREATE TABLE place_links (
    a INTEGER NOT NULL,             -- place_id, a < b
    b INTEGER NOT NULL,
    n_together INTEGER NOT NULL,    -- verses naming both
    n_a INTEGER NOT NULL,           -- verses naming a
    n_b INTEGER NOT NULL,
    expected REAL NOT NULL,         -- n_a * n_b / verses
    g2 REAL NOT NULL,               -- Dunning's G² against independence
    km REAL NOT NULL,               -- great-circle km between their points
    lead_rank INTEGER,              -- among pairs at least `far_km` apart, by G² (NULL: nearer)
    PRIMARY KEY (a, b)
) WITHOUT ROWID;

-- The decay curve: pairs of places named in `min_together` verses or more, by km, per variant.
CREATE TABLE place_link_bins (
    variant TEXT NOT NULL,          -- all | sure | no_lists
    bin INTEGER NOT NULL,           -- from 1
    lo_km REAL NOT NULL,
    hi_km REAL,                     -- NULL: open-ended
    pairs INTEGER NOT NULL,
    linked INTEGER NOT NULL,
    share REAL,                     -- linked / pairs
    median_g2 REAL,                 -- the linked pairs' median G²
    PRIMARY KEY (variant, bin)
) WITHOUT ROWID;

-- Equidistant letter sequences (`bsim els`, §16.62): per scope and term, the hits at a skip of
-- `els.min_skip`..`max_skip` either way against the exact expectation and the controls.
CREATE TABLE els_terms (
    scope TEXT NOT NULL,            -- `els.scopes` key: torah | genesis
    term TEXT NOT NULL,
    length INTEGER NOT NULL,        -- letters
    forward INTEGER NOT NULL,
    backward INTEGER NOT NULL,      -- the term reversed (0 for a palindrome)
    hits INTEGER NOT NULL,
    expected REAL NOT NULL,         -- under a shuffle of the scope's letters, exactly
    log_ratio REAL NOT NULL,        -- log((hits + smooth) / (expected + smooth))
    letters_mean REAL NOT NULL,     -- hits with the letters shuffled: mean, 5% and 95%
    letters_q05 REAL NOT NULL,
    letters_q95 REAL NOT NULL,
    letters_p REAL NOT NULL,        -- the share of letter shuffles with as many hits
    verses_mean REAL NOT NULL,      -- hits with the verses shuffled: mean
    blocks_log_ratio REAL,          -- the blocks of the rest of the Bible: mean log ratio
    PRIMARY KEY (scope, term)
);

-- Each control draw's (or block's) R: the mean over terms of the log ratio.
CREATE TABLE els_draws (
    scope TEXT NOT NULL,
    control TEXT NOT NULL,          -- letters | verses | blocks
    draw INTEGER NOT NULL,          -- from 1
    r REAL NOT NULL,
    PRIMARY KEY (scope, control, draw)
) WITHOUT ROWID;

-- Every name's SDBH name subdomains (shares of its occurrences) and the commonest.
CREATE TABLE name_kinds (
    lemma TEXT PRIMARY KEY,
    person REAL NOT NULL,
    people REAL NOT NULL,
    location REAL NOT NULL,
    landform REAL NOT NULL,
    water REAL NOT NULL,
    kind TEXT,                      -- person | people | location | landform | water
    n_verses INTEGER NOT NULL
) WITHOUT ROWID;

-- Where a book's style changes (`bsim seams`, DESIGN.md §16.12): the shift curve at every verse
-- boundary (verse_id = first verse after it) and its significant peaks.
CREATE TABLE seam_curve (
    book_id INTEGER NOT NULL,
    verse_id INTEGER PRIMARY KEY,
    shift REAL NOT NULL
);

CREATE TABLE seams (
    book_id INTEGER NOT NULL,
    verse_id INTEGER NOT NULL,
    shift REAL NOT NULL,
    threshold REAL NOT NULL,        -- the book's 95th percentile of shuffled maxima
    rank INTEGER NOT NULL,          -- 1 = the book's strongest seam
    features TEXT NOT NULL,         -- JSON [[name, label, z after - before], ...]
    PRIMARY KEY (book_id, rank)
);

-- Inner-unit structure scores (`bsim structure`, DESIGN.md §16.2); NULL = unit too small.
CREATE TABLE structure (
    unit_id TEXT PRIMARY KEY,
    unit_type TEXT NOT NULL,
    n_verses INTEGER NOT NULL,
    semantic_inclusio REAL,
    semantic_inclusio_pct REAL,
    semantic_chiasm REAL,
    semantic_chiasm_pct REAL,
    semantic_chiasm_z REAL,
    lexical_inclusio REAL,
    lexical_inclusio_pct REAL,
    lexical_chiasm REAL,
    lexical_chiasm_pct REAL,
    lexical_chiasm_z REAL,
    semantic_inclusio_q REAL,       -- Benjamini-Hochberg q within the unit type (DESIGN.md §16.14)
    semantic_chiasm_q REAL,
    lexical_inclusio_q REAL,
    lexical_chiasm_q REAL
) WITHOUT ROWID;

-- Alphabetic acrostics (`bsim acrostics`, DESIGN.md §16.15): each chapter's best chain.
CREATE TABLE acrostics (
    unit_id TEXT PRIMARY KEY,
    book_id INTEGER NOT NULL,
    granularity TEXT NOT NULL,      -- verse | colon (line unit)
    order_name TEXT NOT NULL,       -- standard | pe-ayin
    score REAL NOT NULL,            -- letters - penalty x skipped letters
    n_letters INTEGER NOT NULL,
    missing INTEGER NOT NULL,       -- letters skipped inside the chain
    first_letter TEXT NOT NULL,
    last_letter TEXT NOT NULL,
    start_vid INTEGER NOT NULL,
    end_vid INTEGER NOT NULL,
    n_lines INTEGER NOT NULL,
    p REAL NOT NULL,
    q REAL NOT NULL,
    chain TEXT NOT NULL             -- JSON [verse_id, display_idx, letter] per line
) WITHOUT ROWID;

-- Changes one book makes consistently against another (`bsim diffs`, DESIGN.md §16.16).
CREATE TABLE rewrites (
    a_book INTEGER NOT NULL,
    b_book INTEGER NOT NULL,
    op TEXT NOT NULL,               -- substitution | omitted | added
    a_key TEXT,
    b_key TEXT,
    n INTEGER NOT NULL,
    base INTEGER NOT NULL,          -- words with the key on the side the change starts from
    rate REAL,
    g2 REAL NOT NULL,
    p REAL NOT NULL,
    q REAL NOT NULL
);

-- Per book pair of parallel passages: how much and how they differ.
CREATE TABLE rewrite_profiles (
    a_book INTEGER NOT NULL,
    b_book INTEGER NOT NULL,
    verse_pairs INTEGER NOT NULL,
    a_words INTEGER NOT NULL,
    b_words INTEGER NOT NULL,
    spelling INTEGER NOT NULL,
    form INTEGER NOT NULL,
    substitution INTEGER NOT NULL,
    omitted INTEGER NOT NULL,
    added INTEGER NOT NULL,
    moved INTEGER NOT NULL,
    to_plene INTEGER NOT NULL,
    to_defective INTEGER NOT NULL,
    PRIMARY KEY (a_book, b_book)
) WITHOUT ROWID;

-- Network of echoes (`bsim network`, DESIGN.md §16.17).
CREATE TABLE network_nodes (
    unit_id TEXT PRIMARY KEY,
    unit_type TEXT NOT NULL,
    pagerank REAL NOT NULL,
    strength REAL NOT NULL,         -- sum of edge weights
    partners INTEGER NOT NULL,
    cross_book REAL NOT NULL,       -- share of the strength reaching other books
    community INTEGER NOT NULL,
    x REAL NOT NULL,                -- spring layout inside the community, 0..1
    y REAL NOT NULL
) WITHOUT ROWID;

CREATE TABLE network_edges (
    unit_type TEXT NOT NULL,
    a TEXT NOT NULL,
    b TEXT NOT NULL,
    weight REAL NOT NULL
);

CREATE TABLE network_communities (
    unit_type TEXT NOT NULL,
    community INTEGER NOT NULL,     -- 0 = largest
    size INTEGER NOT NULL,
    lemmas TEXT NOT NULL,           -- JSON label lemmas (G²)
    books TEXT NOT NULL,            -- JSON [[book_id, units], ...], most first
    PRIMARY KEY (unit_type, community)
) WITHOUT ROWID;

-- Corpus map (`bsim map`, DESIGN.md §16.4).
CREATE TABLE map_points (
    unit_id TEXT PRIMARY KEY,
    unit_type TEXT NOT NULL,
    x REAL NOT NULL,                -- t-SNE, scaled to 0..1
    y REAL NOT NULL,
    cluster INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TABLE map_clusters (
    unit_type TEXT NOT NULL,
    cluster INTEGER NOT NULL,
    size INTEGER NOT NULL,
    lemmas TEXT NOT NULL,           -- JSON list: label lemmas, strongest first
    PRIMARY KEY (unit_type, cluster)
) WITHOUT ROWID;

CREATE TABLE book_affinity (
    a_book INTEGER NOT NULL,        -- a < b
    b_book INTEGER NOT NULL,
    n_pairs INTEGER NOT NULL,       -- cross-book verse pairs within the fused top-N
    expected REAL NOT NULL,
    lift REAL NOT NULL,
    PRIMARY KEY (a_book, b_book)
) WITHOUT ROWID;

CREATE TABLE book_examples (
    a_book INTEGER NOT NULL,
    b_book INTEGER NOT NULL,
    rank INTEGER NOT NULL,
    a_vid INTEGER NOT NULL,
    b_vid INTEGER NOT NULL,
    score REAL NOT NULL,            -- fused score (best of both directions)
    PRIMARY KEY (a_book, b_book, rank)
) WITHOUT ROWID;

-- Stylometry (`bsim stylometry`, DESIGN.md §16.6).
CREATE TABLE stylo_points (
    unit_id TEXT PRIMARY KEY,       -- chapters with >= stylometry.min_words words
    x REAL NOT NULL,                -- PC1 / PC2 of the feature z-scores, scaled to 0..1
    y REAL NOT NULL,
    n_words INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TABLE stylo_delta (
    a_book INTEGER NOT NULL,        -- a < b
    b_book INTEGER NOT NULL,
    delta REAL NOT NULL,            -- Burrows' Delta (mean |z| difference)
    PRIMARY KEY (a_book, b_book)
) WITHOUT ROWID;

CREATE TABLE stylo_features (
    book_id INTEGER NOT NULL,
    side TEXT NOT NULL,             -- over | under
    rank INTEGER NOT NULL,
    feature TEXT NOT NULL,          -- lemma:<lemma> | pos:N | verb:w | article ...
    label TEXT NOT NULL,            -- Hebrew label
    rate REAL NOT NULL,             -- per word
    z REAL NOT NULL,
    PRIMARY KEY (book_id, side, rank)
) WITHOUT ROWID;

CREATE TABLE lemma_gloss (
    lemma TEXT PRIMARY KEY,
    he_lemma TEXT NOT NULL,         -- most common consonantal form, prefixes stripped
    n_words INTEGER NOT NULL,       -- occurrences in the corpus
    n_verses INTEGER NOT NULL,      -- verses containing it
    pos TEXT                        -- most common OSHB part of speech (N V A C R T P D ...)
) WITHOUT ROWID;

-- Concordance: every verse containing a content lemma.
CREATE TABLE lemma_verses (
    lemma TEXT NOT NULL,
    verse_id INTEGER NOT NULL,
    book_id INTEGER NOT NULL,
    PRIMARY KEY (lemma, verse_id)
) WITHOUT ROWID;

-- SDBH lexical semantic domains (`bsim lexicon`, §16.22); counts include the subdomains.
CREATE TABLE domains (
    code TEXT PRIMARY KEY,          -- 3 digits per level: 002001001069
    level INTEGER NOT NULL,
    parent TEXT,
    label_en TEXT NOT NULL,
    n_verses INTEGER NOT NULL,      -- verses with a content word in it
    weight REAL NOT NULL            -- content words in it (a word split over k domains counts 1/k)
) WITHOUT ROWID;

-- Domain concordance: the verses whose content words fall in a (leaf) domain.
CREATE TABLE domain_verses (
    code TEXT NOT NULL,
    verse_id INTEGER NOT NULL,
    weight REAL NOT NULL,
    PRIMARY KEY (code, verse_id)
) WITHOUT ROWID;

-- A frequent lemma's senses and uses across corpus groups (`bsim senses`, §16.23).
CREATE TABLE lemma_shifts (
    lemma TEXT PRIMARY KEY,
    n INTEGER NOT NULL,             -- occurrences compared
    groups TEXT NOT NULL,           -- JSON group -> occurrences
    k INTEGER NOT NULL,             -- contextual-use clusters
    silhouette REAL NOT NULL,
    use_mi REAL NOT NULL,           -- MI(group; use) in bits
    use_excess REAL NOT NULL,       -- ... minus its shuffled mean
    use_p REAL NOT NULL,
    use_q REAL NOT NULL,
    sense_n INTEGER NOT NULL,       -- occurrences with one SDBH meaning (of the compared ones)
    n_senses INTEGER NOT NULL,
    sense_mi REAL,                  -- NULL: fewer than two meanings to compare
    sense_excess REAL,
    sense_p REAL,
    sense_q REAL,
    nmi REAL,                       -- contextual clusters vs SDBH meanings
    nmi_null REAL
) WITHOUT ROWID;

CREATE TABLE lemma_senses (
    lemma TEXT NOT NULL,
    kind TEXT NOT NULL,             -- use (contextual cluster) | sdbh (dictionary meaning)
    sense TEXT NOT NULL,            -- cluster number or SDBH meaning id
    n INTEGER NOT NULL,
    groups TEXT NOT NULL,           -- JSON group -> occurrences
    collocates TEXT NOT NULL,       -- JSON lemmas over-represented in the cluster's verses
    examples TEXT NOT NULL,         -- JSON [verse_id, word idx]
    domains TEXT NOT NULL,          -- JSON SDBH domain codes of the meaning
    PRIMARY KEY (lemma, kind, sense)
) WITHOUT ROWID;

-- BHSA syntax (`bsim syntax`, §16.26): clauses and phrases over OSHB words (`words` = JSON idx).
CREATE TABLE clauses (
    clause INTEGER PRIMARY KEY,     -- BHSA node, in text order
    verse_id INTEGER NOT NULL,
    words TEXT NOT NULL,
    typ TEXT NOT NULL,              -- clause type: WayX, xQtX, NmCl, InfC, ...
    kind TEXT NOT NULL,             -- VC verbal | NC nominal | WP without predication
    txt TEXT NOT NULL,              -- text type with its embedding: N, NQ, ?NQQ, ...
    rela TEXT NOT NULL,             -- relation to another clause (NA: none)
    speaker TEXT,                   -- quotation: speaker lemma
    speaker_source TEXT,            -- explicit | carried | enclosing
    addressee TEXT,                 -- quotation: addressee lemma (§16.44)
    addressee_source TEXT           -- explicit | vocative | pronoun | turn
);

CREATE TABLE syntax_phrases (
    phrase INTEGER PRIMARY KEY,     -- BHSA node
    clause INTEGER NOT NULL,
    verse_id INTEGER NOT NULL,
    words TEXT NOT NULL,
    typ TEXT NOT NULL,              -- VP, NP, PP, PrNP, ...
    function TEXT NOT NULL          -- Pred, Subj, Objc, Cmpl, Adju, Time, Loca, Conj, ...
);

-- Verses built the same way: the clause-shape list (`syntax.system`), top `syntax.neighbors`.
CREATE TABLE syntax_neighbors (
    verse_id INTEGER NOT NULL,
    rank INTEGER NOT NULL,
    tgt INTEGER NOT NULL,
    score REAL NOT NULL,
    PRIMARY KEY (verse_id, rank)
) WITHOUT ROWID;

-- Narration and direct speech (analysis/speech.py): shares of words; `speakers` per book.
CREATE TABLE speech_chapters (
    unit_id TEXT PRIMARY KEY,
    book_id INTEGER NOT NULL,
    chapter INTEGER NOT NULL,
    narration REAL NOT NULL,
    speech REAL NOT NULL,
    discourse REAL NOT NULL,
    divine REAL NOT NULL,           -- speech by יהוה / אלהים / אדני
    attributed REAL NOT NULL,       -- speech with a speaker found
    n_words INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TABLE speech_books (
    book_id INTEGER PRIMARY KEY,
    narration REAL NOT NULL,
    speech REAL NOT NULL,
    discourse REAL NOT NULL,
    divine REAL NOT NULL,
    attributed REAL NOT NULL,
    n_words INTEGER NOT NULL
);

CREATE TABLE speakers (
    book_id INTEGER NOT NULL,
    lemma TEXT NOT NULL,
    n_words INTEGER NOT NULL,
    n_explicit INTEGER NOT NULL,    -- words whose introduction names the speaker itself
    PRIMARY KEY (book_id, lemma)
) WITHOUT ROWID;

-- Speaker voices (`bsim voices`, §16.28): each person's speech against the other speech of
-- their books, Burrows' Delta with a within-book label-shuffle null. key: speaker lemma | divine.
CREATE TABLE voice_speakers (
    key TEXT PRIMARY KEY,
    n_words INTEGER NOT NULL,
    n_explicit INTEGER NOT NULL,    -- words whose introduction names the speaker itself
    n_clauses INTEGER NOT NULL,
    main_book INTEGER NOT NULL,     -- the book with most of the speaker's words
    books TEXT NOT NULL,            -- JSON book ids, most words first
    delta REAL NOT NULL,            -- Delta to the same books' other attributed speech
    null_mean REAL NOT NULL,
    effect REAL NOT NULL,           -- (delta - null mean) / null sd
    p REAL NOT NULL,
    q REAL NOT NULL
) WITHOUT ROWID;

CREATE TABLE voice_features (
    key TEXT NOT NULL,
    side TEXT NOT NULL,             -- over | under
    rank INTEGER NOT NULL,
    feature TEXT NOT NULL,
    label TEXT NOT NULL,
    rate REAL NOT NULL,
    rate_ref REAL NOT NULL,
    z REAL NOT NULL,                -- (rate - rate_ref) / chapter sd
    PRIMARY KEY (key, rank)
) WITHOUT ROWID;

CREATE TABLE voice_pairs (
    a TEXT NOT NULL,                -- speaker keys, narrator, unattributed
    b TEXT NOT NULL,
    delta REAL NOT NULL,
    PRIMARY KEY (a, b)
) WITHOUT ROWID;

-- Where the text turns and where it is divided (`bsim segments`, §16.29): every gap between two
-- verses of a book (verse_id = the verse after it), its cohesion and the divisions drawn there.
CREATE TABLE segment_gaps (
    verse_id INTEGER PRIMARY KEY,
    book_id INTEGER NOT NULL,
    lex REAL NOT NULL,              -- cosine of the lemma windows on the two sides
    sem REAL NOT NULL,              -- the same over verse embeddings
    lex_depth REAL NOT NULL,        -- TextTiling depth of the drop
    sem_depth REAL NOT NULL,
    score REAL NOT NULL,            -- within-book percentile of the two depths (1 = sharpest turn)
    mam TEXT,                       -- pe | samekh: paragraph break in the MAM
    oshb TEXT,                      -- the same in the OSHB (Leningrad)
    chapter INTEGER NOT NULL,       -- 1 = a chapter starts here
    parasha INTEGER NOT NULL,
    seam INTEGER NOT NULL,          -- 1 = a style seam (§16.12)
    kind TEXT                       -- turn (unmarked) | cut (chapter in cohesive text) | quiet (break in it)
) WITHOUT ROWID;

-- The top-K gaps of a book as a segmentation against its MAM breaks / chapters (ref), with the
-- mean Pk / WindowDiff of K random gaps and the lower-tail p.
CREATE TABLE segment_books (
    book_id INTEGER NOT NULL,
    ref TEXT NOT NULL,              -- mam | chapter
    k INTEGER NOT NULL,             -- the Pk window, in verses
    pk REAL NOT NULL,
    pk_null REAL NOT NULL,
    pk_p REAL NOT NULL,
    wd REAL NOT NULL,
    wd_null REAL NOT NULL,
    wd_p REAL NOT NULL,
    PRIMARY KEY (book_id, ref)
) WITHOUT ROWID;

-- Chiasm at the small scale (`bsim mirrors`, §16.33): verses whose twice-used lemmas all nest
-- (A B C … C B A; leads with a shuffle p), and consecutive clause pairs with the same two
-- constituents in the same (parallel) or reversed (mirrored) order.
CREATE TABLE mirror_verses (
    verse_id INTEGER PRIMARY KEY,
    poetic INTEGER NOT NULL,
    n_pairs INTEGER NOT NULL,       -- nested lemma pairs
    n_words INTEGER NOT NULL,       -- lemmas used twice
    p REAL NOT NULL,
    q REAL NOT NULL,
    lemmas TEXT NOT NULL,           -- JSON: the twice-used lemmas in verse order
    idxs TEXT NOT NULL              -- JSON: their word indexes
) WITHOUT ROWID;

CREATE TABLE mirror_clauses (
    pair_id INTEGER PRIMARY KEY,
    verse_id INTEGER NOT NULL,
    poetic INTEGER NOT NULL,
    pair TEXT NOT NULL,             -- the two constituents, sorted (Objc-Pred)
    first TEXT NOT NULL,            -- the first clause's order
    second TEXT NOT NULL,
    mirrored INTEGER NOT NULL,      -- 1 = the second clause reverses it
    a_words TEXT NOT NULL,          -- JSON {function: [word idx]} of the first clause
    b_words TEXT NOT NULL
) WITHOUT ROWID;

-- Stresses per line from the te'amim (`bsim meter`, §16.37): every verse cut into lines (accent
-- spans of at most `meter.max_stresses` stresses) with the stresses of the line's two members, and
-- per chapter the falling / rising shares of its measured lines.
CREATE TABLE meter_lines (
    verse_id INTEGER NOT NULL,
    idx INTEGER NOT NULL,
    first INTEGER NOT NULL,         -- inclusive display-token span
    last INTEGER NOT NULL,
    stresses INTEGER NOT NULL,
    a INTEGER,                      -- stresses of the first / second member (NULL: no split)
    b INTEGER,
    PRIMARY KEY (verse_id, idx)
) WITHOUT ROWID;

CREATE TABLE meter_chapters (
    book_id INTEGER NOT NULL,
    chapter INTEGER NOT NULL,
    grp TEXT NOT NULL,              -- test | control | pool | poetic | prose
    n_lines INTEGER NOT NULL,       -- measured lines
    fall REAL NOT NULL,             -- share with a > b
    rise REAL NOT NULL,             -- share with a < b
    net REAL NOT NULL,              -- fall - rise
    share32 REAL NOT NULL,          -- share of 3:2 lines
    prob REAL,                      -- mean probability of parallel halves
    pct REAL,                       -- share of pool chapters with a lower net fall
    PRIMARY KEY (book_id, chapter)
) WITHOUT ROWID;

-- Root families (`bsim roots`, §16.38): each content lemma's root (Strong's derivations that pass the
-- consonant check), words of one root side by side, cognate pairs per book, and each chapter's
-- Leitworte counted by root.
CREATE TABLE lemma_roots (
    lemma TEXT PRIMARY KEY,
    strong TEXT NOT NULL,
    root TEXT NOT NULL,             -- Strong's number of the family's root (the lemma's own when alone)
    root_he TEXT NOT NULL,          -- the root's Strong's headword
    link TEXT                       -- how Strong's derives it (from, feminine of, ...); NULL for a root
) WITHOUT ROWID;

CREATE TABLE root_pairs (
    pair_id INTEGER PRIMARY KEY,
    verse_id INTEGER NOT NULL,
    book_id INTEGER NOT NULL,
    a_idx INTEGER NOT NULL,         -- word indexes, a before b
    b_idx INTEGER NOT NULL,
    root TEXT NOT NULL,
    kind TEXT NOT NULL,             -- cognate | other | inf_abs
    a_lemma TEXT NOT NULL,
    b_lemma TEXT NOT NULL
);

CREATE TABLE root_books (
    book_id INTEGER PRIMARY KEY,
    words INTEGER NOT NULL,         -- Hebrew words
    cognate INTEGER NOT NULL,       -- verb + noun of one root side by side
    expected REAL NOT NULL,         -- ... with the content words permuted within chapters
    inf_abs INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TABLE root_leitworte (
    unit_id TEXT NOT NULL,          -- a chapter
    rank INTEGER NOT NULL,
    root TEXT NOT NULL,
    count INTEGER NOT NULL,
    g2 REAL NOT NULL,
    n_words INTEGER NOT NULL,       -- Strong's numbers of the family in the chapter
    lemma_rank INTEGER,             -- best rank of any of them counted by lemma (NULL: unranked)
    hidden INTEGER NOT NULL,        -- 1 = two or more words, none in the top by lemma
    PRIMARY KEY (unit_id, rank)
) WITHOUT ROWID;

-- Phrases that come back inside a passage (`bsim refrains`, §16.40): refrain_id 1 = the strongest
-- burst; strongest = the strongest refrain of its group sharing a verse (the tests' sample).
CREATE TABLE refrains (
    refrain_id INTEGER PRIMARY KEY,
    book_id INTEGER NOT NULL,
    k INTEGER NOT NULL,             -- verses holding it
    first_vid INTEGER NOT NULL,
    last_vid INTEGER NOT NULL,
    n_tokens INTEGER NOT NULL,      -- lemmas of the phrase (prefixes dropped)
    p REAL NOT NULL,                -- burst: Poisson chance of k verses in its span at the seed's book rate
    q REAL NOT NULL,                -- false discovery rate against verse orders shuffled within books
    cv REAL NOT NULL,               -- coefficient of variation of the gaps between its verses
    regular_p REAL,                 -- random placements as even (NULL: too few to test)
    turn REAL,                      -- mean of each verse's sharper neighbouring gap score (§16.29)
    strongest INTEGER NOT NULL,
    known TEXT,                     -- the refrain of `refrains.known` it is
    text TEXT NOT NULL,             -- its first occurrence, pointed
    lemmas TEXT NOT NULL
);

CREATE TABLE refrain_verses (
    refrain_id INTEGER NOT NULL,
    verse_id INTEGER NOT NULL,
    first INTEGER NOT NULL,         -- display tokens of the phrase, inclusive
    last INTEGER NOT NULL,
    PRIMARY KEY (refrain_id, verse_id)
) WITHOUT ROWID;

-- The form of each psalm (`bsim psalms`, §16.42): Gunkel's genre (NULL: mixed or disputed, left
-- out), its Ward cluster of the form features (per word), and its turn: the split where the mood
-- rate (praise - distress words per word) rises most, with p against shuffled verse orders.
CREATE TABLE psalms (
    unit_id TEXT PRIMARY KEY,
    chapter INTEGER NOT NULL,
    genre TEXT,
    cluster INTEGER NOT NULL,
    words INTEGER NOT NULL,         -- without the superscription
    first_singular REAL NOT NULL,
    first_plural REAL NOT NULL,
    second REAL NOT NULL,
    imperative REAL NOT NULL,
    imperative_plural REAL NOT NULL,
    question REAL NOT NULL,
    distress REAL NOT NULL,
    praise REAL NOT NULL,
    turn_vid INTEGER,               -- first verse after the turn (NULL: too short)
    turn_verse INTEGER,
    turn_stat REAL,                 -- mood rate after - before
    turn_p REAL,
    before REAL,
    after REAL
) WITHOUT ROWID;

CREATE TABLE psalm_verses (
    verse_id INTEGER PRIMARY KEY,
    unit_id TEXT NOT NULL,
    verse INTEGER NOT NULL,
    words INTEGER NOT NULL,         -- without the superscription
    distress INTEGER NOT NULL,      -- words in the `psalms.distress` domains
    praise INTEGER NOT NULL
);

-- An unsupervised P / non-P split of Genesis-Numbers (`bsim pentateuch`, §16.43): each verse's side
-- (P-like: the side holding most of Leviticus), its smoothed probability and the reference.
CREATE TABLE pentateuch_verses (
    verse_id INTEGER PRIMARY KEY,
    side TEXT NOT NULL,             -- P | nonP
    prob REAL NOT NULL,             -- of the P-like side, smoothed over neighbouring verses
    reference TEXT,                 -- P | nonP (NULL: unassigned)
    core INTEGER NOT NULL           -- trained step 2 (a core chunk of step 1)
);

CREATE TABLE pentateuch_chapters (
    unit_id TEXT PRIMARY KEY,
    book_id INTEGER NOT NULL,
    chapter INTEGER NOT NULL,
    verses INTEGER NOT NULL,
    p_like REAL NOT NULL,           -- share of its verses on the P-like side
    assigned INTEGER NOT NULL,      -- verses with a reference label
    p_ref REAL                      -- share of those the reference calls P
) WITHOUT ROWID;

-- Rare words two passages share over a few verses (`bsim allusions`, §16.32): window pairs with the
-- null-ratio q of a within-chapter verse shuffle; known = already a fused neighbour or a sequence.
CREATE TABLE allusions (
    allusion_id INTEGER PRIMARY KEY,
    a_start INTEGER NOT NULL,
    a_end INTEGER NOT NULL,
    b_start INTEGER NOT NULL,
    b_end INTEGER NOT NULL,
    a_book INTEGER NOT NULL,
    b_book INTEGER NOT NULL,
    n_shared INTEGER NOT NULL,      -- rare lemmas shared
    score REAL NOT NULL,            -- their idf sum
    q REAL NOT NULL,
    known INTEGER NOT NULL,
    lemmas TEXT NOT NULL            -- JSON [[lemma, form], ...], rarest first
) WITHOUT ROWID;

-- A direction on the cross-book chapter echoes (`bsim echoes`, §16.36): a earlier in the canon;
-- direction +1 = b echoes a, -1 = a echoes b, 0 = undecided; basis = the layer that decided it.
CREATE TABLE echo_edges (
    edge_id INTEGER PRIMARY KEY,
    a TEXT NOT NULL,                -- chapter unit ids
    b TEXT NOT NULL,
    a_book INTEGER NOT NULL,
    b_book INTEGER NOT NULL,
    a_start INTEGER NOT NULL,
    a_end INTEGER NOT NULL,
    b_start INTEGER NOT NULL,
    b_end INTEGER NOT NULL,
    weight REAL NOT NULL,           -- network edge weight (explicit_weight when only cited / borrowed)
    n_cited INTEGER NOT NULL,       -- resolved citations from b into a
    borrowed INTEGER NOT NULL,      -- direction of the decided parallel sequences over the pair
    gap REAL,                       -- late-profile score of b minus a (NULL: a side out of domain)
    language INTEGER,               -- the gap's vote (0: under language_gap)
    direction INTEGER NOT NULL,
    basis TEXT NOT NULL             -- cited | borrowed | language | conflict | none
) WITHOUT ROWID;

-- Directed pairs per (source book, echoing book) and deciding layer.
CREATE TABLE echo_books (
    src_book INTEGER NOT NULL,
    dst_book INTEGER NOT NULL,
    cited INTEGER NOT NULL,
    borrowed INTEGER NOT NULL,
    language INTEGER NOT NULL,
    PRIMARY KEY (src_book, dst_book)
) WITHOUT ROWID;

-- Per chapter: directed pairs it is the source (lends) or the echo (borrows) of.
CREATE TABLE echo_chapters (
    unit_id TEXT PRIMARY KEY,
    book_id INTEGER NOT NULL,
    lends INTEGER NOT NULL,
    borrows INTEGER NOT NULL,
    lends_explicit INTEGER NOT NULL,    -- cited or borrowed only
    borrows_explicit INTEGER NOT NULL
) WITHOUT ROWID;

-- Verses that say they quote or fulfil another (`bsim citations`, §16.31): the formula, the best
-- source and whether BM25 alone and cosine alone agree on it (resolved).
CREATE TABLE citations (
    cite_id INTEGER PRIMARY KEY,
    family TEXT NOT NULL,           -- written | word | command
    verse_id INTEGER NOT NULL,
    book_id INTEGER NOT NULL,
    formula TEXT NOT NULL,          -- the matched words (consonantal)
    target_vid INTEGER,             -- the best source
    target_book INTEGER,
    score REAL,                     -- mean z of BM25 and cosine over the allowed verses
    pct REAL,                       -- share of random verses' best scores below it
    resolved INTEGER NOT NULL,      -- 1 = BM25 and cosine agree on the source
    candidates TEXT NOT NULL,       -- JSON [[verse_id, score], ...], best first
    gold TEXT,                      -- JSON [[first, last], ...]: the sources scholarship names
    gold_rank INTEGER               -- rank of the first candidate near a named source
) WITHOUT ROWID;

CREATE TABLE citation_books (
    book_id INTEGER NOT NULL,       -- the citing book
    target_book INTEGER NOT NULL,   -- the cited book
    n INTEGER NOT NULL,             -- resolved citations
    PRIMARY KEY (book_id, target_book)
) WITHOUT ROWID;

-- What is written against what is read (`bsim ketiv`, §16.30): every ketiv / qere of the OSHB.
-- pos: index in the verse's words (the qere reading) of the first read word.
CREATE TABLE kq_pairs (
    kq_id INTEGER PRIMARY KEY,
    verse_id INTEGER NOT NULL,
    book_id INTEGER NOT NULL,
    pos INTEGER NOT NULL,
    n_ketiv INTEGER NOT NULL,       -- written words (0: read, not written)
    n_qere INTEGER NOT NULL,        -- read words (0: written, not read)
    ketiv TEXT NOT NULL,            -- as written (unpointed)
    qere TEXT NOT NULL,             -- as read (pointed)
    ketiv_c TEXT NOT NULL,          -- consonants, final forms folded
    qere_c TEXT NOT NULL,
    ketiv_lemma TEXT NOT NULL,
    qere_lemma TEXT NOT NULL,
    ketiv_morph TEXT NOT NULL,
    qere_morph TEXT NOT NULL,
    cls TEXT NOT NULL,              -- vowel_letter | swap | vowel_position | metathesis | division | qere_only | ketiv_only | same_letters | other
    fuller TEXT,                    -- vowel_letter: ketiv | qere, the side with more letters
    letters TEXT,                   -- swap: ketiv letter > qere letter
    grammar TEXT,                   -- spelling | form | word
    features TEXT NOT NULL,         -- JSON: the inflection features that differ, "number s>p"
    euphemism INTEGER NOT NULL,
    parallel TEXT,                  -- qere | ketiv | neither: what an aligned parallel writes
    partner_vid INTEGER,
    partner_form TEXT
) WITHOUT ROWID;

CREATE TABLE kq_letters (
    pair TEXT PRIMARY KEY,          -- two letters, sorted
    n INTEGER NOT NULL,             -- one-letter swaps between them
    expected REAL NOT NULL,         -- from the letter frequencies of the text
    ratio REAL,
    p REAL NOT NULL,
    q REAL NOT NULL,
    lookalike INTEGER NOT NULL      -- in `ketiv.lookalike`
) WITHOUT ROWID;

CREATE TABLE kq_books (
    book_id INTEGER PRIMARY KEY,
    n INTEGER NOT NULL,
    words INTEGER NOT NULL,
    rate REAL NOT NULL,             -- per 1,000 words
    vowel_letter INTEGER NOT NULL,
    ketiv_fuller REAL,              -- share of vowel-letter pairs where the ketiv is fuller
    swap INTEGER NOT NULL,
    division INTEGER NOT NULL,      -- division, qere only, ketiv only
    other_cls INTEGER NOT NULL,
    form INTEGER NOT NULL,          -- same lemma, another form
    word INTEGER NOT NULL           -- another lemma
) WITHOUT ROWID;

-- Which side of a parallel looks like the borrower (`bsim borrowing`, §16.27). A = earlier in
-- the canon; a sign > 0 says B looks later. direction: a_to_b | b_to_a | unclear.
CREATE TABLE borrowing_sequences (
    seq_id INTEGER PRIMARY KEY,
    a_book INTEGER NOT NULL,
    b_book INTEGER NOT NULL,
    a_start INTEGER NOT NULL,
    a_end INTEGER NOT NULL,
    b_start INTEGER NOT NULL,
    b_end INTEGER NOT NULL,
    n_pairs INTEGER NOT NULL,
    language REAL NOT NULL,
    spelling REAL,                  -- NULL: too few spelling changes
    smoothing REAL,
    expansion REAL,
    n_spelling INTEGER NOT NULL,
    n_substitution INTEGER NOT NULL,
    known TEXT,                     -- the accepted direction, for the check pairs
    votes INTEGER NOT NULL,         -- sum of the used signs' votes
    n_votes INTEGER NOT NULL,
    direction TEXT NOT NULL
);

CREATE TABLE borrowing_books (
    a_book INTEGER NOT NULL,
    b_book INTEGER NOT NULL,
    sequences INTEGER NOT NULL,
    n_pairs INTEGER NOT NULL,
    votes INTEGER NOT NULL,
    a_to_b INTEGER NOT NULL,        -- sequences voted each way
    b_to_a INTEGER NOT NULL,
    known TEXT,
    direction TEXT NOT NULL,
    PRIMARY KEY (a_book, b_book)
) WITHOUT ROWID;

-- Late Biblical Hebrew profile (`bsim dating`, §16.24): feature rates and the model's score.
CREATE TABLE dating_chapters (
    unit_id TEXT PRIMARY KEY,       -- the chapter unit
    book_id INTEGER NOT NULL,
    chapter INTEGER NOT NULL,
    n_words INTEGER NOT NULL,       -- Hebrew words (Aramaic left out)
    role TEXT NOT NULL,             -- early | late (training books, scored held out) | scored
    out_of_domain INTEGER NOT NULL, -- poetry: the model is calibrated on prose
    lbh_lexemes REAL NOT NULL,
    anokhi REAL NOT NULL,
    inf_abs REAL NOT NULL,
    et_suffix REAL NOT NULL,
    directional_he REAL NOT NULL,
    cohortative_wayyiqtol REAL NOT NULL,
    david_plene REAL NOT NULL,
    yah_short REAL NOT NULL,        -- the short ‑יה of names built on God's name (§16.90); stored, not in the model unless dating.features has it
    plene_share REAL NOT NULL,      -- full spellings among the forms written two ways (§16.95); stored, not in the model unless dating.features has it
    score REAL,                     -- NULL: too few Hebrew words
    drivers TEXT NOT NULL           -- JSON features pushing the score up most
) WITHOUT ROWID;

CREATE TABLE dating_books (
    book_id INTEGER PRIMARY KEY,
    role TEXT NOT NULL,
    out_of_domain INTEGER NOT NULL,
    n_chapters INTEGER NOT NULL,    -- chapters scored
    score REAL,                     -- mean chapter score
    low REAL,                       -- 10th / 90th chapter percentiles
    high REAL,
    lbh_lexemes REAL NOT NULL,
    anokhi REAL NOT NULL,
    inf_abs REAL NOT NULL,
    et_suffix REAL NOT NULL,
    directional_he REAL NOT NULL,
    cohortative_wayyiqtol REAL NOT NULL,
    david_plene REAL NOT NULL,
    yah_short REAL NOT NULL,
    plene_share REAL NOT NULL
);

-- Personal names built on God's name (`bsim theophoric`, §16.90): each name's forms, and per book.
CREATE TABLE theophoric_names (
    lemma TEXT PRIMARY KEY,         -- Strong's key (entities.lemma)
    he TEXT NOT NULL,
    divine TEXT NOT NULL,           -- yah | el
    n INTEGER NOT NULL,             -- occurrences with a form
    yahu INTEGER NOT NULL,          -- ending ‑יהו
    yah INTEGER NOT NULL,           -- ending ‑יה
    yeho INTEGER NOT NULL,          -- opening יהו‑
    yo INTEGER NOT NULL,            -- opening יו‑
    el_first INTEGER NOT NULL,      -- אל‑
    el_last INTEGER NOT NULL        -- ‑אל
) WITHOUT ROWID;

CREATE TABLE theophoric_books (
    book_id INTEGER PRIMARY KEY,
    yahu INTEGER NOT NULL,
    yah INTEGER NOT NULL,
    yeho INTEGER NOT NULL,
    yo INTEGER NOT NULL,
    el_first INTEGER NOT NULL,
    el_last INTEGER NOT NULL
);

-- Who speaks to whom (`bsim dialogue`, §16.44): per book, speaker -> addressee (the divine names are
-- one party, `divine`), and exchanges: runs of narrated turns between two parties.
CREATE TABLE dialogue_pairs (
    book_id INTEGER NOT NULL,
    speaker TEXT NOT NULL,          -- lemma, or `divine`
    addressee TEXT NOT NULL,
    n_quotes INTEGER NOT NULL,
    n_words INTEGER NOT NULL,
    n_reliable INTEGER NOT NULL,    -- quotations whose addressee is explicit or a vocative
    PRIMARY KEY (book_id, speaker, addressee)
) WITHOUT ROWID;

CREATE TABLE dialogue_exchanges (
    exchange INTEGER PRIMARY KEY,
    book_id INTEGER NOT NULL,
    chapter INTEGER NOT NULL,
    verse_id INTEGER NOT NULL,      -- first verse
    last_verse_id INTEGER NOT NULL,
    a TEXT NOT NULL,                -- who opens (lemma or `divine`)
    b TEXT NOT NULL,
    a_rank INTEGER NOT NULL,        -- 2 God, 1 a king, 0 anyone else
    b_rank INTEGER NOT NULL,
    turns INTEGER NOT NULL,
    a_turns INTEGER NOT NULL,
    a_words INTEGER NOT NULL,
    b_words INTEGER NOT NULL,
    last TEXT NOT NULL              -- who speaks last
);

-- Graded numerical sayings and lists (`bsim forms`, §16.45): a saying is a verse with a number and
-- the next a few words on (שלשה … וארבעה); a list a run of verses shaped alike.
CREATE TABLE forms_sayings (
    verse_id INTEGER PRIMARY KEY,
    book_id INTEGER NOT NULL,
    n_pairs INTEGER NOT NULL,       -- graded pairs in the verse
    steps TEXT NOT NULL,            -- e.g. "3 / 4"
    prob REAL,                      -- probability of parallel halves (§16.9)
    known TEXT                      -- the saying of `forms.known` it is
);

CREATE TABLE forms_pairs (
    verse_id INTEGER NOT NULL,
    a_tok INTEGER,                  -- display tokens of the two numbers
    b_tok INTEGER,
    a_value INTEGER NOT NULL,
    b_value INTEGER NOT NULL
);

CREATE TABLE forms_lists (
    list_id INTEGER PRIMARY KEY,
    book_id INTEGER NOT NULL,
    first_vid INTEGER NOT NULL,
    last_vid INTEGER NOT NULL,
    n_like INTEGER NOT NULL,        -- list-like verses in the run
    likeness REAL NOT NULL,         -- mean best cosine of word shapes with a neighbour
    kind TEXT NOT NULL,             -- genealogy | itinerary | census | offering | kings | names | other
    known TEXT                      -- the list of `forms.lists.known` it is part of
);

CREATE TABLE forms_books (
    book_id INTEGER PRIMARY KEY,
    numbers INTEGER NOT NULL,       -- number words
    free INTEGER NOT NULL,          -- ... not part of a compound number
    sayings INTEGER NOT NULL,
    lists INTEGER NOT NULL,
    list_verses INTEGER NOT NULL
);

-- letter values (`bsim gematria`, §16.53): standard, mispar gadol, ordinal, katan
CREATE TABLE gematria_forms (
    form TEXT PRIMARY KEY,          -- a word of the MAM text as shown (qere), consonants only
    standard INTEGER NOT NULL,
    gadol INTEGER NOT NULL,
    ordinal INTEGER NOT NULL,
    katan INTEGER NOT NULL,
    n_words INTEGER NOT NULL,
    n_verses INTEGER NOT NULL,
    verses TEXT NOT NULL            -- JSON: its first verse ids (`gematria.form_verses`)
) WITHOUT ROWID;

CREATE TABLE gematria_lemmas (
    lemma TEXT PRIMARY KEY,
    he TEXT NOT NULL,               -- the form valued: Strong's headword, else the commonest form
    source TEXT NOT NULL,           -- strong | form
    standard INTEGER NOT NULL,
    gadol INTEGER NOT NULL,
    ordinal INTEGER NOT NULL,
    katan INTEGER NOT NULL,
    n_words INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TABLE gematria_verses (
    verse_id INTEGER PRIMARY KEY,
    book_id INTEGER NOT NULL,
    standard INTEGER NOT NULL,
    gadol INTEGER NOT NULL,
    ordinal INTEGER NOT NULL,
    katan INTEGER NOT NULL,
    n_letters INTEGER NOT NULL,
    n_words INTEGER NOT NULL
);

-- do equal letter values link related words? (`bsim gematria-links`, §16.59): every pair of
-- lemmas of equal value with how related they are
CREATE TABLE gematria_pairs (
    a TEXT NOT NULL,                -- lemmas (a < b)
    b TEXT NOT NULL,
    value INTEGER NOT NULL,         -- `gematria_links.system`
    same_letters INTEGER NOT NULL,  -- spelled with the same letters (left out of the test)
    domains REAL NOT NULL,          -- cosine of their SDBH domain profiles
    root INTEGER NOT NULL,          -- one root family
    vector REAL NOT NULL,           -- cosine of their BEREL vectors
    PRIMARY KEY (a, b)
) WITHOUT ROWID;
CREATE INDEX gematria_pairs_value ON gematria_pairs (value);

-- names hidden by a letter swap (`bsim ciphers`, §16.54)
CREATE TABLE cipher_hits (
    hit_id INTEGER PRIMARY KEY,
    cipher TEXT NOT NULL,           -- atbash | albam
    verse_id INTEGER NOT NULL,
    book_id INTEGER NOT NULL,
    first_tok INTEGER NOT NULL,     -- display tokens of the span (one word, or two read as one)
    last_tok INTEGER NOT NULL,
    span TEXT NOT NULL,             -- as written, consonants
    letters TEXT NOT NULL,          -- the letters swapped (finals folded)
    reads TEXT NOT NULL,            -- the name it reads as, as the text writes it
    name_lemma TEXT NOT NULL,
    known TEXT                      -- the case of `ciphers.known` it is
);

CREATE TABLE cipher_chapters (
    cipher TEXT NOT NULL,
    unit_id TEXT NOT NULL,          -- a chapter with a hit
    book_id INTEGER NOT NULL,
    hits INTEGER NOT NULL,
    expected REAL NOT NULL,         -- mean hits of the random pairings
    p REAL NOT NULL,                -- share of random pairings with as many
    q REAL NOT NULL,                -- BH over all chapters
    PRIMARY KEY (cipher, unit_id)
) WITHOUT ROWID;

-- the Masorah's counts on our text (`bsim masorah`, §16.55)
CREATE TABLE masorah_middles (
    claim INTEGER NOT NULL,         -- its place in `masorah.middles`
    span TEXT NOT NULL,             -- a book, or Torah / Prophets / Writings
    unit TEXT NOT NULL,             -- letter | word | verse
    text TEXT,                      -- ketiv | qere (NULL for verses)
    source TEXT NOT NULL,           -- masorah | talmud | soferim
    ref TEXT NOT NULL,
    holds INTEGER NOT NULL,         -- within `masorah.tolerance` units of ours
    trad_vid INTEGER NOT NULL,
    trad_tok INTEGER,               -- display token of its word (-1: not shown)
    trad_word TEXT,                 -- the word(s) as written in this text
    trad_letter INTEGER,            -- which letter of the word (from 1)
    mid_tok INTEGER,                -- our middle: display token of its word (-1: not shown)
    mid_word TEXT,
    mid_letter INTEGER,
    n INTEGER NOT NULL,             -- units in the span
    trad_pos REAL NOT NULL,         -- from 0
    mid_pos REAL NOT NULL,          -- (n - 1) / 2
    distance REAL NOT NULL,         -- trad_pos - mid_pos
    mid_vid INTEGER NOT NULL,       -- the verse of our middle (of its first unit when n is even)
    verses_apart INTEGER NOT NULL   -- trad_vid - mid_vid
);

CREATE TABLE masorah_totals (
    scope TEXT NOT NULL,            -- book (the Masorah's book) | section
    name TEXT,                      -- a book group or section (NULL: one of our books)
    first_book INTEGER NOT NULL,
    last_book INTEGER NOT NULL,
    unit TEXT NOT NULL,             -- verses | words | letters
    text TEXT,                      -- ketiv | qere (NULL for verses)
    source TEXT NOT NULL,           -- masorah | talmud | printed
    tradition INTEGER NOT NULL,
    ours INTEGER NOT NULL,
    diff INTEGER NOT NULL,          -- ours - tradition
    book_sum INTEGER,               -- sections: the Masorah's totals of its books, added
    reason TEXT,                    -- why ours differs (a code of `masorah.books`)
    ref TEXT,                       -- the verses it concerns
    ref_first INTEGER,
    ref_last INTEGER,
    also TEXT NOT NULL              -- JSON: other totals the manuscripts give
);

CREATE TABLE masorah_books (
    book_id INTEGER PRIMARY KEY,
    verses INTEGER NOT NULL,
    words_ketiv INTEGER NOT NULL,
    words_qere INTEGER NOT NULL,
    letters_ketiv INTEGER NOT NULL,
    letters_qere INTEGER NOT NULL
);

-- the divine names across the canon (`bsim divine`, §16.65); one column per name of `divine.names`
CREATE TABLE divine_chapters (
    unit_id TEXT PRIMARY KEY,
    book_id INTEGER NOT NULL,
    chapter INTEGER NOT NULL,
    words INTEGER NOT NULL,
    yhwh INTEGER NOT NULL,
    elohim INTEGER NOT NULL,
    adonai INTEGER NOT NULL,
    el INTEGER NOT NULL,
    eloah INTEGER NOT NULL,
    shaddai INTEGER NOT NULL,
    yah INTEGER NOT NULL,
    elyon INTEGER NOT NULL,
    tsevaot INTEGER NOT NULL,
    share REAL,                     -- יהוה among יהוה and אלהים (`divine.measure`); NULL without either
    part INTEGER                    -- 1-3: the part of its book's split; NULL when the book is not split
) WITHOUT ROWID;

CREATE TABLE divine_books (
    book_id INTEGER PRIMARY KEY,
    chapters INTEGER NOT NULL,
    words INTEGER NOT NULL,
    yhwh INTEGER NOT NULL,
    elohim INTEGER NOT NULL,
    adonai INTEGER NOT NULL,
    el INTEGER NOT NULL,
    eloah INTEGER NOT NULL,
    shaddai INTEGER NOT NULL,
    yah INTEGER NOT NULL,
    elyon INTEGER NOT NULL,
    tsevaot INTEGER NOT NULL,
    share REAL,
    split INTEGER NOT NULL,         -- 1: enough names and chapters to be split in three parts
    cut1 INTEGER,                   -- first chapter of the second part
    cut2 INTEGER,                   -- first chapter of the third part
    share1 REAL,
    share2 REAL,
    share3 REAL,
    gain REAL,                      -- log-likelihood of the three parts' rates over one rate
    p REAL,                         -- against the same split of the chapters shuffled
    q REAL                          -- BH over the books split
);

CREATE TABLE divine_pairs (
    pair INTEGER NOT NULL,          -- index into `divine.doubled`
    e_vid INTEGER,                  -- the side inside the Elohistic Psalter (NULL: no word aligned)
    e_idx INTEGER,
    e_word TEXT,
    e_name TEXT,
    y_vid INTEGER,
    y_idx INTEGER,
    y_word TEXT,
    y_name TEXT,
    kind TEXT NOT NULL              -- e_ward | y_ward | same | other
);

CREATE TABLE divine_words (
    verse_id INTEGER NOT NULL,
    idx INTEGER NOT NULL,           -- words.idx
    book_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    PRIMARY KEY (verse_id, idx)
) WITHOUT ROWID;

-- names given in the text and the words that explain them (`bsim etiologies`, §16.66)
CREATE TABLE etiologies (
    naming INTEGER PRIMARY KEY,     -- canon order
    verse_id INTEGER NOT NULL,
    book_id INTEGER NOT NULL,
    name TEXT NOT NULL,             -- consonantal, the words of a multi-word name space-separated
    kind TEXT NOT NULL,             -- person | place
    name_idx INTEGER NOT NULL,      -- words.idx of its first word
    name_len INTEGER NOT NULL,
    name_first INTEGER,             -- display tokens of the name
    name_last INTEGER,
    echo_idx INTEGER,               -- words.idx of the explanation word that echoes it best (NULL: none)
    echo_word TEXT,
    echo_disp INTEGER,
    words INTEGER NOT NULL,         -- explanation words in the verse
    score REAL NOT NULL,            -- share of a name word's consonants in order in one explanation word
    chance REAL,                    -- the name's mean echo with the other namings' explanations
    rank_p REAL,                    -- its own explanation's rank among all of them (ties against it)
    p REAL,                         -- its echo against random verses without a naming
    q REAL,                         -- BH over the namings (of p)
    known INTEGER NOT NULL          -- 1: one of `etiologies.known`
);

-- resumptive repetition: a clause repeated after a block (`bsim brackets`, §16.67)
CREATE TABLE brackets (
    bracket INTEGER PRIMARY KEY,    -- canon order of the first verse
    book_id INTEGER NOT NULL,
    a INTEGER NOT NULL,             -- verse_id of the first
    b INTEGER NOT NULL,             -- verse_id of the repeat
    n_between INTEGER NOT NULL,     -- verses between
    score REAL NOT NULL,            -- Smith-Waterman score of the repeated clause
    n_tokens INTEGER NOT NULL,
    a_words TEXT NOT NULL,          -- words.idx of the aligned words, JSON
    b_words TEXT NOT NULL,
    a_disp TEXT NOT NULL,           -- their display tokens, JSON
    b_disp TEXT NOT NULL,
    lex REAL NOT NULL,              -- bracket score, lexical: cos(before, after) - cos(block, before + after)
    sem REAL NOT NULL,              -- ... semantic
    insertion REAL NOT NULL,        -- their mean
    p REAL NOT NULL,                -- against random brackets of the same span in the book
    q REAL,                         -- BH over the brackets
    known INTEGER NOT NULL          -- 1: one of `brackets.known`
);

-- retold speech: a passage told again, word by word (`bsim retold`, §16.68)
CREATE TABLE retold_pairs (
    pair INTEGER PRIMARY KEY,
    book_id INTEGER NOT NULL,
    grp TEXT NOT NULL,              -- retold | repeated | carried | told | narrated | unclear
    src_first INTEGER NOT NULL,     -- verse ids of the source span
    src_last INTEGER NOT NULL,
    src_unit INTEGER NOT NULL,      -- its teller's quotation (-1: the narrator)
    src_teller TEXT,                -- the speaker's lemma, or divine (NULL: the narrator or not known)
    later_first INTEGER NOT NULL,   -- ... of the retelling
    later_last INTEGER NOT NULL,
    later_unit INTEGER NOT NULL,
    later_teller TEXT,
    n_tokens INTEGER NOT NULL,      -- content tokens aligned
    score REAL NOT NULL,
    n_ops INTEGER NOT NULL,         -- word positions of the word-by-word diff
    n_changed INTEGER NOT NULL,     -- substituted, omitted, added or moved
    rate REAL NOT NULL,
    same INTEGER NOT NULL,
    spelling INTEGER NOT NULL,
    form INTEGER NOT NULL,
    substitution INTEGER NOT NULL,
    omitted INTEGER NOT NULL,
    added INTEGER NOT NULL,
    moved INTEGER NOT NULL,
    known INTEGER NOT NULL          -- 1: one of `retold.known`
);

CREATE TABLE retold_marks (
    pair INTEGER NOT NULL,
    side TEXT NOT NULL,             -- a: the source, b: the retelling
    verse_id INTEGER NOT NULL,
    display_idx INTEGER NOT NULL,
    op TEXT NOT NULL                -- spelling | form | substitution | omitted | added | moved
);

-- each parasha's haftarah against the Prophets (`bsim haftarot`, §16.69; Hebcal leyning, BSD 2-Clause)
CREATE TABLE haftarot (
    parasha TEXT PRIMARY KEY,       -- unit id
    num INTEGER NOT NULL,           -- its order
    name TEXT NOT NULL,             -- Hebcal's name
    theme TEXT,                     -- admonition | consolation: fixed by the calendar (NULL: chosen for the parasha)
    haft TEXT NOT NULL,             -- the Ashkenazi haftarah, refs (+ joins parts)
    seph TEXT,                      -- the Sephardi, where it differs
    chapters TEXT NOT NULL,         -- JSON: the chapter units holding the haftarah
    rank_lexical INTEGER NOT NULL,  -- the best rank of its chapters among the Prophets' chapters
    rank_semantic INTEGER NOT NULL,
    rank_fused INTEGER NOT NULL,
    pct REAL NOT NULL,              -- rank percentile in the claim's mode (0: first)
    known INTEGER NOT NULL          -- 1: one of `haftarot.known`
);

CREATE TABLE haftarah_lists (
    parasha TEXT NOT NULL,
    rank INTEGER NOT NULL,          -- fused
    chapter TEXT NOT NULL,          -- unit id
    fused REAL NOT NULL,
    lex_rank INTEGER NOT NULL,
    sem_rank INTEGER NOT NULL,
    haftarah INTEGER NOT NULL,      -- 1: holds the haftarah
    PRIMARY KEY (parasha, rank)
) WITHOUT ROWID;

-- the text's own dates (`bsim chronology`, §16.70)
CREATE TABLE chronology_events (
    seq INTEGER PRIMARY KEY,        -- the order of `chronology.events`
    event TEXT NOT NULL,            -- a person's id (birth), `<id>.death`, or an event (flood, exodus, ...)
    name TEXT,                      -- the person's name in Hebrew
    from_event TEXT,                -- counted from (NULL: Adam, year 0)
    verse_id INTEGER,               -- the verse whose number is added
    value INTEGER,                  -- the number read there
    sign INTEGER NOT NULL,          -- 1: added; -1: taken away
    year INTEGER NOT NULL,          -- from Adam, this way
    used INTEGER NOT NULL,          -- 1: the event's first way (its year); 0: a check
    conflict INTEGER NOT NULL,      -- 1: a check giving another year
    tok_first INTEGER,              -- the number's display tokens
    tok_last INTEGER
);

CREATE TABLE chronology_kings (
    king TEXT PRIMARY KEY,
    name TEXT NOT NULL,             -- Hebrew
    kingdom TEXT NOT NULL,          -- judah | israel
    seq INTEGER NOT NULL,           -- order within the kingdom
    verse_id INTEGER NOT NULL,      -- the first verse of the regnal formula
    reign INTEGER NOT NULL,         -- years (0 with short)
    short INTEGER NOT NULL,         -- 1: days or months
    start INTEGER NOT NULL,         -- year 1 of the reign, counted from the division (the kingdom's rule)
    am INTEGER NOT NULL             -- the same from Adam
);

CREATE TABLE chronology_syncs (
    seq INTEGER PRIMARY KEY,        -- the text's order
    king TEXT NOT NULL,             -- who became king
    of TEXT NOT NULL,               -- in a year of this king of the other kingdom
    verse_id INTEGER NOT NULL,
    year INTEGER NOT NULL,          -- that year (N)
    t_judah INTEGER NOT NULL,       -- the moment in Judah's count from the division
    t_israel INTEGER NOT NULL,      -- ... in Israel's
    agrees INTEGER                  -- the interval since the one before: the same years in both counts (NULL: the first)
);

CREATE TABLE chronology_numbers (
    verse_id INTEGER NOT NULL,      -- a year number of `chronology.digits.chapter` (Gen 5)
    value INTEGER NOT NULL,
    tok_first INTEGER,
    tok_last INTEGER
);

-- the narrative frameworks of Judges and Kings (`bsim frameworks`, §16.71)
CREATE TABLE frameworks_episodes (
    episode TEXT PRIMARY KEY,
    judge TEXT NOT NULL,            -- Hebrew
    seq INTEGER NOT NULL,           -- book order
    first_vid INTEGER NOT NULL,
    last_vid INTEGER NOT NULL,
    n_slots INTEGER NOT NULL,       -- the cycle's slots present
    share REAL NOT NULL
);

CREATE TABLE frameworks_slots (
    episode TEXT NOT NULL,
    slot TEXT NOT NULL,             -- evil | oppression | years | cry | deliverer | rest
    verse_id INTEGER,               -- where it is found (NULL: absent)
    PRIMARY KEY (episode, slot)
) WITHOUT ROWID;

CREATE TABLE frameworks_kings (
    king TEXT PRIMARY KEY,
    name TEXT NOT NULL,             -- Hebrew
    kingdom TEXT NOT NULL,          -- judah | israel
    seq INTEGER NOT NULL,           -- the order of the formulas in the text
    first_vid INTEGER NOT NULL,     -- the section: the formula to the next king's
    last_vid INTEGER NOT NULL,
    verdict TEXT,                   -- good | bad (NULL: none found)
    verdict_vid INTEGER,
    age INTEGER,                    -- the verse of each regnal slot (NULL: absent)
    mother INTEGER,
    high_places INTEGER,
    jeroboam INTEGER,
    burial INTEGER
);

-- fixed word pairs and their order (`bsim binomials`, §16.72)
CREATE TABLE binomials (
    pair TEXT PRIMARY KEY,          -- the two lemmas, sorted, joined by +
    first TEXT NOT NULL,            -- the lemma first in the pair's own (commoner) order
    second TEXT NOT NULL,
    first_form TEXT NOT NULL,       -- consonantal, the commonest form as written (prefixes off)
    second_form TEXT NOT NULL,
    kind TEXT NOT NULL,             -- noun | name | adjective
    n INTEGER NOT NULL,             -- occurrences in either order
    n_own INTEGER NOT NULL,         -- ... in its own order
    fixed REAL NOT NULL,            -- n_own / n
    first_letters REAL NOT NULL,    -- median letters and syllables of each word
    second_letters REAL NOT NULL,
    first_syll REAL NOT NULL,
    second_syll REAL NOT NULL,
    n_early INTEGER NOT NULL,       -- occurrences in the early books, and of those in the rarer order
    rev_early INTEGER NOT NULL,
    n_late INTEGER NOT NULL,        -- ... in the late books
    rev_late INTEGER NOT NULL
);

CREATE TABLE binomial_occurrences (
    pair TEXT NOT NULL,
    verse_id INTEGER NOT NULL,
    own INTEGER NOT NULL,           -- 1: in the pair's own order
    a_tok INTEGER,                  -- the two words' display tokens
    b_tok INTEGER
);

-- do the sums add up? (`bsim sums`, §16.75)
CREATE TABLE sums_lists (
    key TEXT PRIMARY KEY,           -- the list's key in sums.lists
    seq INTEGER NOT NULL,           -- its place in the config
    total_verse INTEGER NOT NULL,   -- the verse that states the total
    total INTEGER NOT NULL,         -- the total stated
    total_tok_first INTEGER,        -- its display tokens
    total_tok_last INTEGER,
    sum INTEGER NOT NULL,           -- the items' counts added
    n_items INTEGER NOT NULL,
    first_verse INTEGER NOT NULL,   -- the items' first and last verses
    last_verse INTEGER NOT NULL,
    adds_up INTEGER NOT NULL,       -- 1: sum = total
    expected INTEGER NOT NULL,      -- the known answer
    holds INTEGER NOT NULL          -- adds_up = expected
);

CREATE TABLE sums_items (
    key TEXT NOT NULL,              -- the list
    verse_id INTEGER NOT NULL,
    value INTEGER NOT NULL,         -- one count
    tok_first INTEGER,              -- its display tokens
    tok_last INTEGER
);

CREATE TABLE sums_parallels (
    a INTEGER NOT NULL,             -- two parallel verses, a < b
    b INTEGER NOT NULL,
    a_book INTEGER NOT NULL,
    b_book INTEGER NOT NULL,
    unit TEXT NOT NULL,             -- count | year | month | day
    a_value INTEGER NOT NULL,       -- the two aligned numbers
    b_value INTEGER NOT NULL,
    same INTEGER NOT NULL,
    one_step INTEGER,               -- NULL when the same; 1: a power of ten or one decimal place apart
    a_tok_first INTEGER,            -- display tokens of each number
    a_tok_last INTEGER,
    b_tok_first INTEGER,
    b_tok_last INTEGER
);

-- the vocabulary over the canon (`bsim vocabulary`, §16.76)
CREATE TABLE vocabulary_books (
    book_id INTEGER PRIMARY KEY,
    words INTEGER NOT NULL,         -- counted words: Hebrew, not proper names
    lemmas INTEGER NOT NULL,        -- distinct content lemmas among them
    new INTEGER NOT NULL,           -- lemmas found in no book before it (canon order)
    new_per_k REAL NOT NULL,        -- ... per 1,000 words
    expected REAL NOT NULL,         -- new lemmas by Heaps' law, canon order
    excess REAL NOT NULL,           -- log((new + 1) / (expected + 1))
    novelty REAL NOT NULL,          -- the mean excess over random book orders
    hapax INTEGER NOT NULL,         -- words whose lemma is found once in the canon
    hapax_per_k REAL NOT NULL,
    one_corpus INTEGER NOT NULL,    -- its lemmas found in its corpus (Torah, Prophets, Writings) only
    end_words INTEGER NOT NULL,     -- the canon's words and vocabulary at the book's end
    end_lemmas INTEGER NOT NULL,
    period TEXT                     -- early | late (dating), else NULL
);

CREATE TABLE vocabulary_lemmas (
    lemma TEXT NOT NULL,            -- every content lemma, names and Aramaic too
    first_verse INTEGER NOT NULL,   -- its first occurrence in canon order
    first_tok INTEGER,              -- ... its display token
    n_words INTEGER NOT NULL,
    n_books INTEGER NOT NULL,
    section TEXT,                   -- Torah | Prophets | Writings when found in one only
    counted INTEGER NOT NULL,       -- 1: in the counted vocabulary (Hebrew, not a name)
    hapax INTEGER NOT NULL          -- 1: counted, and found once
);

-- `bsim reception` (§16.77): where the Mishnah, the Tosefta and the two Talmuds cite the Bible
-- (Sefaria's links, CC BY 4.0: which passage cites which verse; no rabbinic text)
CREATE TABLE reception_citations (
    corpus TEXT NOT NULL,           -- mishnah | tosefta | bavli | yerushalmi
    title TEXT NOT NULL,            -- Sefaria's title (Mishnah Berakhot, Berakhot, Jerusalem Talmud Berakhot)
    cite TEXT NOT NULL,             -- the passage as Sefaria cites it (Berakhot 2a:1)
    cite_he TEXT NOT NULL,          -- ... in Hebrew, as printed editions cite it (בבלי ברכות ב ע״א)
    url TEXT NOT NULL,              -- the passage on Sefaria, in Hebrew
    verse_id INTEGER NOT NULL
);

CREATE TABLE reception_verses (
    verse_id INTEGER PRIMARY KEY,   -- every verse cited
    mishnah INTEGER NOT NULL,       -- citations: one rabbinic passage with one verse
    tosefta INTEGER NOT NULL,
    bavli INTEGER NOT NULL,
    yerushalmi INTEGER NOT NULL,
    total INTEGER NOT NULL
);

CREATE TABLE reception_chapters (
    book_id INTEGER NOT NULL,
    chapter INTEGER NOT NULL,
    unit_id TEXT NOT NULL,
    verses INTEGER NOT NULL,
    mishnah INTEGER NOT NULL,       -- citations: one rabbinic passage with one verse
    tosefta INTEGER NOT NULL,
    bavli INTEGER NOT NULL,
    yerushalmi INTEGER NOT NULL,
    total INTEGER NOT NULL,
    PRIMARY KEY (book_id, chapter)
);

CREATE TABLE reception_books (
    book_id INTEGER PRIMARY KEY,
    verses INTEGER NOT NULL,
    mishnah INTEGER NOT NULL,       -- citations: one rabbinic passage with one verse
    tosefta INTEGER NOT NULL,
    bavli INTEGER NOT NULL,
    yerushalmi INTEGER NOT NULL,
    total INTEGER NOT NULL
);

-- Full and defective spelling (`bsim spelling`, §16.95): the forms written two ways (a lemma with
-- its morphology, its spellings alike but for ו / י), per lemma, per book, per lemma and book.
CREATE TABLE spelling_forms (
    form_id INTEGER NOT NULL,       -- a lemma with its morphology and consonant skeleton
    lemma TEXT NOT NULL,            -- Strong's key, prefixes stripped (entities.lemma)
    morph TEXT NOT NULL,            -- OSHB morphology without the prefixes
    skeleton TEXT NOT NULL,         -- the spelling without ו / י after its first letter
    form TEXT NOT NULL,             -- one spelling
    matres INTEGER NOT NULL,        -- its vowel letters
    full INTEGER NOT NULL,          -- more of them than the form's sparest spelling
    n INTEGER NOT NULL,
    early INTEGER NOT NULL,         -- occurrences in dating.early / dating.late
    late INTEGER NOT NULL,
    PRIMARY KEY (form_id, form)
) WITHOUT ROWID;

CREATE TABLE spelling_lemmas (
    lemma TEXT PRIMARY KEY,
    spare TEXT,                     -- its most written form's commonest spare / full spelling
    fuller TEXT,
    forms INTEGER NOT NULL,         -- forms written two ways
    n INTEGER NOT NULL,             -- their occurrences
    full INTEGER NOT NULL,          -- ... in a full spelling
    early_n INTEGER NOT NULL,
    early_full INTEGER NOT NULL,
    late_n INTEGER NOT NULL,
    late_full INTEGER NOT NULL
) WITHOUT ROWID;

CREATE TABLE spelling_books (
    book_id INTEGER PRIMARY KEY,
    n INTEGER NOT NULL,
    full INTEGER NOT NULL
);

CREATE TABLE spelling_lemma_books (
    lemma TEXT NOT NULL,
    book_id INTEGER NOT NULL,
    n INTEGER NOT NULL,
    full INTEGER NOT NULL,
    PRIMARY KEY (lemma, book_id)
) WITHOUT ROWID;

-- Te'amim (`bsim teamim`, §16.96): the accents of every verse by name (`text/teamim.py`), each
-- accent's counts, and the words of the rare ones. The mode's list is in `matches` (mode teamim).
CREATE TABLE teamim_verses (
    verse_id INTEGER PRIMARY KEY,
    system TEXT NOT NULL,           -- prose | poetic (Psalms, Proverbs, Job 3:2-42:6)
    n INTEGER NOT NULL,             -- accents
    seq TEXT NOT NULL               -- their names in order, space-joined
);

CREATE TABLE teamim_accents (
    system TEXT NOT NULL,
    accent TEXT NOT NULL,
    kind TEXT NOT NULL,             -- disjunctive | conjunctive
    n INTEGER NOT NULL,
    verses INTEGER NOT NULL,
    books INTEGER NOT NULL,
    rare INTEGER NOT NULL,          -- at most teamim.rare_max in its system: its words are listed
    PRIMARY KEY (system, accent)
) WITHOUT ROWID;

CREATE TABLE teamim_books (
    book_id INTEGER NOT NULL,
    system TEXT NOT NULL,
    accent TEXT NOT NULL,
    n INTEGER NOT NULL,
    PRIMARY KEY (system, accent, book_id)
) WITHOUT ROWID;

CREATE TABLE teamim_rare (
    system TEXT NOT NULL,
    accent TEXT NOT NULL,
    verse_id INTEGER NOT NULL,
    display_idx INTEGER NOT NULL,   -- the word (verses.display_tokens)
    word TEXT NOT NULL,
    PRIMARY KEY (system, accent, verse_id, display_idx)
) WITHOUT ROWID;

-- `bsim cocited` (§16.94): verses one rabbinic passage cites together (Sefaria's links, CC BY 4.0:
-- which passage cites which verses; no rabbinic text)
CREATE TABLE cocited_pairs (
    pair_id INTEGER PRIMARY KEY,    -- the most cited first
    a INTEGER NOT NULL,             -- verse ids, a < b; never a verse's neighbour
    b INTEGER NOT NULL,
    a_book INTEGER NOT NULL,
    b_book INTEGER NOT NULL,
    same_book INTEGER NOT NULL,
    same_chapter INTEGER NOT NULL,
    passages INTEGER NOT NULL,      -- passages that cite both (each of at most cocited.max_verses verses)
    corpora INTEGER NOT NULL,       -- ... and the corpora they are of
    mishnah INTEGER NOT NULL,       -- the passages of each corpus
    tosefta INTEGER NOT NULL,
    bavli INTEGER NOT NULL,
    yerushalmi INTEGER NOT NULL,
    midrash INTEGER NOT NULL,
    fused_rank INTEGER,             -- the better rank of the two verses' fused lists; NULL: in neither
    sefaria INTEGER NOT NULL,       -- 1: Sefaria links the two verses as well
    known TEXT                      -- where the tradition joins them (cocited.known), else NULL
);

CREATE TABLE cocited_passages (
    pair_id INTEGER NOT NULL,
    corpus TEXT NOT NULL,           -- mishnah | tosefta | bavli | yerushalmi | midrash
    cite TEXT NOT NULL,             -- the passage as Sefaria cites it
    cite_he TEXT NOT NULL,          -- ... in Hebrew
    url TEXT NOT NULL               -- the passage on Sefaria, in Hebrew
);

-- `bsim witnesses` (§16.78): the Samaritan Pentateuch (DT-UCPH) and the Dead Sea Scrolls (ETCBC,
-- Abegg), both CC BY-NC 4.0, aligned to the MT word by word
CREATE TABLE witnesses_verses (
    witness TEXT NOT NULL,          -- sp | a scroll's siglum (1Qisaa)
    verse_id INTEGER NOT NULL,
    book_id INTEGER NOT NULL,
    n_words INTEGER NOT NULL,       -- the witness's words of the verse
    n_read INTEGER NOT NULL,        -- ... none of whose letters is reconstructed or uncertain
    same INTEGER NOT NULL,          -- positions that count (a scroll's: read words), by op
    spelling INTEGER NOT NULL,
    form INTEGER NOT NULL,
    substitution INTEGER NOT NULL,
    omitted INTEGER NOT NULL,       -- in the MT only
    added INTEGER NOT NULL,         -- in the witness only
    moved INTEGER NOT NULL,
    plus INTEGER NOT NULL,          -- the largest plus: read words of a run of added positions
    words TEXT NOT NULL,            -- JSON: [{t, r, op, mt}]: letters, read, op, the MT word's display token
    variants INTEGER NOT NULL,      -- the counted positions other than same and spelling
    PRIMARY KEY (witness, verse_id)
);

CREATE TABLE witnesses_changes (
    witness TEXT NOT NULL,
    verse_id INTEGER NOT NULL,
    op TEXT NOT NULL,               -- spelling | form | substitution | omitted | added | moved
    mt_tok INTEGER,                 -- the MT word's display token (NULL: added)
    mt_text TEXT,
    w_text TEXT,                    -- the witness's letters (NULL: omitted)
    w_pos INTEGER
);

CREATE TABLE witnesses_books (
    kind TEXT NOT NULL,             -- sp | scroll
    book_id INTEGER NOT NULL,
    verses INTEGER NOT NULL,
    words INTEGER NOT NULL,
    read INTEGER NOT NULL,
    spelling INTEGER NOT NULL,
    form INTEGER NOT NULL,
    substitution INTEGER NOT NULL,
    omitted INTEGER NOT NULL,
    added INTEGER NOT NULL,
    moved INTEGER NOT NULL,
    pluses INTEGER NOT NULL,        -- verses with a plus of plus_min read words or more
    PRIMARY KEY (kind, book_id)
);

CREATE TABLE witnesses_scrolls (
    scroll TEXT PRIMARY KEY,
    verses INTEGER NOT NULL,
    first_vid INTEGER NOT NULL,
    words INTEGER NOT NULL,
    read INTEGER NOT NULL,
    same INTEGER NOT NULL,
    spelling INTEGER NOT NULL,
    form INTEGER NOT NULL,
    substitution INTEGER NOT NULL,
    omitted INTEGER NOT NULL,
    added INTEGER NOT NULL,
    moved INTEGER NOT NULL,
    pluses INTEGER NOT NULL,
    book_id INTEGER NOT NULL        -- its first verse's book
);

CREATE TABLE witnesses_chronology (
    seq INTEGER PRIMARY KEY,        -- chronology.events' order
    event TEXT NOT NULL,
    name TEXT,                      -- the person, in Hebrew
    death INTEGER NOT NULL,         -- 1: the end of a life
    verse_id INTEGER,
    sp_value INTEGER,               -- the Samaritan's number in that verse
    sp_year INTEGER NOT NULL,       -- from Adam, in the Samaritan
    mt_year INTEGER                 -- ... in the MT (bsim chronology)
);

CREATE TABLE meta (
    key TEXT PRIMARY KEY,
    value TEXT                      -- JSON-encoded
) WITHOUT ROWID;

-- The narrative main line (`bsim mainline`, §16.91): the wayyiqtol chain and where it pauses.
CREATE TABLE mainline_pericopes (
    unit_id TEXT PRIMARY KEY,       -- a Masoretic pericope with narrator clauses
    book_id INTEGER NOT NULL,
    first_vid INTEGER NOT NULL,
    last_vid INTEGER NOT NULL,
    main INTEGER NOT NULL,          -- independent narrator clauses on the main line (wayyiqtol)
    background INTEGER NOT NULL,    -- ... and the others
    share REAL                      -- main / (main + background)
) WITHOUT ROWID;

CREATE TABLE mainline_pauses (
    pause_id INTEGER PRIMARY KEY,   -- 1 = the longest
    unit_id TEXT NOT NULL,          -- the paragraph of its first clause
    book_id INTEGER NOT NULL,
    first_vid INTEGER NOT NULL,
    last_vid INTEGER NOT NULL,
    n_clauses INTEGER NOT NULL,     -- background clauses between two wayyiqtols
    types TEXT NOT NULL,            -- JSON BHSA clause types, in order
    known INTEGER NOT NULL
);

CREATE TABLE mainline_books (
    book_id INTEGER PRIMARY KEY,
    main INTEGER NOT NULL,
    background INTEGER NOT NULL,
    share REAL,
    pauses INTEGER NOT NULL
);

CREATE TABLE mainline_clauses (
    clause INTEGER PRIMARY KEY,     -- BHSA clause node
    verse_id INTEGER NOT NULL,
    words TEXT NOT NULL,            -- JSON OSHB word indexes (`words.idx`)
    role TEXT NOT NULL              -- main | background
);

-- The law codes side by side (`bsim laws`, §16.93).
CREATE TABLE laws (
    law_id INTEGER PRIMARY KEY,     -- canon order
    code TEXT NOT NULL,             -- covenant | ritual | holiness | deuteronomic | priestly
    unit_id TEXT NOT NULL,          -- its Masoretic paragraph
    book_id INTEGER NOT NULL,
    first_vid INTEGER NOT NULL,
    last_vid INTEGER NOT NULL,
    n_verses INTEGER NOT NULL,
    form TEXT NOT NULL,             -- casuistic | apodictic | other
    casuistic INTEGER NOT NULL,     -- כי / אם + yiqtol opening a clause in its first verses
    apodictic INTEGER NOT NULL,     -- לא + yiqtol, אל + jussive, מות יומת
    address TEXT,                   -- 2ms | 2mp | 3 | mixed: the person of most finite verbs
    v2ms INTEGER NOT NULL,
    v2mp INTEGER NOT NULL,
    v3 INTEGER NOT NULL
);

CREATE TABLE law_pairs (
    pair_id INTEGER PRIMARY KEY,
    a INTEGER NOT NULL,             -- laws.law_id, the earlier
    b INTEGER NOT NULL,
    code_a TEXT NOT NULL,
    code_b TEXT NOT NULL,
    links INTEGER NOT NULL,         -- verse pairs linked on the fused list
    score REAL NOT NULL,            -- the links' fused scores over sqrt(n_a * n_b)
    a_first INTEGER NOT NULL,       -- the aligned spans: the linked verses, first to last
    a_last INTEGER NOT NULL,
    b_first INTEGER NOT NULL,
    b_last INTEGER NOT NULL,
    same INTEGER NOT NULL,
    spelling INTEGER NOT NULL,
    form INTEGER NOT NULL,
    substitution INTEGER NOT NULL,
    omitted INTEGER NOT NULL,
    added INTEGER NOT NULL,
    moved INTEGER NOT NULL,
    kept REAL NOT NULL,             -- share of aligned positions keeping their lemma
    known TEXT                      -- the group named in advance it joins, or NULL
);

CREATE TABLE law_marks (
    pair_id INTEGER NOT NULL,
    side TEXT NOT NULL,             -- a | b
    verse_id INTEGER NOT NULL,
    display_idx INTEGER NOT NULL,
    op TEXT NOT NULL                -- spelling | form | substitution | omitted | added | moved
);

CREATE TABLE law_codes (
    code TEXT PRIMARY KEY,
    laws INTEGER NOT NULL,
    verses INTEGER NOT NULL,
    casuistic INTEGER NOT NULL,
    apodictic INTEGER NOT NULL,
    other INTEGER NOT NULL,
    v2ms INTEGER NOT NULL,
    v2mp INTEGER NOT NULL,
    v3 INTEGER NOT NULL,
    mixed INTEGER NOT NULL
) WITHOUT ROWID;

-- The forms of prophetic speech (`bsim prophetic`, §16.92).
CREATE TABLE prophetic_items (
    item_id INTEGER PRIMARY KEY,
    form TEXT NOT NULL,             -- messenger | woe | nations | lawsuit | call
    book_id INTEGER NOT NULL,
    unit_id TEXT NOT NULL,          -- the paragraph of its first verse
    first_vid INTEGER NOT NULL,
    last_vid INTEGER NOT NULL,
    detail TEXT NOT NULL,           -- JSON, by form: kind; next; names, heading, paragraphs; dispute, witnesses; objection, reassurance
    known INTEGER NOT NULL          -- covers or overlaps a passage named in advance
);

CREATE TABLE prophetic_books (
    book_id INTEGER NOT NULL,
    form TEXT NOT NULL,
    n INTEGER NOT NULL,
    PRIMARY KEY (book_id, form)
) WITHOUT ROWID;

CREATE TABLE prophetic_words (
    verse_id INTEGER NOT NULL,
    idx INTEGER NOT NULL,           -- OSHB word index (`words.idx`)
    form TEXT NOT NULL,             -- the form this word marks
    PRIMARY KEY (verse_id, idx)
) WITHOUT ROWID;

