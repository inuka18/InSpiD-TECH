import { buildRentEasePhases, RENT_EASE_PROJECT_ID } from "./mockRentEase";

// Data model for Component 3: Schedule. Reuses the SAME task IDs as
// mockSchedule.js (task-nc-01..18, task-mp-01..12). Every task here
// corresponds to a real Kanban task and, where a mockGaps.js entry
// references it via `taskIds`, a real gap. mockSchedule.js itself is left
// completely untouched: Gap Detection, both dashboards, and the Team
// member detail dialog all depend on its exports directly.
//
// Each project's work is grouped into four phases (Discovery &
// Requirements → Design & Architecture → Development → Launch). Every
// task carries both a `baselineStart`/`baselineEnd` (originally planned)
// and a `start`/`end` (actual/current). The gap between them is the
// variance every chart in this feature visualizes. `cause` is populated
// only on tasks that are genuinely slipping, and where a real gap exists
// for that task, `cause.linkedGapId` points straight at it so Schedule →
// Gap Detection navigation shows real, connected data.

const iso = (s) => s;

// Fixed "today" for every relative calculation in this feature (Day/Week/
// Sprint windows, on-time vs. late comparisons). Matches the date this
// prototype's other mock data (sprints, meetings) is already anchored to.
export const TODAY = new Date();
TODAY.setHours(9, 0, 0, 0);

export const PHASE_NAMES = ["Discovery & Requirements", "Design & Architecture", "Development", "Launch"];

export const CAUSE_TYPES = ["requirement-change", "resource-disruption", "ripple-propagation"];

export const TASK_STATUSES = ["not-started", "in-progress", "review", "done"];

