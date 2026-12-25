import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  classifyDeviceType,
  isLikelyPhysicalKeyEvent,
  resolveShortcutUiVisibility,
} from './deviceKeyboard';

describe('classifyDeviceType', () => {
  it('identifies desktop monitors as desktop', () => {
    assert.equal(
      classifyDeviceType({
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        platform: 'Win32',
        maxTouchPoints: 0,
        hasCoarsePointer: false,
        hasFinePointer: true,
        canHover: true,
        viewportWidth: 1920,
        viewportHeight: 1080,
      }),
      'desktop',
    );
  });

  it('identifies standard and touchscreen laptops as desktop', () => {
    // MacBook Pro
    assert.equal(
      classifyDeviceType({
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15',
        platform: 'MacIntel',
        maxTouchPoints: 0,
        hasCoarsePointer: false,
        hasFinePointer: true,
        canHover: true,
        viewportWidth: 1280,
        viewportHeight: 800,
      }),
      'desktop',
    );

    // Windows touchscreen laptop (has touch points + fine trackpad + hover)
    assert.equal(
      classifyDeviceType({
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        platform: 'Win32',
        maxTouchPoints: 10,
        hasCoarsePointer: false,
        hasFinePointer: true,
        canHover: true,
        viewportWidth: 1366,
        viewportHeight: 768,
      }),
      'desktop',
    );
  });

  it('identifies iPhone and Android mobile phones as phone (even in landscape)', () => {
    // iPhone portrait
    assert.equal(
      classifyDeviceType({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
        platform: 'iPhone',
        maxTouchPoints: 5,
        hasCoarsePointer: true,
        hasFinePointer: false,
        canHover: false,
        viewportWidth: 390,
        viewportHeight: 844,
      }),
      'phone',
    );

    // iPhone landscape (viewportWidth > 768) must still be classified as phone
    assert.equal(
      classifyDeviceType({
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
        platform: 'iPhone',
        maxTouchPoints: 5,
        hasCoarsePointer: true,
        hasFinePointer: false,
        canHover: false,
        viewportWidth: 844,
        viewportHeight: 390,
      }),
      'phone',
    );

    // Android Phone (Android + Mobile)
    assert.equal(
      classifyDeviceType({
        userAgent:
          'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36',
        platform: 'Linux armv8l',
        maxTouchPoints: 5,
        hasCoarsePointer: true,
        hasFinePointer: false,
        canHover: false,
        viewportWidth: 412,
        viewportHeight: 915,
      }),
      'phone',
    );
  });

  it('identifies Android tablets and iPads (including iPadOS desktop-mode UA) as tablet', () => {
    // Android Tablet (Android WITHOUT Mobile token)
    assert.equal(
      classifyDeviceType({
        userAgent:
          'Mozilla/5.0 (Linux; Android 14; SM-T870) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
        platform: 'Linux armv8l',
        maxTouchPoints: 10,
        hasCoarsePointer: true,
        hasFinePointer: false,
        canHover: false,
        viewportWidth: 800,
        viewportHeight: 1280,
      }),
      'tablet',
    );

    // Explicit iPad UA
    assert.equal(
      classifyDeviceType({
        userAgent:
          'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
        platform: 'iPad',
        maxTouchPoints: 5,
        hasCoarsePointer: true,
        hasFinePointer: false,
        canHover: false,
        viewportWidth: 768,
        viewportHeight: 1024,
      }),
      'tablet',
    );

    // iPadOS Safari Desktop-mode (Macintosh UA + maxTouchPoints > 1)
    assert.equal(
      classifyDeviceType({
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
        platform: 'MacIntel',
        maxTouchPoints: 5,
        hasCoarsePointer: true,
        hasFinePointer: false,
        canHover: false,
        viewportWidth: 1024,
        viewportHeight: 768,
      }),
      'tablet',
    );
  });
});

