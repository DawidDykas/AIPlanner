import type { Language } from "@/types";

/** Correct Polish/English plural for task counts (1 zadanie, 2 zadania, 5 zadań). */
export function taskCountLabel(count: number, language: Language): string {
  if (language === "en") {
    return `${count} ${count === 1 ? "task" : "tasks"}`;
  }
  if (count === 1) {
    return `${count} zadanie`;
  }
  const mod10 = count % 10;
  const mod100 = count % 100;
  const few = mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14);
  return `${count} ${few ? "zadania" : "zadań"}`;
}
