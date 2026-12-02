"""Deterministic payroll extractor for structured spreadsheets (.xlsx, .xls, .csv, .pdf).

Extracts employee payroll data using header keyword matching, multi-row header
detection, data-type normalization, context-aware Indian Salary/ESI/PF classification,
smart latest-month sheet selection, and total/footer-note elimination.
"""

from datetime import datetime, date
import logging
import re
from typing import Any, Tuple
import pandas as pd
from models.schemas import ExtractedEmployee, ExtractionResult
from services.payroll_classifier import classify_row_context

logger = logging.getLogger(__name__)

# Summary / Total row keywords (case-insensitive)
TOTAL_KEYWORDS = {
    "total",
    "grand total",
    "sub total",
    "summary",
    "count",
    "average",
    "avg",
    "page total",
}

MONTH_MAP = {
    "jan": 1, "january": 1,
    "feb": 2, "february": 2,
    "mar": 3, "march": 3,
    "apr": 4, "april": 4,
    "may": 5,
    "jun": 6, "june": 6,
    "jul": 7, "july": 7,
    "aug": 8, "august": 8,
    "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10,
    "nov": 11, "november": 11,
    "dec": 12, "december": 12,
}

# Column keywords for regex / token matching
# Order matters: specific compound patterns are evaluated before ambiguous bare ones
PATTERNS = {
    "pf_no": [
        r"\b(?:p\.?f\.?|epf)\s*(?:no|num|number|a/?c|ac|account|code|id)\b",
        r"\bmember\s*id\b",
        r"\bpfno\b",
        r"\bepfno\b",
    ],
    "uan_no": [
        r"\buan\s*(?:no|num|number)?\b",
        r"\buniversal\s*account\s*(?:no|number)?\b",
    ],
    "pf_wage": [
        r"\b(?:p\.?f\.?|epf)\s*(?:wage|wages|salary|gross|applicable|earned|basic)\b",
        r"\bapplicable\s*(?:p\.?f\.?|epf)\s*(?:wage|wages)?\b",
        r"\bwage[s]?\s*(?:for|of)?\s*(?:p\.?f\.?|epf)\b",
    ],
    "esi_wage": [
        r"\b(?:e\.?s\.?i\.?c?\.?)\s*(?:wage|wages|salary|gross|applicable|earned)\b",
        r"\bapplicable\s*(?:e\.?s\.?i\.?c?\.?)\s*(?:wage|wages)?\b",
    ],
    "pf_deduction": [
        r"\b(?:p\.?f\.?|epf)\s*(?:ded|dedn|deduction|cont|contribution)\b",
        r"\b(?:provident\s*fund)\s*(?:ded|dedn|deduction)\b",
    ],
    "pf_ambiguous": [
        r"^p\.?f\.?$",
        r"^epf$",
        r"\b(?:p\.?f\.?|epf)\s*(?:amt|amount)?\b",
        r"\bprovident\s*fund\b",
    ],
    "esic_ambiguous": [
        r"^e\.?s\.?i\.?c?\.?$",
        r"\b(?:esi|esic)\s*(?:ded|dedn|deduction|cont|contribution|amt|amount)?\b",
    ],
    "basic_wages": [
        r"\bbasic\s*(?:\+\s*da|pay|salary|wage|wages|earned|amt|amount)?\b",
        r"^basic$",
    ],
    "present_days": [
        r"\b(?:present|prsnt|p)\s*days?\b",
        r"\b(?:paid|pay|payable)\s*days?\b",
        r"\b(?:work|working)\s*days?\b",
        r"\bdays?\s*worked\b",
        r"\b(?:att|attendance)\s*(?:day|days)?\b",
        r"\btotal\s*days?\b",
        r"\bno\s*of\s*days?\b",
        r"\bp\s*days?\b",
        r"\bp\.days?\b",
        r"\bp_days?\b",
        r"^days?$",
        r"^present$",
    ],
    "gross_wages": [
        r"\bgross\s*(?:wage|wages|salary|pay|earning|earnings|amount)?\b",
        r"\btotal\s*(?:gross|earnings|salary|pay)\b",
        r"^gross$",
        r"^gross\s*amt$",
    ],
    "raw_name": [
        r"\b(?:employee|emp|worker|staff|person|member)\s*name\b",
        r"\bname\s*of\s*(?:the\s*)?(?:employee|emp|worker|staff|member)\b",
        r"^employee$",
        r"^emp_name$",
        r"^name$",
    ],
    "sr_no": [
        r"^sr\.?\s*no\.?$",
        r"^s\.?\s*no\.?$",
        r"^sl\.?\s*no\.?$",
    ],
    "remarks": [
        r"\bremarks?\b",
        r"\bnotes?\b",
        r"\bcomments?\b",
        r"\bstatus\b",
    ],
}


