const USER_XEM_LOGO_SRC = './assets/aistudio/download_5caa32ee.png';

export function NemVaultLogo({ size = 192 }: { size?: number }) {
  return (
    <div
      className="relative flex flex-col items-center justify-center select-none shrink-0"
      aria-label="Logo XEM NemScan Vault Tahan Kuantum"
    >
      <div
        className="relative flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        {/* Subtle pulsing quantum shield halo (non-rotating) */}
        <div
          aria-hidden="true"
          className="absolute inset-2 rounded-full bg-teal-500/15 dark:bg-teal-400/15 blur-2xl nem-ring-pulse"
        />

        {/* Soft expanding concentric shield rings (non-rotating) */}
        <svg
          viewBox="0 0 220 220"
          className="absolute inset-0 w-full h-full nem-ring-pulse pointer-events-none"
          aria-hidden="true"
        >
          <circle
            cx="110"
            cy="110"
            r="102"
            fill="none"
            className="stroke-slate-300/70 dark:stroke-slate-700/80"
            strokeWidth="1"
            strokeDasharray="6 8"
          />
          <circle
            cx="110"
            cy="110"
            r="88"
            fill="none"
            className="stroke-teal-600/40 dark:stroke-teal-400/40"
            strokeWidth="1.25"
          />
        </svg>

        {/* Perfectly fitted moving (floating, NOT rotating) XEM logo */}
        <div className="relative nem-logo-float w-[70%] h-[70%] rounded-3xl bg-white shadow-[0_14px_34px_rgba(13,148,136,0.25)] border border-slate-200/80 dark:border-slate-700/80 p-3 flex items-center justify-center overflow-hidden">
          <div className="relative w-full h-full overflow-hidden flex items-center justify-center">
            <img
              src={USER_XEM_LOGO_SRC}
              alt="Logo XEM NEM"
              className="w-full h-full object-contain -translate-y-[1%]"
              style={{ clipPath: 'inset(0% 0% 8.5% 0%)' }}
            />
          </div>
        </div>
      </div>

      {/* Clean unboxed caption */}
      <p className="mt-2 text-sm font-semibold tracking-wide text-teal-700 dark:text-teal-300 font-display">
        Tahan Kuantum
      </p>
    </div>
  );
}

export function NemSmallMark() {
  return (
    <span
      className="relative inline-flex items-center justify-center w-7 h-7 rounded-lg bg-white border border-slate-200 dark:border-slate-700 p-0.5 overflow-hidden shrink-0 nem-logo-float-mini"
      aria-hidden="true"
    >
      <img
        src={USER_XEM_LOGO_SRC}
        alt=""
        className="w-full h-full object-contain translate-y-[2%]"
        style={{ clipPath: 'inset(0% 0% 8.5% 0%)' }}
      />
    </span>
  );
}
