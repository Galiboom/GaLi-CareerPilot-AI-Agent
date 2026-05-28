from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from ..database import get_session
from ..deps import get_current_user
from ..models import Application, User
from ..schemas import ApplicationIn, StatusIn

router = APIRouter(prefix="/applications", tags=["applications"])


@router.get("")
def list_applications(user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> list[Application]:
    return session.exec(select(Application).where(Application.user_id == user.id).order_by(Application.updated_at.desc())).all()


@router.post("")
def create_application(
    payload: ApplicationIn,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> Application:
    application = Application(user_id=user.id or 0, **payload.model_dump())
    session.add(application)
    session.commit()
    session.refresh(application)
    return application


@router.put("/{application_id}/status")
def update_status(
    application_id: int,
    payload: StatusIn,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> Application:
    application = session.get(Application, application_id)
    if not application or application.user_id != user.id:
        raise HTTPException(status_code=404, detail="投递记录不存在")
    application.status = payload.status
    application.notes = payload.notes
    application.updated_at = datetime.utcnow()
    session.add(application)
    session.commit()
    session.refresh(application)
    return application
