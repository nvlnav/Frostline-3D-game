import type { HudSnapshot } from '../game/types';

interface EndModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onNextShift: () => void;
  onRetry: () => void;
  onOpenShop: () => void;
  onTitle: () => void;
}

export function EndModal({
  hud,
  onResume,
  onNextShift,
  onRetry,
  onOpenShop,
  onTitle,
}: EndModalProps) {
  const isPause = hud.phase === 'paused';
  const isVictory = hud.phase === 'victory';

  const heading = isPause
    ? 'Paused'
    : isVictory
      ? `Shift ${hud.shift} Clear`
      : 'Shift Ended';

  const subheading = isPause
    ? 'Take a breather by the fire'
    : isVictory
      ? hud.bonusPerfect
        ? 'Spotless roads — Perfect Clear bonus awarded!'
        : 'Town streets are safe and ready for morning traffic'
      : `Cleared ${Math.round(hud.snowClearedPct)}% of the ${hud.targetPct}% goal`;

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#0d1720]/66 p-4">
      <div className="animate-modal-in w-full max-w-md rounded-2xl bg-[#16232e] border border-white/16 p-6 shadow-2xl">
        <h2 className="font-display text-3xl font-bold text-[#f4f8fc] leading-tight">
          {heading}
        </h2>
        <p className="mt-1 text-sm text-[#a8bfd4]">{subheading}</p>

        <div className="mt-5 grid grid-cols-2 gap-3 border-y border-white/10 py-4">
          <div>
            <div className="text-xs text-[#a8bfd4]">Snow Cleared</div>
            <div className="font-mono-num text-xl font-bold text-[#f4f8fc]">
              {Math.round(hud.snowClearedPct)}%
            </div>
          </div>
          <div>
            <div className="text-xs text-[#a8bfd4]">Coins Earned</div>
            <div className="font-mono-num text-xl font-bold text-[#f5b841]">
              +${hud.shiftCoins.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#a8bfd4]">Best Drift Combo</div>
            <div className="font-mono-num text-xl font-bold text-[#67c6e3]">
              ×{hud.maxCombo}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#a8bfd4]">Score</div>
            <div className="font-mono-num text-xl font-bold text-[#f4f8fc]">
              {hud.score.toLocaleString()}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          {isPause && (
            <button
              type="button"
              onClick={onResume}
              className="h-11 w-full rounded-lg bg-[#f07c24] hover:bg-[#ff8d36] text-[#141c24] font-display font-bold text-base transition-colors cursor-pointer"
            >
              Resume Driving
            </button>
          )}

          {isVictory && (
            <button
              type="button"
              onClick={onNextShift}
              className="h-11 w-full rounded-lg bg-[#f07c24] hover:bg-[#ff8d36] text-[#141c24] font-display font-bold text-base transition-colors cursor-pointer"
            >
              Start Shift {hud.shift + 1}
            </button>
          )}

          {!isPause && !isVictory && (
            <button
              type="button"
              onClick={onRetry}
              className="h-11 w-full rounded-lg bg-[#f07c24] hover:bg-[#ff8d36] text-[#141c24] font-display font-bold text-base transition-colors cursor-pointer"
            >
              Retry Shift {hud.shift}
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenShop}
              className="h-10 rounded-lg bg-[#1f3242] hover:bg-[#2a4256] border border-white/12 text-[#f5b841] font-semibold text-sm transition-colors cursor-pointer"
            >
              Garage Shop
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="h-10 rounded-lg bg-[#1f3242] hover:bg-[#2a4256] border border-white/12 text-[#e8f1f8] font-semibold text-sm transition-colors cursor-pointer"
            >
              Title Screen
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
