// ===================================================================
// MOBILE FIRST PAGE: fills the space the runner leaves on the right.
// The runner's outline decides where each word goes and how big it is.
// ===================================================================
export const MOBILE_FILL = {
  EDGE: 10,         // Space between his shoes and the screen edge
  RIGHT: 16,        // Space between the words and the right screen edge
  GAP: 10,          // Space between the runner and the words
  TOP: 74,          // Where the words may start (just below the navbar)
  LINE: 0.8,        // Height of a word compared to its font size
  WORDS_MIN: 0.37,  // "Run" and "the" get at least this much of the screen width
  TEXT_BLOCK: 116,  // Height kept under "Vibe." It also sets the runner's size, so changing it moves him
};

// Runner outline in the last frame. x: fraction of frame width, y: fraction of drawn height.
const OUTLINE = {
  left: 0.07,         // front shoe tip
  shortsRight: 0.575, // beside "Run" and "the"
  shinTop: 0.45,      // the back leg swings out below this
  shoeBottom: 0.672,  // "Vibe." starts below this
  shinRight: 0.3,     // front leg, beside "Vibe."
  feetBottom: 0.915,
};
const DRAWN_ASPECT = 1560 / 1080; // height of the drawn frame for a width of 1

/**
 * Height kept free at the bottom of the first page. These values also fix the runner's size and
 * place, so changing them moves him.
 */
export function bottomSpace(cw, ch) {
  if (cw >= 640) return 211;
  return ch >= 720 ? 160 : 142;
}

/**
 * width of each word for a font size of 1px, measured with the real font
 */
export function measureWords(fontFamily) {
  const ctx = document.createElement("canvas").getContext("2d");
  ctx.font = `italic 900 200px ${fontFamily}`;
  const width = (word) => ctx.measureText(word).width / 200 - 0.05 * (word.length - 1) + 0.03;
  return { run: width("Run"), the: width("the"), vibe: width("Vibe.") };
}

/**
 * Finds the largest runner whose leftover space still fits the words, then sizes the words.
 */
export function fitMobileHero(cw, bottomLine, words) {
  const { EDGE, RIGHT, GAP, TOP, LINE, TEXT_BLOCK, WORDS_MIN } = MOBILE_FILL;
  const rightEdge = cw - RIGHT;
  const solve = (dw) => {
    const dx = EDGE - OUTLINE.left * dw;
    const dh = dw * DRAWN_ASPECT;
    const x = (f) => dx + f * dw;
    const y = (f) => f * dh;
    const upper = rightEdge - x(OUTLINE.shortsRight) - GAP;
    const lower = rightEdge - x(OUTLINE.shinRight) - GAP;
    let run = upper / words.run;
    let the = upper / words.the;
    const room = y(OUTLINE.shinTop) - TOP;
    const squeeze = Math.min(1, room / ((run + the) * LINE));
    run *= squeeze;
    the *= squeeze;
    let vibeTop = y(OUTLINE.shoeBottom) + GAP;
    const vibeFull = lower / words.vibe;
    const vibeRoom = (bottomLine - TEXT_BLOCK - vibeTop) / LINE;
    const vibe = Math.min(vibeFull, vibeRoom);
    // Tall phones: share the spare height above and below "Vibe."
    vibeTop += Math.min(34, Math.max(0, (vibeRoom - vibe) * LINE * 0.45));

    return {
      dx, dw, dh, run, the, vibe, vibeTop,
      fits: vibeRoom >= vibeFull * 0.86 && y(OUTLINE.feetBottom) <= bottomLine - 6 && upper >= cw * WORDS_MIN,
    };
  };
  const widest = (cw - EDGE * 2) / (0.855 - OUTLINE.left);
  for (let dw = widest; dw > 180; dw -= 2) {
    const result = solve(dw);
    if (result.fits) return result;
  }
  return solve(180);
}

/**
 * First page on phones: the words around his legs.
 * page comes from fitMobileHero, so the runner himself does not move.
 * pillTop is the top of the "not backed by YC" pill; the tagline and the button end above it.
 */
export function placeAroundLegs(cw, bottomLine, page, words, pillTop) {
  const { RIGHT, GAP, LINE, TOP } = MOBILE_FILL;
  const left = page.dx + 0.32 * page.dw + 8;
  const size = (cw - RIGHT - left) / words.vibe;
  const shoeBottom = OUTLINE.shoeBottom * page.dh;
  let baseline = shoeBottom + GAP + size * 0.56;
  baseline = Math.max(baseline, shoeBottom + GAP + size * 0.727 * 0.9);
  const spare = bottomLine - (baseline + 16 + 46 + 8);
  baseline += Math.min(44, Math.max(0, spare * 0.55));
  const wordsBottom = Math.max(baseline, OUTLINE.feetBottom * page.dh); // the button goes below this
  // Less than this: no room for the tagline above the button, so it goes beside his shoe
  const tight = pillTop - wordsBottom < 190;
  const taglineTop = baseline + 11;
  const taglineHeight = 2 * 1.3 * (cw >= 640 ? 22 : cw >= 380 ? 16 : 15);
  return {
    ...page,
    width: cw,
    vibe: size,
    vibeTop: baseline - size * 0.764, // Inter sits this far below the top of a line of 0.8
    wordsBottom,
    tagline: tight && {
      left: left + size * 0.05, // lines up with the "V"
      top: taglineTop,
      bottom: Math.max(taglineTop + taglineHeight + 4, wordsBottom + 6),
    },
    // The lines around his legs stay between these two heights
    theBottom: TOP + (page.run + page.the) * LINE - 2,
    vibeCap: baseline - size * 0.76,
  };
}
