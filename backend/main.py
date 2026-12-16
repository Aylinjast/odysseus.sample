import json
import secrets
from typing import List, Optional

from fastapi import Depends, FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

import models
import schemas
from database import Base, SessionLocal, engine, get_db
from security import create_access_token, get_current_user, hash_password, verify_password

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Odysseus Unified Auth & Dashboard API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def parse_skills(skills_json: str) -> List[str]:
    try:
        data = json.loads(skills_json or "[]")
        return data if isinstance(data, list) else []
    except json.JSONDecodeError:
        return []


def seed_user_defaults(db: Session, user: models.User):
    if db.query(models.Organization).filter(models.Organization.owner_id == user.id).first():
        return

    org = models.Organization(
        owner_id=user.id,
        name="سازمان فناوری اودیسئوس",
        goal="هوشمندسازی عملیات و افزایش ۴۰ درصدی بهره‌وری تیم‌های چابک",
    )
    db.add(org)
    db.flush()

    db.add_all([
        models.Department(org_id=org.id, name="تیم فنی و مهندسی", manager=user.name, members=6),
        models.Department(org_id=org.id, name="تیم طراحی محصول", manager="نیکا رحیمی", members=4),
        models.Department(org_id=org.id, name="دپارتمان هوش مصنوعی", manager="آرمان محمدی", members=3),
    ])

    db.add_all([
        models.Notification(user_id=user.id, title="هسته هوش مصنوعی Odysseus Core برای پروژه اصلی فعال شد."),
        models.Notification(user_id=user.id, title="به داشبورد اودیسئوس خوش آمدید؛ پروفایل خود را در ۳ مرحله تکمیل کنید."),
    ])

    db.add(
        models.AIMessage(
            user_id=user.id,
            sender="bot",
            content="مشکل، سؤال یا درخواست خود را مطرح کنید؛ دستیار هوشمند اودیسئوس در تمامی صفحات همراه شماست...",
        )
    )
    db.commit()


def init_default_admin():
    db = SessionLocal()
    try:
        existing = db.query(models.User).filter(models.User.identifier == "aylin@odysseus.ir").first()
        if not existing:
            admin = models.User(
                name="Aylin",
                identifier="aylin@odysseus.ir",
                password_hash=hash_password("123456"),
                role="مدیر پروژه (Manager)",
                skills_json='["Python", "FastAPI", "مدیریت محصول", "طراحی سیستم", "AI Prompting"]',
                goals="تحویل نسخه اول پلتفرم SaaS اودیسئوس و بهینه‌سازی تخصیص تسک‌ها با هوش مصنوعی",
            )
            db.add(admin)
            db.commit()
            db.refresh(admin)
            seed_user_defaults(db, admin)
    finally:
        db.close()


init_default_admin()


def build_profile_response(user: models.User) -> schemas.ProfileResponse:
    return schemas.ProfileResponse(
        id=user.id,
        name=user.name,
        identifier=user.identifier,
        role=user.role,
        department=user.department,
        level=user.level,
        capacity=user.capacity,
        skills=parse_skills(user.skills_json),
        goals=user.goals or "",
        theme=user.theme or "light",
    )


@app.get("/")
def health_check():
    return {"status": "ok", "service": "Odysseus Unified Backend"}


# ================= ۱. احراز هویت (هماهنگ با login.html) =================
@app.post("/api/auth/login")
def login(req: schemas.LoginRequest, db: Session = Depends(get_db)):
    identifier = req.identifier.strip().lower()
    user = db.query(models.User).filter(models.User.identifier == identifier).first()

    if not user or not verify_password(req.password, user.password_hash):
        raise HTTPException(status_code=401, detail="نام کاربری یا رمز عبور اشتباه است.")

    token = create_access_token({"sub": str(user.id), "identifier": user.identifier}, req.remember)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "name": user.name,
            "identifier": user.identifier,
            "role": user.role,
        },
    }


