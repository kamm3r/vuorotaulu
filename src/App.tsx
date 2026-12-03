import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import {
  assignCleaner,
  byStart,
  DAY,
  findConflicts,
  formatRange,
  fromMinutes,
  moveShift,
  toMinutes,
  unassign,
  type Cleaner,
  type Shift,
} from "./schedule.ts";
import { COVER_SHIFT_IDS, DEMO_DATE_LABEL, cleaners, createSeedShifts, sickCall } from "./seed.ts";
import { countShifts, duration, fitReason, fitsFor, withStart, type Fit } from "./fit.ts";

type Attempt = { cleanerId: string; shiftId: string; start: string; conflicts: Shift[] };
type Preview = { cleanerId: string; start: string; pinned: boolean };
type LogEntry = { id: number; time: string; shiftId: string; cleanerName: string; text: string; originalStart: string };
type Range = { from: number; to: number };

const FIRST_SHIFT = "avoin-ilta";
const FULL_DAY: Range = { from: 5, to: 23 };
const STEP = 15;

const describe = (s: Shift) => `${s.site} ${formatRange(s)}`;
const firstName = (name: string) => name.split(" ")[0];
const clock = () => new Date().toLocaleTimeString("fi-FI", { hour: "2-digit", minute: "2-digit" });


const shiftLength = (s: Shift) => toMinutes(s.end) - toMinutes(s.start);
/** Lyhyt muoto kapeisiin lohkoihin: 06:00–10:00 → 6–10, 18:30–22:00 → 18.30–22. */
const shortTime = (t: string) => {
  const [h, m] = t.split(":");
  return m === "00" ? String(Number(h)) : `${Number(h)}.${m}`;
};
const shortRange = (s: Pick<Shift, "start" | "end">) => `${shortTime(s.start)}–${shortTime(s.end)}`;

function place(s: Pick<Shift, "start" | "end">, r: Range): CSSProperties | null {
  const span = (r.to - r.from) * 60;
  const a = Math.max(toMinutes(s.start), r.from * 60);
  const b = Math.min(toMinutes(s.end), r.to * 60);
  if (b <= a) return null;
  return { left: `${((a - r.from * 60) / span) * 100}%`, width: `${((b - a) / span) * 100}%` };
}

