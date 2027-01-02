import { useMemo } from "react";
import { CheckCircle2, AlertTriangle, TrendingUp } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "../../../components/ui/card";
import { isAtRisk, varianceDays, formatShortDate, daysBetween } from "../lib/scheduleUtils";
import { cn } from "../../../lib/utils";
import { useWorkCalendar } from "../context/WorkCalendarContext";
import { buildProjectSprints } from "../lib/projectSprints";

function HealthBadge({ health }) {
  if (health === "empty") return <span className="text-[10px] font-medium text-muted-foreground">No tasks</span>;
  if (health === "on-track") return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
      <CheckCircle2 className="h-2.5 w-2.5" />On Track
    </span>
  );
  if (health === "at-risk") return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
      <AlertTriangle className="h-2.5 w-2.5" />At Risk
    </span>
  );
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700 dark:bg-red-900/30 dark:text-red-400">
      <AlertTriangle className="h-2.5 w-2.5" />Delayed
    </span>
  );
}

export function SprintTimelineTable({ tasks = [], activeSprint }) {
  const { settings } = useWorkCalendar();
  const sprints = useMemo(() => buildProjectSprints(tasks, activeSprint, settings).map((sprint) => {
    const delayedTasks = sprint.tasks.filter(isAtRisk);
    const onTrackTasks = sprint.tasks.filter((task) => !isAtRisk(task));
    const actualEnd = sprint.tasks.length ? new Date(Math.max(...sprint.tasks.map((task) => new Date(task.end).getTime()))) : null;
    const sprintVariance = actualEnd ? daysBetween(sprint.end, actualEnd) : null;
    return {
      ...sprint,
      actualEnd,
      sprintVariance,
      total: sprint.tasks.length,
      onTrack: onTrackTasks.length,
      delayed: delayedTasks.length,
      totalSlip: delayedTasks.reduce((sum, task) => sum + Math.max(0, varianceDays(task)), 0),
      health: sprint.tasks.length === 0 ? "empty" : delayedTasks.length === 0
        ? "on-track"
        : delayedTasks.length <= Math.ceil(sprint.tasks.length / 3) ? "at-risk" : "delayed",
      avgProgress: sprint.tasks.length ? Math.round(sprint.tasks.reduce((sum, task) => sum + (task.progress || 0), 0) / sprint.tasks.length) : 0,
    };
  }), [tasks, activeSprint, settings]);

  if (sprints.length === 0) return null;

  const onTrackCount = sprints.filter((s) => s.health === "on-track").length;
  const delayedCount = sprints.filter((s) => s.health === "delayed").length;
  const atRiskCount  = sprints.filter((s) => s.health === "at-risk").length;

  const HEADERS = ["Sprint", "Planned Start", "Planned End", "Actual End", "Tasks", "On Track", "Delayed", "Slip", "Avg %", "Health"];

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              <CardTitle className="text-base">All Sprints — Original vs Actual</CardTitle>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
              {onTrackCount} on track
            </span>
            {atRiskCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                {atRiskCount} at risk
              </span>
            )}
            {delayedCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700 dark:bg-red-900/30 dark:text-red-400">
                {delayedCount} delayed
              </span>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-separate border-spacing-0 text-xs">
            <thead>
              <tr className="bg-muted/40">
                {HEADERS.map((h) => (
                  <th key={h} className="border-b border-border px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wide text-muted-foreground whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sprints.map((sprint, i) => {
                const isEven = i % 2 === 0;
                const slipColor = sprint.sprintVariance > 0
                  ? "text-red-600 dark:text-red-400"
                  : sprint.sprintVariance < 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-muted-foreground";

                return (
                  <tr key={sprint.id} className={cn(isEven ? "bg-card" : "bg-muted/10", sprint.isActive && "ring-1 ring-inset ring-primary/30")}>
                    {/* Sprint name */}
                    <td className="border-b border-border/40 px-3 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {sprint.isActive && (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary animate-pulse" title="Active sprint" />
                        )}
                        <span className={cn("font-semibold", sprint.isActive ? "text-primary" : "text-foreground")}>
                          {sprint.label}
                        </span>
                      </div>
                    </td>
                    {/* Planned start */}
                    <td className="border-b border-border/40 px-3 py-2.5 whitespace-nowrap text-muted-foreground">
                      {formatShortDate(sprint.start)}
                    </td>
                    {/* Planned end */}
                    <td className="border-b border-border/40 px-3 py-2.5 whitespace-nowrap text-muted-foreground">
                      {formatShortDate(sprint.end)}
                    </td>
                    {/* Actual end */}
                    <td className={cn("border-b border-border/40 px-3 py-2.5 whitespace-nowrap font-semibold", sprint.sprintVariance > 0 ? "text-red-600 dark:text-red-400" : "text-foreground")}>
              {sprint.actualEnd ? formatShortDate(sprint.actualEnd) : "—"}
                    </td>
                    {/* Tasks */}
                    <td className="border-b border-border/40 px-3 py-2.5 text-center font-medium text-foreground">
                      {sprint.total}
                    </td>
                    {/* On track */}
                    <td className="border-b border-border/40 px-3 py-2.5 text-center font-bold text-emerald-600 dark:text-emerald-400">
                      {sprint.onTrack}
                    </td>
                    {/* Delayed */}
                    <td className="border-b border-border/40 px-3 py-2.5 text-center font-bold text-red-600 dark:text-red-400">
                      {sprint.delayed}
                    </td>
                    {/* Slip */}
                    <td className={cn("border-b border-border/40 px-3 py-2.5 whitespace-nowrap font-bold", slipColor)}>
                      {sprint.sprintVariance > 0 ? `+${sprint.sprintVariance}d` : sprint.sprintVariance < 0 ? `${sprint.sprintVariance}d` : "—"}
                    </td>
                    {/* Avg progress */}
                    <td className="border-b border-border/40 px-3 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-12 overflow-hidden rounded-full bg-muted">
                          <div
                            className={cn("h-full rounded-full", sprint.health === "on-track" ? "bg-emerald-500" : sprint.health === "at-risk" ? "bg-amber-500" : sprint.health === "delayed" ? "bg-red-500" : "bg-muted-foreground/30")}
                            style={{ width: `${sprint.avgProgress}%` }}
                          />
                        </div>
                        <span className="text-muted-foreground">{sprint.total ? `${sprint.avgProgress}%` : "—"}</span>
                      </div>
                    </td>
                    {/* Health */}
                    <td className="border-b border-border/40 px-3 py-2.5 whitespace-nowrap">
                      <HealthBadge health={sprint.health} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
