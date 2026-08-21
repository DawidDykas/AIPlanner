/**
 * REST API client for the AI Planner backend.
 *
 * All functions return typed promises matching the backend Pydantic schemas.
 */

import type {
  Task,
  TaskCreate,
  TaskCreateResponse,
  TaskListResponse,
  TaskReorderRequest,
  TaskUpdate,
  LLMConfig,
  LLMConfigUpdate,
} from "@/types";

const API_BASE = "/api";

// ===== Generic fetch wrapper =====

async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const url = `${API_BASE}${path}`;

  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
    ...options,
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(
      `API error ${response.status}: ${errorBody || response.statusText}`
    );
  }

  // Handle 204 No Content
  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

// ===== Task API =====

/**
 * Fetch all tasks.
 *
 * GET /api/tasks
 *
 * @returns Promise<TaskListResponse> with tasks array and total count
 */
export async function fetchTasks(): Promise<TaskListResponse> {
  return apiFetch<TaskListResponse>("/tasks");
}

/**
 * Create a new task.
 *
 * POST /api/tasks
 *
 * @param data - Task creation payload
 * @returns Promise<TaskCreateResponse> with created task id and status
 */
export async function createTask(data: TaskCreate): Promise<TaskCreateResponse> {
  return apiFetch<TaskCreateResponse>("/tasks", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

/**
 * Fetch a single task by ID.
 *
 * GET /api/tasks/:id
 *
 * @param id - Task UUID
 * @returns Promise<Task> with full task details
 */
export async function fetchTask(id: string): Promise<Task> {
  return apiFetch<Task>(`/tasks/${id}`);
}

/**
 * Partially update a task.
 *
 * PATCH /api/tasks/:id
 *
 * @param id - Task UUID
 * @param data - Fields to update
 * @returns Promise<Task> with updated task
 */
export async function updateTask(
  id: string,
  data: TaskUpdate
): Promise<Task> {
  return apiFetch<Task>(`/tasks/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

/**
 * Delete a task.
 *
 * DELETE /api/tasks/:id
 *
 * @param id - Task UUID
 */
export async function deleteTask(id: string): Promise<void> {
  return apiFetch<void>(`/tasks/${id}`, {
    method: "DELETE",
  });
}

/**
 * Reorder tasks.
 *
 * POST /api/tasks/reorder
 *
 * @param data - Reorder request with task IDs and new positions
 * @returns Promise<TaskListResponse> with reordered tasks
 */
export async function reorderTasks(
  data: TaskReorderRequest
): Promise<TaskListResponse> {
  return apiFetch<TaskListResponse>("/tasks/reorder", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

// ===== Config API =====

/**
 * Fetch current LLM configuration.
 *
 * GET /api/config/llm
 *
 * @returns Promise<LLMConfig> with provider, model, available_providers
 */
export async function fetchLLMConfig(): Promise<LLMConfig> {
  return apiFetch<LLMConfig>("/config/llm");
}

/**
 * Update LLM configuration.
 *
 * PATCH /api/config/llm
 *
 * @param data - Configuration update payload
 * @returns Promise<LLMConfig> with updated configuration
 */
export async function updateLLMConfig(
  data: LLMConfigUpdate
): Promise<LLMConfig> {
  return apiFetch<LLMConfig>("/config/llm", {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}
