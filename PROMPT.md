# Master Build Prompt — Ferrari 458 Spider Italia (Photorealistic 3D Browser Driving Experience)

> Use this comprehensive specification prompt to build or recreate the complete photorealistic, browser-playable **Ferrari 458 Spider Italia** driving experience set along a 6.72 km Amalfi Coast, Alpine Mountain Pass, and Lush Jungle loop in Italy.

---

## 1. Vision & Non-Negotiable Quality Bar

Build a **photorealistic, cinema-grade, browser-playable 3D Ferrari 458 Spider driving experience** set in Italy using **Three.js + TypeScript + Vite + Blender (Python `bpy` asset pipeline) + real CC0 Poly Haven photogrammetry textures, HDRIs, and 3D scans**.

### Hard Standing Constraints
1. **Strictly ZERO Text on Screen**:
   - `document.body.innerText.trim() === ""` at all times.
   - No titles, no HUD text, no numbers, no speedometer, no gear indicator, no control hints, no hover `title` tooltips, no labels anywhere in the DOM or canvas.
   - All controls must be minimal, icon-only glass UI (plus an icon-only continuous Day-to-Night slider) that is **fully hidable**.
2. **Locked 60 FPS Performance**:
   - Direct hardware WebGL2 MSAA (`antialias: true`, `pixelRatio <= 1.5`) + native `THREE.AgXToneMapping` + `THREE.SRGBColorSpace` (never ACES Filmic, which desaturates Rosso Corsa red into washed-out pink/salmon).
   - GPU `InstancedMesh` batching for all architecture, trees, shrubs, ferns, rocks, lamps, and props.
   - Zero console errors, zero WebGL warnings, zero runtime exceptions.
3. **Photorealism Over Shortcuts**:
   - Never use crude box primitives for the Ferrari, houses, church, or trees.
   - Use an authentic high-poly CAD-proportioned **Ferrari 458 Spider** (Draco-compressed `.glb` prepared in Blender) with an articulated pro racing driver inside, real Poly Haven 2K PBR textures & HDRIs, real Poly Haven photogrammetry 3D trees/ferns/shrubs/rocks, multi-wing Italian Positano villas and a Baroque church built in Blender, and a GPU-FFT + directional marching-swell ocean.
4. **Open Italian Road (No Other Cars)**:
   - Zero AI traffic cars on the highway — the entire 6.72 km loop is exclusively for the Ferrari.

---

## 2. Tech Stack & Project Architecture

- **Frontend / Engine**: Vite 6 + TypeScript 5.8 + Three.js (`^0.174.0`) + WebGL2 + Web Audio API
- **3D Asset Pipeline**: Blender (`bpy` headless Python scripts) + Draco mesh compression + Poly Haven CC0 API (`scripts/fetch_assets.py`)
- **Automated Visual Verification**: Headless Chromium (`playwright-core` with Metal/ANGLE WebGL) rendering screenshots across key views, times of day, speeds, and motion frames (`scripts/verify.mjs`)
- **Dev Server**: `http://127.0.0.1:5188/`