export const mockSchedulePhases = [
  // ==================== NovaCart (proj-novacart) ====================
  {
    projectId: "proj-novacart",
    phases: [
      {
        id: "nc-phase-1",
        name: "Discovery & Requirements",
        start: iso("2026-06-01T09:00:00+05:30"),
        end: iso("2026-06-19T18:00:00+05:30"),
        tasks: [
          {
            id: "task-nc-14",
            name: "Google OAuth provider integration",
            assigneeId: "tm-05",
            assigneeIds: ["tm-05", "tm-06"],
            start: iso("2026-06-01T09:00:00+05:30"),
            end: iso("2026-06-09T18:00:00+05:30"),
            baselineStart: iso("2026-06-01T09:00:00+05:30"),
            baselineEnd: iso("2026-06-07T18:00:00+05:30"),
            storyPoints: 5,
            progress: 100,
            status: "done",
            critical: false,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-101",
            cause: null,
          },
          {
            id: "task-nc-15",
            name: "PCI vault tokenization rollout",
            assigneeId: "tm-03",
            assigneeIds: ["tm-03", "tm-10"],
            start: iso("2026-06-08T09:00:00+05:30"),
            end: iso("2026-06-18T18:00:00+05:30"),
            baselineStart: iso("2026-06-08T09:00:00+05:30"),
            baselineEnd: iso("2026-06-18T18:00:00+05:30"),
            storyPoints: 8,
            progress: 100,
            status: "done",
            critical: false,
            milestone: true,
            dependencies: [],
            requirementId: "REQ-112",
            cause: null,
          },
        ],
      },
      {
        id: "nc-phase-2",
        name: "Design & Architecture",
        start: iso("2026-06-20T09:00:00+05:30"),
        end: iso("2026-07-14T18:00:00+05:30"),
        tasks: [
          {
            id: "task-nc-16",
            name: "Faceted filter backend endpoints",
            assigneeId: "tm-06",
            start: iso("2026-06-20T09:00:00+05:30"),
            end: iso("2026-06-26T18:00:00+05:30"),
            baselineStart: iso("2026-06-20T09:00:00+05:30"),
            baselineEnd: iso("2026-06-26T18:00:00+05:30"),
            storyPoints: 5,
            progress: 100,
            status: "done",
            critical: false,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-114",
            cause: null,
          },
          {
            id: "task-nc-17",
            name: "Delivery tracking map component",
            assigneeId: "tm-04",
            start: iso("2026-06-27T09:00:00+05:30"),
            end: iso("2026-07-03T18:00:00+05:30"),
            baselineStart: iso("2026-06-27T09:00:00+05:30"),
            baselineEnd: iso("2026-07-03T18:00:00+05:30"),
            storyPoints: 5,
            progress: 100,
            status: "done",
            critical: false,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-120",
            cause: null,
          },
          {
            id: "task-nc-18",
            name: "Fraud velocity scoring model v2 (shadow mode)",
            assigneeId: "tm-03",
            start: iso("2026-07-04T09:00:00+05:30"),
            end: iso("2026-07-16T18:00:00+05:30"),
            baselineStart: iso("2026-07-04T09:00:00+05:30"),
            baselineEnd: iso("2026-07-14T18:00:00+05:30"),
            storyPoints: 8,
            progress: 100,
            status: "done",
            critical: false,
            milestone: true,
            dependencies: [],
            requirementId: "REQ-110",
            cause: null,
          },
        ],
      },
      {
        id: "nc-phase-3",
        name: "Development",
        start: iso("2026-07-15T09:00:00+05:30"),
        end: iso("2026-09-04T18:00:00+05:30"),
        tasks: [
          {
            id: "task-nc-06",
            name: "Session timeout parity: mobile SDK",
            assigneeId: "tm-04",
            start: iso("2026-08-10T09:00:00+05:30"),
            end: iso("2026-09-02T18:00:00+05:30"),
            baselineStart: iso("2026-08-10T09:00:00+05:30"),
            baselineEnd: iso("2026-08-20T18:00:00+05:30"),
            storyPoints: 8,
            progress: 55,
            status: "in-progress",
            critical: true,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-103",
            cause: {
              type: "ripple-propagation",
              description: "Blocked on the shared session SDK owned by another workstream",
              linkedGapId: null,
              linkedRequirementId: "REQ-103",
            },
          },
          {
            id: "task-nc-07",
            name: "Wallet refund cap logic (LKR 25,000 threshold)",
            assigneeId: "tm-09",
            start: iso("2026-08-10T09:00:00+05:30"),
            end: iso("2026-08-24T18:00:00+05:30"),
            baselineStart: iso("2026-08-10T09:00:00+05:30"),
            baselineEnd: iso("2026-08-16T18:00:00+05:30"),
            storyPoints: 5,
            progress: 75,
            status: "in-progress",
            critical: true,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-105",
            cause: {
              type: "resource-disruption",
              description: "Amaya Wijesinghe over-allocated at 110% capacity across two payments tasks",
              linkedGapId: "gap-nc-05",
              linkedRequirementId: "REQ-106",
            },
          },
          {
            id: "task-nc-08",
            name: "Develop login page frontend",
            assigneeId: "tm-04",
            start: iso("2026-08-12T09:00:00+05:30"),
            end: iso("2026-09-02T18:00:00+05:30"),
            baselineStart: iso("2026-08-12T09:00:00+05:30"),
            baselineEnd: iso("2026-08-18T18:00:00+05:30"),
            storyPoints: 5,
            progress: 60,
            status: "in-progress",
            critical: true,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-108",
            leaveType: "full-day",
            leaveDate: iso("2026-09-01T09:00:00+05:30"),
            leaveImpactHours: 8,
            resourceReplacement: "Sanduni Rajapaksha",
            reallocatedFrom: "Kavindu Silva",
            changeDate: iso("2026-09-01T09:00:00+05:30"),
            cause: {
              type: "resource-disruption",
              description: "Kavindu Silva is on full leave on Sep 1, so the login page frontend task is reassigned and pushed by 1 day.",
              linkedGapId: "gap-nc-03",
              linkedRequirementId: "REQ-108",
            },
          },
          {
            id: "task-nc-09",
            name: "RBAC permission schema v2",
            assigneeId: "tm-10",
            start: iso("2026-08-01T09:00:00+05:30"),
            end: iso("2026-09-06T18:00:00+05:30"),
            baselineStart: iso("2026-08-01T09:00:00+05:30"),
            baselineEnd: iso("2026-08-11T18:00:00+05:30"),
            storyPoints: 8,
            progress: 50,
            status: "in-progress",
            critical: true,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-124",
            cause: {
              type: "requirement-change",
              description: "Permissions schema keeps changing as new admin actions get added mid-sprint",
              linkedGapId: null,
              linkedRequirementId: "REQ-124",
            },
          },
          {
            id: "task-nc-10",
            name: "Carrier delay webhook listener",
            assigneeId: "tm-05",
            start: iso("2026-08-18T09:00:00+05:30"),
            end: iso("2026-08-24T18:00:00+05:30"),
            baselineStart: iso("2026-08-18T09:00:00+05:30"),
            baselineEnd: iso("2026-08-24T18:00:00+05:30"),
            storyPoints: 5,
            progress: 80,
            status: "in-progress",
            critical: false,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-119",
            cause: null,
          },
          {
            id: "task-nc-11",
            name: "Search relevance tuning (400ms target)",
            assigneeId: "tm-09",
            start: iso("2026-08-14T09:00:00+05:30"),
            end: iso("2026-08-21T18:00:00+05:30"),
            baselineStart: iso("2026-08-14T09:00:00+05:30"),
            baselineEnd: iso("2026-08-19T18:00:00+05:30"),
            storyPoints: 5,
            progress: 95,
            status: "review",
            critical: false,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-115",
            cause: {
              type: "requirement-change",
              description:
                "Review acceptance notes still cite the original 200ms target after REQ-115 was relaxed to 400ms",
              linkedGapId: "gap-nc-08",
              linkedRequirementId: "REQ-115",
            },
          },
          {
            id: "task-nc-12",
            name: "Notification preference center: promo-only toggle",
            assigneeId: "tm-07",
            originalAssigneeId: "tm-04",
            prevAssigneeId: "tm-04",
            start: iso("2026-08-20T09:00:00+05:30"),
            end: iso("2026-08-30T18:00:00+05:30"),
            baselineStart: iso("2026-08-20T09:00:00+05:30"),
            baselineEnd: iso("2026-08-24T18:00:00+05:30"),
            storyPoints: 3,
            progress: 70,
            status: "review",
            critical: true,
            milestone: false,
            dependencies: ["task-nc-08"],
            requirementId: "REQ-122",
            leaveType: "full-day",
            leaveDate: iso("2026-08-29T09:00:00+05:30"),
            leaveImpactHours: 8,
            resourceReplacement: "Sanduni Rajapaksha",
            reallocatedFrom: "Kavindu Silva",
            changeDate: iso("2026-08-29T09:00:00+05:30"),
            cause: {
              type: "resource-disruption",
              description: "Kavindu Silva stretched at 95% capacity across two parallel frontend workstreams",
              linkedGapId: "gap-nc-06",
              linkedRequirementId: "REQ-122",
            },
          },
          {
            id: "task-nc-13",
            name: "Settlement reconciliation dashboard v1",
            assigneeId: "tm-02",
            start: iso("2026-08-10T09:00:00+05:30"),
            end: iso("2026-08-20T18:00:00+05:30"),
            baselineStart: iso("2026-08-10T09:00:00+05:30"),
            baselineEnd: iso("2026-08-20T18:00:00+05:30"),
            storyPoints: 8,
            progress: 90,
            status: "review",
            critical: false,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-123",
            cause: null,
          },
          {
            id: "task-nc-01",
            name: "Implement Apple ID OAuth provider",
            assigneeId: "tm-05",
            start: iso("2026-09-02T09:00:00+05:30"),
            end: iso("2026-09-08T18:00:00+05:30"),
            baselineStart: iso("2026-09-02T09:00:00+05:30"),
            baselineEnd: iso("2026-09-08T18:00:00+05:30"),
            storyPoints: 5,
            progress: 0,
            status: "not-started",
            critical: false,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-101",
            cause: null,
          },
          {
            id: "task-nc-02",
            name: "Build FX rate feed integration for wallet display",
            assigneeId: "tm-09",
            start: iso("2026-09-01T09:00:00+05:30"),
            end: iso("2026-09-11T18:00:00+05:30"),
            baselineStart: iso("2026-09-01T09:00:00+05:30"),
            baselineEnd: iso("2026-09-11T18:00:00+05:30"),
            storyPoints: 8,
            progress: 0,
            status: "not-started",
            critical: true,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-106",
            cause: {
              type: "resource-disruption",
              description: "Amaya Wijesinghe already over-allocated before this task starts, high risk of slip",
              linkedGapId: "gap-nc-05",
              linkedRequirementId: "REQ-106",
            },
          },
        ],
      },
      {
        id: "nc-phase-4",
        name: "Launch",
        start: iso("2026-09-05T09:00:00+05:30"),
        end: iso("2026-09-19T18:00:00+05:30"),
        tasks: [
          {
            id: "task-nc-03",
            name: "Design admin fraud review queue UI",
            assigneeId: "tm-07",
            start: iso("2026-09-05T09:00:00+05:30"),
            end: iso("2026-09-11T18:00:00+05:30"),
            baselineStart: iso("2026-09-05T09:00:00+05:30"),
            baselineEnd: iso("2026-09-11T18:00:00+05:30"),
            storyPoints: 5,
            progress: 0,
            status: "not-started",
            critical: false,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-111",
            cause: null,
          },
          {
            id: "task-nc-04",
            name: "Spike: KYC vendor alternatives",
            assigneeId: "tm-05",
            start: iso("2026-09-08T09:00:00+05:30"),
            end: iso("2026-09-11T18:00:00+05:30"),
            baselineStart: iso("2026-09-08T09:00:00+05:30"),
            baselineEnd: iso("2026-09-11T18:00:00+05:30"),
            storyPoints: 3,
            progress: 0,
            status: "not-started",
            critical: false,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-113",
            cause: null,
          },
          {
            id: "task-nc-05",
            name: "Draft loyalty tier badge motion spec",
            assigneeId: "tm-07",
            start: iso("2026-09-12T09:00:00+05:30"),
            end: iso("2026-09-14T18:00:00+05:30"),
            baselineStart: iso("2026-09-12T09:00:00+05:30"),
            baselineEnd: iso("2026-09-14T18:00:00+05:30"),
            storyPoints: 2,
            progress: 0,
            status: "not-started",
            critical: false,
            milestone: true,
            dependencies: [],
            requirementId: "REQ-118",
            cause: null,
          },
        ],
      },
    ],
  },

  // ==================== Meridian Pay (proj-meridianpay) ====================
  {
    projectId: "proj-meridianpay",
    phases: [
      {
        id: "mp-phase-1",
        name: "Discovery & Requirements",
        start: iso("2026-07-06T09:00:00+05:30"),
        end: iso("2026-07-20T18:00:00+05:30"),
        tasks: [
          {
            id: "task-mp-09",
            name: "OTP login flow (SMS gateway integration)",
            assigneeId: "tm-12",
            assigneeIds: ["tm-12", "tm-14"],
            start: iso("2026-07-06T09:00:00+05:30"),
            end: iso("2026-07-12T18:00:00+05:30"),
            baselineStart: iso("2026-07-06T09:00:00+05:30"),
            baselineEnd: iso("2026-07-12T18:00:00+05:30"),
            storyPoints: 5,
            progress: 100,
            status: "done",
            critical: false,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-201",
            cause: null,
          },
          {
            id: "task-mp-11",
            name: "KYC liveness check integration",
            assigneeId: "tm-12",
            start: iso("2026-07-13T09:00:00+05:30"),
            end: iso("2026-07-23T18:00:00+05:30"),
            baselineStart: iso("2026-07-13T09:00:00+05:30"),
            baselineEnd: iso("2026-07-20T18:00:00+05:30"),
            storyPoints: 8,
            progress: 100,
            status: "done",
            critical: false,
            milestone: true,
            dependencies: [],
            requirementId: "REQ-207",
            cause: null,
          },
        ],
      },
      {
        id: "mp-phase-2",
        name: "Design & Architecture",
        start: iso("2026-07-21T09:00:00+05:30"),
        end: iso("2026-08-05T18:00:00+05:30"),
        tasks: [
          {
            id: "task-mp-10",
            name: "P2P transfer instant settlement",
            assigneeId: "tm-13",
            start: iso("2026-07-21T09:00:00+05:30"),
            end: iso("2026-07-31T18:00:00+05:30"),
            baselineStart: iso("2026-07-21T09:00:00+05:30"),
            baselineEnd: iso("2026-07-31T18:00:00+05:30"),
            storyPoints: 8,
            progress: 100,
            status: "done",
            critical: false,
            milestone: true,
            dependencies: [],
            requirementId: "REQ-203",
            cause: null,
          },
          {
            id: "task-mp-12",
            name: "Device-binding QA pass",
            assigneeId: "tm-15",
            start: iso("2026-08-01T09:00:00+05:30"),
            end: iso("2026-08-05T18:00:00+05:30"),
            baselineStart: iso("2026-08-01T09:00:00+05:30"),
            baselineEnd: iso("2026-08-04T18:00:00+05:30"),
            storyPoints: 3,
            progress: 100,
            status: "done",
            critical: false,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-202",
            cause: null,
          },
        ],
      },
      {
        id: "mp-phase-3",
        name: "Development",
        start: iso("2026-08-06T09:00:00+05:30"),
        end: iso("2026-09-10T18:00:00+05:30"),
        tasks: [
          {
            id: "task-mp-04",
            name: "Standing order cap enforcement (5/account)",
            assigneeId: "tm-13",
            start: iso("2026-08-06T09:00:00+05:30"),
            end: iso("2026-08-16T18:00:00+05:30"),
            baselineStart: iso("2026-08-06T09:00:00+05:30"),
            baselineEnd: iso("2026-08-12T18:00:00+05:30"),
            storyPoints: 5,
            progress: 65,
            status: "in-progress",
            critical: true,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-204",
            cause: {
              type: "ripple-propagation",
              description: "Blocked waiting on fraud review queue changes before the cap check can be wired in",
              linkedGapId: null,
              linkedRequirementId: "REQ-204",
            },
          },
          {
            id: "task-mp-05",
            name: "Anomaly scoring: real-time inference pipeline",
            assigneeId: "tm-13",
            originalAssigneeId: "tm-12",
            prevAssigneeId: "tm-12",
            start: iso("2026-08-08T09:00:00+05:30"),
            end: iso("2026-08-28T18:00:00+05:30"),
            baselineStart: iso("2026-08-08T09:00:00+05:30"),
            baselineEnd: iso("2026-08-18T18:00:00+05:30"),
            storyPoints: 8,
            progress: 60,
            status: "in-progress",
            critical: true,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-205",
            leaveType: "half-day",
            leaveDate: iso("2026-08-29T09:00:00+05:30"),
            leaveImpactHours: 4,
            resourceReplacement: "Yasodha Wijeratne",
            reallocatedFrom: "Chamika Rathnayake",
            changeDate: iso("2026-08-29T09:00:00+05:30"),
            cause: {
              type: "resource-disruption",
              description: "Chamika Rathnayake at 90% capacity across two fraud/security tasks at once",
              linkedGapId: "gap-mp-05",
              linkedRequirementId: "REQ-205",
            },
          },
          {
            id: "task-mp-06",
            name: "Reason-code required field on admin console",
            assigneeId: "tm-17",
            start: iso("2026-08-15T09:00:00+05:30"),
            end: iso("2026-09-03T18:00:00+05:30"),
            baselineStart: iso("2026-08-15T09:00:00+05:30"),
            baselineEnd: iso("2026-08-21T18:00:00+05:30"),
            storyPoints: 5,
            progress: 45,
            status: "in-progress",
            critical: true,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-212",
            cause: {
              type: "requirement-change",
              description:
                "Reason-code field became a hard submit-blocker after agents kept skipping it, stricter than the approved optional-field scope",
              linkedGapId: "gap-mp-03",
              linkedRequirementId: "REQ-212",
            },
          },
          {
            id: "task-mp-07",
            name: "Balance push notification service",
            assigneeId: "tm-14",
            start: iso("2026-08-20T09:00:00+05:30"),
            end: iso("2026-08-26T18:00:00+05:30"),
            baselineStart: iso("2026-08-20T09:00:00+05:30"),
            baselineEnd: iso("2026-08-26T18:00:00+05:30"),
            storyPoints: 5,
            progress: 85,
            status: "review",
            critical: false,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-209",
            cause: null,
          },
          {
            id: "task-mp-08",
            name: "Spend-category aggregation query",
            assigneeId: "tm-18",
            start: iso("2026-08-17T09:00:00+05:30"),
            end: iso("2026-08-24T18:00:00+05:30"),
            baselineStart: iso("2026-08-17T09:00:00+05:30"),
            baselineEnd: iso("2026-08-22T18:00:00+05:30"),
            storyPoints: 5,
            progress: 90,
            status: "review",
            critical: false,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-211",
            cause: {
              type: "resource-disruption",
              description: "Nuwan Karunaratne under-utilized at 50% capacity, nearly done, awaiting a second reviewer",
              linkedGapId: "gap-mp-06",
              linkedRequirementId: "REQ-211",
            },
          },
          {
            id: "task-mp-01",
            name: "Fallback path for enclave key storage",
            assigneeId: "tm-12",
            start: iso("2026-09-01T09:00:00+05:30"),
            end: iso("2026-09-08T18:00:00+05:30"),
            baselineStart: iso("2026-09-01T09:00:00+05:30"),
            baselineEnd: iso("2026-09-08T18:00:00+05:30"),
            storyPoints: 5,
            progress: 0,
            status: "not-started",
            critical: true,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-202",
            cause: {
              type: "resource-disruption",
              description: "Chamika Rathnayake already over-allocated before this task even starts",
              linkedGapId: "gap-mp-05",
              linkedRequirementId: "REQ-205",
            },
          },
        ],
      },
      {
        id: "mp-phase-4",
        name: "Launch",
        start: iso("2026-09-11T09:00:00+05:30"),
        end: iso("2026-09-25T18:00:00+05:30"),
        tasks: [
          {
            id: "task-mp-02",
            name: "Design step-up challenge UI",
            assigneeId: "tm-14",
            start: iso("2026-09-11T09:00:00+05:30"),
            end: iso("2026-09-16T18:00:00+05:30"),
            baselineStart: iso("2026-09-11T09:00:00+05:30"),
            baselineEnd: iso("2026-09-16T18:00:00+05:30"),
            storyPoints: 5,
            progress: 0,
            status: "not-started",
            critical: true,
            milestone: false,
            dependencies: [],
            requirementId: "REQ-206",
            cause: {
              type: "ripple-propagation",
              description: "Blocked on the mobile team's device-binding SDK before this can be spec'd",
              linkedGapId: "gap-mp-01",
              linkedRequirementId: "REQ-206",
            },
          },
          {
            id: "task-mp-03",
            name: "CBSL Q3 schema mapping spike",
            assigneeId: "tm-18",
            start: iso("2026-09-17T09:00:00+05:30"),
            end: iso("2026-09-20T18:00:00+05:30"),
            baselineStart: iso("2026-09-17T09:00:00+05:30"),
            baselineEnd: iso("2026-09-20T18:00:00+05:30"),
            storyPoints: 3,
            progress: 0,
            status: "not-started",
            critical: true,
            milestone: true,
            dependencies: [],
            requirementId: "REQ-208",
            cause: {
              type: "ripple-propagation",
              description:
                "Mapping spike still queued even though REQ-208 was updated to the new CBSL schema two weeks ago",
              linkedGapId: "gap-mp-02",
              linkedRequirementId: "REQ-208",
            },
          },
        ],
      },
    ],
  },
];

