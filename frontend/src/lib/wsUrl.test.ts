import { describe, expect, it } from "vitest";

import { buildWebSocketUrl } from "./wsUrl";

describe("buildWebSocketUrl", () => {
  it("uses ws for http pages and the page origin", () => {
    expect(buildWebSocketUrl({ protocol: "http:", host: "localhost:5173" })).toBe(
      "ws://localhost:5173/ws"
    );
  });

  it("uses wss for https pages", () => {
    expect(buildWebSocketUrl({ protocol: "https:", host: "app.example.com" })).toBe(
      "wss://app.example.com/ws"
    );
  });
});
