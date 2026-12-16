// Núcleo de sincronización por registro (sin dependencias). Lo usan firebase-sync.js y las pruebas.
// Cada colección de localStorage se divide en registros independientes (un proyecto, una tarea,
// una subtarea, un no negociable, un plan, una nota…). Los cambios se envían registro por registro
// y campo por campo, nunca reemplazando colecciones completas.

export const STORAGE_FIELDS = {
  'casa-marcha-habits-v1': 'habits',
  'casa-marcha-household-members-v1': 'householdMembers',
  'casa-marcha-habit-definitions-v1': 'habitDefinitions',
  'casa-marcha-projects-v1': 'projects',
  'casa-marcha-project-details-v1': 'projectDetails',
  'casa-marcha-notes-v1': 'notes',
  'casa-marcha-plans-v1': 'plans',
  'casa-marcha-reviews-v1': 'reviews',
};
export const FIELD_KEYS = Object.fromEntries(Object.entries(STORAGE_FIELDS).map(([key, field]) => [field, key]));

// Qué tipos de registro pertenecen a cada colección de la app.
export const FIELD_TYPES = {
  householdMembers: ['member'],
  habitDefinitions: ['habitDef'],
  habits: ['habitCheck'],
  projects: ['project'],
  projectDetails: ['task', 'subtask', 'event', 'log', 'projectExtra'],
  notes: ['note'],
  plans: ['plan', 'planTask'],
  reviews: ['review'],
};
export const TYPE_FIELD = Object.fromEntries(Object.entries(FIELD_TYPES).flatMap(([field, types]) => types.map(type => [type, field])));
// Tipos donde un choque concurrente no merece revisión manual (casillas de hábitos).
export const NO_CONFLICT_TYPES = new Set(['habitCheck']);

