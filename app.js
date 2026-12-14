const HABITS = [
  { id: 'morning', icon: '☀', title: 'Ejercicio de soltar o vacío', detail: 'Una pausa para empezar con intención', group: 'Conectar' },
  { id: 'prayer-am', icon: '♡', title: 'Orar y agradecer', detail: 'Al comenzar el día', group: 'Conectar' },
  { id: 'reading', icon: '▤', title: 'Leer 4 páginas', detail: 'Del libro que estemos leyendo', group: 'Aprender' },
  { id: 'counsel', icon: '✦', title: 'Consejo Millonario', detail: 'Ver el consejo diario de la academia', group: 'Aprender' },
  { id: 'consciousness', icon: '◉', title: 'Ruta de Conciencia · 20 min', detail: 'Avanzar un video de tu curso', group: 'Aprender' },
  { id: 'movement', icon: '↗', title: 'Movimiento', detail: 'Según tu recuperación y orientación profesional', group: 'Cuidarme' },
  { id: 'prayer-pm', icon: '☾', title: 'Orar y agradecer', detail: 'Un momento para cerrar el día', group: 'Conectar' },
];
const PROJECTS = [
  { id: 'elsalvador', icon: '✦', title: 'Tienda en El Salvador', description: 'Encontrar y lanzar un producto con una operación clara.', status: 'Preparación', owner: 'Tú', next: 'Acordar criterios de producto, accesos y presupuesto para iniciar la búsqueda.' },
  { id: 'colombia-ops', icon: '⌂', title: 'Operación · Colombia', description: 'Liderar la operación y coordinar el apoyo del equipo.', status: 'En marcha', owner: 'Tú', next: 'Mapear procesos actuales, responsables y métricas para la transición de enero.' },
  { id: 'social-sales', icon: '◎', title: 'Ventas por WhatsApp o TikTok', description: 'Probar un canal de venta con una tienda y una meta concreta.', status: 'Preparación', owner: 'Por definir', next: 'Elegir una tienda y un canal para el primer experimento.' },
  { id: 'academy', icon: '▤', title: 'Comunidad y academia', description: 'Estructurar el contenido y preparar la experiencia en Skool.', status: 'En espera', owner: 'En equipo', next: 'Definir el índice inicial de módulos y las primeras clases.' },
];
const STORAGE = { habits: 'casa-marcha-habits-v1', projects: 'casa-marcha-projects-v1', notes: 'casa-marcha-notes-v1', plans: 'casa-marcha-plans-v1' };
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, data) => { localStorage.setItem(key, JSON.stringify(data)); window.firebaseSync?.write(key, data); };
let projects = read(STORAGE.projects, PROJECTS);
let activeFilter = 'todos';
let toastTimer;
let plannerDate = localDateKey();
if (!localStorage.getItem(STORAGE.projects)) localStorage.setItem(STORAGE.projects, JSON.stringify(projects));

