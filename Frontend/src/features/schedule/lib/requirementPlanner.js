import { startOfDay } from "./scheduleUtils";
import { addWorkingMinutes, normalizeWorkingStart, workingDaysBetween } from "../context/WorkCalendarContext";
import { getSprintWindow } from "./projectSprints";

const BASELINE_HOURS_PER_DAY = 8;
const HOURS_PER_STORY_POINT = 4;

export function getTaskEffortMinutes(task, settings) {
  if (Number(task.durationMinutes) > 0) return Number(task.durationMinutes);
  if (Number(task.estimatedEffortHours) > 0) return Number(task.estimatedEffortHours) * 60;
  if (Number(task.durationDays) > 0) return Number(task.durationDays) * BASELINE_HOURS_PER_DAY * 60;
  if (task.start && task.end) return workingDaysBetween(task.start, task.end, [1, 2, 3, 4, 5]) * BASELINE_HOURS_PER_DAY * 60;
  if (Number(task.storyPoints) > 0) return Number(task.storyPoints) * HOURS_PER_STORY_POINT * 60;
  return Math.max(1, Number(settings?.hoursPerDay) || BASELINE_HOURS_PER_DAY) * 60;
}

export function getTaskRemainingEffortMinutes(task, settings) {
  const totalMinutes = getTaskEffortMinutes(task, settings);
  if (task.status === "done") return 0;
  const progress = Math.min(100, Math.max(0, Number(task.progress) || 0));
  return Math.ceil(totalMinutes * (100 - progress) / 100);
}

function dependencyIdsFor(task) {
  return task.dependencies?.length
    ? task.dependencies.map((item) => typeof item === "string" ? item : item.id ?? item.predecessorId).filter(Boolean)
    : (task.dependencyDetails ?? []).map((item) => item.predecessorId).filter(Boolean);
}

function assignedMemberCount(task) {
  const assigneeIds = Array.isArray(task.assigneeIds) ? task.assigneeIds : [];
  const uniqueIds = new Set(assigneeIds.filter(Boolean));
  if (task.assigneeId) uniqueIds.add(task.assigneeId);
  return Math.max(1, uniqueIds.size);
}

function isMarkedDone(item) {
  return item?.status === "done" || item?.status === "completed" || Number(item?.progress) >= 100;
}

function isScheduleItemLocked(task, phase) {
  return isMarkedDone(task)
    || isMarkedDone(phase)
    || isMarkedDone(task.parentTask)
    || isMarkedDone(task.requirement)
    || isMarkedDone(task.sprint)
    || [task.parentStatus, task.phaseStatus, task.requirementStatus, task.sprintStatus]
      .some((status) => status === "done" || status === "completed");
}

function topologicalSort(items, getId, getDependencies) {
  const itemById = new Map(items.map((item) => [getId(item), item]));
  const visited = new Set();
  const visiting = new Set();
  const sorted = [];
  const visit = (item) => {
    const id = getId(item);
    if (visited.has(id) || visiting.has(id)) return;
    visiting.add(id);
    getDependencies(item).map((dependencyId) => itemById.get(dependencyId)).filter(Boolean).forEach(visit);
    visiting.delete(id);
    visited.add(id);
    sorted.push(item);
  };
  [...items].sort((a, b) => new Date(a.start) - new Date(b.start)).forEach(visit);
  return sorted;
}

function sprintWindow(anchor, sprintNumber, sprintDays, settings, firstSprintNumber) {
  const window = getSprintWindow(sprintNumber, anchor, firstSprintNumber, settings);
  return { ...window, capacityMinutes: sprintDays * settings.hoursPerDay * 60 };
}

