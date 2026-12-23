import type { RoomProp, PropType } from '../types.ts';

export interface ColliderBox {
  id: string;
  type: PropType;
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  rotation: number;
  sittable: boolean;
  seatY: number;
  seatOffsetZ: number;
}

const PROP_EXTENTS: Record<PropType, { hw: number; hd: number; solid: boolean; sittable?: boolean; seatY?: number; seatOffsetZ?: number }> = {
  sofa: { hw: 1.25, hd: 0.54, solid: true, sittable: true, seatY: 0.22, seatOffsetZ: 0.14 },
  table: { hw: 0.85, hd: 0.52, solid: true },
  chair: { hw: 0.48, hd: 0.46, solid: true, sittable: true, seatY: 0.22, seatOffsetZ: 0.1 },
  beanbag: { hw: 0.62, hd: 0.58, solid: true, sittable: true, seatY: 0.16, seatOffsetZ: 0 },
  bench: { hw: 1.2, hd: 0.42, solid: true, sittable: true, seatY: 0.22, seatOffsetZ: 0.08 },
  lamp: { hw: 0.3, hd: 0.3, solid: true },
  plant: { hw: 0.36, hd: 0.36, solid: true },
  arcade: { hw: 0.5, hd: 0.48, solid: true },
  boombox: { hw: 0.58, hd: 0.26, solid: true },
  campfire: { hw: 0.82, hd: 0.82, solid: true },
  rug: { hw: 0, hd: 0, solid: false },
  bookshelf: { hw: 0.96, hd: 0.34, solid: true },
  sign: { hw: 1.55, hd: 0.24, solid: true },
  tree: { hw: 0.48, hd: 0.48, solid: true },
  fountain: { hw: 2.35, hd: 2.35, solid: true },
  gazebo: { hw: 0.0, hd: 0.0, solid: false }, // Pillars handled individually
  guitar: { hw: 0.32, hd: 0.32, solid: true },
  chess: { hw: 0.92, hd: 0.68, solid: true },
  pingpong: { hw: 1.85, hd: 1.05, solid: true },
  arch: { hw: 0.0, hd: 0.0, solid: false }, // Walk straight under wedding floral arch
  podium: { hw: 0.56, hd: 0.44, solid: true },
  lantern: { hw: 0.24, hd: 0.24, solid: true },
  flowers: { hw: 0.42, hd: 0.42, solid: true },
};

export function getRoomBoundary(theme: string): number {
  if (theme === 'world') return 288;
  if (theme === 'mountain') return 10.7;
  if (theme === 'city') return 42;
  if (theme === 'park') return 46;
  if (theme === 'wedding') return 22;
  if (theme === 'beach') return 18.5;
  if (theme === 'salon') return 17.5;
  return 15.5;
}

export function buildColliders(props: RoomProp[]): ColliderBox[] {
  const out: ColliderBox[] = [];
  for (const p of props) {
    const def = PROP_EXTENTS[p.type];
    if (!def || !def.solid) continue;
    out.push({
      id: p.id,
      type: p.type,
      cx: p.x,
      cz: p.z,
      halfW: def.hw * p.scale,
      halfD: def.hd * p.scale,
      rotation: p.rotation,
      sittable: Boolean(def.sittable),
      seatY: (def.seatY ?? 0.22) * p.scale,
      seatOffsetZ: (def.seatOffsetZ ?? 0) * p.scale,
    });
  }
  return out;
}

/**
 * Resolves circle-vs-oriented-box collisions so the avatar smoothly slides
 * along walls, bookshelves, tables, and campfires without clipping inside.
 */