export default function App() {
  const [shifts, setShifts] = useState<Shift[]>(createSeedShifts);
  const [selectedId, setSelectedId] = useState<string | null>(FIRST_SHIFT);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: LogEntry } | null>(null);
  const [freshId, setFreshId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const openShifts = shifts.filter((s) => s.cleanerId === null).sort(byStart);
  const coverShifts = shifts.filter((s) => COVER_SHIFT_IDS.includes(s.id)).sort(byStart);
  const selected = openShifts.find((s) => s.id === selectedId) ?? null;
  const fits = selected ? fitsFor(shifts, cleaners, selected) : fitsFor(shifts, cleaners, coverShifts[0]);
  const activeAttempt = attempt && selected && attempt.shiftId === selected.id ? attempt : null;
  const range = FULL_DAY;
  const hours = Array.from({ length: range.to - range.from + 1 }, (_, i) => range.from + i);

  function undo(entry: LogEntry) {
    // Peruminen palauttaa myös vuoron alkuperäisen ajan, jotta ehdotukset lasketaan taas samasta lähtökohdasta.
    setShifts((prev) => {
      const reopened = unassign(prev, entry.shiftId);
      const back = moveShift(reopened, entry.shiftId, entry.originalStart);
      return back.ok ? back.shifts : reopened;
    });
    setLog((prev) => prev.filter((e) => e.id !== entry.id));
    setSelectedId(entry.shiftId);
    setAttempt(null);
    setFreshId(null);
    setToast({ text: `Määräys peruttu: ${entry.cleanerName}, ${entry.text}.` });
  }

  function select(id: string) {
    setSelectedId(id);
    setAttempt(null);
    setPreview(null);
  }

  /** Yrittää määrätä siivoojan vuoroon annettuun alkamisaikaan (oletus: vuoron nykyinen aika). */
  function assign(cleaner: Cleaner, start = selected?.start) {
    if (!selected || !start) return;
    const moved = moveShift(shifts, selected.id, start);
    if (!moved.ok) return;
    const result = assignCleaner(moved.shifts, cleaners, selected.id, cleaner.id);
    setPreview(null);
    if (result.ok) {
      setShifts(result.shifts);
      setAttempt(null);
      setFreshId(result.assigned.id);
      setHoverId(null);
      const entry: LogEntry = {
        id: Date.now(),
        time: clock(),
        shiftId: result.assigned.id,
        cleanerName: cleaner.name,
        text: describe(result.assigned),
        originalStart: selected.start,
      };
      setToast({ text: `${cleaner.name} määrätty: ${entry.text}.`, undo: entry });
      setLog((prev) => [entry, ...prev]);
      const next = result.shifts.filter((s) => s.cleanerId === null).sort(byStart)[0];
      setSelectedId(next?.id ?? null);
    } else if (result.reason === "conflict") {
      // Hylätty: aikataulu (myös vuoron aika) jää ennalleen.
      setAttempt({ cleanerId: cleaner.id, shiftId: selected.id, start, conflicts: result.conflicts });
    }
  }

  function reset() {
    setShifts(createSeedShifts());
    setSelectedId(FIRST_SHIFT);
    setAttempt(null);
    setToast(null);
    setFreshId(null);
    setHoverId(null);
    setPreview(null);
    setLog([]);
  }

  return (
    <div className="app">
      <header className="top">
        <div className="top-inner">
          <span className="brand-name">Vuorotaulu</span>
          <span className="top-date">{DEMO_DATE_LABEL}</span>
          <span className="demo-flag" title="Kaikki tiedot ovat keksittyjä">
            Demo
          </span>
          <button type="button" className="btn btn-quiet" onClick={reset} aria-label="Palauta alkutilanne">
            <span>Palauta<span className="wide-only"> alkutilanne</span></span>
          </button>
        </div>
      </header>

      <main className="page">
        <section className="brief" aria-labelledby="brief-title">
          <h1 id="brief-title">
            {openShifts.length > 0 ? `${countShifts(openShifts.length)} ilman tekijää` : "Kaikilla vuoroilla on tekijä"}
          </h1>
          <p className="cause">
            {sickCall.from}: sairauspoissaolo, ilmoitettu klo {sickCall.time}
          </p>
          <ul className="tickets" aria-label="Täytettävät vuorot">
            {coverShifts.map((s) => {
              const who = cleaners.find((c) => c.id === s.cleanerId);
              const isSel = s.id === selected?.id;
              return (
                <li key={s.id}>
                  {who ? (
                    <div className="ticket is-filled">
                      <span className="ticket-time">{formatRange(s)}</span>
                      <span className="ticket-site">{s.site}</span>
                      <span className="ticket-state">
                        <Check /> {who.name}
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className={`ticket is-open${isSel ? " is-selected" : ""}`}
                      aria-pressed={isSel}
                      onClick={() => select(s.id)}
                    >
                      <span className="ticket-site">{s.site}</span>
                      <span className="ticket-len">{duration(s)}</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section className="board" aria-label={selected ? `Kuka ehtii: ${selected.site}, ${duration(selected)}` : "Päivän vuorot"}>
          <div className="lanes" style={{ "--hours": range.to - range.from } as CSSProperties}>
            <div className="lane lane-axis">
              <div className="who">
                {selected && (
                  <>
                    <span className="axis-target">
                      {selected.site} · {duration(selected)}
                    </span>
                    <span className="axis-hint">
                      <span className="wide-only">Klikkaa vapaata kohtaa tai ehdotettua aikaa</span>
                      <span className="narrow-only">Napauta vapaata kohtaa tai ehdotettua aikaa</span>
                    </span>
                  </>
                )}
              </div>
              <div className="track">
                {hours.map((h) => (
                  <span
                    key={h}
                    aria-hidden="true"
                    className={`hour${(h - range.from) % 3 ? " is-minor" : ""}`}
                    style={{ left: `${((h - range.from) / (range.to - range.from)) * 100}%` }}
                  >
                    {String(h).padStart(2, "0")}
                  </span>
                ))}
              </div>
            </div>

            {fits.map((f) => (
              <Lane
                key={f.cleaner.id}
                fit={f}
                target={selected}
                range={range}
                attempt={activeAttempt?.cleanerId === f.cleaner.id ? activeAttempt : null}
                freshId={freshId}
                hovered={hoverId === f.cleaner.id}
                onHover={setHoverId}
                shifts={shifts}
                preview={preview?.cleanerId === f.cleaner.id ? preview : null}
                onPreview={setPreview}
                onAssign={assign}
              />
            ))}
          </div>
        </section>

        {log.length > 0 && (
          <details className="log">
            <summary>Muutokset tänään ({log.length})</summary>
            <ol>
              {log.map((e) => (
                <li key={e.id}>
                  <span className="log-time">{e.time}</span>
                  <span className="log-text">
                    <strong>{e.cleanerName}</strong> {e.text}
                  </span>
                  <button
                    type="button"
                    className="btn btn-quiet btn-small"
                    onClick={() => undo(e)}
                    aria-label={`Peru määräys: ${e.cleanerName}, ${e.text}`}
                  >
                    Peru
                  </button>
                </li>
              ))}
            </ol>
          </details>
        )}
      </main>

      <div className="toast-slot" aria-live="polite">
        {toast && (
          <div className="toast">
            <Check />
            <span>{toast.text}</span>
            {toast.undo && (
              <button type="button" className="toast-undo" onClick={() => undo(toast.undo!)}>
                Peru
              </button>
            )}
            <button type="button" className="toast-close" onClick={() => setToast(null)} aria-label="Sulje ilmoitus">
              ×
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Lane(props: {
  fit: Fit;
  target: Shift | null;
  range: Range;
  attempt: Attempt | null;
  freshId: string | null;
  hovered: boolean;
  onHover: (id: string | null) => void;
  onAssign: (c: Cleaner, start?: string) => void;
  shifts: Shift[];
  preview: Preview | null;
  onPreview: (p: Preview | null) => void;
}) {
  const { fit, target, range, attempt, freshId, hovered, onHover, onAssign, shifts, preview, onPreview } = props;
  const canPlace = target !== null && fit.kind !== "absent";
  const pressed = useRef(false);

  /** Osoittimen kohta aikajanalla vuoron alkamisajaksi, 15 min tarkkuudella ja työpäivän sisällä. */
  function startAt(e: ReactPointerEvent<HTMLElement>): string | null {
    if (!target) return null;
    const box = e.currentTarget.getBoundingClientRect();
    const span = (range.to - range.from) * 60;
    const length = shiftLength(target);
    const centre = range.from * 60 + ((e.clientX - box.left) / box.width) * span;
    const raw = Math.round((centre - length / 2) / STEP) * STEP;
    const lo = toMinutes(DAY.start);
    const hi = toMinutes(DAY.end) - length;
    return fromMinutes(Math.min(Math.max(raw, lo), hi));
  }

  // Osoitin aikajanalla: esikatselu sen kohdalla. Muuten rivin päällä: ehdotettu aika.
  const previewShift = !target
    ? null
    : preview
      ? withStart(target, preview.start)
      : hovered && fit.kind === "fits"
        ? withStart(target, fit.start)
        : null;
  const previewClash = previewShift ? findConflicts(shifts, previewShift, fit.cleaner.id).length > 0 : false;
  const { cleaner, own } = fit;
  const blocked = attempt !== null;
  const hitIds = new Set(attempt?.conflicts.map((c) => c.id));
  const kind = target ? fit.kind : fit.kind === "absent" ? "absent" : "idle";
  const why = !target ? (fit.kind === "absent" ? fit.reason : countShifts(own.length)) : fitReason(fit, target);

  return (
    <div
      className={`lane is-${kind}${blocked ? " is-blocked" : ""}${hovered ? " is-hover" : ""}`}
      onMouseEnter={() => onHover(cleaner.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(cleaner.id)}
      onBlur={() => onHover(null)}
    >
      <div className="who">
        <span className="who-text">
          <span className="who-name">{cleaner.name}</span>
          {target && fit.kind === "fits" ? (
            // Ehdotettu aika on myös painike: yksi napautus määrää, ja näppäimistöllä tämä on reitti määräykseen.
            <button
              type="button"
              className="who-why why-btn"
              onClick={() => onAssign(cleaner, fit.start)}
              aria-label={`Määrää ${cleaner.name}: ${describe(withStart(target, fit.start))}`}
            >
              <Plus />
              {why}
            </button>
          ) : (
            <span className="who-why">{why}</span>
          )}
        </span>
      </div>

      <span className="sr-only">
        Vuorot tänään: {own.length ? own.map(describe).join(", ") : "ei vuoroja"}.
      </span>
      <div
        className={`track${canPlace ? " is-placeable" : ""}`}
        aria-hidden="true"
        onPointerDown={(e) => {
          if (canPlace && e.pointerType !== "mouse") pressed.current = true;
        }}
        onPointerMove={(e) => {
          if (!canPlace) return;
          // Hiiri: esikatselu seuraa osoitinta. Kosketus: sormea voi liu'uttaa sivuttain.
          if (e.pointerType !== "mouse" && !pressed.current) return;
          const start = startAt(e);
          if (start && start !== preview?.start)
            onPreview({ cleanerId: fit.cleaner.id, start, pinned: e.pointerType !== "mouse" });
        }}
        onPointerCancel={() => {
          // Pystyvieritys keskeyttää kosketuksen: mitään ei määrätä.
          pressed.current = false;
          if (preview?.pinned) onPreview(null);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse" && preview && !preview.pinned) onPreview(null);
        }}
        onPointerUp={(e) => {
          if (!canPlace) return;
          pressed.current = false;
          const start = startAt(e);
          // Klikkaus tai napautus määrää siihen kohtaan. Varattu kohta hylätään, ja onnistuneen voi perua.
          if (start) onAssign(fit.cleaner, start);
        }}
      >
        {own.map((s) => {
          const style = place(s, range);
          if (!style) return null;
          return (
            <span
              key={s.id}
              className={`blk${hitIds.has(s.id) ? " is-hit" : ""}${s.id === freshId ? " is-new" : ""}`}
              style={style}
              title={describe(s)}
            >
              <span className="blk-time">
                <span className="wide-only">{formatRange(s)}</span>
                <span className="narrow-only">{shortRange(s)}</span>
              </span>
              <span className="blk-site">{s.site}</span>
            </span>
          );
        })}
        {previewShift && (
          <span className={`ghost${previewClash ? " is-clash" : ""}`} style={place(previewShift, range) ?? undefined}>
            <span className="wide-only">{formatRange(previewShift)}</span>
            <span className="narrow-only">{shortRange(previewShift)}</span>
            <span className="ghost-note">{previewClash ? "Päällekkäin" : preview?.pinned ? "Päästä irti" : "Klikkaa"}</span>
          </span>
        )}
        {fit.kind === "absent" && <span className="absent-fill" aria-hidden="true" />}
      </div>

      {attempt && target && (
        <div className="refusal" role="alert">
          <span>
            <strong>Ei määrätty:</strong> {firstName(cleaner.name)} on jo vuorossa klo{" "}
            {attempt.conflicts.map((c) => formatRange(c)).join(" ja ")}
            <span className="sr-only"> ({attempt.conflicts.map((c) => c.site).join(", ")})</span>. Aikataulu pysyi
            ennallaan.
          </span>
        </div>
      )}
    </div>
  );
}

function Plus() {
  return (
    <svg className="ico" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 3.5v9M3.5 8h9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function Check() {
  return (
    <svg className="ico" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
