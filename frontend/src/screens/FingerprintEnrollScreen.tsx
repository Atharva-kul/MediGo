import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { useAuth } from '../context/AuthContext';
import {
  checkFingerprintSensor,
  enrollFingerprintKey,
  signChallengeWithFingerprint,
} from '../services/fingerprintService';
import { COLORS, FONTS, RADIUS } from '../theme';

export function FingerprintEnrollScreen() {
  const { enrollment, commitFingerprintEnrollment, cancelEnrollment } = useAuth();
  const [sensorStatus, setSensorStatus] = useState<string>('Checking hardware sensor...');
  const [sensorOk, setSensorOk] = useState<boolean>(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    checkFingerprintSensor().then((info) => {
      setSensorOk(info.available);
      if (info.available) {
        setSensorStatus(`READY · ${info.biometryType.toUpperCase()} (STRONG KEYSTORE)`);
      } else {
        setSensorStatus(info.error ?? 'Biometric sensor unavailable on this device.');
      }
    });
  }, []);

  const handleEnrollAndCommit = async () => {
    if (!enrollment || !enrollment.challenge) {
      setError('Missing server challenge nonce.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { keyAlias, publicKey } = await enrollFingerprintKey(
        enrollment.registrationId,
      );
      const signature = await signChallengeWithFingerprint({
        userId: enrollment.registrationId,
        nonce: enrollment.challenge.nonce,
        title: 'Bind Fingerprint to MediGo',
        subtitle: `Confirm to commit account @${enrollment.username}`,
      });
      await commitFingerprintEnrollment({ keyAlias, publicKey, signature });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Fingerprint registration failed.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.eyebrow}>STEP 3/3 · FINAL BIOMETRIC BIND</Text>
          <Text style={styles.title}>REGISTER FINGERPRINT</Text>
          <Text style={styles.sub}>
            Generates an EC256 keypair inside Android Keystore / Secure Enclave and
            commits your account atomically.
          </Text>
        </View>

        <View style={styles.uuidCard}>
          <Text style={styles.uuidLabel}>PENDING UUID (NOT COMMITTED YET)</Text>
          <Text style={styles.uuidValue} numberOfLines={1} ellipsizeMode="middle">
            {enrollment?.registrationId}
          </Text>
          <Text style={styles.uuidMeta}>@{enrollment?.username} · {enrollment?.email}</Text>
        </View>

        <View style={styles.ringCard}>
          <View style={styles.ring}>
            <Svg width={96} height={96} viewBox="0 0 96 96" fill="none">
              <Circle
                cx={48}
                cy={48}
                r={42}
                stroke={sensorOk ? COLORS.ink : COLORS.border}
                strokeWidth={2}
                strokeDasharray="4 6"
              />
              <Path
                d="M34 52c0-9 6-16 14-16s14 7 14 16v8M40 52c0-5 3.5-9 8-9s8 4 8 9v10M48 49v16M29 46c2-11 10-18 19-18s17 7 19 18"
                stroke={sensorOk ? COLORS.ink : COLORS.inkMuted}
                strokeWidth={2.5}
                strokeLinecap="round"
              />
            </Svg>
          </View>
          <Text style={[styles.statusText, !sensorOk && { color: COLORS.red }]}>
            {sensorStatus}
          </Text>
        </View>

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        <View style={styles.actions}>
          <TouchableOpacity
            onPress={handleEnrollAndCommit}
            disabled={busy}
            activeOpacity={0.85}
            style={[styles.primaryBtn, !sensorOk && { opacity: 0.7 }]}
          >
            {busy ? (
              <ActivityIndicator color={COLORS.inkInverse} size="small" />
            ) : (
              <Text style={styles.primaryText}>
                REGISTER & COMMIT ACCOUNT →
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity onPress={cancelEnrollment} style={styles.cancelBtn}>
            <Text style={styles.cancelText}>CANCEL & DISCARD PENDING SIGN-UP</Text>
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
    letterSpacing: 1.2,
  },
  sub: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.inkSecondary,
  },
  uuidCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 4,
  },
  uuidLabel: {
    fontSize: 8.5,
    fontFamily: FONTS.mono,
    color: COLORS.red,
    fontWeight: '700',
    letterSpacing: 0.9,
  },
  uuidValue: {
    fontSize: 12,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.ink,
  },
  uuidMeta: {
    fontSize: 10.5,
    fontFamily: FONTS.mono,
    color: COLORS.inkMuted,
  },
  ringCard: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 32,
    paddingHorizontal: 18,
    gap: 14,
  },
  ring: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusText: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.ink,
    textAlign: 'center',
    letterSpacing: 0.8,
  },
  errorBox: {
    backgroundColor: COLORS.redSoft,
    borderWidth: 1,
    borderColor: COLORS.redBorder,
    borderRadius: RADIUS.sm,
    padding: 11,
  },
  errorText: { fontSize: 11, fontFamily: FONTS.mono, color: COLORS.red },
  actions: { gap: 10, marginBottom: 8 },
  primaryBtn: {
    backgroundColor: COLORS.ink,
    borderRadius: RADIUS.pill,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryText: {
    fontSize: 11,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.inkInverse,
    letterSpacing: 1,
  },
  cancelBtn: { alignItems: 'center', paddingVertical: 8 },
  cancelText: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.inkMuted,
    letterSpacing: 0.9,
  },
});
