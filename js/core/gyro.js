// Optional gyro aiming: while the lens is aimed, tilting the iPad nudges the camera.
export class Gyro {
  constructor(game) {
    this.game = game; this.enabled = false; this.prev = null;
    this.onOrient = (e) => this.handle(e);
  }
  async request() {
    try {
      const D = window.DeviceOrientationEvent;
      if (D && typeof D.requestPermission === 'function') { const r = await D.requestPermission(); return r === 'granted'; }
      return !!D;
    } catch (e) { return false; }
  }
  setEnabled(on) {
    if (on === this.enabled) return;
    this.enabled = on; this.prev = null;
    if (on) window.addEventListener('deviceorientation', this.onOrient); else window.removeEventListener('deviceorientation', this.onOrient);
  }
  handle(e) {
    if (e.beta == null || e.gamma == null) return;
    const g = this.game;
    // In landscape, gamma is pitch-ish and beta is yaw-ish; flip with orientation.
    const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    const sgn = ang === 90 ? 1 : -1;
    const cur = { yaw: e.beta * sgn, pitch: e.gamma * sgn };
    if (this.prev && g.lens && g.lens.active && g.canControl()) {
      let dy = cur.yaw - this.prev.yaw, dp = cur.pitch - this.prev.pitch;
      if (Math.abs(dy) > 30 || Math.abs(dp) > 30) { dy = 0; dp = 0; }
      const k = Math.PI / 180 * 1.2;
      g.input.camDX += dy * k; g.input.camDY += -dp * k;
    }
    this.prev = cur;
  }
}
