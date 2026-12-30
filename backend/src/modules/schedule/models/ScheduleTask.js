'use strict';
const mongoose = require('mongoose');

const scheduleTaskSchema = new mongoose.Schema({
  projectId: { type: String, required: true, index: true },
  taskId: { type: String, required: true },
  requirementId: { type: String, default: null, index: true },
  requirementRevisionId: { type: String, default: null },
  taskRevisionId: { type: String, default: null },
  phaseId: { type: String, default: '' },
  phaseName: { type: String, default: '' },
  name: { type: String, required: true },
  description: { type: String, default: '' },
  role: { type: String, default: '' },
  estimateMinutes: { type: Number, required: true, min: 1 },
  originalMlEstimateMinutes: { type: Number, min: 1, default: null },
  pmAdjustedEstimateMinutes: { type: Number, min: 1, default: null },
  approvedEstimateMinutes: { type: Number, min: 1, default: null },
  approvalStatus: { type: String, enum: ['pending', 'approved', 'rejected', 'stale'], default: 'pending' },
  durationApprovalStatus: { type: String, enum: ['pending', 'approved', 'rejected', 'stale'], default: 'pending' },
  status: { type: String, enum: ['not-started', 'in-progress', 'review', 'done'], default: 'not-started' },
  progress: { type: Number, min: 0, max: 100, default: 0 },
  assigneeIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  requiredAssigneeCount: { type: Number, min: 1, max: 50, default: 1 },
  start: { type: Date, required: true },
  end: { type: Date, required: true },
  baselineStart: { type: Date, required: true },
  baselineEnd: { type: Date, required: true },
  baselineCapturedAt: { type: Date, default: null },
  dependencies: { type: [String], default: [] },
  dependencyLinks: [{
    predecessorTaskId: { type: String, required: true },
    type: { type: String, enum: ['FS', 'SS', 'FF', 'SF'], default: 'FS' },
  }],
  sprintNumber: { type: Number, min: 1, default: null },
  plannedSprintNumber: { type: Number, min: 1, default: null },
  critical: { type: Boolean, default: false },
  milestone: { type: Boolean, default: false },
  milestoneDateHistory: [{ date: { type: Date, required: true }, recordedAt: { type: Date, default: Date.now } }],
  originalAssigneeIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
}, { timestamps: true, collection: 'schedule_tasks' });

scheduleTaskSchema.index({ projectId: 1, taskId: 1 }, { unique: true });
scheduleTaskSchema.index({ projectId: 1, requirementId: 1, start: 1 });
scheduleTaskSchema.index({ projectId: 1, plannedSprintNumber: 1 });

module.exports = { ScheduleTask: mongoose.models.ScheduleTask || mongoose.model('ScheduleTask', scheduleTaskSchema) };
