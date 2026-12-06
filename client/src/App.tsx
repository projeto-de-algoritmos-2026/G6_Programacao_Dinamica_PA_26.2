import React, { useEffect, useRef } from 'react';
import { GameEngine } from './engine/GameEngine.js';
import { useGameStore } from './store/gameStore.js';
import { HudOverlay } from './ui/HudOverlay.js';
import { InventoryScannerModal } from './ui/InventoryScannerModal.js';
import { LobbyStashScreen } from './ui/LobbyStashScreen.js';
import { PostRaidReport } from './ui/PostRaidReport.js';

export const App: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const {
    screen,
    scannerOpen,
    stash,
    setScreen,
    setScannerOpen,
    setDpInspectorOpen,
    setRaidReport,
    setPs1Settings,
    setAudioSettings,
    toggleMute,
    masterVolume,
    audioMuted,
  } = useGameStore();

  useEffect(() => {
    if (!containerRef.current) return;
    const engine = new GameEngine(containerRef.current);
    engineRef.current = engine;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyM' && !e.repeat) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        const nextMuted = !useGameStore.getState().audioMuted;
        const vol = useGameStore.getState().masterVolume;
        useGameStore.getState().setAudioSettings(vol, nextMuted);
        engineRef.current?.applyAudioSettings(vol, nextMuted);
      }
    };
    const onFirstGesture = () => {
      engineRef.current?.unlockAudio();
      window.removeEventListener('pointerdown', onFirstGesture);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onFirstGesture);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onFirstGesture);
      engine.disconnect();
      engineRef.current = null;
    };
  }, []);

  const handleStartRaid = async (soloMode: boolean) => {
    if (!containerRef.current) return;
    if (!engineRef.current) {
      engineRef.current = new GameEngine(containerRef.current);
    }
    await engineRef.current.connect(
      stash.nickname || 'Explorer',
      stash.suitColor || '#eab308',
      soloMode,
    );
  };

  const handleBackToLobby = () => {
    engineRef.current?.disconnect();
    if (containerRef.current) {
      engineRef.current = new GameEngine(containerRef.current);
    }
    setRaidReport(null);
    setScannerOpen(false);
    setDpInspectorOpen(false);
    setScreen('lobby');
  };

  const handleChangeVideo = (scale: number, vertexSnap: boolean) => {
    setPs1Settings(scale, vertexSnap);
    engineRef.current?.applyVideoSettings(scale, vertexSnap);
  };

  const handleChangeAudio = (volume: number, muted: boolean) => {
    setAudioSettings(volume, muted);
    engineRef.current?.applyAudioSettings(volume, muted);
  };

  const handleToggleMute = () => {
    toggleMute();
    engineRef.current?.applyAudioSettings(masterVolume, !audioMuted);
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-black">
      <div ref={containerRef} className="w-full h-full" />

      {screen === 'lobby' && (
        <LobbyStashScreen
          onStartRaid={handleStartRaid}
          onChangeVideo={handleChangeVideo}
          onChangeAudio={handleChangeAudio}
        />
      )}

      {screen === 'playing' && (
        <HudOverlay
          onRequestLock={() => engineRef.current?.requestLock()}
          onOpenScanner={() => setScannerOpen(true)}
          onToggleMute={handleToggleMute}
        />
      )}

      {screen === 'playing' && scannerOpen && (
        <InventoryScannerModal
          onOptimize={() => engineRef.current?.optimizeKnapsackNow()}
          onDropItem={(id) => engineRef.current?.dropBackpackItem(id)}
          onActivateSprite={(id) => engineRef.current?.activateSpriteById(id)}
          onClose={() => {
            setScannerOpen(false);
            setDpInspectorOpen(false);
            engineRef.current?.requestLock();
          }}
        />
      )}

      {screen === 'report' && <PostRaidReport onBackToLobby={handleBackToLobby} />}
    </div>
  );
};
