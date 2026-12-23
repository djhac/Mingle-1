import { useRef, useState } from 'react';
import { Camera, Check, Copy, RefreshCw, Sparkles, Trash2, Upload, X } from 'lucide-react';
import type { Server } from '../types.ts';

const DEFAULT_MINGLE_ICON_URL = '/src/assets/images/mingle_lounge_icon_1797764661525.jpg';

const ICON_COLORS = [
  '#5b7cfa',
  '#4cd997',
  '#e8b84b',
  '#f07148',
  '#e2639a',
  '#9c7df2',
  '#38b6d4',
  '#5e8f61',
];

const BANNER_PRESETS = [
  { label: 'Indigo Night', value: 'linear-gradient(135deg, #2a427a 0%, #1a2338 100%)' },
  { label: 'Pine Campfire', value: 'linear-gradient(135deg, #234736 0%, #16241f 100%)' },
  { label: 'Sunset Horizon', value: 'linear-gradient(135deg, #7c3b52 0%, #2b2140 100%)' },
  { label: 'Amber Lounge', value: 'linear-gradient(135deg, #734f24 0%, #221c18 100%)' },
  { label: 'Ocean Breeze', value: 'linear-gradient(135deg, #1d576e 0%, #152536 100%)' },
  { label: 'Velvet Plum', value: 'linear-gradient(135deg, #52306b 0%, #1c182a 100%)' },
];

const ALLOWED_MIME = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

async function processServerIconFile(file: File): Promise<string> {
  if (!ALLOWED_MIME.includes(file.type)) {
    throw new Error('Please choose a PNG, JPG, WebP, or GIF image.');
  }
  if (file.size > 6 * 1024 * 1024) {
    throw new Error('Image is too large. Please pick a file under 6 MB.');
  }

  // Keep small GIFs intact so animated server icons keep animating
  if (file.type === 'image/gif' && file.size <= 320 * 1024) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not read the selected image.'));
      reader.readAsDataURL(file);
    });
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image file.'));
    el.src = dataUrl;
  });

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable in this browser.');

  // Center-crop to a crisp square
  const minSide = Math.min(img.width, img.height);
  const sx = (img.width - minSide) / 2;
  const sy = (img.height - minSide) / 2;
  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

  let out = canvas.toDataURL('image/webp', 0.88);
  if (!out.startsWith('data:image/webp') || out.length > 420_000) {
    out = canvas.toDataURL('image/jpeg', 0.86);
  }
  if (out.length > 460_000) {
    out = canvas.toDataURL('image/jpeg', 0.72);
  }
  return out;
}

