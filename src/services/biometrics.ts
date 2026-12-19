import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';

/**
 * `biometric` = Android device whose hardware supports several kinds (face,
 * fingerprint, iris). Android only reports what the hardware *supports*, not
 * what the user enrolled, so naming one of them would often be wrong.
 */
export type AuthMethod = 'face' | 'fingerprint' | 'iris' | 'biometric' | 'passcode' | 'none';

export interface AuthCapabilities {
  /** Device has a passcode/biometric configured, so unlock can be enforced. */
  secured: boolean;
  method: AuthMethod;
}

export async function getAuthCapabilities(): Promise<AuthCapabilities> {
  const [level, types] = await Promise.all([
    LocalAuthentication.getEnrolledLevelAsync(),
    LocalAuthentication.supportedAuthenticationTypesAsync(),
  ]);
  const secured = level !== LocalAuthentication.SecurityLevel.NONE;
  let method: AuthMethod = secured ? 'passcode' : 'none';
  if (level >= LocalAuthentication.SecurityLevel.BIOMETRIC_WEAK && types.length > 0) {
    const T = LocalAuthentication.AuthenticationType;
    if (types.length > 1 && Platform.OS === 'android') method = 'biometric';
    else if (types.includes(T.FACIAL_RECOGNITION)) method = 'face';
    else if (types.includes(T.FINGERPRINT)) method = 'fingerprint';
    else if (types.includes(T.IRIS)) method = 'iris';
    else method = 'biometric';
  }
  return { secured, method };
}

export type AuthOutcome = { ok: true } | { ok: false; reason: 'cancelled' | 'failed' | 'unavailable'; message?: string };

/**
 * Biometric prompt with device passcode fallback. On a device with no
 * screen lock at all there is nothing to authenticate against; callers decide
 * how to handle `unavailable` (onboarding warns the user instead).
 */
export async function authenticate(promptMessage: string): Promise<AuthOutcome> {
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  if (level === LocalAuthentication.SecurityLevel.NONE) return { ok: false, reason: 'unavailable' };

  const result = await LocalAuthentication.authenticateAsync({
    promptMessage,
    cancelLabel: 'Cancel',
    disableDeviceFallback: false,
  });
  if (result.success) return { ok: true };
  const cancelled = ['user_cancel', 'system_cancel', 'app_cancel'].includes(result.error);
  return { ok: false, reason: cancelled ? 'cancelled' : 'failed', message: result.warning ?? result.error };
}

export function methodLabel(m: AuthMethod): string {
  switch (m) {
    case 'face':
      return Platform.OS === 'ios' ? 'Face ID' : 'Face unlock';
    case 'fingerprint':
      return Platform.OS === 'ios' ? 'Touch ID' : 'Fingerprint';
    case 'iris':
      return 'Iris';
    case 'biometric':
      return 'Biometrics';
    case 'passcode':
      return 'Device passcode';
    default:
      return 'None';
  }
}

/** Sentence form for the lock screen: “Unlock with …”. Proper names keep their case. */
export function unlockPhrase(m: AuthMethod): string {
  switch (m) {
    case 'face':
      return Platform.OS === 'ios' ? 'Unlock with Face ID' : 'Unlock with your face';
    case 'fingerprint':
      return Platform.OS === 'ios' ? 'Unlock with Touch ID' : 'Unlock with your fingerprint';
    case 'iris':
      return 'Unlock with your eyes';
    case 'biometric':
      return 'Unlock with biometrics or your screen lock';
    case 'passcode':
      return 'Unlock with your screen lock';
    default:
      return 'Tap to open';
  }
}