### Core Module Layout (`src/`)
- `src/main.ts` — Application bootstrap, 120 Hz fixed-timestep physics accumulator, keyboard & 360° mouse orbit/pan/zoom input wiring, live CubeCamera reflection refresh, and `window.__FERRARI_ITALIA__` verification API.
- `src/assets.ts` — Parallel loader for Draco `.glb` models, 3 Poly Haven HDRIs (`noon`, `golden`, `dusk`), 2K PBR maps (`asphalt_02`, `cliff_side`, `hillside`, `castle_wall_varriation`, `clay_roof_tiles_02`, `painted_plaster_wall`), procedural Italian lane-line/tire-wear highway composite, and opaque alpha-cutout (`alphaTest`, `depthWrite: true`) foliage fix.
- `src/ferrari.ts` — Ferrari 458 Spider runtime rig, unsprung double-wishbone wheel separation, dynamic `192×192` CubeCamera reflections, concours detail package (curved carbon splitter, flush carbon skirts, Pininfarina side badges, titanium roll hoops, red-head F136 V8 engine bay plenums, heat-blued titanium triple exhaust rings, Brembo rotor hats), Prancing Horse emblem textures (zero text), pro driver head-turn animation, live steering wheel + tachometer needle + 5 F1 shift LEDs, and volumetric triple-silencer afterburner fire.
- `src/physics.ts` — Curvilinear spline driving physics with automatic **Cruise-Hold** speed maintenance, **zero-collision** magnetic railing cushion, 4-wheel exact piecewise-linear road-crown surface plane alignment, 7-speed dual-clutch transmission (up to 9,000 RPM, ~338 km/h top speed), and high-speed-gated exhaust silencer flame triggering.
- `src/camera.ts` — 12-shot exterior-only Maranello auto-cinema director (never locked behind the car, zero interior shots, S-curve easing, telephoto focal-length zooms, subtle corner banking roll, full cliff/parapet clearance) + 6 manual playable cameras (`chase`, `close`, `orbit`, `hood`, `cockpit`, `fender`) + buttery-smooth 360° mouse rotate/zoom/pan.
- `src/track.ts` — 32-waypoint closed `CatmullRomCurve3` (~6.72 km) cycling through Positano cliffs, Amalfi Corniche, coastal Galleria tunnel, 20-arch Roman stone viaduct over a turquoise cove, high Alpine mountain pass (154 m summit + mountain tunnel), lush 1.15 km jungle crossing, Tuscan cypress ridge, and Belvedere coastal dive.
- `src/world.ts` — Spline-conforming crowned highway & curbs, stone parapets, wrought-iron Italian streetlamps with dusk halos, curve-conforming 20-arch Roman viaduct with sea-level cutwaters, twin mountain tunnels, photogrammetry rock cliffs, Alpine peaks, exact vertical `THREE.Raycaster` (`sampleTerrainY`) grounding for every villa/church/tree/fern/shrub (zero floating objects), Positano villas & Baroque Santa Maria Assunta church, Mediterranean forest, dense jungle crossing, Capri Faraglioni sea stacks, bobbing coastal yachts, fireflies, and circling seagulls.
- `src/environment.ts` + `src/sea/{fftPipeline.ts, spectrum.ts, oceanSystem.ts}` — Continuous 24-hour sky dome (Midday → Golden Hour → Blazing Golden-Crimson Sunset → Twilight → True Pitch-Dark Starry Moonlit Night with 1,800 3D stars + Milky Way + cratered full moon), static world-anchored polar ocean mesh, 8 directional marching trochoidal swell trains (`evalMediterraneanSwell`), unidirectional dual-cascade WebGL2 Radix-2 Cooley-Tukey GPU IFFT waves (`148 m` + `24 m`), bubbly lacy Storm Run sea foam, coastal surf breakers, and living tide height.
- `src/audio.ts` — Physically modeled Ferrari 458 4.5L F136 flat-plane V8 Web Audio synthesizer (8-cylinder firing order `1-8-3-6-4-5-2-7`, 4 seamless crossfaded RPM loops, 125 Hz dual-pass high-pass + 195 Hz mud-cut EQ, exhaust bypass valves, tunnel convolution reverb, shift crackles, lift-off overrun burbles, and pink-noise airflow).
- `src/hud.ts` + `index.html` + `src/style.css` — Zero-text top-right glass icon dock with continuous Day↔Night slider, camera/cinema/audio icons, chevron hide/reveal toggle (`H` key + invisible corner hover hotzone), sleek 2.35:1 anamorphic cinema letterbox bars, and optical lens vignette (active only in Cinema Mode).
- `src/textures.ts` & `src/vfx.ts` — Procedural PBR textures (carbon weave, cross-drilled carbon-ceramic brake rotors, Pirelli P-Zero tire tread/normal, paint metallic flake, 4-tire ambient occlusion contact shadow) and subtle speed/drift visual effects.

---

## 3. Detailed Feature Specifications

