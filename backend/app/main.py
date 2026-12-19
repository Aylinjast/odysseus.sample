"""FastAPI application entry point for Odysseus Backend (Complete Phase 1, 2 & 3 + Flexible Hierarchy API)."""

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


def _migrate_sqlite_teams_nullable_dept(conn) -> None:
    """Rebuilds SQLite teams table safely so department_id becomes nullable without losing any rows."""
    conn.execute(text("PRAGMA foreign_keys=OFF"))
    conn.execute(
        text(
            """
            CREATE TABLE teams__new (
                id VARCHAR(40) NOT NULL PRIMARY KEY,
                organization_id VARCHAR(40) NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
                department_id VARCHAR(40) NULL REFERENCES departments(id) ON DELETE CASCADE,
                name VARCHAR(160) NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                created_at DATETIME NOT NULL
            )
            """
        )
    )
    conn.execute(
        text(
            """
            INSERT INTO teams__new (id, organization_id, department_id, name, description, created_at)
            SELECT id, organization_id, department_id, name, description, created_at FROM teams
            """
        )
    )
    conn.execute(text("DROP TABLE teams"))
    conn.execute(text("ALTER TABLE teams__new RENAME TO teams"))
    conn.execute(text("CREATE INDEX IF NOT EXISTS ix_teams_organization_id ON teams (organization_id)"))
    conn.execute(text("CREATE INDEX IF NOT EXISTS ix_teams_department_id ON teams (department_id)"))
    conn.execute(text("PRAGMA foreign_keys=ON"))


def _migrate_sqlite_board_columns_flexible(conn, has_org_col: bool) -> None:
    """Rebuilds SQLite board_columns safely so organization_id exists and team_id is nullable."""
    conn.execute(text("PRAGMA foreign_keys=OFF"))
    conn.execute(
        text(
            """
            CREATE TABLE board_columns__new (
                id VARCHAR(64) NOT NULL PRIMARY KEY,
                organization_id VARCHAR(40) NULL REFERENCES organizations(id) ON DELETE CASCADE,
                team_id VARCHAR(40) NULL REFERENCES teams(id) ON DELETE CASCADE,
                "key" VARCHAR(32) NULL,
                title VARCHAR(120) NOT NULL,
                "order" INTEGER NOT NULL DEFAULT 0
            )
            """
        )
    )
    if has_org_col:
        conn.execute(
            text(
                """
                INSERT INTO board_columns__new (id, organization_id, team_id, "key", title, "order")
                SELECT bc.id, COALESCE(bc.organization_id, t.organization_id), bc.team_id, bc."key", bc.title, bc."order"
                FROM board_columns bc
                LEFT JOIN teams t ON t.id = bc.team_id
                """
            )
        )
    else:
        conn.execute(
            text(
                """
                INSERT INTO board_columns__new (id, organization_id, team_id, "key", title, "order")
                SELECT bc.id, t.organization_id, bc.team_id, bc."key", bc.title, bc."order"
                FROM board_columns bc
                LEFT JOIN teams t ON t.id = bc.team_id
                """
            )
        )
    conn.execute(text("DROP TABLE board_columns"))
    conn.execute(text("ALTER TABLE board_columns__new RENAME TO board_columns"))
    conn.execute(
        text("CREATE INDEX IF NOT EXISTS ix_board_columns_organization_id ON board_columns (organization_id)")
    )
    conn.execute(text("CREATE INDEX IF NOT EXISTS ix_board_columns_team_id ON board_columns (team_id)"))
    conn.execute(text("PRAGMA foreign_keys=ON"))


def _ensure_incremental_columns() -> None:
    """Safely migrates existing local SQLite or Neon PostgreSQL tables without losing any data."""
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())

    if "tasks" in tables:
        task_cols = {col["name"] for col in inspector.get_columns("tasks")}
        if "project_id" not in task_cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE tasks ADD COLUMN project_id VARCHAR(40)"))

    if "teams" in tables:
        team_cols = {col["name"]: col for col in inspector.get_columns("teams")}
        dept_col = team_cols.get("department_id")
        if dept_col and not dept_col.get("nullable", True):
            with engine.begin() as conn:
                if IS_SQLITE:
                    _migrate_sqlite_teams_nullable_dept(conn)
                else:
                    conn.execute(text("ALTER TABLE teams ALTER COLUMN department_id DROP NOT NULL"))

    if "board_columns" in tables:
        bc_cols = {col["name"]: col for col in inspector.get_columns("board_columns")}
        has_org_col = "organization_id" in bc_cols
        team_col = bc_cols.get("team_id")
        needs_bc_migration = (not has_org_col) or (team_col and not team_col.get("nullable", True))
        if needs_bc_migration:
            with engine.begin() as conn:
                if IS_SQLITE:
                    _migrate_sqlite_board_columns_flexible(conn, has_org_col=has_org_col)
                else:
                    if not has_org_col:
                        conn.execute(
                            text(
                                "ALTER TABLE board_columns ADD COLUMN organization_id VARCHAR(40) "
                                "REFERENCES organizations(id) ON DELETE CASCADE"
                            )
                        )
                        conn.execute(
                            text(
                                "UPDATE board_columns bc SET organization_id = t.organization_id "
                                "FROM teams t WHERE bc.team_id = t.id AND bc.organization_id IS NULL"
                            )
                        )
                    if team_col and not team_col.get("nullable", True):
                        conn.execute(text("ALTER TABLE board_columns ALTER COLUMN team_id DROP NOT NULL"))


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    _ensure_incremental_columns()
    yield


app = FastAPI(
    title=settings.app_name,
    version="1.4.0",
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
