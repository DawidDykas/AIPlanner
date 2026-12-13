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
  /** Profile whose tasks are shown; null while profiles load. */
  profileId: string | null;
  /** Bumped after a profile reset to force a reload. */
  refreshKey: number;
  /** Latest task update pushed over the WebSocket, if any. */
  taskUpdate: WSTaskUpdate | null;
  /** Reports derived counters so the dashboard stays in sync with the list. */
  onStatsChange?: (stats: { total: number; completed: number }) => void;
  /** Lets the profile list refresh its task counters. */
  onTasksChanged?: () => void;
}

export function TaskList({
  profileId,
  refreshKey,
  taskUpdate,
  onStatsChange,
  onTasksChanged,
}: TaskListProps) {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDescription, setNewTaskDescription] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Reload when the active profile changes or a reset was applied.
  useEffect(() => {
    void loadTasks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, refreshKey]);

  const loadTasks = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const response = await fetchTasks(profileId ?? undefined);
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
        profile_id: profileId ?? undefined,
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
      onTasksChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("taskList.createError"));
    }
  }, [newTaskTitle, newTaskDescription, tasks.length, profileId, onTasksChanged, t]);

  const handleDeleteTask = useCallback(async (taskId: string) => {
    try {
      setError(null);
      await deleteTask(taskId);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      onTasksChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("taskList.deleteError"));
    }
  }, [onTasksChanged, t]);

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
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="mb-4 flex items-end justify-between border-b border-line pb-3">
        <div>
          <p className="label-micro">{t("taskList.title")}</p>
          <p className="mt-1 font-display text-2xl font-semibold leading-none">
            {completedCount}
            <span className="ml-1.5 font-mono text-[11px] font-normal text-faint">
              / {tasks.length}
            </span>
          </p>
        </div>
        <button
          onClick={() => setIsAdding(true)}
          className="flex items-center gap-1 pb-0.5 font-mono text-[10px] uppercase tracking-widest text-primary-300 transition-colors hover:text-primary-200"
        >
          <Plus size={12} />
          {t("taskList.add")}
        </button>
      </div>

      {/* Progress */}
      {tasks.length > 0 && (
        <div className="mb-4">
          <div className="h-px w-full bg-ink-800">
            <div
              className="h-px bg-primary-500 transition-all duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-1.5 flex justify-between font-mono text-[10px] text-faint">
            <span>{t("taskList.progress", { percent: Math.round(progress) })}</span>
            <span>
              {completedCount}/{tasks.length}
            </span>
          </div>
        </div>
      )}

      {/* Error message */}
      {error && (
        <div className="mb-3 animate-fade-in border-l-2 border-coral bg-coral/5 px-2 py-1.5 text-xs text-coral">
          {error}
        </div>
      )}

      {/* Add task form */}
      {isAdding && (
        <div className="mb-4 animate-slide-in rounded-lg border border-line bg-ink-900 p-3">
          <input
            type="text"
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            placeholder={t("taskList.titlePlaceholder")}
            className="mb-2 w-full rounded-md border border-line bg-ink-850 px-3 py-2 text-sm text-paper placeholder-faint focus:border-primary-500 focus:outline-none"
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
            className="mb-2 w-full rounded-md border border-line bg-ink-850 px-3 py-2 text-sm text-paper placeholder-faint focus:border-primary-500 focus:outline-none"
            onKeyDown={(e) => {
              if (e.key === "Enter") handleAddTask();
              if (e.key === "Escape") setIsAdding(false);
            }}
          />
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setIsAdding(false)}
              className="px-2 py-1.5 font-mono text-[10px] uppercase tracking-widest text-faint transition-colors hover:text-paper"
            >
              {t("taskList.cancel")}
            </button>
            <button
              onClick={handleAddTask}
              disabled={!newTaskTitle.trim()}
              className="rounded-md bg-primary-500 px-3 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-primary-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {t("taskList.addConfirm")}
            </button>
          </div>
        </div>
      )}

      {/* Ledger */}
      <div className="flex-1 overflow-y-auto">
        {isLoading ? (
          <div className="py-8 text-center font-mono text-[10px] uppercase tracking-widest text-faint">
            {t("taskList.loading")}
          </div>
        ) : tasks.length === 0 ? (
          <div className="border border-dashed border-line px-4 py-8 text-center">
            <ListChecks size={22} className="mx-auto mb-2 text-faint" />
            <p className="text-xs text-faint">{t("taskList.empty")}</p>
          </div>
        ) : (
          <div className="border-t border-line">
            {tasks.map((task, index) => (
              <TaskItem
                key={task.id}
                task={task}
                index={index}
                onToggle={handleToggleTask}
                onDelete={handleDeleteTask}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
