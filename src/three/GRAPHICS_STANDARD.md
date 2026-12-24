# Mingle 3D Graphics Standard

This document tracks the unified rendering standard implemented in `./graphicsPipeline.ts` and applied automatically across `RoomViewport3D.tsx`, `AvatarPreview3D.tsx`, `studioPrefabs.ts`, and `avatarBuilder.ts`.

## Required Checklist for Every New 3D Object or Viewport
1. **Bevel + Subdivision** — `createBeveledBox`, `createBeveledExtrude`, `createSubdividedCylinder`, `createSubdividedCone`, `createSubdividedSphere` (or `upgradeObject3DToStandard`).
2. **Procedural Modeling** — multi-part `THREE.Group` silhouettes with cached procedural normal/roughness maps (`getProceduralPBRMaps`).
3. **PBR Materials** — `makePBRMaterial()` (`MeshPhysicalMaterial`) calibrated per surface kind (`stone`, `wood`, `metal`, `fabric`, `foliage`, `plaster`).
4. **Glass Transmission** — `makeGlassMaterial()` with physical refraction (`ior`, `thickness`, `attenuationColor`, `clearcoat`) and safe `isSoftwareGl` fallback.
5. **Emissive Lighting** — `makeEmissiveMaterial()` tuned for HDR bloom.
6. **Soft Shadows** — `configureSoftShadows()` (`PCFSoftShadowMap`, `shadow.radius`, calibrated bias/normalBias).
7. **Particle System** — `createSceneParticleSystem()` mood-reactive bokeh particles.
8. **Bloom + Color Grading** — `createPostProcessPipeline()` (`EffectComposer` + `RenderPass` + `OutputPass` + ultra-low/off `UnrealBloomPass` + 3-way `ColorGradingShader`), paired with mood-scaled `scene.environmentIntensity`.
9. **Instanced Foliage** — `createInstancedFoliageSystem()` GPU wind-sway `InstancedMesh` grass tufts, organic shrubs, and wildflowers with per-instance scale/tint variation.

## How It Applies Automatically
- `RoomViewport3D.tsx` calls `upgradeObject3DToStandard()` on every room environment and prop, runs `createSceneParticleSystem()`, configures `configureSoftShadows()`, and renders through `createPostProcessPipeline()`.
- `AvatarPreview3D.tsx` uses the same pedestal PBR/glass/emissive craft, particles, soft shadows, and bloom/color grading pipeline.
- `studioPrefabs.ts` and `avatarBuilder.ts` use the pipeline builders directly and call `upgradeObject3DToStandard()` on every spawned prefab and avatar.
