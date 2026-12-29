'use strict';
const AppError = require('../../shared/AppError');
const intelligentTaskEngine = require('../../shared/intelligentTaskEngineClient');
const { ScheduleTask } = require('../schedule/models/ScheduleTask');

function safePart(value) {
  return String(value).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 36) || 'task';
}

function normalizeDeveloperRole(value) {
  const role = String(value ?? '').trim();
  return /\b(software|front[ -]?end|back[ -]?end|full[ -]?stack) developer\b/i.test(role)
    ? 'Software Developer'
    : role;
}

function recommendedRole(item) {
  const configured = Array.isArray(item.required_roles)
    ? [...new Set(item.required_roles.map((role) => normalizeDeveloperRole(typeof role === 'string' ? role : role?.name)).filter(Boolean))]
    : [];
  if (configured.length) return configured.join(', ');
  if (String(item.role ?? '').trim()) return normalizeDeveloperRole(item.role);

  const text = `${item.subtask_name ?? ''} ${item.task_name ?? ''} ${item.name ?? ''} ${item.description ?? ''}`.toLowerCase();
  if (/\b(test|testing|verify|verification|validate|validation|quality assurance|qa)\b/.test(text)) return 'QA Engineer';
  if (/\b(analy[sz]e|analysis|requirements|acceptance criteria|investigate|research|plan)\b/.test(text)) return 'Business Analyst';
  if (/\b(database|schema|storage|store|query|migration|data model)\b/.test(text)) return 'Database Developer';
  if (/\b(interface|frontend|front end|screen|form|display|dashboard|visual)\b/.test(text)) return 'Frontend Developer';
  return 'Software Developer';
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
  // V18 may return generated parent tasks inside `generator` when a later
  // analysis stage stops. Preserve those tasks for PM review.
  const parents = result?.generated_tasks ?? result?.generator?.generated_tasks ?? [];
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
  let usedFallback = false;
  if (!executable.length) {
    // Keep project review unblocked when the model cannot decompose an
    // individual requirement. These concrete work items remain PM-editable.
    const title = String(options.title ?? '').trim() || 'requirement';
    const description = String(options.description ?? '').trim() || title;
    const fallback = [
      ['ANALYZE', `Analyze ${title}`, `Review ${description} and identify the implementation details and edge cases.`, 'Business Analyst'],
      ['IMPLEMENT', `Implement ${title}`, `Build the application changes required by: ${description}`, 'Software Developer'],
      ['VERIFY', `Verify ${title}`, `Check that the implementation satisfies the requirement: ${description}`, 'QA Engineer'],
    ];
    for (const [key, name, taskDescription, role] of fallback) {
      const item = { task_id: `FALLBACK-${key}`, task_name: name, description: taskDescription, role };
      executable.push({ item, parent: item, parentId: item.task_id, sourceId: item.task_id });
    }
    usedFallback = true;
  }

  const ids = new Map(executable.map(({ sourceId }) => [String(sourceId), `ITE-${safePart(reqId)}-${safePart(sourceId)}`]));
  const executableBySource = new Map();
  for (const { item, parent, parentId, sourceId } of executable) {
    const parentSources = executableBySource.get(parentId) ?? [];
    parentSources.push(String(sourceId));
    executableBySource.set(parentId, parentSources);
    executableBySource.set(String(sourceId), [String(sourceId)]);
  }
  const dependencyLists = new Map(executable.map(({ sourceId }) => [String(sourceId), []]));
  const dependencyLinkLists = new Map(executable.map(({ sourceId }) => [String(sourceId), []]));
  for (const edge of result?.final_dependencies ?? []) {
    const rawType = String(edge.dependency_type ?? edge.type ?? '').trim().toUpperCase().replace(/[\s-]+/g, '_');
    const typeAliases = { FINISH_TO_START: 'FS', START_TO_START: 'SS', FINISH_TO_FINISH: 'FF', START_TO_FINISH: 'SF' };
    const type = typeAliases[rawType] ?? (['FS', 'SS', 'FF', 'SF'].includes(rawType) ? rawType : 'FS');
    const predecessors = executableBySource.get(String(edge.predecessor)) ?? [];
    const successors = executableBySource.get(String(edge.successor)) ?? [];
    for (const predecessor of predecessors) {
      for (const successor of successors) {
        if (predecessor !== successor && dependencyLists.has(successor)) {
          dependencyLists.get(successor).push(predecessor);
          dependencyLinkLists.get(successor).push({ predecessorTaskId: predecessor, type });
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
          role: recommendedRole(item),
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
          dependencies: [...new Set(dependencyLists.get(String(sourceId)) ?? [])].map((id) => ids.get(id)).filter(Boolean),
          dependencyLinks: [...new Map((dependencyLinkLists.get(String(sourceId)) ?? []).map((link) => [`${link.predecessorTaskId}:${link.type}`, link])).values()].map((link) => ({ predecessorTaskId: ids.get(link.predecessorTaskId), type: link.type })).filter((link) => link.predecessorTaskId),
        } },
        upsert: true,
      },
    };
  });
  const writeResult = await ScheduleTask.bulkWrite(writes, { ordered: true });
  // Existing pending tasks can predate role persistence. Fill only blank
  // pending role fields; approved tasks remain unchanged for PM review.
  const roleBackfills = executable.flatMap(({ item, sourceId }) => {
    const role = recommendedRole(item);
    return role ? [{ updateOne: {
      filter: { projectId, taskId: ids.get(String(sourceId)), role: '', approvalStatus: 'pending' },
      update: { $set: { role } },
    } }] : [];
  });
  if (roleBackfills.length) await ScheduleTask.bulkWrite(roleBackfills, { ordered: true });
  const tasks = await ScheduleTask.find({ projectId, requirementId: reqId }).sort({ taskId: 1 }).lean();
  return {
    requirementId: reqId,
    generatedCount: executable.length,
    generationSource: usedFallback ? 'review_fallback' : 'ml',
    createdCount: writeResult.upsertedCount,
    existingCount: writeResult.matchedCount,
    tasks: tasks.map((task) => ({ taskId: task.taskId, name: task.name, phaseName: task.phaseName, approvalStatus: task.approvalStatus })),
  };
}

async function estimateDurations(projectId, reqId, options = {}) {
  const requirement = { requirementId: reqId, title: options.title, description: options.description };
  const allTasks = await ScheduleTask.find({ projectId, requirementId: reqId }).sort({ taskId: 1 }).lean();
  const tasks = allTasks.filter((task) => task.approvalStatus !== 'rejected');
  if (!tasks.length) throw new AppError(409, 'NO_APPROVED_TASKS', 'There are no approved tasks to estimate for this requirement');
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
