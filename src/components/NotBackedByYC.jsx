import React from "react";

/**
 * Official Y Combinator Vector Logo
 */
function YCLogo({ className = "w-3.5 h-3.5" }) {
  return (
    <svg
      className={`${className} rounded-[3px] shrink-0 shadow-xs`}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect width="24" height="24" rx="4" fill="#FF6600" />
      <path d="M5 4h3l4 8 4-8h3l-5.5 11v5h-3v-5Z" fill="#FFFFFF" />
    </svg>
  );
}

/**
 * "not backed by YC" frosted glass pill. Do not move, restyle or reword it (Dandy, 2026-12-24).
 */
export default function NotBackedByYC({ desktop = false }) {
  return desktop ? (
    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/70 backdrop-blur-md border border-white/90 ring-1 ring-black/[0.04] shadow-[0_2px_10px_-2px_rgba(21,21,31,0.06)] select-none w-fit">
      <YCLogo className="w-3.5 h-3.5" />
      <span className="font-sans font-medium text-[11px] xl:text-[12px] tracking-[0.04em] text-[#15151F]/75">
        not backed by YC
      </span>
    </div>
  ) : (
    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/80 backdrop-blur-md border border-white/90 ring-1 ring-black/[0.04] shadow-[0_2px_8px_-1px_rgba(21,21,31,0.06)] select-none">
      <YCLogo className="w-3.5 h-3.5" />
      <span className="font-sans font-medium text-[10px] sm:text-[11px] tracking-[0.04em] text-[#15151F]/75">
        not backed by YC
      </span>
    </div>
  );
}
