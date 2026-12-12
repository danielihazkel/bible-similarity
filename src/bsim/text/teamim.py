"""The accents (te'amim) of every word, by name (DESIGN.md §16.96).

`text.accents` reads the pauses only. Here every accent sign of a display token gets its name,
in the system the verse is chanted in (`accents.poetic`): the prose system of the 21 books, or
the poetic one of Psalms, Proverbs and Job 3:2–42:6. The display text is MAM's, which tells apart
signs other editions write alike (pashta and qadma, yetiv and mahpakh, zarqa and tsinnorit,
galgal and atnah hafukh).

A sign is not always one accent. What the position decides:

- the last word of a verse carries silluq (written with the meteg sign, which is not read here);
- a postpositive or prepositive accent MAM repeats on the stressed syllable (pashta, segolta, the
  two telishas, zarqa with its helper U+0598) is one accent;
- prose: munah before a paseq is legarmeh; tipeha on the word of the etnahta or the silluq (or
  on a word joined to it by a maqaf) is mayela;
- poetry: ole with its merkha (on the same word or the next) is oleh-ve-yored; revia with geresh
  muqdam is revia mugrash; shalshelet before a paseq is shalshelet gedola, without one shalshelet
  qetana; mahpakh and azla before a paseq are mahpakh legarmeh and azla legarmeh.

What it does not decide is listed in `SHARED`: a munah before a paseq that is not a legarmeh, and
the poetic revia gadol and revia qatan, are not told apart.
"""

from __future__ import annotations

PASEQ = "׀"
MAQAF = "־"

PROSE = {
    "֑": "etnahta",
    "֒": "segolta",
    "֓": "shalshelet",
    "֔": "zaqef_qatan",
    "֕": "zaqef_gadol",
    "֖": "tipeha",
    "֗": "revia",
    "֘": "zarqa",  # MAM's helper on the stressed syllable of a zarqa word
    "֙": "pashta",
    "֚": "yetiv",
    "֛": "tevir",
    "֜": "geresh",
    "֞": "gershayim",
    "֟": "qarne_para",
    "֠": "telisha_gedola",
    "֡": "pazer",
    "֣": "munah",
    "֤": "mahpakh",
    "֥": "merkha",
    "֦": "merkha_kefula",
    "֧": "darga",
    "֨": "qadma",
    "֩": "telisha_qetana",
    "֪": "galgal",
    "֮": "zarqa",
}
POETIC = {
    "֑": "etnahta",
    "֓": "shalshelet_qetana",
    "֖": "tarha",
    "֗": "revia",
    "֘": "tsinnorit",
    "֝": "geresh_muqdam",
    "֡": "pazer",
    "֢": "atnah_hafukh",
    "֣": "munah",
    "֤": "mahpakh",
    "֥": "merkha",
    "֨": "azla",
    "֪": "galgal",
    "֫": "oleh_ve_yored",
    "֬": "illuy",
    "֭": "dehi",
    "֮": "tsinnor",
}
# accent -> the name it takes before a paseq
PROSE_PASEQ = {"munah": "legarmeh"}
POETIC_PASEQ = {
    "shalshelet_qetana": "shalshelet_gedola",
    "mahpakh": "mahpakh_legarmeh",
    "azla": "azla_legarmeh",
}

