from tests.test_app import client  # noqa: F401  (fixture)


def _gen(client, body):
    pid = client.get("/api/products").json()[0]["id"]
    tid = client.get("/api/templates").json()[0]["id"]
    return client.post(f"/api/products/{pid}/scripts/generate", json={"template_id": tid, **body})


def test_bootstrap_and_providers(client):
    profiles = client.get("/api/model-profiles").json()
    assert [p["name"] for p in profiles] == ["Mock（測試用）"]
    assert profiles[0]["is_default"] and profiles[0]["key_configured"]
    assert {p["id"] for p in client.get("/api/llm-providers").json()} == {"openai", "anthropic", "bedrock", "mock"}
    assert client.get("/api/config").json()["default_model"]["name"] == "Mock（測試用）"


def test_profile_validation(client):
    base = {"name": "x", "provider": "openai", "model": "m"}
    # key env must look like an API key — can't point at other secrets
    assert client.post("/api/model-profiles", json={**base, "api_key_env": "POSTGRES_PASSWORD"}).status_code == 422
    assert client.post("/api/model-profiles", json={**base, "api_key_env": ""}).status_code == 422
    assert client.post("/api/model-profiles", json={**base, "api_key_env": "OPENAI_API_KEY", "base_url": "http://evil.example"}).status_code == 422
    assert client.post("/api/model-profiles", json={**base, "provider": "nope", "api_key_env": "OPENAI_API_KEY"}).status_code == 422
    r = client.post("/api/model-profiles", json={**base, "api_key_env": "NOT_SET_API_KEY"})
    assert r.status_code == 201 and r.json()["key_configured"] is False
    assert "api_key" not in r.json()  # key itself is never returned


def test_compare_models_with_partial_failure(client, monkeypatch):
    a = client.post("/api/model-profiles", json={"name": "Mock A", "provider": "mock", "model": "mock-a",
                                                  "price_input_per_mtok": 1, "price_output_per_mtok": 2}).json()
    b = client.post("/api/model-profiles", json={"name": "Mock B", "provider": "mock", "model": "mock-b"}).json()
    broken = client.post("/api/model-profiles", json={"name": "No key", "provider": "openai", "model": "m",
                                                       "api_key_env": "MISSING_API_KEY"}).json()

    r = _gen(client, {"count": 2, "model_profile_ids": [a["id"], b["id"], broken["id"]]})
    assert r.status_code == 200, r.text
    body = r.json()
    scripts = body["scripts"]
    assert len(scripts) == 4  # 2 per working model
    assert {s["model_profile_name"] for s in scripts} == {"Mock A", "Mock B"}
    # same hooks for every model → fair comparison
    hooks = {name: sorted(s["hook_variant"] for s in scripts if s["model_profile_name"] == name) for name in ("Mock A", "Mock B")}
    assert hooks["Mock A"] == hooks["Mock B"]
    assert body["errors"] == [{"profile": "No key", "message": body["errors"][0]["message"], "failed": 2}]
    assert "API key" in body["errors"][0]["message"]
    assert all(s["latency_ms"] is not None and s["input_tokens"] for s in scripts)

    # all failing → 502
    assert _gen(client, {"model_profile_ids": [broken["id"]]}).status_code == 502

    # approve one from A, reject one from B → stats
    sa = next(s for s in scripts if s["model_profile_name"] == "Mock A")
    sb = next(s for s in scripts if s["model_profile_name"] == "Mock B")
    client.post(f"/api/scripts/{sa['id']}/reviews", json={"action": "approve", "version": sa["version"]})
    client.post(f"/api/scripts/{sb['id']}/reviews", json={"action": "reject", "version": sb["version"], "reason_tags": ["語氣不對"]})
    stats = {s["name"]: s for s in client.get("/api/model-profiles/stats").json()}
    assert stats["Mock A"]["total"] == 2 and stats["Mock A"]["approval_rate"] == 1.0
    assert stats["Mock A"]["est_cost_per_script_usd"] is not None
    assert stats["Mock B"]["approval_rate"] == 0.0 and stats["Mock B"]["top_reject_tags"] == [["語氣不對", 1]]
    assert stats["Mock B"]["clean_rate"] == 1.0
    assert stats["No key"]["total"] == 0 and stats["No key"]["approval_rate"] is None

    # regenerate with a different model
    r = client.post(f"/api/scripts/{sa['id']}/regenerate", json={"model_profile_id": b["id"]})
    assert r.json()["model_profile_name"] == "Mock B" and r.json()["parent_id"] == sa["id"]
    # regenerate default = same model as base
    r = client.post(f"/api/scripts/{sb['id']}/regenerate", json={})
    assert r.json()["model_profile_name"] == "Mock B"

    # can't delete a model with history; disabling works and blocks generation
    assert client.delete(f"/api/model-profiles/{a['id']}").status_code == 409
    upd = {k: a[k] for k in ("name", "provider", "model", "base_url", "api_key_env", "temperature", "max_tokens",
                             "price_input_per_mtok", "price_output_per_mtok", "notes")}
    assert client.put(f"/api/model-profiles/{a['id']}", json={**upd, "enabled": False}).status_code == 200
    assert _gen(client, {"model_profile_ids": [a["id"]]}).status_code == 409
    # unused profile can be deleted
    assert client.delete(f"/api/model-profiles/{broken['id']}").status_code == 204


