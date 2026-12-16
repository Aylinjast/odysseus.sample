from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


class LoginRequest(BaseModel):
    identifier: str
    password: str
    remember: bool = False


class RegisterRequest(BaseModel):
    full_name: str
    identifier: str
    password: str


class ForgotPasswordRequest(BaseModel):
    identifier: str


class ProfileResponse(BaseModel):
    id: int
    name: str
    identifier: str
    role: str
    department: str
    level: str
    capacity: int
    skills: List[str]
    goals: str
    theme: str


class ProfileUpdate(BaseModel):
    name: Optional[str] = None
    identifier: Optional[str] = None
    role: Optional[str] = None
    department: Optional[str] = None
    level: Optional[str] = None
    capacity: Optional[int] = Field(default=None, ge=1, le=16)
    skills: Optional[List[str]] = None
    goals: Optional[str] = None


class ThemeUpdate(BaseModel):
    theme: Literal["light", "dark"]


class DepartmentCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=150)
    manager: Optional[str] = ""
    members: int = Field(default=1, ge=1)


class DepartmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    manager: str
    members: int


class OrgUpdate(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    goal: str = ""


class OrgResponse(BaseModel):
    id: int
    name: str
    goal: str
    departments: List[DepartmentResponse]


class ProjectCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    mode: Literal["public", "personal"] = "public"
    org_label: str = "شخصی"


class ProjectResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    mode: str
    org_label: str
    created_at: datetime


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    is_read: bool
    created_at: datetime


class ChatMessageCreate(BaseModel):
    content: str = Field(..., min_length=1, max_length=2000)


class ChatMessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    sender: str
    content: str
    created_at: datetime


class ChatReplyResponse(BaseModel):
    user_message: ChatMessageResponse
    bot_message: ChatMessageResponse