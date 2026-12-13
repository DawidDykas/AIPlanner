/**
 * ProfileEditor - edit a profile's name and task items, then apply it.
 */

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Check, Plus, Trash2 } from "lucide-react";
import { useLanguage } from "@/lib/language";
import {
  addProfileItem,
  deleteProfileItem,
  fetchProfile,
  resetProfile,
  updateProfile,
  updateProfileItem,
} from "@/services/api";
import type { ProfileDetail, ProfileItem } from "@/types";

interface ProfileEditorProps {
  profileId: string;
  onClose: () => void;
  onChanged: () => Promise<void> | void;
  onApply: () => Promise<void> | void;
}

export function ProfileEditor({
  profileId,
  onClose,
  onChanged,
  onApply,
}: ProfileEditorProps) {
  const { t } = useLanguage();
  const [name, setName] = useState("");
  const [items, setItems] = useState<ProfileItem[]>([]);
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const applyDetail = useCallback((detail: ProfileDetail) => {
    setName(detail.name);
    setItems(detail.items);
  }, []);

  const load = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      applyDetail(await fetchProfile(profileId));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("profiles.detailError"));
    } finally {
      setIsLoading(false);
    }
  }, [profileId, applyDetail, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRename = async () => {
    if (!name.trim()) return;
    try {
      setBusy("rename");
      setError(null);
      applyDetail(await updateProfile(profileId, name.trim()));
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("profiles.renameError"));
    } finally {
      setBusy(null);
    }
  };

  const handleAdd = async () => {
    if (!newTitle.trim()) return;
    try {
      setBusy("add");
      setError(null);
      applyDetail(
        await addProfileItem(profileId, {
          title: newTitle.trim(),
          description: newDescription,
        })
      );
      setNewTitle("");
      setNewDescription("");
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("profiles.addError"));
    } finally {
      setBusy(null);
    }
  };

  const handleSaveItem = async (index: number) => {
    const item = items[index];
    if (!item || !item.title.trim()) return;
    try {
      setBusy(`item-${index}`);
      setError(null);
      applyDetail(
        await updateProfileItem(profileId, index, {
          title: item.title.trim(),
          description: item.description,
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : t("profiles.updateError"));
    } finally {
      setBusy(null);
    }
  };

  const handleRemoveItem = async (index: number) => {
    try {
      setBusy(`item-${index}`);
      setError(null);
      applyDetail(await deleteProfileItem(profileId, index));
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("profiles.removeError"));
    } finally {
      setBusy(null);
    }
  };

  const handleApply = async () => {
    if (!window.confirm(t("profiles.confirmReset"))) return;
    try {
      setBusy("apply");
      setError(null);
      await resetProfile(profileId);
      await onApply();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("profiles.resetError"));
    } finally {
      setBusy(null);
    }
  };

  const updateItem = (index: number, patch: Partial<ProfileItem>) => {
    setItems((prev) =>
      prev.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...patch } : item
      )
    );
  };

  return (
    <div className="mt-3 animate-fade-in border-t border-line pt-3">
      <div className="mb-3 flex items-center justify-between">
        <button
          onClick={onClose}
          className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest text-faint transition-colors hover:text-paper"
        >
          <ArrowLeft size={11} />
          {t("profiles.back")}
        </button>
        <button
          onClick={() => void handleApply()}
          disabled={busy === "apply"}
          className="rounded border border-primary-500/40 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-primary-300 transition-colors hover:bg-primary-500/10 disabled:opacity-50"
        >
          {t("profiles.apply")}
        </button>
      </div>

      {error && (
        <div className="mb-2 border-l-2 border-coral bg-coral/5 px-2 py-1.5 text-[11px] text-coral">
          {error}
        </div>
      )}

      {isLoading ? (
        <p className="py-3 text-center font-mono text-[10px] uppercase tracking-widest text-faint">
          {t("config.loading")}
        </p>
      ) : (
        <>
          <label className="label-micro mb-1 block">{t("profiles.name")}</label>
          <div className="flex gap-2">
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={120}
              className="min-w-0 flex-1 rounded-md border border-line bg-ink-850 px-2.5 py-1.5 text-xs text-paper focus:border-primary-500 focus:outline-none"
            />
            <button
              onClick={() => void handleRename()}
              disabled={!name.trim() || busy === "rename"}
              className="shrink-0 rounded-md border border-line px-2 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted transition-colors hover:text-paper disabled:opacity-50"
            >
              {t("profiles.saveItem")}
            </button>
          </div>

          <div className="mt-3 border-t border-line">
            {items.length === 0 ? (
              <p className="py-3 text-center text-[11px] text-faint">
                {t("profiles.itemsEmpty")}
              </p>
            ) : (
              items.map((item, index) => (
                <div
                  key={index}
                  className="border-b border-line py-2 last:border-b-0"
                >
                  <div className="flex items-center gap-2">
                    <span className="w-4 shrink-0 font-mono text-[9px] tabular-nums text-faint">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <input
                      value={item.title}
                      onChange={(event) =>
                        updateItem(index, { title: event.target.value })
                      }
                      maxLength={500}
                      placeholder={t("profiles.itemTitlePlaceholder")}
                      className="min-w-0 flex-1 rounded border border-line bg-ink-850 px-2 py-1 text-xs text-paper placeholder-faint focus:border-primary-500 focus:outline-none"
                    />
                    <button
                      onClick={() => void handleSaveItem(index)}
                      disabled={
                        !item.title.trim() || busy === `item-${index}`
                      }
                      aria-label={t("profiles.saveItem")}
                      className="shrink-0 text-primary-300 transition-colors hover:text-primary-200 disabled:opacity-40"
                    >
                      <Check size={13} />
                    </button>
                    <button
                      onClick={() => void handleRemoveItem(index)}
                      disabled={busy === `item-${index}`}
                      aria-label={t("profiles.removeItem")}
                      className="shrink-0 text-faint transition-colors hover:text-coral disabled:opacity-40"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                  <input
                    value={item.description}
                    onChange={(event) =>
                      updateItem(index, { description: event.target.value })
                    }
                    maxLength={2000}
                    placeholder={t("profiles.itemDescriptionPlaceholder")}
                    className="ml-6 mt-1 w-[calc(100%-1.5rem)] rounded border border-line bg-ink-850 px-2 py-1 text-[11px] text-muted placeholder-faint focus:border-primary-500 focus:outline-none"
                  />
                </div>
              ))
            )}
          </div>

          <div className="mt-3 border-t border-line pt-3">
            <input
              value={newTitle}
              onChange={(event) => setNewTitle(event.target.value)}
              placeholder={t("profiles.itemTitlePlaceholder")}
              maxLength={500}
              className="w-full rounded-md border border-line bg-ink-850 px-2.5 py-1.5 text-xs text-paper placeholder-faint focus:border-primary-500 focus:outline-none"
              onKeyDown={(event) => {
                if (event.key === "Enter") void handleAdd();
              }}
            />
            <input
              value={newDescription}
              onChange={(event) => setNewDescription(event.target.value)}
              placeholder={t("profiles.itemDescriptionPlaceholder")}
              maxLength={2000}
              className="mt-1 w-full rounded-md border border-line bg-ink-850 px-2.5 py-1.5 text-[11px] text-muted placeholder-faint focus:border-primary-500 focus:outline-none"
            />
            <button
              onClick={() => void handleAdd()}
              disabled={!newTitle.trim() || busy === "add"}
              className="mt-2 flex w-full items-center justify-center gap-1 rounded-md bg-primary-500 py-1.5 font-mono text-[10px] uppercase tracking-wider text-white transition-colors hover:bg-primary-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus size={11} />
              {t("profiles.addItem")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
