/**
 * South Kensington Live GTA Radar Minimap, Real-Time Chassis Damage Telemetry,
 * Landmark Street Detector, & Full-Screen Operations Map Menu.
 */

import { CAMPAIGN_MISSIONS, WORLD_MISSION_RINGS } from './missions.js';

export class HUDController {
  constructor(manifest) {
    this.manifest = manifest;

    this.hudEl = document.getElementById('hud');
    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.minimapCtx = this.minimapCanvas.getContext('2d');
    this.fullmapCanvas = document.getElementById('fullmap-canvas');
    this.fullmapCtx = this.fullmapCanvas.getContext('2d');

    this.cashEl = document.getElementById('cash-display');
    this.clockEl = document.getElementById('clock-display');
    this.crestsEl = document.getElementById('crests-display');
    this.wrecksEl = document.getElementById('wrecks-display');
    this.radioEl = document.getElementById('radio-display');
    this.wantedWrap = document.getElementById('wanted-stars');
    this.starEls = [...this.wantedWrap.querySelectorAll('.star')];

    this.healthBar = document.getElementById('health-bar');
    this.armourBar = document.getElementById('armour-bar');
    this.boostBar = document.getElementById('boost-bar');
    this.comboBanner = document.getElementById('combo-banner');
    this.comboMultEl = document.getElementById('combo-mult');
    this.comboPtsEl = document.getElementById('combo-pts');
    this.comboLblEl = document.getElementById('combo-label');
    this.damageCard = document.getElementById('damage-card');
    this.damageStatus = document.getElementById('damage-status');
    this.damagePct = document.getElementById('damage-pct');
    this.damageBar = document.getElementById('damage-bar');

    this.speedoWrap = document.getElementById('speedo-wrap');
    this.speedNum = document.getElementById('speed-num');
    this.gearInd = document.getElementById('gear-ind');
    this.vehicleBanner = document.getElementById('vehicle-banner');
    this.streetBanner = document.getElementById('street-banner');
    this.districtBanner = document.getElementById('district-banner');

    this.missionBox = document.getElementById('mission-box');
    this.missionTag = document.getElementById('mission-tag');
    this.missionTitle = document.getElementById('mission-title');
    this.missionObj = document.getElementById('mission-obj');
    this.missionMeta = document.getElementById('mission-meta');

    this.contextPrompt = document.getElementById('context-prompt');
    this.centerBanner = document.getElementById('center-banner');
    this.bannerTitle = document.getElementById('banner-title');
    this.bannerSub = document.getElementById('banner-sub');
    this.cameraFlash = document.getElementById('camera-flash');
    this.policeVignette = document.getElementById('police-vignette');

    this.menuOverlay = document.getElementById('menu-overlay');
    this.missionListEl = document.getElementById('mission-list');
    this.fastTravelEl = document.getElementById('fast-travel-bar');
    this.hitMarkerEl = document.getElementById('hit-marker');
    this.fpsEl = document.getElementById('fps-display');

    this.bannerTimer = 0;
    this.hitMarkerTimer = 0;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.showFps = false;
    this.menuOpen = false;
    this.minimapFrame = 0;
  }

  triggerHitMarker(isKill = false) {
    if (!this.hitMarkerEl) return;
    this.hitMarkerEl.classList.remove('hidden');
    this.hitMarkerEl.classList.toggle('kill', !!isKill);
    this.hitMarkerTimer = isKill ? 0.22 : 0.13;
  }

