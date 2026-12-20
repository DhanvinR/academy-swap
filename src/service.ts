import { empty, type Board } from "./model";
type Config = { url: string; publishableKey: string };
let connection: Config | undefined;
let code = "";
const device =
  "academy-swap:device:" + location.pathname.replace(/index\.html$/, "");
export function storedCode() {
  return code;
}
export function clearCode() {
  code = "";
  try {
    localStorage.removeItem(device);
  } catch {}
}
function keep(value: string) {
  code = value;
  try {
    localStorage.setItem(device, code);
  } catch {}
}
export async function configured() {
  try {
    code = localStorage.getItem(device) || "";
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
function newCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (c) =>
    c.toString(16).padStart(2, "0"),
  ).join("");
}
async function rpc<T>(access: string, command: unknown): Promise<T> {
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
    local ? "./api/swap" : connection.url + "/rest/v1/rpc/academy_swap",
    {
      method: "POST",
      headers,
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      body: JSON.stringify({ access_code: access, command }),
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
export async function restoreCode(value: string) {
  const key = value.trim().toLowerCase().replace(/\s/g, "");
  if (!/^[a-f0-9]{64}$/.test(key))
    throw Error("Enter the complete 64-character access code.");
  const board = await rpc<Board>(key, { action: "board" });
  if (!board.me) throw Error("No placement found for that code.");
  keep(key);
  return board;
}
export async function api<T = Board>(
  input?: unknown,
  thread?: string,
): Promise<T> {
  const command = (input ??
    (thread ? { action: "chat", id: thread } : { action: "board" })) as {
    action: string;
  };
  if (!code && command.action === "board") return empty as T;
  if (!code && command.action !== "profile")
    throw Error("Add your placement or restore your access code.");
  const key = code || newCode();
  const out = await rpc<T>(key, command);
  if (command.action === "profile") keep(key);
  if (command.action === "remove") clearCode();
  return out;
}
