import { PrototypeEngine, PrototypeViewId, QualityLevel } from '../core/prototypeEngine';
import { SOLAR_SYSTEM_CATALOG, CelestialBodyData } from '../solar-system/catalog';

interface ViewTab {
  id: PrototypeViewId;
  label: string;
}

const VIEW_TABS: ViewTab[] = [
  { id: 'main-menu', label: '1. Main Menu' },
  { id: 'cockpit', label: '2. Cockpit' },
  { id: 'solar-map', label: '3. Solar System Map' },
  { id: 'earth-orbit', label: '4. Earth Orbit' },
  { id: 'moon-orbit', label: '5. Moon Orbit' },
  { id: 'lunar-surface', label: '6. Lunar Surface' },
  { id: 'astronaut', label: '7. Astronaut & Suit' },
  { id: 'exploration-hud', label: '8. Exploration HUD' },
];

export class PrototypeUI {
  private root: HTMLElement;
  private engine: PrototypeEngine;
  private currentView: PrototypeViewId = 'main-menu';
  private selectedBody: CelestialBodyData = SOLAR_SYSTEM_CATALOG.find((b) => b.id === 'earth')!;
  private fps = 60;
  private quality: QualityLevel = 'high';
  private modal: 'none' | 'settings' | 'credits' | 'inventory' | 'save-preview' = 'none';
  private scanActiveMessage = 'READY — PRESS [F] TO PULSE SCAN';
  private engineMode: 'RCS' | 'FUSION' = 'FUSION';

  private viewContainer!: HTMLElement;
  private modalContainer!: HTMLElement;
  private fpsEl!: HTMLElement;
  private radarAngle = 0;

  constructor(root: HTMLElement, engine: PrototypeEngine) {
    this.root = root;
    this.engine = engine;

    this.engine.setCallbacks({
      onBodySelected: (body) => {
        this.selectedBody = body;
        if (this.currentView === 'solar-map') this.renderView();
      },
      onFpsUpdate: (fps) => {
        this.fps = fps;
        if (this.fpsEl) this.fpsEl.textContent = `${fps} FPS`;
      },
    });

    this.buildShell();
    this.renderView();
    this.bindShortcuts();
    this.startRadarLoop();
  }

  private buildShell(): void {
    this.root.innerHTML = '';

    // Top Phase 1 Review Switcher Bar
    const bar = document.createElement('div');
    bar.className = 'review-bar';

    const badge = document.createElement('span');
    badge.className = 'review-badge';
    badge.textContent = 'PHASE 1 PROTOTYPE';
    bar.appendChild(badge);

    for (const tab of VIEW_TABS) {
      const btn = document.createElement('button');
      btn.className = `view-btn${tab.id === this.currentView ? ' active' : ''}`;
      btn.dataset.view = tab.id;
      btn.textContent = tab.label;
      btn.addEventListener('click', () => this.switchView(tab.id));
      bar.appendChild(btn);
    }

    this.fpsEl = document.createElement('span');
    this.fpsEl.className = 'fps-pill';
    this.fpsEl.textContent = '60 FPS';
    bar.appendChild(this.fpsEl);

    this.root.appendChild(bar);

    this.viewContainer = document.createElement('div');
    this.root.appendChild(this.viewContainer);

    this.modalContainer = document.createElement('div');
    this.root.appendChild(this.modalContainer);
  }

  public switchView(view: PrototypeViewId): void {
    this.currentView = view;
    this.modal = 'none';
    this.engine.setView(view);

    this.root.querySelectorAll('.view-btn').forEach((el) => {
      el.classList.toggle('active', (el as HTMLElement).dataset.view === view);
    });

    this.renderView();
    this.renderModal();
  }

