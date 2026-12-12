import { afterEach, describe, expect, it, vi } from "vitest";
import { THEME_KEY, applyTheme, getStoredTheme } from "@/lib/theme";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("theme", () => {
  it("defaults to dark without storage", () => {
    expect(getStoredTheme()).toBe("dark");
  });

  it("reads the persisted light theme", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => (key === THEME_KEY ? "light" : null),
      },
    });
    expect(getStoredTheme()).toBe("light");
  });

  it("writes the theme to <html data-theme>", () => {
    const element = { dataset: {} as Record<string, string>, style: {} as Record<string, string> };
    vi.stubGlobal("document", { documentElement: element });

    applyTheme("light");

    expect(element.dataset.theme).toBe("light");
    expect(element.style.colorScheme).toBe("light");
  });
});
