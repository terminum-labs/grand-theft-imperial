/**
 * Next-Gen GTA VI Vehicle Physics Engine:
 *  - Real 3D Barrel-Roll & Roof-Flip Crash Dynamics (hold A/D to rock back upright!)
 *  - Individual Tyre Blowouts (spike strips / heavy crashes -> rim sparks, steering pull & rim drop!)
 *  - Volumetric Headlight Mist Cones (vanish individually when headlights shatter!)
 *  - South Ken Customs Upgrade Hooks (Stage 2 Turbo, Carbon Armour, Bulletproof Tyres, Neon Underglow)
 *  - 3D First-Person Steering Cockpit (live rotating steering wheel & glowing dash gauges!)
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const VEHICLE_SPECS = {
  supercar: {
    label: 'Imperial V12 GT', category: 'Sports GT',
    maxSpeed: 65.0, accel: 31.0, brake: 43.0, turnRate: 2.38, grip: 7.4, driftGrip: 2.0,
    mass: 1.45, halfW: 1.05, halfL: 2.35, wheelRadius: 0.36, nitroPower: 22.0, cameraDist: 7.2, cameraH: 2.55,
  },
  coupe: {
    label: 'Pfister Comet SW7', category: 'Street Racer',
    maxSpeed: 59.0, accel: 28.0, brake: 40.0, turnRate: 2.52, grip: 7.8, driftGrip: 1.85,
    mass: 1.35, halfW: 1.02, halfL: 2.20, wheelRadius: 0.35, nitroPower: 20.0, cameraDist: 7.0, cameraH: 2.5,
  },
  taxi: {
    label: 'LEVC London Black Cab', category: 'Hackney Carriage',
    maxSpeed: 41.0, accel: 20.0, brake: 34.0, turnRate: 2.85, grip: 7.2, driftGrip: 2.2,
    mass: 1.75, halfW: 1.0, halfL: 2.30, wheelRadius: 0.36, nitroPower: 14.0, cameraDist: 7.4, cameraH: 2.85,
  },
  police: {
    label: 'Met Police ARV Interceptor', category: 'Emergency',
    maxSpeed: 55.0, accel: 27.0, brake: 38.0, turnRate: 2.45, grip: 7.5, driftGrip: 2.1,
    mass: 1.85, halfW: 1.02, halfL: 2.40, wheelRadius: 0.36, nitroPower: 18.0, cameraDist: 7.4, cameraH: 2.7,
  },
  suv: {
    label: 'Kensington Range SUV', category: 'Luxury SUV',
    maxSpeed: 47.0, accel: 22.0, brake: 34.0, turnRate: 2.15, grip: 6.8, driftGrip: 2.3,
    mass: 2.45, halfW: 1.12, halfL: 2.50, wheelRadius: 0.42, nitroPower: 16.0, cameraDist: 7.8, cameraH: 3.1,
  },
  van: {
    label: 'Imperial Lab Logistics Van', category: 'Commercial',
    maxSpeed: 38.0, accel: 16.0, brake: 28.0, turnRate: 1.95, grip: 6.2, driftGrip: 2.4,
    mass: 2.60, halfW: 1.08, halfL: 2.68, wheelRadius: 0.39, nitroPower: 12.0, cameraDist: 8.2, cameraH: 3.3,
  },
  bus: {
    label: 'TfL Route 70 Double-Decker', category: 'London Bus',
    maxSpeed: 35.0, accel: 13.0, brake: 24.0, turnRate: 1.48, grip: 5.8, driftGrip: 2.5,
    mass: 6.80, halfW: 1.32, halfL: 5.15, wheelRadius: 0.52, nitroPower: 11.0, cameraDist: 13.5, cameraH: 5.4,
  },
  motorbike: {
    label: 'SW7 Ducati Superbike', category: 'Superbike',
    maxSpeed: 64.0, accel: 36.0, brake: 46.0, turnRate: 3.15, grip: 8.6, driftGrip: 3.4,
    mass: 0.45, halfW: 0.48, halfL: 1.15, wheelRadius: 0.33, nitroPower: 25.0, cameraDist: 5.4, cameraH: 2.1, isBike: true,
  },
  santander_bike: {
    label: 'Santander Cycle (Boris Bike)', category: 'Bicycle',
    maxSpeed: 13.5, accel: 11.5, brake: 18.0, turnRate: 3.45, grip: 9.2, driftGrip: 5.5,
    mass: 0.14, halfW: 0.35, halfL: 0.90, wheelRadius: 0.33, nitroPower: 5.0, cameraDist: 4.5, cameraH: 1.9, isBike: true,
  },
  fly_heli: {
    label: 'Imperial EC135 Helicopter', category: 'Aircraft',
    maxSpeed: 54.0, accel: 26.0, brake: 22.0, turnRate: 1.85, grip: 2.2, driftGrip: 2.0,
    mass: 3.20, halfW: 2.10, halfL: 4.40, wheelRadius: 0.40, nitroPower: 14.0, cameraDist: 14.5, cameraH: 5.2, isHeli: true,
  },
};

export class VehicleManager {
  constructor(scene, manifest, audio, crashSys, sharedPoliceLight = null) {
    this.scene = scene;
    this.manifest = manifest;
    this.audio = audio;
    this.crashSys = crashSys;
    this.sharedPoliceLight = sharedPoliceLight;
    this.roadY = manifest.roadY ?? 0.185;
    this.colliders = manifest.colliders || [];
    this.stuntRamps = manifest.stuntRamps || [];

    this.templates = {};
    this.vehicles = [];
    this.driftSmoke = [];
    this.skidmarks = [];
    this.skidIdx = 0;

    this.smokeGeo = new THREE.DodecahedronGeometry(0.32, 0);
    this.smokeMat = new THREE.MeshBasicMaterial({ color: 0xd8dde6, transparent: true, opacity: 0.45, depthWrite: false });
    this.nitroGeo = new THREE.ConeGeometry(0.16, 0.98, 6);
    this.nitroGeo.rotateX(Math.PI / 2);
    this.nitroMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.88 });

    this.shadowTex = this._makeRadialTex('rgba(0,0,0,0.68)', 'rgba(0,0,0,0.34)', 'rgba(0,0,0,0.0)');
    this.neonTex = this._makeRadialTex('rgba(255,255,255,0.82)', 'rgba(255,255,255,0.38)', 'rgba(255,255,255,0.0)');

    // Skidmark pool
    const skidGeo = new THREE.PlaneGeometry(0.28, 1.35);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x0b0c10, transparent: true, opacity: 0.44, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    });
    for (let i = 0; i < 240; i++) {
      const m = new THREE.Mesh(skidGeo, skidMat);
      m.visible = false;
      this.scene.add(m);
      this.skidmarks.push(m);
    }

    // Player Headlights + Volumetric Additive Mist Light Cones!
    this.headlightL = new THREE.SpotLight(0xfff5e0, 0, 72, Math.PI / 5.0, 0.48, 1.3);
    this.headlightR = new THREE.SpotLight(0xfff5e0, 0, 72, Math.PI / 5.0, 0.48, 1.3);
    this.headlightTargetL = new THREE.Object3D();
    this.headlightTargetR = new THREE.Object3D();
    scene.add(this.headlightL, this.headlightR, this.headlightTargetL, this.headlightTargetR);
    this.headlightL.target = this.headlightTargetL;
    this.headlightR.target = this.headlightTargetR;
    this.headlightsOn = true;

    const coneGeo = new THREE.ConeGeometry(2.4, 15.0, 14, 1, true);
    coneGeo.translate(0, -7.5, 0);
    coneGeo.rotateX(Math.PI / 2);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfff0cc, transparent: true, opacity: 0.085,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    this.headConeL = new THREE.Mesh(coneGeo, coneMat);
    this.headConeR = new THREE.Mesh(coneGeo, coneMat);
    this.headConeL.visible = false;
    this.headConeR.visible = false;
    scene.add(this.headConeL, this.headConeR);

    // First-Person Driving Cockpit Rig (attached dynamically to player's active vehicle only in Cockpit Cam!)
    this._buildCockpitRig();

    this.onStuntComplete = null;
    this.onSpeedCameraTriggered = null;
    this.onCollision = null;
    this.onTyreBlowout = null;
  }

  _makeRadialTex(c0, c1, c2) {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 8, 32, 32, 30);
    g.addColorStop(0, c0); g.addColorStop(0.65, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  _buildCockpitRig() {
    const grp = new THREE.Group();
    const dashMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.55, metalness: 0.25 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.35, metalness: 0.7 });
    const glowCyan = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const glowAmber = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

    // Sculpted dashboard cowl
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.28, 0.44), dashMat);
    dash.position.set(0, 0.94, -0.58);
    grp.add(dash);
    // Digital gauge cluster binnacle (UK right-hand drive!)
    const cluster = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.06), new THREE.MeshBasicMaterial({ color: 0x060b14 }));
    cluster.position.set(0.32, 1.07, -0.44);
    grp.add(cluster);
    const rpmBar = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.035, 0.02), glowCyan);
    rpmBar.position.set(0.32, 1.09, -0.405);
    grp.add(rpmBar);
    const spdBar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.02), glowAmber);
    spdBar.position.set(0.32, 1.04, -0.405);
    grp.add(spdBar);
    this.cockpitRpmBar = rpmBar;

    // A-Pillars framing the cracked windshield!
    for (const sx of [-0.68, 0.68]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.08), dashMat);
      pillar.position.set(sx, 1.32, -0.48);
      pillar.rotation.x = 0.58;
      grp.add(pillar);
    }

    // First-Person Spiderweb Cracked Windshield Overlay (appears when windshield cracks in Cockpit Cam!)
    const wsMat = new THREE.MeshBasicMaterial({
      map: this.crashSys ? this.crashSys.crackedGlassTex : null,
      transparent: true, opacity: 0.78, depthWrite: false, side: THREE.DoubleSide,
    });
    const wsPane = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.64), wsMat);
    wsPane.position.set(0, 1.32, -0.50);
    wsPane.rotation.x = 0.58;
    wsPane.visible = false;
    grp.add(wsPane);
    this.cockpitCrackedGlass = wsPane;

    // Live Rotating UK Right-Hand Steering Wheel!
    const swPivot = new THREE.Group();
    swPivot.position.set(0.32, 1.04, -0.26);
    swPivot.rotation.x = -0.32;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.022, 8, 22), dashMat);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 12).rotateX(Math.PI / 2), trimMat);
    const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.02), trimMat);
    const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.02), trimMat);
    spokeV.position.y = -0.08;
    const topBand = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.045, 0.045), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    topBand.position.y = 0.175;
    swPivot.add(rim, hub, spokeH, spokeV, topBand);
    grp.add(swPivot);

    grp.visible = false;
    this.cockpitGroup = grp;
    this.steeringWheel = swPivot;
  }

  async loadFleet(onProgress) {
    const loader = new GLTFLoader();
    const types = ['supercar', 'coupe', 'taxi', 'police', 'bus', 'suv', 'van', 'helicopter', 'motorbike', 'santander_bike', 'tube_train'];
    for (let i = 0; i < types.length; i++) {
      const t = types[i];
      const gltf = await loader.loadAsync(`/models/vehicles/${t}.glb`);
      gltf.scene.traverse((obj) => {
        if (obj.isMesh) {
          const isChassis = obj.name.includes('chassis_deformable') || (obj.parent && obj.parent.name.includes('chassis_deformable')) || t === 'helicopter' || t === 'tube_train';
          obj.castShadow = isChassis;
          obj.receiveShadow = true;
        }
      });
      this.templates[t] = gltf.scene;
      if (onProgress) onProgress((i + 1) / (types.length + 1));
    }
    try {
      const drvGltf = await loader.loadAsync('/models/characters/driver_seated.glb');
      drvGltf.scene.traverse((obj) => {
        if (obj.isMesh) { obj.castShadow = false; obj.receiveShadow = true; }
      });
      this.templates.driver_seated = drvGltf.scene;
    } catch (err) {
      console.warn('Could not load driver_seated.glb:', err);
    }
    if (onProgress) onProgress(1.0);
  }

  spawnVehicle(type, x, z, rotY = 0, options = {}) {
    const tmplKey = type === 'fly_heli' ? 'helicopter' : type;
    const template = this.templates[tmplKey];
    if (!template) return null;
    const spec = VEHICLE_SPECS[type] || VEHICLE_SPECS.coupe;

    const root = new THREE.Group();
    root.position.set(x, options.y !== undefined ? options.y : this.roadY, z);
    root.rotation.y = rotY;

    // Grounded Contact AO Shadow beneath vehicle!
    const aoGeo = new THREE.PlaneGeometry(spec.halfW * 2.55, spec.halfL * 2.35);
    aoGeo.rotateX(-Math.PI / 2);
    const aoMesh = new THREE.Mesh(aoGeo, new THREE.MeshBasicMaterial({
      map: this.shadowTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
    }));
    aoMesh.position.y = 0.03;
    root.add(aoMesh);

    // Optional South Ken Customs Neon Underglow plane!
    const neonMesh = new THREE.Mesh(aoGeo, new THREE.MeshBasicMaterial({
      map: this.neonTex, color: 0x38bdf8, transparent: true, opacity: 0.72,
      blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    }));
    neonMesh.position.y = 0.04;
    neonMesh.visible = false;
    root.add(neonMesh);

    const tiltGroup = new THREE.Group();
    const model = template.clone(true);

    const wheels = { FL: null, FR: null, RL: null, RR: null };
    let lightbarBlue = null, lightbarRed = null, rotorMain = null, rotorTail = null;
    const taillightMats = [];
    const paintMats = [];
    const indicatorMats = { L: [], R: [] };

    model.traverse((obj) => {
      if (obj.name.startsWith('wheel_FL')) wheels.FL = obj;
      else if (obj.name.startsWith('wheel_FR')) wheels.FR = obj;
      else if (obj.name.startsWith('wheel_RL')) wheels.RL = obj;
      else if (obj.name.startsWith('wheel_RR')) wheels.RR = obj;
      else if (obj.name.startsWith('lightbar_blue')) lightbarBlue = obj;
      else if (obj.name.startsWith('lightbar_red')) lightbarRed = obj;
      else if (obj.name.startsWith('rotor_main')) rotorMain = obj;
      else if (obj.name.startsWith('rotor_tail')) rotorTail = obj;

      if (obj.isMesh && obj.material) {
        const isIndL = obj.name.startsWith('indicator_L') || (obj.parent && obj.parent.name.startsWith('indicator_L'));
        const isIndR = obj.name.startsWith('indicator_R') || (obj.parent && obj.parent.name.startsWith('indicator_R'));
        const cloneMat = (m) => {
          if (m.name && m.name.startsWith('Paint_')) {
            // Upgrade to photorealistic Automotive Clearcoat Physical PBR!
            const cm = new THREE.MeshPhysicalMaterial({
              name: m.name,
              color: options.color ? new THREE.Color(options.color) : m.color.clone(),
              roughness: 0.12,
              metalness: 0.76,
              clearcoat: 1.0,
              clearcoatRoughness: 0.045,
              envMapIntensity: 1.95,
            });
            paintMats.push(cm);
            return cm;
          }
          if (m.name && m.name.includes('Taillight')) {
            const cm = m.clone(); taillightMats.push(cm); return cm;
          }
          if (m.name && m.name.includes('Indicator')) {
            const cm = m.clone();
            if (isIndL) indicatorMats.L.push(cm);
            else if (isIndR) indicatorMats.R.push(cm);
            return cm;
          }
          if (m.name && (m.name.includes('Car_Glass') || m.name.includes('Car_Windshield'))) {
            // Glossy semi-transparent tinted automotive glass so interiors & seated drivers are clearly visible!
            const gm = m.clone();
            gm.transparent = true;
            gm.opacity = m.name.includes('Windshield') ? 0.36 : 0.42;
            gm.depthWrite = false;
            gm.roughness = 0.04;
            gm.metalness = 0.28;
            gm.envMapIntensity = 1.65;
            return gm;
          }
          if (m.name && (m.name.includes('PoliceBlue') || m.name.includes('PoliceRed'))) return m.clone();
          return m;
        };
        obj.material = Array.isArray(obj.material) ? obj.material.map(cloneMat) : cloneMat(obj.material);
      }
    });

    const steerPivots = {};
    const wheelBaseY = {};
    for (const k of ['FL', 'FR', 'RL', 'RR']) {
      if (wheels[k]) wheelBaseY[k] = wheels[k].position.y;
    }
    for (const k of ['FL', 'FR']) {
      const w = wheels[k];
      if (w && w.parent) {
        const p = new THREE.Group();
        p.position.copy(w.position);
        w.parent.add(p);
        w.position.set(0, 0, 0);
        p.add(w);
        steerPivots[k] = p;
      }
    }

    tiltGroup.add(model);

    // ---- SCULPTED ANIMATED SEATED UK RIGHT-HAND DRIVER (No more ghost cars!) ----
    let driverGroup = null, driverHead = null, driverJacketMat = null, driverHiVis = null, driverCap = null;
    const seatLayouts = {
      supercar: { pos: [0.34, 0.56, 0.14], scale: 0.90 },
      coupe:    { pos: [0.33, 0.58, 0.12], scale: 0.90 },
      police:   { pos: [0.35, 0.72, 0.08], scale: 0.95 },
      taxi:     { pos: [0.35, 0.94, -0.20], scale: 0.96 },
      suv:      { pos: [0.38, 1.00, -0.10], scale: 0.96 },
      van:      { pos: [0.38, 1.12, -1.08], scale: 0.95 },
      bus:      { pos: [0.50, 1.06, -4.40], scale: 0.96 },
      fly_heli: { pos: [0.36, 1.14, -1.42], scale: 0.94 },
    };
    const seatCfg = seatLayouts[type];
    if (seatCfg && this.templates.driver_seated) {
      const drv = this.templates.driver_seated.clone(true);
      drv.position.set(seatCfg.pos[0], seatCfg.pos[1], seatCfg.pos[2]);
      drv.scale.setScalar(seatCfg.scale);

      const skinPalette = [0xe8bfa0, 0xd6a17c, 0xb87e58, 0x8c583a, 0x623b26];
      const coatPalette = [0x152c52, 0x1e2533, 0x3b2a22, 0x22382b, 0x4f1c24, 0x2d323c, 0x5c4b37];
      const hairPalette = [0x14100d, 0x2e1e12, 0x543822, 0x8c683e, 0x42444a];
      const pickIdx = this.vehicles.length;

      const isPoliceUnit = type === 'police';
      drv.traverse((obj) => {
        if (obj.name === 'driver_head') driverHead = obj;
        else if (obj.name === 'driver_hivis') { driverHiVis = obj; obj.visible = isPoliceUnit; }
        else if (obj.name === 'driver_police_cap') { driverCap = obj; obj.visible = isPoliceUnit; }
        else if (obj.name === 'sunglasses_mesh') { obj.visible = isPoliceUnit || (pickIdx % 3 === 0); }

        if (obj.isMesh && obj.material) {
          const cloneDrvMat = (m) => {
            if (!m || !m.name) return m;
            if (m.name.startsWith('Char_Jacket')) {
              const cm = m.clone();
              cm.color.setHex(isPoliceUnit ? 0x0e1a36 : coatPalette[pickIdx % coatPalette.length]);
              driverJacketMat = cm;
              return cm;
            }
            if (m.name.startsWith('Char_Skin')) {
              const cm = m.clone();
              cm.color.setHex(skinPalette[pickIdx % skinPalette.length]);
              return cm;
            }
            if (m.name.startsWith('Char_Hair')) {
              const cm = m.clone();
              cm.color.setHex(hairPalette[(pickIdx * 2) % hairPalette.length]);
              return cm;
            }
            return m;
          };
          obj.material = Array.isArray(obj.material) ? obj.material.map(cloneDrvMat) : cloneDrvMat(obj.material);
        }
      });

      drv.visible = (options.aiMode || 'parked') !== 'parked';
      tiltGroup.add(drv);
      driverGroup = drv;
    }

    root.add(tiltGroup);

    const flameL = new THREE.Mesh(this.nitroGeo, this.nitroMat);
    const flameR = new THREE.Mesh(this.nitroGeo, this.nitroMat);
    flameL.position.set(-0.48, 0.34, spec.halfL + 0.38);
    flameR.position.set(0.48, 0.34, spec.halfL + 0.38);
    flameL.visible = false;
    flameR.visible = false;
    tiltGroup.add(flameL, flameR);

    this.scene.add(root);

    const v = {
      id: this.vehicles.length + 1,
      type,
      label: options.label || spec.label,
      category: spec.category,
      spec,
      root,
      tiltGroup,
      aoMesh,
      neonMesh,
      wheels,
      wheelBaseY,
      steerPivots,
      taillightMats,
      indicatorMats,
      paintMats,
      lightbarBlue,
      lightbarRed,
      rotorMain,
      rotorTail,
      rotorSpeed: 0,
      empTimer: 0,
      flameL,
      flameR,
      driverGroup,
      driverHead,
      driverJacketMat,
      driverHiVis,
      driverCap,

      pos: root.position,
      vel: new THREE.Vector3(),
      vy: 0,
      rotY,
      pitch: 0,
      roll: 0,
      rollVel: 0,       // Real 3D Barrel-Roll angular velocity!
      pitchVel: 0,
      upsideDown: false,
      steerAngle: 0,
      wheelSpin: 0,
      speed: 0,
      prevSpeed: 0,
      latAccel: 0,
      turnSignal: 0,    // -1 left, 0 off, +1 right amber turn indicator!
      susp: { FL: 0, FR: 0, RL: 0, RR: 0, vFL: 0, vFR: 0, vRL: 0, vRR: 0, heave: 0, vHeave: 0 },
      wheelCamber: { FL: 0, FR: 0, RL: 0, RR: 0 },
      driftAmount: 0,
      boost: 100,
      health: 100,
      grounded: true,
      sirenOn: !!options.sirenOn,
      isPlayer: false,
      aiMode: options.aiMode || 'parked',
      aiData: options.aiData || {},
      inStunt: false,
      stuntStartPos: new THREE.Vector3(),
      stuntRampName: '',
      cameraCooldown: 0,
      impactCooldown: 0,
      rimSparkTimer: 0,

      // Individual Tyre Blowout State & South Ken Customs Upgrades!
      tyresPopped: { FL: false, FR: false, RL: false, RR: false },
      upgrades: { turbo: false, armour: false, bulletproof: false, neonColor: null },
    };

    if (this.crashSys) this.crashSys.registerVehicle(v);
    this.vehicles.push(v);
    return v;
  }

  /** Apply South Ken Customs Paint Respray live to all paint meshes (even after vertex-color cloning)! */
  resprayVehicle(v, hexColor) {
    v.root.traverse((obj) => {
      if (!obj.isMesh || !obj.material) return;
      const list = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of list) {
        if (m.name && m.name.startsWith('Paint_')) {
          m.color.set(hexColor);
          m.needsUpdate = true;
        }
      }
    });
  }

  setNeonUnderglow(v, hexColor) {
    v.upgrades.neonColor = hexColor;
    if (hexColor) {
      v.neonMesh.material.color.set(hexColor);
      v.neonMesh.visible = true;
    } else {
      v.neonMesh.visible = false;
    }
  }

  /** Pop an individual tyre (from Met Police Spike Strips or brutal side impact)! */
  popTyre(v, corner) {
    if (!v || v.upgrades.bulletproof || v.tyresPopped[corner]) return false;
    v.tyresPopped[corner] = true;
    const w = v.wheels[corner];
    if (w) w.scale.set(1.0, 0.72, 0.72); // Visibly drops onto bare alloy rim!
    this.audio.playTyreBlowout();
    if (v.isPlayer && this.onTyreBlowout) this.onTyreBlowout(v, corner);
    return true;
  }

  repairTyresAndFlip(v) {
    for (const k of ['FL', 'FR', 'RL', 'RR']) {
      v.tyresPopped[k] = false;
      v.wheelCamber[k] = 0;
      if (v.wheels[k]) {
        v.wheels[k].scale.set(1, 1, 1);
        v.wheels[k].rotation.z = 0;
      }
    }
    v.roll = 0; v.rollVel = 0; v.pitch = 0; v.pitchVel = 0; v.upsideDown = false;
  }

  getForward(v, out = new THREE.Vector3()) { return out.set(-Math.sin(v.rotY), 0, -Math.cos(v.rotY)); }
  getRight(v, out = new THREE.Vector3()) { return out.set(Math.cos(v.rotY), 0, -Math.sin(v.rotY)); }

  getGroundHeightAndRamp(x, z) {
    let groundY = this.roadY;
    let activeRamp = null;
    for (const r of this.stuntRamps) {
      const dx = x - r.pos[0], dz = z - r.pos[2];
      const cos = Math.cos(r.rotY), sin = Math.sin(r.rotY);
      const localRight = dx * cos - dz * sin;
      const localFwd = -dx * sin - dz * cos;
      if (Math.abs(localRight) <= r.width * 0.5 + 0.6 && localFwd >= -r.length * 0.5 && localFwd <= r.length * 0.5) {
        const t = (localFwd + r.length * 0.5) / r.length;
        const ry = this.roadY + t * r.height;
        if (ry > groundY) { groundY = ry; activeRamp = { ramp: r, t, slope: r.height / r.length, localRight }; }
      }
    }
    return { groundY, activeRamp };
  }

  /** Find walkable / landable rooftop or ground elevation beneath (x, z) for helicopters & skydiving! */
  getSupportHeight(x, z, curY) {
    let h = this.getGroundHeightAndRamp(x, z).groundY;
    // South Kensington Tube Platform elevated stone deck
    if (x > 118 && x < 212 && z > 389 && z < 397 && curY >= 0.45) h = Math.max(h, 0.65);
    // Landing on building rooftops (City & Guilds 55.7m Helipad, Sherfield, Library, etc.)
    for (const c of this.colliders) {
      if (x >= c.minX + 0.5 && x <= c.maxX - 0.5 && z >= c.minZ + 0.5 && z <= c.maxZ - 0.5) {
        if (curY >= c.maxY - 1.2) h = Math.max(h, c.maxY);
      }
    }
    return h;
  }

  _stepHelicopterPhysics(v, dt, input, time) {
    const isWreck = v.damage && v.damage.exploded;
    const active = v.isPlayer && !isWreck && v.empTimer <= 0;
    const fwd = this.getForward(v);
    const right = this.getRight(v);

    const targetRotor = active ? 26.0 : (v.pos.y > this.roadY + 1.5 ? 16.0 : 0.0);
    v.rotorSpeed = THREE.MathUtils.lerp(v.rotorSpeed || 0, targetRotor, dt * 1.8);
    if (v.rotorMain) v.rotorMain.rotation.y += v.rotorSpeed * dt;
    if (v.rotorTail) v.rotorTail.rotation.x += v.rotorSpeed * 1.5 * dt;

    const throttle = active ? (input.throttle || 0) : 0;
    const steer = active ? (input.steer || 0) : 0;
    const climb = active ? (input.climb || 0) : (v.pos.y > this.roadY + 1.2 && !v.isPlayer ? -1.4 : 0);

    // Yaw & banking roll/pitch
    v.rotY += steer * 1.65 * dt;
    const targetPitch = active ? -throttle * 0.28 : (v.pos.y > this.roadY + 2 ? 0.32 : 0);
    const targetRoll = active ? steer * 0.34 : (v.pos.y > this.roadY + 2 ? 0.48 : 0);
    v.pitch = THREE.MathUtils.lerp(v.pitch, targetPitch, dt * 4.5);
    v.roll = THREE.MathUtils.lerp(v.roll, targetRoll, dt * 4.5);

    // Thrust along heading + collective vertical lift
    const thrust = throttle * 32.0;
    v.vel.x += fwd.x * thrust * dt;
    v.vel.z += fwd.z * thrust * dt;
    v.vel.x *= Math.exp(-1.15 * dt);
    v.vel.z *= Math.exp(-1.15 * dt);

    if (active) {
      const hoverVy = climb * 16.5;
      v.vy = THREE.MathUtils.lerp(v.vy, hoverVy, dt * 3.8);
    } else if (!v.grounded) {
      v.vy -= 14.5 * dt;
      v.rotY += dt * 2.8; // Pilotless chopper spins downward!
    } else {
      v.vy = 0;
    }

    v.pos.x = THREE.MathUtils.clamp(v.pos.x + v.vel.x * dt, -415, 415);
    v.pos.z = THREE.MathUtils.clamp(v.pos.z + v.vel.z * dt, -520, 415);
    v.pos.y = THREE.MathUtils.clamp(v.pos.y + v.vy * dt, this.roadY, 165);

    // 3D Mid-Air Building Wall Collisions for Helicopter (so you bounce off Queen's Tower instead of clipping!)
    const hr = 2.6;
    for (const c of this.colliders) {
      if (v.pos.y >= c.maxY - 0.6 || v.pos.y + 2.8 < c.minY) continue;
      const cx = THREE.MathUtils.clamp(v.pos.x, c.minX, c.maxX);
      const cz = THREE.MathUtils.clamp(v.pos.z, c.minZ, c.maxZ);
      const dx = v.pos.x - cx, dz = v.pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < hr * hr && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const nx = dx / d, nz = dz / d;
        v.pos.x += nx * (hr - d);
        v.pos.z += nz * (hr - d);
        const vn = v.vel.x * nx + v.vel.z * nz;
        if (vn < 0) {
          v.vel.x -= nx * vn * 1.4;
          v.vel.z -= nz * vn * 1.4;
          if (Math.abs(vn) > 6 && this.crashSys) {
            this.crashSys.spawnSparks(cx, v.pos.y + 1.2, cz, nx, nz, 8);
            this.audio.playCrash(0.45, false);
          }
        }
      }
    }

    const floorY = this.getSupportHeight(v.pos.x, v.pos.z, v.pos.y);
    if (v.pos.y <= floorY + 0.05) {
      if (!v.grounded && v.vy < -11.5 && this.crashSys && !isWreck) {
        this.crashSys.explodeVehicle(v, this.vehicles);
      }
      v.pos.y = floorY;
      v.vy = 0;
      v.grounded = true;
      v.pitch = THREE.MathUtils.lerp(v.pitch, 0, dt * 8);
      v.roll = THREE.MathUtils.lerp(v.roll, 0, dt * 8);
    } else {
      v.grounded = false;
    }

    v.speed = Math.hypot(v.vel.x, v.vel.z);
    v.driftAmount = 0;
    if (v.driverGroup) {
      v.driverGroup.visible = v.isPlayer || v.aiMode !== 'parked';
      if (v.driverHead) v.driverHead.rotation.y = THREE.MathUtils.lerp(v.driverHead.rotation.y, steer * 0.45, dt * 6);
    }
    v.root.rotation.y = v.rotY;
    v.tiltGroup.rotation.x = v.pitch;
    v.tiltGroup.rotation.z = v.roll;
    v.aoMesh.position.y = Math.max(0.03, floorY - v.pos.y + 0.03);
    v.aoMesh.material.opacity = THREE.MathUtils.clamp(0.85 - (v.pos.y - floorY) * 0.015, 0.06, 0.85);
  }

  stepVehiclePhysics(v, dt, input, time) {
    if (v.empTimer > 0) {
      v.empTimer = Math.max(0, v.empTimer - dt);
      if (this.crashSys && Math.random() < 0.25) {
        this.crashSys.spawnSparks(v.pos.x, v.pos.y + 0.9, v.pos.z, 0, 0, 2);
      }
    }
    if (v.spec.isHeli) {
      this._stepHelicopterPhysics(v, dt, input, time);
      return;
    }

    const s = v.spec;
    const isWreck = (v.damage && v.damage.exploded) || v.empTimer > 0;
    const fwd = this.getForward(v);
    const right = this.getRight(v);

    if (v.impactCooldown > 0) v.impactCooldown -= dt;

    // Count popped tyres for steering pull, speed penalty & bare-rim sparks!
    const poppedLeft = (v.tyresPopped.FL ? 1 : 0) + (v.tyresPopped.RL ? 1 : 0);
    const poppedRight = (v.tyresPopped.FR ? 1 : 0) + (v.tyresPopped.RR ? 1 : 0);
    const poppedCount = poppedLeft + poppedRight;

    let vFwd = v.vel.x * fwd.x + v.vel.z * fwd.z;
    let vLat = v.vel.x * right.x + v.vel.z * right.z;

    const throttle = (isWreck || v.upsideDown) ? 0 : (input.throttle || 0);
    let steerIn = isWreck ? 0 : (input.steer || 0);
    const handbrake = isWreck ? true : !!input.handbrake;
    const nitro = !isWreck && !v.upsideDown && !!input.nitro && v.boost > 2 && throttle > 0.1;

    // GTA V Roof-Flip Recovery: Hold A or D when flipped upside-down to roll upright!
    if (v.upsideDown && !isWreck && Math.abs(steerIn) > 0.1) {
      v.rollVel -= steerIn * 7.5 * dt;
    }

    // Popped tyres pull the steering & wobble!
    if (poppedCount > 0 && Math.abs(vFwd) > 4) {
      steerIn += (poppedLeft - poppedRight) * 0.24 + Math.sin(time * 18) * 0.08 * poppedCount;
    }

    const turboMult = v.upgrades.turbo ? 1.22 : 1.0;
    const dmgPowerMult = (v.health < 40 ? 0.74 : 1.0) * (1.0 - poppedCount * 0.13) * turboMult;

    const speedAbs = Math.abs(vFwd);
    const speedFactor = THREE.MathUtils.clamp(speedAbs / 8.0, 0.0, 1.0);
    const highSpeedDamp = 1.0 / (1.0 + speedAbs * 0.022);
    v.steerAngle = THREE.MathUtils.lerp(v.steerAngle, THREE.MathUtils.clamp(steerIn, -1, 1) * 0.58 * highSpeedDamp, Math.min(1, dt * 11));

    if (v.grounded && !v.upsideDown) {
      if (throttle > 0.05) {
        if (vFwd < -1.0) vFwd += s.brake * dt;
        else {
          const cap = (nitro ? s.maxSpeed * 1.24 : s.maxSpeed) * dmgPowerMult;
          const curve = Math.max(0.22, 1.0 - (vFwd / cap) * 0.65);
          vFwd += (s.accel * (nitro ? 1.55 : 1.0) + (nitro ? s.nitroPower : 0)) * dmgPowerMult * curve * throttle * dt;
          if (vFwd > cap) vFwd = THREE.MathUtils.lerp(vFwd, cap, dt * 4);
        }
      } else if (throttle < -0.05) {
        if (vFwd > 1.2) vFwd -= s.brake * Math.abs(throttle) * dt;
        else vFwd = Math.max(-16.0, vFwd - s.accel * 0.52 * Math.abs(throttle) * dt);
      } else {
        vFwd *= Math.exp((isWreck ? -3.2 : -0.85) * dt);
        if (Math.abs(vFwd) < 0.08) vFwd = 0;
      }

      if (handbrake) vFwd *= Math.exp(-2.1 * dt);
      if (nitro) v.boost = Math.max(0, v.boost - 28 * dt);
      else v.boost = Math.min(100, v.boost + 11 * dt);

      const dirSign = vFwd >= -0.2 ? 1 : -1;
      const driftMult = handbrake && speedAbs > 9 ? 1.48 : 1.0;
      v.rotY += THREE.MathUtils.clamp(steerIn, -1, 1) * s.turnRate * highSpeedDamp * speedFactor * driftMult * dirSign * dt;

      this.getForward(v, fwd);
      this.getRight(v, right);

      const grip = (handbrake ? s.driftGrip : s.grip) * (poppedCount > 0 ? 0.52 : 1.0);
      if (handbrake && Math.abs(steerIn) > 0.1 && speedAbs > 10) vLat -= steerIn * speedAbs * 0.16 * dt;
      vLat *= Math.exp(-grip * dt);
    } else if (v.upsideDown) {
      // Sliding on roof with metallic sparks!
      vFwd *= Math.exp(-2.2 * dt);
      vLat *= Math.exp(-2.2 * dt);
      if (speedAbs > 3.5 && this.crashSys && Math.random() < 0.45) {
        this.crashSys.spawnSparks(v.pos.x, this.roadY + 0.25, v.pos.z, 0, 0, 3);
      }
    } else {
      v.rotY += steerIn * 0.45 * dt;
    }

    v.vel.x = fwd.x * vFwd + right.x * vLat;
    v.vel.z = fwd.z * vFwd + right.z * vLat;
    const accelFwd = (vFwd - (v.prevSpeed || 0)) / Math.max(0.008, dt);
    v.prevSpeed = vFwd;
    v.latAccel = THREE.MathUtils.lerp(v.latAccel || 0, steerIn * speedAbs * 0.42 + vLat * 0.6, Math.min(1, dt * 8));
    v.speed = vFwd;

    const prevG = this.getGroundHeightAndRamp(v.pos.x, v.pos.z);
    v.pos.x += v.vel.x * dt;
    v.pos.z += v.vel.z * dt;
    const nextG = this.getGroundHeightAndRamp(v.pos.x, v.pos.z);

    if (v.grounded) {
      if (prevG.activeRamp && !nextG.activeRamp && prevG.activeRamp.t > 0.55 && vFwd > 14) {
        v.grounded = false;
        v.vy = vFwd * prevG.activeRamp.slope * 1.18 + 3.4;
        if (Math.abs(prevG.activeRamp.localRight) > 1.5 && vFwd > 26 && v.type !== 'bus') {
          v.rollVel = Math.sign(prevG.activeRamp.localRight) * (3.2 + vFwd * 0.08);
        }
        if (v.isPlayer) {
          v.inStunt = true;
          v.stuntStartPos.copy(v.pos);
          v.stuntRampName = prevG.activeRamp.ramp.name;
          this.audio.playStuntWhoosh();
        }
      } else if (nextG.groundY < v.pos.y - 0.5) {
        v.grounded = false;
      } else {
        v.pos.y = nextG.groundY;
        v.vy = 0;
      }
    } else {
      v.vy -= 24.5 * dt;
      v.pos.y += v.vy * dt;
      if (v.pos.y <= nextG.groundY) {
        v.pos.y = nextG.groundY;
        v.grounded = true;
        // Landing impact impulse compresses all 4 spring-damper shock absorbers!
        v.susp.vHeave = Math.max(-2.6, Math.min(-0.4, v.vy * 0.16));
        if (v.vy < -10 && v.isPlayer) {
          this.audio.playCrash(Math.min(0.65, Math.abs(v.vy) / 22), Math.abs(v.vy) > 14);
          this.crashSys.cameraTrauma = Math.min(1, this.crashSys.cameraTrauma + 0.30);
        }
        v.vy = 0;
        if (v.inStunt) {
          const dist = Math.hypot(v.pos.x - v.stuntStartPos.x, v.pos.z - v.stuntStartPos.z);
          if (dist > 14 && this.onStuntComplete) this.onStuntComplete(v.stuntRampName, Math.round(dist));
          v.inStunt = false;
        }
      }
    }

    // ---- INDEPENDENT 4-WHEEL SPRING-DAMPER SUSPENSION PHYSICS ----
    const su = v.susp;
    const kSpring = v.type === 'bus' ? 42 : v.type === 'suv' ? 52 : 68;
    const kDamp = v.type === 'bus' ? 8.5 : 10.5;
    // Center heave bounce (compressed on jump landings & kerb hits)
    su.vHeave += (-kSpring * su.heave - kDamp * su.vHeave) * dt;
    su.heave = THREE.MathUtils.clamp(su.heave + su.vHeave * dt, -0.22, 0.16);

    const wCorners = [
      ['FL', -s.halfW * 0.85,  s.halfL * 0.62,  1, -1],
      ['FR',  s.halfW * 0.85,  s.halfL * 0.62,  1,  1],
      ['RL', -s.halfW * 0.85, -s.halfL * 0.62, -1, -1],
      ['RR',  s.halfW * 0.85, -s.halfL * 0.62, -1,  1],
    ];
    for (const [k, rxOff, fyOff, fSign, sSign] of wCorners) {
      let targetComp = 0;
      if (v.grounded && !v.upsideDown) {
        const wx = v.pos.x + right.x * rxOff + fwd.x * fyOff;
        const wz = v.pos.z + right.z * rxOff + fwd.z * fyOff;
        const wGround = this.getGroundHeightAndRamp(wx, wz).groundY;
        const roadBump = (wGround - nextG.groundY) * 0.7 + Math.sin(wx * 0.85 + wz * 0.72) * Math.min(0.018, speedAbs * 0.0008);
        // Weight transfer: braking compresses front (fSign=+1), launch squats rear (fSign=-1), cornering compresses outer side!
        const weightShift = THREE.MathUtils.clamp(-accelFwd * 0.0042 * fSign - v.latAccel * 0.0085 * sSign, -0.10, 0.11);
        targetComp = THREE.MathUtils.clamp(roadBump + weightShift - su.heave, -0.14, 0.16);
      } else {
        targetComp = -0.11; // Wheels droop downward while airborne!
      }
      const vk = 'v' + k;
      su[vk] += ((targetComp - su[k]) * kSpring - su[vk] * kDamp) * dt;
      su[k] = THREE.MathUtils.clamp(su[k] + su[vk] * dt, -0.15, 0.18);
    }

    // 3D Roll / Barrel-Roll & Flip Integration!
    if (Math.abs(v.rollVel) > 0.05 || Math.abs(v.roll) > 0.25) {
      v.roll += v.rollVel * dt;
      while (v.roll > Math.PI) v.roll -= Math.PI * 2;
      while (v.roll < -Math.PI) v.roll += Math.PI * 2;
      if (v.grounded) {
        v.rollVel *= Math.exp(-3.6 * dt);
        const absR = Math.abs(v.roll);
        if (absR > 1.85) {
          v.upsideDown = true;
          const targetRoof = v.roll >= 0 ? Math.PI : -Math.PI;
          v.roll = THREE.MathUtils.lerp(v.roll, targetRoof, dt * 4.5);
        } else {
          v.upsideDown = false;
          v.roll = THREE.MathUtils.lerp(v.roll, 0, dt * 6.5);
        }
      } else {
        v.rollVel *= Math.exp(-0.35 * dt);
      }
    } else {
      v.upsideDown = false;
      if (s.isBike) {
        // Authentic dramatic motorcycle banking lean into turns!
        const bikeLean = THREE.MathUtils.clamp(steerIn * speedFactor * 0.56, -0.58, 0.58);
        v.roll = THREE.MathUtils.lerp(v.roll, bikeLean, Math.min(1, dt * 9));
      } else {
        const suspRoll = ((su.FL + su.RL) - (su.FR + su.RR)) * 0.36;
        const targetRoll = THREE.MathUtils.clamp(suspRoll - steerIn * speedFactor * 0.055 - vLat * 0.010, -0.18, 0.18);
        v.roll = THREE.MathUtils.lerp(v.roll, targetRoll, Math.min(1, dt * 10));
      }
    }

    // Keep vehicle chassis raised cleanly above ground when flipped onto roof + subtle heave travel!
    const flipLift = Math.sin(Math.abs(v.roll) * 0.5) * (v.type === 'bus' ? 1.8 : 1.05);
    v.tiltGroup.position.y = flipLift + (v.upsideDown ? 0 : su.heave);

    v.pos.x = THREE.MathUtils.clamp(v.pos.x, -415, 415);
    v.pos.z = THREE.MathUtils.clamp(v.pos.z, -520, 415);

    this._resolveBuildingCollisions(v);

    // Continuous bare-metal rim sparks on popped tyres or bent axles!
    if (poppedCount > 0 && speedAbs > 6 && v.grounded && !v.upsideDown && this.crashSys) {
      v.rimSparkTimer += dt;
      if (v.rimSparkTimer >= 0.09) {
        v.rimSparkTimer = 0;
        for (const k of ['FL', 'FR', 'RL', 'RR']) {
          if (!v.tyresPopped[k] || !v.wheels[k]) continue;
          const wp = new THREE.Vector3();
          v.wheels[k].getWorldPosition(wp);
          this.crashSys.spawnSparks(wp.x, this.roadY + 0.14, wp.z, -fwd.x, -fwd.z, 2);
        }
      }
    }

    const slip = Math.abs(vLat);
    v.driftAmount = v.grounded && !v.upsideDown && speedAbs > 7 ? THREE.MathUtils.clamp((slip - 2.2) / 9.0, 0, 1) : 0;

    let targetPitch = 0;
    if (!v.grounded) targetPitch = THREE.MathUtils.clamp(v.vy * 0.028, -0.34, 0.36);
    else if (nextG.activeRamp) targetPitch = Math.atan(nextG.activeRamp.slope) * (vFwd >= 0 ? 1 : -1);
    else {
      // Real suspension-derived nose-dive under braking & rear squat / bike wheelie under hard launch!
      const wheelie = s.isBike && throttle > 0.6 && (nitro || (speedAbs > 4 && speedAbs < 24)) ? 0.24 : 0;
      const suspPitch = ((su.RL + su.RR) - (su.FL + su.FR)) * 0.30;
      targetPitch = THREE.MathUtils.clamp(suspPitch + wheelie + (nitro ? 0.026 : 0), -0.14, 0.28);
    }

    v.pitch = THREE.MathUtils.lerp(v.pitch, targetPitch, Math.min(1, dt * 10));
    v.root.rotation.y = v.rotY;
    v.tiltGroup.rotation.x = v.pitch;
    v.tiltGroup.rotation.z = v.roll;

    v.aoMesh.position.y = Math.max(0.03, nextG.groundY - v.pos.y + 0.03);
    v.aoMesh.material.opacity = THREE.MathUtils.clamp(1.0 - (v.pos.y - nextG.groundY) * 0.14, 0.12, 0.9);

    v.wheelSpin -= (vFwd / s.wheelRadius) * dt;
    if (v.steerPivots.FL) {
      v.steerPivots.FL.rotation.y = v.steerAngle;
      v.steerPivots.FL.position.y = (v.wheelBaseY.FL ?? s.wheelRadius) + su.FL * 0.65;
    }
    if (v.steerPivots.FR) {
      v.steerPivots.FR.rotation.y = v.steerAngle;
      v.steerPivots.FR.position.y = (v.wheelBaseY.FR ?? s.wheelRadius) + su.FR * 0.65;
    }
    for (const k of ['FL', 'FR', 'RL', 'RR']) {
      if (v.wheels[k]) {
        v.wheels[k].rotation.x = v.wheelSpin;
        v.wheels[k].rotation.z = v.wheelCamber[k] || 0;
        if (k === 'RL' || k === 'RR') {
          v.wheels[k].position.y = (v.wheelBaseY[k] ?? s.wheelRadius) + su[k] * 0.65;
        }
      }
    }

    if (v.driverGroup) {
      const occupied = v.isPlayer || (v.aiMode !== 'parked' && !isWreck);
      if (!v.isPlayer) v.driverGroup.visible = occupied;
      if (v.driverHiVis) v.driverHiVis.visible = !v.isPlayer && v.type === 'police';
      if (v.driverCap) v.driverCap.visible = !v.isPlayer && v.type === 'police';
      if (occupied) {
        if (v.driverHead) {
          v.driverHead.rotation.y = THREE.MathUtils.lerp(v.driverHead.rotation.y, v.steerAngle * 0.72, Math.min(1, dt * 8));
        }
        v.driverGroup.rotation.z = THREE.MathUtils.lerp(v.driverGroup.rotation.z, -v.steerAngle * 0.14, Math.min(1, dt * 8));
      }
    }

    const braking = !isWreck && ((throttle < -0.05 && vFwd > 1.0) || handbrake || input.brakeLights);
    for (const tm of v.taillightMats) tm.emissiveIntensity = isWreck ? 0 : (braking ? 7.8 : 2.0);

    // Flashing Amber Turn Indicators (AI traffic turning or player sharp steering)!
    if (v.indicatorMats) {
      const blink = Math.floor(time * 3.6) % 2 === 0;
      const sig = isWreck ? 0 : (v.turnSignal || 0);
      const iL = sig < 0 && blink ? 6.5 : 0.15;
      const iR = sig > 0 && blink ? 6.5 : 0.15;
      for (const im of v.indicatorMats.L) im.emissiveIntensity = iL;
      for (const im of v.indicatorMats.R) im.emissiveIntensity = iR;
    }

    v.flameL.visible = nitro;
    v.flameR.visible = nitro;
    if (nitro) {
      const f = 0.8 + Math.random() * 0.55;
      v.flameL.scale.set(1, 1, f);
      v.flameR.scale.set(1, 1, f);
    }

    if (v.driftAmount > 0.25 && v.grounded && !isWreck && Math.random() < 0.65) {
      for (const side of [-1, 1]) {
        const rx = v.pos.x - fwd.x * (s.halfL * 0.62) + right.x * (side * s.halfW * 0.78);
        const rz = v.pos.z - fwd.z * (s.halfL * 0.62) + right.z * (side * s.halfW * 0.78);
        this._spawnDriftSmoke(rx, v.pos.y + 0.18, rz);
        this._stampSkidmark(rx, v.pos.y + 0.025, rz, v.rotY);
      }
    }

    if (v.type === 'police') {
      const active = v.sirenOn && !isWreck;
      if (active) {
        const phase = Math.floor(time * 9.5) % 2 === 0;
        if (v.lightbarBlue && !v.damage.detached.has('lightbar_blue')) v.lightbarBlue.material.emissiveIntensity = phase ? 12.0 : 0.4;
        if (v.lightbarRed && !v.damage.detached.has('lightbar_red')) v.lightbarRed.material.emissiveIntensity = !phase ? 12.0 : 0.4;
      }
    }

    if (v.isPlayer && !isWreck) {
      if (v.cameraCooldown > 0) v.cameraCooldown -= dt;
      else {
        const mph = Math.abs(vFwd) * 2.237;
        for (const cam of this.manifest.speedCameras || []) {
          if (mph > cam.limitMph + 16 && Math.hypot(v.pos.x - cam.pos[0], v.pos.z - cam.pos[2]) < 14) {
            v.cameraCooldown = 14;
            if (this.onSpeedCameraTriggered) this.onSpeedCameraTriggered(cam, Math.round(mph));
            break;
          }
        }
      }
    }
  }

  _resolveBuildingCollisions(v) {
    const r = Math.max(v.spec.halfW, v.spec.halfL * 0.52);
    for (const c of this.colliders) {
      if (v.pos.y > c.maxY || v.pos.y + 2.2 < c.minY) continue;
      const cx = THREE.MathUtils.clamp(v.pos.x, c.minX, c.maxX);
      const cz = THREE.MathUtils.clamp(v.pos.z, c.minZ, c.maxZ);
      const dx = v.pos.x - cx, dz = v.pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        const d = Math.sqrt(d2);
        let nx = 0, nz = 0, pen = 0;
        if (d > 0.0001) { nx = dx / d; nz = dz / d; pen = r - d; }
        else {
          const dMinX = Math.abs(v.pos.x - c.minX), dMaxX = Math.abs(c.maxX - v.pos.x);
          const dMinZ = Math.abs(v.pos.z - c.minZ), dMaxZ = Math.abs(c.maxZ - v.pos.z);
          const m = Math.min(dMinX, dMaxX, dMinZ, dMaxZ);
          if (m === dMinX) { nx = -1; pen = dMinX + r; }
          else if (m === dMaxX) { nx = 1; pen = dMaxX + r; }
          else if (m === dMinZ) { nz = -1; pen = dMinZ + r; }
          else { nz = 1; pen = dMaxZ + r; }
        }
        v.pos.x += nx * pen;
        v.pos.z += nz * pen;

        const vn = v.vel.x * nx + v.vel.z * nz;
        if (vn < 0) {
          const impact = Math.abs(vn);
          v.vel.x -= nx * vn * 1.32;
          v.vel.z -= nz * vn * 1.32;
          v.vel.multiplyScalar(0.80);

          if (impact > 5.0 && v.impactCooldown <= 0) {
            v.impactCooldown = 0.22;
            const hitPos = new THREE.Vector3(cx, v.pos.y + 0.65, cz);
            const norm = new THREE.Vector3(nx, 0, nz);
            const dmgScale = v.upgrades.armour ? 0.5 : 1.0;
            if (this.crashSys) this.crashSys.handleImpact(v, hitPos, norm, impact * dmgScale, v.isPlayer);
            // Massive glancing wall smash (> 26 m/s) can kick car into a dramatic roll!
            if (impact > 26 && v.type !== 'bus') {
              v.rollVel += (Math.random() < 0.5 ? 1 : -1) * 4.5;
              v.vy = Math.max(v.vy, 4.2);
              v.grounded = false;
            }
            if (v.isPlayer && this.onCollision) this.onCollision(v, c.tag, impact, null);
          }
        }
      }
    }
  }

  resolveVehicleToVehicleCollisions() {
    const n = this.vehicles.length;
    for (let i = 0; i < n; i++) {
      const a = this.vehicles[i];
      const ra = a.spec.halfL * 0.62;
      for (let j = i + 1; j < n; j++) {
        const b = this.vehicles[j];
        const rb = b.spec.halfL * 0.62;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const minD = ra + rb;
        const d2 = dx * dx + dz * dz;
        if (d2 < minD * minD && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          const nx = dx / d, nz = dz / d;
          const overlap = minD - d;
          const totalM = a.spec.mass + b.spec.mass;
          const rA = b.spec.mass / totalM, rB = a.spec.mass / totalM;

          a.pos.x -= nx * overlap * rA; a.pos.z -= nz * overlap * rA;
          b.pos.x += nx * overlap * rB; b.pos.z += nz * overlap * rB;

          const rvx = b.vel.x - a.vel.x, rvz = b.vel.z - a.vel.z;
          const vn = rvx * nx + rvz * nz;
          if (vn < 0) {
            const jImp = -1.35 * vn;
            a.vel.x -= nx * jImp * rA; a.vel.z -= nz * jImp * rA;
            b.vel.x += nx * jImp * rB; b.vel.z += nz * jImp * rB;

            const impact = Math.abs(vn);
            if (impact > 4.8) {
              const hitPos = new THREE.Vector3((a.pos.x + b.pos.x) * 0.5, 0.72, (a.pos.z + b.pos.z) * 0.5);
              if (this.crashSys) {
                if (a.impactCooldown <= 0) {
                  a.impactCooldown = 0.22;
                  const sA = a.upgrades.armour ? 0.5 : 1.0;
                  this.crashSys.handleImpact(a, hitPos, new THREE.Vector3(-nx, 0, -nz), impact * (0.6 + rA) * sA, a.isPlayer);
                }
                if (b.impactCooldown <= 0) {
                  b.impactCooldown = 0.22;
                  const sB = b.upgrades.armour ? 0.5 : 1.0;
                  this.crashSys.handleImpact(b, hitPos, new THREE.Vector3(nx, 0, nz), impact * (0.6 + rB) * sB, b.isPlayer);
                }
              }
              // Massive high-speed T-bone flips the lighter car through the air!
              if (impact > 21) {
                const victim = a.spec.mass <= b.spec.mass ? a : b;
                if (victim.type !== 'bus') {
                  victim.rollVel += (Math.random() < 0.5 ? 1 : -1) * (4.2 + impact * 0.14);
                  victim.vy = Math.max(victim.vy, 4.8);
                  victim.grounded = false;
                }
              }
              if ((a.isPlayer || b.isPlayer) && this.onCollision) {
                this.onCollision(a.isPlayer ? a : b, `vehicle_${(a.isPlayer ? b : a).type}`, impact, a.isPlayer ? b : a);
              }
            }
          }
        }
      }
    }
  }

  updatePlayerHeadlightsAndCockpit(v, isDark, isCockpitMode) {
    // Keep player's seated 3D driver visible from outside, but hidden in First-Person Cockpit so camera never clips head!
    for (const veh of this.vehicles) {
      if (veh.driverGroup && veh.isPlayer) {
        veh.driverGroup.visible = !isCockpitMode && !(veh.damage && veh.damage.exploded);
      } else if (veh.driverGroup && veh.aiMode === 'parked') {
        veh.driverGroup.visible = false;
      }
    }

    // Attach & animate First-Person Steering Cockpit (only for enclosed 4-wheel cars/buses, NOT bikes or helicopters!)
    if (v && isCockpitMode && !v.spec.isBike && !v.spec.isHeli && !(v.damage && v.damage.exploded)) {
      if (this.cockpitGroup.parent !== v.tiltGroup) v.tiltGroup.add(this.cockpitGroup);
      this.cockpitGroup.visible = true;
      this.cockpitGroup.position.y = v.type === 'bus' ? 1.1 : v.type === 'suv' || v.type === 'van' ? 0.35 : 0.0;
      this.steeringWheel.rotation.z = v.steerAngle * 3.8; // Crisp 220-deg steering wheel rotation!
      const spdFrac = THREE.MathUtils.clamp(Math.abs(v.speed) / v.spec.maxSpeed, 0.08, 1.0);
      this.cockpitRpmBar.scale.x = spdFrac;
      if (this.cockpitCrackedGlass) {
        this.cockpitCrackedGlass.visible = !!(v.damage && v.damage.windshieldState === 1);
      }
    } else {
      this.cockpitGroup.visible = false;
    }

    if (!v || !this.headlightsOn || (v.damage && v.damage.exploded)) {
      this.headlightL.intensity = 0; this.headlightR.intensity = 0;
      this.headConeL.visible = false; this.headConeR.visible = false;
      return;
    }

    const fwd = this.getForward(v);
    const right = this.getRight(v);
    const s = v.spec, p = v.pos;

    // Helicopter Downward Sweeping Nose Searchlight!
    if (s.isHeli) {
      this.headlightL.intensity = isDark ? 120.0 : 22.0;
      this.headlightR.intensity = 0;
      this.headlightL.position.set(p.x + fwd.x * 2.4, p.y + 0.6, p.z + fwd.z * 2.4);
      this.headlightTargetL.position.set(p.x + fwd.x * 24, this.roadY, p.z + fwd.z * 24);
      this.headlightTargetL.updateMatrixWorld();
      this.headConeL.visible = isDark && !isCockpitMode;
      this.headConeR.visible = false;
      if (this.headConeL.visible) {
        this.headConeL.position.set(p.x + fwd.x * 2.4, p.y + 0.5, p.z + fwd.z * 2.4);
        this.headConeL.lookAt(p.x + fwd.x * 24, this.roadY, p.z + fwd.z * 24);
      }
      return;
    }
    const baseI = isDark ? 68.0 : 12.0;

    const lAlive = !(v.damage && v.damage.headlightDead.L);
    const rAlive = !(v.damage && v.damage.headlightDead.R);
    this.headlightL.intensity = lAlive ? baseI : 0;
    this.headlightR.intensity = rAlive ? baseI : 0;

    const fx = p.x + fwd.x * (s.halfL - 0.1), fz = p.z + fwd.z * (s.halfL - 0.1);
    const lx = fx - right.x * (s.halfW * 0.65), lz = fz - right.z * (s.halfW * 0.65);
    const rx = fx + right.x * (s.halfW * 0.65), rz = fz + right.z * (s.halfW * 0.65);

    this.headlightL.position.set(lx, p.y + 0.82, lz);
    this.headlightR.position.set(rx, p.y + 0.82, rz);
    this.headlightTargetL.position.set(lx + fwd.x * 26, p.y - 0.2, lz + fwd.z * 26);
    this.headlightTargetR.position.set(rx + fwd.x * 26, p.y - 0.2, rz + fwd.z * 26);
    this.headlightTargetL.updateMatrixWorld();
    this.headlightTargetR.updateMatrixWorld();

    // Volumetric Mist Headlight Cones (visible at sunset/night/dawn when lights are intact!)
    this.headConeL.visible = isDark && lAlive && !isCockpitMode;
    this.headConeR.visible = isDark && rAlive && !isCockpitMode;
    if (this.headConeL.visible) {
      this.headConeL.position.set(lx, p.y + 0.72, lz);
      this.headConeL.rotation.set(-0.08, v.rotY, 0);
    }
    if (this.headConeR.visible) {
      this.headConeR.position.set(rx, p.y + 0.72, rz);
      this.headConeR.rotation.set(-0.08, v.rotY, 0);
    }
  }

  _spawnDriftSmoke(x, y, z) {
    if (this.driftSmoke.length > 44) return;
    const mat = (this.crashSys && this.crashSys.matSteamWhite) ? this.crashSys.matSteamWhite : null;
    const m = mat ? new THREE.Sprite(mat) : new THREE.Mesh(this.smokeGeo, this.smokeMat);
    m.position.set(x + (Math.random() - 0.5) * 0.3, y + 0.18, z + (Math.random() - 0.5) * 0.3);
    m.scale.setScalar(1.2);
    this.scene.add(m);
    this.driftSmoke.push({ mesh: m, vx: (Math.random() - 0.5) * 1.4, vy: 1.3 + Math.random(), vz: (Math.random() - 0.5) * 1.4, life: 0.65, maxLife: 0.65 });
  }

  _stampSkidmark(x, y, z, rotY) {
    const m = this.skidmarks[this.skidIdx];
    this.skidIdx = (this.skidIdx + 1) % this.skidmarks.length;
    m.position.set(x, y, z); m.rotation.y = rotY; m.visible = true;
  }

  updateSharedPoliceLight(focusPos, time) {
    if (!this.sharedPoliceLight) return;
    let best = null, bestD2 = 120 * 120;
    for (const v of this.vehicles) {
      if (v.type !== 'police' || !v.sirenOn || (v.damage && v.damage.exploded)) continue;
      const d2 = (v.pos.x - focusPos.x) ** 2 + (v.pos.z - focusPos.z) ** 2;
      if (d2 < bestD2) { bestD2 = d2; best = v; }
    }
    if (best) {
      const phase = Math.floor(time * 9.5) % 2 === 0;
      this.sharedPoliceLight.position.set(best.pos.x, best.pos.y + 2.2, best.pos.z);
      this.sharedPoliceLight.color.setHex(phase ? 0x1d6eff : 0xff2222);
      this.sharedPoliceLight.intensity = 30.0;
    } else {
      this.sharedPoliceLight.intensity = 0;
    }
  }

  updateDriftFX(dt) {
    for (let i = this.driftSmoke.length - 1; i >= 0; i--) {
      const p = this.driftSmoke[i];
      p.life -= dt;
      if (p.life <= 0) { this.scene.remove(p.mesh); this.driftSmoke.splice(i, 1); continue; }
      p.mesh.position.x += p.vx * dt; p.mesh.position.y += p.vy * dt; p.mesh.position.z += p.vz * dt;
      const t = p.life / p.maxLife;
      p.mesh.scale.setScalar((1.2 + (1.0 - t) * 2.6) * Math.min(1, t * 2.8));
    }
  }

  findNearestVehicle(pos, maxDist = 6.2) {
    let best = null, bestD = maxDist;
    for (const v of this.vehicles) {
      if (v.damage && v.damage.exploded) continue;
      if (Math.abs(v.pos.y - pos.y) > 4.5) continue; // Respect vertical altitude (e.g. rooftop helipad vs street)!
      const d = Math.hypot(v.pos.x - pos.x, v.pos.z - pos.z);
      const reach = maxDist + (v.type === 'bus' || v.spec.isHeli ? 2.5 : 0);
      if (d < Math.min(bestD + (v.type === 'bus' || v.spec.isHeli ? 2.5 : 0), reach)) { bestD = d; best = v; }
    }
    return best;
  }
}
