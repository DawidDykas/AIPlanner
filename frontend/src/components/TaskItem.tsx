/**
 * TaskItem - renders a single task with status visualization.
 *
 * Features:
 * - Animated checkmark for completed tasks
 * - Confidence score display
 * - LLM summary on hover/click
 * - Drag handle for reordering
 */

import { clsx } from "clsx";
import {
  CheckCircle2,
  Circle,
  Clock,
  AlertCircle,
  GripVertical,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useState } from "react";
import type { Task, TaskStatus } from "@/types";
import { useLanguage } from "@/lib/language";

interface TaskItemProps {
  task: Task;
  onToggle?: (taskId: string) => void;
  onDelete?: (taskId: string) => void;
}

const STATUS_CONFIG: Record<
  TaskStatus,
  { icon: typeof CheckCircle2; color: string; bgColor: string }
> = {
  pending: {
    icon: Circle,
    color: "text-gray-400",
    bgColor: "bg-gray-800/50",
  },
  in_progress: {
    icon: Clock,
    color: "text-yellow-400",
    bgColor: "bg-yellow-900/20",
  },
  completed: {
    icon: CheckCircle2,
    color: "text-green-400",
    bgColor: "bg-green-900/20",
  },
  failed: {
    icon: AlertCircle,
    color: "text-red-400",
    bgColor: "bg-red-900/20",
  },
};

export function TaskItem({ task, onToggle, onDelete }: TaskItemProps) {
  const { t } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const config = STATUS_CONFIG[task.status];
  const Icon = config.icon;
  const isCompleted = task.status === "completed";

  return (
    <div
      className={clsx(
        "group rounded-xl border transition-all duration-300",
        config.bgColor,
        isCompleted
          ? "border-green-700/50 shadow-lg shadow-green-900/10"
          : "border-gray-700/50 hover:border-gray-600/50"
      )}
    >
      <div className="flex items-center gap-3 p-4">
        {/* Drag handle */}
        <div className="cursor-grab text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity">
          <GripVertical size={16} />
        </div>

        {/* Status icon */}
        <button
          onClick={() => onToggle?.(task.id)}
          className={clsx(
            "flex-shrink-0 transition-transform hover:scale-110",
            isCompleted && "animate-check-bounce"
          )}
          aria-label={t("taskItem.toggleTask", { title: task.title })}
        >
          <Icon
            size={24}
            className={clsx(
              config.color,
              isCompleted && "drop-shadow-[0_0_8px_rgba(34,197,94,0.5)]"
            )}
          />
        </button>

        {/* Title */}
        <div className="flex-1 min-w-0">
          <h3
            className={clsx(
              "font-medium text-sm",
              isCompleted
                ? "text-gray-400 line-through"
                : "text-gray-100"
            )}
          >
            {task.title}
          </h3>
          {task.description && (
            <p className="text-xs text-gray-500 mt-0.5 truncate">
              {task.description}
            </p>
          )}
        </div>

        {/* Confidence badge */}
        {task.confidence !== null && isCompleted && (
          <span
            className={clsx(
              "text-xs px-2 py-0.5 rounded-full font-medium",
              task.confidence >= 0.8
                ? "bg-green-900/50 text-green-300"
                : task.confidence >= 0.5
                  ? "bg-yellow-900/50 text-yellow-300"
                  : "bg-red-900/50 text-red-300"
            )}
          >
            {Math.round(task.confidence * 100)}%
          </span>
        )}

        {/* Expand toggle */}
        {isCompleted && task.summary && (
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-gray-400 hover:text-gray-200 transition-colors"
            aria-label={t("taskItem.toggleDetails")}
          >
            {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        )}

        {/* Delete button */}
        <button
          onClick={() => onDelete?.(task.id)}
          className="text-gray-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all text-xs"
          aria-label={t("taskItem.deleteTask", { title: task.title })}
        >
          {t("taskItem.delete")}
        </button>
      </div>

      {/* Expanded details */}
      {expanded && isCompleted && task.summary && (
        <div className="px-4 pb-4 pt-0 animate-fade-in">
          <div className="rounded-lg bg-gray-900/50 p-3 border border-gray-700/30">
            <h4 className="text-xs font-semibold text-gray-400 mb-1 uppercase tracking-wider">
              {t("taskItem.summary")}
            </h4>
            <p className="text-sm text-gray-200">{task.summary}</p>
            {task.llm_response && (
              <div className="mt-3">
                <h4 className="text-xs font-semibold text-gray-400 mb-1 uppercase tracking-wider">
                  {t("taskItem.llmResponse")}
                </h4>
                <p className="text-xs text-gray-300 whitespace-pre-wrap">
                  {task.llm_response}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
