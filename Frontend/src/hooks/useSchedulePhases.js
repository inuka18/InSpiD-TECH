import { useEffect, useState } from "react";
import { fetchSchedulePhases } from "../services/schedulePhasesService";
import { applyCriticalPath } from "../features/schedule/lib/criticalPath";
import { useScheduleHistory } from "../features/schedule/context/ScheduleHistoryContext";

export function useSchedulePhases(projectId) {
  const { refreshToken, activeVersion } = useScheduleHistory();
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    if (!projectId) {
      setData([]);
      setError(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    if (activeVersion?.projectId === projectId) {
      const grouped = new Map();
      (activeVersion.tasks ?? []).forEach((task) => {
        const phaseId = task.phaseId || "schedule-phase-default";
        if (!grouped.has(phaseId)) grouped.set(phaseId, { id: phaseId, name: task.phaseName || "Saved schedule", tasks: [] });
        grouped.get(phaseId).tasks.push({
          ...task,
          id: task.id ?? task.taskId,
          assigneeId: task.assigneeId ?? task.assigneeIds?.[0] ?? null,
          assigneeIds: task.assigneeIds ?? [],
          baselineStart: task.baselineStart ?? task.start,
          baselineEnd: task.baselineEnd ?? task.end,
          dependencies: task.dependencies ?? [],
          progress: task.progress ?? 0,
          status: task.status ?? "not-started",
          durationMinutes: task.durationMinutes ?? task.estimateMinutes ?? 0,
          estimatedEffortHours: task.estimatedEffortHours ?? 0,
        });
      });
      const historicalPhases = [...grouped.values()].map((phase) => {
        const dates = phase.tasks.flatMap((task) => [task.start, task.end]).filter(Boolean).map((date) => new Date(date).getTime());
        return { ...phase, start: dates.length ? new Date(Math.min(...dates)).toISOString() : null, end: dates.length ? new Date(Math.max(...dates)).toISOString() : null };
      });
      setData(applyCriticalPath(historicalPhases));
      setLoading(false);
      return () => { cancelled = true; };
    }

    fetchSchedulePhases(projectId)
      .then((phases) => {
        if (!cancelled) {
          setData(applyCriticalPath(phases));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err);
          setData([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [projectId, refreshToken, activeVersion]);

  return { data, loading, error };
}
