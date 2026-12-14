import { resolveHeroComposition } from './hero-composition';

export type NarrativePhase = 'capture' | 'distortion' | 'threshold' | 'transit' | 'afterglow';

export interface NarrativeState {
  progress: number;
  phase: NarrativePhase;
  phaseIndex: 1 | 2 | 3 | 4 | 5;
  phaseLabel: string;
  cameraPosition: [number, number, number];
  cameraLookAt: [number, number, number];
  cameraFov: number;
  cameraRoll: number;
  lensingStrength: number;
  diskIntensity: number;
  blackHoleScale: number;
  blackHoleOpacity: number;
  streakFactor: number;
  transitGlow: number;
  afterglowMix: number;
  heroOpacity: number;
}

export interface WorkSpatialTransform {
  visualSide: 'left' | 'right';
  visualZ: number;
  visualX: number;
  visualY: number;
  visualRotateY: number;
  visualRotateX: number;
  visualScale: number;
  visualOpacity: number;
  panelX: number;
  panelY: number;
  panelScale: number;
  panelOpacity: number;
  isInteractive: boolean;
}

export interface PulseParticleState {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
}

export interface RippleState {
  active: boolean;
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

export const MAX_RIPPLES = 3;
export const RIPPLE_COOLDOWN_MS = 280;
export const DEFAULT_RIPPLE_DURATION = 1.45;

/**
 * Attempts to spawn a subtle gravitational ripple into an inactive slot while
 * respecting both the click trigger cooldown and the concurrent ripple limit.
 */
export function trySpawnRipple(
  pool: RippleState[],
  x: number,
  y: number,
  nowMs: number,
  lastSpawnMs: number,
  cooldownMs = RIPPLE_COOLDOWN_MS,
  maxAge = DEFAULT_RIPPLE_DURATION,
): { spawned: boolean; lastSpawnMs: number } {
  if (pool.length === 0 || nowMs - lastSpawnMs < cooldownMs) {
    return { spawned: false, lastSpawnMs };
  }
  const slotIdx = pool.findIndex((r) => !r.active);
  if (slotIdx === -1) {
    return { spawned: false, lastSpawnMs };
  }
  pool[slotIdx].active = true;
  pool[slotIdx].x = x;
  pool[slotIdx].y = y;
  pool[slotIdx].age = 0;
  pool[slotIdx].maxAge = maxAge;
  return { spawned: true, lastSpawnMs: nowMs };
}

/**
 * Advances all concurrent gravitational ripples independently until each finishes.
 */
export function stepRipples(pool: RippleState[], dt: number): void {
  const clampedDt = Math.min(Math.max(dt, 0), 0.12);
  for (let i = 0; i < pool.length; i++) {
    const r = pool[i];
    if (!r.active) continue;
    r.age += clampedDt;
    if (r.age >= r.maxAge) {
      r.active = false;
    }
  }
}

export function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Scroll-responsive ease with immediate initial velocity (`initialSlope > 0`) at edge0
 * and C2 smooth deceleration (`f'(1) = f''(1) = 0`) at edge1 so early scroll ticks
 * move the scene visibly without sacrificing silky arrival into subsequent phases.
 */
export function earlyEngageEase(
  edge0: number,
  edge1: number,
  x: number,
  initialSlope = 1.8,
): number {
  const u = clamp01((x - edge0) / (edge1 - edge0));
  const k = Math.min(Math.max(initialSlope, 0.2), 3.8);
  const v = 1 - u;
  const v3 = v * v * v;
  return clamp01(1 - ((4 - k) * v3 + (k - 3) * v3 * v));
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * Math.max(0, dt)));
}

export const HERO_SNAP_TOLERANCE = 0.0004;
export const VISIBLE_BLACK_HOLE_PROGRESS_CEIL = 0.44;
export const MAX_VISIBLE_REVERSE_PROGRESS_RATE = 0.52;

