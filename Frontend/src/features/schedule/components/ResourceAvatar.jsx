import { Avatar, AvatarFallback } from "../../../components/ui/avatar";
import { cn } from "../../../lib/utils";

const ROLE_STYLES = [
  { match: /project manager|product manager/i, color: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300" },
  { match: /business analyst|analyst/i, color: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300" },
  { match: /backend|back-end|server/i, color: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300" },
  { match: /frontend|front-end|web developer/i, color: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300" },
  { match: /mobile|ios|android/i, color: "bg-cyan-100 text-cyan-700 dark:bg-cyan-950 dark:text-cyan-300" },
  { match: /qa|quality|test engineer/i, color: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300" },
  { match: /ux|ui|design/i, color: "bg-pink-100 text-pink-700 dark:bg-pink-950 dark:text-pink-300" },
  { match: /devops|cloud|infrastructure/i, color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" },
  { match: /data|database/i, color: "bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300" },
];

function initials(name = "") {
  return name.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "?";
}

export function ResourceAvatar({ member, className, avatarClassName }) {
  const name = member?.name ?? "Unassigned";
  const role = member?.jobTitle ?? member?.role ?? "Team member";
  const style = ROLE_STYLES.find((item) => item.match.test(role)) ?? {
    color: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  };

  return (
    <span className={cn("relative inline-flex shrink-0", className)} title={`${name} · ${role}`}>
      <Avatar className={cn("h-8 w-8 border border-border", style.color, avatarClassName)}>
        <AvatarFallback className={style.color}>{initials(name)}</AvatarFallback>
      </Avatar>
    </span>
  );
}
