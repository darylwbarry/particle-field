# Particle Field — phone particle sizer, 100–2000 µm

A phone app plus a 3D‑printed stand that measures particle size distributions in the field.
Each photo calibrates itself from a printed dot grid lying in the same plane as the particles. That gives
the scale, corrects tilt and lens distortion, and checks focus, so the phone can sit loosely on the stand.

![exploded view](render_exploded.png)

**Just want to use it?** Go to [4. Step-by-step use](#4-step-by-step-use).

```
particle-field/
  www/            the app (HTML/JS). Runs as a web app or inside the native wrappers
    core.js       measurement engine (calibration, segmentation, sub-pixel sizing, statistics)
  cad/
    stand.py      parametric CAD source (CadQuery = the OpenCASCADE kernel FreeCAD uses)
    layout.json   calibration grid definition, shared by the CAD and the app
    out/          STEP (open in FreeCAD) + STL + 2-colour 3MF for Bambu Studio
  android/        Capacitor Android project (open in Android Studio)
  scripts/setup-ios.sh   creates and opens the iOS project on a Mac
  test/           synthetic-image accuracy test, browser end-to-end test, sample image
```

---

## 1. How it reaches 5 % at 200 µm

| Error source | How it is handled | Size at 200 µm |
|---|---|---|
| Absolute scale | 2.000 mm dot pitch, **measured on your print** with calipers over 30 pitches (60 mm) and entered in Settings | < 0.1 % |
| Phone tilt, perspective | Homography fitted to every visible dot in each photo | < 0.1 % (fit RMS 1–2 µm in tests) |
| Lens distortion | One radial term fitted per photo | included above |
| Blur, JPEG sharpening, threshold choice | Size comes from *grey-level coverage* in linear light over an edge band, not from a binary outline. Area under a blurred edge is conserved, so blur doesn't bias it | 0.1–0.4 % at σ ≤ 2 px |
| sRGB gamma | Converted to linear light first. Without this, a 50 % threshold under-sizes by about 10 % | — |
| Particle height above the tray | A sphere's outline sits D/2 above the dots. Corrected using the stand height | 0.5 % at 21 mm |
| Resolution | The app needs ≥ 20 px across 200 µm (≤ 10 µm/px) for a green result | — |

**Synthetic test results** (rendered 12 MP phone photos with tilt, distortion, vignetting, optical blur,
phone-style sharpening, noise and sRGB encoding; 54 particles of known size per image):

| Case | 200 µm mean error | 200 µm max error | 100 µm mean error |
|---|---|---|---|
| 8 µm/px, blur σ 1.3 px (phone macro, good focus) | −0.11 % | 0.20 % | +0.08 % |
| 12 µm/px, blur σ 2.0 px (coarse) | +0.21 % | 0.61 % | +0.76 % |
| 10 µm/px, blur σ 3.5 px (badly focused) | −0.37 % | 0.88 % | −1.6 % |
| 3 µm/px, window S (clip-on lens) | −0.02 % | 0.33 % | −0.04 % |

Reproduce: `node test/synth.js <um_per_px> <blur_sigma_px> <seed> <L|S>`.
Real photos will be worse than synthetic ones (print quality, particle shape, uneven light). Validate once
with reference particles (section 6) before you rely on the numbers.

### Which phone setup gives enough resolution

| Setup | Typical scale (estimate) | Window | Verdict |
|---|---|---|---|
| **Any phone + clip-on 10–15× macro lens** ($10–25) over the main camera | 2–6 µm/px | **S** (6 × 4 mm) | meets spec comfortably; fewer particles per photo, so take more photos |
| **Phone with a built-in macro mode** (autofocus ultra-wide at ~2 cm): iPhone 13 Pro and later Pro models, iPhone 16 / 16 Plus, iPhone 17; Android flagships such as Pixel Pro and Galaxy S Ultra | ~10–13 µm/px | **L** (18 × 12 mm) | borderline: 200 µm ≈ 15–20 px; usually amber, needs sharp focus |
| Main camera at closest focus, no macro mode (about 10–25 cm depending on the phone) | 35–70 µm/px | L | **does not** meet 5 % at 200 µm; OK for particles > ~1 mm |
| Separate 2 MP or 5 MP "macro" camera (many mid-range Androids) | 15–30 µm/px | L | too coarse at 200 µm; use a clip-on lens over the main camera instead |

Not sure which row is yours? [Section 3a](#3a-setting-up-your-phone) lists iPhone models and explains how to check
an Android phone. These scales are estimates from camera specs; your phone's real numbers come from the app's
**Align camera** live view and from the badge on each photo.

The **Align camera** live view shows the field width, a predicted µm/px and sharpness before you shoot.

**Coin instead of the printed grid?** I left it out. A coin's diameter is accurate, but its outline sits
1.5–2 mm above the particles. At macro distances (20–40 mm) that alone is a 4–8 % scale error, and one
coin can't correct tilt. The grid is in the particle plane in every photo.

---

## 2. Printing (Bambu Lab P1S, PLA)

| Part | File | Colour | Orientation | Notes |
|---|---|---|---|---|
| Calibration tray (v2) | `print/1_tray_v2_white+black.3mf` (or `tray_white.stl` + `tray_black.stl`) | **White + Black (AMS)** | Dot face **down** on the plate (as exported) | Print `print/0_test_coupon_white+black.3mf` first (8 min) to check the dots. Black is one layer deep. Settings are in the file and explained in `print/README.md` |
| Base body | `base_body.stl` | White | Floor down | 15 % infill. White inside = bright, even backlight |
| Base lid | `base_lid.stl` | Black preferred | Flat roof down | Drops onto 4 pegs. Lift it off to clean out spilled powder |
| Spacer 10 mm ×1, 20 mm ×2 | `spacer_10.stl`, `spacer_20.stl` | Black | Rim up | Matte black reduces stray reflections |
| Deck | `deck.stl` | Any | Grooves up | |

Ready-made Bambu Studio projects for every part are in `print/`.

**If a 3MF doesn't open as one object with two parts:** drag both tray STLs into Bambu Studio together and
answer **Yes** to "load as a single object with multiple parts", then set the dots part to the black filament.
The tray needs an AMS (or AMS lite): the dots and the white diffuser share the same layers, so a
filament change at a layer height can't produce them. The other parts are single-colour.

Optional: 4 × 10 mm silicone bumper feet (recesses are in the base), and a clip-on 10–15× macro lens.

### Calibrate your print (once, 2 minutes)
1. With calipers, measure from the **left edge of one dot to the left edge of the dot 30 places along the same row** (nominal 60.00 mm).
2. Divide by 30 and enter that in **Settings → Tray dot pitch** (e.g. 59.88 mm → 1.9960).
3. Do this along a row (X) and a column (Y). If they differ by more than 0.2 %, enter the mean and check printer flow and belt tension.

---

## 3. Assembly
1. Base body on a flat surface. Lid onto the 4 pegs.
2. Slide the tray (drawer) in, dots up, grip facing you, until the face plate stops.
3. Stack spacers on the lid's rim as needed. The deck goes on top.
4. Phone screen-up on the deck, camera over the aperture. The engraved lines **L** and **S** mark the two window centres.

Phone-back-to-tray distances: no spacer 21 mm, +10 → 31, +20 → 41, +10+20 → 51, +20+20 → 61.
Typical starting points: clip-on lens **no spacer**; phone macro mode **no spacer** (these cameras focus down to about 20 mm). Then fine-tune with the live view.

---

## 3a. Setting up your phone

There are two ways to get enough resolution. Pick by phone:

| Your phone | Use |
|---|---|
| Has a built-in macro mode (lists below) | **Route A**, window L. No extra hardware, but borderline at 200 µm. Add a clip-on lens (route B) if photos keep coming out *Check* |
| Anything else | **Route B**, clip-on lens, window S |
| Any phone, material mostly > 1 mm | Main camera, window L, no lens, with enough spacers to focus |

**iPhone**

| Model | Built-in macro | Route |
|---|---|---|
| 13 Pro, 14 Pro, 15 Pro, 16 Pro, 17 Pro, 18 Pro (and their Pro Max versions) | yes | A, or B for the best result |
| 16, 16 Plus, 17 | yes | A, or B for the best result |
| 14, 14 Plus, 15, 15 Plus and earlier non-Pro models | no (the ultra-wide is fixed-focus) | B |
| 16e, 17e, Air, SE | no (single rear camera) | B |

**Android.** Models vary too much to list, so check yours: open the Camera, move to about 3 cm from small print
and see whether it stays sharp (many phones show a flower icon or "Macro" when they switch).
- **Sharp at 2–3 cm using the ultra-wide camera**: route A. This covers most recent flagships, e.g. Google Pixel
  Pro models since the 7 Pro and Pixel 8 and later (*Macro Focus*), and Samsung Galaxy S Ultra since the S21 Ultra
  (*Focus enhancer*).
- **A separate 2 MP or 5 MP macro camera**: it focuses close but has too few pixels. Use route B.
- **Telephoto macro** (some Oppo, vivo, Xiaomi and OnePlus phones): it usually focuses from 10 cm or more, which
  is higher than the stand's tallest stack (61 mm). Use route B.
- **No close focus at all** (most mid-range phones and base Galaxy S models): route B.

### Route A: built-in macro mode (window L)

1. **Stand height: no spacer** (phone back 21 mm above the tray). Lay the phone so the **ultra-wide (0.5×) lens** is
   over the **L** line. To find which lens that is, switch the Camera to 0.5× and cover the lenses one at a time with a fingertip.
2. **iPhone:** leave the Camera at **1×** and let it switch to macro by itself when it gets close (a yellow flower
   icon appears on Pro models if *Settings → Camera → Macro Control* is on; leave the flower lit). Setting **0.5×**
   by hand does the same thing and stops it switching back.
3. **Android:** let the Camera switch to macro, or turn it on yourself (Pixel: flower icon; Samsung: *Focus
   enhancer* icon; others: a *Macro* or *Super macro* mode, sometimes under *More*).
4. Tap the tray to focus and shoot. Expect about 10–13 µm/px: the photo badge is usually **Check** at 200 µm and
   **Good** for coarser material. If it never sharpens, add the 10 mm spacer.
5. A large camera bump tilts the phone on the deck. That's fine; the dot grid corrects tilt in every photo.

### Route B: clip-on macro lens (window S, any phone)

1. **The lens.** Buy a standalone 10–15× clip-on macro lens, not a wide-angle/macro combo. Note its
   working distance (the gap from the front of the lens to the subject, typically 10–15 mm) and how far it sticks out from the phone's back.
2. **Mount it over the main (1×) camera.** To find it, open the Camera at 1× and cover the lenses one at a time with a
   fingertip; the one that blacks out the picture is the main camera. Take the phone case off if the clip can't sit
   flat, and centre the lens until the picture has no dark corners.
3. **Stop the phone switching cameras.** The clip lens only works on the camera it covers, and phones with a macro mode
   try to switch to the ultra-wide when something is close.
   - **iPhone with macro** (see the table): turn on *Settings → Camera → Macro Control*, then tap the flower icon
     in the Camera so it is **off**. Stay at **1×**.
   - **iPhone without macro** (14, 14 Plus, 15, 15 Plus, 16e, 17e, Air): just stay at **1×**. 0.5× uses the other
     camera (where there is one) and 2× is only a crop.
   - **Android:** stay at **1×** and turn off automatic macro (Pixel: tap the flower icon off; Samsung: tap the
     *Focus enhancer* icon off; others: look for *Auto macro* in the Camera settings).
4. **Stand height.** Start with **no spacer** (phone back 21 mm above the tray). For the lens to focus, the gap
   from the lens front to the tray must equal its working distance: 21 mm − lens protrusion ≈ working distance.
   - If it's sharp only *above* the tray, the lens needs more distance: add the 10 mm spacer.
   - If it needs to be *closer* than the stand allows, lower the deck. In `cad/stand.py`, reduce `MATE_TO_TRAY`
     (e.g. from 16 to 10 mm), run `python3 cad/stand.py` and reprint `base_lid`. The app's **Stand height** setting
     should then be the new phone-to-tray distance.
5. **Line it up** over window **S**: lay the phone so the clip lens sits in the deck opening on the engraved **S**
   line. Open **Align camera** and slide the phone until window S is found, the scale shows "resolution OK" and
   sharpness reads "sharp".
6. **Shoot.** Use **Take photo**, tap window S to focus, and keep the phone still. Window S is small (6 × 4 mm), so plan
   on 10–30 photos of fresh sub-samples to reach 500+ particles.
7. **Particle size limit:** in window S, particles above ~1.5 mm are often cut by the window edge and dropped.
   For coarse material (mostly > 1 mm), shoot window **L** without the clip lens using the main camera.
   At that scale it's fine for > 1 mm particles.

### If the live view and the photo disagree

**Align camera** uses the browser's camera stream, and on phones with several rear cameras the browser may pick a
different lens from the one the Camera uses for the photo. If the live view can't find the window or reads much
coarser than expected, skip it and judge by the badge on a test photo instead. If **Take photo** won't stay on the
lens you want, shoot with the phone's own Camera app and bring the pictures in with **Import photos**.

## 4. Step-by-step use

Nine diagrams: one setup step you do once, then eight steps per sample. The app screens show example values.

### Once: measure your tray's dot pitch
![Measure the dot pitch with calipers](docs/img/step0_pitch.svg)

With calipers, measure from the left edge of one dot to the left edge of the dot 30 places along (nominal 60.00 mm).
Divide by 30 and enter it in **Settings → Tray dot pitch**. Every size the app reports is scaled by this number.

### Step 1. Assemble the stand
![Exploded front view of the stand](docs/img/step1_assemble.svg)

Base body on a flat surface, lid onto its four pegs, then the deck. Add spacers only if the camera can't focus
without them (step 6 tells you). Start with **no spacer** for a clip-on lens or phone macro mode.
In the app's **Capture** tab, set **Stand height** to match what you stacked.

### Step 2. Pull the drawer out and spread the sample
![Top view of the tray with windows L and S](docs/img/step2_load.svg)

Sprinkle a small sub-sample thinly over one window and tap the tray to break up clumps.
Use window **L** with phone macro mode, or for coarse material. Use window **S** with a clip-on macro lens.
Aim for particles that mostly don't touch, covering about 10–20 % of the window.

### Step 3. Slide the drawer back in
![Cut-away side view, drawer sliding in](docs/img/step3_slide_in.svg)

Push until the face plate meets the base. Go gently so the particles don't shift into a pile.

### Step 4. Light it from below
![Cut-away side view showing the light path](docs/img/step4_light.svg)

**Outdoors**, turn the stand so the back or left-side port faces open sky or the sun.
**Indoors**, shine a phone torch or desk lamp into a port. Light bounces around the white chamber and comes up
through the tray, so particles appear as dark silhouettes on a bright background.

### Step 5. Lay the phone on the deck
![Top view of the deck with the phone in place](docs/img/step5_place_phone.svg)

Screen up, with the lens you are using over the point where the **L** (or **S**) groove crosses the centre groove.
With a clip-on lens, keep the Camera at **1×**; with built-in macro, let the phone switch to macro mode ([section 3a](#3a-setting-up-your-phone)). It doesn't have to be exact; the app finds the window itself.

### Step 6. Check alignment, resolution and focus
![The app's Align camera screen and what its messages mean](docs/img/step6_align.svg)

In the app, tap **Align camera (live check)**. The yellow box is the area that will be measured.

| The panel says | What to do |
|---|---|
| **resolution OK** and **sharp** | Go to step 7 |
| **marginal** | Usable. Fewer spacers, or window S with a clip-on lens, is better |
| **too coarse** | Move closer, or use window S with a clip-on macro lens |
| **soft – tap to focus** | Tap the tray on screen. If it never sharpens, the lens is too close: add a spacer |
| **Looking for the dot grid…** | Slide the phone until a window is in view, and check the light |

Tap **Done** when it looks right.

### Step 7. Take the photo and check its badge
![The Photos list with Good, Check and No result badges](docs/img/step7_shoot_check.svg)

Tap **Take photo**, tap the window to focus, hold still and shoot. The photo is analysed on the phone in a few seconds.
In **Photos**, each one gets a badge:

- **Good**: at least 20 px across 200 µm, sharp, and a clean grid fit. Keep it.
- **Check**: soft or a little coarse. Tap it to see why, and retake if you can.
- **Too coarse** or **No result**: not usable. Remove it and go back to step 6.

Tap any photo to see the outlines of what was measured.

### Step 8. Repeat, then read and export
![The Results screen with D10, D50, D90 and export buttons](docs/img/step8_results.svg)

Repeat steps 2–7 with fresh sub-samples until **Results** shows at least 500 particles. D10, D50 and D90 settle around there.
Then export a **Particles CSV** or **Size classes CSV** (opens the share sheet), or **Save to history** on the phone.
Brush the tray clean before the next sample.

### Settings worth knowing
- **Size measure**: ECD (default) or Feret min, which is closest to sieve size.
- **By volume** weights by particle volume (≈ mass for one material). It matches sieve and laser results better than **By count**.
- **Edge threshold**: keep *50 %* for opaque particles. Use *Automatic* for translucent ones (glass, salt).
- **Height correction**: on by default (assumes roughly equant particles). Turn it off for flakes and plates.

To change a diagram, edit `docs/make_diagrams.py` and run `python3 docs/make_diagrams.py`.

---

### Try it without a sample: demo photos

**Capture → Try a demo photo** loads one of three photos shipped with the app (`www/demo/`) and analyses it like
your own: a real hand-held photo of granules on an XL reference card, a synthetic stand-tray photo (window L,
90 backlit salt-like crystals) and a synthetic photo of irregular granules with a US quarter as the reference. Each is measured in
the mode it was made for, whatever mode is selected. Remove them from **Photos** before measuring a real sample.
The synthetic ones are rendered by `test/make_demos.js`, which also checks the measured sizes against the true ones.

## 4a. Quick estimate (no stand)

For a fast size check that beats judging by eye, switch **Capture → Quick estimate**. Results are shown as "≈" values rounded to two figures, with a typical-error line; use Precise mode with the stand when you need the 5 % figure.

| Reference | How | Typical error |
|---|---|---|
| **Printed reference card** (best) | Tap **Print reference cards (PDF)** in the app (also at `www/reference_cards.pdf`). Print at 100 % on heavy matte paper, check the 100 mm bar, cut, fold and glue each white/black pair. Sprinkle the sample inside the dotted frame: white side for dark particles, black side for light ones. Photograph hand-held from straight above with every dot in view. | about 3–8 % |
| **Coin or other round, flat object** | Choose the coin (US quarter, nickel, penny, dime, 1 or 2 euro) or enter a diameter. Spread the sample on a plain contrasting surface, lay the coin flat beside it, touching nothing, and shoot from straight above. Everything in the photo except the coin is measured. | about 5–10 % |

The card gives scale, tilt and lens distortion from its dots; a coin gives scale and tilt only. In both cases particles under 6 pixels across are marked "too small to size" and left out, and the app states that cut-off (typically 200–450 µm hand-held), so fines are missing from quick results. Move closer to lower it. `film/make_reference_cards.py` regenerates the card PDF.

## 4b. Stitching close-ups (finer detail over the whole card)

One photo of the whole large card is coarse (about 35 µm per pixel hand-held). To keep close-up resolution over the full 40 × 26 mm area, switch **Capture → Stitch close-ups** and use an **XL-M card** (in the same PDF; its outer row of dots has gaps).

1. Sprinkle a thin layer in the open area and do not disturb it between shots.
2. Take four close-ups, one over each corner. Each must show that corner of the dotted frame out to its outer row, and overlap its neighbours by about a quarter.
3. Watch the coverage map under the buttons: green is photographed, red is not. It reads "Whole open area covered" when you are done.

The gaps in the outer row tell the app where each close-up sits on the card, so every photo is calibrated on its own and placed in card coordinates. A particle seen in two photos is counted once (grey outline in the other photo). The XL-M card also works as an ordinary card in Quick estimate.

## 4c. Ignoring marks on the card or tray

Specks in the paper, printing flaws and stains can be detected as particles. On the Capture tab choose **Photograph the empty grid** and take one photo of the empty card or tray, the same way you photograph samples (same mode, side, distance and light). The app records where the marks are, in millimetres from the centre of the sample area, and in later photos ignores anything of similar size in the same place (blue outline). One record is kept per card side or tray window, on the device, until removed; retake it if the card is reprinted or gets dirty. It is not available with a coin reference.

## 5. Building the phone apps

The app is plain HTML/JS in `www/`. You can use it three ways:

**A. Web app (quickest).** Host `www/` on any HTTPS server (GitHub Pages, Netlify, an internal server), open it on the phone,
then *Share → Add to Home Screen* (iOS) or *Install app* (Android Chrome). It works offline after the first load.
Camera capture, import, analysis and export all work in Safari and Chrome. Local test: `npx http-server www`.

**B. Android app.**
```
npm install
npx cap sync android
npx cap open android        # Android Studio → Run, or Build > Generate Signed Bundle for Play
```
Camera and location permissions are already in `AndroidManifest.xml`.

**C. iOS app (Mac with Xcode 16+).**
```
./scripts/setup-ios.sh      # npm install, adds ios/, writes camera/photo/location usage strings, opens Xcode
```
In Xcode, choose your Team under *Signing & Capabilities*, then Run on your iPhone. For TestFlight or the App Store: *Product → Archive*.

After editing anything in `www/`, run `npx cap sync` again.

---

## 6. Validating on real samples (recommended before relying on 5 %)
1. **Scale and geometry:** place a glass **stage micrometer** (1 mm in 0.01 mm divisions, about $10) on window L. Its graduations sit 1 mm above the tray, so it reads about 3 % large at 31 mm. Better: use precision **steel or ruby balls** (grade G10–G25: 0.5, 1.0, 2.0 mm), which sit on the tray like real particles. ECD should read within 1–2 %.
2. **At 200 µm:** use a certified glass-bead size standard (e.g. Whitehouse Scientific, or NIST-traceable soda-lime microspheres around 200 µm). Compare D50 by count to the certificate.
3. Repeat in sunlight and indoors, and at each spacer height you plan to use.

---

## 7. Changing the design
- **Geometry:** edit constants at the top of `cad/stand.py` and run `python3 cad/stand.py` (needs `pip install cadquery`). It rewrites `cad/out/`. Open the STEP files in FreeCAD for viewing, measuring or further modelling.
- **Grid or windows:** edit `cad/layout.json` **and** the `LAYOUT` constant at the top of `www/core.js`. They must match.
- The app finds windows by the pattern of missing dots, so it works whichever way the phone is rotated.

## Known limits
- The size range is set by the window: 2000 µm particles fit window L comfortably but are only about 1/3 of window S's height. Use L for coarse material.
- Touching particles are split by watershed, which works for rounded grains. Heavily agglomerated or fibrous material needs thinner spreading.
- Very translucent particles can be partly missed. Use the *Automatic* threshold and check the outlines.
- 48 MP photos are downscaled to 16 MP (a WebView canvas limit). That's about the true optical resolution of quad-Bayer sensors anyway.