/**
 * Advances smoothed scroll progress with bounded per-frame delta and capped
 * reverse traversal speed across the visible black-hole window [0, 0.44],
 * preventing sudden size pops when dragging the scrollbar back to the top.
 */
export function stepSmoothedScrollProgress(
  current: number,
  target: number,
  dt: number,
  prefersReducedMotion = false,
): number {
  const safeCurrent = clamp01(current);
  const safeTarget = clamp01(target);
  const scrollDt = Math.min(Math.max(dt, 0), 0.033);
  const lambda = prefersReducedMotion ? 16 : 3.8;
  let next = damp(safeCurrent, safeTarget, lambda, scrollDt);

  if (
    !prefersReducedMotion &&
    safeTarget < safeCurrent &&
    Math.min(safeCurrent, next) <= VISIBLE_BLACK_HOLE_PROGRESS_CEIL
  ) {
    const visibleStart = Math.min(safeCurrent, VISIBLE_BLACK_HOLE_PROGRESS_CEIL);
    const minAllowed = Math.max(
      safeTarget,
      visibleStart - MAX_VISIBLE_REVERSE_PROGRESS_RATE * scrollDt,
    );
    if (next < minAllowed) {
      next = minAllowed;
    }
  }

  if (Math.abs(next - safeTarget) <= HERO_SNAP_TOLERANCE) {
    return safeTarget;
  }
  return clamp01(next);
}

export const HERO_PHASE_END_PROGRESS = 0.48;

/**
 * Maps page scrollY into narrative progress t in [0, 1] so Phases 01-04
 * unfold generously across the Hero runway before #works enters (t = 0.48),
 * and Phase 05 (Cosmic Afterglow) spans Works, Engineering, Notes, and Horizon.
 */
export function mapScrollToNarrativeProgress(
  scrollY: number,
  heroEndScroll: number,
  maxScroll: number,
): number {
  const safeMax = Math.max(maxScroll, 1);
  const clampedScroll = Math.min(Math.max(scrollY, 0), safeMax);
  const safeHeroEnd = Math.min(Math.max(heroEndScroll, 1), safeMax);

  if (clampedScroll <= safeHeroEnd) {
    return clamp01(clampedScroll / safeHeroEnd) * HERO_PHASE_END_PROGRESS;
  }

  const remaining = Math.max(safeMax - safeHeroEnd, 1);
  return (
    HERO_PHASE_END_PROGRESS +
    clamp01((clampedScroll - safeHeroEnd) / remaining) * (1 - HERO_PHASE_END_PROGRESS)
  );
}

export const HORIZON_INVISIBLE_PROGRESS = 0.425;
export const HERO_RETURN_TARGET_THRESHOLD = 0.005;
export const HERO_RETURN_SMOOTHED_THRESHOLD = 0.025;

export interface HorizonPlaybackState {
  hasCrossedHorizon: boolean;
  returningViaShortcut: boolean;
  didInvisiblePreReset: boolean;
}

export interface HorizonPlaybackStepResult {
  resetElapsed: boolean;
  holdElapsedAtZero: boolean;
  clearTransients: boolean;
  snapScrollToTarget: boolean;
  didHeroArrivalReset: boolean;
}

export function createHorizonPlaybackState(): HorizonPlaybackState {
  return {
    hasCrossedHorizon: false,
    returningViaShortcut: false,
    didInvisiblePreReset: false,
  };
}

export function markHorizonQuickReturn(state: HorizonPlaybackState): void {
  if (state.hasCrossedHorizon) {
    state.returningViaShortcut = true;
  }
}

/**
 * Tracks whether the viewer has completed crossing the event horizon (t >= 0.48)
 * and authorizes rolling back runtime simulation state (uTime, transients, scroll lag)
 * only when returning back to the Hero origin via scroll-back or shortcut jump.
 */
