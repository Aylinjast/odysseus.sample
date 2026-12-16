// Backend contract (FastAPI):
//   GET /reports/summary?workspace_id=... -> { generatedAt, referenceDate, kpi, byStatus, byPriority, projects, members, overdueTasks }
import { USE_MOCK, request } from "./apiClient";
import * as reportAdapter from "@/mocks/reportAdapter";

// Fetches workspace analytics summary from the server.
export async function getReportSummary({ workspaceId }) {
  if (USE_MOCK) return reportAdapter.getReportSummary({ workspaceId });
  return request("/reports/summary", { query: { workspaceId } });
}
