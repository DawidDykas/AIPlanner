/**
 * UI translations. `pl` is the source of truth for keys; `en` must mirror it
 * (enforced by a unit test), so a missing translation fails the build.
 */

import type { Language } from "@/types";

const pl = {
  "app.connected": "Polaczono",
  "app.disconnected": "Rozlaczono",
  "app.language": "Jezyk",
  "app.themeDark": "Wlacz ciemny motyw",
  "app.themeLight": "Wlacz jasny motyw",

  "taskList.title": "Taski",
  "taskList.add": "Dodaj task",
  "taskList.progress": "{percent}% ukończone",
  "taskList.titlePlaceholder": "Nazwa taska...",
  "taskList.descriptionPlaceholder": "Opis (opcjonalny)...",
  "taskList.cancel": "Anuluj",
  "taskList.addConfirm": "Dodaj",
  "taskList.loading": "Ladowanie taskow...",
  "taskList.empty": "Brak taskow. Dodaj pierwszy task powyzej.",
  "taskList.loadError": "Nie udalo sie wczytac taskow",
  "taskList.createError": "Nie udalo sie dodac taska",
  "taskList.deleteError": "Nie udalo sie usunac taska",
  "taskList.updateError": "Nie udalo sie zaktualizowac taska",

  "taskItem.status.pending": "Oczekuje",
  "taskItem.status.in_progress": "W trakcie",
  "taskItem.status.completed": "Ukończone",
  "taskItem.status.failed": "Blad",
  "taskItem.delete": "Usun",
  "taskItem.summary": "Podsumowanie",
  "taskItem.llmResponse": "Pelna odpowiedz LLM",
  "taskItem.toggleTask": "Przelacz task: {title}",
  "taskItem.toggleDetails": "Pokaz szczegoly",
  "taskItem.deleteTask": "Usun task: {title}",

  "audio.title": "Nagrywanie audio",
  "audio.record": "Nagrywaj",
  "audio.resume": "Wznow",
  "audio.pause": "Pauza",
  "audio.stop": "Zatrzymaj",
  "audio.recording": "Nagrywanie...",
  "audio.paused": "Wstrzymano",
  "audio.noConnection": "Brak polaczenia WebSocket",
  "audio.noList": "Wybierz liste taskow",
  "audio.ready": "Gotowy do nagrywania",
  "audio.error": "Blad nagrywania",

  "transcript.title": "Transkrypcja",
  "transcript.empty": "Transkrypcja pojawi sie tutaj po uruchomieniu nagrywania.",
  "transcript.scrollDown": "Przewin w dol",

  "profiles.title": "Profile",
  "profiles.save": "Zapisz listę",
  "profiles.namePlaceholder": "Nazwa profilu...",
  "profiles.empty": "Brak profili. Zapisz obecną listę.",
  "profiles.reset": "Przywróć",
  "profiles.delete": "Usuń",
  "profiles.count": "{count} zadań",
  "profiles.confirmReset": "Przywrócić taski z profilu? Obecna lista zostanie zastąpiona.",
  "profiles.loadError": "Nie udało się wczytać profili",
  "profiles.createError": "Nie udało się zapisać profilu",
  "profiles.deleteError": "Nie udało się usunąć profilu",
  "profiles.resetError": "Nie udało się przywrócić profilu",
  "profiles.edit": "Edytuj",
  "profiles.blank": "Pusty",
  "profiles.back": "Wróć",
  "profiles.name": "Nazwa",
  "profiles.itemsEmpty": "Profil jest pusty. Dodaj pierwszy element.",
  "profiles.itemTitlePlaceholder": "Tytuł elementu...",
  "profiles.itemDescriptionPlaceholder": "Opis (opcjonalny)...",
  "profiles.addItem": "Dodaj element",
  "profiles.saveItem": "Zapisz",
  "profiles.apply": "Zastosuj",
  "profiles.removeItem": "Usuń element",
  "profiles.detailError": "Nie udało się wczytać profilu",
  "profiles.addError": "Nie udało się dodać elementu",
  "profiles.updateError": "Nie udało się zapisać elementu",
  "profiles.removeError": "Nie udało się usunąć elementu",
  "profiles.renameError": "Nie udało się zmienić nazwy",

  "progress.transcribing": "Transkrypcja...",
  "progress.analyzing": "Analiza LLM...",
  "progress.skipped": "Poprzedni fragment w toku, pomijam",
  "progress.complete": "Analiza zakonczona",

  "dashboard.title": "Panel na żywo",
  "dashboard.active": "Aktywne",
  "dashboard.total": "zadania",
  "dashboard.done": "gotowe",
  "dashboard.left": "pozostało",
  "dashboard.tasks": "{completed} / {total} zadań",
  "dashboard.completed": "{percent}% ukończone",
  "dashboard.recent": "Ostatnie aktualizacje",
  "dashboard.analyzing": "Analizowanie transkrypcji...",
  "dashboard.noUpdates": "Brak aktualizacji. Uruchom nagrywanie, aby rozpocząć.",
  "dashboard.taskFallback": "Zadanie {id}...",

  "config.title": "Konfiguracja LLM",
  "config.settings": "Ustawienia",
  "config.provider": "Provider",
  "config.model": "Model",
  "config.current": "Aktualny: {provider} / {model}",
  "config.save": "Zapisz konfiguracje",
  "config.saving": "Zapisywanie...",
  "config.saved": "Konfiguracja zapisana",
  "config.loading": "Ladowanie...",
  "config.refresh": "Odswiez konfiguracje",
  "config.loadError": "Nie udalo sie wczytac konfiguracji",
  "config.saveError": "Nie udalo sie zapisac konfiguracji",
} as const;