  private renderView(): void {
    switch (this.currentView) {
      case 'main-menu':
        this.renderMainMenu();
        break;
      case 'cockpit':
        this.renderCockpitHUD();
        break;
      case 'solar-map':
        this.renderSolarMapUI();
        break;
      case 'earth-orbit':
        this.renderOrbitalOverlay(
          'EARTH — THE LOST HOME',
          'ORBITAL ALTITUDE: 412 KM // LOW EARTH ORBIT',
          'All planetary communications ceased on 2347.11.04. Orbital relays report zero telemetry from surface cities. ISS-VII Relay Station is drifting on emergency power 18 km ahead.',
          [
            ['DIAMETER', '12,742 km'],
            ['GRAVITY', '9.81 m/s² (1.00 g)'],
            ['ATMOSPHERE', 'N₂ / O₂ (1.0 bar)'],
            ['COLONY STATUS', 'TOTAL BLACKOUT'],
          ]
        );
        break;
      case 'moon-orbit':
        this.renderOrbitalOverlay(
          'THE MOON — LUNA',
          'ORBITAL ALTITUDE: 94 KM // APPROACH CORRIDOR LZ-01',
          'Shackleton Rim Outpost and Tycho Research Vault remain structurally intact with active solar arrays, but no life-sign transponders are responding. Cleared for landing approach.',
          [
            ['DISTANCE FROM EARTH', '384,400 km'],
            ['GRAVITY', '1.62 m/s² (0.165 g)'],
            ['SURFACE TEMP', '-173 °C to +127 °C'],
            ['LANDING SITE', 'LZ-01 SHACKLETON RIM'],
          ]
        );
        break;
      case 'lunar-surface':
        this.renderLunarSurfaceOverlay();
        break;
      case 'astronaut':
        this.renderAstronautOverlay();
        break;
      case 'exploration-hud':
        this.renderExplorationHUD();
        break;
    }
  }

  private renderMainMenu(): void {
    this.viewContainer.innerHTML = `
      <div class="main-menu-overlay">
        <div class="menu-left">
          <div class="menu-eyebrow">YEAR 2347 // EXPEDITION VESSEL ISV HELIOS-IV</div>
          <h1 class="menu-title">SOLARIS</h1>
          <div class="menu-subtitle">THE LAST EXPEDITION</div>
          <p class="menu-lore">
            Earth has gone silent. Colonies across Mars, Luna, Jupiter, and Saturn have lost contact.
            A pulsing, non-human transmission has been detected beyond Neptune.
          </p>
          <div class="menu-actions">
            <button class="menu-item primary" id="mm-new"><span>NEW EXPEDITION</span><span>→</span></button>
            <button class="menu-item" id="mm-continue"><span>CONTINUE</span><span>SLOT 01</span></button>
            <button class="menu-item" id="mm-map"><span>SOLAR SYSTEM MAP</span><span>3D</span></button>
            <button class="menu-item" id="mm-settings"><span>SETTINGS</span><span>${this.quality.toUpperCase()}</span></button>
            <button class="menu-item" id="mm-credits"><span>CREDITS & BUILD INFO</span><span>v0.1</span></button>
          </div>
        </div>

        <div class="panel menu-status-card">
          <div class="label-micro" style="color:var(--cyan);margin-bottom:8px;">SYSTEM TELEMETRY</div>
          <div class="status-row"><span>BUILD TARGET</span><span style="color:var(--emerald)">MAC + OFFLINE HTML</span></div>
          <div class="status-row"><span>CURRENT SECTOR</span><span>EARTH ORBIT</span></div>
          <div class="status-row"><span>EARTH COMMS</span><span style="color:var(--crimson)">NO CARRIER</span></div>
          <div class="status-row"><span>ANOMALY BEARING</span><span style="color:var(--violet)">BEYOND NEPTUNE</span></div>
          <div class="status-row"><span>SAVE FORMAT</span><span>JSON v1 (SHARED)</span></div>
        </div>
      </div>
    `;

    this.viewContainer.querySelector('#mm-new')?.addEventListener('click', () => this.switchView('cockpit'));
    this.viewContainer.querySelector('#mm-continue')?.addEventListener('click', () => {
      this.modal = 'save-preview';
      this.renderModal();
    });
    this.viewContainer.querySelector('#mm-map')?.addEventListener('click', () => this.switchView('solar-map'));
    this.viewContainer.querySelector('#mm-settings')?.addEventListener('click', () => {
      this.modal = 'settings';
      this.renderModal();
    });
    this.viewContainer.querySelector('#mm-credits')?.addEventListener('click', () => {
      this.modal = 'credits';
      this.renderModal();
    });
  }