def _sanitize_excel_text(text: str) -> str:
    """Remove Excel OpenXML escaped control codes (like _x000D_) and collapse whitespace."""
    cleaned = re.sub(r"_x00[0-9a-fA-F]{2}_", " ", text)
    cleaned = re.sub(r"[\r\n\t]+", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def clean_string(val: Any) -> str | None:
    """Normalize and clean string cell values."""
    if val is None or pd.isna(val):
        return None
    s = _sanitize_excel_text(str(val))
    if not s or s.lower() in ("-", "--", "n/a", "na", "nil", "null", "none"):
        return None
    if re.match(r"^\d+\.0$", s):
        s = s[:-2]
    return s


def clean_number(val: Any) -> float | None:
    """Normalize and parse numeric cell values, keeping None for missing."""
    if val is None or pd.isna(val):
        return None
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).strip()
    if not s or s.lower() in ("-", "--", "n/a", "na", "nil", "null", "none"):
        return None
    s = re.sub(r"[₹$,\s]", "", s)
    try:
        return float(s)
    except (ValueError, TypeError):
        return None


def match_column_name(col_name: str) -> str | None:
    """Match a normalized column header to a canonical or ambiguous field name."""
    cleaned = re.sub(r"[\r\n\t_]+", " ", str(col_name).strip().lower())
    cleaned = re.sub(r"\s+", " ", cleaned)

    ordered_keys = [
        "pf_no",
        "uan_no",
        "pf_wage",
        "esi_wage",
        "pf_deduction",
        "pf_ambiguous",
        "esic_ambiguous",
        "basic_wages",
        "present_days",
        "gross_wages",
        "raw_name",
        "sr_no",
        "remarks",
    ]
    for key in ordered_keys:
        for pattern in PATTERNS[key]:
            if re.search(pattern, cleaned):
                return key

    return None


def is_summary_or_total(row_values: list[Any]) -> bool:
    """Detect if a row represents a summary, total, or aggregate footer."""
    for val in row_values[:5]:
        if val is not None and not pd.isna(val):
            s = str(val).strip().lower()
            if any(s == kw or s.startswith(kw + " ") or s.startswith(kw + ":") for kw in TOTAL_KEYWORDS):
                return True
    return False


def _field_priority(col_text: str, field: str) -> int:
    """Rank header specificity when multiple columns match the same canonical field.

    Crucially ensures 'Pay Days' / 'Present Days' always beats 'Work Days' / 'Working Days'.
    """
    cleaned = re.sub(r"[\r\n\t_]+", " ", str(col_text).strip().lower())
    cleaned = re.sub(r"\s+", " ", cleaned)

    if field == "present_days":
        if re.search(r"\b(?:pay|paid|payable|present|prsnt|att|attendance|worked)\b", cleaned) or re.search(
            r"\bp[\s._]*days?\b", cleaned
        ):
            return 3
        if re.search(r"\b(?:work|working)\s*days?\b", cleaned):
            return 1
        return 2

    if field == "raw_name":
        if re.search(r"\b(?:employee|emp|worker|staff|person|member)\b", cleaned):
            return 2
        return 1

    return 1


def _assign_field_with_priority(
    mapping: dict[int, str],
    priorities: dict[str, tuple[int, int]],
    col_idx: int,
    field: str,
    col_text: str,
) -> None:
    """Assign a field to col_idx if unassigned or if this header has strictly higher priority."""
    prio = _field_priority(col_text, field)
    if field not in priorities:
        mapping[col_idx] = field
        priorities[field] = (col_idx, prio)
    else:
        prev_col, prev_prio = priorities[field]
        if prio > prev_prio:
            mapping.pop(prev_col, None)
            mapping[col_idx] = field
            priorities[field] = (col_idx, prio)


