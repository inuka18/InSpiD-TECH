import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CalendarClock, ChevronLeft, ChevronRight, PlaneTakeoff, GitCompare, Diamond, X } from "lucide-react";
import { RootCausePanel } from "./components/RootCausePanel";
import { BaselineCompareModal } from "./components/BaselineCompareModal";
import { Card, CardHeader, CardTitle, CardContent } from "../../components/ui/card";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Avatar, AvatarFallback } from "../../components/ui/avatar";
import { Skeleton } from "../../components/ui/skeleton";
import { EmptyState } from "../../components/common/EmptyState";
import { BurndownChart } from "./components/BurndownChart";
import { ScheduleStatRow } from "./components/ScheduleStatRow";
import { TaskAssignmentList } from "./components/TaskAssignmentList";
import { VarianceDrillDownModal } from "./components/VarianceDrillDownModal";
import { getLeaveLabel } from "./lib/leaveAutomation";
import { useSchedulePhases } from "../../hooks/useSchedulePhases";
import { useScheduleMilestones } from "../../hooks/useScheduleMilestones";
import { useResourceCapacity } from "../../hooks/useResourceCapacity";
import { useScheduleView } from "../../hooks/useScheduleView";
import { getTeamMemberById } from "../../data/mockTeam";
import { useWorkCalendar } from "./context/WorkCalendarContext";
import { useTeam } from "../../hooks/useTeam";
import { useRole, ROLES } from "../../context/RoleContext";
import { useScheduleHistory } from "./context/ScheduleHistoryContext";
import { updateScheduleMilestone } from "../../services/schedulePhasesService";
import { ResourceAvatar } from "../../components/common/ResourceAvatar";
import {
  flattenTasks,
  isTaskActiveOn,
  isAtRisk,
  statusBadgeVariant,
  statusLabel,
  TODAY,
  formatDayOfWeek,
  formatShortDate,
  addDays,
  isSameDay,
  startOfDay,
  isOnLeaveOnDate,
  taskAssigneeIds,
} from "./lib/scheduleUtils";
import { getProjectDateRange } from "./lib/projectDateRange";
import { MilestoneHistoryDialog } from "./components/MilestoneHistoryDialog";

