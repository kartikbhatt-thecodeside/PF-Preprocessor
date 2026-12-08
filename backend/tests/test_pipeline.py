"""End-to-end unit tests for deterministic parsing, matching engine, and Excel export."""

import os
import shutil
import tempfile
import openpyxl
import pandas as pd

from models.schemas import MatchStatus
from services.file_parser import parse_base_template
from services.deterministic_extractor import try_deterministic_extraction
from services.matching_engine import match_employees
from services.excel_writer import write_updated_base


def create_sample_base_template(path: str):
    """Create a realistic base_template.xlsx matching exact user specifications."""
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Sheet1"

    # Row 1: Metadata row (MUST be preserved completely untouched)
    ws.cell(row=1, column=1, value="Attandence For Month: OCT-2026 | Plant: Thane Unit-1")

    # Row 2: Headers
    headers = [
        "Code",        # Col A (1)
        "Name",        # Col B (2)
        "Category",    # Col C (3)
        "Work Days",   # Col D (4)
        "Pay Days",    # Col E (5)
        "PF Wage",     # Col F (6)
        "ESI Wage",    # Col G (7)
        "Gross Wage",  # Col H (8)
        "PF No",       # Col I (9)
        "ESI No",      # Col J (10)
        "Department",  # Col K (11)
    ]
    for col_idx, h in enumerate(headers, start=1):
        ws.cell(row=2, column=col_idx, value=h)

    # Rows 3+: Active employee roster
    roster = [
        # Col A, Col B, Col C, Col D, Col E, Col F, Col G, Col H, Col I, Col J, Col K
        ("EMP001", "SONA SHYAMDAS DHAWANI", "Staff", 31, None, None, None, None, "MH/BAN/0012345/000/0000001", "3100123456", "Accounts"),
        ("EMP002", "MAMTA M. JAIN", "Worker", 31, None, None, None, None, "MH/BAN/0012345/000/0000002", "3100123457", "Production"),
        ("EMP003", "RAJESH KUMAR SHARMA", "Worker", 31, None, None, None, None, "MH/BAN/0012345/000/0000003", None, "Packing"),
        ("EMP004", "ANIL SURYANARAYAN PATEL", "Staff", 31, None, None, None, None, "MH/BAN/0012345/000/0000004", "3100123459", "Dispatch"),
    ]

    for row_offset, emp in enumerate(roster, start=3):
        for col_idx, val in enumerate(emp, start=1):
            if val is not None:
                ws.cell(row=row_offset, column=col_idx, value=val)

    wb.save(path)


def create_sample_client_excel(path: str):
    """Create a realistic client payroll file with title rows, total row, and edge cases."""
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Monthly Attendance"

    # Title rows 1-2
    ws.cell(row=1, column=1, value="M/S ABC LOGISTICS AND SECURITY SERVICES")
    ws.cell(row=2, column=1, value="MONTHLY WAGES REGISTER FOR OCTOBER 2026")

    # Row 3: Headers
    headers = [
        "Sr No",
        "Employee Name",
        "PF A/C Number",
        "Days Worked",
        "Gross Salary",
        "P.F. Deduction",
        "Remarks",
    ]
    for col_idx, h in enumerate(headers, start=1):
        ws.cell(row=3, column=col_idx, value=h)

    # Data rows 4-7
    data = [
        # 1. Surname-first name + fractional days (30.5) + exact PF No
        (1, "Dhawani Sona Shyamdas", "MH/BAN/0012345/000/0000001", 30.5, 25000.0, 1800.0, "Present"),
        # 2. Half name (Mamta M. Jain in base, Mamta Jain here)
        (2, "Mamta Jain", "MH/BAN/0012345/000/0000002", 26.0, 18000.0, 1500.0, "Worker"),
        # 3. Reordered name without PF no
        (3, "Sharma Rajesh Kumar", None, 31.0, 20000.0, 1800.0, None),
        # 4. New joiner / unmatched in base
        (4, "Sunita Ramesh Jadhav", "MH/BAN/9999999/000/0000001", 20.0, 14000.0, 1200.0, "New Joiner"),
    ]

    for row_offset, row in enumerate(data, start=4):
        for col_idx, val in enumerate(row, start=1):
            if val is not None:
                ws.cell(row=row_offset, column=col_idx, value=val)

    # Footer Total row (row 8) - must be ignored!
    ws.cell(row=8, column=1, value="Grand Total")
    ws.cell(row=8, column=4, value=107.5)
    ws.cell(row=8, column=5, value=77000.0)
    ws.cell(row=8, column=6, value=6300.0)

    wb.save(path)


