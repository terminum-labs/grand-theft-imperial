/**
 * GRAND THEFT IMPERIAL — Mobile Multi-Touch Controller (iOS / Android / Tablet)
 *  - Multi-touch isolated by Touch.identifier (simultaneous steering/joystick + camera drag + pedals/fire)
 *  - Auto-detects touch devices & hybrid screens (stays hidden on desktop mouse/keyboard unless toggled)
 *  - Auto-switches layouts cleanly between On-Foot, Car/Bike, Helicopter, and Piccadilly Line Tube
 *  - Contextual gold Action pill for Mission Rings, Queen's Tower Lift, Union Bar, Street Duels & Taxi Fares
 */

export function detectTouchDevice() {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const touchCapable = 'ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0;
  const mobileUA = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
  return !!(coarse || mobileUA || (touchCapable && Math.min(window.innerWidth, window.innerHeight) <= 1024));
}

export class MobileControls {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.cb = callbacks;

    this.rootEl = document.getElementById('mobile-controls');
    this.topBarEl = document.getElementById('mob-top-bar');
    this.footLeftEl = document.getElementById('mob-foot-left');
    this.footRightEl = document.getElementById('mob-foot-right');
    this.driveLeftEl = document.getElementById('mob-drive-left');
    this.driveRightEl = document.getElementById('mob-drive-right');
    this.tubeBarEl = document.getElementById('mob-tube-bar');

    this.joyZoneEl = document.getElementById('mob-joy-zone');
    this.joyBaseEl = document.getElementById('mob-joy-base');
    this.joyKnobEl = document.getElementById('mob-joy-knob');

    this.steerPadEl = document.getElementById('mob-steer-pad');
    this.steerLeftEl = document.getElementById('mob-steer-left');
    this.steerRightEl = document.getElementById('mob-steer-right');

    // Dynamic contextual buttons
    this.btnFireFoot = document.getElementById('mob-btn-fire');
    this.btnJump = document.getElementById('mob-btn-jump');
    this.btnCrouch = document.getElementById('mob-btn-crouch');
    this.btnEnter = document.getElementById('mob-btn-enter');
    this.btnC4Foot = document.getElementById('mob-btn-c4-foot');

    this.btnGas = document.getElementById('mob-btn-gas');
    this.btnBrake = document.getElementById('mob-btn-brake');
    this.btnNitro = document.getElementById('mob-btn-nitro');
    this.btnDrift = document.getElementById('mob-btn-drift');
    this.btnExitVeh = document.getElementById('mob-btn-exit-veh');
    this.btnDriveFire = document.getElementById('mob-btn-drive-fire');
    this.btnHorn = document.getElementById('mob-btn-horn');
    this.btnSiren = document.getElementById('mob-btn-siren');
    this.btnC4Drive = document.getElementById('mob-btn-c4-drive');
    this.btnExitTube = document.getElementById('mob-btn-exit-tube');

    this.btnAction = document.getElementById('mob-btn-action');
    this.rotateHintEl = document.getElementById('mob-rotate-hint');
    this.rotateDismissed = false;

    // Analog & digital state consumed by main loop
    this.state = {
      moveFwd: 0,
      moveRight: 0,
      sprint: false,
      jump: false,
      throttlePos: false,
      throttleNeg: false,
      steer: 0,
      handbrake: false,
      nitro: false,
      firing: false,
    };

    // Multi-touch trackers
    this.joyTouchId = null;
    this.joyCenter = { x: 0, y: 0 };
    this.steerTouchId = null;
    this.lookTouchId = null;
    this.lookLast = { x: 0, y: 0 };
    this.lookDx = 0;
    this.lookDy = 0;

    this.currentMode = 'foot';
    this.modalHidden = false;
    this.forceOverride = null; // null = auto, true = force on, false = force off
    this.enabled = detectTouchDevice();
    this._applyEnabledClass();

