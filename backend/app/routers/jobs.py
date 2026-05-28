from datetime import datetime

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlmodel import Session, select

from ..database import get_session
from ..deps import get_current_user
from ..models import Job, User
from ..schemas import JobIn, JobOut, JobSearchIn
from ..services.job_search import fallback_jobs, search_public_jobs
from ..utils import make_job_fingerprint, parse_job_csv, parse_job_xlsx

router = APIRouter(prefix="/jobs", tags=["jobs"])


def _create_job(payload: JobIn, user: User, session: Session) -> Job:
    fingerprint = make_job_fingerprint(payload.title, payload.company, payload.city, payload.jd, payload.link)
    duplicate = session.exec(select(Job).where(Job.user_id == user.id, Job.fingerprint == fingerprint)).first()
    job = Job(
        user_id=user.id or 0,
        title=payload.title,
        company=payload.company,
        city=payload.city,
        direction=payload.direction,
        salary=payload.salary,
        jd=payload.jd,
        source=payload.source,
        link=payload.link,
        fingerprint=fingerprint,
        duplicate_of_id=duplicate.id if duplicate else None,
    )
    session.add(job)
    session.commit()
    session.refresh(job)
    return job


@router.get("", response_model=list[JobOut])
def list_jobs(
    city: str = "",
    direction: str = "",
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> list[Job]:
    query = select(Job).where(Job.user_id == user.id)
    if city:
        query = query.where(Job.city.contains(city))
    if direction:
        query = query.where(Job.direction.contains(direction))
    return session.exec(query.order_by(Job.updated_at.desc())).all()


@router.post("", response_model=JobOut)
def create_job(payload: JobIn, user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> Job:
    return _create_job(payload, user, session)


@router.get("/{job_id}", response_model=JobOut)
def get_job(job_id: int, user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> Job:
    job = session.get(Job, job_id)
    if not job or job.user_id != user.id:
        raise HTTPException(status_code=404, detail="岗位不存在")
    return job


@router.put("/{job_id}", response_model=JobOut)
def update_job(job_id: int, payload: JobIn, user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> Job:
    job = session.get(Job, job_id)
    if not job or job.user_id != user.id:
        raise HTTPException(status_code=404, detail="岗位不存在")
    for key, value in payload.model_dump().items():
        setattr(job, key, value)
    job.fingerprint = make_job_fingerprint(job.title, job.company, job.city, job.jd, job.link)
    job.updated_at = datetime.utcnow()
    session.add(job)
    session.commit()
    session.refresh(job)
    return job


@router.delete("/{job_id}")
def delete_job(job_id: int, user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> dict:
    job = session.get(Job, job_id)
    if not job or job.user_id != user.id:
        raise HTTPException(status_code=404, detail="岗位不存在")
    session.delete(job)
    session.commit()
    return {"ok": True, "message": "岗位已删除，历史匹配报告和投递记录保留快照引用"}


@router.post("/import", response_model=list[JobOut])
async def import_jobs(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> list[Job]:
    content = await file.read()
    if file.filename.lower().endswith(".xlsx"):
        rows = parse_job_xlsx(content)
    else:
        rows = parse_job_csv(content)
    created = [_create_job(JobIn(**row), user, session) for row in rows]
    return created


@router.post("/search", response_model=list[JobOut])
async def search_jobs(payload: JobSearchIn, user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> list[Job]:
    found = await search_public_jobs(payload)
    jobs = found if found else fallback_jobs(payload)
    return [_create_job(job, user, session) for job in jobs]