def find_header_row_and_mapping(df: pd.DataFrame) -> Tuple[int | None, dict[int, str]]:
    """Scan the top rows to find the header row and map column indices to fields."""
    max_scan = min(15, len(df))
    best_row = None
    best_mapping: dict[int, str] = {}
    best_score = 0

    for r in range(max_scan):
        row_cells = [_sanitize_excel_text(str(x)) if pd.notna(x) else "" for x in df.iloc[r]]

        mapping: dict[int, str] = {}
        priorities: dict[str, tuple[int, int]] = {}
        for col_idx, cell in enumerate(row_cells):
            if cell:
                field = match_column_name(cell)
                if field:
                    _assign_field_with_priority(mapping, priorities, col_idx, field, cell)

        score = len(mapping)
        if "raw_name" in mapping.values():
            score += 3

        if score > best_score and score >= 2:
            best_score = score
            best_row = r
            best_mapping = mapping

        # Check multi-row header (combining row r and row r+1)
        if r + 1 < max_scan:
            next_row_cells = [_sanitize_excel_text(str(x)) if pd.notna(x) else "" for x in df.iloc[r + 1]]
            combined_mapping: dict[int, str] = {}
            combined_priorities: dict[str, tuple[int, int]] = {}
            for col_idx in range(len(row_cells)):
                c1 = row_cells[col_idx]
                c2 = next_row_cells[col_idx] if col_idx < len(next_row_cells) else ""
                combined_text = f"{c1} {c2}".strip()
                if combined_text:
                    field = match_column_name(combined_text)
                    if field:
                        _assign_field_with_priority(
                            combined_mapping, combined_priorities, col_idx, field, combined_text
                        )

            combined_score = len(combined_mapping)
            if "raw_name" in combined_mapping.values():
                combined_score += 3

            if combined_score > best_score and combined_score >= 2:
                best_score = combined_score
                best_row = r + 1
                best_mapping = combined_mapping

    return best_row, best_mapping