export function stepHorizonPlaybackState(
  state: HorizonPlaybackState,
  targetProgress: number,
  smoothedProgress: number,
): HorizonPlaybackStepResult {
  if (smoothedProgress >= HERO_PHASE_END_PROGRESS) {
    state.hasCrossedHorizon = true;
    state.didInvisiblePreReset = false;
  }

  if (!state.hasCrossedHorizon) {
    return {
      resetElapsed: false,
      holdElapsedAtZero: false,
      clearTransients: false,
      snapScrollToTarget: false,
      didHeroArrivalReset: false,
    };
  }

  if (state.returningViaShortcut && targetProgress >= HERO_PHASE_END_PROGRESS) {
    state.returningViaShortcut = false;
  }

  // Pre-reset invisibly while blackHoleOpacity is still 0 (t >= 0.405) to avoid sudden visual pops
  if (
    !state.didInvisiblePreReset &&
    smoothedProgress >= HORIZON_INVISIBLE_PROGRESS &&
    targetProgress < HERO_PHASE_END_PROGRESS - 0.04
  ) {
    state.didInvisiblePreReset = true;
    return {
      resetElapsed: true,
      holdElapsedAtZero: state.returningViaShortcut,
      clearTransients: true,
      snapScrollToTarget: false,
      didHeroArrivalReset: false,
    };
  }

  // Finalize rollback to fresh page-load initial state upon returning to Hero
  if (
    targetProgress <= HERO_RETURN_TARGET_THRESHOLD &&
    smoothedProgress <= HERO_RETURN_SMOOTHED_THRESHOLD
  ) {
    state.hasCrossedHorizon = false;
    state.returningViaShortcut = false;
    state.didInvisiblePreReset = false;
    return {
      resetElapsed: true,
      holdElapsedAtZero: false,
      clearTransients: true,
      snapScrollToTarget: Math.abs(smoothedProgress - targetProgress) <= HERO_SNAP_TOLERANCE,
      didHeroArrivalReset: true,
    };
  }

  return {
    resetElapsed: false,
    holdElapsedAtZero: state.returningViaShortcut && state.didInvisiblePreReset,
    clearTransients: false,
    snapScrollToTarget: false,
    didHeroArrivalReset: false,
  };
}

export function computeNarrativeCameraPose(t: number): {
  camX: number;
  camY: number;
  camZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
} {
  const safeT = clamp01(t);
  const p12 = earlyEngageEase(0.0, 0.25, safeT, 2.15);
  const p23 = smootherstep(0.19, 0.36, safeT);
  const p34 = smootherstep(0.32, 0.445, safeT);
  const p45 = smootherstep(0.39, 0.478, safeT);
  const afterglowDrift = clamp01((safeT - 0.48) / 0.52);

  const camX = lerp(lerp(-1.15, -0.32, p12), lerp(0.02, 0.0, p34), p23);
  const camY = lerp(lerp(-0.42, 0.1, p12), lerp(0.04, 0.0, p34), p23);
  const camZ =
    lerp(lerp(7.6, 3.75, p12), lerp(2.15, -3.6, p34), p23) - p45 * 0.6 - afterglowDrift * 0.4;

  const lookT = earlyEngageEase(0.0, 0.3, safeT, 1.75);
  const lookX = lerp(0.88, 0.0, lookT);
  const lookY = lerp(0.32, 0.0, lookT);
  const lookZ = lerp(0.0, -5.2, p34) - p45 * 1.2;

  return { camX, camY, camZ, lookX, lookY, lookZ };
}

export function computeNarrativeCamZ(t: number): number {
  return computeNarrativeCameraPose(t).camZ;
}

/**
 * Maps normalized document scroll progress t in [0, 1] into a continuous,
 * unhurried 5-phase cinematic black-hole camera & optical narrative state.
 */
