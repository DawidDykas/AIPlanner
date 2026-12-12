import type { Task, WSTaskUpdate } from "@/types";

export interface TaskStats {
  total: number;
  completed: number;
}

/** Single source of truth for dashboard counters. */
export function countTaskStats(tasks: Task[]): TaskStats {
  let completed = 0;
  for (const task of tasks) {
    if (task.status === "completed") {
      completed += 1;
    }
  }
  return { total: tasks.length, completed };
}

/**
 * Applies a real-time task update coming from the WebSocket to the task list.
 *
 * Pure and idempotent: unknown ids are ignored, and a task that is already
 * completed keeps its original `completed_at` timestamp.
 */
export function applyTaskUpdate(
  tasks: Task[],
  update: WSTaskUpdate,
  now: () => string = () => new Date().toISOString(),
): Task[] {
  if (!tasks.some((task) => task.id === update.task_id)) {
    return tasks;
  }
  return tasks.map((task) => {
    if (task.id !== update.task_id) {
      return task;
    }
    return {
      ...task,
      status: update.status,
      summary: update.summary,
      llm_response: update.llm_response,
      confidence: update.confidence,
      completed_at:
        update.status === "completed" ? (task.completed_at ?? now()) : null,
    };
  });
}
