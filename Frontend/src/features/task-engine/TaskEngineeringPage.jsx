import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BadgeCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Cpu,
  Edit3,
  ExternalLink,
  FileText,
  LoaderCircle,
  RefreshCw,
  Save,
  Sparkles,
  UsersRound,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Textarea } from "../../components/ui/textarea";
import { useActiveProject } from "../../hooks/useActiveProject";
import { useRequirements } from "../../hooks/useRequirements";
import {
  applyProjectSchedulePlan,
  estimateRequirementTaskDurations,
  fetchProjectScheduleTasks,
  generateRequirementTasks,
  reviewScheduleTask,
  reviewScheduleTaskDuration,
  updateScheduleTask,
} from "../../services/taskEngineeringService";

const STATUS_VARIANT = { approved: "success", rejected: "danger", stale: "warning", pending: "outline" };
const REQUIREMENT_STATUS_VARIANT = { Confirmed: "success", "At Risk": "warning", Modified: "info", Dropped: "danger" };
const PAGE_SIZE = 25;

function StatusBadge({ status }) {
  return <Badge variant={STATUS_VARIANT[status] ?? "outline"} className="capitalize">{status || "pending"}</Badge>;
}

function displayedResourceRole(task) {
  if (task.role?.trim()) return task.role;
  const taskId = String(task.taskId ?? "");
  if (taskId.endsWith("-FALLBACK-ANALYZE")) return "Business Analyst";
  if (taskId.endsWith("-FALLBACK-IMPLEMENT")) return "Software Developer";
  if (taskId.endsWith("-FALLBACK-VERIFY")) return "QA Engineer";
  const text = `${task.name ?? ""} ${task.description ?? ""}`.toLowerCase();
  if (/\b(test|testing|verify|verification|validate|validation|quality assurance|qa)\b/.test(text)) return "QA Engineer (suggested)";
  if (/\b(analy[sz]e|analysis|requirements|acceptance criteria|investigate|research|plan)\b/.test(text)) return "Business Analyst (suggested)";
  if (/\b(database|schema|storage|store|query|migration|data model)\b/.test(text)) return "Database Developer (suggested)";
  if (/\b(interface|frontend|front end|screen|form|display|dashboard|visual)\b/.test(text)) return "Frontend Developer (suggested)";
  return "Software Developer (suggested)";
}