export function computeNarrativeState(rawProgress: number): NarrativeState {
  const t = clamp01(rawProgress);

  let phase: NarrativePhase = 'capture';
  let phaseIndex: 1 | 2 | 3 | 4 | 5 = 1;
  let phaseLabel = 'Gravitational Capture';

  if (t >= 0.48) {
    phase = 'afterglow';
    phaseIndex = 5;
    phaseLabel = 'Cosmic Afterglow';
  } else if (t >= 0.375) {
    phase = 'transit';
    phaseIndex = 4;
    phaseLabel = 'Spacetime Transit';
  } else if (t >= 0.26) {
    phase = 'threshold';
    phaseIndex = 3;
    phaseLabel = 'Critical Threshold';
  } else if (t >= 0.13) {
    phase = 'distortion';
    phaseIndex = 2;
    phaseLabel = 'Spacetime Distortion';
  }

  // Overlapping eases for immediate initial scroll engagement and filmic camera crane continuity
  const p12 = earlyEngageEase(0.0, 0.25, t, 2.15); // Capture -> Spacetime Distortion
  const p23 = smootherstep(0.19, 0.36, t); // Distortion -> Critical Threshold
  const p34 = smootherstep(0.32, 0.445, t); // Threshold -> Spacetime Transit
  const p45 = smootherstep(0.39, 0.478, t); // Transit -> Serene Cosmic Afterglow

  // Hero typography clears naturally as gravitational pull begins
  const heroOpacity = 1 - smoothstep(0.03, 0.125, t);

  // Camera glides from oblique cinema-poster vantage right through the glowing horizon ring,
  // then rests in serene open space during Works / Cases / Notes.
  const { camX, camY, camZ, lookX, lookY, lookZ } = computeNarrativeCameraPose(t);

  // Breathing relativistic FOV surge peaks during Threshold -> Transit with zero onset/exit kink (sin^2)
  const fovBell = Math.pow(Math.sin(clamp01((t - 0.23) / 0.24) * Math.PI), 2);
  const cameraFov = lerp(44, 45, p45) + fovBell * 15;

  // Gentle counter-roll leveling begins smoothly from initial scroll as camera aligns with singularity axis
  const cameraRoll = lerp(-0.18, 0.0, earlyEngageEase(0.0, 0.36, t, 1.75));

  // Optical properties: lensing & disk intensity awaken immediately on scroll, swell to Critical Threshold,
  // then dissolve completely before Phase 05 Cosmic Afterglow arrives (zero pinch over Works).
  const lensingStrength =
    0.42 + 0.58 * earlyEngageEase(0.0, 0.3, t, 1.75) - 1.0 * smootherstep(0.35, 0.445, t);

  const diskIntensity = 1.0 + 0.48 * earlyEngageEase(0.0, 0.32, t, 1.55) - 0.85 * p45;

  const blackHoleScale = 1.0 + 0.12 * p12 + 0.43 * p23 + 1.65 * p34;

  const blackHoleOpacity = 1 - smootherstep(0.33, 0.42, t);

  // Relativistic warp streaks rise through Threshold/Transit and return to zero in Afterglow
  const streakFactor = smoothstep(0.22, 0.31, t) * (1 - smoothstep(0.38, 0.445, t));

  // Restrained, narrow peripheral relativistic portal ring during Spacetime Transit (preserves deep obsidian core)
  const transitBell = Math.exp(-Math.pow((t - 0.405) / 0.044, 2));
  const transitGlow = transitBell * 0.28;

  // Flowing cosmic afterglow ribbons open gently across Phase 05
  const afterglowMix = p45;

  return {
    progress: t,
    phase,
    phaseIndex,
    phaseLabel,
    cameraPosition: [camX, camY, camZ],
    cameraLookAt: [lookX, lookY, lookZ],
    cameraFov,
    cameraRoll,
    lensingStrength: clamp01(lensingStrength),
    diskIntensity: Math.max(0.18, diskIntensity),
    blackHoleScale,
    blackHoleOpacity,
    streakFactor: clamp01(streakFactor),
    transitGlow,
    afterglowMix,
    heroOpacity,
  };
}

