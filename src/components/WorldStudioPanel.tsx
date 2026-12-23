import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  Code2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  FilePlus2,
  FileUp,
  Link2,
  Loader2,
  Magnet,
  Maximize2,
  Minimize2,
  Move,
  Play,
  RotateCcw,
  RotateCw,
  Save,
  Search,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import type {
  RoomStudioBundle,
  StudioBindingTrigger,
  StudioObject,
  StudioPrefabType,
  StudioSceneOverride,
  StudioScriptFile,
} from '../types.ts';
import { STUDIO_PREFAB_CATALOG } from '../three/studioPrefabs.ts';
import {
  compileMflow,
  DEFAULT_MFLOW_SCRIPT,
  toMflowSlug,
  type MflowDiagnostic,
  type MflowRoomObjectRef,
} from '../three/mingleflow.ts';
import {
  generateCombinedMflowSource,
  generateLayoutTsSource,
  safeRoomFileId,
} from '../world/codegen.ts';

export type StudioTransformMode = 'translate' | 'rotate' | 'scale';

export interface StudioConsoleEntry {
  id: string;
  level: 'info' | 'warn' | 'error' | 'ok';
  text: string;
  at: number;
}

export interface StudioBuiltinObjectInfo {
  id: string;
  name: string;
  category: 'landmark' | 'prop';
  position: [number, number, number];
  rotationDegY: number;
  visible: boolean;
  color?: string;
  modified: boolean;
}

interface WorldStudioPanelProps {
  channelId: string;
  roomName: string;
  authToken: string;
  bundle: RoomStudioBundle;
  builtinObjects: StudioBuiltinObjectInfo[];
  selectedObjectId: string | null;
  transformMode: StudioTransformMode;
  snapEnabled: boolean;
  dirty: boolean;
  saving: boolean;
  applying: boolean;
  consoleEntries: StudioConsoleEntry[];
  onClose: () => void;
  onSelectObject: (id: string | null) => void;
  onSpawnPrefab: (prefab: StudioPrefabType) => void;
  onUpdateObject: (id: string, patch: Partial<StudioObject>) => void;
  onDuplicateObject: (id: string) => void;
  onDeleteObject: (id: string) => void;
  onUpdateBuiltin: (id: string, patch: Partial<StudioSceneOverride>) => void;
  onResetBuiltin: (id: string) => void;
  onTransformModeChange: (mode: StudioTransformMode) => void;
  onSnapChange: (enabled: boolean) => void;
  onUpsertScript: (script: StudioScriptFile) => void;
  onDeleteScript: (id: string) => void;
  onAddBinding: (objectId: string, scriptId: string, trigger: StudioBindingTrigger) => void;
  onToggleBinding: (bindingId: string) => void;
  onDeleteBinding: (bindingId: string) => void;
  onRunScriptNow: (script: StudioScriptFile, objectId: string | null) => void;
  onSave: () => void;
  onApplyToCode: () => Promise<void> | void;
  onExport: () => void;
  onImportBundle: (file: File) => void;
  onLog: (level: StudioConsoleEntry['level'], text: string) => void;
  onClearConsole: () => void;
}

const MFLOW_KEYWORDS = new Set([
  'on',
  'click',
  'near',
  'tick',
  'every',
  'state',
  'if',
  'else',
  'toggle',
  'glow',
  'light',
  'open',
  'close',
  'door',
  'spin',
  'move',
  'scale',
  'color',
  'visible',
  'teleport',
  'sound',
  'say',
  'toast',
  'log',
  'set',
  'by',
  'to',
  'off',
  'cinema',
  'true',
  'false',
]);

const MFLOW_TYPES = new Set(['bool', 'boolean', 'number', 'num', 'int', 'float', 'string', 'str', 'text', 'color']);

