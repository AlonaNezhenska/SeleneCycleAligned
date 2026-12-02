# Turning on online backup

Selena works fully without this. These steps switch on the optional
sign-in and backup.

1. Create a free project at https://supabase.com (choose an EU region if
   your users are in Europe).
2. In the dashboard, open **SQL Editor → New query**, paste
   `migrations/0001_selena_backups.sql` and press **Run**.
3. Open **Authentication → Email Templates → Magic Link** and make sure the
   email shows the one-time code: include `{{ .Token }}` in the message.
4. Open **Project Settings → API** and copy the project URL and the
   publishable (anon) key into `mobile/.env.local`, using `.env.example`
   as the template.
5. Restart the app: `npx expo start --clear`.

The app never receives a database password or service-role key, and the
baseline photo is never uploaded.

# Turning on video reading (optional)

When a YouTube link is pasted into "Add an activity", Selena can have the
video watched to fill in the activity, minutes and intensity. Only the link
leaves the phone. Without these steps Selena reads the video's title instead.

1. Create a Gemini API key at https://aistudio.google.com (Get API key).
2. In the Supabase dashboard open **Edge Functions → Secrets** (or
   **Project Settings → Edge Functions**) and add a secret named
   `GEMINI_API_KEY` with the key as its value. Optional: `GEMINI_MODEL`
   to use a different model than `gemini-3.5-flash-lite`.
3. From the `mobile` folder, sign in and deploy the function
   (`<project-ref>` is the part of your Supabase URL before `.supabase.co`):

       npx supabase login
       npx supabase functions deploy read-video --project-ref <project-ref> --no-verify-jwt

The key lives only in Supabase; it is never in the app or in this repository.
