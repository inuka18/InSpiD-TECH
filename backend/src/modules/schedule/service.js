'use strict';
const AppError = require('../../shared/AppError');
const integration = require('../integration/service');
const { User } = require('../auth/model');
const { ScheduleTask } = require('./models/ScheduleTask');
const { ScheduleSettings } = require('./models/ScheduleSettings');
const { ScheduleVersion } = require('./models/ScheduleVersion');
const { ScheduleLeave } = require('./models/ScheduleLeave');
const { ScheduleApprovalHistory } = require('./models/ScheduleApprovalHistory');
const { ScheduleMilestone } = require('./models/ScheduleMilestone');

const DEFAULT_SETTINGS = { workdays: [1, 2, 3, 4, 5], hoursPerDay: 8, startHour: 9, sprintDays: 10, firstSprintNumber: 1 };
const dateOf = (value) => new Date(value);
const startOfDay = (value) => { const date = dateOf(value); date.setHours(0, 0, 0, 0); return date; };
const endOfDay = (value) => { const date = dateOf(value); date.setHours(23, 59, 59, 999); return date; };
const dateKey = (value) => dateOf(value).toISOString().slice(0, 10);
const isSpecialHoliday = (value, settings) => (settings.specialHolidays ?? []).some((holiday) => dateKey(holiday.date) === dateKey(value));

function apiTask(task, requirementTitles = new Map()) {
  const assigneeIds = (task.assigneeIds ?? []).map(String);
  const linksByPredecessor = new Map((task.dependencyLinks ?? []).map((link) => [link.predecessorTaskId, link.type ?? 'FS']));
  return {
    id: task.taskId,
    taskId: task.taskId,
    projectId: task.projectId,
    requirementId: task.requirementId,
    requirementTitle: requirementTitles.get(task.requirementId) ?? null,
    phaseId: task.phaseId,
    phaseName: task.phaseName,
    name: task.name,
    description: task.description,
    role: task.role,
    originalEstimateMinutes: task.originalMlEstimateMinutes ?? task.estimateMinutes,
    mlEstimateMinutes: task.originalMlEstimateMinutes ?? null,
    pmAdjustedEstimateMinutes: task.pmAdjustedEstimateMinutes ?? null,
    approvedEstimateMinutes: task.approvedEstimateMinutes ?? null,
    approvalStatus: task.approvalStatus,
    durationApprovalStatus: task.durationApprovalStatus,
    durationMinutes: approvedDurationMinutes(task),
    estimatedEffortHours: approvedDurationMinutes(task) / 60,
    remainingDurationMinutes: remainingMinutes(task),
    effectiveDurationMinutes: Math.max(1, Math.ceil(approvedDurationMinutes(task) / Math.max(1, task.assigneeIds?.length ?? 0))),
    status: task.status,
    progress: task.progress,
    assigneeId: assigneeIds[0] ?? null,
    assigneeIds,
    requiredAssigneeCount: task.requiredAssigneeCount ?? 1,
    start: task.start,
    end: task.end,
    baselineStart: task.baselineStart,
    baselineEnd: task.baselineEnd,
    dependencies: task.dependencies,
    dependencyLinks: (task.dependencies ?? []).map((predecessorTaskId) => ({ predecessorTaskId, type: linksByPredecessor.get(predecessorTaskId) ?? 'FS' })),
    sprintNumber: task.sprintNumber,
    plannedSprintNumber: task.plannedSprintNumber,
    critical: task.critical,
    milestone: task.milestone,
    milestoneDateHistory: task.milestoneDateHistory ?? [],
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  };
}

function approvedDurationMinutes(task) {
  return task.approvedEstimateMinutes ?? task.estimateMinutes;
}

function remainingMinutes(task) {
  return task.status === 'done'
    ? 0
    : Math.ceil(approvedDurationMinutes(task) * (100 - task.progress) / 100);
}

function dependencyIds(task) { return task.dependencies ?? []; }

function normalizedDependencyLinks(dependencies = [], links = []) {
  const types = new Map((links ?? []).map((link) => [String(link.predecessorTaskId), link.type ?? 'FS']));
  return [...new Set(dependencies)].map((predecessorTaskId) => ({
    predecessorTaskId,
    type: ['FS', 'SS', 'FF', 'SF'].includes(types.get(predecessorTaskId)) ? types.get(predecessorTaskId) : 'FS',
  }));
}

function dependencyLinkSignature(links = []) {
  return (links ?? []).map((link) => `${link.predecessorTaskId}:${link.type ?? 'FS'}`).sort();
}

function topologicalTasks(tasks, extraDependencies = new Map()) {
  const byId = new Map(tasks.map((task) => [task.taskId, task]));
  const state = new Map();
  const result = [];
  function visit(task, trail) {
    const mark = state.get(task.taskId);
    if (mark === 'done') return;
    if (mark === 'visiting') throw new AppError(400, 'DEPENDENCY_CYCLE', `Task dependency cycle: ${[...trail, task.taskId].join(' -> ')}`);
    state.set(task.taskId, 'visiting');
    const dependencyIdsForTask = [
      ...dependencyIds(task),
      ...(extraDependencies.get(task.taskId) ?? []).map((link) => link.predecessorTaskId),
    ];
    for (const id of new Set(dependencyIdsForTask)) {
      const dependency = byId.get(id);
      if (dependency) visit(dependency, [...trail, task.taskId]);
    }
    state.set(task.taskId, 'done');
    result.push(task);
  }
  [...tasks].sort((a, b) => dateOf(a.start) - dateOf(b.start)).forEach((task) => visit(task, []));
  return result;
}

function sprintWindow(anchor, number, settings) {
  const workingDay = (date) => settings.workdays.includes(date.getDay()) && !isSpecialHoliday(date, settings);
  const moveWorkingDays = (value, count) => {
    const date = startOfDay(value);
    let remaining = Math.abs(count);
    const direction = count < 0 ? -1 : 1;
    while (!workingDay(date)) date.setDate(date.getDate() + direction);
    while (remaining > 0) {
      date.setDate(date.getDate() + direction);
      if (workingDay(date)) remaining -= 1;
    }
    return date;
  };
  const start = moveWorkingDays(anchor, (number - settings.firstSprintNumber) * settings.sprintDays);
  const end = moveWorkingDays(start, Math.max(0, settings.sprintDays - 1));
  start.setHours(settings.startHour ?? 9, 0, 0, 0);
  let workingDays = 0;
  for (let day = new Date(start); day <= end; day.setDate(day.getDate() + 1)) if (workingDay(day)) workingDays += 1;
  return { start, end: endOfDay(end), workingDays, capacityMinutes: workingDays * settings.hoursPerDay * 60 };
}

function normalizeWorkingStart(value, settings) {
  let cursor = dateOf(value);
  for (let i = 0; i < 370; i += 1) {
    if (!settings.workdays.includes(cursor.getDay()) || isSpecialHoliday(cursor, settings)) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(settings.startHour ?? 9, 0, 0, 0);
      continue;
    }
    const open = new Date(cursor);
    open.setHours(settings.startHour ?? 9, 0, 0, 0);
    const close = new Date(open.getTime() + settings.hoursPerDay * 60 * 60 * 1000);
    if (cursor < open) return open;
    if (cursor < close) return cursor;
    cursor.setDate(cursor.getDate() + 1);
    cursor.setHours(settings.startHour ?? 9, 0, 0, 0);
  }
  throw new AppError(400, 'SCHEDULE_RANGE', 'Could not find a working time in the planning range');
}

function addWorkingMinutes(value, minutes, settings) {
  let cursor = normalizeWorkingStart(value, settings);
  let remaining = Math.max(0, Number(minutes) || 0);
  while (remaining > 0) {
    const close = new Date(cursor);
    close.setHours((settings.startHour ?? 9) + settings.hoursPerDay, 0, 0, 0);
    const capacity = Math.max(0, Math.floor((close - cursor) / 60000));
    if (remaining <= capacity) return new Date(cursor.getTime() + remaining * 60000);
    remaining -= capacity;
    cursor = new Date(cursor);
    cursor.setDate(cursor.getDate() + 1);
    cursor.setHours(settings.startHour ?? 9, 0, 0, 0);
    cursor = normalizeWorkingStart(cursor, settings);
  }
  return cursor;
}

