// How dark the page is, 0..1. The lights go down when "Your turn." scrolls in, and for the last page.
// The highest wish wins.
const wishes = {};
const listeners = new Set();
let night = 0;

export const getNight = () => night;

export function setNight(who, value) {
  wishes[who] = value;
  const next = Math.max(...Object.values(wishes));
  if (Math.abs(next - night) < 0.002 && next !== 0 && next !== 1) return;
  if (next === night) return;
  night = next;
  document.documentElement.style.setProperty("--night", night.toFixed(3));
  listeners.forEach((tell) => tell(night));
}

export function onNight(tell) {
  listeners.add(tell);
  return () => listeners.delete(tell);
}
