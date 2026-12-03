// Google Calendar wrapper. One private, app-owned calendar mirrors Tethr events.
// The Google client is injected, so tests never touch the network.

function buildBody(e, timeZone) {
  return {
    summary: '[' + e.circle + '] ' + e.title,
    location: e.location || undefined,
    start: { dateTime: e.date + 'T' + e.startTime + ':00', timeZone },
    end: { dateTime: e.date + 'T' + e.endTime + ':00', timeZone },
    extendedProperties: {
      private: { tethrEventId: String(e.id), tethrCircleId: String(e.circleId) },
    },
  };
}

function createGcal({ calendar, calendarId, timeZone = 'America/Denver' }) {
  return {
    async createEvent(e) {
      const res = await calendar.events.insert({ calendarId, requestBody: buildBody(e, timeZone) });
      return res.data.id;
    },
    async updateEvent(googleEventId, e) {
      await calendar.events.update({
        calendarId, eventId: googleEventId, requestBody: buildBody(e, timeZone),
      });
    },
    async deleteEvent(googleEventId) {
      await calendar.events.delete({ calendarId, eventId: googleEventId });
    },
  };
}

// The scope the app needs: create, change and delete events (see the Calendar API reference, events.insert).
const SCOPE = 'https://www.googleapis.com/auth/calendar.events';

// Turns a Google error into one sentence saying what to fix.
function describeGoogleError(err) {
  const data = err && err.response && err.response.data;
  const status = Number((err && err.code) || (err && err.response && err.response.status)) || 0;
  const text = [err && err.message, data && JSON.stringify(data)].filter(Boolean).join(' ');
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|ECONNRESET/.test(text)) {
    return 'Could not reach Google (network problem). Check the internet connection of the machine or container running the app, then try again.';
  }
  if (/invalid_grant/.test(text)) {
    return 'Google rejected the refresh token (invalid_grant): it was revoked or has expired. Tokens from an app in Testing mode last 7 days. Run scripts/google-refresh-token.js again and update GOOGLE_REFRESH_TOKEN.';
  }
  if (/invalid_client|unauthorized_client/.test(text) || status === 401) {
    return 'Google rejected the app credentials. Check GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (and that the refresh token came from the same client).';
  }
  if (/has not been used in project|accessNotConfigured|SERVICE_DISABLED/.test(text)) {
    return 'The Google Calendar API is not enabled for this Google Cloud project. Enable it under APIs & Services > Library.';
  }
  if (/insufficient|scope/i.test(text) && status === 403) {
    return 'The refresh token does not allow editing events. Run scripts/google-refresh-token.js again and approve the calendar permission.';
  }
  if (status === 404) {
    return 'Calendar not found (404). Check GOOGLE_CALENDAR_ID, and that the Google account that owns the refresh token can edit that calendar.';
  }
  if (status === 403) {
    return 'Google refused the request (403). The account behind the refresh token needs permission to make changes to this calendar.';
  }
  return (err && err.message) || String(err);
}

// Returns null when credentials are missing, so the app still works without Google.
// `load` is only here so tests can replace require('googleapis').
function fromEnv(env = process.env, load = require) {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN, GOOGLE_CALENDAR_ID } = env;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REFRESH_TOKEN || !GOOGLE_CALENDAR_ID) {
    return null;
  }
  let google;
  try {
    ({ google } = load('googleapis')); // loaded lazily so tests don't need it
  } catch (err) {
    console.error('Google Calendar sync is configured but the googleapis package could not be loaded (' +
      err.message + '). Run: npm install googleapis');
    return null;
  }
  const auth = new google.auth.OAuth2(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET);
  auth.setCredentials({ refresh_token: GOOGLE_REFRESH_TOKEN });
  return createGcal({
    calendar: google.calendar({ version: 'v3', auth }),
    calendarId: GOOGLE_CALENDAR_ID,
    timeZone: env.CALENDAR_TIMEZONE || 'America/Denver',
  });
}

module.exports = { createGcal, fromEnv, buildBody, describeGoogleError, SCOPE };