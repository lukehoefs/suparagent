"""Clients list: saved to clients.json, portal addresses reduced to a path, other hosts refused."""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.routers import clients as clients_module
from app.services.local_access_policy import require_local_access


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setattr(clients_module.local_claude_runner, "workspace_dir", lambda: tmp_path)
    app = FastAPI()
    app.include_router(clients_module.router, prefix="/api/v1")
    app.dependency_overrides[require_local_access] = lambda: None
    return TestClient(app)


def test_empty_list_has_origins(api):
    body = api.get("/api/v1/clients").json()
    assert body["clients"] == []
    assert body["preview_origin"] == "https://preview.lthops.tech"


def test_save_and_read_back(api, tmp_path):
    res = api.put("/api/v1/clients", json={"clients": [
        {
            "name": "Sarasota",
            "portal_path": "https://portal.lthops.tech/w/sarasota?x=1",
            "agent_ids": [3],
            "systems": [{"name": "Sarasota HQ", "url": "sarasota-landscaping-hq.vercel.app", "host": "vercel", "status": "needs_signin"}],
            "sites": [{"name": "sarasotalandscaping.com", "url": "https://sarasotalandscaping.com", "host": "vercel", "status": "live"}],
        },
        {"name": "PFNZ", "color": "nope"},
    ]})
    assert res.status_code == 200, res.text
    saved = api.get("/api/v1/clients").json()["clients"]
    assert [c["name"] for c in saved] == ["Sarasota", "PFNZ"]
    assert saved[0]["portal_path"] == "/w/sarasota?x=1"
    assert saved[0]["systems"][0]["url"] == "https://sarasota-landscaping-hq.vercel.app"
    assert saved[0]["sites"][0]["name"] == "sarasotalandscaping.com"
    assert saved[1]["portal_path"] == "/"
    assert saved[1]["color"] == "#4f46e5"
    assert (tmp_path / "clients.json").exists()


def test_seed_populates_inventory(api):
    res = api.post("/api/v1/clients/seed")
    assert res.status_code == 200, res.text
    clients = res.json()["clients"]
    assert len(clients) >= 12
    names = {c["name"] for c in clients}
    assert "Prosper Manufacturing" in names
    assert "Sarasota Landscaping" in names
    assert "Private Fleet NZ" in names
    total_systems = sum(len(c["systems"]) for c in clients)
    total_sites = sum(len(c["sites"]) for c in clients)
    assert total_systems >= 20
    assert total_sites >= 15


@pytest.mark.parametrize("path", ["https://evil.example/w/a", "//evil.example", "w/a", "javascript:alert(1)"])
def test_refuses_foreign_or_odd_paths(api, path):
    res = api.put("/api/v1/clients", json={"clients": [{"name": "X", "portal_path": path}]})
    assert res.status_code == 422


def test_duplicate_ids_refused(api):
    res = api.put("/api/v1/clients", json={"clients": [{"id": "a", "name": "A"}, {"id": "a", "name": "B"}]})
    assert res.status_code == 422


def test_corrupt_file_reads_as_empty(api, tmp_path):
    (tmp_path / "clients.json").write_text("{not json", encoding="utf-8")
    assert api.get("/api/v1/clients").json()["clients"] == []
