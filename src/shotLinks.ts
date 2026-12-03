// Remembers the comclient.xyz/s/... link each screenshot got, so the button turns into "Copy link" instead of
// uploading the same picture again. Links live 30 days on the server; we forget them a little before that.
// The launcher also writes each link into the screenshots folder (.comclient-links.json, shared with the game), and
// the gallery list brings those back as shot.link; this local list only covers the time until the list reloads.
import type { Shot } from "./api";

const KEY = "cc-shot-links";
const TTL = 29 * 86400 * 1000;
type Entry = { url: string; at: number; mod: number };

function all(): Record<string, Entry> {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || "{}");
    return d && typeof d === "object" ? d : {};
  } catch {
    return {};
  }
}

/** The link this screenshot already has, if it is still valid and the file hasn't changed since. */
export function knownLink(s: Pick<Shot, "path" | "modified" | "link">): string | null {
  if (s.link) return s.link;
  const e = all()[s.path];
  if (!e || Date.now() - e.at > TTL) return null;
  return e.mod === 0 || e.mod === s.modified ? e.url : null;
}

/** mod 0: a fresh copy from the editor, whose time we don't know yet */
export function rememberLink(path: string, mod: number, url: string) {
  const d = all();
  const now = Date.now();
  for (const k of Object.keys(d)) if (now - d[k].at > TTL) delete d[k];
  d[path] = { url, at: now, mod };
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {}
}

/** Puts text on the clipboard; true when it worked (falls back to the old copy command if the new API is blocked). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {}
  try {
    const t = document.createElement("textarea");
    t.value = text;
    t.style.position = "fixed";
    t.style.opacity = "0";
    document.body.append(t);
    t.select();
    const ok = document.execCommand("copy");
    t.remove();
    return ok;
  } catch {
    return false;
  }
}