const rentEasePhases = buildRentEasePhases();

export function getPhasesForProject(projectId) {
  if (projectId === RENT_EASE_PROJECT_ID) return rentEasePhases;
  return mockSchedulePhases.find((p) => p.projectId === projectId)?.phases ?? [];
}

export function getAllTasksForProject(projectId) {
  return getPhasesForProject(projectId).flatMap((phase) =>
    phase.tasks.map((task) => ({ ...task, phaseId: phase.id, phaseName: phase.name }))
  );
}

export function getScheduleTaskById(projectId, taskId) {
  return getAllTasksForProject(projectId).find((t) => t.id === taskId) ?? null;
}

// Appends a brand-new task straight into the real phases array (the
// Kanban Board's "+ Add Task" creates here), dropped into whichever
// phase's date window currently contains TODAY, or the last phase if
// none does, since a newly created task has no phase concept of its own
// on the board. Returns the same object reference that was pushed, so
// the caller can immediately reference it (e.g. to open its detail view)
// without a re-fetch.
export function addTaskToProject(projectId, task, phaseId) {
  const projectPhases = projectId === RENT_EASE_PROJECT_ID
    ? rentEasePhases
    : mockSchedulePhases.find((p) => p.projectId === projectId)?.phases;
  if (!projectPhases) return null;
  if (projectPhases.length === 0) return null;
  const activePhase =
    projectPhases.find((phase) => phase.id === phaseId)
    ?? projectPhases.find((phase) => new Date(phase.start) <= TODAY && TODAY <= new Date(phase.end))
    ?? projectPhases[projectPhases.length - 1];
  activePhase.tasks.push(task);
  return task;
}

export function removeTaskFromProject(projectId, taskId) {
  const phases = getPhasesForProject(projectId);
  for (const phase of phases) {
    const index = phase.tasks.findIndex((task) => task.id === taskId);
    if (index !== -1) {
      const [removed] = phase.tasks.splice(index, 1);
      return { task: removed, phaseId: phase.id, index };
    }
  }
  return null;
}
