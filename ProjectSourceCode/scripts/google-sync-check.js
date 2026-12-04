// Checks the Google Calendar settings in .env: creates a test event in the Tethr calendar, then deletes it.
//
//   cd ProjectSourceCode
//   node scripts/google-sync-check.js          (creates, then deletes)
//   node scripts/google-sync-check.js --keep   (leaves the event so you can see it in Google Calendar)
const { fromEnv, describeGoogleError } = require('../src/services/gcal');
const { loadDotEnv } = require('./loadEnv');

const NEEDED = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN', 'GOOGLE_CALENDAR_ID'];

function tomorrow() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const pad = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

async function main() {
  loadDotEnv();
  const missing = NEEDED.filter((k) => !process.env[k]);
  if (missing.length) {
    console.error('Missing in .env: ' + missing.join(', '));
    process.exit(1);
  }
  const gcal = fromEnv();
  if (!gcal) process.exit(1); // fromEnv already said why

  const event = {
    id: 0, circleId: 0, circle: 'Tethr', title: 'Sync check (safe to delete)',
    location: 'Tethr', date: tomorrow(), startTime: '12:00', endTime: '12:30',
  };
  try {
    const googleId = await gcal.createEvent(event);
    console.log('1. Created a test event on ' + event.date + ' at 12:00 (Google id ' + googleId + ')');
    if (process.argv.includes('--keep')) {
      console.log('2. Left it in place (--keep). Look for "[Tethr] Sync check" in the calendar.');
    } else {
      await gcal.deleteEvent(googleId);
      console.log('2. Deleted it again');
    }
    console.log('\nGoogle sync works.');
  } catch (err) {
    console.error('\nGoogle sync failed: ' + describeGoogleError(err));
    process.exit(1);
  }
}

if (require.main === module) main();

module.exports = { tomorrow, NEEDED };