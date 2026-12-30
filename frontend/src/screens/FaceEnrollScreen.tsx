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
import { FacePose, faceVerifier } from '../services/faceService';
import { COLORS, FONTS, RADIUS } from '../theme';

const POSE_SEQUENCE: { pose: FacePose; instruction: string; arrow: string }[] = [
  { pose: 'left', instruction: 'TURN HEAD LEFT', arrow: '←' },
  { pose: 'center', instruction: 'LOOK STRAIGHT CENTER', arrow: '◎' },
  { pose: 'right', instruction: 'TURN HEAD RIGHT', arrow: '→' },
];

export function FaceEnrollScreen() {
  const { enrollment, submitFaceEnrollment, cancelEnrollment } = useAuth();
  const device = useCameraDevice('front');
  const { hasPermission, requestPermission } = useCameraPermission();
  const photoOutput = usePhotoOutput({ qualityPrioritization: 'balanced' });
  const cameraRef = useRef<CameraRef>(null);

  const [consent, setConsent] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [samples, setSamples] = useState<
    { pose: FacePose; face_template_b64: string; liveness_score: number }[]
  >([]);
  const [centerRefUri, setCenterRefUri] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState('Ready to capture LEFT pose');

  const currentStep = POSE_SEQUENCE[Math.min(stepIdx, POSE_SEQUENCE.length - 1)];

  const handleCapturePose = async () => {
    if (!consent) {
      setError('Please accept the biometric storage consent checkbox first.');
      return;
    }
    if (!cameraRef.current) {
      setError('Front camera is not ready yet.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const photoFile = await photoOutput.capturePhotoToFile(
        { flashMode: 'off' },
        {},
      );
      const uri = `file://${photoFile.filePath}`;
      setStatusNote(`Checking ${currentStep.pose.toUpperCase()} pose & liveness...`);

      const analysis = await faceVerifier.analyzeFrame(uri);
      if (!analysis.livenessValid || analysis.livenessScore < 0.65) {
        setError(
          `Liveness check failed (${analysis.livenessScore.toFixed(2)}). Ensure good lighting and hold still.`,
        );
        return;
      }
      if (!faceVerifier.matchesExpectedPose(analysis, currentStep.pose)) {
        setError(
          `Detected direction "${analysis.rawDirection}". Please ${currentStep.instruction.toLowerCase()}.`,
        );
        return;
      }

      const nextSamples = [
        ...samples,
        {
          pose: currentStep.pose,
          face_template_b64: uri,
          liveness_score: analysis.livenessScore,
        },
      ];
      setSamples(nextSamples);
      const nextCenter =
        currentStep.pose === 'center' ? uri : centerRefUri || uri;
      if (currentStep.pose === 'center') {
        setCenterRefUri(uri);
      }

      if (stepIdx < POSE_SEQUENCE.length - 1) {
        const upcoming = POSE_SEQUENCE[stepIdx + 1];
        setStepIdx(stepIdx + 1);
        setStatusNote(
          `${currentStep.pose.toUpperCase()} captured (${analysis.livenessScore.toFixed(
            2,
          )}) · Next: ${upcoming.instruction}`,
        );
      } else {
        const avg =
          nextSamples.reduce((acc, s) => acc + s.liveness_score, 0) /
          nextSamples.length;
        setStatusNote('Encrypting face template (AES-256-GCM)...');
        await submitFaceEnrollment({
          samples: nextSamples,
          overallLivenessScore: avg,
          centerRefUri: nextCenter,
        });
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Face capture failed. Ensure you are running an Expo Dev Client build on device.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.eyebrow}>STEP 2/3 · FACE ENROLLMENT</Text>
          <Text style={styles.title}>LEFT → CENTER → RIGHT</Text>
          <Text style={styles.sub}>
            Pending UUID:{' '}
            <Text style={styles.monoStrong}>
              {enrollment?.registrationId.slice(0, 13)}…
            </Text>{' '}
            (not committed yet)
          </Text>
        </View>

        {/* Progress dots */}
        <View style={styles.poseRow}>
          {POSE_SEQUENCE.map((item, idx) => {
            const done = idx < samples.length;
            const active = idx === stepIdx;
            return (
              <View
                key={item.pose}
                style={[
                  styles.posePill,
                  done && styles.posePillDone,
                  active && styles.posePillActive,
                ]}
              >
                <Text
                  style={[
                    styles.poseText,
                    (done || active) && { color: COLORS.inkInverse },
                  ]}
                >
                  {done ? '✓ ' : `${item.arrow} `}
                  {item.pose.toUpperCase()}
                </Text>
              </View>
            );
          })}
        </View>

        {/* Camera viewport */}
        <View style={styles.cameraFrame}>
          {!hasPermission ? (
            <View style={styles.permBox}>
              <Text style={styles.permTitle}>CAMERA ACCESS REQUIRED</Text>
              <Text style={styles.permSub}>
                Used solely for Left, Center, and Right liveness verification.
              </Text>
              <TouchableOpacity
                onPress={requestPermission}
                style={styles.permBtn}
              >
                <Text style={styles.permBtnText}>GRANT CAMERA</Text>
              </TouchableOpacity>
            </View>
          ) : !device ? (
            <View style={styles.permBox}>
              <Text style={styles.permTitle}>NO FRONT CAMERA FOUND</Text>
              <Text style={styles.permSub}>
                Test on a physical device running the Expo Dev Client build.
              </Text>
            </View>
          ) : (
            <Camera
              ref={cameraRef}
              style={StyleSheet.absoluteFill}
              device={device}
              outputs={[photoOutput]}
              isActive
            />
          )}
          <View style={styles.directionOverlay} pointerEvents="none">
            <Text style={styles.directionText}>
              {currentStep.arrow} {currentStep.instruction}
            </Text>
          </View>
        </View>

        <Text style={styles.statusText}>{statusNote}</Text>

        {/* Consent toggle */}
        <TouchableOpacity
          onPress={() => setConsent((v) => !v)}
          activeOpacity={0.8}
          style={[styles.consentRow, consent && styles.consentRowActive]}
        >
          <View style={[styles.checkbox, consent && styles.checkboxActive]}>
            {consent && <Text style={styles.check}>✓</Text>}
          </View>
          <Text style={styles.consentText}>
            I consent to storing my encrypted face verification template in
            MediGo&apos;s Supabase vault (AES-256-GCM).
          </Text>
        </TouchableOpacity>

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <View style={styles.actions}>
          <TouchableOpacity
            onPress={handleCapturePose}
            disabled={busy || !hasPermission || !device}
            activeOpacity={0.85}
            style={[
              styles.primaryBtn,
              (!hasPermission || !device) && { opacity: 0.45 },
            ]}
          >
            {busy ? (
              <ActivityIndicator color={COLORS.inkInverse} size="small" />
            ) : (
              <Text style={styles.primaryText}>
                CAPTURE {currentStep.pose.toUpperCase()} ({stepIdx + 1}/3)
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity onPress={cancelEnrollment} style={styles.cancelBtn}>
            <Text style={styles.cancelText}>CANCEL SIGN-UP</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  container: {
    flex: 1,
    padding: 20,
    gap: 12,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
  },
  header: { gap: 4 },
  eyebrow: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.red,
    letterSpacing: 1.1,
  },
  title: {
    fontSize: 21,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: 1,
  },
  sub: { fontSize: 11, color: COLORS.inkSecondary },
  monoStrong: { fontFamily: FONTS.mono, color: COLORS.ink, fontWeight: '700' },
  poseRow: { flexDirection: 'row', gap: 8 },
  posePill: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
  },
  posePillActive: {
    backgroundColor: COLORS.red,
    borderColor: COLORS.red,
  },
  posePillDone: {
    backgroundColor: COLORS.ink,
    borderColor: COLORS.ink,
  },
  poseText: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.inkMuted,
  },
  cameraFrame: {
    flex: 1,
    minHeight: 260,
    borderRadius: RADIUS.xl,
    borderWidth: 1.5,
    borderColor: COLORS.ink,
    backgroundColor: COLORS.surface,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  permBox: { padding: 20, alignItems: 'center', gap: 8 },
  permTitle: {
    fontSize: 12,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.ink,
  },
  permSub: { fontSize: 11, color: COLORS.inkMuted, textAlign: 'center' },
  permBtn: {
    marginTop: 6,
    backgroundColor: COLORS.ink,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  permBtnText: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.inkInverse,
  },
  directionOverlay: {
    position: 'absolute',
    bottom: 14,
    backgroundColor: 'rgba(13, 13, 13, 0.85)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  directionText: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.inkInverse,
    letterSpacing: 1,
  },
  statusText: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: COLORS.inkSecondary,
    textAlign: 'center',
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
  },
  consentRowActive: { borderColor: COLORS.ink },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: COLORS.inkMuted,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.bg,
  },
  checkboxActive: { backgroundColor: COLORS.ink, borderColor: COLORS.ink },
  check: { color: COLORS.inkInverse, fontSize: 12, fontWeight: '700' },
  consentText: { flex: 1, fontSize: 10.5, lineHeight: 14.5, color: COLORS.ink },
  errorBox: {
    backgroundColor: COLORS.redSoft,
    borderWidth: 1,
    borderColor: COLORS.redBorder,
    borderRadius: RADIUS.sm,
    padding: 10,
  },
  errorText: { fontSize: 10.5, fontFamily: FONTS.mono, color: COLORS.red },
  actions: { gap: 8 },
  primaryBtn: {
    backgroundColor: COLORS.ink,
    borderRadius: RADIUS.pill,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryText: {
    fontSize: 11,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.inkInverse,
    letterSpacing: 1,
  },
  cancelBtn: { alignItems: 'center', paddingVertical: 6 },
  cancelText: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.inkMuted,
    letterSpacing: 0.9,
  },
});
