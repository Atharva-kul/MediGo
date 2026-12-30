from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import hash_password, verify_password
from app.models.user import User
from app.schemas.user import UserUpdate


class UserAlreadyExistsError(Exception):
    """Raised when attempting to use a duplicate username or email."""


def get_user_by_id(db: Session, user_id: uuid.UUID) -> User | None:
    return db.get(User, user_id)


def get_user_by_email(db: Session, email: str) -> User | None:
    stmt = select(User).where(User.email == email.lower().strip())
    return db.execute(stmt).scalar_one_or_none()


def get_user_by_username(db: Session, username: str) -> User | None:
    stmt = select(User).where(User.username == username.strip())
    return db.execute(stmt).scalar_one_or_none()


def list_users(db: Session, skip: int = 0, limit: int = 50) -> list[User]:
    stmt = select(User).order_by(User.created_at.desc()).offset(skip).limit(limit)
    return list(db.execute(stmt).scalars().all())


def authenticate_user(db: Session, email: str, password: str) -> User | None:
    user = get_user_by_email(db, email)
    if user is None or not user.is_active:
        return None
    if not verify_password(password, user.password_hash):
        return None
    return user


def update_user(db: Session, user: User, payload: UserUpdate) -> User:
    if payload.username is not None and payload.username != user.username:
        taken = get_user_by_username(db, payload.username)
        if taken is not None and taken.id != user.id:
            raise UserAlreadyExistsError("A user with this username already exists.")
        user.username = payload.username

    if payload.email is not None and str(payload.email) != user.email:
        taken = get_user_by_email(db, str(payload.email))
        if taken is not None and taken.id != user.id:
            raise UserAlreadyExistsError("A user with this email already exists.")
        user.email = str(payload.email).lower().strip()

    if payload.password is not None:
        user.password_hash = hash_password(payload.password)

    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def delete_user(db: Session, user: User) -> None:
    db.delete(user)
    db.commit()
