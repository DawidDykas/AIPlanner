import { describe, expect, it } from "vitest";
import { buildStartListening } from "@/lib/wsMessages";

describe("buildStartListening", () => {
  it("sends the UI language so backend processing matches", () => {
    expect(buildStartListening("session-id", "en")).toEqual({
      type: "start_listening",
      task_list_id: "session-id",
      language: "en",
    });
  });

  it("includes the active profile when provided", () => {
    expect(buildStartListening("session-id", "pl", "profile-id")).toEqual({
      type: "start_listening",
      task_list_id: "session-id",
      language: "pl",
      profile_id: "profile-id",
    });
  });
});
