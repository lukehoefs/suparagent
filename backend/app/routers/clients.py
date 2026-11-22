"""Clients: who gets a branded portal (portal.lthops.tech), which agents work for them,
and the systems (CRMs, dashboards, portals) and marketing sites registered under each client.

The list is small and owner-edited, so it lives in one JSON file in the workspace folder.
The "client view" in the app frames the preview address of the portal, signed in as a
client-role preview account, so the owner sees exactly what that client sees.
"""

from __future__ import annotations

import asyncio
import json
import re
import uuid
from typing import Literal
from urllib.parse import urlsplit

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from app.services import agent_memory, local_claude_runner
from app.services.local_access_policy import require_local_access

router = APIRouter(prefix="/clients", tags=["Clients"], dependencies=[Depends(require_local_access)])

PORTAL_ORIGIN = "https://portal.lthops.tech"
PREVIEW_ORIGIN = "https://preview.lthops.tech"
MAX_CLIENTS = 200
MAX_ITEMS_PER_CLIENT = 100

HostKind = Literal["vercel", "railway", "coolify", "easypanel", "other"]
SystemStatus = Literal["live", "needs_signin", "not_found", "on_hold", "duplicate", "unknown"]


class ClientSystem(BaseModel):
    id: str = Field(default_factory=lambda: uuid.uuid4().hex[:12], max_length=60)
    name: str = Field(min_length=1, max_length=120)
    url: str = Field(default="", max_length=500)
    host: HostKind = "vercel"
    project_id: str = Field(default="", max_length=120)
    repo: str = Field(default="", max_length=200)
    notes: str = Field(default="", max_length=1000)
    status: SystemStatus = "unknown"
    http_status: int | None = None

    @field_validator("url")
    @classmethod
    def _clean_url(cls, value: str) -> str:
        value = (value or "").strip()
        if not value:
            return ""
        if not value.startswith(("http://", "https://")):
            value = "https://" + value
        parts = urlsplit(value)
        if parts.scheme not in ("http", "https") or not parts.netloc:
            raise ValueError("Use a valid http:// or https:// URL.")
        return value


class Client(BaseModel):
    id: str = Field(default_factory=lambda: uuid.uuid4().hex[:12], max_length=40)
    name: str = Field(min_length=1, max_length=120)
    # The portal path of the client's workspace, e.g. "/w/acme" (no origin).
    portal_path: str = Field(default="/", max_length=300)
    contact: str = Field(default="", max_length=200)
    notes: str = Field(default="", max_length=4000)
    agent_ids: list[int] = Field(default_factory=list, max_length=100)
    color: str = Field(default="#4f46e5", max_length=9)
    systems: list[ClientSystem] = Field(default_factory=list, max_length=MAX_ITEMS_PER_CLIENT)
    sites: list[ClientSystem] = Field(default_factory=list, max_length=MAX_ITEMS_PER_CLIENT)

    @field_validator("portal_path")
    @classmethod
    def _path(cls, value: str) -> str:
        value = (value or "/").strip()
        if value.startswith(("http://", "https://")):
            parts = urlsplit(value)
            if f"{parts.scheme}://{parts.netloc}" not in (PORTAL_ORIGIN, PREVIEW_ORIGIN):
                raise ValueError("Use a portal.lthops.tech address.")
            value = parts.path or "/"
            if parts.query:
                value += "?" + parts.query
        if not value.startswith("/") or value.startswith("//") or "\\" in value:
            raise ValueError("The portal path must start with a single /.")
        return value

    @field_validator("color")
    @classmethod
    def _color(cls, value: str) -> str:
        return value if re.fullmatch(r"#[0-9a-fA-F]{6}", value or "") else "#4f46e5"


class ClientList(BaseModel):
    clients: list[Client] = Field(default_factory=list, max_length=MAX_CLIENTS)


class ClientsResponse(ClientList):
    portal_origin: str = PORTAL_ORIGIN
    preview_origin: str = PREVIEW_ORIGIN


