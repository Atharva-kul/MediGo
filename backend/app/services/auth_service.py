from __future__ import annotations

import json
import secrets
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import (
    cosine_similarity,
    create_access_token,
    create_enrollment_token,
    create_refresh_token,
    decode_token,
    decrypt_biometric_bytes,
    encrypt_biometric_bytes,
    generate_challenge_nonce,
    hash_password,
    hash_token,
    verify_biometric_signature,
)
from app.models.auth import (
    AuthChallenge,
    PendingRegistration,
    RefreshToken,
    UserBiometric,
)
from app.models.user import User
from app.schemas.auth import (
    BiometricVerifyRequest,
    RegisterCommitRequest,
    RegisterFaceRequest,
    RegisterInitRequest,
)
from app.services.user_service import UserAlreadyExistsError

REQUIRED_POSES = ("left", "center", "right")
CHALLENGE_TTL_SECONDS = 120


class EnrollmentError(Exception):
    """Raised when staged registration steps are invalid or out of order."""


class BiometricVerificationError(Exception):
    """Raised when fingerprint or face verification fails."""


class InvalidRefreshTokenError(Exception):
    """Raised when a refresh token is invalid, expired, or revoked."""


def _now() -> datetime:
    return datetime.now(timezone.utc)


def cleanup_expired_pending(db: Session) -> None:
    db.execute(
        delete(PendingRegistration).where(PendingRegistration.expires_at <= _now())
    )
    db.commit()


def create_challenge(
    db: Session,
    *,
    purpose: str,
    user_id: uuid.UUID | None = None,
    pending_registration_id: uuid.UUID | None = None,
    include_direction: bool = False,
) -> AuthChallenge:
    direction = secrets.choice(REQUIRED_POSES) if include_direction else None
    challenge = AuthChallenge(
        user_id=user_id,
        pending_registration_id=pending_registration_id,
        nonce=generate_challenge_nonce(),
        purpose=purpose,
        expected_direction=direction,
        expires_at=_now() + timedelta(seconds=CHALLENGE_TTL_SECONDS),
    )
    db.add(challenge)
    db.commit()
    db.refresh(challenge)
    return challenge


def issue_token_pair(
    db: Session,
    *,
    user: User,
    biometric_verified: bool,
    auth_method: str | None,
    device_id: str | None = None,
) -> tuple[str, str]:
    access_token = create_access_token(
        subject=str(user.id),
        biometric_verified=biometric_verified,
        auth_method=auth_method,
        extra_claims={"username": user.username, "email": user.email},
    )
    token_id = uuid.uuid4()
    refresh_token, refresh_exp = create_refresh_token(subject=str(user.id), token_id=str(token_id))
    db.add(
        RefreshToken(
            id=token_id,
            user_id=user.id,
            token_hash=hash_token(refresh_token),
            device_id=device_id,
            expires_at=refresh_exp,
        )
    )
    db.commit()
    return access_token, refresh_token


# ---------------------------------------------------------------------------
# Staged Registration (Step 1 -> Step 2 Face -> Step 3 Atomic Commit)
# ---------------------------------------------------------------------------


def init_registration(
    db: Session, payload: RegisterInitRequest
) -> tuple[PendingRegistration, str]:
    cleanup_expired_pending(db)
    settings = get_settings()
    email = str(payload.email).lower().strip()
    username = payload.username.strip()

    existing_user = db.execute(
        select(User).where(or_(User.email == email, User.username == username))
    ).scalar_one_or_none()
    if existing_user is not None:
        if existing_user.email == email:
            raise UserAlreadyExistsError("An account with this email already exists.")
        raise UserAlreadyExistsError("An account with this username already exists.")

    existing_pending = db.execute(
        select(PendingRegistration).where(
            or_(
                PendingRegistration.email == email,
                PendingRegistration.username == username,
            )
        )
    ).scalar_one_or_none()
    if existing_pending is not None:
        # Remove stale pending entry with same email/username only if expired (already cleaned)
        raise UserAlreadyExistsError(
            "A sign-up with this email or username is already in progress. Complete or cancel it first."
        )

    pending_id = uuid.uuid4()
    expires_at = _now() + timedelta(minutes=settings.enrollment_token_expire_minutes)
    pending = PendingRegistration(
        id=pending_id,
        username=username,
        email=email,
        password_hash=hash_password(payload.password),
        enrollment_step="details_saved",
        expires_at=expires_at,
    )
    db.add(pending)
    db.commit()
    db.refresh(pending)

    enrollment_token, _ = create_enrollment_token(str(pending.id))
    return pending, enrollment_token


