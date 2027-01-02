import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, Maximize2, Minimize2, GanttChartSquare, Diamond, X, Pencil, Trash2 } from "lucide-react";
import { createPortal } from "react-dom";
import { TaskBar } from "./TaskBar";
import { Avatar, AvatarFallback } from "../../../components/ui/avatar";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel } from "../../../components/ui/dropdown-menu";
import { getTeamMemberById } from "../../../data/mockTeam";
import { getRequirementsForProject } from "../../../data/mockRequirements";
import { TASK_STATUSES } from "../../../data/mockSchedulePhases";
import {
  TODAY, statusBarClass, statusLabel, formatShortDate, addDays,
  startOfWeek, startOfMonth, startOfDay, daysBetween, rescheduleTaskByDays, setTaskStatus, taskAssigneeIds,
} from "../lib/scheduleUtils";
import { useScheduleHistory } from "../context/ScheduleHistoryContext";
import { cn } from "../../../lib/utils";
import { useWorkCalendar, workingDaysBetween } from "../context/WorkCalendarContext";
import { getTaskEffortMinutes } from "../lib/requirementPlanner";
import { updateScheduleTask, fetchScheduleMilestones, createScheduleMilestone, updateScheduleMilestone, deleteScheduleMilestone } from "../../../services/schedulePhasesService";
import { fetchProjectTeam } from "../../../services/teamService";
import { ResourceAvatar } from "../../../components/common/ResourceAvatar";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { MilestoneHistoryDialog } from "./MilestoneHistoryDialog";

const HEADER_H = 48;
const PHASE_H  = 32;
const ROW_H    = 48;
const MILESTONE_H = 40;
const PANE_SCROLLBAR_BUFFER_H = 16;

// Fixed-width columns (short, fixed-format content). Name and Resource are
// flexible — see the flex-basis classes used directly in the header/row markup.
const FIXED_COLS = {
  num:      { label: "#",      w: 38, align: "center" },
  duration: { label: "Span",   w: 52, align: "center" },
  start:    { label: "Start",  w: 78, align: "left" },
  finish:   { label: "Finish", w: 78, align: "left" },
};

const STATUS_DOT = {
  "not-started": "bg-muted-foreground/40",
  "in-progress":  "bg-primary",
  review:         "bg-status-modified-fg",
  done:           "bg-status-confirmed-fg",
};
const STATUS_TEXT = {
  "not-started": "Not Started",
  "in-progress":  "In Progress",
  review:         "Review",
  done:           "Done",
};

function getTaskDateRange(tasks) {
  return {
    start: new Date(Math.min(...tasks.map((task) => new Date(task.start).getTime()))),
    end: new Date(Math.max(...tasks.map((task) => new Date(task.end).getTime()))),
  };
}

function dependencyTaskId(dependency) {
  return typeof dependency === "string"
    ? dependency.trim()
    : String(dependency?.id ?? dependency?.taskId ?? dependency?.predecessorId ?? "").trim();
}

// Smart ticks: day labels when pxPerDay >= 20, week otherwise for percentage mode
function buildTicks(rangeStart, rangeEnd, scale, usesPx, pxPerDay) {
  const totalDays = daysBetween(rangeStart, rangeEnd);
  const ticks = [];

  if (usesPx) {
    if (pxPerDay >= 20) {
      let cur = new Date(rangeStart);
      while (cur <= rangeEnd) {
        ticks.push({ key: cur.toISOString(), pos: scale(cur), label: formatShortDate(cur), isWeekend: cur.getDay() === 0 || cur.getDay() === 6 });
        cur = addDays(cur, 1);
      }
    } else if (pxPerDay >= 8) {
      let cur = startOfWeek(rangeStart);
      while (cur <= rangeEnd) {
        ticks.push({ key: cur.toISOString(), pos: scale(cur), label: formatShortDate(cur) });
        cur = addDays(cur, 7);
      }
    } else {
      let cur = startOfMonth(rangeStart);
      while (cur <= rangeEnd) {
        if (cur >= rangeStart) {
          ticks.push({ key: cur.toISOString(), pos: scale(cur), label: cur.toLocaleDateString(undefined, { month: "short", year: "numeric" }) });
        }
        const next = new Date(cur);
        next.setMonth(next.getMonth() + 1);
        cur = next;
      }
      if (ticks.length === 0) {
        ticks.push({ key: "start", pos: scale(rangeStart), label: rangeStart.toLocaleDateString(undefined, { month: "short", year: "numeric" }) });
      }
    }
  } else {
    if (totalDays <= 31) {
      let cur = new Date(rangeStart);
      while (cur <= rangeEnd) {
        ticks.push({ key: cur.toISOString(), pos: scale(cur), label: formatShortDate(cur), isWeekend: cur.getDay() === 0 || cur.getDay() === 6 });
        cur = addDays(cur, 1);
      }
    } else {
      let cur = startOfWeek(rangeStart);
      while (cur <= rangeEnd) {
        ticks.push({ key: cur.toISOString(), pos: scale(cur), label: formatShortDate(cur) });
        cur = addDays(cur, 7);
      }
    }
  }
  return ticks;
}

