export const explicitSprintOf = (task) => task.status === "done" && Number.isInteger(task.sprintNumber) && task.sprintNumber > 0
  ? task.sprintNumber
  : Number.isInteger(task.plannedSprintNumber) && task.plannedSprintNumber > 0 ? task.plannedSprintNumber : null;

export function getSprintWindow(number, anchor, firstSprintNumber, settings = {}) {
  const workdays = settings.workdays?.length ? settings.workdays : [1, 2, 3, 4, 5];
  const sprintDays = Math.max(1, Number(settings.sprintDays) || 10);
  const startHour = Number(settings.startHour ?? 9);
  const holidayKeys = new Set((settings.specialHolidays ?? []).map((holiday) => new Date(holiday.date).toDateString()));
  const isWorkingDay = (date) => workdays.includes(date.getDay()) && !holidayKeys.has(date.toDateString());
  const moveWorkingDays = (value, count) => {
    const date = new Date(value);
    date.setHours(0, 0, 0, 0);
    while (!isWorkingDay(date)) date.setDate(date.getDate() + 1);
    for (let remaining = Math.max(0, Number(count)); remaining > 0;) {
      date.setDate(date.getDate() + 1);
      if (isWorkingDay(date)) remaining -= 1;
    }
    return date;
  };
  const sprintEnd = (start) => {
    const date = moveWorkingDays(start, sprintDays - 1);
    date.setHours(23, 59, 59, 999);
    return date;
  };
  const frozen = new Map((settings.completedSprints ?? []).map((sprint) => [Number(sprint.number), sprint]));
  const fixed = frozen.get(Number(number));
  if (fixed?.start && fixed?.end) return { start: new Date(fixed.start), end: new Date(fixed.end), workingDays: Number(fixed.workingDays) || sprintDays, frozen: true };

  let start = moveWorkingDays(new Date(anchor), 0);
  start.setHours(startHour, 0, 0, 0);
  for (let sprint = firstSprintNumber; sprint <= number; sprint += 1) {
    const frozenSprint = frozen.get(sprint);
    if (frozenSprint?.end) {
      start = moveWorkingDays(new Date(new Date(frozenSprint.end).getTime() + 1), 0);
      start.setHours(startHour, 0, 0, 0);
    } else if (sprint < number) {
      start = moveWorkingDays(start, sprintDays);
      start.setHours(startHour, 0, 0, 0);
    } else {
      return { start, end: sprintEnd(start), workingDays: sprintDays, frozen: false };
    }
  }
  return { start, end: sprintEnd(start), workingDays: sprintDays, frozen: false };
}

export function buildProjectSprints(tasks = [], activeSprint, settings = {}) {
  if (!tasks.length) return [];

  const workdays = settings.workdays?.length ? settings.workdays : [1, 2, 3, 4, 5];
  const validDates = (values) => values.map((value) => new Date(value)).filter((date) => !Number.isNaN(date.getTime()));
  const activeStart = activeSprint?.startDate ? new Date(activeSprint.startDate) : null;
  const configuredStart = settings.projectStart ? new Date(settings.projectStart) : null;
  const starts = validDates(tasks.map((task) => task.start ?? task.baselineStart));
  const ends = validDates(tasks.map((task) => task.end ?? task.baselineEnd));
  if (!starts.length || !ends.length) return [];

  const projectStartCandidates = [
    ...starts.map((date) => date.getTime()),
    ...(configuredStart && !Number.isNaN(configuredStart.getTime()) ? [configuredStart.getTime()] : []),
    ...(activeStart && !Number.isNaN(activeStart.getTime()) ? [activeStart.getTime()] : []),
  ];
  const projectStart = new Date(Math.min(...projectStartCandidates));
  const projectEnd = new Date(Math.max(...ends.map((date) => date.getTime())));
  projectStart.setHours(Number(settings.startHour ?? 9), 0, 0, 0);

  const assignedNumbers = tasks.map(explicitSprintOf).filter(Number.isInteger);
  const configuredSprintNumber = Number(settings.firstSprintNumber ?? activeSprint?.number ?? 1);
  const validConfiguredSprintNumber = Number.isFinite(configuredSprintNumber) && configuredSprintNumber >= 1
    ? Math.floor(configuredSprintNumber)
    : 1;
  const firstSprintNumber = assignedNumbers.length ? Math.min(...assignedNumbers) : validConfiguredSprintNumber;
  const lastAssignedNumber = assignedNumbers.length ? Math.max(...assignedNumbers) : firstSprintNumber;
  const sprints = [];
  let start = getSprintWindow(firstSprintNumber, projectStart, firstSprintNumber, settings).start;

  for (let offset = 0; offset < 500; offset += 1) {
    const number = firstSprintNumber + offset;
    if (start > projectEnd && number > lastAssignedNumber) break;

    const window = getSprintWindow(number, projectStart, firstSprintNumber, settings);
    const nextWindow = getSprintWindow(number + 1, projectStart, firstSprintNumber, settings);
    const end = window.end;
    start = window.start;
    const nextStart = nextWindow.start;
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
        name: `${isActive ? activeSprint.name : `Sprint ${number}`} · ${window.workingDays} working days`,
        isActive,
        start,
        end,
        tasks: sprintTasks,
      });
    }

    start = nextStart;
  }

  const includedTaskIds = new Set(sprints.flatMap((sprint) => sprint.tasks.map((task) => task.id ?? task.taskId)));
  const ungroupedTasks = tasks.filter((task) => !includedTaskIds.has(task.id ?? task.taskId));
  if (ungroupedTasks.length) {
    const ungroupedStarts = validDates(ungroupedTasks.map((task) => task.start ?? task.baselineStart));
    const ungroupedEnds = validDates(ungroupedTasks.map((task) => task.end ?? task.baselineEnd));
    sprints.push({
      id: "project-sprint-unplanned",
      number: null,
      label: "Unplanned tasks",
      name: "Tasks outside the sprint plan",
      isActive: false,
      start: new Date(Math.min(...ungroupedStarts.map((date) => date.getTime()))),
      end: new Date(Math.max(...ungroupedEnds.map((date) => date.getTime()))),
      tasks: ungroupedTasks,
    });
  }

  return sprints;
}
