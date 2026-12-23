// Local date and time in a time zone, for a given moment (ms).
export function localParts(ms, tz) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(ms);
  const p = {};
  for (const { type, value } of parts) if (type !== 'literal') p[type] = Number(value);
  return p;
}

const offset = (ms, tz) => {
  const p = localParts(ms, tz);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
};

// The next moment (ms) after `after` when the clock in `tz` reads "HH:MM". Follows daylight saving changes.
export function nextSend(time, tz, after) {
  const [h, m] = time.split(':').map(Number);
  const today = localParts(after, tz);
  for (let add = 0; ; add++) {
    const wall = Date.UTC(today.year, today.month - 1, today.day + add, h, m);
    const guess = wall - offset(wall, tz);
    const at = wall - offset(guess, tz);
    if (at > after) return at;
  }
}