def test_full_deterministic_pipeline():
    temp_dir = tempfile.mkdtemp()
    try:
        base_path = os.path.join(temp_dir, "base_template.xlsx")
        client_path = os.path.join(temp_dir, "client_oct.xlsx")
        output_path = os.path.join(temp_dir, "updated_base.xlsx")

        create_sample_base_template(base_path)
        create_sample_client_excel(client_path)

        # 1. Test Base Template Parsing
        wb, base_employees = parse_base_template(base_path)
        assert len(base_employees) == 4
        assert base_employees[0].name == "SONA SHYAMDAS DHAWANI"
        assert base_employees[0].code == "EMP001"
        assert base_employees[0].row_index == 0
        assert base_employees[1].name == "MAMTA M. JAIN"
        assert base_employees[1].row_index == 1

        # 2. Test Deterministic Client File Extraction
        ext_result = try_deterministic_extraction(client_path, ".xlsx")
        assert ext_result is not None
        assert len(ext_result.employees) == 4  # Total row must be excluded!

        # Check extracted fields
        emp_map = {e.raw_name: e for e in ext_result.employees}
        assert "Dhawani Sona Shyamdas" in emp_map
        dhawani = emp_map["Dhawani Sona Shyamdas"]
        assert dhawani.present_days == 30.5
        assert dhawani.gross_wages == 25000.0
        assert dhawani.pf_deduction == 1800.0
        assert dhawani.pf_no == "MH/BAN/0012345/000/0000001"

        assert "Grand Total" not in emp_map

        # 3. Test Matching Engine & PF Wage Derivation
        pf_rate = 0.12
        summary = match_employees(base_employees, ext_result.employees, pf_rate=pf_rate)

        assert summary.matched >= 2
        assert summary.unmatched == 1  # Sunita Jadhav is not in base

        # Check Sona Dhawani (Tier 1 exact PF match)
        sona_match = next(m for m in summary.matches if m.extracted.raw_name == "Dhawani Sona Shyamdas")
        assert sona_match.match_status == MatchStatus.EXACT_PF
        assert sona_match.base_name == "SONA SHYAMDAS DHAWANI"
        assert sona_match.pay_days == 30.5
        # PF wage derived: round(1800 / 0.12) = 15000
        assert sona_match.pf_wage == 15000.0
        assert sona_match.pf_wage_source == "DERIVED"
        assert sona_match.gross_wage == 25000.0
        assert sona_match.confirmed is True

        # Check Sharma Rajesh Kumar (Tier 2 high token_sort_ratio match)
        rajesh_match = next(m for m in summary.matches if m.extracted.raw_name == "Sharma Rajesh Kumar")
        assert rajesh_match.match_status in (MatchStatus.FUZZY_HIGH, MatchStatus.EXACT_PF)
        assert rajesh_match.base_name == "RAJESH KUMAR SHARMA"
        assert rajesh_match.pf_wage == 15000.0  # round(1800 / 0.12)
        assert rajesh_match.pf_wage_source == "DERIVED"

        # Check Mamta Jain (Tier 1 or Tier 2 match)
        mamta_match = next(m for m in summary.matches if m.extracted.raw_name == "Mamta Jain")
        assert mamta_match.base_name == "MAMTA M. JAIN"
        assert mamta_match.pf_wage == 12500.0  # round(1500 / 0.12)

        # Check Sunita Jadhav (Unmatched new joiner)
        sunita_match = next(m for m in summary.unmatched_client)
        assert sunita_match.match_status == MatchStatus.UNMATCHED
        assert sunita_match.extracted.raw_name == "Sunita Ramesh Jadhav"

        # 4. Test Excel Export
        confirmed = [m for m in summary.matches if m.confirmed and m.match_status != MatchStatus.UNMATCHED]
        saved_path = write_updated_base(wb, confirmed, output_path)
        assert os.path.exists(saved_path)

        # Verify the exported Excel preserves everything
        out_wb = openpyxl.load_workbook(saved_path)
        out_ws = out_wb.active

        # Metadata Row 1 MUST BE UNTOUCHED
        assert out_ws.cell(row=1, column=1).value == "Attandence For Month: OCT-2026 | Plant: Thane Unit-1"

        # Row 2 headers untouched
        assert out_ws.cell(row=2, column=1).value == "Code"
        assert out_ws.cell(row=2, column=5).value == "Pay Days"
        assert out_ws.cell(row=2, column=6).value == "PF Wage"
        assert out_ws.cell(row=2, column=8).value == "Gross Wage"
        assert out_ws.cell(row=2, column=11).value == "Department"

        # Row 3 (Sona Dhawani): Col E, F, H populated, Col A, B, C, I, K untouched
        assert out_ws.cell(row=3, column=1).value == "EMP001"
        assert out_ws.cell(row=3, column=2).value == "SONA SHYAMDAS DHAWANI"
        assert out_ws.cell(row=3, column=5).value == 30.5
        assert out_ws.cell(row=3, column=6).value == 15000.0
        assert out_ws.cell(row=3, column=8).value == 25000.0
        assert out_ws.cell(row=3, column=11).value == "Accounts"

        # Verified: Anil Patel (EMP004 - unmatched base employee who left the company)
        # MUST BE IGNORED / REMOVED from the final Excel, with NO extra Total row!
        codes_in_final = [out_ws.cell(row=r, column=1).value for r in range(3, out_ws.max_row + 1)]
        assert "EMP004" not in codes_in_final, "Inactive employee EMP004 was not removed from final Excel!"
        assert len(codes_in_final) == 3, f"Expected 3 active employee rows with no Total row, found {len(codes_in_final)}"
        assert out_ws.max_row == 5, f"Expected max_row=5 (no Total row), got {out_ws.max_row}"

        # Summary totals on review screen match confirmed exportable rows (including ESI Wage)
        assert summary.total_pf_wage == 42500.0
        assert summary.total_esi_wage == 0.0
        assert summary.total_gross == 63000.0

        print("\nALL PIPELINE TESTS PASSED COMPLETELY AND DETERMINISTICALLY!")

    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)


