import React, { useEffect, useRef, useState } from "react";

// ===================================================================
// GLASS EFFECT SCROLL TRIGGER:
// 1.0 = Appears right after the last frame (as you scroll into next section)
// 0.8 = Appears earlier
// 1.2 = Appears later
// ===================================================================
const GLASS_SCROLL_POINT = 1.0;

const NAV_ITEMS = [
  { id: "about", label: "ABOUT", type: "scroll", target: "top" },
  { id: "features", label: "FEATURES", type: "scroll", target: "features" },
  { id: "community", label: "COMMUNITY", type: "action", actionKey: "navbar_community" },
  { id: "faq", label: "FAQ", type: "scroll", target: "features" },
];

/**
 * Custom hook to drive navbar fade-in via DOM ref and glassmorphism state from scroll position
 */
function useNavbarScroll(headerRef, glassScrollPoint = GLASS_SCROLL_POINT) {
  const [hasGlass, setHasGlass] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");

    const handleScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop;
      const vh = window.innerHeight || 800;

      // 1. Navbar text & buttons visibility
      const op = Math.min(1, Math.max(0, (y - 100) / 200));
      if (headerRef.current) {
        headerRef.current.style.opacity = String(op);
        headerRef.current.style.transform = mq.matches
          ? "translate3d(0, 0, 0)"
          : `translate3d(0, ${(1 - op) * -20}px, 0)`;
        headerRef.current.style.pointerEvents = op > 0.5 ? "auto" : "none";
      }

      // 2. Glassmorphism: only activate AFTER the last frame (scrolling past hero)
      const isAfterLastFrame = y >= vh * glassScrollPoint;
      setHasGlass(isAfterLastFrame);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    mq.addEventListener("change", handleScroll);
    handleScroll();

    return () => {
      window.removeEventListener("scroll", handleScroll);
      mq.removeEventListener("change", handleScroll);
    };
  }, [headerRef, glassScrollPoint]);

  return { hasGlass };
}

export default function Navbar({ onDownloadClick, lenisRef }) {
  const headerRef = useRef(null);
  const { hasGlass } = useNavbarScroll(headerRef, GLASS_SCROLL_POINT);

  const scrollToSection = (id) => {
    const el = document.getElementById(id);
    if (!el) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (lenisRef?.current && !prefersReduced) {
      lenisRef.current.scrollTo(el, {
        duration: 0.9,
        easing: (t) => 1 - Math.pow(1 - t, 3),
      });
    } else {
      el.scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth" });
    }
  };

  const handleNavClick = (item) => {
    if (item.type === "scroll") {
      scrollToSection(item.target);
    } else if (item.type === "action") {
      onDownloadClick(item.actionKey);
    }
  };

  return (
    <header
      ref={headerRef}
      /* CHANGE top-3 for top spacing, px-3 for side spacing from screen edge */
      className="fixed top-3 sm:top-4 left-0 right-0 z-50 px-3 sm:px-6 lg:px-8 flex justify-center pointer-events-none"
      style={{
        opacity: 0,
        transform: "translate3d(0, -20px, 0)",
        pointerEvents: "none",
      }}
    >
      {/* FLOATING GLASS ISLAND: */}
      {/* 1. Change max-w-[1100px] for navbar total width */}
      {/* 2. Change rounded-[18px] for corner roundness */}
      <div className="relative w-full max-w-[1100px] rounded-[18px] sm:rounded-[22px] pointer-events-auto">
        {/* Static Frosted Glass Surface (Composite-Only Opacity Fade) */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 rounded-[inherit] bg-[#F5F5F7]/80 backdrop-blur-[14px] border border-[#BCBDB4]/40 shadow-[0_8px_30px_rgba(0,0,0,0.06)] transition-opacity duration-200 ${
            hasGlass ? "opacity-100" : "opacity-0"
          }`}
          style={{
            WebkitBackdropFilter: "blur(14px)",
            transitionTimingFunction: "var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1))",
          }}
        />

        {/* NAVBAR INNER CONTENT: */}
        {/* Change py-2 lg:py-2.5 for navbar height/thickness */}
        {/* Change px-4 lg:px-6 for left/right inner edge padding */}
        <div className="relative z-10 w-full px-4 sm:px-6 lg:px-7 py-2 lg:py-2.5 flex items-center justify-between">
          {/* Left Brand Lockup: Corner Bracket + 3D Sculpted S-Emblem */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Top-Left Corner Bracket (Figma 24:209) */}
            <svg
              className="hidden lg:block w-[14px] h-[14px] text-[#BCBDB4]"
              viewBox="0 0 18 18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M 0 18 L 0 0 L 18 0" />
            </svg>

            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection("top");
              }}
              className="flex items-center gap-2 group focus:outline-none"
              aria-label="STRADIO Home"
            >
              {/* LOGO SIZE: change lg:w-[28px] lg:h-[36px] for desktop */}
              <img
                src="/assets/images/brand/s-logo-3d.png"
                alt="STRADIO emblem"
                className="w-[28px] h-[36px] sm:w-[32px] sm:h-[40px] lg:w-[28px] lg:h-[36px] object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,0.12)] transition-transform duration-150 ease-out [@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-105"
              />
            </a>
          </div>

          {/* Center Desktop Navigation Links (Figma 24:310-313) */}
          {/* Change gap-6 xl:gap-8 for space between links */}
          {/* Change text-[12px] xl:text-[13px] for link font size */}
          <nav className="hidden lg:flex items-center gap-6 xl:gap-8">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item)}
                className="font-sans font-medium text-[12px] xl:text-[13px] text-[#171918] tracking-[0.04em] hover:text-[#BA617B] transition-colors cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Right Action: Download App Pill */}
          <div className="flex items-center gap-3">
            {/* BUTTON SIZE: change lg:h-[34px] lg:px-5 lg:text-[12px] for desktop */}
            <button
              type="button"
              onClick={() => onDownloadClick("navbar_cta")}
              className="h-[30px] sm:h-[35px] lg:h-[34px] px-3.5 sm:px-3 lg:px-5 rounded-[100px] bg-[#15151F] text-[#F5F5F7] border-[1.5px] border-[#c2959d]/80 text-[10px] sm:text-[14px] lg:text-[12px] font-sans font-semibold tracking-[0.01em] transition-transform duration-150 ease-out hover:scale-[1.03] active:scale-[0.97] cursor-pointer shadow-sm"
            >
              Download App
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
