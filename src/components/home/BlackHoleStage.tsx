import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

import { spaceAudioEngine } from '@/audio/space-audio';
import { computePostMotionSoftness, resolveBlackHoleVisualConfig } from '@/scene/blackHoleConfig';
import { computeHeroHudMetrics } from '@/scene/hero-hud';
import {
  createAdaptiveQualityState,
  getQualityBudget,
  parseQualityQueryParam,
  type QualityBudget,
  stepAdaptiveQuality,
} from '@/scene/quality';
import {
  ACCRETION_DISK_FRAGMENT,
  ACCRETION_DISK_VERTEX,
  COSMIC_PARTICLES_FRAGMENT,
  COSMIC_PARTICLES_VERTEX,
  LENSING_SKY_FRAGMENT,
  LENSING_SKY_VERTEX,
  PHOTON_RING_FRAGMENT,
  PHOTON_RING_VERTEX,
  PULSE_PARTICLES_FRAGMENT,
  PULSE_PARTICLES_VERTEX,
  SHADOW_CORE_FRAGMENT,
  SHADOW_FEATHER_FRAGMENT,
} from '@/scene/shaders';
import {
  computeHeroViewportFraming,
  computeNarrativeState,
  createHorizonPlaybackState,
  damp,
  DEFAULT_RIPPLE_DURATION,
  mapScrollToNarrativeProgress,
  markHorizonQuickReturn,
  MAX_RIPPLES,
  type NarrativePhase,
  type PulseParticleState,
  type RippleState,
  stepHorizonPlaybackState,
  stepPulseParticle,
  stepRipples,
  trySpawnRipple,
} from '@/scene/timeline';
import { readBrowserTouchChromeFlag, resolveNextViewportDimensions } from '@/scene/viewport-lock';

interface BlackHoleStageProps {
  mode?: 'full' | 'serene';
  onPhaseUpdate?: (
    phase: NarrativePhase,
    phaseIndex: number,
    phaseLabel: string,
    progress: number,
  ) => void;
}

const MAX_PULSE_PARTICLES = 144;
const _vec3 = new THREE.Vector3();
const _targetVec3 = new THREE.Vector3();
const _bhWorld = new THREE.Vector3(0.88, 0.32, 0.0);

function detectSoftwareGl(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return true;
  }
}

