import * as THREE from 'three';
import type { StudioObject, StudioPrefabType } from '../types.ts';
import {
  createBeveledBox,
  createSubdividedCone,
  createSubdividedCylinder,
  createSubdividedSphere,
  detectSoftwareGl,
  makeEmissiveMaterial,
  makeGlassMaterial,
  makePBRMaterial,
  upgradeObject3DToStandard,
  type PBRSurfaceKind,
} from './graphicsPipeline.ts';

export interface StudioPrefabMeta {
  type: StudioPrefabType;
  label: string;
  category: 'Nature' | 'Light' | 'Furniture' | 'Portal' | 'Build';
  defaultColor: string;
  defaultEmissive?: string;
  defaultLightOn?: boolean;
  defaultScale?: [number, number, number];
}

export const STUDIO_PREFAB_CATALOG: StudioPrefabMeta[] = [
  { type: 'tree', label: 'Oak Tree', category: 'Nature', defaultColor: '#4e8a5c' },
  { type: 'pine', label: 'Pine Tree', category: 'Nature', defaultColor: '#2f6a4f' },
  { type: 'blossom', label: 'Blossom', category: 'Nature', defaultColor: '#f5a9cb' },
  { type: 'lamp', label: 'Street Lamp', category: 'Light', defaultColor: '#2c313d', defaultEmissive: '#ffd28a', defaultLightOn: true },
  { type: 'lantern', label: 'Lantern', category: 'Light', defaultColor: '#f7b267', defaultEmissive: '#ffb85c', defaultLightOn: true },
  { type: 'campfire', label: 'Campfire', category: 'Light', defaultColor: '#ff7a33', defaultEmissive: '#ff6b22', defaultLightOn: true },
  { type: 'bench', label: 'Bench', category: 'Furniture', defaultColor: '#8d6443' },
  { type: 'table', label: 'Table', category: 'Furniture', defaultColor: '#9c714c' },
  { type: 'door', label: 'Magic Door', category: 'Portal', defaultColor: '#7a5438', defaultEmissive: '#76e4f7', defaultLightOn: false },
  { type: 'portal', label: 'Portal Ring', category: 'Portal', defaultColor: '#7c5cff', defaultEmissive: '#8866ff', defaultLightOn: true },
  { type: 'arch', label: 'Archway', category: 'Build', defaultColor: '#d9d3c7' },
  { type: 'pillar', label: 'Pillar', category: 'Build', defaultColor: '#cfc9bc' },
  { type: 'fountain', label: 'Fountain', category: 'Build', defaultColor: '#c9c6be', defaultEmissive: '#6ad4ff', defaultLightOn: true },
  { type: 'screen', label: 'Holo Screen', category: 'Build', defaultColor: '#1f2636', defaultEmissive: '#58c4ff', defaultLightOn: true },
  { type: 'cube', label: 'Block', category: 'Build', defaultColor: '#6f7ff5' },
  { type: 'sphere', label: 'Orb', category: 'Build', defaultColor: '#4ed9b8', defaultEmissive: '#35c9a7', defaultLightOn: false },
];

export interface StudioObjectHandle {
  group: THREE.Group;
  primaryMaterials: THREE.MeshStandardMaterial[];
  emissiveMaterials: THREE.MeshStandardMaterial[];
  pointLight: THREE.PointLight | null;
  animatedParts: THREE.Object3D[];
}

function makeStd(
  color: string,
  roughness = 0.72,
  metalness = 0.08,
  kind: PBRSurfaceKind = 'plaster'
): THREE.MeshPhysicalMaterial {
  return makePBRMaterial({
    color: color || '#8899aa',
    roughness,
    metalness,
    kind,
  });
}

function tagMesh(mesh: THREE.Mesh, studioObjectId: string, cast = true, receive = true): THREE.Mesh {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  mesh.userData.studioObjectId = studioObjectId;
  return mesh;
}

