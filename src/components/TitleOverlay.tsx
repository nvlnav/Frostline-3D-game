import { Volume2, VolumeX } from 'lucide-react';
import type { GameMode } from '../game/types';

interface TitleOverlayProps {
  bestScore: number;
  coins: number;
  muted: boolean;
  onStart: (mode: GameMode) => void;
  onOpenShop: () => void;
  onToggleMute: () => void;
}

export function TitleOverlay({
  bestScore,
  coins,
  muted,
  onStart,
  onOpenShop,
  onToggleMute,
}: TitleOverlayProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-7 md:p-10">
      {/* Subtle corner utility controls */}
      <div className="flex items-start justify-between">
        <div className="pointer-events-auto flex flex-col items-start">
          {/* Bespoke inline SVG Frostline crest & lockup */}
          <div className="rounded-xl bg-[#16232e]/88 px-5 py-4 border border-white/14 shadow-xl">
            <svg
              width="272"
              height="62"
              viewBox="0 0 272 62"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-label="Frostline"
              className="block max-w-[74vw] h-auto"
            >
              {/* Stylized alpine ridge + plow blade emblem */}
              <path
                d="M6 46 L22 14 L34 32 L42 20 L56 46 Z"
                fill="#e8f2fc"
                opacity="0.95"
              />
              <path
                d="M22 14 L27 24 L22 21 L18 25 Z"
                fill="#67c6e3"
              />
              <path
                d="M2 46 Q30 39 58 46 L54 54 Q29 48 6 54 Z"
                fill="#f07c24"
              />
              <circle cx="48" cy="14" r="4" fill="#f5b841" />
              {/* Wordmark */}
              <text
                x="69"
                y="40"
                fill="#f4f8fc"
                fontFamily="'Bricolage Grotesque', system-ui, sans-serif"
                fontWeight="800"
                fontSize="36"
                letterSpacing="-0.8"
              >
                Frostline
              </text>
              <line x1="70" y1="50" x2="256" y2="50" stroke="#f07c24" strokeWidth="3" strokeLinecap="round" />
            </svg>
            {(bestScore > 0 || coins > 0) && (
              <div className="mt-2.5 flex items-center gap-3 text-xs text-[#b7cade] font-mono-num">
                <span>Best {bestScore.toLocaleString()}</span>
                <span aria-hidden="true" className="text-white/25">·</span>
                <span className="text-[#f5b841]">${coins.toLocaleString()}</span>
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-lg bg-[#16232e]/88 border border-white/14 text-[#e8f1f8] hover:bg-[#223444] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f07c24]"
        >
          {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </button>
      </div>

      {/* Bottom CTA cluster over open snow foreground */}
      <div className="flex flex-col items-start gap-3">
        <div className="pointer-events-auto flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onStart('shift')}
            className="h-12 px-8 rounded-lg bg-[#f07c24] hover:bg-[#ff8d36] active:scale-[0.98] text-[#141c24] font-display font-bold text-lg tracking-tight shadow-lg transition-all cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Play
          </button>
          <button
            type="button"
            onClick={() => onStart('zen')}
            className="h-12 px-5 rounded-lg bg-[#16232e]/88 hover:bg-[#223444] border border-white/16 text-[#eef4fa] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f07c24]"
          >
            Free Drive
          </button>
          <button
            type="button"
            onClick={onOpenShop}
            className="h-12 px-5 rounded-lg bg-[#16232e]/88 hover:bg-[#223444] border border-white/16 text-[#f5b841] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5b841]"
          >
            Garage Shop
          </button>
        </div>

        <p className="rounded-md bg-[#16232e]/82 px-3 py-1.5 text-xs font-medium text-[#d0dfed] border border-white/10 tracking-wide">
          WASD / Arrows Drive · Space Drift · Shift Boost · E Shop · H Horn
        </p>
      </div>
    </div>
  );
}
