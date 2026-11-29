import { useCallback, useEffect, useRef, useState } from 'react';
import { HudOverlay } from './components/HudOverlay';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import { RailwaySceneController } from './game/RailwayScene';
import { createInitialSimulation } from './game/railwayNetwork';
import type { GameSnapshot, SignalId, SwitchId } from './game/types';

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<RailwaySceneController | null>(null);

  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [snapshot, setSnapshot] = useState<GameSnapshot>(() => {
    const initial = createInitialSimulation(1);
    initial.phase = autostart ? 'playing' : 'title';
    return initial;
  });

  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<'rails' | 'schedule' | 'station'>('rails');

  useEffect(() => {
    document.body.dataset.state = snapshot.phase;
  }, [snapshot.phase]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const controller = new RailwaySceneController(
      container,
      {
        onSnapshot: (snap) => setSnapshot(snap),
        onSelectContext: (kind) => {
          setDockCollapsed(false);
          if (kind === 'platform') setActiveTab('schedule');
          else if (kind === 'facility') setActiveTab('station');
          else if (kind === 'switch' || kind === 'signal' || kind === 'train') setActiveTab('rails');
        },
      },
      autostart ? 'playing' : 'title'
    );
    controllerRef.current = controller;

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, [autostart]);

  const handleStart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    controllerRef.current?.startGame();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const ctrl = controllerRef.current;
      if (!ctrl) return;

      if (snapshot.phase === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStart();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        if (snapshot.phase === 'playing') ctrl.setPhase('paused');
        else if (snapshot.phase === 'paused') ctrl.setPhase('playing');
        return;
      }

      if (snapshot.phase !== 'playing') return;

      const switchMap: Record<string, SwitchId> = {
        Digit1: 'S1',
        Digit2: 'S2',
        Digit3: 'S3',
        Digit4: 'S4',
      };
      if (switchMap[e.code]) {
        e.preventDefault();
        ctrl.toggleSwitch(switchMap[e.code]);
        return;
      }

      const signalMap: Record<string, SignalId> = {
        Digit5: 'R1',
        Digit6: 'R2',
        Digit7: 'R3',
        Digit8: 'R4',
      };
      if (signalMap[e.code]) {
        e.preventDefault();
        ctrl.toggleSignal(signalMap[e.code]);
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        const targetId = snapshot.selectedTrainId ?? snapshot.trains.find((t) => t.activeOnTrack)?.id;
        if (targetId) ctrl.toggleTrainHalt(targetId);
      } else if (e.code === 'KeyH') {
        e.preventDefault();
        setDockCollapsed((v) => !v);
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        ctrl.toggleMute();
      } else if (e.code === 'KeyC') {
        e.preventDefault();
        ctrl.resetCamera();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [snapshot.phase, snapshot.selectedTrainId, snapshot.trains, handleStart]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#d9eef5]">
      {/* Isolated WebGL Canvas Mount */}
      <div
        ref={mountRef}
        data-testid="railway-canvas-container"
        className="absolute inset-0 w-full h-full"
      />

      {snapshot.phase === 'title' && <TitleOverlay onStart={handleStart} />}

      {snapshot.phase === 'playing' && (
        <HudOverlay
          snapshot={snapshot}
          dockCollapsed={dockCollapsed}
          onToggleDock={() => setDockCollapsed((v) => !v)}
          activeTab={activeTab}
          onChangeTab={setActiveTab}
          onToggleSwitch={(id) => controllerRef.current?.toggleSwitch(id)}
          onToggleSignal={(id) => controllerRef.current?.toggleSignal(id)}
          onSelectPlatform={(id) => controllerRef.current?.selectPlatform(id)}
          onSetArrival={(id, sec) => controllerRef.current?.setPlatformArrival(id, sec)}
          onSetDwell={(id, sec) => controllerRef.current?.setPlatformDwell(id, sec)}
          onToggleHold={(id) => controllerRef.current?.toggleHoldDeparture(id)}
          onToggleBoardingPause={(id) => controllerRef.current?.toggleBoardingPause(id)}
          onDispatchNow={(id) => controllerRef.current?.dispatchNow(id)}
          onUpgradePlatform={(id) => controllerRef.current?.upgradePlatform(id)}
          onUpgradeFacility={(id) => controllerRef.current?.upgradeFacility(id)}
          onUnlockOrDeployTrain={(id) => controllerRef.current?.unlockOrDeployTrain(id)}
          onToggleTrainHalt={(id) => controllerRef.current?.toggleTrainHalt(id)}
          onSetTrainSpeed={(id, mult) => controllerRef.current?.setTrainSpeedMultiplier(id, mult)}
          onSelectTrain={(id) => controllerRef.current?.selectTrain(id)}
          onResetCamera={() => controllerRef.current?.resetCamera()}
          onToggleMute={() => controllerRef.current?.toggleMute()}
          onPause={() => controllerRef.current?.setPhase('paused')}
        />
      )}

      <StatusModal
        snapshot={snapshot}
        onResume={() => controllerRef.current?.setPhase('playing')}
        onNextShift={() => controllerRef.current?.nextShift()}
        onRestart={() => controllerRef.current?.restartGame()}
        onBackToTitle={() => controllerRef.current?.setPhase('title')}
      />
    </main>
  );
}

export default App;
