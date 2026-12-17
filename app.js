const DEFAULT_MEMBERS = [
  { id: "brainer", name: "Breitner", kind: "person" },
  { id: "paula", name: "Paula", kind: "person" },
  { id: "equipo", name: "Equipo", kind: "team" },
];
const PAULA_HABITS = [
  {
    id: "morning",
    icon: "☀",
    title: "Ejercicio de soltar o vacío",
    detail: "Una pausa para empezar con intención",
    group: "Conectar",
  },
  {
    id: "prayer-am",
    icon: "♡",
    title: "Orar y agradecer",
    detail: "Al comenzar el día",
    group: "Conectar",
  },
  {
    id: "reading",
    icon: "▤",
    title: "Leer 4 páginas",
    detail: "Del libro que estemos leyendo",
    group: "Aprender",
  },
  {
    id: "counsel",
    icon: "✦",
    title: "Consejo Millonario",
    detail: "Ver el consejo diario de la academia",
    group: "Aprender",
  },
  {
    id: "consciousness",
    icon: "◉",
    title: "Ruta de Conciencia · 20 min",
    detail: "Avanzar un video de tu curso",
    group: "Aprender",
  },
  {
    id: "movement",
    icon: "↗",
    title: "Mover el cuerpo",
    detail: "Elegir una actividad física que se ajuste a mi día",
    group: "Cuidarme",
  },
  {
    id: "prayer-pm",
    icon: "☾",
    title: "Orar y agradecer",
    detail: "Un momento para cerrar el día",
    group: "Conectar",
  },
];
const PROJECTS = [
  {
    id: "elsalvador",
    icon: "✦",
    title: "Tienda en El Salvador",
    description: "Encontrar y lanzar un producto con una operación clara.",
    status: "En preparación",
    owner: "Paula",
    next: "Acordar criterios de producto, accesos y presupuesto para iniciar la búsqueda.",
  },
  {
    id: "colombia-ops",
    icon: "⌂",
    title: "Operación · Colombia",
    description: "Liderar la operación y coordinar el apoyo del equipo.",
    status: "Activo",
    owner: "Paula",
    next: "Mapear procesos actuales, responsables y métricas para la transición de enero.",
  },
  {
    id: "social-sales",
    icon: "◎",
    title: "Ventas por WhatsApp o TikTok",
    description: "Probar un canal de venta con una tienda y una meta concreta.",
    status: "En preparación",
    owner: "Por definir",
    next: "Elegir una tienda y un canal para el primer experimento.",
  },
  {
    id: "academy",
    icon: "▤",
    title: "Comunidad y academia",
    description: "Estructurar el contenido y preparar la experiencia en Skool.",
    status: "Inactivo",
    owner: "Equipo",
    next: "Definir el índice inicial de módulos y las primeras clases.",
  },
];
window.casaDefaults = {
  members: DEFAULT_MEMBERS,
  projects: PROJECTS,
  habits: PAULA_HABITS,
};
const STORAGE = {
  habits: "casa-marcha-habits-v1",
  householdMembers: "casa-marcha-household-members-v1",
  habitDefinitions: "casa-marcha-habit-definitions-v1",
  projects: "casa-marcha-projects-v1",
  projectDetails: "casa-marcha-project-details-v1",
  notes: "casa-marcha-notes-v1",
  plans: "casa-marcha-plans-v1",
  reviews: "casa-marcha-reviews-v1",
};
const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const write = (key, data) => {
  localStorage.setItem(key, JSON.stringify(data));
  window.firebaseSync?.write(key, data);
};
let projects = read(STORAGE.projects, PROJECTS);
let householdMembers = read(STORAGE.householdMembers, DEFAULT_MEMBERS);
let habitDefinitions = read(STORAGE.habitDefinitions, {
  paula: PAULA_HABITS,
  brainer: [],
  equipo: [],
});
let plannerPersonId = "equipo";
let projectDetails = read(STORAGE.projectDetails, {});
let selectedProjectId = null;
let projectTab = "tasks";
let expandedTaskIds = new Set();
let collapsedTaskIds = new Set();
let activeFilter = "todos";
let toastTimer;
let plannerDate = localDateKey();
let calendarMonth = new Date(
  new Date().getFullYear(),
  new Date().getMonth(),
  1,
);
let reviewWeekStart = startOfWeek(new Date());
if (!localStorage.getItem(STORAGE.projects))
  localStorage.setItem(STORAGE.projects, JSON.stringify(projects));
if (!localStorage.getItem(STORAGE.householdMembers))
  localStorage.setItem(
    STORAGE.householdMembers,
    JSON.stringify(householdMembers),
  );
if (!localStorage.getItem(STORAGE.habitDefinitions))
  localStorage.setItem(
    STORAGE.habitDefinitions,
    JSON.stringify(habitDefinitions),
  );

function localDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function householdName(id) {
  return householdMembers.find((member) => member.id === id)?.name || "Paula";
}
function habitList(personId = plannerPersonId) {
  return habitDefinitions[personId] || [];
}
function currentHabits(date = plannerDate, personId = plannerPersonId) {
  const state = read(STORAGE.habits, {});
  return state[date]?.[personId] || {};
}
function setHabit(id, value, date = plannerDate, personId = plannerPersonId) {
  const state = read(STORAGE.habits, {});
  state[date] ||= {};
  state[date][personId] ||= {};
  state[date][personId][id] = value;
  write(STORAGE.habits, state);
  renderHabits(date);
  renderHousehold();
}
function escapeHtml(value = "") {
  return String(value).replace(
    /[&<>"']/g,
    (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        ch
      ],
  );
}
function migrateLegacyData() {
  let changed = false;
  const members = read(STORAGE.householdMembers, DEFAULT_MEMBERS);
  for (const standard of DEFAULT_MEMBERS) {
    const existing = members.find((member) => member.id === standard.id);
    if (!existing) members.push(standard);
    else if (existing.name !== standard.name) {
      existing.name = standard.name;
      changed = true;
    }
  }
  if (
    JSON.stringify(members) !==
    JSON.stringify(read(STORAGE.householdMembers, DEFAULT_MEMBERS))
  ) {
    localStorage.setItem(STORAGE.householdMembers, JSON.stringify(members));
    changed = true;
  }
  householdMembers = members;
  const definitions = read(STORAGE.habitDefinitions, {
    paula: PAULA_HABITS,
    brainer: [],
    equipo: [],
  });
  for (const member of members) definitions[member.id] ||= [];
  const teamHabits = definitions.equipo || [];
  const copyPaulaToTeam = !localStorage.getItem(
    "casa-marcha-team-habits-copied-v1",
  );
  localStorage.setItem("casa-marcha-team-habits-copied-v1", "1");
  for (const habit of copyPaulaToTeam ? definitions.paula || [] : []) {
    const sameHabit = teamHabits.some(
      (item) =>
        item.id === habit.id ||
        ((item.title || "").trim().toLocaleLowerCase() ===
          (habit.title || "").trim().toLocaleLowerCase() &&
          (item.detail || "").trim().toLocaleLowerCase() ===
            (habit.detail || "").trim().toLocaleLowerCase()),
    );
    if (sameHabit) continue;
    const copy = { ...habit };
    if (teamHabits.some((item) => item.id === copy.id)) copy.id = newItemId();
    teamHabits.push(copy);
    changed = true;
  }
  definitions.equipo = teamHabits;
  localStorage.setItem(STORAGE.habitDefinitions, JSON.stringify(definitions));
  habitDefinitions = definitions;
  const habits = read(STORAGE.habits, {});
  for (const [date, record] of Object.entries(habits))
    if (
      record &&
      Object.values(record).some((value) => typeof value === "boolean")
    ) {
      habits[date] = { paula: record };
      changed = true;
    }
  if (changed) localStorage.setItem(STORAGE.habits, JSON.stringify(habits));
  const plans = read(STORAGE.plans, {});
  for (const [key, plan] of Object.entries({ ...plans }))
    if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
      plans[`${key}::paula`] = { ...plan, ownerId: "paula" };
      delete plans[key];
      changed = true;
    }
  if (changed) localStorage.setItem(STORAGE.plans, JSON.stringify(plans));
  const ownerId = (value) =>
    value === "Tú"
      ? "Paula"
      : value === "Esposo"
        ? "Breitner"
        : value === "Brainer"
          ? "Breitner"
          : value === "En equipo"
            ? "Equipo"
            : value;
  projects = read(STORAGE.projects, PROJECTS).map((project) => ({
    ...project,
    owner: ownerId(project.owner),
    status: normalizeProjectStatus(project.status),
  }));
  if (
    JSON.stringify(projects) !==
    JSON.stringify(read(STORAGE.projects, PROJECTS))
  ) {
    localStorage.setItem(STORAGE.projects, JSON.stringify(projects));
    changed = true;
  }
  projectDetails = read(STORAGE.projectDetails, {});
  for (const data of Object.values(projectDetails))
    for (const task of data.tasks || []) {
      const updated = ownerId(task.owner);
      if (task.owner !== updated) {
        task.owner = updated;
        changed = true;
      }
      if (!task.endDate && task.dueDate) {
        task.endDate = task.dueDate;
        changed = true;
      }
      if (!task.startDate) {
        task.startDate = "";
        changed = true;
      }
    }
  if (changed) {
    localStorage.setItem(STORAGE.householdMembers, JSON.stringify(members));
    localStorage.setItem(STORAGE.habitDefinitions, JSON.stringify(definitions));
    localStorage.setItem(STORAGE.habits, JSON.stringify(habits));
    localStorage.setItem(STORAGE.plans, JSON.stringify(plans));
    localStorage.setItem(STORAGE.projects, JSON.stringify(projects));
    localStorage.setItem(
      STORAGE.projectDetails,
      JSON.stringify(projectDetails),
    );
  }
  return changed;
}
function showToast(message) {
  const el = document.querySelector("#toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 1800);
}
document
  .querySelector("#sync-button")
  .addEventListener("click", () =>
    window.firebaseSync
      ? window.firebaseSync.toggle()
      : showToast(
          "La sincronización se activará al publicar el espacio familiar.",
        ),
  );
// Datos recibidos de la nube: solo se recargan y se muestran. No se migran ni se reescriben aquí,
// para no reenviar colecciones completas ni resucitar registros eliminados por la otra cuenta.
window.addEventListener("firebase-sync-data", () => {
  householdMembers = read(STORAGE.householdMembers, DEFAULT_MEMBERS);
  habitDefinitions = read(STORAGE.habitDefinitions, {});
  for (const member of householdMembers) habitDefinitions[member.id] ||= [];
  projects = read(STORAGE.projects, PROJECTS);
  projectDetails = read(STORAGE.projectDetails, {});
  renderHousehold();
  renderHabits();
  renderHomeProjects();
  renderProjects();
  renderProjectDetail();
  renderPlanner();
  renderCalendar();
  renderWeeklyReview();
  renderNotes();
  renderDayTasks();
  renderHomeToday();
});
function dateLabel() {
  const now = new Date();
  return new Intl.DateTimeFormat("es-CO", {
    weekday: "long",
    day: "numeric",
    month: "long",
  })
    .format(now)
    .replace(/^./, (c) => c.toUpperCase());
}
function renderHabits(date = plannerDate) {
  const habits = habitList(),
    state = currentHabits(date),
    checkedCount = habits.filter((h) => state[h.id]).length,
    person = householdName(plannerPersonId);
  document.querySelector("#progress-number").textContent =
    `${checkedCount}/${habits.length}`;
  document.querySelector("#habit-owner-heading").textContent =
    `No negociables de ${person}`;
  document.querySelector("#habit-list").innerHTML = habits.length
    ? habits
        .map(
          (h) =>
            `<div class="habit-row-wrap"><label class="habit-row ${state[h.id] ? "checked" : ""}"><input type="checkbox" data-habit="${h.id}" ${state[h.id] ? "checked" : ""} aria-label="Marcar ${escapeHtml(h.title)}"><span class="habit-icon">${h.icon || "♡"}</span><span class="habit-row-copy"><strong>${escapeHtml(h.title)}</strong><small>${escapeHtml(h.detail || "")}</small></span></label><button class="habit-delete" type="button" data-delete-habit="${h.id}" aria-label="Quitar ${escapeHtml(h.title)}">×</button></div>`,
        )
        .join("")
    : `<div class="empty-state">${escapeHtml(person)} aún no tiene no negociables. Agrega aquí sus hábitos para llevar un seguimiento personal.</div>`;
  document
    .querySelectorAll("#habit-list [data-habit]")
    .forEach((el) =>
      el.addEventListener("change", () =>
        setHabit(el.dataset.habit, el.checked, date, plannerPersonId),
      ),
    );
  document.querySelectorAll("[data-delete-habit]").forEach((el) =>
    el.addEventListener("click", (event) => {
      event.preventDefault();
      habitDefinitions[plannerPersonId] = habitList().filter(
        (h) => h.id !== el.dataset.deleteHabit,
      );
      write(STORAGE.habitDefinitions, habitDefinitions);
      renderHabits(date);
      renderHousehold();
    }),
  );
}
function normalizeProjectStatus(status) {
  return status === "En marcha"
    ? "Activo"
    : status === "Preparación"
      ? "En preparación"
      : status === "En espera"
        ? "Inactivo"
        : ["En preparación", "Activo", "Inactivo"].includes(status)
          ? status
          : "En preparación";
}
function statusClass(status) {
  return status === "Activo"
    ? ""
    : status === "En preparación"
      ? "prep"
      : "wait";
}
function ownerOptions(selected = "Paula", allowUndefined = true) {
  const options = householdMembers.map((member) => member.name);
  if (allowUndefined) options.push("Por definir");
  return options
    .map(
      (name) =>
        `<option ${selected === name ? "selected" : ""}>${escapeHtml(name)}</option>`,
    )
    .join("");
}
// Equipo primero en selectores y resúmenes (solo cambia el orden en pantalla, no los datos).
function orderedMembers() {
  return [
    ...householdMembers.filter((member) => member.kind === "team"),
    ...householdMembers.filter((member) => member.kind !== "team"),
  ];
}
// Pedido de Paula (dic 2026): todos los no negociables que estaban en Paula son del Equipo.
// Se hace una sola vez para el hogar (la marca queda sincronizada en las revisiones), solo con los datos
// de la nube ya cargados, guardando antes una copia en este navegador. Las casillas marcadas de Paula se
// conservan y se copian al Equipo; los registros quitados quedan en Firestore marcados como eliminados.
const HABIT_MOVE_KEY = "migracion-no-negociables-paula-a-equipo-2026-12";
let habitMoveTimer = null;
function movePaulaHabitsToTeam() {
  const status = window.firebaseSync?.status?.();
  if (!status?.account || !status.serverReady || !status.gotServerSnapshot) return false;
  const reviews = read(STORAGE.reviews, {});
  if (reviews[HABIT_MOVE_KEY]) return true;
  const definitions = read(STORAGE.habitDefinitions, {}),
    checks = read(STORAGE.habits, {}),
    paulaHabits = definitions.paula || [];
  localStorage.setItem(
    "casa-marcha-respaldo-no-negociables-2026-12",
    JSON.stringify({ at: new Date().toISOString(), habitDefinitions: definitions, habits: checks }),
  );
  if (paulaHabits.length) {
    const norm = (value) => (value || "").trim().toLocaleLowerCase();
    const team = definitions.equipo || [],
      moved = {};
    for (const habit of paulaHabits) {
      const same = team.find(
        (item) =>
          item.id === habit.id ||
          (norm(item.title) === norm(habit.title) && norm(item.detail) === norm(habit.detail)),
      );
      if (same) moved[habit.id] = same.id;
      else {
        const copy = { ...habit };
        if (team.some((item) => item.id === copy.id)) copy.id = newItemId();
        team.push(copy);
        moved[habit.id] = copy.id;
      }
    }
    definitions.equipo = team;
    definitions.paula = [];
    let checksChanged = false;
    for (const people of Object.values(checks)) {
      if (!people?.paula) continue;
      for (const [id, value] of Object.entries(people.paula)) {
        const target = moved[id];
        if (!target || value !== true) continue;
        people.equipo ||= {};
        if (people.equipo[target] !== true) {
          people.equipo[target] = true;
          checksChanged = true;
        }
      }
    }
    write(STORAGE.habitDefinitions, definitions);
    if (checksChanged) write(STORAGE.habits, checks);
    habitDefinitions = definitions;
    for (const member of householdMembers) habitDefinitions[member.id] ||= [];
  }
  reviews[HABIT_MOVE_KEY] = new Date().toISOString();
  write(STORAGE.reviews, reviews);
  renderHousehold();
  renderHabits();
  return true;
}
// Copia las tareas de un proyecto a otro como tareas nuevas: mismas fechas, responsables, repetición y pasos,
// pero sin marcar. Las que ya existen con el mismo nombre en el destino no se repiten.
function normText(value) {
  return (value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase();
}
function copyProjectTasks(fromId, toId) {
  if (!fromId || !toId || fromId === toId) return 0;
  const details = read(STORAGE.projectDetails, {}),
    source = (details[fromId]?.tasks || []).filter((task) => task && task.id && task.title);
  details[toId] ||= { tasks: [], events: [], logs: [] };
  details[toId].tasks ||= [];
  const existing = new Set(details[toId].tasks.map((task) => normText(task.title)));
  let added = 0;
  for (const task of source) {
    if (existing.has(normText(task.title))) continue;
    const copy = {
      ...task,
      id: newItemId(),
      status: "Por hacer",
      subtasks: (task.subtasks || []).map((step) => ({ ...step, id: newItemId(), done: false })),
    };
    delete copy.weeklyChecks;
    delete copy.repeatChecks;
    details[toId].tasks.push(copy);
    existing.add(normText(task.title));
    added++;
  }
  if (added) {
    write(STORAGE.projectDetails, details);
    projectDetails = details;
  }
  return added;
}
// Pedido de Paula (dic 2026): las tareas de Tienda Cosmos también para Tienda Ailee y Tienda Sanavitt. Una sola vez.
const COSMOS_COPY_KEY = "copia-tareas-cosmos-a-ailee-sanavitt-2026-12";
let cosmosCopyChecked = false;
function copyCosmosTasks() {
  if (cosmosCopyChecked) return true;
  const status = window.firebaseSync?.status?.();
  if (!status?.account || !status.serverReady || !status.gotServerSnapshot) return false;
  const reviews = read(STORAGE.reviews, {});
  if (reviews[COSMOS_COPY_KEY]) return (cosmosCopyChecked = true);
  const all = read(STORAGE.projects, []),
    find = (word) => all.find((project) => normText(project.title).includes(word));
  const cosmos = find("cosmos"),
    targets = [find("ailee"), find("sanavitt")];
  cosmosCopyChecked = true;
  if (!cosmos || targets.some((target) => !target) || !(read(STORAGE.projectDetails, {})[cosmos.id]?.tasks || []).length) return true;
  localStorage.setItem(
    "casa-marcha-respaldo-tareas-2026-12",
    JSON.stringify({ at: new Date().toISOString(), projectDetails: read(STORAGE.projectDetails, {}) }),
  );
  const added = targets.map((target) => copyProjectTasks(cosmos.id, target.id));
  reviews[COSMOS_COPY_KEY] = new Date().toISOString();
  write(STORAGE.reviews, reviews);
  renderTaskViews();
  if (added.some(Boolean)) showToast("Tareas de Tienda Cosmos copiadas a Ailee y Sanavitt");
  return true;
}
function scheduleHabitMove() {
  if (habitMoveTimer) return;
  habitMoveTimer = setInterval(() => {
    const habitsDone = movePaulaHabitsToTeam(),
      cosmosDone = copyCosmosTasks();
    if (habitsDone && cosmosDone) {
      clearInterval(habitMoveTimer);
      habitMoveTimer = true;
    }
  }, 3000);
}
function renderHousehold() {
  document.querySelector("#household-members").innerHTML = householdMembers
    .map(
      (member) =>
        `<span class="member-chip"><span class="member-avatar">${escapeHtml(member.name.slice(0, 1).toUpperCase())}</span>${escapeHtml(member.name)}${member.kind === "team" ? "<small>grupo</small>" : ""}${!DEFAULT_MEMBERS.some((item) => item.id === member.id) ? `<button type="button" data-remove-member="${member.id}" aria-label="Quitar ${escapeHtml(member.name)}">×</button>` : ""}</span>`,
    )
    .join("");
  document.querySelectorAll("[data-remove-member]").forEach((button) =>
    button.addEventListener("click", () => {
      const id = button.dataset.removeMember;
      householdMembers = householdMembers.filter((member) => member.id !== id);
      write(STORAGE.householdMembers, householdMembers);
      if (!habitDefinitions[id]) delete habitDefinitions[id];
      write(STORAGE.habitDefinitions, habitDefinitions);
      if (plannerPersonId === id) plannerPersonId = "paula";
      renderHousehold();
      renderPlanner();
      renderHabits();
      renderProjects();
      renderProjectDetail();
    }),
  );
  const memberOptions = orderedMembers()
    .map(
      (member) =>
        `<option value="${member.id}" ${member.id === plannerPersonId ? "selected" : ""}>${escapeHtml(member.name)}</option>`,
    )
    .join("");
  const select = document.querySelector("#planner-owner");
  if (select) select.innerHTML = memberOptions;
  const personSwitch = document.querySelector("#person-switch");
  if (personSwitch)
    personSwitch.innerHTML = orderedMembers()
      .map(
        (member) =>
          `<button type="button" class="person-chip ${member.id === plannerPersonId ? "active" : ""}" data-switch-person="${escapeHtml(member.id)}" aria-pressed="${member.id === plannerPersonId}"><span class="mini-avatar ${avatarTone(member.name)}">${escapeHtml(member.name.slice(0, 1).toUpperCase())}</span>${escapeHtml(member.name)}</button>`,
      )
      .join("");
  const habitOwner = document.querySelector("#habit-owner");
  if (habitOwner) habitOwner.innerHTML = memberOptions;
  const today = localDateKey();
  document.querySelector("#habit-summary").innerHTML = orderedMembers()
    .map((member) => {
      const list = habitList(member.id),
        done = list.filter(
          (item) => currentHabits(today, member.id)[item.id],
        ).length;
      return `<button class="habit-mini household-progress" data-open-member="${member.id}"><div class="habit-mini-top"><span class="habit-icon">${escapeHtml(member.name.slice(0, 1).toUpperCase())}</span><span class="member-progress">${done}/${list.length}</span></div><p>${escapeHtml(member.name)}</p><small>${list.length ? "no negociables cumplidos hoy" : "Agrega sus no negociables"}</small></button>`;
    })
    .join("");
  document.querySelectorAll("[data-open-member]").forEach((button) =>
    button.addEventListener("click", () => {
      plannerPersonId = button.dataset.openMember;
      renderHousehold();
      renderPlanner();
      renderHabits();
      setView("mi-dia");
    }),
  );
}
document.querySelector("#member-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = document.querySelector("#member-name").value.trim();
  if (!name) return;
  if (
    householdMembers.some(
      (member) => member.name.toLowerCase() === name.toLowerCase(),
    )
  )
    return showToast("Esa persona ya está en el hogar");
  const id = `member-${newItemId()}`;
  householdMembers.push({ id, name, kind: "person" });
  habitDefinitions[id] = [];
  write(STORAGE.householdMembers, householdMembers);
  write(STORAGE.habitDefinitions, habitDefinitions);
  event.target.reset();
  renderHousehold();
  renderProjects();
  renderProjectDetail();
  showToast(`${name} se sumó al hogar`);
});
document.querySelector("#habit-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const title = document.querySelector("#habit-title").value.trim(),
    ownerId = document.querySelector("#habit-owner").value;
  if (!title || !householdMembers.some((member) => member.id === ownerId))
    return;
  habitDefinitions[ownerId] ||= [];
  habitDefinitions[ownerId].push({
    id: newItemId(),
    icon: "♡",
    title,
    detail: document.querySelector("#habit-detail").value.trim(),
    group: "Personal",
  });
  plannerPersonId = ownerId;
  write(STORAGE.habitDefinitions, habitDefinitions);
  event.target.reset();
  renderHousehold();
  renderHabits();
  showToast(`No negociable agregado a ${householdName(ownerId)}`);
});
document.querySelector("#person-switch").addEventListener("click", (event) => {
  const button = event.target.closest("[data-switch-person]");
  if (!button) return;
  plannerPersonId = button.dataset.switchPerson;
  renderHousehold();
  renderPlanner();
  renderHabits();
  renderCalendar();
});
document.querySelector("#planner-owner").addEventListener("change", (event) => {
  plannerPersonId = event.target.value;
  renderHousehold();
  renderPlanner();
  renderHabits();
});
document.querySelector("#habit-owner").addEventListener("change", (event) => {
  plannerPersonId = event.target.value;
  renderHousehold();
  renderPlanner();
  renderHabits();
});
function renderHomeProjects() {
  document.querySelector("#home-projects").innerHTML = projects
    .slice(0, 4)
    .map(
      (p) =>
        `<article class="project-card" data-open-project="${p.id}" role="button" tabindex="0"><div class="project-card-head"><span class="project-icon">${p.icon}</span><span class="status-pill ${statusClass(p.status)}">${escapeHtml(p.status)}</span></div><h3>${escapeHtml(p.title)}</h3><p class="project-desc">${escapeHtml(p.description)}</p><div class="project-owner"><span class="owner-dot">${escapeHtml((p.owner || "?").slice(0, 1).toUpperCase())}</span>Lidera: ${escapeHtml(p.owner)}</div></article>`,
    )
    .join("");
  document
    .querySelectorAll("#home-projects [data-open-project]")
    .forEach((el) => {
      el.addEventListener("click", () => openProject(el.dataset.openProject));
      el.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openProject(el.dataset.openProject);
        }
      });
    });
}
function renderProjects() {
  const filtered =
    activeFilter === "todos"
      ? projects
      : projects.filter((p) => p.status === activeFilter);
  document.querySelector("#project-count").textContent = projects.length;
  document.querySelector("#new-project-owner").innerHTML = ownerOptions(
    "Paula",
    false,
  );
  document.querySelector("#projects-list").innerHTML =
    filtered
      .map(
        (p) =>
          `<article class="project-row">${(() => {
            const tasks = (projectDetails[p.id]?.tasks || []).filter((task) => task && task.id),
              done = tasks.filter((task) => task.status === "Hecha").length,
              overdue = tasks.filter((task) => taskBucket(task) === "overdue").length,
              percent = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
            return `<button type="button" class="project-main" data-open-project="${p.id}"><span class="project-icon">${escapeHtml(p.icon || "◈")}</span><span class="project-main-copy"><span class="project-title-line"><h3>${escapeHtml(p.title)}</h3><span class="status-pill ${statusClass(p.status)}">${escapeHtml(p.status)}</span></span><p>${escapeHtml(p.description)}</p><span class="project-progress-line"><span class="progress-track small"><span style="width:${percent}%"></span></span><small>${tasks.length ? `${done}/${tasks.length} tareas` : "Sin tareas aún"}${overdue ? ` · <b class="text-alert">${overdue} vencida${overdue > 1 ? "s" : ""}</b>` : ""}</small></span></span><span class="project-chevron" aria-hidden="true">›</span></button>`;
          })()}<div class="project-meta"><p class="eyebrow">PRÓXIMO PASO</p><input class="editable-next" data-project-next="${p.id}" value="${escapeHtml(p.next || "")}" aria-label="Próximo paso de ${escapeHtml(p.title)}"></div><div class="project-meta owner-meta"><p class="eyebrow">ESTADO · RESPONSABLE</p><div class="project-selects"><select class="owner-select" data-project-status="${p.id}" aria-label="Estado de ${escapeHtml(p.title)}">${["En preparación", "Activo", "Inactivo"].map((s) => `<option ${p.status === s ? "selected" : ""}>${s}</option>`).join("")}</select><select class="owner-select" data-project-owner="${p.id}" aria-label="Responsable de ${escapeHtml(p.title)}">${ownerOptions(p.owner)}</select><button class="project-delete-button" data-delete-project="${p.id}" aria-label="Eliminar ${escapeHtml(p.title)}">Eliminar</button></div></div></article>`,
      )
      .join("") ||
    '<div class="empty-state">No hay proyectos en esta categoría.</div>';
  document
    .querySelectorAll("[data-project-next]")
    .forEach((el) =>
      el.addEventListener("change", () =>
        updateProject(el.dataset.projectNext, "next", el.value),
      ),
    );
  document
    .querySelectorAll("[data-project-status]")
    .forEach((el) =>
      el.addEventListener("change", () =>
        updateProject(el.dataset.projectStatus, "status", el.value),
      ),
    );
  document
    .querySelectorAll("[data-project-owner]")
    .forEach((el) =>
      el.addEventListener("change", () =>
        updateProject(el.dataset.projectOwner, "owner", el.value),
      ),
    );
  document
    .querySelectorAll("#projects-list [data-open-project]")
    .forEach((el) =>
      el.addEventListener("click", () => openProject(el.dataset.openProject)),
    );
  document
    .querySelectorAll("[data-delete-project]")
    .forEach((el) =>
      el.addEventListener("click", () =>
        deleteProject(el.dataset.deleteProject),
      ),
    );
}
function updateProject(id, key, value) {
  projects = projects.map((p) => (p.id === id ? { ...p, [key]: value } : p));
  write(STORAGE.projects, projects);
  renderProjects();
  renderHomeProjects();
  showToast("Proyecto actualizado");
}
function deleteProject(id) {
  const project = projects.find((item) => item.id === id);
  if (!project) return;
  if (
    !window.confirm(
      `¿Eliminar “${project.title}” y todas sus tareas, fechas y notas?`,
    )
  )
    return;
  projects = projects.filter((item) => item.id !== id);
  delete projectDetails[id];
  write(STORAGE.projects, projects);
  write(STORAGE.projectDetails, projectDetails);
  if (selectedProjectId === id) closeProjectDetail();
  renderProjects();
  renderHomeProjects();
  document.querySelector("#project-count").textContent = projects.length;
  showToast("Proyecto eliminado");
}
document
  .querySelector("#project-create-form")
  .addEventListener("submit", (event) => {
    event.preventDefault();
    const title = document.querySelector("#new-project-title").value.trim(),
      description = document
        .querySelector("#new-project-description")
        .value.trim();
    if (!title || !description) return;
    projects.unshift({
      id: newItemId(),
      icon: "◈",
      title,
      description,
      status: "En preparación",
      owner: document.querySelector("#new-project-owner").value,
      next: "Definir el primer paso de este proyecto.",
    });
    activeFilter = "todos";
    document
      .querySelectorAll("[data-filter]")
      .forEach((button) =>
        button.classList.toggle("active", button.dataset.filter === "todos"),
      );
    write(STORAGE.projects, projects);
    event.target.reset();
    closeSheet(document.querySelector("#project-sheet"));
    renderProjects();
    renderHomeProjects();
    showToast("Proyecto creado");
  });
