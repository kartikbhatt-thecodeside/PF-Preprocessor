"""Excel export service for writing matched payroll data back to the base template."""

import re
from openpyxl import load_workbook
from openpyxl.styles import Border, Font, Side
from openpyxl.workbook import Workbook

from config import Settings
from models.schemas import MatchResult, MatchStatus


def _clean_numeric_total(val: float) -> int | float:
    rounded = round(val, 2)
    return int(rounded) if rounded.is_integer() else rounded


def write_updated_base(
    workbook: Workbook, matches: list[MatchResult], output_path: str
) -> str:
    """Write confirmed match data into the base workbook and save.

    Column mapping (1-indexed):
        E (5) = pay_days
        F (6) = pf_wage
        G (7) = esi_wage
        H (8) = gross_wage

    Business Rule:
        Employees in the customer software base template who do NOT appear in the
        client's monthly payroll file are ex-employees who no longer work at the company.
        They MUST be ignored/removed from the final exported Excel. Only active,
        confirmed employees are preserved.

    Preserves:
        - Row 1: Metadata row untouched.
        - Row 2: Headers untouched.
        - Rows 3+: Only confirmed active employees who were present in the client file.

    Args:
        workbook: The base template workbook (with formulas/formatting preserved).
        matches: List of MatchResult objects from the matching engine.
        output_path: Destination file path for the saved workbook.

    Returns:
        The output_path where the workbook was saved.
    """
    ws = workbook.active

    # Identify base row indices that were confirmed matches
    matched_base_indices: set[int] = set()
    for match in matches:
        if (
            match.confirmed
            and match.match_status != MatchStatus.UNMATCHED
            and match.base_row_index is not None
        ):
            matched_base_indices.add(match.base_row_index)

    # 1. Write matched values to the corresponding base rows
    for match in matches:
        if not match.confirmed or match.match_status == MatchStatus.UNMATCHED:
            continue

        if match.base_row_index is None:
            continue

        excel_row = match.base_row_index + 3

        # Sanitize any Excel XML control codes like _x000D_ in the preserved Name column
        orig_name_val = ws.cell(row=excel_row, column=2).value
        if isinstance(orig_name_val, str) and "_x00" in orig_name_val:
            cleaned_name = re.sub(r"_x00[0-9a-fA-F]{2}_", " ", orig_name_val)
            cleaned_name = re.sub(r"\s+", " ", cleaned_name).strip()
            ws.cell(row=excel_row, column=2, value=cleaned_name)

        if match.pay_days is not None:
            ws.cell(row=excel_row, column=5, value=match.pay_days)

        if match.pf_wage is not None:
            ws.cell(row=excel_row, column=6, value=match.pf_wage)

        if match.esi_wage is not None:
            ws.cell(row=excel_row, column=7, value=match.esi_wage)

        if match.gross_wage is not None:
            ws.cell(row=excel_row, column=8, value=match.gross_wage)

    # 2. Ignore/delete all rows in base template that were not in client input file
    # Iterate from bottom to top so row indices remain valid during deletion
    for row in range(ws.max_row, 2, -1):
        base_idx = row - 3
        if base_idx not in matched_base_indices:
            ws.delete_rows(row, 1)

    # 3. Append summary Total row below PF Wage (Col F), ESI Wage (Col G), Gross Wage (Col H)
    last_emp_row = ws.max_row
    if last_emp_row >= 3:
        total_row = last_emp_row + 1
        pf_sum = 0.0
        esi_sum = 0.0
        gross_sum = 0.0

        for r in range(3, last_emp_row + 1):
            v_pf = ws.cell(row=r, column=6).value
            v_esi = ws.cell(row=r, column=7).value
            v_gross = ws.cell(row=r, column=8).value
            if isinstance(v_pf, (int, float)):
                pf_sum += float(v_pf)
            if isinstance(v_esi, (int, float)):
                esi_sum += float(v_esi)
            if isinstance(v_gross, (int, float)):
                gross_sum += float(v_gross)

        bold_font = Font(bold=True)
        thin_side = Side(style="thin", color="000000")
        total_border = Border(top=thin_side, bottom=thin_side)

        label_cell = ws.cell(row=total_row, column=2, value="Total")
        label_cell.font = bold_font
        label_cell.border = total_border

        for col_idx, total_val in (
            (6, pf_sum),
            (7, esi_sum),
            (8, gross_sum),
        ):
            c = ws.cell(row=total_row, column=col_idx, value=_clean_numeric_total(total_val))
            c.font = bold_font
            c.border = total_border

    workbook.save(output_path)

    # 4. Deterministic post-write Excel checksum verification
    if last_emp_row >= 3:
        expected_rows = len(matched_base_indices)
        verify_wb = load_workbook(output_path, read_only=True, data_only=True)
        try:
            v_ws = verify_wb.active
            actual_emp_rows = max(0, v_ws.max_row - 3)  # minus Row 1, Row 2, and final Total row
            if actual_emp_rows != expected_rows:
                raise ValueError(
                    f"Post-write verification failed: expected {expected_rows} active employee rows, found {actual_emp_rows}"
                )
        finally:
            verify_wb.close()

    return output_path