function subtractWorkingMinutes(value, minutes, settings) {
  let cursor = dateOf(value);
  let remaining = Math.max(0, Number(minutes) || 0);
  for (let attempts = 0; remaining > 0 && attempts < 3700; attempts += 1) {
    if (!settings.workdays.includes(cursor.getDay()) || isSpecialHoliday(cursor, settings)) {
      cursor.setDate(cursor.getDate() - 1);
      cursor.setHours((settings.startHour ?? 9) + settings.hoursPerDay, 0, 0, 0);
      continue;
    }
    const open = new Date(cursor);
    open.setHours(settings.startHour ?? 9, 0, 0, 0);
    const close = new Date(open.getTime() + settings.hoursPerDay * 60 * 60 * 1000);
    if (cursor > close) cursor = close;
    if (cursor <= open) {
      cursor.setDate(cursor.getDate() - 1);
      cursor.setHours((settings.startHour ?? 9) + settings.hoursPerDay, 0, 0, 0);
      continue;
    }
    const available = Math.max(0, Math.floor((cursor - open) / 60000));
    if (remaining <= available) return new Date(cursor.getTime() - remaining * 60000);
    remaining -= available;
    cursor.setDate(cursor.getDate() - 1);
    cursor.setHours((settings.startHour ?? 9) + settings.hoursPerDay, 0, 0, 0);
  }
  return cursor;
}

function workingMinutesBetween(startValue, endValue, settings) {
  const start = dateOf(startValue);
  const end = dateOf(endValue);
  if (start.getTime() === end.getTime()) return 0;
  const direction = end > start ? 1 : -1;
  const lower = direction > 0 ? start : end;
  const upper = direction > 0 ? end : start;
  let total = 0;
  for (let day = startOfDay(lower); day <= upper; day.setDate(day.getDate() + 1)) {
    if (!settings.workdays.includes(day.getDay()) || isSpecialHoliday(day, settings)) continue;
    const open = new Date(day);
    open.setHours(settings.startHour ?? 9, 0, 0, 0);
    const close = new Date(open.getTime() + settings.hoursPerDay * 60 * 60 * 1000);
    total += Math.max(0, Math.min(upper.getTime(), close.getTime()) - Math.max(lower.getTime(), open.getTime())) / 60000;
  }
  return Math.round(total) * direction;
}

function roleStage(task) {
  const role = String(task.role ?? '').toLowerCase();
  if (/\b(qa|quality assurance|tester|test engineer)\b/.test(role)) return 'qa';
  if (/\b(ba|business analyst|business analysis)\b/.test(role)) return 'analysis';
  if (/\b(developer|engineer|programmer)\b/.test(role)) return 'development';
  const text = `${task.name ?? ''} ${task.description ?? ''}`.toLowerCase();
  if (/\b(qa|quality assurance|tester|test engineer|testing|verify|verification|validate|validation)\b/.test(text)) return 'qa';
  if (/\b(ba|business analyst|business analysis)\b|\b(analy[sz]e|analysis|investigate|research requirements)\b/.test(text)) return 'analysis';
  if (/\b(developer|engineer|programmer|implement|implementation|build|develop|coding)\b/.test(text)) return 'development';
  return null;
}

function planTasks(tasks, settings) {
  if (!tasks.length) return { updates: [], requirements: [], sprintDays: settings.sprintDays };
  const rolePrerequisites = new Map(tasks.map((task) => [task.taskId, []]));
  const byRequirement = new Map();
  tasks.forEach((task) => {
    const stage = roleStage(task);
    if (!stage) return;
    const key = task.requirementId || 'unlinked';
    if (!byRequirement.has(key)) byRequirement.set(key, { analysis: [], development: [], qa: [] });
    byRequirement.get(key)[stage].push(task);
  });
  byRequirement.forEach(({ analysis, development, qa }) => {
    development.forEach((task) => rolePrerequisites.get(task.taskId).push(...analysis.map((predecessor) => ({ predecessorTaskId: predecessor.taskId, type: 'FS' }))));
    qa.forEach((task) => rolePrerequisites.get(task.taskId).push(...development.map((predecessor) => ({ predecessorTaskId: predecessor.taskId, type: 'FS' }))));
  });
  const ordered = topologicalTasks(tasks, rolePrerequisites);
  const firstDate = settings.projectStart ?? new Date(Math.min(...tasks.map((task) => dateOf(task.baselineStart).getTime())));
  const anchor = startOfDay(firstDate);
  const assigned = new Map(tasks.filter((task) => task.status === 'done').map((task) => [task.taskId, task.sprintNumber ?? task.plannedSprintNumber ?? settings.firstSprintNumber]));
  const starts = new Map(tasks.filter((task) => task.status === 'done').map((task) => [task.taskId, task.start]));
  const finishes = new Map(tasks.filter((task) => task.status === 'done').map((task) => [task.taskId, task.end]));
  const sprintLoads = new Map();
  const updates = [];

  for (const task of ordered) {
    if (task.status === 'done') continue;
    const effort = remainingMinutes(task);
    if (effort <= 0) continue;
    const taskLinks = normalizedDependencyLinks(dependencyIds(task), task.dependencyLinks);
    const inferredLinks = rolePrerequisites.get(task.taskId) ?? [];
    const links = [...new Map([...taskLinks, ...inferredLinks].filter((link) => link.predecessorTaskId !== task.taskId).map((link) => [`${link.predecessorTaskId}:${link.type}`, link])).values()];
    const predecessors = links.map((link) => ({ link, task: tasks.find((item) => item.taskId === link.predecessorTaskId) })).filter(({ task: predecessor }) => predecessor);
    const minSprint = Math.max(
      settings.firstSprintNumber,
      ...predecessors
        .filter(({ link }) => link.type === 'FS' || link.type === 'SS')
        .map(({ task: predecessor }) => assigned.get(predecessor.taskId) ?? settings.firstSprintNumber),
    );
    let sprintNumber = minSprint;
    let proposal;
    for (let attempt = 0; attempt < 500; attempt += 1, sprintNumber += 1) {
      const window = sprintWindow(anchor, sprintNumber, settings);
      const used = sprintLoads.get(sprintNumber) ?? 0;
      const overCapacity = effort > window.capacityMinutes && used === 0;
      if (used + effort > window.capacityMinutes && !overCapacity) continue;
      const lowerBounds = [window.start];
      for (const { link, task: predecessor } of predecessors) {
        const predecessorStart = starts.get(predecessor.taskId) ?? predecessor.start;
        const predecessorFinish = finishes.get(predecessor.taskId) ?? predecessor.end;
        if (link.type === 'FS') lowerBounds.push(dateOf(predecessorFinish));
        else if (link.type === 'SS') lowerBounds.push(dateOf(predecessorStart));
        else if (link.type === 'FF') lowerBounds.push(subtractWorkingMinutes(predecessorFinish, effort, settings));
        else if (link.type === 'SF') lowerBounds.push(subtractWorkingMinutes(predecessorStart, effort, settings));
      }
      const earliestStart = new Date(Math.max(...lowerBounds.map((date) => dateOf(date).getTime())));
      const start = normalizeWorkingStart(earliestStart, settings);
      const end = addWorkingMinutes(start, effort, settings);
      if (start > window.end || (end > window.end && !overCapacity)) continue;
      proposal = { task, start, end, sprintNumber, remainingMinutes: effort, overCapacity };
      sprintLoads.set(sprintNumber, used + effort);
      break;
    }
    if (!proposal) throw new AppError(400, 'UNSCHEDULABLE_TASK', `Unable to place task ${task.taskId} in the sprint plan`);
    assigned.set(task.taskId, proposal.sprintNumber);
    starts.set(task.taskId, proposal.start);
    finishes.set(task.taskId, proposal.end);
    updates.push(proposal);
  }

  const requirementIds = [...new Set(tasks.map((task) => task.requirementId || 'unlinked'))];
  const requirements = requirementIds.map((requirementId) => {
    const requirementTasks = tasks.filter((task) => (task.requirementId || 'unlinked') === requirementId);
    const requirementUpdates = updates.filter((update) => (update.task.requirementId || 'unlinked') === requirementId);
    const sprintNumbers = [...new Set(requirementUpdates.map((update) => update.sprintNumber))].sort((a, b) => a - b);
    return {
      requirementId: requirementId === 'unlinked' ? null : requirementId,
      taskCount: requirementTasks.length,
      totalMinutes: requirementTasks.reduce(
        (sum, task) => sum + approvedDurationMinutes(task),
        0
      ),
      remainingMinutes: requirementTasks.reduce((sum, task) => sum + remainingMinutes(task), 0),
      sprintNumbers,
      overCapacityTaskIds: requirementUpdates.filter((update) => update.overCapacity).map((update) => update.task.taskId),
    };
  });
  return { updates, requirements, sprintDays: settings.sprintDays, anchor };
}

