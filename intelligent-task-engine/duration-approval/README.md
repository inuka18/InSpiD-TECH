# PM duration approval

The PM duration approval implementation remains in the Node backend. The ML service returns person-hour estimates; the backend stores the original prediction and waits for a PM decision before schedule planning.

- Route and validation: `../../backend/src/modules/schedule/routes.js` and `schema.js`
- Approval service and immutable history: `../../backend/src/modules/schedule/service.js`
- Existing MongoDB collections: `schedule_tasks` and `schedule_approval_history`
- Schedule preview requires current task and duration approvals: `../../backend/src/modules/schedule/service.js`
