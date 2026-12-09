import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CLEAR_LOWPASS_HZ,
  computeHorizonAudioEffect,
  STILLNESS_MIN_GAIN,
  STILLNESS_MIN_LOWPASS_HZ,
} from './horizon-audio-effect';

test('audio stillness effect stays inactive in Phase 01 and Phase 05 afterglow', () => {
  const origin = computeHorizonAudioEffect(0);
  assert.equal(origin.intensity, 0);
  assert.equal(origin.lowpassCutoffHz, CLEAR_LOWPASS_HZ);
  assert.equal(origin.gainMultiplier, 1);

  const afterglow = computeHorizonAudioEffect(0.48);
  assert.equal(afterglow.intensity, 0);
  assert.equal(afterglow.lowpassCutoffHz, CLEAR_LOWPASS_HZ);
  assert.equal(afterglow.gainMultiplier, 1);

  const serene = computeHorizonAudioEffect(0.85);
  assert.equal(serene.intensity, 0);
});

test('Phase 03 delivers stronger muffled stillness while Phase 04 progressively weakens', () => {
  const p3Core = computeHorizonAudioEffect(0.3);
  assert.equal(p3Core.intensity, 1);
  assert.ok(Math.abs(p3Core.lowpassCutoffHz - STILLNESS_MIN_LOWPASS_HZ) < 0.01);
  assert.ok(Math.abs(p3Core.gainMultiplier - STILLNESS_MIN_GAIN) < 0.001);

  const p4Start = computeHorizonAudioEffect(0.375);
  const p4Mid = computeHorizonAudioEffect(0.415);
  const p4Late = computeHorizonAudioEffect(0.455);

  assert.ok(p3Core.intensity > p4Start.intensity, 'Phase 03 peak exceeds Phase 04 entry');
  assert.ok(p4Start.intensity > p4Mid.intensity, 'Phase 04 progressively weakens');
  assert.ok(p4Mid.intensity > p4Late.intensity, 'Phase 04 continues weakening toward Phase 05');

  // Cutoff opens up and gain rises back smoothly during Phase 04
  assert.ok(p3Core.lowpassCutoffHz < p4Mid.lowpassCutoffHz);
  assert.ok(p4Mid.lowpassCutoffHz < CLEAR_LOWPASS_HZ);
  assert.ok(p3Core.gainMultiplier < p4Mid.gainMultiplier);
  assert.ok(p4Mid.gainMultiplier < 1);
});

test('handles non-finite or out-of-range progress cleanly', () => {
  assert.equal(computeHorizonAudioEffect(NaN).intensity, 0);
  assert.equal(computeHorizonAudioEffect(-5).intensity, 0);
  assert.equal(computeHorizonAudioEffect(5).intensity, 0);
});
