import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js';
import { getFirestore, doc, collection, query, where, onSnapshot, getDoc, setDoc, updateDoc, runTransaction, writeBatch, serverTimestamp, deleteField } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js';
import { STORAGE_FIELDS, FIELD_KEYS, flattenField, diffField, resolveOp, materialize, same, clone } from './sync-core.js?v=20261216-v3';

// Sincronización compartida v2: un documento de Firestore por registro, cola persistente de cambios,
// conflictos guardados para revisión y migración segura desde el documento único anterior (state/main).

// ───────────────────────── Configuración ─────────────────────────
const SYNC_VERSION = 'v2 · 2026-12-16';
const firebaseConfig = {
  apiKey: 'AIzaSyCTecFeU6vv42PTfg33E0U27kjZ91INQMo',
  authDomain: 'casa-en-marcha.firebaseapp.com',
  projectId: 'casa-en-marcha',
  storageBucket: 'casa-en-marcha.firebasestorage.app',
  messagingSenderId: '447127382378',
  appId: '1:447127382378:web:516112b08fd16d9c749d13',
};
const HOUSEHOLD = ['households', 'casa-en-marcha'];
const KEYS = {
  server: 'casa-marcha-sync-v2-records',        // última copia conocida de la nube, por registro
  outbox: 'casa-marcha-sync-v2-outbox',         // cola de cambios pendientes (persistente)
  legacy: 'casa-marcha-legacy-backup-v2',       // copia de este navegador antes de la v2 (nunca se sobrescribe)
  reconciled: 'casa-marcha-sync-v2-reconciled', // id de esa copia una vez subida a la nube
};

const app = initializeApp(window.__casaFirebaseConfig || firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
window.__casaFirebaseReady?.({ app, auth, db });
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });
auth.languageCode = 'es';
const ref = (...path) => doc(db, ...HOUSEHOLD, ...path);
const col = name => collection(db, ...HOUSEHOLD, name);
const stateRef = ref('state', 'main');
const metaRef = ref('meta', 'sync');

// ───────────────────────── Estado local ─────────────────────────
const readJSON = (key, fallback) => { try { const value = JSON.parse(localStorage.getItem(key)); return value ?? fallback; } catch { return fallback; } };
const writeJSON = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const loadServer = () => new Map(Object.entries(readJSON(KEYS.server, {})));
const saveServer = () => writeJSON(KEYS.server, Object.fromEntries(server));
const readOutbox = () => readJSON(KEYS.outbox, []);
const saveOutbox = list => writeJSON(KEYS.outbox, list);

// Copia de seguridad local, una sola vez, antes de que la v2 toque nada.
if (!localStorage.getItem(KEYS.legacy)) {
  const data = {};
  for (const [key, field] of Object.entries(STORAGE_FIELDS)) { const value = readJSON(key, null); if (value !== null) data[field] = value; }
  writeJSON(KEYS.legacy, { savedAt: new Date().toISOString(), data, v1meta: localStorage.getItem('casa-marcha-sync-meta-v1'), v1recovery: localStorage.getItem('casa-marcha-sync-recovery-v1') });
}

let server = loadServer();
// Lo que la app tiene ahora mismo: base para calcular qué cambió la persona en cada guardado.
const appView = Object.fromEntries(Object.entries(STORAGE_FIELDS).map(([key, field]) => [field, readJSON(key, null)]));
let serverReady = Boolean(localStorage.getItem(KEYS.reconciled));
let user = null, stopRecords = null, stopConflicts = null, connection = 0;
let gotServerSnapshot = false, migrated = false, lastSyncAt = null;
const status = { phase: 'signed-out', error: '' };
let conflicts = [];
let flushTimer = null, flushing = false, retryDelay = 2000;
let deliveryPending = false;

// ───────────────────────── Escritura desde la app ─────────────────────────
function write(storageKey, data) {
  const field = STORAGE_FIELDS[storageKey];
  if (!field) return;
  const after = clone(data);
  const ops = diffField(field, appView[field], after);
  appView[field] = after;
  if (!ops.length) return;
  saveOutbox([...readOutbox(), ...ops]);
  render();
  scheduleFlush(150);
}

