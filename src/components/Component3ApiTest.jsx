
import { useEffect, useState } from "react";
import {
  checkApiHealth,
  getProjectStatus,
} from "../services/component3Api";

export default function Component3ApiTest() {
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function testConnection() {
      try {
        const health = await checkApiHealth();
        const project = await getProjectStatus("PROJECT-001");

        setResult({ health, project });
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }

    testConnection();
  }, []);

  if (loading) return <p>Connecting to Python API...</p>;
  if (error) return <p>API connection failed: {error}</p>;

  return (
    <div style={{ padding: "20px" }}>
      <h2>Component 3 API Connection</h2>
      <p>API: {result.health.message}</p>
      <p>Project: {result.project.project_name}</p>
      <p>Requirements: {result.project.summary.requirement_count}</p>
      <p>Parent tasks: {result.project.summary.parent_task_count}</p>
      <p>Subtasks: {result.project.summary.subtask_count}</p>
      <p>
        Estimated effort:{" "}
        {result.project.summary.total_estimated_effort_hours} hours
      </p>
      <p>PM status: {result.project.approval_details.status}</p>
    </div>
  );
}
