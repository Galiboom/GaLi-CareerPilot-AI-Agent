import sys
from pathlib import Path
from time import time

from fastapi.testclient import TestClient
from io import BytesIO

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from sqlmodel import Session

from app.database import engine, init_db
from app.main import app
from app.seed_data import seed


def main() -> None:
    init_db()
    with Session(engine) as session:
        seed(session)
    client = TestClient(app)
    health = client.get("/health")
    assert health.status_code == 200, health.text
    login = client.post("/auth/login", json={"email": "admin@gali.dev", "password": "gali123456"})
    assert login.status_code == 200, login.text
    token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    resumes = client.get("/resumes", headers=headers)
    assert resumes.status_code == 200, resumes.text
    jobs = client.get("/jobs", headers=headers)
    assert jobs.status_code == 200, jobs.text
    assert resumes.json(), "seed resume missing"
    assert len(jobs.json()) >= 5, "seed jobs missing"
    analyze = client.post(
        "/agent/analyze",
        headers=headers,
        json={"resume_id": resumes.json()[0]["id"], "job_id": jobs.json()[0]["id"]},
    )
    assert analyze.status_code == 200, analyze.text
    body = analyze.text
    for tool in ["ResumeParserTool", "JDParserTool", "MatchScorerTool", "GapAnalyzerTool", "ResumeRewriteTool", "OutreachWriterTool"]:
        assert tool in body, f"{tool} missing"
    admin = client.get("/admin/stats", headers=headers)
    assert admin.status_code == 200, admin.text
    quality = client.get("/admin/jobs/quality", headers=headers)
    assert quality.status_code == 200, quality.text
    unique = int(time())
    register = client.post(
        "/auth/register",
        json={"email": f"gol-{unique}@gali.dev", "name": "GOL User", "password": "gali123456"},
    )
    assert register.status_code == 200, register.text
    user_token = register.json()["access_token"]
    user_headers = {"Authorization": f"Bearer {user_token}"}
    forbidden_admin = client.get("/admin/stats", headers=user_headers)
    assert forbidden_admin.status_code == 403, forbidden_admin.text
    created_resume = client.post(
        "/resumes",
        headers=user_headers,
        json={"title": "GOL Resume", "markdown": "# GOL\nReact TypeScript FastAPI DeepSeek SSE"},
    )
    assert created_resume.status_code == 200, created_resume.text
    updated_resume = client.put(
        f"/resumes/{created_resume.json()['id']}",
        headers=user_headers,
        json={"title": "GOL Resume v2", "markdown": "# GOL\nReact TypeScript FastAPI DeepSeek SSE Agent"},
    )
    assert updated_resume.status_code == 200, updated_resume.text
    created_job = client.post(
        "/jobs",
        headers=user_headers,
        json={
            "title": "GOL AI Agent 实习生",
            "company": "GOL Corp",
            "city": "北京",
            "direction": "AI Agent",
            "salary": "150-300/天",
            "jd": "要求 React TypeScript FastAPI DeepSeek SSE Agent Prompt 结构化输出。",
            "source": "manual",
            "link": "https://example.com/job",
        },
    )
    assert created_job.status_code == 200, created_job.text
    duplicate_job = client.post(
        "/jobs",
        headers=user_headers,
        json={
            "title": "GOL AI Agent 实习生",
            "company": "GOL Corp",
            "city": "北京",
            "direction": "AI Agent",
            "salary": "150-300/天",
            "jd": "要求 React TypeScript FastAPI DeepSeek SSE Agent Prompt 结构化输出。",
            "source": "manual",
            "link": "https://example.com/job",
        },
    )
    assert duplicate_job.status_code == 200 and duplicate_job.json()["duplicate_of_id"], duplicate_job.text
    imported = client.post(
        "/jobs/import",
        headers=user_headers,
        files={
            "file": (
                "jobs.csv",
                BytesIO(
                    "title,company,city,direction,salary,jd,link\n"
                    "CSV AI Agent 实习生,CSV Corp,北京,AI Agent,100/天,React TypeScript Agent SSE,https://example.com/csv\n".encode(
                        "utf-8"
                    )
                ),
                "text/csv",
            )
        },
    )
    assert imported.status_code == 200 and imported.json(), imported.text
    searched = client.post("/jobs/search", headers=user_headers, json={"keyword": "AI Agent", "city": "北京"})
    assert searched.status_code == 200 and searched.json(), searched.text
    listed = client.get("/jobs?city=北京&direction=AI", headers=user_headers)
    assert listed.status_code == 200, listed.text
    fail_analyze = client.post(
        "/agent/analyze",
        headers=user_headers,
        json={"resume_id": created_resume.json()["id"], "job_id": created_job.json()["id"], "force_fail": True},
    )
    assert fail_analyze.status_code == 200 and "retryable" in fail_analyze.text, fail_analyze.text
    user_analyze = client.post(
        "/agent/analyze",
        headers=user_headers,
        json={"resume_id": created_resume.json()["id"], "job_id": created_job.json()["id"]},
    )
    assert user_analyze.status_code == 200, user_analyze.text
    assert "complete" in user_analyze.text, user_analyze.text
    reports = client.get("/agent/reports", headers=user_headers)
    assert reports.status_code == 200 and reports.json(), reports.text
    admin_resume_access = client.get(f"/resumes/{created_resume.json()['id']}", headers=headers)
    assert admin_resume_access.status_code == 404, admin_resume_access.text
    admin_job_access = client.get(f"/jobs/{created_job.json()['id']}", headers=headers)
    assert admin_job_access.status_code == 404, admin_job_access.text
    application = client.post(
        "/applications",
        headers=user_headers,
        json={
            "job_id": created_job.json()["id"],
            "resume_id": created_resume.json()["id"],
            "report_id": reports.json()[0]["id"],
            "status": "ready",
            "notes": "GOL verification",
        },
    )
    assert application.status_code == 200, application.text
    moved = client.put(
        f"/applications/{application.json()['id']}/status",
        headers=user_headers,
        json={"status": "applied", "notes": "moved by verification"},
    )
    assert moved.status_code == 200 and moved.json()["status"] == "applied", moved.text
    applications = client.get("/applications", headers=user_headers)
    assert applications.status_code == 200 and applications.json()[0]["status"] == "applied", applications.text
    deleted_job = client.delete(f"/jobs/{created_job.json()['id']}", headers=user_headers)
    assert deleted_job.status_code == 200, deleted_job.text
    deleted_resume = client.delete(f"/resumes/{created_resume.json()['id']}", headers=user_headers)
    assert deleted_resume.status_code == 200, deleted_resume.text
    print("backend verification passed")


if __name__ == "__main__":
    main()