def test_edge_cases_csv_and_explicit_pf_wage():
    """Test CSV parsing, currency symbols, and explicit PF Wage columns."""
    temp_dir = tempfile.mkdtemp()
    try:
        csv_path = os.path.join(temp_dir, "payroll.csv")
        csv_content = """# Title: Client Payroll Export
# Export Date: 2026-10-31
Employee Name,PF No,Working Days,Gross Earnings,PF Wages,EPF Deduction,ESI Wages,Notes
KAVITA RAJESH GUPTA,MH/BAN/0099881,28.0,"₹ 32,500.00","₹ 15,000.00","₹ 1,800.00","₹ 21,000.00",Confirmed
VIJAY PRATAP SINGH,MH/BAN/0099882,30.0,"₹ 18,000.00",,"₹ 1,200.00",,Regular
Total,,58.0,"₹ 50,500.00","₹ 15,000.00","₹ 3,000.00",,Summary
"""
        with open(csv_path, "w", encoding="utf-8") as f:
            f.write(csv_content)

        ext_result = try_deterministic_extraction(csv_path, ".csv")
        assert ext_result is not None
        assert len(ext_result.employees) == 2  # Total row skipped

        e1 = ext_result.employees[0]
        assert e1.raw_name == "KAVITA RAJESH GUPTA"
        assert e1.present_days == 28.0
        assert e1.gross_wages == 32500.0
        assert e1.pf_wage == 15000.0  # Explicitly extracted!
        assert e1.pf_deduction == 1800.0
        assert e1.esi_wage == 21000.0

        e2 = ext_result.employees[1]
        assert e2.raw_name == "VIJAY PRATAP SINGH"
        assert e2.present_days == 30.0
        assert e2.gross_wages == 18000.0
        assert e2.pf_wage is None  # Missing in source file
        assert e2.pf_deduction == 1200.0

        # Now test matching with PF wage derivation
        base_emps = [
            # Base employee matching e1
            parse_base_template.__globals__["BaseEmployee"](
                row_index=0, code="EMP010", name="KAVITA R GUPTA", pf_no="MH/BAN/0099881"
            ),
            # Base employee matching e2
            parse_base_template.__globals__["BaseEmployee"](
                row_index=1, code="EMP011", name="VIJAY PRATAP SINGH", pf_no="MH/BAN/0099882"
            ),
        ]
        summary = match_employees(base_emps, ext_result.employees, pf_rate=0.12)
        assert summary.matched == 2

        m1 = next(m for m in summary.matches if m.extracted.raw_name == "KAVITA RAJESH GUPTA")
        assert m1.pf_wage == 15000.0
        assert m1.pf_wage_source == "EXTRACTED"  # Used explicit extracted column

        m2 = next(m for m in summary.matches if m.extracted.raw_name == "VIJAY PRATAP SINGH")
        assert m2.pf_wage == 10000.0  # round(1200 / 0.12)
        assert m2.pf_wage_source == "DERIVED"  # Derived from deduction

        print("EDGE CASES (CSV, CURRENCY SIGNS, EXPLICIT PF WAGE) PASSED!")
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)


