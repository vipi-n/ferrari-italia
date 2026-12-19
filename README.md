# Ferrari 458 Spider Italia 🇮🇹

A photorealistic, cinema-grade **Ferrari 458 Spider** 3D browser driving experience set along a **6.72 km Italian Grand Tour loop** spanning Positano coastal cliffs, a 20-arch Roman stone viaduct, a 154 m Alpine mountain pass, twin mountain tunnels, and a dense jungle crossing.

Built with **Three.js, TypeScript, Vite, WebGL2 (AgX + MSAA), Blender (`bpy`), and CC0 Poly Haven photogrammetry assets** — designed for a locked **60 FPS** with **strictly zero on-screen text**.

![Ferrari 458 Spider Sunset Coast](media/hero_sunset.jpg)

<p align="center">
  <img src="media/front_positano.jpg" width="49%" alt="Positano Front Profile" />
  <img src="media/overhead_coast.jpg" width="49%" alt="Overhead Mediterranean Coast" />
</p>

![Starry Night Triple Exhaust Fire](media/night_exhaust_fire.jpg)

---

## Highlights

- **Concours-Grade Ferrari 458 Spider**: Authentic CAD-proportioned Pininfarina bodywork with live `192×192` CubeCamera reflections, multi-coat Rosso Corsa 322 clearcoat, Cavallino Rampante emblems (hood, fender shields, and all 4 yellow forged wheel caps), curved carbon front aero lip, flush carbon skirts, brushed-titanium Spider roll hoops, wrinkle-red F136 V8 engine plenums under the rear louvers, heat-blued titanium triple center exhaust tips, two-piece Brembo floating rotor hats, deep ruby LED taillights, and an articulated helmeted racing driver.
- **Exact 4-Wheel Grounding & Cruise-Hold Physics**: Fixed 120 Hz curvilinear driving physics with automatic speed hold, zero-collision magnetic railing cushion, exact 4-wheel road-crown surface alignment, and unsprung double-wishbone wheel separation so all 4 tires stay glued flat to the asphalt.
- **High-Speed Triple-Silencer Exhaust Fire**: Volumetric orange-amber & electric-cyan exhaust flames ignite past **225 km/h** while accelerating (or under `Shift` boost) and extinguish cleanly on steady cruise.
- **12-Shot Exterior Auto-Cinema Director**: Automatically cycles through overhead bird's-eye drone, pure rolling side profile, seaward helicopter, high front crane, low wheel/Brembo macro, fender mirror rush, slow 155° beauty arc, asphalt-skimming front grille, viaduct aerial drone, rear 3/4 haunch, and cliffside telephoto flyby with sleek 2.35:1 anamorphic framing.
- **Rolling Non-Vibrating Ocean & Continuous 24h Sky**: Static world-anchored polar ocean mesh with 8 directional marching trochoidal swell trains + unidirectional dual-cascade WebGL2 GPU-FFT waves, bubbly lacy sea foam, coastal breakers, living tides, and a continuous Midday → Golden Hour → Blazing Sunset → Pitch-Dark Starry Night slider.
- **Physically Modeled F136 Flat-Plane V8 Audio**: Web Audio API 8-cylinder firing-order exhaust pulse synthesis across 4 crossfaded RPM bands with exhaust bypass valves, tunnel reverb, shift crackles, and zero bass drone.
- **Zero-Text Hidable Glass Dock**: Minimal icon-only top-right dock with Day↔Night slider, camera/cinema/audio toggles, and a chevron hide/restore control (`H`).

---

## Quick Start

```bash
npm install
npm run dev
```

Open **http://127.0.0.1:5188/** in a WebGL2-capable browser.

### Production Build

```bash
npm run build
npm run preview
```

---

## Controls

| Input | Action |
|---|---|
| `W` / `↑` | Accelerate (raises maintained cruise speed; ignites triple-silencer fire past 225 km/h) |
| `S` / `↓` | Brake (lowers maintained cruise speed) |
| `A` / `D` or `←` / `→` | Steer |
| `Shift` | Overboost + racing afterburner flames |
| `Space` | Handbrake drift |
| `Left-Drag` | Free 360° camera orbit |
| `Right-Drag` / `Shift+Drag` | Pan camera |
| `Mouse Wheel` | Zoom in / out (`2.35 m – 26 m`) |
| `Double-Click` | Reset orbit zoom & framing |
| `V` | Toggle 12-Shot Exterior Auto-Cinema Mode |
| `N` | Skip to next Cinema shot |
| `C` or `1–6` | Cycle / select manual camera modes (`chase`, `close`, `orbit`, `hood`, `cockpit`, `fender`) |
| `T` | Cycle time of day (or drag top-right sun↔moon slider) |
| `M` | Mute / unmute F136 V8 engine audio |
| `H` | Hide / reveal the top-right icon dock |
| `R` | Reset Ferrari on track |

---

## Repository Structure

```text
ferrari-italia-github/
├── index.html              # Zero-text canvas shell, anamorphic cinema bars & icon dock
├── package.json            # Dependencies & Vite scripts
├── tsconfig.json           # TypeScript strict bundler configuration
├── vite.config.ts          # Vite dev/build config (base: './')
├── PROMPT.md               # Full detailed project specification prompt
├── media/                  # Showcase renders
├── src/
│   ├── main.ts             # Game loop, 120 Hz physics stepping, controls & CubeCamera sync
│   ├── ferrari.ts          # Ferrari 458 Spider rig, concours details, badges & exhaust fire
│   ├── physics.ts          # Curvilinear physics, Cruise-Hold, 4-wheel road grounding & flame gate
│   ├── camera.ts           # 12-shot Maranello cinema director & 360° mouse orbit rig
│   ├── track.ts            # 6.72 km closed Amalfi/Viaduct/Alpine/Jungle spline
│   ├── world.ts            # Road, viaduct, tunnels, cliffs, villas, church & raycast-grounded flora
│   ├── environment.ts      # 24h sky dome, stars, moon, lighting & marching-swell ocean shader
│   ├── sea/                # WebGL2 Radix-2 GPU IFFT, JONSWAP/TMA spectrum & wave cascades
│   ├── audio.ts            # Physically modeled Ferrari 458 F136 flat-plane V8 Web Audio engine
│   ├── assets.ts           # Parallel Draco GLB, HDRI & 2K PBR texture loader
│   ├── textures.ts         # Procedural carbon, brake rotor, tire tread & 4-tire contact shadow maps
│   ├── hud.ts              # Zero-text hidable glass dock & anamorphic cinema bar state
│   ├── vfx.ts              # High-speed & drift visual effects
│   └── style.css           # Glass dock, Day/Night slider & 2.35:1 cinema matte styling
├── public/assets/          # Active runtime Draco decoder, HDRIs, 2K PBR textures & GLB models
├── blender/                # Headless Blender (bpy) scripts used to build & optimize 3D assets
└── scripts/                # Poly Haven asset downloader & Playwright visual verification runner
```

See [PROMPT.md](PROMPT.md) for the complete architecture and recreation prompt.
