import { useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowRight, CalendarDays, Check, Clock3, LoaderCircle, Sun, Users } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "../../../components/ui/dialog";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { flattenTasks, statusBadgeVariant, statusLabel, TODAY, taskAssigneeIds } from "../lib/scheduleUtils";
import { getLeaveLabel } from "../lib/leaveAutomation";
import { useWorkCalendar } from "../context/WorkCalendarContext";
import { useRole, ROLES } from "../../../context/RoleContext";
import { previewScheduleLeave } from "../../../services/schedulePhasesService";
import { cn } from "../../../lib/utils";
import { ResourceAvatar } from "./ResourceAvatar";

const CAPACITY_VARIANT = {
  "Over-allocated": "danger",
  "Near Capacity": "warning",
  Balanced: "success",
  "Under-utilized": "info",
};

function dateInputValue(date) {
  const value = new Date(date);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

export function ResourceProfileModal({ capacity, phases, open, onOpenChange, onSelectTask, onApplyLeave }) {
  const { settings } = useWorkCalendar();
  const { role } = useRole();
  const isPM = role === ROLES.PM;
  const [leaveType, setLeaveType] = useState(capacity?.leaveType ?? "full-day");
  const [customHours, setCustomHours] = useState(String(capacity?.leaveHours ?? 8));
  const [leaveDate, setLeaveDate] = useState(dateInputValue(capacity?.leaveDate ?? TODAY));
  const [submitError, setSubmitError] = useState("");
  const [leavePreview, setLeavePreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [taskActions, setTaskActions] = useState({});

  const ratioPct = capacity ? Math.round((capacity.plannedHours / capacity.availableHours) * 100) : 0;
  const myTasks = useMemo(
    () => (capacity ? flattenTasks(phases ?? []).filter((task) => taskAssigneeIds(task).includes(capacity.memberId)) : []),
    [capacity, phases]
  );

  useEffect(() => {
    if (!capacity) return;
    setLeaveType(capacity.leaveType ?? "full-day");
    setCustomHours(String(capacity.leaveHours ?? settings.hoursPerDay));
    setLeaveDate(dateInputValue(capacity.leaveDate ?? TODAY));
  }, [capacity, settings.hoursPerDay]);

  const selectedLeaveDate = useMemo(() => new Date(`${leaveDate}T12:00:00`), [leaveDate]);
  const selectedDateLabel = useMemo(() => selectedLeaveDate.toLocaleDateString(undefined, {
    weekday: "long", month: "long", day: "numeric", year: "numeric",
  }), [selectedLeaveDate]);
  const selectedDateIsWorkday = settings.workdays.includes(selectedLeaveDate.getDay());

  useEffect(() => {
    let cancelled = false;
    if (!capacity || !open || !leaveDate) {
      setLeavePreview(null);
      return undefined;
    }
    setSubmitError("");
    setPreviewLoading(true);
    previewScheduleLeave(capacity.projectId, {
      memberId: capacity.memberId,
      leaveDate: selectedLeaveDate.toISOString(),
      leaveType,
      ...(leaveType === "custom" ? { customHours: Number(customHours) } : {}),
    }).then((result) => {
      if (cancelled) return;
      setLeavePreview(result);
      setTaskActions((current) => Object.fromEntries((result.taskPlans ?? []).map((plan) => {
        const old = current[plan.taskId];
        const action = old?.action && (old.action !== "reassign" || plan.candidates?.some((item) => item.id === old.replacementMemberId)) ? old.action : plan.recommendedAction;
        const replacementMemberId = old?.replacementMemberId && plan.candidates?.some((item) => item.id === old.replacementMemberId) ? old.replacementMemberId : plan.replacement?.id ?? plan.candidates?.[0]?.id ?? "";
        return [plan.taskId, { action, replacementMemberId }];
      })));
    }).catch((error) => {
      if (!cancelled) {
        setLeavePreview(null);
        setSubmitError(error.message || "Could not check the schedule. Try again.");
      }
    }).finally(() => {
      if (!cancelled) setPreviewLoading(false);
    });
    return () => { cancelled = true; };
  }, [capacity, open, leaveDate, leaveType, customHours, selectedLeaveDate]);

  const handleApply = async () => {
    const hoursValid = leaveType !== "custom"
      || (Number.isFinite(Number(customHours)) && Number(customHours) > 0 && Number(customHours) <= settings.hoursPerDay);
    if (saving || !hoursValid) return;
    setSubmitError("");
    setSaving(true);
    try {
      const result = await onApplyLeave?.({
        leaveType,
        customHours: Number(customHours),
        leaveDate: selectedLeaveDate,
        taskActions: isPM ? Object.entries(taskActions).map(([taskId, action]) => ({
          taskId,
          action: action.action,
          ...(action.action === "reassign" && action.replacementMemberId ? { replacementMemberId: action.replacementMemberId } : {}),
        })) : undefined,
      });
      if (result) onOpenChange(false);
    } catch (error) {
      setSubmitError(error?.message || "Could not save leave. Try again.");
    } finally {
      setSaving(false);
    }
  };

  if (!capacity) return null;

  const customHoursValid = Number.isFinite(Number(customHours)) && Number(customHours) > 0 && Number(customHours) <= settings.hoursPerDay;
  const saveDisabled = !onApplyLeave || previewLoading || saving || !leavePreview || !leaveDate || (leaveType === "custom" && !customHoursValid);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="grid-cols-1 w-[calc(100vw-2rem)] max-h-[90vh] max-w-xl overflow-x-hidden overflow-y-auto">
        <DialogHeader className="min-w-0 pr-8">
          <div className="flex items-center gap-3">
            <ResourceAvatar member={capacity} avatarClassName="h-11 w-11" />
            <div>
              <DialogTitle>{capacity.name}</DialogTitle>
              <DialogDescription>{capacity.role}</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="min-w-0 space-y-4">
          <div className="min-w-0">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 p-3 text-sm">
              <span className="min-w-0 text-muted-foreground">{capacity.plannedHours}h planned / {capacity.availableHours}h available</span>
              <Badge className="shrink-0" variant={CAPACITY_VARIANT[capacity.status] ?? "outline"}>{capacity.status}</Badge>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div className={cn("h-full rounded-full", ratioPct > 100 ? "bg-status-dropped-fg" : ratioPct >= 85 ? "bg-status-atrisk-fg" : "bg-status-confirmed-fg")} style={{ width: `${Math.min(ratioPct, 100)}%` }} />
            </div>
          </div>

          <section className="min-w-0 space-y-4 rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5">
            <div>
              <h3 className="text-base font-semibold text-foreground">Plan time off</h3>
              <p className="mt-1 text-sm text-muted-foreground">Choose a date and duration. We’ll check the schedule before saving.</p>
            </div>

            <fieldset>
              <legend className="mb-2 text-sm font-medium text-foreground">How much time?</legend>
              <div className="grid min-w-0 gap-2.5 sm:grid-cols-3">
                {[
                  { value: "full-day", label: "Full day", detail: `${settings.hoursPerDay} hours`, icon: Sun },
                  { value: "half-day", label: "Half day", detail: `${settings.hoursPerDay / 2} hours`, icon: Clock3 },
                  { value: "custom", label: "Custom", detail: "Choose hours", icon: Check },
                ].map(({ value, label, detail, icon: Icon }) => {
                  const active = leaveType === value;
                  return <button key={value} type="button" aria-pressed={active} onClick={() => setLeaveType(value)} className={cn("flex min-h-[68px] min-w-0 items-center gap-2 rounded-xl border px-2.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-3 sm:px-3", active ? "border-primary bg-primary/5 ring-1 ring-primary/20" : "border-border bg-background hover:border-primary/40 hover:bg-muted/30")}>
                    <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg sm:h-9 sm:w-9", active ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}><Icon className="h-4 w-4" /></span>
                    <span className="min-w-0"><span className="block text-sm font-semibold text-foreground">{label}</span><span className="mt-0.5 block truncate text-xs text-muted-foreground">{detail}</span></span>
                  </button>;
                })}
              </div>
            </fieldset>

            <div className={cn("grid min-w-0 gap-3", leaveType === "custom" && "sm:grid-cols-2")}>
              <div>
                <label htmlFor="leave-date" className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-foreground"><CalendarDays className="h-4 w-4 text-muted-foreground" />Leave date</label>
                <Input id="leave-date" className="min-w-0 w-full" type="date" value={leaveDate} onChange={(event) => setLeaveDate(event.target.value)} />
                <p className="mt-1.5 text-xs text-muted-foreground">{selectedDateLabel}</p>
              </div>
              {leaveType === "custom" && <div>
                <label htmlFor="custom-leave-hours" className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-foreground"><Clock3 className="h-4 w-4 text-muted-foreground" />Hours away</label>
                <Input id="custom-leave-hours" className="min-w-0 w-full" type="number" min="0.5" max={settings.hoursPerDay} step="0.5" value={customHours} onChange={(event) => setCustomHours(event.target.value)} placeholder="Enter hours" aria-invalid={!customHoursValid} />
                <p className="mt-1.5 text-xs text-muted-foreground">Enter up to {settings.hoursPerDay} working hours.</p>
              </div>}
            </div>

            <section aria-live="polite" className="min-w-0 rounded-xl border border-border bg-muted/20 p-3.5 sm:p-4">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  {previewLoading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CalendarDays className="h-4 w-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground">Schedule impact</p>
                  {previewLoading ? <p className="mt-1 text-sm text-muted-foreground">Checking assigned tasks and teammate availability…</p> : leavePreview ? <>
                    <p className="mt-1 text-sm text-muted-foreground">{leavePreview.leaveHours} working hours away · {leavePreview.affectedTaskCount} unfinished {leavePreview.affectedTaskCount === 1 ? "task" : "tasks"} affected</p>
                    {!selectedDateIsWorkday && <p className="mt-2 flex items-start gap-2 text-sm text-amber-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />This date is not a project workday, so task dates will not move.</p>}
                  </> : <p className="mt-1 text-sm text-muted-foreground">Schedule impact preview is unavailable.</p>}
                </div>
              </div>

              {leavePreview && !previewLoading && leavePreview.taskPlans?.length === 0 && <div className="mt-3 rounded-lg border border-border bg-background p-3">
                <p className="text-sm font-medium text-foreground">No tasks overlap this date</p>
                <p className="mt-1 text-sm text-muted-foreground">Only unfinished tasks assigned to {capacity.name} and scheduled on {selectedDateLabel} are included. Tasks starting later won’t be changed by this leave.</p>
              </div>}

              {leavePreview?.taskPlans?.length > 0 && <div className="mt-4 space-y-3">
                <div>
                  <p className="text-sm font-semibold text-foreground">Choose what happens to each task</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">Completed tasks are never changed.</p>
                </div>
                <ul className="min-w-0 space-y-2.5">
                  {leavePreview.taskPlans.map((plan) => {
                    const selectedAction = taskActions[plan.taskId] ?? { action: plan.recommendedAction, replacementMemberId: plan.replacement?.id ?? "" };
                    const candidates = plan.candidates ?? [];
                    const selectedCandidate = candidates.find((candidate) => candidate.id === selectedAction.replacementMemberId);
                    return <li key={plan.taskId} className="min-w-0 rounded-lg border border-border bg-background p-3 sm:p-3.5">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                          <p className="font-medium text-foreground">{plan.taskName}</p>
                          <p className="mt-1 text-xs text-muted-foreground">{new Date(plan.start).toLocaleDateString()} – {new Date(plan.end).toLocaleDateString()} · {Math.round(plan.remainingMinutes / 60 * 10) / 10}h remaining</p>
                        </div>
                        <Badge variant={selectedAction.action === "reassign" ? "success" : "warning"} className="w-fit">{selectedAction.action === "reassign" ? "Reassign" : "Reschedule"}</Badge>
                      </div>
                      {isPM ? <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <div>
                          <label htmlFor={`leave-action-${plan.taskId}`} className="mb-1 block text-xs font-medium text-foreground">Task action</label>
                          <select id={`leave-action-${plan.taskId}`} value={selectedAction.action} onChange={(event) => setTaskActions((current) => ({ ...current, [plan.taskId]: { ...selectedAction, action: event.target.value } }))} className="h-10 min-w-0 w-full rounded-lg border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring">
                            <option value="reschedule">Move the schedule</option>
                            <option value="reassign" disabled={!candidates.length}>Assign a backup{!candidates.length ? " (none available)" : ""}</option>
                          </select>
                        </div>
                        {selectedAction.action === "reassign" && <div>
                          <label htmlFor={`leave-backup-${plan.taskId}`} className="mb-1 flex items-center gap-1 text-xs font-medium text-foreground"><Users className="h-3.5 w-3.5" />Available teammate</label>
                          <select id={`leave-backup-${plan.taskId}`} value={selectedAction.replacementMemberId} onChange={(event) => setTaskActions((current) => ({ ...current, [plan.taskId]: { ...selectedAction, replacementMemberId: event.target.value } }))} className="h-10 min-w-0 w-full rounded-lg border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring">
                            {candidates.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name} · {candidate.role} · {Math.round(candidate.availableMinutes / 60)}h available</option>)}
                          </select>
                          {selectedCandidate && <p className="mt-1 text-xs text-muted-foreground">Current workload: {Math.round(selectedCandidate.workload / 60)}h</p>}
                        </div>}
                      </div> : <p className="mt-3 flex items-center gap-1.5 text-sm text-muted-foreground"><ArrowRight className="h-4 w-4" />{selectedAction.action === "reassign" ? `Recommended backup: ${plan.replacement?.name ?? "available teammate"}` : `Recommended: move the schedule by ${leavePreview.leaveHours}h`}</p>}
                      {isPM && selectedAction.action === "reschedule" && <p className="mt-2 text-xs text-muted-foreground">Unfinished work moves according to the project’s working days and hours.</p>}
                      {isPM && !candidates.length && <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-700"><AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />No backup is available. A backup must have the same role, belong to this project, and have enough capacity during these task dates.</p>}
                    </li>;
                  })}
                </ul>
              </div>}
            </section>

            {submitError && <p role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{submitError}</p>}
            {capacity.offToday && <Badge variant="outline" className="w-fit">{getLeaveLabel(capacity.leaveType ?? "full-day", capacity.leaveHours)} leave active</Badge>}

            <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="button" onClick={handleApply} disabled={saveDisabled}>
                {saving && <LoaderCircle className="h-4 w-4 animate-spin" />}
                {saving ? "Saving…" : "Save leave"}
              </Button>
            </div>
          </section>

          <section className="min-w-0">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Scheduled tasks ({myTasks.length})</h3>
            {myTasks.length === 0 ? <p className="text-sm text-muted-foreground">No scheduled tasks for this person.</p> : <ul className="space-y-1.5">
              {myTasks.map((task) => <li key={task.id}>
                <button type="button" onClick={() => onSelectTask?.(task)} className="flex min-w-0 w-full items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-left text-sm transition-colors hover:border-primary/40 hover:bg-primary/5">
                  <span className="min-w-0 truncate text-foreground">{task.name}</span>
                  <Badge variant={statusBadgeVariant(task)} className="shrink-0 text-[10px]">{statusLabel(task)}</Badge>
                </button>
              </li>)}
            </ul>}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
