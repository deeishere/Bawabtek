# Turning on name + PIN sync

The code is already in the site. Sync stays off (the site saves in the browser
only, as before) until the two values in `sync.js` are filled in.

## 1. Create the database (about 5 minutes, free)

1. Go to <https://supabase.com>, sign up, and create a **New project**.
   Any name works; pick the region closest to Saudi Arabia (e.g. Frankfurt or
   Mumbai). Save the database password it asks for somewhere safe — the
   website never uses it.
2. In the project, open **SQL Editor → New query**, paste the whole of
   [`supabase/setup.sql`](supabase/setup.sql), and press **Run**.
   It should finish with "Success. No rows returned".

## 2. Connect the site

1. In Supabase open **Project Settings → API** (or the **Connect** button) and
   copy two things:
   - the **Project URL** — looks like `https://abcdefgh.supabase.co`
   - the **publishable** key (older projects call it the **anon public** key)
2. Put them in the first lines of [`sync.js`](sync.js):

   ```js
   const SYNC_URL='https://abcdefgh.supabase.co';
   const SYNC_KEY='sb_publishable_…';
   ```

3. Commit and push. GitHub Pages updates the live site in about a minute.

Never paste the **secret** / **service_role** key into the site — that one
bypasses all protection. The publishable key is designed to be public.

## How it behaves

- **New visitor:** chooses a name and a 6–8 digit PIN → "Create account".
- **Another phone:** types the same name and PIN → "I already have an account — Sign in".
- **Existing visitor (already has a name):** "Sync my devices" next to their
  name creates the account and uploads the notes already on that device.
- Changes save to the account about a second after each edit, and each device
  picks up the others' changes when the page is opened or brought back to the
  front. If two devices edit at once, the newer edit wins per company.
- "Use on this device only" keeps the old no-account behaviour.
- Names are the login id, so each name can be used by one account
  (upper/lower case doesn't matter).

## Limits worth knowing

- There is **no PIN reset**. A forgotten PIN can only be fixed by you, in
  Supabase → Table Editor → `sync_accounts` (delete the row so the person can
  create the account again; a device that is still signed in keeps its notes
  and can re-create it).
- Five wrong PINs lock PIN sign-in for that name for 15 minutes. Devices that
  are already signed in keep working during a lock.
- Supabase pauses free projects after about a week with no activity; open the
  dashboard and press "Restore" if sync ever stops for everyone.
