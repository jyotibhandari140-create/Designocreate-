export type DeviceType = 'desktop' | 'tablet' | 'phone';

export type TabletKeyboardPreference = 'auto' | 'enabled' | 'disabled';

export interface DeviceSignals {
  userAgent: string;
  platform?: string;
  maxTouchPoints: number;
  hasCoarsePointer: boolean;
  hasAnyCoarsePointer?: boolean;
  hasFinePointer: boolean;
  canHover: boolean;
  viewportWidth: number;
  viewportHeight: number;
  screenWidth?: number;
  screenHeight?: number;
}

export interface KeyEventSignals {
  key: string;
  code?: string;
  keyCode?: number;
  isTrusted?: boolean;
  isComposing?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  location?: number;
  isEditableTarget: boolean;
  isVirtualKeyboardOpen: boolean;
}

export interface ShortcutUiVisibility {
  showShortcutsButton: boolean;
  showTabletKeyboardSetting: boolean;
  showShortcutHints: boolean;
}

export const TABLET_KEYBOARD_STORAGE_KEY = 'designocreate.tabletKeyboard.v1';

const PHONE_UA_REGEX = /iPhone|iPod|Windows Phone|BlackBerry|BB10|Opera Mini|IEMobile/i;
const ANDROID_UA_REGEX = /Android/i;
const MOBILE_TOKEN_REGEX = /\bMobile\b/i;
const TABLET_UA_REGEX =
  /iPad|Tablet|PlayBook|Silk|Kindle|KF[A-Z]{2,6}\b|SM-[TXP]\d+|Lenovo[\s_-]?Tab|Pixel Tablet/i;
const IPADOS_DESKTOP_UA_REGEX = /Macintosh/i;
const HARDWARE_NON_TEXT_KEYS = new Set([
  'Escape',
  'Tab',
  'F1',
  'F2',
  'F3',
  'F4',
  'F5',
  'F6',
  'F7',
  'F8',
  'F9',
  'F10',
  'F11',
  'F12',
  'Insert',
  'Home',
  'End',
  'PageUp',
  'PageDown',
]);

/**
 * Classifies the running hardware into 'desktop' (includes laptops & touchscreen laptops),
 * 'tablet' (iPad, iPadOS Safari desktop-mode, Android tablets), or 'phone' (iPhone, Android phones).
 */
export function classifyDeviceType(signals: DeviceSignals): DeviceType {
  const ua = signals.userAgent ?? '';
  const platform = signals.platform ?? '';
  const maxTouchPoints = signals.maxTouchPoints ?? 0;

  const minScreen = Math.min(
    signals.screenWidth && signals.screenWidth > 0 ? signals.screenWidth : signals.viewportWidth,
    signals.screenHeight && signals.screenHeight > 0 ? signals.screenHeight : signals.viewportHeight,
  );
  const minViewport = Math.min(signals.viewportWidth, signals.viewportHeight);
  const effectiveMinSide = Math.min(
    minScreen > 0 ? minScreen : minViewport,
    minViewport > 0 ? minViewport : minScreen,
  );

  // 1. Explicit iPad or tablet user-agent strings always resolve to tablet
  if (TABLET_UA_REGEX.test(ua)) {
    return 'tablet';
  }

  // 2. Explicit phone UAs (iPhone, iPod, Windows Phone, etc.)
  if (PHONE_UA_REGEX.test(ua)) {
    return 'phone';
  }

  // 3. Android: Android + "Mobile" -> phone; Android without "Mobile" -> tablet
  if (ANDROID_UA_REGEX.test(ua)) {
    if (MOBILE_TOKEN_REGEX.test(ua)) {
      return 'phone';
    }
    return 'tablet';
  }

  // 4. iPadOS 13+ Safari identifies as Macintosh in UA, but exposes multi-touch points > 1
  const isIpadDesktopMode =
    (IPADOS_DESKTOP_UA_REGEX.test(ua) || /^MacIntel$/i.test(platform)) && maxTouchPoints > 1;
  if (isIpadDesktopMode) {
    return 'tablet';
  }

  // 5. Generic touch-first devices without fine mouse/trackpad hover (custom mobile webviews)
  const touchPrimary = signals.hasCoarsePointer && !signals.canHover && maxTouchPoints > 0;
  if (touchPrimary) {
    // Phones have shortest screen dimension < 600 CSS px (360-440 typical); tablets are >= 600px
    return effectiveMinSide >= 600 ? 'tablet' : 'phone';
  }

  // 6. Desktop / laptop (including Windows/Linux/ChromeOS touchscreen laptops with fine pointer + hover)
  return 'desktop';
}