export function buildStudioObjectMesh(obj: StudioObject): StudioObjectHandle {
  const isSw = detectSoftwareGl();
  const group = new THREE.Group();
  group.name = `studio:${obj.id}`;
  group.userData.studioObjectId = obj.id;
  group.userData.studioPrefab = obj.prefab;

  const primaryMaterials: THREE.MeshStandardMaterial[] = [];
  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];
  const animatedParts: THREE.Object3D[] = [];
  let pointLight: THREE.PointLight | null = null;

  const mainKind: PBRSurfaceKind =
    obj.prefab === 'tree' || obj.prefab === 'pine' || obj.prefab === 'blossom'
      ? 'foliage'
      : obj.prefab === 'bench' || obj.prefab === 'table' || obj.prefab === 'door'
        ? 'wood'
        : obj.prefab === 'lamp' || obj.prefab === 'screen'
          ? 'metal'
          : 'stone';

  const mainMat = makeStd(
    obj.color || '#7c8aa6',
    mainKind === 'metal' ? 0.32 : mainKind === 'wood' ? 0.64 : mainKind === 'foliage' ? 0.8 : 0.74,
    mainKind === 'metal' ? 0.72 : 0.06,
    mainKind
  );
  primaryMaterials.push(mainMat);

  const emColor = obj.emissive || '#ffd28a';
  const emOn = obj.lightOn ?? true;
  const emIntensity = emOn ? (obj.emissiveIntensity ?? 1.8) : 0;

  const makeGlow = (colorHex = emColor, baseColor?: string): THREE.MeshPhysicalMaterial => {
    const m = makeEmissiveMaterial({
      color: baseColor || colorHex,
      emissive: colorHex,
      intensity: emIntensity,
      isSoftwareGl: isSw,
    });
    emissiveMaterials.push(m);
    return m;
  };

  switch (obj.prefab) {
    case 'tree': {
      const trunkMat = makeStd('#6e4c32', 0.88, 0.02, 'wood');
      const trunkPts = [
        new THREE.Vector2(0.02, 0),
        new THREE.Vector2(0.42, 0.05),
        new THREE.Vector2(0.28, 0.75),
        new THREE.Vector2(0.22, 1.85),
        new THREE.Vector2(0.18, 2.25),
      ];
      const trunk = tagMesh(new THREE.Mesh(new THREE.LatheGeometry(trunkPts, 24), trunkMat), obj.id);
      trunk.geometry.userData.mingleUpgraded = true;
      group.add(trunk);

      const foliage1 = tagMesh(new THREE.Mesh(new THREE.IcosahedronGeometry(1.42, 2), mainMat), obj.id);
      foliage1.position.set(0, 2.75, 0);
      foliage1.scale.set(1.05, 0.92, 1.02);
      group.add(foliage1);

      const foliage2 = tagMesh(new THREE.Mesh(new THREE.IcosahedronGeometry(0.96, 2), mainMat), obj.id);
      foliage2.position.set(0.68, 3.22, 0.4);
      group.add(foliage2);

      const foliage3 = tagMesh(new THREE.Mesh(new THREE.IcosahedronGeometry(0.86, 2), mainMat), obj.id);
      foliage3.position.set(-0.62, 3.08, -0.36);
      group.add(foliage3);
      break;
    }

    case 'pine': {
      const trunkMat = makeStd('#61422c', 0.9, 0.02, 'wood');
      const trunk = tagMesh(new THREE.Mesh(createSubdividedCylinder(0.18, 0.3, 1.45, 24), trunkMat), obj.id);
      trunk.position.y = 0.72;
      group.add(trunk);

      const tiers: Array<[number, number, number]> = [
        [1.55, 1.9, 1.8],
        [1.2, 1.65, 2.85],
        [0.82, 1.35, 3.85],
      ];
      for (const [r, h, y] of tiers) {
        const cone = tagMesh(new THREE.Mesh(createSubdividedCone(r, h, 24), mainMat), obj.id);
        cone.position.y = y;
        group.add(cone);
      }
      break;
    }

    case 'blossom': {
      const trunkMat = makeStd('#5c3d35', 0.88, 0.02, 'wood');
      const trunk = tagMesh(new THREE.Mesh(createSubdividedCylinder(0.17, 0.32, 2.35, 24), trunkMat), obj.id);
      trunk.position.y = 1.16;
      trunk.rotation.z = 0.08;
      group.add(trunk);

      const puffs: Array<[number, number, number, number]> = [
        [0, 2.8, 0, 1.35],
        [0.85, 2.6, 0.3, 0.9],
        [-0.75, 2.75, -0.3, 0.85],
        [0.2, 3.4, -0.35, 0.8],
      ];
      for (const [x, y, z, r] of puffs) {
        const puff = tagMesh(new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), mainMat), obj.id);
        puff.position.set(x, y, z);
        group.add(puff);
      }
      break;
    }

    case 'lamp': {
      const base = tagMesh(new THREE.Mesh(createSubdividedCylinder(0.24, 0.36, 0.38, 24), mainMat), obj.id);
      base.position.y = 0.19;
      group.add(base);

      const collar = tagMesh(new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 14, 32), mainMat), obj.id);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.38;
      group.add(collar);

      const pole = tagMesh(new THREE.Mesh(createSubdividedCylinder(0.08, 0.11, 3.6, 24), mainMat), obj.id);
      pole.position.y = 2.0;
      group.add(pole);

      const arm = tagMesh(new THREE.Mesh(createBeveledBox(0.92, 0.11, 0.11, 3, 0.25), mainMat), obj.id);
      arm.position.set(0.38, 3.7, 0);
      group.add(arm);

      // Emissive inner filament bulb + optical glass outer globe (transmission!)
      const bulbMat = makeGlow('#ffd28a', '#fff6e0');
      const bulb = tagMesh(new THREE.Mesh(createSubdividedSphere(0.16, 24, 18), bulbMat), obj.id, false, false);
      bulb.position.set(0.76, 3.45, 0);
      group.add(bulb);

      const globeMat = makeGlassMaterial({
        color: '#fff9ec',
        tint: '#ffe6b8',
        thickness: 0.32,
        transmission: 0.88,
        isSoftwareGl: isSw,
      });
      const globe = tagMesh(new THREE.Mesh(createSubdividedSphere(0.27, 28, 20), globeMat), obj.id, false, false);
      globe.name = 'lamp_glass_globe';
      globe.position.set(0.76, 3.45, 0);
      group.add(globe);

      const cap = tagMesh(new THREE.Mesh(createSubdividedCone(0.36, 0.24, 24), mainMat), obj.id);
      cap.position.set(0.76, 3.74, 0);
      group.add(cap);

      pointLight = new THREE.PointLight(new THREE.Color(emColor), emOn ? 4.2 : 0, 15, 1.5);
      pointLight.position.set(0.76, 3.35, 0);
      group.add(pointLight);
      break;
    }

    case 'lantern': {
      const frameMat = makeStd('#2c303a', 0.38, 0.72, 'metal');
      const base = tagMesh(new THREE.Mesh(createSubdividedCylinder(0.26, 0.32, 0.14, 24), frameMat), obj.id);
      base.position.y = 0.07;
      group.add(base);

      const glowMat = makeGlow(emColor, obj.color);
      const core = tagMesh(new THREE.Mesh(createSubdividedSphere(0.14, 20, 16), glowMat), obj.id, false, false);
      core.position.y = 0.42;
      group.add(core);

      const glassMat = makeGlassMaterial({
        color: '#fff5e0',
        tint: emColor,
        thickness: 0.28,
        transmission: 0.84,
        isSoftwareGl: isSw,
      });
      const body = tagMesh(new THREE.Mesh(createSubdividedCylinder(0.22, 0.22, 0.54, 24), glassMat), obj.id, false, false);
      body.name = 'lantern_glass_housing';
      body.position.y = 0.42;
      group.add(body);

      const roof = tagMesh(new THREE.Mesh(createSubdividedCone(0.38, 0.26, 24), frameMat), obj.id);
      roof.position.y = 0.8;
      group.add(roof);

      pointLight = new THREE.PointLight(new THREE.Color(emColor), emOn ? 2.8 : 0, 11, 1.5);
      pointLight.position.y = 0.55;
      group.add(pointLight);
      break;
    }

    case 'campfire': {
      const stoneMat = makeStd('#7b7d85', 0.88, 0.04, 'stone');
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rock = tagMesh(new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 1), stoneMat), obj.id);
        rock.position.set(Math.cos(a) * 0.72, 0.16, Math.sin(a) * 0.72);
        rock.scale.set(1.12, 0.68, 0.96);
        group.add(rock);
      }
      const logMat = makeStd('#5c3d28', 0.9, 0.02, 'wood');
      for (let i = 0; i < 3; i++) {
        const log = tagMesh(new THREE.Mesh(createSubdividedCylinder(0.08, 0.1, 1.0, 24), logMat), obj.id);
        log.position.y = 0.14;
        log.rotation.z = Math.PI / 2;
        log.rotation.y = (i * Math.PI) / 3;
        group.add(log);
      }
      const flameMat = makeGlow('#ff7a22', obj.color);
      const flame = tagMesh(new THREE.Mesh(createSubdividedCone(0.34, 0.95, 24), flameMat), obj.id, false, false);
      flame.position.y = 0.58;
      group.add(flame);
      animatedParts.push(flame);

      pointLight = new THREE.PointLight(new THREE.Color('#ff8833'), emOn ? 4.0 : 0, 13, 1.5);
      pointLight.position.y = 0.9;
      group.add(pointLight);
      break;
    }

    case 'bench': {
      const metalMat = makeStd('#2f3542', 0.34, 0.78, 'metal');
      const seat = tagMesh(new THREE.Mesh(createBeveledBox(2.1, 0.14, 0.62, 3, 0.16), mainMat), obj.id);
      seat.position.y = 0.52;
      group.add(seat);

      const back = tagMesh(new THREE.Mesh(createBeveledBox(2.1, 0.52, 0.12, 3, 0.14), mainMat), obj.id);
      back.position.set(0, 0.92, -0.26);
      back.rotation.x = -0.14;
      group.add(back);

      for (const sx of [-0.82, 0.82]) {
        const leg = tagMesh(new THREE.Mesh(createBeveledBox(0.12, 0.5, 0.52, 3, 0.18), metalMat), obj.id);
        leg.position.set(sx, 0.25, 0);
        group.add(leg);
      }
      break;
    }

    case 'table': {
      const top = tagMesh(new THREE.Mesh(createBeveledBox(2.0, 0.14, 1.1, 3, 0.18), mainMat), obj.id);
      top.position.y = 0.88;
      group.add(top);

      // Decorative recessed glass inlay on top
      const glassTopMat = makeGlassMaterial({
        color: '#e8f4ff',
        tint: '#9ecbff',
        thickness: 0.15,
        transmission: 0.78,
        isSoftwareGl: isSw,
      });
      const inlay = tagMesh(new THREE.Mesh(createBeveledBox(1.52, 0.03, 0.72, 2, 0.2), glassTopMat), obj.id, false, true);
      inlay.name = 'table_glass_inlay';
      inlay.position.y = 0.955;
      group.add(inlay);

      for (const [lx, lz] of [
        [-0.82, -0.4],
        [0.82, -0.4],
        [-0.82, 0.4],
        [0.82, 0.4],
      ]) {
        const leg = tagMesh(new THREE.Mesh(createSubdividedCylinder(0.06, 0.075, 0.88, 24), mainMat), obj.id);
        leg.position.set(lx, 0.44, lz);
        group.add(leg);
      }
      break;
    }

    case 'door': {
      const frameMat = makeStd('#3b322c', 0.72, 0.18, 'wood');
      const left = tagMesh(new THREE.Mesh(createBeveledBox(0.24, 2.9, 0.34, 3, 0.12), frameMat), obj.id);
      left.position.set(-0.88, 1.45, 0);
      group.add(left);

      const right = tagMesh(new THREE.Mesh(createBeveledBox(0.24, 2.9, 0.34, 3, 0.12), frameMat), obj.id);
      right.position.set(0.88, 1.45, 0);
      group.add(right);

      const lintel = tagMesh(new THREE.Mesh(createBeveledBox(2.14, 0.32, 0.44, 3, 0.14), frameMat), obj.id);
      lintel.position.set(0, 2.98, 0);
      group.add(lintel);

      const panel = tagMesh(new THREE.Mesh(createBeveledBox(1.52, 2.75, 0.14, 3, 0.12), mainMat), obj.id);
      panel.position.set(0, 1.38, 0);
      group.add(panel);

      // Transmissive glass window panel in door
      const winGlassMat = makeGlassMaterial({
        color: '#d8f6ff',
        tint: emColor,
        thickness: 0.2,
        transmission: 0.9,
        isSoftwareGl: isSw,
      });
      const win = tagMesh(new THREE.Mesh(createBeveledBox(0.92, 0.92, 0.18, 2, 0.15), winGlassMat), obj.id, false, false);
      win.name = 'door_glass_pane';
      win.position.set(0, 1.98, 0);
      group.add(win);

      const knobMat = makeGlow(emColor, '#d4f6ff');
      const knob = tagMesh(new THREE.Mesh(createSubdividedSphere(0.11, 24, 18), knobMat), obj.id, false, false);
      knob.position.set(0.55, 1.25, 0.12);
      group.add(knob);
      break;
    }

    case 'portal': {
      const base = tagMesh(new THREE.Mesh(createSubdividedCylinder(1.55, 1.72, 0.28, 32), makeStd('#2f3242', 0.42, 0.65, 'metal')), obj.id);
      base.position.y = 0.14;
      group.add(base);

      const ring = tagMesh(new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.18, 18, 48), mainMat), obj.id);
      ring.position.y = 1.75;
      group.add(ring);
      animatedParts.push(ring);

      const swirlMat = makeGlow(emColor, '#77ddff');
      swirlMat.transparent = true;
      swirlMat.opacity = 0.72;
      swirlMat.side = THREE.DoubleSide;
      const disc = tagMesh(new THREE.Mesh(new THREE.CircleGeometry(1.26, 40), swirlMat), obj.id, false, false);
      disc.position.y = 1.75;
      group.add(disc);
      animatedParts.push(disc);

      // Outer crystal glass refraction torus
      const glassRingMat = makeGlassMaterial({
        color: '#e5f5ff',
        tint: emColor,
        thickness: 0.4,
        transmission: 0.85,
        isSoftwareGl: isSw,
      });
      const glassRing = tagMesh(new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.08, 14, 48), glassRingMat), obj.id, false, false);
      glassRing.name = 'portal_glass_halo';
      glassRing.position.y = 1.75;
      group.add(glassRing);

      pointLight = new THREE.PointLight(new THREE.Color(emColor), emOn ? 3.8 : 0, 15, 1.4);
      pointLight.position.set(0, 1.85, 0.4);
      group.add(pointLight);
      break;
    }

    case 'arch': {
      for (const sx of [-1.6, 1.6]) {
        const col = tagMesh(new THREE.Mesh(createBeveledBox(0.55, 3.2, 0.55, 3, 0.1), mainMat), obj.id);
        col.position.set(sx, 1.6, 0);
        group.add(col);
      }
      const arc = tagMesh(new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.3, 18, 36, Math.PI), mainMat), obj.id);
      arc.position.set(0, 3.1, 0);
      group.add(arc);
      break;
    }

    case 'pillar': {
      const base = tagMesh(new THREE.Mesh(createBeveledBox(0.95, 0.3, 0.95, 3, 0.14), mainMat), obj.id);
      base.position.y = 0.15;
      group.add(base);

      const shaft = tagMesh(new THREE.Mesh(createSubdividedCylinder(0.34, 0.38, 3.4, 28), mainMat), obj.id);
      shaft.position.y = 2.0;
      group.add(shaft);

      const cap = tagMesh(new THREE.Mesh(createBeveledBox(0.95, 0.28, 0.95, 3, 0.14), mainMat), obj.id);
      cap.position.y = 3.84;
      group.add(cap);
      break;
    }

    case 'fountain': {
      const basin = tagMesh(new THREE.Mesh(createSubdividedCylinder(1.9, 1.65, 0.58, 32), mainMat), obj.id);
      basin.position.y = 0.29;
      group.add(basin);

      const waterMat = makeGlassMaterial({
        color: '#88ddff',
        tint: emColor,
        thickness: 0.65,
        transmission: 0.88,
        isSoftwareGl: isSw,
      });
      const water = tagMesh(new THREE.Mesh(createSubdividedCylinder(1.65, 1.65, 0.12, 32), waterMat), obj.id, false, true);
      water.name = 'fountain_glass_water';
      water.position.y = 0.56;
      group.add(water);

      const spire = tagMesh(new THREE.Mesh(createSubdividedCylinder(0.22, 0.36, 1.6, 24), mainMat), obj.id);
      spire.position.y = 1.1;
      group.add(spire);

      const bowl = tagMesh(new THREE.Mesh(createSubdividedCylinder(0.76, 0.24, 0.28, 28), mainMat), obj.id);
      bowl.position.y = 1.82;
      group.add(bowl);

      const jetMat = makeGlow(emColor, '#d8f6ff');
      const jet = tagMesh(new THREE.Mesh(createSubdividedSphere(0.24, 24, 18), jetMat), obj.id, false, false);
      jet.position.y = 2.18;
      group.add(jet);
      animatedParts.push(jet);
      break;
    }

    case 'screen': {
      const stand = tagMesh(new THREE.Mesh(createBeveledBox(0.45, 1.3, 0.36, 3, 0.14), mainMat), obj.id);
      stand.position.y = 0.65;
      group.add(stand);

      const frame = tagMesh(new THREE.Mesh(createBeveledBox(3.8, 2.25, 0.2, 3, 0.1), mainMat), obj.id);
      frame.position.y = 2.25;
      group.add(frame);

      const panelMat = makeGlow(emColor, '#173852');
      const panel = tagMesh(new THREE.Mesh(new THREE.PlaneGeometry(3.46, 1.92), panelMat), obj.id, false, false);
      panel.position.set(0, 2.25, 0.11);
      group.add(panel);

      // Anti-glare transmissive glass front sheet
      const glassMat = makeGlassMaterial({
        color: '#e8f7ff',
        tint: emColor,
        thickness: 0.08,
        transmission: 0.72,
        isSoftwareGl: isSw,
      });
      const glass = tagMesh(new THREE.Mesh(new THREE.PlaneGeometry(3.52, 1.98), glassMat), obj.id, false, false);
      glass.name = 'screen_glass_cover';
      glass.position.set(0, 2.25, 0.125);
      group.add(glass);
      break;
    }

    case 'sphere': {
      if (obj.emissive && emOn) {
        const core = tagMesh(new THREE.Mesh(createSubdividedSphere(0.56, 28, 20), makeGlow(emColor, obj.color)), obj.id, false, false);
        core.position.y = 0.85;
        group.add(core);
        const shellMat = makeGlassMaterial({
          color: '#f2fbff',
          tint: emColor,
          thickness: 0.45,
          transmission: 0.9,
          isSoftwareGl: isSw,
        });
        const shell = tagMesh(new THREE.Mesh(createSubdividedSphere(0.86, 32, 24), shellMat), obj.id, false, false);
        shell.name = 'orb_glass_shell';
        shell.position.y = 0.85;
        group.add(shell);
        pointLight = new THREE.PointLight(new THREE.Color(emColor), 2.8, 11, 1.5);
        pointLight.position.y = 0.85;
        group.add(pointLight);
      } else {
        const orb = tagMesh(new THREE.Mesh(createSubdividedSphere(0.85, 32, 24), mainMat), obj.id);
        orb.position.y = 0.85;
        group.add(orb);
      }
      break;
    }

    case 'cube':
    default: {
      const box = tagMesh(new THREE.Mesh(createBeveledBox(1.4, 1.4, 1.4, 3, 0.1), mainMat), obj.id);
      box.position.y = 0.7;
      group.add(box);
      break;
    }
  }

  // Enforce standard across any future custom meshes added to studio prefabs
  upgradeObject3DToStandard(group, {
    isSoftwareGl: isSw,
    upgradeGeometry: true,
    upgradeMaterials: true,
    enableShadows: true,
  });

  group.position.set(obj.position[0], obj.position[1], obj.position[2]);
  group.rotation.set(obj.rotation[0], obj.rotation[1], obj.rotation[2]);
  group.scale.set(obj.scale[0], obj.scale[1], obj.scale[2]);
  group.visible = obj.visible !== false;

  return { group, primaryMaterials, emissiveMaterials, pointLight, animatedParts };
}

