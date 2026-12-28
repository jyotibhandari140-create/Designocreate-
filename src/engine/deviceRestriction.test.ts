import test from 'node:test';
import assert from 'node:assert/strict';
import { isUnsupportedMobileDevice } from './deviceRestriction';

test('isUnsupportedMobileDevice restricts iPhones and iPods', () => {
  // iPhone Safari
  assert.equal(
    isUnsupportedMobileDevice({
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
      platform: 'iPhone',
    }),
    true,
  );

  // iPhone Chrome
  assert.equal(
    isUnsupportedMobileDevice({
      userAgent:
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/128.0.6613.92 Mobile/15E148 Safari/604.1',
      platform: 'iPhone',
    }),
    true,
  );

  // iPod Touch
  assert.equal(
    isUnsupportedMobileDevice({
      userAgent:
        'Mozilla/5.0 (iPod touch; CPU iPhone OS 14_8 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
      platform: 'iPod',
    }),
    true,
  );
});

test('isUnsupportedMobileDevice restricts Android phones', () => {
  // Google Pixel 8 (Android + Mobile token)
  assert.equal(
    isUnsupportedMobileDevice({
      userAgent:
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
      platform: 'Linux armv8l',
      isMobileUAData: true,
    }),
    true,
  );

  // Samsung Galaxy S23 (Android + Mobile token)
  assert.equal(
    isUnsupportedMobileDevice({
      userAgent:
        'Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Mobile Safari/537.36',
      platform: 'Linux aarch64',
    }),
    true,
  );
});

test('isUnsupportedMobileDevice allows Windows, macOS, and Linux desktop/laptop systems', () => {
  // Windows 11 Chrome Desktop
  assert.equal(
    isUnsupportedMobileDevice({
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
      platform: 'Win32',
      isMobileUAData: false,
    }),
    false,
  );

  // macOS Sonoma Safari MacBook Pro
  assert.equal(
    isUnsupportedMobileDevice({
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
      platform: 'MacIntel',
      isMobileUAData: false,
    }),
    false,
  );

  // Linux Ubuntu Desktop / Laptop
  assert.equal(
    isUnsupportedMobileDevice({
      userAgent:
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
      platform: 'Linux x86_64',
      isMobileUAData: false,
    }),
    false,
  );

  // Windows Touchscreen Laptop (touch points > 0, but NOT a mobile phone)
  assert.equal(
    isUnsupportedMobileDevice({
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
      platform: 'Win32',
      maxTouchPoints: 10,
      isMobileUAData: false,
    }),
    false,
  );
});

test('isUnsupportedMobileDevice honors query parameter overrides for automated testing', () => {
  assert.equal(isUnsupportedMobileDevice({ searchParams: '?test_mobile=1' }), true);
  assert.equal(isUnsupportedMobileDevice({ searchParams: '?mobile_blocked=1' }), true);
  assert.equal(
    isUnsupportedMobileDevice({
      searchParams: '?force_desktop=1',
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
    }),
    false,
  );
});
