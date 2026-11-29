import React from 'react';
import type { GameSnapshot } from '../game/types';

interface StatusModalProps {
  snapshot: GameSnapshot;
  onResume: () => void;
  onNextShift: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  snapshot,
  onResume,
  onNextShift,
  onRestart,
  onBackToTitle,
}) => {
  if (snapshot.phase !== 'paused' && snapshot.phase !== 'gameover') {
    return null;
  }

  const isVictory = snapshot.phase === 'gameover' && snapshot.outcome === 'victory';
  const isDefeat = snapshot.phase === 'gameover' && snapshot.outcome === 'defeat';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#2B3A78]/35"
      dir="rtl"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#FFF8EB] border-2 border-[#EF8A23]/65 shadow-2xl p-6 text-right">
        <h2 className="text-2xl font-extrabold text-[#2B3A78] mb-1">
          {isVictory
            ? `شیفت ${snapshot.shift} با موفقیت تکمیل شد`
            : isDefeat
              ? 'پایان شیفت · اختلال ایمنی شبکه'
              : 'توقف موقت بازی'}
        </h2>
        <p className="text-sm font-medium text-[#8B4A33] mb-5">
          {isVictory
            ? 'تمام مسافران هدف این شیفت با زمان‌بندی دقیق جابه‌جا شدند.'
            : isDefeat
              ? 'برخوردهای مکرر در ریل‌ها ایمنی ایستگاه را به صفر رساند.'
              : 'شبیه‌سازی ریل‌ها و ایستگاه موقتاً متوقف شده است.'}
        </p>

        {/* Stat Tiles */}
        <div className="grid grid-cols-3 gap-2.5 mb-6">
          <div className="rounded-xl bg-[#FFFDF8] p-3 border-2 border-[#EF8A23]/30">
            <div className="text-[11px] font-bold text-[#8B4A33]">مسافران</div>
            <div className="text-lg font-extrabold text-[#2B3A78] font-mono-num">
              {Math.round(snapshot.passengersServed)}
            </div>
          </div>
          <div className="rounded-xl bg-[#FEF3C7] p-3 border-2 border-[#EF8A23]/45">
            <div className="text-[11px] font-bold text-[#8B4A33]">سکه</div>
            <div className="text-lg font-extrabold text-[#EF8A23] font-mono-num">
              {Math.round(snapshot.coins)}
            </div>
          </div>
          <div className="rounded-xl bg-emerald-50 p-3 border-2 border-emerald-300">
            <div className="text-[11px] font-bold text-emerald-800">رضایت</div>
            <div className="text-lg font-extrabold text-emerald-700 font-mono-num">
              {Math.round(snapshot.satisfaction)}%
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          {snapshot.phase === 'paused' && (
            <button
              type="button"
              onClick={onResume}
              className="w-full py-2.5 px-5 rounded-xl bg-[#EF8A23] hover:bg-[#D97706] text-white font-extrabold text-sm cursor-pointer transition-colors"
            >
              ادامه مدیریت
            </button>
          )}

          {isVictory && (
            <button
              type="button"
              data-start="true"
              onClick={onNextShift}
              className="w-full py-2.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm cursor-pointer transition-colors"
            >
              شروع شیفت {snapshot.shift + 1}
            </button>
          )}

          <button
            type="button"
            data-start={isDefeat ? 'true' : undefined}
            onClick={onRestart}
            className="w-full py-2.5 px-5 rounded-xl bg-[#2B3A78] hover:bg-[#1E2A5E] text-white font-extrabold text-sm cursor-pointer transition-colors"
          >
            شروع مجدد از ابتدا
          </button>

          <button
            type="button"
            onClick={onBackToTitle}
            className="w-full py-2 px-5 rounded-xl bg-[#F5E8CE] hover:bg-[#FDE68A] text-[#2B3A78] font-bold text-sm cursor-pointer transition-colors"
          >
            بازگشت به صفحه آغازین
          </button>
        </div>
      </div>
    </div>
  );
};
