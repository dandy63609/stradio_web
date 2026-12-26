import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { X, Download, ShieldAlert } from 'lucide-react';
import Swap from './Swap';

const LINK = 'font-semibold text-[#15151F] underline underline-offset-2';
const Dark = ({ children }) => <strong className="text-[#15151F]">{children}</strong>;
const Pink = ({ children }) => <strong className="text-[#BA617B]">{children}</strong>;

const PHONES = {
  android: {
    label: 'Android',
    file: 'apk',
    where: 'Install it on your Android phone.',
    title: 'Android Sideloading Guide',
    steps: [
      <>When Chrome shows <Dark>"File might be harmful"</Dark>, tap <Pink>"Download anyway"</Pink>.</>,
      <>Open the downloaded APK → Tap <Dark>"Settings"</Dark> when the security prompt appears.</>,
      <>Toggle on <Dark>"Allow from this source"</Dark> → Tap <Pink>"Install"</Pink>.</>,
    ],
  },
  iphone: {
    label: 'iPhone (iOS)',
    file: 'iphone',
    where: 'Download and install it from a computer.',
    title: 'iPhone Install Guide',
    steps: [
      <>Install <a href="https://sideloadly.io" target="_blank" rel="noreferrer" className={LINK}>Sideloadly</a> on the computer and connect your iPhone with a cable.</>,
      <>Drag the file into it, enter an Apple ID and press <Pink>"Start"</Pink>. A spare Apple ID is safer.</>,
      <>On the iPhone, trust that Apple ID in <Dark>General → VPN & Device Management</Dark>, then turn on <Dark>Developer Mode</Dark> in Privacy & Security.</>,
    ],
  },
};

