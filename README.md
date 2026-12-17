# SOLARIS: THE LAST EXPEDITION

A standalone 3D Solar System exploration adventure for **macOS** and **offline standalone HTML**.

### Direct Downloads (v1.0.0 — 100% Offline)
- **macOS Desktop App (Apple Silicon `.dmg`)**: [Download SOLARIS v1.0.0 for macOS](https://github.com/avdezign/solaris-the-last-expedition/releases/download/v1.0.0/SOLARIS.-.The.Last.Expedition-1.0.0-arm64.dmg)
- **Standalone Offline HTML**: [Download SOLARIS v1.0.0 Offline HTML](https://github.com/avdezign/solaris-the-last-expedition/releases/download/v1.0.0/index.html)

Set in the year **2347**, humanity's colonies across the Solar System have fallen silent after Earth's communications abruptly vanish—and an ancient, non-human signal begins pulsing from beyond Neptune. Pilot your experimental exploration vessel, fly across the Solar System, land on 14 distinct procedural worlds, mine resources, craft survival tech, build planetary bases, commission 7 spacecraft classes, and uncover what happened to humanity.

---

## Features
- **Full 3D Solar System**: Interactive 3D Solar System Navigation Map (`M`) with the Sun, all 8 planets, Pluto, Ceres, major moons, Asteroid Belt, Kuiper Belt, and Interplanetary Transit.
- **14 Landable Procedural Biomes**: Earth, The Moon, Mars, Mercury, Venus, Ceres, Io, Europa, Ganymede, Callisto, Titan, Enceladus, Triton, and Pluto—each with custom terrain, skies/fog, gravity, parent planets/rings in the sky, hazards, solid 3D collisions, abandoned outposts, and story logs.
- **Spacecraft Flight & 7 Ship Classes**: 6DOF spaceflight with Cockpit & 3rd-Person Chase views (`V`), Fusion Drive Boost (`Shift`), Auto-Align (`T`), planetary landing (`L`), and solid spherical hitboxes for the Sun, planets, moons, and stations.
- **Planetary EVA & Survival**: 1st/3rd-person walking (`WASD`), low-gravity jumping (`Space`), Jetpack (`Q`), 3D Pulse Scanner (`F`), mining (`E`), and suit O₂ / Energy / Temperature / Radiation management.
- **Crafting & Modular Base Building**: Craft consumables, Thermal/Radiation/Pressure suit shielding, and alien Aether Fold Drive (`C`); build functional base modules with solid 3D colliders on any world (`B`).
- **Dual-Target Offline Parity**:
  - **Standalone Offline HTML**: Open `BUILDS/HTML/index.html` directly in any modern browser—zero internet or server required.
  - **macOS Desktop App**: Native Electron `.app` & `.dmg` (available in **GitHub Releases**) with an automatic higher-resolution PBR texture tier and local `Application Support` saves.
  - **Shared Save Format (`solaris-save-v1`)**: Export/Import `.solaris.json` saves seamlessly between macOS and browser.

---

## Quick Start

### Play Offline in Browser (No Install Required)
Double-click `BUILDS/HTML/index.html` in Safari, Chrome, Firefox, or Edge.

### Play on macOS
[Direct Download: SOLARIS - The Last Expedition v1.0.0 (.dmg)](https://github.com/avdezign/solaris-the-last-expedition/releases/download/v1.0.0/SOLARIS.-.The.Last.Expedition-1.0.0-arm64.dmg) (or view all [Releases](https://github.com/avdezign/solaris-the-last-expedition/releases)), or build locally from source:

```bash
npm install
npm run dev          # Run local dev server
npm run typecheck    # TypeScript type check
npm run build:html   # Build self-contained offline HTML to BUILDS/HTML/index.html
npm run build:mac    # Package standalone macOS .app and .dmg to BUILDS/MAC/
```

---

## Controls
| Mode | Keys |
|---|---|
| **Space Flight** | `W/S` Thrust • `A/D` or Drag Steer • `Shift` Fusion Boost • `Space` Brake • `T` Align Target • `L` Land |
| **Planetary EVA** | `W/A/S/D` Walk • `Space` Jump • `Q` Jetpack • Drag Look • `F` Pulse Scanner • `E` Interact / Mine / Board |
| **Menus & Systems** | `V` 1st/3rd-Person View • `M` Solar System Map • `C` Crafting • `B` Base Building • `Tab` / `J` Inventory & Journal • `Esc` Pause / Save |
