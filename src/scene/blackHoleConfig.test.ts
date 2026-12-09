import assert from 'node:assert/strict';
import test from 'node:test';

import {
  computePostMotionSoftness,
  PREVIOUS_BASELINE_VISUAL_CONFIG,
  resolveBlackHoleVisualConfig,
  SOFT_DIFFUSED_VISUAL_CONFIG,
} from './blackHoleConfig.ts';

test('default JSON configuration matches previous-round baseline exactly', () => {
  const active = resolveBlackHoleVisualConfig();
  assert.deepEqual(active, PREVIOUS_BASELINE_VISUAL_CONFIG);
  assert.equal(active.coreHorizon.shadowRadius, 0.95);
  assert.equal(active.coreHorizon.classicRimStrength, 0.95);
  assert.equal(active.coreHorizon.featherVeilOpacity, 0.0);
  assert.equal(active.photonCorona.mistOpacity, 0.0);
  assert.equal(active.motionCompensation.afterMotionSoftnessBoost, 0.0);
});

test('soft diffused preset resolves cleanly without unintended clamping', () => {
  const soft = resolveBlackHoleVisualConfig(SOFT_DIFFUSED_VISUAL_CONFIG);
  assert.deepEqual(soft, SOFT_DIFFUSED_VISUAL_CONFIG);
  assert.equal(soft.coreHorizon.shadowRadius, 0.62);
  assert.equal(soft.coreHorizon.classicRimStrength, 0.0);
  assert.equal(soft.coreHorizon.featherVeilOpacity, 1.0);
  assert.equal(soft.photonCorona.mistOpacity, 1.0);
  assert.equal(soft.accretionDisk.innerEdgeEndRatio, 1.68);
});

test('malformed or out-of-range config values clamp and fall back safely', () => {
  const clamped = resolveBlackHoleVisualConfig({
    coreHorizon: {
      ...PREVIOUS_BASELINE_VISUAL_CONFIG.coreHorizon,
      shadowRadius: -10,
      classicRimStrength: Number.NaN,
    },
  });
  assert.equal(clamped.coreHorizon.shadowRadius, 0.35);
  assert.equal(
    clamped.coreHorizon.classicRimStrength,
    PREVIOUS_BASELINE_VISUAL_CONFIG.coreHorizon.classicRimStrength,
  );
});

test('computePostMotionSoftness stays zero when boost is zero and ramps smoothly when enabled', () => {
  assert.equal(
    computePostMotionSoftness(10, 0.5, { afterMotionSoftnessBoost: 0, timeRampSeconds: 5 }),
    0,
  );

  const atZero = computePostMotionSoftness(0, 0, {
    afterMotionSoftnessBoost: 0.6,
    timeRampSeconds: 5,
  });
  const atMid = computePostMotionSoftness(2.5, 0, {
    afterMotionSoftnessBoost: 0.6,
    timeRampSeconds: 5,
  });
  const atFull = computePostMotionSoftness(5.0, 0, {
    afterMotionSoftnessBoost: 0.6,
    timeRampSeconds: 5,
  });

  assert.equal(atZero, 0);
  assert.ok(atMid > 0.25 && atMid < 0.35);
  assert.equal(atFull, 0.6);
});
