import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  authApi,
  AuthUser,
  ChallengePayload,
  RegisterInitResponse,
} from '../services/authApi';
import { FacePose } from '../services/faceService';
import { tokenStorage } from '../services/tokenStorage';

export type AuthStage =
  | 'booting'
  | 'unauthenticated'
  | 'enrolling_face'
  | 'enrolling_fingerprint'
  | 'biometric_gate'
  | 'authenticated';

interface EnrollmentState {
  registrationId: string;
  username: string;
  email: string;
  enrollmentToken: string;
  expiresAt: string;
  challenge: ChallengePayload | null;
}

interface LoginGateState {
  preBiometricToken: string;
  user: AuthUser;
  challenge: ChallengePayload;
}

interface AuthContextValue {
  stage: AuthStage;
  user: AuthUser | null;
  accessToken: string | null;
  authMethod: string | null;
  enrollment: EnrollmentState | null;
  loginGate: LoginGateState | null;
  startSignUp: (params: {
    username: string;
    email: string;
    password: string;
  }) => Promise<RegisterInitResponse>;
  submitFaceEnrollment: (params: {
    samples: {
      pose: FacePose;
      face_template_b64: string;
      liveness_score: number;
    }[];
    overallLivenessScore: number;
    centerRefUri: string;
  }) => Promise<void>;
  commitFingerprintEnrollment: (params: {
    keyAlias: string;
    publicKey: string;
    signature: string;
  }) => Promise<void>;
  cancelEnrollment: () => Promise<void>;
  signInWithPassword: (params: { email: string; password: string }) => Promise<void>;
  refreshBiometricChallenge: (method: 'fingerprint' | 'face') => Promise<ChallengePayload>;
  completeFingerprintLogin: (signature: string) => Promise<void>;
  completeFaceLogin: (params: {
    onDeviceFaceScore: number;
    livenessScore: number;
    detectedDirection: FacePose;
  }) => Promise<void>;
  cancelBiometricGate: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [stage, setStage] = useState<AuthStage>('booting');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [authMethod, setAuthMethod] = useState<string | null>(null);
  const [enrollment, setEnrollment] = useState<EnrollmentState | null>(null);
  const [loginGate, setLoginGate] = useState<LoginGateState | null>(null);

