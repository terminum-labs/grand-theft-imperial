/**
 * LIVE BRITISH METROPOLITAN POLICE RADIO SCANNER
 * Radio-squelch chime + en-GB SpeechSynthesis voice + live Dispatch Subtitle Strip!
 * Dynamically announces your actual vehicle class, paint colour, current SW7 street,
 * speed, C4 explosions, spike strip hits & NPAS helicopter deployment!
 */

function hexToColorName(hex) {
  if (!hex) return 'dark';
  const r = parseInt(hex.slice(1, 3), 16) || 0;
  const g = parseInt(hex.slice(3, 5), 16) || 0;
  const b = parseInt(hex.slice(5, 7), 16) || 0;
  if (r > 200 && g > 200 && b > 200) return 'white';
  if (r < 48 && g < 48 && b < 55) return 'black';
  if (r > 160 && g < 70 && b < 70) return 'crimson red';
  if (r > 180 && g > 110 && b < 60) return 'gold';
  if (b > 120 && r < 70) return 'Imperial blue';
  if (g > 90 && r < 70) return 'racing green';
  if (r > 120 && b > 120) return 'purple';
  return 'metallic';
}

export class PoliceRadioScanner {
  constructor(audio) {
    this.audio = audio;
    this.el = document.getElementById('police-radio-bar');
    this.textEl = document.getElementById('police-radio-text');
    this.timer = 0;
    this.cooldown = 0;
    this.voiceEnabled = true;
    this.ukVoice = null;

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const pick = () => {
        const list = window.speechSynthesis.getVoices();
        this.ukVoice = list.find((v) => v.lang === 'en-GB') || list.find((v) => v.lang.startsWith('en')) || null;
      };
      pick();
      window.speechSynthesis.onvoiceschanged = pick;
    }
  }

  _playSquelch() {
    if (!this.audio || !this.audio.initialized || !this.audio.ctx) return;
    this.audio._tone(1680, 'sine', 0.06, 0.055, 3400);
    setTimeout(() => this.audio._snare(0.03), 55);
  }

  broadcast(text, priority = false) {
    if (!priority && this.cooldown > 0) return;
    this.cooldown = priority ? 4.5 : 10.5;
    this.timer = 5.6;

    this._playSquelch();
    if (this.el && this.textEl) {
      this.textEl.textContent = text;
      this.el.classList.remove('hidden');
    }

    if (this.voiceEnabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text);
        if (this.ukVoice) u.voice = this.ukVoice;
        u.lang = 'en-GB';
        u.rate = 1.12;
        u.pitch = 0.94;
        u.volume = 0.52;
        window.speechSynthesis.speak(u);
      } catch {
        // Ignore TTS permission errors gracefully
      }
    }
  }

  describeSuspect(player, street) {
    const v = player.vehicle;
    if (!v) return `suspect on foot near ${street}`;
    let hex = '#003e74';
    if (v.paintMats && v.paintMats[0]) hex = '#' + v.paintMats[0].color.getHexString();
    const col = hexToColorName(hex);
    const mph = Math.round(Math.abs(v.speed) * 2.237);
    const spdStr = mph > 45 ? ` doing ${mph} miles per hour` : '';
    return `suspect in a ${col} ${v.label} on ${street}${spdStr}`;
  }

  callWanted(lvl, player, street) {
    const desc = this.describeSuspect(player, street);
    if (lvl === 1) this.broadcast(`Control to SW7 units: 10-32 pursuit, ${desc}. Intercept and caution.`, true);
    else if (lvl === 2) this.broadcast(`All units Kensington: ${desc}. Tactical Stinger spike strips authorised!`, true);
    else if (lvl === 3) this.broadcast(`Priority Alpha! NPAS 15 Helicopter now airborne over South Kensington tracking ${desc}!`, true);
    else if (lvl >= 4) this.broadcast(`Code Red SW7 Lockdown! Armed Response interceptors converging on ${desc}!`, true);
  }

  callCustom(msg) {
    this.broadcast(msg, true);
  }

  update(dt) {
    if (this.cooldown > 0) this.cooldown -= dt;
    if (this.timer > 0) {
      this.timer -= dt;
      if (this.timer <= 0 && this.el) this.el.classList.add('hidden');
    }
  }
}
