import os

import pytest

os.environ.setdefault("LLM_PROVIDER", "mock")
os.environ.setdefault("APP_PASSWORD", "")
os.environ.setdefault("DATABASE_URL", "sqlite:///./test.db")

from fastapi.testclient import TestClient  # noqa: E402

from app import db as dbmod  # noqa: E402
from app.validation import spoken_length  # noqa: E402


@pytest.fixture()
def client():
    url = os.environ["DATABASE_URL"]
    engine = dbmod.init_engine(url)
    from app import models  # noqa: F401

    dbmod.Base.metadata.drop_all(engine)
    dbmod.Base.metadata.create_all(engine)
    from app import seed

    seed.main()
    from app.main import app

    with TestClient(app) as c:
        yield c
    engine.dispose()
    dbmod.Base.metadata.drop_all(engine)


def test_spoken_length():
    assert spoken_length("鋼圈勒了一整天？") == 7
    assert spoken_length("SHOP NOW!") == 7


def test_generate_review_export_flow(client):
    products = client.get("/api/products").json()
    assert len(products) == 3
    pid = products[0]["id"]
    tid = client.get("/api/templates").json()[0]["id"]

    r = client.post(f"/api/products/{pid}/scripts/generate", json={"template_id": tid, "count": 3})
    assert r.status_code == 200, r.text
    scripts = r.json()["scripts"]
    assert r.json()["errors"] == []
    assert scripts[0]["model_profile_name"] == "Mock（測試用）"
    assert len(scripts) == 3
    assert {s["hook_variant"] for s in scripts} == {"痛點型", "情境型", "提問型"}

    sid = scripts[0]["id"]
    full = client.get(f"/api/scripts/{sid}").json()
    assert sum(s["seconds"] for s in full["shots"]) == 15
    assert full["error_count"] == 0, full["issues"]

    # edit: make VO too long and add a banned word -> errors
    shots = full["shots"]
    shots[0]["voiceover"] = "這是一段非常非常非常非常非常長的配音文字超過秒數限制"
    shots[1]["on_screen_text"] = "性感又舒服"
    r = client.patch(f"/api/scripts/{sid}", json={"shots": shots, "version": full["version"]})
    codes = {i["code"] for i in r.json()["issues"]}
    assert {"vo_too_long", "banned_term"} <= codes

    v = r.json()["version"]
    # cannot approve with errors
    r = client.post(f"/api/scripts/{sid}/reviews", json={"action": "approve", "version": v})
    assert r.status_code == 409

    # reject needs tags
    assert client.post(f"/api/scripts/{sid}/reviews", json={"action": "reject", "version": v}).status_code == 422
    r = client.post(
        f"/api/scripts/{sid}/reviews",
        json={"action": "reject", "reason_tags": ["太硬銷"], "note": "開場太像廣告", "reviewer": "V", "version": v},
    )
    assert r.json()["status"] == "rejected"

    # regenerate a single shot -> new child script, other shots unchanged
    r = client.post(f"/api/scripts/{sid}/regenerate", json={"instruction": "更口語", "shot_idx": 2})
    assert r.status_code == 200, r.text
    child = r.json()
    assert child["parent_id"] == sid
    assert child["shots"][0] == client.get(f"/api/scripts/{sid}").json()["shots"][0]

    # approve a clean one and export
    sid2 = scripts[1]["id"]
    v2 = client.get(f"/api/scripts/{sid2}").json()["version"]
    r = client.post(f"/api/scripts/{sid2}/reviews", json={"action": "approve", "reviewer": "V", "version": v2})
    assert r.json()["status"] == "approved"
    csv_r = client.get(f"/api/scripts/{sid2}/export.csv")
    assert csv_r.status_code == 200 and "畫面" in csv_r.content.decode("utf-8-sig")
    prompts = client.get(f"/api/scripts/{sid2}/export-prompts.json").json()
    assert all(p["prompt"] for p in prompts["shots"])
    assert client.post(f"/api/scripts/{sid2}/mark-exported").json()["status"] == "exported"

    # approved scripts become few-shot examples; rejections feed back
    from app.generation import feedback_ctx, fewshot_examples

    gen = dbmod.get_db()
    db = next(gen)
    try:
        assert fewshot_examples(db, tid)
        assert feedback_ctx(db, tid)["tag_counts"] == {"太硬銷": 1}
    finally:
        gen.close()


