from __future__ import annotations

import base64
import uuid

import pytest
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from pydantic import ValidationError

from app.core.config import normalize_postgres_url
from app.core.security import (
    cosine_similarity,
    create_access_token,
    create_enrollment_token,
    decode_token,
    decrypt_biometric_bytes,
    encrypt_biometric_bytes,
    hash_password,
    verify_biometric_signature,
    verify_password,
)
from app.schemas.auth import RegisterInitRequest


def test_normalize_postgres_url_handles_special_chars_and_ssl():
    raw = "postgresql://postgres.projref:pa@ss:w#rd@aws-1-eu-west-1.pooler.supabase.com:5432/postgres"
    normalized = normalize_postgres_url(raw)
    assert normalized.startswith("postgresql+psycopg://")
    assert "sslmode=require" in normalized
    assert "pa%40ss%3Aw%23rd@aws-1-eu-west-1.pooler.supabase.com:5432/postgres" in normalized


def test_argon2id_password_hash_and_verify():
    plain = "StrongPass!2026"
    hashed = hash_password(plain)
    assert hashed.startswith("$argon2id$")
    assert verify_password(plain, hashed) is True
    assert verify_password("WrongPass!2026", hashed) is False


def test_aes_256_gcm_roundtrip_with_aad():
    aad = str(uuid.uuid4()).encode("utf-8")
    payload = b'{"poses":["left","center","right"],"embedding":[0.1,0.2,0.3]}'
    ct, nonce = encrypt_biometric_bytes(payload, aad=aad)
    assert ct != payload
    assert len(nonce) == 12
    assert decrypt_biometric_bytes(ct, nonce, aad=aad) == payload
    with pytest.raises(Exception):
        decrypt_biometric_bytes(ct, nonce, aad=b"wrong-user-uuid")


def test_ec256_signature_verification():
    private_key = ec.generate_private_key(ec.SECP256R1())
    pub_der = private_key.public_key().public_bytes(
        encoding=serialization.Encoding.DER,
        format=serialization.PublicFormat.SubjectPublicKeyInfo,
    )
    pub_b64 = base64.b64encode(pub_der).decode("ascii")
    nonce = "server-challenge-nonce-123"
    sig = private_key.sign(nonce.encode("utf-8"), ec.ECDSA(hashes.SHA256()))
    sig_b64 = base64.b64encode(sig).decode("ascii")

    assert verify_biometric_signature(public_key_str=pub_b64, payload=nonce, signature_b64=sig_b64)
    assert not verify_biometric_signature(
        public_key_str=pub_b64, payload="tampered-nonce", signature_b64=sig_b64
    )


def test_cosine_similarity():
    assert cosine_similarity([1.0, 0.0, 0.0], [1.0, 0.0, 0.0]) == pytest.approx(1.0)
    assert cosine_similarity([1.0, 0.0], [0.0, 1.0]) == pytest.approx(0.0)


def test_register_init_rejects_spaces_and_accepts_any_email():
    with pytest.raises(ValidationError):
        RegisterInitRequest(username="maya patel", email="maya@outlook.com", password="Password123")
    req = RegisterInitRequest(username="maya_patel", email="maya@outlook.com", password="Password123")
    assert req.username == "maya_patel"
    assert req.email == "maya@outlook.com"


def test_jwt_access_and_enrollment_tokens():
    uid = str(uuid.uuid4())
    tok = create_access_token(uid, biometric_verified=True, auth_method="fingerprint")
    dec = decode_token(tok, expected_type="access")
    assert dec["sub"] == uid
    assert dec["biometric_verified"] is True

    enr, _ = create_enrollment_token(uid)
    assert decode_token(enr, expected_type="enrollment")["sub"] == uid
    with pytest.raises(Exception):
        decode_token(enr, expected_type="access")
