/**
 * useSummaryReport - owns the generated session report.
 *
 * Lifted to App so the transcript header (one-click PDF) and the summary
 * panel act on the same report instead of generating it twice.
 */

import { useCallback, useMemo, useState } from "react";
import { base64ToBytes, downloadBlob } from "@/lib/reports";
import { generateSummary } from "@/services/api";
import type { Language, ReportResult } from "@/types";

interface UseSummaryReportOptions {
  /** All transcript chunks collected during this session. */
  transcripts: string[];
  /** Profile whose tasks are included in the report. */
  profileId: string | null;
  /** Whether the profile has any tasks to summarise even without audio. */
  hasTasks: boolean;
  language: Language;
}

export interface SummaryReportState {
  result: ReportResult | null;
  loading: boolean;
  error: string | null;
  /** Audio transcript or tasks available. */
  canGenerate: boolean;
  generate: () => Promise<ReportResult | null>;
  downloadPdf: (report?: ReportResult | null) => void;
  downloadTxt: (report?: ReportResult | null) => void;
}

export function useSummaryReport({
  transcripts,
  profileId,
  hasTasks,
  language,
}: UseSummaryReportOptions): SummaryReportState {
  const [result, setResult] = useState<ReportResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const transcript = useMemo(() => transcripts.join("\n").trim(), [transcripts]);
  const canGenerate = transcript.length > 0 || hasTasks;

  const generate = useCallback(async (): Promise<ReportResult | null> => {
    if (!canGenerate) return null;
    setLoading(true);
    setError(null);
    try {
      const report = await generateSummary({
        language,
        transcript,
        profile_id: profileId ?? undefined,
      });
      setResult(report);
      return report;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      setLoading(false);
    }
  }, [canGenerate, language, transcript, profileId]);

  const downloadPdf = useCallback(
    (report: ReportResult | null = result) => {
      if (!report) return;
      const bytes = base64ToBytes(report.pdf_base64);
      downloadBlob(
        `${report.filename_base}.pdf`,
        new Blob([bytes], { type: "application/pdf" })
      );
    },
    [result]
  );

  const downloadTxt = useCallback(
    (report: ReportResult | null = result) => {
      if (!report) return;
      downloadBlob(
        `${report.filename_base}.txt`,
        new Blob([report.txt], { type: "text/plain;charset=utf-8" })
      );
    },
    [result]
  );

  return {
    result,
    loading,
    error,
    canGenerate,
    generate,
    downloadPdf,
    downloadTxt,
  };
}