export default function BlackHoleStage({ mode = 'full', onPhaseUpdate }: BlackHoleStageProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const transitOverlayRef = useRef<HTMLDivElement | null>(null);
  const phaseCallbackRef = useRef(onPhaseUpdate);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    phaseCallbackRef.current = onPhaseUpdate;
  }, [onPhaseUpdate]);

  useEffect(() => {
    const container = mountRef.current;
    const viewportRoot = viewportRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const readMeasuredViewport = () => ({
      width: Math.max(Math.round(viewportRoot?.clientWidth || window.innerWidth), 1),
      height: Math.max(Math.round(viewportRoot?.clientHeight || window.innerHeight), 1),
    });

    const initialViewport = readMeasuredViewport();
    let viewportWidth = initialViewport.width;
    let viewportHeight = initialViewport.height;

    const isSoftwareGl = detectSoftwareGl();
    const forcedTier =
      typeof window !== 'undefined' ? parseQualityQueryParam(window.location.search) : null;
    const qualityState = createAdaptiveQualityState(
      { isSoftwareGl, prefersReducedMotion, forcedTier },
      performance.now(),
    );
    let currentBudget: QualityBudget = getQualityBudget(qualityState.tier);
    const computeEffectiveDpr = (budget: QualityBudget) =>
      Math.min(window.devicePixelRatio || 1, budget.dprCap);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl && currentBudget.tier === 'high',
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      document.documentElement.dataset.webglState = 'fallback';
      document.documentElement.dataset.qualityTier = currentBudget.tier;
      requestAnimationFrame(() => setWebglFailed(true));
      return;
    }

    const dpr = computeEffectiveDpr(currentBudget);
    renderer.setPixelRatio(dpr);
    renderer.setSize(viewportWidth, viewportHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setClearColor(0x010105, 1);

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.tabIndex = -1;
    canvas.setAttribute('data-testid', 'black-hole-canvas');
    container.appendChild(canvas);
    document.documentElement.dataset.webglState = 'active';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      44,
      viewportWidth / Math.max(viewportHeight, 1),
      0.1,
      120,
    );

    const ripplePool: RippleState[] = Array.from({ length: MAX_RIPPLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      age: 0,
      maxAge: DEFAULT_RIPPLE_DURATION,
    }));
    const rippleUniformVecs: THREE.Vector3[] = Array.from(
      { length: MAX_RIPPLES },
      () => new THREE.Vector3(0, 0, -1),
    );

    const visualCfg = resolveBlackHoleVisualConfig();

    // 1. Gravitational Lensing Sky & Starfield Backdrop
    const skyUniforms = {
      uTime: { value: 0 },
      uResolution: { value: new THREE.Vector2(viewportWidth * dpr, viewportHeight * dpr) },
      uBhScreenPos: { value: new THREE.Vector2(0.64, 0.56) },
      uBhScreenRadius: { value: 0.14 },
      uLensingStrength: { value: 0.45 },
      uMouseNdc: { value: new THREE.Vector2(0, 0) },
      uMouseImpulse: { value: 0 },
      uAfterglowMix: { value: mode === 'serene' ? 1.0 : 0.0 },
      uTransitGlow: { value: 0 },
      uBlackHoleOpacity: { value: mode === 'serene' ? 0.0 : 1.0 },
      uRipples: { value: rippleUniformVecs },
      uHorizonAuraStrength: { value: visualCfg.skyShadowAndAura.horizonAuraStrength },
      uHorizonAuraWidth: { value: visualCfg.skyShadowAndAura.horizonAuraWidth },
      uShadowMaskInner: { value: visualCfg.skyShadowAndAura.shadowMaskInnerRatio },
      uShadowMaskOuter: { value: visualCfg.skyShadowAndAura.shadowMaskOuterRatio },
    };

    const skyMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: skyUniforms,
        vertexShader: LENSING_SKY_VERTEX,
        fragmentShader: LENSING_SKY_FRAGMENT,
        depthWrite: false,
        depthTest: false,
      }),
    );
    skyMesh.frustumCulled = false;
    skyMesh.renderOrder = -10;
    scene.add(skyMesh);

    // 2. Black Hole Core Group (Shadow Sphere + Photon Ring + Equatorial Disk + Lensed Halo)
    const blackHoleGroup = new THREE.Group();
    blackHoleGroup.position.copy(_bhWorld);
    scene.add(blackHoleGroup);

    const coreUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 1.15 },
      uAbsorptionFlash: { value: 0 },
      uOpacity: { value: mode === 'serene' ? 0.0 : 1.0 },
      uRimStrength: { value: visualCfg.coreHorizon.classicRimStrength },
      uRimSharpness: { value: visualCfg.coreHorizon.classicRimSharpness },
      uRimWidth: { value: visualCfg.coreHorizon.classicRimWidth },
      uMotionSoftness: { value: 0 },
    };

    const shadowCore = new THREE.Mesh(
      new THREE.SphereGeometry(visualCfg.coreHorizon.shadowRadius, 48, 48),
      new THREE.ShaderMaterial({
        uniforms: coreUniforms,
        vertexShader: PHOTON_RING_VERTEX,
        fragmentShader: SHADOW_CORE_FRAGMENT,
        transparent: true,
        depthWrite: true,
      }),
    );
    shadowCore.renderOrder = 1;
    blackHoleGroup.add(shadowCore);

    // Feathered obsidian shadow veil softening the event horizon silhouette over halo & sky
    const shadowFeatherUniforms = {
      uOpacity: { value: mode === 'serene' ? 0.0 : 1.0 },
      uFeatherOpacity: { value: visualCfg.coreHorizon.featherVeilOpacity },
      uFeatherInner: { value: visualCfg.coreHorizon.featherInnerThreshold },
    };
    const shadowFeatherVeil = new THREE.Mesh(
      new THREE.SphereGeometry(visualCfg.coreHorizon.featherVeilRadius, 48, 48),
      new THREE.ShaderMaterial({
        uniforms: shadowFeatherUniforms,
        vertexShader: PHOTON_RING_VERTEX,
        fragmentShader: SHADOW_FEATHER_FRAGMENT,
        transparent: true,
        depthWrite: false,
      }),
    );
    shadowFeatherVeil.renderOrder = 2;
    shadowFeatherVeil.visible =
      visualCfg.coreHorizon.featherVeilOpacity > 0.001 && mode !== 'serene';
    blackHoleGroup.add(shadowFeatherVeil);

    const photonUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 1.15 },
      uAbsorptionFlash: { value: 0 },
      uOpacity: { value: mode === 'serene' ? 0.0 : 1.0 },
      uMistOpacity: { value: visualCfg.photonCorona.mistOpacity },
      uMistOuterFeather: { value: visualCfg.photonCorona.mistOuterFeather },
      uMistInnerCutoff: { value: visualCfg.photonCorona.mistInnerCutoff },
      uMistBandWidth: { value: visualCfg.photonCorona.mistBandWidth },
      uMistIntensity: { value: visualCfg.photonCorona.mistIntensity },
      uMotionSoftness: { value: 0 },
    };

    // Broad additive photon corona mist shell wrapping softly around the horizon core
    const photonMistShell = new THREE.Mesh(
      new THREE.SphereGeometry(visualCfg.photonCorona.mistRadius, 48, 48),
      new THREE.ShaderMaterial({
        uniforms: photonUniforms,
        vertexShader: PHOTON_RING_VERTEX,
        fragmentShader: PHOTON_RING_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    photonMistShell.renderOrder = 5;
    photonMistShell.visible =
      (visualCfg.photonCorona.mistOpacity > 0.001 ||
        visualCfg.motionCompensation.afterMotionSoftnessBoost > 0.001) &&
      mode !== 'serene';
    blackHoleGroup.add(photonMistShell);

    // Primary oblique accretion disk matching reference images
    const diskUniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 1.08 },
      uAbsorptionFlash: { value: 0 },
      uOpacity: { value: mode === 'serene' ? 0.0 : 1.0 },
      uInnerRadius: { value: visualCfg.accretionDisk.innerRadius },
      uOuterRadius: { value: visualCfg.accretionDisk.outerRadius },
      uIsHalo: { value: 0.0 },
      uMouseNdc: { value: new THREE.Vector2(0, 0) },
      uMouseImpulse: { value: 0 },
      uInnerEdgeStart: { value: visualCfg.accretionDisk.innerEdgeStartRatio },
      uInnerEdgeEnd: { value: visualCfg.accretionDisk.innerEdgeEndRatio },
      uInnerCorePeak: { value: visualCfg.accretionDisk.innerCorePeakRatio },
      uInnerCoreWidth: { value: visualCfg.accretionDisk.innerCoreWidth },
      uMidPillarCenter: { value: visualCfg.accretionDisk.midPillarCenter },
      uMidPillarWidth: { value: visualCfg.accretionDisk.midPillarWidth },
      uOuterDecay: { value: visualCfg.accretionDisk.outerDecay },
      uOuterCoronaPower: { value: visualCfg.accretionDisk.outerCoronaPower },
      uCurtainFloor: { value: visualCfg.accretionDisk.curtainFloor },
      uCurtainExponent: { value: visualCfg.accretionDisk.curtainExponent },
      uSwirlTimeSpeed: { value: visualCfg.accretionDisk.swirlTimeSpeed },
      uGrazingFadeEnd: { value: visualCfg.accretionDisk.grazingFadeEnd },
      uMotionSoftness: { value: 0 },
    };

    const diskMesh = new THREE.Mesh(
      new THREE.RingGeometry(
        Math.max(0.4, visualCfg.accretionDisk.innerRadius * 0.85),
        visualCfg.accretionDisk.outerRadius,
        96,
        6,
      ),
      new THREE.ShaderMaterial({
        uniforms: diskUniforms,
        vertexShader: ACCRETION_DISK_VERTEX,
        fragmentShader: ACCRETION_DISK_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    // Oblique diagonal tilt mirroring ___20bd8ddc.png & ___ba01f22c.png
    // Negative X rotation brings lower foreground disk toward camera while upper arc passes behind shadow
    diskMesh.rotation.set(-Math.PI * 0.42, -0.2, -0.28);
    diskMesh.renderOrder = 4;
    blackHoleGroup.add(diskMesh);

    // Secondary gravitationally lensed Einstein halo plane positioned behind shadow core
    const haloUniforms = {
      ...diskUniforms,
      uInnerRadius: { value: visualCfg.accretionDisk.haloInnerRadius },
      uOuterRadius: { value: visualCfg.accretionDisk.haloOuterRadius },
      uIsHalo: { value: 1.0 },
    };
    const haloMesh = new THREE.Mesh(
      new THREE.RingGeometry(
        Math.max(0.4, visualCfg.accretionDisk.haloInnerRadius * 0.88),
        visualCfg.accretionDisk.haloOuterRadius,
        72,
        4,
      ),
      new THREE.ShaderMaterial({
        uniforms: haloUniforms,
        vertexShader: ACCRETION_DISK_VERTEX,
        fragmentShader: ACCRETION_DISK_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    haloMesh.position.set(0, 0, -0.35);
    haloMesh.rotation.set(0.08, 0.18, -0.14);
    haloMesh.renderOrder = 3;
    blackHoleGroup.add(haloMesh);

    // 3. Orbital Cosmic & Afterglow Particle System (1,500 particles)
    const particleCount = mode === 'serene' ? 620 : 1500;
    const pPositions = new Float32Array(particleCount * 3);
    const pSizes = new Float32Array(particleCount);
    const pPhases = new Float32Array(particleCount);
    const pSpeeds = new Float32Array(particleCount);
    const pKinds = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
      const i3 = i * 3;
      const radius = 1.4 + Math.pow(Math.random(), 1.3) * 11.5;
      const theta = Math.random() * Math.PI * 2;
      const spreadY = (Math.random() - 0.5) * (mode === 'serene' ? 6.5 : 2.6 + radius * 0.16);
      pPositions[i3] = Math.cos(theta) * radius + _bhWorld.x;
      pPositions[i3 + 1] = spreadY + _bhWorld.y;
      pPositions[i3 + 2] = Math.sin(theta) * radius - (mode === 'serene' ? 4.0 : 0.0);

      pSizes[i] = 1.2 + Math.random() * 3.2;
      pPhases[i] = Math.random() * Math.PI * 2;
      pSpeeds[i] = (0.14 + Math.random() * 0.26) / Math.pow(Math.max(radius, 1.0), 0.55);
      pKinds[i] = Math.random();
    }

    const cosmicGeo = new THREE.BufferGeometry();
    cosmicGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    cosmicGeo.setAttribute('aSize', new THREE.BufferAttribute(pSizes, 1));
    cosmicGeo.setAttribute('aPhase', new THREE.BufferAttribute(pPhases, 1));
    cosmicGeo.setAttribute('aOrbitSpeed', new THREE.BufferAttribute(pSpeeds, 1));
    cosmicGeo.setAttribute('aKind', new THREE.BufferAttribute(pKinds, 1));

    const cosmicUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: dpr },
      uStreakFactor: { value: 0 },
      uAfterglowMix: { value: mode === 'serene' ? 1.0 : 0.0 },
      uMouseNdc: { value: new THREE.Vector2(0, 0) },
      uMouseImpulse: { value: 0 },
    };

    const cosmicPoints = new THREE.Points(
      cosmicGeo,
      new THREE.ShaderMaterial({
        uniforms: cosmicUniforms,
        vertexShader: COSMIC_PARTICLES_VERTEX,
        fragmentShader: COSMIC_PARTICLES_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    cosmicPoints.frustumCulled = false;
    cosmicPoints.renderOrder = 4;
    scene.add(cosmicPoints);

    // 4. Interactive Click Gravitational Pulse Particles (pre-allocated pool)
    const pulsePool: PulseParticleState[] = Array.from({ length: MAX_PULSE_PARTICLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      maxAge: 4.5,
    }));
    const pulsePositions = new Float32Array(MAX_PULSE_PARTICLES * 3);
    const pulseLife = new Float32Array(MAX_PULSE_PARTICLES);
    const pulseSpeed = new Float32Array(MAX_PULSE_PARTICLES);
    const pulseGeo = new THREE.BufferGeometry();
    const pulsePosAttr = new THREE.BufferAttribute(pulsePositions, 3);
    const pulseLifeAttr = new THREE.BufferAttribute(pulseLife, 1);
    const pulseSpeedAttr = new THREE.BufferAttribute(pulseSpeed, 1);
    pulseGeo.setAttribute('position', pulsePosAttr);
    pulseGeo.setAttribute('aLife', pulseLifeAttr);
    pulseGeo.setAttribute('aSpeed', pulseSpeedAttr);

    const pulseMat = new THREE.ShaderMaterial({
      uniforms: { uPixelRatio: { value: dpr } },
      vertexShader: PULSE_PARTICLES_VERTEX,
      fragmentShader: PULSE_PARTICLES_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pulsePoints = new THREE.Points(pulseGeo, pulseMat);
    pulsePoints.frustumCulled = false;
    pulsePoints.renderOrder = 5;
    scene.add(pulsePoints);

    let activeParticleCount = Math.max(1, Math.round(particleCount * currentBudget.particleRatio));
    let activePulseCap = Math.min(MAX_PULSE_PARTICLES, currentBudget.pulseCap);
    let activeRippleCap = Math.min(MAX_RIPPLES, currentBudget.rippleCap);
    cosmicGeo.setDrawRange(0, activeParticleCount);
    pulseGeo.setDrawRange(0, activePulseCap);

    const applyQualityBudget = (budget: QualityBudget) => {
      currentBudget = budget;
      activeParticleCount = Math.max(1, Math.round(particleCount * budget.particleRatio));
      activePulseCap = Math.min(MAX_PULSE_PARTICLES, budget.pulseCap);
      activeRippleCap = Math.min(MAX_RIPPLES, budget.rippleCap);
      cosmicGeo.setDrawRange(0, activeParticleCount);
      pulseGeo.setDrawRange(0, activePulseCap);

      for (let i = activeRippleCap; i < MAX_RIPPLES; i++) {
        ripplePool[i].active = false;
        rippleUniformVecs[i].set(0, 0, -1);
      }

      const nextDpr = computeEffectiveDpr(budget);
      const w = viewportWidth;
      const h = Math.max(viewportHeight, 1);
      renderer.setPixelRatio(nextDpr);
      renderer.setSize(w, h, false);
      skyUniforms.uResolution.value.set(w * nextDpr, h * nextDpr);
      cosmicUniforms.uPixelRatio.value = nextDpr;
      pulseMat.uniforms.uPixelRatio.value = nextDpr;
    };

    // Interaction & Scroll State (zero React setState in rAF!)
    let targetScrollProgress = mode === 'serene' ? 0.85 : 0;
    let smoothedScrollProgress = targetScrollProgress;
    let targetMouseX = 0;
    let targetMouseY = 0;
    let smoothMouseX = 0;
    let smoothMouseY = 0;
    let targetMouseImpulse = 0;
    let mouseImpulse = 0;
    let absorptionFlash = 0;
    let lastRippleSpawnMs = -1000;
    let pulseWriteIndex = 0;
    let lastPhaseReported = '';
    let lastReportTime = 0;
    let isHidden = document.hidden;
    let rollbackCount = 0;
    const playbackState = createHorizonPlaybackState();
    let currentNarrativePhase: NarrativePhase = mode === 'serene' ? 'afterglow' : 'capture';
    let currentNarrativeProgress = targetScrollProgress;

    let cachedScrollHeight = 0;
    let cachedInnerHeight = 0;
    let cachedMaxScroll = 1;
    let cachedHeroEndScroll = 1;

    const refreshScrollBounds = () => {
      const scrollHeight = document.documentElement.scrollHeight;
      const innerHeight = Math.max(viewportHeight, 1);
      if (scrollHeight === cachedScrollHeight && innerHeight === cachedInnerHeight) return;
      cachedScrollHeight = scrollHeight;
      cachedInnerHeight = innerHeight;
      cachedMaxScroll = Math.max(scrollHeight - innerHeight, 1);
      const worksEl =
        document.querySelector<HTMLElement>('[data-horizon-anchor]') ??
        document.getElementById('works');
      cachedHeroEndScroll = worksEl
        ? Math.max(worksEl.getBoundingClientRect().top + window.scrollY - innerHeight * 0.55, 1)
        : cachedMaxScroll * 0.48;
    };

    const updateScrollTarget = () => {
      if (mode === 'serene') {
        targetScrollProgress = 0.85;
        return;
      }
      refreshScrollBounds();
      targetScrollProgress = mapScrollToNarrativeProgress(
        window.scrollY,
        cachedHeroEndScroll,
        cachedMaxScroll,
      );
    };
    updateScrollTarget();

    // Cached Hero DOM handles + last applied style values for zero-allocation 60/120fps compositing
    let heroEditorialEl: HTMLElement | null = null;
    let heroScrimEl: HTMLElement | null = null;
    let transitCaptionEl: HTMLElement | null = null;
    let lastHeroOpacityStr = '';
    let lastHeroTransformStr = '';
    let lastHeroVisibilityStr = '';
    let lastHeroPointerStr = '';
    let lastTransitOpacityStr = '';

    const syncHeroTextLayers = (progress: number, phase: NarrativePhase) => {
      if (mode !== 'full') return;
      if (!heroEditorialEl || !heroEditorialEl.isConnected) {
        heroEditorialEl = document.querySelector<HTMLElement>('[data-hero-editorial]');
      }
      if (!heroScrimEl || !heroScrimEl.isConnected) {
        heroScrimEl = document.querySelector<HTMLElement>('.hero-editorial-scrim');
      }
      if (!transitCaptionEl || !transitCaptionEl.isConnected) {
        transitCaptionEl = document.querySelector<HTMLElement>(
          '[data-testid="hero-transit-caption"]',
        );
      }

      const metrics = computeHeroHudMetrics(progress, phase);
      const opacityStr = metrics.heroFade.toFixed(4);
      const transformStr = `translate3d(0, ${metrics.heroTranslateY.toFixed(2)}px, 0)`;
      const visibilityStr = metrics.heroVisible ? 'visible' : 'hidden';
      const pointerStr = metrics.heroInteractive ? 'auto' : 'none';
      const transitOpacityStr = (metrics.transitCue ? metrics.transitCaptionOpacity : 0).toFixed(4);

      if (heroEditorialEl) {
        if (opacityStr !== lastHeroOpacityStr) {
          heroEditorialEl.style.opacity = opacityStr;
          lastHeroOpacityStr = opacityStr;
          if (heroScrimEl) {
            heroScrimEl.style.opacity = opacityStr;
          }
        }
        if (transformStr !== lastHeroTransformStr) {
          heroEditorialEl.style.transform = transformStr;
          lastHeroTransformStr = transformStr;
        }
        if (visibilityStr !== lastHeroVisibilityStr) {
          heroEditorialEl.style.visibility = visibilityStr;
          lastHeroVisibilityStr = visibilityStr;
        }
        if (pointerStr !== lastHeroPointerStr) {
          heroEditorialEl.style.pointerEvents = pointerStr;
          lastHeroPointerStr = pointerStr;
        }
      }

      if (
        transitCaptionEl &&
        transitCaptionEl.dataset.hydrated === 'true' &&
        transitOpacityStr !== lastTransitOpacityStr
      ) {
        transitCaptionEl.style.opacity = transitOpacityStr;
        lastTransitOpacityStr = transitOpacityStr;
      }
    };

    const computeCanvasNdc = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(rect.width, viewportWidth, 1);
      const h = Math.max(rect.height, viewportHeight, 1);
      return {
        nx: ((clientX - rect.left) / w) * 2 - 1,
        ny: -(((clientY - rect.top) / h) * 2 - 1),
      };
    };

    const onPointerMove = (e: PointerEvent) => {
      const { nx, ny } = computeCanvasNdc(e.clientX, e.clientY);
      const speed = Math.hypot(nx - targetMouseX, ny - targetMouseY);
      targetMouseX = nx;
      targetMouseY = ny;
      targetMouseImpulse = Math.min(1.4, targetMouseImpulse + speed * 5.2 + 0.14);
    };

    const onCanvasInteract = (e: MouseEvent) => {
      if (mode === 'serene') return;
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl &&
        targetEl.closest('a, button, input, select, textarea, [data-interactive-ui]')
      ) {
        return;
      }
      // Only trigger concurrent localized ripples & orbital sparks while black hole is active
      if (smoothedScrollProgress > 0.44) return;

      const { nx, ny } = computeCanvasNdc(e.clientX, e.clientY);
      const activePool = ripplePool.slice(0, activeRippleCap);
      const spawnRes = trySpawnRipple(activePool, nx, ny, performance.now(), lastRippleSpawnMs);
      if (!spawnRes.spawned) return;
      lastRippleSpawnMs = spawnRes.lastSpawnMs;

      _vec3.set(nx, ny, 0.5).unproject(camera);
      _vec3.sub(camera.position).normalize();
      const tHit = -camera.position.z / (_vec3.z || -1);
      const worldX = camera.position.x + _vec3.x * Math.max(2.0, Math.min(tHit, 10.0));
      const worldY = camera.position.y + _vec3.y * Math.max(2.0, Math.min(tHit, 10.0));

      const burstCount = currentBudget.tier === 'low' ? 4 : 7;
      for (let i = 0; i < burstCount; i++) {
        const slot = pulsePool[pulseWriteIndex % activePulseCap];
        pulseWriteIndex = (pulseWriteIndex + 1) % activePulseCap;
        const theta = (i / burstCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const speed = 0.72 + Math.random() * 0.75;
        slot.active = true;
        slot.x = worldX + (Math.random() - 0.5) * 0.08;
        slot.y = worldY + (Math.random() - 0.5) * 0.08;
        slot.z = (Math.random() - 0.5) * 0.25;
        slot.vx = Math.cos(theta) * speed;
        slot.vy = Math.sin(theta) * speed;
        slot.vz = (Math.random() - 0.5) * 0.4;
        slot.age = 0;
        slot.maxAge = 3.6 + Math.random() * 0.9;
      }

      spaceAudioEngine.triggerPulseChime();
    };

    let orientationSyncTimer = 0;

    const onResize = () => {
      const next = resolveNextViewportDimensions(
        { width: viewportWidth, height: viewportHeight },
        readMeasuredViewport(),
        readBrowserTouchChromeFlag(),
      );
      if (!next.changed) return;

      viewportWidth = next.width;
      viewportHeight = next.height;
      const curDpr = computeEffectiveDpr(currentBudget);
      renderer.setPixelRatio(curDpr);
      renderer.setSize(viewportWidth, viewportHeight, false);
      camera.aspect = viewportWidth / Math.max(viewportHeight, 1);
      camera.updateProjectionMatrix();
      skyUniforms.uResolution.value.set(viewportWidth * curDpr, viewportHeight * curDpr);
      cosmicUniforms.uPixelRatio.value = curDpr;
      pulseMat.uniforms.uPixelRatio.value = curDpr;
      cachedScrollHeight = 0;
      updateScrollTarget();
    };

    const onOrientationChange = () => {
      onResize();
      window.clearTimeout(orientationSyncTimer);
      orientationSyncTimer = window.setTimeout(onResize, 140);
    };

    let frameId = 0;
    let rafActive = false;
    let lastTime = performance.now();
    let ambientElapsed = 0;
    let bhElapsed = 0;
    let lastTelemetryWriteMs = -1000;
    let hasCompletedFirstFrame = false;
    let hasTelemetryAfterRender = false;
    let renderStartMs = performance.now();
    let lastGpuFrameMs = 0;
    let lastCpuRenderMs = 0;
    let isContextLost = false;
    let disposed = false;

    const stopLoop = () => {
      if (frameId) {
        if (rafActive) {
          cancelAnimationFrame(frameId);
        } else {
          clearTimeout(frameId);
        }
        frameId = 0;
        rafActive = false;
      }
    };

    const scheduleNext = () => {
      if (disposed || isHidden || isContextLost) return;
      if (isSoftwareGl) {
        rafActive = false;
        afterDraw(tick);
      } else {
        rafActive = true;
        frameId = requestAnimationFrame(tick);
      }
    };

    const onVisibilityChange = () => {
      isHidden = document.hidden;
      if (isHidden) {
        stopLoop();
        document.documentElement.dataset.renderPaused = 'true';
      } else if (!disposed && !isContextLost) {
        lastTime = performance.now();
        document.documentElement.dataset.renderPaused = 'false';
        if (!frameId) {
          scheduleNext();
        }
      }
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      isContextLost = true;
      stopLoop();
      canvas.style.opacity = '0';
      document.documentElement.dataset.webglState = 'context-lost';
      setWebglFailed(true);
    };

    const onContextRestored = () => {
      isContextLost = false;
      canvas.style.opacity = '1';
      setWebglFailed(false);
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
      applyQualityBudget(currentBudget);
      lastTime = performance.now();
      document.documentElement.dataset.webglState = 'active';
      if (!isHidden && !disposed && !frameId) {
        scheduleNext();
      }
    };

    const onReturnToOrigin = () => {
      if (mode === 'serene') return;
      markHorizonQuickReturn(playbackState);
    };

    window.addEventListener('scroll', updateScrollTarget, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('click', onCanvasInteract);
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onOrientationChange);
    window.addEventListener('blackhole:return-to-origin', onReturnToOrigin);
    document.addEventListener('visibilitychange', onVisibilityChange);
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    function afterDraw(cb: () => void) {
      if (disposed || isHidden || isContextLost) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        lastGpuFrameMs = Math.max(1, performance.now() - renderStartMs);
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed || isHidden || isContextLost) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          lastGpuFrameMs = Math.max(1, performance.now() - renderStartMs);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const writeTelemetry = (now: number, avgFrameMs: number, force = false) => {
      if (!force && now - lastTelemetryWriteMs < 240) return;
      lastTelemetryWriteMs = now;
      const effDpr = computeEffectiveDpr(currentBudget);
      const fps = avgFrameMs > 0 ? Math.min(240, 1000 / avgFrameMs) : 0;
      const ds = document.documentElement.dataset;
      ds.narrativePhase = currentNarrativePhase;
      ds.horizonCrossed = playbackState.hasCrossedHorizon ? 'true' : 'false';
      ds.bhTime = bhElapsed.toFixed(2);
      ds.ambientTime = ambientElapsed.toFixed(2);
      ds.bhRollbackCount = String(rollbackCount);
      ds.scrollProgress = currentNarrativeProgress.toFixed(4);
      ds.qualityTier = qualityState.tier;
      ds.qualitySwitchCount = String(qualityState.switchCount);
      ds.dpr = effDpr.toFixed(2);
      ds.fps = fps.toFixed(1);
      ds.frameTimeMs = avgFrameMs.toFixed(2);
      ds.lastGpuFrameMs = lastGpuFrameMs.toFixed(1);
      ds.cpuRenderMs = lastCpuRenderMs.toFixed(2);
      ds.activeParticles = String(activeParticleCount);
      ds.gpuGeometries = String(renderer.info.memory.geometries);
      ds.gpuTextures = String(renderer.info.memory.textures);
      ds.gpuPrograms = String(renderer.info.programs?.length ?? 0);
      ds.bhScreenX = skyUniforms.uBhScreenPos.value.x.toFixed(3);
      ds.bhScreenY = (1 - skyUniforms.uBhScreenPos.value.y).toFixed(3);
      ds.bhCoreDiamPct = (skyUniforms.uBhScreenRadius.value * 2).toFixed(3);
    };

    document.documentElement.dataset.renderPaused = isHidden ? 'true' : 'false';
    writeTelemetry(performance.now(), qualityState.avgFrameTimeMs, true);

    function tick() {
      frameId = 0;
      rafActive = false;
      if (disposed || isHidden || isContextLost) return;

      const now = performance.now();
      const frameDeltaMs = now - lastTime;
      const rawDt = hasCompletedFirstFrame ? Math.min(frameDeltaMs / 1000, 0.12) : 0.016;
      lastTime = now;

      let telemetryFrameMs = qualityState.avgFrameTimeMs;
      let shouldForceTelemetry = false;
      if (hasCompletedFirstFrame) {
        const sampleFrameMs = isSoftwareGl && lastGpuFrameMs > 0 ? lastGpuFrameMs : frameDeltaMs;
        const qStep = stepAdaptiveQuality(qualityState, sampleFrameMs, now);
        telemetryFrameMs = qStep.avgFrameTimeMs;
        if (qStep.changed) {
          applyQualityBudget(qStep.budget);
          shouldForceTelemetry = true;
        }
      }

      const motionScale = prefersReducedMotion ? 0.15 : 1.0;
      ambientElapsed += rawDt * motionScale;

      // Smooth cinematic crane scroll inertia with weighty orbital momentum
      const scrollLambda = prefersReducedMotion ? 16 : 3.8;
      smoothedScrollProgress = damp(
        smoothedScrollProgress,
        targetScrollProgress,
        scrollLambda,
        rawDt,
      );

      smoothMouseX = damp(smoothMouseX, targetMouseX, 5.5, rawDt);
      smoothMouseY = damp(smoothMouseY, targetMouseY, 5.5, rawDt);
      targetMouseImpulse = damp(targetMouseImpulse, 0, 2.8, rawDt);
      mouseImpulse = damp(mouseImpulse, targetMouseImpulse, 11.0, rawDt);
      absorptionFlash = damp(absorptionFlash, 0, 1.8, rawDt);
      stepRipples(ripplePool, rawDt);

      const wasShortcutReturn = playbackState.returningViaShortcut;
      const rollback =
        mode === 'full'
          ? stepHorizonPlaybackState(playbackState, targetScrollProgress, smoothedScrollProgress)
          : {
              resetElapsed: false,
              holdElapsedAtZero: false,
              clearTransients: false,
              snapScrollToTarget: false,
              didHeroArrivalReset: false,
            };

      if (rollback.snapScrollToTarget) {
        smoothedScrollProgress = targetScrollProgress;
      }

      if (rollback.clearTransients) {
        absorptionFlash = 0;
        for (let i = 0; i < MAX_PULSE_PARTICLES; i++) {
          pulsePool[i].active = false;
          pulseLife[i] = 0;
        }
        pulseLifeAttr.needsUpdate = true;

        if (rollback.didHeroArrivalReset) {
          targetMouseImpulse = 0;
          mouseImpulse = 0;
          lastRippleSpawnMs = -1000;
          for (let i = 0; i < MAX_RIPPLES; i++) {
            ripplePool[i].active = false;
            ripplePool[i].age = 0;
            rippleUniformVecs[i].set(0, 0, -1.0);
          }
        }
      }

      if (rollback.resetElapsed) {
        if (!rollback.didHeroArrivalReset || wasShortcutReturn || bhElapsed <= 0.45) {
          bhElapsed = 0;
        }
      }

      if (rollback.didHeroArrivalReset) {
        rollbackCount += 1;
        lastPhaseReported = '';
      }

      if (!rollback.holdElapsedAtZero && !rollback.resetElapsed) {
        bhElapsed += rawDt * motionScale;
      }

      const narrative = computeNarrativeState(mode === 'serene' ? 0.85 : smoothedScrollProgress);
      currentNarrativePhase = narrative.phase;
      currentNarrativeProgress = narrative.progress;

      // Full-frame-rate GPU compositor updates for Hero editorial fade & transit caption
      syncHeroTextLayers(narrative.progress, narrative.phase);

      if (narrative.phase !== lastPhaseReported) {
        document.documentElement.dataset.narrativePhase = narrative.phase;
        shouldForceTelemetry = true;
      }

      if (narrative.phase !== lastPhaseReported || now - lastReportTime > 140) {
        lastPhaseReported = narrative.phase;
        lastReportTime = now;
        phaseCallbackRef.current?.(
          narrative.phase,
          narrative.phaseIndex,
          narrative.phaseLabel,
          narrative.progress,
        );
        window.dispatchEvent(
          new CustomEvent('blackhole:phase', {
            detail: {
              phase: narrative.phase,
              phaseIndex: narrative.phaseIndex,
              phaseLabel: narrative.phaseLabel,
              progress: narrative.progress,
            },
          }),
        );
      }

      spaceAudioEngine.updateHorizonProgress(narrative.progress);

      // Update Camera: upper-right diagonal on desktop, centered upper-frame on tablet/mobile
      const framing = computeHeroViewportFraming(
        viewportWidth,
        viewportHeight,
        mode === 'serene' ? 0.85 : narrative.progress,
        visualCfg.coreHorizon.shadowRadius,
      );
      camera.position.set(
        narrative.cameraPosition[0] +
          framing.camXOffset +
          smoothMouseX * 0.18 * (1 - narrative.afterglowMix * 0.6),
        narrative.cameraPosition[1] +
          framing.camYOffset +
          smoothMouseY * 0.12 * (1 - narrative.afterglowMix * 0.6),
        narrative.cameraPosition[2] + framing.camZOffset,
      );
      _targetVec3.set(
        narrative.cameraLookAt[0] + framing.lookXOffset,
        narrative.cameraLookAt[1] + framing.lookYOffset,
        narrative.cameraLookAt[2] + framing.lookZOffset,
      );
      camera.lookAt(_targetVec3);
      camera.rotateZ(narrative.cameraRoll);
      if (Math.abs(camera.fov - narrative.cameraFov) > 0.001) {
        camera.fov = narrative.cameraFov;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();

      // Project black hole screen position & true angular radius for gravitational lensing backdrop
      _vec3.copy(_bhWorld).project(camera);
      skyUniforms.uBhScreenPos.value.set((_vec3.x + 1) * 0.5, (_vec3.y + 1) * 0.5);
      const distToBh = Math.max(camera.position.distanceTo(_bhWorld), 0.8);
      const halfHAtBh = distToBh * Math.tan((camera.fov * Math.PI) / 360);
      const projectedCoreRadius =
        (visualCfg.coreHorizon.shadowRadius * narrative.blackHoleScale) /
        Math.max(2 * halfHAtBh, 0.1);
      skyUniforms.uBhScreenRadius.value = Math.min(Math.max(projectedCoreRadius, 0.05), 0.95);
      skyUniforms.uTime.value = ambientElapsed;
      skyUniforms.uLensingStrength.value = narrative.lensingStrength;
      skyUniforms.uMouseNdc.value.set(smoothMouseX, smoothMouseY);
      skyUniforms.uMouseImpulse.value = prefersReducedMotion ? 0 : mouseImpulse;
      skyUniforms.uAfterglowMix.value = narrative.afterglowMix;
      skyUniforms.uTransitGlow.value = narrative.transitGlow;
      skyUniforms.uBlackHoleOpacity.value = mode === 'serene' ? 0 : narrative.blackHoleOpacity;
      for (let i = 0; i < MAX_RIPPLES; i++) {
        const r = ripplePool[i];
        rippleUniformVecs[i].set(r.x, r.y, r.active && !prefersReducedMotion ? r.age : -1.0);
      }

      // Update Black Hole meshes
      const motionSoftness = computePostMotionSoftness(
        bhElapsed,
        narrative.progress,
        visualCfg.motionCompensation,
      );
      blackHoleGroup.visible = mode !== 'serene' && narrative.blackHoleOpacity > 0.01;
      blackHoleGroup.scale.setScalar(narrative.blackHoleScale);

      coreUniforms.uTime.value = bhElapsed;
      coreUniforms.uIntensity.value = narrative.diskIntensity;
      coreUniforms.uAbsorptionFlash.value = absorptionFlash;
      coreUniforms.uOpacity.value = narrative.blackHoleOpacity;
      coreUniforms.uMotionSoftness.value = motionSoftness;
      shadowCore.visible = narrative.blackHoleOpacity > 0.01;

      shadowFeatherUniforms.uOpacity.value = narrative.blackHoleOpacity;
      shadowFeatherVeil.visible =
        visualCfg.coreHorizon.featherVeilOpacity > 0.001 && narrative.blackHoleOpacity > 0.01;

      photonUniforms.uTime.value = bhElapsed;
      photonUniforms.uIntensity.value = narrative.diskIntensity;
      photonUniforms.uAbsorptionFlash.value = absorptionFlash;
      photonUniforms.uOpacity.value = narrative.blackHoleOpacity;
      photonUniforms.uMotionSoftness.value = motionSoftness;
      photonMistShell.visible =
        (visualCfg.photonCorona.mistOpacity > 0.001 || motionSoftness > 0.001) &&
        narrative.blackHoleOpacity > 0.01;

      diskUniforms.uTime.value = bhElapsed;
      diskUniforms.uIntensity.value = narrative.diskIntensity;
      diskUniforms.uAbsorptionFlash.value = absorptionFlash;
      diskUniforms.uOpacity.value = narrative.blackHoleOpacity;
      diskUniforms.uMouseNdc.value.set(smoothMouseX, smoothMouseY);
      diskUniforms.uMouseImpulse.value = prefersReducedMotion ? 0 : mouseImpulse;
      diskUniforms.uMotionSoftness.value = motionSoftness;

      haloUniforms.uTime.value = bhElapsed * 0.85;
      haloUniforms.uIntensity.value = narrative.diskIntensity * 0.92;
      haloUniforms.uAbsorptionFlash.value = absorptionFlash;
      haloUniforms.uOpacity.value = narrative.blackHoleOpacity;
      haloUniforms.uMotionSoftness.value = motionSoftness;

      // Update Cosmic Particles
      cosmicUniforms.uTime.value = ambientElapsed;
      cosmicUniforms.uStreakFactor.value = narrative.streakFactor;
      cosmicUniforms.uAfterglowMix.value = narrative.afterglowMix;
      cosmicUniforms.uMouseNdc.value.set(smoothMouseX, smoothMouseY);
      cosmicUniforms.uMouseImpulse.value = prefersReducedMotion ? 0 : mouseImpulse;

      // Step Gravitational Pulse Particles
      let hasActivePulses = false;
      for (let i = 0; i < activePulseCap; i++) {
        const p = pulsePool[i];
        if (p.active) {
          hasActivePulses = true;
          const absorbed = stepPulseParticle(p, _bhWorld.x, _bhWorld.y, _bhWorld.z, 0.94, rawDt);
          if (absorbed) {
            absorptionFlash = Math.min(0.18, absorptionFlash + 0.025);
          }
        }
        const i3 = i * 3;
        if (p.active) {
          pulsePositions[i3] = p.x;
          pulsePositions[i3 + 1] = p.y;
          pulsePositions[i3 + 2] = p.z;
          pulseLife[i] = 1.0 - p.age / p.maxAge;
          pulseSpeed[i] = Math.hypot(p.vx, p.vy, p.vz);
        } else {
          pulseLife[i] = 0;
        }
      }
      if (hasActivePulses) {
        pulsePosAttr.needsUpdate = true;
        pulseLifeAttr.needsUpdate = true;
        pulseSpeedAttr.needsUpdate = true;
      }

      // Subtle peripheral relativistic edge shimmer during Transit (never muddies central void)
      if (transitOverlayRef.current) {
        transitOverlayRef.current.style.opacity = currentBudget.transitOverlayEnabled
          ? (narrative.transitGlow * 0.35).toFixed(3)
          : '0';
      }

      renderStartMs = performance.now();
      renderer.render(scene, camera);
      lastCpuRenderMs = performance.now() - renderStartMs;
      if (!hasCompletedFirstFrame) {
        hasCompletedFirstFrame = true;
      }
      if (!hasTelemetryAfterRender) {
        hasTelemetryAfterRender = true;
        shouldForceTelemetry = true;
      }
      writeTelemetry(performance.now(), telemetryFrameMs, shouldForceTelemetry);

      scheduleNext();
    }

    if (!isHidden) {
      tick();
    }

    return () => {
      disposed = true;
      stopLoop();
      window.clearTimeout(orientationSyncTimer);
      window.removeEventListener('scroll', updateScrollTarget);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('click', onCanvasInteract);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onOrientationChange);
      window.removeEventListener('blackhole:return-to-origin', onReturnToOrigin);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);

      scene.clear();
      skyMesh.geometry.dispose();
      (skyMesh.material as THREE.Material).dispose();
      shadowCore.geometry.dispose();
      (shadowCore.material as THREE.Material).dispose();
      shadowFeatherVeil.geometry.dispose();
      (shadowFeatherVeil.material as THREE.Material).dispose();
      photonMistShell.geometry.dispose();
      (photonMistShell.material as THREE.Material).dispose();
      diskMesh.geometry.dispose();
      (diskMesh.material as THREE.Material).dispose();
      haloMesh.geometry.dispose();
      (haloMesh.material as THREE.Material).dispose();
      cosmicGeo.dispose();
      (cosmicPoints.material as THREE.Material).dispose();
      pulseGeo.dispose();
      pulseMat.dispose();
      renderer.renderLists.dispose();
      renderer.dispose();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
      document.documentElement.dataset.webglState = 'disposed';
    };
  }, [mode]);

  return (
    <div ref={viewportRef} className="black-hole-stage-viewport" aria-hidden="true">
      <div
        ref={mountRef}
        className={`h-full w-full ${webglFailed ? 'cosmic-fallback-canvas' : ''}`}
      />
      <div
        ref={transitOverlayRef}
        className="pointer-events-none absolute inset-0 opacity-0"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, transparent 44%, color-mix(in srgb, var(--site-brand) 11%, transparent) 72%, transparent 94%)',
        }}
      />
    </div>
  );
}
