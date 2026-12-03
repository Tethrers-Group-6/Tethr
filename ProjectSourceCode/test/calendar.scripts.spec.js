const { expect } = require('chai');
const { buildAuthUrl, extractCode, startCallbackServer } = require('../scripts/google-refresh-token');
const { tomorrow } = require('../scripts/google-sync-check');
const { SCOPE } = require('../src/services/gcal');

// The one-time Google setup scripts: everything that can be checked without a Google account.
describe('Google setup scripts', () => {
  it('asks Google for offline access, a fresh consent, and only the events permission', () => {
    let options;
    const url = buildAuthUrl({ generateAuthUrl: (o) => { options = o; return 'https://accounts.example/auth'; } });
    expect(url).to.equal('https://accounts.example/auth');
    expect(options).to.deep.equal({ access_type: 'offline', prompt: 'consent', scope: [SCOPE] });
  });

  describe('extractCode', () => {
    it('takes the code out of the address Google redirects to', () => {
      expect(extractCode('http://127.0.0.1:53682/oauth2callback?code=4%2F0AbC-d&scope=x')).to.equal('4/0AbC-d');
    });

    it('accepts a bare code, with spaces around it', () => {
      expect(extractCode('  4/0AbCdEf  ')).to.equal('4/0AbCdEf');
    });

    it('returns null for nothing useful', () => {
      [undefined, '', '   ', 'http://127.0.0.1:53682/oauth2callback?error=access_denied', 'code=abc&x=1', 'two words']
        .forEach((input) => expect(extractCode(input), String(input)).to.equal(null));
    });
  });

  describe('startCallbackServer', () => {
    it('resolves with the code when Google sends the person back', async () => {
      const cb = startCallbackServer(0);
      await new Promise((r) => cb.server.once('listening', r));
      const port = cb.address().port;
      const res = await fetch(`http://127.0.0.1:${port}/oauth2callback?code=abc123`);
      expect(res.status).to.equal(200);
      expect(await res.text()).to.include('All set');
      expect(await cb.code).to.equal('abc123');
      cb.server.close();
    });

    it('rejects, and tells the person, when Google reports an error', async () => {
      const cb = startCallbackServer(0);
      const settled = cb.code.then(() => 'resolved', (e) => e.message);
      await new Promise((r) => cb.server.once('listening', r));
      const res = await fetch(`http://127.0.0.1:${cb.address().port}/oauth2callback?error=access_denied`);
      expect(res.status).to.equal(400);
      expect(await settled).to.include('access_denied');
      cb.server.close();
    });

    it('ignores other paths', async () => {
      const cb = startCallbackServer(0);
      await new Promise((r) => cb.server.once('listening', r));
      expect((await fetch(`http://127.0.0.1:${cb.address().port}/favicon.ico`)).status).to.equal(404);
      cb.server.close();
    });
  });

  it('the sync check uses a real date for tomorrow', () => {
    expect(tomorrow()).to.match(/^\d{4}-\d{2}-\d{2}$/);
    expect(new Date(tomorrow() + 'T12:00:00') - new Date()).to.be.within(0, 3 * 86400000);
  });
});