  private renderCockpitHUD(): void {
    const throttlePct = Math.round(this.engine.getThrottle() * 100);
    const speedKms = (this.engineMode === 'FUSION' ? 14.8 : 0.85) * (0.2 + this.engine.getThrottle() * 1.4);
    const targetBody = SOLAR_SYSTEM_CATALOG.find((b) => b.id === this.engine.getNavigationTarget()) ?? SOLAR_SYSTEM_CATALOG[4];

    this.viewContainer.innerHTML = `
      <div class="cockpit-hud">
        <div class="panel cockpit-top-strip">
          <div>
            <div class="label-micro">NAV TARGET</div>
            <div class="mono" style="color:var(--cyan);font-size:13px;font-weight:700;">${targetBody.name}</div>
          </div>
          <div>
            <div class="label-micro">REAL DISTANCE</div>
            <div class="mono" style="font-size:13px;">${targetBody.realDistanceLabel}</div>
          </div>
          <div>
            <div class="label-micro">VELOCITY</div>
            <div class="mono" id="cockpit-speed" style="color:var(--amber);font-size:13px;">${speedKms.toFixed(2)} km/s</div>
          </div>
          <div>
            <div class="label-micro">ETA (COMPRESSED)</div>
            <div class="mono" style="color:var(--emerald);font-size:13px;">00:42</div>
          </div>
        </div>

        <div class="panel cockpit-left">
          <div class="label-micro" style="color:var(--cyan);margin-bottom:8px;">ISV HELIOS-IV // SYSTEMS</div>
          <div class="status-row"><span>HULL INTEGRITY</span><span style="color:var(--emerald)">98%</span></div>
          <div class="gauge-bar"><div class="gauge-fill" style="width:98%;background:var(--emerald)"></div></div>

          <div class="status-row"><span>DEFLECTOR SHIELDS</span><span style="color:var(--cyan)">100%</span></div>
          <div class="gauge-bar"><div class="gauge-fill" style="width:100%;background:var(--cyan)"></div></div>

          <div class="status-row"><span>FUSION FUEL (He-3)</span><span style="color:var(--amber)">84%</span></div>
          <div class="gauge-bar"><div class="gauge-fill" style="width:84%;background:var(--amber)"></div></div>

          <div style="margin-top:8px;display:flex;gap:8px;">
            <button class="btn-sci" id="toggle-drive" style="flex:1;padding:7px 8px;font-size:10px;">
              DRIVE: ${this.engineMode}
            </button>
            <button class="btn-sci amber" id="open-map-btn" style="flex:1;padding:7px 8px;font-size:10px;">
              NAV MAP [M]
            </button>
          </div>
        </div>

        <div class="panel cockpit-center">
          <canvas id="radar-canvas" width="112" height="112"></canvas>
          <div style="width:155px;">
            <div class="label-micro">MAIN THROTTLE</div>
            <div class="mono" id="throttle-readout" style="font-size:20px;color:var(--cyan);margin:4px 0;">${throttlePct}%</div>
            <input type="range" id="throttle-slider" min="0" max="100" value="${throttlePct}" style="width:100%;accent-color:var(--cyan);cursor:pointer;" />
            <div class="label-micro" style="margin-top:6px;">MOVE MOUSE TO LOOK AROUND</div>
          </div>
        </div>

        <div class="panel cockpit-right">
          <div class="label-micro" style="color:var(--amber);">COMMS & LONG-RANGE ARRAY</div>
          <div class="comms-feed">
            <div>[2347.11.04] <span class="alert">EARTH ORBITAL RELAY: NO CARRIER</span></div>
            <div>[2347.11.05] LUNA SHACKLETON: BEACON ACTIVE (UNMANNED)</div>
            <div>[2347.11.06] <span class="signal">DEEP-SPACE SIGNAL DETECTED &gt; 40 AU</span></div>
            <div>[STATUS] READY FOR LUNAR APPROACH</div>
          </div>
          <button class="btn-sci primary" id="land-moon-btn" style="width:100%;margin-top:10px;padding:8px;font-size:11px;">
            APPROACH LUNAR SURFACE →
          </button>
        </div>
      </div>
    `;

    this.viewContainer.querySelector('#throttle-slider')?.addEventListener('input', (e) => {
      const val = Number((e.target as HTMLInputElement).value);
      this.engine.setThrottle(val / 100);
      const out = this.viewContainer.querySelector('#throttle-readout');
      if (out) out.textContent = `${val}%`;
      const sp = this.viewContainer.querySelector('#cockpit-speed');
      const spd = (this.engineMode === 'FUSION' ? 14.8 : 0.85) * (0.2 + (val / 100) * 1.4);
      if (sp) sp.textContent = `${spd.toFixed(2)} km/s`;
    });

    this.viewContainer.querySelector('#toggle-drive')?.addEventListener('click', () => {
      this.engineMode = this.engineMode === 'FUSION' ? 'RCS' : 'FUSION';
      this.renderCockpitHUD();
    });

    this.viewContainer.querySelector('#open-map-btn')?.addEventListener('click', () => this.switchView('solar-map'));
    this.viewContainer.querySelector('#land-moon-btn')?.addEventListener('click', () => this.switchView('lunar-surface'));
  }

