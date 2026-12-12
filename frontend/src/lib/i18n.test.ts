import { describe, expect, it } from "vitest";
import { TRANSLATIONS, progressKey, translate } from "@/lib/i18n";

describe("i18n", () => {
  it("has the same keys in every language", () => {
    expect(Object.keys(TRANSLATIONS.en).sort()).toEqual(
      Object.keys(TRANSLATIONS.pl).sort()
    );
  });

  it("translates and interpolates variables", () => {
    expect(translate("en", "taskList.progress", { percent: 42 })).toBe(
      "42% completed"
    );
    expect(
      translate("pl", "config.current", { provider: "openai", model: "gpt-4o" })
    ).toBe("Aktualny: openai / gpt-4o");
  });

  it("maps progress stages to translatable messages", () => {
    expect(progressKey("analyzing")).toBe("progress.analyzing");
    expect(progressKey("complete")).toBe("progress.complete");
    expect(progressKey("unknown")).toBeNull();
    expect(translate("en", "progress.analyzing")).toBe("Analyzing with LLM...");
  });
});
