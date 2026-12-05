# Tethr

## App Description
Tethr is a web application that brings a friend group's shared money and shared plans into one place. Today, groups of college students, roommates, and travel companions juggle several tools at once: Venmo for payments, group chats for tracking who owes what, and separate calendars for coordinating plans. Tethr replaces that patchwork with persistent private groups called Circles, where members can log expenses, see balances, and plan events together. 
Inside a Circle, users post an expense, record who paid, and tag the people who owe money. Expenses can be split equally, by custom dollar amounts, or by percentage, and every user's balance updates automatically. A dashboard shows the total a user owes and is owed across all of their Circles, while a People view combines balances with each individual friend across groups. Recurring charges such as rent, utilities, and streaming subscriptions can be set to repeat on a schedule, with reminders sent before they are due. Payments are settled outside the app through links to services like Venmo and then confirmed in Tethr. What sets Tethr apart is that planning and spending live together. Each Circle has a shared calendar for birthdays, dinners, trips, and other events, with RSVP tracking, and expenses can be attached directly to an event. A group planning a ski trip, for example, can create the event, track who is coming, split the Airbnb deposit and groceries, and settle up afterward without switching apps. The goal is a single, clear picture of what a group is doing and what everyone owes. 


## Vision Statement
For college students, roommates, and friend groups who constantly share costs and make plans together 
but track them across scattered apps and group chats. Tethr is a shared expense and planning app that 
keeps every group's balances, bills, and events in one place so friends always know who owes what and 
what's coming up. Unlike Splitwise, our product connects expense splitting with a shared group 
calendar, so the money and the plans behind it stay together. 
**Keeping friends connected by making shared money and shared plans effortless.**


## Contributors
- Jose Caraveo
- Dylan Carter
- Sneha Kopparapu
- Pearl Lee
- Isha Shah
- Mia Trabadela


## Technology Stack

| Layer | Tools |
|---|---|
| Frontend | HTML5, Bootstrap 5.3 (CDN), JavaScript (`fetch`) |
| Server | Node.js (LTS) with Express 4 |
| Authentication | `express-session` (server-side sessions), `bcryptjs` (password hashing) |
| Database | PostgreSQL 14, accessed with `pg-promise` |
| Third-party service | Google Calendar API (optional, mirrors circle events) |
| Containers | Docker and Docker Compose |
| Testing | Mocha, Chai, Chai HTTP |
| Deployment | Render |
| Project management/methodology | GitHub Projects board, GitHub pull requests, Agile/Scrum |
| IDE | Visual Studio Code |


## Prerequisites
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (includes Docker Compose v2).
    * Make sure it is running before you start
- Git to clone the repository


## Running Application Locally
1. Clone the repository and go to source folder
```
git clone https://github.com/Tethrers-Group-6/Tethr.git
cd Tethr/ProjectSourceCode
```

2. Create a file named `.env` in `ProjectSourceCode/` and add these credentials:
```
POSTGRES_USER=postgres
POSTGRES_PASSWORD=choose-a-password
POSTGRES_DB=tethr_db
POSTGRES_HOST=db
SESSION_SECRET=any-long-random-string
```

`POSTGRES_HOST` must be `db`, which is the name of the database container

3. Install the packages (first run only):
```
docker compose run --rm web npm install
```

4. Start the app:
```
docker compose up
```

Wait until the log says `Server listening on http://localhost:3000`. On first start, PostgreSQL creates tables and loads sample data from `src/init_data/`.

