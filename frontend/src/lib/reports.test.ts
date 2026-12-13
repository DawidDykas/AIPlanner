import { describe, expect, it } from "vitest";

import { base64ToBytes } from "./reports";

describe("base64ToBytes", () => {
  it("decodes ASCII content", () => {
    // "%PDF-" encoded as base64.
    expect(base64ToBytes("JVBERi0=")).toEqual(
      new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])
    );
  });

  it("decodes high bytes without corruption", () => {
    // 0xFF 0x00 0x80 -> "/wCA"
    expect(base64ToBytes("/wCA")).toEqual(new Uint8Array([255, 0, 128]));
  });

  it("returns an empty array for empty input", () => {
    expect(base64ToBytes("")).toEqual(new Uint8Array([]));
  });
});