export function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().filter(key => value[key] !== undefined).map(key => `${JSON.stringify(key)}:${stable(value[key])}`).join(',')}}`;
  return JSON.stringify(value === undefined ? null : value);
}
export const same = (a, b) => stable(a) === stable(b);
export const clone = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
const isPlain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const enc = key => encodeURIComponent(String(key)).replace(/~/g, '%7E').replace(/\./g, '%2E');
export function docIdFor(type, keys) { return `${type}~${keys.map(enc).join('~')}`; }

function itemId(item, index) { return item && typeof item === 'object' && item.id !== undefined && item.id !== null && item.id !== '' ? String(item.id) : `idx-${index}`; }
function withoutKeys(object, keys) { const copy = {...object}; for (const key of keys) delete copy[key]; return copy; }

// Convierte el valor de una colección en un mapa docId -> {type, k, order, data}.
export function flattenField(field, value) {
  const out = new Map();
  const put = (type, keys, data, order = 0) => out.set(docIdFor(type, keys), {type, k: keys.map(String), order, data: clone(data)});
  if (value === null || value === undefined) return out;
  switch (field) {
    case 'householdMembers': case 'projects': case 'notes': {
      const type = {householdMembers: 'member', projects: 'project', notes: 'note'}[field];
      (Array.isArray(value) ? value : []).forEach((item, index) => { if (item && typeof item === 'object') put(type, [itemId(item, index)], item, index); });
      break;
    }
    case 'habitDefinitions':
      for (const [person, list] of Object.entries(isPlain(value) ? value : {})) (Array.isArray(list) ? list : []).forEach((habit, index) => { if (habit && typeof habit === 'object') put('habitDef', [person, itemId(habit, index)], habit, index); });
      break;
    case 'habits':
      for (const [date, people] of Object.entries(isPlain(value) ? value : {})) for (const [person, checks] of Object.entries(isPlain(people) ? people : {})) for (const [habit, checked] of Object.entries(isPlain(checks) ? checks : {})) put('habitCheck', [date, person, habit], {v: checked});
      break;
    case 'projectDetails':
      for (const [project, detail] of Object.entries(isPlain(value) ? value : {})) {
        if (!isPlain(detail)) continue;
        (Array.isArray(detail.tasks) ? detail.tasks : []).forEach((task, index) => {
          if (!task || typeof task !== 'object') return;
          const taskId = itemId(task, index);
          put('task', [project, taskId], withoutKeys(task, ['subtasks']), index);
          (Array.isArray(task.subtasks) ? task.subtasks : []).forEach((sub, subIndex) => { if (sub && typeof sub === 'object') put('subtask', [project, taskId, itemId(sub, subIndex)], sub, subIndex); });
        });
        for (const kind of ['events', 'logs']) (Array.isArray(detail[kind]) ? detail[kind] : []).forEach((item, index) => { if (item && typeof item === 'object') put(kind === 'events' ? 'event' : 'log', [project, itemId(item, index)], item, index); });
        for (const [key, extra] of Object.entries(detail)) if (!['tasks', 'events', 'logs'].includes(key)) put('projectExtra', [project, key], {v: extra});
      }
      break;
    case 'plans':
      for (const [key, plan] of Object.entries(isPlain(value) ? value : {})) {
        if (!isPlain(plan)) continue;
        put('plan', [key], withoutKeys(plan, ['tasks']));
        (Array.isArray(plan.tasks) ? plan.tasks : []).forEach((task, index) => { if (task && typeof task === 'object') put('planTask', [key, itemId(task, index)], task, index); });
      }
      break;
    case 'reviews':
      for (const [week, text] of Object.entries(isPlain(value) ? value : {})) put('review', [week], {v: text});
      break;
  }
  return out;
}

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.k.at(-1)).localeCompare(String(b.k.at(-1)));

// Reconstruye el valor de una colección a partir de los registros vivos (sin eliminados).
export function unflattenField(field, records) {
  const live = [...records.values()].filter(record => !record.deleted && FIELD_TYPES[field].includes(record.type));
  const of = type => live.filter(record => record.type === type).sort(byOrder);
  switch (field) {
    case 'householdMembers': return of('member').map(record => clone(record.data));
    case 'projects': return of('project').map(record => clone(record.data));
    case 'notes': return of('note').map(record => clone(record.data));
    case 'habitDefinitions': { const out = {}; for (const record of of('habitDef')) (out[record.k[0]] ||= []).push(clone(record.data)); return out; }
    case 'habits': { const out = {}; for (const record of of('habitCheck')) { const [date, person, habit] = record.k; ((out[date] ||= {})[person] ||= {})[habit] = record.data?.v; } return out; }
    case 'projectDetails': {
      const out = {}, detail = project => (out[project] ||= {tasks: [], events: [], logs: []});
      const tasks = new Map();
      for (const record of of('task')) { const task = {...clone(record.data), subtasks: []}; tasks.set(`${record.k[0]}~${record.k[1]}`, task); detail(record.k[0]).tasks.push(task); }
      for (const record of of('subtask')) tasks.get(`${record.k[0]}~${record.k[1]}`)?.subtasks.push(clone(record.data));
      for (const record of of('event')) detail(record.k[0]).events.push(clone(record.data));
      for (const record of of('log')) detail(record.k[0]).logs.push(clone(record.data));
      for (const record of of('projectExtra')) detail(record.k[0])[record.k[1]] = clone(record.data?.v);
      return out;
    }
    case 'plans': {
      const out = {};
      for (const record of of('plan')) out[record.k[0]] = {...clone(record.data), tasks: []};
      for (const record of of('planTask')) (out[record.k[0]] ||= {tasks: []}).tasks.push(clone(record.data));
      return out;
    }
    case 'reviews': { const out = {}; for (const record of of('review')) out[record.k[0]] = record.data?.v; return out; }
  }
  return null;
}

// Diferencia profunda entre dos objetos: lista de [ruta, valor nuevo]. undefined significa "campo quitado".
export function diffPaths(before, after, path = []) {
  if (isPlain(before) && isPlain(after)) {
    const changes = [];
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (after[key] === undefined && before[key] === undefined) continue;
      changes.push(...diffPaths(before[key], after[key], [...path, key]));
    }
    return changes;
  }
  return same(before, after) ? [] : [[path, clone(after)]];
}
export function getPath(object, path) { let current = object; for (const key of path) { if (!isPlain(current)) return undefined; current = current[key]; } return current; }
export function setPath(object, path, value) {
  if (!path.length) return value;
  const root = isPlain(object) ? {...object} : {};
  let current = root;
  path.forEach((key, index) => {
    if (index === path.length - 1) { if (value === undefined) delete current[key]; else current[key] = clone(value); return; }
    current[key] = isPlain(current[key]) ? {...current[key]} : {};
    current = current[key];
  });
  return root;
}

let opCounter = 0;
export function newOpId() { opCounter += 1; return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}-${opCounter}`; }