function projectData(id = selectedProjectId) {
  projectDetails[id] ||= { tasks: [], events: [], logs: [] };
  return projectDetails[id];
}
function saveProjectData() {
  write(STORAGE.projectDetails, projectDetails);
  renderTaskViews();
}
function openProject(id, push = true) {
  if (!projects.some((p) => p.id === id)) return;
  selectedProjectId = id;
  projectTab = "tasks";
  document.querySelector("#project-list-screen").hidden = true;
  document.querySelector("#project-detail-screen").hidden = false;
  document.querySelector("#view-proyectos").classList.add("is-detail");
  setProjectTab("tasks");
  renderProjectDetail();
  setView("proyectos", false);
  if (push) navigateTo(`#proyecto/${encodeURIComponent(id)}`);
}
function closeProjectDetail(push = true) {
  const wasOpen = Boolean(selectedProjectId);
  selectedProjectId = null;
  if (push && wasOpen && location.hash.startsWith("#proyecto/"))
    history.replaceState({ hash: "#proyectos" }, "", "#proyectos");
  document.querySelector("#project-detail-screen").hidden = true;
  document.querySelector("#project-list-screen").hidden = false;
  document.querySelector("#view-proyectos").classList.remove("is-detail");
}
function setProjectTab(tab) {
  projectTab = tab;
  document
    .querySelectorAll("[data-project-tab]")
    .forEach((button) =>
      button.classList.toggle("active", button.dataset.projectTab === tab),
    );
  document
    .querySelectorAll(".project-detail-panel")
    .forEach((panel) =>
      panel.classList.toggle("active", panel.id === `project-panel-${tab}`),
    );
}
function projectDateLabel(date) {
  return date
    ? new Intl.DateTimeFormat("es-CO", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date(`${date}T12:00:00`))
    : "Sin fecha";
}
function projectWeekInfo() {
  const monday = startOfWeek(new Date(`${localDateKey()}T12:00:00`)),
    sunday = shiftDate(monday, 6),
    endLabel = new Intl.DateTimeFormat("es-CO", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(sunday);
  return {
    key: localDateKey(monday),
    label: `${formatShortDate(monday)} – ${endLabel}`,
  };
}
// ——— Tareas: recurrencia, fecha límite y listado agrupado ———
// Campos nuevos de una tarea (todos opcionales y compatibles con registros anteriores):
//   repeat: "" | "daily" | "weekly" | "monthly"   (las tareas antiguas con weekly:true cuentan como "weekly")
//   endDate: fecha límite (tarea única) o "hasta" (tarea recurrente)
//   weeklyChecks / repeatChecks: { periodo: true } para marcar una recurrente como hecha en su periodo
const TASK_STATUSES = ["Por hacer", "En curso", "En espera", "Hecha"];
const REPEAT_LABELS = {
  daily: "Todos los días",
  weekly: "Cada semana",
  monthly: "Cada mes",
};
const PERIOD_LABELS = { daily: "hoy", weekly: "esta semana", monthly: "este mes" };
const TASK_GROUPS = [
  ["overdue", "Vencidas", "Se pasó la fecha. Puedes completarlas o moverles la fecha."],
  ["today", "Para hoy", ""],
  ["week", "Próximos 7 días", ""],
  ["later", "Más adelante", ""],
  ["repeat", "Recurrentes", "Se marcan cada periodo y vuelven a quedar pendientes solas."],
  ["nodate", "Sin fecha", ""],
];
let taskOwnerFilter = "todos";
let showDoneTasks = false;
let lastTaskOwner = "Paula";
let taskSheetState = null;

function taskRepeat(task) {
  return REPEAT_LABELS[task.repeat] ? task.repeat : task.weekly ? "weekly" : "";
}
function taskDue(task) {
  return task.endDate || task.dueDate || "";
}
function addDays(key, days) {
  return localDateKey(shiftDate(new Date(`${key}T12:00:00`), days));
}
function periodKey(repeat, date = new Date()) {
  if (repeat === "weekly") return localDateKey(startOfWeek(date));
  if (repeat === "monthly") return localDateKey(date).slice(0, 7);
  return localDateKey(date);
}
function periodDone(task) {
  const repeat = taskRepeat(task);
  if (!repeat) return false;
  const key = periodKey(repeat);
  return Boolean(
    repeat === "weekly" ? task.weeklyChecks?.[key] : task.repeatChecks?.[key],
  );
}
function setPeriodDone(task, value) {
  const repeat = taskRepeat(task),
    field = repeat === "weekly" ? "weeklyChecks" : "repeatChecks";
  task[field] = { ...(task[field] || {}), [periodKey(repeat)]: value };
}
function taskIsChecked(task) {
  return taskRepeat(task) && task.status !== "Hecha"
    ? periodDone(task)
    : task.status === "Hecha";
}
function taskBucket(task, today = localDateKey()) {
  if (task.status === "Hecha") return "done";
  if (taskRepeat(task)) return "repeat";
  const due = taskDue(task);
  if (!due) return "nodate";
  if (due < today) return "overdue";
  if (due === today) return "today";
  if (due <= addDays(today, 7)) return "week";
  return "later";
}
function dueLabel(date, today = localDateKey()) {
  if (date === today) return "Hoy";
  if (date === addDays(today, 1)) return "Mañana";
  if (date === addDays(today, -1)) return "Ayer";
  const soon = date > today && date <= addDays(today, 6);
  return new Intl.DateTimeFormat("es-CO", {
    weekday: soon ? "long" : undefined,
    day: "numeric",
    month: "short",
    year: date.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
  })
    .format(new Date(`${date}T12:00:00`))
    .replace(",", "")
    .replace(/^./, (c) => c.toUpperCase());
}
function avatarTone(name = "") {
  const index = householdMembers.findIndex((member) => member.name === name);
  return `tone-${index < 0 ? 3 : index % 4}`;
}
function ownerChip(name) {
  const label = name || "Por definir";
  return `<span class="chip chip-owner"><span class="mini-avatar ${avatarTone(label)}">${escapeHtml(label.slice(0, 1).toUpperCase())}</span>${escapeHtml(label)}</span>`;
}
function taskItemHtml(task, projectId, { showProject = false, withStatus = true } = {}) {
  const today = localDateKey(),
    repeat = taskRepeat(task),
    due = taskDue(task),
    checked = taskIsChecked(task),
    overdue = !repeat && task.status !== "Hecha" && due && due < today,
    subtasks = task.subtasks || [],
    subtasksDone = subtasks.filter((item) => item.done).length,
    project = projects.find((item) => item.id === projectId),
    chips = [];
  if (showProject && project)
    chips.push(
      `<span class="chip chip-project">${escapeHtml(project.title)}</span>`,
    );
  if (repeat)
    chips.push(
      `<span class="chip chip-repeat repeat-${repeat}">↻ ${REPEAT_LABELS[repeat]}${due ? ` · hasta ${escapeHtml(dueLabel(due).toLowerCase())}` : ""}</span>`,
    );
  else if (due)
    chips.push(
      `<span class="chip chip-date ${overdue ? "is-overdue" : due === today ? "is-today" : ""}">◷ ${overdue ? `Venció ${escapeHtml(dueLabel(due).toLowerCase())}` : escapeHtml(dueLabel(due))}</span>`,
    );
  chips.push(ownerChip(task.owner));
  if (subtasks.length)
    chips.push(
      `<span class="chip chip-steps ${subtasksDone === subtasks.length ? "is-complete" : ""}">☑ ${subtasksDone}/${subtasks.length}</span>`,
    );
  if (repeat && checked && task.status !== "Hecha")
    chips.push(`<span class="chip chip-done">Hecha ${PERIOD_LABELS[repeat]}</span>`);
  if (!withStatus && ["En curso", "En espera"].includes(task.status))
    chips.push(`<span class="chip chip-status">${escapeHtml(task.status)}</span>`);
  const statusSlug = TASK_STATUSES.indexOf(task.status);
  return `<article class="task-item ${checked ? "is-done" : ""} ${overdue ? "is-overdue" : ""}"><button type="button" class="task-check ${checked ? "checked" : ""}" data-task-check="${escapeHtml(task.id)}" data-project="${escapeHtml(projectId)}" aria-pressed="${checked}" aria-label="${repeat && task.status !== "Hecha" ? `Marcar hecha ${PERIOD_LABELS[repeat]}` : "Marcar como hecha"}: ${escapeHtml(task.title)}"><span aria-hidden="true">✓</span></button><button type="button" class="task-body" data-open-task="${escapeHtml(task.id)}" data-project="${escapeHtml(projectId)}"><strong>${escapeHtml(task.title)}</strong><span class="task-chips">${chips.join("")}</span></button>${withStatus ? `<select class="task-status-select status-${statusSlug < 0 ? 0 : statusSlug}" data-task-status="${escapeHtml(task.id)}" data-project="${escapeHtml(projectId)}" aria-label="Estado de ${escapeHtml(task.title)}">${TASK_STATUSES.map((status) => `<option ${status === task.status ? "selected" : ""}>${status}</option>`).join("")}</select>` : ""}</article>`;
}
function sortTasks(list) {
  return list
    .slice()
    .sort(
      (a, b) =>
        Number(taskIsChecked(a)) - Number(taskIsChecked(b)) ||
        (taskDue(a) || "9999").localeCompare(taskDue(b) || "9999") ||
        (a.title || "").localeCompare(b.title || ""),
    );
}
function mutateTask(projectId, taskId, change) {
  const data = projectData(projectId);
  data.tasks = (data.tasks || []).map((task) =>
    task.id === taskId ? change({ ...task }) : task,
  );
  write(STORAGE.projectDetails, projectDetails);
  renderTaskViews();
}
function renderTaskViews() {
  renderProjectDetail();
  renderDayTasks();
  renderHomeToday();
  renderProjects();
}
// Mi día e Inicio solo muestran tareas de proyectos activos.
function allTasks() {
  return projects.filter((project) => normalizeProjectStatus(project.status) === "Activo").flatMap((project) =>
    (projectDetails[project.id]?.tasks || [])
      .filter((task) => task && task.id)
      .map((task) => ({ task, projectId: project.id })),
  );
}
function tasksForPerson(personId) {
  const member = householdMembers.find((item) => item.id === personId);
  if (!member || member.kind === "team") return allTasks();
  return allTasks().filter(
    ({ task }) => task.owner === member.name || task.owner === "Equipo",
  );
}
// Lo que toca en una fecha: con fecha ese día; si es hoy, también lo vencido y las recurrentes del periodo.
function tasksForDate(personId, date = localDateKey()) {
  const today = localDateKey();
  return tasksForPerson(personId).filter(({ task }) => {
    const due = taskDue(task),
      repeat = taskRepeat(task);
    if (repeat)
      return date === today && task.status !== "Hecha" && (!due || due >= today);
    if (due === date) return true;
    return date === today && due && due < today && task.status !== "Hecha";
  });
}

document.addEventListener("click", (event) => {
  const check = event.target.closest("[data-task-check]");
  if (check) {
    let nowDone = false;
    mutateTask(check.dataset.project, check.dataset.taskCheck, (task) => {
      if (taskRepeat(task) && task.status !== "Hecha") {
        nowDone = !periodDone(task);
        setPeriodDone(task, nowDone);
      } else {
        nowDone = task.status !== "Hecha";
        task.status = nowDone ? "Hecha" : "Por hacer";
      }
      return task;
    });
    if (nowDone) showToast("¡Lista! ✓");
    return;
  }
  const open = event.target.closest("[data-open-task]");
  if (open) return openTaskSheet(open.dataset.project, open.dataset.openTask);
  if (event.target.closest("[data-new-task]"))
    return openTaskSheet(selectedProjectId, null);
  const filter = event.target.closest("[data-task-owner-filter]");
  if (filter) {
    taskOwnerFilter = filter.dataset.taskOwnerFilter;
    renderProjectDetail();
  }
});
document.addEventListener("change", (event) => {
  const select = event.target.closest("select[data-task-status]");
  if (select)
    mutateTask(select.dataset.project, select.dataset.taskStatus, (task) => ({
      ...task,
      status: select.value,
    }));
});

function renderProjectDetail() {
  const screen = document.querySelector("#project-detail-screen");
  if (!screen || !selectedProjectId) return;
  const project = projects.find((item) => item.id === selectedProjectId);
  if (!project) {
    closeProjectDetail();
    return;
  }
  const data = projectData(),
    tasks = (data.tasks ||= []).filter((task) => task && task.id),
    events = (data.events ||= []),
    logs = (data.logs ||= []),
    today = localDateKey(),
    done = tasks.filter((task) => task.status === "Hecha").length,
    percent = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
  const upcoming = [
    ...events.map((item) => ({ date: item.date, title: item.title })),
    ...tasks
      .filter((item) => item.status !== "Hecha" && !taskRepeat(item) && taskDue(item))
      .map((item) => ({ date: taskDue(item), title: item.title })),
  ]
    .filter((item) => item.date && item.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const overdueCount = tasks.filter((task) => taskBucket(task, today) === "overdue").length;
  document.querySelector("#project-detail-head").innerHTML =
    `<span class="project-icon">${escapeHtml(project.icon || "◈")}</span><div><h1>${escapeHtml(project.title)}</h1><p>${escapeHtml(project.description || "")}</p><div class="project-head-meta"><span class="status-pill ${statusClass(project.status)}">${escapeHtml(project.status)}</span>${ownerChip(project.owner)}</div></div>`;
  document.querySelector("#project-overview").innerHTML =
    `<div class="progress-copy"><strong>${done} de ${tasks.length}</strong><span>tareas hechas${overdueCount ? ` · <b class="text-alert">${overdueCount} vencida${overdueCount > 1 ? "s" : ""}</b>` : ""}</span></div><div class="progress-track" role="progressbar" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100"><span style="width:${percent}%"></span></div><p class="progress-next">${upcoming ? `◷ Próxima fecha: <strong>${escapeHtml(dueLabel(upcoming.date))}</strong> · ${escapeHtml(upcoming.title)}` : "Sin fechas próximas"}</p>`;
  document.querySelector("#project-event-owner").innerHTML = ownerOptions("Paula", false);
  // Filtro por responsable
  const owners = [...new Set([...householdMembers.map((m) => m.name), ...tasks.map((t) => t.owner || "Por definir")])].filter(
    (name) => tasks.some((task) => (task.owner || "Por definir") === name),
  );
  if (taskOwnerFilter !== "todos" && !owners.includes(taskOwnerFilter)) taskOwnerFilter = "todos";
  document.querySelector("#task-owner-filter").innerHTML =
    owners.length > 1
      ? [["todos", "Todas", tasks.length], ...owners.map((name) => [name, name, tasks.filter((t) => (t.owner || "Por definir") === name).length])]
          .map(
            ([value, label, count]) =>
              `<button type="button" class="filter-chip ${taskOwnerFilter === value ? "active" : ""}" data-task-owner-filter="${escapeHtml(value)}" aria-pressed="${taskOwnerFilter === value}">${value === "todos" ? "" : `<span class="mini-avatar ${avatarTone(value)}">${escapeHtml(value.slice(0, 1).toUpperCase())}</span>`}${escapeHtml(label)} <small>${count}</small></button>`,
          )
          .join("")
      : "";
  const visible = tasks.filter(
    (task) => taskOwnerFilter === "todos" || (task.owner || "Por definir") === taskOwnerFilter,
  );
  const groups = {};
  for (const task of visible) (groups[taskBucket(task, today)] ||= []).push(task);
  const row = (task) => taskItemHtml(task, project.id);
  let html = TASK_GROUPS.filter(([key]) => groups[key]?.length)
    .map(
      ([key, label, hint]) =>
        `<section class="task-group group-${key}"><h4>${label}<span>${groups[key].length}</span></h4>${hint ? `<p class="task-group-hint">${hint}</p>` : ""}<div class="task-group-list">${sortTasks(groups[key]).map(row).join("")}</div></section>`,
    )
    .join("");
  if (groups.done?.length)
    html += `<details class="task-group group-done" ${showDoneTasks ? "open" : ""}><summary><h4>Hechas<span>${groups.done.length}</span></h4><span class="summary-hint">${showDoneTasks ? "Ocultar" : "Mostrar"}</span></summary><div class="task-group-list">${sortTasks(groups.done).map(row).join("")}</div></details>`;
  document.querySelector("#project-task-list").innerHTML = tasks.length
    ? html || '<div class="empty-state">No hay tareas para esta persona.</div>'
    : `<div class="empty-state task-empty"><span>✓</span><strong>Aún no hay tareas</strong><p>Divide el proyecto en acciones concretas, con responsable y fecha.</p><button type="button" class="button button-dark" data-new-task>Crear la primera tarea ＋</button></div>`;
  document.querySelector("#project-task-list .group-done")?.addEventListener("toggle", (event) => {
    showDoneTasks = event.target.open;
    event.target.querySelector(".summary-hint").textContent = showDoneTasks ? "Ocultar" : "Mostrar";
  });
  // Cronograma: objetivos, reuniones, entregas y todas las tareas del proyecto, por fecha
  const eventTypeLabel = (type) => (type === "Hito" ? "Objetivo" : type || "Objetivo");
  const eventHtml = (item) =>
    `<article class="timeline-event ${item.date < today ? "is-past" : ""}"><span class="event-type type-${escapeHtml(eventTypeLabel(item.type)).toLowerCase().replace(/[^a-z]/g, "")}">${escapeHtml(eventTypeLabel(item.type))}</span><div><strong>${escapeHtml(item.title)}</strong>${item.description || item.owner ? `<p>${item.description ? `${escapeHtml(item.description)}${item.owner ? " · " : ""}` : ""}${item.owner ? escapeHtml(item.owner) : ""}</p>` : ""}</div><button class="item-delete" data-delete-project-event="${item.id}" aria-label="Eliminar">×</button></article>`;
  const taskRow = (task) => taskItemHtml(task, project.id, { withStatus: false });
  const dated = [
    ...events.filter((item) => item.date).map((item) => ({ date: item.date, html: eventHtml(item), kind: 0 })),
    ...tasks
      .filter((task) => !taskRepeat(task) && (taskDue(task) || task.startDate))
      .map((task) => ({ date: taskDue(task) || task.startDate, html: taskRow(task), kind: 1 })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.kind - b.kind);
  const byDate = new Map();
  for (const item of dated) {
    if (!byDate.has(item.date)) byDate.set(item.date, []);
    byDate.get(item.date).push(item.html);
  }
  const recurring = tasks.filter((task) => taskRepeat(task)),
    undated = tasks.filter((task) => !taskRepeat(task) && !taskDue(task) && !task.startDate);
  let timeline = [...byDate.entries()]
    .map(
      ([date, items]) =>
        `<section class="timeline-day ${date < today ? "is-past" : ""} ${date === today ? "is-today" : ""}"><h4 class="timeline-date"><span class="timeline-dot" aria-hidden="true"></span>${escapeHtml(dueLabel(date))}${!["Hoy", "Mañana", "Ayer"].includes(dueLabel(date)) ? "" : `<small>${escapeHtml(new Intl.DateTimeFormat("es-CO", { weekday: "long", day: "numeric", month: "long" }).format(new Date(`${date}T12:00:00`)))}</small>`}</h4><div class="task-group-list">${items.join("")}</div></section>`,
    )
    .join("");
  if (recurring.length)
    timeline += `<section class="timeline-day timeline-extra"><h4 class="timeline-date"><span class="timeline-dot" aria-hidden="true">↻</span>Recurrentes</h4><div class="task-group-list">${sortTasks(recurring).map(taskRow).join("")}</div></section>`;
  if (undated.length)
    timeline += `<section class="timeline-day timeline-extra"><h4 class="timeline-date"><span class="timeline-dot" aria-hidden="true"></span>Sin fecha</h4><div class="task-group-list">${sortTasks(undated).map(taskRow).join("")}</div></section>`;
  document.querySelector("#project-event-list").innerHTML =
    timeline ||
    '<div class="empty-state">Agrega objetivos, reuniones, entregas o tareas con fecha para verlos aquí en orden.</div>';
  document.querySelector("#project-log-list").innerHTML = logs.length
    ? logs
        .slice()
        .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
        .map(
          (item) =>
            `<article class="project-log-entry"><div><time>${escapeHtml(projectDateLabel(item.date))}${item.author ? ` · Registró ${escapeHtml(item.author)}` : ""}</time><button class="item-delete" data-delete-project-log="${item.id}" aria-label="Eliminar nota">×</button></div><h4>${escapeHtml(item.title)}</h4><p>${escapeHtml(item.body)}</p></article>`,
        )
        .join("")
    : '<div class="empty-state">La bitácora está lista para guardar acuerdos, decisiones y aprendizajes.</div>';
  document.querySelectorAll("[data-delete-project-event]").forEach((el) =>
    el.addEventListener("click", () => {
      data.events = data.events.filter((item) => item.id !== el.dataset.deleteProjectEvent);
      saveProjectData();
    }),
  );
  document.querySelectorAll("[data-delete-project-log]").forEach((el) =>
    el.addEventListener("click", () => {
      if (!window.confirm("¿Eliminar esta nota de la bitácora?")) return;
      data.logs = data.logs.filter((item) => item.id !== el.dataset.deleteProjectLog);
      saveProjectData();
    }),
  );
  if (taskSheetState?.projectId === project.id && taskSheetState.taskId)
    renderSheetSubtasks();
}

// ——— Hojas (ventanas que suben desde abajo en el celular) ———
// Abrir una hoja agrega un paso al historial, así el botón Atrás del celular la cierra sin salir de la pantalla.
let skipNextPop = false;
function openSheet(dialog) {
  if (!dialog.open) dialog.showModal();
  document.body.classList.add("sheet-open");
  history.pushState({ ...(history.state || {}), hash: location.hash || "#inicio", sheet: true }, "", location.hash || "#inicio");
}
function closeSheet(dialog, fromHistory = false) {
  if (dialog.open) dialog.close();
  document.body.classList.remove("sheet-open");
  if (dialog.id === "task-sheet") taskSheetState = null;
  if (!fromHistory && history.state?.sheet) {
    skipNextPop = true;
    history.back();
  }
}
document.querySelectorAll("dialog.sheet").forEach((dialog) => {
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeSheet(dialog);
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog || event.target.closest("[data-close-sheet]")) closeSheet(dialog);
  });
});

