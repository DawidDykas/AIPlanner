/**
 * SummaryPanel - LLM-written session summary with PDF/TXT downloads.
 *
 * The panel can be resized (three heights) or expanded to a full-screen
 * overlay; the generated report is shown inline before downloading.
 */

import { useState } from "react";
import { clsx } from "clsx";
import { FileDown, Maximize2, Minimize2, Sparkles } from "lucide-react";
import { useLanguage } from "@/lib/language";
import { base64ToBytes, downloadBlob } from "@/lib/reports";
import { generateSummary } from "@/services/api";
import type { ReportResult } from "@/types";

interface SummaryPanelProps {
  /** All transcript chunks collected during this session. */
  transcripts: string[];
  /** Profile whose tasks are included in the report. */
  profileId: string | null;
  /** Whether the profile has any tasks to summarise even without audio. */
  hasTasks: boolean;
}

type PanelSize = "compact" | "normal" | "tall";

const SIZE_CLASS: Record<PanelSize, string> = {
  compact: "max-h-40",
  normal: "max-h-56",
  tall: "max-h-[60vh]",
};

const SIZE_LABEL = {
  compact: "summary.sizeCompact",
  normal: "summary.sizeNormal",
  tall: "summary.sizeTall",
} as const;

export function SummaryPanel({
  transcripts,
  profileId,
  hasTasks,
}: SummaryPanelProps) {
  const { t, language } = useLanguage();
  const [result, setResult] = useState<ReportResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [size, setSize] = useState<PanelSize>("normal");
  const [expanded, setExpanded] = useState(false);

  const transcript = transcripts.join("\n").trim();
  const canGenerate = transcript.length > 0 || hasTasks;

  const handleGenerate = async () => {
    if (!canGenerate) return;
    setLoading(true);
    setError(null);
    try {
      const report = await generateSummary({
        language,
        transcript,
        profile_id: profileId ?? undefined,
      });
      setResult(report);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("summary.error"));
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadPdf = () => {
    if (!result) return;
    const bytes = base64ToBytes(result.pdf_base64);
    downloadBlob(
      `${result.filename_base}.pdf`,
      new Blob([bytes], { type: "application/pdf" })
    );
  };

  const handleDownloadTxt = () => {
    if (!result) return;
    downloadBlob(
      `${result.filename_base}.txt`,
      new Blob([result.txt], { type: "text/plain;charset=utf-8" })
    );
  };

  const generatedAt = result
    ? new Date(result.generated_at).toLocaleString(
        language === "pl" ? "pl-PL" : "en-US",
        { dateStyle: "medium", timeStyle: "short" }
      )
    : "";

  return (
    <section
      className={
        expanded
          ? "fixed inset-0 z-[60] !m-0 overflow-y-auto bg-scrim/80 p-4 sm:p-8"
          : ""
      }
    >
      <div
        className={clsx(
          "border border-line bg-ink-900",
          expanded && "mx-auto max-w-4xl"
        )}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
          <div className="flex items-baseline gap-2">
            <p className="label-micro">{t("summary.title")}</p>
            {result && (
              <span className="font-mono text-[10px] tabular-nums text-faint">
                {generatedAt}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div
              className="flex items-center rounded border border-line p-0.5"
              role="group"
              aria-label={t("summary.title")}
            >
              {(["compact", "normal", "tall"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setSize(option)}
                  aria-pressed={size === option}
                  title={t(SIZE_LABEL[option])}
                  className={clsx(
                    "rounded px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-widest transition-colors",
                    size === option
                      ? "bg-primary-500/20 text-primary-200"
                      : "text-faint hover:text-paper"
                  )}
                >
                  {option.charAt(0).toUpperCase()}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setExpanded((value) => !value)}
              aria-label={expanded ? t("summary.collapse") : t("summary.expand")}
              title={expanded ? t("summary.collapse") : t("summary.expand")}
              className="grid h-6 w-6 place-items-center rounded border border-line text-muted transition-colors hover:border-primary-500/50 hover:text-paper"
            >
              {expanded ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
            </button>

            <button
              type="button"
              onClick={() => void handleGenerate()}
              disabled={loading || !canGenerate}
              title={canGenerate ? undefined : t("summary.empty")}
              className="flex items-center gap-1.5 rounded-md border border-primary-500/50 bg-primary-500/10 px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-primary-200 transition-colors hover:bg-primary-500/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Sparkles size={11} />
              {loading ? t("summary.generating") : t("summary.generate")}
            </button>
          </div>
        </div>

        {/* Body */}
        <div
          className={clsx(
            "overflow-y-auto px-3 py-3",
            expanded ? "max-h-none" : SIZE_CLASS[size]
          )}
        >
          {error && (
            <div className="mb-2 border-l-2 border-coral bg-coral/5 px-2 py-1.5 text-[11px] text-coral">
              {t("summary.error")}: {error}
            </div>
          )}

          {loading && (
            <p className="animate-pulse font-mono text-[10px] uppercase tracking-widest text-muted">
              {t("summary.generating")}
            </p>
          )}

          {!loading && result && (
            <article className="space-y-4">
              <header>
                <h3 className="font-display text-[15px] font-semibold leading-snug text-paper">
                  {result.title}
                </h3>
                <p className="mt-1 text-[12px] leading-relaxed text-muted">
                  {result.overview}
                </p>
              </header>

              {result.key_points.length > 0 && (
                <section>
                  <p className="label-micro mb-1">{t("summary.keyPoints")}</p>
                  <ul className="space-y-1">
                    {result.key_points.map((point, index) => (
                      <li
                        key={index}
                        className="flex gap-2 text-[12px] leading-relaxed text-paper"
                      >
                        <span className="text-primary-400">•</span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {result.completed.length > 0 && (
                <section>
                  <p className="label-micro mb-1">{t("summary.completed")}</p>
                  <ul className="space-y-1.5">
                    {result.completed.map((item, index) => (
                      <li
                        key={index}
                        className="border-l border-line pl-2 text-[12px] leading-relaxed"
                      >
                        <span className="text-paper">{item.task}</span>
                        {item.outcome && (
                          <span className="text-muted"> — {item.outcome}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {result.open_items.length > 0 && (
                <section>
                  <p className="label-micro mb-1">{t("summary.open")}</p>
                  <ul className="space-y-1">
                    {result.open_items.map((item, index) => (
                      <li
                        key={index}
                        className="flex gap-2 text-[12px] leading-relaxed text-muted"
                      >
                        <span className="text-faint">□</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {result.closing && (
                <p className="border-l-2 border-primary-500/40 pl-2 text-[12px] italic leading-relaxed text-muted">
                  {result.closing}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-2">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="flex items-center gap-1.5 rounded-md border border-primary-500/50 bg-primary-500/10 px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-primary-200 transition-colors hover:bg-primary-500/20"
                >
                  <FileDown size={11} />
                  {t("summary.downloadPdf")}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTxt}
                  className="flex items-center gap-1.5 rounded-md border border-line px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-muted transition-colors hover:text-paper"
                >
                  <FileDown size={11} />
                  {t("summary.downloadTxt")}
                </button>
                <span className="ml-auto font-mono text-[9px] text-faint">
                  {t("summary.generatedAt", { date: generatedAt })}
                </span>
              </div>
            </article>
          )}

          {!loading && !result && (
            <p className="border border-dashed border-line px-3 py-5 text-center text-[11px] text-faint">
              {t("summary.empty")}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
