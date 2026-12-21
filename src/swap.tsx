import { api, hasSession } from "./service";
import { Access, Account } from "./account";
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  ArrowLeftRight,
  Bookmark,
  Check,
  ChevronDown,
  CircleHelp,
  Compass,
  Inbox,
  Layers,
  MessageCircle,
  Plus,
  RotateCcw,
  Send,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  type Listing,
  type Board,
  type Offer,
  type Message,
  examples,
  sample,
  fits,
} from "./model";
import {
  Card,
  Contact,
  Preference,
  Initials,
  Modal,
  Profile,
  FilterForm,
  clearFilters,
  Route,
} from "./pieces";

type Page = "Discover" | "Saved" | "Requests";
type Dialog =
  | "access"
  | "register"
  | "account"
  | "profile"
  | "remove"
  | "filters"
  | "example"
  | "try"
  | "accept"
  | "end"
  | "offer"
  | "detail"
  | "help"
  | "chat"
  | "sent"
  | "decline"
  | "sampleResult";
const navigation = [
  { label: "Discover", Icon: Compass },
  { label: "Saved", Icon: Bookmark },
  { label: "Requests", Icon: Inbox },
] as const;
const demoKey = "academy-swap:examples";
function getSaved(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(demoKey) || "[]");
    return Array.isArray(ids) ? ids.filter((i) => typeof i === "string") : [];
  } catch {
    return [];
  }
}
function Empty({
  icon,
  title,
  children,
  action,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  action: ReactNode;
}) {
  return (
    <section className="empty">
      <span>{icon}</span>
      <h2>{title}</h2>
      <p>{children}</p>
      {action}
    </section>
  );
}
function Summary({ p }: { p: Listing }) {
  return (
    <div className="summary">
      <Initials name={p.name} />
      <div>
        <h3>{p.name}</h3>
        <Route p={p} compact />
      </div>
    </div>
  );
}
function Chat({
  offer,
  update,
  end,
}: {
  offer: Offer;
  update: () => void;
  end: () => void;
}) {
  const [messages, set] = useState<Message[]>([]);
  const [text, write] = useState("");
  const [sending, pending] = useState(false);
  const [error, warn] = useState("");
  const history = useRef<HTMLDivElement>(null);
  const generation = useRef(0);
  useEffect(() => {
    let live = true;
    async function load() {
      if (document.hidden) return;
      const seq = ++generation.current;
      try {
        const rows = await api<Message[]>(undefined, offer.id);
        if (live && seq === generation.current) {
          set(rows);
          warn("");
        }
      } catch (e) {
        if (live) {
          warn((e as Error).message);
          update();
        }
      }
    }
    load();
    const timer = setInterval(load, 4000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [offer.id]);
  useEffect(() => {
    const el = history.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);
  return (
    <div className="chat">
      <Summary p={offer.other} />
      <Contact p={offer.other} />
      <p className="fine">
        You both agreed to swap. Check the approval process with your academies
        before changing placements.
      </p>
      <div ref={history} className="history" role="log" aria-live="polite">
        {!messages.length && (
          <p>Start a private conversation about your swap.</p>
        )}
        {messages.map((m) => (
          <div key={m.id} className={m.mine ? "mine" : ""}>
            {m.body}
            <time>
              {new Date(m.created).toLocaleString("en-IE", {
                dateStyle: "short",
                timeStyle: "short",
              })}
            </time>
          </div>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <form
        className="row"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!text.trim() || sending) return;
          pending(true);
          try {
            const next = await api<Message[]>(
              { action: "message", id: offer.id, body: text },
              offer.id,
            );
            generation.current++;
            set(next);
            write("");
            warn("");
          } catch (e) {
            warn((e as Error).message);
          } finally {
            pending(false);
          }
        }}
      >
        <input
          className="grow"
          maxLength={1000}
          aria-label="Message"
          placeholder="Write a message"
          value={text}
          onChange={(e) => write(e.target.value)}
        />
        <button
          className="primary"
          aria-label="Send message"
          disabled={sending || !text.trim()}
        >
          <Send size={19} />
        </button>
      </form>
      <button className="text-button danger" onClick={end}>
        End swap
      </button>
    </div>
  );
}
export default function App({
  initial,
  mode,
}: {
  initial: Board;
  mode: "live" | "preview" | "offline";
}) {
  const [board, setBoard] = useState(initial);
  const [page, setPage] = useState<Page>("Discover");
  const [dialog, open] = useState<Dialog | null>(null);
  const [selected, select] = useState<Listing>();
  const [chosen, pick] = useState<Offer>();
  const [filters, filter] = useState(clearFilters);
  const [art, showArt] = useState(true);
  const [skips, skip] = useState<string[]>([]);
  const [savedDemo, bookmark] = useState<string[]>([]);
  const [toast, tell] = useState("");
  const [error, warn] = useState("");
  const [busy, saving] = useState(false);
  const [offline, network] = useState(mode === "offline");
  const [practice, result] = useState(false);
  const [move, shift] = useState(0);
  const [exit, fly] = useState(0);
  const [tab, switchTab] = useState<"Received" | "Sent" | "Accepted">(
    "Received",
  );
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const tick = useRef<ReturnType<typeof setTimeout> | null>(null);
  const generation = useRef(0);
  const locked = useRef(false);
  const { me, listings, offers } = board;
  const accepted = offers.find((r) => r.status === "accepted");
  const pending = offers.filter((r) => r.status === "pending");
  const count = pending.filter((r) => r.incoming).length;
  const live = listings.length > 0;
  const isSaved = (p: Listing) =>
    (sample(p) ? savedDemo : board.saved).includes(p.id);
  const matches = (p: Listing) =>
    (!filters.from || p.academy === filters.from) &&
    (!filters.to || p.destinations.includes(filters.to)) &&
    (!filters.both || fits(me, p));
  const all = (live ? listings : examples)
    .filter(
      (p) =>
        !live ||
        (p.academy !== me?.academy &&
          !offers.some(
            (o) =>
              o.other.id === p.id &&
              (o.status === "pending" ||
                (o.status === "declined" && !o.incoming)),
          )),
    )
    .sort((a, b) => Number(fits(me, b)) - Number(fits(me, a)));
  const deck = all.filter(matches);
  const current = deck.find((p) => !skips.includes(p.id));
  const saved = [...listings, ...examples].filter(isSaved);
  const nFilters = Object.values(filters).filter(Boolean).length;
  function notify(message: string) {
    if (tick.current) clearTimeout(tick.current);
    tell(message);
    tick.current = setTimeout(() => tell(""), 3100);
  }
  function show(which: Dialog | null) {
    warn("");
    open(
      which === "profile" && !board.username && mode !== "preview"
        ? "register"
        : which,
    );
  }
  function close() {
    if (!locked.current) {
      show(null);
      select(undefined);
      pick(undefined);
    }
  }
  function go(next: Page) {
    close();
    setPage(next);
    refresh();
    if (next === "Requests")
      switchTab(
        count
          ? "Received"
          : accepted
            ? "Accepted"
            : pending.length
              ? "Sent"
              : offers.some((o) => !o.incoming)
                ? "Sent"
                : "Received",
      );
    window.scrollTo({ top: 0 });
  }
  async function refresh() {
    if (!hasSession() || document.hidden || locked.current) return;
    const seq = ++generation.current;
    try {
      const b = await api();
      if (seq === generation.current) {
        setBoard(b);
        network(false);
      }
    } catch {
      if (seq === generation.current) network(true);
    }
  }
  useEffect(() => {
    bookmark(getSaved());
    try {
      showArt(localStorage.getItem("academy-swap:art") !== "off");
    } catch {}
    const expire = () => location.reload();
    window.addEventListener("session-expired", expire);
    const id = setInterval(refresh, 14000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(id);
      window.removeEventListener("session-expired", expire);
      window.removeEventListener("focus", refresh);
      if (tick.current) clearTimeout(tick.current);
    };
  }, []);
  async function update(data: unknown, next: (b: Board) => void) {
    if (locked.current) return;
    locked.current = true;
    generation.current++;
    saving(true);
    warn("");
    try {
      const b = await api(data);
      setBoard(b);
      network(false);
      locked.current = false;
      next(b);
    } catch (e) {
      const reason = (e as Error).message;
      if (dialog) warn(reason);
      else notify(reason);
      locked.current = false;
      refresh();
    } finally {
      locked.current = false;
      saving(false);
    }
  }
  function save(p: Listing) {
    const on = isSaved(p),
      feedback = on ? "Removed from saved" : "Placement saved";
    if (sample(p)) {
      const next = on
        ? savedDemo.filter((id) => id !== p.id)
        : [...savedDemo, p.id];
      bookmark(next);
      try {
        localStorage.setItem(demoKey, JSON.stringify(next));
      } catch {}
      notify(feedback);
    } else
      update({ action: on ? "unsave" : "save", id: p.id }, () =>
        notify(feedback),
      );
  }
  function apply(f: typeof filters) {
    filter(f);
    skip([]);
    close();
  }
  function animate(d: number, done: () => void) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return done();
    fly(d);
    setTimeout(() => {
      done();
      fly(0);
    }, 210);
  }
  function send(p: Listing) {
    update({ action: "request", id: p.id, version: p.updated }, () => {
      close();
      notify("Request sent. Track it in Requests.");
    });
  }
  function request(p: Listing) {
    if (exit || busy) return;
    select(p);
    if (sample(p)) {
      show("example");
      return;
    }
    if (!me) {
      show("profile");
      return;
    }
    const previous = offers.find(
      (o) => o.other.id === p.id && o.status === "pending",
    );
    if (accepted || previous) {
      go("Requests");
      return;
    }
    if (me.academy === p.academy) {
      show("detail");
      return;
    }
    if (!fits(me, p)) {
      show("offer");
      return;
    }
    if (dialog) send(p);
    else animate(1, () => send(p));
  }
  function pass() {
    if (!current || busy || exit) return;
    animate(-1, () => skip((s) => [...s, current.id]));
  }
  function undo() {
    if (!exit && !busy) skip((s) => s.slice(0, -1));
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        page !== "Discover" ||
        dialog ||
        exit ||
        accepted ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.repeat
      )
        return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        pass();
      }
      if (e.key === "ArrowRight" && current) {
        e.preventDefault();
        request(current);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function start(e: PointerEvent<HTMLElement>) {
    if (
      !e.isPrimary ||
      e.button !== 0 ||
      exit ||
      busy ||
      (e.target as Element).closest("button")
    )
      return;
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function moving(e: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    if (move || Math.abs(dx) > Math.abs(e.clientY - d.y)) shift(dx);
  }
  function stop(e: PointerEvent<HTMLElement>) {
    if (drag.current?.id !== e.pointerId) return;
    const dx = e.clientX - drag.current.x;
    drag.current = null;
    shift(0);
    if (
      e.type === "pointerup" &&
      Math.abs(move) > 20 &&
      Math.abs(dx) > Math.min(86, innerWidth * 0.18) &&
      current
    )
      dx > 0 ? request(current) : pass();
  }
  const browse = (
    <button className="primary" onClick={() => go("Discover")}>
      Discover swaps
    </button>
  );
  const add = (
    <button className="primary" onClick={() => show("profile")}>
      {board.username || mode === "preview" ? (
        <>
          <Plus size={19} />
          Add placement
        </>
      ) : (
        <>Create account</>
      )}
    </button>
  );
  const profileButton = me ? (
    <button className="my-profile" onClick={() => show("profile")}>
      <Initials name={me.name} />
      <span>My placement</span>
      <ChevronDown size={16} />
    </button>
  ) : (
    add
  );
  const chat = (o: Offer) => {
    pick(o);
    show("chat");
  };
  const list = offers.filter((o) =>
    tab === "Accepted"
      ? o.status === "accepted"
      : o.status !== "accepted" && o.incoming === (tab === "Received"),
  );
  const complete = accepted && (
    <Empty
      icon={<Check />}
      title="You have a swap"
      action={
        <button className="primary" onClick={() => chat(accepted)}>
          <MessageCircle size={19} />
          Open chat
        </button>
      }
    >
      You and {accepted.other.name} agreed to swap. Your placements are hidden
      from Discover.
    </Empty>
  );
  const view = (p: Listing) => {
    select(p);
    show("detail");
  };
  const tryDone = (ok: boolean) => {
    result(ok);
    show("sampleResult");
  };
  const clickOffer = (o: Offer, modal: Dialog) => {
    pick(o);
    show(modal);
  };
  return (
    <>
      <header className="top">
        <div className="top-inner">
          <button className="brand" onClick={() => go("Discover")}>
            <img width={40} height={40} src="./favicon.svg" alt="" />
            <span>
              Academy<b>Swap</b>
            </span>
          </button>
          <nav>
            {navigation.map(({ label, Icon }) => (
              <button
                key={label}
                aria-current={page === label ? "page" : undefined}
                onClick={() => go(label)}
              >
                <Icon size={20} />
                {label}
                {label === "Requests" && count > 0 && (
                  <span className="badge">{count}</span>
                )}
              </button>
            ))}
          </nav>
          <div className="tools">
            {!board.username && mode !== "preview" && (
              <button className="login" onClick={() => show("access")}>
                Sign in
              </button>
            )}
            <button
              className="help"
              aria-label="How it works"
              title="How it works"
              onClick={() => show("help")}
            >
              <CircleHelp size={22} />
            </button>
            {profileButton}
          </div>
        </div>
      </header>
      <main>
        {mode === "preview" && (
          <p className="warning">
            Preview only. The shared database is not connected.
          </p>
        )}
        {offline && (
          <div className="warning">
            Could not open your placement.{" "}
            <button onClick={refresh}>Retry</button> or{" "}
            <button onClick={() => show("access")}>sign in again</button>.
          </div>
        )}
        {page === "Discover" && (
          <>
            <div className="page-title">
              <h1>Discover swaps</h1>
              <button
                className={"secondary filters" + (nFilters ? " active" : "")}
                onClick={() => show("filters")}
              >
                <SlidersHorizontal size={17} />
                Filters
                {nFilters > 0 && <span className="badge">{nFilters}</span>}
              </button>
            </div>
            {complete ||
              (current ? (
                <div>
                  <div className="stack">
                    <article
                      className={
                        "card draggable" +
                        (move ? " dragging" : "") +
                        (exit ? " exiting" : "")
                      }
                      key={current.id}
                      style={{
                        transform: exit
                          ? "translateX(" +
                            exit * 125 +
                            "%) rotate(" +
                            exit * 9 +
                            "deg)"
                          : "translateX(" +
                            move +
                            "px) rotate(" +
                            move * 0.035 +
                            "deg)",
                      }}
                      onPointerDown={start}
                      onPointerMove={moving}
                      onPointerUp={stop}
                      onPointerCancel={stop}
                      onLostPointerCapture={stop}
                    >
                      <Card
                        art={art}
                        p={current}
                        me={me}
                        saved={isSaved(current)}
                        toggle={() => save(current)}
                      />
                      {Math.abs(move) > 25 && (
                        <span className={"stamp " + (move > 0 ? "yes" : "no")}>
                          {move > 0 ? "Request" : "Skip"}
                        </span>
                      )}
                    </article>
                  </div>
                  <div className="actions">
                    <button
                      className="round undo"
                      disabled={!skips.length || busy || !!exit}
                      aria-label="Undo last skip"
                      title="Undo last skip"
                      onClick={undo}
                    >
                      <RotateCcw size={21} />
                    </button>
                    <button
                      className="secondary skip"
                      disabled={busy || !!exit}
                      onClick={pass}
                    >
                      <X size={23} />
                      Skip
                    </button>
                    <button
                      className="primary request"
                      disabled={busy || !!exit}
                      onClick={() => request(current)}
                    >
                      <ArrowLeftRight size={21} />
                      Request swap
                    </button>
                  </div>
                  <div className="hint">
                    <span>
                      <ArrowLeft />
                      Swipe left to skip
                    </span>
                    <i />
                    <span>
                      Swipe right to request
                      <ArrowRight />
                    </span>
                  </div>
                  {board.username && !me && (
                    <p className="live-note">
                      Add a placement to see live swaps.{" "}
                      <button className="enter" onClick={() => show("account")}>
                        My account
                      </button>
                    </p>
                  )}
                  {!board.username && mode !== "preview" && (
                    <p className="live-note">
                      Create an account to list your placement or{" "}
                      <button className="enter" onClick={() => show("access")}>
                        sign in
                      </button>
                      .
                    </p>
                  )}
                  {!live && me && (
                    <p className="live-note">
                      Your listing is live. These examples will disappear when
                      another person joins.
                    </p>
                  )}
                </div>
              ) : nFilters ? (
                <Empty
                  icon={<SlidersHorizontal />}
                  title="No more swaps with these filters"
                  action={
                    <button
                      className="primary"
                      onClick={() => apply(clearFilters)}
                    >
                      Clear filters
                    </button>
                  }
                >
                  Try another academy or review all swaps.
                </Empty>
              ) : skips.length ? (
                <Empty
                  icon={<Layers />}
                  title="You’ve seen every listing"
                  action={
                    <button className="primary" onClick={() => skip([])}>
                      <RotateCcw size={18} />
                      Review skipped swaps
                    </button>
                  }
                >
                  You can revisit anyone you skipped or come back for new
                  placements.
                </Empty>
              ) : (
                <Empty
                  icon={<Compass />}
                  title="You’re up to date"
                  action={
                    <button className="primary" onClick={() => go("Requests")}>
                      View requests
                    </button>
                  }
                >
                  New placements from other academies will appear here.
                </Empty>
              ))}
          </>
        )}
        {page === "Saved" && (
          <>
            <div className="page-title">
              <h1>Saved placements</h1>
            </div>
            {!saved.length ? (
              <Empty
                icon={<Bookmark />}
                title="No saved placements"
                action={browse}
              >
                Use the bookmark on a listing to come back to it later.
              </Empty>
            ) : (
              <div className="list">
                {saved.map((p) => (
                  <article key={p.id} className="item saved-item">
                    <button onClick={() => view(p)}>
                      <Summary p={p} />
                      {sample(p) && <small>Example listing</small>}
                    </button>
                    <button
                      className="round on"
                      aria-label={"Unsave " + p.name}
                      onClick={() => save(p)}
                    >
                      <Bookmark fill="currentColor" size={21} />
                    </button>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
        {page === "Requests" && (
          <>
            <div className="page-title">
              <h1>Swap requests</h1>
            </div>
            <div className="tabs">
              {(["Received", "Sent", "Accepted"] as const).map((t) => (
                <button
                  key={t}
                  aria-pressed={t === tab}
                  onClick={() => switchTab(t)}
                >
                  {t}
                  {t === "Received" && count > 0 && (
                    <span className="badge">{count}</span>
                  )}
                </button>
              ))}
            </div>
            {!list.length ? (
              <Empty
                icon={<Inbox />}
                title={
                  tab === "Accepted"
                    ? "No accepted swaps"
                    : tab === "Received"
                      ? "No incoming requests"
                      : "No sent requests"
                }
                action={!me && tab === "Received" ? add : browse}
              >
                {tab === "Accepted"
                  ? "When a request is accepted, your private chat will appear here."
                  : tab === "Received"
                    ? me
                      ? "You’ll see requests for your placement here."
                      : "Add your placement so other people can request a swap."
                    : "Request a swap on a listing to track it here."}
              </Empty>
            ) : (
              <div className="list">
                {list.map((o) => (
                  <article className="item" key={o.id}>
                    <div className="row spread">
                      <Summary p={o.other} />
                      <span className={"status " + o.status}>{o.status}</span>
                    </div>
                    {o.status === "accepted" ? (
                      <Contact p={o.other} />
                    ) : (
                      <Preference p={o.other} />
                    )}
                    {o.status === "pending" &&
                      (o.incoming ? (
                        <div className="row">
                          <button
                            className="secondary grow"
                            onClick={() => clickOffer(o, "decline")}
                          >
                            Decline
                          </button>
                          <button
                            className="primary grow"
                            onClick={() => clickOffer(o, "accept")}
                          >
                            <Check size={18} />
                            Accept
                          </button>
                        </div>
                      ) : (
                        <button
                          className="secondary"
                          disabled={busy}
                          onClick={() =>
                            update({ action: "withdraw", id: o.id }, () =>
                              notify("Request withdrawn"),
                            )
                          }
                        >
                          Withdraw request
                        </button>
                      ))}
                    {o.status === "accepted" && (
                      <button className="primary" onClick={() => chat(o)}>
                        <MessageCircle size={18} />
                        Open chat
                      </button>
                    )}
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </main>
      {dialog && (
        <Modal
          key={dialog}
          close={close}
          title={
            {
              access: "Sign in",
              register: "Create account",
              account: "My account",
              profile: me ? "My placement" : "Add your placement",
              remove: "Remove your listing?",
              filters: "Filter swaps",
              help: "How it works",
              example: "Try a swap request",
              try: "Example incoming request",
              sampleResult: practice
                ? "Example swap accepted"
                : "Example request declined",
              offer: "Send a different offer?",
              detail: "Placement details",
              accept: "Accept this swap?",
              decline: "Decline this request?",
              end: "End this swap?",
              chat: "Private chat",
              sent: "Request this swap?",
            }[dialog]
          }
        >
          {dialog === "account" && board.username && (
            <Account username={board.username} listed={!!me} />
          )}
          {(dialog === "access" || dialog === "register") && (
            <Access
              register={dialog === "register"}
              toggle={() => show(dialog === "access" ? "register" : "access")}
              wait={(active) => {
                locked.current = active;
                saving(active);
              }}
              busy={busy}
              after={(b) => {
                setBoard(b);
                network(false);
                apply(clearFilters);
                go("Discover");
                if (!b.me) open("profile");
                else notify("Signed in");
              }}
            />
          )}
          {dialog === "profile" &&
            (mode === "preview" ? (
              <p>
                The database is not connected. You can try the example listings
                until the shared board is ready.
              </p>
            ) : (
              <>
                <Profile
                  me={me}
                  busy={busy}
                  target={selected}
                  locked={!!accepted || pending.length > 0}
                  remove={() => show("remove")}
                  submit={(data) =>
                    update(data, () => {
                      apply(clearFilters);
                      close();
                      notify(
                        me ? "Placement updated" : "Your placement is live",
                      );
                      if (selected && !sample(selected)) {
                        select(selected);
                        show("sent");
                      }
                    })
                  }
                />
                <button
                  className="account-link"
                  onClick={() => show("account")}
                >
                  My account and sign out
                </button>
              </>
            ))}
          {dialog === "remove" && (
            <div className="flow">
              {accepted ? (
                <>
                  <p>End your accepted swap before removing your placement.</p>
                  <button className="primary" onClick={() => chat(accepted)}>
                    Open chat
                  </button>
                </>
              ) : (
                <>
                  <p>
                    Your placement and its request history will be removed for
                    both sides. This can’t be undone.
                  </p>
                  <button
                    className="primary red"
                    disabled={busy}
                    onClick={() =>
                      update({ action: "remove" }, () => {
                        apply(clearFilters);
                        go("Discover");
                        notify("Placement removed");
                      })
                    }
                  >
                    Remove placement
                  </button>
                </>
              )}
            </div>
          )}
          {dialog === "filters" && (
            <FilterForm
              me={me}
              value={filters}
              art={art}
              onApply={(f, enabled) => {
                showArt(enabled);
                try {
                  localStorage.setItem(
                    "academy-swap:art",
                    enabled ? "on" : "off",
                  );
                } catch {}
                apply(f);
              }}
            />
          )}
          {dialog === "detail" && selected && (
            <div className="flow detail">
              <div className="card">
                <Card
                  art={art}
                  me={me}
                  p={selected}
                  saved={isSaved(selected)}
                  toggle={() => save(selected)}
                />
              </div>
              {me?.academy === selected.academy && !sample(selected) ? (
                <p>You already have a placement in this academy.</p>
              ) : offers.some(
                  (o) =>
                    o.other.id === selected.id &&
                    o.status === "declined" &&
                    !o.incoming,
                ) ? (
                <p>This request was declined.</p>
              ) : (
                <button className="primary" onClick={() => request(selected)}>
                  <ArrowLeftRight size={19} />
                  {accepted || pending.some((o) => o.other.id === selected.id)
                    ? "View requests"
                    : "Request swap"}
                </button>
              )}
            </div>
          )}
          {dialog === "example" && selected && (
            <div className="flow">
              <Summary p={selected} />
              <p>
                This is an example listing. Try the request and see how a reply
                works without contacting anyone.
              </p>
              <button className="primary" onClick={() => show("try")}>
                Send example request
              </button>
              {!me && (
                <button
                  className="secondary"
                  onClick={() => {
                    select(undefined);
                    show("profile");
                  }}
                >
                  Add my own placement
                </button>
              )}
            </div>
          )}
          {dialog === "try" && selected && (
            <div className="flow">
              <p>
                Here’s what {selected.name.split(" ")[0]} would see. Try
                responding as the recipient.
              </p>
              <Summary
                p={{
                  ...selected,
                  name: me?.name ?? "Example student",
                  academy: selected.destinations[0],
                  destinations: [selected.academy],
                }}
              />
              <div className="row">
                <button
                  className="secondary grow"
                  onClick={() => tryDone(false)}
                >
                  Decline
                </button>
                <button className="primary grow" onClick={() => tryDone(true)}>
                  <Check size={18} />
                  Accept
                </button>
              </div>
            </div>
          )}
          {dialog === "sampleResult" && (
            <div className="flow">
              <p>
                {practice
                  ? "On a real swap, both placements leave Discover and a private chat opens under Requests."
                  : "On a real request, both people can keep looking for another swap."}
              </p>
              <button
                className="primary"
                onClick={() => {
                  close();
                  if (page === "Discover" && current?.id === selected?.id)
                    pass();
                  else go("Discover");
                }}
              >
                Keep browsing
              </button>
            </div>
          )}
          {(dialog === "sent" || dialog === "offer") && selected && me && (
            <div className="flow">
              <Summary p={selected} />
              <p>
                {me.academy === selected.academy
                  ? "You already have a placement at this academy."
                  : !fits(me, selected)
                    ? "Your preferences don’t line up exactly. You can still offer your place in " +
                      me.academy +
                      " for their place in " +
                      selected.academy +
                      "."
                    : "Offer your place in " +
                      me.academy +
                      " for their place in " +
                      selected.academy +
                      "?"}
              </p>
              {me.academy !== selected.academy && (
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() => send(selected)}
                >
                  Send request
                </button>
              )}
            </div>
          )}
          {dialog === "accept" && chosen && (
            <div className="flow">
              <Summary p={chosen.other} />
              <p>
                Swap your {me?.academy} placement for {chosen.other.academy}?
                Both listings will be hidden and other pending requests will
                close. You’ll see each other’s contact details and can chat
                privately.
              </p>
              <p className="fine">
                You’ll still need to arrange any official approval with your
                academy.
              </p>
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  update({ action: "accept", id: chosen.id }, (b) => {
                    switchTab("Accepted");
                    const match = b.offers.find((o) => o.id === chosen.id);
                    if (match) chat(match);
                    else close();
                  })
                }
              >
                Accept swap
              </button>
            </div>
          )}
          {dialog === "decline" && chosen && (
            <div className="flow">
              <p>
                {chosen.other.name} will see that you declined. You can both
                keep looking.
              </p>
              <button
                className="primary red"
                disabled={busy}
                onClick={() =>
                  update({ action: "decline", id: chosen.id }, () => {
                    close();
                    notify("Request declined");
                  })
                }
              >
                Decline request
              </button>
            </div>
          )}
          {dialog === "chat" &&
            chosen &&
            (accepted?.id === chosen.id ? (
              <Chat offer={accepted} update={refresh} end={() => show("end")} />
            ) : (
              <p>This swap has ended.</p>
            ))}
          {dialog === "end" && chosen && (
            <div className="flow">
              <p>
                This will permanently delete the conversation for both people
                and make both placements available again.
              </p>
              <button
                className="primary red"
                disabled={busy}
                onClick={() =>
                  update({ action: "end", id: chosen.id }, () => {
                    go("Discover");
                    notify("Swap ended");
                  })
                }
              >
                End swap and delete chat
              </button>
            </div>
          )}
          {dialog === "help" && (
            <div className="flow instructions">
              <h3>List your placement</h3>
              <p>
                Choose a contact method. Enter your name, your current academy
                and the places you’d be happy to move to.
              </p>
              <h3>Browse swaps</h3>
              <p>
                Swipe left to skip or right to request a swap. Bookmark a
                listing to save it. A two-way match means you each want the
                other’s academy.
              </p>
              <h3>Agree and get in touch</h3>
              <p>
                The person receiving a request can accept or decline. Acceptance
                shares your chosen contact details and opens private chat in
                Requests. Arrange any official approval with your academy.
              </p>
              {!live && (
                <p className="fine">
                  {me
                    ? "You’ll see examples until another member adds a placement."
                    : "Sign in and list your placement to see other members."}
                </p>
              )}
              {me ? (
                <button className="primary" onClick={close}>
                  Got it
                </button>
              ) : (
                add
              )}
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          {toast && (
            <div className="modal-toast" role="status">
              {toast}
            </div>
          )}
        </Modal>
      )}
      {toast && !dialog && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