5. Open [http://localhost:3000](http://localhost:3000). You will be redirected to the login page. Click "Register" or enter your credentials to log in.

To stop the app, press `Ctrl+C`, then run `docker compose down`

**Resetting the database** The files in `src/init_data/` only run when database is first created. After changing, fully delete the volumes and run again.
```
docker compose down -v
docker compose up
```

**Optional: Google Calendar sync.** Circle events can be mirrored to a Google Calendar. This is off unless these are added to `.env`; without them the calendar is only stored in the database:
 
```
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REFRESH_TOKEN=...
GOOGLE_CALENDAR_ID=...
```


**Optional: AI-assisted expense entry.** The Add Expense page has a "Fill with AI" box that uses Google Gemini to turn a sentence like "pizza $40 with Pearl and Isha yesterday" into the expense form fields. Nothing is saved until you review the form and press Add Expense. To turn it on:

1. Create a free API key at [Google AI Studio](https://aistudio.google.com) ("Get API key").
2. Add it to `.env` (never commit this file):

```
GEMINI_API_KEY=your-key
```

3. Restart with `docker compose down` then `docker compose up`.

Optional: set `GEMINI_MODEL` in `.env` to use a different Gemini model. Without a key the rest of the app works normally and the button shows "AI fill is not set up on this server". Tools, prompts and responses used to build this feature are in `genAI_usage_extra_credit.txt`.

## Running the Tests
Tests are run against a disposable database, so they never touch the actual data. From `ProjectSourceCode/`:

1. Create the test environment file (first run only):
```
cp .env.test.example .env.test
```

2. Run the whole suite:
```
docker compose -p tethr-tests -f docker-compose.test.yaml up --abort-on-container-exit --exit-code-from tests
```

This starts a test database, installs packages, and runs every `test/*.spec.js` file with Mocha. Command exits with code 0 if all pass.

3. Clean up:
```
docker compose -p tethr-tests -f docker-compose.test.yaml down
```

To also delete test database, use `down --volumes`

Tests will refuse to run unless database name ends in `_test`. More detail is in `ProjectSourceCode/test/README.md`


## Deployed Application
- https://tethr-z8t9.onrender.com/


## Project Directory
```
Tethr/
├── MilestoneSubmissions/
│   ├── Release_Notes.md
│   ├── Team6_Tethr_Project_Proposal.pdf
│   └── uat-plan.md
├── ProjectSourceCode/
│   ├── scripts/
│   │   ├── README.md
│   │   ├── google-refresh-token.js
│   │   ├── google-sync-check.js
│   │   └── loadEnv.js
│   ├── src/
│   │   ├── init_data/
│   │   │   ├── create.sql
│   │   │   └── insert.sql
│   │   ├── resources/
│   │   │   ├── css/
│   │   │   │   ├── events.css
│   │   │   │   └── styles.css
│   │   │   ├── img/
│   │   │   │   └── Tethr_Logo.png
│   │   │   └── js/
│   │   │       ├── balances.js
│   │   │       ├── calendar-core.js
│   │   │       ├── circle.js
│   │   │       ├── circles.js
│   │   │       ├── dashboard.js
│   │   │       ├── events.js
│   │   │       ├── expenses.js
│   │   │       ├── login.js
│   │   │       ├── nav-bar.js
│   │   │       ├── profile.js
│   │   │       └── register.js
│   │   ├── routes/
│   │   │   ├── AiExpense.js
│   │   │   ├── balances.js
│   │   │   ├── circleDetail.js
│   │   │   ├── circles.js
│   │   │   ├── dashboard.js
│   │   │   ├── events.js
│   │   │   ├── expenses.js
│   │   │   ├── login.js
│   │   │   ├── password.js
│   │   │   ├── profile.js
│   │   │   └── register.js
│   │   ├── services/
│   │   │   ├── calendarStore.js
│   │   │   └── gcal.js
│   │   ├── views/
│   │   │   ├── balances.html
│   │   │   ├── circle.html
│   │   │   ├── circles.html
│   │   │   ├── dashboard.html
│   │   │   ├── events.html
│   │   │   ├── expenses.html
│   │   │   ├── login.html
│   │   │   ├── profile.html
│   │   │   └── register.html
│   │   ├── computeSplits.js
│   │   ├── emailDomain.js
│   │   ├── parseAmount.js
│   │   ├── summarizeBalances.js
│   │   ├── validateEvent.js
│   │   ├── validateInviteCode.js
│   │   ├── validatePayment.js
│   │   ├── validateProfileUpdate.js
│   │   └── validateRegistration.js
│   ├── test/
│   │   ├── README.md
│   │   ├── balances.spec.js
│   │   ├── balancesLogic.spec.js
│   │   ├── calendar.api.spec.js
│   │   ├── calendar.app.spec.js
│   │   ├── calendar.core.spec.js
│   │   ├── calendar.gcal.spec.js
│   │   ├── calendar.login.spec.js
│   │   ├── calendar.scripts.spec.js
│   │   ├── calendar.validation.spec.js
│   │   ├── circleDetail.spec.js
│   │   ├── circles.spec.js
│   │   ├── computeSplits.spec.js
│   │   ├── events.spec.js
│   │   ├── expenses.spec.js
│   │   ├── login.spec.js
│   │   ├── parseAmount.spec.js
│   │   ├── profile.spec.js
│   │   ├── profileValidation.spec.js
│   │   ├── server.spec.js
│   │   ├── validateRegistration.spec.js
│   │   └── validation.spec.js
│   ├── .env.test.example
│   ├── .gitignore
│   ├── docker-compose.test.yaml
│   ├── docker-compose.yaml
│   ├── index.js
│   ├── package-lock.json
│   └── package.json
├── TeamMeetingLogs/
│   └── MeetingLog.md
├── genAI_usage_extra_credit.txt
└── README.md
```