describe('isLikelyPhysicalKeyEvent (ignores virtual keyboards)', () => {
  it('rejects Android IME Process/229/Unidentified virtual keystrokes', () => {
    assert.equal(
      isLikelyPhysicalKeyEvent({
        key: 'Unidentified',
        keyCode: 229,
        isTrusted: true,
        isEditableTarget: true,
        isVirtualKeyboardOpen: true,
      }),
      false,
    );
    assert.equal(
      isLikelyPhysicalKeyEvent({
        key: 'Process',
        keyCode: 229,
        isTrusted: true,
        isEditableTarget: false,
        isVirtualKeyboardOpen: false,
      }),
      false,
    );
  });

  it('rejects normal typing, Backspace, and Enter from an on-screen virtual keyboard inside inputs', () => {
    for (const key of ['a', 'H', 'Backspace', 'Enter', ' ']) {
      assert.equal(
        isLikelyPhysicalKeyEvent({
          key,
          keyCode: 65,
          isTrusted: true,
          isEditableTarget: true,
          isVirtualKeyboardOpen: true,
        }),
        false,
      );
      assert.equal(
        isLikelyPhysicalKeyEvent({
          key,
          keyCode: 65,
          isTrusted: true,
          isEditableTarget: true,
          isVirtualKeyboardOpen: false,
        }),
        false,
      );
    }
  });

  it('detects physical Bluetooth/USB keyboard events outside inputs and hardware combos inside inputs', () => {
    // Hardware shortcut outside text fields
    assert.equal(
      isLikelyPhysicalKeyEvent({
        key: 'z',
        ctrlKey: true,
        isTrusted: true,
        isEditableTarget: false,
        isVirtualKeyboardOpen: false,
      }),
      true,
    );

    // Hardware Spacebar or P outside inputs
    assert.equal(
      isLikelyPhysicalKeyEvent({
        key: ' ',
        isTrusted: true,
        isEditableTarget: false,
        isVirtualKeyboardOpen: false,
      }),
      true,
    );

    // Cmd+Z / Esc / Tab even while inside an input box
    assert.equal(
      isLikelyPhysicalKeyEvent({
        key: 'z',
        metaKey: true,
        isTrusted: true,
        isEditableTarget: true,
        isVirtualKeyboardOpen: false,
      }),
      true,
    );
    assert.equal(
      isLikelyPhysicalKeyEvent({
        key: 'Escape',
        isTrusted: true,
        isEditableTarget: true,
        isVirtualKeyboardOpen: false,
      }),
      true,
    );
  });
});

describe('resolveShortcutUiVisibility', () => {
  it('always shows Keyboard Shortcuts on desktop and laptop', () => {
    assert.deepEqual(
      resolveShortcutUiVisibility({
        deviceType: 'desktop',
        physicalKeyboardDetected: false,
        tabletPreference: 'auto',
      }),
      {
        showShortcutsButton: true,
        showTabletKeyboardSetting: false,
        showShortcutHints: true,
      },
    );
  });

  it('always hides Keyboard Shortcuts and tablet toggle on phones even if keyboard flags change', () => {
    assert.deepEqual(
      resolveShortcutUiVisibility({
        deviceType: 'phone',
        physicalKeyboardDetected: true,
        tabletPreference: 'enabled',
      }),
      {
        showShortcutsButton: false,
        showTabletKeyboardSetting: false,
        showShortcutHints: false,
      },
    );
  });

  it('hides Shortcuts on tablets by default, reveals on physical keyboard detection or manual override', () => {
    // Default tablet: hidden, manual setting shown
    assert.deepEqual(
      resolveShortcutUiVisibility({
        deviceType: 'tablet',
        physicalKeyboardDetected: false,
        tabletPreference: 'auto',
      }),
      {
        showShortcutsButton: false,
        showTabletKeyboardSetting: true,
        showShortcutHints: false,
      },
    );

    // Tablet with Bluetooth/USB keyboard detected
    assert.deepEqual(
      resolveShortcutUiVisibility({
        deviceType: 'tablet',
        physicalKeyboardDetected: true,
        tabletPreference: 'auto',
      }),
      {
        showShortcutsButton: true,
        showTabletKeyboardSetting: true,
        showShortcutHints: true,
      },
    );

    // Tablet with manual setting enabled
    assert.deepEqual(
      resolveShortcutUiVisibility({
        deviceType: 'tablet',
        physicalKeyboardDetected: false,
        tabletPreference: 'enabled',
      }),
      {
        showShortcutsButton: true,
        showTabletKeyboardSetting: true,
        showShortcutHints: true,
      },
    );

    // Tablet manually forced off even if key event was seen
    assert.deepEqual(
      resolveShortcutUiVisibility({
        deviceType: 'tablet',
        physicalKeyboardDetected: true,
        tabletPreference: 'disabled',
      }),
      {
        showShortcutsButton: false,
        showTabletKeyboardSetting: true,
        showShortcutHints: false,
      },
    );
  });
});
