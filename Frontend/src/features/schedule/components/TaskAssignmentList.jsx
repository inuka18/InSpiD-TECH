import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle, CalendarDays, CheckCircle2, ChevronLeft, ChevronRight,
  Clock3, Pencil, Plus, Search, Trash2, Wand2, X,
} from "lucide-react";
import { Avatar, AvatarFallback } from "../../../components/ui/avatar";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { ROLES, useRole } from "../../../context/RoleContext";
import { fetchProjectTeam } from "../../../services/teamService";
import { useScheduleHistory } from "../context/ScheduleHistoryContext";
import { addWorkingMinutes, normalizeWorkingStart, useWorkCalendar } from "../context/WorkCalendarContext";
import { getTaskEffortMinutes, getTaskRemainingEffortMinutes } from "../lib/requirementPlanner";
import { cn } from "../../../lib/utils";
import { formatShortDate, isLate, statusLabel, taskAssigneeIds } from "../lib/scheduleUtils";
import {
  createScheduleTask,
  updateScheduleTask,
  deleteScheduleTask,
  fetchScheduleTasks,
  fetchScheduleLeaves,
} from "../../../services/schedulePhasesService";
import { ResourceAvatar } from "./ResourceAvatar";
import { useRequirements } from "../../../hooks/useRequirements";
import { useResourceCapacity } from "../../../hooks/useResourceCapacity";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "../../../components/ui/dialog";
import { Label } from "../../../components/ui/label";

