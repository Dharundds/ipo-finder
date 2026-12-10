import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cleanPan, clearPan, isPan, isTrustedSite, maskPan, setPan, usePan } from "../lib/pan";
import type { Link } from "../lib/api";

export function PanForm({ onSaved, autoFocus }: { onSaved?: (pan: string) => void; autoFocus?: boolean }) {
  const [value, setValue] = useState("");
  const [remember, setRemember] = useState(true);
  const [tried, setTried] = useState(false);
  const bad = tried && !isPan(value);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (!isPan(value)) return;
        setPan(value, remember);
        onSaved?.(value);
      }}
    >
      <label className="block text-sm font-medium" htmlFor="pan">
        Your PAN
      </label>
      <div className="mt-1 flex gap-2">
        <input
          id="pan"
          value={value}
          onChange={(e) => setValue(cleanPan(e.target.value))}
          autoFocus={autoFocus}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="10 characters"
          aria-invalid={bad}
          aria-describedby="pan-help"
          className={`tabular w-full min-w-0 rounded-lg border bg-white px-3 py-2 text-sm uppercase tracking-wider placeholder:normal-case placeholder:tracking-normal ${bad ? "border-rose-400" : "border-slate-200"}`}
        />
        <button type="submit" className="shrink-0 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
          Save
        </button>
      </div>
      {bad && <p className="mt-1 text-xs text-rose-600">That doesn't look like a PAN. It should be 5 letters, 4 numbers and 1 letter.</p>}
      <label className="mt-2 flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        Remember on this browser
      </label>
      <p id="pan-help" className="mt-1 text-xs text-slate-500">
        Your PAN never leaves this device through IPO Finder. Don't save it on a shared computer.
      </p>
    </form>
  );
}

// Saved PAN: hidden by default, with show, copy and delete.
export function PanSummary() {
  const pan = usePan();
  const [show, setShow] = useState(false);
  const [copied, setCopied] = useState(false);
  if (!pan) return null;
  const btn = "rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-slate-600">Your PAN</span>
      <span className="tabular mr-2 font-semibold tracking-wider">{show ? pan : maskPan(pan)}</span>
      <button className={btn} onClick={() => setShow(!show)}>
        {show ? "Hide" : "Show"}
      </button>
      <button
        className={btn}
        onClick={() =>
          navigator.clipboard.writeText(pan).then(
            () => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            },
            () => setShow(true), // clipboard blocked: show it so it can be typed
          )
        }
      >
        {copied ? "Copied ✓" : "Copy"}
      </button>
      <button
        className={`${btn} text-rose-700`}
        onClick={() => {
          clearPan();
          setShow(false);
        }}
      >
        Delete
      </button>
    </div>
  );
}

// Opens an allotment site with the PAN already on the clipboard, asking for
// the PAN first if there isn't one. It is never put in the address.
export function CheckLink({ link, className, children }: { link: Link; className?: string; children: React.ReactNode }) {
  const pan = usePan();
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const trusted = isTrustedSite(link.url);

  async function go(p: string) {
    setAsking(false);
    if (p) {
      const ok = await navigator.clipboard.writeText(p).then(
        () => true,
        () => false,
      );
      setNote(ok ? "PAN copied. Paste it on the site that opened." : "Couldn't copy your PAN. Copy it from the Allotment page.");
    }
    window.open(link.url, "_blank", "noopener,noreferrer");
  }

  return (
    <>
      <a
        href={link.url}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
        onClick={(e) => {
          if (!trusted || e.metaKey || e.ctrlKey || e.shiftKey) return; // just open it
          e.preventDefault();
          if (pan) void go(pan);
          else setAsking(true);
        }}
      >
        {children}
      </a>
      {note && (
        <p role="status" className="text-xs font-medium text-emerald-700">
          {note}
        </p>
      )}
      {asking && <PanDialog site={link.name} onClose={() => setAsking(false)} onReady={go} />}
    </>
  );
}

function PanDialog({ site, onClose, onReady }: { site: string; onClose: () => void; onReady: (pan: string) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return createPortal(
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label="Enter your PAN"
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-2xl p-0 shadow-xl backdrop:bg-slate-900/40"
    >
      <div className="p-5">
        <div className="mb-3 flex items-start justify-between gap-3">
          <p className="text-sm text-slate-600">We'll copy your PAN so you can paste it on {site}.</p>
          <button onClick={onClose} aria-label="Close" className="text-slate-400 hover:text-slate-700">
            ✕
          </button>
        </div>
        <PanForm onSaved={onReady} autoFocus />
        <button onClick={() => onReady("")} className="mt-3 text-sm font-medium text-emerald-700 hover:underline">
          Open without PAN
        </button>
      </div>
    </dialog>,
    document.body,
  );
}
