"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Bookmark,
  Check,
  ChevronDown,
  MessageCircle,
  Copy,
  MapPin,
  MoveRight,
  Navigation,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  methods,
  type ContactMethod,
  academies,
  type Listing,
  type Academy,
  sample,
  fits,
} from "./model";

export function Initials({ name }: { name: string }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join("")
    .toLocaleUpperCase();
  return (
    <span aria-hidden className="avatar">
      {initials}
    </span>
  );
}
export function Scenery({ place }: { place: Academy }) {
  const n = academies.indexOf(place);
  return (
    <div className="scenery" aria-hidden>
      <div
        style={{
          backgroundPosition:
            (n % 2 ? "100%" : "0") + " " + (n > 1 ? "100%" : "0"),
        }}
      />
    </div>
  );
}
export function Preference({ p }: { p: Listing }) {
  return (
    <span className="preference">
      <MessageCircle size={17} />
      {p.contactMethod}
    </span>
  );
}
export function Contact({ p }: { p: Listing }) {
  const [message, tell] = useState("");
  const { contact, contactMethod } = p;
  if (!contact) return <Preference p={p} />;
  const digits = contact
    .replace(/[^0-9]/g, "")
    .replace(/^00/, "")
    .replace(/^0/, "353");
  const href =
    contactMethod === "Email"
      ? "mailto:" + encodeURIComponent(contact).replace("%40", "@")
      : contactMethod === "Instagram"
        ? "https://www.instagram.com/" +
          encodeURIComponent(contact.replace(/^@/, "")) +
          "/"
        : "https://wa.me/" + digits;
  return (
    <div className="contact">
      <div>
        <span className="fine">{contactMethod}</span>
        <a href={href} target="_blank" rel="noopener noreferrer">
          {contact}
        </a>
      </div>
      <button
        type="button"
        className="round"
        aria-label="Copy contact details"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(contact);
            tell("Copied");
          } catch {
            tell("Select and copy the contact above.");
          }
        }}
      >
        {message === "Copied" ? <Check size={17} /> : <Copy size={17} />}
      </button>
      {message && (
        <span className="fine" role="status">
          {message}
        </span>
      )}
    </div>
  );
}
export function Route({
  p,
  compact = false,
}: {
  p: Listing;
  compact?: boolean;
}) {
  if (compact)
    return (
      <div className="small-route">
        {p.academy}
        <MoveRight size={17} />
        {p.destinations.join(" or ")}
      </div>
    );
  return (
    <div className="places">
      <div>
        <span className="place-label">
          <MapPin size={17} />
          Current academy
        </span>
        <strong>{p.academy}</strong>
      </div>
      <span className="swap-symbol">
        <ArrowLeftRight size={21} />
      </span>
      <div>
        <span className="place-label">
          <Navigation size={16} />
          Wants to swap to
        </span>
        <strong className={p.destinations.length > 1 ? "multi" : ""}>
          {p.destinations.join(" or ")}
        </strong>
      </div>
    </div>
  );
}
export function Card({
  p,
  me,
  saved,
  art,
  toggle,
}: {
  p: Listing;
  me: Listing | null;
  saved: boolean;
  art: boolean;
  toggle: () => void;
}) {
  return (
    <>
      <div className={art ? "cover" : "cover plain"}>
        {art && <Scenery place={p.academy} />}
        {sample(p) ? (
          <div className="tag">Example listing</div>
        ) : fits(me, p) ? (
          <div className="tag match">
            <Check size={15} />
            Two-way match
          </div>
        ) : null}
        <button
          className={"round save" + (saved ? " on" : "")}
          aria-pressed={saved}
          aria-label={saved ? "Remove from saved" : "Save placement"}
          title={saved ? "Remove from saved" : "Save placement"}
          onClick={toggle}
        >
          <Bookmark size={22} fill={saved ? "currentColor" : "none"} />
        </button>
      </div>
      <div className="card-content">
        <div className="person">
          <Initials name={p.name} />
          <div>
            <h2>{p.name}</h2>
            <Preference p={p} />
          </div>
        </div>
        <Route p={p} />
      </div>
    </>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = old;
      el.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section className="panel">
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="round close" aria-label="Close" onClick={close}>
            <X size={21} />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}
function Picker({
  chosen,
  change,
  placeholder,
  omit,
}: {
  chosen: string;
  change: (v: Academy | "") => void;
  placeholder: string;
  omit?: Academy | "";
}) {
  return (
    <span className="picker">
      <select
        value={chosen}
        required={placeholder === "Choose your academy"}
        onChange={(e) => change(e.target.value as Academy | "")}
      >
        <option value="">{placeholder}</option>
        {academies.map((a) => a !== omit && <option key={a}>{a}</option>)}
      </select>
      <ChevronDown size={17} />
    </span>
  );
}
export type Filters = { from: Academy | ""; to: Academy | ""; both: boolean };
export const clearFilters: Filters = { from: "", to: "", both: false };
export function FilterForm({
  value,
  art,
  onApply,
  me,
}: {
  value: Filters;
  art: boolean;
  onApply: (v: Filters, art: boolean) => void;
  me: Listing | null;
}) {
  const [draft, set] = useState(value);
  const [images, showImages] = useState(art);
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        onApply(draft, images);
      }}
    >
      <label>
        Current academy on the listing
        <Picker
          chosen={draft.from}
          placeholder="All academies"
          change={(from) =>
            set({ ...draft, from, to: from === draft.to ? "" : draft.to })
          }
        />
      </label>
      <label>
        Wants to swap to
        <Picker
          chosen={draft.to}
          placeholder="Any destination"
          omit={draft.from}
          change={(to) => set({ ...draft, to })}
        />
      </label>
      {me && (
        <label className="check">
          <input
            type="checkbox"
            checked={draft.both}
            onChange={() => set({ ...draft, both: !draft.both })}
          />
          Only show two-way matches
        </label>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={images}
          onChange={() => showImages(!images)}
        />
        Show location pictures
      </label>
      <div className="row">
        <button
          type="button"
          className="secondary"
          onClick={() => onApply(clearFilters, art)}
        >
          Reset
        </button>
        <button className="primary grow">Apply filters</button>
      </div>
    </form>
  );
}

