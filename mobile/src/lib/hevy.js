import { findExercises, customExercise } from "./exercises";

/* ---------------------------------------------------------------
   HEVY IMPORT — reads the workouts.csv Hevy exports (Profile →
   Settings → Export & import data → Export workouts) and turns each
   workout into one of Selena's, with its date, time, exercises and
   every set: weight, reps, time held and set type. Exercises are
   matched to Selena's library by name; any without a match become
   her own exercises, named as in Hevy. Nothing leaves the phone.
   --------------------------------------------------------------- */

/** Split CSV text into rows of cells; quoted cells may hold commas, quotes and new lines. */
export const parseCsv = (text) => {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const src = String(text).replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x !== "")) rows.push(row);
  return rows;
};

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

/** Hevy writes "4 Dec 2026, 18:30"; older files "2026-12-04 18:30:00". Read as local time. */
export const parseHevyDate = (s) => {
  const t = String(s ?? "").trim();
  let m = t.match(/^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4}),?\s+(\d{1,2}):(\d{2})/);
  if (m && MONTHS[m[2].toLowerCase()] != null) return new Date(+m[3], MONTHS[m[2].toLowerCase()], +m[1], +m[4], +m[5]);
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? null : d;
};

const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const num = (v) => {
  const n = parseFloat(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** "Bench Press (Barbell)" → words to look for in Selena's library. */
const searchWords = (title) => {
  const m = title.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  const base = (m ? `${m[2]} ${m[1]}` : title).replace(/[-–]/g, " ");
  return base.replace(/\b(machine|cable|barbell|dumbbell|smith|band|bodyweight|kettlebell)s?\b/gi, (w) => w.toLowerCase());
};

/** Find a library exercise for a Hevy name, or make one of her own. */
const matchExercise = (title, custom, made) => {
  const known = [...custom, ...made].find((c) => c.name.toLowerCase() === title.toLowerCase());
  if (known) return { ex: known, fresh: false };
  const hit = findExercises({ query: searchWords(title), limit: 1 })[0];
  if (hit) return { ex: hit, fresh: false };
  const m = title.match(/\(([^)]+)\)/);
  const eq = m ? { barbell: "barbell", dumbbell: "dumbbell", cable: "cable", machine: "machine", kettlebell: "kettlebells", bodyweight: "body only", band: "bands", "smith machine": "smith machine" }[m[1].toLowerCase()] ?? "other" : "other";
  return { ex: customExercise({ id: `hevy:${slug(title)}`, name: title, eq }), fresh: true };
};

const KIND = { warmup: "warmup", normal: "normal", failure: "failure", dropset: "drop", drop: "drop" };

/**
 * Turn the CSV text into workouts. Returns { workouts, exercises (new ones of
 * her own), skipped (rows that couldn't be read) }.
 */
export const workoutsFromHevy = (text, custom = []) => {
  const [head, ...rows] = parseCsv(text);
  if (!head) return { workouts: [], exercises: [], skipped: 0 };
  const col = Object.fromEntries(head.map((h, i) => [h.trim().toLowerCase(), i]));
  if (col.title == null || col.start_time == null || col.exercise_title == null) throw new Error("not-hevy");
  const get = (r, k) => (col[k] == null ? "" : (r[col[k]] ?? "").trim());

  const byWorkout = new Map();
  const made = [];
  let skipped = 0;
  for (const r of rows) {
    const start = parseHevyDate(get(r, "start_time"));
    const title = get(r, "exercise_title");
    if (!start || !title) {
      skipped++;
      continue;
    }
    const key = `${get(r, "start_time")}|${get(r, "title")}`;
    if (!byWorkout.has(key)) {
      const end = parseHevyDate(get(r, "end_time"));
      byWorkout.set(key, {
        id: `hevy:${start.getTime()}`,
        name: get(r, "title") || "Workout",
        routineId: null,
        kind: "strength",
        startedAt: start.getTime(),
        endedAt: end && end > start ? end.getTime() : start.getTime() + 60 * 60000,
        date: dayKey(start),
        note: get(r, "description"),
        source: "hevy",
        exercises: [],
      });
    }
    const w = byWorkout.get(key);
    let entry = w.exercises[w.exercises.length - 1];
    if (!entry || entry.hevyTitle !== title) {
      const { ex, fresh } = matchExercise(title, custom, made);
      if (fresh) made.push(ex);
      const seconds = num(get(r, "duration_seconds"));
      const kg = num(get(r, "weight_kg"));
      entry = { id: ex.id, hevyTitle: title, type: kg == null && seconds ? "duration" : kg == null ? "reps" : "weight", rest: 90, note: get(r, "exercise_notes") || undefined, sets: [] };
      w.exercises.push(entry);
    }
    const kind = KIND[get(r, "set_type").toLowerCase()] ?? "normal";
    const kg = num(get(r, "weight_kg"));
    const reps = num(get(r, "reps"));
    const seconds = num(get(r, "duration_seconds"));
    entry.sets.push({
      kg: kg != null ? String(kg) : "",
      reps: reps != null ? String(Math.round(reps)) : "",
      seconds: seconds != null ? String(Math.round(seconds)) : "",
      breaths: "",
      done: true,
      warmup: kind === "warmup",
      kind,
      ...(num(get(r, "rpe")) != null ? { rpe: num(get(r, "rpe")) } : {}),
    });
  }
  const workouts = [...byWorkout.values()].map((w) => ({ ...w, exercises: w.exercises.map(({ hevyTitle: _t, ...e }) => e) }));
  return { workouts, exercises: made, skipped };
};
