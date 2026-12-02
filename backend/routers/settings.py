"""System info, LAN URL discovery, and Gemini API key management router."""

import asyncio
import os
import socket
from fastapi import APIRouter, HTTPException, Request
from google import genai
from pydantic import BaseModel

import database
from config import Settings

router = APIRouter(prefix="/api/settings", tags=["settings"])


class AiKeyUpdateRequest(BaseModel):
    """Payload to save a Gemini API key on the host PC."""

    api_key: str


def _detect_lan_ips() -> list[str]:
    """Detect local non-loopback IPv4 addresses for LAN sharing."""
    ips: list[str] = []

    # Primary interface IP via OS routing lookup (no network packets sent)
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            primary = s.getsockname()[0]
            if primary and not primary.startswith("127.") and not primary.startswith("169.254."):
                ips.append(primary)
    except OSError:
        pass

    # Additional interface IPs via hostname resolution
    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and not ip.startswith("169.254.") and ip not in ips:
                ips.append(ip)
    except OSError:
        pass

    return ips


def _mask_key(key: str) -> str:
    """Mask an API key safely for UI display (never expose full secret)."""
    cleaned = key.strip()
    if len(cleaned) <= 8:
        return "••••"
    return f"{cleaned[:4]}••••{cleaned[-4:]}"


async def _build_system_info(port: int) -> dict:
    """Construct consolidated LAN sharing and AI status response."""
    lan_ips = _detect_lan_ips()
    primary_ip = lan_ips[0] if lan_ips else "127.0.0.1"
    share_url = f"http://{primary_ip}:{port}"
    all_lan_urls = [f"http://{ip}:{port}" for ip in lan_ips] or [share_url]

    env_key = os.environ.get("GEMINI_API_KEY", "").strip()
    saved_key = (await database.get_setting("gemini_api_key") or "").strip()

    if env_key:
        ai_source = "saved_settings" if saved_key and env_key == saved_key else "environment"
        ai_configured = True
        masked_api_key = _mask_key(env_key)
    else:
        ai_source = "none"
        ai_configured = False
        masked_api_key = None

    return {
        "hostname": socket.gethostname(),
        "port": port,
        "primary_lan_ip": primary_ip,
        "has_lan_ip": bool(lan_ips),
        "share_url": share_url,
        "all_lan_urls": all_lan_urls,
        "ai_configured": ai_configured,
        "ai_source": ai_source,
        "masked_api_key": masked_api_key,
        "gemini_model": Settings.GEMINI_MODEL,
    }


@router.get("/system")
async def get_system_settings(request: Request) -> dict:
    """Return host LAN share URL and current Gemini AI configuration status."""
    port = request.url.port or Settings.PORT
    return await _build_system_info(port)


@router.put("/ai-key")
async def update_ai_key(body: AiKeyUpdateRequest, request: Request) -> dict:
    """Save and immediately activate a Gemini API key in SQLite and process env."""
    cleaned = body.api_key.strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="API key cannot be empty")

    await database.set_setting("gemini_api_key", cleaned)
    os.environ["GEMINI_API_KEY"] = cleaned

    port = request.url.port or Settings.PORT
    return await _build_system_info(port)


@router.delete("/ai-key")
async def clear_ai_key(request: Request) -> dict:
    """Clear the saved Gemini API key and return to offline deterministic mode."""
    await database.delete_setting("gemini_api_key")
    os.environ.pop("GEMINI_API_KEY", None)

    port = request.url.port or Settings.PORT
    return await _build_system_info(port)


@router.post("/test-ai")
async def test_ai_connection() -> dict:
    """Verify that the currently configured Gemini API key can reach the Gemini API."""
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        return {"ok": False, "message": "No Gemini API key configured. Running in Offline Rule Engine mode."}

    try:
        def _probe_gemini() -> str:
            client = genai.Client(api_key=api_key)
            last_exc: Exception | None = None
            for model_id in (Settings.GEMINI_MODEL, *Settings.GEMINI_FALLBACK_MODELS):
                try:
                    model_info = client.models.get(model=model_id)
                    return getattr(model_info, "name", model_id)
                except Exception as exc:
                    last_exc = exc
                    if "404" in str(exc) or "NOT_FOUND" in str(exc):
                        continue
                    raise
            if last_exc:
                raise last_exc
            return Settings.GEMINI_MODEL

        model_name = await asyncio.to_thread(_probe_gemini)
        return {"ok": True, "message": f"Connected successfully ({model_name})."}
    except Exception as exc:
        return {"ok": False, "message": f"Verification failed: {exc}"}
