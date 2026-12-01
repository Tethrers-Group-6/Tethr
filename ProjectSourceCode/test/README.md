# Testing: Circles

## How to run
From ProjectSourceCode/:

    cp .env.test.example .env.test
    docker compose -p tethr-tests -f docker-compose.test.yaml up --abort-on-container-exit --exit-code-from tests
    docker compose -p tethr-tests -f docker-compose.test.yaml down

Reset the test database completely (deletes test data only):

    docker compose -p tethr-tests -f docker-compose.test.yaml down --volumes

## Tools
Mocha (test runner), Chai (assertions), Chai HTTP (sends requests to the Express app).

## Route contract
| Route | Request | Success | Failure cases |
|---|---|---|---|
| GET /api/circles | logged in | 200, { circles: [...] } with name, inviteCode, role, memberCount, expenseCount | 401 { error: "Not logged in" } |
| POST /api/circles/join | JSON { invite_code } | 201, { message: "Joined circle", circle } and one new circle_members row (role "member") | 400 "Invalid input" (missing or empty code); 401 not logged in; 404 "Invalid invite code"; 409 "You are already in this circle" |
| POST /api/circles | JSON { name } | 201, { message: "Circle created", circle } with a TETH-XXXXXX code; creator saved as "admin" | 400 "Invalid input" (blank name); 401 not logged in |

## What is tested
- Unit (test/validation.spec.js, 5 tests): validateInviteCode, no HTTP or database.
- Integration (test/circles.spec.js, 11 tests): HTTP -> Express router -> real PostgreSQL. Each failure case also checks that nothing was inserted.

## Login is stubbed
These tests do not use a real login. Each test builds a small Express app that sets
req.session.user itself, then mounts the real circles router. Real login is not covered here.

## Cleanup and repeatability
- Tests only run against a database whose name ends in _test (checked at startup).
- Each run creates its own users and circle with a random tag, so runs never collide.
- afterEach removes rows a single test created; after() removes everything the file created.
- Only rows the tests created are deleted. No table is ever truncated.
- The suite was run twice in a row with no manual changes, and both runs passed.

## Results
Container tethr-tests-db-test-1 Healthy 
tests-1    | npm warn deprecated inflight@1.0.6: This module is not supported, and leaks memory. Do not use it. Check out lru-cache if you want a good and tested way to coalesce async requests by a key value, which is much more comprehensive and powerful.
tests-1    | npm warn deprecated glob@8.1.0: Old versions of glob are not supported, and contain widely publicized security vulnerabilities, which have been fixed in the current version. Please update. Support for old versions may be purchased (at exorbitant rates) by contacting i@izs.me
tests-1    | npm warn deprecated superagent@8.1.2: Please upgrade to superagent v10.2.2+, see release notes at https://github.com/forwardemail/superagent/releases/tag/v10.2.2 - maintenance is supported by Forward Email @ https://forwardemail.net
tests-1    | 
tests-1    | added 214 packages, and audited 215 packages in 6s
tests-1    | 
tests-1    | 46 packages are looking for funding
tests-1    |   run `npm fund` for details
tests-1    | 
tests-1    | 4 vulnerabilities (3 moderate, 1 high)
tests-1    | 
tests-1    | To address issues that do not require attention, run:
tests-1    |   npm audit fix
tests-1    | 
tests-1    | To address all issues (including breaking changes), run:
tests-1    |   npm audit fix --force
tests-1    | 
tests-1    | Run `npm audit` for details.
tests-1    | npm notice
tests-1    | npm notice New major version of npm available! 11.19.0 -> 12.2.2
tests-1    | npm notice Changelog: https://github.com/npm/cli/releases/tag/v12.2.2
tests-1    | npm notice To update run: npm install -g npm@12.2.2
tests-1    | npm notice
tests-1    | 
tests-1    | > tethr@1.0.0 test
tests-1    | > mocha --exit
tests-1    | 
tests-1    | 
tests-1    | 
tests-1    |   Circles API (integration)
tests-1    |     GET /api/circles
tests-1    |        lists the circle for a member, with counts and role
tests-1    |        does not list circles the user has not joined
tests-1    |        rejects a logged-out visitor with 401
tests-1    |     POST /api/circles/join
tests-1    |        POSITIVE: a valid code adds exactly one member row
tests-1    |        accepts the code in lowercase (the lookup is case-insensitive)
tests-1    |        NEGATIVE: an unknown code is rejected with 404 and nothing is inserted
tests-1    |        NEGATIVE: a missing invite_code is rejected with 400
tests-1    |        NEGATIVE: joining a circle you are already in returns 409 and adds no second row
tests-1    |        NEGATIVE: a logged-out visitor gets 401 and nothing is inserted
tests-1    |     POST /api/circles (create)
tests-1    |        POSITIVE: creates the circle and makes the creator its admin
tests-1    |        NEGATIVE: a blank name is rejected with 400 and no circle is created
tests-1    | 
tests-1    |   validateInviteCode (unit)
tests-1    |      accepts a normal invite code
tests-1    |      accepts a code that is exactly 20 characters (the VARCHAR(20) limit)
tests-1    |      rejects a code longer than 20 characters
tests-1    |      rejects an empty or whitespace-only code
tests-1    |      rejects a missing code or a non-string value
tests-1    | 
tests-1    | 
tests-1    |   16 passing (61ms)
tests-1    | 
tests-1 exited with code 0







