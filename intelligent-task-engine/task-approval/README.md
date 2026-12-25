# PM task approval

The PM task approval implementation remains in the Node backend to preserve the existing C3 API and MongoDB workflow. The Intelligent Task Engine calls no separate approval service and stores no approval records in Python.

- Routes and request validation: `../../backend/src/modules/schedule/routes.js` and `schema.js`
- Approval service and history writes: `../../backend/src/modules/schedule/service.js`
- Existing MongoDB collections: `schedule_tasks` and `schedule_approval_history`
- Approval is required before duration estimation: `../../backend/src/modules/intelligent-task-engine/mlService.js`
