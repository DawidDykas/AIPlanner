/** TypeScript types matching the backend Pydantic schemas. */

/** Processing and UI language (must match the backend Literal). */
export type Language = "pl" | "en";

// ===== Task Types =====

export type TaskStatus = "pending" | "in_progress" | "completed" | "failed";

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  order: number;
  summary: string;
  llm_response: string;
  confidence: number | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface TaskCreate {
  title: string;
  description?: string;
  order?: number;
}

export interface TaskUpdate {
  title?: string;
  description?: string;
  status?: TaskStatus;
  order?: number;
}

export interface TaskListResponse {
  tasks: Task[];
  total: number;
}

export interface TaskCreateResponse {
  id: string;
  title: string;
  status: TaskStatus;
  created_at: string;
}

export interface TaskReorderItem {
  id: string;
  order: number;
}

export interface TaskReorderRequest {
  items: TaskReorderItem[];
}

// ===== Profiles =====

export interface TaskProfile {
  id: string;
  name: string;
  task_count: number;
  created_at: string;
}

export interface ProfileListResponse {
  profiles: TaskProfile[];
}

export interface ProfileItem {
  title: string;
  description: string;
}

export interface ProfileDetail {
  id: string;
  name: string;
  items: ProfileItem[];
  created_at: string;
}

// ===== LLM Config Types =====

export type LLMProvider = "openai" | "opencode";

export interface LLMConfig {
  provider: LLMProvider;
  model: string;
}

export interface LLMConfigUpdate {
  provider?: LLMProvider;
  model?: string;
}

// ===== WebSocket Message Types =====

export type WSClientMessageType =
  | "audio_chunk"
  | "start_listening"
  | "stop_listening"
  | "ping";

export type WSServerMessageType =
  | "transcript"
  | "task_update"
  | "analysis_progress"
  | "error"
  | "pong"
  | "status";

// Client → Server messages
export interface WSAudioChunk {
  type: "audio_chunk";
  data: string;
  task_list_id: string;
  timestamp: number;
}

export interface WSStartListening {
  type: "start_listening";
  task_list_id: string;
  language: Language;
}

export interface WSStopListening {
  type: "stop_listening";
}

export interface WSPing {
  type: "ping";
}

// Server → Client messages
export interface WSTranscript {
  type: "transcript";
  text: string;
  timestamp: number;
  confidence: number;
  language: string;
}

export interface WSTaskUpdate {
  type: "task_update";
  task_id: string;
  title: string;
  status: TaskStatus;
  summary: string;
  llm_response: string;
  confidence: number;
  timestamp: number;
}

export interface WSAnalysisProgress {
  type: "analysis_progress";
  stage: string;
  message: string;
  progress: number;
}

export interface WSError {
  type: "error";
  message: string;
  code: string;
}

export interface WSPong {
  type: "pong";
}

export interface WSStatus {
  type: "status";
  listening: boolean;
  task_list_id: string | null;
  active_tasks: number;
  language: Language;
}

export type WSServerMessage =
  | WSTranscript
  | WSTaskUpdate
  | WSAnalysisProgress
  | WSError
  | WSPong
  | WSStatus;

export type WSClientMessage =
  | WSAudioChunk
  | WSStartListening
  | WSStopListening
  | WSPing;
