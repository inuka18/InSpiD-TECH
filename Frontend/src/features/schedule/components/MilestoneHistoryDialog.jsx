import { useEffect, useState } from "react";
import { CalendarDays, Trash2 } from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { formatShortDate } from "../lib/scheduleUtils";

export function MilestoneHistoryDialog({ milestone, open, onOpenChange, canEdit = false, canEditStatus = false, onSaveDate, onRemove, onUpdateStatus }) {
  const [date, setDate] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setDate(milestone?.date ? new Date(milestone.date).toISOString().slice(0, 10) : "");
    setConfirmRemove(false);
    setError("");
  }, [milestone, open]);

  const save = async () => {
    setBusy(true); setError("");
    try {
      const ok = await onSaveDate?.(milestone, date);
      if (ok !== false) onOpenChange(false);
    } catch (cause) { setError(cause.message || "Could not update milestone date."); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    setBusy(true); setError("");
    try {
      await onRemove?.(milestone);
      onOpenChange(false);
    } catch (cause) { setError(cause.message || "Could not remove milestone."); }
    finally { setBusy(false); }
  };

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-w-md">
      <DialogHeader>
        <DialogTitle>{milestone?.name ?? "Milestone history"}</DialogTitle>
        <DialogDescription>Date history and milestone actions</DialogDescription>
      </DialogHeader>
      {milestone && <div className="space-y-4">
        <div className="rounded-lg border border-border bg-muted/30 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Current date</p>
          <p className="mt-1 flex items-center gap-2 text-sm font-medium"><CalendarDays className="h-4 w-4 text-primary" />{formatShortDate(milestone.date)}{milestone.completed ? " · Complete" : ""}</p>
          {canEditStatus && <div className="mt-3 flex items-center justify-between border-t border-border pt-3"><span className="text-xs text-muted-foreground">Milestone status</span><Button size="sm" variant={milestone.completed ? "outline" : "default"} disabled={busy} onClick={async () => { setBusy(true); setError(""); try { await onUpdateStatus?.(milestone, !milestone.completed); } catch (cause) { setError(cause.message || "Could not update milestone status."); } finally { setBusy(false); } }}>{milestone.completed ? "Reopen" : "Mark complete"}</Button></div>}
        </div>
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Previous dates</p>
          {(milestone.dateHistory ?? []).length ? <ol className="space-y-1.5">{milestone.dateHistory.map((entry, index) => <li key={`${entry.date}-${index}`} className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm"><span>{formatShortDate(entry.date)}</span><span className="text-xs text-muted-foreground">Previous date</span></li>)}</ol> : <p className="rounded-md border border-dashed border-border px-3 py-2 text-sm text-muted-foreground">No previous date changes.</p>}
        </div>
        {canEdit && <div className="space-y-3 border-t border-border pt-3">
          <label className="block text-xs font-medium">Edit date<input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-sm" /></label>
          {confirmRemove ? <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3"><p className="text-sm font-medium">Remove “{milestone.name}”?</p><p className="mt-1 text-xs text-muted-foreground">This action cannot be undone.</p><div className="mt-3 flex justify-end gap-2"><Button size="sm" variant="outline" onClick={() => setConfirmRemove(false)} disabled={busy}>Cancel</Button><Button size="sm" variant="destructive" onClick={remove} disabled={busy}>{busy ? "Removing…" : "Remove milestone"}</Button></div></div> : <div className="flex justify-between"><Button size="sm" variant="destructive" onClick={() => setConfirmRemove(true)}><Trash2 />Remove</Button><Button size="sm" onClick={save} disabled={!date || busy}>{busy ? "Saving…" : "Save date"}</Button></div>}
        </div>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>}
    </DialogContent>
  </Dialog>;
}