export function applyStudioVisualState(
  handle: StudioObjectHandle,
  patch: {
    color?: string;
    emissive?: string;
    emissiveIntensity?: number;
    lightOn?: boolean;
    visible?: boolean;
  }
): void {
  if (patch.color) {
    try {
      const c = new THREE.Color(patch.color);
      for (const m of handle.primaryMaterials) m.color.copy(c);
    } catch {
      // ignore invalid hex
    }
  }
  if (patch.emissive) {
    try {
      const e = new THREE.Color(patch.emissive);
      for (const m of handle.emissiveMaterials) m.emissive.copy(e);
      if (handle.pointLight) handle.pointLight.color.copy(e);
    } catch {
      // ignore invalid hex
    }
  }
  if (typeof patch.lightOn === 'boolean' || typeof patch.emissiveIntensity === 'number') {
    const on = patch.lightOn ?? (handle.pointLight ? handle.pointLight.intensity > 0.05 : true);
    const intensity = on ? (patch.emissiveIntensity ?? 1.8) : 0;
    for (const m of handle.emissiveMaterials) m.emissiveIntensity = intensity;
    if (handle.pointLight) {
      handle.pointLight.intensity = on ? Math.max(0.5, intensity * 2.2) : 0;
    }
  }
  if (typeof patch.visible === 'boolean') {
    handle.group.visible = patch.visible;
  }
}
