import { useState } from "react";
import { Eye, EyeOff, LogOut } from "lucide-react";
import type { Board } from "./model";
import { authenticate, previousListing, signOut } from "./service";

export function Access({
  after,
  register,
  toggle,
  wait,
  busy,
}: {
  after: (board: Board) => void;
  register: boolean;
  toggle: () => void;
  wait: (active: boolean) => void;
  busy: boolean;
}) {
  const [visible, reveal] = useState(false);
  const [error, warn] = useState("");
  const action = register ? "Create account" : "Sign in";
  return (
    <form
      className="form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        const data = new FormData(e.currentTarget);
        wait(true);
        warn("");
        try {
          const board = await authenticate(
            register,
            String(data.get("username")),
            String(data.get("password")),
          );
          wait(false);
          after(board);
        } catch (e) {
          warn((e as Error).message);
        } finally {
          wait(false);
        }
      }}
    >
      {register && previousListing() && (
        <p className="fine">
          This account will keep the placement saved on this browser.
        </p>
      )}
      <label>
        Username
        <input
          name="username"
          required
          autoComplete="username"
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="none"
          maxLength={32}
          minLength={3}
          placeholder={register ? "Choose a username" : "Your username"}
        />
      </label>
      <div>
        <label htmlFor="password">Password</label>
        <div className="password">
          <input
            id="password"
            name="password"
            required
            type={visible ? "text" : "password"}
            minLength={register ? 12 : 1}
            maxLength={256}
            autoComplete={register ? "new-password" : "current-password"}
            placeholder={register ? "At least 12 characters" : "Your password"}
          />
          <button
            type="button"
            aria-label={visible ? "Hide password" : "Show password"}
            onClick={() => reveal(!visible)}
          >
            {visible ? <EyeOff size={19} /> : <Eye size={19} />}
          </button>
        </div>
      </div>
      {register && (
        <p className="fine">
          Save your password somewhere safe. There’s no password reset.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <button type="submit" className="primary" disabled={busy}>
        {busy ? (register ? "Creating account…" : "Signing in…") : action}
      </button>
      <button
        type="button"
        disabled={busy}
        className="text-button"
        onClick={toggle}
      >
        {register ? "Already registered? Sign in" : "New here? Create account"}
      </button>
    </form>
  );
}

export function Account({
  username,
  listed,
}: {
  username: string;
  listed: boolean;
}) {
  const [confirm, show] = useState(false);
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  async function leave(remove: boolean) {
    wait(true);
    try {
      await signOut(remove);
    } catch (e) {
      warn((e as Error).message);
      wait(false);
    }
  }
  return (
    <div className="flow">
      <p>
        Signed in as <b>{username}</b>
      </p>
      {error && <p role="alert">{error}</p>}
      {confirm ? (
        <>
          <p>
            Delete this account and sign out everywhere? This can’t be undone.
          </p>
          <button
            className="primary red"
            disabled={busy}
            onClick={() => leave(true)}
          >
            Delete my account
          </button>
          <button
            className="secondary"
            disabled={busy}
            onClick={() => show(false)}
          >
            Cancel
          </button>
        </>
      ) : (
        <>
          {listed && (
            <p className="fine">
              Your placement stays listed when you sign out. To delete your
              account, remove your placement first.
            </p>
          )}
          <button
            className="primary"
            disabled={busy}
            onClick={() => leave(false)}
          >
            <LogOut size={18} />
            Sign out
          </button>
          {!listed && (
            <button
              className="text-button danger"
              disabled={busy}
              onClick={() => show(true)}
            >
              Delete account
            </button>
          )}
        </>
      )}
    </div>
  );
}
