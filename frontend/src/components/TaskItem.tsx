/**
 * TaskItem - one row in the task ledger.
 *
 * A flat row with a numbering gutter, status dot, violet completion bar and
 * an expandable analysis block. No card chrome, no glow.
 */

import { clsx } from "clsx";
import {
  CheckCircle2,
  Circle,
  Clock,
  AlertCircle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useState } from "react";
import type { Task, TaskStatus } from "@/types";
import { useLanguage } from "@/lib/language";

interface TaskItemProps {
  task: Task;
  /** Zero-based position in the ledger (rendered as 01, 02, ...). */
  index: number;
  onToggle?: (taskId: string) => void;
  onDelete?: (taskId: string) => void;
}

const STATUS_CONFIG: Record<
  TaskStatus,
  { icon: typeof CheckCircle2; color: string }
> = {
  pending: { icon: Circle, color: "text-faint" },
  in_progress: { icon: Clock, color: "text-amber" },
  completed: { icon: CheckCircle2, color: "text-primary-300" },
  failed: { icon: AlertCircle, color: "text-coral" },
};

export function TaskItem({ task, index, onToggle, onDelete }: TaskItemProps) {
  const { t } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const config = STATUS_CONFIG[task.status];
  const Icon = config.icon;
  const isCompleted = task.status === "completed";

  return (
    <div
      className={clsx(
        "group relative border-b border-line transition-colors",
        isCompleted && "bg-primary-500/[0.035]"
      )}
    >
      {isCompleted && (
        <span className="absolute inset-y-0 left-0 w-0.5 bg-primary-500" />
      )}

      <div className="flex items-start gap-3 py-3 pl-4 pr-2">
        <span className="mt-1 w-5 shrink-0 font-mono text-[10px] tabular-nums text-faint">
          {String(index + 1).padStart(2, "0")}
        </span>

        <button
          onClick={() => onToggle?.(task.id)}
          className="mt-0.5 shrink-0 transition-transform hover:scale-110"
          aria-label={t("taskItem.toggleTask", { title: task.title })}
        >
          <Icon size={16} className={config.color} />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <h3
              className={clsx(
                "truncate text-[13px] font-medium",
                isCompleted ? "text-muted line-through" : "text-paper"
              )}
            >
              {task.title}
            </h3>
            {task.confidence !== null && isCompleted && (
              <span className="shrink-0 font-mono text-[10px] tabular-nums text-faint">
                {Math.round(task.confidence * 100)}%
              </span>
            )}
          </div>
          {task.description && (
            <p className="mt-0.5 truncate text-[11px] text-faint">
              {task.description}
            </p>
          )}
        </div>

        {isCompleted && task.summary && (
          <button
            onClick={() => setExpanded(!expanded)}
            className="mt-0.5 shrink-0 text-faint transition-colors hover:text-paper"
            aria-label={t("taskItem.toggleDetails")}
          >
            {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        )}

        <button
          onClick={() => onDelete?.(task.id)}
          className="mt-0.5 shrink-0 font-mono text-[10px] uppercase tracking-wider text-faint opacity-0 transition-all hover:text-coral group-hover:opacity-100"
          aria-label={t("taskItem.deleteTask", { title: task.title })}
        >
          {t("taskItem.delete")}
        </button>
      </div>

      {expanded && isCompleted && task.summary && (
        <div className="animate-fade-in border-t border-line bg-ink-900/60 px-4 py-3">
          <p className="label-micro">{t("taskItem.summary")}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">{task.summary}</p>
          {task.llm_response && (
            <div className="mt-3 border-t border-line/70 pt-2">
              <p className="label-micro">{t("taskItem.llmResponse")}</p>
              <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-faint">
                {task.llm_response}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
