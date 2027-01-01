'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('../helpers/harness');

let h;

const schedulePath = () => `/projects/${h.projectId}/schedule`;

const taskPayload = (taskId = 'C3-T001') => ({
  taskId,
  requirementId: null,
  phaseId: 'PHASE-01',
  phaseName: 'Development',
  name: 'Implement test feature',
  description: 'Integration test task',
  role: 'Developer',
  estimateMinutes: 480,
  start: '2026-12-16T09:00:00.000Z',
  end: '2026-12-16T17:00:00.000Z',
  assigneeIds: [String(h.member.user._id)],
  dependencies: [],
});

async function createTask(taskId) {
  return h.api('POST', `${schedulePath()}/tasks`, {
    body: taskPayload(taskId),
  });
}

async function approveTask(taskId) {
  return h.api('POST', `${schedulePath()}/tasks/${taskId}/approval`, {
    body: { decision: 'approved', comment: 'Task reviewed' },
  });
}

async function approveDuration(taskId, minutes = 480) {
  return h.api('POST', `${schedulePath()}/tasks/${taskId}/duration-approval`, {
    body: {
      decision: 'approved',
      approvedEstimateMinutes: minutes,
    },
  });
}

before(async () => {
  h = await start();
});

after(async () => {
  if (h) await h.close();
});

test('PM can create and approve a schedule task', async () => {
  const created = await createTask('C3-T001');

  assert.equal(created.status, 201);
  assert.equal(created.data.taskId, 'C3-T001');

  const approval = await approveTask('C3-T001');

  assert.equal(approval.status, 200);
  assert.equal(approval.data.approvalStatus, 'approved');

  const task = await h.models('ScheduleTask').findOne({
    projectId: h.projectId,
    taskId: 'C3-T001',
  });

  assert.equal(task.approvalStatus, 'approved');
});

test('changing task members preserves person-hour effort and reschedules its dependent task', async () => {
  const requirement = await h.addRequirement();
  const User = h.models('User');
  const extraMember = await User.create({
    email: `extra.${Date.now()}@test.invalid`, passwordHash: 'unused', name: 'Extra member',
    role: 'TeamMember', jobTitle: 'Developer', projectId: h.projectId, projectIds: [h.projectId],
  });
  const predecessor = taskPayload('C3-RESOURCE-A');
  predecessor.requirementId = requirement.reqId;
  predecessor.estimateMinutes = 960;
  predecessor.end = '2026-12-18T17:00:00.000Z';
  const successor = { ...taskPayload('C3-RESOURCE-B'), requirementId: requirement.reqId, estimateMinutes: 480, start: '2026-12-19T09:00:00.000Z', end: '2026-12-19T17:00:00.000Z', dependencies: ['C3-RESOURCE-A'] };
  assert.equal((await h.api('POST', `${schedulePath()}/tasks`, { body: predecessor })).status, 201);
  assert.equal((await h.api('POST', `${schedulePath()}/tasks`, { body: successor })).status, 201);

  const updated = await h.api('PATCH', `${schedulePath()}/tasks/C3-RESOURCE-A`, { body: { assigneeIds: [String(h.member.user._id), String(extraMember._id)] } });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.originalEstimateMinutes, 960);
  assert.equal(updated.data.effectiveDurationMinutes, 480);
  assert.equal(new Date(updated.data.end).getTime() - new Date(updated.data.start).getTime(), 8 * 60 * 60 * 1000);

  const schedule = await h.api('GET', schedulePath());
  const movedSuccessor = schedule.data.tasks.find((task) => task.taskId === 'C3-RESOURCE-B');
  assert.ok(new Date(movedSuccessor.start) >= new Date(updated.data.end));
  assert.ok(new Date(movedSuccessor.start) < new Date(successor.start));
  const projectEnd = Math.max(...schedule.data.tasks.map((task) => new Date(task.end).getTime()));
  const milestones = await h.api('GET', `${schedulePath()}/milestones`);
  const completion = milestones.data.find((milestone) => milestone.milestoneId === 'project:completion');
  assert.equal(new Date(completion.date).getTime(), projectEnd);
  const requirementCompletion = milestones.data.find((milestone) => milestone.milestoneId === `requirement:${requirement.reqId}`);
  assert.equal(new Date(requirementCompletion.date).getTime(), new Date(movedSuccessor.end).getTime());
});

test('completing a task pulls the next open task to the next working time and preserves completed dates', async () => {
  const completedTask = { ...taskPayload('C3-COMPLETE-A'), start: '2026-12-16T09:00:00.000Z', end: '2026-12-16T17:00:00.000Z' };
  const nextTask = { ...taskPayload('C3-COMPLETE-B'), start: '2026-12-21T09:00:00.000Z', end: '2026-12-21T17:00:00.000Z' };
  await h.api('POST', `${schedulePath()}/tasks`, { body: completedTask });
  await h.api('POST', `${schedulePath()}/tasks`, { body: nextTask });

  const response = await h.api('PATCH', `${schedulePath()}/tasks/C3-COMPLETE-A`, { body: { status: 'done' } });
  assert.equal(response.status, 200);
  assert.equal(new Date(response.data.start).toISOString(), completedTask.start);
  assert.equal(new Date(response.data.end).toISOString(), completedTask.end);

  const schedule = await h.api('GET', schedulePath());
  const rescheduled = schedule.data.tasks.find((task) => task.taskId === 'C3-COMPLETE-B');
  assert.equal(new Date(rescheduled.start).toISOString(), '2026-12-17T09:00:00.000Z');
});