// ——— Hoja de tarea: crear y editar ———
let sheetSubtasks = [];
let sheetDeletedSubtasks = new Set();
function radioValue(name) {
  return document.querySelector(`#task-sheet input[name="${name}"]:checked`)?.value || "";
}
function setRadio(name, value) {
  document.querySelectorAll(`#task-sheet input[name="${name}"]`).forEach((input) => {
    input.checked = input.value === value;
  });
}
function syncWhenPanels() {
  const when = radioValue("task-when");
  document.querySelectorAll("#task-sheet [data-when]").forEach((panel) => {
    panel.hidden = panel.dataset.when !== when;
  });
}
function openTaskSheet(projectId, taskId) {
  const project = projects.find((item) => item.id === projectId);
  if (!project) return;
  const task = taskId ? (projectData(projectId).tasks || []).find((item) => item.id === taskId) : null;
  if (taskId && !task) return;
  taskSheetState = { projectId, taskId: task ? task.id : null };
  const dialog = document.querySelector("#task-sheet"),
    repeat = task ? taskRepeat(task) : "",
    due = task ? taskDue(task) : "";
  document.querySelector("#task-sheet-project").textContent = project.title;
  document.querySelector("#task-sheet-title").textContent = task ? "Editar tarea" : "Nueva tarea";
  document.querySelector("#task-save").textContent = task ? "Guardar cambios" : "Agregar tarea";
  document.querySelector("#task-delete").hidden = !task;
  document.querySelector("#project-task-title").value = task?.title || "";
  const defaultOwner = task ? task.owner || "Por definir" : taskOwnerFilter !== "todos" ? taskOwnerFilter : lastTaskOwner;
  const ownerNames = [...new Set([...householdMembers.map((m) => m.name), "Por definir", defaultOwner])];
  document.querySelector("#task-owner-choices").innerHTML = ownerNames
    .map(
      (name) =>
        `<label class="choice"><input type="radio" name="task-owner" value="${escapeHtml(name)}" ${name === defaultOwner ? "checked" : ""}><span>${name === "Por definir" ? "" : `<span class="mini-avatar ${avatarTone(name)}">${escapeHtml(name.slice(0, 1).toUpperCase())}</span>`}${escapeHtml(name)}</span></label>`,
    )
    .join("");
  setRadio("task-when", repeat ? "repeat" : due ? "date" : "none");
  setRadio("task-repeat", repeat || "weekly");
  document.querySelector("#task-due-date").value = !repeat ? due : "";
  document.querySelector("#task-repeat-until").value = repeat ? due : "";
  document.querySelector("#task-status-field").hidden = !task;
  document.querySelector("#task-status-choices").innerHTML = TASK_STATUSES.map(
    (status, index) =>
      `<label class="choice status-choice status-${index}"><input type="radio" name="task-status" value="${status}" ${status === (task?.status || "Por hacer") ? "checked" : ""}><span>${status}</span></label>`,
  ).join("");
  sheetSubtasks = (task?.subtasks || []).map((item) => ({ ...item }));
  sheetDeletedSubtasks = new Set();
  document.querySelector("#task-subtask-input").value = "";
  syncWhenPanels();
  renderSheetSubtasks();
  openSheet(dialog);
  if (!task) setTimeout(() => document.querySelector("#project-task-title").focus(), 60);
}
function renderSheetSubtasks() {
  const list = document.querySelector("#task-sheet-subtasks");
  list.innerHTML = sheetSubtasks.length
    ? sheetSubtasks
        .map(
          (item) =>
            `<div class="sheet-subtask ${item.done ? "is-done" : ""}"><label><input type="checkbox" data-sheet-subtask-done="${escapeHtml(item.id)}" ${item.done ? "checked" : ""}><span>${escapeHtml(item.title)}</span></label><button type="button" class="item-delete" data-sheet-subtask-delete="${escapeHtml(item.id)}" aria-label="Quitar paso">×</button></div>`,
        )
        .join("")
    : '<p class="field-hint">Opcional: divide la tarea en pasos pequeños.</p>';
}
function addSheetSubtask() {
  const input = document.querySelector("#task-subtask-input"),
    title = input.value.trim();
  if (!title) return;
  sheetSubtasks.push({ id: newItemId(), title, owner: radioValue("task-owner") || "Paula", done: false });
  input.value = "";
  renderSheetSubtasks();
  input.focus();
}
document.querySelector("#task-subtask-add").addEventListener("click", addSheetSubtask);
document.querySelector("#task-subtask-input").addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    addSheetSubtask();
  }
});
document.querySelector("#task-sheet-subtasks").addEventListener("change", (event) => {
  const id = event.target.dataset.sheetSubtaskDone;
  if (!id) return;
  sheetSubtasks = sheetSubtasks.map((item) => (item.id === id ? { ...item, done: event.target.checked } : item));
  renderSheetSubtasks();
});
document.querySelector("#task-sheet-subtasks").addEventListener("click", (event) => {
  const id = event.target.closest("[data-sheet-subtask-delete]")?.dataset.sheetSubtaskDelete;
  if (!id) return;
  sheetSubtasks = sheetSubtasks.filter((item) => item.id !== id);
  sheetDeletedSubtasks.add(id);
  renderSheetSubtasks();
});
document.querySelectorAll('#task-sheet input[name="task-when"]').forEach((input) =>
  input.addEventListener("change", () => {
    syncWhenPanels();
    if (radioValue("task-when") === "date" && !document.querySelector("#task-due-date").value)
      document.querySelector("#task-due-date").value = localDateKey();
  }),
);
document.querySelectorAll("[data-quick-date]").forEach((button) =>
  button.addEventListener("click", () => {
    document.querySelector("#task-due-date").value = addDays(localDateKey(), Number(button.dataset.quickDate));
  }),
);
document.querySelector("#project-task-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const state = taskSheetState || { projectId: selectedProjectId, taskId: null };
  if (!state.projectId) return;
  const title = document.querySelector("#project-task-title").value.trim();
  if (!title) {
    document.querySelector("#project-task-title").focus();
    return showToast("Escribe el nombre de la tarea");
  }
  const owner = radioValue("task-owner") || lastTaskOwner,
    when = radioValue("task-when") || "none",
    repeat = when === "repeat" ? radioValue("task-repeat") || "weekly" : "",
    endDate =
      when === "date"
        ? document.querySelector("#task-due-date").value
        : when === "repeat"
          ? document.querySelector("#task-repeat-until").value
          : "";
  if (when === "date" && !endDate) return showToast("Elige la fecha límite");
  lastTaskOwner = owner;
  const data = projectData(state.projectId);
  data.tasks ||= [];
  if (!state.taskId) {
    data.tasks.push({
      id: newItemId(),
      title,
      owner,
      status: "Por hacer",
      startDate: "",
      endDate,
      repeat,
      weekly: repeat === "weekly",
      subtasks: sheetSubtasks,
    });
    showToast("Tarea agregada");
  } else {
    // Se parte de la versión guardada para no borrar pasos que la otra persona haya agregado mientras tanto.
    const edited = new Map(sheetSubtasks.map((item) => [item.id, item]));
    data.tasks = data.tasks.map((task) => {
      if (task.id !== state.taskId) return task;
      const stored = task.subtasks || [],
        storedIds = new Set(stored.map((item) => item.id));
      const subtasks = [
        ...stored.filter((item) => !sheetDeletedSubtasks.has(item.id)).map((item) => (edited.has(item.id) ? { ...item, ...edited.get(item.id) } : item)),
        ...sheetSubtasks.filter((item) => !storedIds.has(item.id)),
      ];
      const next = {
        ...task,
        title,
        owner,
        status: radioValue("task-status") || task.status || "Por hacer",
        endDate,
        repeat,
        weekly: repeat === "weekly",
        subtasks,
      };
      if ("dueDate" in task) next.dueDate = endDate;
      return next;
    });
    showToast("Cambios guardados");
  }
  write(STORAGE.projectDetails, projectDetails);
  closeSheet(document.querySelector("#task-sheet"));
  event.target.reset();
  renderTaskViews();
});
document.querySelector("#task-delete").addEventListener("click", () => {
  const state = taskSheetState;
  if (!state?.taskId) return;
  const data = projectData(state.projectId),
    task = (data.tasks || []).find((item) => item.id === state.taskId);
  if (!task || !window.confirm(`¿Eliminar la tarea “${task.title}”?`)) return;
  data.tasks = data.tasks.filter((item) => item.id !== state.taskId);
  write(STORAGE.projectDetails, projectDetails);
  closeSheet(document.querySelector("#task-sheet"));
  renderTaskViews();
  showToast("Tarea eliminada");
});
document.querySelector("#open-task-sheet").addEventListener("click", () => openTaskSheet(selectedProjectId, null));
document.querySelector("#open-copy-sheet").addEventListener("click", () => {
  const options = projects.filter(
    (project) => project.id !== selectedProjectId && (projectDetails[project.id]?.tasks || []).some((task) => task && task.id),
  );
  if (!options.length) return showToast("No hay otros proyectos con tareas para copiar");
  document.querySelector("#copy-source").innerHTML = options
    .map((project) => `<option value="${escapeHtml(project.id)}">${escapeHtml(project.title)} · ${(projectDetails[project.id]?.tasks || []).length} tareas</option>`)
    .join("");
  document.querySelector("#copy-target-name").textContent = projects.find((project) => project.id === selectedProjectId)?.title || "";
  openSheet(document.querySelector("#copy-sheet"));
});
document.querySelector("#copy-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const added = copyProjectTasks(document.querySelector("#copy-source").value, selectedProjectId);
  closeSheet(document.querySelector("#copy-sheet"));
  renderTaskViews();
  showToast(added ? `${added} tarea${added > 1 ? "s" : ""} copiada${added > 1 ? "s" : ""}` : "Ya estaban todas las tareas");
});

