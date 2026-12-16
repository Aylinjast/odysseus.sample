from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from database import Base


def utc_now():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    identifier = Column(String(200), unique=True, index=True, nullable=False)  # ایمیل یا شماره موبایل
    password_hash = Column(String(255), nullable=False)

    # فیلدهای ویزارد ۳ مرحله‌ای پروفایل
    role = Column(String(120), default="مدیر پروژه (Manager)")
    department = Column(String(120), default="تیم فنی و مهندسی")
    level = Column(String(80), default="Senior / ارشد")
    capacity = Column(Integer, default=7)
    skills_json = Column(Text, default='["Python", "FastAPI"]')
    goals = Column(Text, default="")
    theme = Column(String(20), default="light")
    created_at = Column(DateTime, default=utc_now)

    organization = relationship("Organization", back_populates="owner", uselist=False, cascade="all, delete-orphan")
    projects = relationship("Project", back_populates="owner", cascade="all, delete-orphan")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")
    ai_messages = relationship("AIMessage", back_populates="user", cascade="all, delete-orphan")


class Organization(Base):
    __tablename__ = "organizations"

    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    name = Column(String(200), default="سازمان فناوری اودیسئوس")
    goal = Column(Text, default="هوشمندسازی عملیات و افزایش ۴۰ درصدی بهره‌وری تیم‌های چابک")

    owner = relationship("User", back_populates="organization")
    departments = relationship("Department", back_populates="organization", cascade="all, delete-orphan")


class Department(Base):
    __tablename__ = "departments"

    id = Column(Integer, primary_key=True, index=True)
    org_id = Column(Integer, ForeignKey("organizations.id"), nullable=False)
    name = Column(String(150), nullable=False)
    manager = Column(String(120), default="")
    members = Column(Integer, default=1)

    organization = relationship("Organization", back_populates="departments")


class Project(Base):
    __tablename__ = "projects"

    id = Column(Integer, primary_key=True, index=True)
    owner_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    title = Column(String(200), nullable=False)
    mode = Column(String(20), default="public")  # public | personal
    org_label = Column(String(100), default="شخصی")
    created_at = Column(DateTime, default=utc_now)

    owner = relationship("User", back_populates="projects")


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    title = Column(Text, nullable=False)
    is_read = Column(Boolean, default=False)
    created_at = Column(DateTime, default=utc_now)

    user = relationship("User", back_populates="notifications")


class AIMessage(Base):
    __tablename__ = "ai_messages"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    sender = Column(String(20), nullable=False)  # user | bot
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=utc_now)

    user = relationship("User", back_populates="ai_messages")