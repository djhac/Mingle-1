import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { animateRecRoomAvatar, buildRecRoomAvatar, type AvatarRig } from '../three/avatarBuilder.ts';
import type { AvatarConfig, EmoteType } from '../types.ts';

const isSoftwareGl = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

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

    const camera = new THREE.PerspectiveCamera(
      38,
      Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
      0.1,
      50
    );
    camera.position.set(0, 1.48, 3.85);
    camera.lookAt(0, 1.0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || 320, container.clientHeight || 320);
    renderer.shadowMap.enabled = !isSoftwareGl;
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight('#b5ceff', '#3a2d24', 0.9);
    const key = new THREE.DirectionalLight('#fff2da', 1.75);
    key.position.set(3, 5, 4);
    key.castShadow = !isSoftwareGl;
    const rim = new THREE.DirectionalLight('#6ea8fe', 0.9);
    rim.position.set(-3, 3, -3);
    scene.add(hemi, key, rim);

    // Subtle pedestal disc
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.05, 0.14, 32),
      new THREE.MeshStandardMaterial({ color: '#242936', roughness: 0.48, metalness: 0.25 })
    );
    pedestal.position.y = -0.07;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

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
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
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
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!dragging) yaw += dt * 0.25;
      holder.rotation.y = yaw;

      if (rig) {
        const s = stateRef.current;
        const elapsed = s.emote ? now / 1000 - s.emoteStarted : 0;
        animateRecRoomAvatar(rig, now / 1000, dt, {
          moving: false,
          speaking: s.speaking,
          audioLevel: s.speaking ? 0.55 : 0,
          emote: s.emote,
          emoteElapsed: elapsed,
        });
      }

      renderer.render(scene, camera);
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
