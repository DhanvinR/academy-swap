import { useState } from "react";
import { Copy, Eye, EyeOff, KeyRound, LogOut } from "lucide-react";
import type { Board } from "./model";
import { storedCode, restoreCode, clearCode } from "./service";
export function Access({
  after,
  back,
}: {
  after: (b: Board) => void;
  back: () => void;
}) {
  const [unmasked, reveal] = useState(false);
  const [status, tell] = useState("");
  const [input, write] = useState("");
  const [busy, wait] = useState(false);
  const [leaving, leave] = useState(false);
  const key = storedCode();
  if (!key)
    return (
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          try {
            after(await restoreCode(input));
          } catch (error) {
            tell((error as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <p>
          Use your personal code to reopen your placement, requests and private
          chat on this device.
        </p>
        <label>
          Access code
          <input
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            type="password"
            value={input}
            onChange={(e) => write(e.target.value)}
            required
            placeholder="Paste your access code"
          />
        </label>
        {status && <p role="alert">{status}</p>}
        <button className="primary" disabled={busy}>
          <KeyRound size={18} />
          Open my placement
        </button>
      </form>
    );
  if (leaving)
    return (
      <div className="flow">
        <p>
          Save your access code first. There’s no email reset. Your listing will
          stay active after you sign out.
        </p>
        <button
          className="primary"
          onClick={() => {
            clearCode();
            location.reload();
          }}
        >
          Sign out on this device
        </button>
        <button className="secondary" onClick={() => leave(false)}>
          Back to my code
        </button>
      </div>
    );
  return (
    <div className="flow">
      <p>
        Save this personal code somewhere safe. Use it to reopen your placement
        on another device or after clearing your browser.
      </p>
      <p className="fine">
        Anyone with your code can manage your listing and read your messages.
        Keep it private. There’s no email reset.
      </p>
      {unmasked && <code className="code">{key}</code>}
      <div className="row">
        <button className="secondary grow" onClick={() => reveal(!unmasked)}>
          {unmasked ? <EyeOff size={17} /> : <Eye size={17} />}
          {unmasked ? "Hide" : "Show"}
        </button>
        <button
          className="primary grow"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(key);
              tell("Code copied. Save it in your password manager.");
            } catch {
              reveal(true);
              tell("Select and copy the code above.");
            }
          }}
        >
          <Copy size={17} />
          Copy code
        </button>
      </div>
      {status && <p role="status">{status}</p>}
      <button className="secondary" onClick={back}>
        Done
      </button>
      <button className="text-button" onClick={() => leave(true)}>
        <LogOut size={15} />
        Sign out
      </button>
    </div>
  );
}
