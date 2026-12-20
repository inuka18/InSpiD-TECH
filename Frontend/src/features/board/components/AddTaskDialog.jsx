import { useState } from "react";
import { Plus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
  DialogClose,
} from "../../../components/ui/dialog";
import { Button } from "../../../components/ui/button";
import { Input } from "../../../components/ui/input";
import { Label } from "../../../components/ui/label";
import { Textarea } from "../../../components/ui/textarea";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "../../../components/ui/select";

const STATUS_OPTIONS = [
  { value: "not-started", label: "Backlog" },
  { value: "in-progress", label: "In Progress" },
  { value: "review", label: "Review" },
  { value: "done", label: "Done" },
];

// PM-only creation form for a task that is shared with Schedule.
function parseIds(value) {
  return [...new Set(String(value ?? "").split(/[\s,;]+/).map((id) => id.trim()).filter(Boolean))];
}

export function AddTaskDialog({ team, tasks = [], requirements = [], defaultStatus = "not-started", onCreate }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const emptyForm = () => ({ title: "", description: "", assigneeId: "", storyPoints: "", status: defaultStatus, requirementId: "", dependencies: [], dependencyText: "", dependencyChoice: "", successorIds: [], successorText: "", successorChoice: "" });
  const [form, setForm] = useState(emptyForm);

  const handleOpenChange = (next) => {
    setOpen(next);
    if (next) { setForm(emptyForm()); setError(""); }
  };

  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setError("");
    try {
      await onCreate({
        ...form,
        storyPoints: form.storyPoints ? Number(form.storyPoints) : 0,
        requirementId: form.requirementId.trim(),
        dependencies: [...new Set([...form.dependencies, ...parseIds(form.dependencyText)])],
        successorIds: [...new Set([...form.successorIds, ...parseIds(form.successorText)])],
      });
      setOpen(false);
    } catch (createError) {
      setError(createError.message || "Could not create task.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" />
          Add Task
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add a task</DialogTitle>
          <DialogDescription>
            Creates a shared task that appears on the board and in the project schedule.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="task-title">Title</Label>
            <Input id="task-title" placeholder="e.g. Add CSV export to admin console" value={form.title} onChange={set("title")} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="task-desc">Description</Label>
            <Textarea id="task-desc" rows={3} placeholder="What needs to happen for this to be done?" value={form.description} onChange={set("description")} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Assignee</Label>
              <Select value={form.assigneeId} onValueChange={(v) => setForm((prev) => ({ ...prev, assigneeId: v }))}>
                <SelectTrigger>
                  <SelectValue placeholder="Unassigned" />
                </SelectTrigger>
                <SelectContent>
                  {team.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-points">Story Points</Label>
              <Input id="task-points" type="number" min="0" placeholder="e.g. 5" value={form.storyPoints} onChange={set("storyPoints")} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Column</Label>
            <Select value={form.status} onValueChange={(v) => setForm((prev) => ({ ...prev, status: v }))}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="board-task-requirement">Requirement ID</Label>
            <select aria-label="Choose existing requirement" value={requirements.some((item) => item.id === form.requirementId) ? form.requirementId : ""} onChange={(event) => setForm((previous) => ({ ...previous, requirementId: event.target.value }))} className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"><option value="">Select an existing requirement…</option>{requirements.map((requirement) => <option key={requirement.id} value={requirement.id}>{requirement.id} · {requirement.title}</option>)}</select>
            <Input id="board-task-requirement" value={form.requirementId} onChange={set("requirementId")} placeholder="Or type a requirement ID" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="board-task-predecessors">Predecessors</Label>
            <p className="text-xs text-muted-foreground">Tasks that must finish before this task starts.</p>
            <div className="flex gap-2"><select id="board-task-predecessors" value={form.dependencyChoice} onChange={set("dependencyChoice")} className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm"><option value="">Choose existing task…</option>{tasks.map((task) => <option key={task.id} value={task.id}>{task.id} · {task.name}</option>)}</select><Button type="button" variant="outline" onClick={() => { setForm((previous) => ({ ...previous, dependencies: [...new Set([...previous.dependencies, form.dependencyChoice])], dependencyChoice: "" })); }} disabled={!form.dependencyChoice}>Add</Button></div>
            <div className="flex gap-2"><Input aria-label="Type predecessor task ID" value={form.dependencyText} onChange={set("dependencyText")} placeholder="Or type a task ID" /><Button type="button" variant="outline" onClick={() => { const id = form.dependencyText.trim(); if (id) setForm((previous) => ({ ...previous, dependencies: [...new Set([...previous.dependencies, id])], dependencyText: "" })); }} disabled={!form.dependencyText.trim()}>Add ID</Button></div>
            {form.dependencies.length > 0 && <div className="flex flex-wrap gap-1.5">{form.dependencies.map((id) => <button key={id} type="button" onClick={() => setForm((previous) => ({ ...previous, dependencies: previous.dependencies.filter((value) => value !== id) }))} className="rounded-full bg-primary/10 px-2.5 py-1 text-xs text-primary">{id} ×</button>)}</div>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="board-task-successors">Successors</Label>
            <p className="text-xs text-muted-foreground">These tasks will depend on the task you are creating.</p>
            <div className="flex gap-2"><select id="board-task-successors" value={form.successorChoice} onChange={set("successorChoice")} className="h-9 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-sm"><option value="">Choose existing task…</option>{tasks.map((task) => <option key={task.id} value={task.id}>{task.id} · {task.name}</option>)}</select><Button type="button" variant="outline" onClick={() => { setForm((previous) => ({ ...previous, successorIds: [...new Set([...previous.successorIds, form.successorChoice])], successorChoice: "" })); }} disabled={!form.successorChoice}>Add</Button></div>
            <div className="flex gap-2"><Input aria-label="Type successor task ID" value={form.successorText} onChange={set("successorText")} placeholder="Or type a task ID" /><Button type="button" variant="outline" onClick={() => { const id = form.successorText.trim(); if (id) setForm((previous) => ({ ...previous, successorIds: [...new Set([...previous.successorIds, id])], successorText: "" })); }} disabled={!form.successorText.trim()}>Add ID</Button></div>
            {form.successorIds.length > 0 && <div className="flex flex-wrap gap-1.5">{form.successorIds.map((id) => <button key={id} type="button" onClick={() => setForm((previous) => ({ ...previous, successorIds: previous.successorIds.filter((value) => value !== id) }))} className="rounded-full bg-primary/10 px-2.5 py-1 text-xs text-primary">{id} ×</button>)}</div>}
          </div>

          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit">Create Task</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