export function DayViewPage() {
  const { activeProject, activeProjectId } = useScheduleView();
  const { data: phases, loading } = useSchedulePhases(activeProjectId);
  const { milestones } = useScheduleMilestones(activeProjectId);
  const { settings: workCalendar } = useWorkCalendar();
  const { data: capacity } = useResourceCapacity(activeProjectId);
  const { data: projectTeam = [] } = useTeam(activeProjectId);
  const { role } = useRole();
  const isPM = role === ROLES.PM;
  const { refreshSchedule } = useScheduleHistory();
  const teamById = useMemo(() => new Map(projectTeam.map((person) => [String(person.id), person])), [projectTeam]);
  const [viewDate, setViewDate] = useState(() => new Date(TODAY));
  const [selectedTask, setSelectedTask] = useState(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [milestoneNoticeOpen, setMilestoneNoticeOpen] = useState(false);
  const [selectedMilestone, setSelectedMilestone] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();

  const tasks = useMemo(() => flattenTasks(phases), [phases]);
  const updateMilestoneStatus = async (milestone, completed) => {
    const saved = await updateScheduleMilestone(activeProjectId, milestone.milestoneId, { date: new Date(milestone.date).toISOString(), completed });
    if (saved?.completed !== completed) throw new Error("The server did not save this milestone status. Restart or update the backend, then try again.");
    setSelectedMilestone((current) => current?.milestoneId === milestone.milestoneId ? { ...current, completed } : current);
    refreshSchedule();
  };
  const { start: projectStart, end: projectEnd } = getProjectDateRange(tasks, activeProject, workCalendar);
  const lastProjectDay = projectEnd ? new Date(projectEnd.getFullYear(), projectEnd.getMonth(), projectEnd.getDate()) : null;
  const viewDateKey = `${viewDate.getFullYear()}-${String(viewDate.getMonth() + 1).padStart(2, "0")}-${String(viewDate.getDate()).padStart(2, "0")}`;
  const specialHoliday = (workCalendar.specialHolidays ?? []).find((holiday) => String(holiday.date).slice(0, 10) === viewDateKey);
  const isNonWorkingDay = !workCalendar.workdays.includes(viewDate.getDay()) || Boolean(specialHoliday);
  useEffect(() => {
    if (loading) return;
    setViewDate(new Date(TODAY));
  }, [activeProjectId, loading]);

  // Deep link support: the Variance Drill-Down modal's task cards (and
  // Activity Feed / Notifications) land here with ?date=<iso> to jump
  // straight to the day that task starts on.
  useEffect(() => {
    if (loading) return;
    const dateParam = searchParams.get("date");
    if (!dateParam) return;
    // Calendar links use a date-only value. Parsing it at midday keeps the
    // selected calendar day stable in every browser time zone.
    const parsed = new Date(/^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? `${dateParam}T12:00:00` : dateParam);
    if (!Number.isNaN(parsed.getTime())) {
      const bounded = projectStart && parsed < projectStart
        ? projectStart
        : lastProjectDay && parsed > lastProjectDay ? lastProjectDay : parsed;
      setViewDate(bounded);
    }
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("date");
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, projectStart?.getTime(), lastProjectDay?.getTime(), loading]);

  const dayTasks = useMemo(
    () => isNonWorkingDay ? [] : tasks.filter((t) => isTaskActiveOn(t, viewDate)),
    [tasks, viewDate, workCalendar, isNonWorkingDay]
  );
  const dayMilestones = useMemo(() => milestones.filter((milestone) => isSameDay(milestone.date, viewDate)), [milestones, viewDate]);
  const hasOverdueMilestone = dayMilestones.some((milestone) => !milestone.completed && startOfDay(milestone.date) < startOfDay(TODAY));
  const milestoneDiamondClass = hasOverdueMilestone
    ? "fill-red-400 text-red-700 dark:text-red-400"
    : dayMilestones.length > 0 && dayMilestones.every((milestone) => milestone.completed)
      ? "fill-emerald-400 text-emerald-700 dark:text-emerald-400"
      : "fill-amber-400 text-amber-700 dark:text-amber-400";
  useEffect(() => {
    setMilestoneNoticeOpen(dayMilestones.length > 0);
    if (!dayMilestones.length) return undefined;
    const timer = window.setTimeout(() => setMilestoneNoticeOpen(false), 8000);
    return () => window.clearTimeout(timer);
  }, [viewDateKey, dayMilestones]);
  const delayedTasks = dayTasks.filter(isAtRisk);
  const peopleCount = new Set(dayTasks.flatMap(taskAssigneeIds)).size;
  const offToday = capacity.filter(
    (c) => isOnLeaveOnDate(c, viewDate)
  );

  if (loading) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="border-primary/20 bg-primary/[0.03]">
        <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
          <div>
            <CardTitle className="text-base">{formatDayOfWeek(viewDate)}</CardTitle>
            {specialHoliday && <Badge className="mt-2 border-fuchsia-200 bg-fuchsia-50 text-fuchsia-800">Special holiday: {specialHoliday.name}</Badge>}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button variant="outline" size="sm" onClick={() => setViewDate((d) => addDays(d, -1))} disabled={Boolean(projectStart && viewDate <= projectStart)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant={isSameDay(viewDate, TODAY) ? "default" : "outline"}
              size="sm"
              onClick={() => setViewDate(TODAY)}
            >
              Today
            </Button>
            <Button variant="outline" size="sm" onClick={() => setViewDate((d) => addDays(d, 1))} disabled={Boolean(lastProjectDay && viewDate >= lastProjectDay)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" onClick={() => setCompareOpen(true)}>
              <GitCompare className="h-4 w-4" />
              Original Schedule
            </Button>
          </div>
        </CardHeader>
      </Card>

      {isNonWorkingDay ? (
        <Card role="status" className="border-amber-300 bg-amber-50/80 dark:border-amber-800 dark:bg-amber-950/20">
          <CardContent className="flex items-start gap-3 py-6">
            <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" />
            <div>
              <h3 className="font-semibold text-foreground">{specialHoliday ? "Holiday" : "Non-working day"}</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {specialHoliday ? `${specialHoliday.name} · no tasks are scheduled for this day.` : "This day is outside the project working calendar. No tasks are scheduled."}
              </p>
            </div>
          </CardContent>
        </Card>
      ) : (
      <>
      <ScheduleStatRow tasks={dayTasks} delayedCount={delayedTasks.length} peopleCount={peopleCount} />

      {milestoneNoticeOpen && dayMilestones.length > 0 && <aside role="status" aria-live="polite" className="fixed right-4 top-20 z-[70] w-[min(92vw,26rem)] overflow-hidden rounded-xl border border-primary/20 border-l-4 border-l-primary bg-card shadow-xl animate-slide-up">
        <div className="flex items-start gap-3 p-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
            <Diamond className={`h-4 w-4 ${milestoneDiamondClass}`} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-primary">Schedule update · {formatShortDate(viewDate)}</p>
            <h2 className="mt-0.5 text-sm font-semibold text-foreground">Milestone on this day</h2>
            <ul className="mt-2 space-y-2">
              {dayMilestones.map((milestone) => {
                const overdue = !milestone.completed && startOfDay(milestone.date) < startOfDay(TODAY);
                const status = milestone.completed ? "Complete" : overdue ? "Overdue" : "Planned";
                return <li key={milestone.milestoneId} className="flex items-start gap-2 rounded-md border border-border bg-background px-2.5 py-2">
                  <button type="button" onClick={() => setSelectedMilestone(milestone)} className="min-w-0 flex-1 text-left text-xs font-medium text-foreground hover:text-primary hover:underline">{milestone.name}</button>
                  <Badge variant={milestone.completed ? "success" : overdue ? "danger" : "outline"} className="shrink-0 text-[10px]">{status}</Badge>
                </li>;
              })}
            </ul>
          </div>
          <button type="button" aria-label="Dismiss milestone notification" onClick={() => setMilestoneNoticeOpen(false)} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"><X className="h-4 w-4" /></button>
        </div>
      </aside>}

      <div className="grid gap-4 xl:grid-cols-2">
      <Card>
          <CardHeader>
            <CardTitle className="text-base">Day Burndown</CardTitle>
          </CardHeader>
          <CardContent>
            <BurndownChart tasks={dayTasks} rangeStart={viewDate} rangeEnd={viewDate} highlightDate={viewDate} height={180} />
          </CardContent>
      </Card>

      <RootCausePanel
        tasks={dayTasks}
        label="Day"
        onSelectCause={(category, affected) => {
          setSelectedTask({ _causeList: true, tasks: affected, title: category, subtitle: `${affected.length} task${affected.length !== 1 ? "s" : ""} affected today` });
        }}
      />
      </div>

      <TaskAssignmentList tasks={dayTasks} onSelectTask={setSelectedTask} projectId={activeProjectId} paginationKey="day" />

      <Card className="hidden">
        <CardHeader>
          <CardTitle className="text-base">Daily assignment details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {dayTasks.length === 0 ? (
            <EmptyState icon={CalendarClock} title="Nothing scheduled" />
          ) : (
            <>
              <div className="hidden grid-cols-[minmax(0,1fr)_minmax(15rem,.85fr)] gap-3 px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground sm:grid">
                <span>Task ID & task</span>
                <span>Assigned people</span>
              </div>
              {dayTasks.map((task) => {
              const assignees = taskAssigneeIds(task).map((id) => teamById.get(String(id)) ?? getTeamMemberById(id)).filter(Boolean);
              const assignee = assignees[0];
              return (
                <button
                  key={task.id}
                  onClick={() => setSelectedTask(task)}
                  className="grid w-full items-center gap-3 rounded-lg border border-border p-3 text-left transition-colors hover:border-primary/40 hover:bg-primary/5 sm:grid-cols-[minmax(0,1fr)_minmax(15rem,.85fr)]"
                >
                  <div className="flex shrink-0 -space-x-2 sm:col-start-2 sm:row-start-1" title={assignees.map((person) => person.name).join(", ") || "Unassigned"}>
                    {assignees.length > 0 ? assignees.slice(0, 3).map((person) => (
                      <ResourceAvatar key={person.id} member={person} className="z-10" avatarClassName="h-8 w-8 border-2 border-background text-[10px]" />
                    )) : (
                      <Avatar className="h-8 w-8 text-[10px]"><AvatarFallback>?</AvatarFallback></Avatar>
                    )}
                  </div>
                  <div className="min-w-0 sm:contents">
                    <p className="truncate text-sm font-medium text-foreground sm:col-start-1 sm:row-start-1">
                      <span className="mr-2 font-mono text-xs font-medium text-muted-foreground">{task.id}</span>
                      {task.name}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 sm:col-start-2 sm:row-start-1 sm:ml-10 sm:mt-0">
                      <Badge variant={statusBadgeVariant(task)} className="text-[10px]">
                        {statusLabel(task)}
                      </Badge>
                      <span className="text-xs font-medium text-foreground">Assigned to {assignees.map((person) => person.name).join(", ") || "Unassigned"}</span>
                      <span className="text-xs text-muted-foreground">
                        {assignee?.name ?? "Unassigned"} · {task.progress}% complete
                      </span>
                    </div>
                  </div>
                </button>
              );
              })}
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Off {isSameDay(viewDate, TODAY) ? "Today" : "That Day"}</CardTitle>
        </CardHeader>
        <CardContent>
          {offToday.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">Everyone's available.</p>
          ) : (
            <ul className="space-y-2">
              {offToday.map((c) => {
                const leaveTasks = flattenTasks(phases).filter((task) =>
                  ((taskAssigneeIds(task).includes(c.memberId)
                    || task.originalAssigneeId === c.memberId
                    || task.prevAssigneeId === c.memberId) && isTaskActiveOn(task, viewDate))
                  || (task.reallocatedFrom === c.name && task.leaveDate && isSameDay(task.leaveDate, viewDate))
                );
                return <li key={c.id} className="flex items-center gap-3 rounded-lg border border-dashed border-border p-3">
                  <ResourceAvatar member={c} avatarClassName="h-8 w-8 shrink-0 text-[10px]" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{c.name}</p>
                    <p className="text-xs text-muted-foreground">{c.role}</p>
                    <p className="mt-0.5 text-[11px] font-medium text-status-atrisk-fg">{getLeaveLabel(c.leaveType ?? "full-day", c.leaveHours)} leave</p>
                    <div className="mt-2 space-y-1">
                      {leaveTasks.length ? leaveTasks.map((task) => (
                        <button key={task.id} type="button" onClick={() => setSelectedTask(task)} className="block max-w-full truncate text-left text-xs font-medium text-primary hover:underline">{task.name}</button>
                      )) : <span className="text-xs text-muted-foreground">No tasks assigned</span>}
                    </div>
                  </div>
                  <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                    <PlaneTakeoff className="h-3.5 w-3.5" />
                    {c.returnDate ? `Back ${formatShortDate(c.returnDate)}` : "On PTO"}
                  </span>
                </li>;
              })}
            </ul>
          )}
        </CardContent>
      </Card>
      </>
      )}

      <VarianceDrillDownModal
        task={selectedTask?._causeList ? null : selectedTask}
        tasks={selectedTask?._causeList ? selectedTask.tasks : undefined}
        title={selectedTask?._causeList ? selectedTask.title : undefined}
        subtitle={selectedTask?._causeList ? selectedTask.subtitle : undefined}
        projectId={activeProjectId}
        open={Boolean(selectedTask)}
        onOpenChange={(o) => !o && setSelectedTask(null)}
      />
      <BaselineCompareModal
        open={compareOpen}
        onOpenChange={setCompareOpen}
        tasks={dayTasks}
        label="Day"
        showGantt={false}
      />
      <MilestoneHistoryDialog milestone={selectedMilestone} open={Boolean(selectedMilestone)} canEditStatus={isPM} onUpdateStatus={updateMilestoneStatus} onOpenChange={(open) => { if (!open) setSelectedMilestone(null); }} />
    </div>
  );
}
