// END-TO-END tests for the calendar with a REAL login: HTTP -> the real app (index.js) -> real PostgreSQL.
// Each person signs in through POST /login and keeps their session cookie, exactly like a browser.
const chai = require('chai');
const chaiHttp = require('chai-http');
const bcrypt = require('bcryptjs');
const {randomUUID} = require('node:crypto');
const app = require('../index');

chai.use(chaiHttp);
const {expect} = chai;
const {db} = app; // the same database connection index.js uses

// Checks the database the app is actually connected to, not just an environment variable.
const assertTestDatabase = () => {
  if (!/_test$/.test(db.$cn.database || '')) {
    throw new Error('Refusing to run database tests against a non-test database');
  }
};

describe('Calendar with a real login (end to end)', () => {
  const tag = randomUUID().slice(0, 8); // unique per run, so reruns never collide
  const password = `Pw-${tag}-1!`;
  const created = {users: [], circles: []};
  const agents = {};
  let ann; let ben; let cy; let friends; let secret; let dinner;

  async function addUser(name) {
    const hash = await bcrypt.hash(password, 4);
    const email = `lab10_login_${name}_${tag}@colorado.edu`;
    const row = await db.one(
      'INSERT INTO users (display_name, email, password_hash) VALUES ($1, $2, $3) RETURNING user_id',
      [name, email, hash]);
    created.users.push(row.user_id);
    return {id: row.user_id, email};
  }
  async function addCircle(name, creator, others) {
    const row = await db.one(
      'INSERT INTO circles (name, invite_code, created_by) VALUES ($1, $2, $3) RETURNING circle_id',
      [name, `L-${tag}-${created.circles.length}`, creator]);
    created.circles.push(row.circle_id);
    await db.none("INSERT INTO circle_members (circle_id, user_id, role) VALUES ($1, $2, 'admin')", [row.circle_id, creator]);
    for (const o of others) {
      await db.none("INSERT INTO circle_members (circle_id, user_id, role) VALUES ($1, $2, 'member')", [row.circle_id, o]);
    }
    return row.circle_id;
  }
  async function signIn(who) {
    const agent = chai.request.agent(app);
    const res = await agent.post('/login').send({email: who.email, password});
    expect(res).to.have.status(200);
    return agent;
  }
  const monthList = (agent) => agent.get('/api/events?from=2031-09-01&to=2031-09-30');
  const eventsOf = (userId) => db.any('SELECT event_id, created_by FROM events WHERE title LIKE $1', [`%${tag}%`]);

  before(async () => {
    assertTestDatabase();
    ann = await addUser('ann');
    ben = await addUser('ben');
    cy = await addUser('cy');
    friends = await addCircle(`Friends ${tag}`, ann.id, [ben.id]);
    secret = await addCircle(`Secret ${tag}`, cy.id, []);
    dinner = (await db.one(
      `INSERT INTO events (circle_id, created_by, title, location, starts_at, ends_at)
       VALUES ($1, $2, $3, 'Sushi Zanmai', '2031-09-10 19:00', '2031-09-10 21:00') RETURNING event_id`,
      [friends, ann.id, `Dinner ${tag}`])).event_id;
    await db.none("INSERT INTO event_rsvps (event_id, user_id, status) VALUES ($1, $2, 'going'), ($1, $3, 'maybe')", [dinner, ann.id, ben.id]);
    await db.none("INSERT INTO expenses (circle_id, paid_by, event_id, name, total_amount) VALUES ($1, $2, $3, 'Dinner', 24.00)", [friends, ann.id, dinner]);
    await db.none(
      `INSERT INTO events (circle_id, created_by, title, starts_at) VALUES ($1, $2, $3, '2031-09-11 12:00')`,
      [secret, cy.id, `Hidden ${tag}`]);
    agents.ann = await signIn(ann);
    agents.ben = await signIn(ben);
    agents.cy = await signIn(cy);
  });

  // Only rows this run created: circles cascade to memberships, events, RSVPs and expenses.
  after(async () => {
    Object.values(agents).forEach((a) => a.close());
    await db.none('DELETE FROM circles WHERE circle_id = ANY($1)', [created.circles]);
    await db.none('DELETE FROM users WHERE user_id = ANY($1)', [created.users]);
  });

  describe('signed out', () => {
    it('sends a visitor to /login and refuses the API', async () => {
      const page = await chai.request(app).get('/events').redirects(0);
      expect(page).to.have.status(302);
      expect(page).to.have.header('location', '/login');
      const api = await chai.request(app).get('/api/events/circles');
      expect(api).to.have.status(401);
      expect(api.body.error).to.equal('Not logged in');
    });
  });

  describe('signed in', () => {
    it('shows the Events page', async () => {
      const res = await agents.ann.get('/events');
      expect(res).to.have.status(200);
      expect(res).to.be.html;
      expect(res.text).to.include('id="calendar"');
    });

    it('lists only my groups', async () => {
      const res = await agents.ann.get('/api/events/circles');
      expect(res.body).to.deep.equal([{id: friends, name: `Friends ${tag}`}]);
    });

    it('lists my events with everything the page shows, read from the database', async () => {
      const res = await monthList(agents.ann);
      expect(res).to.have.status(200);
      expect(res.body.map((e) => e.title)).to.deep.equal([`Dinner ${tag}`]);
      const e = res.body[0];
      expect(e).to.include({
        id: dinner, circleId: friends, circle: `Friends ${tag}`, date: '2031-09-10',
        startTime: '19:00', endTime: '21:00', location: 'Sushi Zanmai', myStatus: 'going', synced: false,
      });
      expect(e.rsvp).to.deep.equal({going: 1, maybe: 1, no: 0});
      expect(e.expenses).to.deep.equal([{name: 'Dinner', amountCents: 2400}]);
      expect(e.people).to.deep.equal([
        {name: 'ann', status: 'going', isMe: true},
        {name: 'ben', status: 'maybe', isMe: false},
      ]);
    });

    it('shows each person their own answer', async () => {
      const res = await monthList(agents.ben);
      expect(res.body[0].myStatus).to.equal('maybe');
      expect(res.body[0].people.find((p) => p.isMe).name).to.equal('ben');
    });

    it('creates an event that the list then shows', async () => {
      const title = `Game night ${tag}`;
      const res = await agents.ann.post('/api/events').send({
        circleId: friends, title, date: '2031-09-20', startTime: '20:00', endTime: '22:30', location: 'Apt 204',
      });
      expect(res).to.have.status(201);
      const row = await db.one('SELECT created_by, circle_id FROM events WHERE title = $1', [title]);
      expect(row).to.deep.equal({created_by: ann.id, circle_id: friends});
      const list = await monthList(agents.ben);
      const made = list.body.find((e) => e.title === title);
      expect(made).to.include({date: '2031-09-20', startTime: '20:00', endTime: '22:30', myStatus: null});
      expect(made.rsvp).to.deep.equal({going: 1, maybe: 0, no: 0});
    });

    it('saves an RSVP that the list shows afterwards', async () => {
      const res = await agents.ben.post(`/api/events/${dinner}/rsvp`).send({status: 'going'});
      expect(res).to.have.status(200);
      const row = await db.one('SELECT status FROM event_rsvps WHERE event_id = $1 AND user_id = $2', [dinner, ben.id]);
      expect(row.status).to.equal('going');
      const e = (await monthList(agents.ben)).body.find((x) => x.id === dinner);
      expect(e.rsvp).to.deep.equal({going: 2, maybe: 0, no: 0});
      expect(e.myStatus).to.equal('going');
    });

    it('keeps other groups private', async () => {
      const theirs = await monthList(agents.cy);
      expect(theirs.body.map((e) => e.title)).to.deep.equal([`Hidden ${tag}`]);
      expect(await agents.cy.post(`/api/events/${dinner}/rsvp`).send({status: 'going'})).to.have.status(404);
      const before = (await eventsOf()).length;
      expect(await agents.cy.post('/api/events').send({
        circleId: friends, title: `Sneaky ${tag}`, date: '2031-09-21', startTime: '10:00', endTime: '11:00',
      })).to.have.status(403);
      expect((await eventsOf()).length).to.equal(before);
    });
  });

  describe('expenses attached to events (POST /api/expenses with eventId)', () => {
    const expenseBody = (over = {}) => ({
      circleId: friends, name: `Snacks ${tag}`, amount: '12.50', participantIds: [ann.id, ben.id], ...over,
    });
    const expenseRows = (name) => db.any('SELECT expense_id, event_id FROM expenses WHERE name = $1', [name]);

    it('attaches the expense to the event, and the calendar then shows it', async () => {
      const body = expenseBody({name: `Snacks A ${tag}`, eventId: dinner});
      const res = await agents.ann.post('/api/expenses').send(body);
      expect(res).to.have.status(201);
      const rows = await expenseRows(body.name);
      expect(rows).to.have.lengthOf(1);
      expect(rows[0].event_id).to.equal(dinner);
      const e = (await monthList(agents.ben)).body.find((x) => x.id === dinner);
      expect(e.expenses).to.deep.equal([{name: 'Dinner', amountCents: 2400}, {name: body.name, amountCents: 1250}]);
    });

    it('still works with no event (event_id stays empty)', async () => {
      const body = expenseBody({name: `Snacks B ${tag}`});
      expect(await agents.ann.post('/api/expenses').send(body)).to.have.status(201);
      expect((await expenseRows(body.name))[0].event_id).to.equal(null);
    });

    it('rejects an event from another group and saves nothing', async () => {
      const otherEvent = (await db.one('SELECT event_id FROM events WHERE title = $1', [`Hidden ${tag}`])).event_id;
      const body = expenseBody({name: `Snacks C ${tag}`, eventId: otherEvent});
      const res = await agents.ann.post('/api/expenses').send(body);
      expect(res).to.have.status(400);
      expect(res.body.error).to.equal('That event is not in this circle');
      expect(await expenseRows(body.name)).to.have.lengthOf(0);
    });

    it('rejects an event id that is not a positive whole number and saves nothing', async () => {
      for (const eventId of ['abc', 0, -3, 1.5, [dinner]]) {
        const body = expenseBody({name: `Snacks D ${tag}`, eventId});
        const res = await agents.ann.post('/api/expenses').send(body);
        expect(res, JSON.stringify(eventId)).to.have.status(400);
      }
      expect(await expenseRows(`Snacks D ${tag}`)).to.have.lengthOf(0);
    });

    it('rejects an event that does not exist and saves nothing', async () => {
      const body = expenseBody({name: `Snacks E ${tag}`, eventId: 2147483000});
      expect(await agents.ann.post('/api/expenses').send(body)).to.have.status(400);
      expect(await expenseRows(body.name)).to.have.lengthOf(0);
    });
  });

  describe('signing out', () => {
    it('ends the session, so the API refuses again', async () => {
      expect(await agents.ann.post('/logout')).to.have.status(200);
      expect(await agents.ann.get('/api/events/circles')).to.have.status(401);
    });
  });
});