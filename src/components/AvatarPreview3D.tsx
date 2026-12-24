import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { animateRecRoomAvatar, buildRecRoomAvatar, type AvatarRig } from '../three/avatarBuilder.ts';
import {
  configureSoftShadows,
  createPostProcessPipeline,
  createSceneParticleSystem,
  createSubdividedCylinder,
  detectSoftwareGl,
  makeEmissiveMaterial,
  makeGlassMaterial,
  makePBRMaterial,
} from '../three/graphicsPipeline.ts';
import type { AvatarConfig, EmoteType } from '../types.ts';

const isSoftwareGl = detectSoftwareGl();

export function AvatarPreview3D({
  avatar,
  speaking = false,
  emote = null,
  heightClass = 'h-80',
  bgHex = '#191d25',
}: {
  avatar: AvatarConfig;
  speaking?: boolean;
  emote?: EmoteType | null;
  heightClass?: string;
  bgHex?: string;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const avatarRef = useRef<AvatarConfig>(avatar);
  const stateRef = useRef({ speaking, emote, emoteStarted: 0 });
  const rebuildRef = useRef<((cfg: AvatarConfig) => void) | null>(null);

  useEffect(() => {
    avatarRef.current = avatar;
    rebuildRef.current?.(avatar);
  }, [avatar]);

  useEffect(() => {
    if (emote && emote !== stateRef.current.emote) {
      stateRef.current.emoteStarted = performance.now() / 1000;
    }
    stateRef.current.speaking = speaking;
    stateRef.current.emote = emote;
  }, [speaking, emote]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.045);

    const initW = Math.max(container.clientWidth, 1);
    const initH = Math.max(container.clientHeight, 1);

    const camera = new THREE.PerspectiveCamera(38, initW / initH, 0.1, 50);
    camera.position.set(0, 1.48, 3.85);
    camera.lookAt(0, 1.0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    const pixelRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(initW, initH);
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight('#b5ceff', '#3a2d24', 0.92);
    const key = new THREE.DirectionalLight('#fff2da', 1.8);
    key.position.set(3, 5, 4);
    const rim = new THREE.DirectionalLight('#6ea8fe', 0.95);
    rim.position.set(-3, 3, -3);
    scene.add(hemi, key, rim);

    configureSoftShadows(renderer, key, isSoftwareGl, { mapSize: 1024, radius: 3.6, frustum: 4.5 });

    // Beveled procedural PBR pedestal with glass inlay + emissive halo trim
    const pedestalGeo = createSubdividedCylinder(0.95, 1.08, 0.16, 48, 2);
    const pedestalMat = makePBRMaterial({ color: '#242936', roughness: 0.36, metalness: 0.45, kind: 'metal' });
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.position.y = -0.08;
    pedestal.receiveShadow = !isSoftwareGl;
    pedestal.castShadow = !isSoftwareGl;
    scene.add(pedestal);

    const glassCapGeo = createSubdividedCylinder(0.88, 0.88, 0.024, 48, 1);
    const glassCapMat = makeGlassMaterial({
      color: '#dceeff',
      tint: '#6ea8fe',
      thickness: 0.18,
      transmission: 0.72,
      isSoftwareGl,
    });
    const glassCap = new THREE.Mesh(glassCapGeo, glassCapMat);
    glassCap.position.y = 0.008;
    scene.add(glassCap);

    const glowRingGeo = new THREE.TorusGeometry(0.94, 0.016, 14, 64);
    const glowRingMat = makeEmissiveMaterial({
      color: '#a8ccff',
      emissive: '#5b8cff',
      intensity: 1.45,
      isSoftwareGl,
    });
    const glowRing = new THREE.Mesh(glowRingGeo, glowRingMat);
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = -0.005;
    scene.add(glowRing);

    const particles = createSceneParticleSystem({
      count: 42,
      spreadX: 4.6,
      spreadZ: 4.6,
      minY: 0.05,
      maxY: 2.9,
      mood: 'twilight',
      theme: 'arcade',
    });
    scene.add(particles.points);

    const postProcess = createPostProcessPipeline({
      renderer,
      scene,
      camera,
      width: initW,
      height: initH,
      mood: 'twilight',
      theme: 'arcade',
      isSoftwareGl,
      bloomScale: 0.72,
    });

    const holder = new THREE.Group();
    scene.add(holder);
    let rig: AvatarRig | null = null;

    const rebuild = (cfg: AvatarConfig) => {
      if (rig) {
        holder.remove(rig.root);
        rig.dispose();
      }
      rig = buildRecRoomAvatar(cfg, 1);
      holder.add(rig.root);
    };
    rebuild(avatarRef.current);
    rebuildRef.current = rebuild;

    let yaw = 0.25;
    let dragging = false;
    let lastX = 0;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      yaw += (e.clientX - lastX) * 0.012;
      lastX = e.clientX;
    };
    const onUp = () => {
      dragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerup', onUp);

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      const pr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h);
      postProcess.resize(w, h, pr);
    });
    ro.observe(container);

    let frameId = 0;
    let stopped = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (stopped) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (stopped) return;
      const now = performance.now();
      const t = now / 1000;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!dragging) yaw += dt * 0.25;
      holder.rotation.y = yaw;

      particles.update(t, dt);

      if (rig) {
        const s = stateRef.current;
        const elapsed = s.emote ? t - s.emoteStarted : 0;
        animateRecRoomAvatar(rig, t, dt, {
          moving: false,
          speaking: s.speaking,
          audioLevel: s.speaking ? 0.55 : 0,
          emote: s.emote,
          emoteElapsed: elapsed,
        });
      }

      postProcess.render();
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }
    tick();

    return () => {
      stopped = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerup', onUp);
      if (rig) rig.dispose();
      pedestalGeo.dispose();
      pedestalMat.dispose();
      glassCapGeo.dispose();
      glassCapMat.dispose();
      glowRingGeo.dispose();
      glowRingMat.dispose();
      particles.dispose();
      postProcess.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      rebuildRef.current = null;
    };
  }, [bgHex]);

  return (
    <div
      ref={mountRef}
      className={`w-full ${heightClass} rounded-xl overflow-hidden cursor-grab active:cursor-grabbing relative bg-[#191d25] border border-[#303744]`}
      aria-label="Interactive 3D avatar preview"
    />
  );
}
