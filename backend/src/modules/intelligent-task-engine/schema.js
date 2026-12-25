'use strict';
const { z } = require('zod');

const params = z.object({ projectId: z.string().min(1).max(80), reqId: z.string().min(1).max(80) });
const inferenceBody = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(2000),
  acceptanceCriteria: z.array(z.object({
    criterion_id: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().min(1).max(1000),
  })).max(100).default([]),
  projectConfig: z.record(z.string(), z.unknown()).default({}),
  domainId: z.string().trim().max(80).optional(),
  minConfidence: z.number().min(0).max(1).default(0.8),
});

module.exports = { params, inferenceBody };
