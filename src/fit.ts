// Kuka ehtii avoimeen vuoroon ja milloin? Puhdas apulogiikka näkymälle;
// varsinainen päätös tehdään aina assignCleaner-funktiossa (schedule.ts).
import { byStart, findFreeStart, formatRange, fromMinutes, toMinutes, type Cleaner, type Shift } from "./schedule.ts";

export type Fit =
  | { kind: "fits"; cleaner: Cleaner; own: Shift[]; start: string }
  | { kind: "full"; cleaner: Cleaner; own: Shift[] }
  | { kind: "absent"; cleaner: Cleaner; own: Shift[]; reason: string };

const ORDER: Record<Fit["kind"], number> = { fits: 0, full: 1, absent: 2 };

/**
 * Siivoojat ja kunkin lähin vapaa aika vuorolle. Vuoron oma aika toimii vain
 * lähtökohtana haulle (alkuperäinen tekijä olisi tehnyt sen silloin).
 */
export function fitsFor(shifts: readonly Shift[], cleaners: readonly Cleaner[], target: Shift): Fit[] {
  return cleaners
    .map((cleaner): Fit => {
      const own = shifts.filter((s) => s.cleanerId === cleaner.id).sort(byStart);
      if (cleaner.absence) return { kind: "absent", cleaner, own, reason: cleaner.absence };
      const start = findFreeStart(shifts, target, cleaner.id);
      return start ? { kind: "fits", cleaner, own, start } : { kind: "full", cleaner, own };
    })
    .sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
}

/** Vuoro siirrettynä alkamaan annettuun aikaan, kesto ennallaan. */
export function withStart(s: Shift, start: string): Shift {
  const length = toMinutes(s.end) - toMinutes(s.start);
  return { ...s, start, end: fromMinutes(toMinutes(start) + length) };
}

export function duration(s: Pick<Shift, "start" | "end">): string {
  const h = (toMinutes(s.end) - toMinutes(s.start)) / 60;
  return `${String(h).replace(".", ",")} h`;
}

/** Lyhyt perustelu siivoojan rivillä. */
export function fitReason(f: Fit, target: Shift): string {
  if (f.kind === "absent") return f.reason;
  if (f.kind === "full") return `Ei vapaata ${duration(target)} aikaa tänään`;
  return `Ehtii klo ${formatRange(withStart(target, f.start))}`;
}

export const countShifts = (n: number) => (n === 1 ? "1 vuoro" : `${n} vuoroa`);
