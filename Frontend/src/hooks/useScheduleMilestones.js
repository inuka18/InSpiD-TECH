import { useEffect, useState } from "react";
import { fetchScheduleMilestones } from "../services/schedulePhasesService";
import { useScheduleHistory } from "../features/schedule/context/ScheduleHistoryContext";

export function useScheduleMilestones(projectId) {
  const { refreshToken } = useScheduleHistory();
  const [milestones, setMilestones] = useState([]);
  const [loading, setLoading] = useState(Boolean(projectId));

  useEffect(() => {
    let cancelled = false;
    if (!projectId) {
      setMilestones([]);
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    fetchScheduleMilestones(projectId)
      .then((rows) => {
        if (!cancelled) setMilestones(Array.isArray(rows)
          ? [...rows].sort((a, b) => new Date(a.date) - new Date(b.date) || String(a.name).localeCompare(String(b.name)))
          : []);
      })
      .catch((error) => {
        if (!cancelled) {
          console.error("Could not load schedule milestones:", error);
          setMilestones([]);
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [projectId, refreshToken]);

  return { milestones, milestonesLoading: loading };
}
