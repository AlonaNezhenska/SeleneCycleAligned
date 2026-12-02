import { supabase } from "./supabase";

/* ---------------------------------------------------------------
   WATCH A VIDEO — asks Selena's server function to watch a YouTube
   workout and say its kind, minutes of real movement and intensity.
   Only the link is sent. Returns null when the server isn't set up,
   the video can't be read (private, unlisted) or it takes too long;
   the title's guess then stands.
   --------------------------------------------------------------- */

const TIMEOUT_MS = 60000;

export const watchVideo = async (url, client = supabase) => {
  if (!client || !url) return null;
  try {
    const call = client.functions.invoke("read-video", { body: { url } });
    const late = new Promise((resolve) => setTimeout(() => resolve({ data: null, error: "timeout" }), TIMEOUT_MS));
    const { data, error } = await Promise.race([call, late]);
    if (error || !data || data.error) return null;
    if (!data.kind && !data.minutes && !data.intensity) return null;
    return { kind: data.kind ?? null, minutes: data.minutes ?? null, intensity: data.intensity ?? null, summary: data.summary ?? null };
  } catch {
    return null;
  }
};
