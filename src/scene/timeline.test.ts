import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';

import { resolveHeroComposition } from './hero-composition';
import {
  computeHeroViewportFraming,
  computeNarrativeState,
  computeUnifiedWorkProgress,
  computeWorkTransform,
  createHorizonPlaybackState,
  damp,
  HERO_PHASE_END_PROGRESS,
  mapScrollToNarrativeProgress,
  markHorizonQuickReturn,
  MAX_RIPPLES,
  type PulseParticleState,
  RIPPLE_COOLDOWN_MS,
  type RippleState,
  stepHorizonPlaybackState,
  stepPulseParticle,
  stepRipples,
  stepSmoothedScrollProgress,
  trySpawnRipple,
} from './timeline';

test('computeNarrativeState transitions cleanly across all 5 phases', () => {
  const capture = computeNarrativeState(0);
  assert.equal(capture.phase, 'capture');
  assert.equal(capture.phaseIndex, 1);
  assert.equal(capture.heroOpacity, 1);
  assert.equal(capture.blackHoleOpacity, 1);

  const distortion = computeNarrativeState(0.14);
  assert.equal(distortion.phase, 'distortion');
  assert.equal(distortion.phaseIndex, 2);
  assert.ok(distortion.heroOpacity < 0.05);

  const threshold = computeNarrativeState(0.29);
  assert.equal(threshold.phase, 'threshold');
  assert.equal(threshold.phaseIndex, 3);
  assert.ok(threshold.streakFactor > 0.5);

  const transit = computeNarrativeState(0.395);
  assert.equal(transit.phase, 'transit');
  assert.equal(transit.phaseIndex, 4);
  assert.ok(transit.transitGlow > 0.16 && transit.transitGlow <= 0.32);

  const afterglow = computeNarrativeState(0.68);
  assert.equal(afterglow.phase, 'afterglow');
  assert.equal(afterglow.phaseIndex, 5);
  assert.equal(afterglow.blackHoleOpacity, 0);
  assert.equal(afterglow.streakFactor, 0);
  assert.ok(afterglow.afterglowMix > 0.95);
});

test('computeNarrativeState handles reverse clamping and monotonic bounds', () => {
  const below = computeNarrativeState(-0.5);
  const atZero = computeNarrativeState(0);
  assert.deepEqual(below, atZero);

  const above = computeNarrativeState(1.8);
  const atOne = computeNarrativeState(1);
  assert.deepEqual(above, atOne);
});

test('computeWorkTransform pitches flat at distance and moves continuously through showcase', () => {
  const early = computeWorkTransform(0.06, 0);
  assert.ok(early.visualZ < -260);
  assert.ok(early.visualRotateX > 36);
  assert.ok(early.visualScale < 0.68);
  assert.equal(early.panelOpacity, 0);

  const midEnter = computeWorkTransform(0.28, 0);
  assert.ok(midEnter.visualScale > early.visualScale && midEnter.visualScale < 0.98);
  assert.ok(midEnter.visualRotateX < early.visualRotateX && midEnter.visualRotateX > 2);
  assert.ok(midEnter.panelOpacity > 0.1 && midEnter.panelOpacity < 0.95);

  const focalStart = computeWorkTransform(0.45, 0);
  const focalEnd = computeWorkTransform(0.64, 0);
  assert.equal(focalStart.visualSide, 'left');
  assert.equal(focalStart.visualOpacity, 1);
  assert.equal(focalStart.panelOpacity, 1);
  assert.equal(focalStart.isInteractive, true);
  // Continuous subtle orbital drift guarantees zero dead-zone stalls while scrolling
  assert.ok(focalEnd.visualZ > focalStart.visualZ);
  assert.ok(focalEnd.visualY < focalStart.visualY);

  const work1Stable = computeWorkTransform(0.55, 1);
  assert.equal(work1Stable.visualSide, 'right');

  const exit = computeWorkTransform(0.95, 0);
  assert.ok(exit.visualZ > 110);
  assert.equal(exit.visualOpacity, 0);
  assert.equal(exit.isInteractive, false);
});

