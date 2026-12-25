import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  classifyDeviceType,
  isLikelyPhysicalKeyEvent,
  loadTabletKeyboardPreference,
  resolveShortcutUiVisibility,
  saveTabletKeyboardPreference,
  type DeviceSignals,
  type DeviceType,
  type ShortcutUiVisibility,
  type TabletKeyboardPreference,
} from '../shortcuts/deviceKeyboard';
import { isEditableTarget } from '../shortcuts/registry';

function readDeviceSignals(): DeviceSignals {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      userAgent: '',
      platform: '',
      maxTouchPoints: 0,
      hasCoarsePointer: false,
      hasAnyCoarsePointer: false,
      hasFinePointer: true,
      canHover: true,
      viewportWidth: 1440,
      viewportHeight: 900,
      screenWidth: 1440,
      screenHeight: 900,
    };
  }

  return {
    userAgent: navigator.userAgent || '',
    platform: navigator.platform || '',
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    hasCoarsePointer: window.matchMedia('(pointer: coarse)').matches,
    hasAnyCoarsePointer: window.matchMedia('(any-pointer: coarse)').matches,
    hasFinePointer:
      window.matchMedia('(pointer: fine)').matches ||
      window.matchMedia('(any-pointer: fine)').matches,
    canHover:
      window.matchMedia('(hover: hover)').matches ||
      window.matchMedia('(any-hover: hover)').matches,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    screenWidth: window.screen?.width ?? window.innerWidth,
    screenHeight: window.screen?.height ?? window.innerHeight,
  };
}

function isVirtualKeyboardViewportOpen(): boolean {
  if (typeof window === 'undefined') return false;
  const vv = window.visualViewport;
  if (!vv) return false;
  const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
  return inset > 100;
}

export interface KeyboardCapabilityState extends ShortcutUiVisibility {
  deviceType: DeviceType;
  physicalKeyboardDetected: boolean;
  tabletPreference: TabletKeyboardPreference;
  setTabletPreference: (next: TabletKeyboardPreference) => void;
}

export function useKeyboardCapability(): KeyboardCapabilityState {
  const [deviceType, setDeviceType] = useState<DeviceType>(() =>
    classifyDeviceType(readDeviceSignals()),
  );
  const [physicalKeyboardDetected, setPhysicalKeyboardDetected] = useState<boolean>(false);
  const [tabletPreference, setTabletPreferenceState] = useState<TabletKeyboardPreference>(() =>
    loadTabletKeyboardPreference(),
  );

  // Re-evaluate device classification on resize/orientation/pointer media changes
  useEffect(() => {
    const updateDevice = () => {
      setDeviceType(classifyDeviceType(readDeviceSignals()));
    };
    updateDevice();

    const mqs = [
      window.matchMedia('(pointer: coarse)'),
      window.matchMedia('(pointer: fine)'),
      window.matchMedia('(any-pointer: fine)'),
      window.matchMedia('(hover: hover)'),
    ];

    window.addEventListener('resize', updateDevice);
    window.addEventListener('orientationchange', updateDevice);
    for (const mq of mqs) {
      mq.addEventListener('change', updateDevice);
    }

    return () => {
      window.removeEventListener('resize', updateDevice);
      window.removeEventListener('orientationchange', updateDevice);
      for (const mq of mqs) {
        mq.removeEventListener('change', updateDevice);
      }
    };
  }, []);

  // Detect external physical USB/Bluetooth keyboard strokes on tablets without mistaking virtual keyboards
  useEffect(() => {
    if (deviceType !== 'tablet') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const physical = isLikelyPhysicalKeyEvent({
        key: e.key,
        code: e.code,
        keyCode: e.keyCode,
        isTrusted: e.isTrusted,
        isComposing: e.isComposing,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        shiftKey: e.shiftKey,
        location: e.location,
        isEditableTarget: isEditableTarget(e.target),
        isVirtualKeyboardOpen: isVirtualKeyboardViewportOpen(),
      });

      if (physical) {
        setPhysicalKeyboardDetected(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [deviceType]);

  const setTabletPreference = useCallback((next: TabletKeyboardPreference) => {
    setTabletPreferenceState(next);
    saveTabletKeyboardPreference(next);
  }, []);

  const visibility = useMemo(
    () =>
      resolveShortcutUiVisibility({
        deviceType,
        physicalKeyboardDetected,
        tabletPreference,
      }),
    [deviceType, physicalKeyboardDetected, tabletPreference],
  );

  return {
    deviceType,
    physicalKeyboardDetected,
    tabletPreference,
    setTabletPreference,
    ...visibility,
  };
}
