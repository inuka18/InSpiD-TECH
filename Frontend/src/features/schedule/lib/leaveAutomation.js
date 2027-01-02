export function getLeaveLabel(leaveType, leaveHours) {
  if (leaveType === "custom") return `${Number(leaveHours) || 0}h custom`;
  if (leaveType === "half-day") return "Half day";
  return "Full day";
}
