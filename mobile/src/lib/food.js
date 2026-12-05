import { EVERYDAY_FOODS, EVERYDAY } from "../content/foods";

/* ---------------------------------------------------------------
   FOOD — the arithmetic behind the diary. Pure functions only.

   A food carries its values per 100 g and, when it has one, an everyday
   portion. A diary entry keeps a copy of the food it came from plus how
   much was eaten, so editing a food later never rewrites the past.
   Quick adds and recipe portions carry fixed values instead.
   --------------------------------------------------------------- */

export const MEALS = [
  { key: "breakfast", label: "Breakfast", share: 0.25 },
  { key: "lunch", label: "Lunch", share: 0.35 },
  { key: "dinner", label: "Dinner", share: 0.3 },
  { key: "snacks", label: "Snacks", share: 0.1 },
];
export const MEAL = Object.fromEntries(MEALS.map((m) => [m.key, m]));

/** A steady everyday goal; the user can change any of it. */
export const DEFAULT_GOAL = { kcal: 1850, protein: 110, carbs: 215, fat: 62 };
export const MACROS = [
  { key: "carbs", label: "Carbs" },
  { key: "protein", label: "Protein" },
  { key: "fat", label: "Fat" },
];

const ZERO = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
const round1 = (n) => Math.round(n * 10) / 10;

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** Values for an amount of a food, in grams. */
export const scale = (per100, grams) => ({
  kcal: Math.round(((per100?.kcal ?? 0) * grams) / 100),
  protein: round1(((per100?.protein ?? 0) * grams) / 100),
  carbs: round1(((per100?.carbs ?? 0) * grams) / 100),
  fat: round1(((per100?.fat ?? 0) * grams) / 100),
});

/** What one diary entry adds up to. */
export const nutrientsOf = (entry) => {
  if (entry.fixed) {
    const n = entry.portions ?? 1;
    return {
      kcal: Math.round(entry.fixed.kcal * n),
      protein: round1((entry.fixed.protein ?? 0) * n),
      carbs: round1((entry.fixed.carbs ?? 0) * n),
      fat: round1((entry.fixed.fat ?? 0) * n),
    };
  }
  return scale(entry.food?.per100, entry.grams ?? 0);
};

export const sum = (list) =>
  list.reduce(
    (t, n) => ({ kcal: t.kcal + n.kcal, protein: round1(t.protein + n.protein), carbs: round1(t.carbs + n.carbs), fat: round1(t.fat + n.fat) }),
    { ...ZERO }
  );

export const entriesOf = (day) => day?.food?.entries ?? [];
export const mealEntries = (day, meal) => entriesOf(day).filter((e) => e.meal === meal);
export const dayTotals = (day) => sum(entriesOf(day).map(nutrientsOf));
export const mealTotals = (day, meal) => sum(mealEntries(day, meal).map(nutrientsOf));

/** The usual amount to add with one tap: last time's amount, else its portion, else 100 g. */
export const defaultGrams = (food, recent = []) => recent.find((r) => r.id === food.id)?.lastGrams ?? food.serving?.grams ?? 100;

/** How an amount reads: "1 slice (36 g)", "2 slices (72 g)" or "150 g". */
export const amountLabel = (food, grams) => {
  const s = food?.serving;
  if (s && s.grams > 0) {
    const n = grams / s.grams;
    // a label from a packet may already carry its weight, e.g. "2 biscuits (38 g)"
    if (Math.abs(n - 1) < 0.01 && /\d\s*g\b/i.test(s.label)) return s.label;
    if (Math.abs(n - Math.round(n)) < 0.01 && Math.round(n) === 1) return `${s.label} (${grams} g)`;
    if (Math.abs(n * 2 - Math.round(n * 2)) < 0.01) return `${n} × ${s.label} (${grams} g)`;
  }
  return `${grams} g`;
};

/** A diary entry for a food and an amount in grams. */
export const foodEntry = (meal, food, grams) => ({
  id: newId(),
  meal,
  name: food.name,
  brand: food.brand ?? null,
  food: { id: food.id, name: food.name, brand: food.brand ?? null, per100: food.per100, serving: food.serving ?? null, source: food.source },
  grams,
});

