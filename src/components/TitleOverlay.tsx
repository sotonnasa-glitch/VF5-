import React from 'react';

interface TitleOverlayProps {
  onStart: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({ onStart }) => {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 pointer-events-none"
      dir="rtl"
    >
      {/* Top-Right Calm Negative Space Lockup */}
      <div className="max-w-sm pointer-events-auto bg-[#FFF8EB] border-2 border-[#EF8A23]/65 rounded-2xl p-5 shadow-xl">
        <div className="flex items-center gap-3 mb-4">
          {/* Bespoke inline SVG Railway Emblem */}
          <svg
            viewBox="0 0 48 48"
            className="w-11 h-11 shrink-0"
            aria-hidden="true"
          >
            <rect x="2" y="2" width="44" height="44" rx="12" fill="#2B3A78" />
            <path d="M11 36 L17 28 M37 36 L31 28 M13 33 H35" stroke="#EF8A23" strokeWidth="2.8" strokeLinecap="round" />
            <rect x="14" y="11" width="20" height="17" rx="4" fill="#C0262D" stroke="#FFF8EB" strokeWidth="2" />
            <rect x="17" y="14" width="14" height="7" rx="1.5" fill="#BAE6FD" />
            <circle cx="19" cy="24.5" r="2" fill="#FACC15" />
            <circle cx="29" cy="24.5" r="2" fill="#FACC15" />
          </svg>
          <div>
            <h1 className="text-2xl font-extrabold text-[#2B3A78] tracking-tight leading-tight">
              راه‌بان
            </h1>
            <p className="text-xs font-bold text-[#8B4A33]">
              شبیه‌ساز مدیریت ایستگاه، ریل و قطارها
            </p>
          </div>
        </div>

        <button
          type="button"
          data-start="true"
          onClick={onStart}
          className="w-full py-3 px-6 rounded-xl bg-[#EF8A23] hover:bg-[#D97706] active:translate-y-px text-white font-extrabold text-base transition-colors cursor-pointer shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2B3A78]"
        >
          شروع مدیریت ایستگاه
        </button>
      </div>

      {/* Bottom Single Flat Control Hint Line */}
      <div className="self-center px-4 py-2 rounded-2xl bg-[#FFF8EB] border-2 border-[#EF8A23]/45 text-xs md:text-sm text-[#2B3A78] font-bold shadow-md">
        کلیک روی سوزن یا کلیدهای ۱ تا ۴: تغییر مسیر ریل · کلیک روی چراغ یا ۵ تا ۸: سیگنال قرمز/سبز · Space: توقف/حرکت قطار · P: مکث
      </div>
    </div>
  );
};
