'use strict';
const { z } = require('zod');

const projectParams = z.object({ projectId: z.string().min(1).max(80) });
const taskParams = projectParams.extend({ taskId: z.string().min(1).max(80) });
const milestoneParams = projectParams.extend({ milestoneId: z.string().min(1).max(160) });
const versionParams = projectParams.extend({ versionId: z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid version id') });
const isoDate = z.string().datetime({ offset: true });
const memberIds = z.array(z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid user id')).default([]);
const dependencyLinks = z.array(z.object({
  predecessorTaskId: z.string().trim().min(1).max(80),
  type: z.enum(['FS', 'SS', 'FF', 'SF']).default('FS'),
}));

const createTaskBody = z.object({
  taskId: z.string().trim().min(1).max(80),
  requirementId: z.string().trim().min(1).max(80).nullable().optional(),
  phaseId: z.string().trim().max(80).optional(),
  phaseName: z.string().trim().max(120).optional(),
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
  role: z.string().trim().max(100).optional(),
  estimateMinutes: z.number().int().min(1).max(1000000),
  status: z.enum(['not-started', 'in-progress', 'review', 'done']).optional(),
  progress: z.number().min(0).max(100).optional(),
  assigneeIds: memberIds,
  requiredAssigneeCount: z.number().int().min(1).max(50).optional(),
  start: isoDate,
  end: isoDate,
  baselineStart: isoDate.optional(),
  baselineEnd: isoDate.optional(),
  dependencies: z.array(z.string().trim().min(1).max(80)).default([]),
  dependencyLinks: dependencyLinks.optional(),
  sprintNumber: z.number().int().min(1).nullable().optional(),
  critical: z.boolean().optional(),
  milestone: z.boolean().optional(),
});
const importTasksBody = z.object({ tasks: z.array(createTaskBody).min(1).max(500) }).refine(
  ({ tasks }) => new Set(tasks.map((task) => task.taskId)).size === tasks.length,
  'Imported task ids must be unique'
);

const updateTaskBody = z.object({
  requirementId: z.string().trim().min(1).max(80).nullable(),
  phaseId: z.string().trim().max(80),
  phaseName: z.string().trim().max(120),
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000),
  role: z.string().trim().max(100),
  estimateMinutes: z.number().int().min(1).max(1000000),
  status: z.enum(['not-started', 'in-progress', 'review', 'done']),
  progress: z.number().min(0).max(100),
  assigneeIds: memberIds,
  requiredAssigneeCount: z.number().int().min(1).max(50),
  start: isoDate,
  end: isoDate,
  dependencies: z.array(z.string().trim().min(1).max(80)),
  dependencyLinks: dependencyLinks.optional(),
  sprintNumber: z.number().int().min(1).nullable(),
  plannedSprintNumber: z.number().int().min(1).nullable(),
  critical: z.boolean(),
  milestone: z.boolean(),
}).partial().refine((body) => Object.keys(body).length > 0, 'Send at least one field');

const settingsBody = z.object({
  workdays: z.array(z.number().int().min(0).max(6)).min(1).max(7).refine((days) => new Set(days).size === days.length, 'Working days must be unique'),
  hoursPerDay: z.number().min(1).max(24),
  startHour: z.number().int().min(0).max(23).optional(),
  sprintDays: z.number().int().min(1).max(60),
  projectStart: isoDate.optional(),
  firstSprintNumber: z.number().int().min(1).optional(),
  completedSprints: z.array(z.object({ number: z.number().int().min(1), start: isoDate, end: isoDate, workingDays: z.number().int().min(1).max(60) })).max(500).optional(),
  specialHolidays: z.array(z.object({ date: isoDate, name: z.string().trim().min(1).max(80) })).max(100).optional(),
});

const saveVersionBody = z.object({ label: z.string().trim().min(1).max(120) }).default({ label: 'Manual schedule snapshot' });
const leaveBody = z.object({
  memberId: z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid user id'),
  leaveDate: isoDate,
  leaveType: z.enum(['full-day', 'half-day', 'custom']),
  customHours: z.number().min(0.5).max(24).optional(),
  taskActions: z.array(z.object({
    taskId: z.string().trim().min(1).max(80),
    action: z.enum(['reassign', 'reschedule']),
    replacementMemberId: z.string().regex(/^[a-f0-9]{24}$/i).optional(),
  })).optional(),
});
const approvalBody = z.object({
  decision: z.enum(['approved', 'rejected']).optional(),
  comment: z.string().trim().max(2000).optional(),
});
const durationApprovalBody = approvalBody.extend({
  approvedEstimateMinutes: z.number().int().min(1).max(1000000).optional(),
});
const createMilestoneBody = z.object({ name: z.string().trim().min(1).max(160), date: isoDate });
const updateMilestoneBody = z.object({ date: isoDate.optional(), completed: z.boolean().optional() }).refine((body) => body.date !== undefined || body.completed !== undefined, 'At least one milestone field is required');

module.exports = { projectParams, taskParams, milestoneParams, versionParams, createMilestoneBody, updateMilestoneBody, createTaskBody, importTasksBody, updateTaskBody, settingsBody, saveVersionBody, leaveBody, approvalBody, durationApprovalBody };
