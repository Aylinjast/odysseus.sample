"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useWorkspace } from "@/context/WorkspaceContext";
import { useTasks } from "@/context/TaskContext";
import { useToast } from "@/context/ToastContext";
import { useFormatters } from "@/i18n/useFormatters";
import * as reportService from "@/services/reportService";
import { WORKSPACE_TYPES } from "@/models/constants";
import { getErrorMessageKey } from "@/utils/errors";
import Avatar from "@/components/Avatar";
import Button from "@/components/Button";
import Icon from "@/components/Icon";

const STATUS_BARS = [
  { key: "todo", tone: "muted" },
  { key: "inProgress", tone: "info" },
  { key: "inReview", tone: "gold" },
  { key: "done", tone: "primary" },
];

const PRIORITY_BARS = [
  { key: "low", tone: "muted" },
  { key: "medium", tone: "info" },
  { key: "high", tone: "warning" },
  { key: "urgent", tone: "danger" },
];

// Escapes a cell for RFC 4180 CSV export.
function csvCell(value) {
  const str = String(value ?? "");
  return `"${str.replace(/"/g, '""')}"`;
}

// Full Analytics & Reports dashboard driven by authoritative server-side Tehran dates and aggregations.
export default function ReportsPage() {
  const t = useTranslations();
  const { activeWorkspace } = useWorkspace();
  const { tasks } = useTasks();
  const { showToast } = useToast();
  const fmt = useFormatters();

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  const isOrg = activeWorkspace.type === WORKSPACE_TYPES.ORGANIZATION;

  // Fetches live aggregated metrics from the backend /reports/summary endpoint.
  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const data = await reportService.getReportSummary({ workspaceId: activeWorkspace.id });
      setReport(data);
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace.id, showToast, t]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  // Exports active workspace tasks as a UTF-8 BOM CSV so Persian text renders cleanly in Excel.
  const handleExportCsv = () => {
    const headers = [
      t("reports.csvHeaders.title"),
      t("reports.csvHeaders.status"),
      t("reports.csvHeaders.priority"),
      t("reports.csvHeaders.dueDate"),
    ];
    const rows = tasks.map((item) => [
      item.title,
      t(`tasks.statuses.${item.status}`),
      t(`tasks.priorities.${item.priority}`),
      item.dueDate ? fmt.dateKey(item.dueDate) : "",
    ]);
    const csv = "\uFEFF" + [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `odysseus-report-${report?.referenceDate || "export"}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast(t("reports.exported"));
  };

  const kpi = report?.kpi ?? { total: 0, inProgress: 0, done: 0, overdue: 0, completionRate: 0 };
  const byStatus = report?.byStatus ?? { todo: 0, inProgress: 0, inReview: 0, done: 0 };
  const byPriority = report?.byPriority ?? { low: 0, medium: 0, high: 0, urgent: 0 };
  const projectList = Array.isArray(report?.projects) ? report.projects : [];
  const memberList = Array.isArray(report?.members) ? report.members : [];
  const overdueList = Array.isArray(report?.overdueTasks) ? report.overdueTasks : [];
  const denominator = Math.max(1, kpi.total);

  return (
    <div className="page">
      <div className="page__header">
        <div>
          <h1 className="page__title">{t("reports.title")}</h1>
          <p className="page__subtitle">
            {t("reports.subtitle")}
            {report?.referenceDate && (
              <>
                {" — "}
                {t("reports.referenceDate", { date: fmt.dateKey(report.referenceDate) })}
              </>
            )}
          </p>
        </div>

        <div className="page__actions">
          <Button variant="secondary" size="sm" loading={loading} onClick={loadReport}>
            <span>{t("reports.refresh")}</span>
          </Button>
          <Button variant="primary" size="sm" disabled={tasks.length === 0} onClick={handleExportCsv}>
            <Icon name="chart" />
            <span>{t("reports.exportCsv")}</span>
          </Button>
        </div>
      </div>

      {loading && !report ? (
        <div className="card">
          <div className="empty-state">
            <span className="spinner" aria-hidden="true" />
            <span>{t("common.loading")}</span>
          </div>
        </div>
      ) : (
        <>
          <section className="grid grid--kpi">
            <div className="card kpi">
              <span className="kpi__label">{t("reports.kpi.total")}</span>
              <span className="kpi__value">{fmt.number(kpi.total)}</span>
            </div>
            <div className="card kpi">
              <span className="kpi__label">{t("reports.kpi.inProgress")}</span>
              <span className="kpi__value">{fmt.number(kpi.inProgress)}</span>
            </div>
            <div className="card kpi">
              <span className="kpi__label">{t("reports.kpi.done")}</span>
              <span className="kpi__value">{fmt.number(kpi.done)}</span>
            </div>
            <div className="card kpi">
              <span className="kpi__label">{t("reports.kpi.overdue")}</span>
              <span className="kpi__value">{fmt.number(kpi.overdue)}</span>
            </div>
            <div className="card kpi">
              <span className="kpi__label">{t("reports.kpi.completionRate")}</span>
              <span className="kpi__value">{fmt.percent((kpi.completionRate || 0) / 100)}</span>
            </div>
          </section>

          <section className="reports-grid">
            <article className="card">
              <div className="card__header">
                <h2 className="card__title">{t("reports.statusBreakdown")}</h2>
              </div>
              <div className="card__body bar-chart">
                {STATUS_BARS.map(({ key, tone }) => {
                  const count = Number(byStatus[key]) || 0;
                  const pct = Math.round((count / denominator) * 100);
                  return (
                    <div key={key} className="bar-chart__row">
                      <div className="bar-chart__head">
                        <span>{t(`tasks.statuses.${key}`)}</span>
                        <strong>
                          {fmt.number(count)} ({fmt.percent(pct / 100)})
                        </strong>
                      </div>
                      <div className="bar-chart__track">
                        <div
                          className={`bar-chart__fill ${tone !== "primary" ? `bar-chart__fill--${tone}` : ""}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </article>

            <article className="card">
              <div className="card__header">
                <h2 className="card__title">{t("reports.priorityBreakdown")}</h2>
              </div>
              <div className="card__body bar-chart">
                {PRIORITY_BARS.map(({ key, tone }) => {
                  const count = Number(byPriority[key]) || 0;
                  const pct = Math.round((count / denominator) * 100);
                  return (
                    <div key={key} className="bar-chart__row">
                      <div className="bar-chart__head">
                        <span>{t(`tasks.priorities.${key}`)}</span>
                        <strong>
                          {fmt.number(count)} ({fmt.percent(pct / 100)})
                        </strong>
                      </div>
                      <div className="bar-chart__track">
                        <div
                          className={`bar-chart__fill bar-chart__fill--${tone}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </article>
          </section>

          <section className="card">
            <div className="card__header">
              <h2 className="card__title">{t("reports.projectProgress")}</h2>
              <span className="badge">{fmt.number(projectList.length)}</span>
            </div>
            <div className="card__body">
              {projectList.length === 0 ? (
                <p className="text-muted">{t("reports.noProjects")}</p>
              ) : (
                <div className="bar-chart">
                  {projectList.map((proj) => (
                    <div key={proj.id} className="bar-chart__row">
                      <div className="bar-chart__head">
                        <div className="inline-stack">
                          <strong>{proj.name}</strong>
                          <span className={`badge badge--${proj.status}`}>
                            {t(`projects.statuses.${proj.status}`)}
                          </span>
                        </div>
                        <span>
                          {fmt.number(proj.doneTasks)}/{fmt.number(proj.totalTasks)} (
                          {fmt.percent((proj.progress || 0) / 100)})
                        </span>
                      </div>
                      <div className="bar-chart__track">
                        <div className="bar-chart__fill" style={{ width: `${proj.progress || 0}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {isOrg && (
            <section className="card">
              <div className="card__header">
                <h2 className="card__title">{t("reports.teamWorkload")}</h2>
                <span className="badge">{fmt.number(memberList.length)}</span>
              </div>
              {memberList.length === 0 ? (
                <div className="card__body">
                  <p className="text-muted">{t("reports.noMembers")}</p>
                </div>
              ) : (
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t("reports.member")}</th>
                        <th>{t("reports.role")}</th>
                        <th>{t("reports.assigned")}</th>
                        <th>{t("reports.completed")}</th>
                        <th>{t("reports.overdue")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {memberList.map((m) => (
                        <tr key={m.userId}>
                          <td>
                            <div className="inline-stack">
                              <Avatar user={{ displayName: m.name, avatarUrl: m.avatarUrl }} size="sm" />
                              <strong>{m.name}</strong>
                            </div>
                          </td>
                          <td>
                            <span className="badge">{t(`workspace.roles.${m.role}`)}</span>
                          </td>
                          <td>{fmt.number(m.assignedTotal)}</td>
                          <td>{fmt.number(m.assignedDone)}</td>
                          <td>{fmt.number(m.assignedOverdue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          <section className="card">
            <div className="card__header">
              <h2 className="card__title">{t("reports.overdueTitle")}</h2>
              <span className="badge badge--urgent">{fmt.number(overdueList.length)}</span>
            </div>
            <div className="card__body">
              {overdueList.length === 0 ? (
                <p className="text-secondary">{t("reports.noOverdue")}</p>
              ) : (
                <div className="task-list">
                  {overdueList.map((task) => (
                    <div key={task.id} className="task-row">
                      <div className="task-row__main">
                        <strong className="truncate">{task.title}</strong>
                      </div>
                      <div className="task-row__meta">
                        <span className={`badge badge--${task.priority}`}>
                          {t(`tasks.priorities.${task.priority}`)}
                        </span>
                        <span className="badge">{t(`tasks.statuses.${task.status}`)}</span>
                        {task.dueDate && (
                          <span className="kanban-card__date">{fmt.dateKey(task.dueDate)}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
