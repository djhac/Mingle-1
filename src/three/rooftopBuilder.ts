import * as THREE from 'three';

const STREET_Y = -22.0;

// Rounded-square perimeter path sampler so cars cruise smoothly around corners
// without ever clipping curbs, sidewalks, or surrounding buildings.
function sampleRoundedSquareLoop(
  uRaw: number,
  halfSize: number,
  cornerR: number,
  reverse: boolean
): { x: number; z: number; yaw: number } {
  const u = ((uRaw % 1) + 1) % 1;
  const s = reverse ? 1 - u : u;

  const straightLen = 2 * (halfSize - cornerR);
  const arcLen = 0.5 * Math.PI * cornerR;
  const segTotal = straightLen + arcLen;
  const perim = 4 * segTotal;
  const d = s * perim;

  const seg = Math.min(3, Math.floor(d / segTotal));
  const local = d - seg * segTotal;
  const inner = halfSize - cornerR;

  let x = 0;
  let z = 0;
  let dx = 0;
  let dz = 0;

  if (local <= straightLen) {
    const t = local - straightLen * 0.5;
    if (seg === 0) {
      // North side heading East (+X)
      x = t;
      z = -halfSize;
      dx = 1;
      dz = 0;
    } else if (seg === 1) {
      // East side heading South (+Z)
      x = halfSize;
      z = t;
      dx = 0;
      dz = 1;
    } else if (seg === 2) {
      // South side heading West (-X)
      x = -t;
      z = halfSize;
      dx = -1;
      dz = 0;
    } else {
      // West side heading North (-Z)
      x = -halfSize;
      z = -t;
      dx = 0;
      dz = -1;
    }
  } else {
    const a = ((local - straightLen) / arcLen) * (Math.PI * 0.5);
    if (seg === 0) {
      // NE corner turning East -> South
      const ang = -Math.PI * 0.5 + a;
      x = inner + Math.cos(ang) * cornerR;
      z = -inner + Math.sin(ang) * cornerR;
      dx = -Math.sin(ang);
      dz = Math.cos(ang);
    } else if (seg === 1) {
      // SE corner turning South -> West
      const ang = a;
      x = inner + Math.cos(ang) * cornerR;
      z = inner + Math.sin(ang) * cornerR;
      dx = -Math.sin(ang);
      dz = Math.cos(ang);
    } else if (seg === 2) {
      // SW corner turning West -> North
      const ang = Math.PI * 0.5 + a;
      x = -inner + Math.cos(ang) * cornerR;
      z = inner + Math.sin(ang) * cornerR;
      dx = -Math.sin(ang);
      dz = Math.cos(ang);
    } else {
      // NW corner turning North -> East
      const ang = Math.PI + a;
      x = -inner + Math.cos(ang) * cornerR;
      z = -inner + Math.sin(ang) * cornerR;
      dx = -Math.sin(ang);
      dz = Math.cos(ang);
    }
  }

  if (reverse) {
    dx = -dx;
    dz = -dz;
  }

  return { x, z, yaw: Math.atan2(dx, dz) };
}

