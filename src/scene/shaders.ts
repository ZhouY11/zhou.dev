export const LENSING_SKY_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.9999, 1.0);
  }
`;

export const LENSING_SKY_FRAGMENT = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec2 uBhScreenPos;
  uniform float uBhScreenRadius;
  uniform float uLensingStrength;
  uniform vec2 uMouseNdc;
  uniform float uMouseImpulse;
  uniform float uAfterglowMix;
  uniform float uTransitGlow;
  uniform float uBlackHoleOpacity;
  uniform vec3 uRipples[3];
  uniform float uHorizonAuraStrength;
  uniform float uHorizonAuraWidth;
  uniform float uShadowMaskInner;
  uniform float uShadowMaskOuter;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.04;
      a *= 0.5;
    }
    return v;
  }

  float starLayer(vec2 uv, float scale, float density) {
    vec2 gv = fract(uv * scale) - 0.5;
    vec2 id = floor(uv * scale);
    float h = hash21(id);
    if (h < density) return 0.0;
    vec2 offset = vec2(fract(h * 17.3) - 0.5, fract(h * 39.7) - 0.5) * 0.65;
    float d = length(gv - offset);
    float twinkle = 0.72 + 0.28 * sin(uTime * (0.8 + h * 1.4) + h * 40.0);
    float core = smoothstep(0.085, 0.0, d);
    return core * twinkle * (0.45 + 0.55 * fract(h * 91.1));
  }

  vec2 applyBhLens(vec2 q, vec2 bh, float rs, float strength) {
    vec2 toBh = q - bh;
    float rBh = length(toBh);
    float bend = (rs * rs * 1.65 * strength) / max(rBh * rBh + rs * 0.14, 0.004);
    vec2 bhDir = rBh > 1e-4 ? (toBh / rBh) : vec2(0.0);
    return q - bhDir * min(bend, 0.42);
  }

  vec2 applyMouseLens(vec2 q, vec2 mouseP, float impulse, float time) {
    vec2 toMouse = q - mouseP;
    float rMouse = length(toMouse);
    float falloff = exp(-rMouse * rMouse * 24.0);
    float wave = 0.28 + 0.045 * sin(rMouse * 10.0 - time * 2.0);
    // Scales linearly with toMouse so deflection vanishes smoothly at rMouse = 0 (zero center tear/jitter)
    return toMouse * falloff * wave * impulse;
  }

  void main() {
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
    vec2 bh = (uBhScreenPos - 0.5) * vec2(aspect, 1.0);
    vec2 mouseP = uMouseNdc * 0.5 * vec2(aspect, 1.0);

    // Gravitational deflection around the black hole center
    float rBh = length(p - bh);
    float rs = max(uBhScreenRadius, 0.05);
    vec2 bhLensedP = applyBhLens(p, bh, rs, uLensingStrength);

    // Smooth localized mouse spacetime lensing
    vec2 lensedP = bhLensedP + applyMouseLens(bhLensedP, mouseP, uMouseImpulse, uTime);

    // Restrained, localized gravitational energy shimmer (max 3 concurrent)
    // Transform click origin through the same lensing fields so ripples curve around the black hole
    // and smoothly refract with cursor motion while staying pinned at the clicked coordinate
    float totalRippleGlow = 0.0;
    float totalRippleCyan = 0.0;
    for (int i = 0; i < 3; i++) {
      float age = uRipples[i].z;
      if (age >= 0.0 && age < 1.45) {
        vec2 clickP = uRipples[i].xy * 0.5 * vec2(aspect, 1.0);
        vec2 bhClickP = applyBhLens(clickP, bh, rs, uLensingStrength);
        vec2 clickLensedP = bhClickP + applyMouseLens(bhClickP, mouseP, uMouseImpulse, uTime);
        vec2 toClick = lensedP - clickLensedP;
        float rClick = length(toClick);
        float localMask = exp(-rClick * rClick * 9.5);
        float lifeEnv = smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.32, 1.45, age));
        float waveR1 = age * 0.24;
        float waveR2 = max(0.0, age - 0.14) * 0.18;
        float ring1 = exp(-pow((rClick - waveR1) / 0.015, 2.0)) * lifeEnv * localMask;
        float ring2 = exp(-pow((rClick - waveR2) / 0.012, 2.0)) * lifeEnv * localMask * 0.48;
        float combined = ring1 + ring2;
        vec2 clickDir = rClick > 1e-4 ? (toClick / rClick) : vec2(0.0);
        lensedP += clickDir * combined * 0.022;
        totalRippleGlow += ring1 * 0.14;
        totalRippleCyan += ring2 * 0.12;
      }
    }

    // Abyssal deep cosmic obsidian void (#010105) for profound depth contrast
    vec3 col = vec3(0.0024, 0.0024, 0.0074);

    // Slow-flowing Light Pillar Cosmic Afterglow currents with clear wave crests over abyssal space
    float tFlow = uTime * 0.065;
    float stream1 = fbm(lensedP * vec2(0.85, 1.45) + vec2(tFlow * 0.85, -tFlow * 0.35));
    float stream2 = fbm(lensedP * vec2(1.35, 2.10) + vec2(-tFlow * 0.65, tFlow * 0.28) + stream1 * 0.65);

    float curve1 = lensedP.y * 1.85 + lensedP.x * 0.42 + (stream1 - 0.5) * 0.85;
    float curve2 = lensedP.y * 1.65 - lensedP.x * 0.34 + (stream2 - 0.5) * 0.90 - 0.14;

    float carrier1 = exp(-curve1 * curve1 * 4.8);
    float carrier2 = exp(-curve2 * curve2 * 6.2);

    // Distinct slow-drifting caustic wave crests so motion stays calm yet clearly perceptible
    float phase1 = lensedP.x * 3.4 - lensedP.y * 1.6 + stream1 * 4.2 - uTime * 0.22;
    float phase2 = lensedP.x * 4.6 + lensedP.y * 2.1 - stream2 * 3.8 + uTime * 0.17;
    float crest1 = pow(0.5 + 0.5 * cos(phase1), 2.6);
    float crest2 = pow(0.5 + 0.5 * sin(phase2), 3.2);
    float gossamer = exp(-pow(sin(curve1 * 3.8 - uTime * 0.14), 2.0) * 14.0) * carrier1;

    vec3 deepSapphire = vec3(0.05, 0.08, 0.28);
    vec3 luminousViolet = vec3(0.42, 0.30, 0.84);
    vec3 iridescentCyan = vec3(0.26, 0.56, 0.92);
    vec3 pearlMist = vec3(0.62, 0.72, 1.0);
    vec3 afterglowCol =
      deepSapphire * (carrier1 * 0.55 + carrier2 * 0.42) +
      luminousViolet * carrier1 * crest1 * 0.72 +
      iridescentCyan * carrier2 * crest2 * 0.52 +
      pearlMist * gossamer * 0.42;

    // Subtle deep-space atmospheric haze around black hole (clears cleanly through Transit)
    vec2 nebUv = lensedP * vec2(1.0, 1.65) + vec2(uTime * 0.008, -uTime * 0.004);
    float neb1 = fbm(nebUv * 1.3);
    float neb2 = fbm(nebUv * 2.1 + neb1 * 0.55);
    float nebMask = exp(-rBh * rBh * 2.4) * pow(clamp(neb2 * 1.1, 0.0, 1.0), 2.6);
    vec3 nebColor = mix(vec3(0.025, 0.025, 0.095), vec3(0.16, 0.11, 0.36), neb1);

    col += nebColor * nebMask * mix(0.32, 0.04, clamp(uAfterglowMix + uTransitGlow * 1.6, 0.0, 1.0));
    col += afterglowCol * (0.03 + 0.95 * uAfterglowMix);
    col += vec3(0.50, 0.42, 0.88) * totalRippleGlow + vec3(0.34, 0.64, 0.94) * totalRippleCyan;

    // Sharp pinpoint starfield against deep obsidian void
    float stars = 0.0;
    stars += starLayer(lensedP + vec2(0.008 * uTime * 0.025, 0.0), 16.0, 0.88) * 0.85;
    stars += starLayer(lensedP * 1.42 + vec2(-0.006 * uTime * 0.02, 0.2), 29.0, 0.92) * 0.60;
    stars += starLayer(lensedP * 2.20 + vec2(0.3, -0.1), 46.0, 0.95) * 0.42;

    float einsteinBoost = exp(-pow((rBh - rs * 1.42) / (rs * 0.42), 2.0)) * uLensingStrength;
    vec3 starTint = mix(vec3(0.84, 0.89, 1.0), vec3(0.95, 0.88, 1.0), neb1);
    col += starTint * stars * (0.68 + einsteinBoost * 1.35);

    // Narrow peripheral Einstein ring shimmer during Spacetime Transit (zero muddy central wash)
    float rCenter = length(p);
    float portalRing = exp(-pow((rCenter - 0.54) / 0.045, 2.0));
    col += vec3(0.34, 0.30, 0.76) * portalRing * uTransitGlow * 0.34;

    // Configurable volumetric atmospheric photon aura & horizon shadow mask
    float horizonAura = exp(-pow((rBh - rs * 1.24) / max(rs * uHorizonAuraWidth, 0.01), 2.0)) * uLensingStrength;
    col += vec3(0.46, 0.38, 0.86) * horizonAura * uHorizonAuraStrength * clamp(uBlackHoleOpacity, 0.0, 1.0);

    float shadowMask = smoothstep(rs * uShadowMaskInner, rs * uShadowMaskOuter, rBh);
    col *= mix(1.0, shadowMask, clamp(uBlackHoleOpacity, 0.0, 1.0));

    gl_FragColor = vec4(col, 1.0);
  }
`;

