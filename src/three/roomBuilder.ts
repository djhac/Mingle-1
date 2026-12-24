import * as THREE from 'three';
import type { LightingMood, RoomProp, RoomTheme } from '../types.ts';
import {
  createArcadeFloorTexture,
  createArcadeScreenTexture,
  createRugTexture,
  createSandTexture,
  createSignTexture,
  createWoodPlankTexture,
} from './textures.ts';
import { createOceanMesh, createSkyDome } from './oceanShader.ts';
import {
  buildCityEnvironment,
  type CityCollider,
  type CityFountainDrop,
} from './cityBuilder.ts';
import {
  buildMountainOverlook,
  type MountainBuildResult,
} from './mountainBuilder.ts';
import { addGroundedRooftopCity } from './rooftopBuilder.ts';
import { buildMingleWorld } from './worldBuilder.ts';
import type { CinemaState } from '../types.ts';

export interface MoodPalette {
  sky: string;
  fog: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
  exposure: number;
}

export function getMoodPalette(theme: RoomTheme, mood: LightingMood): MoodPalette {
  if (mood === 'day') {
    return {
      sky: theme === 'arcade' ? '#303b54' : '#8fb7de',
      fog: theme === 'arcade' ? '#303b54' : '#b7d0e8',
      fogDensity: 0.009,
      sunColor: '#fff4dc',
      sunIntensity: 1.65,
      hemiSky: '#c7e2ff',
      hemiGround: '#635345',
      hemiIntensity: 0.72,
      rimColor: '#98c4ff',
      rimIntensity: 0.45,
      exposure: 0.92,
    };
  }
  if (mood === 'sunset') {
    return {
      sky: '#c97b58',
      fog: '#9e6253',
      fogDensity: 0.012,
      sunColor: '#ffc07a',
      sunIntensity: 1.55,
      hemiSky: '#e89d78',
      hemiGround: '#33282e',
      hemiIntensity: 0.62,
      rimColor: '#7a8fff',
      rimIntensity: 0.55,
      exposure: 0.9,
    };
  }
  if (mood === 'night') {
    return {
      sky: theme === 'arcade' ? '#131625' : '#0f1524',
      fog: theme === 'arcade' ? '#131625' : '#0f1524',
      fogDensity: 0.014,
      sunColor: '#8ba8f5',
      sunIntensity: 0.62,
      hemiSky: '#2f4075',
      hemiGround: '#191418',
      hemiIntensity: 0.45,
      rimColor: '#d9a742',
      rimIntensity: 0.42,
      exposure: 0.82,
    };
  }
  return {
    sky: '#232a42',
    fog: '#232a42',
    fogDensity: 0.011,
    sunColor: '#ffd49e',
    sunIntensity: 1.15,
    hemiSky: '#5c76b0',
    hemiGround: '#30251f',
    hemiIntensity: 0.58,
    rimColor: '#699bf7',
    rimIntensity: 0.52,
    exposure: 0.88,
  };
}

function createGrassTexture(repeat = 10, maxAniso = 4): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#335d3b';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(105, 165, 95, 0.22)' : 'rgba(22, 48, 28, 0.22)';
    const x = (i * 83) % 512;
    const y = (i * 157) % 512;
    ctx.fillRect(x, y, 4 + (i % 6), 12 + (i % 8));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = maxAniso;
  return tex;
}

function createChessBoardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const s = 32;
  for (let r = 0; r < 8; r++) {
    for (let col = 0; col < 8; col++) {
      ctx.fillStyle = (r + col) % 2 === 0 ? '#e6d8bd' : '#5e4028';
      ctx.fillRect(col * s, r * s, s, s);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createAcousticGuitarGroup(woodHex = '#a66b38'): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: woodHex, roughness: 0.42, metalness: 0.08 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#5c361a', roughness: 0.55 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1b1d22', roughness: 0.35 });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#d9dfe8', roughness: 0.25, metalness: 0.85 });

  // Figure-8 acoustic body (two overlapping flattened cylinders)
  const lowerBout = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.11, 22), bodyMat);
  lowerBout.rotation.x = Math.PI / 2;
  lowerBout.position.y = -0.12;
  lowerBout.castShadow = true;

  const upperBout = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.11, 20), bodyMat);
  upperBout.rotation.x = Math.PI / 2;
  upperBout.position.y = 0.14;
  upperBout.castShadow = true;

  const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.12, 18), darkMat);
  hole.rotation.x = Math.PI / 2;
  hole.position.y = 0.08;

  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.62, 0.045), rimMat);
  neck.position.y = 0.56;

  const headstock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.18, 0.04), rimMat);
  headstock.position.y = 0.94;

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.03), darkMat);
  bridge.position.set(0, -0.14, 0.06);

  // Subtle steel strings
  for (let i = -2; i <= 2; i++) {
    const str = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.98, 0.004), metalMat);
    str.position.set(i * 0.011, 0.34, 0.065);
    g.add(str);
  }

  g.add(lowerBout, upperBout, hole, neck, headstock, bridge);
  return g;
}

