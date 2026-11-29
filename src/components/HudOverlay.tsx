import React, { useState } from 'react';
import type {
  FacilityId,
  GameSnapshot,
  PlatformId,
  SignalId,
  SwitchId,
} from '../game/types';

type DockTab = 'rails' | 'schedule' | 'station';

interface HudOverlayProps {
  snapshot: GameSnapshot;
  dockCollapsed: boolean;
  onToggleDock: () => void;
  activeTab: DockTab;
  onChangeTab: (tab: DockTab) => void;
  onToggleSwitch: (id: SwitchId) => void;
  onToggleSignal: (id: SignalId) => void;
  onSelectPlatform: (id: PlatformId) => void;
  onSetArrival: (id: PlatformId, sec: number) => void;
  onSetDwell: (id: PlatformId, sec: number) => void;
  onToggleHold: (id: PlatformId) => void;
  onToggleBoardingPause: (id: PlatformId) => void;
  onDispatchNow: (id: PlatformId) => void;
  onUpgradePlatform: (id: PlatformId) => void;
  onUpgradeFacility: (id: FacilityId) => void;
  onUnlockOrDeployTrain: (trainId: string) => void;
  onToggleTrainHalt: (trainId: string) => void;
  onSetTrainSpeed: (trainId: string, mult: number) => void;
  onSelectTrain: (trainId: string) => void;
  onResetCamera: () => void;
  onToggleMute: () => void;
  onPause: () => void;
}

const BOARDING_PHASE_FA: Record<string, string> = {
  idle: 'سکو آماده پذیرش',
  alighting: 'در حال پیاده‌شدن مسافران',
  boarding: 'در حال سوارشدن مسافران',
  ready: 'آماده حرکت (منتظر سیگنال)',
  held: 'متوقف با دستور ایستگاه',
};

