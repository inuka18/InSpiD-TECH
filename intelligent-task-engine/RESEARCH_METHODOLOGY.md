# Research methodology notes

## Rule-based dependency confidence

Version 7 assigns confidence scores from manually specified dependency rules.
These scores are heuristic rule-strength values, not trained or calibrated
machine-learning probabilities. The current implementation does not learn from
an annotated dataset or perform probability calibration. Research results
should describe them as rule-based confidence scores unless a separately
validated calibration method is introduced.

## Parallel execution candidates

Version 6 groups tasks at the same dependency level as parallel candidates.
This only indicates that the dependency graph does not order those tasks
relative to one another; it does not guarantee they can run concurrently.
Actual scheduling must also account for team capacity, skills, and resource
availability.

## Dependency and independence assumptions

The planner reports dependency edges as required sequencing, task pairs with
no dependency path as independent, and same-level tasks as parallel candidates.
A topological order is only one valid linear representation of the graph; it
does not impose an order on independent tasks.

Subtask rules are action- and context-specific. For account creation, interface
design and API implementation are treated as independent only when they can
proceed from a stable requirement/API contract; the final test depends on both
implementation paths. This assumption should be revised if the target workflow
requires the interface design to establish the API contract first. The same
independence must not be generalized to every UI/API task pair.