export const ACCRETION_DISK_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vUv = uv;
    vLocalPos = position;
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0));
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

export const ACCRETION_DISK_FRAGMENT = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  uniform float uTime;
  uniform float uIntensity;
  uniform float uAbsorptionFlash;
  uniform float uOpacity;
  uniform float uInnerRadius;
  uniform float uOuterRadius;
  uniform float uIsHalo;
  uniform vec2 uMouseNdc;
  uniform float uMouseImpulse;
  uniform float uInnerEdgeStart;
  uniform float uInnerEdgeEnd;
  uniform float uInnerCorePeak;
  uniform float uInnerCoreWidth;
  uniform float uMidPillarCenter;
  uniform float uMidPillarWidth;
  uniform float uOuterDecay;
  uniform float uOuterCoronaPower;
  uniform float uCurtainFloor;
  uniform float uCurtainExponent;
  uniform float uSwirlTimeSpeed;
  uniform float uGrazingFadeEnd;
  uniform float uMotionSoftness;

  float hash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 43.13);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float smoothFbm(vec2 p) {
    float v = 0.0;
    float a = 0.55;
    mat2 m = mat2(0.84, 0.54, -0.54, 0.84);
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p = m * p * 1.72;
      a *= 0.48;
    }
    return v;
  }

  void main() {
    vec2 pos = vLocalPos.xy;
    float r = length(pos);

    if (r < uInnerRadius * min(0.86, uInnerEdgeStart) || r > uOuterRadius) {
      discard;
    }

    float normR = clamp((r - uInnerRadius) / max(uOuterRadius - uInnerRadius, 0.001), 0.0, 1.0);
    float angle = atan(pos.y, pos.x);

    float m = clamp(uMotionSoftness, 0.0, 1.0);
    float innerEdgeStart = mix(uInnerEdgeStart, min(uInnerEdgeStart, 0.78), m);
    float innerEdgeEnd = mix(uInnerEdgeEnd, max(uInnerEdgeEnd, 1.68), m);
    float coreWidth = mix(uInnerCoreWidth, max(uInnerCoreWidth, 0.72), m);
    float pillarWidth = mix(uMidPillarWidth, max(uMidPillarWidth, 0.34), m);
    float curtainFloor = mix(uCurtainFloor, max(uCurtainFloor, 0.36), m);
    float curtainExp = mix(uCurtainExponent, min(uCurtainExponent, 1.08), m);

    // Keplerian continuous rotation without high-frequency ridged hairlines
    float orbitalSpeed = mix(0.24, 0.20, m) / pow(max(r, 0.60), 0.60);
    float swirlAngle = angle - uTime * orbitalSpeed + 1.8 / max(r, 0.68);
    vec2 periodicDir = vec2(cos(swirlAngle), sin(swirlAngle));

    // Luminous aurora mist sheets governed by JSON softness & phase speeds
    float logR = log(max(r, 0.55));
    float warpTime = uTime * (uSwirlTimeSpeed * 0.75);
    float fluidWarp = smoothFbm(periodicDir * (0.65 + normR * 0.55) + vec2(logR * 0.95 - warpTime, 0.5));
    float wavePhase1 = swirlAngle * 2.0 - logR * 2.6 + fluidWarp * 1.8 - uTime * (uSwirlTimeSpeed * 1.35);
    float wavePhase2 = swirlAngle * 3.0 - logR * 3.5 - fluidWarp * 1.5 - uTime * uSwirlTimeSpeed;
    float wavePhase3 = normR * 5.4 + fluidWarp * 1.6 - uTime * (uSwirlTimeSpeed * 1.45);

    float floor2 = min(0.95, curtainFloor + 0.02);
    float floor3 = min(0.95, curtainFloor + 0.06);
    float curtain1 = curtainFloor + (1.0 - curtainFloor) * pow(0.5 + 0.5 * cos(wavePhase1), curtainExp);
    float curtain2 = floor2 + (1.0 - floor2) * pow(0.5 + 0.5 * sin(wavePhase2), curtainExp + 0.04);
    float radialVeil = floor3 + (1.0 - floor3) * pow(0.5 + 0.5 * cos(wavePhase3), curtainExp);

    float innerEdge = smoothstep(uInnerRadius * innerEdgeStart, uInnerRadius * innerEdgeEnd, r);
    float innerCore = exp(-pow((r - uInnerRadius * uInnerCorePeak) / max(coreWidth, 0.05), 2.0));
    float midPillar = exp(-pow((normR - uMidPillarCenter) / max(pillarWidth, 0.05), 2.0)) * (0.62 + 0.38 * curtain1);
    float outerBloom = exp(-normR * uOuterDecay) * (0.50 + 0.50 * radialVeil);
    float outerCorona = pow(max(1.0 - normR, 0.0), uOuterCoronaPower);

    // Relativistic Doppler beaming: foreground lower-left sweep radiates brightest
    vec3 tangent = normalize(vec3(-pos.y, pos.x, 0.0));
    vec3 toCam = normalize(cameraPosition - vWorldPos);
    float doppler = clamp(0.64 + 0.60 * dot(tangent, toCam), 0.34, 1.52);

    // Smooth grazing-angle attenuation prevents knife-edge line when crossing disk plane
    float grazingFade = smoothstep(0.05, max(uGrazingFadeEnd, 0.08), abs(dot(normalize(vWorldNormal), toCam)));

    float mouseWarp = uMouseImpulse * 0.12 * exp(-length(uMouseNdc) * 0.5);

    float volumetric =
      innerCore * 0.88 +
      midPillar * (0.68 + 0.32 * radialVeil) +
      outerBloom * 0.56 +
      curtain1 * curtain2 * 0.34;
    float density = volumetric * innerEdge * outerCorona;

    if (uIsHalo > 0.5) {
      float polarMask = 0.32 + 0.68 * pow(abs(sin(angle + 0.25)), 1.05);
      density *= polarMask * 0.78;
    }

    // Iridescent Light Pillar palette: deep royal indigo -> electric amethyst -> cyan aura -> pearl core
    vec3 deepIndigo = vec3(0.18, 0.20, 0.60);
    vec3 electricViolet = vec3(0.62, 0.48, 1.0);
    vec3 cyanAurora = vec3(0.48, 0.78, 1.0);
    vec3 pearlCore = vec3(0.99, 0.98, 1.0);

    vec3 color = mix(deepIndigo, electricViolet, smoothstep(0.05, 0.48, density + curtain1 * 0.24));
    color = mix(color, cyanAurora, smoothstep(0.22, 0.72, curtain2 * doppler) * 0.42);
    color = mix(color, pearlCore, smoothstep(0.42, 1.02, density * doppler + innerCore * 0.58));

    float subtleTint = clamp(uAbsorptionFlash, 0.0, 0.18);
    color = mix(color, electricViolet * 1.06, subtleTint * 0.35);
    float energyBoost = (1.28 + subtleTint * 0.18 + mouseWarp);
    float alpha = clamp(density * doppler * 1.18, 0.0, 0.98) * uOpacity * grazingFade;

    gl_FragColor = vec4(color * (uIntensity * energyBoost), alpha);
  }
