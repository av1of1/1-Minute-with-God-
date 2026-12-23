// Turns a day's entry into short sentences that a phone's voice reads naturally.
const WORDS = {
  en: { chapter: ', chapter', verse: 'verse', verses: 'verses', to: 'to', nth: { 1: 'First', 2: 'Second' } },
  es: { chapter: ', capítulo', verse: 'versículo', verses: 'versículos', to: 'al', nth: { 1: 'Primera de', 2: 'Segunda de' } },
};

// "1 John 4:19" -> "First John, chapter 4, verse 19", so it isn't read like a clock time.
export function spokenRef(ref, lang) {
  const w = WORDS[lang];
  const [, nth, book, chapter, from, to] = ref.match(/^(?:(\d) )?(.+) (\d+):(\d+)(?:-(\d+))?$/);
  const verses = to ? `${w.verses} ${from} ${w.to} ${to}` : `${w.verse} ${from}`;
  return `${nth ? `${w.nth[nth]} ` : ''}${book}${/^(Psalm|Salmo)$/.test(book) ? '' : w.chapter} ${chapter}, ${verses}.`;
}

// Short pieces, because some Android phones stop in the middle of long ones.
export function spokenParts(entry, who, lang, titles) {
  return [entry.verse, spokenRef(entry.ref, lang), `${titles.meaning}.`, entry.meaning, `${titles.live}.`, entry[who]]
    .flatMap((text) => text.replace(/_+/g, '…').match(/[^.!?;]+[.!?;]*[”’)"]*\s*/g))
    .map((s) => s.trim()).filter((s) => /\p{L}/u.test(s));
}
