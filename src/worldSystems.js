/**
 * Living South Kensington Open-World AI:
 *  - UK Left-Hand AI Road Traffic across Exhibition Rd, Cromwell Rd, Queen's Gate & Kensington Gore
 *  - Animated Imperial College students & museum visitors
 *  - 5-Star Metropolitan Police Pursuit AI (capable of crashing, catching fire & exploding!)
 *  - 15 Hidden Spinning Golden Imperial Crests
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const TRAFFIC_PALETTE = [
  { type: 'taxi', color: '#111216' },
  { type: 'taxi', color: '#15171c' },
  { type: 'bus', color: '#c81018' },
  { type: 'suv', color: '#161b26' },
  { type: 'suv', color: '#2b323e' },
  { type: 'suv', color: '#dce0e6' },
  { type: 'coupe', color: '#9c1a24' },
  { type: 'coupe', color: '#163b66' },
  { type: 'coupe', color: '#c8cfd8' },
  { type: 'supercar', color: '#003e74' },
  { type: 'van', color: '#eceef2' },
  { type: 'van', color: '#24476e' },
];

export class WorldSystems {
  constructor(scene, manifest, vehicleMgr, audio, policeTactics = null) {
    this.scene = scene;
    this.manifest = manifest;
    this.vm = vehicleMgr;
    this.audio = audio;
    this.tactics = policeTactics;

    this.nodes = manifest.roadGraph.nodes || [];
    this.nodeById = new Map(this.nodes.map((n) => [n.id, n]));

    this.pedTemplate = null;
    this.trafficVehicles = [];
    this.policeVehicles = [];
    this.pedestrians = [];
    this.armedOfficers = [];
    this.enemyTracers = [];
    this.pickups = [];
    this.pigeons = [];
    this.cyclists = [];
    this.collectibles = [];
    this.collectedCount = 0;

    this.enemyTracerGeo = new THREE.BoxGeometry(0.055, 0.055, 1.8);
    this.enemyTracerMat = new THREE.MeshBasicMaterial({ color: 0xff6b35 });
    this.pickupGeo = new THREE.OctahedronGeometry(0.32, 0);
    this.pickupMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.6, roughness: 0.2, metalness: 0.8 });

    // Soft grounded radial Contact AO shadow disc beneath every pedestrian & SCO19 officer!
    this.pedShadowGeo = new THREE.PlaneGeometry(0.86, 0.86);
    this.pedShadowGeo.rotateX(-Math.PI / 2);
    const sc = document.createElement('canvas'); sc.width = 64; sc.height = 64;
    const sctx = sc.getContext('2d');
    const sg = sctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    sg.addColorStop(0.0, 'rgba(0,0,0,0.52)');
    sg.addColorStop(0.6, 'rgba(0,0,0,0.22)');
    sg.addColorStop(1.0, 'rgba(0,0,0,0.0)');
    sctx.fillStyle = sg; sctx.fillRect(0, 0, 64, 64);
    this.pedShadowMat = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
    });

    this.wantedLevel = 0;
    this.wantedHeat = 0;
    this.wantedEscapeTimer = 0;
    this.bustedTimer = 0;
    this.policeSpotted = false;
    this.viralCooldown = 0;

    this.onCollectCrest = null;
    this.onWantedChange = null;
    this.onBusted = null;
    this.onViralEvent = null;
    this.onOfficerDown = null;
    this.onPlayerShot = null;
  }

  async loadPedestrianModel() {
    try {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync('/models/characters/pedestrian_base.glb');
      gltf.scene.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = false; // Keeps shadow pass ultra-fast at 60 FPS!
          obj.receiveShadow = true;
        }
      });
      this.pedTemplate = gltf.scene;
    } catch (err) {
      console.warn('Could not load pedestrian_base.glb, falling back:', err);
    }
  }

  init() {
    for (const pv of this.manifest.parkedVehicles || []) {
      this.vm.spawnVehicle(pv.type, pv.pos[0], pv.pos[2], pv.rotY || 0, {
        y: pv.pos[1], color: pv.color, label: pv.label, aiMode: 'parked',
      });
    }
    this._spawnTrafficFleet();
    this._spawnPedestrians();
    this._spawnPigeons();
    this._spawnCyclists();
    this._spawnCollectibles();
  }

  _spawnTrafficFleet() {
    const valid = this.nodes.filter((n) => n.neighbors.length > 0);
    for (let i = 0; i < 14; i++) {
      const a = valid[(i * 2) % valid.length];
      const b = this.nodeById.get(a.neighbors[i % a.neighbors.length]);
      if (!b) continue;
      const t = 0.22 + (i % 3) * 0.24;
      const dx = b.x - a.x, dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const fx = dx / len, fz = dz / len;
      const laneOff = 3.4;
      const x = a.x + dx * t + fz * laneOff;
      const z = a.z + dz * t - fx * laneOff;
      const rotY = Math.atan2(-fx, -fz);

      const pick = TRAFFIC_PALETTE[i % TRAFFIC_PALETTE.length];
      const v = this.vm.spawnVehicle(pick.type, x, z, rotY, {
        color: pick.color,
        aiMode: 'traffic',
        aiData: { fromId: a.id, toId: b.id, cruiseSpeed: pick.type === 'bus' ? 11.5 : 15.5 + (i % 4) * 1.4, honkTimer: 0 },
      });
      if (v) this.trafficVehicles.push(v);
    }
  }

  _createSculptedPed(archetype, idx) {
    const skins = [0xe8bfa0, 0xd8a37e, 0xbc825b, 0x8f5b3c, 0x623b26, 0xf0cdb2];
    const hairs = [0x14100d, 0x2b1d12, 0x523620, 0x8c683d, 0x3b3d42, 0x6b281c];
    const studentCoats = [0x0f2d59, 0x1e3a34, 0x5b1b26, 0x2c3242, 0x3f2e24, 0x1c456e];
    const proCoats = [0x1b1e26, 0x2c303a, 0x6e5a44, 0x162238, 0x3d332c];
    const touristCoats = [0x7c2d12, 0x14532d, 0x1d4ed8, 0x854d0e, 0x4c1d95, 0x0f766e];
    const umbCols = [0x111827, 0x0f3b6e, 0x7f1d1d, 0x14532d, 0x312e81];
    const scarfCols = [0x991b1b, 0x1e40af, 0x92400e, 0x14532d, 0x581c87];

    const coatCol = archetype === 'police_foot' ? 0x0c162e
      : archetype === 'student' ? studentCoats[idx % studentCoats.length]
      : archetype === 'professional' ? proCoats[idx % proCoats.length]
      : touristCoats[idx % touristCoats.length];
    const pantCol = archetype === 'police_foot' ? 0x0b101d
      : archetype === 'professional' ? 0x14171f : (idx % 2 === 0 ? 0x1b2230 : 0x292524);

    if (this.pedTemplate) {
      const g = this.pedTemplate.clone(true);
      const rig = {};
      const props = {};
      g.traverse((obj) => {
        if (obj.name === 'hips') rig.hips = obj;
        else if (obj.name === 'chest') rig.chest = obj;
        else if (obj.name === 'head') rig.head = obj;
        else if (obj.name === 'shoulder_L') rig.shoulderL = obj;
        else if (obj.name === 'shoulder_R') rig.shoulderR = obj;
        else if (obj.name === 'elbow_L') rig.elbowL = obj;
        else if (obj.name === 'elbow_R') rig.elbowR = obj;
        else if (obj.name === 'hand_R') rig.handR = obj;
        else if (obj.name === 'hip_L') rig.hipL = obj;
        else if (obj.name === 'hip_R') rig.hipR = obj;
        else if (obj.name === 'knee_L') rig.kneeL = obj;
        else if (obj.name === 'knee_R') rig.kneeR = obj;
        else if (obj.name === 'hair_long') props.hairLong = obj;
        else if (obj.name === 'prop_backpack') props.backpack = obj;
        else if (obj.name === 'prop_scarf') props.scarf = obj;
        else if (obj.name === 'prop_camera') props.camera = obj;
        else if (obj.name === 'prop_hivis') props.hivis = obj;
        else if (obj.name === 'prop_police_cap') props.policeCap = obj;
        else if (obj.name === 'prop_phone') props.phone = obj;
        else if (obj.name === 'prop_umbrella') props.umbrella = obj;
        else if (obj.name === 'prop_police_carbine') props.carbine = obj;
        else if (obj.name === 'ped_muzzle_flash') props.muzzleFlash = obj;

        if (obj.isMesh && obj.material) {
          const cloneMat = (m) => {
            if (!m || !m.name) return m;
            if (m.name.startsWith('Char_Jacket')) { const cm = m.clone(); cm.color.setHex(coatCol); return cm; }
            if (m.name.startsWith('Char_Pants')) { const cm = m.clone(); cm.color.setHex(pantCol); return cm; }
            if (m.name.startsWith('Char_Skin')) { const cm = m.clone(); cm.color.setHex(skins[idx % skins.length]); return cm; }
            if (m.name.startsWith('Char_Hair')) { const cm = m.clone(); cm.color.setHex(hairs[(idx * 3) % hairs.length]); return cm; }
            if (m.name.startsWith('Char_Umbrella')) { const cm = m.clone(); cm.color.setHex(umbCols[idx % umbCols.length]); return cm; }
            if (m.name.startsWith('Char_Scarf')) { const cm = m.clone(); cm.color.setHex(scarfCols[idx % scarfCols.length]); return cm; }
            return m;
          };
          obj.material = Array.isArray(obj.material) ? obj.material.map(cloneMat) : cloneMat(obj.material);
        }
      });

      if (props.hairLong) props.hairLong.visible = archetype !== 'police_foot' && (idx % 2 === 1);
      if (props.backpack) props.backpack.visible = archetype === 'student' || (archetype === 'tourist' && idx % 2 === 0);
      if (props.scarf) props.scarf.visible = archetype === 'professional' || (archetype === 'student' && idx % 3 === 0);
      if (props.camera) props.camera.visible = archetype === 'tourist';
      if (props.hivis) props.hivis.visible = archetype === 'police_foot';
      if (props.policeCap) props.policeCap.visible = archetype === 'police_foot';
      if (props.phone) props.phone.visible = false;
      if (props.umbrella) props.umbrella.visible = false;
      if (props.carbine) props.carbine.visible = false;
      if (props.muzzleFlash) props.muzzleFlash.visible = false;

      // Subtle natural human height variation (0.94 - 1.06) + grounded Contact AO shadow disc!
      g.scale.setScalar(0.95 + ((idx * 17) % 11) * 0.011);
      const ao = new THREE.Mesh(this.pedShadowGeo, this.pedShadowMat);
      ao.position.y = 0.025;
      g.add(ao);
      return { mesh: g, rig, props, hipsBaseY: rig.hips ? rig.hips.position.y : 0.90 };
    }

    // Minimal fallback if GLB failed to load
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.7, 4, 8), new THREE.MeshStandardMaterial({ color: coatCol }));
    m.position.y = 0.95; g.add(m);
    return { mesh: g, rig: {}, props: {}, hipsBaseY: 0.90 };
  }

  _spawnPedestrians() {
    const yBase = this.manifest.roadY ?? 0.185;
    const addPed = (opts) => {
      const idx = this.pedestrians.length;
      const built = this._createSculptedPed(opts.archetype, idx);
      built.mesh.position.set(opts.x, yBase, opts.z);
      if (opts.rotY !== undefined) built.mesh.rotation.y = opts.rotY;
      this.scene.add(built.mesh);
      const ang = opts.ang !== undefined ? opts.ang : Math.random() * Math.PI * 2;
      this.pedestrians.push({
        mesh: built.mesh,
        rig: built.rig,
        props: built.props,
        hipsBaseY: built.hipsBaseY,
        archetype: opts.archetype,
        behavior: opts.behavior || 'walk', // 'walk' | 'seated' | 'chat'
        seatRotY: opts.rotY || 0,
        homeX: opts.homeX ?? opts.x,
        homeZ: opts.homeZ ?? opts.z,
        rx: opts.rx ?? 18,
        rz: opts.rz ?? 18,
        dirX: Math.cos(ang),
        dirZ: Math.sin(ang),
        speed: opts.speed ?? (1.45 + Math.random() * 0.65),
        phase: Math.random() * 6.28,
        fleeTimer: 0,
        filmTimer: 0,
        ragdollTimer: 0,
        rvx: 0, rvy: 0, rvz: 0,
        yBase,
      });
    };

    // 1. Roaming South Kensington Archetype Crowds (Students, Commuters, Museum Tourists & Met Police Foot Patrol!)
    const zones = [
      { cx: 0, cz: -14, rx: 40, rz: 36, n: 6, types: ['student', 'student', 'professional'] },             // Queen's Lawn Imperial students!
      { cx: 165, cz: 70, rx: 7.5, rz: 175, n: 8, types: ['tourist', 'student', 'professional', 'police_foot'] }, // Exhibition Rd museum mile!
      { cx: -102, cz: -188, rx: 20, rz: 16, n: 3, types: ['student', 'student', 'professional'] },          // Beit Quad / Imperial Union!
      { cx: 12, cz: 274, rx: 78, rz: 12, n: 5, types: ['tourist', 'tourist', 'police_foot'] },              // Natural History Museum Gardens!
      { cx: -32, cz: -415, rx: 95, rz: 20, n: 4, types: ['professional', 'tourist', 'police_foot'] },       // Hyde Park / Albert Memorial!
    ];
    for (const z of zones) {
      for (let i = 0; i < z.n; i++) {
        addPed({
          archetype: z.types[i % z.types.length],
          behavior: 'walk',
          x: z.cx + (Math.random() - 0.5) * 2 * z.rx,
          z: z.cz + (Math.random() - 0.5) * 2 * z.rz,
          homeX: z.cx, homeZ: z.cz, rx: z.rx, rz: z.rz,
        });
      }
    }

    // 2. Seated Park Bench & TfL Bus-Shelter Commuters (aligned cleanly to Blender bench slats & backrests!)
    const seats = [
      { x: -16.0, z: 8.0, rotY: Math.PI, archetype: 'student' },            // Queen's Lawn SW bench facing South
      { x: 16.0, z: 8.0, rotY: Math.PI, archetype: 'student' },             // Queen's Lawn SE bench facing South
      { x: -16.0, z: -32.0, rotY: 0.0, archetype: 'professional' },         // Queen's Lawn NW bench facing North
      { x: 149.0, z: 24.0, rotY: -Math.PI * 0.5, archetype: 'tourist' },    // Exhibition Rd bench facing East
      { x: -59.8, z: 291.64, rotY: Math.PI, archetype: 'professional' },    // Cromwell Rd TfL Bus Shelter
      { x: 150.64, z: 144.8, rotY: -Math.PI * 0.5, archetype: 'student' },  // Exhibition Rd TfL Bus Shelter
    ];
    for (const s of seats) {
      addPed({ archetype: s.archetype, behavior: 'seated', x: s.x, z: s.z, rotY: s.rotY, rx: 28, rz: 28 });
    }

    // 3. Lifelike Chatting Student & Visitor Circles (facing each other & gesturing!)
    const chatGroups = [
      [
        { x: -7.5, z: 26.0, rotY: -1.1, archetype: 'student' },
        { x: -5.9, z: 26.7, rotY: 2.05, archetype: 'student' },
      ],
      [
        { x: 9.2, z: 18.0, rotY: 1.4, archetype: 'student' },
        { x: 7.6, z: 18.2, rotY: -1.65, archetype: 'tourist' },
      ],
      [
        { x: 153.2, z: 54.0, rotY: -1.5, archetype: 'professional' },
        { x: 154.7, z: 54.2, rotY: 1.6, archetype: 'student' },
      ],
    ];
    for (const grp of chatGroups) {
      for (const m of grp) {
        addPed({ archetype: m.archetype, behavior: 'chat', x: m.x, z: m.z, rotY: m.rotY, rx: 24, rz: 24 });
      }
    }
  }

  _spawnPigeons() {
    /** Living flock of 14 sculpted London pigeons (body, head, orange beak, tail & flapping wings!) on Queen's Lawn! */
    const bodyGeo = new THREE.SphereGeometry(0.11, 8, 6);
    const headGeo = new THREE.SphereGeometry(0.055, 7, 6);
    const beakGeo = new THREE.ConeGeometry(0.018, 0.05, 5);
    beakGeo.rotateX(-Math.PI / 2);
    const tailGeo = new THREE.BoxGeometry(0.08, 0.015, 0.12);
    const wingGeo = new THREE.BoxGeometry(0.28, 0.02, 0.11);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.72 });
    const neckMat = new THREE.MeshStandardMaterial({ color: 0x2d5a4c, roughness: 0.45, metalness: 0.25 }); // Iridescent green pigeon neck!
    const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 });
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.7 });
    const yBase = this.manifest.roadY ?? 0.185;

    for (let i = 0; i < 14; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.scale.set(0.85, 0.78, 1.45);
      const head = new THREE.Mesh(headGeo, neckMat);
      head.position.set(0, 0.09, -0.11);
      const beak = new THREE.Mesh(beakGeo, beakMat);
      beak.position.set(0, 0.085, -0.17);
      const tail = new THREE.Mesh(tailGeo, wingMat);
      tail.position.set(0, 0.01, 0.17);
      tail.rotation.x = 0.2;
      const wingL = new THREE.Mesh(wingGeo, wingMat); wingL.position.set(-0.14, 0.03, 0);
      const wingR = new THREE.Mesh(wingGeo, wingMat); wingR.position.set(0.14, 0.03, 0);
      g.add(body, head, beak, tail, wingL, wingR);
      const hx = (Math.random() - 0.5) * 34;
      const hz = -18 + (Math.random() - 0.5) * 34;
      g.position.set(hx, yBase + 0.12, hz);
      this.scene.add(g);
      this.pigeons.push({
        mesh: g, wingL, wingR, homeX: hx, homeZ: hz, yBase: yBase + 0.12,
        flying: false, vx: 0, vy: 0, vz: 0, flightTimer: 0, phase: Math.random() * 6.28,
      });
    }
  }

  _spawnCyclists() {
    /** 4 Santander Cyclists cruising smoothly up & down Exhibition Road! */
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.3, metalness: 0.4 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.8 });
    const riderMat = new THREE.MeshStandardMaterial({ color: 0x0f294a, roughness: 0.65 });
    const helmMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25 });
    const wheelGeo = new THREE.TorusGeometry(0.32, 0.04, 6, 14);
    wheelGeo.rotateY(Math.PI / 2);
    const yBase = this.manifest.roadY ?? 0.185;

    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const wF = new THREE.Mesh(wheelGeo, wheelMat); wF.position.set(0, 0.34, -0.58);
      const wR = new THREE.Mesh(wheelGeo, wheelMat); wR.position.set(0, 0.34, 0.58);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 1.15), frameMat); frame.position.set(0, 0.62, 0);
      const bars = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.06), wheelMat); bars.position.set(0, 0.96, -0.44);
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.56, 0.24), riderMat); torso.position.set(0, 1.24, 0.08); torso.rotation.x = -0.35;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), helmMat); head.position.set(0, 1.62, -0.08);
      g.add(wF, wR, frame, bars, torso, head);
      const dir = i % 2 === 0 ? -1 : 1;
      const x = dir < 0 ? 156.5 : 173.5;
      const z = -220 + i * 135;
      g.position.set(x, yBase, z);
      g.rotation.y = dir < 0 ? 0 : Math.PI;
      this.scene.add(g);
      this.cyclists.push({ mesh: g, wF, wR, x, z, dir, speed: 6.2 + i * 0.7 });
    }
  }

  _spawnCollectibles() {
    const geo = new THREE.OctahedronGeometry(0.64, 1);
    const ringGeo = new THREE.TorusGeometry(0.98, 0.08, 8, 24);
    ringGeo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 1.8, metalness: 0.9, roughness: 0.15 });
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 });

    for (const item of this.manifest.collectibles || []) {
      const grp = new THREE.Group();
      const gem = new THREE.Mesh(geo, mat);
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = -0.65;
      grp.add(gem, ring);
      grp.position.set(item.pos[0], item.pos[1], item.pos[2]);
      this.scene.add(grp);
      this.collectibles.push({ id: item.id, name: item.name, pos: grp.position, mesh: grp, collected: false });
    }
  }

  addWantedHeat(amount) {
    this.wantedHeat = Math.min(5.0, this.wantedHeat + amount);
    const nl = Math.min(5, Math.ceil(this.wantedHeat));
    if (nl > this.wantedLevel) this.setWantedLevel(nl);
    this.wantedEscapeTimer = 0;
  }

  setWantedLevel(level) {
    const clamped = Math.max(0, Math.min(5, Math.floor(level)));
    const prev = this.wantedLevel;
    this.wantedLevel = clamped;
    this.wantedHeat = clamped;
    this.wantedEscapeTimer = 0;
    this.bustedTimer = 0;
    if (clamped === 0) {
      for (const p of this.policeVehicles) {
        if (p.damage && p.damage.exploded) continue;
        p.sirenOn = false;
        p.dismounted = false;
        p.aiMode = 'traffic';
        const nearest = this._nearestNode(p.pos.x, p.pos.z);
        p.aiData = { fromId: nearest.id, toId: nearest.neighbors[0] ?? nearest.id, cruiseSpeed: 15 };
      }
      this.policeVehicles = [];
      for (const off of this.armedOfficers) this.scene.remove(off.mesh);
      this.armedOfficers = [];
      if (this.tactics) this.tactics.clearAll();
    }
    if (clamped !== prev && this.onWantedChange) this.onWantedChange(clamped, prev);
  }

  /** Spawn a dismounted SCO19 Armed Met Police officer wielding a 3D carbine! */
  spawnArmedOfficer(x, z, isHeistSquad = false) {
    if (this.armedOfficers.length >= 8 && !isHeistSquad) return null;
    const yBase = this.manifest.roadY ?? 0.185;
    const built = this._createSculptedPed('police_foot', this.armedOfficers.length + 100);
    built.mesh.position.set(x, yBase, z);
    if (built.props.carbine) built.props.carbine.visible = true;
    this.scene.add(built.mesh);
    const off = {
      mesh: built.mesh,
      rig: built.rig,
      props: built.props,
      hipsBaseY: built.hipsBaseY,
      hp: isHeistSquad ? 65 : 55,
      alive: true,
      isHeistSquad,
      fireCooldown: 0.7 + Math.random() * 0.7,
      muzzleTimer: 0,
      phase: Math.random() * 6.28,
      ragdollTimer: 0,
      rvx: 0, rvy: 0, rvz: 0,
      yBase,
    };
    this.armedOfficers.push(off);
    return off;
  }

  /** Spawn a startled ejected NPC driver stumbling onto the pavement during an animated carjacking! */
  spawnCarjackedDriver(x, z, rotY, isPolice = false) {
    if (isPolice) {
      this.spawnArmedOfficer(x, z, false);
      return;
    }
    const yBase = this.manifest.roadY ?? 0.185;
    const idx = this.pedestrians.length + 50;
    const built = this._createSculptedPed('professional', idx);
    built.mesh.position.set(x, yBase, z);
    built.mesh.rotation.y = rotY;
    this.scene.add(built.mesh);
    const fleeAng = rotY + Math.PI * 0.5 + (Math.random() - 0.5) * 0.6;
    this.pedestrians.push({
      mesh: built.mesh, rig: built.rig, props: built.props, hipsBaseY: built.hipsBaseY,
      archetype: 'professional', behavior: 'walk', seatRotY: rotY,
      homeX: x, homeZ: z, rx: 48, rz: 48,
      dirX: Math.cos(fleeAng), dirZ: Math.sin(fleeAng), speed: 1.9,
      phase: 0, fleeTimer: 8.0, filmTimer: 0,
      ragdollTimer: 0.55, rvx: Math.cos(fleeAng) * 4.5, rvy: 2.2, rvz: Math.sin(fleeAng) * 4.5, yBase,
    });
  }

  /** Damage or knock down an SCO19 armed officer, dropping cash + Kevlar armour orb on takedown! */
  damageArmedOfficer(off, dmg, pushX = 0, pushZ = 0) {
    if (!off || !off.alive) return false;
    off.hp -= dmg;
    if (off.hp <= 0) {
      off.alive = false;
      off.ragdollTimer = 3.2;
      off.rvx = pushX * 5.5 + (Math.random() - 0.5) * 2.0;
      off.rvy = 3.8;
      off.rvz = pushZ * 5.5 + (Math.random() - 0.5) * 2.0;
      if (off.props && off.props.muzzleFlash) off.props.muzzleFlash.visible = false;
      // Spawn spinning glowing £250 Cash + +20 Kevlar Armour Pickup Orb!
      const pm = new THREE.Mesh(this.pickupGeo, this.pickupMat);
      pm.position.set(off.mesh.position.x, off.yBase + 0.55, off.mesh.position.z);
      this.scene.add(pm);
      this.pickups.push({ mesh: pm, cash: 250, armour: 20, life: 35.0 });
      if (this.onOfficerDown) this.onOfficerDown(off);
      return true;
    }
    return false;
  }

  _nearestNode(x, z) {
    let best = this.nodes[0], bestD = Infinity;
    for (const n of this.nodes) {
      const d = (n.x - x) ** 2 + (n.z - z) ** 2;
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  _ensurePoliceCount(playerPos) {
    // Filter out exploded wrecks so fresh reinforcements roll in!
    this.policeVehicles = this.policeVehicles.filter((p) => !(p.damage && p.damage.exploded));
    const desired = this.wantedLevel === 0 ? 0 : Math.min(5, this.wantedLevel + 1);
    while (this.policeVehicles.length < desired) {
      const cands = this.nodes.filter((n) => {
        const d = Math.hypot(n.x - playerPos.x, n.z - playerPos.z);
        return d > 105 && d < 280;
      });
      const node = cands.length > 0 ? cands[Math.floor(Math.random() * cands.length)] : this.nodes[0];
      const ang = Math.atan2(-(playerPos.x - node.x), -(playerPos.z - node.z));
      const cop = this.vm.spawnVehicle('police', node.x, node.z, ang, {
        sirenOn: true, aiMode: 'police',
        aiData: { stuckTimer: 0, flankSide: this.policeVehicles.length % 2 === 0 ? 1 : -1 },
      });
      if (!cop) break;
      this.policeVehicles.push(cop);
    }
  }

  update(dt, time, player, trafficLights = [], rainAmount = 0) {
    const pp = player.pos;
    let maxSiren = 0;
    let sirenDoppler = 0;

    // 1. Law-Abiding UK Traffic AI (Stops at red UK traffic lights, flashes turn indicators!)
    for (const v of this.trafficVehicles) {
      if (v.isPlayer || v.aiMode !== 'traffic') continue;
      if (v.damage && v.damage.exploded) {
        this.vm.stepVehiclePhysics(v, dt, {}, time);
        continue;
      }
      this._updateTrafficAI(v, dt, time, pp, trafficLights);
    }

    // Also tick parked cars (so if you ram a parked car or blow it up, it skids & tumbles physically!)
    for (const v of this.vm.vehicles) {
      if (!v.isPlayer && v.aiMode === 'parked' && (v.vel.lengthSq() > 0.04 || !v.grounded)) {
        this.vm.stepVehiclePhysics(v, dt, {}, time);
      }
    }

    // 2. Met Police Pursuit AI + NPAS Helicopter & Spike Strips!
    const tacOut = this.tactics
      ? this.tactics.update(dt, time, this.wantedLevel, player, this.vm.vehicles)
      : { heliIntensity: 0, heliSpotted: false };

    if (this.wantedLevel > 0) {
      this._ensurePoliceCount(pp);
      let anyClose = tacOut.heliSpotted, anyBust = false;

      for (const cop of this.policeVehicles) {
        if (cop.isPlayer) continue;
        cop.sirenOn = true;
        const dxC = pp.x - cop.pos.x, dzC = pp.z - cop.pos.z;
        const dist = Math.hypot(dxC, dzC) || 1;
        if (dist < 135) {
          const sInt = 1.0 - dist / 135;
          if (sInt > maxSiren) {
            maxSiren = sInt;
            // Real physical acoustic Doppler pitch shift from radial relative velocity!
            const pVx = player.vehicle ? player.vehicle.vel.x : 0;
            const pVz = player.vehicle ? player.vehicle.vel.z : 0;
            const relClosing = ((cop.vel.x - pVx) * dxC + (cop.vel.z - pVz) * dzC) / dist;
            sirenDoppler = THREE.MathUtils.clamp(relClosing / 190.0, -0.18, 0.18);
          }
        }
        if (dist < 95) anyClose = true;
        if (dist < 10.5) anyBust = true;

        // Dismount SCO19 Armed Met Officers when cruiser stops close to player, gets EMP'd, or heavily damaged!
        if (!cop.dismounted && dist < 34 && (cop.empTimer > 0 || (!player.vehicle && Math.abs(cop.speed) < 4.5) || cop.health < 40)) {
          cop.dismounted = true;
          const sx = Math.cos(cop.rotY) * 2.2, sz = -Math.sin(cop.rotY) * 2.2;
          this.spawnArmedOfficer(cop.pos.x + sx, cop.pos.z + sz, false);
          if (this.wantedLevel >= 3) this.spawnArmedOfficer(cop.pos.x - sx, cop.pos.z - sz, false);
        }

        if (dist > 360) {
          const cands = this.nodes.filter((n) => {
            const dn = Math.hypot(n.x - pp.x, n.z - pp.z);
            return dn > 110 && dn < 220;
          });
          if (cands.length > 0) {
            const pick = cands[Math.floor(Math.random() * cands.length)];
            cop.pos.set(pick.x, this.vm.roadY, pick.z);
            cop.vel.set(0, 0, 0);
          }
        }
        this._updatePoliceAI(cop, dt, time, pp);
      }

      // 2b. Update Dismounted SCO19 Armed Met Police Officers (advance, aim 3D carbine, fire tracers!)
      for (let i = this.armedOfficers.length - 1; i >= 0; i--) {
        const off = this.armedOfficers[i];
        const r = off.rig;
        if (!off.alive) {
          off.ragdollTimer -= dt;
          off.rvy -= 20.0 * dt;
          off.mesh.position.x += off.rvx * dt;
          off.mesh.position.y = Math.max(off.yBase, off.mesh.position.y + off.rvy * dt);
          off.mesh.position.z += off.rvz * dt;
          if (off.mesh.position.y <= off.yBase + 0.02) { off.rvx *= Math.exp(-6 * dt); off.rvz *= Math.exp(-6 * dt); off.rvy = 0; }
          off.mesh.rotation.x = THREE.MathUtils.lerp(off.mesh.rotation.x, Math.PI * 0.48, dt * 8);
          if (r && r.hipL) { r.hipL.rotation.x = 0.5; r.kneeL.rotation.x = -0.9; r.shoulderR.rotation.x = 0.4; }
          if (off.ragdollTimer <= 0) { this.scene.remove(off.mesh); this.armedOfficers.splice(i, 1); }
          continue;
        }

        const dx = pp.x - off.mesh.position.x, dz = pp.z - off.mesh.position.z;
        const dist = Math.hypot(dx, dz) || 1;
        if (dist < 75) anyClose = true;
        if (dist < 2.2 && player.vehicle && Math.abs(player.vehicle.speed) > 7.5) {
          this.damageArmedOfficer(off, 100, -dx / dist, -dz / dist);
          continue;
        }
        if (dist > 145 && !off.isHeistSquad) {
          this.scene.remove(off.mesh);
          this.armedOfficers.splice(i, 1);
          continue;
        }

        off.mesh.rotation.y = Math.atan2(-dx, -dz);
        const moving = dist > 22.0;
        if (moving) {
          const spd = 4.6;
          off.mesh.position.x += (dx / dist) * spd * dt;
          off.mesh.position.z += (dz / dist) * spd * dt;
          off.phase += dt * 10.5;
        }
        if (off.muzzleTimer > 0) off.muzzleTimer -= dt;
        if (off.props && off.props.muzzleFlash) off.props.muzzleFlash.visible = off.muzzleTimer > 0;

        if (r && r.hips) {
          const sL = moving ? Math.sin(off.phase) : 0;
          r.hips.position.y = off.hipsBaseY;
          r.chest.rotation.x = -0.06;
          r.chest.rotation.y = -0.18;
          r.hipL.rotation.x = sL * 0.55; r.hipR.rotation.x = -sL * 0.55;
          r.kneeL.rotation.x = moving ? -Math.max(0.05, Math.cos(off.phase) * 0.7) : -0.06;
          r.kneeR.rotation.x = moving ? -Math.max(0.05, -Math.cos(off.phase) * 0.7) : -0.06;
          // Crisp 2-handed SCO19 Carbine aiming stance!
          r.shoulderR.rotation.x = 0.88; r.elbowR.rotation.x = 0.62;
          if (r.handR) r.handR.rotation.x = -1.50;
          r.shoulderL.rotation.x = 0.78; r.shoulderL.rotation.z = -0.32; r.elbowL.rotation.x = 0.86;
        }

        // Fire visible tracer rounds at player when within 46m!
        off.fireCooldown -= dt;
        if (dist < 46 && off.fireCooldown <= 0) {
          off.fireCooldown = Math.max(0.75, 1.55 - this.wantedLevel * 0.14) + Math.random() * 0.5;
          off.muzzleTimer = 0.08;
          if (this.audio && this.audio.initialized) this.audio._snare(0.07);
          const orig = new THREE.Vector3(off.mesh.position.x, off.mesh.position.y + 1.38, off.mesh.position.z);
          const spread = player.vehicle ? 0.09 : 0.065;
          const aim = new THREE.Vector3(dx / dist + (Math.random() - 0.5) * spread, ((pp.y + 1.1) - orig.y) / dist + (Math.random() - 0.5) * 0.04, dz / dist + (Math.random() - 0.5) * spread).normalize();
          const tm = new THREE.Mesh(this.enemyTracerGeo, this.enemyTracerMat);
          tm.position.copy(orig);
          tm.lookAt(orig.clone().add(aim));
          this.scene.add(tm);
          this.enemyTracers.push({ mesh: tm, vel: aim.multiplyScalar(88), life: 0.65 });
        }
      }

      this.policeSpotted = anyClose;
      if (!anyClose) {
        this.wantedEscapeTimer += dt;
        if (this.wantedEscapeTimer >= 10 + this.wantedLevel * 2.5) this.setWantedLevel(0);
      } else {
        this.wantedEscapeTimer = Math.max(0, this.wantedEscapeTimer - dt * 2);
      }

      const mph = player.vehicle ? Math.abs(player.vehicle.speed) * 2.237 : 2;
      if (anyBust && mph < 7) {
        this.bustedTimer += dt;
        if (this.bustedTimer > 3.6 && this.onBusted) { this.bustedTimer = 0; this.onBusted(); }
      } else {
        this.bustedTimer = Math.max(0, this.bustedTimer - dt * 1.5);
      }
    }

    // 2c. Update Incoming SCO19 Bullet Tracers & Dropped Cash/Armour Pickups!
    for (let i = this.enemyTracers.length - 1; i >= 0; i--) {
      const tr = this.enemyTracers[i];
      tr.life -= dt;
      tr.mesh.position.addScaledVector(tr.vel, dt);
      const hitDist = player.vehicle ? 2.4 : 1.05;
      const dPl = Math.hypot(tr.mesh.position.x - pp.x, tr.mesh.position.z - pp.z);
      let remove = tr.life <= 0 || tr.mesh.position.y < 0.15;
      if (!remove && dPl < hitDist && Math.abs(tr.mesh.position.y - (pp.y + 1.1)) < 1.3) {
        remove = true;
        player.applyDamage(player.vehicle ? 2.5 : 5.5);
        if (this.onPlayerShot) this.onPlayerShot();
      }
      if (remove) { this.scene.remove(tr.mesh); this.enemyTracers.splice(i, 1); }
    }

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      pk.mesh.rotation.y = time * 3.2;
      pk.mesh.position.y = (this.manifest.roadY ?? 0.185) + 0.52 + Math.sin(time * 4.5 + i) * 0.12;
      if (Math.hypot(pk.mesh.position.x - pp.x, pk.mesh.position.z - pp.z) < 2.6) {
        player.cash += pk.cash;
        player.armour = Math.min(100, (player.armour || 0) + pk.armour);
        this.audio.playCollect();
        this.scene.remove(pk.mesh);
        this.pickups.splice(i, 1);
      } else if (pk.life <= 0) {
        this.scene.remove(pk.mesh);
        this.pickups.splice(i, 1);
      }
    }

    if (player.vehicle && player.vehicle.type === 'police' && player.vehicle.sirenOn) maxSiren = 0.85;

    // 3. GTA VI Reactive Crowds (Film Drifts/Chases/Fires on Smartphones + Dive/Ragdoll!)
    if (this.viralCooldown > 0) this.viralCooldown -= dt;
    const pSpd = player.vehicle ? Math.abs(player.vehicle.speed) : 0;
    const pDrifting = !!(player.vehicle && player.vehicle.driftAmount > 0.35);
    const pOnFire = !!(player.vehicle && player.vehicle.damage && player.vehicle.damage.onFire);
    const excitingEvent = pDrifting || pOnFire || this.wantedLevel >= 2 || pSpd > 26;

    for (const p of this.pedestrians) {
      const r = p.rig;
      const pr = p.props;

      // ---- 1. MULTI-LIMB JOINTED RAGDOLL PHYSICS WHEN CLIPPED! ----
      if (p.ragdollTimer > 0) {
        p.ragdollTimer -= dt;
        p.rvy -= 21.0 * dt;
        p.mesh.position.x += p.rvx * dt;
        p.mesh.position.y = Math.max(p.yBase, p.mesh.position.y + p.rvy * dt);
        p.mesh.position.z += p.rvz * dt;
        if (p.mesh.position.y <= p.yBase + 0.02) {
          p.rvx *= Math.exp(-5 * dt); p.rvz *= Math.exp(-5 * dt); p.rvy = 0;
        }
        p.mesh.rotation.x = THREE.MathUtils.lerp(p.mesh.rotation.x, Math.PI * 0.48, dt * 8);
        p.mesh.rotation.z += dt * 4.5 * Math.min(1, p.ragdollTimer);
        if (r && r.hipL) {
          const flail = Math.sin(time * 16 + p.phase) * Math.min(1, p.ragdollTimer);
          r.hips.position.y = p.hipsBaseY;
          r.chest.rotation.x = -0.25 * flail;
          r.hipL.rotation.x = 0.65 + flail * 0.6; r.kneeL.rotation.x = -1.05 - Math.abs(flail) * 0.4;
          r.hipR.rotation.x = -0.35 - flail * 0.6; r.kneeR.rotation.x = -0.85 - Math.abs(flail) * 0.4;
          r.shoulderL.rotation.x = 1.4 + flail * 0.7; r.elbowL.rotation.x = 0.75;
          r.shoulderR.rotation.x = 1.2 - flail * 0.7; r.elbowR.rotation.x = 0.85;
        }
        if (p.ragdollTimer <= 0) {
          p.mesh.position.y = p.yBase;
          p.mesh.rotation.x = 0;
          p.mesh.rotation.z = 0;
          p.behavior = 'walk';
          p.fleeTimer = 4.2;
        }
        continue;
      }

      const dxp = p.mesh.position.x - pp.x, dzp = p.mesh.position.z - pp.z;
      const distP = Math.hypot(dxp, dzp);

      // Launch into multi-limb jointed ragdoll if clipped by a speeding car!
      if (player.vehicle && distP < 2.25 && pSpd > 8.5) {
        p.ragdollTimer = 2.6;
        p.rvx = (dxp / (distP || 1)) * (6 + pSpd * 0.45);
        p.rvz = (dzp / (distP || 1)) * (6 + pSpd * 0.45);
        p.rvy = 5.2 + Math.min(5.0, pSpd * 0.14);
        if (pr && pr.phone) pr.phone.visible = false;
        if (pr && pr.umbrella) pr.umbrella.visible = false;
        this.addWantedHeat(p.archetype === 'police_foot' ? 1.5 : 0.6);
        continue;
      }

      if (distP < 9.5 && pSpd > 7) {
        p.fleeTimer = 3.6;
        p.filmTimer = 0;
        if (p.behavior === 'seated' || p.behavior === 'chat') p.behavior = 'walk';
        if (distP > 0.1) { p.dirX = dxp / distP; p.dirZ = dzp / distP; }
      } else if (distP >= 10 && distP < 36 && excitingEvent && p.fleeTimer <= 0 && p.behavior !== 'seated') {
        if (p.filmTimer <= 0 && this.viralCooldown <= 0 && this.onViralEvent) {
          this.viralCooldown = 18.0;
          this.onViralEvent(pOnFire ? 'fire' : this.wantedLevel >= 2 ? 'chase' : 'drift');
        }
        p.filmTimer = 4.5;
      }

      const L = (cur, target, rate = 10) => THREE.MathUtils.lerp(cur, target, Math.min(1, dt * rate));

      // ---- 2. FILMING VIRAL ACTION ON SMARTPHONE ----
      if (p.filmTimer > 0 && p.fleeTimer <= 0) {
        p.filmTimer -= dt;
        p.mesh.rotation.y = Math.atan2(dxp, dzp);
        if (pr && pr.phone) pr.phone.visible = true;
        if (pr && pr.umbrella) pr.umbrella.visible = rainAmount > 0.35;
        if (r && r.hips) {
          r.hips.position.y = L(r.hips.position.y, p.hipsBaseY);
          r.chest.rotation.x = L(r.chest.rotation.x, 0.0);
          r.head.rotation.y = L(r.head.rotation.y, 0.0);
          r.hipL.rotation.x = L(r.hipL.rotation.x, 0.0); r.kneeL.rotation.x = L(r.kneeL.rotation.x, -0.04);
          r.hipR.rotation.x = L(r.hipR.rotation.x, 0.0); r.kneeR.rotation.x = L(r.kneeR.rotation.x, -0.04);
          r.shoulderL.rotation.x = L(r.shoulderL.rotation.x, 0.05); r.elbowL.rotation.x = L(r.elbowL.rotation.x, 0.18);
          r.shoulderR.rotation.x = L(r.shoulderR.rotation.x, 0.92, 12); r.elbowR.rotation.x = L(r.elbowR.rotation.x, 0.98, 12);
        }
      } else if (p.behavior === 'seated' && p.fleeTimer <= 0) {
        // ---- 3. SEATED BENCH & BUS-SHELTER COMMUTERS (90-degree bent knees, glancing around!) ----
        p.mesh.rotation.y = p.seatRotY;
        if (pr && pr.phone) pr.phone.visible = false;
        if (pr && pr.umbrella) pr.umbrella.visible = rainAmount > 0.35;
        if (r && r.hips) {
          r.hips.position.y = L(r.hips.position.y, p.hipsBaseY - 0.36);
          r.chest.rotation.x = L(r.chest.rotation.x, 0.05);
          r.head.rotation.y = Math.sin(time * 0.7 + p.phase) * 0.36;
          r.hipL.rotation.x = L(r.hipL.rotation.x, 1.44); r.kneeL.rotation.x = L(r.kneeL.rotation.x, -1.44);
          r.hipR.rotation.x = L(r.hipR.rotation.x, 1.44); r.kneeR.rotation.x = L(r.kneeR.rotation.x, -1.44);
          r.shoulderL.rotation.x = L(r.shoulderL.rotation.x, 0.42); r.elbowL.rotation.x = L(r.elbowL.rotation.x, 0.62);
          r.shoulderR.rotation.x = L(r.shoulderR.rotation.x, 0.42); r.elbowR.rotation.x = L(r.elbowR.rotation.x, 0.62);
        }
      } else if (p.behavior === 'chat' && p.fleeTimer <= 0) {
        // ---- 4. CHATTING STUDENT & MUSEUM CIRCLES (Expressive nodding & conversational hand gestures!) ----
        p.mesh.rotation.y = p.seatRotY;
        if (pr && pr.phone) pr.phone.visible = false;
        if (pr && pr.umbrella) pr.umbrella.visible = rainAmount > 0.35;
        if (r && r.hips) {
          const talk = Math.sin(time * 3.4 + p.phase);
          r.hips.position.y = p.hipsBaseY + Math.sin(time * 2.1 + p.phase) * 0.008;
          r.chest.rotation.x = -0.02 + talk * 0.03;
          r.head.rotation.x = talk * 0.11;
          r.head.rotation.y = Math.sin(time * 1.1 + p.phase) * 0.18;
          r.hipL.rotation.x = L(r.hipL.rotation.x, 0.04); r.kneeL.rotation.x = L(r.kneeL.rotation.x, -0.06);
          r.hipR.rotation.x = L(r.hipR.rotation.x, -0.04); r.kneeR.rotation.x = L(r.kneeR.rotation.x, -0.04);
          r.shoulderL.rotation.x = 0.22 + Math.max(0, -talk) * 0.32; r.elbowL.rotation.x = 0.55 + Math.max(0, -talk) * 0.45;
          r.shoulderR.rotation.x = 0.28 + Math.max(0, talk) * 0.38; r.elbowR.rotation.x = 0.60 + Math.max(0, talk) * 0.48;
        }
      } else {
        // ---- 5. LIFELIKE 2-JOINT WALKING & FLEEING STRIDE ----
        if (pr && pr.phone) pr.phone.visible = false;
        if (pr && pr.umbrella) pr.umbrella.visible = rainAmount > 0.35 && p.fleeTimer <= 0;
        const fleeing = p.fleeTimer > 0;
        const spd = fleeing ? p.speed * 2.5 : p.speed;
        if (fleeing) p.fleeTimer -= dt;
        p.mesh.position.x += p.dirX * spd * dt;
        p.mesh.position.z += p.dirZ * spd * dt;
        if (Math.abs(p.mesh.position.x - p.homeX) > p.rx) p.dirX *= -1;
        if (Math.abs(p.mesh.position.z - p.homeZ) > p.rz) p.dirZ *= -1;
        p.mesh.rotation.y = Math.atan2(-p.dirX, -p.dirZ);
        p.phase += dt * spd * 4.4;
        if (r && r.hips) {
          const sL = Math.sin(p.phase), cL = Math.cos(p.phase);
          const amp = fleeing ? 0.78 : 0.46;
          r.hips.position.y = p.hipsBaseY + Math.abs(sL) * (fleeing ? 0.045 : 0.02);
          r.chest.rotation.x = fleeing ? -0.20 : -0.05;
          r.head.rotation.x = 0; r.head.rotation.y = 0;
          r.hipL.rotation.x = sL * amp;
          r.hipR.rotation.x = -sL * amp;
          r.kneeL.rotation.x = -Math.max(0.04, cL * (fleeing ? 1.05 : 0.58));
          r.kneeR.rotation.x = -Math.max(0.04, -cL * (fleeing ? 1.05 : 0.58));
          r.shoulderL.rotation.x = -sL * amp * 0.78;
          r.shoulderR.rotation.x = sL * amp * 0.78;
          r.elbowL.rotation.x = (fleeing ? 0.92 : 0.28) + Math.max(0, -sL) * 0.35;
          r.elbowR.rotation.x = (fleeing ? 0.92 : 0.28) + Math.max(0, sL) * 0.35;
        }
      }
    }

    // 3b. Queen's Lawn Scattering London Pigeon Flock!
    for (const pg of this.pigeons) {
      const dx = pg.mesh.position.x - pp.x, dz = pg.mesh.position.z - pp.z;
      const dist = Math.hypot(dx, dz);
      if (!pg.flying && dist < 15.5) {
        pg.flying = true;
        pg.flightTimer = 3.8 + Math.random() * 2.2;
        const a = Math.atan2(dz, dx) + (Math.random() - 0.5) * 0.8;
        pg.vx = Math.cos(a) * (7.5 + Math.random() * 4.5);
        pg.vz = Math.sin(a) * (7.5 + Math.random() * 4.5);
        pg.vy = 5.5 + Math.random() * 3.5;
      }
      if (pg.flying) {
        pg.flightTimer -= dt;
        pg.phase += dt * 28.0;
        pg.wingL.rotation.z = Math.sin(pg.phase) * 0.85;
        pg.wingR.rotation.z = -Math.sin(pg.phase) * 0.85;
        if (pg.flightTimer > 1.5) {
          pg.vy = Math.max(0.5, pg.vy - dt * 2.4);
          pg.mesh.position.x += pg.vx * dt;
          pg.mesh.position.y += pg.vy * dt;
          pg.mesh.position.z += pg.vz * dt;
          pg.mesh.rotation.y = Math.atan2(-pg.vx, -pg.vz);
        } else {
          // Circle gracefully back down onto Queen's Lawn!
          pg.mesh.position.x = THREE.MathUtils.lerp(pg.mesh.position.x, pg.homeX, dt * 1.4);
          pg.mesh.position.z = THREE.MathUtils.lerp(pg.mesh.position.z, pg.homeZ, dt * 1.4);
          pg.mesh.position.y = THREE.MathUtils.lerp(pg.mesh.position.y, pg.yBase, dt * 2.2);
          if (pg.flightTimer <= 0) { pg.flying = false; pg.mesh.position.y = pg.yBase; pg.wingL.rotation.z = 0; pg.wingR.rotation.z = 0; }
        }
      } else {
        pg.phase += dt * 4.5;
        pg.mesh.rotation.x = Math.max(0, Math.sin(pg.phase) * 0.35);
      }
    }

    // 3c. Exhibition Road Santander Cyclists!
    for (const cy of this.cyclists) {
      const distP = Math.hypot(cy.mesh.position.x - pp.x, cy.mesh.position.z - pp.z);
      const spd = distP < 12 ? 0.8 : cy.speed;
      cy.z += cy.dir * spd * dt;
      if (cy.z < -340) cy.z = 340;
      if (cy.z > 340) cy.z = -340;
      cy.mesh.position.z = cy.z;
      cy.wF.rotation.x -= spd * dt * 2.6;
      cy.wR.rotation.x -= spd * dt * 2.6;
    }

    // 4. Golden Imperial Crests
    for (const c of this.collectibles) {
      if (c.collected) continue;
      c.mesh.rotation.y = time * 2.2 + c.id;
      c.mesh.position.y = 1.25 + Math.sin(time * 3.0 + c.id) * 0.25;
      if (Math.hypot(c.pos.x - pp.x, c.pos.z - pp.z) < 3.5) {
        c.collected = true;
        c.mesh.visible = false;
        this.collectedCount++;
        this.audio.playCollect();
        if (this.onCollectCrest) this.onCollectCrest(c, this.collectedCount, this.collectibles.length);
      }
    }

    return { sirenIntensity: maxSiren, sirenDoppler, heliIntensity: tacOut.heliIntensity };
  }

  _updateTrafficAI(v, dt, time, pp, trafficLights = []) {
    const ad = v.aiData;
    const tNode = this.nodeById.get(ad.toId);
    const fNode = this.nodeById.get(ad.fromId);
    if (!tNode || !fNode) return;

    const sdx = tNode.x - fNode.x, sdz = tNode.z - fNode.z;
    const slen = Math.hypot(sdx, sdz) || 1;
    const fx = sdx / slen, fz = sdz / slen;
    const tx = tNode.x + fz * 3.4, tz = tNode.z - fx * 3.4;

    const dx = tx - v.pos.x, dz = tz - v.pos.z;
    if (Math.hypot(dx, dz) < 10.0) {
      const opts = tNode.neighbors.filter((id) => id !== ad.fromId);
      ad.fromId = tNode.id;
      ad.toId = opts.length > 0 ? opts[Math.floor(Math.random() * opts.length)] : tNode.neighbors[0];
    }

    const desired = Math.atan2(-dx, -dz);
    let diff = desired - v.rotY;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const steer = THREE.MathUtils.clamp(diff * 2.4, -1, 1);

    // Authentic Amber Turn Indicators when approaching turns!
    v.turnSignal = Math.abs(diff) > 0.22 ? (diff > 0 ? -1 : 1) : 0;

    const fwd = this.vm.getForward(v);
    let blocked = false;
    const check = (ox, oz, m, latW = 2.6) => {
      const bx = ox - v.pos.x, bz = oz - v.pos.z;
      const ahead = bx * fwd.x + bz * fwd.z;
      const side = Math.abs(bx * (-fwd.z) + bz * fwd.x);
      return ahead > 1.5 && ahead < m && side < latW;
    };
    // Obey Live UK 3-Aspect Red Traffic Lights!
    for (const tl of trafficLights) {
      if (tl.isRed && check(tl.x, tl.z, 19, 13.5)) {
        blocked = true;
        break;
      }
    }
    if (!blocked && check(pp.x, pp.z, 13)) {
      blocked = true;
      if (ad.honkTimer <= 0) { this.audio.playHorn(v.type === 'bus'); ad.honkTimer = 3.5; }
    }
    if (!blocked) {
      for (const o of this.vm.vehicles) {
        if (o !== v && check(o.pos.x, o.pos.z, 12.5)) { blocked = true; break; }
      }
    }
    if (ad.honkTimer > 0) ad.honkTimer -= dt;

    const want = blocked ? 0 : ad.cruiseSpeed * (Math.abs(diff) > 0.45 ? 0.55 : 1.0);
    const throttle = v.speed < want ? 0.65 : v.speed > want + 2 ? -0.75 : 0;
    this.vm.stepVehiclePhysics(v, dt, { throttle, steer, handbrake: blocked && v.speed < 2.5, nitro: false, brakeLights: blocked || throttle < -0.1 }, time);
  }

  _updatePoliceAI(cop, dt, time, pp) {
    const ad = cop.aiData;
    const dx = pp.x - cop.pos.x, dz = pp.z - cop.pos.z;
    const dist = Math.hypot(dx, dz);

    // Use A* shortest-path street routing when chasing around South Kensington blocks (> 48m)!
    let tx, tz;
    if (this.tactics && dist > 48) {
      ad.repathTimer = (ad.repathTimer || 0) - dt;
      if (ad.repathTimer <= 0 || !ad.waypoint) {
        ad.repathTimer = 0.85;
        ad.waypoint = this.tactics.computeNextWaypoint(cop.pos.x, cop.pos.z, pp.x, pp.z);
      }
      tx = ad.waypoint.x;
      tz = ad.waypoint.z;
    } else {
      const flank = dist > 14 ? ad.flankSide * 3.5 : 0;
      tx = pp.x + (dz / (dist || 1)) * flank;
      tz = pp.z - (dx / (dist || 1)) * flank;
    }

    const desired = Math.atan2(-(tx - cop.pos.x), -(tz - cop.pos.z));
    let diff = desired - cop.rotY;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    if (Math.abs(cop.speed) < 1.8 && dist > 12) ad.stuckTimer = (ad.stuckTimer || 0) + dt;
    else ad.stuckTimer = Math.max(0, (ad.stuckTimer || 0) - dt * 2);

    let throttle = 0.94, steer = THREE.MathUtils.clamp(diff * 2.8, -1, 1);
    if (ad.stuckTimer > 1.4 && ad.stuckTimer < 2.5) { throttle = -0.85; steer = -Math.sign(diff || 1); }
    else if (ad.stuckTimer >= 2.5) ad.stuckTimer = 0;

    const nitro = dist > 35 && Math.abs(diff) < 0.25 && this.wantedLevel >= 3;
    this.vm.stepVehiclePhysics(cop, dt, { throttle, steer, handbrake: Math.abs(diff) > 1.2, nitro }, time);
  }
}