### 3.1 Authentic Ferrari 458 Spider & Concours Detailing (`blender/prepare_real_ferrari_458.py`, `src/ferrari.ts`)
- **Base Vehicle**: Authentic high-poly Ferrari 458 Spider CAD `.glb` with properly separated rigging hierarchy:
  - `Carrier_wheel_fl`, `Carrier_wheel_fr` (steering knuckles + yellow Brembo calipers) → `wheel_fl`, `wheel_fr` (forged 5-spoke star rims, cross-drilled ceramic rotors, tires, lugs, wheel center caps).
  - `Carrier_wheel_rl`, `Carrier_wheel_rr` → `wheel_rl`, `wheel_rr`.
  - `Driver_Rig` & `Driver_Head` (sculpted GT3 racing driver in carbon-fiber helmet with Rosso stripe & iridium mirror visor; helmet subtly turns into corner apexes and leans with body roll).
  - `steering_wheel` (live rotation synced to steering angle + 5 progressive F1 shift LEDs) and `Dash_Tach_Pivot` / `Dash_Tach_Needle` (Giallo Modena yellow zero-text tachometer dial with sweeping live needle).
- **Authentic Cavallino Rampante Badges (Strictly Zero Letters/Text)**:
  - High-DPI `512×512` procedural Prancing Horse emblems with Italian Tricolore header bars on both front fender Scuderia shields and the front hood badge, plus circular yellow Prancing Horse center caps with machined chrome bezels on all 4 forged wheels (`flipY = false` matching glTF UVs).
- **Multi-Coat Materials & Live Reflections**:
  - `192×192` real-time `THREE.CubeCamera` (`HalfFloatType`, mipmapped, refreshed every 4th frame) mapped onto all glossy surfaces so Italian cliffs, villas, sunset sky, trees, and ocean visibly glide across the bodywork.
  - **Rosso Corsa 322 Paint**: `#840005` base, subtle metallic flake normal map (`0.014`), `metalness: 0.12`, `roughness: 0.09`, `clearcoat: 1.0`, `clearcoatRoughness: 0.012`, `envMapIntensity: 1.28`.
  - **Deep Jewel Ruby Taillights**: `MeshPhysicalMaterial` (`#380002` albedo, `#e60008` emissive at `0.95` cruise → `3.05` braking, `clearcoat: 1.0`, `roughness: 0.06`) calibrated so AgX tone mapping renders deep Ferrari ruby rings instead of salmon-pink.
  - **Diamond-Cut Forged 5-Spoke Rims**: `#c4ccd8`, `metalness: 0.96`, `roughness: 0.11`, `envMapIntensity: 1.85` + **two-piece anodized billet Brembo floating rotor hats** inside all 4 spinning wheels + **Giallo Modena yellow Brembo calipers** (`#ffd000`).
  - **Pirelli P-Zero Tires**: `#1a1c22` satin vulcanized rubber (`roughness: 0.56`, `metalness: 0.06`) with procedural tread diffuse & normal maps so sidewalls catch realistic sunlit sheen.
  - **Open Spider Interior**: Rich Nero & Cuoio saddle-tan leather contrast (`#282224` & `#964b22`) + carbon-fiber trim visible in overhead & crane views.
- **Concours 3D Detail Hardware (`buildConcoursFerrariDetails`)**:
  - **Curved Pininfarina-Conforming Carbon Front Aero Lip**: `THREE.ExtrudeGeometry` following the exact quadratic curve of the 458 nose (`±0.78 m` tapering cleanly back along the bumper curve — never a blocky straight rectangle).
  - **Flush Carbon Side Skirt Blades** tucked tightly along the lower sills + **recessed metallic Pininfarina flank badges**.
  - **Twin Brushed-Titanium Anti-Roll Hoops** behind the Spider headrests.
  - **Sculpted Wrinkle-Red Ferrari F136 4.5L V8 Engine Assembly** visible beneath the rear engine deck louvers: dual `#ba0c12` cast-aluminum intake plenums with billet aluminum longitudinal cooling fins, central carbon airbox, and brushed aluminum strut cross-brace.
  - **Precision Mirror-Chrome & Heat-Blued Titanium Triple Center Exhaust Tips** at `x ∈ {-0.102, 0.0, +0.102}, y = 0.412, z = -2.235`.

### 3.2 Earned High-Speed Triple-Silencer Exhaust Fire (`src/physics.ts`, `src/ferrari.ts`)
- **Trigger Rules (Never Constant / Spammy)**:
  - Normal low- and mid-speed acceleration stays completely clean (`exhaustFlame === 0`).
  - Continuous accelerating flames ignite **only once speed crosses 225 km/h (`62.5 m/s`)** while actively holding throttle and accelerating, ramping smoothly to full intensity toward 340 km/h.
  - **`Shift` Boost** ignites immediate racing afterburner flames above ~173 km/h (`48 m/s`).
  - Brief crisp redline upshift / aggressive downshift backfire pops trigger only above ~185 km/h (`51.5 m/s`) or while boosting.
  - Releasing throttle to cruise or braking extinguishes the flames cleanly.