// Compara lo que la app tenía (before) con lo que acaba de guardar (after) y devuelve operaciones por registro.
// base guarda lo que la persona estaba viendo, para detectar si otra cuenta cambió lo mismo mientras tanto.
export function diffField(field, beforeValue, afterValue) {
  const before = flattenField(field, beforeValue), after = flattenField(field, afterValue), ops = [];
  const orders = [...before.values()].map(record => record.order);
  for (const [docId, record] of after) {
    const previous = before.get(docId);
    if (!previous) {
      ops.push({id: newOpId(), kind: 'create', docId, type: record.type, k: record.k, order: record.order, data: record.data, createdAt: Date.now()});
      continue;
    }
    const changes = diffPaths(previous.data, record.data);
    if (!changes.length) continue;
    ops.push({id: newOpId(), kind: 'update', docId, type: record.type, k: record.k, changes, base: changes.map(([path]) => [path, clone(getPath(previous.data, path))]), full: record.data, createdAt: Date.now()});
  }
  for (const [docId, record] of before) if (!after.has(docId)) ops.push({id: newOpId(), kind: 'delete', docId, type: record.type, k: record.k, base: record.data, createdAt: Date.now()});
  // Los registros nuevos que la app pone al inicio (unshift) quedan antes que los existentes.
  const creates = ops.filter(op => op.kind === 'create');
  if (creates.length) {
    const min = orders.length ? Math.min(...orders) : 0, max = orders.length ? Math.max(...orders) : -1;
    const afterIds = [...after.keys()];
    const firstOld = afterIds.findIndex(id => before.has(id));
    for (const op of creates) {
      const position = afterIds.indexOf(op.docId);
      op.order = firstOld !== -1 && position < firstOld ? min - (firstOld - position) : max + 1 + position;
    }
  }
  return ops;
}

// Aplica una operación a una copia local de los registros (para mostrar cambios pendientes encima de la nube).
export function applyOpLocally(records, op) {
  const current = records.get(op.docId);
  if (op.kind === 'create') {
    if (current && current.deleted) return; // no resucitar eliminados
    records.set(op.docId, current ? {...current, data: {...current.data, ...clone(op.data)}} : {type: op.type, k: op.k, order: op.order ?? 0, data: clone(op.data), deleted: false});
  } else if (op.kind === 'update') {
    if (!current || current.deleted) return;
    let data = current.data;
    for (const [path, value] of op.changes) data = setPath(data, path, value);
    records.set(op.docId, {...current, data});
  } else if (op.kind === 'delete') {
    if (current) records.set(op.docId, {...current, deleted: true});
  } else if (op.kind === 'restore') {
    records.set(op.docId, {type: op.type, k: op.k, order: current?.order ?? op.order ?? 0, data: clone(op.data), deleted: false});
  }
}

// Decide qué escribir en la nube para una operación, dado el documento remoto actual.
// Devuelve {write: nuevo estado o null, conflict: datos del conflicto o null}.
export function resolveOp(remote, op) {
  const remoteLive = remote && !remote.deleted;
  const quiet = NO_CONFLICT_TYPES.has(op.type);
  if (op.kind === 'create') {
    if (remote && remote.deleted) return {write: null, conflict: {reason: 'creado-sobre-eliminado', local: op.data, remote: remote.data}};
    return {write: {type: op.type, k: op.k, order: remote?.order ?? op.order ?? 0, data: remoteLive ? {...remote.data, ...op.data} : op.data, deleted: false}, conflict: null};
  }
  if (op.kind === 'restore') return {write: {type: op.type, k: op.k, order: remote?.order ?? op.order ?? 0, data: op.data, deleted: false}, conflict: null};
  if (op.kind === 'update') {
    if (!remote) return {write: null, conflict: quiet ? null : {reason: 'editado-sin-registro-en-la-nube', local: op.full ?? null, changes: op.changes.map(([path, value]) => ({path, value}))}};
    if (remote.deleted) return {write: null, conflict: quiet ? null : {reason: 'editado-despues-de-eliminar', changes: op.changes.map(([path, value]) => ({path, value})), local: op.changes.reduce((data, [path, value]) => setPath(data, path, value), remote.data), remote: remote.data}};
    let data = remote.data;
    const clashes = [];
    op.changes.forEach(([path, value], index) => {
      const remoteValue = getPath(remote.data, path), baseValue = op.base?.[index]?.[1];
      if (!same(remoteValue, baseValue) && !same(remoteValue, value)) clashes.push({path, base: baseValue, remote: remoteValue, local: value});
      data = setPath(data, path, value);
    });
    return {write: {...remote, data, deleted: false}, conflict: clashes.length && !quiet ? {reason: 'edicion-simultanea', fields: clashes, remote: remote.data, local: data} : null};
  }
  if (op.kind === 'delete') {
    if (!remoteLive) return {write: null, conflict: null};
    const changedMeanwhile = !same(remote.data, op.base);
    return {write: {...remote, deleted: true}, conflict: changedMeanwhile && !quiet ? {reason: 'eliminado-tras-cambio-remoto', remote: remote.data, local: op.base} : null};
  }
  return {write: null, conflict: null};
}

// Vista completa (8 colecciones) a partir de registros de la nube + operaciones pendientes.
export function materialize(serverRecords, pendingOps) {
  const records = new Map(serverRecords);
  for (const op of pendingOps) applyOpLocally(records, op);
  return Object.fromEntries(Object.keys(FIELD_TYPES).map(field => [field, unflattenField(field, records)]));
}