  private renderSolarMapUI(): void {
    const b = this.selectedBody;
    const isTarget = this.engine.getNavigationTarget() === b.id;

    const listHtml = SOLAR_SYSTEM_CATALOG.map(
      (item) => `
      <button class="body-list-item ${item.category === 'moon' ? 'moon' : ''} ${item.id === b.id ? 'selected' : ''}" data-body="${item.id}">
        <span>${item.category === 'moon' ? '↳ ' : ''}${item.name}</span>
        <span style="opacity:0.6;font-size:9px;">${item.category.toUpperCase()}</span>
      </button>
    `
    ).join('');

    this.viewContainer.innerHTML = `
      <div class="panel map-sidebar-left">
        <div class="label-micro" style="color:var(--cyan);margin-bottom:8px;">SOLAR SYSTEM DIRECTORY</div>
        ${listHtml}
      </div>

      <div class="panel map-inspector">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;">
          <div>
            <div class="label-micro">${b.subtitle}</div>
            <h2 style="font-size:22px;font-weight:600;letter-spacing:0.08em;margin-top:2px;">${b.name}</h2>
          </div>
          <span class="hazard-pill hazard-${b.hazardLevel}">${b.hazardLevel}</span>
        </div>

        <p style="font-size:12px;line-height:1.55;color:var(--text-muted);margin:12px 0;">
          ${b.description}
        </p>

        <div class="status-row"><span>DISTANCE</span><span>${b.realDistanceLabel}</span></div>
        <div class="status-row"><span>GRAVITY</span><span>${b.gravity}</span></div>
        <div class="status-row"><span>TEMPERATURE</span><span>${b.temperature}</span></div>
        <div class="status-row"><span>ATMOSPHERE</span><span>${b.atmosphere}</span></div>
        <div class="status-row"><span>2347 STATUS</span><span style="color:var(--amber)">${b.colonyStatus}</span></div>

        <div class="label-micro" style="margin-top:12px;">DETECTED RESOURCES</div>
        <div class="resource-chips">
          ${b.resources.map((r) => `<span class="chip">${r}</span>`).join('')}
        </div>

        <button class="btn-sci ${isTarget ? '' : 'primary'}" id="set-target-btn" style="width:100%;margin-top:16px;">
          ${isTarget ? '✓ NAVIGATION TARGET LOCKED' : 'SET NAVIGATION TARGET'}
        </button>
      </div>

      <div class="panel hint-pill">DRAG TO ROTATE • SCROLL TO ZOOM • CLICK ANY PLANET OR MOON</div>
    `;

    this.viewContainer.querySelectorAll('.body-list-item').forEach((el) => {
      el.addEventListener('click', () => {
        const id = (el as HTMLElement).dataset.body!;
        this.engine.selectMapBody(id);
      });
    });

    this.viewContainer.querySelector('#set-target-btn')?.addEventListener('click', () => {
      this.engine.setNavigationTarget(b.id);
      this.renderSolarMapUI();
    });
  }

  private renderOrbitalOverlay(
    title: string,
    subtitle: string,
    desc: string,
    stats: [string, string][]
  ): void {
    this.viewContainer.innerHTML = `
      <div class="panel orbital-card">
        <div class="label-micro" style="color:var(--cyan);">${subtitle}</div>
        <h2 style="font-size:20px;letter-spacing:0.1em;margin:4px 0 10px;">${title}</h2>
        <p style="font-size:12px;line-height:1.55;color:var(--text-muted);margin-bottom:12px;">${desc}</p>
        ${stats.map(([k, v]) => `<div class="status-row"><span>${k}</span><span>${v}</span></div>`).join('')}
      </div>
      <div class="panel hint-pill">DRAG TO ORBIT CAMERA • SCROLL TO ZOOM</div>
    `;
  }

