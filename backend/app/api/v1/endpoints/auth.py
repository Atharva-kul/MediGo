from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.api.deps import (
    get_current_user,
    get_current_user_pre_biometric,
    get_pending_registration,
)
from app.core.limiter import limiter
from app.core.security import create_access_token
from app.db.session import get_db
from app.models.auth import PendingRegistration
from app.models.user import User
from app.schemas.auth import (
    BiometricChallengeRequest,
    BiometricVerifyRequest,
    ChallengeResponse,
    LoginRequest,
    LoginResponse,
    LogoutRequest,
    RefreshTokenRequest,
    RegisterCommitRequest,
    RegisterFaceRequest,
    RegisterFaceResponse,
    RegisterInitRequest,
    RegisterInitResponse,
    TokenPairResponse,
)
from app.schemas.user import UserResponse
from app.services.auth_service import (
    BiometricVerificationError,
    EnrollmentError,
    InvalidRefreshTokenError,
    cancel_registration,
    commit_registration,
    create_challenge,
    init_registration,
    revoke_refresh_token,
    rotate_refresh_token,
    save_pending_face_data,
    verify_login_biometric,
)
from app.services.user_service import UserAlreadyExistsError, authenticate_user

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _to_challenge_response(ch) -> ChallengeResponse:
    return ChallengeResponse(
        challenge_id=ch.id,
        nonce=ch.nonce,
        purpose=ch.purpose,
        expected_direction=ch.expected_direction,
        expires_at=ch.expires_at,
    )


# ---------------------------------------------------------------------------
# Staged Sign-Up (Step 1: Details -> Step 2: Face -> Step 3: Fingerprint Commit)
# ---------------------------------------------------------------------------


@router.post(
    "/register/init",
    response_model=RegisterInitResponse,
    status_code=status.HTTP_201_CREATED,
)
@limiter.limit("10/minute")
def register_init(
    request: Request,
    payload: RegisterInitRequest,
    db: Session = Depends(get_db),
) -> RegisterInitResponse:
    """Assign a UUID and stage signup details WITHOUT committing to `users` yet."""
    try:
        pending, enrollment_token = init_registration(db, payload)
    except UserAlreadyExistsError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from None

    return RegisterInitResponse(
        registration_id=pending.id,
        username=pending.username,
        email=pending.email,
        enrollment_token=enrollment_token,
        expires_at=pending.expires_at,
        committed=False,
    )


@router.post("/register/face", response_model=RegisterFaceResponse)
def register_face(
    payload: RegisterFaceRequest,
    pending: PendingRegistration = Depends(get_pending_registration),
    db: Session = Depends(get_db),
) -> RegisterFaceResponse:
    """Store AES-256-GCM encrypted Left/Center/Right face template on pending signup."""
    try:
        updated, challenge = save_pending_face_data(db, pending, payload)
    except EnrollmentError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from None

    return RegisterFaceResponse(
        registration_id=updated.id,
        poses_completed=list(updated.poses_completed or ["left", "center", "right"]),  # type: ignore[arg-type]
        liveness_score=float(updated.liveness_score or 0.0),
        challenge=_to_challenge_response(challenge),
        committed=False,
    )


@router.post(
    "/register/commit",
    response_model=TokenPairResponse,
    status_code=status.HTTP_201_CREATED,
)
def register_commit(
    payload: RegisterCommitRequest,
    pending: PendingRegistration = Depends(get_pending_registration),
    db: Session = Depends(get_db),
) -> TokenPairResponse:
    """Verify fingerprint key signature and atomically commit `users` + `user_biometrics`."""
    try:
        user, access_token, refresh_token = commit_registration(db, pending, payload)
    except EnrollmentError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from None
    except BiometricVerificationError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
        ) from None

    return TokenPairResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        biometric_verified=True,
        auth_method="registration",
        user=UserResponse.model_validate(user),
    )


@router.post("/register/cancel", status_code=status.HTTP_204_NO_CONTENT)
def register_cancel(
    pending: PendingRegistration = Depends(get_pending_registration),
    db: Session = Depends(get_db),
) -> Response:
    cancel_registration(db, pending)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Sign-In + Mandatory Biometric Gate (Fingerprint OR Face Live Scan)
# ---------------------------------------------------------------------------


@router.post("/login", response_model=LoginResponse)
@limiter.limit("12/minute")
def login(
    request: Request,
    payload: LoginRequest,
    db: Session = Depends(get_db),
) -> LoginResponse:
    user = authenticate_user(db, str(payload.email), payload.password)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    pre_token = create_access_token(
        subject=str(user.id),
        biometric_verified=False,
        auth_method="password",
        extra_claims={"username": user.username, "email": user.email},
    )
    challenge = create_challenge(
        db,
        purpose="login",
        user_id=user.id,
        include_direction=True,
    )
    return LoginResponse(
        access_token=pre_token,
        biometric_verified=False,
        requires_biometric=True,
        allowed_methods=["fingerprint", "face"],
        challenge=_to_challenge_response(challenge),
        user=UserResponse.model_validate(user),
    )


@router.post("/biometric/challenge", response_model=ChallengeResponse)
def issue_biometric_challenge(
    payload: BiometricChallengeRequest,
    current_user: User = Depends(get_current_user_pre_biometric),
    db: Session = Depends(get_db),
) -> ChallengeResponse:
    challenge = create_challenge(
        db,
        purpose=payload.purpose,
        user_id=current_user.id,
        include_direction=(payload.method != "fingerprint"),
    )
    return _to_challenge_response(challenge)


@router.post("/biometric/verify", response_model=TokenPairResponse)
@limiter.limit("15/minute")
def biometric_verify(
    request: Request,
    payload: BiometricVerifyRequest,
    current_user: User = Depends(get_current_user_pre_biometric),
    db: Session = Depends(get_db),
) -> TokenPairResponse:
    """Complete mandatory post-login biometric gate via EITHER fingerprint OR face live scan."""
    try:
        access_token, refresh_token = verify_login_biometric(db, current_user, payload)
    except BiometricVerificationError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
        ) from None

    return TokenPairResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        biometric_verified=True,
        auth_method=payload.method,
        user=UserResponse.model_validate(current_user),
    )


@router.post("/refresh", response_model=TokenPairResponse)
def refresh(
    payload: RefreshTokenRequest,
    db: Session = Depends(get_db),
) -> TokenPairResponse:
    try:
        user, access_token, new_refresh = rotate_refresh_token(db, payload.refresh_token)
    except InvalidRefreshTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
        ) from None

    return TokenPairResponse(
        access_token=access_token,
        refresh_token=new_refresh,
        biometric_verified=True,
        auth_method="refresh",
        user=UserResponse.model_validate(user),
    )


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    payload: LogoutRequest,
    db: Session = Depends(get_db),
) -> Response:
    if payload.refresh_token:
        revoke_refresh_token(db, payload.refresh_token)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me", response_model=UserResponse)
def read_me(current_user: User = Depends(get_current_user)) -> User:
    return current_user
