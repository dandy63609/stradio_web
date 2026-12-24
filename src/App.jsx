import React, { useCallback, useState, useEffect } from "react";

// Custom Hooks
import { useLenisScroll } from "./hooks/useLenisScroll";

// Components & Sections
import Navbar from "./components/Navbar";
import HeroTransformationSection from "./sections/HeroTransformationSection";
import StepExplained from "./sections/StepExplained";
import YourTurn from "./sections/YourTurn";
import ClosingFooter from "./sections/ClosingFooter";
import AudioVibePlayer from "./components/AudioVibePlayer";
import DownloadModal from "./components/DownloadModal";
import { useRelease } from "./lib/release";

// Analytics is loaded separately, and only when a real key is configured
let posthog = null;

export default function App() {
  const lenisRef = useLenisScroll();
  const release = useRelease();
  const [isDownloadModalOpen, setIsDownloadModalOpen] = useState(false);

  useEffect(() => {
    const phKey = import.meta.env.VITE_POSTHOG_KEY;
    if (!phKey || phKey === "phc_placeholder") return;
    import("posthog-js")
      .then((module) => {
        posthog = module.default;
        posthog.init(phKey, {
          api_host: "https://us.i.posthog.com",
          person_profiles: "identified_only",
          capture_pageview: true,
        });
      })
      .catch(() => {
        // Ignore analytics load errors
      });
  }, []);

  const closeDownloadModal = useCallback(() => setIsDownloadModalOpen(false), []);

  const handleDownloadClick = (source = "hero_cta") => {
    try {
      if (posthog?.__loaded) {
        posthog.capture("apk_download_clicked", {
          source,
          version: release.version,
        });
      }
    } catch {
      // Ignore analytics errors
    }
    setIsDownloadModalOpen(true);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("section") === "features") {
      setTimeout(() => {
        const el = document.getElementById("features");
        if (el) {
          if (lenisRef.current) {
            lenisRef.current.scrollTo(el, { immediate: true });
          } else {
            el.scrollIntoView({ behavior: "auto" });
          }
        }
      }, 100);
    }
  }, [lenisRef]);

  return (
    <div className="relative min-h-screen w-full selection:bg-[#DE857A] selection:text-white bg-[#F5F5F7] text-[#15151F]">
      {/* The lights: src/lib/night.js decides how dark it is */}
      <div aria-hidden="true" className="fixed inset-0 bg-[var(--dusk)] pointer-events-none" style={{ opacity: "var(--night, 0)" }} />

      {/* Top Navigation */}
      <Navbar onDownloadClick={handleDownloadClick} lenisRef={lenisRef} />

      {/* Main Experience-First Scroll Storyboard */}
      <main>
        {/* Scenes 01 -> 02: Scroll-Scrubbed Runner Transformation + Hero Pitch */}
        <HeroTransformationSection onDownloadClick={handleDownloadClick} />

        {/* How a step becomes a beat */}
        <StepExplained />
        <YourTurn />
      </main>
      <ClosingFooter onDownloadClick={handleDownloadClick} />

      {/* Ambient 165 BPM Vibe Audio Pill */}
      <AudioVibePlayer />

      {/* APK Download & Sideloading Modal */}
      <DownloadModal
        isOpen={isDownloadModalOpen}
        onClose={closeDownloadModal}
        lenisRef={lenisRef}
        release={release}
      />
    </div>
  );
}
