from __future__ import annotations

import re
import uuid
from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

USERNAME_PATTERN = re.compile(r"^[A-Za-z0-9_.-]+$")


def validate_no_space_username(value: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("Username is required.")
    if any(ch.isspace() for ch in value):
        raise ValueError("Username must not contain spaces.")
    if not USERNAME_PATTERN.match(cleaned):
        raise ValueError("Username may only contain letters, numbers, '_', '.', or '-'.")
    return cleaned


class UserUpdate(BaseModel):
    username: Optional[str] = Field(default=None, min_length=3, max_length=50)
    email: Optional[EmailStr] = None
    password: Optional[str] = Field(default=None, min_length=8, max_length=128)

    @field_validator("username")
    @classmethod
    def check_username(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        return validate_no_space_username(value)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: Optional[EmailStr]) -> Optional[EmailStr]:
        if value is None:
            return None
        return value.lower().strip()  # type: ignore[return-value]


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    username: str
    email: EmailStr
    is_active: bool
    biometric_enrolled: bool
    created_at: datetime
    updated_at: datetime
