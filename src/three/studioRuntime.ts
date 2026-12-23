import type {
  RoomStudioBundle,
  StudioBinding,
  StudioBindingTrigger,
  StudioObject,
  StudioPrefabType,
  StudioSceneOverride,
  StudioScriptFile,
} from '../types.ts';
import { DEFAULT_MFLOW_SCRIPT } from './mingleflow.ts';

export const ALLOWED_STUDIO_PREFABS = new Set<StudioPrefabType>([
  'tree',
  'pine',
  'blossom',
  'lamp',
  'bench',
  'door',
  'portal',
  'cube',
  'sphere',
  'pillar',
  'arch',
  'campfire',
  'lantern',
  'table',
  'fountain',
  'screen',
]);

// Default script uses MingleFlow (.mflow) — zero eval, zero new Function.
export const DEFAULT_STUDIO_SCRIPT = DEFAULT_MFLOW_SCRIPT;

function clampFinite(n: unknown, min: number, max: number, fallback: number): number {
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function cleanHex(value: unknown, fallback: string): string {
  if (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim())) {
    return value.trim().toLowerCase();
  }
  return fallback;
}

export function sanitizeClientBundle(raw: unknown, channelId: string): RoomStudioBundle | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Record<string, unknown>;
  const rawObjects = Array.isArray(src.objects) ? src.objects : [];
  const rawOverrides = Array.isArray(src.overrides) ? src.overrides : [];
  const rawScripts = Array.isArray(src.scripts) ? src.scripts : [];
  const rawBindings = Array.isArray(src.bindings) ? src.bindings : [];

  const objectIds = new Set<string>();
  const objects: StudioObject[] = [];
  for (const item of rawObjects.slice(0, 200)) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, unknown>;
    const prefab = String(o.prefab || 'cube') as StudioPrefabType;
    if (!ALLOWED_STUDIO_PREFABS.has(prefab)) continue;
    const id = String(o.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!id || objectIds.has(id)) continue;
    objectIds.add(id);
    const pos = Array.isArray(o.position) ? o.position : [0, 0, 0];
    const rot = Array.isArray(o.rotation) ? o.rotation : [0, 0, 0];
    const scl = Array.isArray(o.scale) ? o.scale : [1, 1, 1];
    objects.push({
      id,
      name: String(o.name || prefab).trim().slice(0, 48) || prefab,
      prefab,
      position: [
        clampFinite(pos[0], -360, 360, 0),
        clampFinite(pos[1], -30, 140, 0),
        clampFinite(pos[2], -360, 360, 0),
      ],
      rotation: [
        clampFinite(rot[0], -Math.PI * 4, Math.PI * 4, 0),
        clampFinite(rot[1], -Math.PI * 4, Math.PI * 4, 0),
        clampFinite(rot[2], -Math.PI * 4, Math.PI * 4, 0),
      ],
      scale: [
        clampFinite(scl[0], 0.1, 20, 1),
        clampFinite(scl[1], 0.1, 20, 1),
        clampFinite(scl[2], 0.1, 20, 1),
      ],
      color: cleanHex(o.color, '#7c8aa6'),
      emissive: o.emissive ? cleanHex(o.emissive, '#ffd28a') : undefined,
      emissiveIntensity: o.emissiveIntensity !== undefined ? clampFinite(o.emissiveIntensity, 0, 6, 1.6) : undefined,
      lightOn: typeof o.lightOn === 'boolean' ? o.lightOn : undefined,
      visible: typeof o.visible === 'boolean' ? o.visible : true,
    });
  }

  const overrideIds = new Set<string>();
  const overrides: StudioSceneOverride[] = [];
  for (const item of rawOverrides.slice(0, 250)) {
    if (!item || typeof item !== 'object') continue;
    const ov = item as Record<string, unknown>;
    const id = String(ov.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!id || overrideIds.has(id)) continue;
    overrideIds.add(id);
    const next: StudioSceneOverride = {
      id,
      name: String(ov.name || id).trim().slice(0, 48) || id,
    };
    if (Array.isArray(ov.position) && ov.position.length >= 3) {
      next.position = [
        clampFinite(ov.position[0], -450, 450, 0),
        clampFinite(ov.position[1], -120, 200, 0),
        clampFinite(ov.position[2], -450, 450, 0),
      ];
    }
    if (Array.isArray(ov.rotation) && ov.rotation.length >= 3) {
      next.rotation = [
        clampFinite(ov.rotation[0], -Math.PI * 4, Math.PI * 4, 0),
        clampFinite(ov.rotation[1], -Math.PI * 4, Math.PI * 4, 0),
        clampFinite(ov.rotation[2], -Math.PI * 4, Math.PI * 4, 0),
      ];
    }
    if (Array.isArray(ov.scale) && ov.scale.length >= 3) {
      next.scale = [
        clampFinite(ov.scale[0], 0.05, 25, 1),
        clampFinite(ov.scale[1], 0.05, 25, 1),
        clampFinite(ov.scale[2], 0.05, 25, 1),
      ];
    }
    if (typeof ov.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(ov.color.trim())) {
      next.color = ov.color.trim().toLowerCase();
    }
    if (typeof ov.visible === 'boolean') {
      next.visible = ov.visible;
    }
    overrides.push(next);
  }

  const scriptIds = new Set<string>();
  const scripts: StudioScriptFile[] = [];
  for (const item of rawScripts.slice(0, 50)) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Record<string, unknown>;
    const id = String(s.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    if (!id || scriptIds.has(id)) continue;
    scriptIds.add(id);
    const rawName = String(s.name || 'script.mflow').trim().slice(0, 48) || 'script.mflow';
    scripts.push({
      id,
      name: rawName.endsWith('.mflow') ? rawName : `${rawName.replace(/\.[^.]+$/, '')}.mflow`,
      code: String(s.code || '').slice(0, 24_000),
      updatedAt: Number.isFinite(Number(s.updatedAt)) ? Number(s.updatedAt) : Date.now(),
    });
  }

  const bindings: StudioBinding[] = [];
  const validTriggers = new Set<StudioBindingTrigger>(['onClick', 'onNear', 'onTick']);
  for (const item of rawBindings.slice(0, 300)) {
    if (!item || typeof item !== 'object') continue;
    const b = item as Record<string, unknown>;
    const id = String(b.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const objectId = String(b.objectId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    const scriptId = String(b.scriptId || '');
    const trigger = String(b.trigger || 'onClick') as StudioBindingTrigger;
    const validBuiltinId = overrideIds.has(objectId) || /^(env|prop)_[a-zA-Z0-9_-]+$/.test(objectId);
    if (!id || (!objectIds.has(objectId) && !validBuiltinId) || !scriptIds.has(scriptId) || !validTriggers.has(trigger)) continue;
    bindings.push({
      id,
      objectId,
      scriptId,
      trigger,
      enabled: b.enabled !== false,
    });
  }

  return {
    version: 1,
    channelId,
    objects,
    overrides,
    scripts,
    bindings,
    updatedAt: Number.isFinite(Number(src.updatedAt)) ? Number(src.updatedAt) : Date.now(),
    updatedBy: typeof src.updatedBy === 'string' ? src.updatedBy.slice(0, 40) : null,
  };
}
