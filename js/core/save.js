// Save slots in IndexedDB (localStorage fallback), plus a portable text "save code" for backups.
const DB_NAME = 'lamplighter', STORE = 'saves', SLOTS = 3;

function openDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) { reject(new Error('no idb')); return; }
    let req;
    try { req = indexedDB.open(DB_NAME, 1); } catch (e) { reject(e); return; }
    req.onupgradeneeded = () => { const db = req.result; if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'slot' }); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('blocked'));
  });
}

function checksum(str) { let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); }
function toB64(str) { const bytes = new TextEncoder().encode(str); let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(bin); }
function fromB64(b64) { const bin = atob(b64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return new TextDecoder().decode(bytes); }

export class SaveStore {
  constructor() { this.db = null; this.mode = 'idb'; this.ready = this.open(); }
  async open() {
    try { this.db = await openDB(); this.mode = 'idb'; } catch (e) { this.mode = 'local'; }
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* ignore */ }
  }
  _tx(mode) { return this.db.transaction(STORE, mode).objectStore(STORE); }
  async write(slot, state, meta) {
    await this.ready;
    const rec = { slot, savedAt: Date.now(), meta, data: JSON.stringify(state) };
    if (this.mode === 'idb') {
      try {
        await new Promise((res, rej) => { const r = this._tx('readwrite').put(rec); r.onsuccess = res; r.onerror = () => rej(r.error); });
        return true;
      } catch (e) { this.mode = 'local'; }
    }
    try { localStorage.setItem('ll_save_' + slot, JSON.stringify(rec)); return true; } catch (e) { return false; }
  }
  async readRecord(slot) {
    await this.ready;
    if (this.mode === 'idb') {
      try {
        const rec = await new Promise((res, rej) => { const r = this._tx('readonly').get(slot); r.onsuccess = () => res(r.result || null); r.onerror = () => rej(r.error); });
        if (rec) return rec;
      } catch (e) { /* fall through */ }
    }
    try { const s = localStorage.getItem('ll_save_' + slot); return s ? JSON.parse(s) : null; } catch (e) { return null; }
  }
  async read(slot) { const r = await this.readRecord(slot); if (!r) return null; try { return JSON.parse(r.data); } catch (e) { return null; } }
  async list() { const out = []; for (let i = 0; i < SLOTS; i++) { const r = await this.readRecord(i); out.push(r ? { slot: i, savedAt: r.savedAt, meta: r.meta } : null); } return out; }
  async remove(slot) {
    await this.ready;
    if (this.mode === 'idb') { try { await new Promise((res, rej) => { const r = this._tx('readwrite').delete(slot); r.onsuccess = res; r.onerror = () => rej(r.error); }); } catch (e) { /* ignore */ } }
    try { localStorage.removeItem('ll_save_' + slot); } catch (e) { /* ignore */ }
  }
}

// Save code: "LL1." + base64(JSON) + "." + checksum. Robust to whitespace and line breaks.
export function encodeSave(state) { const json = JSON.stringify(state); return 'LL1.' + toB64(json) + '.' + checksum(json); }
export function decodeSave(code) {
  const c = String(code || '').replace(/\s+/g, '');
  const parts = c.split('.');
  if (parts.length !== 3 || parts[0] !== 'LL1') throw new Error('That does not look like a Lamplighter save code.');
  let json;
  try { json = fromB64(parts[1]); } catch (e) { throw new Error('The save code is damaged (could not decode).'); }
  if (checksum(json) !== parts[2]) throw new Error('The save code is damaged (checksum mismatch).');
  const st = JSON.parse(json);
  if (!st || typeof st !== 'object' || !st.version) throw new Error('The save code is missing game data.');
  return st;
}

export const SLOT_COUNT = SLOTS;
