-- MediGo Supabase PostgreSQL Schema (v2: Staged UUID Signup + 1-to-1 Biometrics)
-- Note: `users` holds core identity & Argon2id credentials.
-- `user_biometrics` links 1-to-1 via UNIQUE FK `user_id` -> `users(id)`.

CREATE TABLE IF NOT EXISTS public.users (
    id UUID PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    biometric_enrolled BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_biometrics (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
    device_id VARCHAR(128) NOT NULL,
    key_alias VARCHAR(160) NOT NULL,
    public_key TEXT NOT NULL,
    key_algorithm VARCHAR(20) NOT NULL DEFAULT 'ec256',
    encrypted_face_bundle BYTEA NOT NULL,
    face_nonce BYTEA NOT NULL,
    face_key_version INTEGER NOT NULL DEFAULT 1,
    liveness_score DOUBLE PRECISION NOT NULL,
    poses_completed JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pending_registrations (
    id UUID PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    enrollment_step VARCHAR(32) NOT NULL DEFAULT 'details_saved',
    encrypted_face_bundle BYTEA,
    face_nonce BYTEA,
    liveness_score DOUBLE PRECISION,
    poses_completed JSONB,
    face_metadata JSONB,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.auth_challenges (
    id UUID PRIMARY KEY,
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    pending_registration_id UUID REFERENCES public.pending_registrations(id) ON DELETE CASCADE,
    nonce VARCHAR(128) NOT NULL UNIQUE,
    purpose VARCHAR(24) NOT NULL,
    expected_direction VARCHAR(16),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.refresh_tokens (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    device_id VARCHAR(128),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ
);
