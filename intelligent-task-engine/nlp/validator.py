def validate_tasks(tasks):
    errors = []
    ids = [t.get("task_id") for t in tasks]
    if len(ids) != len(set(ids)):
        errors.append("Duplicate task IDs found.")
    known = set(ids)
    for task in tasks:
        if not task.get("task_name"):
            errors.append(f"{task.get('task_id')}: task name is empty.")
        if not task.get("resource_roles"):
            errors.append(f"{task.get('task_id')}: no resource role recommended.")
        for dep in task.get("depends_on", []):
            if dep not in known:
                errors.append(f"{task.get('task_id')}: unknown dependency {dep}.")
            if dep == task.get("task_id"):
                errors.append(f"{task.get('task_id')}: task cannot depend on itself.")
    return {"valid": len(errors) == 0, "errors": errors}