SYSTEMS = ("prose", "poetic")
TAGS = {"prose": "p", "poetic": "e"}  # the mode's tokens (e: the Emet books)
# the pauses of each system; every other accent joins its word to the next
_PROSE_PAUSES = (
    "silluq etnahta segolta shalshelet zaqef_qatan zaqef_gadol tipeha revia zarqa pashta yetiv "
    "tevir geresh gershayim pazer qarne_para telisha_gedola legarmeh"
)
_POETIC_PAUSES = (
    "silluq oleh_ve_yored etnahta revia revia_mugrash shalshelet_gedola tsinnor dehi pazer "
    "mahpakh_legarmeh azla_legarmeh"
)
DISJUNCTIVE = {
    "prose": frozenset(_PROSE_PAUSES.split()),
    "poetic": frozenset(_POETIC_PAUSES.split()),
}
# signs that stand for more than one accent: (system, sign, the accents it is read as, told apart)
SHARED = (
    ("prose", "֖", ("tipeha", "mayela"), True),
    ("prose", "֣", ("munah", "legarmeh"), False),
    ("poetic", "֓", ("shalshelet_gedola", "shalshelet_qetana"), True),
    ("poetic", "֗", ("revia", "revia_mugrash"), True),
    ("poetic", "֥", ("merkha", "oleh_ve_yored"), True),
    ("poetic", "֤", ("mahpakh", "mahpakh_legarmeh"), True),
    ("poetic", "֨", ("azla", "azla_legarmeh"), True),
)


def system_of(is_poetic: bool) -> str:
    return "poetic" if is_poetic else "prose"


def names(system: str) -> list[str]:
    """Every accent name of a system, the pauses first."""
    table = POETIC if system == "poetic" else PROSE
    extra = POETIC_PASEQ if system == "poetic" else PROSE_PASEQ
    more = ("revia_mugrash",) if system == "poetic" else ("mayela",)
    found = {"silluq", *table.values(), *extra.values(), *more}
    return sorted(found, key=lambda a: (a not in DISJUNCTIVE[system], a))


def kind(accent: str, system: str) -> str:
    return "disjunctive" if accent in DISJUNCTIVE[system] else "conjunctive"


def _marks(token: str, table: dict[str, str]) -> list[str]:
    """The accents written on a token, in order, a repeated one once."""
    out: list[str] = []
    for ch in token:
        name = table.get(ch)
        if name and name not in out:
            out.append(name)
    return out


def word_accents(tokens: list[str], is_poetic: bool) -> list[list[str]]:
    """The accents of each display token ([] for a paseq and for a word without one)."""
    table, before_paseq = (POETIC, POETIC_PASEQ) if is_poetic else (PROSE, PROSE_PASEQ)
    words = [i for i, t in enumerate(tokens) if t != PASEQ]
    out: list[list[str]] = [[] for _ in tokens]
    for i in words:
        out[i] = _marks(tokens[i], table)
        if i + 1 < len(tokens) and tokens[i + 1] == PASEQ and out[i]:
            out[i][-1] = before_paseq.get(out[i][-1], out[i][-1])
    last = words[-1] if words else None
    if is_poetic:
        yored = False  # an ole whose merkha is still to come
        for i in words:
            a = out[i]
            if yored and "merkha" in a:
                a.remove("merkha")
            yored = False
            if "oleh_ve_yored" in a:
                if "merkha" in a:
                    a.remove("merkha")
                else:
                    yored = True
            if "geresh_muqdam" in a and "revia" in a:
                a.remove("geresh_muqdam")
                a[a.index("revia")] = "revia_mugrash"
    else:
        for i in words:
            a = out[i]
            if "tipeha" not in a:
                continue
            j = i  # the word its maqafs join it to
            while tokens[j].endswith(MAQAF) and j + 1 < len(tokens) and tokens[j + 1] != PASEQ:
                j += 1
            if j == last or "etnahta" in out[j]:
                a[a.index("tipeha")] = "mayela"
    if last is not None:
        out[last].append("silluq")
    return out


def sequence(tokens: list[str], is_poetic: bool) -> list[str]:
    """A verse's accents in order."""
    return [a for word in word_accents(tokens, is_poetic) for a in word]


def ngram_tokens(seq: list[str], system: str, max_n: int) -> list[str]:
    """The mode's tokens: runs of 1..max_n accents, marked with their system so that the chant
    of the prose books never matches that of the poetic ones."""
    tag = TAGS[system]
    return [
        f"{tag}:{' '.join(seq[i : i + n])}"
        for n in range(1, max_n + 1)
        for i in range(len(seq) - n + 1)
    ]
