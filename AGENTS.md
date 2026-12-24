# Mingle 3D Graphics Standard (Mandatory for ALL 3D Objects)

Every 3D object in Mingle—existing and future (built-in rooms, Mingle World landmarks, props, World Studio prefabs, avatars, and new viewports)—must use `/src/three/graphicsPipeline.ts` and satisfy all 8 standards:

1. **Bevel + Subdivision**: Never leave raw sharp `BoxGeometry` or low-segment primitives on hero/prop meshes. Use `createBeveledBox()`, `createBeveledExtrude()`, `createSubdividedCylinder()`, `createSubdividedCone()`, `createSubdividedSphere()`, or pass the hierarchy through `upgradeObject3DToStandard()`.
2. **Procedural Modeling**: Build composite multi-part `THREE.Group` models using beveled extrusions, `LatheGeometry`, `RoundedBoxGeometry`, and procedural Canvas textures (`SRGBColorSpace` for albedo, `NoColorSpace` for normal/roughness maps). Zero external texture/model dependencies.
3. **PBR Materials**: Use `makePBRMaterial()` (`MeshPhysicalMaterial`) with cached procedural normal and roughness micro-maps (`stone`, `wood`, `metal`, `fabric`, `foliage`, `plaster`), `anisotropy` on metals, `sheen` on fabrics, and `RoomEnvironment` PMREM reflections.
4. **Glass Transmission**: Use `makeGlassMaterial()` on windows, lamp globes, lantern housings, visors, lenses, water surfaces, gems, domes, and screen covers (`transmission` + `ior` + `thickness` + `clearcoat` + `attenuationColor` on GPU, graceful `transparent + opacity` fallback when `isSoftwareGl` is true).
5. **Emissive Lighting**: Use `makeEmissiveMaterial()` for bulbs, neon, lanterns, flames, portal cores, beacons, and glowing accents with HDR `emissiveIntensity` (`>= 1.25`) tuned for subtle bloom without washing out surrounding architecture.
6. **Soft Shadows**: Configure every viewport via `configureSoftShadows()` (`PCFSoftShadowMap`, `shadow.radius = 3.6`, tight frustum, calibrated `bias`/`normalBias`) and disable `castShadow` on flat floors, transparent glass, and emissive bulbs.
7. **Particle System**: Include a mood-reactive ambient `THREE.Points` particle system via `createSceneParticleSystem()` with soft radial bokeh sprite texture, additive blending, and zero-GC per-frame updates.
8. **Bloom + Color Grading**: Render through `createPostProcessPipeline()` (`EffectComposer` -> `RenderPass` -> `OutputPass` -> ultra-low/off `UnrealBloomPass` -> `ColorGradingShader`) and scale `scene.environmentIntensity` by mood (`0.45` day, `0.28` sunset, `0.20` twilight, `0.12` night) so scenes stay rich and never wash out white. Bypass cleanly to `renderer.render()` when `isSoftwareGl` is true.
9. **Instanced Foliage**: Use `createInstancedFoliageSystem()` (GPU wind-sway `InstancedMesh` grass tufts, organic shrubs, and wildflowers with per-instance scale/color variation) for outdoor environments instead of placing hundreds of individual meshes.

## Compatibility & Security Notes
- Keep `/src/three/graphicsPipeline.ts` and shared server-imported modules compatible with Node.js v22 strip-only TypeScript (no `enum`, `namespace`, or constructor parameter properties).
- Keep World Studio & Apply-to-Code strictly restricted to `username.toLowerCase() === 'djhac'`.
