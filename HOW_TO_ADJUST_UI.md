# Quick Manual: How to Adjust Size & Position

This guide shows you exactly which numbers to change in the code.
No fancy jargon — just plain instructions.

---

## 1. The Runner (Size & Position)

Open file: `src/animations/RunnerCanvasScrubber.jsx`

All the runner numbers are right at the very top of the file!

### IMPORTANT: Are you looking at Mobile or Desktop?
* If you are testing in a normal browser window on your computer screen, you are looking at **DESKTOP**.
* If you want to see the **MOBILE** layout, press `F12` in Chrome/Edge, click the **Mobile Device Toggle** icon (📱), or open the site on your phone.

---

### On Mobile (Phone Screen)
The runner and the words are sized together, so the words fill the space he leaves on the right. The numbers are in `src/animations/mobileHeroLayout.js`:

* `EDGE`: space between his shoes and the screen edge.
* `GAP`: space between him and the words.
* `WORDS_MIN`: how much of the screen width "Run" and "the" get. Bigger = bigger words, smaller runner.
* `TOP`: where the words start, below the navbar.
* `TEXT_BLOCK`: height kept under "Vibe." It also sets the runner's size, so leave it unless you want him to change.

"Vibe." uses the same letters as "Run the" and fills the width beside his front shoe.

**The type and lines around his legs:** `src/animations/LegGrooves.jsx`. The controls are at the top:

* `TEXT`: the sentence. It repeats along his leg.
* `TEXT_SIZE` and `TEXT_MIN`: size of the sentence, and the smallest it may get in px.
* `TEXT_SECONDS`: higher = the sentence travels more slowly.
* `LINES`: how many lines (`0` = only the sentence, `10` = all).
* `LINE_WIDTH` and `LINE_STRENGTH`: how thick and how strong they are.

The curves in `src/animations/grooveCurves.js` are traced from the last runner frame. Trace them again if you ever replace it.

---

### On Desktop (Computer Screen at default 100% zoom)
Look at lines 20–29 at the top of `RunnerCanvasScrubber.jsx`:

```javascript
export const DESKTOP_RUNNER_CONFIG = {
  FIRST_FRAME_SIZE: 1.5, // Size at 0% scroll
  FIRST_FRAME_Y: 0,      // Pixels from top at 0% scroll
  LAST_FRAME_SIZE: 1.4,  // Runner size at end (100% scroll / SETTLED)
  GAP_TO_TEXT: 72,       // Space between the back shoe and the headline
  LAST_FRAME_Y: 0,       // Vertical offset
  HEIGHT_RATIO: 0.72,
  MAX_HEIGHT: 750,
};
```

* **Move runner LEFT / RIGHT on desktop:** Change `GAP_TO_TEXT` (e.g. `110` moves the runner further left, `40` brings it closer to the text). The runner follows the text at every screen width.
* **Move runner UP / DOWN on desktop:** Change `LAST_FRAME_Y` (e.g. `20` to go down, `-20` to go up).
* **Runner size on desktop:** Change `LAST_FRAME_SIZE` (e.g. `1.2` for smaller, `1.5` for larger).

---

## 2. Text Layout (Last Frame / Settled)

Open file: `src/sections/HeroTransformationSection.jsx`

### 📱 On Mobile (Inside `MobileSettledView`):

* **Headline size:** Worked out for you from the runner's outline. See `WORDS_MIN` in section 1.
* **Sentence and lines around his legs:** See `LegGrooves.jsx` in section 1.
* **Line and button below him:** Look for "Group B". Button size is `h-[54px]` and `text-[17px]`. They share the space between his feet and the "not backed by YC" pill. Short phones show the button only.

---

### 💻 On Desktop (Inside `DesktopSettledView`):

* **Total width of runner + text:** Change `max-w-[1240px]`.
* **Move text LEFT or RIGHT:** Change `w-[50%]` (`w-[46%]` = more right, `w-[54%]` = more left). The runner follows.
* **Headline size:** Change `fontSize: "clamp(64px, min(7.6vw, 13.5vh), 116px)"` (smallest, preferred, largest).

### The energy on his legs

Open file: `src/animations/LegEnergy.jsx`. The numbers are at the top:

* `STRENGTH`: overall strength (`0` = none).
* `RISE`: how high it climbs off his shoes.
* `FROM`: where it starts on his body. A lower number reaches higher up his legs.
* `SPEED` and `IGNITE_SECONDS`: how fast it moves, and how long it takes to light up.
* `MAX_DPR`: lower to `1` if a phone or laptop feels slow.

---

## 3. Section 2: The Phone

Open file: `src/sections/RunDemo.jsx`