def extract_from_dataframe(df: pd.DataFrame) -> list[ExtractedEmployee]:
    """Deterministically extract and context-classify employee records from a raw DataFrame."""
    if df.empty:
        return []

    header_row_idx, col_mapping = find_header_row_and_mapping(df)
    if header_row_idx is None or "raw_name" not in col_mapping.values():
        logger.info("Deterministic parser: raw_name column not found in DataFrame.")
        return []

    raw_rows: list[dict[str, Any]] = []
    uan_notes: dict[str, str] = {}

    for r in range(header_row_idx + 1, len(df)):
        row_vals = df.iloc[r].tolist()

        if is_summary_or_total(row_vals):
            continue

        parsed: dict[str, Any] = {
            "raw_name": None,
            "sr_no": None,
            "pf_no": None,
            "uan_no": None,
            "present_days": None,
            "gross_wages": None,
            "gross_raw_text": None,
            "basic_wages": None,
            "basic_raw_text": None,
            "pf_deduction": None,
            "pf_wage": None,
            "pf_ambiguous": None,
            "esi_wage": None,
            "esic_ambiguous": None,
            "remarks": None,
        }

        for col_idx, field in col_mapping.items():
            if col_idx < len(row_vals):
                val = row_vals[col_idx]
                if field == "gross_wages":
                    parsed["gross_raw_text"] = clean_string(val)
                    parsed[field] = clean_number(val)
                elif field == "basic_wages":
                    parsed["basic_raw_text"] = clean_string(val)
                    parsed[field] = clean_number(val)
                elif field in (
                    "present_days",
                    "pf_deduction",
                    "pf_wage",
                    "pf_ambiguous",
                    "esi_wage",
                    "esic_ambiguous",
                ):
                    parsed[field] = clean_number(val)
                else:
                    parsed[field] = clean_string(val)

        raw_name = parsed.get("raw_name")
        if not raw_name:
            continue

        if re.match(r"^\d+$", raw_name) or raw_name.lower() in TOTAL_KEYWORDS:
            continue

        # Detect footer UAN / marital-status annotation rows (e.g., "VIDYA MUDIYAR | 101348123917 | MARRIED")
        gross_num = parsed["gross_wages"]
        basic_txt = (parsed.get("basic_raw_text") or "").upper()
        is_12_digit_uan_in_gross = (
            gross_num is not None
            and gross_num.is_integer()
            and 100_000_000_000 <= gross_num <= 999_999_999_999
        )
        is_footer_note = (
            is_12_digit_uan_in_gross
            or (
                basic_txt in ("MARRIED", "UNMARRIED", "SINGLE", "WIDOW")
                and parsed["present_days"] is None
            )
        )
        if is_footer_note:
            if is_12_digit_uan_in_gross:
                uan_notes[raw_name.strip().upper()] = str(int(gross_num))
            continue

        # Skip non-salary / resigned text rows that carry zero numeric payroll values
        has_any_numeric = any(
            parsed[k] is not None
            for k in (
                "present_days",
                "gross_wages",
                "basic_wages",
                "pf_wage",
                "pf_deduction",
                "pf_ambiguous",
                "esi_wage",
                "esic_ambiguous",
            )
        )
        if not has_any_numeric:
            continue

        raw_rows.append(parsed)

    # First-pass context classification on every row
    has_explicit_pf_wage_col = "pf_wage" in col_mapping.values()
    has_explicit_pf_ded_col = "pf_deduction" in col_mapping.values()
    employees: list[ExtractedEmployee] = []
    row_classifications = []

    for parsed in raw_rows:
        pf_hint = "ambiguous"
        pf_val = parsed["pf_ambiguous"]
        if has_explicit_pf_wage_col and not has_explicit_pf_ded_col:
            pf_hint = "wage"
            pf_val = parsed["pf_wage"]
        elif has_explicit_pf_ded_col and not has_explicit_pf_wage_col:
            pf_hint = "deduction"
            pf_val = parsed["pf_deduction"]

        esic_hint = "wage" if "esi_wage" in col_mapping.values() else "ambiguous"
        esic_val = parsed["esi_wage"] if "esi_wage" in col_mapping.values() else parsed["esic_ambiguous"]

        cls = classify_row_context(
            gross=parsed["gross_wages"],
            basic=parsed["basic_wages"],
            pf_val=pf_val,
            pf_header_hint=pf_hint,
            explicit_pf_wage=parsed["pf_wage"] if (has_explicit_pf_wage_col and has_explicit_pf_ded_col) else None,
            explicit_pf_deduction=parsed["pf_deduction"] if (has_explicit_pf_wage_col and has_explicit_pf_ded_col) else None,
            esic_val=esic_val,
            esic_header_hint=esic_hint,
            explicit_esi_wage=parsed["esi_wage"] if ("esi_wage" in col_mapping.values() and "esic_ambiguous" in col_mapping.values()) else None,
        )
        row_classifications.append((parsed, cls))

    # Build final ExtractedEmployee objects and merge UAN notes if captured from sheet footer
    for parsed, cls in row_classifications:
        name_key = parsed["raw_name"].strip().upper()
        uan = parsed["uan_no"] or uan_notes.get(name_key)

        employees.append(
            ExtractedEmployee(
                raw_name=parsed["raw_name"],
                pf_no=parsed["pf_no"],
                uan_no=uan,
                present_days=parsed["present_days"],
                gross_wages=parsed["gross_wages"],
                basic_wages=parsed["basic_wages"],
                pf_deduction=cls.pf_deduction,
                pf_wage=cls.pf_wage,
                esi_wage=cls.esi_wage,
                esic_deduction=cls.esic_deduction,
                esic_wage_status=cls.esic_wage_status,
                esic_employee_amount_calculated=cls.esic_employee_amount_calculated,
                pf_employee_amount_calculated=cls.pf_employee_amount_calculated,
                pf_employer_amount_calculated=cls.pf_employer_amount_calculated,
                classification_confidence=cls.confidence,
                classification_reasoning=cls.reasoning or None,
                remarks=parsed["remarks"],
            )
        )

    return employees


