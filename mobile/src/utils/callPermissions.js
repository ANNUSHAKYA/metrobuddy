import { Alert, Linking, Platform, PermissionsAndroid } from 'react-native';
let Audio = null;
try {
  Audio = require('expo-av')?.Audio;
} catch (e) {
  // expo-av not available
}
import * as ImagePicker from 'expo-image-picker';

/**
 * Educational permission prompt helper
 */
function showEducationalAlert(title, message, onProceed, onCancel) {
  Alert.alert(
    title,
    message,
    [
      { text: 'Not Now', style: 'cancel', onPress: onCancel },
      { text: 'Continue', onPress: onProceed },
    ],
    { cancelable: true }
  );
}

/**
 * Request Microphone Permission with educational context
 */
export async function requestMicrophonePermission() {
  try {
    // 1. Android Native Check
    if (Platform.OS === 'android') {
      const hasPermission = await PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.RECORD_AUDIO
      );
      if (hasPermission) return true;

      // Show educational context first
      return new Promise((resolve) => {
        showEducationalAlert(
          'Microphone Access',
          'Metro Buddy needs microphone access to make voice calls.',
          async () => {
            try {
              const result = await PermissionsAndroid.request(
                PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
                {
                  title: 'Microphone Permission',
                  message: 'Metro Buddy needs access to your microphone so your commute buddy can hear you.',
                  buttonPositive: 'Allow',
                  buttonNegative: 'Deny',
                }
              );

              if (result === PermissionsAndroid.RESULTS.GRANTED) {
                resolve(true);
              } else {
                Alert.alert(
                  'Microphone Required',
                  'Microphone access is required for voice calls.',
                  [
                    { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
                    { text: 'Open Settings', onPress: () => { Linking.openSettings(); resolve(false); } },
                  ]
                );
              }
            } catch (err) {
              console.warn('⚠️ [CallPermissions] Android mic request error:', err);
              resolve(false);
            }
          },
          () => resolve(false)
        );
      });
    }

    // 2. Fallback using expo-av
    if (Audio?.requestPermissionsAsync) {
      const response = await Audio.requestPermissionsAsync();
      if (response.granted) return true;
    }

    Alert.alert(
      'Microphone Required',
      'Microphone access is required for voice calls.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Open Settings', onPress: () => Linking.openSettings() },
      ]
    );
    return false;
  } catch (err) {
    console.warn('⚠️ [CallPermissions] Error requesting mic permission:', err);
    return false;
  }
}

/**
 * Request Camera Permission with educational context
 */
export async function requestCameraPermission() {
  try {
    if (Platform.OS === 'android') {
      const hasPermission = await PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.CAMERA
      );
      if (hasPermission) return true;

      return new Promise((resolve) => {
        showEducationalAlert(
          'Camera Access',
          'Metro Buddy needs camera access for video calls with your commute buddy.',
          async () => {
            try {
              const result = await PermissionsAndroid.request(
                PermissionsAndroid.PERMISSIONS.CAMERA,
                {
                  title: 'Camera Permission',
                  message: 'Metro Buddy needs access to your camera for video calls.',
                  buttonPositive: 'Allow',
                  buttonNegative: 'Deny',
                }
              );

              if (result === PermissionsAndroid.RESULTS.GRANTED) {
                resolve(true);
              } else {
                Alert.alert(
                  'Camera Permission',
                  'Camera access was denied. You can continue as a voice-only call or enable camera in settings.',
                  [
                    { text: 'Continue Voice Only', style: 'cancel', onPress: () => resolve(false) },
                    { text: 'Open Settings', onPress: () => { Linking.openSettings(); resolve(false); } },
                  ]
                );
              }
            } catch (err) {
              console.warn('⚠️ [CallPermissions] Android camera request error:', err);
              resolve(false);
            }
          },
          () => resolve(false)
        );
      });
    }

    // Fallback using expo-image-picker
    const response = await ImagePicker.requestCameraPermissionsAsync();
    if (response.granted) return true;

    Alert.alert(
      'Camera Permission',
      'Camera access was denied. You can continue as voice-only or open settings.',
      [
        { text: 'Continue Voice Only', style: 'cancel' },
        { text: 'Open Settings', onPress: () => Linking.openSettings() },
      ]
    );
    return false;
  } catch (err) {
    console.warn('⚠️ [CallPermissions] Error requesting camera permission:', err);
    return false;
  }
}