`;

export const PHOTON_RING_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const PHOTON_RING_FRAGMENT = /* glsl */ `
  precision highp float;

  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  uniform float uTime;
  uniform float uIntensity;
  uniform float uAbsorptionFlash;
  uniform float uOpacity;
  uniform float uMistOpacity;
  uniform float uMistOuterFeather;
  uniform float uMistInnerCutoff;
  uniform float uMistBandWidth;
  uniform float uMistIntensity;
  uniform float uMotionSoftness;

  void main() {
    float ndotv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
    float outerFeather = smoothstep(0.0, max(uMistOuterFeather, 0.05), ndotv);
    float innerFeather = 1.0 - smoothstep(min(uMistInnerCutoff - 0.28, 0.28), uMistInnerCutoff, ndotv);
    float softCorona = exp(-pow((ndotv - 0.36) / max(uMistBandWidth, 0.05), 2.0)) * uMistIntensity;
    float innerVelvet = exp(-pow((ndotv - 0.48) / max(uMistBandWidth * 0.85, 0.05), 2.0)) * (uMistIntensity * 0.48);

    float directional = clamp(0.58 + 0.42 * (-vLocalPos.x * 0.62 - vLocalPos.y * 0.36), 0.38, 1.12);
    float shimmer = 0.96 + 0.04 * sin(uTime * 1.0 + vLocalPos.x * 2.6);

    vec3 ringColor = mix(vec3(0.52, 0.44, 0.94), vec3(0.95, 0.93, 1.0), clamp(softCorona + innerVelvet, 0.0, 1.0));
    float subtleCapture = clamp(uAbsorptionFlash, 0.0, 0.18);
    float activeMist = max(uMistOpacity, uMotionSoftness * 0.85);
    float glow = (softCorona + innerVelvet) * outerFeather * innerFeather * directional * shimmer * (1.0 + subtleCapture * 0.16) * activeMist;

    float alpha = clamp(glow, 0.0, 0.68) * uOpacity;
    gl_FragColor = vec4(ringColor * uIntensity * glow, alpha);
  }
