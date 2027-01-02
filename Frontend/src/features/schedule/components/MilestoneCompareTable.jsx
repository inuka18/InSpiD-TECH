import { Diamond, CheckCircle2, Clock, AlertTriangle, LoaderCircle } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "../../../components/ui/card";
import { Badge } from "../../../components/ui/badge";
import { TODAY, startOfDay, varianceDays, isLate, isAtRisk, formatShortDate } from "../lib/scheduleUtils";
import { cn } from "../../../lib/utils";

function StatusIcon({ task }) {
  if (task.status === "done") return <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />;
  if (isAtRisk(task)) return <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-500" />;
  return <Clock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />;
}

export function MilestoneCompareTable({ tasks = [], milestones = [], isPM = false, onUpdateMilestone, updatingMilestoneId }) {
  const taskRows = tasks.filter((task) => task.milestone).map((task) => ({ ...task, rowType: "task", milestoneType: "Task" }));
  const dateRows = milestones.map((milestone) => ({
    ...milestone,
    id: milestone.milestoneId,
    rowType: "date",
    milestoneType: milestone.kind === "project" ? "Project" : milestone.kind === "requirement" ? "Requirement" : "Manual",
    end: milestone.date,
    status: milestone.completed ? "done" : "not-started",
    progress: milestone.completed ? 100 : 0,
  }));
  const rows = [...taskRows, ...dateRows].sort((a, b) => new Date(a.end) - new Date(b.end));
  const atRisk = taskRows.filter(isAtRisk).length;
  const onTrack = rows.length - atRisk;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2"><Diamond className="h-4 w-4 text-primary" /><CardTitle className="text-base">Milestone Tracker — Dates and Status</CardTitle></div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">{onTrack} on track</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700 dark:bg-red-900/30 dark:text-red-400">{atRisk} at risk</span>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-separate border-spacing-0 text-xs">
            <thead><tr className="bg-muted/40">
              {["", "Milestone", "Type", "Original Date", "Milestone Date", "Variance", "Progress", "Status"].map((heading, index) => (
                <th key={index} className="whitespace-nowrap border-b border-border px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{heading}</th>
              ))}
            </tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={8} className="px-4 py-10 text-center text-sm text-muted-foreground">No milestones.</td></tr>}
              {rows.map((row, index) => {
                const standalone = row.rowType === "date";
                const overdue = standalone && !row.completed && startOfDay(row.end) < startOfDay(TODAY);
                const late = !standalone && isLate(row);
                const variance = standalone ? null : varianceDays(row);
                const statusText = standalone ? (row.completed ? "Complete" : overdue ? "Overdue" : row.kind === "manual" ? "Planned" : "Forecast") : row.status === "done" ? "Done" : row.status === "review" ? "Review" : row.status === "in-progress" ? "In Progress" : "Not Started";
                return (
                  <tr key={standalone ? row.milestoneId : row.id} className={index % 2 === 0 ? "bg-card" : "bg-muted/10"}>
                    <td className="border-b border-border/40 px-3 py-2.5">{standalone ? <Diamond className={`h-3.5 w-3.5 ${row.completed ? "fill-emerald-400 text-emerald-700" : overdue ? "fill-red-400 text-red-700" : "fill-amber-400 text-amber-700"}`} /> : <StatusIcon task={row} />}</td>
                    <td className="max-w-[220px] border-b border-border/40 px-3 py-2.5"><span className="block truncate font-semibold text-foreground" title={row.name}>{row.name}</span></td>
                    <td className="border-b border-border/40 px-3 py-2.5 whitespace-nowrap text-muted-foreground">{standalone ? row.milestoneType : row.phaseName || "Task"}</td>
                    <td className="border-b border-border/40 px-3 py-2.5 whitespace-nowrap text-muted-foreground">{standalone ? "—" : formatShortDate(row.baselineEnd)}</td>
                    <td className={cn("border-b border-border/40 px-3 py-2.5 whitespace-nowrap font-semibold", late ? "text-red-600 dark:text-red-400" : "text-foreground")}>{formatShortDate(row.end)}</td>
                    <td className="border-b border-border/40 px-3 py-2.5 whitespace-nowrap">
                      {standalone || variance === 0 ? <span className="text-muted-foreground">—</span> : variance > 0 ? <span className="inline-flex items-center gap-1 font-bold text-red-600 dark:text-red-400"><AlertTriangle className="h-3 w-3" />+{variance}d late</span> : <span className="font-bold text-emerald-600 dark:text-emerald-400">{Math.abs(variance)}d early</span>}
                    </td>
                    <td className="border-b border-border/40 px-3 py-2.5 whitespace-nowrap"><div className="flex items-center gap-2"><div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted"><div className={cn("h-full rounded-full", row.completed || row.status === "done" ? "bg-emerald-500" : overdue || late ? "bg-red-500" : "bg-primary")} style={{ width: `${row.progress ?? 0}%` }} /></div><span className="text-muted-foreground">{row.progress ?? 0}%</span></div></td>
                    <td className="border-b border-border/40 px-3 py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <Badge variant={row.completed || row.status === "done" ? "success" : overdue || late ? "danger" : "outline"} className="text-[9px]">{statusText}</Badge>
                        {standalone && row.kind === "manual" && isPM && <button type="button" disabled={updatingMilestoneId === row.milestoneId} onClick={() => onUpdateMilestone?.(row, !row.completed)} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[10px] font-medium text-foreground hover:border-primary/50 hover:text-primary disabled:opacity-60" aria-label={`${row.completed ? "Reopen" : "Mark complete"} ${row.name}`}>
                          {updatingMilestoneId === row.milestoneId ? <LoaderCircle className="h-3 w-3 animate-spin" /> : null}{row.completed ? "Reopen" : "Update status"}
                        </button>}
                      </div>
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