def test_csv_import(client):
    csv_text = (
        "sku,name,series,price,selling_points,facts,target_scenarios,forbidden_claims,assets\n"
        "new-1,新品,呼吸系列,990,透氣|輕薄,棉,上班,矯正,a.jpg\n"
        "breath-2,呼吸杯2.0,呼吸系列,900,輕薄透氣,,,,\n"
        ",沒有SKU,,,,,,,\n"
    )
    r = client.post("/api/products/import", files={"file": ("p.csv", csv_text.encode("utf-8"), "text/csv")})
    body = r.json()
    assert body["created"] == 1 and body["updated"] == 1 and len(body["errors"]) == 1


def test_on_body_warning(client):
    pid = client.get("/api/products").json()[0]["id"]
    tid = client.get("/api/templates").json()[0]["id"]
    sid = client.post(f"/api/products/{pid}/scripts/generate", json={"template_id": tid, "count": 1}).json()["scripts"][0]["id"]
    shots = client.get(f"/api/scripts/{sid}").json()["shots"]
    shots[1]["source"] = "ai_generate"
    shots[1]["visual"] = "模特兒穿著內衣轉身"
    issues = client.patch(f"/api/scripts/{sid}", json={"shots": shots, "version": 1}).json()["issues"]
    assert any(i["code"] == "on_body_ai" for i in issues)


def _new_script(client) -> dict:
    pid = client.get("/api/products").json()[0]["id"]
    tid = client.get("/api/templates").json()[0]["id"]
    sid = client.post(f"/api/products/{pid}/scripts/generate", json={"template_id": tid, "count": 1}).json()["scripts"][0]["id"]
    return client.get(f"/api/scripts/{sid}").json()


def test_concurrent_edit_conflict(client):
    # Alice and Bob both open version 1
    alice = _new_script(client)
    bob = client.get(f"/api/scripts/{alice['id']}").json()
    assert alice["version"] == bob["version"] == 1

    # Alice saves first -> version 2
    alice["shots"][0]["on_screen_text"] = "Alice 改的"
    r = client.patch(f"/api/scripts/{alice['id']}", json={"shots": alice["shots"], "version": 1, "editor": "Alice"})
    assert r.status_code == 200 and r.json()["version"] == 2

    # Bob saves on top of version 1 -> conflict, gets Alice's current state back
    bob["shots"][0]["on_screen_text"] = "Bob 改的"
    r = client.patch(f"/api/scripts/{bob['id']}", json={"shots": bob["shots"], "version": 1, "editor": "Bob"})
    assert r.status_code == 409
    detail = r.json()["detail"]
    assert detail["code"] == "version_conflict"
    assert "Alice" in detail["message"]
    assert detail["current"]["shots"][0]["on_screen_text"] == "Alice 改的"
    assert detail["current"]["version"] == 2

    # Bob chooses to overwrite using the version he was shown
    r = client.patch(f"/api/scripts/{bob['id']}", json={"shots": bob["shots"], "version": 2, "editor": "Bob"})
    assert r.status_code == 200 and r.json()["shots"][0]["on_screen_text"] == "Bob 改的"


def test_cannot_approve_stale_version(client):
    s = _new_script(client)
    client.patch(f"/api/scripts/{s['id']}", json={"title": "新標題", "version": 1, "editor": "Alice"})
    r = client.post(f"/api/scripts/{s['id']}/reviews", json={"action": "approve", "version": 1, "reviewer": "Bob"})
    assert r.status_code == 409 and r.json()["detail"]["code"] == "version_conflict"
    # approve/reject must carry a version
    r = client.post(f"/api/scripts/{s['id']}/reviews", json={"action": "approve"})
    assert r.status_code == 422
    # comments don't need one and don't bump the version
    r = client.post(f"/api/scripts/{s['id']}/reviews", json={"action": "comment", "note": "hi"})
    assert r.status_code == 200 and r.json()["version"] == 2


def test_race_between_two_sessions(client):
    """Both requests passed the version check; the DB-level WHERE version=... catches the second."""
    from sqlalchemy.orm.exc import StaleDataError

    from app.models import Script

    sid = _new_script(client)["id"]
    g1, g2 = dbmod.get_db(), dbmod.get_db()
    s1, s2 = next(g1), next(g2)
    try:
        a, b = s1.get(Script, sid), s2.get(Script, sid)
        a.title = "A"
        s1.commit()
        b.title = "B"
        with pytest.raises(StaleDataError):
            s2.commit()
    finally:
        s2.rollback()
        g1.close()
        g2.close()