@app.post("/api/auth/register")
def register(req: schemas.RegisterRequest, db: Session = Depends(get_db)):
    full_name = req.full_name.strip()
    identifier = req.identifier.strip().lower()

    if len(full_name) < 2:
        raise HTTPException(status_code=400, detail="لطفاً نام و نام خانوادگی معتبر وارد کنید.")
    if len(identifier) < 4:
        raise HTTPException(status_code=400, detail="لطفاً ایمیل یا شماره موبایل معتبر وارد کنید.")
    if len(req.password) < 6:
        raise HTTPException(status_code=400, detail="رمز عبور باید حداقل ۶ کاراکتر باشد.")

    if db.query(models.User).filter(models.User.identifier == identifier).first():
        raise HTTPException(status_code=409, detail="این ایمیل یا شماره موبایل قبلاً ثبت شده است.")

    user = models.User(
        name=full_name,
        identifier=identifier,
        password_hash=hash_password(req.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    seed_user_defaults(db, user)

    token = create_access_token({"sub": str(user.id), "identifier": user.identifier}, False)
    return {
        "message": "حساب کاربری با موفقیت ایجاد شد.",
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user.id,
            "name": user.name,
            "identifier": user.identifier,
            "role": user.role,
        },
    }


@app.post("/api/auth/forgot-password")
def forgot_password(req: schemas.ForgotPasswordRequest, db: Session = Depends(get_db)):
    identifier = req.identifier.strip().lower()
    if not identifier:
        raise HTTPException(status_code=400, detail="لطفاً شماره موبایل یا ایمیل خود را وارد کنید.")

    user = db.query(models.User).filter(models.User.identifier == identifier).first()
    if user:
        reset_token = secrets.token_urlsafe(24)
        print(f"[ODYSSEUS RESET] لینک بازیابی برای {user.name} ({identifier}): token={reset_token}")

    return {"message": "درخواست بازیابی با موفقیت پردازش شد."}


@app.get("/api/auth/me")
def get_me(current_user: models.User = Depends(get_current_user)):
    return {
        "status": "authenticated",
        "user": {
            "id": current_user.id,
            "name": current_user.name,
            "identifier": current_user.identifier,
            "role": current_user.role,
        },
    }


# ================= ۲. پروفایل ۳ مرحله‌ای و تنظیمات تم =================
@app.get("/api/profile/me", response_model=schemas.ProfileResponse)
def get_my_profile(current_user: models.User = Depends(get_current_user)):
    return build_profile_response(current_user)


@app.put("/api/profile/me", response_model=schemas.ProfileResponse)
def update_my_profile(
    payload: schemas.ProfileUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    if payload.identifier and payload.identifier.strip().lower() != current_user.identifier:
        new_id = payload.identifier.strip().lower()
        taken = db.query(models.User).filter(models.User.identifier == new_id).first()
        if taken:
            raise HTTPException(status_code=400, detail="این ایمیل یا شناسه قبلاً ثبت شده است.")
        current_user.identifier = new_id

    if payload.name is not None:
        current_user.name = payload.name.strip() or current_user.name
    if payload.role is not None:
        current_user.role = payload.role
    if payload.department is not None:
        current_user.department = payload.department
    if payload.level is not None:
        current_user.level = payload.level
    if payload.capacity is not None:
        current_user.capacity = payload.capacity
    if payload.skills is not None:
        current_user.skills_json = json.dumps(payload.skills, ensure_ascii=False)
    if payload.goals is not None:
        current_user.goals = payload.goals

    db.commit()
    db.refresh(current_user)
    return build_profile_response(current_user)


@app.patch("/api/settings/theme")
def update_theme(
    payload: schemas.ThemeUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    current_user.theme = payload.theme
    db.commit()
    return {"theme": current_user.theme}


# ================= ۳. سازمان و دپارتمان‌ها =================
def get_or_create_org(db: Session, user: models.User) -> models.Organization:
    org = db.query(models.Organization).filter(models.Organization.owner_id == user.id).first()
    if not org:
        org = models.Organization(owner_id=user.id)
        db.add(org)
        db.commit()
        db.refresh(org)
    return org


@app.get("/api/org", response_model=schemas.OrgResponse)
def get_organization(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    org = get_or_create_org(db, current_user)
    return schemas.OrgResponse(id=org.id, name=org.name, goal=org.goal, departments=org.departments)


@app.put("/api/org", response_model=schemas.OrgResponse)
def update_organization(
    payload: schemas.OrgUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    org = get_or_create_org(db, current_user)
    org.name = payload.name.strip()
    org.goal = payload.goal.strip()
    db.commit()
    db.refresh(org)
    return schemas.OrgResponse(id=org.id, name=org.name, goal=org.goal, departments=org.departments)


@app.post("/api/org/departments", response_model=schemas.DepartmentResponse, status_code=status.HTTP_201_CREATED)
def add_department(
    payload: schemas.DepartmentCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    org = get_or_create_org(db, current_user)
    dept = models.Department(
        org_id=org.id,
        name=payload.name.strip(),
        manager=(payload.manager or current_user.name).strip(),
        members=payload.members,
    )
    db.add(dept)
    db.commit()
    db.refresh(dept)
    return dept


@app.delete("/api/org/departments/{dept_id}")
def delete_department(
    dept_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    org = get_or_create_org(db, current_user)
    dept = (
        db.query(models.Department)
        .filter(models.Department.id == dept_id, models.Department.org_id == org.id)
        .first()
    )
    if not dept:
        raise HTTPException(status_code=404, detail="دپارتمان یافت نشد.")
    db.delete(dept)
    db.commit()
    return {"deleted": dept_id}


# ================= ۴. پروژه‌های عمومی و شخصی =================
@app.get("/api/projects", response_model=List[schemas.ProjectResponse])
def list_projects(
    mode: Optional[str] = Query(default=None, pattern="^(public|personal)$"),
    q: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    query = db.query(models.Project).filter(models.Project.owner_id == current_user.id)
    if mode:
        query = query.filter(models.Project.mode == mode)
    if q:
        query = query.filter(models.Project.title.ilike(f"%{q.strip()}%"))
    return query.order_by(models.Project.created_at.desc()).all()


@app.post("/api/projects", response_model=schemas.ProjectResponse, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: schemas.ProjectCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    project = models.Project(
        owner_id=current_user.id,
        title=payload.title.strip(),
        mode=payload.mode,
        org_label=payload.org_label.strip(),
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return project


@app.delete("/api/projects/{project_id}")
def delete_project(
    project_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    project = (
        db.query(models.Project)
        .filter(models.Project.id == project_id, models.Project.owner_id == current_user.id)
        .first()
    )
    if not project:
        raise HTTPException(status_code=404, detail="پروژه یافت نشد.")
    db.delete(project)
    db.commit()
    return {"deleted": project_id}


# ================= ۵. نوتیفیکیشن‌ها =================
@app.get("/api/notifications", response_model=List[schemas.NotificationResponse])
def list_notifications(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return (
        db.query(models.Notification)
        .filter(models.Notification.user_id == current_user.id)
        .order_by(models.Notification.created_at.desc())
        .all()
    )


@app.delete("/api/notifications/{notif_id}")
def delete_notification(
    notif_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    notif = (
        db.query(models.Notification)
        .filter(models.Notification.id == notif_id, models.Notification.user_id == current_user.id)
        .first()
    )
    if not notif:
        raise HTTPException(status_code=404, detail="نوتیفیکیشن یافت نشد.")
    db.delete(notif)
    db.commit()
    return {"deleted": notif_id}


@app.delete("/api/notifications")
def clear_all_notifications(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    db.query(models.Notification).filter(models.Notification.user_id == current_user.id).delete()
    db.commit()
    return {"cleared": True}


# ================= ۶. چت هوش مصنوعی =================
@app.get("/api/ai/messages", response_model=List[schemas.ChatMessageResponse])
def list_ai_messages(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return (
        db.query(models.AIMessage)
        .filter(models.AIMessage.user_id == current_user.id)
        .order_by(models.AIMessage.created_at.asc())
        .all()
    )


@app.post("/api/ai/chat", response_model=schemas.ChatReplyResponse)
def send_ai_chat(
    payload: schemas.ChatMessageCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    user_msg = models.AIMessage(
        user_id=current_user.id,
        sender="user",
        content=payload.content.strip(),
    )
    db.add(user_msg)

    reply_text = f"پیام شما دریافت شد ({current_user.name}). درخواست «{payload.content.strip()[:60]}» در صف دستیار اودیسئوس ثبت شد."
    bot_msg = models.AIMessage(
        user_id=current_user.id,
        sender="bot",
        content=reply_text,
    )
    db.add(bot_msg)
    db.commit()
    db.refresh(user_msg)
    db.refresh(bot_msg)

    return schemas.ChatReplyResponse(user_message=user_msg, bot_message=bot_msg)