function Notice({ children, error = false }) {
  if (!children) return null;
  return (
    <div role={error ? "alert" : "status"} className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm ${error ? "border-status-dropped-fg/20 bg-status-dropped-bg text-status-dropped-fg" : "border-status-confirmed-fg/20 bg-status-confirmed-bg text-status-confirmed-fg"}`}>
      {error ? <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> : <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0" />}
      <span>{children}</span>
    </div>
  );
}

function taskDraft(task) {
  return {
    name: task.name ?? "",
    description: task.description ?? "",
    role: task.role?.trim() || displayedResourceRole(task).replace(" (suggested)", ""),
    dependencies: (task.dependencies ?? []).join(", "),
    dependencyTypes: Object.fromEntries((task.dependencies ?? []).map((id) => [id, task.dependencyLinks?.find((link) => link.predecessorTaskId === id)?.type ?? "FS"])),
  };
}

function TaskReviewCard({ task, editing, draft, busy, onEdit, onDraft, onSave, onCancel }) {
  const resourceRole = displayedResourceRole(task);
  return (
    <article className="rounded-xl border border-sky-200 border-l-4 border-l-sky-500 bg-sky-50/50 p-4 dark:border-sky-900 dark:border-l-sky-400 dark:bg-sky-950/20">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2"><Badge className="border-sky-300 bg-sky-100 text-sky-900 dark:border-sky-800 dark:bg-sky-900/60 dark:text-sky-100">{task.phaseId ? "Subtask" : "Task"}</Badge><span className="font-mono text-[11px] text-muted-foreground">{task.taskId}</span><StatusBadge status={task.approvalStatus} /></div>
          {editing ? <Input className="mt-2 font-semibold" aria-label="Task name" value={draft.name} onChange={(event) => onDraft({ name: event.target.value })} /> : <h3 className="mt-2 text-sm font-semibold text-foreground">{task.name}</h3>}
        </div>
        {!editing && <Button size="sm" variant="outline" onClick={onEdit} disabled={busy}><Edit3 /> Edit</Button>}
      </div>
      {editing ? (
        <div className="mt-3 space-y-3">
          <label className="block text-xs font-medium text-muted-foreground">Description<Textarea className="mt-1.5" value={draft.description} onChange={(event) => onDraft({ description: event.target.value })} /></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-emerald-800 dark:text-emerald-300">Resource role<Input className="mt-1.5" value={draft.role} onChange={(event) => onDraft({ role: event.target.value })} placeholder="e.g. Backend Developer" /></label>
            <label className="block text-xs font-medium text-amber-800 dark:text-amber-300">Depends on task IDs<Input className="mt-1.5 font-mono text-xs" value={draft.dependencies} onChange={(event) => onDraft({ dependencies: event.target.value })} placeholder="Task ID" /></label>
          </div>
          {draft.dependencies.split(",").map((id) => id.trim()).filter(Boolean).map((id) => <label key={id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100"><span className="font-mono">Dependency: {id}</span><select aria-label={`Dependency type for ${id}`} className="h-8 rounded-md border border-amber-300 bg-background px-2 text-xs" value={draft.dependencyTypes?.[id] ?? "FS"} onChange={(event) => onDraft({ dependencyTypes: { ...draft.dependencyTypes, [id]: event.target.value } })}><option value="FS">Finish-to-Start (FS)</option><option value="SS">Start-to-Start (SS)</option><option value="FF">Finish-to-Finish (FF)</option><option value="SF">Start-to-Finish (SF)</option></select></label>)}
          <div className="flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button><Button size="sm" onClick={onSave} disabled={busy || !draft.name.trim()}>{busy ? <LoaderCircle className="animate-spin" /> : <Save />} Save changes</Button></div>
        </div>
      ) : (
        <>
          {task.description && <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{task.description}</p>}
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${resourceRole ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300" : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300"}`}><UsersRound className="h-3.5 w-3.5" />{resourceRole || "Resource role not set"}</span>
            {(task.dependencies ?? []).length > 0 ? (task.dependencies ?? []).map((dependency) => <span key={dependency} className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 font-mono text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">{task.dependencyLinks?.find((link) => link.predecessorTaskId === dependency)?.type ?? "FS"} · {dependency}</span>) : <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">No dependencies</span>}
          </div>
        </>
      )}
    </article>
  );
}

function DurationReviewCard({ task, hours, onHours }) {
  const mlMinutes = Number(task.mlEstimateMinutes ?? 0);
  const approvedMinutes = task.approvedEstimateMinutes;
  const resourceRole = displayedResourceRole(task);
  return (
    <article className="grid gap-3 rounded-xl border border-indigo-200 border-l-4 border-l-indigo-500 bg-indigo-50/40 p-4 dark:border-indigo-900 dark:border-l-indigo-400 dark:bg-indigo-950/15 sm:grid-cols-[minmax(0,1fr)_11rem_14rem] sm:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2"><Badge className="border-indigo-300 bg-indigo-100 text-indigo-900 dark:border-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-100">Duration</Badge><Badge className="border-sky-300 bg-sky-100 text-sky-900 dark:border-sky-800 dark:bg-sky-900/60 dark:text-sky-100">{task.phaseId ? "Subtask" : "Task"}</Badge><span className="font-mono text-[11px] text-muted-foreground">{task.taskId}</span><StatusBadge status={task.durationApprovalStatus} /></div>
        <h3 className="mt-2 text-sm font-semibold text-foreground">{task.name}</h3>
        {task.phaseName && <p className="mt-1 inline-flex rounded-md border border-violet-200 bg-violet-50 px-2 py-1 text-xs font-medium text-violet-900 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-200">Parent task: {task.phaseName}</p>}
        <div className="mt-2 flex flex-wrap gap-1.5"><Badge className={`${resourceRole ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300" : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300"}`}><UsersRound className="mr-1 h-3 w-3" />{resourceRole || "Resource role not set"}</Badge>{(task.dependencies ?? []).map((dependency) => <Badge key={dependency} className="border-amber-200 bg-amber-50 font-mono text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">{task.dependencyLinks?.find((link) => link.predecessorTaskId === dependency)?.type ?? "FS"} · {dependency}</Badge>)}</div>
      </div>
      <div className="rounded-lg border border-indigo-200 bg-white/80 px-3 py-2 dark:border-indigo-900 dark:bg-background/70 sm:text-right">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">ML estimate</p>
        {mlMinutes > 0 ? <p className="mt-0.5 text-sm font-semibold tabular-nums">{(mlMinutes / 60).toFixed(2)} <span className="text-xs font-normal text-muted-foreground">person-hours</span></p> : <p className="mt-0.5 text-xs text-muted-foreground">Not estimated yet</p>}
      </div>
      <label className="block text-xs font-medium text-muted-foreground">PM reviewed effort (person-hours)
        <Input type="number" min="0.02" max="16666.67" step="0.25" value={hours} onChange={(event) => onHours(event.target.value)} disabled={mlMinutes <= 0} className="mt-1.5 tabular-nums" />
        {approvedMinutes != null && <span className="mt-1 block text-[11px] text-status-confirmed-fg">Previously approved: {(approvedMinutes / 60).toFixed(2)}h</span>}
      </label>
    </article>
  );
}