// ───────────────────────── Entrega de datos a la app ─────────────────────────
// No se aplican cambios remotos mientras la persona está escribiendo: se espera a que salga del campo.
const typedFields = 'textarea,input:not([type]),input[type=text],input[type=search],input[type=email],input[type=url],input[type=number],input[type=date]';
const committedValue = new WeakMap();
document.addEventListener('focusin', event => { if (event.target?.matches?.(typedFields)) committedValue.set(event.target, event.target.value); }, true);
document.addEventListener('change', event => { if (event.target?.matches?.(typedFields)) committedValue.set(event.target, event.target.value); }, true);
// Hay una edición sin guardar si el campo enfocado tiene un texto distinto al último confirmado.
function isEditing() {
  const element = document.activeElement;
  return Boolean(element?.matches?.(typedFields) && committedValue.has(element) && element.value !== committedValue.get(element));
}
document.addEventListener('focusout', () => setTimeout(() => { if (deliveryPending) deliver(); }, 0), true);
setInterval(() => { if (deliveryPending && !isEditing()) deliver(); }, 1000);

function deliver() {
  if (!serverReady) return;
  if (isEditing()) { deliveryPending = true; render(); return; }
  deliveryPending = false;
  const view = materialize(server, readOutbox());
  let changed = false;
  for (const [field, value] of Object.entries(view)) {
    if (same(value, appView[field])) continue;
    localStorage.setItem(FIELD_KEYS[field], JSON.stringify(value));
    appView[field] = value;
    changed = true;
  }
  if (changed) window.dispatchEvent(new Event('firebase-sync-data'));
  render();
}

// Cambios hechos en otra pestaña del mismo navegador.
window.addEventListener('storage', event => {
  if (event.key === KEYS.server) server = loadServer();
  if (event.key === KEYS.reconciled && event.newValue) serverReady = true;
  if (STORAGE_FIELDS[event.key]) { appView[STORAGE_FIELDS[event.key]] = readJSON(event.key, null); window.dispatchEvent(new Event('firebase-sync-data')); }
  if (event.key === KEYS.outbox) scheduleFlush(800);
  render();
});

// ───────────────────────── Cola de pendientes ─────────────────────────
function scheduleFlush(delay = retryDelay) { clearTimeout(flushTimer); flushTimer = setTimeout(flush, delay); }
window.addEventListener('online', () => { retryDelay = 2000; status.error = ''; scheduleFlush(200); });

function recordFromSnap(snap) {
  if (!snap.exists()) return null;
  const d = snap.data();
  return { type: d.type, k: d.k, order: d.order ?? 0, data: d.data ?? {}, deleted: Boolean(d._deleted), updatedAt: d._updatedAt?.toMillis?.() ?? null, updatedBy: d._updatedBy ?? '' };
}
function recordToFirestore(record, extra = {}) {
  return { type: record.type, k: record.k, order: record.order ?? 0, data: clone(record.data) ?? {}, _deleted: Boolean(record.deleted), _updatedAt: serverTimestamp(), _updatedBy: user.email, ...extra };
}
function conflictDoc(op, conflict, source) {
  return { ...clone({ docId: op.docId, type: op.type, k: op.k, order: op.order ?? null, source, ...conflict, by: user.email, resolved: false, opId: op.id }), at: serverTimestamp() };
}