- **Volumetric 3-Layer Flame Visuals**:
  - Per each of the 3 center pipes: tapered outer orange-amber cone (`radius 0.046 → 0.002`, `length 0.58 m`) + crossed horizontal & vertical volumetric flame fins (sharp `pow(1 - v, 1.35)` needle taper) + inner electric cyan-white afterburner core cone (`#88e8ff`) + incandescent throat glow disc.
  - `THREE.AdditiveBlending`, `depthWrite: false`, `toneMapped: false` (vibrant HDR fire under AgX), independent high-frequency per-pipe turbulent flicker, center pipe slightly longer (`1.16×`), and a warm flickering rear `PointLight('#ff6e1a')` reflecting fiery glow onto the carbon diffuser and asphalt.

### 3.3 Exact 4-Wheel Grounding & Unsprung Suspension (Zero Floating) (`src/physics.ts`, `src/ferrari.ts`, `src/textures.ts`)
- **Exact Piecewise-Linear Road Surface Sampling**:
  - Match the road cross-section mesh (`[-hw, -hw/2, 0, hw/2, hw]` with crown heights `[0, 0.05, 0.08, 0.05, 0]`) via `sampleRoadCrownY(lat)`.
  - Sample all 4 tire contact points (`FL`, `FR`, `RL`, `RR` at `±1.32 m` longitudinal, `±0.84 m` lateral) along `track.sampleAtS(...)` to compute the exact 4-wheel ground plane normal, pitch over hill crests, cross-crown tilt, and center elevation minus `1.6 cm` realistic loaded rubber deflection (`-0.016 m`). Never add arbitrary positive air-gap offsets.
- **Unsprung Double-Wishbone Wheel Separation**:
  - At initialization, compute `THREE.Box3` across all 4 tire meshes to seat local `y = 0.000` exactly on the rubber contact patch.
  - Detach all 4 wheel carriers (`Carrier_wheel_fl/fr/rl/rr`) into an unsprung `wheelsGroup` directly under `root`, separate from `bodyGroup`.
  - When `bodyGroup` squats under acceleration, dives under braking, or rolls through curves, **all 4 tires stay 100% locked flat on the tarmac**.
- **Ground-Hugging 4-Tire Contact Shadow**:
  - `256×512` `contactShadow` texture combining a tight underbody sill ambient occlusion core with **4 dedicated ultra-dark tire contact-patch occlusion blobs** aligned precisely to front (`z = +1.155 m`) and rear (`z = -1.495 m`) axles (`polygonOffset: true, factor: -2, units: -2` at `y = 0.022 m`).

### 3.4 Smooth Driving Physics, Cruise-Hold & Zero Collisions (`src/physics.ts`)
- **Fixed 120 Hz Sub-Step Simulation**: Eliminates all frame-rate steering stutter and jitter.
- **Automatic Cruise-Hold**:
  - Pressing `W` / `Up` accelerates smoothly and raises maintained `cruiseSpeed`; pressing `S` / `Down` brakes smoothly and lowers `cruiseSpeed`.
  - Releasing `W`/`S` holds your exact driving speed smoothly with zero drag decay.
  - Hands-off steering gently follows Italian road curves automatically so you can freely orbit/zoom around the Ferrari with the mouse while cruising.
- **Zero-Collision Magnetic Railing Cushion**: Smooth invisible lateral centering near road edges (`softLat` → `hardLat`) prevents hitting, bouncing off, or scraping railings with zero speed loss.
- **Controls**: `W/A/S/D` or Arrow keys (drive), `Shift` (boost), `Space` (handbrake drift), `Left-Drag` (360° orbit), `Right-Drag` or `Shift+Drag` (pan), `Mouse Wheel` (zoom `2.35 m–26 m`), `Double-Click` (reset view), `C` / `1–6` (manual cameras), `V` (toggle Cinema Mode), `N` (next cinema shot), `T` (cycle time of day), `M` (mute/unmute audio), `H` (hide/show dock), `R` (reset).

