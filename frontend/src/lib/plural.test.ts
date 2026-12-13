import { describe, expect, it } from "vitest";
import { taskCountLabel } from "@/lib/plural";

describe("taskCountLabel", () => {
  it("uses Polish plural forms", () => {
    expect(taskCountLabel(0, "pl")).toBe("0 zadań");
    expect(taskCountLabel(1, "pl")).toBe("1 zadanie");
    expect(taskCountLabel(2, "pl")).toBe("2 zadania");
    expect(taskCountLabel(4, "pl")).toBe("4 zadania");
    expect(taskCountLabel(5, "pl")).toBe("5 zadań");
    expect(taskCountLabel(12, "pl")).toBe("12 zadań");
    expect(taskCountLabel(22, "pl")).toBe("22 zadania");
  });

  it("uses English singular and plural", () => {
    expect(taskCountLabel(0, "en")).toBe("0 tasks");
    expect(taskCountLabel(1, "en")).toBe("1 task");
    expect(taskCountLabel(3, "en")).toBe("3 tasks");
  });
});
