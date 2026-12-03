// ONE-TIME helper: gets the refresh token for the Google account that owns the Tethr calendar.
//
//   cd ProjectSourceCode
//   node scripts/google-refresh-token.js
//
// Needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (from .env or the terminal) and `npm install googleapis`.
// The OAuth client must be of type "Desktop app" in Google Cloud Console.
const http = require('http');
const readline = require('readline');
const { SCOPE } = require('../src/services/gcal');
const { loadDotEnv } = require('./loadEnv');

const PORT = 53682;

// The page Google sends the person to. offline + consent is what makes Google hand back a refresh token.
function buildAuthUrl(client) {
  return client.generateAuthUrl({ access_type: 'offline', prompt: 'consent', scope: [SCOPE] });
}

// Accepts the whole address from the browser's address bar, or just the code.
function extractCode(input) {
  const text = String(input || '').trim();
  if (!text) return null;
  if (/^https?:\/\//i.test(text)) {
    try { return new URL(text).searchParams.get('code'); } catch (err) { return null; }
  }
  return text.includes('=') || /\s/.test(text) ? null : text;
}

// Waits on http://127.0.0.1:<port>/oauth2callback for Google to send the person back with ?code=...
function startCallbackServer(port) {
  let server;
  const code = new Promise((resolve, reject) => {
    server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname !== '/oauth2callback') { res.writeHead(404); res.end(); return; }
      const got = url.searchParams.get('code');
      const error = url.searchParams.get('error');
      res.writeHead(got ? 200 : 400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(got ? '<h2>All set.</h2><p>You can close this tab and go back to the terminal.</p>'
        : '<h2>Google did not give a code.</h2><p>' + (error || 'Unknown error') + '</p>');
      if (got) resolve(got); else reject(new Error('Google returned an error: ' + (error || 'no code')));
    });
    server.on('error', reject);
    server.listen(port, '127.0.0.1');
  });
  return { server, code, address: () => server.address() };
}

async function main() {
  loadDotEnv();
  const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret } = process.env;
  if (!id || !secret) {
    console.error('Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env first (Google Cloud Console > Credentials).');
    process.exit(1);
  }
  let google;
  try { ({ google } = require('googleapis')); } catch (err) {
    console.error('The googleapis package is not installed. Run: npm install googleapis');
    process.exit(1);
  }

  const client = new google.auth.OAuth2(id, secret, 'http://127.0.0.1:' + PORT + '/oauth2callback');
  const callback = startCallbackServer(PORT);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  console.log('\n1. Open this address in your browser and sign in with the Google account that OWNS the Tethr calendar:\n');
  console.log(buildAuthUrl(client));
  console.log('\n2. Approve the calendar permission. (An "unverified app" warning is normal: choose Advanced, then continue.)');
  console.log('   The page afterwards should say "All set".');
  console.log('   If the page cannot load instead, copy the whole address from the address bar and paste it here:\n');

  // Keeps asking until a code turns up (or the browser page delivers it first)
  const pasted = new Promise((resolve) => {
    const ask = () => rl.question('> ', (answer) => {
      const found = extractCode(answer);
      if (found) return resolve(found);
      console.log(/accounts\.google\.com/.test(answer)
        ? 'That is the sign-in address. Open it in your browser first, then paste the address you end up on afterwards.'
        : 'No code found in that. After you approve, paste the full address from the address bar here (or press Ctrl+C to stop).');
      ask();
    });
    ask();
  });
  let code;
  try {
    code = await Promise.race([callback.code, pasted]);
  } finally {
    rl.close(); callback.server.close();
  }

  const { tokens } = await client.getToken(code);
  if (!tokens.refresh_token) {
    console.error('\nGoogle did not return a refresh token. Remove this app at https://myaccount.google.com/permissions and run this again.');
    process.exit(1);
  }
  console.log('\nDone. Put this line in .env (never commit it):\n');
  console.log('GOOGLE_REFRESH_TOKEN=' + tokens.refresh_token);
  console.log('\nThen: docker compose up -d --force-recreate web');
}

if (require.main === module) {
  main().catch((err) => { console.error('\nFailed: ' + err.message); process.exit(1); });
}

module.exports = { buildAuthUrl, extractCode, startCallbackServer, PORT };