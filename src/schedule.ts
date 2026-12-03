// Vuorotaulun sovelluslogiikka. Puhtaita funktioita ilman React-riippuvuutta,
// jotta säännöt voidaan testata erikseen (ks. schedule.test.ts).

export type Cleaner = {
  id: string;
  name: string;
  /** Jos asetettu, siivooja on poissa koko päivän eikä häntä voi määrätä vuoroon. */
  absence?: string;
};

export type Shift = {
  id: string;
  site: string;
  /** Kellonaika muodossa "HH:MM". Demo käsittelee yhtä päivää. */
  start: string;
  end: string;
  cleanerId: string | null;
  /** Miksi vuoro on avoin, esim. alkuperäisen tekijän poissaolo. */
  openReason?: string;
  /** Aikaikkuna, jonka sisällä vuoron voi siirtää. Oletus: koko työpäivä (DAY). */
  window?: { start: string; end: string };
};

export type AssignResult =
  | { ok: true; shifts: Shift[]; assigned: Shift }
  | { ok: false; reason: "conflict"; conflicts: Shift[] }
  | { ok: false; reason: "absent"; absence: string }
  | { ok: false; reason: "not-open" | "unknown-shift" | "unknown-cleaner" };

export function toMinutes(time: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(time);
  if (!match) throw new Error(`Virheellinen kellonaika: ${time}`);
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 24 || minutes > 59 || (hours === 24 && minutes > 0)) {
    throw new Error(`Virheellinen kellonaika: ${time}`);
  }
  return hours * 60 + minutes;
}

/**
 * Vuorot ovat puoliavoimia välejä [alku, loppu): klo 17 päättyvä ja klo 17
 * alkava vuoro eivät ole päällekkäin.
 */
export function overlaps(a: Pick<Shift, "start" | "end">, b: Pick<Shift, "start" | "end">): boolean {
  return toMinutes(a.start) < toMinutes(b.end) && toMinutes(b.start) < toMinutes(a.end);
}

/** Siivoojan nykyiset vuorot, jotka menevät päällekkäin annetun vuoron kanssa. */
export function findConflicts(shifts: readonly Shift[], target: Shift, cleanerId: string): Shift[] {
  return shifts
    .filter((s) => s.id !== target.id && s.cleanerId === cleanerId && overlaps(s, target))
    .sort(byStart);
}

/**
 * Yrittää määrätä siivoojan avoimeen vuoroon. Epäonnistuessa alkuperäistä
 * vuorolistaa ei muuteta, ja tulos kertoo syyn (esim. päällekkäiset vuorot).
 */
export function assignCleaner(
  shifts: readonly Shift[],
  cleaners: readonly Cleaner[],
  shiftId: string,
  cleanerId: string,
): AssignResult {
  const target = shifts.find((s) => s.id === shiftId);
  if (!target) return { ok: false, reason: "unknown-shift" };
  const cleaner = cleaners.find((c) => c.id === cleanerId);
  if (!cleaner) return { ok: false, reason: "unknown-cleaner" };
  if (target.cleanerId !== null) return { ok: false, reason: "not-open" };
  if (cleaner.absence) return { ok: false, reason: "absent", absence: cleaner.absence };

  const conflicts = findConflicts(shifts, target, cleanerId);
  if (conflicts.length > 0) return { ok: false, reason: "conflict", conflicts };

  const assigned: Shift = { ...target, cleanerId, openReason: undefined };
  return { ok: true, assigned, shifts: shifts.map((s) => (s.id === shiftId ? assigned : s)) };
}

export function byStart(a: Shift, b: Shift): number {
  return toMinutes(a.start) - toMinutes(b.start) || a.site.localeCompare(b.site, "fi");
}

/** Näyttömuoto "17.00–21.00" suomalaisen käytännön mukaan. */
export function formatRange(shift: Pick<Shift, "start" | "end">): string {
  return `${shift.start.replace(":", ".")}–${shift.end.replace(":", ".")}`;
}

/** Peruu määräyksen: vuoro palaa avoimeksi. Alkuperäistä listaa ei muuteta. */
export function unassign(shifts: readonly Shift[], shiftId: string, openReason = "Määräys peruttu"): Shift[] {
  return shifts.map((s) => (s.id === shiftId && s.cleanerId !== null ? { ...s, cleanerId: null, openReason } : s));
}

/** Työpäivä, jonka sisällä vuorot ovat. */
export const DAY = { start: "05:00", end: "23:00" };

export function fromMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export type MoveResult =
  | { ok: true; shifts: Shift[]; moved: Shift }
  | { ok: false; reason: "unknown-shift" | "not-open" | "outside-window" };

/**
 * Siirtää avoimen vuoron alkamaan annettuun aikaan. Kesto säilyy, ja vuoron
 * pitää mahtua aikaikkunaansa (oletuksena työpäivä). Vuoroa, jolla on jo
 * tekijä, ei siirretä.
 */
export function moveShift(shifts: readonly Shift[], shiftId: string, newStart: string): MoveResult {
  const target = shifts.find((s) => s.id === shiftId);
  if (!target) return { ok: false, reason: "unknown-shift" };
  if (target.cleanerId !== null) return { ok: false, reason: "not-open" };
  const win = target.window ?? DAY;
  const length = toMinutes(target.end) - toMinutes(target.start);
  const start = toMinutes(newStart);
  if (start < toMinutes(win.start) || start + length > toMinutes(win.end)) {
    return { ok: false, reason: "outside-window" };
  }
  const moved: Shift = { ...target, start: fromMinutes(start), end: fromMinutes(start + length) };
  return { ok: true, moved, shifts: shifts.map((s) => (s.id === shiftId ? moved : s)) };
}

/**
 * Lähin alkamisaika aikaikkunan sisällä, jolloin siivoojalla ei ole
 * päällekkäistä vuoroa. Tasatilanteessa aikaisempi. null, jos aikaa ei ole.
 */
export function findFreeStart(shifts: readonly Shift[], target: Shift, cleanerId: string, step = 15): string | null {
  const win = target.window ?? DAY;
  const length = toMinutes(target.end) - toMinutes(target.start);
  const current = toMinutes(target.start);
  let best: number | null = null;
  for (let t = toMinutes(win.start); t + length <= toMinutes(win.end); t += step) {
    const probe: Shift = { ...target, start: fromMinutes(t), end: fromMinutes(t + length) };
    if (findConflicts(shifts, probe, cleanerId).length > 0) continue;
    if (best === null || Math.abs(t - current) < Math.abs(best - current)) best = t;
  }
  return best === null ? null : fromMinutes(best);
}
