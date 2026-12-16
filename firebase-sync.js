import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js';
import { getFirestore, doc, onSnapshot, setDoc } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyCTecFeU6vv42PTfg33E0U27kjZ91INQMo',
  authDomain: 'casa-en-marcha.firebaseapp.com',
  projectId: 'casa-en-marcha',
  storageBucket: 'casa-en-marcha.firebasestorage.app',
  messagingSenderId: '447127382378',
  appId: '1:447127382378:web:516112b08fd16d9c749d13',
};
const storageFields = {
  'casa-marcha-habits-v1': 'habits',
  'casa-marcha-household-members-v1': 'householdMembers',
  'casa-marcha-habit-definitions-v1': 'habitDefinitions',
  'casa-marcha-projects-v1': 'projects',
  'casa-marcha-project-details-v1': 'projectDetails',
  'casa-marcha-notes-v1': 'notes',
  'casa-marcha-plans-v1': 'plans',
  'casa-marcha-reviews-v1': 'reviews',
};
const META_KEY = 'casa-marcha-sync-meta-v1';
const BACKUP_KEY = 'casa-marcha-sync-recovery-v1';
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });
auth.languageCode = 'es';
const stateRef = doc(db, 'households', 'casa-en-marcha', 'state', 'main');
let currentUser = null;
let stopListening = null;
let flushTimer = null;
let flushing = false;
let retryDelay = 1000;
let pendingValues = {};
let pendingStamps = {};
let cloudStamps = {};