async function withLock(fn) {
  if (navigator.locks?.request) return navigator.locks.request('casa-marcha-sync-flush', { ifAvailable: true }, lock => (lock ? fn() : null));
  return fn();
}
async function flush() {
  if (!user || !migrated || !serverReady || flushing) return;
  flushing = true;
  const mine = connection;
  try {
    await withLock(async () => {
      while (user && mine === connection) {
        const outbox = readOutbox();
        if (!outbox.length) break;
        const op = outbox[0];
        render();
        try {
          const written = await runTransaction(db, async tx => {
            const docRef = ref('records', op.docId);
            const remote = recordFromSnap(await tx.get(docRef));
            const { write: next, conflict } = resolveOp(remote, op);
            if (next) tx.set(docRef, recordToFirestore(next));
            if (conflict) tx.set(doc(col('conflicts')), conflictDoc(op, conflict, 'sincronizacion'));
            return next;
          });
          saveOutbox(readOutbox().filter(item => item.id !== op.id));
          if (written) { server.set(op.docId, { ...written, updatedAt: Date.now(), updatedBy: user.email }); saveServer(); }
          retryDelay = 2000;
          status.error = '';
        } catch (error) {
          console.error('Error al guardar un cambio en Firestore', error, op);
          const list = readOutbox();
          const item = list.find(entry => entry.id === op.id);
          if (item) { item.attempts = (item.attempts || 0) + 1; item.lastError = `${error.code || 'error'}: ${error.message || error}`; saveOutbox(list); }
          status.error = describeError(error);
          retryDelay = Math.min(retryDelay * 2, 60000);
          scheduleFlush(retryDelay);
          break;
        }
      }
    });
  } finally {
    flushing = false;
    deliver();
    if (readOutbox().length && !status.error) scheduleFlush(1000);
  }
}

function describeError(error) {
  const code = error?.code || '';
  if (code === 'permission-denied') return 'Firestore rechazó el acceso con esta cuenta (permission-denied). Revisa las reglas o la cuenta.';
  if (code === 'unavailable' || (typeof navigator !== 'undefined' && navigator.onLine === false)) return 'Sin conexión. Los cambios quedan en cola en este navegador y se reintentan solos.';
  if (code === 'unauthenticated') return 'La sesión expiró. Vuelve a iniciar sesión.';
  return `${code || 'Error'}: ${error?.message || error}`;
}

// ───────────────────────── Migración segura desde state/main ─────────────────────────
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function commitInBatches(entries) {
  for (let index = 0; index < entries.length; index += 400) {
    const batch = writeBatch(db);
    for (const [docRef, data] of entries.slice(index, index + 400)) batch.set(docRef, data);
    await batch.commit();
  }
}
async function ensureMigrated(mine) {
  while (mine === connection) {
    const meta = (await getDoc(metaRef)).data() || {};
    if (Number(meta.version) >= 2) return;
    const decision = await runTransaction(db, async tx => {
      const current = (await tx.get(metaRef)).data() || {};
      if (Number(current.version) >= 2) return 'done';
      if (current.lock && current.lock.uid !== user.uid && Date.now() - Number(current.lock.atMs || 0) < 120000) return 'wait';
      tx.set(metaRef, { lock: { uid: user.uid, email: user.email, atMs: Date.now() } }, { merge: true });
      return 'go';
    });
    if (decision === 'done') return;
    render('migrating');
    if (decision === 'wait') { await sleep(5000); continue; }
    const legacySnap = await getDoc(stateRef);
    const source = legacySnap.exists() ? legacySnap.data() : (readJSON(KEYS.legacy, {}).data || {});
    const backupId = `${new Date().toISOString().replace(/[:.]/g, '-')}-state-main`;
    // 1) Copia completa e intacta del documento anterior. state/main no se modifica ni se borra.
    await setDoc(ref('backups', backupId), { source: legacySnap.exists() ? 'households/casa-en-marcha/state/main' : `navegador de ${user.email}`, data: JSON.stringify(source), by: user.email, at: serverTimestamp() });
    // 2) Un documento por registro.
    const entries = [];
    for (const field of Object.values(STORAGE_FIELDS)) for (const [docId, record] of flattenField(field, source[field])) entries.push([ref('records', docId), recordToFirestore({ ...record, deleted: false }, { _migratedFrom: backupId })]);
    await commitInBatches(entries);
    // 3) Solo al final se marca como migrado. Si algo falla antes, se repite sin perder nada.
    await setDoc(metaRef, { version: 2, migratedAt: serverTimestamp(), migratedBy: user.email, backupId, records: entries.length, lock: deleteField() }, { merge: true });
    return;
  }
}

