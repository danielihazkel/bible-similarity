"""The words a search found, and the ones it did not (`api/search.py`, D177)."""

import numpy as np
import pytest

from bsim.api.search import build_surface_index, found_words, suggestions
from bsim.text.normalize import unfold_final

VERSES = [
    "בראשית ברא אלהים",
    "ויאמר אלהים אל אברהם",
    "חכמה ודעת",
    "אלהים ירא חכמות אברם",
    "נבוכדנצר מלך",
]


@pytest.fixture(scope="module")
def surface():
    return build_surface_index(VERSES, 1.2, 0.75, 2, True)


def near(surface, query, n=3):
    return {s["word"]: [w["word"] for w in s["near"]] for s in suggestions(surface, query, n)}


def test_full_spelling_leads_to_the_defective(surface):
    assert near(surface, "אלוהים") == {"אלוהים": ["אלהים"]}
    assert near(surface, "חוכמה")["חוכמה"][0] == "חכמה"


def test_a_slip_of_one_letter_or_two(surface):
    assert near(surface, "אברהאם") == {"אברהאם": ["אברהם", "אברם"]}
    assert near(surface, "נבוכדראצר") == {"נבוכדראצר": ["נבוכדנצר"]}
    assert near(surface, "טלוויזיה") == {"טלוויזיה": []}


def test_only_words_no_verse_has(surface):
    assert near(surface, "בראשית ברא אלהים") == {}
    (s,) = suggestions(surface, "בראשית אלוהים אלוהים", 3)  # a word once, replaced wherever it is
    assert s["near"][0]["query"] == "בראשית אלהים אלהים" and s["near"][0]["n_verses"] == 3


def test_a_long_query_is_not_looked_up_whole(surface):
    words = [f"צצצצ{a}{b}" for a in "אבגד" for b in "קרשת"]
    assert len(suggestions(surface, " ".join(words), 3)) == 3


def test_a_word_too_long_to_be_near_any_is_not_looked_up(surface, monkeypatch):
    assert surface.longest == len("נבוכדנצר")
    assert near(surface, "ננבוכדנצרר")["ננבוכדנצרר"] == ["נבוכדנצר"]  # two letters more
    monkeypatch.setattr("bsim.api.search._edits", lambda word: pytest.fail("looked up"))
    assert near(surface, "אבגד" * 100) == {"אבגד" * 100: []}


def test_the_words_found_are_marked():
    words = ["וַיֹּאמֶר", "אֱלֹהִים", "אֶל־", "אַבְרָהָם", "אֱלֹהִים"]
    assert found_words(["אלהימ", "אברהמ", "דוד"], words, 2) == ([1, 3, 4], 2)
    assert found_words([], words, 2) == ([], 0)


def test_finals():
    assert [unfold_final(w) for w in ("אברהמ", "ארצ", "ברא", "")] == ["אברהם", "ארץ", "ברא", ""]
    assert np.all([unfold_final(c) == c for c in "אבגד"])
