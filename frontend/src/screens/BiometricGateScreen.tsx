import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Camera,
  type CameraRef,
  useCameraDevice,
  useCameraPermission,
  usePhotoOutput,
} from 'react-native-vision-camera';

import { useAuth } from '../context/AuthContext';
import { faceVerifier } from '../services/faceService';
import { signChallengeWithFingerprint } from '../services/fingerprintService';
import { tokenStorage } from '../services/tokenStorage';
import { COLORS, FONTS, RADIUS } from '../theme';

type GateMode = 'choose' | 'face';

export function BiometricGateScreen() {
  const {
    loginGate,
    refreshBiometricChallenge,
    completeFingerprintLogin,
    completeFaceLogin,
    cancelBiometricGate,
  } = useAuth();

  const device = useCameraDevice('front');
  const { hasPermission, requestPermission } = useCameraPermission();
  const photoOutput = usePhotoOutput({ qualityPrioritization: 'balanced' });
  const cameraRef = useRef<CameraRef>(null);

  const [mode, setMode] = useState<GateMode>('choose');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!loginGate) return null;

  const expectedDir = loginGate.challenge.expected_direction ?? 'center';

  const handleFingerprint = async () => {
    setBusy(true);
    setError(null);
    try {
      const ch = await refreshBiometricChallenge('fingerprint');
      const signature = await signChallengeWithFingerprint({
        userId: loginGate.user.id,
        nonce: ch.nonce,
        title: `Unlock @${loginGate.user.username}`,
        subtitle: 'Confirm fingerprint to access your MediGo workspace',
      });
      await completeFingerprintLogin(signature);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Fingerprint verification failed.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleStartFace = async () => {
    setError(null);
    if (!hasPermission) {
      await requestPermission();
    }
    await refreshBiometricChallenge('face').catch(() => undefined);
    setMode('face');
  };

  const handleFaceVerify = async () => {
    if (!cameraRef.current) {
      setError('Camera is not ready yet.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const refUri = await tokenStorage.getFaceReferencePath(loginGate.user.id);
      if (!refUri) {
        throw new Error(
          'No enrolled face reference found on this device. Please verify using Fingerprint.',
        );
      }
      const photoFile = await photoOutput.capturePhotoToFile(
        { flashMode: 'off' },
        {},
      );
      const liveUri = `file://${photoFile.filePath}`;
      const analysis = await faceVerifier.analyzeFrame(liveUri);

      if (!analysis.livenessValid || analysis.livenessScore < 0.65) {
        throw new Error(
          `Liveness check failed (${analysis.livenessScore.toFixed(2)}).`,
        );
      }
      if (!faceVerifier.matchesExpectedPose(analysis, expectedDir)) {
        throw new Error(
          `Please turn your head ${expectedDir.toUpperCase()} (detected ${analysis.rawDirection}).`,
        );
      }
      const comparison = await faceVerifier.compareFaces(liveUri, refUri);
      if (!comparison.matched || comparison.score < 0.72) {
        throw new Error(
          `Face match score too low (${comparison.score.toFixed(2)}).`,
        );
      }
      await completeFaceLogin({
        onDeviceFaceScore: comparison.score,
        livenessScore: analysis.livenessScore,
        detectedDirection: expectedDir,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Face verification failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.eyebrow}>MANDATORY BIOMETRIC GATE</Text>
          <Text style={styles.title}>VERIFY @{loginGate.user.username.toUpperCase()}</Text>
          <Text style={styles.sub}>
            Password verified. Complete ONE check below — either Fingerprint OR Face
            Live Scan — to unlock your workspace.
          </Text>
        </View>

        {mode === 'choose' ? (
          <View style={styles.options}>
            <TouchableOpacity
              onPress={handleFingerprint}
              disabled={busy}
              activeOpacity={0.85}
              style={styles.optionPrimary}
            >
              {busy ? (
                <ActivityIndicator color={COLORS.inkInverse} size="small" />
              ) : (
                <>
                  <Text style={styles.optGlyphInv}>◎</Text>
                  <Text style={styles.optTitleInv}>USE FINGERPRINT</Text>
                  <Text style={styles.optSubInv}>
                    Hardware-backed EC256 Keystore signature
                  </Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleStartFace}
              disabled={busy}
              activeOpacity={0.85}
              style={styles.optionSecondary}
            >
              <Text style={styles.optGlyph}>◉</Text>
              <Text style={styles.optTitle}>USE FACE LIVE SCAN</Text>
              <Text style={styles.optSub}>
                Randomized direction check + liveness & match
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.faceBox}>
            <View style={styles.cameraFrame}>
              {hasPermission && device ? (
                <Camera
                  ref={cameraRef}
                  style={StyleSheet.absoluteFill}
                  device={device}
                  outputs={[photoOutput]}
                  isActive
                />
              ) : (
                <Text style={styles.permNote}>
                  Front camera unavailable. Use Fingerprint instead.
                </Text>
              )}
              <View style={styles.overlayBadge}>
                <Text style={styles.overlayText}>
                  CHALLENGE: LOOK {expectedDir.toUpperCase()}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              onPress={handleFaceVerify}
              disabled={busy || !hasPermission || !device}
              style={styles.primaryBtn}
            >
              {busy ? (
                <ActivityIndicator color={COLORS.inkInverse} size="small" />
              ) : (
                <Text style={styles.primaryBtnText}>SCAN & VERIFY FACE →</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setMode('choose');
                setError(null);
              }}
              style={styles.cancelBtn}
            >
              <Text style={styles.cancelText}>← SWITCH TO FINGERPRINT</Text>
            </TouchableOpacity>
          </View>
        )}

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <TouchableOpacity onPress={cancelBiometricGate} style={styles.cancelBtn}>
          <Text style={styles.cancelText}>SIGN OUT & USE ANOTHER ACCOUNT</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  container: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 20,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
  },
  header: { gap: 6, marginTop: 8 },
  eyebrow: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.red,
    letterSpacing: 1.1,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: 0.9,
  },
  sub: { fontSize: 12.5, lineHeight: 18, color: COLORS.inkSecondary },
  options: { gap: 12 },
  optionPrimary: {
    backgroundColor: COLORS.ink,
    borderRadius: RADIUS.xl,
    padding: 24,
    alignItems: 'center',
    gap: 5,
  },
  optionSecondary: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.ink,
    padding: 24,
    alignItems: 'center',
    gap: 5,
  },
  optGlyphInv: { fontSize: 28, color: COLORS.inkInverse },
  optTitleInv: {
    fontSize: 13,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.inkInverse,
    letterSpacing: 1.1,
  },
  optSubInv: { fontSize: 10.5, color: '#A1A1AA', textAlign: 'center' },
  optGlyph: { fontSize: 28, color: COLORS.ink },
  optTitle: {
    fontSize: 13,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: 1.1,
  },
  optSub: { fontSize: 10.5, color: COLORS.inkMuted, textAlign: 'center' },
  faceBox: { flex: 1, gap: 12, marginVertical: 14 },
  cameraFrame: {
    flex: 1,
    minHeight: 250,
    borderRadius: RADIUS.xl,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    backgroundColor: COLORS.surface,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  permNote: { fontSize: 11, fontFamily: FONTS.mono, color: COLORS.inkMuted },
  overlayBadge: {
    position: 'absolute',
    bottom: 14,
    backgroundColor: 'rgba(13, 13, 13, 0.85)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  overlayText: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.inkInverse,
    letterSpacing: 1,
  },
  primaryBtn: {
    backgroundColor: COLORS.ink,
    borderRadius: RADIUS.pill,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 11,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.inkInverse,
    letterSpacing: 1,
  },
  errorBox: {
    backgroundColor: COLORS.redSoft,
    borderWidth: 1,
    borderColor: COLORS.redBorder,
    borderRadius: RADIUS.sm,
    padding: 11,
  },
  errorText: { fontSize: 11, fontFamily: FONTS.mono, color: COLORS.red },
  cancelBtn: { alignItems: 'center', paddingVertical: 8 },
  cancelText: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.inkMuted,
    letterSpacing: 0.9,
  },
});
