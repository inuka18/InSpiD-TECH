import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  saveScheduleVersion,
  fetchScheduleVersions,
  fetchScheduleVersion,
  deleteScheduleVersion,
} from "../../../services/schedulePhasesService";

const ScheduleHistoryContext = createContext(null);

export function ScheduleHistoryProvider({ children, projectId }) {
  const [stack, setStack] = useState([]);
  const [versions, setVersions] = useState([]);
  const [refreshToken, setRefreshToken] = useState(0);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [versionError, setVersionError] = useState(null);
  const [activeVersion, setActiveVersion] = useState(null);
  const [versionLoading, setVersionLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadVersions() {
      if (!projectId) {
        setVersions([]);
        return;
      }

      setVersionsLoading(true);
      setVersionError(null);

      try {
        const result = await fetchScheduleVersions(projectId);

        if (!cancelled) {
          setVersions(result ?? []);
        }
      } catch (error) {
        if (!cancelled) {
          setVersionError(error.message || "Could not load schedule versions.");
          setVersions([]);
        }
      } finally {
        if (!cancelled) {
          setVersionsLoading(false);
        }
      }
    }

    loadVersions();

    return () => {
      cancelled = true;
    };
  }, [projectId, refreshToken]);

  useEffect(() => {
    setActiveVersion(null);
  }, [projectId]);

  const pushHistory = useCallback((label, restore) => {
    setStack((prev) => [...prev, { label, restore }]);
  }, []);

  const undo = useCallback(async () => {
    const last = stack[stack.length - 1];

    if (!last) return;

    try {
      await last.restore();

      setStack((prev) => prev.slice(0, -1));
      setRefreshToken((token) => token + 1);
    } catch (error) {
      console.error("Could not undo schedule change:", error);
    }
  }, [stack]);

  const refreshSchedule = useCallback(() => {
    setRefreshToken((token) => token + 1);
  }, []);

  const saveVersion = useCallback(
    async (label, tasks) => {
      if (!projectId) {
        throw new Error("Project ID is required to save a schedule version.");
      }

      const result = await saveScheduleVersion(projectId, label);

      setVersions((prev) => [result, ...prev]);

      return result;
    },
    [projectId]
  );

  const toggleVersionView = useCallback(async (versionId) => {
    if (activeVersion?.id === versionId) {
      setActiveVersion(null);
      return;
    }
    setVersionLoading(true);
    setVersionError(null);
    try {
      const version = await fetchScheduleVersion(projectId, versionId);
      setActiveVersion(version);
    } catch (error) {
      setVersionError(error.message || "Could not load saved schedule version.");
      throw error;
    } finally {
      setVersionLoading(false);
    }
  }, [activeVersion, projectId]);

  const deleteVersion = useCallback(async (versionId) => {
    await deleteScheduleVersion(projectId, versionId);
    setVersions((current) => current.filter((version) => version.id !== versionId));
    setActiveVersion((current) => current?.id === versionId ? null : current);
    setRefreshToken((token) => token + 1);
  }, [projectId]);

  const value = useMemo(
    () => ({
      pushHistory,
      undo,
      refreshSchedule,
      canUndo: stack.length > 0,
      lastLabel: stack[stack.length - 1]?.label ?? null,
      refreshToken,
      versions,
      versionsLoading,
      versionError,
      saveVersion,
      activeVersion,
      versionLoading,
      toggleVersionView,
      deleteVersion,
    }),
    [
      pushHistory,
      undo,
      refreshSchedule,
      stack,
      refreshToken,
      versions,
      versionsLoading,
      versionError,
      saveVersion,
      activeVersion,
      versionLoading,
      toggleVersionView,
      deleteVersion,
    ]
  );

  return (
    <ScheduleHistoryContext.Provider value={value}>
      {children}
    </ScheduleHistoryContext.Provider>
  );
}

export function useScheduleHistory() {
  const ctx = useContext(ScheduleHistoryContext);

  if (!ctx) {
    throw new Error(
      "useScheduleHistory must be used within a ScheduleHistoryProvider"
    );
  }

  return ctx;
}
