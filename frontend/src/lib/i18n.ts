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
  "audio.errorInsecure": "Mikrofon wymaga HTTPS lub localhost. Otwórz aplikację przez https:// albo http://localhost.",
  "audio.errorUnsupported": "Ta przeglądarka nie udostępnia mikrofonu.",
  "audio.errorPermission": "Dostęp do mikrofonu został zablokowany. Zezwól w ustawieniach witryny.",
  "audio.errorNoDevice": "Nie znaleziono mikrofonu.",
  "audio.errorUnknown": "Nie udało się uruchomić mikrofonu.",

  "transcript.title": "Transkrypcja",
  "transcript.empty": "Transkrypcja pojawi sie tutaj po uruchomieniu nagrywania.",
  "transcript.scrollDown": "Przewin w dol",

  "profiles.title": "Profile",
  "profiles.default": "domyślny",
  "profiles.newPlaceholder": "Nowy profil...",
  "profiles.add": "Dodaj",
  "profiles.delete": "Usuń profil",
  "profiles.reset": "Reset",
  "profiles.confirmReset": "Zresetować postęp tasków w tym profilu?",
  "profiles.confirmDelete": "Usunąć profil wraz z jego taskami?",
  "profiles.defaultLocked": "Domyślnego profilu nie można usunąć",
  "profiles.loadError": "Nie udało się wczytać profili",
  "profiles.createError": "Nie udało się utworzyć profilu",
  "profiles.deleteError": "Nie udało się usunąć profilu",
  "profiles.resetError": "Nie udało się zresetować profilu",

  "progress.transcribing": "Transkrypcja...",
  "progress.analyzing": "Analiza LLM...",
  "progress.skipped": "Poprzedni fragment w toku, pomijam",
  "progress.complete": "Analiza zakonczona",

  "dashboard.title": "Panel na żywo",
  "dashboard.active": "Aktywne",
  "dashboard.total": "zadania",
  "dashboard.done": "gotowe",
  "dashboard.left": "pozostało",
  "dashboard.completed": "{percent}% ukończone",
  "dashboard.recent": "Ostatnie aktualizacje",
  "dashboard.analyzing": "Analizowanie transkrypcji...",
  "dashboard.noUpdates": "Brak aktualizacji. Uruchom nagrywanie, aby rozpocząć.",
  "dashboard.taskFallback": "Zadanie {id}...",

  "summary.title": "Podsumowanie",
  "summary.pdf": "PDF",
  "summary.pdfHint": "Wygeneruj podsumowanie i pobierz PDF",
  "summary.generate": "Wygeneruj podsumowanie",
  "summary.generating": "Generowanie...",
  "summary.empty": "Nagraj sesję albo dodaj zadania, aby wygenerować podsumowanie.",
  "summary.error": "Nie udało się wygenerować podsumowania",
  "summary.downloadPdf": "Pobierz PDF",
  "summary.downloadTxt": "Pobierz TXT",
  "summary.sizeCompact": "Kompakt",
  "summary.sizeNormal": "Standard",
  "summary.sizeTall": "Duży",
  "summary.expand": "Powiększ",
  "summary.collapse": "Zamknij",
  "summary.keyPoints": "Najważniejsze punkty",
  "summary.completed": "Ukończone zadania",
  "summary.open": "Pozostałe zadania",
  "summary.generatedAt": "Wygenerowano {date}",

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
  "audio.errorInsecure": "Microphone requires HTTPS or localhost. Open the app via https:// or http://localhost.",
  "audio.errorUnsupported": "This browser does not expose a microphone API.",
  "audio.errorPermission": "Microphone access was blocked. Allow it in the site settings.",
  "audio.errorNoDevice": "No microphone was found.",
  "audio.errorUnknown": "Failed to start the microphone.",

  "transcript.title": "Transcript",
  "transcript.empty": "The transcript will appear here after you start recording.",
  "transcript.scrollDown": "Scroll to bottom",

  "profiles.title": "Profiles",
  "profiles.default": "default",
  "profiles.newPlaceholder": "New profile...",
  "profiles.add": "Add",
  "profiles.delete": "Delete profile",
  "profiles.reset": "Reset",
  "profiles.confirmReset": "Reset task progress in this profile?",
  "profiles.confirmDelete": "Delete this profile and all of its tasks?",
  "profiles.defaultLocked": "The default profile cannot be deleted",
  "profiles.loadError": "Failed to load profiles",
  "profiles.createError": "Failed to create profile",
  "profiles.deleteError": "Failed to delete profile",
  "profiles.resetError": "Failed to reset profile",

  "progress.transcribing": "Transcribing...",
  "progress.analyzing": "Analyzing with LLM...",
  "progress.skipped": "Previous chunk still processing, skipping",
  "progress.complete": "Analysis complete",

  "dashboard.title": "Live Dashboard",
  "dashboard.active": "Active",
  "dashboard.total": "tasks",
  "dashboard.done": "done",
  "dashboard.left": "left",
  "dashboard.completed": "{percent}% completed",
  "dashboard.recent": "Recent updates",
  "dashboard.analyzing": "Analyzing transcript...",
  "dashboard.noUpdates": "No updates. Start recording to begin.",
  "dashboard.taskFallback": "Task {id}...",

  "summary.title": "Summary",
  "summary.pdf": "PDF",
  "summary.pdfHint": "Generate the summary and download a PDF",
  "summary.generate": "Generate summary",
  "summary.generating": "Generating...",
  "summary.empty": "Record a session or add tasks to generate a summary.",
  "summary.error": "Failed to generate the summary",
  "summary.downloadPdf": "Download PDF",
  "summary.downloadTxt": "Download TXT",
  "summary.sizeCompact": "Compact",
  "summary.sizeNormal": "Standard",
  "summary.sizeTall": "Large",
  "summary.expand": "Expand",
  "summary.collapse": "Close",
  "summary.keyPoints": "Key points",
  "summary.completed": "Completed tasks",
  "summary.open": "Open items",
  "summary.generatedAt": "Generated {date}",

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
