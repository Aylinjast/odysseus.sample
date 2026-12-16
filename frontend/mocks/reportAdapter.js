import { PERSONAL_WORKSPACE_ID } from "@/models/constants";
import { getTodayIso } from "@/utils/calendar";
import { getDisplayName } from "@/utils/profile";
import { delay, readDb, requireSessionUserId } from "./mockDb";

// Computes workspace analytics in mock mode matching the FastAPI /reports/summary contract.
export async function getReportSummary({ workspaceId = PERSONAL_WORKSPACE_ID }) {
  await delay();
  const userId = requireSessionUserId();
  const db = readDb();
  const todayIso = getTodayIso("Asia/Tehran");
  const isPersonal = workspaceId === PERSONAL_WORKSPACE_ID;

  const tasks = db.tasks.filter((t) =>
    isPersonal ? t.workspaceId === PERSONAL_WORKSPACE_ID && t.createdBy === userId : t.workspaceId === workspaceId
  );
  const projects = db.projects.filter((p) =>
    isPersonal ? p.workspaceId === PERSONAL_WORKSPACE_ID && p.createdBy === userId : p.workspaceId === workspaceId
  );

  const byStatus = { todo: 0, inProgress: 0, inReview: 0, done: 0 };
  const byPriority = { low: 0, medium: 0, high: 0, urgent: 0 };
  const overdueTasks = [];

  tasks.forEach((task) => {
    if (task.status in byStatus) byStatus[task.status] += 1;
    if (task.priority in byPriority) byPriority[task.priority] += 1;
    if (task.status !== "done" && task.dueDate && task.dueDate < todayIso) {
      overdueTasks.push(task);
    }
  });

  const total = tasks.length;
  const done = byStatus.done;
  const completionRate = total > 0 ? Math.round((done / total) * 100) : 0;

  const projectBreakdown = projects.map((proj) => {
    const linked = tasks.filter((t) => t.projectId === proj.id);
    const doneTasks = linked.filter((t) => t.status === "done").length;
    const totalTasks = linked.length;
    return {
      id: proj.id,
      name: proj.name,
      status: proj.status,
      dueDate: proj.dueDate,
      totalTasks,
      doneTasks,
      progress: totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0,
    };
  });

  const members = isPersonal
    ? []
    : db.memberships
        .filter((m) => m.organizationId === workspaceId)
        .map((m) => {
          const u = db.users.find((item) => item.id === m.userId);
          const assigned = tasks.filter((t) => t.assigneeId === m.userId);
          return {
            userId: m.userId,
            name: getDisplayName(u) || u?.email || m.userId,
            avatarUrl: u?.avatarUrl ?? null,
            role: m.role,
            assignedTotal: assigned.length,
            assignedDone: assigned.filter((t) => t.status === "done").length,
            assignedOverdue: assigned.filter(
              (t) => t.status !== "done" && t.dueDate && t.dueDate < todayIso
            ).length,
          };
        });

  return {
    generatedAt: new Date().toISOString(),
    referenceDate: todayIso,
    kpi: {
      total,
      todo: byStatus.todo,
      inProgress: byStatus.inProgress + byStatus.inReview,
      done,
      overdue: overdueTasks.length,
      completionRate,
    },
    byStatus,
    byPriority,
    projects: projectBreakdown,
    members,
    overdueTasks: overdueTasks.slice(0, 15),
  };
}