def test_legacy_xls_and_pdf_real_session():
    """Verify the real user session with legacy .xls base template and statement PDF."""
    user_base = r"data/uploads/035da81a-71e1-41ac-b5d3-9491a712104e/base_template.xlsx"
    user_pdf = r"data/uploads/035da81a-71e1-41ac-b5d3-9491a712104e/PF STATEMENT AUGUST 26 (2).pdf"

    if os.path.exists(user_base) and os.path.exists(user_pdf):
        wb, base_employees = parse_base_template(user_base)
        assert len(base_employees) == 157
        assert base_employees[0].name == "AMISHA GIRISHCHANDRA DAVE"
        assert base_employees[0].code == "104"
        assert base_employees[0].pf_no == "587"

        # Test deterministic extraction from the PDF
        ext_result = try_deterministic_extraction(user_pdf, ".pdf")
        assert ext_result is not None
        assert len(ext_result.employees) == 124
        assert ext_result.employees[0].raw_name == "MAKWANA NAYANA SHANTILAL"
        assert ext_result.employees[0].present_days == 28.0
        assert ext_result.employees[0].gross_wages == 4664.0
        assert ext_result.employees[0].pf_deduction == 560.0

        print("REAL USER SESSION (LEGACY .XLS + PDF STATEMENT) PARSED 100% CLEANLY!")