// ───────────────────────── Copia y revisión de lo que tenía este navegador ─────────────────────────
function isBuiltInDefault(record) {
  const defaults = window.casaDefaults || {};
  const title = record.data?.title;
  if (record.type === 'member') return (defaults.members || []).some(item => item.id === record.k[0]);
  if (record.type === 'project') return (defaults.projects || []).some(item => item.id === record.k[0] && item.title === title);
  if (record.type === 'habitDef') return (defaults.habits || []).some(item => item.id === record.k[1] && item.title === title);
  return false;
}
async function reconcileLegacy() {
  const legacy = readJSON(KEYS.legacy, { data: {} });
  const backupId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${user.uid.slice(0, 8)}-${Math.random().toString(36).slice(2, 6)}`;
  const payload = { by: user.email, at: serverTimestamp(), savedLocallyAt: legacy.savedAt || null, userAgent: navigator.userAgent.slice(0, 200), data: JSON.stringify(legacy.data || {}), v1meta: legacy.v1meta || null, v1recovery: legacy.v1recovery || null };
  try { await setDoc(ref('localBackups', backupId), payload); }
  catch (error) { if (error.code !== 'invalid-argument') throw error; payload.v1recovery = 'demasiado grande: sigue guardado en este navegador'; await setDoc(ref('localBackups', backupId), payload); }
  const found = [];
  for (const [field, value] of Object.entries(legacy.data || {})) {
    for (const [docId, record] of flattenField(field, value)) {
      if (record.type === 'habitCheck' || isBuiltInDefault(record)) continue;
      const remote = server.get(docId);
      if (!remote || remote.deleted) found.push({ docId, type: record.type, k: record.k, order: record.order, reason: remote ? 'eliminado-en-la-nube' : 'solo-en-este-navegador', local: record.data, remote: remote?.data ?? null });
      else if (!same(remote.data, record.data)) found.push({ docId, type: record.type, k: record.k, order: record.order, reason: 'diferente-en-este-navegador', local: record.data, remote: remote.data });
    }
  }
  await commitInBatches(found.map(item => [doc(col('conflicts')), { ...clone(item), source: 'copia-del-navegador', backupId, by: user.email, resolved: false, at: serverTimestamp() }]));
  localStorage.setItem(KEYS.reconciled, backupId);
}

// ───────────────────────── Conexión ─────────────────────────
async function connect(nextUser) {
  const mine = ++connection;
  user = nextUser; migrated = false; gotServerSnapshot = false; status.error = '';
  render('loading');
  try { await ensureMigrated(mine); }
  catch (error) {
    console.error('Error al preparar la migración', error);
    status.error = `No se pudieron preparar los datos compartidos: ${describeError(error)}`; render('error');
    setTimeout(() => { if (mine === connection) connect(nextUser); }, 15000);
    return;
  }
  if (mine !== connection) return;
  migrated = true;
  render('loading');
  stopRecords = onSnapshot(col('records'), { includeMetadataChanges: true }, async snap => {
    if (mine !== connection) return;
    if (snap.metadata.fromCache) { render(); return; }
    const fresh = new Map();
    snap.docs.forEach(item => fresh.set(item.id, recordFromSnap(item)));
    server = fresh; saveServer();
    gotServerSnapshot = true; lastSyncAt = new Date();
    if (!localStorage.getItem(KEYS.reconciled)) {
      try { render('backup'); await reconcileLegacy(); }
      catch (error) { console.error('No se pudo subir la copia de este navegador', error); status.error = `No se pudo guardar la copia de este navegador: ${describeError(error)}`; render('error'); return; }
    }
    serverReady = true;
    status.phase = 'live';
    deliver();
    scheduleFlush(100);
  }, error => { console.error('Error al escuchar Firestore', error); status.error = describeError(error); render('error'); });
  stopConflicts = onSnapshot(query(col('conflicts'), where('resolved', '==', false)), snap => { conflicts = snap.docs.map(item => ({ id: item.id, ...item.data() })); render(); renderConflicts(); }, error => console.warn('No se pudieron leer los conflictos', error));
}
function disconnect() {
  connection += 1;
  stopRecords?.(); stopConflicts?.();
  stopRecords = stopConflicts = null;
  user = null; migrated = false; gotServerSnapshot = false; conflicts = [];
  clearTimeout(flushTimer);
  render('signed-out');
}

// ───────────────────────── Interfaz de estado ─────────────────────────
function ensurePanel() {
  let panel = document.querySelector('#sync-panel');
  if (panel) return panel;
  // Barra compacta en la parte superior: cuenta, estado y sesión. No tapa el menú inferior del celular.
  panel = document.createElement('div');
  panel.id = 'sync-panel';
  panel.className = 'sync-bar';
  panel.innerHTML = '<span class="sync-bar-dot" aria-hidden="true"></span><span class="sync-bar-copy"><strong id="sync-panel-title"></strong><small id="sync-panel-detail"></small></span><button type="button" id="sync-panel-conflicts" hidden></button><button type="button" id="sync-panel-auth"></button>';
  const topbar = document.querySelector('.topbar');
  if (topbar) topbar.appendChild(panel); else document.body.prepend(panel);
  const errorBox = document.createElement('p');
  errorBox.id = 'sync-panel-error'; errorBox.className = 'sync-bar-error'; errorBox.hidden = true; errorBox.setAttribute('role', 'alert');
  if (topbar) topbar.insertAdjacentElement('afterend', errorBox); else panel.after(errorBox);
  panel.querySelector('#sync-panel-auth').addEventListener('click', () => window.firebaseSync.toggle());
  panel.querySelector('#sync-panel-conflicts').addEventListener('click', openConflicts);
  return panel;
}
function render(phase) {
  if (phase) status.phase = phase;
  const pending = readOutbox().length;
  let title, detail, mode;
  if (!user) { title = 'Sin iniciar sesión'; detail = pending ? `${pending} cambio(s) guardados solo en este navegador` : 'Inicia sesión para compartir los datos'; mode = status.error ? 'error' : 'idle'; }
  else if (status.phase === 'migrating') { title = user.email; detail = 'Preparando los datos compartidos (copia de seguridad y migración)…'; mode = 'busy'; }
  else if (status.phase === 'backup') { title = user.email; detail = 'Guardando una copia de lo que tenía este navegador…'; mode = 'busy'; }
  else if (!gotServerSnapshot) { title = user.email; detail = status.error ? 'No se han podido recibir los datos de la nube' : 'Cargando datos de la nube…'; mode = status.error ? 'error' : 'busy'; }
  else if (status.error) { title = user.email; detail = pending ? `${pending} cambio(s) pendientes · se reintentará` : 'Error de sincronización'; mode = 'error'; }
  else if (pending) { title = user.email; detail = `Guardando ${pending} cambio(s)…`; mode = 'busy'; }
  else { title = user.email; detail = `Sincronizado${lastSyncAt ? ` · datos recibidos ${lastSyncAt.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}` : ''}`; mode = 'ok'; }
  if (user && deliveryPending) detail += ' · hay cambios esperando a que termines de escribir';
  const panel = ensurePanel();
  panel.dataset.mode = mode;
  panel.querySelector('#sync-panel-title').textContent = title;
  panel.querySelector('#sync-panel-detail').textContent = shortDetail(mode, pending);
  panel.title = `${title} · ${detail}`;
  const errorBox = document.querySelector('#sync-panel-error');
  errorBox.hidden = !status.error; errorBox.textContent = status.error;
  panel.querySelector('#sync-panel-auth').textContent = user ? 'Cerrar sesión' : 'Iniciar sesión';
  const conflictButton = panel.querySelector('#sync-panel-conflicts');
  conflictButton.hidden = !conflicts.length; conflictButton.textContent = `${conflicts.length} conflicto(s)`;
  const button = document.querySelector('#sync-button'), label = document.querySelector('#sync-button-label');
  if (button && label) { label.textContent = user ? `${detail.split(' · ')[0]} · ${user.email}` : 'Activar sincronización'; button.classList.toggle('connected', mode === 'ok'); button.classList.toggle('error', mode === 'error'); }
  document.querySelectorAll('.local-save-label').forEach(element => { element.textContent = user ? detail : (pending ? 'Guardado en este navegador; falta sincronizar' : 'Guardado en este navegador por ahora'); });
}

function shortDetail(mode, pending) {
  if (!user) return pending ? `${pending} sin subir` : 'Sin sincronizar';
  if (mode === 'error') return pending ? `Error · ${pending} pendiente(s)` : 'Error';
  if (mode === 'busy') return status.phase === 'migrating' || status.phase === 'backup' ? 'Preparando…' : !gotServerSnapshot ? 'Cargando…' : `Guardando ${pending}…`;
  return deliveryPending ? 'Sincronizado · cambios en espera' : 'Sincronizado';
}
function exportLocal() {
  const dump = {};
  for (let index = 0; index < localStorage.length; index += 1) { const key = localStorage.key(index); if (key.startsWith('casa-marcha')) dump[key] = localStorage.getItem(key); }
  const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), account: user?.email || null, version: SYNC_VERSION, localStorage: dump }, null, 2)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `hogar-mora-ospina-copia-local-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

// ───────────────────────── Revisión de conflictos ─────────────────────────
const TYPE_LABELS = { member: 'Miembro', habitDef: 'No negociable', habitCheck: 'Casilla de hábito', project: 'Proyecto', task: 'Tarea', subtask: 'Subtarea', event: 'Evento', log: 'Bitácora', projectExtra: 'Detalle de proyecto', note: 'Nota', plan: 'Plan del día', planTask: 'Pendiente del día', review: 'Revisión semanal' };
const REASONS = {
  'edicion-simultanea': 'Las dos cuentas cambiaron lo mismo casi al mismo tiempo. Quedó la versión más reciente; aquí puedes recuperar la otra.',
  'eliminado-tras-cambio-remoto': 'Se eliminó un registro que la otra cuenta acababa de cambiar. Puedes restaurarlo.',
  'editado-despues-de-eliminar': 'Se editó un registro que ya había sido eliminado. No se restauró automáticamente.',
  'editado-sin-registro-en-la-nube': 'Se editó un registro que no existe en los datos compartidos.',
  'creado-sobre-eliminado': 'Se intentó crear de nuevo un registro eliminado.',
  'solo-en-este-navegador': 'Estaba guardado en un navegador pero no en los datos compartidos (puede ser algo borrado a propósito o algo que nunca se subió).',
  'eliminado-en-la-nube': 'Estaba en un navegador pero fue eliminado de los datos compartidos.',
  'diferente-en-este-navegador': 'Un navegador tenía una versión distinta a la compartida.',
};
const describe = data => data?.title || data?.name || data?.text || (typeof data?.v === 'string' ? data.v.slice(0, 80) : '') || '';
const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
function ensureDialog() {
  let dialog = document.querySelector('#sync-conflicts');
  if (dialog) return dialog;
  dialog = document.createElement('dialog');
  dialog.id = 'sync-conflicts';
  dialog.className = 'sync-conflicts';
  dialog.innerHTML = '<div class="sync-conflicts-head"><h2>Conflictos para revisar</h2><button type="button" data-close-conflicts>Cerrar</button></div><p>Nada se ha borrado: cada versión queda guardada. Elige cuál usar o márcalo como revisado.</p><div id="sync-conflicts-list"></div>';
  document.body.appendChild(dialog);
  dialog.querySelector('[data-close-conflicts]').addEventListener('click', () => dialog.close());
  return dialog;
}
function openConflicts() { ensureDialog().showModal(); renderConflicts(); }
function renderConflicts() {
  const dialog = document.querySelector('#sync-conflicts');
  if (!dialog) return;
  const list = dialog.querySelector('#sync-conflicts-list');
  list.innerHTML = conflicts.length ? conflicts.map(item => `<article class="sync-conflict"><p class="eyebrow">${escape(TYPE_LABELS[item.type] || item.type)} · ${escape(item.by || '')}</p><h3>${escape(describe(item.local) || describe(item.remote) || (item.k || []).join(' · '))}</h3><p>${escape(REASONS[item.reason] || item.reason)}</p><details><summary>Ver las dos versiones</summary><div class="sync-conflict-versions"><div><b>${item.source === 'copia-del-navegador' ? 'Versión del navegador' : 'Versión del otro cambio'}</b><pre>${escape(JSON.stringify(item.local ?? item.changes ?? null, null, 2))}</pre></div><div><b>Versión compartida</b><pre>${escape(JSON.stringify(item.remote ?? null, null, 2))}</pre></div></div></details><div class="sync-conflict-actions">${item.local ? `<button type="button" data-use="local" data-conflict="${item.id}">Usar ${item.source === 'copia-del-navegador' ? 'la del navegador' : 'esta versión'}</button>` : ''}${item.remote ? `<button type="button" data-use="remote" data-conflict="${item.id}">Usar la versión compartida</button>` : ''}<button type="button" data-use="none" data-conflict="${item.id}">Dejar como está (revisado)</button></div></article>`).join('') : '<p>No hay conflictos pendientes.</p>';
  list.querySelectorAll('[data-conflict]').forEach(button => button.addEventListener('click', () => resolveConflict(button.dataset.conflict, button.dataset.use)));
}
async function resolveConflict(id, use) {
  const item = conflicts.find(entry => entry.id === id);
  if (!item || !user) return;
  const data = use === 'local' ? item.local : use === 'remote' ? item.remote : null;
  if (data) {
    const restore = { id: `${Date.now().toString(36)}-restore-${Math.random().toString(36).slice(2, 7)}`, kind: 'restore', docId: item.docId, type: item.type, k: item.k, order: item.order ?? server.get(item.docId)?.order ?? 0, data: clone(data), createdAt: Date.now() };
    saveOutbox([...readOutbox(), restore]);
    deliver(); scheduleFlush(100);
  }
  try { await updateDoc(doc(col('conflicts'), id), { resolved: true, resolvedBy: user.email, resolvedWith: use, resolvedAt: serverTimestamp() }); }
  catch (error) { window.showToast?.(`No se pudo marcar el conflicto: ${describeError(error)}`); }
}

// ───────────────────────── API pública ─────────────────────────
window.firebaseSync = {
  async toggle() {
    try {
      if (user) { await signOut(auth); return; }
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error('Firebase sign-in error', error);
      const message = error.code === 'auth/unauthorized-domain' ? 'Este dominio no está autorizado en Firebase Authentication.' : error.code === 'auth/popup-blocked' ? 'El navegador bloqueó la ventana de Google. Permite ventanas emergentes.' : error.code === 'auth/popup-closed-by-user' ? 'Se cerró la ventana de Google antes de terminar.' : `No se pudo iniciar sesión (${error.code || error.message}).`;
      status.error = message; render();
      window.showToast?.(message);
    }
  },
  write,
  status: () => ({ version: SYNC_VERSION, account: user?.email || null, phase: status.phase, error: status.error, pending: readOutbox().length, outbox: readOutbox(), serverRecords: server.size, gotServerSnapshot, lastSyncAt, conflicts: conflicts.length, serverReady, editing: isEditing(), deliveryPending }),
  flush: () => flush(),
  exportLocal,
};

onAuthStateChanged(auth, nextUser => {
  stopRecords?.(); stopConflicts?.(); stopRecords = stopConflicts = null;
  if (!nextUser) { disconnect(); return; }
  connect(nextUser);
});
render('signed-out');
deliver();