// ——— Tareas de proyectos en Mi día y en Inicio ———
function renderDayTasks() {
  const box = document.querySelector("#day-project-tasks");
  if (!box) return;
  const today = localDateKey(),
    items = tasksForDate(plannerPersonId, plannerDate),
    pending = items.filter(({ task }) => !taskIsChecked(task)).length,
    soon = plannerDate === today
      ? tasksForPerson(plannerPersonId).filter(({ task }) => !taskRepeat(task) && task.status !== "Hecha" && taskDue(task) > today && taskDue(task) <= addDays(today, 7)).length
      : 0,
    sorted = items.slice().sort((a, b) => Number(taskIsChecked(a.task)) - Number(taskIsChecked(b.task)) || (taskDue(a.task) || "9999").localeCompare(taskDue(b.task) || "9999")),
    sections = [
      ["once", "Con fecha", ""],
      ["daily", "Diarias", "↻"],
      ["weekly", "Semanales", "↻"],
      ["monthly", "Mensuales", "↻"],
    ]
      .map(([kind, label, icon]) => {
        const list = sorted.filter(({ task }) => (taskRepeat(task) || "once") === kind);
        if (!list.length) return "";
        const left = list.filter(({ task }) => !taskIsChecked(task)).length;
        return `<section class="day-task-section section-${kind}"><h4>${icon ? `<span>${icon}</span>` : ""}${label}<small>${left ? `${left} por hacer` : "listas ✓"}</small></h4><div class="task-group-list">${list.map(({ task, projectId }) => taskItemHtml(task, projectId, { showProject: true, withStatus: false })).join("")}</div></section>`;
      })
      .join("");
  box.innerHTML = `<div class="planner-section-title"><span class="planner-icon project-task-icon">◈</span><div><h3>Tareas de proyectos</h3><p>${items.length ? `${pending ? `${pending} por hacer` : "Todo listo"}${plannerDate === today ? " hoy" : " en esta fecha"}${soon ? ` · ${soon} más en los próximos 7 días` : ""}` : plannerDate === today ? `Nada pendiente para hoy${soon ? ` · ${soon} en los próximos 7 días` : ""}` : "Nada con fecha para este día"} · solo proyectos activos</p></div></div>${sections}`;
}
function renderHomeToday() {
  const box = document.querySelector("#home-today");
  if (!box) return;
  const today = localDateKey(),
    items = tasksForDate("equipo", today),
    open = items.filter(({ task }) => !taskIsChecked(task)),
    overdue = open.filter(({ task }) => !taskRepeat(task) && taskDue(task) < today).length,
    shown = open
      .slice()
      .sort((a, b) => (taskDue(a.task) || "9999").localeCompare(taskDue(b.task) || "9999"))
      .slice(0, 4);
  box.innerHTML = `<div class="home-today-head"><div><p class="eyebrow">PARA HOY</p><h2>${open.length ? `${open.length} tarea${open.length > 1 ? "s" : ""} por hacer` : items.length ? "¡Todo listo por hoy! ✓" : "Un día tranquilo"}</h2>${overdue ? `<p class="text-alert">${overdue} vencida${overdue > 1 ? "s" : ""}</p>` : ""}</div><button class="text-button" data-go="mi-dia">Ver mi día <span>→</span></button></div>${shown.length ? `<div class="task-group-list">${shown.map(({ task, projectId }) => taskItemHtml(task, projectId, { showProject: true, withStatus: false })).join("")}</div>${open.length > shown.length ? `<p class="home-today-more">y ${open.length - shown.length} más en Mi día</p>` : ""}` : `<p class="home-today-empty">${items.length ? "Ya marcaron todo lo de hoy." : "No hay tareas con fecha para hoy ni recurrentes pendientes."}</p>`}`;
  box.querySelector("[data-go]")?.addEventListener("click", () => setView("mi-dia"));
}
document.querySelector("#open-project-sheet").addEventListener("click", () => {
  openSheet(document.querySelector("#project-sheet"));
  setTimeout(() => document.querySelector("#new-project-title").focus(), 60);
});
document.querySelector("#back-to-projects").addEventListener("click", () => {
  if (history.state?.hash?.startsWith("#proyecto/") && history.length > 1)
    history.back();
  else closeProjectDetail();
});
document
  .querySelectorAll("[data-project-tab]")
  .forEach((button) =>
    button.addEventListener("click", () =>
      setProjectTab(button.dataset.projectTab),
    ),
  );