/** A diary entry with values typed straight in. */
export const quickEntry = (meal, { name, kcal, protein = 0, carbs = 0, fat = 0 }) => ({
  id: newId(),
  meal,
  name: name?.trim() || "Quick add",
  fixed: { kcal: Number(kcal) || 0, protein: Number(protein) || 0, carbs: Number(carbs) || 0, fat: Number(fat) || 0 },
  portions: 1,
});

/* ---- recipes and saved meals ---- */

/** Everything a list of { food, grams } adds up to. */
export const itemsTotal = (items = []) => sum(items.map((i) => scale(i.food.per100, i.grams)));

/** One serving of a recipe. */
export const perServing = (recipe) => {
  const t = itemsTotal(recipe.items);
  const n = Math.max(1, recipe.servings ?? 1);
  return { kcal: Math.round(t.kcal / n), protein: round1(t.protein / n), carbs: round1(t.carbs / n), fat: round1(t.fat / n) };
};

export const recipeEntry = (meal, recipe, portions = 1) => ({
  id: newId(),
  meal,
  name: recipe.name,
  recipeId: recipe.id,
  fixed: perServing(recipe),
  portions,
});

/** A saved meal goes in as one entry per food, so each stays editable. */
/** A saved meal's foods as diary entries; `share` takes part of it (½, ¼…), each food scaled alike. */
export const savedMealEntries = (meal, saved, share = 1) => saved.items.map((i) => foodEntry(meal, i.food, Math.max(1, Math.round(i.grams * share))));
/** How much a saved meal weighs altogether, in grams. */
export const mealWeight = (saved) => saved.items.reduce((g, i) => g + (Number(i.grams) || 0), 0);

/* ---- the user's own library ---- */

export const emptyLibrary = () => ({ foods: [], meals: [], recipes: [], recent: [], searches: [], favorites: [] });

/** Remember what was just eaten, newest first, at most 40 foods. */
export const remember = (recent = [], food, grams) => {
  const uses = (recent.find((r) => r.id === food.id)?.uses ?? 0) + 1;
  return [{ ...food, lastGrams: grams, uses }, ...recent.filter((r) => r.id !== food.id)].slice(0, 40);
};

/** The foods eaten most often first; ties stay newest first. */
export const byFrequency = (recent = []) => [...recent].sort((a, b) => (b.uses ?? 1) - (a.uses ?? 1));

/** Remember what was typed into search, newest first, at most 12. */
export const rememberSearch = (searches = [], query) => {
  const q = query.trim();
  if (q.length < 2) return searches;
  return [q, ...searches.filter((s) => s.toLowerCase() !== q.toLowerCase())].slice(0, 12);
};

/** A star on a food, or off it again. */
export const toggleFavorite = (favorites = [], food) => (favorites.some((f) => f.id === food.id) ? favorites.filter((f) => f.id !== food.id) : [food, ...favorites]);

/* ---- amounts and facts for one food ---- */

/** The ways a food can be measured: its portion first, then grams. */
export const unitsFor = (food) => {
  if (food?.servingsOnly) return [{ key: "serving", label: "Serving", grams: 100 }];
  const grams = { key: "g", label: "Gram", grams: 1 };
  const s = food?.serving;
  if (!(s?.grams > 0)) return [grams];
  const label = /\d\s*(g|ml)\b/i.test(s.label) ? s.label : `${s.label} (${s.grams} g)`;
  return [{ key: "portion", label, grams: s.grams }, grams];
};

const ONE_DP = (n) => Math.round(n * 10) / 10;

/** What an amount of a food holds, as label and value rows; only what is known. */
export const nutritionFacts = (food, grams) => {
  const n = scale(food.per100, grams);
  const more = food.more ?? {};
  const of = (key) => (more[key] == null ? null : ONE_DP((more[key] * grams) / 100));
  return [
    { label: "Calories", value: n.kcal, unit: "kcal", main: true },
    { label: "Protein", value: n.protein, unit: "g", main: true },
    { label: "Carbs", value: n.carbs, unit: "g", main: true },
    { label: "Fibre", value: of("fibre"), unit: "g" },
    { label: "of which Sugars", value: of("sugars"), unit: "g" },
    { label: "Fat", value: n.fat, unit: "g", main: true },
    { label: "of which Saturates", value: of("saturates"), unit: "g" },
    { label: "Salt", value: of("salt"), unit: "g" },
  ].filter((r) => r.value != null);
};