### 3.5 12-Shot Maranello Exterior Auto-Cinema Director (`src/camera.ts`, `src/style.css`, `src/hud.ts`)
- **Strictly Exterior Shots Only**: Never include an inside-car / cockpit shot in auto-cinema sequences (`driver_cockpit` removed completely; cockpit POV remains accessible only via manual camera mode `C` / `5`).
- **Always Multi-Angle (Even While Driving)**: Never lock Cinema Mode to rear-chase when `W`/`A`/`S`/`D` is pressed. Auto-cinema continuously cycles through **12 distinct luxury shots** using S-curve easing (`easeInOutSine`), telephoto prime focal-length zooms (`30°–38°`), subtle gyro-stabilized corner banking roll (`±0.048 rad`), and full seaward parapet + inland cliff anti-clipping clearance:
  1. `hero_front_34` — Knee-high rising Russian Arm front-3/4 lead (`34° → 30°`).
  2. `overhead_birds_eye` — High top-down drone (`y = 13.8 → 18.2 m`) framing the open Spider, dark curved highway, stone parapet, and turquoise ocean waves.
  3. `side_profile_rolling` — Pure Top Gear `30°` telephoto rolling side-profile against the sea.
  4. `scuderia_wheel_dolly` — Razor-low macro dolly across spinning 5-spoke forged wheel, yellow Brembo caliper, Scuderia fender shield, and helmeted driver.
  5. `seaward_heli_sweep` — Elevated inland-cliff helicopter (`y = 7.2 → 10.6 m`) looking outward over the Ferrari and sprawling Tyrrhenian Sea.
  6. `high_front_crane` — Sweeping high diagonal front crane showcasing the open cockpit, titanium roll hoops, hood reflections, and coast.
  7. `velvet_orbit_arc` — Slow stately 155° showroom-in-motion crane arc around nose, flank, and Spider deck.
  8. `low_fender_mirror_sweep` — Tight motorsport flank & side-mirror speed rush.
  9. `hero_rear_34` — Golden-ratio rear 3/4 haunch showcasing ruby LEDs, red V8 louvers, and triple exhaust.
  10. `viaduct_aerial_crane` — High wide scenic drone (`y = 9.2 → 13.4 m`) over viaduct arches, cove, mountains, and jungle.
  11. `low_front_splitter_rush` — Asphalt-skimming front grille, chrome Cavallino, curved carbon lip, and LED eyes.
  12. `trackside_flyby` — Elevated cliffside telephoto ambush (`24°–42°`) as the Ferrari screams past.
- **Anamorphic Cinema Framing**: Sleek `4.8vh` (max `46px`) pure black top/bottom letterbox bars, delicate optical radial edge vignette, smooth `0.24 s` dark shutter veil on angle cuts, and automatic top-right dock downward offset (`calc(min(4.8vh, 46px) + 12px)`) — all retract smoothly when exiting Cinema Mode.

### 3.6 Living 6.72 km Italian World, Architecture & Photogrammetry Flora (`src/track.ts`, `src/world.ts`, `blender/`)
- **Closed 6.72 km Grand Tour Loop**: Positano cliffside village → Amalfi Corniche → coastal Galleria tunnel → curve-conforming **20-arch Roman stone viaduct** with spandrel masonry, stone cornice, parapet pilasters, and sea-level cutwaters spanning a turquoise yacht cove → High Alpine Mountain Pass climbing to 154 m with mountain summit tunnel → **1.15 km dense tropical/Mediterranean Jungle Crossing** → Tuscan cypress & olive ridge → Belvedere coastal curves back to Positano.
- **Authentic Italian Architecture (`blender/build_italy_assets.py`)**: Multi-wing Positano hillside villas with recessed shuttered windows on all 4 facades, stone quoins, ground portico arcades, Juliet balconies, terracotta tile roofs, and wooden pergolas, plus the Baroque **Santa Maria Assunta** church with articulated side aisles, clerestory windows, and Majolica tiled dome. Warm emissive villa windows & streetlamp halos illuminate seamlessly from golden sunset into starry night.
- **Real Poly Haven Photogrammetry Trees & Foliage (`blender/build_real_photogrammetry_trees.py`)**:
  - Replace all flat procedural/Canvas2D foliage with real CC0 Poly Haven 3D scanned botanical models: `island_tree_01` (jungle canopy), `island_tree_02` (coastal oak), `fern_02` (jungle fern with merged RGBA alpha mask), `shrub_02` (Mediterranean shrub with merged RGBA alpha mask), plus real photographed conifer needles/fronds for `tuscan_cypress.glb`, `stone_pine.glb`, and `jungle_palm.glb`.
  - **Critical glTF Foliage Fix**: Switch alpha-blended leaf materials to opaque alpha cutout (`transparent = false`, `alphaTest = 0.42`, `depthWrite = true`, `side = THREE.DoubleSide`) so leaves never disappear against the sky dome or sort incorrectly.
