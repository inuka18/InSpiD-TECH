'use strict';
const { z } = require('zod');

const addMemberBody = z.object({ email: z.string().email() });
const memberParams = z.object({ projectId: z.string().min(1), userId: z.string().regex(/^[a-f0-9]{24}$/, 'Invalid user id') });

const skillSchema = z.object({
  name: z.string().trim().min(1).max(60),
  experienceLevel: z.enum(['Beginner', 'Intermediate', 'Advanced']),
});

const updateSkillsBody = z.object({
  skills: z.array(skillSchema).max(50).superRefine((skills, ctx) => {
    const names = new Set();
    skills.forEach((skill, index) => {
      const key = skill.name.toLowerCase();
      if (names.has(key)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [index, 'name'], message: 'Duplicate skill name' });
      }
      names.add(key);
    });
  }),
});

const profileChangesQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

module.exports = { addMemberBody, memberParams, skillSchema, updateSkillsBody, profileChangesQuery };
