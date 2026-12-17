import { GameEngine, QualityLevel, TelemetrySnapshot } from '../core/gameEngine';
import { SOLAR_SYSTEM_CATALOG, CelestialBodyData } from '../solar-system/catalog';
import { BASE_MODULES, CRAFTING_RECIPES, SHIP_CLASSES } from '../resources/craftingAndShips';
import { GameMode, SaveSlotData } from '../save/saveManager';

const EXPEDITION_MISSIONS = [
  'Land on the Moon (LZ-01 Shackleton Rim)',
  'Scan a Planetary Surface',
  'Mine Planetary Resources',
  'Investigate an Abandoned Outpost',
  'Craft Suit or Ship Technology',
  'Establish a Planetary Base',
  'Travel to Mars Orbit',
  'Explore Mars Surface',
  'Reach Pluto & the Kuiper Belt',
  'Uncover the Truth Beyond Neptune',
];

type InventoryTab = 'bag' | 'craft' | 'base' | 'ships' | 'journal';

export class GameUI {
  private root: HTMLElement;
  private engine: GameEngine;
  private mode: GameMode = 'main-menu';
  private telemetry: TelemetrySnapshot | null = null;
  private selectedMapBody: CelestialBodyData = SOLAR_SYSTEM_CATALOG.find((b) => b.id === 'mars')!;
  private quality: QualityLevel = 'high';
  private modal: 'none' | 'pause' | 'inventory' | 'settings' | 'saveload' | 'credits' = 'none';
  private invTab: InventoryTab = 'bag';
  private slotsCache: Record<string, SaveSlotData | null> = {};

  private hudContainer!: HTMLElement;
  private modalContainer!: HTMLElement;
  private toastContainer!: HTMLElement;
  private radarAngle = 0;

  constructor(root: HTMLElement, engine: GameEngine) {
    this.root = root;
    this.engine = engine;
    this.buildShell();

    this.engine.setCallbacks({
      onTelemetry: (t) => {
        this.telemetry = t;
        this.updateLiveHud(t);
      },
      onToast: (msg, tone = 'cyan') => this.showToast(msg, tone),
      onMapBodySelected: (body) => {
        this.selectedMapBody = body;
        if (this.mode === 'solar-map') this.renderScreen();
      },
      onModeChanged: (newMode) => {
        this.mode = newMode;
        this.modal = 'none';
        this.renderScreen();
        this.renderModal();
      },
    });

    this.renderScreen();
    this.bindKeys();
    this.startRadarLoop();
  }

  private buildShell(): void {
    this.root.innerHTML = '';
    this.hudContainer = document.createElement('div');
    this.modalContainer = document.createElement('div');
    this.toastContainer = document.createElement('div');
    this.toastContainer.className = 'toast-stack';
    this.root.append(this.hudContainer, this.modalContainer, this.toastContainer);
  }

