'use strict';
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { start } = require('../helpers/harness');

describe('C3 team skills and project-scoped history', () => {
  let h;
  let extraProjectId;
  const skillsPath = (projectId, userId) => `/projects/${projectId}/team/${userId}/skills`;

  before(async () => {
    h = await start();
    extraProjectId = (await h.newProject()).projectId;
    await h.models('User').updateOne({ _id: h.member.user._id }, { $addToSet: { projectIds: extraProjectId } });
  });
  after(async () => { if (h) await h.close(); });

  it('lets a member update only their own global skills and records the submitting project', async () => {
    const userId = String(h.member.user._id);
    const skills = [{ name: 'React', experienceLevel: 'Advanced' }, { name: 'Custom Tool', experienceLevel: 'Intermediate' }];
    const response = await h.api('PUT', skillsPath(h.projectId, userId), { token: h.member.token, body: { skills } });
    assert.equal(response.status, 200);
    assert.deepEqual(response.data.skills, skills);
    assert.equal(response.data.passwordHash, undefined);
    assert.deepEqual(response.data.skillCatalog, ['React', 'Custom Tool']);

    const user = await h.models('User').findById(userId).lean();
    assert.deepEqual(user.skills, skills);
    assert.equal(user.profileChangeHistory.at(-1).projectId, h.projectId);
    assert.deepEqual(user.profileChangeHistory.at(-1).previousSkills, []);

    const otherMember = await h.api('PUT', skillsPath(h.projectId, String(h.pm.user._id)), { token: h.member.token, body: { skills: [] } });
    assert.equal(otherMember.status, 403);
  });

  it('rejects outsiders, invalid experience levels, and case-insensitive duplicates without changing skills', async () => {
    const userId = String(h.member.user._id);
    const outsider = await h.api('PUT', skillsPath(h.projectId, String(h.outsider.user._id)), { token: h.outsider.token, body: { skills: [] } });
    assert.equal(outsider.status, 403);

    const invalid = await h.api('PUT', skillsPath(h.projectId, userId), { token: h.member.token, body: { skills: [{ name: 'React', experienceLevel: 'Expert' }] } });
    assert.equal(invalid.status, 400);
    const duplicate = await h.api('PUT', skillsPath(h.projectId, userId), { token: h.member.token, body: { skills: [{ name: 'React', experienceLevel: 'Beginner' }, { name: 'react', experienceLevel: 'Advanced' }] } });
    assert.equal(duplicate.status, 400);
    assert.deepEqual((await h.models('User').findById(userId).lean()).skills, [
      { name: 'React', experienceLevel: 'Advanced' },
      { name: 'Custom Tool', experienceLevel: 'Intermediate' },
    ]);
  });

  it('accepts empty skills and creates no history when the submitted profile is unchanged', async () => {
    const userId = String(h.member.user._id);
    const initial = (await h.models('User').findById(userId).lean()).profileChangeHistory.length;
    const skills = [{ name: 'React', experienceLevel: 'Advanced' }, { name: 'Custom Tool', experienceLevel: 'Intermediate' }];
    await h.api('PUT', skillsPath(h.projectId, userId), { token: h.member.token, body: { skills } });
    assert.equal((await h.models('User').findById(userId).lean()).profileChangeHistory.length, initial);
    const empty = await h.api('PUT', skillsPath(h.projectId, userId), { token: h.member.token, body: { skills: [] } });
    assert.equal(empty.status, 200);
    assert.deepEqual(empty.data.skills, []);
  });

  it('returns only requested-project history to its PM and denies non-PMs', async () => {
    const userId = String(h.member.user._id);
    await h.api('PUT', skillsPath(h.projectId, userId), { token: h.member.token, body: { skills: [{ name: 'React', experienceLevel: 'Intermediate' }] } });
    const visible = await h.api('GET', `/projects/${h.projectId}/team/profile-changes`, { token: h.pm.token });
    assert.equal(visible.status, 200);
    assert.ok(visible.data.items.some((entry) => entry.memberId === userId && entry.updatedSkills[0].name === 'React'));
    assert.equal(visible.data.items[0].passwordHash, undefined);

    const hidden = await h.api('GET', `/projects/${extraProjectId}/team/profile-changes`, { token: h.pm.token });
    assert.equal(hidden.status, 200);
    assert.equal(hidden.data.items.some((entry) => entry.memberId === userId), false);
    const nonPm = await h.api('GET', `/projects/${h.projectId}/team/profile-changes`, { token: h.member.token });
    assert.equal(nonPm.status, 403);
  });

  it('preserves project team list, add, and remove operations', async () => {
    const userId = String(h.outsider.user._id);
    const added = await h.api('POST', `/projects/${h.projectId}/team`, { token: h.pm.token, body: { email: h.outsider.user.email } });
    assert.equal(added.status, 201);
    const roster = await h.api('GET', `/projects/${h.projectId}/team`, { token: h.pm.token });
    assert.ok(roster.data.some((member) => member.id === userId));
    const removed = await h.api('DELETE', `/projects/${h.projectId}/team/${userId}`, { token: h.pm.token });
    assert.equal(removed.status, 200);
    const denied = await h.api('PUT', skillsPath(h.projectId, userId), { token: h.outsider.token, body: { skills: [] } });
    assert.equal(denied.status, 403);
  });
});
