import { api } from "../lib/apiClient";

const projectPath = (projectId) => `/projects/${encodeURIComponent(projectId)}`;
const taskPath = (projectId, taskId) => `${projectPath(projectId)}/schedule/tasks/${encodeURIComponent(taskId)}`;
const inferencePath = (projectId, requirementId) =>
  `${projectPath(projectId)}/intelligent-task-engine/requirements/${encodeURIComponent(requirementId)}/tasks`;

export function fetchProjectScheduleTasks(projectId) {
  return api(`${projectPath(projectId)}/schedule/tasks`);
}

export function applyProjectSchedulePlan(projectId) {
  return api(`${projectPath(projectId)}/schedule/plan/apply`, { method: "POST" });
}

export function generateRequirementTasks(projectId, requirementId, body) {
  return api(`${inferencePath(projectId, requirementId)}/generate`, { method: "POST", body });
}

export function estimateRequirementTaskDurations(projectId, requirementId, body) {
  return api(`${inferencePath(projectId, requirementId)}/estimate-durations`, { method: "POST", body });
}

export function updateScheduleTask(projectId, taskId, body) {
  return api(taskPath(projectId, taskId), { method: "PATCH", body });
}

export function reviewScheduleTask(projectId, taskId, decision, comment) {
  return api(`${taskPath(projectId, taskId)}/approval`, {
    method: "POST",
    body: { decision, ...(comment?.trim() ? { comment: comment.trim() } : {}) },
  });
}

export function reviewScheduleTaskDuration(projectId, taskId, decision, approvedEstimateMinutes, comment) {
  return api(`${taskPath(projectId, taskId)}/duration-approval`, {
    method: "POST",
    body: {
      decision,
      ...(decision === "approved" ? { approvedEstimateMinutes } : {}),
      ...(comment?.trim() ? { comment: comment.trim() } : {}),
    },
  });
}