function createFacadeTexture(
  baseHex: string,
  trimHex: string,
  cols: number,
  rows: number,
  litRatio: number,
  seed: number,
  maxAniso: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  const cw = 512 / cols;
  const rh = 512 / rows;

  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = trimHex;
    ctx.fillRect(0, r * rh, 512, 4);
    for (let col = 0; col < cols; col++) {
      const h = Math.sin(r * 17.3 + col * 31.7 + seed * 5.9) * 0.5 + 0.5;
      const lit = h < litRatio;
      const wx = col * cw + cw * 0.22;
      const wy = r * rh + rh * 0.24;
      const ww = cw * 0.56;
      const wh = rh * 0.54;

      // Subtle window recess frame
      ctx.fillStyle = '#0f131b';
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

      if (lit) {
        const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        g.addColorStop(0, '#ffe3a8');
        g.addColorStop(1, '#d8924c');
        ctx.fillStyle = g;
      } else {
        const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        g.addColorStop(0, '#2a364b');
        g.addColorStop(1, '#18202f');
        ctx.fillStyle = g;
      }
      ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = 'rgba(18,22,30,0.45)';
      ctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

function createSoftGlowDiscTexture(innerHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, innerHex);
  g.addColorStop(0.45, innerHex.replace('1)', '0.32)'));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function addGroundedRooftopCity(
  group: THREE.Group,
  maxAniso: number
): (t: number) => void {
  const dummy = new THREE.Object3D();

  // ── 1. Grounded Multi-Story Café Building directly underneath wooden deck ──
  const buildHeight = Math.abs(STREET_Y) - 0.5; // 21.5m (from y=-0.5 down to y=-22.0)
  const cafeFacadeTex = createFacadeTexture('#212735', '#2e3648', 7, 6, 0.42, 3, maxAniso);
  const cafeBuildingMat = new THREE.MeshStandardMaterial({
    map: cafeFacadeTex,
    roughness: 0.72,
    metalness: 0.16,
  });
  const cafeTower = new THREE.Mesh(
    new THREE.BoxGeometry(33.2, buildHeight, 33.2),
    cafeBuildingMat
  );
  cafeTower.name = 'Rooftop Café Building';
  cafeTower.userData.studioBuiltinId = 'env_rooftop_tower';
  cafeTower.position.set(0, -0.5 - buildHeight * 0.5, 0);
  group.add(cafeTower);

  // Architectural cornice collars & subtle corner pilasters for rich multi-story depth
  const trimMat = new THREE.MeshStandardMaterial({ color: '#333b4d', roughness: 0.58, metalness: 0.25 });
  const topCornice = new THREE.Mesh(new THREE.BoxGeometry(34.3, 0.48, 34.3), trimMat);
  topCornice.position.set(0, -0.62, 0);
  const midBelt = new THREE.Mesh(new THREE.BoxGeometry(33.9, 0.36, 33.9), trimMat);
  midBelt.position.set(0, -10.8, 0);
  const lobbyBase = new THREE.Mesh(
    new THREE.BoxGeometry(33.8, 3.8, 33.8),
    new THREE.MeshStandardMaterial({ color: '#1b202c', roughness: 0.75, metalness: 0.18 })
  );
  lobbyBase.position.set(0, STREET_Y + 1.9, 0);
  group.add(topCornice, midBelt, lobbyBase);

  for (const px of [-16.6, 16.6]) {
    for (const pz of [-16.6, 16.6]) {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.9, buildHeight, 0.9), trimMat);
      pilaster.position.set(px, -0.5 - buildHeight * 0.5, pz);
      group.add(pilaster);
    }
  }

  // Warm ground-floor lobby glow strip facing the street
  const lobbyGlowMat = new THREE.MeshBasicMaterial({ color: '#ffd996' });
  const lobbyAwning = new THREE.Mesh(new THREE.BoxGeometry(10.8, 2.2, 0.18), lobbyGlowMat);
  lobbyAwning.position.set(0, STREET_Y + 1.5, 16.95);
  group.add(lobbyAwning);

  // ── 2. Continuous Dark Ground Plane, Multi-Block Asphalt Road Grid & Curbs ─
  const baseGround = new THREE.Mesh(
    new THREE.PlaneGeometry(540, 540),
    new THREE.MeshStandardMaterial({ color: '#141822', roughness: 0.96, metalness: 0.0 })
  );
  baseGround.rotation.x = -Math.PI / 2;
  baseGround.position.y = STREET_Y - 0.1;
  group.add(baseGround);

  const asphaltMat = new THREE.MeshStandardMaterial({ color: '#242933', roughness: 0.9, metalness: 0.04 });
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: '#525a68', roughness: 0.86, metalness: 0.04 });

  // Asphalt grid corridors spanning the entire horizon (±210m):
  // Inner Ring road centerlines: ±25.7 (road spans ±20.4..±31.0, width 10.6m)
  // Outer Ring road centerlines: ±71.7 (road spans ±66.4..±77.0, width 10.6m)
  const addRoadStrip = (x: number, z: number, w: number, d: number) => {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(w, d), asphaltMat);
    r.rotation.x = -Math.PI / 2;
    r.position.set(x, STREET_Y + 0.005, z);
    group.add(r);
  };
  for (const c of [-71.7, -25.7, 25.7, 71.7]) {
    addRoadStrip(0, c, 420, 10.6); // East-West continuous avenue
    addRoadStrip(c, 0, 10.6, 420); // North-South continuous avenue
  }

  // Raised concrete inner sidewalk ring framing the café building (leaves ±20.4..±31.0 clear!)
  const innerSidewalk = new THREE.Mesh(new THREE.BoxGeometry(40.8, 0.24, 40.8), sidewalkMat);
  innerSidewalk.position.set(0, STREET_Y + 0.12, 0);
  group.add(innerSidewalk);

  // Raised concrete sidewalk blocks for EVERY cell outside the inner café block
  const blockRanges: [number, number][] = [
    [-195, -77.0],
    [-66.4, -31.0],
    [-20.4, 20.4],
    [31.0, 66.4],
    [77.0, 195],
  ];
  for (const [x0, x1] of blockRanges) {
    for (const [z0, z1] of blockRanges) {
      if (x0 === -20.4 && z0 === -20.4) continue; // Café block already placed
      const bw = x1 - x0;
      const bd = z1 - z0;
      const blk = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.22, bd), sidewalkMat);
      blk.position.set((x0 + x1) * 0.5, STREET_Y + 0.11, (z0 + z1) * 0.5);
      group.add(blk);
    }
  }

  // Dashed lane divider markings across BOTH inner (±25.7) and outer (±71.7) avenues via InstancedMesh
  const dashGeo = new THREE.PlaneGeometry(2.1, 0.24);
  dashGeo.rotateX(-Math.PI / 2);
  const dashMat = new THREE.MeshBasicMaterial({ color: '#e5be60' });
  const dashPositions: { x: number; z: number; rotY: number }[] = [];
  for (const roadC of [-71.7, -25.7, 25.7, 71.7]) {
    for (let p = -140; p <= 140; p += 5.4) {
      // Skip intersection boxes so dashes look crisp and realistic
      if (Math.abs(Math.abs(p) - 25.7) < 5.6 || Math.abs(Math.abs(p) - 71.7) < 5.6) continue;
      dashPositions.push({ x: p, z: roadC, rotY: 0 });
      dashPositions.push({ x: roadC, z: p, rotY: Math.PI / 2 });
    }
  }
  const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, dashPositions.length);
  dashPositions.forEach((d, idx) => {
    dummy.position.set(d.x, STREET_Y + 0.03, d.z);
    dummy.rotation.set(0, d.rotY, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    dashInst.setMatrixAt(idx, dummy.matrix);
  });
  dashInst.instanceMatrix.needsUpdate = true;
  group.add(dashInst);

  // White pedestrian crosswalk stripes at the 4 inner café block intersections
  const xwalkGeo = new THREE.PlaneGeometry(0.65, 3.2);
  xwalkGeo.rotateX(-Math.PI / 2);
  const xwalkMat = new THREE.MeshBasicMaterial({ color: '#c8d0dc' });
  const xwalks: { x: number; z: number; rotY: number }[] = [];
  for (const side of [-1, 1]) {
    for (let k = -2; k <= 2; k++) {
      const laneOff = 25.7 + k * 1.45;
      xwalks.push({ x: side * 16.0, z: side * laneOff, rotY: Math.PI / 2 });
      xwalks.push({ x: -side * 16.0, z: side * laneOff, rotY: Math.PI / 2 });
      xwalks.push({ x: side * laneOff, z: side * 16.0, rotY: 0 });
      xwalks.push({ x: side * laneOff, z: -side * 16.0, rotY: 0 });
    }
  }
  const xwalkInst = new THREE.InstancedMesh(xwalkGeo, xwalkMat, xwalks.length);
  xwalks.forEach((xw, idx) => {
    dummy.position.set(xw.x, STREET_Y + 0.032, xw.z);
    dummy.rotation.set(0, xw.rotY, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    xwalkInst.setMatrixAt(idx, dummy.matrix);
  });
  xwalkInst.instanceMatrix.needsUpdate = true;
  group.add(xwalkInst);

  // ── 3. Warm Sidewalk Streetlights across inner AND outer roads (InstancedMesh) ─
  const lampCoords: [number, number][] = [];
  for (let p = -18; p <= 18; p += 9) {
    lampCoords.push([p, -19.2], [p, 19.2]);
  }
  for (let p = -9; p <= 9; p += 9) {
    lampCoords.push([-19.2, p], [19.2, p]);
  }
  for (let p = -60; p <= 60; p += 15) {
    if (Math.abs(Math.abs(p) - 25.7) < 5.5) continue;
    lampCoords.push([p, -32.2], [p, 32.2], [-32.2, p], [32.2, p]);
    lampCoords.push([p, -65.2], [p, 65.2], [-65.2, p], [65.2, p]);
  }
  for (let p = -84; p <= 84; p += 28) {
    if (Math.abs(Math.abs(p) - 71.7) < 6) continue;
    lampCoords.push([p, -78.4], [p, 78.4], [-78.4, p], [78.4, p]);
  }

  const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 4.2, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: '#1b2028', roughness: 0.5, metalness: 0.72 });
  const globeGeo = new THREE.SphereGeometry(0.3, 7, 5);
  const globeMat = new THREE.MeshBasicMaterial({ color: '#ffd991' });
  const glowTex = createSoftGlowDiscTexture('rgba(255,204,112,1)');
  const glowDiscGeo = new THREE.PlaneGeometry(6.0, 6.0);
  glowDiscGeo.rotateX(-Math.PI / 2);
  const glowDiscMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampCoords.length);
  const globeInst = new THREE.InstancedMesh(globeGeo, globeMat, lampCoords.length);
  const poolInst = new THREE.InstancedMesh(glowDiscGeo, glowDiscMat, lampCoords.length);

  lampCoords.forEach(([lx, lz], idx) => {
    dummy.position.set(lx, STREET_Y + 2.25, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(lx, STREET_Y + 4.45, lz);
    dummy.updateMatrix();
    globeInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(lx, STREET_Y + 0.08, lz);
    dummy.updateMatrix();
    poolInst.setMatrixAt(idx, dummy.matrix);
  });
  poleInst.instanceMatrix.needsUpdate = true;
  globeInst.instanceMatrix.needsUpdate = true;
  poolInst.instanceMatrix.needsUpdate = true;
  group.add(poleInst, globeInst, poolInst);

  // ── 4. Continuous 360° Stylized Skyline Perimeter (InstancedMesh, zero gaps!) ─
  const skylineSharedTex = createFacadeTexture('#ffffff', '#c8d2e6', 5, 10, 0.38, 11, maxAniso);
  const skylineInstMat = new THREE.MeshStandardMaterial({
    map: skylineSharedTex,
    roughness: 0.68,
    metalness: 0.24,
  });
  const towerTintPalette = [
    new THREE.Color('#253046'),
    new THREE.Color('#2d374e'),
    new THREE.Color('#1f283b'),
    new THREE.Color('#343c52'),
    new THREE.Color('#283342'),
  ];

  // Deterministic placement strictly INSIDE sidewalk block interiors (ZERO road clipping!)
  const towerSpecs: { x: number; z: number; w: number; h: number; d: number; ci: number }[] = [];
  let seed = 9187;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (const [x0, x1] of blockRanges) {
    for (const [z0, z1] of blockRanges) {
      if (x0 === -20.4 && z0 === -20.4) continue; // Keep Rooftop Café center block untouched
      const pad = 4.2;
      const innerW = x1 - x0 - pad * 2;
      const innerD = z1 - z0 - pad * 2;
      const isFarBlock = Math.abs((x0 + x1) * 0.5) > 80 || Math.abs((z0 + z1) * 0.5) > 80;
      const cols = isFarBlock ? 3 : 2;
      const rows = isFarBlock ? 3 : 2;
      const cellW = innerW / cols;
      const cellD = innerD / rows;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cx = x0 + pad + (c + 0.5) * cellW;
          const cz = z0 + pad + (r + 0.5) * cellD;
          const w = Math.min(cellW - 2.6, 13 + rand() * 14);
          const d = Math.min(cellD - 2.6, 13 + rand() * 14);
          const distFromCenter = Math.hypot(cx, cz);
          const baseH = distFromCenter > 105 ? 36 : 24;
          const h = baseH + rand() * (distFromCenter > 105 ? 48 : 34);
          towerSpecs.push({ x: cx, z: cz, w, h, d, ci: Math.floor(rand() * towerTintPalette.length) });
        }
      }
    }
  }

  // Far horizon silhouette wall beyond ±165m so the edge of the map is NEVER visible
  const horizonCount = 36;
  for (let i = 0; i < horizonCount; i++) {
    const ang = (i / horizonCount) * Math.PI * 2;
    const rad = 188 + (i % 3) * 14;
    towerSpecs.push({
      x: Math.cos(ang) * rad,
      z: Math.sin(ang) * rad,
      w: 24 + (i % 4) * 6,
      h: 48 + (i % 5) * 14,
      d: 24 + ((i + 1) % 3) * 6,
      ci: i % towerTintPalette.length,
    });
  }

  const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const skylineInst = new THREE.InstancedMesh(unitBoxGeo, skylineInstMat, towerSpecs.length);
  const beaconPositions: THREE.Vector3[] = [];
  towerSpecs.forEach((tw, idx) => {
    dummy.position.set(tw.x, STREET_Y + tw.h * 0.5, tw.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(tw.w, tw.h, tw.d);
    dummy.updateMatrix();
    skylineInst.setMatrixAt(idx, dummy.matrix);
    skylineInst.setColorAt(idx, towerTintPalette[tw.ci]);
    if (tw.h >= 54) {
      beaconPositions.push(new THREE.Vector3(tw.x, STREET_Y + tw.h + 0.35, tw.z));
    }
  });
  skylineInst.instanceMatrix.needsUpdate = true;
  if (skylineInst.instanceColor) skylineInst.instanceColor.needsUpdate = true;
  group.add(skylineInst);

  // Warm rooftop beacon accents on taller perimeter towers (1 draw call)
  if (beaconPositions.length > 0) {
    const beaconGeo = new THREE.BoxGeometry(3.2, 0.45, 0.45);
    const beaconMat = new THREE.MeshBasicMaterial({ color: '#ffcb7d' });
    const beaconInst = new THREE.InstancedMesh(beaconGeo, beaconMat, beaconPositions.length);
    beaconPositions.forEach((bp, idx) => {
      dummy.position.copy(bp);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      beaconInst.setMatrixAt(idx, dummy.matrix);
    });
    beaconInst.instanceMatrix.needsUpdate = true;
    group.add(beaconInst);
  }

  // ── 5. Animated Moving Low-Poly Cars (Inner Ring + Outer Ring, Both Lanes!) ─
  const carPalette = [
    '#5c78a8', '#b84b49', '#e2d9c8', '#3c8576',
    '#d9a648', '#8c96a8', '#3d4c7a', '#c96f55',
  ];
  const carGeoBody = new THREE.BoxGeometry(1.75, 0.72, 3.6);
  const carGeoCabin = new THREE.BoxGeometry(1.48, 0.58, 1.9);
  const carCabinMat = new THREE.MeshStandardMaterial({ color: '#1b2230', roughness: 0.25, metalness: 0.6 });
  const headMat = new THREE.MeshBasicMaterial({ color: '#fff4cf' });
  const tailMat = new THREE.MeshBasicMaterial({ color: '#ff4242' });
  const beamTex = createSoftGlowDiscTexture('rgba(255,235,180,1)');
  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  interface MovingCar {
    root: THREE.Group;
    halfSize: number;
    cornerR: number;
    offset: number;
    speed: number;
    reverse: boolean;
  }

  const cars: MovingCar[] = [];
  const spawnLoopCars = (countPerLane: number, innerR: number, outerR: number, cornerIn: number, cornerOut: number, speedIn: number, speedOut: number, colorOffset: number) => {
    for (let i = 0; i < countPerLane * 2; i++) {
      const outerLane = i >= countPerLane;
      const laneIdx = i % countPerLane;
      const root = new THREE.Group();

      const bodyMat = new THREE.MeshStandardMaterial({
        color: carPalette[(i + colorOffset) % carPalette.length],
        roughness: 0.42,
        metalness: 0.35,
      });
      const body = new THREE.Mesh(carGeoBody, bodyMat);
      body.position.y = 0.52;
      const cabin = new THREE.Mesh(carGeoCabin, carCabinMat);
      cabin.position.set(0, 1.08, -0.18);
      root.add(body, cabin);

      for (const hx of [-0.55, 0.55]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), headMat);
        hl.position.set(hx, 0.55, 1.82);
        root.add(hl);
      }
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 5.2), beamMat);
      beam.rotation.x = -Math.PI / 2;
      beam.position.set(0, 0.06, 3.8);
      root.add(beam);

      for (const tx of [-0.55, 0.55]) {
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.08), tailMat);
        tl.position.set(tx, 0.55, -1.82);
        root.add(tl);
      }

      group.add(root);
      cars.push({
        root,
        halfSize: outerLane ? outerR : innerR,
        cornerR: outerLane ? cornerOut : cornerIn,
        offset: laneIdx / countPerLane + (outerLane ? 0.06 : 0),
        speed: outerLane ? speedOut : speedIn,
        reverse: outerLane,
      });
    }
  };

  // 16 cars on the Inner Café Ring Road (±23.2 & ±28.2)
  spawnLoopCars(8, 23.2, 28.2, 2.8, 4.2, 0.044, 0.036, 0);
  // 16 cars on the Outer City Ring Road (±69.2 & ±74.2)
  spawnLoopCars(8, 69.2, 74.2, 6.0, 8.0, 0.017, 0.014, 3);

  const updateTraffic = (t: number) => {
    for (const car of cars) {
      const pos = sampleRoundedSquareLoop(
        car.offset + t * car.speed,
        car.halfSize,
        car.cornerR,
        car.reverse
      );
      car.root.position.set(pos.x, STREET_Y + 0.02, pos.z);
      car.root.rotation.y = pos.yaw;
    }
  };

  updateTraffic(0);
  return updateTraffic;
}