/* ---- search across what is on the phone ---- */

/** Names that start with what was typed come first; the rest keep their order. */
export const rankByQuery = (foods, query) => {
  // spaces and capitals don't count: "kit kat" ranks "KitKat" first
  const q = norm(query).replace(/ /g, "");
  const rank = (f) => {
    const name = norm(f.name).replace(/ /g, "");
    return name === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2 : 3;
  };
  return [...foods].sort((x, y) => rank(x) - rank(y));
};

/** Lower case, no accents, punctuation as spaces: "Kit-Kat®" reads as "kit kat". */
export const norm = (s) =>
  (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** How many typos a word of this length may have and still match. */
export const typosAllowed = (word) => (word.length >= 8 ? 2 : word.length >= 4 ? 1 : 0);

/** Edit distance between two words, giving up once it passes `max`. */
const within = (a, b, max) => {
  if (Math.abs(a.length - b.length) > max) return false;
  let before = null;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // two letters swapped ("kitkta") is one typo, not two
      if (before && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], before[j - 2] + 1);
      best = Math.min(best, cur[j]);
    }
    if (best > max) return false;
    before = prev;
    prev = cur;
  }
  return prev[b.length] <= max;
};

/**
 * Every word of the query is found in the name, brand or other names,
 * forgiving what people type: capitals, spaces ("kit kat" / "kitkat"),
 * and a typo or two ("kitcat").
 */
export const matches = (item, query) => {
  const hay = norm(`${item.name} ${item.brand ?? ""} ${item.aka ?? ""}`);
  const q = norm(query);
  if (!q) return true;
  const solid = hay.replace(/ /g, "");
  // the whole query with its spaces taken out: "kit kat" finds "KitKat"
  if (solid.includes(q.replace(/ /g, ""))) return true;
  const words = hay.split(" ");
  // single words and neighbouring pairs, so "kitkat" also finds "Kit Kat"
  const pieces = [...words, ...words.slice(1).map((w, i) => words[i] + w)];
  return q.split(" ").every((w) => {
    if (hay.includes(w) || solid.includes(w)) return true;
    const max = typosAllowed(w);
    // a typed word can be the start of a longer one ("choc" in "chocolate")
    return max > 0 && pieces.some((p) => within(w, p, max) || (p.length > w.length && within(w, p.slice(0, w.length), max)));
  });
};

/** Foods on the phone for a query: the user's own first, then everyday foods. */
export const searchLocal = (query, library = emptyLibrary()) => {
  const q = query.trim();
  const mine = [...library.foods, ...library.recent];
  const seen = new Set();
  const uniq = (list) => list.filter((f) => !seen.has(f.id) && seen.add(f.id));
  if (!q) return { foods: uniq(mine), meals: library.meals, recipes: library.recipes, everyday: [] };
  return {
    foods: uniq(mine.filter((f) => matches(f, q))),
    meals: library.meals.filter((m) => matches(m, q)),
    recipes: library.recipes.filter((r) => matches(r, q)),
    everyday: uniq(EVERYDAY_FOODS.filter((f) => matches(f, q))),
  };
};

export { EVERYDAY };

/* ---- gentle words instead of numbers ---- */

/** How full a bar is, as words, for when numbers are hidden. */
export const fullnessWord = (value, goal) => {
  const r = goal > 0 ? value / goal : 0;
  if (r <= 0) return "Not started";
  if (r < 0.35) return "Just started";
  if (r < 0.7) return "On your way";
  if (r < 0.9) return "Nearly there";
  return "Well fed";
};

/** Share of a goal, capped so a bar never runs past its end. */
export const share = (value, goal) => (goal > 0 ? Math.min(1, Math.max(0, value / goal)) : 0);
