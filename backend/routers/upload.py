import os
import uuid
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from models.schemas import UploadResponse
from config import Settings
import database

router = APIRouter(prefix="/api", tags=["upload"])


@router.post("/upload")
async def upload_files(
    base_file: UploadFile = File(...),
    client_file: UploadFile = File(...),
    client_id: int | None = Form(None),
) -> UploadResponse:
    """Upload base template and client file for processing."""
    session_id = str(uuid.uuid4())

    # Create session directory
    session_dir = os.path.join(Settings.UPLOAD_DIR, session_id)
    os.makedirs(session_dir, exist_ok=True)

    # Save base file
    base_path = os.path.join(session_dir, "base_template.xlsx")
    base_content = await base_file.read()
    with open(base_path, "wb") as f:
        f.write(base_content)

    # Save client file with sanitized filename
    raw_client_name = client_file.filename or "client_file"
    client_filename = os.path.basename(raw_client_name).strip()
    if not client_filename or client_filename in (".", ".."):
        raise HTTPException(status_code=400, detail="Invalid client filename")
    client_path = os.path.join(session_dir, client_filename)
    client_content = await client_file.read()
    with open(client_path, "wb") as f:
        f.write(client_content)

    # Create session record in database
    await database.create_session(
        session_id, client_id, base_file.filename, client_filename
    )

    return UploadResponse(session_id=session_id, message="Files uploaded successfully")
