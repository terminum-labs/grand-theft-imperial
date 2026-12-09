/**
 * "THE ALBERTOPOLIS CHRONICLES" — 6 Imperial College South Kensington GTA Missions
 * (including an Exhibition Road Demolition Derby crash showcase!) + Endless Black Cab Fares!
 */

import * as THREE from 'three';

export const CAMPAIGN_MISSIONS = [
  {
    id: 1,
    title: '9 AM LECTURE DASH',
    subtitle: "Sprint from Queen's Tower past Royal Albert Hall, Queen's Gate & Museums before registration closes!",
    reward: 2800,
    timeLimit: 72,
    type: 'checkpoints',
    checkpoints: [
      { x: 165, z: 58,   label: 'Blast out onto Exhibition Road' },
      { x: 165, z: -135, label: 'Pass Royal School of Mines onto Prince Consort Rd' },
      { x: -32, z: -135, label: 'Sweep past Royal Albert Hall Steps & Beit Quad' },
      { x: -185, z: -380, label: "Sprint north to Kensington Gore & Hyde Park" },
      { x: -185, z: 140, label: "Dive south down Queen's Gate past Huxley & Blackett" },
      { x: 12, z: 305,   label: 'Finish at Natural History Museum Main Gate!' },
    ],
  },
  {
    id: 2,
    title: 'EXHIBITION ROAD GRAND PRIX',
    subtitle: 'Beat 3 rival Kensington supercars across 2 full laps of the Albertopolis Street Circuit!',
    reward: 5500,
    timeLimit: 135,
    type: 'race',
    laps: 2,
    checkpoints: [
      { x: 165, z: -135, label: 'Exhibition Road North Straight' },
      { x: 165, z: -380, label: 'Hyde Park Corner (Kensington Gore)' },
      { x: -185, z: -380, label: 'Royal Albert Hall Sweep' },
      { x: -185, z: 305,  label: "Queen's Gate Flat-Out Blast" },
      { x: 165, z: 305,   label: 'Natural History / V&A Hairpin' },
    ],
  },
  {
    id: 3,
    title: 'EXHIBITION ROAD DEMOLITION DERBY',
    subtitle: 'CRASH SHOWCASE: Ram & smash 4 rival syndicate cars on Exhibition Road until they burn and EXPLODE!',
    reward: 7500,
    timeLimit: 130,
    type: 'demolition',
    targets: [
      { type: 'coupe', x: 165, z: 10,   color: '#dc2626' },
      { type: 'suv',   x: 165, z: -90,  color: '#f59e0b' },
      { type: 'van',   x: 165, z: 140,  color: '#7c3aed' },
      { type: 'taxi',  x: 165, z: -210, color: '#0ea5e9' },
    ],
  },
  {
    id: 4,
    title: 'THE ALBERT HALL VAULT HEIST',
    subtitle: 'Grab the encrypted prototype at the Royal Albert Hall, shake a 3-Star Met chase, and hide inside Beit Quad!',
    reward: 6500,
    timeLimit: 135,
    type: 'heist',
    pickup:  { x: -32, z: -372, label: 'Collect the Prototype outside Royal Albert Hall North Portico' },
    dropoff: { x: -102, z: -188, label: 'Stash it inside Beit Quad Courtyard (Imperial Union)!' },
    wantedOnPickup: 3,
  },
  {
    id: 5,
    title: 'ROUTE 70 DOUBLE-DECKER RAMPAGE',
    subtitle: 'Drive a Red Double-Decker Bus through 8 syndicate roadblock crates across South Ken under 4-Star pursuit!',
    reward: 8500,
    timeLimit: 120,
    type: 'smash',
    wantedStart: 3,
    crates: [
      { x: 165, z: 95 },  { x: 165, z: -25 }, { x: 165, z: -185 }, { x: 45, z: -135 },
      { x: -85, z: -135 }, { x: -185, z: -20 }, { x: -185, z: 185 }, { x: 30, z: 305 },
    ],
  },
  {
    id: 6,
    title: 'SOUTH KENSINGTON 5-STAR LOCKDOWN',
    subtitle: 'All Met Police units converge on Imperial College! Survive 55s and lose the heat to rule SW7!',
    reward: 15000,
    timeLimit: 180,
    type: 'survive_escape',
    surviveSeconds: 55,
  },
  {
    id: 7,
    title: 'THE SW7 VAULT HEIST (FINALE)',
    subtitle: 'Infiltrate Hintze Hall under the Blue Whale, blow the vault with C4 [3]+[B], fight SCO19 & airlift out!',
    reward: 25000,
    timeLimit: 240,
    type: 'vault_heist',
    vaultPos: { x: 12, z: 205 },
    extractPos: { x: -78, z: -418 },
  },
];

