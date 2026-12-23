import * as THREE from 'three';
import type { LightingMood } from '../types.ts';

// Pre-generated shared procedural tileable maps (zero 404s, zero extra allocations)
let cachedNormalMap: THREE.DataTexture | null = null;
let cachedFoamMap: THREE.DataTexture | null = null;

function buildTileableHeight(u: number, v: number): number {
  const tau = Math.PI * 2;
  const x = u * tau;
  const y = v * tau;
  let h = 0;
  h += Math.sin(x * 2 + y * 1) * 0.28;
  h += Math.cos(x * 1 - y * 3 + 1.1) * 0.22;
  h += Math.sin(x * 4 + y * 3 + 0.7) * 0.14;
  h += Math.cos(x * 5 - y * 4 + 2.3) * 0.1;
  h += Math.sin(x * 7 + y * 6 + 1.9) * 0.07;
  h += Math.cos(x * 9 - y * 8 + 0.4) * 0.045;
  h += Math.sin(x * 13 + y * 11 + 2.7) * 0.028;
  return h;
}

export function getOceanNormalTexture(): THREE.DataTexture {
  if (cachedNormalMap) return cachedNormalMap;
  const size = 256;
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      heights[y * size + x] = buildTileableHeight(x / size, y / size);
    }
  }
  const data = new Uint8Array(size * size * 4);
  const strength = 2.6;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * invLen * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  cachedNormalMap = tex;
  return tex;
}

