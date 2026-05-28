from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlmodel import Session, select

from ..database import get_session
from ..deps import get_current_user
from ..models import MatchReport, User
from ..schemas import AnalyzeIn
from ..services.agent import run_agent_stream

router = APIRouter(prefix="/agent", tags=["agent"])


@router.post("/analyze")
def analyze(
    payload: AnalyzeIn,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_session),
) -> StreamingResponse:
    return StreamingResponse(
        run_agent_stream(session, user, payload.resume_id, payload.job_id, payload.force_fail),
        media_type="text/event-stream",
    )


@router.get("/reports")
def list_reports(user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> list[MatchReport]:
    return session.exec(select(MatchReport).where(MatchReport.user_id == user.id).order_by(MatchReport.created_at.desc())).all()


@router.get("/reports/{report_id}")
def get_report(report_id: int, user: User = Depends(get_current_user), session: Session = Depends(get_session)) -> MatchReport:
    report = session.get(MatchReport, report_id)
    if not report or report.user_id != user.id:
        from fastapi import HTTPException

        raise HTTPException(status_code=404, detail="报告不存在")
    return report
