import { useEffect, useState } from "react";
import { fetchSchedulePhases } from "../services/schedulePhasesService";
import { applyCriticalPath } from "../features/schedule/lib/criticalPath";

export function useSchedulePhases(projectId) {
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
  }, [projectId]);

  return { data, loading, error };
}
