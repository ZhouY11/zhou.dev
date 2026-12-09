import rawConfig from './blackHoleVisualConfig.json' with { type: 'json' };

export interface BlackHoleVisualConfig {
  coreHorizon: {
    shadowRadius: number;
    classicRimStrength: number;
    classicRimSharpness: number;
    classicRimWidth: number;
    featherVeilOpacity: number;
    featherVeilRadius: number;
    featherInnerThreshold: number;
  };
  photonCorona: {
    mistOpacity: number;
    mistRadius: number;
    mistOuterFeather: number;
    mistInnerCutoff: number;
    mistBandWidth: number;
    mistIntensity: number;
  };
  accretionDisk: {
    innerRadius: number;
    outerRadius: number;
    haloInnerRadius: number;
    haloOuterRadius: number;
    innerEdgeStartRatio: number;
    innerEdgeEndRatio: number;
    innerCorePeakRatio: number;
    innerCoreWidth: number;
    midPillarCenter: number;
    midPillarWidth: number;
    outerDecay: number;
    outerCoronaPower: number;
    curtainFloor: number;
    curtainExponent: number;
    swirlTimeSpeed: number;
    grazingFadeEnd: number;
  };
  skyShadowAndAura: {
    horizonAuraStrength: number;
    horizonAuraWidth: number;
    shadowMaskInnerRatio: number;
    shadowMaskOuterRatio: number;
  };
  motionCompensation: {
    afterMotionSoftnessBoost: number;
    timeRampSeconds: number;
  };
}

export const PREVIOUS_BASELINE_VISUAL_CONFIG: BlackHoleVisualConfig = {
  coreHorizon: {
    shadowRadius: 0.95,
    classicRimStrength: 0.95,
    classicRimSharpness: 4.0,
    classicRimWidth: 0.16,
    featherVeilOpacity: 0.0,
    featherVeilRadius: 0.94,
    featherInnerThreshold: 0.72,
  },
  photonCorona: {
    mistOpacity: 0.0,
    mistRadius: 1.38,
    mistOuterFeather: 0.56,
    mistInnerCutoff: 0.78,
    mistBandWidth: 0.28,
    mistIntensity: 0.46,
  },
  accretionDisk: {
    innerRadius: 0.96,
    outerRadius: 7.2,
    haloInnerRadius: 0.92,
    haloOuterRadius: 3.3,
    innerEdgeStartRatio: 0.94,
    innerEdgeEndRatio: 1.14,
    innerCorePeakRatio: 1.12,
    innerCoreWidth: 0.38,
    midPillarCenter: 0.2,
    midPillarWidth: 0.24,
    outerDecay: 2.4,
    outerCoronaPower: 1.8,
    curtainFloor: 0.18,
    curtainExponent: 1.48,
    swirlTimeSpeed: 0.16,
    grazingFadeEnd: 0.24,
  },
  skyShadowAndAura: {
    horizonAuraStrength: 0.0,
    horizonAuraWidth: 0.48,
    shadowMaskInnerRatio: 0.85,
    shadowMaskOuterRatio: 1.28,
  },
  motionCompensation: {
    afterMotionSoftnessBoost: 0.0,
    timeRampSeconds: 5.0,
  },
};