/** Grows and shrinks with its content instead of jumping */
function EasedHeight({ children }) {
  const inner = useRef(null);
  const [height, setHeight] = useState('auto');
  useLayoutEffect(() => {
    const measure = () => setHeight(inner.current.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(inner.current);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="overflow-clip transition-[height] duration-[220ms] ease-[var(--ease-out)] motion-reduce:transition-none" style={{ height }}>
      <div ref={inner} className="flow-root">{children}</div>
    </div>
  );
}

export default function DownloadModal({ isOpen, onClose, lenisRef, release }) {
  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isVisible, setIsVisible] = useState(false);
  const [phone, setPhone] = useState(() => (/iPhone/.test(navigator.userAgent) ? 'iphone' : 'android'));
  const guide = PHONES[phone];
  const sheetRef = useRef(null);
  const closeTimerRef = useRef(null);
  const dragRef = useRef({ active: false, startY: 0, startTime: 0, lastY: 0 });

  if (isOpen && !shouldRender) {
    setShouldRender(true);
  }
  if (!isOpen && isVisible) {
    setIsVisible(false);
  }

  useEffect(() => {
    let raf1 = null;
    let raf2 = null;

    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    if (isOpen) {
      if (sheetRef.current) {
        sheetRef.current.style.transition = '';
        sheetRef.current.style.transform = '';
      }
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setIsVisible(true);
        });
      });
    } else {
      closeTimerRef.current = window.setTimeout(() => {
        setShouldRender(false);
        closeTimerRef.current = null;
      }, 220);
    }

    return () => {
      if (raf1 !== null) window.cancelAnimationFrame(raf1);
      if (raf2 !== null) window.cancelAnimationFrame(raf2);
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // While open: move focus inside, keep Tab inside, freeze the page, then restore focus
  useEffect(() => {
    if (!isOpen) return;
    const opener = document.activeElement;
    const lenis = lenisRef?.current;
    const previousOverflow = document.documentElement.style.overflow;
    lenis?.stop();
    document.documentElement.style.overflow = 'hidden';
    sheetRef.current?.focus({ preventScroll: true });

    const trapTab = (e) => {
      if (e.key !== 'Tab' || !sheetRef.current) return;
      const items = sheetRef.current.querySelectorAll('button:not([disabled]), a[href]');
      const first = items[0];
      const last = items[items.length - 1];
      const current = document.activeElement;
      if (e.shiftKey && (current === first || current === sheetRef.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && current === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', trapTab);

    return () => {
      window.removeEventListener('keydown', trapTab);
      document.documentElement.style.overflow = previousOverflow;
      lenis?.start();
      opener?.focus?.({ preventScroll: true });
    };
  }, [isOpen, lenisRef]);

  const handleSheetTransitionEnd = (e) => {
    if (e.target !== sheetRef.current) return;
    if (e.propertyName !== 'opacity' && e.propertyName !== 'transform') return;
    if (!isOpen) {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setShouldRender(false);
    }
  };

  const handlePointerDown = (e) => {
    if (window.innerWidth >= 640 || !sheetRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    sheetRef.current.style.transition = 'none';
    dragRef.current = {
      active: true,
      startY: e.clientY,
      startTime: performance.now(),
      lastY: e.clientY,
    };
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.active || !sheetRef.current) return;
    dragRef.current.lastY = e.clientY;
    const rawDy = e.clientY - dragRef.current.startY;
    const dy = rawDy < 0 ? rawDy * 0.18 : rawDy;
    sheetRef.current.style.transform = `translate3d(0, ${dy}px, 0)`;
  };

  const handlePointerUp = (e) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;

    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const rawDy = e.clientY - dragRef.current.startY;
    const velocity = rawDy / Math.max(1, performance.now() - dragRef.current.startTime);

    if (sheetRef.current) {
      sheetRef.current.style.transition = '';
    }

    if (rawDy > 110 || (rawDy > 24 && velocity > 0.11)) {
      onClose();
      window.requestAnimationFrame(() => {
        if (sheetRef.current) {
          sheetRef.current.style.transform = '';
        }
      });
    } else if (sheetRef.current) {
      sheetRef.current.style.transform = '';
    }
  };

  if (!shouldRender) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#15151F]/40 backdrop-blur-md transition-opacity motion-reduce:transition-opacity"
      style={{
        opacity: isVisible ? 1 : 0,
        transitionDuration: isVisible ? '220ms' : '160ms',
        transitionTimingFunction: 'var(--ease-out, cubic-bezier(0.23, 1, 0.32, 1))',
      }}
      onClick={onClose}
    >
      <div
        ref={sheetRef}
        role="dialog"
        tabIndex={-1}
        aria-modal="true"
        aria-labelledby="download-modal-title"
        onTransitionEnd={handleSheetTransitionEnd}
        className={`relative outline-none w-full max-w-lg p-6 sm:p-8 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-8 rounded-t-[28px] sm:rounded-[28px] bg-[#F5F5F7] border border-[#BCBDB4]/50 text-[#15151F] shadow-[0_24px_64px_rgba(0,0,0,0.18)] max-h-dvh overflow-x-hidden overflow-y-auto overscroll-contain transition-[transform,opacity] ease-[var(--ease-drawer,cubic-bezier(0.32,0.72,0,1))] sm:ease-[var(--ease-out,cubic-bezier(0.23,1,0.32,1))] motion-reduce:duration-150 ${
          isVisible
            ? 'opacity-100 translate-y-0 sm:scale-100 duration-[280ms] sm:duration-[250ms]'
            : 'opacity-0 translate-y-full sm:translate-y-2 sm:scale-[0.95] motion-reduce:translate-y-0 motion-reduce:scale-100 duration-[200ms] sm:duration-[180ms]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Sheet Grab Handle */}
        <div
          className="sm:hidden flex justify-center pt-1 pb-3 -mt-2 touch-none cursor-grab active:cursor-grabbing"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <span className="w-10 h-1 rounded-full bg-[#BCBDB4]/80" />
        </div>

        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-6 right-6 p-2 rounded-full bg-black/5 hover:bg-black/10 text-[#15151F]/60 hover:text-[#15151F] transition-[transform,background-color,color] duration-150 ease-[var(--ease-out,cubic-bezier(0.23,1,0.32,1))] active:scale-[0.97] cursor-pointer"
          aria-label="Close modal"
        >
          <X size={18} />
        </button>

        {/* 3D Sculpted S-Logo + Brand Header */}
        <div className="flex items-center gap-4 mb-6">
          <img
            src="/assets/images/brand/s-logo-3d.png"
            alt="STRADIO 3D S-Logo"
            className="w-[44px] h-[54px] object-contain shrink-0 drop-shadow-[0_4px_12px_rgba(0,0,0,0.15)]"
          />
          <div>
            <div className="flex items-baseline gap-2">
              <span
                id="download-modal-title"
                className="font-wordmark font-black italic text-2xl tracking-tight text-[#15151F]"
              >
                STRADIO
              </span>
              <span className="font-sans font-semibold text-[10px] tracking-[0.2em] uppercase text-[#BA617B]">
                RUN THE VIBE
              </span>
            </div>
            <p className="font-sans text-xs text-[#171918]/70 mt-0.5">
              {release.version} · Free · Direct Build
            </p>
          </div>
        </div>

        {/* One download button per phone. The guide below follows the last one used. */}
        <div className="grid grid-cols-2 gap-3 mb-3">
          {Object.entries(PHONES).map(([key, { label, file }]) => (
            <a
              key={key}
              href={release[file]}
              onClick={() => setPhone(key)}
              aria-label={`Download for ${label}`}
              className={`${
                key === phone ? 'stradio-gradient-pill' : 'bg-[#15151F] hover:bg-[#15151F]/90 active:scale-[0.97] transition-[transform,background-color] duration-150'
              } py-3.5 px-2 whitespace-nowrap rounded-[100px] font-sans font-semibold text-sm tracking-[0.01em] text-[#F5F5F7] flex items-center justify-center gap-2 cursor-pointer`}
            >
              <Download size={18} strokeWidth={2.4} />
              <span>{label}</span>
            </a>
          ))}
        </div>
        <EasedHeight>
          <Swap id={phone} out={100}>
            <p className="font-sans text-[13px] text-center text-[#171918]/75 mb-4">{guide.where}</p>

            <div className="bg-white/80 rounded-2xl p-4 sm:p-5 border border-[#BCBDB4]/40 mb-5" aria-live="polite">
              <div className="flex items-center gap-2 mb-3">
                <ShieldAlert size={16} className="text-[#BA617B]" />
                <h4 className="font-sans text-xs font-bold uppercase tracking-[0.12em] text-[#15151F]/85">
                  {guide.title}
                </h4>
              </div>

              <ol className="space-y-3 font-sans text-[13px] leading-[1.45] text-[#171918]/85">
                {guide.steps.map((step, index) => (
                  <li key={index} className="flex items-start gap-3">
                    <span className="w-5 h-5 rounded-full bg-[#BA617B]/15 text-[#BA617B] flex items-center justify-center font-bold text-[11px] shrink-0 mt-0.5">
                      {index + 1}
                    </span>
                    <p>{step}</p>
                  </li>
                ))}
              </ol>
            </div>

            {/* Modal Footer Note */}
            <p className="font-sans text-[12px] text-center text-[#171918]/70">
              {phone === 'android' ? (
                <>
                  Works on Android 8.0 and newer. Older 32-bit phone?{' '}
                  <a href={release.apkOldPhones} className={LINK}>
                    Use this file
                  </a>
                </>
              ) : (
                'Test version for iOS 15 and newer. Lasts 7 days per install.'
              )}
            </p>
          </Swap>
        </EasedHeight>
      </div>
    </div>
  );
}