function localDateKey(date = new Date()) { return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`; }
function currentHabits() { const state = read(STORAGE.habits, {}); return state[localDateKey()] || {}; }
function setHabit(id, value) { const state = read(STORAGE.habits, {}); const key = localDateKey(); state[key] ||= {}; state[key][id] = value; write(STORAGE.habits, state); renderHabits(); }
function escapeHtml(value='') { return String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch])); }
function showToast(message) { const el = document.querySelector('#toast'); el.textContent = message; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 1800); }
document.querySelector('#sync-button').addEventListener('click', () => window.firebaseSync ? window.firebaseSync.toggle() : showToast('La sincronización se activará al publicar el espacio familiar.'));
window.addEventListener('firebase-sync-data', () => { projects = read(STORAGE.projects, PROJECTS); renderHabits(); renderHomeProjects(); renderProjects(); renderPlanner(); renderNotes(); });
function dateLabel() { const now = new Date(); return new Intl.DateTimeFormat('es-CO', { weekday:'long', day:'numeric', month:'long' }).format(now).replace(/^./, c => c.toUpperCase()); }
function renderHabits() {
  const state = currentHabits();
  const checkedCount = HABITS.filter(h => state[h.id]).length;
  document.querySelector('#progress-number').textContent = `${checkedCount}/${HABITS.length}`;
  document.querySelector('#habit-list').innerHTML = HABITS.map(h => `<label class="habit-row ${state[h.id] ? 'checked' : ''}"><input type="checkbox" data-habit="${h.id}" ${state[h.id] ? 'checked' : ''} aria-label="Marcar ${escapeHtml(h.title)}"><span class="habit-icon">${h.icon}</span><span class="habit-row-copy"><strong>${escapeHtml(h.title)}</strong><small>${escapeHtml(h.detail)}</small></span></label>`).join('');
  document.querySelector('#habit-summary').innerHTML = HABITS.filter(h => ['reading','counsel','consciousness','prayer-am'].includes(h.id)).map(h => `<article class="habit-mini"><div class="habit-mini-top"><span class="habit-icon">${h.icon}</span><button class="habit-check ${state[h.id] ? 'done' : ''}" data-habit="${h.id}" aria-label="Marcar ${escapeHtml(h.title)}">✓</button></div><p>${escapeHtml(h.title)}</p><small>${state[h.id] ? 'Listo por hoy' : 'Un paso a la vez'}</small></article>`).join('');
  document.querySelectorAll('[data-habit]').forEach(el => el.addEventListener('change', () => setHabit(el.dataset.habit, el.type === 'checkbox' ? el.checked : !currentHabits()[el.dataset.habit])));
  document.querySelectorAll('button.habit-check').forEach(el => el.addEventListener('click', () => setHabit(el.dataset.habit, !currentHabits()[el.dataset.habit])));
}
function statusClass(status) { return status === 'En marcha' ? '' : status === 'Preparación' ? 'prep' : 'wait'; }
function renderHomeProjects() {
  document.querySelector('#home-projects').innerHTML = projects.slice(0,4).map(p => `<article class="project-card" data-open-projects><div class="project-card-head"><span class="project-icon">${p.icon}</span><span class="status-pill ${statusClass(p.status)}">${escapeHtml(p.status)}</span></div><h3>${escapeHtml(p.title)}</h3><p class="project-desc">${escapeHtml(p.description)}</p><div class="project-owner"><span class="owner-dot">${p.owner === 'Tú' ? 'T' : p.owner === 'En equipo' ? 'E' : '?'}</span>Lidera: ${escapeHtml(p.owner)}</div></article>`).join('');
  document.querySelectorAll('[data-open-projects]').forEach(el => el.addEventListener('click', () => setView('proyectos')));
}
function renderProjects() {
  const filtered = activeFilter === 'todos' ? projects : projects.filter(p => p.status === activeFilter);
  document.querySelector('#projects-list').innerHTML = filtered.map(p => `<article class="project-row"><div class="project-main"><span class="project-icon">${p.icon}</span><div><h3>${escapeHtml(p.title)}</h3><p>${escapeHtml(p.description)}</p></div></div><div class="project-meta"><p class="eyebrow">PRÓXIMO PASO</p><input class="editable-next" data-project-next="${p.id}" value="${escapeHtml(p.next)}" aria-label="Próximo paso de ${escapeHtml(p.title)}"></div><div class="project-meta owner-meta"><p class="eyebrow">ESTADO · RESPONSABLE</p><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><select class="owner-select" data-project-status="${p.id}" aria-label="Estado de ${escapeHtml(p.title)}">${['En marcha','Preparación','En espera'].map(s => `<option ${p.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select><select class="owner-select" data-project-owner="${p.id}" aria-label="Responsable de ${escapeHtml(p.title)}">${['Tú','Esposo','En equipo','Por definir'].map(s => `<option ${p.owner === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div></div></article>`).join('') || '<div class="empty-state">No hay proyectos en esta categoría.</div>';
  document.querySelectorAll('[data-project-next]').forEach(el => el.addEventListener('change', () => updateProject(el.dataset.projectNext, 'next', el.value)));
  document.querySelectorAll('[data-project-status]').forEach(el => el.addEventListener('change', () => updateProject(el.dataset.projectStatus, 'status', el.value)));
  document.querySelectorAll('[data-project-owner]').forEach(el => el.addEventListener('change', () => updateProject(el.dataset.projectOwner, 'owner', el.value)));
}
function updateProject(id, key, value) { projects = projects.map(p => p.id === id ? {...p, [key]: value} : p); write(STORAGE.projects, projects); renderProjects(); renderHomeProjects(); showToast('Proyecto actualizado'); }
function emptyPlan() { return { priorities: ['', '', ''], blocks: [], tasks: [], note: '' }; }
function getPlan(date = plannerDate) { const plans = read(STORAGE.plans, {}); return {...emptyPlan(), ...(plans[date] || {})}; }
function savePlan(date, plan) { const plans = read(STORAGE.plans, {}); plans[date] = plan; write(STORAGE.plans, plans); }
function newItemId() { return crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()); }
function renderPlanner() {
  const plan = getPlan();
  document.querySelector('#planner-date').value = plannerDate;
  document.querySelector('#priority-inputs').innerHTML = plan.priorities.map((item, index) => `<label class="priority-input"><span>0${index+1}</span><input data-priority="${index}" value="${escapeHtml(item)}" placeholder="Lo más importante" maxlength="90" aria-label="Prioridad ${index+1}"></label>`).join('');
  document.querySelector('#block-list').innerHTML = plan.blocks.length ? plan.blocks.map(item => `<div class="plan-item"><span class="plan-item-time">${escapeHtml(item.time || 'Flexible')}</span><input class="plan-item-copy" data-block-title="${item.id}" value="${escapeHtml(item.title)}" aria-label="Editar bloque"><button class="plan-item-delete" data-delete-block="${item.id}" aria-label="Quitar bloque">×</button></div>`).join('') : '<div class="planner-empty">Aún no has agregado bloques.</div>';
  document.querySelector('#task-list').innerHTML = plan.tasks.length ? plan.tasks.map(item => `<div class="plan-item"><input type="checkbox" data-task-done="${item.id}" ${item.done ? 'checked' : ''} aria-label="Completar pendiente"><input class="plan-item-copy ${item.done ? 'completed' : ''}" data-task-title="${item.id}" value="${escapeHtml(item.title)}" aria-label="Editar pendiente"><button class="plan-item-delete" data-delete-task="${item.id}" aria-label="Quitar pendiente">×</button></div>`).join('') : '<div class="planner-empty">Todavía no hay pendientes para este día.</div>';
  document.querySelector('#plan-note').value = plan.note || '';
  document.querySelectorAll('[data-priority]').forEach(input => input.addEventListener('change', () => { const next = getPlan(); next.priorities[Number(input.dataset.priority)] = input.value; savePlan(plannerDate, next); }));
  document.querySelectorAll('[data-block-title]').forEach(input => input.addEventListener('change', () => { const next = getPlan(); next.blocks = next.blocks.map(item => item.id === input.dataset.blockTitle ? {...item, title: input.value} : item); savePlan(plannerDate, next); }));
  document.querySelectorAll('[data-task-title]').forEach(input => input.addEventListener('change', () => { const next = getPlan(); next.tasks = next.tasks.map(item => item.id === input.dataset.taskTitle ? {...item, title: input.value} : item); savePlan(plannerDate, next); }));
  document.querySelectorAll('[data-task-done]').forEach(input => input.addEventListener('change', () => { const next = getPlan(); next.tasks = next.tasks.map(item => item.id === input.dataset.taskDone ? {...item, done: input.checked} : item); savePlan(plannerDate, next); renderPlanner(); }));
  document.querySelectorAll('[data-delete-block]').forEach(button => button.addEventListener('click', () => { const next = getPlan(); next.blocks = next.blocks.filter(item => item.id !== button.dataset.deleteBlock); savePlan(plannerDate, next); renderPlanner(); }));
  document.querySelectorAll('[data-delete-task]').forEach(button => button.addEventListener('click', () => { const next = getPlan(); next.tasks = next.tasks.filter(item => item.id !== button.dataset.deleteTask); savePlan(plannerDate, next); renderPlanner(); }));
}
function shiftPlannerDate(days) { const [year, month, day] = plannerDate.split('-').map(Number); const date = new Date(year, month - 1, day); date.setDate(date.getDate() + days); plannerDate = localDateKey(date); renderPlanner(); }
document.querySelector('#planner-date').addEventListener('change', event => { if (event.target.value) { plannerDate = event.target.value; renderPlanner(); } });
document.querySelector('#previous-day').addEventListener('click', () => shiftPlannerDate(-1));
document.querySelector('#next-day').addEventListener('click', () => shiftPlannerDate(1));
document.querySelector('#block-form').addEventListener('submit', event => { event.preventDefault(); const title = document.querySelector('#block-title').value.trim(); const time = document.querySelector('#block-time').value; if (!title) return showToast('Escribe el bloque que quieres planear'); const plan = getPlan(); plan.blocks.push({id:newItemId(), time, title}); plan.blocks.sort((a,b) => (a.time || '99:99').localeCompare(b.time || '99:99')); savePlan(plannerDate, plan); event.target.reset(); renderPlanner(); });
document.querySelector('#task-form').addEventListener('submit', event => { event.preventDefault(); const title = document.querySelector('#task-title').value.trim(); if (!title) return showToast('Escribe el pendiente que quieres agregar'); const plan = getPlan(); plan.tasks.push({id:newItemId(), title, done:false}); savePlan(plannerDate, plan); event.target.reset(); renderPlanner(); });
document.querySelector('#plan-note').addEventListener('change', event => { const plan = getPlan(); plan.note = event.target.value; savePlan(plannerDate, plan); });
function renderNotes() {
  const notes = read(STORAGE.notes, []);
  document.querySelector('#journal-entries').innerHTML = notes.length ? notes.map(n => `<article class="journal-entry"><button class="delete-entry" data-delete-note="${n.id}" aria-label="Eliminar nota">×</button><time>${escapeHtml(n.date)}</time><h3>${escapeHtml(n.title || 'Nota sin título')}</h3><p>${escapeHtml(n.body)}</p></article>`).join('') : '<div class="empty-state">Tus ideas y acuerdos aparecerán aquí.<br>Cuando quieras, escribe la primera nota.</div>';
  document.querySelectorAll('[data-delete-note]').forEach(btn => btn.addEventListener('click', () => { write(STORAGE.notes, read(STORAGE.notes, []).filter(n => n.id !== btn.dataset.deleteNote)); renderNotes(); showToast('Nota eliminada'); }));
}
function setView(view) { document.querySelectorAll('.view').forEach(el => el.classList.toggle('active', el.id === `view-${view}`)); document.querySelectorAll('.nav-link').forEach(el => el.classList.toggle('active', el.dataset.view === view)); window.scrollTo({top:0,behavior:'smooth'}); }
document.querySelectorAll('.nav-link').forEach(btn => btn.addEventListener('click', () => setView(btn.dataset.view)));
document.querySelectorAll('[data-go]').forEach(btn => btn.addEventListener('click', () => setView(btn.dataset.go)));
document.querySelectorAll('[data-filter]').forEach(btn => btn.addEventListener('click', () => { activeFilter = btn.dataset.filter; document.querySelectorAll('[data-filter]').forEach(b => b.classList.toggle('active', b === btn)); renderProjects(); }));
document.querySelector('#journal-form').addEventListener('submit', event => { event.preventDefault(); const title = document.querySelector('#journal-title').value.trim(); const body = document.querySelector('#journal-body').value.trim(); if (!body) { showToast('Escribe una nota antes de guardar'); return; } const notes = read(STORAGE.notes, []); notes.unshift({id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), title, body, date: new Intl.DateTimeFormat('es-CO',{dateStyle:'medium',timeStyle:'short'}).format(new Date())}); write(STORAGE.notes, notes); event.target.reset(); renderNotes(); showToast('Nota guardada'); });
document.querySelector('#today-label').textContent = dateLabel();
document.querySelector('#project-count').textContent = projects.length;
renderHabits(); renderHomeProjects(); renderProjects(); renderPlanner(); renderNotes();