export const SOFT_DIFFUSED_VISUAL_CONFIG: BlackHoleVisualConfig = {
  coreHorizon: {
    shadowRadius: 0.62,
    classicRimStrength: 0.0,
    classicRimSharpness: 4.0,
    classicRimWidth: 0.16,
    featherVeilOpacity: 1.0,
    featherVeilRadius: 0.94,
    featherInnerThreshold: 0.72,
  },
  photonCorona: {
    mistOpacity: 1.0,
    mistRadius: 1.38,
    mistOuterFeather: 0.56,
    mistInnerCutoff: 0.78,
    mistBandWidth: 0.28,
    mistIntensity: 0.46,
  },
  accretionDisk: {
    innerRadius: 0.92,
    outerRadius: 7.6,
    haloInnerRadius: 1.04,
    haloOuterRadius: 4.1,
    innerEdgeStartRatio: 0.78,
    innerEdgeEndRatio: 1.68,
    innerCorePeakRatio: 1.24,
    innerCoreWidth: 0.72,
    midPillarCenter: 0.24,
    midPillarWidth: 0.34,
    outerDecay: 2.05,
    outerCoronaPower: 1.95,
    curtainFloor: 0.36,
    curtainExponent: 1.08,
    swirlTimeSpeed: 0.08,
    grazingFadeEnd: 0.28,
  },
  skyShadowAndAura: {
    horizonAuraStrength: 0.14,
    horizonAuraWidth: 0.62,
    shadowMaskInnerRatio: 0.42,
    shadowMaskOuterRatio: 1.68,
  },
  motionCompensation: {
    afterMotionSoftnessBoost: 0.0,
    timeRampSeconds: 5.0,
  },
};

function finiteOr(val: unknown, fallback: number, min: number, max: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.min(Math.max(val, min), max);
}

