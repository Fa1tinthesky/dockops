"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Kbd } from "@/components/kbd";
import { SignBand } from "@/components/sign-band";
import type { BookInfo, Item } from "@/lib/api/schemas";
import {
  formatCzk,
  GRADES,
  gradeLabel,
  isShelf,
  isTyping,
  normalizeShelf,
  parsePriceCzk,
  type Grade,
} from "@/lib/intake";
import { toIsbn13 } from "@/lib/isbn";
import { Camera } from "./camera";
import { CopyCard } from "./copy-card";

type Lookup =
  | { state: "idle" }
  | { state: "invalid"; input: string }
  | { state: "loading"; isbn: string }
  | { state: "found"; isbn: string; book: BookInfo }
  | { state: "unknown"; isbn: string } // Open Library does not know it
  | { state: "offline"; isbn: string } // Open Library did not answer
  | { state: "manual" }; // a book printed before ISBNs

type Copy = Pick<
  Item,
  "id" | "isbn" | "title" | "condition" | "shelf" | "price_cents"
> & { withdrawn?: boolean };

type Notice =
  | { kind: "saved"; copy: Copy }
  | { kind: "withdrawn"; copy: Copy }
  | { kind: "error"; message: string }
  | null;

const SESSION_KEY = "dockops.intake.session"; // this tab's copies; survives a reload, not a new tab
const SHELF_KEY = "dockops.intake.shelf"; // a batch usually goes to one shelf, so remember the last one

function readSession(): Copy[] {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? "[]");
  } catch {
    return []; // corrupted: start this session fresh
  }
}

const field =
  "h-11 w-full border-2 border-ink bg-white px-3 text-lg aria-[invalid=true]:border-alert";
const secondary =
  "flex h-11 items-center gap-2 border-2 border-ink px-3 font-semibold whitespace-nowrap hover:bg-well";
const Mono = ({ children }: { children: React.ReactNode }) => (
  <span className="font-mono text-[0.9em] font-semibold whitespace-nowrap [word-spacing:-0.3em]">
    {children}
  </span>
);

