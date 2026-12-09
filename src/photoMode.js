/**
 * FREEZE-FRAME PHOTO MODE / ROCKSTAR EDITOR ([K])
 * Freezes simulation mid-explosion or mid-barrel-roll, hides the HUD, lets you free-fly
 * the 3D camera around flying car parts & sparks, adjust FoV & colour grading filters,
 * and download a crisp HD PNG snapshot straight from the WebGL canvas!
 */

import * as THREE from 'three';

const PHOTO_FILTERS = [
  { id: 'none',      label: 'Natural',       css: 'none' },
  { id: 'golden',    label: 'Golden Film',   css: 'contrast(1.12) saturate(1.22) sepia(0.16)' },
  { id: 'noir',      label: 'Noir SW7',      css: 'grayscale(1.0) contrast(1.38) brightness(0.96)' },
  { id: 'cyber',     label: 'Neon Night',    css: 'contrast(1.18) saturate(1.48) hue-rotate(-14deg)' },
  { id: 'vintage',   label: '35mm Kodak',    css: 'contrast(1.08) saturate(0.92) sepia(0.28) brightness(1.04)' },
];

export class PhotoMode {
  constructor(camera, canvas, env) {
    this.camera = camera;
    this.canvas = canvas;
    this.env = env;

    this.active = false;
    this.yaw = 0;
    this.pitch = 0;
    this.savedFov = 60;
    this.savedPos = new THREE.Vector3();
    this.savedQuat = new THREE.Quaternion();
    this.dragging = false;
    this.filterIdx = 0;

    this.barEl = document.getElementById('photo-mode-bar');
    this.hudEl = document.getElementById('hud');
    this.fovSlider = document.getElementById('photo-fov-slider');
    this.fovValEl = document.getElementById('photo-fov-val');
    this.filterBtn = document.getElementById('btn-photo-filter');

    this._bindEvents();
  }

  _bindEvents() {
    window.addEventListener('mousedown', (e) => {
      if (this.active && e.target.id === 'game-canvas') this.dragging = true;
    });
    window.addEventListener('mouseup', () => { this.dragging = false; });
    window.addEventListener('mousemove', (e) => {
      if (!this.active || !this.dragging) return;
      this.yaw -= e.movementX * 0.004;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * 0.004, -1.35, 1.35);
    });
    let touchLast = null;
    if (this.canvas) {
      this.canvas.addEventListener('touchstart', (e) => {
        if (!this.active || !e.changedTouches[0]) return;
        touchLast = { id: e.changedTouches[0].identifier, x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
      }, { passive: true });
      this.canvas.addEventListener('touchmove', (e) => {
        if (!this.active || !touchLast) return;
        for (const t of e.changedTouches) {
          if (t.identifier === touchLast.id) {
            const dx = THREE.MathUtils.clamp(t.clientX - touchLast.x, -45, 45);
            const dy = THREE.MathUtils.clamp(t.clientY - touchLast.y, -45, 45);
            touchLast.x = t.clientX;
            touchLast.y = t.clientY;
            this.yaw -= dx * 0.005;
            this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.005, -1.35, 1.35);
          }
        }
      }, { passive: true });
      this.canvas.addEventListener('touchend', () => { touchLast = null; }, { passive: true });
    }

    if (this.fovSlider) {
      this.fovSlider.oninput = () => {
        const v = Number(this.fovSlider.value);
        this.camera.fov = v;
        this.camera.updateProjectionMatrix();
        if (this.fovValEl) this.fovValEl.textContent = `${v}°`;
      };
    }
    if (this.filterBtn) {
      this.filterBtn.onclick = () => {
        this.filterIdx = (this.filterIdx + 1) % PHOTO_FILTERS.length;
        const f = PHOTO_FILTERS[this.filterIdx];
        this.canvas.style.filter = f.css;
        this.filterBtn.textContent = `Filter: ${f.label}`;
      };
    }
    const snapBtn = document.getElementById('btn-photo-snap');
    if (snapBtn) snapBtn.onclick = () => this.captureSnapshot();
    const exitBtn = document.getElementById('btn-photo-exit');
    if (exitBtn) exitBtn.onclick = () => this.setActive(false);
  }

  toggle() {
    this.setActive(!this.active);
    return this.active;
  }

  setActive(on) {
    if (this.active === on) return;
    this.active = on;
    if (on) {
      this.savedPos.copy(this.camera.position);
      this.savedQuat.copy(this.camera.quaternion);
      this.savedFov = this.camera.fov;
      const eul = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
      this.yaw = eul.y;
      this.pitch = eul.x;
      if (this.fovSlider) this.fovSlider.value = String(Math.round(this.camera.fov));
      if (this.fovValEl) this.fovValEl.textContent = `${Math.round(this.camera.fov)}°`;
      if (this.hudEl) this.hudEl.classList.add('hidden');
      if (this.barEl) this.barEl.classList.remove('hidden');
    } else {
      this.camera.position.copy(this.savedPos);
      this.camera.quaternion.copy(this.savedQuat);
      this.camera.fov = this.savedFov;
      this.camera.updateProjectionMatrix();
      this.canvas.style.filter = 'none';
      this.filterIdx = 0;
      if (this.filterBtn) this.filterBtn.textContent = 'Filter: Natural';
      if (this.barEl) this.barEl.classList.add('hidden');
      if (this.hudEl) this.hudEl.classList.remove('hidden');
    }
  }

  captureSnapshot() {
    // Render one fresh frame immediately before reading pixels so PNG is never blank!
    this.env.render();
    try {
      const url = this.canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `grand-theft-imperial-${Date.now()}.png`;
      a.click();
    } catch {
      // Fallback gracefully
    }
  }

  update(dt, keys) {
    if (!this.active) return;
    const eul = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(eul);

    const spd = (keys['ShiftLeft'] || keys['ShiftRight'] ? 28.0 : 12.0) * dt;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);

    if (keys['KeyW'] || keys['ArrowUp']) this.camera.position.addScaledVector(fwd, spd);
    if (keys['KeyS'] || keys['ArrowDown']) this.camera.position.addScaledVector(fwd, -spd);
    if (keys['KeyD'] || keys['ArrowRight']) this.camera.position.addScaledVector(right, spd);
    if (keys['KeyA'] || keys['ArrowLeft']) this.camera.position.addScaledVector(right, -spd);
    if (keys['KeyE'] || keys['Space']) this.camera.position.y += spd;
    if (keys['KeyQ'] || keys['ControlLeft']) this.camera.position.y = Math.max(0.45, this.camera.position.y - spd);
  }
}
