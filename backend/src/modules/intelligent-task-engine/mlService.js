'use strict';
const AppError = require('../../shared/AppError');
const intelligentTaskEngine = require('../../shared/intelligentTaskEngineClient');
const { ScheduleTask } = require('../schedule/models/ScheduleTask');

function safePart(value) {
  return String(value).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 36) || 'task';
}

function generationBody(requirement, options) {
  return {
    requirement_id: requirement.requirementId,
    description: [requirement.title, requirement.description].filter(Boolean).join('. '),
    acceptance_criteria: options.acceptanceCriteria,
    project_config: options.projectConfig,
    domain_id: options.domainId,
    min_confidence: options.minConfidence,
  };
}

async function generateTasks(projectId, reqId, options = {}) {
  const requirement = { requirementId: reqId, title: options.title, description: options.description };

  const response = await intelligentTaskEngine.generateTasks(generationBody(requirement, options));
  const result = response.result;
  const parents = result?.generated_tasks ?? [];
  const executable = [];
  for (const parent of parents) {
    const parentId = String(parent.task_id ?? parent.id ?? '');
    const children = parent.subtasks ?? [];
    if (children.length) {
      for (const child of children) executable.push({ item: child, parent, parentId, sourceId: child.subtask_id ?? child.task_id ?? child.id });
    } else {
      executable.push({ item: parent, parent, parentId, sourceId: parent.task_id ?? parent.id });
    }
  }
  if (!executable.length) throw new AppError(502, 'EMPTY_ML_RESULT', 'The ML service returned no executable tasks');

  const ids = new Map(executable.map(({ sourceId }) => [String(sourceId), `ITE-${safePart(reqId)}-${safePart(sourceId)}`]));
  const executableBySource = new Map();
  for (const { item, parent, parentId, sourceId } of executable) {
    const parentSources = executableBySource.get(parentId) ?? [];
    parentSources.push(String(sourceId));
    executableBySource.set(parentId, parentSources);
    executableBySource.set(String(sourceId), [String(sourceId)]);
  }
  const dependencyLists = new Map(executable.map(({ sourceId }) => [String(sourceId), []]));
  for (const edge of result.final_dependencies ?? []) {
    const predecessors = executableBySource.get(String(edge.predecessor)) ?? [];
    const successors = executableBySource.get(String(edge.successor)) ?? [];
    for (const predecessor of predecessors) {
      for (const successor of successors) {
        if (predecessor !== successor && dependencyLists.has(successor)) {
          dependencyLists.get(successor).push(predecessor);
        }
      }
    }
  }

  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const writes = executable.map(({ item, parent, parentId, sourceId }) => {
    const taskId = ids.get(String(sourceId));
    return {
      updateOne: {
        filter: { projectId, taskId },
        update: { $setOnInsert: {
          projectId,
          taskId,
          requirementId: reqId,
          phaseId: parentId && parentId !== String(sourceId) ? `ITE-${safePart(reqId)}-${safePart(parentId)}` : '',
          phaseName: parentId && parentId !== String(sourceId) ? (parent.task_name ?? parent.name ?? '') : '',
          name: item.subtask_name ?? item.task_name ?? item.name ?? 'Generated task',
          description: item.description ?? item.task_description ?? '',
          role: '',
          estimateMinutes: 480,
          originalMlEstimateMinutes: null,
          approvalStatus: 'pending',
          durationApprovalStatus: 'pending',
          assigneeIds: [],
          originalAssigneeIds: [],
          start,
          end,
          baselineStart: start,
          baselineEnd: end,
          dependencies: (dependencyLists.get(String(sourceId)) ?? []).map((id) => ids.get(id)).filter(Boolean),
        } },
        upsert: true,
      },
    };
  });
  const writeResult = await ScheduleTask.bulkWrite(writes, { ordered: true });
  const tasks = await ScheduleTask.find({ projectId, requirementId: reqId }).sort({ taskId: 1 }).lean();
  return {
    requirementId: reqId,
    generatedCount: executable.length,
    createdCount: writeResult.upsertedCount,
    existingCount: writeResult.matchedCount,
    tasks: tasks.map((task) => ({ taskId: task.taskId, name: task.name, phaseName: task.phaseName, approvalStatus: task.approvalStatus })),
  };
}