document
  .querySelector("#project-event-form")
  .addEventListener("submit", (event) => {
    event.preventDefault();
    const data = projectData();
    data.events.push({
      id: newItemId(),
      title: document.querySelector("#project-event-title").value.trim(),
      date: document.querySelector("#project-event-date").value,
      type: document.querySelector("#project-event-type").value,
      owner: document.querySelector("#project-event-owner").value,
      description: document
        .querySelector("#project-event-description")
        .value.trim(),
    });
    event.target.reset();
    document.querySelector("#project-event-date").value = localDateKey();
    saveProjectData();
  });
document
  .querySelector("#project-log-form")
  .addEventListener("submit", (event) => {
    event.preventDefault();
    const data = projectData();
    data.logs.push({
      id: newItemId(),
      title: document.querySelector("#project-log-title").value.trim(),
      date: document.querySelector("#project-log-date").value,
      body: document.querySelector("#project-log-body").value.trim(),
      author: householdName(plannerPersonId),
    });
    event.target.reset();
    document.querySelector("#project-log-date").value = localDateKey();
    saveProjectData();
  });
document.querySelector("#project-event-date").value = localDateKey();
document.querySelector("#project-log-date").value = localDateKey();
function emptyPlan() {
  return {
    priorities: [
      { text: "", done: false },
      { text: "", done: false },
      { text: "", done: false },
    ],
    tasks: [],
    note: "",
  };
}
function normalizePlan(plan = {}) {
  return {
    ...emptyPlan(),
    ...plan,
    priorities: (plan.priorities || emptyPlan().priorities).map((item) =>
      typeof item === "string"
        ? { text: item, done: false }
        : { text: item?.text || "", done: Boolean(item?.done) },
    ),
    tasks: plan.tasks || [],
  };
}
function planKey(date = plannerDate, personId = plannerPersonId) {
  return `${date}::${personId}`;
}
function getPlan(date = plannerDate, personId = plannerPersonId) {
  return normalizePlan(read(STORAGE.plans, {})[planKey(date, personId)] || {});
}
function savePlan(date, plan, personId = plannerPersonId) {
  const plans = read(STORAGE.plans, {});
  plans[planKey(date, personId)] = {
    ...normalizePlan(plan),
    ownerId: personId,
  };
  write(STORAGE.plans, plans);
  renderCalendar();
  renderWeeklyReview();
}
function newItemId() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : String(Date.now() + Math.random());
}
function renderPlanner() {
  if (!householdMembers.some((member) => member.id === plannerPersonId))
    plannerPersonId = "equipo";
  renderHousehold();
  renderDayTasks();
  const plan = getPlan();
  document.querySelector("#planner-date").value = plannerDate;
  document.querySelector("#priority-inputs").innerHTML = plan.priorities
    .map(
      (item, index) =>
        `<label class="priority-input"><span>0${index + 1}</span><input data-priority="${index}" value="${escapeHtml(item.text)}" placeholder="Lo más importante" maxlength="90" aria-label="Prioridad ${index + 1}"><input class="priority-done" type="checkbox" data-priority-done="${index}" ${item.done ? "checked" : ""} aria-label="Marcar prioridad ${index + 1} cumplida"></label>`,
    )
    .join("");
  document.querySelector("#task-list").innerHTML = plan.tasks.length
    ? plan.tasks
        .map(
          (item) =>
            `<div class="plan-item"><input type="checkbox" data-task-done="${item.id}" ${item.done ? "checked" : ""} aria-label="Completar pendiente"><input class="plan-item-copy ${item.done ? "completed" : ""}" data-task-title="${item.id}" value="${escapeHtml(item.title)}" aria-label="Editar pendiente"><button class="plan-item-delete" data-delete-task="${item.id}" aria-label="Quitar pendiente">×</button></div>`,
        )
        .join("")
    : '<div class="planner-empty">Todavía no hay pendientes para esta fecha.</div>';
  document.querySelector("#plan-note").value = plan.note || "";
  document.querySelectorAll("[data-priority]").forEach((input) =>
    input.addEventListener("change", () => {
      const next = getPlan();
      next.priorities[Number(input.dataset.priority)].text = input.value;
      savePlan(plannerDate, next);
    }),
  );
  document.querySelectorAll("[data-priority-done]").forEach((input) =>
    input.addEventListener("change", () => {
      const next = getPlan();
      next.priorities[Number(input.dataset.priorityDone)].done = input.checked;
      savePlan(plannerDate, next);
      renderPlanner();
    }),
  );
  document.querySelectorAll("[data-task-title]").forEach((input) =>
    input.addEventListener("change", () => {
      const next = getPlan();
      next.tasks = next.tasks.map((item) =>
        item.id === input.dataset.taskTitle
          ? { ...item, title: input.value }
          : item,
      );
      savePlan(plannerDate, next);
    }),
  );
  document.querySelectorAll("[data-task-done]").forEach((input) =>
    input.addEventListener("change", () => {
      const next = getPlan();
      next.tasks = next.tasks.map((item) =>
        item.id === input.dataset.taskDone
          ? { ...item, done: input.checked }
          : item,
      );
      savePlan(plannerDate, next);
      renderPlanner();
    }),
  );
  document.querySelectorAll("[data-delete-task]").forEach((button) =>
    button.addEventListener("click", () => {
      const next = getPlan();
      next.tasks = next.tasks.filter(
        (item) => item.id !== button.dataset.deleteTask,
      );
      savePlan(plannerDate, next);
      renderPlanner();
    }),
  );
}
function shiftPlannerDate(days) {
  const [year, month, day] = plannerDate.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setDate(date.getDate() + days);
  plannerDate = localDateKey(date);
  renderPlanner();
  renderHabits(plannerDate);
}
document.querySelector("#planner-date").addEventListener("change", (event) => {
  if (event.target.value) {
    plannerDate = event.target.value;
    renderPlanner();
    renderHabits(plannerDate);
  }
});
document
  .querySelector("#previous-day")
  .addEventListener("click", () => shiftPlannerDate(-1));