  bindSettings(player, mobileControls = null) {
    const sensEl = document.getElementById('set-sens');
    const sensVal = document.getElementById('set-sens-val');
    const autoEl = document.getElementById('set-autocenter');
    const shakeEl = document.getElementById('set-shake');
    const fpsEl = document.getElementById('set-fps');
    const touchEl = document.getElementById('set-touch');
    if (!sensEl) return;

    const saved = (() => {
      try { return JSON.parse(localStorage.getItem('imperial_gta_settings_v1') || 'null'); } catch (_) { return null; }
    })();
    if (saved) {
      player.settings.mouseSens = saved.mouseSens ?? 1.0;
      player.settings.autoCenter = saved.autoCenter ?? true;
      player.settings.screenShake = saved.screenShake ?? true;
      this.showFps = !!saved.showFps;
    }

    const syncUI = () => {
      sensEl.value = String(player.settings.mouseSens);
      if (sensVal) sensVal.textContent = `${Number(player.settings.mouseSens).toFixed(1)}x`;
      if (autoEl) autoEl.checked = !!player.settings.autoCenter;
      if (shakeEl) shakeEl.checked = !!player.settings.screenShake;
      if (fpsEl) fpsEl.checked = !!this.showFps;
      if (touchEl && mobileControls) touchEl.checked = !!mobileControls.isActive();
      if (this.fpsEl) this.fpsEl.classList.toggle('hidden', !this.showFps);
    };
    const persist = () => {
      try {
        localStorage.setItem('imperial_gta_settings_v1', JSON.stringify({
          ...player.settings, showFps: this.showFps,
        }));
      } catch (_) {}
      syncUI();
    };
    syncUI();

    sensEl.oninput = () => { player.settings.mouseSens = parseFloat(sensEl.value); persist(); };
    if (autoEl) autoEl.onchange = () => { player.settings.autoCenter = autoEl.checked; persist(); };
    if (shakeEl) shakeEl.onchange = () => { player.settings.screenShake = shakeEl.checked; persist(); };
    if (fpsEl) fpsEl.onchange = () => { this.showFps = fpsEl.checked; persist(); };
    if (touchEl && mobileControls) {
      touchEl.onchange = () => { mobileControls.setForceOverride(touchEl.checked); };
    }
  }

  showHUD() { this.hudEl.classList.remove('hidden'); }

  showBanner(title, sub, style = 'mission', duration = 3.8) {
    this.bannerTitle.textContent = title;
    this.bannerTitle.className = style === 'wasted' ? 'wasted' : style === 'busted' ? 'busted' : style === 'stunt' ? 'stunt' : '';
    this.bannerSub.textContent = sub || '';
    this.centerBanner.classList.remove('hidden');
    this.bannerTimer = duration;
  }

  triggerSpeedFlash() {
    this.cameraFlash.style.opacity = '0.88';
    setTimeout(() => { this.cameraFlash.style.opacity = '0'; }, 120);
  }

  bindMenuActions({ onStartMission, onFastTravel, onWeather, onQuality, onSpawnSupercar, onClearWanted, onTaxiJob, onStartDerby, onResume }) {
    this.fastTravelEl.innerHTML = '';
    for (const lm of this.manifest.landmarks || []) {
      const btn = document.createElement('button');
      btn.textContent = lm.name;
      btn.onclick = () => { onFastTravel(lm); this.setMenuOpen(false); };
      this.fastTravelEl.appendChild(btn);
    }
    document.querySelectorAll('[data-weather]').forEach((b) => { b.onclick = () => onWeather(b.dataset.weather); });
    document.querySelectorAll('[data-quality]').forEach((b) => { b.onclick = () => onQuality && onQuality(b.dataset.quality); });
    document.getElementById('btn-spawn-supercar').onclick = () => { onSpawnSupercar(); this.setMenuOpen(false); };
    document.getElementById('btn-clear-wanted').onclick = () => onClearWanted();
    document.getElementById('btn-taxi-job').onclick = () => { onTaxiJob(); this.setMenuOpen(false); };
    document.getElementById('btn-start-derby').onclick = () => { onStartDerby(); this.setMenuOpen(false); };
    document.getElementById('btn-resume').onclick = () => { this.setMenuOpen(false); if (onResume) onResume(); };
    this._onStartMission = onStartMission;
  }

  refreshMissionMenu(completedIds) {
    this.missionListEl.innerHTML = '';
    for (const m of CAMPAIGN_MISSIONS) {
      const done = completedIds.has(m.id);
      const row = document.createElement('div');
      row.className = `mission-item${done ? ' done' : ''}`;
      row.innerHTML = `<div><div class="m-name">${done ? '&#10004; ' : ''}${m.id}. ${m.title} <span style="color:#4ade80">&pound;${m.reward.toLocaleString()}</span></div><div class="m-desc">${m.subtitle}</div></div>`;
      const btn = document.createElement('button');
      btn.textContent = done ? 'REPLAY' : 'START';
      btn.onclick = () => { if (this._onStartMission) this._onStartMission(m.id); this.setMenuOpen(false); };
      row.appendChild(btn);
      this.missionListEl.appendChild(row);
    }
  }

