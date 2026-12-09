/**
 * GTA VI WEAPON & GADGET WHEEL + DRIVE-BY COMBAT ENGINE
 *  - [1] Unarmed / Cruise
 *  - [2] Tyre-Shredder Carbine (On-Foot & Drive-By! Pops tyres, shatters glass, ignites fuel slicks & damages NPAS Heli)
 *  - [3] Sticky C4 Charges (Sticks to moving cars, buses, cops & roads; press [B] to detonate all!)
 *  - [4] EMP Disabler Launcher (Fries Met Police engines & knocks NPAS Police Helicopter out of the sky!)
 *  - Hold [Z] for GTA V Slow-Mo Radial Weapon Wheel (or press 1-4 / Mouse Wheel)
 */

import * as THREE from 'three';

export const WEAPONS = [
  { id: 'unarmed', name: 'UNARMED',         short: 'Fists / Cruise',       key: '1', cooldown: 0.35, color: '#94a3b8' },
  { id: 'carbine', name: 'SW7 CARBINE',     short: 'Tyre-Shredder / Drive-By', key: '2', cooldown: 0.12, color: '#fbbf24' },
  { id: 'c4',      name: 'STICKY C4',       short: 'Throw [LMB] • Blow [B]', key: '3', cooldown: 0.55, color: '#ef4444' },
  { id: 'emp',     name: 'EMP LAUNCHER',    short: 'Fry Cops & NPAS Heli', key: '4', cooldown: 1.45, color: '#38bdf8' },
];

