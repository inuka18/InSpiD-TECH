import { useEffect, useState } from "react";
import { fetchSchedulePhases } from "../services/schedulePhasesService";
import { applyCriticalPath } from "../features/schedule/lib/criticalPath";
import { useScheduleHistory } from "../features/schedule/context/ScheduleHistoryContext";

export function useSchedulePhases(projectId) {
  const { refreshToken } = useScheduleHistory();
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
  }, [projectId, refreshToken]);

  return { data, loading, error };
}