def extract_sheet_month_key(sheet_name: str, df: pd.DataFrame) -> tuple[int, int] | None:
    """Detect (year, month) from sheet name (e.g. \"Oct'26\") or top rows date."""
    # 1. Check sheet name for month + optional 2/4 digit year
    s_clean = re.sub(r"[^a-zA-Z0-9\s]", " ", sheet_name).lower().strip()
    tokens = s_clean.split()
    found_month = None
    found_year = None
    for t in tokens:
        if t in MONTH_MAP:
            found_month = MONTH_MAP[t]
        elif re.match(r"^20\d{2}$", t):
            found_year = int(t)
        elif re.match(r"^\d{2}$", t):
            found_year = 2000 + int(t)

    if found_month is not None:
        return (found_year or 2026, found_month)

    # 2. Scan top 5 rows for date objects / strings (e.g. 2026-10-01)
    for r in range(min(5, len(df))):
        for val in df.iloc[r]:
            if isinstance(val, (datetime, date, pd.Timestamp)):
                return (val.year, val.month)
            if isinstance(val, str):
                m = re.search(r"(20\d{2})[-/](\d{1,2})[-/]\d{1,2}", val)
                if m:
                    return (int(m.group(1)), int(m.group(2)))

    return None


def select_relevant_sheets(
    sheet_records: list[tuple[str, list[ExtractedEmployee], tuple[int, int] | None]]
) -> tuple[list[ExtractedEmployee], list[str], str | None]:
    """Select either the latest chronological monthly sheet or merge non-monthly sheets."""
    if not sheet_records:
        return [], [], None

    if len(sheet_records) == 1:
        name, emps, _ = sheet_records[0]
        return emps, [name], None

    # Check if sheets represent multiple months
    month_keys = [m for _, _, m in sheet_records if m is not None]
    distinct_months = set(month_keys)

    if len(distinct_months) >= 2:
        # Multi-month workbook: select the sheet with the latest (year, month)
        latest_idx = max(
            range(len(sheet_records)),
            key=lambda i: sheet_records[i][2] if sheet_records[i][2] is not None else (0, 0),
        )
        sel_name, sel_emps, _ = sheet_records[latest_idx]
        skipped = [s[0] for idx, s in enumerate(sheet_records) if idx != latest_idx]
        msg = (
            f'Multi-month workbook detected ({len(sheet_records)} tabs). '
            f'Automatically selected latest monthly sheet "{sel_name}" ({len(sel_emps)} employees; '
            f'skipped older tabs: {skipped}).'
        )
        return sel_emps, [sel_name], msg

    # Check if employee names heavily overlap (>40%) across sheets even without date labels
    first_names = {e.raw_name.upper() for e in sheet_records[0][1]}
    last_names = {e.raw_name.upper() for e in sheet_records[-1][1]}
    if first_names and last_names:
        overlap = len(first_names & last_names) / min(len(first_names), len(last_names))
        if overlap > 0.4:
            sel_name, sel_emps, _ = sheet_records[-1]
            skipped = [s[0] for s in sheet_records[:-1]]
            msg = (
                f'Recurring employee sheets detected ({len(sheet_records)} tabs). '
                f'Selected latest sheet "{sel_name}" ({len(sel_emps)} employees; skipped: {skipped}).'
            )
            return sel_emps, [sel_name], msg

    # Otherwise, sheets represent distinct groups/departments -> merge all
    merged: list[ExtractedEmployee] = []
    names: list[str] = []
    for s_name, s_emps, _ in sheet_records:
        merged.extend(s_emps)
        names.append(s_name)
    return merged, names, None


def read_csv_robust(file_path: str) -> pd.DataFrame:
    """Read a CSV file robustly, handling title lines, comments, and jagged rows."""
    try:
        return pd.read_csv(file_path, header=None, comment="#")
    except Exception:
        pass

    try:
        with open(file_path, "r", encoding="utf-8", errors="replace") as f:
            lines = f.readlines()

        best_line_idx = 0
        max_delim = 0
        for i, line in enumerate(lines[:30]):
            clean = line.strip()
            if not clean or clean.startswith(("#", "//")):
                continue
            count = clean.count(",")
            if count > max_delim:
                max_delim = count
                best_line_idx = i

        return pd.read_csv(file_path, skiprows=best_line_idx, header=None, on_bad_lines="skip")
    except Exception:
        return pd.read_csv(file_path, header=None, on_bad_lines="skip", engine="python")


def decode_cids(text: str) -> str:
    """Decode subset-font CIDs if present in PDF text."""
    if "(cid:" in text:
        return re.sub(r"\(cid:(\d+)\)", lambda m: chr(int(m.group(1)) + 29), text)
    return text


