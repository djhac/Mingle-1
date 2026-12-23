import { useState } from 'react';
import { Check, Volume2 } from 'lucide-react';
import {
  BACK_OPTIONS,
  EYE_OPTIONS,
  EYEWEAR_OPTIONS,
  HAIR_COLORS,
  HAIR_OPTIONS,
  HAT_COLORS,
  HAT_OPTIONS,
  NECKWEAR_OPTIONS,
  SHIRT_COLORS,
  SKIN_TONES,
} from '../catalog.ts';
import type { AvatarConfig, EmoteType } from '../types.ts';
import { AvatarPreview3D } from './AvatarPreview3D.tsx';

type StudioTab = 'body' | 'hair' | 'hats' | 'eyewear' | 'style';

export function AvatarStudio({
  initialAvatar,
  onSave,
}: {
  initialAvatar: AvatarConfig;
  onSave: (avatar: AvatarConfig) => Promise<void>;
}) {
  const [draft, setDraft] = useState<AvatarConfig>(initialAvatar);
  const [tab, setTab] = useState<StudioTab>('hats');
  const [testSpeaking, setTestSpeaking] = useState(false);
  const [testEmote, setTestEmote] = useState<EmoteType | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const update = <K extends keyof AvatarConfig>(key: K, val: AvatarConfig[K]) => {
    setDraft((prev) => ({ ...prev, [key]: val }));
    setSavedNotice(false);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(draft);
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  const SwatchRow = ({
    label,
    colors,
    value,
    onPick,
  }: {
    label: string;
    colors: string[];
    value: string;
    onPick: (c: string) => void;
  }) => (
    <div className="space-y-2">
      <div className="text-xs font-medium text-[#98a2b3]">{label}</div>
      <div className="flex flex-wrap gap-2">
        {colors.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onPick(c)}
            style={{ backgroundColor: c }}
            className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
              value.toLowerCase() === c.toLowerCase()
                ? 'border-white scale-110'
                : 'border-transparent hover:scale-105'
            }`}
            aria-label={`Color ${c}`}
          />
        ))}
      </div>
    </div>
  );

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[#14161a] p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252a34] pb-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-[#eef1f6]">Avatar Studio</h1>
            <p className="text-sm text-[#98a2b3] mt-0.5">
              Customize your Rec Room-style 3D character. Every cosmetic item is unlocked for free.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-[#5b7cfa] hover:bg-[#4969ea] disabled:opacity-60 text-white text-sm font-medium flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            {savedNotice ? <Check className="w-4 h-4" /> : null}
            {saving ? 'Saving...' : savedNotice ? 'Saved to Profile' : 'Save Avatar'}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Interactive 3D preview */}
          <div className="lg:col-span-5 space-y-3">
            <AvatarPreview3D
              avatar={draft}
              speaking={testSpeaking}
              emote={testEmote}
              heightClass="h-[420px]"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTestSpeaking((v) => !v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 cursor-pointer ${
                  testSpeaking
                    ? 'bg-[#2fb880]/20 border-[#2fb880]/40 text-[#66e0ab]'
                    : 'bg-[#1e222a] border-[#303744] text-[#c2cad6]'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                {testSpeaking ? 'Stop Talk Test' : 'Test Lip Sync'}
              </button>
              {(['wave', 'dance', 'clap', 'heart'] as EmoteType[]).map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setTestEmote(em)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize border cursor-pointer ${
                    testEmote === em
                      ? 'bg-[#5b7cfa] border-[#5b7cfa] text-white'
                      : 'bg-[#1e222a] border-[#303744] text-[#c2cad6] hover:bg-[#252a34]'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
            <p className="text-xs text-[#7f8899]">Drag horizontally on the preview to spin your character.</p>
          </div>

          {/* Right: Customization options */}
          <div className="lg:col-span-7 bg-[#1a1d24] border border-[#2d3442] rounded-xl p-5 space-y-5">
            <div className="flex flex-wrap gap-1.5 p-1 bg-[#14161a] rounded-lg border border-[#272c36]">
              {(
                [
                  { id: 'hats', label: 'Hats & Ears' },
                  { id: 'eyewear', label: 'Eyewear' },
                  { id: 'style', label: 'Neck & Back' },
                  { id: 'hair', label: 'Hair & Eyes' },
                  { id: 'body', label: 'Body & Outfit' },
                ] as { id: StudioTab; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    tab === t.id
                      ? 'bg-[#2a3140] text-white'
                      : 'text-[#98a2b3] hover:text-[#eef1f6]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {tab === 'hats' && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[#98a2b3]">Free Nitro Headwear</div>
                  <div className="grid grid-cols-3 gap-2">
                    {HAT_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => update('hat', opt.id)}
                        className={`px-3 py-2.5 rounded-lg text-xs font-medium border text-left transition-colors cursor-pointer ${
                          draft.hat === opt.id
                            ? 'bg-[#2b3345] border-[#5b7cfa] text-white'
                            : 'bg-[#14161a] border-[#2d3442] text-[#c2cad6] hover:bg-[#222731]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <SwatchRow
                  label="Headwear Color"
                  colors={HAT_COLORS}
                  value={draft.hatColor}
                  onPick={(c) => update('hatColor', c)}
                />
              </div>
            )}

            {tab === 'eyewear' && (
              <div className="space-y-2">
                <div className="text-xs font-medium text-[#98a2b3]">Glasses & Visors</div>
                <div className="grid grid-cols-3 gap-2">
                  {EYEWEAR_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => update('eyewear', opt.id)}
                      className={`px-3 py-2.5 rounded-lg text-xs font-medium border text-left transition-colors cursor-pointer ${
                        draft.eyewear === opt.id
                          ? 'bg-[#2b3345] border-[#5b7cfa] text-white'
                          : 'bg-[#14161a] border-[#2d3442] text-[#c2cad6] hover:bg-[#222731]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tab === 'style' && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[#98a2b3]">Neckwear & Capes</div>
                  <div className="grid grid-cols-3 gap-2">
                    {NECKWEAR_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => update('neckwear', opt.id)}
                        className={`px-3 py-2.5 rounded-lg text-xs font-medium border text-left transition-colors cursor-pointer ${
                          draft.neckwear === opt.id
                            ? 'bg-[#2b3345] border-[#5b7cfa] text-white'
                            : 'bg-[#14161a] border-[#2d3442] text-[#c2cad6] hover:bg-[#222731]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[#98a2b3]">Back Cosmetics</div>
                  <div className="grid grid-cols-3 gap-2">
                    {BACK_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => update('backItem', opt.id)}
                        className={`px-3 py-2.5 rounded-lg text-xs font-medium border text-left transition-colors cursor-pointer ${
                          draft.backItem === opt.id
                            ? 'bg-[#2b3345] border-[#5b7cfa] text-white'
                            : 'bg-[#14161a] border-[#2d3442] text-[#c2cad6] hover:bg-[#222731]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'hair' && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[#98a2b3]">Hair Style</div>
                  <div className="grid grid-cols-3 gap-2">
                    {HAIR_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => update('hairStyle', opt.id)}
                        className={`px-3 py-2.5 rounded-lg text-xs font-medium border text-left transition-colors cursor-pointer ${
                          draft.hairStyle === opt.id
                            ? 'bg-[#2b3345] border-[#5b7cfa] text-white'
                            : 'bg-[#14161a] border-[#2d3442] text-[#c2cad6] hover:bg-[#222731]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <SwatchRow
                  label="Hair Color"
                  colors={HAIR_COLORS}
                  value={draft.hairColor}
                  onPick={(c) => update('hairColor', c)}
                />
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[#98a2b3]">Expression</div>
                  <div className="flex flex-wrap gap-2">
                    {EYE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => update('eyeStyle', opt.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                          draft.eyeStyle === opt.id
                            ? 'bg-[#2b3345] border-[#5b7cfa] text-white'
                            : 'bg-[#14161a] border-[#2d3442] text-[#c2cad6]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'body' && (
              <div className="space-y-5">
                <SwatchRow
                  label="Skin Tone"
                  colors={SKIN_TONES}
                  value={draft.skinColor}
                  onPick={(c) => update('skinColor', c)}
                />
                <SwatchRow
                  label="Jacket / Hoodie Color"
                  colors={SHIRT_COLORS}
                  value={draft.shirtColor}
                  onPick={(c) => update('shirtColor', c)}
                />
                <SwatchRow
                  label="Trim & Scarf Accent"
                  colors={HAT_COLORS}
                  value={draft.accentColor}
                  onPick={(c) => update('accentColor', c)}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
