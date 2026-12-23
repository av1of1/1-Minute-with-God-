// Which devotional belongs to a calendar date. Shared by the app and the notification sender
// so both always show the same verse. January 1 is entry 0, December 31 is entry 364,
// and February 29 has its own entry at the end (365).
export function devotionalIndex(month, day) {
  if (month === 2 && day === 29) return 365;
  return Math.round((Date.UTC(2027, month - 1, day) - Date.UTC(2027, 0, 1)) / 86400000);
}
