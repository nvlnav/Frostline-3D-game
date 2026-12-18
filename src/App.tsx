/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { EndModal } from './components/EndModal';
import { HudOverlay } from './components/HudOverlay';
import { ShopModal } from './components/ShopModal';
import { TitleOverlay } from './components/TitleOverlay';
import { FrostlineEngine } from './game/engine';
import { DEFAULT_UPGRADES } from './game/storage';
import type { GameMode, HudSnapshot, UpgradeId } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  mode: 'shift',
  shift: 1,
  timeRemaining: 95,
  snowClearedPct: 0,
  targetPct: 82,
  score: 0,
  coins: 0,
  shiftCoins: 0,
  speedKmh: 0,
  boostCharge: 0.7,
  isBoosting: false,
  isDrifting: false,
  driftCombo: 1,
  driftBankValue: 0,
  driftGracePct: 0,
  drivewaysCleared: 0,
  drivewaysTotal: 5,
  maxCombo: 1,
  bestScore: 0,
  upgrades: { ...DEFAULT_UPGRADES },
  selectedPaint: 'amber',
  unlockedPaints: ['amber'],
  muted: false,
  squallActive: false,
  canQuickBuy: false,
  popups: [],
  bonusPerfect: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FrostlineEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const engine = new FrostlineEngine(mount, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback((mode: GameMode) => {
    engineRef.current?.startGame(mode, 1);
  }, []);

  const handleAttachMinimap = useCallback((canvas: HTMLCanvasElement | null) => {
    engineRef.current?.attachMinimap(canvas);
  }, []);

  const handleOpenShop = useCallback(() => {
    engineRef.current?.openShop();
  }, []);

  const handleCloseShop = useCallback(() => {
    engineRef.current?.closeShop();
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.setPaused(true);
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.setPaused(false);
  }, []);

  const handleNextShift = useCallback(() => {
    engineRef.current?.nextShift();
  }, []);

  const handleRetry = useCallback(() => {
    engineRef.current?.retryShift();
  }, []);

  const handleTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleBuyUpgrade = useCallback((id: UpgradeId) => {
    engineRef.current?.buyUpgrade(id);
  }, []);

  const handleSelectPaint = useCallback((paintId: string) => {
    engineRef.current?.selectPaint(paintId);
  }, []);

  const handleTouchKey = useCallback((code: string, down: boolean) => {
    engineRef.current?.triggerTouchKey(code, down);
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#d6e6f5]">
      {/* Isolated full-bleed WebGL canvas mount */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {hud.phase === 'title' && (
        <TitleOverlay
          bestScore={hud.bestScore}
          coins={hud.coins}
          muted={hud.muted}
          onStart={handleStart}
          onOpenShop={handleOpenShop}
          onToggleMute={handleToggleMute}
        />
      )}

      {hud.phase === 'playing' && (
        <HudOverlay
          hud={hud}
          onAttachMinimap={handleAttachMinimap}
          onOpenShop={handleOpenShop}
          onPause={handlePause}
          onToggleMute={handleToggleMute}
          onTouchKey={handleTouchKey}
        />
      )}

      {(hud.phase === 'paused' || hud.phase === 'victory' || hud.phase === 'gameover') && (
        <EndModal
          hud={hud}
          onResume={handleResume}
          onNextShift={handleNextShift}
          onRetry={handleRetry}
          onOpenShop={handleOpenShop}
          onTitle={handleTitle}
        />
      )}

      {hud.phase === 'shop' && (
        <ShopModal
          hud={hud}
          onBuyUpgrade={handleBuyUpgrade}
          onSelectPaint={handleSelectPaint}
          onClose={handleCloseShop}
        />
      )}
    </div>
  );
}
