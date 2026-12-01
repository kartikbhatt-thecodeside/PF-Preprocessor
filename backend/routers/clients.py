from fastapi import APIRouter, HTTPException
from models.schemas import ClientConfig
import database

router = APIRouter(prefix="/api/clients", tags=["clients"])


@router.get("/")
async def list_clients() -> list[dict]:
    """List all client configurations."""
    clients = await database.get_all_clients()
    return clients


@router.post("/")
async def create_client(config: ClientConfig) -> dict:
    """Create a new client configuration."""
    client = await database.create_client(config.name, config.pf_rate, config.esi_rate)
    return client


@router.get("/{client_id}")
async def get_client(client_id: int) -> dict:
    """Get a single client configuration by ID."""
    client = await database.get_client(client_id)
    if not client:
        raise HTTPException(status_code=404, detail=f"Client {client_id} not found")
    return client


@router.put("/{client_id}")
async def update_client(client_id: int, config: ClientConfig) -> dict:
    """Update an existing client configuration."""
    existing = await database.get_client(client_id)
    if not existing:
        raise HTTPException(status_code=404, detail=f"Client {client_id} not found")
    updated = await database.update_client(client_id, config.name, config.pf_rate, config.esi_rate)
    return updated


@router.delete("/{client_id}")
async def delete_client(client_id: int) -> dict:
    """Delete a client configuration."""
    existing = await database.get_client(client_id)
    if not existing:
        raise HTTPException(status_code=404, detail=f"Client {client_id} not found")
    await database.delete_client(client_id)
    return {"message": f"Client {client_id} deleted successfully"}
