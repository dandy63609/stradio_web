import { useEffect, useRef } from 'react';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

/**
 * Initializes Lenis smooth inertial scrolling synchronized with GSAP ScrollTrigger.
 */
export function useLenisScroll() {
  const lenisRef = useRef(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let lenis = null;
    let tickerCallback = null;

    const teardownLenis = () => {
      if (tickerCallback) {
        gsap.ticker.remove(tickerCallback);
        tickerCallback = null;
      }
      if (lenis) {
        lenis.destroy();
        lenis = null;
      }
      lenisRef.current = null;
    };

    const setupLenis = () => {
      if (lenis) return;
      lenis = new Lenis({
        duration: 1.15,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        touchMultiplier: 1.5,
      });
      lenisRef.current = lenis;

      lenis.on('scroll', ScrollTrigger.update);

      tickerCallback = (time) => {
        lenis.raf(time * 1000);
      };
      gsap.ticker.add(tickerCallback);
      gsap.ticker.lagSmoothing(0);
    };

    const handleChange = (event) => {
      if (event.matches) {
        teardownLenis();
        ScrollTrigger.refresh();
      } else {
        setupLenis();
        ScrollTrigger.refresh();
      }
    };

    if (mq.matches) {
      teardownLenis();
      ScrollTrigger.refresh();
    } else {
      setupLenis();
    }

    mq.addEventListener('change', handleChange);

    return () => {
      mq.removeEventListener('change', handleChange);
      teardownLenis();
    };
  }, []);

  return lenisRef;
}