test('computeUnifiedWorkProgress overlaps adjacent works seamlessly without panel collision', () => {
  // At u = 0.29, Work 0 panel has exited cleanly while Work 0 visual sweeps away,
  // and Work 1's pitched visual rises gracefully with zero panel collision.
  const uHandoff = 0.29;
  const local0 = computeUnifiedWorkProgress(uHandoff, 0, 4);
  const local1 = computeUnifiedWorkProgress(uHandoff, 1, 4);
  const tf0 = computeWorkTransform(local0, 0);
  const tf1 = computeWorkTransform(local1, 1);
  assert.equal(tf0.panelOpacity, 0);
  assert.ok(tf1.visualOpacity > 0.7 && tf1.visualRotateX > 12);
  assert.equal(tf1.panelOpacity, 0);
});

test('ripple pool enforces trigger cooldown, max concurrent cap, and non-interrupting decay', () => {
  const pool: RippleState[] = Array.from({ length: MAX_RIPPLES }, () => ({
    active: false,
    x: 0,
    y: 0,
    age: 0,
    maxAge: 1.45,
  }));

  // Spawn 1st ripple
  const r1 = trySpawnRipple(pool, -0.3, 0.2, 1000, -1000);
  assert.equal(r1.spawned, true);

  // Rapid spam click within cooldown window must be ignored
  const spam = trySpawnRipple(pool, 0.1, 0.1, 1000 + RIPPLE_COOLDOWN_MS - 50, r1.lastSpawnMs);
  assert.equal(spam.spawned, false);

  for (let i = 0; i < 3; i++) stepRipples(pool, 0.1);
  const r2 = trySpawnRipple(pool, 0.4, -0.1, 1300, r1.lastSpawnMs);
  assert.equal(r2.spawned, true);

  for (let i = 0; i < 3; i++) stepRipples(pool, 0.1);
  const r3 = trySpawnRipple(pool, 0.0, 0.5, 1600, r2.lastSpawnMs);
  assert.equal(r3.spawned, true);
  assert.equal(pool.filter((r) => r.active).length, 3);

  // 4th click while pool (MAX_RIPPLES = 3) is full must be ignored rather than interrupting active ripples
  const r4 = trySpawnRipple(pool, 0.2, 0.2, 2000, r3.lastSpawnMs);
  assert.equal(r4.spawned, false);
  assert.ok(Math.abs(pool[0].age - 0.6) < 1e-6);

  // Advance 0.9s: ripple 0 finishes (1.50s >= 1.45s), freeing a slot for a new click
  for (let i = 0; i < 9; i++) {
    stepRipples(pool, 0.1);
  }
  assert.equal(pool[0].active, false);
  assert.equal(pool[1].active, true);
  assert.equal(pool[2].active, true);

  const r5 = trySpawnRipple(pool, -0.2, -0.3, 2900, r3.lastSpawnMs);
  assert.equal(r5.spawned, true);
});

test('stepPulseParticle accelerates toward black hole and is absorbed at horizon', () => {
  const p: PulseParticleState = {
    active: true,
    x: -2.0,
    y: 0.0,
    z: 0.0,
    vx: -0.4,
    vy: 0.5,
    vz: 0.0,
    age: 0,
    maxAge: 6,
  };

  let absorbed = false;
  for (let i = 0; i < 400; i++) {
    if (stepPulseParticle(p, 0, 0, 0, 0.72, 0.016)) {
      absorbed = true;
      break;
    }
  }

  assert.equal(absorbed, true);
  assert.equal(p.active, false);
});

test('damp smoothly approaches target monotonically', () => {
  const next = damp(0, 10, 8, 0.016);
  assert.ok(next > 0 && next < 10);
});

