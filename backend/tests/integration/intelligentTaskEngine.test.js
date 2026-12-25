'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('../helpers/harness');
const intelligentTaskEngine = require('../../src/shared/intelligentTaskEngineClient');

let h;
let originalGenerate;
let originalEstimate;

before(async () => {
  h = await start();
  originalGenerate = intelligentTaskEngine.generateTasks;
  originalEstimate = intelligentTaskEngine.estimateDurations;
});

after(async () => {
  intelligentTaskEngine.generateTasks = originalGenerate;
  intelligentTaskEngine.estimateDurations = originalEstimate;
  if (h) await h.close();
});

test('Intelligent Task Engine persists tasks and the PM approval gates duration estimation', async () => {
  const requirement = await h.addRequirement('Confirmed', {
    title: 'Account access',
    description: 'A user can sign in securely.',
  });
  intelligentTaskEngine.generateTasks = async () => ({ result: {
    generated_tasks: [{
      task_id: 'P-1',
      task_name: 'Build sign in',
      subtasks: [{ subtask_id: 'P-1-S1', subtask_name: 'Implement sign in form', description: 'Build the form and validation.' }],
    }, {
      task_id: 'P-2',
      task_name: 'Verify sign in',
      subtasks: [{ subtask_id: 'P-2-S1', subtask_name: 'Test sign in form', description: 'Verify form and validation.' }],
    }],
    final_dependencies: [{ predecessor: 'P-1', successor: 'P-2', dependency_type: 'FS' }],
  } });
  intelligentTaskEngine.estimateDurations = async (body) => {
    assert.equal(body.approved_tasks.subtasks.length, 2);
    assert.equal(body.approved_tasks.dependencies.length, 1);
    return { result: { subtask_estimates: body.approved_tasks.subtasks.map((task) => ({ task_id: task.task_id, estimated_effort_hours: 2.5 })) } };
  };

  const path = `/projects/${h.projectId}/intelligent-task-engine/requirements/${requirement.reqId}/tasks`;
  const input = { title: requirement.title, description: requirement.description };
  const generated = await h.api('POST', `${path}/generate`, { body: input });
  assert.equal(generated.status, 201);
  assert.equal(generated.data.generatedCount, 2);
  const taskId = generated.data.tasks[0].taskId;
  assert.equal(generated.data.tasks[0].approvalStatus, 'pending');
  assert.equal(generated.data.tasks[1].approvalStatus, 'pending');
  const dependentTask = await h.models('ScheduleTask').findOne({ projectId: h.projectId, taskId: generated.data.tasks[1].taskId }).lean();
  assert.deepEqual(dependentTask.dependencies, [taskId]);

  const blocked = await h.api('POST', `${path}/estimate-durations`, { body: input });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.json.error.code, 'TASKS_NOT_APPROVED');

  for (const task of generated.data.tasks) {
    const approved = await h.api('POST', `/projects/${h.projectId}/schedule/tasks/${task.taskId}/approval`, { body: { decision: 'approved' } });
    assert.equal(approved.status, 200);
  }
  const estimated = await h.api('POST', `${path}/estimate-durations`, { body: input });
  assert.equal(estimated.status, 200);
  assert.equal(estimated.data.tasks[0].estimateMinutes, 150);

  for (const task of generated.data.tasks) {
    const durationApproval = await h.api('POST', `/projects/${h.projectId}/schedule/tasks/${task.taskId}/duration-approval`, {
      body: { decision: 'approved', approvedEstimateMinutes: 150 },
    });
    assert.equal(durationApproval.status, 200);
  }
  const preview = await h.api('POST', `/projects/${h.projectId}/schedule/plan/preview`, { body: {} });
  assert.equal(preview.status, 200);
  assert.equal(preview.data.updates[0].task.approvedEstimateMinutes, 150);
});
