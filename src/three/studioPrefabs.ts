import * as THREE from 'three';
import type { StudioObject, StudioPrefabType } from '../types.ts';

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

function makeStd(color: string, roughness = 0.72, metalness = 0.08): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color || '#8899aa'),
    roughness,
    metalness,
  });
}

function tagMesh(mesh: THREE.Mesh, studioObjectId: string, cast = true, receive = true): THREE.Mesh {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  mesh.userData.studioObjectId = studioObjectId;
  return mesh;
}

export function buildStudioObjectMesh(obj: StudioObject): StudioObjectHandle {
  const group = new THREE.Group();
  group.name = `studio:${obj.id}`;
  group.userData.studioObjectId = obj.id;
  group.userData.studioPrefab = obj.prefab;

  const primaryMaterials: THREE.MeshStandardMaterial[] = [];
  const emissiveMaterials: THREE.MeshStandardMaterial[] = [];
  const animatedParts: THREE.Object3D[] = [];
  let pointLight: THREE.PointLight | null = null;

  const mainMat = makeStd(obj.color || '#7c8aa6');
  primaryMaterials.push(mainMat);

  const emColor = obj.emissive || '#ffd28a';
  const emOn = obj.lightOn ?? true;
  const emIntensity = emOn ? (obj.emissiveIntensity ?? 1.6) : 0;

  const makeGlow = (colorHex = emColor, baseColor?: string): THREE.MeshStandardMaterial => {
    const m = new THREE.MeshStandardMaterial({
      color: new THREE.Color(baseColor || colorHex),
      emissive: new THREE.Color(colorHex),
      emissiveIntensity: emIntensity,
      roughness: 0.25,
      metalness: 0.1,
    });
    emissiveMaterials.push(m);
    return m;
  };

  switch (obj.prefab) {
    case 'tree': {
      const trunkMat = makeStd('#6e4c32', 0.9, 0.02);
      const trunk = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 2.2, 8), trunkMat), obj.id);
      trunk.position.y = 1.1;
      group.add(trunk);

      const foliage1 = tagMesh(new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 0), mainMat), obj.id);
      foliage1.position.set(0, 2.75, 0);
      group.add(foliage1);

      const foliage2 = tagMesh(new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), mainMat), obj.id);
      foliage2.position.set(0.65, 3.25, 0.4);
      group.add(foliage2);

      const foliage3 = tagMesh(new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 0), mainMat), obj.id);
      foliage3.position.set(-0.6, 3.1, -0.35);
      group.add(foliage3);
      break;
    }

    case 'pine': {
      const trunkMat = makeStd('#61422c', 0.9, 0.02);
      const trunk = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.4, 7), trunkMat), obj.id);
      trunk.position.y = 0.7;
      group.add(trunk);

      const tiers: Array<[number, number, number]> = [
        [1.55, 1.9, 1.8],
        [1.2, 1.65, 2.85],
        [0.82, 1.35, 3.85],
      ];
      for (const [r, h, y] of tiers) {
        const cone = tagMesh(new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mainMat), obj.id);
        cone.position.y = y;
        group.add(cone);
      }
      break;
    }

    case 'blossom': {
      const trunkMat = makeStd('#5c3d35', 0.88, 0.02);
      const trunk = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 2.3, 8), trunkMat), obj.id);
      trunk.position.y = 1.15;
      trunk.rotation.z = 0.08;
      group.add(trunk);

      const puffs: Array<[number, number, number, number]> = [
        [0, 2.8, 0, 1.35],
        [0.85, 2.6, 0.3, 0.9],
        [-0.75, 2.75, -0.3, 0.85],
        [0.2, 3.4, -0.35, 0.8],
      ];
      for (const [x, y, z, r] of puffs) {
        const puff = tagMesh(new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mainMat), obj.id);
        puff.position.set(x, y, z);
        group.add(puff);
      }
      break;
    }

    case 'lamp': {
      const base = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.36, 8), mainMat), obj.id);
      base.position.y = 0.18;
      group.add(base);

      const pole = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.6, 8), mainMat), obj.id);
      pole.position.y = 2.0;
      group.add(pole);

      const arm = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.1, 0.1), mainMat), obj.id);
      arm.position.set(0.38, 3.7, 0);
      group.add(arm);

      const bulbMat = makeGlow('#ffd28a', '#fff5dc');
      const bulb = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), bulbMat), obj.id, false, false);
      bulb.position.set(0.76, 3.46, 0);
      group.add(bulb);

      const cap = tagMesh(new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.22, 8), mainMat), obj.id);
      cap.position.set(0.76, 3.7, 0);
      group.add(cap);

      pointLight = new THREE.PointLight(new THREE.Color(emColor), emOn ? 3.8 : 0, 14, 1.5);
      pointLight.position.set(0.76, 3.35, 0);
      group.add(pointLight);
      break;
    }

    case 'lantern': {
      const frameMat = makeStd('#2c303a', 0.6, 0.5);
      const base = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.14, 6), frameMat), obj.id);
      base.position.y = 0.07;
      group.add(base);

      const glowMat = makeGlow(emColor, obj.color);
      const body = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.54, 6), glowMat), obj.id, false, false);
      body.position.y = 0.42;
      group.add(body);

      const roof = tagMesh(new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.24, 6), frameMat), obj.id);
      roof.position.y = 0.8;
      group.add(roof);

      pointLight = new THREE.PointLight(new THREE.Color(emColor), emOn ? 2.4 : 0, 10, 1.5);
      pointLight.position.y = 0.55;
      group.add(pointLight);
      break;
    }

    case 'campfire': {
      const stoneMat = makeStd('#7b7d85', 0.9, 0.04);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const rock = tagMesh(new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), stoneMat), obj.id);
        rock.position.set(Math.cos(a) * 0.72, 0.16, Math.sin(a) * 0.72);
        rock.scale.set(1.1, 0.7, 0.95);
        group.add(rock);
      }
      const logMat = makeStd('#5c3d28', 0.92, 0.02);
      for (let i = 0; i < 3; i++) {
        const log = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.0, 6), logMat), obj.id);
        log.position.y = 0.14;
        log.rotation.z = Math.PI / 2;
        log.rotation.y = (i * Math.PI) / 3;
        group.add(log);
      }
      const flameMat = makeGlow('#ff7a22', obj.color);
      const flame = tagMesh(new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.95, 7), flameMat), obj.id, false, false);
      flame.position.y = 0.58;
      group.add(flame);
      animatedParts.push(flame);

      pointLight = new THREE.PointLight(new THREE.Color('#ff8833'), emOn ? 3.5 : 0, 12, 1.5);
      pointLight.position.y = 0.9;
      group.add(pointLight);
      break;
    }

    case 'bench': {
      const metalMat = makeStd('#2f3542', 0.45, 0.65);
      const seat = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.62), mainMat), obj.id);
      seat.position.y = 0.52;
      group.add(seat);

      const back = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.52, 0.12), mainMat), obj.id);
      back.position.set(0, 0.92, -0.26);
      back.rotation.x = -0.14;
      group.add(back);

      for (const sx of [-0.82, 0.82]) {
        const leg = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.52), metalMat), obj.id);
        leg.position.set(sx, 0.25, 0);
        group.add(leg);
      }
      break;
    }

    case 'table': {
      const top = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 1.1), mainMat), obj.id);
      top.position.y = 0.88;
      group.add(top);

      for (const [lx, lz] of [
        [-0.82, -0.4],
        [0.82, -0.4],
        [-0.82, 0.4],
        [0.82, 0.4],
      ]) {
        const leg = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.88, 6), mainMat), obj.id);
        leg.position.set(lx, 0.44, lz);
        group.add(leg);
      }
      break;
    }

    case 'door': {
      const frameMat = makeStd('#3b322c', 0.72, 0.2);
      const left = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.9, 0.34), frameMat), obj.id);
      left.position.set(-0.88, 1.45, 0);
      group.add(left);

      const right = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.9, 0.34), frameMat), obj.id);
      right.position.set(0.88, 1.45, 0);
      group.add(right);

      const lintel = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.3, 0.42), frameMat), obj.id);
      lintel.position.set(0, 2.98, 0);
      group.add(lintel);

      const panel = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(1.52, 2.75, 0.14), mainMat), obj.id);
      panel.position.set(0, 1.38, 0);
      group.add(panel);

      const knobMat = makeGlow(emColor, '#d4f6ff');
      const knob = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), knobMat), obj.id, false, false);
      knob.position.set(0.55, 1.25, 0.12);
      group.add(knob);
      break;
    }

    case 'portal': {
      const base = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.72, 0.28, 16), makeStd('#2f3242', 0.55, 0.4)), obj.id);
      base.position.y = 0.14;
      group.add(base);

      const ring = tagMesh(new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.18, 12, 32), mainMat), obj.id);
      ring.position.y = 1.75;
      group.add(ring);
      animatedParts.push(ring);

      const swirlMat = makeGlow(emColor, '#77ddff');
      swirlMat.transparent = true;
      swirlMat.opacity = 0.72;
      swirlMat.side = THREE.DoubleSide;
      const disc = tagMesh(new THREE.Mesh(new THREE.CircleGeometry(1.26, 28), swirlMat), obj.id, false, false);
      disc.position.y = 1.75;
      group.add(disc);
      animatedParts.push(disc);

      pointLight = new THREE.PointLight(new THREE.Color(emColor), emOn ? 3.2 : 0, 14, 1.4);
      pointLight.position.set(0, 1.85, 0.4);
      group.add(pointLight);
      break;
    }

    case 'arch': {
      for (const sx of [-1.6, 1.6]) {
        const col = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.2, 0.55), mainMat), obj.id);
        col.position.set(sx, 1.6, 0);
        group.add(col);
      }
      const arc = tagMesh(new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.3, 10, 22, Math.PI), mainMat), obj.id);
      arc.position.set(0, 3.1, 0);
      group.add(arc);
      break;
    }

    case 'pillar': {
      const base = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.3, 0.95), mainMat), obj.id);
      base.position.y = 0.15;
      group.add(base);

      const shaft = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 3.4, 12), mainMat), obj.id);
      shaft.position.y = 2.0;
      group.add(shaft);

      const cap = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.28, 0.95), mainMat), obj.id);
      cap.position.y = 3.84;
      group.add(cap);
      break;
    }

    case 'fountain': {
      const basin = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.65, 0.58, 16), mainMat), obj.id);
      basin.position.y = 0.29;
      group.add(basin);

      const waterMat = makeGlow(emColor, '#5ac4f2');
      waterMat.transparent = true;
      waterMat.opacity = 0.85;
      const water = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.65, 0.12, 16), waterMat), obj.id, false, true);
      water.position.y = 0.56;
      group.add(water);

      const spire = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 1.6, 10), mainMat), obj.id);
      spire.position.y = 1.1;
      group.add(spire);

      const bowl = tagMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.24, 0.28, 12), mainMat), obj.id);
      bowl.position.y = 1.82;
      group.add(bowl);

      const jet = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), waterMat), obj.id, false, false);
      jet.position.y = 2.18;
      group.add(jet);
      animatedParts.push(jet);
      break;
    }

    case 'screen': {
      const stand = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.3, 0.36), mainMat), obj.id);
      stand.position.y = 0.65;
      group.add(stand);

      const frame = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.25, 0.2), mainMat), obj.id);
      frame.position.y = 2.25;
      group.add(frame);

      const panelMat = makeGlow(emColor, '#173852');
      const panel = tagMesh(new THREE.Mesh(new THREE.PlaneGeometry(3.46, 1.92), panelMat), obj.id, false, false);
      panel.position.set(0, 2.25, 0.11);
      group.add(panel);
      break;
    }

    case 'sphere': {
      const orbMat = obj.emissive && emOn ? makeGlow(emColor, obj.color) : mainMat;
      const orb = tagMesh(new THREE.Mesh(new THREE.SphereGeometry(0.85, 22, 16), orbMat), obj.id);
      orb.position.y = 0.85;
      group.add(orb);
      if (obj.emissive && emOn) {
        pointLight = new THREE.PointLight(new THREE.Color(emColor), 2.0, 9, 1.6);
        pointLight.position.y = 0.85;
        group.add(pointLight);
      }
      break;
    }

    case 'cube':
    default: {
      const box = tagMesh(new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), mainMat), obj.id);
      box.position.y = 0.7;
      group.add(box);
      break;
    }
  }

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
    const intensity = on ? (patch.emissiveIntensity ?? 1.6) : 0;
    for (const m of handle.emissiveMaterials) m.emissiveIntensity = intensity;
    if (handle.pointLight) {
      handle.pointLight.intensity = on ? Math.max(0.5, intensity * 2.1) : 0;
    }
  }
  if (typeof patch.visible === 'boolean') {
    handle.group.visible = patch.visible;
  }
}