export class WeaponSystem {
  constructor(scene, camera, vehicleMgr, crashSys, worldSys, policeTactics, audio) {
    this.scene = scene;
    this.camera = camera;
    this.vm = vehicleMgr;
    this.crashSys = crashSys;
    this.ws = worldSys;
    this.tactics = policeTactics;
    this.audio = audio;

    this.activeIdx = 0;
    this.wheelOpen = false;
    this.cooldown = 0;
    this.firing = false;

    this.projectiles = [];
    this.stickyBombs = [];
    this.empRings = [];

    this.tracerGeo = new THREE.BoxGeometry(0.06, 0.06, 2.2);
    this.tracerMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    this.empGeo = new THREE.SphereGeometry(0.32, 10, 8);
    this.empMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    this.c4Geo = new THREE.BoxGeometry(0.28, 0.14, 0.22);
    this.c4Mat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
    this.c4LedGeo = new THREE.SphereGeometry(0.055, 6, 6);
    this.c4LedMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
    this.ringGeo = new THREE.RingGeometry(0.8, 1.35, 24);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });

    this.onBanner = null;
    this.onActionEvent = null; // For Police Radio / SW7Gram / Gamepad Rumble!
    this.onHeliShotDown = null;
    this.onFired = null;       // Triggers 3D weapon recoil & muzzle flash on sculpted hero!
    this.onHitMarker = null;   // Crisp X hit-marker flash + impact tick on confirmed hits!
    this.onC4Exploded = null;  // Notifies Mission 7 Vault Breach when C4 blasts!

    this.wheelEl = document.getElementById('weapon-wheel');
    this.crosshairEl = document.getElementById('weapon-crosshair');
    this.hudPillEl = document.getElementById('weapon-pill');

    this._bindUI();
  }

  _bindUI() {
    if (!this.wheelEl) return;
    this.wheelEl.querySelectorAll('.wheel-slot').forEach((btn) => {
      btn.onclick = () => {
        this.selectWeapon(Number(btn.dataset.idx));
        this.setWheelOpen(false);
      };
    });
    const closeBtn = document.getElementById('btn-wheel-close');
    if (closeBtn) closeBtn.onclick = () => this.setWheelOpen(false);
  }

  getActive() { return WEAPONS[this.activeIdx]; }

  selectWeapon(idx) {
    this.activeIdx = ((idx % WEAPONS.length) + WEAPONS.length) % WEAPONS.length;
    if (this.wheelEl) {
      this.wheelEl.querySelectorAll('.wheel-slot').forEach((b) => {
        b.classList.toggle('active', Number(b.dataset.idx) === this.activeIdx);
      });
    }
    this._syncHud();
  }

  cycleWeapon(dir = 1) {
    this.selectWeapon(this.activeIdx + dir);
  }

  setWheelOpen(open) {
    this.wheelOpen = open;
    if (this.wheelEl) this.wheelEl.classList.toggle('hidden', !open);
  }

  _syncHud() {
    const w = this.getActive();
    if (this.crosshairEl) this.crosshairEl.classList.toggle('hidden', w.id === 'unarmed');
    if (this.hudPillEl) {
      const c4Txt = this.stickyBombs.length > 0 ? ` • ${this.stickyBombs.length} C4 [B]` : '';
      this.hudPillEl.innerHTML = `<span style="color:${w.color}">● ${w.name}</span> <span class="w-sub">${w.short}${c4Txt}</span>`;
    }
  }

  fire(player) {
    const w = this.getActive();
    if (this.cooldown > 0) return;

    // [1] Unarmed Melee Punch when on foot!
    if (w.id === 'unarmed') {
      if (player.vehicle) return;
      this.cooldown = 0.36;
      this._meleePunch(player);
      if (this.onFired) this.onFired('punch');
      return;
    }

    this.cooldown = w.cooldown;

    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir).normalize();
    const origin = player.vehicle
      ? new THREE.Vector3(player.pos.x, player.pos.y + 1.35, player.pos.z).addScaledVector(dir, 2.2)
      : new THREE.Vector3(player.pos.x, player.pos.y + 1.48, player.pos.z).addScaledVector(dir, 0.9);

    if (w.id === 'carbine') {
      this._fireCarbine(origin, dir, player);
    } else if (w.id === 'c4') {
      this._throwC4(origin, dir, player);
    } else if (w.id === 'emp') {
      this._fireEMP(origin, dir, player);
    }
    if (this.onFired) this.onFired(w.id);
  }

  _meleePunch(player) {
    if (this.audio && this.audio.initialized) this.audio._tone(165, 'triangle', 0.08, 0.14, 90);
    const fx = -Math.sin(player.rotY), fz = -Math.cos(player.rotY);
    let hit = false;
    for (const off of this.ws.armedOfficers || []) {
      if (!off.alive) continue;
      const dx = off.mesh.position.x - player.pos.x, dz = off.mesh.position.z - player.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 2.8 && (dx * fx + dz * fz) / (d || 1) > 0.25) {
        hit = true;
        this.ws.damageArmedOfficer(off, 42, fx, fz);
        this.ws.addWantedHeat(0.8);
      }
    }
    for (const p of this.ws.pedestrians || []) {
      if (p.ragdollTimer > 0) continue;
      const dx = p.mesh.position.x - player.pos.x, dz = p.mesh.position.z - player.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 2.5 && (dx * fx + dz * fz) / (d || 1) > 0.25) {
        hit = true;
        p.ragdollTimer = 2.0;
        p.rvx = fx * 6.5; p.rvy = 3.2; p.rvz = fz * 6.5;
        this.ws.addWantedHeat(0.45);
      }
    }
    if (hit) {
      if (this.audio && this.audio.initialized) this.audio._kick(0.22);
      if (this.onHitMarker) this.onHitMarker(false);
    }
  }

  _playShot(kind) {
    if (!this.audio || !this.audio.initialized || !this.audio.ctx) return;
    if (kind === 'carbine') {
      this.audio._snare(0.11);
      this.audio._kick(0.08);
    } else if (kind === 'emp') {
      this.audio._tone(620, 'sawtooth', 0.32, 0.14, 2400);
      this.audio._tone(180, 'sine', 0.45, 0.18, 500);
    } else if (kind === 'c4') {
      this.audio._tone(1280, 'sine', 0.08, 0.10, 3200);
    }
  }

  _fireCarbine(origin, dir, player) {
    this._playShot('carbine');
    if (this.onActionEvent) this.onActionEvent('gunfire', 0.22);

    // Visual high-velocity golden tracer bolt
    const m = new THREE.Mesh(this.tracerGeo, this.tracerMat);
    m.position.copy(origin);
    m.lookAt(origin.clone().add(dir));
    this.scene.add(m);
    this.projectiles.push({ kind: 'bullet', mesh: m, vel: dir.clone().multiplyScalar(175), life: 0.55 });

    // Instant crisp hitscan check against all vehicles, tyres, fuel slicks & NPAS helicopter!
    let hitAny = false;
    const maxRange = 135;

    // 1. Check NPAS Police Helicopter!
    if (this.tactics && this.tactics.heliActive) {
      const toH = this.tactics.heliPos.clone().sub(origin);
      const along = toH.dot(dir);
      if (along > 2 && along < maxRange) {
        const perp = toH.clone().addScaledVector(dir, -along).length();
        if (perp < 5.5) {
          hitAny = true;
          this.crashSys.spawnSparks(this.tactics.heliPos.x, this.tactics.heliPos.y, this.tactics.heliPos.z, 0, 0, 8);
          this.tactics.heliHp = (this.tactics.heliHp ?? 100) - 18;
          if (this.onHitMarker) this.onHitMarker(this.tactics.heliHp <= 0);
          if (this.tactics.heliHp <= 0) this._shootDownNPASHeli();
        }
      }
    }

    // 1b. Check Dismounted SCO19 Armed Police Officers!
    if (!hitAny && this.ws.armedOfficers && this.ws.armedOfficers.length > 0) {
      let bestOff = null, bestT = maxRange;
      for (const off of this.ws.armedOfficers) {
        if (!off.alive) continue;
        const c = new THREE.Vector3(off.mesh.position.x, off.mesh.position.y + 1.15, off.mesh.position.z);
        const toO = c.sub(origin);
        const along = toO.dot(dir);
        if (along < 1.2 || along > bestT) continue;
        const perp = toO.clone().addScaledVector(dir, -along).length();
        if (perp < 0.85) { bestT = along; bestOff = off; }
      }
      if (bestOff) {
        hitAny = true;
        const hp = origin.clone().addScaledVector(dir, bestT);
        this.crashSys.spawnSparks(hp.x, hp.y, hp.z, -dir.x, -dir.z, 4);
        const killed = this.ws.damageArmedOfficer(bestOff, 28, dir.x, dir.z);
        this.ws.addWantedHeat(0.45);
        if (this.onHitMarker) this.onHitMarker(killed);
      }
    }

    // 2. Check Vehicles (pop tyres, shatter glass, blow up engines!)
    if (!hitAny) {
      let bestVeh = null, bestT = maxRange, hitPt = null;
      for (const v of this.vm.vehicles) {
        if (v === player.vehicle) continue;
        const center = new THREE.Vector3(v.pos.x, v.pos.y + 1.0, v.pos.z);
        const toV = center.sub(origin);
        const along = toV.dot(dir);
        if (along < 1.5 || along > bestT) continue;
        const perp = toV.clone().addScaledVector(dir, -along).length();
        const hitR = Math.max(v.spec.halfW + 0.65, v.spec.halfL * 0.72);
        if (perp < hitR) {
          bestT = along;
          bestVeh = v;
          hitPt = origin.clone().addScaledVector(dir, along);
        }
      }
      if (bestVeh && hitPt) {
        hitAny = true;
        this.crashSys.spawnSparks(hitPt.x, hitPt.y, hitPt.z, -dir.x, -dir.z, 7);
        // Low hit pops a tyre immediately!
        if (hitPt.y < bestVeh.pos.y + 0.78) {
          const corners = ['FL', 'FR', 'RL', 'RR'];
          const pick = corners[Math.floor(Math.random() * corners.length)];
          this.vm.popTyre(bestVeh, pick);
        }
        this.crashSys.handleImpact(bestVeh, hitPt, dir.clone().negate(), 10.5, false);
        this.ws.addWantedHeat(bestVeh.type === 'police' ? 0.65 : 0.25);
        if (this.onHitMarker) this.onHitMarker(bestVeh.health <= 0);
        if (this.onActionEvent) this.onActionEvent('vehicle_shot', bestVeh);
      }
    }

    // 3. Check ground sparks (can ignite leaking petrol slicks from range!)
    if (!hitAny && dir.y < -0.04) {
      const tG = (0.20 - origin.y) / dir.y;
      if (tG > 1 && tG < 90) {
        const gp = origin.clone().addScaledVector(dir, tG);
        this.crashSys.spawnSparks(gp.x, 0.24, gp.z, 0, 0, 5);
      }
    }
  }

  _throwC4(origin, dir, player) {
    this._playShot('c4');
    const grp = new THREE.Group();
    const body = new THREE.Mesh(this.c4Geo, this.c4Mat);
    const led = new THREE.Mesh(this.c4LedGeo, this.c4LedMat);
    led.position.y = 0.09;
    grp.add(body, led);
    grp.position.copy(origin);
    this.scene.add(grp);

    const throwVel = dir.clone().multiplyScalar(22.0);
    throwVel.y += 4.5;
    if (player.vehicle) throwVel.add(player.vehicle.vel);

    this.stickyBombs.push({
      mesh: grp, led, vel: throwVel, stuckTo: null, localOffset: new THREE.Vector3(), stuckGround: false, life: 90,
    });
    if (this.stickyBombs.length > 8) {
      const old = this.stickyBombs.shift();
      this.scene.remove(old.mesh);
    }
    this._syncHud();
  }

  detonateAllC4() {
    if (this.stickyBombs.length === 0) return false;
    const bombs = [...this.stickyBombs];
    this.stickyBombs = [];
    this._syncHud();

    for (const b of bombs) {
      const pos = b.mesh.position.clone();
      this.scene.remove(b.mesh);
      this.audio.playExplosion();
      this.crashSys._spawnFlashSprite(pos.x, pos.y + 1.8, pos.z, 16.0, 0.35);
      this.crashSys.spawnSparks(pos.x, pos.y + 0.5, pos.z, 0, 0, 18);
      this.crashSys.cameraTrauma = Math.min(0.55, this.crashSys.cameraTrauma + 0.42);
      this.crashSys.chromaticPulse = Math.min(0.45, this.crashSys.chromaticPulse + 0.40);

      // Blast radius damages/explodes nearby vehicles & sends cars flying!
      for (const v of this.vm.vehicles) {
        const d = Math.hypot(v.pos.x - pos.x, v.pos.z - pos.z);
        if (d < 15.0) {
          if (d < 7.5 || b.stuckTo === v) {
            this.crashSys.explodeVehicle(v, this.vm.vehicles);
          } else {
            const nx = (v.pos.x - pos.x) / (d || 1), nz = (v.pos.z - pos.z) / (d || 1);
            v.vel.x += nx * 18; v.vel.z += nz * 18; v.vy = 6.5; v.grounded = false;
            this.crashSys.handleImpact(v, pos, new THREE.Vector3(nx, 0, nz), 22, v.isPlayer);
          }
        }
      }
      for (const off of this.ws.armedOfficers || []) {
        if (!off.alive) continue;
        const d = Math.hypot(off.mesh.position.x - pos.x, off.mesh.position.z - pos.z);
        if (d < 13.0) {
          this.ws.damageArmedOfficer(off, 120, (off.mesh.position.x - pos.x) / (d || 1), (off.mesh.position.z - pos.z) / (d || 1));
        }
      }
      if (this.onC4Exploded) this.onC4Exploded(pos);
    }
    this.ws.addWantedHeat(1.4);
    if (this.onActionEvent) this.onActionEvent('c4_detonate', bombs.length);
    return true;
  }

  _fireEMP(origin, dir, player) {
    this._playShot('emp');
    if (this.onActionEvent) this.onActionEvent('emp', 0.55);
    const m = new THREE.Mesh(this.empGeo, this.empMat);
    m.position.copy(origin);
    this.scene.add(m);
    this.projectiles.push({ kind: 'emp', mesh: m, vel: dir.clone().multiplyScalar(64), life: 2.2, ownerVeh: player.vehicle });
  }

  _triggerEMPBlast(pos, ownerVeh) {
    const ring = new THREE.Mesh(this.ringGeo, this.ringMat);
    ring.position.set(pos.x, Math.max(0.3, pos.y), pos.z);
    this.scene.add(ring);
    this.empRings.push({ mesh: ring, life: 0.55, maxLife: 0.55 });

    let fried = 0;
    for (const v of this.vm.vehicles) {
      if (v === ownerVeh) continue;
      const d = Math.hypot(v.pos.x - pos.x, v.pos.z - pos.z);
      if (d < 24.0) {
        v.empTimer = 8.0;
        v.sirenOn = false;
        fried++;
        this.crashSys.spawnSparks(v.pos.x, v.pos.y + 1.0, v.pos.z, 0, 0, 12);
      }
    }
    // Check if EMP blast fried the NPAS Police Helicopter!
    if (this.tactics && this.tactics.heliActive && pos.distanceTo(this.tactics.heliPos) < 28.0) {
      this._shootDownNPASHeli();
    } else if (fried > 0 && this.onBanner) {
      this.onBanner('EMP PULSE HIT!', `${fried} vehicle${fried > 1 ? 's' : ''} electronics disabled for 8s!`, 'stunt', 2.2);
    }
    this.ws.addWantedHeat(0.9);
  }

  _shootDownNPASHeli() {
    if (!this.tactics || !this.tactics.heliActive) return;
    const hp = this.tactics.heliPos.clone();
    this.tactics.heliActive = false;
    this.tactics.heliHp = 100;
    if (this.tactics.heli) {
      this.tactics.heli.root.visible = false;
      this.tactics.heli.beamMesh.visible = false;
      this.tactics.heli.discMesh.visible = false;
    }
    this.audio.playExplosion();
    this.crashSys._spawnFlashSprite(hp.x, hp.y, hp.z, 22.0, 0.55);
    this.crashSys.spawnSparks(hp.x, hp.y, hp.z, 0, 0, 24);
    this.crashSys.cameraTrauma = 0.45;
    if (this.onBanner) this.onBanner('NPAS CHOPPER DOWNED!', 'Met Police helicopter blasted out of the SW7 sky! +£2,000', 'wasted', 3.4);
    if (this.onHeliShotDown) this.onHeliShotDown();
  }

  update(dt, time, player) {
    if (this.cooldown > 0) this.cooldown -= dt;
    if (this.firing && this.getActive().id === 'carbine') this.fire(player);

    // Update tracer bullets & EMP orbs
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      let hit = p.life <= 0 || p.mesh.position.y <= 0.22;

      if (!hit && p.kind === 'emp') {
        if (this.tactics && this.tactics.heliActive && p.mesh.position.distanceTo(this.tactics.heliPos) < 9.0) hit = true;
        if (!hit) {
          for (const v of this.vm.vehicles) {
            if (v === p.ownerVeh) continue;
            if (p.mesh.position.distanceTo(new THREE.Vector3(v.pos.x, v.pos.y + 1.0, v.pos.z)) < 3.4) { hit = true; break; }
          }
        }
      }

      if (hit) {
        if (p.kind === 'emp') this._triggerEMPBlast(p.mesh.position, p.ownerVeh);
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // Update Sticky C4 charges (fly, stick to moving vehicles, blink red LED!)
    const ledOn = Math.floor(time * 5.0) % 2 === 0;
    for (let i = this.stickyBombs.length - 1; i >= 0; i--) {
      const b = this.stickyBombs[i];
      b.life -= dt;
      if (b.life <= 0) { this.scene.remove(b.mesh); this.stickyBombs.splice(i, 1); this._syncHud(); continue; }
      b.led.visible = ledOn;

      if (b.stuckTo) {
        // Ride smoothly on the stuck moving vehicle!
        const v = b.stuckTo;
        const cos = Math.cos(v.rotY), sin = Math.sin(v.rotY);
        b.mesh.position.set(
          v.pos.x + b.localOffset.x * cos + b.localOffset.z * sin,
          v.pos.y + b.localOffset.y,
          v.pos.z - b.localOffset.x * sin + b.localOffset.z * cos
        );
        b.mesh.rotation.y = v.rotY;
      } else if (!b.stuckGround) {
        b.vel.y -= 20.0 * dt;
        b.mesh.position.addScaledVector(b.vel, dt);
        b.mesh.rotation.x += dt * 7;
        // Check if C4 hits any vehicle -> STICK!
        for (const v of this.vm.vehicles) {
          if (v === player.vehicle) continue;
          const dx = b.mesh.position.x - v.pos.x, dz = b.mesh.position.z - v.pos.z;
          if (Math.hypot(dx, dz) < Math.max(v.spec.halfW, v.spec.halfL * 0.65) + 0.5 && b.mesh.position.y < v.pos.y + 2.6) {
            b.stuckTo = v;
            const cos = Math.cos(-v.rotY), sin = Math.sin(-v.rotY);
            b.localOffset.set(dx * cos + dz * sin, Math.max(0.5, b.mesh.position.y - v.pos.y), -dx * sin + dz * cos);
            this._playShot('c4');
            break;
          }
        }
        if (!b.stuckTo && b.mesh.position.y <= 0.25) {
          b.mesh.position.y = 0.25;
          b.stuckGround = true;
          b.mesh.rotation.set(0, 0, 0);
          this._playShot('c4');
        }
      }
    }

    // Animate expanding cyan EMP shockwave rings
    for (let i = this.empRings.length - 1; i >= 0; i--) {
      const r = this.empRings[i];
      r.life -= dt;
      if (r.life <= 0) { this.scene.remove(r.mesh); this.empRings.splice(i, 1); continue; }
      const t = 1.0 - r.life / r.maxLife;
      r.mesh.scale.setScalar(1.0 + t * 22.0);
    }
  }
}
