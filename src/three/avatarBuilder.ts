import * as THREE from 'three';
import type { AvatarConfig, EmoteType } from '../types.ts';
import { createContactShadowTexture } from './textures.ts';
import {
  detectSoftwareGl,
  makeGlassMaterial,
  upgradeObject3DToStandard,
} from './graphicsPipeline.ts';

export interface AvatarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  mouthMesh: THREE.Mesh;
  leftEye: THREE.Mesh;
  rightEye: THREE.Mesh;
  ringMesh: THREE.Mesh;
  backGroup: THREE.Group;
  guitarGroup: THREE.Group;
  ringBoxGroup: THREE.Group;
  blinkTimer: number;
  basePhase: number;
  dispose: () => void;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;
function getShadowTexture(): THREE.CanvasTexture {
  if (!sharedShadowTex) {
    sharedShadowTex = createContactShadowTexture();
  }
  return sharedShadowTex;
}

function makeHand(skinMat: THREE.Material, cuffMat: THREE.Material, side: 1 | -1): THREE.Group {
  const g = new THREE.Group();
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.115, 18, 14), skinMat);
  palm.scale.set(0.95, 1.05, 0.72);
  palm.castShadow = true;
  g.add(palm);

  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.06, 6, 10), skinMat);
  thumb.position.set(-side * 0.09, 0.02, 0.03);
  thumb.rotation.z = side * 0.6;
  thumb.castShadow = true;
  g.add(thumb);

  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.026, 8, 18), cuffMat);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.y = -0.06;
  g.add(cuff);
  return g;
}