async function getSettings(projectId) {
  return ScheduleSettings.findOneAndUpdate({ projectId }, { $setOnInsert: { projectId, ...DEFAULT_SETTINGS } }, { new: true, upsert: true, setDefaultsOnInsert: true }).lean();
}

async function getTasks(projectId) {
  return ScheduleTask.find({ projectId }).sort({ start: 1, taskId: 1 }).lean();
}

async function getTitles(projectId) {
  const { requirements } = await integration.liveState(projectId);
  return new Map(requirements.map((requirement) => [requirement.id, requirement.title]));
}

async function validateLinks(projectId, body, excludingTaskId, allowedTaskIds = []) {
  if (body.requirementId) {
    const { requirements } = await integration.liveState(projectId);
    if (!requirements.some((item) => item.id === body.requirementId)) throw new AppError(400, 'INVALID_REQUIREMENT', `Requirement ${body.requirementId} does not belong to this project`);
  }
  const deps = body.dependencies ?? (body.dependencyLinks ?? []).map((link) => link.predecessorTaskId);
  if (deps.includes(excludingTaskId ?? body.taskId)) throw new AppError(400, 'INVALID_DEPENDENCY', 'A task cannot depend on itself');
  if (deps.length) {
    const found = await ScheduleTask.find({ projectId, taskId: { $in: deps } }, { taskId: 1 }).lean();
    const knownIds = new Set([...found.map((task) => task.taskId), ...allowedTaskIds]);
    if (deps.some((id) => !knownIds.has(id))) throw new AppError(400, 'INVALID_DEPENDENCY', 'Every dependency must be another task in this project');
  }
  if (body.assigneeIds?.length) {
    const found = await User.countDocuments({ _id: { $in: body.assigneeIds }, projectIds: projectId });
    if (found !== new Set(body.assigneeIds).size) throw new AppError(400, 'INVALID_ASSIGNEE', 'Every assignee must be a member of this project');
  }
  if (body.start && body.end && dateOf(body.end) <= dateOf(body.start)) throw new AppError(400, 'INVALID_DATES', 'Task end must be later than task start');
}

async function listTasks(projectId) {
  const [tasks, titles] = await Promise.all([getTasks(projectId), getTitles(projectId)]);
  return tasks.map((task) => apiTask(task, titles));
}

async function getSchedule(projectId) {
  const [tasks, settings, titles] = await Promise.all([getTasks(projectId), getSettings(projectId), getTitles(projectId)]);
  const phasesById = new Map();
  tasks.forEach((task) => {
    const phaseId = task.phaseId || 'schedule-phase-default';
    if (!phasesById.has(phaseId)) phasesById.set(phaseId, { id: phaseId, name: task.phaseName || 'Scheduled work', tasks: [] });
    phasesById.get(phaseId).tasks.push(apiTask(task, titles));
  });
  return { projectId, settings, phases: [...phasesById.values()], tasks: tasks.map((task) => apiTask(task, titles)) };
}

async function createTask(projectId, body) {
  await validateLinks(projectId, body);
  const start = dateOf(body.start);
  const end = dateOf(body.end);
  const doc = await ScheduleTask.create({
    ...body,
    projectId,
    requirementId: body.requirementId ?? null,
    dependencies: body.dependencies ?? (body.dependencyLinks ?? []).map((link) => link.predecessorTaskId),
    dependencyLinks: normalizedDependencyLinks(body.dependencies ?? (body.dependencyLinks ?? []).map((link) => link.predecessorTaskId), body.dependencyLinks),
    start,
    end,
    baselineStart: body.baselineStart ? dateOf(body.baselineStart) : start,
    baselineEnd: body.baselineEnd ? dateOf(body.baselineEnd) : end,
    progress: body.status === 'done' ? 100 : body.status === 'not-started' ? 0 : body.progress ?? 0,
    originalAssigneeIds: body.assigneeIds,
  });
  return apiTask(doc.toObject(), await getTitles(projectId));
}

async function importTasks(projectId, tasks) {
  const incomingIds = new Set(tasks.map((task) => task.taskId));
  for (const task of tasks) await validateLinks(projectId, task, undefined, [...incomingIds]);
  const writes = tasks.map((body) => {
    const start = dateOf(body.start);
    const end = dateOf(body.end);
    const doc = {
      ...body,
      projectId,
      requirementId: body.requirementId ?? null,
      dependencies: body.dependencies ?? (body.dependencyLinks ?? []).map((link) => link.predecessorTaskId),
      dependencyLinks: normalizedDependencyLinks(body.dependencies ?? (body.dependencyLinks ?? []).map((link) => link.predecessorTaskId), body.dependencyLinks),
      start,
      end,
      baselineStart: body.baselineStart ? dateOf(body.baselineStart) : start,
      baselineEnd: body.baselineEnd ? dateOf(body.baselineEnd) : end,
      progress: body.status === 'done' ? 100 : body.status === 'not-started' ? 0 : body.progress ?? 0,
      originalAssigneeIds: body.assigneeIds,
    };
    return { updateOne: { filter: { projectId, taskId: body.taskId }, update: { $setOnInsert: doc }, upsert: true } };
  });
  const result = await ScheduleTask.bulkWrite(writes, { ordered: true });
  return { projectId, importedCount: result.upsertedCount, existingCount: result.matchedCount, tasks: await listTasks(projectId) };
}

