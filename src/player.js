/**
 * Sculpted Blender 5.3 Imperial Protagonist + 2-Joint Skeletal Procedural Animation,
 * Visible 3D Handheld Weapons/Smartphone & 4-Mode GTA Camera Rig with Crash Trauma Shake!
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export class PlayerController {
  constructor(scene, camera, manifest, audio) {
    this.scene = scene;
    this.camera = camera;
    this.manifest = manifest;
    this.audio = audio;
    this.roadY = manifest.roadY ?? 0.185;
    this.colliders = manifest.colliders || [];

    const sp = manifest.playerSpawn || { pos: [0, 0.25, 56], rotY: 0 };
    this.pos = new THREE.Vector3(sp.pos[0], this.roadY, sp.pos[2]);
    this.velY = 0;
    this.grounded = true;
    this.rotY = sp.rotY || 0; // Face North straight at Queen's Tower & Queen's Lawn!
    this.health = 100;
    this.armour = 50;
    this.cash = 3000;
    this.outfit = 'imperial';
    this.jacketHex = 0x152c52;
    this.vehicle = null;
    this.parachuting = false;
    this.freefalling = false;
    this.walkPhase = 0;
    this.idleTime = 0;
    this.stepAccum = 0;
    this.isMoving = false;
    this.isSprinting = false;

    // Handheld weapon / smartphone / melee / crouch & carjacking door-entry state!
    this.heldWeaponId = 'unarmed';
    this.phoneOpen = false;
    this.crouching = false;
    this.ridingTube = false;
    this.recoilTimer = 0;
    this.muzzleTimer = 0;
    this.throwTimer = 0;
    this.punchTimer = 0;
    this.punchSide = 1;
    this.entryAnim = null; // Smooth door-open & slide-in carjacking animation!

    // User-tunable Camera & Gameplay Settings (wired to [M] Settings Panel!)
    this.settings = { mouseSens: 1.0, autoCenter: true, screenShake: true };

    // Skeletal joint & prop references (populated when player_hero.glb loads!)
    this.rig = null;
    this.props = {};
    this.heroMats = {};
    this.sunglassesMesh = null;
    this.helmetMesh = null;

    this.camMode = 0;
    this.camYawOffset = 0;
    this.targetCamYawOffset = 0;
    this.camPitch = 0.20;
    this.targetCamPitch = 0.20;
    this.smoothCamYaw = this.rotY;
    this.camPos = new THREE.Vector3(this.pos.x, 4.2, this.pos.z + 6.5);
    this.camLook = new THREE.Vector3(this.pos.x, 1.5, this.pos.z);
    this.pointerDragging = false;
    this.lastMouseTime = 0;

    this._buildFallbackCharacter();
    this._bindMouseLook();
  }

  _buildParachuteGroup() {
    const paraGrp = new THREE.Group();
    const chuteMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.55, side: THREE.DoubleSide });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.5, side: THREE.DoubleSide });
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 5.4, 16, 1, true, -Math.PI * 0.38, Math.PI * 0.76), chuteMat);
    canopy.rotation.z = Math.PI / 2;
    canopy.position.set(0, 4.3, 0);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 2.2), stripeMat);
    stripe.position.set(0, 6.85, 0);
    paraGrp.add(canopy, stripe);
    const lineMat = new THREE.LineBasicMaterial({ color: 0xe2e8f0 });
    for (const lx of [-2.1, -0.9, 0.9, 2.1]) {
      for (const lz of [-0.75, 0.75]) {
        const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(lx * 0.12, 1.45, 0), new THREE.Vector3(lx, 5.6, lz)]);
        paraGrp.add(new THREE.Line(lg, lineMat));
      }
    }
    paraGrp.visible = false;
    return paraGrp;
  }

  _buildFallbackCharacter() {
    const g = new THREE.Group();
    this.visualGroup = new THREE.Group();
    g.add(this.visualGroup);

    const coatMat = new THREE.MeshStandardMaterial({ color: 0x152c52, roughness: 0.60 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.78 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a886, roughness: 0.56 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.44, 6, 10), coatMat);
    torso.position.y = 1.15; torso.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), skinMat);
    head.position.y = 1.65; head.castShadow = true;
    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.85, 10), pantsMat);
    legs.position.y = 0.44;
    this.visualGroup.add(torso, head, legs);

    this.parachuteGroup = this._buildParachuteGroup();
    g.add(this.parachuteGroup);

    g.position.copy(this.pos);
    this.scene.add(g);
    this.mesh = g;
  }

  /** Load Subdivision-smoothed sculpted Blender 5.3 Protagonist with 2-joint skeleton & handheld 3D props! */
  async loadHeroModel() {
    try {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync('/models/characters/player_hero.glb');
      const heroScene = gltf.scene;

      const rig = {};
      const props = {};
      const mats = {};

      heroScene.traverse((obj) => {
        if (obj.name === 'hips') rig.hips = obj;
        else if (obj.name === 'chest') rig.chest = obj;
        else if (obj.name === 'head') rig.head = obj;
        else if (obj.name === 'shoulder_L') rig.shoulderL = obj;
        else if (obj.name === 'shoulder_R') rig.shoulderR = obj;
        else if (obj.name === 'elbow_L') rig.elbowL = obj;
        else if (obj.name === 'elbow_R') rig.elbowR = obj;
        else if (obj.name === 'hand_L') rig.handL = obj;
        else if (obj.name === 'hand_R') rig.handR = obj;
        else if (obj.name === 'hip_L') rig.hipL = obj;
        else if (obj.name === 'hip_R') rig.hipR = obj;
        else if (obj.name === 'knee_L') rig.kneeL = obj;
        else if (obj.name === 'knee_R') rig.kneeR = obj;
        else if (obj.name === 'sunglasses_mesh') this.sunglassesMesh = obj;
        else if (obj.name === 'helmet_mesh') this.helmetMesh = obj;
        else if (obj.name === 'prop_smartphone') props.smartphone = obj;
        else if (obj.name === 'prop_carbine') props.carbine = obj;
        else if (obj.name === 'muzzle_flash') props.muzzleFlash = obj;
        else if (obj.name === 'prop_c4') props.c4 = obj;
        else if (obj.name === 'prop_emp') props.emp = obj;

        if (obj.isMesh) {
          const isPropOrFlash = obj.name.startsWith('prop_') || obj.name === 'muzzle_flash';
          obj.castShadow = !isPropOrFlash;
          obj.receiveShadow = true;
          const mList = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mList) {
            if (!m || !m.name) continue;
            if (m.name.startsWith('Char_Jacket')) mats.jacket = m;
            else if (m.name.startsWith('Char_Shirt')) mats.shirt = m;
            else if (m.name.startsWith('Char_Pants')) mats.pants = m;
            else if (m.name.startsWith('Char_Helmet')) mats.helmet = m;
            else if (m.name.startsWith('Char_Skin')) mats.skin = m;
          }
        }
      });

      // Default visibility: hide helmet & all handheld props until active!
      if (this.helmetMesh) this.helmetMesh.visible = false;
      for (const k of Object.keys(props)) props[k].visible = false;

      // Replace fallback mesh cleanly while preserving parachuteGroup on root!
      this.mesh.remove(this.visualGroup);
      this.visualGroup = heroScene;
      this.mesh.add(this.visualGroup);

      // Soft Contact AO disc directly beneath protagonist's sneakers for crisp street grounding!
      const sc = document.createElement('canvas'); sc.width = 64; sc.height = 64;
      const sctx = sc.getContext('2d');
      const sg = sctx.createRadialGradient(32, 32, 4, 32, 32, 30);
      sg.addColorStop(0.0, 'rgba(0,0,0,0.52)'); sg.addColorStop(0.65, 'rgba(0,0,0,0.20)'); sg.addColorStop(1.0, 'rgba(0,0,0,0.0)');
      sctx.fillStyle = sg; sctx.fillRect(0, 0, 64, 64);
      const ao = new THREE.Mesh(
        new THREE.PlaneGeometry(0.92, 0.92).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })
      );
      ao.position.y = 0.025;
      this.visualGroup.add(ao);

      this.rig = rig;
      this.hipsBaseY = rig.hips ? rig.hips.position.y : 0.90;
      this.props = props;
      this.heroMats = mats;

      // Re-apply current outfit (e.g. if loaded from localStorage!)
      this.setOutfit(this.outfit);
    } catch (err) {
      console.warn('Could not load player_hero.glb, using fallback mesh:', err);
    }
  }

  _bindMouseLook() {
    window.addEventListener('mousedown', (e) => {
      if (e.target.id !== 'game-canvas') return;
      // Right-click ALWAYS orbits smoothly; Left-click orbits when unarmed (never jerks aim while shooting!)
      if (e.button === 2 || (e.button === 0 && this.heldWeaponId === 'unarmed')) {
        this.pointerDragging = true;
      }
    });
    window.addEventListener('mouseup', () => { this.pointerDragging = false; });
    window.addEventListener('blur', () => { this.pointerDragging = false; });
    window.addEventListener('contextmenu', (e) => {
      if (e.target && e.target.id === 'game-canvas') e.preventDefault();
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.pointerDragging && document.pointerLockElement !== document.getElementById('game-canvas')) return;
      // Clamp macOS/trackpad movement spikes so the camera can NEVER jump or whip in one frame!
      const mx = THREE.MathUtils.clamp(e.movementX || 0, -40, 40);
      const my = THREE.MathUtils.clamp(e.movementY || 0, -40, 40);
      const sens = this.settings ? this.settings.mouseSens : 1.0;
      this.targetCamYawOffset -= mx * 0.0028 * sens;
      this.targetCamPitch = THREE.MathUtils.clamp(this.targetCamPitch + my * 0.0022 * sens, 0.06, 0.88);
      this.lastMouseTime = performance.now();
    });
  }

  cycleCamera() {
    this.camMode = (this.camMode + 1) % 4;
    return ['Chase Far', 'Chase Close', 'First-Person Cockpit', 'Cinematic Low'][this.camMode];
  }

  setHeldState(weaponId, phoneOpen) {
    this.heldWeaponId = weaponId || 'unarmed';
    this.phoneOpen = !!phoneOpen;
    const p = this.props;
    if (!p) return;
    const onFootOrBike = !this.vehicle || !!this.vehicle.spec.isBike;
    const showPhone = onFootOrBike && !this.vehicle && this.phoneOpen;
    if (p.smartphone) p.smartphone.visible = showPhone;
    if (p.carbine) p.carbine.visible = !showPhone && onFootOrBike && !this.vehicle && this.heldWeaponId === 'carbine';
    if (p.c4) p.c4.visible = !showPhone && onFootOrBike && !this.vehicle && this.heldWeaponId === 'c4';
    if (p.emp) p.emp.visible = !showPhone && onFootOrBike && !this.vehicle && this.heldWeaponId === 'emp';
    if (p.muzzleFlash) p.muzzleFlash.visible = !!(p.carbine && p.carbine.visible && this.muzzleTimer > 0);
  }

  triggerFireFeedback(kind) {
    if (kind === 'carbine') {
      this.recoilTimer = 0.14;
      this.muzzleTimer = 0.065;
    } else if (kind === 'emp') {
      this.recoilTimer = 0.28;
    } else if (kind === 'c4') {
      this.throwTimer = 0.34;
    } else if (kind === 'punch') {
      this.punchTimer = 0.28;
      this.punchSide *= -1;
    }
  }

  setOutfit(outfitId) {
    this.outfit = outfitId;
    const m = this.heroMats;
    let jk = 0x152c52, sh = 0xe8ecf4, pt = 0x1c202a, helm = 0xf8fafc, showHelm = false;
    if (outfitId === 'savile_row') {
      jk = 0x1e2028; sh = 0xffffff; pt = 0x15171e; showHelm = false;
    } else if (outfitId === 'stig_racer') {
      jk = 0xf1f5f9; sh = 0x0284c7; pt = 0xe2e8f0; helm = 0xffffff; showHelm = true;
    } else if (outfitId === 'tactical') {
      jk = 0x1f2937; sh = 0x0f172a; pt = 0x111827; helm = 0x111827; showHelm = true;
    }
    this.jacketHex = jk;
    if (m.jacket) m.jacket.color.setHex(jk);
    if (m.shirt) m.shirt.color.setHex(sh);
    if (m.pants) m.pants.color.setHex(pt);
    if (m.helmet) m.helmet.color.setHex(helm);
    if (this.helmetMesh) this.helmetMesh.visible = showHelm;
    if (this.sunglassesMesh) this.sunglassesMesh.visible = !showHelm;
  }

  applyDamage(amount) {
    if (this.armour > 0) {
      const absorbed = Math.min(this.armour, amount * 0.72);
      this.armour = Math.max(0, this.armour - absorbed);
      amount -= absorbed;
    }
    this.health = Math.max(0, this.health - amount);
  }

  enterVehicle(v, animateDoor = true) {
    if (!v || (v.damage && v.damage.exploded)) return;
    this.crouching = false;
    this.ridingTube = false;
    this.vehicle = v;
    this.parachuting = false;
    this.freefalling = false;
    if (this.parachuteGroup) this.parachuteGroup.visible = false;
    v.isPlayer = true;
    v.aiMode = 'player';
    if (v.driverJacketMat) v.driverJacketMat.color.setHex(this.jacketHex);
    this.mesh.visible = !!v.spec.isBike;
    this.targetCamYawOffset = 0;
    this.audio.playDoor();

    // Smooth animated door swing when entering/carjacking enclosed cars!
    if (animateDoor && !v.spec.isBike && !v.spec.isHeli && v.damage && v.damage.parts && v.damage.parts.part_door_R && !v.damage.detached.has('part_door_R')) {
      this.entryAnim = { part: v.damage.parts.part_door_R, timer: 0.44, maxTimer: 0.44 };
    }
  }

  exitVehicle() {
    if (!this.vehicle) return;
    const v = this.vehicle;
    v.isPlayer = false;
    v.aiMode = 'parked';
    const sx = Math.cos(v.rotY) * (v.spec.halfW + 1.25);
    const sz = -Math.sin(v.rotY) * (v.spec.halfW + 1.25);
    const midAir = !v.grounded && v.pos.y > this.roadY + 3.5;
    const spawnY = v.grounded ? v.pos.y : (midAir ? v.pos.y : this.roadY);
    this.pos.set(v.pos.x + sx, spawnY, v.pos.z + sz);
    this.rotY = v.rotY;
    this.velY = midAir ? -2.0 : 0;
    this.grounded = !midAir;
    this.freefalling = midAir;
    this.parachuting = false;
    this.vehicle = null;
    this.mesh.visible = true;
    this.mesh.rotation.set(0, this.rotY, 0);
    this.mesh.position.copy(this.pos);
    this.audio.playDoor();
  }

  teleport(x, z, rotY = 0, y = null) {
    const ty = y !== null ? y : this.roadY;
    this.parachuting = false;
    this.freefalling = false;
    if (this.parachuteGroup) this.parachuteGroup.visible = false;
    if (this.vehicle) {
      this.vehicle.pos.set(x, ty + 0.1, z);
      this.vehicle.vel.set(0, 0, 0);
      this.vehicle.vy = 0;
      this.vehicle.rotY = rotY;
      this.vehicle.root.rotation.y = rotY;
      this.pos.copy(this.vehicle.pos);
    } else {
      this.pos.set(x, ty, z);
      this.rotY = rotY;
      this.velY = 0;
      this.grounded = true;
      this.mesh.position.copy(this.pos);
    }
    this.camYawOffset = 0;
    this.targetCamYawOffset = 0;
    this.smoothCamYaw = rotY;
    this.camPos.set(x + Math.sin(rotY) * 6.5, ty + 3.2, z + Math.cos(rotY) * 6.5);
    this.camLook.set(x, ty + 1.5, z);
  }

  deployParachute() {
    if (!this.vehicle && !this.grounded && !this.parachuting && this.pos.y > this.roadY + 4.5) {
      this.parachuting = true;
      this.freefalling = false;
      this.velY = Math.max(this.velY, -4.5);
      if (this.parachuteGroup) this.parachuteGroup.visible = true;
      this.audio.playStuntWhoosh();
      return true;
    }
    return false;
  }

  _getFloorHeight(x, z, curY) {
    let h = this.roadY;
    if (Math.abs(x) < 8.5 && Math.abs(z + 8.0) < 8.5 && curY >= 51.0) h = Math.max(h, 54.1);
    if (x > 118 && x < 212 && z > 389 && z < 397 && curY >= 0.40) h = Math.max(h, 0.65);
    for (const c of this.colliders) {
      if (x >= c.minX && x <= c.maxX && z >= c.minZ && z <= c.maxZ && curY >= c.maxY - 1.2) {
        h = Math.max(h, c.maxY);
      }
    }
    return h;
  }

  _animateRig(dt, mode) {
    const r = this.rig;
    if (!r || !r.hips) return;

    this.idleTime += dt;
    if (this.recoilTimer > 0) this.recoilTimer = Math.max(0, this.recoilTimer - dt);
    if (this.muzzleTimer > 0) this.muzzleTimer = Math.max(0, this.muzzleTimer - dt);
    if (this.throwTimer > 0) this.throwTimer = Math.max(0, this.throwTimer - dt);
    if (this.punchTimer > 0) this.punchTimer = Math.max(0, this.punchTimer - dt);
    if (this.props.muzzleFlash) {
      const showFlash = !!(this.props.carbine && this.props.carbine.visible && this.muzzleTimer > 0);
      this.props.muzzleFlash.visible = showFlash;
      if (showFlash) {
        this.props.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
        const s = 0.8 + Math.random() * 0.55;
        this.props.muzzleFlash.scale.set(s, s, s);
      }
    }

    const L = (cur, target, rate = 12) => THREE.MathUtils.lerp(cur, target, Math.min(1, dt * rate));
    const baseY = this.hipsBaseY || 0.90;

    // Default neutral targets
    let hipsY = baseY;
    let chestX = 0, chestY = 0;
    let lookDiff = (this.smoothCamYaw + this.camYawOffset) - this.rotY;
    while (lookDiff > Math.PI) lookDiff -= Math.PI * 2;
    while (lookDiff < -Math.PI) lookDiff += Math.PI * 2;
    let headX = 0, headY = THREE.MathUtils.clamp(lookDiff * 0.4, -0.55, 0.55);
    let hipLX = 0, hipRX = 0, kneeLX = 0, kneeRX = 0;
    let shLX = 0, shLZ = 0.05, elLX = 0.14;
    let shRX = 0, shRZ = -0.05, elRX = 0.14;
    let handRX = 0;

    if (mode === 'bike' && this.vehicle) {
      // Aerodynamic Superbike crouch vs relaxed Santander Cycle upright pose!
      const isSuper = this.vehicle.type === 'motorbike';
      hipsY = baseY - (isSuper ? 0.14 : 0.06);
      chestX = isSuper ? -0.44 : -0.18;
      headX = isSuper ? 0.34 : 0.12;
      headY = THREE.MathUtils.clamp(this.vehicle.steerAngle * 0.7, -0.45, 0.45);
      hipLX = isSuper ? 0.92 : 0.68;
      hipRX = isSuper ? 0.92 : 0.68;
      kneeLX = isSuper ? -1.48 : -1.02;
      kneeRX = isSuper ? -1.48 : -1.02;
      shLX = isSuper ? 1.15 : 0.82; shLZ = -0.14; elLX = 0.25;
      shRX = isSuper ? 1.15 : 0.82; shRZ = 0.14; elRX = 0.25;
    } else if (mode === 'parachute') {
      hipsY = baseY;
      chestX = -0.08;
      hipLX = 0.24; hipRX = 0.12;
      kneeLX = -0.42; kneeRX = -0.32;
      shLX = 2.68; shLZ = 0.24; elLX = 0.22;
      shRX = 2.68; shRZ = -0.24; elRX = 0.22;
    } else if (mode === 'freefall') {
      hipsY = baseY;
      chestX = -0.18;
      const flutter = Math.sin(this.idleTime * 14) * 0.16;
      hipLX = -0.28 + flutter; hipRX = -0.28 - flutter;
      kneeLX = -0.68; kneeRX = -0.68;
      shLX = 0.95; shLZ = 0.95; elLX = 0.48;
      shRX = 0.95; shRZ = -0.95; elRX = 0.48;
    } else if (mode === 'jump') {
      hipsY = baseY + 0.04;
      chestX = -0.10;
      hipLX = 0.56; kneeLX = -0.82;
      hipRX = -0.22; kneeRX = -0.45;
      shLX = 0.62; elLX = 0.58;
      shRX = -0.25; elRX = 0.48;
    } else if (mode === 'walk' || mode === 'sprint') {
      const sp = mode === 'sprint';
      const ph = this.walkPhase;
      const sL = Math.sin(ph), cL = Math.cos(ph);
      const sR = -sL, cR = -cL;
      const amp = sp ? 0.82 : 0.50;
      hipsY = baseY + Math.abs(sL) * (sp ? 0.055 : 0.025) - (sp ? 0.035 : 0.01);
      chestX = sp ? -0.22 : -0.07;
      chestY = -sL * (sp ? 0.14 : 0.07);
      // Natural 2-joint hip & backward-bending knee cycle!
      hipLX = sL * amp + (sp ? 0.12 : 0.04);
      hipRX = sR * amp + (sp ? 0.12 : 0.04);
      kneeLX = -Math.max(0.05, cL * (sp ? 1.15 : 0.68) + (sL > 0 ? 0.15 : 0.05));
      kneeRX = -Math.max(0.05, cR * (sp ? 1.15 : 0.68) + (sR > 0 ? 0.15 : 0.05));
      // Counter-swinging 2-joint arms (elbows bend forward naturally!)
      shLX = sR * amp * 0.82;
      shRX = sL * amp * 0.82;
      elLX = (sp ? 0.95 : 0.35) + Math.max(0, sR) * 0.45;
      elRX = (sp ? 0.95 : 0.35) + Math.max(0, sL) * 0.45;
    } else {
      // Lifelike Idle breathing & subtle weight shift (or tactical stealth crouch!)
      const breath = Math.sin(this.idleTime * 2.4);
      if (this.crouching) {
        hipsY = baseY - 0.28 + breath * 0.005;
        chestX = -0.24;
        hipLX = 0.72; kneeLX = -1.28;
        hipRX = 0.56; kneeRX = -1.06;
        elLX = 0.45; elRX = 0.45;
      } else {
        hipsY = baseY + breath * 0.008;
        chestX = -0.02 + breath * 0.015;
        shLZ = 0.06 + breath * 0.015;
        shRZ = -0.06 - breath * 0.015;
        elLX = 0.18; elRX = 0.18;
        kneeLX = -0.04; kneeRX = -0.04;
      }
    }

    // Apply subtle crouch leg compression while crouch-walking too
    if (this.crouching && (mode === 'walk' || mode === 'sprint')) {
      hipsY -= 0.22;
      chestX -= 0.16;
      hipLX += 0.42; hipRX += 0.42;
      kneeLX -= 0.62; kneeRX -= 0.62;
    }

    // ---- OVERRIDE UPPER-BODY ARMS FOR VISIBLE 3D SMARTPHONE, MELEE PUNCH OR WEAPONS ----
    if (mode !== 'bike' && mode !== 'parachute' && mode !== 'freefall') {
      const recoilKick = this.recoilTimer > 0 ? Math.sin((this.recoilTimer / 0.14) * Math.PI) * 0.24 : 0;
      if (this.punchTimer > 0 && this.heldWeaponId === 'unarmed') {
        const pArc = Math.sin((this.punchTimer / 0.28) * Math.PI);
        if (this.punchSide > 0) {
          chestY = -0.35 * pArc;
          shRX = 1.48 * pArc; elRX = 0.20;
          shLX = 0.45; elLX = 1.15;
        } else {
          chestY = 0.35 * pArc;
          shLX = 1.48 * pArc; elLX = 0.20;
          shRX = 0.45; elRX = 1.15;
        }
      } else if (this.phoneOpen) {
        // Hold glowing Imperial Smartphone in front of chest & glance slightly down!
        shRX = 0.62; shRZ = 0.24; elRX = 1.05;
        handRX = -(shRX + elRX) + 0.35;
        headX = -0.26; headY = 0.12;
      } else if (this.heldWeaponId === 'carbine') {
        // Crisp 2-handed tactical rifle stance + snappy muzzle recoil kick!
        chestY = -0.22;
        shRX = 0.88 + recoilKick; shRZ = 0.06; elRX = 0.62 + recoilKick * 0.4;
        shLX = 0.78 + recoilKick * 0.5; shLZ = -0.34; elLX = 0.88;
        handRX = -(shRX + elRX); // Keeps carbine barrel pointed dead straight ahead!
      } else if (this.heldWeaponId === 'emp') {
        // Heavy shoulder-level EMP Pulse Launcher grip + strong recoil kick!
        chestY = -0.18;
        shRX = 0.98 + recoilKick * 1.4; shRZ = 0.04; elRX = 0.52;
        shLX = 0.84; shLZ = -0.28; elLX = 0.76;
        handRX = -(shRX + elRX);
      } else if (this.heldWeaponId === 'c4') {
        // Holding blinking C4 brick (and whipping right arm forward when throwing!)
        const throwArc = this.throwTimer > 0 ? Math.sin((this.throwTimer / 0.34) * Math.PI) * 1.35 : 0;
        shRX = 0.42 + throwArc; shRZ = -0.08; elRX = 0.72 - throwArc * 0.35;
        handRX = -(shRX + elRX) * 0.7;
      }
    }

    r.hips.position.y = L(r.hips.position.y, hipsY, 14);
    r.chest.rotation.x = L(r.chest.rotation.x, chestX, 12);
    r.chest.rotation.y = L(r.chest.rotation.y, chestY, 12);
    r.head.rotation.x = L(r.head.rotation.x, headX, 12);
    r.head.rotation.y = L(r.head.rotation.y, headY, 10);

    r.hipL.rotation.x = L(r.hipL.rotation.x, hipLX, 16);
    r.hipR.rotation.x = L(r.hipR.rotation.x, hipRX, 16);
    r.kneeL.rotation.x = L(r.kneeL.rotation.x, kneeLX, 16);
    r.kneeR.rotation.x = L(r.kneeR.rotation.x, kneeRX, 16);

    r.shoulderL.rotation.x = L(r.shoulderL.rotation.x, shLX, 16);
    r.shoulderL.rotation.z = L(r.shoulderL.rotation.z, shLZ, 14);
    r.elbowL.rotation.x = L(r.elbowL.rotation.x, elLX, 16);

    r.shoulderR.rotation.x = L(r.shoulderR.rotation.x, shRX, 18);
    r.shoulderR.rotation.z = L(r.shoulderR.rotation.z, shRZ, 14);
    r.elbowR.rotation.x = L(r.elbowR.rotation.x, elRX, 18);
    if (r.handR) r.handR.rotation.x = L(r.handR.rotation.x, handRX, 20);
  }

  updateOnFoot(dt, keys, analog = null) {
    const kbFwd = (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) - (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0);
    const kbRight = (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) - (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0);
    const useAnalog = analog && (Math.abs(analog.moveFwd) > 0.01 || Math.abs(analog.moveRight) > 0.01);
    const moveFwd = useAnalog ? analog.moveFwd : kbFwd;
    const moveRight = useAnalog ? analog.moveRight : kbRight;
    const analogScale = useAnalog ? Math.min(1, Math.hypot(moveFwd, moveRight)) : 1.0;
    const sprint = !!(keys['ShiftLeft'] || keys['ShiftRight'] || (analog && analog.sprint));

    // Smoothly damp mouse/touch orbit inputs so screen movement is always silky & controlled
    const camBlend = 1 - Math.exp(-14 * dt);
    this.camYawOffset = THREE.MathUtils.lerp(this.camYawOffset, this.targetCamYawOffset, camBlend);
    this.camPitch = THREE.MathUtils.lerp(this.camPitch, this.targetCamPitch, camBlend);

    const camYaw = this.smoothCamYaw + this.camYawOffset;
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    const rx = Math.cos(camYaw), rz = -Math.sin(camYaw);
    let dx = fx * moveFwd + rx * moveRight;
    let dz = fz * moveFwd + rz * moveRight;

    const baseSpeed = this.parachuting ? 15.5 : this.freefalling ? 11.0 : this.crouching ? 3.2 : sprint ? 10.2 : 5.4;
    const speed = (this.parachuting || this.freefalling) ? baseSpeed : baseSpeed * Math.max(0.35, analogScale);
    if (this.parachuting) {
      dx += fx * 0.65; dz += fz * 0.65;
    }
    const moveMag = Math.hypot(dx, dz);
    this.isMoving = moveMag > 0.01;
    this.isSprinting = this.isMoving && sprint;

    if (this.isMoving) {
      dx /= moveMag; dz /= moveMag;
      this.pos.x += dx * speed * dt;
      this.pos.z += dz * speed * dt;

      // Turn character smoothly toward walk direction WITHOUT moving or spinning the camera!
      const targetRot = Math.atan2(-dx, -dz);
      let diff = targetRot - this.rotY;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.rotY += diff * Math.min(1, dt * (this.parachuting ? 4.5 : 10));

      if (this.grounded) {
        this.walkPhase += dt * (sprint ? 12.8 : 8.2);
        this.stepAccum += dt * (sprint ? 3.2 : 2.1);
        if (this.stepAccum >= 1.0) { this.stepAccum = 0; this.audio.playFootstep(); }
      }
    } else if (this.grounded && this.heldWeaponId !== 'unarmed' && !this.phoneOpen) {
      // Smoothly turn character body toward camera aim direction (normalized shortest angle!)
      let diff = camYaw - this.rotY;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > 0.02) {
        this.rotY += diff * Math.min(1, dt * 8);
      }
    }

    const floorY = this._getFloorHeight(this.pos.x, this.pos.z, this.pos.y);
    if (keys['Space'] || (analog && analog.jump)) {
      if (this.grounded) { this.velY = 7.6; this.grounded = false; }
      else if (!this.parachuting && this.pos.y > floorY + 5.5) this.deployParachute();
    }
    if (this.grounded && this.pos.y > floorY + 0.6) this.grounded = false;

    if (!this.grounded) {
      if (this.parachuting) {
        this.velY = THREE.MathUtils.lerp(this.velY, -4.4, dt * 4.0);
      } else {
        this.velY = Math.max(-36.0, this.velY - 20.5 * dt);
        if (this.pos.y > floorY + 6.0 && this.velY < -4.0) this.freefalling = true;
      }
      this.pos.y += this.velY * dt;
      if (this.pos.y <= floorY) {
        const impactVy = Math.abs(this.velY);
        this.pos.y = floorY;
        this.velY = 0;
        this.grounded = true;
        if (!this.parachuting && impactVy > 19.0) this.applyDamage(Math.min(75, (impactVy - 16) * 2.5));
        this.parachuting = false;
        this.freefalling = false;
        if (this.parachuteGroup) this.parachuteGroup.visible = false;
      }
    } else {
      this.pos.y = floorY;
    }

    this.pos.x = THREE.MathUtils.clamp(this.pos.x, -410, 410);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, -515, 415);
    const pr = 0.55;
    for (const c of this.colliders) {
      if (this.pos.y >= c.maxY - 0.8 || this.pos.y + 1.8 < c.minY) continue;
      const cx = THREE.MathUtils.clamp(this.pos.x, c.minX, c.maxX);
      const cz = THREE.MathUtils.clamp(this.pos.z, c.minZ, c.maxZ);
      const ex = this.pos.x - cx, ez = this.pos.z - cz;
      const d2 = ex * ex + ez * ez;
      if (d2 < pr * pr && d2 > 0.00001) {
        const d = Math.sqrt(d2);
        this.pos.x += (ex / d) * (pr - d);
        this.pos.z += (ez / d) * (pr - d);
      }
    }

    const animMode = this.parachuting ? 'parachute' : this.freefalling ? 'freefall' : !this.grounded ? 'jump' : this.isSprinting ? 'sprint' : this.isMoving ? 'walk' : 'idle';
    this._animateRig(dt, animMode);

    this.mesh.position.copy(this.pos);
    this.mesh.rotation.set(this.freefalling ? -0.65 : 0, this.rotY, 0);
  }

  updateCamera(dt, time, inStunt = false, trauma = 0) {
    const now = performance.now();
    const recentMouse = (now - this.lastMouseTime) < 2600 || this.pointerDragging;

    // Smoothly damp mouse orbit & pitch (eliminates raw 1-frame snap jerks!)
    const mouseAlpha = 1 - Math.exp(-14 * dt);
    this.camYawOffset = THREE.MathUtils.lerp(this.camYawOffset, this.targetCamYawOffset, mouseAlpha);
    this.camPitch = THREE.MathUtils.lerp(this.camPitch, this.targetCamPitch, mouseAlpha);

    // Animate smooth door swing during car entry / carjacking!
    if (this.entryAnim) {
      this.entryAnim.timer -= dt;
      const t = Math.max(0, this.entryAnim.timer / this.entryAnim.maxTimer);
      this.entryAnim.part.rotation.y = Math.sin(t * Math.PI) * 1.05;
      if (this.entryAnim.timer <= 0) {
        this.entryAnim.part.rotation.y = 0;
        this.entryAnim = null;
      }
    }

    // Subtle, grounded impact micro-jolt (respects user's Screen Shake ON/OFF toggle!)
    const shakeOn = !this.settings || this.settings.screenShake;
    const shake = shakeOn ? Math.min(0.45, trauma * trauma) : 0;
    const shX = Math.sin(time * 28.0) * 0.11 * shake;
    const shY = Math.cos(time * 33.0) * 0.08 * shake;

    // Cinematic Commuter Camera when riding the moving London Underground Piccadilly Line Tube Train!
    if (this.ridingTube) {
      this.mesh.visible = false;
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 64, 1 - Math.exp(-5 * dt));
      this.camera.updateProjectionMatrix();
      const yaw = this.smoothCamYaw + this.camYawOffset;
      const dPos = new THREE.Vector3(this.pos.x + Math.sin(yaw) * 12.5, this.pos.y + 4.4, this.pos.z + Math.cos(yaw) * 12.5);
      const dLook = new THREE.Vector3(this.pos.x + 8.0, this.pos.y + 1.8, this.pos.z);
      this.camPos.lerp(dPos, 1 - Math.exp(-8 * dt));
      this.camLook.lerp(dLook, 1 - Math.exp(-10 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      return;
    }

    if (this.vehicle) {
      const v = this.vehicle;
      this.pos.copy(v.pos);
      const s = v.spec;

      // Seat sculpted hero authentically on Motorbike / Santander Cycle with full 2-joint lean & grip!
      if (s.isBike) {
        this.mesh.visible = this.camMode !== 2;
        const seatY = v.type === 'motorbike' ? 0.16 : 0.24;
        const seatBack = v.type === 'motorbike' ? 0.26 : 0.22;
        const fx = -Math.sin(v.rotY), fz = -Math.cos(v.rotY);
        this.mesh.position.set(v.pos.x - fx * seatBack, v.pos.y + seatY, v.pos.z - fz * seatBack);
        this.mesh.rotation.set(v.pitch * 0.5, v.rotY, v.roll);
        this._animateRig(dt, 'bike');
      }

      // Gently re-center manual look offset only while steadily driving forward (if Auto-Center is ON!)
      if ((!this.settings || this.settings.autoCenter) && !recentMouse && v.speed > 2.5) {
        const recenter = 1 - Math.exp(-2.4 * dt);
        this.targetCamYawOffset = THREE.MathUtils.lerp(this.targetCamYawOffset, 0, recenter);
      }

      // Rock-steady shortest-angle heading follower (respects Auto-Center ON/OFF!)
      if ((!this.settings || this.settings.autoCenter) && (v.speed > 1.2 || s.isHeli)) {
        let dyaw = v.rotY - this.smoothCamYaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        const followRate = s.isHeli ? 3.2 : 4.6;
        this.smoothCamYaw += dyaw * (1 - Math.exp(-followRate * dt));
      }

      // Calm, steady FoV (gentle +6 deg at top speed, zero dizzying fish-eye pumping!)
      const speedNorm = THREE.MathUtils.clamp(Math.abs(v.speed) / s.maxSpeed, 0, 1.0);
      const targetFov = this.camMode === 2 ? 72 + speedNorm * 5 : 60 + speedNorm * 6;
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-4.5 * dt));
      this.camera.updateProjectionMatrix();

      if (this.camMode === 2) {
        // Horizon-level First-Person Cockpit (no nauseating roll tilt or vertical bump jitter!)
        const fx = -Math.sin(v.rotY), fz = -Math.cos(v.rotY);
        const rx = Math.cos(v.rotY), rz = -Math.sin(v.rotY);
        const seatH = s.isHeli ? 1.85 : s.isBike ? 1.48 : v.type === 'bus' ? 2.55 : v.type === 'suv' || v.type === 'van' ? 1.56 : 1.24;
        const rOff = (s.isHeli || s.isBike) ? 0.0 : (v.type === 'bus' ? 0.5 : 0.32);
        const fOff = s.isHeli ? 1.45 : s.isBike ? 0.28 : -0.08;
        this.camera.position.set(
          v.pos.x + rx * rOff + fx * fOff + shX * 0.2,
          v.pos.y + seatH + shY * 0.2,
          v.pos.z + rz * rOff + fz * fOff
        );
        this.camera.lookAt(
          v.pos.x + rx * rOff + fx * 32,
          v.pos.y + seatH - (s.isHeli ? 4.2 : 0.12),
          v.pos.z + rz * rOff + fz * 32
        );
        return;
      }

      // Smooth chase camera (no sudden 55-deg stunt camera whip!)
      const yaw = this.smoothCamYaw + this.camYawOffset;
      const dMult = this.camMode === 0 ? 1.08 : this.camMode === 1 ? 0.80 : 0.94;
      const dist = s.cameraDist * dMult + speedNorm * 0.8 + (inStunt ? 1.4 : 0);
      const height = this.camMode === 3 ? 1.45 : s.cameraH + Math.sin(this.camPitch) * 2.1;

      const desiredPos = new THREE.Vector3(v.pos.x + Math.sin(yaw) * dist, v.pos.y + height, v.pos.z + Math.cos(yaw) * dist);
      // Anchor look target close to vehicle center so turning never swings the horizon wildly!
      const desiredLook = new THREE.Vector3(v.pos.x - Math.sin(yaw) * 2.2, v.pos.y + (v.type === 'bus' ? 2.1 : 1.28), v.pos.z - Math.cos(yaw) * 2.2);

      const posAlpha = 1 - Math.exp(-10 * dt);
      const lookAlpha = 1 - Math.exp(-14 * dt);
      this.camPos.lerp(desiredPos, posAlpha);
      this.camLook.lerp(desiredLook, lookAlpha);
      this.camera.position.set(this.camPos.x + shX, this.camPos.y + shY, this.camPos.z);
      this.camera.lookAt(this.camLook);
    } else {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 60, 1 - Math.exp(-6 * dt));
      this.camera.updateProjectionMatrix();
      const yaw = this.smoothCamYaw + this.camYawOffset;
      if (this.camMode === 2) {
        this.mesh.visible = false;
        this.camera.position.set(this.pos.x + shX * 0.2, this.pos.y + 1.66 + shY * 0.2, this.pos.z);
        this.camera.lookAt(this.pos.x - Math.sin(yaw) * 14, this.pos.y + 1.64 - (this.camPitch - 0.20) * 6, this.pos.z - Math.cos(yaw) * 14);
        return;
      }
      this.mesh.visible = true;
      const dist = this.camMode === 1 ? 3.2 : 4.6;
      const height = 1.98 + Math.sin(this.camPitch) * 2.0;
      const desiredPos = new THREE.Vector3(this.pos.x + Math.sin(yaw) * dist, this.pos.y + height, this.pos.z + Math.cos(yaw) * dist);
      const desiredLook = new THREE.Vector3(this.pos.x - Math.sin(yaw) * 1.4, this.pos.y + 1.50, this.pos.z - Math.cos(yaw) * 1.4);
      const posAlpha = 1 - Math.exp(-12 * dt);
      const lookAlpha = 1 - Math.exp(-16 * dt);
      this.camPos.lerp(desiredPos, posAlpha);
      this.camLook.lerp(desiredLook, lookAlpha);
      this.camera.position.set(this.camPos.x + shX, this.camPos.y + shY, this.camPos.z);
      this.camera.lookAt(this.camLook);
    }
  }
}
