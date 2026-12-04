/**
 * Metro Buddy — Contextual Permission Utilities
 * Educates users about WHY a permission is needed BEFORE triggering the Android permission prompt.
 * Always provides a graceful fallback if the user declines or denies permission.
 */

import { Alert } from 'react-native';

export const PermissionTypes = {
  LOCATION: 'LOCATION',
  CAMERA: 'CAMERA',
  PHOTO_LIBRARY: 'PHOTO_LIBRARY',
  MICROPHONE: 'MICROPHONE',
};

const PERMISSION_EXPLANATIONS = {
  [PermissionTypes.LOCATION]: {
    title: '📍 Station Location Access',
    message:
      'Metro Buddy uses approximate location to detect your nearest Delhi Metro station automatically. We never track your live GPS continuously.',
    fallbackMessage:
      'You can still manually search and choose any departure or destination station from the full metro directory.',
  },
  [PermissionTypes.CAMERA]: {
    title: '📷 Camera Access',
    message:
      'Metro Buddy uses your camera so you can take a profile photo or share station photos with your connected Metro Buddy.',
    fallbackMessage:
      'You can continue using standard text messaging and preset avatars without camera access.',
  },
  [PermissionTypes.PHOTO_LIBRARY]: {
    title: '🖼️ Photos & Media Access',
    message:
      'Metro Buddy needs access to your gallery so you can select and send trip photos to your connected Metro Buddy.',
    fallbackMessage:
      'You can continue chatting via text and voice messages without gallery access.',
  },
  [PermissionTypes.MICROPHONE]: {
    title: '🎙️ Microphone Access',
    message:
      'Metro Buddy needs microphone access to record short, secure voice notes for your connected Metro Buddy while commuting.',
    fallbackMessage:
      'You can always send regular text messages instead of voice notes.',
  },
};

/**
 * Show educational dialog before requesting permission.
 * If user consents, calls requestFn.
 * If user denies or cancels, calls fallbackFn without crashing.
 *
 * @param {string} permissionType - From PermissionTypes
 * @param {Function} requestFn - Function that performs the actual system permission prompt
 * @param {Function} [fallbackFn] - Function executed if user declines
 */
export function requestContextualPermission(permissionType, requestFn, fallbackFn = () => {}) {
  const info = PERMISSION_EXPLANATIONS[permissionType];
  if (!info) {
    return requestFn();
  }

  Alert.alert(
    info.title,
    `${info.message}\n\n${info.fallbackMessage}`,
    [
      {
        text: 'Not Now',
        style: 'cancel',
        onPress: () => {
          console.log(`[Permission] User declined contextual prompt for ${permissionType}`);
          fallbackFn();
        },
      },
      {
        text: 'Allow Access',
        onPress: async () => {
          try {
            const granted = await requestFn();
            if (!granted) {
              fallbackFn();
            }
          } catch (err) {
            console.warn(`[Permission] Error requesting ${permissionType}:`, err.message);
            fallbackFn();
          }
        },
      },
    ],
    { cancelable: true, onDismiss: fallbackFn }
  );
}
