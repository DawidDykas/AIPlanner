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
import { Plus, ListChecks, Trash2 } from "lucide-react";
import { clsx } from "clsx";
import { TaskItem } from "./TaskItem";
import type { Task, TaskStatus } from "@/types";
import {
  fetchTasks,
  createTask,
  deleteTask,
  updateTask,
} from "@/services/api";

export function TaskList() {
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
      setError(err instanceof Error ? err.message : "Failed to load tasks");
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
        order: tasks.length,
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
      setError(err instanceof Error ? err.message : "Failed to create task");
    }
  }, [newTaskTitle, newTaskDescription, tasks.length]);

  const handleDeleteTask = useCallback(async (taskId: string) => {
    try {
      setError(null);
      await deleteTask(taskId);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete task");
    }
  }, []);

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
        setError(err instanceof Error ? err.message : "Failed to update task");
      }
    },
    [tasks]
  );

  // WebSocket pushes task updates - this function is called from parent
  const handleTaskUpdateFromWS = useCallback(
    (taskId: string, status: TaskStatus, summary: string, llmResponse: string, confidence: number) => {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                status,
                summary,
                llm_response: llmResponse,
                confidence,
                completed_at: status === "completed" ? new Date().toISOString() : t.completed_at,
              }
            : t
        )
      );
    },
    []
  );

  // Expose handler via window for parent component to call
  useEffect(() => {
    (window as unknown as Record<string, unknown>).__taskListUpdateHandler = handleTaskUpdateFromWS;
    return () => {
      delete (window as unknown as Record<string, unknown>).__taskListUpdateHandler;
    };
  }, [handleTaskUpdateFromWS]);

  // Stats
  const completedCount = tasks.filter((t) => t.status === "completed").length;
  const progress = tasks.length > 0 ? (completedCount / tasks.length) * 100 : 0;

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <ListChecks size={20} className="text-primary-400" />
          <h2 className="text-lg font-semibold text-gray-100">Taski</h2>
          <span className="text-xs text-gray-500 bg-gray-800 px-2 py-0.5 rounded-full">
            {completedCount}/{tasks.length}
          </span>
        </div>
        <button
          onClick={() => setIsAdding(true)}
          className="text-xs text-primary-400 hover:text-primary-300 flex items-center gap-1 transition-colors"
        >
          <Plus size={14} />
          Dodaj task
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
            {Math.round(progress)}% ukończone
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
            placeholder="Nazwa taska..."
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
            placeholder="Opis (opcjonalny)..."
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
              Anuluj
            </button>
            <button
              onClick={handleAddTask}
              disabled={!newTaskTitle.trim()}
              className="px-3 py-1.5 text-xs bg-primary-600 hover:bg-primary-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg text-white transition-colors"
            >
              Dodaj
            </button>
          </div>
        </div>
      )}

      {/* Task list */}
      <div className="flex-1 overflow-y-auto space-y-2 pr-1">
        {isLoading ? (
          <div className="text-center text-gray-500 text-sm py-8">
            Ladowanie taskow...
          </div>
        ) : tasks.length === 0 ? (
          <div className="text-center text-gray-500 text-sm py-8">
            <ListChecks size={32} className="mx-auto mb-2 opacity-50" />
            Brak taskow. Dodaj pierwszy task powyzej.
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
