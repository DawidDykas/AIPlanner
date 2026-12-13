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
  TaskProfile,
  ProfileListResponse,
  TaskReorderRequest,
  TaskUpdate,
  LLMConfig,
  LLMConfigUpdate,
  ReportRequest,
  ReportResult,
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
 * Fetch tasks, optionally scoped to one profile.
 *
 * GET /api/tasks?profile_id=...
 */
export async function fetchTasks(profileId?: string): Promise<TaskListResponse> {
  const query = profileId ? `?profile_id=${encodeURIComponent(profileId)}` : "";
  return apiFetch<TaskListResponse>(`/tasks${query}`);
}

/** Create a task, optionally inside a specific profile. */
export async function createTask(data: TaskCreate): Promise<TaskCreateResponse> {
  return apiFetch<TaskCreateResponse>("/tasks", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

/** Update a task with partial data. */
export async function updateTask(
  id: string,
  data: TaskUpdate
): Promise<Task> {
  return apiFetch<Task>(`/tasks/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

/** Delete a task. */
export async function deleteTask(id: string): Promise<void> {
  return apiFetch<void>(`/tasks/${id}`, { method: "DELETE" });
}

/** Reorder tasks by explicit positions. */
export async function reorderTasks(
  data: TaskReorderRequest
): Promise<TaskListResponse> {
  return apiFetch<TaskListResponse>("/tasks/reorder", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

// ===== Profiles API =====

/** List profiles with task counts, Default first. */
export async function fetchProfiles(): Promise<ProfileListResponse> {
  return apiFetch<ProfileListResponse>("/profiles");
}

/** Create an empty profile. */
export async function createProfile(name: string): Promise<TaskProfile> {
  return apiFetch<TaskProfile>("/profiles", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

/** Delete a profile and all of its tasks. */
export async function deleteProfile(id: string): Promise<void> {
  return apiFetch<void>(`/profiles/${id}`, { method: "DELETE" });
}

/** Reset progress for every task in a profile. */
export async function resetProfile(id: string): Promise<TaskListResponse> {
  return apiFetch<TaskListResponse>(`/profiles/${id}/reset`, { method: "POST" });
}

// ===== Config API =====
/**
 * Fetch current LLM configuration.
 *
 * GET /api/config/llm
 *
 * @returns Promise<LLMConfig> with the active model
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

// ===== Summary reports API =====

/**
 * Generate a session summary from the transcript and profile tasks.
 *
 * POST /api/reports/summary
 *
 * @returns The summary content plus PDF (base64) and plain text.
 */
export async function generateSummary(
  data: ReportRequest
): Promise<ReportResult> {
  return apiFetch<ReportResult>("/reports/summary", {
    method: "POST",
    body: JSON.stringify(data),
  });
}