test('mapScrollToNarrativeProgress anchors Phase 05 entry to Works boundary', () => {
  const heroEnd = 4200;
  const maxScroll = 18000;

  assert.equal(mapScrollToNarrativeProgress(0, heroEnd, maxScroll), 0);
  assert.equal(mapScrollToNarrativeProgress(-100, heroEnd, maxScroll), 0);

  const midHero = mapScrollToNarrativeProgress(heroEnd * 0.55, heroEnd, maxScroll);
  assert.ok(Math.abs(midHero - HERO_PHASE_END_PROGRESS * 0.55) < 1e-6);
  assert.equal(computeNarrativeState(midHero).phase, 'threshold');

  const atWorks = mapScrollToNarrativeProgress(heroEnd, heroEnd, maxScroll);
  assert.ok(Math.abs(atWorks - HERO_PHASE_END_PROGRESS) < 1e-6);
  assert.equal(computeNarrativeState(atWorks).phase, 'afterglow');
  assert.equal(computeNarrativeState(atWorks).blackHoleOpacity, 0);

  assert.equal(mapScrollToNarrativeProgress(maxScroll, heroEnd, maxScroll), 1);
  assert.equal(mapScrollToNarrativeProgress(maxScroll + 500, heroEnd, maxScroll), 1);
});

test('horizon playback state does not reset during initial Hero exploration before crossing', () => {
  const state = createHorizonPlaybackState();
  const s1 = stepHorizonPlaybackState(state, 0.25, 0.22);
  assert.equal(state.hasCrossedHorizon, false);
  assert.equal(s1.resetElapsed, false);

  const sBack = stepHorizonPlaybackState(state, 0, 0.01);
  assert.equal(sBack.resetElapsed, false);
  assert.equal(sBack.didHeroArrivalReset, false);
});

test('horizon playback state rolls back invisibly then finalizes on wheel scroll return to Hero', () => {
  const state = createHorizonPlaybackState();
  stepHorizonPlaybackState(state, 0.68, 0.64);
  assert.equal(state.hasCrossedHorizon, true);

  // Beginning wheel scroll back while black hole is still invisible (t >= 0.425)
  const preReset = stepHorizonPlaybackState(state, 0.32, 0.45);
  assert.equal(preReset.resetElapsed, true);
  assert.equal(preReset.clearTransients, true);
  assert.equal(preReset.didHeroArrivalReset, false);
  assert.equal(state.didInvisiblePreReset, true);

  // Mid-scroll through visible Hero transit should not repeatedly reset
  const midReturn = stepHorizonPlaybackState(state, 0.15, 0.24);
  assert.equal(midReturn.resetElapsed, false);
  assert.equal(midReturn.holdElapsedAtZero, false);

  // Arriving near Hero origin completes rollback without snapping across a visible size gap
  const arrival = stepHorizonPlaybackState(state, 0.0, 0.015);
  assert.equal(arrival.resetElapsed, true);
  assert.equal(arrival.clearTransients, true);
  assert.equal(arrival.snapScrollToTarget, false);
  assert.equal(arrival.didHeroArrivalReset, true);
  assert.equal(state.hasCrossedHorizon, false);
  assert.equal(state.didInvisiblePreReset, false);

  // Snaps only once within sub-pixel tolerance
  const stateTiny = createHorizonPlaybackState();
  stepHorizonPlaybackState(stateTiny, 0.68, 0.64);
  const subPixelArrival = stepHorizonPlaybackState(stateTiny, 0.0, 0.0002);
  assert.equal(subPixelArrival.snapScrollToTarget, true);
  assert.equal(subPixelArrival.didHeroArrivalReset, true);

  // Next frame at Hero stays unlocked and ticks normally from 0
  const postArrival = stepHorizonPlaybackState(state, 0.0, 0.0);
  assert.equal(postArrival.resetElapsed, false);
});

