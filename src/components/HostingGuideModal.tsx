import { Server as ServerIcon, X } from 'lucide-react';

export function HostingGuideModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-[#1a1d24] border border-[#303744] rounded-xl shadow-2xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-[#2a3140] pb-3">
          <div className="flex items-center gap-2.5">
            <ServerIcon className="w-5 h-5 text-[#5b7cfa]" />
            <div>
              <h2 className="font-display text-lg font-semibold text-[#eef1f6]">
                Free Non-Google Self-Hosting Guide
              </h2>
              <p className="text-xs text-[#98a2b3]">
                Mingle has zero Google/Firebase dependencies and uses Cloudflare STUN by default.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#98a2b3] hover:text-white hover:bg-[#252a34] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4 text-sm text-[#cbd2de] leading-relaxed">
          <div className="bg-[#14161a] border border-[#2a3140] rounded-lg p-4 space-y-1.5">
            <h3 className="font-semibold text-[#eef1f6]">Option 1 — Iranian PaaS (Fastest for Iran)</h3>
            <p className="text-xs text-[#98a2b3]">
              Deploy the Node.js app directly on <strong className="text-[#eef1f6]">Liara</strong>,{' '}
              <strong className="text-[#eef1f6]">Chabokan</strong>, or <strong className="text-[#eef1f6]">ArvanCloud</strong>{' '}
              (all offer free or starter credit tiers with direct domestic access and WebSocket support).
            </p>
          </div>

          <div className="bg-[#14161a] border border-[#2a3140] rounded-lg p-4 space-y-1.5">
            <h3 className="font-semibold text-[#eef1f6]">Option 2 — Render / Koyeb / Railway (Free Global)</h3>
            <p className="text-xs text-[#98a2b3]">
              Push this project to GitHub, connect a new Web Service with:
            </p>
            <pre className="mt-2 bg-[#1e222a] rounded-md p-2.5 text-[11px] font-mono text-[#a6c4ff] overflow-x-auto">
{`Build command: npm install && npm run build
Start command: NODE_ENV=production npx tsx server.ts
Env vars: PORT=3000`}
            </pre>
            <p className="text-[11px] text-[#8d96a8] pt-1">
              Note: Render/Koyeb free tiers are reliable for chat and WebSockets. Mount a persistent disk at{' '}
              <code className="font-mono">/app/data</code> if you want history to survive container restarts.
            </p>
          </div>

          <div className="bg-[#14161a] border border-[#2a3140] rounded-lg p-4 space-y-1.5">
            <h3 className="font-semibold text-[#eef1f6]">Option 3 — LiveKit SFU Voice (Recommended for Iran ↔ Abroad)</h3>
            <p className="text-xs text-[#98a2b3]">
              Mingle natively supports <strong className="text-[#eef1f6]">LiveKit SFU</strong> (with built-in TURN relay
              so voice works even behind strict mobile/carrier NATs). Create a free LiveKit Cloud project (50 GB/mo free,
              no Google dependency) or self-host via Docker, then add these 3 secrets:
            </p>
            <pre className="mt-2 bg-[#1e222a] rounded-md p-2.5 text-[11px] font-mono text-[#a6c4ff] overflow-x-auto">
{`LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=your_api_key
LIVEKIT_API_SECRET=your_api_secret`}
            </pre>
            <p className="text-[11px] text-[#8d96a8] pt-1">
              Without those variables, Mingle automatically falls back to peer-to-peer WebRTC using{' '}
              <code className="font-mono text-[#eef1f6]">stun:stun.cloudflare.com:3478</code> (plus optional{' '}
              <code className="font-mono">VITE_TURN_URL</code>).
            </p>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-[#5b7cfa] hover:bg-[#4969ea] text-white text-xs font-medium cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
