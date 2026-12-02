"""Pre-parser service for base template and client payroll files."""

import base64
from pathlib import Path
import re

import pandas as pd
import xlrd
from openpyxl import load_workbook
from openpyxl.workbook import Workbook

from models.schemas import BaseEmployee


def load_base_workbook(file_path: str) -> Workbook:
    """Load base workbook, supporting both modern .xlsx (OpenXML) and legacy .xls (BIFF8)."""
    with open(file_path, "rb") as f:
        header = f.read(8)

    # Legacy Excel 97-2003 OLE2 Compound File starts with D0 CF 11 E0 A1 B1 1A E1
    if header.startswith(b"\xd0\xcf\x11\xe0"):
        wb = Workbook()
        ws = wb.active
        rb = xlrd.open_workbook(file_path)
        r_sheet = rb.sheet_by_index(0)
        ws.title = r_sheet.name
        for r in range(r_sheet.nrows):
            for c in range(r_sheet.ncols):
                val = r_sheet.cell_value(r, c)
                if val != "":
                    # Normalize integers read as floats by xlrd (e.g. 104.0 -> 104)
                    if isinstance(val, float) and val.is_integer():
                        val = int(val)
                    ws.cell(row=r + 1, column=c + 1, value=val)
        return wb

    return load_workbook(file_path)


def parse_base_template(file_path: str) -> tuple[Workbook, list[BaseEmployee]]:
    """Parse the base Excel template, preserving formulas/formatting.

    Row 1 = metadata (preserved untouched).
    Row 2 = column headers.
    Rows 3+ = employee data.

    Returns:
        A tuple of (workbook, list of BaseEmployee).
    """
    wb: Workbook = load_base_workbook(file_path)
    ws = wb.active

    employees: list[BaseEmployee] = []

    for r in range(3, ws.max_row + 1):
        code_raw = ws.cell(row=r, column=1).value
        code = re.sub(r"_x00[0-9a-fA-F]{2}_", " ", str(code_raw or "")).strip()
        if code.endswith(".0"):
            code = code[:-2]

        name_raw = ws.cell(row=r, column=2).value
        name_clean = re.sub(r"_x00[0-9a-fA-F]{2}_", " ", str(name_raw or ""))
        name_clean = re.sub(r"[\r\n\t]+", " ", name_clean)
        name = re.sub(r"\s+", " ", name_clean).strip()

        # Skip rows where both Code and Name are empty
        if not code and not name:
            continue

        cat_clean = re.sub(r"_x00[0-9a-fA-F]{2}_", " ", str(ws.cell(row=r, column=3).value or ""))
        category = re.sub(r"\s+", " ", cat_clean).strip() or None

        pf_raw = ws.cell(row=r, column=9).value
        pf_no = re.sub(r"_x00[0-9a-fA-F]{2}_", " ", str(pf_raw or "")).strip() or None
        if pf_no and pf_no.endswith(".0"):
            pf_no = pf_no[:-2]

        esi_raw = ws.cell(row=r, column=10).value
        esi_no = re.sub(r"_x00[0-9a-fA-F]{2}_", " ", str(esi_raw or "")).strip() or None
        if esi_no and esi_no.endswith(".0"):
            esi_no = esi_no[:-2]

        row_index = r - 3  # 0-based index

        employees.append(
            BaseEmployee(
                code=code,
                name=name,
                category=category,
                pf_no=pf_no,
                esi_no=esi_no,
                row_index=row_index,
            )
        )

    return wb, employees


def _detect_header_row(df: pd.DataFrame) -> int | None:
    """Find the first row where >= 3 cells are non-null strings."""
    for idx in range(len(df)):
        row = df.iloc[idx]
        string_count = sum(
            1 for val in row if isinstance(val, str) and val.strip()
        )
        if string_count >= 3:
            return idx
    return None


def _clean_dataframe(df: pd.DataFrame) -> pd.DataFrame:
    """Auto-detect header, drop summary rows, and return a cleaned DataFrame."""
    # Drop completely empty rows
    df = df.dropna(how="all").reset_index(drop=True)

    # Auto-detect header row
    header_idx = _detect_header_row(df)
    if header_idx is not None:
        df.columns = df.iloc[header_idx].astype(str)
        df = df.iloc[header_idx + 1 :].reset_index(drop=True)

    # Drop rows where the first column contains total/summary keywords
    first_col = df.columns[0] if len(df.columns) > 0 else None
    if first_col is not None:
        summary_keywords = {"total", "grand total", "sub total"}
        mask = df[first_col].apply(
            lambda v: str(v).strip().lower() not in summary_keywords
            if pd.notna(v)
            else True
        )
        df = df[mask].reset_index(drop=True)

    return df


def parse_client_file(file_path: str, file_ext: str) -> tuple[str, bool]:
    """Parse a client payroll file into a content string.

    Supports .xlsx, .xls, .csv, and .pdf formats.

    Returns:
        A tuple of (content_string, is_pdf).
    """
    ext = file_ext.lower()

    if ext in (".xlsx", ".xls"):
        xls = pd.ExcelFile(file_path)
        sheet_parts: list[str] = []

        for sheet_name in xls.sheet_names:
            df = pd.read_excel(xls, sheet_name=sheet_name, header=None)
            df = _clean_dataframe(df)

            if df.empty:
                continue

            markdown = df.to_markdown(index=False)
            sheet_parts.append(f"### Sheet: {sheet_name}\n\n{markdown}")

        xls.close()
        combined = "\n\n".join(sheet_parts)
        return combined, False

    if ext == ".csv":
        df = pd.read_csv(file_path, header=None)
        df = _clean_dataframe(df)
        markdown = df.to_markdown(index=False)
        return markdown, False

    if ext == ".pdf":
        pdf_bytes = Path(file_path).read_bytes()
        b64_string = base64.b64encode(pdf_bytes).decode("utf-8")
        return b64_string, True

    raise ValueError(f"Unsupported file extension: {file_ext}")