function RequirementTaskGroup({ requirement, tasks, editingTaskId, draft, busyAction, onEdit, onDraft, onSave, onCancel }) {
  const phases = new Map();
  tasks.forEach((task) => {
    const key = task.phaseId || task.phaseName || "standalone";
    if (!phases.has(key)) phases.set(key, { name: task.phaseName || "Standalone tasks", isPhase: Boolean(task.phaseId), tasks: [] });
    phases.get(key).tasks.push(task);
  });
  return (
    <section className="space-y-3 rounded-xl border border-cyan-200 border-l-4 border-l-cyan-500 bg-cyan-50/40 p-4 sm:p-5 dark:border-cyan-900 dark:border-l-cyan-400 dark:bg-cyan-950/10">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-200 pb-3 dark:border-cyan-900">
        <div className="min-w-0"><Badge className="border-cyan-300 bg-cyan-100 text-cyan-900 dark:border-cyan-800 dark:bg-cyan-900/60 dark:text-cyan-100">Requirement</Badge><p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-cyan-800 dark:text-cyan-300">{requirement.id}</p><h2 className="mt-0.5 truncate text-sm font-semibold text-foreground">{requirement.title}</h2></div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={REQUIREMENT_STATUS_VARIANT[requirement.liveStatus] ?? "outline"}>{requirement.liveStatus ?? "Confirmed"}</Badge>
          <Badge variant={tasks.length > 0 && tasks.every((task) => task.approvalStatus === "approved") ? "success" : "outline"}>{tasks.length} task{tasks.length === 1 ? "" : "s"}</Badge>
        </div>
      </div>
      {tasks.length === 0 ? <p className="py-3 text-sm text-muted-foreground">No task breakdown yet. Generate missing breakdowns to include this requirement in the review.</p> : [...phases.entries()].map(([key, group]) => (
        <div key={`${requirement.id}:${key}`} className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 dark:border-violet-900 dark:bg-violet-950/30"><Badge className="border-violet-300 bg-violet-100 text-violet-900 dark:border-violet-800 dark:bg-violet-900/60 dark:text-violet-100">{group.isPhase ? "Parent task" : "Task group"}</Badge><span className="text-xs font-semibold text-violet-950 dark:text-violet-100">{group.name}</span>{group.isPhase && <span className="text-[11px] text-violet-800 dark:text-violet-300">{group.tasks.length} subtask{group.tasks.length === 1 ? "" : "s"}</span>}</div>
          {group.tasks.map((task) => {
            const editing = editingTaskId === task.taskId;
            const busy = busyAction === `edit:${task.taskId}`;
            return <TaskReviewCard key={task.taskId} task={task} editing={editing} draft={editing ? draft : null} busy={busy} onEdit={() => onEdit(task)} onDraft={onDraft} onSave={() => onSave(task)} onCancel={onCancel} />;
          })}
        </div>
      ))}
    </section>
  );
}

function groupRequirements(requirements, tasks) {
  return requirements.map((requirement) => ({
    requirement,
    tasks: tasks.filter((task) => task.requirementId === requirement.id),
  }));
}

