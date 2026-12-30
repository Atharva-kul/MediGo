import { API_V1_URL } from '../config/env';
import { FacePose } from './faceService';

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  is_active: boolean;
  biometric_enrolled: boolean;
  created_at: string;
  updated_at: string;
}

export interface ChallengePayload {
  challenge_id: string;
  nonce: string;
  purpose: string;
  expected_direction: FacePose | null;
  expires_at: string;
}

export interface RegisterInitResponse {
  registration_id: string;
  username: string;
  email: string;
  enrollment_token: string;
  expires_at: string;
  committed: boolean;
  next_step: 'face_enrollment';
}

export interface RegisterFaceResponse {
  registration_id: string;
  poses_completed: FacePose[];
  liveness_score: number;
  challenge: ChallengePayload;
  committed: boolean;
  next_step: 'fingerprint_enrollment';
}

export interface TokenPairResponse {
  access_token: string;
  refresh_token: string;
  token_type: 'bearer';
  biometric_verified: boolean;
  auth_method: string | null;
  user: AuthUser;
}

export interface LoginResponse {
  access_token: string;
  token_type: 'bearer';
  biometric_verified: false;
  requires_biometric: true;
  allowed_methods: ('fingerprint' | 'face')[];
  challenge: ChallengePayload;
  user: AuthUser;
}

class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  bearerToken?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
  }

  const res = await fetch(`${API_V1_URL}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 204) {
    return undefined as unknown as T;
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }

  if (!res.ok) {
    const detail =
      body && typeof body === 'object' && 'detail' in body
        ? String((body as { detail: unknown }).detail)
        : `Request failed (${res.status})`;
    throw new ApiError(res.status, detail);
  }

  return body as T;
}

export const authApi = {
  registerInit(payload: { username: string; email: string; password: string }) {
    return request<RegisterInitResponse>('/auth/register/init', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  registerFace(
    enrollmentToken: string,
    payload: {
      samples: {
        pose: FacePose;
        face_template_b64?: string;
        embedding?: number[];
        liveness_score: number;
      }[];
      overall_liveness_score: number;
      sdk_provider: string;
      consent_accepted: boolean;
    },
  ) {
    return request<RegisterFaceResponse>(
      '/auth/register/face',
      { method: 'POST', body: JSON.stringify(payload) },
      enrollmentToken,
    );
  },

  registerCommit(
    enrollmentToken: string,
    payload: {
      challenge_id: string;
      device_id: string;
      key_alias: string;
      public_key: string;
      key_algorithm: 'ec256' | 'rsa2048';
      signature: string;
    },
  ) {
    return request<TokenPairResponse>(
      '/auth/register/commit',
      { method: 'POST', body: JSON.stringify(payload) },
      enrollmentToken,
    );
  },

  registerCancel(enrollmentToken: string) {
    return request<void>('/auth/register/cancel', { method: 'POST' }, enrollmentToken);
  },

  login(payload: { email: string; password: string }) {
    return request<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  issueBiometricChallenge(
    preBiometricToken: string,
    purpose: 'login' | 'action',
    method?: 'fingerprint' | 'face',
  ) {
    return request<ChallengePayload>(
      '/auth/biometric/challenge',
      {
        method: 'POST',
        body: JSON.stringify({ purpose, method }),
      },
      preBiometricToken,
    );
  },

  verifyBiometric(
    preBiometricToken: string,
    payload: {
      challenge_id: string;
      method: 'fingerprint' | 'face';
      device_id?: string;
      signature?: string;
      on_device_face_score?: number;
      liveness_score?: number;
      detected_direction?: FacePose;
    },
  ) {
    return request<TokenPairResponse>(
      '/auth/biometric/verify',
      { method: 'POST', body: JSON.stringify(payload) },
      preBiometricToken,
    );
  },

  refresh(refreshToken: string) {
    return request<TokenPairResponse>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
  },

  logout(refreshToken: string | null) {
    return request<void>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
  },

  me(accessToken: string) {
    return request<AuthUser>('/auth/me', { method: 'GET' }, accessToken);
  },
};

export { ApiError };
