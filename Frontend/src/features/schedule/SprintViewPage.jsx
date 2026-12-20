import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, GitCompare } from "lucide-react";
import { RootCausePanel } from "./components/RootCausePanel";
import { TaskAssignmentList } from "./components/TaskAssignmentList";
import { BurndownChart } from "./components/BurndownChart";
import { BaselineCompareModal } from "./components/BaselineCompareModal";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "../../components/ui/card";
import { Button } from "../../components/ui/button";
import { Skeleton } from "../../components/ui/skeleton";
import { GanttChart } from "./components/GanttChart";
import { ScheduleStatRow } from "./components/ScheduleStatRow";
import { VarianceDrillDownModal } from "./components/VarianceDrillDownModal";
import { ResourceProfileModal } from "./components/ResourceProfileModal";
import { useSchedulePhases } from "../../hooks/useSchedulePhases";
import { useResourceCapacity } from "../../hooks/useResourceCapacity";
import { useScheduleView } from "../../hooks/useScheduleView";
import { useRole, ROLES } from "../../context/RoleContext";
import { addWorkingDays, endOfWorkingDays, useWorkCalendar } from "./context/WorkCalendarContext";
import {
  flattenTasks,
  isAtRisk,
  overlapsRange,
  formatShortDate,
  taskAssigneeIds,
  TODAY,
} from "./lib/scheduleUtils";

export function SprintViewPage() {
  const { activeProject, activeProjectId } = useScheduleView();
  const { data: phases, loading } = useSchedulePhases(activeProjectId);
  const { data: capacity } = useResourceCapacity(activeProjectId);
  const { role } = useRole();
  const { settings } = useWorkCalendar();
  const isPM = role === ROLES.PM;
  const [sprintOffset, setSprintOffset] = useState(0);
  const [selectedTask, setSelectedTask] = useState(null);
  const [selectedCapacity, setSelectedCapacity] = useState(null);
  const [listDrill, setListDrill] = useState(null);
  const [compareOpen, setCompareOpen] = useState(false);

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
  const assignedSprintNumbers = tasks
    .map((task) => Number.isInteger(task.plannedSprintNumber)
      ? task.plannedSprintNumber
      : task.status === "done" && Number.isInteger(task.sprintNumber) ? task.sprintNumber : null)
    .filter(Number.isInteger);
  const inferredSprintNumber = assignedSprintNumbers.length
    ? Math.max(...assignedSprintNumbers)
    : firstSprintNumber;
  const baseSprintNumber = hasConfiguredSprint ? sprint.number : inferredSprintNumber;
  const sprintLengthDays = Number(settings.sprintDays ?? 10);
  const sprintStart = addWorkingDays(sprintAnchor, sprintOffset * sprintLengthDays, settings.workdays);
  const sprintEnd = endOfWorkingDays(sprintStart, sprintLengthDays, settings.workdays);
  const sprintNumber = baseSprintNumber + sprintOffset;
  const sprintLabel = sprintOffset === 0 && hasConfiguredSprint ? sprint.name : `Sprint ${sprintNumber}`;

  const sprintTasks = useMemo(() => {
    if (!sprintStart || !sprintEnd) return [];
    return tasks.filter((task) => {
      const assignedSprint = Number.isInteger(task.plannedSprintNumber)
        ? task.plannedSprintNumber
        : task.status === "done" && Number.isInteger(task.sprintNumber) ? task.sprintNumber : null;
      return assignedSprint === null ? overlapsRange(task, sprintStart, sprintEnd) : assignedSprint === sprintNumber;
    });
  }, [tasks, sprintStart, sprintEnd, sprintNumber, settings]);
  const delayedTasks = sprintTasks.filter(isAtRisk);
  const peopleCount = new Set(sprintTasks.flatMap(taskAssigneeIds)).size;

  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      {/* Top summary strip: header + nav, 4 quick stats, and ONE button
          into Insights. Never the chart or backlog list themselves: those
          live only in the docked drawer below, so they can never compete
          with the Gantt for the same vertical space. */}
      <div className="shrink-0 space-y-4">
        <Card className="border-primary/20 bg-primary/[0.03] shadow-sm">
          <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
            <div>
              <CardTitle className="text-base">{sprintLabel}</CardTitle>
              <CardDescription>
                {formatShortDate(sprintStart)} – {formatShortDate(sprintEnd)} · {sprintLengthDays} working days
              </CardDescription>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button variant="outline" size="sm" onClick={() => setSprintOffset((o) => o - 1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="sm" onClick={() => setSprintOffset((o) => o + 1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="sm" onClick={() => setCompareOpen(true)}>
                <GitCompare className="h-4 w-4" />
                Original Schedule
              </Button>
            </div>
          </CardHeader>
        </Card>

        <ScheduleStatRow tasks={sprintTasks} delayedCount={delayedTasks.length} peopleCount={peopleCount} />
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4">
        <div className="min-w-0 flex-1">
          {loading ? (
            <Skeleton className="h-full min-h-[24rem] w-full" />
          ) : (
            <GanttChart
              phases={phases}
              rangeStart={sprintStart}
              rangeEnd={sprintEnd}
              onSelectTask={setSelectedTask}
              onSelectResource={setSelectedCapacity}
              capacity={capacity}
              isPM={isPM}
              groupByRequirement
              projectId={activeProjectId}
            />
          )}
        </div>

        {!loading && (
          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Sprint Burndown</CardTitle>
              </CardHeader>
              <CardContent><BurndownChart tasks={sprintTasks} rangeStart={sprintStart} rangeEnd={sprintEnd} height={220} /></CardContent>
            </Card>
            <RootCausePanel
            tasks={sprintTasks}
            label="Sprint"
            onSelectCause={(category, affected) => {
              setListDrill({ title: category, subtitle: `${affected.length} task${affected.length !== 1 ? "s" : ""} affected in this sprint`, tasks: affected });
            }}
            />
          </div>
        )}

        {!loading && <TaskAssignmentList tasks={sprintTasks} onSelectTask={setSelectedTask} projectId={activeProjectId} />}

      </div>

      <VarianceDrillDownModal
        task={selectedTask}
        tasks={listDrill?.tasks}
        title={listDrill?.title}
        subtitle={listDrill?.subtitle}
        projectId={activeProjectId}
        open={Boolean(selectedTask || listDrill)}
        onOpenChange={(o) => {
          if (!o) {
            setSelectedTask(null);
            setListDrill(null);
          }
        }}
      />
      <ResourceProfileModal
        capacity={selectedCapacity}
        phases={phases}
        open={Boolean(selectedCapacity)}
        onOpenChange={(o) => !o && setSelectedCapacity(null)}
        onSelectTask={(task) => {
          setSelectedCapacity(null);
          setSelectedTask(task);
        }}
      />
      <BaselineCompareModal
        open={compareOpen}
        onOpenChange={setCompareOpen}
        tasks={sprintTasks}
        label="Sprint"
      />
    </div>
  );
}