export interface HeroViewportFraming {
  camXOffset: number;
  camYOffset: number;
  camZOffset: number;
  lookXOffset: number;
  lookYOffset: number;
  lookZOffset: number;
}

const HERO_BASE_CAM: [number, number, number] = [-1.15, -0.42, 7.6];
const HERO_BH_WORLD: [number, number, number] = [0.88, 0.32, 0.0];
const HERO_BASE_FOV_DEG = 44;
const HERO_BASE_ROLL_RAD = -0.18;
const HERO_SHADOW_RADIUS = 0.95;
const HERO_JOIN_T = 0.3;
const HERO_JOIN_NARRATIVE_Z = computeNarrativeCamZ(HERO_JOIN_T);

/**
 * Computes responsive initial Hero camera framing offsets from the shared
 * composition system (`resolveHeroComposition`) so the Black Hole core lands
 * at its target screen coordinates and core diameter, then glides with C2
 * continuity and strictly monotonic inward Z into Phase 03 horizon transit.
 */
export function computeHeroViewportFraming(
  viewportWidth: number,
  viewportHeight: number,
  rawProgress: number,
  shadowRadius = HERO_SHADOW_RADIUS,
): HeroViewportFraming {
  const t = clamp01(rawProgress);
  if (t >= HERO_JOIN_T) {
    return {
      camXOffset: 0,
      camYOffset: 0,
      camZOffset: 0,
      lookXOffset: 0,
      lookYOffset: 0,
      lookZOffset: 0,
    };
  }

  const pose = computeNarrativeCameraPose(t);
  const travelNorm = clamp01(
    (HERO_BASE_CAM[2] - pose.camZ) / Math.max(HERO_BASE_CAM[2] - HERO_JOIN_NARRATIVE_Z, 0.5),
  );
  const posZWeight = 1 - smootherstep(0, 1, travelNorm);
  const poseWeight = 1 - earlyEngageEase(0.0, HERO_JOIN_T, t, 1.8);
  if (posZWeight <= 0.0001 && poseWeight <= 0.0001) {
    return {
      camXOffset: 0,
      camYOffset: 0,
      camZOffset: 0,
      lookXOffset: 0,
      lookYOffset: 0,
      lookZOffset: 0,
    };
  }

  const comp = resolveHeroComposition(viewportWidth, viewportHeight);
  const tanHalfFov = Math.tan((HERO_BASE_FOV_DEG * Math.PI) / 360);
  const safeShadowRadius = Math.max(shadowRadius, 0.35);

  // Perspective distance along camera optical axis so core sphere projects to target height fraction
  const targetHalfH = safeShadowRadius / Math.max(comp.bhCoreDiameterHeightFrac, 0.12);
  const targetOpticalDist = targetHalfH / tanHalfFov;

  // Target screen NDC (X: -1 left..+1 right, Y: -1 bottom..+1 top)
  const targetNdcX = comp.bhCenterX * 2 - 1;
  const targetNdcY = 1 - comp.bhCenterY * 2;
  const offsetRightRolled = targetNdcX * comp.aspect * targetHalfH;
  const offsetUpRolled = targetNdcY * targetHalfH;

  // Compensate for initial camera Z roll (-0.18 rad) so screen placement stays exact
  const cosR = Math.cos(HERO_BASE_ROLL_RAD);
  const sinR = Math.sin(HERO_BASE_ROLL_RAD);
  const dRight = cosR * offsetRightRolled - sinR * offsetUpRolled;
  const dUp = sinR * offsetRightRolled + cosR * offsetUpRolled;

  // Base unit ray from BH toward camera preserves the signature oblique disk tilt
  const vx = HERO_BASE_CAM[0] - HERO_BH_WORLD[0];
  const vy = HERO_BASE_CAM[1] - HERO_BH_WORLD[1];
  const vz = HERO_BASE_CAM[2] - HERO_BH_WORLD[2];
  const baseDist = Math.hypot(vx, vy, vz);
  const uvx = vx / baseDist;
  const uvy = vy / baseDist;
  const uvz = vz / baseDist;

  // Keep projected optical Z distance calibrated when target sits off-axis
  const offAxisSq = dRight * dRight + dUp * dUp;
  const desiredCamDist = Math.sqrt(targetOpticalDist * targetOpticalDist + offAxisSq);
  const heroCamX = HERO_BH_WORLD[0] + uvx * desiredCamDist;
  const heroCamY = HERO_BH_WORLD[1] + uvy * desiredCamDist;
  const heroCamZ = HERO_BH_WORLD[2] + uvz * desiredCamDist;

  // Forward vector from camera toward BH: f = -uv
  const fx = -uvx;
  const fy = -uvy;
  const fz = -uvz;

  // Camera right = normalize(f x worldUp(0,1,0)) = normalize(-fz, 0, fx)
  const rxRaw = -fz;
  const rzRaw = fx;
  const rLen = Math.hypot(rxRaw, rzRaw) || 1;
  const rx = rxRaw / rLen;
  const ry = 0;
  const rz = rzRaw / rLen;

  // Camera up = r x f
  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;

  // Shift lookAt away from BH so BH projects onto (targetNdcX, targetNdcY)
  const heroLookX = HERO_BH_WORLD[0] - (dRight * rx + dUp * ux);
  const heroLookY = HERO_BH_WORLD[1] - (dRight * ry + dUp * uy);
  const heroLookZ = HERO_BH_WORLD[2] - (dRight * rz + dUp * uz);

  return {
    camXOffset: (heroCamX - pose.camX) * poseWeight,
    camYOffset: (heroCamY - pose.camY) * poseWeight,
    camZOffset: (heroCamZ - HERO_BASE_CAM[2]) * posZWeight,
    lookXOffset: (heroLookX - pose.lookX) * poseWeight,
    lookYOffset: (heroLookY - pose.lookY) * poseWeight,
    lookZOffset: (heroLookZ - pose.lookZ) * poseWeight,
  };
}