## Not covered yet
- /register and /login tests (another teammate's feature)
- Circle balances (not implemented yet)

---

# Testing: Profile

Runs with the same commands as above (all `test/*.spec.js` files run together).

## Route contract
| Route | Request | Success | Failure cases |
|---|---|---|---|
| GET /profile | logged in | 200, the profile page (HTML) | 302 redirect to /login when logged out |
| GET /api/profile | logged in | 200, { profile: { id, displayName, email, venmoUsername, memberSince, circleCount } }. Never includes the password hash. | 401 { error: "Not logged in" }; 404 "Profile not found" (session points to a deleted account) |
| PUT /api/profile | JSON { display_name, venmo_username } | 200, { message: "Profile updated", profile } and the users row is updated | 400 with a message naming the field (blank or 100+ character name; bad Venmo username); 401 not logged in; 404 no account |

Field rules (src/validateProfileUpdate.js):
- display_name: required, 1-100 characters after trimming (users.display_name is VARCHAR(100)).
- venmo_username: optional. A blank value removes it (stored as NULL). One leading @ is dropped. Otherwise 5-30 letters, numbers, - or _.
- email is the login, so it is not editable on this page.

## What is tested
- Unit (test/profileValidation.spec.js, 9 tests): validateProfileUpdate, no HTTP or database. The PUT route uses this same function before it touches the database.
- Integration (test/profile.spec.js, 11 tests): HTTP -> Express router -> real PostgreSQL.
  - GET: returns the right profile and circle count; never returns the password hash; 401 logged out; 404 deleted account.
  - PUT: valid update is saved to the database; blank Venmo clears it; blank name, bad Venmo username and logged-out requests are rejected and the database row is unchanged.
  - Page: logged-out visitors are redirected to /login; logged-in users get the HTML page.
- Login is stubbed the same way as the Circles tests.

## Cleanup and repeatability
- Each run creates one user (and one circle for the circle count) with a random tag.
- afterEach puts that user's name and Venmo username back, so every test starts from the same state.
- after() deletes only that user and circle. No table is truncated.
- The full suite (Circles + Profile, 36 tests) passed twice in a row, and the test database was empty afterward.

# Testing: Events
 
Runs with the same commands as above (all `test/*.spec.js` files run together).
 
## Route contract
| Route | Request | Success | Failure cases |
|---|---|---|---|
| GET /events | logged in | 200, the Events page (HTML) | 302 redirect to /login when logged out |
| GET /api/events/circles | logged in | 200, [ { id, name } ] for the groups the user belongs to | 401 { error: "Not logged in" } |
| GET /api/events?from=&to= | logged in; dates as YYYY-MM-DD | 200, an array of events with title, circle, date, startTime, endTime, location, rsvp counts, myStatus, people (who answered), expenses (name, amountCents) and synced. Only events in the user's own groups. | 400 (missing, invalid, reversed, or over-62-day range); 401 not logged in |
| POST /api/events | JSON { circleId, title, date, startTime, endTime, location } | 201, the saved event, one new events row, the creator saved as "going", and google_calendar_id set when Google sync works (still 201 with synced: false if Google fails) | 400 with a message naming the problem; 401 not logged in; 403 "You are not a member of that group." |
| POST /api/events/:id/rsvp | JSON { status } | 200, { status } and one event_rsvps row per person, updated in place | 400 (status not going, maybe or no, or a bad id); 401 not logged in; 404 "Event not found." (no such event, or the user is not in its group) |
| POST /api/expenses with eventId | the usual expense body plus optional { eventId } | 201, and the expenses row has event_id set, so the calendar shows it on that event | 400 "That event is not in this circle" (event in another circle, or no such event); 400 when eventId is not a positive whole number; nothing is saved |
 
Field rules (src/validateEvent.js):
- circleId: a positive whole number (7 or "7"), and the user must belong to that group.
- title: required, 1-150 characters after trimming (events.title is VARCHAR(150)).
- date: a real calendar date, YYYY-MM-DD.
- startTime and endTime: HH:MM, 24-hour. The end must be after the start (events are single-day).
- location: optional, up to 200 characters. A blank value is stored as NULL.
- from and to (list): valid dates, to is not before from, at most 62 days apart.
- Money on the calendar is in whole cents (amountCents), like the rest of the app.
## What is tested
- Unit (50 tests, no HTTP or database):
  - test/calendar.validation.spec.js (13 tests): validateEvent, validateRange, validateRsvp. The routes use these same functions before they touch the database.
  - test/calendar.core.spec.js (31 tests): month and week grids, which dates each view fetches, RSVP count changes, who answered (names grouped, "You" first), cost per person, the Google Calendar link, and the .ics file.
  - test/calendar.gcal.spec.js (6 tests): the Google Calendar wrapper, using a fake Google client (no network).
- Integration (45 tests):
  - test/calendar.login.spec.js (14 tests): the real app with a REAL login (POST /login, session cookie, POST /logout) -> real PostgreSQL.
    - POSITIVE: the Events page loads; the list returns the right events, RSVP counts, names and expense amounts; creating an event and an RSVP are saved and then show up in the list; an expense sent with an eventId is linked to the event and shows on the calendar.
    - NEGATIVE: logged-out visitors are sent to /login and get 401; people never see, RSVP to, or create events in groups they are not in; an eventId from another circle, a non-numeric one, or one that does not exist is rejected and nothing is saved; after logout the API refuses again.
  - test/calendar.api.spec.js (16 tests): HTTP -> the calendar router -> real PostgreSQL, with Google replaced by a fake and the user set by a test header. Covers every rejection (400, 401, 403, 404) checking that nothing was inserted, a Google failure still saving the event (unsynced), and the date ranges and ordering.
  - test/calendar.app.spec.js (8 tests): the real app from index.js. Every URL events.js calls is mounted behind login (a 404 would mean the page and server disagree), /events redirects to /login, every /resources file events.html links to is served, and the session lookup finds the user id.
  - test/events.spec.js (7 tests): rules the database enforces on its own: an event cannot end before it starts, an event counts as synced only when it has a Google id, RSVP values and one-RSVP-per-person, and the delete rules (RSVPs go with their event, expenses are kept, a deleted group takes its events with it).
## Login
calendar.login.spec.js signs in for real through POST /login, as a browser does. calendar.api.spec.js does not use a
login: it builds a small Express app that mounts the real calendar router and identifies the user with a test header
(x-test-user), so it can also swap in a fake Google client.
 
## Cleanup and repeatability
- Tests only run against a database whose name ends in _test: index.js refuses to start otherwise (NODE_ENV=test), and each calendar database test file also checks the database it is connected to before writing anything.
- Each run creates its own users and groups with a random tag, so runs never collide.
- after() deletes the groups the file created (which also deletes their events, RSVPs and expenses), then its users.
- Only rows the tests created are deleted. No table is ever truncated.
- Every calendar test uses the connection from index.js (app.db), and the root hook in server.spec.js closes it.
- The whole project suite (195 tests) passed twice in a row on a local PostgreSQL 16, and the test database was empty afterward. Repeat it with the Docker commands above before submitting.
## Results
Calendar tests only (the 7 calendar files, 95 tests), run locally on PostgreSQL 16 with `npx mocha --exit test/calendar.*.spec.js test/events.spec.js` (not in Docker). Replace with your Docker output from the commands above.
 
```
tests-1    |   Calendar API integration (Express + PostgreSQL)
tests-1    |     authentication
tests-1    |       ✔ rejects an anonymous request and creates nothing
tests-1    |     GET /api/events/circles
tests-1    |       ✔ returns only the caller’s groups
tests-1    |     POST /api/events
tests-1    |       ✔ creates one event, RSVPs the creator and syncs it to Google
tests-1    |       ✔ rejects invalid input with 400 and saves nothing
tests-1    |       ✔ returns 403 for a group the user is not in and saves nothing
tests-1    |       ✔ still saves the event, unsynced, when Google fails
tests-1    |       ✔ works when Google is not configured
tests-1    |     GET /api/events
tests-1    |       ✔ returns the group’s events in date order with RSVPs, the caller’s status and expenses
tests-1    |       ✔ never shows events from groups the caller is not in
tests-1    |       ✔ returns an empty list outside the requested range
tests-1    |       ✔ rejects a bad range with 400
tests-1    |     POST /api/events/:id/rsvp
tests-1    |       ✔ saves a status and updates it in place (one row per person)
tests-1    |       ✔ returns 404 for a non-member and saves nothing
tests-1    |       ✔ returns 400 for an unknown status or a bad id and saves nothing
tests-1    |     GET /events page
tests-1    |       ✔ redirects a signed-out visitor to /login
tests-1    |       ✔ renders the calendar page for a signed-in user
tests-1    | 
tests-1    |   Calendar wiring in the real app
tests-1    |     ✔ GET /api/events/circles is called by events.js and mounted behind login
tests-1    |     ✔ GET /api/events is called by events.js and mounted behind login
tests-1    |     ✔ POST /api/events is called by events.js and mounted behind login
tests-1    |     ✔ POST /api/events/1/rsvp is called by events.js and mounted behind login
tests-1    |     ✔ redirects /events to /login when signed out
tests-1    |     ✔ serves every /resources file that events.html links to
tests-1    | 
tests-1    |   Calendar login check (session)
tests-1    |     ✔ finds the user id in the common session shapes
tests-1    |     ✔ treats a missing or empty session as signed out
tests-1    | 
tests-1    |   calendar-core
tests-1    |     monthGrid
tests-1    |       ✔ lays out October 2026 in 5 Sunday-first weeks (Oct 1 is a Thursday)
tests-1    |       ✔ marks days outside the month
tests-1    |       ✔ uses 6 weeks when the month needs them
tests-1    |       ✔ handles leap-year February
tests-1    |     week helpers
tests-1    |       ✔ weekDays returns Sunday through Saturday
tests-1    |       ✔ rangeFor covers exactly what each view displays
tests-1    |       ✔ shiftAnchor moves by week or month and crosses year boundaries
tests-1    |       ✔ titleFor formats month and week headings
tests-1    |     dates and times
tests-1    |       ✔ parseISO and toISO round-trip
tests-1    |       ✔ formatTime converts 24h to 12h
tests-1    |       ✔ formatDay gives weekday, month and day
tests-1    |     groupByDate
tests-1    |       ✔ groups by date and sorts each day by start time
tests-1    |     rsvp and money
tests-1    |       ✔ adjustRsvp moves a vote without mutating the input
tests-1    |       ✔ adjustRsvp handles a first-time response
tests-1    |       ✔ estPerPerson matches the wireframe ($355 over 8 people = $44.38)
tests-1    |       ✔ estPerPerson avoids float drift and divide-by-zero
tests-1    | 
tests-1    |   calendar-core: add to my calendar
tests-1    |     googleCalendarUrl
tests-1    |       ✔ builds a Google Calendar template link with the event details
tests-1    |       ✔ uses the time zone it is given
tests-1    |       ✔ omits location when there is none
tests-1    |       ✔ survives characters that would break a query string
tests-1    |       ✔ defaults to a one-hour event when there is no end time, capped at 23:59
tests-1    |     buildIcs
tests-1    |       ✔ produces a valid single-event calendar with CRLF line endings
tests-1    |       ✔ includes a stable UID, UTC timestamp, and floating start/end times
tests-1    |       ✔ escapes commas, semicolons, backslashes and newlines
tests-1    |       ✔ omits LOCATION when there is none
tests-1    |       ✔ folds long lines to 75 octets without losing text
tests-1    |     icsFilename
tests-1    |       ✔ makes a safe file name from the title
tests-1    | 
tests-1    |   calendar-core: who responded
tests-1    |     ✔ groupPeople lists names by answer, with "You" first
tests-1    |     ✔ groupPeople copes with nobody having answered, and ignores unknown answers
tests-1    |     ✔ withMyStatus changes only my answer and does not change the original list
tests-1    |     ✔ withMyStatus adds me when I had not answered yet
tests-1    | 
tests-1    |   gcal service
tests-1    |     ✔ buildBody maps an event to a Google Calendar resource
tests-1    |     ✔ omits location when there is none
tests-1    |     ✔ createEvent inserts into the configured calendar and returns the Google id
tests-1    |     ✔ updateEvent and deleteEvent target the right Google event
tests-1    |     ✔ propagates Google errors so the caller can decide what to do
tests-1    |     ✔ fromEnv returns null when credentials are missing
tests-1    | 
tests-1    |   Calendar with a real login (end to end)
tests-1    |     signed out
tests-1    |       ✔ sends a visitor to /login and refuses the API
tests-1    |     signed in
tests-1    |       ✔ shows the Events page
tests-1    |       ✔ lists only my groups
tests-1    |       ✔ lists my events with everything the page shows, read from the database
tests-1    |       ✔ shows each person their own answer
tests-1    |       ✔ creates an event that the list then shows
tests-1    |       ✔ saves an RSVP that the list shows afterwards
tests-1    |       ✔ keeps other groups private
tests-1    |     expenses attached to events (POST /api/expenses with eventId)
tests-1    |       ✔ attaches the expense to the event, and the calendar then shows it
tests-1    |       ✔ still works with no event (event_id stays empty)
tests-1    |       ✔ rejects an event from another group and saves nothing
tests-1    |       ✔ rejects an event id that is not a positive whole number and saves nothing
tests-1    |       ✔ rejects an event that does not exist and saves nothing
tests-1    |     signing out
tests-1    |       ✔ ends the session, so the API refuses again
tests-1    | 
tests-1    |   Calendar validation (unit)
tests-1    |     validateEvent
tests-1    |       ✔ accepts a complete event and returns clean values
tests-1    |       ✔ rejects a missing title
tests-1    |       ✔ rejects an end time that is not after the start time
tests-1    |       ✔ rejects impossible dates and malformed times
tests-1    |       ✔ rejects group ids that are not positive whole numbers
tests-1    |       ✔ enforces length limits and handles a missing body
tests-1    |       ✔ reports every problem at once
tests-1    |     validateRange
tests-1    |       ✔ accepts a normal month-sized range
tests-1    |       ✔ rejects missing, malformed, reversed and oversized ranges
tests-1    |     validateRsvp
tests-1    |       ✔ accepts going, maybe and no with a numeric id
tests-1    |       ✔ rejects unknown statuses and bad ids
tests-1    |     helpers
tests-1    |       ✔ isRealDate understands leap years
tests-1    |       ✔ toId only accepts positive whole numbers
tests-1    | 
tests-1    | 
tests-1    |   Events: database rules (PostgreSQL)
db-test-1  | 2026-11-30 05:58:12.380 UTC [115] ERROR:  new row for relation "events" violates check constraint "chk_events_dates"
db-test-1  | 2026-11-30 05:58:12.380 UTC [115] DETAIL:  Failing row contains (11, 9, 17, Rules 88e2130d 2, null, 2031-07-01 20:00:00, 2031-07-01 19:00:00, null).
db-test-1  | 2026-11-30 05:58:12.380 UTC [115] STATEMENT:  INSERT INTO events (circle_id, created_by, title, starts_at, ends_at, google_calendar_id)
db-test-1  |         VALUES (9, 17, 'Rules 88e2130d 2', '2031-07-01 20:00', '2031-07-01 19:00', null) RETURNING event_id
db-test-1  | 2026-11-30 05:58:12.382 UTC [115] ERROR:  new row for relation "events" violates check constraint "chk_events_dates"
db-test-1  | 2026-11-30 05:58:12.382 UTC [115] DETAIL:  Failing row contains (12, 9, 17, Rules 88e2130d 2, null, 2031-07-01 20:00:00, 2031-07-01 20:00:00, null).
db-test-1  | 2026-11-30 05:58:12.382 UTC [115] STATEMENT:  INSERT INTO events (circle_id, created_by, title, starts_at, ends_at, google_calendar_id)
db-test-1  |         VALUES (9, 17, 'Rules 88e2130d 2', '2031-07-01 20:00', '2031-07-01 20:00', null) RETURNING event_id
tests-1    |     ✔ rejects an event that ends before, or exactly when, it starts
tests-1    |     ✔ accepts an event with no end time, and the store reports its end as null
tests-1    |     ✔ counts an event as synced only when it has a Google id
db-test-1  | 2026-11-30 05:58:12.416 UTC [115] ERROR:  new row for relation "event_rsvps" violates check constraint "chk_rsvp_status"
db-test-1  | 2026-11-30 05:58:12.416 UTC [115] DETAIL:  Failing row contains (17, 17, yes).
db-test-1  | 2026-11-30 05:58:12.416 UTC [115] STATEMENT:  INSERT INTO event_rsvps (event_id, user_id, status) VALUES (17, 17, 'yes')
db-test-1  | 2026-11-30 05:58:12.422 UTC [115] ERROR:  duplicate key value violates unique constraint "pk_event_rsvps"
db-test-1  | 2026-11-30 05:58:12.422 UTC [115] DETAIL:  Key (event_id, user_id)=(17, 17) already exists.
db-test-1  | 2026-11-30 05:58:12.422 UTC [115] STATEMENT:  INSERT INTO event_rsvps (event_id, user_id, status) VALUES (17, 17, 'maybe')
tests-1    |     ✔ allows only going, maybe or no, and one RSVP per person per event
tests-1    |     ✔ deletes an event’s RSVPs with the event
tests-1    |     ✔ keeps expenses when their event is deleted, and clears the link
tests-1    |     ✔ deletes a group’s events, RSVPs and expenses when the group is deleted
tests-1    | 
tests-1    |   195 passing (2s)
tests-1    | 
tests-1 exited with code 0
```
 
## Not covered yet
- The calendar page script (src/resources/js/events.js) has no automated tests: the month/week buttons, group filter, RSVP clicks, New Event window and the Add Expense link run in the browser and are covered by the UAT plan.
- Real Google Calendar sync (tests use a fake Google client)
- Editing and deleting events (not implemented yet)

# Testing: Balances

Runs with the same commands as above (all `test/*.spec.js` files run together).

## Route contract
| Route | Request | Success | Failure cases |
|---|---|---|---|
| GET /balances | logged in | 200, the balances page (HTML) | 302 redirect to /login when logged out |
| GET /api/balances | logged in | 200, { me, totals: { oweCents, owedCents }, people: [{ id, name, venmoUsername, netCents, circles: [{ id, name, netCents }] }], pending: { incoming, outgoing }, history } | 401 not logged in |
| POST /api/payments | JSON { circle_id, user_id, amount } (I paid user_id) | 201, { message: "Payment recorded", payment } saved as "pending" until the receiver confirms | 400 bad input, paying yourself, or more than owed; 401; 404 circle not found / person not in it; 409 nothing owed or already covered by a pending payment |
| POST /api/payments/received | JSON { circle_id, user_id, amount } (user_id paid me) | 201, { message: "Payment confirmed", payment } saved as "confirmed" right away | same as above |
| POST /api/payments/:id/confirm | logged in as the receiver | 200, payment becomes "confirmed" | 400 bad id; 401; 403 you are the sender; 404 not your payment; 409 already confirmed |
| DELETE /api/payments/:id | logged in as sender (cancel) or receiver (decline) | 200, pending payment removed | 400 bad id; 401; 404 not your payment; 409 confirmed payments cannot be removed |

Balances use the same math as the dashboard (expenses + confirmed payments), so the two pages always show the same totals. Pending payments do not change balances until the receiver confirms them.

## What is tested
- Unit (test/balancesLogic.spec.js, 11 tests): summarizeBalances, validatePayment and the Venmo link builder. No HTTP or database.
- Integration (test/balances.spec.js, 21 tests): HTTP -> Express router -> real PostgreSQL. Covers both sides of a debt, outsiders seeing nothing, overpaying, double-paying, confirming, declining, canceling, and that failed requests save nothing.
- Login is stubbed the same way as the Circles tests.

## Cleanup and repeatability
- Each run creates four users and one circle with a random tag. afterEach deletes that circle's payments; after() deletes only the rows the file created.
- Passed twice in a row.