test('horizon playback state holds elapsed cleanly during shortcut return and resets on landing', () => {
  const state = createHorizonPlaybackState();
  stepHorizonPlaybackState(state, 0.85, 0.82);
  markHorizonQuickReturn(state);
  assert.equal(state.returningViaShortcut, true);

  const preReset = stepHorizonPlaybackState(state, 0.0, 0.5);
  assert.equal(preReset.resetElapsed, true);
  assert.equal(preReset.holdElapsedAtZero, true);

  const midFlight = stepHorizonPlaybackState(state, 0.0, 0.2);
  assert.equal(midFlight.holdElapsedAtZero, true);
  assert.equal(midFlight.didHeroArrivalReset, false);

  const landing = stepHorizonPlaybackState(state, 0.0, 0.02);
  assert.equal(landing.resetElapsed, true);
  assert.equal(landing.snapScrollToTarget, false);
  assert.equal(landing.didHeroArrivalReset, true);
  assert.equal(landing.holdElapsedAtZero, false);
  assert.equal(state.hasCrossedHorizon, false);
  assert.equal(state.returningViaShortcut, false);
});

test('horizon playback state re-arms invisible pre-reset if user reverses halfway then crosses horizon again', () => {
  const state = createHorizonPlaybackState();
  stepHorizonPlaybackState(state, 0.65, 0.62);
  const firstPre = stepHorizonPlaybackState(state, 0.3, 0.44);
  assert.equal(firstPre.resetElapsed, true);

  // User turns around at t = 0.25 and goes back past horizon
  stepHorizonPlaybackState(state, 0.6, 0.55);
  assert.equal(state.didInvisiblePreReset, false);

  // Returning again re-triggers invisible pre-reset
  const secondPre = stepHorizonPlaybackState(state, 0.2, 0.43);
  assert.equal(secondPre.resetElapsed, true);
});

