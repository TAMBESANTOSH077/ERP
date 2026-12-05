/* ============================================================
   STORE — browser persistence for the demo database.
   The in-memory `db` (state.js + seed.js) is saved to localStorage
   after user interactions, so records you add / edit / delete survive
   a page reload. This is a FRONTEND-ONLY stand-in for a backend.
   Replace with API calls when the backend exists (see DEV_HANDOFF).
   ============================================================ */
const KEY = 'erp-db-v2';

export function loadPersisted(db) {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return false;
    const saved = JSON.parse(raw);
    if (saved._seedVersion !== db._seedVersion) return false; // schema changed → start fresh
    for (const k of Object.keys(saved)) {
      const cur = db[k], val = saved[k];
      if (Array.isArray(cur) && Array.isArray(val)) cur.splice(0, cur.length, ...val);
      else if (cur && typeof cur === 'object' && !Array.isArray(cur) && val && typeof val === 'object') {
        Object.keys(cur).forEach(kk => delete cur[kk]); Object.assign(cur, val);
      } else db[k] = val;
    }
    return true;
  } catch (e) {
    console.warn('[store] could not load saved data, using demo data', e);
    return false;
  }
}

let timer = null, dbRef = null;
export function persistNow() {
  if (!dbRef) return;
  try { localStorage.setItem(KEY, JSON.stringify(dbRef)); }
  catch (e) { console.warn('[store] save failed (storage full or blocked)', e); }
}
export function schedulePersist(delay = 350) {
  clearTimeout(timer);
  timer = setTimeout(persistNow, delay);
}

/* Save shortly after any interaction that could have mutated data. */
export function initAutoPersist(db) {
  dbRef = db;
  ['click', 'change', 'drop', 'submit', 'keyup'].forEach(evt => document.addEventListener(evt, () => schedulePersist(), true));
  window.addEventListener('beforeunload', persistNow);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') persistNow(); });
}

export function resetDemoData() {
  clearTimeout(timer);
  dbRef = null; // stop beforeunload from re-saving
  localStorage.removeItem(KEY);
  location.reload();
}

export function exportBackup(db) {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `erp-demo-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove();
}

export function importBackup(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      try {
        const data = JSON.parse(r.result);
        if (!data || typeof data !== 'object' || !Array.isArray(data.customers)) throw new Error('This file is not an ERP demo backup.');
        clearTimeout(timer); dbRef = null;
        localStorage.setItem(KEY, JSON.stringify(data));
        resolve();
      } catch (e) { reject(e); }
    };
    r.onerror = () => reject(new Error('Could not read the file.'));
    r.readAsText(file);
  });
}

export function storageInfo() {
  const raw = localStorage.getItem(KEY);
  return { saved: !!raw, kb: raw ? Math.round(raw.length / 1024) : 0 };
}