SEED_CLIENTS: list[dict] = [
    {
        "id": "prosper-mfg",
        "name": "Prosper Manufacturing",
        "portal_path": "/w/prosper",
        "contact": "Luke Hoefs (CTO)",
        "color": "#4f46e5",
        "notes": "Executive dashboards, Twenty CRM, Rakazo dev, and MOS production digest.",
        "systems": [
            {"id": "prosper-ceo-dashboard", "name": "CEO Command Center", "url": "https://prosper-ceo-dashboard.vercel.app", "host": "vercel", "project_id": "prosper-ceo-dashboard", "status": "live", "http_status": 200},
            {"id": "prosper-chat-dashboard", "name": "Chat Performance Dashboard", "url": "https://prosper-chat-dashboard.vercel.app", "host": "vercel", "project_id": "prosper-chat-dashboard", "status": "live", "http_status": 200},
            {"id": "twenty-crm", "name": "Twenty CRM", "url": "https://crm.prosper-mfg.tech", "host": "railway", "project_id": "twenty-crm", "status": "live", "http_status": 200},
            {"id": "rakazo-dev", "name": "Rakazo Dev", "url": "https://dev.prosper-mfg.tech", "host": "coolify", "project_id": "rakazo-dev", "status": "live", "http_status": 200},
        ],
        "sites": [],
    },
    {
        "id": "sarasota-landscaping",
        "name": "Sarasota Landscaping",
        "portal_path": "/w/sarasota",
        "contact": "Sarasota Operations",
        "color": "#10b981",
        "notes": "Internal operations HQ, Activepieces automation bridge, and public marketing sites.",
        "systems": [
            {"id": "sarasota-landscaping-hq", "name": "Sarasota HQ (Internal Ops)", "url": "https://sarasota-landscaping-hq.vercel.app", "host": "vercel", "project_id": "sarasota-landscaping-hq", "status": "needs_signin", "http_status": 200},
            {"id": "sarasota-landscaping-system", "name": "System Pitch & Roadmap", "url": "https://sarasota-landscaping-system.vercel.app", "host": "vercel", "project_id": "sarasota-landscaping-system", "status": "live", "http_status": 200},
            {"id": "sarasota-activepieces", "name": "Activepieces Automation Bridge", "url": "https://automation.sarasotalandscaping.com", "host": "coolify", "project_id": "activepieces", "status": "live", "http_status": 200},
        ],
        "sites": [
            {"id": "sarasotalandscaping", "name": "sarasotalandscaping.com", "url": "https://sarasotalandscaping.com", "host": "vercel", "project_id": "sarasotalandscaping", "status": "live", "http_status": 200},
            {"id": "sarasota-landscaping-studio", "name": "Sarasota Studio Mirror", "url": "https://sarasota-landscaping-studio.vercel.app", "host": "vercel", "project_id": "sarasota-landscaping-studio", "status": "duplicate", "http_status": 200},
        ],
    },
    {
        "id": "private-fleet-nz",
        "name": "Private Fleet NZ",
        "portal_path": "/w/pfnz",
        "contact": "PFNZ Team",
        "color": "#0ea5e9",
        "notes": "Team dashboard, outreach sequence board, and privatefleetnz.com.",
        "systems": [
            {"id": "pfnz-team-dashboard", "name": "Team Dashboard", "url": "https://pfnz-team-dashboard.vercel.app", "host": "vercel", "project_id": "pfnz-team-dashboard", "repo": "lukehoefs/pfnz-team-dashboard", "status": "needs_signin", "http_status": 200},
            {"id": "pfnz-sequence-board", "name": "Outreach Sequence Board", "url": "https://pfnz-sequence-board.vercel.app", "host": "vercel", "project_id": "pfnz-sequence-board", "status": "live", "http_status": 200},
        ],
        "sites": [
            {"id": "privatefleetnz", "name": "privatefleetnz.com", "url": "https://privatefleetnz.com", "host": "vercel", "project_id": "privatefleetnz", "status": "live", "http_status": 200},
        ],
    },
    {
        "id": "elite-logistics",
        "name": "Elite Logistics",
        "portal_path": "/w/elite-logistics",
        "contact": "Elite Logistics",
        "color": "#f59e0b",
        "notes": "Logistics Spend Management CRM and marketing domain.",
        "systems": [
            {"id": "elite-logistics-crm", "name": "Logistics Spend Management CRM", "url": "https://crm.elite-logistics.io", "host": "vercel", "project_id": "logistics-spend-management", "status": "needs_signin", "http_status": 200},
        ],
        "sites": [
            {"id": "elite-logistics", "name": "elite-logistics.io", "url": "https://elite-logistics.io", "host": "vercel", "project_id": "elite-logistics", "status": "live", "http_status": 200},
        ],
    },
    {
        "id": "qotsa",
        "name": "Queens of the Storm Age",
        "portal_path": "/w/qotsa",
        "contact": "Queens Team",
        "color": "#8b5cf6",
        "notes": "CRM with lead inbox and public site.",
        "systems": [
            {"id": "qotsa-crm", "name": "QOTSA CRM & Lead Inbox", "url": "https://app.queensofthestormage.com", "host": "vercel", "project_id": "qotsa-crm", "repo": "lukehoefs/qotsa-crm", "status": "needs_signin", "http_status": 200},
        ],
        "sites": [
            {"id": "qotsa-site", "name": "queensofthestormage.com", "url": "https://queensofthestormage.com", "host": "vercel", "project_id": "qotsa-site", "status": "live", "http_status": 200},
        ],
    },
    {
        "id": "upshore-pasco",
        "name": "Upshore Civil & Pasco",
        "portal_path": "/w/upshore",
        "contact": "Upshore Civil",
        "color": "#0284c7",
        "notes": "Takeoff portal, Pasco submittal generator, and upshorecivil.com.",
        "systems": [
            {"id": "upshore-takeoff-portal", "name": "Upshore Takeoff Portal", "url": "https://upshore-takeoff-portal.vercel.app", "host": "vercel", "project_id": "upshore-takeoff-portal", "status": "needs_signin", "http_status": 200},
            {"id": "pasco-submittal-generator", "name": "Pasco Submittal Generator", "url": "https://pasco-submittal-generator.vercel.app", "host": "vercel", "project_id": "pasco-submittal-generator", "status": "live", "http_status": 200},
            {"id": "pasco-takeoff-form", "name": "Pasco Takeoff Form", "url": "https://pasco-takeoff-form.vercel.app", "host": "vercel", "project_id": "pasco-takeoff-form", "status": "not_found", "http_status": 404},
        ],
        "sites": [
            {"id": "upshorecivil", "name": "upshorecivil.com", "url": "https://upshorecivil.com", "host": "vercel", "project_id": "upshorecivil", "status": "live", "http_status": 200},
        ],
    },
    {
        "id": "redfin",
        "name": "Redfin Prints",
        "portal_path": "/w/redfin",
        "contact": "Redfinprints@gmail.com",
        "color": "#ef4444",
        "notes": "Video studio and print production workflows.",
        "systems": [
            {"id": "redfin-video-studio", "name": "Redfin Video Studio", "url": "https://redfin-video-studio.vercel.app", "host": "vercel", "project_id": "redfin-video-studio", "status": "needs_signin", "http_status": 200},
            {"id": "print-studio-host", "name": "Print Studio Host", "url": "https://print-studio-host.vercel.app", "host": "vercel", "project_id": "print-studio-host", "status": "not_found", "http_status": 404},
        ],
        "sites": [],
    },
    {
        "id": "chasing-the-sun",
        "name": "Chasing the Sun Charters",
        "portal_path": "/w/cts",
        "contact": "Chasing the Sun",
        "color": "#d97706",
        "notes": "Charter reviews and operations.",
        "systems": [
            {"id": "cts-system", "name": "CTS System", "url": "https://cts-system.vercel.app", "host": "vercel", "project_id": "cts-system", "status": "live", "http_status": 200},
        ],
        "sites": [
            {"id": "chasingthesun", "name": "chasingthesuncharters.com", "url": "https://chasingthesuncharters.com", "host": "vercel", "project_id": "chasingthesun", "status": "live", "http_status": 200},
        ],
    },
    {
        "id": "cruisin-tikis",
        "name": "Cruisin' Tikis",
        "portal_path": "/w/cruisin-tikis",
        "contact": "Cruisin' Tikis",
        "color": "#14b8a6",
        "notes": "Operations application.",
        "systems": [
            {"id": "cruisin-tikis-app", "name": "Cruisin' Tikis Operations App", "url": "https://cruisin-tikis-app.vercel.app", "host": "vercel", "project_id": "cruisin-tikis-app", "status": "needs_signin", "http_status": 200},
        ],
        "sites": [],
    },
    {
        "id": "florida-nomad",
        "name": "Florida Nomad",
        "portal_path": "/w/florida-nomad",
        "contact": "Florida Nomad",
        "color": "#6366f1",
        "notes": "Florida Nomad Business OS.",
        "systems": [
            {"id": "florida-nomad-os", "name": "Florida Nomad Business OS", "url": "https://florida-nomad-os.vercel.app", "host": "vercel", "project_id": "florida-nomad-os", "status": "needs_signin", "http_status": 200},
        ],
        "sites": [],
    },
    {
        "id": "anatomikal",
        "name": "Anatomikal",
        "portal_path": "/w/anatomikal",
        "contact": "Anatomikal",
        "color": "#ec4899",
        "notes": "Web traffic and conversion dashboard.",
        "systems": [
            {"id": "anatomikal-dashboard", "name": "Traffic & Conversion Dashboard", "url": "https://anatomikal-dashboard.vercel.app", "host": "vercel", "project_id": "anatomikal-dashboard", "status": "live", "http_status": 200},
        ],
        "sites": [],
    },
    {
        "id": "jay-ops",
        "name": "Jay",
        "portal_path": "/w/jay",
        "contact": "Jay",
        "color": "#64748b",
        "notes": "Daily command center (passcode screen).",
        "systems": [
            {"id": "jay-ops-dashboard", "name": "Daily Command Center", "url": "https://jay-ops-dashboard.vercel.app", "host": "vercel", "project_id": "jay-ops-dashboard", "status": "needs_signin", "http_status": 200},
        ],
        "sites": [],
    },
    {
        "id": "ldi",
        "name": "LDI",
        "portal_path": "/w/ldi",
        "contact": "LDI",
        "color": "#475569",
        "notes": "On hold per Luke's decision. Do not migrate or delete.",
        "systems": [
            {"id": "ldi-salesos", "name": "LDI Sales OS / CRM", "url": "https://ldi-salesos.vercel.app", "host": "vercel", "project_id": "ldi-salesos", "status": "on_hold", "http_status": 200},
        ],
        "sites": [],
    },
    {
        "id": "lh-tech",
        "name": "LH Tech & Client Sites",
        "portal_path": "/w/lhtech",
        "contact": "hello@lukehoefs.tech",
        "color": "#4f46e5",
        "notes": "LH Tech internal assets, Atlas cloud computer, GTS order monitor, and managed client marketing sites.",
        "systems": [
            {"id": "gateway-atlas", "name": "Atlas Cloud Computer Gateway", "url": "https://gateway-atlas-production-a58087b7.up.railway.app", "host": "railway", "project_id": "lukethomas-computers", "status": "needs_signin", "http_status": 401},
            {"id": "pfnz-quote", "name": "LH Tech Security Audit Report", "url": "https://pfnz-quote.vercel.app", "host": "vercel", "project_id": "pfnz-quote", "status": "live", "http_status": 200},
            {"id": "lhtech-workforce", "name": "LHTech Workforce (Legacy)", "url": "https://lhtech-workforce.vercel.app", "host": "vercel", "project_id": "lhtech-workforce", "status": "duplicate", "http_status": 200},
            {"id": "gts-order-monitor", "name": "GTS Order Monitor", "url": "https://gts-order-monitor.vercel.app", "host": "vercel", "project_id": "gts-order-monitor", "status": "not_found", "http_status": 404},
        ],
        "sites": [
            {"id": "lukehoefs-tech", "name": "lukehoefs.tech", "url": "https://lukehoefs.tech", "host": "vercel", "project_id": "lukehoefs-tech", "status": "live", "http_status": 200},
            {"id": "skywalkerops", "name": "skywalkerops.vercel.app", "url": "https://skywalkerops.vercel.app", "host": "vercel", "project_id": "skywalkerops", "status": "live", "http_status": 200},
            {"id": "shippers-almanac", "name": "theshippersalmanac.com", "url": "https://theshippersalmanac.com", "host": "vercel", "project_id": "shippers-almanac", "status": "live", "http_status": 200},
            {"id": "iglooglycol", "name": "iglooglycol.com", "url": "https://iglooglycol.com", "host": "vercel", "project_id": "iglooglycol", "status": "live", "http_status": 200},
            {"id": "winsupply-pricing", "name": "Winsupply Pricing (Igloo)", "url": "https://winsupply-pricing.vercel.app", "host": "vercel", "project_id": "winsupply-pricing", "status": "live", "http_status": 200},
            {"id": "precision-euro", "name": "precision-euro.com", "url": "https://precision-euro.com", "host": "vercel", "project_id": "precision-euro", "status": "live", "http_status": 200},
            {"id": "leidback", "name": "leidbackchartersfl.com", "url": "https://leidbackchartersfl.com", "host": "vercel", "project_id": "leidback", "status": "live", "http_status": 200},
            {"id": "autobahn", "name": "autobahnimports.repair", "url": "https://autobahnimports.repair", "host": "vercel", "project_id": "autobahn", "status": "live", "http_status": 200},
            {"id": "stjoe", "name": "stjoequickstop.store", "url": "https://stjoequickstop.store", "host": "vercel", "project_id": "stjoe", "status": "live", "http_status": 200},
            {"id": "infantstravels", "name": "infantstravels.com", "url": "https://infantstravels.com", "host": "vercel", "project_id": "infantstravels", "status": "live", "http_status": 200},
            {"id": "rollingmic", "name": "rollingmicde.com", "url": "https://rollingmicde.com", "host": "vercel", "project_id": "rollingmic", "status": "live", "http_status": 200},
            {"id": "joysofnature", "name": "joysofnaturemi.com", "url": "https://joysofnaturemi.com", "host": "vercel", "project_id": "joysofnature", "status": "live", "http_status": 200},
            {"id": "kruzin-karaoke", "name": "kruzin-karaoke.com", "url": "https://kruzin-karaoke.com", "host": "vercel", "project_id": "kruzin-karaoke", "status": "live", "http_status": 200},
        ],
    },
]


