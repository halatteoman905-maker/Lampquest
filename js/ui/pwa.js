// Service-worker registration and the "update available" notice.
export function registerSW(game) {
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    const offer = (worker) => {
      if (!worker || !navigator.serviceWorker.controller) return; // first install: nothing to update
      const el = document.createElement('div');
      el.className = 'panel update-toast';
      el.innerHTML = '<span>A new version of the game is ready.</span><button class="btn primary">Update</button><button class="btn ghost">Later</button>';
      document.body.appendChild(el);
      el.querySelector('.primary').addEventListener('click', async () => {
        if (game.canSave()) await game.saveGame('auto');
        worker.postMessage('skipWaiting');
      });
      el.querySelector('.ghost').addEventListener('click', () => el.remove());
    };
    if (reg.waiting) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); });
    });
    // check for updates when the app comes back to the foreground
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloaded) return; reloaded = true; location.reload(); });
}
