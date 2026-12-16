"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import * as taskService from "@/services/taskService";
import { sortTasks } from "@/models/task";
import { useAuth } from "@/context/AuthContext";
import { useWorkspace } from "@/context/WorkspaceContext";

const TaskContext = createContext(null);

export function TaskProvider({ children }) {
  const { user } = useAuth();
  const { activeWorkspace, status: workspaceStatus } = useWorkspace();
  const userId = user?.id ?? null;
  const workspaceId = activeWorkspace.id;

  const [tasks, setTasks] = useState([]);
  const [status, setStatus] = useState("idle");
  const requestRef = useRef(0);
  const workspaceRef = useRef(workspaceId);
  workspaceRef.current = workspaceId;

  const load = useCallback(async () => {
    const requestId = ++requestRef.current;
    setStatus("loading");
    try {
      const list = await taskService.listTasks({ workspaceId });
      if (requestRef.current !== requestId) return;
      setTasks(sortTasks(list));
      setStatus("ready");
    } catch {
      if (requestRef.current === requestId) setStatus("error");
    }
  }, [workspaceId]);

  useEffect(() => {
    setTasks([]);
    if (!userId || workspaceStatus !== "ready") {
      requestRef.current += 1;
      setStatus(userId ? "loading" : "idle");
      return;
    }
    load();
  }, [userId, workspaceStatus, load]);

  const createTask = useCallback(async (values) => {
    const task = await taskService.createTask({ ...values, workspaceId: workspaceRef.current });
    if (task.workspaceId === workspaceRef.current) {
      setTasks((list) => sortTasks([...list, task]));
    }
    return task;
  }, []);

  const updateTask = useCallback(async (taskId, patch) => {
    const task = await taskService.updateTask(taskId, patch);
    setTasks((list) => sortTasks(list.map((item) => (item.id === task.id ? task : item))));
    return task;
  }, []);

  const deleteTask = useCallback(async (taskId) => {
    await taskService.deleteTask(taskId);
    setTasks((list) => list.filter((item) => item.id !== taskId));
  }, []);

  const tasksByDate = useMemo(
    () =>
      tasks.reduce((groups, task) => {
        if (!task.dueDate) return groups;
        (groups[task.dueDate] ||= []).push(task);
        return groups;
      }, {}),
    [tasks]
  );

  const value = useMemo(
    () => ({ tasks, tasksByDate, status, reload: load, createTask, updateTask, deleteTask }),
    [tasks, tasksByDate, status, load, createTask, updateTask, deleteTask]
  );

  return <TaskContext.Provider value={value}>{children}</TaskContext.Provider>;
}

export function useTasks() {
  const context = useContext(TaskContext);
  if (!context) throw new Error("useTasks must be used inside <TaskProvider>");
  return context;
}
