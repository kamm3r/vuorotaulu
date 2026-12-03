// Täysin kuvitteellinen esimerkkipäivä. Nimet, kohteet, viestit ja ajat on keksitty.
import type { Cleaner, Shift } from "./schedule.ts";

export const DEMO_DATE_LABEL = "Maanantai 14.12.2026";

export const sickCall = {
  time: "05.40",
  from: "Aino Laine",
  text: "Huomenta. Heräsin kuumeeseen, en pysty tulemaan tänään töihin. Pahoittelut lyhyestä varoitusajasta.",
};

export const cleaners: Cleaner[] = [
  { id: "aino", name: "Aino Laine", absence: "Sairauspoissaolo" },
  { id: "mikko", name: "Mikko Heinonen" },
  { id: "leena", name: "Leena Saarinen" },
  { id: "jari", name: "Jari Koskinen" },
  { id: "sanna", name: "Sanna Mäkelä" },
];

const sickNote = "Aino Laine sairastui aamulla";

export function createSeedShifts(): Shift[] {
  return [
    // Ainon vuorot ovat avoimina, koska hän on sairaana. Vuoron kesto on
    // kiinteä, mutta sen voi sijoittaa mihin tahansa työpäivän (05–23) kohtaan.
    { id: "avoin-aamu", site: "Päiväkoti Tähtönen", start: "06:00", end: "08:30", cleanerId: null, openReason: sickNote },
    { id: "avoin-ilta", site: "Rantakadun lääkärikeskus", start: "17:00", end: "21:00", cleanerId: null, openReason: sickNote },

    { id: "mikko-1", site: "Koivurinteen koulu", start: "06:00", end: "10:00", cleanerId: "mikko" },
    { id: "mikko-2", site: "Myllypuron kirjasto", start: "16:00", end: "19:00", cleanerId: "mikko" },

    { id: "leena-1", site: "Satamatie 4, toimistot", start: "07:00", end: "12:00", cleanerId: "leena" },

    // Päättyy täsmälleen klo 17: ei päällekkäin iltavuoron kanssa.
    { id: "jari-1", site: "Kauppakeskus Lehto", start: "12:00", end: "17:00", cleanerId: "jari" },

    { id: "sanna-1", site: "Asemanseudun kuntosali", start: "18:30", end: "22:00", cleanerId: "sanna" },
  ];
}

/** Vuorot, jotka esimiehen pitää tänään hoitaa (avoimina alkutilanteessa). */
export const COVER_SHIFT_IDS = createSeedShifts()
  .filter((s) => s.cleanerId === null)
  .map((s) => s.id);