export const WORLD_MISSION_RINGS = [
  { missionId: 1, letter: 'I', color: '#38bdf8', x: 0,   z: 42,   label: '9 AM Lecture Dash' },
  { missionId: 2, letter: 'R', color: '#fbbf24', x: 158, z: 58,   label: 'Exhibition Road Grand Prix' },
  { missionId: 3, letter: 'D', color: '#f87171', x: 158, z: 125,  label: 'Demolition Derby' },
  { missionId: 7, letter: 'H', color: '#4ade80', x: -32, z: -362, label: 'THE SW7 VAULT HEIST (£25k)' },
];

export class MissionManager {
  constructor(scene, manifest, vehicleMgr, worldSys, audio) {
    this.scene = scene;
    this.manifest = manifest;
    this.vm = vehicleMgr;
    this.ws = worldSys;
    this.audio = audio;

    this.activeMission = null;
    this.completedIds = new Set();
    this.taxiJob = null;
    this.rivalRacers = [];
    this.demoTargets = [];
    this.crates = [];
    this.missionRings = [];
    this.vaultDoorMesh = null;
    this.vaultCoreMesh = null;
    this.nearbyRing = null;

    this._buildBeacon();
    this._buildWorldMissionRings();
    this.onMissionBanner = null;
    this.onRewardCash = null;
    this.onRequestWeapon = null;
  }