def _path():
    return local_claude_runner.workspace_dir() / "clients.json"


def read_clients() -> list[Client]:
    try:
        data = json.loads(_path().read_text(encoding="utf-8"))
    except (FileNotFoundError, ValueError):
        return []
    out: list[Client] = []
    for item in data.get("clients", []) if isinstance(data, dict) else []:
        try:
            out.append(Client.model_validate(item))
        except ValueError:
            continue
    return out


def write_clients(clients: list[Client]) -> None:
    path = _path()
    path.parent.mkdir(parents=True, exist_ok=True)
    agent_memory.write_atomic(path, json.dumps({"clients": [c.model_dump() for c in clients]}, indent=2))


async def _probe_item(client: httpx.AsyncClient, item: ClientSystem) -> None:
    if not item.url or item.status in ("on_hold", "duplicate"):
        return
    try:
        res = await client.get(item.url, follow_redirects=True)
        item.http_status = res.status_code
        final_path = urlsplit(str(res.url)).path.lower()
        if res.status_code in (401, 403) or "/login" in final_path or "/signin" in final_path:
            item.status = "needs_signin"
        elif res.status_code == 404:
            item.status = "not_found"
        elif 200 <= res.status_code < 400:
            item.status = "live"
        else:
            item.status = "not_found"
    except httpx.HTTPError:
        item.http_status = None
        item.status = "not_found"


