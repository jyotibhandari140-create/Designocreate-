export interface DeviceCheckSignals {
  userAgent?: string;
  platform?: string;
  maxTouchPoints?: number;
  isMobileUAData?: boolean;
  searchParams?: string;
}

/**
 * Accurately determines if the current device is an Android phone or iPhone,
 * which are restricted from running Designocreate editor/web app for now.
 *
 * Desktops and laptops (including Windows, macOS, Linux, and touchscreen laptops)
 * always return false to ensure full desktop and laptop support is preserved.
 */
export function isUnsupportedMobileDevice(signals?: DeviceCheckSignals): boolean {
  // Check optional query param overrides for testing and manual validation
  const query =
    signals?.searchParams ??
    (typeof window !== 'undefined' && window.location ? window.location.search : '');

  if (query && (query.includes('test_mobile=1') || query.includes('mobile_blocked=1'))) {
    return true;
  }
  if (query && query.includes('force_desktop=1')) {
    return false;
  }

  const ua = signals?.userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const platform =
    signals?.platform ??
    (typeof navigator !== 'undefined'
      ? (navigator as unknown as { userAgentData?: { platform?: string } }).userAgentData
          ?.platform ||
        navigator.platform ||
        ''
      : '');
  const isMobileData =
    signals?.isMobileUAData ??
    (typeof navigator !== 'undefined' &&
      Boolean(
        (navigator as unknown as { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile,
      ));

  // 1. iPhones and iPods
  if (/iPhone|iPod/i.test(ua) || /iPhone|iPod/i.test(platform)) {
    return true;
  }

  // 2. Android Phones
  // Explicit Android phone detection: contains "Android" AND ("Mobile" token or mobile client hints or phone form factor)
  if (/Android/i.test(ua)) {
    const isExplicitTablet =
      /Tablet|SM-T\d+|Lenovo[\s_-]?Tab|Pixel Tablet|Nexus 7|Nexus 9|Nexus 10/i.test(ua);
    if (!isExplicitTablet || /\bMobile\b/i.test(ua) || isMobileData) {
      return true;
    }
  }

  // 3. Other legacy / mobile phone platforms
  if (/Windows Phone|BlackBerry|BB10|IEMobile|Opera Mini/i.test(ua)) {
    return true;
  }

  // 4. Client hints mobile flag (if not running a desktop browser)
  if (isMobileData && !/Macintosh|Windows|Linux x86_64|CrOS/i.test(ua)) {
    return true;
  }

  // Desktops, laptops (including touchscreen Windows/Linux/macOS/Chromebooks) are supported
  return false;
}