  private showToast(msg: string, tone: 'cyan' | 'amber' | 'violet' | 'emerald' = 'cyan'): void {
    const el = document.createElement('div');
    el.className = `toast-item toast-${tone}`;
    el.textContent = msg;
    this.toastContainer.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 350);
    }, 3600);
  }

  private renderScreen(): void {
    if (this.mode === 'main-menu') this.renderMainMenu();
    else if (this.mode === 'space-flight') this.renderSpaceHud();
    else if (this.mode === 'lunar-eva') this.renderEvaHud();
    else if (this.mode === 'solar-map') this.renderSolarMap();
  }

  private renderMainMenu(): void {
    const isMacDesktop = Boolean((window as unknown as { solarisDesktop?: unknown }).solarisDesktop);
    this.hudContainer.innerHTML = `
      <div class="main-menu-overlay">
        <div class="menu-left">
          <div class="menu-eyebrow">YEAR 2347 // FULL SOLAR SYSTEM EXPEDITION</div>
          <h1 class="menu-title">SOLARIS</h1>
          <div class="menu-subtitle">THE LAST EXPEDITION</div>
          <p class="menu-lore">
            Earth has gone dark. Explore all 8 planets, 14 landable worlds, craft survival tech,
            construct planetary bases, commission 7 ship classes, and trace the ancient signal beyond Neptune.
          </p>
          <div class="menu-actions">
            <button class="menu-item primary" id="mm-new"><span>NEW EXPEDITION</span><span>LAUNCH →</span></button>
            <button class="menu-item" id="mm-continue"><span>CONTINUE EXPEDITION</span><span>AUTO</span></button>
            <button class="menu-item" id="mm-load"><span>LOAD / IMPORT SAVE</span><span>SLOTS</span></button>
            <button class="menu-item" id="mm-map"><span>SOLAR SYSTEM MAP</span><span>3D</span></button>
            <button class="menu-item" id="mm-settings"><span>SETTINGS</span><span>${this.quality.toUpperCase()}</span></button>
            <button class="menu-item" id="mm-credits"><span>CONTROLS & CREDITS</span><span>v1.0</span></button>
          </div>
        </div>

        <div class="panel menu-status-card">
          <div class="label-micro" style="color:var(--cyan);margin-bottom:8px;">SOLARIS EXPEDITION ENGINE</div>
          <div class="status-row"><span>RUNTIME</span><span style="color:var(--emerald)">${isMacDesktop ? 'macOS DESKTOP (HI-RES)' : 'STANDALONE OFFLINE HTML'}</span></div>
          <div class="status-row"><span>EXPLORABLE WORLDS</span><span>14 LANDABLE BIOMES</span></div>
          <div class="status-row"><span>SPACECRAFT FLEET</span><span>7 SHIP CLASSES</span></div>
          <div class="status-row"><span>BASE BUILDING</span><span>5 FUNCTIONAL MODULES</span></div>
          <div class="status-row"><span>SAVE FORMAT</span><span>solaris-save-v1 (SHARED)</span></div>
        </div>
      </div>
    `;

    this.hudContainer.querySelector('#mm-new')?.addEventListener('click', () => this.engine.startNewExpedition());
    this.hudContainer.querySelector('#mm-continue')?.addEventListener('click', async () => {
      const save = (await this.engine.saves.load('autosave')) ?? (await this.engine.saves.load('slot-1'));
      if (save) this.engine.applySaveData(save);
      else {
        this.showToast('NO SAVED EXPEDITION FOUND — STARTING NEW EXPEDITION', 'amber');
        this.engine.startNewExpedition();
      }
    });
    this.hudContainer.querySelector('#mm-load')?.addEventListener('click', async () => {
      this.slotsCache = await this.engine.saves.listSlots();
      this.modal = 'saveload';
      this.renderModal();
    });
    this.hudContainer.querySelector('#mm-map')?.addEventListener('click', () => this.engine.setMode('solar-map'));
    this.hudContainer.querySelector('#mm-settings')?.addEventListener('click', () => {
      this.modal = 'settings';
      this.renderModal();
    });
    this.hudContainer.querySelector('#mm-credits')?.addEventListener('click', () => {
      this.modal = 'credits';
      this.renderModal();
    });
  }

  private renderSpaceHud(): void {
    this.hudContainer.innerHTML = `
      <div class="cockpit-hud">
        <div class="panel cockpit-top-strip" style="top:18px;">
          <div>
            <div class="label-micro">LOCATION</div>
            <div class="mono" id="hud-loc" style="font-size:12px;">LOW EARTH ORBIT</div>
          </div>
          <div>
            <div class="label-micro">NAV TARGET</div>
            <div class="mono" id="hud-target" style="color:var(--cyan);font-size:12px;font-weight:700;">THE MOON</div>
          </div>
          <div>
            <div class="label-micro">DISTANCE</div>
            <div class="mono" id="hud-dist" style="font-size:12px;">384,400 km</div>
          </div>
          <div>
            <div class="label-micro">VELOCITY</div>
            <div class="mono" id="hud-speed" style="color:var(--amber);font-size:12px;">0.00 km/s</div>
          </div>
          <div>
            <div class="label-micro">FPS</div>
            <div class="mono" id="hud-fps" style="color:var(--emerald);font-size:12px;">60</div>
          </div>
        </div>

        <div id="landing-banner" class="action-banner" style="display:none;">
          ORBITAL LANDING READY — PRESS <strong>[L]</strong> OR CLICK TO LAND
        </div>

        <div class="panel cockpit-left">
          <div class="label-micro" id="hud-ship-name" style="color:var(--cyan);margin-bottom:8px;">ISV HELIOS-IV // SYSTEMS</div>
          <div class="status-row"><span>HULL INTEGRITY</span><span id="hud-hull" style="color:var(--emerald)">100%</span></div>
          <div class="gauge-bar"><div class="gauge-fill" id="bar-hull" style="width:100%;background:var(--emerald)"></div></div>

          <div class="status-row"><span>FUSION FUEL (He-3)</span><span id="hud-fuel" style="color:var(--amber)">100%</span></div>
          <div class="gauge-bar"><div class="gauge-fill" id="bar-fuel" style="width:100%;background:var(--amber)"></div></div>

          <div style="display:flex;gap:6px;margin-top:8px;">
            <button class="btn-sci" id="btn-align" style="flex:1;padding:7px;font-size:10px;">ALIGN [T]</button>
            <button class="btn-sci" id="btn-view" style="flex:1;padding:7px;font-size:10px;">VIEW [V]</button>
            <button class="btn-sci amber" id="btn-map" style="flex:1;padding:7px;font-size:10px;">MAP [M]</button>
          </div>
        </div>

        <div class="panel cockpit-center">
          <canvas id="radar-canvas" width="104" height="104"></canvas>
          <div style="width:190px;">
            <div class="label-micro">SPACECRAFT CONTROLS</div>
            <div class="mono" style="font-size:10.5px;color:var(--text-muted);line-height:1.55;margin-top:4px;">
              [W/S] Thrust • [SHIFT] Boost<br/>
              [A/D] or Drag: Steer • [SPACE] Brake<br/>
              [M] Warp to Any Planet • [C] Craft
            </div>
          </div>
        </div>

        <div class="panel cockpit-right">
          <div class="label-micro" style="color:var(--amber);">EXPEDITION COMMAND</div>
          <div class="comms-feed">
            Open Solar Map [M] to warp to Mars, Europa, Titan, Enceladus, Triton, or Pluto!
          </div>
          <div style="display:flex;gap:6px;margin-top:10px;">
            <button class="btn-sci" id="btn-land" style="flex:1;padding:8px;font-size:10.5px;">LAND [L]</button>
            <button class="btn-sci" id="btn-inv" style="padding:8px 9px;font-size:10.5px;">CRAFT/FLEET</button>
            <button class="btn-sci" id="btn-pause" style="padding:8px 9px;font-size:10.5px;">MENU</button>
          </div>
        </div>
      </div>
    `;

    this.hudContainer.querySelector('#btn-align')?.addEventListener('click', () => this.engine.alignShipToTarget());
    this.hudContainer.querySelector('#btn-view')?.addEventListener('click', () => this.engine.togglePerspective());
    this.hudContainer.querySelector('#btn-map')?.addEventListener('click', () => this.engine.setMode('solar-map'));
    this.hudContainer.querySelector('#btn-land')?.addEventListener('click', () => this.engine.initiatePlanetaryLanding());
    this.hudContainer.querySelector('#landing-banner')?.addEventListener('click', () => this.engine.initiatePlanetaryLanding());
    this.hudContainer.querySelector('#btn-inv')?.addEventListener('click', () => {
      this.invTab = 'craft';
      this.modal = 'inventory';
      this.renderModal();
    });
    this.hudContainer.querySelector('#btn-pause')?.addEventListener('click', () => {
      this.modal = 'pause';
      this.renderModal();
    });
  }

  private renderEvaHud(): void {
    this.hudContainer.innerHTML = `
      <div class="panel visor-compass" style="top:18px;width:420px;">
        <span id="eva-loc">PLANETARY SURFACE</span> • [<span id="eva-fps">60</span> FPS]
      </div>

      <div id="eva-hazard-banner" class="action-banner" style="display:none;top:64px;border-color:var(--crimson);color:var(--crimson);"></div>
      <div id="eva-interact-banner" class="action-banner" style="display:none;top:114px;"></div>

      <div class="panel visor-vitals">
        <div class="label-micro" style="color:var(--cyan);margin-bottom:8px;">SOLARIS MK-I // SUIT VITALS</div>
        <div class="status-row"><span>SUIT INTEGRITY</span><span id="eva-int" style="color:var(--emerald)">100%</span></div>
        <div class="gauge-bar"><div class="gauge-fill" id="bar-int" style="width:100%;background:var(--emerald)"></div></div>

        <div class="status-row"><span>OXYGEN RESERVE</span><span id="eva-o2" style="color:var(--cyan)">100%</span></div>
        <div class="gauge-bar"><div class="gauge-fill" id="bar-o2" style="width:100%;background:var(--cyan)"></div></div>

        <div class="status-row"><span>JETPACK ENERGY [Q]</span><span id="eva-en" style="color:var(--amber)">100%</span></div>
        <div class="gauge-bar"><div class="gauge-fill" id="bar-en" style="width:100%;background:var(--amber)"></div></div>

        <div class="status-row"><span>TEMPERATURE</span><span id="eva-temp" style="color:var(--cyan)">-173 °C</span></div>
        <div class="status-row"><span>RADIATION</span><span id="eva-rad" style="color:var(--amber)">0.42 mSv/h</span></div>
      </div>

      <div class="panel visor-scanner" style="width:320px;">
        <div class="label-micro" style="color:var(--cyan);">GEOLOGICAL PULSE SCANNER</div>
        <div id="eva-scan-list" style="margin-top:6px;"></div>
        <div class="mono" style="font-size:10px;color:var(--text-muted);margin-top:8px;">
          [WASD] Walk • [SPACE] Jump • [Q] Jetpack • [B] Build Base
        </div>
        <div style="display:flex;gap:5px;margin-top:10px;">
          <button class="btn-sci primary" id="eva-scan" style="flex:1;padding:7px;font-size:10px;">SCAN [F]</button>
          <button class="btn-sci amber" id="eva-build" style="flex:1;padding:7px;font-size:10px;">BUILD [B]</button>
          <button class="btn-sci" id="eva-inv" style="padding:7px 8px;font-size:10px;">CRAFT [C]</button>
          <button class="btn-sci" id="eva-view" style="padding:7px 8px;font-size:10px;">[V]</button>
          <button class="btn-sci" id="eva-menu" style="padding:7px 8px;font-size:10px;">ESC</button>
        </div>
      </div>
    `;

    this.hudContainer.querySelector('#eva-scan')?.addEventListener('click', () => this.engine.triggerEvaScan());
    this.hudContainer.querySelector('#eva-build')?.addEventListener('click', () => {
      this.invTab = 'base';
      this.modal = 'inventory';
      this.renderModal();
    });
    this.hudContainer.querySelector('#eva-inv')?.addEventListener('click', () => {
      this.invTab = 'craft';
      this.modal = 'inventory';
      this.renderModal();
    });
    this.hudContainer.querySelector('#eva-view')?.addEventListener('click', () => this.engine.togglePerspective());
    this.hudContainer.querySelector('#eva-menu')?.addEventListener('click', () => {
      this.modal = 'pause';
      this.renderModal();
    });
    this.hudContainer.querySelector('#eva-interact-banner')?.addEventListener('click', () => this.engine.triggerEvaInteract());
  }

  private renderSolarMap(): void {
    const b = this.selectedMapBody;
    const isTarget = this.engine.getNavigationTarget() === b.id;

    const listHtml = SOLAR_SYSTEM_CATALOG.map(
      (item) => `
      <button class="body-list-item ${item.category === 'moon' ? 'moon' : ''} ${item.id === b.id ? 'selected' : ''}" data-body="${item.id}">
        <span>${item.category === 'moon' ? '↳ ' : ''}${item.name}</span>
        <span style="opacity:0.6;font-size:9px;">${item.category.toUpperCase()}</span>
      </button>
    `
    ).join('');

    this.hudContainer.innerHTML = `
      <div class="panel map-sidebar-left" style="top:20px;">
        <div class="label-micro" style="color:var(--cyan);margin-bottom:8px;">SOLAR SYSTEM DIRECTORY</div>
        ${listHtml}
      </div>

      <div class="panel map-inspector" style="top:20px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;">
          <div>
            <div class="label-micro">${b.subtitle}</div>
            <h2 style="font-size:22px;font-weight:600;letter-spacing:0.08em;margin-top:2px;">${b.name}</h2>
          </div>
          <span class="hazard-pill hazard-${b.hazardLevel}">${b.hazardLevel}</span>
        </div>

        <p style="font-size:12px;line-height:1.55;color:var(--text-muted);margin:12px 0;">${b.description}</p>

        <div class="status-row"><span>DISTANCE</span><span>${b.realDistanceLabel}</span></div>
        <div class="status-row"><span>GRAVITY</span><span>${b.gravity}</span></div>
        <div class="status-row"><span>TEMPERATURE</span><span>${b.temperature}</span></div>
        <div class="status-row"><span>ATMOSPHERE</span><span>${b.atmosphere}</span></div>
        <div class="status-row"><span>2347 STATUS</span><span style="color:var(--amber)">${b.colonyStatus}</span></div>

        <div class="label-micro" style="margin-top:12px;">DETECTED RESOURCES</div>
        <div class="resource-chips">${b.resources.map((r) => `<span class="chip">${r}</span>`).join('')}</div>

        ${
          b.id !== 'sun'
            ? `<button class="btn-sci primary" id="map-transit" style="width:100%;margin-top:14px;">ENGAGE INTERPLANETARY TRANSIT →</button>`
            : ''
        }
        <button class="btn-sci ${isTarget ? '' : 'amber'}" id="map-set-target" style="width:100%;margin-top:8px;">
          ${isTarget ? '✓ NAVIGATION TARGET LOCKED' : 'SET NAVIGATION TARGET'}
        </button>
        <button class="btn-sci" id="map-back" style="width:100%;margin-top:8px;">RETURN TO EXPEDITION [M / ESC]</button>
      </div>

      <div class="panel hint-pill">DRAG TO ROTATE • SCROLL TO ZOOM • CLICK ANY PLANET OR MOON</div>
    `;

    this.hudContainer.querySelectorAll('.body-list-item').forEach((el) => {
      el.addEventListener('click', () => this.engine.selectMapBody((el as HTMLElement).dataset.body!));
    });
    this.hudContainer.querySelector('#map-transit')?.addEventListener('click', () => this.engine.transitToBody(b.id));
    this.hudContainer.querySelector('#map-set-target')?.addEventListener('click', () => {
      this.engine.setNavigationTarget(b.id);
      this.renderSolarMap();
    });
    this.hudContainer.querySelector('#map-back')?.addEventListener('click', () => this.engine.closeSolarMap());
  }

  private updateLiveHud(t: TelemetrySnapshot): void {
    const set = (id: string, text: string) => {
      const el = this.hudContainer.querySelector(`#${id}`);
      if (el) el.textContent = text;
    };

    if (this.mode === 'space-flight') {
      set('hud-loc', t.locationLabel);
      set('hud-target', t.navTargetName);
      set('hud-dist', `${t.distToTargetKm.toLocaleString()} km`);
      set('hud-speed', `${t.shipSpeedKms.toFixed(2)} km/s${t.shipBoost ? ' [BOOST]' : ''}`);
      set('hud-fps', `${t.fps}`);
      set('hud-hull', `${t.shipHull}%`);
      set('hud-fuel', `${t.shipFuel}%`);
      set('hud-ship-name', `${t.activeShipName.toUpperCase()} // SYSTEMS`);

      const barFuel = this.hudContainer.querySelector('#bar-fuel') as HTMLElement | null;
      if (barFuel) barFuel.style.width = `${t.shipFuel}%`;

      const banner = this.hudContainer.querySelector('#landing-banner') as HTMLElement | null;
      if (banner) {
        banner.style.display = t.canLand ? 'block' : 'none';
        banner.innerHTML = `${t.landableTargetName} ORBIT REACHED — PRESS <strong>[L]</strong> OR CLICK TO LAND`;
      }
      const landBtn = this.hudContainer.querySelector('#btn-land') as HTMLButtonElement | null;
      if (landBtn) {
        landBtn.classList.toggle('primary', t.canLand);
        landBtn.style.opacity = t.canLand ? '1' : '0.52';
      }
    } else if (this.mode === 'lunar-eva') {
      set('eva-loc', t.locationLabel);
      set('eva-fps', `${t.fps}`);
      set('eva-int', `${t.suitIntegrity}%`);
      set('eva-o2', `${t.suitOxygen}%`);
      set('eva-en', `${t.suitEnergy}%`);
      set('eva-temp', t.temperatureLabel);
      set('eva-rad', t.radiationLabel);

      const setBar = (id: string, pct: number) => {
        const el = this.hudContainer.querySelector(`#${id}`) as HTMLElement | null;
        if (el) el.style.width = `${pct}%`;
      };
      setBar('bar-int', t.suitIntegrity);
      setBar('bar-o2', t.suitOxygen);
      setBar('bar-en', t.suitEnergy);

      const haz = this.hudContainer.querySelector('#eva-hazard-banner') as HTMLElement | null;
      if (haz) {
        haz.style.display = t.hazardWarning ? 'block' : 'none';
        if (t.hazardWarning) haz.textContent = t.hazardWarning;
      }

      const banner = this.hudContainer.querySelector('#eva-interact-banner') as HTMLElement | null;
      if (banner) {
        banner.style.display = t.nearbyPrompt ? 'block' : 'none';
        if (t.nearbyPrompt) banner.textContent = t.nearbyPrompt;
      }

      const scanList = this.hudContainer.querySelector('#eva-scan-list');
      if (scanList) {
        scanList.innerHTML =
          t.scanNodes.length > 0
            ? t.scanNodes
                .map((n) => `<div class="discovery-item ${n.category === 'anomaly' ? 'anomaly' : ''}"><span>${n.name}</span><span>${n.dist}m</span></div>`)
                .join('')
            : '<div class="discovery-item"><span>ALL LOCAL DEPOSITS COLLECTED</span><span>✓</span></div>';
      }
    }
  }

  private renderModal(): void {
    if (this.modal === 'none') {
      this.modalContainer.innerHTML = '';
      return;
    }

    let bodyHtml = '';
    if (this.modal === 'pause') {
      bodyHtml = `
        <div class="label-micro" style="color:var(--cyan);">EXPEDITION PAUSED</div>
        <h2 style="margin:6px 0 16px;">COMMAND MENU</h2>
        <div style="display:flex;flex-direction:column;gap:9px;">
          <button class="btn-sci primary" id="pm-resume">RESUME EXPEDITION</button>
          <button class="btn-sci" id="pm-quicksave">QUICK SAVE (SLOT 1)</button>
          <button class="btn-sci" id="pm-saveload">SAVE / LOAD / EXPORT JSON</button>
          <button class="btn-sci" id="pm-settings">SETTINGS & AUDIO</button>
          <button class="btn-sci amber" id="pm-menu">RETURN TO MAIN MENU</button>
        </div>
      `;
    } else if (this.modal === 'inventory') {
      bodyHtml = this.renderTabbedCommandModal();
    } else if (this.modal === 'saveload') {
      const slots = ['autosave', 'slot-1', 'slot-2', 'slot-3'];
      bodyHtml = `
        <div class="label-micro" style="color:var(--cyan);">MAC ↔ HTML COMPATIBLE SAVE SYSTEM</div>
        <h2 style="margin:6px 0 12px;">SAVE & LOAD EXPEDITION</h2>
        ${slots
          .map((id) => {
            const s = this.slotsCache[id];
            return `
            <div class="discovery-item" style="padding:10px;margin-top:8px;">
              <div>
                <div style="font-weight:700;color:var(--text-primary);">${id.toUpperCase()}</div>
                <div style="font-size:10px;color:var(--text-muted);">${s ? `${s.locationLabel} • ${s.savedAt}` : 'EMPTY SLOT'}</div>
              </div>
              <div style="display:flex;gap:6px;">
                ${this.mode !== 'main-menu' && id !== 'autosave' ? `<button class="btn-sci" data-save="${id}" style="padding:5px 9px;font-size:10px;">SAVE</button>` : ''}
                ${s ? `<button class="btn-sci primary" data-load="${id}" style="padding:5px 9px;font-size:10px;">LOAD</button>` : ''}
                ${s ? `<button class="btn-sci amber" data-export="${id}" style="padding:5px 9px;font-size:10px;">EXPORT</button>` : ''}
              </div>
            </div>`;
          })
          .join('')}
        <div style="margin-top:14px;display:flex;gap:8px;align-items:center;">
          <label class="btn-sci" style="flex:1;text-align:center;">
            IMPORT .SOLARIS.JSON SAVE
            <input type="file" id="import-save-input" accept=".json" style="display:none;" />
          </label>
        </div>
      `;
    } else if (this.modal === 'settings') {
      const v = this.engine.audio.volumes;
      bodyHtml = `
        <div class="label-micro" style="color:var(--cyan);">GRAPHICS & PROCEDURAL AUDIO</div>
        <h2 style="margin:6px 0 14px;">SETTINGS</h2>
        <div style="display:flex;gap:8px;margin-bottom:18px;">
          ${(['low', 'medium', 'high', 'ultra'] as QualityLevel[])
            .map((q) => `<button class="btn-sci ${this.quality === q ? 'primary' : ''}" data-q="${q}" style="flex:1;">${q.toUpperCase()}</button>`)
            .join('')}
        </div>
        <div class="status-row"><span>MASTER VOLUME</span><input type="range" id="vol-master" min="0" max="100" value="${Math.round(v.master * 100)}" /></div>
        <div class="status-row"><span>EFFECTS VOLUME</span><input type="range" id="vol-sfx" min="0" max="100" value="${Math.round(v.sfx * 100)}" /></div>
        <div class="status-row"><span>AMBIENT VOLUME</span><input type="range" id="vol-amb" min="0" max="100" value="${Math.round(v.ambient * 100)}" /></div>
      `;
    } else if (this.modal === 'credits') {
      bodyHtml = `
        <div class="label-micro" style="color:var(--cyan);">SOLARIS: THE LAST EXPEDITION</div>
        <h2 style="margin:6px 0 12px;">CONTROLS & ARCHITECTURE</h2>
        <div class="status-row"><span>SPACE FLIGHT</span><span>WASD + SHIFT Boost + SPACE Brake + T Align + L Land</span></div>
        <div class="status-row"><span>PLANETARY EVA</span><span>WASD Walk + SPACE Jump + Q Jetpack + F Scan + E Interact</span></div>
        <div class="status-row"><span>SYSTEMS</span><span>M Solar Map • C Craft • B Build Base • TAB Inventory • V Camera</span></div>
      `;
    }

    this.modalContainer.innerHTML = `
      <div class="modal-backdrop" id="modal-bg">
        <div class="panel modal-card">
          ${bodyHtml}
          <button class="btn-sci" id="close-modal" style="margin-top:16px;width:100%;">CLOSE [ESC]</button>
        </div>
      </div>
    `;

    this.bindModalEvents();
  }

  private renderTabbedCommandModal(): string {
    const t = this.telemetry;
    const inv = t?.inventory ?? {};
    const unlockedUpgrades = new Set(t?.unlockedUpgrades ?? []);
    const unlockedShips = new Set(t?.unlockedShips ?? ['explorer']);
    const tabs: Array<[InventoryTab, string]> = [
      ['bag', 'INVENTORY'],
      ['craft', 'CRAFTING'],
      ['base', 'BASE BUILD'],
      ['ships', 'SPACECRAFT'],
      ['journal', 'MISSIONS & LOGS'],
    ];

    const tabBar = `
      <div style="display:flex;gap:6px;margin-bottom:16px;flex-wrap:wrap;">
        ${tabs
          .map(
            ([id, label]) =>
              `<button class="btn-sci ${this.invTab === id ? 'primary' : ''}" data-invtab="${id}" style="flex:1;padding:7px 8px;font-size:10.5px;">${label}</button>`
          )
          .join('')}
      </div>
    `;

    let content = '';
    if (this.invTab === 'bag') {
      const consumables = new Set(['Oxygen Cell', 'Energy Cell', 'Fusion Fuel Pod']);
      content = `
        <div class="inv-grid">
          ${Object.entries(inv)
            .map(
              ([k, v]) => `
            <div class="inv-slot">
              <div class="label-micro">${consumables.has(k) ? 'CONSUMABLE' : 'RESOURCE'}</div>
              <div style="margin:4px 0;font-weight:600;">${k}</div>
              <div class="mono" style="color:var(--cyan);margin-bottom:6px;">x ${v}</div>
              ${consumables.has(k) ? `<button class="btn-sci primary" data-use="${k}" style="width:100%;padding:5px;font-size:10px;">USE</button>` : ''}
            </div>`
            )
            .join('')}
        </div>
      `;
    } else if (this.invTab === 'craft') {
      content = CRAFTING_RECIPES.map((r) => {
        const owned = r.unlockKey ? unlockedUpgrades.has(r.unlockKey) : false;
        const costStr = Object.entries(r.cost)
          .map(([k, v]) => `${k}: ${v}`)
          .join(' • ');
        return `
          <div class="discovery-item" style="padding:10px;margin-top:7px;">
            <div style="max-width:74%;">
              <div style="font-weight:700;color:var(--text-primary);">${r.name} <span style="color:var(--amber);font-size:10px;">[${r.category.toUpperCase()}]</span></div>
              <div style="font-size:10.5px;color:var(--text-muted);margin:2px 0;">${r.description}</div>
              <div style="font-size:10px;color:var(--cyan);">${costStr}</div>
            </div>
            <button class="btn-sci ${owned ? '' : 'primary'}" data-craft="${r.id}" style="padding:6px 10px;font-size:10px;">
              ${owned ? 'INSTALLED ✓' : 'CRAFT'}
            </button>
          </div>`;
      }).join('');
    } else if (this.invTab === 'base') {
      content = `
        <div class="mono" style="font-size:11px;color:var(--amber);margin-bottom:8px;">
          ${this.mode === 'lunar-eva' ? `CONSTRUCTING ON ${t?.locationLabel ?? 'SURFACE'} (PLACED: ${t?.baseCountOnPlanet ?? 0})` : 'LAND ON ANY PLANET OR MOON TO CONSTRUCT BASE MODULES'}
        </div>
        ${BASE_MODULES.map((m) => {
          const costStr = Object.entries(m.cost)
            .map(([k, v]) => `${k}: ${v}`)
            .join(' • ');
          return `
            <div class="discovery-item" style="padding:10px;margin-top:7px;">
              <div style="max-width:74%;">
                <div style="font-weight:700;color:var(--text-primary);">${m.name}</div>
                <div style="font-size:10.5px;color:var(--text-muted);">${m.benefit}</div>
                <div style="font-size:10px;color:var(--cyan);">${costStr}</div>
              </div>
              <button class="btn-sci primary" data-build="${m.id}" style="padding:6px 10px;font-size:10px;">BUILD</button>
            </div>`;
        }).join('')}
      `;
    } else if (this.invTab === 'ships') {
      content = SHIP_CLASSES.map((s) => {
        const owned = unlockedShips.has(s.id);
        const active = t?.activeShipId === s.id;
        const costStr = Object.entries(s.unlockCost)
          .map(([k, v]) => `${k}: ${v}`)
          .join(' • ');
        return `
          <div class="discovery-item ${s.role === 'Advanced' ? 'anomaly' : ''}" style="padding:10px;margin-top:7px;">
            <div style="max-width:72%;">
              <div style="font-weight:700;color:var(--text-primary);">${s.name} <span style="color:var(--amber);font-size:10px;">[${s.role.toUpperCase()}]</span></div>
              <div style="font-size:10.5px;color:var(--text-muted);">${s.description}</div>
              <div style="font-size:10px;color:var(--cyan);">Speed ${Math.round(s.speedMult * 100)}% • Hull ${s.hullMax} ${costStr && !owned ? `• Cost: ${costStr}` : ''}</div>
            </div>
            <button class="btn-sci ${active ? '' : 'primary'}" data-ship="${s.id}" style="padding:6px 10px;font-size:10px;">
              ${active ? 'ACTIVE ✓' : owned ? 'SELECT' : 'COMMISSION'}
            </button>
          </div>`;
      }).join('');
    } else if (this.invTab === 'journal') {
      const done = new Set(t?.completedMissions ?? []);
      const discoveries = t?.discoveries ?? [];
      const visited = t?.visitedPlanets ?? [];
      content = `
        <div class="label-micro" style="color:var(--emerald);margin-bottom:6px;">WORLDS VISITED (${visited.length} / 14)</div>
        <div class="resource-chips" style="margin-bottom:14px;">${visited.map((v) => `<span class="chip">${v.toUpperCase()}</span>`).join('')}</div>

        <div class="label-micro" style="color:var(--amber);">EXPEDITION OBJECTIVES</div>
        ${EXPEDITION_MISSIONS.map(
          (m) => `<div class="discovery-item ${done.has(m) ? '' : 'outpost'}"><span>${done.has(m) ? '✓ ' : '○ '}${m}</span><span>${done.has(m) ? 'DONE' : 'ACTIVE'}</span></div>`
        ).join('')}

        <div class="label-micro" style="margin-top:16px;color:var(--violet);">DISCOVERED LOGS & MYSTERIES</div>
        ${discoveries.map((d) => `<div class="discovery-item anomaly" style="display:block;line-height:1.45;">${d}</div>`).join('')}
      `;
    }

    return `${tabBar}${content}`;
  }

  private bindModalEvents(): void {
    this.modalContainer.querySelector('#close-modal')?.addEventListener('click', () => {
      this.modal = 'none';
      this.renderModal();
    });
    this.modalContainer.querySelector('#pm-resume')?.addEventListener('click', () => {
      this.modal = 'none';
      this.renderModal();
    });
    this.modalContainer.querySelector('#pm-quicksave')?.addEventListener('click', async () => {
      await this.engine.saveToSlot('slot-1');
      this.modal = 'none';
      this.renderModal();
    });
    this.modalContainer.querySelector('#pm-saveload')?.addEventListener('click', async () => {
      this.slotsCache = await this.engine.saves.listSlots();
      this.modal = 'saveload';
      this.renderModal();
    });
    this.modalContainer.querySelector('#pm-settings')?.addEventListener('click', () => {
      this.modal = 'settings';
      this.renderModal();
    });
    this.modalContainer.querySelector('#pm-menu')?.addEventListener('click', () => this.engine.setMode('main-menu'));

    this.modalContainer.querySelectorAll('[data-invtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.invTab = (btn as HTMLElement).dataset.invtab as InventoryTab;
        this.renderModal();
      });
    });
    this.modalContainer.querySelectorAll('[data-use]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.useConsumable((btn as HTMLElement).dataset.use!);
        this.renderModal();
      });
    });
    this.modalContainer.querySelectorAll('[data-craft]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.craftRecipe((btn as HTMLElement).dataset.craft!);
        this.renderModal();
      });
    });
    this.modalContainer.querySelectorAll('[data-build]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.engine.buildBaseModule((btn as HTMLElement).dataset.build!)) {
          this.modal = 'none';
          this.renderModal();
        }
      });
    });
    this.modalContainer.querySelectorAll('[data-ship]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.engine.selectOrUnlockShip((btn as HTMLElement).dataset.ship!);
        this.renderModal();
      });
    });

    this.modalContainer.querySelectorAll('[data-save]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await this.engine.saveToSlot((btn as HTMLElement).dataset.save!);
        this.slotsCache = await this.engine.saves.listSlots();
        this.renderModal();
      });
    });
    this.modalContainer.querySelectorAll('[data-load]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const data = this.slotsCache[(btn as HTMLElement).dataset.load!];
        if (data) this.engine.applySaveData(data);
      });
    });
    this.modalContainer.querySelectorAll('[data-export]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const data = this.slotsCache[(btn as HTMLElement).dataset.export!];
        if (data) this.engine.saves.exportToJsonFile(data);
      });
    });
    this.modalContainer.querySelector('#import-save-input')?.addEventListener('change', async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const parsed = this.engine.saves.parseSave(await file.text());
      if (parsed) this.engine.applySaveData(parsed);
      else this.showToast('INVALID SOLARIS SAVE FILE', 'amber');
    });

    this.modalContainer.querySelectorAll('[data-q]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.quality = (btn as HTMLElement).dataset.q as QualityLevel;
        this.engine.setQuality(this.quality);
        this.renderModal();
      });
    });

    const bindVol = () => {
      const m = Number((this.modalContainer.querySelector('#vol-master') as HTMLInputElement)?.value ?? 70) / 100;
      const s = Number((this.modalContainer.querySelector('#vol-sfx') as HTMLInputElement)?.value ?? 80) / 100;
      const a = Number((this.modalContainer.querySelector('#vol-amb') as HTMLInputElement)?.value ?? 45) / 100;
      this.engine.audio.setVolumes(m, s, a);
    };
    this.modalContainer.querySelector('#vol-master')?.addEventListener('input', bindVol);
    this.modalContainer.querySelector('#vol-sfx')?.addEventListener('input', bindVol);
    this.modalContainer.querySelector('#vol-amb')?.addEventListener('input', bindVol);
  }

  private bindKeys(): void {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (k === 'escape') {
        if (this.modal !== 'none') {
          this.modal = 'none';
          this.renderModal();
        } else if (this.mode === 'solar-map') {
          this.engine.closeSolarMap();
        } else if (this.mode !== 'main-menu') {
          this.modal = 'pause';
          this.renderModal();
        }
      } else if (k === 'm' && this.mode !== 'main-menu') {
        if (this.mode === 'solar-map') this.engine.closeSolarMap();
        else this.engine.setMode('solar-map');
      } else if (k === 'tab' && this.mode !== 'main-menu') {
        e.preventDefault();
        this.invTab = 'bag';
        this.modal = this.modal === 'inventory' ? 'none' : 'inventory';
        this.renderModal();
      } else if (k === 'c' && this.mode !== 'main-menu') {
        this.invTab = 'craft';
        this.modal = this.modal === 'inventory' ? 'none' : 'inventory';
        this.renderModal();
      } else if (k === 'b' && this.mode !== 'main-menu') {
        this.invTab = 'base';
        this.modal = this.modal === 'inventory' ? 'none' : 'inventory';
        this.renderModal();
      } else if (k === 'j' && this.mode !== 'main-menu') {
        this.invTab = 'journal';
        this.modal = this.modal === 'inventory' ? 'none' : 'inventory';
        this.renderModal();
      }
    });
  }

  private startRadarLoop(): void {
    const tick = () => {
      requestAnimationFrame(tick);
      if (this.mode !== 'space-flight') return;
      const canvas = this.hudContainer.querySelector('#radar-canvas') as HTMLCanvasElement | null;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      this.radarAngle += 0.04;
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const r = w * 0.44;

      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(92, 225, 255, 0.28)';
      ctx.lineWidth = 1;
      for (const f of [0.35, 0.7, 1]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r * f, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(92, 225, 255, 0.85)';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(this.radarAngle) * r, cy + Math.sin(this.radarAngle) * r);
      ctx.stroke();

      ctx.fillStyle = '#5ce1ff';
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.62, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff4d6d';
      ctx.beginPath();
      ctx.arc(cx - r * 0.34, cy + r * 0.25, 2.8, 0, Math.PI * 2);
      ctx.fill();
    };
    tick();
  }
}