export function buildRoomEnvironment(
  theme: RoomTheme,
  maxAniso: number,
  mood: LightingMood = 'sunset'
): {
  group: THREE.Group;
  animatedWater?: THREE.Mesh;
  oceanMaterials?: THREE.ShaderMaterial[];
  skyMaterial?: THREE.ShaderMaterial;
  mistMaterials?: THREE.ShaderMaterial[];
  emissiveTargets?: MountainBuildResult['emissiveTargets'];
  starsMaterial?: THREE.PointsMaterial;
  smokePuffs?: MountainBuildResult['smokePuffs'];
  steamPuffs?: MountainBuildResult['steamPuffs'];
  mountainFlame?: THREE.Mesh;
  cityColliders?: CityCollider[];
  fountainDrops?: CityFountainDrop[];
  cinemaDoorMesh?: THREE.Object3D;
  cinemaScreenMesh?: THREE.Mesh;
  cinemaPortalPos?: THREE.Vector3;
  groundHeightAt?: (x: number, z: number) => number;
  flickerLights: THREE.PointLight[];
  onTick?: (t: number) => void;
  updateWorldMood?: (mood: LightingMood) => void;
  updateCinemaBanner?: (state: CinemaState | null) => void;
} {
  if (theme === 'world') {
    const world = buildMingleWorld(mood, maxAniso);
    return {
      group: world.group,
      oceanMaterials: world.oceanMaterials,
      skyMaterial: world.skyMaterial,
      starsMaterial: world.starsMaterial,
      cityColliders: world.cityColliders,
      fountainDrops: world.fountainDrops,
      cinemaDoorMesh: world.cinemaDoorMesh,
      cinemaScreenMesh: world.cinemaScreenMesh,
      groundHeightAt: world.groundHeightAt,
      flickerLights: world.flickerLights,
      onTick: world.onTick,
      updateWorldMood: world.updateMood,
      updateCinemaBanner: world.updateCinemaBanner,
    };
  }
  if (theme === 'mountain') {
    const mt = buildMountainOverlook(mood, maxAniso);
    return {
      group: mt.group,
      oceanMaterials: mt.oceanMaterials,
      skyMaterial: mt.skyMaterial,
      mistMaterials: mt.mistMaterials,
      emissiveTargets: mt.emissiveTargets,
      starsMaterial: mt.starsMaterial,
      smokePuffs: mt.smokePuffs,
      steamPuffs: mt.steamPuffs,
      mountainFlame: mt.flameMesh,
      cityColliders: mt.cityColliders,
      groundHeightAt: mt.groundHeightAt,
      flickerLights: mt.flickerLights,
    };
  }
  if (theme === 'city') {
    const city = buildCityEnvironment(mood, maxAniso);
    return {
      group: city.group,
      oceanMaterials: city.oceanMaterials,
      skyMaterial: city.skyMaterial,
      cityColliders: city.cityColliders,
      fountainDrops: city.fountainDrops,
      cinemaDoorMesh: city.cinemaDoorMesh,
      cinemaPortalPos: city.cinemaPortalPos,
      groundHeightAt: city.groundHeightAt,
      flickerLights: city.flickerLights.map((f) => f.light),
    };
  }

  const group = new THREE.Group();
  const flickerLights: THREE.PointLight[] = [];
  const oceanMaterials: THREE.ShaderMaterial[] = [];
  let skyMaterial: THREE.ShaderMaterial | undefined;
  let animatedWater: THREE.Mesh | undefined;
  let onTick: ((t: number) => void) | undefined;

  if (theme === 'park') {
    const grassTex = createGrassTexture(26, maxAniso);
    const lawn = new THREE.Mesh(
      new THREE.CylinderGeometry(86, 92, 0.9, 64),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.94, metalness: 0 })
    );
    lawn.position.y = -0.45;
    lawn.receiveShadow = true;
    group.add(lawn);

    // Grand central stone plaza & long crossing avenues
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#838994', roughness: 0.88 });
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 9.1, 0.08, 40), stoneMat);
    plaza.position.set(0, 0.01, 0);
    plaza.receiveShadow = true;
    const pathNS = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.06, 84), stoneMat);
    pathNS.position.set(0, 0.01, 0);
    pathNS.receiveShadow = true;
    const pathEW = new THREE.Mesh(new THREE.BoxGeometry(84, 0.06, 3.8), stoneMat);
    pathEW.position.set(0, 0.01, 0);
    pathEW.receiveShadow = true;
    // Diagonal walking path to campfire clearing
    const pathSW = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.06, 30), stoneMat);
    pathSW.position.set(-10.5, 0.01, 7.5);
    pathSW.rotation.y = Math.atan2(-20, 14);
    pathSW.receiveShadow = true;
    // Diagonal path to game lawn
    const pathSE = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.06, 28), stoneMat);
    pathSE.position.set(10.5, 0.01, 6.5);
    pathSE.rotation.y = Math.atan2(20, 12);
    pathSE.receiveShadow = true;
    group.add(plaza, pathNS, pathEW, pathSW, pathSE);

    // Tranquil shimmering park pond + timber footbridge (East-North meadow)
    const pondBank = new THREE.Mesh(
      new THREE.CylinderGeometry(10.6, 11.2, 0.14, 32),
      new THREE.MeshStandardMaterial({ color: '#6b6757', roughness: 0.94 })
    );
    pondBank.position.set(22, -0.02, -16);
    const pond = createOceanMesh({
      width: 21,
      depth: 21,
      segmentsX: 36,
      segmentsZ: 36,
      mood,
      shoreMode: 2,
      shoreRadius: 9.8,
      pondCenter: new THREE.Vector2(22, -16),
      waveAmp: 0.14,
      opacity: 0.9,
    });
    pond.mesh.position.set(22, 0.08, -16);
    oceanMaterials.push(pond.material);
    const bridgeWood = new THREE.MeshStandardMaterial({ color: '#7a5233', roughness: 0.78 });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.2, 21.5), bridgeWood);
    bridge.position.set(22, 0.28, -16);
    bridge.rotation.y = 0.35;
    bridge.receiveShadow = true;
    group.add(pondBank, pond.mesh, bridge);

    // Cozy campfire stone circle pad
    const firePad = new THREE.Mesh(
      new THREE.CylinderGeometry(6.2, 6.5, 0.06, 28),
      new THREE.MeshStandardMaterial({ color: '#6b5a47', roughness: 0.92 })
    );
    firePad.position.set(-20, 0.01, 14);
    firePad.receiveShadow = true;
    group.add(firePad);

    // Decorative timber border posts around the huge 47m park edge
    const fenceMat = new THREE.MeshStandardMaterial({ color: '#5c402b', roughness: 0.85 });
    for (let i = 0; i < 48; i++) {
      const ang = (i / 48) * Math.PI * 2;
      const r = 47.5;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 1.5, 8), fenceMat);
      post.position.set(Math.cos(ang) * r, 0.75, Math.sin(ang) * r);
      group.add(post);
    }

    // Ring of tall distant pine trees & rolling hills for lush horizon depth
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#4d3623', roughness: 0.92 });
    const pineMat = new THREE.MeshStandardMaterial({ color: '#244a35', roughness: 0.88 });
    for (let i = 0; i < 36; i++) {
      const ang = (i / 36) * Math.PI * 2;
      const r = 54 + (i % 3) * 6;
      const pine = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, 3.8, 7), trunkMat);
      trunk.position.y = 1.9;
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(2.6, 5.2, 7), pineMat);
      c1.position.y = 4.6;
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(1.8, 3.8, 7), pineMat);
      c2.position.y = 7.0;
      pine.add(trunk, c1, c2);
      pine.position.set(Math.cos(ang) * r, -0.2, Math.sin(ang) * r);
      group.add(pine);
    }

    const hillMat = new THREE.MeshStandardMaterial({ color: '#264234', roughness: 0.96 });
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const dist = 94 + (i % 3) * 14;
      const hill = new THREE.Mesh(new THREE.SphereGeometry(24 + (i % 3) * 8, 16, 12), hillMat);
      hill.scale.set(1.5, 0.48 + (i % 2) * 0.22, 1.3);
      hill.position.set(Math.cos(ang) * dist, -2, Math.sin(ang) * dist);
      group.add(hill);
    }

    // Warm lanterns lighting each zone of the park
    const fLight = new THREE.PointLight('#ff9a47', 28, 28, 1.4);
    fLight.position.set(-20, 1.8, 14);
    const centerLight = new THREE.PointLight('#ffe0a3', 24, 34, 1.3);
    centerLight.position.set(0, 5.5, 0);
    const gazeboLight = new THREE.PointLight('#ffdca8', 22, 24, 1.4);
    gazeboLight.position.set(0, 4.2, -24);
    group.add(fLight, centerLight, gazeboLight);
    flickerLights.push(fLight);
  } else if (theme === 'wedding') {
    // Lush serene twilight wedding garden & marble chapel aisle
    const grassTex = createGrassTexture(14, maxAniso);
    const lawn = new THREE.Mesh(
      new THREE.CylinderGeometry(42, 46, 0.8, 56),
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92, metalness: 0 })
    );
    lawn.position.y = -0.4;
    lawn.receiveShadow = true;
    group.add(lawn);

    // Cream stone ceremony terrace floor
    const terraceMat = new THREE.MeshStandardMaterial({ color: '#ddd5c9', roughness: 0.65 });
    const terrace = new THREE.Mesh(new THREE.BoxGeometry(26, 0.14, 28), terraceMat);
    terrace.position.set(0, -0.02, -1);
    terrace.receiveShadow = true;
    group.add(terrace);

    // Raised altar dais under the floral arch & officiant podium
    const dais = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 0.3, 5.2),
      new THREE.MeshStandardMaterial({ color: '#f0ebe3', roughness: 0.55 })
    );
    dais.position.set(0, 0.12, -8.8);
    dais.receiveShadow = true;
    group.add(dais);

    // Velvet cream & gold runner carpet down the aisle
    const aisle = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, 0.05, 19.6),
      new THREE.MeshStandardMaterial({ color: '#f7ecec', roughness: 0.9 })
    );
    aisle.position.set(0, 0.075, 2.2);
    aisle.receiveShadow = true;
    const goldEdgeMat = new THREE.MeshStandardMaterial({ color: '#e8b84b', roughness: 0.35, metalness: 0.65 });
    for (const sx of [-1.58, 1.58]) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.055, 19.6), goldEdgeMat);
      trim.position.set(sx, 0.078, 2.2);
      group.add(trim);
    }
    group.add(aisle);

    // Scattered rose petals along aisle edges
    const petalColors = ['#f5a3be', '#ffd1e0', '#fff0f5'];
    for (let i = 0; i < 36; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const petal = new THREE.Mesh(
        new THREE.CircleGeometry(0.09 + (i % 3) * 0.03, 6),
        new THREE.MeshBasicMaterial({ color: petalColors[i % petalColors.length], side: THREE.DoubleSide })
      );
      petal.rotation.x = -Math.PI / 2;
      petal.position.set(
        side * (1.2 + ((i * 37) % 100) / 140),
        0.11,
        -6.5 + (i / 36) * 18.5
      );
      group.add(petal);
    }

    // Fairy light canopy overhead draped across wooden corner posts
    const postMat = new THREE.MeshStandardMaterial({ color: '#ebe4d8', roughness: 0.6 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffeab8' });
    const posts: [number, number][] = [
      [-9.5, -11.5],
      [9.5, -11.5],
      [-9.5, 9.5],
      [9.5, 9.5],
    ];
    for (const [px, pz] of posts) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 5.4, 12), postMat);
      post.position.set(px, 2.7, pz);
      group.add(post);
    }
    const wireMat = new THREE.LineBasicMaterial({ color: '#7a7066' });
    const spans: [THREE.Vector3, THREE.Vector3][] = [
      [new THREE.Vector3(-9.5, 5.2, -11.5), new THREE.Vector3(9.5, 5.2, -11.5)],
      [new THREE.Vector3(-9.5, 5.2, -4.5), new THREE.Vector3(9.5, 5.2, -4.5)],
      [new THREE.Vector3(-9.5, 5.2, 2.5), new THREE.Vector3(9.5, 5.2, 2.5)],
      [new THREE.Vector3(-9.5, 5.2, 9.5), new THREE.Vector3(9.5, 5.2, 9.5)],
    ];
    for (const [a, b] of spans) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 14; i++) {
        const u = i / 14;
        const p = new THREE.Vector3().lerpVectors(a, b, u);
        p.y -= Math.sin(u * Math.PI) * 0.7;
        pts.push(p);
        if (i > 0 && i < 14) {
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), bulbMat);
          bulb.position.set(p.x, p.y - 0.1, p.z);
          group.add(bulb);
        }
      }
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
    }

    // Romantic distant garden hills
    const hillMat = new THREE.MeshStandardMaterial({ color: '#2b473d', roughness: 0.96 });
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const dist = 50 + (i % 3) * 8;
      const hill = new THREE.Mesh(new THREE.SphereGeometry(16 + (i % 3) * 4, 16, 12), hillMat);
      hill.scale.set(1.4, 0.44, 1.2);
      hill.position.set(Math.cos(ang) * dist, -1.6, Math.sin(ang) * dist);
      group.add(hill);
    }

    // Soft rose-gold altar lighting
    const altarLight = new THREE.PointLight('#ffe4c4', 28, 28, 1.3);
    altarLight.position.set(0, 4.4, -8.2);
    const aisleLight = new THREE.PointLight('#ffd6e4', 18, 24, 1.4);
    aisleLight.position.set(0, 4.0, 2.8);
    group.add(altarLight, aisleLight);
  } else if (theme === 'salon') {
    const floorTex = createWoodPlankTexture('#5c412d', '#2e1d12', 8, maxAniso);
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(38, 0.4, 38),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.52, metalness: 0.08 })
    );
    floor.position.y = -0.2;
    floor.receiveShadow = true;
    group.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({ color: '#242936', roughness: 0.72 });
    const wainscot = new THREE.MeshStandardMaterial({ color: '#453022', roughness: 0.65 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#e8b84b', roughness: 0.35, metalness: 0.7 });

    const walls = [
      { x: 0, z: -18.8, w: 38, d: 0.4 },
      { x: -18.8, z: 0, w: 0.4, d: 38 },
      { x: 18.8, z: 0, w: 0.4, d: 38 },
      { x: 0, z: 18.8, w: 38, d: 0.4 },
    ];
    for (const w of walls) {
      const top = new THREE.Mesh(new THREE.BoxGeometry(w.w, 6.2, w.d), wallMat);
      top.position.set(w.x, 3.1, w.z);
      const lower = new THREE.Mesh(new THREE.BoxGeometry(w.w + 0.06, 1.7, w.d + 0.06), wainscot);
      lower.position.set(w.x, 0.85, w.z);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w.w + 0.1, 0.12, w.d + 0.1), trimMat);
      rail.position.set(w.x, 1.72, w.z);
      group.add(top, lower, rail);
    }

    const warm1 = new THREE.PointLight('#ffd699', 24, 24, 1.3);
    warm1.position.set(-6.2, 4.5, -1.6);
    const warm2 = new THREE.PointLight('#ffd699', 24, 24, 1.3);
    warm2.position.set(6.2, 4.5, -1.6);
    const warm3 = new THREE.PointLight('#ffdfaa', 20, 26, 1.4);
    warm3.position.set(0, 5.2, 6);
    group.add(warm1, warm2, warm3);
  } else if (theme === 'rooftop') {
    const floorTex = createWoodPlankTexture('#6e4e37', '#3f2818', 7, maxAniso);
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(34, 0.5, 34),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.78, metalness: 0.05 })
    );
    deck.position.y = -0.25;
    deck.receiveShadow = true;
    group.add(deck);

    const railMat = new THREE.MeshStandardMaterial({ color: '#2b303a', roughness: 0.35, metalness: 0.75 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#a8c8f0',
      roughness: 0.1,
      metalness: 0.1,
      transparent: true,
      opacity: 0.2,
    });
    const sides = [
      { x: 0, z: -16.8, w: 33.6, d: 0.14 },
      { x: 0, z: 16.8, w: 33.6, d: 0.14 },
      { x: -16.8, z: 0, w: 0.14, d: 33.6 },
      { x: 16.8, z: 0, w: 0.14, d: 33.6 },
    ];
    for (const s of sides) {
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(s.w, 0.08, s.d), railMat);
      topRail.position.set(s.x, 1.2, s.z);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(s.w, 1.1, Math.min(s.d, 0.08)), glassMat);
      panel.position.set(s.x, 0.58, s.z);
      group.add(topRail, panel);
    }

    const bulbMat = new THREE.MeshBasicMaterial({ color: '#ffe3a3' });
    const postPositions = [
      [-15.5, -15.5],
      [15.5, -15.5],
      [-15.5, 15.5],
      [15.5, 15.5],
    ];
    for (const [px, pz] of postPositions) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.8, 10), railMat);
      post.position.set(px, 2.4, pz);
      group.add(post);
    }
    const wireMat = new THREE.LineBasicMaterial({ color: '#39404d' });
    const spans: [THREE.Vector3, THREE.Vector3][] = [
      [new THREE.Vector3(-15.5, 4.6, -15.5), new THREE.Vector3(15.5, 4.6, -15.5)],
      [new THREE.Vector3(-15.5, 4.6, 15.5), new THREE.Vector3(15.5, 4.6, 15.5)],
      [new THREE.Vector3(-15.5, 4.6, -15.5), new THREE.Vector3(15.5, 4.6, 15.5)],
      [new THREE.Vector3(15.5, 4.6, -15.5), new THREE.Vector3(-15.5, 4.6, 15.5)],
    ];
    for (const [a, b] of spans) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 18; i++) {
        const u = i / 18;
        const p = new THREE.Vector3().lerpVectors(a, b, u);
        p.y -= Math.sin(u * Math.PI) * 1.1;
        pts.push(p);
        if (i > 0 && i < 18 && i % 2 === 0) {
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), bulbMat);
          bulb.position.set(p.x, p.y - 0.12, p.z);
          group.add(bulb);
        }
      }
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
    }

    const warmLight = new THREE.PointLight('#ffcb7d', 24, 30, 1.4);
    warmLight.position.set(0, 4.4, 0);
    const fireGlow = new THREE.PointLight('#ff9a47', 18, 16, 1.5);
    fireGlow.position.set(8.5, 1.4, -1.5);
    group.add(warmLight, fireGlow);
    flickerLights.push(fireGlow);

    onTick = addGroundedRooftopCity(group, maxAniso);
  } else if (theme === 'arcade') {
    const floorTex = createArcadeFloorTexture(9, maxAniso);
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(34, 0.4, 34),
      new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.36, metalness: 0.25 })
    );
    floor.position.y = -0.2;
    floor.receiveShadow = true;
    group.add(floor);

    const wallMat = new THREE.MeshStandardMaterial({ color: '#1c2132', roughness: 0.72, metalness: 0.15 });
    const trimMat = new THREE.MeshStandardMaterial({
      color: '#5b7cfa',
      emissive: '#3e5ed6',
      emissiveIntensity: 0.65,
      roughness: 0.3,
    });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(34, 6.2, 0.4), wallMat);
    backWall.position.set(0, 3.1, -16.8);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.2, 34), wallMat);
    leftWall.position.set(-16.8, 3.1, 0);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.2, 34), wallMat);
    rightWall.position.set(16.8, 3.1, 0);
    group.add(backWall, leftWall, rightWall);

    const stripBack = new THREE.Mesh(new THREE.BoxGeometry(33.4, 0.14, 0.14), trimMat);
    stripBack.position.set(0, 5.8, -16.55);
    group.add(stripBack);

    const p1 = new THREE.PointLight('#6ea8fe', 22, 26, 1.4);
    p1.position.set(-6, 4.2, -4);
    const p2 = new THREE.PointLight('#e07ca0', 20, 26, 1.4);
    p2.position.set(6, 4.2, 4);
    group.add(p1, p2);
  } else if (theme === 'beach') {
    const sandTex = createSandTexture(8, maxAniso);
    const island = new THREE.Mesh(
      new THREE.CylinderGeometry(20.5, 23, 0.75, 44),
      new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.92, metalness: 0.0 })
    );
    island.position.y = -0.37;
    island.receiveShadow = true;
    group.add(island);

    const woodTex = createWoodPlankTexture('#8c6b48', '#523c26', 3, maxAniso);
    const pier = new THREE.Mesh(
      new THREE.BoxGeometry(7, 0.18, 12),
      new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.78 })
    );
    pier.position.set(0, 0.06, 16.5);
    pier.receiveShadow = true;
    group.add(pier);

    const sky = createSkyDome(mood, 250);
    group.add(sky.mesh);
    skyMaterial = sky.material;

    const beachOcean = createOceanMesh({
      width: 240,
      depth: 240,
      segmentsX: 84,
      segmentsZ: 84,
      mood,
      shoreMode: 1,
      shoreRadius: 20.4,
      waveAmp: 0.78,
      opacity: 0.94,
    });
    beachOcean.mesh.position.y = -0.45;
    group.add(beachOcean.mesh);
    oceanMaterials.push(beachOcean.material);

    const hillMat = new THREE.MeshStandardMaterial({ color: '#2b3e4f', roughness: 0.95 });
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + 0.4;
      const hill = new THREE.Mesh(new THREE.ConeGeometry(10 + (i % 3) * 4, 8 + (i % 2) * 4, 7), hillMat);
      hill.position.set(Math.cos(ang) * 56, 2, Math.sin(ang) * 56);
      group.add(hill);
    }

    const fireGlow = new THREE.PointLight('#ff9640', 26, 24, 1.5);
    fireGlow.position.set(0, 1.6, -1.5);
    group.add(fireGlow);
    flickerLights.push(fireGlow);
  } else {
    const woodTex = createWoodPlankTexture('#66462e', '#382416', 8, maxAniso);
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(34, 0.4, 34),
      new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.72, metalness: 0.04 })
    );
    floor.position.y = -0.2;
    floor.receiveShadow = true;
    group.add(floor);

    const logMat = new THREE.MeshStandardMaterial({ color: '#543925', roughness: 0.85 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#5e646e', roughness: 0.92 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(34, 6.2, 0.4), logMat);
    backWall.position.set(0, 3.1, -16.8);
    group.add(backWall);

    const chimney = new THREE.Mesh(new THREE.BoxGeometry(4.6, 6.2, 1.4), stoneMat);
    chimney.position.set(0, 3.1, -15.8);
    group.add(chimney);

    const trunkMat = new THREE.MeshStandardMaterial({ color: '#4d3623', roughness: 0.92 });
    const pineMat = new THREE.MeshStandardMaterial({ color: '#274d3b', roughness: 0.86 });
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 1.45 - Math.PI * 0.22;
      const dist = 22 + (i % 3) * 5;
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 3.5, 7), trunkMat);
      trunk.position.y = 1.75;
      const cone1 = new THREE.Mesh(new THREE.ConeGeometry(2.4, 4.2, 7), pineMat);
      cone1.position.y = 4.1;
      const cone2 = new THREE.Mesh(new THREE.ConeGeometry(1.7, 3.4, 7), pineMat);
      cone2.position.y = 6.2;
      tree.add(trunk, cone1, cone2);
      tree.position.set(Math.cos(ang) * dist, -0.2, Math.sin(ang) * dist);
      group.add(tree);
    }

    const hearthGlow = new THREE.PointLight('#ff9c4f', 26, 24, 1.4);
    hearthGlow.position.set(0, 1.6, -5.2);
    group.add(hearthGlow);
    flickerLights.push(hearthGlow);
  }

  return { group, animatedWater, oceanMaterials, skyMaterial, flickerLights, onTick };
}

