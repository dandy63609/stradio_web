import React, { useEffect, useState, useRef } from 'react';
import { Volume2, VolumeX } from 'lucide-react';

const FADE_MS = 500;

export default function AudioVibePlayer() {
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef(null);

  // "Inside one step" has its own sound, so the song fades out as that section arrives,
  // and stops at once if the section's sound starts first
  useEffect(() => {
    const audio = audioRef.current;
    let fade = null;
    const stop = () => {
      clearInterval(fade);
      fade = null;
      audio.pause();
    };
    const fadeOut = () => {
      if (audio.paused || fade !== null) return;
      const from = audio.volume;
      const start = performance.now();
      fade = setInterval(() => {
        const left = 1 - (performance.now() - start) / FADE_MS;
        if (left <= 0 || audio.paused) stop();
        else audio.volume = from * left;
      }, 30);
    };
    const onStep = (e) => {
      if (e.detail.power === 1) stop();
    };
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) fadeOut();
      },
      { rootMargin: '0px 0px -25% 0px' }
    );
    document.querySelectorAll('[data-own-sound]').forEach((el) => observer.observe(el));
    window.addEventListener('stradio:step', onStep);
    return () => {
      clearInterval(fade);
      observer.disconnect();
      window.removeEventListener('stradio:step', onStep);
    };
  }, []);

  // The step demo has its own sound and the footer needs the corner, so the button hides there
  // unless music is on
  const [inTheWay, setInTheWay] = useState(false);
  const [inLab, setInLab] = useState(false);
  useEffect(() => {
    const onLab = (e) => setInLab(e.detail.open);
    window.addEventListener('stradio:lab', onLab);
    return () => window.removeEventListener('stradio:lab', onLab);
  }, []);
  useEffect(() => {
    const seen = new Map();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => seen.set(entry.target, entry.isIntersecting));
        setInTheWay([...seen.values()].some(Boolean));
      },
      { rootMargin: '-60% 0px -4px 0px' }
    );
    document.querySelectorAll('#team, [data-own-sound]').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
  const hide = (inTheWay || inLab) && !isPlaying;

  // Music starts only from this button, and downloads only when it is pressed.
  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (audio.paused) {
      audio.volume = 0.6;
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  };

  return (
    <>
      <audio
        ref={audioRef}
        src="/audio/full-beat.m4a"
        loop
        preload="none"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
      />

      {/* Desktop Audio Pill (Screens >= 640px) */}
      <div className={`${hide ? "opacity-0 invisible" : ""} transition-[opacity,visibility] duration-200 hidden sm:block fixed bottom-6 right-8 lg:right-auto lg:left-8 z-40`}>
        <DesktopAudioButton isPlaying={isPlaying} onToggle={togglePlay} />
      </div>

      {/* Mobile Audio Button (Screens < 640px) */}
      <div className={`${hide ? "opacity-0 invisible" : ""} transition-[opacity,visibility] duration-200 sm:hidden fixed bottom-3 right-3 z-40`}>
        <MobileAudioButton isPlaying={isPlaying} onToggle={togglePlay} />
      </div>
    </>
  );
}

function AudioStateIcon({ isPlaying, size }) {
  return (
    <span
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <Volume2
        size={size}
        aria-hidden="true"
        className={`absolute inset-0 text-[#BA617B] transition-[transform,opacity] duration-150 ease-out ${
          isPlaying ? 'opacity-100 scale-100' : 'opacity-0 scale-75'
        }`}
      />
      <VolumeX
        size={size}
        aria-hidden="true"
        className={`absolute inset-0 text-[#8652A4] transition-[transform,opacity] duration-150 ease-out ${
          isPlaying ? 'opacity-0 scale-75' : 'opacity-100 scale-100'
        }`}
      />
    </span>
  );
}

function DesktopAudioButton({ isPlaying, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="group flex items-center gap-2 h-[40px] px-4 rounded-full cursor-pointer transition-[transform,background-color] duration-150 ease-out backdrop-blur-md shadow-md border border-[#BCBDB4]/50 select-none active:scale-[0.97] bg-[#F5F5F7]/90 text-[#15151F] hover:bg-white"
    >
      <span
        className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full transition-[transform,background-color] duration-150 ease-out ${
          isPlaying ? 'bg-[#BA617B] scale-110' : 'bg-[#BCBDB4]'
        }`}
      />
      <span className="font-sans font-semibold text-[12px] tracking-[0.02em] leading-none text-[#15151F]">
        {isPlaying ? 'STRADIO Vibe · 165 BPM' : 'Play the Vibe · 165 BPM'}
      </span>
      <AudioStateIcon isPlaying={isPlaying} size={12} />
    </button>
  );
}

function MobileAudioButton({ isPlaying, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isPlaying ? 'Mute music' : 'Play music'}
      className="flex items-center gap-1.5 h-[40px] px-3.5 rounded-full cursor-pointer transition-transform duration-150 ease-out backdrop-blur-md shadow-lg border border-[#BCBDB4]/60 active:scale-[0.97] bg-[#F5F5F7]/95 text-[#15151F]"
    >
      <span
        className={`w-1.5 h-1.5 rounded-full transition-[transform,background-color] duration-150 ease-out ${
          isPlaying ? 'bg-[#BA617B] scale-110' : 'bg-[#BCBDB4]'
        }`}
      />
      <AudioStateIcon isPlaying={isPlaying} size={13} />
      <span className="font-sans font-semibold text-[11px] tracking-wide text-[#15151F]">
        {isPlaying ? '165 BPM' : 'VIBE'}
      </span>
    </button>
  );
}