export function buildRecRoomAvatar(config: AvatarConfig, seed = 0): AvatarRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const headGroup = new THREE.Group();
  const backGroup = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({
    color: config.skinColor,
    roughness: 0.62,
    metalness: 0.02,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: config.shirtColor,
    roughness: 0.78,
    metalness: 0.05,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: config.accentColor,
    roughness: 0.35,
    metalness: 0.45,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: config.hairColor,
    roughness: 0.85,
    metalness: 0.04,
  });
  const hatMat = new THREE.MeshStandardMaterial({
    color: config.hatColor,
    roughness: 0.42,
    metalness: 0.25,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#e8b84b',
    roughness: 0.22,
    metalness: 0.9,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: '#191d24',
    roughness: 0.28,
    metalness: 0.2,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: '#f2f4f8',
    roughness: 0.4,
    metalness: 0.05,
  });
  const lensMat = makeGlassMaterial({
    color: '#7ab0ff',
    tint: '#4a88ff',
    roughness: 0.05,
    thickness: 0.08,
    transmission: 0.86,
    ior: 1.18,
    isSoftwareGl: detectSoftwareGl(),
  });

  // Ground contact shadow + subtle speaking/proximity ring
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    new THREE.MeshBasicMaterial({
      map: getShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.6,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  root.add(shadow);

  const ringMat = new THREE.MeshBasicMaterial({
    color: '#5b7cfa',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.56, 36), ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.position.y = 0.025;
  root.add(ringMesh);

  // Rec Room style floating tapered bean torso (LatheGeometry)
  const torsoPts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.24, 0.05),
    new THREE.Vector2(0.35, 0.22),
    new THREE.Vector2(0.38, 0.48),
    new THREE.Vector2(0.34, 0.68),
    new THREE.Vector2(0.24, 0.79),
    new THREE.Vector2(0.11, 0.84),
    new THREE.Vector2(0.01, 0.85),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 28);
  const torsoMesh = new THREE.Mesh(torsoGeo, shirtMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  bodyGroup.add(torsoMesh);

  // Jacket seam / shoulder hem
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.028, 10, 28), trimMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.24;
  bodyGroup.add(belt);

  // Small chest badge pin (Mingle emblem)
  const chestPin = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.025, 6), goldMat);
  chestPin.rotation.x = Math.PI / 2;
  chestPin.position.set(0.13, 0.58, 0.345);
  bodyGroup.add(chestPin);

  // Neckwear options
  if (config.neckwear === 'bowtie') {
    const bowGroup = new THREE.Group();
    bowGroup.position.set(0, 0.78, 0.27);
    const leftWing = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.14, 10), hatMat);
    leftWing.rotation.z = -Math.PI / 2;
    leftWing.position.x = -0.075;
    const rightWing = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.14, 10), hatMat);
    rightWing.rotation.z = Math.PI / 2;
    rightWing.position.x = 0.075;
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), goldMat);
    bowGroup.add(leftWing, rightWing, knot);
    bodyGroup.add(bowGroup);
  } else if (config.neckwear === 'scarf') {
    const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.062, 12, 28), trimMat);
    scarfRing.rotation.x = Math.PI / 2;
    scarfRing.position.y = 0.785;
    // Drape scarf tail cleanly down the left chest so it never clips the torso or gold badge pin on the right
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.3, 0.042), trimMat);
    tail.position.set(-0.145, 0.615, 0.345);
    tail.rotation.z = 0.14;
    tail.rotation.x = -0.14;
    const tailTip = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.05, 0.04), goldMat);
    tailTip.position.set(-0.165, 0.455, 0.368);
    tailTip.rotation.z = 0.14;
    tailTip.rotation.x = -0.14;
    bodyGroup.add(scarfRing, tail, tailTip);
  } else if (config.neckwear === 'chain') {
    const chain = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.022, 8, 24), goldMat);
    chain.rotation.x = Math.PI / 2.2;
    chain.position.set(0, 0.68, 0.07);
    const medallion = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.022, 18), goldMat);
    medallion.rotation.x = Math.PI / 2;
    medallion.position.set(0, 0.56, 0.36);
    bodyGroup.add(chain, medallion);
  } else if (config.neckwear === 'collar') {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.052, 8, 22, Math.PI * 1.4), whiteMat);
    collar.rotation.x = Math.PI / 2;
    collar.rotation.z = Math.PI * 0.8;
    collar.position.y = 0.79;
    bodyGroup.add(collar);
  } else if (config.neckwear === 'cape') {
    const capeGeo = new THREE.CylinderGeometry(0.24, 0.46, 0.92, 16, 1, true, Math.PI * 0.68, Math.PI * 0.64);
    const capeMat = new THREE.MeshStandardMaterial({
      color: config.hatColor,
      roughness: 0.76,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    const cape = new THREE.Mesh(capeGeo, capeMat);
    cape.position.set(0, 0.38, -0.05);
    cape.rotation.x = 0.16;
    bodyGroup.add(cape);
  }

  // Back items
  backGroup.position.set(0, 0.52, -0.34);
  if (config.backItem === 'wings') {
    const wingMat = new THREE.MeshStandardMaterial({
      color: '#f5f7fc',
      roughness: 0.42,
      metalness: 0.15,
      emissive: '#dbe6ff',
      emissiveIntensity: 0.18,
    });
    for (const side of [-1, 1] as const) {
      const wGroup = new THREE.Group();
      const feather1 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.045), wingMat);
      feather1.position.set(side * 0.32, 0.14, -0.05);
      feather1.rotation.z = side * 0.38;
      feather1.rotation.y = -side * 0.25;
      const feather2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.13, 0.04), wingMat);
      feather2.position.set(side * 0.26, -0.02, -0.06);
      feather2.rotation.z = side * 0.2;
      feather2.rotation.y = -side * 0.25;
      wGroup.add(feather1, feather2);
      backGroup.add(wGroup);
    }
  } else if (config.backItem === 'jetpack') {
    for (const side of [-0.14, 0.14]) {
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.26, 8, 14), goldMat);
      tank.position.set(side, 0, -0.04);
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.09, 12), darkMat);
      nozzle.position.set(side, -0.22, -0.04);
      const glow = new THREE.Mesh(
        new THREE.ConeGeometry(0.05, 0.14, 10),
        new THREE.MeshBasicMaterial({ color: '#69a7ff' })
      );
      glow.rotation.x = Math.PI;
      glow.position.set(side, -0.32, -0.04);
      backGroup.add(tank, nozzle, glow);
    }
  } else if (config.backItem === 'backpack') {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.2), hatMat);
    pack.position.set(0, 0, -0.06);
    pack.castShadow = true;
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.07), trimMat);
    pocket.position.set(0, -0.09, -0.17);
    backGroup.add(pack, pocket);
  } else if (config.backItem === 'notes') {
    const noteMat = new THREE.MeshStandardMaterial({
      color: '#63d2c6',
      emissive: '#39b8a3',
      emissiveIntensity: 0.55,
      roughness: 0.3,
    });
    for (let i = 0; i < 3; i++) {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), noteMat);
      orb.position.set((i - 1) * 0.28, 0.18 + (i % 2) * 0.12, -0.12);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6), noteMat);
      stem.position.set(orb.position.x + 0.04, orb.position.y + 0.1, orb.position.z);
      backGroup.add(orb, stem);
    }
  } else if (config.backItem === 'starhalo') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.025, 10, 32), goldMat);
    ring.position.set(0, 0.22, -0.06);
    backGroup.add(ring);
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), goldMat);
      star.position.set(Math.cos(ang) * 0.46, 0.22 + Math.sin(ang) * 0.46, -0.06);
      backGroup.add(star);
    }
  }
  bodyGroup.add(backGroup);

  // Floating Rec Room head
  headGroup.position.set(0, 1.32, 0);
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.355, 28, 22), skinMat);
  headMesh.scale.set(1.03, 0.98, 1.0);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  // Subtle rosy cheeks
  const cheekMat = new THREE.MeshBasicMaterial({ color: '#e58e88', transparent: true, opacity: 0.28 });
  for (const s of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.062, 14), cheekMat);
    cheek.position.set(s * 0.19, -0.055, 0.305);
    cheek.rotation.y = s * 0.5;
    headGroup.add(cheek);
  }

  // Expressive Eyes
  const eyeScaleY = config.eyeStyle === 'happy' ? 0.38 : config.eyeStyle === 'cool' ? 0.55 : config.eyeStyle === 'wide' ? 1.3 : 1;
  const eyeGeo = new THREE.SphereGeometry(0.048, 14, 12);
  const leftEye = new THREE.Mesh(eyeGeo, darkMat);
  leftEye.position.set(-0.125, 0.045, 0.325);
  leftEye.scale.set(0.95, eyeScaleY * 1.15, 0.5);

  const rightEye = new THREE.Mesh(eyeGeo, darkMat);
  rightEye.position.set(0.125, 0.045, 0.325);
  rightEye.scale.set(0.95, config.eyeStyle === 'wink' ? 0.22 : eyeScaleY * 1.15, 0.5);
  rightEye.userData.isWink = config.eyeStyle === 'wink';
  headGroup.add(leftEye, rightEye);

  // Eye glints
  const glintGeo = new THREE.SphereGeometry(0.014, 8, 8);
  const lg = new THREE.Mesh(glintGeo, whiteMat);
  lg.position.set(-0.112, 0.065, 0.352);
  const rg = new THREE.Mesh(glintGeo, whiteMat);
  rg.position.set(0.138, 0.065, 0.352);
  if (config.eyeStyle !== 'wink') headGroup.add(lg, rg);
  else headGroup.add(lg);

  // Eyebrows
  for (const s of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.068, 8, 16), hairMat);
    brow.rotation.z = Math.PI / 2 + s * (config.eyeStyle === 'cool' ? -0.16 : 0.1);
    brow.position.set(s * 0.125, 0.142, 0.322);
    headGroup.add(brow);
  }

  // Animated talking mouth
  const mouthMat = new THREE.MeshStandardMaterial({
    color: '#2d1f26',
    roughness: 0.48,
    metalness: 0.05,
  });
  const mouthMesh = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 12), mouthMat);
  mouthMesh.position.set(0, -0.092, 0.332);
  mouthMesh.scale.set(1.22, 0.3, 0.42);
  headGroup.add(mouthMesh);

  // Hair styles
  if (config.hairStyle === 'sidepart') {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.368, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    cap.position.y = 0.04;
    cap.rotation.x = -0.18;
    const sweep = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), hairMat);
    sweep.scale.set(1.5, 0.55, 0.9);
    sweep.position.set(0.1, 0.29, 0.16);
    sweep.rotation.z = -0.25;
    headGroup.add(cap, sweep);
  } else if (config.hairStyle === 'spiky') {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.365, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
      hairMat
    );
    cap.position.y = 0.03;
    headGroup.add(cap);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 8), hairMat);
      spike.position.set(Math.cos(ang) * 0.18, 0.36, Math.sin(ang) * 0.16);
      spike.rotation.z = -Math.cos(ang) * 0.55;
      spike.rotation.x = Math.sin(ang) * 0.55;
      headGroup.add(spike);
    }
  } else if (config.hairStyle === 'bob') {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.39, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.68),
      hairMat
    );
    cap.position.set(0, 0.02, -0.04);
    const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.12), hairMat);
    bangs.position.set(0, 0.22, 0.29);
    headGroup.add(cap, bangs);
  } else if (config.hairStyle === 'curly') {
    const offsets = [
      [0, 0.34, 0],
      [-0.2, 0.26, 0.08],
      [0.2, 0.26, 0.08],
      [-0.24, 0.18, -0.14],
      [0.24, 0.18, -0.14],
      [0, 0.28, -0.22],
      [-0.1, 0.3, 0.2],
      [0.1, 0.3, 0.2],
    ];
    for (const [ox, oy, oz] of offsets) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), hairMat);
      puff.position.set(ox, oy, oz);
      headGroup.add(puff);
    }
  } else if (config.hairStyle === 'bun') {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.365, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    cap.position.y = 0.02;
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 14), hairMat);
    bun.position.set(0, 0.39, -0.16);
    headGroup.add(cap, bun);
  }

  // Eyewear cosmetics
  if (config.eyewear === 'round') {
    for (const s of [-1, 1]) {
      const frame = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.014, 8, 22), goldMat);
      frame.position.set(s * 0.135, 0.045, 0.355);
      headGroup.add(frame);
    }
    const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 6), goldMat);
    bridge.rotation.z = Math.PI / 2;
    bridge.position.set(0, 0.045, 0.36);
    headGroup.add(bridge);
  } else if (config.eyewear === 'aviators') {
    for (const s of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.075, 0.02, 18), darkMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(s * 0.135, 0.04, 0.355);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.012, 8, 20), goldMat);
      rim.position.set(s * 0.135, 0.04, 0.362);
      headGroup.add(lens, rim);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.018, 0.018), goldMat);
    bar.position.set(0, 0.105, 0.36);
    headGroup.add(bar);
  } else if (config.eyewear === 'vrvisor') {
    const visorGroup = new THREE.Group();
    // Transparent sapphire glass pane positioned ahead of the eyes
    const visorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.036), lensMat);
    visorGlass.position.set(0, 0.05, 0.355);
    visorGlass.userData.mingleSkipUpgrade = true;
    // Sleek hollow beveled outer rim (top, bottom, left, right) so eyes read cleanly through the glass
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.026, 0.055), darkMat);
    topBar.position.set(0, 0.135, 0.348);
    const botBar = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.024, 0.055), darkMat);
    botBar.position.set(0, -0.035, 0.348);
    const accentLedMat = new THREE.MeshStandardMaterial({
      color: '#6ce5ff',
      emissive: '#3ad4ff',
      emissiveIntensity: 1.25,
      roughness: 0.22,
      metalness: 0.2,
    });
    for (const s of [-1, 1]) {
      const sideBar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.185, 0.058), darkMat);
      sideBar.position.set(s * 0.265, 0.05, 0.345);
      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.055, 0.28), darkMat);
      temple.position.set(s * 0.34, 0.05, 0.19);
      temple.rotation.y = s * 0.24;
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.09, 0.018), accentLedMat);
      led.position.set(s * 0.282, 0.05, 0.358);
      visorGroup.add(sideBar, temple, led);
    }
    visorGroup.add(topBar, botBar, visorGlass);
    headGroup.add(visorGroup);
  } else if (config.eyewear === 'starshades') {
    for (const s of [-1, 1]) {
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.115), goldMat);
      star.scale.set(1, 1, 0.25);
      star.position.set(s * 0.14, 0.05, 0.355);
      headGroup.add(star);
    }
  } else if (config.eyewear === 'monocle') {
    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.016, 8, 22), goldMat);
    frame.position.set(0.135, 0.045, 0.355);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6), goldMat);
    chain.position.set(0.22, -0.05, 0.33);
    chain.rotation.z = -0.2;
    headGroup.add(frame, chain);
  }

  // Hat cosmetics
  if (config.hat === 'crown') {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.14, 18), goldMat);
    band.position.y = 0.36;
    headGroup.add(band);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const point = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 6), goldMat);
      point.position.set(Math.cos(a) * 0.24, 0.48, Math.sin(a) * 0.24);
      headGroup.add(point);
    }
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.045), new THREE.MeshStandardMaterial({ color: '#5b9cff', emissive: '#3466d6', emissiveIntensity: 0.4 }));
    gem.position.set(0, 0.36, 0.265);
    headGroup.add(gem);
  } else if (config.hat === 'beanie') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.39, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.56), hatMat);
    dome.position.y = 0.09;
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.065, 10, 26), trimMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = 0.18;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), whiteMat);
    pom.position.y = 0.49;
    headGroup.add(dome, cuff, pom);
  } else if (config.hat === 'headphones') {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.036, 10, 28, Math.PI), darkMat);
    arc.position.y = 0.05;
    headGroup.add(arc);
    for (const s of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.095, 18), hatMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(s * 0.38, 0.04, 0);
      const pad = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.028, 8, 18), darkMat);
      pad.rotation.y = Math.PI / 2;
      pad.position.set(s * 0.34, 0.04, 0);
      headGroup.add(cup, pad);
    }
  } else if (config.hat === 'wizard') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.52, 0.05, 24), hatMat);
    brim.position.y = 0.28;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.66, 20), hatMat);
    cone.position.set(0, 0.6, -0.04);
    cone.rotation.x = -0.18;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.035, 8, 22), goldMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.32;
    headGroup.add(brim, cone, band);
  } else if (config.hat === 'halo') {
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.032, 12, 32),
      new THREE.MeshStandardMaterial({
        color: '#f7df8b',
        emissive: '#e8b84b',
        emissiveIntensity: 0.9,
        roughness: 0.2,
        metalness: 0.8,
      })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.53;
    headGroup.add(halo);
  } else if (config.hat === 'bucket') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.49, 0.14, 24, 1, true), hatMat);
    brim.material.side = THREE.DoubleSide;
    brim.position.y = 0.22;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.2, 24), hatMat);
    crown.position.y = 0.35;
    headGroup.add(brim, crown);
  } else if (config.hat === 'tophat') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.04, 24), darkMat);
    brim.position.y = 0.3;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.44, 22), darkMat);
    top.position.y = 0.52;
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.275, 0.08, 22), hatMat);
    ribbon.position.y = 0.36;
    headGroup.add(brim, top, ribbon);
  } else if (config.hat === 'catears') {
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 4), hatMat);
      ear.position.set(s * 0.22, 0.36, 0.02);
      ear.rotation.z = -s * 0.32;
      ear.rotation.y = s * 0.2;
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.13, 4), new THREE.MeshStandardMaterial({ color: '#e598a6', roughness: 0.7 }));
      inner.position.set(s * 0.22, 0.35, 0.06);
      inner.rotation.z = -s * 0.32;
      headGroup.add(ear, inner);
    }
  }

  // Floating articulated Rec Room hands
  const leftHand = makeHand(skinMat, trimMat, -1);
  leftHand.position.set(-0.52, 0.56, 0.16);
  const rightHand = makeHand(skinMat, trimMat, 1);
  rightHand.position.set(0.52, 0.56, 0.16);

  // Held acoustic guitar (shown when playing campfire guitar)
  const guitarGroup = new THREE.Group();
  const gWood = new THREE.MeshStandardMaterial({ color: '#a86c3a', roughness: 0.42, metalness: 0.08 });
  const gRim = new THREE.MeshStandardMaterial({ color: '#5c361a', roughness: 0.55 });
  const gHole = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.35 });
  const lowerB = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 20), gWood);
  lowerB.rotation.x = Math.PI / 2;
  lowerB.position.set(0.06, -0.05, 0);
  const upperB = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 18), gWood);
  upperB.rotation.x = Math.PI / 2;
  upperB.position.set(-0.16, 0.06, 0);
  const gSound = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.11, 16), gHole);
  gSound.rotation.x = Math.PI / 2;
  gSound.position.set(0.02, -0.01, 0);
  const gNeck = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.065, 0.045), gRim);
  gNeck.position.set(-0.46, 0.19, 0);
  gNeck.rotation.z = -0.35;
  const gHead = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.04), gRim);
  gHead.position.set(-0.76, 0.3, 0);
  gHead.rotation.z = -0.35;
  guitarGroup.add(lowerB, upperB, gSound, gNeck, gHead);
  guitarGroup.position.set(0, 0.62, 0.44);
  guitarGroup.visible = false;

  // Held open ring box with glowing golden engagement ring & diamond
  const ringBoxGroup = new THREE.Group();
  const velvetMat = new THREE.MeshStandardMaterial({ color: '#6b1d2f', roughness: 0.88 });
  const boxBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.24), velvetMat);
  const boxLid = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.24), velvetMat);
  boxLid.position.set(0, 0.14, -0.11);
  boxLid.rotation.x = -1.1;
  const goldBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.062, 0.016, 10, 22),
    new THREE.MeshStandardMaterial({ color: '#f5d061', emissive: '#e8b84b', emissiveIntensity: 0.45, roughness: 0.18, metalness: 0.92 })
  );
  goldBand.position.set(0, 0.1, 0);
  const diamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.045),
    new THREE.MeshPhysicalMaterial({ color: '#e6f4ff', emissive: '#b8e0ff', emissiveIntensity: 0.7, roughness: 0.05, metalness: 0.1, clearcoat: 1 })
  );
  diamond.position.set(0, 0.17, 0);
  ringBoxGroup.add(boxBase, boxLid, goldBand, diamond);
  ringBoxGroup.position.set(0, 0.74, 0.62);
  ringBoxGroup.visible = false;

  bodyGroup.position.y = 0.22;
  root.add(bodyGroup, headGroup, leftHand, rightHand, guitarGroup, ringBoxGroup);

  upgradeObject3DToStandard(root, {
    isSoftwareGl: detectSoftwareGl(),
    upgradeGeometry: true,
    upgradeMaterials: true,
    enableShadows: true,
    isAvatar: true,
    skipObjects: new Set<THREE.Object3D>([shadow, ringMesh]),
  });

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          m.dispose();
        }
      }
    });
  };

  return {
    root,
    bodyGroup,
    headGroup,
    leftHand,
    rightHand,
    mouthMesh,
    leftEye,
    rightEye,
    ringMesh,
    backGroup,
    guitarGroup,
    ringBoxGroup,
    blinkTimer: 1.5 + Math.random() * 3,
    basePhase: seed * 1.73,
    dispose,
  };
}

