/**
 * WebSocket URL builder.
 *
 * The app talks to the backend through the Vite dev/preview proxy, so the
 * WebSocket must use the same origin as the page (never a hardcoded :8000).
 */

export interface UrlLocation {
  protocol: string;
  host: string;
}

export function buildWebSocketUrl(location: UrlLocation): string {
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${location.host}/ws`;
}
