import { createRoot } from "react-dom/client";
import App from "./swap";
import { empty } from "./model";
import "@fontsource-variable/dm-sans";
import "./globals.css";
import { api, configured, hasSession } from "./service";

async function start() {
  const root = createRoot(document.getElementById("root")!);
  const ready = await configured();
  if (!ready) {
    root.render(<App initial={empty} mode="preview" />);
    return;
  }
  try {
    const initial = hasSession() ? await api() : empty;
    root.render(<App initial={initial} mode="live" />);
  } catch {
    root.render(
      <App initial={empty} mode={hasSession() ? "offline" : "live"} />,
    );
  }
}
start();
