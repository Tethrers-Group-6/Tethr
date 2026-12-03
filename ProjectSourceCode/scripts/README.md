# Google Calendar sync: setup and check

Tethr copies every new event to ONE private Google calendar owned by one Google account (`src/services/gcal.js`).
The app signs in as that account with a refresh token. Nothing here is needed to run the app: with no `GOOGLE_*`
settings, events still save and the page says "Not synced to Google Calendar yet".

## One-time setup

1. **Pick the owner account.** Use a personal Gmail made for the project, not a CU account (a school Google admin can
   block apps from signing in).
2. **Make the calendar.** In Google Calendar (signed in as that account): Other calendars > + > Create new calendar,
   named "Tethr Events". Do not share it. Open its settings > Integrate calendar and copy the **Calendar ID**
   (it ends in `@group.calendar.google.com`).
3. **Google Cloud project.** At console.cloud.google.com create a project, then APIs & Services > Library > turn on
   **Google Calendar API**.
4. **Consent screen.** APIs & Services > OAuth consent screen (Google Auth Platform): user type **External**, any app
   name, your email as support email. Add the scope `.../auth/calendar.events`. Under Test users (Audience) add the
   owner account's email.
5. **Credentials.** APIs & Services > Credentials > Create credentials > OAuth client ID > application type
   **Desktop app**. Copy the client ID and client secret.
6. **Put these in `.env`** (never commit it; `.env` is already in `.gitignore`):
   ```
   GOOGLE_CLIENT_ID=...apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=...
   GOOGLE_CALENDAR_ID=...@group.calendar.google.com
   CALENDAR_TIMEZONE=America/Denver
   ```
7. **Install the package** (once, then commit `package.json` and `package-lock.json`): `npm install googleapis`
8. **Get the refresh token:** `node scripts/google-refresh-token.js`, open the address it prints, sign in as the owner
   account and approve. Copy the `GOOGLE_REFRESH_TOKEN=...` line it prints into `.env`.
9. **Check it:** `node scripts/google-sync-check.js` creates a test event and deletes it. Add `--keep` to leave it so you
   can see it in Google Calendar.
10. **Restart the app so it reads `.env`:** `docker compose up -d --force-recreate web`. The startup log should say
    `Google Calendar sync: on`.

## Try it in the app

Log in, create an event from the Events page, and open it: it should say "Synced to Google Calendar", and it appears in
the Tethr calendar as `[Group name] Event name`. In the database, `events.google_calendar_id` now holds the Google id.
Events created before sync was on (like the ones in `insert.sql`) stay "Not synced".

## If something goes wrong

The app and both scripts print one sentence about what to fix. Common ones:

| Message | Fix |
|---|---|
| invalid_grant | The refresh token expired or was revoked. Apps in Testing mode only get 7-day tokens: run step 8 again, or publish the app on the consent screen first (then run step 8 again). |
| Calendar not found (404) | Wrong `GOOGLE_CALENDAR_ID`, or the owner account cannot edit that calendar. |
| Google Calendar API is not enabled | Step 3. |
| redirect_uri_mismatch / access_denied | The client must be a Desktop app (step 5), and the account must be listed as a test user (step 4). |
| No refresh token returned | Remove the app at myaccount.google.com/permissions and run step 8 again. |
| Could not reach Google | The machine or container has no internet. |
| Startup log says sync is off | The `GOOGLE_*` lines are missing from `.env`, or the container was not recreated (step 10). |

Keep `GOOGLE_CLIENT_SECRET` and `GOOGLE_REFRESH_TOKEN` private: share them with teammates in a private message, not in git
or a group channel. Anyone with them can add and delete events on that calendar.