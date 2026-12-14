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
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ prompt: 'select_account' });
auth.languageCode = 'es';
const stateRef = doc(db, 'households', 'casa-en-marcha', 'state', 'main');
let currentUser = null;
let stopListening = null;

function localData() {
  return Object.fromEntries(Object.entries(storageFields).map(([key, field]) => {
    try { return [field, JSON.parse(localStorage.getItem(key) || 'null')]; }
    catch { return [field, null]; }
  }).filter(([, value]) => value !== null));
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
function applyCloudState(data) {
  for (const [key, field] of Object.entries(storageFields)) {
    if (Object.prototype.hasOwnProperty.call(data, field)) localStorage.setItem(key, JSON.stringify(data[field]));
  }
  window.dispatchEvent(new Event('firebase-sync-data'));
}
async function connectUser(user) {
  currentUser = user;
  setStatus(`Compartido · ${user.displayName?.split(' ')[0] || 'Conectado'}`, 'connected');
  setSaveLabel('Sincronizado con el espacio familiar');
  stopListening?.();
  stopListening = onSnapshot(stateRef, async snapshot => {
    if (!snapshot.exists()) {
      await setDoc(stateRef, localData());
      return;
    }
    applyCloudState(snapshot.data());
  }, error => {
    console.error('Firebase sync error', error);
    if (error.code === 'permission-denied') {
      setStatus('Cuenta sin acceso', 'error');
      window.showToast?.('Esta cuenta Google no tiene acceso a Hogar Mora Ospina.');
      signOut(auth);
      return;
    }
    setStatus('No se pudo sincronizar', 'error');
    window.showToast?.('No pudimos conectar con la base familiar.');
  });
}

window.firebaseSync = {
  async toggle() {
    try {
      if (currentUser) {
        stopListening?.();
        stopListening = null;
        await signOut(auth);
        return;
      }
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error('Firebase sign-in error', error);
      window.showToast?.('No se pudo iniciar sesión con Google. Inténtalo otra vez.');
    }
  },
  async write(storageKey, data) {
    if (!currentUser || !storageFields[storageKey]) return;
    try { await setDoc(stateRef, { [storageFields[storageKey]]: data }, { merge: true }); }
    catch (error) {
      console.error('Firebase write error', error);
      setStatus('No se pudo sincronizar', 'error');
      window.showToast?.('El cambio quedó guardado aquí, pero no se sincronizó.');
    }
  },
};

onAuthStateChanged(auth, async user => {
  if (!user) {
    currentUser = null;
    stopListening?.();
    stopListening = null;
    setStatus('Conectar para compartir');
    setSaveLabel('Guardado en este navegador por ahora');
    return;
  }
  await connectUser(user);
});
