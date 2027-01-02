import { api } from "../lib/apiClient";

function schedulePath(projectId) {
  return `/projects/${encodeURIComponent(projectId)}/schedule`;
}

export async function fetchSchedulePhases(projectId) {
  if (!projectId) return [];

  const schedule = await api(schedulePath(projectId));

  return (schedule.phases ?? []).map((phase) => {
    const tasks = phase.tasks ?? [];

    const dates = tasks
      .flatMap((task) => [task.start, task.end])
      .filter(Boolean)
      .map((date) => new Date(date).getTime());

    return {
      ...phase,
      start: dates.length
        ? new Date(Math.min(...dates)).toISOString()
        : null,
      end: dates.length
        ? new Date(Math.max(...dates)).toISOString()
        : null,
      tasks: tasks.map((task) => ({
        ...task,
        id: task.id ?? task.taskId,
        name: task.name,
        assigneeId: task.assigneeId ?? task.assigneeIds?.[0] ?? null,
        assigneeIds: task.assigneeIds ?? [],
        requiredAssigneeCount: task.requiredAssigneeCount ?? 1,
        baselineStart: task.baselineStart ?? task.start,
        baselineEnd: task.baselineEnd ?? task.end,
        dependencies: task.dependencies ?? [],
        progress: task.progress ?? 0,
        status: task.status ?? "not-started",
        durationMinutes: task.durationMinutes ?? task.estimateMinutes ?? 0,
        estimatedEffortHours: task.estimatedEffortHours ?? 0,
      })),
    };
  });
}

export async function fetchScheduleTask(projectId, taskId) {
  if (!projectId || !taskId) return null;

  const schedule = await api(schedulePath(projectId));

  return (schedule.tasks ?? []).find(
    (task) => (task.id ?? task.taskId) === taskId
  ) ?? null;
}

export async function fetchScheduleTasks(projectId) {
  if (!projectId) return [];
  return api(`${schedulePath(projectId)}/tasks`);
}

export async function fetchScheduleMilestones(projectId) {
  if (!projectId) return [];
  return api(`${schedulePath(projectId)}/milestones`);
}

export async function createScheduleMilestone(projectId, milestone) {
  return api(`${schedulePath(projectId)}/milestones`, { method: "POST", body: milestone });
}

export async function updateScheduleMilestone(projectId, milestoneId, changes) {
  return api(`${schedulePath(projectId)}/milestones/${encodeURIComponent(milestoneId)}`, { method: "PATCH", body: changes });
}

export async function deleteScheduleMilestone(projectId, milestoneId) {
  return api(`${schedulePath(projectId)}/milestones/${encodeURIComponent(milestoneId)}`, { method: "DELETE" });
}

export async function fetchScheduleLeaves(projectId) {
  if (!projectId) return [];
  return api(`${schedulePath(projectId)}/leaves`);
}

export async function previewScheduleLeave(projectId, leave) {
  if (!projectId) throw new Error("Project ID is required.");
  return api(`${schedulePath(projectId)}/leaves/preview`, { method: "POST", body: leave });
}

export async function applyScheduleLeave(projectId, leave) {
  if (!projectId) throw new Error("Project ID is required.");
  return api(`${schedulePath(projectId)}/leaves`, { method: "POST", body: leave });
}

// Save a persistent schedule snapshot in MongoDB.
export async function saveScheduleVersion(projectId, label) {
  if (!projectId) throw new Error("Project ID is required.");

  return api(`${schedulePath(projectId)}/versions`, {
    method: "POST",
    body: { label },
  });
}

// Load saved schedule versions from MongoDB.
export async function fetchScheduleVersions(projectId) {
  if (!projectId) return [];

  return api(`${schedulePath(projectId)}/versions`);
}

// Load one saved schedule version.
export async function fetchScheduleVersion(projectId, versionId) {
  if (!projectId || !versionId) return null;

  return api(
    `${schedulePath(projectId)}/versions/${encodeURIComponent(versionId)}`
  );
}

export async function deleteScheduleVersion(projectId, versionId) {
  if (!projectId || !versionId) throw new Error("Project ID and version ID are required.");
  return api(`${schedulePath(projectId)}/versions/${encodeURIComponent(versionId)}`, { method: "DELETE" });
}

// Persist schedule task changes in MongoDB.
export async function updateScheduleTask(projectId, taskId, changes) {
  if (!projectId || !taskId) {
    throw new Error("Project ID and task ID are required.");
  }

  return api(
    `${schedulePath(projectId)}/tasks/${encodeURIComponent(taskId)}`,
    {
      method: "PATCH",
      body: changes,
    }
  );
}

export async function createScheduleTask(projectId, task) {
  if (!projectId) throw new Error("Project ID is required.");

  return api(
    `${schedulePath(projectId)}/tasks`,
    {
      method: "POST",
      body: {
        taskId: task.id,
        requirementId: task.requirementId ?? null,
        phaseId: task.phaseId,
        phaseName: task.phaseName,
        name: task.name,
        description: task.description ?? "",
        role: task.role ?? "",
        estimateMinutes: task.durationMinutes,
        status: task.status ?? "not-started",
        progress: task.progress ?? 0,
        assigneeIds: task.assigneeIds ?? [],
        requiredAssigneeCount: task.requiredAssigneeCount ?? 1,
        start: task.start,
        end: task.end,
        baselineStart: task.baselineStart ?? task.start,
        baselineEnd: task.baselineEnd ?? task.end,
        dependencies: task.dependencies ?? [],
        sprintNumber: task.plannedSprintNumber ?? null,
        critical: task.critical ?? false,
        milestone: task.milestone ?? false,
      },
    }
  );
}

export async function deleteScheduleTask(projectId, taskId) {
  if (!projectId || !taskId) {
    throw new Error("Project ID and task ID are required.");
  }

  return api(
    `${schedulePath(projectId)}/tasks/${encodeURIComponent(taskId)}`,
    { method: "DELETE" }
  );
}