  private renderLunarSurfaceOverlay(): void {
    this.viewContainer.innerHTML = `
      <div class="panel orbital-card">
        <div class="label-micro" style="color:var(--amber);">LUNA // LZ-01 SHACKLETON RIM</div>
        <h2 style="font-size:20px;letter-spacing:0.08em;margin:4px 0 8px;">LUNAR SURFACE ENVIRONMENT</h2>
        <p style="font-size:12px;line-height:1.55;color:var(--text-muted);margin-bottom:12px;">
          Procedural cratered regolith with high-contrast solar shadows, Earthrise over the crater rim,
          landed ISV Helios-IV, silent lunar outpost dome, and scannable Helium-3 / water-ice deposits.
        </p>
        <div style="display:flex;gap:8px;">
          <button class="btn-sci primary" id="surface-scan-btn" style="flex:1;padding:8px;font-size:11px;">PULSE SCAN [F]</button>
          <button class="btn-sci" id="surface-hud-btn" style="flex:1;padding:8px;font-size:11px;">OPEN EVA HUD →</button>
        </div>
      </div>
      <div class="panel hint-pill">DRAG TO ORBIT • SCROLL TO ZOOM • PRESS [F] FOR SCANNER</div>
    `;

    this.viewContainer.querySelector('#surface-scan-btn')?.addEventListener('click', () => this.engine.triggerLunarScan());
    this.viewContainer.querySelector('#surface-hud-btn')?.addEventListener('click', () => this.switchView('exploration-hud'));
  }

  private renderAstronautOverlay(): void {
    const isFp = this.engine.isEvaFirstPerson();
    this.viewContainer.innerHTML = `
      <div class="panel orbital-card">
        <div class="label-micro" style="color:var(--cyan);">EVA EQUIPMENT // MARK-I</div>
        <h2 style="font-size:20px;letter-spacing:0.08em;margin:4px 0 8px;">SOLARIS EXPLORATION SUIT</h2>
        <p style="font-size:12px;line-height:1.55;color:var(--text-muted);margin-bottom:12px;">
          Pressurized composite EVA suit with gold solar-radiation visor, PLSS oxygen life-support pack,
          twin micro-thruster jetpack, and wrist holographic geological scanner.
        </p>
        <div class="status-row"><span>THERMAL RATING</span><span>-190 °C to +140 °C</span></div>
        <div class="status-row"><span>JETPACK DELTA-V</span><span>LOW-G EVA ASSIST</span></div>
        <div class="status-row"><span>VIEW MODE</span><span style="color:var(--cyan)">${isFp ? 'FIRST-PERSON VISOR' : 'THIRD-PERSON ORBIT'}</span></div>
        <button class="btn-sci primary" id="toggle-fp-btn" style="width:100%;margin-top:12px;padding:9px;font-size:11px;">
          SWITCH TO ${isFp ? 'THIRD-PERSON' : 'FIRST-PERSON'} VIEW [V]
        </button>
      </div>
      <div class="panel hint-pill">DRAG TO INSPECT SUIT • [V] TOGGLE 1ST/3RD PERSON</div>
    `;

    this.viewContainer.querySelector('#toggle-fp-btn')?.addEventListener('click', () => {
      this.engine.toggleEvaPerspective();
      this.renderAstronautOverlay();
    });
  }