function localData() {
  return Object.fromEntries(Object.entries(storageFields).map(([key, field]) => {
    try { return [field, JSON.parse(localStorage.getItem(key) || 'null')]; }
    catch { return [field, null]; }
  }).filter(([, value]) => value !== null));
}
function localMeta() {
  try { return JSON.parse(localStorage.getItem(META_KEY) || '{}') || {}; }
  catch { return {}; }
}
function saveLocalMeta(meta) { localStorage.setItem(META_KEY, JSON.stringify(meta)); }
function nextStamp(...values) { return Math.max(Date.now(), ...values.map(value => (Number(value) || 0) + 1)); }
function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stable(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}
function mergeValues(primary, secondary) {
  if (primary === undefined) return secondary;
  if (secondary === undefined) return primary;
  if (Array.isArray(primary) && Array.isArray(secondary)) {
    const bothHaveIds = [...primary, ...secondary].every(item => item && typeof item === 'object' && !Array.isArray(item) && item.id !== undefined);
    if (bothHaveIds) {
      const map = new Map();
      for (const item of [...secondary, ...primary]) {
        const earlier = map.get(String(item.id));
        map.set(String(item.id), earlier ? mergeValues(item, earlier) : item);
      }
      return [...map.values()];
    }
    const bothAreObjects = [...primary, ...secondary].length > 0 && [...primary, ...secondary].every(item => item && typeof item === 'object' && !Array.isArray(item));
    if (bothAreObjects) return Array.from({length:Math.max(primary.length, secondary.length)}, (_, index) => mergeValues(primary[index], secondary[index]));
    const unique = new Map();
    for (const value of [...secondary, ...primary]) unique.set(stable(value), value);
    return [...unique.values()];
  }
  if (primary && secondary && typeof primary === 'object' && typeof secondary === 'object' && !Array.isArray(primary) && !Array.isArray(secondary)) {
    const merged = {...secondary};
    for (const [key, value] of Object.entries(primary)) merged[key] = Object.prototype.hasOwnProperty.call(secondary, key) ? mergeValues(value, secondary[key]) : value;
    return merged;
  }
  return primary;
}
function preserveRecovery(local, cloud) {
  const differing = {};
  for (const field of Object.values(storageFields)) {
    if (Object.prototype.hasOwnProperty.call(local, field) && Object.prototype.hasOwnProperty.call(cloud, field) && stable(local[field]) !== stable(cloud[field])) {
      differing[field] = {local:local[field], cloud:cloud[field]};
    }
  }
  if (!Object.keys(differing).length) return;
  try {
    const history = JSON.parse(localStorage.getItem(BACKUP_KEY) || '[]');
    history.push({savedAt:new Date().toISOString(),fields:differing});
    localStorage.setItem(BACKUP_KEY, JSON.stringify(history.slice(-4)));
  } catch (error) { console.warn('Could not save a local sync recovery copy', error); }
}
function setStatus(label, mode = '') {
  const button = document.querySelector('#sync-button');
  const text = document.querySelector('#sync-button-label');
  if (!button || !text) return;
  text.textContent = label;
  button.classList.remove('connected', 'error');
  if (mode) button.classList.add(mode);
}
function setSaveLabel(label) {
  const element = document.querySelector('.local-save-label');
  if (element) element.textContent = label;
}
function queueCloudWrite(values, stamps) {
  pendingValues = {...pendingValues, ...values};
  pendingStamps = {...pendingStamps, ...stamps};
  if (!currentUser) return;
  setSaveLabel('Guardando cambios…');
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flushCloudWrites, 350);
}
async function flushCloudWrites() {
  if (!currentUser || flushing || (!Object.keys(pendingValues).length && !Object.keys(pendingStamps).length)) return;
  flushing = true;
  clearTimeout(flushTimer);
  const values = pendingValues, stamps = pendingStamps;
  pendingValues = {}; pendingStamps = {};
  try {
    await setDoc(stateRef, {...values, __syncMeta:{...cloudStamps,...stamps}}, {merge:true});
    cloudStamps = {...cloudStamps,...stamps};
    retryDelay = 1000;
    setStatus(`Compartido · ${currentUser.displayName?.split(' ')[0] || 'Conectado'}`, 'connected');
    setSaveLabel('Sincronizado con el espacio familiar');
  } catch (error) {
    console.error('Firebase sync write error', error);
    pendingValues = {...values,...pendingValues}; pendingStamps = {...stamps,...pendingStamps};
    setStatus('Sin conexión', 'error');
    setSaveLabel('Cambios guardados aquí; falta sincronizar');
    retryDelay = Math.min(retryDelay * 2, 30000);
  } finally {
    flushing = false;
    if (Object.keys(pendingValues).length || Object.keys(pendingStamps).length) flushTimer = setTimeout(flushCloudWrites, retryDelay);
  }
}
function applyResolvedState(values) {
  let changed = false;
  for (const [key, field] of Object.entries(storageFields)) {
    if (!Object.prototype.hasOwnProperty.call(values, field)) continue;
    const serialized = JSON.stringify(values[field]);
    let current; try { current = JSON.parse(localStorage.getItem(key) || 'null'); } catch { current = null; }
    if (stable(current) !== stable(values[field])) { localStorage.setItem(key, serialized); changed = true; }
  }
  if (changed) window.dispatchEvent(new Event('firebase-sync-data'));
}
function resolveSnapshot(cloud) {
  const local = localData(), localTimes = localMeta(), incomingTimes = cloud.__syncMeta || {};
  const resolved = {}, toCloud = {}, newTimes = {...incomingTimes};
  let shouldRefresh = false;
  const hasUnversionedConflict = Object.values(storageFields).some(field => Object.prototype.hasOwnProperty.call(local, field) && Object.prototype.hasOwnProperty.call(cloud, field) && stable(local[field]) !== stable(cloud[field]) && (!Number(localTimes[field]) || !Number(incomingTimes[field]) || Number(localTimes[field]) === Number(incomingTimes[field])));
  if (hasUnversionedConflict) preserveRecovery(local, cloud);
  for (const field of Object.values(storageFields)) {
    const hasLocal = Object.prototype.hasOwnProperty.call(local, field);
    const hasCloud = Object.prototype.hasOwnProperty.call(cloud, field);
    let localTime = Number(localTimes[field]) || 0;
    let cloudTime = Number(incomingTimes[field]) || 0;
    if (!hasLocal && hasCloud) {
      resolved[field] = cloud[field];
      localTimes[field] = cloudTime || nextStamp();
      if (!cloudTime) newTimes[field] = localTimes[field];
      continue;
    }
    if (hasLocal && !hasCloud) {
      resolved[field] = local[field];
      localTime = localTime || nextStamp();
      localTimes[field] = localTime;
      toCloud[field] = local[field]; newTimes[field] = localTime;
      continue;
    }
    if (!hasLocal || !hasCloud) continue;

    let chosen, stamp;
    if (localTime > cloudTime) {
      chosen = mergeValues(local[field],cloud[field]); stamp = localTime;
      if (stable(chosen) !== stable(cloud[field])) toCloud[field] = chosen;
    } else if (cloudTime > localTime && localTime > 0) {
      chosen = mergeValues(cloud[field],local[field]); stamp = cloudTime;
      if (stable(chosen) !== stable(cloud[field])) { stamp = nextStamp(cloudTime,localTime); toCloud[field] = chosen; newTimes[field] = stamp; }
    } else if (!localTime && !cloudTime) {
      chosen = mergeValues(cloud[field], local[field]); stamp = nextStamp();
      if (stable(chosen) !== stable(cloud[field])) toCloud[field] = chosen;
      newTimes[field] = stamp;
    } else if (!localTime && cloudTime) {
      chosen = mergeValues(cloud[field], local[field]); stamp = nextStamp(cloudTime);
      if (stable(chosen) !== stable(cloud[field])) toCloud[field] = chosen;
      newTimes[field] = stamp;
    } else if (localTime && !cloudTime) {
      chosen = mergeValues(local[field], cloud[field]); stamp = nextStamp(localTime);
      if (stable(chosen) !== stable(local[field])) toCloud[field] = chosen;
      newTimes[field] = stamp;
    } else if (stable(local[field]) === stable(cloud[field])) {
      chosen = local[field]; stamp = localTime;
    } else {
      chosen = mergeValues(local[field], cloud[field]); stamp = nextStamp(localTime, cloudTime);
      toCloud[field] = chosen; newTimes[field] = stamp;
    }
    resolved[field] = chosen;
    localTimes[field] = stamp;
    if (stable(chosen) !== stable(local[field])) shouldRefresh = true;
    if (newTimes[field] === undefined && stamp) newTimes[field] = stamp;
  }
  saveLocalMeta(localTimes);
  cloudStamps = {...incomingTimes,...newTimes};
  if (Object.keys(toCloud).length || Object.keys(newTimes).some(field => incomingTimes[field] !== newTimes[field])) queueCloudWrite(toCloud,newTimes);
  applyResolvedState(resolved);
  return shouldRefresh;
}
async function connectUser(user) {
  currentUser = user;
  setStatus(`Compartido · ${user.displayName?.split(' ')[0] || 'Conectado'}`, 'connected');
  setSaveLabel('Revisando cambios guardados…');
  stopListening?.();
  clearTimeout(flushTimer); pendingValues = {}; pendingStamps = {}; cloudStamps = {};
  stopListening = onSnapshot(stateRef, async snapshot => {
    if (!snapshot.exists()) {
      const data = localData(), meta = localMeta(), stamps = {};
      for (const field of Object.values(storageFields)) if (Object.prototype.hasOwnProperty.call(data, field)) {
        stamps[field] = Number(meta[field]) || nextStamp(); meta[field] = stamps[field];
      }
      saveLocalMeta(meta); cloudStamps = stamps;
      try { await setDoc(stateRef, {...data,__syncMeta:stamps}); setSaveLabel('Sincronizado con el espacio familiar'); }
      catch (error) { console.error('Firebase initial sync error', error); setStatus('Sin conexión', 'error'); setSaveLabel('Cambios guardados aquí; falta sincronizar'); }
      return;
    }
    resolveSnapshot(snapshot.data());
    if ((Object.keys(pendingValues).length || Object.keys(pendingStamps).length) && !flushTimer) flushTimer = setTimeout(flushCloudWrites, 350);
    setStatus(`Compartido · ${user.displayName?.split(' ')[0] || 'Conectado'}`, 'connected');
    if (!flushing && !Object.keys(pendingValues).length) setSaveLabel('Sincronizado con el espacio familiar');
  }, error => {
    console.error('Firebase sync error', error);
    if (error.code === 'permission-denied') {
      setStatus('Cuenta sin acceso', 'error');
      setSaveLabel('Cambios guardados aquí; revisa el acceso');
      window.showToast?.('Esta cuenta Google no tiene acceso a Hogar Mora Ospina.');
      signOut(auth);
      return;
    }
    setStatus('Sin conexión', 'error');
    setSaveLabel('Cambios guardados aquí; falta sincronizar');
    window.showToast?.('Se guardó en este navegador, pero no pudimos sincronizar.');
  });
}

window.firebaseSync = {
  async toggle() {
    try {
      if (currentUser) {
        stopListening?.(); stopListening = null;
        await signOut(auth);
        return;
      }
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error('Firebase sign-in error', error);
      window.showToast?.('No se pudo iniciar sesión con Google. Inténtalo otra vez.');
    }
  },
  write(storageKey, data) {
    const field = storageFields[storageKey];
    if (!field) return;
    const meta = localMeta(), stamp = nextStamp(meta[field]);
    meta[field] = stamp; saveLocalMeta(meta);
    queueCloudWrite({[field]:JSON.parse(JSON.stringify(data))},{[field]:stamp});
  },
};

onAuthStateChanged(auth, async user => {
  if (!user) {
    currentUser = null;
    stopListening?.(); stopListening = null;
    clearTimeout(flushTimer);
    setStatus('Activar sincronización');
    setSaveLabel('Guardado en este navegador por ahora');
    return;
  }
  await connectUser(user);
});
