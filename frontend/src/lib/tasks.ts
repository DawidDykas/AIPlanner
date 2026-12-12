import type { Task, WSTaskUpdate } from "@/types";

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