def test_indian_name_matching():
    """Verify strict Indian name matching rules according to user specifications:
    - Surnames alone NEVER match (score = 0.0, rejected).
    - Surname + Given Name match = high confidence (>= 90%).
    - Surname + Secondary/spouse match but different given name = needs review (75-89%).
    - Aadhaar format vs Surname-first format handles reordering properly.
    """
    from services.indian_name_matcher import match_indian_names

    # 1. Sole surname matches MUST BE REJECTED (0.0)
    score, reason = match_indian_names("MAKWANA NAYANA SHANTILAL", "KAPILABEN ASHOKBHAI MAKWANA")
    assert score == 0.0, f"Expected 0.0 for surname-only match, got {score}"
    assert reason == "ONLY_SURNAME_MATCHED_REJECTED"

    score, reason = match_indian_names("VASAVA REKHABEN NAGINBHAI", "DAKSHABEN AMIRBHAI VASAVA")
    assert score == 0.0, f"Expected 0.0 for surname-only match, got {score}"
    assert reason == "ONLY_SURNAME_MATCHED_REJECTED"

    score, reason = match_indian_names("PATEL JIGARBHAI BABUBHAI", "AJAYBHAI BHAILALBHAI PATEL")
    assert score == 0.0, f"Expected 0.0 for surname-only match, got {score}"
    assert reason == "ONLY_SURNAME_MATCHED_REJECTED"

    score, reason = match_indian_names("PARMAR JAYABEN MAHESHBHAI", "SAVITABEN SOMABHAI PARMAR")
    assert score == 0.0, f"Expected 0.0 for surname-only match, got {score}"
    assert reason == "ONLY_SURNAME_MATCHED_REJECTED"

    score, reason = match_indian_names("PARMAR JAGRUTIBEN HARESHBHAI", "LATABEN DINESHBHAI PARMAR")
    assert score == 0.0, f"Expected 0.0 for surname-only match, got {score}"
    assert reason == "ONLY_SURNAME_MATCHED_REJECTED"

    score, reason = match_indian_names("SHAH PRITI BHAVINKUMAR", "RITI RAJAN SHAH")
    assert score == 0.0, f"Expected 0.0 for rhyming false positive, got {score}"

    # 2. Genuine name matches (Aadhaar order vs Surname-first order, honorific suffixes stripped)
    score, reason = match_indian_names("CHETAN RAJENDRABHAI GOHIL", "GOHIL CHETAN RAJENDRA")
    assert score >= 90.0, f"Expected >= 90.0 for true match, got {score}"

    score, reason = match_indian_names("KAPILABEN ASHOKBHAI MAKWANA", "MAKWANA KAPILA ASHOK")
    assert score >= 90.0, f"Expected >= 90.0 for true match, got {score}"

    score, reason = match_indian_names("SINGH SUNITA", "SINGH SUNITA BHUPENDRAKUMAR")
    assert score >= 90.0, f"Expected >= 90.0 for true match, got {score}"

    score, reason = match_indian_names("MAMTA M. JAIN", "MAMTA JAIN")
    assert score >= 90.0, f"Expected >= 90.0 for true match, got {score}"

    score, reason = match_indian_names("DHAWANI SONA SHYAMDAS", "SONA SHYAMDAS DHAWANI")
    assert score == 100.0, f"Expected 100.0 for exact reorder, got {score}"

    # 3. Ambiguous family relationship (Husband vs Wife) -> Flagged for review (75-89%)
    score, reason = match_indian_names("PATEL ANAMIKA KAMLESH", "KAMLESH CHUNILAL PATEL")
    assert 75.0 <= score < 90.0, f"Expected review score (75-89), got {score}"
    assert reason == "SURNAME_PLUS_SECONDARY_REVIEW"

    # 4. Same surname and given name, but different father / middle name -> Review
    score, reason = match_indian_names("PATEL RAKESH BACHUBHAI", "RAKESH BHAILALBHAI PATEL")
    assert 75.0 <= score < 90.0, f"Expected review score (75-89), got {score}"
    assert reason == "SURNAME_AND_GIVEN_MATCH_DIFFERENT_MIDDLE"

    print("INDIAN NAME MATCHING RULES STRICTLY VALIDATED (0% FALSE POSITIVES ON SURNAMES)!")


