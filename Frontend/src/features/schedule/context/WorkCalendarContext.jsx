
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "../../../lib/apiClient";

const DEFAULT_WORK_CALENDAR = {
  workdays: [1, 2, 3, 4, 5],
  hoursPerDay: 8,
  startHour: 9,
  sprintDays: 10,
  firstSprintNumber: 1,
  projectStart: null,
  completedSprints: [],
  specialHolidays: [],
};

const WorkCalendarContext = createContext(null);

export function WorkCalendarProvider({ children, projectId }) {
  const [settings, setSettingsState] = useState(DEFAULT_WORK_CALENDAR);
  const [loading, setLoading] = useState(Boolean(projectId));
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    if (!projectId) {
      setSettingsState(DEFAULT_WORK_CALENDAR);
      setLoading(false);
      return;
    }

    setLoading(true);
    setSaveError(null);

    api(`/projects/${encodeURIComponent(projectId)}/schedule/settings`)
      .then((result) => {
        if (cancelled) return;

        setSettingsState({
          ...DEFAULT_WORK_CALENDAR,
          ...result,
          workdays: result.workdays ?? DEFAULT_WORK_CALENDAR.workdays,
          specialHolidays: result.specialHolidays ?? [],
        });
      })
      .catch((error) => {
        if (!cancelled) {
          setSaveError(error.message || "Could not load calendar settings.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const updateSettings = useCallback(async (next) => {
    if (!projectId || typeof next !== "object" || next === null) {
      return false;
    }

    const payload = {
      workdays: next.workdays,
      hoursPerDay: Number(next.hoursPerDay),
      startHour: Number(next.startHour ?? 9),
      sprintDays: Number(next.sprintDays),
      ...(next.projectStart ? { projectStart: next.projectStart } : {}),
      firstSprintNumber: Number(next.firstSprintNumber ?? 1),
      completedSprints: next.completedSprints ?? [],
      specialHolidays: next.specialHolidays ?? [],
    };

    setSaving(true);
    setSaveError(null);

    try {
      const saved = await api(
        `/projects/${encodeURIComponent(projectId)}/schedule/settings`,
        { method: "PUT", body: payload }
      );

      setSettingsState({
        ...DEFAULT_WORK_CALENDAR,
        ...saved,
        workdays: saved.workdays ?? payload.workdays,
        specialHolidays: saved.specialHolidays ?? payload.specialHolidays,
      });

      return true;
    } catch (error) {
      setSaveError(error.message || "Could not save calendar settings.");
      return false;
    } finally {
      setSaving(false);
    }
  }, [projectId]);

  const value = useMemo(() => ({
    settings,
    setSettings: updateSettings,
    loading,
    saving,
    saveError,
  }), [settings, updateSettings, loading, saving, saveError]);

  return (
    <WorkCalendarContext.Provider value={value}>
      {children}
    </WorkCalendarContext.Provider>
  );
}

export function useWorkCalendar() {
  const context = useContext(WorkCalendarContext);
  if (!context) {
    throw new Error("useWorkCalendar must be used inside WorkCalendarProvider");
  }
  return context;
}

// Calendar calculations

function nextWorkingStart(date, settings) {
  const cursor = new Date(date);
  cursor.setSeconds(0, 0);

  for (let i = 0; i < 14; i += 1) {
    const dayKey = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`;
    const isHoliday = (settings.specialHolidays ?? []).some((holiday) => String(holiday.date).slice(0, 10) === dayKey);
    if (settings.workdays.includes(cursor.getDay()) && !isHoliday) {
      const open = new Date(cursor);
      open.setHours(settings.startHour, 0, 0, 0);

      const close = new Date(
        open.getTime() + settings.hoursPerDay * 60 * 60 * 1000
      );

      if (cursor < open) return open;
      if (cursor < close) return cursor;
    }

    cursor.setDate(cursor.getDate() + 1);
    cursor.setHours(settings.startHour, 0, 0, 0);
  }

  return cursor;
}

export function normalizeWorkingStart(start, settings) {
  return nextWorkingStart(start, settings);
}

export function addWorkingDays(start, dayCount, workdays) {
  const cursor = new Date(start);
  if (!workdays?.length) return cursor;

  while (!workdays.includes(cursor.getDay())) {
    cursor.setDate(cursor.getDate() + 1);
  }

  const direction = Number(dayCount) < 0 ? -1 : 1;
  let remaining = Math.abs(Number(dayCount) || 0);

  while (remaining > 0) {
    cursor.setDate(cursor.getDate() + direction);
    if (workdays.includes(cursor.getDay())) remaining -= 1;
  }

  return cursor;
}

export function endOfWorkingDays(start, dayCount, workdays) {
  const end = addWorkingDays(
    start,
    Math.max(0, Number(dayCount) - 1),
    workdays
  );
  end.setHours(23, 59, 59, 999);
  return end;
}

export function addWorkingMinutes(start, minutes, settings) {
  let cursor = nextWorkingStart(start, settings);
  let remaining = Math.max(0, Number(minutes) || 0);

  if (remaining === 0) return cursor;

  while (remaining > 0) {
    const endOfWorkday = new Date(cursor);
    endOfWorkday.setHours(
      settings.startHour + settings.hoursPerDay,
      0, 0, 0
    );

    const available = Math.max(
      0,
      Math.floor((endOfWorkday - cursor) / 60000)
    );

    if (remaining <= available) {
      cursor = new Date(cursor.getTime() + remaining * 60000);
      remaining = 0;
    } else {
      remaining -= available;
      cursor = new Date(cursor);
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(settings.startHour, 0, 0, 0);
      cursor = nextWorkingStart(cursor, settings);
    }
  }

  return cursor;
}

export function workingDaysBetween(start, end, workdays) {
  const cursor = new Date(start);
  const finish = new Date(end);

  cursor.setHours(0, 0, 0, 0);
  finish.setHours(0, 0, 0, 0);

  let count = 0;

  while (cursor <= finish) {
    if (workdays.includes(cursor.getDay())) count += 1;
    cursor.setDate(cursor.getDate() + 1);
  }

  return Math.max(1, count);
}

export function recalculateTasksForWorkCalendar(
  phases,
  previousSettings,
  nextSettings
) {
  const snapshots = [];

  const tasks = phases
    .flatMap((phase) => phase.tasks ?? [])
    .sort((a, b) => new Date(a.start) - new Date(b.start));

  const tasksById = new Map(tasks.map((task) => [task.id, task]));
  const scheduledEnds = new Map();
  const orderedTasks = [];
  const visited = new Set();
  const visiting = new Set();

  const visit = (task) => {
    if (visited.has(task.id) || visiting.has(task.id)) return;

    visiting.add(task.id);

    const dependencyIds = task.dependencies?.length
      ? task.dependencies.map((dependency) =>
          typeof dependency === "string"
            ? dependency
            : dependency.id ?? dependency.predecessorId
        )
      : (task.dependencyDetails ?? []).map(
          (dependency) => dependency.predecessorId
        );

    dependencyIds
      .map((id) => tasksById.get(id))
      .filter(Boolean)
      .forEach(visit);

    visiting.delete(task.id);
    visited.add(task.id);
    orderedTasks.push(task);
  };

  tasks.forEach(visit);

  tasks
    .filter((task) => task.status === "done")
    .forEach((task) => scheduledEnds.set(task.id, task.end));

  orderedTasks.forEach((task) => {
    if (task.status === "done") return;

    snapshots.push({
      task,
      start: task.start,
      end: task.end,
      durationMinutes: task.durationMinutes,
    });

    const effort =
      Number(task.durationMinutes) ||
      Number(task.estimatedEffortHours) * 60 ||
      Number(task.durationDays) * previousSettings.hoursPerDay * 60 ||
      workingDaysBetween(
        task.start,
        task.end,
        previousSettings.workdays
      ) * previousSettings.hoursPerDay * 60;

    const dependencyIds = task.dependencies?.length
      ? task.dependencies.map((dependency) =>
          typeof dependency === "string"
            ? dependency
            : dependency.id ?? dependency.predecessorId
        )
      : (task.dependencyDetails ?? []).map(
          (dependency) => dependency.predecessorId
        );

    const dependencyEnds = dependencyIds
      .map((id) => scheduledEnds.get(id) ?? tasksById.get(id)?.end)
      .filter(Boolean)
      .map((end) => new Date(end));

    const dependencyFinish = dependencyEnds.length
      ? new Date(
          Math.max(...dependencyEnds.map((date) => date.getTime()))
        )
      : null;

    const nextStart = normalizeWorkingStart(
      dependencyFinish ?? task.start,
      nextSettings
    );

    task.durationMinutes = effort;
    task.start = nextStart.toISOString();
    task.end = addWorkingMinutes(
      nextStart,
      effort,
      nextSettings
    ).toISOString();

    scheduledEnds.set(task.id, task.end);
  });

  return snapshots;
}

export { DEFAULT_WORK_CALENDAR };