export function getOceanFoamTexture(): THREE.DataTexture {
  if (cachedFoamMap) return cachedFoamMap;
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const tau = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * tau;
      const v = (y / size) * tau;
      // Cellular-like lacy foam pattern using periodic interference
      const a = Math.sin(u * 3 + Math.cos(v * 2) * 1.4);
      const b = Math.cos(v * 4 + Math.sin(u * 3) * 1.2);
      const c = Math.sin((u + v) * 6 + 0.9) * 0.55;
      const d = Math.cos((u - v * 2) * 5 + 2.1) * 0.45;
      const raw = (a * b * 0.5 + 0.5) * 0.65 + ((c + d) * 0.5 + 0.5) * 0.35;
      const val = Math.max(0, Math.min(255, Math.round(raw * 255)));
      const idx = (y * size + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  cachedFoamMap = tex;
  return tex;
}

export interface OceanMoodColors {
  shallowColor: THREE.Color;
  midColor: THREE.Color;
  deepColor: THREE.Color;
  skyHorizon: THREE.Color;
  skyZenith: THREE.Color;
  sunColor: THREE.Color;
  sunDir: THREE.Vector3;
  fogColor: THREE.Color;
  fogDensity: number;
  foamColor: THREE.Color;
  specIntensity: number;
}

export function getOceanMoodColors(mood: LightingMood): OceanMoodColors {
  if (mood === 'day') {
    return {
      shallowColor: new THREE.Color('#38e3d8'),
      midColor: new THREE.Color('#1a89b8'),
      deepColor: new THREE.Color('#0c3b6e'),
      skyHorizon: new THREE.Color('#cbe3f8'),
      skyZenith: new THREE.Color('#4f90d4'),
      sunColor: new THREE.Color('#fff5dd'),
      sunDir: new THREE.Vector3(0.28, 0.58, 0.76).normalize(),
      fogColor: new THREE.Color('#b7d0e8'),
      fogDensity: 0.0052,
      foamColor: new THREE.Color('#f2fcff'),
      specIntensity: 1.15,
    };
  }
  if (mood === 'night') {
    return {
      shallowColor: new THREE.Color('#1b8c94'),
      midColor: new THREE.Color('#0f3e63'),
      deepColor: new THREE.Color('#071730'),
      skyHorizon: new THREE.Color('#1c2a4a'),
      skyZenith: new THREE.Color('#090f20'),
      sunColor: new THREE.Color('#b8d2ff'),
      sunDir: new THREE.Vector3(-0.22, 0.34, 0.91).normalize(),
      fogColor: new THREE.Color('#121829'),
      fogDensity: 0.0068,
      foamColor: new THREE.Color('#9ab9d4'),
      specIntensity: 0.95,
    };
  }
  if (mood === 'twilight') {
    return {
      shallowColor: new THREE.Color('#2ad1c9'),
      midColor: new THREE.Color('#155e8a'),
      deepColor: new THREE.Color('#0a1f40'),
      skyHorizon: new THREE.Color('#696699'),
      skyZenith: new THREE.Color('#1d2747'),
      sunColor: new THREE.Color('#ffbe88'),
      sunDir: new THREE.Vector3(-0.3, 0.2, 0.93).normalize(),
      fogColor: new THREE.Color('#232a42'),
      fogDensity: 0.0062,
      foamColor: new THREE.Color('#d2e4f0'),
      specIntensity: 1.1,
    };
  }
  // Default: rich golden sunset over the harbor
  return {
    shallowColor: new THREE.Color('#3ad8cf'),
    midColor: new THREE.Color('#176f96'),
    deepColor: new THREE.Color('#0d2647'),
    skyHorizon: new THREE.Color('#f7a26a'),
    skyZenith: new THREE.Color('#3c4678'),
    sunColor: new THREE.Color('#ffd394'),
    sunDir: new THREE.Vector3(-0.34, 0.21, 0.91).normalize(),
    fogColor: new THREE.Color('#c88163'),
    fogDensity: 0.0054,
    foamColor: new THREE.Color('#ffece0'),
    specIntensity: 1.45,
  };
}

export interface OceanOptions {
  width: number;
  depth: number;
  segmentsX?: number;
  segmentsZ?: number;
  mood: LightingMood;
  /** 0 = coastal harbor city (+Z ocean + sandy cove + inlet), 1 = island circle, 2 = circular pond, 3 = wide curved coastline */
  shoreMode: 0 | 1 | 2 | 3;
  shoreZ?: number;
  shoreRadius?: number;
  pondCenter?: THREE.Vector2;
  waveAmp?: number;
  opacity?: number;
}

const OCEAN_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uWaveAmp;

  varying vec3 vWorldPos;
  varying vec3 vWaveNormal;
  varying float vWaveCrest;

  // Returns displacement delta and accumulates tangent/binormal derivatives
  vec3 gerstnerWave(vec4 wave, vec3 p, inout vec3 tangent, inout vec3 binormal) {
    float steepness = wave.z * uWaveAmp;
    float wavelength = wave.w;
    float k = 6.2831853 / wavelength;
    float c = sqrt(9.8 / k);
    vec2 d = normalize(wave.xy);
    float f = k * (dot(d, p.xz) - c * uTime * 0.72);
    float a = steepness / k;
    float cosF = cos(f);
    float sinF = sin(f);

    tangent += vec3(
      -d.x * d.x * (steepness * sinF),
      d.x * (steepness * cosF),
      -d.x * d.y * (steepness * sinF)
    );
    binormal += vec3(
      -d.x * d.y * (steepness * sinF),
      d.y * (steepness * cosF),
      -d.y * d.y * (steepness * sinF)
    );

    return vec3(d.x * (a * cosF), a * sinF, d.y * (a * cosF));
  }

  void main() {
    vec4 worldBase = modelMatrix * vec4(position, 1.0);
    vec3 p = worldBase.xyz;

    // 4 directional Gerstner waves for organic open-water swell + choppy cross-waves
    vec3 tangent = vec3(1.0, 0.0, 0.0);
    vec3 binormal = vec3(0.0, 0.0, 1.0);
    vec3 disp = vec3(0.0);

    disp += gerstnerWave(vec4(0.82, 0.57, 0.14, 21.0), p, tangent, binormal);
    disp += gerstnerWave(vec4(-0.45, 0.89, 0.11, 12.5), p, tangent, binormal);
    disp += gerstnerWave(vec4(0.28, -0.96, 0.07, 7.2), p, tangent, binormal);
    disp += gerstnerWave(vec4(-0.91, -0.41, 0.055, 4.4), p, tangent, binormal);

    vec3 displacedWorld = p + disp;
    vWorldPos = displacedWorld;
    vWaveNormal = normalize(cross(binormal, tangent));
    vWaveCrest = clamp((disp.y / max(uWaveAmp, 0.05)) * 1.45, 0.0, 1.0);

    gl_Position = projectionMatrix * viewMatrix * vec4(displacedWorld, 1.0);
  }
`;

const OCEAN_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uNormalMap;
  uniform sampler2D uFoamMap;
  uniform vec3 uShallowColor;
  uniform vec3 uMidColor;
  uniform vec3 uDeepColor;
  uniform vec3 uSkyHorizon;
  uniform vec3 uSkyZenith;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec3 uFoamColor;
  uniform float uSpecIntensity;
  uniform float uOpacity;

  uniform int uShoreMode;
  uniform float uShoreZ;
  uniform float uShoreRadius;
  uniform vec2 uPondCenter;

  varying vec3 vWorldPos;
  varying vec3 vWaveNormal;
  varying float vWaveCrest;

  // Approximate positive distance from water edge (0 at shore, >0 into deep water)
  float computeShoreDistance(vec2 xz) {
    if (uShoreMode == 1) {
      // Island beach mode (radial outward from center)
      return length(xz) - uShoreRadius;
    } else if (uShoreMode == 2) {
      // Circular pond mode (inward from bank)
      return uShoreRadius - length(xz - uPondCenter);
    } else if (uShoreMode == 3) {
      // Wide gently undulating coastline running east-west along z = uShoreZ
      float curve = sin(xz.x * 0.018) * 3.8 + cos(xz.x * 0.041) * 1.6;
      return xz.y - (uShoreZ + curve);
    }
    // Coastal Harbor City mode:
    // Main waterfront stone seawall along z = uShoreZ
    float distMain = xz.y - uShoreZ;
    // West sandy beach cove curving inland around (-24, 24)
    float coveD = length((xz - vec2(-24.0, 23.8)) * vec2(0.88, 1.25));
    float coveDist = 11.2 - coveD;
    // East coastal inlet channel under the arched footbridge toward the overlook hill
    float inletD = length((xz - vec2(17.5, 19.5)) * vec2(1.0, 0.72));
    float inletDist = 6.4 - inletD;
    return max(distMain, max(coveDist, inletDist));
  }

  void main() {
    vec2 wp = vWorldPos.xz;
    vec3 viewVec = cameraPosition - vWorldPos;
    float camDist = length(viewVec);
    vec3 V = viewVec / max(camDist, 0.0001);

    // Layered scrolling normal maps (dual diagonal drift for organic ripples)
    float normalFade = 1.0 - smoothstep(45.0, 175.0, camDist);
    vec2 uvA = wp * 0.075 + vec2(uTime * 0.032, uTime * 0.021);
    vec2 uvB = wp * 0.125 + vec2(-uTime * 0.024, uTime * 0.034);
    vec3 n1 = texture2D(uNormalMap, uvA).rgb * 2.0 - 1.0;
    vec3 n2 = texture2D(uNormalMap, uvB).rgb * 2.0 - 1.0;
    vec3 ripple = normalize(vec3((n1.x + n2.x) * 0.42 * normalFade, 1.0, (n1.y + n2.y) * 0.42 * normalFade));

    // Blend geometric Gerstner normal with layered scrolling surface ripple normal
    vec3 N = normalize(vec3(
      vWaveNormal.x + ripple.x * 0.75,
      vWaveNormal.y,
      vWaveNormal.z + ripple.z * 0.75
    ));

    // Shore distance & smooth depth gradient
    float shoreDist = computeShoreDistance(wp);
    float shallowT = smoothstep(0.0, 14.0, shoreDist);
    float deepT = smoothstep(8.0, 58.0, shoreDist);
    vec3 waterCol = mix(uShallowColor, uMidColor, shallowT);
    waterCol = mix(waterCol, uDeepColor, deepT);

    // Subtle animated caustics shimmer in crystal-clear shallows
    float causticMask = (1.0 - smoothstep(0.0, 11.5, shoreDist)) * normalFade;
    float caustA = texture2D(uFoamMap, wp * 0.22 + vec2(uTime * 0.04, -uTime * 0.025)).r;
    float caustB = texture2D(uFoamMap, wp * 0.29 - vec2(uTime * 0.03, uTime * 0.035)).r;
    float caustic = pow(caustA * caustB, 1.65) * causticMask;
    waterCol += uShallowColor * caustic * 0.45;

    // Schlick Fresnel reflection against dynamic sky gradient
    float NdotV = max(dot(N, V), 0.0);
    float fresnel = 0.035 + (1.0 - 0.035) * pow(1.0 - NdotV, 4.2);
    vec3 R = reflect(-V, N);
    float skyGrad = smoothstep(-0.08, 0.55, R.y);
    vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, skyGrad);

    vec3 col = mix(waterCol, skyRefl, fresnel * 0.82);

    // Sunset / Moonlight dual-lobe specular shimmer across moving waves
    vec3 L = normalize(uSunDir);
    vec3 H = normalize(L + V);
    float NdotH = max(dot(N, H), 0.0);
    float specBroad = pow(NdotH, 34.0) * 0.42 * uSpecIntensity;
    float specCrisp = pow(NdotH, 280.0) * 1.85 * uSpecIntensity;
    col += uSunColor * (specBroad + specCrisp);

    // Soft backlit subsurface glow on wave crests
    float crestGlow = pow(max(dot(V, -L), 0.0), 3.0) * vWaveCrest * 0.22;
    col += uShallowColor * crestGlow;

    // Organic animated shoreline foam where water meets beach or stone embankment
    float foamNoise1 = texture2D(uFoamMap, wp * 0.26 + vec2(uTime * 0.035, uTime * 0.022)).r;
    float foamNoise2 = texture2D(uFoamMap, wp * 0.44 - vec2(uTime * 0.028, -uTime * 0.019)).r;
    float foamTex = mix(foamNoise1, foamNoise2, 0.5);

    // Main foaming band near shore with gentle sinusoidal lap
    float lapWave = sin(shoreDist * 2.15 - uTime * 2.0 + foamTex * 2.8) * 0.5 + 0.5;
    float edgeBand = 1.0 - smoothstep(0.0, 2.35, shoreDist);
    float outerRibbon = (1.0 - smoothstep(0.0, 4.8, shoreDist)) * smoothstep(0.55, 0.92, lapWave) * smoothstep(0.32, 0.72, foamTex);
    float tightFoam = smoothstep(0.0, 0.35, edgeBand) * smoothstep(0.28, 0.65, foamTex + edgeBand * 0.5);
    float crestFoam = smoothstep(0.68, 0.98, vWaveCrest) * smoothstep(0.42, 0.8, foamTex) * 0.42 * normalFade;
    float foamAmt = clamp(max(tightFoam * 0.9, outerRibbon * 0.75) + crestFoam, 0.0, 1.0);
    // Keep foam strictly clean right on the very shallowest shore
    foamAmt *= smoothstep(-0.85, 0.05, shoreDist);
    col = mix(col, uFoamColor, foamAmt * 0.82);

    // Crystal-clear shallow edge alpha fade for natural sand/stone blending
    float alpha = mix(0.72, uOpacity, smoothstep(-0.2, 5.5, shoreDist));
    alpha = max(alpha, foamAmt * 0.92);

    // Exponential horizon fog (matches scene.fog FogExp2)
    float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist);
    col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

    gl_FragColor = vec4(col, alpha);
  }
`;

export function createOceanMesh(opts: OceanOptions): {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
} {
  const colors = getOceanMoodColors(opts.mood);
  const segX = opts.segmentsX ?? 96;
  const segZ = opts.segmentsZ ?? 96;
  const geo = new THREE.PlaneGeometry(opts.width, opts.depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uWaveAmp: { value: opts.waveAmp ?? 0.68 },
      uNormalMap: { value: getOceanNormalTexture() },
      uFoamMap: { value: getOceanFoamTexture() },
      uShallowColor: { value: colors.shallowColor },
      uMidColor: { value: colors.midColor },
      uDeepColor: { value: colors.deepColor },
      uSkyHorizon: { value: colors.skyHorizon },
      uSkyZenith: { value: colors.skyZenith },
      uSunColor: { value: colors.sunColor },
      uSunDir: { value: colors.sunDir },
      uFogColor: { value: colors.fogColor },
      uFogDensity: { value: colors.fogDensity },
      uFoamColor: { value: colors.foamColor },
      uSpecIntensity: { value: colors.specIntensity },
      uOpacity: { value: opts.opacity ?? 0.95 },
      uShoreMode: { value: opts.shoreMode },
      uShoreZ: { value: opts.shoreZ ?? 27.5 },
      uShoreRadius: { value: opts.shoreRadius ?? 20.5 },
      uPondCenter: { value: opts.pondCenter ?? new THREE.Vector2(22, -16) },
    },
    vertexShader: OCEAN_VERTEX_SHADER,
    fragmentShader: OCEAN_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: true,
  });

  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  return { mesh, material };
}

