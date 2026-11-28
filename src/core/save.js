import { Game } from '../sim/game.js';
import { CFG } from '../data/config.js';
import { STAGES } from '../data/buildings.js';

const PFX = 'rotc.';
export const SLOT_IDS = ['auto', '1', '2', '3', '4', '5'];
export const slotName = (s) => (s === 'auto' ? 'Autosalvataggio' : `Slot ${s}`);

const mem = {};   // fallback se localStorage non è disponibile
const store = {
  get(k) { try { const v = localStorage.getItem(k); return v; } catch { return mem[k] ?? null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch { mem[k] = v; return false; } },
  del(k) { try { localStorage.removeItem(k); } catch { /* */ } delete mem[k]; },
};

export function metaOf(g) {
  return { name: g.name, day: g.clock.day, season: g.clock.season, pop: g.survivors.length, stage: STAGES[g.stage].name, time: Date.now(), v: CFG.VERSION };
}
export function saveGame(g, slot) {
  const data = g.serialize();
  const ok1 = store.set(PFX + 'save.' + slot, JSON.stringify(data));
  const meta = metaOf(g);
  store.set(PFX + 'meta.' + slot, JSON.stringify(meta));
  return { ok: ok1, meta };
}
export function loadGame(slot) {
  const raw = store.get(PFX + 'save.' + slot); if (!raw) return null;
  try { const d = JSON.parse(raw); if (d.v > CFG.VERSION) return null; return Game.deserialize(d); } catch (e) { console.error('Caricamento fallito', e); return null; }
}
export function getMeta(slot) { try { return JSON.parse(store.get(PFX + 'meta.' + slot)); } catch { return null; } }
export function listSaves() { return SLOT_IDS.map((slot) => ({ slot, meta: getMeta(slot) })); }
export function deleteSave(slot) { store.del(PFX + 'save.' + slot); store.del(PFX + 'meta.' + slot); }
export function lastSlot() {
  let best = null; for (const s of listSaves()) if (s.meta && (!best || s.meta.time > best.meta.time)) best = s; return best;
}
export function exportSlot(slot) { return store.get(PFX + 'save.' + slot); }
export function importSave(text, slot) {
  const d = JSON.parse(text); if (!d || !d.world || !d.survivors) throw new Error('File non valido');
  const g = Game.deserialize(d); return saveGame(g, slot);
}

const DEF_SETTINGS = { autosave: 60, effects: true, grid: true, toasts: true };
export function loadSettings() { try { return { ...DEF_SETTINGS, ...JSON.parse(store.get(PFX + 'settings')) }; } catch { return { ...DEF_SETTINGS }; } }
export function saveSettings(s) { store.set(PFX + 'settings', JSON.stringify(s)); }
