"""FastAPI application entry point for Odysseus Backend (Complete Phase 1, 2 & 3 API)."""

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.database import Base, IS_SQLITE, engine, get_db
import app.models  # noqa: F401 — registers all SQLAlchemy models on Base.metadata
from app.routers import auth as auth_router
from app.routers import chats as chats_router
from app.routers import extras as extras_router
from app.routers import organizations as org_router
from app.routers import projects as projects_router
from app.routers import reports as reports_router
from app.routers import tasks as tasks_router
from app.routers import users as users_router

UPLOAD_DIR = Path("uploads")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def _ensure_incremental_columns() -> None:
    """Safely adds new nullable columns to existing tables so local SQLite/Neon DBs never lose data."""
    inspector = inspect(engine)
    if "tasks" in inspector.get_table_names():
        cols = {col["name"] for col in inspector.get_columns("tasks")}
        if "project_id" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE tasks ADD COLUMN project_id VARCHAR(40)"))


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    _ensure_incremental_columns()
    yield


app = FastAPI(
    title=settings.app_name,
    version="1.3.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin, "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")

app.include_router(auth_router.router, prefix=settings.api_prefix)
app.include_router(users_router.router, prefix=settings.api_prefix)
app.include_router(org_router.router, prefix=settings.api_prefix)
app.include_router(tasks_router.router, prefix=settings.api_prefix)
app.include_router(projects_router.router, prefix=settings.api_prefix)
app.include_router(reports_router.router, prefix=settings.api_prefix)
app.include_router(chats_router.router, prefix=settings.api_prefix)
app.include_router(extras_router.router, prefix=settings.api_prefix)


@app.get(f"{settings.api_prefix}/health", tags=["system"])
def health_check(db: Session = Depends(get_db)):
    """Verifies live DB connectivity and lists created relational tables."""
    db.execute(text("SELECT 1"))
    tables = sorted(inspect(engine).get_table_names())
    return {
        "status": "ok",
        "database_engine": "sqlite" if IS_SQLITE else "postgresql",
        "tables_count": len(tables),
        "tables": tables,
    }
