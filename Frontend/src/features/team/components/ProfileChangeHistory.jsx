import { useEffect, useState } from "react";
import { History } from "lucide-react";
import { fetchProfileChanges } from "../../../services/teamService";

function describeChanges(previousSkills = [], updatedSkills = []) {
  const previous = new Map(previousSkills.map((skill) => [skill.name.toLocaleLowerCase(), skill]));
  const updated = new Map(updatedSkills.map((skill) => [skill.name.toLocaleLowerCase(), skill]));
  return {
    added: updatedSkills.filter((skill) => !previous.has(skill.name.toLocaleLowerCase())),
    removed: previousSkills.filter((skill) => !updated.has(skill.name.toLocaleLowerCase())),
    changed: updatedSkills.flatMap((skill) => {
      const oldSkill = previous.get(skill.name.toLocaleLowerCase());
      return oldSkill && oldSkill.experienceLevel !== skill.experienceLevel
        ? [{ ...skill, previousLevel: oldSkill.experienceLevel }]
        : [];
    }),
  };
}

function ChangeGroup({ title, skills, tone }) {
  if (skills.length === 0) return null;
  const tones = {
    added: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200",
    removed: "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200",
    changed: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200",
  };
  const headingTones = {
    added: "text-emerald-700 dark:text-emerald-300",
    removed: "text-rose-700 dark:text-rose-300",
    changed: "text-amber-700 dark:text-amber-300",
  };
  return (
    <div>
      <p className={`mb-1.5 text-xs font-semibold ${headingTones[tone]}`}>{title}</p>
      <div className="flex flex-wrap gap-1.5">
        {skills.map((skill) => (
          <span key={skill.name.toLowerCase()} className={`rounded-full border px-2.5 py-1 text-xs ${tones[tone]}`}>
            {tone === "changed" ? `${skill.name}: ${skill.previousLevel} → ${skill.experienceLevel}` : `${skill.name} · ${skill.experienceLevel}`}
          </span>
        ))}
      </div>
    </div>
  );
}

function SkillList({ title, skills }) {
  return (
    <div className="rounded-md bg-muted/40 p-3">
      <p className="text-xs font-semibold text-foreground">{title}</p>
      <p className="mt-1.5 text-sm text-muted-foreground">
        {skills.length ? skills.map((skill) => `${skill.name} · ${skill.experienceLevel}`).join(", ") : "No skills"}
      </p>
    </div>
  );
}

export function ProfileChangeHistory({ projectId }) {
  const [result, setResult] = useState({ items: [], page: 1, pages: 1, total: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => setPage(1), [projectId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    fetchProfileChanges(projectId, { page }).then((data) => {
      if (!cancelled) setResult(data);
    }).catch((err) => {
      if (!cancelled) setError(err.message || "Could not load profile changes.");
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [projectId, page]);

  return (
    <section className="mt-10 border-t border-border pt-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary"><History className="h-4 w-4" /></span>
            <h3 className="text-lg font-semibold tracking-tight">Skill change history</h3>
          </div>
        </div>
        {!loading && !error && result.total > 0 && <span className="rounded-full border border-primary/15 bg-primary/5 px-3 py-1.5 text-xs font-semibold text-primary">{result.total} update{result.total === 1 ? "" : "s"}</span>}
      </div>
      {loading && <p className="mt-4 text-sm text-muted-foreground">Loading changes...</p>}
      {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
      {!loading && !error && result.items.length === 0 && <p className="mt-4 text-sm text-muted-foreground">No skill changes recorded for this project.</p>}
      <div className="space-y-3">
        {result.items.map((change, index) => {
          const summary = describeChanges(change.previousSkills, change.updatedSkills);
          return (
            <article key={`${change.memberId}-${change.changedAt}-${index}`} className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/20 px-4 py-3 sm:px-5">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-primary/15 bg-primary/10 text-xs font-bold text-primary">
                    {change.memberName?.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "?"}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{change.memberName}</p>
                    <time className="text-xs text-muted-foreground" dateTime={change.changedAt}>
                      {new Date(change.changedAt).toLocaleDateString()} at {new Date(change.changedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                    </time>
                  </div>
                </div>
                <span className="rounded-full border border-primary/15 bg-background px-2.5 py-1 text-xs font-medium text-primary">Skill update</span>
              </div>
              {(summary.added.length || summary.removed.length || summary.changed.length) ? (
                <div className="space-y-3 px-4 py-4 sm:px-5">
                  <ChangeGroup title="Added" skills={summary.added} tone="added" />
                  <ChangeGroup title="Removed" skills={summary.removed} tone="removed" />
                  <ChangeGroup title="Experience level changed" skills={summary.changed} tone="changed" />
                </div>
              ) : <p className="px-4 py-4 text-sm text-muted-foreground">No skill differences recorded.</p>}
              <details className="border-t border-border px-4 py-3 sm:px-5">
                <summary className="cursor-pointer text-sm font-semibold text-primary">View previous and updated skills</summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <SkillList title="Previous skills" skills={change.previousSkills} />
                  <SkillList title="Updated skills" skills={change.updatedSkills} />
                </div>
              </details>
            </article>
          );
        })}
      </div>
      {!loading && !error && result.pages > 1 && (
        <div className="mt-4 flex items-center justify-between text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)} className="rounded-md border border-border px-3 py-1.5 disabled:opacity-50">Previous</button>
          <span className="text-muted-foreground">Page {page} of {result.pages}</span>
          <button type="button" disabled={page >= result.pages} onClick={() => setPage((current) => current + 1)} className="rounded-md border border-border px-3 py-1.5 disabled:opacity-50">Next</button>
        </div>
      )}
    </section>
  );
}