    this._bindEvents();
  }

  _applyEnabledClass() {
    const active = this.forceOverride !== null ? this.forceOverride : this.enabled;
    document.body.classList.toggle('touch-device', active);
    if (this.rootEl) {
      this.rootEl.classList.toggle('hidden', !active || this.modalHidden);
    }
  }

  isActive() {
    return this.forceOverride !== null ? this.forceOverride : this.enabled;
  }

  setForceOverride(val) {
    this.forceOverride = val;
    if (!this.isActive()) this.resetInputs();
    this._applyEnabledClass();
  }

  resetInputs() {
    const wasFiring = this.state.firing;
    this.state.moveFwd = 0;
    this.state.moveRight = 0;
    this.state.sprint = false;
    this.state.jump = false;
    this.state.throttlePos = false;
    this.state.throttleNeg = false;
    this.state.steer = 0;
    this.state.handbrake = false;
    this.state.nitro = false;
    this.state.firing = false;
    this.joyTouchId = null;
    this.steerTouchId = null;
    this.lookTouchId = null;
    this.lookDx = 0;
    this.lookDy = 0;
    if (this.joyKnobEl) this.joyKnobEl.style.transform = 'translate(0px, 0px)';
    if (this.joyBaseEl) this.joyBaseEl.classList.remove('active', 'sprinting');
    if (this.steerLeftEl) this.steerLeftEl.classList.remove('active');
    if (this.steerRightEl) this.steerRightEl.classList.remove('active');
    if (this.rootEl) {
      this.rootEl.querySelectorAll('.pressed').forEach((el) => el.classList.remove('pressed'));
    }
    if (wasFiring && this.cb.onFireEnd) this.cb.onFireEnd();
  }

  getInput() {
    if (!this.isActive() || this.modalHidden) {
      return {
        moveFwd: 0, moveRight: 0, sprint: false, jump: false,
        throttle: 0, steer: 0, handbrake: false, nitro: false, climb: 0,
      };
    }
    const throttle = (this.state.throttlePos ? 1 : 0) - (this.state.throttleNeg ? 1 : 0);
    const climb = (this.state.nitro ? 1 : 0) - (this.state.handbrake ? 1 : 0);
    return {
      moveFwd: this.state.moveFwd,
      moveRight: this.state.moveRight,
      sprint: this.state.sprint,
      jump: this.state.jump,
      throttle,
      steer: this.state.steer,
      handbrake: this.state.handbrake,
      nitro: this.state.nitro,
      climb,
    };
  }

  consumeLook() {
    const dx = this.lookDx;
    const dy = this.lookDy;
    this.lookDx = 0;
    this.lookDy = 0;
    return { dx, dy };
  }

  _findTouch(touchList, id) {
    for (let i = 0; i < touchList.length; i++) {
      if (touchList[i].identifier === id) return touchList[i];
    }
    return null;
  }

  _bindHoldButton(el, onDown, onUp) {
    if (!el) return;
    let activeTouchId = null;

    el.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.cb.onTouchUnlockAudio) this.cb.onTouchUnlockAudio();
      if (activeTouchId !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      activeTouchId = t.identifier;
      el.classList.add('pressed');
      onDown();
    }, { passive: false });

    const endTouch = (e) => {
      if (activeTouchId === null) return;
      if (this._findTouch(e.changedTouches, activeTouchId)) {
        e.preventDefault();
        activeTouchId = null;
        el.classList.remove('pressed');
        onUp();
      }
    };
    el.addEventListener('touchend', endTouch, { passive: false });
    el.addEventListener('touchcancel', endTouch, { passive: false });

    // Mouse fallback when Touch Controls are manually forced ON in desktop settings
    let mouseHeld = false;
    el.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      mouseHeld = true;
      el.classList.add('pressed');
      onDown();
    });
    window.addEventListener('mouseup', () => {
      if (!mouseHeld) return;
      mouseHeld = false;
      el.classList.remove('pressed');
      onUp();
    });
  }

  _bindTapButton(el, handler) {
    if (!el) return;
    let handledByTouch = false;
    el.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      handledByTouch = true;
      if (this.cb.onTouchUnlockAudio) this.cb.onTouchUnlockAudio();
      el.classList.add('pressed');
      handler();
      setTimeout(() => el.classList.remove('pressed'), 130);
    }, { passive: false });

    el.addEventListener('click', (e) => {
      if (handledByTouch) { handledByTouch = false; return; }
      e.stopPropagation();
      handler();
    });
  }

  _updateJoystick(clientX, clientY) {
    const maxR = 46;
    const dx = clientX - this.joyCenter.x;
    const dy = clientY - this.joyCenter.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const ang = dist > 0.001 ? Math.atan2(dy, dx) : 0;
    const kx = Math.cos(ang) * clamped;
    const ky = Math.sin(ang) * clamped;

    if (this.joyKnobEl) {
      this.joyKnobEl.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;
    }

    const norm = clamped / maxR;
    if (norm < 0.14) {
      this.state.moveRight = 0;
      this.state.moveFwd = 0;
      this.state.sprint = false;
    } else {
      this.state.moveRight = kx / maxR;
      this.state.moveFwd = -ky / maxR;
      this.state.sprint = norm > 0.78;
    }
    if (this.joyBaseEl) {
      this.joyBaseEl.classList.toggle('sprinting', this.state.sprint);
    }
  }

  _updateSteering(clientX) {
    if (!this.steerPadEl) return;
    const rect = this.steerPadEl.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const halfW = Math.max(1, rect.width * 0.5);
    const nx = Math.max(-1, Math.min(1, (clientX - cx) / halfW));

    // Positive steer = Left (KeyA), Negative steer = Right (KeyD)
    if (Math.abs(nx) < 0.08) {
      this.state.steer = 0;
    } else {
      this.state.steer = -Math.max(-1, Math.min(1, nx / 0.68));
    }
    if (this.steerLeftEl) this.steerLeftEl.classList.toggle('active', this.state.steer > 0.12);
    if (this.steerRightEl) this.steerRightEl.classList.toggle('active', this.state.steer < -0.12);
  }

  _bindEvents() {
    // Auto-activate on first touch anywhere (supports hybrid laptops/iPads & DevTools mobile mode!)
    window.addEventListener('touchstart', () => {
      if (this.cb.onTouchUnlockAudio) this.cb.onTouchUnlockAudio();
      if (!this.enabled) {
        this.enabled = true;
        this._applyEnabledClass();
      }
    }, { passive: true });

    window.addEventListener('blur', () => this.resetInputs());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.resetInputs();
    });

    // ---- 1. Virtual Analog Joystick (On-Foot) ----
    if (this.joyZoneEl) {
      this.joyZoneEl.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.cb.onTouchUnlockAudio) this.cb.onTouchUnlockAudio();
        if (this.joyTouchId !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;
        this.joyTouchId = t.identifier;
        const rect = this.joyBaseEl.getBoundingClientRect();
        this.joyCenter.x = rect.left + rect.width * 0.5;
        this.joyCenter.y = rect.top + rect.height * 0.5;
        this.joyBaseEl.classList.add('active');
        this._updateJoystick(t.clientX, t.clientY);
      }, { passive: false });

      this.joyZoneEl.addEventListener('touchmove', (e) => {
        if (this.joyTouchId === null) return;
        const t = this._findTouch(e.changedTouches, this.joyTouchId);
        if (!t) return;
        e.preventDefault();
        this._updateJoystick(t.clientX, t.clientY);
      }, { passive: false });

      const endJoy = (e) => {
        if (this.joyTouchId === null) return;
        if (this._findTouch(e.changedTouches, this.joyTouchId)) {
          e.preventDefault();
          this.joyTouchId = null;
          this.state.moveFwd = 0;
          this.state.moveRight = 0;
          this.state.sprint = false;
          if (this.joyKnobEl) this.joyKnobEl.style.transform = 'translate(0px, 0px)';
          if (this.joyBaseEl) this.joyBaseEl.classList.remove('active', 'sprinting');
        }
      };
      this.joyZoneEl.addEventListener('touchend', endJoy, { passive: false });
      this.joyZoneEl.addEventListener('touchcancel', endJoy, { passive: false });
    }

    // ---- 2. Slide-Friendly Steering Pad (Vehicle / Helicopter) ----
    if (this.steerPadEl) {
      this.steerPadEl.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (this.cb.onTouchUnlockAudio) this.cb.onTouchUnlockAudio();
        if (this.steerTouchId !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;
        this.steerTouchId = t.identifier;
        this._updateSteering(t.clientX);
      }, { passive: false });

      this.steerPadEl.addEventListener('touchmove', (e) => {
        if (this.steerTouchId === null) return;
        const t = this._findTouch(e.changedTouches, this.steerTouchId);
        if (!t) return;
        e.preventDefault();
        this._updateSteering(t.clientX);
      }, { passive: false });

      const endSteer = (e) => {
        if (this.steerTouchId === null) return;
        if (this._findTouch(e.changedTouches, this.steerTouchId)) {
          e.preventDefault();
          this.steerTouchId = null;
          this.state.steer = 0;
          if (this.steerLeftEl) this.steerLeftEl.classList.remove('active');
          if (this.steerRightEl) this.steerRightEl.classList.remove('active');
        }
      };
      this.steerPadEl.addEventListener('touchend', endSteer, { passive: false });
      this.steerPadEl.addEventListener('touchcancel', endSteer, { passive: false });

      // Mouse fallback for forced overlay testing
      let steerMouse = false;
      this.steerPadEl.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        steerMouse = true;
        this._updateSteering(e.clientX);
      });
      window.addEventListener('mousemove', (e) => { if (steerMouse) this._updateSteering(e.clientX); });
      window.addEventListener('mouseup', () => {
        if (!steerMouse) return;
        steerMouse = false;
        this.state.steer = 0;
        if (this.steerLeftEl) this.steerLeftEl.classList.remove('active');
        if (this.steerRightEl) this.steerRightEl.classList.remove('active');
      });
    }

    // ---- 3. Canvas Touch-Drag Camera Look ----
    if (this.canvas) {
      this.canvas.addEventListener('touchstart', (e) => {
        if (this.modalHidden && !this.cb.isPhotoMode?.()) return;
        if (this.lookTouchId !== null) return;
        const t = e.changedTouches[0];
        if (!t) return;
        e.preventDefault();
        this.lookTouchId = t.identifier;
        this.lookLast.x = t.clientX;
        this.lookLast.y = t.clientY;
      }, { passive: false });

      this.canvas.addEventListener('touchmove', (e) => {
        if (this.lookTouchId === null) return;
        const t = this._findTouch(e.changedTouches, this.lookTouchId);
        if (!t) return;
        e.preventDefault();
        const dx = Math.max(-45, Math.min(45, t.clientX - this.lookLast.x));
        const dy = Math.max(-45, Math.min(45, t.clientY - this.lookLast.y));
        this.lookLast.x = t.clientX;
        this.lookLast.y = t.clientY;
        this.lookDx += dx;
        this.lookDy += dy;
      }, { passive: false });

      const endLook = (e) => {
        if (this.lookTouchId === null) return;
        if (this._findTouch(e.changedTouches, this.lookTouchId)) {
          this.lookTouchId = null;
        }
      };
      this.canvas.addEventListener('touchend', endLook, { passive: true });
      this.canvas.addEventListener('touchcancel', endLook, { passive: true });
    }

    // ---- 4. Hold Buttons (Pedals, Jump, Fire) ----
    this._bindHoldButton(this.btnGas, () => { this.state.throttlePos = true; }, () => { this.state.throttlePos = false; });
    this._bindHoldButton(this.btnBrake, () => { this.state.throttleNeg = true; }, () => { this.state.throttleNeg = false; });
    this._bindHoldButton(this.btnNitro, () => { this.state.nitro = true; }, () => { this.state.nitro = false; });
    this._bindHoldButton(this.btnDrift, () => { this.state.handbrake = true; }, () => { this.state.handbrake = false; });
    this._bindHoldButton(this.btnJump, () => { this.state.jump = true; }, () => { this.state.jump = false; });

    const startFire = () => {
      this.state.firing = true;
      if (this.cb.onFireStart) this.cb.onFireStart();
    };
    const endFire = () => {
      this.state.firing = false;
      if (this.cb.onFireEnd) this.cb.onFireEnd();
    };
    this._bindHoldButton(this.btnFireFoot, startFire, endFire);
    this._bindHoldButton(this.btnDriveFire, startFire, endFire);

    // ---- 5. Tap Action & Utility Buttons ----
    this._bindTapButton(this.btnEnter, () => this.cb.onEnterExit?.());
    this._bindTapButton(this.btnExitVeh, () => this.cb.onEnterExit?.());
    this._bindTapButton(this.btnExitTube, () => this.cb.onEnterExit?.());
    this._bindTapButton(this.btnCrouch, () => this.cb.onToggleCrouch?.());
    this._bindTapButton(this.btnAction, () => this.cb.onContextE?.());
    this._bindTapButton(this.btnC4Foot, () => this.cb.onDetonateC4?.());
    this._bindTapButton(this.btnC4Drive, () => this.cb.onDetonateC4?.());
    this._bindTapButton(this.btnHorn, () => this.cb.onHorn?.());
    this._bindTapButton(this.btnSiren, () => this.cb.onSiren?.());

    this._bindTapButton(document.getElementById('mob-top-phone'), () => this.cb.onTogglePhone?.());
    this._bindTapButton(document.getElementById('mob-top-weapons'), () => this.cb.onToggleWeapons?.());
    this._bindTapButton(document.getElementById('mob-top-cam'), () => this.cb.onCycleCamera?.());
    this._bindTapButton(document.getElementById('mob-top-repair'), () => this.cb.onRepair?.());
    this._bindTapButton(document.getElementById('mob-top-weather'), () => this.cb.onCycleWeather?.());
    this._bindTapButton(document.getElementById('mob-top-radio'), () => this.cb.onCycleRadio?.());
    this._bindTapButton(document.getElementById('mob-top-menu'), () => this.cb.onToggleMenu?.());

    // Tapping the compact minimap on touch screens opens the Full Operations Map!
    const radarWrap = document.getElementById('radar-wrap');
    if (radarWrap) {
      radarWrap.addEventListener('click', () => {
        if (this.isActive() && !this.modalHidden) this.cb.onToggleMenu?.();
      });
    }

    // Dismissible portrait rotation hint
    const dismissBtn = document.getElementById('mob-rotate-dismiss');
    if (dismissBtn) {
      this._bindTapButton(dismissBtn, () => {
        this.rotateDismissed = true;
        if (this.rotateHintEl) this.rotateHintEl.classList.add('hidden');
      });
    }
  }

  /** Sync contextual mobile HUD button layouts & labels cleanly every frame */
  syncUI({ player, weapons, missionMgr, dynEvents, vehicleMgr, manifest, modalOpen }) {
    const active = this.isActive();
    const shouldHide = !active || !!modalOpen;
    if (shouldHide !== this.modalHidden) {
      this.modalHidden = shouldHide;
      if (shouldHide) this.resetInputs();
    }
    if (this.rootEl) this.rootEl.classList.toggle('hidden', shouldHide);
    if (shouldHide) return;

    // Portrait hint (subtle, non-blocking, dismissible)
    if (this.rotateHintEl) {
      const showRotate = !this.rotateDismissed && window.innerHeight > window.innerWidth && window.innerWidth < 640;
      this.rotateHintEl.classList.toggle('hidden', !showRotate);
    }

    // Determine active control mode: 'tube' | 'vehicle' | 'foot'
    const mode = player.ridingTube ? 'tube' : player.vehicle ? 'vehicle' : 'foot';
    if (mode !== this.currentMode) {
      this.currentMode = mode;
      // Clear movement states smoothly on mode transitions
      this.state.moveFwd = 0; this.state.moveRight = 0; this.state.sprint = false; this.state.jump = false;
      this.state.throttlePos = false; this.state.throttleNeg = false; this.state.steer = 0;
      this.state.handbrake = false; this.state.nitro = false;
      if (this.joyKnobEl) this.joyKnobEl.style.transform = 'translate(0px, 0px)';
    }

    if (this.footLeftEl) this.footLeftEl.classList.toggle('hidden', mode !== 'foot');
    if (this.footRightEl) this.footRightEl.classList.toggle('hidden', mode !== 'foot');
    if (this.driveLeftEl) this.driveLeftEl.classList.toggle('hidden', mode !== 'vehicle');
    if (this.driveRightEl) this.driveRightEl.classList.toggle('hidden', mode !== 'vehicle');
    if (this.tubeBarEl) this.tubeBarEl.classList.toggle('hidden', mode !== 'tube');

    const activeWeapon = weapons.getActive();
    const hasC4 = weapons.stickyBombs.length > 0;

    if (mode === 'foot') {
      if (this.btnFireFoot) {
        const lbl = activeWeapon.id === 'unarmed' ? 'PUNCH' : activeWeapon.id === 'carbine' ? 'FIRE' : activeWeapon.id === 'c4' ? 'THROW C4' : 'EMP';
        this.btnFireFoot.textContent = lbl;
        this.btnFireFoot.classList.toggle('armed', activeWeapon.id !== 'unarmed');
      }
      if (this.btnJump) {
        const chuteReady = player.freefalling && !player.parachuting;
        this.btnJump.textContent = chuteReady ? '🪂 CHUTE' : 'JUMP';
        this.btnJump.classList.toggle('highlight', chuteReady);
      }
      if (this.btnCrouch) {
        this.btnCrouch.classList.toggle('active', !!player.crouching);
      }
      if (this.btnC4Foot) {
        this.btnC4Foot.classList.toggle('hidden', !hasC4);
        if (hasC4) this.btnC4Foot.textContent = `💣 BLOW (${weapons.stickyBombs.length})`;
      }
      if (this.btnEnter) {
        const canTube = dynEvents.canBoardTube(player);
        const nearVeh = !canTube ? vehicleMgr.findNearestVehicle(player.pos, 7.2) : null;
        const canBoard = !!(canTube || nearVeh);
        this.btnEnter.classList.toggle('highlight', canBoard);
        this.btnEnter.textContent = canTube ? '🚇 BOARD' : nearVeh ? (nearVeh.spec.isHeli ? '🚁 FLY' : nearVeh.spec.isBike ? '🏍 RIDE' : '🚗 ENTER') : 'ENTER';
      }
    } else if (mode === 'vehicle') {
      const v = player.vehicle;
      const isHeli = !!(v && v.spec.isHeli);
      const isPolice = !!(v && v.type === 'police');
      if (this.btnNitro) this.btnNitro.textContent = isHeli ? '▲ UP' : 'NITRO';
      if (this.btnDrift) this.btnDrift.textContent = isHeli ? '▼ DN' : 'DRIFT';
      if (this.btnGas) this.btnGas.textContent = isHeli ? 'FWD' : 'GAS';
      if (this.btnBrake) this.btnBrake.textContent = isHeli ? 'REV' : 'BRAKE';
      if (this.btnSiren) {
        this.btnSiren.classList.toggle('hidden', !isPolice);
        this.btnSiren.classList.toggle('active', isPolice && !!v.sirenOn);
      }
      if (this.btnDriveFire) {
        this.btnDriveFire.classList.toggle('hidden', activeWeapon.id === 'unarmed');
        this.btnDriveFire.textContent = activeWeapon.id === 'c4' ? 'C4' : activeWeapon.id === 'emp' ? 'EMP' : 'FIRE';
      }
      if (this.btnC4Drive) {
        this.btnC4Drive.classList.toggle('hidden', !hasC4);
      }
    }

    // Floating Golden Context Action Pill ([E] triggers!)
    if (this.btnAction) {
      let actionLabel = '';
      const qtl = manifest.queensTowerLift;
      const ub = manifest.unionBar;
      if (missionMgr.nearbyRing) {
        actionLabel = `★ START: ${missionMgr.nearbyRing.label.toUpperCase()}`;
      } else if (dynEvents.duelChallenger && Math.hypot(dynEvents.duelChallenger.vehicle.pos.x - player.pos.x, dynEvents.duelChallenger.vehicle.pos.z - player.pos.z) < 15) {
        actionLabel = '🏁 ACCEPT STREET DUEL';
      } else if (qtl && !player.vehicle && Math.hypot(player.pos.x - qtl.ground[0], player.pos.z - qtl.ground[2]) < 11 && player.pos.y < 8) {
        actionLabel = "🏛 QUEEN'S TOWER LIFT";
      } else if (qtl && !player.vehicle && player.pos.y > 46 && Math.hypot(player.pos.x, player.pos.z + 8) < 12) {
        actionLabel = '🏛 RETURN LIFT DOWN';
      } else if (ub && Math.hypot(player.pos.x - ub.pos[0], player.pos.z - ub.pos[2]) < ub.radius + 4) {
        actionLabel = '🍺 HEAL & ARMOUR 100%';
      } else if (player.vehicle && player.vehicle.type === 'taxi' && !missionMgr.taxiJob && !missionMgr.activeMission) {
        actionLabel = '🚕 START CAB FARE';
      }
      this.btnAction.classList.toggle('hidden', !actionLabel);
      if (actionLabel) this.btnAction.textContent = actionLabel;
    }
  }
}