  setMenuOpen(open, player = null, worldSys = null, missionMgr = null) {
    this.menuOpen = open;
    this.menuOverlay.classList.toggle('hidden', !open);
    if (open && missionMgr) {
      this.refreshMissionMenu(missionMgr.completedIds);
      if (player && worldSys) this.drawFullMap(player, worldSys, missionMgr);
    }
  }

  /** Detect real Imperial College & South Kensington street / landmark names from (x, z, y)! */
  detectLocation(x, z, y = 0) {
    if (y > 42 && Math.hypot(x, z + 8) < 20) return { street: "QUEEN'S TOWER 54M BELFRY", district: 'BASE JUMP OVERLOOK • PRESS [SPACE] IN AIR' };
    if (y > 14) return { street: 'SOUTH KENSINGTON AIRSPACE', district: `ALTITUDE ${Math.round(y)}M • LONDON SW7` };
    if (z > 384 && x > 105 && x < 225) return { street: 'SOUTH KENSINGTON TUBE PLATFORM', district: 'PICCADILLY & DISTRICT LINE' };
    if (z < -392) {
      if (Math.hypot(x + 78, z + 418) < 22) return { street: 'HYDE PARK HELIPAD', district: 'FLYABLE AIRCRAFT PAD, W2' };
      if (Math.hypot(x + 32, z + 452) < 55) return { street: 'THE ALBERT MEMORIAL', district: 'KENSINGTON GARDENS / HYDE PARK' };
      return { street: 'HYDE PARK & KENSINGTON GARDENS', district: 'ROYAL PARKS, LONDON W2' };
    }
    if (Math.abs(z + 380) < 16) return { street: 'KENSINGTON GORE', district: 'HYDE PARK BORDER, SW7' };
    if (Math.hypot(x + 32, z + 298) < 35) return { street: 'ROYAL ALBERT HALL CONCERT ARENA', district: 'ENTERABLE AUDITORIUM INTERIOR' };
    if (Math.hypot(x + 32, z + 298) < 62) return { street: 'ROYAL ALBERT HALL', district: 'ALBERTOPOLIS, SOUTH KENSINGTON' };
    if (Math.abs(x + 102) < 42 && Math.abs(z + 188) < 36) return { street: 'BEIT QUAD & IMPERIAL UNION', district: 'IMPERIAL COLLEGE LONDON' };
    if (Math.abs(z + 135) < 14) return { street: 'PRINCE CONSORT ROAD', district: 'IMPERIAL COLLEGE CAMPUS' };
    if (Math.abs(x) < 62 && z > -76 && z < 44) return { street: "QUEEN'S TOWER & QUEEN'S LAWN", district: 'IMPERIAL COLLEGE LONDON, SW7' };
    if (Math.abs(z - 58) < 14 && x > -176 && x < 156) return { street: 'IMPERIAL COLLEGE ROAD', district: 'SOUTH KENSINGTON CAMPUS' };
    if (Math.abs(x - 195) < 16 && Math.abs(z + 8) < 13) return { street: 'SOUTH KEN CUSTOMS GARAGE', district: 'EXHIBITION ROAD, SW7' };
    if (Math.abs(x - 12) < 24 && z > 175 && z < 245) return { street: 'NHM HINTZE HALL (BLUE WHALE)', district: 'NATURAL HISTORY MUSEUM INTERIOR' };
    if (Math.abs(x - 165) < 20) {
      if (z > 340) return { street: 'SOUTH KENSINGTON STATION', district: 'EXHIBITION ROAD, SW7' };
      if (z > 165 && z < 285) return { street: 'EXHIBITION ROAD (V&A MUSEUM)', district: 'MUSEUM QUARTER, SW7' };
      if (z > 40 && z <= 165) return { street: 'EXHIBITION ROAD (SCIENCE MUSEUM)', district: 'IMPERIAL COLLEGE / MUSEUM QUARTER' };
      return { street: 'EXHIBITION ROAD', district: 'IMPERIAL COLLEGE LONDON' };
    }
    if (Math.abs(x + 185) < 16) return { street: "QUEEN'S GATE", district: 'SOUTH KENSINGTON, SW7' };
    if (Math.abs(z - 305) < 16) {
      if (x > -90 && x < 120) return { street: 'CROMWELL ROAD (NATURAL HISTORY MUSEUM)', district: 'SOUTH KENSINGTON, SW7' };
      return { street: 'CROMWELL ROAD (A4)', district: 'ROYAL BOROUGH OF KENSINGTON' };
    }
    if (Math.abs(z - 380) < 16) return { street: 'THURLOE STREET', district: 'SOUTH KENSINGTON STATION' };
    if (x > -100 && x < 120 && z > 175 && z < 292) return { street: 'NATURAL HISTORY MUSEUM GARDENS', district: 'CROMWELL ROAD, SW7' };
    return { street: 'SOUTH KENSINGTON', district: 'IMPERIAL COLLEGE LONDON, SW7' };
  }