export function buildRoomProp(prop: RoomProp, maxAniso: number): {
  group: THREE.Group;
  flame?: THREE.Mesh;
} {
  const g = new THREE.Group();
  g.userData.propId = prop.id;
  g.position.set(prop.x, prop.y, prop.z);
  g.rotation.y = prop.rotation;
  g.scale.setScalar(prop.scale);

  const mainMat = new THREE.MeshStandardMaterial({ color: prop.color, roughness: 0.72, metalness: 0.06 });
  const darkWood = new THREE.MeshStandardMaterial({ color: '#3b2b20', roughness: 0.65, metalness: 0.08 });
  const metalMat = new THREE.MeshStandardMaterial({ color: '#2e3440', roughness: 0.3, metalness: 0.78 });
  let flame: THREE.Mesh | undefined;

  if (prop.type === 'sofa') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.38, 0.96), mainMat);
    base.position.y = 0.28;
    base.castShadow = true;
    base.receiveShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.65, 0.24), mainMat);
    back.position.set(0, 0.68, -0.36);
    back.castShadow = true;
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.56, 0.96), mainMat);
    armL.position.set(-1.12, 0.44, 0);
    const armR = armL.clone();
    armR.position.x = 1.12;
    const cushion = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.34, 0.16),
      new THREE.MeshStandardMaterial({ color: '#e8b84b', roughness: 0.85 })
    );
    cushion.position.set(-0.72, 0.62, -0.18);
    cushion.rotation.z = 0.22;
    g.add(base, back, armL, armR, cushion);
  } else if (prop.type === 'bench') {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 0.68), mainMat);
    seat.position.y = 0.44;
    seat.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.42, 0.1), mainMat);
    back.position.set(0, 0.78, -0.28);
    back.rotation.x = -0.12;
    for (const sx of [-0.95, 0.95]) {
      const legF = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.44, 0.1), metalMat);
      legF.position.set(sx, 0.22, 0.22);
      const legB = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.88, 0.1), metalMat);
      legB.position.set(sx, 0.44, -0.26);
      g.add(legF, legB);
    }
    g.add(seat, back);
  } else if (prop.type === 'table') {
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.95), mainMat);
    top.position.y = 0.46;
    top.castShadow = true;
    top.receiveShadow = true;
    g.add(top);
    for (const [lx, lz] of [[-0.65, -0.36], [0.65, -0.36], [-0.65, 0.36], [0.65, 0.36]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.44, 10), metalMat);
      leg.position.set(lx, 0.22, lz);
      g.add(leg);
    }
  } else if (prop.type === 'chair') {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.22, 0.82), mainMat);
    seat.position.y = 0.34;
    seat.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.58, 0.18), mainMat);
    back.position.set(0, 0.68, -0.33);
    back.castShadow = true;
    g.add(seat, back);
    for (const [lx, lz] of [[-0.32, -0.3], [0.32, -0.3], [-0.32, 0.3], [0.32, 0.3]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.26, 8), darkWood);
      leg.position.set(lx, 0.13, lz);
      g.add(leg);
    }
  } else if (prop.type === 'beanbag') {
    const bag = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 14), mainMat);
    bag.scale.set(1.12, 0.62, 1.05);
    bag.position.y = 0.32;
    bag.castShadow = true;
    g.add(bag);
  } else if (prop.type === 'lamp') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.08, 16), metalMat);
    base.position.y = 0.04;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 2.35, 10), metalMat);
    pole.position.y = 1.2;
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.38, 0.44, 18, 1, true),
      new THREE.MeshStandardMaterial({
        color: prop.color,
        emissive: prop.color,
        emissiveIntensity: 0.65,
        roughness: 0.5,
        side: THREE.DoubleSide,
      })
    );
    shade.position.y = 2.42;
    g.add(base, pole, shade);
  } else if (prop.type === 'plant') {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.46, 14), new THREE.MeshStandardMaterial({ color: '#a86448', roughness: 0.85 }));
    pot.position.y = 0.23;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.72, 8), darkWood);
    stem.position.y = 0.72;
    g.add(pot, stem);
    const leafMat = new THREE.MeshStandardMaterial({ color: prop.color, roughness: 0.72 });
    for (const [lx, ly, lz, r] of [[0, 1.18, 0, 0.42], [-0.28, 1.0, 0.16, 0.3], [0.28, 1.05, -0.14, 0.32]]) {
      const f = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), leafMat);
      f.position.set(lx, ly, lz);
      g.add(f);
    }
  } else if (prop.type === 'tree') {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 3.2, 8), darkWood);
    trunk.position.y = 1.6;
    trunk.castShadow = true;
    const canopyMat = new THREE.MeshStandardMaterial({ color: prop.color, roughness: 0.84 });
    const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.0, 1), canopyMat);
    c1.position.y = 3.8;
    c1.castShadow = true;
    const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4, 1), canopyMat);
    c2.position.set(0.9, 4.4, 0.5);
    const c3 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.3, 1), canopyMat);
    c3.position.set(-0.9, 4.1, -0.4);
    g.add(trunk, c1, c2, c3);
  } else if (prop.type === 'fountain') {
    const stone = new THREE.MeshStandardMaterial({ color: prop.color, roughness: 0.78 });
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: '#4ea8cc',
      roughness: 0.1,
      metalness: 0.1,
      transparent: true,
      opacity: 0.86,
      clearcoat: 1,
    });
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 0.56, 28), stone);
    basin.position.y = 0.28;
    const water = new THREE.Mesh(new THREE.CylinderGeometry(2.12, 2.12, 0.08, 28), waterMat);
    water.position.y = 0.56;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.58, 1.8, 16), stone);
    pillar.position.y = 0.9;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.46, 0.34, 20), stone);
    bowl.position.y = 1.75;
    const spout = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.1, 14), waterMat);
    spout.position.y = 2.4;
    g.add(basin, water, pillar, bowl, spout);
  } else if (prop.type === 'guitar') {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.08, 12), metalMat);
    stand.position.y = 0.04;
    const neckPost = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 8), metalMat);
    neckPost.position.set(0, 0.38, -0.14);
    const guitar = createAcousticGuitarGroup(prop.color);
    guitar.position.set(0, 0.48, 0.03);
    guitar.rotation.x = -0.18;
    g.add(stand, neckPost, guitar);
  } else if (prop.type === 'chess') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.14, 1.2), mainMat);
    base.position.y = 0.76;
    base.castShadow = true;
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.04, 0.96),
      new THREE.MeshStandardMaterial({ map: createChessBoardTexture(), roughness: 0.35 })
    );
    board.position.y = 0.85;
    for (const [lx, lz] of [[-0.68, -0.45], [0.68, -0.45], [-0.68, 0.45], [0.68, 0.45]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.72, 10), darkWood);
      leg.position.set(lx, 0.36, lz);
      g.add(leg);
    }
    // Decorative mini chess pieces on board
    const wMat = new THREE.MeshStandardMaterial({ color: '#f2ece1', roughness: 0.3 });
    const bMat = new THREE.MeshStandardMaterial({ color: '#2b2824', roughness: 0.35 });
    for (let i = -3; i <= 3; i += 2) {
      const wp = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.15, 8), wMat);
      wp.position.set(i * 0.11, 0.94, 0.32);
      const bp = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.15, 8), bMat);
      bp.position.set(i * 0.11, 0.94, -0.32);
      g.add(wp, bp);
    }
    g.add(base, board);
  } else if (prop.type === 'pingpong') {
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.1, 1.9),
      new THREE.MeshStandardMaterial({ color: prop.color, roughness: 0.42 })
    );
    top.position.y = 0.82;
    top.castShadow = true;
    top.receiveShadow = true;
    const lineMat = new THREE.MeshBasicMaterial({ color: '#eef1f6' });
    const midLine = new THREE.Mesh(new THREE.BoxGeometry(3.38, 0.01, 0.04), lineMat);
    midLine.position.y = 0.875;
    const net = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.22, 1.96),
      new THREE.MeshStandardMaterial({ color: '#eef1f6', roughness: 0.8, transparent: true, opacity: 0.82 })
    );
    net.position.y = 0.98;
    for (const [lx, lz] of [[-1.35, -0.72], [1.35, -0.72], [-1.35, 0.72], [1.35, 0.72]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.78, 0.09), metalMat);
      leg.position.set(lx, 0.39, lz);
      g.add(leg);
    }
    // Two resting paddles
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 14), new THREE.MeshStandardMaterial({ color: '#d95d47' }));
    p1.position.set(-1.1, 0.89, 0.3);
    const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 14), new THREE.MeshStandardMaterial({ color: '#2b313e' }));
    p2.position.set(1.1, 0.89, -0.3);
    g.add(top, midLine, net, p1, p2);
  } else if (prop.type === 'arcade') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.95, 0.78), mainMat);
    body.position.y = 0.975;
    body.castShadow = true;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.16, 0.38), metalMat);
    deck.position.set(0, 0.95, 0.45);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.66, 0.56),
      new THREE.MeshBasicMaterial({ map: createArcadeScreenTexture(prop.color) })
    );
    screen.position.set(0, 1.32, 0.398);
    screen.rotation.x = -0.14;
    const marquee = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.12), new THREE.MeshBasicMaterial({ color: '#e8b84b' }));
    marquee.position.set(0, 1.82, 0.36);
    g.add(body, deck, screen, marquee);
  } else if (prop.type === 'boombox') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 0.38), metalMat);
    box.position.y = 0.25;
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 8, 18, Math.PI), new THREE.MeshStandardMaterial({ color: '#e8b84b', roughness: 0.3, metalness: 0.7 }));
    handle.position.y = 0.5;
    g.add(box, handle);
    for (const sx of [-0.32, 0.32]) {
      const spk = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 18), new THREE.MeshStandardMaterial({ color: '#5b7cfa', roughness: 0.4 }));
      spk.rotation.x = Math.PI / 2;
      spk.position.set(sx, 0.25, 0.19);
      g.add(spk);
    }
  } else if (prop.type === 'campfire') {
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#6b7078', roughness: 0.9 });
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), stoneMat);
      st.position.set(Math.cos(ang) * 0.58, 0.12, Math.sin(ang) * 0.58);
      g.add(st);
    }
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.9, 8), darkWood);
      log.position.y = 0.12;
      log.rotation.z = Math.PI / 2;
      log.rotation.y = (i / 3) * Math.PI;
      g.add(log);
    }
    flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.74, 8), new THREE.MeshBasicMaterial({ color: '#ff9640' }));
    flame.position.y = 0.48;
    g.add(flame);
  } else if (prop.type === 'rug') {
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.03, 2.4),
      new THREE.MeshStandardMaterial({ map: createRugTexture(prop.color, maxAniso), roughness: 0.94 })
    );
    rug.position.y = 0.02;
    rug.receiveShadow = true;
    g.add(rug);
  } else if (prop.type === 'bookshelf') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.2, 0.48), mainMat);
    frame.position.y = 1.1;
    frame.castShadow = true;
    g.add(frame);
    const bookColors = ['#5b7cfa', '#e06c4d', '#e8b84b', '#34a88f', '#d45f82'];
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 5; col++) {
        const bk = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.36, 0.32),
          new THREE.MeshStandardMaterial({ color: bookColors[(row + col) % bookColors.length], roughness: 0.75 })
        );
        bk.position.set(-0.56 + col * 0.28, 0.46 + row * 0.62, 0.12);
        g.add(bk);
      }
    }
  } else if (prop.type === 'arch') {
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f2ece6', roughness: 0.6 });
    const leafMat = new THREE.MeshStandardMaterial({ color: '#457a55', roughness: 0.8 });
    const flowerMat = new THREE.MeshStandardMaterial({ color: prop.color, roughness: 0.65 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#f5d061', emissive: '#e8b84b', emissiveIntensity: 0.45, roughness: 0.25 });
    for (const sx of [-1.95, 1.95]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 3.1, 12), whiteMat);
      col.position.set(sx, 1.55, 0);
      col.castShadow = true;
      g.add(col);
    }
    const curve = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.13, 12, 32, Math.PI), whiteMat);
    curve.position.y = 3.0;
    g.add(curve);
    // Floral garland blooms & fairy lights around the arch
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * Math.PI;
      const fx = Math.cos(a) * 1.95;
      const fy = 3.0 + Math.sin(a) * 1.95;
      const foliage = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), leafMat);
      foliage.position.set(fx, fy, 0.08);
      g.add(foliage);
      if (i % 2 === 0) {
        const rose = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), flowerMat);
        rose.position.set(fx * 0.98, fy + 0.05, 0.2);
        g.add(rose);
      } else {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), goldMat);
        bulb.position.set(fx * 0.94, fy - 0.05, 0.22);
        g.add(bulb);
      }
    }
  } else if (prop.type === 'podium') {
    const goldMat = new THREE.MeshStandardMaterial({ color: '#e8b84b', roughness: 0.28, metalness: 0.78 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.72), mainMat);
    base.position.y = 0.06;
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.58, 1.15, 0.44), mainMat);
    stand.position.y = 0.65;
    stand.castShadow = true;
    const desk = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.1, 0.66), mainMat);
    desk.position.set(0, 1.24, 0.02);
    desk.rotation.x = 0.26;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.46), goldMat);
    trim.position.y = 1.08;
    const book = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.06, 0.3),
      new THREE.MeshStandardMaterial({ color: '#8f293c', roughness: 0.7 })
    );
    book.position.set(0, 1.32, 0.03);
    book.rotation.x = 0.26;
    g.add(base, stand, desk, trim, book);
  } else if (prop.type === 'lantern') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.14, 12), metalMat);
    base.position.y = 0.07;
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.48, 12),
      new THREE.MeshStandardMaterial({
        color: prop.color,
        emissive: prop.color,
        emissiveIntensity: 0.9,
        roughness: 0.2,
      })
    );
    glass.position.y = 0.38;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.18, 12), metalMat);
    cap.position.y = 0.71;
    g.add(base, glass, cap);
  } else if (prop.type === 'flowers') {
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.34, 0.92, 16),
      new THREE.MeshStandardMaterial({ color: '#ebe4d8', roughness: 0.65 })
    );
    ped.position.y = 0.46;
    const leafMat = new THREE.MeshStandardMaterial({ color: '#3e734e', roughness: 0.8 });
    const petalMat = new THREE.MeshStandardMaterial({ color: prop.color, roughness: 0.65 });
    const baseBush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 1), leafMat);
    baseBush.position.y = 1.08;
    g.add(ped, baseBush);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), petalMat);
      bloom.position.set(Math.cos(a) * 0.26, 1.24 + (i % 2) * 0.12, Math.sin(a) * 0.26);
      g.add(bloom);
    }
  } else if (prop.type === 'gazebo') {
    const whiteMat = new THREE.MeshStandardMaterial({ color: prop.color, roughness: 0.6 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#3d5247', roughness: 0.72 });
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.0, 0.24, 8), whiteMat);
    deck.position.y = 0.12;
    deck.receiveShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.3, 2.2, 8), roofMat);
    roof.position.y = 4.55;
    roof.castShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.12, 8, 8), whiteMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 3.5;
    g.add(deck, roof, ring);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 3.4, 8), whiteMat);
      col.position.set(Math.cos(a) * 3.35, 1.85, Math.sin(a) * 3.35);
      col.castShadow = true;
      g.add(col);
    }
  } else if (prop.type === 'sign') {
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 1.25, 0.14),
      new THREE.MeshStandardMaterial({ map: createSignTexture('MINGLE LOUNGE', prop.color, maxAniso), roughness: 0.35 })
    );
    board.position.y = 2.6;
    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.4, 8), metalMat);
    legL.position.set(-1.35, 1.2, 0);
    const legR = legL.clone();
    legR.position.x = 1.35;
    g.add(board, legL, legR);
  }

  return { group: g, flame };
}