def save_pending_face_data(
    db: Session, pending: PendingRegistration, payload: RegisterFaceRequest
) -> tuple[PendingRegistration, AuthChallenge]:
    settings = get_settings()
    poses = [s.pose for s in payload.samples]
    missing = [p for p in REQUIRED_POSES if p not in poses]
    if missing:
        raise EnrollmentError(
            f"Missing required face poses: {', '.join(missing)}. Capture Left, Center, and Right."
        )

    if payload.overall_liveness_score < settings.face_liveness_threshold:
        raise EnrollmentError(
            f"Face liveness score ({payload.overall_liveness_score:.2f}) is below the required "
            f"threshold ({settings.face_liveness_threshold:.2f})."
        )

    for s in payload.samples:
        if not s.embedding and not s.face_template_b64:
            raise EnrollmentError(
                f"Face sample for pose '{s.pose}' must include an embedding or template payload."
            )

    bundle = {
        "sdk_provider": payload.sdk_provider,
        "samples": [
            {
                "pose": s.pose,
                "embedding": s.embedding,
                "face_template_b64": s.face_template_b64,
                "liveness_score": s.liveness_score,
            }
            for s in payload.samples
        ],
    }
    aad = str(pending.id).encode("utf-8")
    ciphertext, nonce = encrypt_biometric_bytes(
        json.dumps(bundle, separators=(",", ":")).encode("utf-8"),
        aad=aad,
    )

    pending.encrypted_face_bundle = ciphertext
    pending.face_nonce = nonce
    pending.liveness_score = payload.overall_liveness_score
    pending.poses_completed = list(REQUIRED_POSES)
    pending.face_metadata = {
        "sdk_provider": payload.sdk_provider,
        "sample_count": len(payload.samples),
        "consent_accepted": True,
        "captured_at": _now().isoformat(),
    }
    pending.enrollment_step = "face_captured"
    db.add(pending)
    db.commit()
    db.refresh(pending)

    challenge = create_challenge(
        db,
        purpose="register",
        pending_registration_id=pending.id,
        include_direction=False,
    )
    return pending, challenge


def commit_registration(
    db: Session,
    pending: PendingRegistration,
    payload: RegisterCommitRequest,
) -> tuple[User, str, str]:
    if pending.expires_at <= _now():
        raise EnrollmentError("Sign-up session has expired. Please start again.")
    if pending.enrollment_step != "face_captured" or not pending.encrypted_face_bundle or not pending.face_nonce:
        raise EnrollmentError("Complete Left → Center → Right face enrollment before fingerprint registration.")

    challenge = db.get(AuthChallenge, payload.challenge_id)
    if (
        challenge is None
        or challenge.pending_registration_id != pending.id
        or challenge.purpose != "register"
        or challenge.used_at is not None
        or challenge.expires_at <= _now()
    ):
        raise BiometricVerificationError("Invalid, used, or expired biometric registration challenge.")

    # Verify the hardware-backed public key actually signed the server challenge nonce
    sig_ok = verify_biometric_signature(
        public_key_str=payload.public_key,
        payload=challenge.nonce,
        signature_b64=payload.signature,
    )
    if not sig_ok:
        raise BiometricVerificationError(
            "Fingerprint key signature verification failed. Please retry fingerprint enrollment."
        )

    # Atomic PostgreSQL transaction: create User + 1-to-1 UserBiometric and delete PendingRegistration
    user = User(
        id=pending.id,  # Preserve exact UUID assigned at Step 1!
        username=pending.username,
        email=pending.email,
        password_hash=pending.password_hash,
        is_active=True,
        biometric_enrolled=True,
    )
    biometric = UserBiometric(
        user_id=user.id,
        device_id=payload.device_id.strip(),
        key_alias=payload.key_alias.strip(),
        public_key=payload.public_key.strip(),
        key_algorithm=payload.key_algorithm,
        encrypted_face_bundle=pending.encrypted_face_bundle,
        face_nonce=pending.face_nonce,
        face_key_version=1,
        liveness_score=float(pending.liveness_score or 0.0),
        poses_completed=list(pending.poses_completed or REQUIRED_POSES),
    )

    challenge.used_at = _now()
    db.add(user)
    db.add(biometric)
    db.add(challenge)
    db.delete(pending)
    db.commit()
    db.refresh(user)

    access_token, refresh_token = issue_token_pair(
        db,
        user=user,
        biometric_verified=True,
        auth_method="registration",
        device_id=payload.device_id.strip(),
    )
    return user, access_token, refresh_token


def cancel_registration(db: Session, pending: PendingRegistration) -> None:
    db.delete(pending)
    db.commit()


# ---------------------------------------------------------------------------
# Post-Login Mandatory Biometric Verification (Fingerprint OR Face Live Scan)
# ---------------------------------------------------------------------------