async function updateTask(projectId, taskId, body, actor) {
  const task = await ScheduleTask.findOne({ projectId, taskId });
  if (!task) throw new AppError(404, 'NOT_FOUND', `Task ${taskId} not found`);
  const previousEnd = task.end;
  const completedNow = body.status === 'done' && task.status !== 'done';
  let assignmentDurationDeltaMinutes = 0;
  const assignmentChanged = body.assigneeIds !== undefined
    && JSON.stringify([...new Set(body.assigneeIds.map(String))].sort()) !== JSON.stringify([...new Set(task.assigneeIds.map(String))].sort());

  if (actor.role !== 'PM') {
    if (!task.assigneeIds.some((id) => String(id) === actor.id)) {
      throw new AppError(403, 'FORBIDDEN', 'Team members may update only tasks assigned to them');
    }
    if (Object.keys(body).some((key) => !['status', 'progress'].includes(key))) {
      throw new AppError(403, 'FORBIDDEN', 'Team members may update task status and progress only');
    }
  }

  // Completed work keeps its actual finish date when the surrounding plan moves.
  if (task.status === 'done') {
    if (body.end !== undefined) body.end = task.end.toISOString();
    if (body.start !== undefined) body.start = task.start.toISOString();
  }
  if (task.milestone && task.status !== 'done' && body.end !== undefined
    && dateOf(body.end).getTime() !== dateOf(task.end).getTime()) {
    task.milestoneDateHistory = [...(task.milestoneDateHistory ?? []), { date: task.end, recordedAt: new Date() }];
  }

  if (body.dependencies === undefined && body.dependencyLinks !== undefined) {
    body.dependencies = body.dependencyLinks.map((link) => link.predecessorTaskId);
  }
  if (body.dependencies !== undefined) {
    body.dependencyLinks = normalizedDependencyLinks(body.dependencies, body.dependencyLinks ?? task.dependencyLinks);
  }

  await validateLinks(projectId, body, taskId);

  if (body.dependencies !== undefined || body.dependencyLinks !== undefined) {
    const proposedTasks = (await getTasks(projectId)).map((item) => item.taskId === taskId
      ? { ...item, dependencies: body.dependencies ?? body.dependencyLinks.map((link) => link.predecessorTaskId) }
      : item);
    topologicalTasks(proposedTasks);
  }

  // Preserve an immutable schedule snapshot before adaptive assignment changes.
  if (assignmentChanged) {
    await saveVersion(projectId, `Before resource change (${taskId})`, actor);
    if (task.status !== 'done') {
      const capacity = Math.max(1, new Set(body.assigneeIds.map(String)).size);
      const effectiveMinutes = Math.max(1, Math.ceil(approvedDurationMinutes(task) * (100 - task.progress) / 100 / capacity));
      const previousEffectiveMinutes = Math.max(1, Math.ceil(remainingMinutes(task) / Math.max(1, task.assigneeIds.length)));
      assignmentDurationDeltaMinutes = effectiveMinutes - previousEffectiveMinutes;
      const settings = await getSettings(projectId);
      const start = normalizeWorkingStart(task.start, settings);
      const end = addWorkingMinutes(start, effectiveMinutes, settings);
      body.start = start;
      body.end = end;
    }
  }

  const taskContentFields = [
    'requirementId',
    'phaseId',
    'phaseName',
    'name',
    'description',
    'role',
    'dependencies',
    'dependencyLinks',
  ];

  const taskContentChanged = taskContentFields.some((field) => {
    if (body[field] === undefined) return false;

    const before = task[field] ?? null;
    const after = body[field] ?? null;

    if (field === 'dependencies') return JSON.stringify(before ?? []) !== JSON.stringify(after ?? []);
    if (field === 'dependencyLinks') return JSON.stringify(dependencyLinkSignature(before)) !== JSON.stringify(dependencyLinkSignature(after));
    return String(before ?? '') !== String(after ?? '');
  });

  const durationChanged = body.estimateMinutes !== undefined
    && Number(body.estimateMinutes) !== Number(task.estimateMinutes);

  if (body.status === 'done') body.progress = 100;
  else if (body.status === 'not-started') body.progress = 0;
  else if (body.status && body.progress === undefined && task.progress >= 100) {
    body.progress = body.status === 'review' ? 90 : 50;
  }

  Object.assign(task, body, {
    ...(body.start ? { start: dateOf(body.start) } : {}),
    ...(body.end ? { end: dateOf(body.end) } : {}),
  });

  if (taskContentChanged) {
    task.approvalStatus = task.approvalStatus === 'approved' ? 'stale' : 'pending';
    task.durationApprovalStatus = task.durationApprovalStatus === 'approved' ? 'stale' : 'pending';
    task.approvedEstimateMinutes = null;
  } else if (durationChanged) {
    task.durationApprovalStatus = task.durationApprovalStatus === 'approved' ? 'stale' : 'pending';
    task.approvedEstimateMinutes = null;
  }

  await task.save();
  const datesChanged = body.start !== undefined || body.end !== undefined;
  const shouldShiftFollowing = completedNow || (assignmentChanged && assignmentDurationDeltaMinutes !== 0);
  const shiftedTaskIds = shouldShiftFollowing && (completedNow || task.status !== 'done')
    ? await shiftOpenTasksAfter(projectId, previousEnd, task.end, taskId, await getSettings(projectId))
    : [];
  if ((datesChanged && task.status !== 'done') || completedNow) {
    await propagateDependencies(projectId, [taskId, ...shiftedTaskIds], await getSettings(projectId));
  }
  if (assignmentChanged || completedNow) {
    await listMilestones(projectId);
    if (assignmentChanged) await saveVersion(projectId, `After resource change (${taskId})`, actor);
  }
  return apiTask(task.toObject(), await getTitles(projectId));
}

// Reflow later open work from the next available working time while leaving
// completed work and the original baseline untouched. Explicit dependencies
// are reconciled immediately afterwards by propagateDependencies.
async function shiftOpenTasksAfter(projectId, previousEnd, updatedEnd, changedTaskId, settings) {
  const tasks = await getTasks(projectId);
  const followingTasks = tasks
    .filter((task) => task.taskId !== changedTaskId && task.status !== 'done' && dateOf(task.start) >= dateOf(previousEnd))
    .sort((a, b) => dateOf(a.start) - dateOf(b.start));
  if (!followingTasks.length) return [];
  const nextStart = normalizeWorkingStart(updatedEnd, settings);
  const deltaMinutes = workingMinutesBetween(followingTasks[0].start, nextStart, settings);
  if (!deltaMinutes) return [];
  const writes = [];
  const shiftedIds = [];
  for (const task of followingTasks) {
    const start = deltaMinutes > 0
      ? addWorkingMinutes(task.start, deltaMinutes, settings)
      : subtractWorkingMinutes(task.start, Math.abs(deltaMinutes), settings);
    const duration = Math.max(1, Math.ceil(remainingMinutes(task) / Math.max(1, task.assigneeIds?.length ?? 0)));
    const end = addWorkingMinutes(start, duration, settings);
    if (start.getTime() === dateOf(task.start).getTime() && end.getTime() === dateOf(task.end).getTime()) continue;
    if (task.milestone) writes.push({ updateOne: { filter: { projectId, taskId: task.taskId, status: { $ne: 'done' } }, update: { $push: { milestoneDateHistory: { date: task.end, recordedAt: new Date() } } } } });
    writes.push({ updateOne: { filter: { projectId, taskId: task.taskId, status: { $ne: 'done' } }, update: { $set: { start, end } } } });
    shiftedIds.push(task.taskId);
  }
  if (writes.length) await ScheduleTask.bulkWrite(writes);
  return shiftedIds;
}

async function deleteTask(projectId, taskId) {
  if (await ScheduleTask.exists({ projectId, dependencies: taskId })) throw new AppError(409, 'TASK_HAS_DEPENDENTS', 'Remove dependent task links before deleting this task');
  const deleted = await ScheduleTask.findOneAndDelete({ projectId, taskId }).lean();
  if (!deleted) throw new AppError(404, 'NOT_FOUND', `Task ${taskId} not found`);
  return { taskId, deleted: true };
}

async function updateSettings(projectId, body) {
  const previous = await getSettings(projectId);
  const settings = await ScheduleSettings.findOneAndUpdate({ projectId }, { $set: body, $setOnInsert: { projectId } }, { new: true, upsert: true, runValidators: true }).lean();
  const previousHolidays = new Set((previous.specialHolidays ?? []).map((holiday) => dateKey(holiday.date)));
  const addedHolidays = (settings.specialHolidays ?? []).filter((holiday) => !previousHolidays.has(dateKey(holiday.date)));
  if (addedHolidays.length) {
    const tasks = await getTasks(projectId);
    const ordered = topologicalTasks(tasks);
    const changed = new Set();
    for (const task of ordered) {
      if (task.status === 'done') continue;
      const overlappingHolidays = addedHolidays
        .filter((holiday) => dateOf(task.start) <= endOfDay(holiday.date) && dateOf(task.end) >= startOfDay(holiday.date))
        .sort((a, b) => dateOf(a.date) - dateOf(b.date));
      if (!overlappingHolidays.length) continue;
      const holidayEnd = endOfDay(overlappingHolidays[overlappingHolidays.length - 1].date);
      const start = normalizeWorkingStart(new Date(holidayEnd.getTime() + 1), settings);
      const end = addWorkingMinutes(start, remainingMinutes(task), settings);
      task.start = start;
      task.end = end;
      changed.add(task.taskId);
      await ScheduleTask.updateOne({ projectId, taskId: task.taskId, status: { $ne: 'done' } }, { $set: { start, end } });
    }
    if (changed.size) await propagateDependencies(projectId, [...changed], settings);
  }
  return settings;
}