export function resolveBlackHoleVisualConfig(
  partial?: Partial<BlackHoleVisualConfig>,
): BlackHoleVisualConfig {
  const src = partial ?? (rawConfig as Partial<BlackHoleVisualConfig>);
  const base = PREVIOUS_BASELINE_VISUAL_CONFIG;

  const core = src.coreHorizon ?? base.coreHorizon;
  const corona = src.photonCorona ?? base.photonCorona;
  const disk = src.accretionDisk ?? base.accretionDisk;
  const sky = src.skyShadowAndAura ?? base.skyShadowAndAura;
  const motion = src.motionCompensation ?? base.motionCompensation;

  return {
    coreHorizon: {
      shadowRadius: finiteOr(core.shadowRadius, base.coreHorizon.shadowRadius, 0.35, 1.5),
      classicRimStrength: finiteOr(
        core.classicRimStrength,
        base.coreHorizon.classicRimStrength,
        0,
        2.5,
      ),
      classicRimSharpness: finiteOr(
        core.classicRimSharpness,
        base.coreHorizon.classicRimSharpness,
        1,
        10,
      ),
      classicRimWidth: finiteOr(core.classicRimWidth, base.coreHorizon.classicRimWidth, 0.02, 0.8),
      featherVeilOpacity: finiteOr(
        core.featherVeilOpacity,
        base.coreHorizon.featherVeilOpacity,
        0,
        1,
      ),
      featherVeilRadius: finiteOr(
        core.featherVeilRadius,
        base.coreHorizon.featherVeilRadius,
        0.5,
        1.6,
      ),
      featherInnerThreshold: finiteOr(
        core.featherInnerThreshold,
        base.coreHorizon.featherInnerThreshold,
        0.2,
        0.95,
      ),
    },
    photonCorona: {
      mistOpacity: finiteOr(corona.mistOpacity, base.photonCorona.mistOpacity, 0, 1),
      mistRadius: finiteOr(corona.mistRadius, base.photonCorona.mistRadius, 0.9, 2.2),
      mistOuterFeather: finiteOr(
        corona.mistOuterFeather,
        base.photonCorona.mistOuterFeather,
        0.1,
        0.9,
      ),
      mistInnerCutoff: finiteOr(
        corona.mistInnerCutoff,
        base.photonCorona.mistInnerCutoff,
        0.3,
        0.95,
      ),
      mistBandWidth: finiteOr(corona.mistBandWidth, base.photonCorona.mistBandWidth, 0.08, 0.6),
      mistIntensity: finiteOr(corona.mistIntensity, base.photonCorona.mistIntensity, 0, 1.5),
    },
    accretionDisk: {
      innerRadius: finiteOr(disk.innerRadius, base.accretionDisk.innerRadius, 0.5, 2.0),
      outerRadius: finiteOr(disk.outerRadius, base.accretionDisk.outerRadius, 3.0, 12.0),
      haloInnerRadius: finiteOr(disk.haloInnerRadius, base.accretionDisk.haloInnerRadius, 0.5, 2.0),
      haloOuterRadius: finiteOr(disk.haloOuterRadius, base.accretionDisk.haloOuterRadius, 2.0, 8.0),
      innerEdgeStartRatio: finiteOr(
        disk.innerEdgeStartRatio,
        base.accretionDisk.innerEdgeStartRatio,
        0.4,
        1.2,
      ),
      innerEdgeEndRatio: finiteOr(
        disk.innerEdgeEndRatio,
        base.accretionDisk.innerEdgeEndRatio,
        1.0,
        2.5,
      ),
      innerCorePeakRatio: finiteOr(
        disk.innerCorePeakRatio,
        base.accretionDisk.innerCorePeakRatio,
        0.8,
        2.0,
      ),
      innerCoreWidth: finiteOr(disk.innerCoreWidth, base.accretionDisk.innerCoreWidth, 0.15, 1.5),
      midPillarCenter: finiteOr(
        disk.midPillarCenter,
        base.accretionDisk.midPillarCenter,
        0.05,
        0.6,
      ),
      midPillarWidth: finiteOr(disk.midPillarWidth, base.accretionDisk.midPillarWidth, 0.08, 0.8),
      outerDecay: finiteOr(disk.outerDecay, base.accretionDisk.outerDecay, 0.8, 5.0),
      outerCoronaPower: finiteOr(
        disk.outerCoronaPower,
        base.accretionDisk.outerCoronaPower,
        0.6,
        4.0,
      ),
      curtainFloor: finiteOr(disk.curtainFloor, base.accretionDisk.curtainFloor, 0.0, 0.85),
      curtainExponent: finiteOr(disk.curtainExponent, base.accretionDisk.curtainExponent, 0.5, 3.0),
      swirlTimeSpeed: finiteOr(disk.swirlTimeSpeed, base.accretionDisk.swirlTimeSpeed, 0.01, 0.6),
      grazingFadeEnd: finiteOr(disk.grazingFadeEnd, base.accretionDisk.grazingFadeEnd, 0.08, 0.6),
    },
    skyShadowAndAura: {
      horizonAuraStrength: finiteOr(
        sky.horizonAuraStrength,
        base.skyShadowAndAura.horizonAuraStrength,
        0,
        0.8,
      ),
      horizonAuraWidth: finiteOr(
        sky.horizonAuraWidth,
        base.skyShadowAndAura.horizonAuraWidth,
        0.15,
        1.5,
      ),
      shadowMaskInnerRatio: finiteOr(
        sky.shadowMaskInnerRatio,
        base.skyShadowAndAura.shadowMaskInnerRatio,
        0.1,
        1.2,
      ),
      shadowMaskOuterRatio: finiteOr(
        sky.shadowMaskOuterRatio,
        base.skyShadowAndAura.shadowMaskOuterRatio,
        0.8,
        2.5,
      ),
    },
    motionCompensation: {
      afterMotionSoftnessBoost: finiteOr(
        motion.afterMotionSoftnessBoost,
        base.motionCompensation.afterMotionSoftnessBoost,
        0,
        1,
      ),
      timeRampSeconds: finiteOr(
        motion.timeRampSeconds,
        base.motionCompensation.timeRampSeconds,
        0.5,
        30,
      ),
    },
  };
}

export function computePostMotionSoftness(
  elapsedSeconds: number,
  narrativeProgress: number,
  config: BlackHoleVisualConfig['motionCompensation'],
): number {
  const boost = config.afterMotionSoftnessBoost;
  if (boost <= 0.0001) return 0;
  const timeT = Math.min(Math.max(elapsedSeconds / Math.max(config.timeRampSeconds, 0.5), 0), 1);
  const scrollT = Math.min(Math.max(narrativeProgress / 0.12, 0), 1);
  const ramp = Math.max(timeT, scrollT);
  return Math.min(Math.max(ramp * boost, 0), 1);
}
