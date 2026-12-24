import React from "react";
import LivingWave from "../animations/LivingWave";

const CREDITS = [
  { role: "Music", name: "Dhani", href: "https://www.instagram.com/ddhann.wav/" },
  { role: "Code", name: "@dandy63609", href: "https://github.com/dandy63609" },
  { role: "Code", name: "@Yogs4R", href: "https://github.com/Yogs4R" },
];

/**
 * Last screen: starts in the colour page 2 ends in, so there is no edge between them
 */
export default function ClosingFooter({ onDownloadClick }) {
  return (
    <footer id="team" className="relative overflow-hidden bg-[#1B1145] text-white min-h-[92svh] lg:min-h-[max(760px,100svh)] flex flex-col justify-between">
      <div className="relative z-10 max-w-[1240px] w-full mx-auto px-5 sm:px-10 pt-24 lg:pt-32">
        <h2 className="font-display font-black italic text-[clamp(46px,8.6vw,128px)] leading-[0.92] tracking-[-0.05em]">
          Next run,
          <br />
          bring the band.
        </h2>
        <button
          type="button"
          onClick={() => onDownloadClick("footer_cta")}
          className="mt-8 h-[60px] px-9 rounded-full bg-white text-[#1B1145] font-semibold text-[18px] cursor-pointer transition-transform duration-150 ease-out hover:scale-[1.03] active:scale-[0.97] focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-[#FF8E6E]"
        >
          Get the App
        </button>
      </div>

      <LivingWave className="absolute inset-x-0 bottom-0 h-[64%] lg:h-[60%]" />
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[27%] bg-gradient-to-t from-[#1B1145] via-[#1B1145]/70 to-transparent" />

      <div className="relative z-10 max-w-[1240px] w-full mx-auto px-5 sm:px-10 pb-9 mt-52 flex flex-col lg:flex-row lg:items-end justify-between gap-7 text-white">
        <span className="font-wordmark font-black italic text-[44px] lg:text-[64px] leading-none">STRADIO</span>
        <ul className="flex flex-wrap items-end gap-x-9 gap-y-4 lg:pr-0">
          {CREDITS.map((c) => (
            <li key={c.name} className="text-[14px]">
              <span className="block text-white/80">{c.role}</span>
              <a
                href={c.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center min-h-[32px] font-semibold text-[17px] underline decoration-white/40 underline-offset-4 hover:decoration-white"
              >
                {c.name}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