async function previewPlan(projectId) {
  const [tasks, settings] = await Promise.all([
    getTasks(projectId),
    getSettings(projectId),
  ]);

  const schedulableTasks = tasks.filter((task) => task.approvalStatus !== 'rejected');
  if (!schedulableTasks.length) {
    throw new AppError(409, 'NO_SCHEDULE_TASKS', 'There are no tasks available for scheduling');
  }

  const stale = await detectStaleApprovals(projectId);

  const notReady = schedulableTasks.filter((task) => {
    return stale.staleTaskIds.includes(task.taskId)
      || stale.staleDurationTaskIds.includes(task.taskId)
      || task.approvalStatus !== 'approved'
      || task.durationApprovalStatus !== 'approved'
      || !task.approvedEstimateMinutes;
  }).map((task) => task.taskId);

  if (notReady.length) {
    throw new AppError(
      409,
      'TASKS_NOT_APPROVED',
      'Every task and duration must have current PM approval before schedule preview',
      { taskIds: notReady },
    );
  }

  return planTasks(schedulableTasks, settings);
}

async function saveVersion(projectId, label, actor) {
  const [tasks, settings] = await Promise.all([getTasks(projectId), getSettings(projectId)]);
  const version = await ScheduleVersion.create({ projectId, label, createdBy: actor.id, settings, tasks, taskCount: tasks.length });
  return { id: String(version._id), projectId, label, createdAt: version.createdAt, taskCount: tasks.length };
}

async function applyPlan(projectId, actor) {
  const plan = await previewPlan(projectId);

  const [tasks, settings] = await Promise.all([
    getTasks(projectId),
    getSettings(projectId),
  ]);

  const isInitialSchedule = tasks.every((task) => task.plannedSprintNumber == null);
  let version = null;
  if (!isInitialSchedule) {
    version = await ScheduleVersion.create({
      projectId,
      label: 'Before sprint replan',
      createdBy: actor.id,
      settings,
      tasks,
      taskCount: tasks.length,
    });
  }

  const writes = plan.updates.map(({ task, start, end, sprintNumber }) => {
    const captureGeneratedBaseline = task.taskId.startsWith('ITE-') && !task.baselineCapturedAt;
    return {
      updateOne: {
        filter: {
          projectId,
          taskId: task.taskId,
          status: { $ne: 'done' },
        },
        update: {
          $set: {
            start,
            end,
            plannedSprintNumber: sprintNumber,
            ...(captureGeneratedBaseline ? {
              baselineStart: start,
              baselineEnd: end,
              baselineCapturedAt: new Date(),
            } : {}),
          },
          ...(task.milestone && dateOf(end).getTime() !== dateOf(task.end).getTime()
            ? { $push: { milestoneDateHistory: { date: task.end, recordedAt: new Date() } } }
            : {}),
        },
      },
    };
  });

  if (writes.length) {
    await ScheduleTask.bulkWrite(writes);
  }

  if (isInitialSchedule) {
    const scheduledTasks = await getTasks(projectId);
    version = await ScheduleVersion.create({
      projectId,
      label: 'Original schedule',
      createdBy: actor.id,
      settings,
      tasks: scheduledTasks,
      taskCount: scheduledTasks.length,
    });
  }

  return {
    ...plan,
    versionId: String(version._id),
    appliedTaskCount: writes.length,
    completedTasksPreserved: tasks.filter((task) => task.status === 'done').length,
  };
}

function workingDaysInRange(startValue, endValue, settings) {
  let count = 0;
  for (let cursor = startOfDay(startValue), end = startOfDay(endValue); cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
    if (settings.workdays.includes(cursor.getDay()) && !isSpecialHoliday(cursor, settings)) count += 1;
  }
  return count;
}

function workingDatesInRange(startValue, endValue, settings) {
  const dates = [];
  for (let cursor = startOfDay(startValue), end = startOfDay(endValue); cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
    if (settings.workdays.includes(cursor.getDay()) && !isSpecialHoliday(cursor, settings)) dates.push(new Date(cursor));
  }
  return dates;
}

async function eligiblePeople(projectId, memberId, leaveDate, targetTask, tasks, settings) {
  const member = await User.findOne({ _id: memberId, projectIds: projectId }).lean();
  if (!member) throw new AppError(404, 'MEMBER_NOT_FOUND', 'The selected team member is not on this project');
  const currentlyAssigned = new Set(targetTask.assigneeIds.map(String));
  const candidates = await User.find({ projectIds: projectId, _id: { $ne: memberId }, jobTitle: member.jobTitle }).lean();
  const candidateIds = candidates.map((person) => person._id);
  const candidateLeaves = await ScheduleLeave.find({
    projectId,
    memberId: { $in: candidateIds },
    leaveDate: { $gte: startOfDay(targetTask.start), $lte: endOfDay(targetTask.end) },
  }).lean();
  const leavesByMember = new Map();
  candidateLeaves.forEach((leave) => {
    const key = String(leave.memberId);
    leavesByMember.set(key, [...(leavesByMember.get(key) ?? []), leave]);
  });
  const sprintCapacity = settings.sprintDays * settings.hoursPerDay * 60;
  const targetDates = workingDatesInRange(targetTask.start, targetTask.end, settings);
  const taskWindowDays = Math.max(1, targetDates.length);
  const taskWindowCapacity = taskWindowDays * settings.hoursPerDay * 60;
  const targetShareMinutes = Math.ceil(remainingMinutes(targetTask) / Math.max(1, targetTask.assigneeIds.length));
  return candidates.filter((person) => !currentlyAssigned.has(String(person._id))).map((person) => {
    const personId = String(person._id);
    const leaves = leavesByMember.get(personId) ?? [];
    const dayLoads = new Map(targetDates.map((date) => [dateKey(date), { leaveMinutes: 0, workloadMinutes: 0 }]));
    leaves.forEach((leave) => {
      const day = dayLoads.get(dateKey(leave.leaveDate));
      if (day) day.leaveMinutes += (Number(leave.leaveHours) || settings.hoursPerDay) * 60;
    });
    const leaveMinutes = [...dayLoads.values()].reduce((sum, day) => sum + day.leaveMinutes, 0);
    const overlappingTasks = tasks.filter((task) => task.status !== 'done'
      && task.assigneeIds.some((id) => String(id) === personId)
      && task.start <= targetTask.end && task.end >= targetTask.start);
    const windowWorkload = overlappingTasks.reduce((sum, task) => {
      const fullDays = Math.max(1, workingDaysInRange(task.start, task.end, settings));
      const overlapStart = new Date(Math.max(dateOf(task.start).getTime(), dateOf(targetTask.start).getTime()));
      const overlapEnd = new Date(Math.min(dateOf(task.end).getTime(), dateOf(targetTask.end).getTime()));
      const overlapDays = workingDaysInRange(overlapStart, overlapEnd, settings);
      const perPersonEffort = remainingMinutes(task) / Math.max(1, task.assigneeIds.length);
      const perDayEffort = perPersonEffort / fullDays;
      workingDatesInRange(overlapStart, overlapEnd, settings).forEach((date) => {
        const day = dayLoads.get(dateKey(date));
        if (day) day.workloadMinutes += perDayEffort;
      });
      return sum + Math.ceil(perPersonEffort * overlapDays / fullDays);
    }, 0);
    const totalWorkload = tasks.filter((task) => task.status !== 'done' && task.assigneeIds.some((id) => String(id) === personId))
      .reduce((sum, task) => sum + Math.ceil(remainingMinutes(task) / Math.max(1, task.assigneeIds.length)), 0);
    const sprintAvailable = Math.max(0, sprintCapacity - windowWorkload);
    const dateAvailable = Math.max(0, taskWindowCapacity - leaveMinutes - windowWorkload);
    const availableMinutes = Math.min(sprintAvailable, dateAvailable);
    const targetDailyEffort = targetShareMinutes / taskWindowDays;
    const fitsDateWindow = targetDates.every((date) => {
      const day = dayLoads.get(dateKey(date));
      return settings.hoursPerDay * 60 - day.leaveMinutes - day.workloadMinutes >= targetDailyEffort;
    });
    return {
      person,
      availableMinutes,
      fitsDateWindow,
      workload: totalWorkload,
      windowWorkload,
      taskWindowCapacity,
      leaveMinutes,
      overlappingTaskCount: overlappingTasks.length,
    };
  }).sort((a, b) => a.workload - b.workload);
}

