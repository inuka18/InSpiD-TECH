// Kanban and Schedule share the persistent schedule task records.
import { fetchSchedulePhases, createScheduleTask, updateScheduleTask } from "./schedulePhasesService";

// Flattens WITHOUT cloning task objects, unlike flattenTasks (src/lib/
// taskStatus.js) which spreads a phaseId/phaseName onto a *copy* for
// read-only chart display. The board needs the real references so a
// drag-and-drop status change or a logged time entry mutates the exact
// same object every other view reads.
export async function fetchBoardTasks(projectId) {
  const phases = await fetchSchedulePhases(projectId);
  return phases.flatMap((phase) => phase.tasks.map((task) => ({
    ...task,
    phaseId: task.phaseId ?? phase.id,
    phaseName: task.phaseName ?? phase.name,
  })));
}

export async function createBoardTask(projectId, { title, description, assigneeId, storyPoints, status, requirementId, dependencies = [], successorIds = [] }) {
  const points = Number(storyPoints) || 0;
  const days = Math.max(2, Math.round(points * 1.5) || 3);
  const startDate = new Date();
  startDate.setHours(9, 0, 0, 0);
  const endDate = new Date(startDate);
  endDate.setDate(endDate.getDate() + days);
  const initialStatus = status || "not-started";
  const task = {
    id: `task-board-${Date.now()}`,
    name: title,
    description: description || "",
    assigneeId: assigneeId || null,
    assigneeIds: assigneeId ? [assigneeId] : [],
    start: startDate.toISOString(),
    end: endDate.toISOString(),
    baselineStart: startDate.toISOString(),
    baselineEnd: endDate.toISOString(),
    durationMinutes: days * 8 * 60,
    phaseId: "schedule-phase-board",
    phaseName: "Kanban tasks",
    requirementId: requirementId?.trim() || null,
    dependencies,
    storyPoints: points,
    progress: initialStatus === "done" ? 100 : initialStatus === "review" ? 80 : initialStatus === "in-progress" ? 20 : 0,
    status: initialStatus,
    critical: false,
    milestone: false,
    cause: null,
  };
  const existingTasks = successorIds.length ? await fetchBoardTasks(projectId) : [];
  const unknownSuccessor = successorIds.find((id) => !existingTasks.some((item) => item.id === id));
  if (unknownSuccessor) throw new Error(`Successor task ${unknownSuccessor} was not found in this project.`);
  const created = await createScheduleTask(projectId, task);
  for (const successorId of successorIds) {
    const successor = existingTasks.find((item) => item.id === successorId);
    await updateScheduleTask(projectId, successor.id, {
      dependencies: [...new Set([...(successor.dependencies ?? []), created.id])],
    });
  }
  return created;
}

export function updateBoardTaskStatus(projectId, task) {
  return updateScheduleTask(projectId, task.id, {
    status: task.status,
    progress: task.progress ?? 0,
  });
}
