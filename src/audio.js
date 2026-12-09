/**
 * Next-Gen Web Audio Engine for Grand Theft Imperial:
 *  - Dynamic RPM-reactive engine synths, drift screech, UK Met Police sirens, rain, 3 London Radio Stations
 *  - Upgraded Crash Audio: multi-layered metal crunch, tempered glass shatter, roaring fireball explosion boom!
 */

const RADIO_STATIONS = [
  { id: 'off', name: 'RADIO OFF' },
  { id: 'imperial_fm', name: '104.7 IC RADIO (South Ken Synthwave)' },
  { id: 'exhibition_chill', name: '99.8 EXHIBITION LO-FI (Albertopolis Chill)' },
  { id: 'kensington_bass', name: '107.2 WEST LONDON BASS (UK Garage)' },
];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.initialized = false;
    this.muted = false;
    this.stationIdx = 1;
    this.radioStep = 0;
    this.radioTimer = 0;
  }

  /** Safe iOS Safari / Android Chrome AudioContext unlock & interrupted-state recovery */
  unlock() {
    if (!this.initialized) return;
    if (this.ctx && this.ctx.state !== 'running') {
      try { this.ctx.resume(); } catch (_) {}
    }
  }

  init() {
    if (this.initialized) {
      this.unlock();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    if (this.ctx.state !== 'running') {
      try { this.ctx.resume(); } catch (_) {}
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.48;
    this.master.connect(this.ctx.destination);

    // Spatial Stone-Hall & Garage Acoustic Convolver Reverb (Hintze Hall / South Ken Customs!)
    const irLen = Math.floor(this.ctx.sampleRate * 1.45);
    const irBuf = this.ctx.createBuffer(2, irLen, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = irBuf.getChannelData(ch);
      for (let i = 0; i < irLen; i++) {
        const decay = Math.pow(1.0 - i / irLen, 2.7);
        d[i] = (Math.random() * 2 - 1) * decay;
      }
    }
    this.reverbConv = this.ctx.createConvolver();
    this.reverbConv.buffer = irBuf;
    this.reverbGain = this.ctx.createGain();
    this.reverbGain.gain.value = 0.0;
    this.master.connect(this.reverbConv);
    this.reverbConv.connect(this.reverbGain);
    this.reverbGain.connect(this.ctx.destination);

    // Rich 3-Harmonic Engine Synth (Sub-bass growl + sawtooth mid + upper harmonics!)
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 260;
    this.engineFilter.Q.value = 3.2;

    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineSub = this.ctx.createOscillator();
    this.engineSub.type = 'sine';
    const o2g = this.ctx.createGain(); o2g.gain.value = 0.48;
    const subG = this.ctx.createGain(); subG.gain.value = 0.55;
    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(o2g); o2g.connect(this.engineFilter);
    this.engineSub.connect(subG); subG.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc1.start();
    this.engineOsc2.start();
    this.engineSub.start();

    // Shared noise buffer
    const bufLen = this.ctx.sampleRate * 2;
    this.noiseBuf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;

    // Tire screech
    const scSrc = this.ctx.createBufferSource();
    scSrc.buffer = this.noiseBuf;
    scSrc.loop = true;
    this.screechFilter = this.ctx.createBiquadFilter();
    this.screechFilter.type = 'bandpass';
    this.screechFilter.frequency.value = 1450;
    this.screechFilter.Q.value = 7.5;
    this.screechGain = this.ctx.createGain();
    this.screechGain.gain.value = 0.0;
    scSrc.connect(this.screechFilter);
    this.screechFilter.connect(this.screechGain);
    this.screechGain.connect(this.master);
    scSrc.start();

    // Rain
    const rSrc = this.ctx.createBufferSource();
    rSrc.buffer = this.noiseBuf;
    rSrc.loop = true;
    const rFlt = this.ctx.createBiquadFilter();
    rFlt.type = 'bandpass';
    rFlt.frequency.value = 1800;
    rFlt.Q.value = 0.6;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0.0;
    rSrc.connect(rFlt);
    rFlt.connect(this.rainGain);
    this.rainGain.connect(this.master);
    rSrc.start();

    // Met Police siren
    this.sirenOsc = this.ctx.createOscillator();
    this.sirenOsc.type = 'sawtooth';
    const sFlt = this.ctx.createBiquadFilter();
    sFlt.type = 'bandpass';
    sFlt.frequency.value = 1100;
    this.sirenGain = this.ctx.createGain();
    this.sirenGain.gain.value = 0.0;
    this.sirenOsc.connect(sFlt);
    sFlt.connect(this.sirenGain);
    this.sirenGain.connect(this.master);
    this.sirenOsc.start();

    // Ambient London city air / wind rush scaling dynamically with speed!
    const wSrc = this.ctx.createBufferSource();
    wSrc.buffer = this.noiseBuf;
    wSrc.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'lowpass';
    this.windFilter.frequency.value = 340;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0.025;
    wSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    wSrc.start();

    // NPAS Police Helicopter Throbbing Rotor Blades Voice!
    const hSrc = this.ctx.createBufferSource();
    hSrc.buffer = this.noiseBuf;
    hSrc.loop = true;
    this.heliFilter = this.ctx.createBiquadFilter();
    this.heliFilter.type = 'lowpass';
    this.heliFilter.frequency.value = 180;
    this.heliGain = this.ctx.createGain();
    this.heliGain.gain.value = 0.0;
    hSrc.connect(this.heliFilter);
    this.heliFilter.connect(this.heliGain);
    this.heliGain.connect(this.master);
    hSrc.start();

    // Distant South Kensington Underground Tube Train Rumble!
    const tSrc = this.ctx.createBufferSource();
    tSrc.buffer = this.noiseBuf;
    tSrc.loop = true;
    const tFlt = this.ctx.createBiquadFilter();
    tFlt.type = 'lowpass';
    tFlt.frequency.value = 64;
    this.tubeGain = this.ctx.createGain();
    this.tubeGain.gain.value = 0.0;
    tSrc.connect(tFlt);
    tFlt.connect(this.tubeGain);
    this.tubeGain.connect(this.master);
    tSrc.start();

    this.initialized = true;
  }

  getStationName() { return RADIO_STATIONS[this.stationIdx].name; }
  cycleRadio() { this.stationIdx = (this.stationIdx + 1) % RADIO_STATIONS.length; this.radioStep = 0; return this.getStationName(); }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0.0 : 0.48, this.ctx.currentTime, 0.04);
    if (this.reverbGain && this.ctx && this.muted) this.reverbGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.04);
    return this.muted;
  }

  update(dt, { inVehicle, speedRatio, throttle, vehicleType, driftAmount, sirenIntensity, sirenDoppler = 0, heliIntensity = 0, reverbAmount = 0, tubeProx = 0, rainAmount, time, damaged }) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (this.reverbGain) {
      this.reverbGain.gain.setTargetAtTime(reverbAmount * 0.55, now, 0.25);
    }
    if (this.tubeGain) {
      const rumble = tubeProx > 0.05 ? tubeProx * (0.04 + 0.05 * Math.max(0, Math.sin(time * 0.45))) : 0.0;
      this.tubeGain.gain.setTargetAtTime(rumble, now, 0.35);
    }

    if (inVehicle) {
      const base = vehicleType === 'bus' ? 36 : vehicleType === 'van' ? 44 : vehicleType === 'suv' ? 48
        : vehicleType === 'motorbike' ? 92 : vehicleType === 'supercar' ? 68 : vehicleType === 'coupe' ? 64 : 52;
      const gearMod = (speedRatio * 4.2) % 1.0;
      const sputter = damaged ? Math.sin(time * 28) * 9 : 0;
      const rpm = base + speedRatio * base * 1.45 + gearMod * base * 0.72 + (throttle > 0.1 ? 14 : 0) + sputter;
      this.engineOsc1.frequency.setTargetAtTime(Math.max(25, rpm), now, 0.06);
      this.engineOsc2.frequency.setTargetAtTime(Math.max(40, rpm * (vehicleType === 'supercar' ? 1.5 : 2.0)), now, 0.06);
      if (this.engineSub) this.engineSub.frequency.setTargetAtTime(Math.max(22, rpm * 0.5), now, 0.06);
      this.engineFilter.frequency.setTargetAtTime(220 + speedRatio * 980 + (throttle > 0 ? 290 : 0), now, 0.07);
      this.engineGain.gain.setTargetAtTime(0.11 + Math.abs(throttle) * 0.08 + speedRatio * 0.05, now, 0.08);
    } else {
      this.engineGain.gain.setTargetAtTime(0.0, now, 0.12);
    }

    const sc = inVehicle ? Math.min(0.14, driftAmount * 0.16) : 0.0;
    this.screechGain.gain.setTargetAtTime(sc, now, 0.05);
    if (sc > 0.01) this.screechFilter.frequency.setTargetAtTime(1250 + driftAmount * 520, now, 0.06);

    if (sirenIntensity > 0.02) {
      const c = (time * 1.8) % 2.0;
      const baseF = c < 1.0 ? 660 + 280 * Math.sin(c * Math.PI) : 780 + 440 * Math.sin((c - 1.0) * Math.PI * 3.0) * 0.5 + 160;
      this.sirenOsc.frequency.setTargetAtTime(baseF * (1.0 + sirenDoppler), now, 0.04);
      this.sirenGain.gain.setTargetAtTime(Math.min(0.11, sirenIntensity * 0.11), now, 0.08);
    } else {
      this.sirenGain.gain.setTargetAtTime(0.0, now, 0.12);
    }
    this.rainGain.gain.setTargetAtTime(rainAmount * 0.09, now, 0.3);
    if (this.heliGain) {
      // Rhythmic ~11 Hz chopper rotor chop!
      const chop = heliIntensity > 0.02 ? (0.45 + 0.55 * Math.sin(time * 68.0)) * heliIntensity * 0.16 : 0.0;
      this.heliGain.gain.setTargetAtTime(Math.max(0, chop), now, 0.03);
    }
    if (this.windGain) {
      this.windGain.gain.setTargetAtTime(0.02 + speedRatio * 0.065, now, 0.15);
      this.windFilter.frequency.setTargetAtTime(280 + speedRatio * 750, now, 0.15);
    }

    const st = RADIO_STATIONS[this.stationIdx].id;
    if (inVehicle && st !== 'off') {
      const dur = st === 'kensington_bass' ? 0.15 : st === 'imperial_fm' ? 0.18 : 0.24;
      this.radioTimer += dt;
      if (this.radioTimer >= dur) {
        this.radioTimer -= dur;
        this._playRadioStep(st, this.radioStep++);
      }
    }
  }

  _playRadioStep(st, step) {
    if (st === 'imperial_fm') {
      const bass = [55, 55, 55, 55, 65.4, 65.4, 73.4, 61.7];
      const arp = [220, 261.6, 329.6, 392, 329.6, 261.6, 293.7, 329.6];
      this._tone(bass[Math.floor(step / 4) % bass.length], 'sawtooth', 0.14, 0.045, 380);
      if (step % 2 === 0) this._tone(arp[step % arp.length], 'triangle', 0.15, 0.028, 1800);
      if (step % 4 === 0) this._kick(0.08);
      if (step % 8 === 4) this._snare(0.045);
    } else if (st === 'exhibition_chill') {
      const chords = [[261.6, 329.6, 392, 493.9], [220, 261.6, 329.6, 392], [174.6, 220, 261.6, 329.6], [196, 246.9, 293.7, 349.2]];
      if (step % 8 === 0) for (const f of chords[Math.floor(step / 8) % chords.length]) this._tone(f, 'sine', 0.95, 0.018, 900);
      if (step % 4 === 0) this._kick(0.05);
      if (step % 8 === 4) this._snare(0.025);
    } else if (st === 'kensington_bass') {
      const pat = [65.4, 0, 65.4, 77.8, 0, 87.3, 65.4, 0, 58.3, 0, 65.4, 0, 73.4, 0, 87.3, 77.8];
      const n = pat[step % pat.length];
      if (n > 0) this._tone(n, 'sawtooth', 0.13, 0.055, 520);
      if (step % 4 === 0 || step % 16 === 10) this._kick(0.09);
      if (step % 8 === 4) this._snare(0.055);
    }
  }

  _tone(freq, type, dur, vol, cutoff = 2000) {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    flt.type = 'lowpass';
    flt.frequency.value = cutoff;
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(flt); flt.connect(g); g.connect(this.master);
    osc.start(now); osc.stop(now + dur + 0.02);
  }

  _kick(vol = 0.1) {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.12);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g); g.connect(this.master);
    osc.start(now); osc.stop(now + 0.15);
  }

  _snare(vol = 0.05) {
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'highpass'; flt.frequency.value = 1200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(flt); flt.connect(g); g.connect(this.master);
    src.start(now); src.stop(now + 0.10);
  }

  playHorn(isBus = false) {
    if (!this.initialized) return;
    this._tone(isBus ? 185 : 370, 'sawtooth', 0.28, 0.11, 1400);
    this._tone(isBus ? 233 : 466, 'sawtooth', 0.28, 0.11, 1400);
  }

  playCrash(intensity = 0.6, heavy = false) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    // Deep metallic crunch body
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(heavy ? 1100 : 750, now);
    flt.frequency.exponentialRampToValueAtTime(140, now + (heavy ? 0.44 : 0.26));
    flt.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(Math.min(0.45, 0.16 + intensity * 0.30), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.46 : 0.28));
    src.connect(flt); flt.connect(g); g.connect(this.master);
    src.start(now); src.stop(now + 0.48);

    // Metallic ring clang on heavy impacts!
    if (heavy) {
      this._tone(210, 'sawtooth', 0.28, 0.14, 900);
      this._tone(347, 'square', 0.20, 0.08, 1200);
    }
    this._kick(Math.min(0.32, 0.12 + intensity * 0.22));
  }

  playGlassShatter() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'highpass';
    flt.frequency.value = 3400;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    src.connect(flt); flt.connect(g); g.connect(this.master);
    src.start(now); src.stop(now + 0.34);
    // High crystalline tinkle shards
    [2800, 3650, 4420, 5100].forEach((f, idx) => {
      setTimeout(() => this._tone(f, 'triangle', 0.10, 0.05, 7000), idx * 32);
    });
  }

  playExplosion() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    // Massive sub-bass shockwave drop
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(98, now);
    sub.frequency.exponentialRampToValueAtTime(22, now + 1.15);
    sg.gain.setValueAtTime(0.55, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    sub.connect(sg); sg.connect(this.master);
    sub.start(now); sub.stop(now + 1.3);

    // Roaring fiery blast noise tail
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(1600, now);
    flt.frequency.exponentialRampToValueAtTime(90, now + 1.65);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.52, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.75);
    src.connect(flt); flt.connect(g); g.connect(this.master);
    src.start(now); src.stop(now + 1.8);
  }

  playTyreBlowout() {
    if (!this.initialized) return;
    this._kick(0.32);
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass'; flt.frequency.value = 2200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    src.connect(flt); flt.connect(g); g.connect(this.master);
    src.start(now); src.stop(now + 0.58);
  }

  playThunder() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(340, now);
    flt.frequency.exponentialRampToValueAtTime(55, now + 2.4);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.34, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.5);
    src.connect(flt); flt.connect(g); g.connect(this.master);
    src.start(now); src.stop(now + 2.6);
  }

  playSprayPaint() {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass'; flt.frequency.value = 3800; flt.Q.value = 1.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    src.connect(flt); flt.connect(g); g.connect(this.master);
    src.start(now); src.stop(now + 0.9);
  }

  playBackfire() {
    if (!this.initialized) return;
    this._kick(0.14);
    this._snare(0.07);
    setTimeout(() => { this._kick(0.09); this._snare(0.05); }, 95);
  }

  playTurboFlutter() {
    if (!this.initialized) return;
    [0, 75, 145].forEach((ms, idx) => {
      setTimeout(() => {
        const now = this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const flt = this.ctx.createBiquadFilter();
        flt.type = 'bandpass'; flt.frequency.value = 2600 - idx * 320; flt.Q.value = 3.5;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.09 * (1.0 - idx * 0.25), now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        src.connect(flt); flt.connect(g); g.connect(this.master);
        src.start(now); src.stop(now + 0.10);
      }, ms);
    });
  }

  playDoor() {
    if (!this.initialized) return;
    this._kick(0.14);
    setTimeout(() => this._tone(160, 'triangle', 0.08, 0.06, 600), 65);
  }
  playFootstep() { if (this.initialized) this._snare(0.025); }
  playCollect() {
    if (!this.initialized) return;
    this._tone(587.3, 'triangle', 0.14, 0.12, 3200);
    setTimeout(() => this._tone(880.0, 'triangle', 0.22, 0.13, 3600), 90);
  }
  playMissionPassed() {
    if (!this.initialized) return;
    [261.6, 329.6, 392.0, 523.3].forEach((n, i) => setTimeout(() => this._tone(n, 'sawtooth', 0.55, 0.09, 1800), i * 110));
  }
  playWasted() {
    if (!this.initialized) return;
    this._tone(92, 'sawtooth', 1.4, 0.18, 280);
    this._tone(65, 'sine', 1.6, 0.22, 200);
  }
  playStuntWhoosh() {
    if (!this.initialized) return;
    this._tone(220, 'sine', 0.5, 0.10, 1200);
    setTimeout(() => this._tone(440, 'triangle', 0.45, 0.09, 2000), 120);
  }
}
