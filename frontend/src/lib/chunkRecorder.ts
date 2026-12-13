/**
 * Segment-based audio chunk recorder.
 *
 * `MediaRecorder.start(timeslice)` emits WebM fragments where only the first
 * one carries the container header, so fragments after the first are not
 * independently decodable. Instead this recorder records one complete segment
 * at a time (start -> stop), so every emitted blob is a valid, standalone file
 * that Whisper can transcribe.
 *
 * It is framework-agnostic and dependency-injected, which keeps it unit
 * testable without a browser.
 */

export type RecorderState = "inactive" | "recording" | "paused";

export interface RecorderLike {
  state: RecorderState;
  ondataavailable: ((event: BlobEvent) => void) | null;
  onstop: ((event: Event) => void) | null;
  start(): void;
  stop(): void;
}

export interface ChunkRecorderOptions {
  /** Builds a fresh MediaRecorder for each segment. */
  createRecorder: () => RecorderLike;
  chunkDurationMs: number;
  mimeType: string;
  now: () => number;
  onChunk: (blob: Blob, timestampSeconds: number) => void;
  setTimer?: (callback: () => void, delayMs: number) => number;
  clearTimer?: (id: number) => void;
}

export class ChunkRecorder {
  private readonly options: ChunkRecorderOptions;
  private readonly setTimer: (callback: () => void, delayMs: number) => number;
  private readonly clearTimer: (id: number) => void;

  private recorder: RecorderLike | null = null;
  private buffer: Blob[] = [];
  private timer: number | null = null;
  private active = false;
  private paused = false;
  private startedAt = 0;
  private stopCallback: (() => void) | null = null;

  constructor(options: ChunkRecorderOptions) {
    this.options = options;
    this.setTimer = options.setTimer ?? ((cb, ms) => globalThis.setTimeout(cb, ms));
    this.clearTimer = options.clearTimer ?? ((id) => globalThis.clearTimeout(id));
  }

  start(): void {
    if (this.active) return;
    this.active = true;
    this.paused = false;
    this.startedAt = this.options.now();
    this.beginSegment();
  }

  /**
   * Stop recording. The optional callback runs after the final segment has
   * been emitted, so callers can finish the session once its last chunk is
   * already on the wire.
   */
  stop(onStopped?: () => void): void {
    this.active = false;
    this.paused = false;
    this.clearSegmentTimer();
    this.stopCallback = onStopped ?? null;
    const recorder = this.recorder;
    this.recorder = null;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    } else {
      this.finishStop();
    }
  }

  private finishStop(): void {
    const callback = this.stopCallback;
    this.stopCallback = null;
    callback?.();
  }

  pause(): void {
    if (!this.active || this.paused) return;
    this.paused = true;
    this.clearSegmentTimer();
    const recorder = this.recorder;
    if (recorder && recorder.state === "recording") {
      recorder.stop();
    }
  }

  resume(): void {
    if (!this.active || !this.paused) return;
    this.paused = false;
    this.beginSegment();
  }

  private beginSegment(): void {
    if (!this.active || this.paused) return;

    const recorder = this.options.createRecorder();
    this.recorder = recorder;
    this.buffer = [];

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        this.buffer.push(event.data);
      }
    };

    recorder.onstop = () => {
      const chunks = this.buffer;
      this.buffer = [];
      if (chunks.length > 0) {
        const timestamp = (this.options.now() - this.startedAt) / 1000;
        this.options.onChunk(new Blob(chunks, { type: this.options.mimeType }), timestamp);
      }
      if (this.recorder === recorder) {
        this.recorder = null;
      }
      if (this.active && !this.paused) {
        this.beginSegment();
      } else {
        this.finishStop();
      }
    };

    recorder.start();
    this.clearSegmentTimer();
    this.timer = this.setTimer(() => {
      this.timer = null;
      if (recorder.state === "recording") {
        recorder.stop();
      }
    }, this.options.chunkDurationMs);
  }

  private clearSegmentTimer(): void {
    if (this.timer !== null) {
      this.clearTimer(this.timer);
      this.timer = null;
    }
  }
}
