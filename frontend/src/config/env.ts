import { Platform } from 'react-native';

/**
 * Backend API URL configured strictly through Expo environment variables.
 * Set EXPO_PUBLIC_API_URL in .env / eas.json for staging and production.
 */
export const API_BASE_URL: string = (
  process.env.EXPO_PUBLIC_API_URL ||
  Platform.select({
    android: 'http://10.0.2.2:8000',
    ios: 'http://127.0.0.1:8000',
    default: 'http://127.0.0.1:8000',
  }) ||
  'http://127.0.0.1:8000'
).replace(/\/+$/, '');

export const API_V1_URL = `${API_BASE_URL}/api/v1`;
