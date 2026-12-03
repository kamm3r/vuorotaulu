import { test } from "node:test";
import assert from "node:assert/strict";
import { assignCleaner, unassign, moveShift, findFreeStart, findConflicts, formatRange, overlaps, toMinutes, type Shift } from "./schedule.ts";
import { cleaners, createSeedShifts } from "./seed.ts";

const shift = (start: string, end: string): Pick<Shift, "start" | "end"> => ({ start, end });

test("toMinutes muuntaa kellonajan ja hylkää virheelliset", () => {
  assert.equal(toMinutes("06:30"), 390);
  assert.equal(toMinutes("24:00"), 1440);
  assert.throws(() => toMinutes("6:30"));
  assert.throws(() => toMinutes("25:00"));
  assert.throws(() => toMinutes("12:60"));
});

test("overlaps: osittainen, sisäkkäinen ja peräkkäinen", () => {
  assert.equal(overlaps(shift("16:00", "19:00"), shift("17:00", "21:00")), true);
  assert.equal(overlaps(shift("17:00", "21:00"), shift("18:00", "19:00")), true);
  assert.equal(overlaps(shift("12:00", "17:00"), shift("17:00", "21:00")), false, "peräkkäiset eivät törmää");
  assert.equal(overlaps(shift("21:00", "22:00"), shift("17:00", "21:00")), false);
});

test("vapaan siivoojan määrääminen päivittää vain kohdevuoron", () => {
  const before = createSeedShifts();
  const result = assignCleaner(before, cleaners, "avoin-ilta", "leena");
  assert.ok(result.ok);
  assert.equal(result.assigned.cleanerId, "leena");
  assert.equal(result.assigned.openReason, undefined);
  assert.equal(result.shifts.length, before.length);
  for (const s of result.shifts) {
    if (s.id !== "avoin-ilta") assert.deepEqual(s, before.find((b) => b.id === s.id));
  }
  // Alkuperäinen lista säilyy muuttumattomana.
  assert.equal(before.find((s) => s.id === "avoin-ilta")?.cleanerId, null);
});

test("klo 17 päättyvä vuoro ei estä klo 17 alkavaa", () => {
  const result = assignCleaner(createSeedShifts(), cleaners, "avoin-ilta", "jari");
  assert.ok(result.ok);
});

test("päällekkäinen määräys palauttaa ristiriitaiset vuorot eikä muuta aikataulua", () => {
  const before = createSeedShifts();
  const snapshot = structuredClone(before);
  const result = assignCleaner(before, cleaners, "avoin-ilta", "mikko");
  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.reason === "conflict");
  assert.deepEqual(result.conflicts.map((s) => s.id), ["mikko-2"]);
  assert.deepEqual(before, snapshot);
});

test("aamuvuorossa törmäävät sekä Mikko että Leena", () => {
  const shifts = createSeedShifts();
  const target = shifts.find((s) => s.id === "avoin-aamu")!;
  assert.deepEqual(findConflicts(shifts, target, "mikko").map((s) => s.id), ["mikko-1"]);
  assert.deepEqual(findConflicts(shifts, target, "leena").map((s) => s.id), ["leena-1"]);
  assert.deepEqual(findConflicts(shifts, target, "sanna"), []);
});

test("poissa olevaa ei voi määrätä", () => {
  const result = assignCleaner(createSeedShifts(), cleaners, "avoin-ilta", "aino");
  assert.deepEqual(result, { ok: false, reason: "absent", absence: "Sairauspoissaolo" });
});

test("jo täytettyä vuoroa ei voi määrätä uudelleen", () => {
  const first = assignCleaner(createSeedShifts(), cleaners, "avoin-ilta", "leena");
  assert.ok(first.ok);
  const second = assignCleaner(first.shifts, cleaners, "avoin-ilta", "jari");
  assert.deepEqual(second, { ok: false, reason: "not-open" });
});

test("määräyksen jälkeen uusi vuoro huomioidaan ristiriidoissa", () => {
  const first = assignCleaner(createSeedShifts(), cleaners, "avoin-aamu", "sanna");
  assert.ok(first.ok);
  // Sanna on nyt aamulla ja illalla 18.30–22, joten iltavuoro törmää kuntosaliin.
  const second = assignCleaner(first.shifts, cleaners, "avoin-ilta", "sanna");
  assert.ok(!second.ok && second.reason === "conflict");
  assert.deepEqual(second.conflicts.map((s) => s.id), ["sanna-1"]);
});

