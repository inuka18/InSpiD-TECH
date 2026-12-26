import { endOfDay } from "./scheduleUtils";

function validDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function getProjectDateRange(tasks = [], project, settings = {}) {
  const starts = tasks.map((task) => validDate(task.start ?? task.baselineStart)).filter(Boolean);
  const ends = tasks.map((task) => validDate(task.end ?? task.baselineEnd)).filter(Boolean);
  const configuredStart = validDate(settings.projectStart) ?? validDate(project?.startDate);
  const activeStart = validDate(project?.activeSprint?.startDate);
  const start = configuredStart ?? (starts.length ? new Date(Math.min(...starts.map((date) => date.getTime()))) : activeStart);
  const configuredEnd = validDate(project?.endDate);
  const end = configuredEnd ?? (ends.length ? new Date(Math.max(...ends.map((date) => date.getTime()))) : start);
  if (!start || !end) return { start: null, end: null };
  start.setHours(0, 0, 0, 0);
  return { start, end: endOfDay(end) };
}
