import assert from 'node:assert/strict';
import test from 'node:test';

import {
  COARSE_VERTICAL_TOOLBAR_TOLERANCE_PX,
  isTouchChromeViewport,
  resolveNextViewportDimensions,
} from './viewport-lock.ts';

test('ignores vertical-only Safari toolbar collapse/expand on iPhone & iPad (touch chrome)', () => {
  const iphoneCollapse = resolveNextViewportDimensions(
    { width: 390, height: 664 },
    { width: 390, height: 784 },
    true,
  );
  assert.deepEqual(iphoneCollapse, { width: 390, height: 664, changed: false });

  const ipadCollapse = resolveNextViewportDimensions(
    { width: 1194, height: 758 },
    { width: 1194, height: 834 },
    true,
  );
  assert.deepEqual(ipadCollapse, { width: 1194, height: 758, changed: false });

  const expandBack = resolveNextViewportDimensions(
    { width: 390, height: 784 },
    { width: 390, height: 664 },
    true,
  );
  assert.deepEqual(expandBack, { width: 390, height: 784, changed: false });
});

test('accepts orientation changes and iPad Split View width changes immediately', () => {
  const iphoneRotate = resolveNextViewportDimensions(
    { width: 390, height: 784 },
    { width: 844, height: 390 },
    true,
  );
  assert.deepEqual(iphoneRotate, { width: 844, height: 390, changed: true });

  const ipadSplitView = resolveNextViewportDimensions(
    { width: 1194, height: 834 },
    { width: 820, height: 834 },
    true,
  );
  assert.deepEqual(ipadSplitView, { width: 820, height: 834, changed: true });

  const largeVerticalJump = resolveNextViewportDimensions(
    { width: 834, height: 1194 },
    { width: 834, height: 1194 - COARSE_VERTICAL_TOOLBAR_TOLERANCE_PX - 40 },
    true,
  );
  assert.deepEqual(largeVerticalJump, {
    width: 834,
    height: 1194 - COARSE_VERTICAL_TOOLBAR_TOLERANCE_PX - 40,
    changed: true,
  });
});

test('accepts all desktop window resizes immediately on fine pointer', () => {
  const verticalDesktopResize = resolveNextViewportDimensions(
    { width: 1366, height: 768 },
    { width: 1366, height: 625 },
    false,
  );
  assert.deepEqual(verticalDesktopResize, { width: 1366, height: 625, changed: true });

  const unchanged = resolveNextViewportDimensions(
    { width: 1440, height: 900 },
    { width: 1440, height: 900 },
    false,
  );
  assert.deepEqual(unchanged, { width: 1440, height: 900, changed: false });
});

test('isTouchChromeViewport catches iPadOS Magic Keyboard (MacIntel + touch) without affecting Windows touch laptops', () => {
  assert.equal(
    isTouchChromeViewport({
      isCoarsePointer: false,
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15',
      platform: 'MacIntel',
      maxTouchPoints: 5,
    }),
    true,
  );

  assert.equal(
    isTouchChromeViewport({
      isCoarsePointer: false,
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      platform: 'Win32',
      maxTouchPoints: 10,
    }),
    false,
  );

  assert.equal(
    isTouchChromeViewport({
      isCoarsePointer: true,
      userAgent: 'Mozilla/5.0 (Linux; Android 14)',
      platform: 'Linux armv8l',
      maxTouchPoints: 5,
    }),
    true,
  );
});
