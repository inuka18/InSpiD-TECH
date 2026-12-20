import { Flag } from "lucide-react";
import { Avatar, AvatarFallback } from "../../../components/ui/avatar";
import { Badge } from "../../../components/ui/badge";
import { getTeamMemberById } from "../../../data/mockTeam";
import { causeStyle, taskAssigneeIds } from "../../../lib/taskStatus";
import { cn } from "../../../lib/utils";
import { ResourceAvatar } from "../../../components/common/ResourceAvatar";

// One card on the Kanban board. `draggable` is decided by the caller
// (PM, or the current Team Member persona is the assignee), everyone
// can still click a card open to view it, draggable or not.
export function KanbanTaskCard({ task, team = [], draggable, isDragging, onClick, onDragStart, onDragEnd }) {
  const assignees = taskAssigneeIds(task)
    .map((id) => team.find((member) => String(member.id) === String(id)) ?? getTeamMemberById(id))
    .filter(Boolean);
  const cause = task.cause ? causeStyle(task.cause.type) : null;

  return (
    <button
      type="button"
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onClick}
      className={cn(
        "flex w-full flex-col gap-2 rounded-lg border border-border bg-card p-3 text-left shadow-sm transition-colors hover:border-primary/40 hover:bg-primary/5",
        draggable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
        isDragging && "opacity-40"
      )}
    >
      <p className="line-clamp-2 text-sm font-medium text-foreground">{task.name}</p>

      <div className="flex flex-wrap items-center gap-1.5">
        {task.critical && (
          <span title="Critical path" className="flex shrink-0 items-center">
            <Flag className="h-3 w-3 text-status-dropped-fg" />
          </span>
        )}
        {typeof task.storyPoints === "number" && task.storyPoints > 0 && (
          <Badge variant="outline" className="shrink-0 text-[10px]">
            {task.storyPoints} pts
          </Badge>
        )}
        {cause && (
          <Badge variant={cause.badgeVariant} className="shrink-0 text-[10px]">
            {cause.label}
          </Badge>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-mono text-[10px] text-muted-foreground">{task.id}</span>
        <div className="flex min-w-0 items-center gap-1.5" title={assignees.map((person) => person.name).join(", ") || "Unassigned"}>
          <div className="flex shrink-0 items-center -space-x-2">
            {assignees.slice(0, 2).map((person) => <ResourceAvatar key={person.id} member={person} className="z-10" avatarClassName="h-6 w-6 border-2 border-card text-[8px]" />)}
            {assignees.length > 2 && <span className="z-20 flex h-5 w-5 items-center justify-center rounded-full border-2 border-card bg-muted text-[8px] font-semibold text-muted-foreground">+{assignees.length - 2}</span>}
            {assignees.length === 0 && <Avatar className="h-6 w-6 border-2 border-card text-[8px]"><AvatarFallback className="bg-muted text-muted-foreground">?</AvatarFallback></Avatar>}
          </div>
          <span className="min-w-0 truncate text-[10px] text-muted-foreground">{assignees.map((person) => person.name).join(", ") || "Unassigned"}</span>
        </div>
      </div>
    </button>
  );
}
