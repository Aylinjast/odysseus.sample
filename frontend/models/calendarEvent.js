export function taskToCalendarEvent(task) {
  if (!task.dueDate) return null;
  return {
    id: `event_${task.id}`,
    taskId: task.id,
    title: task.title,
    date: task.dueDate,
    time: task.dueTime ?? null,
    priority: task.priority,
    status: task.status,
    workspaceId: task.workspaceId,
  };
}

export function groupEventsByDate(events) {
  return events.reduce((groups, event) => {
    if (!groups[event.date]) groups[event.date] = [];
    groups[event.date].push(event);
    return groups;
  }, {});
}