document
  .querySelector("#next-day")
  .addEventListener("click", () => shiftPlannerDate(1));
document.querySelector("#task-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const title = document.querySelector("#task-title").value.trim();
  if (!title) return showToast("Escribe el pendiente que quieres agregar");
  const plan = getPlan();
  plan.tasks.push({ id: newItemId(), title, done: false });
  savePlan(plannerDate, plan);
  event.target.reset();
  renderPlanner();
});
document.querySelector("#plan-note").addEventListener("change", (event) => {
  const plan = getPlan();
  plan.note = event.target.value;
  savePlan(plannerDate, plan);
});
function startOfWeek(date) {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
}
function shiftDate(date, days) {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  result.setDate(result.getDate() + days);
  return result;
}
function formatShortDate(date) {
  return new Intl.DateTimeFormat("es-CO", {
    day: "numeric",
    month: "short",
  }).format(date);
}
function dateIsPlanned(plan) {
  return (
    plan.priorities.some((item) => item.text.trim()) ||
    plan.tasks.length ||
    plan.note.trim()
  );
}
function renderCalendar() {
  const label = new Intl.DateTimeFormat("es-CO", {
    month: "long",
    year: "numeric",
  }).format(calendarMonth);
  document.querySelector("#calendar-month-label").textContent = label.replace(
    /^./,
    (c) => c.toUpperCase(),
  );
  const first = new Date(
      calendarMonth.getFullYear(),
      calendarMonth.getMonth(),
      1,
    ),
    start = shiftDate(first, -((first.getDay() + 6) % 7)),
    plans = read(STORAGE.plans, {});
  document.querySelector("#calendar-person-label").textContent =
    `Calendario de ${householdName(plannerPersonId)}`;
  document.querySelector("#calendar-grid").innerHTML = Array.from(
    { length: 42 },
    (_, i) => {
      const date = shiftDate(start, i),
        key = localDateKey(date),
        plan = normalizePlan(plans[planKey(key)] || {});
      return `<button class="calendar-day ${date.getMonth() !== calendarMonth.getMonth() ? "outside" : ""} ${key === localDateKey() ? "today" : ""} ${key === plannerDate ? "selected" : ""}" data-calendar-date="${key}"><span>${date.getDate()}</span>${dateIsPlanned(plan) ? '<i aria-label="Tiene un plan"></i>' : ""}</button>`;
    },
  ).join("");
  document.querySelectorAll("[data-calendar-date]").forEach((button) =>
    button.addEventListener("click", () => {
      plannerDate = button.dataset.calendarDate;
      renderPlanner();
      renderHabits(plannerDate);
      setDayView("plan");
    }),
  );
  const upcoming = Object.entries(plans)
    .filter(
      ([key, raw]) =>
        key.endsWith(`::${plannerPersonId}`) &&
        key.slice(0, 10) >= localDateKey() &&
        normalizePlan(raw).tasks.some((task) => !task.done),
    )
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, 8);
  document.querySelector("#upcoming-list").innerHTML = upcoming.length
    ? upcoming
        .map(([key, raw]) => {
          const date = key.slice(0, 10),
            plan = normalizePlan(raw);
          return `<article class="upcoming-day"><button data-open-date="${date}"><time>${new Intl.DateTimeFormat("es-CO", { weekday: "short", day: "numeric", month: "short" }).format(new Date(`${date}T12:00:00`))}</time><span>${plan.tasks.filter((task) => !task.done).length} pendiente(s)</span></button><ul>${plan.tasks
            .filter((task) => !task.done)
            .map((task) => `<li>${escapeHtml(task.title)}</li>`)
            .join("")}</ul></article>`;
        })
        .join("")
    : '<div class="empty-state">No hay tareas pendientes con fecha próxima.</div>';
  document.querySelectorAll("[data-open-date]").forEach((button) =>
    button.addEventListener("click", () => {
      plannerDate = button.dataset.openDate;
      renderPlanner();
      renderHabits(plannerDate);
      setDayView("plan");
    }),
  );
}
function renderWeeklyReview() {
  const days = Array.from({ length: 7 }, (_, i) =>
      shiftDate(reviewWeekStart, i),
    ),
    plans = read(STORAGE.plans, {}),
    habits = read(STORAGE.habits, {}),
    end = days[6];
  document.querySelector("#review-range").textContent =
    `${formatShortDate(days[0])} – ${formatShortDate(end)}`;
  const week = days.map((date) => {
    const key = localDateKey(date);
    return {
      date,
      key,
      people: orderedMembers().map((member) => {
        const plan = normalizePlan(plans[planKey(key, member.id)] || {}),
          dayHabits = habits[key]?.[member.id] || {},
          list = habitList(member.id),
          priorities = plan.priorities.filter((item) => item.text.trim()),
          openTasks = plan.tasks.filter((item) => !item.done);
        return { member, plan, dayHabits, list, priorities, openTasks };
      }),
    };
  });
  document.querySelector("#review-summary").innerHTML = orderedMembers()
    .filter((member) => member.kind !== "team" || habitList(member.id).length)
    .map((member) => {
      const list = habitList(member.id),
        done = days.reduce(
          (sum, date) =>
            sum +
            list.filter(
              (item) => habits[localDateKey(date)]?.[member.id]?.[item.id],
            ).length,
          0,
        ),
        target = list.length * 7;
      return `<article><strong>${done}/${target}</strong><span>${escapeHtml(member.name)} · hábitos cumplidos en la semana</span></article>`;
    })
    .join("");
  document.querySelector("#review-days").innerHTML = week
    .map(
      ({ date, key, people }) =>
        `<article class="review-day"><div class="review-day-heading"><span><strong>${new Intl.DateTimeFormat("es-CO", { weekday: "long" }).format(date)}</strong><small>${formatShortDate(date)}</small></span></div>${people
          .map(({ member, plan, dayHabits, list, priorities, openTasks }) => {
            const checked = list.filter((item) => dayHabits[item.id]).length;
            return `<section class="review-person"><button class="review-person-heading" data-review-date="${key}" data-review-person="${member.id}"><strong>${escapeHtml(member.name)}</strong><span class="review-tally">${list.length ? `${checked}/${list.length} no negociables` : ""}${priorities.length ? ` · ${priorities.filter((item) => item.done).length}/${priorities.length} prioridades` : ""}${openTasks.length ? ` · ${openTasks.length} pendientes` : ""}</span><span>Ver plan →</span></button>${priorities.length ? `<div class="review-list"><b>Prioridades</b>${priorities.map((item) => `<p class="${item.done ? "review-done" : ""}">${item.done ? "✓" : "○"} ${escapeHtml(item.text)}</p>`).join("")}</div>` : ""}${openTasks.length ? `<div class="review-list"><b>Pendientes abiertos</b>${openTasks.map((item) => `<p>• ${escapeHtml(item.title)}</p>`).join("")}</div>` : plan.tasks.length ? '<div class="review-list"><b>Todos los pendientes quedaron listos</b></div>' : ""}</section>`;
          })
          .join("")}</article>`,
    )
    .join("");
  document.querySelectorAll("[data-review-date]").forEach((button) =>
    button.addEventListener("click", () => {
      plannerDate = button.dataset.reviewDate;
      plannerPersonId = button.dataset.reviewPerson;
      renderPlanner();
      renderHabits(plannerDate);
      setDayView("plan");
    }),
  );
  document.querySelector("#review-note").value =
    read(STORAGE.reviews, {})[localDateKey(reviewWeekStart)] || "";
}
function saveReviewNote() {
  const reviews = read(STORAGE.reviews, {});
  reviews[localDateKey(reviewWeekStart)] =
    document.querySelector("#review-note").value;
  write(STORAGE.reviews, reviews);
}
function setDayView(view) {
  document
    .querySelectorAll(".day-panel")
    .forEach((panel) =>
      panel.classList.toggle("active", panel.id === `day-panel-${view}`),
    );
  document
    .querySelectorAll(".day-tab")
    .forEach((tab) =>
      tab.classList.toggle("active", tab.dataset.dayView === view),
    );
  if (view === "calendar") renderCalendar();
  if (view === "review") renderWeeklyReview();
}
document
  .querySelectorAll(".day-tab")
  .forEach((tab) =>
    tab.addEventListener("click", () => setDayView(tab.dataset.dayView)),
  );