def test_ambiguous_pf_esic_context_classification():
    """Verify context-aware classification of ambiguous ESIC and PF headers using Basic & Gross."""
    from services.payroll_classifier import classify_row_context
    from services.indian_name_matcher import match_indian_names

    # Example 1: Gross 28317, Basic 16500, ESIC 16500, PF 16500 -> ESIC_WAGE=16500, PF_WAGE=16500
    c1 = classify_row_context(gross=28317.0, basic=16500.0, pf_val=16500.0, esic_val=16500.0)
    assert c1.pf_wage == 16500.0
    assert c1.pf_deduction is None
    assert c1.esi_wage == 16500.0
    assert c1.esic_wage_status == "APPLICABLE"
    assert c1.pf_employee_amount_calculated == 1980.0
    assert c1.pf_employer_amount_calculated == 1980.0
    assert c1.esic_employee_amount_calculated == 124.0

    # Example 2: Gross 69879, Basic 39000, ESIC NA, PF 25000 -> ESIC_WAGE=NA, PF_WAGE=25000 (capped)
    c2 = classify_row_context(gross=69879.0, basic=39000.0, pf_val=25000.0, esic_val=None)
    assert c2.pf_wage == 25000.0
    assert c2.pf_deduction is None
    assert c2.esi_wage is None
    assert c2.esic_wage_status == "NOT_APPLICABLE"

    # Example 3: Gross 20000, Basic 12000, ESIC 90, PF 1440 -> ESIC_AMOUNT=90, PF_AMOUNT=1440
    c3 = classify_row_context(gross=20000.0, basic=12000.0, pf_val=1440.0, esic_val=90.0)
    assert c3.pf_deduction == 1440.0
    assert c3.pf_wage is None
    assert c3.esic_deduction == 90.0
    assert c3.esi_wage == 12000.0

    # Compound Indian names
    sc1, r1 = match_indian_names("RAJKISHAN", "RAJ KISHANSINH")
    assert sc1 >= 90.0, f"Expected >= 90 for RAJKISHAN vs RAJ KISHANSINH, got {sc1} ({r1})"
    sc2, r2 = match_indian_names("MOHAMMAD FARHAN", "MOHAMMADFARHAN ABDULMAJID SHAIKH")
    assert sc2 >= 75.0, f"Expected >= 75 for MOHAMMAD FARHAN, got {sc2} ({r2})"

    # Verify real session 93d89d7e multi-month file if present on disk
    client_multi = r"data/uploads/93d89d7e-4153-4ef8-95a4-3c66348749a9/Esic & PF Detail 2026-27 (18)  INPUT FILE.xlsx"
    base_multi = r"data/uploads/93d89d7e-4153-4ef8-95a4-3c66348749a9/base_template.xlsx"
    if os.path.exists(client_multi) and os.path.exists(base_multi):
        _, base_emps = parse_base_template(base_multi)
        ext = try_deterministic_extraction(client_multi, ".xlsx")
        assert ext is not None
        assert len(ext.employees) == 12, f"Expected 12 employees from latest Oct'26 sheet, got {len(ext.employees)}"
        summary = match_employees(base_emps, ext.employees, pf_rate=0.12)
        assert summary.unmatched == 0, f"Expected 0 unmatched in Oct'26, got {summary.unmatched}"
        mihir = next(m for m in summary.matches if "MIHIR" in (m.base_name or ""))
        assert mihir.pf_wage == 16500.0
        assert mihir.pf_wage_source == "EXTRACTED"
        assert mihir.esi_wage == 16500.0
        sandeep = next(m for m in summary.matches if "SANDEEP" in (m.base_name or ""))
        assert sandeep.pf_wage == 25000.0
        assert sandeep.pf_wage_source == "EXTRACTED"
        assert sandeep.esi_wage is None

    print("CONTEXT-AWARE INDIAN SALARY / ESI / PF CLASSIFIER TESTS PASSED!")


