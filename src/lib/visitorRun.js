// The steps someone makes on "Your turn." The last page draws its mountain from them.
export const visitorRun = { steps: 0, best: 0, paces: [] };

export function addStep(spm) {
  visitorRun.steps += 1;
  if (!spm) return;
  visitorRun.best = Math.max(visitorRun.best, spm);
  visitorRun.paces.push(spm);
  if (visitorRun.paces.length > 400) visitorRun.paces.shift();
  window.dispatchEvent(new Event("stradio:visitor-run"));
}
