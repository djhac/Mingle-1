import { useState } from 'react';
import { DEFAULT_AVATAR } from '../catalog.ts';
import type { AppBootstrap } from '../types.ts';
import { AvatarPreview3D } from './AvatarPreview3D.tsx';

function cleanHandle(raw: string): string {
  return raw
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '')
    .slice(0, 24);
}

export function AuthGate({
  onAuthenticated,
}: {
  onAuthenticated: (token: string, bootstrap: AppBootstrap) => void;
}) {
  const [mode, setMode] = useState<'guest' | 'login' | 'register'>('register');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const sanitized = cleanHandle(username);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint =
        mode === 'guest'
          ? '/api/auth/guest'
          : mode === 'login'
            ? '/api/auth/login'
            : '/api/auth/register';
      const body =
        mode === 'guest'
          ? { displayName: displayName.trim(), username: sanitized || undefined }
          : mode === 'login'
            ? { username: sanitized, password }
            : {
                username: sanitized,
                displayName: displayName.trim() || sanitized,
                password,
              };

      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'Mingle',
        },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not sign in.');
        return;
      }
      onAuthenticated(data.token, data.bootstrap);
    } catch {
      setError('Server connection failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#14161a] flex items-center justify-center p-6 overflow-y-auto">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
        {/* Left: Brand & Live 3D Rec Room Character Preview */}
        <div className="md:col-span-6 space-y-5">
          <div>
            <h1 className="font-display text-4xl font-semibold tracking-tight text-[#eef1f6] text-balance">
              Mingle
            </h1>
            <p className="text-sm text-[#98a2b3] mt-2 leading-relaxed max-w-md">
              Real-time voice channels, direct messaging, huge 3D hangout parks, a live wedding chapel with officiant role, game salon, and free Nitro perks — zero Google dependencies.
            </p>
          </div>
          <AvatarPreview3D
            avatar={{ ...DEFAULT_AVATAR, hat: 'crown', backItem: 'wings' }}
            emote="wave"
            heightClass="h-72"
            bgHex="#181c24"
          />
          <div className="text-xs text-[#7f8899]">
            Invite code ready: <span className="font-mono text-[#eef1f6]">MINGLE1</span> · Free animated emojis &amp; server boosts
          </div>
        </div>

        {/* Right: Auth Card */}
        <div className="md:col-span-6 bg-[#1a1d24] border border-[#2d3442] rounded-xl p-6 space-y-5">
          <div className="flex gap-1 p-1 bg-[#14161a] rounded-lg border border-[#252a34]">
            {(
              [
                { id: 'register', label: 'Create Account' },
                { id: 'login', label: 'Sign In' },
                { id: 'guest', label: 'Quick Join' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setMode(t.id);
                  setError(null);
                }}
                className={`flex-1 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  mode === t.id ? 'bg-[#2a3140] text-white' : 'text-[#98a2b3] hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#b4bccb] flex items-center justify-between">
                <span>{mode === 'guest' ? 'Username handle (optional)' : 'Username'}</span>
                {sanitized && (
                  <span className="font-mono text-[11px] text-[#7ea1ff]">@{sanitized}</span>
                )}
              </label>
              <div className="flex items-center bg-[#14161a] border border-[#303744] focus-within:border-[#5b7cfa] rounded-lg px-3 py-2">
                <span className="text-sm font-mono text-[#7f8899] mr-1.5 select-none">@</span>
                <input
                  value={username}
                  onChange={(e) => setUsername(cleanHandle(e.target.value))}
                  placeholder="djhac"
                  autoComplete="username"
                  required={mode !== 'guest'}
                  className="flex-1 bg-transparent text-sm text-[#eef1f6] font-mono placeholder-[#5d6678] focus:outline-none"
                />
              </div>
              <p className="text-[11px] text-[#737d8f]">
                Friends can add you directly using <span className="font-mono text-[#c2cad6]">@{sanitized || 'djhac'}</span>.
              </p>
            </div>

            {mode !== 'login' && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#b4bccb]">
                  {mode === 'guest' ? 'Display Name (optional)' : 'Display Name'}
                </label>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Aria"
                  maxLength={28}
                  className="w-full bg-[#14161a] border border-[#303744] rounded-lg px-3 py-2 text-sm text-[#eef1f6] focus:outline-none focus:border-[#5b7cfa]"
                />
              </div>
            )}

            {mode !== 'guest' && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[#b4bccb]">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                  className="w-full bg-[#14161a] border border-[#303744] rounded-lg px-3 py-2 text-sm text-[#eef1f6] focus:outline-none focus:border-[#5b7cfa]"
                />
              </div>
            )}

            {error && <div className="text-xs text-[#f28b6b]">{error}</div>}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-[#5b7cfa] hover:bg-[#4969ea] disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer"
            >
              {loading
                ? 'Connecting...'
                : mode === 'guest'
                  ? 'Enter Hangout Lounge'
                  : mode === 'login'
                    ? 'Sign In'
                    : 'Create Free Account'}
            </button>
          </form>

          <p className="text-[11px] text-[#7f8899] leading-relaxed">
            Accounts save your `@username`, custom 3D avatar, friends list, Free Nitro badges, custom animated emojis, and direct messages.
          </p>
        </div>
      </div>
    </div>
  );
}