async function previewLeave(projectId, body) {
  const leaveDate = dateOf(body.leaveDate);
  const settings = await getSettings(projectId);
  const leaveHours = body.leaveType === 'half-day' ? settings.hoursPerDay / 2 : body.leaveType === 'custom' ? body.customHours : settings.hoursPerDay;
  if (body.leaveType === 'custom' && !leaveHours) throw new AppError(400, 'INVALID_LEAVE_HOURS', 'Custom leave hours are required');
  const tasks = await getTasks(projectId);
  const affected = settings.workdays.includes(leaveDate.getDay()) ? tasks.filter((task) => task.status !== 'done' && task.assigneeIds.some((id) => String(id) === body.memberId) && task.start <= endOfDay(leaveDate) && task.end >= startOfDay(leaveDate)) : [];
  const plannedLoad = new Map();
  const taskPlans = [];
  for (const task of affected) {
    const people = await eligiblePeople(projectId, body.memberId, leaveDate, task, tasks, settings);
    const effort = Math.ceil(remainingMinutes(task) / Math.max(1, task.assigneeIds.length));
    const candidates = people.filter(({ person, availableMinutes, fitsDateWindow }) => fitsDateWindow && availableMinutes - (plannedLoad.get(String(person._id)) ?? 0) >= effort).map(({ person, availableMinutes, workload, windowWorkload, overlappingTaskCount }) => ({
      id: String(person._id), name: person.name, role: person.jobTitle, availableMinutes, workload, windowWorkload, overlappingTaskCount,
    }));
    const replacement = candidates[0] ?? null;
    if (replacement) plannedLoad.set(replacement.id, (plannedLoad.get(replacement.id) ?? 0) + effort);
    taskPlans.push({
      taskId: task.taskId,
      taskName: task.name,
      start: task.start,
      end: task.end,
      remainingMinutes: remainingMinutes(task),
      perPersonMinutes: effort,
      recommendedAction: replacement ? 'reassign' : 'reschedule',
      action: replacement ? 'reassign' : 'reschedule',
      replacement,
      candidates,
    });
  }
  return { projectId, memberId: body.memberId, leaveDate, leaveType: body.leaveType, leaveHours, affectedTaskCount: taskPlans.length, taskPlans, doneTasksUnaffected: true };
}

async function propagateDependencies(projectId, changedTaskIds, settings) {
  if (!changedTaskIds.length) return;
  const tasks = await getTasks(projectId);
  const byId = new Map(tasks.map((task) => [task.taskId, task]));
  const ordered = topologicalTasks(tasks);
  const changed = new Set(changedTaskIds);
  const writes = [];
  for (const task of ordered) {
    if (task.status === 'done' || !task.dependencies.some((id) => changed.has(id))) continue;
    const links = normalizedDependencyLinks(task.dependencies, task.dependencyLinks);
    const predecessors = links.map((link) => ({ link, task: byId.get(link.predecessorTaskId) })).filter(({ task: predecessor }) => predecessor);
    const duration = Math.max(1, Math.ceil(remainingMinutes(task) / Math.max(1, task.assigneeIds?.length ?? 0)));
    const bounds = predecessors.map(({ link, task: predecessor }) => {
      if (link.type === 'SS') return dateOf(predecessor.start);
      if (link.type === 'FF') return subtractWorkingMinutes(predecessor.end, duration, settings);
      if (link.type === 'SF') return subtractWorkingMinutes(predecessor.start, duration, settings);
      return dateOf(predecessor.end);
    });
    const start = normalizeWorkingStart(new Date(Math.max(...bounds.map((date) => date.getTime()))), settings);
    const end = addWorkingMinutes(start, duration, settings);
    if (start.getTime() === dateOf(task.start).getTime() && end.getTime() === dateOf(task.end).getTime()) continue;
    if (task.milestone && dateOf(end).getTime() !== dateOf(task.end).getTime()) {
      task.milestoneDateHistory = [...(task.milestoneDateHistory ?? []), { date: task.end, recordedAt: new Date() }];
      writes.push({ updateOne: { filter: { projectId, taskId: task.taskId, status: { $ne: 'done' } }, update: { $push: { milestoneDateHistory: { date: task.end, recordedAt: new Date() } } } } });
    }
    task.start = start;
    task.end = end;
    changed.add(task.taskId);
    writes.push({ updateOne: { filter: { projectId, taskId: task.taskId, status: { $ne: 'done' } }, update: { $set: { start, end } } } });
  }
  if (writes.length) await ScheduleTask.bulkWrite(writes);
}

async function applyLeave(projectId, body, actor) {
  if (actor?.role !== 'PM' && String(body.memberId) !== String(actor?.id)) {
    throw new AppError(403, 'FORBIDDEN', 'Team members can only create leave for themselves');
  }
  const preview = await previewLeave(projectId, body);
  const [tasks, settings] = await Promise.all([getTasks(projectId), getSettings(projectId)]);
  const leaveDayStart = startOfDay(preview.leaveDate);
  if (await ScheduleLeave.exists({ projectId, memberId: body.memberId, leaveDate: { $gte: leaveDayStart, $lte: endOfDay(leaveDayStart) } })) {
    throw new AppError(409, 'DUPLICATE_LEAVE', 'Leave is already recorded for this member on that date');
  }
  const taskById = new Map(tasks.map((task) => [task.taskId, task]));
  const requestedActions = new Map((actor?.role === 'PM' ? body.taskActions ?? [] : []).map((item) => [item.taskId, item]));
  const affectedIds = new Set(preview.taskPlans.map((plan) => plan.taskId));
  if ([...requestedActions.keys()].some((taskId) => !affectedIds.has(taskId))) throw new AppError(400, 'INVALID_LEAVE_ACTION', 'Leave decisions must refer to tasks affected by this leave');
  const replacementLoads = new Map();
  const decisions = new Map();
  for (const plan of preview.taskPlans) {
    const requested = requestedActions.get(plan.taskId);
    const action = requested?.action ?? plan.recommendedAction;
    const replacementId = requested?.replacementMemberId ?? plan.replacement?.id;
    const replacement = action === 'reassign' ? plan.candidates.find((candidate) => candidate.id === replacementId) : null;
    if (action === 'reassign' && !replacement) throw new AppError(400, 'INVALID_LEAVE_ACTION', `Choose an available backup for ${plan.taskName}, or reschedule the task`);
    if (replacement) {
      const assignedLoad = replacementLoads.get(replacement.id) ?? 0;
      if (replacement.availableMinutes - assignedLoad < plan.perPersonMinutes) throw new AppError(409, 'BACKUP_CAPACITY_EXCEEDED', `${replacement.name} does not have enough capacity for all selected task reassignments`);
      replacementLoads.set(replacement.id, assignedLoad + plan.perPersonMinutes);
    }
    decisions.set(plan.taskId, { action, replacement });
  }
  const snapshotVersion = await saveVersion(projectId, `Before leave reschedule (${preview.leaveDate.toISOString().slice(0, 10)})`, actor);
  const changedTaskIds = [];
  const taskChanges = [];
  const leaveStart = startOfDay(preview.leaveDate);

  for (const plan of preview.taskPlans) {
    const task = taskById.get(plan.taskId);
    if (!task || task.status === 'done') continue;
    const { action, replacement } = decisions.get(plan.taskId);
    const before = { taskId: task.taskId, start: task.start, end: task.end, assigneeIds: task.assigneeIds.map(String), status: task.status };
    if (action === 'reassign' && replacement) {
      const remainingAssignees = task.assigneeIds.filter((id) => String(id) !== body.memberId);
      task.assigneeIds = [...new Set([...remainingAssignees.map(String), replacement.id])];
      task.originalAssigneeIds ??= before.assigneeIds;
      await ScheduleTask.updateOne({ projectId, taskId: task.taskId, status: { $ne: 'done' } }, { $set: { assigneeIds: task.assigneeIds, originalAssigneeIds: task.originalAssigneeIds } });
    } else {
      const lostMinutes = Math.ceil(preview.leaveHours * 60);
      const originalStart = dateOf(task.start);
      let start = originalStart;
      let end;
      if (startOfDay(originalStart) < leaveStart) {
        end = addWorkingMinutes(task.end, lostMinutes, settings);
      } else {
        start = normalizeWorkingStart(addWorkingMinutes(originalStart, lostMinutes, settings), settings);
        end = addWorkingMinutes(start, remainingMinutes(task), settings);
      }
      task.start = start;
      task.end = end;
      await ScheduleTask.updateOne({ projectId, taskId: task.taskId, status: { $ne: 'done' } }, { $set: { start, end } });
      changedTaskIds.push(task.taskId);
    }
    taskChanges.push({ before, action, replacement: replacement ? { id: replacement.id, name: replacement.name, role: replacement.role } : null, lostMinutes: action === 'reschedule' ? Math.ceil(preview.leaveHours * 60) : 0 });
  }
  await propagateDependencies(projectId, changedTaskIds, settings);
  const leave = await ScheduleLeave.create({ projectId, memberId: body.memberId, leaveDate: preview.leaveDate, leaveHours: preview.leaveHours, leaveType: body.leaveType, affectedTaskIds: preview.taskPlans.map((item) => item.taskId), taskChanges, createdBy: actor.id });
  return { id: String(leave._id), ...preview, versionId: snapshotVersion.id, taskChanges };
}

