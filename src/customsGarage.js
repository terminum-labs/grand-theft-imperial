/**
 * ENTERABLE "SOUTH KEN CUSTOMS" RESPRAY & PERFORMANCE MOD GARAGE
 * Located just off Exhibition Road (X=195, Z=-8).
 * Drive in to repair chassis/tyres, respray bodywork (clears up to 3★ Wanted Level!),
 * and install Stage 2 Twin-Turbo, Carbon Armour, Bulletproof Tyres & Neon Underglow!
 */

import * as THREE from 'three';

export const CUSTOMS_PAINTS = [
  { name: 'Imperial Blue', hex: '#003e74' },
  { name: 'Kensington Crimson', hex: '#b91c1c' },
  { name: 'British Racing Green', hex: '#14532d' },
  { name: 'Mayfair Gold', hex: '#d97706' },
  { name: 'Stealth Matte Black', hex: '#14171f' },
  { name: 'Chalk Pearl White', hex: '#e5e7eb' },
  { name: 'Electric Cyan', hex: '#0284c7' },
  { name: 'Midnight Purple', hex: '#581c87' },
  { name: 'Papaya Track Orange', hex: '#ea580c' },
  { name: 'Sloane Silver', hex: '#94a3b8' },
];

export const NEON_COLORS = [
  { name: 'Off', hex: null, swatch: '#1e293b' },
  { name: 'Imperial Cyan', hex: '#38bdf8', swatch: '#38bdf8' },
  { name: 'Neon Magenta', hex: '#e879f9', swatch: '#e879f9' },
  { name: 'Lime Venom', hex: '#4ade80', swatch: '#4ade80' },
  { name: 'Solar Gold', hex: '#fbbf24', swatch: '#fbbf24' },
  { name: 'Inferno Red', hex: '#ef4444', swatch: '#ef4444' },
];

export class CustomsGarage {
  constructor(scene, manifest, vehicleMgr, crashSys, worldSys, audio) {
    this.scene = scene;
    this.manifest = manifest;
    this.vm = vehicleMgr;
    this.crashSys = crashSys;
    this.worldSys = worldSys;
    this.audio = audio;

    const cg = manifest.customsGarage || { pos: [195, 0.2, -8], radius: 9.5 };
    this.pos = new THREE.Vector3(cg.pos[0], manifest.roadY ?? 0.185, cg.pos[2]);
    this.radius = cg.radius || 9.5;

    this.isOpen = false;
    this.activeVehicle = null;
    this.activePlayer = null;
    this.exitCooldown = 0;
    this.orbitAngle = 0;

    this.onBanner = null;
    this.onViralPost = null;
    this.onSaveToVault = null;

    this.overlay = document.getElementById('customs-overlay');
    this.vehicleTitleEl = document.getElementById('customs-vehicle-name');
    this.cashEl = document.getElementById('customs-cash');
    this.paintGrid = document.getElementById('customs-paint-grid');
    this.neonGrid = document.getElementById('customs-neon-grid');
    this.statusEl = document.getElementById('customs-status');

    this._buildBeacon();
    this._bindUI();
  }