`;

export const SHADOW_CORE_FRAGMENT = /* glsl */ `
  precision highp float;

  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vLocalPos;

  uniform float uTime;
  uniform float uIntensity;
  uniform float uAbsorptionFlash;
  uniform float uOpacity;
  uniform float uRimStrength;
  uniform float uRimSharpness;
  uniform float uRimWidth;
  uniform float uMotionSoftness;

  void main() {
    float ndotv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
    float m = clamp(uMotionSoftness, 0.0, 1.0);
    float effSharpness = mix(uRimSharpness, max(1.6, uRimSharpness * 0.52), m);
    float effStrength = uRimStrength * mix(1.0, 0.42, m);
    float rimGlow = pow(1.0 - ndotv, effSharpness) * smoothstep(0.0, max(uRimWidth, 0.02), ndotv) * effStrength;

    float directional = clamp(0.60 + 0.40 * (-vLocalPos.x * 0.65 - vLocalPos.y * 0.35), 0.36, 1.18);
    float shimmer = 0.96 + 0.04 * sin(uTime * 1.1 + vLocalPos.x * 3.0);

    vec3 coreBlack = vec3(0.004, 0.004, 0.014);
    vec3 rimColor = mix(vec3(0.58, 0.50, 0.98), vec3(0.98, 0.96, 1.0), clamp(rimGlow * 0.85, 0.0, 1.0));
    float subtleCapture = clamp(uAbsorptionFlash, 0.0, 0.18);
    vec3 finalCol = mix(coreBlack, rimColor * uIntensity * directional * shimmer * (1.0 + subtleCapture * 0.18), clamp(rimGlow, 0.0, 0.92));

    gl_FragColor = vec4(finalCol, uOpacity);
  }
