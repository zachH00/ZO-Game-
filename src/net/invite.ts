import { normalizeRoomCode } from "./protocol";

export function inviteUrl(code: string, origin = typeof location === "undefined" ? "http://127.0.0.1:5173" : location.origin): string {
  const clean = normalizeRoomCode(code);
  if (!clean) return origin;
  return `${origin.replace(/\/$/, "")}/?join=${clean}`;
}

export function joinCodeFromSearch(search: string): string | null {
  const params = new URLSearchParams(search.startsWith("?") ? search : `?${search}`);
  const raw = (params.get("join") ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(raw)) return null;
  return raw;
}