  _makeLetterSprite(letter, hexColor) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.beginPath();
    ctx.arc(64, 64, 52, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(10, 15, 28, 0.88)';
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = hexColor;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 66px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, 64, 68);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.scale.set(2.3, 2.3, 1);
    return sp;
  }

  _buildWorldMissionRings() {
    const roadY = this.manifest.roadY ?? 0.185;
    for (const r of WORLD_MISSION_RINGS) {
      const grp = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.4, 0.14, 8, 28).rotateX(Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: r.color })
      );
      ring.position.y = 0.15;
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(2.1, 2.3, 5.5, 16, 1, true),
        new THREE.MeshBasicMaterial({ color: r.color, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false })
      );
      beam.position.y = 2.75;
      const sprite = this._makeLetterSprite(r.letter, r.color);
      sprite.position.y = 3.2;
      grp.add(ring, beam, sprite);
      grp.position.set(r.x, roadY, r.z);
      this.scene.add(grp);
      this.missionRings.push({ ...r, group: grp, sprite });
    }
  }

  _buildBeacon() {
    this.beaconGroup = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.8, 42, 18, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.position.y = 21;
    this.beaconRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.4, 0.28, 10, 28).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xfde047 })
    );
    this.beaconRing.position.y = 0.6;
    this.beaconGroup.add(beam, this.beaconRing);
    this.beaconGroup.visible = false;
    this.scene.add(this.beaconGroup);
  }

  _clearEntities() {
    for (const c of this.crates) this.scene.remove(c.mesh);
    this.crates = [];
    for (const r of this.rivalRacers) {
      r.aiMode = 'traffic';
      const n = this.ws._nearestNode(r.pos.x, r.pos.z);
      r.aiData = { fromId: n.id, toId: n.neighbors[0] ?? n.id, cruiseSpeed: 15 };
    }
    this.rivalRacers = [];
    this.demoTargets = [];
    if (this.vaultDoorMesh) { this.scene.remove(this.vaultDoorMesh); this.vaultDoorMesh = null; }
    if (this.vaultCoreMesh) { this.scene.remove(this.vaultCoreMesh); this.vaultCoreMesh = null; }
    this.beaconGroup.visible = false;
  }

  startMission(id, player) {
    const def = CAMPAIGN_MISSIONS.find((m) => m.id === id);
    if (!def) return;
    this._clearEntities();
    this.taxiJob = null;

    const state = {
      def, timer: def.timeLimit, stepIdx: 0, lap: 1, stage: 'main',
      surviveElapsed: 0, smashedCount: 0, targetPos: null, objectiveText: def.subtitle,
    };

    if (def.type === 'checkpoints') {
      const cp = def.checkpoints[0];
      state.targetPos = { x: cp.x, z: cp.z };
      state.objectiveText = cp.label;
    } else if (def.type === 'race') {
      if (!player.vehicle || player.vehicle.spec.isHeli || player.vehicle.type === 'santander_bike') {
        if (player.vehicle) player.exitVehicle();
        const gt = this.vm.spawnVehicle('supercar', 162, 110, 0, { color: '#003e74' });
        player.enterVehicle(gt);
      } else {
        player.teleport(162, 110, 0);
      }
      const cols = ['#d97706', '#dc2626', '#10b981'];
      for (let i = 0; i < 3; i++) {
        const rv = this.vm.spawnVehicle(i === 0 ? 'supercar' : 'coupe', 168 - (i % 2) * 6, 98 - i * 8, 0, {
          color: cols[i], aiMode: 'racer', aiData: { cpIdx: 0, lap: 1, speedMult: 0.78 + i * 0.06 },
        });
        if (rv) this.rivalRacers.push(rv);
      }
      state.targetPos = { x: def.checkpoints[0].x, z: def.checkpoints[0].z };
      state.objectiveText = `Lap 1/${def.laps}: ${def.checkpoints[0].label}`;
    } else if (def.type === 'demolition') {
      // Put player in a tough Kensington Range SUV / Imperial V12 GT right on Exhibition Road!
      if (!player.vehicle || player.vehicle.spec.isHeli || player.vehicle.spec.isBike) {
        if (player.vehicle) player.exitVehicle();
        const suv = this.vm.spawnVehicle('suv', 165, 75, 0, { color: '#003e74', label: 'Imperial Rammer SUV' });
        player.enterVehicle(suv);
      } else {
        player.teleport(165, 75, 0);
      }
      for (const t of def.targets) {
        const tv = this.vm.spawnVehicle(t.type, t.x, t.z, 0, { color: t.color, aiMode: 'parked' });
        if (tv) {
          tv.health = 58; // Tuned so 2-3 satisfying high-speed smashes ignite & blow them up!
          this.demoTargets.push(tv);
        }
      }
      state.targetPos = { x: def.targets[0].x, z: def.targets[0].z };
      state.objectiveText = `Wreck & explode rival vehicles (0/${this.demoTargets.length})!`;
    } else if (def.type === 'heist') {
      state.stage = 'pickup';
      state.targetPos = { x: def.pickup.x, z: def.pickup.z };
      state.objectiveText = def.pickup.label;
    } else if (def.type === 'smash') {
      if (!player.vehicle || player.vehicle.type !== 'bus') {
        const bus = this.vm.spawnVehicle('bus', 165, 165, 0, { color: '#c81018' });
        if (player.vehicle) player.exitVehicle();
        player.enterVehicle(bus);
      }
      const cGeo = new THREE.BoxGeometry(2.6, 2.2, 2.6);
      const cMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.5 });
      for (const pos of def.crates) {
        const m = new THREE.Mesh(cGeo, cMat);
        m.position.set(pos.x, 1.3, pos.z); m.castShadow = true;
        this.scene.add(m);
        this.crates.push({ x: pos.x, z: pos.z, mesh: m, smashed: false });
      }
      this.ws.setWantedLevel(def.wantedStart || 3);
      state.targetPos = { x: def.crates[0].x, z: def.crates[0].z };
      state.objectiveText = `Smash syndicate roadblocks (0/${def.crates.length})!`;
    } else if (def.type === 'survive_escape') {
      this.ws.setWantedLevel(5);
      state.stage = 'survive';
      state.objectiveText = `Survive 5-Star Lockdown (${def.surviveSeconds}s)!`;
    } else if (def.type === 'vault_heist') {
      state.stage = 'infiltrate';
      state.targetPos = { x: def.vaultPos.x, z: def.vaultPos.z };
      state.objectiveText = 'Drive or run into NHM Hintze Hall (under the Blue Whale) to the Armoured Vault!';
      // Build 3D Titanium Armoured Vault Door + Glowing Fusion Core Case inside Hintze Hall!
      const roadY = this.manifest.roadY ?? 0.185;
      const vGrp = new THREE.Group();
      const door = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 3.6, 0.55),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.9, roughness: 0.25 })
      );
      door.position.y = 1.8;
      const wheel = new THREE.Mesh(
        new THREE.TorusGeometry(0.65, 0.10, 8, 18),
        new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.9, roughness: 0.2, emissive: 0xd97706, emissiveIntensity: 0.5 })
      );
      wheel.position.set(0, 1.8, 0.36);
      vGrp.add(door, wheel);
      vGrp.position.set(def.vaultPos.x, roadY, def.vaultPos.z + 3.2);
      this.scene.add(vGrp);
      this.vaultDoorMesh = vGrp;

      const core = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.65, 1),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 2.2, metalness: 0.85, roughness: 0.12 })
      );
      core.position.set(def.vaultPos.x, roadY + 1.25, def.vaultPos.z - 1.5);
      core.visible = false;
      this.scene.add(core);
      this.vaultCoreMesh = core;
    }

    this.activeMission = state;
    this._syncBeacon();
    if (this.onMissionBanner) this.onMissionBanner(def.title, def.subtitle, 'mission');
  }

  /** Called by WeaponSystem when player detonates Sticky C4 near the Hintze Hall Vault Door! */
  handleC4Blast(pos) {
    if (!this.activeMission || this.activeMission.def.type !== 'vault_heist') return;
    if (this.activeMission.stage !== 'infiltrate' && this.activeMission.stage !== 'breach') return;
    const vp = this.activeMission.def.vaultPos;
    if (Math.hypot(pos.x - vp.x, pos.z - (vp.z + 3.2)) < 16.0) {
      this._breachVault();
    }
  }

  _breachVault() {
    if (!this.activeMission || this.activeMission.def.type !== 'vault_heist') return;
    const m = this.activeMission;
    const vp = m.def.vaultPos;
    if (this.vaultDoorMesh) { this.scene.remove(this.vaultDoorMesh); this.vaultDoorMesh = null; }
    if (this.vaultCoreMesh) this.vaultCoreMesh.visible = true;
    m.stage = 'grab';
    m.targetPos = { x: vp.x, z: vp.z - 1.5 };
    m.objectiveText = 'VAULT BREACHED! Fight off SCO19 Armed Police & grab the Imperial Fusion Core!';
    this._syncBeacon();
    this.ws.setWantedLevel(4);
    // Deploy 4 dismounted SCO19 Armed Officers storming Hintze Hall!
    for (const [ox, oz] of [[vp.x - 5, vp.z + 24], [vp.x + 5, vp.z + 24], [vp.x - 8, vp.z + 32], [vp.x + 8, vp.z + 32]]) {
      this.ws.spawnArmedOfficer(ox, oz, true);
    }
    if (this.onMissionBanner) this.onMissionBanner('VAULT BREACHED!!', 'SCO19 Armed Police storming Hintze Hall — grab the Fusion Core!', 'stunt');
  }

  startTaxiJob(player) {
    if (!player.vehicle || player.vehicle.type !== 'taxi') {
      const cab = this.vm.spawnVehicle('taxi', player.pos.x + 4, player.pos.z, player.rotY, { color: '#111216' });
      if (player.vehicle) player.exitVehicle();
      player.enterVehicle(cab);
    }
    this._clearEntities();
    this.activeMission = null;
    const lms = this.manifest.landmarks || [];
    const far = lms.filter((l) => Math.hypot(l.pos[0] - player.pos.x, l.pos[2] - player.pos.z) > 130);
    const dest = far.length > 0 ? far[Math.floor(Math.random() * far.length)] : lms[0];
    const dist = Math.hypot(dest.pos[0] - player.pos.x, dest.pos[2] - player.pos.z);

    this.taxiJob = {
      destName: dest.name,
      targetPos: { x: dest.pos[0], z: dest.pos[2] },
      timer: Math.max(32, Math.round(dist / 7.5)),
      fare: Math.round(350 + dist * 1.4),
    };
    this._syncBeacon();
    if (this.onMissionBanner) this.onMissionBanner('BLACK CAB FARE', `Take passenger to ${dest.name}`, 'stunt');
  }

  _syncBeacon() {
    const t = this.getActiveTarget();
    if (t) {
      this.beaconGroup.visible = true;
      this.beaconGroup.position.set(t.x, 0.22, t.z);
    } else {
      this.beaconGroup.visible = false;
    }
  }

  getActiveTarget() {
    if (this.activeMission && this.activeMission.targetPos) return this.activeMission.targetPos;
    if (this.taxiJob) return this.taxiJob.targetPos;
    return null;
  }

  getHUDInfo() {
    if (this.activeMission) {
      const m = this.activeMission;
      const secs = Math.max(0, Math.ceil(m.timer));
      return {
        tag: `MISSION ${m.def.id}/${CAMPAIGN_MISSIONS.length}`,
        title: m.def.title,
        obj: m.objectiveText,
        meta: `TIME ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}  •  REWARD £${m.def.reward.toLocaleString()}`,
      };
    }
    if (this.taxiJob) {
      const s = Math.max(0, Math.ceil(this.taxiJob.timer));
      return {
        tag: 'LONDON BLACK CAB FARE',
        title: `DROP OFF: ${this.taxiJob.destName.toUpperCase()}`,
        obj: 'Drive swiftly to the golden South Ken destination!',
        meta: `TIME 0:${String(s).padStart(2, '0')}  •  FARE £${this.taxiJob.fare}`,
      };
    }
    return null;
  }

  _pass(title, reward) {
    this._clearEntities();
    if (this.activeMission) { this.completedIds.add(this.activeMission.def.id); this.activeMission = null; }
    this.taxiJob = null;
    this.audio.playMissionPassed();
    if (this.onRewardCash) this.onRewardCash(reward);
    if (this.onMissionBanner) this.onMissionBanner('MISSION PASSED', `${title}  +£${reward.toLocaleString()}`, 'mission');
  }

  _fail(reason) {
    this._clearEntities();
    this.activeMission = null;
    this.taxiJob = null;
    this.audio.playWasted();
    if (this.onMissionBanner) this.onMissionBanner('MISSION FAILED', reason, 'wasted');
  }

  update(dt, time, player) {
    if (this.beaconGroup.visible) {
      this.beaconRing.rotation.z = time * 2.4;
      this.beaconRing.position.y = 0.7 + Math.sin(time * 4) * 0.3;
    }
    const px = player.pos.x, pz = player.pos.z;

    // Show & animate Walk-Up In-World Mission Rings whenever no mission/taxi job is running!
    const showRings = !this.activeMission && !this.taxiJob;
    this.nearbyRing = null;
    for (const r of this.missionRings) {
      r.group.visible = showRings;
      if (!showRings) continue;
      r.sprite.position.y = 3.1 + Math.sin(time * 3.0 + r.missionId) * 0.28;
      if (Math.hypot(px - r.x, pz - r.z) < 6.2) this.nearbyRing = r;
    }

    if (this.taxiJob) {
      this.taxiJob.timer -= dt;
      if (this.taxiJob.timer <= 0) { this._fail('The passenger walked to South Ken Tube!'); return; }
      if (Math.hypot(px - this.taxiJob.targetPos.x, pz - this.taxiJob.targetPos.z) < 12) {
        const f = this.taxiJob.fare, nm = this.taxiJob.destName;
        this.taxiJob = null; this.beaconGroup.visible = false;
        this.audio.playMissionPassed();
        if (this.onRewardCash) this.onRewardCash(f);
        if (this.onMissionBanner) this.onMissionBanner('FARE COMPLETED', `Dropped at ${nm}  +£${f}`, 'stunt');
      }
      return;
    }

    if (!this.activeMission) return;
    const m = this.activeMission, def = m.def;
    m.timer -= dt;
    if (m.timer <= 0) { this._fail('Time ran out!'); return; }

    if (def.type === 'checkpoints') {
      const cp = def.checkpoints[m.stepIdx];
      if (Math.hypot(px - cp.x, pz - cp.z) < 13) {
        this.audio.playCollect();
        m.stepIdx++;
        if (m.stepIdx >= def.checkpoints.length) this._pass(def.title, def.reward);
        else {
          const n = def.checkpoints[m.stepIdx];
          m.targetPos = { x: n.x, z: n.z };
          m.objectiveText = `(${m.stepIdx + 1}/${def.checkpoints.length}) ${n.label}`;
          this._syncBeacon();
        }
      }
    } else if (def.type === 'race') {
      for (const rv of this.rivalRacers) {
        if (rv.isPlayer || (rv.damage && rv.damage.exploded)) continue;
        const rcp = def.checkpoints[rv.aiData.cpIdx];
        const dx = rcp.x - rv.pos.x, dz = rcp.z - rv.pos.z;
        if (Math.hypot(dx, dz) < 16) {
          rv.aiData.cpIdx++;
          if (rv.aiData.cpIdx >= def.checkpoints.length) {
            rv.aiData.cpIdx = 0; rv.aiData.lap++;
            if (rv.aiData.lap > def.laps) { this._fail('A rival supercar beat you on Exhibition Road!'); return; }
          }
        }
        const des = Math.atan2(-dx, -dz);
        let diff = des - rv.rotY;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.vm.stepVehiclePhysics(rv, dt, { throttle: Math.abs(diff) > 0.65 ? 0.45 : rv.aiData.speedMult, steer: THREE.MathUtils.clamp(diff * 2.5, -1, 1) }, time);
      }
      const cp = def.checkpoints[m.stepIdx];
      if (Math.hypot(px - cp.x, pz - cp.z) < 16) {
        this.audio.playCollect();
        m.stepIdx++;
        if (m.stepIdx >= def.checkpoints.length) {
          m.stepIdx = 0; m.lap++;
          if (m.lap > def.laps) { this._pass('1ST PLACE — EXHIBITION ROAD GP', def.reward); return; }
        }
        const n = def.checkpoints[m.stepIdx];
        m.targetPos = { x: n.x, z: n.z };
        m.objectiveText = `Lap ${m.lap}/${def.laps} — ${n.label}`;
        this._syncBeacon();
      }
    } else if (def.type === 'demolition') {
      let wrecked = 0;
      let nearest = null, bestD = Infinity;
      for (const tv of this.demoTargets) {
        if (tv.damage && tv.damage.exploded) wrecked++;
        else {
          const d = Math.hypot(px - tv.pos.x, pz - tv.pos.z);
          if (d < bestD) { bestD = d; nearest = tv; }
        }
      }
      if (wrecked >= this.demoTargets.length) {
        this._pass('EXHIBITION ROAD DEMOLITION', def.reward);
      } else if (nearest) {
        m.targetPos = { x: nearest.pos.x, z: nearest.pos.z };
        m.objectiveText = `Ram & explode rival targets (${wrecked}/${this.demoTargets.length}) — Target HP: ${Math.ceil(nearest.health)}%`;
        this._syncBeacon();
      }
    } else if (def.type === 'heist') {
      if (m.stage === 'pickup' && Math.hypot(px - def.pickup.x, pz - def.pickup.z) < 14) {
        this.audio.playCollect();
        this.ws.setWantedLevel(def.wantedOnPickup || 3);
        m.stage = 'dropoff';
        m.targetPos = { x: def.dropoff.x, z: def.dropoff.z };
        m.objectiveText = def.dropoff.label;
        this._syncBeacon();
        if (this.onMissionBanner) this.onMissionBanner('PROTOTYPE SECURED!', '3-Star Met Chase! Get back to Beit Quad!', 'stunt');
      } else if (m.stage === 'dropoff' && Math.hypot(px - def.dropoff.x, pz - def.dropoff.z) < 14) {
        this.ws.setWantedLevel(0);
        this._pass(def.title, def.reward);
      }
    } else if (def.type === 'smash') {
      let nearest = null, bestD = Infinity;
      for (const c of this.crates) {
        if (c.smashed) continue;
        c.mesh.rotation.y = time * 1.8;
        const d = Math.hypot(px - c.x, pz - c.z);
        if (d < 5.5) {
          c.smashed = true; this.scene.remove(c.mesh); m.smashedCount++;
          this.audio.playCrash(0.95, true);
          this.vm.crashSys.spawnSparks(c.x, 1.2, c.z, 0, 1, 16);
          if (m.smashedCount === 4) this.ws.setWantedLevel(4);
        } else if (d < bestD) { bestD = d; nearest = c; }
      }
      if (m.smashedCount >= this.crates.length) {
        this.ws.setWantedLevel(0);
        this._pass(def.title, def.reward);
      } else if (nearest) {
        m.targetPos = { x: nearest.x, z: nearest.z };
        m.objectiveText = `Smash syndicate roadblocks (${m.smashedCount}/${this.crates.length})`;
        this._syncBeacon();
      }
    } else if (def.type === 'survive_escape') {
      if (m.stage === 'survive') {
        m.surviveElapsed += dt;
        const left = Math.max(0, Math.ceil(def.surviveSeconds - m.surviveElapsed));
        m.objectiveText = `Survive 5-Star Lockdown: ${left}s remaining!`;
        if (this.ws.wantedLevel < 5) this.ws.setWantedLevel(5);
        if (m.surviveElapsed >= def.surviveSeconds) {
          m.stage = 'escape';
          m.objectiveText = 'Lose the Met Police across South Kensington!';
          if (this.onMissionBanner) this.onMissionBanner('ESCAPE NOW!', 'Break line-of-sight to clear the 5-Star heat!', 'stunt');
        }
      } else if (this.ws.wantedLevel === 0) {
        this._pass('KING OF SOUTH KENSINGTON', def.reward);
      }
    } else if (def.type === 'vault_heist') {
      const vp = def.vaultPos;
      if (this.vaultCoreMesh && this.vaultCoreMesh.visible) {
        this.vaultCoreMesh.rotation.y = time * 3.0;
        this.vaultCoreMesh.position.y = (this.manifest.roadY ?? 0.185) + 1.25 + Math.sin(time * 4.0) * 0.2;
      }
      if (m.stage === 'infiltrate' && Math.hypot(px - vp.x, pz - (vp.z + 3.2)) < 16) {
        m.stage = 'breach';
        m.objectiveText = 'Plant Sticky C4 ([3] + LMB) on the Vault Door and press [B] to BLOW IT OPEN!';
        if (this.onRequestWeapon) this.onRequestWeapon(2); // Auto-equip Sticky C4 for crisp flow!
        if (this.onMissionBanner) this.onMissionBanner('ARMOURED VAULT LOCATED', 'Throw Sticky C4 [LMB] at the Vault Door & press [B] to breach!', 'stunt');
      } else if (m.stage === 'breach') {
        // Fallback: ramming vault door hard with a heavy car also breaches it!
        if (player.vehicle && Math.abs(player.vehicle.speed) > 12 && Math.hypot(px - vp.x, pz - (vp.z + 3.2)) < 6.5) {
          this._breachVault();
        }
      } else if (m.stage === 'grab' && Math.hypot(px - vp.x, pz - (vp.z - 1.5)) < 4.5) {
        if (this.vaultCoreMesh) { this.scene.remove(this.vaultCoreMesh); this.vaultCoreMesh = null; }
        this.audio.playCollect();
        m.stage = 'escape';
        m.targetPos = { x: def.extractPos.x, z: def.extractPos.z };
        m.objectiveText = 'FUSION CORE SECURED! Reach Hyde Park Helipad OR lose the 4-Star Met chase!';
        this._syncBeacon();
        if (this.onMissionBanner) this.onMissionBanner('FUSION CORE SECURED!', 'Escape to Hyde Park Helipad or shake the Met Police for £25,000!', 'mission');
      } else if (m.stage === 'escape') {
        const atHelipad = Math.hypot(px - def.extractPos.x, pz - def.extractPos.z) < 18;
        const flyingHigh = !!(player.vehicle && player.vehicle.spec.isHeli && player.pos.y > 38);
        if (atHelipad || flyingHigh || this.ws.wantedLevel === 0) {
          this.ws.setWantedLevel(0);
          this._pass('THE SW7 VAULT HEIST COMPLETE', def.reward);
        }
      }
    }
  }
}