  // Restore verified session from hardware-backed SecureStore on launch
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const storedAccess = await tokenStorage.getAccessToken();
        const storedRefresh = await tokenStorage.getRefreshToken();
        if (!storedAccess && !storedRefresh) {
          if (active) setStage('unauthenticated');
          return;
        }
        if (storedAccess) {
          try {
            const me = await authApi.me(storedAccess);
            if (active) {
              setUser(me);
              setAccessToken(storedAccess);
              setAuthMethod('session');
              setStage('authenticated');
            }
            return;
          } catch {
            // Try refresh token rotation below
          }
        }
        if (storedRefresh) {
          const refreshed = await authApi.refresh(storedRefresh);
          await tokenStorage.saveSession({
            accessToken: refreshed.access_token,
            refreshToken: refreshed.refresh_token,
            userId: refreshed.user.id,
          });
          if (active) {
            setUser(refreshed.user);
            setAccessToken(refreshed.access_token);
            setAuthMethod('refresh');
            setStage('authenticated');
          }
          return;
        }
        await tokenStorage.clearSession();
        if (active) setStage('unauthenticated');
      } catch {
        await tokenStorage.clearSession().catch(() => undefined);
        if (active) setStage('unauthenticated');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const startSignUp = useCallback(
    async (params: { username: string; email: string; password: string }) => {
      const res = await authApi.registerInit(params);
      setEnrollment({
        registrationId: res.registration_id,
        username: res.username,
        email: res.email,
        enrollmentToken: res.enrollment_token,
        expiresAt: res.expires_at,
        challenge: null,
      });
      setStage('enrolling_face');
      return res;
    },
    [],
  );

  const submitFaceEnrollment = useCallback(
    async (params: {
      samples: {
        pose: FacePose;
        face_template_b64: string;
        liveness_score: number;
      }[];
      overallLivenessScore: number;
      centerRefUri: string;
    }) => {
      if (!enrollment) throw new Error('No active sign-up session.');
      const res = await authApi.registerFace(enrollment.enrollmentToken, {
        samples: params.samples,
        overall_liveness_score: params.overallLivenessScore,
        sdk_provider: 'iriscan',
        consent_accepted: true,
      });
      await tokenStorage.saveFaceReferencePath(
        enrollment.registrationId,
        params.centerRefUri,
      );
      setEnrollment((prev) =>
        prev ? { ...prev, challenge: res.challenge } : null,
      );
      setStage('enrolling_fingerprint');
    },
    [enrollment],
  );

  const commitFingerprintEnrollment = useCallback(
    async (params: { keyAlias: string; publicKey: string; signature: string }) => {
      if (!enrollment || !enrollment.challenge) {
        throw new Error('Enrollment challenge missing. Please restart sign-up.');
      }
      const deviceId = await tokenStorage.getOrCreateDeviceId();
      const pair = await authApi.registerCommit(enrollment.enrollmentToken, {
        challenge_id: enrollment.challenge.challenge_id,
        device_id: deviceId,
        key_alias: params.keyAlias,
        public_key: params.publicKey,
        key_algorithm: 'ec256',
        signature: params.signature,
      });
      await tokenStorage.saveSession({
        accessToken: pair.access_token,
        refreshToken: pair.refresh_token,
        userId: pair.user.id,
      });
      setEnrollment(null);
      setUser(pair.user);
      setAccessToken(pair.access_token);
      setAuthMethod(pair.auth_method ?? 'registration');
      setStage('authenticated');
    },
    [enrollment],
  );

  const cancelEnrollment = useCallback(async () => {
    if (enrollment) {
      await authApi.registerCancel(enrollment.enrollmentToken).catch(() => undefined);
    }
    setEnrollment(null);
    setStage('unauthenticated');
  }, [enrollment]);

  const signInWithPassword = useCallback(
    async (params: { email: string; password: string }) => {
      const res = await authApi.login(params);
      setLoginGate({
        preBiometricToken: res.access_token,
        user: res.user,
        challenge: res.challenge,
      });
      setStage('biometric_gate');
    },
    [],
  );

  const refreshBiometricChallenge = useCallback(
    async (method: 'fingerprint' | 'face') => {
      if (!loginGate) throw new Error('No pending biometric login session.');
      const ch = await authApi.issueBiometricChallenge(
        loginGate.preBiometricToken,
        'login',
        method,
      );
      setLoginGate((prev) => (prev ? { ...prev, challenge: ch } : null));
      return ch;
    },
    [loginGate],
  );

  const completeFingerprintLogin = useCallback(
    async (signature: string) => {
      if (!loginGate) throw new Error('No pending biometric login session.');
      const deviceId = await tokenStorage.getOrCreateDeviceId();
      const pair = await authApi.verifyBiometric(loginGate.preBiometricToken, {
        challenge_id: loginGate.challenge.challenge_id,
        method: 'fingerprint',
        device_id: deviceId,
        signature,
      });
      await tokenStorage.saveSession({
        accessToken: pair.access_token,
        refreshToken: pair.refresh_token,
        userId: pair.user.id,
      });
      setLoginGate(null);
      setUser(pair.user);
      setAccessToken(pair.access_token);
      setAuthMethod('fingerprint');
      setStage('authenticated');
    },
    [loginGate],
  );

  const completeFaceLogin = useCallback(
    async (params: {
      onDeviceFaceScore: number;
      livenessScore: number;
      detectedDirection: FacePose;
    }) => {
      if (!loginGate) throw new Error('No pending biometric login session.');
      const deviceId = await tokenStorage.getOrCreateDeviceId();
      const pair = await authApi.verifyBiometric(loginGate.preBiometricToken, {
        challenge_id: loginGate.challenge.challenge_id,
        method: 'face',
        device_id: deviceId,
        on_device_face_score: params.onDeviceFaceScore,
        liveness_score: params.livenessScore,
        detected_direction: params.detectedDirection,
      });
      await tokenStorage.saveSession({
        accessToken: pair.access_token,
        refreshToken: pair.refresh_token,
        userId: pair.user.id,
      });
      setLoginGate(null);
      setUser(pair.user);
      setAccessToken(pair.access_token);
      setAuthMethod('face');
      setStage('authenticated');
    },
    [loginGate],
  );

  const cancelBiometricGate = useCallback(() => {
    setLoginGate(null);
    setStage('unauthenticated');
  }, []);

  const signOut = useCallback(async () => {
    const refresh = await tokenStorage.getRefreshToken().catch(() => null);
    await authApi.logout(refresh).catch(() => undefined);
    await tokenStorage.clearSession().catch(() => undefined);
    setUser(null);
    setAccessToken(null);
    setAuthMethod(null);
    setEnrollment(null);
    setLoginGate(null);
    setStage('unauthenticated');
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      stage,
      user,
      accessToken,
      authMethod,
      enrollment,
      loginGate,
      startSignUp,
      submitFaceEnrollment,
      commitFingerprintEnrollment,
      cancelEnrollment,
      signInWithPassword,
      refreshBiometricChallenge,
      completeFingerprintLogin,
      completeFaceLogin,
      cancelBiometricGate,
      signOut,
    }),
    [
      stage,
      user,
      accessToken,
      authMethod,
      enrollment,
      loginGate,
      startSignUp,
      submitFaceEnrollment,
      commitFingerprintEnrollment,
      cancelEnrollment,
      signInWithPassword,
      refreshBiometricChallenge,
      completeFingerprintLogin,
      completeFaceLogin,
      cancelBiometricGate,
      signOut,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