test('team member cannot approve a task', async () => {
  await createTask('C3-T002');

  const response = await h.api(
    'POST',
    `${schedulePath()}/tasks/C3-T002/approval`,
    {
      token: h.member.token,
      body: { decision: 'approved' },
    },
  );

  assert.equal(response.status, 403);
});

test('PM can approve task duration and preserve approved estimate', async () => {
  await createTask('C3-T003');

  const response = await approveDuration('C3-T003', 600);

  assert.equal(response.status, 200);
  assert.equal(response.data.durationApprovalStatus, 'approved');
  assert.equal(response.data.approvedEstimateMinutes, 600);

  const task = await h.models('ScheduleTask').findOne({
    projectId: h.projectId,
    taskId: 'C3-T003',
  });

  assert.equal(task.approvedEstimateMinutes, 600);
  assert.equal(task.durationApprovalStatus, 'approved');
});

test('task content changes invalidate task and duration approvals', async () => {
  await createTask('C3-T004');
  await approveTask('C3-T004');
  await approveDuration('C3-T004');

  const response = await h.api(
    'PATCH',
    `${schedulePath()}/tasks/C3-T004`,
    { body: { name: 'Updated feature implementation' } },
  );

  assert.equal(response.status, 200);

  const task = await h.models('ScheduleTask').findOne({
    projectId: h.projectId,
    taskId: 'C3-T004',
  });

  assert.equal(task.approvalStatus, 'stale');
  assert.equal(task.durationApprovalStatus, 'stale');
  assert.equal(task.approvedEstimateMinutes, null);
});

test('duration-only changes invalidate duration approval but preserve task approval', async () => {
  await createTask('C3-T005');
  await approveTask('C3-T005');
  await approveDuration('C3-T005');

  const response = await h.api(
    'PATCH',
    `${schedulePath()}/tasks/C3-T005`,
    { body: { estimateMinutes: 720 } },
  );

  assert.equal(response.status, 200);

  const task = await h.models('ScheduleTask').findOne({
    projectId: h.projectId,
    taskId: 'C3-T005',
  });

  assert.equal(task.approvalStatus, 'approved');
  assert.equal(task.durationApprovalStatus, 'stale');
  assert.equal(task.approvedEstimateMinutes, null);
});

test('schedule preview rejects tasks without current approvals', async () => {
  await createTask('C3-T006');

  const response = await h.api(
    'POST',
    `${schedulePath()}/plan/preview`,
  );

  assert.equal(response.status, 409);
  assert.equal(response.json.error.code, 'TASKS_NOT_APPROVED');
});

test('project approval rejects an empty schedule', async () => {
  const emptyProject = await h.newProject();

  const response = await h.api(
    'POST',
    `/projects/${emptyProject.projectId}/schedule/approvals/project`,
    { body: { decision: 'approved' } },
  );

  assert.equal(response.status, 409);
  assert.equal(response.json.error.code, 'NO_SCHEDULE_TASKS');
});

test('schedule preview uses PM-approved duration instead of original estimate', async () => {
  const project = await h.newProject();
  const projectSchedulePath = `/projects/${project.projectId}/schedule`;

  const payload = {
    ...taskPayload('C3-T007'),
    assigneeIds: [String(h.pm.user._id)],
  };

  const created = await h.api('POST', `${projectSchedulePath}/tasks`, {
    body: payload,
  });

  assert.equal(created.status, 201);

  await h.api('POST', `${projectSchedulePath}/tasks/C3-T007/approval`, {
    body: { decision: 'approved' },
  });

  await h.api('POST', `${projectSchedulePath}/tasks/C3-T007/duration-approval`, {
    body: {
      decision: 'approved',
      approvedEstimateMinutes: 600,
    },
  });

  const response = await h.api('POST', `${projectSchedulePath}/plan/preview`);

  assert.equal(response.status, 200);

  const scheduledTask = response.data.updates.find(
    (item) => item.task.taskId === 'C3-T007',
  );

  assert.ok(scheduledTask);
  assert.equal(scheduledTask.remainingMinutes, 600);
});

test('schedule API exposes original, adjusted and approved estimates', async () => {
  const project = await h.newProject();
  const path = `/projects/${project.projectId}/schedule`;

  const created = await h.api('POST', `${path}/tasks`, {
    body: {
      ...taskPayload('C3-T008'),
      assigneeIds: [String(h.pm.user._id)],
    },
  });

  assert.equal(created.status, 201);

  await h.api('POST', `${path}/tasks/C3-T008/approval`, {
    body: { decision: 'approved' },
  });

  await h.api('POST', `${path}/tasks/C3-T008/duration-approval`, {
    body: {
      decision: 'approved',
      approvedEstimateMinutes: 600,
    },
  });

  const response = await h.api('GET', `${path}/tasks`);

  assert.equal(response.status, 200);

  const task = response.data.find((item) => item.taskId === 'C3-T008');

  assert.ok(task);
  assert.equal(task.originalEstimateMinutes, 480);
  assert.equal(task.pmAdjustedEstimateMinutes, null);
  assert.equal(task.approvedEstimateMinutes, 600);
  assert.equal(task.durationMinutes, 600);
});
