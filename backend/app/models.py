from datetime import datetime
from enum import Enum
from typing import Any, Optional

from pydantic import BaseModel, Field
from sqlalchemy import Column
from sqlalchemy.types import JSON
from sqlmodel import Field as SQLField
from sqlmodel import SQLModel


class UserRole(str, Enum):
    user = "user"
    admin = "admin"


class UserStatus(str, Enum):
    active = "active"
    disabled = "disabled"


class ApplicationStatus(str, Enum):
    backlog = "backlog"
    analyzing = "analyzing"
    ready = "ready"
    applied = "applied"
    follow_up = "follow_up"
    interviewing = "interviewing"
    rejected = "rejected"
    closed = "closed"


class User(SQLModel, table=True):
    id: Optional[int] = SQLField(default=None, primary_key=True)
    email: str = SQLField(index=True, unique=True)
    name: str
    hashed_password: str
    role: UserRole = UserRole.user
    status: UserStatus = UserStatus.active
    call_count: int = 0
    call_limit_daily: int = 50
    created_at: datetime = SQLField(default_factory=datetime.utcnow)


class Resume(SQLModel, table=True):
    id: Optional[int] = SQLField(default=None, primary_key=True)
    user_id: int = SQLField(index=True)
    title: str
    markdown: str
    parsed_json: dict[str, Any] = SQLField(default_factory=dict, sa_column=Column(JSON))
    version: int = 1
    created_at: datetime = SQLField(default_factory=datetime.utcnow)
    updated_at: datetime = SQLField(default_factory=datetime.utcnow)


class Job(SQLModel, table=True):
    id: Optional[int] = SQLField(default=None, primary_key=True)
    user_id: int = SQLField(index=True)
    title: str
    company: str = ""
    city: str = ""
    direction: str = ""
    salary: str = ""
    jd: str
    source: str = "manual"
    link: str = ""
    fingerprint: str = SQLField(index=True)
    parsed_json: dict[str, Any] = SQLField(default_factory=dict, sa_column=Column(JSON))
    duplicate_of_id: Optional[int] = None
    created_at: datetime = SQLField(default_factory=datetime.utcnow)
    updated_at: datetime = SQLField(default_factory=datetime.utcnow)


class MatchReport(SQLModel, table=True):
    id: Optional[int] = SQLField(default=None, primary_key=True)
    user_id: int = SQLField(index=True)
    resume_id: int = SQLField(index=True)
    job_id: int = SQLField(index=True)
    score: int
    score_breakdown: dict[str, Any] = SQLField(default_factory=dict, sa_column=Column(JSON))
    satisfied: list[dict[str, Any]] = SQLField(default_factory=list, sa_column=Column(JSON))
    gaps: list[dict[str, Any]] = SQLField(default_factory=list, sa_column=Column(JSON))
    recommendations: list[str] = SQLField(default_factory=list, sa_column=Column(JSON))
    rewritten_resume: str = ""
    outreach: dict[str, str] = SQLField(default_factory=dict, sa_column=Column(JSON))
    raw_output: dict[str, Any] = SQLField(default_factory=dict, sa_column=Column(JSON))
    created_at: datetime = SQLField(default_factory=datetime.utcnow)


class Application(SQLModel, table=True):
    id: Optional[int] = SQLField(default=None, primary_key=True)
    user_id: int = SQLField(index=True)
    job_id: int = SQLField(index=True)
    resume_id: Optional[int] = SQLField(default=None, index=True)
    report_id: Optional[int] = SQLField(default=None, index=True)
    status: ApplicationStatus = ApplicationStatus.backlog
    notes: str = ""
    follow_up_at: Optional[datetime] = None
    created_at: datetime = SQLField(default_factory=datetime.utcnow)
    updated_at: datetime = SQLField(default_factory=datetime.utcnow)


class PromptTemplate(SQLModel, table=True):
    id: Optional[int] = SQLField(default=None, primary_key=True)
    key: str = SQLField(index=True, unique=True)
    title: str
    content: str
    version: int = 1
    enabled: bool = True
    updated_at: datetime = SQLField(default_factory=datetime.utcnow)


class ModelConfig(SQLModel, table=True):
    id: Optional[int] = SQLField(default=None, primary_key=True)
    name: str = SQLField(index=True, unique=True)
    base_url: str
    model: str
    api_key_mask: str = ""
    temperature: float = 0.2
    max_tokens: int = 3000
    enabled: bool = True
    updated_at: datetime = SQLField(default_factory=datetime.utcnow)


class AgentLog(SQLModel, table=True):
    id: Optional[int] = SQLField(default=None, primary_key=True)
    user_id: Optional[int] = SQLField(default=None, index=True)
    call_type: str
    model_name: str
    input_summary: str = ""
    output_summary: str = ""
    duration_ms: int = 0
    success: bool = False
    error: str = ""
    token_estimate: int = 0
    created_at: datetime = SQLField(default_factory=datetime.utcnow)


class ResumeParse(BaseModel):
    name: str = ""
    education: list[str] = Field(default_factory=list)
    skills: list[str] = Field(default_factory=list)
    projects: list[dict[str, Any]] = Field(default_factory=list)
    honors: list[str] = Field(default_factory=list)
    evidence: list[str] = Field(default_factory=list)


class JDParse(BaseModel):
    title: str
    company: str = ""
    city: str = ""
    salary: str = ""
    direction: str = ""
    required_skills: list[str] = Field(default_factory=list)
    bonus_skills: list[str] = Field(default_factory=list)
    responsibilities: list[str] = Field(default_factory=list)
    constraints: list[str] = Field(default_factory=list)
    link: str = ""


class ScoreBreakdown(BaseModel):
    skill_match: int = Field(ge=0, le=100)
    project_match: int = Field(ge=0, le=100)
    education_grade_match: int = Field(ge=0, le=100)
    city_availability_match: int = Field(ge=0, le=100)
    bonus_match: int = Field(ge=0, le=100)


class MatchScore(BaseModel):
    overall: int = Field(ge=0, le=100)
    breakdown: ScoreBreakdown
    reasons: list[str] = Field(default_factory=list)
    satisfied: list[dict[str, str]] = Field(default_factory=list)


class GapAnalysis(BaseModel):
    gaps: list[dict[str, str]] = Field(default_factory=list)
    recommendations: list[str] = Field(default_factory=list)
    project_boosters: list[str] = Field(default_factory=list)


class OutreachPack(BaseModel):
    short_message: str
    email_body: str
    follow_up_message: str


class AgentResult(BaseModel):
    resume_parse: ResumeParse
    jd_parse: JDParse
    match_score: MatchScore
    gap_analysis: GapAnalysis
    rewritten_resume: str
    outreach: OutreachPack
