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
});
