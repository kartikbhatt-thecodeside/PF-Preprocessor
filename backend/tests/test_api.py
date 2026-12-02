"""Integration tests for FastAPI endpoints with deterministic processing and Excel export."""

import io
import os
import shutil
import tempfile
import openpyxl
from fastapi.testclient import TestClient

from main import app
from database import init_db
from tests.test_pipeline import create_sample_base_template, create_sample_client_excel


def test_api_upload_process_review_export():
    temp_dir = tempfile.mkdtemp()
    try:
        base_path = os.path.join(temp_dir, "base.xlsx")
        client_path = os.path.join(temp_dir, "client.xlsx")

        create_sample_base_template(base_path)
        create_sample_client_excel(client_path)

        with TestClient(app) as client:
            # 1. Test Upload
            with open(base_path, "rb") as fb, open(client_path, "rb") as fc:
                upload_res = client.post(
                    "/api/upload",
                    files={
                        "base_file": ("base_template.xlsx", fb, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
                        "client_file": ("client_oct.xlsx", fc, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
                    },
                )

            assert upload_res.status_code == 200
            session_id = upload_res.json()["session_id"]
            assert session_id is not None

            # 2. Test Process (deterministic engine runs!)
            process_res = client.post(f"/api/process/{session_id}")
            assert process_res.status_code == 200
            data = process_res.json()
            summary = data["summary"]

            assert summary["matched"] >= 2
            assert summary["unmatched"] == 1
            assert summary["total_gross"] > 0
            assert summary["total_pf_wage"] > 0

            # 3. Test Get Session
            get_res = client.get(f"/api/session/{session_id}")
            assert get_res.status_code == 200
            assert get_res.json()["session_id"] == session_id

            # 4. Test Review Update
            # Find a match and modify pay_days
            first_match = summary["matches"][0]
            base_row_idx = first_match["base_row_index"]
            if base_row_idx is not None:
                review_payload = {
                    "session_id": session_id,
                    "updates": [
                        {
                            "base_row_index": base_row_idx,
                            "pay_days": 29.0,
                            "pf_wage": 14500.0,
                            "confirmed": True,
                        }
                    ],
                }
                review_res = client.put(f"/api/review/{session_id}", json=review_payload)
                assert review_res.status_code == 200
                updated_summary = review_res.json()
                updated_match = next(m for m in updated_summary["matches"] if m["base_row_index"] == base_row_idx)
                assert updated_match["pay_days"] == 29.0
                assert updated_match["pf_wage"] == 14500.0

            # 4b. Test Independent Audit Endpoint
            audit_res = client.post(f"/api/audit/{session_id}?enable_ai=false")
            assert audit_res.status_code == 200
            audit_data = audit_res.json()
            assert audit_data["session_id"] == session_id
            assert "overall_status" in audit_data
            assert "audit_score" in audit_data
            assert "issues" in audit_data

            # 4c. Inject deliberate anomaly to test export safety gate
            if base_row_idx is not None:
                poison_payload = {
                    "session_id": session_id,
                    "updates": [
                        {
                            "base_row_index": base_row_idx,
                            "pay_days": 45.0,  # Impossible pay days
                            "confirmed": True,
                        }
                    ],
                }
                client.put(f"/api/review/{session_id}", json=poison_payload)
                blocked_export = client.get(f"/api/export/{session_id}")
                assert blocked_export.status_code == 422
                assert "Export blocked by Audit Gate" in blocked_export.json()["detail"]

                # Clean it back up
                clean_payload = {
                    "session_id": session_id,
                    "updates": [
                        {
                            "base_row_index": base_row_idx,
                            "pay_days": 29.0,
                            "confirmed": True,
                        }
                    ],
                }
                client.put(f"/api/review/{session_id}", json=clean_payload)

            # 5. Test Export
            export_res = client.get(f"/api/export/{session_id}")
            assert export_res.status_code == 200
            assert export_res.headers["content-type"] == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            assert 'filename="base_template.xlsx"' in export_res.headers.get("content-disposition", "")
            assert len(export_res.content) > 0

            # Inspect downloaded Excel in memory
            downloaded_wb = openpyxl.load_workbook(io.BytesIO(export_res.content))
            downloaded_ws = downloaded_wb.active

            # Row 1 metadata untouched
            assert downloaded_ws.cell(row=1, column=1).value == "Attandence For Month: OCT-2026 | Plant: Thane Unit-1"
            # Row 2 headers untouched
            assert downloaded_ws.cell(row=2, column=1).value == "Code"
            assert downloaded_ws.cell(row=2, column=5).value == "Pay Days"

            # 6. Test rejecting a match persists UNMATCHED status
            if base_row_idx is not None:
                reject_payload = {
                    "session_id": session_id,
                    "updates": [
                        {
                            "base_row_index": base_row_idx,
                            "confirmed": False,
                            "match_status": "UNMATCHED",
                        }
                    ],
                }
                reject_res = client.put(f"/api/review/{session_id}", json=reject_payload)
                assert reject_res.status_code == 200
                rej_summary = reject_res.json()
                assert rej_summary["unmatched"] == summary["unmatched"] + 1
                assert len(rej_summary["unmatched_client"]) == rej_summary["unmatched"]

            # 7. Test System Settings (LAN URL & Gemini API Key save/mask/clear)
            prev_env_key = os.environ.get("GEMINI_API_KEY")
            try:
                sys_res = client.get("/api/settings/system")
                assert sys_res.status_code == 200
                sys_data = sys_res.json()
                assert "share_url" in sys_data
                assert sys_data["share_url"].startswith("http://")
                assert ":8000" in sys_data["share_url"]

                save_res = client.put("/api/settings/ai-key", json={"api_key": "AIzaSyTestKey1234567890ABCD"})
                assert save_res.status_code == 200
                save_data = save_res.json()
                assert save_data["ai_configured"] is True
                assert save_data["ai_source"] == "saved_settings"
                assert save_data["masked_api_key"] == "AIza••••ABCD"

                del_res = client.delete("/api/settings/ai-key")
                assert del_res.status_code == 200
                assert del_res.json()["ai_configured"] is False
            finally:
                if prev_env_key is not None:
                    os.environ["GEMINI_API_KEY"] = prev_env_key
                else:
                    os.environ.pop("GEMINI_API_KEY", None)

            print("\nALL API ENDPOINTS TESTED AND PASSED PERFECTLY!")

    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)


if __name__ == "__main__":
    test_api_upload_process_review_export()