test('computeHeroViewportFraming projects Black Hole to exact composition targets and converges by transit', () => {
  const bhWorld = new THREE.Vector3(0.88, 0.32, 0.0);
  const capture = computeNarrativeState(0);

  const checkCase = (w: number, h: number) => {
    const comp = resolveHeroComposition(w, h);
    const framing = computeHeroViewportFraming(w, h, 0, 0.95);
    const cam = new THREE.PerspectiveCamera(capture.cameraFov, w / h, 0.1, 120);
    cam.position.set(
      capture.cameraPosition[0] + framing.camXOffset,
      capture.cameraPosition[1] + framing.camYOffset,
      capture.cameraPosition[2] + framing.camZOffset,
    );
    cam.lookAt(
      capture.cameraLookAt[0] + framing.lookXOffset,
      capture.cameraLookAt[1] + framing.lookYOffset,
      capture.cameraLookAt[2] + framing.lookZOffset,
    );
    cam.rotateZ(capture.cameraRoll);
    cam.updateMatrixWorld();

    const projected = bhWorld.clone().project(cam);
    const screenX = (projected.x + 1) * 0.5;
    const screenY = 1 - (projected.y + 1) * 0.5;

    assert.ok(
      Math.abs(screenX - comp.bhCenterX) < 0.025,
      `Expected screenX ~${comp.bhCenterX} for ${w}x${h}, got ${screenX}`,
    );
    assert.ok(
      Math.abs(screenY - comp.bhCenterY) < 0.025,
      `Expected screenY ~${comp.bhCenterY} for ${w}x${h}, got ${screenY}`,
    );

    const viewSpace = bhWorld.clone().applyMatrix4(cam.matrixWorldInverse);
    const opticalDist = Math.abs(viewSpace.z);
    const halfH = opticalDist * Math.tan((capture.cameraFov * Math.PI) / 360);
    const projectedDiamFrac = 0.95 / halfH;
    assert.ok(
      Math.abs(projectedDiamFrac - comp.bhCoreDiameterHeightFrac) < 0.025,
      `Expected core diameter frac ~${comp.bhCoreDiameterHeightFrac} for ${w}x${h}, got ${projectedDiamFrac}`,
    );
  };

  checkCase(2560, 1440);
  checkCase(1920, 1080);
  checkCase(1366, 768);
  checkCase(3840, 2160);
  checkCase(3440, 1440);
  checkCase(834, 1194);
  checkCase(390, 844);
  checkCase(1366, 625);
  checkCase(844, 390);

  const threshold = computeHeroViewportFraming(1920, 1080, 0.3);
  assert.deepEqual(threshold, {
    camXOffset: 0,
    camYOffset: 0,
    camZOffset: 0,
    lookXOffset: 0,
    lookYOffset: 0,
    lookZOffset: 0,
  });

  // Verify strictly monotonic inward Z approach and strictly increasing projected radius
  // across Phases 01 -> 03 (no backward shrink at FOV onset or C0 kink at join)
  const cam = new THREE.PerspectiveCamera(44, 1920 / 1080, 0.1, 120);
  let prevZ = Infinity;
  let prevRad = 0;
  let prevSx: number | null = null;
  let prevFov: number | null = null;
  for (let step = 0; step <= 34; step++) {
    const t = step * 0.01;
    const st = computeNarrativeState(t);
    const fr = computeHeroViewportFraming(1920, 1080, t, 0.95);
    const z = st.cameraPosition[2] + fr.camZOffset;
    assert.ok(z <= prevZ + 1e-6, `Expected monotonic inward camZ at t=${t}, got ${z} > ${prevZ}`);
    prevZ = z;

    cam.position.set(st.cameraPosition[0] + fr.camXOffset, st.cameraPosition[1] + fr.camYOffset, z);
    cam.fov = st.cameraFov;
    cam.updateProjectionMatrix();
    cam.lookAt(
      st.cameraLookAt[0] + fr.lookXOffset,
      st.cameraLookAt[1] + fr.lookYOffset,
      st.cameraLookAt[2] + fr.lookZOffset,
    );
    cam.rotateZ(st.cameraRoll);
    cam.updateMatrixWorld();

    const proj = bhWorld.clone().project(cam);
    const sx = (proj.x + 1) * 0.5;
    const dist = cam.position.distanceTo(bhWorld);
    const halfH = dist * Math.tan((cam.fov * Math.PI) / 360);
    const rad = (0.95 * st.blackHoleScale) / (2 * halfH);
    assert.ok(
      rad >= prevRad - 1e-6,
      `Expected monotonic projected radius at t=${t}, got ${rad} < ${prevRad}`,
    );
    if (prevFov !== null && t <= 0.25) {
      assert.ok(Math.abs(st.cameraFov - prevFov) < 0.8, `Expected smooth FOV onset at t=${t}`);
    }
    if (prevSx !== null && t >= 0.18 && t <= 0.32) {
      assert.ok(Math.abs(sx - prevSx) < 0.012, `Expected smooth screenX transition at t=${t}`);
    }
    prevRad = rad;
    prevSx = sx;
    prevFov = st.cameraFov;
  }
});

test('black hole responds immediately during initial scroll into frosted-glass header zone', () => {
  const bhWorld = new THREE.Vector3(0.88, 0.32, 0.0);
  const w = 1440;
  const h = 900;

  const projectAt = (t: number) => {
    const st = computeNarrativeState(t);
    const fr = computeHeroViewportFraming(w, h, t, 0.95);
    const cam = new THREE.PerspectiveCamera(st.cameraFov, w / h, 0.1, 120);
    cam.position.set(
      st.cameraPosition[0] + fr.camXOffset,
      st.cameraPosition[1] + fr.camYOffset,
      st.cameraPosition[2] + fr.camZOffset,
    );
    cam.lookAt(
      st.cameraLookAt[0] + fr.lookXOffset,
      st.cameraLookAt[1] + fr.lookYOffset,
      st.cameraLookAt[2] + fr.lookZOffset,
    );
    cam.rotateZ(st.cameraRoll);
    cam.updateMatrixWorld();

    const proj = bhWorld.clone().project(cam);
    const dist = cam.position.distanceTo(bhWorld);
    const halfH = dist * Math.tan((cam.fov * Math.PI) / 360);
    return {
      st,
      camZ: cam.position.z,
      screenX: (proj.x + 1) * 0.5,
      coreDiamFrac: (0.95 * st.blackHoleScale) / halfH,
    };
  };

  const atOrigin = projectAt(0);
  // ~72px scroll on 5265px Hero runway => t ≈ 0.0066
  const atGlassThreshold = projectAt(0.0066);
  const atEarlyCruise = projectAt(0.02);

  assert.ok(atGlassThreshold.camZ < atOrigin.camZ - 0.18);
  assert.ok(atGlassThreshold.coreDiamFrac > atOrigin.coreDiamFrac + 0.014);
  assert.ok(atGlassThreshold.st.cameraRoll > atOrigin.st.cameraRoll + 0.004);
  assert.ok(atGlassThreshold.st.lensingStrength > atOrigin.st.lensingStrength + 0.015);
  assert.ok(atGlassThreshold.st.diskIntensity > atOrigin.st.diskIntensity + 0.01);

  assert.ok(atEarlyCruise.camZ < atGlassThreshold.camZ - 0.32);
  assert.ok(atEarlyCruise.coreDiamFrac > atGlassThreshold.coreDiamFrac + 0.028);
});

