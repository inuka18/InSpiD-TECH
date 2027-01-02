import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Skeleton } from "../../components/ui/skeleton";
import { TaskAssignmentList } from "./components/TaskAssignmentList";
import { GanttChart } from "./components/GanttChart";
import { RootCausePanel } from "./components/RootCausePanel";
import { BurndownChart } from "./components/BurndownChart";
import { useSchedulePhases } from "../../hooks/useSchedulePhases";
import { useScheduleView } from "../../hooks/useScheduleView";
import { useWorkCalendar } from "./context/WorkCalendarContext";
import { getProjectDateRange } from "./lib/projectDateRange";
import { explicitSprintOf, getSprintWindow } from "./lib/projectSprints";
import { flattenTasks, formatShortDate, TODAY } from "./lib/scheduleUtils";

export function SprintViewPage() {
  const { activeProject, activeProjectId } = useScheduleView();
  const { data: phases, loading } = useSchedulePhases(activeProjectId);
  const { settings } = useWorkCalendar();
  const [sprintOffset, setSprintOffset] = useState(0);

  const tasks = useMemo(() => flattenTasks(phases), [phases]);
  const sprint = activeProject?.activeSprint;
  const configuredSprintStart = sprint?.startDate ? new Date(sprint.startDate) : null;
  const hasConfiguredSprint = Number.isInteger(sprint?.number)
    && sprint.number >= 1
    && configuredSprintStart
    && !Number.isNaN(configuredSprintStart.getTime());
  const earliestTaskStart = tasks.length
    ? new Date(Math.min(...tasks.map((task) => new Date(task.start).getTime()).filter(Number.isFinite)))
    : null;
  const firstSprintNumber = Number(settings.firstSprintNumber ?? 1);
  const sprintAnchor = hasConfiguredSprint
    ? configuredSprintStart
    : settings.projectStart
      ? new Date(settings.projectStart)
      : earliestTaskStart && !Number.isNaN(earliestTaskStart.getTime()) ? earliestTaskStart : TODAY;
  const baseSprintNumber = hasConfiguredSprint ? sprint.number : firstSprintNumber;
  const { end: projectEnd } = getProjectDateRange(tasks, activeProject, settings);
  const sprintWindow = getSprintWindow(baseSprintNumber + sprintOffset, sprintAnchor, baseSprintNumber, settings);
  const sprintStart = sprintWindow.start;
  const plannedSprintEnd = sprintWindow.end;
  const sprintLengthDays = sprintWindow.workingDays;
  const sprintEnd = !sprintWindow.frozen && projectEnd && plannedSprintEnd > projectEnd ? projectEnd : plannedSprintEnd;
  const sprintNumber = baseSprintNumber + sprintOffset;
  const sprintLabel = sprintOffset === 0 && hasConfiguredSprint ? sprint.name : `Sprint ${sprintNumber}`;
  const nextSprintStart = getSprintWindow(sprintNumber + 1, sprintAnchor, baseSprintNumber, settings).start;

  const sprintTasks = useMemo(() => {
    if (!sprintStart || !sprintEnd) return [];
    return tasks.filter((task) => {
      const assignedSprint = explicitSprintOf(task);
      if (assignedSprint !== null) return assignedSprint === sprintNumber;
      const taskStart = new Date(task.start);
      return !Number.isNaN(taskStart.getTime()) && taskStart >= sprintStart && taskStart < nextSprintStart;
    });
  }, [tasks, sprintStart, sprintEnd, nextSprintStart, sprintNumber]);
  const sprintPhases = useMemo(() => {
    const byPhase = new Map();
    sprintTasks.forEach((task) => {
      const phaseId = task.phaseId || "schedule-phase-default";
      if (!byPhase.has(phaseId)) byPhase.set(phaseId, {
        id: phaseId,
        name: task.phaseName || "Sprint tasks",
        tasks: [],
      });
      byPhase.get(phaseId).tasks.push(task);
    });
    return [...byPhase.values()].map((phase) => ({
      ...phase,
      start: new Date(Math.min(...phase.tasks.map((task) => new Date(task.start).getTime()))).toISOString(),
      end: new Date(Math.max(...phase.tasks.map((task) => new Date(task.end).getTime()))).toISOString(),
    }));
  }, [sprintTasks]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <Card className="border-primary/20 bg-primary/[0.03] shadow-sm">
        <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
          <div>
            <CardTitle className="text-base">{sprintLabel}</CardTitle>
            <CardDescription>
              {formatShortDate(sprintStart)} – {formatShortDate(sprintEnd)} · {sprintLengthDays} working days
            </CardDescription>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button variant="outline" size="sm" onClick={() => setSprintOffset((offset) => offset - 1)} disabled={sprintOffset <= 0} aria-label="Previous sprint">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" onClick={() => setSprintOffset((offset) => offset + 1)} disabled={Boolean(projectEnd && sprintEnd >= projectEnd)} aria-label="Next sprint">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>
      </Card>

      {loading
        ? <Skeleton className="h-[28rem] w-full" />
        : <>
          <Card>
            <CardHeader><CardTitle className="text-base">{sprintLabel} Gantt</CardTitle></CardHeader>
            <CardContent>
              <GanttChart
                phases={sprintPhases}
                rangeStart={sprintStart}
                rangeEnd={sprintEnd}
                groupByRequirement
                projectId={activeProjectId}
              />
            </CardContent>
          </Card>
          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="text-base">Sprint Burndown</CardTitle></CardHeader>
              <CardContent>
                <BurndownChart tasks={sprintTasks} rangeStart={sprintStart} rangeEnd={sprintEnd} height={220} />
              </CardContent>
            </Card>
            <RootCausePanel tasks={sprintTasks} label="Sprint" />
          </div>
          <TaskAssignmentList tasks={sprintTasks} projectId={activeProjectId} paginationKey="sprint" defaultStart={sprintStart} />
        </>}
    </div>
  );
}