export type TranslationKey = keyof typeof pl;

const en: Record<TranslationKey, string> = {
  "app.connected": "Connected",
  "app.disconnected": "Disconnected",
  "app.language": "Language",
  "app.themeDark": "Switch to dark mode",
  "app.themeLight": "Switch to light mode",

  "taskList.title": "Tasks",
  "taskList.add": "Add task",
  "taskList.progress": "{percent}% completed",
  "taskList.titlePlaceholder": "Task title...",
  "taskList.descriptionPlaceholder": "Description (optional)...",
  "taskList.cancel": "Cancel",
  "taskList.addConfirm": "Add",
  "taskList.loading": "Loading tasks...",
  "taskList.empty": "No tasks. Add your first task above.",
  "taskList.loadError": "Failed to load tasks",
  "taskList.createError": "Failed to create task",
  "taskList.deleteError": "Failed to delete task",
  "taskList.updateError": "Failed to update task",

  "taskItem.status.pending": "Pending",
  "taskItem.status.in_progress": "In progress",
  "taskItem.status.completed": "Completed",
  "taskItem.status.failed": "Failed",
  "taskItem.delete": "Delete",
  "taskItem.summary": "Summary",
  "taskItem.llmResponse": "Full LLM response",
  "taskItem.toggleTask": "Toggle task: {title}",
  "taskItem.toggleDetails": "Toggle details",
  "taskItem.deleteTask": "Delete task: {title}",

  "audio.title": "Audio recording",
  "audio.record": "Record",
  "audio.resume": "Resume",
  "audio.pause": "Pause",
  "audio.stop": "Stop",
  "audio.recording": "Recording...",
  "audio.paused": "Paused",
  "audio.noConnection": "No WebSocket connection",
  "audio.noList": "Select a task list",
  "audio.ready": "Ready to record",
  "audio.error": "Recording error",

  "transcript.title": "Transcript",
  "transcript.empty": "The transcript will appear here after you start recording.",
  "transcript.scrollDown": "Scroll to bottom",

  "profiles.title": "Profiles",
  "profiles.save": "Save list",
  "profiles.namePlaceholder": "Profile name...",
  "profiles.empty": "No profiles. Save the current list.",
  "profiles.reset": "Reset",
  "profiles.delete": "Delete",
  "profiles.count": "{count} tasks",
  "profiles.confirmReset": "Reset tasks from this profile? The current list will be replaced.",
  "profiles.loadError": "Failed to load profiles",
  "profiles.createError": "Failed to save profile",
  "profiles.deleteError": "Failed to delete profile",
  "profiles.resetError": "Failed to reset profile",
  "profiles.edit": "Edit",
  "profiles.blank": "Blank",
  "profiles.back": "Back",
  "profiles.name": "Name",
  "profiles.itemsEmpty": "This profile is empty. Add the first item.",
  "profiles.itemTitlePlaceholder": "Item title...",
  "profiles.itemDescriptionPlaceholder": "Description (optional)...",
  "profiles.addItem": "Add item",
  "profiles.saveItem": "Save",
  "profiles.apply": "Apply",
  "profiles.removeItem": "Remove item",
  "profiles.detailError": "Failed to load profile",
  "profiles.addError": "Failed to add item",
  "profiles.updateError": "Failed to save item",
  "profiles.removeError": "Failed to remove item",
  "profiles.renameError": "Failed to rename profile",

  "progress.transcribing": "Transcribing...",
  "progress.analyzing": "Analyzing with LLM...",
  "progress.skipped": "Previous chunk still processing, skipping",
  "progress.complete": "Analysis complete",

  "dashboard.title": "Live Dashboard",
  "dashboard.active": "Active",
  "dashboard.total": "tasks",
  "dashboard.done": "done",
  "dashboard.left": "left",
  "dashboard.tasks": "{completed} / {total} tasks",
  "dashboard.completed": "{percent}% completed",
  "dashboard.recent": "Recent updates",
  "dashboard.analyzing": "Analyzing transcript...",
  "dashboard.noUpdates": "No updates. Start recording to begin.",
  "dashboard.taskFallback": "Task {id}...",

  "config.title": "LLM configuration",
  "config.settings": "Settings",
  "config.provider": "Provider",
  "config.model": "Model",
  "config.current": "Current: {provider} / {model}",
  "config.save": "Save configuration",
  "config.saving": "Saving...",
  "config.saved": "Configuration saved",
  "config.loading": "Loading...",
  "config.refresh": "Refresh config",
  "config.loadError": "Failed to load config",
  "config.saveError": "Failed to update config",
};

export const TRANSLATIONS: Record<Language, Record<TranslationKey, string>> = {
  pl,
  en,
};

export const STORAGE_KEY = "aiplanner.language";

const PROGRESS_KEYS: Record<string, TranslationKey> = {
  transcribing: "progress.transcribing",
  analyzing: "progress.analyzing",
  skipped: "progress.skipped",
  complete: "progress.complete",
};

/** Map a backend progress stage to a translatable UI message. */
export function progressKey(stage: string): TranslationKey | null {
  return PROGRESS_KEYS[stage] ?? null;
}

export function translate(
  language: Language,
  key: TranslationKey,
  vars?: Record<string, string | number>
): string {
  const template = TRANSLATIONS[language][key] ?? TRANSLATIONS.pl[key];
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match
  );
}

export function getStoredLanguage(): Language {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === "en" ? "en" : "pl";
  } catch {
    return "pl";
  }
}

export function storeLanguage(language: Language): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // Private mode / storage disabled: keep the in-memory choice.
  }
}
