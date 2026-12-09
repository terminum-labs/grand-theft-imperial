/**
 * DYNAMIC FREE-ROAM EVENTS, LIVE STUNT/DRIFT COMBO SCORING & MOVING LONDON TUBE TRAIN!
 *  - Live Near-Miss / Drift / Airtime Combo Multiplier (x1 -> x8) banking bonus £ cash!
 *  - Blue-Dot Random Encounters:
 *      1) Armoured Security Cash Van on Cromwell Rd / Queen's Gate (ram or C4 to spill £500 cash bundles!)
 *      2) Impromptu Street Race Duel outside Royal Albert Hall / Exhibition Rd ([E] or [H] to race for £2,500!)
 *  - Moving Piccadilly/District Line London Underground Tube Train at South Kensington Station!
 */

import * as THREE from 'three';

export class DynamicWorldEvents {
  constructor(scene, manifest, vehicleMgr, worldSys, audio) {
    this.scene = scene;
    this.manifest = manifest;
    this.vm = vehicleMgr;
    this.ws = worldSys;
    this.audio = audio;

    // 1. Live Stunt / Drift / Near-Miss Combo State
    this.comboPoints = 0;
    this.comboMult = 1;
    this.comboTimer = 0;
    this.comboLabel = '';
    this.nearMissCooldowns = new Map();
    this.driftAccum = 0;

    // 2. Random Blue-Dot Encounter State
    this.eventCooldown = 16.0;
    this.armouredVan = null;
    this.cashBundles = [];
    this.duelChallenger = null;
    this.duelActive = null; // { targetX, targetZ, label, rival }

    // 3. Moving Rideable London Underground Tube Train State
    this.tubeMesh = null;
    this.tubeCfg = manifest.tubeStation || null;
    this.tubeX = 20.0;
    this.tubeSpeed = 18.0;
    this.tubeState = 'arriving'; // arriving | stopped | departing
    this.tubeWait = 0;

    // 4. Playable Street Speed-Trap Gates & Drift Zone with Saved Personal Best Records!
    this.records = this._loadRecords();
    this.speedTraps = [
      { id: 'exhibition', name: 'EXHIBITION RD SPEED TRAP', x: 165, z: 12, rotY: 0, cooldown: 0 },
      { id: 'gore',       name: 'KENSINGTON GORE SPEED TRAP', x: -10, z: -380, rotY: Math.PI * 0.5, cooldown: 0 },
    ];
    this.driftZone = { id: 'consort_drift', name: 'PRINCE CONSORT DRIFT ZONE', x: 45, z: -135, radius: 34, activeScore: 0, inside: false };

    this.cashGeo = new THREE.BoxGeometry(0.65, 0.35, 0.42);
    this.cashMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 1.4, roughness: 0.35 });

    this.onComboBanked = null;
    this.onBanner = null;
    this.onViralPost = null;
  }

  _loadRecords() {
    try {
      const raw = localStorage.getItem('imperial_gta_records_v1');
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return { exhibition: 0, gore: 0, consort_drift: 0 };
  }

  _saveRecords() {
    try { localStorage.setItem('imperial_gta_records_v1', JSON.stringify(this.records)); } catch (_) {}
  }

  init() {
    if (this.tubeCfg && this.vm.templates.tube_train) {
      this.tubeMesh = this.vm.templates.tube_train.clone(true);
      this.tubeX = this.tubeCfg.minX;
      this.tubeMesh.position.set(this.tubeX, this.tubeCfg.trackY, this.tubeCfg.trackZ);
      this.scene.add(this.tubeMesh);
    }
    // Build sleek glowing holographic Speed-Trap Arch Gates across Exhibition Rd & Kensington Gore!
    const roadY = this.manifest.roadY ?? 0.185;
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.8 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55 });
    for (const st of this.speedTraps) {
      const grp = new THREE.Group();
      for (const sx of [-9.5, 9.5]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 5.2, 0.35), pylonMat);
        post.position.set(sx, 2.6, 0);
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.6, 0.42), glowMat);
        strip.position.set(sx, 2.6, 0);
        grp.add(post, strip);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(19.4, 0.24, 0.24), glowMat);
      bar.position.set(0, 5.1, 0);
      grp.add(bar);
      grp.position.set(st.x, roadY, st.z);
      grp.rotation.y = st.rotY;
      this.scene.add(grp);
    }
  }

  canBoardTube(player) {
    if (!this.tubeMesh || !this.tubeCfg || player.vehicle || player.ridingTube) return false;
    return player.pos.z > 382 && Math.abs(player.pos.x - this.tubeX) < 22;
  }

  boardTube(player) {
    if (!this.canBoardTube(player)) return false;
    player.ridingTube = true;
    player.mesh.visible = false;
    this.audio.playDoor();
    if (this.onBanner) this.onBanner('PICCADILLY LINE TUBE', 'Riding the South Kensington Underground! Press [F] to step off at the platform.', 'stunt', 3.4);
    return true;
  }

  exitTube(player) {
    if (!player.ridingTube) return false;
    player.ridingTube = false;
    const exitX = THREE.MathUtils.clamp(this.tubeX, 126, 204);
    player.teleport(exitX, 393.2, 0, 0.65);
    player.mesh.visible = true;
    this.audio.playDoor();
    return true;
  }

  addCombo(points, label) {
    this.comboPoints += points;
    this.comboMult = Math.min(8, 1 + Math.floor(this.comboPoints / 220));
    this.comboTimer = 4.2;
    this.comboLabel = label;
  }

  _spawnArmouredVan() {
    const v = this.vm.spawnVehicle('van', -185, 305, -Math.PI * 0.5, {
      color: '#1e3a5f',
      label: 'Securicor SW7 Armoured Van',
      aiMode: 'traffic',
      aiData: { fromId: 14, toId: 16, cruiseSpeed: 13.5, honkTimer: 0, isArmouredVan: true },
    });
    if (!v) return;
    v.health = 115;
    this.armouredVan = { vehicle: v, looted: false, life: 95 };
    this.ws.trafficVehicles.push(v);
    if (this.onBanner) {
      this.onBanner('BLUE-DOT EVENT: ARMOURED VAN', 'Securicor cash van spotted on Cromwell Rd! Ram or C4 it to spill cash!', 'stunt', 4.0);
    }
  }

  _spillCashBundles(pos) {
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(this.cashGeo, this.cashMat);
      const a = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
      const r = 2.5 + Math.random() * 4.5;
      m.position.set(pos.x + Math.cos(a) * r, 0.45, pos.z + Math.sin(a) * r);
      this.scene.add(m);
      this.cashBundles.push({ mesh: m, value: 500, life: 45 });
    }
    this.ws.addWantedHeat(2.0);
    if (this.onBanner) this.onBanner('ARMOURED VAN BREACHED!', 'Grab the £3,000 cash bundles on the street before Met Police arrive!', 'stunt', 3.4);
    if (this.onViralPost) this.onViralPost('@CromwellRdWatch', 'Cash briefcases flying all over Cromwell Rd after a Securicor van got rammed open!! 💸🚨', 2450);
  }

  _spawnStreetDuel() {
    const rival = this.vm.spawnVehicle('supercar', 162, -110, 0, {
      color: '#eab308',
      label: 'Kensington Midnight Challenger',
      aiMode: 'parked',
    });
    if (!rival) return;
    this.duelChallenger = { vehicle: rival, life: 75 };
    if (this.onBanner) {
      this.onBanner('STREET RACE CHALLENGER', 'Gold Supercar revving on Exhibition Rd! Pull up & press [E] to race for £2,500!', 'stunt', 4.2);
    }
  }

  acceptStreetDuel(player) {
    if (!this.duelChallenger || this.duelActive) return false;
    const rival = this.duelChallenger.vehicle;
    this.duelChallenger = null;
    this.duelActive = {
      rival,
      targetX: 165,
      targetZ: 345,
      label: 'Sprint to South Kensington Station!',
    };
    rival.aiMode = 'racer';
    this.audio.playHorn(false);
    if (this.onBanner) this.onBanner('STREET DUEL — GO!!', 'Beat the Gold Supercar to South Kensington Station for £2,500!', 'mission', 3.2);
    return true;
  }

  getRadarBlips() {
    const blips = [];
    if (this.armouredVan && !this.armouredVan.looted) {
      blips.push({ x: this.armouredVan.vehicle.pos.x, z: this.armouredVan.vehicle.pos.z, color: '#38bdf8', label: '£' });
    }
    if (this.duelChallenger) {
      blips.push({ x: this.duelChallenger.vehicle.pos.x, z: this.duelChallenger.vehicle.pos.z, color: '#facc15', label: 'R' });
    }
    if (this.duelActive) {
      blips.push({ x: this.duelActive.targetX, z: this.duelActive.targetZ, color: '#facc15', label: '🏁' });
    }
    for (const cb of this.cashBundles) {
      blips.push({ x: cb.mesh.position.x, z: cb.mesh.position.z, color: '#4ade80', label: '$' });
    }
    if (this.tubeMesh) {
      blips.push({ x: this.tubeMesh.position.x, z: this.tubeMesh.position.z, color: '#ef4444', label: 'T' });
    }
    for (const st of this.speedTraps) {
      blips.push({ x: st.x, z: st.z, color: '#06b6d4', label: '⚡' });
    }
    return blips;
  }

  update(dt, time, player, missionActive) {
    let prompt = '';

    // ---- 1. LIVE DRIFT & HIGH-SPEED NEAR-MISS COMBO SCORING ----
    if (player.vehicle && !(player.vehicle.damage && player.vehicle.damage.exploded)) {
      const v = player.vehicle;
      const mph = Math.abs(v.speed) * 2.237;
      if (v.driftAmount > 0.35 && mph > 24 && !v.spec.isHeli) {
        this.driftAccum += dt * (mph * 2.4);
        if (this.driftAccum >= 38) {
          this.addCombo(Math.round(this.driftAccum), 'SW7 DRIFT CHAIN');
          this.driftAccum = 0;
        }
      }
      // Near-miss detection at > 52 MPH!
      if (mph > 52 && !v.spec.isHeli) {
        for (const other of this.vm.vehicles) {
          if (other === v || (other.damage && other.damage.exploded)) continue;
          const d = Math.hypot(other.pos.x - v.pos.x, other.pos.z - v.pos.z);
          if (d > 2.3 && d < 4.6) {
            const last = this.nearMissCooldowns.get(other.id) || 0;
            if (time - last > 3.5) {
              this.nearMissCooldowns.set(other.id, time);
              this.addCombo(Math.round(65 + mph * 0.9), `NEAR MISS (${Math.round(mph)} MPH)`);
            }
          }
        }
      }
      if (!v.grounded && !v.spec.isHeli && Math.abs(v.rollVel) > 2.2) {
        this.addCombo(Math.round(dt * 260), 'BARREL ROLL AIR!');
      }
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0 && this.comboPoints > 0) {
        const payout = Math.round(this.comboPoints * this.comboMult * 0.5);
        player.cash += payout;
        if (this.onComboBanked) this.onComboBanked(payout, this.comboPoints * this.comboMult);
        this.comboPoints = 0;
        this.comboMult = 1;
        this.comboLabel = '';
      }
    }

    // ---- 2. RANDOM BLUE-DOT FREE-ROAM ENCOUNTERS ----
    if (!missionActive && !this.armouredVan && !this.duelChallenger && !this.duelActive) {
      this.eventCooldown -= dt;
      if (this.eventCooldown <= 0) {
        this.eventCooldown = 48.0;
        if (Math.random() < 0.55) this._spawnArmouredVan();
        else this._spawnStreetDuel();
      }
    }

    // Armoured Van check (spills cash when damaged below 70% or exploded!)
    if (this.armouredVan) {
      this.armouredVan.life -= dt;
      const av = this.armouredVan.vehicle;
      if (!this.armouredVan.looted && (av.health < 72 || (av.damage && av.damage.exploded))) {
        this.armouredVan.looted = true;
        this._spillCashBundles(av.pos);
      }
      if (this.armouredVan.life <= 0 || this.armouredVan.looted) {
        if (this.armouredVan.life <= 0) this.armouredVan = null;
      }
    }

    // Collectible cash bundles on the street!
    for (let i = this.cashBundles.length - 1; i >= 0; i--) {
      const cb = this.cashBundles[i];
      cb.life -= dt;
      cb.mesh.rotation.y = time * 3.0 + i;
      cb.mesh.position.y = 0.45 + Math.sin(time * 4.5 + i) * 0.14;
      if (Math.hypot(cb.mesh.position.x - player.pos.x, cb.mesh.position.z - player.pos.z) < 3.4) {
        player.cash += cb.value;
        this.audio.playCollect();
        this.scene.remove(cb.mesh);
        this.cashBundles.splice(i, 1);
      } else if (cb.life <= 0) {
        this.scene.remove(cb.mesh);
        this.cashBundles.splice(i, 1);
      }
    }

    // Impromptu Street Duel Challenger prompt & live sprint!
    if (this.duelChallenger) {
      this.duelChallenger.life -= dt;
      const rv = this.duelChallenger.vehicle;
      const dist = Math.hypot(rv.pos.x - player.pos.x, rv.pos.z - player.pos.z);
      if (dist < 14 && player.vehicle && !player.vehicle.spec.isHeli) {
        prompt = '🏁 Press [E] to RACE the Gold Supercar to South Ken Station (£2,500)!';
      }
      if (this.duelChallenger.life <= 0) this.duelChallenger = null;
    }

    if (this.duelActive) {
      const d = this.duelActive;
      const rv = d.rival;
      // Rival AI sprints straight down Exhibition Road toward South Ken Station!
      const dx = d.targetX - rv.pos.x, dz = d.targetZ - rv.pos.z;
      const desired = Math.atan2(-dx, -dz);
      let diff = desired - rv.rotY;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.vm.stepVehiclePhysics(rv, dt, { throttle: 0.92, steer: THREE.MathUtils.clamp(diff * 2.4, -1, 1), nitro: false }, time);

      if (Math.hypot(player.pos.x - d.targetX, player.pos.z - d.targetZ) < 18) {
        player.cash += 2500;
        this.audio.playMissionPassed();
        if (this.onBanner) this.onBanner('STREET DUEL WON!', 'You smoked the Kensington Challenger! +£2,500', 'stunt', 3.6);
        rv.aiMode = 'parked';
        this.duelActive = null;
      } else if (Math.hypot(rv.pos.x - d.targetX, rv.pos.z - d.targetZ) < 16) {
        if (this.onBanner) this.onBanner('STREET DUEL LOST', 'The Gold Supercar beat you to South Ken Station!', 'wasted', 3.0);
        rv.aiMode = 'parked';
        this.duelActive = null;
      }
    }

    // ---- 3. MOVING LONDON UNDERGROUND PICCADILLY / DISTRICT LINE TUBE TRAIN! ----
    if (this.tubeMesh && this.tubeCfg) {
      const cfg = this.tubeCfg;
      if (this.tubeState === 'arriving') {
        const distStop = cfg.stopX - this.tubeX;
        this.tubeSpeed = THREE.MathUtils.clamp(distStop * 0.45, 2.5, 22.0);
        this.tubeX += this.tubeSpeed * dt;
        if (distStop <= 0.6) {
          this.tubeX = cfg.stopX;
          this.tubeSpeed = 0;
          this.tubeState = 'stopped';
          this.tubeWait = 7.5;
        }
      } else if (this.tubeState === 'stopped') {
        this.tubeWait -= dt;
        if (this.tubeWait <= 0) this.tubeState = 'departing';
      } else {
        this.tubeSpeed = Math.min(25.0, this.tubeSpeed + 6.5 * dt);
        this.tubeX += this.tubeSpeed * dt;
        if (this.tubeX > cfg.maxX) {
          this.tubeX = cfg.minX;
          this.tubeState = 'arriving';
        }
      }
      this.tubeMesh.position.set(this.tubeX, cfg.trackY, cfg.trackZ);
      if (player.ridingTube) {
        player.pos.set(this.tubeX, cfg.trackY + 1.45, cfg.trackZ);
        prompt = '🚇 RIDING PICCADILLY LINE TUBE • Press [F] to step onto South Ken Platform';
      } else if (this.canBoardTube(player) && !prompt) {
        prompt = '🚇 Press [F] to BOARD the Piccadilly Line Underground Tube Train!';
      }
    }

    // ---- 4. LIVE STREET SPEED-TRAPS & PRINCE CONSORT DRIFT ZONE LEADERBOARDS ----
    if (player.vehicle && !player.vehicle.spec.isHeli && !(player.vehicle.damage && player.vehicle.damage.exploded)) {
      const mph = Math.round(Math.abs(player.vehicle.speed) * 2.237);
      for (const st of this.speedTraps) {
        if (st.cooldown > 0) { st.cooldown -= dt; continue; }
        if (mph >= 38 && Math.hypot(player.pos.x - st.x, player.pos.z - st.z) < 9.5) {
          st.cooldown = 9.0;
          const prev = this.records[st.id] || 0;
          const isPB = mph > prev;
          if (isPB) {
            this.records[st.id] = mph;
            this._saveRecords();
            player.cash += 500;
            this.audio.playCollect();
            if (this.onBanner) this.onBanner(`NEW SPEED RECORD: ${mph} MPH!`, `${st.name} • Beat previous ${prev} MPH  +£500`, 'stunt', 3.2);
          } else {
            this.audio.playCollect();
            if (this.onBanner) this.onBanner(`${st.name}: ${mph} MPH`, `Personal Best: ${prev} MPH — hit Nitro [SHIFT] to beat it!`, 'stunt', 2.4);
          }
        }
      }

      // Prince Consort Rd Drift Zone!
      const dz = this.driftZone;
      const inDZ = Math.hypot(player.pos.x - dz.x, player.pos.z - dz.z) < dz.radius;
      if (inDZ) {
        dz.inside = true;
        if (player.vehicle.driftAmount > 0.25 && mph > 16) {
          dz.activeScore += dt * mph * player.vehicle.driftAmount * 14;
        }
      } else if (dz.inside) {
        dz.inside = false;
        const pts = Math.round(dz.activeScore);
        dz.activeScore = 0;
        if (pts >= 150) {
          const prev = this.records[dz.id] || 0;
          const isPB = pts > prev;
          if (isPB) { this.records[dz.id] = pts; this._saveRecords(); player.cash += 650; }
          this.audio.playCollect();
          if (this.onBanner) {
            this.onBanner(
              isPB ? `NEW DRIFT ZONE RECORD: ${pts.toLocaleString()} PTS!` : `DRIFT ZONE: ${pts.toLocaleString()} PTS`,
              isPB ? `${dz.name} • +£650 Personal Best Bonus!` : `Personal Best: ${prev.toLocaleString()} PTS`,
              'stunt', 3.0
            );
          }
        }
      }
    }

    return { prompt };
  }
}
