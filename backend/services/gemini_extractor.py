"""AI extraction & semantic classification service using Gemini for Indian payroll data."""

import asyncio
import base64
import json
import logging
import os

from google import genai
from google.genai import types

from config import Settings
from models.schemas import ExtractedEmployee, ExtractionResult
from services.payroll_classifier import classify_row_context

logger = logging.getLogger(__name__)

EXTRACTION_PROMPT = """\
You are a Payroll Sheet Parser for Indian Salary / ESI / PF data.

Your job is to read an Excel/CSV/PDF payroll table row-by-row and correctly classify columns, even if headers are confusing like "ESIC", "PF", "P.F.", "F", "G".

DO NOT trust header name alone. Always verify using AMOUNT + RELATIONSHIP to Basic and Gross.

DEFINITIONS:
1. ESIC_WAGE = Salary for ESIC calculation. Usually = Gross (Basic + HRA + Allowances) or Basic. Only applicable if Gross <= 21000. If Gross > 21000, value should be NA / 0 / blank.
2. ESIC_AMOUNT_EMPLOYEE = ESIC_WAGE * 0.0075 (0.75%)
3. ESIC_AMOUNT_EMPLOYER = ESIC_WAGE * 0.0325 (3.25%)
4. PF_WAGE = Salary for PF calculation. Usually = Basic + DA. Capped at 15000 by law, but many companies cap at 25000. Never more than Basic + DA. Never more than Gross.
5. PF_AMOUNT_EMPLOYEE = PF_WAGE * 0.12 (12%)
6. PF_AMOUNT_EMPLOYER = PF_WAGE * 0.12 (12%)

CLASSIFICATION RULES - APPLY IN ORDER:

For a column labelled ESIC / F / ESI:
- If value is NA / 0 / blank AND Gross > 21000 -> esi_wage = null, esic_wage_status = "NOT_APPLICABLE"
- If value == Gross OR value == Basic OR value between Basic and Gross -> ESIC_WAGE (esi_wage)
- If value == Gross * 0.0075 (+/- Rs 2) -> ESIC_AMOUNT_EMPLOYEE (esic_deduction)
- If value == Gross * 0.0325 (+/- Rs 2) -> ESIC_AMOUNT_EMPLOYER
- If value is small (< Rs 1000) and Gross > 21000 -> Likely ESIC_AMOUNT, not Wage

For a column labelled PF / G / P.F.:
- If value == Basic OR value == 15000 OR value == 25000 OR (value > 3000 AND value == Basic +/- Rs 100) -> PF_WAGE (pf_wage, leave pf_deduction null)
- If value == Basic * 0.12 (+/- Rs 2) OR value == PF_WAGE * 0.12 -> PF_AMOUNT_EMPLOYEE (pf_deduction, leave pf_wage null unless another explicit column exists)
- If value > 15000 AND value == Basic -> ALWAYS PF_WAGE, never PF_AMOUNT. PF Amount can never be > 1800 if capped at 15000, or > 3000 if capped at 25000.
- If only one PF column exists and no separate PF_EMPLOYEE / PF_EMPLOYER columns (and not ~12% of Basic/Gross) -> Assume PF_WAGE

EXAMPLES:
Example 1: Gross 28317, Basic 16500, ESIC 16500, PF 16500 -> esi_wage=16500, pf_wage=16500, pf_deduction=null
Example 2: Gross 69879, Basic 39000, ESIC NA, PF 25000 -> esi_wage=null (NOT_APPLICABLE), pf_wage=25000 (capped), pf_deduction=null
Example 3: Gross 20000, Basic 12000, ESIC 90, PF 1440 -> esic_deduction=90, pf_deduction=1440, pf_wage=null (because 12000*0.0075=90, 12000*0.12=1440)

STRICT EXTRACTION RULES:
1. Do NOT invent or fabricate missing employee rows or numbers. If a value is NA/blank, return null.
2. IGNORE footer/summary rows containing "Total", "Grand Total", "Sub Total", or bottom UAN/Marital Status notes ("MARRIED", "UNMARRIED", "Resign On ...") that do not have attendance/salary figures.
3. Extract raw_name EXACTLY as written in the source document.
4. present_days can be fractional (e.g., 29.5, 30.5).
5. Always populate classification_confidence ("HIGH", "MEDIUM", or "LOW") and classification_reasoning explaining why PF/ESIC was classified as Wage vs Amount based on Basic/Gross. Never guess silently.
"""

RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "employees": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "raw_name": {"type": "STRING"},
                    "pf_no": {"type": "STRING", "nullable": True},
                    "uan_no": {"type": "STRING", "nullable": True},
                    "present_days": {"type": "NUMBER", "nullable": True},
                    "gross_wages": {"type": "NUMBER", "nullable": True},
                    "basic_wages": {"type": "NUMBER", "nullable": True},
                    "pf_deduction": {"type": "NUMBER", "nullable": True},
                    "pf_wage": {"type": "NUMBER", "nullable": True},
                    "esi_wage": {"type": "NUMBER", "nullable": True},
                    "esic_deduction": {"type": "NUMBER", "nullable": True},
                    "esic_wage_status": {"type": "STRING", "nullable": True},
                    "esic_employee_amount_calculated": {"type": "NUMBER", "nullable": True},
                    "pf_employee_amount_calculated": {"type": "NUMBER", "nullable": True},
                    "pf_employer_amount_calculated": {"type": "NUMBER", "nullable": True},
                    "classification_confidence": {"type": "STRING", "nullable": True},
                    "classification_reasoning": {"type": "STRING", "nullable": True},
                    "remarks": {"type": "STRING", "nullable": True},
                },
                "required": ["raw_name"],
            },
        },
        "extraction_notes": {"type": "STRING", "nullable": True},
    },
    "required": ["employees"],
}

COLUMN_CLASSIFY_PROMPT = """\
You are a Payroll Sheet Parser for Indian Salary / ESI / PF data.

Your job is to inspect the headers and sample rows below and determine whether the column labelled PF (or similar) holds `PF_WAGE` or `PF_AMOUNT_EMPLOYEE`, and whether the column labelled ESIC (or similar) holds `ESIC_WAGE` or `ESIC_AMOUNT_EMPLOYEE` or `ESIC_AMOUNT_EMPLOYER`.

DO NOT trust header name alone. Always verify using AMOUNT + RELATIONSHIP to Basic and Gross.

DEFINITIONS:
1. ESIC_WAGE = Salary for ESIC calculation (usually Gross or Basic, applicable if Gross <= 21000).
2. ESIC_AMOUNT_EMPLOYEE = ESIC_WAGE * 0.0075 (0.75%).
3. ESIC_AMOUNT_EMPLOYER = ESIC_WAGE * 0.0325 (3.25%).
4. PF_WAGE = Salary for PF calculation (usually Basic + DA, capped at 15000 or 25000, never > Gross).
5. PF_AMOUNT_EMPLOYEE = PF_WAGE * 0.12 (12%).

Return JSON:
{
  "pf_column_role": "PF_WAGE" | "PF_AMOUNT_EMPLOYEE" | "MIXED" | "NONE",
  "esic_column_role": "ESIC_WAGE" | "ESIC_AMOUNT_EMPLOYEE" | "ESIC_AMOUNT_EMPLOYER" | "MIXED" | "NONE",
  "confidence": "HIGH" | "MEDIUM" | "LOW",
  "reasoning": "Concise explanation referencing Basic/Gross vs PF/ESIC amounts"
}
"""

COLUMN_CLASSIFY_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "pf_column_role": {
            "type": "STRING",
            "enum": ["PF_WAGE", "PF_AMOUNT_EMPLOYEE", "MIXED", "NONE"],
        },
        "esic_column_role": {
            "type": "STRING",
            "enum": ["ESIC_WAGE", "ESIC_AMOUNT_EMPLOYEE", "ESIC_AMOUNT_EMPLOYER", "MIXED", "NONE"],
        },
        "confidence": {"type": "STRING", "enum": ["HIGH", "MEDIUM", "LOW"]},
        "reasoning": {"type": "STRING"},
    },
    "required": ["pf_column_role", "esic_column_role", "confidence", "reasoning"],
}


async def ai_classify_sheet_columns(sample_markdown: str) -> dict | None:
    """Use Gemini AI to classify ambiguous PF / ESIC columns from sample amounts + Basic/Gross context.

    Returns None gracefully if GEMINI_API_KEY is not set or the API call fails.
    """
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None

    try:
        def _call_classify() -> str:
            client = genai.Client(api_key=api_key)
            last_exc: Exception | None = None
            for model_id in dict.fromkeys((Settings.GEMINI_MODEL, *Settings.GEMINI_FALLBACK_MODELS)):
                try:
                    response = client.models.generate_content(
                        model=model_id,
                        contents=[COLUMN_CLASSIFY_PROMPT + "\n\nSample Payroll Rows:\n\n" + sample_markdown],
                        config=types.GenerateContentConfig(
                            response_mime_type="application/json",
                            response_schema=COLUMN_CLASSIFY_SCHEMA,
                        ),
                    )
                    return response.text
                except Exception as exc:
                    last_exc = exc
                    if "404" in str(exc) or "NOT_FOUND" in str(exc):
                        continue
                    raise
            if last_exc:
                raise last_exc
            raise RuntimeError("No Gemini model available")

        raw_text = await asyncio.to_thread(_call_classify)
        return json.loads(raw_text)
    except Exception as exc:
        logger.info(f"AI column classifier skipped/unavailable: {exc}")
        return None