const ROLE_ALIASES = { "Mobile Developer": "Frontend Developer", "Product Manager": "Project Manager" };
const DEVELOPER_ROLES = new Set(["Software Developer", "Frontend Developer", "Backend Developer", "Full Stack Developer"]);
const normalizedRole = (role) => {
  const aliased = ROLE_ALIASES[role] ?? role;
  return DEVELOPER_ROLES.has(aliased) ? "Software Developer" : aliased;
};
const roleMatches = (personRole, selectedRole) => {
  const wanted = ROLE_ALIASES[selectedRole] ?? selectedRole;
  const actual = ROLE_ALIASES[personRole] ?? personRole;
  return wanted === "Software Developer" ? DEVELOPER_ROLES.has(actual) : actual === wanted;
};
const STATUS_DOT = {
  "not-started": "bg-slate-400",
  "in-progress": "bg-blue-500",
  review: "bg-amber-500",
  done: "bg-emerald-500",
};
const TASK_STATUSES = [
  { value: "not-started", label: "Not started" },
  { value: "in-progress", label: "In progress" },
  { value: "review", label: "In review" },
  { value: "done", label: "Done" },
];
const durationLabel = (minutes) => `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
const durationHours = (task, settings) => Math.floor(getTaskEffortMinutes(task, settings) / 60);
const durationMinutesPart = (task, settings) => getTaskEffortMinutes(task, settings) % 60;

function workingMinutesInTimeline(start, end, settings) {
  const cursor = new Date(start);
  const finish = new Date(end);
  cursor.setHours(0, 0, 0, 0);
  finish.setHours(0, 0, 0, 0);
  let minutes = 0;
  while (cursor <= finish) {
    if (settings.workdays.includes(cursor.getDay())) minutes += settings.hoursPerDay * 60;
    cursor.setDate(cursor.getDate() + 1);
  }
  return Math.max(settings.hoursPerDay * 60, minutes);
}

function dateInputValue(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : "";
}

function parseTaskIds(value) {
  return [...new Set(String(value ?? "").split(/[\s,;]+/).map((id) => id.trim()).filter(Boolean))];
}

function safeTaskIdPart(value) {
  return String(value || "task").replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 36) || "task";
}

function nextScheduleTaskId(projectTasks, requirementId) {
  const prefix = `ITE-${safeTaskIdPart(requirementId || "UNLINKED")}-MANUAL-T`;
  const existingIds = new Set(projectTasks.map((item) => String(item.id)));
  const pattern = new RegExp(`^${prefix}(\\d+)$`);
  const next = Math.max(0, ...projectTasks.map((item) => Number(String(item.id).match(pattern)?.[1]) || 0)) + 1;
  let sequence = next;
  let candidate = `${prefix}${String(sequence).padStart(3, "0")}`;
  while (existingIds.has(candidate)) {
    sequence += 1;
    candidate = `${prefix}${String(sequence).padStart(3, "0")}`;
  }
  return candidate;
}

function TaskEditorDialog({ task, pendingTask, open, onOpenChange, team, capacityRecords, scheduleLeaves, tasks, projectTasks, requirements, workCalendar, defaultStart, onSave }) {
  const [submitError, setSubmitError] = useState("");
  const [step, setStep] = useState("links");
  const [form, setForm] = useState(() => task ? {
    name: task.name,
    assigneeIds: taskAssigneeIds(task).map(String),
    status: task.status,
    resourceRole: task.role ?? requirements.find((item) => item.id === task.requirementId)?.resourceRole ?? "",
    start: pendingTask ? "" : dateInputValue(task.start),
    durationDays: Math.max(1, Math.ceil(getTaskEffortMinutes(task, workCalendar) / (workCalendar.hoursPerDay * 60))),
    requiredAssigneeCount: String(task.requiredAssigneeCount ?? 1),
    requirementId: task.requirementId ?? "",
    dependencies: task.dependencies ?? [],
    dependencyText: "",
    dependencyChoice: "",
    successors: [],
    successorText: "",
    successorChoice: "",
  } : null);

  if (!task || !form) return null;
  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const otherTasks = projectTasks.filter((item) => item.id !== task.id);
  const requirementSchedule = projectTasks.filter((item) => item.requirementId === form.requirementId && item.start && item.end);
  const requirementScheduleStart = requirementSchedule.length ? new Date(Math.min(...requirementSchedule.map((item) => new Date(item.start).getTime()))) : null;
  const requirementScheduleEnd = requirementSchedule.length ? new Date(Math.max(...requirementSchedule.map((item) => new Date(item.end).getTime()))) : null;
  const roleOptions = [...new Set([...team.map((person) => person.jobTitle), ...requirements.map((item) => item.resourceRole)].filter((role) => role && role !== "Unassigned"))].sort();
  const eligibleTeam = team.filter((person) => !form.resourceRole || roleMatches(person.jobTitle, form.resourceRole));
  const sortedEligibleTeam = [...eligibleTeam].sort((left, right) => {
    const leftLoad = Number(capacityRecords.find((item) => String(item.memberId) === String(left.id))?.projectedWorkloadPercent ?? 0);
    const rightLoad = Number(capacityRecords.find((item) => String(item.memberId) === String(right.id))?.projectedWorkloadPercent ?? 0);
    return leftLoad - rightLoad || left.name.localeCompare(right.name);
  });
  const provisionalStart = normalizeWorkingStart(form.start ? new Date(`${form.start}T09:00:00`) : (defaultStart ? new Date(defaultStart) : new Date()), workCalendar);
  const provisionalEnd = addWorkingMinutes(provisionalStart, Math.max(1, Number(form.durationDays) || 1) * workCalendar.hoursPerDay * 60, workCalendar);
  const addLink = (field, id) => {
    const value = id.trim();
    if (!value) return;
    setForm((current) => ({ ...current, [field]: [...new Set([...current[field], value])] }));
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] w-[min(42rem,calc(100vw-2rem))] max-w-none overflow-x-hidden overflow-y-auto p-0">
        <DialogHeader className="sticky top-0 z-10 border-b border-border bg-background px-5 py-4 pr-12">
          <DialogTitle>{pendingTask ? "Create schedule task" : "Edit task"}</DialogTitle>
          <DialogDescription>{pendingTask ? "Add the task details, timing, and links to your project plan." : "Update the task details and its schedule links."}</DialogDescription>
        </DialogHeader>
        <form className="min-w-0 space-y-4 px-5 pb-5" onSubmit={async (event) => { event.preventDefault(); setSubmitError(""); try { await onSave(form); } catch (error) { setSubmitError(error.message || "Could not save the task."); } }}>
          <div className="min-w-0 space-y-4">
          {(!pendingTask || step === "links") && <>
          <section className="min-w-0 space-y-3 rounded-lg border border-border p-3">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Task details</h4>
            <div className="space-y-1.5">
              <Label htmlFor="schedule-task-name">Task name</Label>
              <Input id="schedule-task-name" value={form.name} onChange={set("name")} required autoFocus className="w-full min-w-0" placeholder="What needs to be done?" />
            </div>
          </section>
          <section className="min-w-0 space-y-3 rounded-lg border border-border p-3">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Requirement</h4>
            <p className="text-xs text-muted-foreground">Link this task to a project requirement, or enter its ID below.</p>
            <select aria-label="Choose existing requirement" value={requirements.some((item) => item.id === form.requirementId) ? form.requirementId : ""} onChange={(event) => { const requirement = requirements.find((item) => item.id === event.target.value); setForm((current) => ({ ...current, requirementId: event.target.value, resourceRole: requirement?.resourceRole && requirement.resourceRole !== "Unassigned" ? requirement.resourceRole : current.resourceRole, assigneeIds: [] })); }} className="h-9 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm">
              <option value="">No requirement selected</option>
              {requirements.map((requirement) => <option key={requirement.id} value={requirement.id}>{requirement.id} · {requirement.title}</option>)}
            </select>
            <Input aria-label="Requirement ID" value={form.requirementId} onChange={set("requirementId")} placeholder="Requirement ID (optional)" className="w-full min-w-0" />
            {form.requirementId && <button type="button" aria-label="Remove selected requirement" onClick={() => setForm((current) => ({ ...current, requirementId: "" }))} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs text-primary hover:bg-primary/15">{requirements.find((item) => item.id === form.requirementId)?.title ?? form.requirementId}<X className="h-3 w-3" /></button>}
            {pendingTask && form.requirementId && <p className="text-[11px] text-muted-foreground">
              {requirementSchedule.length
                ? `Current linked task dates: ${formatShortDate(requirementScheduleStart)} to ${formatShortDate(requirementScheduleEnd)}. A new task with no start date will follow the latest linked task.`
                : "No scheduled tasks are linked to this requirement yet; the task will use the current view date unless you choose a predecessor or successor."}
            </p>}
          </section>
          <section className="min-w-0 space-y-3 rounded-lg border border-border p-3">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Predecessors</h4>
            <p className="text-xs text-muted-foreground">Choose tasks that must finish before this task can start.</p>
            <div className="flex min-w-0 gap-2"><select aria-label="Choose predecessor task" value={form.dependencyChoice} onChange={(event) => { const id = event.target.value; if (id) addLink("dependencies", id); setForm((current) => ({ ...current, dependencyChoice: "" })); }} className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm"><option value="">Choose predecessor task…</option>{otherTasks.filter((item) => !form.dependencies.includes(item.id)).map((item) => <option key={item.id} value={item.id}>{item.id} · {item.name}</option>)}</select></div>
            <div className="flex min-w-0 gap-2"><Input aria-label="Type predecessor task ID" value={form.dependencyText} onChange={set("dependencyText")} placeholder="Or enter a task ID" className="min-w-0 flex-1" /><Button type="button" variant="outline" onClick={() => { addLink("dependencies", form.dependencyText); setForm((current) => ({ ...current, dependencyText: "" })); }} disabled={!form.dependencyText.trim()}>Add ID</Button></div>
            {form.dependencies.length > 0 && <div className="flex flex-wrap gap-1.5">{form.dependencies.map((id) => <button key={id} type="button" aria-label={`Remove predecessor ${id}`} onClick={() => setForm((current) => ({ ...current, dependencies: current.dependencies.filter((value) => value !== id) }))} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs text-primary">{projectTasks.find((item) => item.id === id)?.name ?? id}<X className="h-3 w-3" /></button>)}</div>}
          </section>
          {pendingTask && <div className="space-y-1.5">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Successors</h4>
            <div className="flex gap-2"><select aria-label="Choose successor task" value={form.successorChoice} onChange={(event) => { const id = event.target.value; if (id) addLink("successors", id); setForm((current) => ({ ...current, successorChoice: "" })); }} className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-3 text-sm"><option value="">Choose successor task…</option>{otherTasks.filter((item) => !form.successors.includes(item.id)).map((item) => <option key={item.id} value={item.id}>{item.id} · {item.name}</option>)}</select></div>
            <div className="flex gap-2"><Input aria-label="Type successor task ID" value={form.successorText} onChange={set("successorText")} placeholder="Or type a task ID" /><Button type="button" variant="outline" onClick={() => { addLink("successors", form.successorText); setForm((current) => ({ ...current, successorText: "" })); }} disabled={!form.successorText.trim()}>Add ID</Button></div>
            {form.successors.length > 0 && <div className="flex flex-wrap gap-1.5">{form.successors.map((id) => <button key={id} type="button" aria-label={`Remove successor ${id}`} onClick={() => setForm((current) => ({ ...current, successors: current.successors.filter((value) => value !== id) }))} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-xs text-primary">{projectTasks.find((item) => item.id === id)?.name ?? id}<X className="h-3 w-3" /></button>)}</div>}
          </div>}
          {pendingTask && <Button type="button" className="w-full" onClick={() => setStep("staffing")}>Continue to staffing</Button>}
          </>}
          {(!pendingTask || step === "staffing") && <>
          <section className="min-w-0 space-y-3 rounded-lg border border-border p-3">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Schedule and staffing</h4>
            <div className="space-y-1.5">
              <Label htmlFor="schedule-task-role">Resource role</Label>
              <select id="schedule-task-role" value={form.resourceRole} onChange={(event) => setForm((current) => ({ ...current, resourceRole: event.target.value, assigneeIds: [] }))} className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="">Choose role first</option>
                {roleOptions.map((role) => <option key={role} value={role}>{role}</option>)}
              </select>
              {form.requirementId && requirements.find((item) => item.id === form.requirementId)?.resourceRole && <p className="text-[11px] text-muted-foreground">Suggested from requirement: {requirements.find((item) => item.id === form.requirementId).resourceRole}</p>}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Assigned team members ({form.assigneeIds.length}/{form.requiredAssigneeCount} required)</Label>
                <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-input p-2">
                  {sortedEligibleTeam.map((person) => {
                    const capacity = capacityRecords.find((item) => String(item.memberId) === String(person.id));
                    const overlapping = projectTasks.filter((item) => taskAssigneeIds(item).map(String).includes(String(person.id)) && item.status !== "done" && new Date(item.start) < provisionalEnd && new Date(item.end) > provisionalStart);
                    const leaveDuringWindow = scheduleLeaves.filter((leave) => {
                      const leaveDay = new Date(leave.leaveDate);
                      leaveDay.setHours(0, 0, 0, 0);
                      const firstDay = new Date(provisionalStart);
                      firstDay.setHours(0, 0, 0, 0);
                      const lastDay = new Date(provisionalEnd);
                      lastDay.setHours(0, 0, 0, 0);
                      return String(leave.member?.id ?? leave.memberId) === String(person.id) && leaveDay >= firstDay && leaveDay <= lastDay;
                    });
                    const selected = form.assigneeIds.includes(String(person.id));
                    const disabled = !selected && form.assigneeIds.length >= Math.max(1, Number(form.requiredAssigneeCount) || 1);
                    const dateStatus = overlapping.length ? `Busy on ${overlapping.length} task${overlapping.length === 1 ? "" : "s"}` : leaveDuringWindow.length ? `Leave on ${formatShortDate(leaveDuringWindow[0].leaveDate)}` : "No overlapping task or leave";
                    return <label key={person.id} className={`flex items-start gap-2 rounded px-1 py-1.5 text-sm ${disabled ? "opacity-50" : ""}`}>
                      <input type="checkbox" checked={selected} disabled={disabled} onChange={(event) => setForm((current) => ({ ...current, assigneeIds: event.target.checked ? [...new Set([...current.assigneeIds, String(person.id)])].slice(0, Math.max(1, Number(current.requiredAssigneeCount) || 1)) : current.assigneeIds.filter((id) => id !== String(person.id)) }))} />
                      <span className="min-w-0 flex-1"><span className="block">{person.name} · {person.jobTitle}</span><span className="block text-[10px] text-muted-foreground">{dateStatus} · workload {capacity?.projectedWorkloadPercent ?? capacity?.workloadPercent ?? 0}%{capacity?.remainingCapacityHours != null ? ` · ${capacity.remainingCapacityHours}h capacity left` : ""}</span></span>
                    </label>;
                  })}
                  {!form.resourceRole && <p className="text-xs text-muted-foreground">Choose a role to filter matching members.</p>}
                  {form.resourceRole && !sortedEligibleTeam.length && <p className="text-xs text-muted-foreground">No members match this role.</p>}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="schedule-task-people">Minimum people required</Label>
                <Input id="schedule-task-people" type="number" min="1" max={Math.max(1, eligibleTeam.length)} value={form.requiredAssigneeCount} onChange={(event) => setForm((current) => { const count = Math.max(1, Number(event.target.value) || 1); return { ...current, requiredAssigneeCount: event.target.value, assigneeIds: current.assigneeIds.slice(0, count) }; })} required />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="schedule-task-duration">Duration (working days)</Label>
                <Input id="schedule-task-duration" type="number" min="1" value={form.durationDays} onChange={set("durationDays")} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="schedule-task-start">Start date (optional)</Label>
                <Input id="schedule-task-start" type="date" value={form.start} onChange={set("start")} />
                <p className="text-[11px] text-muted-foreground">Leave blank to schedule from linked tasks and the requirement’s existing schedule.</p>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="schedule-task-status">Status</Label>
              <select id="schedule-task-status" value={form.status} onChange={set("status")} className="h-9 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm">
                {TASK_STATUSES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </div>
          </section>
          </>}
          </div>
          {submitError && <p role="alert" className="text-sm text-destructive">{submitError}</p>}
          <div className="sticky bottom-0 flex justify-end gap-2 border-t border-border bg-background py-3">
            {pendingTask && step === "staffing" && <Button type="button" variant="outline" onClick={() => setStep("links")}>Back to links</Button>}
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            {(step === "staffing" || !pendingTask) && <Button type="submit">{pendingTask ? "Create task" : "Save changes"}</Button>}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TaskAssignmentList({ tasks = [], onSelectTask, isPM, projectId: providedProjectId, paginationKey = "default", defaultStart }) {
  const { pushHistory, saveVersion, refreshSchedule, refreshToken, activeVersion } = useScheduleHistory();
  const { settings: workCalendar } = useWorkCalendar();
  const { role } = useRole();
  const canEdit = !activeVersion && (isPM ?? role === ROLES.PM);
  const tableStateKey = `c3-task-table:${providedProjectId || tasks[0]?.projectId || "project"}:${paginationKey}`;
  const readTableState = () => {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(tableStateKey) || "{}");
      return saved && typeof saved === "object" ? saved : {};
    } catch { return {}; }
  };
  const [query, setQuery] = useState(() => readTableState().query ?? "");
  const [status, setStatus] = useState(() => readTableState().status ?? "all");
  const [owner, setOwner] = useState(() => readTableState().owner ?? "all");
  const [page, setPage] = useState(() => Math.max(0, Number(readTableState().page) || 0));
  const [revision, setRevision] = useState(0);
  const [durationDrafts, setDurationDrafts] = useState({});
  const [editingTask, setEditingTask] = useState(null);
  const [pendingNewTask, setPendingNewTask] = useState(null);
  const [pendingDeleteTask, setPendingDeleteTask] = useState(null);
  const pageSize = 8;
  const projectId = providedProjectId || tasks[0]?.projectId || null;
  const { data: requirements = [] } = useRequirements(projectId);
  const { data: capacityRecords = [] } = useResourceCapacity(projectId);
  const [team, setTeam] = useState([]);
  const [teamLoading, setTeamLoading] = useState(false);
  const [teamError, setTeamError] = useState(null);
  const [projectTasks, setProjectTasks] = useState(tasks);
  const [scheduleLeaves, setScheduleLeaves] = useState([]);

  useEffect(() => {
    let cancelled = false;
    if (!projectId) { setScheduleLeaves([]); return undefined; }
    fetchScheduleLeaves(projectId).then((rows) => { if (!cancelled) setScheduleLeaves(rows ?? []); }).catch(() => { if (!cancelled) setScheduleLeaves([]); });
    return () => { cancelled = true; };
  }, [projectId, refreshToken]);

  useEffect(() => {
    let cancelled = false;
    if (!projectId) {
      setProjectTasks(tasks);
      return undefined;
    }
    fetchScheduleTasks(projectId)
      .then((rows) => { if (!cancelled) setProjectTasks(rows?.length ? rows : tasks); })
      .catch(() => { if (!cancelled) setProjectTasks(tasks); });
    return () => { cancelled = true; };
  }, [projectId, refreshToken, tasks]);

  useEffect(() => {
    let cancelled = false;

    async function loadTeam() {
      if (!projectId) {
        setTeam([]);
        return;
      }

      setTeamLoading(true);
      setTeamError(null);

      try {
        const members = await fetchProjectTeam(projectId);
        if (!cancelled) setTeam(members);
      } catch (error) {
        if (!cancelled) {
          setTeam([]);
          setTeamError(error.message || "Could not load project team.");
        }
      } finally {
        if (!cancelled) setTeamLoading(false);
      }
    }

    loadTeam();

    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const teamById = useMemo(
    () => new Map(team.map((person) => [person.id, person])),
    [team]
  );

  const owners = useMemo(() => {
    const people = new Map();

    tasks
      .flatMap(taskAssigneeIds)
      .map((id) => teamById.get(String(id)))
      .filter(Boolean)
      .forEach((person) => people.set(person.id, person));

    return [...people.values()].sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [tasks, teamById, revision]);

  const filteredTasks = tasks.filter((task) => {
    const people = taskAssigneeIds(task)
      .map((id) => teamById.get(String(id)))
      .filter(Boolean);

    const requirement = task.requirementTitle ?? task.requirementId ?? "";
    const term = query.trim().toLowerCase();

    const textMatch =
      !term ||
      [task.id, task.name, requirement, ...people.map((person) => person.name)]
        .some((value) => String(value ?? "").toLowerCase().includes(term));

    return (
      textMatch &&
      (status === "all" || task.status === status) &&
      (owner === "all" || taskAssigneeIds(task).includes(owner))
    );
  });

  const pageCount = Math.max(1, Math.ceil(filteredTasks.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  useEffect(() => {
    try { window.sessionStorage.setItem(tableStateKey, JSON.stringify({ query, status, owner, page })); } catch { /* session storage can be unavailable */ }
  }, [tableStateKey, query, status, owner, page]);
  useEffect(() => {
    if (page >= pageCount) setPage(pageCount - 1);
  }, [page, pageCount]);
  const visibleTasks = filteredTasks.slice(
    currentPage * pageSize,
    (currentPage + 1) * pageSize
  );
  const resetPage = () => setPage(0);


  const relevantPeople = (task) => {
    const assignedRole = taskAssigneeIds(task)
      .map((id) => teamById.get(String(id)))
      .find((person) => person?.jobTitle)?.jobTitle;

    const requiredRole = task.role || assignedRole;
    const matchingRole = normalizedRole(requiredRole);

    return matchingRole
      ? team.filter((person) => normalizedRole(person.jobTitle) === matchingRole)
      : team;
  };
  const updateTask = async (task, update, label) => {
    const effectiveUpdate = update;
    const previous = {
      name: task.name,
      requirementId: task.requirementId ?? null,
      dependencies: task.dependencies ?? [],
      assigneeIds: task.assigneeIds ?? [],
      requiredAssigneeCount: task.requiredAssigneeCount ?? 1,
      durationMinutes: task.durationMinutes,
      start: task.start,
      end: task.end,
      status: task.status,
      progress: task.progress,
      plannedSprintNumber: task.plannedSprintNumber,
    };

    const changes = {
      ...(effectiveUpdate.name !== undefined && { name: effectiveUpdate.name }),
      ...(effectiveUpdate.role !== undefined && { role: effectiveUpdate.role }),
      ...(effectiveUpdate.requirementId !== undefined && { requirementId: effectiveUpdate.requirementId }),
      ...(effectiveUpdate.dependencies !== undefined && { dependencies: effectiveUpdate.dependencies }),
      ...(effectiveUpdate.assigneeIds !== undefined && {
        assigneeIds: effectiveUpdate.assigneeIds,
      }),
      ...(effectiveUpdate.requiredAssigneeCount !== undefined && { requiredAssigneeCount: effectiveUpdate.requiredAssigneeCount }),
      ...(effectiveUpdate.durationMinutes !== undefined && {
        estimateMinutes: effectiveUpdate.durationMinutes,
      }),
      ...(effectiveUpdate.start !== undefined && { start: effectiveUpdate.start }),
      ...(effectiveUpdate.end !== undefined && { end: effectiveUpdate.end }),
      ...(effectiveUpdate.status !== undefined && { status: effectiveUpdate.status }),
      ...(effectiveUpdate.progress !== undefined && { progress: effectiveUpdate.progress }),
      ...(effectiveUpdate.plannedSprintNumber !== undefined && {
        sprintNumber: effectiveUpdate.plannedSprintNumber,
      }),
    };

    await updateScheduleTask(projectId, task.id, changes);

    Object.assign(task, effectiveUpdate);

    pushHistory(label, async () => {
      await updateScheduleTask(projectId, task.id, {
        name: previous.name,
        requirementId: previous.requirementId,
        dependencies: previous.dependencies,
        assigneeIds: previous.assigneeIds,
        requiredAssigneeCount: previous.requiredAssigneeCount,
        estimateMinutes: previous.durationMinutes,
        start: previous.start,
        end: previous.end,
        status: previous.status,
        progress: previous.progress,
        sprintNumber: previous.plannedSprintNumber,
      });

      refreshSchedule();
    });

    setRevision((value) => value + 1);
    refreshSchedule();
  };
  const saveEditedTask = async (form) => {
    try {
      const requiredAssigneeCount = Math.max(1, Number(form.requiredAssigneeCount) || 1);
      const assigneeIds = [...new Set((form.assigneeIds ?? []).map(String))];
      if (assigneeIds.length < requiredAssigneeCount) throw new Error(`Select at least ${requiredAssigneeCount} team member(s).`);

      const durationMinutes =
        Math.max(1, Number(form.durationDays) || 1) *
        workCalendar.hoursPerDay *
        60;

      const dependencyIds = [...new Set([...form.dependencies, ...parseTaskIds(form.dependencyText)])];
      const successorIds = [...new Set([...form.successors, ...parseTaskIds(form.successorText)])];
      const linkedDates = [
        ...dependencyIds.map((id) => projectTasks.find((item) => item.id === id)?.end).filter(Boolean).map((value) => new Date(value)),
      ];
      const unknownLink = [...dependencyIds, ...successorIds].find((id) => !projectTasks.some((item) => item.id === id));
      if (unknownLink) throw new Error(`Linked task ${unknownLink} was not found in this project.`);
      const successorStarts = pendingNewTask ? successorIds.map((id) => projectTasks.find((item) => item.id === id)?.start).filter(Boolean).map((value) => new Date(value)) : [];
      if (pendingNewTask && form.requirementId) {
        const requirementEnds = projectTasks.filter((item) => item.requirementId === form.requirementId && item.end).map((item) => new Date(item.end));
        if (requirementEnds.length) linkedDates.push(new Date(Math.max(...requirementEnds.map((date) => date.getTime()))));
      }
      const enteredStart = form.start ? new Date(`${form.start}T09:00:00`) : null;
      const earliestLinkedStart = linkedDates.length ? new Date(Math.max(...linkedDates.map((date) => date.getTime()))) : null;
      let start;
      if (enteredStart) {
        start = normalizeWorkingStart(enteredStart, workCalendar);
      } else if (earliestLinkedStart) {
        start = normalizeWorkingStart(earliestLinkedStart, workCalendar);
      } else if (successorStarts.length) {
        const candidate = new Date(Math.min(...successorStarts.map((date) => date.getTime())));
        candidate.setHours(Number(workCalendar.startHour ?? 9), 0, 0, 0);
        let remainingDays = Math.max(1, Number(form.durationDays) || 1);
        while (remainingDays > 0) {
          candidate.setDate(candidate.getDate() - 1);
          if (workCalendar.workdays.includes(candidate.getDay())) remainingDays -= 1;
        }
        start = normalizeWorkingStart(candidate, workCalendar);
      } else {
        start = normalizeWorkingStart(defaultStart ? new Date(defaultStart) : new Date(), workCalendar);
      }
      if (successorStarts.length && start.getTime() >= Math.min(...successorStarts.map((date) => date.getTime()))) throw new Error("The task must start before its selected successor.");

      const progress =
        form.status === "done"
          ? 100
          : form.status === "not-started"
            ? 0
            : form.status === "review"
              ? 90
              : Math.max(20, Number(editingTask.progress) || 0);

      const updatedTask = {
        name: form.name.trim(),
        role: form.resourceRole || "",
        requirementId: form.requirementId.trim() || null,
        dependencies: dependencyIds,
        assigneeId: assigneeIds[0] ?? null,
        assigneeIds,
        status: form.status,
        progress,
        start: start.toISOString(),
        durationMinutes,
        requiredAssigneeCount,
        end: addWorkingMinutes(
          start,
          durationMinutes,
          workCalendar
        ).toISOString(),
      };

      if (pendingNewTask === editingTask) {
        const newTaskId = nextScheduleTaskId(projectTasks, form.requirementId);
        const unknownSuccessor = successorIds.find((id) => !projectTasks.some((item) => item.id === id));
        if (unknownSuccessor) throw new Error(`Successor task ${unknownSuccessor} was not found in this project.`);
        await createScheduleTask(projectId, {
          ...editingTask,
          id: newTaskId,
          ...updatedTask,
          durationMinutes,
          baselineStart: start.toISOString(),
          baselineEnd: addWorkingMinutes(
            start,
            durationMinutes,
            workCalendar
          ).toISOString(),
        });
        for (const successorId of successorIds) {
          const successor = projectTasks.find((item) => item.id === successorId);
          const dependencies = [...new Set([...(successor.dependencies ?? []), newTaskId])];
          await updateScheduleTask(projectId, successor.id, { dependencies });
          successor.dependencies = dependencies;
        }
      } else {
        await updateTask(
          editingTask,
          updatedTask,
          `Edited task "${editingTask.name}"`
        );
      }

      setPendingNewTask(null);
      setEditingTask(null);

      setRevision((value) => value + 1);
      refreshSchedule();
    } catch (error) {
      console.error("Could not save task:", error);
      throw error;
    }
  };
  const createTask = () => {
    const start = normalizeWorkingStart(defaultStart ? new Date(defaultStart) : new Date(), workCalendar);
    const durationMinutes = workCalendar.hoursPerDay * 60;
    const end = addWorkingMinutes(start, durationMinutes, workCalendar);

    const task = {
      id: `pending-${Date.now()}`,
      name: "New schedule task",
      assigneeId: null,
      assigneeIds: [],
      start: start.toISOString(),
      end: end.toISOString(),
      baselineStart: start.toISOString(),
      baselineEnd: end.toISOString(),
      durationMinutes,
      requiredAssigneeCount: 1,
      storyPoints: 1,
      progress: 0,
      status: "not-started",
      critical: false,
      milestone: false,
      dependencies: [],
      requirementId: null,
      cause: null,
      projectId,
    };

    setPendingNewTask(task);
    setEditingTask(task);
  };
  const closeEditor = (open) => {
    if (open) return;

    setPendingNewTask(null);
    setEditingTask(null);
  };

  const removeTask = async (task) => {
    if (!canEdit) return;

    try {
      await deleteScheduleTask(projectId, task.id);

      pushHistory(`Removed task "${task.name}"`, async () => {
        await createScheduleTask(projectId, task);
        refreshSchedule();
      });

      setRevision((value) => value + 1);
      refreshSchedule();
    } catch (error) {
      console.error("Could not delete task:", error);
    }
  };
  const confirmRemoveTask = async () => {
    if (!pendingDeleteTask) return;
    await removeTask(pendingDeleteTask);
    setPendingDeleteTask(null);
  };
  const manuallySetStatus = async (task, nextStatus) => {
    if (
      !canEdit ||
      !TASK_STATUSES.some((item) => item.value === nextStatus) ||
      task.status === nextStatus
    ) return;

    const existingProgress = Number(task.progress);

    const progress =
      nextStatus === "done"
        ? 100
        : nextStatus === "not-started"
          ? 0
          : Number.isFinite(existingProgress) &&
              existingProgress > 0 &&
              existingProgress < 100
            ? existingProgress
            : nextStatus === "review" ? 90 : 50;

    try {
      await updateTask(
        task,
        {
          status: nextStatus,
          progress,
        },
        `Changed status for "${task.name}" to ${statusLabel({ status: nextStatus })}`
      );
    } catch (error) {
      console.error("Could not update task status:", error);
    }
  };

  const manuallyAssign = async (task, memberId) => {
    if (task.status === "done" || !memberId) return;

    const currentIds = taskAssigneeIds(task);

    const assigneeIds = currentIds.includes(memberId)
      ? currentIds.filter((id) => id !== memberId)
      : [...currentIds, memberId];

    try {
      await updateTask(
        task,
        {
          assigneeId: assigneeIds[0] ?? null,
          assigneeIds,
        },
        `Manually changed assignees for "${task.name}"`
      );
    } catch (error) {
      console.error("Could not update task assignment:", error);
    }
  };

  const manuallySetDuration = async (task, hours, minutesPart) => {
    if (task.status === "done") return;

    const minutes = Math.max(
      1,
      Math.max(0, Number(hours) || 0) * 60 +
        Math.min(59, Math.max(0, Number(minutesPart) || 0))
    );

    const taskStart = new Date(task.start);

    if (Number.isNaN(taskStart.getTime())) return;

    const start = normalizeWorkingStart(taskStart, workCalendar);

    try {
      await updateTask(
        task,
        {
          start: start.toISOString(),
          durationMinutes: minutes,
          end: addWorkingMinutes(start, minutes, workCalendar).toISOString(),
        },
        `Manually changed duration for "${task.name}"`
      );
    } catch (error) {
      console.error("Could not update task duration:", error);
    }
  };
  const durationDraftFor = (task) => durationDrafts[task.id] ?? {
    hours: String(durationHours(task, workCalendar)),
    minutes: String(durationMinutesPart(task, workCalendar)),
  };
  const updateDurationDraft = (task, field, value) => {
    setDurationDrafts((current) => {
      const existing = current[task.id] ?? {
        hours: String(durationHours(task, workCalendar)),
        minutes: String(durationMinutesPart(task, workCalendar)),
      };
      return { ...current, [task.id]: { ...existing, [field]: value } };
    });
  };
  const commitDurationDraft = (task) => {
    const draft = durationDrafts[task.id];
    if (!draft) return;
    manuallySetDuration(task, draft.hours, draft.minutes);
    setDurationDrafts((current) => {
      const next = { ...current };
      delete next[task.id];
      return next;
    });
  };
  const autoPlan = async () => {
    const editable = tasks.filter((task) => task.status !== "done");

    if (!editable.length || !team.length || !projectId) return;

    let leaves = [];
    try { leaves = await fetchScheduleLeaves(projectId); } catch { /* continue with profile and workload signals */ }

    // Calculate existing assigned effort for each real team member.
    const plannedMinutes = new Map(
      team.map((person) => [person.id, 0])
    );

    tasks.forEach((task) => {
      const assignedIds = taskAssigneeIds(task);
      if (!assignedIds.length) return;

      const effort = getTaskEffortMinutes(task, workCalendar);
      const effortPerPerson = Math.ceil(effort / assignedIds.length);

      assignedIds.forEach((id) => {
        if (plannedMinutes.has(id)) {
          plannedMinutes.set(
            id,
            plannedMinutes.get(id) + effortPerPerson
          );
        }
      });
    });

    const orderedTasks = [...editable].sort(
      (a, b) =>
        Number(Boolean(b.critical)) - Number(Boolean(a.critical)) ||
        (b.storyPoints ?? 0) - (a.storyPoints ?? 0)
    );

    const changes = [];

    for (const task of orderedTasks) {
      const taskText = `${task.name ?? ""} ${task.description ?? ""} ${task.role ?? ""}`.toLowerCase();
      const requiredRole = task.role || "";
      const allRoleCandidates = relevantPeople(task);
      const roleMatched = Boolean(requiredRole) && allRoleCandidates.length > 0;
      const taskStart = new Date(task.start).getTime();
      const taskEnd = new Date(task.end).getTime();
      const availableCandidates = allRoleCandidates.filter((person) => !leaves.some((leave) =>
        leave.member?.id === person.id && new Date(leave.leaveDate).getTime() >= taskStart && new Date(leave.leaveDate).getTime() <= taskEnd
      ));
      const candidates = availableCandidates.map((person) => {
        const skills = (person.skills ?? []).map((skill) => ({ ...skill, normalized: String(skill.name ?? "").toLowerCase() }));
        const matchedSkills = skills.filter((skill) => skill.normalized && taskText.includes(skill.normalized));
        const skillScore = matchedSkills.length ? matchedSkills.reduce((sum, skill) => sum + ({ Beginner: 1, Intermediate: 2, Advanced: 3 }[skill.experienceLevel] ?? 1), 0) : 0;
        const workload = plannedMinutes.get(person.id) ?? 0;
        const capacity = Math.max(1, (workCalendar.sprintDays ?? 10) * (workCalendar.hoursPerDay ?? 8) * 60);
        const projected = workload + Math.ceil(getTaskEffortMinutes(task, workCalendar) / Math.max(1, allRoleCandidates.length));
        const capacityPenalty = Math.max(0, projected - capacity) / capacity;
        return { person, score: (roleMatched && normalizedRole(person.jobTitle) === normalizedRole(requiredRole) ? 100 : 0) + skillScore * 12 - (projected / capacity) * 20 - capacityPenalty * 100 };
      }).sort((a, b) => b.score - a.score || (plannedMinutes.get(a.person.id) ?? 0) - (plannedMinutes.get(b.person.id) ?? 0)).map(({ person }) => person);

      if (!candidates.length) continue;

      const effort = getTaskEffortMinutes(task, workCalendar);
      const timelineMinutes = workingMinutesInTimeline(
        task.start,
        task.end,
        workCalendar
      );

      const peopleNeeded = Math.max(
        Number(task.requiredAssigneeCount) || 1,
        1,
        Math.ceil(effort / Math.max(1, timelineMinutes)),
        Math.ceil((task.storyPoints ?? 1) / 5)
      );

      const assigned = candidates.slice(0, peopleNeeded);
      const assigneeIds = assigned.map((person) => person.id);

      const previous = {
        assigneeId: task.assigneeId ?? null,
        assigneeIds: taskAssigneeIds(task),
        start: task.start,
        end: task.end,
      };

      if (
        previous.assigneeIds.length === assigneeIds.length &&
        previous.assigneeIds.every((id) => assigneeIds.includes(id))
      ) continue;

      await updateScheduleTask(projectId, task.id, { assigneeIds });

      changes.push({ task, previous, assigneeIds });

      const effortPerPerson = Math.ceil(effort / assigned.length);

      assigned.forEach((person) => {
        plannedMinutes.set(
          person.id,
          (plannedMinutes.get(person.id) ?? 0) + effortPerPerson
        );
      });
    }

    if (!changes.length) return;

    changes.forEach(({ task, assigneeIds }) => {
      task.assigneeIds = assigneeIds;
      task.assigneeId = assigneeIds[0] ?? null;
    });

    pushHistory(
      `Automatically assigned ${changes.length} task(s)`,
      async () => {
        for (const { task, previous } of changes) {
          await updateScheduleTask(projectId, task.id, {
            assigneeIds: previous.assigneeIds,
            start: previous.start,
            end: previous.end,
          });
        }

        refreshSchedule();
      }
    );

    setRevision((value) => value + 1);
    refreshSchedule();
  };

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-gradient-to-r from-muted/40 to-card px-4 py-4 sm:px-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"><CalendarDays className="h-5 w-5" /></span>
          <div><h3 className="text-sm font-semibold text-foreground">Task assignments</h3></div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="bg-background">{filteredTasks.length} {filteredTasks.length === 1 ? "task" : "tasks"}</Badge>
          <Button size="sm" variant="outline" onClick={createTask} disabled={!canEdit} title={!canEdit ? "Only Project Managers can update assignments" : undefined}><Plus className="h-4 w-4" />Add task</Button>
          <Button size="sm" onClick={autoPlan} disabled={!canEdit} title={!canEdit ? "Only Project Managers can update assignments" : undefined}><Wand2 className="h-4 w-4" />Auto-plan</Button>
        </div>
      </div>

      <div className="flex flex-col gap-2 border-b border-border bg-background/70 p-3 sm:flex-row sm:items-center sm:px-4">
        <div className="relative min-w-0 flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={query} onChange={(event) => { setQuery(event.target.value); resetPage(); }} placeholder="Search tasks, requirements, or people" className="h-9 border-border bg-card pl-9 pr-9" />{query && <button type="button" aria-label="Clear search" onClick={() => { setQuery(""); resetPage(); }} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted"><X className="h-3.5 w-3.5" /></button>}</div>
        <div className="flex gap-2">
          <select aria-label="Filter by status" value={status} onChange={(event) => { setStatus(event.target.value); resetPage(); }} className="h-9 min-w-32 rounded-lg border border-input bg-card px-3 text-xs text-foreground"><option value="all">All statuses</option><option value="not-started">Not started</option><option value="in-progress">In progress</option><option value="review">Review</option><option value="done">Done</option></select>
          <select aria-label="Filter by assignee" value={owner} onChange={(event) => { setOwner(event.target.value); resetPage(); }} className="h-9 min-w-36 rounded-lg border border-input bg-card px-3 text-xs text-foreground"><option value="all">All assignees</option>{owners.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[1040px] border-collapse text-left text-sm">
          <thead><tr className="sticky top-0 z-10 bg-slate-50/95 text-[10px] font-semibold uppercase tracking-wider text-slate-500 backdrop-blur dark:bg-slate-900/95 dark:text-slate-400">
            <th className="w-[26%] px-5 py-3">Task / Requirement</th><th className="w-[21%] px-4 py-3">Assigned team</th><th className="w-[15%] px-4 py-3">Schedule</th><th className="w-[13%] px-4 py-3">Effort</th><th className="w-[10%] px-4 py-3">Status</th><th className="w-[10%] px-4 py-3">Progress</th><th className="w-[5%] px-4 py-3">Actions</th>
          </tr></thead>
          <tbody>
            {visibleTasks.map((task, index) => {
              const assignees = taskAssigneeIds(task)
                .map((id) => teamById.get(String(id)))
                .filter(Boolean);
              const isCompleted = task.status === "done";
              const editable = canEdit && !isCompleted;
              const peopleForRole = relevantPeople(task);
              const resourceRole =
                task.role ||
                [...new Set(assignees.map((person) => person.jobTitle).filter(Boolean))].join(", ") ||
                "Role not set";
              const progress = Math.min(100, Math.max(0, task.progress ?? 0));
              const late = isLate(task);
              const progressColor = late ? "bg-red-500" : task.status === "done" ? "bg-emerald-500" : task.status === "review" ? "bg-amber-500" : task.status === "in-progress" ? "bg-blue-500" : "bg-slate-400";
              return (
                <tr key={task.id} onClick={() => onSelectTask?.(task)} className={cn("group border-t border-border/60 transition-colors hover:bg-blue-50/50 dark:hover:bg-blue-950/15", index % 2 && "bg-slate-50/60 dark:bg-slate-900/15", task.critical && "border-l-2 border-l-red-400", onSelectTask && "cursor-pointer")}>
                  <td className="px-5 py-3.5 align-top"><div className="flex items-start gap-2.5"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><span className="font-mono text-[10px] font-medium text-muted-foreground">{task.id}</span>{task.critical && <Badge variant="danger" className="px-1.5 py-0 text-[9px]">Critical</Badge>}</div><p className="mt-1 max-w-sm font-semibold leading-snug text-foreground">{task.name}</p><p className="mt-1 text-[11px] text-muted-foreground">{task.requirementTitle ?? task.requirementId ?? "No requirement linked"}</p></div></div></td>
                  <td className="px-4 py-3.5 align-top"><div className="flex items-start gap-2.5"><div className="flex shrink-0 items-center -space-x-2">{assignees.length ? assignees.slice(0, 3).map((person) => <ResourceAvatar key={person.id} member={person} className="z-10" avatarClassName="h-7 w-7 border-2 border-card text-[8px] shadow-sm ring-1 ring-border/50" />) : <Avatar className="h-7 w-7 border-2 border-card text-[8px]"><AvatarFallback className="bg-muted text-muted-foreground">?</AvatarFallback></Avatar>}{assignees.length > 3 && <span className="z-20 flex h-6 w-6 items-center justify-center rounded-full border-2 border-card bg-muted text-[8px] font-semibold text-muted-foreground" title={assignees.slice(3).map((person) => person.name).join(", ")}>+{assignees.length - 3}</span>}</div><div className="min-w-0"><p className="whitespace-normal break-words text-xs font-medium leading-4 text-foreground">{assignees.length ? assignees.map((person) => person.name).join(", ") : "Unassigned"}</p><p className="mt-1 text-[10px] leading-3 text-muted-foreground">{resourceRole}</p></div></div>
                    {canEdit && !isCompleted && <select aria-label={`Change assignees for ${task.name}`} onClick={(event) => event.stopPropagation()} onChange={(event) => { manuallyAssign(task, event.target.value); event.target.value = ""; }} defaultValue="" className="mt-2 h-7 max-w-full rounded-md border border-input bg-background px-2 text-[10px] text-muted-foreground"><option value="" disabled>Manage team</option>{peopleForRole.map((person) => <option key={person.id} value={person.id}>{taskAssigneeIds(task).includes(person.id) ? `Remove ${person.name}` : `Add ${person.name}`}</option>)}</select>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 align-top"><div className={cn("flex items-center gap-2 text-xs font-medium", late ? "text-red-600 dark:text-red-400" : "text-foreground")}><CalendarDays className="h-3.5 w-3.5 text-muted-foreground" />{formatShortDate(task.start)}</div><p className={cn("mt-1.5 pl-[22px] text-[11px]", late ? "text-red-600/80 dark:text-red-400/80" : "text-muted-foreground")}>to {formatShortDate(task.end)}{late && <span className="ml-1 font-semibold">· Late</span>}</p></td>
                  <td className="px-4 py-3.5 align-top"><div className="flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /><Input aria-label={`Effort hours for ${task.name}`} type="number" min="0" step="1" value={durationDraftFor(task).hours} onClick={(event) => event.stopPropagation()} onChange={(event) => updateDurationDraft(task, "hours", event.target.value)} onBlur={() => commitDurationDraft(task)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); commitDurationDraft(task); event.currentTarget.blur(); } }} disabled={!editable} className="h-8 w-14 px-1.5 text-center text-xs" /><span className="text-[10px] text-muted-foreground">h</span><Input aria-label={`Effort minutes for ${task.name}`} type="number" min="0" max="59" step="1" value={durationDraftFor(task).minutes} onClick={(event) => event.stopPropagation()} onChange={(event) => updateDurationDraft(task, "minutes", event.target.value)} onBlur={() => commitDurationDraft(task)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); commitDurationDraft(task); event.currentTarget.blur(); } }} disabled={!editable} className="h-8 w-12 px-1 text-center text-xs" /><span className="text-[10px] text-muted-foreground">m</span></div><p className="mt-1.5 pl-5 text-[10px] text-muted-foreground">{durationLabel(getTaskEffortMinutes(task, workCalendar))} estimate · {durationLabel(getTaskRemainingEffortMinutes(task, workCalendar))} remaining</p>
                  </td>
                  <td className="px-4 py-3.5 align-top"><div className="flex items-center gap-1.5"><i className={cn("h-2 w-2 shrink-0 rounded-full", STATUS_DOT[task.status] ?? "bg-muted-foreground")} /><select aria-label={`Update status for ${task.name}`} value={task.status} disabled={!canEdit} onClick={(event) => event.stopPropagation()} onChange={(event) => manuallySetStatus(task, event.target.value)} className="h-8 min-w-28 rounded-md border border-input bg-background px-2 text-xs font-medium text-foreground disabled:cursor-not-allowed disabled:opacity-60">{TASK_STATUSES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></div></td>
                  <td className="px-4 py-3.5 align-top"><div className="flex items-center justify-between gap-2"><span className={cn("text-xs font-semibold tabular-nums", late ? "text-red-600 dark:text-red-400" : "text-foreground")}>{progress}%</span>{progress === 100 ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <span className="text-[10px] text-muted-foreground">complete</span>}</div><div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted"><div className={cn("h-full rounded-full transition-[width]", progressColor)} style={{ width: `${progress}%` }} /></div></td>
                  <td className="px-4 py-3.5 align-top"><div className="flex items-center gap-1"><Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label={`Edit ${task.name}`} onClick={(event) => { event.stopPropagation(); setEditingTask(task); }} disabled={!canEdit}><Pencil className="h-3.5 w-3.5" /></Button><Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" aria-label={`Remove ${task.name}`} onClick={(event) => { event.stopPropagation(); setPendingDeleteTask(task); }} disabled={!canEdit}><Trash2 className="h-3.5 w-3.5" /></Button></div></td>
                </tr>
              );
            })}
            {filteredTasks.length === 0 && <tr><td colSpan={7} className="px-5 py-12 text-center"><AlertCircle className="mx-auto h-5 w-5 text-muted-foreground/60" /><p className="mt-2 text-sm font-medium text-foreground">No matching tasks</p><p className="mt-1 text-xs text-muted-foreground">Try changing the search or filters.</p></td></tr>}
          </tbody>
        </table>
      </div>

      <TaskEditorDialog key={editingTask?.id} task={editingTask} pendingTask={pendingNewTask === editingTask} tasks={tasks} projectTasks={projectTasks} requirements={requirements} capacityRecords={capacityRecords} scheduleLeaves={scheduleLeaves} defaultStart={defaultStart} open={Boolean(editingTask)} onOpenChange={closeEditor} team={team} workCalendar={workCalendar} onSave={saveEditedTask} />

      <Dialog open={Boolean(pendingDeleteTask)} onOpenChange={(open) => !open && setPendingDeleteTask(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Remove task?</DialogTitle>
            <DialogDescription>Remove “{pendingDeleteTask?.name}” from this project schedule? This action can be undone with schedule history.</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setPendingDeleteTask(null)}>Cancel</Button>
            <Button type="button" variant="destructive" onClick={confirmRemoveTask}>Remove task</Button>
          </div>
        </DialogContent>
      </Dialog>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/15 px-4 py-3 text-xs text-muted-foreground sm:px-5">
        <p>Showing <span className="font-medium text-foreground">{filteredTasks.length ? currentPage * pageSize + 1 : 0}–{Math.min((currentPage + 1) * pageSize, filteredTasks.length)}</span> of <span className="font-medium text-foreground">{filteredTasks.length}</span> tasks</p>
        <div className="flex items-center gap-2"><span className="tabular-nums">Page {currentPage + 1} of {pageCount}</span><Button variant="outline" size="icon" className="h-7 w-7" aria-label="Previous page" onClick={() => setPage((value) => Math.max(0, value - 1))} disabled={currentPage === 0}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="icon" className="h-7 w-7" aria-label="Next page" onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))} disabled={currentPage >= pageCount - 1}><ChevronRight className="h-4 w-4" /></Button></div>
      </div>
    </section>
  );
}
