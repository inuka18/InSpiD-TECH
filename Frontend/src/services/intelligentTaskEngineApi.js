
const API_BASE_URL = "http://127.0.0.1:8001";

export async function getProjectStatus(projectId = "PROJECT-001") {
  try {
    const response = await fetch(
      `${API_BASE_URL}/api/projects/${projectId}/status`
    );

    if (!response.ok) {
      throw new Error(`API request failed: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error("Intelligent Task Engine API error:", error);
    throw error;
  }
}

export async function checkApiHealth() {
  const response = await fetch(`${API_BASE_URL}/health`);

  if (!response.ok) {
    throw new Error("Intelligent Task Engine API is unavailable");
  }

  return await response.json();
}
