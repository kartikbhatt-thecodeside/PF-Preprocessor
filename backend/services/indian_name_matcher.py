"""Specialized Indian Name Matcher for Payroll & Statutory Compliance.

In Indian payroll contexts:
- Base template (from custom software / Aadhaar card format):
  [Given Name] [Middle Name (Father/Husband)] [Surname]
  e.g. "AMISHA GIRISHCHANDRA DAVE", "KAPILABEN ASHOKBHAI MAKWANA"
- Client payroll / PF statement files:
  Frequently surname-first: [Surname] [Given Name] [Middle Name]
  e.g. "MAKWANA NAYANA SHANTILAL", "GOHIL CHETAN RAJENDRA"
- Surnames (Patel, Shah, Makwana, Parmar, etc.) are shared by many unrelated employees.
  RULE: A surname match alone MUST NEVER trigger a match.
  If only the surname matches and all other name parts differ, score = 0.0 (REJECT).
  A match requires that the surname matches AND at least one other name component
  (Given/First Name or Middle Name) matches.
"""

import re
from rapidfuzz import fuzz

# Honorific/patronymic/matronymic suffixes common in Indian names
SUFFIXES = [
    "BHAI", "BEN", "BAHEN", "BEHN", "KUMAR", "KUMARI", "SINH", "SINGH",
    "LAL", "DAS", "CHANDRA", "KANT", "RAO", "PRASAD", "RAM", "DEVI"
]

# Common titles/prefixes to ignore
TITLES_TO_STRIP = {"MR", "MRS", "MS", "MISS", "SMT", "SHRI", "SHREE", "DR", "KUM", "MD"}


def clean_tokens(name: str) -> list[str]:
    """Extract alphanumeric name tokens, stripping titles and punctuation."""
    if not name:
        return []
    raw = [t.upper() for t in re.findall(r"[A-Za-z]+", name)]
    # Strip leading title if present
    if raw and raw[0] in TITLES_TO_STRIP:
        raw = raw[1:]
    return [t for t in raw if len(t) > 1 or t.isalpha()]


def normalize_phonetics(tok: str) -> str:
    """Normalize common Indian English transliteration variations."""
    t = tok.upper()
    t = t.replace("EE", "I")
    t = t.replace("OO", "U")
    t = t.replace("W", "V")
    t = t.replace("AY", "AI")
    t = t.replace("EI", "AI")
    return t


def get_stem(token: str) -> str:
    """Strip common regional honorific suffixes (e.g. 'BHAI', 'BEN')."""
    tok = token.upper()
    for s in SUFFIXES:
        if len(tok) > len(s) + 2 and tok.endswith(s):
            return tok[:-len(s)]
    return tok


def match_token(t1: str, t2: str) -> float:
    """Compare two single name tokens with honorific & phonetic tolerance."""
    if not t1 or not t2:
        return 0.0
    t1, t2 = t1.upper(), t2.upper()
    if t1 == t2:
        return 100.0

    # Initial matching: e.g. 'M' and 'MAHENDRA' or 'M.' and 'MAMTA'
    if (len(t1) == 1 and t2.startswith(t1)) or (len(t2) == 1 and t1.startswith(t2)):
        return 85.0

    s1, s2 = get_stem(t1), get_stem(t2)
    if s1 == s2:
        return 96.0

    p1, p2 = normalize_phonetics(t1), normalize_phonetics(t2)
    if p1 == p2:
        return 98.0

    ps1, ps2 = normalize_phonetics(s1), normalize_phonetics(s2)
    if ps1 == ps2:
        return 95.0

    # Avoid rhyming false positives where the initial consonant differs (e.g. PRITI vs RITI)
    if t1[0] != t2[0] and min(len(t1), len(t2)) <= 5:
        return 0.0

    f_score = float(fuzz.ratio(t1, t2))
    if f_score >= 85:
        return f_score

    f_stem = float(fuzz.ratio(s1, s2))
    if f_stem >= 85:
        return f_stem

    return 0.0


