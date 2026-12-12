/**
 * AudioRecorder - manages microphone recording and WebSocket streaming.
 *
 * Features:
 * - Start/stop/pause recording
 * - Visual audio level indicator
 * - Recording duration timer
 * - Automatic audio chunk streaming via WebSocket
 */

import { useCallback } from "react";
import { Mic, Pause, Play, Square } from "lucide-react";
import { clsx } from "clsx";
import { useAudio } from "@/hooks/useAudio";
import { useLanguage } from "@/lib/language";
import type { WSClientMessage } from "@/types";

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

  const { state: recordingState, start, stop, togglePause, audioLevel, duration, error } =
    useAudio({
      chunkDuration: 5000,
      onChunk: audioChunkHandler,
    });

  const handleStartRecording = useCallback(async () => {
    if (!taskListId) return;
    onStartListening();
    await start();
  }, [taskListId, onStartListening, start]);

  const handleStopRecording = useCallback(() => {
    stop();
    onStopListening();
  }, [stop, onStopListening]);

  const isActive = recordingState === "recording" || recordingState === "paused";

  return (
    <div className="rounded-xl bg-gray-800/50 border border-gray-700/50 p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-medium text-gray-300">{t("audio.title")}</h3>
        {isActive && (
          <span className="text-xs text-gray-400 font-mono">
            {formatDuration(duration)}
          </span>
        )}
      </div>

      {/* Audio level visualization */}
      <div className="flex items-center gap-2 mb-4">
        <div className="flex-1 h-8 bg-gray-900/50 rounded-lg overflow-hidden flex items-center px-2 gap-0.5">
          {Array.from({ length: 20 }).map((_, i) => {
            const threshold = i / 20;
            const isActive = audioLevel > threshold;
            return (
              <div
                key={i}
                className={clsx(
                  "flex-1 h-full transition-all duration-75 rounded-sm",
                  isActive
                    ? i < 14
                      ? "bg-green-500"
                      : i < 17
                        ? "bg-yellow-500"
                        : "bg-red-500"
                    : "bg-gray-700/30"
                )}
              />
            );
          })}
        </div>
        <span className="text-xs text-gray-500 w-12 text-right">
          {Math.round(audioLevel * 100)}%
        </span>
      </div>

      {/* Error message */}
      {error && (
        <div className="mb-3 p-2 rounded-lg bg-red-900/30 border border-red-700/50 text-red-300 text-xs">
          {error}
        </div>
      )}

      {/* Controls */}
      <div className="flex items-center gap-2">
        {!isActive ? (
          <button
            onClick={handleStartRecording}
            disabled={!isConnected || !taskListId}
            className={clsx(
              "flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-medium transition-all",
              isConnected && taskListId
                ? "bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-900/30"
                : "bg-gray-700 text-gray-500 cursor-not-allowed"
            )}
          >
            <Mic size={16} />
            {t("audio.record")}
          </button>
        ) : (
          <>
            <button
              onClick={togglePause}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-medium bg-gray-700 hover:bg-gray-600 text-gray-200 transition-colors"
            >
              {recordingState === "paused" ? (
                <>
                  <Play size={16} />
                  {t("audio.resume")}
                </>
              ) : (
                <>
                  <Pause size={16} />
                  {t("audio.pause")}
                </>
              )}
            </button>
            <button
              onClick={handleStopRecording}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg text-sm font-medium bg-gray-700 hover:bg-gray-600 text-gray-200 transition-colors"
            >
              <Square size={16} />
              {t("audio.stop")}
            </button>
          </>
        )}
      </div>

      {/* Status indicator */}
      <div className="mt-3 flex items-center gap-2 text-xs text-gray-500">
        <div
          className={clsx(
            "w-2 h-2 rounded-full",
            recordingState === "recording"
              ? "bg-red-500 animate-pulse"
              : recordingState === "paused"
                ? "bg-yellow-500"
                : recordingState === "error"
                  ? "bg-red-500"
                  : "bg-gray-600"
          )}
        />
        {recordingState === "recording" && t("audio.recording")}
        {recordingState === "paused" && t("audio.paused")}
        {recordingState === "idle" && !isConnected && t("audio.noConnection")}
        {recordingState === "idle" && isConnected && !taskListId && t("audio.noList")}
        {recordingState === "idle" && isConnected && !!taskListId && t("audio.ready")}
        {recordingState === "error" && t("audio.error")}
      </div>
    </div>
  );
}
