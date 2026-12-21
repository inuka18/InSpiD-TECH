// Cross-project rollup for the Global Dashboard. Everything here is scoped
// twice over: first to the projects the caller can see (already filtered by
// ProjectContext), then, for a Team Member, down to just their own rows,
// their own meetings, and their own activity. A PM gets the unscoped view
// of that same already-project-filtered data.
import { getTasksForProject } from "../data/mockSchedule";
import { getMeetingsForProject } from "../data/mockMeetings";
import { getActivityForProject } from "../data/mockActivity";
import { api } from "../lib/apiClient";
import { delay } from "./simulatedLatency";

export async function fetchGlobalOverview({ projects, currentUser, isPM, teamForProject }) {
  await delay(450);

  const sprints = projects.map((p) => {
    const tasks = getTasksForProject(p.id);
    const done = tasks.filter((t) => t.column === "done").length;
    return {
      project: p,
      sprintName: p.activeSprint?.name,
      sprintEnd: p.activeSprint?.endDate,
      progressPct: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
      done,
      total: tasks.length,
    };
  });

  const teamRowsByProject = projects.map((p) => ({
    project: p,
    rows: teamForProject(p.id),
  }));
  // Persisted PM and self-submitted leave records immediately reduce capacity.
  await Promise.all(teamRowsByProject.map(async (group) => {
    try {
      const base = `/projects/${encodeURIComponent(group.project.id)}/schedule`;
      const [schedule, settings, leaves] = await Promise.all([
        api(base),
        api(`${base}/settings`),
        api(`${base}/leaves`),
      ]);
      const tasks = schedule?.tasks ?? schedule?.phases?.flatMap((phase) => phase.tasks ?? []) ?? [];
      const workdays = settings?.workdays ?? [1, 2, 3, 4, 5];
      const hoursPerDay = Number(settings?.hoursPerDay) || 8;
      const dateKey = (date) => new Date(date).toLocaleDateString("en-CA");
      const today = new Date();
      const weekStart = new Date(today);
      weekStart.setDate(today.getDate() - ((today.getDay() + 6) % 7));
      const sprintDays = Number(settings?.sprintDays) || 10;
      const sprintEnd = new Date(today);
      let countedDays = 0;
      while (countedDays < sprintDays) {
        if (workdays.includes(sprintEnd.getDay())) countedDays += 1;
        if (countedDays < sprintDays) sprintEnd.setDate(sprintEnd.getDate() + 1);
      }
      const workingDaysBetween = (start, end) => {
        let count = 0;
        const cursor = new Date(start);
        cursor.setHours(0, 0, 0, 0);
        const last = new Date(end);
        last.setHours(0, 0, 0, 0);
        while (cursor <= last) {
          if (workdays.includes(cursor.getDay())) count += 1;
          cursor.setDate(cursor.getDate() + 1);
        }
        return count;
      };
      const leaveHours = (memberId, start, end) => (leaves ?? [])
        .filter((leave) => String(leave.memberId ?? leave.member?.id) === String(memberId)
          && dateKey(leave.leaveDate) >= dateKey(start) && dateKey(leave.leaveDate) <= dateKey(end))
        .reduce((sum, leave) => sum + (Number(leave.leaveHours) || 0), 0);
      group.rows = group.rows.map((row) => {
        const assigned = tasks.filter((task) => (task.assigneeIds ?? [task.assigneeId]).some((id) => String(id) === String(row.id)));
        const approved = assigned.filter((task) => task.status === "done" || (task.durationApprovalStatus === "approved" && Number(task.approvedEstimateMinutes) > 0));
        const pendingEffort = assigned.filter((task) => task.status !== "done" && !(task.durationApprovalStatus === "approved" && Number(task.approvedEstimateMinutes) > 0))
          .reduce((sum, task) => sum + Math.ceil(Number(task.durationMinutes ?? task.estimateMinutes ?? 0) * (100 - (Number(task.progress) || 0)) / 100), 0) / 60;
        const approvedMinutes = (task) => Number(task.approvedEstimateMinutes ?? task.durationMinutes ?? task.estimateMinutes ?? 0);
        const remaining = approved.reduce((sum, task) => sum + (task.status === "done" ? 0 : Math.ceil(approvedMinutes(task) * (100 - (Number(task.progress) || 0)) / 100)), 0) / 60;
        const total = approved.reduce((sum, task) => sum + approvedMinutes(task), 0) / 60;
        const completed = Math.max(0, total - remaining);
        const todayLeave = leaveHours(row.id, today, today);
        const weekLeave = leaveHours(row.id, weekStart, new Date(weekStart.getTime() + 6 * 86400000));
        const sprintLeave = leaveHours(row.id, today, sprintEnd);
        const dailyAvailable = Math.max(0, (workdays.includes(today.getDay()) ? hoursPerDay : 0) - todayLeave);
        const weeklyCapacity = Math.max(0, workingDaysBetween(weekStart, new Date(weekStart.getTime() + 6 * 86400000)) * hoursPerDay - weekLeave);
        const sprintCapacity = Math.max(0, workingDaysBetween(today, sprintEnd) * hoursPerDay - sprintLeave);
        return { ...row, assignedTasksCount: assigned.length, approvedTasksCount: approved.length, assignedEffortHours: total, completedEffortHours: completed,
          remainingEffortHours: remaining, pendingEffortHours: pendingEffort, dailyAvailableHours: dailyAvailable, weeklyCapacityHours: weeklyCapacity,
          sprintCapacityHours: sprintCapacity, remainingCapacityHours: sprintCapacity - remaining,
          projectedWorkloadPercent: sprintCapacity ? Math.round((remaining + pendingEffort) / sprintCapacity * 100) : 0,
          workloadPercent: sprintCapacity ? Math.round(remaining / sprintCapacity * 100) : (remaining ? 100 : 0) };
      });
    } catch {
      // Keep the roster visible if schedule data is unavailable.
    }
  }));
  const allTeamRows = teamRowsByProject.flatMap((g) => g.rows);

  const capacity = isPM
    ? teamRowsByProject
    : teamRowsByProject
        .map((g) => ({ ...g, rows: g.rows.filter((r) => r.name === currentUser.name) }))
        .filter((g) => g.rows.length > 0);

  let meetings = projects.flatMap((p) =>
    getMeetingsForProject(p.id)
      .filter((m) => m.status === "upcoming")
      .map((m) => ({ ...m, projectName: p.name, projectColor: p.colorTag }))
  );
  if (!isPM) {
    meetings = meetings.filter((m) => {
      const myRow = allTeamRows.find((t) => t.projectId === m.projectId && t.name === currentUser.name);
      return myRow && m.attendeeIds.includes(myRow.id);
    });
  }
  meetings.sort((a, b) => new Date(a.dateTime) - new Date(b.dateTime));

  let activity = projects.flatMap((p) =>
    getActivityForProject(p.id).map((a) => ({ ...a, projectName: p.name, projectColor: p.colorTag }))
  );
  if (!isPM) {
    activity = activity.filter((a) => a.actorName === currentUser.name);
  }
  activity.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  return { sprints, capacity, meetings: meetings.slice(0, 6), activity };
}