@router.get("", response_model=ClientsResponse)
async def list_clients() -> ClientsResponse:
    return ClientsResponse(clients=read_clients())


@router.put("", response_model=ClientsResponse)
async def save_clients(payload: ClientList) -> ClientsResponse:
    ids = [c.id for c in payload.clients]
    if len(ids) != len(set(ids)):
        raise HTTPException(status_code=422, detail={"error_code": "duplicate_client", "message": "Two clients share an id."})
    write_clients(payload.clients)
    return ClientsResponse(clients=read_clients())


@router.post("/seed", response_model=ClientsResponse)
async def seed_clients() -> ClientsResponse:
    """Populate clients.json with the full inventory of client systems and sites if not already present."""
    existing = read_clients()
    by_id = {c.id: c for c in existing}
    by_name = {c.name.lower(): c for c in existing}
    for raw in SEED_CLIENTS:
        seed = Client.model_validate(raw)
        match = by_id.get(seed.id) or by_name.get(seed.name.lower())
        if match is None:
            existing.append(seed)
            by_id[seed.id] = seed
        else:
            if not match.systems:
                match.systems = seed.systems
            if not match.sites:
                match.sites = seed.sites
            if match.portal_path == "/" and seed.portal_path != "/":
                match.portal_path = seed.portal_path
            if not match.notes and seed.notes:
                match.notes = seed.notes
    write_clients(existing)
    return ClientsResponse(clients=read_clients())


@router.post("/check-status", response_model=ClientsResponse)
async def check_clients_status() -> ClientsResponse:
    """Run a live HTTP status check across all registered client systems and sites."""
    clients = read_clients()
    items = [item for c in clients for item in (*c.systems, *c.sites) if item.url]
    if items:
        async with httpx.AsyncClient(timeout=6.0) as http:
            await asyncio.gather(*(_probe_item(http, item) for item in items))
        write_clients(clients)
    return ClientsResponse(clients=read_clients())