function StatusDot({ task, isPM, onChangeStatus }) {
  const dot = (
    <span className={cn("h-2 w-2 shrink-0 rounded-full", STATUS_DOT[task.status] ?? statusBarClass(task))} title={statusLabel(task)} />
  );
  if (!isPM) return dot;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" onClick={(e) => e.stopPropagation()} className="shrink-0 rounded-full p-0.5 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-primary" title="Change status">
          {dot}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>Set status</DropdownMenuLabel>
        {TASK_STATUSES.map((s) => (
          <DropdownMenuItem key={s} onClick={() => onChangeStatus(task, s)}>
            <span className={cn("h-2 w-2 rounded-full", STATUS_DOT[s])} />
            {STATUS_TEXT[s]}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ------ Core chart body (shared between inline + fullscreen) ------------------------------------------------------------------
function GanttBody({
  flatRows, collapsed, toggleCollapsed, groupByRequirement, groupByPhaseRequirement,
  rangeStart, rangeEnd, ticks, todayPos, usesPx, coordWidth, timelineHeight, ganttViewportHeight, scale,
  dependencyLines, dependencyRelations, onSelectTask, onSelectResource, capacity, isPM,
  teamById,
  handleReschedule, handleChangeStatus, totalDays, pxPerDay,
  workCalendar, milestones = [], onMilestoneClick, onShowTaskMilestoneHistory,
  fullscreen = false,
}) {
  const containerRef = useRef(null);
  const leftPaneRef = useRef(null);
  const rightPaneRef = useRef(null);
  const syncPaneScroll = (sourceRef, targetRef) => {
    if (targetRef.current && targetRef.current.scrollTop !== sourceRef.current.scrollTop) {
      targetRef.current.scrollTop = sourceRef.current.scrollTop;
    }
  };
  const unit = usesPx ? "px" : "%";
  const [hoveredRowId, setHoveredRowId] = useState(null);

  return (
    <div className={cn("w-full min-w-0 overflow-hidden rounded-xl", fullscreen && "h-full")}>
    <div className={cn("flex w-full min-w-0 overflow-hidden rounded-xl border border-border bg-card text-xs shadow-sm", fullscreen && "h-full")}>

      {/* ------ Left label column — responsive width so Name/Resource get real room
           but the timeline pane never gets squeezed down to nothing ------ */}
      <div ref={leftPaneRef} onScroll={() => syncPaneScroll(leftPaneRef, rightPaneRef)} className="relative z-20 flex shrink-0 basis-[46%] min-w-[260px] max-w-[700px] flex-col overflow-y-auto bg-card shadow-[5px_0_12px_-8px_rgba(15,23,42,0.32)] scrollbar-thin xl:min-w-[560px]" style={{ height: `${ganttViewportHeight}px` }}>

        {/* Column headers */}
        <div className="sticky top-0 z-30 flex h-12 shrink-0 items-stretch border-b border-border bg-gradient-to-b from-muted/60 to-muted/25">
          <div className="flex shrink-0 items-center justify-center border-r border-border/50 px-1.5 text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground" style={{ width: FIXED_COLS.num.w }}>
            {FIXED_COLS.num.label}
          </div>
          <div className="flex min-w-[90px] flex-[2] items-center border-r border-border/50 px-3 text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground xl:min-w-[180px]">
            {groupByPhaseRequirement ? "Sprint / Requirement / Task" : groupByRequirement ? "Requirement / Task" : "Task / Requirement"}
          </div>
          <div className="hidden shrink-0 items-center justify-center border-r border-border/50 px-1.5 text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground xl:flex" style={{ width: FIXED_COLS.duration.w }}>
            {FIXED_COLS.duration.label}
          </div>
          <div className="hidden shrink-0 items-center border-r border-border/50 px-1.5 text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground xl:flex" style={{ width: FIXED_COLS.start.w }}>
            {FIXED_COLS.start.label}
          </div>
          <div className="hidden shrink-0 items-center border-r border-border/50 px-1.5 text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground xl:flex" style={{ width: FIXED_COLS.finish.w }}>
            {FIXED_COLS.finish.label}
          </div>
          <div className="flex min-w-[85px] flex-1 items-center px-2 text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground xl:min-w-[125px] xl:flex-[1.3] xl:px-3">
            Resource
          </div>
        </div>

        {flatRows.map((row, idx) => {
          if (row.type === "phase") {
            const isCollapsed = collapsed.has(row.phase.id);
            return (
              <button
                key={row.phase.id}
                type="button"
                onClick={() => toggleCollapsed(row.phase.id)}
                className="flex h-8 w-full shrink-0 items-center gap-2 border-t border-border/70 bg-blue-50/80 px-3 text-left text-[10px] font-bold uppercase tracking-[0.1em] text-foreground outline-none transition-colors hover:bg-blue-100/80 focus-visible:bg-blue-100/80 dark:bg-blue-950/20 dark:hover:bg-blue-950/35 dark:focus-visible:bg-blue-950/35"
              >
                {isCollapsed ? <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" /> : <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" />}
                <span className="truncate">{row.phase.name}</span>
                <span className="ml-auto shrink-0 rounded-full border border-border/70 bg-background px-2 py-0.5 text-[9px] font-semibold normal-case tracking-normal text-muted-foreground">
                  {row.phase.tasks.length}
                </span>
              </button>
            );
          }

          if (row.type === "requirement") {
            const isCollapsed = collapsed.has(row.id);
            const requirementHours = row.tasks.reduce((sum, task) => sum + getTaskEffortMinutes(task, workCalendar), 0) / 60;
            return <button key={row.id} type="button" onClick={() => toggleCollapsed(row.id)} className="flex h-8 w-full shrink-0 items-center gap-2 border-t border-border/60 bg-slate-50/80 px-3 pl-8 text-left text-[10px] font-semibold text-foreground outline-none hover:bg-slate-100/80 dark:bg-slate-900/30 dark:hover:bg-slate-900/50">
              {isCollapsed ? <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground" /> : <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground" />}
              <span className="truncate font-mono text-[9px] text-primary">{row.requirementId}</span><span className="truncate">{row.title}</span>
              <span className="shrink-0 rounded bg-sky-100 px-1.5 py-0.5 text-[9px] font-semibold tabular-nums text-sky-800 dark:bg-sky-900/40 dark:text-sky-200">{requirementHours.toFixed(1)}h</span>
              <span className="ml-auto shrink-0 rounded-full border border-border/70 bg-background px-2 py-0.5 text-[9px] font-medium text-muted-foreground">{row.tasks.length}</span>
            </button>;
          }

          if (row.type === "milestone") {
            const { milestone } = row;
            const overdue = !milestone.completed && startOfDay(milestone.date) < startOfDay(TODAY);
            const markerClass = milestone.completed ? "fill-emerald-400 text-emerald-700" : overdue ? "fill-red-400 text-red-700" : "fill-amber-400 text-amber-700";
            return <div key={milestone.milestoneId} className="flex h-10 shrink-0 items-center gap-2 border-t border-amber-200/70 bg-amber-50/50 px-3 dark:border-amber-900/60 dark:bg-amber-950/10">
              <Diamond className={`h-3.5 w-3.5 shrink-0 ${markerClass}`} />
              <span className="min-w-0 flex-1 truncate text-[10px] font-semibold text-foreground" title={milestone.name}>{milestone.name}</span>
              <span className="shrink-0 text-[10px] font-medium tabular-nums text-muted-foreground">{formatShortDate(milestone.date)}</span>
              {isPM && <span className="flex shrink-0 items-center gap-0.5">
                <button type="button" aria-label={`Edit ${milestone.name}`} title="Edit milestone date" onClick={() => onMilestoneClick?.(milestone)} className="rounded p-1 text-muted-foreground hover:bg-background hover:text-primary"><Pencil className="h-3 w-3" /></button>
                <button type="button" aria-label={`Remove ${milestone.name}`} title="Remove milestone" onClick={() => onMilestoneClick?.(milestone)} className="rounded p-1 text-muted-foreground hover:bg-background hover:text-destructive"><Trash2 className="h-3 w-3" /></button>
              </span>}
            </div>;
          }

          const { task, num } = row;
          const relations = dependencyRelations.get(task.id) ?? { predecessors: [], successors: [] };
          const relationTitle = [
            relations.predecessors.length ? `Predecessors: ${relations.predecessors.map((item) => `${item.type} · ${item.task.name}`).join(", ")}` : "",
            relations.successors.length ? `Successors: ${relations.successors.map((item) => `${item.type} · ${item.task.name}`).join(", ")}` : "",
          ].filter(Boolean).join(" · ");
          const assignees = taskAssigneeIds(task).map((id) => teamById.get(String(id)) ?? getTeamMemberById(id)).filter(Boolean);
          const assignee = assignees[0];
          const resourceRecord = capacity?.find((c) => String(c.memberId) === String(task.assigneeId));
          const isEven          = idx % 2 === 0;
          const effortMinutes = task.durationMinutes ?? workingDaysBetween(task.start, task.end, workCalendar.workdays) * workCalendar.hoursPerDay * 60;
          const assignedMemberCount = Math.max(1, assignees.length);
          const dur             = Math.max(1, Math.ceil(effortMinutes / assignedMemberCount / (workCalendar.hoursPerDay * 60)));
          const isTaskLate      = new Date(task.end) > new Date(task.baselineEnd) && task.status !== "done";
          const isHovered       = hoveredRowId === task.id;

          return (
            <div
              key={task.id}
              onMouseEnter={() => setHoveredRowId(task.id)}
              onMouseLeave={() => setHoveredRowId((cur) => (cur === task.id ? null : cur))}
              className={cn(
                "flex shrink-0 items-stretch border-t border-border/50 transition-colors",
                isHovered ? "bg-blue-50/70 dark:bg-blue-950/25" : isEven ? "bg-card" : "bg-slate-50/80 dark:bg-slate-900/20",
                task.critical && "border-l-2 border-l-red-500"
              )}
              style={{ height: ROW_H }}
            >
              {/* # */}
              <div className="flex shrink-0 items-center justify-center border-r border-border/30 text-[10px] font-medium tabular-nums text-muted-foreground/70" style={{ width: FIXED_COLS.num.w }}>
                {String(num).padStart(2, "0")}
              </div>
              {/* Task Name — flexible, gets whatever room the panel has */}
              <div className="flex min-w-[90px] flex-[2] items-center gap-1.5 border-r border-border/30 px-2 xl:min-w-[180px] xl:gap-2 xl:px-3">
                <StatusDot task={task} isPM={isPM} onChangeStatus={handleChangeStatus} />
                {task.critical && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-500" title="Critical" />}
                {(relations.predecessors.length > 0 || relations.successors.length > 0) && <span className="flex shrink-0 items-center gap-1 rounded bg-violet-100 px-1.5 py-0.5 text-violet-700 dark:bg-violet-950 dark:text-violet-300" title={relationTitle} aria-label={relationTitle}>
                  {relations.predecessors.length > 0 && <span className="text-[8px] font-semibold tabular-nums">P {relations.predecessors.length}</span>}
                  {relations.successors.length > 0 && <span className="text-[8px] font-semibold tabular-nums">S {relations.successors.length}</span>}
                </span>}
                <div className="min-w-0 flex-1">
                <span className={cn("block truncate text-[11px] font-semibold leading-tight", isTaskLate ? "text-red-600 dark:text-red-400" : "text-foreground")} title={task.name}>{task.name}</span>
                  <span className="mt-1 block truncate font-mono text-[9px] leading-tight text-muted-foreground" title={task.id}>{task.id}</span>
                </div>
              </div>
              {/* Duration */}
              <div className="hidden shrink-0 items-center justify-center border-r border-border/30 text-[10px] font-medium tabular-nums text-muted-foreground xl:flex" style={{ width: FIXED_COLS.duration.w }}>
                {dur}d
              </div>
              {/* Start */}
              <div className={cn("hidden shrink-0 items-center border-r border-border/30 px-2 text-[10px] tabular-nums xl:flex", isTaskLate ? "text-red-600 dark:text-red-400" : "text-foreground")} style={{ width: FIXED_COLS.start.w }}>
                {formatShortDate(task.start)}
              </div>
              {/* Finish */}
              <div className={cn("hidden shrink-0 items-center border-r border-border/30 px-2 text-[10px] tabular-nums xl:flex", isTaskLate ? "text-red-600 dark:text-red-400" : "text-foreground")} style={{ width: FIXED_COLS.finish.w }}>
                {formatShortDate(task.end)}
              </div>
              {/* Resource — flexible */}
              <div className="flex min-w-[85px] flex-1 items-center gap-1 px-1.5 xl:min-w-[125px] xl:flex-[1.3] xl:gap-2 xl:px-3">
                {resourceRecord && onSelectResource ? (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onSelectResource(resourceRecord); }}
                    className="flex min-w-0 items-center gap-2 truncate rounded px-0.5 outline-none transition-colors hover:text-primary focus-visible:ring-2 focus-visible:ring-primary"
                    title={`View ${assignee?.name ?? "assignee"}`}
                  >
                    <div className="flex shrink-0 items-center -space-x-2">{assignees.slice(0, 2).map((person) => <ResourceAvatar key={person.id} member={person} className="z-10" avatarClassName="h-6 w-6 border-2 border-card text-[8px] shadow-sm ring-1 ring-border/50 xl:h-7 xl:w-7" />)}{assignees.length > 2 && <span className="z-20 flex h-5 w-5 items-center justify-center rounded-full border-2 border-card bg-muted text-[8px] font-semibold text-muted-foreground xl:h-6 xl:w-6" title={assignees.slice(2).map((person) => person.name).join(", ")}>+{assignees.length - 2}</span>}{assignees.length === 0 && <Avatar className="h-6 w-6 border-2 border-card text-[8px] shadow-sm xl:h-7 xl:w-7"><AvatarFallback className="bg-muted text-muted-foreground">?</AvatarFallback></Avatar>}</div>
                    <span className="min-w-0 truncate text-[10px] text-muted-foreground">{assignees.map((person) => person.name).join(", ") || "Unassigned"}</span>
                  </button>
                ) : (
                  <>
                    <div className="flex shrink-0 items-center -space-x-2">{assignees.slice(0, 2).map((person) => <ResourceAvatar key={person.id} member={person} className="z-10" avatarClassName="h-6 w-6 border-2 border-card text-[8px] shadow-sm ring-1 ring-border/50 xl:h-7 xl:w-7" />)}{assignees.length > 2 && <span className="z-20 flex h-5 w-5 items-center justify-center rounded-full border-2 border-card bg-muted text-[8px] font-semibold text-muted-foreground xl:h-6 xl:w-6" title={assignees.slice(2).map((person) => person.name).join(", ")}>+{assignees.length - 2}</span>}{assignees.length === 0 && <Avatar className="h-6 w-6 border-2 border-card text-[8px] shadow-sm xl:h-7 xl:w-7"><AvatarFallback className="bg-muted text-muted-foreground">?</AvatarFallback></Avatar>}</div>
                    <span className="min-w-0 truncate text-[10px] text-muted-foreground">{assignees.map((person) => person.name).join(", ") || "Unassigned"}</span>
                  </>
                )}
              </div>
            </div>
          );
        })}
        <div aria-hidden="true" className="h-12 shrink-0" />
      </div>

      {/* ------ Right timeline ------ */}
      <div ref={rightPaneRef} onScroll={() => syncPaneScroll(rightPaneRef, leftPaneRef)} className="relative min-w-0 flex-1 overflow-auto bg-card scrollbar-thin" style={{ height: `${ganttViewportHeight}px` }} role="presentation">
        <div className="relative" ref={containerRef} style={{ width: usesPx ? `${coordWidth}px` : "100%" }}>

              <div className="sticky top-0 z-30 h-12 border-b border-border bg-gradient-to-b from-muted/60 to-muted/25">
            {ticks.map((tick) => (
              <span
                key={tick.key}
                className={cn(
                  "absolute top-1/2 -translate-y-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-medium",
                  tick.isWeekend ? "text-muted-foreground/50" : "text-muted-foreground"
                )}
                style={{ left: `${tick.pos}${unit}` }}
              >
                {tick.label}
              </span>
            ))}
          </div>

          {Array.from({ length: totalDays + 1 }, (_, dayOffset) => {
            const date = addDays(rangeStart, dayOffset);
            if (date.getDay() !== 0 && date.getDay() !== 6) return null;
            const dayWidth = 100 / Math.max(totalDays, 1);
            return (
              <div
                key={`weekend-${date.toISOString()}`}
                className="pointer-events-none absolute bottom-0 top-12 bg-slate-500/[0.045]"
                style={{
                  left: usesPx ? `${dayOffset * pxPerDay}px` : `${dayOffset * dayWidth}%`,
                  width: usesPx ? pxPerDay : `${dayWidth}%`,
                }}
              />
            );
          })}

          {ticks.map((tick) => (
            <div
              key={`grid-${tick.key}`}
              className="pointer-events-none absolute bottom-0 top-12 w-px bg-border/60"
              style={{ left: `${tick.pos}${unit}` }}
            />
          ))}

          {todayPos != null && (
            <div
              className="pointer-events-none absolute bottom-0 top-0 z-40 w-[2px] bg-red-500/90 shadow-[0_0_2px_rgb(239_68_68_/_25%)]"
              style={{ left: `${todayPos}${unit}` }}
            >
              <span className="absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap rounded-b-md bg-red-500 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-white shadow-sm">
                Today
              </span>
            </div>
          )}

          {dependencyLines.length > 0 && (
            <svg
              className="pointer-events-none absolute left-0 top-0 z-10 h-full w-full"
              viewBox={`0 0 ${coordWidth} ${timelineHeight}`}
              preserveAspectRatio="none"
              style={{ height: `${timelineHeight}px` }}
            >
              <defs>
                <marker id="gantt-dep-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M0,0 L8,4 L0,8 Z" className="fill-violet-600 dark:fill-violet-400" />
                </marker>
              </defs>
              {dependencyLines.map((line) => (
                <path
                  key={line.key}
                  d={`M${line.x1},${line.y1} C${(line.x1 + line.x2) / 2},${line.y1} ${(line.x1 + line.x2) / 2},${line.y2} ${line.x2},${line.y2}`}
                  fill="none"
                  className="stroke-violet-600 dark:stroke-violet-400"
                  strokeWidth={2.25}
                  vectorEffect="non-scaling-stroke"
                  markerEnd="url(#gantt-dep-arrow)"
                />
              ))}
            </svg>
          )}

          {flatRows.map((row, idx) => {
            if (row.type === "milestone") {
              const milestone = row.milestone;
              const overdue = !milestone.completed && startOfDay(milestone.date) < startOfDay(TODAY);
              const markerClass = milestone.completed ? "fill-emerald-400 text-emerald-700" : overdue ? "fill-red-400 text-red-700" : "fill-amber-400 text-amber-700";
              const pos = scale(milestone.date);
              return <div key={`timeline:${milestone.milestoneId}`} className="relative h-10 shrink-0 border-t border-amber-200/70 bg-amber-50/30 dark:border-amber-900/60 dark:bg-amber-950/5">
                <div className="absolute bottom-0 top-0 border-l border-dashed border-amber-500/40" style={{ left: `${pos}${unit}` }} />
                <button type="button" onClick={() => onMilestoneClick?.(milestone)} title={`${milestone.name} · ${formatShortDate(milestone.date)} · click for date history`} aria-label={`${milestone.name}, ${formatShortDate(milestone.date)}`} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded bg-card p-0.5 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-primary" style={{ left: `${pos}${unit}` }}>
                  <Diamond className={`h-4 w-4 ${markerClass}`} />
                </button>
              </div>;
            }
            if (row.type === "phase" || row.type === "requirement") {
              const start = row.type === "phase" ? row.phase.start : row.start;
              const end = row.type === "phase" ? row.phase.end : row.end;
              const total = Math.max(totalDays, 1);
              const leftDays = Math.max(0, Math.min(total, daysBetween(rangeStart, start)));
              const rightDays = Math.max(leftDays, Math.min(total, daysBetween(rangeStart, end)));
              const left = usesPx ? leftDays * pxPerDay : (leftDays / total) * 100;
              const width = usesPx
                ? Math.max((rightDays - leftDays) * pxPerDay, 6)
                : Math.max(((rightDays - leftDays) / total) * 100, 0.5);
              const unit = usesPx ? "px" : "%";
              const isSprintRow = row.type === "phase";
              return <div key={row.id ?? row.phase.id} className={cn("relative h-8 border-t border-border/70", isSprintRow ? "bg-blue-50/80 dark:bg-blue-950/20" : "bg-slate-50/80 dark:bg-slate-900/30")}>
                <div
                  className={cn("absolute top-1.5 h-5 rounded-md border px-2 text-[9px] font-semibold leading-[18px] text-white shadow-sm", isSprintRow ? "border-indigo-700/30 bg-indigo-600 dark:bg-indigo-500" : "border-sky-700/30 bg-sky-600 dark:bg-sky-500")}
                  style={{ left: `${left}${unit}`, width: `${width}${unit}` }}
                  title={`${isSprintRow ? row.phase.name : row.title}: ${formatShortDate(start)} to ${formatShortDate(end)}`}
                  aria-label={`${isSprintRow ? "Sprint" : "Requirement"} timeline bar`}
                >
                  <span className="block truncate">{isSprintRow ? row.phase.name : row.requirementId === "No requirement" ? "Tasks without a linked requirement" : `${row.requirementId}: ${row.title}`}</span>
                </div>
              </div>;
            }
            const { task } = row;
            const isEven = idx % 2 === 0;
            const isHovered = hoveredRowId === task.id;
            return (
              <div
                key={task.id}
                onMouseEnter={() => setHoveredRowId(task.id)}
                onMouseLeave={() => setHoveredRowId((cur) => (cur === task.id ? null : cur))}
                className={cn(
                  "h-12 shrink-0 border-t border-border/40 transition-colors duration-150",
                  isHovered ? "bg-blue-50/70 dark:bg-blue-950/25" : isEven ? "bg-card" : "bg-slate-50/80 dark:bg-slate-900/20"
                )}
              >
                <TaskBar
                  task={task}
                  rangeStart={rangeStart}
                  rangeEnd={rangeEnd}
                  onClick={onSelectTask}
                  onShowMilestoneHistory={onShowTaskMilestoneHistory}
                  draggable={isPM && task.status !== "done"}
                  onReschedule={handleReschedule}
                  containerRef={containerRef}
                  totalDays={totalDays}
                  pxPerDay={usesPx ? pxPerDay : null}
                  rowHeight={ROW_H}
                />
              </div>
            );
          })}
          <div aria-hidden="true" className="h-12" />
        </div>
      </div>
    </div>
    </div>
  );
}

// ------ Fullscreen overlay ------------------------------------------------------------------------------------------------------------------------------------------------------------------------
function FullscreenGantt({ onClose, children }) {
  return createPortal(
    <div className="fixed inset-0 z-[100] flex flex-col bg-background">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border bg-card px-4 shadow-sm">
        <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <GanttChartSquare className="h-4 w-4 text-muted-foreground" />
          Project schedule — Full Screen
        </span>
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground outline-none transition-colors hover:border-primary/40 hover:text-primary focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Minimize2 className="h-3.5 w-3.5" />
          Exit Full Screen
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-4">
        {children}
      </div>
    </div>,
    document.body
  );
}

// ------ Main export ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
export function GanttChart({ phases, rangeStart, rangeEnd, onSelectTask, onSelectResource, capacity, pxPerDay, isPM = true, groupByRequirement = false, groupByPhaseRequirement = false, projectId }) {
  const { settings: workCalendar } = useWorkCalendar();
  const [projectTeam, setProjectTeam] = useState([]);
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [renderTick, bump]        = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [milestones, setMilestones] = useState([]);
  const [milestoneName, setMilestoneName] = useState("");
  const [milestoneDate, setMilestoneDate] = useState("");
  const [milestoneError, setMilestoneError] = useState("");
  const [milestoneFormOpen, setMilestoneFormOpen] = useState(false);
  const [selectedMilestone, setSelectedMilestone] = useState(null);
  const forceRender = () => bump((n) => n + 1);
  const { pushHistory, refreshSchedule, refreshToken, activeVersion } = useScheduleHistory();
  const canEditSchedule = isPM && !activeVersion;
  useEffect(() => {
    let cancelled = false;
    fetchProjectTeam(projectId)
      .then((team) => { if (!cancelled) setProjectTeam(team); })
      .catch(() => { if (!cancelled) setProjectTeam([]); });
    return () => { cancelled = true; };
  }, [projectId]);
  const loadMilestones = async () => {
    if (!projectId) return;
    try { setMilestones(await fetchScheduleMilestones(projectId)); }
    catch (error) { setMilestoneError(error.message || "Could not load milestones."); }
  };
  useEffect(() => { loadMilestones(); }, [projectId, refreshToken]);
  const addManualMilestone = async (event) => {
    event.preventDefault();
    setMilestoneError("");
    try {
      await createScheduleMilestone(projectId, { name: milestoneName.trim(), date: new Date(`${milestoneDate}T12:00:00`).toISOString() });
      setMilestoneName(""); setMilestoneDate(""); setMilestoneFormOpen(false); await loadMilestones();
    } catch (error) { setMilestoneError(error.message || "Could not add milestone."); }
  };
  const showMilestoneHistory = (milestone) => {
    setSelectedMilestone(milestone);
  };
  const removeManualMilestone = async (milestone) => {
    await deleteScheduleMilestone(projectId, milestone.milestoneId);
    await loadMilestones();
  };
  const updateManualMilestoneDate = async (milestone, date) => {
    try {
      await updateScheduleMilestone(projectId, milestone.milestoneId, { date: new Date(`${date}T12:00:00`).toISOString() });
      await loadMilestones();
      return true;
    } catch (error) {
      throw error;
    }
  };
  const updateMilestoneStatus = async (milestone, completed) => {
    const saved = await updateScheduleMilestone(projectId, milestone.milestoneId, { date: new Date(milestone.date).toISOString(), completed });
    if (saved?.completed !== completed) throw new Error("The server did not save this milestone status. Restart or update the backend, then try again.");
    setSelectedMilestone((current) => current?.milestoneId === milestone.milestoneId ? { ...current, completed } : current);
    await loadMilestones();
    refreshSchedule();
  };
  const teamById = useMemo(() => new Map(projectTeam.map((member) => [String(member.id), member])), [projectTeam]);
  const allTasks = useMemo(() => phases.flatMap((phase) => phase.tasks ?? []), [phases]);
  const taskById = useMemo(() => new Map(allTasks.map((task) => [task.id, task])), [allTasks]);
  const dependencyRelations = useMemo(() => {
    const relations = new Map(allTasks.map((task) => [task.id, { predecessors: [], successors: [] }]));
    allTasks.forEach((task) => {
      (task.dependencies ?? []).map(dependencyTaskId).filter(Boolean).forEach((predecessorId) => {
        const predecessor = taskById.get(predecessorId);
        if (!predecessor) return;
        const type = task.dependencyLinks?.find((link) => link.predecessorTaskId === predecessorId)?.type ?? "FS";
        relations.get(task.id)?.predecessors.push({ task: predecessor, type });
        relations.get(predecessorId)?.successors.push({ task, type });
      });
    });
    return relations;
  }, [allTasks, taskById]);
  const requirementTitles = useMemo(() => new Map(getRequirementsForProject(projectId ?? phases[0]?.projectId).map((item) => [item.id, item.title])), [phases, projectId]);
  const requirementTitleFor = (requirementId, tasks) => {
    if (!requirementId || requirementId === "unlinked") return "Tasks not linked to a requirement yet";
    return requirementTitles.get(requirementId)
      ?? tasks.find((task) => task.requirementTitle || task.requirement)?.requirementTitle
      ?? tasks.find((task) => task.requirement)?.requirement
      ?? "Requirement details unavailable";
  };

  // Keep a little room after the final planned date so the last task bar
  // doesn't end flush against the clipped right edge of the chart.
  const chartRangeEnd = addDays(rangeEnd, 1);
  const totalDays  = daysBetween(rangeStart, chartRangeEnd);
  const usesPx     = Boolean(pxPerDay);
  const coordWidth = usesPx ? Math.max(totalDays, 1) * pxPerDay : 100;

  const rangeStartMs = rangeStart.getTime();
  const chartRangeEndMs = chartRangeEnd.getTime();
  const timelineDurationMs = Math.max(1, chartRangeEndMs - rangeStartMs);
  const scale = (date) => {
    const time = new Date(date).getTime();
    const clampedTime = Math.min(Math.max(time, rangeStartMs), chartRangeEndMs);
    const fraction = (clampedTime - rangeStartMs) / timelineDurationMs;
    return fraction * (usesPx ? coordWidth : 100);
  };

  const ticks = useMemo(
    () => buildTicks(rangeStart, rangeEnd, scale, usesPx, pxPerDay),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rangeStart, rangeEnd, usesPx, pxPerDay]
  );

  const today = startOfDay(TODAY);
  const todayInRange = today >= startOfDay(rangeStart) && today <= startOfDay(rangeEnd);
  const todayPos     = todayInRange ? scale(today) : null;

  const visiblePhases = phases
    .map((phase) => ({
      ...phase,
      tasks: phase.tasks.filter((t) => new Date(t.end) >= rangeStart && new Date(t.start) <= rangeEnd),
    }))
    .filter((phase) => phase.tasks.length > 0);

  const toggleCollapsed = (phaseId) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(phaseId)) next.delete(phaseId); else next.add(phaseId);
      return next;
    });
  };

  const handleReschedule = async (task, deltaDays) => {
    const prevStart = task.start, prevEnd = task.end;
    rescheduleTaskByDays(task, deltaDays);
    forceRender();
    try {
      await updateScheduleTask(projectId, task.id, { start: task.start, end: task.end });
      pushHistory(`Rescheduled "${task.name}" by ${deltaDays > 0 ? "+" : ""}${deltaDays}d`, async () => {
        await updateScheduleTask(projectId, task.id, { start: prevStart, end: prevEnd });
        task.start = prevStart; task.end = prevEnd;
      });
      refreshSchedule();
    } catch (error) {
      task.start = prevStart; task.end = prevEnd;
      forceRender();
      console.error("Could not save task dates:", error);
    }
  };

  const handleChangeStatus = async (task, status) => {
    const previous = { status: task.status, progress: task.progress };
    setTaskStatus(task, status);
    forceRender();
    try {
      await updateScheduleTask(projectId, task.id, { status, progress: task.progress });
      pushHistory(`Changed status: "${task.name}"`, async () => {
        await updateScheduleTask(projectId, task.id, previous);
        task.status = previous.status;
        task.progress = previous.progress;
      });
      refreshSchedule();
    } catch (error) {
      task.status = previous.status;
      task.progress = previous.progress;
      forceRender();
      console.error("Could not save task status:", error);
    }
  };
  if (visiblePhases.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border py-12 text-center text-sm text-muted-foreground">
        No tasks fall within this window.
      </div>
    );
  }

  const flatRows = [];
  let taskNum = 1;
  const dateOrderedPhases = [...visiblePhases].sort((a, b) => new Date(a.start) - new Date(b.start));
  const dateOrderedMilestones = milestones
    .filter((item) => new Date(item.date) >= rangeStart && new Date(item.date) <= rangeEnd)
    .sort((a, b) => new Date(a.date) - new Date(b.date) || String(a.name).localeCompare(String(b.name)));
  const requirementMilestones = new Map(dateOrderedMilestones.filter((item) => item.kind === "requirement").map((item) => [item.requirementId, item]));
  const lastPhaseByRequirement = new Map();
  dateOrderedPhases.forEach((phase) => phase.tasks.forEach((task) => { if (task.requirementId) lastPhaseByRequirement.set(task.requirementId, phase.id); }));
  const manualMilestonesByPhase = new Map();
  dateOrderedMilestones.filter((item) => item.kind === "manual").forEach((milestone) => {
    const nearestPhase = dateOrderedPhases.reduce((closest, phase) => {
      const distance = Math.min(...phase.tasks.map((task) => Math.abs(new Date(task.end) - new Date(milestone.date))));
      return !closest || distance < closest.distance ? { id: phase.id, distance } : closest;
    }, null);
    if (nearestPhase) {
      if (!manualMilestonesByPhase.has(nearestPhase.id)) manualMilestonesByPhase.set(nearestPhase.id, []);
      manualMilestonesByPhase.get(nearestPhase.id).push(milestone);
    }
  });
  const appendMilestonesForPhase = (phaseId) => {
    const phaseMilestones = [];
    for (const [requirementId, lastPhaseId] of lastPhaseByRequirement) {
      const milestone = requirementMilestones.get(requirementId);
      if (lastPhaseId === phaseId && milestone) phaseMilestones.push(milestone);
    }
    phaseMilestones.push(...(manualMilestonesByPhase.get(phaseId) ?? []));
    phaseMilestones.sort((a, b) => new Date(a.date) - new Date(b.date));
    phaseMilestones.forEach((milestone) => flatRows.push({ type: "milestone", milestone }));
  };
  if (groupByPhaseRequirement) {
    dateOrderedPhases.forEach((phase) => {
      flatRows.push({ type: "phase", phase });
      const groups = new Map();
      phase.tasks.forEach((task) => { const id = task.requirementId || "unlinked"; if (!groups.has(id)) groups.set(id, []); groups.get(id).push(task); });
      const blocks = [...groups.entries()].map(([requirementId, tasks]) => {
        const milestone = requirementId !== "unlinked" && lastPhaseByRequirement.get(requirementId) === phase.id ? requirementMilestones.get(requirementId) : null;
        return { type: "requirement", requirementId, tasks, milestone, date: milestone?.date ?? new Date(Math.max(...tasks.map((task) => new Date(task.end).getTime()))) };
      });
      blocks.push(...(manualMilestonesByPhase.get(phase.id) ?? []).map((milestone) => ({ type: "milestone", milestone, date: milestone.date })));
      if (collapsed.has(phase.id)) {
        blocks.splice(0, blocks.length, ...[
          ...[...lastPhaseByRequirement].filter(([, phaseId]) => phaseId === phase.id).map(([requirementId]) => requirementMilestones.get(requirementId)).filter(Boolean).map((milestone) => ({ type: "milestone", milestone, date: milestone.date })),
          ...(manualMilestonesByPhase.get(phase.id) ?? []).map((milestone) => ({ type: "milestone", milestone, date: milestone.date })),
        ]);
      }
      blocks.sort((a, b) => new Date(a.date) - new Date(b.date));
      blocks.forEach((block) => {
        if (block.type === "milestone") {
          flatRows.push({ type: "milestone", milestone: block.milestone });
        } else {
          const { requirementId, tasks, milestone } = block;
          const id = `requirement:${phase.id}:${requirementId}`;
          flatRows.push({ type: "requirement", id, requirementId: requirementId === "unlinked" ? "No requirement" : requirementId, title: requirementTitleFor(requirementId, tasks), ...getTaskDateRange(tasks), tasks });
          if (!collapsed.has(id)) tasks.forEach((task) => flatRows.push({ type: "task", task, phase, num: taskNum++ }));
          if (milestone) flatRows.push({ type: "milestone", milestone });
        }
      });
    });
  } else if (groupByRequirement) {
    const groups = new Map();
    dateOrderedPhases.flatMap((phase) => phase.tasks).forEach((task) => {
      const id = task.requirementId || "unlinked";
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(task);
    });
    const blocks = [...groups.entries()].map(([requirementId, tasks]) => {
      const milestone = requirementId !== "unlinked" ? requirementMilestones.get(requirementId) : null;
      return { type: "requirement", requirementId, tasks, milestone, date: milestone?.date ?? new Date(Math.max(...tasks.map((task) => new Date(task.end).getTime()))) };
    });
    blocks.push(...dateOrderedMilestones.filter((item) => item.kind === "manual").map((milestone) => ({ type: "milestone", milestone, date: milestone.date })));
    blocks.sort((a, b) => new Date(a.date) - new Date(b.date));
    blocks.forEach((block) => {
      if (block.type === "milestone") flatRows.push({ type: "milestone", milestone: block.milestone });
      else {
        const { requirementId, tasks, milestone } = block;
        const id = `requirement:${requirementId}`;
        flatRows.push({ type: "requirement", id, requirementId: requirementId === "unlinked" ? "No requirement" : requirementId, title: requirementTitleFor(requirementId, tasks), ...getTaskDateRange(tasks), tasks });
        if (!collapsed.has(id)) tasks.forEach((task) => flatRows.push({ type: "task", task, num: taskNum++ }));
        if (milestone) flatRows.push({ type: "milestone", milestone });
      }
    });
  } else dateOrderedPhases.forEach((phase) => {
    flatRows.push({ type: "phase", phase });
    if (!collapsed.has(phase.id)) phase.tasks.forEach((task) => flatRows.push({ type: "task", task, phase, num: taskNum++ }));
    appendMilestonesForPhase(phase.id);
  });
  const projectMilestone = dateOrderedMilestones.find((item) => item.kind === "project");
  if (projectMilestone) flatRows.push({ type: "milestone", milestone: projectMilestone });

  // Derive connector positions from the same rows that are rendered. This
  // keeps dependency endpoints aligned when phase/requirement groups collapse
  // or reorder the visible tasks.
  const rowMeta = new Map();
  let timelineHeight = HEADER_H;
  flatRows.forEach((row) => {
    if (row.type === "task") {
      rowMeta.set(row.task.id, {
        y: timelineHeight + ROW_H / 2,
        x1: scale(row.task.start),
        x2: scale(row.task.end),
      });
      timelineHeight += ROW_H;
    } else {
      timelineHeight += row.type === "milestone" ? MILESTONE_H : PHASE_H;
    }
  });

  const dependencyLines = [];
  rowMeta.forEach((toPos, taskId) => {
    const task = taskById.get(taskId);
    (task?.dependencies ?? []).map(dependencyTaskId).filter(Boolean).forEach((depId) => {
      const fromPos = rowMeta.get(depId);
      if (!fromPos) return;
      const type = task.dependencyLinks?.find((link) => link.predecessorTaskId === depId)?.type ?? "FS";
      const [x1, x2] = type === "SS"
        ? [fromPos.x1, toPos.x1]
        : type === "FF"
          ? [fromPos.x2, toPos.x2]
          : type === "SF"
            ? [fromPos.x1, toPos.x2]
            : [fromPos.x2, toPos.x1];
      dependencyLines.push({ key: `${depId}->${taskId}`, x1, y1: fromPos.y, x2, y2: toPos.y });
    });
  });

  // The left pane can show a horizontal scrollbar. Reserve its height so
  // the final visible task row isn't cropped at the bottom of the chart.
  let ganttViewportHeight = HEADER_H + PANE_SCROLLBAR_BUFFER_H;
  let visibleTaskRows = 0;
  for (const row of flatRows) {
    if (visibleTaskRows >= 25) break;
    ganttViewportHeight += row.type === "task" ? ROW_H : row.type === "milestone" ? MILESTONE_H : PHASE_H;
    if (row.type === "task") visibleTaskRows += 1;
  }
  const bodyProps = {
    ganttViewportHeight,
    flatRows, collapsed, toggleCollapsed, groupByRequirement, groupByPhaseRequirement,
    rangeStart, rangeEnd: chartRangeEnd, ticks, todayPos, usesPx, coordWidth, timelineHeight, scale,
    dependencyLines, dependencyRelations, onSelectTask, onSelectResource, capacity, isPM: canEditSchedule,
    teamById,
    handleReschedule, handleChangeStatus, totalDays, pxPerDay,
    workCalendar, milestones, onMilestoneClick: showMilestoneHistory, onUpdateMilestone: updateManualMilestoneDate, onDeleteMilestone: removeManualMilestone,
  };

  return (
    <>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <GanttChartSquare className="h-3.5 w-3.5" />
          Gantt Chart
        </span>
        <div className="hidden flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[10px] text-muted-foreground md:flex" aria-label="Gantt legend">
          {groupByPhaseRequirement && <><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-indigo-600" />Sprint</span><span className="flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-sky-600" />Requirement</span></>}
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#7b8798]" />Not started</span>
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#426fba]" />In progress</span>
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#b7791f]" />Review</span>
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#2e8067]" />Done</span>
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#c74848]" />Late</span>
          <span className="flex items-center gap-1"><i className="w-4 border-t-2 border-violet-600 dark:border-violet-400" />Predecessor to successor</span>
        </div>
        {canEditSchedule && <button type="button" onClick={() => { setMilestoneError(""); setMilestoneFormOpen((open) => !open); }} className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-sm outline-none transition-colors hover:border-primary/40 hover:text-primary focus-visible:ring-2 focus-visible:ring-primary" aria-expanded={milestoneFormOpen}>
          <Diamond className="h-3.5 w-3.5 fill-none text-current" aria-hidden="true" /> Add milestone
        </button>}
        <button
          type="button"
          onClick={() => setFullscreen(true)}
          className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground shadow-sm outline-none transition-colors hover:border-primary/40 hover:text-primary focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          Full Screen
        </button>
      </div>

      {milestoneFormOpen && <form onSubmit={addManualMilestone} className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 shadow-sm">
          <span className="mr-1 text-xs font-semibold text-foreground">New milestone</span>
          <input aria-label="Milestone name" value={milestoneName} onChange={(event) => setMilestoneName(event.target.value)} placeholder="Milestone name" required maxLength={160} className="h-8 w-36 rounded-md border border-input bg-background px-2 text-xs" />
          <input aria-label="Milestone date" type="date" value={milestoneDate} onChange={(event) => setMilestoneDate(event.target.value)} required className="h-8 rounded-md border border-input bg-background px-2 text-xs" />
          <button type="submit" className="h-8 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground">Add</button>
          <button type="button" onClick={() => setMilestoneFormOpen(false)} aria-label="Close milestone form" className="ml-auto rounded p-1 text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>
          {milestoneError && <span role="alert" className="w-full text-xs text-destructive">{milestoneError}</span>}
        </form>}

      <GanttBody {...bodyProps} />

      {fullscreen && (
        <FullscreenGantt onClose={() => setFullscreen(false)}>
          <GanttBody {...bodyProps} fullscreen />
        </FullscreenGantt>
      )}
      <MilestoneHistoryDialog
        milestone={selectedMilestone}
        open={Boolean(selectedMilestone)}
        onOpenChange={(open) => { if (!open) setSelectedMilestone(null); }}
        canEdit={canEditSchedule && selectedMilestone?.kind === "manual"}
        canEditStatus={canEditSchedule && selectedMilestone?.kind === "manual"}
        onSaveDate={updateManualMilestoneDate}
        onUpdateStatus={updateMilestoneStatus}
        onRemove={removeManualMilestone}
      />
    </>
  );
}



