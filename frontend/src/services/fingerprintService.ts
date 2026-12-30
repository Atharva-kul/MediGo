import {
  BiometricStrength,
  createKeys,
  deleteKeys,
  isSensorAvailable,
  keyExists,
  signWithOptions,
} from '@sbaiahmed1/react-native-biometrics';

export function buildUserKeyAlias(userId: string): string {
  return `medigo.user.${userId}`;
}

export async function checkFingerprintSensor(): Promise<{
  available: boolean;
  biometryType: string;
  isDeviceSecure: boolean;
  error?: string;
}> {
  try {
    const info = await isSensorAvailable({
      biometricStrength: BiometricStrength.Strong,
    });
    return {
      available: info.available,
      biometryType: info.biometryType ?? 'Unknown',
      isDeviceSecure: info.isDeviceSecure,
      error: info.error,
    };
  } catch (err) {
    return {
      available: false,
      biometryType: 'None',
      isDeviceSecure: false,
      error:
        err instanceof Error
          ? err.message
          : 'Native biometric sensor unavailable. Run inside an Expo Dev Client build.',
    };
  }
}

/**
 * Generates an EC256 keypair inside Android Keystore / iOS Secure Enclave
 * gated by strong biometrics (no PIN/pattern fallback).
 * Returns Base64-encoded X.509 SPKI DER public key for server verification.
 */
export async function enrollFingerprintKey(userId: string): Promise<{
  keyAlias: string;
  publicKey: string;
}> {
  const keyAlias = buildUserKeyAlias(userId);
  const exists = await keyExists(keyAlias).catch(() => false);
  if (exists) {
    await deleteKeys(keyAlias).catch(() => undefined);
  }
  const result = await createKeys(
    keyAlias,
    'ec256',
    BiometricStrength.Strong,
    false,
    false,
  );
  if (!result.publicKey) {
    throw new Error('Failed to generate hardware-backed EC256 keypair.');
  }
  return { keyAlias, publicKey: result.publicKey };
}

/**
 * Triggers native Android BiometricPrompt / iOS biometric sheet to sign
 * a single-use server challenge nonce using the user's private key.
 */
export async function signChallengeWithFingerprint(params: {
  userId: string;
  nonce: string;
  title?: string;
  subtitle?: string;
}): Promise<string> {
  const keyAlias = buildUserKeyAlias(params.userId);
  const result = await signWithOptions({
    keyAlias,
    data: params.nonce,
    promptTitle: params.title ?? 'MediGo Biometric Check',
    promptSubtitle: params.subtitle ?? 'Verify your identity to unlock your workspace',
    cancelButtonText: 'Cancel',
    disableDeviceFallback: true,
    biometricStrength: BiometricStrength.Strong,
  });

  if (!result.success || !result.signature) {
    throw new Error(result.error ?? 'Fingerprint verification cancelled or failed.');
  }
  return result.signature;
}