export function updateOceanMood(material: THREE.ShaderMaterial, mood: LightingMood): void {
  const c = getOceanMoodColors(mood);
  material.uniforms.uShallowColor.value.copy(c.shallowColor);
  material.uniforms.uMidColor.value.copy(c.midColor);
  material.uniforms.uDeepColor.value.copy(c.deepColor);
  material.uniforms.uSkyHorizon.value.copy(c.skyHorizon);
  material.uniforms.uSkyZenith.value.copy(c.skyZenith);
  material.uniforms.uSunColor.value.copy(c.sunColor);
  material.uniforms.uSunDir.value.copy(c.sunDir);
  material.uniforms.uFogColor.value.copy(c.fogColor);
  material.uniforms.uFogDensity.value = c.fogDensity;
  material.uniforms.uFoamColor.value.copy(c.foamColor);
  material.uniforms.uSpecIntensity.value = c.specIntensity;
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uBottomColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform float uSunGlow;

  varying vec3 vDir;

  void main() {
    vec3 dir = normalize(vDir);
    float h = dir.y;
    vec3 col = h >= 0.0
      ? mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.58))
      : mix(uHorizonColor, uBottomColor, smoothstep(0.0, -0.35, h));

    float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
    // Atmospheric horizon bloom around sun/moon
    col += uSunColor * pow(sunAmt, 14.0) * 0.42 * uSunGlow;
    // Crisp glowing solar/lunar disc
    float disc = smoothstep(0.9962, 0.9985, sunAmt);
    col = mix(col, uSunColor * 1.45, disc * uSunGlow);

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createSkyDome(mood: LightingMood, radius = 260): {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
} {
  const c = getOceanMoodColors(mood);
  const geo = new THREE.SphereGeometry(radius, 32, 18);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTopColor: { value: c.skyZenith.clone() },
      uHorizonColor: { value: c.skyHorizon.clone() },
      uBottomColor: { value: c.deepColor.clone().multiplyScalar(0.85) },
      uSunColor: { value: c.sunColor.clone() },
      uSunDir: { value: c.sunDir.clone() },
      uSunGlow: { value: mood === 'night' ? 0.85 : 1.0 },
    },
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.renderOrder = -10;
  return { mesh, material };
}

export function updateSkyDomeMood(material: THREE.ShaderMaterial, mood: LightingMood): void {
  const c = getOceanMoodColors(mood);
  material.uniforms.uTopColor.value.copy(c.skyZenith);
  material.uniforms.uHorizonColor.value.copy(c.skyHorizon);
  material.uniforms.uBottomColor.value.copy(c.deepColor).multiplyScalar(0.85);
  material.uniforms.uSunColor.value.copy(c.sunColor);
  material.uniforms.uSunDir.value.copy(c.sunDir);
  material.uniforms.uSunGlow.value = mood === 'night' ? 0.85 : 1.0;
}
