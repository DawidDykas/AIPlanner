/**
 * Session identifier helpers.
 *
 * The backend validates `task_list_id` as a UUID, so the frontend must send a
 * real UUID. `crypto.randomUUID` is used when available; otherwise we fall back
 * to an RFC 4122 v4 implementation so the app keeps working on non-secure
 * origins (e.g. plain HTTP over a LAN IP).
 */

const HEX = "0123456789abcdef";

function randomByte(): number {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.getRandomValues === "function") {
    const buffer = new Uint8Array(1);
    cryptoApi.getRandomValues(buffer);
    return buffer[0] ?? 0;
  }
  return Math.floor(Math.random() * 256);
}

export function createId(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === "function") {
    return cryptoApi.randomUUID();
  }

  const bytes = new Uint8Array(16);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = randomByte();
  }

  // Set version (4) and variant (10xx) bits per RFC 4122.
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;

  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    const byte = bytes[i] ?? 0;
    out += HEX.charAt(byte >> 4) + HEX.charAt(byte & 0x0f);
    if (i === 3 || i === 5 || i === 7 || i === 9) {
      out += "-";
    }
  }
  return out;
}
