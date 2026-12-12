/**
 * App - main application component.
 *
 * Orchestrates all components and manages the WebSocket connection.
 * This is the root of the component tree.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Wifi, WifiOff, Radio } from "lucide-react";
import { clsx } from "clsx";
import { useWebSocket } from "@/hooks/useWebSocket";
import { createId } from "@/lib/id";
import { buildStartListening } from "@/lib/wsMessages";
import { useLanguage } from "@/lib/language";
import { buildWebSocketUrl } from "@/lib/wsUrl";
import { TaskList } from "@/components/TaskList";
import { AudioRecorder } from "@/components/AudioRecorder";
import { TranscriptView } from "@/components/TranscriptView";
import { LiveDashboard } from "@/components/LiveDashboard";
import { ConfigPanel } from "@/components/ConfigPanel";
import type {
  WSTranscript,
  WSTaskUpdate,
  WSAnalysisProgress,
  WSError,
  WSStatus,
} from "@/types";

export function App() {
  const { language, setLanguage, t } = useLanguage();
  // Stable per-tab session identifier. The backend validates this as a UUID.
  const [taskListId] = useState<string>(() => createId());
  // Same-origin WS URL, routed through the Vite/proxy to the backend.
  const wsUrl = useMemo(() => buildWebSocketUrl(window.location), []);
  const [taskStats, setTaskStats] = useState<{ total: number; completed: number }>({
    total: 0,
    completed: 0,
  });

  // Handle WebSocket messages
  const handleTranscript = useCallback((msg: WSTranscript) => {
    console.log("Transcript:", msg.text);
  }, []);

  const handleTaskUpdate = useCallback((msg: WSTaskUpdate) => {
    console.log("Task update:", msg.task_id, msg.status);
  }, []);

  const handleStatsChange = useCallback(
    (stats: { total: number; completed: number }) => {
      setTaskStats(stats);
    },
    []
  );

  const handleProgress = useCallback((msg: WSAnalysisProgress) => {
    console.log("Progress:", msg.stage, msg.message);
  }, []);

  const handleError = useCallback((msg: WSError) => {
    console.error("WebSocket error:", msg.code, msg.message);
  }, []);

  const handleStatus = useCallback(
    (msg: WSStatus) => {
      console.log("Status:", msg);
    },
    []
  );

  const {
    state: wsState,
    send,
    connect,
    disconnect,
    lastTranscript,
    lastTaskUpdate,
    lastProgress,
    lastError,
    status: wsStatus,
  } = useWebSocket({
    url: wsUrl,
    onTranscript: handleTranscript,
    onTaskUpdate: handleTaskUpdate,
    onAnalysisProgress: handleProgress,
    onError: handleError,
    onStatus: handleStatus,
  });

  const handleStartListening = useCallback(() => {
    send(buildStartListening(taskListId, language));
  }, [send, taskListId, language]);

  const handleStopListening = useCallback(() => {
    send({ type: "stop_listening" });
  }, [send]);

  const isConnected = wsState === "connected";
  const isListening = wsStatus?.listening ?? false;
  const listeningRef = useRef(isListening);
  listeningRef.current = isListening;

  // Switching language mid-session updates the backend immediately, so the
  // next chunk is transcribed and summarised in the new language.
  const previousLanguage = useRef(language);
  useEffect(() => {
    if (previousLanguage.current === language) return;
    previousLanguage.current = language;
    if (listeningRef.current) {
      send(buildStartListening(taskListId, language));
    }
  }, [language, send, taskListId]);

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      {/* Header */}
      <header className="border-b border-gray-800 bg-gray-900/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14">
            <div className="flex items-center gap-3">
              <Radio size={20} className="text-primary-400" />
              <h1 className="text-lg font-bold text-gray-100">
                AI Planner
              </h1>
              <span className="text-xs text-gray-500 bg-gray-800 px-2 py-0.5 rounded-full hidden sm:inline">
                LangChain
              </span>
            </div>

            {/* Language + connection status */}
            <div className="flex items-center gap-3">
              <div
                className="flex items-center gap-0.5 rounded-lg bg-gray-800 p-0.5 border border-gray-700/30"
                aria-label={t("app.language")}
                role="group"
              >
                {(["pl", "en"] as const).map((code) => (
                  <button
                    key={code}
                    onClick={() => setLanguage(code)}
                    aria-pressed={language === code}
                    className={clsx(
                      "px-2 py-1 rounded-md text-xs font-semibold uppercase transition-colors",
                      language === code
                        ? "bg-primary-600 text-white"
                        : "text-gray-400 hover:text-gray-200"
                    )}
                  >
                    {code}
                  </button>
                ))}
              </div>
              <button
                onClick={isConnected ? disconnect : connect}
                className={clsx(
                  "flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all",
                  isConnected
                    ? "bg-green-900/30 text-green-400 border border-green-700/30 hover:bg-green-900/50"
                    : "bg-gray-800 text-gray-400 border border-gray-700/30 hover:bg-gray-700/50"
                )}
              >
                {isConnected ? (
                  <>
                    <Wifi size={14} />
                    {t("app.connected")}
                  </>
                ) : (
                  <>
                    <WifiOff size={14} />
                    {t("app.disconnected")}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left column: Task list */}
          <div className="lg:col-span-4 space-y-6">
            <TaskList taskUpdate={lastTaskUpdate} onStatsChange={handleStatsChange} />
          </div>

          {/* Center column: Audio + Transcript */}
          <div className="lg:col-span-4 space-y-6">
            <AudioRecorder
              isConnected={isConnected}
              isListening={isListening}
              send={send}
              onStartListening={handleStartListening}
              onStopListening={handleStopListening}
              taskListId={taskListId}
            />
            <TranscriptView
              transcript={lastTranscript}
              progress={lastProgress}
            />
          </div>

          {/* Right column: Dashboard + Config */}
          <div className="lg:col-span-4 space-y-6">
            <LiveDashboard
              taskUpdate={lastTaskUpdate}
              progress={lastProgress}
              isListening={isListening}
              totalTasks={taskStats.total}
              completedTasks={taskStats.completed}
            />
            <ConfigPanel />
          </div>
        </div>
      </main>

      {/* Error toast */}
      {lastError && (
        <div className="fixed bottom-4 right-4 z-50 animate-slide-in">
          <div className="bg-red-900/90 border border-red-700/50 rounded-xl p-4 shadow-2xl backdrop-blur-sm max-w-sm">
            <p className="text-sm text-red-200 font-medium">
              {lastError.code}
            </p>
            <p className="text-xs text-red-300/70 mt-1">
              {lastError.message}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
