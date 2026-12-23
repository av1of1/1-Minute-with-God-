import webpush from 'web-push';
import { DEVOTIONALS } from '../public/devotionals.js';
import { devotionalIndex } from '../public/day.js';
import { localParts, nextSend } from './schedule.js';

// Sent per minute. Kept small to fit Cloudflare's free limits; anyone left over goes out the next minute.
const BATCH = 10;
const MAX_TRIES = 3;
const RETRY_MS = 5 * 60 * 1000;

// Only the real browser notification services, so the app can't be used to send requests elsewhere.
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

const TITLES = { en: 'Your minute with God', es: 'Tu minuto con Dios' };

const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

const setup = (db) => db.batch([
  db.prepare(`CREATE TABLE IF NOT EXISTS subscribers (
    endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL, lang TEXT NOT NULL,
    time TEXT NOT NULL, tz TEXT NOT NULL, next_at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0)`),
  db.prepare('CREATE INDEX IF NOT EXISTS subscribers_next ON subscribers (next_at)'),
  db.prepare('CREATE TABLE IF NOT EXISTS config (name TEXT PRIMARY KEY, value TEXT NOT NULL)'),
]);

const readKeys = async (db) => {
  const row = await db.prepare("SELECT value FROM config WHERE name = 'vapid'").first();
  return row && JSON.parse(row.value);
};

// The keys that identify this app to the notification services. Made once, on first use.
async function getKeys(db, origin) {
  await setup(db);
  const keys = await readKeys(db);
  if (keys) return keys;
  // Notification services only accept an https address, even if the first visit came over http.
  const fresh = { ...webpush.generateVAPIDKeys(), subject: origin.replace(/^http:/, 'https:') };
  await db.prepare("INSERT OR IGNORE INTO config (name, value) VALUES ('vapid', ?)").bind(JSON.stringify(fresh)).run();
  return readKeys(db);
}

function validate(body) {
  const { subscription, lang, time, tz } = body ?? {};
  const { endpoint, keys } = subscription ?? {};
  let url;
  try { url = new URL(endpoint); } catch { return 'endpoint'; }
  if (url.protocol !== 'https:' || !PUSH_HOSTS.test(url.hostname) || endpoint.length > 2000) return 'endpoint';
  const bytes = (s) => (typeof s === 'string' ? Buffer.from(s, 'base64url').length : 0);
  if (bytes(keys?.p256dh) !== 65 || bytes(keys?.auth) !== 16) return 'keys';
  if (lang !== 'en' && lang !== 'es') return 'lang';
  if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return 'time';
  if (typeof tz !== 'string' || !tz) return 'tz';
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); } catch { return 'tz'; }
  return null;
}

async function subscribe(request, db) {
  const body = await request.json().catch(() => null);
  const bad = validate(body);
  if (bad) return json({ error: `invalid ${bad}` }, 400);
  const { subscription: { endpoint, keys }, lang, time, tz } = body;
  await setup(db);
  // The app calls this each time it opens. If the time didn't change, leave today's pending send alone.
  await db.prepare(`INSERT INTO subscribers (endpoint, p256dh, auth, lang, time, tz, next_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (endpoint) DO UPDATE SET
      next_at = CASE WHEN time = excluded.time AND tz = excluded.tz THEN next_at ELSE excluded.next_at END,
      p256dh = excluded.p256dh, auth = excluded.auth, lang = excluded.lang, time = excluded.time, tz = excluded.tz`)
    .bind(endpoint, keys.p256dh, keys.auth, lang, time, tz, nextSend(time, tz, Date.now())).run();
  return json({ ok: true });
}

async function unsubscribe(request, db) {
  const body = await request.json().catch(() => null);
  if (typeof body?.endpoint !== 'string') return json({ error: 'invalid endpoint' }, 400);
  await setup(db);
  await db.prepare('DELETE FROM subscribers WHERE endpoint = ?').bind(body.endpoint).run();
  return json({ ok: true });
}

function message(sub, now) {
  const { month, day } = localParts(now, sub.tz);
  const d = DEVOTIONALS[devotionalIndex(month, day)][sub.lang];
  return JSON.stringify({ title: `${TITLES[sub.lang]}: ${d.topic}`, body: `${d.verse} (${d.ref})`, lang: sub.lang });
}

async function send(sub, keys, now) {
  const { endpoint, method, headers, body } = webpush.generateRequestDetails(
    { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
    message(sub, now),
    { vapidDetails: keys, TTL: 12 * 60 * 60, urgency: 'high' },
  );
  delete headers['Content-Length']; // fetch sets this itself
  const res = await fetch(endpoint, { method, headers, body });
  await res.body?.cancel();
  return res.status;
}

async function sendDue(db, now) {
  await setup(db);
  const keys = await readKeys(db);
  if (!keys) return; // nobody has signed up yet
  const { results } = await db.prepare('SELECT * FROM subscribers WHERE next_at <= ? ORDER BY next_at LIMIT ?').bind(now, BATCH).all();
  if (!results.length) return;

  // Move everyone to tomorrow before sending, so a crash can't notify anyone twice.
  await db.batch(results.map((s) => db.prepare('UPDATE subscribers SET next_at = ? WHERE endpoint = ?')
    .bind(nextSend(s.time, s.tz, now), s.endpoint)));

  const after = await Promise.all(results.map(async (s) => {
    let status = 0;
    try { status = await send(s, keys, now); } catch (err) { console.error('send failed', err.message); }
    if (status >= 200 && status < 300) {
      return s.tries ? db.prepare('UPDATE subscribers SET tries = 0 WHERE endpoint = ?').bind(s.endpoint) : null;
    }
    // 404/410: the person removed the app or blocked notifications.
    if (status === 404 || status === 410) return db.prepare('DELETE FROM subscribers WHERE endpoint = ?').bind(s.endpoint);
    console.error('push service answered', status);
    if (s.tries + 1 >= MAX_TRIES) return db.prepare('UPDATE subscribers SET tries = 0 WHERE endpoint = ?').bind(s.endpoint);
    return db.prepare('UPDATE subscribers SET next_at = ?, tries = tries + 1 WHERE endpoint = ?').bind(now + RETRY_MS, s.endpoint);
  }));
  const updates = after.filter(Boolean);
  if (updates.length) await db.batch(updates);
}

export default {
  async fetch(request, env) {
    const { pathname, origin } = new URL(request.url);
    const route = `${request.method} ${pathname}`;
    if (route === 'GET /api/key') return json({ key: (await getKeys(env.DB, origin)).publicKey });
    if (route === 'POST /api/subscribe') return subscribe(request, env.DB);
    if (route === 'POST /api/unsubscribe') return unsubscribe(request, env.DB);
    return json({ error: 'not found' }, 404);
  },
  async scheduled(_event, env) {
    await sendDue(env.DB, Date.now());
  },
};