export function ServerSettingsModal({
  server,
  onSave,
  onClose,
}: {
  server: Server;
  onSave: (
    serverId: string,
    patch: {
      name?: string;
      description?: string;
      iconText?: string;
      iconColor?: string;
      iconUrl?: string;
      bannerTint?: string;
      regenerateInvite?: boolean;
    }
  ) => Promise<string | null>;
  onClose: () => void;
}) {
  const [name, setName] = useState(server.name);
  const [description, setDescription] = useState(server.description || '');
  const [iconText, setIconText] = useState(server.iconText);
  const [iconColor, setIconColor] = useState(server.iconColor);
  const [iconUrl, setIconUrl] = useState<string>(server.iconUrl ?? '');
  const [bannerTint, setBannerTint] = useState(
    server.bannerTint?.startsWith('linear-gradient(') ? server.bannerTint : BANNER_PRESETS[0].value
  );
  const [inviteCode, setInviteCode] = useState(server.inviteCode);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const processed = await processServerIconFile(file);
      setIconUrl(processed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const err = await onSave(server.id, {
      name: name.trim(),
      description: description.trim(),
      iconText: iconText.trim().slice(0, 2).toUpperCase() || name.trim().slice(0, 2).toUpperCase(),
      iconColor,
      iconUrl,
      bannerTint,
    });
    setSaving(false);
    if (err) {
      setError(err);
    } else {
      setSavedNotice(true);
      setTimeout(() => {
        setSavedNotice(false);
        onClose();
      }, 650);
    }
  };

  const handleRegenInvite = async () => {
    setError(null);
    setSaving(true);
    const err = await onSave(server.id, { regenerateInvite: true });
    setSaving(false);
    if (err) {
      setError(err);
    } else {
      setInviteCode('Updated');
    }
  };

  const handleCopyInvite = () => {
    void navigator.clipboard?.writeText(server.inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-2xl bg-[#191c22] border border-[#2d3442] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Live Server Banner Preview */}
        <div
          className="relative h-24 px-6 flex items-end pb-4 border-b border-[#252a34] shrink-0"
          style={{ background: bannerTint }}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close server settings"
            className="absolute top-3 right-3 p-1.5 rounded-lg bg-black/35 text-[#e4e8f0] hover:bg-black/55 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Click to upload server profile picture"
              className="group relative w-14 h-14 rounded-xl overflow-hidden flex items-center justify-center font-display text-lg font-bold text-white shadow-lg border border-white/25 cursor-pointer shrink-0"
              style={{ backgroundColor: iconColor }}
            >
              {iconUrl ? (
                <img
                  src={iconUrl}
                  alt={name || 'Server icon'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                (iconText || name.slice(0, 2) || 'MG').slice(0, 2).toUpperCase()
              )}
              <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <Camera className="w-4 h-4 text-white" />
              </span>
            </button>
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-white truncate">
                {name || 'Server Settings'}
              </h2>
              <p className="text-xs text-white/75 truncate">
                {description || 'Customize your community profile and invite link'}
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {/* Server Profile Picture Upload */}
          <div className="space-y-2 p-3 rounded-xl bg-[#14161a] border border-[#2a3140]">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#e4e8f0]">Server Profile Picture</div>
                <div className="text-[11px] text-[#7f8899]">
                  Owner &amp; Admin only · PNG, JPG, WebP, or GIF (auto-cropped square)
                </div>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="px-3 py-1.5 rounded-lg bg-[#5b7cfa] hover:bg-[#4969ea] text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                {uploading ? 'Processing…' : iconUrl ? 'Change Picture' : 'Upload Picture'}
              </button>
              {server.id === 'srv-mingle' && iconUrl !== DEFAULT_MINGLE_ICON_URL && (
                <button
                  type="button"
                  onClick={() => setIconUrl(DEFAULT_MINGLE_ICON_URL)}
                  className="px-3 py-1.5 rounded-lg bg-[#252a34] hover:bg-[#303744] text-xs font-medium text-[#e8b84b] flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Default Icon
                </button>
              )}
              {iconUrl && (
                <button
                  type="button"
                  onClick={() => setIconUrl('')}
                  className="px-3 py-1.5 rounded-lg bg-[#252a34] hover:bg-[#3a2a2e] text-xs font-medium text-[#f29577] flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs font-medium text-[#b4bccb]">Server Name</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={40}
                className="w-full bg-[#14161a] border border-[#303744] rounded-lg px-3 py-2 text-sm text-[#eef1f6] focus:outline-none focus:border-[#5b7cfa]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#b4bccb]">Icon Letters</label>
              <input
                value={iconText}
                onChange={(e) => setIconText(e.target.value.slice(0, 2).toUpperCase())}
                maxLength={2}
                placeholder="MG"
                className="w-full bg-[#14161a] border border-[#303744] rounded-lg px-3 py-2 text-sm font-display font-semibold uppercase tracking-wider text-[#eef1f6] focus:outline-none focus:border-[#5b7cfa]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#b4bccb]">Server Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={180}
              rows={2}
              placeholder="A cozy place for friends to hang out, talk, and play games..."
              className="w-full bg-[#14161a] border border-[#303744] rounded-lg px-3 py-2 text-sm text-[#eef1f6] placeholder-[#687182] resize-none focus:outline-none focus:border-[#5b7cfa]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#b4bccb]">Fallback Icon Color</label>
            <div className="flex flex-wrap items-center gap-2">
              {ICON_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setIconColor(hex)}
                  style={{ backgroundColor: hex }}
                  aria-label={`Select color ${hex}`}
                  className={`w-7 h-7 rounded-lg cursor-pointer transition-transform ${
                    iconColor === hex ? 'ring-2 ring-white scale-110' : 'opacity-80 hover:opacity-100'
                  }`}
                />
              ))}
              <input
                type="color"
                value={iconColor}
                onChange={(e) => setIconColor(e.target.value)}
                aria-label="Custom icon color"
                className="w-8 h-7 rounded bg-transparent border border-[#303744] cursor-pointer"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[#b4bccb]">Banner Tint</label>
            <div className="grid grid-cols-3 gap-2">
              {BANNER_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setBannerTint(preset.value)}
                  className={`h-9 rounded-lg text-[11px] font-medium text-white/90 border transition-all cursor-pointer ${
                    bannerTint === preset.value
                      ? 'border-white ring-1 ring-white/50'
                      : 'border-white/10 hover:border-white/30'
                  }`}
                  style={{ background: preset.value }}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-[#252a34] space-y-1.5">
            <label className="text-xs font-medium text-[#b4bccb]">Friend Invite Code</label>
            <div className="flex items-center gap-2">
              <div className="flex-1 bg-[#14161a] border border-[#303744] rounded-lg px-3 py-2 font-mono text-sm text-[#e8b84b] tracking-wider">
                {inviteCode === 'Updated' ? server.inviteCode : server.inviteCode}
              </div>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="px-3 py-2 rounded-lg bg-[#252a34] hover:bg-[#303744] text-xs font-medium text-[#eef1f6] flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#4cd997]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleRegenInvite}
                disabled={saving}
                title="Generate a new invite code"
                className="px-3 py-2 rounded-lg bg-[#252a34] hover:bg-[#303744] text-xs font-medium text-[#eef1f6] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" /> New
              </button>
            </div>
          </div>

          {error && <p className="text-xs text-[#f28b6b]">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg bg-[#252a34] hover:bg-[#303744] text-xs font-medium text-[#c2cad6] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="px-4 py-2 rounded-lg bg-[#5b7cfa] hover:bg-[#4969ea] text-xs font-semibold text-white cursor-pointer disabled:opacity-60"
            >
              {savedNotice ? 'Saved!' : saving ? 'Saving...' : 'Save Server Profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
