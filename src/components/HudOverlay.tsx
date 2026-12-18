import { useEffect, useRef } from 'react';
import { Pause, Volume2, VolumeX, Wrench } from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface HudOverlayProps {
  hud: HudSnapshot;
  onAttachMinimap: (canvas: HTMLCanvasElement | null) => void;
  onOpenShop: () => void;
  onPause: () => void;
  onToggleMute: () => void;
  onTouchKey: (code: string, down: boolean) => void;
}

function formatTime(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export function HudOverlay({
  hud,
  onAttachMinimap,
  onOpenShop,
  onPause,
  onToggleMute,
  onTouchKey,
}: HudOverlayProps) {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    onAttachMinimap(minimapRef.current);
    return () => onAttachMinimap(null);
  }, [onAttachMinimap]);

  const urgent = hud.mode === 'shift' && hud.timeRemaining <= 15;
  const pct = Math.min(100, Math.round(hud.snowClearedPct));
  const showCombo = hud.driftCombo >= 2 || hud.driftBankValue >= 4;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Floating world-space popups */}
      {hud.popups.map((p) => {
        const tone =
          p.color === 'gold'
            ? 'text-[#ffd05b]'
            : p.color === 'cyan'
              ? 'text-[#7cd8f5]'
              : p.color === 'amber'
                ? 'text-[#ff9c42]'
                : 'text-[#ffffff]';
        return (
          <div
            key={p.id}
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
            className="animate-float-pop absolute flex flex-col items-center pointer-events-none"
          >
            <span
              className={`font-display text-lg font-extrabold tracking-tight whitespace-nowrap ${tone}`}
              style={{ textShadow: '0 2px 6px rgba(10, 18, 26, 0.9)' }}
            >
              {p.text}
            </span>
            {p.subText && (
              <span
                className="text-xs font-bold text-[#f4f8fc] whitespace-nowrap"
                style={{ textShadow: '0 1px 4px rgba(10, 18, 26, 0.95)' }}
              >
                {p.subText}
              </span>
            )}
          </div>
        );
      })}

      {/* Top perimeter HUD row */}
      <div className="flex items-start justify-between p-4 md:p-5 gap-3">
        {/* Top-Left: Progress & Wallet */}
        <div className="rounded-xl bg-[#16232e]/90 border border-white/14 px-4 py-3 shadow-lg min-w-[205px]">
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-xs font-semibold text-[#a8bfd4]">
              {hud.mode === 'zen' ? 'Free Drive' : `Shift ${hud.shift}`}
            </span>
            <span className="font-mono-num text-sm font-bold text-[#f5b841]">
              ${hud.coins.toLocaleString()}
            </span>
          </div>

          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="font-display text-xl font-bold text-[#f4f8fc] font-mono-num leading-none">
              {pct}%
            </span>
            <span className="text-[11px] font-medium text-[#a8bfd4] font-mono-num">
              {hud.mode === 'zen'
                ? `${hud.drivewaysCleared}/${hud.drivewaysTotal} yards`
                : `Goal ${hud.targetPct}%`}
            </span>
          </div>

          <div className="relative mt-2 h-2 w-full overflow-hidden rounded-full bg-white/12">
            <div
              className="h-full rounded-full bg-[#f07c24] transition-all duration-150"
              style={{ width: `${pct}%` }}
            />
            {hud.mode === 'shift' && (
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-[#f4f8fc]"
                style={{ left: `${hud.targetPct}%` }}
              />
            )}
          </div>
        </div>

        {/* Top-Center: Timer (Shift mode) or Squall alert */}
        <div className="flex flex-col items-center gap-2">
          {hud.mode === 'shift' && (
            <div
              className={`rounded-xl border px-5 py-2 shadow-lg transition-colors ${
                urgent
                  ? 'bg-[#6b1f1c]/95 border-[#ff7b72]/60 text-[#ffd9d6]'
                  : 'bg-[#16232e]/90 border-white/14 text-[#f4f8fc]'
              }`}
            >
              <span className="font-mono-num text-2xl font-bold tracking-tight">
                {formatTime(hud.timeRemaining)}
              </span>
            </div>
          )}
          {hud.squallActive && (
            <div className="rounded-md bg-[#1d3f54]/92 border border-[#7cd8f5]/40 px-3 py-1 text-xs font-semibold text-[#c9f0ff]">
              Snow Squall
            </div>
          )}
        </div>

        {/* Top-Right: Actions & Drift Combo */}
        <div className="flex flex-col items-end gap-2.5">
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenShop}
              aria-label="Open garage shop"
              className={`relative flex h-10 items-center gap-2 rounded-lg border px-3.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f5b841] ${
                hud.canQuickBuy
                  ? 'bg-[#f5b841] border-[#ffe08a] text-[#16222c] hover:bg-[#ffc959]'
                  : 'bg-[#16232e]/90 border-white/14 text-[#e8f1f8] hover:bg-[#223444]'
              }`}
            >
              <Wrench className="h-4 w-4" />
              <span>Shop</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={hud.muted ? 'Unmute sound' : 'Mute sound'}
              className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#16232e]/90 border border-white/14 text-[#e8f1f8] hover:bg-[#223444] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f07c24]"
            >
              {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onPause}
              aria-label="Pause game"
              className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#16232e]/90 border border-white/14 text-[#e8f1f8] hover:bg-[#223444] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f07c24]"
            >
              <Pause className="h-4 w-4" />
            </button>
          </div>

          {showCombo && (
            <div className="rounded-xl bg-[#16232e]/92 border border-[#67c6e3]/50 px-3.5 py-2 shadow-lg min-w-[132px]">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-lg font-extrabold text-[#67c6e3] font-mono-num leading-none">
                  ×{hud.driftCombo}
                </span>
                <span className="font-mono-num text-xs font-bold text-[#f5b841]">
                  +${Math.round(hud.driftBankValue * hud.driftCombo * 0.72)}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-[#67c6e3] transition-all duration-75"
                  style={{ width: `${Math.round(hud.driftGracePct * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom perimeter HUD row */}
      <div className="fixed bottom-4 left-4 right-4 md:bottom-5 md:left-5 md:right-5 flex items-end justify-between">
        {/* Bottom-Left: Village Mini-Map */}
        <div className="hidden sm:flex flex-col rounded-xl bg-[#16232e]/90 border border-white/14 p-1.5 shadow-lg">
          <canvas
            ref={minimapRef}
            width={116}
            height={116}
            className="rounded-lg block"
          />
          <div className="mt-1 flex items-center justify-between px-1 text-[10px] font-medium text-[#a8bfd4] font-mono-num">
            <span>{hud.drivewaysCleared}/{hud.drivewaysTotal} yards</span>
            <span>{hud.score.toLocaleString()}</span>
          </div>
        </div>

        {/* Touch controls strictly on narrow touch viewports */}
        <div className="pointer-events-auto flex sm:hidden items-center gap-2">
          <button
            type="button"
            onPointerDown={() => onTouchKey('KeyA', true)}
            onPointerUp={() => onTouchKey('KeyA', false)}
            onPointerLeave={() => onTouchKey('KeyA', false)}
            className="h-12 w-12 rounded-lg bg-[#16232e]/90 border border-white/18 text-white font-bold text-lg"
          >
            ‹
          </button>
          <button
            type="button"
            onPointerDown={() => onTouchKey('KeyD', true)}
            onPointerUp={() => onTouchKey('KeyD', false)}
            onPointerLeave={() => onTouchKey('KeyD', false)}
            className="h-12 w-12 rounded-lg bg-[#16232e]/90 border border-white/18 text-white font-bold text-lg"
          >
            ›
          </button>
        </div>

        {/* Bottom-Right: Speed & Boost gauge */}
        <div className="flex items-end gap-2">
          <div className="pointer-events-auto flex sm:hidden items-center gap-1.5">
            <button
              type="button"
              onPointerDown={() => onTouchKey('Space', true)}
              onPointerUp={() => onTouchKey('Space', false)}
              onPointerLeave={() => onTouchKey('Space', false)}
              className="h-12 px-3 rounded-lg bg-[#1d3f54]/92 border border-[#67c6e3]/40 text-[#d8f5ff] font-semibold text-xs"
            >
              Drift
            </button>
            <button
              type="button"
              onPointerDown={() => onTouchKey('KeyW', true)}
              onPointerUp={() => onTouchKey('KeyW', false)}
              onPointerLeave={() => onTouchKey('KeyW', false)}
              className="h-12 px-4 rounded-lg bg-[#f07c24] text-[#141c24] font-bold text-xs"
            >
              Go
            </button>
          </div>

          <div className="rounded-xl bg-[#16232e]/90 border border-white/14 px-4 py-2.5 shadow-lg min-w-[144px]">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-mono-num text-xl font-bold text-[#f4f8fc] leading-none">
                {hud.speedKmh}
              </span>
              <span className="text-[11px] font-medium text-[#a8bfd4]">km/h</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-[10px] font-semibold text-[#a8bfd4]">
              <span>Boost</span>
              <span className="font-mono-num text-[#67c6e3]">
                {Math.round(hud.boostCharge * 100)}%
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className={`h-full rounded-full transition-all duration-75 ${
                  hud.isBoosting ? 'bg-[#ff9c42]' : 'bg-[#67c6e3]'
                }`}
                style={{ width: `${Math.round(hud.boostCharge * 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
