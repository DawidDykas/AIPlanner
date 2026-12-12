/**
 * ConfigPanel - LLM provider configuration.
 *
 * Allows switching between OpenAI and Ollama providers
 * and viewing current configuration.
 */

import { useState, useEffect } from "react";
import { Settings, RefreshCw, AlertCircle } from "lucide-react";
import { clsx } from "clsx";
import { fetchLLMConfig, updateLLMConfig } from "@/services/api";
import type { LLMConfig } from "@/types";

export function ConfigPanel() {
  const [config, setConfig] = useState<LLMConfig | null>(null);
  const [selectedProvider, setSelectedProvider] = useState("");
  const [customModel, setCustomModel] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    loadConfig();
  }, []);

  const loadConfig = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const cfg = await fetchLLMConfig();
      setConfig(cfg);
      setSelectedProvider(cfg.provider);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load config");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);
      setError(null);
      setSuccess(false);
      const updated = await updateLLMConfig({
        provider: selectedProvider,
        model: customModel || undefined,
      });
      setConfig(updated);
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
          <h3 className="text-sm font-medium text-gray-300">Konfiguracja LLM</h3>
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

      {/* Provider selection */}
      <div className="space-y-3">
        <div>
          <label className="block text-xs text-gray-500 mb-1">Provider</label>
          <div className="grid grid-cols-2 gap-2">
            {config?.available_providers.map((provider) => (
              <button
                key={provider}
                onClick={() => {
                  setSelectedProvider(provider);
                  setCustomModel("");
                }}
                className={clsx(
                  "px-3 py-2 rounded-lg text-sm font-medium transition-all border",
                  selectedProvider === provider
                    ? "bg-primary-600/20 border-primary-500/50 text-primary-300"
                    : "bg-gray-900/30 border-gray-700/30 text-gray-400 hover:border-gray-600/50"
                )}
              >
                {provider === "openai" ? "OpenAI" : "Ollama (lokalny)"}
              </button>
            ))}
          </div>
        </div>

        {/* Custom model input */}
        <div>
          <label className="block text-xs text-gray-500 mb-1">
            Model (opcjonalny)
          </label>
          <input
            type="text"
            value={customModel}
            onChange={(e) => setCustomModel(e.target.value)}
            placeholder={
              selectedProvider === "openai" ? "gpt-4o" : "llama3.1"
            }
            className="w-full bg-gray-900/50 border border-gray-600/50 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:border-primary-500/50"
          />
        </div>

        {/* Current config */}
        {config && (
          <div className="p-2 rounded-lg bg-gray-900/30 text-xs text-gray-500">
            <p>Aktualny: {config.provider} / {config.model}</p>
          </div>
        )}

        {/* Save button */}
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
          {isSaving ? "Zapisywanie..." : "Zapisz konfiguracje"}
        </button>
      </div>
    </div>
  );
}
