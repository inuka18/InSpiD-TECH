'use strict';
const { ok, wrap } = require('../../shared/response');
const service = require('./mlService');

module.exports = {
  generateTasks: wrap(async (req, res) => ok(res, await service.generateTasks(req.params.projectId, req.params.reqId, req.body), 201)),
  estimateDurations: wrap(async (req, res) => ok(res, await service.estimateDurations(req.params.projectId, req.params.reqId, req.body))),
};