async function listVersions(projectId) {
  return ScheduleVersion.find({ projectId }).select('label createdBy createdAt taskCount').sort({ createdAt: -1 }).lean().then((rows) => rows.map((version) => ({ id: String(version._id), projectId, label: version.label, createdBy: String(version.createdBy), createdAt: version.createdAt, taskCount: version.taskCount })));
}

async function getVersion(projectId, versionId) {
  const version = await ScheduleVersion.findOne({ _id: versionId, projectId }).lean();
  if (!version) throw new AppError(404, 'NOT_FOUND', 'Schedule version not found');
  return { id: String(version._id), projectId, label: version.label, createdBy: String(version.createdBy), createdAt: version.createdAt, settings: version.settings, tasks: version.tasks };
}

async function deleteVersion(projectId, versionId) {
  const deleted = await ScheduleVersion.findOneAndDelete({ _id: versionId, projectId }).lean();
  if (!deleted) throw new AppError(404, 'NOT_FOUND', 'Schedule version not found');
  return { id: String(deleted._id), projectId, deleted: true };
}

async function listLeaves(projectId) {
  const rows = await ScheduleLeave.find({ projectId }).populate('memberId', 'name email jobTitle').sort({ leaveDate: -1 }).lean();
  return rows.map((leave) => ({
    id: String(leave._id),
    projectId,
    member: leave.memberId ? { id: String(leave.memberId._id), name: leave.memberId.name, email: leave.memberId.email, role: leave.memberId.jobTitle } : null,
    leaveDate: leave.leaveDate,
    leaveHours: leave.leaveHours,
    leaveType: leave.leaveType,
    affectedTaskIds: leave.affectedTaskIds,
    taskChanges: leave.taskChanges,
    createdAt: leave.createdAt,
  }));
}

function ensurePm(actor) {
  if (actor?.role !== 'PM') throw new AppError(403, 'FORBIDDEN', 'Only the project manager can approve schedule work');
}

function approvalDecision(body = {}) {
  const decision = body.decision ?? 'approved';
  if (!['approved', 'rejected'].includes(decision)) throw new AppError(400, 'INVALID_DECISION', 'Decision must be approved or rejected');
  return decision;
}

function taskApprovalSnapshot(task) {
  return {
    requirementId: task.requirementId,
    requirementRevisionId: task.requirementRevisionId,
    taskRevisionId: task.taskRevisionId,
    phaseId: task.phaseId,
    phaseName: task.phaseName,
    name: task.name,
    description: task.description,
    role: task.role,
    dependencies: task.dependencies,
  };
}

function sameTaskSnapshot(previous, current) {
  if (!previous) return false;
  const fields = ['requirementId', 'requirementRevisionId', 'taskRevisionId', 'phaseId', 'phaseName', 'name', 'description', 'role'];
  return fields.every((field) => (previous[field] ?? null) === (current[field] ?? null))
    && JSON.stringify(previous.dependencies ?? []) === JSON.stringify(current.dependencies ?? []);
}

async function approveTask(projectId, taskId, body, actor) {
  ensurePm(actor);
  const task = await ScheduleTask.findOne({ projectId, taskId });
  if (!task) throw new AppError(404, 'NOT_FOUND', `Task ${taskId} not found`);
  const decision = approvalDecision(body);
  const record = await ScheduleApprovalHistory.create({
    projectId, taskId, approvalType: 'task', decision,
    requirementRevisionId: task.requirementRevisionId,
    taskRevisionId: task.taskRevisionId,
    originalMlEstimateMinutes: task.originalMlEstimateMinutes,
    pmAdjustedEstimateMinutes: task.pmAdjustedEstimateMinutes,
    approvedEstimateMinutes: task.approvedEstimateMinutes,
    taskSnapshot: taskApprovalSnapshot(task),
    comment: body.comment ?? '', reviewedBy: actor.id,
  });
  task.approvalStatus = decision;
  await task.save();
  return { projectId, taskId, approvalStatus: task.approvalStatus, historyId: String(record._id), reviewedAt: record.createdAt };
}

async function approveDuration(projectId, taskId, body, actor) {
  ensurePm(actor);
  const task = await ScheduleTask.findOne({ projectId, taskId });
  if (!task) throw new AppError(404, 'NOT_FOUND', `Task ${taskId} not found`);
  const decision = approvalDecision(body);
  const approvedEstimateMinutes = body.approvedEstimateMinutes
    ?? task.pmAdjustedEstimateMinutes ?? task.originalMlEstimateMinutes ?? task.estimateMinutes;
  if (decision === 'approved' && (!Number.isInteger(approvedEstimateMinutes) || approvedEstimateMinutes < 1)) {
    throw new AppError(400, 'INVALID_ESTIMATE', 'Approved estimate must be a positive whole number of minutes');
  }
  const record = await ScheduleApprovalHistory.create({
    projectId, taskId, approvalType: 'duration', decision,
    requirementRevisionId: task.requirementRevisionId,
    taskRevisionId: task.taskRevisionId,
    originalMlEstimateMinutes: task.originalMlEstimateMinutes,
    pmAdjustedEstimateMinutes: task.pmAdjustedEstimateMinutes,
    approvedEstimateMinutes: decision === 'approved' ? approvedEstimateMinutes : null,
    comment: body.comment ?? '', reviewedBy: actor.id,
  });
  task.durationApprovalStatus = decision;
  task.approvedEstimateMinutes = decision === 'approved' ? approvedEstimateMinutes : null;
  await task.save();
  return { projectId, taskId, durationApprovalStatus: task.durationApprovalStatus, approvedEstimateMinutes: task.approvedEstimateMinutes, historyId: String(record._id), reviewedAt: record.createdAt };
}