export const HudOverlay: React.FC<HudOverlayProps> = ({
  snapshot,
  dockCollapsed,
  onToggleDock,
  activeTab,
  onChangeTab,
  onToggleSwitch,
  onToggleSignal,
  onSelectPlatform,
  onSetArrival,
  onSetDwell,
  onToggleHold,
  onToggleBoardingPause,
  onDispatchNow,
  onUpgradePlatform,
  onUpgradeFacility,
  onUnlockOrDeployTrain,
  onToggleTrainHalt,
  onSetTrainSpeed,
  onSelectTrain,
  onResetCamera,
  onToggleMute,
  onPause,
}) => {
  const [showTrainList, setShowTrainList] = useState(false);

  const selectedPlatform =
    snapshot.platforms.find((p) => p.id === snapshot.selectedPlatformId) ??
    snapshot.platforms[0];

  const anyCollisionWarning = snapshot.trains.some((t) => t.collisionWarning);
  const activeTrains = snapshot.trains.filter((t) => t.activeOnTrack);

  return (
    <div
      className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 md:p-4"
      dir="rtl"
    >
      {/* Top Perimeter Bar */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Right (RTL Start): Live Station & Network Metrics */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 sm:gap-3 md:gap-4 px-3 sm:px-4 py-2 rounded-2xl bg-[#FFF8EB] border-2 border-[#EF8A23]/55 shadow-md">
          <div className="flex flex-col">
            <span className="text-[11px] font-bold text-[#8B4A33]/80">سکه</span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-lg md:text-xl font-extrabold text-[#EF8A23] font-mono-num leading-none">
                {Math.round(snapshot.coins)}
              </span>
              <span
                dir="ltr"
                className="text-[11px] font-extrabold text-emerald-700 font-mono-num whitespace-nowrap"
                title="درآمد خودکار ایستگاه در هر ثانیه"
              >
                +{snapshot.incomePerSec.toFixed(1)}/s
              </span>
            </div>
          </div>

          <div className="w-px h-7 bg-[#EF8A23]/25" aria-hidden="true" />

          <div className="flex flex-col">
            <span className="text-[11px] font-bold text-[#8B4A33]/80">
              مسافران (شیفت {snapshot.shift})
            </span>
            <span
              dir="ltr"
              className="text-lg md:text-xl font-extrabold text-[#2B3A78] font-mono-num leading-none"
            >
              {Math.round(snapshot.passengersServed)} / {snapshot.shiftGoalPassengers}
            </span>
          </div>

          <div className="w-px h-7 bg-[#EF8A23]/25" aria-hidden="true" />

          <div className="flex flex-col">
            <span className="text-[11px] font-bold text-[#8B4A33]/80">رضایت</span>
            <span className="text-lg md:text-xl font-extrabold text-emerald-700 font-mono-num leading-none">
              {Math.round(snapshot.satisfaction)}%
            </span>
          </div>

          <div className="w-px h-7 bg-[#EF8A23]/25" aria-hidden="true" />

          <div className="flex flex-col">
            <span className="text-[11px] font-bold text-[#8B4A33]/80">ایمنی شبکه</span>
            <div className="flex items-center gap-1 mt-0.5" aria-label={`ایمنی ${snapshot.safetyHearts} از ${snapshot.maxSafetyHearts}`}>
              {Array.from({ length: snapshot.maxSafetyHearts }).map((_, idx) => (
                <svg
                  key={idx}
                  viewBox="0 0 20 20"
                  className="w-4 h-4"
                  aria-hidden="true"
                >
                  <path
                    d="M10 17.5 L3.2 10.9 C1.4 9.1 1.4 6.2 3.2 4.5 C4.8 3 7.3 3.1 8.9 4.7 L10 5.8 L11.1 4.7 C12.7 3.1 15.2 3 16.8 4.5 C18.6 6.2 18.6 9.1 16.8 10.9 Z"
                    fill={idx < snapshot.safetyHearts ? '#C0262D' : '#EADBC8'}
                    stroke="#4B505E"
                    strokeWidth="1.2"
                  />
                </svg>
              ))}
            </div>
          </div>
        </div>

        {/* Center Top Notice / Collision Alert */}
        {(anyCollisionWarning || snapshot.lastNotice) && (
          <div
            className={`hidden md:flex items-center gap-2 px-4 py-2 rounded-2xl border-2 text-xs font-bold shadow-md ${
              anyCollisionWarning
                ? 'bg-[#C0262D] text-white border-[#7F1D1D]'
                : 'bg-[#FFF8EB] text-[#2B3A78] border-[#EF8A23]/55'
            }`}
          >
            <span>
              {anyCollisionWarning
                ? 'هشدار برخورد قطارها! چراغ سیگنال را قرمز کنید یا سوزن ریل را تغییر دهید'
                : snapshot.lastNotice}
            </span>
          </div>
        )}

        {/* Top-Left (RTL End): Round Utility Icon Controls */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onResetCamera();
            }}
            aria-label="بازنشانی دوربین"
            title="بازنشانی دوربین [C]"
            className="w-10 h-10 flex items-center justify-center rounded-full bg-[#FFF8EB] border-2 border-[#EF8A23]/65 text-[#2B3A78] hover:bg-[#EF8A23] hover:text-white transition-colors cursor-pointer shadow-md"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
              <path d="M3 3v5h5" />
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={snapshot.muted ? 'فعال‌کردن صدا' : 'قطع صدا'}
            title="صدا [M]"
            className="w-10 h-10 flex items-center justify-center rounded-full bg-[#FFF8EB] border-2 border-[#EF8A23]/65 text-[#2B3A78] hover:bg-[#EF8A23] hover:text-white transition-colors cursor-pointer shadow-md"
          >
            {snapshot.muted ? (
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M11 5L6 9H2v6h4l5 4V5z" />
                <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                <path d="M19 5a10 10 0 0 1 0 14" />
              </svg>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="مکث بازی"
            title="مکث [P / Esc]"
            className="w-10 h-10 flex items-center justify-center rounded-full bg-[#EF8A23] border-2 border-[#D46F0F] text-white hover:bg-[#D97706] transition-colors cursor-pointer shadow-md"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" rx="1.2" />
              <rect x="14" y="5" width="4" height="14" rx="1.2" />
            </svg>
          </button>
        </div>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="flex flex-col items-center w-full pointer-events-none">
        {/* Collapse Toggle Handle */}
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleDock();
          }}
          className="pointer-events-auto mb-1 px-5 py-1 rounded-t-2xl bg-[#FFF8EB] border-2 border-b-0 border-[#EF8A23]/55 text-xs font-extrabold text-[#2B3A78] hover:text-[#EF8A23] cursor-pointer shadow-sm"
        >
          {dockCollapsed ? '▲ نمایش پنل کنترل [H]' : '▼ جمع‌کردن پنل [H]'}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full max-w-5xl max-h-[38vh] overflow-y-auto sm:max-h-none sm:overflow-visible rounded-2xl bg-[#FFF8EB] border-2 border-[#EF8A23]/55 shadow-xl p-2.5 md:p-3">
            {/* Dock Navigation Tabs + Active Trains Quick Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-[#EF8A23]/25">
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-1 bg-[#F5E8CE] p-1 rounded-xl w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => onChangeTab('rails')}
                  className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'rails'
                      ? 'bg-[#EF8A23] text-white shadow-sm'
                      : 'text-[#2B3A78] hover:bg-[#FFF8EB]'
                  }`}
                >
                  ریل، سوزن‌ها و سیگنال
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTab('schedule')}
                  className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'schedule'
                      ? 'bg-[#EF8A23] text-white shadow-sm'
                      : 'text-[#2B3A78] hover:bg-[#FFF8EB]'
                  }`}
                >
                  زمان‌بندی و مسافران ایستگاه
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTab('station')}
                  className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'station'
                      ? 'bg-[#EF8A23] text-white shadow-sm'
                      : 'text-[#2B3A78] hover:bg-[#FFF8EB]'
                  }`}
                >
                  امکانات و ناوگان قطارها
                </button>
              </div>

              {/* Compact Active Train Selector & Emergency Stop/Go */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {activeTrains.map((t) => {
                  const selected = snapshot.selectedTrainId === t.id;
                  const halted = t.haltedByPlayer || t.haltedBySignal !== null;
                  return (
                    <div
                      key={t.id}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs ${
                        selected
                          ? 'bg-[#FDE68A] border-[#EF8A23] text-[#2B3A78]'
                          : 'bg-[#FFFDF8] border-[#EF8A23]/30 text-[#2B3A78]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectTrain(t.id)}
                        className="font-extrabold cursor-pointer whitespace-nowrap"
                      >
                        {t.name}
                      </button>
                      <span dir="ltr" className="font-mono-num text-[11px] text-[#8B4A33]">
                        {t.passengersOnBoard}/{t.capacity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleTrainHalt(t.id)}
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-extrabold cursor-pointer whitespace-nowrap ${
                          halted
                            ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                            : 'bg-[#C0262D] text-white hover:bg-[#9F1D23]'
                        }`}
                      >
                        {t.haltedByPlayer ? 'حرکت' : 'توقف'}
                      </button>
                    </div>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setShowTrainList((v) => !v)}
                  className="px-2.5 py-1 rounded-xl bg-[#F5E8CE] hover:bg-[#FDE68A] text-[11px] font-extrabold text-[#2B3A78] cursor-pointer"
                >
                  {showTrainList ? 'بستن سرعت' : 'تنظیم سرعت'}
                </button>
              </div>
            </div>

            {showTrainList && (
              <div className="flex flex-wrap items-center gap-3 pb-2 mb-2 border-b border-[#EF8A23]/25 text-xs">
                {activeTrains.map((t) => (
                  <div key={t.id} className="flex items-center gap-1.5 bg-[#FFFDF8] px-2.5 py-1 rounded-xl border border-[#EF8A23]/30">
                    <span className="font-extrabold text-[#2B3A78]">{t.name}:</span>
                    {[
                      { label: 'کند', mult: 0.65 },
                      { label: 'عادی', mult: 1 },
                      { label: 'سریع', mult: 1.35 },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => onSetTrainSpeed(t.id, opt.mult)}
                        className={`px-2 py-0.5 rounded-lg font-bold cursor-pointer ${
                          Math.abs(t.speedMultiplier - opt.mult) < 0.05
                            ? 'bg-[#EF8A23] text-white'
                            : 'bg-[#F5E8CE] text-[#2B3A78] hover:bg-[#FDE68A]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}

            {/* TAB 1: Track Switches & Red/Green Signals */}
            {activeTab === 'rails' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {/* 4 Track Switches */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-bold text-[#8B4A33]">
                    سوزن‌های ریل (۱ تا ۴ یا کلیک در نقشه)
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {snapshot.switches.map((sw, idx) => {
                      const isMain = sw.branch === 'main';
                      return (
                        <button
                          key={sw.id}
                          type="button"
                          onClick={() => onToggleSwitch(sw.id)}
                          className={`flex flex-col items-start px-2.5 py-1.5 rounded-xl border-2 text-right transition-colors cursor-pointer ${
                            isMain
                              ? 'bg-[#ECFDF5] border-emerald-500 text-[#2B3A78] hover:bg-emerald-100'
                              : 'bg-[#FEF3C7] border-[#EF8A23] text-[#2B3A78] hover:bg-[#FDE68A]'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full text-[11px] font-bold whitespace-nowrap">
                            <span>سوزن {idx + 1}</span>
                            <span className="font-mono-num text-[#8B4A33]">[{idx + 1}]</span>
                          </div>
                          <span className="text-xs font-extrabold mt-0.5 whitespace-nowrap truncate w-full">
                            ← {isMain ? sw.mainLabel : sw.altLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 4 Red/Green Signals */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-bold text-[#8B4A33]">
                    چراغ‌های سیگنال (۵ تا ۸ یا کلیک روی دکل)
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {snapshot.signals.map((sig, idx) => {
                      const isGreen = sig.aspect === 'green';
                      const shortTitle =
                        sig.id === 'R1'
                          ? 'ورودی غرب'
                          : sig.id === 'R2'
                            ? 'خروج سکو ۱'
                            : sig.id === 'R3'
                              ? 'خروج سکو ۲'
                              : 'خروج سکو ۳';
                      return (
                        <button
                          key={sig.id}
                          type="button"
                          onClick={() => onToggleSignal(sig.id)}
                          className={`flex flex-col items-start px-2.5 py-1.5 rounded-xl border-2 text-right transition-colors cursor-pointer ${
                            isGreen
                              ? 'bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-700'
                              : 'bg-[#C0262D] border-[#991B1B] text-white hover:bg-[#A31D24]'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full text-[11px] font-bold opacity-95 whitespace-nowrap">
                            <span>{shortTitle}</span>
                            <span className="font-mono-num">[{idx + 5}]</span>
                          </div>
                          <span className="text-xs font-extrabold mt-0.5 whitespace-nowrap">
                            {isGreen ? 'سبز · آزاد' : 'قرمز · توقف'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: Station Management Panel (Arrival/Departure Times + Passenger Boarding/Alighting) */}
            {activeTab === 'schedule' && (
              <div className="flex flex-col gap-2">
                {/* Platform Selector Row */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {snapshot.platforms.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onSelectPlatform(p.id)}
                        className={`px-3 py-1 rounded-xl border-2 text-xs font-extrabold cursor-pointer transition-colors ${
                          selectedPlatform.id === p.id
                            ? 'bg-[#EF8A23] text-white border-[#D46F0F]'
                            : 'bg-[#FFFDF8] text-[#2B3A78] border-[#EF8A23]/35 hover:bg-[#F5E8CE]'
                        }`}
                      >
                        {p.name} · صف <span className="font-mono-num">{p.queueCount}/{p.maxQueue}</span>
                      </button>
                    ))}
                  </div>

                  <div className="text-xs font-bold text-[#2B3A78]">
                    وضعیت سکو: <span className="text-[#EF8A23]">{BOARDING_PHASE_FA[selectedPlatform.boardingPhase]}</span>
                    {selectedPlatform.currentTrainId && (
                      <span className="mr-2 font-mono-num text-emerald-700">
                        (سوار: {selectedPlatform.passengersBoardedThisStop} · پیاده: {selectedPlatform.passengersAlightedThisStop})
                      </span>
                    )}
                  </div>
                </div>

                {/* Selected Platform Timetable & Boarding Controls */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-2 items-center bg-[#FFFDF8] border-2 border-[#EF8A23]/25 rounded-xl p-2">
                  {/* Arrival Interval */}
                  <div className="flex items-center justify-between gap-2 px-2">
                    <div className="flex flex-col min-w-0">
                      <span className="text-[11px] font-bold text-[#8B4A33]">فاصله ورود مسافر</span>
                      <span className="text-xs font-extrabold text-[#2B3A78] font-mono-num whitespace-nowrap">
                        هر {selectedPlatform.arrivalIntervalSec} ثانیه (بعدی: {Math.ceil(selectedPlatform.nextArrivalCountdown)}ث)
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label="کاهش فاصله ورود"
                        onClick={() => onSetArrival(selectedPlatform.id, selectedPlatform.arrivalIntervalSec - 3)}
                        className="w-7 h-7 rounded-full bg-[#F5E8CE] border border-[#EF8A23]/45 font-bold text-[#2B3A78] hover:bg-[#EF8A23] hover:text-white cursor-pointer"
                      >
                        -
                      </button>
                      <button
                        type="button"
                        aria-label="افزایش فاصله ورود"
                        onClick={() => onSetArrival(selectedPlatform.id, selectedPlatform.arrivalIntervalSec + 3)}
                        className="w-7 h-7 rounded-full bg-[#F5E8CE] border border-[#EF8A23]/45 font-bold text-[#2B3A78] hover:bg-[#EF8A23] hover:text-white cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Departure Dwell Time */}
                  <div className="flex items-center justify-between gap-2 px-2 md:border-r md:border-[#EF8A23]/25">
                    <div className="flex flex-col min-w-0">
                      <span className="text-[11px] font-bold text-[#8B4A33]">زمان توقف و خروج</span>
                      <span className="text-xs font-extrabold text-[#2B3A78] font-mono-num whitespace-nowrap">
                        {selectedPlatform.dwellDurationSec} ثانیه
                        {selectedPlatform.dwellTimer > 0 && ` (مانده: ${selectedPlatform.dwellTimer.toFixed(1)}ث)`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="کاهش زمان توقف"
                        onClick={() => onSetDwell(selectedPlatform.id, selectedPlatform.dwellDurationSec - 2)}
                        className="w-7 h-7 rounded-full bg-[#F5E8CE] border border-[#EF8A23]/45 font-bold text-[#2B3A78] hover:bg-[#EF8A23] hover:text-white cursor-pointer"
                      >
                        -
                      </button>
                      <button
                        type="button"
                        aria-label="افزایش زمان توقف"
                        onClick={() => onSetDwell(selectedPlatform.id, selectedPlatform.dwellDurationSec + 2)}
                        className="w-7 h-7 rounded-full bg-[#F5E8CE] border border-[#EF8A23]/45 font-bold text-[#2B3A78] hover:bg-[#EF8A23] hover:text-white cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Boarding & Departure Hold Controls */}
                  <div className="flex items-center gap-1.5 md:col-span-2 justify-end flex-wrap">
                    <button
                      type="button"
                      onClick={() => onToggleBoardingPause(selectedPlatform.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                        selectedPlatform.boardingPaused
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                          : 'bg-[#EF8A23] text-white hover:bg-[#D97706]'
                      }`}
                    >
                      {selectedPlatform.boardingPaused ? 'ادامه مسافرگیری' : 'توقف مسافرگیری'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleHold(selectedPlatform.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                        selectedPlatform.holdDeparture
                          ? 'bg-[#C0262D] text-white hover:bg-[#9F1D23]'
                          : 'bg-[#FFF8EB] border border-[#EF8A23]/45 text-[#2B3A78] hover:bg-[#F5E8CE]'
                      }`}
                    >
                      {selectedPlatform.holdDeparture ? 'لغو نگهداری خروج' : 'نگهداری در سکو'}
                    </button>

                    <button
                      type="button"
                      onClick={() => onDispatchNow(selectedPlatform.id)}
                      className="px-3 py-1.5 rounded-xl bg-[#2B3A78] hover:bg-[#1E2A5E] text-white text-xs font-extrabold cursor-pointer transition-colors"
                    >
                      اعزام فوری
                    </button>

                    <button
                      type="button"
                      disabled={selectedPlatform.level >= 4 || snapshot.coins < 110 * selectedPlatform.level}
                      onClick={() => onUpgradePlatform(selectedPlatform.id)}
                      className="px-3 py-1.5 rounded-xl bg-[#EF8A23] hover:bg-[#D97706] disabled:bg-[#E5D5B8] text-white disabled:text-[#8B4A33]/60 text-xs font-extrabold cursor-pointer disabled:cursor-not-allowed transition-colors font-mono-num"
                    >
                      {selectedPlatform.level >= 4
                        ? 'سکو حداکثر'
                        : `ارتقای سکو (${110 * selectedPlatform.level} سکه)`}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: Station Facilities & Train Fleet Expansion */}
            {activeTab === 'station' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {/* Station Facilities */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {snapshot.facilities.map((fac) => {
                    const maxed = fac.level >= fac.maxLevel;
                    const canBuy = !maxed && snapshot.coins >= fac.upgradeCost;
                    const isSelected = snapshot.selectedFacilityId === fac.id;
                    return (
                      <button
                        key={fac.id}
                        type="button"
                        disabled={!canBuy}
                        onClick={() => onUpgradeFacility(fac.id)}
                        className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border-2 text-right cursor-pointer disabled:cursor-not-allowed transition-colors ${
                          isSelected
                            ? 'border-[#EF8A23] bg-[#FEF3C7]'
                            : 'border-[#EF8A23]/30 bg-[#FFFDF8] hover:bg-[#FEF3C7]/70'
                        } disabled:opacity-60`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-[#2B3A78] truncate">
                            {fac.name} (سطح {fac.level})
                          </div>
                          <div className="text-[11px] text-[#8B4A33] truncate">{fac.subtitle}</div>
                        </div>
                        <span className="shrink-0 px-2.5 py-1 rounded-xl bg-[#EF8A23] text-white text-[11px] font-extrabold font-mono-num">
                          {maxed ? 'تکمیل' : `${fac.upgradeCost} سکه`}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Train Fleet Purchase / Deploy */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {snapshot.trains.map((t) => {
                    const readyToDeploy = t.unlocked && !t.activeOnTrack;
                    const canUnlock = !t.unlocked && snapshot.coins >= t.unlockCost;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={t.activeOnTrack || (!t.unlocked && !canUnlock)}
                        onClick={() => onUnlockOrDeployTrain(t.id)}
                        className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border-2 border-[#EF8A23]/30 bg-[#FFFDF8] hover:bg-[#FEF3C7]/70 disabled:opacity-65 text-right cursor-pointer disabled:cursor-not-allowed transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-[#2B3A78] truncate">{t.name}</div>
                          <div className="text-[11px] text-[#8B4A33] font-mono-num whitespace-nowrap">
                            ظرفیت {t.capacity} · سرعت {Math.round(t.baseSpeed)}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 px-2.5 py-1 rounded-xl text-[11px] font-extrabold font-mono-num ${
                            t.activeOnTrack
                              ? 'bg-emerald-100 text-emerald-800'
                              : readyToDeploy
                                ? 'bg-[#2B3A78] text-white'
                                : 'bg-[#EF8A23] text-white'
                          }`}
                        >
                          {t.activeOnTrack
                            ? 'فعال روی ریل'
                            : readyToDeploy
                              ? 'اعزام به ریل'
                              : `${t.unlockCost} سکه`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