- **Zero Floating Trees or Buildings**: Enable temporary double-sided terrain raycasting during world build and ground every single tree, fern, shrub, rock, and hillside villa directly onto the exact terrain triangle height via vertical `THREE.Raycaster` (`sampleTerrainY`) with slight root embed (`-0.25 m` to `-0.8 m`).

### 3.7 Non-Vibrating Rolling Ocean & Continuous 24-Hour Sky (`src/environment.ts`, `src/sea/`)
- **Zero-Vibration Static World-Space Ocean Mesh**:
  - Never snap an ocean grid to `cameraPosition` (`snapCam` jumps 25–45 times/sec while driving at 200+ km/h and creates severe vertex vibration!).
  - Instead, construct a **100% static world-anchored polar ocean mesh** (`buildPeninsulaOceanGeo(320, 136)`) centered on `(0, 0)` with ultra-dense radial rings across the entire coastal zone (`r = 640–2,020 m`) expanding quadratically to the `5,400 m` horizon.
- **Smooth Coherent Marching Ocean Motion**:
  - **8 Directional Marching Trochoidal Swell Trains (`evalMediterraneanSwell`)**: Evaluated in BOTH `OCEAN_VERT` (physical 3D vertical heave + horizontal Gerstner roll) and `OCEAN_FRAG` (exact analytical per-pixel slopes), obeying deep-water dispersion $\omega = \sqrt{g k}$ (`λ = 148 m` down to `10.2 m`), all propagating coherently forward so wave fronts unmistakably roll across the sea.
  - **Unidirectional Dual-Cascade WebGL2 GPU-FFT (`128×128 × 2`)**: Radix-2 Cooley-Tukey GPU IFFT with JONSWAP/TMA spectrum (`148 m` + `24 m` patches, forward-biased unidirectional spread `directionality: 0.96` to eliminate standing-wave bobbing), advected smoothly with the prevailing ocean current.
  - **Beer-Lambert Seawater Optics & Storm Run Lacy Foam**: True Schlick Fresnel (`F0 = 0.02`), deep cobalt-to-turquoise shallow cove absorption, translucent subsurface-scattered sunlit crests, broad traveling sun/sunset/moonlight specular ribbons, advected Langmuir wind foam streaks, bubbling lacy sea-foam filigree, natural ~6.8 m/s shoreward coastal breakers (zero fast strobing), boiling surf around the Capri Faraglioni sea stacks, distance-attenuated capillary micro-normals (zero horizon grain/aliasing), and a continuous `~1.45 m` living tidal height cycle lifting the moored coastal yachts.
- **Continuous Day → Sunset → Pitch-Dark Starry Night Cycle (`timeOfDay ∈ [0..1]`)**:
  - `0.00` Brilliant Summer Midday → `0.34` Warm Amalfi Golden Hour → `0.58` **Blazing Golden-Crimson Mediterranean Sunset** (low glowing sun orb, coral-gold horizon bloom, crimson-violet backlit clouds, fiery ocean path) → `0.76` Deep Indigo Twilight → `1.00` **True Pitch-Dark Starry Moonlit Midnight** (`sunInt: 0.15`, `hemiInt: 0.06`, `envInt: 0.032`, `exposure: 0.88`, Milky Way band, procedural twinkling star dust + 1,800 crisp 3D multi-hue stars, cratered full moon with silvery water reflection, glowing Positano windows, streetlamp halos, fireflies, and intense xenon Ferrari headlights).