async function detectStaleApprovals(projectId) {
  const [tasks, history] = await Promise.all([
    getTasks(projectId),
    ScheduleApprovalHistory.find({ projectId, approvalType: { $in: ['task', 'duration', 'project'] } }).sort({ createdAt: -1 }).lean(),
  ]);
  const latest = new Map();
  for (const entry of history) {
    const key = entry.approvalType === 'project' ? 'project' : `${entry.taskId}:${entry.approvalType}`;
    if (!latest.has(key)) latest.set(key, entry);
  }
  const staleTasks = [];
  const staleDurations = [];
  for (const task of tasks) {
    const taskApproval = latest.get(`${task.taskId}:task`);
    const durationApproval = latest.get(`${task.taskId}:duration`);
    const taskStale = taskApproval?.decision === 'approved' && !sameTaskSnapshot(taskApproval.taskSnapshot, taskApprovalSnapshot(task));
    const durationStale = durationApproval?.decision === 'approved' && (
      (durationApproval.requirementRevisionId ?? null) !== (task.requirementRevisionId ?? null)
      || (durationApproval.taskRevisionId ?? null) !== (task.taskRevisionId ?? null)
      || (durationApproval.originalMlEstimateMinutes ?? null) !== (task.originalMlEstimateMinutes ?? null)
      || (durationApproval.pmAdjustedEstimateMinutes ?? null) !== (task.pmAdjustedEstimateMinutes ?? null)
      || (durationApproval.approvedEstimateMinutes ?? null) !== (task.approvedEstimateMinutes ?? null)
    );
    if (taskStale) staleTasks.push(task.taskId);
    if (durationStale) staleDurations.push(task.taskId);
    if ((taskStale && task.approvalStatus !== 'stale') || (durationStale && task.durationApprovalStatus !== 'stale')) {
      const fields = {};
      if (taskStale) fields.approvalStatus = 'stale';
      if (durationStale) fields.durationApprovalStatus = 'stale';
      await ScheduleTask.updateOne({ projectId, taskId: task.taskId }, { $set: fields });
    }
  }
  const projectApproval = latest.get('project');
  const currentProjectSnapshot = tasks.map((task) => ({
    taskId: task.taskId,
    requirementRevisionId: task.requirementRevisionId ?? null,
    taskRevisionId: task.taskRevisionId ?? null,
    approvedEstimateMinutes: task.approvedEstimateMinutes ?? null,
  })).sort((a, b) => a.taskId.localeCompare(b.taskId));
  const projectApprovalStale = projectApproval?.decision === 'approved'
    && JSON.stringify(projectApproval.taskSnapshot ?? []) !== JSON.stringify(currentProjectSnapshot);
  return { projectId, staleTaskIds: staleTasks, staleDurationTaskIds: staleDurations, projectApprovalStale };
}

async function approveProject(projectId, body, actor) {
  ensurePm(actor);
  const decision = approvalDecision(body);
  const tasks = await getTasks(projectId);
  const schedulableTasks = tasks.filter((task) => task.approvalStatus !== 'rejected');
  if (decision === 'approved' && schedulableTasks.length === 0) {
    throw new AppError(
      409,
      'NO_SCHEDULE_TASKS',
      'Cannot approve a project without schedule tasks',
    );
  }
  if (decision === 'approved') {
    const stale = await detectStaleApprovals(projectId);
    const notReady = schedulableTasks.filter((task) => {
      const current = stale.staleTaskIds.includes(task.taskId) || stale.staleDurationTaskIds.includes(task.taskId);
      return current || task.approvalStatus !== 'approved' || task.durationApprovalStatus !== 'approved' || !task.approvedEstimateMinutes;
    }).map((task) => task.taskId);
    if (notReady.length) throw new AppError(409, 'TASKS_NOT_APPROVED', 'Every task and duration must have a current approval before project approval', { taskIds: notReady });
  }
  const taskSnapshot = schedulableTasks.map((task) => ({
    taskId: task.taskId,
    requirementRevisionId: task.requirementRevisionId ?? null,
    taskRevisionId: task.taskRevisionId ?? null,
    approvedEstimateMinutes: task.approvedEstimateMinutes ?? null,
  })).sort((a, b) => a.taskId.localeCompare(b.taskId));
  const record = await ScheduleApprovalHistory.create({ projectId, approvalType: 'project', decision, taskSnapshot, comment: body.comment ?? '', reviewedBy: actor.id });
  return { projectId, approvalStatus: decision, taskCount: schedulableTasks.length, rejectedTaskCount: tasks.length - schedulableTasks.length, historyId: String(record._id), reviewedAt: record.createdAt };
}

async function listMilestones(projectId) {
  const tasks = await getTasks(projectId);
  const groups = new Map();
  tasks.filter((task) => task.requirementId).forEach((task) => {
    if (!groups.has(task.requirementId)) groups.set(task.requirementId, []);
    groups.get(task.requirementId).push(task);
  });
  const automatic = [...groups.entries()].map(([requirementId, rows]) => ({
    milestoneId: `requirement:${requirementId}`,
    kind: 'requirement',
    requirementId,
    name: `Requirement complete: ${rows[0].requirementTitle || requirementId}`,
    date: new Date(Math.max(...rows.map((task) => dateOf(task.end).getTime()))),
    completed: rows.every((task) => task.status === 'done'),
  }));
  if (tasks.length) automatic.push({
    milestoneId: 'project:completion',
    kind: 'project',
    requirementId: null,
    name: 'Project completion / launch',
    date: new Date(Math.max(...tasks.map((task) => dateOf(task.end).getTime()))),
    completed: tasks.every((task) => task.status === 'done'),
  });

  for (const next of automatic) {
    const current = await ScheduleMilestone.findOne({ projectId, milestoneId: next.milestoneId });
    if (!current) {
      await ScheduleMilestone.create({ projectId, ...next, scheduledDate: next.kind === 'manual' ? null : next.date });
      continue;
    }
    if (current.removed) continue;
    const plannedDate = current.scheduledDate ?? current.date;
    const scheduleChanged = plannedDate.getTime() !== next.date.getTime();
    const newlyCompleted = !current.completed && next.completed;
    if (newlyCompleted && current.date.getTime() !== next.date.getTime()) {
      current.dateHistory.push({ date: current.date, recordedAt: new Date() });
      current.date = next.date;
      current.scheduledDate = next.date;
    } else if (!current.completed && scheduleChanged) {
      current.dateHistory.push({ date: current.date, recordedAt: new Date() });
      current.date = next.date;
      current.scheduledDate = next.date;
    } else if (!current.scheduledDate) {
      current.scheduledDate = next.date;
    }
    current.name = next.name;
    current.completed = current.completed || next.completed;
    await current.save();
  }
  return ScheduleMilestone.find({ projectId, removed: { $ne: true } }).sort({ date: 1, name: 1 }).lean();
}

async function createMilestone(projectId, body) {
  const milestone = await ScheduleMilestone.create({
    projectId,
    milestoneId: `manual:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
    kind: 'manual',
    name: body.name,
    date: dateOf(body.date),
  });
  return milestone.toObject();
}

async function updateMilestone(projectId, milestoneId, body) {
  const milestone = await ScheduleMilestone.findOne({ projectId, milestoneId });
  if (!milestone) throw new AppError(404, 'NOT_FOUND', 'Milestone not found');
  if (body.date !== undefined) {
    const date = dateOf(body.date);
    if (milestone.date.getTime() !== date.getTime()) {
      milestone.dateHistory.push({ date: milestone.date, recordedAt: new Date() });
      milestone.date = date;
    }
  }
  if (body.completed !== undefined) milestone.completed = body.completed;
  await milestone.save();
  return milestone.toObject();
}

async function deleteMilestone(projectId, milestoneId) {
  const milestone = await ScheduleMilestone.findOne({ projectId, milestoneId });
  if (!milestone) throw new AppError(404, 'NOT_FOUND', 'Milestone not found');
  if (milestone.kind === 'manual') await milestone.deleteOne();
  else { milestone.removed = true; await milestone.save(); }
  return { milestoneId, deleted: true };
}

module.exports = { getSchedule, listTasks, listMilestones, createMilestone, updateMilestone, deleteMilestone, createTask, importTasks, updateTask, deleteTask, getSettings, updateSettings, previewPlan, applyPlan, previewLeave, applyLeave, listLeaves, listVersions, saveVersion, getVersion, deleteVersion, approveTask, approveDuration, detectStaleApprovals, approveProject };
