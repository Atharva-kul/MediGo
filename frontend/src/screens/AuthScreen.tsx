import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { useAuth } from '../context/AuthContext';
import { COLORS, FONTS, RADIUS } from '../theme';

type Mode = 'login' | 'signup';

const USERNAME_REGEX = /^[A-Za-z0-9_.-]+$/;

export function AuthScreen({ dotFontLoaded }: { dotFontLoaded: boolean }) {
  const { startSignUp, signInWithPassword } = useAuth();
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const hasSpace = /\s/.test(username);

  const handleSubmit = async () => {
    setError(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    if (mode === 'signup') {
      if (username.length < 3) {
        setError('Name must be at least 3 characters.');
        return;
      }
      if (hasSpace || !USERNAME_REGEX.test(username)) {
        setError("Name cannot contain spaces (use letters, numbers, '_', '.', '-').");
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === 'signup') {
        await startSignUp({ username, email: cleanEmail, password });
      } else {
        await signInWithPassword({ email: cleanEmail, password });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
        >
          {/* Minimal Nothing brand hero */}
          <View style={styles.hero}>
            <View style={styles.glyphBadge}>
              <Svg width={26} height={26} viewBox="0 0 24 24">
                <Circle cx={5} cy={5} r={2} fill={COLORS.ink} />
                <Circle cx={12} cy={5} r={2} fill={COLORS.ink} />
                <Circle cx={19} cy={5} r={2} fill={COLORS.red} />
                <Circle cx={5} cy={12} r={2} fill={COLORS.ink} />
                <Circle cx={12} cy={12} r={2} fill={COLORS.inkMuted} />
                <Circle cx={19} cy={12} r={2} fill={COLORS.ink} />
                <Circle cx={5} cy={19} r={2} fill={COLORS.ink} />
                <Circle cx={12} cy={19} r={2} fill={COLORS.ink} />
                <Circle cx={19} cy={19} r={2} fill={COLORS.ink} />
              </Svg>
            </View>
            <Text
              style={[
                styles.brand,
                dotFontLoaded && { fontFamily: FONTS.dot, fontSize: 30, letterSpacing: 2 },
              ]}
            >
              MEDIGO
            </Text>
            <Text style={styles.tagline}>
              ZERO-TRUST BIOMETRIC IDENTITY · USER-ISOLATED ACCESS
            </Text>
          </View>

          {/* Mode Toggle */}
          <View style={styles.toggle}>
            {(['login', 'signup'] as Mode[]).map((m) => {
              const active = mode === m;
              return (
                <TouchableOpacity
                  key={m}
                  onPress={() => {
                    setMode(m);
                    setError(null);
                  }}
                  style={[styles.toggleBtn, active && styles.toggleBtnActive]}
                >
                  <Text
                    style={[styles.toggleText, active && styles.toggleTextActive]}
                  >
                    {m === 'login' ? 'SIGN IN' : 'SIGN UP'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Form Card */}
          <View style={styles.card}>
            {mode === 'signup' && (
              <View style={styles.stepPill}>
                <View style={styles.redDot} />
                <Text style={styles.stepText}>
                  STEP 1/3 · DETAILS → FACE (L/C/R) → FINGERPRINT
                </Text>
              </View>
            )}

            {mode === 'signup' && (
              <View style={styles.field}>
                <Text style={styles.label}>NAME (NO SPACES)</Text>
                <TextInput
                  value={username}
                  onChangeText={(t) => setUsername(t.replace(/\s+/g, ''))}
                  placeholder="maya_patel"
                  placeholderTextColor={COLORS.inkMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.input}
                />
                <Text style={styles.helper}>
                  UUID is assigned after Step 1. Account is NOT committed until both
                  biometrics finish.
                </Text>
              </View>
            )}

            <View style={styles.field}>
              <Text style={styles.label}>EMAIL</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor={COLORS.inkMuted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>PASSWORD</Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Min 8 characters"
                placeholderTextColor={COLORS.inkMuted}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
            </View>

            {error && (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            <TouchableOpacity
              onPress={handleSubmit}
              disabled={busy}
              activeOpacity={0.85}
              style={styles.submitBtn}
            >
              {busy ? (
                <ActivityIndicator color={COLORS.inkInverse} size="small" />
              ) : (
                <Text style={styles.submitText}>
                  {mode === 'signup'
                    ? 'ASSIGN UUID & CONTINUE →'
                    : 'VERIFY PASSWORD →'}
                </Text>
              )}
            </TouchableOpacity>
          </View>

          <Text style={styles.footerNote}>
            ARGON2ID · AES-256-GCM · EC256 KEYSTORE · JWT
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  flex: { flex: 1 },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 28,
    gap: 18,
    maxWidth: 460,
    width: '100%',
    alignSelf: 'center',
  },
  hero: {
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  glyphBadge: {
    width: 52,
    height: 52,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: {
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.ink,
    letterSpacing: 4,
  },
  tagline: {
    fontSize: 9,
    fontFamily: FONTS.mono,
    color: COLORS.inkMuted,
    letterSpacing: 1.1,
    textAlign: 'center',
  },
  toggle: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 4,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: RADIUS.pill,
    alignItems: 'center',
  },
  toggleBtnActive: {
    backgroundColor: COLORS.ink,
  },
  toggleText: {
    fontSize: 11,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.inkSecondary,
    letterSpacing: 1.2,
  },
  toggleTextActive: {
    color: COLORS.inkInverse,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 18,
    gap: 14,
  },
  stepPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignSelf: 'flex-start',
  },
  redDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.red,
  },
  stepText: {
    fontSize: 8.5,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.ink,
    letterSpacing: 0.7,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 9.5,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.inkMuted,
    letterSpacing: 1.1,
  },
  input: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 13,
    fontFamily: FONTS.mono,
    color: COLORS.ink,
  },
  helper: {
    fontSize: 10,
    lineHeight: 14,
    color: COLORS.inkMuted,
  },
  errorBox: {
    backgroundColor: COLORS.redSoft,
    borderWidth: 1,
    borderColor: COLORS.redBorder,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  errorText: {
    fontSize: 11,
    color: COLORS.red,
    fontFamily: FONTS.mono,
  },
  submitBtn: {
    backgroundColor: COLORS.ink,
    borderRadius: RADIUS.pill,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  submitText: {
    fontSize: 11.5,
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.inkInverse,
    letterSpacing: 1.1,
  },
  footerNote: {
    fontSize: 8.5,
    fontFamily: FONTS.mono,
    color: COLORS.inkMuted,
    textAlign: 'center',
    letterSpacing: 1.1,
  },
});