  update(dt, time, { player, vehicleMgr, worldSys, missionMgr, crashSys, env, audio, promptText, policeTactics = null, customsPos = null, gpsWaypoint = null, dynEvents = null }) {
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.centerBanner.classList.add('hidden');
    }
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer -= dt;
      if (this.hitMarkerTimer <= 0 && this.hitMarkerEl) this.hitMarkerEl.classList.add('hidden');
    }
    if (this.showFps && this.fpsEl) {
      this.fpsAccum += dt;
      this.fpsFrames++;
      if (this.fpsAccum >= 0.4) {
        this.fpsEl.textContent = `${Math.round(this.fpsFrames / this.fpsAccum)} FPS`;
        this.fpsAccum = 0;
        this.fpsFrames = 0;
      }
    }

    if (promptText) {
      this.contextPrompt.textContent = promptText;
      this.contextPrompt.classList.remove('hidden');
    } else {
      this.contextPrompt.classList.add('hidden');
    }

    this.cashEl.textContent = `£${player.cash.toLocaleString()}`;
    this.clockEl.textContent = env.getClockLabel ? env.getClockLabel() : env.preset.label;
    this.crestsEl.textContent = `🏛 ${worldSys.collectedCount}/${worldSys.collectibles.length}`;
    this.wrecksEl.textContent = `💥 ${crashSys.wreckCount}`;
    this.radioEl.textContent = player.vehicle ? `♫ ${audio.getStationName()} [R]` : 'ON FOOT • [F] ENTER VEHICLE';

    const wl = worldSys.wantedLevel;
    this.starEls.forEach((el, idx) => el.classList.toggle('active', idx < wl));
    if (wl > 0) {
      const flashRed = Math.floor(time * 5.5) % 2 === 0;
      this.wantedWrap.className = worldSys.policeSpotted
        ? (flashRed ? 'flashing-red' : 'flashing-blue')
        : (Math.floor(time * 2.5) % 2 === 0 ? '' : 'flashing-blue');
      this.policeVignette.style.opacity = worldSys.policeSpotted ? '0.62' : '0.16';
      this.policeVignette.style.boxShadow = flashRed
        ? 'inset 0 0 110px rgba(239, 68, 68, 0.42)'
        : 'inset 0 0 110px rgba(59, 130, 246, 0.42)';
    } else {
      this.wantedWrap.className = '';
      this.policeVignette.style.opacity = '0';
    }

    this.healthBar.style.width = `${Math.max(0, Math.min(100, player.health))}%`;
    if (this.armourBar) this.armourBar.style.width = `${Math.max(0, Math.min(100, player.armour || 0))}%`;
    this.boostBar.style.width = `${Math.max(0, Math.min(100, player.vehicle ? player.vehicle.boost : 100))}%`;

    // Live Stunt / Drift / Near-Miss Combo HUD!
    if (this.comboBanner && dynEvents) {
      if (dynEvents.comboTimer > 0 && dynEvents.comboPoints > 0) {
        this.comboBanner.classList.remove('hidden');
        this.comboMultEl.textContent = `×${dynEvents.comboMult}`;
        this.comboPtsEl.textContent = `${(dynEvents.comboPoints * dynEvents.comboMult).toLocaleString()} PTS`;
        this.comboLblEl.textContent = dynEvents.comboLabel;
      } else {
        this.comboBanner.classList.add('hidden');
      }
    }

    if (player.vehicle) {
      const v = player.vehicle;
      const mph = Math.round(Math.abs(v.speed) * 2.237);
      this.speedoWrap.classList.remove('hidden');
      this.speedNum.textContent = String(mph);
      this.gearInd.textContent = v.speed < -0.5 ? 'R' : mph < 2 ? 'N' : String(Math.min(6, 1 + Math.floor(mph / 23)));
      this.vehicleBanner.textContent = `${v.label.toUpperCase()} — ${v.category.toUpperCase()}`;
      this.vehicleBanner.classList.remove('hidden');

      // Live Vehicle Chassis Damage Telemetry!
      const hp = Math.max(0, Math.round(v.health));
      const dmg = v.damage;
      this.damageCard.classList.remove('hidden');
      this.damagePct.textContent = `${hp}%`;
      this.damageBar.style.width = `${hp}%`;
      const poppedCnt = v.tyresPopped
        ? (v.tyresPopped.FL ? 1 : 0) + (v.tyresPopped.FR ? 1 : 0) + (v.tyresPopped.RL ? 1 : 0) + (v.tyresPopped.RR ? 1 : 0)
        : 0;
      if (dmg && dmg.exploded) {
        this.damageStatus.textContent = '💥 WRECKED — PRESS [G] NEW CAR';
        this.damageBar.style.background = '#ef4444';
        this.damageCard.classList.add('critical');
      } else if (dmg && dmg.onFire) {
        this.damageStatus.textContent = '🔥 ENGINE FIRE — BAIL OUT [F]!';
        this.damageBar.style.background = '#ef4444';
        this.damageCard.classList.add('critical');
      } else if (v.upsideDown) {
        this.damageStatus.textContent = '🔄 FLIPPED — HOLD [A]/[D] TO ROLL';
        this.damageBar.style.background = '#f97316';
        this.damageCard.classList.add('critical');
      } else if (poppedCnt > 0) {
        this.damageStatus.textContent = `⚠ ${poppedCnt} BLOWN TYRE${poppedCnt > 1 ? 'S' : ''} • CUSTOMS / [G]`;
        this.damageBar.style.background = '#f97316';
        this.damageCard.classList.remove('critical');
      } else if (hp < 45) {
        this.damageStatus.textContent = `⚠ HEAVY DAMAGE (${dmg.detached.size} PARTS LOST)`;
        this.damageBar.style.background = '#f97316';
        this.damageCard.classList.remove('critical');
      } else if (hp < 82) {
        this.damageStatus.textContent = `DENTED CHASSIS • [G] REPAIR`;
        this.damageBar.style.background = '#fbbf24';
        this.damageCard.classList.remove('critical');
      } else {
        this.damageStatus.textContent = 'CHASSIS INTACT • [G] REPAIR';
        this.damageBar.style.background = '#4ade80';
        this.damageCard.classList.remove('critical');
      }
    } else {
      this.speedoWrap.classList.add('hidden');
      this.vehicleBanner.classList.add('hidden');
      this.damageCard.classList.add('hidden');
    }

    const loc = this.detectLocation(player.pos.x, player.pos.z, player.pos.y);
    this.streetBanner.textContent = loc.street;
    this.districtBanner.textContent = loc.district;

    const mInfo = missionMgr.getHUDInfo();
    if (mInfo) {
      this.missionBox.classList.remove('hidden');
      this.missionTag.textContent = mInfo.tag;
      this.missionTitle.textContent = mInfo.title;
      this.missionObj.textContent = mInfo.obj;
      this.missionMeta.textContent = mInfo.meta;
    } else {
      this.missionBox.classList.add('hidden');
    }

    // Redraw 2D minimap at 20 FPS (every 3rd frame) for ultra-smooth 60 FPS WebGL!
    this.minimapFrame = (this.minimapFrame + 1) % 3;
    if (this.minimapFrame === 0) {
      this.drawMinimap(player, vehicleMgr, worldSys, missionMgr, time, policeTactics, customsPos, gpsWaypoint, dynEvents);
    }
  }

  drawMinimap(player, vehicleMgr, worldSys, missionMgr, time, policeTactics = null, customsPos = null, gpsWaypoint = null, dynEvents = null) {
    const ctx = this.minimapCtx;
    const W = this.minimapCanvas.width, H = this.minimapCanvas.height;
    const heading = player.vehicle ? player.vehicle.rotY : (player.smoothCamYaw + player.camYawOffset);

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#121826';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W * 0.5, H * 0.58);
    ctx.rotate(heading);
    ctx.scale(0.50, 0.50);
    ctx.translate(-player.pos.x, -player.pos.z);

    // Hyde Park green top band (Three Z < -392)
    ctx.fillStyle = '#194a2d';
    ctx.fillRect(-520, -560, 1040, 168);
    // Queen's Lawn & Natural History Museum Gardens
    ctx.fillStyle = '#1e5836';
    ctx.fillRect(-54, -74, 108, 112);
    ctx.fillRect(-98, 254, 220, 40);
    // Royal Albert Hall iconic crimson oval!
    ctx.fillStyle = '#7c2524';
    ctx.beginPath();
    ctx.ellipse(-32, -298, 44, 37, 0, 0, Math.PI * 2);
    ctx.fill();
    // Queen's Tower central square!
    ctx.fillStyle = '#2dd4bf';
    ctx.fillRect(-8, -16, 16, 16);

    // Roads
    ctx.lineCap = 'round';
    for (const r of this.manifest.roads || []) {
      ctx.strokeStyle = r.exhibition ? '#475569' : '#334155';
      ctx.lineWidth = r.width;
      ctx.beginPath(); ctx.moveTo(r.x0, r.z0); ctx.lineTo(r.x1, r.z1); ctx.stroke();
    }

    // True GTA V Street-Following A* Turn-by-Turn GPS Route Ribbon (Active Mission OR Smartphone GPS!)
    const target = missionMgr.getActiveTarget() || gpsWaypoint;
    if (target) {
      const routePts = policeTactics && policeTactics.computeFullPath
        ? policeTactics.computeFullPath(player.pos.x, player.pos.z, target.x, target.z)
        : [{ x: player.pos.x, z: player.pos.z }, { x: target.x, z: target.z }];
      const routeCol = missionMgr.getActiveTarget() ? '#fbbf24' : '#c084fc';
      ctx.strokeStyle = 'rgba(9, 13, 22, 0.72)';
      ctx.lineWidth = 8.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      routePts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.z) : ctx.lineTo(pt.x, pt.z)));
      ctx.stroke();

      ctx.strokeStyle = routeCol;
      ctx.lineWidth = 5.0;
      ctx.beginPath();
      routePts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.z) : ctx.lineTo(pt.x, pt.z)));
      ctx.stroke();

      ctx.fillStyle = missionMgr.getActiveTarget() ? '#fde047' : '#e879f9';
      ctx.beginPath(); ctx.arc(target.x, target.z, 9.5 + Math.sin(time * 7) * 2.5, 0, Math.PI * 2); ctx.fill();
    }

    // Walk-Up In-World Mission Ring Icons (I, R, D, H) on Minimap when roaming!
    if (!missionMgr.activeMission && !missionMgr.taxiJob) {
      for (const mr of WORLD_MISSION_RINGS) {
        ctx.fillStyle = '#090d16';
        ctx.strokeStyle = mr.color;
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(mr.x, mr.z, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px Inter, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(mr.letter, mr.x, mr.z + 0.5);
      }
    }

    // Dismounted SCO19 Armed Police Officers (flashing red/blue radar dots!)
    const flashCop = Math.floor(time * 8) % 2 === 0;
    for (const off of worldSys.armedOfficers || []) {
      if (!off.alive) continue;
      ctx.fillStyle = flashCop ? '#ef4444' : '#3b82f6';
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(off.mesh.position.x, off.mesh.position.z, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    // South Ken Customs Garage Cyan Icon Blip!
    if (customsPos) {
      ctx.fillStyle = '#0ea5e9';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(customsPos.x, customsPos.z, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('C', customsPos.x, customsPos.z + 0.5);
    }

    // Hyde Park Helipad "H" Blip + Dynamic World Event Blue-Dot Blips & Moving Tube Train!
    ctx.fillStyle = '#eab308';
    ctx.beginPath(); ctx.arc(-78, -418, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#090d16'; ctx.font = 'bold 11px Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('H', -78, -417.5);

    if (dynEvents) {
      for (const b of dynEvents.getRadarBlips()) {
        ctx.fillStyle = b.color;
        ctx.strokeStyle = '#090d16'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(b.x, b.z, 9.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 11px Inter, sans-serif';
        ctx.fillText(b.label, b.x, b.z + 0.5);
      }
    }

    // Flashing GTA V/VI Police & Helicopter Radar Vision Cones + Spike Strips!
    const flash = Math.floor(time * 8) % 2 === 0;
    if (policeTactics) {
      if (worldSys.wantedLevel > 0) {
        const cones = policeTactics.getVisionCones(worldSys.policeVehicles);
        for (const c of cones) {
          ctx.fillStyle = flash ? 'rgba(239, 68, 68, 0.24)' : 'rgba(59, 130, 246, 0.24)';
          if (c.kind === 'car') {
            // Vehicle forward in 2D map (x, z) is (-sin(rotY), -cos(rotY))
            const fwdAng = Math.atan2(-Math.cos(c.rotY), -Math.sin(c.rotY));
            ctx.beginPath();
            ctx.moveTo(c.x, c.z);
            ctx.arc(c.x, c.z, c.range, fwdAng - c.halfAngle, fwdAng + c.halfAngle);
            ctx.closePath();
            ctx.fill();
          } else if (c.kind === 'heli') {
            ctx.beginPath();
            ctx.arc(c.x, c.z, c.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#e0f2fe';
            ctx.lineWidth = 2.5;
            ctx.stroke();
          }
        }
      }
      // Orange Spike Strips on street!
      for (const s of policeTactics.spikeStrips || []) {
        ctx.save();
        ctx.translate(s.x, s.z);
        ctx.rotate(-s.rotY);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(-5.5, -2.0, 11.0, 4.0);
        ctx.restore();
      }
    }

    // Collectibles
    ctx.fillStyle = '#38bdf8';
    for (const c of worldSys.collectibles) {
      if (!c.collected && Math.hypot(c.pos.x - player.pos.x, c.pos.z - player.pos.z) < 175) {
        ctx.beginPath(); ctx.arc(c.pos.x, c.pos.z, 4.5, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Vehicles
    for (const v of vehicleMgr.vehicles) {
      if (v.isPlayer) continue;
      if (v.damage && v.damage.exploded) {
        ctx.fillStyle = '#f97316';
        ctx.fillRect(v.pos.x - 3.5, v.pos.z - 3.5, 7, 7);
      } else if (v.type === 'police' && v.sirenOn) {
        ctx.fillStyle = flash ? '#ef4444' : '#3b82f6';
        ctx.beginPath(); ctx.arc(v.pos.x, v.pos.z, 8, 0, Math.PI * 2); ctx.fill();
      } else if (v.aiMode === 'racer') {
        ctx.fillStyle = '#f97316';
        ctx.beginPath(); ctx.arc(v.pos.x, v.pos.z, 6.5, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
        ctx.fillRect(v.pos.x - 2.8, v.pos.z - 2.8, 5.6, 5.6);
      }
    }
    ctx.restore();

    // Player Chevron
    ctx.save();
    ctx.translate(W * 0.5, H * 0.58);
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#090c12'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(7, 7); ctx.lineTo(0, 3); ctx.lineTo(-7, 7); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  drawFullMap(player, worldSys, missionMgr) {
    const ctx = this.fullmapCtx;
    const W = this.fullmapCanvas.width, H = this.fullmapCanvas.height;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0c1320';
    ctx.fillRect(0, 0, W, H);

    const toX = (wx) => ((wx + 440) / 880) * W;
    const toY = (wz) => ((wz + 520) / 960) * H;

    ctx.fillStyle = '#184b2e';
    ctx.fillRect(0, 0, W, toY(-392));
    ctx.fillRect(toX(-54), toY(-74), toX(54) - toX(-54), toY(38) - toY(-74));
    ctx.fillRect(toX(-98), toY(254), toX(122) - toX(-98), toY(294) - toY(254));

    ctx.fillStyle = '#8b2626';
    ctx.beginPath(); ctx.ellipse(toX(-32), toY(-298), 24, 18, 0, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = '#475569'; ctx.lineWidth = 5;
    for (const r of this.manifest.roads || []) {
      ctx.beginPath(); ctx.moveTo(toX(r.x0), toY(r.z0)); ctx.lineTo(toX(r.x1), toY(r.z1)); ctx.stroke();
    }

    ctx.font = 'bold 10px Inter, sans-serif'; ctx.textAlign = 'center';
    for (const lm of this.manifest.landmarks || []) {
      const lx = toX(lm.pos[0]), ly = toY(lm.pos[2]);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath(); ctx.arc(lx, ly, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(lm.name, lx, ly - 7);
    }

    const px = toX(player.pos.x), py = toY(player.pos.z);
    ctx.fillStyle = '#4ade80'; ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();

    const t = missionMgr.getActiveTarget();
    if (t) { ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(toX(t.x), toY(t.z), 7, 0, Math.PI * 2); ctx.fill(); }
  }
}