  private renderExplorationHUD(): void {
    const isFp = this.engine.isEvaFirstPerson();
    this.viewContainer.innerHTML = `
      <div class="panel visor-compass">NW • • • N 014° • • • NE • • • [LZ-01]</div>

      <div class="panel visor-vitals">
        <div class="label-micro" style="color:var(--cyan);margin-bottom:8px;">SOLARIS MK-I // SUIT VITALS</div>
        <div class="status-row"><span>SUIT INTEGRITY</span><span style="color:var(--emerald)">100%</span></div>
        <div class="gauge-bar"><div class="gauge-fill" style="width:100%;background:var(--emerald)"></div></div>

        <div class="status-row"><span>OXYGEN RESERVE</span><span style="color:var(--cyan)">91% (48m)</span></div>
        <div class="gauge-bar"><div class="gauge-fill" style="width:91%;background:var(--cyan)"></div></div>

        <div class="status-row"><span>JETPACK / SUIT ENERGY</span><span style="color:var(--amber)">78%</span></div>
        <div class="gauge-bar"><div class="gauge-fill" style="width:78%;background:var(--amber)"></div></div>

        <div class="status-row"><span>SURFACE TEMP</span><span style="color:var(--cyan)">-173 °C (VACUUM)</span></div>
        <div class="status-row"><span>SOLAR RADIATION</span><span style="color:var(--amber)">0.42 mSv/h (MOD)</span></div>
      </div>

      <div class="panel visor-scanner">
        <div class="label-micro" style="color:var(--cyan);">GEOLOGICAL PULSE SCANNER</div>
        <div class="mono" style="font-size:10.5px;color:var(--amber);margin:6px 0 8px;">${this.scanActiveMessage}</div>

        <div class="discovery-item outpost"><span>SHACKLETON OUTPOST</span><span>18m NE</span></div>
        <div class="discovery-item"><span>HELIUM-3 / WATER ICE</span><span>6m E</span></div>
        <div class="discovery-item anomaly"><span>SUBSURFACE ANOMALY</span><span>5m SW</span></div>

        <div style="display:flex;gap:6px;margin-top:10px;">
          <button class="btn-sci primary" id="hud-scan" style="flex:1;padding:7px;font-size:10.5px;">SCAN [F]</button>
          <button class="btn-sci" id="hud-inv" style="flex:1;padding:7px;font-size:10.5px;">INVENTORY [TAB]</button>
          <button class="btn-sci" id="hud-view" style="padding:7px 9px;font-size:10.5px;">${isFp ? '3RD' : '1ST'} [V]</button>
        </div>
      </div>
    `;

    this.viewContainer.querySelector('#hud-scan')?.addEventListener('click', () => {
      this.engine.triggerLunarScan();
      this.scanActiveMessage = 'SCAN COMPLETE — 3 SIGNATURES LOCKED';
      this.renderExplorationHUD();
    });
    this.viewContainer.querySelector('#hud-inv')?.addEventListener('click', () => {
      this.modal = 'inventory';
      this.renderModal();
    });
    this.viewContainer.querySelector('#hud-view')?.addEventListener('click', () => {
      this.engine.toggleEvaPerspective();
      this.renderExplorationHUD();
    });
  }

