from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator

from app.schemas.user import UserResponse, validate_no_space_username

FacePose = Literal["left", "center", "right"]
BiometricMethod = Literal["fingerprint", "face"]


# ---------------------------------------------------------------------------
# Staged Sign-Up Schemas (Step 1 -> Step 2 Face -> Step 3 Fingerprint Commit)
# ---------------------------------------------------------------------------


class RegisterInitRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=50)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)

    @field_validator("username")
    @classmethod
    def check_username(cls, value: str) -> str:
        return validate_no_space_username(value)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> EmailStr:
        return value.lower().strip()  # type: ignore[return-value]


class RegisterInitResponse(BaseModel):
    registration_id: uuid.UUID
    username: str
    email: EmailStr
    enrollment_token: str
    expires_at: datetime
    committed: bool = False
    next_step: Literal["face_enrollment"] = "face_enrollment"


class FaceSample(BaseModel):
    pose: FacePose
    embedding: Optional[list[float]] = Field(default=None, min_length=8, max_length=2048)
    face_template_b64: Optional[str] = Field(default=None, min_length=16, max_length=5_000_000)
    liveness_score: float = Field(..., ge=0.0, le=1.0)


class RegisterFaceRequest(BaseModel):
    samples: list[FaceSample] = Field(..., min_length=3, max_length=6)
    overall_liveness_score: float = Field(..., ge=0.0, le=1.0)
    sdk_provider: str = Field(default="iriscan", max_length=64)
    consent_accepted: bool = Field(...)

    @field_validator("consent_accepted")
    @classmethod
    def must_accept_consent(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Explicit user consent is required before storing face data.")
        return value


class ChallengeResponse(BaseModel):
    challenge_id: uuid.UUID
    nonce: str
    purpose: str
    expected_direction: Optional[FacePose] = None
    expires_at: datetime


class RegisterFaceResponse(BaseModel):
    registration_id: uuid.UUID
    poses_completed: list[FacePose]
    liveness_score: float
    challenge: ChallengeResponse
    committed: bool = False
    next_step: Literal["fingerprint_enrollment"] = "fingerprint_enrollment"


class RegisterCommitRequest(BaseModel):
    challenge_id: uuid.UUID
    device_id: str = Field(..., min_length=2, max_length=128)
    key_alias: str = Field(..., min_length=2, max_length=160)
    public_key: str = Field(..., min_length=32)
    key_algorithm: Literal["ec256", "rsa2048"] = "ec256"
    signature: str = Field(..., min_length=16)


# ---------------------------------------------------------------------------
# Sign-In, Biometric Gate & Token Schemas
# ---------------------------------------------------------------------------


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> EmailStr:
        return value.lower().strip()  # type: ignore[return-value]


class TokenPairResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    biometric_verified: bool
    auth_method: Optional[str] = None
    user: UserResponse


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    biometric_verified: bool = False
    requires_biometric: bool = True
    allowed_methods: list[BiometricMethod] = ["fingerprint", "face"]
    challenge: ChallengeResponse
    user: UserResponse


class BiometricChallengeRequest(BaseModel):
    purpose: Literal["login", "action"] = "login"
    method: Optional[BiometricMethod] = None


class BiometricVerifyRequest(BaseModel):
    challenge_id: uuid.UUID
    method: BiometricMethod
    device_id: Optional[str] = Field(default=None, max_length=128)
    # Used when method == "fingerprint"
    signature: Optional[str] = Field(default=None, min_length=16)
    # Used when method == "face"
    face_embedding: Optional[list[float]] = Field(default=None, min_length=8, max_length=2048)
    on_device_face_score: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    liveness_score: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    detected_direction: Optional[FacePose] = None


class RefreshTokenRequest(BaseModel):
    refresh_token: str = Field(..., min_length=16)


class LogoutRequest(BaseModel):
    refresh_token: Optional[str] = None
