const { expect } = require('chai');
const { createGcal, fromEnv, buildBody } = require('../src/services/gcal');

function fakeCalendar() {
  const calls = [];
  return {
    calls,
    events: {
      insert: async (args) => { calls.push(['insert', args]); return { data: { id: 'g123' } }; },
      update: async (args) => { calls.push(['update', args]); return { data: {} }; },
      delete: async (args) => { calls.push(['delete', args]); return {}; },
    },
  };
}

const event = {
  id: 7, circleId: 3, circle: 'Friday Night Group', title: 'Sophie\u2019s Birthday',
  location: 'Sushi Zanmai, Pearl St', date: '2026-10-30', startTime: '19:00', endTime: '21:00',
};

describe('gcal service', () => {
  it('buildBody maps an event to a Google Calendar resource', () => {
    const body = buildBody(event, 'America/Denver');
    expect(body.summary).to.equal('[Friday Night Group] Sophie\u2019s Birthday');
    expect(body.start).to.deep.equal({ dateTime: '2026-10-30T19:00:00', timeZone: 'America/Denver' });
    expect(body.end).to.deep.equal({ dateTime: '2026-10-30T21:00:00', timeZone: 'America/Denver' });
    expect(body.extendedProperties.private).to.deep.equal({ tethrEventId: '7', tethrCircleId: '3' });
  });

  it('omits location when there is none', () => {
    expect(buildBody({ ...event, location: null }, 'UTC').location).to.equal(undefined);
  });

  it('createEvent inserts into the configured calendar and returns the Google id', async () => {
    const calendar = fakeCalendar();
    const gcal = createGcal({ calendar, calendarId: 'cal@group.calendar.google.com' });
    const id = await gcal.createEvent(event);
    expect(id).to.equal('g123');
    expect(calendar.calls[0][0]).to.equal('insert');
    expect(calendar.calls[0][1].calendarId).to.equal('cal@group.calendar.google.com');
    expect(calendar.calls[0][1].requestBody.start.timeZone).to.equal('America/Denver');
  });

  it('updateEvent and deleteEvent target the right Google event', async () => {
    const calendar = fakeCalendar();
    const gcal = createGcal({ calendar, calendarId: 'cal', timeZone: 'UTC' });
    await gcal.updateEvent('g123', event);
    await gcal.deleteEvent('g123');
    expect(calendar.calls[0][1].eventId).to.equal('g123');
    expect(calendar.calls[0][1].requestBody.start.timeZone).to.equal('UTC');
    expect(calendar.calls[1]).to.deep.equal(['delete', { calendarId: 'cal', eventId: 'g123' }]);
  });

  it('propagates Google errors so the caller can decide what to do', async () => {
    const calendar = { events: { insert: async () => { throw new Error('quota'); } } };
    const gcal = createGcal({ calendar, calendarId: 'cal' });
    let caught;
    try { await gcal.createEvent(event); } catch (e) { caught = e; }
    expect(caught.message).to.equal('quota');
  });

  it('fromEnv returns null when credentials are missing', () => {
    expect(fromEnv({})).to.equal(null);
    expect(fromEnv({ GOOGLE_CLIENT_ID: 'a', GOOGLE_CLIENT_SECRET: 'b', GOOGLE_CALENDAR_ID: 'c' })).to.equal(null);
  });
});
describe('gcal service: environment and errors', () => {
  const { describeGoogleError, SCOPE } = require('../src/services/gcal');
  const env = {
    GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret',
    GOOGLE_REFRESH_TOKEN: 'refresh', GOOGLE_CALENDAR_ID: 'cal@group.calendar.google.com',
  };

  // A stand-in for require('googleapis') that records what the app set up
  function fakeGoogle(seen) {
    return {
      google: {
        auth: {
          OAuth2: class {
            constructor(...args) { seen.client = args; }
            setCredentials(c) { seen.credentials = c; }
          },
        },
        calendar: (opts) => {
          seen.calendar = opts;
          return { events: { insert: async (a) => { seen.insert = a; return { data: { id: 'g1' } }; } } };
        },
      },
    };
  }

  it('builds a working client from the four GOOGLE_* settings', async () => {
    const seen = {};
    const gcal = fromEnv({ ...env, CALENDAR_TIMEZONE: 'America/New_York' }, () => fakeGoogle(seen));
    expect(seen.client).to.deep.equal(['id', 'secret']);
    expect(seen.credentials).to.deep.equal({ refresh_token: 'refresh' });
    expect(seen.calendar.version).to.equal('v3');
    const id = await gcal.createEvent({ id: 1, circleId: 1, circle: 'G', title: 'T', date: '2026-11-30', startTime: '10:00', endTime: '11:00' });
    expect(id).to.equal('g1');
    expect(seen.insert.calendarId).to.equal('cal@group.calendar.google.com');
    expect(seen.insert.requestBody.start.timeZone).to.equal('America/New_York');
  });

  it('turns sync off, with a clear message, when the googleapis package is missing', () => {
    const logged = [];
    const original = console.error;
    console.error = (m) => logged.push(m);
    try {
      expect(fromEnv(env, () => { throw new Error('Cannot find module \'googleapis\''); })).to.equal(null);
    } finally {
      console.error = original;
    }
    expect(logged[0]).to.include('npm install googleapis');
  });

  it('asks only for permission to work with events', () => {
    expect(SCOPE).to.equal('https://www.googleapis.com/auth/calendar.events');
  });

  describe('describeGoogleError', () => {
    it('explains an expired or revoked refresh token', () => {
      const msg = describeGoogleError({ message: 'invalid_grant', response: { data: { error: 'invalid_grant' } } });
      expect(msg).to.include('7 days').and.to.include('google-refresh-token');
    });

    it('explains a network problem', () => {
      const msg = describeGoogleError({ message: 'request to https://oauth2.googleapis.com/token failed, reason: getaddrinfo ENOTFOUND oauth2.googleapis.com' });
      expect(msg).to.include('Could not reach Google');
    });

    it('explains wrong client credentials', () => {
      expect(describeGoogleError({ message: 'invalid_client' })).to.include('GOOGLE_CLIENT_SECRET');
    });

    it('explains a wrong calendar id (404)', () => {
      expect(describeGoogleError({ code: 404, message: 'Not Found' })).to.include('GOOGLE_CALENDAR_ID');
    });

    it('explains a disabled Calendar API', () => {
      const err = { code: 403, message: 'Google Calendar API has not been used in project 123 before or it is disabled.' };
      expect(describeGoogleError(err)).to.include('not enabled');
    });

    it('explains missing permission, and passes other errors through', () => {
      expect(describeGoogleError({ code: 403, message: 'Insufficient Permission' })).to.include('refresh token');
      expect(describeGoogleError({ code: 500, message: 'Backend Error' })).to.equal('Backend Error');
      expect(describeGoogleError('plain text')).to.equal('plain text');
    });
  });
});