export function animateRecRoomAvatar(
  rig: AvatarRig,
  t: number,
  dt: number,
  opts: {
    moving: boolean;
    speaking: boolean;
    audioLevel: number;
    emote?: EmoteType | null;
    emoteElapsed?: number;
    sitting?: boolean;
    playingGuitar?: boolean;
    inRange?: boolean;
  }
): void {
  const phase = t + rig.basePhase;
  const hover = opts.sitting ? Math.sin(phase * 1.6) * 0.015 : Math.sin(phase * 2.4) * 0.045;
  const moveBob = opts.moving && !opts.sitting ? Math.abs(Math.sin(phase * 8.5)) * 0.09 : 0;

  let bodyY = (opts.sitting ? 0.14 : 0.22) + hover + moveBob;
  let headY = (opts.sitting ? 1.2 : 1.32) + hover * 1.15 + moveBob;
  let torsoRotZ = opts.moving ? Math.sin(phase * 8.5) * 0.05 : Math.sin(phase * 1.2) * 0.015;
  let torsoRotX = opts.sitting ? -0.06 : 0;
  let headRotX = opts.moving ? 0.06 : Math.sin(phase * 1.5) * 0.025;
  let headRotZ = Math.sin(phase * 0.9) * 0.03;

  let lx = opts.sitting ? -0.34 : -0.52;
  let ly = opts.sitting ? 0.48 : 0.56 + hover * 1.2 + (opts.moving ? Math.sin(phase * 8.5) * 0.08 : 0);
  let lz = opts.sitting ? 0.36 : 0.16 + (opts.moving ? Math.cos(phase * 8.5) * 0.12 : 0);

  let rx = opts.sitting ? 0.34 : 0.52;
  let ry = opts.sitting ? 0.48 : 0.56 + hover * 1.2 - (opts.moving ? Math.sin(phase * 8.5) * 0.08 : 0);
  let rz = opts.sitting ? 0.36 : 0.16 - (opts.moving ? Math.cos(phase * 8.5) * 0.12 : 0);

  const isGuitar = Boolean(opts.playingGuitar || opts.emote === 'guitar');
  const isPropose = opts.emote === 'propose';

  // Looping emotes (dance, guitar, propose) continue until cancelled; one-shot emotes play a generous 6.0s cycle
  const persistentEmote = opts.emote === 'dance' || opts.emote === 'guitar' || opts.emote === 'propose';
  const et = opts.emoteElapsed ?? 0;
  const emoteActive = Boolean(opts.emote) && (persistentEmote || et < 6.0);

  if (isGuitar) {
    rig.guitarGroup.visible = true;
    const strum = Math.sin(t * 7.5) * 0.11;
    lx = -0.44;
    ly = 0.72 + Math.sin(t * 2.2) * 0.03;
    lz = 0.44;
    rx = 0.1;
    ry = 0.56 + strum;
    rz = 0.54;
    headRotZ = Math.sin(t * 1.8) * 0.08;
    headRotX = 0.1 + Math.sin(t * 1.2) * 0.04;
    rig.guitarGroup.position.y = (opts.sitting ? 0.52 : 0.6) + hover * 0.8;
    rig.guitarGroup.rotation.z = Math.sin(t * 1.8) * 0.04;
  } else {
    rig.guitarGroup.visible = false;
  }

  if (isPropose) {
    rig.ringBoxGroup.visible = true;
    // Drop gracefully onto one knee holding out the velvet ring box
    bodyY = 0.02 + Math.sin(t * 2.0) * 0.015;
    headY = 1.02 + Math.sin(t * 2.0) * 0.015;
    torsoRotX = 0.18;
    headRotX = -0.24;
    lx = -0.18;
    ly = 0.68;
    lz = 0.58;
    rx = 0.18;
    ry = 0.68;
    rz = 0.58;
    rig.ringBoxGroup.position.set(0, 0.72 + Math.sin(t * 2.8) * 0.025, 0.64);
    rig.ringBoxGroup.rotation.y = Math.sin(t * 1.5) * 0.12;
  } else {
    rig.ringBoxGroup.visible = false;
  }

  if (emoteActive && !isGuitar && !isPropose) {
    if (opts.emote === 'wave') {
      rx = 0.64 + Math.sin(t * 13) * 0.14;
      ry = 1.38 + Math.cos(t * 13) * 0.07;
      rz = 0.24;
      headRotZ = -0.14;
    } else if (opts.emote === 'dance') {
      torsoRotZ = Math.sin(t * 9.5) * 0.2;
      bodyY += Math.abs(Math.sin(t * 9.5)) * 0.15;
      headY += Math.abs(Math.sin(t * 9.5)) * 0.15;
      ly = 0.85 + Math.sin(t * 9.5) * 0.3;
      ry = 0.85 - Math.sin(t * 9.5) * 0.3;
      lx = -0.58;
      rx = 0.58;
    } else if (opts.emote === 'clap') {
      const clap = Math.abs(Math.sin(t * 13));
      lx = -0.08 - clap * 0.24;
      rx = 0.08 + clap * 0.24;
      ly = 0.92;
      ry = 0.92;
      lz = 0.5;
      rz = 0.5;
    } else if (opts.emote === 'laugh') {
      headRotX = -0.24 + Math.sin(t * 17) * 0.09;
      bodyY += Math.abs(Math.sin(t * 17)) * 0.06;
      lx = -0.32;
      rx = 0.32;
      ly = 0.64;
      ry = 0.64;
      lz = 0.38;
      rz = 0.38;
    } else if (opts.emote === 'jump') {
      const arc = Math.abs(Math.sin(t * 5.2)) * 0.68;
      bodyY += arc;
      headY += arc;
      ly = 1.18 + arc;
      ry = 1.18 + arc;
    } else if (opts.emote === 'heart') {
      lx = -0.18;
      rx = 0.18;
      ly = 1.58;
      ry = 1.58;
      lz = 0.24;
      rz = 0.24;
      headRotZ = Math.sin(t * 4) * 0.09;
    }
  }

  rig.bodyGroup.position.y = THREE.MathUtils.damp(rig.bodyGroup.position.y, bodyY, 12, dt);
  rig.bodyGroup.rotation.z = THREE.MathUtils.damp(rig.bodyGroup.rotation.z, torsoRotZ, 12, dt);
  rig.bodyGroup.rotation.x = THREE.MathUtils.damp(rig.bodyGroup.rotation.x, torsoRotX, 12, dt);
  rig.headGroup.position.y = THREE.MathUtils.damp(rig.headGroup.position.y, headY, 12, dt);
  rig.headGroup.rotation.x = THREE.MathUtils.damp(rig.headGroup.rotation.x, headRotX, 10, dt);
  rig.headGroup.rotation.z = THREE.MathUtils.damp(rig.headGroup.rotation.z, headRotZ, 10, dt);

  rig.leftHand.position.set(
    THREE.MathUtils.damp(rig.leftHand.position.x, lx, 14, dt),
    THREE.MathUtils.damp(rig.leftHand.position.y, ly, 14, dt),
    THREE.MathUtils.damp(rig.leftHand.position.z, lz, 14, dt)
  );
  rig.rightHand.position.set(
    THREE.MathUtils.damp(rig.rightHand.position.x, rx, 14, dt),
    THREE.MathUtils.damp(rig.rightHand.position.y, ry, 14, dt),
    THREE.MathUtils.damp(rig.rightHand.position.z, rz, 14, dt)
  );

  // Mouth reacts to speaking audio level
  const speakOpen = opts.speaking ? Math.min(1, Math.max(0.28, opts.audioLevel * 2.2 + Math.abs(Math.sin(t * 22)) * 0.45)) : 0;
  const mouthTargetY = opts.speaking ? 0.35 + speakOpen * 0.95 : 0.26;
  rig.mouthMesh.scale.y = THREE.MathUtils.damp(rig.mouthMesh.scale.y, mouthTargetY, 20, dt);

  // Gentle blinking
  rig.blinkTimer -= dt;
  const blinking = rig.blinkTimer < 0.11;
  if (rig.blinkTimer <= 0) {
    rig.blinkTimer = 2.6 + Math.random() * 3.5;
  }
  const targetEyeY = blinking ? 0.12 : 1.0;
  rig.leftEye.scale.y = THREE.MathUtils.damp(rig.leftEye.scale.y, targetEyeY * 1.1, 22, dt);
  if (!rig.rightEye.userData.isWink) {
    rig.rightEye.scale.y = THREE.MathUtils.damp(rig.rightEye.scale.y, targetEyeY * 1.1, 22, dt);
  }

  // Speaking / Proposal golden glow ring beneath avatar
  const ringMat = rig.ringMesh.material as THREE.MeshBasicMaterial;
  const targetOpacity = isPropose ? 0.85 : opts.speaking ? 0.72 : opts.inRange ? 0.16 : 0;
  ringMat.opacity = THREE.MathUtils.damp(ringMat.opacity, targetOpacity, 10, dt);
  ringMat.color.set(isPropose ? '#f5d061' : opts.speaking ? '#4cd997' : '#5b7cfa');
  const ringScale = isPropose ? 1.15 + Math.sin(t * 4) * 0.08 : opts.speaking ? 1 + speakOpen * 0.18 : 1;
  rig.ringMesh.scale.setScalar(THREE.MathUtils.damp(rig.ringMesh.scale.x, ringScale, 12, dt));
}