export function Profile({
  me,
  submit,
  remove,
  target,
  busy,
  locked,
}: {
  me: Listing | null;
  submit: (v: unknown) => void;
  remove: () => void;
  target?: Listing;
  busy: boolean;
  locked: boolean;
}) {
  const [academy, setAcademy] = useState<Academy | "">(
    me?.academy || target?.destinations[0] || "",
  );
  const [to, setTo] = useState<Academy[]>(
    me?.destinations || (target ? [target.academy] : []),
  );
  const [error, setError] = useState("");
  const [method, setMethod] = useState<ContactMethod>(
    me?.contactMethod || "In-app chat",
  );
  const field =
    method === "Email"
      ? { type: "email", label: "Email address", example: "you@example.com" }
      : method === "WhatsApp"
        ? { type: "tel", label: "WhatsApp number", example: "+353 87 123 4567" }
        : { type: "text", label: "Instagram username", example: "@username" };
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const name = String(data.get("name")).trim();
        if (!name) return setError("Enter your display name.");
        if (!academy || !to.length)
          return setError(
            "Choose your current academy and at least one destination.",
          );
        submit({
          action: "profile",
          name,
          contactMethod: method,
          contact: String(data.get("contact") || "").trim(),
          academy,
          destinations: to,
        });
      }}
    >
      <label>
        Name
        <input
          autoComplete="name"
          name="name"
          defaultValue={me?.name}
          required
          maxLength={46}
          placeholder="Your name"
        />
      </label>
      <div>
        <label>
          Preferred contact method
          <span className="picker">
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as ContactMethod)}
            >
              {methods.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
            <ChevronDown size={17} />
          </span>
        </label>
        {method !== "In-app chat" && (
          <input
            className="contact-input"
            key={method}
            name="contact"
            type={field.type}
            aria-label={field.label}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            required
            maxLength={160}
            placeholder={field.example}
            defaultValue={method === me?.contactMethod ? me.contact : ""}
          />
        )}
        <p className="fine privacy">
          Other members see your name and contact method.{" "}
          {method === "In-app chat"
            ? "Private chat opens when a swap is accepted."
            : "Only your swap partner gets your contact details after acceptance."}
        </p>
      </div>
      {locked && (
        <p className="fine">
          Your academy and destinations are locked while you have pending or
          accepted requests.
        </p>
      )}
      <fieldset disabled={locked} className="fields">
        <label>
          Current academy
          <Picker
            chosen={academy}
            placeholder="Choose your academy"
            change={(a) => {
              setAcademy(a);
              setTo(to.filter((b) => b !== a));
            }}
          />
        </label>
        <fieldset>
          <legend>Where would you swap to?</legend>
          <div className="choices">
            {academies
              .filter((a) => a !== academy)
              .map((a) => (
                <button
                  type="button"
                  key={a}
                  aria-pressed={to.includes(a)}
                  onClick={() =>
                    setTo(
                      to.includes(a) ? to.filter((b) => b !== a) : [...to, a],
                    )
                  }
                >
                  {to.includes(a) && <Check size={15} />}
                  {a}
                </button>
              ))}
          </div>
        </fieldset>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="row">
        {me && (
          <button
            type="button"
            className="secondary danger"
            onClick={remove}
            disabled={busy}
          >
            <Trash2 size={17} />
            Remove
          </button>
        )}
        <button className="primary grow" disabled={busy}>
          {!me && <Plus size={19} />}
          {me ? "Save changes" : "List my placement"}
        </button>
      </div>
    </form>
  );
}
