/**
 * TACTICAL GTA VI METROPOLITAN POLICE ENGINE:
 *  - A* Shortest-Path Road-Graph Navigation across South Kensington
 *  - Met Police NPAS Helicopter (3-5 Stars) with spinning rotors, banking flight,
 *    sweeping Volumetric Searchlight Beam & bright ground tracking spotlight disc!
 *  - Deployable Police Roadblocks & Metallic Tyre-Shredding Spike Strips (2+ Stars)
 *  - Radar Vision Cones & Line-of-Sight Stealth Detection
 */

import * as THREE from 'three';

export class PoliceTactics {
  constructor(scene, manifest, vehicleMgr, audio) {
    this.scene = scene;
    this.manifest = manifest;
    this.vm = vehicleMgr;
    this.audio = audio;
    this.nodes = manifest.roadGraph.nodes || [];
    this.nodeById = new Map(this.nodes.map((n) => [n.id, n]));
    this.roadY = manifest.roadY ?? 0.185;

    // NPAS Police Helicopter state
    this.heli = null;
    this.heliActive = false;
    this.heliPos = new THREE.Vector3(380, 75, -380);
    this.heliYaw = 0;
    this.heliOrbitAng = 0;
    this.searchGroundPos = new THREE.Vector3();

    // Active Roadblocks & Spike Strips
    this.spikeStrips = [];
    this.roadblockCooldown = 0;

    this.onSpikeStripHit = null;
  }

  init() {
    const template = this.vm.templates.helicopter;
    if (!template) return;

    const root = new THREE.Group();
    const model = template.clone(true);
    let rotorMain = null, rotorTail = null;
    model.traverse((o) => {
      if (o.name.startsWith('rotor_main')) rotorMain = o;
      else if (o.name.startsWith('rotor_tail')) rotorTail = o;
    });
    root.add(model);

    // Sweeping Volumetric Searchlight Cone from nose to ground!
    const beamGeo = new THREE.CylinderGeometry(0.45, 7.5, 1.0, 16, 1, true);
    beamGeo.translate(0, -0.5, 0);
    beamGeo.rotateX(Math.PI / 2);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xd8f0ff, transparent: true, opacity: 0.14,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    this.scene.add(beamMesh);

    // Bright glowing circular ground searchlight disc!
    const discGeo = new THREE.CircleGeometry(8.2, 22);
    discGeo.rotateX(-Math.PI / 2);
    const discMat = new THREE.MeshBasicMaterial({
      color: 0xe6f6ff, transparent: true, opacity: 0.28,
      blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
    });
    const discMesh = new THREE.Mesh(discGeo, discMat);
    discMesh.position.y = this.roadY + 0.05;
    this.scene.add(discMesh);

    root.visible = false;
    beamMesh.visible = false;
    discMesh.visible = false;
    this.scene.add(root);

    this.heli = { root, rotorMain, rotorTail, beamMesh, discMesh };
  }

  /** Full A* street-by-street path across South Kensington for GTA V minimap GPS ribbon & turn chevrons! */
  computeFullPath(fromX, fromZ, toX, toZ) {
    if (Math.hypot(toX - fromX, toZ - fromZ) < 38) {
      return [{ x: fromX, z: fromZ }, { x: toX, z: toZ }];
    }
    const start = this._nearestNode(fromX, fromZ);
    const goal = this._nearestNode(toX, toZ);
    if (!start || !goal || start.id === goal.id) {
      return [{ x: fromX, z: fromZ }, { x: toX, z: toZ }];
    }

    const open = new Set([start.id]);
    const cameFrom = new Map();
    const gScore = new Map([[start.id, 0]]);
    const fScore = new Map([[start.id, Math.hypot(goal.x - start.x, goal.z - start.z)]]);

    while (open.size > 0) {
      let currentId = null, bestF = Infinity;
      for (const id of open) {
        const f = fScore.get(id) ?? Infinity;
        if (f < bestF) { bestF = f; currentId = id; }
      }
      if (currentId === goal.id) break;
      open.delete(currentId);
      const curr = this.nodeById.get(currentId);
      if (!curr) continue;

      for (const nid of curr.neighbors) {
        const nb = this.nodeById.get(nid);
        if (!nb) continue;
        const tentG = (gScore.get(currentId) ?? Infinity) + Math.hypot(nb.x - curr.x, nb.z - curr.z);
        if (tentG < (gScore.get(nid) ?? Infinity)) {
          cameFrom.set(nid, currentId);
          gScore.set(nid, tentG);
          fScore.set(nid, tentG + Math.hypot(goal.x - nb.x, goal.z - nb.z));
          open.add(nid);
        }
      }
    }

    const chain = [];
    let step = goal.id;
    let guard = 0;
    while (step !== undefined && guard++ < 40) {
      const nd = this.nodeById.get(step);
      if (nd) chain.push({ x: nd.x, z: nd.z });
      if (step === start.id) break;
      step = cameFrom.get(step);
    }
    chain.reverse();
    return [{ x: fromX, z: fromZ }, ...chain, { x: toX, z: toZ }];
  }

