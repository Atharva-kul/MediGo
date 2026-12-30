from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import (
    DateTime,
    Float,
    ForeignKey,
    Integer,
    LargeBinary,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.user import User


class UserBiometric(TimestampMixin, Base):
    """
    Strict 1-to-1 biometric vault linked to `users.id` (UNIQUE FK).

    Stores:
    - Hardware-backed device public key (EC256/RSA2048 from @sbaiahmed1/react-native-biometrics)
    - AES-256-GCM encrypted face template bundle (Left / Center / Right) + random 12-byte nonce
    - Liveness & pose enrollment metadata
    """

    __tablename__ = "user_biometrics"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    device_id: Mapped[str] = mapped_column(String(128), nullable=False)
    key_alias: Mapped[str] = mapped_column(String(160), nullable=False)
    public_key: Mapped[str] = mapped_column(Text, nullable=False)
    key_algorithm: Mapped[str] = mapped_column(String(20), nullable=False, default="ec256")

    encrypted_face_bundle: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    face_nonce: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    face_key_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    liveness_score: Mapped[float] = mapped_column(Float, nullable=False)
    poses_completed: Mapped[list[str]] = mapped_column(JSONB, nullable=False)

    user: Mapped[User] = relationship("User", back_populates="biometric")


class PendingRegistration(TimestampMixin, Base):
    """
    Temporary uncommitted sign-up record.

    Created at Step 1 (name, email, password -> UUID assigned) and ONLY moved
    into `users` + `user_biometrics` atomically at Step 3 once both face
    enrollment and fingerprint key binding succeed.
    """

    __tablename__ = "pending_registrations"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        index=True,
    )
    username: Mapped[str] = mapped_column(String(50), unique=True, nullable=False, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    enrollment_step: Mapped[str] = mapped_column(
        String(32), nullable=False, default="details_saved"
    )

    encrypted_face_bundle: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    face_nonce: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    liveness_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    poses_completed: Mapped[list[str] | None] = mapped_column(JSONB, nullable=True)
    face_metadata: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)

    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )


class AuthChallenge(Base):
    """Single-use anti-replay cryptographic nonce for biometric verification."""

    __tablename__ = "auth_challenges"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        index=True,
    )
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    pending_registration_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("pending_registrations.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    nonce: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    purpose: Mapped[str] = mapped_column(String(24), nullable=False)
    expected_direction: Mapped[str | None] = mapped_column(String(16), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class RefreshToken(Base):
    """SHA-256 hashed refresh token supporting rotation and revocation."""

    __tablename__ = "refresh_tokens"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    device_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    user: Mapped[User] = relationship("User", back_populates="refresh_tokens")
