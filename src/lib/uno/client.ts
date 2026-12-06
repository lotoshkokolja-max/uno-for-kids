import { previewPathPrefix } from "@/lib/preview-path-prefix";
import type { ErrorCode, PersonalView } from "./engine";

const ID_KEY = "uno-player-id";
const NAME_KEY = "uno-name";
export const SOUND_KEY = "uno-sound";

export function getPlayerId(): string {
  let id = localStorage.getItem(ID_KEY);
  if (!id || !/^[a-zA-Z0-9_-]{8,80}$/.test(id)) {
    id = crypto.randomUUID();
    localStorage.setItem(ID_KEY, id);
  }
  return id;
}

export function getSavedName(): string {
  return localStorage.getItem(NAME_KEY) ?? "";
}

export function saveName(name: string) {
  localStorage.setItem(NAME_KEY, name);
}

export function soundEnabled(): boolean {
  return localStorage.getItem(SOUND_KEY) !== "0";
}

export function setSoundEnabled(on: boolean) {
  localStorage.setItem(SOUND_KEY, on ? "1" : "0");
}

function apiPath(path: string): string {
  const prefix = previewPathPrefix(window.location.hostname, window.location.pathname) ?? "";
  return `${prefix}${path}`;
}

export interface UnoResponse {
  ok: boolean;
  error?: ErrorCode;
  view?: PersonalView;
  code?: string;
  empty?: boolean;
}

export async function unoApi(body: Record<string, unknown>): Promise<UnoResponse> {
  const res = await fetch(apiPath("/api/uno"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as UnoResponse;
  return data;
}
