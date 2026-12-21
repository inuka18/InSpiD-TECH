// A team member's "profile" spans every project they're staffed on, not
// just whichever project the Team page happens to be scoped to right now.
// this mirrors the same team-row-membership logic ProjectContext uses to
// decide which projects a persona can see, just applied to an arbitrary
// member instead of the logged-in user.
import { getActionsForOwner } from "../data/mockActions";
import { api } from "../lib/apiClient";

export async function fetchMemberProfile({ member, allProjects, teamForProject }) {
  await Promise.resolve();
  if (!member) return { projects: [], activity: [], actionItems: [] };

  const projects = allProjects.filter((p) =>
    teamForProject(p.id).some((t) => String(t.id) === String(member.id))
  );

  const activity = (await Promise.all(projects.map(async (p) => {
    try {
      const schedule = await api(`/projects/${encodeURIComponent(p.id)}/schedule`);
      return (schedule?.tasks ?? []).filter((task) => (task.assigneeIds ?? []).some((id) => String(id) === String(member.id)))
        .map((task) => ({
          id: `${p.id}-${task.id}-${task.updatedAt ?? task.createdAt}`,
          type: "task-move",
          message: `Updated assigned task: ${task.name}`,
          timestamp: task.updatedAt ?? task.createdAt,
          projectName: p.name,
          projectColor: p.colorTag,
        }));
    } catch {
      return [];
    }
  }))).flat()
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .slice(0, 5);

  // ownerId is a per-project team-row id (the same person has a different
  // one on each project they're staffed on, see mockTeam.js), so this
  // has to look up that row per project rather than reusing `member.id`.
  const actionItems = projects.flatMap((p) => {
    const rowInProject = teamForProject(p.id).find((t) => String(t.id) === String(member.id));
    if (!rowInProject) return [];
    return getActionsForOwner(rowInProject.id).map((a) => ({ ...a, projectId: p.id }));
  });

  return { projects, activity, actionItems };
}