def test_pay_days_priority_x000d_sanitization_and_uma_vidh():
    """Verify:
    1) Pay Days beats Work Days when both columns exist in input file.
    2) _x000D_ control codes in names are stripped cleanly.
    3) Export sheet has no Total row, while SessionSummary totals include PF, ESI, and Gross.
    """
    temp_dir = tempfile.mkdtemp()
    try:
        base_path = os.path.join(temp_dir, "base_x000d.xlsx")
        client_path = os.path.join(temp_dir, "client_work_vs_pay_days.xlsx")
        out_path = os.path.join(temp_dir, "out_total.xlsx")

        wb_b = openpyxl.Workbook()
        ws_b = wb_b.active
        ws_b.cell(row=1, column=1, value="Attandence For Month")
        for c, h in enumerate(["Code", "Name", "Category", "Work Days", "Pay Days", "PF Wage", "ESI Wage", "Gross Wage", "PF No"], start=1):
            ws_b.cell(row=2, column=c, value=h)
        ws_b.cell(row=3, column=1, value="565")
        ws_b.cell(row=3, column=2, value="ZANZE BHAVNA HARSHAD_x000D_")
        ws_b.cell(row=3, column=3, value="S")
        ws_b.cell(row=3, column=4, value=30)
        ws_b.cell(row=3, column=9, value="12750")
        wb_b.save(base_path)

        wb_c = openpyxl.Workbook()
        ws_c = wb_c.active
        for c, h in enumerate(["No.", "Name", "Work Days", "Pay Days", "Gross Wage", "PF Wage", "PF No"], start=1):
            ws_c.cell(row=1, column=c, value=h)
        ws_c.cell(row=2, column=1, value=1)
        ws_c.cell(row=2, column=2, value="ZANZE BHAVNA HARSHAD")
        ws_c.cell(row=2, column=3, value=30)  # Work Days = 30
        ws_c.cell(row=2, column=4, value=27)  # Pay Days = 27 (must win!)
        ws_c.cell(row=2, column=5, value=18000)
        ws_c.cell(row=2, column=6, value=12000)
        ws_c.cell(row=2, column=7, value=12750)
        wb_c.save(client_path)

        wb_parsed, base_emps = parse_base_template(base_path)
        assert base_emps[0].name == "ZANZE BHAVNA HARSHAD", f"Expected clean name, got {base_emps[0].name!r}"

        ext = try_deterministic_extraction(client_path, ".xlsx")
        assert ext is not None
        assert ext.employees[0].present_days == 27.0, f"Expected Pay Days=27, got {ext.employees[0].present_days}"

        summary = match_employees(base_emps, ext.employees, pf_rate=0.12)
        assert summary.matches[0].pay_days == 27.0

        confirmed = [m for m in summary.matches if m.confirmed]
        write_updated_base(wb_parsed, confirmed, out_path)
        out_wb = openpyxl.load_workbook(out_path)
        out_ws = out_wb.active
        assert out_ws.cell(row=3, column=2).value == "ZANZE BHAVNA HARSHAD"
        assert out_ws.cell(row=3, column=5).value == 27
        assert out_ws.max_row == 3, f"Export should not include a Total row, got max_row={out_ws.max_row}"
        assert summary.total_pf_wage == 12000.0
        assert summary.total_esi_wage == 0.0
        assert summary.total_gross == 18000.0

        # Check real UMA VIDH session files if present
        uma_base = r"data/uploads/2fa31325-5515-4bec-8ade-364db4536d27/base_template.xlsx"
        uma_client = r"data/uploads/2fa31325-5515-4bec-8ade-364db4536d27/P.F.Nov'26 INPUT FILE UMA VIDH.xlsx"
        if os.path.exists(uma_base) and os.path.exists(uma_client):
            _, uma_base_emps = parse_base_template(uma_base)
            assert all("_x000D_" not in e.name for e in uma_base_emps)
            uma_ext = try_deterministic_extraction(uma_client, ".xlsx")
            assert uma_ext is not None
            priti = next(e for e in uma_ext.employees if "PRITIBEN DEVENDRABHAI VAIDYA" in e.raw_name)
            assert priti.present_days == 27.0, f"Expected 27 Pay Days for Pritiben, got {priti.present_days}"
            beena = next(e for e in uma_ext.employees if "BEENA GAURAV DESHPANDE" in e.raw_name)
            assert beena.present_days == 3.0, f"Expected 3 Pay Days for Beena, got {beena.present_days}"

        print("PAY DAYS PRIORITY, _x000D_ SANITIZATION & TOTAL ROW TESTS PASSED!")
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)