def extract_from_pdf(file_path: str) -> list[ExtractedEmployee]:
    """Extract employee payroll data from PDF files deterministically."""
    employees: list[ExtractedEmployee] = []
    line_regex = re.compile(
        r"^\s*(\d+)\s+(?:(\d+)\s+)?([A-Za-z\s\.\,\-]+?)\s+(\d{1,2}(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)"
    )

    try:
        import pdfplumber
        with pdfplumber.open(file_path) as pdf:
            for page in pdf.pages:
                tables = page.extract_tables()
                table_extracted = False
                for t in tables:
                    if t and len(t) >= 2:
                        df = pd.DataFrame(t)
                        df = df.map(lambda x: decode_cids(str(x)) if pd.notna(x) else x)
                        emps = extract_from_dataframe(df)
                        if emps:
                            employees.extend(emps)
                            table_extracted = True

                if not table_extracted:
                    raw_text = page.extract_text() or ""
                    decoded = decode_cids(raw_text)
                    for line in decoded.splitlines():
                        m = line_regex.match(line.strip())
                        if m:
                            sr, pf_no, name, days, amount, pf_amt = m.groups()
                            clean_name = name.strip()
                            if "Employee" in clean_name or "Payable" in clean_name or "Total" in clean_name:
                                continue
                            gross_val = float(amount)
                            pf_raw_val = float(pf_amt)
                            cls = classify_row_context(
                                gross=gross_val,
                                basic=None,
                                pf_val=pf_raw_val,
                                pf_header_hint="ambiguous",
                            )
                            employees.append(
                                ExtractedEmployee(
                                    raw_name=clean_name,
                                    pf_no=pf_no,
                                    present_days=float(days),
                                    gross_wages=gross_val,
                                    pf_deduction=cls.pf_deduction,
                                    pf_wage=cls.pf_wage,
                                    pf_employee_amount_calculated=cls.pf_employee_amount_calculated,
                                    pf_employer_amount_calculated=cls.pf_employer_amount_calculated,
                                    classification_confidence=cls.confidence,
                                    classification_reasoning=cls.reasoning or None,
                                )
                            )
    except Exception as exc:
        logger.warning(f"Deterministic PDF parser exception: {exc}")

    return employees


def try_deterministic_extraction(file_path: str, file_ext: str) -> ExtractionResult | None:
    """Attempt deterministic extraction for tabular files (.xlsx, .xls, .csv, .pdf)."""
    ext = file_ext.lower()
    if ext not in (".xlsx", ".xls", ".csv", ".pdf"):
        return None

    try:
        all_employees: list[ExtractedEmployee] = []
        parsed_sheets: list[str] = []
        extra_note: str | None = None

        if ext in (".xlsx", ".xls"):
            xls = pd.ExcelFile(file_path)
            sheet_records: list[tuple[str, list[ExtractedEmployee], tuple[int, int] | None]] = []
            for sheet_name in xls.sheet_names:
                df = pd.read_excel(xls, sheet_name=sheet_name, header=None)
                sheet_emps = extract_from_dataframe(df)
                if sheet_emps:
                    month_key = extract_sheet_month_key(sheet_name, df)
                    sheet_records.append((sheet_name, sheet_emps, month_key))
            xls.close()

            all_employees, parsed_sheets, extra_note = select_relevant_sheets(sheet_records)
        elif ext == ".csv":
            df = read_csv_robust(file_path)
            sheet_emps = extract_from_dataframe(df)
            if sheet_emps:
                all_employees.extend(sheet_emps)
                parsed_sheets.append("CSV")
        elif ext == ".pdf":
            sheet_emps = extract_from_pdf(file_path)
            if sheet_emps:
                all_employees.extend(sheet_emps)
                parsed_sheets.append("PDF")

        if all_employees:
            notes = (
                f"Deterministic Indian Payroll Classifier: {len(all_employees)} employees extracted "
                f"from {parsed_sheets}."
            )
            if extra_note:
                notes = f"{extra_note} ({notes})"
            logger.info(notes)
            return ExtractionResult(
                employees=all_employees,
                extraction_notes=notes,
            )

    except Exception as exc:
        logger.warning(f"Deterministic extraction failed, will fall back to AI: {exc}")

    return None
