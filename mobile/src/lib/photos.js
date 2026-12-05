import { Directory, File, Paths } from "expo-file-system";

/* ---------------------------------------------------------------
   PROGRESS PHOTOS — kept in the app's own storage on this phone.

   A picked or taken photo starts in a temporary folder the phone may
   clear, so it is copied somewhere permanent first. Photos are never
   uploaded and never part of a backup.
   --------------------------------------------------------------- */

const FOLDER = "progress-photos";

/** Copy a photo into permanent storage; the original uri if that is not possible (web). */
export const keepPhoto = async (uri) => {
  try {
    const dir = new Directory(Paths.document, FOLDER);
    dir.create({ intermediates: true, idempotent: true });
    const dest = new File(dir, `${Date.now()}.jpg`);
    await new File(uri).copy(dest);
    return dest.uri;
  } catch {
    return uri;
  }
};

/**
 * The phone may move the app's storage folder (after an update, or in Expo
 * Go), so a saved address can go stale. Rebuild it from today's folder.
 */
export const photoUri = (uri) => {
  if (!uri || typeof uri !== "string") return uri;
  const at = uri.indexOf(`/${FOLDER}/`);
  if (at < 0) return uri;
  try {
    return new File(new Directory(Paths.document, FOLDER), uri.slice(at + FOLDER.length + 2)).uri;
  } catch {
    return uri;
  }
};

/** Delete a kept photo; nothing happens if it is already gone. */
export const forgetPhoto = (uri) => {
  try {
    if (uri?.includes(FOLDER)) new File(photoUri(uri)).delete();
  } catch {
    /* already gone */
  }
};
