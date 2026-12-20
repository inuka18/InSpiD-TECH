'use strict';
const AppError = require('../../shared/AppError');
const { ok, wrap } = require('../../shared/response');
const service = require('./service');

module.exports = {
  list: wrap(async (req, res) => ok(res, await service.list(req.params.projectId))),
  add: wrap(async (req, res) => ok(res, await service.addMember(req.params.projectId, req.body.email), 201)),
  remove: wrap(async (req, res) => ok(res, await service.removeMember(req.params.projectId, req.params.userId, req.user.id))),
  updateSkills: wrap(async (req, res) => {
    if (req.user.id !== req.params.userId) throw new AppError(403, 'FORBIDDEN', 'You can only update your own skills');
    return ok(res, await service.updateSkills(req.params.projectId, req.params.userId, req.body.skills));
  }),
  profileChanges: wrap(async (req, res) =>
    ok(res, await service.profileChanges(req.params.projectId, req.query))
  ),
};
