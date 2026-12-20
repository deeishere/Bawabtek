# Username + PIN sync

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

## Updating the database later

When `supabase/setup.sql` changes, paste the whole file into the SQL Editor and
run it again. It upgrades in place: accounts and notes are kept.

## How it behaves

Each account has three things:

- **Name** — what the page calls the person ("Welcome back, Doaa"). Anyone can
  use any name, and it can be changed later.
- **Username** — the login id. Unique, 3–20 English letters or numbers (dots,
  dashes, underscores allowed), upper/lower case doesn't matter.
- **PIN** — 6 to 8 digits.

- **New visitor:** fills in all three → "Create account", then is shown a
  **recovery code** once.
- **Another phone:** "I already have an account — Sign in" with username + PIN.
- **Existing visitor (already has a name):** "Sync my devices" next to their
  name creates the account and uploads the notes already on that device.
- **Account** (next to the name when signed in): change name, change PIN, get
  a new recovery code, sign out, delete account.
- Changes save to the account about a second after each edit, and each device
  picks up the others' changes when the page is opened or brought back to the
  front. If two devices edit at once, the newer edit wins per company.
- An account is optional. "Continue without an account" closes the welcome card
  (with or without a name) and it is not shown again; notes then stay in that
  browser only. "Sign in" and "Create account" stay available next to the
  greeting at the top of the page.

## Forgotten PIN

1. **A device is still signed in:** Account → Change PIN. No old PIN needed.
2. **No device is signed in:** Sign in → "Forgot your PIN?" → username +
   recovery code + new PIN. This signs out every other device and shows a new
   recovery code (each code works once).
3. **No device and no recovery code:** only you can help, in Supabase → Table
   Editor → `sync_accounts`: delete that person's row so they can create the
   account again. Their synced notes are lost unless they have a backup file.

Accounts created before recovery codes existed have none until the person
opens Account → Get a new recovery code. Those older accounts sign in by typing
their old name in the username box.

## Limits worth knowing

- Five wrong PINs or recovery codes lock sign-in for that username for 15
  minutes. Devices that are already signed in keep working during a lock.
- Anyone holding a signed-in phone can change the PIN from it.
- Supabase pauses free projects after about a week with no activity; open the
  dashboard and press "Restore" if sync ever stops for everyone.
