import { describe, expect, it } from "vitest";

import { ChunkRecorder, type RecorderLike, type RecorderState } from "./chunkRecorder";

class FakeRecorder implements RecorderLike {
  state: RecorderState = "inactive";
  ondataavailable: ((event: BlobEvent) => void) | null = null;
  onstop: ((event: Event) => void) | null = null;

  start(): void {
    this.state = "recording";
  }

  stop(): void {
    if (this.state === "inactive") return;
    this.state = "inactive";
    const event = { data: new Blob([new Uint8Array([1, 2, 3])]) } as BlobEvent;
    this.ondataavailable?.(event);
    this.onstop?.(new Event("stop"));
  }
}

function createHarness() {
  const timers = new Map<number, () => void>();
  let nextId = 1;
  const created: FakeRecorder[] = [];
  const chunks: Array<{ size: number; timestamp: number }> = [];
  let clock = 0;

  const recorder = new ChunkRecorder({
    createRecorder: () => {
      const fake = new FakeRecorder();
      created.push(fake);
      return fake;
    },
    chunkDurationMs: 5000,
    mimeType: "audio/webm",
    now: () => clock,
    onChunk: (blob, timestamp) => chunks.push({ size: blob.size, timestamp }),
    setTimer: (callback) => {
      const id = nextId;
      nextId += 1;
      timers.set(id, callback);
      return id;
    },
    clearTimer: (id) => {
      timers.delete(id);
    },
  });

  return {
    recorder,
    created,
    chunks,
    pendingTimers: () => timers.size,
    advance: (ms: number) => {
      clock += ms;
    },
    fireTimer: () => {
      const entry = [...timers.entries()][0];
      if (!entry) return;
      const [id, callback] = entry;
      timers.delete(id);
      callback();
    },
  };
}

describe("ChunkRecorder", () => {
  it("emits one complete chunk per segment and starts the next segment", () => {
    const harness = createHarness();
    harness.recorder.start();

    expect(harness.created).toHaveLength(1);
    expect(harness.created[0]?.state).toBe("recording");

    harness.advance(5000);
    harness.fireTimer();

    expect(harness.chunks).toEqual([{ size: 3, timestamp: 5 }]);
    expect(harness.created).toHaveLength(2);
    expect(harness.created[1]?.state).toBe("recording");
  });

  it("flushes the final partial segment before the stop callback runs", () => {
    const harness = createHarness();
    harness.recorder.start();
    harness.advance(2000);

    let chunksAtCallback = -1;
    harness.recorder.stop(() => {
      chunksAtCallback = harness.chunks.length;
    });

    expect(harness.chunks).toEqual([{ size: 3, timestamp: 2 }]);
    expect(harness.created).toHaveLength(1);
    expect(harness.pendingTimers()).toBe(0);
    expect(chunksAtCallback).toBe(1);
  });

  it("runs the stop callback immediately when nothing is recording", () => {
    const harness = createHarness();
    let stopped = false;

    harness.recorder.stop(() => {
      stopped = true;
    });

    expect(stopped).toBe(true);
    expect(harness.chunks).toHaveLength(0);
  });

  it("emits exactly one chunk per segment timer", () => {
    const harness = createHarness();
    harness.recorder.start();
    harness.advance(5000);

    harness.fireTimer();

    expect(harness.chunks).toHaveLength(1);
    // The next segment is scheduled and has not produced anything yet.
    expect(harness.pendingTimers()).toBe(1);
  });

  it("stops the current segment on pause and resumes in a new one", () => {
    const harness = createHarness();
    harness.recorder.start();
    harness.advance(1000);

    harness.recorder.pause();
    expect(harness.chunks).toHaveLength(1);
    expect(harness.created).toHaveLength(1);
    expect(harness.pendingTimers()).toBe(0);

    harness.recorder.resume();
    expect(harness.created).toHaveLength(2);
    expect(harness.created[1]?.state).toBe("recording");
  });
});
