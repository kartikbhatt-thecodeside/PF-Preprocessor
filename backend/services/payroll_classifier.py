"""Indian Salary / ESI / PF Context-Aware Payroll Classifier.

DO NOT trust ambiguous column headers like "ESIC", "PF", "F", "G" alone.
Always classify values using AMOUNT + RELATIONSHIP to Basic and Gross:

DEFINITIONS:
1. ESIC_WAGE = Salary for ESIC calculation (usually Gross or Basic, applicable if Gross <= 21,000).
2. ESIC_AMOUNT_EMPLOYEE = ESIC_WAGE * 0.0075 (0.75%).
3. ESIC_AMOUNT_EMPLOYER = ESIC_WAGE * 0.0325 (3.25%).
4. PF_WAGE = Salary for PF calculation (usually Basic + DA, capped at 15,000 or 25,000, never > Gross).
5. PF_AMOUNT_EMPLOYEE = PF_WAGE * 0.12 (12%).
6. PF_AMOUNT_EMPLOYER = PF_WAGE * 0.12 (12%).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal


ESIC_EMP_RATE = 0.0075
ESIC_EMPR_RATE = 0.0325
ESIC_WAGE_CEILING = 21000.0
PF_DEFAULT_RATE = 0.12


@dataclass
class RowClassification:
    """Result of classifying ambiguous PF / ESIC values for a single payroll row."""

    pf_wage: float | None = None
    pf_deduction: float | None = None
    esi_wage: float | None = None
    esic_deduction: float | None = None
    esic_wage_status: str | None = None  # "APPLICABLE" | "NOT_APPLICABLE"
    esic_employee_amount_calculated: float | None = None
    pf_employee_amount_calculated: float | None = None
    pf_employer_amount_calculated: float | None = None
    pf_role: Literal["PF_WAGE", "PF_AMOUNT_EMPLOYEE", "NONE"] = "NONE"
    esic_role: Literal["ESIC_WAGE", "ESIC_AMOUNT_EMPLOYEE", "ESIC_AMOUNT_EMPLOYER", "NOT_APPLICABLE", "NONE"] = "NONE"
    confidence: str = "HIGH"  # "HIGH" | "MEDIUM" | "LOW"
    reasoning: str = ""


def _near(a: float | None, b: float | None, tol: float = 2.0) -> bool:
    return a is not None and b is not None and abs(a - b) <= tol


def classify_esic_value(
    esic_val: float | None,
    gross: float | None,
    basic: float | None,
    header_hint: str | None = None,
) -> tuple[float | None, float | None, str | None, str, str, str]:
    """Classify an ESIC / ESI / F column value using amount + relationship to Basic & Gross.

    Returns:
        (esi_wage, esic_deduction, esic_wage_status, role, confidence, reason)
    """
    # Rule 1: Value is NA / 0 / blank AND Gross > 21000 -> ESIC_WAGE = NA (Not Applicable)
    if esic_val is None or esic_val == 0:
        if gross is not None and gross > ESIC_WAGE_CEILING:
            return (
                None,
                None,
                "NOT_APPLICABLE",
                "NOT_APPLICABLE",
                "HIGH",
                "ESIC is NA/blank and Gross > ₹21,000, so ESIC Not Applicable.",
            )
        return None, None, None, "NONE", "HIGH", ""

    # Rule 3: Value == Gross * 0.0075 (+/- Rs 2) or Basic * 0.0075 -> ESIC_AMOUNT_EMPLOYEE
    if _near(esic_val, gross * ESIC_EMP_RATE if gross else None, 2.0) or _near(
        esic_val, basic * ESIC_EMP_RATE if basic else None, 2.0
    ):
        derived_wage = round(esic_val / ESIC_EMP_RATE)
        status = "NOT_APPLICABLE" if (gross is not None and gross > ESIC_WAGE_CEILING) else "APPLICABLE"
        return (
            derived_wage if status == "APPLICABLE" else None,
            esic_val,
            status,
            "ESIC_AMOUNT_EMPLOYEE",
            "HIGH",
            "ESIC column value ≈ 0.75% of Gross/Basic, classified as ESIC_AMOUNT_EMPLOYEE.",
        )

    # Rule 4: Value == Gross * 0.0325 (+/- Rs 2) or Basic * 0.0325 -> ESIC_AMOUNT_EMPLOYER
    if _near(esic_val, gross * ESIC_EMPR_RATE if gross else None, 2.0) or _near(
        esic_val, basic * ESIC_EMPR_RATE if basic else None, 2.0
    ):
        derived_wage = round(esic_val / ESIC_EMPR_RATE)
        status = "NOT_APPLICABLE" if (gross is not None and gross > ESIC_WAGE_CEILING) else "APPLICABLE"
        return (
            derived_wage if status == "APPLICABLE" else None,
            None,
            status,
            "ESIC_AMOUNT_EMPLOYER",
            "HIGH",
            "ESIC column value ≈ 3.25% of Gross/Basic, classified as ESIC_AMOUNT_EMPLOYER.",
        )

    # Rule 5: Small value (< Rs 1000) and Gross > 21000 -> Likely ESIC_AMOUNT, not Wage
    if esic_val < 1000 and gross is not None and gross > ESIC_WAGE_CEILING:
        return (
            None,
            esic_val,
            "NOT_APPLICABLE",
            "ESIC_AMOUNT_EMPLOYEE",
            "LOW",
            "ESIC value < ₹1,000 while Gross > ₹21,000; likely ESIC_AMOUNT, not ESIC_WAGE.",
        )

    # Rule 2: Value == Gross OR value == Basic OR value between Basic and Gross -> ESIC_WAGE
    in_wage_band = (
        _near(esic_val, gross, 5.0)
        or _near(esic_val, basic, 5.0)
        or (basic is not None and gross is not None and (basic - 5.0) <= esic_val <= (gross + 5.0))
        or (gross is not None and 1000.0 <= esic_val <= gross + 5.0)
        or (header_hint == "wage" and esic_val >= 1000.0)
    )
    if in_wage_band:
        if gross is not None and gross > ESIC_WAGE_CEILING:
            return (
                esic_val,
                None,
                "APPLICABLE",
                "ESIC_WAGE",
                "MEDIUM",
                f"ESIC column value ({esic_val:g}) matches Basic/Gross range -> ESIC_WAGE (WARNING: Gross ₹{gross:g} > ₹21,000, ESIC should be NA).",
            )
        return (
            esic_val,
            None,
            "APPLICABLE",
            "ESIC_WAGE",
            "HIGH",
            "ESIC column value matches Basic/Gross range, classified as ESIC_WAGE.",
        )

    # If small value (< 1000) and header says deduction
    if esic_val < 1000 and header_hint == "deduction":
        return (
            round(esic_val / ESIC_EMP_RATE),
            esic_val,
            "APPLICABLE",
            "ESIC_AMOUNT_EMPLOYEE",
            "MEDIUM",
            "ESIC header indicates deduction and value < ₹1,000.",
        )

    # Validation check 2 fallback: if esic_val > gross -> flag LOW
    if gross is not None and esic_val > gross:
        return (
            esic_val,
            None,
            "APPLICABLE",
            "ESIC_WAGE",
            "LOW",
            f"ERROR: ESIC value ({esic_val:g}) exceeds Gross ({gross:g}).",
        )

    return (
        esic_val,
        None,
        "APPLICABLE",
        "ESIC_WAGE",
        "LOW",
        "Unable to verify ESIC against Basic/Gross with high certainty; treated as ESIC_WAGE.",
    )


def classify_pf_value(
    pf_val: float | None,
    gross: float | None,
    basic: float | None,
    header_hint: Literal["wage", "deduction", "ambiguous"] = "ambiguous",
    pf_rate: float = PF_DEFAULT_RATE,
    has_separate_emp_er_cols: bool = False,
) -> tuple[float | None, float | None, Literal["PF_WAGE", "PF_AMOUNT_EMPLOYEE", "NONE"], str, str]:
    """Classify a PF / P.F. / G column value using amount + relationship to Basic and Gross.

    Applies rules in strict priority order.
    Returns:
        (pf_wage, pf_deduction, role, confidence, reason)
    """
    if pf_val is None or pf_val <= 0:
        return None, None, "NONE", "HIGH", ""

    # Rule 4 (Priority Guard):
    # If value > 15000 AND value ≈ Basic -> ALWAYS PF_WAGE, never PF_AMOUNT.
    if pf_val > 15000 and basic is not None and _near(pf_val, basic, 100.0):
        return (
            pf_val,
            None,
            "PF_WAGE",
            "HIGH",
            "PF column value > 15,000 and equals Basic, ALWAYS classified as PF_WAGE.",
        )

    # Rule 1a: Value == Basic (+/- Rs 100) and NOT ~12% of Basic -> PF_WAGE
    if basic is not None and _near(pf_val, basic, 100.0):
        expected_12_basic = basic * pf_rate
        if pf_val > 3000 or abs(pf_val - expected_12_basic) > 5.0:
            return (
                pf_val,
                None,
                "PF_WAGE",
                "HIGH",
                "PF column value equals Basic, so classified as PF_WAGE, not PF_AMOUNT.",
            )

    # Rule 2 & 3: Check PF_AMOUNT_EMPLOYEE first when value ≈ 12% of Basic or Gross
    # (Unless value == Basic handled above)
    if basic is not None and basic > 0 and _near(pf_val, basic * pf_rate, 2.5):
        return (
            None,
            pf_val,
            "PF_AMOUNT_EMPLOYEE",
            "HIGH",
            f"PF column value ({pf_val:g}) ≈ 12% of Basic ({basic:g}), classified as PF_AMOUNT_EMPLOYEE.",
        )

    if gross is not None and gross > 0 and _near(pf_val, gross * pf_rate, 2.5):
        return (
            None,
            pf_val,
            "PF_AMOUNT_EMPLOYEE",
            "HIGH",
            f"PF column value ({pf_val:g}) ≈ 12% of Gross ({gross:g}), classified as PF_AMOUNT_EMPLOYEE.",
        )

    # Rule 1b: Value matches standard EPF caps (15,000 statutory cap or 25,000 company cap)
    if (_near(pf_val, 15000.0, 1.0) or _near(pf_val, 25000.0, 1.0)) and (
        gross is None or pf_val <= gross + 5.0
    ):
        return (
            pf_val,
            None,
            "PF_WAGE",
            "HIGH",
            f"PF column value ({pf_val:g}) matches standard PF wage cap (₹15,000/₹25,000), classified as PF_WAGE.",
        )

    # Rule 4b: Value > 3,000 and <= Gross (cannot be a capped PF deduction of <= 1,800 or <= 3,000)
    if pf_val > 3000 and (gross is None or pf_val <= gross + 5.0):
        conf = "HIGH" if (basic is None or pf_val <= basic + 100.0 or pf_val <= 25000) else "MEDIUM"
        return (
            pf_val,
            None,
            "PF_WAGE",
            conf,
            f"PF column value ({pf_val:g}) > ₹3,000 and <= Gross; exceeds capped 12% contribution, classified as PF_WAGE.",
        )

    # Check explicit PF deduction patterns when value <= 3000
    # e.g., 1800 (= 12% of 15,000) or 3000 (= 12% of 25,000) or small value when Gross is large
    is_statutory_deduction_amt = _near(pf_val, 1800.0, 2.0) or _near(pf_val, 3000.0, 2.0)
    is_small_fraction_of_gross = gross is not None and gross > 0 and (pf_val / gross) <= 0.145
    if pf_val <= 3000 and (header_hint == "deduction" or is_statutory_deduction_amt or is_small_fraction_of_gross):
        conf = "HIGH" if (is_statutory_deduction_amt or header_hint == "deduction") else "MEDIUM"
        return (
            None,
            pf_val,
            "PF_AMOUNT_EMPLOYEE",
            conf,
            f"PF column value ({pf_val:g}) matches PF contribution deduction pattern (≤12% ceiling), classified as PF_AMOUNT_EMPLOYEE.",
        )

    # Explicit "wage" header (when not caught as ~12% above)
    if header_hint == "wage":
        return (
            pf_val,
            None,
            "PF_WAGE",
            "MEDIUM",
            "PF header explicitly indicates PF Wage.",
        )

    # Explicit "deduction" header
    if header_hint == "deduction":
        return (
            None,
            pf_val,
            "PF_AMOUNT_EMPLOYEE",
            "MEDIUM",
            "PF header explicitly indicates PF Deduction.",
        )

    # Validation check 1: If value > Gross
    if gross is not None and pf_val > gross:
        return (
            pf_val,
            None,
            "PF_WAGE",
            "LOW",
            f"ERROR: PF value ({pf_val:g}) exceeds Gross ({gross:g}).",
        )

    # Rule 5: If only one PF column exists and no separate PF_EMPLOYEE / PF_EMPLOYER columns -> Assume PF_WAGE
    if not has_separate_emp_er_cols:
        return (
            pf_val,
            None,
            "PF_WAGE",
            "LOW",
            "Single PF column with no separate Employee/Employer deduction columns; assumed PF_WAGE.",
        )

    return None, pf_val, "PF_AMOUNT_EMPLOYEE", "LOW", "Ambiguous PF value; defaulted to PF_AMOUNT_EMPLOYEE."


def classify_row_context(
    gross: float | None,
    basic: float | None,
    pf_val: float | None = None,
    pf_header_hint: Literal["wage", "deduction", "ambiguous"] = "ambiguous",
    explicit_pf_wage: float | None = None,
    explicit_pf_deduction: float | None = None,
    esic_val: float | None = None,
    esic_header_hint: Literal["wage", "deduction", "ambiguous"] = "ambiguous",
    explicit_esi_wage: float | None = None,
    pf_rate: float = PF_DEFAULT_RATE,
    has_separate_pf_emp_er_cols: bool = False,
) -> RowClassification:
    """Classify both PF and ESIC values for a row and compute statutory references."""
    reasons: list[str] = []
    confidences: list[str] = []

    # --- 1. PF Resolution ---
    pf_wage: float | None = explicit_pf_wage
    pf_deduction: float | None = explicit_pf_deduction
    pf_role: Literal["PF_WAGE", "PF_AMOUNT_EMPLOYEE", "NONE"] = "NONE"

    # If both explicit columns exist in source sheet
    if explicit_pf_wage is not None and explicit_pf_deduction is not None:
        pf_role = "PF_WAGE"
        confidences.append("HIGH")
        reasons.append("Both explicit PF Wage and PF Deduction columns present.")
    elif pf_val is not None or explicit_pf_wage is not None or explicit_pf_deduction is not None:
        # Verify single PF column value regardless of misleading header!
        val_to_check = pf_val
        hint = pf_header_hint
        if val_to_check is None:
            if explicit_pf_wage is not None:
                val_to_check = explicit_pf_wage
                hint = "wage"
            else:
                val_to_check = explicit_pf_deduction
                hint = "deduction"

        cls_wage, cls_ded, pf_role, pf_conf, pf_rsn = classify_pf_value(
            val_to_check,
            gross=gross,
            basic=basic,
            header_hint=hint,
            pf_rate=pf_rate,
            has_separate_emp_er_cols=has_separate_pf_emp_er_cols,
        )
        # Honor amount-context classification unless explicit separate deduction/wage both existed
        if cls_wage is not None:
            pf_wage = cls_wage
            pf_deduction = explicit_pf_deduction
        elif cls_ded is not None:
            pf_deduction = cls_ded
            pf_wage = None
        if pf_rsn:
            reasons.append(pf_rsn)
        confidences.append(pf_conf)

    # --- 2. ESIC Resolution ---
    esi_wage: float | None = explicit_esi_wage
    esic_deduction: float | None = None
    esic_status: str | None = None
    esic_role: Literal["ESIC_WAGE", "ESIC_AMOUNT_EMPLOYEE", "ESIC_AMOUNT_EMPLOYER", "NOT_APPLICABLE", "NONE"] = "NONE"

    val_esic = esic_val if esic_val is not None else explicit_esi_wage
    e_hint = esic_header_hint if esic_val is not None else ("wage" if explicit_esi_wage is not None else "ambiguous")

    if val_esic is not None or (gross is not None and gross > ESIC_WAGE_CEILING and (esic_val is not None or e_hint != "NONE")):
        cls_ewage, cls_eded, esic_status, esic_role, e_conf, e_rsn = classify_esic_value(
            val_esic, gross=gross, basic=basic, header_hint=e_hint
        )
        esi_wage = cls_ewage
        esic_deduction = cls_eded
        if e_rsn:
            reasons.append(e_rsn)
        confidences.append(e_conf)

    # --- 3. Validation Checks ---
    effective_pf_wage = pf_wage
    if effective_pf_wage is None and pf_deduction is not None and pf_deduction > 0:
        effective_pf_wage = round(pf_deduction / pf_rate)

    if effective_pf_wage is not None and gross is not None and effective_pf_wage > gross + 5.0:
        confidences.append("LOW")
        reasons.append(f"VALIDATION ERROR: PF_WAGE ({effective_pf_wage:g}) > Gross ({gross:g}).")

    if esi_wage is not None and gross is not None and esi_wage > gross + 5.0:
        confidences.append("LOW")
        reasons.append(f"VALIDATION ERROR: ESIC_WAGE ({esi_wage:g}) > Gross ({gross:g}).")

    # Computed statutory contributions
    pf_emp_calc = float(round(effective_pf_wage * pf_rate)) if effective_pf_wage is not None else None
    pf_empr_calc = float(round(effective_pf_wage * pf_rate)) if effective_pf_wage is not None else None
    esic_emp_calc = (
        float(round(esi_wage * ESIC_EMP_RATE))
        if esi_wage is not None and esi_wage > 0
        else None
    )

    # Overall lowest confidence among evaluated fields
    if "LOW" in confidences:
        overall_conf = "LOW"
    elif "MEDIUM" in confidences:
        overall_conf = "MEDIUM"
    else:
        overall_conf = "HIGH"

    return RowClassification(
        pf_wage=pf_wage,
        pf_deduction=pf_deduction,
        esi_wage=esi_wage,
        esic_deduction=esic_deduction,
        esic_wage_status=esic_status,
        esic_employee_amount_calculated=esic_emp_calc,
        pf_employee_amount_calculated=pf_emp_calc,
        pf_employer_amount_calculated=pf_empr_calc,
        pf_role=pf_role,
        esic_role=esic_role,
        confidence=overall_conf,
        reasoning=" ".join(reasons),
    )