function paginateRequirementGroups(groups, page, includeEmpty = true) {
  const rows = groups.flatMap(({ requirement, tasks }) => {
    if (tasks.length) return tasks.map((task) => ({ requirement, task }));
    return includeEmpty ? [{ requirement, task: null }] : [];
  });
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, page), pageCount);
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const pageRows = rows.slice(startIndex, startIndex + PAGE_SIZE);
  const pageGroups = [];
  const groupMap = new Map();
  for (const { requirement, task } of pageRows) {
    let group = groupMap.get(requirement.id);
    if (!group) {
      group = { requirement, tasks: [] };
      groupMap.set(requirement.id, group);
      pageGroups.push(group);
    }
    if (task) group.tasks.push(task);
  }
  return { groups: pageGroups, total: rows.length, page: currentPage, pageCount };
}

function ListPagination({ label, page, total, onPageChange }) {
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const first = total ? ((currentPage - 1) * PAGE_SIZE) + 1 : 0;
  const last = Math.min(currentPage * PAGE_SIZE, total);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2">
      <p className="text-xs text-muted-foreground">Showing {label} {first}–{last} of {total}</p>
      <div className="flex items-center gap-2">
        <span className="text-xs tabular-nums text-muted-foreground">Page {currentPage} of {pageCount}</span>
        <Button size="sm" variant="outline" onClick={() => onPageChange(currentPage - 1)} disabled={currentPage <= 1}><ChevronLeft /> Previous</Button>
        <Button size="sm" variant="outline" onClick={() => onPageChange(currentPage + 1)} disabled={currentPage >= pageCount}>Next <ChevronRight /></Button>
      </div>
    </div>
  );
}

