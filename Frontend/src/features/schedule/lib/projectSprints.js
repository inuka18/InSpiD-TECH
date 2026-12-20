import { addWorkingDays, endOfWorkingDays } from "../context/WorkCalendarContext";

const explicitSprintOf = (task) => Number.isInteger(task.plannedSprintNumber)
  ? task.plannedSprintNumber
  : task.status === "done" && Number.isInteger(task.sprintNumber) ? task.sprintNumber : null;

export function buildProjectSprints(tasks = [], activeSprint, settings = {}) {
  if (!tasks.length) return [];

  const workdays = settings.workdays?.length ? settings.workdays : [1, 2, 3, 4, 5];
  const sprintDays = Math.max(1, Number(settings.sprintDays) || 10);
  const validDates = (values) => values.map((value) => new Date(value)).filter((date) => !Number.isNaN(date.getTime()));
  const activeStart = activeSprint?.startDate ? new Date(activeSprint.startDate) : null;
  const configuredStart = settings.projectStart ? new Date(settings.projectStart) : null;
  const starts = validDates(tasks.map((task) => task.start ?? task.baselineStart));
  const ends = validDates(tasks.map((task) => task.end ?? task.baselineEnd));
  if (!starts.length || !ends.length) return [];

  const projectStart = activeStart && !Number.isNaN(activeStart.getTime())
    ? activeStart
    : configuredStart && !Number.isNaN(configuredStart.getTime())
      ? configuredStart
      : new Date(Math.min(...starts.map((date) => date.getTime())));
  const projectEnd = new Date(Math.max(...ends.map((date) => date.getTime())));
  projectStart.setHours(Number(settings.startHour ?? 9), 0, 0, 0);

  const configuredSprintNumber = Number(activeSprint?.number ?? settings.firstSprintNumber ?? 1);
  const firstSprintNumber = Number.isFinite(configuredSprintNumber) && configuredSprintNumber >= 1
    ? Math.floor(configuredSprintNumber)
    : Math.max(1, Number(settings.firstSprintNumber) || 1);
  const assignedNumbers = tasks.map(explicitSprintOf).filter(Number.isInteger);
  const lastAssignedNumber = assignedNumbers.length ? Math.max(...assignedNumbers) : firstSprintNumber;
  const sprints = [];
  let start = addWorkingDays(projectStart, 0, workdays);

  for (let offset = 0; offset < 500; offset += 1) {
    const number = firstSprintNumber + offset;
    if (start > projectEnd && number > lastAssignedNumber) break;

    const end = endOfWorkingDays(start, sprintDays, workdays);
    const nextStart = addWorkingDays(start, sprintDays, workdays);
    nextStart.setHours(Number(settings.startHour ?? 9), 0, 0, 0);
    const sprintTasks = tasks.filter((task) => {
      const assignedSprint = explicitSprintOf(task);
      if (assignedSprint !== null) return assignedSprint === number;
      const taskStart = new Date(task.start ?? task.baselineStart);
      return !Number.isNaN(taskStart.getTime()) && taskStart >= start && taskStart < nextStart;
    });

    if (sprintTasks.length) {
      const isActive = Number(activeSprint?.number) === number;
      sprints.push({
        id: `project-sprint-${number}`,
        number,
        label: isActive ? activeSprint.name : `Sprint ${number}`,
        name: `${isActive ? activeSprint.name : `Sprint ${number}`} · ${sprintDays} working days`,
        isActive,
        start,
        end,
        tasks: sprintTasks,
      });
    }

    start = nextStart;
  }

  return sprints;
}