def verify_login_biometric(
    db: Session,
    user: User,
    payload: BiometricVerifyRequest,
) -> tuple[str, str]:
    settings = get_settings()
    biometric = user.biometric
    if biometric is None:
        raise BiometricVerificationError("No biometric enrollment found for this account.")

    challenge = db.get(AuthChallenge, payload.challenge_id)
    if (
        challenge is None
        or challenge.user_id != user.id
        or challenge.used_at is not None
        or challenge.expires_at <= _now()
    ):
        raise BiometricVerificationError("Invalid, already used, or expired biometric challenge.")

    if payload.method == "fingerprint":
        if not payload.signature:
            raise BiometricVerificationError("Signature is required for fingerprint verification.")
        sig_ok = verify_biometric_signature(
            public_key_str=biometric.public_key,
            payload=challenge.nonce,
            signature_b64=payload.signature,
        )
        if not sig_ok:
            raise BiometricVerificationError(
                "Fingerprint verification failed: invalid device signature."
            )
    elif payload.method == "face":
        if payload.liveness_score is None:
            raise BiometricVerificationError(
                "Liveness score is required for face live scan verification."
            )
        if payload.liveness_score < settings.face_liveness_threshold:
            raise BiometricVerificationError(
                f"Face liveness check failed ({payload.liveness_score:.2f} < "
                f"{settings.face_liveness_threshold:.2f})."
            )
        if challenge.expected_direction and payload.detected_direction != challenge.expected_direction:
            raise BiometricVerificationError(
                f"Head direction mismatch: expected '{challenge.expected_direction}', "
                f"got '{payload.detected_direction}'."
            )

        if payload.face_embedding is not None:
            # Decrypt enrolled face bundle in memory only (AAD bound to user UUID)
            plaintext = decrypt_biometric_bytes(
                biometric.encrypted_face_bundle,
                biometric.face_nonce,
                aad=str(user.id).encode("utf-8"),
            )
            bundle = json.loads(plaintext.decode("utf-8"))
            best_score = max(
                (
                    cosine_similarity(payload.face_embedding, sample["embedding"])
                    for sample in bundle.get("samples", [])
                    if sample.get("embedding")
                ),
                default=0.0,
            )
            if best_score < settings.face_match_threshold:
                raise BiometricVerificationError(
                    f"Face identity verification failed (similarity {best_score:.2f} < "
                    f"{settings.face_match_threshold:.2f})."
                )
        elif payload.on_device_face_score is not None:
            if payload.on_device_face_score < settings.face_match_threshold:
                raise BiometricVerificationError(
                    f"On-device face comparison score ({payload.on_device_face_score:.2f}) "
                    f"is below threshold ({settings.face_match_threshold:.2f})."
                )
        else:
            raise BiometricVerificationError(
                "Provide either face_embedding or on_device_face_score for face verification."
            )
    else:
        raise BiometricVerificationError("Unsupported biometric verification method.")

    challenge.used_at = _now()
    db.add(challenge)
    db.commit()

    return issue_token_pair(
        db,
        user=user,
        biometric_verified=True,
        auth_method=payload.method,
        device_id=payload.device_id or biometric.device_id,
    )


# ---------------------------------------------------------------------------
# Refresh Token Rotation & Logout
# ---------------------------------------------------------------------------


def rotate_refresh_token(db: Session, raw_refresh_token: str) -> tuple[User, str, str]:
    try:
        payload = decode_token(raw_refresh_token, expected_type="refresh")
        token_id = uuid.UUID(str(payload["jti"]))
        user_id = uuid.UUID(str(payload["sub"]))
    except Exception:
        raise InvalidRefreshTokenError("Invalid or expired refresh token.") from None

    record = db.get(RefreshToken, token_id)
    if (
        record is None
        or record.user_id != user_id
        or record.revoked_at is not None
        or record.expires_at <= _now()
        or record.token_hash != hash_token(raw_refresh_token)
    ):
        raise InvalidRefreshTokenError("Refresh token has been revoked or expired.")

    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise InvalidRefreshTokenError("User account is no longer active.")

    record.revoked_at = _now()
    db.add(record)
    db.commit()

    access_token, new_refresh = issue_token_pair(
        db,
        user=user,
        biometric_verified=True,
        auth_method="refresh",
        device_id=record.device_id,
    )
    return user, access_token, new_refresh


def revoke_refresh_token(db: Session, raw_refresh_token: str) -> None:
    hashed = hash_token(raw_refresh_token)
    record = db.execute(
        select(RefreshToken).where(RefreshToken.token_hash == hashed)
    ).scalar_one_or_none()
    if record is not None and record.revoked_at is None:
        record.revoked_at = _now()
        db.add(record)
        db.commit()