test('returning from bottom to top never causes a black-hole size snap on arrival or slow frames', () => {
  const bhWorld = new THREE.Vector3(0.88, 0.32, 0.0);
  const playback = createHorizonPlaybackState();
  stepHorizonPlaybackState(playback, 1.0, 1.0);

  const diamAt = (t: number) => {
    const st = computeNarrativeState(t);
    const fr = computeHeroViewportFraming(1440, 900, t, 0.95);
    const cam = new THREE.PerspectiveCamera(st.cameraFov, 1440 / 900, 0.1, 120);
    cam.position.set(
      st.cameraPosition[0] + fr.camXOffset,
      st.cameraPosition[1] + fr.camYOffset,
      st.cameraPosition[2] + fr.camZOffset,
    );
    cam.lookAt(
      st.cameraLookAt[0] + fr.lookXOffset,
      st.cameraLookAt[1] + fr.lookYOffset,
      st.cameraLookAt[2] + fr.lookZOffset,
    );
    cam.rotateZ(st.cameraRoll);
    cam.updateMatrixWorld();
    const dist = cam.position.distanceTo(bhWorld);
    const halfH = dist * Math.tan((cam.fov * Math.PI) / 360);
    return ((0.95 * st.blackHoleScale) / halfH) * 900;
  };

  let smoothed = 1.0;
  let prevDiam = diamAt(smoothed);
  for (let f = 1; f <= 260; f++) {
    // Alternate normal 60fps and occasional 80ms frame hiccup
    const dt = f % 9 === 0 ? 0.08 : 0.016;
    smoothed = stepSmoothedScrollProgress(smoothed, 0.0, dt, false);
    const rb = stepHorizonPlaybackState(playback, 0.0, smoothed);
    if (rb.snapScrollToTarget) {
      smoothed = 0.0;
    }
    const nextDiam = diamAt(smoothed);
    // Throughout the visible Phase 01-03 cruise (t <= 0.30), relative size step stays gradual even across 80ms frame hiccups
    if (smoothed <= 0.3) {
      const relDelta = Math.abs(nextDiam - prevDiam) / Math.max(prevDiam, 1);
      assert.ok(
        relDelta < 0.068,
        `Expected smooth return without snap at f=${f}, t=${smoothed.toFixed(4)}: ${prevDiam.toFixed(1)} -> ${nextDiam.toFixed(1)} (${(relDelta * 100).toFixed(2)}%)`,
      );
    }
    if (smoothed <= 0.03) {
      assert.ok(
        Math.abs(nextDiam - prevDiam) < 12,
        `Expected smooth arrival near origin at f=${f}, t=${smoothed.toFixed(4)}: ${prevDiam.toFixed(1)} -> ${nextDiam.toFixed(1)}`,
      );
    }
    prevDiam = nextDiam;
    if (smoothed === 0) break;
  }
  assert.equal(smoothed, 0);
});
