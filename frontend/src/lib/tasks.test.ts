import { describe, expect, it } from "vitest";

import type { Task, WSTaskUpdate } from "@/types";

import { applyTaskUpdate, countTaskStats } from "./tasks";

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "task-1",
    title: "Architektura",
    description: "",
    status: "pending",
    order: 0,
    summary: "",
    llm_response: "",
    confidence: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    completed_at: null,
    ...overrides,
  };
}

function makeUpdate(overrides: Partial<WSTaskUpdate> = {}): WSTaskUpdate {
  return {
    type: "task_update",
    task_id: "task-1",
    title: "Architektura",
    status: "completed",
    summary: "Omowiono architekture",
    llm_response: "Szczegoly",
    confidence: 0.9,
    timestamp: 5,
    ...overrides,
  };
}

const NOW = () => "2026-02-02T00:00:00.000Z";

describe("applyTaskUpdate", () => {
  it("updates the matching task only", () => {
    const tasks = [makeTask(), makeTask({ id: "task-2", title: "Demo" })];

    const result = applyTaskUpdate(tasks, makeUpdate(), NOW);

    expect(result[0]).toMatchObject({
      status: "completed",
      summary: "Omowiono architekture",
      confidence: 0.9,
      completed_at: "2026-02-02T00:00:00.000Z",
    });
    expect(result[1]).toBe(tasks[1]);
  });

  it("ignores updates for unknown tasks", () => {
    const tasks = [makeTask()];
    const result = applyTaskUpdate(tasks, makeUpdate({ task_id: "other" }), NOW);
    expect(result).toBe(tasks);
  });

  it("keeps the original completed_at for an already completed task", () => {
    const tasks = [makeTask({ status: "completed", completed_at: "2026-01-01T00:00:00.000Z" })];
    const result = applyTaskUpdate(tasks, makeUpdate(), NOW);
    expect(result[0]?.completed_at).toBe("2026-01-01T00:00:00.000Z");
  });

  it("clears completed_at when a task is reopened", () => {
    const tasks = [makeTask({ status: "completed", completed_at: "2026-01-01T00:00:00.000Z" })];
    const result = applyTaskUpdate(tasks, makeUpdate({ status: "pending" }), NOW);
    expect(result[0]?.completed_at).toBeNull();
  });

  it("is idempotent for repeated identical updates", () => {
    const tasks = [makeTask()];
    const once = applyTaskUpdate(tasks, makeUpdate(), NOW);
    const twice = applyTaskUpdate(once, makeUpdate(), NOW);
    expect(twice[0]?.completed_at).toBe(once[0]?.completed_at);
  });
});

describe("countTaskStats", () => {
  it("counts total and completed tasks", () => {
    const tasks = [
      makeTask({ id: "1", status: "completed" }),
      makeTask({ id: "2", status: "pending" }),
      makeTask({ id: "3", status: "completed" }),
    ];
    expect(countTaskStats(tasks)).toEqual({ total: 3, completed: 2 });
  });

  it("returns zeros for an empty list", () => {
    expect(countTaskStats([])).toEqual({ total: 0, completed: 0 });
  });
});