async function estimateDurations(projectId, reqId, options = {}) {
  const requirement = { requirementId: reqId, title: options.title, description: options.description };
  const tasks = await ScheduleTask.find({ projectId, requirementId: reqId }).sort({ taskId: 1 }).lean();
  if (!tasks.length) throw new AppError(409, 'NO_GENERATED_TASKS', 'Generate and persist tasks before estimating durations');
  if (tasks.some((task) => task.approvalStatus !== 'approved')) {
    throw new AppError(409, 'TASKS_NOT_APPROVED', 'A PM must approve every generated task before duration estimation');
  }
  if (tasks.some((task) => task.originalMlEstimateMinutes != null || task.durationApprovalStatus === 'approved')) {
    throw new AppError(409, 'DURATION_ALREADY_ESTIMATED', 'These tasks already have ML duration estimates');
  }

  const parentMap = new Map();
  for (const task of tasks) {
    const key = task.phaseId || `standalone:${task.taskId}`;
    if (!parentMap.has(key)) {
      parentMap.set(key, task.phaseId
        ? { task_id: task.phaseId, task_name: task.phaseName || 'Generated work', subtasks: [] }
        : { task_id: task.taskId, task_name: task.name, subtasks: [] });
    }
    if (task.phaseId) parentMap.get(key).subtasks.push({
      task_id: task.taskId,
      subtask_id: task.taskId,
      subtask_name: task.name,
      description: task.description,
      parent_task_id: task.phaseId,
      task_type: task.phaseName,
    });
  }
  const approvedTasks = {
    parent_tasks: [...parentMap.values()],
    subtasks: [...parentMap.values()].flatMap((parent) => parent.subtasks),
    dependencies: tasks.flatMap((task) => task.dependencies.map((dependency) => ({ predecessor: dependency, successor: task.taskId }))),
  };
  const response = await intelligentTaskEngine.estimateDurations({
    ...generationBody(requirement, options),
    approved_tasks: approvedTasks,
  });
  const estimates = new Map((response.result?.subtask_estimates ?? []).map((item) => [String(item.task_id), item]));
  if (estimates.size !== tasks.length || tasks.some((task) => !estimates.has(task.taskId))) {
    throw new AppError(502, 'INCOMPLETE_ML_RESULT', 'The ML service did not return a duration for every approved task');
  }

  const writes = tasks.map((task) => {
    const estimate = Math.max(1, Math.round(Number(estimates.get(task.taskId).estimated_effort_hours) * 60));
    if (!Number.isFinite(estimate)) throw new AppError(502, 'INVALID_ML_ESTIMATE', `Invalid duration returned for ${task.taskId}`);
    return { updateOne: { filter: { projectId, taskId: task.taskId, originalMlEstimateMinutes: null }, update: { $set: {
      originalMlEstimateMinutes: estimate,
      estimateMinutes: estimate,
      durationApprovalStatus: 'pending',
      approvedEstimateMinutes: null,
    } } } };
  });
  await ScheduleTask.bulkWrite(writes, { ordered: true });
  return { requirementId: reqId, estimatedCount: tasks.length, tasks: tasks.map((task) => ({
    taskId: task.taskId,
    estimatedEffortHours: estimates.get(task.taskId).estimated_effort_hours,
    estimateMinutes: Math.max(1, Math.round(Number(estimates.get(task.taskId).estimated_effort_hours) * 60)),
    durationApprovalStatus: 'pending',
  })) };
}

module.exports = { generateTasks, estimateDurations };
