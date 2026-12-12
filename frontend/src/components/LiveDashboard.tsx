/**
 * LiveDashboard - real-time task completion visualization.
 *
 * Displays task status with animated checkmarks and progress.
 * Shows when tasks are completed by the LLM during a listening session.
 */

import { useEffect, useState } from "react";
import { Activity, Zap, CheckCircle2 } from "lucide-react";
import { clsx } from "clsx";
import { useLanguage } from "@/lib/language";
import { progressKey } from "@/lib/i18n";
import type { WSTaskUpdate, WSAnalysisProgress, TaskStatus } from "@/types";

interface LiveDashboardProps {
  /** Latest task update from WebSocket */
  taskUpdate: WSTaskUpdate | null;
  /** Latest analysis progress */
  progress: WSAnalysisProgress | null;
  /** Whether currently listening */
  isListening: boolean;
  /** Total tasks count */
  totalTasks: number;
  /** Completed tasks count */
  completedTasks: number;
}

interface AnimatedTask {
  id: string;
  title: string;
  status: TaskStatus;
  summary: string;
  confidence: number;
  timestamp: number;
}

export function LiveDashboard({
  taskUpdate,
  progress,
  isListening,
  totalTasks,
  completedTasks,
}: LiveDashboardProps) {
  const { t } = useLanguage();
  const [recentUpdates, setRecentUpdates] = useState<AnimatedTask[]>([]);

  // Add new task updates to the list
  useEffect(() => {
    if (taskUpdate) {
      setRecentUpdates((prev) => {
        // Avoid duplicates
        if (prev.some((t) => t.id === taskUpdate.task_id)) {
          return prev.map((t) =>
            t.id === taskUpdate.task_id
              ? { ...t, status: taskUpdate.status, summary: taskUpdate.summary, confidence: taskUpdate.confidence }
              : t
          );
        }
        return [
          {
            id: taskUpdate.task_id,
            title: taskUpdate.title || t("dashboard.taskFallback", { id: taskUpdate.task_id.slice(0, 8) }),
            status: taskUpdate.status,
            summary: taskUpdate.summary,
            confidence: taskUpdate.confidence,
            timestamp: taskUpdate.timestamp,
          },
          ...prev,
        ].slice(0, 10); // Keep last 10
      });
    }
  }, [taskUpdate]);

  const progressPercent = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;
  const progressLabel = (() => {
    if (!progress) return "";
    const key = progressKey(progress.stage);
    return key ? t(key) : progress.message;
  })();

  return (
    <div className="rounded-xl bg-gray-800/50 border border-gray-700/50 p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Activity
            size={16}
            className={clsx(
              "transition-colors",
              isListening ? "text-green-400" : "text-gray-500"
            )}
          />
          <h3 className="text-sm font-medium text-gray-300">{t("dashboard.title")}</h3>
        </div>
        {isListening && (
          <span className="flex items-center gap-1 text-xs text-green-400">
            <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
            {t("dashboard.active")}
          </span>
        )}
      </div>

      {/* Progress ring */}
      <div className="flex items-center gap-4 mb-4">
        <div className="relative w-16 h-16">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
            <circle
              cx="18"
              cy="18"
              r="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="text-gray-700"
            />
            <circle
              cx="18"
              cy="18"
              r="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray={`${progressPercent} 100`}
              strokeLinecap="round"
              className="text-primary-500 transition-all duration-500"
            />
          </svg>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-sm font-semibold text-gray-200">
              {completedTasks}
            </span>
          </div>
        </div>
        <div>
          <p className="text-sm text-gray-300">
            {t("dashboard.tasks", { completed: completedTasks, total: totalTasks })}
          </p>
          <p className="text-xs text-gray-500">
            {t("dashboard.completed", { percent: Math.round(progressPercent) })}
          </p>
        </div>
      </div>

      {/* Analysis progress */}
      {progress && progress.stage !== "complete" && (
        <div className="mb-4 p-3 rounded-lg bg-gray-900/30 border border-gray-700/20 animate-fade-in">
          <div className="flex items-center gap-2 mb-2">
            <Zap size={12} className="text-primary-400" />
            <span className="text-xs text-gray-400">{progressLabel}</span>
          </div>
          <div className="h-1 bg-gray-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-primary-500 transition-all duration-300 rounded-full"
              style={{ width: `${progress.progress * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* Recent completed tasks */}
      <div className="space-y-2">
        <h4 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
          {t("dashboard.recent")}
        </h4>
        {recentUpdates.length === 0 ? (
          <p className="text-xs text-gray-600 py-4 text-center">
            {isListening
              ? t("dashboard.analyzing")
              : t("dashboard.noUpdates")}
          </p>
        ) : (
          recentUpdates.map((task) => (
            <div
              key={task.id}
              className={clsx(
                "flex items-start gap-3 p-2 rounded-lg animate-slide-in",
                task.status === "completed"
                  ? "bg-green-900/10 border border-green-700/20"
                  : "bg-gray-900/20 border border-gray-700/10"
              )}
            >
              <CheckCircle2
                size={16}
                className={clsx(
                  "flex-shrink-0 mt-0.5",
                  task.status === "completed"
                    ? "text-green-400 animate-check-bounce"
                    : "text-gray-600"
                )}
              />
              <div className="flex-1 min-w-0">
                <p className="text-xs text-gray-300 truncate">
                  {task.title}
                </p>
                {task.summary && (
                  <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">
                    {task.summary}
                  </p>
                )}
                {task.confidence > 0 && (
                  <span
                    className={clsx(
                      "inline-block mt-1 text-xs px-1.5 py-0.5 rounded",
                      task.confidence >= 0.8
                        ? "bg-green-900/30 text-green-400"
                        : "bg-yellow-900/30 text-yellow-400"
                    )}
                  >
                    {Math.round(task.confidence * 100)}%
                  </span>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
