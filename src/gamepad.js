/**
 * FULL PLAYSTATION DUALSENSE / XBOX CONTROLLER SUPPORT (Web Gamepad API)
 * Analog steering, R2/L2 trigger throttle & brake, Right-Stick camera look,
 * button triggers (Enter/Exit, Drift, Nitro, Fire, Weapon Cycle, Camera, Radio)
 * + Dual-Motor Haptic Vibration Rumble on Crashes, Explosions & Gunfire!
 */

export class GamepadController {
  constructor() {
    this.connected = false;
    this.prevBtns = [];
  }

  poll() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && pads[0] ? pads[0] : null;
    if (!gp) {
      this.connected = false;
      return null;
    }
    this.connected = true;

    const dz = (v, t = 0.14) => (Math.abs(v) < t ? 0 : v);
    const pressed = (idx) => !!(gp.buttons[idx] && gp.buttons[idx].pressed);
    const justPressed = (idx) => pressed(idx) && !this.prevBtns[idx];
    const val = (idx) => (gp.buttons[idx] ? gp.buttons[idx].value : 0);

    const out = {
      steer: -dz(gp.axes[0] || 0),
      moveY: -dz(gp.axes[1] || 0),
      lookX: dz(gp.axes[2] || 0, 0.16),
      lookY: dz(gp.axes[3] || 0, 0.16),
      throttle: val(7) - val(6), // R2 - L2
      handbrake: pressed(0),     // Cross / A
      nitro: pressed(2),         // Square / X
      fire: pressed(5),          // R1 / RB
      climbUp: pressed(0) || pressed(2),
      climbDown: pressed(1),     // Circle / B
      justEnterExit: justPressed(3),   // Triangle / Y
      justDetonate: justPressed(1),    // Circle / B
      justNextWeapon: justPressed(4),  // L1 / LB
      justCamera: justPressed(12),     // D-Pad Up
      justRadio: justPressed(15),      // D-Pad Right
      justWeather: justPressed(14),    // D-Pad Left
      justMap: justPressed(9),         // Options / Start
    };

    this.prevBtns = gp.buttons.map((b) => !!b.pressed);
    return out;
  }

  rumble(strong = 0.6, weak = 0.4, durationMs = 220) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && pads[0] ? pads[0] : null;
    if (!gp || !gp.vibrationActuator || !gp.vibrationActuator.playEffect) return;
    try {
      gp.vibrationActuator.playEffect('dual-rumble', {
        startDelay: 0,
        duration: durationMs,
        weakMagnitude: Math.min(1, weak),
        strongMagnitude: Math.min(1, strong),
      });
    } catch {
      // Ignore unsupported controller rumble gracefully
    }
  }
}
