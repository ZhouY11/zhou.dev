import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createAdaptiveQualityState,
  getQualityBudget,
  parseQualityQueryParam,
  stepAdaptiveQuality,
} from './quality';

test('quality tier budgets reduce DPR and particle/transient cost monotonically', () => {
  const high = getQualityBudget('high');
  const balanced = getQualityBudget('balanced');
  const low = getQualityBudget('low');

  assert.ok(high.dprCap > balanced.dprCap && balanced.dprCap > low.dprCap);
  assert.ok(
    high.particleRatio > balanced.particleRatio && balanced.particleRatio > low.particleRatio,
  );
  assert.ok(low.particleRatio >= 0.3);
  assert.ok(high.rippleCap >= balanced.rippleCap && balanced.rippleCap >= low.rippleCap);
  assert.ok(high.pulseCap > balanced.pulseCap && balanced.pulseCap > low.pulseCap);
});

test('brief lag spikes do not trigger premature quality downgrade', () => {
  const state = createAdaptiveQualityState({ isSoftwareGl: false, prefersReducedMotion: false }, 0);
  assert.equal(state.tier, 'high');

  // Inject two slow outlier frames followed by smooth 60fps frames
  stepAdaptiveQuality(state, 95, 100);
  stepAdaptiveQuality(state, 42, 142);

  let now = 200;
  for (let i = 0; i < 120; i++) {
    now += 16.6;
    const res = stepAdaptiveQuality(state, 16.6, now);
    assert.equal(res.changed, false);
  }
  assert.equal(state.tier, 'high');
});

test('sustained slow frames step down high -> balanced -> low cleanly', () => {
  const state = createAdaptiveQualityState({ isSoftwareGl: false }, 0);
  let now = 0;

  // Sustained ~28ms frame times for > 5.5s (past cooldown + window)
  for (let i = 0; i < 220; i++) {
    now += 28;
    stepAdaptiveQuality(state, 28, now);
  }
  assert.equal(state.tier, 'balanced');

  // Sustained ~40ms frame times for another > 5.5s
  for (let i = 0; i < 180; i++) {
    now += 40;
    stepAdaptiveQuality(state, 40, now);
  }
  assert.equal(state.tier, 'low');
});

test('hysteresis and upgrade latch prevent frequent tier oscillation', () => {
  const state = createAdaptiveQualityState({ isSoftwareGl: false }, 0);
  let now = 0;

  // Borderline 20ms frame time must stay at high (below 22.5ms downgrade threshold)
  for (let i = 0; i < 300; i++) {
    now += 20;
    const res = stepAdaptiveQuality(state, 20, now);
    assert.equal(res.changed, false);
  }
  assert.equal(state.tier, 'high');

  // Force two downgrade/upgrade cycles and ensure session upgrade latch stops ping-ponging
  for (let cycle = 0; cycle < 4; cycle++) {
    for (let i = 0; i < 240; i++) {
      now += 28;
      stepAdaptiveQuality(state, 28, now);
    }
    for (let i = 0; i < 700; i++) {
      now += 13;
      stepAdaptiveQuality(state, 13, now);
    }
  }
  assert.ok(state.upgradeCount <= 2);
  assert.ok(state.switchCount <= 5);
});

test('forced query tier locks adaptive quality deterministically', () => {
  assert.equal(parseQualityQueryParam('?quality=balanced'), 'balanced');
  assert.equal(parseQualityQueryParam('?quality=unknown'), null);

  const locked = createAdaptiveQualityState({ forcedTier: 'balanced' }, 0);
  let now = 0;
  for (let i = 0; i < 300; i++) {
    now += 45;
    const res = stepAdaptiveQuality(locked, 45, now);
    assert.equal(res.changed, false);
    assert.equal(res.tier, 'balanced');
  }
});