`;

export const SHADOW_FEATHER_FRAGMENT = /* glsl */ `
  precision highp float;

  varying vec3 vNormal;
  varying vec3 vViewDir;

  uniform float uOpacity;
  uniform float uFeatherOpacity;
  uniform float uFeatherInner;

  void main() {
    float ndotv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
    float alpha = smoothstep(0.08, max(uFeatherInner, 0.2), ndotv) * uFeatherOpacity * uOpacity;
    gl_FragColor = vec4(0.004, 0.004, 0.016, alpha);
  }
`;

export const COSMIC_PARTICLES_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  attribute float aOrbitSpeed;
  attribute float aKind;

  varying float vAlpha;
  varying float vKind;
  varying float vStreak;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uStreakFactor;
  uniform float uAfterglowMix;
  uniform vec2 uMouseNdc;
  uniform float uMouseImpulse;

  void main() {
    vec3 pos = position;

    float r = length(pos.xz);
    // Calm yet visibly perceptible zero-gravity orbital drift in Cosmic Afterglow
    float angle = atan(pos.z, pos.x) + uTime * aOrbitSpeed * mix(0.85, 0.095, uAfterglowMix);
    vec3 orbited = vec3(cos(angle) * r, pos.y + sin(uTime * 0.45 + aPhase) * 0.18, sin(angle) * r);

    orbited.z += mod(uTime * (2.2 * uStreakFactor) + aPhase * 3.0, 14.0) * uStreakFactor;

    vec4 mvPos = modelViewMatrix * vec4(orbited, 1.0);
    vec4 clipPos = projectionMatrix * mvPos;
    vec2 ndc = clipPos.xy / max(abs(clipPos.w), 0.001);

    vec2 toMouse = ndc - uMouseNdc;
    float dMouse = length(toMouse);
    float deflect = exp(-dMouse * dMouse * 18.0) * uMouseImpulse * 0.28;
    mvPos.xy += normalize(toMouse + vec2(1e-5)) * deflect;

    gl_Position = projectionMatrix * mvPos;

    float depthFade = clamp(1.0 - (-mvPos.z / 26.0), 0.15, 1.0);
    float baseSize = aSize * uPixelRatio * (16.0 / max(-mvPos.z, 1.2));
    gl_PointSize = clamp(baseSize * (1.0 + uStreakFactor * 1.1), 1.2, 22.0);

    vAlpha = depthFade * (0.42 + 0.42 * sin(uTime * 0.9 + aPhase));
    vKind = aKind;
    vStreak = uStreakFactor;
  }
`;

