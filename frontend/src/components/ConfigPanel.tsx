/**
 * ConfigPanel - LLM provider and model configuration.
 *
 * The backend can analyse tasks with OpenAI or OpenCode inference; Whisper
 * transcription always runs locally. This panel switches provider and model.
 */

import { useState, useEffect } from "react";
import { Settings, RefreshCw, AlertCircle } from "lucide-react";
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

  if (isLoading) {
    return (
      <div className="rounded-xl bg-gray-800/50 border border-gray-700/50 p-4">
        <div className="text-center text-gray-500 text-sm">{t("config.loading")}</div>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-gray-800/50 border border-gray-700/50 p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Settings size={16} className="text-gray-400" />
          <h3 className="text-sm font-medium text-gray-300">{t("config.title")}</h3>
        </div>
        <button
          onClick={loadConfig}
          className="text-gray-500 hover:text-gray-300 transition-colors"
          aria-label={t("config.refresh")}
        >
          <RefreshCw size={14} />
        </button>
      </div>

      {/* Error/success messages */}
      {error && (
        <div className="mb-3 p-2 rounded-lg bg-red-900/30 border border-red-700/50 text-red-300 text-xs flex items-center gap-2">
          <AlertCircle size={12} />
          {error}
        </div>
      )}
      {success && (
        <div className="mb-3 p-2 rounded-lg bg-green-900/30 border border-green-700/50 text-green-300 text-xs">
          {t("config.saved")}
        </div>
      )}

      <div className="space-y-3">
        <div>
          <label className="block text-xs text-gray-500 mb-1">{t("config.provider")}</label>
          <div className="grid grid-cols-2 gap-2">
            {PROVIDERS.map((item) => (
              <button
                key={item.id}
                onClick={() => setProvider(item.id)}
                className={clsx(
                  "px-3 py-2 rounded-lg text-sm font-medium transition-all border",
                  provider === item.id
                    ? "bg-primary-600/20 border-primary-500/50 text-primary-300"
                    : "bg-gray-900/30 border-gray-700/30 text-gray-400 hover:border-gray-600/50"
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs text-gray-500 mb-1">{t("config.model")}</label>
          <input
            type="text"
            value={model}
            onChange={(event) => setModel(event.target.value)}
            placeholder={provider === "opencode" ? "deepseek-v4.1-flash" : "gpt-4o"}
            className="w-full bg-gray-900/50 border border-gray-600/50 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-primary-500/50"
          />
        </div>

        {config && (
          <div className="p-2 rounded-lg bg-gray-900/30 text-xs text-gray-500">
            <p>
              {t("config.current", { provider: config.provider, model: config.model })}
            </p>
          </div>
        )}

        <button
          onClick={handleSave}
          disabled={isSaving}
          className={clsx(
            "w-full px-4 py-2 rounded-lg text-sm font-medium transition-colors",
            isSaving
              ? "bg-gray-700 text-gray-500 cursor-not-allowed"
              : "bg-primary-600 hover:bg-primary-500 text-white"
          )}
        >
          {isSaving ? t("config.saving") : t("config.save")}
        </button>
      </div>
    </div>
  );
}