  /** Fast A* shortest-path search over the South Kensington street graph! */
  computeNextWaypoint(fromX, fromZ, toX, toZ) {
    const path = this.computeFullPath(fromX, fromZ, toX, toZ);
    return path.length > 2 ? path[2] : (path[1] || { x: toX, z: toZ });
  }

  _nearestNode(x, z) {
    let best = this.nodes[0], bestD = Infinity;
    for (const n of this.nodes) {
      const d = (n.x - x) ** 2 + (n.z - z) ** 2;
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  /** Deploy a Met Police Spike Strip + Warning Cones across a street ahead of the fleeing player! */
  _deployRoadblock(playerPos) {
    if (this.spikeStrips.length >= 2) return;
    // Find a road node 85..180m from player
    const cands = this.nodes.filter((n) => {
      const d = Math.hypot(n.x - playerPos.x, n.z - playerPos.z);
      return d > 75 && d < 185;
    });
    if (cands.length === 0) return;
    const node = cands[Math.floor(Math.random() * cands.length)];
    const nb = this.nodeById.get(node.neighbors[0]);
    if (!nb) return;

    const midX = (node.x + nb.x) * 0.5;
    const midZ = (node.z + nb.z) * 0.5;
    const ang = Math.atan2(-(nb.x - node.x), -(nb.z - node.z));

    const grp = new THREE.Group();
    grp.position.set(midX, this.roadY, midZ);
    grp.rotation.y = ang;

    // Metallic Tyre-Shredding Stinger Spike Strip across half the avenue!
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e222a, roughness: 0.4, metalness: 0.85 });
    const spikeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.7, metalness: 0.9, roughness: 0.2 });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.08, 0.55), baseMat);
    strip.position.set(0, 0.04, 0);
    grp.add(strip);
    for (let sx = -3.8; sx <= 3.8; sx += 0.65) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 5), spikeMat);
      sp.position.set(sx, 0.16, 0);
      grp.add(sp);
    }
    // Flashing orange-red warning cones flanking the spike strip!
    const coneMat = new THREE.MeshBasicMaterial({ color: 0xff5511 });
    for (const cx of [-4.8, 4.8]) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.72, 8), coneMat);
      c.position.set(cx, 0.36, 0);
      grp.add(c);
    }

    this.scene.add(grp);
    this.spikeStrips.push({ mesh: grp, x: midX, z: midZ, rotY: ang, life: 45.0, hitCooldown: 0 });
  }

  clearAll() {
    for (const s of this.spikeStrips) this.scene.remove(s.mesh);
    this.spikeStrips = [];
    this.heliActive = false;
    if (this.heli) {
      this.heli.root.visible = false;
      this.heli.beamMesh.visible = false;
      this.heli.discMesh.visible = false;
    }
  }

  update(dt, time, wantedLevel, player, vehicles) {
    let heliIntensity = 0;
    let heliSpotted = false;

    // 1. NPAS Met Police Helicopter spawns at 3+ Stars!
    if (wantedLevel >= 3 && this.heli) {
      if (!this.heliActive) {
        this.heliActive = true;
        this.heliPos.set(player.pos.x + 210, 82, player.pos.z - 210);
        this.heli.root.visible = true;
        this.heli.beamMesh.visible = true;
        this.heli.discMesh.visible = true;
      }

      // Smooth cinematic circling orbit above player!
      this.heliOrbitAng += dt * 0.42;
      const orbitR = 46;
      const targetX = player.pos.x + Math.cos(this.heliOrbitAng) * orbitR;
      const targetZ = player.pos.z + Math.sin(this.heliOrbitAng) * orbitR;
      const targetY = 44 + Math.sin(time * 0.9) * 4.0;

      this.heliPos.x = THREE.MathUtils.lerp(this.heliPos.x, targetX, dt * 1.35);
      this.heliPos.y = THREE.MathUtils.lerp(this.heliPos.y, targetY, dt * 1.4);
      this.heliPos.z = THREE.MathUtils.lerp(this.heliPos.z, targetZ, dt * 1.35);

      // Face player gently with natural helicopter bank!
      const dx = player.pos.x - this.heliPos.x;
      const dz = player.pos.z - this.heliPos.z;
      const distXZ = Math.hypot(dx, dz);
      this.heliYaw = Math.atan2(-dx, -dz);

      this.heli.root.position.copy(this.heliPos);
      this.heli.root.rotation.set(0.14, this.heliYaw, -0.18);

      // Fast rotor spin!
      if (this.heli.rotorMain) this.heli.rotorMain.rotation.y += dt * 28.0;
      if (this.heli.rotorTail) this.heli.rotorTail.rotation.x += dt * 42.0;

      // Sweeping Volumetric Searchlight tracking player!
      const sweepX = player.pos.x + Math.sin(time * 1.3) * 6.5;
      const sweepZ = player.pos.z + Math.cos(time * 1.1) * 6.5;
      this.searchGroundPos.set(sweepX, this.roadY + 0.06, sweepZ);

      const beamStart = new THREE.Vector3(this.heliPos.x, this.heliPos.y - 1.2, this.heliPos.z);
      const beamLen = beamStart.distanceTo(this.searchGroundPos);
      this.heli.beamMesh.position.copy(beamStart);
      this.heli.beamMesh.scale.set(1, 1, beamLen);
      this.heli.beamMesh.lookAt(this.searchGroundPos);
      this.heli.discMesh.position.copy(this.searchGroundPos);

      // If player ducks deep inside Hintze Hall roof or Customs Garage, helicopter LOS breaks!
      const underRoof =
        (Math.abs(player.pos.x - 12) < 18 && player.pos.z > 175 && player.pos.z < 245) ||
        (Math.abs(player.pos.x - 194) < 13 && Math.abs(player.pos.z + 8) < 10);

      heliIntensity = THREE.MathUtils.clamp(1.0 - distXZ / 175, 0.15, 1.0);
      heliSpotted = !underRoof && distXZ < 95;
    } else if (this.heliActive) {
      // Fly away smoothly when wanted level drops!
      this.heliPos.y += dt * 18;
      this.heliPos.x += dt * 38;
      if (this.heli) {
        this.heli.root.position.copy(this.heliPos);
        this.heli.beamMesh.visible = false;
        this.heli.discMesh.visible = false;
        if (this.heli.rotorMain) this.heli.rotorMain.rotation.y += dt * 26;
      }
      if (this.heliPos.y > 160) {
        this.heliActive = false;
        if (this.heli) this.heli.root.visible = false;
      }
    }

    // 2. Deploy & Check Met Police Spike Strips at 2+ Stars!
    if (wantedLevel >= 2) {
      this.roadblockCooldown -= dt;
      if (this.roadblockCooldown <= 0) {
        this.roadblockCooldown = 14.0;
        this._deployRoadblock(player.pos);
      }
    } else if (this.spikeStrips.length > 0) {
      for (const s of this.spikeStrips) this.scene.remove(s.mesh);
      this.spikeStrips = [];
    }

    for (let i = this.spikeStrips.length - 1; i >= 0; i--) {
      const s = this.spikeStrips[i];
      s.life -= dt;
      if (s.hitCooldown > 0) s.hitCooldown -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.spikeStrips.splice(i, 1);
        continue;
      }
      // Check if any vehicle drives over the spike strip!
      if (s.hitCooldown <= 0) {
        for (const v of vehicles) {
          if (v.type === 'police' || !v.grounded) continue;
          const dx = v.pos.x - s.x, dz = v.pos.z - s.z;
          if (dx * dx + dz * dz < 4.6 * 4.6) {
            s.hitCooldown = 3.0;
            const poppedAny = this.vm.popTyre(v, 'FL') | this.vm.popTyre(v, 'FR');
            if (Math.random() < 0.65) this.vm.popTyre(v, 'RL');
            if (poppedAny && v.isPlayer && this.onSpikeStripHit) {
              this.onSpikeStripHit(v);
            }
            break;
          }
        }
      }
    }

    return { heliIntensity, heliSpotted };
  }

  /** Provide radar vision-cone geometry for HUD minimap stealth gameplay! */
  getVisionCones(policeVehicles) {
    const cones = [];
    for (const cop of policeVehicles) {
      if (cop.isPlayer || (cop.damage && cop.damage.exploded)) continue;
      cones.push({ kind: 'car', x: cop.pos.x, z: cop.pos.z, rotY: cop.rotY, range: 68, halfAngle: 0.52 });
    }
    if (this.heliActive) {
      cones.push({ kind: 'heli', x: this.searchGroundPos.x, z: this.searchGroundPos.z, radius: 26 });
    }
    return cones;
  }
}