/**
 * Computes overlapping local progress [0, 1] for work `index` inside a single
 * unified exhibition stage so work `i+1` starts emerging in the far distance
 * right as work `i` begins its exit, avoiding any inter-section seam.
 */
export function computeUnifiedWorkProgress(
  rawStageProgress: number,
  index: number,
  totalWorks: number,
): number {
  const u = clamp01(rawStageProgress);
  if (totalWorks <= 1) return u;
  const windowSpan = 0.36;
  const step = (1 - windowSpan) / (totalWorks - 1);
  const start = index * step;
  return clamp01((u - start) / windowSpan);
}

/**
 * Computes responsive, continuous 3D transform for each Selected Work:
 * - Zero dead-zone stalls: subtle orbital drift keeps the showcase responsive across 100% of scroll travel.
 * - Agile pitch-tilted approach (0.00-0.36): rises cleanly from +46deg flat depth (-320px Z, 0.58x) to upright.
 * - Staggered Liquid Glass panel (0.22-0.44): enters smoothly once any prior panel has cleared (p >= 0.80).
 * - Continuous exit (0.70-0.96): glides forward past camera as the next work rises in deep orbit.
 */
export function computeWorkTransform(
  rawLocalProgress: number,
  index: number,
): WorkSpatialTransform {
  const p = clamp01(rawLocalProgress);
  const visualSide: 'left' | 'right' = index % 2 === 0 ? 'left' : 'right';
  const dir = visualSide === 'left' ? -1 : 1;

  const enterT = smootherstep(0.0, 0.42, p);
  const driftT = clamp01((p - 0.36) / 0.36);
  const exitT = smootherstep(0.68, 0.88, p);

  const visualZ = lerp(-360, -8, enterT) + lerp(0, 18, driftT) + lerp(0, 160, exitT);
  const visualX = dir * (lerp(48, 4, enterT) - lerp(0, 6, driftT) + lerp(0, 76, exitT));
  const visualY = lerp(88, 6, enterT) - lerp(0, 12, driftT) - lerp(0, 56, exitT);

  const visualRotateX = lerp(52, 2.0, enterT) - lerp(0, 4.0, driftT) - lerp(0, 10, exitT);
  const visualRotateY = dir * (lerp(-10, -1.5, enterT) + lerp(0, 2.0, driftT) - lerp(0, 7, exitT));

  const visualScale = lerp(0.52, 0.985, enterT) + lerp(0, 0.03, driftT) + lerp(0, 0.08, exitT);
  const visualOpacity = smoothstep(0.0, 0.14, p) * (1 - smoothstep(0.68, 0.84, p));

  // Liquid Glass panel waits until p >= 0.22 (after prior panel fades out cleanly by p_{i-1} = 0.78)
  const panelEnterT = smootherstep(0.22, 0.44, p);
  const panelExitT = smootherstep(0.66, 0.78, p);

  const panelX = -dir * (lerp(42, 0, panelEnterT) + lerp(0, 36, panelExitT));
  const panelY = lerp(48, 4, panelEnterT) - lerp(0, 8, driftT) - lerp(0, 36, panelExitT);
  const panelScale = lerp(0.95, 1.0, panelEnterT) - lerp(0, 0.03, panelExitT);
  const panelOpacity = smoothstep(0.22, 0.34, p) * (1 - smoothstep(0.66, 0.78, p));

  const isInteractive = p >= 0.3 && p <= 0.74;

  return {
    visualSide,
    visualZ,
    visualX,
    visualY,
    visualRotateY,
    visualRotateX,
    visualScale,
    visualOpacity,
    panelX,
    panelY,
    panelScale,
    panelOpacity,
    isInteractive,
  };
}

