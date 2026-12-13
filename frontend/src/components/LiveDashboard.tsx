/**
 * LiveDashboard - compact session counters and recent updates.
 *
 * Three ink stat tiles, a hairline progress rule and flat activity rows.
 */

import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { clsx } from "clsx";
import { useLanguage } from "@/lib/language";
import { progressKey } from "@/lib/i18n";
import { taskCountLabel } from "@/lib/plural";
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
  const { t, language } = useLanguage();
  const [recentUpdates, setRecentUpdates] = useState<AnimatedTask[]>([]);

  // Add new task updates to the list
  useEffect(() => {
    if (taskUpdate) {
      setRecentUpdates((prev) => {
        if (prev.some((task) => task.id === taskUpdate.task_id)) {
          return prev.map((task) =>
            task.id === taskUpdate.task_id
              ? {
                  ...task,
                  status: taskUpdate.status,
                  summary: taskUpdate.summary,
                  confidence: taskUpdate.confidence,
                }
              : task
          );
        }
        return [
          {
            id: taskUpdate.task_id,
            title:
              taskUpdate.title ||
              t("dashboard.taskFallback", { id: taskUpdate.task_id.slice(0, 8) }),
            status: taskUpdate.status,
            summary: taskUpdate.summary,
            confidence: taskUpdate.confidence,
            timestamp: taskUpdate.timestamp,
          },
          ...prev,
        ].slice(0, 10);
      });
    }
  }, [taskUpdate, t]);

  const progressPercent = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;
  const progressLabel = (() => {
    if (!progress) return "";
    const key = progressKey(progress.stage);
    return key ? t(key) : progress.message;
  })();

  return (
    <section>
      {/* Header */}
      <div className="mb-3 flex items-baseline justify-between border-b border-line pb-2">
        <p className="label-micro">{t("dashboard.title")}</p>
        {isListening && (
          <span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-acid">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-acid" />
            {t("dashboard.active")}
          </span>
        )}
      </div>

      {/* Stat tiles */}
      <div className="grid grid-cols-3 border border-line">
        {[
          { value: totalTasks, label: "dashboard.total" as const },
          { value: completedTasks, label: "dashboard.done" as const },
          { value: Math.max(0, totalTasks - completedTasks), label: "dashboard.left" as const },
        ].map((stat, index) => (
          <div
            key={stat.label}
            className={clsx(
              "px-3 py-2.5",
              index > 0 && "border-l border-line"
            )}
          >
            <p className="font-display text-xl font-semibold leading-none tabular-nums">
              {stat.value}
            </p>
            <p className="mt-1 font-mono text-[9px] uppercase tracking-widest text-faint">
              {t(stat.label)}
            </p>
          </div>
        ))}
      </div>

      {/* Progress */}
      <div className="mt-3">
        <div className="h-px w-full bg-ink-800">
          <div
            className="h-px bg-primary-500 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
        <div className="mt-1.5 flex justify-between font-mono text-[10px] text-faint">
          <span>{completedTasks} / {taskCountLabel(totalTasks, language)}</span>
          <span>{t("dashboard.completed", { percent: Math.round(progressPercent) })}</span>
        </div>
      </div>

      {/* Analysis progress */}
      {progress && progress.stage !== "complete" && (
        <div className="mt-4 animate-fade-in border-l-2 border-primary-500 pl-2">
          <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
            {progressLabel}
          </p>
          <div className="mt-1.5 h-px w-full bg-ink-800">
            <div
              className="h-px bg-primary-500 transition-all duration-300"
              style={{ width: `${progress.progress * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* Recent updates */}
      <div className="mt-5">
        <p className="label-micro mb-2">{t("dashboard.recent")}</p>
        {recentUpdates.length === 0 ? (
          <p className="border border-dashed border-line px-3 py-5 text-center text-[11px] text-faint">
            {isListening ? t("dashboard.analyzing") : t("dashboard.noUpdates")}
          </p>
        ) : (
          <div className="border-t border-line">
            {recentUpdates.map((task) => (
              <div
                key={task.id}
                className="animate-fade-in border-b border-line py-2.5"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-[12px] text-paper">{task.title}</p>
                  {task.confidence > 0 && (
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-faint">
                      {Math.round(task.confidence * 100)}%
                    </span>
                  )}
                </div>
                {task.summary && (
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-faint">
                    {task.summary}
                  </p>
                )}
                {task.status === "completed" && (
                  <span className="mt-1 inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-widest text-primary-300">
                    <CheckCircle2 size={10} />
                    {task.status}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
