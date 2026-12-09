/**
 * PHOTOREALISTIC VOLUMETRIC CRASH GRAPHICS & DESTRUCTION ENGINE (60 FPS)
 * Upgrades over polygon FX:
 *  - Soft turbulent radial-alpha Canvas2D billboard Sprite textures for realistic billowing
 *    engine smoke, steam, additive roaring hood flames, fireball bursts & glowing shockwave halos!
 *  - Real-time 3D vertex crumpling + live PAINT-SCRAPE / SCORCH VERTEX COLORS on impact zones
 *    (crumpled fenders visibly scratch down to dark raw metal/charcoal!)
 *  - Continuous undercarriage scrape sparks when driving heavily damaged cars at speed
 *  - Glossy dark leaking oil slick puddles under wrecked/exploding engines
 *  - Zero runtime PointLight shader recompiles (uses single pre-allocated sharedFireLight)
 */

import * as THREE from 'three';

function makeSoftCloudTex(size, stops, lobes = 9) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const cx = size * 0.5, cy = size * 0.5;

  // Multi-lobe turbulent cloud puff so smoke/fire looks organic & billowy, never circular!
  for (let i = 0; i < lobes; i++) {
    const ang = (i / lobes) * Math.PI * 2 + (i % 2) * 0.4;
    const dist = i === 0 ? 0 : size * (0.10 + (i % 3) * 0.06);
    const lx = cx + Math.cos(ang) * dist;
    const ly = cy + Math.sin(ang) * dist;
    const r = size * (i === 0 ? 0.42 : 0.25 + (i % 3) * 0.05);
    const g = ctx.createRadialGradient(lx, ly, r * 0.08, lx, ly, r);
    for (const [stop, col] of stops) g.addColorStop(stop, col);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(lx, ly, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CrashSystem {
  constructor(scene, manifest, audio, sharedFireLight) {
    this.scene = scene;
    this.manifest = manifest;
    this.audio = audio;
    this.sharedFireLight = sharedFireLight;
    this.roadY = manifest.roadY ?? 0.185;

    const texLoader = new THREE.TextureLoader();
    this.crackedGlassTex = texLoader.load('/textures/cracked_glass.png');
    this.crackedGlassTex.colorSpace = THREE.SRGBColorSpace;

    // Procedural photorealistic volumetric Sprite textures!
    this.texSmoke = makeSoftCloudTex(128, [
      [0.0, 'rgba(34, 36, 42, 0.72)'],
      [0.45, 'rgba(28, 30, 36, 0.45)'],
      [0.82, 'rgba(22, 24, 28, 0.14)'],
      [1.0, 'rgba(20, 22, 26, 0.0)'],
    ], 8);
    this.texSteam = makeSoftCloudTex(128, [
      [0.0, 'rgba(232, 238, 245, 0.48)'],
      [0.5, 'rgba(218, 226, 236, 0.22)'],
      [1.0, 'rgba(210, 220, 232, 0.0)'],
    ], 7);
    this.texFire = makeSoftCloudTex(128, [
      [0.0, 'rgba(255, 252, 215, 0.96)'],
      [0.28, 'rgba(255, 165, 38, 0.82)'],
      [0.62, 'rgba(225, 58, 12, 0.44)'],
      [1.0, 'rgba(140, 14, 0, 0.0)'],
    ], 7);
    this.texGlow = makeSoftCloudTex(128, [
      [0.0, 'rgba(255, 245, 200, 1.0)'],
      [0.25, 'rgba(255, 155, 45, 0.72)'],
      [0.65, 'rgba(255, 65, 10, 0.18)'],
      [1.0, 'rgba(255, 30, 0, 0.0)'],
    ], 1);

    // Shared Sprite materials (ZERO per-particle allocation / ZERO GC pauses!)
    this.matSmokeBlack = new THREE.SpriteMaterial({ map: this.texSmoke, transparent: true, depthWrite: false, color: 0x3a3d45 });
    this.matSmokeDark  = new THREE.SpriteMaterial({ map: this.texSmoke, transparent: true, depthWrite: false, color: 0x6c727f });
    this.matSteamWhite = new THREE.SpriteMaterial({ map: this.texSteam, transparent: true, depthWrite: false });
    this.matFireAdd    = new THREE.SpriteMaterial({ map: this.texFire, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.matGlowAdd    = new THREE.SpriteMaterial({ map: this.texGlow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.matCharred    = new THREE.MeshStandardMaterial({ color: 0x161518, roughness: 0.92, metalness: 0.24 });

    // Sharp sparkling glass shards & elongated incandescent sparks
    this.shardGeo = new THREE.TetrahedronGeometry(0.11, 0);
    this.shardMat = new THREE.MeshStandardMaterial({
      color: 0xdcf2ff, emissive: 0x6eaee0, emissiveIntensity: 0.45, roughness: 0.04, metalness: 0.42, transparent: true, opacity: 0.88,
    });
    this.sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.56);
    this.sparkMat = new THREE.MeshBasicMaterial({ color: 0xffe07a });
    this.emberGeo = new THREE.BoxGeometry(0.13, 0.13, 0.13);
    this.emberMat = new THREE.MeshBasicMaterial({ color: 0xff8222 });

    // Scorch blast crater & glossy leaking oil slick decals
    this.scorchGeo = new THREE.CircleGeometry(4.0, 18);
    this.scorchGeo.rotateX(-Math.PI / 2);
    this.scorchMat = new THREE.MeshBasicMaterial({
      map: this.texSmoke, color: 0x050507, transparent: true, opacity: 0.86, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
    });
    this.oilMat = new THREE.MeshStandardMaterial({
      color: 0x080a10, roughness: 0.05, metalness: 0.65, transparent: true, opacity: 0.78, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    });

    this.flyingDebris = [];
    this.fxParticles = [];
    this.scorchDecals = [];
    this.fuelPools = [];
    this.destructibles = [];
    this.explosionFlash = { pos: new THREE.Vector3(), life: 0, maxLife: 0.72 };

    this.cameraTrauma = 0;
    this.chromaticPulse = 0;
    this.impactSlowMoTimer = 0;
    this.impactVignette = 0;
    this.wreckCount = 0;
    this.onVehicleExploded = null;

    this._spawnDestructibleProps();
  }

  _spawnDestructibleProps() {
    const bollardGeo = new THREE.CylinderGeometry(0.11, 0.13, 1.05, 8);
    const bollardMat = new THREE.MeshStandardMaterial({ color: 0x262a33, roughness: 0.30, metalness: 0.88 });
    const barrierGeo = new THREE.BoxGeometry(2.2, 0.95, 0.22);
    const barrierMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.52 });
    const barrelGeo = new THREE.CylinderGeometry(0.34, 0.36, 0.96, 10);
    const barrelMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.44 });

    for (const d of this.manifest.destructibles || []) {
      const geo = d.kind === 'bollard' ? bollardGeo : d.kind === 'barrier' ? barrierGeo : barrelGeo;
      const mat = d.kind === 'bollard' ? bollardMat : d.kind === 'barrier' ? barrierMat : barrelMat;
      const m = new THREE.Mesh(geo, mat);
      m.position.set(d.pos[0], this.roadY + 0.5, d.pos[2]);
      m.castShadow = false;
      m.receiveShadow = true;
      this.scene.add(m);
      this.destructibles.push({ kind: d.kind, mesh: m, x: d.pos[0], z: d.pos[2], intact: true, respawnTimer: 0 });
    }
  }

  registerVehicle(v) {
    v.damage = {
      chassisMeshes: [],
      parts: {},
      detached: new Set(),
      bent: new Set(),
      hinged: {},       // Loose flapping hood/doors swinging dynamically with turn/speed inertia!
      windshieldState: 0,
      headlightDead: { L: false, R: false },
      onFire: false,
      exploded: false,
      hasOilSlick: false,
      smokeTimer: 0,
      fireTimer: 0,
      scrapeSparkTimer: 0,
      dentCount: 0,
    };

    v.root.traverse((obj) => {
      if (obj.name.startsWith('part_') || obj.name.startsWith('lightbar_')) {
        const baseName = obj.name.replace(/\.\d+$/, '');
        v.damage.parts[baseName] = obj;
        if (baseName === 'part_windshield' && obj.isMesh) {
          obj.material = Array.isArray(obj.material) ? obj.material.map((m) => m.clone()) : obj.material.clone();
        }
        if (baseName.startsWith('part_headlight_') && obj.isMesh) {
          obj.material = Array.isArray(obj.material) ? obj.material.map((m) => m.clone()) : obj.material.clone();
        }
      }
      if (obj.isMesh && (obj.name.includes('chassis_deformable') || (obj.parent && obj.parent.name.includes('chassis_deformable')))) {
        obj.geometry = obj.geometry.clone();
        const pos = obj.geometry.attributes.position;
        obj.userData.origPos = new Float32Array(pos.array);

        // Attach live Paint-Scrape / Scorch Vertex Color buffer (starts pure white 1,1,1)!
        const cols = new Float32Array(pos.count * 3);
        cols.fill(1.0);
        obj.geometry.setAttribute('color', new THREE.BufferAttribute(cols, 3));
        const enableVC = (m) => {
          const cm = m.clone();
          cm.vertexColors = true;
          return cm;
        };
        obj.material = Array.isArray(obj.material) ? obj.material.map(enableVC) : enableVC(obj.material);
        v.damage.chassisMeshes.push(obj);
      }
    });
  }

  handleImpact(v, worldHitPos, worldNormal, impactSpeed, isPlayerInvolved = false) {
    if (!v || !v.damage || impactSpeed < 4.5) return;
    const dmg = v.damage;

    const severity = THREE.MathUtils.clamp((impactSpeed - 4.0) / 22.0, 0.08, 1.5);
    const hpLoss = impactSpeed * (v.type === 'bus' ? 0.55 : 1.45);
    if (!dmg.exploded) v.health = Math.max(0, v.health - hpLoss);

    const invMat = new THREE.Matrix4().copy(v.root.matrixWorld).invert();
    const localHit = worldHitPos.clone().applyMatrix4(invMat);
    const localNorm = worldNormal.clone().transformDirection(invMat).normalize();

    // Real-time 3D vertex crumpling + live paint-scrape metallic scuffing!
    this._crumpleAndScrapeChassis(v, localHit, localNorm, severity);

    // Bright incandescent spark shower + glowing impact flash sprite!
    const sparkCount = Math.min(20, Math.floor(7 + impactSpeed * 0.65));
    this.spawnSparks(worldHitPos.x, Math.max(this.roadY + 0.35, worldHitPos.y), worldHitPos.z,
      worldNormal.x, worldNormal.z, sparkCount);
    if (impactSpeed > 11.0) {
      this._spawnFlashSprite(worldHitPos.x, Math.max(this.roadY + 0.5, worldHitPos.y), worldHitPos.z, 2.2 + severity * 1.8, 0.14);
    }

    const hitFront = localHit.z < -0.35;
    const hitRear = localHit.z > 0.35;
    const hitLeft = localHit.x < -0.35;
    const hitRight = localHit.x > 0.35;

    if (hitFront && impactSpeed > 8.5) {
      if (impactSpeed > 12.5 || dmg.bent.has('part_bumper_F')) this._detachPart(v, 'part_bumper_F', worldNormal, impactSpeed);
      else this._bendPart(v, 'part_bumper_F', 0.14, (Math.random() - 0.5) * 0.25, -0.18);

      if ((hitLeft || Math.abs(localHit.x) < 0.6) && !dmg.headlightDead.L) this._shatterHeadlight(v, 'L', worldHitPos);
      if ((hitRight || Math.abs(localHit.x) < 0.6) && !dmg.headlightDead.R) this._shatterHeadlight(v, 'R', worldHitPos);

      if (impactSpeed > 15.0 || v.health < 55) {
        if (dmg.bent.has('part_hood') || impactSpeed > 22.0) {
          this._detachPart(v, 'part_hood', new THREE.Vector3(0, 1, 0).add(worldNormal), impactSpeed * 1.1);
        } else {
          this._unlatchPart(v, 'part_hood', 'x', 0.06, 0.92, 0.28);
        }
      }
      if (impactSpeed > 14.0 || v.health < 60) this._damageWindshield(v, impactSpeed > 23.0 || v.health < 35);
    }

    if (hitRear && impactSpeed > 9.5) {
      if (impactSpeed > 13.5 || dmg.bent.has('part_bumper_R')) this._detachPart(v, 'part_bumper_R', worldNormal, impactSpeed);
      else this._bendPart(v, 'part_bumper_R', -0.16, 0.12, -0.12);
      if (impactSpeed > 15.0) this._detachPart(v, 'part_spoiler', new THREE.Vector3(0, 1.2, 0), impactSpeed * 0.9);
    }

    if (hitLeft && impactSpeed > 10.5) {
      if (dmg.bent.has('part_door_L') || impactSpeed > 18.0) this._detachPart(v, 'part_door_L', worldNormal, impactSpeed);
      else this._unlatchPart(v, 'part_door_L', 'y', -0.95, 0.0, -0.35);
      // Heavy lateral smash bends wheel axle camber!
      if (impactSpeed > 17.0 && v.wheelCamber) {
        const wk = localHit.z < 0 ? 'FL' : 'RL';
        v.wheelCamber[wk] = 0.28;
      }
    }
    if (hitRight && impactSpeed > 10.5) {
      if (dmg.bent.has('part_door_R') || impactSpeed > 18.0) this._detachPart(v, 'part_door_R', worldNormal, impactSpeed);
      else this._unlatchPart(v, 'part_door_R', 'y', 0.0, 0.95, 0.35);
      if (impactSpeed > 17.0 && v.wheelCamber) {
        const wk = localHit.z < 0 ? 'FR' : 'RR';
        v.wheelCamber[wk] = -0.28;
      }
    }

    if (v.type === 'police' && impactSpeed > 19.0) {
      this._detachPart(v, 'lightbar_blue', new THREE.Vector3(-0.3, 1.4, 0), impactSpeed);
      this._detachPart(v, 'lightbar_red', new THREE.Vector3(0.3, 1.4, 0), impactSpeed);
    }

    if (isPlayerInvolved) {
      if (impactSpeed > 11.0) this.cameraTrauma = Math.min(0.55, this.cameraTrauma + severity * 0.28);
      this.chromaticPulse = Math.min(0.45, this.chromaticPulse + severity * 0.35);
      this.impactVignette = Math.min(0.45, this.impactVignette + severity * 0.32);
      if (impactSpeed > 26.0) this.impactSlowMoTimer = Math.max(this.impactSlowMoTimer, 0.16);
    }

    this.audio.playCrash(Math.min(1.0, severity), impactSpeed > 14.0);

    // Leak glossy oil slick puddle once engine integrity drops below 35%!
    if (v.health < 35 && !dmg.hasOilSlick) {
      dmg.hasOilSlick = true;
      this._stampOilSlick(v.pos.x, v.pos.z, 1.4);
    }

    if (!dmg.exploded) {
      if (v.health <= 0) this.explodeVehicle(v);
      else if (v.health < 25 && !dmg.onFire) dmg.onFire = true;
    }
  }

  _crumpleAndScrapeChassis(v, localHit, localNorm, severity) {
    const radius = 0.98 + severity * 0.72;
    const maxPush = Math.min(0.46, 0.14 + severity * 0.26);
    v.damage.dentCount++;

    for (const mesh of v.damage.chassisMeshes) {
      const pos = mesh.geometry.attributes.position;
      const col = mesh.geometry.attributes.color;
      const orig = mesh.userData.origPos;
      let dirty = false;

      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        const dist = Math.hypot(vx - localHit.x, vy - localHit.y, vz - localHit.z);
        if (dist < radius) {
          const falloff = 1.0 - dist / radius;
          const k = falloff * falloff * maxPush;
          const crease = Math.sin(vx * 14.3 + vz * 11.7) * 0.045 * falloff * severity;
          const nx = vx + localNorm.x * k + crease;
          const ny = Math.max(0.22, vy + (localNorm.y * 0.35 + 0.18 * falloff) * k);
          const nz = vz + localNorm.z * k - crease * 0.5;
          if (Math.hypot(nx - orig[i * 3], ny - orig[i * 3 + 1], nz - orig[i * 3 + 2]) < 0.68) {
            pos.setXYZ(i, nx, ny, nz);
            dirty = true;
          }
          // Paint-scrape & scorch darkening on impacted sheet metal!
          if (col) {
            const scrape = falloff * Math.min(0.82, 0.38 + severity * 0.42);
            const r = Math.max(0.18, col.getX(i) * (1.0 - scrape * 0.78));
            const g = Math.max(0.17, col.getY(i) * (1.0 - scrape * 0.80));
            const b = Math.max(0.16, col.getZ(i) * (1.0 - scrape * 0.82));
            col.setXYZ(i, r, g, b);
          }
        }
      }
      if (dirty) {
        pos.needsUpdate = true;
        if (col) col.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
      }
    }
  }

  _bendPart(v, partName, rx, ry, rz) {
    const part = v.damage.parts[partName];
    if (!part || v.damage.detached.has(partName)) return;
    v.damage.bent.add(partName);
    part.rotation.x += rx; part.rotation.y += ry; part.rotation.z += rz;
  }

  _unlatchPart(v, partName, axis, minAng, maxAng, initAng) {
    const part = v.damage.parts[partName];
    if (!part || v.damage.detached.has(partName)) return;
    v.damage.bent.add(partName);
    v.damage.hinged[partName] = { part, axis, minAng, maxAng, ang: initAng, vel: (initAng >= 0 ? 1 : -1) * 2.2 };
  }

  _detachPart(v, partName, worldNormal, impactSpeed) {
    const part = v.damage.parts[partName];
    if (!part || v.damage.detached.has(partName)) return;
    v.damage.detached.add(partName);

    part.updateWorldMatrix(true, false);
    const wp = new THREE.Vector3(), wq = new THREE.Quaternion(), ws = new THREE.Vector3();
    part.matrixWorld.decompose(wp, wq, ws);
    part.parent.remove(part);
    part.position.copy(wp); part.quaternion.copy(wq); part.scale.copy(ws);
    this.scene.add(part);

    const launch = Math.min(24, 5.5 + impactSpeed * 0.55);
    this.flyingDebris.push({
      mesh: part,
      vel: new THREE.Vector3(
        v.vel.x * 0.65 + worldNormal.x * launch + (Math.random() - 0.5) * 6,
        3.5 + Math.random() * 5.5 + impactSpeed * 0.14,
        v.vel.z * 0.65 + worldNormal.z * launch + (Math.random() - 0.5) * 6
      ),
      angVel: new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14),
      life: 14.0, bounces: 0, isMetal: true,
    });
  }

  _shatterHeadlight(v, side, worldHitPos) {
    v.damage.headlightDead[side] = true;
    const part = v.damage.parts[`part_headlight_${side}`];
    if (part && part.isMesh) {
      const m = Array.isArray(part.material) ? part.material[0] : part.material;
      if (m) { m.emissiveIntensity = 0; m.color.setHex(0x16181c); }
    }
    this._spawnGlassShards(worldHitPos.x, worldHitPos.y + 0.2, worldHitPos.z, 7);
  }

  _damageWindshield(v, shatterNow) {
    const ws = v.damage.parts['part_windshield'];
    if (!ws || v.damage.windshieldState >= 2) return;
    ws.updateWorldMatrix(true, false);
    const wp = new THREE.Vector3().setFromMatrixPosition(ws.matrixWorld);
    if (shatterNow || v.damage.windshieldState === 1) {
      v.damage.windshieldState = 2;
      ws.visible = false;
      this._spawnGlassShards(wp.x, wp.y, wp.z, 18);
      this.audio.playGlassShatter();
    } else {
      v.damage.windshieldState = 1;
      const mats = Array.isArray(ws.material) ? ws.material : [ws.material];
      for (const m of mats) {
        m.map = this.crackedGlassTex; m.transparent = true; m.opacity = 0.92; m.roughness = 0.25; m.color.setHex(0xffffff); m.needsUpdate = true;
      }
      this._spawnGlassShards(wp.x, wp.y, wp.z, 8);
      this.audio.playGlassShatter();
    }
  }

  _stampOilSlick(x, z, scale = 1.0) {
    const oil = new THREE.Mesh(this.scorchGeo, this.oilMat);
    oil.position.set(x, this.roadY + 0.022, z);
    oil.scale.setScalar(scale * 0.45);
    this.scene.add(oil);
    this.scorchDecals.push(oil);
    this.fuelPools.push({ x, z, radius: 3.2 * scale, burning: false, burnLife: 11.0, fireTimer: 0 });
    if (this.fuelPools.length > 10) this.fuelPools.shift();
    if (this.scorchDecals.length > 22) this.scene.remove(this.scorchDecals.shift());
  }

  _spawnFlashSprite(x, y, z, scale, life) {
    const sp = new THREE.Sprite(this.matGlowAdd);
    sp.position.set(x, y, z);
    sp.scale.setScalar(scale);
    this.scene.add(sp);
    this.fxParticles.push({ mesh: sp, vx: 0, vy: 1.5, vz: 0, life, maxLife: life, kind: 'flash', baseScale: scale });
  }

  explodeVehicle(v, allVehicles = []) {
    if (!v || !v.damage || v.damage.exploded) return;
    const dmg = v.damage;
    dmg.exploded = true;
    dmg.onFire = true;
    v.health = 0;
    v.sirenOn = false;
    this.wreckCount++;

    const p = v.pos.clone();
    this.audio.playExplosion();

    v.grounded = false;
    v.vy = Math.max(v.vy, v.type === 'bus' ? 4.5 : 8.8);
    v.vel.x += (Math.random() - 0.5) * 6;
    v.vel.z += (Math.random() - 0.5) * 6;

    for (const pname of ['part_hood', 'part_bumper_F', 'part_bumper_R', 'part_door_L', 'part_door_R',
                         'part_spoiler', 'lightbar_blue', 'lightbar_red']) {
      if (!dmg.detached.has(pname)) {
        const dir = new THREE.Vector3(Math.random() - 0.5, 0.9 + Math.random() * 0.6, Math.random() - 0.5).normalize();
        this._detachPart(v, pname, dir, 30);
      }
    }
    this._damageWindshield(v, true);

    v.root.traverse((obj) => {
      if (obj.isMesh && obj !== v.aoMesh) obj.material = this.matCharred;
    });

    // Soft ragged soot crater + glossy oil spill!
    const scorch = new THREE.Mesh(this.scorchGeo, this.scorchMat);
    scorch.position.set(p.x, this.roadY + 0.032, p.z);
    scorch.scale.setScalar(v.type === 'bus' ? 2.1 : 1.35);
    this.scene.add(scorch);
    this.scorchDecals.push(scorch);
    if (this.scorchDecals.length > 22) this.scene.remove(this.scorchDecals.shift());

    // Blinding incandescent explosion core flash!
    this._spawnFlashSprite(p.x, p.y + 2.0, p.z, 18.0, 0.36);

    // 18 Volumetric Additive Fireball Billboards (ZERO hard polygon edges!)
    for (let i = 0; i < 18; i++) {
      const sp = new THREE.Sprite(this.matFireAdd);
      const sc = 3.2 + Math.random() * 3.8;
      sp.position.set(p.x + (Math.random() - 0.5) * 2.8, p.y + 0.9 + Math.random() * 1.6, p.z + (Math.random() - 0.5) * 2.8);
      sp.scale.setScalar(sc);
      this.scene.add(sp);
      const ang = Math.random() * Math.PI * 2, spd = 2.2 + Math.random() * 8.5;
      this.fxParticles.push({
        mesh: sp, vx: Math.cos(ang) * spd, vy: 5.0 + Math.random() * 9.5, vz: Math.sin(ang) * spd,
        life: 0.72 + Math.random() * 0.45, maxLife: 1.17, kind: 'fireball', baseScale: sc,
      });
    }

    // 14 Billowing Turbulent Dark Mushroom Smoke Clouds!
    for (let i = 0; i < 14; i++) {
      const sp = new THREE.Sprite(this.matSmokeBlack);
      const sc = 4.2 + Math.random() * 4.0;
      sp.position.set(p.x + (Math.random() - 0.5) * 3.5, p.y + 1.6 + Math.random() * 2.2, p.z + (Math.random() - 0.5) * 3.5);
      sp.scale.setScalar(sc);
      this.scene.add(sp);
      this.fxParticles.push({
        mesh: sp, vx: (Math.random() - 0.5) * 4.2, vy: 4.8 + Math.random() * 6.0, vz: (Math.random() - 0.5) * 4.2,
        life: 2.0 + Math.random() * 1.2, maxLife: 3.2, kind: 'plume', baseScale: sc,
      });
    }

    // 20 Glowing Molten Embers flying skyward!
    for (let i = 0; i < 20; i++) {
      const em = new THREE.Mesh(this.emberGeo, this.emberMat);
      em.position.set(p.x, p.y + 1.2, p.z);
      this.scene.add(em);
      const ang = Math.random() * Math.PI * 2, spd = 6 + Math.random() * 16;
      this.fxParticles.push({
        mesh: em, vx: Math.cos(ang) * spd, vy: 8 + Math.random() * 14, vz: Math.sin(ang) * spd,
        life: 0.9 + Math.random() * 0.7, maxLife: 1.6, kind: 'ember', baseScale: 1.0,
      });
    }

    this.explosionFlash.pos.set(p.x, p.y + 3.4, p.z);
    this.explosionFlash.life = 0.72;

    for (const other of allVehicles) {
      if (other === v) continue;
      const dx = other.pos.x - p.x, dz = other.pos.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 18 && dist > 0.1) {
        const force = (1.0 - dist / 18) * 18;
        other.vel.x += (dx / dist) * force; other.vel.z += (dz / dist) * force;
        other.vy = Math.max(other.vy, (1.0 - dist / 18) * 5.0);
        other.grounded = false;
        other.health = Math.max(0, other.health - (1.0 - dist / 18) * 45);
      }
    }

    if (v.isPlayer) {
      this.cameraTrauma = 0.65;
      this.chromaticPulse = 0.50;
      this.impactVignette = 0.55;
      this.impactSlowMoTimer = 0.22;
    } else {
      this.cameraTrauma = Math.max(this.cameraTrauma, 0.32);
    }
    if (this.onVehicleExploded) this.onVehicleExploded(v);
  }

  repairVehicle(v) {
    if (!v || !v.damage) return;
    v.health = 100;
    v.damage.onFire = false;
    v.damage.exploded = false;
    v.damage.hasOilSlick = false;
    v.damage.windshieldState = 0;
    v.damage.headlightDead = { L: false, R: false };
    v.damage.bent.clear();
    for (const h of Object.values(v.damage.hinged || {})) {
      if (h.part) h.part.rotation.set(0, 0, 0);
    }
    v.damage.hinged = {};
    for (const mesh of v.damage.chassisMeshes) {
      if (mesh.userData.origPos) {
        mesh.geometry.attributes.position.array.set(mesh.userData.origPos);
        mesh.geometry.attributes.position.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
      }
      const col = mesh.geometry.attributes.color;
      if (col) {
        col.array.fill(1.0);
        col.needsUpdate = true;
      }
    }
  }

  spawnSparks(x, y, z, nx, nz, count = 10) {
    // Sparks ignite any nearby leaking street petrol/oil slick!!
    for (const pool of this.fuelPools) {
      if (!pool.burning && (pool.x - x) ** 2 + (pool.z - z) ** 2 < (pool.radius + 2.2) ** 2) {
        pool.burning = true;
        this._spawnFlashSprite(pool.x, this.roadY + 0.8, pool.z, 5.5, 0.24);
      }
    }
    for (let i = 0; i < count; i++) {
      if (this.fxParticles.length > 140) break;
      const m = new THREE.Mesh(this.sparkGeo, this.sparkMat);
      m.position.set(x, y, z);
      const vx = nx * (3 + Math.random() * 8) + (Math.random() - 0.5) * 10;
      const vy = 3.5 + Math.random() * 7.5;
      const vz = nz * (3 + Math.random() * 8) + (Math.random() - 0.5) * 10;
      m.lookAt(x + vx, y + vy, z + vz);
      this.scene.add(m);
      this.fxParticles.push({ mesh: m, vx, vy, vz, life: 0.38 + Math.random() * 0.22, maxLife: 0.60, kind: 'spark', baseScale: 1.0 });
    }
  }

  _spawnGlassShards(x, y, z, count = 14) {
    for (let i = 0; i < count; i++) {
      if (this.fxParticles.length > 150) break;
      const m = new THREE.Mesh(this.shardGeo, this.shardMat);
      m.position.set(x + (Math.random() - 0.5) * 0.9, y + (Math.random() - 0.5) * 0.3, z + (Math.random() - 0.5) * 0.5);
      m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      this.scene.add(m);
      this.fxParticles.push({
        mesh: m, vx: (Math.random() - 0.5) * 11, vy: 3.0 + Math.random() * 6.5, vz: (Math.random() - 0.5) * 11,
        life: 0.95 + Math.random() * 0.4, maxLife: 1.35, kind: 'glass', baseScale: 1.0,
      });
    }
  }

  checkDestructibles(vehicles, focusPos) {
    for (const d of this.destructibles) {
      if (!d.intact) continue;
      if ((d.x - focusPos.x) ** 2 + (d.z - focusPos.z) ** 2 > 140 * 140) continue;
      for (const v of vehicles) {
        const spd2 = v.vel.x * v.vel.x + v.vel.z * v.vel.z;
        if (spd2 < 4.5) continue;
        const dx = d.x - v.pos.x, dz = d.z - v.pos.z;
        const hitR = v.spec.halfW + 0.65;
        if (dx * dx + dz * dz < hitR * hitR) {
          d.intact = false;
          d.respawnTimer = 45.0;
          const clone = d.mesh.clone(false);
          clone.position.copy(d.mesh.position);
          d.mesh.visible = false;
          this.scene.add(clone);
          const spd = Math.sqrt(spd2);
          this.flyingDebris.push({
            mesh: clone,
            vel: new THREE.Vector3(v.vel.x * 1.25 + (Math.random() - 0.5) * 5, 4.5 + Math.min(10, spd * 0.32), v.vel.z * 1.25 + (Math.random() - 0.5) * 5),
            angVel: new THREE.Vector3((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18),
            life: 10.0, bounces: 0, isMetal: d.kind === 'bollard',
          });
          this.spawnSparks(d.x, this.roadY + 0.6, d.z, 0, 0, d.kind === 'bollard' ? 7 : 4);
          if (v.isPlayer) {
            this.audio.playCrash(0.28, false);
          }
          break;
        }
      }
    }
  }

  update(dt, rawDt, time, vehicles, focusPos) {
    this.cameraTrauma = Math.max(0, this.cameraTrauma - rawDt * 3.2);
    this.chromaticPulse = Math.max(0, this.chromaticPulse - rawDt * 3.0);
    this.impactVignette = Math.max(0, this.impactVignette - rawDt * 2.8);
    if (this.impactSlowMoTimer > 0) this.impactSlowMoTimer = Math.max(0, this.impactSlowMoTimer - rawDt);

    this.checkDestructibles(vehicles, focusPos);
    for (const d of this.destructibles) {
      if (!d.intact) {
        d.respawnTimer -= dt;
        if (d.respawnTimer <= 0) { d.intact = true; d.mesh.visible = true; }
      }
    }

    let nearestFirePos = null;
    let nearestFireD2 = Infinity;

    // Update roaring ignited street fuel/oil slicks!
    for (let i = this.fuelPools.length - 1; i >= 0; i--) {
      const fp = this.fuelPools[i];
      if (!fp.burning) continue;
      fp.burnLife -= dt;
      if (fp.burnLife <= 0) { this.fuelPools.splice(i, 1); continue; }
      const d2f = (fp.x - focusPos.x) ** 2 + (fp.z - focusPos.z) ** 2;
      if (d2f < nearestFireD2) {
        nearestFireD2 = d2f;
        nearestFirePos = { x: fp.x, y: this.roadY + 0.8, z: fp.z, exploded: false };
      }
      fp.fireTimer += dt;
      if (fp.fireTimer >= 0.08 && this.fxParticles.length < 145) {
        fp.fireTimer = 0;
        const sp = new THREE.Sprite(this.matFireAdd);
        const sc = 1.6 + Math.random() * 1.1;
        sp.position.set(fp.x + (Math.random() - 0.5) * 2.2, this.roadY + 0.35, fp.z + (Math.random() - 0.5) * 2.2);
        sp.scale.setScalar(sc);
        this.scene.add(sp);
        this.fxParticles.push({
          mesh: sp, vx: (Math.random() - 0.5) * 1.0, vy: 2.8 + Math.random() * 1.8, vz: (Math.random() - 0.5) * 1.0,
          life: 0.42, maxLife: 0.42, kind: 'flame', baseScale: sc,
        });
      }
    }

    for (const v of vehicles) {
      const dmg = v.damage;
      if (!dmg) continue;

      // Animate loose unlatched hinged hood & doors flapping realistically with speed & cornering!
      for (const [pname, h] of Object.entries(dmg.hinged || {})) {
        if (dmg.detached.has(pname) || !h.part) continue;
        if (pname === 'part_hood') {
          const windForce = Math.abs(v.speed) * 0.24 - 2.6;
          h.vel += (windForce - h.vel * 2.4) * dt;
        } else {
          const swingForce = (pname === 'part_door_L' ? -1 : 1) * ((v.latAccel || 0) * 0.45 + Math.sin(time * 7) * 0.4);
          h.vel += (swingForce - h.ang * 3.0 - h.vel * 2.2) * dt;
        }
        h.ang += h.vel * dt;
        if (h.ang < h.minAng) { h.ang = h.minAng; h.vel = -h.vel * 0.35; }
        if (h.ang > h.maxAng) { h.ang = h.maxAng; h.vel = -h.vel * 0.35; }
        h.part.rotation[h.axis] = h.ang;
      }

      if (dmg.onFire && !dmg.exploded) {
        v.health = Math.max(0, v.health - dt * 5.8);
        if (v.health <= 0) { this.explodeVehicle(v, vehicles); continue; }
      }

      const d2p = (v.pos.x - focusPos.x) ** 2 + (v.pos.z - focusPos.z) ** 2;
      if (d2p > 175 * 175) continue;

      const fwdX = -Math.sin(v.rotY), fwdZ = -Math.cos(v.rotY);
      const hoodX = v.pos.x + fwdX * (v.spec.halfL * 0.62);
      const hoodZ = v.pos.z + fwdZ * (v.spec.halfL * 0.62);
      const hoodY = v.pos.y + (v.type === 'bus' ? 1.85 : 0.96);

      if (dmg.onFire && d2p < nearestFireD2) {
        nearestFireD2 = d2p;
        nearestFirePos = { x: hoodX, y: hoodY + 0.6, z: hoodZ, exploded: dmg.exploded };
      }

      // Undercarriage metallic scrape sparks when driving a heavily busted car at speed!
      if (v.health < 42 && !dmg.exploded && Math.abs(v.speed) > 10 && v.grounded) {
        dmg.scrapeSparkTimer += dt;
        if (dmg.scrapeSparkTimer >= 0.14) {
          dmg.scrapeSparkTimer = 0;
          this.spawnSparks(hoodX, this.roadY + 0.14, hoodZ, -fwdX, -fwdZ, 3);
        }
      }

      // Soft volumetric steam & billowing dark engine smoke sprites!
      if (v.health < 72 || dmg.exploded) {
        dmg.smokeTimer += dt;
        const rate = dmg.onFire ? 0.085 : v.health < 45 ? 0.11 : 0.17;
        if (dmg.smokeTimer >= rate && this.fxParticles.length < 130) {
          dmg.smokeTimer = 0;
          const mat = dmg.exploded ? this.matSmokeBlack : v.health < 48 ? this.matSmokeDark : this.matSteamWhite;
          const sp = new THREE.Sprite(mat);
          const sc = (dmg.exploded ? 2.2 : 1.45) + Math.random() * 0.95;
          sp.position.set(hoodX + (Math.random() - 0.5) * 0.6, hoodY + 0.25, hoodZ + (Math.random() - 0.5) * 0.6);
          sp.scale.setScalar(sc);
          this.scene.add(sp);
          this.fxParticles.push({
            mesh: sp, vx: v.vel.x * 0.22 + (Math.random() - 0.5) * 1.4, vy: 2.6 + Math.random() * 2.2,
            vz: v.vel.z * 0.22 + (Math.random() - 0.5) * 1.4, life: 1.25, maxLife: 1.25, kind: 'plume', baseScale: sc,
          });
        }
      }

      // Volumetric roaring additive flame tongues on burning hood!
      if (dmg.onFire) {
        dmg.fireTimer += dt;
        if (dmg.fireTimer >= 0.065 && this.fxParticles.length < 140) {
          dmg.fireTimer = 0;
          const sp = new THREE.Sprite(this.matFireAdd);
          const sc = (dmg.exploded ? 1.7 : 2.1) + Math.random() * 1.0;
          sp.position.set(hoodX + (Math.random() - 0.5) * 0.75, hoodY + 0.2, hoodZ + (Math.random() - 0.5) * 0.75);
          sp.scale.setScalar(sc);
          this.scene.add(sp);
          this.fxParticles.push({
            mesh: sp, vx: v.vel.x * 0.28 + (Math.random() - 0.5) * 1.4, vy: 3.6 + Math.random() * 2.8,
            vz: v.vel.z * 0.28 + (Math.random() - 0.5) * 1.4, life: 0.42, maxLife: 0.42, kind: 'flame', baseScale: sc,
          });
        }
      }
    }

    if (this.sharedFireLight) {
      if (this.explosionFlash.life > 0) {
        this.explosionFlash.life -= rawDt;
        const t = Math.max(0, this.explosionFlash.life / this.explosionFlash.maxLife);
        this.sharedFireLight.position.copy(this.explosionFlash.pos);
        this.sharedFireLight.intensity = 185 * t * t;
      } else if (nearestFirePos) {
        this.sharedFireLight.position.set(nearestFirePos.x, nearestFirePos.y, nearestFirePos.z);
        this.sharedFireLight.intensity = (nearestFirePos.exploded ? 16 : 36) + Math.sin(time * 32) * 12;
      } else {
        this.sharedFireLight.intensity = 0;
      }
    }

    for (let i = this.flyingDebris.length - 1; i >= 0; i--) {
      const d = this.flyingDebris[i];
      d.life -= dt;
      if (d.life <= 0) { this.scene.remove(d.mesh); this.flyingDebris.splice(i, 1); continue; }
      d.vel.y -= 24.0 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += d.angVel.x * dt;
      d.mesh.rotation.y += d.angVel.y * dt;
      d.mesh.rotation.z += d.angVel.z * dt;
      if (d.mesh.position.y < this.roadY + 0.16) {
        d.mesh.position.y = this.roadY + 0.16;
        if (Math.abs(d.vel.y) > 2.2) {
          d.vel.y = -d.vel.y * 0.42; d.vel.x *= 0.72; d.vel.z *= 0.72; d.angVel.multiplyScalar(0.65); d.bounces++;
          if (d.isMetal && d.bounces <= 2) this.spawnSparks(d.mesh.position.x, this.roadY + 0.2, d.mesh.position.z, 0, 0, 4);
        } else {
          d.vel.y = 0; d.vel.x *= Math.exp(-5.0 * dt); d.vel.z *= Math.exp(-5.0 * dt); d.angVel.multiplyScalar(Math.exp(-6.0 * dt));
        }
      }
    }

    for (let i = this.fxParticles.length - 1; i >= 0; i--) {
      const p = this.fxParticles[i];
      p.life -= dt;
      if (p.life <= 0) { this.scene.remove(p.mesh); this.fxParticles.splice(i, 1); continue; }
      const t = p.life / p.maxLife;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.kind === 'flash') {
        p.mesh.scale.setScalar(p.baseScale * (1.25 - t * 0.35) * t);
      } else if (p.kind === 'fireball' || p.kind === 'flame') {
        p.mesh.scale.setScalar(p.baseScale * (1.0 + (1.0 - t) * 0.85) * Math.min(1, t * 2.4));
      } else if (p.kind === 'plume') {
        p.mesh.scale.setScalar(p.baseScale * (1.0 + (1.0 - t) * 1.9) * Math.min(1, t * 2.6));
      } else if (p.kind === 'glass') {
        p.vy -= 22 * dt;
        p.mesh.rotation.x += 12 * dt; p.mesh.rotation.y += 9 * dt;
        if (p.mesh.position.y < this.roadY + 0.05) { p.mesh.position.y = this.roadY + 0.05; p.vy = -p.vy * 0.35; p.vx *= 0.65; p.vz *= 0.65; }
        p.mesh.scale.setScalar(Math.min(1, t * 3));
      } else {
        p.vy -= 20 * dt;
        p.mesh.scale.setScalar(Math.max(0.08, t));
      }
    }
  }
}
