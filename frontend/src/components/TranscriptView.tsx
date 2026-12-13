/**
 * TranscriptView - terminal-style live transcript.
 *
 * Chunks are appended into one continuous block of text; no per-chunk
 * timestamps or confidence badges, the session reads as a single paragraph.
 */

import { useEffect, useRef, useState } from "react";
import { MessageSquare, ArrowDown, FileDown } from "lucide-react";
import { useLanguage } from "@/lib/language";
import { progressKey } from "@/lib/i18n";
import type { WSTranscript, WSAnalysisProgress } from "@/types";

interface TranscriptViewProps {
  /** Latest transcript message */
  transcript: WSTranscript | null;
  /** Latest analysis progress */
  progress: WSAnalysisProgress | null;
  /** Generate the session summary and download it as a PDF. */
  onGeneratePdf: () => void;
  /** True while the report is being generated. */
  pdfLoading: boolean;
  /** False when there is neither audio nor tasks to summarise. */
  canGeneratePdf: boolean;
}

export function TranscriptView({
  transcript,
  progress,
  onGeneratePdf,
  pdfLoading,
  canGeneratePdf,
}: TranscriptViewProps) {
  const { t } = useLanguage();
  const [text, setText] = useState("");
  const [autoScroll, setAutoScroll] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Append every transcribed chunk to the running text.
  useEffect(() => {
    if (transcript && transcript.text.trim()) {
      const chunk = transcript.text.trim();
      setText((prev) => (prev ? `${prev} ${chunk}` : chunk));
    }
  }, [transcript]);

  // Auto-scroll to bottom
  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [text, autoScroll]);

  // Detect manual scroll
  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 30;
    setAutoScroll(isAtBottom);
  };

  const progressLabel = (() => {
    if (!progress) return "";
    const key = progressKey(progress.stage);
    return key ? t(key) : progress.message;
  })();

  return (
    <section className="flex h-full flex-col">
      {/* Header */}
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-line pb-2">
        <p className="label-micro shrink-0">{t("transcript.title")}</p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onGeneratePdf}
            disabled={pdfLoading || !canGeneratePdf}
            aria-label={t("summary.pdfHint")}
            title={canGeneratePdf ? t("summary.pdfHint") : t("summary.empty")}
            className="flex items-center gap-1 rounded border border-primary-500/50 bg-primary-500/10 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-primary-200 transition-colors hover:bg-primary-500/20 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FileDown size={10} />
            {pdfLoading ? t("summary.generating") : t("summary.pdf")}
          </button>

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
      </div>

      {/* Continuous text */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="max-h-[360px] min-h-[180px] flex-1 overflow-y-auto pr-1"
      >
        {text.length === 0 ? (
          <div className="border border-dashed border-line px-4 py-8 text-center">
            <MessageSquare size={20} className="mx-auto mb-2 text-faint" />
            <p className="text-xs text-faint">{t("transcript.empty")}</p>
          </div>
        ) : (
          <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-paper">
            {text}
          </p>
        )}
      </div>

      {/* Scroll to bottom */}
      {!autoScroll && text.length > 0 && (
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
