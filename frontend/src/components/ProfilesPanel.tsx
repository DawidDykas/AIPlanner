/**
 * ProfilesPanel - save the current task list and reset back to a snapshot.
 *
 * Kept inside the task column: one name field, a list of snapshots, and a
 * reset action per profile.
 */

import { useCallback, useEffect, useState } from "react";
import { Pencil, RotateCcw, Save, Trash2 } from "lucide-react";
import { useLanguage } from "@/lib/language";
import { ProfileEditor } from "./ProfileEditor";
import {
  createProfile,
  deleteProfile,
  fetchProfiles,
  resetProfile,
} from "@/services/api";
import type { TaskProfile } from "@/types";

interface ProfilesPanelProps {
  /** Reload the task list after a successful reset. */
  onReset: () => Promise<void> | void;
}

export function ProfilesPanel({ onReset }: ProfilesPanelProps) {
  const { t } = useLanguage();
  const [profiles, setProfiles] = useState<TaskProfile[]>([]);
  const [name, setName] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const response = await fetchProfiles();
      setProfiles(response.profiles);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("profiles.loadError"));
    } finally {
      setIsLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (blank = false) => {
    if (!name.trim()) return;
    try {
      setIsSaving(true);
      setError(null);
      const created = await createProfile(name.trim(), blank ? [] : undefined);
      setName("");
      await load();
      if (blank) setEditingId(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("profiles.createError"));
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = async (profile: TaskProfile) => {
    if (!window.confirm(t("profiles.confirmReset"))) return;
    try {
      setBusyId(profile.id);
      setError(null);
      await resetProfile(profile.id);
      await onReset();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("profiles.resetError"));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (profile: TaskProfile) => {
    try {
      setBusyId(profile.id);
      setError(null);
      await deleteProfile(profile.id);
      setProfiles((prev) => prev.filter((item) => item.id !== profile.id));
      if (editingId === profile.id) setEditingId(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("profiles.deleteError"));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mb-4 animate-fade-in rounded-lg border border-line bg-ink-900 p-3">
      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t("profiles.namePlaceholder")}
          maxLength={120}
          className="min-w-0 flex-1 rounded-md border border-line bg-ink-850 px-2.5 py-1.5 text-xs text-paper placeholder-faint focus:border-primary-500 focus:outline-none"
          onKeyDown={(event) => {
            if (event.key === "Enter") void handleSave();
          }}
        />
        <button
          onClick={() => void handleSave()}
          disabled={!name.trim() || isSaving}
          className="flex shrink-0 items-center gap-1.5 rounded-md bg-primary-500 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-white transition-colors hover:bg-primary-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Save size={11} />
          {t("profiles.save")}
        </button>
        <button
          onClick={() => void handleSave(true)}
          disabled={!name.trim() || isSaving}
          className="shrink-0 rounded-md border border-line px-2 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted transition-colors hover:text-paper disabled:opacity-50"
        >
          {t("profiles.blank")}
        </button>
      </div>

      {error && (
        <div className="mt-2 border-l-2 border-coral bg-coral/5 px-2 py-1.5 text-[11px] text-coral">
          {error}
        </div>
      )}

      <div className="mt-2 border-t border-line">
        {isLoading ? (
          <p className="py-3 text-center font-mono text-[10px] uppercase tracking-widest text-faint">
            {t("config.loading")}
          </p>
        ) : profiles.length === 0 ? (
          <p className="py-3 text-center text-[11px] text-faint">
            {t("profiles.empty")}
          </p>
        ) : (
          profiles.map((profile) => (
            <div
              key={profile.id}
              className="flex items-center gap-2 border-b border-line py-2 last:border-b-0"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs text-paper">{profile.name}</p>
                <p className="font-mono text-[9px] uppercase tracking-wider text-faint">
                  {t("profiles.count", { count: profile.task_count })}
                </p>
              </div>
              <button
                onClick={() => setEditingId(profile.id)}
                aria-label={`${t("profiles.edit")}: ${profile.name}`}
                className="flex shrink-0 items-center gap-1 rounded border border-line px-1.5 py-1 font-mono text-[9px] uppercase tracking-wider text-muted transition-colors hover:text-paper"
              >
                <Pencil size={10} />
                {t("profiles.edit")}
              </button>
              <button
                onClick={() => void handleReset(profile)}
                disabled={busyId === profile.id}
                className="flex shrink-0 items-center gap-1 rounded border border-primary-500/40 px-1.5 py-1 font-mono text-[9px] uppercase tracking-wider text-primary-300 transition-colors hover:bg-primary-500/10 disabled:opacity-50"
              >
                <RotateCcw size={10} />
                {t("profiles.reset")}
              </button>
              <button
                onClick={() => void handleDelete(profile)}
                disabled={busyId === profile.id}
                aria-label={`${t("profiles.delete")}: ${profile.name}`}
                className="shrink-0 text-faint transition-colors hover:text-coral disabled:opacity-50"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))
        )}
      </div>

      {editingId && (
        <ProfileEditor
          profileId={editingId}
          onClose={() => setEditingId(null)}
          onChanged={load}
          onApply={onReset}
        />
      )}
    </div>
  );
}