  _buildBeacon() {
    const grp = new THREE.Group();
    grp.position.set(this.pos.x, this.pos.y + 0.06, this.pos.z);

    const outerGeo = new THREE.RingGeometry(3.2, 3.85, 32);
    outerGeo.rotateX(-Math.PI / 2);
    const outerMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false,
    });
    this.ringMesh = new THREE.Mesh(outerGeo, outerMat);
    grp.add(this.ringMesh);

    const innerGeo = new THREE.RingGeometry(1.7, 2.0, 24);
    innerGeo.rotateX(-Math.PI / 2);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false,
    });
    this.innerRing = new THREE.Mesh(innerGeo, innerMat);
    grp.add(this.innerRing);

    this.beaconGroup = grp;
    this.scene.add(grp);
  }

  _bindUI() {
    if (!this.overlay) return;

    this.paintGrid.innerHTML = '';
    for (const p of CUSTOMS_PAINTS) {
      const btn = document.createElement('button');
      btn.className = 'swatch-btn';
      btn.innerHTML = `<span class="swatch-dot" style="background:${p.hex}"></span><span>${p.name}</span>`;
      btn.onclick = () => this._buyPaint(p);
      this.paintGrid.appendChild(btn);
    }

    this.neonGrid.innerHTML = '';
    for (const n of NEON_COLORS) {
      const btn = document.createElement('button');
      btn.className = 'swatch-btn';
      btn.innerHTML = `<span class="swatch-dot" style="background:${n.swatch}"></span><span>${n.name}</span>`;
      btn.onclick = () => this._buyNeon(n);
      this.neonGrid.appendChild(btn);
    }

    document.getElementById('btn-customs-repair').onclick = () => this._buyRepair();
    document.getElementById('btn-customs-turbo').onclick = () => this._buyUpgrade('turbo', 1200, 'Stage 2 Twin-Turbo installed (+22% Power & Top Speed)!');
    document.getElementById('btn-customs-armour').onclick = () => this._buyUpgrade('armour', 1000, 'Carbon Reinforced Chassis installed (50% less crash damage)!');
    document.getElementById('btn-customs-tyres').onclick = () => this._buyUpgrade('bulletproof', 900, 'Run-Flat Bulletproof Tyres installed (Immune to Police Spike Strips)!');
    const saveBtn = document.getElementById('btn-customs-save');
    if (saveBtn) saveBtn.onclick = () => {
      if (this.onSaveToVault && this.activeVehicle) {
        const res = this.onSaveToVault(this.activeVehicle);
        this._setStatus(res.msg, !res.ok);
      }
    };
    document.getElementById('btn-customs-exit').onclick = () => this.close();
  }

  _setStatus(msg, isError = false) {
    if (!this.statusEl) return;
    this.statusEl.textContent = msg;
    this.statusEl.style.color = isError ? '#f87171' : '#4ade80';
  }

  _refreshUI() {
    if (!this.activeVehicle || !this.activePlayer) return;
    const v = this.activeVehicle;
    this.vehicleTitleEl.textContent = `${v.label.toUpperCase()} — CHASSIS ${Math.round(v.health)}%`;
    this.cashEl.textContent = `£${this.activePlayer.cash.toLocaleString()}`;

    const setOwned = (id, owned, label, cost) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.disabled = owned;
      el.textContent = owned ? `✓ ${label} (INSTALLED)` : `${label} — £${cost.toLocaleString()}`;
    };
    setOwned('btn-customs-turbo', v.upgrades.turbo, 'Stage 2 Twin-Turbo', 1200);
    setOwned('btn-customs-armour', v.upgrades.armour, 'Carbon Crash Armour', 1000);
    setOwned('btn-customs-tyres', v.upgrades.bulletproof, 'Bulletproof Tyres', 900);
  }

  _buyRepair() {
    const v = this.activeVehicle, p = this.activePlayer;
    if (!v || !p) return;
    if (p.cash < 250) { this._setStatus('Insufficient funds — need £250!', true); return; }
    p.cash -= 250;
    this.crashSys.repairVehicle(v);
    this.vm.repairTyresAndFlip(v);
    this.audio.playCollect();
    this._setStatus('Bodywork, glass, engine & all 4 tyres restored to factory mint!');
    this._refreshUI();
  }

  _buyPaint(paint) {
    const v = this.activeVehicle, p = this.activePlayer;
    if (!v || !p) return;
    if (p.cash < 400) { this._setStatus('Insufficient funds — need £400 for respray!', true); return; }
    p.cash -= 400;
    this.vm.resprayVehicle(v, paint.hex);
    this.audio.playSprayPaint();

    let heatMsg = '';
    if (this.worldSys.wantedLevel > 0 && this.worldSys.wantedLevel <= 3) {
      this.worldSys.setWantedLevel(0);
      heatMsg = ' • MET POLICE HEAT CLEARED!';
    }
    this._setStatus(`Sprayed ${paint.name}!${heatMsg}`);
    if (this.onViralPost) {
      this.onViralPost('@SouthKenCustoms', `Fresh ${paint.name} respray rolling out of Exhibition Rd bay on a ${v.label}! 🔥 #SW7Customs`, 420 + Math.floor(Math.random() * 500));
    }
    this._refreshUI();
  }

  _buyNeon(neon) {
    const v = this.activeVehicle, p = this.activePlayer;
    if (!v || !p) return;
    const cost = neon.hex ? 500 : 0;
    if (p.cash < cost) { this._setStatus('Insufficient funds — need £500 for Neon Underglow!', true); return; }
    p.cash -= cost;
    this.vm.setNeonUnderglow(v, neon.hex);
    this.audio.playCollect();
    this._setStatus(neon.hex ? `${neon.name} LED underglow fitted!` : 'Neon underglow removed.');
    this._refreshUI();
  }

  _buyUpgrade(key, cost, msg) {
    const v = this.activeVehicle, p = this.activePlayer;
    if (!v || !p || v.upgrades[key]) return;
    if (p.cash < cost) { this._setStatus(`Insufficient funds — need £${cost.toLocaleString()}!`, true); return; }
    p.cash -= cost;
    v.upgrades[key] = true;
    if (key === 'bulletproof') this.vm.repairTyresAndFlip(v);
    this.audio.playMissionPassed();
    this._setStatus(msg);
    this._refreshUI();
  }

  open(player, vehicle) {
    if (this.isOpen || !vehicle || (vehicle.damage && vehicle.damage.exploded)) return;
    this.isOpen = true;
    this.activePlayer = player;
    this.activeVehicle = vehicle;
    this.orbitAngle = vehicle.rotY + 0.55;

    // Park cleanly centered inside South Ken Customs bay!
    vehicle.pos.set(this.pos.x, this.pos.y, this.pos.z);
    vehicle.vel.set(0, 0, 0);
    vehicle.speed = 0;
    vehicle.rotY = Math.PI * 0.5; // Facing West out toward Exhibition Road!
    vehicle.root.rotation.y = vehicle.rotY;
    this.vm.repairTyresAndFlip(vehicle);

    this._setStatus('Welcome to South Ken Customs! Respray clears up to 3★ Wanted Level.');
    this._refreshUI();
    if (this.overlay) this.overlay.classList.remove('hidden');
  }

  close() {
    if (!this.isOpen) return;
    const v = this.activeVehicle;
    this.isOpen = false;
    this.exitCooldown = 5.0;
    if (this.overlay) this.overlay.classList.add('hidden');
    if (v) {
      // Roll cleanly outside garage mouth onto Exhibition Road edge!
      v.pos.set(this.pos.x - 14.5, this.pos.y, this.pos.z);
      v.vel.set(-5.0, 0, 0);
      v.rotY = Math.PI * 0.5;
      v.root.rotation.y = v.rotY;
    }
    if (this.onBanner) this.onBanner('SOUTH KEN CUSTOMS', 'Freshly tuned & back on Exhibition Road!', 'stunt', 2.2);
  }

  update(dt, time, player, camera) {
    // Animate floor beacon inside the open garage bay
    if (this.ringMesh && this.innerRing) {
      const s = 1.0 + Math.sin(time * 3.8) * 0.08;
      this.ringMesh.scale.setScalar(s);
      this.innerRing.rotation.z = time * 1.4;
      this.beaconGroup.visible = !this.isOpen;
    }

    if (this.exitCooldown > 0) this.exitCooldown -= dt;

    if (this.isOpen && this.activeVehicle) {
      // Smooth GTA Showroom Orbital Camera inside South Ken Customs!
      this.orbitAngle += dt * 0.42;
      const v = this.activeVehicle;
      const r = v.type === 'bus' ? 11.0 : 6.4;
      camera.position.set(
        v.pos.x + Math.cos(this.orbitAngle) * r,
        v.pos.y + (v.type === 'bus' ? 3.8 : 2.1),
        v.pos.z + Math.sin(this.orbitAngle) * r
      );
      camera.lookAt(v.pos.x, v.pos.y + 1.05, v.pos.z);
      return true;
    }

    // Check drive-in trigger (ignore helicopters & bicycles!)
    if (this.exitCooldown <= 0 && player.vehicle && !player.vehicle.spec.isHeli && player.vehicle.type !== 'santander_bike' && !(player.vehicle.damage && player.vehicle.damage.exploded)) {
      const v = player.vehicle;
      const d = Math.hypot(v.pos.x - this.pos.x, v.pos.z - this.pos.z);
      if (d < 6.4 && Math.abs(v.speed) < 16.0) {
        this.open(player, v);
        return true;
      }
    }
    return false;
  }
}