test("tuntemattomat tunnisteet", () => {
  const shifts = createSeedShifts();
  assert.deepEqual(assignCleaner(shifts, cleaners, "ei-ole", "leena"), { ok: false, reason: "unknown-shift" });
  assert.deepEqual(assignCleaner(shifts, cleaners, "avoin-ilta", "ei-ole"), { ok: false, reason: "unknown-cleaner" });
});

test("formatRange käyttää suomalaista pistettä", () => {
  assert.equal(formatRange(shift("06:00", "08:30")), "06.00–08.30");
});

test("fitsFor kertoo kunkin siivoojan lähimmän vapaan ajan", async () => {
  const { fitsFor, fitReason } = await import("./fit.ts");
  const shifts = createSeedShifts();
  const evening = shifts.find((s) => s.id === "avoin-ilta")!;
  const fits = fitsFor(shifts, cleaners, evening);
  const reason = (id: string) => fitReason(fits.find((f) => f.cleaner.id === id)!, evening);
  assert.equal(reason("jari"), "Ehtii klo 17.00–21.00");
  assert.equal(reason("mikko"), "Ehtii klo 19.00–23.00");
  assert.equal(reason("sanna"), "Ehtii klo 14.30–18.30");
  assert.equal(reason("aino"), "Sairauspoissaolo");
  assert.equal(fits.at(-1)!.kind, "absent");
});

test("fitsFor: täysi päivä ei sovi", async () => {
  const { fitsFor, fitReason } = await import("./fit.ts");
  const shifts = [...createSeedShifts(), { id: "x", site: "Testi", start: "05:00", end: "23:00", cleanerId: "leena" }];
  const evening = shifts.find((s) => s.id === "avoin-ilta")!;
  const leena = fitsFor(shifts, cleaners, evening).find((f) => f.cleaner.id === "leena")!;
  assert.equal(leena.kind, "full");
  assert.equal(fitReason(leena, evening), "Ei vapaata 4 h aikaa tänään");
});

test("unassign palauttaa vuoron avoimeksi muuttamatta alkuperäistä listaa", () => {
  const seed = createSeedShifts();
  const assigned = assignCleaner(seed, cleaners, "avoin-ilta", "jari");
  assert.ok(assigned.ok);
  const undone = unassign(assigned.shifts, "avoin-ilta");
  assert.equal(undone.find((s) => s.id === "avoin-ilta")!.cleanerId, null);
  assert.equal(assigned.shifts.find((s) => s.id === "avoin-ilta")!.cleanerId, "jari");
});

test("moveShift siirtää avoimen vuoron työpäivän sisällä ja säilyttää keston", () => {
  const seed = createSeedShifts();
  const moved = moveShift(seed, "avoin-ilta", "19:00");
  assert.ok(moved.ok);
  assert.equal(formatRange(moved.moved), "19.00–23.00");
  assert.equal(seed.find((s) => s.id === "avoin-ilta")!.start, "17:00", "alkuperäinen lista ennallaan");
  assert.deepEqual(moveShift(seed, "avoin-ilta", "19:15"), { ok: false, reason: "outside-window" });
  assert.deepEqual(moveShift(seed, "avoin-ilta", "04:45"), { ok: false, reason: "outside-window" });
  assert.deepEqual(moveShift(seed, "mikko-2", "16:30"), { ok: false, reason: "not-open" });
});

test("findFreeStart löytää lähimmän vapaan ajan", () => {
  const seed = createSeedShifts();
  const evening = seed.find((s) => s.id === "avoin-ilta")!;
  assert.equal(findFreeStart(seed, evening, "mikko"), "19:00");
  assert.equal(findFreeStart(seed, evening, "sanna"), "14:30");
  assert.equal(findFreeStart(seed, evening, "jari"), "17:00", "sopiva nykyinen aika pysyy");
  const busy = [...seed, { id: "x", site: "Testi", start: "05:00", end: "23:00", cleanerId: "leena" }];
  assert.equal(findFreeStart(busy, evening, "leena"), null);
  const moved = moveShift(seed, "avoin-ilta", "19:00");
  assert.ok(moved.ok);
  assert.ok(assignCleaner(moved.shifts, cleaners, "avoin-ilta", "mikko").ok, "siirron jälkeen Mikko sopii");
});