  private renderModal(): void {
    if (this.modal === 'none') {
      this.modalContainer.innerHTML = '';
      return;
    }

    let content = '';
    if (this.modal === 'settings') {
      content = `
        <div class="label-micro" style="color:var(--cyan);">GRAPHICS & PERFORMANCE</div>
        <h2 style="margin:6px 0 14px;">SETTINGS</h2>
        <div style="display:flex;gap:8px;margin-bottom:18px;">
          ${(['low', 'medium', 'high', 'ultra'] as QualityLevel[])
            .map(
              (q) =>
                `<button class="btn-sci ${this.quality === q ? 'primary' : ''}" data-q="${q}" style="flex:1;">${q.toUpperCase()}</button>`
            )
            .join('')}
        </div>
        <div class="status-row"><span>RENDERER</span><span>THREE.JS WEBGL2 + GLSL</span></div>
        <div class="status-row"><span>CURRENT FRAMERATE</span><span style="color:var(--emerald)">${this.fps} FPS</span></div>
        <div class="status-row"><span>OFFLINE MODE</span><span style="color:var(--emerald)">100% SELF-CONTAINED</span></div>
      `;
    } else if (this.modal === 'inventory') {
      content = `
        <div class="label-micro" style="color:var(--cyan);">CARGO & DISCOVERY ENCYCLOPEDIA</div>
        <h2 style="margin:6px 0 4px;">SUIT INVENTORY & LOGS</h2>
        <div class="inv-grid">
          <div class="inv-slot"><div class="label-micro">RESOURCE</div><div style="margin:4px 0;font-weight:600;">Regolith Iron</div><div class="mono" style="color:var(--cyan)">x 24 kg</div></div>
          <div class="inv-slot"><div class="label-micro">RESOURCE</div><div style="margin:4px 0;font-weight:600;">Water Ice</div><div class="mono" style="color:var(--cyan)">x 12 kg</div></div>
          <div class="inv-slot"><div class="label-micro">ISOTOPE</div><div style="margin:4px 0;font-weight:600;">Helium-3</div><div class="mono" style="color:var(--amber)">x 4 units</div></div>
          <div class="inv-slot"><div class="label-micro">ANOMALY</div><div style="margin:4px 0;font-weight:600;">Unknown Shard</div><div class="mono" style="color:var(--violet)">x 1 sample</div></div>
        </div>
        <div class="label-micro" style="margin-top:18px;color:var(--amber);">ACTIVE MISSION JOURNAL</div>
        <div class="discovery-item outpost" style="margin-top:8px;"><span>INVESTIGATE EARTH BLACKOUT</span><span>EARTH ORBIT</span></div>
        <div class="discovery-item anomaly"><span>TRACE BEYOND-NEPTUNE SIGNAL</span><span>40.2 AU</span></div>
      `;
    } else if (this.modal === 'save-preview') {
      content = `
        <div class="label-micro" style="color:var(--cyan);">UNIFIED SAVE ARCHITECTURE</div>
        <h2 style="margin:6px 0 10px;">SAVE SLOTS (MAC ↔ HTML COMPATIBLE)</h2>
        <p style="font-size:12px;color:var(--text-muted);margin-bottom:14px;">
          Phase 2 will enable persistent local saves (macOS Application Support + Browser IndexedDB) with JSON Export/Import.
        </p>
        <div class="discovery-item"><span>SLOT 01 — EARTH ORBIT (ISV HELIOS-IV)</span><span>READY IN PHASE 2</span></div>
      `;
    } else if (this.modal === 'credits') {
      content = `
        <div class="label-micro" style="color:var(--cyan);">SOLARIS: THE LAST EXPEDITION</div>
        <h2 style="margin:6px 0 10px;">PHASE 1 VISUAL PROTOTYPE</h2>
        <p style="font-size:12.5px;line-height:1.6;color:var(--text-muted);">
          Built with Three.js, WebGL2, TypeScript, custom GLSL shaders, and 100% procedural textures & geometry.
          Designed for dual-target parity between macOS Desktop (Electron) and self-contained offline HTML.
        </p>
      `;
    }

    this.modalContainer.innerHTML = `
      <div class="modal-backdrop" id="modal-bg">
        <div class="panel modal-card">
          ${content}
          <button class="btn-sci" id="close-modal" style="margin-top:18px;width:100%;">CLOSE [ESC]</button>
        </div>
      </div>
    `;

    this.modalContainer.querySelector('#close-modal')?.addEventListener('click', () => {
      this.modal = 'none';
      this.renderModal();
    });
    this.modalContainer.querySelector('#modal-bg')?.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).id === 'modal-bg') {
        this.modal = 'none';
        this.renderModal();
      }
    });
    this.modalContainer.querySelectorAll('[data-q]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = (btn as HTMLElement).dataset.q as QualityLevel;
        this.quality = q;
        this.engine.setQuality(q);
        this.renderModal();
      });
    });
  }

  private bindShortcuts(): void {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (k === 'escape') {
        this.modal = 'none';
        this.renderModal();
      } else if (k === 'f' && (this.currentView === 'lunar-surface' || this.currentView === 'exploration-hud')) {
        this.engine.triggerLunarScan();
        this.scanActiveMessage = 'SCAN COMPLETE — 3 SIGNATURES LOCKED';
        if (this.currentView === 'exploration-hud') this.renderExplorationHUD();
      } else if (k === 'v' && (this.currentView === 'astronaut' || this.currentView === 'exploration-hud')) {
        this.engine.toggleEvaPerspective();
        this.renderView();
      } else if (k === 'm') {
        this.switchView('solar-map');
      } else if (k === 'tab') {
        e.preventDefault();
        this.modal = this.modal === 'inventory' ? 'none' : 'inventory';
        this.renderModal();
      }
    });
  }

  private startRadarLoop(): void {
    const tick = () => {
      requestAnimationFrame(tick);
      if (this.currentView !== 'cockpit') return;
      const canvas = this.viewContainer.querySelector('#radar-canvas') as HTMLCanvasElement | null;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      this.radarAngle += 0.04;
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const r = w * 0.45;

      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(92, 225, 255, 0.28)';
      ctx.lineWidth = 1;
      for (const frac of [0.35, 0.7, 1]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r * frac, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Sweep line
      ctx.strokeStyle = 'rgba(92, 225, 255, 0.85)';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(this.radarAngle) * r, cy + Math.sin(this.radarAngle) * r);
      ctx.stroke();

      // Blips (Moon target, ISS-VII station, Debris)
      const drawBlip = (x: number, y: number, color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(cx + x, cy + y, 3, 0, Math.PI * 2);
        ctx.fill();
      };
      drawBlip(0, -r * 0.65, '#5ce1ff'); // Moon ahead
      drawBlip(-r * 0.35, r * 0.25, '#ff4d6d'); // Silent ISS-VII
      drawBlip(r * 0.4, r * 0.15, '#ffb347'); // Nav beacon
    };
    tick();
  }
}
