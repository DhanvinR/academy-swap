import { empty, type Board } from "./model";
type Config = { url: string; publishableKey: string };
let connection: Config | undefined;
const path = location.pathname.replace(/index\.html$/, "");
const sessionKey = "academy-swap:session:" + path;
const oldKey = "academy-swap:device:" + path;
let token = "";
export const hasSession = () => !!token;
function keep(value: string) {
  token = value;
  try {
    if (value) sessionStorage.setItem(sessionKey, value);
    else sessionStorage.removeItem(sessionKey);
  } catch {}
}
export async function configured() {
  try {
    token = sessionStorage.getItem(sessionKey) || "";
  } catch {}
  try {
    const raw = await fetch("./connection.json", { cache: "no-store" });
    if (!raw.ok) return false;
    const c = (await raw.json()) as Config;
    if (
      (c.url === "local" &&
        ["localhost", "127.0.0.1"].includes(location.hostname)) ||
      (/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(c.url) &&
        /^sb_publishable_[a-zA-Z0-9_-]+$/.test(c.publishableKey))
    ) {
      connection = c;
      return true;
    }
  } catch {}
  return false;
}
async function rpc<T>(route: "auth" | "board", body: unknown): Promise<T> {
  if (!connection)
    throw Error(
      "The shared database is not connected yet. Only examples are available.",
    );
  const local = connection.url === "local";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (!local) headers.apikey = connection.publishableKey;
  const r = await fetch(
    local ? "./api/" + route : connection.url + "/rest/v1/rpc/academy_" + route,
    {
      method: "POST",
      headers,
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!r.ok) {
    const info = await r.json().catch(() => ({}));
    if (info.code === "P0001") throw Error(info.message);
    throw Error("There was a problem reaching the swap board. Try again.");
  }
  return await r.json();
}

export function previousListing() {
  try {
    return !!localStorage.getItem(oldKey);
  } catch {
    return false;
  }
}
export async function authenticate(
  register: boolean,
  username: string,
  password: string,
) {
  const handle = username.trim().toLowerCase();
  if (!/^[a-z0-9_][a-z0-9_.-]{2,31}$/.test(handle))
    throw Error(
      "Use 3–32 letters or numbers. You can also use underscores, dots or hyphens. Start with a letter, number or underscore.",
    );
  if (register && (password.length < 12 || !password.trim()))
    throw Error("Pick a password with at least 12 characters.");
  // A password-derived credential goes only to the account endpoint over HTTPS.
  // It is a login secret, so never log or persist it.
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: encoder.encode("AcademySwap:v2:" + handle),
      iterations: 600000,
    },
    key,
    256,
  );
  const credential = Array.from(new Uint8Array(bits), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  let legacy = null;
  if (register && previousListing()) legacy = localStorage.getItem(oldKey);
  const result = await rpc<{ session?: string; error?: string }>("auth", {
    mode: register ? "register" : "login",
    handle,
    credential,
    legacy,
  });
  if (!result.session)
    throw Error(result.error || "Could not sign in. Try again.");
  keep(result.session);
  if (legacy)
    try {
      localStorage.removeItem(oldKey);
    } catch {}
  return await api();
}
export async function signOut(remove = false) {
  if (remove) await api({ action: "delete_account" });
  else
    try {
      await api({ action: "logout" });
    } catch {
      /* Still clear access on this device when offline. */
    }
  keep("");
  location.reload();
}
export async function api<T = Board>(
  input?: unknown,
  thread?: string,
): Promise<T> {
  const command =
    input ?? (thread ? { action: "chat", id: thread } : { action: "board" });
  if (!token) {
    if (!input && !thread) return empty as T;
    throw Error("Please sign in again.");
  }
  const sent = token;
  try {
    return await rpc<T>("board", { session_token: sent, command });
  } catch (error) {
    if (
      sent === token &&
      (error as Error).message === "Please sign in again."
    ) {
      keep("");
      window.dispatchEvent(new Event("session-expired"));
    }
    throw error;
  }
}
