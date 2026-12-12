/**
 * ConfigPanel - collapsible LLM settings.
 *
 * Kept low in the hierarchy: the session and transcript are the focus, not
 * the provider form.
 */

import { useState, useEffect } from "react";
import {
  Settings,
  RefreshCw,
  AlertCircle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { clsx } from "clsx";
import { fetchLLMConfig, updateLLMConfig } from "@/services/api";
import { useLanguage } from "@/lib/language";
import type { LLMConfig, LLMProvider } from "@/types";

const PROVIDERS: Array<{ id: LLMProvider; label: string }> = [
  { id: "openai", label: "OpenAI" },
  { id: "opencode", label: "OpenCode" },
];

export function ConfigPanel() {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [config, setConfig] = useState<LLMConfig | null>(null);
  const [provider, setProvider] = useState<LLMProvider>("openai");
  const [model, setModel] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const loadConfig = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const cfg = await fetchLLMConfig();
      setConfig(cfg);
      setProvider(cfg.provider);
      setModel(cfg.model);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("config.loadError"));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadConfig();
  }, []);

  const handleSave = async () => {
    try {
      setIsSaving(true);
      setError(null);
      setSuccess(false);
      const updated = await updateLLMConfig({
        provider,
        model: model.trim() || undefined,
      });
      setConfig(updated);
      setProvider(updated.provider);
      setModel(updated.model);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("config.saveError"));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section>
      <button
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center justify-between border-b border-line pb-2 text-left"
      >
        <span className="flex items-center gap-2 whitespace-nowrap">
          <Settings size={12} className="text-faint" />
          <span className="label-micro">{t("config.settings")}</span>
        </span>
        <span className="flex min-w-0 items-center gap-2 font-mono text-[10px] text-faint">
          <span className="truncate">
            {config ? `${config.provider} / ${config.model}` : ""}
          </span>
          {open ? <ChevronUp size={12} className="shrink-0" /> : <ChevronDown size={12} className="shrink-0" />}
        </span>
      </button>

      {open && (
        <div className="animate-fade-in pt-3">
          {isLoading ? (
            <p className="font-mono text-[10px] uppercase tracking-widest text-faint">
              {t("config.loading")}
            </p>
          ) : (
            <div className="space-y-3">
              {error && (
                <div className="flex items-start gap-2 border-l-2 border-coral bg-coral/5 px-2 py-1.5 text-[11px] text-coral">
                  <AlertCircle size={12} className="mt-0.5 shrink-0" />
                  {error}
                </div>
              )}
              {success && (
                <div className="border-l-2 border-acid bg-acid/5 px-2 py-1.5 text-[11px] text-acid">
                  {t("config.saved")}
                </div>
              )}

              <div>
                <label className="label-micro mb-1 block">
                  {t("config.provider")}
                </label>
                <div className="grid grid-cols-2 gap-0.5 rounded-md border border-line bg-ink-900 p-0.5">
                  {PROVIDERS.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => setProvider(item.id)}
                      aria-pressed={provider === item.id}
                      className={clsx(
                        "rounded px-2 py-1.5 text-[11px] font-medium transition-colors",
                        provider === item.id
                          ? "bg-primary-500 text-white"
                          : "text-muted hover:text-paper"
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="label-micro mb-1 block">
                  {t("config.model")}
                </label>
                <input
                  type="text"
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                  placeholder={
                    provider === "opencode" ? "deepseek-v4.1-flash" : "gpt-4o"
                  }
                  className="w-full rounded-md border border-line bg-ink-850 px-2.5 py-2 font-mono text-[11px] text-paper placeholder-faint focus:border-primary-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="truncate font-mono text-[10px] text-faint">
                  {config
                    ? t("config.current", {
                        provider: config.provider,
                        model: config.model,
                      })
                    : ""}
                </span>
                <button
                  onClick={loadConfig}
                  className="flex shrink-0 items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-faint transition-colors hover:text-paper"
                  aria-label={t("config.refresh")}
                >
                  <RefreshCw size={10} />
                </button>
              </div>

              <button
                onClick={handleSave}
                disabled={isSaving}
                className={clsx(
                  "h-9 w-full rounded-md text-[11px] font-medium transition-colors",
                  isSaving
                    ? "cursor-not-allowed bg-ink-800 text-faint"
                    : "bg-primary-500 text-white hover:bg-primary-600"
                )}
              >
                {isSaving ? t("config.saving") : t("config.save")}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
