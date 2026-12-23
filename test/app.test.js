import test from 'node:test';
import assert from 'node:assert/strict';
import { nextSend } from '../worker/schedule.js';
import { devotionalIndex } from '../public/day.js';
import { spokenParts, spokenRef } from '../public/speech.js';
import { DEVOTIONALS } from '../public/devotionals.js';

const at = (s) => Date.parse(s);
const iso = (ms) => new Date(ms).toISOString();

test('sends later today, or tomorrow once the time has passed', () => {
  assert.equal(iso(nextSend('07:00', 'America/Chicago', at('2027-01-10T12:59:00Z'))), '2027-01-10T13:00:00.000Z');
  assert.equal(iso(nextSend('07:00', 'America/Chicago', at('2027-01-10T13:00:00Z'))), '2027-01-11T13:00:00.000Z');
});

test('uses the local date, not the UTC date', () => {
  assert.equal(iso(nextSend('21:30', 'America/Los_Angeles', at('2027-01-11T04:00:00Z'))), '2027-01-11T05:30:00.000Z');
  assert.equal(iso(nextSend('06:15', 'Asia/Kolkata', at('2027-01-10T20:00:00Z'))), '2027-01-11T00:45:00.000Z');
});

test('keeps the same clock time across daylight saving changes', () => {
  assert.equal(iso(nextSend('07:00', 'America/Chicago', at('2027-03-13T14:00:00Z'))), '2027-03-14T12:00:00.000Z');
  assert.equal(iso(nextSend('07:00', 'America/Chicago', at('2027-11-06T13:00:00Z'))), '2027-11-07T13:00:00.000Z');
});

test('a time skipped by daylight saving still sends once that day', () => {
  const first = nextSend('02:30', 'America/Chicago', at('2027-03-14T06:00:00Z'));
  assert.equal(iso(first).slice(0, 10), '2027-03-14');
  assert.equal(iso(nextSend('02:30', 'America/Chicago', first)), '2027-03-15T07:30:00.000Z');
});

test('each calendar date has its own devotional', () => {
  assert.equal(devotionalIndex(1, 1), 0);
  assert.equal(devotionalIndex(2, 28), 58);
  assert.equal(devotionalIndex(3, 1), 59);
  assert.equal(devotionalIndex(12, 31), 364);
  assert.equal(devotionalIndex(2, 29), 365);
  assert.equal(DEVOTIONALS.length, 366);
  assert.equal(new Set(DEVOTIONALS.map((d) => d.en.ref)).size, 366, 'no verse repeats');
  assert.equal(new Set(DEVOTIONALS.map((d) => d.es.ref)).size, 366, 'no verse repeats');
});

test('every devotional is complete in both languages and reads in under a minute', () => {
  for (const d of DEVOTIONALS) {
    for (const lang of ['en', 'es']) {
      for (const key of ['ref', 'topic', 'verse', 'meaning', 'men', 'women']) assert.ok(d[lang][key]?.trim(), `${d.en.ref} ${lang} ${key}`);
      for (const who of ['men', 'women']) {
        const words = [d[lang].verse, d[lang].meaning, d[lang][who]].join(' ').split(/\s+/).length;
        assert.ok(words <= 150, `${d[lang].ref} is ${words} words`);
      }
    }
  }
});

test('references are read aloud as words', () => {
  assert.equal(spokenRef('1 John 4:19', 'en'), 'First John, chapter 4, verse 19.');
  assert.equal(spokenRef('2 Corintios 4:8-9', 'es'), 'Segunda de Corintios, capítulo 4, versículos 8 al 9.');
});

test('psalms are read by number, without "chapter"', () => {
  assert.equal(spokenRef('Psalm 23:1', 'en'), 'Psalm 23, verse 1.');
  assert.equal(spokenRef('Salmo 121:1-2', 'es'), 'Salmo 121, versículos 1 al 2.');
});

test('reading aloud keeps every word, in short pieces', () => {
  const titles = { meaning: 'A', live: 'B' };
  const words = (s) => s.match(/[\p{L}\d]+/gu);
  for (const d of DEVOTIONALS) for (const lang of ['en', 'es']) for (const who of ['men', 'women']) {
    const e = d[lang];
    const parts = spokenParts(e, who, lang, titles);
    const full = [e.verse, spokenRef(e.ref, lang), 'A', e.meaning, 'B', e[who]].join(' ');
    assert.deepEqual(words(parts.join(' ')), words(full), e.ref);
    assert.ok(Math.max(...parts.map((p) => p.length)) < 330, e.ref);
    assert.ok(!parts.some((p) => p.includes('_')));
  }
});
