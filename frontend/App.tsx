import { Silkscreen_400Regular } from '@expo-google-fonts/silkscreen';
import {
  SpaceMono_400Regular,
  SpaceMono_700Bold,
} from '@expo-google-fonts/space-mono';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from './src/context/AuthContext';
import { AuthScreen } from './src/screens/AuthScreen';
import { BiometricGateScreen } from './src/screens/BiometricGateScreen';
import { FaceEnrollScreen } from './src/screens/FaceEnrollScreen';
import { FingerprintEnrollScreen } from './src/screens/FingerprintEnrollScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { COLORS, FONTS } from './src/theme';

function RootNavigator() {
  const { stage } = useAuth();
  const [fontsLoaded] = useFonts({
    Silkscreen_400Regular,
    SpaceMono_400Regular,
    SpaceMono_700Bold,
  });

  if (stage === 'booting') {
    return (
      <View style={styles.boot}>
        <ActivityIndicator color={COLORS.ink} size="small" />
        <Text style={styles.bootText}>VERIFYING SECURE SESSION...</Text>
      </View>
    );
  }

  if (stage === 'enrolling_face') {
    return <FaceEnrollScreen />;
  }

  if (stage === 'enrolling_fingerprint') {
    return <FingerprintEnrollScreen />;
  }

  if (stage === 'biometric_gate') {
    return <BiometricGateScreen />;
  }

  if (stage === 'authenticated') {
    return <HomeScreen dotFontLoaded={fontsLoaded} />;
  }

  return <AuthScreen dotFontLoaded={fontsLoaded} />;
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  bootText: {
    fontSize: 10,
    fontFamily: FONTS.mono,
    color: COLORS.inkMuted,
    letterSpacing: 1.4,
  },
});
