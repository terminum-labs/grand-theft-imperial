/**
 * GRAND THEFT IMPERIAL — Imperial College London & South Kensington (SW7)
 * Full Blender 5.3 Open World + Complete GTA V/VI Systems:
 *  - Flyable Helicopters, Leaning Superbikes, Santander Cycles & Queen's Tower 54m BASE-Jump Parachuting
 *  - Slow-Mo Weapon/Gadget Wheel (Carbine Drive-By, Sticky C4, EMP Heli/Cop Disabler)
 *  - Auto-Save, Buyable SW7 Properties (Passive £ Income), Saved Custom Car Vault & Character Wardrobe
 *  - Dynamic Free-Roam Armoured Cash Vans, Street Race Duels, Drift/Near-Miss Combos & Moving Tube Train
 *  - Enterable NHM Hintze Hall (Blue Whale), Royal Albert Hall Arena, South Ken Customs & Tube Station
 *  - Live British Met Police Radio Scanner, Freeze-Frame Photo Mode [K] & DualSense/Xbox Gamepad Rumble
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { AudioEngine } from './audio.js';
import { EnvironmentSystem } from './environment.js';
import { CrashSystem } from './crashSystem.js';
import { VehicleManager } from './vehicles.js';
import { PlayerController } from './player.js';
import { PoliceTactics } from './policeTactics.js';
import { WorldSystems } from './worldSystems.js';
import { MissionManager } from './missions.js';
import { CustomsGarage } from './customsGarage.js';
import { ImperialSmartphone } from './smartphone.js';
import { WeaponSystem } from './weapons.js';
import { SaveAndPropertyManager } from './persistence.js';
import { DynamicWorldEvents } from './dynamicEvents.js';
import { PoliceRadioScanner } from './policeRadio.js';
import { PhotoMode } from './photoMode.js';
import { GamepadController } from './gamepad.js';
import { MobileControls } from './mobileControls.js';
import { HUDController } from './hud.js';

const canvas = document.getElementById('game-canvas');
const loadingBar = document.getElementById('loading-bar');
const loadingStatus = document.getElementById('loading-status');
const loadingScreen = document.getElementById('loading-screen');
const btnPlay = document.getElementById('btn-play');

function setProgress(pct, msg) {
  loadingBar.style.width = `${Math.min(100, pct)}%`;
  loadingStatus.textContent = msg;
}

async function boot() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.88;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.25, 2200);

  const audio = new AudioEngine();
  const env = new EnvironmentSystem(renderer, scene, camera, audio);

  setProgress(12, 'Loading Imperial College & South Kensington street manifest...');
  const manifest = await (await fetch('/data/world_manifest.json')).json();

  setProgress(26, "Loading Blender 3D World: Queen's Tower, Albert Hall Arena & Tube Station...");
  const gltfLoader = new GLTFLoader();
  const worldGltf = await gltfLoader.loadAsync('/models/world_imperial.glb', (ev) => {
    if (ev.total) setProgress(26 + (ev.loaded / ev.total) * 40, 'Streaming South Kensington PBR architecture & interiors...');
  });
  scene.add(worldGltf.scene);
  env.registerWorldScene(worldGltf.scene, manifest);

  setProgress(68, 'Loading sculpted clearcoat fleet, Superbike, Helicopter & Tube Train...');
  const crashSys = new CrashSystem(scene, manifest, audio, env.sharedFireLight);
  const vehicleMgr = new VehicleManager(scene, manifest, audio, crashSys, env.sharedPoliceLight);
  await vehicleMgr.loadFleet((frac) => setProgress(68 + frac * 24, 'Preparing breakaway cars, bikes, chopper & Piccadilly Line train...'));

  setProgress(91, 'Loading sculpted Blender hero, London crowds & handheld weapons...');
  const player = new PlayerController(scene, camera, manifest, audio);
  const policeTactics = new PoliceTactics(scene, manifest, vehicleMgr, audio);
  policeTactics.init();

  const worldSys = new WorldSystems(scene, manifest, vehicleMgr, audio, policeTactics);
  await Promise.all([player.loadHeroModel(), worldSys.loadPedestrianModel()]);
  // Apply 16x Anisotropic Filtering across all vehicle templates, hero & crowd rigs for razor-sharp textures!
  for (const tmpl of Object.values(vehicleMgr.templates)) env.applyMaxAnisotropy(tmpl);
  env.applyMaxAnisotropy(player.mesh);
  if (worldSys.pedTemplate) env.applyMaxAnisotropy(worldSys.pedTemplate);
  setProgress(96, 'Arming Weapon Wheel, Police Radio Scanner, Properties & Living SW7...');
  worldSys.init();

  const missionMgr = new MissionManager(scene, manifest, vehicleMgr, worldSys, audio);
  const customsGarage = new CustomsGarage(scene, manifest, vehicleMgr, crashSys, worldSys, audio);
  const saveMgr = new SaveAndPropertyManager(scene, manifest);
  const weapons = new WeaponSystem(scene, camera, vehicleMgr, crashSys, worldSys, policeTactics, audio);
  const dynEvents = new DynamicWorldEvents(scene, manifest, vehicleMgr, worldSys, audio);
  dynEvents.init();
  const policeRadio = new PoliceRadioScanner(audio);
  const photoMode = new PhotoMode(camera, canvas, env);
  const gamepad = new GamepadController();
  const hud = new HUDController(manifest);

  // Restore saved progress automatically from localStorage!
  const loadedSave = saveMgr.loadState(player, worldSys, missionMgr, crashSys);

  const summonVehicle = (type, color, label, customSpec = null) => {
    const fx = -Math.sin(player.rotY), fz = -Math.cos(player.rotY);
    const oldPos = player.pos.clone();
    const rot = player.vehicle ? player.vehicle.rotY : player.rotY;
    if (player.vehicle) player.exitVehicle();
    const dist = type === 'fly_heli' ? 9.0 : 5.2;
    const fresh = vehicleMgr.spawnVehicle(type, oldPos.x + fx * dist, oldPos.z + fz * dist, rot, color ? { color } : {});
    if (fresh) {
      if (customSpec) {
        if (customSpec.paintHex) vehicleMgr.resprayVehicle(fresh, customSpec.paintHex);
        if (customSpec.neonColor) vehicleMgr.setNeonUnderglow(fresh, customSpec.neonColor);
        fresh.upgrades.turbo = !!customSpec.turbo;
        fresh.upgrades.armour = !!customSpec.armour;
        fresh.upgrades.bulletproof = !!customSpec.bulletproof;
      }
      player.enterVehicle(fresh);
      hud.showBanner((label || fresh.label).toUpperCase(), 'Delivered straight to South Kensington!', 'stunt', 2.2);
    }
  };

  const smartphone = new ImperialSmartphone(manifest, {
    onStartMission: (id) => missionMgr.startMission(id, player),
    onTaxiJob: () => missionMgr.startTaxiJob(player),
    onSummonVehicle: (t, c, l) => summonVehicle(t, c, l),
    onSummonCustom: (sc) => summonVehicle(sc.type, sc.paintHex, `★ ${sc.label}`, sc),
    getSavedGarage: () => saveMgr.savedGarage,
    getOwnedProperties: () => saveMgr.ownedProperties,
    onBuyProperty: (id) => {
      const res = saveMgr.buyProperty(id, player);
      if (res.ok) {
        audio.playMissionPassed();
        hud.showBanner('PROPERTY ACQUIRED!', `${res.prop.name} • +£${res.prop.income}/30s passive income!`, 'stunt', 3.4);
        smartphone.pushViralPost('@SavillsSW7', `Breaking: Someone just bought ${res.prop.name} in cash!! 🏢💷 #SouthKenMogul`, 1620);
        saveMgr.saveState(player, worldSys, missionMgr, crashSys);
      } else {
        hud.showBanner('CANNOT PURCHASE', res.msg, 'wasted', 2.4);
      }
    },
    onSelectOutfit: (id, name) => {
      player.setOutfit(id);
      if (player.vehicle && player.vehicle.driverJacketMat) {
        player.vehicle.driverJacketMat.color.setHex(player.jacketHex);
      }
      audio.playCollect();
      hud.showBanner('WARDROBE UPDATED', `Now wearing: ${name}`, 'stunt', 2.0);
      saveMgr.saveState(player, worldSys, missionMgr, crashSys);
    },
    onToggleCycle: () => {
      const on = env.toggleDynamicCycle();
      hud.showBanner('DYNAMIC SKY CYCLE', on ? '24-Hour Live London Time ENABLED' : 'Locked to current preset', 'stunt', 2.0);
    },
    onWeather: (key) => {
      env.dynamicCycle = false;
      env.applyPreset(key);
      hud.showBanner('ATMOSPHERE', env.preset.label, 'stunt', 1.8);
    },
    onSetWaypoint: (wp) => hud.showBanner('GPS ROUTE LOCKED', `Routing to ${wp.name} on radar`, 'stunt', 2.0),
    onFastTravel: (lm) => {
      player.teleport(lm.pos[0], lm.pos[2], 0, lm.pos[1] > 0.3 ? lm.pos[1] : null);
      hud.showBanner(lm.name.toUpperCase(), lm.desc, 'stunt', 2.6);
    },
  });

  customsGarage.onBanner = (t, s, st, d) => hud.showBanner(t, s, st, d);
  customsGarage.onViralPost = (h, txt, likes) => smartphone.pushViralPost(h, txt, likes);
  customsGarage.onSaveToVault = (v) => {
    const ok = saveMgr.saveVehicleToGarage(v);
    if (ok) {
      audio.playCollect();
      saveMgr.saveState(player, worldSys, missionMgr, crashSys);
      return { ok: true, msg: `★ Saved ${v.label} to your Smartphone Garage Vault!` };
    }
    return { ok: false, msg: 'Only cars/trucks can be stored in the Customs Vault.' };
  };

  saveMgr.onIncomePayout = (amt, count) => {
    hud.showBanner('SW7 PROPERTY INCOME', `+£${amt.toLocaleString()} collected from ${count} South Ken propert${count > 1 ? 'ies' : 'y'}!`, 'stunt', 2.6);
  };

  dynEvents.onBanner = (t, s, st, d) => hud.showBanner(t, s, st, d);
  dynEvents.onViralPost = (h, txt, l) => smartphone.pushViralPost(h, txt, l);
  dynEvents.onComboBanked = (payout, score) => {
    if (score > saveMgr.bestCombo) saveMgr.bestCombo = score;
    hud.showBanner('COMBO CASHED OUT!', `${score.toLocaleString()} PTS  +£${payout.toLocaleString()}`, 'stunt', 2.6);
  };

  weapons.onBanner = (t, s, st, d) => hud.showBanner(t, s, st, d);
  weapons.onFired = (kind) => player.triggerFireFeedback(kind);
  weapons.onHitMarker = (isKill) => {
    hud.triggerHitMarker(isKill);
    if (audio && audio.initialized) audio._tone(isKill ? 1480 : 1020, 'sine', 0.045, 0.08, 2200);
  };
  weapons.onC4Exploded = (pos) => missionMgr.handleC4Blast(pos);
  weapons.onActionEvent = (kind, val) => {
    if (kind === 'gunfire') gamepad.rumble(0.2, 0.35, 70);
    else if (kind === 'emp') {
      gamepad.rumble(0.8, 0.7, 260);
      policeRadio.callCustom('All units SW7! Suspect just fired an electromagnetic pulse weapon — cruiser electronics fried!');
    } else if (kind === 'c4_detonate') {
      gamepad.rumble(1.0, 0.95, 420);
      policeRadio.callCustom(`Code Red! ${val} remote C4 explosive${val > 1 ? 's' : ''} detonated in South Kensington!`);
      smartphone.pushViralPost('@SW7Breaking', `MASSIVE C4 BLAST shook the windows along Exhibition Road just now!! 💣🔥`, 2890);
    }
  };
  weapons.onHeliShotDown = () => {
    player.cash += 2000;
    gamepad.rumble(1.0, 1.0, 550);
    policeRadio.callCustom('Mayday! Mayday! NPAS 15 helicopter has lost tail rotor over Imperial College — going down!');
    smartphone.pushViralPost('@LondonHeliWatch', 'NO WAY!! Someone just knocked the Met Police helicopter out of the sky above South Ken!! 🚁💥', 4820);
  };

  // ---- Wire Gameplay, Crash & British Police Radio Events ----
  const triggerRespawn = (kind, msg) => {
    audio.playWasted();
    gamepad.rumble(1.0, 0.8, 500);
    hud.showBanner(kind, msg, kind === 'BUSTED' ? 'busted' : 'wasted', 3.4);
    worldSys.setWantedLevel(0);
    if (customsGarage.isOpen) customsGarage.close();
    if (missionMgr.activeMission) missionMgr._fail(kind);
    setTimeout(() => {
      if (player.vehicle) player.exitVehicle();
      player.health = 100;
      player.armour = 50;
      player.cash = Math.max(0, player.cash - 500);
      const sp = manifest.playerSpawn.pos;
      player.teleport(sp[0], sp[2], 0);
    }, 2300);
  };

  crashSys.onVehicleExploded = (v) => {
    gamepad.rumble(0.95, 0.85, 380);
    if (v.isPlayer) {
      player.health = 0;
      triggerRespawn('WASTED', 'Your vehicle exploded in South Kensington! (-£500)');
    } else {
      player.cash += 500;
      worldSys.addWantedHeat(1.2);
      dynEvents.addCombo(320, 'VEHICLE OBLITERATED!');
      hud.showBanner('VEHICLE DESTROYED!', `${v.label} obliterated!  +£500`, 'wasted', 2.4);
      smartphone.pushViralPost('@ExhibitionRdLive', `WHOA!! A ${v.label} just exploded in a massive fireball near Imperial College! 💥🔥 #SW7Chaos`, 1900 + Math.floor(Math.random() * 1400));
    }
  };

  vehicleMgr.onStuntComplete = (rampName, dist) => {
    const bonus = Math.round(dist * 25);
    player.cash += bonus;
    dynEvents.addCombo(dist * 12, `STUNT JUMP (${dist}M)`);
    hud.showBanner('STUNT JUMP COMPLETED', `${rampName} • ${dist}m Air  +£${bonus}`, 'stunt', 3.4);
    smartphone.pushViralPost('@ImperialStuntCam', `INSANE ${dist}m flight off ${rampName}!! Students on Queen's Lawn went wild 🚀 #GTASW7`, 1450 + dist * 22);
  };

  vehicleMgr.onTyreBlowout = (v, corner) => {
    gamepad.rumble(0.75, 0.5, 220);
    hud.showBanner('TYRE BLOWN!', `${corner} tyre shredded — sparks flying! Visit South Ken Customs or [G]`, 'wasted', 2.6);
  };

  policeTactics.onSpikeStripHit = () => {
    hud.showBanner('MET POLICE SPIKE STRIP!', 'Tyres shredded on Stinger spikes! Fit Bulletproof Tyres at Customs!', 'wasted', 3.0);
    policeRadio.callCustom('Units advise: Suspect hit our Stinger spike strip — tyres are blown, move in for box!');
    smartphone.pushViralPost('@MetPoliceSW7', 'Suspect vehicle just hit a tactical Stinger spike strip in South Kensington — sparks everywhere! 🚨', 1120);
  };

  vehicleMgr.onSpeedCameraTriggered = (cam, mph) => {
    hud.triggerSpeedFlash();
    worldSys.addWantedHeat(1.0);
    hud.showBanner('SPEED CAMERA FLASHED!', `${mph} MPH in ${cam.limitMph} MPH zone — ${cam.name}`, 'wasted', 2.8);
  };

  vehicleMgr.onCollision = (v, tag, impact, otherVeh) => {
    if (impact > 8) gamepad.rumble(Math.min(1, impact / 24), Math.min(1, impact / 20), 180);
    if (impact > 18) player.applyDamage(Math.round((impact - 15) * 0.7));
    if (otherVeh && otherVeh.type === 'police') worldSys.addWantedHeat(1.4);
    else if (otherVeh && impact > 12) worldSys.addWantedHeat(0.65);
  };

  worldSys.onCollectCrest = (item, count, total) => {
    player.cash += 1000;
    hud.showBanner(`IMPERIAL CREST ${count}/${total}`, `${item.name}  +£1,000`, 'stunt', 3.0);
    saveMgr.saveState(player, worldSys, missionMgr, crashSys);
  };

  worldSys.onWantedChange = (lvl, prev) => {
    const loc = hud.detectLocation(player.pos.x, player.pos.z, player.pos.y);
    if (lvl === 0 && prev > 0) {
      player.cash += prev * 450;
      hud.showBanner('ESCAPED THE MET', `Heat cleared in South Ken!  +£${(prev * 450).toLocaleString()}`, 'stunt', 3.2);
      policeRadio.callCustom('Control to SW7 units: Visual lost on suspect. Stand down pursuit.');
    } else if (lvl > prev) {
      const sub = lvl >= 3
        ? 'NPAS Police Helicopter & Spike Strips deployed over South Kensington!'
        : lvl === 2
          ? 'Met Police Spike Strips & A* Interceptors converging on SW7!'
          : 'Metropolitan Police interceptors converging on SW7!';
      hud.showBanner(`${lvl}-STAR WANTED LEVEL`, sub, 'wasted', 2.8);
      policeRadio.callWanted(lvl, player, loc.street);
      if (lvl === 3) {
        smartphone.pushViralPost('@LondonHeliWatch', '🚁 NPAS Police Helicopter searchlight sweeping over Queen’s Tower & Royal Albert Hall right now!!', 2680);
      }
    }
  };

  worldSys.onViralEvent = (kind) => {
    if (kind === 'fire') smartphone.pushViralPost('@BeitQuadNews', 'Someone is ripping down Exhibition Rd in a LITERAL flaming car while students film on their phones 🔥📱', 1840);
    else if (kind === 'chase') smartphone.pushViralPost('@ICUnionLive', 'Half the Met Police fleet is tearing past Royal Albert Hall right now!! 🚨🏃', 1320);
    else smartphone.pushViralPost('@SouthKenDrift', 'Absolute sideways drift cloud past the Science Museum — tire smoke everywhere! 💨🏎️', 790);
  };

  worldSys.onOfficerDown = () => {
    dynEvents.addCombo(180, 'SCO19 NEUTRALIZED');
    policeRadio.callCustom('Officer down in SW7! Armed suspect engaged — request SCO19 backup immediately!');
  };
  worldSys.onPlayerShot = () => {
    crashSys.impactVignette = Math.min(0.45, crashSys.impactVignette + 0.25);
    if (player.health <= 0) triggerRespawn('WASTED', 'Taken down by SCO19 Armed Met Police (-£500)');
  };
  worldSys.onBusted = () => triggerRespawn('BUSTED', 'Apprehended by Metropolitan Police (-£500 bail)');
  missionMgr.onMissionBanner = (t, s, style) => hud.showBanner(t, s, style, 3.6);
  missionMgr.onRewardCash = (amt) => { player.cash += amt; saveMgr.saveState(player, worldSys, missionMgr, crashSys); };
  missionMgr.onRequestWeapon = (idx) => weapons.selectWeapon(idx);

  const repairOrSpawnFresh = () => {
    if (player.vehicle && !player.vehicle.damage.exploded && player.vehicle.damage.detached.size === 0) {
      crashSys.repairVehicle(player.vehicle);
      vehicleMgr.repairTyresAndFlip(player.vehicle);
      hud.showBanner('IMPERIAL PIT CREW', 'Bodywork, tyres & engine fully restored!', 'stunt', 2.0);
    } else {
      summonVehicle('supercar', '#003e74', 'Fresh Imperial V12 GT');
    }
  };

  const toggleEnterExit = () => {
    if (player.ridingTube) {
      dynEvents.exitTube(player);
      return;
    }
    if (player.vehicle) {
      const wasHeliHigh = player.vehicle.spec.isHeli && player.vehicle.pos.y > 6;
      player.exitVehicle();
      if (wasHeliHigh) hud.showBanner('SKYDIVING!', 'Press [SPACE] to deploy your Imperial Parachute!', 'stunt', 3.0);
    } else {
      if (dynEvents.canBoardTube(player)) {
        dynEvents.boardTube(player);
        return;
      }
      const near = vehicleMgr.findNearestVehicle(player.pos, 7.2);
      if (near) {
        const occupied = near.aiMode === 'traffic' || near.aiMode === 'police';
        if (occupied && !near.spec.isBike && !near.spec.isHeli) {
          // Animated Carjacking: yank NPC driver out onto the street as door swings open!
          const sx = Math.cos(near.rotY) * (near.spec.halfW + 1.1);
          const sz = -Math.sin(near.rotY) * (near.spec.halfW + 1.1);
          worldSys.spawnCarjackedDriver(near.pos.x + sx, near.pos.z + sz, near.rotY, near.type === 'police');
        }
        player.enterVehicle(near, true);
        if (near.spec.isHeli) hud.showBanner('IMPERIAL EC135 CHOPPER', 'SPACE/SHIFT: Climb • CTRL/X: Descend • WASD: Fly • F: Bail & Skydive!', 'stunt', 4.5);
        if (near.type === 'police') worldSys.addWantedHeat(2.0);
        else if (occupied) worldSys.addWantedHeat(1.0);
      }
    }
  };

  hud.bindMenuActions({
    onStartMission: (id) => missionMgr.startMission(id, player),
    onFastTravel: (lm) => {
      player.teleport(lm.pos[0], lm.pos[2], 0, lm.pos[1] > 0.3 ? lm.pos[1] : null);
      hud.showBanner(lm.name.toUpperCase(), lm.desc, 'stunt', 2.6);
    },
    onWeather: (key) => { env.dynamicCycle = false; env.applyPreset(key); },
    onQuality: (q) => {
      env.setQuality(q);
      hud.showBanner('GRAPHICS QUALITY', q.toUpperCase() + ' MODE APPLIED', 'stunt', 1.6);
    },
    onSpawnSupercar: repairOrSpawnFresh,
    onClearWanted: () => worldSys.setWantedLevel(0),
    onTaxiJob: () => missionMgr.startTaxiJob(player),
    onStartDerby: () => missionMgr.startMission(3, player),
  });

  // ---- Input Controls (Keyboard, Mouse Drive-By/Weapons & Photo Mode) ----
  const keys = {};
  let gameStarted = false;
  let visitedWhale = false;
  let visitedAlbertHall = false;

  const handleContextE = () => {
    // 0. Walk-Up In-World Mission Trigger Rings ([I], [R], [D], [H])!
    if (missionMgr.nearbyRing) {
      missionMgr.startMission(missionMgr.nearbyRing.missionId, player);
      return;
    }
    // 1. Impromptu Street Race Duel!
    if (dynEvents.duelChallenger && Math.hypot(dynEvents.duelChallenger.vehicle.pos.x - player.pos.x, dynEvents.duelChallenger.vehicle.pos.z - player.pos.z) < 15) {
      dynEvents.acceptStreetDuel(player);
      return;
    }
    // 2. Queen's Tower 54m Belfry BASE-Jump Lift!
    const qtl = manifest.queensTowerLift;
    if (qtl && !player.vehicle) {
      if (Math.hypot(player.pos.x - qtl.ground[0], player.pos.z - qtl.ground[2]) < 11 && player.pos.y < 8) {
        player.teleport(qtl.roof[0], qtl.roof[2], 0, qtl.roof[1]);
        hud.showBanner("QUEEN'S TOWER 54M BELFRY", 'Step off the ledge & press [SPACE] to BASE-Jump Parachute!', 'stunt', 4.2);
        return;
      }
      if (player.pos.y > 46 && Math.hypot(player.pos.x, player.pos.z + 8) < 12) {
        player.teleport(qtl.ground[0], qtl.ground[2], 0, qtl.ground[1]);
        return;
      }
    }
    // 3. Imperial College Union Bar / Beit Penthouse Safe House (Heal + 100% Kevlar Armour!)
    const ub = manifest.unionBar;
    if (ub && Math.hypot(player.pos.x - ub.pos[0], player.pos.z - ub.pos[2]) < ub.radius + 4) {
      player.health = 100;
      player.armour = 100;
      audio.playCollect();
      if (saveMgr.ownedProperties.has('beit_penthouse') && worldSys.wantedLevel > 0) {
        worldSys.setWantedLevel(0);
        hud.showBanner('BEIT PENTHOUSE SAFE HOUSE', 'Health & Kevlar 100% + Met Police Heat Cleared!', 'stunt', 3.0);
      } else {
        hud.showBanner('IMPERIAL UNION BAR', 'Health & Kevlar Body Armour restored to 100%!', 'stunt', 2.8);
      }
      return;
    }
    // 4. Black Cab Taxi Job
    if (player.vehicle && player.vehicle.type === 'taxi') missionMgr.startTaxiJob(player);
  };

  // ---- Mobile Multi-Touch Controller (iOS / Android / Tablet) ----
  const mobileControls = new MobileControls(canvas, {
    onEnterExit: () => { if (gameStarted) toggleEnterExit(); },
    onContextE: () => { if (gameStarted) handleContextE(); },
    onDetonateC4: () => { if (gameStarted) weapons.detonateAllC4(); },
    onTogglePhone: () => { if (gameStarted && !hud.menuOpen && !customsGarage.isOpen) smartphone.toggle(); },
    onToggleWeapons: () => { if (gameStarted && !hud.menuOpen && !customsGarage.isOpen) weapons.setWheelOpen(!weapons.wheelOpen); },
    onCycleCamera: () => { if (gameStarted) hud.showBanner('CAMERA', player.cycleCamera(), 'stunt', 1.4); },
    onRepair: () => { if (gameStarted) repairOrSpawnFresh(); },
    onCycleWeather: () => { if (gameStarted) hud.showBanner('ATMOSPHERE', env.cyclePreset(), 'stunt', 1.8); },
    onCycleRadio: () => { if (gameStarted) hud.showBanner('LONDON RADIO', audio.cycleRadio(), 'stunt', 1.6); },
    onToggleMenu: () => {
      if (gameStarted && !customsGarage.isOpen && !photoMode.active) {
        hud.setMenuOpen(!hud.menuOpen, player, worldSys, missionMgr);
      }
    },
    onHorn: () => {
      if (!gameStarted || !player.vehicle) return;
      audio.playHorn(player.vehicle.type === 'bus');
      if (dynEvents.duelChallenger && Math.hypot(dynEvents.duelChallenger.vehicle.pos.x - player.pos.x, dynEvents.duelChallenger.vehicle.pos.z - player.pos.z) < 16) {
        dynEvents.acceptStreetDuel(player);
      }
    },
    onSiren: () => {
      if (gameStarted && player.vehicle && player.vehicle.type === 'police') {
        player.vehicle.sirenOn = !player.vehicle.sirenOn;
      }
    },
    onToggleCrouch: () => {
      if (gameStarted && !player.vehicle && !player.ridingTube) player.crouching = !player.crouching;
    },
    onFireStart: () => {
      if (!gameStarted || hud.menuOpen || customsGarage.isOpen || photoMode.active || weapons.wheelOpen) return;
      if (weapons.getActive().id === 'unarmed') {
        if (!player.vehicle) weapons.fire(player);
      } else {
        weapons.firing = true;
        weapons.fire(player);
      }
    },
    onFireEnd: () => { weapons.firing = false; },
    onTouchUnlockAudio: () => { if (gameStarted) audio.unlock(); },
    isPhotoMode: () => photoMode.active,
  });
  hud.bindSettings(player, mobileControls);

  let mDownX = 0, mDownY = 0;
  window.addEventListener('mousedown', (e) => {
    if (!gameStarted || hud.menuOpen || customsGarage.isOpen || photoMode.active || weapons.wheelOpen) return;
    mDownX = e.clientX; mDownY = e.clientY;
    if (e.button === 0 && e.target.id === 'game-canvas' && weapons.getActive().id !== 'unarmed') {
      weapons.firing = true;
      weapons.fire(player);
    }
  });
  window.addEventListener('mouseup', (e) => {
    weapons.firing = false;
    // Quick left-click when Unarmed on foot throws a crisp melee punch (without interfering with mouse drag!)
    if (gameStarted && !hud.menuOpen && !customsGarage.isOpen && !photoMode.active && !weapons.wheelOpen &&
        e.button === 0 && e.target.id === 'game-canvas' && !player.vehicle && weapons.getActive().id === 'unarmed' &&
        Math.hypot(e.clientX - mDownX, e.clientY - mDownY) < 6) {
      weapons.fire(player);
    }
  });
  window.addEventListener('wheel', (e) => {
    if (!gameStarted || hud.menuOpen || customsGarage.isOpen || photoMode.active || smartphone.isOpen) return;
    weapons.cycleWeapon(e.deltaY > 0 ? 1 : -1);
  });

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (!gameStarted) return;

    if (e.code === 'KeyK') {
      if (!hud.menuOpen && !customsGarage.isOpen) photoMode.toggle();
      return;
    }
    if (photoMode.active) {
      if (e.code === 'Escape') photoMode.setActive(false);
      return;
    }

    if (e.code === 'Escape' && customsGarage.isOpen) { e.preventDefault(); customsGarage.close(); return; }
    if (customsGarage.isOpen) return;

    if (e.code === 'KeyM' || e.code === 'Tab' || (e.code === 'Escape' && hud.menuOpen)) {
      e.preventDefault();
      hud.setMenuOpen(!hud.menuOpen, player, worldSys, missionMgr);
      return;
    }
    if (hud.menuOpen) return;

    if (e.code === 'KeyZ') { weapons.setWheelOpen(true); return; }
    if (e.code === 'Digit1') weapons.selectWeapon(0);
    if (e.code === 'Digit2') weapons.selectWeapon(1);
    if (e.code === 'Digit3') weapons.selectWeapon(2);
    if (e.code === 'Digit4') weapons.selectWeapon(3);
    if (e.code === 'KeyB') weapons.detonateAllC4();

    if (e.code === 'KeyP') { smartphone.toggle(); return; }
    if (e.code === 'Escape' && smartphone.isOpen) { smartphone.setOpen(false); return; }

    if (e.code === 'KeyF') toggleEnterExit();
    if (e.code === 'KeyE') handleContextE();
    if (e.code === 'KeyG') repairOrSpawnFresh();
    if (e.code === 'KeyV') hud.showBanner('CAMERA', player.cycleCamera(), 'stunt', 1.4);
    if (e.code === 'KeyT') hud.showBanner('ATMOSPHERE', env.cyclePreset(), 'stunt', 1.8);
    if (e.code === 'KeyC' && !(player.vehicle && player.vehicle.spec.isHeli)) {
      if (!player.vehicle && !player.ridingTube) {
        player.crouching = !player.crouching;
      } else {
        const on = env.toggleDynamicCycle();
        hud.showBanner('LIVE DAY-NIGHT CYCLE', on ? 'Real-time 24h London sky ENABLED' : 'Locked to current preset', 'stunt', 1.8);
      }
    }
    if (e.code === 'KeyR') hud.showBanner('LONDON RADIO', audio.cycleRadio(), 'stunt', 1.6);
    if (e.code === 'KeyN') {
      const m = audio.toggleMute();
      policeRadio.voiceEnabled = !m;
      hud.showBanner('AUDIO', m ? 'MUTED [N]' : 'UNMUTED [N]', 'stunt', 1.4);
    }
    if (e.code === 'KeyL') vehicleMgr.headlightsOn = !vehicleMgr.headlightsOn;
    if (e.code === 'KeyH' && player.vehicle) {
      audio.playHorn(player.vehicle.type === 'bus');
      if (dynEvents.duelChallenger && Math.hypot(dynEvents.duelChallenger.vehicle.pos.x - player.pos.x, dynEvents.duelChallenger.vehicle.pos.z - player.pos.z) < 16) {
        dynEvents.acceptStreetDuel(player);
      }
    }
    if (e.code === 'KeyQ' && player.vehicle && player.vehicle.type === 'police') player.vehicle.sirenOn = !player.vehicle.sirenOn;
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
    if (e.code === 'KeyZ') weapons.setWheelOpen(false);
  });
  const handleResize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    env.resize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', handleResize);
  window.addEventListener('orientationchange', () => setTimeout(handleResize, 160));

  setProgress(100, 'Imperial College London (SW7) — All GTA VI Expansion Systems Armed!');
  btnPlay.classList.remove('hidden');

  window.__IMPERIAL_GAME__ = {
    player, vehicleMgr, crashSys, policeTactics, worldSys, missionMgr, customsGarage,
    smartphone, weapons, saveMgr, dynEvents, policeRadio, photoMode, gamepad, mobileControls, env, hud,
  };

  function startExperience() {
    if (gameStarted) return;
    gameStarted = true;
    audio.init();
    audio.unlock();
    loadingScreen.style.opacity = '0';
    setTimeout(() => loadingScreen.classList.add('hidden'), 520);
    hud.showHUD();
    const isTouch = mobileControls.isActive();
    const msg = isTouch
      ? 'Left thumb to move/steer, drag screen to look, tap top icons for Phone, Weapons & Map!'
      : loadedSave
        ? `Welcome back (£${player.cash.toLocaleString()} loaded)! Ride the Superbike, fly the Hyde Park Chopper, or hold [Z] for C4/EMP!`
        : 'Ride the Superbike, fly the Hyde Park Helicopter, enter Royal Albert Hall, or hold [Z] for C4 & EMP!';
    hud.showBanner('GRAND THEFT IMPERIAL', msg, 'mission', 5.2);
  }
  btnPlay.addEventListener('click', startExperience);

  // ---- Master 60 FPS Loop ----
  let lastTime = performance.now();
  let simTime = 0;

  function animate(now) {
    requestAnimationFrame(animate);
    const rawDt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (!gameStarted) {
      simTime += rawDt;
      const ang = simTime * 0.05;
      camera.position.set(Math.sin(ang) * 145, 72, 10 + Math.cos(ang) * 165);
      camera.lookAt(0, 26, -10);
      env.update(rawDt, simTime, new THREE.Vector3(0, 0, 0));
      env.render();
      return;
    }

    // Sync Mobile Multi-Touch Overlay visibility & contextual buttons (auto-hides during modals!)
    const modalOpen = photoMode.active || hud.menuOpen || customsGarage.isOpen || smartphone.isOpen || weapons.wheelOpen;
    mobileControls.syncUI({ player, weapons, missionMgr, dynEvents, vehicleMgr, manifest, modalOpen });

    // Freeze-Frame Photo Mode [K]!
    if (photoMode.active) {
      photoMode.update(rawDt, keys);
      env.render();
      return;
    }

    if (hud.menuOpen) { env.render(); return; }

    // South Ken Customs Showroom Camera & Mod UI Mode!
    if (customsGarage.update(rawDt, simTime, player, camera)) {
      simTime += rawDt;
      env.update(rawDt, simTime, customsGarage.pos);
      smartphone.update(rawDt, env.getClockLabel());
      env.render();
      return;
    }

    // Apply Smooth Mobile Touch-Drag Camera Look (clamped & damped!)
    const mobLook = mobileControls.consumeLook();
    if (Math.abs(mobLook.dx) > 0.01 || Math.abs(mobLook.dy) > 0.01) {
      const sens = player.settings ? player.settings.mouseSens : 1.0;
      player.targetCamYawOffset -= mobLook.dx * 0.0046 * sens;
      player.targetCamPitch = THREE.MathUtils.clamp(player.targetCamPitch + mobLook.dy * 0.0036 * sens, 0.06, 0.88);
      player.lastMouseTime = performance.now();
    }
    const mob = mobileControls.getInput();

    // Poll PlayStation / Xbox Controller (Web Gamepad API)!
    const gp = gamepad.poll();
    if (gp) {
      if (Math.abs(gp.lookX) > 0.01 || Math.abs(gp.lookY) > 0.01) {
        player.targetCamYawOffset -= gp.lookX * rawDt * 2.2;
        player.targetCamPitch = THREE.MathUtils.clamp(player.targetCamPitch + gp.lookY * rawDt * 1.5, 0.06, 0.88);
        player.lastMouseTime = performance.now();
      }
      if (gp.justEnterExit) toggleEnterExit();
      if (gp.justDetonate) weapons.detonateAllC4();
      if (gp.justNextWeapon) weapons.cycleWeapon(1);
      if (gp.justCamera) hud.showBanner('CAMERA', player.cycleCamera(), 'stunt', 1.4);
      if (gp.justRadio) hud.showBanner('LONDON RADIO', audio.cycleRadio(), 'stunt', 1.6);
      if (gp.justWeather) hud.showBanner('ATMOSPHERE', env.cyclePreset(), 'stunt', 1.8);
      if (gp.fire) weapons.fire(player);
    }

    // Cinematic GTA slow-motion during Weapon Wheel, Stunt Jumps, OR High-Speed Crashes!
    const inStunt = !!(player.vehicle && player.vehicle.inStunt && !player.vehicle.grounded);
    const inCrashSlowMo = crashSys.impactSlowMoTimer > 0;
    const dt = weapons.wheelOpen ? rawDt * 0.18 : inCrashSlowMo ? rawDt * 0.36 : inStunt ? rawDt * 0.48 : rawDt;
    simTime += dt;

    let throttle = 0, driftAmount = 0, promptText = '';
    if (player.vehicle) {
      const v = player.vehicle;
      const kbThrottle = (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) - (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0);
      const kbSteer = (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0) - (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0);
      throttle = gp && Math.abs(gp.throttle) > 0.08 ? gp.throttle : mob.throttle !== 0 ? mob.throttle : kbThrottle;
      const steer = gp && Math.abs(gp.steer) > 0.05 ? gp.steer : Math.abs(mob.steer) > 0.02 ? mob.steer : kbSteer;
      const handbrake = !!keys['Space'] || (gp && gp.handbrake) || mob.handbrake;
      const nitro = !!(keys['ShiftLeft'] || keys['ShiftRight']) || (gp && gp.nitro) || mob.nitro;
      const climb = (keys['Space'] || keys['ShiftLeft'] || (gp && gp.climbUp) || mob.climb > 0 ? 1 : 0)
        - (keys['ControlLeft'] || keys['KeyX'] || keys['KeyC'] || (gp && gp.climbDown) || mob.climb < 0 ? 1 : 0);

      vehicleMgr.stepVehiclePhysics(v, dt, { throttle, steer, handbrake, nitro, climb }, simTime);
      driftAmount = v.driftAmount;

      if (missionMgr.nearbyRing && !promptText) {
        promptText = `★ Press [E] to start MISSION: ${missionMgr.nearbyRing.label.toUpperCase()}`;
      } else if (v.spec.isHeli) {
        promptText = `🚁 ALT ${Math.round(v.pos.y)}m • [SPACE/SHIFT] Climb • [CTRL/X] Descend • [F] Skydive Bailout`;
      } else if (v.damage && v.damage.onFire && !v.damage.exploded) {
        promptText = '🔥 ENGINE ON FIRE! Press [F] to BAIL OUT before it explodes!';
      } else if (v.upsideDown) {
        promptText = '🔄 VEHICLE FLIPPED! Hold [A] or [D] to roll upright!';
      } else if (v.type === 'taxi' && !missionMgr.taxiJob && !missionMgr.activeMission) {
        promptText = 'Press [E] to start London Black Cab Fare • [F] Exit • [P] Phone';
      } else if (v.type === 'police') {
        promptText = `Press [Q] Met Police Siren (${v.sirenOn ? 'ON' : 'OFF'}) • [F] Exit • [Z] Weapons`;
      }
    } else if (!player.ridingTube) {
      const footKeys = gp ? {
        ...keys,
        KeyW: keys['KeyW'] || gp.moveY > 0.25,
        KeyS: keys['KeyS'] || gp.moveY < -0.25,
        KeyA: keys['KeyA'] || gp.steer > 0.25,
        KeyD: keys['KeyD'] || gp.steer < -0.25,
        Space: keys['Space'] || gp.handbrake,
        ShiftLeft: keys['ShiftLeft'] || gp.nitro,
      } : keys;
      player.updateOnFoot(dt, footKeys, mob);
      if (player.freefalling && !player.parachuting) {
        promptText = '🪂 FREEFALLING — PRESS [SPACE] TO DEPLOY PARACHUTE!';
      } else if (player.parachuting) {
        promptText = '🪂 PARACHUTE DEPLOYED — STEER WITH [WASD] TO LAND!';
      } else {
        const qtl = manifest.queensTowerLift;
        const ub = manifest.unionBar;
        if (missionMgr.nearbyRing) {
          promptText = `★ Press [E] to start MISSION: ${missionMgr.nearbyRing.label.toUpperCase()}`;
        } else if (qtl && Math.hypot(player.pos.x - qtl.ground[0], player.pos.z - qtl.ground[2]) < 11 && player.pos.y < 8) {
          promptText = "🏛 Press [E] to take Lift up to Queen's Tower 54m Belfry (BASE Jump!)";
        } else if (qtl && player.pos.y > 46 && Math.hypot(player.pos.x, player.pos.z + 8) < 12) {
          promptText = "🪂 Jump off Queen's Tower & press [SPACE] to Parachute • [E] Return Lift";
        } else if (ub && Math.hypot(player.pos.x - ub.pos[0], player.pos.z - ub.pos[2]) < ub.radius + 4) {
          promptText = '🍺 Press [E] at Imperial Union Bar / Safe House (100% Health & Kevlar Armour!)';
        } else {
          const near = vehicleMgr.findNearestVehicle(player.pos, 7.2);
          if (near) promptText = `Press [F] to ${near.spec.isHeli ? 'fly' : near.spec.isBike ? 'ride' : near.aiMode === 'parked' ? 'enter' : 'hijack'} ${near.label}`;
        }
      }
    }

    // Discovery bonuses for enterable Hintze Hall (Blue Whale) & Royal Albert Hall Concert Arena!
    if (!visitedWhale && Math.abs(player.pos.x - 12) < 18 && player.pos.z > 180 && player.pos.z < 240) {
      visitedWhale = true;
      player.cash += 750;
      audio.playCollect();
      hud.showBanner('HINTZE HALL DISCOVERED', 'Beneath Hope the 25m Blue Whale — Police Heli LOS Blocked!  +£750', 'stunt', 4.2);
      smartphone.pushViralPost('@NHM_London', 'Wait... did someone just pull into Hintze Hall right under the Blue Whale skeleton?! 🐋😱 #SW7', 2140);
    }
    if (!visitedAlbertHall && Math.hypot(player.pos.x + 32, player.pos.z + 298) < 28) {
      visitedAlbertHall = true;
      player.cash += 1000;
      audio.playCollect();
      hud.showBanner('ROYAL ALBERT HALL ARENA', 'Inside the circular concert floor under the glowing glass dome!  +£1,000', 'stunt', 4.2);
      smartphone.pushViralPost('@RoyalAlbertHall', 'Someone literally just drove onto the Royal Albert Hall concert arena floor mid-rehearsal!! 🎻🏎️', 3180);
    }

    if (smartphone.gpsWaypoint && Math.hypot(player.pos.x - smartphone.gpsWaypoint.x, player.pos.z - smartphone.gpsWaypoint.z) < 18) {
      hud.showBanner('ARRIVED AT DESTINATION', smartphone.gpsWaypoint.name, 'stunt', 2.4);
      smartphone.gpsWaypoint = null;
    }

    const wsOut = worldSys.update(dt, simTime, player, env.trafficLightGroups, env.rainAmount);
    const dynOut = dynEvents.update(dt, simTime, player, !!missionMgr.activeMission);
    if (dynOut.prompt && !promptText) promptText = dynOut.prompt;
    weapons.update(dt, simTime, player);
    player.setHeldState(weapons.getActive().id, smartphone.isOpen);
    saveMgr.update(rawDt, simTime, player, worldSys, missionMgr, crashSys);
    policeRadio.update(rawDt);

    missionMgr.update(dt, simTime, player);
    vehicleMgr.resolveVehicleToVehicleCollisions();
    vehicleMgr.updateDriftFX(dt);
    vehicleMgr.updateSharedPoliceLight(player.pos, simTime);
    crashSys.update(dt, rawDt, simTime, vehicleMgr.vehicles, player.pos);
    vehicleMgr.updatePlayerHeadlightsAndCockpit(player.vehicle, env.isDark(), player.camMode === 2);

    player.updateCamera(rawDt, simTime, inStunt, crashSys.cameraTrauma);
    env.update(rawDt, simTime, player.pos);
    smartphone.update(rawDt, env.getClockLabel());

    // V12 exhaust backfire + Stage 2 Turbo flutter on lift-off!
    if (player.vehicle && !player.vehicle.spec.isHeli && (player.vehicle.type === 'supercar' || player.vehicle.type === 'coupe' || player.vehicle.type === 'motorbike' || player.vehicle.upgrades.turbo)) {
      const prevT = player.vehicle.prevThrottle || 0;
      if (prevT > 0.5 && throttle <= 0 && Math.abs(player.vehicle.speed) > 22) {
        if (player.vehicle.upgrades.turbo) audio.playTurboFlutter();
        audio.playBackfire();
      }
      player.vehicle.prevThrottle = throttle;
    }

    // Spatial acoustic echo reverb zones (Hintze Hall, Royal Albert Hall Arena, South Ken Customs, Tube Platform!)
    let reverbAmount = 0.0;
    for (const rz of manifest.reverbZones || []) {
      if (player.pos.x >= rz.minX && player.pos.x <= rz.maxX && player.pos.z >= rz.minZ && player.pos.z <= rz.maxZ) {
        reverbAmount = rz.wet || 0.5;
        break;
      }
    }
    const tubeProx = THREE.MathUtils.clamp((player.pos.z - 315) / 75, 0, 1);

    const mph = player.vehicle ? Math.abs(player.vehicle.speed) * 2.237 : 0;
    const speedBlur = THREE.MathUtils.clamp((mph - 82) / 65, 0, 1);
    env.setPostFX({
      chromatic: crashSys.chromaticPulse,
      speedBlur,
      impactFlash: crashSys.impactVignette,
      time: simTime,
    });

    const isPlayerHeli = !!(player.vehicle && player.vehicle.spec.isHeli);
    const speedRatio = player.vehicle ? Math.min(1.2, Math.abs(player.vehicle.speed) / player.vehicle.spec.maxSpeed) : 0;
    audio.update(rawDt, {
      inVehicle: !!player.vehicle && !isPlayerHeli && player.vehicle.type !== 'santander_bike' && !(player.vehicle.damage && player.vehicle.damage.exploded),
      speedRatio,
      throttle,
      vehicleType: player.vehicle ? player.vehicle.type : null,
      driftAmount,
      sirenIntensity: wsOut.sirenIntensity,
      sirenDoppler: wsOut.sirenDoppler,
      heliIntensity: Math.max(wsOut.heliIntensity, isPlayerHeli ? Math.min(1, (player.vehicle.rotorSpeed || 0) / 24) : 0),
      reverbAmount,
      tubeProx,
      rainAmount: env.rainAmount,
      time: simTime,
      damaged: !!(player.vehicle && player.vehicle.health < 45),
    });

    hud.update(rawDt, simTime, {
      player, vehicleMgr, worldSys, missionMgr, crashSys, env, audio, promptText,
      policeTactics, customsPos: customsGarage.pos, gpsWaypoint: smartphone.gpsWaypoint, dynEvents,
    });
    env.render();
  }

  requestAnimationFrame(animate);
}

boot().catch((err) => {
  console.error(err);
  loadingStatus.textContent = `Error loading Imperial world: ${err.message}`;
});
