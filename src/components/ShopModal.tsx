import { Check, X } from 'lucide-react';
import { TRUCK_PAINTS, UPGRADE_DEFS, type HudSnapshot, type UpgradeId } from '../game/types';

interface ShopModalProps {
  hud: HudSnapshot;
  onBuyUpgrade: (id: UpgradeId) => void;
  onSelectPaint: (paintId: string) => void;
  onClose: () => void;
}

export function ShopModal({ hud, onBuyUpgrade, onSelectPaint, onClose }: ShopModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0d1720]/70 p-4">
      <div className="animate-modal-in w-full max-w-2xl rounded-2xl bg-[#16232e] border border-white/16 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#f4f8fc] leading-tight">
              Garage Shop
            </h2>
            <p className="text-xs text-[#a8bfd4] mt-0.5">
              Upgrades apply live to your truck and stay saved
            </p>
          </div>
          <div className="flex items-center gap-4">
            <span className="font-mono-num text-lg font-bold text-[#f5b841]">
              ${hud.coins.toLocaleString()}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close garage shop"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/8 hover:bg-white/16 text-[#e8f1f8] transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto px-6 py-5 space-y-6">
          {/* 6 Mechanical upgrades */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {UPGRADE_DEFS.map((def) => {
              const lv = hud.upgrades[def.id];
              const isMax = lv >= def.maxLevel;
              const cost = isMax ? 0 : def.costs[lv - 1];
              const affordable = !isMax && hud.coins >= cost;

              return (
                <div
                  key={def.id}
                  className="flex flex-col justify-between rounded-xl bg-[#1d2e3c] border border-white/10 p-4"
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-base font-bold text-[#f4f8fc]">
                        {def.name}
                      </h3>
                      <span className="font-mono-num text-xs font-semibold text-[#67c6e3]">
                        {def.effectLabel(lv)}
                      </span>
                    </div>
                    <p className="text-xs text-[#a8bfd4] mt-0.5">{def.levelLabels[lv - 1]} · {def.shortDesc}</p>

                    {/* Level segments */}
                    <div className="mt-3 flex items-center gap-1.5">
                      {Array.from({ length: def.maxLevel }).map((_, i) => (
                        <div
                          key={i}
                          className={`h-1.5 flex-1 rounded-full ${
                            i < lv ? 'bg-[#f07c24]' : 'bg-white/12'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!affordable}
                    onClick={() => onBuyUpgrade(def.id)}
                    className={`mt-3.5 h-9 w-full rounded-lg text-xs font-bold font-mono-num transition-colors ${
                      isMax
                        ? 'bg-white/8 text-[#91aac2] cursor-default'
                        : affordable
                          ? 'bg-[#f07c24] hover:bg-[#ff8d36] text-[#141c24] cursor-pointer'
                          : 'bg-white/8 text-[#8299b0] cursor-not-allowed'
                    }`}
                  >
                    {isMax ? 'Max Level' : `Upgrade · $${cost}`}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Paint Swatches */}
          <div>
            <h3 className="text-xs font-semibold text-[#a8bfd4] mb-2.5">
              Truck Paint
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {TRUCK_PAINTS.map((p) => {
                const unlocked = hud.unlockedPaints.includes(p.id);
                const selected = hud.selectedPaint === p.id;
                const canBuy = !unlocked && hud.coins >= p.cost;

                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={!unlocked && !canBuy}
                    onClick={() => onSelectPaint(p.id)}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-2.5 transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#f5b841] bg-[#243849]'
                        : unlocked || canBuy
                          ? 'border-white/10 bg-[#1d2e3c] hover:bg-[#243849]'
                          : 'border-white/6 bg-[#1a2834] opacity-55 cursor-not-allowed'
                    }`}
                  >
                    <div
                      className="flex h-7 w-full items-center justify-center rounded-md border border-white/20"
                      style={{ backgroundColor: p.hex }}
                    >
                      {selected && <Check className="h-4 w-4 text-white drop-shadow" />}
                    </div>
                    <span className="text-[11px] font-semibold text-[#eef4fa] truncate w-full text-center">
                      {p.name}
                    </span>
                    <span className="text-[10px] font-mono-num text-[#f5b841]">
                      {selected ? 'Active' : unlocked ? 'Owned' : `$${p.cost}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-white/10 px-6 py-3.5 bg-[#121e28]">
          <span className="text-xs text-[#9cb4cb]">Press E or Esc to close</span>
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-6 rounded-lg bg-[#f07c24] hover:bg-[#ff8d36] text-[#141c24] font-bold text-sm transition-colors cursor-pointer"
          >
            Back to Road
          </button>
        </div>
      </div>
    </div>
  );
}