export function Intake() {
  const [isbnInput, setIsbnInput] = useState("");
  const [lookup, setLookup] = useState<Lookup>({ state: "idle" });
  const [title, setTitle] = useState("");
  const [authors, setAuthors] = useState("");
  const [grade, setGrade] = useState<Grade | null>(null);
  const [shelf, setShelf] = useState(
    () => localStorage.getItem(SHELF_KEY) ?? "",
  );
  const [price, setPrice] = useState("");
  const [session, setSession] = useState<Copy[]>(readSession);
  const [notice, setNotice] = useState<Notice>(null);
  const [camera, setCamera] = useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attempted, setAttempted] = useState(false);

  const isbnRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const gradeRefs = useRef<(HTMLInputElement | null)[]>([]);
  const shelfRef = useRef<HTMLInputElement>(null);
  const priceRef = useRef<HTMLInputElement>(null);
  const lookupSeq = useRef(0); // a slower, older lookup must not overwrite a newer scan

  // Rendered in the browser only (see page.tsx), so state can start from browser storage directly.
  useEffect(() => {
    isbnRef.current?.focus();
  }, []);
  useEffect(() => {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  }, [session]);

  const priceCents = parsePriceCzk(price);
  const shelfCode = normalizeShelf(shelf);
  const book = lookup.state === "found" ? lookup.book : null;
  const isbn = "isbn" in lookup ? lookup.isbn : null;
  const lastCopy = session.find((c) => !c.withdrawn) ?? null;
  const added = session.filter((c) => !c.withdrawn).length;

  const focusAfterGrade = useCallback(() => {
    (isShelf(normalizeShelf(shelfRef.current?.value ?? ""))
      ? priceRef
      : shelfRef
    ).current?.focus();
  }, []);

  const clear = useCallback(() => {
    lookupSeq.current++;
    setIsbnInput("");
    setLookup({ state: "idle" });
    setTitle("");
    setAuthors("");
    setGrade(null);
    setPrice("");
    setAttempted(false);
    setCamera(false);
    setConfirmWithdraw(false);
    isbnRef.current?.focus();
  }, []);

  const runLookup = useCallback(async (raw: string) => {
    setNotice(null);
    const normalized = toIsbn13(raw);
    if (!normalized) {
      setLookup({ state: "invalid", input: raw });
      isbnRef.current?.select();
      return;
    }
    const seq = ++lookupSeq.current;
    setIsbnInput(normalized);
    setGrade(null);
    setTitle("");
    setAuthors("");
    setLookup({ state: "loading", isbn: normalized });
    // Grading needs the book in hand, not the lookup: start it now and let Open Library answer meanwhile.
    gradeRefs.current[0]?.focus();
    let res: Response | null = null;
    try {
      res = await fetch(`/api/v1/isbn/${normalized}`);
    } catch {
      // network down: same as Open Library being down, type it in
    }
    if (seq !== lookupSeq.current) return;
    if (res?.ok) {
      const found: BookInfo = await res.json();
      setLookup({ state: "found", isbn: normalized, book: found });
      setTitle(found.title);
      setAuthors(found.authors.join(", "));
      return;
    }
    setLookup({
      state: res?.status === 404 ? "unknown" : "offline",
      isbn: normalized,
    });
    // Ask for the title only if the operator has not moved on past grading; never pull focus out of a field.
    const at = document.activeElement;
    if (
      at === isbnRef.current ||
      gradeRefs.current.includes(at as HTMLInputElement)
    )
      titleRef.current?.focus();
  }, []);

  const onScan = useCallback(
    (scanned: string) => {
      setCamera(false);
      void runLookup(scanned);
    },
    [runLookup],
  );

  const startManual = useCallback(() => {
    clear();
    setLookup({ state: "manual" });
    titleRef.current?.focus();
  }, [clear]);

  async function save() {
    setAttempted(true);
    if (saving) return; // a double Enter must not create two copies
    const missing = !title.trim()
      ? titleRef
      : !grade
        ? { current: gradeRefs.current[0] }
        : !isShelf(shelfCode)
          ? shelfRef
          : priceCents === null
            ? priceRef
            : null;
    if (missing) {
      missing.current?.focus();
      return;
    }
    // Typed but never looked up (Enter went straight to save): use the ISBN if it is one.
    const itemIsbn =
      lookup.state === "manual" ? null : (isbn ?? toIsbn13(isbnInput));
    setSaving(true);
    try {
      const res = await fetch("/api/v1/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isbn: itemIsbn,
          title: title.trim(),
          authors: authors
            .split(",")
            .map((a) => a.trim())
            .filter(Boolean),
          condition: grade,
          shelf: shelfCode,
          price_cents: priceCents,
        }),
      });
      const body = await res.json().catch(() => null);
      if (res.status !== 201) {
        const detail = body?.errors
          ?.map(
            (e: { path: string; message: string }) => `${e.path}: ${e.message}`,
          )
          .join("; ");
        setNotice({
          kind: "error",
          message:
            detail ||
            body?.detail ||
            body?.title ||
            `The server answered ${res.status}.`,
        });
        return;
      }
      const copy: Copy = {
        id: body.id,
        isbn: body.isbn,
        title: body.title,
        condition: body.condition,
        shelf: body.shelf,
        price_cents: body.price_cents,
      };
      setSession((s) => [copy, ...s]);
      localStorage.setItem(SHELF_KEY, copy.shelf);
      setShelf(copy.shelf);
      clear();
      setNotice({ kind: "saved", copy });
    } catch {
      setNotice({
        kind: "error",
        message:
          "The console could not reach the server. Nothing was saved; try again.",
      });
    } finally {
      setSaving(false);
    }
  }

  const withdrawLast = useCallback(async () => {
    setConfirmWithdraw(false);
    if (!lastCopy) return;
    try {
      const res = await fetch(`/api/v1/items/${lastCopy.id}/withdraw`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setNotice({
          kind: "error",
          message:
            body?.detail ?? body?.title ?? `The server answered ${res.status}.`,
        });
        return;
      }
      setSession((s) =>
        s.map((c) => (c.id === lastCopy.id ? { ...c, withdrawn: true } : c)),
      );
      setNotice({ kind: "withdrawn", copy: lastCopy });
    } catch {
      setNotice({
        kind: "error",
        message:
          "The console could not reach the server. The copy was not withdrawn.",
      });
    }
  }, [lastCopy]);

  // Screen keys. Text fields keep their letters and digits; only Esc and Ctrl+Z work from inside them.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (confirmWithdraw) setConfirmWithdraw(false);
        else clear();
        return;
      }
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        e.key.toLowerCase() === "z"
      ) {
        // A text field with content keeps its own undo.
        if (isTyping(e.target) && (e.target as HTMLInputElement).value !== "")
          return;
        if (!lastCopy) return;
        e.preventDefault();
        if (confirmWithdraw) void withdrawLast();
        else setConfirmWithdraw(true);
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (confirmWithdraw) setConfirmWithdraw(false); // any other key keeps the copy
      // The ISBN field only ever holds digits, X and hyphens, so N and C are free there too.
      const inIsbn = e.target === isbnRef.current;
      if (isTyping(e.target) && !inIsbn) return;
      const key = e.key.toLowerCase();
      if (key === "n") {
        e.preventDefault();
        startManual();
      } else if (key === "c") {
        e.preventDefault();
        setCamera(true);
      } else if (!inIsbn && /^[1-4]$/.test(key)) {
        e.preventDefault();
        setGrade(Number(key) as Grade);
        focusAfterGrade();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    clear,
    confirmWithdraw,
    focusAfterGrade,
    lastCopy,
    startManual,
    withdrawLast,
  ]);

  const sign = nextStep();

  function nextStep(): {
    icon: "arrow" | "alert";
    message: string;
    detail: React.ReactNode;
  } {
    if (confirmWithdraw && lastCopy) {
      return {
        icon: "alert",
        message: `Withdraw copy ${lastCopy.id}?`,
        detail: (
          <>
            {lastCopy.title}. Press <Mono>Ctrl Z</Mono> again to withdraw it,{" "}
            <Mono>Esc</Mono> to keep it.
          </>
        ),
      };
    }
    if (notice?.kind === "error")
      return { icon: "alert", message: "Not saved", detail: notice.message };
    if (lookup.state === "loading") {
      return {
        icon: "arrow",
        message: grade ? "Looking it up" : "Grade it: press 1 to 4",
        detail: grade ? (
          <>
            Asking Open Library about <Mono>{lookup.isbn}</Mono>.
          </>
        ) : (
          <>
            Looking up <Mono>{lookup.isbn}</Mono> in Open Library meanwhile.
          </>
        ),
      };
    }
    if (lookup.state === "invalid") {
      return {
        icon: "alert",
        message: "That is not an ISBN",
        detail: (
          <>
            Scan it again, or press <Mono>N</Mono> for a book without one.
          </>
        ),
      };
    }
    if (lookup.state === "idle" && !title) {
      if (notice?.kind === "saved") {
        return {
          icon: "arrow",
          message: "Scan the next book",
          detail: (
            <>
              Saved copy <Mono>{notice.copy.id}</Mono> to{" "}
              <Mono>{notice.copy.shelf}</Mono>. <Mono>Ctrl Z</Mono> withdraws
              it.
            </>
          ),
        };
      }
      if (notice?.kind === "withdrawn") {
        return {
          icon: "arrow",
          message: "Scan the next book",
          detail: (
            <>
              Copy <Mono>{notice.copy.id}</Mono> withdrawn.
            </>
          ),
        };
      }
      return {
        icon: "arrow",
        message: "Scan a book",
        detail: (
          <>
            Or type the ISBN and press <Mono>Enter</Mono>. No ISBN? Press{" "}
            <Mono>N</Mono>.
          </>
        ),
      };
    }
    if (!title.trim()) {
      const why =
        lookup.state === "unknown"
          ? "Open Library does not know this ISBN."
          : lookup.state === "offline"
            ? "Open Library is not answering right now."
            : "A book without an ISBN.";
      return {
        icon: "arrow",
        message: "Type the title and author",
        detail: why,
      };
    }
    if (!grade) {
      return {
        icon: "arrow",
        message: "Grade it: press 1 to 4",
        detail: book ? (
          <>
            Found in Open Library. Check the copy card: wrong book? Press{" "}
            <Mono>Esc</Mono>.
          </>
        ) : (
          "Then shelf and price."
        ),
      };
    }
    if (!isShelf(shelfCode))
      return {
        icon: "arrow",
        message: "Shelf, then price",
        detail: (
          <>
            Shelf codes look like <Mono>B-07-3</Mono>.
          </>
        ),
      };
    if (priceCents === null) {
      return {
        icon: "arrow",
        message: "Price, then Enter",
        detail: (
          <>
            Shelving on <Mono>{shelfCode}</Mono>.
          </>
        ),
      };
    }
    return {
      icon: "arrow",
      message: "Press Enter to save",
      detail: (
        <>
          {title} on <Mono>{shelfCode}</Mono> for{" "}
          <Mono>{formatCzk(priceCents)}</Mono>.
        </>
      ),
    };
  }

  const shelfError = attempted && !isShelf(shelfCode);
  const priceError = attempted && priceCents === null;

  return (
    <>
      <SignBand
        icon={sign.icon}
        message={sign.message}
        detail={sign.detail}
        figure={String(added)}
        figureLabel="added this session"
      />

      <div className="grid items-start gap-6 px-6 py-10 md:px-10 lg:grid-cols-[minmax(0,38rem)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-10">
        <div className="lg:col-start-2 lg:row-start-1">
          {camera ? (
            <Camera onScan={onScan} onClose={() => setCamera(false)} />
          ) : (
            <CopyCard
              isbn={
                lookup.state === "manual" ? null : (isbn ?? toIsbn13(isbnInput))
              }
              title={title.trim()}
              authors={authors.trim()}
              year={book?.publish_date?.match(/\d{4}/)?.[0] ?? null}
              coverUrl={book?.cover_url ?? null}
              grade={grade}
              shelf={shelfCode}
              priceCents={priceCents}
              manual={lookup.state === "manual"}
            />
          )}
        </div>

        <div className="lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <form
            noValidate
            aria-label="New copy"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
            className="grid gap-4"
          >
            <div>
              <label
                htmlFor="isbn"
                className="mb-1 block text-sm font-semibold"
              >
                ISBN
              </label>
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <input
                  id="isbn"
                  ref={isbnRef}
                  value={isbnInput}
                  onChange={(e) => {
                    setIsbnInput(e.target.value);
                    setNotice(null);
                    if (lookup.state === "invalid")
                      setLookup({ state: "idle" });
                  }}
                  onKeyDown={(e) => {
                    // A scanner types the digits and presses Enter: look up, unless this ISBN is already loaded.
                    if (
                      e.key === "Enter" &&
                      isbnInput.trim() &&
                      // not an ISBN (say so) or a different one (look it up); the loaded one falls through to Save
                      (toIsbn13(isbnInput) === null ||
                        toIsbn13(isbnInput) !== isbn)
                    ) {
                      e.preventDefault();
                      void runLookup(isbnInput);
                    }
                  }}
                  // readOnly, not disabled: Esc must be able to focus it again
                  readOnly={lookup.state === "manual"}
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={lookup.state === "invalid"}
                  aria-describedby="isbn-help"
                  className={`${field} col-span-2 min-w-0 font-mono tabular-nums read-only:bg-well`}
                />
                <button
                  type="button"
                  onClick={startManual}
                  aria-keyshortcuts="N"
                  className={secondary}
                >
                  No ISBN <Kbd>N</Kbd>
                </button>
                <button
                  type="button"
                  onClick={() => setCamera(true)}
                  aria-keyshortcuts="C"
                  className={secondary}
                >
                  Camera <Kbd>C</Kbd>
                </button>
              </div>
              <p id="isbn-help" className="mt-1 text-sm">
                {lookup.state === "manual" ? (
                  <>
                    Book without an ISBN. <Mono>Esc</Mono> to scan instead.
                  </>
                ) : (
                  "Scan, or type 10 or 13 digits."
                )}
              </p>
            </div>

            <div>
              <label
                htmlFor="title"
                className="mb-1 block text-sm font-semibold"
              >
                Title
              </label>
              <input
                id="title"
                ref={titleRef}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                autoComplete="off"
                aria-invalid={attempted && !title.trim()}
                className={field}
              />
            </div>

            <div>
              <label
                htmlFor="authors"
                className="mb-1 block text-sm font-semibold"
              >
                Authors
              </label>
              <input
                id="authors"
                value={authors}
                onChange={(e) => setAuthors(e.target.value)}
                autoComplete="off"
                aria-describedby="authors-help"
                className={field}
              />
              <p id="authors-help" className="mt-1 text-sm">
                Separate several authors with commas.
              </p>
            </div>

            <fieldset>
              <legend className="mb-1 text-sm font-semibold">Grade</legend>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {GRADES.map((g, i) => (
                  <label
                    key={g.value}
                    className="flex cursor-pointer flex-col border-2 border-ink px-2 py-1.5 hover:bg-well has-checked:bg-ink has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink md:px-3"
                  >
                    <input
                      ref={(el) => {
                        gradeRefs.current[i] = el;
                      }}
                      type="radio"
                      name="grade"
                      value={g.value}
                      checked={grade === g.value}
                      onChange={() => {
                        setGrade(g.value);
                      }}
                      aria-keyshortcuts={String(g.value)}
                      className="sr-only"
                    />
                    <span className="font-mono text-xl leading-tight font-bold">
                      {g.value}
                    </span>
                    <span className="text-sm font-semibold">{g.label}</span>
                  </label>
                ))}
              </div>
              {attempted && !grade && (
                <p className="mt-1 text-sm font-bold text-alert">
                  Choose a grade: press 1 to 4.
                </p>
              )}
            </fieldset>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="shelf"
                  className="mb-1 block text-sm font-semibold"
                >
                  Shelf
                </label>
                <input
                  id="shelf"
                  ref={shelfRef}
                  value={shelf}
                  onChange={(e) => setShelf(e.target.value.toUpperCase())}
                  onFocus={(e) => e.target.select()}
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={shelfError}
                  aria-describedby="shelf-help"
                  className={`${field} font-mono tabular-nums`}
                />
                <p
                  id="shelf-help"
                  className={`mt-1 text-sm ${shelfError ? "font-bold text-alert" : ""}`}
                >
                  Aisle-bay-level, like <Mono>B-07-3</Mono>.
                </p>
              </div>
              <div>
                <label
                  htmlFor="price"
                  className="mb-1 block text-sm font-semibold"
                >
                  Price
                </label>
                <div className="relative">
                  <input
                    id="price"
                    ref={priceRef}
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    inputMode="decimal"
                    autoComplete="off"
                    aria-invalid={priceError}
                    aria-describedby="price-help"
                    className={`${field} pr-12 font-mono tabular-nums`}
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-3 flex items-center font-mono text-lg"
                  >
                    Kč
                  </span>
                </div>
                <p
                  id="price-help"
                  className={`mt-1 text-sm ${priceError ? "font-bold text-alert" : ""}`}
                >
                  In crowns, like <Mono>249</Mono> or <Mono>249,50</Mono>.
                </p>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              aria-keyshortcuts="Enter"
              className="flex h-12 items-center justify-center gap-3 bg-ink px-5 text-lg font-bold text-white hover:bg-frame disabled:bg-frame"
            >
              {saving ? "Saving" : "Save"} <Kbd>Enter</Kbd>
            </button>
          </form>
        </div>

        {/* Under the card on desktop, so the last saved copies stay in view during a burst. */}
        <div className="lg:col-start-2 lg:row-start-2">
          <SessionList copies={session} />
        </div>
      </div>
    </>
  );
}

