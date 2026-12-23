import type { RoomStudioBundle } from '../types.ts';
import {
  parseCombinedMflowSource,
  safeRoomFileId,
  type CommittedRoomLayoutModule,
} from './codegen.ts';

// Vite eagerly bundles all committed custom room layouts & .mflow scripts directly from source code.
const layoutModules = import.meta.glob<{ layout?: CommittedRoomLayoutModule; default?: CommittedRoomLayoutModule }>(
  './customLayouts/*.layout.ts',
  { eager: true }
);

const mflowRawFiles = import.meta.glob<string>('./scripts/*.mflow', {
  eager: true,
  query: '?raw',
  import: 'default',
});

export function loadCommittedStudioBundle(channelId: string): RoomStudioBundle | null {
  const safeId = safeRoomFileId(channelId);
  if (!safeId) return null;

  const layoutKey = `./customLayouts/${safeId}.layout.ts`;
  const mflowKey = `./scripts/${safeId}.mflow`;

  const mod = layoutModules[layoutKey];
  const layout = mod?.layout ?? mod?.default ?? null;
  const rawMflow = mflowRawFiles[mflowKey] ?? null;

  if (!layout && rawMflow === null) return null;

  const scripts = rawMflow !== null ? parseCombinedMflowSource(rawMflow, safeId) : [];

  return {
    version: 1,
    channelId: safeId,
    objects: Array.isArray(layout?.objects) ? layout.objects : [],
    overrides: Array.isArray(layout?.overrides) ? layout.overrides : [],
    bindings: Array.isArray(layout?.bindings) ? layout.bindings : [],
    scripts,
    updatedAt: typeof layout?.updatedAt === 'number' ? layout.updatedAt : 0,
    updatedBy: layout?.updatedBy ?? null,
  };
}
