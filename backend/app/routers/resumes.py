from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from ..database import get_session
from ..deps import get_current_user
from ..models import Resume, User
from ..schemas import ResumeIn, ResumeOut

router = APIRouter(prefix="/resumes", tags=["resumes"])


@router.get("", response_model=list[ResumeOut])
def list_resumes(user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> list[Resume]:
    return session.exec(select(Resume).where(Resume.user_id == user.id).order_by(Resume.updated_at.desc())).all()


@router.post("", response_model=ResumeOut)
def create_resume(payload: ResumeIn, user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> Resume:
    resume = Resume(user_id=user.id or 0, title=payload.title, markdown=payload.markdown)
    session.add(resume)
    session.commit()
    session.refresh(resume)
    return resume


@router.get("/{resume_id}", response_model=ResumeOut)
def get_resume(resume_id: int, user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> Resume:
    resume = session.get(Resume, resume_id)
    if not resume or resume.user_id != user.id:
        raise HTTPException(status_code=404, detail="简历不存在")
    return resume


@router.put("/{resume_id}", response_model=ResumeOut)
def update_resume(
    resume_id: int,
    payload: ResumeIn,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> Resume:
    resume = session.get(Resume, resume_id)
    if not resume or resume.user_id != user.id:
        raise HTTPException(status_code=404, detail="简历不存在")
    resume.title = payload.title
    resume.markdown = payload.markdown
    resume.version += 1
    resume.updated_at = datetime.utcnow()
    session.add(resume)
    session.commit()
    session.refresh(resume)
    return resume


@router.delete("/{resume_id}")
def delete_resume(resume_id: int, user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> dict:
    resume = session.get(Resume, resume_id)
    if not resume or resume.user_id != user.id:
        raise HTTPException(status_code=404, detail="简历不存在")
    session.delete(resume)
    session.commit()
    return {"ok": True, "message": "简历已删除，历史报告保留快照"}
