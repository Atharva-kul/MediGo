import { Platform } from 'react-native';

export const COLORS = {
  // Futuristic modern white canvas inspired by Nothing OS Light
  bg: '#FFFFFF',
  surface: '#F6F6F7',
  surfaceElevated: '#FCFCFD',
  surfaceGlass: 'rgba(255, 255, 255, 0.90)',
  surfaceDark: '#0D0D0D',

  // Hairline architectural borders
  border: '#E4E4E7',
  borderStrong: '#0D0D0D',
  borderMuted: '#EFEFF1',
  dotGrid: '#DCDCE0',

  // High-contrast monochrome ink
  ink: '#0D0D0D',
  inkSecondary: '#52525B',
  inkMuted: '#8B8B94',
  inkInverse: '#FFFFFF',

  // Signature Nothing Red accent (used sparingly with purpose)
  red: '#D71921',
  redSoft: '#FEF2F2',
  redBorder: '#F5B5B8',

  // Restrained status accents for instant scanability
  ack: '#0F766E',
  ackSoft: '#F0FDFA',
  ackBorder: '#B8E3DE',

  dismiss: '#92400E',
  dismissSoft: '#FFFBEB',
  dismissBorder: '#F1D69B',

  ignored: '#52525B',
  ignoredSoft: '#F4F4F5',
  ignoredBorder: '#D4D4D8',

  pending: '#71717A',
  pendingSoft: '#FAFAFA',
} as const;

export const FONTS = {
  // Dot-matrix display fallback & loaded font names
  dot: 'Silkscreen_400Regular',
  mono: Platform.select({
    ios: 'Menlo',
    android: 'monospace',
    default: 'SpaceMono_400Regular',
  }),
  monoBold: Platform.select({
    ios: 'Menlo',
    android: 'monospace',
    default: 'SpaceMono_700Bold',
  }),
  sans: Platform.select({
    ios: 'System',
    android: 'sans-serif',
    default: 'System',
  }),
} as const;

export const RADIUS = {
  xs: 8,
  sm: 12,
  md: 18,
  lg: 24,
  xl: 32,
  pill: 999,
} as const;

export const SPACE = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
} as const;