def _build_extracted_employee(emp: dict) -> ExtractedEmployee:
    """Build ExtractedEmployee and run deterministic verification guardrails on AI output."""
    gross = emp.get("gross_wages")
    basic = emp.get("basic_wages")
    ai_pf_wage = emp.get("pf_wage")
    ai_pf_ded = emp.get("pf_deduction")
    ai_esi_wage = emp.get("esi_wage")
    ai_esi_ded = emp.get("esic_deduction")

    # Apply deterministic context cross-check in case AI missed a rule
    pf_val = ai_pf_wage if ai_pf_wage is not None else ai_pf_ded
    pf_hint = "wage" if ai_pf_wage is not None else ("deduction" if ai_pf_ded is not None else "ambiguous")
    esic_val = ai_esi_wage if ai_esi_wage is not None else ai_esi_ded
    esic_hint = "wage" if ai_esi_wage is not None else ("deduction" if ai_esi_ded is not None else "ambiguous")

    cls = classify_row_context(
        gross=gross,
        basic=basic,
        pf_val=pf_val,
        pf_header_hint=pf_hint,
        explicit_pf_wage=ai_pf_wage if (ai_pf_wage is not None and ai_pf_ded is not None) else None,
        explicit_pf_deduction=ai_pf_ded if (ai_pf_wage is not None and ai_pf_ded is not None) else None,
        esic_val=esic_val,
        esic_header_hint=esic_hint,
        explicit_esi_wage=ai_esi_wage if (ai_esi_wage is not None and ai_esi_ded is not None) else None,
    )

    return ExtractedEmployee(
        raw_name=emp["raw_name"],
        pf_no=emp.get("pf_no"),
        uan_no=emp.get("uan_no"),
        present_days=emp.get("present_days"),
        gross_wages=gross,
        basic_wages=basic,
        pf_deduction=cls.pf_deduction if pf_val is not None else ai_pf_ded,
        pf_wage=cls.pf_wage if pf_val is not None else ai_pf_wage,
        esi_wage=cls.esi_wage if esic_val is not None else ai_esi_wage,
        esic_deduction=cls.esic_deduction if esic_val is not None else ai_esi_ded,
        esic_wage_status=emp.get("esic_wage_status") or cls.esic_wage_status,
        esic_employee_amount_calculated=emp.get("esic_employee_amount_calculated") or cls.esic_employee_amount_calculated,
        pf_employee_amount_calculated=emp.get("pf_employee_amount_calculated") or cls.pf_employee_amount_calculated,
        pf_employer_amount_calculated=emp.get("pf_employer_amount_calculated") or cls.pf_employer_amount_calculated,
        classification_confidence=emp.get("classification_confidence") or cls.confidence,
        classification_reasoning=emp.get("classification_reasoning") or cls.reasoning,
        remarks=emp.get("remarks"),
    )


async def extract_employees(
    client_file_content: str, is_pdf: bool = False
) -> ExtractionResult:
    """Extract employee payroll data from client file content using Gemini.

    Args:
        client_file_content: Markdown table content or base64-encoded PDF bytes.
        is_pdf: Whether the content is a base64-encoded PDF.

    Returns:
        An ExtractionResult containing the list of extracted employees.
    """
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        logger.warning("GEMINI_API_KEY is not set in environment.")
        return ExtractionResult(
            employees=[],
            extraction_notes="AI extraction skipped: GEMINI_API_KEY is not set on the host PC. Configure it in Settings to enable AI parsing for unstructured files.",
        )

    try:
        # Build contents list
        if is_pdf:
            contents = [
                EXTRACTION_PROMPT,
                types.Part.from_bytes(
                    data=base64.b64decode(client_file_content),
                    mime_type="application/pdf",
                ),
            ]
        else:
            contents = [
                EXTRACTION_PROMPT
                + "\n\nHere is the payroll data:\n\n"
                + client_file_content
            ]

        # Call Gemini in worker thread so concurrent LAN users are never blocked
        def _call_extract() -> str:
            client = genai.Client(api_key=api_key)
            last_exc: Exception | None = None
            for model_id in dict.fromkeys((Settings.GEMINI_MODEL, *Settings.GEMINI_FALLBACK_MODELS)):
                try:
                    response = client.models.generate_content(
                        model=model_id,
                        contents=contents,
                        config=types.GenerateContentConfig(
                            response_mime_type="application/json",
                            response_schema=RESPONSE_SCHEMA,
                        ),
                    )
                    return response.text
                except Exception as exc:
                    last_exc = exc
                    if "404" in str(exc) or "NOT_FOUND" in str(exc):
                        continue
                    raise
            if last_exc:
                raise last_exc
            raise RuntimeError("No Gemini model available")

        raw_text = await asyncio.to_thread(_call_extract)

        # Parse response
        data = json.loads(raw_text)
        employees = [_build_extracted_employee(emp) for emp in data.get("employees", [])]

        return ExtractionResult(
            employees=employees,
            extraction_notes=data.get("extraction_notes"),
        )

    except Exception as exc:
        logger.exception("Gemini extraction failed")
        return ExtractionResult(
            employees=[],
            extraction_notes=f"Extraction error: {exc}",
        )
