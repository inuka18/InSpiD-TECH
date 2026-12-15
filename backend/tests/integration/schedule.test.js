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