export const COSMIC_PARTICLES_FRAGMENT = /* glsl */ `
  precision highp float;

  varying float vAlpha;
  varying float vKind;
  varying float vStreak;

  void main() {
    vec2 c = gl_PointCoord - 0.5;
    // Soft vertical tip taper before aspect stretch so streaks never clip into rectangles
    float tipFade = smoothstep(0.5, 0.15, abs(c.y));
    c.x *= mix(1.0, 2.6, vStreak);
    float d = length(c);
    if (d > 0.5) discard;

    float soft = pow(1.0 - d * 2.0, 2.4) * tipFade;
    vec3 pearl = vec3(0.98, 0.96, 1.0);
    vec3 lavender = vec3(0.76, 0.69, 0.99);
    vec3 ice = vec3(0.58, 0.72, 0.99);

    vec3 col = mix(lavender, pearl, vKind);
    col = mix(col, ice, step(0.72, vKind));

    gl_FragColor = vec4(col, soft * clamp(vAlpha, 0.10, 0.88));
  }
`;

export const PULSE_PARTICLES_VERTEX = /* glsl */ `
  attribute float aLife;
  attribute float aSpeed;

  varying float vLife;
  varying float vSpeed;

  uniform float uPixelRatio;

  void main() {
    vLife = aLife;
    vSpeed = aSpeed;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float sz = (6.0 + aSpeed * 4.5) * uPixelRatio * (8.0 / max(-mvPos.z, 1.0));
    gl_PointSize = aLife > 0.0 ? clamp(sz, 2.0, 32.0) : 0.0;
  }
`;

export const PULSE_PARTICLES_FRAGMENT = /* glsl */ `
  precision highp float;

  varying float vLife;
  varying float vSpeed;

  void main() {
    if (vLife <= 0.01) discard;
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;

    float core = exp(-d * d * 18.0);
    vec3 col = mix(vec3(0.62, 0.54, 0.94), vec3(0.84, 0.82, 0.98), clamp(vSpeed * 0.20, 0.0, 1.0));
    gl_FragColor = vec4(col * 0.88, core * vLife * 0.48);
  }
`;