document.querySelector("#previous-month").addEventListener("click", () => {
  calendarMonth = new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth() - 1,
    1,
  );
  renderCalendar();
});
document.querySelector("#next-month").addEventListener("click", () => {
  calendarMonth = new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth() + 1,
    1,
  );
  renderCalendar();
});
document.querySelector("#previous-week").addEventListener("click", () => {
  reviewWeekStart = shiftDate(reviewWeekStart, -7);
  renderWeeklyReview();
});
document.querySelector("#next-week").addEventListener("click", () => {
  reviewWeekStart = shiftDate(reviewWeekStart, 7);
  renderWeeklyReview();
});
document
  .querySelector("#review-note")
  .addEventListener("change", saveReviewNote);
function renderNotes() {
  const notes = read(STORAGE.notes, []);
  document.querySelector("#journal-entries").innerHTML = notes.length
    ? notes
        .map(
          (n) =>
            `<article class="journal-entry"><button class="delete-entry" data-delete-note="${n.id}" aria-label="Eliminar nota">×</button><time>${escapeHtml(n.date)}</time><h3>${escapeHtml(n.title || "Nota sin título")}</h3><p>${escapeHtml(n.body)}</p></article>`,
        )
        .join("")
    : '<div class="empty-state">Tus ideas y acuerdos aparecerán aquí.<br>Cuando quieras, escribe la primera nota.</div>';
  document.querySelectorAll("[data-delete-note]").forEach((btn) =>
    btn.addEventListener("click", () => {
      write(
        STORAGE.notes,
        read(STORAGE.notes, []).filter((n) => n.id !== btn.dataset.deleteNote),
      );
      renderNotes();
      showToast("Nota eliminada");
    }),
  );
}
function setView(view, push = true) {
  if (!document.querySelector(`#view-${view}`)) view = "inicio";
  if ((push || view !== "proyectos") && selectedProjectId)
    closeProjectDetail(false);
  document
    .querySelectorAll(".view")
    .forEach((el) => el.classList.toggle("active", el.id === `view-${view}`));
  document
    .querySelectorAll(".nav-link")
    .forEach((el) => el.classList.toggle("active", el.dataset.view === view));
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (push) navigateTo(`#${view}`);
}
// Navegación con el botón Atrás del navegador o del celular: cada pantalla tiene su dirección (#inicio, #proyectos, #proyecto/ID, #mi-dia, #bitacora).
function navigateTo(hash) {
  if (location.hash !== hash) history.pushState({ hash }, "", hash);
}
function routeFromHash() {
  const hash = location.hash || "#inicio";
  const project = hash.match(/^#proyecto\/(.+)$/);
  if (
    project &&
    projects.some((p) => p.id === decodeURIComponent(project[1]))
  ) {
    openProject(decodeURIComponent(project[1]), false);
    return;
  }
  if (selectedProjectId) closeProjectDetail(false);
  setView(hash.slice(1) || "inicio", false);
}
window.addEventListener("popstate", () => {
  if (skipNextPop) {
    skipNextPop = false;
    return;
  }
  const openDialog = document.querySelector("dialog.sheet[open]");
  if (openDialog) {
    closeSheet(openDialog, true);
    return;
  }
  routeFromHash();
});
document
  .querySelectorAll(".nav-link")
  .forEach((btn) =>
    btn.addEventListener("click", () => setView(btn.dataset.view)),
  );
document
  .querySelectorAll("[data-go]")
  .forEach((btn) =>
    btn.addEventListener("click", () => setView(btn.dataset.go)),
  );
document.querySelectorAll("[data-filter]").forEach((btn) =>
  btn.addEventListener("click", () => {
    activeFilter = btn.dataset.filter;
    document
      .querySelectorAll("[data-filter]")
      .forEach((b) => b.classList.toggle("active", b === btn));
    renderProjects();
  }),
);
document.querySelector("#journal-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const title = document.querySelector("#journal-title").value.trim();
  const body = document.querySelector("#journal-body").value.trim();
  if (!body) {
    showToast("Escribe una nota antes de guardar");
    return;
  }
  const notes = read(STORAGE.notes, []);
  notes.unshift({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    title,
    body,
    date: new Intl.DateTimeFormat("es-CO", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date()),
  });
  write(STORAGE.notes, notes);
  event.target.reset();
  renderNotes();
  showToast("Nota guardada");
});
document.querySelector("#today-label").textContent = dateLabel();
document.querySelector("#project-count").textContent = projects.length;
migrateLegacyData();
householdMembers = read(STORAGE.householdMembers, DEFAULT_MEMBERS);
habitDefinitions = read(STORAGE.habitDefinitions, {
  paula: PAULA_HABITS,
  brainer: [],
  equipo: [],
});
projects = read(STORAGE.projects, PROJECTS);
projectDetails = read(STORAGE.projectDetails, {});
renderHousehold();
renderHabits();
renderHomeProjects();
renderProjects();
renderPlanner();
renderCalendar();
renderWeeklyReview();
renderNotes();
renderDayTasks();
renderHomeToday();
scheduleHabitMove();
history.replaceState(
  { hash: location.hash || "#inicio" },
  "",
  location.hash || "#inicio",
);
routeFromHash();
