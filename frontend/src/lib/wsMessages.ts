import type { Language, WSStartListening } from "@/types";

/** Build the start_listening message so the UI language drives processing. */
export function buildStartListening(
  taskListId: string,
  language: Language,
  profileId?: string
): WSStartListening {
  return {
    type: "start_listening",
    task_list_id: taskListId,
    language,
    ...(profileId ? { profile_id: profileId } : {}),
  };
}
