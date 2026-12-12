/**
 * TranscriptView - displays real-time transcription from Whisper.
 *
 * Features:
 * - Live transcript scrolling
 * - Confidence indicator
 * - Language badge
 * - Auto-scroll with manual override
 */

import { useEffect, useRef, useState } from "react";
import { MessageSquare, Globe, ArrowDown } from "lucide-react";
import { clsx } from "clsx";
import { useLanguage } from "@/lib/language";
import { progressKey } from "@/lib/i18n";
import type { WSTranscript, WSAnalysisProgress } from "@/types";

interface TranscriptViewProps {
  /** Latest transcript message */
  transcript: WSTranscript | null;
  /** Latest analysis progress */
  progress: WSAnalysisProgress | null;
}

export function TranscriptView({ transcript, progress }: TranscriptViewProps) {
  const { t } = useLanguage();
  const [entries, setEntries] = useState<
    Array<{
      id: number;
      text: string;
      timestamp: number;
      confidence: number;
      language: string;
    }>
  >([]);
  const [autoScroll, setAutoScroll] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);

  // Add new transcript entries
  useEffect(() => {
    if (transcript && transcript.text.trim()) {
      setEntries((prev) => [
        ...prev,
        {
          id: nextId.current++,
          text: transcript.text,
          timestamp: transcript.timestamp,
          confidence: transcript.confidence,
          language: transcript.language,
        },
      ]);
    }
  }, [transcript]);

  // Auto-scroll to bottom
  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [entries, autoScroll]);

  // Detect manual scroll
  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 30;
    setAutoScroll(isAtBottom);
  };

  const formatTimestamp = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const progressLabel = (() => {
    if (!progress) return "";
    const key = progressKey(progress.stage);
    return key ? t(key) : progress.message;
  })();

  return (
    <div className="rounded-xl bg-gray-800/50 border border-gray-700/50 p-4 flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <MessageSquare size={16} className="text-primary-400" />
          <h3 className="text-sm font-medium text-gray-300">{t("transcript.title")}</h3>
          {entries.length > 0 && (
            <span className="text-xs text-gray-500 bg-gray-700 px-1.5 py-0.5 rounded">
              {entries.length}
            </span>
          )}
        </div>

        {/* Analysis progress */}
        {progress && progress.stage !== "complete" && (
          <div className="flex items-center gap-2">
            <div className="w-16 h-1 bg-gray-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-primary-500 transition-all duration-300 rounded-full"
                style={{ width: `${progress.progress * 100}%` }}
              />
            </div>
            <span className="text-xs text-gray-500">{progressLabel}</span>
          </div>
        )}
      </div>

      {/* Transcript entries */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto space-y-2 min-h-[200px] max-h-[400px] pr-1"
      >
        {entries.length === 0 ? (
          <div className="text-center text-gray-500 text-sm py-8">
            <MessageSquare size={24} className="mx-auto mb-2 opacity-50" />
            <p>{t("transcript.empty")}</p>
          </div>
        ) : (
          entries.map((entry) => (
            <div
              key={entry.id}
              className="animate-slide-in rounded-lg bg-gray-900/30 p-3 border border-gray-700/20"
            >
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs text-gray-500 font-mono">
                  {formatTimestamp(entry.timestamp)}
                </span>
                <Globe size={10} className="text-gray-600" />
                <span className="text-xs text-gray-600 uppercase">
                  {entry.language}
                </span>
                <span
                  className={clsx(
                    "text-xs px-1.5 py-0.5 rounded",
                    entry.confidence >= 0.8
                      ? "bg-green-900/30 text-green-400"
                      : entry.confidence >= 0.5
                        ? "bg-yellow-900/30 text-yellow-400"
                        : "bg-red-900/30 text-red-400"
                  )}
                >
                  {Math.round(entry.confidence * 100)}%
                </span>
              </div>
              <p className="text-sm text-gray-200">{entry.text}</p>
            </div>
          ))
        )}
      </div>

      {/* Scroll to bottom button */}
      {!autoScroll && entries.length > 0 && (
        <button
          onClick={() => {
            setAutoScroll(true);
            if (scrollRef.current) {
              scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
            }
          }}
          className="mt-2 self-center text-xs text-primary-400 hover:text-primary-300 flex items-center gap-1 transition-colors"
        >
          <ArrowDown size={12} />
          {t("transcript.scrollDown")}
        </button>
      )}
    </div>
  );
}