### 3.8 Authentic Ferrari 458 F136 Flat-Plane V8 Web Audio Engine (`src/audio.ts`)
- Physically synthesize **4 seamless crossfaded RPM exhaust-pulse loops** (`1800 / 3600 / 5900 / 8200 RPM`) modeling the F136 8-cylinder alternating-bank firing order (`1-8-3-6-4-5-2-7`), 4-into-1 tubular header metallic formants (`540–1060 Hz` & `1180–2330 Hz`), crisp 2nd/3rd flat-plane overtones, and hot gas breath.
- Apply a **dual-pass 125 Hz Butterworth high-pass filter** inside the buffers plus a **195 Hz mud-cut EQ** to completely eliminate annoying low-frequency bass drone or buzzy sawtooth artifacts.
- Modulate exhaust bypass valves dynamically between smooth cruise and screaming WOT acceleration, add procedural tunnel reverberation when entering mountain/coastal tunnels, sharp metallic upshift/downshift crackles, lift-off overrun burbles, and pink-noise coastal wind + tire scrub.

### 3.9 Minimal Zero-Text Hidable Glass Dock (`index.html`, `src/style.css`, `src/hud.ts`)
- Top-right frosted-glass pill containing **only icons** (zero text, zero `title` attributes, no redundant day/night toggle button):
  1. Continuous **Day ↔ Night progress slider** flanked by crisp sun and crescent-moon/star SVG icons.
  2. **Camera Cycle** SVG button (`C`).
  3. **Auto-Cinema Toggle** SVG button (`V`).
  4. **Audio Mute/Unmute** SVG button (`M`).
  5. **Hide Dock Chevron (`›`)** SVG button (also toggled via `H`).
- When hidden, the dock glides smoothly off-screen and an **invisible top-right hover zone** (`#hud-reveal-zone`) softly fades in a single frosted circular restore button (`‹`) only when the cursor enters the corner.

---

## 4. Verification & Acceptance Checklist

Before finishing, always run `npm run build` (`tsc --noEmit && vite build`) and automated headless Chromium Playwright verification (`scripts/verify.mjs`) and **visually inspect rendered screenshots** confirming every criterion below:

- [ ] **Zero Text**: `document.body.innerText.trim().length === 0` (no text, numbers, tooltips, or speedometer).
- [ ] **Zero Errors & 60 FPS**: Zero console/page errors, locked `60 FPS`, clean WebGL2 AgX output.
- [ ] **Zero Other Cars**: Empty Italian coastal, viaduct, mountain, and jungle roads (`trafficCount === 0`).
- [ ] **Exact Tire Grounding**: Low-angle wheel macro, side profile, mountain crest, and hard cornering screenshots show all 4 Pirelli tires firmly planted on the tarmac with tight 4-tire contact shadow occlusion and zero wheel lift.
- [ ] **Concours Car Detailing**: Visible Cavallino Rampante badges (hood, fenders, all 4 yellow wheel caps), curved carbon front lip, flush carbon skirts, Pininfarina side badges, titanium Spider roll hoops, red-head F136 V8 louvers, heat-blued titanium triple exhaust tips, ruby jewel LED taillights, and helmeted driver.
- [ ] **Gated Exhaust Fire**: Zero flames when accelerating at low/mid speed (e.g. `105 → 165 km/h`); vivid tapered orange-gold & cyan-core triple-silencer flames erupt past `225 km/h` (or under `Shift` boost) and extinguish cleanly on steady cruise hold.
- [ ] **12-Shot Exterior Cinema**: Auto-cinema cycles through overhead bird's-eye, side profile, seaward helicopter, high front crane, wheel macro, fender rush, luxury orbit, front grille, rear 3/4, and flyby shots — even while pressing `W/A/S/D` — with zero interior shots and sleek 2.35:1 anamorphic framing.
- [ ] **Rolling Non-Vibrating Ocean**: Multi-frame coastal & overhead ocean captures (`t0`, `t+1.5s`, `t+3.0s`) show smoothly marching swells and flowing lacy foam with zero camera-snap vibration or static tiling.
- [ ] **Full Sky Cycle & Hidable Dock**: Midday, blazing golden-crimson sunset (`t = 0.58`), and true pitch-dark starry moonlit night (`t = 0.99`) render richly, and the top-right glass dock hides/restores cleanly via chevron click or `H`.
