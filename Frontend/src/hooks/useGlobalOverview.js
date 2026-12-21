import { useEffect, useState } from "react";
import { fetchGlobalOverview } from "../services/overviewService";

export function useGlobalOverview({ projects, currentUser, isPM, teamForProject }) {
  const [data, setData] = useState({ sprints: [], capacity: [], meetings: [], activity: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchGlobalOverview({ projects, currentUser, isPM, teamForProject }).then((res) => {
      if (!cancelled) {
        setData(res);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [projects, currentUser, isPM, teamForProject]);

  return { data, loading };
}
