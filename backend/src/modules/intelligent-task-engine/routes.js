'use strict';
const router = require('express').Router({ mergeParams: true });
const validate = require('../../middleware/validate');
const { requireRole } = require('../../middleware/auth');
const { params, inferenceBody } = require('./schema');
const controller = require('./controller');

router.post('/requirements/:reqId/tasks/generate', requireRole('PM'), validate({ params, body: inferenceBody }), controller.generateTasks);
router.post('/requirements/:reqId/tasks/estimate-durations', requireRole('PM'), validate({ params, body: inferenceBody }), controller.estimateDurations);

module.exports = router;