def match_indian_names(client_name: str, base_name: str) -> tuple[float, str]:
    """Match a client-reported name against a base template roster name.

    Returns:
        (score, reason_tag) where score is in range 0.0 - 100.0.
    """
    toks_c = clean_tokens(client_name)
    toks_b = clean_tokens(base_name)
    if not toks_c or not toks_b:
        return 0.0, "EMPTY"

    sub_c = [t for t in toks_c if len(t) > 1]
    sub_b = [t for t in toks_b if len(t) > 1]
    if not sub_c or not sub_b:
        return 0.0, "TOO_SHORT"

    # Exact token match (order-invariant)
    if sub_c == sub_b or sorted(sub_c) == sorted(sub_b):
        return 100.0, "EXACT_TOKEN_MATCH"

    # Stem match (order-invariant)
    stems_c = [get_stem(t) for t in sub_c]
    stems_b = [get_stem(t) for t in sub_b]
    if sorted(stems_c) == sorted(stems_b):
        return 96.0, "STEM_PERFECT_MATCH"

    # Compound / space-merged Indian names (e.g. "RAJKISHAN" vs "RAJ KISHANSINH",
    # "MOHAMMAD FARHAN" vs "MOHAMMADFARHAN ABDULMAJID SHAIKH")
    joined_stems_c = "".join(stems_c)
    joined_stems_b = "".join(stems_b)
    if len(joined_stems_c) >= 7 and joined_stems_c == joined_stems_b:
        return 94.0, "COMPOUND_FULL_NAME_MATCH"

    if len(sub_c) >= 2 and len(joined_stems_c) >= 8:
        if any(tb == "".join(sub_c) or get_stem(tb) == joined_stems_c for tb in sub_b):
            return 88.0, "COMPOUND_GIVEN_NAME_REVIEW"
    if len(sub_b) >= 2 and len(joined_stems_b) >= 8:
        if any(tc == "".join(sub_b) or get_stem(tc) == joined_stems_b for tc in sub_c):
            return 88.0, "COMPOUND_GIVEN_NAME_REVIEW"

    # Candidate surnames (index 0 or -1 in both, accommodating Surname-first and Aadhaar formats)
    cand_c = [sub_c[0], sub_c[-1]]
    cand_b = [sub_b[-1], sub_b[0]]

    best_surname_sc = 0.0
    matched_surname_pair = None
    for sc in cand_c:
        for sb in cand_b:
            score = match_token(sc, sb)
            if score >= 85 and score > best_surname_sc:
                best_surname_sc = score
                matched_surname_pair = (sc, sb)

    if not matched_surname_pair:
        return 0.0, "NO_SURNAME_MATCH"

    sc, sb = matched_surname_pair
    rem_c = [t for t in sub_c if t != sc]
    rem_b = [t for t in sub_b if t != sb]

    if not rem_c or not rem_b:
        return 0.0, "ONLY_SURNAME_AVAILABLE"

    # Match remaining tokens (Given Name, Middle Name)
    matched_other: list[tuple[str, str, float]] = []
    used_b: set[int] = set()
    for tc in rem_c:
        for ib, tb in enumerate(rem_b):
            if ib in used_b:
                continue
            score = match_token(tc, tb)
            if score >= 80:
                matched_other.append((tc, tb, score))
                used_b.add(ib)
                break

    # STRICT BUSINESS RULE:
    # If ONLY the surname matches and zero other name tokens match -> REJECT (0%)
    if not matched_other:
        return 0.0, "ONLY_SURNAME_MATCHED_REJECTED"

    # Check Given Name (first remaining token in both formats)
    given_c = rem_c[0]
    given_b = rem_b[0]
    given_score = match_token(given_c, given_b)

    if given_score >= 80:
        # Both Surname AND Given Name match!
        # Check if Middle name is present in both and differs
        if len(rem_c) > 1 and len(rem_b) > 1:
            mid_c = rem_c[1]
            mid_b = rem_b[1]
            mid_score = match_token(mid_c, mid_b)
            if mid_score < 75:
                # Different fathers / middle names! Flag for human review
                return 84.0, "SURNAME_AND_GIVEN_MATCH_DIFFERENT_MIDDLE"
            else:
                final_sc = min(100.0, (best_surname_sc * 0.4) + (given_score * 0.4) + 20.0)
                return round(final_sc, 1), "HIGH_CONFIDENCE_MATCH"
        else:
            # Middle name missing in one record
            final_sc = (best_surname_sc * 0.45) + (given_score * 0.45) + 5.0
            return round(final_sc, 1), "SURNAME_AND_GIVEN_MATCH"
    else:
        # Surname matched, but Given Name differs (e.g. Husband/Wife or Father/Son sharing surname)
        best_other_sc = max(sc for _, _, sc in matched_other)
        final_sc = 75.0 + (best_other_sc - 80) * 0.2
        return round(final_sc, 1), "SURNAME_PLUS_SECONDARY_REVIEW"