def test_duplicate_base_and_client_names_bottom_up():
    """Verify:
    1) Duplicate name in Base pre-selects the bottom-most (newer) row, flags FUZZY_REVIEW,
       and attaches both candidates ordered newest-first.
    2) On export after confirmation, unchosen older Base row is removed and chosen row is filled.
    3) Duplicate names in both Client & Base flag both rows for manual disambiguation.
    """
    from models.schemas import BaseEmployee, ExtractedEmployee

    temp_dir = tempfile.mkdtemp()
    try:
        base_path = os.path.join(temp_dir, "dup_base.xlsx")
        out_path = os.path.join(temp_dir, "dup_out.xlsx")

        wb = openpyxl.Workbook()
        ws = wb.active
        ws.cell(row=1, column=1, value="Attandence For Month 12 2026")
        for c, h in enumerate(["Code", "Name", "Category", "Work Days", "Pay Days", "PF Wage", "ESI Wage", "Gross Wage", "PF No"], start=1):
            ws.cell(row=2, column=c, value=h)
        # Row 3 (base_row_index=0): OLD entry
        ws.cell(row=3, column=1, value="101")
        ws.cell(row=3, column=2, value="RAHUL SURESH PATEL")
        ws.cell(row=3, column=3, value="S")
        # Row 4 (base_row_index=1): NEWER entry at bottom
        ws.cell(row=4, column=1, value="245")
        ws.cell(row=4, column=2, value="RAHUL SURESH PATEL")
        ws.cell(row=4, column=3, value="S")
        wb.save(base_path)

        wb_parsed, base_emps = parse_base_template(base_path)
        assert len(base_emps) == 2

        # Scenario A: 1 Client row vs 2 identical Base rows -> pre-selects bottom-most (index 1, Code 245)
        ext_single = [
            ExtractedEmployee(raw_name="Rahul Suresh Patel", present_days=28.0, gross_wages=22000.0, pf_wage=15000.0)
        ]
        summary_single = match_employees(base_emps, ext_single, pf_rate=0.12)
        m0 = summary_single.matches[0]
        assert m0.match_status == MatchStatus.FUZZY_REVIEW
        assert m0.confirmed is False
        assert m0.base_row_index == 1  # Bottom-most (newer) pre-selected!
        assert m0.base_code == "245"
        assert m0.match_reason == "DUPLICATE_BASE_NAME"
        assert len(m0.candidate_matches) == 2
        assert m0.candidate_matches[0].base_row_index == 1 and m0.candidate_matches[0].is_newest is True
        assert m0.candidate_matches[1].base_row_index == 0 and m0.candidate_matches[1].is_newest is False

        # Confirm bottom-most and export -> top row 101 must be removed, row 245 populated
        m0.confirmed = True
        write_updated_base(wb_parsed, [m0], out_path)
        out_wb = openpyxl.load_workbook(out_path)
        out_ws = out_wb.active
        assert out_ws.max_row == 3
        assert str(out_ws.cell(row=3, column=1).value) == "245"
        assert out_ws.cell(row=3, column=5).value == 28.0
        assert out_ws.cell(row=3, column=6).value == 15000.0

        # Scenario B: 2 Client rows with same name vs 2 Base rows -> BOTH flagged with 2 candidates each
        ext_double = [
            ExtractedEmployee(raw_name="Rahul Suresh Patel", present_days=28.0, gross_wages=22000.0, pf_wage=15000.0),
            ExtractedEmployee(raw_name="RAHUL SURESH PATEL", present_days=20.0, gross_wages=16000.0, pf_wage=11000.0),
        ]
        summary_double = match_employees(base_emps, ext_double, pf_rate=0.12)
        assert len(summary_double.matches) == 2
        for m in summary_double.matches:
            assert m.match_status == MatchStatus.FUZZY_REVIEW
            assert m.confirmed is False
            assert m.match_reason == "AMBIGUOUS_DUPLICATE_NAME"
            assert len(m.candidate_matches) == 2
        assert {m.base_row_index for m in summary_double.matches} == {0, 1}

        print("DUPLICATE BASE & CLIENT NAME BOTTOM-UP MATCHING TESTS PASSED!")
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)


if __name__ == "__main__":
    test_full_deterministic_pipeline()
    test_edge_cases_csv_and_explicit_pf_wage()
    test_legacy_xls_and_pdf_real_session()
    test_indian_name_matching()
    test_ambiguous_pf_esic_context_classification()
    test_pay_days_priority_x000d_sanitization_and_uma_vidh()
    test_duplicate_base_and_client_names_bottom_up()
