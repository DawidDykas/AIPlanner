/**
 * AudioRecorder - microphone capture and WebSocket streaming.
 *
 * Flat section: mono status line, thin waveform, one primary action.
 */

import { useCallback } from "react";
import { Mic, Pause, Play, Square } from "lucide-react";
import { clsx } from "clsx";
import { useAudio, type AudioErrorCode } from "@/hooks/useAudio";
import { useLanguage } from "@/lib/language";
import type { TranslationKey } from "@/lib/i18n";
import type { WSClientMessage } from "@/types";

const AUDIO_ERROR_KEYS: Record<AudioErrorCode, TranslationKey> = {
  "insecure-context": "audio.errorInsecure",
  unsupported: "audio.errorUnsupported",
  "permission-denied": "audio.errorPermission",
  "no-device": "audio.errorNoDevice",
  unknown: "audio.errorUnknown",
};

interface AudioRecorderProps {
  /** Whether WebSocket is connected */
  isConnected: boolean;
  /** Whether currently listening (session started) */
  isListening: boolean;
  /** Send message via WebSocket */
  send: (message: WSClientMessage) => void;
  /** Start listening session */
  onStartListening: () => void;
  /** Stop listening session */
  onStopListening: () => void;
  /** Task list ID for the current session */
  taskListId: string | null;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

const BARS = 32;

export function AudioRecorder({
  isConnected,
  isListening: _isListening,
  send,
  onStartListening,
  onStopListening,
  taskListId,
}: AudioRecorderProps) {
  const { t } = useLanguage();
  const audioChunkHandler = useCallback(
    (base64Data: string, timestamp: number) => {
      if (!taskListId) return;
      send({
        type: "audio_chunk",
        data: base64Data,
        task_list_id: taskListId,
        timestamp,
      });
    },
    [send, taskListId]
  );

  const {
    state: recordingState,
    start,
    stop,
    togglePause,
    audioLevel,
    duration,
    error,
    errorCode,
  } = useAudio({
      chunkDuration: 10000,
      onChunk: audioChunkHandler,
    });

  const handleStartRecording = useCallback(async () => {
    if (!taskListId) return;
    const started = await start();
    if (started) onStartListening();
  }, [taskListId, onStartListening, start]);

  const handleStopRecording = useCallback(() => {
    // Close the session only after the recorder has flushed its last chunk.
    stop(onStopListening);
  }, [stop, onStopListening]);

  const isActive = recordingState === "recording" || recordingState === "paused";

  return (
    <section>
      {/* Header */}
      <div className="mb-3 flex items-baseline justify-between border-b border-line pb-2">
        <p className="label-micro">{t("audio.title")}</p>
        <span className="font-mono text-[11px] tabular-nums text-faint">
          {isActive ? formatDuration(duration) : "--:--"}
        </span>
      </div>

      {/* Waveform */}
      <div className="mb-4 flex h-9 items-center gap-0.5">
        {Array.from({ length: BARS }).map((_, i) => {
          const threshold = i / BARS;
          const barActive = audioLevel > threshold;
          return (
            <div
              key={i}
              className={clsx(
                "h-full flex-1 transition-colors duration-75",
                barActive ? "bg-primary-500" : "bg-primary-500/25"
              )}
              style={{ opacity: barActive ? 0.45 + (i / BARS) * 0.55 : 1 }}
            />
          );
        })}
        <span className="ml-2 w-10 text-right font-mono text-[10px] tabular-nums text-faint">
          {Math.round(audioLevel * 100)}%
        </span>
      </div>

      {/* Error */}
      {(error || errorCode) && (
        <div className="mb-3 border-l-2 border-coral bg-coral/5 px-2 py-1.5 text-xs text-coral">
          {errorCode ? t(AUDIO_ERROR_KEYS[errorCode]) : error}
        </div>
      )}

      {/* Controls */}
      <div className="flex items-center gap-2">
        {!isActive ? (
          <button
            onClick={handleStartRecording}
            disabled={!isConnected || !taskListId}
            className={clsx(
              "flex h-11 flex-1 items-center justify-center gap-2 rounded-md text-[13px] font-medium transition-colors",
              isConnected && taskListId
                ? "bg-primary-500 text-white hover:bg-primary-600"
                : "cursor-not-allowed bg-ink-800 text-faint"
            )}
          >
            <Mic size={15} />
            {t("audio.record")}
          </button>
        ) : (
          <>
            <button
              onClick={togglePause}
              className="flex h-11 items-center justify-center gap-2 rounded-md border border-line bg-ink-800 px-4 text-[12px] text-muted transition-colors hover:text-paper"
              aria-label={recordingState === "paused" ? t("audio.resume") : t("audio.pause")}
            >
              {recordingState === "paused" ? <Play size={14} /> : <Pause size={14} />}
              <span className="hidden sm:inline">
                {recordingState === "paused" ? t("audio.resume") : t("audio.pause")}
              </span>
            </button>
            <button
              onClick={handleStopRecording}
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-md border border-coral/40 bg-coral/10 text-[12px] font-medium text-coral transition-colors hover:bg-coral/15"
            >
              <Square size={13} />
              {t("audio.stop")}
            </button>
          </>
        )}
      </div>

      {/* Status */}
      <div className="mt-3 flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-faint">
        <span
          className={clsx(
            "h-1.5 w-1.5 rounded-full",
            recordingState === "recording"
              ? "animate-pulse bg-coral"
              : recordingState === "paused"
                ? "bg-amber"
                : recordingState === "error"
                  ? "bg-coral"
                  : "bg-ink-600"
          )}
        />
        {recordingState === "recording" && t("audio.recording")}
        {recordingState === "paused" && t("audio.paused")}
        {recordingState === "idle" && !isConnected && t("audio.noConnection")}
        {recordingState === "idle" && isConnected && !taskListId && t("audio.noList")}
        {recordingState === "idle" && isConnected && !!taskListId && t("audio.ready")}
        {recordingState === "error" && t("audio.error")}
      </div>
    </section>
  );
}
