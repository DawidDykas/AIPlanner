/**
 * ConfigPanel - OpenAI model configuration.
 *
 * The backend is OpenAI-only: LLM analysis and Whisper transcription both use
 * the configured API key. This panel lets the user change the chat model.
 */

import { useState, useEffect } from "react";
import { Settings, RefreshCw, AlertCircle } from "lucide-react";
import { clsx } from "clsx";
import { fetchLLMConfig, updateLLMConfig } from "@/services/api";
import type { LLMConfig } from "@/types";

export function ConfigPanel() {
  const [config, setConfig] = useState<LLMConfig | null>(null);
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
      setModel(cfg.model);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load config");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadConfig();
  }, []);

  const handleSave = async () => {
    if (!model.trim()) return;

    try {
      setIsSaving(true);
      setError(null);
      setSuccess(false);
      const updated = await updateLLMConfig({ model: model.trim() });
      setConfig(updated);
      setModel(updated.model);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update config");
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="rounded-xl bg-gray-800/50 border border-gray-700/50 p-4">
        <div className="text-center text-gray-500 text-sm">Ladowanie...</div>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-gray-800/50 border border-gray-700/50 p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Settings size={16} className="text-gray-400" />
          <h3 className="text-sm font-medium text-gray-300">Konfiguracja OpenAI</h3>
        </div>
        <button
          onClick={loadConfig}
          className="text-gray-500 hover:text-gray-300 transition-colors"
          aria-label="Refresh config"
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
          Konfiguracja zapisana
        </div>
      )}

      <div className="space-y-3">
        <div>
          <label className="block text-xs text-gray-500 mb-1">Provider</label>
          <div className="px-3 py-2 rounded-lg bg-gray-900/30 border border-gray-700/30 text-sm text-gray-300">
            OpenAI
          </div>
        </div>

        <div>
          <label className="block text-xs text-gray-500 mb-1">Model</label>
          <input
            type="text"
            value={model}
            onChange={(event) => setModel(event.target.value)}
            placeholder="gpt-4o"
            className="w-full bg-gray-900/50 border border-gray-600/50 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-primary-500/50"
          />
        </div>

        {config && (
          <div className="p-2 rounded-lg bg-gray-900/30 text-xs text-gray-500">
            <p>Aktualny: {config.model}</p>
          </div>
        )}

        <button
          onClick={handleSave}
          disabled={isSaving || !model.trim()}
          className={clsx(
            "w-full px-4 py-2 rounded-lg text-sm font-medium transition-colors",
            isSaving || !model.trim()
              ? "bg-gray-700 text-gray-500 cursor-not-allowed"
              : "bg-primary-600 hover:bg-primary-500 text-white"
          )}
        >
          {isSaving ? "Zapisywanie..." : "Zapisz konfiguracje"}
        </button>
      </div>
    </div>
  );
}
