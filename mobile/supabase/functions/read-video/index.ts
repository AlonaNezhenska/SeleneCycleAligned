// READ VIDEO — watches a public YouTube workout video with Gemini and says
// what kind of workout it is, how many minutes are actual movement, and
// how hard it is. Runs on Supabase so the Gemini key stays on the server:
// the app sends only the video link, and nothing about the person.
//
// Secrets (set with `supabase secrets set`, never in the app):
//   GEMINI_API_KEY  the key from Google AI Studio
//   GEMINI_MODEL    optional; defaults to gemini-3.5-flash-lite

const KINDS = [
  "walk", "incline", "hike", "run", "stairs", "elliptical", "rowing", "cycling", "spin", "swim",
  "strength", "hiit", "boxing", "jumprope", "dance", "pilates", "barre", "tennis", "climbing",
  "yoga", "poweryoga", "stretch", "meditation", "other",
];
const INTENSITIES = ["easy", "moderate", "hard"];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

/** Only a real YouTube video id is passed on; anything else is refused. */
const youTubeId = (url: string): string | null => {
  const m = String(url).match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
};

const PROMPT = `You are looking at a workout video. Reply with JSON only, no other text:
{"kind": one of ${JSON.stringify(KINDS)},
 "minutes": whole minutes of actual exercise (leave out intro, talking and ads),
 "intensity": one of ${JSON.stringify(INTENSITIES)},
 "summary": one short sentence saying what the workout is}
Pick the closest kind. Judge intensity from the movements and pace you see, not from the title.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);

  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return json({ error: "Video reading is not set up yet" }, 503);
  const model = Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash-lite";

  let url = "";
  try {
    url = (await req.json())?.url ?? "";
  } catch {
    return json({ error: "Send a YouTube link" }, 400);
  }
  const id = youTubeId(url);
  if (!id) return json({ error: "That isn't a YouTube video link" }, 400);

  // when one model is busy (503) or not offered, the next one is tried
  const models = [...new Set([model, "gemini-4-hydrogen", "gemini-3.5-flash"])];
  let data: any = null;
  const failures: string[] = [];
  for (const m of models) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: PROMPT }, { file_data: { file_uri: `https://www.youtube.com/watch?v=${id}` } }] }],
        generationConfig: { responseMimeType: "application/json" },
      }),
    });
    if (res.ok) {
      data = await res.json();
      break;
    }
    const why = await res.json().catch(() => null);
    failures.push(`${m}: ${res.status} ${why?.error?.message ?? ""}`.trim());
  }
  if (!data) {
    // private, unlisted or too-long videos land here; the app falls back to the title
    return json({ error: "The video couldn't be read", details: failures }, 502);
  }

  const text = (data?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
  let out: Record<string, unknown>;
  try {
    out = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return json({ error: "The answer wasn't readable" }, 502);
  }

  // only values the app understands go back
  const minutes = Math.round(Number(out.minutes));
  return json({
    kind: KINDS.includes(String(out.kind)) ? String(out.kind) : null,
    minutes: minutes > 0 && minutes <= 300 ? minutes : null,
    intensity: INTENSITIES.includes(String(out.intensity)) ? String(out.intensity) : null,
    summary: typeof out.summary === "string" ? out.summary.slice(0, 160) : null,
  });
});