/**
 * Integrates one physics step for an interactive energy pulse particle
 * attracted by a central black-hole gravitational well at (bhX, bhY, bhZ).
 * Returns true if the particle was absorbed into the event horizon this step.
 */
export function stepPulseParticle(
  p: PulseParticleState,
  bhX: number,
  bhY: number,
  bhZ: number,
  horizonRadius: number,
  dt: number,
): boolean {
  if (!p.active) return false;

  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  p.age += clampedDt;
  if (p.age >= p.maxAge) {
    p.active = false;
    return false;
  }

  const dx = bhX - p.x;
  const dy = bhY - p.y;
  const dz = bhZ - p.z;
  const distSq = dx * dx + dy * dy + dz * dz;
  const dist = Math.sqrt(distSq);

  if (dist <= horizonRadius) {
    p.active = false;
    return true;
  }

  // Initial 0.18s outward expansion blends smoothly into central orbital attraction
  const pullRamp = smoothstep(0.06, 0.34, p.age);
  const invDist = 1 / Math.max(dist, 0.25);
  const nx = dx * invDist;
  const ny = dy * invDist;
  const nz = dz * invDist;

  // Gravitational acceleration + slight tangential swirl for curved arcs
  const accel = (6.8 / Math.max(distSq, 0.45)) * pullRamp;
  const swirlX = -ny * accel * 0.42;
  const swirlY = nx * accel * 0.42;

  p.vx = p.vx * (1 - 0.45 * clampedDt) + (nx * accel + swirlX) * clampedDt;
  p.vy = p.vy * (1 - 0.45 * clampedDt) + (ny * accel + swirlY) * clampedDt;
  p.vz = p.vz * (1 - 0.45 * clampedDt) + nz * accel * clampedDt;

  p.x += p.vx * clampedDt;
  p.y += p.vy * clampedDt;
  p.z += p.vz * clampedDt;

  return false;
}