export function TaskEngineeringPage() {
  const navigate = useNavigate();
  const { activeProjectId } = useActiveProject();
  const { data: requirements, loading: requirementsLoading, error: requirementsError } = useRequirements(activeProjectId);
  const [tasks, setTasks] = useState([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [step, setStep] = useState("tasks");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const [editingTaskId, setEditingTaskId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [durationHours, setDurationHours] = useState({});
  const [taskPage, setTaskPage] = useState(1);
  const [durationPage, setDurationPage] = useState(1);

  const loadTasks = async () => {
    if (!activeProjectId) return [];
    setTasksLoading(true);
    try {
      const allTasks = await fetchProjectScheduleTasks(activeProjectId);
      const requirementIds = new Set(requirements.map((requirement) => requirement.id));
      const projectRequirementTasks = allTasks.filter((task) => requirementIds.has(task.requirementId));
      setTasks(projectRequirementTasks);
      setDurationHours((previous) => {
        const next = { ...previous };
        projectRequirementTasks.forEach((task) => {
          const minutes = task.approvedEstimateMinutes ?? task.mlEstimateMinutes;
          if (minutes > 0 && next[task.taskId] === undefined) next[task.taskId] = (minutes / 60).toFixed(2);
        });
        return next;
      });
      return projectRequirementTasks;
    } finally {
      setTasksLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setStep("tasks");
    setError("");
    setTasks([]);
    if (requirementsLoading || !activeProjectId) return undefined;
    setTasksLoading(true);
    fetchProjectScheduleTasks(activeProjectId)
      .then((allTasks) => {
        if (cancelled) return;
        const requirementIds = new Set(requirements.map((requirement) => requirement.id));
        const projectRequirementTasks = allTasks.filter((task) => requirementIds.has(task.requirementId));
        setTasks(projectRequirementTasks);
        const hasTasks = projectRequirementTasks.length > 0;
        const allTasksApproved = hasTasks && projectRequirementTasks.every((task) => task.approvalStatus === "approved");
        const allDurationsEstimated = hasTasks && projectRequirementTasks.every((task) => Number(task.mlEstimateMinutes) > 0);
        const allDurationsApproved = allDurationsEstimated && projectRequirementTasks.every((task) => task.durationApprovalStatus === "approved");
        if (allDurationsApproved) setStep("complete");
        else if (allTasksApproved) setStep("durations");
        setDurationHours((previous) => {
          const next = { ...previous };
          projectRequirementTasks.forEach((task) => {
            const minutes = task.approvedEstimateMinutes ?? task.mlEstimateMinutes;
            if (minutes > 0 && next[task.taskId] === undefined) next[task.taskId] = (minutes / 60).toFixed(2);
          });
          return next;
        });
      })
      .catch((err) => { if (!cancelled) setError(err.message || "Could not load project tasks."); })
      .finally(() => { if (!cancelled) setTasksLoading(false); });
    return () => { cancelled = true; };
  }, [activeProjectId, requirements, requirementsLoading]);

  const groups = useMemo(() => groupRequirements(requirements, tasks), [requirements, tasks]);
  const taskList = useMemo(() => paginateRequirementGroups(groups, taskPage, false), [groups, taskPage]);
  const durationList = useMemo(() => paginateRequirementGroups(groups, durationPage, false), [groups, durationPage]);
  const taskCount = tasks.length;
  const approvedTaskCount = tasks.filter((task) => task.approvalStatus === "approved").length;
  const allTasksApproved = taskCount > 0 && approvedTaskCount === taskCount;
  const estimatedCount = tasks.filter((task) => Number(task.mlEstimateMinutes) > 0).length;
  const approvedDurationCount = tasks.filter((task) => task.durationApprovalStatus === "approved").length;
  const allDurationsEstimated = taskCount > 0 && estimatedCount === taskCount;
  const allDurationsApproved = allDurationsEstimated && approvedDurationCount === taskCount;
  const missingBreakdownCount = groups.filter(({ tasks: requirementTasks }) => requirementTasks.length === 0).length;
  const canConfirmTasks = taskCount > 0 && !editingTaskId && !Boolean(busyAction);
  const canConfirmDurations = allDurationsEstimated && tasks.every((task) => Number(durationHours[task.taskId]) > 0) && !Boolean(busyAction);

  const withBusy = async (action, operation) => {
    setBusyAction(action);
    setError("");
    setNotice("");
    try {
      await operation();
    } catch (err) {
      setError(err.message || "The request could not be completed.");
    } finally {
      setBusyAction("");
    }
  };

  const generateMissingBreakdowns = () => withBusy("generate", async () => {
    const missing = groups.filter(({ tasks: requirementTasks }) => requirementTasks.length === 0);
    if (!missing.length) {
      setNotice("Every requirement already has a task breakdown.");
      return;
    }
    const completed = [];
    const failed = [];
    for (const { requirement } of missing) {
      try {
        await generateRequirementTasks(activeProjectId, requirement.id, {
          title: requirement.title,
          description: requirement.description?.trim() || requirement.title,
          acceptanceCriteria: [],
        });
        completed.push(requirement.id);
      } catch (err) {
        failed.push(`${requirement.id}: ${err.message || "generation failed"}`);
      }
    }
    await loadTasks();
    if (completed.length) setNotice(`Generated task breakdowns for ${completed.length} requirement${completed.length === 1 ? "" : "s"}. Review the full project list before confirming.`);
    if (failed.length) setError(`Could not generate breakdowns for ${failed.length} requirement${failed.length === 1 ? "" : "s"}: ${failed.join("; ")}`);
  });

  const saveTask = (task) => withBusy(`edit:${task.taskId}`, async () => {
    const dependencies = draft.dependencies.split(",").map((id) => id.trim()).filter(Boolean);
    const updated = await updateScheduleTask(activeProjectId, task.taskId, {
      name: draft.name.trim(),
      description: draft.description.trim(),
      role: draft.role.trim(),
      dependencies,
      dependencyLinks: dependencies.map((predecessorTaskId) => ({ predecessorTaskId, type: draft.dependencyTypes?.[predecessorTaskId] ?? "FS" })),
    });
    setTasks((current) => current.map((item) => item.taskId === task.taskId ? updated : item));
    setEditingTaskId(null);
    setDraft(null);
    setNotice("Task saved. Its approval must be reviewed again and will be included in the project-wide confirmation.");
  });

  const estimateMissingRequirements = async (currentTasks) => {
    const currentGroups = groupRequirements(requirements, currentTasks);
    const pending = currentGroups.filter(({ tasks: requirementTasks }) =>
      requirementTasks.length > 0
      && requirementTasks.every((task) => task.approvalStatus === "approved")
      && requirementTasks.some((task) => Number(task.mlEstimateMinutes) <= 0)
      && requirementTasks.every((task) => Number(task.mlEstimateMinutes) <= 0)
    );
    const failed = [];
    let estimatedRequirements = 0;
    for (const { requirement } of pending) {
      try {
        await estimateRequirementTaskDurations(activeProjectId, requirement.id, {
          title: requirement.title,
          description: requirement.description?.trim() || requirement.title,
          acceptanceCriteria: [],
        });
        estimatedRequirements += 1;
      } catch (err) {
        failed.push(`${requirement.id}: ${err.message || "estimation failed"}`);
      }
    }
    const refreshed = await loadTasks();
    return { refreshed, estimatedRequirements, failed };
  };

  const confirmAllTasks = () => withBusy("confirm-tasks", async () => {
    if (missingBreakdownCount > 0) {
      throw new Error(`Generate task breakdowns for the remaining ${missingBreakdownCount} requirement${missingBreakdownCount === 1 ? "" : "s"} before confirming the project.`);
    }
    for (const task of tasks) {
      if (task.approvalStatus !== "approved") await reviewScheduleTask(activeProjectId, task.taskId, "approved");
    }
    const approvedTasks = await loadTasks();
    setStep("durations");
    const { estimatedRequirements, failed } = await estimateMissingRequirements(approvedTasks);
    setNotice(estimatedRequirements > 0
      ? `All ${approvedTasks.length} task breakdowns are confirmed. Duration estimates were generated for ${estimatedRequirements} requirement${estimatedRequirements === 1 ? "" : "s"}. Review the full estimate list below.`
      : `All ${approvedTasks.length} task breakdowns are confirmed. Review the existing duration estimates below.`);
    if (failed.length) setError(`Duration estimation failed for ${failed.length} requirement${failed.length === 1 ? "" : "s"}: ${failed.join("; ")}`);
  });

  const estimateRemaining = () => withBusy("estimate", async () => {
    const latestTasks = await loadTasks();
    const { estimatedRequirements, failed } = await estimateMissingRequirements(latestTasks);
    setNotice(estimatedRequirements > 0
      ? `Duration estimates generated for ${estimatedRequirements} requirement${estimatedRequirements === 1 ? "" : "s"}. Review and adjust them below.`
      : "No requirements are currently ready for new duration estimates.");
    if (failed.length) setError(`Duration estimation failed for ${failed.length} requirement${failed.length === 1 ? "" : "s"}: ${failed.join("; ")}`);
  });

  const confirmAllDurations = () => withBusy("confirm-durations", async () => {
    if (!allDurationsEstimated) throw new Error("Estimate durations for every task before confirming the project.");
    for (const task of tasks) {
      const minutes = Math.round(Number(durationHours[task.taskId]) * 60);
      if (task.durationApprovalStatus !== "approved" || task.approvedEstimateMinutes !== minutes) {
        await reviewScheduleTaskDuration(activeProjectId, task.taskId, "approved", minutes);
      }
    }
    const refreshed = await loadTasks();
    setStep("complete");
    setNotice(`All ${refreshed.length} person-hour estimates are confirmed and ready for schedule planning.`);
  });

  const scheduleNow = () => withBusy("schedule-now", async () => {
    const plan = await applyProjectSchedulePlan(activeProjectId);
    navigate(`/projects/${activeProjectId}/schedule/overview`, {
      state: { scheduleApplied: true, appliedTaskCount: plan.appliedTaskCount },
    });
  });

  return (
    <div className="space-y-5 pb-8">
      <header>
        <div className="flex items-center gap-2 text-primary"><Cpu className="h-4 w-4" /><span className="text-xs font-semibold uppercase tracking-wider">C3 · Planning intelligence</span></div>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">Task engineering</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">Review task breakdowns for every project requirement, confirm them together, then review and confirm person-hour estimates.</p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <div><p className="text-xs font-semibold text-foreground">Source: C1 Requirements</p><p className="mt-0.5 text-xs text-muted-foreground">Requirement IDs, titles, descriptions, and current statuses are read from C1. Generated tasks stay linked to their source requirement.</p></div>
        <Button asChild size="sm" variant="outline"><Link to={`/projects/${activeProjectId}/requirements/list`}>View C1 requirements <ExternalLink /></Link></Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className={`rounded-xl border p-3 ${step === "tasks" ? "border-primary bg-primary/5" : "border-border bg-card"}`}><p className="text-xs font-semibold text-foreground">1 · All task breakdowns</p><p className="mt-1 text-[11px] text-muted-foreground">{approvedTaskCount}/{taskCount} tasks approved</p></div>
        <div className={`rounded-xl border p-3 ${step === "durations" ? "border-primary bg-primary/5" : "border-border bg-card"}`}><p className="text-xs font-semibold text-foreground">2 · All duration estimates</p><p className="mt-1 text-[11px] text-muted-foreground">{approvedDurationCount}/{taskCount} estimates approved</p></div>
        <div className={`rounded-xl border p-3 ${step === "complete" ? "border-status-confirmed-fg/30 bg-status-confirmed-bg" : "border-border bg-card"}`}><p className="text-xs font-semibold text-foreground">3 · Ready for schedule</p><p className="mt-1 text-[11px] text-muted-foreground">{allDurationsApproved ? "All estimates confirmed" : "Waiting for duration confirmation"}</p></div>
      </div>

      <Notice error>{requirementsError?.message || error}</Notice>
      <Notice>{notice}</Notice>

      {step === "tasks" ? (
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0">
            <div><CardTitle>Review all requirements</CardTitle><p className="mt-1 text-xs text-muted-foreground">Edit any task before confirming the complete project breakdown.</p></div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => withBusy("refresh", loadTasks)} disabled={tasksLoading || Boolean(busyAction)}>{tasksLoading || busyAction === "refresh" ? <LoaderCircle className="animate-spin" /> : <RefreshCw />} Refresh</Button>
              <Button size="sm" variant="outline" onClick={generateMissingBreakdowns} disabled={requirementsLoading || missingBreakdownCount === 0 || Boolean(busyAction)}>{busyAction === "generate" ? <LoaderCircle className="animate-spin" /> : <Sparkles />} Generate missing ({missingBreakdownCount})</Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {taskList.total > PAGE_SIZE && <ListPagination label="tasks" page={taskList.page} total={taskList.total} onPageChange={setTaskPage} />}
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/30 p-3 text-[11px]"><span className="mr-1 font-semibold text-muted-foreground">Color guide</span><Badge className="border-cyan-300 bg-cyan-50 text-cyan-900 dark:border-cyan-900 dark:bg-cyan-950/50 dark:text-cyan-200">Requirement</Badge><Badge className="border-violet-300 bg-violet-100 text-violet-900 dark:border-violet-800 dark:bg-violet-900/60 dark:text-violet-100">Parent task</Badge><Badge className="border-sky-300 bg-sky-100 text-sky-900 dark:border-sky-800 dark:bg-sky-900/60 dark:text-sky-100">Subtask</Badge><Badge className="border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">Dependency</Badge><Badge className="border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">Resource role</Badge></div>
            {requirementsLoading || tasksLoading ? <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin" />Loading project requirements and tasks…</div>
              : requirements.length === 0 ? <p className="py-10 text-center text-sm text-muted-foreground">This project has no requirements to review.</p>
                : taskList.groups.map(({ requirement, tasks: requirementTasks }) => <RequirementTaskGroup key={requirement.id} requirement={requirement} tasks={requirementTasks} editingTaskId={editingTaskId} draft={draft} busyAction={busyAction} onEdit={(task) => { setEditingTaskId(task.taskId); setDraft(taskDraft(task)); }} onDraft={(changes) => setDraft((current) => ({ ...current, ...changes }))} onSave={(task) => saveTask(task)} onCancel={() => { setEditingTaskId(null); setDraft(null); }} />)}
            {!requirementsLoading && !tasksLoading && taskList.total === 0 && requirements.length > 0 && <p className="py-8 text-center text-sm text-muted-foreground">No generated task rows yet. Generate breakdowns for the missing requirements above.</p>}

            {taskList.total > PAGE_SIZE && <ListPagination label="tasks" page={taskList.page} total={taskList.total} onPageChange={setTaskPage} />}
            <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground">{allTasksApproved ? `All ${taskCount} tasks are already approved. Continue to review their durations.` : `This confirms task approvals for all ${taskCount} tasks in one PM action. Duration estimation starts after confirmation.`}</p>
              {allTasksApproved ? <Button onClick={() => setStep("durations")} disabled={Boolean(busyAction)}>Review durations <ChevronRight /></Button> : <Button onClick={confirmAllTasks} disabled={!canConfirmTasks || requirementsLoading || missingBreakdownCount > 0}>
                {busyAction === "confirm-tasks" ? <LoaderCircle className="animate-spin" /> : <Check />} Confirm all task breakdowns <ChevronRight />
              </Button>}
            </div>
          </CardContent>
        </Card>
      ) : step === "durations" ? (
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0">
            <div><CardTitle>Review all duration estimates</CardTitle><p className="mt-1 text-xs text-muted-foreground">Predictions and PM adjustments are in person-hours, not calendar time.</p></div>
            <Button size="sm" variant="outline" onClick={estimateRemaining} disabled={Boolean(busyAction) || allDurationsEstimated}>{busyAction === "estimate" ? <LoaderCircle className="animate-spin" /> : <Sparkles />} Estimate remaining</Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {durationList.total > PAGE_SIZE && <ListPagination label="duration rows" page={durationList.page} total={durationList.total} onPageChange={setDurationPage} />}
            {durationList.groups.map(({ requirement, tasks: requirementTasks }) => (
              <section key={requirement.id} className="space-y-2 rounded-xl border border-cyan-200 border-l-4 border-l-cyan-500 bg-cyan-50/40 p-4 sm:p-5 dark:border-cyan-900 dark:border-l-cyan-400 dark:bg-cyan-950/10">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-200 pb-3 dark:border-cyan-900"><div><Badge className="border-cyan-300 bg-cyan-100 text-cyan-900 dark:border-cyan-800 dark:bg-cyan-900/60 dark:text-cyan-100">Requirement</Badge><p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-cyan-800 dark:text-cyan-300">{requirement.id}</p><h2 className="mt-0.5 text-sm font-semibold text-foreground">{requirement.title}</h2></div><Badge variant={requirementTasks.length > 0 && requirementTasks.every((task) => Number(task.mlEstimateMinutes) > 0) ? "success" : "outline"}>{requirementTasks.filter((task) => Number(task.mlEstimateMinutes) > 0).length}/{requirementTasks.length} estimated</Badge></div>
                {requirementTasks.length === 0 ? <p className="py-2 text-sm text-muted-foreground">No tasks are available for estimation.</p> : requirementTasks.map((task) => <DurationReviewCard key={task.taskId} task={task} hours={durationHours[task.taskId] ?? ""} onHours={(value) => setDurationHours((current) => ({ ...current, [task.taskId]: value }))} />)}
              </section>
            ))}
            {durationList.total === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No task durations are available yet.</p>}
            {durationList.total > PAGE_SIZE && <ListPagination label="duration rows" page={durationList.page} total={durationList.total} onPageChange={setDurationPage} />}
            <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground">{allDurationsApproved ? "Every estimate is already approved. Continue directly to schedule planning or review either approved list." : "Review or adjust each estimate, then confirm them together for schedule planning."}</p>
              {allDurationsApproved ? <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setStep("tasks")}>Review approved tasks</Button><Button onClick={scheduleNow} disabled={Boolean(busyAction)}>{busyAction === "schedule-now" ? <LoaderCircle className="animate-spin" /> : <ChevronRight />} Schedule now</Button></div> : <Button onClick={confirmAllDurations} disabled={!canConfirmDurations}>
                {busyAction === "confirm-durations" ? <LoaderCircle className="animate-spin" /> : <Check />} Confirm all duration estimates
              </Button>}
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card><CardContent className="space-y-5 py-8"><div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-status-confirmed-bg text-status-confirmed-fg"><Check className="h-6 w-6" /></div><div className="text-center"><h2 className="text-lg font-semibold text-foreground">Tasks and durations are approved</h2><p className="mt-1 text-sm text-muted-foreground">Your approvals are saved. Review either approved list or schedule using the current Sprint Planner settings.</p></div><div className="flex flex-wrap justify-center gap-2"><Button variant="outline" onClick={() => setStep("tasks")}>Review approved tasks</Button><Button variant="outline" onClick={() => setStep("durations")}>Review approved durations</Button><Button onClick={scheduleNow} disabled={Boolean(busyAction)}>{busyAction === "schedule-now" ? <LoaderCircle className="animate-spin" /> : <ChevronRight />} Schedule now</Button></div></CardContent></Card>
      )}
    </div>
  );
}
