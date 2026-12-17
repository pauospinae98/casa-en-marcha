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
  if (!definitions.paula) {
    definitions.paula = PAULA_HABITS;
    changed = true;
  }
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
  const memberOptions = householdMembers
    .map(
      (member) =>
        `<option value="${member.id}" ${member.id === plannerPersonId ? "selected" : ""}>${escapeHtml(member.name)}</option>`,
    )
    .join("");
  const select = document.querySelector("#planner-owner");
  if (select) select.innerHTML = memberOptions;
  const habitOwner = document.querySelector("#habit-owner");
  if (habitOwner) habitOwner.innerHTML = memberOptions;
  const today = localDateKey();
  document.querySelector("#habit-summary").innerHTML = householdMembers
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
          `<article class="project-row"><div class="project-main"><span class="project-icon">${p.icon || "◈"}</span><div><h3>${escapeHtml(p.title)}</h3><p>${escapeHtml(p.description)}</p></div></div><div class="project-meta"><p class="eyebrow">PRÓXIMO PASO</p><input class="editable-next" data-project-next="${p.id}" value="${escapeHtml(p.next || "")}" aria-label="Próximo paso de ${escapeHtml(p.title)}"></div><div class="project-meta owner-meta"><p class="eyebrow">ESTADO · RESPONSABLE</p><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><select class="owner-select" data-project-status="${p.id}" aria-label="Estado de ${escapeHtml(p.title)}">${["En preparación", "Activo", "Inactivo"].map((s) => `<option ${p.status === s ? "selected" : ""}>${s}</option>`).join("")}</select><select class="owner-select" data-project-owner="${p.id}" aria-label="Responsable de ${escapeHtml(p.title)}">${ownerOptions(p.owner)}</select></div></div><div class="project-actions"><button class="button button-light project-open-button" data-open-project="${p.id}">Abrir proyecto →</button><button class="project-delete-button" data-delete-project="${p.id}" aria-label="Eliminar ${escapeHtml(p.title)}">Eliminar</button></div></article>`,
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
    renderProjects();
    renderHomeProjects();
    showToast("Proyecto creado");
  });
