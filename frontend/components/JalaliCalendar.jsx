"use client";

import { useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/context/AuthContext";
import { useTasks } from "@/context/TaskContext";
import { usePreferences } from "@/context/PreferencesContext";
import { usePermissions } from "@/context/WorkspaceContext";
import { useToast } from "@/context/ToastContext";
import { useFormatters } from "@/i18n/useFormatters";
import { useClickOutside } from "@/hooks/useClickOutside";
import { PERMISSIONS } from "@/utils/permissions";
import {
  addDays,
  addMonths,
  getMonthGrid,
  getTodayIso,
  getWeekDays,
  getWeekStart,
  getWeekdayNames,
  isWeekend,
} from "@/utils/calendar";
import Button from "./Button";
import Icon from "./Icon";
import { SegmentedControl } from "./FormControls";
import TaskFormModal from "./TaskFormModal";
import { ConfirmDialog } from "./Modal";

const HOURS = Array.from({ length: 14 }, (_, i) => i + 7); // 07:00 .. 20:00

// Full bilingual Jalali / Gregorian calendar with Month, Week, Day views, RBAC checks, and Task CRUD.
export default function JalaliCalendar() {
  const t = useTranslations();
  const { user } = useAuth();
  const { tasksByDate, deleteTask } = useTasks();
  const { calendar, timeZone } = usePreferences();
  const { can } = usePermissions();
  const { showToast } = useToast();
  const fmt = useFormatters();

  const canCreate = can(PERMISSIONS.TASK_CREATE);
  const canEdit = can(PERMISSIONS.TASK_EDIT);
  const canDeleteTask = (task) => can(PERMISSIONS.TASK_DELETE, { isCreator: task.createdBy === user?.id });

  const todayIso = useMemo(() => getTodayIso(timeZone), [timeZone]);
  const [cursorIso, setCursorIso] = useState(todayIso);
  const [view, setView] = useState("month"); // month | week | day

  const [formState, setFormState] = useState({ open: false, task: null, date: "", time: "" });
  const [popover, setPopover] = useState(null); // { task, x, y }
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const popoverRef = useRef(null);
  useClickOutside(popoverRef, () => setPopover(null), Boolean(popover));

  const weekStart = getWeekStart(calendar);
  const weekdayNames = useMemo(() => getWeekdayNames(fmt.locale, weekStart), [fmt.locale, weekStart]);
  const monthCells = useMemo(() => getMonthGrid(cursorIso, calendar, weekStart), [cursorIso, calendar, weekStart]);
  const weekCells = useMemo(() => getWeekDays(cursorIso, calendar, weekStart), [cursorIso, calendar, weekStart]);

  const titleText = useMemo(() => {
    if (view === "day") {
      return fmt.dateKey(cursorIso, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
    }
    return fmt.dateKey(cursorIso, { year: "numeric", month: "long" });
  }, [cursorIso, view, fmt]);

  const step = (direction) => {
    setPopover(null);
    if (view === "month") setCursorIso((iso) => addMonths(iso, direction, calendar));
    else if (view === "week") setCursorIso((iso) => addDays(iso, direction * 7));
    else setCursorIso((iso) => addDays(iso, direction));
  };

  const openNewTask = (dateIso, timeStr = "") => {
    if (!canCreate) return;
    setPopover(null);
    setFormState({ open: true, task: null, date: dateIso, time: timeStr });
  };

  const openTaskPopover = (event, task) => {
    event.stopPropagation();
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.max(12, Math.min(rect.left, window.innerWidth - 292));
    const y = Math.max(12, Math.min(rect.bottom + 6, window.innerHeight - 230));
    setPopover({ task, x, y });
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteTask(deleteTarget.id);
      showToast(t("tasks.deleted"));
      setDeleteTarget(null);
      setPopover(null);
    } finally {
      setDeleting(false);
    }
  };

  const dayTasks = tasksByDate[cursorIso] ?? [];

  return (
    <>
      <div className="calendar">
        <div className="calendar__toolbar">
          <div className="calendar__nav">
            <Button
              variant="secondary"
              size="sm"
              iconOnly
              aria-label={t("calendar.previous")}
              onClick={() => step(-1)}
            >
              <Icon name="chevronLeft" />
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setCursorIso(todayIso)}>
              {t("calendar.today")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              iconOnly
              aria-label={t("calendar.next")}
              onClick={() => step(1)}
            >
              <Icon name="chevronRight" />
            </Button>
          </div>

          <h2 className="calendar__title">{titleText}</h2>

          <div className="calendar__toolbar-end">
            <SegmentedControl
              ariaLabel={t("calendar.title")}
              value={view}
              onChange={setView}
              options={[
                { value: "month", label: t("calendar.views.month") },
                { value: "week", label: t("calendar.views.week") },
                { value: "day", label: t("calendar.views.day") },
              ]}
            />
            {canCreate && (
              <Button variant="primary" size="sm" onClick={() => openNewTask(cursorIso)}>
                {t("calendar.addTask")}
              </Button>
            )}
          </div>
        </div>

        {(view === "month" || view === "week") && (
          <>
            <div className="calendar__weekdays">
              {weekdayNames.map((name) => (
                <div key={name} className="calendar__weekday">
                  {name}
                </div>
              ))}
            </div>

            <div className={`calendar__grid ${view === "week" ? "calendar__grid--week" : ""}`}>
              {(view === "month" ? monthCells : weekCells).map((cell) => {
                const cellTasks = tasksByDate[cell.iso] ?? [];
                const visible = view === "month" ? cellTasks.slice(0, 3) : cellTasks;
                const extra = cellTasks.length - visible.length;
                const isToday = cell.iso === todayIso;
                const weekend = isWeekend(cell.iso, calendar);

                const cellClasses = [
                  "calendar__cell",
                  !cell.inMonth ? "calendar__cell--outside" : "",
                  isToday ? "calendar__cell--today" : "",
                  weekend ? "calendar__cell--weekend" : "",
                ]
                  .filter(Boolean)
                  .join(" ");

                return (
                  <div
                    key={cell.iso}
                    className={cellClasses}
                    role="button"
                    tabIndex={0}
                    onClick={() => openNewTask(cell.iso)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openNewTask(cell.iso);
                      }
                    }}
                  >
                    <span className="calendar__day-number">{fmt.number(cell.day, { useGrouping: false })}</span>
                    {visible.map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        className={`task-pill ${task.status === "done" ? "task-pill--done" : ""}`}
                        data-priority={task.priority}
                        onClick={(e) => openTaskPopover(e, task)}
                      >
                        {task.dueTime ? `${fmt.number(Number(task.dueTime.slice(0, 2)), { useGrouping: false })}:${task.dueTime.slice(3)} ` : ""}
                        {task.title}
                      </button>
                    ))}
                    {extra > 0 && (
                      <span className="calendar__more">
                        {t("calendar.moreTasks", { count: fmt.number(extra) })}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {view === "day" && (
          <div className="calendar__day">
            <div className="calendar__hour">
              <div className="calendar__hour-label">{t("calendar.allDay")}</div>
              <div className="calendar__hour-slot" onClick={() => openNewTask(cursorIso)}>
                {dayTasks
                  .filter((task) => !task.dueTime)
                  .map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      className={`task-pill ${task.status === "done" ? "task-pill--done" : ""}`}
                      data-priority={task.priority}
                      onClick={(e) => openTaskPopover(e, task)}
                    >
                      {task.title}
                    </button>
                  ))}
              </div>
            </div>

            {HOURS.map((hour) => {
              const hourKey = String(hour).padStart(2, "0");
              const isWorking = hour >= 9 && hour <= 17;
              const slotTasks = dayTasks.filter((task) => task.dueTime?.startsWith(`${hourKey}:`));

              return (
                <div
                  key={hour}
                  className={`calendar__hour ${isWorking ? "calendar__hour--working" : ""}`}
                >
                  <div className="calendar__hour-label ltr-isolate">{`${hourKey}:00`}</div>
                  <div
                    className="calendar__hour-slot"
                    onClick={() => openNewTask(cursorIso, `${hourKey}:00`)}
                  >
                    {slotTasks.map((task) => (
                      <button
                        key={task.id}
                        type="button"
                        className={`task-pill ${task.status === "done" ? "task-pill--done" : ""}`}
                        data-priority={task.priority}
                        onClick={(e) => openTaskPopover(e, task)}
                      >
                        {task.title}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {popover && (
        <div
          ref={popoverRef}
          className="calendar-popover"
          style={{ left: popover.x, top: popover.y }}
          role="dialog"
          aria-label={t("calendar.taskDetails")}
        >
          <div className="calendar-popover__head">
            <span className="calendar-popover__title">{popover.task.title}</span>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              aria-label={t("common.close")}
              onClick={() => setPopover(null)}
            >
              <Icon name="close" />
            </Button>
          </div>

          <div className="calendar-popover__rows">
            <div className="calendar-popover__row">
              <span>{t("tasks.dueDate")}</span>
              <span>{popover.task.dueDate ? fmt.dateKey(popover.task.dueDate) : t("tasks.noDate")}</span>
            </div>
            <div className="calendar-popover__row">
              <span>{t("tasks.priority")}</span>
              <span className={`badge badge--${popover.task.priority}`}>
                {t(`tasks.priorities.${popover.task.priority}`)}
              </span>
            </div>
            <div className="calendar-popover__row">
              <span>{t("tasks.status")}</span>
              <span className="badge">{t(`tasks.statuses.${popover.task.status}`)}</span>
            </div>
          </div>

          {(canEdit || canDeleteTask(popover.task)) && (
            <div className="calendar-popover__actions">
              {canEdit && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    const target = popover.task;
                    setPopover(null);
                    setFormState({ open: true, task: target, date: "", time: "" });
                  }}
                >
                  <Icon name="edit" />
                  <span>{t("common.edit")}</span>
                </Button>
              )}
              {canDeleteTask(popover.task) && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setDeleteTarget(popover.task)}
                >
                  <Icon name="trash" />
                  <span>{t("common.delete")}</span>
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      <TaskFormModal
        open={formState.open}
        task={formState.task}
        initialDate={formState.date}
        initialTime={formState.time}
        onClose={() => setFormState({ open: false, task: null, date: "", time: "" })}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t("tasks.deleteConfirmTitle")}
        message={deleteTarget ? t("tasks.deleteConfirmMessage", { title: deleteTarget.title }) : ""}
        confirmLabel={t("common.delete")}
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
