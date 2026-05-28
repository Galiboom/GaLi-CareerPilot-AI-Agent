from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .database import get_session, init_db
from .routers import admin, agent, applications, auth, jobs, resumes
from .seed_data import seed

settings = get_settings()

app = FastAPI(title=settings.app_name)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    init_db()
    session = next(get_session())
    try:
        seed(session)
    finally:
        session.close()


@app.get("/health")
def health() -> dict:
    return {"ok": True, "app": settings.app_name}


app.include_router(auth.router)
app.include_router(resumes.router)
app.include_router(jobs.router)
app.include_router(agent.router)
app.include_router(applications.router)
app.include_router(admin.router)
