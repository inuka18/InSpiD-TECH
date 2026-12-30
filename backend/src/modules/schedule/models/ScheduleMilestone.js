'use strict';
const mongoose = require('mongoose');

const scheduleMilestoneSchema = new mongoose.Schema({
  projectId: { type: String, required: true, index: true },
  milestoneId: { type: String, required: true },
  kind: { type: String, enum: ['manual', 'requirement', 'project'], required: true },
  name: { type: String, required: true },
  requirementId: { type: String, default: null },
  date: { type: Date, required: true },
  scheduledDate: { type: Date, default: null },
  completed: { type: Boolean, default: false },
  removed: { type: Boolean, default: false },
  dateHistory: [{ date: { type: Date, required: true }, recordedAt: { type: Date, default: Date.now } }],
}, { timestamps: true, collection: 'schedule_milestones' });

scheduleMilestoneSchema.index({ projectId: 1, milestoneId: 1 }, { unique: true });
module.exports = { ScheduleMilestone: mongoose.models.ScheduleMilestone || mongoose.model('ScheduleMilestone', scheduleMilestoneSchema) };
