/**
 * PERSISTENT AUTO-SAVE (localStorage), BUYABLE SW7 PROPERTIES & PERSONAL SAVED GARAGE
 * Automatically saves & restores cash, completed missions, collected crests, best combo,
 * owned properties (generating passive £ income!), wardrobe outfit, and up to 6 tuned Customs cars!
 */

import * as THREE from 'three';

const SAVE_KEY = 'grand_theft_imperial_save_v1';

export class SaveAndPropertyManager {
  constructor(scene, manifest) {
    this.scene = scene;
    this.manifest = manifest;
    this.properties = manifest.properties || [];

    this.ownedProperties = new Set();
    this.savedGarage = []; // [{ type, label, paintHex, neonColor, turbo, armour, bulletproof }]
    this.bestCombo = 0;

    this.incomeTimer = 30.0;
    this.saveTimer = 5.0;
    this.beacons = [];

    this.onIncomePayout = null;
    this._buildPropertyBeacons();
  }

  _buildPropertyBeacons() {
    const ringGeo = new THREE.TorusGeometry(2.2, 0.14, 8, 24);
    ringGeo.rotateX(Math.PI / 2);
    for (const prop of this.properties) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.78 });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.position.set(prop.pos[0], 0.35, prop.pos[2]);
      this.scene.add(mesh);
      this.beacons.push({ prop, mesh, mat });
    }
  }

  loadState(player, worldSys, missionMgr, crashSys) {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (typeof data.cash === 'number') player.cash = data.cash;
      if (typeof data.outfit === 'string') player.setOutfit(data.outfit);
      if (typeof data.wreckCount === 'number') crashSys.wreckCount = data.wreckCount;
      if (typeof data.bestCombo === 'number') this.bestCombo = data.bestCombo;
      if (Array.isArray(data.ownedProperties)) {
        data.ownedProperties.forEach((id) => this.ownedProperties.add(id));
      }
      if (Array.isArray(data.savedGarage)) this.savedGarage = data.savedGarage.slice(0, 6);
      if (Array.isArray(data.completedMissions)) {
        data.completedMissions.forEach((id) => missionMgr.completedIds.add(id));
      }
      if (Array.isArray(data.collectedCrests)) {
        const set = new Set(data.collectedCrests);
        for (const c of worldSys.collectibles) {
          if (set.has(c.id)) { c.collected = true; c.mesh.visible = false; worldSys.collectedCount++; }
        }
      }
      this._refreshBeacons();
      return true;
    } catch {
      return false;
    }
  }

  saveState(player, worldSys, missionMgr, crashSys) {
    try {
      const payload = {
        cash: Math.round(player.cash),
        outfit: player.outfit || 'imperial',
        wreckCount: crashSys.wreckCount || 0,
        bestCombo: this.bestCombo,
        ownedProperties: [...this.ownedProperties],
        savedGarage: this.savedGarage.slice(0, 6),
        completedMissions: [...missionMgr.completedIds],
        collectedCrests: worldSys.collectibles.filter((c) => c.collected).map((c) => c.id),
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }

  resetSave() {
    try { localStorage.removeItem(SAVE_KEY); } catch {}
  }

  _refreshBeacons() {
    for (const b of this.beacons) {
      b.mat.color.setHex(this.ownedProperties.has(b.prop.id) ? 0x38bdf8 : 0x4ade80);
    }
  }

  buyProperty(propId, player) {
    const prop = this.properties.find((p) => p.id === propId);
    if (!prop) return { ok: false, msg: 'Property not found.' };
    if (this.ownedProperties.has(propId)) return { ok: false, msg: `You already own ${prop.name}!` };
    if (player.cash < prop.price) return { ok: false, msg: `Need £${prop.price.toLocaleString()} to buy ${prop.name}!` };
    player.cash -= prop.price;
    this.ownedProperties.add(propId);
    this._refreshBeacons();
    return { ok: true, prop, msg: `Purchased ${prop.name}!` };
  }

  saveVehicleToGarage(v) {
    if (!v || v.spec.isHeli || v.spec.isBike) return false;
    let paintHex = '#003e74';
    if (v.paintMats && v.paintMats[0]) paintHex = '#' + v.paintMats[0].color.getHexString();
    const entry = {
      type: v.type,
      label: v.label,
      paintHex,
      neonColor: v.upgrades.neonColor || null,
      turbo: !!v.upgrades.turbo,
      armour: !!v.upgrades.armour,
      bulletproof: !!v.upgrades.bulletproof,
    };
    // Replace existing slot of same vehicle type or push up to 6
    const idx = this.savedGarage.findIndex((g) => g.type === v.type);
    if (idx >= 0) this.savedGarage[idx] = entry;
    else {
      this.savedGarage.unshift(entry);
      if (this.savedGarage.length > 6) this.savedGarage.pop();
    }
    return true;
  }

  getTotalIncome() {
    let sum = 0;
    for (const p of this.properties) {
      if (this.ownedProperties.has(p.id)) sum += p.income;
    }
    return sum;
  }

  update(dt, time, player, worldSys, missionMgr, crashSys) {
    for (const b of this.beacons) {
      b.mesh.position.y = 0.35 + Math.sin(time * 3.0) * 0.14;
      b.mesh.scale.setScalar(1.0 + Math.sin(time * 3.5) * 0.08);
    }

    // Periodic passive SW7 real-estate income every 30s!
    const inc = this.getTotalIncome();
    if (inc > 0) {
      this.incomeTimer -= dt;
      if (this.incomeTimer <= 0) {
        this.incomeTimer = 30.0;
        player.cash += inc;
        if (this.onIncomePayout) this.onIncomePayout(inc, this.ownedProperties.size);
      }
    }

    // Periodic auto-save every 6s
    this.saveTimer -= dt;
    if (this.saveTimer <= 0) {
      this.saveTimer = 6.0;
      this.saveState(player, worldSys, missionMgr, crashSys);
    }
  }
}
