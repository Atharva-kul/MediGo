import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'medigo.access_token';
const REFRESH_TOKEN_KEY = 'medigo.refresh_token';
const USER_ID_KEY = 'medigo.active_user_id';
const DEVICE_ID_KEY = 'medigo.device_id';
const FACE_REF_PREFIX = 'medigo.face_ref.';

export const tokenStorage = {
  async saveSession(params: {
    accessToken: string;
    refreshToken: string;
    userId: string;
  }): Promise<void> {
    await Promise.all([
      SecureStore.setItemAsync(ACCESS_TOKEN_KEY, params.accessToken),
      SecureStore.setItemAsync(REFRESH_TOKEN_KEY, params.refreshToken),
      SecureStore.setItemAsync(USER_ID_KEY, params.userId),
    ]);
  },

  async getAccessToken(): Promise<string | null> {
    return SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
  },

  async getRefreshToken(): Promise<string | null> {
    return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  },

  async getActiveUserId(): Promise<string | null> {
    return SecureStore.getItemAsync(USER_ID_KEY);
  },

  async clearSession(): Promise<void> {
    await Promise.all([
      SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
      SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
      SecureStore.deleteItemAsync(USER_ID_KEY),
    ]);
  },

  async getOrCreateDeviceId(): Promise<string> {
    const existing = await SecureStore.getItemAsync(DEVICE_ID_KEY);
    if (existing) return existing;
    const generated = `dev_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 10)}`;
    await SecureStore.setItemAsync(DEVICE_ID_KEY, generated);
    return generated;
  },

  async saveFaceReferencePath(userId: string, refUri: string): Promise<void> {
    await SecureStore.setItemAsync(`${FACE_REF_PREFIX}${userId}`, refUri);
  },

  async getFaceReferencePath(userId: string): Promise<string | null> {
    return SecureStore.getItemAsync(`${FACE_REF_PREFIX}${userId}`);
  },
};
