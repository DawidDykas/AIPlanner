/**
 * ProfilesBar - profile switcher plus create/reset/delete actions.
 *
 * Tasks belong to one profile; selecting a profile scopes the task list.
 * The Default profile always exists and cannot be deleted.
 */

import { useCallback, useEffect, useState } from "react";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import { useLanguage } from "@/lib/language";
import { taskCountLabel } from "@/lib/plural";
import {
  createProfile,
  deleteProfile,
  fetchProfiles,
  resetProfile,
} from "@/services/api";
import type { TaskProfile } from "@/types";

interface ProfilesBarProps {
  activeId: string | null;
  onSelect: (id: string) => void;
  onReset: () => void;
  /** Bumped when task membership changes, to refresh counters. */
  version: number;
}

export function ProfilesBar({
  activeId,
  onSelect,
  onReset,
  version,
}: ProfilesBarProps) {
  const { t, language } = useLanguage();
  const [profiles, setProfiles] = useState<TaskProfile[]>([]);
  const [name, setName] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      setProfiles((await fetchProfiles()).profiles);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("profiles.loadError"));
    } finally {
      setIsLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load, version]);

  useEffect(() => {
    if (profiles.length === 0) return;
    if (activeId && profiles.some((profile) => profile.id === activeId)) return;
    const fallback = profiles.find((profile) => profile.is_default) ?? profiles[0];
    if (fallback) onSelect(fallback.id);
  }, [profiles, activeId, onSelect]);

  const active = profiles.find((profile) => profile.id === activeId) ?? null;

  const handleCreate = async () => {
    if (!name.trim()) return;
    try {
      setBusy("create");
      setError(null);
      const created = await createProfile(name.trim());
      setName("");
      await load();
      onSelect(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("profiles.createError"));
    } finally {
      setBusy(null);
    }
  };

  const handleReset = async () => {
    if (!active || !window.confirm(t("profiles.confirmReset"))) return;
    try {
      setBusy("reset");
      setError(null);
      await resetProfile(active.id);
      onReset();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("profiles.resetError"));
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async () => {
    if (!active || active.is_default) return;
    if (!window.confirm(t("profiles.confirmDelete"))) return;
    try {
      setBusy("delete");
      setError(null);
      await deleteProfile(active.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("profiles.deleteError"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mb-5 border-b border-line pb-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="label-micro">{t("profiles.title")}</p>
        {isLoading && (
          <span className="font-mono text-[9px] uppercase tracking-widest text-faint">
            {t("config.loading")}
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-1">
        {profiles.map((profile) => {
          const selected = profile.id === activeId;
          return (
            <button
              key={profile.id}
              onClick={() => onSelect(profile.id)}
              aria-pressed={selected}
              className={
                selected
                  ? "rounded border border-primary-500/50 bg-primary-500/10 px-2 py-1 text-left"
                  : "rounded border border-line px-2 py-1 text-left transition-colors hover:border-primary-500/30"
              }
            >
              <span
                className={
                  selected
                    ? "block text-[11px] text-primary-200"
                    : "block text-[11px] text-muted"
                }
              >
                {profile.name}
                {profile.is_default && (
                  <span className="ml-1 font-mono text-[8px] uppercase tracking-wider text-faint">
                    {t("profiles.default")}
                  </span>
                )}
              </span>
              <span className="block font-mono text-[9px] tabular-nums text-faint">
                {taskCountLabel(profile.task_count, language)}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-2 flex gap-1.5">
        <input
          id="new-profile-name"
          name="new-profile-name"
          aria-label={t("profiles.newPlaceholder")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t("profiles.newPlaceholder")}
          maxLength={120}
          className="min-w-0 flex-1 rounded-md border border-line bg-ink-850 px-2 py-1 text-[11px] text-paper placeholder-faint focus:border-primary-500 focus:outline-none"
          onKeyDown={(event) => {
            if (event.key === "Enter") void handleCreate();
          }}
        />
        <button
          onClick={() => void handleCreate()}
          disabled={!name.trim() || busy === "create"}
          aria-label={t("profiles.add")}
          className="flex shrink-0 items-center gap-1 rounded-md border border-line px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-muted transition-colors hover:text-paper disabled:opacity-50"
        >
          <Plus size={10} />
          {t("profiles.add")}
        </button>
      </div>

      {active && (
        <div className="mt-2 flex gap-1.5">
          <button
            onClick={() => void handleReset()}
            disabled={busy === "reset"}
            className="flex items-center gap-1 rounded border border-primary-500/40 px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-primary-300 transition-colors hover:bg-primary-500/10 disabled:opacity-50"
          >
            <RotateCcw size={10} />
            {t("profiles.reset")}
          </button>
          <button
            onClick={() => void handleDelete()}
            disabled={active.is_default || busy === "delete"}
            title={active.is_default ? t("profiles.defaultLocked") : undefined}
            className="flex items-center gap-1 rounded border border-line px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-faint transition-colors hover:text-coral disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 size={10} />
            {t("profiles.delete")}
          </button>
        </div>
      )}

      {error && (
        <div className="mt-2 border-l-2 border-coral bg-coral/5 px-2 py-1.5 text-[11px] text-coral">
          {error}
        </div>
      )}
    </div>
  );
}
