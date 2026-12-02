import os
from pathlib import Path
import uvicorn
from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from config import Settings
import database
from routers import clients, upload, processing, review, settings

app = FastAPI(title="Payroll & PF Challan Pre-Processor", version="1.0.0")

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition", "X-Audit-Status", "X-Ai-Audit-Warning"],
)

# Include routers
app.include_router(clients.router)
app.include_router(upload.router)
app.include_router(processing.router)
app.include_router(review.router)
app.include_router(settings.router)


@app.on_event("startup")
async def startup():
    """Initialize directories and database on application startup."""
    os.makedirs(Settings.UPLOAD_DIR, exist_ok=True)
    os.makedirs(Settings.OUTPUT_DIR, exist_ok=True)

    db_dir = os.path.dirname(Settings.DATABASE_PATH)
    if db_dir:
        os.makedirs(db_dir, exist_ok=True)

    await database.init_db()

    # Load saved GEMINI_API_KEY from SQLite if not already set in OS environment
    if not os.environ.get("GEMINI_API_KEY"):
        saved_key = await database.get_setting("gemini_api_key")
        if saved_key and saved_key.strip():
            os.environ["GEMINI_API_KEY"] = saved_key.strip()


# Serve frontend static files (SPA)
frontend_dist_path = (Path(__file__).resolve().parent.parent / "frontend" / "dist").resolve()


@app.get("/{full_path:path}")
async def serve_spa(request: Request, full_path: str):
    """Serve the frontend SPA, falling back to index.html for client-side routing."""
    # Don't intercept API routes
    if full_path.startswith("api"):
        raise HTTPException(status_code=404)

    # Try to serve static file safely within frontend_dist_path
    clean_rel = full_path.lstrip("/")
    if clean_rel:
        candidate = (frontend_dist_path / clean_rel).resolve()
        if candidate.is_relative_to(frontend_dist_path) and candidate.is_file():
            return FileResponse(str(candidate))

    # Fall back to index.html for SPA routing
    index_path = frontend_dist_path / "index.html"
    if index_path.is_file():
        return FileResponse(str(index_path))

    return {"message": "Frontend not built. Run 'npm run build' in frontend/"}


if __name__ == "__main__":
    uvicorn.run("main:app", host=Settings.HOST, port=Settings.PORT, reload=True)