export function snapshotCompletedSprintWindows(phases, settings, projectStart, firstSprintNumber = 1, activeSprint = null) {
  const tasks = phases.flatMap((phase) => phase.tasks ?? []);
  if (!tasks.length) return settings.completedSprints ?? [];
  const initial = projectStart ? new Date(projectStart) : new Date(Math.min(...tasks.map((task) => new Date(task.start).getTime())));
  const anchor = startOfDay(initial);
  const sprintBase = Math.max(1, Number(firstSprintNumber) || 1);
  const taskSprint = new Map();

  tasks.forEach((task) => {
    const explicit = Number.isInteger(task.plannedSprintNumber) && task.plannedSprintNumber > 0
      ? task.plannedSprintNumber
      : Number.isInteger(task.sprintNumber) && task.sprintNumber > 0 ? task.sprintNumber : null;
    if (explicit !== null) {
      taskSprint.set(task.id, explicit);
      return;
    }
    const taskStart = new Date(task.start);
    if (Number.isNaN(taskStart.getTime())) return;
    for (let number = sprintBase; number < sprintBase + 500; number += 1) {
      const window = getSprintWindow(number, anchor, sprintBase, settings);
      const next = getSprintWindow(number + 1, anchor, sprintBase, settings).start;
      if (taskStart >= window.start && taskStart < next) {
        taskSprint.set(task.id, number);
        break;
      }
    }
  });

  const tasksBySprint = new Map();
  tasks.forEach((task) => {
    const number = taskSprint.get(task.id);
    if (!Number.isInteger(number)) return;
    if (!tasksBySprint.has(number)) tasksBySprint.set(number, []);
    tasksBySprint.get(number).push(task);
  });

  const completed = [...tasksBySprint.entries()]
    .filter(([, sprintTasks]) => sprintTasks.length > 0 && sprintTasks.every((task) => isScheduleItemLocked(task, phases.find((phase) => phase.tasks?.includes(task)))))
    .map(([number]) => {
      const window = getSprintWindow(number, anchor, sprintBase, settings);
      const useActiveDates = Number(activeSprint?.number) === number && activeSprint?.startDate && activeSprint?.endDate;
      const start = useActiveDates ? new Date(activeSprint.startDate) : window.start;
      const end = useActiveDates ? new Date(activeSprint.endDate) : window.end;
      const workingDays = useActiveDates
        ? workingDaysBetween(start, end, settings.workdays)
        : window.workingDays;
      return { number, start: start.toISOString(), end: end.toISOString(), workingDays };
    });
  const merged = new Map((settings.completedSprints ?? []).map((sprint) => [Number(sprint.number), sprint]));
  completed.forEach((sprint) => { if (!merged.has(sprint.number)) merged.set(sprint.number, sprint); });
  return [...merged.values()].sort((a, b) => Number(a.number) - Number(b.number));
}