function projectData(id = selectedProjectId) {
  projectDetails[id] ||= { tasks: [], events: [], logs: [] };
  return projectDetails[id];
}
function saveProjectData(preserveSubtaskDraft = true) {
  write(STORAGE.projectDetails, projectDetails);
  renderProjectDetail(preserveSubtaskDraft);
}
function openProject(id, push = true) {
  if (!projects.some((p) => p.id === id)) return;
  selectedProjectId = id;
  projectTab = "tasks";
  document.querySelector("#project-list-screen").hidden = true;
  document.querySelector("#project-detail-screen").hidden = false;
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
function renderProjectDetail(preserveSubtaskDraft = true) {
  const screen = document.querySelector("#project-detail-screen");
  if (!screen || !selectedProjectId) return;
  const activeElement = document.activeElement,
    activeSubtaskForm =
      preserveSubtaskDraft &&
      activeElement?.closest?.("form[data-add-subtask]"),
    subtaskDraft =
      activeSubtaskForm &&
      activeElement === activeSubtaskForm.querySelector("input")
        ? {
            taskId: activeSubtaskForm.dataset.addSubtask,
            value: activeElement.value,
            start: activeElement.selectionStart,
            end: activeElement.selectionEnd,
          }
        : null;
  const project = projects.find((item) => item.id === selectedProjectId);
  if (!project) {
    closeProjectDetail();
    return;
  }
  const data = projectData(),
    tasks = data.tasks || [],
    events = data.events || [],
    logs = data.logs || [],
    done = tasks.filter((task) => task.status === "Hecha").length,
    open = tasks.length - done;
  const upcoming = [
    ...events.map((item) => ({
      date: item.date,
      title: item.title,
      type: item.type,
    })),
    ...tasks
      .filter(
        (item) =>
          item.status !== "Hecha" &&
          (item.endDate || item.dueDate || item.startDate),
      )
      .map((item) => ({
        date: item.endDate || item.dueDate || item.startDate,
        title: item.title,
        type: "Tarea",
      })),
  ]
    .filter((item) => item.date >= localDateKey())
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  document.querySelector("#project-overview").innerHTML =
    `<article><strong>${tasks.length}</strong><span>tareas</span></article><article><strong>${done}</strong><span>completadas</span></article><article><strong>${open}</strong><span>por resolver</span></article><article class="next-deadline"><strong>${upcoming ? escapeHtml(projectDateLabel(upcoming.date)) : "—"}</strong><span>${upcoming ? `Próxima fecha · ${escapeHtml(upcoming.title)}` : "Sin fechas próximas"}</span></article>`;
  const taskOwnerSelect = document.querySelector("#project-task-owner"),
    selectedTaskOwner = taskOwnerSelect.value || "Paula";
  taskOwnerSelect.innerHTML = ownerOptions(selectedTaskOwner, false);
  document.querySelector("#project-event-owner").innerHTML = ownerOptions(
    "Paula",
    false,
  );
  document.querySelector("#project-task-list").innerHTML = tasks.length
    ? tasks
        .slice()
        .sort((a, b) =>
          (a.startDate || a.endDate || a.dueDate || "9999").localeCompare(
            b.startDate || b.endDate || b.dueDate || "9999",
          ),
        )
        .map((task) => {
          const subtasks = task.subtasks || [],
            isExpanded =
              expandedTaskIds.has(task.id) ||
              (!collapsedTaskIds.has(task.id) && subtasks.length > 0),
            subtasksDone = subtasks.filter((item) => item.done).length,
            subtaskAction = isExpanded
              ? "Ocultar subtareas"
              : subtasks.length
                ? `Ver subtareas · ${subtasksDone}/${subtasks.length}`
                : "＋ Agregar subtareas";
          return `<article class="project-task-card"><div class="project-task-row"><div class="task-title-field"><div class="task-title-head"><span>Tarea</span><button type="button" class="subtask-toggle" data-toggle-subtasks="${task.id}" aria-expanded="${isExpanded}">${subtaskAction}</button><label class="weekly-task-toggle" title="Incluir en el checklist semanal"><input type="checkbox" data-task-weekly="${task.id}" ${task.weekly ? "checked" : ""}><span>Semanal</span></label></div><input class="task-edit-title" data-task-title="${task.id}" value="${escapeHtml(task.title)}" aria-label="Editar nombre de tarea"></div><label class="task-date-field"><span>Responsable</span><select data-task-owner="${task.id}" aria-label="Responsable de ${escapeHtml(task.title)}">${ownerOptions(task.owner)}</select></label><label class="task-date-field"><span>Estado</span><select data-task-status="${task.id}" aria-label="Estado de ${escapeHtml(task.title)}">${["Por hacer", "En curso", "Hecha", "En espera"].map((status) => `<option ${status === task.status ? "selected" : ""}>${status}</option>`).join("")}</select></label><button class="item-delete" data-delete-project-task="${task.id}" aria-label="Eliminar tarea">×</button></div><div class="project-task-subtasks" data-task-subtasks="${task.id}" ${isExpanded ? "" : "hidden"}><form class="subtask-form" data-add-subtask="${task.id}"><input placeholder="Escribe un paso pequeño" maxlength="120" aria-label="Nueva subtarea" required><select aria-label="Responsable del paso">${ownerOptions(task.owner, false)}</select><button type="submit" class="button button-light">Agregar paso ＋</button></form><div class="subtask-list">${subtasks.length ? subtasks.map((subtask) => `<div class="subtask-row"><input type="checkbox" data-subtask-done="${task.id}" data-subtask-id="${subtask.id}" ${subtask.done ? "checked" : ""} aria-label="Marcar subtarea como hecha"><span class="${subtask.done ? "subtask-done" : ""}">${escapeHtml(subtask.title)}</span><select data-subtask-owner="${task.id}" data-subtask-id="${subtask.id}" aria-label="Responsable de la subtarea">${ownerOptions(subtask.owner || task.owner, false)}</select><button type="button" class="item-delete" data-delete-subtask="${task.id}" data-subtask-id="${subtask.id}" aria-label="Eliminar subtarea">×</button></div>`).join("") : '<p class="subtask-empty">Aún no hay pasos. Escribe el primero arriba.</p>'}</div></div></article>`;
        })
        .join("")
    : '<div class="empty-state">Aún no hay tareas. Agrega la primera acción de este proyecto.</div>';
  const weekInfo = projectWeekInfo(),
    weeklyTasks = tasks.filter((task) => task.weekly),
    weeklyCompleted = weeklyTasks.filter(
      (task) => task.weeklyChecks?.[weekInfo.key],
    ).length;
  document.querySelector("#project-weekly-checklist").innerHTML =
    `<section class="weekly-project-checklist"><div class="weekly-project-heading"><div><p class="eyebrow">RUTINA DEL PROYECTO</p><h4>Checklist semanal</h4><p>Semana ${escapeHtml(weekInfo.label)} · ${weeklyCompleted} de ${weeklyTasks.length} completadas</p></div></div>${weeklyTasks.length ? `<div class="weekly-project-list">${weeklyTasks.map((task) => `<label class="weekly-project-item"><input type="checkbox" data-weekly-check="${task.id}" data-weekly-week="${weekInfo.key}" ${task.weeklyChecks?.[weekInfo.key] ? "checked" : ""}><span class="${task.weeklyChecks?.[weekInfo.key] ? "is-done" : ""}">${escapeHtml(task.title)}</span><small>${escapeHtml(task.owner || "Sin responsable")}</small></label>`).join("")}</div>` : '<p class="weekly-project-empty">Marca “Semanal” en las tareas recurrentes para armar este checklist.</p>'}</section>`;
  const schedule = [
    ...events.map((item) => ({ ...item, scheduleKind: "event" })),
    ...tasks.map((item) => ({
      ...item,
      date: item.endDate || item.dueDate || item.startDate || "",
      type: `Tarea · ${item.status}`,
      description: "",
      subtasks: item.subtasks || [],
      scheduleKind: "task",
    })),
  ].sort((a, b) => {
    if (!a.date && !b.date) return 0;
    if (!a.date) return 1;
    if (!b.date) return -1;
    return a.date.localeCompare(b.date);
  });
  document.querySelector("#project-event-list").innerHTML = schedule.length
    ? schedule
        .map(
          (item) =>
            `<article class="project-calendar-item ${item.scheduleKind === "task" ? "schedule-task" : ""}"><time>${escapeHtml(projectDateLabel(item.date))}</time><span class="event-type ${item.scheduleKind === "task" ? "task-type" : ""}">${escapeHtml(item.type)}</span><div><strong>${escapeHtml(item.title)}</strong>${item.description || item.owner ? `<p>${item.description ? `${escapeHtml(item.description)}${item.owner ? " · " : ""}` : ""}${item.owner ? `Responsable: ${escapeHtml(item.owner)}` : ""}</p>` : ""}${item.scheduleKind === "task" && item.subtasks?.length ? `<ul class="schedule-subtasks">${item.subtasks.map((step) => `<li class="${step.done ? "is-done" : ""}">${step.done ? "✓" : "○"} ${escapeHtml(step.title)}${step.owner ? ` · ${escapeHtml(step.owner)}` : ""}</li>`).join("")}</ul>` : ""}</div>${item.scheduleKind === "event" ? `<button class="item-delete" data-delete-project-event="${item.id}" aria-label="Eliminar evento">×</button>` : '<span class="schedule-marker" aria-hidden="true">✓</span>'}</article>`,
        )
        .join("")
    : '<div class="empty-state">Agrega tareas para verlas aquí, junto con hitos, reuniones, entregas y recordatorios.</div>';
  document.querySelector("#project-log-list").innerHTML = logs.length
    ? logs
        .slice()
        .sort((a, b) => b.date.localeCompare(a.date))
        .map(
          (item) =>
            `<article class="project-log-entry"><div><time>${escapeHtml(projectDateLabel(item.date))}${item.author ? ` · Registró ${escapeHtml(item.author)}` : ""}</time><button class="item-delete" data-delete-project-log="${item.id}" aria-label="Eliminar nota">×</button></div><h4>${escapeHtml(item.title)}</h4><p>${escapeHtml(item.body)}</p></article>`,
        )
        .join("")
    : '<div class="empty-state">La bitácora está lista para guardar acuerdos, decisiones y aprendizajes.</div>';
  document.querySelectorAll("[data-task-weekly]").forEach((input) =>
    input.addEventListener("change", () => {
      const task = data.tasks.find(
        (item) => item.id === input.dataset.taskWeekly,
      );
      if (!task) return;
      task.weekly = input.checked;
      saveProjectData();
    }),
  );
  document.querySelectorAll("[data-weekly-check]").forEach((input) =>
    input.addEventListener("change", () => {
      const task = data.tasks.find(
        (item) => item.id === input.dataset.weeklyCheck,
      );
      if (!task) return;
      task.weeklyChecks ||= {};
      task.weeklyChecks[input.dataset.weeklyWeek] = input.checked;
      saveProjectData();
    }),
  );
  document.querySelectorAll("[data-task-owner]").forEach((el) =>
    el.addEventListener("change", () => {
      data.tasks = data.tasks.map((task) =>
        task.id === el.dataset.taskOwner ? { ...task, owner: el.value } : task,
      );
      saveProjectData();
    }),
  );
  document.querySelectorAll("[data-task-status]").forEach((el) =>
    el.addEventListener("change", () => {
      data.tasks = data.tasks.map((task) =>
        task.id === el.dataset.taskStatus
          ? { ...task, status: el.value }
          : task,
      );
      saveProjectData();
    }),
  );
  document.querySelectorAll("[data-task-title]").forEach((el) =>
    el.addEventListener("change", () => {
      data.tasks = data.tasks.map((task) =>
        task.id === el.dataset.taskTitle
          ? { ...task, title: el.value.trim() || task.title }
          : task,
      );
      saveProjectData();
    }),
  );
  document.querySelectorAll("[data-toggle-subtasks]").forEach((button) =>
    button.addEventListener("click", () => {
      const id = button.dataset.toggleSubtasks;
      const task = data.tasks.find((item) => item.id === id);
      const isOpen =
        expandedTaskIds.has(id) ||
        (!collapsedTaskIds.has(id) && (task?.subtasks || []).length > 0);
      if (isOpen) {
        expandedTaskIds.delete(id);
        collapsedTaskIds.add(id);
      } else {
        collapsedTaskIds.delete(id);
        expandedTaskIds.add(id);
      }
      renderProjectDetail();
    }),
  );
  document.querySelectorAll("[data-add-subtask]").forEach((form) =>
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const taskId = form.dataset.addSubtask,
        input = form.querySelector("input"),
        owner = form.querySelector("select"),
        task = data.tasks.find((item) => item.id === taskId);
      if (!task || !input.value.trim()) return;
      task.subtasks ||= [];
      task.subtasks.push({
        id: newItemId(),
        title: input.value.trim(),
        owner: owner.value,
        done: false,
      });
      expandedTaskIds.add(taskId);
      saveProjectData(false);
    }),
  );
  document.querySelectorAll("[data-subtask-done]").forEach((input) =>
    input.addEventListener("change", () => {
      const task = data.tasks.find(
        (item) => item.id === input.dataset.subtaskDone,
      );
      if (!task) return;
      task.subtasks = (task.subtasks || []).map((subtask) =>
        subtask.id === input.dataset.subtaskId
          ? { ...subtask, done: input.checked }
          : subtask,
      );
      expandedTaskIds.add(task.id);
      saveProjectData();
    }),
  );
  document.querySelectorAll("[data-subtask-owner]").forEach((select) =>
    select.addEventListener("change", () => {
      const task = data.tasks.find(
        (item) => item.id === select.dataset.subtaskOwner,
      );
      if (!task) return;
      task.subtasks = (task.subtasks || []).map((subtask) =>
        subtask.id === select.dataset.subtaskId
          ? { ...subtask, owner: select.value }
          : subtask,
      );
      expandedTaskIds.add(task.id);
      saveProjectData();
    }),
  );
  document.querySelectorAll("[data-delete-subtask]").forEach((button) =>
    button.addEventListener("click", () => {
      const task = data.tasks.find(
        (item) => item.id === button.dataset.deleteSubtask,
      );
      if (!task) return;
      task.subtasks = (task.subtasks || []).filter(
        (subtask) => subtask.id !== button.dataset.subtaskId,
      );
      expandedTaskIds.add(task.id);
      saveProjectData();
    }),
  );
  document.querySelectorAll("[data-delete-project-task]").forEach((el) =>
    el.addEventListener("click", () => {
      data.tasks = data.tasks.filter(
        (task) => task.id !== el.dataset.deleteProjectTask,
      );
      saveProjectData();
    }),
  );
  document.querySelectorAll("[data-delete-project-event]").forEach((el) =>
    el.addEventListener("click", () => {
      data.events = data.events.filter(
        (item) => item.id !== el.dataset.deleteProjectEvent,
      );
      saveProjectData();
    }),
  );
  document.querySelectorAll("[data-delete-project-log]").forEach((el) =>
    el.addEventListener("click", () => {
      data.logs = data.logs.filter(
        (item) => item.id !== el.dataset.deleteProjectLog,
      );
      saveProjectData();
    }),
  );
  if (subtaskDraft) {
    const form = [...document.querySelectorAll("[data-add-subtask]")].find(
        (item) => item.dataset.addSubtask === subtaskDraft.taskId,
      ),
      input = form?.querySelector("input");
    if (input) {
      input.value = subtaskDraft.value;
      input.focus({ preventScroll: true });
      if (subtaskDraft.start !== null)
        input.setSelectionRange(subtaskDraft.start, subtaskDraft.end);
    }
  }
}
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
  .querySelector("#project-task-form")
  .addEventListener("submit", (event) => {
    event.preventDefault();
    const data = projectData(),
      owner = document.querySelector("#project-task-owner").value;
    data.tasks.push({
      id: newItemId(),
      title: document.querySelector("#project-task-title").value.trim(),
      owner,
      status: document.querySelector("#project-task-status").value,
      subtasks: [],
    });
    event.target.reset();
    document.querySelector("#project-task-owner").value = owner;
    saveProjectData();
  });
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
      people: householdMembers.map((member) => {
        const plan = normalizePlan(plans[planKey(key, member.id)] || {}),
          dayHabits = habits[key]?.[member.id] || {},
          list = habitList(member.id),
          priorities = plan.priorities.filter((item) => item.text.trim()),
          openTasks = plan.tasks.filter((item) => !item.done);
        return { member, plan, dayHabits, list, priorities, openTasks };
      }),
    };
  });
  document.querySelector("#review-summary").innerHTML = householdMembers
    .filter((member) => member.kind !== "team")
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
window.addEventListener("popstate", routeFromHash);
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
history.replaceState(
  { hash: location.hash || "#inicio" },
  "",
  location.hash || "#inicio",
);
routeFromHash();