/**
 * Determines whether a KeyboardEvent genuinely originates from an external physical keyboard
 * (USB / Bluetooth / keyboard folio) without mistaking an on-screen mobile/tablet virtual keyboard.
 */
export function isLikelyPhysicalKeyEvent(ev: KeyEventSignals): boolean {
  if (ev.isTrusted === false) return false;
  if (ev.isComposing) return false;

  const key = ev.key ?? '';
  if (!key || key === 'Process' || key === 'Unidentified' || ev.keyCode === 229) {
    return false;
  }

  // Pure standalone modifier presses on Bluetooth/USB keyboards (Ctrl/Cmd/Alt) are physical
  if (key === 'Control' || key === 'Meta' || key === 'Alt') {
    return true;
  }

  const hasShortcutModifier = Boolean(ev.ctrlKey || ev.metaKey || ev.altKey);

  // Inside text inputs / textareas: virtual keyboards fire character keys, Backspace, Enter, etc.
  // Only count unambiguous hardware signals (Ctrl/Cmd/Alt combos, Esc, Tab, F1-F12)
  if (ev.isEditableTarget) {
    if (ev.ctrlKey || ev.metaKey) return true;
    if (HARDWARE_NON_TEXT_KEYS.has(key)) return true;
    if (ev.altKey && !ev.isVirtualKeyboardOpen && key.length > 1) return true;
    return false;
  }

  // Outside editable targets, if an on-screen virtual keyboard happens to still be open,
  // require a non-text hardware key or shortcut modifier to avoid stray IME/dismiss keystrokes.
  if (ev.isVirtualKeyboardOpen) {
    return hasShortcutModifier || HARDWARE_NON_TEXT_KEYS.has(key);
  }

  // Outside any editable input and with virtual keyboard closed, genuine trusted non-IME keydowns
  // come from an attached hardware keyboard (even single-key shortcuts like Space, Z, P, arrows).
  return true;
}

export function resolveShortcutUiVisibility(params: {
  deviceType: DeviceType;
  physicalKeyboardDetected: boolean;
  tabletPreference: TabletKeyboardPreference;
}): ShortcutUiVisibility {
  const { deviceType, physicalKeyboardDetected, tabletPreference } = params;

  if (deviceType === 'desktop') {
    return {
      showShortcutsButton: true,
      showTabletKeyboardSetting: false,
      showShortcutHints: true,
    };
  }

  if (deviceType === 'phone') {
    return {
      showShortcutsButton: false,
      showTabletKeyboardSetting: false,
      showShortcutHints: false,
    };
  }

  // Tablet: hidden by default; auto-shown on external physical keyboard or manual override
  const showShortcutsButton =
    tabletPreference === 'enabled'
      ? true
      : tabletPreference === 'disabled'
        ? false
        : physicalKeyboardDetected;

  return {
    showShortcutsButton,
    showTabletKeyboardSetting: true,
    showShortcutHints: showShortcutsButton,
  };
}

export function loadTabletKeyboardPreference(): TabletKeyboardPreference {
  if (typeof window === 'undefined') return 'auto';
  try {
    const raw = window.localStorage.getItem(TABLET_KEYBOARD_STORAGE_KEY);
    if (raw === 'enabled' || raw === 'disabled' || raw === 'auto') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'auto';
}

export function saveTabletKeyboardPreference(pref: TabletKeyboardPreference): void {
  if (typeof window === 'undefined') return;
  try {
    if (pref === 'auto') {
      window.localStorage.removeItem(TABLET_KEYBOARD_STORAGE_KEY);
    } else {
      window.localStorage.setItem(TABLET_KEYBOARD_STORAGE_KEY, pref);
    }
  } catch {
    // ignore storage errors
  }
}
