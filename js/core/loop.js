// Fixed 60 Hz simulation with interpolated rendering.
export class Loop {
  constructor({ tick, render, hz = 60 }) {
    this.tickFn = tick;
    this.renderFn = render;
    this.step = 1 / hz;
    this.acc = 0;
    this.last = 0;
    this.running = false;
    this.frameMs = 16.7;      // smoothed frame time (ms)
    this.rawFrameMs = 16.7;
    this.fps = 60;
    this.ticks = 0;
    this.time = 0;            // simulation time (s)
    this._raf = this._raf.bind(this);
    this._fpsAcc = 0; this._fpsFrames = 0;
  }
  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.acc = 0;
    requestAnimationFrame(this._raf);
  }
  stop() { this.running = false; }
  _raf(now) {
    if (!this.running) return;
    requestAnimationFrame(this._raf);
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (dt < 0) dt = 0;
    this.rawFrameMs = dt * 1000;
    this.frameMs += (this.rawFrameMs - this.frameMs) * 0.1;
    this._fpsAcc += dt; this._fpsFrames++;
    if (this._fpsAcc >= 0.5) { this.fps = this._fpsFrames / this._fpsAcc; this._fpsAcc = 0; this._fpsFrames = 0; }
    if (dt > 0.25) dt = 0.25; // avoid spiral of death after tab switches
    this.acc += dt;
    let n = 0;
    while (this.acc >= this.step && n < 8) {
      this.tickFn(this.step);
      this.acc -= this.step;
      this.ticks++; n++;
      this.time += this.step;
    }
    if (n === 8) this.acc = 0;
    this.lastTicks = n;
    this.renderFn(this.acc / this.step, dt);
    const cpu = performance.now() - now;
    this.cpuMs = (this.cpuMs || cpu) + (cpu - (this.cpuMs || cpu)) * 0.1;
  }
  resetClock() { this.last = performance.now(); this.acc = 0; }
}
