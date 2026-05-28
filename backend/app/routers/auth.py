from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session

from ..database import get_session
from ..deps import find_user_by_email, get_current_user
from ..models import User, UserRole
from ..schemas import LoginIn, RegisterIn, TokenOut, UserOut
from ..security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


def _user_payload(user: User) -> dict:
    return UserOut.model_validate(user, from_attributes=True).model_dump(mode="json")


@router.post("/register", response_model=TokenOut)
def register(payload: RegisterIn, session: Session = Depends(get_session)) -> TokenOut:
    existing = find_user_by_email(session, payload.email)
    if existing:
        raise HTTPException(status_code=400, detail="邮箱已注册")
    count = session.query(User).count()
    user = User(
        email=payload.email.lower(),
        name=payload.name,
        hashed_password=hash_password(payload.password),
        role=UserRole.admin if count == 0 else UserRole.user,
    )
    session.add(user)
    session.commit()
    session.refresh(user)
    token = create_access_token(str(user.id), {"role": user.role.value})
    return TokenOut(access_token=token, user=_user_payload(user))


@router.post("/login", response_model=TokenOut)
def login(payload: LoginIn, session: Session = Depends(get_session)) -> TokenOut:
    user = find_user_by_email(session, payload.email)
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="邮箱或密码错误")
    token = create_access_token(str(user.id), {"role": user.role.value})
    return TokenOut(access_token=token, user=_user_payload(user))


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)) -> User:
    return user
