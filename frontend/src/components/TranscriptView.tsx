/**
 * TranscriptView - terminal-style live transcript.
 *
 * Timestamps sit in a mono gutter; text is plain, not chat bubbles.
 */

import { useEffect, useRef, useState } from "react";
import { MessageSquare, ArrowDown } from "lucide-react";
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
    <section className="flex h-full flex-col">
      {/* Header */}
      <div className="mb-3 flex items-center justify-between border-b border-line pb-2">
        <div className="flex items-baseline gap-2">
          <p className="label-micro">{t("transcript.title")}</p>
          {entries.length > 0 && (
            <span className="font-mono text-[10px] tabular-nums text-faint">
              {entries.length}
            </span>
          )}
        </div>

        {progress && progress.stage !== "complete" && (
          <div className="flex items-center gap-2">
            <div className="h-px w-16 bg-ink-800">
              <div
                className="h-px bg-primary-500 transition-all duration-300"
                style={{ width: `${progress.progress * 100}%` }}
              />
            </div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-faint">
              {progressLabel}
            </span>
          </div>
        )}
      </div>

      {/* Entries */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="max-h-[360px] min-h-[180px] flex-1 overflow-y-auto pr-1"
      >
        {entries.length === 0 ? (
          <div className="border border-dashed border-line px-4 py-8 text-center">
            <MessageSquare size={20} className="mx-auto mb-2 text-faint" />
            <p className="text-xs text-faint">{t("transcript.empty")}</p>
          </div>
        ) : (
          entries.map((entry) => (
            <article
              key={entry.id}
              className="animate-fade-in border-b border-line py-2.5 last:border-b-0"
            >
              <div className="flex items-baseline gap-2 font-mono text-[10px] tabular-nums text-faint">
                <span className="w-10">{formatTimestamp(entry.timestamp)}</span>
                <span className="uppercase">{entry.language}</span>
                <span>·</span>
                <span>{Math.round(entry.confidence * 100)}%</span>
              </div>
              <p className="mt-1 text-[13px] leading-relaxed text-paper">
                {entry.text}
              </p>
            </article>
          ))
        )}
      </div>

      {/* Scroll to bottom */}
      {!autoScroll && entries.length > 0 && (
        <button
          onClick={() => {
            setAutoScroll(true);
            if (scrollRef.current) {
              scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
            }
          }}
          className="mt-2 flex items-center gap-1 self-center font-mono text-[10px] uppercase tracking-widest text-primary-300 transition-colors hover:text-primary-200"
        >
          <ArrowDown size={11} />
          {t("transcript.scrollDown")}
        </button>
      )}
    </section>
  );
}
