import { Platform } from 'react-native';

const PLACEHOLDER_HOST_PATTERN = /YOUR[-_]RAILWAY|your-railway|example\.com|placeholder/i;
const LOCAL_OR_NGROK_PATTERN = /(localhost|127\.0\.0\.1|ngrok)/i;

function normalizeBaseUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  return rawUrl.trim().replace(/\/api\/?$/, '').replace(/\/+$/, '');
}

/**
 * Single source of truth for Metro Buddy backend host resolution.
 *
 * Production builds (APK / release):
 *   - MUST configure EXPO_PUBLIC_API_URL in mobile/.env (or EAS build env)
 *     using your deployed HTTPS backend (e.g. https://metrobuddy-prod.up.railway.app/api).
 *   - Never falls back to localhost or ngrok in production.
 *
 * Development builds (__DEV__):
 *   - Uses EXPO_PUBLIC_API_URL if set, otherwise falls back to localhost:5001.
 */
export function getApiConfig() {
  const envUrl = normalizeBaseUrl(process.env.EXPO_PUBLIC_API_URL);
  const isDev = typeof __DEV__ !== 'undefined' && __DEV__;

  if (envUrl) {
    const isPlaceholder = PLACEHOLDER_HOST_PATTERN.test(envUrl);
    const isLocalOrNgrok = LOCAL_OR_NGROK_PATTERN.test(envUrl);

    if (!isDev && (isPlaceholder || isLocalOrNgrok || !envUrl.startsWith('https://'))) {
      return {
        configured: false,
        baseHost: '',
        apiUrl: '',
        reason: isPlaceholder
          ? 'Production API URL placeholder has not been replaced with your deployed Railway HTTPS URL.'
          : 'Production builds require a public HTTPS backend URL (localhost, ngrok, and HTTP are disallowed).',
      };
    }

    if (!isPlaceholder) {
      return {
        configured: true,
        baseHost: envUrl,
        apiUrl: `${envUrl}/api`,
        reason: null,
      };
    }
  }

  if (isDev) {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.hostname) {
      const host = `${window.location.protocol}//${window.location.hostname}:5001`;
      return { configured: true, baseHost: host, apiUrl: `${host}/api`, reason: null };
    }
    const localHost = 'http://localhost:5001';
    return { configured: true, baseHost: localHost, apiUrl: `${localHost}/api`, reason: null };
  }

  return {
    configured: false,
    baseHost: '',
    apiUrl: '',
    reason: 'EXPO_PUBLIC_API_URL is missing. Set it to your deployed Railway HTTPS URL before building the APK.',
  };
}

export function getBaseHost() {
  return getApiConfig().baseHost;
}

export function getApiUrl() {
  return getApiConfig().apiUrl;
}

export function isApiConfigured() {
  return getApiConfig().configured;
}