* **Titles and texts:** Edit `STEPS` at the top. On desktop the title is left of the phone and `lines` sets where it breaks. On phones both are below it.
* **The run in the demo:** `RUN` (time, distance, steps). It must match the share card picture.
* **App screens:** `public/assets/images/app/` (`start`, `live`, `share`, each 780 x 1688). They come from `stradio_app/docs/mockups/stitch-liquid-glass-preview.html`. Replace them when the app's design changes. The moving numbers on `live` are drawn on top by `LiveRun`.
* **How long each part lasts while scrolling:** `BRIDGE_START`, `BRIDGE_LENGTH` and `DEMO_LENGTH` at the top of `src/sections/HeroTransformationSection.jsx`. They count in screens.

---

## 4. Navbar Size & Floating Glass Island

Open file: `src/components/Navbar.jsx`

* **Navbar Total Width:** Line 77, change `max-w-[1160px]`.
* **Navbar Height / Thickness:** Line 95, change `py-2 lg:py-2.5`.
* **Logo Size on Desktop:** Line 117, change `lg:w-[28px] lg:h-[36px]`.
* **"Download App" Button Size:** Line 159, change `lg:h-[40px] lg:px-5 lg:text-[14px]`.
* **Navigation Links Font & Gap:** Line 128, change `gap-6 xl:gap-8` and `text-[13px] xl:text-[14px]`.
* **Space from Top of Screen:** Line 66, change `top-3 sm:top-4`.

---

## 5. Music Player Button (Phone & Desktop)

Open file: `src/components/AudioVibePlayer.jsx`

* **📱 On Phone Screen:** Look at line 75:
  ```jsx
  <div className="sm:hidden fixed bottom-3 right-3 z-40">
  ```
  * Change `bottom-3 right-3` to move it anywhere on your phone.

* **💻 On Desktop:** Look at line 70:
  ```jsx
  <div className="hidden sm:block fixed bottom-6 right-8 lg:right-auto lg:left-8 z-40">
  ```

---

## 6. "Inside One Step" and the Footer

* **Texts and paces:** `LANES` and `PACES` at the top of `src/sections/StepExplained.jsx`.
* **The step detector:** `src/lib/stepDetector.js` is a copy of the app's `lib/algorithms/step_detector.dart`. If you change one, change the other, because the page says it is the app's own.
* **Sounds:** `src/lib/packAudio.js`. The files are the Breakbeat Fvnky pack from the app.
* **Footer text and credits:** `src/sections/ClosingFooter.jsx`.
* **"Your turn." on phones:** the sentences are in `SAY` at the top of `src/sections/YourTurn.jsx`.
* **Mountain on the last page:** `src/animations/StepMountain.jsx`. `SAMPLE` is its shape before someone has played.

---

## 6b. The Small Animations

| What | Where | Numbers you can change |
|---|---|---|
| Lights behind "Get the App" | `.beam` in `src/styles/motion.css` | `beam 4s` = time for one turn, `GLOW` in `src/components/BeamPill.jsx` = how far the halo reaches, the colours in `.beam-lights` |
| Light that draws the mountain | `src/animations/StepMountain.jsx` | `DRAW_MS` |
| Rolling numbers in the footer | `.roll` in `src/styles/motion.css` | `1300ms` |
| Dial: raised marks and glow at your speed | `src/sections/YourTurn.jsx`, "The app's dial" | `3.2` = how wide the bump is, `up * 10` = how high |
| Stand / Walk / Jog glass thumb | `PACES` in `src/sections/StepExplained.jsx` (colours), `.pace` in `motion.css` | `280ms` |
| Bars in the music button | `.beat` in `motion.css` | `364ms` = one beat at 165 BPM. Change it with the song |
| Android / iPhone guide | `EasedHeight` in `src/components/DownloadModal.jsx`, `.swap` in `motion.css` | `220ms`, `200ms` |

Visitors who turn on "reduce motion" on their device only get the fades and colours.

---

## 7. How to Test Your Changes Live

In your terminal, inside the `stradio_web` folder:
```bash
npm run dev
```
Open your browser at:
* Regular scroll mode: `http://localhost:5173`
* Jump straight to settled frame (100% scroll): `http://localhost:5173/?scroll=1`

Any time you save a file, the browser updates instantly!

## After a new app release

Nothing to do. The site looks up the newest release by itself (`worker/index.js`, reachable at `/api/release`) and shares the answer with all visitors for 5 minutes, so the download links and the version text follow within minutes. The iPhone file comes some minutes later than the Android files. Until then the button offers the one from `VERSION`.

`VERSION` in `src/lib/release.js` is only the backup for when neither the site nor GitHub answers. Update it now and then.
