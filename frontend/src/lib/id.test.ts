import { afterEach, describe, expect, it, vi } from "vitest";

import { createId } from "./id";

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe("createId", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns a valid v4 UUID", () => {
    expect(createId()).toMatch(UUID_V4);
  });

  it("returns unique values", () => {
    const ids = new Set(Array.from({ length: 1000 }, () => createId()));
    expect(ids.size).toBe(1000);
  });

  it("falls back to a valid v4 UUID when crypto.randomUUID is unavailable", () => {
    vi.stubGlobal("crypto", {
      getRandomValues: (buffer: Uint8Array) => {
        for (let i = 0; i < buffer.length; i += 1) {
          buffer[i] = Math.floor(Math.random() * 256);
        }
        return buffer;
      },
    });

    expect(createId()).toMatch(UUID_V4);
  });
});
