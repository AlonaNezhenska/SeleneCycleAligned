import { Platform } from "react-native";
import { norm, typosAllowed } from "./food";

/* ---------------------------------------------------------------
   OPEN FOOD FACTS — the free, open database of packaged foods.

   Only a barcode or the words typed into search are sent. What was
   eaten, and when, never leaves the phone. Search asks for the UK
   (cc=uk), so British products come first. The service asks apps to
   name themselves and to keep searches gentle, so search waits for a
   pause in typing.
   --------------------------------------------------------------- */

// Phones name the app as the service asks; a browser may not set this
// header, and trying would block the request.
const HEADERS = Platform.OS === "web" ? {} : { "User-Agent": "Selena/1.0 (cycle-aligned wellness app)" };
const FIELDS = "code,product_name,product_name_en,generic_name,brands,nutriments,serving_size,serving_quantity";
const TIMEOUT = 9000;
/** Products already read this session, by barcode. */
const KNOWN = new Map();

const num = (v) => {
  const n = typeof v === "string" ? parseFloat(v.replace(",", ".")) : v;
  return Number.isFinite(n) ? n : null;
};

/** A product as a Selena food, or null when it has no usable energy value. */
export const fromOff = (p) => {
  if (!p) return null;
  const n = p.nutriments ?? {};
  const kcal = num(n["energy-kcal_100g"]) ?? (num(n.energy_100g) != null ? num(n.energy_100g) / 4.184 : null);
  const name = (p.product_name_en || p.product_name || p.generic_name || "").trim();
  if (kcal == null || !name) return null;
  const grams = num(p.serving_quantity);
  const more = Object.fromEntries(
    [
      ["fibre", n.fiber_100g],
      ["sugars", n.sugars_100g],
      ["saturates", n["saturated-fat_100g"]],
      ["salt", n.salt_100g],
    ]
      .map(([key, v]) => [key, num(v)])
      .filter(([, v]) => v != null)
  );
  return {
    id: `off:${p.code}`,
    barcode: p.code,
    name,
    // the search service lists brands, the product API joins them with commas
    brand: (Array.isArray(p.brands) ? p.brands[0] ?? "" : (p.brands ?? "").split(",")[0]).replace(/^[a-z]{2}:/, "").trim() || null,
    source: "off",
    per100: {
      kcal: Math.round(kcal),
      protein: num(n.proteins_100g) ?? 0,
      carbs: num(n.carbohydrates_100g) ?? 0,
      fat: num(n.fat_100g) ?? 0,
    },
    serving: grams && grams > 0 ? { label: p.serving_size?.trim() || "1 serving", grams: Math.round(grams) } : null,
    ...(Object.keys(more).length ? { more } : {}),
  };
};

const get = async (url, fetchImpl) => {
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT) : null;
  try {
    const res = await fetchImpl(url, { headers: HEADERS, signal: ctrl?.signal });
    if (!res.ok) throw new Error(`Open Food Facts ${res.status}`);
    return await res.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
};

/** The product behind a barcode, or null if it is not in the database. */
export const lookupBarcode = async (code, fetchImpl = fetch) => {
  const clean = String(code).replace(/\D/g, "");
  if (!clean) return null;
  const json = await get(`https://world.openfoodfacts.org/api/v2/product/${clean}?fields=${FIELDS}`, fetchImpl);
  return json?.status === 1 ? fromOff(json.product) : null;
};

/** Products matching the words, sold in the UK. Uses Open Food Facts'
 *  search service; the old search page now turns apps away. */
export const searchProducts = async (query, fetchImpl = fetch) => {
  // capitals, accents and punctuation go, so nothing is read as search syntax
  const q = norm(query);
  if (q.length < 2) return [];
  // each word may be a typo or two off ("kitcat~1" finds KitKat); with spaces,
  // the joined-up spelling is searched too ("kit kat" also finds "kitkat")
  const fuzzy = (words) => words.map((w) => (typosAllowed(w) ? `${w}~${typosAllowed(w)}` : w)).join(" ");
  const words = q.split(" ");
  const queries = [fuzzy(words), ...(words.length > 1 ? [fuzzy([words.join("")])] : [])];
  const search = (terms) => get(`https://search.openfoodfacts.org/search?page_size=24&langs=en&fields=${FIELDS}&q=${encodeURIComponent(terms)}`, fetchImpl);
  const one = async (terms) => {
    try {
      return await search(`${terms} countries:"en:united-kingdom"`);
    } catch (e) {
      // the service renamed its country field once (countries_tags → countries);
      // if it changes again, search everywhere rather than not at all
      if (!/ 400$/.test(String(e?.message))) throw e;
      return search(terms);
    }
  };
  const answers = await Promise.allSettled(queries.map(one));
  if (answers.every((a) => a.status === "rejected")) throw answers[0].reason;
  const seen = new Set();
  const hits = answers
    .flatMap((a) => (a.status === "fulfilled" ? a.value?.hits ?? a.value?.products ?? [] : []))
    .filter((h) => h?.code && !seen.has(h.code) && seen.add(h.code))
    .slice(0, 24);
  // the search service stopped returning nutrition: when a hit has none, its
  // numbers are fetched from the product itself, a dozen at a time
  // the database allows about 100 product reads a minute: the top 8, two at a
  // time, and each product remembered so the next search doesn't ask again
  const needs = hits.filter((h) => !h.nutriments && !KNOWN.has(h.code)).slice(0, 8);
  for (let i = 0; i < needs.length; i += 2) {
    await Promise.all(
      needs.slice(i, i + 2).map((h) =>
        get(`https://world.openfoodfacts.org/api/v2/product/${h.code}?fields=${FIELDS}`, fetchImpl)
          .then((r) => r?.status === 1 && KNOWN.set(h.code, { ...r.product, code: h.code }))
          .catch(() => null)
      )
    );
  }
  return hits
    .map((h) => (h.nutriments ? h : KNOWN.get(h.code)))
    .map(fromOff)
    .filter(Boolean);
};
