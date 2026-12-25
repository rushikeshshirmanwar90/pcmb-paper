// What students see for a chapter or topic name (src/features/syllabus/syllabus-label.ts),
// the same rule as papers/src/lib/syllabus-label.ts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { syllabusLabel } from '../src/features/syllabus/syllabus-label.ts';

test('part numbers of a split chapter are left out; ordinals and other names stay', () => {
  assert.equal(syllabusLabel('1 Motion in a Plane: Vectors'), 'Motion in a Plane: Vectors');
  assert.equal(syllabusLabel('2 Motion in a Plane'), 'Motion in a Plane');
  assert.equal(syllabusLabel('3-4. Matrices and Determinants'), 'Matrices and Determinants');
  assert.equal(syllabusLabel('Mix Examples- 6-1.Equilibrium (Chemical Equilibrium)'), 'Mix Examples- Equilibrium (Chemical Equilibrium)');
  assert.equal(syllabusLabel('2 nd Law of thermodynamics and Entropy'), '2nd Law of thermodynamics and Entropy');
  assert.equal(syllabusLabel('2D Motion'), '2D Motion');
  assert.equal(syllabusLabel('Electrochemistry'), 'Electrochemistry');
  assert.equal(syllabusLabel(null), null);
});

test('no chapter or topic of the bundled syllabus is shown with a number in front, except an ordinal', () => {
  const syllabus = JSON.parse(readFileSync(new URL('../src/data/syllabus.json', import.meta.url), 'utf8'));
  const names = Object.values(syllabus).flatMap((subjects) =>
    Object.values(subjects).flatMap((chapters) => chapters.flatMap((c) => [c.name, ...c.topics.map((t) => t.name)]))
  );
  assert.ok(names.includes('1 Motion in a Plane: Vectors'), 'the bundled names stay the keys');
  assert.deepEqual(names.map(syllabusLabel).filter((n) => /^\d/.test(n) && !/^\d+(st|nd|rd|th)\b/.test(n)), []);
});