// Safe React JSX MingleFlow (.mflow) syntax highlighter (zero dangerouslySetInnerHTML).
function renderHighlightedLine(line: string, lineIdx: number, hasError: boolean): React.ReactNode {
  const commentIdx = line.indexOf('//');
  const codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
  const commentPart = commentIdx >= 0 ? line.slice(commentIdx) : '';

  const tokens = codePart.split(
    /(\s+|@[A-Za-z0-9_-]+|#[0-9a-fA-F]{3,6}|'(?:\\.|[^'])*'|"(?:\\.|[^"])*"|\b\d+(?:\.\d+)?(?:deg|rad|ms|cm|s|m)?\b|\b[A-Za-z_]\w*\b|[(){}[\].,;:+\-*/=<>!&|]+)/
  );

  return (
    <div
      key={lineIdx}
      className={`leading-[19px] min-h-[19px] whitespace-pre ${hasError ? 'bg-rose-500/12 -mx-2.5 px-2.5' : ''}`}
    >
      {tokens.map((tok, i) => {
        if (!tok) return null;
        if (tok.startsWith('@')) {
          return (
            <span key={i} className="text-[#56d8ff] font-semibold">
              {tok}
            </span>
          );
        }
        if (tok.startsWith('#')) {
          return (
            <span key={i} className="text-[#ff9ec7] font-medium">
              {tok}
            </span>
          );
        }
        if (/^['"]/.test(tok)) {
          return (
            <span key={i} className="text-[#98d89a]">
              {tok}
            </span>
          );
        }
        if (/^\d+(?:\.\d+)?(?:deg|rad|ms|cm|s|m)?$/i.test(tok)) {
          return (
            <span key={i} className="text-[#f7b267]">
              {tok}
            </span>
          );
        }
        const lower = tok.toLowerCase();
        if (MFLOW_TYPES.has(lower) && (lower !== 'color' || codePart.includes(':'))) {
          return (
            <span key={i} className="text-[#ffd479]">
              {tok}
            </span>
          );
        }
        if (MFLOW_KEYWORDS.has(lower)) {
          return (
            <span key={i} className="text-[#c792ea] font-medium">
              {tok}
            </span>
          );
        }
        if (/^[(){}[\].,;:+\-*/=<>!&|]+$/.test(tok)) {
          return (
            <span key={i} className="text-slate-400">
              {tok}
            </span>
          );
        }
        return (
          <span key={i} className="text-slate-100">
            {tok}
          </span>
        );
      })}
      {commentPart ? <span className="text-slate-500 italic">{commentPart}</span> : null}
    </div>
  );
}

const PREFAB_CATEGORIES: Array<'All' | 'Nature' | 'Light' | 'Furniture' | 'Portal' | 'Build'> = [
  'All',
  'Nature',
  'Light',
  'Furniture',
  'Portal',
  'Build',
];

const QUICK_PROMPTS = [
  'on click toggle glow & sound click',
  'وقتی نزدیک شد در باز شه و صدا بده',
  'teleport to cinema with welcome message',
  'every 2s spin by 15deg',
];

export const WorldStudioPanel: React.FC<WorldStudioPanelProps> = ({
  channelId,
  roomName,
  authToken,
  bundle,
  builtinObjects,
  selectedObjectId,
  transformMode,
  snapEnabled,
  dirty,
  saving,
  applying,
  consoleEntries,
  onClose,
  onSelectObject,
  onSpawnPrefab,
  onUpdateObject,
  onDuplicateObject,
  onDeleteObject,
  onUpdateBuiltin,
  onResetBuiltin,
  onTransformModeChange,
  onSnapChange,
  onUpsertScript,
  onDeleteScript,
  onAddBinding,
  onToggleBinding,
  onDeleteBinding,
  onRunScriptNow,
  onSave,
  onApplyToCode,
  onExport,
  onImportBundle,
  onLog,
  onClearConsole,
}) => {
  const [sidebarTab, setSidebarTab] = useState<'assets' | 'scene'>('assets');
  const [sceneSearch, setSceneSearch] = useState('');
  const [prefabFilter, setPrefabFilter] = useState<(typeof PREFAB_CATEGORIES)[number]>('All');
  const [editorExpanded, setEditorExpanded] = useState(true);
  const [consoleOpen, setConsoleOpen] = useState(true);
  const [activeScriptId, setActiveScriptId] = useState<string | null>(bundle.scripts[0]?.id ?? null);
  const [bindTrigger, setBindTrigger] = useState<StudioBindingTrigger>('onClick');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [showPatchModal, setShowPatchModal] = useState(false);
  const [patchTab, setPatchTab] = useState<'layout' | 'mflow'>('layout');
  const [copiedPatch, setCopiedPatch] = useState<'layout' | 'mflow' | null>(null);
  const [showCloseConfirm, setShowCloseConfirm] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mflowImportRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const preRef = useRef<HTMLDivElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  const safeId = safeRoomFileId(channelId) ?? 'ch-world';
  const generatedLayoutPath = `src/world/customLayouts/${safeId}.layout.ts`;
  const generatedMflowPath = `src/world/scripts/${safeId}.mflow`;
  const generatedLayoutSource = useMemo(
    () =>
      showPatchModal
        ? generateLayoutTsSource(safeId, bundle.objects, bundle.bindings, 'djhac', bundle.overrides ?? [])
        : '',
    [showPatchModal, safeId, bundle.objects, bundle.bindings, bundle.overrides]
  );
  const generatedMflowSource = useMemo(
    () => (showPatchModal ? generateCombinedMflowSource(bundle.scripts) : ''),
    [showPatchModal, bundle.scripts]
  );

  const handleRequestClose = () => {
    if (dirty) {
      setShowCloseConfirm(true);
    } else {
      onClose();
    }
  };

  const handleCopyPatch = async (which: 'layout' | 'mflow') => {
    const content = which === 'layout' ? generatedLayoutSource : generatedMflowSource;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedPatch(which);
      onLog('ok', `Copied ${which === 'layout' ? generatedLayoutPath : generatedMflowPath} to clipboard.`);
      window.setTimeout(() => setCopiedPatch((cur) => (cur === which ? null : cur)), 2000);
    } catch {
      onLog('warn', 'Clipboard blocked — select text inside the patch modal and press Ctrl+C.');
    }
  };

  const handleDownloadPatchFile = (which: 'layout' | 'mflow') => {
    const content = which === 'layout' ? generatedLayoutSource : generatedMflowSource;
    const filename = which === 'layout' ? `${safeId}.layout.ts` : `${safeId}.mflow`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    onLog('ok', `Downloaded ${filename}`);
  };

  const selectedObject = useMemo(
    () => bundle.objects.find((o) => o.id === selectedObjectId) ?? null,
    [bundle.objects, selectedObjectId]
  );

  const selectedBuiltin = useMemo(
    () => (selectedObject ? null : (builtinObjects.find((o) => o.id === selectedObjectId) ?? null)),
    [builtinObjects, selectedObject, selectedObjectId]
  );

  const roomObjectRefs: MflowRoomObjectRef[] = useMemo(
    () => [
      ...bundle.objects.map((o) => ({
        id: o.id,
        name: o.name,
        prefab: o.prefab,
        alias: toMflowSlug(o.name),
      })),
      ...builtinObjects.map((b) => ({
        id: b.id,
        name: b.name,
        prefab: b.category,
        alias: toMflowSlug(b.name),
      })),
    ],
    [bundle.objects, builtinObjects]
  );

  const activeScript = useMemo(() => {
    const found = bundle.scripts.find((s) => s.id === activeScriptId);
    return found ?? bundle.scripts[0] ?? null;
  }, [bundle.scripts, activeScriptId]);

  // Live MingleFlow lexer + parser + type-checker diagnostics
  const liveCheck = useMemo(() => {
    if (!activeScript) return { ok: true, diagnostics: [] as MflowDiagnostic[] };
    return compileMflow(activeScript.code, roomObjectRefs, { strictRefs: true });
  }, [activeScript, roomObjectRefs]);

  const errorLineSet = useMemo(() => {
    const set = new Set<number>();
    for (const d of liveCheck.diagnostics) {
      if (d.level === 'error') set.add(d.line);
    }
    return set;
  }, [liveCheck.diagnostics]);

  const errorCount = useMemo(
    () => liveCheck.diagnostics.filter((d) => d.level === 'error').length,
    [liveCheck.diagnostics]
  );

  const objectBindings = useMemo(() => {
    const activeId = selectedObject?.id ?? selectedBuiltin?.id ?? null;
    return activeId ? bundle.bindings.filter((b) => b.objectId === activeId) : [];
  }, [bundle.bindings, selectedObject, selectedBuiltin]);

  const filteredBuiltinObjects = useMemo(() => {
    const q = sceneSearch.trim().toLowerCase();
    if (!q) return builtinObjects;
    return builtinObjects.filter((b) => b.name.toLowerCase().includes(q) || b.id.toLowerCase().includes(q));
  }, [builtinObjects, sceneSearch]);

  const filteredPrefabs = useMemo(
    () =>
      prefabFilter === 'All'
        ? STUDIO_PREFAB_CATALOG
        : STUDIO_PREFAB_CATALOG.filter((p) => p.category === prefabFilter),
    [prefabFilter]
  );

  const codeLines = useMemo(() => (activeScript?.code ?? '').split('\n'), [activeScript?.code]);

  const handleNewScript = () => {
    const id = `scr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const idx = bundle.scripts.length + 1;
    const next: StudioScriptFile = {
      id,
      name: `scene_${idx}.mflow`,
      code: DEFAULT_MFLOW_SCRIPT,
      updatedAt: Date.now(),
    };
    onUpsertScript(next);
    setActiveScriptId(id);
    setEditorExpanded(true);
    onLog('info', `Created ${next.name}`);
  };

  const handleInsertRef = (alias: string) => {
    if (!activeScript) return;
    const refText = `@${alias}`;
    const ta = textareaRef.current;
    if (ta) {
      const start = ta.selectionStart ?? activeScript.code.length;
      const end = ta.selectionEnd ?? start;
      const updated = activeScript.code.slice(0, start) + refText + activeScript.code.slice(end);
      onUpsertScript({ ...activeScript, code: updated, updatedAt: Date.now() });
      requestAnimationFrame(() => {
        ta.focus();
        ta.setSelectionRange(start + refText.length, start + refText.length);
      });
    } else {
      navigator.clipboard?.writeText(refText).catch(() => undefined);
    }
    onLog('info', `Inserted ${refText}`);
  };

  const handleExportActiveMflow = () => {
    if (!activeScript) return;
    const fileName = activeScript.name.endsWith('.mflow')
      ? activeScript.name
      : `${activeScript.name.replace(/\.[^.]+$/, '')}.mflow`;
    const blob = new Blob([activeScript.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    onLog('ok', `Exported ${fileName}`);
  };

  const handleImportMflowFile = async (file: File) => {
    try {
      const code = (await file.text()).slice(0, 24_000);
      const id = `scr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      const cleanName = file.name.trim().slice(0, 44) || 'imported.mflow';
      const fileName = cleanName.endsWith('.mflow') ? cleanName : `${cleanName.replace(/\.[^.]+$/, '')}.mflow`;
      const next: StudioScriptFile = { id, name: fileName, code, updatedAt: Date.now() };
      onUpsertScript(next);
      setActiveScriptId(id);
      setEditorExpanded(true);
      const res = compileMflow(code, roomObjectRefs, { strictRefs: true });
      if (res.ok) {
        onLog('ok', `Imported ${fileName} (valid MingleFlow AST).`);
      } else {
        onLog('warn', `Imported ${fileName} with ${res.diagnostics.length} diagnostic(s).`);
      }
    } catch (err) {
      onLog('error', err instanceof Error ? `Failed importing .mflow: ${err.message}` : 'Failed importing .mflow');
    }
  };

  const handleCompileAndRun = () => {
    if (!activeScript) {
      onLog('warn', 'No active .mflow tab to run.');
      return;
    }
    const res = compileMflow(activeScript.code, roomObjectRefs, { strictRefs: true });
    if (!res.ok) {
      setConsoleOpen(true);
      for (const d of res.diagnostics) {
        if (d.level === 'error') {
          onLog('error', `[L${d.line}:${d.column}] ${d.message}`);
        } else {
          onLog('warn', `[L${d.line}:${d.column}] ${d.message}`);
        }
      }
      return;
    }
    const warns = res.diagnostics.filter((d) => d.level === 'warning');
    for (const w of warns) {
      onLog('warn', `[L${w.line}:${w.column}] ${w.message}`);
    }
    onLog('ok', `Compiled ${activeScript.name} (${res.program?.handlers.length ?? 0} handler(s), ${res.program?.states.length ?? 0} state(s)) — safe AST ready.`);
    onRunScriptNow(activeScript, selectedObjectId);
  };

  const handleAiGenerate = async (promptOverride?: string) => {
    const text = (promptOverride ?? aiPrompt).trim();
    if (!text || aiLoading) return;
    setAiLoading(true);
    setConsoleOpen(true);
    onLog('info', `MingleFlow AI: "${text}"`);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'Mingle',
      };
      if (authToken && authToken !== '__cookie__') {
        headers.Authorization = `Bearer ${authToken}`;
      }
      const resp = await fetch('/api/studio/ai', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          prompt: text,
          roomObjects: roomObjectRefs,
          selectedObject: selectedObject
            ? {
                id: selectedObject.id,
                name: selectedObject.name,
                prefab: selectedObject.prefab,
                lightOn: selectedObject.lightOn ?? true,
                color: selectedObject.color,
              }
            : selectedBuiltin
            ? {
                id: selectedBuiltin.id,
                name: selectedBuiltin.name,
                prefab: selectedBuiltin.category,
                lightOn: selectedBuiltin.visible,
                color: selectedBuiltin.color ?? '#8899aa',
              }
            : null,
          currentCode: activeScript?.code ?? '',
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        error?: string;
        fileName?: string;
        code?: string;
        trigger?: StudioBindingTrigger;
        summary?: string;
        diagnostics?: MflowDiagnostic[];
      };
      if (!resp.ok || !data.code) {
        onLog('error', data.error || `AI request failed (${resp.status}).`);
        return;
      }
      const scriptId = activeScript?.id ?? `scr_${Date.now().toString(36)}`;
      const nextFileName = data.fileName?.endsWith('.mflow')
        ? data.fileName
        : `${(data.fileName || 'ai_flow').replace(/\.[^.]+$/, '')}.mflow`;
      const nextScript: StudioScriptFile = {
        id: scriptId,
        name: nextFileName,
        code: data.code,
        updatedAt: Date.now(),
      };
      onUpsertScript(nextScript);
      setActiveScriptId(scriptId);
      setEditorExpanded(true);
      const trigger: StudioBindingTrigger =
        data.trigger === 'onNear' || data.trigger === 'onTick' ? data.trigger : 'onClick';
      setBindTrigger(trigger);
      const bindTargetId = selectedObject?.id ?? selectedBuiltin?.id ?? null;
      if (bindTargetId) {
        const exists = bundle.bindings.some(
          (b) => b.objectId === bindTargetId && b.scriptId === scriptId && b.trigger === trigger
        );
        if (!exists) {
          onAddBinding(bindTargetId, scriptId, trigger);
        }
      }
      if (Array.isArray(data.diagnostics) && data.diagnostics.some((d) => d.level === 'error')) {
        onLog('warn', `AI generated ${nextFileName} — check diagnostics below.`);
      } else {
        onLog('ok', `AI ready (${nextFileName}): ${data.summary || 'Valid MingleFlow loaded — click Run!'}`);
      }
      setAiPrompt('');
    } catch (err) {
      onLog('error', err instanceof Error ? err.message : 'Network error calling AI.');
    } finally {
      setAiLoading(false);
    }
  };

  const syncScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    const t = e.currentTarget;
    if (preRef.current) {
      preRef.current.scrollTop = t.scrollTop;
      preRef.current.scrollLeft = t.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = t.scrollTop;
    }
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportBundle(f);
          e.target.value = '';
        }}
      />
      <input
        ref={mflowImportRef}
        type="file"
        accept=".mflow,.txt"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportMflowFile(f);
          e.target.value = '';
        }}
      />

      {/* Non-overlapping Flex Workspace Shell over 3D Viewport (zero backdrop-blur) */}
      <div className="absolute inset-2.5 z-30 flex flex-col gap-2 pointer-events-none">
      {/* Top Studio Command Bar (single clean row, horizontally scrollable on narrow viewports) */}
      <div
        className="shrink-0 flex items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-[#0f1219]/95 px-2.5 py-1.5 text-xs text-slate-200 shadow-2xl pointer-events-auto overflow-x-auto"
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 rounded-lg bg-amber-500/15 border border-amber-400/30 px-2 py-1 text-amber-300 font-semibold whitespace-nowrap">
            <Zap className="h-3.5 w-3.5" />
            <span>World Studio</span>
            <span className="rounded bg-cyan-500/20 border border-cyan-400/30 px-1 text-[9px] text-cyan-200 font-mono">
              .mflow
            </span>
          </div>
          <span className="text-slate-400 hidden xl:inline whitespace-nowrap">
            {roomName} · {bundle.objects.length} objs
          </span>
          {!dirty ? (
            <span className="rounded bg-emerald-500/15 border border-emerald-400/25 px-1.5 py-0.5 text-[10px] text-emerald-300 hidden sm:flex items-center gap-1 whitespace-nowrap">
              <Check className="h-2.5 w-2.5" /> Saved
            </span>
          ) : null}
        </div>

        {/* Transform Gizmo Bar */}
        <div className="flex items-center gap-1 rounded-lg bg-white/5 border border-white/10 p-0.5">
          {(
            [
              ['translate', 'Move', Move],
              ['rotate', 'Rotate', RotateCw],
              ['scale', 'Scale', Maximize2],
            ] as const
          ).map(([mode, label, Icon]) => (
            <button
              key={mode}
              type="button"
              onClick={() => onTransformModeChange(mode)}
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ${
                transformMode === mode
                  ? 'bg-indigo-500 text-white'
                  : 'text-slate-300 hover:bg-white/10'
              }`}
              title={`${label} gizmo`}
            >
              <Icon className="h-3 w-3" />
              <span className="hidden md:inline">{label}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => onSnapChange(!snapEnabled)}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition ml-0.5 ${
              snapEnabled
                ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                : 'text-slate-400 hover:bg-white/10'
            }`}
            title="Toggle grid/angle snap"
          >
            <Magnet className="h-3 w-3" />
            <span className="hidden md:inline">Snap</span>
          </button>
        </div>

        {/* Apply to Code / Copy Code Patch / Export & Import Bundle / Close */}
        <div className="flex items-center gap-1.5 shrink-0">
          {dirty && (
            <span className="rounded-md bg-amber-500/20 border border-amber-400/45 px-1.5 py-1 text-[10px] font-semibold text-amber-200 whitespace-nowrap">
              Unsaved changes
            </span>
          )}
          <button
            type="button"
            onClick={() => void onApplyToCode()}
            disabled={applying}
            className="flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-2.5 py-1.5 text-[11px] font-semibold text-white transition whitespace-nowrap"
            title={`Write directly to ${generatedLayoutPath} & ${generatedMflowPath} (and sync to GitHub if configured)`}
          >
            {applying ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
            <span>Apply to Code</span>
          </button>
          <button
            type="button"
            onClick={() => setShowPatchModal(true)}
            className="flex items-center gap-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 px-2 py-1.5 text-[11px] font-medium text-cyan-200 transition whitespace-nowrap"
            title="View & copy generated .layout.ts and .mflow patch"
          >
            <ClipboardCopy className="h-3 w-3" />
            <span className="hidden lg:inline">Copy Patch</span>
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="hidden 2xl:flex items-center gap-1 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 disabled:opacity-60 px-2 py-1.5 text-[11px] text-slate-200 transition whitespace-nowrap"
            title="Save draft to SQLite database"
          >
            {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
            <span>DB</span>
          </button>
          <button
            type="button"
            onClick={onExport}
            className="flex items-center gap-1 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 px-2 py-1.5 text-[11px] text-slate-200 transition whitespace-nowrap"
            title="Export JSON backup bundle (layout + .mflow)"
          >
            <Download className="h-3 w-3" />
            <span className="hidden md:inline">Export</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 px-2 py-1.5 text-[11px] text-slate-200 transition whitespace-nowrap"
            title="Import JSON backup bundle (layout + .mflow)"
          >
            <Upload className="h-3 w-3" />
            <span className="hidden md:inline">Import</span>
          </button>
          <button
            type="button"
            onClick={() => setEditorExpanded((v) => !v)}
            className="flex items-center gap-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/30 px-2 py-1.5 text-[11px] text-indigo-200 transition shrink-0"
            title={editorExpanded ? 'Collapse MingleFlow pane' : 'Expand MingleFlow pane'}
          >
            <Code2 className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={handleRequestClose}
            className="rounded-lg bg-white/5 hover:bg-rose-500/25 border border-white/10 p-1.5 text-slate-300 hover:text-rose-200 transition shrink-0"
            title="Close World Studio"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Middle Split Row: Left Panel | Clear 3D Center | Right MingleFlow IDE */}
      <div className="flex-1 min-h-0 flex items-stretch justify-between gap-2 pointer-events-none">

      {/* Zero Data-Loss Unsaved Changes Confirmation */}
      {showCloseConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 pointer-events-auto"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="w-full max-w-md rounded-xl border border-amber-400/35 bg-[#121620] p-5 text-slate-200 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-white">Unsaved changes in World Studio</h3>
                <p className="text-xs text-slate-400">
                  Apply your edits to source code (<span className="font-mono text-cyan-300">{safeId}.layout.ts</span> &amp; <span className="font-mono text-cyan-300">{safeId}.mflow</span>) before closing so nothing is lost on container resets.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCloseConfirm(false)}
                className="rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-1.5 text-xs text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCloseConfirm(false);
                  onClose();
                }}
                className="rounded-lg border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/25 px-3 py-1.5 text-xs font-medium text-rose-200"
              >
                Discard &amp; Close
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onApplyToCode();
                  setShowCloseConfirm(false);
                  onClose();
                }}
                disabled={applying}
                className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white flex items-center gap-1.5"
              >
                {applying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                <span>Apply &amp; Close</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Copy Code Patch Modal (Read-only FS fallback) */}
      {showPatchModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 pointer-events-auto"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="w-full max-w-3xl max-h-[82vh] flex flex-col rounded-xl border border-cyan-400/30 bg-[#0e121a] text-slate-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/10 bg-[#141a26] px-4 py-3">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <ClipboardCopy className="h-4 w-4 text-cyan-300" />
                  <span>Copy Code Patch — {safeId}</span>
                </h3>
                <p className="text-[11px] text-slate-400">
                  Fallback patch for read-only deployments. Commit both files directly into your repo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPatchModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#101520] px-4 py-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPatchTab('layout')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-mono transition ${
                    patchTab === 'layout'
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {generatedLayoutPath}
                </button>
                <button
                  type="button"
                  onClick={() => setPatchTab('mflow')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-mono transition ${
                    patchTab === 'mflow'
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/40'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {generatedMflowPath}
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleDownloadPatchFile(patchTab)}
                  className="flex items-center gap-1 rounded-md border border-white/10 bg-white/5 hover:bg-white/10 px-2.5 py-1 text-[11px] text-slate-200"
                >
                  <Download className="h-3 w-3" /> Download File
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyPatch(patchTab)}
                  className="flex items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-white"
                >
                  {copiedPatch === patchTab ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedPatch === patchTab ? 'Copied!' : 'Copy File'}</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-[#090c12] p-4">
              <pre className="text-[11px] leading-[18px] font-mono text-slate-200 whitespace-pre select-all">
                {patchTab === 'layout' ? generatedLayoutSource : generatedMflowSource}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Left Docked Asset & Scene Inspector */}
      <div
        className="w-[236px] max-w-[38vw] shrink-0 h-full flex flex-col min-h-0 rounded-xl border border-white/10 bg-[#10131b]/95 text-slate-200 shadow-2xl overflow-hidden pointer-events-auto"
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className="grid grid-cols-2 border-b border-white/10 bg-black/25 text-[11px] font-medium">
          <button
            type="button"
            onClick={() => setSidebarTab('assets')}
            className={`py-2 flex items-center justify-center gap-1.5 transition ${
              sidebarTab === 'assets'
                ? 'bg-indigo-500/20 text-indigo-200 border-b-2 border-indigo-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Box className="h-3.5 w-3.5" /> Assets
          </button>
          <button
            type="button"
            onClick={() => setSidebarTab('scene')}
            className={`py-2 flex items-center justify-center gap-1.5 transition ${
              sidebarTab === 'scene'
                ? 'bg-indigo-500/20 text-indigo-200 border-b-2 border-indigo-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Zap className="h-3.5 w-3.5" /> Scene ({bundle.objects.length + builtinObjects.length})
          </button>
        </div>

        {sidebarTab === 'assets' ? (
          <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
            <div className="flex flex-wrap gap-1">
              {PREFAB_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setPrefabFilter(cat)}
                  className={`rounded px-1.5 py-0.5 text-[10px] transition ${
                    prefabFilter === cat
                      ? 'bg-amber-500/25 text-amber-200 border border-amber-400/35'
                      : 'bg-white/5 text-slate-400 hover:bg-white/10'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {filteredPrefabs.map((p) => (
                <button
                  key={p.type}
                  type="button"
                  onClick={() => onSpawnPrefab(p.type)}
                  className="flex flex-col items-start gap-1 rounded-lg border border-white/10 bg-white/[0.04] hover:bg-indigo-500/20 hover:border-indigo-400/40 p-2 text-left transition"
                >
                  <div className="flex items-center gap-1.5 w-full">
                    <span
                      className="h-2.5 w-2.5 rounded-sm shrink-0 border border-white/25"
                      style={{ backgroundColor: p.defaultColor }}
                    />
                    <span className="text-[11px] font-medium truncate text-slate-100">{p.label}</span>
                  </div>
                  <span className="text-[9px] text-slate-400">{p.category}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-2 space-y-2">
            {/* Search across spawned & built-in map objects */}
            <div className="flex items-center gap-1.5 rounded-lg bg-black/35 border border-white/10 px-2 py-1">
              <Search className="h-3 w-3 text-slate-500 shrink-0" />
              <input
                value={sceneSearch}
                onChange={(e) => setSceneSearch(e.target.value)}
                placeholder="Filter buildings & objects..."
                className="w-full bg-transparent text-[10px] text-slate-200 placeholder:text-slate-500 outline-none"
              />
            </div>

            {/* Spawned Prefabs */}
            <div className="space-y-1">
              <div className="px-1 text-[9px] uppercase tracking-wider text-slate-500 font-semibold">
                Spawned ({bundle.objects.length})
              </div>
              {bundle.objects.length === 0 ? (
                <div className="px-2 py-1.5 text-[10px] text-slate-500">
                  No spawned objects yet.
                </div>
              ) : (
                bundle.objects.map((o) => {
                  const selected = o.id === selectedObjectId;
                  const alias = toMflowSlug(o.name);
                  return (
                    <div
                      key={o.id}
                      onClick={() => onSelectObject(o.id)}
                      className={`flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 text-[11px] cursor-pointer transition ${
                        selected
                          ? 'bg-indigo-500/25 border border-indigo-400/45 text-white'
                          : 'hover:bg-white/8 border border-transparent text-slate-300'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: o.color }}
                          />
                          <span className="truncate">{o.name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleInsertRef(alias);
                          }}
                          className="text-[9px] font-mono text-cyan-300/80 hover:text-cyan-200 pl-3.5"
                          title="Insert @ref into active .mflow script"
                        >
                          @{alias}
                        </button>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateObject(o.id, { visible: o.visible === false });
                          }}
                          className="p-1 text-slate-400 hover:text-white"
                          title="Toggle visibility"
                        >
                          {o.visible === false ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDuplicateObject(o.id);
                          }}
                          className="p-1 text-slate-400 hover:text-indigo-300"
                          title="Duplicate"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteObject(o.id);
                          }}
                          className="p-1 text-slate-400 hover:text-rose-400"
                          title="Delete"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Existing Built-in Map & Room Objects */}
            <div className="space-y-1 pt-1.5 border-t border-white/10">
              <div className="px-1 text-[9px] uppercase tracking-wider text-amber-300/80 font-semibold">
                Existing Map ({filteredBuiltinObjects.length})
              </div>
              {filteredBuiltinObjects.length === 0 ? (
                <div className="px-2 py-1.5 text-[10px] text-slate-500">
                  No matching map objects.
                </div>
              ) : (
                filteredBuiltinObjects.map((b) => {
                  const selected = b.id === selectedObjectId;
                  const alias = toMflowSlug(b.name);
                  return (
                    <div
                      key={b.id}
                      onClick={() => onSelectObject(b.id)}
                      className={`flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 text-[11px] cursor-pointer transition ${
                        selected
                          ? 'bg-amber-500/20 border border-amber-400/45 text-white'
                          : 'hover:bg-white/8 border border-transparent text-slate-300'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-2 w-2 rounded-sm shrink-0 ${
                              b.modified ? 'bg-amber-400' : b.category === 'landmark' ? 'bg-cyan-400/80' : 'bg-slate-400'
                            }`}
                          />
                          <span className="truncate">{b.name}</span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleInsertRef(alias);
                          }}
                          className="text-[9px] font-mono text-cyan-300/80 hover:text-cyan-200 pl-3.5"
                          title="Insert @ref into active .mflow script"
                        >
                          @{alias}
                        </button>
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateBuiltin(b.id, { visible: !b.visible });
                          }}
                          className="p-1 text-slate-400 hover:text-white"
                          title="Toggle visibility"
                        >
                          {!b.visible ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                        </button>
                        {b.modified && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onResetBuiltin(b.id);
                            }}
                            className="p-1 text-amber-300 hover:text-white"
                            title="Reset to original transform"
                          >
                            <RotateCcw className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Selected Object Inspector + Live Bindings (Spawned OR Built-in Map Object) */}
        <div className="border-t border-white/10 bg-black/30 p-2.5 max-h-[46%] overflow-y-auto space-y-2">
          {!selectedObject && !selectedBuiltin ? (
            <div className="text-[11px] text-slate-500 text-center py-2">
              Click any building, prop, or spawned object in 3D to rotate, move, scale, or script it.
            </div>
          ) : selectedObject ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <input
                  value={selectedObject.name}
                  onChange={(e) => onUpdateObject(selectedObject.id, { name: e.target.value })}
                  className="w-full rounded bg-white/8 border border-white/10 px-2 py-1 text-[11px] font-medium text-white outline-none focus:border-indigo-400"
                />
                <button
                  type="button"
                  onClick={() => onDeleteObject(selectedObject.id)}
                  className="rounded p-1 bg-rose-500/15 hover:bg-rose-500/30 text-rose-300"
                  title="Delete selected object"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1 text-[10px] text-slate-400 font-mono">
                {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                  <div key={axis} className="rounded bg-white/5 px-1.5 py-1 flex items-center justify-between">
                    <span className="text-slate-500">{axis}</span>
                    <span className="text-slate-200">{selectedObject.position[idx].toFixed(1)}</span>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                <label className="flex items-center gap-1.5 text-slate-400 flex-1">
                  <span>Color</span>
                  <input
                    type="color"
                    value={selectedObject.color}
                    onChange={(e) => onUpdateObject(selectedObject.id, { color: e.target.value })}
                    className="h-5 w-7 rounded bg-transparent border-0 cursor-pointer"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => onUpdateObject(selectedObject.id, { lightOn: !(selectedObject.lightOn ?? true) })}
                  className={`rounded px-2 py-0.5 text-[10px] font-medium border transition ${
                    selectedObject.lightOn ?? true
                      ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                      : 'bg-white/5 border-white/10 text-slate-400'
                  }`}
                >
                  Glow: {selectedObject.lightOn ?? true ? 'ON' : 'OFF'}
                </button>
              </div>
            </>
          ) : selectedBuiltin ? (
            <>
              <div className="flex items-center justify-between gap-1.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-amber-500/20 border border-amber-400/35 px-1 py-0.5 text-[8px] font-semibold uppercase text-amber-200 shrink-0">
                      {selectedBuiltin.category === 'landmark' ? 'Map' : 'Prop'}
                    </span>
                    <span className="text-[11px] font-semibold text-white truncate">{selectedBuiltin.name}</span>
                  </div>
                </div>
                {selectedBuiltin.modified && (
                  <button
                    type="button"
                    onClick={() => onResetBuiltin(selectedBuiltin.id)}
                    className="flex items-center gap-1 rounded px-1.5 py-1 bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/35 text-[9px] font-medium text-amber-200 shrink-0"
                    title="Reset back to original position, rotation, scale, color & visibility"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-4 gap-1 text-[9px] text-slate-400 font-mono">
                {(['X', 'Y', 'Z'] as const).map((axis, idx) => (
                  <div key={axis} className="rounded bg-white/5 px-1 py-1 flex flex-col items-center">
                    <span className="text-slate-500">{axis}</span>
                    <span className="text-slate-200">{selectedBuiltin.position[idx].toFixed(1)}</span>
                  </div>
                ))}
                <div className="rounded bg-white/5 px-1 py-1 flex flex-col items-center">
                  <span className="text-slate-500">RY°</span>
                  <span className="text-cyan-200">{Math.round(selectedBuiltin.rotationDegY)}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[11px]">
                <label className="flex items-center gap-1.5 text-slate-400 flex-1">
                  <span>Tint</span>
                  <input
                    type="color"
                    value={selectedBuiltin.color ?? '#d8c8b4'}
                    onChange={(e) => onUpdateBuiltin(selectedBuiltin.id, { color: e.target.value })}
                    className="h-5 w-7 rounded bg-transparent border-0 cursor-pointer"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => onUpdateBuiltin(selectedBuiltin.id, { visible: !selectedBuiltin.visible })}
                  className={`flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium border transition ${
                    selectedBuiltin.visible
                      ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                      : 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                  }`}
                >
                  {selectedBuiltin.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                  <span>{selectedBuiltin.visible ? 'Shown' : 'Hidden'}</span>
                </button>
              </div>
            </>
          ) : null}

          {(selectedObject || selectedBuiltin) && (
            <div className="pt-1.5 border-t border-white/10 space-y-1.5">
              <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                <Link2 className="h-3 w-3 text-indigo-400" />
                <span>Live Bindings</span>
              </div>
              <div className="flex gap-1">
                <select
                  value={bindTrigger}
                  onChange={(e) => setBindTrigger(e.target.value as StudioBindingTrigger)}
                  className="flex-1 rounded bg-[#181c28] border border-white/10 px-1.5 py-1 text-[10px] text-slate-200 outline-none"
                >
                  <option value="onClick">onClick</option>
                  <option value="onNear">onNear</option>
                  <option value="onTick">onTick</option>
                </select>
                <button
                  type="button"
                  disabled={!activeScript}
                  onClick={() => {
                    const targetId = selectedObject?.id ?? selectedBuiltin?.id;
                    if (activeScript && targetId) onAddBinding(targetId, activeScript.id, bindTrigger);
                  }}
                  className="rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 px-2 py-1 text-[10px] font-semibold text-white"
                >
                  Bind Tab
                </button>
              </div>
              <div className="space-y-1">
                {objectBindings.map((b) => {
                  const sc = bundle.scripts.find((s) => s.id === b.scriptId);
                  return (
                    <div
                      key={b.id}
                      className="flex items-center justify-between gap-1 rounded bg-white/5 px-1.5 py-1 text-[10px]"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleBinding(b.id)}
                        className={`font-mono px-1 rounded ${
                          b.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/5 text-slate-500 line-through'
                        }`}
                      >
                        {b.trigger}
                      </button>
                      <span
                        className="truncate flex-1 text-slate-300 cursor-pointer hover:text-white"
                        onClick={() => setActiveScriptId(b.scriptId)}
                      >
                        {sc?.name ?? 'script.mflow'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteBinding(b.id)}
                        className="text-slate-500 hover:text-rose-400"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Antigravity-Style MingleFlow (.mflow) Code Editor Pane */}
      {editorExpanded ? (
        <div
          className="w-[380px] max-w-[44vw] shrink-0 h-full flex flex-col min-h-0 rounded-xl border border-white/10 bg-[#0d1017]/95 text-slate-200 shadow-2xl overflow-hidden pointer-events-auto"
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          {/* Multi-file .mflow Tabs + Export/Import */}
          <div className="flex items-center gap-1 border-b border-white/10 bg-[#141824] px-2 py-1.5 overflow-x-auto">
            {bundle.scripts.map((sc) => {
              const isAct = sc.id === activeScript?.id;
              return (
                <div
                  key={sc.id}
                  onClick={() => setActiveScriptId(sc.id)}
                  className={`group flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-mono cursor-pointer shrink-0 transition ${
                    isAct
                      ? 'bg-[#0d1017] text-cyan-300 border border-cyan-400/35'
                      : 'text-slate-400 hover:bg-white/5 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <FileCode2 className="h-3 w-3 shrink-0 opacity-80" />
                  <span>{sc.name}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteScript(sc.id);
                    }}
                    className="opacity-50 group-hover:opacity-100 hover:text-rose-400"
                    title="Delete script"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
            <button
              type="button"
              onClick={handleNewScript}
              className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
              title="New .mflow tab"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => mflowImportRef.current?.click()}
              className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] text-slate-400 hover:text-cyan-200 hover:bg-white/10 shrink-0"
              title="Import .mflow file"
            >
              <FileUp className="h-3.5 w-3.5" />
            </button>
            {activeScript && (
              <button
                type="button"
                onClick={handleExportActiveMflow}
                className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] text-slate-400 hover:text-cyan-200 hover:bg-white/10 shrink-0"
                title="Download active .mflow file"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            )}
            <div className="ml-auto flex items-center gap-1 shrink-0 pl-1.5">
              <button
                type="button"
                onClick={handleCompileAndRun}
                className="flex items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-white transition"
                title="Type-check & run MingleFlow safely"
              >
                <Play className="h-3 w-3 fill-current" />
                <span>Run</span>
              </button>
              <button
                type="button"
                onClick={() => setEditorExpanded(false)}
                className="p-1 text-slate-400 hover:text-white"
                title="Minimize editor"
              >
                <Minimize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Persian / English AI Co-Pilot Bar */}
          <div className="border-b border-white/10 bg-[#121622] px-2.5 py-2 space-y-1.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAiGenerate();
              }}
              className="flex items-center gap-1.5"
            >
              <div className="flex items-center gap-1.5 flex-1 rounded-lg bg-black/40 border border-cyan-400/25 focus-within:border-cyan-400 px-2 py-1">
                <Sparkles className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                <input
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  dir="auto"
                  placeholder="English یا فارسی: e.g. وقتی نزدیک شد در باز شه..."
                  className="w-full bg-transparent text-[11px] text-slate-100 placeholder:text-slate-500 outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={aiLoading || !aiPrompt.trim()}
                className="flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 px-2.5 py-1.5 text-[11px] font-semibold text-white shrink-0"
              >
                {aiLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Zap className="h-3 w-3" />}
                <span>Gen</span>
              </button>
            </form>
            <div className="flex gap-1 overflow-x-auto pb-0.5">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  disabled={aiLoading}
                  onClick={() => void handleAiGenerate(qp)}
                  className="rounded bg-white/5 hover:bg-cyan-500/15 border border-white/8 px-1.5 py-0.5 text-[9px] text-slate-400 hover:text-cyan-200 whitespace-nowrap shrink-0"
                >
                  {qp}
                </button>
              ))}
            </div>
            {roomObjectRefs.length > 0 && (
              <div className="flex items-center gap-1 overflow-x-auto pt-0.5">
                <span className="text-[9px] text-slate-500 shrink-0">Refs:</span>
                {roomObjectRefs.slice(0, 12).map((ref) => (
                  <button
                    key={ref.id}
                    type="button"
                    onClick={() => handleInsertRef(ref.alias || toMflowSlug(ref.name))}
                    className="rounded bg-cyan-500/12 hover:bg-cyan-500/25 border border-cyan-400/25 px-1.5 py-0.5 text-[9px] font-mono text-cyan-200 whitespace-nowrap shrink-0"
                    title={`Insert @${ref.alias} (${ref.prefab})`}
                  >
                    @{ref.alias}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Code Editor Surface (synchronized JSX syntax highlight + transparent textarea) */}
          {activeScript ? (
            <div className="relative flex-1 flex min-h-0 bg-[#0b0e14] font-mono text-[12px]">
              <div
                ref={gutterRef}
                className="w-9 shrink-0 overflow-hidden bg-[#090c11] border-r border-white/10 py-2.5 px-1.5 text-right text-[11px] select-none"
              >
                {codeLines.map((_, i) => (
                  <div
                    key={i}
                    className={`leading-[19px] ${errorLineSet.has(i + 1) ? 'text-rose-400 font-bold' : 'text-slate-600'}`}
                  >
                    {i + 1}
                  </div>
                ))}
              </div>
              <div className="relative flex-1 min-w-0 overflow-hidden">
                <div
                  ref={preRef}
                  aria-hidden="true"
                  className="absolute inset-0 overflow-hidden p-2.5 pointer-events-none"
                >
                  {codeLines.map((ln, i) => renderHighlightedLine(ln, i, errorLineSet.has(i + 1)))}
                </div>
                <textarea
                  ref={textareaRef}
                  value={activeScript.code}
                  onChange={(e) =>
                    onUpsertScript({
                      ...activeScript,
                      code: e.target.value,
                      updatedAt: Date.now(),
                    })
                  }
                  onScroll={syncScroll}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoComplete="off"
                  autoCorrect="off"
                  className="absolute inset-0 w-full h-full resize-none bg-transparent p-2.5 font-mono text-[12px] leading-[19px] text-transparent caret-amber-300 outline-none whitespace-pre overflow-auto selection:bg-indigo-500/35"
                />
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs p-6">
              <Code2 className="h-7 w-7 opacity-40" />
              <span>No .mflow scripts yet.</span>
              <button
                type="button"
                onClick={handleNewScript}
                className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-[11px] font-semibold text-white"
              >
                + New .mflow Script
              </button>
            </div>
          )}

          {/* Live Type-Checker Status Strip */}
          {activeScript && (
            <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#10141e] px-2.5 py-1 text-[10px] font-mono">
              {errorCount === 0 ? (
                <span className="flex items-center gap-1 text-emerald-300">
                  <Check className="h-3 w-3" /> Valid .mflow AST (sandboxed)
                </span>
              ) : (
                <span className="flex items-center gap-1 text-rose-400 truncate">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    L{liveCheck.diagnostics.find((d) => d.level === 'error')?.line}:{' '}
                    {liveCheck.diagnostics.find((d) => d.level === 'error')?.message}
                  </span>
                </span>
              )}
              <span className="text-slate-500 shrink-0">
                {errorCount} err · {liveCheck.diagnostics.length - errorCount} warn
              </span>
            </div>
          )}

          {/* Output / Error Console */}
          <div className="border-t border-white/10 bg-[#090c12]">
            <button
              type="button"
              onClick={() => setConsoleOpen((v) => !v)}
              className="w-full flex items-center justify-between px-2.5 py-1.5 text-[10px] uppercase tracking-wider text-slate-400 hover:text-slate-200"
            >
              <span className="flex items-center gap-1.5 font-semibold">
                <Terminal className="h-3 w-3 text-emerald-400" />
                Console ({consoleEntries.length})
              </span>
              <div className="flex items-center gap-2">
                {consoleEntries.length > 0 && (
                  <span
                    onClick={(e) => {
                      e.stopPropagation();
                      onClearConsole();
                    }}
                    className="text-slate-500 hover:text-slate-300"
                  >
                    Clear
                  </span>
                )}
                {consoleOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
              </div>
            </button>
            {consoleOpen && (
              <div className="max-h-28 overflow-y-auto px-2.5 pb-2 space-y-1 font-mono text-[10px]">
                {consoleEntries.length === 0 ? (
                  <div className="text-slate-600 py-1">Ready. Zero eval — all .mflow runs in safe AST sandbox.</div>
                ) : (
                  consoleEntries.slice(-30).map((entry) => (
                    <div
                      key={entry.id}
                      className={
                        entry.level === 'error'
                          ? 'text-rose-400'
                          : entry.level === 'warn'
                          ? 'text-amber-300'
                          : entry.level === 'ok'
                          ? 'text-emerald-300'
                          : 'text-slate-300'
                      }
                    >
                      <span className="text-slate-600 mr-1.5">
                        {new Date(entry.at).toLocaleTimeString([], { hour12: false })}
                      </span>
                      {entry.text}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      ) : null}
      </div>
      </div>
    </>
  );
};
