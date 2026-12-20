'use strict';
const AppError = require('../../shared/AppError');
const { User } = require('./model');

const sameSkills = (left, right) => JSON.stringify(left || []) === JSON.stringify(right || []);
const versionFilter = (user) => Number.isInteger(user.skillsVersion)
  ? { skillsVersion: user.skillsVersion }
  : { $or: [{ skillsVersion: { $exists: false } }, { skillsVersion: 0 }] };

// Shape follows the frontend mockTeam rows (appRole: "pm" | "member").
const toApi = (u, projectId) => ({
  id: String(u._id),
  projectId,
  name: u.name,
  email: u.email,
  jobTitle: u.jobTitle,
  appRole: u.role === 'PM' ? 'pm' : 'member',
  skills: u.skills || [],
  skillCatalog: u.skillCatalog || [],
  // TODO (schedule component): workloadPercent and assignedTasksCount come from the schedule module.
});

async function list(projectId) {
  const users = await User.find({ projectIds: projectId }).sort({ role: -1, jobTitle: 1 }).lean();
  return users.map((u) => toApi(u, projectId));
}

async function addMember(projectId, email) {
  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) throw new AppError(404, 'NOT_FOUND', 'No registered user with that email');
  await User.updateOne({ _id: user._id }, { $addToSet: { projectIds: projectId } });
  return toApi(user, projectId);
}

async function removeMember(projectId, userId, actorId) {
  if (userId === actorId) throw new AppError(400, 'BAD_REQUEST', 'You cannot remove yourself');
  const res = await User.updateOne({ _id: userId, projectIds: projectId }, { $pull: { projectIds: projectId } });
  if (!res.matchedCount) throw new AppError(404, 'NOT_FOUND', 'That user is not on this project');
  return { removed: userId };
}

async function updateSkills(projectId, userId, skills) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const user = await User.findOne({ _id: userId, projectIds: projectId }).lean();
    if (!user) throw new AppError(403, 'NOT_A_PROJECT_MEMBER', 'You do not belong to this project');

    const previousSkills = user.skills || [];
    const skillCatalog = [...new Set([...(user.skillCatalog || []), ...skills.map((skill) => skill.name)])];
    if (sameSkills(previousSkills, skills)) {
      if (skillCatalog.length !== (user.skillCatalog || []).length) {
        const result = await User.updateOne(
          { _id: userId, projectIds: projectId, ...versionFilter(user) },
          { $addToSet: { skillCatalog: { $each: skills.map((skill) => skill.name) } } }
        );
        if (!result.matchedCount) continue;
      }
      const current = await User.findById(userId).lean();
      return toApi(current, projectId);
    }

    const result = await User.updateOne(
      { _id: userId, projectIds: projectId, ...versionFilter(user) },
      {
        $set: { skills },
        $addToSet: { skillCatalog: { $each: skills.map((skill) => skill.name) } },
        $push: { profileChangeHistory: { projectId, previousSkills, updatedSkills: skills, changedAt: new Date() } },
        $inc: { skillsVersion: 1 },
      }
    );
    if (result.modifiedCount) {
      const updated = await User.findById(userId).lean();
      return toApi(updated, projectId);
    }
  }
  throw new AppError(409, 'CONCURRENT_UPDATE', 'Skills changed at the same time. Please try again.');
}

async function profileChanges(projectId, { page, limit }) {
  const offset = (page - 1) * limit;
  const [result] = await User.aggregate([
    { $match: { 'profileChangeHistory.projectId': projectId } },
    { $unwind: '$profileChangeHistory' },
    { $match: { 'profileChangeHistory.projectId': projectId } },
    { $sort: { 'profileChangeHistory.changedAt': -1, _id: 1 } },
    {
      $facet: {
        items: [
          { $skip: offset },
          { $limit: limit },
          {
            $project: {
              _id: 0,
              memberId: { $toString: '$_id' },
              memberName: '$name',
              changedAt: '$profileChangeHistory.changedAt',
              previousSkills: '$profileChangeHistory.previousSkills',
              updatedSkills: '$profileChangeHistory.updatedSkills',
            },
          },
        ],
        total: [{ $count: 'count' }],
      },
    },
  ]);
  const total = result?.total?.[0]?.count || 0;
  return { items: result?.items || [], page, limit, total, pages: Math.ceil(total / limit) };
}

module.exports = { list, addMember, removeMember, updateSkills, profileChanges };
