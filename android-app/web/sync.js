// Sincronización con Firestore preparada para trabajar sin conexión.
// Mismas colecciones y funciones globales que usa index.html.
import { initializeApp } from 'firebase/app';
import {
  initializeFirestore, persistentLocalCache, collection, doc, setDoc, deleteDoc,
  onSnapshot, getDocs, getDocFromServer,
} from 'firebase/firestore';

const db = initializeFirestore(initializeApp(window.MORPHIA_FIREBASE), { localCache: persistentLocalCache() });
const COLLECTIONS = [
  ['morphia_products', 'products', 'name'],
  ['morphia_workshop_spools', 'workshopSpools', 'createdAt'],
  ['morphia_workshop_logs', 'workshopLogs', 'date'],
  ['morphia_clients', 'clients', 'name'],
  ['morphia_movements', 'movements', 'date'],
  ['morphia_guides', 'guides', 'date'],
];

const STATUS = {
  live: ['bg-neonGreen', 'Sincronizado'],
  wait: ['bg-neonAmber', 'Conectando…'],
  offline: ['bg-neonAmber', 'Sin conexión · se guarda en el celular'],
  error: ['bg-neonMagenta', 'La nube rechazó la conexión'],
};
let synced = false;
function status(kind) {
  const [color, text] = STATUS[kind];
  const dot = document.getElementById('cloud-dot');
  const label = document.getElementById('cloud-status-text');
  if (dot) dot.className = `w-2 h-2 rounded-full ${color} shrink-0`;
  if (label) label.textContent = text;
}

function failed(err) {
  console.warn('Firestore:', err);
  status('error');
  if (window.showToast) window.showToast('No se pudo guardar en la nube', 'neonMagenta');
}

// Las promesas de escritura solo terminan cuando responde el servidor. No se espera
// por ellas: sin internet la pantalla quedaría congelada. Firestore guarda la cola
// en el celular y la envía al volver la conexión.
window.cloudSaveDoc = async (col, id, data) => { setDoc(doc(db, col, id), data, { merge: true }).catch(failed); };
window.cloudDeleteDoc = async (col, id) => { deleteDoc(doc(db, col, id)).catch(failed); };
window.cloudClearAllCollections = async () => {
  for (const [col] of COLLECTIONS) {
    const snap = await getDocs(collection(db, col));
    snap.forEach((d) => { deleteDoc(d.ref).catch(failed); });
  }
};

// Varias colecciones llegan a la vez: se dibuja una sola vez por cuadro.
let queued = false;
function refresh() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; window.saveLocalBackup(); window.renderAll(); });
}

async function seedConfig(ref) {
  try {
    const snap = await getDocFromServer(ref);
    if (!snap.exists()) await setDoc(ref, { seeded: true, pin: window.appState.pin, googleSheetsUrl: '', company: window.appState.company });
  } catch (e) { /* sin conexión: se intenta en el próximo inicio */ }
}

window.initCloudSync = async () => {
  const cfg = doc(db, 'morphia_config', 'main');
  status(navigator.onLine ? 'wait' : 'offline');
  addEventListener('offline', () => status('offline'));
  addEventListener('online', () => status(synced ? 'live' : 'wait'));

  onSnapshot(cfg, { includeMetadataChanges: true }, (snap) => {
    if (!snap.metadata.fromCache) { synced = true; status('live'); } else if (!navigator.onLine) status('offline');
    if (!snap.exists()) return;
    const d = snap.data();
    const s = window.appState;
    if (d.pin) s.pin = d.pin;
    if (typeof d.googleSheetsUrl === 'string') s.googleSheetsUrl = d.googleSheetsUrl;
    if (d.company) s.company = { ...s.company, ...d.company };
    if (Array.isArray(d.productBrands)) s.productBrands = d.productBrands;
    if (Array.isArray(d.savedProductNames)) s.savedProductNames = d.savedProductNames;
    refresh();
  }, (e) => { console.warn(e); status('error'); });

  for (const [col, key, sort] of COLLECTIONS) {
    const seenKey = 'morphia_seen_' + col;
    onSnapshot(collection(db, col), (snap) => {
      let items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (!snap.metadata.fromCache) localStorage.setItem(seenKey, '1');
      else if (!localStorage.getItem(seenKey)) {
        // La nube nunca ha respondido en este celular: la caché está incompleta,
        // así que se suma a lo que hay en lugar de reemplazarlo.
        const merged = new Map(window.appState[key].map((x) => [x.id, x]));
        items.forEach((x) => merged.set(x.id, { ...merged.get(x.id), ...x }));
        items = [...merged.values()];
      }
      items.sort((a, b) => String(b[sort] || '').localeCompare(String(a[sort] || '')));
      window.appState[key] = items;
      refresh();
    }, (e) => { console.warn(e); status('error'); });
  }
  seedConfig(cfg);
};
