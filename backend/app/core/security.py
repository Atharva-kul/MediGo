from __future__ import annotations

import base64
import hashlib
import math
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from cryptography.hazmat.primitives.asymmetric.padding import PKCS1v15
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import get_settings

# Argon2id password hasher (OWASP recommended parameters)
_ph = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=2, hash_len=32, salt_len=16)


def hash_password(plain_password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    return _ph.hash(plain_password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against an Argon2id hash in constant time."""
    try:
        return _ph.verify(password_hash, plain_password)
    except (VerifyMismatchError, InvalidHashError, ValueError):
        return False


def needs_password_rehash(password_hash: str) -> bool:
    try:
        return _ph.check_needs_rehash(password_hash)
    except Exception:
        return False


# ---------------------------------------------------------------------------
# AES-256-GCM Encryption for Biometric Face Templates at Rest
# ---------------------------------------------------------------------------


def _get_aes_key() -> bytes:
    raw_b64 = get_settings().biometric_encryption_key.strip()
    key = base64.b64decode(raw_b64)
    if len(key) != 32:
        raise ValueError("BIOMETRIC_ENCRYPTION_KEY must decode to exactly 32 bytes (256 bits).")
    return key


def encrypt_biometric_bytes(plaintext: bytes, aad: bytes | None = None) -> tuple[bytes, bytes]:
    """Encrypt bytes with AES-256-GCM using a fresh 12-byte random nonce."""
    aesgcm = AESGCM(_get_aes_key())
    nonce = os.urandom(12)
    ciphertext = aesgcm.encrypt(nonce, plaintext, aad)
    return ciphertext, nonce


def decrypt_biometric_bytes(ciphertext: bytes, nonce: bytes, aad: bytes | None = None) -> bytes:
    """Decrypt AES-256-GCM encrypted biometric data."""
    aesgcm = AESGCM(_get_aes_key())
    return aesgcm.decrypt(nonce, ciphertext, aad)


# ---------------------------------------------------------------------------
# Face Embedding Cosine Similarity Helper
# ---------------------------------------------------------------------------


def cosine_similarity(vec_a: list[float], vec_b: list[float]) -> float:
    if not vec_a or not vec_b or len(vec_a) != len(vec_b):
        return 0.0
    dot = sum(a * b for a, b in zip(vec_a, vec_b))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return max(-1.0, min(1.0, dot / (norm_a * norm_b)))


# ---------------------------------------------------------------------------
# Public-Key Challenge Signing Verification (Android Keystore / Secure Enclave)
# ---------------------------------------------------------------------------


def _load_public_key(public_key_str: str):
    """
    Accept either PEM-encoded SPKI public key or raw base64 DER SPKI
    (as returned by @sbaiahmed1/react-native-biometrics).
    """
    cleaned = public_key_str.strip()
    if "BEGIN PUBLIC KEY" in cleaned:
        return serialization.load_pem_public_key(cleaned.encode("utf-8"))
    der_bytes = base64.b64decode(cleaned)
    return serialization.load_der_public_key(der_bytes)


def verify_biometric_signature(
    *,
    public_key_str: str,
    payload: str,
    signature_b64: str,
) -> bool:
    """
    Verify an ECDSA (P-256 / SHA-256) or RSA (PKCS1v15 / SHA-256) signature
    produced by the device's hardware-backed keystore over a server nonce.
    """
    try:
        pub_key = _load_public_key(public_key_str)
        sig_bytes = base64.b64decode(signature_b64.strip())
        msg_bytes = payload.encode("utf-8")

        if isinstance(pub_key, ec.EllipticCurvePublicKey):
            pub_key.verify(sig_bytes, msg_bytes, ec.ECDSA(hashes.SHA256()))
            return True
        if isinstance(pub_key, rsa.RSAPublicKey):
            pub_key.verify(sig_bytes, msg_bytes, PKCS1v15(), hashes.SHA256())
            return True
        return False
    except (InvalidSignature, ValueError, TypeError):
        return False


def generate_challenge_nonce() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


# ---------------------------------------------------------------------------
# JWT Tokens (Access, Refresh, and Scoped Enrollment Tokens)
# ---------------------------------------------------------------------------

TokenKind = Literal["access", "refresh", "enrollment"]


def create_access_token(
    subject: str,
    *,
    biometric_verified: bool,
    auth_method: str | None = None,
    extra_claims: dict[str, Any] | None = None,
) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=settings.access_token_expire_minutes)
    payload: dict[str, Any] = {
        "sub": subject,
        "type": "access",
        "biometric_verified": biometric_verified,
        "auth_method": auth_method,
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    if extra_claims:
        payload.update(extra_claims)
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def create_refresh_token(subject: str, token_id: str) -> tuple[str, datetime]:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expire = now + timedelta(days=settings.refresh_token_expire_days)
    payload: dict[str, Any] = {
        "sub": subject,
        "jti": token_id,
        "type": "refresh",
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    token = jwt.encode(payload, settings.jwt_refresh_secret_key, algorithm=settings.jwt_algorithm)
    return token, expire


def create_enrollment_token(registration_id: str) -> tuple[str, datetime]:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=settings.enrollment_token_expire_minutes)
    payload: dict[str, Any] = {
        "sub": registration_id,
        "type": "enrollment",
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    token = jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)
    return token, expire


def decode_token(token: str, expected_type: TokenKind = "access") -> dict[str, Any]:
    settings = get_settings()
    secret = (
        settings.jwt_refresh_secret_key if expected_type == "refresh" else settings.jwt_secret_key
    )
    payload = jwt.decode(token, secret, algorithms=[settings.jwt_algorithm])
    if payload.get("type") != expected_type:
        raise jwt.InvalidTokenError(f"Expected {expected_type} token.")
    return payload
