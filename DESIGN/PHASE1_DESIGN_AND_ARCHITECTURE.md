# SOLARIS: THE LAST EXPEDITION
## Phase 1 — Design, Technical Architecture & Visual Direction

---

## 1. Specification Analysis & Core Pillars

**SOLARIS: THE LAST EXPEDITION** is a standalone 3D open-world space exploration and sci-fi mystery adventure set entirely in our Solar System in the year **2347**. All communication with Earth has gone dark, colonies have fallen silent, and an anomalous transmission is pulsing from beyond Neptune.

### Core Design Pillars
1. **Grounded Wonder**: Recognizable, scientifically inspired planets, moons, orbital mechanics, and survival hazards blended with atmospheric sci-fi mystery (inspired by *The Expanse*, *Interstellar*, *2001: A Space Odyssey*, and *No Man's Sky*).
2. **Non-Linear Discovery**: Environmental storytelling through silent orbital stations, abandoned settlements, research logs, microbial/biological anomalies, and ancient subterranean structures—never forcing a linear corridor.
3. **Dual-Target Parity from Day One**: Every system is engineered from a single TypeScript + Three.js codebase to build both a **native macOS desktop application** (Electron, Apple Silicon + Intel, offline) and a **100% self-contained standalone HTML file** (double-click to play offline with zero CDN or server dependencies), sharing identical gameplay and JSON save compatibility.
4. **Earth–Moon Vertical Slice First**: Full end-to-end playable flight, orbital approach, lunar landing, EVA exploration, scanning, mining, inventory, and save/load between Earth and the Moon before expanding planet-by-planet across the Solar System.

---

## 2. Technical Architecture

### Core Stack
| Layer | Technology | Rationale |
|---|---|---|
| **3D Engine** | **Three.js (WebGL2 + custom GLSL shaders)** | Battle-tested performance on macOS Apple Silicon & Intel GPUs, compact bundle size for standalone HTML, full control over atmospheric scattering, procedural planet surfaces, and LOD terrain chunks. |
| **Language** | **TypeScript (strict mode)** | Modular architecture across 13 subsystems with strong type safety for spacecraft physics, save schemas, inventory, and planetary definitions. |
| **Procedural Assets** | **Canvas2D / GLSL / Procedural Geometry** | Generates rich planetary textures (Earth continents/clouds, Lunar maria/craters, Jupiter bands, Mars terrain), articulated spacecraft & EVA suits, and Web Audio API soundscapes with zero external runtime fetches and small standalone HTML size. |
| **Audio** | **Web Audio API Synthesizer + Procedural Ambience** | Vacuum-accurate space audio (cockpit hum, thruster resonance, radio static, radar pings) transitioning to atmospheric wind/storms on worlds with atmospheres—zero external audio files required for offline HTML. |
| **Standalone HTML Build** | **Vite + `vite-plugin-singlefile`** | Bundles all JS, CSS, shaders, and procedural generators into one offline `.html` file runnable directly over `file://` in Safari, Chrome, Firefox, and Edge. |
| **macOS Desktop App** | **Electron + `electron-builder`** | Wraps the exact same production bundle in a native macOS `.app` / `.dmg` with native menus, full-screen support, custom app icon, and direct filesystem save storage (`~/Library/Application Support/SOLARIS/saves/`). |

### Unified Save System (Mac ↔ HTML Compatible)
- **Schema**: Versioned JSON (`solaris-save-v1`) storing player transform, active body, spacecraft fleet & upgrades, suit & cargo inventory, resources, bases, missions, encyclopedia discoveries, story flags, and settings.
- **Persistence**:
  - **macOS App**: Native filesystem via Electron preload IPC (`~/Library/Application Support/SOLARIS/saves/`) with automatic rolling backups.
  - **Standalone HTML**: `IndexedDB` (with `localStorage` fallback for restrictive `file://` contexts) + one-click **Export `.solaris.json`** / **Import `.solaris.json`** so players can transfer saves seamlessly between macOS and browser.

### Performance & Streaming Strategy
- **Location-Based Streaming**: Only the active celestial body's high-resolution terrain chunks and nearby orbital structures are instantiated in memory; distant bodies render as low-poly billboard/sphere LODs.
- **Terrain Chunking & Instancing**: Planetary surfaces use chunked heightfields with frustum culling and `InstancedMesh` for rocks, boulders, mineral crystals, and asteroid belts.
- **Quality Presets**: `Low`, `Medium`, `High`, `Ultra` controlling pixel ratio, shadow map resolution, procedural texture resolution, starfield density, and terrain chunk detail, plus an optional FPS/memory telemetry overlay.

### Hybrid Compressed Solar System Scale
To make spaceflight feel majestic without hours of empty waiting:
- **Solar System Navigation Map**: Accurate planetary order, relative orbital inclinations, recognizable size hierarchy, and real astronomical distances displayed in AU / km alongside compressed game travel times.
- **Playable Flight Space**: Intelligently compressed interplanetary coordinates with three propulsion tiers:
  1. **RCS / Maneuvering Thrusters** (station docking, orbital positioning, landing).
  2. **Fusion Drive (Conventional)** (fast planetary/lunar transit, e.g., Earth → Moon in ~30–60 seconds).
  3. **Aether / Alcubierre Fold Drive** (late-game alien-derived propulsion for outer planets and Kuiper Belt).

---

## 3. Visual Identity & UI/UX Direction

### Aesthetic: *"Telemetry & Starlight"*
- **Color Palette**:
  - Deep Void Slate `#050810` / Instrument Glass `rgba(8, 16, 28, 0.78)` with subtle backdrop blur and 1px hairline borders (`rgba(110, 210, 255, 0.24)`).
  - Primary Telemetry Cyan `#5CE1FF` (navigation, scanner sweeps, nominal systems).
  - Solar Amber `#FFB347` (warnings, fuel/thermal readouts, Earth/Sun highlights).
  - Signal Crimson `#FF4D6D` (critical hazards, radiation spikes, silent-colony alerts).
  - Ancient Signal Violet `#B388FF` (mysterious transmissions, alien artifacts).
- **Typography**: Clean geometric sans-serif (`Inter` / system SF Pro) paired with tabular monospace (`SF Mono` / `Menlo`) for live numerical telemetry so numbers never jitter.
- **Cinematography**: High-contrast solar rim lighting, Fresnel atmospheric glow on Earth/Venus/Titan/gas giants, hard pitch-black shadows on airless worlds (Moon/Mercury), subtle starfield depth, and volumetric engine plumes.

### Core Interfaces (Implemented in Phase 1 Prototype)
1. **Main Menu**: Live 3D orbital camera framing the illuminated Earth, Moon, Sun flare, and the player's *ISV Helios-IV* exploration vessel, overlaid with clean left-aligned typography and `NEW EXPEDITION / CONTINUE / LOAD / SETTINGS / CREDITS / EXIT`.
2. **Spacecraft Cockpit**: 3D structural canopy framing the starfield and planetary horizon, integrated holographic HUD displaying velocity vector, altitude/distance, fuel & delta-V, shields, engine status, target lock, 2D proximity radar, communications log, and hull integrity.
3. **Solar System 3D Navigation Map**: Interactive 3D orrery of the Sun, all 8 planets, Pluto, Ceres, major moons, asteroid belt, and Kuiper Belt with orbit rings, zoom/orbit camera, body selection panel (real astronomical data + hazard rating + story status), and `SET NAVIGATION TARGET`.
4. **Planetary Exploration HUD (EVA Visor)**: Clean perimeter visor telemetry for Suit Integrity, O₂, Temperature, Radiation, Jetpack Energy, top heading compass, interactive Pulse Scanner (`F`) highlighting mineral deposits & abandoned beacons, and quick-access Inventory / Discovery panel.

---

## 4. Modular Directory Structure

```text
SOLARIS/
├── DESIGN/                 # Design specs, UI wireframes, visual direction
├── DOCUMENTATION/          # Dev log, architecture notes, testing checklists
├── SOURCE/
│   ├── core/               # Engine loop, scene manager, settings, perf monitor
│   ├── solar-system/       # Astronomical catalog, orbital mechanics, 3D map
│   ├── planets/            # Procedural planet shaders, terrain chunks, biomes
│   ├── spacecraft/         # Ship catalog, flight physics, cockpit & 3rd-person
│   ├── player/             # 1st/3rd-person EVA controller, spacesuit, jetpack
│   ├── exploration/        # Scanner, POIs, abandoned bases, anomalies
│   ├── resources/          # Mining, inventory, crafting recipes, base building
│   ├── ui/                 # Main menu, cockpit HUD, visor HUD, maps, journal
│   ├── audio/              # Procedural Web Audio synthesizer & soundscapes
│   └── save/               # Unified JSON save manager (Electron + IndexedDB)
├── ASSETS/                 # Textures, 3D models (GLB), audio
├── PLANETS/                # Planet data definitions
├── SPACECRAFT/             # Ship data definitions
├── UI/                     # Shared stylesheets & HUD assets
├── BUILDS/
│   ├── MAC/                # Packaged macOS .app / .dmg builds
│   └── HTML/               # Self-contained offline single-file HTML builds
├── SAVES/                  # Sample & test save files
└── TESTS/                  # Automated & manual verification suites
```

---

## 5. Development Roadmap (8 Phases)

| Phase | Milestone | Key Deliverables |
|---|---|---|
| **Phase 1** *(Current)* | **Design & Visual Prototype** | Architecture spec, interactive 3D Visual Prototype of all 8 core views (Main Menu, Cockpit, Solar System Map, Earth Orbit, Moon Orbit, Lunar Surface, EVA Astronaut, Planetary HUD), offline HTML bundle, visual approval gate. |
| **Phase 2** | **Playable Foundation (Earth & Moon)** | Full playable loop: Earth orbit start → 6DOF spacecraft flight → Earth–Moon transit → lunar landing → 1st/3rd person EVA walking & jetpack → scanning & resource mining → inventory → return to orbit → save/load. |
| **Phase 3** | **Solar System Expansion** | Modular rollout: Mars (+Phobos/Deimos) → Mercury & Venus → Asteroid Belt & Ceres → Jupiter (+Europa/Ganymede/Callisto/Io) → Saturn (+Titan/Enceladus) → Uranus → Neptune (+Triton) → Pluto & Kuiper Belt. |
| **Phase 4** | **Gameplay Expansion** | 7 ship classes & customization, full 14-resource mining & crafting tree, snap-grid modular base building, dynamic missions, environmental survival suits, rovers. |
| **Phase 5** | **Story & Mysteries** | Non-linear mystery arc of Earth's disappearance, abandoned colonies, research logs, alien microbial/ancient subterranean structures, and the Beyond-Neptune signal. |
| **Phase 6** | **macOS Application** | Electron packaging, macOS app icon, native menus, fullscreen, filesystem saves, Apple Silicon + Intel DMG verification. |
| **Phase 7** | **Standalone HTML Build** | Complete offline single-file HTML build tested directly via `file://` with network disconnected. |
| **Phase 8** | **Final Quality Control** | Cross-platform bug fixing, performance profiling across Low–Ultra presets, save-file cross-compatibility verification. |