def test_default_switch_and_test_endpoint(client):
    b = client.post("/api/model-profiles", json={"name": "Mock B", "provider": "mock", "model": "mock-b"}).json()
    client.post(f"/api/model-profiles/{b['id']}/default")
    profiles = {p["name"]: p for p in client.get("/api/model-profiles").json()}
    assert profiles["Mock B"]["is_default"] and not profiles["Mock（測試用）"]["is_default"]
    s = _gen(client, {"count": 1}).json()["scripts"][0]
    assert s["model_profile_name"] == "Mock B"
    # default can't be disabled or deleted
    assert client.delete(f"/api/model-profiles/{b['id']}").status_code == 409

    t = client.post(f"/api/model-profiles/{b['id']}/test").json()
    assert t["ok"] and t["latency_ms"] is not None and t["sample"]["title"]
    nokey = client.post("/api/model-profiles", json={"name": "c", "provider": "anthropic", "model": "x",
                                                      "api_key_env": "NOPE_API_KEY"}).json()
    t = client.post(f"/api/model-profiles/{nokey['id']}/test").json()
    assert not t["ok"] and "API key" in t["message"]


def test_bootstrap_from_env(monkeypatch):
    """An existing .env with LLM_PROVIDER=openai keeps working after the upgrade."""
    from app import db as dbmod
    from app.config import get_settings
    from app.profiles import bootstrap
    from app.models import ModelProfile
    from sqlalchemy import select

    monkeypatch.setenv("LLM_PROVIDER", "openai")
    monkeypatch.setenv("OPENAI_MODEL", "my-model")
    get_settings.cache_clear()
    engine = dbmod.init_engine()
    dbmod.Base.metadata.drop_all(engine)
    dbmod.Base.metadata.create_all(engine)
    gen = dbmod.get_db()
    db = next(gen)
    try:
        bootstrap(db)
        rows = db.execute(select(ModelProfile).order_by(ModelProfile.id)).scalars().all()
        assert [(p.provider, p.model, p.api_key_env, p.is_default) for p in rows] == [
            ("openai", "my-model", "OPENAI_API_KEY", True),
            ("mock", "mock", "", False),
        ]
        bootstrap(db)  # idempotent
        assert len(db.execute(select(ModelProfile)).scalars().all()) == 2
    finally:
        gen.close()
        engine.dispose()
        dbmod.Base.metadata.drop_all(engine)
        get_settings.cache_clear()