export function calculateRequirementSprintPlan(phases, settings, projectStart, firstSprintNumber = 1) {
  const phaseByTaskId = new Map();
  const tasks = phases.flatMap((phase) => (phase.tasks ?? []).map((task) => {
    phaseByTaskId.set(task.id, phase);
    return task;
  }));
  if (!tasks.length) return { requirements: [], updates: [], sprintDays: Number(settings.sprintDays) || 10 };

  const tasksById = new Map(tasks.map((task) => [task.id, task]));
  const groupsById = new Map();
  tasks.forEach((task) => {
    const requirementId = task.requirementId || "unlinked";
    if (!groupsById.has(requirementId)) groupsById.set(requirementId, { id: requirementId, title: task.requirementTitle || task.requirement || requirementId, tasks: [] });
    groupsById.get(requirementId).tasks.push(task);
  });

  const groups = [...groupsById.values()];
  const orderedTasks = topologicalSort(tasks, (task) => task.id, dependencyIdsFor);
  const initial = projectStart ? new Date(projectStart) : new Date(Math.min(...tasks.map((task) => new Date(task.start).getTime())));
  const anchor = startOfDay(initial);
  const sprintDays = Math.max(1, Number(settings.sprintDays) || 10);
  const sprintBase = Math.max(1, Number(firstSprintNumber) || 1);
  const updates = [];
  const lockedTasks = tasks.filter((task) => isScheduleItemLocked(task, phaseByTaskId.get(task.id)));
  const occupiedLockedSprints = new Set((settings.completedSprints ?? []).map((sprint) => Number(sprint.number)).filter((number) => Number.isInteger(number) && number > 0));
  lockedTasks.forEach((task) => {
    const sprintNumber = task.status === "done" ? task.sprintNumber ?? task.plannedSprintNumber : task.plannedSprintNumber ?? task.sprintNumber;
    if (Number.isInteger(sprintNumber) && sprintNumber > 0) occupiedLockedSprints.add(sprintNumber);
  });
  const previousOpenSprintNumbers = [...new Set(tasks
    .filter((task) => !isScheduleItemLocked(task, phaseByTaskId.get(task.id)))
    .map((task) => task.plannedSprintNumber)
    .filter((number) => Number.isInteger(number) && number > 0))].sort((a, b) => a - b);
  const compactedSprintByPreviousNumber = new Map();
  let nextCompactSprint = Math.max(sprintBase, ...[...occupiedLockedSprints].map((number) => number + 1));
  previousOpenSprintNumbers.forEach((previousSprint) => {
    while (occupiedLockedSprints.has(nextCompactSprint)) nextCompactSprint += 1;
    compactedSprintByPreviousNumber.set(previousSprint, nextCompactSprint);
    nextCompactSprint += 1;
  });
  const compactedRequirementIds = new Set();
  const previousPlannedSprintByTask = new Map(tasks.map((task) => {
    const previousSprint = task.plannedSprintNumber;
    const compactedSprint = Number.isInteger(previousSprint) && previousSprint > 0
      ? (isScheduleItemLocked(task, phaseByTaskId.get(task.id)) ? previousSprint : compactedSprintByPreviousNumber.get(previousSprint) ?? previousSprint)
      : null;
    if (compactedSprint !== null && compactedSprint !== previousSprint && task.requirementId) compactedRequirementIds.add(task.requirementId);
    return [task.id, compactedSprint];
  }));
  const scheduledEnds = new Map(lockedTasks.map((task) => [task.id, task.end]));
  const plannedSprintByTask = new Map(tasks.flatMap((task) => {
    if (isScheduleItemLocked(task, phaseByTaskId.get(task.id))) return [[task.id, Number.isInteger(task.sprintNumber) ? task.sprintNumber : previousPlannedSprintByTask.get(task.id) ?? sprintBase]];
    const previousSprint = previousPlannedSprintByTask.get(task.id);
    return previousSprint ? [[task.id, previousSprint]] : [];
  }));
  const minutesBySprint = new Map();
  orderedTasks.forEach((task) => {
    if (isScheduleItemLocked(task, phaseByTaskId.get(task.id))) return;
    const remainingEffortMinutes = getTaskRemainingEffortMinutes(task, settings);
    if (remainingEffortMinutes <= 0) return;
    // Effort is person-hours. Parallel assignees reduce elapsed schedule time
    // while leaving the task's recorded effort unchanged.
    const remainingDurationMinutes = Math.ceil(remainingEffortMinutes / assignedMemberCount(task));

    const dependencyIds = dependencyIdsFor(task);
    const dependencyFinishDates = dependencyIds
      .map((id) => scheduledEnds.get(id) ?? tasksById.get(id)?.end)
      .filter(Boolean)
      .map((date) => new Date(date));
    const dependencyFinish = dependencyFinishDates.length
      ? new Date(Math.max(...dependencyFinishDates.map((date) => date.getTime())))
      : anchor;
    const dependencySprint = dependencyIds.reduce((latest, id) => Math.max(latest, plannedSprintByTask.get(id) ?? sprintBase), sprintBase);

    // Existing sprint assignments are stable anchors. New capacity settings
    // may push work later, but a replan will not pull it into an earlier sprint.
    let assignedSprint = Math.max(dependencySprint, previousPlannedSprintByTask.get(task.id) ?? sprintBase);
    let assignedWindow;
    let start;
    let end;
    let overCapacity = false;
    for (let attempt = 0; attempt < 500; attempt += 1) {
      if ((settings.completedSprints ?? []).some((sprint) => Number(sprint.number) === assignedSprint)) {
        assignedSprint += 1;
        continue;
      }
      assignedWindow = sprintWindow(anchor, assignedSprint, sprintDays, settings, sprintBase);
      const usedMinutes = minutesBySprint.get(assignedSprint) ?? 0;
      const canFitEffort = usedMinutes + remainingDurationMinutes <= assignedWindow.capacityMinutes;
      const oversizedTask = remainingDurationMinutes > assignedWindow.capacityMinutes && usedMinutes === 0;
      if (!canFitEffort && !oversizedTask) {
        assignedSprint += 1;
        continue;
      }

      const earliestStart = dependencyFinish > assignedWindow.start ? dependencyFinish : assignedWindow.start;
      start = normalizeWorkingStart(earliestStart, settings);
      end = addWorkingMinutes(start, remainingDurationMinutes, settings);
      const windowEnd = new Date(assignedWindow.end);
      windowEnd.setHours(23, 59, 59, 999);
      if (start > windowEnd || (end > windowEnd && !oversizedTask)) {
        assignedSprint += 1;
        continue;
      }
      overCapacity = oversizedTask;
      minutesBySprint.set(assignedSprint, usedMinutes + remainingDurationMinutes);
      break;
    }
    if (!start || !end) return;

    plannedSprintByTask.set(task.id, assignedSprint);
    updates.push({ task, start: start.toISOString(), end: end.toISOString(), durationMinutes: getTaskEffortMinutes(task, settings), remainingDurationMinutes: remainingEffortMinutes, plannedDurationMinutes: remainingDurationMinutes, plannedSprintNumber: assignedSprint, overCapacity });
    scheduledEnds.set(task.id, end.toISOString());
  });

  // The first pass preserves task-level dependency scheduling. If it spread a
  // requirement across sprints, reschedule that requirement as one unit into
  // the first later sprint with enough remaining capacity.
  const deferredRequirements = new Set(compactedRequirementIds);
  const overCapacityByRequirement = new Map();
  const requirementUnits = [...groupsById.entries()]
    .filter(([id]) => id !== "unlinked")
    .map(([id, group]) => ({ id, group, dependencies: new Set() }));
  const requirementUnitById = new Map(requirementUnits.map((unit) => [unit.id, unit]));
  requirementUnits.forEach((unit) => unit.group.tasks.forEach((task) => dependencyIdsFor(task).forEach((dependencyId) => {
    const predecessorRequirement = tasksById.get(dependencyId)?.requirementId;
    if (predecessorRequirement && predecessorRequirement !== unit.id && requirementUnitById.has(predecessorRequirement)) unit.dependencies.add(predecessorRequirement);
  })));
  const orderedRequirementUnits = topologicalSort(requirementUnits, (unit) => unit.id, (unit) => [...unit.dependencies]);
  orderedRequirementUnits.forEach(({ group, id: requirementId }) => {
    const groupUpdates = updates.filter((update) => update.task.requirementId === requirementId);
    if (!groupUpdates.length) return;
    const currentSprints = [...new Set(groupUpdates.map((update) => update.plannedSprintNumber))];
    const groupUpdateIds = new Set(groupUpdates.map((update) => update.task.id));
    const previousGroupSprints = groupUpdates.map((update) => previousPlannedSprintByTask.get(update.task.id)).filter(Number.isInteger);
    const previousGroupMinSprint = previousGroupSprints.length ? Math.min(...previousGroupSprints) : null;
    const previousGroupMaxSprint = previousGroupSprints.length ? Math.max(...previousGroupSprints) : null;
    const firstRequiredSprint = groupUpdates.reduce((latest, update) => Math.max(latest, ...dependencyIdsFor(update.task)
      .filter((id) => !groupUpdateIds.has(id))
      .map((id) => plannedSprintByTask.get(id) ?? sprintBase)), sprintBase);
    if (currentSprints.length < 2) {
      if ((!previousGroupSprints.length && currentSprints[0] > firstRequiredSprint)
        || (previousGroupMaxSprint !== null && currentSprints[0] > previousGroupMaxSprint)) deferredRequirements.add(requirementId);
      return;
    }
    const durationFor = (update) => Math.ceil(update.remainingDurationMinutes / assignedMemberCount(update.task));
    const totalDuration = groupUpdates.reduce((sum, update) => sum + durationFor(update), 0);

    groupUpdates.forEach((update) => {
      const duration = durationFor(update);
      minutesBySprint.set(update.plannedSprintNumber, Math.max(0, (minutesBySprint.get(update.plannedSprintNumber) ?? 0) - duration));
    });

    const groupTasksInOrder = orderedTasks.filter((task) => groupUpdateIds.has(task.id));
    const groupFloorSprint = Math.max(firstRequiredSprint, previousGroupMaxSprint ?? sprintBase);
    const firstCandidate = groupFloorSprint;
    let placedInSprint = null;
    let proposals = [];
    for (let candidate = firstCandidate; candidate < firstCandidate + 500; candidate += 1) {
      if ((settings.completedSprints ?? []).some((sprint) => Number(sprint.number) === candidate)) continue;
      const window = sprintWindow(anchor, candidate, sprintDays, settings, sprintBase);
      const used = minutesBySprint.get(candidate) ?? 0;
      const oversizedRequirement = used === 0 && totalDuration > window.capacityMinutes;
      if (used + totalDuration > window.capacityMinutes && !oversizedRequirement) continue;

      const localEnds = new Map(scheduledEnds);
      groupUpdateIds.forEach((id) => localEnds.delete(id));
      const trial = [];
      let outsideWindow = false;
      for (const task of groupTasksInOrder) {
        const update = groupUpdates.find((item) => item.task.id === task.id);
        const dependencies = dependencyIdsFor(task);
        const dependencySprint = dependencies.filter((id) => !groupUpdateIds.has(id)).reduce((latest, id) => Math.max(latest, plannedSprintByTask.get(id) ?? candidate), sprintBase);
        if (dependencySprint > candidate) { outsideWindow = true; break; }
        const dependencyFinishes = dependencies.map((id) => localEnds.get(id) ?? tasksById.get(id)?.end).filter(Boolean).map((date) => new Date(date));
        const dependencyFinish = dependencyFinishes.length ? new Date(Math.max(...dependencyFinishes.map((date) => date.getTime()))) : anchor;
        const earliestStart = dependencyFinish > window.start ? dependencyFinish : window.start;
        const start = normalizeWorkingStart(earliestStart, settings);
        const end = addWorkingMinutes(start, durationFor(update), settings);
        const windowEnd = new Date(window.end);
        windowEnd.setHours(23, 59, 59, 999);
        if (start > windowEnd || (end > windowEnd && !oversizedRequirement)) { outsideWindow = true; break; }
        trial.push({ update, start, end });
        localEnds.set(task.id, end.toISOString());
      }
      if (outsideWindow) continue;
      placedInSprint = candidate;
      proposals = trial;
      if (oversizedRequirement) overCapacityByRequirement.set(requirementId, totalDuration - window.capacityMinutes);
      break;
    }

    if (placedInSprint === null) {
      // Keep the first-pass plan if no valid sprint window could be found.
      groupUpdates.forEach((update) => minutesBySprint.set(update.plannedSprintNumber, (minutesBySprint.get(update.plannedSprintNumber) ?? 0) + durationFor(update)));
      deferredRequirements.add(requirementId);
      return;
    }
    if ((!previousGroupSprints.length && placedInSprint > firstRequiredSprint)
      || (previousGroupMaxSprint !== null && (placedInSprint > previousGroupMaxSprint || previousGroupMinSprint < previousGroupMaxSprint))) deferredRequirements.add(requirementId);
    minutesBySprint.set(placedInSprint, (minutesBySprint.get(placedInSprint) ?? 0) + totalDuration);
    proposals.forEach(({ update, start, end }) => {
      update.start = start.toISOString();
      update.end = end.toISOString();
      update.plannedSprintNumber = placedInSprint;
      update.overCapacity = overCapacityByRequirement.has(requirementId);
      plannedSprintByTask.set(update.task.id, placedInSprint);
      scheduledEnds.set(update.task.id, end.toISOString());
    });
  });

  // Check the final preview against each active assignee's actual task dates.
  // Capacity totals alone can miss two tasks booked at the same time for one person.
  const resourceEntries = new Map();
  const updateByTaskId = new Map(updates.map((update) => [update.task.id, update]));
  tasks.filter((task) => task.status !== "done").forEach((task) => {
    const update = updateByTaskId.get(task.id);
    const start = new Date(update?.start ?? task.start);
    const end = new Date(update?.end ?? task.end);
    const sprintNumber = update?.plannedSprintNumber ?? task.plannedSprintNumber ?? task.sprintNumber;
    if (!Number.isInteger(sprintNumber) || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return;
    const assignees = new Set([...(task.assigneeIds ?? []), ...(task.assigneeId ? [task.assigneeId] : [])].filter(Boolean).map(String));
    assignees.forEach((assigneeId) => {
      const key = `${sprintNumber}:${assigneeId}`;
      if (!resourceEntries.has(key)) resourceEntries.set(key, []);
      resourceEntries.get(key).push({ task, start, end });
    });
  });
  const resourceConflictRequirements = new Set();
  resourceEntries.forEach((entries) => {
    entries.sort((a, b) => a.start - b.start);
    for (let left = 0; left < entries.length; left += 1) {
      for (let right = left + 1; right < entries.length && entries[right].start < entries[left].end; right += 1) {
        if (entries[right].end <= entries[left].start) continue;
        if (entries[left].task.requirementId) resourceConflictRequirements.add(entries[left].task.requirementId);
        if (entries[right].task.requirementId) resourceConflictRequirements.add(entries[right].task.requirementId);
      }
    }
  });

  const requirements = groups.map((group) => {
    const requirementUpdates = updates.filter((update) => (update.task.requirementId || "unlinked") === group.id);
    const sprintNumbers = [...new Set(requirementUpdates.map((update) => update.plannedSprintNumber))].sort((a, b) => a - b);
    const sprint = sprintNumbers[0] ?? group.tasks.map((task) => plannedSprintByTask.get(task.id) ?? task.sprintNumber ?? sprintBase).sort((a, b) => a - b)[0];
    const plannedStart = requirementUpdates.length ? new Date(Math.min(...requirementUpdates.map((update) => new Date(update.start).getTime()))) : new Date(Math.min(...group.tasks.map((task) => new Date(task.start).getTime())));
    const plannedEnd = requirementUpdates.length ? new Date(Math.max(...requirementUpdates.map((update) => new Date(update.end).getTime()))) : new Date(Math.max(...group.tasks.map((task) => new Date(task.end).getTime())));
    const totalMinutes = group.tasks.reduce((sum, task) => sum + getTaskEffortMinutes(task, settings), 0);
    const remainingMinutes = group.tasks.reduce((sum, task) => sum + getTaskRemainingEffortMinutes(task, settings), 0);
    return {
      id: group.id,
      title: group.title,
      taskCount: group.tasks.length,
      sprintNumber: sprint,
      sprintNumbers,
      totalMinutes,
      remainingMinutes,
      start: plannedStart,
      end: plannedEnd,
      overCapacityMinutes: Math.max(overCapacityByRequirement.get(group.id) ?? 0, requirementUpdates.filter((update) => update.overCapacity).reduce((sum, update) => sum + Math.max(0, Math.ceil(update.plannedDurationMinutes / assignedMemberCount(update.task)) - sprintWindow(anchor, update.plannedSprintNumber, sprintDays, settings, sprintBase).capacityMinutes), 0)),
      deferredToNextSprint: deferredRequirements.has(group.id),
      resourceConflict: resourceConflictRequirements.has(group.id),
    };
  }).sort((a, b) => a.sprintNumber - b.sprintNumber || a.start - b.start);

  return { requirements, updates, sprintDays, anchor };
}

export function applyRequirementSprintPlan(phases, settings, projectStart, firstSprintNumber = 1) {
  const plan = calculateRequirementSprintPlan(phases, settings, projectStart, firstSprintNumber);
  const snapshots = plan.updates.map(({ task }) => ({ task, start: task.start, end: task.end, durationMinutes: task.durationMinutes, plannedSprintNumber: task.plannedSprintNumber, remainingDurationMinutes: task.remainingDurationMinutes }));
  plan.updates.forEach(({ task, start, end, durationMinutes, remainingDurationMinutes, plannedSprintNumber }) => {
    Object.assign(task, { start, end, durationMinutes, remainingDurationMinutes, plannedSprintNumber });
  });
  return { ...plan, snapshots };
}
