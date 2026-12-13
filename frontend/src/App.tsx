/**
 * App - main application component.
 *
 * Orchestrates all components and manages the WebSocket connection.
 * This is the root of the component tree.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { clsx } from "clsx";
import { useWebSocket } from "@/hooks/useWebSocket";
import { useSummaryReport } from "@/hooks/useSummaryReport";
import { createId } from "@/lib/id";
import { buildStartListening } from "@/lib/wsMessages";
import { useLanguage } from "@/lib/language";
import { useTheme } from "@/lib/theme";
import { buildWebSocketUrl } from "@/lib/wsUrl";
import { TaskList } from "@/components/TaskList";
import { ProfilesBar } from "@/components/ProfilesBar";
import { AudioRecorder } from "@/components/AudioRecorder";
import { TranscriptView } from "@/components/TranscriptView";
import { SummaryPanel } from "@/components/SummaryPanel";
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
  const { theme, toggleTheme } = useTheme();
  // Stable per-tab session identifier. The backend validates this as a UUID.
  const [taskListId] = useState<string>(() => createId());
  // Same-origin WS URL, routed through the Vite/proxy to the backend.
  const wsUrl = useMemo(() => buildWebSocketUrl(window.location), []);
  const [taskStats, setTaskStats] = useState<{ total: number; completed: number }>({
    total: 0,
    completed: 0,
  });
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [profilesVersion, setProfilesVersion] = useState(0);
  const [tasksRefreshKey, setTasksRefreshKey] = useState(0);
  // Full session transcript, kept for the summary report.
  const [transcripts, setTranscripts] = useState<string[]>([]);

  // Handle WebSocket messages
  const handleTranscript = useCallback((msg: WSTranscript) => {
    const text = msg.text.trim();
    if (text) setTranscripts((prev) => [...prev, text]);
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

  const handleProfileSelect = useCallback((id: string) => {
    setActiveProfileId(id);
  }, []);

  const handleProfileReset = useCallback(() => {
    setTasksRefreshKey((value) => value + 1);
  }, []);

  const handleTasksChanged = useCallback(() => {
    setProfilesVersion((value) => value + 1);
  }, []);

  const handleStartListening = useCallback(() => {
    send(buildStartListening(taskListId, language, activeProfileId ?? undefined));
  }, [send, taskListId, language, activeProfileId]);

  const handleStopListening = useCallback(() => {
    send({ type: "stop_listening" });
  }, [send]);

  const isConnected = wsState === "connected";

  // One shared report state: the transcript header downloads it, the panel
  // previews it.
  const summary = useSummaryReport({
    transcripts,
    profileId: activeProfileId,
    hasTasks: taskStats.total > 0,
    language,
  });

  const handleGeneratePdf = async () => {
    const report = summary.result ?? (await summary.generate());
    if (report) summary.downloadPdf(report);
  };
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
      send(buildStartListening(taskListId, language, activeProfileId ?? undefined));
    }
  }, [language, send, taskListId, activeProfileId]);

  // Switching profile mid-session re-targets the analysis to its tasks.
  const previousProfile = useRef(activeProfileId);
  useEffect(() => {
    if (previousProfile.current === activeProfileId) return;
    previousProfile.current = activeProfileId;
    if (listeningRef.current) {
      send(buildStartListening(taskListId, language, activeProfileId ?? undefined));
    }
  }, [activeProfileId, language, send, taskListId]);

  return (
    <div className="min-h-screen bg-ink-950 text-paper">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-line bg-ink-950">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <span className="grid h-7 w-7 place-items-center rounded-md border border-primary-500/40 bg-primary-500/10 font-display text-[13px] font-bold text-primary-300">
              A/
            </span>
            <div className="leading-tight">
              <h1 className="font-display text-[15px] font-semibold tracking-tight text-paper">
                AI Planner
              </h1>
              <span className="label-micro hidden whitespace-nowrap sm:block">
                LangChain · 0.1
              </span>
            </div>
          </div>

          {/* Theme, language, connection */}
          <div className="flex items-center gap-3">
            <button
              onClick={toggleTheme}
              aria-label={
                theme === "dark" ? t("app.themeLight") : t("app.themeDark")
              }
              title={theme === "dark" ? t("app.themeLight") : t("app.themeDark")}
              className="grid h-7 w-7 place-items-center rounded-md border border-line text-muted transition-colors hover:border-primary-500/50 hover:text-paper"
            >
              {theme === "dark" ? <Sun size={13} /> : <Moon size={13} />}
            </button>
            <div
              className="flex items-center rounded-md border border-line bg-ink-900 p-0.5"
              aria-label={t("app.language")}
              role="group"
            >
              {(["pl", "en"] as const).map((code) => (
                <button
                  key={code}
                  onClick={() => setLanguage(code)}
                  aria-pressed={language === code}
                  className={clsx(
                    "rounded px-2 py-1 font-mono text-[10px] uppercase tracking-widest transition-colors",
                    language === code
                      ? "bg-primary-500 text-white"
                      : "text-faint hover:text-paper"
                  )}
                >
                  {code}
                </button>
              ))}
            </div>
            <button
              onClick={isConnected ? disconnect : connect}
              aria-live="polite"
              className="flex items-center gap-2 rounded-md px-2 py-1 font-mono text-[10px] uppercase tracking-widest text-muted transition-colors hover:text-paper"
            >
              <span
                className={clsx(
                  "h-1.5 w-1.5 rounded-full",
                  isConnected ? "bg-acid" : "bg-faint"
                )}
              />
              {isConnected ? t("app.connected") : t("app.disconnected")}
            </button>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* Left column: Task list */}
          <div className="lg:col-span-4">
            <ProfilesBar
              activeId={activeProfileId}
              onSelect={handleProfileSelect}
              onReset={handleProfileReset}
              version={profilesVersion}
            />
            <TaskList
              profileId={activeProfileId}
              refreshKey={tasksRefreshKey}
              taskUpdate={lastTaskUpdate}
              onStatsChange={handleStatsChange}
              onTasksChanged={handleTasksChanged}
            />
          </div>

          {/* Center column: Audio + Transcript */}
          <div className="space-y-8 lg:col-span-5">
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
              onGeneratePdf={handleGeneratePdf}
              pdfLoading={summary.loading}
              canGeneratePdf={summary.canGenerate}
            />
            <SummaryPanel summary={summary} />
          </div>

          {/* Right column: Dashboard + Config */}
          <div className="space-y-8 lg:col-span-3">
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
          <div className="max-w-sm rounded-lg border border-coral/40 bg-ink-900 p-4">
            <p className="font-mono text-[10px] uppercase tracking-widest text-coral">
              {lastError.code}
            </p>
            <p className="mt-1 text-xs text-muted">{lastError.message}</p>
          </div>
        </div>
      )}
    </div>
  );
}
