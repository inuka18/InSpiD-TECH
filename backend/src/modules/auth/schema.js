'use strict';
const { z } = require('zod');

const registerBody = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  name: z.string().trim().min(1).max(100),
  jobTitle: z.string().trim().min(1).max(100),
  role: z.enum(['PM', 'TeamMember']).default('TeamMember'),
});

const loginBody = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

module.exports = { registerBody, loginBody };
