from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, func, select

from ..database import get_session
from ..deps import get_admin_user
from ..models import AgentLog, Application, Job, MatchReport, ModelConfig, PromptTemplate, Resume, User
from ..schemas import ModelUpdateIn, PromptUpdateIn

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/stats")
def stats(_: User = Depends(get_admin_user), session: Session = Depends(get_session)) -> dict:
    users = session.exec(select(func.count(User.id))).one()
    jobs = session.exec(select(func.count(Job.id))).one()
    resumes = session.exec(select(func.count(Resume.id))).one()
    calls = session.exec(select(func.count(AgentLog.id))).one()
    avg_score = session.exec(select(func.avg(MatchReport.score))).one() or 0
    applications = session.exec(select(Application)).all()
    status_counts: dict[str, int] = {}
    for item in applications:
        status_counts[item.status.value] = status_counts.get(item.status.value, 0) + 1
    return {
        "users": users,
        "jobs": jobs,
        "resumes": resumes,
        "agent_calls": calls,
        "average_match_score": round(float(avg_score), 1),
        "application_status_distribution": status_counts,
    }


@router.get("/users")
def users(_: User = Depends(get_admin_user), session: Session = Depends(get_session)) -> list[User]:
    return session.exec(select(User).order_by(User.created_at.desc())).all()


@router.get("/jobs")
def jobs(_: User = Depends(get_admin_user), session: Session = Depends(get_session)) -> list[Job]:
    return session.exec(select(Job).order_by(Job.created_at.desc())).all()


@router.get("/jobs/quality")
def job_quality(_: User = Depends(get_admin_user), session: Session = Depends(get_session)) -> dict:
    jobs = session.exec(select(Job).order_by(Job.created_at.desc())).all()
    duplicates = [job for job in jobs if job.duplicate_of_id]
    anomalies = [
        job
        for job in jobs
        if not job.jd.strip() or len(job.jd.strip()) < 20 or not job.title.strip() or not job.city.strip()
    ]
    return {
        "duplicates": duplicates,
        "anomalies": anomalies,
        "duplicate_count": len(duplicates),
        "anomaly_count": len(anomalies),
    }


@router.get("/logs")
def logs(_: User = Depends(get_admin_user), session: Session = Depends(get_session)) -> list[AgentLog]:
    return session.exec(select(AgentLog).order_by(AgentLog.created_at.desc()).limit(200)).all()


@router.get("/prompts")
def prompts(_: User = Depends(get_admin_user), session: Session = Depends(get_session)) -> list[PromptTemplate]:
    return session.exec(select(PromptTemplate).order_by(PromptTemplate.key)).all()


@router.put("/prompts/{prompt_id}")
def update_prompt(
    prompt_id: int,
    payload: PromptUpdateIn,
    _: User = Depends(get_admin_user),
    session: Session = Depends(get_session),
) -> PromptTemplate:
    prompt = session.get(PromptTemplate, prompt_id)
    if not prompt:
        raise HTTPException(status_code=404, detail="Prompt 不存在")
    prompt.content = payload.content
    prompt.enabled = payload.enabled
    prompt.version += 1
    prompt.updated_at = datetime.utcnow()
    session.add(prompt)
    session.commit()
    session.refresh(prompt)
    return prompt


@router.get("/models")
def models(_: User = Depends(get_admin_user), session: Session = Depends(get_session)) -> list[ModelConfig]:
    return session.exec(select(ModelConfig).order_by(ModelConfig.name)).all()


@router.put("/models/{model_id}")
def update_model(
    model_id: int,
    payload: ModelUpdateIn,
    _: User = Depends(get_admin_user),
    session: Session = Depends(get_session),
) -> ModelConfig:
    model = session.get(ModelConfig, model_id)
    if not model:
        raise HTTPException(status_code=404, detail="模型配置不存在")
    model.base_url = payload.base_url
    model.model = payload.model
    model.api_key_mask = f"{payload.api_key[:4]}...{payload.api_key[-4:]}" if payload.api_key else model.api_key_mask
    model.temperature = payload.temperature
    model.max_tokens = payload.max_tokens
    model.enabled = payload.enabled
    model.updated_at = datetime.utcnow()
    session.add(model)
    session.commit()
    session.refresh(model)
    return model