export function resolveAvatarCollisions(
  x: number,
  z: number,
  radius: number,
  props: RoomProp[],
  boundary: number,
  extraBoxes?: { x: number; z: number; halfW: number; halfD: number }[]
): { x: number; z: number } {
  let nx = Math.max(-boundary, Math.min(boundary, x));
  let nz = Math.max(-boundary, Math.min(boundary, z));

  for (let pass = 0; pass < 2; pass++) {
    if (extraBoxes) {
      for (const box of extraBoxes) {
        const clampedX = Math.max(-box.halfW, Math.min(box.halfW, nx - box.x));
        const clampedZ = Math.max(-box.halfD, Math.min(box.halfD, nz - box.z));
        const diffX = nx - box.x - clampedX;
        const diffZ = nz - box.z - clampedZ;
        const distSq = diffX * diffX + diffZ * diffZ;
        if (distSq < radius * radius) {
          if (distSq > 1e-6) {
            const dist = Math.sqrt(distSq);
            const overlap = radius - dist;
            nx += (diffX / dist) * overlap;
            nz += (diffZ / dist) * overlap;
          } else {
            const penX = box.halfW - Math.abs(nx - box.x);
            const penZ = box.halfD - Math.abs(nz - box.z);
            if (penX < penZ) {
              nx += (nx >= box.x ? 1 : -1) * (penX + radius);
            } else {
              nz += (nz >= box.z ? 1 : -1) * (penZ + radius);
            }
          }
        }
      }
    }
    for (const p of props) {
      const def = PROP_EXTENTS[p.type];
      if (!def || !def.solid) continue;

      const hw = def.hw * p.scale;
      const hd = def.hd * p.scale;

      // Transform player position into prop's local space
      const dx = nx - p.x;
      const dz = nz - p.z;
      const cos = Math.cos(-p.rotation);
      const sin = Math.sin(-p.rotation);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;

      const clampedX = Math.max(-hw, Math.min(hw, lx));
      const clampedZ = Math.max(-hd, Math.min(hd, lz));
      let diffX = lx - clampedX;
      let diffZ = lz - clampedZ;
      const distSq = diffX * diffX + diffZ * diffZ;

      if (distSq < radius * radius) {
        let pushX = 0;
        let pushZ = 0;
        if (distSq > 1e-6) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          pushX = (diffX / dist) * overlap;
          pushZ = (diffZ / dist) * overlap;
        } else {
          // Inside the box: push out along nearest edge
          const penX = hw - Math.abs(lx);
          const penZ = hd - Math.abs(lz);
          if (penX < penZ) {
            pushX = (lx >= 0 ? 1 : -1) * (penX + radius);
          } else {
            pushZ = (lz >= 0 ? 1 : -1) * (penZ + radius);
          }
        }
        // Rotate push vector back to world space
        const wCos = Math.cos(p.rotation);
        const wSin = Math.sin(p.rotation);
        nx += pushX * wCos - pushZ * wSin;
        nz += pushX * wSin + pushZ * wCos;
      }
    }
    nx = Math.max(-boundary, Math.min(boundary, nx));
    nz = Math.max(-boundary, Math.min(boundary, nz));
  }

  return { x: nx, z: nz };
}

export function findSeatTransform(prop: RoomProp): { x: number; y: number; z: number; yaw: number } {
  const def = PROP_EXTENTS[prop.type];
  const offZ = (def?.seatOffsetZ ?? 0.08) * prop.scale;
  const sin = Math.sin(prop.rotation);
  const cos = Math.cos(prop.rotation);
  return {
    x: prop.x + sin * offZ,
    y: (def?.seatY ?? 0.22) * prop.scale,
    z: prop.z + cos * offZ,
    yaw: prop.rotation,
  };
}

export function findNearestInteractable(
  x: number,
  z: number,
  props: RoomProp[]
): { kind: 'sit' | 'guitar' | 'chess' | 'pingpong' | 'podium'; prop: RoomProp; dist: number; label: string } | null {
  let best: { kind: 'sit' | 'guitar' | 'chess' | 'pingpong' | 'podium'; prop: RoomProp; dist: number; label: string } | null = null;
  for (const p of props) {
    const dist = Math.hypot(x - p.x, z - p.z);
    if (p.type === 'podium' && dist < 3.2) {
      if (!best || dist < best.dist) best = { kind: 'podium', prop: p, dist, label: 'Wedding Officiant Podium' };
    } else if (p.type === 'guitar' && dist < 3.2) {
      if (!best || dist < best.dist) best = { kind: 'guitar', prop: p, dist, label: 'Play Campfire Guitar' };
    } else if (p.type === 'campfire' && dist < 3.6) {
      if (!best || dist < best.dist) best = { kind: 'guitar', prop: p, dist, label: 'Play Campfire Guitar' };
    } else if (p.type === 'chess' && dist < 3.0) {
      if (!best || dist < best.dist) best = { kind: 'chess', prop: p, dist, label: 'Play Chess' };
    } else if (p.type === 'pingpong' && dist < 3.4) {
      if (!best || dist < best.dist) best = { kind: 'pingpong', prop: p, dist, label: 'Play Table Tennis' };
    } else if (PROP_EXTENTS[p.type]?.sittable && dist < 2.6) {
      if (!best || dist < best.dist) best = { kind: 'sit', prop: p, dist, label: `Sit on ${p.type}` };
    }
  }
  return best;
}
