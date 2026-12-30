'use strict';
const router = require('express').Router({ mergeParams: true });
const validate = require('../../middleware/validate');
const { requireRole } = require('../../middleware/auth');
const { projectParams, taskParams, milestoneParams, versionParams, createMilestoneBody, updateMilestoneBody, createTaskBody, importTasksBody, updateTaskBody, settingsBody, saveVersionBody, leaveBody, approvalBody, durationApprovalBody } = require('./schema');
const c = require('./controller');

router.get('/', validate({ params: projectParams }), c.getSchedule);
router.get('/tasks', validate({ params: projectParams }), c.listTasks);
router.get('/milestones', validate({ params: projectParams }), c.listMilestones);
router.post('/milestones', requireRole('PM'), validate({ params: projectParams, body: createMilestoneBody }), c.createMilestone);
router.patch('/milestones/:milestoneId', requireRole('PM'), validate({ params: milestoneParams, body: updateMilestoneBody }), c.updateMilestone);
router.delete('/milestones/:milestoneId', requireRole('PM'), validate({ params: milestoneParams }), c.deleteMilestone);
router.post('/tasks/import', requireRole('PM'), validate({ params: projectParams, body: importTasksBody }), c.importTasks);
router.post('/tasks', requireRole('PM'), validate({ params: projectParams, body: createTaskBody }), c.createTask);
router.post('/tasks/:taskId/approval', requireRole('PM'), validate({ params: taskParams, body: approvalBody }), c.approveTask);
router.post('/tasks/:taskId/duration-approval', requireRole('PM'), validate({ params: taskParams, body: durationApprovalBody }), c.approveDuration);
router.patch('/tasks/:taskId', validate({ params: taskParams, body: updateTaskBody }), c.updateTask);
router.delete('/tasks/:taskId', requireRole('PM'), validate({ params: taskParams }), c.deleteTask);

router.get('/approvals/stale', validate({ params: projectParams }), c.detectStaleApprovals);
router.post('/approvals/project', requireRole('PM'), validate({ params: projectParams, body: approvalBody }), c.approveProject);

router.get('/settings', validate({ params: projectParams }), c.getSettings);
router.put('/settings', requireRole('PM'), validate({ params: projectParams, body: settingsBody }), c.updateSettings);
router.post('/plan/preview', validate({ params: projectParams }), c.previewPlan);
router.post('/plan/apply', requireRole('PM'), validate({ params: projectParams }), c.applyPlan);

router.post('/leaves/preview', validate({ params: projectParams, body: leaveBody }), c.previewLeave);
router.post('/leaves', validate({ params: projectParams, body: leaveBody }), c.applyLeave);
router.get('/leaves', validate({ params: projectParams }), c.listLeaves);
router.get('/versions', validate({ params: projectParams }), c.listVersions);
router.post('/versions', requireRole('PM'), validate({ params: projectParams, body: saveVersionBody }), c.saveVersion);
router.get('/versions/:versionId', validate({ params: versionParams }), c.getVersion);
router.delete('/versions/:versionId', requireRole('PM'), validate({ params: versionParams }), c.deleteVersion);

module.exports = router;
