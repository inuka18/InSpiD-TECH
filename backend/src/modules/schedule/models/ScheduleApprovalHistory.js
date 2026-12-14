'use strict';
const mongoose = require('mongoose');

const scheduleApprovalHistorySchema = new mongoose.Schema({
  projectId: { type: String, required: true, index: true },
  taskId: { type: String, default: null },
  approvalType: { type: String, enum: ['task', 'duration', 'project'], required: true },
  decision: { type: String, enum: ['approved', 'rejected'], required: true },
  requirementRevisionId: { type: String, default: null },
  taskRevisionId: { type: String, default: null },
  originalMlEstimateMinutes: { type: Number, min: 1, default: null },
  pmAdjustedEstimateMinutes: { type: Number, min: 1, default: null },
  approvedEstimateMinutes: { type: Number, min: 1, default: null },
  taskSnapshot: { type: mongoose.Schema.Types.Mixed, default: null },
  comment: { type: String, default: '', maxlength: 2000 },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true, collection: 'schedule_approval_history' });

scheduleApprovalHistorySchema.index({ projectId: 1, taskId: 1, createdAt: -1 });
scheduleApprovalHistorySchema.index({ projectId: 1, approvalType: 1, createdAt: -1 });

module.exports = {
  ScheduleApprovalHistory: mongoose.models.ScheduleApprovalHistory
    || mongoose.model('ScheduleApprovalHistory', scheduleApprovalHistorySchema),
};
