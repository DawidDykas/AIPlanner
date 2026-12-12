/**
 * TaskList - manages the list of tasks with CRUD operations.
 *
 * Features:
 * - Add new tasks via input
 * - Display all tasks sorted by order
 * - Real-time status updates from WebSocket
 * - Task count and progress statistics
 */

import { useState, useCallback, useEffect } from "react";
import { Plus, ListChecks } from "lucide-react";
import { TaskItem } from "./TaskItem";
import type { Task, TaskStatus, WSTaskUpdate } from "@/types";
import { applyTaskUpdate, countTaskStats } from "@/lib/tasks";
import { useLanguage } from "@/lib/language";
import {
  fetchTasks,
  createTask,
  deleteTask,
  updateTask,
} from "@/services/api";

interface TaskListProps {
  /** Latest task update pushed over the WebSocket, if any. */
  taskUpdate: WSTaskUpdate | null;
  /** Reports derived counters so the dashboard stays in sync with the list. */
  onStatsChange?: (stats: { total: number; completed: number }) => void;
}

export function TaskList({ taskUpdate, onStatsChange }: TaskListProps) {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDescription, setNewTaskDescription] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load tasks on mount
  useEffect(() => {
    loadTasks();
  }, []);

  const loadTasks = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const response = await fetchTasks();
      setTasks(response.tasks);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("taskList.loadError"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddTask = useCallback(async () => {
    if (!newTaskTitle.trim()) return;

    try {
      setError(null);
      const created = await createTask({
        title: newTaskTitle.trim(),
        description: newTaskDescription.trim(),
      });

      // Add to local state immediately
      const newTask: Task = {
        id: created.id,
        title: created.title,
        description: newTaskDescription.trim(),
        status: created.status,
        order: tasks.length,
        summary: "",
        llm_response: "",
        confidence: null,
        created_at: created.created_at,
        updated_at: created.created_at,
        completed_at: null,
      };

      setTasks((prev) => [...prev, newTask]);
      setNewTaskTitle("");
      setNewTaskDescription("");
      setIsAdding(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("taskList.createError"));
    }
  }, [newTaskTitle, newTaskDescription, tasks.length, t]);

  const handleDeleteTask = useCallback(async (taskId: string) => {
    try {
      setError(null);
      await deleteTask(taskId);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("taskList.deleteError"));
    }
  }, [t]);

  const handleToggleTask = useCallback(
    async (taskId: string) => {
      const task = tasks.find((t) => t.id === taskId);
      if (!task) return;

      const newStatus: TaskStatus =
        task.status === "completed" ? "pending" : "completed";

      try {
        setError(null);
        await updateTask(taskId, { status: newStatus });
        setTasks((prev) =>
          prev.map((t) =>
            t.id === taskId
              ? {
                  ...t,
                  status: newStatus,
                  completed_at: newStatus === "completed" ? new Date().toISOString() : null,
                }
              : t
          )
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : t("taskList.updateError"));
      }
    },
    [tasks, t]
  );

  // Real-time updates pushed over the WebSocket.
  useEffect(() => {
    if (!taskUpdate) return;
    setTasks((prev) => applyTaskUpdate(prev, taskUpdate));
  }, [taskUpdate]);

  // Stats
  const stats = countTaskStats(tasks);
  const completedCount = stats.completed;
  const progress = stats.total > 0 ? (stats.completed / stats.total) * 100 : 0;

  useEffect(() => {
    onStatsChange?.({ total: stats.total, completed: stats.completed });
  }, [stats.total, stats.completed, onStatsChange]);

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <ListChecks size={20} className="text-primary-400" />
          <h2 className="text-lg font-semibold text-gray-100">{t("taskList.title")}</h2>
          <span className="text-xs text-gray-500 bg-gray-800 px-2 py-0.5 rounded-full">
            {completedCount}/{tasks.length}
          </span>
        </div>
        <button
          onClick={() => setIsAdding(true)}
          className="text-xs text-primary-400 hover:text-primary-300 flex items-center gap-1 transition-colors"
        >
          <Plus size={14} />
          {t("taskList.add")}
        </button>
      </div>

      {/* Progress bar */}
      {tasks.length > 0 && (
        <div className="mb-4">
          <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-primary-500 to-green-500 transition-all duration-500 ease-out rounded-full"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-xs text-gray-500 mt-1">
            {t("taskList.progress", { percent: Math.round(progress) })}
          </p>
        </div>
      )}

      {/* Error message */}
      {error && (
        <div className="mb-3 p-2 rounded-lg bg-red-900/30 border border-red-700/50 text-red-300 text-xs animate-fade-in">
          {error}
        </div>
      )}

      {/* Add task form */}
      {isAdding && (
        <div className="mb-4 p-3 rounded-xl bg-gray-800/50 border border-gray-700/50 animate-slide-in">
          <input
            type="text"
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            placeholder={t("taskList.titlePlaceholder")}
            className="w-full bg-gray-900/50 border border-gray-600/50 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-primary-500/50 mb-2"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Enter") handleAddTask();
              if (e.key === "Escape") setIsAdding(false);
            }}
          />
          <input
            type="text"
            value={newTaskDescription}
            onChange={(e) => setNewTaskDescription(e.target.value)}
            placeholder={t("taskList.descriptionPlaceholder")}
            className="w-full bg-gray-900/50 border border-gray-600/50 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-primary-500/50 mb-2"
            onKeyDown={(e) => {
              if (e.key === "Enter") handleAddTask();
              if (e.key === "Escape") setIsAdding(false);
            }}
          />
          <div className="flex gap-2 justify-end">
            <button
              onClick={() => setIsAdding(false)}
              className="px-3 py-1.5 text-xs text-gray-400 hover:text-gray-200 transition-colors"
            >
              {t("taskList.cancel")}
            </button>
            <button
              onClick={handleAddTask}
              disabled={!newTaskTitle.trim()}
              className="px-3 py-1.5 text-xs bg-primary-600 hover:bg-primary-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-white transition-colors"
            >
              {t("taskList.addConfirm")}
            </button>
          </div>
        </div>
      )}

      {/* Task list */}
      <div className="flex-1 overflow-y-auto space-y-2 pr-1">
        {isLoading ? (
          <div className="text-center text-gray-500 text-sm py-8">
            {t("taskList.loading")}
          </div>
        ) : tasks.length === 0 ? (
          <div className="text-center text-gray-500 text-sm py-8">
            <ListChecks size={32} className="mx-auto mb-2 opacity-50" />
            {t("taskList.empty")}
          </div>
        ) : (
          tasks.map((task) => (
            <TaskItem
              key={task.id}
              task={task}
              onToggle={handleToggleTask}
              onDelete={handleDeleteTask}
            />
          ))
        )}
      </div>
    </div>
  );
}