function SessionList({ copies }: { copies: Copy[] }) {
  return (
    <section aria-labelledby="session-heading">
      <h2 id="session-heading" className="text-xl font-bold">
        This session
      </h2>
      {copies.length === 0 ? (
        <p className="mt-2">
          Copies you save appear here, newest first. <Mono>Ctrl Z</Mono>{" "}
          withdraws the last one if it was a mistake.
        </p>
      ) : (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b-2 border-ink text-sm tracking-wider uppercase">
                <th className="py-2 pr-4 font-semibold">Copy</th>
                <th className="py-2 pr-4 font-semibold">Title</th>
                <th className="py-2 pr-4 font-semibold">Grade</th>
                <th className="py-2 pr-4 font-semibold">Shelf</th>
                <th className="py-2 text-right font-semibold">Price</th>
              </tr>
            </thead>
            <tbody>
              {copies.map((c) => (
                <tr key={c.id} className="border-b border-well">
                  <td className="py-3 pr-4 font-mono tabular-nums">{c.id}</td>
                  <td className="py-3 pr-4">
                    <span className={c.withdrawn ? "line-through" : ""}>
                      {c.title}
                    </span>
                    {c.withdrawn && (
                      <span className="ml-2 font-bold">withdrawn</span>
                    )}
                  </td>
                  <td className="py-3 pr-4 whitespace-nowrap">
                    <span className="font-mono">{c.condition}</span>{" "}
                    {gradeLabel(c.condition)}
                  </td>
                  <td className="py-3 pr-4 font-mono tabular-nums">
                    {c.shelf}
                  </td>
                  <td className="py-3 text-right font-mono whitespace-nowrap tabular-nums">
                    {formatCzk(c.price_cents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
