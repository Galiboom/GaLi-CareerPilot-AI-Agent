from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, EmailStr, Field

from .models import ApplicationStatus, UserRole, UserStatus


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict[str, Any]


class RegisterIn(BaseModel):
    email: EmailStr
    name: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=6, max_length=128)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: int
    email: str
    name: str
    role: UserRole
    status: UserStatus
    call_count: int
    call_limit_daily: int
    created_at: datetime


class ResumeIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    markdown: str = Field(min_length=1, max_length=24000)


class ResumeOut(ResumeIn):
    id: int
    parsed_json: dict[str, Any] = {}
    version: int
    created_at: datetime
    updated_at: datetime


class JobIn(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    company: str = Field(default="", max_length=120)
    city: str = Field(default="", max_length=80)
    direction: str = Field(default="", max_length=80)
    salary: str = Field(default="", max_length=80)
    jd: str = Field(min_length=1, max_length=16000)
    source: str = Field(default="manual", max_length=80)
    link: str = Field(default="", max_length=600)


class JobOut(JobIn):
    id: int
    parsed_json: dict[str, Any] = {}
    duplicate_of_id: Optional[int] = None
    created_at: datetime
    updated_at: datetime


class JobSearchIn(BaseModel):
    keyword: str = Field(min_length=1, max_length=120)
    city: str = Field(default="", max_length=80)


class AnalyzeIn(BaseModel):
    resume_id: int
    job_id: int
    force_fail: bool = False


class RewriteIn(BaseModel):
    report_id: int


class OutreachIn(BaseModel):
    report_id: int


class StatusIn(BaseModel):
    status: ApplicationStatus
    notes: str = ""


class ApplicationIn(BaseModel):
    job_id: int
    resume_id: Optional[int] = None
    report_id: Optional[int] = None
    status: ApplicationStatus = ApplicationStatus.backlog
    notes: str = ""


class PromptUpdateIn(BaseModel):
    content: str = Field(min_length=10)
    enabled: bool = True


class ModelUpdateIn(BaseModel):
    base_url: str
    model: str
    api_key: str = ""
    temperature: float = 0.2
    max_tokens: int = 3000
    enabled: bool = True
